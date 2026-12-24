extends SceneTree
## Fotos da Aranha Ametista no dojo do Modo Teste.
## (nesta nuvem, se o desenho por software quebrar: GALLIUM_OVERRIDE_CPU_CAPS=avx)
## Uso: godot --fixed-fps 60 -s res://tests/aranha_shots.gd -- <pasta> golpe:quadro,quadro ...
var game: Game
var p: Player
var out := ""
var cam: Camera3D


func _initialize() -> void:
	out = OS.get_cmdline_user_args()[0]
	game = load("res://scenes/dojo.tscn").instantiate()
	root.add_child(game)
	run()


func frames(n: int) -> void:
	for i in n:
		await physics_frame


func shot(name: String) -> void:
	RenderingServer.render_loop_enabled = true
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("%s/%s.png" % [out, name])
	RenderingServer.render_loop_enabled = false


func run() -> void:
	RenderingServer.render_loop_enabled = false
	await frames(10)
	p = game.player
	cam = Camera3D.new()
	cam.fov = 50.0
	game.add_child(cam)
	for l in game.find_children("*", "CanvasLayer", true, false):
		l.visible = false
	for arg: String in OS.get_cmdline_user_args().slice(1):
		var id := arg.get_slice(":", 0)
		var marks := Array(arg.get_slice(":", 1).split(",")).map(func(x): return int(x))
		game.clear_foes()
		await frames(3)
		p.revive()
		var far := id in ["bote", "teia", "veneno", "cristais", "filhotes", "anda"]
		p.global_position = Vector3(0, 0.05, -3.2 if far else -1.6)
		p.facing = 0.0
		var b: Spider = game.spawn_enemy("aranha", Vector3(0, 0.05, 2.6 if far else 0.6))
		b.facing = PI
		b.data = b.data.duplicate()
		b.data["attacks"] = []
		cam.position = Vector3(6.2, 2.6, -1.2 if far else -2.6)
		cam.look_at(Vector3(0, 0.9, -0.2 if far else 0.4))
		cam.make_current()
		await frames(20)
		match id:
			"parada", "frente":
				if id == "frente":
					cam.position = Vector3(0.9, 1.7, -4.4)
					cam.look_at(Vector3(0, 1.1, 0.5))
			"anda":
				b.data["attacks"] = ["patada"]
				b.cooldown = 99.0
			"tonta":
				b.stagger(3.0)
			"morte":
				b._die()
			"presa":
				p.web(b)
			"filhotes", "cristais":
				b.enrage = true
				b.rig.glow_to = 1.9
				b.hp = 400.0
				b._begin(id)
			_:
				b._begin(id)
		if id == "cristais" and marks.size() > 4:  # de perto
			cam.position = Vector3(3.1, 1.5, -2.6)
			cam.look_at(Vector3(0, 0.6, -1.4))
		var n := 0
		for m: int in marks:
			await frames(m - n)
			n = m
			await shot("%s_%03d" % [id, m])
	quit()
