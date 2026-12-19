extends Node
## Som — gerente de áudio da Lâmina (autoload "Som"; design/audio/som-missao1.md).
##
## Lê res://audio/eventos.json (evento → arquivos e parâmetros) e toca:
##   Som.tocar("espada.bloqueio", pos)        # efeito 3D em pos (Vector3.INF = sem posição, 2D)
##   Som.ambiente("floresta")                  # leito de ambiente (troca com fade; "" = silêncio)
##   Som.combate(0.7)                          # intensidade do combate 0..1 → tensão, drone e taiko
##   Som.laco("fogo:3", "perigo.fogo", pos)    # laço contínuo com chave; Som.parar_laco("fogo:3")
##   Som.andar("heroi", pos, "folhas")         # chame a cada quadro: toca passos pela distância
##
## Barramentos: Master → SFX / Ambiente / Música (criados aqui se o projeto não os tiver).
## Vozes: um conjunto fixo de AudioStreamPlayer3D (efeitos com posição) e AudioStreamPlayer
## (interface e sons do herói); cada evento tem limite de instâncias, prioridade e intervalo
## mínimo; a variação é sorteada (sem repetir a anterior) e a altura varia ±pitch.

const TABELA := "res://audio/eventos.json"
const BASE := "res://audio/"
const SILENCIO_DB := -60.0
## Som do jogo ligado? Configuração de projeto "lamina/som" (padrão: desligado,
## decisão do usuário em 2026-12-19: os sons atuais saem todos). Desligado, nada carrega,
## nenhum tocador é criado e toda a API vira no-op.
var ligado := false

## Eventos carregados: nome → Dictionary (parâmetros + "streams": Array[AudioStream]).
var eventos: Dictionary = {}
## Nome do _som() antigo → evento.
var apelidos: Dictionary = {}
## Falhas de carga (arquivo ausente, evento sem arquivos), para o teste.
var erros: PackedStringArray = []

var _cfg: Dictionary = {}
var _vozes3d: Array = []   # [{p: AudioStreamPlayer3D, ev: String, pri: int, t: float}]
var _vozes2d: Array = []
var _ultimo_disparo: Dictionary = {}   # evento → tempo (s)
var _ultima_var: Dictionary = {}       # evento → índice da última variação
var _lacos: Dictionary = {}            # chave → voz
var _andar: Dictionary = {}            # chave → {pos, acum}
var _rng := RandomNumberGenerator.new()
var _relogio := 0.0

# ambiente: dois tocadores que se cruzam
var _amb: Array = []
var _amb_nome := ""
var _amb_ativo := 0
var _amb_alvo_db: Array = [SILENCIO_DB, SILENCIO_DB]

# música de combate
var _mus: Dictionary = {}   # camada → {p, de, ate, db}
var _intens_alvo := 0.0
var _intens := 0.0
var _mus_silencio := 0.0
var _mus_tocando := false

# abafamento (ducking) de Ambiente e Música
var _abafa_db := 0.0
var _abafa_t := 0.0
var _abafa_dur := 0.0


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	ligado = bool(ProjectSettings.get_setting("lamina/som", false))
	if not ligado:
		AudioServer.set_bus_mute(0, true)
		set_process(false)
		return
	_rng.seed = 1
	carregar(TABELA)
	_criar_barramentos()
	_criar_vozes()
	_criar_ambiente_e_musica()


## Lê a tabela e carrega os streams. Devolve true se tudo carregou.
func carregar(caminho: String) -> bool:
	erros.clear()
	eventos.clear()
	var txt := FileAccess.get_file_as_string(caminho)
	var j = JSON.parse_string(txt)
	if not (j is Dictionary):
		erros.append("tabela ilegível: " + caminho)
		return false
	_cfg = j
	apelidos = j.get("apelidos", {})
	for nome in j.get("eventos", {}):
		var d: Dictionary = j.eventos[nome].duplicate()
		var lista: Array = []
		for a in d.get("arquivos", []):
			var s = load(BASE + str(a))
			if s is AudioStream:
				if d.get("laco", false) and s is AudioStreamOggVorbis:
					s.loop = true
				lista.append(s)
			else:
				erros.append("%s: não carregou %s" % [nome, a])
		if lista.is_empty():
			erros.append("%s: sem arquivos" % nome)
		d["streams"] = lista
		eventos[nome] = d
	for a in apelidos:
		if not eventos.has(apelidos[a]):
			erros.append("apelido %s → %s inexistente" % [a, apelidos[a]])
	return erros.is_empty()


