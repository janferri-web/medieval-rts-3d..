extends SceneTree
## Icones das armas para o inventario e a loja (256 x 256, fundo transparente).
## Uso: xvfb-run godot --rendering-driver vulkan --rendering-method mobile --resolution 512x512 -s res://tools/make_icons.gd -- <pasta> [id ...]


func _initialize() -> void:
	var a := OS.get_cmdline_user_args()
	await process_frame
	var v := SubViewport.new()
	v.size = Vector2i(512, 512)
	v.transparent_bg = true
	v.own_world_3d = true
	v.msaa_3d = Viewport.MSAA_4X
	v.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(v)
	WeaponView.lights(v)
	var cam := Camera3D.new()
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.size = 1.02
	cam.position.z = 3.0
	v.add_child(cam)
	for id: String in a.slice(1):
		var n := WeaponView.fitted(id, 1.0)
		var turn := Node3D.new()
		turn.basis = WeaponView.pose(id)
		turn.add_child(n)
		v.add_child(turn)
		for i in 4:
			await process_frame
		await RenderingServer.frame_post_draw
		var img := v.get_texture().get_image()
		var box := img.get_used_rect()
		var side := maxi(box.size.x, box.size.y) + 12
		var sq := Image.create(side, side, false, Image.FORMAT_RGBA8)
		img.convert(Image.FORMAT_RGBA8)
		sq.blit_rect(img, box, Vector2i((side - box.size.x) / 2, (side - box.size.y) / 2))
		sq.resize(256, 256, Image.INTERPOLATE_LANCZOS)
		sq.save_png("%s/%s.png" % [a[0], id])
		turn.queue_free()
	quit()
