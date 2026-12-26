extends SceneTree
## Icones do inventario, fotografados dos modelos do jogo (precisa de tela):
## godot -s res://tools/ui_icons.gd [-- item ...]   -> assets/ui/icons/<item>.png


func _initialize() -> void:
	run()


func run() -> void:
	await process_frame
	var vp := SubViewport.new()
	vp.size = Vector2i(512, 512)
	vp.transparent_bg = true
	vp.own_world_3d = true
	vp.msaa_3d = Viewport.MSAA_4X
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(vp)
	WeaponView.lights(vp)
	var cam := Camera3D.new()
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.position.z = 5
	vp.add_child(cam)
	cam.current = true
	var only := OS.get_cmdline_user_args()
	for id: String in WeaponView.POSE.keys() + Wardrobe.ITEMS.keys():
		if not only.is_empty() and id not in only and not ("roupas" in only and Wardrobe.ITEMS.has(id)):
			continue
		if Wardrobe.ITEMS.has(id) and not Wardrobe.ready(id):
			continue  # o modelo ainda nao chegou
		var h := WeaponView.fitted(id, 1.0)
		h.basis = WeaponView.pose(id)
		vp.add_child(h)
		cam.size = 1.7 if Materials.ITEMS.has(id) else (1.12 if id.begins_with("shuriken") else (1.06 if Wardrobe.ITEMS.has(id) else 0.92))
		for i in 6:
			await process_frame
		var im := vp.get_texture().get_image()
		im.resize(256, 256, Image.INTERPOLATE_LANCZOS)
		im.save_png("res://assets/ui/icons/%s.png" % id)
		h.queue_free()
		await process_frame
	quit()
