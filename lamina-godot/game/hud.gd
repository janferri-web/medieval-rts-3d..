class_name HudJogo
extends Control
## Interface da luta (porte de `updateHud` e `drawOverlay` de coroas/src/lamina/main.js, com o
## fôlego da jornada): vida (com o rastro claro que demora a cair), postura, fôlego, as três pedras
## de foco, a arma empunhada, combo, aviso central, números de dano das flechas, alvo travado,
## aviso de golpe imbloqueável, brilho do aço antes do golpe e o círculo de "postura quebrada".
## Sem nome e sem vida dos inimigos (pedido do usuário): deles só aparece a postura, quando carregada.

## R1: raio (m), comprimento e espessura (px) da cunha, α, últimos s de pulso, pulso (Hz), teto
const R1 := {"raio": 12.0, "comp": 60.0, "esp": 6.0, "alfa": 0.8, "pulso": 0.4, "hz": 6.0, "max": 3, "red": 1.5, "some": 0.1}
## R2: raio (m) de inimigo, s sem dano, s para sumir e para voltar
const R2 := {"raio": 15.0, "calma": 3.0, "some": 0.5, "volta": 0.15, "vidaBaixa": 0.3}
## E2 (estilos-luta §2.9): linha de mira — s antes do tiro, alcance (m), espessura (px), α
const E2 := {"vermelha": 0.2, "antes": 0.6, "raio": 40.0, "esp": 1.5, "alfa": 0.75, "miraPadrao": 0.6}
## estados de mira (tiro à distância): o tempo total vem de F.tiro.mira (arqueiro) ou E2.miraPadrao
const MIRAS := {"mira": true, "teia": true}
## estados de preparo (o golpe vem): o `attack` antes do impacto e as miras/avisos dos cérebros
const PREPAROS := {"attack": true, "mira": true, "aviso": true, "investida": true, "teia": true, "kunai": true}

var camera: Camera3D
var w = null
var altura: Callable = func(_x: float, _z: float) -> float: return 0.0
var finisher_range := 2.6
var fonte: Font
var _hp_lag := 1.0
var _hp_lag_t := 0.0
var _callout := ""
var _callout_cor := Color.WHITE
var _callout_t := 9.0
var _banner := ""
var _banner_t := 9.0
var _tint := Color(0, 0, 0, 0)
var _tint_t := 0.0
var _tint_dur := 0.25
var _combo_pop := 0.0
var _ult_combo := 0
var _nums: Array = []      # { p: Vector3, txt, cor, big, t }
var glints := {}           # id → w.t do brilho
var vistas := {}           # id → VistaAtor (brilho do aço)
var relogio := 0.0
var faixas := 0.0
## nome sobre as barras (vazio = sem nome; o nome japonês do herói ainda não foi escolhido)
var nome_heroi := ""          # barras de cinema da execução
## jornada: o que dá para fazer perto (o toque desenha o botão "Usar"; aqui só sem toque)
var prompt_txt := ""
var prompt_bloqueado := false
var mostrar_prompt := true
var _local := ""
var _local_t := 9.0
var _toasts: Array = []     # { txt, sub, cor, t }
var _pulsos := {}           # id → tempo desde a quebra de postura (anel que se abre)
var morte := 0.0            # 0..1, tela de morte da jornada
var _morte_alvo := 0.0
## sem nenhum texto (Missão 1: só os cartões da prova): sem faixa, nome de lugar, avisos, rótulo da
## arma nem as letras da tela de morte
var sem_texto := false
## R2 (sensacao-combate.md §9): α das vitais; some fora da luta, volta no perigo
var vitais_a := 1.0
var _sem_dano_t := 99.0
var _hp_ant := -1.0
var _vitais: Control = null
## R1: inimigos em preparo fora do quadro {id: t desde que saiu do preparo (-1 = ainda em preparo)}
var _ameacas := {}

func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	fonte = ThemeDB.fallback_font
	_vitais = Control.new()
	_vitais.name = "Vitais"
	_vitais.set_anchors_preset(Control.PRESET_FULL_RECT)
	_vitais.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_vitais.draw.connect(_desenhar_vitais)
	add_child(_vitais)

