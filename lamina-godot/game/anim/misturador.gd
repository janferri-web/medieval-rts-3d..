class_name Misturador
extends RefCounted
## Misturador de animações por personagem: porte do que o `Avatar` do navegador faz com o
## AnimationMixer do three.js (coroas/src/units/Avatar.ts).
##
## - `tocar(nome, fade, reiniciar)`  = Avatar.play: o clipe novo entra em `fade` s, o anterior sai;
##   entre ciclos de locomoção a fase normalizada passa adiante (não troca o pé).
## - `amostrar(u)`                   = Avatar.sample: congela o clipe atual na fração u (0..1) — os
##   golpes são amostrados pela fase da simulação (o impacto do clipe cai no instante do dano).
## - `locomover(nos, ritmo, fade)`   = Avatar.locomote: vários ciclos na MESMA fase, com pesos que
##   convergem suavemente (mistura direcional andando travado no alvo).
##
## Quem calcula a pose é um AnimationTree com `VAGAS` entradas (AnimationNodeAnimation → TimeSeek),
## somadas por uma cadeia de Blend2 normalizada: pose = Σ pesoᵢ·poseᵢ / Σ pesoᵢ. Cada quadro o
## misturador escolhe as ações de maior peso, põe cada uma numa vaga e manda buscar o tempo exato.

const VAGAS := 6

## Ação (equivalente ao AnimationAction do three): tempo, peso, ritmo e esmaecimento.
class Acao:
	var nome: String
	var dur: float = 1.0
	var laco: bool = true
	var tempo: float = 0.0
	var escala_tempo: float = 1.0
	var peso: float = 0.0
	var fade_de: float = 0.0
	var fade_para: float = 0.0
	var fade_t: float = 0.0
	var fade_dur: float = 0.0
	var tocando: bool = false
	var vaga: int = -1

	func esmaecer(para: float, d: float) -> void:
		fade_de = peso
		fade_para = para
		fade_t = 0.0
		fade_dur = maxf(0.0, d)
		if fade_dur <= 0.0:
			peso = para

	func parar_fade() -> void:
		fade_dur = 0.0

	func avancar(dt: float) -> void:
		if fade_dur > 0.0:
			fade_t += dt
			var k := minf(1.0, fade_t / fade_dur)
			peso = lerpf(fade_de, fade_para, k)
			if k >= 1.0:
				fade_dur = 0.0
				if peso <= 0.0:
					tocando = false
		tempo += escala_tempo * dt
		if laco:
			tempo = fposmod(tempo, dur)
		else:
			tempo = clampf(tempo, 0.0, dur * 0.9999)

var arvore: AnimationTree
var _raiz: AnimationNodeBlendTree
var _anims: Array[AnimationNodeAnimation] = []
var _vaga_acao: Array = []           # vaga → Acao (ou null)
var _player: AnimationPlayer
var acoes := {}                       # nome → Acao
var atual: Acao = null
var nome_atual := ""
var relogio := 0.0
## mistura de locomoção ativa (ou null): { acts: {nome: Acao}, alvo: {nome: peso}, fase, ritmo, grupo, fade }
var _mistura = null
var _fase_reinicio := 0.0
var _fim_passada := -INF
## velocidade natural dos clipes (m/s no jogo), de clipes.json → `velocidade`
var velocidades := {}

## Monta a árvore sobre o AnimationPlayer do GLB (o player para de tocar sozinho).
func _init(player: AnimationPlayer, dono: Node, clipes: Dictionary = {}) -> void:
	_player = player
	player.stop()
	player.active = false
	for n in clipes:
		var c: Dictionary = clipes[n]
		if c.has("velocidade"):
			velocidades[n] = float(c.velocidade)
	arvore = AnimationTree.new()
	arvore.name = "Misturador"
	dono.add_child(arvore)
	arvore.anim_player = arvore.get_path_to(player)
	_raiz = AnimationNodeBlendTree.new()
	var idle := _primeiro_clipe()
	for i in VAGAS:
		var a := AnimationNodeAnimation.new()
		a.animation = idle
		_raiz.add_node("a%d" % i, a, Vector2(0, i * 120))
		_anims.append(a)
		_raiz.add_node("s%d" % i, AnimationNodeTimeSeek.new(), Vector2(200, i * 120))
		_raiz.connect_node("s%d" % i, 0, "a%d" % i)
		if i > 0:
			_raiz.add_node("b%d" % i, AnimationNodeBlend2.new(), Vector2(400 + i * 120, i * 120))
			_raiz.connect_node("b%d" % i, 0, "s0" if i == 1 else "b%d" % (i - 1))
			_raiz.connect_node("b%d" % i, 1, "s%d" % i)
		_vaga_acao.append(null)
	_raiz.connect_node("output", 0, "b%d" % (VAGAS - 1))
	arvore.tree_root = _raiz
	arvore.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	arvore.active = true

