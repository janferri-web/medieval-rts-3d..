class_name TouchControls
extends Control
## Controles de toque estilo PS2: joystick esquerdo (mover) e os quatro botoes
## de acao a direita (triangulo, bola, xis, quadrado). Multitoque de verdade:
## cada dedo e acompanhado pelo seu indice.
## O resto da tela (fora dos controles) gira a camera.

signal button_pressed(button: String)

const BUTTONS := {
	"triangle": {"offset": Vector2(0, -1), "color": Color(0.33, 0.85, 0.66)},
	"circle": {"offset": Vector2(1, 0), "color": Color(0.95, 0.38, 0.38)},
	"cross": {"offset": Vector2(0, 1), "color": Color(0.45, 0.66, 1.0)},
	"square": {"offset": Vector2(-1, 0), "color": Color(0.93, 0.55, 0.86)},
	# arremesso (kunai/shuriken): so aparece com arma equipada no inventario
	"throw": {"offset": Vector2(-1.2, -1.2), "color": Color(0.96, 0.78, 0.36), "r": 40.0},
	# tecnicas de vento (Kamaitachi)
	"wind": {"offset": Vector2(1.2, -1.2), "color": Color(0.62, 0.88, 1.0), "r": 40.0},
	# Estilo Vento - Ciclone da Garca (custa Essencia, tem recarga)
	# mao, arma ou arco
	"swap": {"offset": Vector2(0.0, -2.05), "color": Color(0.86, 0.88, 0.95), "r": 38.0},
	"cyclone": {"offset": Vector2(-1.2, 1.2), "color": Color(0.62, 1.0, 0.78), "r": 40.0},
	# invocacao (custa Essencia, tem recarga; a borda conta o tempo em campo)
	"summon": {"offset": Vector2(1.2, 1.2), "color": Color(0.72, 0.84, 0.36), "r": 40.0},
	# mao: abre bau/pote; so aparece quando ha um por perto
	"use": {"offset": Vector2(-2.35, -0.55), "color": Color(1.0, 0.86, 0.5), "r": 46.0},
	# remedio de ervas: so aparece quando se tem um
	# passo leve: ao lado do direcional, so perto de caca
	"sneak": {"offset": Vector2.ZERO, "color": Color(0.8, 0.88, 0.62), "r": 38.0},
	"heal": {"offset": Vector2(-2.35, 0.65), "color": Color(0.6, 0.95, 0.5), "r": 38.0},
}
const STICK_RADIUS := 105.0
const KNOB_RADIUS := 48.0
const BTN_RADIUS := 50.0
const BTN_SPACING := 98.0

var move := Vector2.ZERO  # -1..1 (x: direita, y: baixo)
var camera_drag := Vector2.ZERO  # acumulado no quadro, lido e zerado pela camera
var held := {}  # botao -> true enquanto o dedo esta em cima
var sneak_visible := false
var sneaking := false
var use_label := ""  # escrito embaixo da mao: Examinar, Recolher
var aiming := false  # com o arco puxado, o dedo no botao tambem gira a camera
var throw_visible := false
var throw_count := 0
var use_visible := false
var swap_visible := false
var wind_visible := true
var stance := "lamina"  # o que o botao de trocar mostra
var arrows := 0
var heal_count := 0
var arm := ""  # arma escolhida a cavalo ("" = a pe)
var cyclone_ready := true  # Essencia suficiente
var cyclone_cd := 0.0  # segundos que faltam
var cyclone_cd_max := 12.0
signal summon_held  # segurou o botao de invocar: troca de cobra
const HOLD := 0.38
var summon_kind := "sucuri"
var summon_color := Color(0.72, 0.84, 0.36)
var summon_kinds := 1
var summon_index := 0
var _hold := -1.0  # ha quanto tempo o dedo esta nele (-1 = nao esta)
var _taught := false  # ja trocou uma vez: some o lembrete
var summon_visible := false
var summon_ready := true
var summon_cd := 0.0
var summon_cd_max := 45.0
var summon_live := 0.0  # quanto resta da invocacao em campo (0..1)