func _criar_barramentos() -> void:
	var vols: Dictionary = _cfg.get("barramentos", {})
	for nome in ["SFX", "Ambiente", "Música"]:
		var i := AudioServer.get_bus_index(nome)
		if i < 0:
			AudioServer.add_bus()
			i = AudioServer.bus_count - 1
			AudioServer.set_bus_name(i, nome)
			AudioServer.set_bus_send(i, "Master")
		AudioServer.set_bus_volume_db(i, float(vols.get(nome, 0.0)))
	# limitador no Master: muitos golpes juntos não estouram
	var m := AudioServer.get_bus_index("Master")
	var tem := false
	for k in AudioServer.get_bus_effect_count(m):
		if AudioServer.get_bus_effect(m, k) is AudioEffectHardLimiter:
			tem = true
	if not tem:
		var lim := AudioEffectHardLimiter.new()
		lim.ceiling_db = -0.5
		AudioServer.add_bus_effect(m, lim)


func _criar_vozes() -> void:
	var v: Dictionary = _cfg.get("vozes", {})
	for i in int(v.get("3d", 24)):
		var p := AudioStreamPlayer3D.new()
		p.bus = "SFX"
		p.attenuation_model = AudioStreamPlayer3D.ATTENUATION_INVERSE_DISTANCE
		p.doppler_tracking = AudioStreamPlayer3D.DOPPLER_TRACKING_DISABLED
		p.max_polyphony = 1
		p.max_db = 6.0   # volume_db calibrado vai até +6 (medir_mix.py)
		add_child(p)
		_vozes3d.append({"p": p, "ev": "", "pri": 0, "t": 0.0})
	for i in int(v.get("2d", 8)):
		var p := AudioStreamPlayer.new()
		p.bus = "SFX"
		add_child(p)
		_vozes2d.append({"p": p, "ev": "", "pri": 0, "t": 0.0})


func _criar_ambiente_e_musica() -> void:
	for i in 2:
		var p := AudioStreamPlayer.new()
		p.bus = "Ambiente"
		p.volume_db = SILENCIO_DB
		add_child(p)
		_amb.append(p)
	var M: Dictionary = _cfg.get("musica", {})
	var C: Dictionary = M.get("camadas", {})
	for nome in C:
		var c: Dictionary = C[nome]
		var s = load(BASE + str(c.arquivo))
		if not (s is AudioStream):
			erros.append("música %s: não carregou %s" % [nome, c.arquivo])
			continue
		if s is AudioStreamOggVorbis:
			s.loop = true
		var p := AudioStreamPlayer.new()
		p.stream = s
		p.bus = str(c.get("bus", "Música"))
		p.volume_db = SILENCIO_DB
		add_child(p)
		_mus[nome] = {"p": p, "de": float(c.get("de", 0.0)), "ate": float(c.get("ate", 1.0)), "db": float(c.get("volume_db", 0.0))}


# ------------------------------------------------------------------ API

## Toca um evento (nome da tabela ou apelido antigo). pos = Vector3.INF toca sem posição.
## volume: dB somados ao volume do evento. Devolve o tocador usado, ou null se descartado.
func tocar(evento: String, pos := Vector3.INF, volume := 0.0) -> Node:
	var nome := _resolver(evento)
	var d = eventos.get(nome)
	if d == null or d.streams.is_empty():
		return null
	var ivl := float(d.get("intervalo", 0.0))
	if ivl > 0.0 and _relogio - float(_ultimo_disparo.get(nome, -99.0)) < ivl:
		return null
	var posicional: bool = d.get("posicional", true) and pos != Vector3.INF
	var voz = _pegar_voz(_vozes3d if posicional else _vozes2d, nome, int(d.get("max", 4)), int(d.get("prioridade", 50)))
	if voz == null:
		return null
	_ultimo_disparo[nome] = _relogio
	var p: Node = voz.p
	p.stop()
	p.stream = _sortear(nome, d.streams)
	p.volume_db = float(d.get("volume_db", 0.0)) + volume
	var tom := float(d.get("tom", 1.0))
	var pv := float(d.get("pitch", 0.05))
	p.pitch_scale = tom * (1.0 + _rng.randf_range(-pv, pv))
	p.bus = str(d.get("bus", "SFX"))
	if posicional:
		var p3 := p as AudioStreamPlayer3D
		p3.global_position = pos
		p3.unit_size = float(d.get("unidade", 4.0))
		p3.max_distance = float(d.get("dist_max", 40.0))
	p.play()
	voz.ev = nome
	voz.pri = int(d.get("prioridade", 50))
	voz.t = _relogio
	var ab = d.get("abafa")
	if ab is Dictionary:
		abafar(float(ab.get("db", -6.0)), float(ab.get("dur", 0.5)))
	return p