func _primeiro_clipe() -> String:
	for n in ["klIdle", "swGuard", "idle"]:
		if _player.has_animation(n):
			return n
	var l := _player.get_animation_list()
	return l[0] if l.size() > 0 else ""

func tem(nome: String) -> bool:
	return _player.has_animation(nome)

func duracao(nome: String) -> float:
	var a := _player.get_animation(nome) if tem(nome) else null
	return a.length if a != null else 0.0

## Velocidade natural (m/s) do ciclo — natSpeed() do main.js.
func vel_natural(nome: String) -> float:
	var v: float = velocidades.get(nome, 1.0)
	return v if v > 0.0 else 1.0

func _acao(nome: String) -> Acao:
	var a: Acao = acoes.get(nome)
	if a == null:
		a = Acao.new()
		a.nome = nome
		var an := _player.get_animation(nome)
		a.dur = maxf(1e-3, an.length) if an != null else 1.0
		a.laco = an != null and an.loop_mode != Animation.LOOP_NONE
		acoes[nome] = a
	return a

func _eh_loco(a: Acao) -> bool:
	return velocidades.has(a.nome)

## Avatar.play
func tocar(nome: String, fade: float = 0.25, reiniciar: bool = false, escala: float = 1.0) -> void:
	if not tem(nome):
		return
	if _mistura != null:
		var fase: float = _mistura.fase
		var manter: Acao = _mistura.acts.get(nome)
		_sair_mistura(fade)
		var a := manter if manter != null else _acao(nome)
		a.parar_fade()
		if manter == null:
			a.tempo = 0.0
		a.escala_tempo = escala
		a.tocando = true
		if _eh_loco(a):
			a.tempo = fase * a.dur
		if manter != null:
			a.peso = maxf(a.peso, 0.0)
			a.esmaecer(1.0, fade)
		else:
			a.peso = 0.0
			a.esmaecer(1.0, fade)
		atual = a
		nome_atual = nome
		return
	if nome_atual == nome and not reiniciar:
		return
	var acao := _acao(nome)
	var ant := atual
	acao.tempo = 0.0
	acao.escala_tempo = escala
	acao.tocando = true
	acao.parar_fade()
	if ant != null and ant != acao:
		if _eh_loco(ant) and _eh_loco(acao):
			acao.tempo = (ant.tempo / ant.dur) * acao.dur
		# crossFadeTo: o anterior sai e o novo entra no mesmo tempo
		acao.peso = 0.0
		acao.esmaecer(1.0, fade)
		ant.esmaecer(0.0, fade)
	else:
		acao.peso = 1.0
	atual = acao
	nome_atual = nome

## Avatar.sample: congela o clipe atual na fração u.
func amostrar(u: float) -> void:
	if atual == null:
		return
	atual.escala_tempo = 0.0
	atual.tempo = clampf(u, 0.0, 0.9999) * atual.dur

## Avatar.locomote: nós = [[nome, peso], ...]; ritmo em ciclos/s.
func locomover(nos: Array, ritmo: float, fade: float = 0.25) -> void:
	var b = _mistura
	if b == null:
		b = {"acts": {}, "alvo": {}, "fase": 0.0, "ritmo": ritmo, "grupo": 1.0, "fade": fade}
		_mistura = b
		var ant := atual
		var ant_loco := ant if ant != null and _eh_loco(ant) else null
		if relogio - _fim_passada < 0.28:
			b.fase = _fase_reinicio
		if ant_loco != null:
			b.fase = ant_loco.tempo / ant_loco.dur
		if ant != null:
			var dentro := false
			for par in nos:
				if par[0] == ant.nome:
					dentro = true
			if not dentro:
				ant.esmaecer(0.0, fade)
				b.grupo = 0.0
			else:
				b.acts[ant.nome] = ant
		nome_atual = "~loco"
	b.ritmo = ritmo
	b.fade = fade
	for k in b.alvo.keys():
		b.alvo[k] = 0.0
	for par in nos:
		var n: String = par[0]
		if not tem(n):
			continue
		b.alvo[n] = float(par[1])
		if not b.acts.has(n):
			var a := _acao(n)
			a.parar_fade()
			a.escala_tempo = 0.0
			a.peso = 0.0
			a.tempo = b.fase * a.dur
			a.tocando = true
			b.acts[n] = a

