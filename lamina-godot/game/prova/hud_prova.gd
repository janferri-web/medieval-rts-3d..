class_name HudProva
extends Control
## HUD da Missão 1, sem texto fora dos dois cartões (design/missao1/BRIEF.md v2 §1–§3):
##   - 6 penas no topo (só se `mostrar_penas`; a M1 sem pressa não tem): cada guerreiro que chega apaga uma;
##   - torii à direita das penas só se a missão tiver marcos em ordem (v1; a v2 não tem);
##   - bússola: faixa curta sob as penas com uma marca na DIREÇÃO GERAL do Portão do Fim em relação
##     à câmera (não mostra o caminho nem o ponto exato; atrás = seta na ponta da faixa); sem penas, a
##     faixa sobe para o lugar delas;
##   - névoa: tela branca que se desfaz em 0,6 s (trilha enfeitiçada, volta à Pedra);
##   - cartões: o título na abertura e o resultado no fim.

var camera: Camera3D
var fonte: Font
var vagas := 6
## penas das vagas (false na Missão 1 sem pressa)
var mostrar_penas := true
var ocupadas := 0
var marcos_acesos: Array = []
## alvo da bússola no mundo (null = nenhum)
var alvo = null
## 0..1: a bússola fica mais fraca com inimigo acordado por perto
var calma := 1.0
var _apagou := {}            # índice da pena → tempo desde que apagou
var _acendeu := {}           # índice do torii → tempo desde que acendeu
var _rel := 0.0
var _card_tit := ""
var _card_sub := ""
var _card_t := -1.0
var _card_dur := 0.0
var _card_fixo := false
var _nev_t := -1.0
var _nev_dur := 0.6
var _rumo := 0.0             # ângulo suavizado da bússola (rad, + = à direita)
var _rumo_ok := false

func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	fonte = ThemeDB.fallback_font

## Vagas ocupadas (n). As que acabaram de apagar ganham o brilho.
func definir_ocupadas(n: int) -> void:
	n = clampi(n, 0, vagas)
	if n > ocupadas:
		for i in range(ocupadas, n):
			_apagou[vagas - 1 - i] = 0.0
	elif n < ocupadas:
		_apagou.clear()
	ocupadas = n

func acender_marco(i: int) -> void:
	while marcos_acesos.size() <= i:
		marcos_acesos.append(false)
	if not marcos_acesos[i]:
		marcos_acesos[i] = true
		_acendeu[i] = 0.0

## Cartão no centro (fora do combate). `dur` < 0 = fica até `fechar_cartao()`.
func cartao(titulo: String, sub := "", dur := 3.5) -> void:
	_card_tit = titulo
	_card_sub = sub
	_card_t = 0.0
	_card_fixo = dur < 0.0
	_card_dur = dur if dur >= 0.0 else 1.0

## Tela de névoa branca que se desfaz em `dur` s (o salto já aconteceu na sim).
func nevoa(dur := 0.6) -> void:
	_nev_t = 0.0
	_nev_dur = maxf(0.05, dur)
	_rumo_ok = false

func fechar_cartao() -> void:
	if _card_t >= 0.0:
		_card_fixo = false
		_card_dur = _card_t

func cartao_aberto() -> bool:
	return _card_t >= 0.0 and (_card_fixo or _card_t < _card_dur + 0.6)

func atualizar(dt: float) -> void:
	_rel += dt
	for k in _apagou.keys():
		_apagou[k] += dt
	for k in _acendeu.keys():
		_acendeu[k] += dt
	if _nev_t >= 0.0:
		_nev_t += dt
		if _nev_t > _nev_dur:
			_nev_t = -1.0
	if _card_t >= 0.0:
		_card_t += dt
		if not _card_fixo and _card_t > _card_dur + 0.6:
			_card_t = -1.0
	queue_redraw()