## Liga um laço contínuo (fogo, enxame) com chave própria; chamar de novo só move a posição.
func laco(chave: String, evento: String, pos := Vector3.INF, volume := 0.0) -> void:
	var v = _lacos.get(chave)
	if v != null and is_instance_valid(v) and v.playing:
		if v is AudioStreamPlayer3D and pos != Vector3.INF:
			v.global_position = pos
		return
	var p := tocar(evento, pos, volume)
	if p != null:
		_lacos[chave] = p
		for voz in _vozes3d + _vozes2d:
			if voz.p == p:
				voz.pri = 100  # um laço ativo não é roubado por golpes
				voz.ev = "laco:" + chave


## Desliga o laço `chave` com fade curto.
func parar_laco(chave: String, fade := 0.4) -> void:
	var p = _lacos.get(chave)
	_lacos.erase(chave)
	if p == null or not is_instance_valid(p):
		return
	var tw := create_tween()
	tw.tween_property(p, "volume_db", SILENCIO_DB, fade)
	tw.tween_callback(p.stop)
	for voz in _vozes3d + _vozes2d:
		if voz.p == p:
			voz.pri = 0
			voz.ev = ""


## Passos por distância: chame a cada quadro com a posição do pé/ator e a superfície
## ("terra", "folhas", "agua", "pedra"). Passada maior correndo. Use parar_andar ao sumir.
func andar(chave: String, pos: Vector3, superficie := "terra", volume := 0.0) -> void:
	if not ligado:
		return
	var P: Dictionary = _cfg.get("passo", {})
	var a = _andar.get(chave)
	if a == null:
		_andar[chave] = {"pos": pos, "acum": 0.0, "t": _relogio}
		return
	var dt := maxf(_relogio - float(a.t), 1e-3)
	var dx := Vector2(pos.x - a.pos.x, pos.z - a.pos.z).length()
	a.pos = pos
	a.t = _relogio
	if dx > 3.0:  # teleporte (névoa enfeitiçada, renascer): não conta
		a.acum = 0.0
		return
	var vel := dx / dt
	var passada := lerpf(float(P.get("passada_andando_m", 0.75)), float(P.get("passada_correndo_m", 1.25)), clampf(vel / float(P.get("vel_corrida", 4.5)), 0.0, 1.0))
	a.acum += dx
	if a.acum >= passada:
		a.acum = 0.0
		tocar("passo." + superficie, pos, volume)


func parar_andar(chave: String) -> void:
	_andar.erase(chave)


## Troca o leito de ambiente ("floresta", "nevoa"; "" = silêncio) com fade cruzado.
func ambiente(nome: String) -> void:
	if not ligado:
		return
	if nome == _amb_nome:
		return
	_amb_nome = nome
	var A: Dictionary = _cfg.get("ambientes", {})
	var velho := _amb_ativo
	_amb_ativo = 1 - _amb_ativo
	_amb_alvo_db[velho] = SILENCIO_DB
	if nome == "" or not A.has(nome):
		_amb_alvo_db[_amb_ativo] = SILENCIO_DB
		return
	var p: AudioStreamPlayer = _amb[_amb_ativo]
	var s = load(BASE + str(A[nome].arquivo))
	if s is AudioStreamOggVorbis:
		s.loop = true
	p.stream = s
	p.volume_db = SILENCIO_DB
	# começa num ponto aleatório: a mesma volta não soa idêntica a cada troca
	p.play(_rng.randf() * maxf(0.0, s.get_length() - 1.0) if s != null else 0.0)
	_amb_alvo_db[_amb_ativo] = float(A[nome].get("volume_db", 0.0))


## Intensidade do combate 0..1 (0 = calmo). Sobe em ~1,5 s e desce em ~5 s; as camadas
## entram em ordem: tensão (ambiente) → drone → taiko.
func combate(intensidade: float) -> void:
	_intens_alvo = clampf(intensidade, 0.0, 1.0)