func callout(t: String, cor := Color.WHITE) -> void: # não desenha (sem texto na luta)
	_callout = t
	_callout_cor = cor
	_callout_t = 0.0

func banner(t: String) -> void:
	_banner = t
	_banner_t = 0.0

## Sem texto na luta: callout() e numero() não desenham nada (ficam só para não quebrar chamadas).
## Pulso na barra de postura do inimigo `id` (quebra de postura).
func pulso_postura(id) -> void:
	if id != null:
		_pulsos[id] = 0.0

## Nome do lugar ao entrar (jLocal do navegador).
func local_(nome: String) -> void:
	_local = nome
	_local_t = 0.0

## Aviso empilhado à direita (pegou item, técnica aprendida...).
func toast(txt: String, sub := "", cor := Color("#a8d88a")) -> void:
	_toasts.append({"txt": txt, "sub": sub, "cor": cor, "t": 0.0})
	while _toasts.size() > 5:
		_toasts.pop_front()

func mostrar_morte(on: bool) -> void:
	_morte_alvo = 1.0 if on else 0.0

func tint(cor: Color, alfa: float, dur := 0.25) -> void:
	_tint = Color(cor.r, cor.g, cor.b, alfa)
	_tint_t = dur
	_tint_dur = dur

func numero(_p: Vector3, _txt: String, _cor: Color, _big := false) -> void:
	pass

func atualizar(dt: float) -> void:
	relogio += dt
	_callout_t += dt
	_banner_t += dt
	_local_t += dt
	_tint_t -= dt
	for tt in _toasts:
		tt.t += dt
	for id in _pulsos.keys():
		_pulsos[id] += dt
		if _pulsos[id] > 0.6:
			_pulsos.erase(id)
	while _toasts.size() > 0 and _toasts[0].t > 4.3:
		_toasts.pop_front()
	morte += (_morte_alvo - morte) * (1.0 - exp(-4.0 * dt))
	_combo_pop = maxf(0.0, _combo_pop - dt * 4.0)
	for n in _nums:
		n.t += dt
	while _nums.size() > 0 and _nums[0].t > 0.9:
		_nums.pop_front()
	if w != null:
		var p: Dictionary = w.player
		var f: float = p.hp / p.maxHp
		if f < _hp_lag:
			_hp_lag_t += dt
			if _hp_lag_t > 0.35:
				_hp_lag = maxf(f, _hp_lag - dt * 1.2)
		else:
			_hp_lag = f
			_hp_lag_t = 0.0
		var n: int = w.combo.n
		if n != _ult_combo and n >= 2:
			_combo_pop = 1.0
		_ult_combo = n
		faixas += ((1.0 if p.state == "finisher" else 0.0) - faixas) * (1.0 - exp(-8.0 * dt))
		_atualizar_vitais(p, dt)
		_atualizar_ameacas(p, dt)
	queue_redraw()
	if _vitais != null:
		_vitais.modulate.a = vitais_a
		_vitais.queue_redraw()

## R2: some sem inimigo a < 15 m e sem dano por 3 s; volta em 0,15 s com dano, cura, perigo ou vida baixa.
func _atualizar_vitais(p: Dictionary, dt: float) -> void:
	var hp := float(p.hp)
	var mudou := _hp_ant >= 0.0 and absf(hp - _hp_ant) > 0.01
	_hp_ant = hp
	_sem_dano_t = 0.0 if mudou else _sem_dano_t + dt
	var mostrar: bool = mudou or _sem_dano_t < R2.calma or hp < float(p.maxHp) * R2.vidaBaixa or not p.alive \
		or _inimigo_perto(p, R2.raio) or p.state == "finisher"
	if mostrar:
		vitais_a = minf(1.0, vitais_a + dt / R2.volta)
	else:
		vitais_a = maxf(0.0, vitais_a - dt / R2.some)

