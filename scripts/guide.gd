class_name Guide
extends Control
## Seta discreta no alto da tela: para que lado e a que distancia esta quem o
## samurai procura (Quests.guide). Some quando ele chega perto.

const NEAR := 9.0

var game: Game
var goal: Node3D
var far := 0.0
var turn := 0.0
var font: Font


func _ready() -> void:
	name = "Guia"
	process_mode = Node.PROCESS_MODE_ALWAYS  # para sumir quando um menu para o jogo
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	offset_left = -70
	offset_right = 70
	offset_top = 14
	offset_bottom = 90
	font = Inventory.font("forte")


func _process(_delta: float) -> void:
	goal = game.villagers.get(Quests.guide)
	if Quests.guide == "guarda" and game.hunt.active():
		goal = game.hunt  # aceitou a cacada: a seta leva ao acampamento
	var at := Vector3.INF if goal == null else goal.global_position
	var stop := NEAR
	if Wanted.pointing and Wanted.tracked != "" and game.wanted:  # pedido no livro: a regiao, nunca a pessoa
		at = game.wanted.region()
		stop = 16.0
	var on: bool = at != Vector3.INF and not get_tree().paused and not Story.fighting() and not game.training.running() and not game.player.is_dead() and not game.inv_panel.visible
	if on:
		var d := at - game.player.global_position
		d.y = 0.0
		far = d.length()
		on = far > stop
		var f := -game.rig.global_transform.basis.z
		turn = angle_difference(atan2(d.x, d.z), atan2(f.x, f.z))
	visible = on
	if on:
		queue_redraw()


func _draw() -> void:
	var m := Vector2(size.x / 2.0, 24)
	var t := Transform2D(turn, m)
	var tip := PackedVector2Array([t * Vector2(0, -17), t * Vector2(12, 12), t * Vector2(0, 5), t * Vector2(-12, 12)])
	var dark := PackedVector2Array()
	for p in tip:
		dark.append(p + Vector2(1.5, 2))
	draw_colored_polygon(dark, Color(0, 0, 0, 0.55))
	draw_colored_polygon(tip, Color(0.92, 0.95, 1.0, 0.9))
	var s := "%d m" % roundi(far)
	var w := font.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, 19).x
	draw_string(font, Vector2(m.x - w / 2.0 + 1, 63), s, HORIZONTAL_ALIGNMENT_LEFT, -1, 19, Color(0, 0, 0, 0.7))
	draw_string(font, Vector2(m.x - w / 2.0, 62), s, HORIZONTAL_ALIGNMENT_LEFT, -1, 19, Color(0.92, 0.95, 1.0))
