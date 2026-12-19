extends Node
## Ponte entre a simulação e o Som (autoload res://audio/som.gd) — design/audio/som-missao1.md §5.
##
## - evento(e): cada evento da sim (jogo._eventos, no passo em que acontece) vira som NO QUADRO do
##   impacto: o som sai do evento, nunca da entrada, e o hit-stop não o atrasa (o evento já saiu).
## - _process: intensidade do combate → Som.combate (sobe quando um inimigo engaja, cai 4 s depois
##   do último), névoa enfeitiçada → Som.ambiente, passos do herói pela superfície e dos bichos.
## - registro: [{q (quadro), t (s), ev (evento da sim), som}] para o teste de sincronia.

## Segundos que a música segura depois que o último inimigo some.
const SEGURA_S := 4.0
## Raio (m) em que um inimigo acordado conta como «em combate» (o mesmo de prova_cena).
const RAIO_COMBATE := 22.0
## Passos de inimigos: só os N mais perto, até D m.
const PASSOS_N := 6
const PASSOS_D := 20.0
## Bichos grandes e rivais nomeados: o combate vai ao máximo (o taiko entra acima de 0,6).
const FORTES := {"urso": true, "javali": true, "centopeia": true}
const PASSO_POR_TIPO := {"lobo": "lobo", "urso": "urso", "javali": "javali"}
const SEM_PASSO := {"aranha": true, "centopeia": true, "cobra": true}
const CALMOS := {"corre": true, "rendido": true, "rende": true, "ajoelhado": true, "sentado": true, "desistiu": true, "dead": true}
## Nomes dos ganchos _som() antigos que a ponte já toca pelos eventos (com posição).
const COBERTOS := {"glint": true, "hit": true, "postureBreak": true, "parry": true, "guardBreak": true, "issen": true,
	"issenHit": true, "perfectDodge": true, "arrowHit": true, "heal": true, "grito": true, "assassinato": true}

var jogo: Node
var registro: Array = []
var gravar := false

var _som: Node
var _intens := 0.0
var _sem_inimigo := 99.0
var _fogos: Array = []      # [{chave, t}]
var _n_fogo := 0
var _passos_ativos := {}
var _trilhas: Array = []    # segmentos [ax, az, bx, bz] do grafo (chão batido)
var _nevoas: Array = []     # [{x, z, r}]
var _morto := false


func _init(j: Node = null) -> void:
	jogo = j
	name = "PonteSom"


func _ready() -> void:
	_som = get_node_or_null("/root/Som")


## O gancho antigo jogo._som(nome) é coberto por algum evento daqui?
func cobre(nome: String) -> bool:
	return COBERTOS.has(nome)


func _tocar(som: String, pos := Vector3.INF, vol := 0.0, ev := "") -> void:
	if _som == null:
		return
	var p = _som.tocar(som, pos, vol)
	if gravar:
		registro.append({"q": Engine.get_process_frames(), "t": Time.get_ticks_msec() / 1000.0, "ev": ev, "som": som, "tocou": p != null})


func _w():
	return jogo.w if jogo != null else null


func _altura(x: float, z: float) -> float:
	return jogo._chao(x, z) if jogo != null else 0.0


func _pos_xz(x: float, z: float, y := 1.0) -> Vector3:
	return Vector3(x, _altura(x, z) + y, z)


func _pos_ator(a) -> Vector3:
	if a == null:
		return Vector3.INF
	return _pos_xz(float(a.x), float(a.z), 1.0 + float(a.get("y", 0.0)))


func _pos_ev(e: Dictionary, a) -> Vector3:
	if e.get("x") != null and e.get("z") != null:
		return _pos_xz(float(e.x), float(e.z), float(e.get("y", 1.0)) if e.get("y") != null else 1.0)
	return _pos_ator(a)


func _tipo(a) -> String:
	return str(a.get("type", "")) if a != null else ""


func _eh_heroi(id) -> bool:
	var W = _w()
	return W != null and id != null and str(id) == str(W.player.id)


# ------------------------------------------------------------------ eventos da sim