var _stick_touch := -1
var _stick_center := Vector2.ZERO
var _stick_home := Vector2.ZERO
var _cam_touch := -1
var _btn_touch := {}  # indice do dedo -> botao
var _flash := {}  # botao -> tempo do brilho
var _safe_left := 0.0
var _safe_right := 0.0


func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	_update_safe_area()
	get_viewport().size_changed.connect(_update_safe_area)


func _update_safe_area() -> void:
	var win := DisplayServer.window_get_size()
	var safe := DisplayServer.get_display_safe_area()
	var vp := get_viewport_rect().size
	_safe_left = 0.0
	_safe_right = 0.0
	if win.x > 0 and safe.size.x > 0 and safe.size.x < win.x:
		_safe_left = maxf(0.0, safe.position.x * vp.x / win.x)
		_safe_right = maxf(0.0, (win.x - safe.end.x) * vp.x / win.x)
	_stick_home = Vector2(_safe_left + 60.0 + STICK_RADIUS, vp.y - 40.0 - STICK_RADIUS)
	if _stick_touch < 0:
		_stick_center = _stick_home
	queue_redraw()


func buttons_center() -> Vector2:
	var vp := get_viewport_rect().size
	return Vector2(vp.x - _safe_right - 40.0 - BTN_SPACING - BTN_RADIUS, vp.y - 30.0 - BTN_SPACING - BTN_RADIUS)


func button_pos(b: String) -> Vector2:
	if b == "sneak":
		return _stick_home + Vector2(STICK_RADIUS + 62.0, -STICK_RADIUS - 8.0)
	return buttons_center() + (BUTTONS[b]["offset"] as Vector2) * BTN_SPACING


func shown(b: String) -> bool:
	match b:
		"circle":
			return arm == ""
		"wind", "cyclone":
			return arm == "" and wind_visible
		"summon":
			return arm == "" and summon_visible
		"swap":
			return arm == "" and swap_visible
		"throw":
			return throw_visible and arm == ""
		"use":
			return use_visible
		"sneak":
			return sneak_visible
		"heal":
			return heal_count > 0
	return true


func button_at(p: Vector2) -> String:
	var best := ""
	var best_d := BTN_RADIUS * 1.35  # area de toque um pouco maior que o desenho
	for b in BUTTONS:
		if not shown(b):
			continue
		var d := p.distance_to(button_pos(b))
		if d < best_d:
			best_d = d
			best = b
	return best


func in_stick_zone(p: Vector2) -> bool:
	var vp := get_viewport_rect().size
	return p.x < vp.x * 0.42 and p.y > vp.y * 0.35


## Topo da tela fica livre para os botoes normais (menu etc.)
func in_top_bar(p: Vector2) -> bool:
	return p.y < 110.0


func press(b: String) -> void:
	held[b] = true
	_flash[b] = 0.18
	if b == "summon" and summon_kinds > 1:  # toque curto invoca (ao soltar); segurar troca
		_hold = 0.0
		queue_redraw()
		return
	button_pressed.emit(b)
	queue_redraw()


func release(b: String) -> void:
	held.erase(b)
	if b == "summon" and _hold >= 0.0:
		_hold = -1.0
		button_pressed.emit(b)
	queue_redraw()


func _input(event: InputEvent) -> void:
	if event is InputEventScreenTouch:
		var p: Vector2 = event.position
		if event.pressed:
			if in_top_bar(p):
				return
			var b := button_at(p)
			if b != "":
				_btn_touch[event.index] = b
				press(b)
				get_viewport().set_input_as_handled()
			elif _stick_touch < 0 and in_stick_zone(p):
				_stick_touch = event.index
				_stick_center = p  # joystick flutuante: nasce onde o dedo toca
				_update_stick(p)
				get_viewport().set_input_as_handled()
			elif _cam_touch < 0:
				_cam_touch = event.index
				get_viewport().set_input_as_handled()
		else:
			if event.index == _stick_touch:
				_stick_touch = -1
				move = Vector2.ZERO
				_stick_center = _stick_home
				queue_redraw()
			elif _btn_touch.has(event.index):
				release(_btn_touch[event.index])
				_btn_touch.erase(event.index)
			elif event.index == _cam_touch:
				_cam_touch = -1
	elif event is InputEventScreenDrag:
		if event.index == _stick_touch:
			_update_stick(event.position)
			get_viewport().set_input_as_handled()
		elif event.index == _cam_touch:
			camera_drag += event.relative
			get_viewport().set_input_as_handled()
		elif _btn_touch.has(event.index) and aiming and _btn_touch[event.index] == "square":
			camera_drag += event.relative
			get_viewport().set_input_as_handled()
		elif _btn_touch.has(event.index):
			# deslizar o dedo para outro botao tambem aperta (como no controle)
			var b := button_at(event.position)
			if b != "" and b != _btn_touch[event.index]:
				release(_btn_touch[event.index])
				_btn_touch[event.index] = b
				press(b)
			get_viewport().set_input_as_handled()


