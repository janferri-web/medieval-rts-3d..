extends SceneTree
## Fotos de perto das armas de cavalo. Uso: ... -- <pasta>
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
	l.rotation_degrees = Vector3(-40, 30, 0)
	root.add_child(l)
	var cam := Camera3D.new()
	cam.fov = 30
	root.add_child(cam)
	var things := {}
	things["yari"] = [MountedArms.lance(), Vector3(0.3, 0.45, 5.6), Vector3(0, 0.42, 0)]
	things["yari_ponta"] = [MountedArms.lance(), Vector3(0.25, 1.55, 1.25), Vector3(0, 1.42, 0)]
	things["yumi"] = [MountedArms.Bow.new(), Vector3(3.6, 0.3, 0.2), Vector3(0, 0.27, -0.1)]
	things["yumi_puxado"] = [MountedArms.Bow.new(), Vector3(3.6, 0.3, 0.2), Vector3(0, 0.27, -0.2)]
	things["yumi_mao"] = [MountedArms.Bow.new(), Vector3(0.75, 0.25, 0.7), Vector3(0, 0.02, -0.05)]
	things["aljava"] = [MountedArms.quiver(), Vector3(0.5, 0.45, 2.1), Vector3(0, 0.08, 0)]
	for k: String in things:
		var n: Node3D = things[k][0]
		root.add_child(n)
		if n is MountedArms.Bow and k != "yumi":
			n.arrow.visible = true
			n.set_pull(1.0 if k == "yumi_puxado" else 0.0)
		cam.look_at_from_position(things[k][1], things[k][2])
		await process_frame
		await process_frame
		await RenderingServer.frame_post_draw
		root.get_texture().get_image().save_png("%s/%s.png" % [out, k])
		n.free()
	quit()