## Tempo até o golpe de `e` (s), ou -1 se não dá para saber; null = não está em preparo.
func _preparo(e: Dictionary):
	var st := str(e.state)
	if not PREPAROS.has(st):
		return null
	if st == "attack":
		var m = e.get("move")
		if not m is Dictionary or float(e.get("moveT", 0.0)) >= float(m.get("hit", 0.0)):
			return null
		return float(m.hit) - float(e.moveT)
	return 0.2 if e.get("glint", false) else -1.0

func _fora_do_quadro(q: Vector3, tam: Vector2) -> bool:
	if camera == null:
		return false
	if camera.is_position_behind(q):
		return true
	var s := camera.unproject_position(q)
	var m := tam * 0.05
	return s.x < m.x or s.y < m.y or s.x > tam.x - m.x or s.y > tam.y - m.y

## R1: quem está em preparo fora do quadro (e a < 12 m) entra; some 0,1 s depois do golpe ou ao aparecer.
func _atualizar_ameacas(p: Dictionary, dt: float) -> void:
	var tam := get_viewport_rect().size
	var vistos := {}
	for e in w.actors:
		if e.team != "enemy" or not e.alive or e.get("hidden", false) or e.get("dormente", false):
			continue
		if Vector2(e.x - p.x, e.z - p.z).length() > R1.raio:
			continue
		var q := Vector3(e.x, float(altura.call(e.x, e.z)) + 1.2, e.z)
		var fora := _fora_do_quadro(q, tam)
		if _preparo(e) != null and fora:
			vistos[e.id] = true
			_ameacas[e.id] = -1.0
		elif _ameacas.has(e.id) and not fora:
			_ameacas.erase(e.id)
	for id in _ameacas.keys():
		if not vistos.has(id):
			if _ameacas[id] < 0.0:
				_ameacas[id] = 0.0
			_ameacas[id] += dt
			if _ameacas[id] > R1.some:
				_ameacas.erase(id)

## R1: cunhas vermelhas na borda, na direção de quem vai golpear fora do quadro (sem texto).
func _ameacas_fora(p: Dictionary, tam: Vector2) -> void:
	if _ameacas.is_empty() or camera == null:
		return
	var lista := []
	for e in w.actors:
		if _ameacas.has(e.id) and e.alive:
			lista.append([Vector2(e.x - p.x, e.z - p.z).length(), e])
	lista.sort_custom(func(a, b): return a[0] < b[0])
	var b := camera.global_transform.basis
	var fwd := Vector2(-b.z.x, -b.z.z).normalized()
	var dir := Vector2(b.x.x, b.x.z).normalized()
	var c := tam * 0.5
	for k in mini(int(R1.max), lista.size()):
		var e: Dictionary = lista[k][1]
		var to := Vector2(e.x - camera.global_position.x, e.z - camera.global_position.z)
		# direção na tela: x = à direita, y = para baixo (atrás = embaixo)
		var d := Vector2(to.dot(dir), -to.dot(fwd))
		d = d.normalized() if d.length() > 1e-3 else Vector2(0, 1)
		var meia := c - Vector2(14, 14)
		var kk := minf(absf(meia.x / d.x) if absf(d.x) > 1e-4 else 1e9, absf(meia.y / d.y) if absf(d.y) > 1e-4 else 1e9)
		var pc := c + d * kk
		var esc: float = R1.red if e.get("red", false) else 1.0
		var falta = _preparo(e)
		var a: float = R1.alfa
		if _ameacas[e.id] >= 0.0:
			a *= 1.0 - _ameacas[e.id] / R1.some
		elif falta != null and float(falta) >= 0.0 and float(falta) <= R1.pulso:
			a *= 0.55 + 0.45 * sin(relogio * TAU * R1.hz)
		var n := Vector2(-d.y, d.x)
		var L: float = R1.comp * esc * 0.5
		var E: float = R1.esp * esc
		var pts := PackedVector2Array([pc - n * L, pc + n * L, pc + n * L * 0.8 - d * E, pc - d * E * 2.2, pc - n * L * 0.8 - d * E])
		draw_colored_polygon(pts, Color(0.95, 0.08, 0.05, a))

func _proj(p: Vector3):
	if camera == null or camera.is_position_behind(p):
		return null
	return camera.unproject_position(p)

