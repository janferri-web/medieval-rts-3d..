extends SceneTree
## Fotos da luta montada dentro do jogo, com a camera do jogador. Uso: ... -- <pasta> <espada|lanca|arco> [cavalo]
var out := ""
var game: Game


func _initialize() -> void:
	out = OS.get_cmdline_user_args()[0]
	RenderingServer.render_loop_enabled = false
	run()


func steps(n: int) -> void:
	for i in n:
		await physics_frame


func shot(n: String) -> void:
	RenderingServer.render_loop_enabled = true
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("%s/%s.png" % [out, n])
	RenderingServer.render_loop_enabled = false


func run() -> void:
	var arm: String = OS.get_cmdline_user_args()[1]
	var kind := "malhado" if OS.get_cmdline_user_args().size() < 3 else OS.get_cmdline_user_args()[2]
	await process_frame
	game = load("res://scripts/arena/test_mode.gd").new()
	root.add_child(game)
	await steps(20)
	game.go_field(kind)
	await steps(20)
	var h: Horse = game.herd[0]
	var p := game.player
	p.global_position = h.global_transform * Vector3(1.1, 0.3, 0.2)
	await steps(20)
	p.riding.mount(h)
	while p.state != Player.State.RIDE:
		await steps(1)
	var f := p.riding.fight
	f.arm = arm
	f._take_out()
	h.place(game.field.at(-72, -25), 0.0)
	game.rig.yaw = PI
	game.help_time = 0.1
	h.hp *= 0.7
	game.controls.move = Vector2(0, -1)
	game.controls.held["cross"] = true
	await steps(60)
	var x := 1.4 if arm == "espada" else -0.8
	for i in 3:
		var q := h.global_transform * Vector3(x + (i % 2) * 2.0, 0, 22.0 + i * 3.0)
		var e := game.spawn_enemy(["ashigaru", "ronin", "ashigaru"][i], game.field.at(q.x - 500.0, q.z) + Vector3.UP * 0.05)
	var foe: Enemy = game.enemies[0]
	if arm != "espada":
		game.controls.press("square")
	for i in 200:
		await steps(1)
		if (h.global_transform.affine_inverse() * foe.global_position).z < {"espada": 5.0, "lanca": 4.0, "arco": 13.0}[arm]:
			break
	await shot("%s_0" % arm)
	if arm == "espada":
		game.controls.press("square")
		await steps(4)
		game.controls.release("square")
	elif arm == "arco":
		game.controls.release("square")
	for i in 5:
		await steps(6)
		await shot("%s_%d" % [arm, i + 1])
		print("gd: ", arm, i, " vidas ", game.enemies.filter(func(e): return is_instance_valid(e)).map(func(e): return [snappedf(e.hp, 0.1), snapped(h.global_transform.affine_inverse() * e.global_position, Vector3.ONE * 0.1)]))
	quit()
