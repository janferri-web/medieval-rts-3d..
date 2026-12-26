extends SceneTree
## Fotos do jau e do tucunare de perto, sem o mapa.
## Uso: godot --fixed-fps 60 -s res://tests/peixes_novos_shots.gd -- <pasta>

func _initialize() -> void:
	run()


func run() -> void:
	var out := OS.get_cmdline_user_args()[0]
	var env := WorldEnvironment.new()
	env.environment = Environment.new()
	env.environment.background_mode = Environment.BG_COLOR
	env.environment.background_color = Color(0.2, 0.34, 0.36)
	env.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.environment.ambient_light_color = Color(0.75, 0.85, 0.9)
	env.environment.ambient_light_energy = 0.55
	env.environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	root.add_child(env)
	var sun := DirectionalLight3D.new()
	sun.basis = Basis.looking_at(Vector3(-0.45, -0.8, -0.5))
	sun.light_energy = 1.25
	root.add_child(sun)
	var cam := Camera3D.new()
	cam.fov = 30.0
	root.add_child(cam)
	cam.make_current()
	for id: String in ["jau", "tucunare"]:
		var f := FishSchool.model(id)
		root.add_child(f)
		f.scale = Vector3.ONE / float(FishSchool.SPECIES[id]["size"])  # os dois com 1 de comprimento
		f.mat.set_shader_parameter("beat", 1.0)
		for e: Array in [["lado", Vector3(2.0, 0.12, 0.0), Vector3.ZERO], ["tres_quartos", Vector3(1.1, 0.45, 1.35), Vector3(0, 0, 0.05)], ["frente", Vector3(0.25, 0.1, 1.7), Vector3(0, 0, 0.2)],
				["cima", Vector3(0.01, 2.0, 0.05), Vector3.ZERO], ["baixo", Vector3(1.0, -0.8, 1.0), Vector3.ZERO], ["cabeca", Vector3(0.75, 0.2, 0.85), Vector3(0, 0, 0.32)]]:
			cam.look_at_from_position(e[1], e[2], Vector3.UP if e[0] != "cima" else Vector3.RIGHT)
			for i in 3:
				await process_frame
			await RenderingServer.frame_post_draw
			root.get_texture().get_image().save_png("%s/%s_%s.png" % [out, id, e[0]])
		f.queue_free()
	quit()
