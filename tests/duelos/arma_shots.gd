extends SceneTree
## Fotos do Leme-Mudo. Uso: godot -s res://tests/duelos/arma_shots.gd -- <pasta>
func _initialize() -> void:
	run(OS.get_cmdline_user_args()[0])


func run(out: String) -> void:
	await process_frame
	var we := WorldEnvironment.new()
	we.environment = Environment.new()
	var sky := Sky.new()
	sky.sky_material = ProceduralSkyMaterial.new()
	we.environment.sky = sky
	we.environment.background_mode = Environment.BG_COLOR
	we.environment.background_color = Color(0.36, 0.38, 0.42)
	we.environment.ambient_light_source = Environment.AMBIENT_SOURCE_SKY
	we.environment.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	we.environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	root.add_child(we)
	var l := DirectionalLight3D.new()
	l.rotation_degrees = Vector3(-35, 25, 0)
	root.add_child(l)
	var cam := Camera3D.new()
	cam.fov = 30
	root.add_child(cam)
	var a := Armory.model("leme_mudo")
	a.rotation.z = -PI / 2
	root.add_child(a)
	for v: Array in [["leme", Vector3(0.42, 0.1, 2.4), Vector3(0.42, 0.05, 0)], ["leme_ponta", Vector3(1.0, 0.45, 1.1), Vector3(0.95, 0.06, 0)], ["leme_cabo", Vector3(0.0, 0.3, 1.1), Vector3(0.0, 0.0, 0)]]:
		cam.look_at_from_position(v[1], v[2])
		for i in 3:
			await process_frame
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png("%s/%s.png" % [out, v[0]])
	quit()
