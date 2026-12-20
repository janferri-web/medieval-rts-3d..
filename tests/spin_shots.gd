extends SceneTree
## Fotos do Corte Circular e do Contragolpe Giratorio: godot -s res://tests/spin_shots.gd -- <pasta>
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
	root.get_texture().get_image().save_png("%s/giro_%s.png" % [out, name])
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
func calm(style: String, pos: Vector3, face := PI) -> Enemy:
	var e := game.spawn_enemy(style, pos)
	e.block_chance = 0.0
	e.dodge_chance = 0.0
	e.data = e.data.duplicate()
	e.data["attacks"] = []
	e.facing = face
	return e
func run():
	await wait(0.5)
	var p: Player = game.player
	await place(Vector3(0, 0, 0), 0.0, PI + 0.7)
	calm("ashigaru", Vector3(0, 0, 1.4), PI)
	calm("ronin", Vector3(-1.4, 0, -0.2), PI / 2)
	calm("shinobi", Vector3(1.4, 0, -0.3), -PI / 2)
	calm("ashigaru", Vector3(0.2, 0, -1.5), 0.0)
	await wait(0.6)
	p.controls.held["square"] = true
	p.press("square")
	var n := 0
	for i in 200:
		await physics_frame
		if p.attack_id == "spin" and p.spin_t0 >= 0.0:
			var k := (p.state_time - p.spin_t0) / Player.SPIN_TIME
			if n < 4 and k > n * 0.3:
				await snap("%d_corte_circular" % (n + 1))
				n += 1
	p.controls.held.erase("square")
	await wait(0.4)
	await snap("5_depois")
	for e in game.enemies:
		e.queue_free()
	await wait(1.5)
	# contragolpe giratorio: ronin ataca pelas costas
	await place(Vector3(0, 0, 0), 0.0, PI + 1.3)
	var r := calm("ronin", Vector3(0, 0, -1.45), 0.0)
	await wait(0.5)
	r.data["attacks"] = ["slash"]
	r.cooldown = 0.0
	var res := []
	p.hurt.connect(func(x): res.append(x))
	var blocked := false
	for i in 240:
		await physics_frame
		if not blocked and r.state == Enemy.State.ATTACK:
			if not r.windows.is_empty() and r.samurai.anim.current_animation_position > r.windows[0][0] - 0.18:
				p.controls.held["circle"] = true
				p.press("circle")
				blocked = true
		if res.size() > 0:
			break
	await wait(0.05)
	await snap("6_contragolpe_%s" % (res[0] if res.size() > 0 else "nada"))
	await wait(0.35)
	await snap("7_inimigo_tonto")
	p.controls.held.erase("circle")
	quit()
