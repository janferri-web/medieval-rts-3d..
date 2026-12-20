extends SceneTree
## Fotos do modo de jogo: godot -s res://tests/game_shots.gd -- <pasta>
var game
var out := "user://"
func _initialize():
	var a := OS.get_cmdline_user_args()
	if a.size() > 0: out = a[0]
	game = load("res://scenes/main.tscn").instantiate()
	game.mode = "treino"
	root.add_child(game)
	run()
func snap(name: String) -> void:
	await process_frame
	await process_frame
	root.get_texture().get_image().save_png("%s/game_%s.png" % [out, name])
func wait(t: float) -> void:
	await create_timer(t).timeout
func place(pos: Vector3, face: float, yaw: float) -> void:
	var p: Player = game.player
	p.global_position = pos
	p.velocity = Vector3.ZERO
	p.facing = face
	p.state = Player.State.MOVE
	game.rig.yaw = yaw
	game.rig.follow = pos
	await wait(0.5)
func run():
	await wait(1.0)
	await snap("1_inicio")
	var c: TouchControls = game.controls
	var p: Player = game.player
	var d: Dummy = game.dummies[2]
	# combo pesado: golpe esmagador
	await place(d.global_position - Vector3(0.4, 0, 1.3), 0.0, PI + 0.9)
	p.press("triangle")
	await wait(0.3)
	p.press("triangle")
	await wait(0.45)
	p.press("triangle")
	await wait(0.32)
	await snap("2_esmagador")
	await wait(1.6)
	# finalizador de ombro
	await place(d.global_position - Vector3(0, 0, 1.3), 0.0, PI + 1.3)
	p.press("square")
	await wait(0.3)
	p.press("square")
	await wait(0.32)
	p.press("triangle")
	await wait(0.3)
	await snap("3_finalizador")
	await wait(1.0)
	# carregando energia
	await place(d.global_position - Vector3(0, 0, 5.0), 0.0, PI + 0.7)
	c.held["triangle"] = true
	p.press("triangle")
	await wait(1.3)
	await snap("4_carregando")
	c.held.erase("triangle")
	await wait(0.2)
	await snap("5_corte_energia")
	await wait(1.0)
	# deslize
	await place(Vector3(4.0, 0, 0.5), -PI / 2, PI)
	c.move = Vector2(1.0, 0)
	p.full_tilt_time = 1.0
	await wait(0.3)
	p.press("circle")
	await wait(0.5)
	c.move = Vector2.ZERO
	await snap("6_deslize")
	await wait(1.0)
	# pulo acrobatico
	await place(Vector3(4.0, 0, 0.5), -PI / 2, PI)
	c.move = Vector2(1.0, 0)
	p.full_tilt_time = 1.0
	await wait(0.3)
	p.press("cross")
	await wait(0.45)
	c.move = Vector2.ZERO
	await snap("7_pulo_acrobatico")
	await wait(1.5)
	# investida
	await place(d.global_position - Vector3(0, 0, 4.0), 0.0, PI + 1.4)
	c.move = Vector2(0, -1)
	await wait(0.4)
	p.press("square")
	await wait(0.33)
	c.move = Vector2.ZERO
	await snap("8_investida")
	await wait(1.5)
	game._toggle_moves()
	await snap("9_lista_golpes")
	quit()
