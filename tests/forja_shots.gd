extends SceneTree
## Fotos da forja. Uso: ... -- <pasta> <fora|dentro|ferreiro|loja>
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
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("%s/%s.png" % [out, n])
	RenderingServer.render_loop_enabled = false


func run() -> void:
	var what: String = OS.get_cmdline_user_args()[1]
	await process_frame
	game = load("res://scripts/arena/test_mode.gd").new()
	root.add_child(game)
	await steps(20)
	game.go_forge()
	game.help_time = 0.0
	game.center_fade = 0.0
	await steps(25)
	game.help.visible = false
	var s := game.smithy
	if what == "jogo":
		await shot("fora_jogo")
		quit()
		return
	var cam := Camera3D.new()
	cam.fov = 62.0
	root.add_child(cam)
	var views := {
		"fora": [[Vector3(-6, 3.2, 12), Vector3(0, 2.6, 0)], [Vector3(2.5, 1.7, 7.5), Vector3(0.6, 1.8, 0)], [Vector3(9.5, 4.5, -7), Vector3(0, 2.8, 0)]],
		"dentro": [[Vector3(1.2, 1.9, 3.6), Vector3(-0.8, 1.4, -3)], [Vector3(-2.2, 1.9, 1.0), Vector3(3.8, 1.3, 1.1)], [Vector3(2.4, 1.9, 0.2), Vector3(-4, 1.3, 1.3)], [Vector3(0.6, 1.9, 0.9), Vector3(2.7, 1.3, -3.5)]],
		"ferreiro": [[Vector3(1.9, 1.75, 0.9), Vector3(0.3, 1.25, -1.9)], [Vector3(-1.6, 1.6, -0.3), Vector3(0.3, 1.2, -1.9)], [Vector3(0.4, 1.85, -0.75), Vector3(0.3, 1.68, -2.0)]],
	}
	if what == "loja":
		cam.queue_free()
		game.player.global_position = s.to_global(Vector3(1.2, 0.05, 0.4))
		await steps(20)
		game._on_button("use")
		for q: Array in [["katana", "fio_3"], ["arremesso", "shuriken_8"], ["cavalo", "arco"], ["cavalo", "lanca"], ["cavalo", "flechas_fogo"], ["vender", "peixes"]]:
			if OS.get_cmdline_user_args().size() > 2 and q[0] not in OS.get_cmdline_user_args():
				continue
			if q[0] == "vender":
				Purse.fish = {"carpa": 3, "dourada": 1}
			game.shop.show_tab(q[0])
			game.shop.pick(q[1])
			for i in 12:
				await process_frame
			await shot("loja_" + q[1])
		quit()
		return
	cam.make_current()
	game.hud.visible = false
	var i := -1
	var only := OS.get_cmdline_user_args().slice(2)
	for v: Array in views[what]:
		i += 1
		if not only.is_empty() and str(i) not in only:
			continue
		cam.look_at_from_position(s.to_global(v[0]), s.to_global(v[1]))
		if what == "ferreiro":
			s.smith.rest = 0.0
			s.smith.t = [0.55, 0.66, 0.2][i]
			await steps(3)
		await shot("%s_%d" % [what, i])
	quit()
