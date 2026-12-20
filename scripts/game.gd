extends Node3D
## Modo de jogo: o samurai no dojo com bonecos de treino.
## Joystick esquerdo move; □ ataque leve, △ ataque forte, ✕ pular, ○ esquivar.

const DUMMY_SPOTS := [Vector3(-2.2, 0, 2.5), Vector3(2.2, 0, 2.5), Vector3(0, 0, 4.2), Vector3(-4.0, 0, -2.0), Vector3(4.0, 0, -2.0)]

var dojo: Dojo
var player: Player
var rig: CameraRig
var controls: TouchControls
var dummies: Array = []
var hits := 0
var hits_label: Label
var combo_label: Label
var combo_fade := 0.0
var help: Label
var help_time := 9.0
var move_label: Label
var move_fade := 0.0
var moves_panel: PanelContainer

const MOVES := [
	["□", "Ataque leve. No ritmo: combo de 3 golpes"],
	["△", "Ataque forte. No ritmo (△ △ △): combo pesado"],
	["□ □ △", "Finalizador com o ombro"],
	["□ △", "Entra no combo pesado"],
	["Segurar △", "Concentra energia; solte para o corte de energia"],
	["Correndo + □", "Investida com corte"],
	["Disparando + ○", "Deslize"],
	["Disparando + ✕", "Pulo acrobático"],
	["○", "Esquiva (rolamento); corta o fim de um ataque"],
	["✕", "Pular"],
]


func _ready() -> void:
	dojo = Dojo.new()
	add_child(dojo)
	for p in DUMMY_SPOTS:
		var d := Dummy.new()
		d.position = p
		add_child(d)
		dummies.append(d)
	player = Player.new()
	add_child(player)
	player.targets = dummies
	player.attack_landed.connect(_on_attack_landed)
	player.move_started.connect(_on_move_started)

	var layer := CanvasLayer.new()
	add_child(layer)
	controls = TouchControls.new()
	layer.add_child(controls)
	player.controls = controls
	controls.button_pressed.connect(player.press)

	rig = CameraRig.new()
	rig.target = player
	rig.controls = controls
	add_child(rig)
	_build_hud(layer)


func _process(delta: float) -> void:
	player.cam_basis = rig.global_transform.basis
	if combo_fade > 0.0:
		combo_fade -= delta
		combo_label.modulate.a = clampf(combo_fade / 0.4, 0.0, 1.0)
	if move_fade > 0.0:
		move_fade -= delta
		move_label.modulate.a = clampf(move_fade / 0.35, 0.0, 1.0)
	if help_time > 0.0:
		help_time -= delta
		help.modulate.a = clampf(help_time / 1.5, 0.0, 1.0)


func _on_attack_landed(_t: Node, power: float) -> void:
	hits += 1
	hits_label.text = "Golpes: %d" % hits
	rig.add_shake(0.5 + 0.35 * power)
	if player.combo_count >= 2:
		combo_label.text = "Combo x%d" % player.combo_count
		combo_fade = 1.2


func _on_move_started(label: String) -> void:
	move_label.text = label
	move_fade = 1.1


func _toggle_moves() -> void:
	moves_panel.visible = not moves_panel.visible
	help_time = 0.0
	help.modulate.a = 0.0


