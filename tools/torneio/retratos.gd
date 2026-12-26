extends SceneTree
## Retratos do elenco num atlas so (4 colunas, na ordem de Look.FACES) e, com uma
## pasta como argumento, a folha de comparacao de frente e de tres quartos.
## Uso (precisa de tela): godot -s res://tools/torneio/retratos.gd [-- pasta]

const CELL := 256


func _initialize() -> void:
	run()


func _view(size: Vector2i, paper: Color) -> SubViewport:
	var vp := SubViewport.new()
	vp.size = size
	vp.own_world_3d = true
	vp.msaa_3d = Viewport.MSAA_4X
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(vp)
	var env := WorldEnvironment.new()
	env.environment = Environment.new()
	env.environment.background_mode = Environment.BG_COLOR
	env.environment.background_color = paper
	env.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.environment.ambient_light_color = Color(0.72, 0.78, 0.92)
	env.environment.ambient_light_energy = 0.55
	vp.add_child(env)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-32, -38, 0)
	sun.light_energy = 1.35
	sun.light_color = Color(1.0, 0.93, 0.84)
	vp.add_child(sun)
	return vp


func _person(id: String) -> Samurai:
	var b := Samurai.new()
	b.with_sheath = false
	b.weapon_path = ""
	if id != Rivals.HERO:
		var body := Look.body_of(id)
		b.model_path = "res://assets/characters/enemies/%s/%s.glb" % [body, body]
		b.anims_path = "res://assets/animations/enemy_%s.res" % Look.moves_of(id)
	return b


func run() -> void:
	await process_frame
	var vp := _view(Vector2i(CELL * 2, CELL * 2), Color(0.1, 0.115, 0.15))
	var cam := Camera3D.new()
	cam.fov = 22.0
	vp.add_child(cam)
	cam.current = true
	var out := Image.create(CELL * 4, CELL * 3, false, Image.FORMAT_RGB8)
	for i in Look.FACES.size():
		var b := _person(Look.FACES[i])
		vp.add_child(b)
		b.play("Idle", 0.0)
		b.anim.seek(0.3, true)
		b.anim.speed_scale = 0.0
		await process_frame
		var head := b.skeleton.to_global(b.skeleton.get_bone_global_pose(b.skeleton.find_bone("Head")).origin) + Vector3.UP * 0.075
		cam.look_at_from_position(head + Vector3(0.42, 0.03, 1.12), head + Vector3(0, -0.02, 0))
		for f in 4:
			await process_frame
		var im := vp.get_texture().get_image()
		im.convert(Image.FORMAT_RGB8)
		im.resize(CELL, CELL, Image.INTERPOLATE_LANCZOS)
		out.blit_rect(im, Rect2i(0, 0, CELL, CELL), Vector2i(i % 4, i / 4) * CELL)
		vp.remove_child(b)
		b.queue_free()
	out.save_png(Look.PORTRAITS)
	vp.queue_free()
	var a := OS.get_cmdline_user_args()
	if not a.is_empty():
		var big := _view(Vector2i(1800, 1300), Color(0.33, 0.35, 0.38))
		var c := Camera3D.new()
		c.projection = Camera3D.PROJECTION_ORTHOGONAL
		c.size = 4.3
		c.position = Vector3(0, -0.15, 8)
		big.add_child(c)
		c.current = true
		for row in 2:
			for i in 8:
				var b := _person(Rivals.ORDER[i])
				big.add_child(b)
				b.position = Vector3(i * 0.74 - 2.59, -row * 2.1, 0)
				b.rotation.y = 0.0 if row == 0 else -0.8
				b.play("Idle", 0.0)
				b.anim.seek(0.3, true)
				b.anim.speed_scale = 0.0
		for f in 5:
			await process_frame
		big.get_texture().get_image().save_png(a[0] + "/elenco.png")
	quit()
