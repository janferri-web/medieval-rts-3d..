extends SceneTree
## Icone do aplicativo com o protagonista: icon.png e os tres de android/.
## Uso: xvfb-run godot --rendering-method mobile -s res://tools/icone.gd [-- <pasta>]


func _initialize() -> void:
	run()


func run() -> void:
	await process_frame
	var a := OS.get_cmdline_user_args()
	var to: String = a[0] + "/" if a.size() else "res://"
	var man := await portrait()
	var back := glow(1024)
	# quadrado: o busto enche a figura
	var full := back.duplicate()
	full.blend_rect(man, Rect2i(0, 0, 1024, 1024), Vector2i.ZERO)
	save(full, 512, to + "icon.png")
	save(full, 192, to + ("android/" if a.is_empty() else "") + "icon_192.png")
	# adaptavel: o telefone corta as beiradas, entao o rosto fica no meio
	var small := man.duplicate()
	small.resize(760, 760, Image.INTERPOLATE_LANCZOS)
	var front := Image.create(1024, 1024, false, Image.FORMAT_RGBA8)
	front.blit_rect(small, Rect2i(0, 0, 760, 760), Vector2i(170, 196))
	save(front, 432, to + ("android/" if a.is_empty() else "") + "icon_foreground_432.png")
	save(back, 432, to + ("android/" if a.is_empty() else "") + "icon_background_432.png")
	quit()


func save(im: Image, side: int, path: String) -> void:
	var out: Image = im.duplicate()
	out.resize(side, side, Image.INTERPOLATE_LANCZOS)
	out.save_png(path)


## Fundo vermelho-escuro de sempre, com a luz atras da cabeca.
func glow(side: int) -> Image:
	var im := Image.create(side, side, false, Image.FORMAT_RGBA8)
	for y in side:
		for x in side:
			var d := Vector2(x, y).distance_to(Vector2(0.52, 0.36) * side) / side
			im.set_pixel(x, y, Color(0.62, 0.07, 0.05).lerp(Color(0.055, 0.008, 0.015), smoothstep(0.0, 0.78, d)))
	return im


func portrait() -> Image:
	var vp := SubViewport.new()
	vp.size = Vector2i(2048, 2048)
	vp.transparent_bg = true
	vp.own_world_3d = true
	vp.msaa_3d = Viewport.MSAA_4X
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(vp)
	var we := WorldEnvironment.new()
	we.environment = Environment.new()
	we.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	we.environment.ambient_light_color = Color(0.5, 0.42, 0.45)
	we.environment.ambient_light_energy = 0.55
	we.environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	vp.add_child(we)
	for l: Array in [[Vector3(-24, 42, 0), Color(1.0, 0.9, 0.78), 1.8], [Vector3(-12, 205, 0), Color(1.0, 0.24, 0.14), 2.6], [Vector3(-15, 145, 0), Color(1.0, 0.45, 0.25), 1.4]]:
		var sun := DirectionalLight3D.new()
		sun.rotation_degrees = l[0]
		sun.light_color = l[1]
		sun.light_energy = l[2]
		vp.add_child(sun)
	var s := Samurai.new()
	vp.add_child(s)
	s.play("Idle", 0.0)
	s.anim.seek(0.5, true)
	s.anim.pause()
	s.sheath.visible = false
	# a katana de pe ao lado do rosto, com o fio para fora
	var blade: Node3D = load(Samurai.KATANA).instantiate()
	vp.add_child(blade)
	s.katana.visible = false
	var up := Vector3(-0.2, 1.0, 0.0).normalized()
	var x := -up  # a ponta da katana e -X
	var z := Vector3(0, 0, 1)
	blade.transform = Transform3D(Basis(x, z.cross(x), z).scaled(Vector3.ONE * 0.92), Vector3(0.2, 1.38, 0.2))
	s.rotation.y = 0.42
	var cam := Camera3D.new()
	vp.add_child(cam)
	cam.fov = 10.6
	cam.look_at_from_position(Vector3(0.0, 1.62, 2.75), Vector3(0.03, 1.59, 0))
	cam.current = true
	for i in 8:
		await process_frame
	await RenderingServer.frame_post_draw
	var im := vp.get_texture().get_image()
	im.convert(Image.FORMAT_RGBA8)
	im.resize(1024, 1024, Image.INTERPOLATE_LANCZOS)
	return im
