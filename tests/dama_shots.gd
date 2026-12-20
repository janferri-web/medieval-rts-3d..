extends SceneTree
## Fotos da Dama da Lamina Fantasma: godot -s res://tests/dama_shots.gd -- <pasta>
var game: Game
var out := "user://"
func _initialize():
	var a := OS.get_cmdline_user_args()
	if a.size() > 0: out = a[0]
	game = load("res://scenes/main.tscn").instantiate()
	game.mode = "arena"
	root.add_child(game)
	run()
func snap(name: String) -> void:
	await process_frame
	await process_frame
	root.get_texture().get_image().save_png("%s/dama_%s.png" % [out, name])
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
	await wait(0.4)
func run():
	await wait(0.5)
	var p: Player = game.player
	await place(Vector3(0.6, 0, -1.4), 0.0, PI + 0.35)
	var d := game.spawn_enemy("dama", Vector3(0, 0, 1.4))
	d.data = d.data.duplicate()
	d.data["attacks"] = []
	d.data["ghost"] = false
	d.block_chance = 0.0
	d.dodge_chance = 0.0
	d.cooldown = 999.0
	d.facing = PI
	await wait(1.0)
	await snap("0_parada")
	# combo de varios cortes
	await place(Vector3(0.5, 0, -0.6), 0.0, PI + 0.5)
	d.data["attacks"] = ["flurry"]
	d.cooldown = 0.0
	for i in 300:
		await physics_frame
		if d.state == Enemy.State.ATTACK:
			break
	d.data["attacks"] = []
	await wait(0.35)
	await snap("1_combo_a")
	await wait(0.4)
	await snap("1_combo_b")
	await wait(1.5)
	p.revive()
	# some e reaparece atras
	d.data["ghost"] = true
	await place(Vector3(0.0, 0, -0.5), 0.0, PI + 0.4)
	d.global_position = Vector3(0, 0, 1.3)
	d.state = Enemy.State.IDLE
	d.blink_cd = 0.0
	d._start_blink()
	for i in 6:
		await physics_frame
	await snap("2_sumindo")
	while d.blink_phase == 0:
		await physics_frame
	for i in 9:
		await physics_frame
	await snap("3_reaparecendo")
	while d.state == Enemy.State.BLINK:
		await physics_frame
	await wait(0.3)
	await snap("4_ataque_por_tras")
	await wait(1.0)
	quit()