## Um evento da sim, no passo em que aconteceu.
func evento(e: Dictionary) -> void:
	if _som == null:
		return
	var tipo := str(e.get("type", ""))
	var who = e.get("who")
	var a = jogo._ator(who) if who != null and jogo != null else null
	var pos := _pos_ev(e, a)
	var ta := _tipo(a)
	match tipo:
		# ---- espada e corpo
		"swing":
			_tocar("espada.corte_pesado" if e.get("heavy", false) else "espada.corte_leve", _pos_ator(a), 0.0, tipo)
		"enemySwing":
			match ta:
				"lobo": _tocar("lobo.mordida", pos, 0.0, tipo)
				"javali": _tocar("javali.grunhido", pos, 0.0, tipo)
				"urso": _tocar("urso.patada", pos, 0.0, tipo)
				"cobra": _tocar("vibora.sibilo", pos, 0.0, tipo)
				"aranha": _tocar("aranha.cuspe", pos, 0.0, tipo)
				"centopeia": _tocar("centopeia.chocalho", pos, 0.0, tipo)
				_: _tocar("espada.corte_pesado" if e.get("red", false) else "espada.corte_leve", pos, 0.0, tipo)
		"glint":
			var v = jogo.vistas.get(who) if jogo != null else null
			_tocar("espada.brilho", v.ponto_lamina(0.7) if v != null else pos, 0.0, tipo)
		"hit":
			var som: String = _som.evento_acerto(ta, bool(e.get("kick", false)), bool(a.get("escudo", false)) if a != null else false)
			_tocar(som, _pos_xz(float(e.x), float(e.z), 1.15), 2.0 if e.get("heavy", false) else 0.0, tipo)
		"issenHit", "arrowHit":
			_tocar(_som.evento_acerto(ta), pos, 0.0, tipo)
		"issen":
			_tocar("espada.corte_pesado", _pos_ator(a), 0.0, tipo)
		"block":
			_tocar("espada.bloqueio", pos, 0.0, tipo)
		"parry":
			_tocar("espada.aparo_perfeito", pos, 0.0, tipo)   # abafa a música −6 dB por 0,3 s (tabela)
		"deflect", "foeGuard":
			_tocar("espada.desvio", pos, 0.0, tipo)
		"guardBreak":
			_tocar("espada.quebra_guarda", _pos_ator(jogo._ator(jogo.w.player.id)), 0.0, tipo)
		"postureBreak":
			_tocar("espada.postura_quebra", pos, 0.0, tipo)
		"finisherStart":
			# um respiro de silêncio antes do golpe: ambiente e música somem
			_som.abafar(-30.0, 0.7)
		"finisher":
			_tocar("espada.execucao", _pos_xz(float(e.x), float(e.z), 1.25), 0.0, tipo)
		"dodge":
			_tocar("corpo.esquiva", _pos_ator(a), 0.0, tipo)
		"perfectDodge":
			_tocar("corpo.esquiva_perfeita", Vector3.INF, 0.0, tipo)
		"jump", "vault":
			_tocar("corpo.pulo", pos, 0.0, tipo)
		"land":
			_tocar("corpo.aterrissar_forte" if e.get("hard", false) else "corpo.aterrissar", _pos_xz(float(e.x), float(e.z), 0.1), 0.0, tipo)
		"leapLand", "plunge":
			_tocar("corpo.aterrissar_forte", _pos_xz(float(e.x), float(e.z), 0.1), 0.0, tipo)
		"hurt":
			if _eh_heroi(who):
				_tocar("heroi.dano_forte" if e.get("heavy", false) or e.get("knock", false) else "heroi.dano", Vector3.INF, 0.0, tipo)
		"exausto", "semFolego":
			if _eh_heroi(who):
				_tocar("heroi.exausto", Vector3.INF, 0.0, tipo)
		"death":
			if not _eh_heroi(who):
				_tocar("corpo.queda", _pos_xz(float(e.x), float(e.z), 0.3), 0.0, tipo)
				match ta:
					"lobo": _tocar("lobo.ganido", pos, 0.0, tipo)
					"javali": _tocar("javali.grunhido", pos, -4.0, tipo)
					"aranha": _tocar("aranha.passos", pos, 0.0, tipo)
		"morte":
			_morto = true
			_som.combate(0.0)
			_intens = 0.0
			_tocar("heroi.morte", Vector3.INF, 0.0, tipo)
		"renascer", "provaRetorno":
			_morto = false
			_tocar("ui.renascer", Vector3.INF, 0.0, tipo)
		"heal":
			_tocar("ui.cura", Vector3.INF, 0.0, tipo)
		"pegou", "recompensa":
			_tocar("ui.coleta", Vector3.INF, 0.0, tipo)
		# ---- criaturas (avisos furam a música: prioridade + abafamento na tabela)
		"rugido", "grito":
			_tocar("centopeia.investida" if ta == "centopeia" else "urso.rugido", pos, 0.0, tipo)
		"investidaAviso":
			match str(e.get("tipo", ta)):
				"javali": _tocar("javali.investida", pos, 0.0, tipo)
				"centopeia": _tocar("centopeia.investida", pos, 0.0, tipo)
				"urso": _tocar("urso.rugido", pos, 0.0, tipo)
		"investidaBate":
			_tocar("espada.acerto_madeira", pos, 0.0, tipo)
			_tocar("corpo.aterrissar_forte", pos, 0.0, tipo)
		"foeStep":
			if ta == "aranha":
				_tocar("aranha.passos", pos, -3.0, tipo)
			elif ta == "centopeia":
				_tocar("centopeia.chocalho", pos, -3.0, tipo)
		"aranhaDesce":
			_tocar("aranha.desce", pos, 0.0, tipo)
		"preso":
			_tocar("aranha.cuspe" if str(e.get("por", "")).contains("teia") or str(e.get("por", "")).contains("aranha") else "perigo.rede", pos, 0.0, tipo)
		"poisoned":
			if _eh_heroi(who):
				_tocar("perigo.veneno", pos, 0.0, tipo)
		# ---- perigos
		"perigoVeneno":
			_tocar("perigo.veneno", pos, 0.0, tipo)
		"perigoAviso":
			_tocar("perigo.pedras", _pos_xz(float(e.x), float(e.z), 0.5), 0.0, tipo)
		"perigoTora":
			_tocar("perigo.tora", pos, 0.0, tipo)
		"perigoRede":
			_tocar("perigo.rede", pos, 0.0, tipo)
		"perigoEstacas":
			_tocar("perigo.estacas", pos, 0.0, tipo)
		"perigoFio":
			_tocar("perigo.sininhos", pos, 0.0, tipo)
		"perigoEnxame":
			var k := "enxame:" + str(e.get("id", ""))
			if e.get("ativo", true):
				_som.laco(k, "perigo.enxame", _pos_xz(float(e.x), float(e.z), 1.5))
				if gravar:
					registro.append({"q": Engine.get_process_frames(), "t": Time.get_ticks_msec() / 1000.0, "ev": tipo, "som": "perigo.enxame", "tocou": true})
			else:
				_som.parar_laco(k)
		"perigoFogo":
			_tocar("perigo.fogo_acende", pos, 0.0, tipo)
			_n_fogo += 1
			var kf := "fogo:%d" % _n_fogo
			_som.laco(kf, "perigo.fogo", pos)
			_fogos.append({"chave": kf, "t": _dura_fogo(str(e.get("id", "")))})
			while _fogos.size() > 4:   # no máximo 4 laços de fogo (o resto é visual)
				_som.parar_laco(_fogos.pop_front().chave)
		# ---- prova (Missão 1)
		"provaInicio":
			_tocar("ui.titulo", Vector3.INF, 0.0, tipo)
			_som.ambiente("floresta")
		"tocarPedra":
			if e.get("nova", true):
				_tocar("ui.pedra_acesa", Vector3.INF, 0.0, tipo)
		"descanso":
			_tocar("ui.pedra_acesa", Vector3.INF, 0.0, tipo)
		"enfeiticada":
			_tocar("nevoa.enfeiticada", Vector3.INF, 0.0, tipo)
		"provaFim":
			if e.get("sucesso", false):
				_som.combate(0.0)
				_tocar("ui.chegada", Vector3.INF, 0.0, tipo)
		"provaFalha":
			_tocar("ui.falha", Vector3.INF, 0.0, tipo)