func _pena(c: Vector2, h: float, viva: bool, brilho: float) -> void:
	# pena: duas abas em volta da haste; apagada = cinza translúcida
	var w := h * 0.26
	var pts := PackedVector2Array()
	var n := 10
	for i in n + 1:
		var u := float(i) / n
		pts.append(Vector2(c.x - sin(u * PI) * w * (1.0 - 0.35 * u) + u * 3.0, c.y + h * 0.5 - u * h))
	for i in range(n, -1, -1):
		var u := float(i) / n
		pts.append(Vector2(c.x + sin(u * PI) * w * 0.85 * (1.0 - 0.35 * u) + u * 3.0, c.y + h * 0.5 - u * h))
	var cor := Color(0.96, 0.92, 0.84, 0.92) if viva else Color(0.32, 0.3, 0.28, 0.42)
	if brilho > 0.0:
		draw_circle(c, h * (0.35 + 0.55 * (1.0 - brilho)), Color(1.0, 0.85, 0.55, 0.5 * brilho))
		cor = cor.lerp(Color(1.0, 0.9, 0.6, 1.0), brilho)
	var sombra := PackedVector2Array()
	for q in pts:
		sombra.append(q + Vector2(1.5, 1.5))
	draw_colored_polygon(sombra, Color(0, 0, 0, 0.4 * cor.a))
	draw_colored_polygon(pts, cor)
	draw_line(Vector2(c.x, c.y + h * 0.62), Vector2(c.x + 3.0, c.y - h * 0.5), Color(0.3, 0.24, 0.18, cor.a), 1.5)

func _torii(c: Vector2, s: float, aceso: bool, brilho: float) -> void:
	var cor := Color(0.97, 0.45, 0.2, 0.97) if aceso else Color(0.42, 0.38, 0.34, 0.5)
	if aceso:
		var k := 0.4 + 0.15 * sin(_rel * 3.0) + 0.6 * brilho
		draw_circle(c, s * (0.85 + 0.5 * brilho), Color(1.0, 0.65, 0.3, 0.25 * k))
	for d in [Vector2(1.3, 1.3), Vector2.ZERO]:
		var cc: Color = Color(0, 0, 0, 0.45 * cor.a) if d != Vector2.ZERO else cor
		var o: Vector2 = c + d
		draw_line(o + Vector2(-s * 0.62, -s * 0.42), o + Vector2(s * 0.62, -s * 0.42), cc, s * 0.13)
		draw_line(o + Vector2(-s * 0.72, -s * 0.52), o + Vector2(-s * 0.56, -s * 0.42), cc, s * 0.1)
		draw_line(o + Vector2(s * 0.72, -s * 0.52), o + Vector2(s * 0.56, -s * 0.42), cc, s * 0.1)
		draw_line(o + Vector2(-s * 0.48, -s * 0.18), o + Vector2(s * 0.48, -s * 0.18), cc, s * 0.09)
		draw_line(o + Vector2(-s * 0.34, -s * 0.42), o + Vector2(-s * 0.38, s * 0.5), cc, s * 0.11)
		draw_line(o + Vector2(s * 0.34, -s * 0.42), o + Vector2(s * 0.38, s * 0.5), cc, s * 0.11)

func _draw() -> void:
	var tam := get_viewport_rect().size
	var h := 30.0
	var esp := 24.0
	var x0 := tam.x * 0.5 - (vagas - 1) * esp * 0.5
	var y := 32.0
	for i in (vagas if mostrar_penas else 0):
		var b := 0.0
		if _apagou.has(i):
			b = clampf(1.0 - _apagou[i] / 0.7, 0.0, 1.0)
		_pena(Vector2(x0 + i * esp, y), h, i < vagas - ocupadas, b)
	var tx := x0 + (vagas - 1) * esp + 48.0
	for i in marcos_acesos.size():
		var bb := 0.0
		if _acendeu.has(i):
			bb = clampf(1.0 - _acendeu[i] / 1.2, 0.0, 1.0)
		_torii(Vector2(tx + i * 26.0, y + 2.0), 18.0, marcos_acesos[i], bb)
	if alvo is Vector3 and camera != null:
		_bussola(tam, alvo)
	if _nev_t >= 0.0:
		var k := 1.0 - _nev_t / _nev_dur
		draw_rect(Rect2(Vector2.ZERO, tam), Color(0.93, 0.95, 0.97, k * k * (3.0 - 2.0 * k)))
	if _card_t >= 0.0:
		var a := clampf(_card_t * 2.5, 0.0, 1.0)
		if not _card_fixo:
			a = minf(a, clampf((_card_dur + 0.6 - _card_t) / 0.6, 0.0, 1.0))
		draw_rect(Rect2(0, tam.y * 0.36, tam.x, tam.y * 0.22), Color(0.02, 0.015, 0.01, 0.55 * a))
		_texto(Vector2(tam.x / 2.0, tam.y * 0.46), _card_tit, 38, Color(1.0, 0.93, 0.8, a))
		var lw := fonte.get_string_size(_card_tit, HORIZONTAL_ALIGNMENT_LEFT, -1, 38).x * 0.5 + 24.0
		draw_line(Vector2(tam.x / 2.0 - lw, tam.y * 0.48), Vector2(tam.x / 2.0 + lw, tam.y * 0.48), Color(0.91, 0.79, 0.63, 0.6 * a), 1.5)
		if _card_sub != "":
			_texto(Vector2(tam.x / 2.0, tam.y * 0.535), _card_sub, 18, Color(0.91, 0.84, 0.71, a))