func _barra(r: Rect2, frac: float, cor: Color, fundo := Color(0, 0, 0, 0.5), borda := Color(1, 0.86, 0.7, 0.28)) -> void:
	draw_rect(r, fundo)
	var rr := Rect2(r.position + Vector2(1, 1), Vector2(maxf(0.0, (r.size.x - 2) * clampf(frac, 0.0, 1.0)), r.size.y - 2))
	draw_rect(rr, cor)
	draw_rect(r, borda, false, 1.0)

func _texto(pos: Vector2, t: String, tam: int, cor: Color, alinhar := HORIZONTAL_ALIGNMENT_LEFT, contorno := 3) -> void:
	_texto_em(self, pos, t, tam, cor, alinhar, contorno)

func _texto_em(ci: CanvasItem, pos: Vector2, t: String, tam: int, cor: Color, alinhar := HORIZONTAL_ALIGNMENT_LEFT, contorno := 3) -> void:
	var largura := -1.0
	var p := pos
	if alinhar == HORIZONTAL_ALIGNMENT_CENTER:
		var s := fonte.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, tam)
		p.x -= s.x / 2.0
	elif alinhar == HORIZONTAL_ALIGNMENT_RIGHT:
		var s := fonte.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, tam)
		p.x -= s.x
	if contorno > 0:
		ci.draw_string_outline(fonte, p, t, HORIZONTAL_ALIGNMENT_LEFT, largura, tam, contorno, Color(0, 0, 0, cor.a * 0.8))
	ci.draw_string(fonte, p, t, HORIZONTAL_ALIGNMENT_LEFT, largura, tam, cor)

func _losango(c: Vector2, r: float, cor: Color, cheio: float, borda: Color) -> void:
	_losango_em(self, c, r, cor, cheio, borda)

func _losango_em(ci: CanvasItem, c: Vector2, r: float, cor: Color, cheio: float, borda: Color) -> void:
	var pts := PackedVector2Array([c + Vector2(0, -r), c + Vector2(r, 0), c + Vector2(0, r), c + Vector2(-r, 0)])
	ci.draw_colored_polygon(pts, Color(0, 0, 0, 0.5))
	if cheio > 0.0:
		# enche de baixo para cima: o losango recortado na altura do foco
		var y1 := c.y + r - 2.0 * r * cheio
		var lim := PackedVector2Array()
		for i in 4:
			var a: Vector2 = pts[i]
			var b: Vector2 = pts[(i + 1) % 4]
			if a.y >= y1:
				lim.append(a)
			if (a.y - y1) * (b.y - y1) < 0.0:
				lim.append(a.lerp(b, (y1 - a.y) / (b.y - a.y)))
		if lim.size() >= 3:
			ci.draw_colored_polygon(lim, cor)
	pts.append(pts[0])
	ci.draw_polyline(pts, borda, 1.5)