func _update_stick(p: Vector2) -> void:
	var d := p - _stick_center
	if d.length() > STICK_RADIUS:
		# o joystick acompanha o dedo se ele passar da borda
		_stick_center = p - d.normalized() * STICK_RADIUS
		d = p - _stick_center
	move = d / STICK_RADIUS
	queue_redraw()


func _process(delta: float) -> void:
	if _hold >= 0.0:
		_hold += delta
		if _hold >= HOLD:
			_hold = -1.0
			_taught = true
			_flash["summon"] = 0.25
			summon_held.emit()
	if _flash.is_empty():
		return
	for b in _flash.keys():
		_flash[b] -= delta
		if _flash[b] <= 0.0:
			_flash.erase(b)
	queue_redraw()


func _draw() -> void:
	# Joystick
	var base_alpha := 0.55 if _stick_touch >= 0 else 0.3
	draw_circle(_stick_center, STICK_RADIUS, Color(0, 0, 0, base_alpha * 0.6))
	draw_arc(_stick_center, STICK_RADIUS, 0, TAU, 64, Color(1, 1, 1, base_alpha), 3.0, true)
	var knob := _stick_center + move * STICK_RADIUS
	draw_circle(knob, KNOB_RADIUS, Color(0.85, 0.82, 0.78, base_alpha + 0.15))
	draw_arc(knob, KNOB_RADIUS, 0, TAU, 48, Color(1, 1, 1, 0.5), 2.0, true)
	# Botoes de acao
	for b in BUTTONS:
		if not shown(b):
			continue
		var c := button_pos(b)
		var col: Color = BUTTONS[b]["color"] if b != "summon" else summon_color
		var r: float = BUTTONS[b].get("r", BTN_RADIUS)
		var on: bool = held.has(b) or _flash.has(b) or (b == "sneak" and sneaking)
		var empty: bool = (b == "throw" and throw_count <= 0) or (b == "cyclone" and (not cyclone_ready or cyclone_cd > 0.0)) or (b == "summon" and summon_live <= 0.0 and (not summon_ready or summon_cd > 0.0))
		if empty:
			col = Color(0.5, 0.5, 0.5)
		draw_circle(c, r, Color(0.05, 0.05, 0.07, 0.8 if on else 0.55))
		draw_arc(c, r, 0, TAU, 48, Color(col, 0.9 if on else 0.45), 3.0, true)
		if on:
			draw_circle(c, r - 4, Color(col, 0.25))
		_draw_symbol(b, c, Color(col, 1.0 if on else 0.85))
		if b == "use" and use_label != "":
			var f := ThemeDB.fallback_font
			var w := f.get_string_size(use_label, HORIZONTAL_ALIGNMENT_LEFT, -1, 22).x
			draw_string_outline(f, c + Vector2(-w * 0.5, -r - 12), use_label, HORIZONTAL_ALIGNMENT_LEFT, -1, 22, 6, Color(0, 0, 0, 0.7))
			draw_string(f, c + Vector2(-w * 0.5, -r - 12), use_label, HORIZONTAL_ALIGNMENT_LEFT, -1, 22, Color(col, 1.0))
		if b == "summon" and summon_kinds > 1:
			for i in summon_kinds:  # um ponto para cada cobra; o cheio e a escolhida
				var at := c + Vector2((i - (summon_kinds - 1) * 0.5) * 13.0, r - 11.0)
				draw_circle(at, 4.0, Color(col, 1.0 if i == summon_index else 0.28))
			if not _taught and summon_live <= 0.0 and wait_free():
				var f := ThemeDB.fallback_font
				var txt := "segure: trocar"
				var w := f.get_string_size(txt, HORIZONTAL_ALIGNMENT_LEFT, -1, 16).x
				var x := minf(c.x - w * 0.5, get_viewport_rect().size.x - _safe_right - w - 6.0)
				draw_string_outline(f, Vector2(x, c.y - r - 9.0), txt, HORIZONTAL_ALIGNMENT_LEFT, -1, 16, 5, Color(0, 0, 0, 0.7))
				draw_string(f, Vector2(x, c.y - r - 9.0), txt, HORIZONTAL_ALIGNMENT_LEFT, -1, 16, Color(col, 0.9))
		if b == "summon" and summon_live > 0.0:
			draw_arc(c, r + 4.0, -PI / 2.0, -PI / 2.0 + TAU * summon_live, 48, Color(col, 0.95), 5.0, true)
		var wait := cyclone_cd if b == "cyclone" else summon_cd if b == "summon" else 0.0
		if wait > 0.0:
			# recarga: fatia escura que vai sumindo + segundos
			var k := clampf(wait / (cyclone_cd_max if b == "cyclone" else summon_cd_max), 0.0, 1.0)
			var pts := PackedVector2Array([c])
			for i in 33:
				var a := -PI / 2.0 + TAU * k * i / 32.0
				pts.append(c + Vector2(cos(a), sin(a)) * (r - 3.0))
			if k > 0.01:
				draw_colored_polygon(pts, Color(0, 0, 0, 0.55))
			var f := ThemeDB.fallback_font
			var txt := str(ceili(wait))
			var sz := f.get_string_size(txt, HORIZONTAL_ALIGNMENT_LEFT, -1, 26)
			draw_string(f, c + Vector2(-sz.x * 0.5, 9), txt, HORIZONTAL_ALIGNMENT_LEFT, -1, 26, Color(1, 1, 1, 0.95))
		if b in ["throw", "heal"] or (b == "swap" and stance == "arco") or (b == "square" and arm == "arco"):
			# quantidade que sobrou
			var f := ThemeDB.fallback_font
			var txt := str({"throw": throw_count, "heal": heal_count}.get(b, arrows))
			var at := c + Vector2(r * 0.55, r * 0.95)
			draw_circle(at + Vector2(0, -8), 17.0, Color(0.05, 0.05, 0.07, 0.85))
			draw_string(f, at + Vector2(-f.get_string_size(txt, HORIZONTAL_ALIGNMENT_LEFT, -1, 22).x * 0.5, 0), txt, HORIZONTAL_ALIGNMENT_LEFT, -1, 22, Color(col, 1.0))