func _texto(pos: Vector2, t: String, tam: int, cor: Color) -> void:
	var s := fonte.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, tam)
	var p := pos - Vector2(s.x / 2.0, 0)
	draw_string_outline(fonte, p, t, HORIZONTAL_ALIGNMENT_LEFT, -1, tam, 4, Color(0, 0, 0, cor.a * 0.8))
	draw_string(fonte, p, t, HORIZONTAL_ALIGNMENT_LEFT, -1, tam, cor)

## Direção geral do alvo em relação à câmera, numa faixa curta sob as penas.
func _bussola(tam: Vector2, alvo_w: Vector3) -> void:
	var a := 0.3 + 0.4 * calma
	var cor := Color(1.0, 0.86, 0.6, a)
	var b := camera.global_transform.basis
	var to := alvo_w - camera.global_position
	var fwd := Vector2(-b.z.x, -b.z.z).normalized()
	var dir := Vector2(b.x.x, b.x.z).normalized()
	var t2 := Vector2(to.x, to.z)
	var ang := atan2(t2.dot(dir), t2.dot(fwd))
	if not _rumo_ok:
		_rumo = ang
		_rumo_ok = true
	_rumo = _rumo + wrapf(ang - _rumo, -PI, PI) * 0.2
	var c := Vector2(tam.x * 0.5, 62.0 if mostrar_penas else 30.0)
	var meia := 96.0
	# a faixa: traço fino com marcas nas pontas e no centro
	draw_line(c + Vector2(-meia, 0), c + Vector2(meia, 0), Color(0, 0, 0, 0.35 * a / 0.7), 3.0)
	draw_line(c + Vector2(-meia, 0), c + Vector2(meia, 0), Color(0.91, 0.84, 0.71, 0.45 * a), 1.0)
	draw_line(c + Vector2(0, -3), c + Vector2(0, 3), Color(0.91, 0.84, 0.71, 0.45 * a), 1.0)
	var lim := PI * 0.5
	if absf(_rumo) <= lim:
		# marca: um losango que desliza pela faixa (±90° cabem nela)
		var q := c + Vector2(_rumo / lim * meia, 0)
		var r := 6.0
		var pts := PackedVector2Array([q + Vector2(0, -r), q + Vector2(r * 0.7, 0), q + Vector2(0, r), q + Vector2(-r * 0.7, 0)])
		draw_colored_polygon(pts, Color(0, 0, 0, 0.4 * a))
		draw_colored_polygon(PackedVector2Array([q + Vector2(0, -r + 1.5), q + Vector2(r * 0.7 - 1.0, 0), q + Vector2(0, r - 1.5), q + Vector2(-r * 0.7 + 1.0, 0)]), cor)
	else:
		# atrás: seta na ponta do lado mais curto para virar
		var s := signf(_rumo)
		var p := c + Vector2(s * (meia + 10.0), 0)
		draw_colored_polygon(PackedVector2Array([p + Vector2(s * 9.0, 0), p + Vector2(-s * 3.0, -7.0), p + Vector2(-s * 3.0, 7.0)]), cor)