func _draw() -> void:
	if w == null:
		return
	var tam := get_viewport_rect().size
	var p: Dictionary = w.player
	# tinta da tela (dano, aparo, execução) e vinheta de vida baixa
	if _tint_t > 0.0:
		# segura os primeiros 0,1 s e desbota (sensacao-combate.md §9 R6)
		var a := _tint.a * clampf(_tint_t / maxf(0.01, _tint_dur - 0.1), 0.0, 1.0)
		draw_rect(Rect2(Vector2.ZERO, tam), Color(_tint.r, _tint.g, _tint.b, a * 0.6))
	elif p.alive and p.hp < p.maxHp * 0.3:
		var a := (0.55 + 0.35 * sin(relogio * 1000.0 / 220.0)) * 0.5
		var bw := tam.x * 0.08
		draw_rect(Rect2(0, 0, bw, tam.y), Color(0.6, 0, 0, a * 0.6))
		draw_rect(Rect2(tam.x - bw, 0, bw, tam.y), Color(0.6, 0, 0, a * 0.6))
	# barras de cinema na execução
	if faixas > 0.01:
		var hb := tam.y * 0.11 * faixas
		draw_rect(Rect2(0, 0, tam.x, hb), Color(0, 0, 0, 0.9))
		draw_rect(Rect2(0, tam.y - hb, tam.x, hb), Color(0, 0, 0, 0.9))
	_mundo(p)
	_ameacas_fora(p, tam)
	_linhas_mira(p, tam)
	# nada de faixa nem nome de lugar com inimigo a menos de 15 m (sem texto na luta)
	var perigo := _inimigo_perto(p, 15.0)
	if perigo:
		_banner_t = maxf(_banner_t, 2.4)
		_local_t = maxf(_local_t, 4.2)
	# nome do lugar ao entrar (jornada); sem textos durante a luta
	if w.get("jornada") != null and _local_t < 4.2 and not sem_texto:
		var a := clampf(minf(_local_t * 2.5, (4.2 - _local_t) * 1.5), 0.0, 1.0)
		_texto(Vector2(tam.x / 2.0, tam.y * 0.17), _local, 30, Color(1.0, 0.93, 0.8, a), HORIZONTAL_ALIGNMENT_CENTER, 4)
		var lw2 := fonte.get_string_size(_local, HORIZONTAL_ALIGNMENT_LEFT, -1, 30).x * 0.5 + 30.0
		var yl := tam.y * 0.17 + 12.0
		draw_line(Vector2(tam.x / 2.0 - lw2, yl), Vector2(tam.x / 2.0 + lw2, yl), Color(0.91, 0.79, 0.63, a * 0.6), 1.5)
	# avisos empilhados (direita, abaixo do combo)
	var ty := 160.0
	for tt in ([] if sem_texto else _toasts):
		var a := clampf(minf(tt.t * 6.0, (4.3 - tt.t) * 2.0), 0.0, 1.0)
		var tw := maxf(fonte.get_string_size(tt.txt, HORIZONTAL_ALIGNMENT_LEFT, -1, 15).x, fonte.get_string_size(tt.sub, HORIZONTAL_ALIGNMENT_LEFT, -1, 12).x) + 24.0
		var hh := 44.0 if tt.sub != "" else 28.0
		var rx := tam.x - 24.0 - tw
		draw_rect(Rect2(rx, ty, tw, hh), Color(0.04, 0.03, 0.02, 0.6 * a))
		var cc: Color = tt.cor
		draw_rect(Rect2(rx + tw - 3.0, ty, 3.0, hh), Color(cc.r, cc.g, cc.b, a))
		_texto(Vector2(rx + 10, ty + 19), tt.txt, 15, Color(1, 0.94, 0.84, a), HORIZONTAL_ALIGNMENT_LEFT, 0)
		if tt.sub != "":
			_texto(Vector2(rx + 10, ty + 36), tt.sub, 12, Color(0.85, 0.78, 0.66, a), HORIZONTAL_ALIGNMENT_LEFT, 0)
		ty += hh + 6.0
	# prompt da jornada (sem toque: tecla G)
	if mostrar_prompt and prompt_txt != "":
		var pw := fonte.get_string_size(prompt_txt, HORIZONTAL_ALIGNMENT_LEFT, -1, 16).x + 70.0
		var pr := Rect2(tam.x / 2.0 - pw / 2.0, tam.y * 0.7 - 20.0, pw, 40.0)
		draw_rect(pr, Color(0.06, 0.04, 0.03, 0.7))
		draw_rect(pr, Color(1, 0.84, 0.6, 0.35 if prompt_bloqueado else 0.7), false, 2.0)
		draw_rect(Rect2(pr.position.x + 10, pr.position.y + 8, 26, 24), Color(1, 0.86, 0.62, 0.9))
		_texto(Vector2(pr.position.x + 23, pr.position.y + 26), "G", 16, Color(0.12, 0.07, 0.04), HORIZONTAL_ALIGNMENT_CENTER, 0)
		_texto(Vector2(pr.position.x + 46, pr.position.y + 26), prompt_txt, 16, Color(0.95, 0.9, 0.84, 0.5 if prompt_bloqueado else 1.0), HORIZONTAL_ALIGNMENT_LEFT, 0)
	# morte (jornada): recomeça no último santuário
	if morte > 0.01:
		# sem texto (M1): só o fade para preto
		draw_rect(Rect2(Vector2.ZERO, tam), Color(0.0, 0.0, 0.0, 0.92 * morte) if sem_texto else Color(0.08, 0.0, 0.0, 0.7 * morte))
		if not sem_texto:
			_texto(Vector2(tam.x / 2.0, tam.y * 0.45), "Morte", 52, Color(0.85, 0.2, 0.15, morte), HORIZONTAL_ALIGNMENT_CENTER, 5)
		if not sem_texto:
			_texto(Vector2(tam.x / 2.0, tam.y * 0.45 + 34), "O caminho recomeça no último santuário", 16, Color(0.91, 0.84, 0.71, morte), HORIZONTAL_ALIGNMENT_CENTER, 3)
	# ---------------------------------------------------------------- avisos
	if _banner_t < 2.4 and not sem_texto:
		var a := clampf(minf(_banner_t * 4.0, (2.4 - _banner_t) * 2.0), 0.0, 1.0)
		_texto(Vector2(tam.x / 2.0, tam.y * 0.3), _banner, 34, Color(1.0, 0.9, 0.75, a), HORIZONTAL_ALIGNMENT_CENTER, 5)

