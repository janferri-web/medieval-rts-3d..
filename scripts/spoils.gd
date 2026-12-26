class_name Spoils
extends Control
## Recompensas de uma missao: as pecas girando devagar, os nomes e o proximo passo.

signal closed

var game: Game
var t := 0.0
var turn: Array[Node3D] = []


## itens: [id do modelo, nome, texto curto]
static func show_all(g: Game, title: String, items: Array, after: String) -> Spoils:
	var s := Spoils.new()
	s.game = g
	s.name = "Recompensa"
	g.hud.add_child(s)
	s._build(title, items, after)
	return s


func _build(title: String, items: Array, after: String) -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	var shade := ColorRect.new()
	shade.color = Color(0.015, 0.012, 0.02, 0.84)
	shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	shade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(shade)
	var center := CenterContainer.new()
	center.mouse_filter = Control.MOUSE_FILTER_IGNORE
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(center)
	var box := VBoxContainer.new()
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.add_theme_constant_override("separation", 14)
	center.add_child(box)
	box.add_child(_text(title, "titulo", 46, Inventory.PAPER))
	var row := HBoxContainer.new()
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.alignment = BoxContainer.ALIGNMENT_CENTER
	row.add_theme_constant_override("separation", 34)
	box.add_child(row)
	for it: Array in items:
		var c := VBoxContainer.new()
		c.mouse_filter = Control.MOUSE_FILTER_IGNORE
		c.custom_minimum_size.x = 300
		row.add_child(c)
		var v := SubViewport.new()
		v.own_world_3d = true
		v.transparent_bg = true
		v.msaa_3d = Viewport.MSAA_4X
		v.size = Vector2i(460, 400)
		add_child(v)
		WeaponView.lights(v)
		var holder := Node3D.new()
		holder.basis = WeaponView.pose(it[0])
		holder.add_child(WeaponView.fitted(it[0], 1.7))
		v.add_child(holder)
		turn.append(holder)
		var eye := Camera3D.new()
		eye.fov = 24.0
		eye.position.z = 5.0
		v.add_child(eye)
		var pic := TextureRect.new()
		pic.texture = v.get_texture()
		pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		pic.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		pic.custom_minimum_size = Vector2(300, 230)
		pic.mouse_filter = Control.MOUSE_FILTER_IGNORE
		c.add_child(pic)
		c.add_child(_text(it[1], "forte", 25, Color(1.0, 0.82, 0.52)))
		var d := _text(it[2], "texto", 20, Color(0.8, 0.8, 0.84))
		d.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		c.add_child(d)
	var n := _text(after, "texto", 24, Inventory.PAPER)
	n.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	n.custom_minimum_size.x = 860
	box.add_child(n)
	box.add_child(_text("Toque para continuar", "texto", 19, Inventory.DIM))
	modulate.a = 0.0
	create_tween().tween_property(self, "modulate:a", 1.0, 0.4)
	get_tree().paused = true
	game.show_only(self, true)


func _text(s: String, f: String, px: int, col: Color) -> Label:
	var l := Label.new()
	l.text = s
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.add_theme_font_override("font", Inventory.font(f))
	l.add_theme_font_size_override("font_size", px)
	l.add_theme_color_override("font_color", col)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


func _process(delta: float) -> void:
	t += delta
	for n in turn:  # balanca de um lado para o outro, sem nunca dar as costas
		n.basis = Basis(Vector3.UP, 0.55 * 0.8 * cos(t * 0.8) * delta) * n.basis


func _gui_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.pressed and t > 0.6:
		accept_event()
		close()


func close() -> void:
	game.show_only(self, false)
	get_tree().paused = false
	closed.emit()
	queue_free()
