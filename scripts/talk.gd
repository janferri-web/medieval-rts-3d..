class_name Talk
extends Control
## Conversa em cena: a camera corta entre os rostos, com legenda. Um toque passa
## a fala; "Pular" vai direto ao fim (o que se fica sabendo e o mesmo).
## Vozes: se existir res://assets/audio/falas/<id>.ogg, ela toca com a fala.
##
## elenco: quem -> [nome, Samurai]
## falas: [quem, texto, id da voz, segundos]; texto vazio = so a imagem.

const VOICES := "res://assets/audio/falas/"
const BAR := 74.0

var game: Game
var cast := {}
var lines: Array = []
var done := Callable()
var i := -1
var t := 0.0
var last := 4.0  # quanto dura a fala atual
var cam: Camera3D
var voice: AudioStreamPlayer
var name_l: Label
var text_l: Label
var skip_b: Button
var from := Transform3D.IDENTITY
var to := Transform3D.IDENTITY
var over := false
var side := 1.0


static func play(g: Game, who: Dictionary, what: Array, after: Callable) -> Talk:
	var n := Talk.new()
	n.game = g
	n.cast = who
	n.lines = what
	n.done = after
	g.hud.add_child(n)
	return n


func _ready() -> void:
	name = "Conversa"
	process_mode = Node.PROCESS_MODE_ALWAYS
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	for low: bool in [false, true]:
		var b := ColorRect.new()
		b.color = Color.BLACK
		b.mouse_filter = Control.MOUSE_FILTER_IGNORE
		b.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE if low else Control.PRESET_TOP_WIDE)
		if low:
			b.offset_top = 0.0
			create_tween().tween_property(b, "offset_top", -BAR, 0.3)
		else:
			b.offset_bottom = 0.0
			create_tween().tween_property(b, "offset_bottom", BAR, 0.3)
		add_child(b)
	var box := VBoxContainer.new()
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.anchor_left = 0.12
	box.anchor_right = 0.88
	box.anchor_top = 1.0
	box.anchor_bottom = 1.0
	box.offset_top = -196
	box.offset_bottom = -BAR - 10
	box.alignment = BoxContainer.ALIGNMENT_END
	box.add_theme_constant_override("separation", 0)
	add_child(box)
	name_l = _label(Inventory.font("forte"), 22, Color(1.0, 0.8, 0.5))
	box.add_child(name_l)
	text_l = _label(Inventory.font("texto"), 33, Color(0.97, 0.94, 0.88))
	text_l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	box.add_child(text_l)
	skip_b = Button.new()
	skip_b.name = "Pular"
	skip_b.text = "Pular"
	skip_b.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
	skip_b.offset_left = -170 - game.controls._safe_right
	skip_b.offset_right = -24 - game.controls._safe_right
	skip_b.offset_top = 8
	skip_b.offset_bottom = 66
	Inventory.dress(skip_b, Inventory.font("forte"), 24, "solto")
	skip_b.pressed.connect(finish)
	skip_b.visible = lines.any(func(l: Array): return l[1] != "")
	add_child(skip_b)
	voice = AudioStreamPlayer.new()
	voice.bus = "Voz"
	add_child(voice)
	cam = Camera3D.new()
	cam.near = 0.04
	cam.far = game.rig.cam.far
	game.add_child(cam)
	var l := OmniLight3D.new()  # so nos rostos
	l.light_color = Color(1.0, 0.86, 0.7)
	l.light_energy = 0.9
	l.light_cull_mask = 2
	l.omni_range = 6.0
	l.position = Vector3(0.5, 0.5, 0.0)
	cam.add_child(l)
	get_tree().paused = true
	game.show_only(self, true)
	for w: String in cast:
		(cast[w][1] as Samurai).process_mode = Node.PROCESS_MODE_ALWAYS
	next()


func _label(f: Font, px: int, col: Color) -> Label:
	var l := Label.new()
	l.add_theme_font_override("font", f)
	l.add_theme_font_size_override("font_size", px)
	l.add_theme_color_override("font_color", col)
	l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.9))
	l.add_theme_constant_override("shadow_offset_x", 2)
	l.add_theme_constant_override("shadow_offset_y", 2)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


static func head(s: Samurai) -> Vector3:
	var sk := s.skeleton
	return sk.to_global(sk.get_bone_global_pose(sk.find_bone("Head")).origin) + Vector3.UP * 0.07


func next() -> void:
	i += 1
	if i >= lines.size():
		finish()
		return
	t = 0.0
	var l: Array = lines[i]
	name_l.text = String(cast[l[0]][0]).to_upper() if l[1] != "" else ""
	text_l.text = l[1]
	last = float(l[3]) if l.size() > 3 else 1.6 + String(l[1]).length() * 0.075
	voice.stop()
	var f := VOICES + String(l[2]) + ".ogg" if l.size() > 2 else ""
	if f != "" and ResourceLoader.exists(f):
		voice.stream = load(f)
		voice.play()
		last = voice.stream.get_length() + 0.5
	_frame(l[0])


## Rosto de quem fala, por cima do ombro de quem ouve; a camera chega devagar.
func _frame(who: String) -> void:
	var a: Samurai = cast[who][1]
	var ha := head(a)
	var other: Samurai = null
	for w: String in cast:
		if w != who:
			other = cast[w][1]
	var look: Vector3 = head(other) - ha if other else a.global_basis.z
	var flat := Vector3(look.x, 0, look.z).normalized()
	var right := flat.cross(Vector3.UP)
	var far := 1.25 if other else 2.3
	var eye := ha + flat * far + right * 0.42 * side + Vector3.UP * clampf(look.y * 0.55, -0.35, 0.45)
	if other == null:
		eye += Vector3.DOWN * 0.45
	# parede no meio: chega mais perto
	var q := PhysicsRayQueryParameters3D.create(ha, eye, 1)
	var wall := game.get_world_3d().direct_space_state.intersect_ray(q)
	if wall:
		eye = ha.lerp(wall["position"], 0.85)
	cam.fov = 38.0 if other else 46.0
	var aim := ha + right * 0.10 * side + Vector3.DOWN * (0.05 if other else 0.3)
	from = Transform3D(Basis.IDENTITY, eye).looking_at(aim)
	to = Transform3D(Basis.IDENTITY, eye.lerp(ha, 0.12)).looking_at(aim)
	cam.global_transform = from
	cam.make_current()


func _process(delta: float) -> void:
	if over:
		return
	t += delta
	cam.global_transform = from.interpolate_with(to, smoothstep(0.0, 1.0, clampf(t / maxf(last, 0.1), 0.0, 1.0)))
	text_l.modulate.a = clampf(t / 0.2, 0.0, 1.0)
	name_l.modulate.a = text_l.modulate.a
	if t >= last:
		next()


func _gui_input(e: InputEvent) -> void:
	if e is InputEventMouseButton and e.pressed and e.button_index == MOUSE_BUTTON_LEFT and t > 0.25 and not over:
		accept_event()
		next()


func finish() -> void:
	if over:
		return
	over = true
	for w: String in cast:
		if is_instance_valid(cast[w][1]):
			(cast[w][1] as Samurai).process_mode = Node.PROCESS_MODE_INHERIT
	game.show_only(self, false)
	game.rig.cam.make_current()
	get_tree().paused = false
	cam.queue_free()
	queue_free()
	if done.is_valid():
		done.call()
