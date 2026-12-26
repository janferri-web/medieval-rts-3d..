extends SceneTree
## Senta e poe em pe as figuras da plateia (assets/torneio/plateia/plateia_*.glb) e
## grava cada pose como malha parada para os lotes: <nome>.res e <nome>_pe.res.
## COLOR: r = braco (0 ombro .. 1 mao), g = altura do tronco, b = lado;
## CUSTOM0 = ombro daquele lado. Uso: godot --headless -s "$PWD/tools/torneio/plateia.gd"


func _initialize() -> void:
	await process_frame
	for i in TourneyCrowd.LOOKS.size():
		var who: String = TourneyCrowd.LOOKS[i]
		var b := Samurai.new()
		TourneyCrowd.body(b, who)
		root.add_child(b)
		for seated: bool in [true, false]:
			b.play(TourneyCrowd.SIT[i % 2] if seated else TourneyCrowd.STAND[i % 2], 0.0)
			b.anim.seek(0.2 + 0.37 * i, true)
			b.skeleton.force_update_all_bone_transforms()
			var m := _still(b)
			ResourceSaver.save(m, TourneyCrowd.DIR + who + ("" if seated else "_pe") + ".res", ResourceSaver.FLAG_COMPRESS)
			var box := m.get_aabb()
			print("%s %s: %d faces, altura %.2f a %.2f, quadril %.2f" % [who, "sentado" if seated else "em pe", m.surface_get_array_index_len(0) / 3, box.position.y, box.end.y, _at(b, "Hips").y])
		root.remove_child(b)
		b.free()
	quit()


func _at(b: Samurai, bone: String) -> Vector3:
	return b.global_transform.affine_inverse() * b.skeleton.global_transform * b.skeleton.get_bone_global_pose(b.skeleton.find_bone(bone)).origin


func _still(b: Samurai) -> ArrayMesh:
	var mi: MeshInstance3D = b.model.find_children("*", "MeshInstance3D", true, false)[0]
	var sk := b.skeleton
	var arr := mi.mesh.surface_get_arrays(0)
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var n: PackedVector3Array = arr[Mesh.ARRAY_NORMAL]
	var bones: PackedInt32Array = arr[Mesh.ARRAY_BONES]
	var w: PackedFloat32Array = arr[Mesh.ARRAY_WEIGHTS]
	var each := bones.size() / v.size()
	var pose: Array[Transform3D] = []
	var arm := {}  # osso da pele -> lado
	var to := b.global_transform.affine_inverse() * sk.global_transform
	for i in mi.skin.get_bind_count():
		var name := String(mi.skin.get_bind_name(i))
		var bi := sk.find_bone(name) if name != "" else mi.skin.get_bind_bone(i)
		name = sk.get_bone_name(bi)
		pose.append(to * sk.get_bone_global_pose(bi) * mi.skin.get_bind_pose(i))
		for s: String in ["Left", "Right"]:
			if name.begins_with(s + "UpperArm") or name.begins_with(s + "LowerArm") or name.begins_with(s + "Hand") or ["Thumb", "Index", "Middle", "Ring", "Little"].any(func(f: String) -> bool: return name.begins_with(s + f)):
				arm[i] = s
	var hips := _at(b, "Hips").y
	var top := _at(b, "Head").y + 0.2
	var sh := {"Left": _at(b, "LeftUpperArm"), "Right": _at(b, "RightUpperArm")}
	var reach: float = _at(b, "LeftUpperArm").distance_to(_at(b, "LeftLowerArm")) + _at(b, "LeftLowerArm").distance_to(_at(b, "LeftHand"))
	var col := PackedColorArray()
	var piv := PackedFloat32Array()
	for i in v.size():
		var p := Vector3.ZERO
		var q := Vector3.ZERO
		var mine := {"Left": 0.0, "Right": 0.0}
		for k in each:
			var f := w[i * each + k]
			if f <= 0.0:
				continue
			var j := bones[i * each + k]
			p += pose[j] * v[i] * f
			q += pose[j].basis * n[i] * f
			if arm.has(j):
				mine[arm[j]] += f
		v[i] = p
		n[i] = q.normalized()
		var side := "Left" if mine["Left"] > mine["Right"] or (mine["Left"] == mine["Right"] and p.x > 0.0) else "Right"
		var c: Vector3 = sh[side]
		# o braco inteiro gira junto; perto do ombro a passagem e suave
		var a: float = mine[side] * smoothstep(0.02, reach * 0.35, p.distance_to(c))
		col.append(Color(a, clampf((p.y - hips) / (top - hips), 0.0, 1.0), 1.0 if side == "Left" else 0.0))
		piv.append_array([c.x, c.y, c.z, 0.0])
	var out := []
	out.resize(Mesh.ARRAY_MAX)
	out[Mesh.ARRAY_VERTEX] = v
	out[Mesh.ARRAY_NORMAL] = n
	out[Mesh.ARRAY_TEX_UV] = arr[Mesh.ARRAY_TEX_UV]
	out[Mesh.ARRAY_COLOR] = col
	out[Mesh.ARRAY_CUSTOM0] = piv
	out[Mesh.ARRAY_INDEX] = arr[Mesh.ARRAY_INDEX]
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, out, [], {}, Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
	return m
