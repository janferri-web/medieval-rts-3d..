extends CanvasLayer
## Interface: barras, almas, chefe, numeros de dano, mensagens, menu da fogueira e titulo.

var overlay: Control
var font: Font
var _notes: Array = []          # [text, color, time]
var _numbers: Array = []        # [pos3d, text, color, time, crit]
var _big_text := ""
var _big_sub := ""
var _big_color := Color.WHITE
var _big_t := 0.0
var _big_len := 1.0
var boss: Node = null
var prompt := ""
var title_visible := true
var menu: Control
var _menu_box: VBoxContainer
var _menu_info: Label
var _menu_bonfire := 0
var _shown_souls := 0.0


func _ready() -> void:
	layer = 5
	font = ThemeDB.fallback_font
	overlay = Control.new()
	overlay.set_anchors_preset(Control.PRESET_FULL_RECT)
	overlay.mouse_filter = Control.MOUSE_FILTER_IGNORE
	overlay.draw.connect(_draw_overlay)
	add_child(overlay)
	_build_menu()


func _process(delta: float) -> void:
	for n in _notes:
		n[2] -= delta
	_notes = _notes.filter(func(n): return n[2] > 0.0)
	for d in _numbers:
		d[3] -= delta
		d[0] += Vector3.UP * delta * 1.2
	_numbers = _numbers.filter(func(d): return d[3] > 0.0)
	_big_t -= delta
	_shown_souls = move_toward(_shown_souls, float(Game.souls), max(30.0, absf(Game.souls - _shown_souls) * 4.0) * delta)
	overlay.queue_redraw()


func notify(text: String, color := Color(0.95, 0.92, 0.85)) -> void:
	_notes.append([text, color, 2.4])
	if _notes.size() > 4:
		_notes.pop_front()


func damage_number(pos: Vector3, amount: float, color: Color, crit := false) -> void:
	_numbers.append([pos + Vector3(randf_range(-0.3, 0.3), 0, randf_range(-0.3, 0.3)), str(int(round(amount))), color, 0.9, crit])


func big_message(text: String, color: Color, time := 3.5, sub := "") -> void:
	_big_text = text
	_big_sub = sub
	_big_color = color
	_big_t = time
	_big_len = time


# ------------------------------------------------------------------ desenho
func _text(pos: Vector2, s: String, size: int, color: Color, align := HORIZONTAL_ALIGNMENT_LEFT, width := -1.0, outline := 4) -> void:
	if outline > 0:
		overlay.draw_string_outline(font, pos, s, align, width, size, outline, Color(0, 0, 0, color.a * 0.85))
	overlay.draw_string(font, pos, s, align, width, size, color)


func _bar(pos: Vector2, w: float, h: float, frac: float, color: Color, ghost := -1.0) -> void:
	overlay.draw_rect(Rect2(pos - Vector2(2, 2), Vector2(w + 4, h + 4)), Color(0, 0, 0, 0.65))
	overlay.draw_rect(Rect2(pos, Vector2(w, h)), Color(0.12, 0.1, 0.1, 0.85))
	if ghost > frac:
		overlay.draw_rect(Rect2(pos, Vector2(w * clampf(ghost, 0, 1), h)), Color(0.95, 0.8, 0.45, 0.8))
	overlay.draw_rect(Rect2(pos, Vector2(w * clampf(frac, 0, 1), h)), color)
	overlay.draw_rect(Rect2(pos, Vector2(w * clampf(frac, 0, 1), h * 0.35)), Color(1, 1, 1, 0.12))