func wait_free() -> bool:
	return summon_ready and summon_cd <= 0.0


func _draw_symbol(b: String, c: Vector2, col: Color) -> void:
	var s := 22.0
	var w := 5.0
	match b:
		"triangle" when arm != "":  # trocar de arma: duas setas em volta
			for i in 2:
				var a := PI * i - 0.35
				draw_arc(c, s * 0.85, a, a + 2.35, 18, col, w, true)
				var e := c + Vector2(cos(a + 2.35), sin(a + 2.35)) * s * 0.85
				var d := Vector2(-sin(a + 2.35), cos(a + 2.35))
				var o := Vector2(cos(a + 2.35), sin(a + 2.35))
				draw_colored_polygon(PackedVector2Array([e + d * 11.0, e + o * 9.0 - d * 3.0, e - o * 9.0 - d * 3.0]), col)
		"triangle":
			var pts := PackedVector2Array([c + Vector2(0, -s), c + Vector2(s * 0.95, s * 0.7), c + Vector2(-s * 0.95, s * 0.7), c + Vector2(0, -s)])
			draw_polyline(pts, col, w, true)
		"circle":
			draw_arc(c, s * 0.9, 0, TAU, 40, col, w, true)
		"cross":
			draw_line(c + Vector2(-s, -s) * 0.8, c + Vector2(s, s) * 0.8, col, w, true)
			draw_line(c + Vector2(s, -s) * 0.8, c + Vector2(-s, s) * 0.8, col, w, true)
		"square" when arm != "":
			_draw_arm(c, s, col, arm)
		"square":
			var r := Rect2(c - Vector2(s, s) * 0.78, Vector2(s, s) * 1.56)
			draw_rect(r, col, false, w)
		"swap":
			_draw_arm(c, s * 0.8, col, {"lamina": "espada"}.get(stance, stance))
		"use":
			# mao aberta
			draw_circle(c + Vector2(0, s * 0.35), s * 0.5, col)
			for i in 4:
				var a := -PI / 2 + (i - 1.5) * 0.3
				draw_line(c + Vector2((i - 1.5) * s * 0.26, s * 0.1), c + Vector2(cos(a) * s * 0.9, s * 0.1 + sin(a) * s * 1.05), col, 5.0, true)
			draw_line(c + Vector2(-s * 0.35, s * 0.4), c + Vector2(-s * 0.95, -s * 0.05), col, 5.0, true)
		"sneak":  # pegada
			draw_set_transform(c, 0.35, Vector2(0.62, 1.0))
			draw_circle(Vector2(0, -s * 0.35), s * 0.62, col)
			draw_circle(Vector2(0, s * 0.62), s * 0.46, col)
			draw_set_transform(Vector2.ZERO)
		"heal":
			# frasco com uma cruz
			draw_line(c + Vector2(0, -s * 0.75), c + Vector2(0, s * 0.75), col, 9.0, true)
			draw_line(c + Vector2(-s * 0.75, 0), c + Vector2(s * 0.75, 0), col, 9.0, true)
		"throw":
			# estrela de 4 pontas (shuriken)
			var pts := PackedVector2Array()
			for i in 9:
				var a := TAU * i / 8.0 + PI / 4.0
				var rr := s * (0.85 if i % 2 == 0 else 0.3)
				pts.append(c + Vector2(cos(a), sin(a)) * rr)
			draw_colored_polygon(pts, Color(col, col.a * 0.35))
			draw_polyline(pts, col, 3.0, true)
			draw_circle(c, 3.5, col)
		"cyclone":
			# pequeno tornado: arcos achatados, largos em cima e estreitos embaixo
			for i in 5:
				var k := i / 4.0
				var ww := lerpf(s * 0.95, s * 0.18, k)
				var y := c.y - s * 0.8 + k * s * 1.6
				var x := c.x + sin(k * 3.0) * s * 0.12
				var pts := PackedVector2Array()
				for j in 17:
					var ang := PI * 0.15 + TAU * 0.8 * j / 16.0
					pts.append(Vector2(x + cos(ang) * ww, y + sin(ang) * ww * 0.3))
				draw_polyline(pts, col, 3.0, true)
		"summon":
			# cobra em S, de cabeca erguida e lingua para fora
			var pts := PackedVector2Array()
			for i in 25:
				var k := i / 24.0
				pts.append(c + Vector2(cos(k * 7.6 + 0.4) * s * lerpf(0.92, 0.30, k), s * lerpf(0.82, -0.62, k)))
			var thin := summon_kind != "sucuri"
			for i in 24:
				var c2 := Color(0.96, 0.89, 0.70, col.a) if summon_kind == "coral" and i % 5 >= 3 else col  # os aneis
				draw_line(pts[i], pts[i + 1], c2, lerpf(2.0, 4.5, minf(i / 12.0, 1.0)) if thin else lerpf(3.0, 8.0, minf(i / 12.0, 1.0)), true)
			var h := pts[24]
			draw_circle(h + Vector2(3, -2), 5.5 if thin else 7.5, col)
			if summon_kind == "coral":  # dois filhotes
				for q: Vector2 in [Vector2(-s * 0.9, -s * 0.25), Vector2(s * 0.95, s * 0.35)]:
					draw_polyline(PackedVector2Array([c + q + Vector2(-4, 9), c + q + Vector2(3, 4), c + q + Vector2(-3, -1), c + q + Vector2(2, -7)]), col, 3.0, true)
			if summon_kind == "mamba":  # gotas de veneno
				for q: Vector2 in [Vector2(10, 7), Vector2(16, 13)]:
					draw_circle(h + q, 2.6, col)
			draw_line(h + Vector2(9, -3), h + Vector2(17, -5), col, 2.0, true)
			draw_line(h + Vector2(17, -5), h + Vector2(22, -10), col, 2.0, true)
			draw_line(h + Vector2(17, -5), h + Vector2(23, -3), col, 2.0, true)
		"wind":
			# tres rajadas com a ponta enrolada (simbolo de vento)
			var rows := [[-0.45, 1.0, 1.0], [0.0, 0.7, -1.0], [0.45, 0.85, 1.0]]
			for r in rows:
				var y: float = c.y + float(r[0]) * s
				var x0: float = c.x - s * 0.95
				var x1: float = c.x - s * 0.95 + s * 1.5 * float(r[1])
				var curl: float = s * 0.24
				var up: float = float(r[2])
				draw_line(Vector2(x0, y), Vector2(x1, y), col, 3.5, true)
				# volta da ponta: meio circulo para cima (ou baixo) e um gancho
				var cc := Vector2(x1, y - curl * up)
				if up > 0.0:
					draw_arc(cc, curl, PI * 0.5, -PI * 0.75, 14, col, 3.5, true)
				else:
					draw_arc(cc, curl, -PI * 0.5, PI * 0.75, 14, col, 3.5, true)