func _dura_fogo(id: String) -> float:
	if jogo != null and jogo.prova != null:
		for d in jogo.prova.M.get("perigos", []):
			if str(d.get("id", "")) == id:
				return float(d.get("dura", d.get("fogo", {}).get("queima", 7.0)))
	return 7.0


# ------------------------------------------------------------------ a cada quadro

func _process(dt: float) -> void:
	var W = _w()
	if _som == null or W == null or W.is_empty() or not jogo.pronto:
		return
	if _trilhas.is_empty() and _nevoas.is_empty():
		_preparar()
	for f in _fogos.duplicate():
		f.t -= dt
		if f.t <= 0.0:
			_som.parar_laco(f.chave, 1.0)
			_fogos.erase(f)
	var p = W.player
	_combate(W, p, dt)
	# névoa enfeitiçada: dentro do raio, o leito vira «nevoa» (pássaros calam)
	var na_nevoa := false
	for n in _nevoas:
		if Vector2(p.x - n.x, p.z - n.z).length() < n.r:
			na_nevoa = true
	_som.ambiente("nevoa" if na_nevoa else "floresta")
	# passos do herói (só no chão e vivo)
	if p.alive and not _morto and float(p.get("y", 0.0)) < 0.05 and not ["dodge", "jump", "hit", "dead"].has(str(p.state)):
		_som.andar("heroi", _pos_xz(p.x, p.z, 0.05), _superficie(p.x, p.z))
	else:
		_som.parar_andar("heroi")
	_passos_inimigos(W, p)


