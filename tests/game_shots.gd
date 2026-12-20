extends SceneTree
## Fotos do modo de jogo: godot -s res://tests/game_shots.gd -- <pasta>
var game
var out := "user://"
func _initialize():
	var a := OS.get_cmdline_user_args()
	if a.size() > 0: out = a[0]
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	run()
func snap(name: String) -> void:
	await process_frame
	await process_frame
	root.get_texture().get_image().save_png("%s/game_%s.png" % [out, name])
func run():
	await create_timer(1.0).timeout
	await snap("1_inicio")
	var c: TouchControls = game.controls
	var p: Player = game.player
	c.move = Vector2(0.3, -1.0)
	c._stick_touch = 9
	c._stick_center = c._stick_home + Vector2(-20, 10)
	c.queue_redraw()
	await create_timer(1.3).timeout
	await snap("2_correndo")
	c.move = Vector2.ZERO
	c._stick_touch = -1
	c._stick_center = c._stick_home
	var d: Dummy = game.dummies[0]
	p.global_position = d.global_position + Vector3(0.3, 0, -1.4)
	p.facing = 0.0
	game.rig.yaw = PI + 0.5
	await create_timer(0.5).timeout
	p.press("square")
	await create_timer(0.27).timeout
	c.press("square")
	await snap("3_golpe")
	await create_timer(0.3).timeout
	p.press("square")
	await create_timer(0.3).timeout
	p.press("square")
	await create_timer(0.5).timeout
	await snap("4_combo")
	quit()