func _build_hud(layer: CanvasLayer) -> void:
	var theme := Theme.new()
	theme.default_font_size = 24
	var top := HBoxContainer.new()
	top.theme = theme
	top.anchor_left = 1.0
	top.anchor_right = 1.0
	top.offset_left = -480
	top.offset_right = -24
	top.offset_top = 18
	top.offset_bottom = 82
	top.alignment = BoxContainer.ALIGNMENT_END
	layer.add_child(top)
	var anim_btn := Button.new()
	anim_btn.text = "Animações"
	anim_btn.custom_minimum_size = Vector2(170, 60)
	anim_btn.focus_mode = Control.FOCUS_NONE
	anim_btn.pressed.connect(func(): get_tree().change_scene_to_file("res://scenes/viewer.tscn"))
	top.add_child(anim_btn)
	var moves_btn := Button.new()
	moves_btn.text = "Golpes"
	moves_btn.custom_minimum_size = Vector2(130, 60)
	moves_btn.focus_mode = Control.FOCUS_NONE
	moves_btn.pressed.connect(_toggle_moves)
	top.add_child(moves_btn)
	top.move_child(moves_btn, 0)

	moves_panel = PanelContainer.new()
	moves_panel.theme = theme
	moves_panel.visible = false
	moves_panel.anchor_left = 0.5
	moves_panel.anchor_right = 0.5
	moves_panel.offset_left = -330
	moves_panel.offset_right = 330
	moves_panel.offset_top = 100
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(0.03, 0.02, 0.02, 0.86)
	sb.border_color = Color(0.6, 0.15, 0.1)
	sb.set_border_width_all(2)
	sb.set_corner_radius_all(10)
	sb.set_content_margin_all(18)
	moves_panel.add_theme_stylebox_override("panel", sb)
	moves_panel.gui_input.connect(func(e):
		if (e is InputEventMouseButton and e.pressed) or (e is InputEventScreenTouch and e.pressed):
			moves_panel.visible = false)
	layer.add_child(moves_panel)
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 26)
	grid.add_theme_constant_override("v_separation", 8)
	moves_panel.add_child(grid)
	for m in MOVES:
		var k := Label.new()
		k.text = m[0]
		k.add_theme_color_override("font_color", Color(1.0, 0.55, 0.4))
		grid.add_child(k)
		var d := Label.new()
		d.text = m[1]
		grid.add_child(d)

	var info := VBoxContainer.new()
	info.theme = theme
	info.position = Vector2(28, 18)
	info.mouse_filter = Control.MOUSE_FILTER_IGNORE
	layer.add_child(info)
	var title := Label.new()
	title.text = "SAMURAI SOMBRIO  ·  dojo"
	title.add_theme_font_size_override("font_size", 18)
	title.add_theme_color_override("font_color", Color(0.85, 0.3, 0.25))
	info.add_child(title)
	hits_label = Label.new()
	hits_label.text = "Golpes: 0"
	_shadow(hits_label)
	info.add_child(hits_label)
	combo_label = Label.new()
	combo_label.add_theme_font_size_override("font_size", 34)
	combo_label.add_theme_color_override("font_color", Color(1.0, 0.45, 0.3))
	combo_label.modulate.a = 0.0
	_shadow(combo_label)
	info.add_child(combo_label)

	move_label = Label.new()
	move_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	move_label.anchor_left = 0.0
	move_label.anchor_right = 1.0
	move_label.anchor_top = 1.0
	move_label.anchor_bottom = 1.0
	move_label.offset_top = -120
	move_label.offset_bottom = -70
	move_label.add_theme_font_size_override("font_size", 34)
	move_label.add_theme_color_override("font_color", Color(1.0, 0.4, 0.28))
	move_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	move_label.modulate.a = 0.0
	_shadow(move_label)
	layer.add_child(move_label)

	help = Label.new()
	help.text = "Quadrado: ataque leve (combo)   Triângulo: ataque forte   X: pular   Bola: esquivar\nJoystick: mover   Arraste a tela: câmera   Botão Golpes: lista de golpes especiais"
	help.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	help.anchor_left = 0.0
	help.anchor_right = 1.0
	help.offset_top = 110
	help.offset_bottom = 180
	help.add_theme_font_size_override("font_size", 22)
	help.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_shadow(help)
	layer.add_child(help)


func _shadow(l: Label) -> void:
	l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.85))
	l.add_theme_constant_override("shadow_offset_x", 2)
	l.add_theme_constant_override("shadow_offset_y", 2)