func _combate(W, p, dt: float) -> void:
	var n := 0
	var forte := false
	for e in W.actors:
		if e.team != "enemy" or not e.alive or e.get("dormente", false) or e.get("hidden", false) or e.get("fora", false) or CALMOS.has(str(e.state)):
			continue
		if Vector2(e.x - p.x, e.z - p.z).length() < RAIO_COMBATE:
			n += 1
			if FORTES.has(str(e.get("type", ""))) or e.get("nomeado", false):
				forte = true
	if _morto or not p.alive:
		n = 0
	if n > 0:
		_sem_inimigo = 0.0
		_intens = clampf(0.35 + 0.15 * n, 0.0, 1.0)
		if forte:
			_intens = maxf(_intens, 0.9)
	else:
		_sem_inimigo += dt
		if _sem_inimigo > SEGURA_S:
			_intens = 0.0
	_som.combate(_intens)


func _passos_inimigos(W, p) -> void:
	var perto: Array = []
	for e in W.actors:
		if e.team != "enemy" or not e.alive or e.get("hidden", false) or SEM_PASSO.has(str(e.get("type", ""))):
			continue
		var d := Vector2(e.x - p.x, e.z - p.z).length()
		if d < PASSOS_D:
			perto.append([d, e])
	perto.sort_custom(func(a, b): return a[0] < b[0])
	var agora := {}
	for i in mini(PASSOS_N, perto.size()):
		var e = perto[i][1]
		var k := "pe:" + str(e.id)
		agora[k] = true
		var sup: String = PASSO_POR_TIPO.get(str(e.get("type", "")), "guerreiro")
		_som.andar(k, _pos_xz(e.x, e.z, 0.05), sup)
	for k in _passos_ativos:
		if not agora.has(k):
			_som.parar_andar(k)
	_passos_ativos = agora


## Superfície sob (x, z): água rasa, pedra (rocha/estrutura), terra (trilha batida) ou folhas.
func _superficie(x: float, z: float) -> String:
	var T = jogo.T
	if T != null:
		var ch: float = T.chao(x, z)
		var ag: float = T.aguaEm(x, z)
		if not is_nan(ag) and ag > ch + 0.03:
			return "agua"
		if T.alturaEm(x, z) > ch + 0.2:
			return "pedra"
	for s in _trilhas:
		var dx: float = s[2] - s[0]
		var dz: float = s[3] - s[1]
		var L := dx * dx + dz * dz
		var t := 0.0 if L < 1e-6 else clampf(((x - s[0]) * dx + (z - s[1]) * dz) / L, 0.0, 1.0)
		if Vector2(s[0] + dx * t - x, s[1] + dz * t - z).length() < 2.2:
			return "terra"
	return "folhas"


func _preparar() -> void:
	if jogo == null or jogo.prova == null:
		_trilhas = [[0.0, 0.0, 0.0, 0.0]]
		return
	var M: Dictionary = jogo.prova.M
	var G: Dictionary = M.get("grafo", {})
	var nos := {}
	for n in G.get("nos", []):
		nos[str(n.id)] = n
	for ar in G.get("arestas", []):
		var a = nos.get(str(ar[0]))
		var b = nos.get(str(ar[1]))
		if a != null and b != null:
			_trilhas.append([float(a.x), float(a.z), float(b.x), float(b.z)])
	for zz in M.get("zonas", []):
		if str(zz.get("tipo", "")) == "nevoa" and zz.get("enfeiticada", false):
			_nevoas.append({"x": float(zz.x), "z": float(zz.z), "r": float(zz.get("r", 10.0))})
	if _nevoas.is_empty():
		for ef in M.get("enfeiticadas", []):
			var en: Dictionary = ef.get("entrada", {})
			_nevoas.append({"x": float(en.get("x", 0.0)), "z": float(en.get("z", 0.0)), "r": float(ef.get("nevoa", {}).get("r", 10.0))})
	if _trilhas.is_empty():
		_trilhas = [[0.0, 0.0, 0.0, 0.0]]
