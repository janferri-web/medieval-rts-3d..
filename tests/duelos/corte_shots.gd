extends SceneTree
## Quadros de uma animacao ou golpe com o Goro, para conferir pose, pegada e fio.
## Uso (janela 300x340): godot --fixed-fps 60 -s res://tests/duelos/corte_shots.gd -- pasta Anim:inicio:fim:n,...
## Golpe de verdade: golpe=remada:0:3:12 (tempo de relogio, com o ritmo que ele tem na luta)


func _initialize() -> void:
	run()


func run() -> void:
	await process_frame
	RenderingServer.render_loop_enabled = false  # so desenha na foto; precisa de --fixed-fps
	var a := OS.get_cmdline_user_args()
	var w := Node3D.new()
	root.add_child(w)
	var we := WorldEnvironment.new()
	we.environment = Environment.new()
	we.environment.background_mode = Environment.BG_COLOR
	we.environment.background_color = Color(0.42, 0.47, 0.52)
	we.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	we.environment.ambient_light_color = Color(0.8, 0.85, 0.95)
	w.add_child(we)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-42, 35, 0)
	w.add_child(sun)
	var ground := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	cs.shape = WorldBoundaryShape3D.new()
	ground.add_child(cs)
	w.add_child(ground)
	var p := Player.new()
	p.position = Vector3(40, 0, 0)
	w.add_child(p)
	var cam := Camera3D.new()
	cam.fov = 40
	w.add_child(cam)
	cam.make_current()
	for what in a[1].split(","):
		var n := what.split(":")
		var live := n[0].begins_with("golpe=")
		var b := Goro.new()
		b.style = "goro"
		b.player = p
		b.facing = PI / 2
		w.add_child(b)
		b.set_drill("still")
		for i in 15:
			await physics_frame
		p.global_position = Vector3(2.2 if live else 40.0, 0.05, 0)
		var id := n[0].trim_prefix("golpe=")
		if live:
			p.visible = false
			b._start_attack(id)
		else:
			b.set_physics_process(false)
			b.samurai.play(id, 0.0, 0.0)
		var t := 0.0
		for k in int(n[3]):
			var at := lerpf(float(n[1]), float(n[2]), k / maxf(int(n[3]) - 1.0, 1.0))
			if live:
				while t < at - 0.001:
					await physics_frame
					t += 1.0 / 60.0
			else:
				b.samurai.anim.seek(at, true)
				await physics_frame
			var c := b.global_position + Vector3(0.4, 1.05, 0)
			cam.look_at_from_position(c + Vector3(2.2, 0.9, 5.0), c)
			RenderingServer.render_loop_enabled = true
			for i in 2:
				await RenderingServer.frame_post_draw
			root.get_texture().get_image().save_png("%s/%s_%02d_%.2f_%.2f.png" % [a[0], id, k, at, b.samurai.anim.current_animation_position])
			RenderingServer.render_loop_enabled = false
		b.queue_free()
		await physics_frame
	quit()