## Abaixa Ambiente e Música por `dur` s (execução, aparo perfeito, morte).
func abafar(db: float, dur: float) -> void:
	if db < _abafa_db or _abafa_t >= _abafa_dur:
		_abafa_db = db
	_abafa_t = 0.0
	_abafa_dur = maxf(dur, 0.05)


## Evento de acerto pelo modelo do alvo (tabela "acerto_por_modelo"); chute → corpo.chute.
func evento_acerto(modelo: String, chute := false, escudo := false) -> String:
	if chute:
		return "corpo.chute"
	var M: Dictionary = _cfg.get("acerto_por_modelo", {})
	if escudo and M.has("escudo"):
		return str(M.escudo)
	return str(M.get(modelo, M.get("_padrao", "espada.acerto_carne")))


## Para tudo (troca de cena, menu).
func parar_tudo() -> void:
	for voz in _vozes3d + _vozes2d:
		voz.p.stop()
		voz.ev = ""
		voz.pri = 0
	_lacos.clear()
	_andar.clear()


# ------------------------------------------------------------------ interno

func _resolver(evento: String) -> String:
	if eventos.has(evento):
		return evento
	return str(apelidos.get(evento, evento))


func _sortear(nome: String, lista: Array) -> AudioStream:
	if lista.size() == 1:
		return lista[0]
	var ant := int(_ultima_var.get(nome, -1))
	var i := _rng.randi_range(0, lista.size() - 2)
	if i >= ant and ant >= 0:
		i += 1
	_ultima_var[nome] = i
	return lista[i]


## Voz livre; senão rouba a mais velha do mesmo evento (acima do limite) ou a de menor prioridade.
func _pegar_voz(vozes: Array, nome: String, maximo: int, pri: int):
	var mesmas: Array = []
	var livre = null
	for v in vozes:
		var tocando: bool = v.p.playing
		if not tocando:
			if livre == null:
				livre = v
			continue
		if v.ev == nome:
			mesmas.append(v)
	if mesmas.size() >= maximo:
		var velha = mesmas[0]
		for v in mesmas:
			if v.t < velha.t:
				velha = v
		return velha
	if livre != null:
		return livre
	var alvo = null
	for v in vozes:
		if v.pri <= pri and (alvo == null or v.pri < alvo.pri or (v.pri == alvo.pri and v.t < alvo.t)):
			alvo = v
	return alvo


func _process(dt: float) -> void:
	_relogio += dt
	# abafamento: volta em rampa na metade final
	var ab := 0.0
	if _abafa_t < _abafa_dur:
		_abafa_t += dt
		var k := clampf(_abafa_t / _abafa_dur, 0.0, 1.0)
		ab = _abafa_db * (1.0 if k < 0.5 else (1.0 - k) * 2.0)
	# ambiente
	var troca := float(_cfg.get("troca_ambiente_s", 2.5))
	for i in _amb.size():
		var p: AudioStreamPlayer = _amb[i]
		var alvo: float = _amb_alvo_db[i] + ab
		p.volume_db = move_toward(p.volume_db, alvo, dt * 60.0 / troca)
		if p.playing and _amb_alvo_db[i] <= SILENCIO_DB and p.volume_db <= SILENCIO_DB + 0.5:
			p.stop()
	# música de combate
	var M: Dictionary = _cfg.get("musica", {})
	var tau := float(M.get("sobe_s", 1.5)) if _intens_alvo > _intens else float(M.get("desce_s", 5.0))
	_intens = move_toward(_intens, _intens_alvo, dt / maxf(tau, 0.01))
	if _intens > 0.01:
		_mus_silencio = 0.0
		if not _mus_tocando:
			_mus_tocando = true
			for c in _mus.values():
				c.p.volume_db = SILENCIO_DB
				c.p.play(0.0)   # todas juntas do início: ficam em fase (mesmo comprimento)
	elif _mus_tocando:
		_mus_silencio += dt
		if _mus_silencio > float(M.get("para_apos_s", 6.0)):
			_mus_tocando = false
			for c in _mus.values():
				c.p.stop()
	if _mus_tocando:
		for c in _mus.values():
			var g := smoothstep(c.de, c.ate, _intens)
			c.p.volume_db = (c.db + linear_to_db(g) + ab) if g > 0.001 else SILENCIO_DB
