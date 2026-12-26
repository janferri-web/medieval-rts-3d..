extends SceneTree
## Tira de fotos de animacoes do samurai sem arma. Uso: ... -- <pasta> Anim[:ini:fim] ...
func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	await process_frame
	var we := WorldEnvironment.new()
	we.environment = Environment.new()
	we.environment.background_mode = Environment.BG_COLOR
	we.environment.background_color = Color(0.45, 0.47, 0.5)
	we.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	we.environment.ambient_light_color = Color.WHITE
	we.environment.ambient_light_energy = 0.7
	root.add_child(we)
	var l := DirectionalLight3D.new()
	l.rotation_degrees = Vector3(-40, 60, 0)
	root.add_child(l)
	var fl := MeshInstance3D.new()
	fl.mesh = PlaneMesh.new()
	(fl.mesh as PlaneMesh).size = Vector2(20, 20)
	root.add_child(fl)
	var s := Samurai.new()
	root.add_child(s)
	var arm := OS.get_environment("ARMA")
	s.own_katana(false)
	s.set_arm(arm)
	s.set_sword_in_hand(OS.get_environment("GUARDADA") == "")
	if OS.get_environment("ARCO") != "":  # arco na mao, sem ajuste dos bracos
		var fb := FootBow.wear(s)
		fb.carry(Arms.BOW)
		fb.active = false
	var cam := Camera3D.new()
	cam.fov = 34
	root.add_child(cam)
	cam.look_at_from_position(Vector3(3.4, 1.4, 2.4), Vector3(0, 0.95, 0.2))
	for a: String in args.slice(1):
		var p := a.split(":")
		var an := s.anim.get_animation(p[0])
		var t0 := float(p[1]) if p.size() > 2 else 0.0
		var t1 := float(p[2]) if p.size() > 2 else an.length
		var strip := Image.create(220 * 8, 260, false, Image.FORMAT_RGB8)
		for i in 8:
			s.play(p[0], 0.0)
			s.anim.seek(lerpf(t0, t1 - 0.01, i / 7.0), true)
			s.anim.speed_scale = 0.0
			await process_frame
			await RenderingServer.frame_post_draw
			var img := root.get_texture().get_image()
			img.convert(Image.FORMAT_RGB8)
			var h := img.get_height()
			img = img.get_region(Rect2i((img.get_width() - h * 220 / 260) / 2, 0, h * 220 / 260, h))
			img.resize(220, 260)
			strip.blit_rect(img, Rect2i(0, 0, 220, 260), Vector2i(220 * i, 0))
		strip.save_png("%s/%s.png" % [args[0], p[0]])
		s.anim.speed_scale = 1.0
	quit()