func _draw_overlay() -> void:
	var vs := overlay.get_viewport_rect().size
	if title_visible:
		_draw_title(vs)
		return
	var p = Game.player
	var cam: Camera3D = Game.camera_rig.cam if Game.camera_rig else null
	# --- Barras do jogador (estilo Souls: largura cresce com o atributo).
	if p:
		var base := 260.0
		var mhp := Game.max_hp()
		var mst := Game.max_stamina()
		_bar(Vector2(28, 26), base * mhp / 100.0, 14, p.hp / mhp, Color(0.72, 0.1, 0.1), p._ghost_hp / mhp)
		_bar(Vector2(28, 48), base * p.max_fp / 100.0, 9, p.fp / p.max_fp, Color(0.2, 0.35, 0.85))
		_bar(Vector2(28, 64), base * mst / 100.0, 9, max(0.0, p.stamina) / mst, Color(0.18, 0.62, 0.25))
		if not Game.using_touch:
			_text(Vector2(28, 100), "Estus %d   Facas %d   Bombas %d" % [p.flasks, p.knives, p.bombs], 16, Color(0.9, 0.85, 0.7))
	# --- Almas.
	var souls_y := 140.0 if Game.using_touch else 46.0
	_text(Vector2(vs.x - 330, souls_y), "%d" % int(_shown_souls), 26, Color(0.85, 0.95, 1.0), HORIZONTAL_ALIGNMENT_RIGHT, 300)
	_text(Vector2(vs.x - 330, souls_y + 20), "ALMAS", 13, Color(0.6, 0.75, 0.85), HORIZONTAL_ALIGNMENT_RIGHT, 300, 2)
	# --- Barras dos inimigos e marcador de alvo.
	if cam and p:
		for e in get_tree().get_nodes_in_group("enemies"):
			if e.dead or e.cfg.get("boss", false):
				continue
			var locked: bool = p.lock_target == e
			if e.show_bar_t <= 0.0 and not locked:
				continue
			var wp: Vector3 = e.global_position + Vector3.UP * (e.body_height + 0.45)
			if cam.is_position_behind(wp):
				continue
			var sp := cam.unproject_position(wp)
			_bar(sp - Vector2(40, 0), 80, 6, e.hp / e.max_hp, Color(0.75, 0.12, 0.1))
		if p.lock_target and is_instance_valid(p.lock_target) and not p.lock_target.dead:
			var lt = p.lock_target
			var lp: Vector3 = lt.global_position + Vector3.UP * lt.body_height * 0.55
			if not cam.is_position_behind(lp):
				var sp := cam.unproject_position(lp)
				overlay.draw_circle(sp, 9.0, Color(0, 0, 0, 0.5))
				overlay.draw_circle(sp, 6.0, Color(1, 0.95, 0.85, 0.95))
		for d in _numbers:
			if cam.is_position_behind(d[0]):
				continue
			var sp := cam.unproject_position(d[0])
			var a := clampf(d[3] / 0.4, 0, 1)
			var c: Color = d[2]
			_text(sp, d[1], 30 if d[4] else 22, Color(c.r, c.g, c.b, a), HORIZONTAL_ALIGNMENT_CENTER, -1, 4)
	# --- Barra do chefe.
	if boss and is_instance_valid(boss) and not boss.dead and boss.active:
		var w := minf(vs.x * 0.55, 760.0)
		var x := (vs.x - w) * 0.5
		var y := vs.y - (205.0 if Game.using_touch else 70.0)
		_text(Vector2(x, y - 8), boss.display_name, 20, Color(0.95, 0.9, 0.8))
		_bar(Vector2(x, y), w, 12, boss.hp / boss.max_hp, Color(0.65, 0.08, 0.06))
	# --- Notificacoes.
	var ny := 150.0
	for n in _notes:
		var a := clampf(n[2] / 0.5, 0, 1)
		var c: Color = n[1]
		_text(Vector2(0, ny), n[0], 22, Color(c.r, c.g, c.b, a), HORIZONTAL_ALIGNMENT_CENTER, vs.x)
		ny += 30
	# --- Prompt de interacao (teclado/controle).
	if prompt != "" and not Game.using_touch:
		_text(Vector2(0, vs.y - 120), "[E]  " + prompt, 22, Color(1, 0.95, 0.8), HORIZONTAL_ALIGNMENT_CENTER, vs.x)
	# --- Mensagem grande (VOCE MORREU / INIMIGO ABATIDO).
	if _big_t > 0.0:
		var k := _big_len - _big_t
		var a := clampf(k / 0.6, 0, 1) * clampf(_big_t / 0.8, 0, 1)
		var cy := vs.y * 0.45
		overlay.draw_rect(Rect2(0, cy - 60, vs.x, 100), Color(0, 0, 0, 0.6 * a))
		var c := Color(_big_color.r, _big_color.g, _big_color.b, a)
		_text(Vector2(0, cy + 14), _big_text, 64, c, HORIZONTAL_ALIGNMENT_CENTER, vs.x, 6)
		if _big_sub != "":
			_text(Vector2(0, cy + 70), _big_sub, 22, Color(0.9, 0.88, 0.8, a), HORIZONTAL_ALIGNMENT_CENTER, vs.x)


