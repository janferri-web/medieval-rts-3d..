extends SceneTree
## Fotos rapidas do Goro num chao liso, sem o mapa.
## Uso: godot --fixed-fps 60 -s res://tests/duelos/golpes_shots.gd -- pasta golpe:tempo/tempo:distancia,...
var out := ""


func _initialize() -> void:
	run()


func wait(sec: float) -> void:
	for i in int(round(sec * 60)):
		await physics_frame


func snap(name: String) -> void:
	RenderingServer.render_loop_enabled = true
	for i in 3:
		await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("%s/%s.png" % [out, name])
	print("FOTO ", name, " ", Time.get_ticks_msec())
	RenderingServer.render_loop_enabled = false


func run() -> void:
	await process_frame
	RenderingServer.render_loop_enabled = false  # so desenha na hora da foto (precisa de --fixed-fps)
	var a := OS.get_cmdline_user_args()
	out = a[0]
	var w := Node3D.new()
	root.add_child(w)
	var we := WorldEnvironment.new()
	we.environment = Environment.new()
	we.environment.background_mode = Environment.BG_COLOR
	we.environment.background_color = Color(0.2, 0.25, 0.3)
	we.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	we.environment.ambient_light_color = Color(0.6, 0.68, 0.8)
	we.environment.ambient_light_energy = 0.8
	we.environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	w.add_child(we)
	var sun := DirectionalLight3D.new()
	sun.rotation_degrees = Vector3(-42, 35, 0)
	sun.shadow_enabled = true
	w.add_child(sun)
	var floor_ := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	cs.shape = WorldBoundaryShape3D.new()
	floor_.add_child(cs)
	var pl := MeshInstance3D.new()
	pl.mesh = PlaneMesh.new()
	pl.mesh.size = Vector2(60, 60)
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.2, 0.22, 0.17)
	pl.material_override = m
	floor_.add_child(pl)
	w.add_child(floor_)
	var p := Player.new()
	w.add_child(p)
	var cam := Camera3D.new()
	cam.fov = 45
	w.add_child(cam)
	cam.make_current()
	for what in a[1].split(","):
		var n := what.split(":")
		var far := float(n[2])
		var b := Goro.new()
		b.style = "goro"
		b.player = p
		b.position = Vector3(-far / 2, 0.05, 0)
		b.facing = PI / 2
		w.add_child(b)
		p.global_position = Vector3(far / 2, 0.05, 0)
		p.revive_quiet()
		p._set_hp(Player.MAX_HP)
		p.facing = -PI / 2
		b.cooldown = 99.0
		b.rest_left = 99.0
		await wait(0.4)
		cam.look_at_from_position(Vector3(0.3, 1.9, 4.2 + far * 0.35), Vector3(0, 0.95, 0))
		if n[0] == "frente" or n[0] == "costas":
			var s := 1.0 if n[0] == "frente" else -1.0
			cam.look_at_from_position(b.global_position + Vector3(2.9 * s, 1.35, 1.3), b.global_position + Vector3(0, 0.98, 0))
		elif Goro.ARTS.has(n[0]):
			b._start_art(n[0])
		elif n[0] == "passo":
			b._set_state(Enemy.State.DODGE)
			b.ducking = true
			b.samurai.play("M_Defesa", 0.1, 1.2)
		else:
			b._start_attack(n[0])
		var t := 0.0
		for s in n[1].split("/"):
			await wait(float(s) - t)
			t = float(s)
			await snap("%s_%s" % [n[0], s])
		b.queue_free()
		await wait(0.1)
	quit()
