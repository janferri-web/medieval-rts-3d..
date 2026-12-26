extends SceneTree
## Fotos do Goro: conversa, golpes e tecnicas. Uso: godot -s res://tests/duelos/duelos_shots.gd -- pasta vista1,vista2...
var g: Game
var out := ""


func _initialize() -> void:
	run()


func snap(name: String) -> void:
	RenderingServer.render_loop_enabled = true
	for i in 2:
		await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("%s/%s.png" % [out, name])
	RenderingServer.render_loop_enabled = false


func wait(sec: float) -> void:
	for i in int(sec * 60):
		await physics_frame


func run() -> void:
	await process_frame
	RenderingServer.render_loop_enabled = false
	Engine.max_fps = 0
	var a := OS.get_cmdline_user_args()
	out = a[0]
	Game.fresh()
	Game.map = "abrigo"
	if a.size() > 2:
		Game.hour = float(a[2])
	g = load("res://scenes/main.tscn").instantiate()
	root.add_child(g)
	await wait(0.7)
	var p := g.player
	Arms.reset()
	Styles.learn("espada")
	Purse.coins = 150
	Purse.goods = {"pele_lobo": 1}
	var v: Villager = g.villagers["goro"]
	p.global_position = v.global_position + Vector3(0.4, 0.1, 1.9)
	p.facing = PI
	g.rig.follow = p.global_position
	g.rig.yaw = 0.35
	p.wield(Arms.KATANA)
	await wait(0.5)
	var mid := Vector3(-8, v.global_position.y, 76)
	var cam := Camera3D.new()
	cam.fov = 48
	g.add_child(cam)
	for w in a[1].split(","):
		if w == "lugar":
			cam.make_current()
			cam.look_at_from_position(mid + Vector3(9, 5.0, 9), mid + Vector3(-1, 0.4, -4))
			await wait(0.3)
			await snap(w)
			g.rig.cam.make_current()
		elif w == "perto":
			cam.make_current()
			var f := Vector3(sin(v.yaw), 0, cos(v.yaw))
			cam.look_at_from_position(v.global_position + f * 2.6 + Vector3(0.9, 1.3, 0), v.global_position + Vector3(0, 1.0, 0))
			p.global_position += Vector3(4, 0, 0)
			await wait(0.4)
			await snap(w)
			cam.look_at_from_position(v.global_position - f * 2.6 + Vector3(0.9, 1.7, 0), v.global_position + Vector3(0, 1.0, 0))
			await wait(0.2)
			await snap(w + "_costas")
			p.global_position -= Vector3(4, 0, 0)
			g.rig.cam.make_current()
		elif w == "fala":
			await wait(0.3)
			g.folk.open(v)
			await create_timer(2.5).timeout
			await snap(w)
			g.folk.close()
		else:
			if not g.training.running():
				g.training.start("aposta:goro", v)
				await wait(1.6)
			var b := g.training.foe as Goro
			var names := w.split(":")
			b.set_drill("fim")
			b.calm_waters()
			p.revive_quiet()
			p._set_hp(Player.MAX_HP)
			var far := float(names[2])
			b.global_position = mid + Vector3(-far / 2, 0.1, 0)
			p.global_position = mid + Vector3(far / 2, 0.1, 0)
			b.facing = PI / 2
			p.facing = -PI / 2
			await wait(0.4)
			b.set_drill("")
			b.cooldown = 99.0
			b.rest_left = 99.0
			cam.make_current()
			cam.look_at_from_position(mid + Vector3(0.6, 2.1, 6.4), mid + Vector3(0, 0.9, 0))
			if Goro.ARTS.has(names[0]):
				b._start_art(names[0])
			else:
				b._start_attack(names[0])
			var t := 0.0
			for s in names[1].split("/"):
				await wait(float(s) - t)
				t = float(s)
				await snap("%s_%s" % [names[0], s])
	quit()