## Vitais (vida, postura, fôlego, foco, arma) numa camada própria: o α dela é o R2.
func _desenhar_vitais() -> void:
	if w == null:
		return
	var tam := get_viewport_rect().size
	var p: Dictionary = w.player
	# ---------------------------------------------------------------- vitais (canto superior esquerdo)
	var x := 24.0
	var y := 18.0
	var lw := minf(tam.x * 0.36, 380.0)
	if nome_heroi != "" and not sem_texto:
		_texto_em(_vitais, Vector2(x, y + 12), nome_heroi.to_upper(), 15, Color(0.91, 0.79, 0.63))
		y += 20
	var r := Rect2(x, y, lw, 14)
	_vitais.draw_rect(r, Color(0, 0, 0, 0.55))
	var fhp: float = p.hp / p.maxHp
	_vitais.draw_rect(Rect2(x + 1, y + 1, (lw - 2) * _hp_lag, 12), Color(0.95, 0.84, 0.63))
	_vitais.draw_rect(Rect2(x + 1, y + 1, (lw - 2) * clampf(fhp, 0, 1), 12), Color(0.78, 0.17, 0.14))
	_vitais.draw_rect(Rect2(x + 1, y + 1, (lw - 2) * clampf(fhp, 0, 1), 4), Color(0.9, 0.3, 0.25))
	_vitais.draw_rect(r, Color(1, 0.86, 0.7, 0.3), false, 1.0)
	y += 19
	# postura: cresce do centro para as pontas (como no navegador)
	var pf: float = clampf(p.posture / p.maxPosture, 0.0, 1.0)
	_vitais.draw_rect(Rect2(x, y, lw, 7), Color(0, 0, 0, 0.5))
	var pc := Color(1.0, 0.48, 0.16) if pf > 0.7 else Color(0.95, 0.76, 0.36)
	_vitais.draw_rect(Rect2(x + lw / 2.0 - lw / 2.0 * pf, y + 1, lw * pf, 5), pc)
	_vitais.draw_rect(Rect2(x, y, lw, 7), Color(1, 0.86, 0.7, 0.2), false, 1.0)
	y += 11
	# fôlego (barra verde)
	if p.has("stamina") and p.get("maxStamina", 0.0) > 0.0:
		var sf: float = clampf(float(p.stamina) / float(p.maxStamina), 0.0, 1.0)
		var sc := Color(0.79, 0.63, 0.23) if sf < 0.3 else Color(0.55, 0.78, 0.45)
		_vitais.draw_rect(Rect2(x, y, lw * 0.8, 6), Color(0, 0, 0, 0.5))
		_vitais.draw_rect(Rect2(x + 1, y + 1, (lw * 0.8 - 2) * sf, 4), sc)
		_vitais.draw_rect(Rect2(x, y, lw * 0.8, 6), Color(0.75, 0.9, 0.67, 0.25), false, 1.0)
		y += 10
	# foco: três losangos que enchem
	for i in 3:
		var f: float = clampf(float(p.focus) - i, 0.0, 1.0)
		var c := Vector2(x + 9 + i * 22, y + 11)
		_losango_em(_vitais, c, 8.0, Color(0.85, 0.2, 0.17), f, Color(0.91, 0.79, 0.63, 0.9) if f < 1.0 else Color(1, 0.45, 0.35))
	# arma
	var bow: bool = p.get("weapon") == "bow"
	var arma := "Arco" if bow else "Espada"
	var ax := x + 84
	if sem_texto:
		return
	var aw := fonte.get_string_size(arma, HORIZONTAL_ALIGNMENT_LEFT, -1, 14).x + 16
	_vitais.draw_rect(Rect2(ax, y + 2, aw, 20), Color(0, 0, 0, 0.45))
	_vitais.draw_rect(Rect2(ax, y + 2, aw, 20), Color(1.0, 0.81, 0.33) if bow else Color(0.91, 0.79, 0.63, 0.55), false, 1.0)
	_texto_em(_vitais, Vector2(ax + 8, y + 17), arma, 14, Color(1.0, 0.89, 0.63) if bow else Color(0.91, 0.84, 0.71), HORIZONTAL_ALIGNMENT_LEFT, 0)
	if bow:
		_texto_em(_vitais, Vector2(ax + aw + 8, y + 17), "explosivas %d" % int(p.get("blastAmmo", 0)), 13, Color(1.0, 0.69, 0.44))

