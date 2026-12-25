extends SceneTree
## Fotos da luta montada, de lado e de frente. Uso: ... -- <pasta> <corte_dir|corte_esq|estocada|carga|arco|arco_frente|arco_dir|morte|guardada> [cavalo]
var out := ""
var cam: Camera3D
var p: Player
var h: Horse


class Mark extends Node3D:
	func contains(_p: Vector3, _m := 0.0) -> bool:
		return false
	func hit(_d: Vector3, _s: float) -> bool:
		return true


func _initialize() -> void:
	out = OS.get_cmdline_user_args()[0]
	RenderingServer.render_loop_enabled = false
	run(OS.get_cmdline_user_args()[1])


func steps(n: int) -> void:
	for i in n:
		await physics_frame


func shot(n: String, off: Vector3) -> void:
	var c := h.global_position
	cam.look_at_from_position(c + h.global_transform.basis * off, c + Vector3(0, 1.55 if p.state == Player.State.RIDE else 0.9, 0) + h.forward() * 0.2)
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
	we.environment.ambient_light_energy = 0.5
	we.environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	w.add_child(we)
	for a: Vector3 in [Vector3(-45, 50, 0), Vector3(-25, -140, 0)]:
		var l := DirectionalLight3D.new()
		l.rotation_degrees = a
		l.light_energy = 0.9 if a.x < -40 else 0.5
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
	cam.fov = 32
	w.add_child(cam)
	var body := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	cs.shape = WorldBoundaryShape3D.new()
	body.add_child(cs)
	w.add_child(body)
	h = Horse.new()
	h.kind = "guerra" if OS.get_cmdline_user_args().size() < 3 else OS.get_cmdline_user_args()[2]
	w.add_child(h)
	p = Player.new()
	p.position = Vector3(1.3, 0.05, 0.6)
	w.add_child(p)
	p.controls = TouchControls.new()
	w.add_child(p.controls)
	p.controls.visible = false
	p.cam_basis = Basis(Vector3.UP, PI)
	await steps(10)
	p.riding.mount(h)
	while p.state != Player.State.RIDE:
		await steps(1)
	var f := p.riding.fight
	await steps(30)
	if what == "guardada":
		await shot("guardada_e", Vector3(4.6, 1.9, 1.0))
		await shot("guardada_d", Vector3(-4.6, 1.9, 1.0))
		await shot("guardada_t", Vector3(-1.5, 2.6, -4.6))
		for a: String in MountedFight.ARMS:
			f.arm = a
			f._take_out()
			await steps(50)
			await shot("na_mao_%s" % a, Vector3(-3.0, 2.0, 3.8))
			f._put_away(false)
			await steps(40)
		quit()
		return
	if what == "morte":
		p.controls.move = Vector2(0, -1)
		await steps(100)
		h.hurt(999.0, h.global_position + Vector3(2, 0, 0))
		for i in 9:
			await shot("morte_%d" % i, Vector3(4.5, 2.2, 3.0))
			await steps(10)
		var c := h.global_position
		print("chao ", h.is_on_floor(), " y ", c.y, " rise ", h.rig._rise)
		for q: Array in [["baixo_e", Vector3(4.2, 0.35, 0.3)], ["baixo_f", Vector3(0.8, 0.35, 4.4)], ["baixo_c", Vector3(-3.4, 1.6, 0.6)]]:
			cam.look_at_from_position(c + h.global_transform.basis * (q[1] as Vector3), c + Vector3(0, 0.3, 0))
			RenderingServer.render_loop_enabled = true
			await process_frame
			await RenderingServer.frame_post_draw
			root.get_texture().get_image().save_png("%s/morte_%s.png" % [out, q[0]])
			RenderingServer.render_loop_enabled = false
		quit()
		return
	var m := Mark.new()
	w.add_child(m)
	var side := what.ends_with("dir")
	f.arm = "espada" if what.begins_with("corte") else "arco" if what.begins_with("arco") else "lanca"
	f._take_out()
	await steps(45)
	match what:
		"corte_dir":
			m.position = Vector3(-1.6, 0, 1.2)
		"corte_esq":
			m.position = Vector3(1.6, 0, 1.2)
		"arco":
			m.position = Vector3(12, 0, 6)
		"arco_frente":
			m.position = Vector3(1.5, 0, 14)
		"arco_dir":
			m.position = Vector3(-12, 0, 6)
			p.cam_basis = Basis(Vector3.UP, PI * 0.5)
		_:
			m.position = Vector3(-1.2, 0, 4)
	p.targets.append(m)
	p.controls.held["square"] = true
	p.press("square")
	if what == "estocada":
		await steps(3)
		p.controls.held.erase("square")
	var gap: int = {"carga": 9, "estocada": 5}.get(what, 4 if what.begins_with("corte") else 11)
	for i in 8:
		await steps(gap)
		if what.begins_with("arco") and i == 6:
			p.controls.held.erase("square")
			await steps(1)
		var x := 1.0 if what in ["corte_esq", "arco"] else -1.0
		await shot("%s_%d" % [what, i], Vector3(x * 3.3, 2.1, 3.4))
	quit()
