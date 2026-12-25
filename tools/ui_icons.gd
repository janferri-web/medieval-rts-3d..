extends SceneTree
## Icones do inventario, fotografados dos modelos do jogo (precisa de tela):
## godot -s res://tools/ui_icons.gd [-- item ...]   -> assets/ui/icons/<item>.png
## Os achados (Goods) usam o estudio de luz quente e enchem o quadro.


func _initialize() -> void:
	run()


func run() -> void:
	await process_frame
	RenderingServer.render_loop_enabled = false
	var only := OS.get_cmdline_user_args()
	for goods in 2:
		var ids: Array = Goods.ITEMS.keys() + [Goods.COINS] if goods else WeaponView.POSE.keys()
		if not only.is_empty():
			ids = ids.filter(func(id: String) -> bool: return id in only)
		if ids.is_empty():
			continue
		var vp := SubViewport.new()
		vp.size = Vector2i(1024, 1024) if goods else Vector2i(512, 512)
		vp.transparent_bg = true
		vp.own_world_3d = true
		vp.msaa_3d = Viewport.MSAA_4X
		vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
		root.add_child(vp)
		if goods:
			WeaponView.studio(vp)
		else:
			WeaponView.lights(vp)
		var cam := Camera3D.new()
		cam.projection = Camera3D.PROJECTION_ORTHOGONAL
		cam.position.z = 5
		vp.add_child(cam)
		cam.current = true
		for id: String in ids:
			var h := WeaponView.fitted(id, 1.0)
			h.basis = WeaponView.pose(id)
			vp.add_child(h)
			cam.size = 1.7 if Materials.ITEMS.has(id) else 1.6 if goods else (1.12 if id.begins_with("shuriken") else 0.92)
			await process_frame
			RenderingServer.render_loop_enabled = true
			for i in 5:
				await process_frame
			var im := vp.get_texture().get_image()
			RenderingServer.render_loop_enabled = false
			if goods:
				im = _framed(im)
			im.resize(256, 256, Image.INTERPOLATE_LANCZOS)
			im.save_png("res://assets/ui/icons/%s.png" % id)
			h.queue_free()
			await process_frame
		vp.queue_free()
	quit()


## Corta rente ao objeto, com folga igual para todos, e poe uma sombra macia embaixo.
func _framed(im: Image) -> Image:
	im.convert(Image.FORMAT_RGBA8)
	var r := im.get_used_rect()
	var side := int(maxi(r.size.x, r.size.y) * 1.16)
	var out := Image.create(side, side, false, Image.FORMAT_RGBA8)
	var at := (Vector2i(side, side) - r.size) / 2
	var small := Image.create(side, side, false, Image.FORMAT_RGBA8)
	small.blit_rect(im, r, at + Vector2i(side / 60, side / 34))
	small.resize(64, 64, Image.INTERPOLATE_LANCZOS)
	for y in 64:
		for x in 64:
			small.set_pixel(x, y, Color(0.01, 0.01, 0.03, small.get_pixel(x, y).a * 0.55))
	small.resize(24, 24, Image.INTERPOLATE_BILINEAR)
	small.resize(side, side, Image.INTERPOLATE_CUBIC)
	out.copy_from(small)
	out.blend_rect(im, r, at)
	return out
