extends SceneTree
## Fotos: cada arma na mao e guardada, estilos e arco a pe. Uso: ... -- <pasta> [armas|estilos|arco|vitrine]
var out := ""


func _initialize() -> void:
	var a := OS.get_cmdline_user_args()
	out = a[0]
	var game: Game = load("res://tests/arena/arena.gd").new()
	game.mode = "arena"
	root.add_child(game)
	await create_timer(1.0).timeout
	game.hud.visible = false
	var p := game.player
	var cam := Camera3D.new()
	cam.fov = 36
	root.add_child(cam)
	var l := OmniLight3D.new()
	l.omni_range = 9.0
	l.light_energy = 2.5
	l.position = Vector3(2, 3, 3)
	root.add_child(l)
	cam.make_current()
	var what: String = a[1]
	if what == "armas":
		for id: String in Arms.ITEMS:
			if not Arms.is_blade(id):
				continue
			Arms.give(id)
			p.wield(id)
			for v: Array in [["a", true, Vector3(1.6, 1.4, 2.9)], ["b", false, Vector3(-2.4, 1.5, -2.2)]]:
				p.samurai.set_sword_in_hand(v[1])
				p.loco_anim = ""
				await create_timer(0.35).timeout
				p.samurai.set_sword_in_hand(v[1])
				await shot(cam, p.global_position + (v[2] as Vector3), p.global_position + Vector3(0, 0.95, 0), id + "_" + v[0])
	elif what == "arco":
		p.wield(Arms.BOW)
		var e := game.spawn_enemy(Enemy.STYLES.keys()[0], Vector3(0, 0, 6))
		e.data = e.data.duplicate()
		e.data["attacks"] = []
		p.cam_basis = Basis(Vector3.UP, PI)
		await create_timer(0.5).timeout
		await shot(cam, Vector3(2.0, 1.5, 3.0), Vector3(0, 0.95, 0), "1_parado")
		p.controls.held["square"] = true
		p.press("square")
		var i := 2
		for t: float in [0.08, 0.05, 0.05, 0.05, 0.05, 0.05, 0.6]:
			await create_timer(t).timeout
			await shot(cam, p.global_position + Vector3(3.0, 1.5, 0.6), p.global_position + Vector3(0, 1.1, 0), "%d_puxa" % i)
			i += 1
		await shot(cam, p.global_position + Vector3(0.9, 1.7, 3.0), p.global_position + Vector3(0, 1.1, 0), "6_frente")
		await shot(cam, p.global_position + Vector3(-1.6, 1.9, -2.6), p.global_position + Vector3(0, 1.1, 0.5), "7_tras")
		p.controls.move = Vector2(1, 0)
		await create_timer(0.5).timeout
		await shot(cam, p.global_position + Vector3(3.0, 1.5, 0.6), p.global_position + Vector3(0, 1.0, 0), "7b_anda")
		await create_timer(0.3).timeout
		await shot(cam, p.global_position + Vector3(1.0, 1.6, 3.2), p.global_position + Vector3(0, 1.0, 0), "7c_anda")
		p.controls.move = Vector2.ZERO
		await create_timer(0.3).timeout
		p.controls.held.clear()
		await create_timer(0.08).timeout
		await shot(cam, p.global_position + Vector3(3.0, 1.5, 0.6), p.global_position + Vector3(0, 1.1, 0), "8_solta")
		await create_timer(0.8).timeout
		p.controls.move = Vector2(0, -1)
		await create_timer(0.1).timeout
		p.press("circle")
		await create_timer(0.3).timeout
		await shot(cam, p.global_position + Vector3(3.0, 1.5, 0.6), p.global_position + Vector3(0, 0.8, 0), "8b_mergulho")
		p.controls.move = Vector2.ZERO
		await create_timer(1.0).timeout
		p.foot_bow.in_hand(false)
		await shot(cam, p.global_position + Vector3(-1.6, 1.6, -2.6), p.global_position + Vector3(0, 1.0, 0), "9_costas")
	quit()


func shot(cam: Camera3D, from: Vector3, to: Vector3, id: String) -> void:
	cam.look_at_from_position(from, to)
	paused = true
	await process_frame
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("%s/%s.png" % [out, id])
	paused = false
