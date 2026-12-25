extends SceneTree
## Fotos do campo dos cavalos dentro do jogo. Uso: ... -- <pasta> [cavalo]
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
	await process_frame
	game = load("res://scripts/arena/test_mode.gd").new()
	root.add_child(game)
	await steps(20)
	var kind := "malhado" if OS.get_cmdline_user_args().size() < 2 else OS.get_cmdline_user_args()[1]
	var t0 := Time.get_ticks_msec()
	game.go_field(kind)
	print("campo pronto em %d ms" % (Time.get_ticks_msec() - t0))
	await steps(60)
	await shot("a_%s_chegada" % kind)
	var h: Horse = game.herd[0]
	var p := game.player
	p.global_position = h.global_transform * Vector3(1.1, 0.3, 0.2)
	await steps(20)
	await shot("b_%s_mao" % kind)
	p.riding.mount(h)
	while p.state != Player.State.RIDE:
		await steps(1)
	h.place(game.field.at(-72, -20), 0.0)
	game.rig.yaw = PI
	game.controls.move = Vector2(0, -0.8)
	await steps(110)
	await shot("c_%s_trote" % kind)
	game.controls.held["cross"] = true
	game.controls.move = Vector2(0.35, -1)
	await steps(150)
	await shot("d_%s_galope" % kind)
	game.rig.yaw = h.facing + PI + 1.5
	await steps(8)
	await shot("e_%s_lado" % kind)
	game._toggle_panel()
	game._toggle_herd()
	await steps(3)
	await process_frame
	await shot("f_%s_painel" % kind)
	quit()
