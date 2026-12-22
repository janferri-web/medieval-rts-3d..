extends Node3D
## Visualizador de animacoes do Samurai Sombrio.
## Arraste para girar a camera, pinça (dois dedos) para zoom.

const SPEEDS := [1.0, 0.5, 0.25]
const SPEED_LABELS := ["Vel 1x", "Vel 0.5x", "Vel 0.25x"]
const SWORD_MODES := ["Auto", "Mão", "Bainha"]

var samurai: Samurai
var cam: Camera3D
var entries: Array = []
var index := 0
var speed_i := 0
var sword_mode := 0
var paused := false
var auto_orbit := false

var yaw := 0.35
var pitch := -0.12
var dist := 3.1
var target := Vector3(0, 1.0, 0)
var touches := {}
var pinch_start := 0.0
var pinch_dist0 := 0.0
var replay_timer := -1.0

var ui: Control
var name_label: Label
var desc_label: Label
var count_label: Label
var time_label: Label
var slider: HSlider
var pause_btn: Button
var speed_btn: Button
var sword_btn: Button
var orbit_btn: Button
var list_panel: PanelContainer
var item_list: ItemList
var scrubbing := false


func _ready() -> void:
	_stage()
	samurai = Samurai.new()
	add_child(samurai)
	cam = Camera3D.new()
	cam.fov = 50.0
	cam.near = 0.05
	add_child(cam)
	cam.current = true
	# Luz de preenchimento suave que acompanha a camera (o samurai e muito escuro)
	var fill := OmniLight3D.new()
	fill.light_color = Color(1.0, 0.92, 0.85)
	fill.light_energy = 0.9
	fill.omni_range = 9.0
	fill.position = Vector3(0.6, 0.8, 0)
	cam.add_child(fill)
	var have := samurai.animation_list()
	for e in AnimCatalog.ENTRIES:
		if e[0] in have:
			entries.append(e)
	samurai.anim.animation_finished.connect(_on_anim_finished)
	_build_ui()
	index = 0
	_play_current()


## Fundo escuro e chao liso: so o samurai aparece.
func _stage() -> void:
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color(0.03, 0.04, 0.06)
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color(0.45, 0.55, 0.75)
	e.ambient_light_energy = 0.5
	e.fog_enabled = true
	e.fog_light_color = e.background_color
	e.fog_density = 0.09
	var we := WorldEnvironment.new()
	we.environment = e
	add_child(we)
	var floor_mesh := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(60, 60)
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.13, 0.13, 0.15)
	pm.material = m
	floor_mesh.mesh = pm
	add_child(floor_mesh)
	var key := DirectionalLight3D.new()
	key.basis = Basis.looking_at(Vector3(-0.5, -1.0, -0.7), Vector3.UP)
	key.light_color = Color(1.0, 0.9, 0.78)
	key.light_energy = 1.2
	key.shadow_enabled = true
	key.directional_shadow_max_distance = 20.0
	add_child(key)


func _process(delta: float) -> void:
	if auto_orbit and touches.is_empty():
		yaw += delta * 0.35
	var hips := samurai.skeleton.global_transform * samurai.skeleton.get_bone_global_pose(samurai.skeleton.find_bone("Hips")).origin
	var want := Vector3(hips.x, clampf(hips.y + 0.1, 0.5, 1.4), hips.z)
	target = target.lerp(want, clampf(delta * 4.0, 0.0, 1.0))
	var offs := Vector3(sin(yaw) * cos(pitch), -sin(pitch), cos(yaw) * cos(pitch)) * dist
	cam.look_at_from_position(target + offs, target)
	if replay_timer >= 0.0:
		replay_timer -= delta
		if replay_timer < 0.0:
			_play_current(false)
	var a := samurai.anim
	if a.assigned_animation != "" and not scrubbing:
		slider.max_value = a.current_animation_length
		slider.set_value_no_signal(a.current_animation_position)
	if a.assigned_animation != "":
		time_label.text = "%.2f / %.2f s" % [a.current_animation_position, a.current_animation_length]


func _on_anim_finished(_n: StringName) -> void:
	replay_timer = 0.6


