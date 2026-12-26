extends "res://tools/torneio/retratos.gd"
## Fotografa os seis procurados e o heroi, em fundo liso. Quem passa a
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
	quit()