## Desenho da arma escolhida a cavalo, no botao de ataque.
func _draw_arm(c: Vector2, s: float, col: Color, what: String) -> void:
	var a := c + Vector2(-s, s) * 0.95
	var b := c + Vector2(s, -s) * 0.95
	match what:
		"maos":  # punho fechado
			for i in 4:
				var x := (i - 1.5) * s * 0.42
				draw_line(c + Vector2(x, -s * 0.55), c + Vector2(x, s * 0.05), col, s * 0.36, true)
			draw_line(c + Vector2(-s * 0.62, s * 0.32), c + Vector2(s * 0.62, s * 0.32), col, s * 0.42, true)
			draw_line(c + Vector2(-s * 0.95, -s * 0.05), c + Vector2(-s * 0.55, s * 0.4), col, s * 0.34, true)
		"machado":
			draw_line(a, b, col, 4.0, true)
			var u := Vector2(1, -1).normalized()
			var v := Vector2(-1, -1).normalized()
			var h := a.lerp(b, 0.8)
			draw_colored_polygon(PackedVector2Array([h + u * s * 0.18, h + u * s * 0.55 + v * s * 0.8, h + v * s * 0.98, h - u * s * 0.55 + v * s * 0.8, h - u * s * 0.18]), col)
		"espada":
			var pts := PackedVector2Array()
			for i in 9:
				var u := i / 8.0
				pts.append(a.lerp(b, u) + Vector2(-1, -1) * sin(PI * u) * 4.0)
			draw_polyline(pts, col, 4.5, true)
			var g := a.lerp(b, 0.3)
			draw_line(g + Vector2(-7, -7), g + Vector2(7, 7), col, 4.0, true)
		"lanca":
			draw_line(a, a.lerp(b, 0.75), col, 3.5, true)
			var d := Vector2(1, -1).normalized()
			var n := Vector2(1, 1).normalized()
			var h := a.lerp(b, 0.72)
			draw_colored_polygon(PackedVector2Array([b + d * 4.0, h + n * 7.0, h - d * 5.0, h - n * 7.0]), col)
		"arco":
			var o := c + Vector2(-s, s) * 0.25
			draw_arc(o, s * 1.05, -PI * 0.75, PI * 0.25, 24, col, 4.5, true)
			var p := o + Vector2(cos(-PI * 0.75), sin(-PI * 0.75)) * s * 1.05
			var q := o + Vector2(cos(PI * 0.25), sin(PI * 0.25)) * s * 1.05
			draw_line(p, q, col, 2.0, true)
			draw_line(a, b, col, 3.0, true)
			draw_line(b, b + Vector2(-10, 1), col, 3.0, true)
			draw_line(b, b + Vector2(-1, 10), col, 3.0, true)