func _play_current(update_ui := true) -> void:
	var e: Array = entries[index]
	var in_hand: bool = e[3]
	if sword_mode == 1:
		in_hand = true
	elif sword_mode == 2:
		in_hand = false
	if samurai.sword_in_hand != in_hand:
		samurai.set_sword_in_hand(in_hand)
	samurai.play(e[0], 0.2, SPEEDS[speed_i])
	if paused:
		samurai.anim.pause()
	replay_timer = -1.0
	if update_ui:
		name_label.text = e[0]
		desc_label.text = "%s  —  %s" % [e[1], e[2]]
		count_label.text = "%d / %d" % [index + 1, entries.size()]
		item_list.select(index)
		item_list.ensure_current_is_visible()


func _step(d: int) -> void:
	index = wrapi(index + d, 0, entries.size())
	_play_current()


# ---------------------------------------------------------------- interface

func _build_ui() -> void:
	var layer := CanvasLayer.new()
	add_child(layer)
	ui = Control.new()
	ui.set_anchors_preset(Control.PRESET_FULL_RECT)
	ui.mouse_filter = Control.MOUSE_FILTER_IGNORE
	layer.add_child(ui)
	var theme := Theme.new()
	theme.default_font_size = 24
	ui.theme = theme

	var margin := 28.0
	var safe := DisplayServer.get_display_safe_area()
	var win := DisplayServer.window_get_size()
	var vp := get_viewport().get_visible_rect().size
	var left_inset := 0.0
	var right_inset := 0.0
	if win.x > 0 and safe.size.x > 0:
		left_inset = safe.position.x * vp.x / win.x
		right_inset = (win.x - safe.end.x) * vp.x / win.x

	# Topo: nome e descricao da animacao
	var top := VBoxContainer.new()
	top.position = Vector2(margin + left_inset, 18)
	top.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ui.add_child(top)
	var title := Label.new()
	title.text = "SAMURAI SOMBRIO  ·  animações"
	title.add_theme_font_size_override("font_size", 18)
	title.add_theme_color_override("font_color", Color(0.85, 0.3, 0.25))
	top.add_child(title)
	name_label = Label.new()
	name_label.add_theme_font_size_override("font_size", 38)
	_shadow(name_label)
	top.add_child(name_label)
	desc_label = Label.new()
	desc_label.add_theme_color_override("font_color", Color(0.9, 0.86, 0.78))
	_shadow(desc_label)
	top.add_child(desc_label)
	count_label = Label.new()
	count_label.add_theme_color_override("font_color", Color(0.7, 0.7, 0.7))
	_shadow(count_label)
	top.add_child(count_label)

	# Base: linha do tempo e botoes
	var bottom := VBoxContainer.new()
	bottom.anchor_left = 0.0
	bottom.anchor_right = 1.0
	bottom.anchor_top = 1.0
	bottom.anchor_bottom = 1.0
	bottom.offset_left = margin + left_inset
	bottom.offset_right = -margin - right_inset
	bottom.offset_top = -150
	bottom.offset_bottom = -16
	bottom.add_theme_constant_override("separation", 10)
	ui.add_child(bottom)
	var tl := HBoxContainer.new()
	bottom.add_child(tl)
	slider = HSlider.new()
	slider.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	slider.step = 0.0
	slider.custom_minimum_size = Vector2(0, 40)
	slider.drag_started.connect(func(): scrubbing = true)
	slider.drag_ended.connect(func(_c): scrubbing = false)
	slider.value_changed.connect(_on_scrub)
	tl.add_child(slider)
	time_label = Label.new()
	time_label.custom_minimum_size = Vector2(190, 0)
	time_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	_shadow(time_label)
	tl.add_child(time_label)

	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	bottom.add_child(row)
	_button(row, "< Anterior", func(): _step(-1))
	pause_btn = _button(row, "Pausar", _toggle_pause)
	_button(row, "Próxima >", func(): _step(1))
	speed_btn = _button(row, SPEED_LABELS[0], _cycle_speed)
	sword_btn = _button(row, "Espada: Auto", _cycle_sword)
	orbit_btn = _button(row, "Girar", _toggle_orbit)
	_button(row, "Lista", _toggle_list)
	_button(row, "Voltar", func(): get_tree().change_scene_to_file("res://scenes/main.tscn"))

	# Lista de todas as animacoes
	list_panel = PanelContainer.new()
	list_panel.anchor_left = 1.0
	list_panel.anchor_right = 1.0
	list_panel.anchor_top = 0.0
	list_panel.anchor_bottom = 1.0
	list_panel.offset_left = -560 - right_inset
	list_panel.offset_right = -margin - right_inset
	list_panel.offset_top = 16
	list_panel.offset_bottom = -170
	list_panel.visible = false
	ui.add_child(list_panel)
	item_list = ItemList.new()
	item_list.add_theme_font_size_override("font_size", 22)
	for e in entries:
		item_list.add_item("%s · %s" % [e[1], e[0]])
	item_list.item_selected.connect(func(i):
		index = i
		_play_current())
	list_panel.add_child(item_list)