## Ponto na tela de um ponto do mundo; atrás da câmera ou fora dela, o ponto na borda na direção dele.
func _na_tela(q: Vector3, tam: Vector2) -> Vector2:
	if not camera.is_position_behind(q):
		var s := camera.unproject_position(q)
		if Rect2(Vector2.ZERO, tam).has_point(s):
			return s
	var b := camera.global_transform.basis
	var to := Vector2(q.x - camera.global_position.x, q.z - camera.global_position.z)
	var d := Vector2(to.dot(Vector2(b.x.x, b.x.z).normalized()), -to.dot(Vector2(-b.z.x, -b.z.z).normalized()))
	d = d.normalized() if d.length() > 1e-3 else Vector2(0, 1)
	var c := tam * 0.5
	var k := minf(absf(c.x / d.x) if absf(d.x) > 1e-4 else 1e9, absf(c.y / d.y) if absf(d.y) > 1e-4 else 1e9)
	return c + d * k

## E2: linha vermelha fina do atirador ao herói nos últimos 0,6 s da mira; de fora da tela, entra pela borda.
func _linhas_mira(p: Dictionary, tam: Vector2) -> void:
	if camera == null:
		return
	var alvo := Vector3(p.x, float(altura.call(p.x, p.z)) + 1.2 + float(p.get("y", 0.0)), p.z)
	var sa := _na_tela(alvo, tam)
	for e in w.actors:
		if e.team != "enemy" or not e.alive or not MIRAS.has(str(e.state)):
			continue
		if Vector2(e.x - p.x, e.z - p.z).length() > E2.raio:
			continue
		var F: Dictionary = e.get("F", {})
		var total := float(F.get("tiro", {}).get("mira", E2.miraPadrao)) if F.get("tiro") is Dictionary else float(E2.miraPadrao)
		var falta := total - float(e.get("st", 0.0))
		if falta > E2.antes or falta < 0.0:
			continue
		var k: float = 1.0 - falta / E2.antes
		var de := Vector3(e.x, float(altura.call(e.x, e.z)) + 1.45 + float(e.get("y", 0.0)), e.z)
		var sd := _na_tela(de, tam)
		# branca, vermelha nos últimos 0,2 s (tabela única de avisos, estilos-luta §2.9.6)
		var base := Color(1.0, 0.12, 0.06) if falta <= E2.vermelha else Color(1.0, 1.0, 0.96)
		var cor := Color(base.r, base.g, base.b, E2.alfa * (0.4 + 0.6 * k))
		# a linha cresce do atirador para o herói
		draw_line(sd, sd.lerp(sa, 0.35 + 0.65 * k), cor, E2.esp, true)

