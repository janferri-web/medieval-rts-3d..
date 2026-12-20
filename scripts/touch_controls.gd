extends Control
## Controles de toque: joystick virtual (esquerda), arrastar para olhar (direita) e botoes.

var font: Font
var buttons: Array = []           # {action, label, pos: Vector2, r, held}
var _joy_index := -1
var _joy_base := Vector2.ZERO
var _joy_knob := Vector2.ZERO
var _look_index := -1
var _btn_touch := {}              # touch index -> button
var _safe_left := 0.0
const JOY_R := 80.0


func _ready() -> void:
	font = ThemeDB.fallback_font
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	visible = DisplayServer.is_touchscreen_available()
	Game.using_touch = visible
	_layout()
	get_viewport().size_changed.connect(_layout)


func _layout() -> void:
	var vs := get_viewport_rect().size
	# Desconta a area do furo da camera / bordas curvas (safe area).
	var ws := Vector2(DisplayServer.window_get_size())
	var sa := DisplayServer.get_display_safe_area()
	var k := vs.x / maxf(ws.x, 1.0)
	var left := 0.0
	var right := 0.0
	if sa.size.x > 0 and ws.x > 0:
		left = clampf(sa.position.x * k, 0.0, 120.0)
		right = clampf((ws.x - sa.end.x) * k, 0.0, 120.0)
	var W := vs.x - right
	var H := vs.y
	var L := left
	_safe_left = left
	var held := {}
	for b in buttons:
		held[b.action] = b.held
	buttons = [
		_b("attack", "ATACAR", Vector2(W - 135, H - 140), 72),
		_b("heavy", "FORTE", Vector2(W - 280, H - 215), 48),
		_b("dodge", "ESQUIVA", Vector2(W - 290, H - 78), 52),
		_b("jump", "PULAR", Vector2(W - 92, H - 300), 48),
		_b("block", "DEFESA", Vector2(W - 225, H - 335), 46),
		_b("lock", "ALVO", Vector2(W - 75, H - 425), 38),
		_b("skill1", "GIRO", Vector2(W - 380, 66), 40),
		_b("skill2", "IMPACTO", Vector2(W - 285, 66), 40),
		_b("tool1", "FACA", Vector2(W - 190, 66), 40),
		_b("tool2", "BOMBA", Vector2(W - 95, 66), 40),
		_b("heal", "ESTUS", Vector2(L + 105, H - 330), 44),
		_b("interact", "", Vector2(W * 0.5, H - 115), 56),
	]
	for b in buttons:
		b.held = held.get(b.action, false)


func _b(action: String, label: String, pos: Vector2, r: float) -> Dictionary:
	return {"action": action, "label": label, "pos": pos, "r": r, "held": false}


func _btn_visible(b: Dictionary) -> bool:
	if b.action == "interact":
		return Game.hud != null and Game.hud.prompt != ""
	return true


func _button_at(pos: Vector2) -> Dictionary:
	for b in buttons:
		if _btn_visible(b) and pos.distance_to(b.pos) <= b.r * 1.12:
			return b
	return {}


func _input(event: InputEvent) -> void:
	if event is InputEventScreenTouch or event is InputEventScreenDrag:
		if not visible:
			visible = true
			Game.using_touch = true
			_layout()
	if Game.hud and (Game.hud.title_visible or Game.hud.menu.visible):
		_release_all()
		return
	if event is InputEventScreenTouch:
		var idx: int = event.index
		if event.pressed:
			var b := _button_at(event.position)
			if not b.is_empty():
				_btn_touch[idx] = b
				b.held = true
				Game.touch_action(b.action, true)
			elif event.position.x < get_viewport_rect().size.x * 0.42 and _joy_index < 0:
				_joy_index = idx
				_joy_base = event.position
				_joy_knob = event.position
			elif _look_index < 0:
				_look_index = idx
		else:
			if _btn_touch.has(idx):
				var b: Dictionary = _btn_touch[idx]
				b.held = false
				Game.touch_action(b.action, false)
				_btn_touch.erase(idx)
			if idx == _joy_index:
				_joy_index = -1
				Game.touch_move = Vector2.ZERO
			if idx == _look_index:
				_look_index = -1
	elif event is InputEventScreenDrag:
		var idx: int = event.index
		if idx == _joy_index:
			var off: Vector2 = event.position - _joy_base
			if off.length() > JOY_R:
				# Joystick dinamico: a base acompanha o dedo.
				_joy_base = event.position - off.normalized() * JOY_R
				off = off.normalized() * JOY_R
			_joy_knob = _joy_base + off
			var v := off / JOY_R
			Game.touch_move = v if v.length() > 0.12 else Vector2.ZERO
		elif idx == _look_index:
			Game.touch_look += event.relative


