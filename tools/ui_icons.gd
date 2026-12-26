extends SceneTree
## Icones do inventario, fotografados dos modelos do jogo (precisa de tela):
## godot -s res://tools/ui_icons.gd [-- item ...]   -> assets/ui/icons/<item>.png


func _initialize() -> void:
	run()


func run() -> void:
	await process_frame
	var vp := SubViewport.new()
	vp.size = Vector2i(640, 640)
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
	var lamps := vp.find_children("*", "Light3D", true, false)
	var cold := lamps.map(func(l: Light3D): return l.light_color)
	var only := OS.get_cmdline_user_args()
	for id: String in WeaponView.POSE.keys() + Wardrobe.ITEMS.keys():
		if not only.is_empty() and id not in only and not ("roupas" in only and Wardrobe.ITEMS.has(id)):
			continue
		if Wardrobe.ITEMS.has(id) and not Wardrobe.ready(id):
			continue  # o modelo ainda nao chegou: no catalogo fica a figura da prancha
		for i in lamps.size():  # as roupas ficam sobre pergaminho: luz quente
			(lamps[i] as Light3D).light_color = (cold[i] as Color).lerp(Color(1.0, 0.86, 0.68), 0.85 if Wardrobe.ITEMS.has(id) else 0.0)
		var h := WeaponView.fitted(id, 1.0)
		h.basis = WeaponView.pose(id)
		vp.add_child(h)
		cam.size = 1.7 if Materials.ITEMS.has(id) else (1.12 if id.begins_with("shuriken") else (1.06 if Wardrobe.ITEMS.has(id) else 0.92))
		for i in 6:
			await process_frame
		var im := vp.get_texture().get_image()
		if Wardrobe.ITEMS.has(id) and Wardrobe.ITEMS[id]["slot"] == "traje":  # figura em pe, para o catalogo
			var r := im.get_used_rect()
			var tall := im.get_region(r)
			tall.save_webp("res://assets/ui/catalogo/%s.webp" % id, true, 0.88)
			h.queue_free()
			await process_frame
			continue
		im.resize(256, 256, Image.INTERPOLATE_LANCZOS)
		im.save_png("res://assets/ui/icons/%s.png" % id)
		h.queue_free()
		await process_frame
	# caca: pecas do mercado e o retrato de cada bicho, para o caderno
	for id: String in Goods.ITEMS:
		if not Goods.ITEMS[id].has("hunt") or (not only.is_empty() and id not in only and "caca" not in only):
			continue
		var h := WeaponView.fitted(id, 1.0)
		h.basis = WeaponView.pose(id)
		vp.add_child(h)
		cam.size = 1.12
		for i in 6:
			await process_frame
		var im := vp.get_texture().get_image()
		im.resize(256, 256, Image.INTERPOLATE_LANCZOS)
		im.save_png("res://assets/ui/icons/loja_%s.png" % id)
		h.queue_free()
		await process_frame
	vp.size = Vector2i(720, 528)
	for id: String in FaunaData.SPECIES.keys() + ["corco_branco"]:
		if not only.is_empty() and id not in only and "bichos" not in only:
			continue
		var r := BeastRig.new()
		r.species = id.replace("_branco", "")
		r.pale = id.ends_with("_branco")
		r.alert = 0.5
		r.look = Vector2(0.45, 0.0)
		var turn := Node3D.new()
		vp.add_child(turn)
		turn.add_child(r)
		for i in 60:
			r.advance(0.05)
		var box := AABB(r.at("Head") if id != "vibora" else r.at("S1"), Vector3.ZERO)
		for b in r.skeleton.get_bone_count():
			box = box.expand(r.at(r.skeleton.get_bone_name(b)))
		box = box.expand(Vector3(0, 0, 0))
		# os ossos nao contam galhada, crista nem focinho
		box = box.expand(r.at("Head") + ({"corco": Vector3(0, 0.36, 0.1), "perdiz": Vector3(0, 0.07, 0.07), "vibora": Vector3(0, 0, 0.16), "lebre": Vector3(0, 0.17, 0.1)}.get(r.species, Vector3(0, 0.1, 0.12)) as Vector3))
		r.position = -box.get_center()
		turn.basis = Basis(Vector3.RIGHT, 0.12 if id != "vibora" else 0.7) * Basis(Vector3.UP, 1.05)
		cam.size = maxf(maxf(box.size.y, 0.16) * (1.3 if id == "lebre" else 1.2), box.size.z * (1.25 if id == "vibora" else 1.0))
		for i in 6:
			await process_frame
		var im := vp.get_texture().get_image()
		im.resize(360, 264, Image.INTERPOLATE_LANCZOS)
		im.save_png("res://assets/ui/fauna/%s.png" % id)
		turn.queue_free()
		await process_frame
	quit()