func _sair_mistura(fade: float) -> void:
	var b = _mistura
	if b == null:
		return
	_fase_reinicio = b.fase
	_fim_passada = relogio
	_mistura = null
	for n in b.acts:
		var a: Acao = b.acts[n]
		# continuam andando enquanto somem
		a.escala_tempo = b.ritmo * a.dur
		if a.peso > 0.0:
			a.esmaecer(0.0, fade)
		else:
			a.tocando = false
	atual = null

func _atualizar_mistura(passo: float) -> void:
	var b = _mistura
	b.fase = fposmod(b.fase + b.ritmo * passo, 1.0)
	var grupo_ant: float = b.grupo
	b.grupo = minf(1.0, b.grupo + passo / maxf(0.05, b.fade))
	var k := 1.0 - exp(-9.0 * passo)
	var ws := {}
	var soma := 0.0
	for n in b.acts:
		var a: Acao = b.acts[n]
		var w := a.peso / maxf(1e-3, grupo_ant)
		var t: float = b.alvo.get(n, 0.0)
		var nw := t if absf(t - w) < 0.005 else w + (t - w) * k
		ws[n] = nw
		soma += nw
	var melhor: Acao = null
	var bw := -1.0
	for n in b.acts:
		var a: Acao = b.acts[n]
		var w: float = ws[n] / soma if soma > 1e-4 else 0.0
		a.tempo = b.fase * a.dur
		a.peso = w * b.grupo
		a.escala_tempo = 0.0
		if w > bw:
			bw = w
			melhor = a
	if melhor != null:
		atual = melhor

## Fase da locomoção misturada (ou −1 fora dela).
func fase_loco() -> float:
	return _mistura.fase if _mistura != null else -1.0

## Avança `dt` s (0 = só reaplica a pose) e escreve na árvore.
func atualizar(dt: float) -> void:
	relogio += dt
	if _mistura != null:
		_atualizar_mistura(dt)
	var vivas: Array = []
	for n in acoes:
		var a: Acao = acoes[n]
		if not a.tocando:
			continue
		var na_mistura: bool = _mistura != null and _mistura.acts.has(n)
		if na_mistura:
			# o tempo e o peso vêm da mistura; só o esmaecimento de saída de quem não está nela
			pass
		else:
			a.avancar(dt)
		if a.peso > 1e-4 or a == atual or na_mistura:
			vivas.append(a)
		elif not a.tocando:
			a.vaga = -1
	# as de maior peso ganham as vagas
	vivas.sort_custom(func(x: Acao, y: Acao) -> bool: return x.peso > y.peso)
	if vivas.size() > VAGAS:
		for i in range(VAGAS, vivas.size()):
			var a: Acao = vivas[i]
			if a.vaga >= 0:
				_vaga_acao[a.vaga] = null
				a.vaga = -1
		vivas.resize(VAGAS)
	# libera vagas de quem saiu
	for i in VAGAS:
		var a = _vaga_acao[i]
		if a != null and not vivas.has(a):
			a.vaga = -1
			_vaga_acao[i] = null
	for a in vivas:
		if a.vaga < 0:
			for i in VAGAS:
				if _vaga_acao[i] == null:
					_vaga_acao[i] = a
					a.vaga = i
					if _anims[i].animation != StringName(a.nome):
						_anims[i].animation = a.nome
					break
	# pesos por vaga → cadeia normalizada de Blend2
	var acum := 0.0
	for i in VAGAS:
		var a = _vaga_acao[i]
		var w: float = a.peso if a != null else 0.0
		if a != null and w <= 1e-4 and a == atual:
			w = 1e-3
		if a != null:
			arvore.set("parameters/s%d/seek_request" % i, clampf(a.tempo, 0.0, a.dur))
		acum += w
		if i > 0:
			arvore.set("parameters/b%d/blend_amount" % i, w / acum if acum > 1e-6 else 0.0)
	arvore.advance(0.0)