func _release_all() -> void:
	for idx in _btn_touch:
		var b: Dictionary = _btn_touch[idx]
		b.held = false
		Game.touch_action(b.action, false)
	_btn_touch.clear()
	_joy_index = -1
	_look_index = -1
	Game.touch_move = Vector2.ZERO


func _process(_delta: float) -> void:
	if visible:
		queue_redraw()


func _draw() -> void:
	if Game.hud and (Game.hud.title_visible or Game.hud.menu.visible):
		return
	var p = Game.player
	# Joystick.
	var base := _joy_base if _joy_index >= 0 else Vector2(_safe_left + 170, get_viewport_rect().size.y - 165)
	var knob := _joy_knob if _joy_index >= 0 else base
	draw_circle(base, JOY_R, Color(0, 0, 0, 0.25))
	draw_arc(base, JOY_R, 0, TAU, 48, Color(1, 1, 1, 0.25), 3.0, true)
	draw_circle(knob, 34, Color(1, 1, 1, 0.3 if _joy_index >= 0 else 0.15))
	# Botoes.
	for b in buttons:
		if not _btn_visible(b):
			continue
		var label: String = b.label
		var enabled := true
		var count := ""
		if p:
			match b.action:
				"heal":
					count = str(p.flasks)
					enabled = p.flasks > 0
				"tool1":
					count = str(p.knives)
					enabled = p.knives > 0
				"tool2":
					count = str(p.bombs)
					enabled = p.bombs > 0
				"skill1":
					enabled = p.fp >= 20.0
				"skill2":
					enabled = p.fp >= 30.0
				"lock":
					if p.lock_target:
						label = "SOLTAR"
				"interact":
					label = Game.hud.prompt
		var fill := Color(0.08, 0.06, 0.05, 0.45)
		if b.held:
			fill = Color(0.9, 0.7, 0.35, 0.55)
		draw_circle(b.pos, b.r, fill)
		draw_arc(b.pos, b.r, 0, TAU, 40, Color(0.95, 0.8, 0.5, 0.75 if enabled else 0.25), 2.5, true)
		var fs := 15 if b.r < 45 else 18
		if b.action == "interact":
			fs = 16
		var tc := Color(1, 0.95, 0.85, 0.95 if enabled else 0.35)
		draw_string_outline(font, b.pos + Vector2(-b.r * 1.5, fs * 0.35), label, HORIZONTAL_ALIGNMENT_CENTER, b.r * 3.0, fs, 3, Color(0, 0, 0, 0.8))
		draw_string(font, b.pos + Vector2(-b.r * 1.5, fs * 0.35), label, HORIZONTAL_ALIGNMENT_CENTER, b.r * 3.0, fs, tc)
		if count != "":
			draw_circle(b.pos + Vector2(b.r * 0.72, -b.r * 0.72), 13, Color(0.6, 0.15, 0.1, 0.9))
			draw_string(font, b.pos + Vector2(b.r * 0.72 - 12, -b.r * 0.72 + 6), count, HORIZONTAL_ALIGNMENT_CENTER, 24, 15, Color.WHITE)
