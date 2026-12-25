extends SceneTree
## Fotos dos cavalos. Uso: ... -s res://tests/cavalo_shots.gd -- <pasta> tipos|<andadura m/s>
var out := ""
var cam: Camera3D


func _initialize() -> void:
	out = OS.get_cmdline_user_args()[0]
	run(OS.get_cmdline_user_args()[1])


func shot(n: String) -> void:
	RenderingServer.render_loop_enabled = true
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("%s/%s.png" % [out, n])
	RenderingServer.render_loop_enabled = false


func run(what: String) -> void:
	await process_frame
	var w := Node3D.new()
	root.add_child(w)
	var we := WorldEnvironment.new()
	we.environment = Environment.new()
	we.environment.background_mode = Environment.BG_COLOR
	we.environment.background_color = Color(0.42, 0.45, 0.5)
	we.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	we.environment.ambient_light_color = Color.WHITE
	we.environment.ambient_light_energy = 0.4
	we.environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	w.add_child(we)
	for a: Vector3 in [Vector3(-45, 50, 0), Vector3(-25, -140, 0)]:
		var l := DirectionalLight3D.new()
		l.rotation_degrees = a
		l.light_energy = 0.8 if a.x < -40 else 0.4
		l.shadow_enabled = a.x < -40
		w.add_child(l)
	var fl := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(400, 400)
	fl.mesh = pm
	var fm := StandardMaterial3D.new()
	fm.albedo_color = Color(0.3, 0.32, 0.3)
	fl.material_override = fm
	w.add_child(fl)
	cam = Camera3D.new()
	cam.fov = 35
	w.add_child(cam)
	RenderingServer.render_loop_enabled = false
	if what == "tipos":
		for k: String in HorseKinds.KINDS:
			var r := HorseRig.new()
			r.kind = k
			w.add_child(r)
			r._t = 1.0
			r.advance(0.0)
			cam.look_at_from_position(Vector3(3.9, 1.6, 2.9), Vector3(0, 1.08, 0.15))
			await shot("tipo_" + k)
			r.free()
		quit()
		return
	var r := HorseRig.new()
	r.kind = "guerra" if OS.get_cmdline_user_args().size() < 3 else OS.get_cmdline_user_args()[2]
	w.add_child(r)
	r.speed = float(what)
	var dt := 1.0 / 60.0
	for i in 240:
		r.global_position.z += r.speed * dt
		r.advance(dt)
	var T: float = r._gait(r.speed)["T"]
	for f in 6:
		while absf(wrapf(r.clock - f / 6.0, -0.5, 0.5)) > dt / T * 0.51:
			r.global_position.z += r.speed * dt
			r.advance(dt)
		cam.look_at_from_position(r.global_position + Vector3(5.6, 1.2, 0.1), r.global_position + Vector3(0, 0.95, 0.1))
		await shot("v%s_%d" % [what, f])
	quit()
