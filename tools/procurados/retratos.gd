extends "res://tools/torneio/retratos.gd"
## Fotografa os seis procurados, o heroi e as armas, em fundo liso. Quem passa a
## foto para tinta e aquarela e o retratos.py. Para trocar um retrato por outro
## desenho, basta por outro arquivo em assets/ui/procurados/ com o mesmo nome.
## Uso (precisa de tela): godot -s res://tools/procurados/retratos.gd -- pasta

const POSE := {"LP01": [0.5, 0.06], "LP02": [-0.42, 0.04], "LP03": [0.12, 0.0], "LP04": [-0.55, 0.05], "LP05": [0.5, 0.02], "LP06": [0.0, 0.0], "heroi": [0.45, 0.02]}


func run() -> void:
	await process_frame
	var dir: String = OS.get_cmdline_user_args()[0]
	var vp := _view(Vector2i(960, 1200), Color(0.0, 1.0, 0.0))
	var cam := Camera3D.new()
	cam.fov = 24.0
	vp.add_child(cam)
	cam.current = true
	for id: String in POSE:
		var b := Samurai.new()
		b.with_sheath = false
		b.weapon_path = ""
		if id != "heroi":
			var c: Dictionary = Wanted.CASES[id]
			b.model_path = "res://assets/characters/enemies/%s/%s.glb" % [c["body"], c["body"]]
			b.anims_path = "res://assets/animations/enemy_%s.res" % c["base"]
		vp.add_child(b)
		if id == "LP05":
			b.model.scale.x = -1.0
		b.play("Idle", 0.0)
		b.anim.seek(0.3, true)
		b.anim.speed_scale = 0.0
		await process_frame
		var head := b.skeleton.to_global(b.skeleton.get_bone_global_pose(b.skeleton.find_bone("Head")).origin) + Vector3.UP * 0.03
		cam.look_at_from_position(head + Vector3(sin(POSE[id][0]) * 1.75, POSE[id][1], cos(POSE[id][0]) * 1.75), head + Vector3(0, -0.05, 0))
		for f in 4:
			await process_frame
		vp.get_texture().get_image().save_png("%s/%s.png" % [dir, id])
		vp.remove_child(b)
		b.queue_free()
	vp.size = Vector2i(1200, 420)
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	for id: String in Wanted.ORDER:
		var hold := Node3D.new()
		vp.add_child(hold)
		var long := {"LP01": 0.42, "LP02": 1.12, "LP03": 0.72, "LP04": 1.0, "LP05": 1.05, "LP06": 0.62}[id] as float
		var m: Node3D = Armory.bow("arco_coruja") if id == "LP04" else Armory.model(Wanted.CASES[id]["arm"])
		hold.add_child(m)
		m.rotation.z = -PI / 2
		if id == "LP04":
			m.basis = Basis(Vector3.BACK, -PI / 2) * Basis(Vector3.UP, PI / 2)
		if id in ["LP01", "LP05", "LP06"]:
			m.rotation.x = PI  # o lado da lamina para baixo
		if id == "LP06":
			var o := Armory.model("lamina_copista")
			hold.add_child(o)
			o.transform = Transform3D(Basis(Vector3.BACK, PI / 2 + 0.25), Vector3(0.16, -0.05, 0.05))
			m.rotation.z += 0.25
			m.position.x = -0.16
		if id == "LP03":
			var s := Armory.buckler()
			hold.add_child(s)
			s.transform = Transform3D(Basis(Vector3.UP, -0.5) * Basis(Vector3.RIGHT, PI / 2 - 0.25), Vector3(0.66, 0, 0)).scaled_local(Vector3.ONE * 0.8)
			long = 1.0
		await process_frame
		var box := AABB()
		var first := true
		for v: MeshInstance3D in hold.find_children("*", "MeshInstance3D", true, false):
			if not v.is_visible_in_tree():
				continue
			var a := v.global_transform * v.get_aabb()
			box = a if first else box.merge(a)
			first = false
		var mid := box.get_center()
		cam.size = maxf(box.size.x * 1.12 / 1200.0 * 420.0, box.size.y * 1.15)
		cam.look_at_from_position(mid + Vector3(0, 0, 4), mid)
		for f in 4:
			await process_frame
		vp.get_texture().get_image().save_png("%s/arma_%s.png" % [dir, id])
		vp.remove_child(hold)
		hold.queue_free()
	quit()
