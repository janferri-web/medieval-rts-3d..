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
	if what in ["montar", "descer", "cavalgar"]:
		await mounted(w, what)
		quit()
		return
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
		await shot("v_%s_%s_%d" % [r.kind, what, f])
	quit()


func steps(n: int) -> void:
	for i in n:
		await physics_frame


## Subida, descida e cada andadura com o samurai na sela.
func mounted(w: Node3D, what: String) -> void:
	var body := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	cs.shape = WorldBoundaryShape3D.new()
	body.add_child(cs)
	w.add_child(body)
	var kind := "guerra" if OS.get_cmdline_user_args().size() < 3 else OS.get_cmdline_user_args()[2]
	var h := Horse.new()
	h.kind = kind
	w.add_child(h)
	var p := Player.new()
	p.position = Vector3(1.3, 0.05, 0.6)
	p.facing = PI
	w.add_child(p)
	await steps(20)
	p.riding.mount(h)
	if what == "montar":
		while p.riding.t < 0.0:
			await steps(1)
		for i in 12:
			var goal: float = Riding.UP_TIME * i / 11.0 - 0.02
			while p.riding.t < goal and p.state == Player.State.MOUNT:
				await steps(1)
			cam.look_at_from_position(h.global_position + Vector3(4.6, 1.9, 3.4), h.global_position + Vector3(0, 1.35, 0))
			await shot("m_%s_%02d" % [kind, i])
			cam.look_at_from_position(h.global_position + Vector3(0.6, 2.2, -5.4), h.global_position + Vector3(0, 1.35, 0))
			await shot("n_%s_%02d" % [kind, i])
		return
	while p.state != Player.State.RIDE:
		await steps(1)
	await steps(30)
	if what == "descer":
		p.riding.dismount()
		while p.state == Player.State.RIDE:
			await steps(1)
		for i in 12:
			while p.state == Player.State.DISMOUNT and p.riding.t < Riding.DOWN_TIME * i / 11.0:
				await steps(1)
			cam.look_at_from_position(h.global_position + Vector3(4.6, 1.9, 3.4), h.global_position + Vector3(0, 1.35, 0))
			await shot("d_%s_%02d" % [kind, i])
		return
	for g: Array in [["parado", 0.0, false, 40], ["passo", 0.55, false, 150], ["trote", 0.8, false, 150], ["galope", 1.0, true, 260]]:
		if g[1] > 0.0:
			Input.action_press("move_down", g[1])
		if g[2]:
			Input.action_press("cross")
		await steps(g[3])
		for i in 3:
			await steps(7)
			var c := h.global_position
			cam.look_at_from_position(c + Vector3(5.2, 1.7, 1.6), c + Vector3(0, 1.35, 0.1))
			await shot("r_%s_%s_%d" % [kind, g[0], i])
			if i == 0:
				cam.look_at_from_position(c + Vector3(0.6, 2.4, 6.0), c + Vector3(0, 1.45, 0.4))
				await shot("r_%s_%s_tras" % [kind, g[0]])
		print(g[0], " v=%.2f" % h.speed)