func _draw_title(vs: Vector2) -> void:
	overlay.draw_rect(Rect2(Vector2.ZERO, vs), Color(0, 0, 0, 0.55))
	var cy := vs.y * 0.38
	_text(Vector2(0, cy), "DRAGON SOULS", 92, Color(0.95, 0.78, 0.45), HORIZONTAL_ALIGNMENT_CENTER, vs.x, 8)
	_text(Vector2(0, cy + 50), "As cinzas do Rei Dragão de Ossos", 24, Color(0.85, 0.82, 0.75), HORIZONTAL_ALIGNMENT_CENTER, vs.x)
	var pulse := 0.55 + 0.45 * sin(Time.get_ticks_msec() / 400.0)
	_text(Vector2(0, vs.y * 0.72), "Toque na tela para começar", 28, Color(1, 1, 1, pulse), HORIZONTAL_ALIGNMENT_CENTER, vs.x)
	_text(Vector2(0, vs.y - 40), "Esquive no tempo certo. Bloqueie no último instante para aparar (parry). Pule a onda de choque do chefe.", 16, Color(0.75, 0.72, 0.68), HORIZONTAL_ALIGNMENT_CENTER, vs.x, 2)


# ------------------------------------------------------------------ menu da fogueira
func _build_menu() -> void:
	menu = PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(0.05, 0.04, 0.04, 0.88)
	sb.border_color = Color(0.6, 0.45, 0.25, 0.9)
	sb.set_border_width_all(2)
	sb.set_corner_radius_all(6)
	sb.set_content_margin_all(16)
	menu.add_theme_stylebox_override("panel", sb)
	menu.set_anchors_preset(Control.PRESET_TOP_LEFT)
	menu.position = Vector2(50, 96)
	menu.custom_minimum_size = Vector2(420, 0)
	menu.visible = false
	add_child(menu)
	_menu_box = VBoxContainer.new()
	_menu_box.add_theme_constant_override("separation", 7)
	menu.add_child(_menu_box)


func _btn(text: String, cb: Callable, enabled := true) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(380, 54)
	b.add_theme_font_size_override("font_size", 21)
	b.disabled = not enabled
	b.pressed.connect(func():
		Game.sfx("ui", null, -4.0)
		cb.call())
	_menu_box.add_child(b)
	return b


func _label(text: String, size := 20, color := Color(0.95, 0.88, 0.7)) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_size_override("font_size", size)
	l.add_theme_color_override("font_color", color)
	_menu_box.add_child(l)
	return l


func open_rest_menu(bonfire_idx: int) -> void:
	_menu_bonfire = bonfire_idx
	menu.visible = true
	_refresh_menu()


func _refresh_menu() -> void:
	for c in _menu_box.get_children():
		c.queue_free()
	_label("FOGUEIRA", 26)
	_label("Nível %d   -   Almas: %d" % [Game.level, Game.souls], 18, Color(0.8, 0.85, 0.95))
	var cost := Game.level_cost()
	_label("Custo para subir de nível: %d almas" % cost, 16, Color(0.75, 0.72, 0.65))
	var can := Game.souls >= cost
	_btn("Vigor  %d   (+Vida)" % Game.vigor, func(): _lvl("vigor"), can)
	_btn("Resistência  %d   (+Estamina)" % Game.endurance, func(): _lvl("endurance"), can)
	_btn("Força  %d   (+Dano)" % Game.strength, func(): _lvl("strength"), can)
	var bfs: Array = Game.main.level.bonfires
	for i in bfs.size():
		if i != _menu_bonfire and bfs[i].lit:
			var idx := i
			_btn("Viajar: Fogueira %d" % (i + 1), func(): _travel(idx))
	_btn("Levantar", close_rest_menu)


func _lvl(stat: String) -> void:
	if Game.level_up(stat):
		Game.player.refill()
		Game.sfx("heal", null, -2.0)
		const FX = preload("res://scripts/fx.gd")
		FX.rise(Game.player, Color(0.7, 0.85, 1.0, 1.0), 30)
	_refresh_menu()


func _travel(idx: int) -> void:
	menu.visible = false
	Game.main.travel_to(idx)


func close_rest_menu() -> void:
	if not menu.visible:
		return
	menu.visible = false
	Game.main.leave_rest()