func _shadow(l: Label) -> void:
	l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.85))
	l.add_theme_constant_override("shadow_offset_x", 2)
	l.add_theme_constant_override("shadow_offset_y", 2)


func _button(parent: Control, text: String, cb: Callable) -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(0, 70)
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	b.focus_mode = Control.FOCUS_NONE
	b.pressed.connect(cb)
	parent.add_child(b)
	return b


func _on_scrub(v: float) -> void:
	if scrubbing and samurai.anim.assigned_animation != "":
		samurai.anim.seek(v, true)


func _toggle_pause() -> void:
	paused = not paused
	if paused:
		samurai.anim.pause()
	else:
		if samurai.anim.assigned_animation == "" or replay_timer >= 0.0:
			_play_current(false)
		else:
			samurai.anim.play()
	pause_btn.text = "Tocar" if paused else "Pausar"


func _cycle_speed() -> void:
	speed_i = (speed_i + 1) % SPEEDS.size()
	samurai.anim.speed_scale = 1.0
	var pos := samurai.anim.current_animation_position
	samurai.play(entries[index][0], 0.0, SPEEDS[speed_i])
	samurai.anim.seek(pos, true)
	if paused:
		samurai.anim.pause()
	speed_btn.text = SPEED_LABELS[speed_i]


func _cycle_sword() -> void:
	sword_mode = (sword_mode + 1) % SWORD_MODES.size()
	sword_btn.text = "Espada: " + SWORD_MODES[sword_mode]
	var pos := samurai.anim.current_animation_position
	_play_current(false)
	samurai.anim.seek(pos, true)


func _toggle_orbit() -> void:
	auto_orbit = not auto_orbit
	orbit_btn.text = "Parar giro" if auto_orbit else "Girar"


func _toggle_list() -> void:
	list_panel.visible = not list_panel.visible
	if list_panel.visible:
		item_list.select(index)
		item_list.ensure_current_is_visible.call_deferred()


# ---------------------------------------------------------------- camera (toque)

func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventScreenTouch:
		if event.pressed:
			touches[event.index] = event.position
		else:
			touches.erase(event.index)
		if touches.size() == 2:
			var p: Array = touches.values()
			pinch_dist0 = (p[0] as Vector2).distance_to(p[1])
			pinch_start = dist
	elif event is InputEventScreenDrag:
		touches[event.index] = event.position
		if touches.size() >= 2:
			var p: Array = touches.values()
			var d := (p[0] as Vector2).distance_to(p[1])
			if pinch_dist0 > 10.0:
				dist = clampf(pinch_start * pinch_dist0 / max(d, 1.0), 1.2, 9.0)
		else:
			_orbit(event.relative)
	elif event is InputEventMouseMotion and event.device != InputEvent.DEVICE_ID_EMULATION:
		if event.button_mask & MOUSE_BUTTON_MASK_LEFT:
			_orbit(event.relative)
	elif event is InputEventMouseButton and event.device != InputEvent.DEVICE_ID_EMULATION and event.pressed:
		if event.button_index == MOUSE_BUTTON_WHEEL_UP:
			dist = clampf(dist * 0.9, 1.2, 9.0)
		elif event.button_index == MOUSE_BUTTON_WHEEL_DOWN:
			dist = clampf(dist * 1.1, 1.2, 9.0)


func _orbit(rel: Vector2) -> void:
	yaw -= rel.x * 0.008
	pitch = clampf(pitch + rel.y * 0.006, -1.2, 0.5)