func _inimigo_perto(p: Dictionary, r: float) -> bool:
	for e in w.actors:
		if e.team == "enemy" and e.alive and e.state != "enter" and Vector2(e.x - p.x, e.z - p.z).length() < r:
			return true
	return false

## O que é desenhado sobre os personagens (projetado da cena).
func _mundo(p: Dictionary) -> void:
	var t: float = w.t
	for e in w.actors:
		if e.team != "enemy" or not e.alive or e.state == "enter" or e.get("hidden"):
			continue
		if absf(e.x - p.x) > 45.0 or absf(e.z - p.z) > 45.0:
			continue
		var F: Dictionary = e.get("F", {})
		var sc: float = F.get("scale", 1.0)
		var hy: float = altura.call(e.x, e.z)
		var s = _proj(Vector3(e.x, 1.95 * sc + 0.35 + float(e.get("y", 0.0)) + hy, e.z))
		if s == null:
			continue
		var d := Vector2(e.x - p.x, e.z - p.z).length()
		if _pulsos.has(e.id):
			# quebra de postura: anel dourado que se abre sobre o inimigo
			var kp: float = _pulsos[e.id] / 0.6
			draw_arc(s + Vector2(0, 6), 10.0 + 46.0 * kp, 0, TAU, 40, Color(1.0, 0.75, 0.25, 1.0 - kp), 3.0 * (1.0 - kp) + 1.0)
		if F.get("boss", false) or F.get("clone", false) or d > 22.0:
			continue
		# sem vida dos inimigos na tela: só a postura, e só quando está carregada
		var pf: float = minf(1.0, float(e.posture) / float(e.maxPosture))
		if pf < 0.02:
			continue
		var W := 58.0
		draw_rect(Rect2(s.x - W / 2.0 - 1, s.y + 4, W + 2, 4.5), Color(0, 0, 0, 0.45))
		var pc2 := Color(1.0, 0.54, 0.19) if pf > 0.75 else Color(0.95, 0.76, 0.36)
		if pf > 0.75:
			# perto de quebrar: a barra pulsa
			pc2 = pc2.lerp(Color(1, 0.95, 0.8), 0.5 + 0.5 * sin(t * 18.0))
		draw_rect(Rect2(s.x - W / 2.0 * pf, s.y + 5, W * pf, 2.5), pc2)
	# execução disponível
	for e in w.actors:
		if e.team == "enemy" and e.alive and e.state == "broken" and p.state != "finisher":
			var s = _proj(Vector3(e.x, 1.3 + altura.call(e.x, e.z), e.z))
			if s != null:
				var near := Vector2(e.x - p.x, e.z - p.z).length() < finisher_range
				var c := Color(1.0, 0.82, 0.48) if near else Color(1.0, 0.86, 0.63, 0.7)
				var r0 := 14.0 + 3.0 * sin(t * 8.0)
				draw_arc(s, r0, 0, TAU, 32, c, 2.5 if near else 2.0)
				if near:
					draw_arc(s, r0 + 6.0 + 4.0 * fmod(t * 2.0, 1.0), 0, TAU, 32, Color(c.r, c.g, c.b, 0.6 * (1.0 - fmod(t * 2.0, 1.0))), 1.5)
			break
	# alvo travado
	if w.get("lock") != null:
		for e in w.actors:
			if e.id == w.lock:
				var F: Dictionary = e.get("F", {})
				var s = _proj(Vector3(e.x, 1.15 * float(F.get("scale", 1.0)) + float(e.get("y", 0.0)) + altura.call(e.x, e.z), e.z))
				if s != null:
					var ang := PI / 4.0 + t
					var pts := PackedVector2Array()
					for i in 5:
						pts.append(s + Vector2(10, 0).rotated(ang + i * PI / 2.0))
					draw_polyline(pts, Color(1, 0.9, 0.78, 0.85), 2.0)
