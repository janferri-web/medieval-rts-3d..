extends SceneTree
## Gestos da gente da vila: junta num arquivo leve por esqueleto o que os moradores
## usam (andar, sentar, conversar, rachar lenha...). O que o corpo do torneio nao
## tem vem do samurai, osso por osso. Grava res://assets/vila/gestos_<corpo>.res.
## Uso (na raiz do jogo): godot --headless -s "$PWD/tools/vila/gestos.gd" [-- corpo ...]

const FPS := 15.0
const BODIES := ["bento", "lia", "mara", "martim", "nilo", "raul", "rosa"]
const OWN := ["Idle", "Walk", "Jog_Fwd", "Idle_Rail", "Sitting_Idle", "Sitting_Talking", "Saudacao"]  # ja prontos no corpo
const FROM_HERO := ["Idle_Talking", "Idle_FoldArms", "Yes", "Fixing_Kneeling", "Walk_Carry", "Interact", "Dance", "Idle_Lantern", "Crouch_Idle", "M_Cima"]
const ONCE := ["Saudacao", "Yes"]


func _initialize() -> void:
	await process_frame
	var only := OS.get_cmdline_user_args()
	var hero := _body("res://assets/characters/samurai/samurai.glb", ["samurai_ual", "golpes", "machado"])
	for b: String in (BODIES if only.is_empty() else Array(only)):
		var to := _body("res://assets/characters/enemies/torneio_%s/torneio_%s.glb" % [b, b], ["enemy_torneio_" + b, "arena_torneio_" + b])
		var out := AnimationLibrary.new()
		for an: String in OWN:
			out.add_animation(an, _record(an, to, to, []))
		var k := _offsets(hero, to)
		for an: String in FROM_HERO:
			out.add_animation(an, _record(an, hero, to, k))
		for an in out.get_animation_list():
			out.get_animation(an).loop_mode = Animation.LOOP_NONE if an in ONCE else Animation.LOOP_LINEAR
		var path := "res://assets/vila/gestos_%s.res" % b
		ResourceSaver.save(out, path, ResourceSaver.FLAG_COMPRESS)
		print("%s: %d gestos, %d KB" % [b, out.get_animation_list().size(), FileAccess.get_file_as_bytes(path).size() / 1024])
		(to["root"] as Node).queue_free()
	quit()


func _body(glb: String, libs: Array) -> Dictionary:
	var r: Node3D = load(glb).instantiate()
	root.add_child(r)
	var all := AnimationLibrary.new()
	for p: String in libs:
		var l: AnimationLibrary = load("res://assets/animations/%s.res" % p)
		for n in l.get_animation_list():
			if not all.has_animation(n):
				all.add_animation(n, l.get_animation(n))
	var pl := AnimationPlayer.new()
	r.add_child(pl)
	pl.root_node = NodePath("..")
	pl.add_animation_library("", all)
	return {"root": r, "sk": r.find_children("*", "Skeleton3D", true, false)[0], "pl": pl}


func _pose(b: Dictionary, an: String, t: float) -> void:
	(b["sk"] as Skeleton3D).reset_bone_poses()
	(b["pl"] as AnimationPlayer).play(an, 0.0)
	(b["pl"] as AnimationPlayer).seek(t, true)


func _q(b: Dictionary, i: int) -> Quaternion:
	return (b["sk"] as Skeleton3D).get_bone_global_pose(i).basis.orthonormalized().get_rotation_quaternion()


## Diferenca fixa de cada osso, medida com os dois corpos na mesma pose.
func _offsets(from: Dictionary, to: Dictionary) -> Array:
	_pose(from, "Sword_Regular_A", 0.3)
	_pose(to, "Sword_Regular_A", 0.3)
	var k := []
	for i in (to["sk"] as Skeleton3D).get_bone_count():
		var j := (from["sk"] as Skeleton3D).find_bone((to["sk"] as Skeleton3D).get_bone_name(i))
		k.append([j, _q(from, j).inverse() * _q(to, i) if j >= 0 else Quaternion.IDENTITY])
	return k


## Grava o gesto no esqueleto de `to`. Sem `k`, o gesto ja e dele: so relê.
func _record(an: String, from: Dictionary, to: Dictionary, k: Array) -> Animation:
	var sk: Skeleton3D = to["sk"]
	var src: Skeleton3D = from["sk"]
	var hb := sk.find_bone("Hips")
	var hs := src.find_bone("Hips")
	var size := sk.get_bone_global_rest(hb).origin.y / src.get_bone_global_rest(hs).origin.y
	var feet := [sk.find_bone("LeftFoot"), sk.find_bone("RightFoot")]
	_pose(to, "Idle", 0.1)
	var sole := minf(sk.get_bone_global_pose(feet[0]).origin.y, sk.get_bone_global_pose(feet[1]).origin.y)
	var a := Animation.new()
	a.length = (from["pl"] as AnimationPlayer).get_animation(an).length
	var ht := a.add_track(Animation.TYPE_POSITION_3D)
	a.track_set_path(ht, "%GeneralSkeleton:Hips")
	var tracks := []
	for i in sk.get_bone_count():
		tracks.append(a.add_track(Animation.TYPE_ROTATION_3D))
		a.track_set_path(tracks[i], "%GeneralSkeleton:" + sk.get_bone_name(i))
	var last := {}
	for s in ceili(a.length * FPS) + 1:
		var t := minf(s / FPS, a.length)
		_pose(from, an, minf(t, a.length - 0.0005))
		var rot := []
		var hip: Vector3
		if k.is_empty():
			for i in sk.get_bone_count():
				rot.append(sk.get_bone_pose_rotation(i))
			hip = sk.get_bone_pose_position(hb)
		else:
			var gl := []
			for i in sk.get_bone_count():
				gl.append(_q(from, k[i][0]) * (k[i][1] as Quaternion) if k[i][0] >= 0 else sk.get_bone_global_rest(i).basis.get_rotation_quaternion())
			hip = src.get_bone_global_pose(hs).origin * size
			sk.reset_bone_poses()
			for i in sk.get_bone_count():
				var p := sk.get_bone_parent(i)
				rot.append((((gl[p] as Quaternion).inverse() if p >= 0 else Quaternion.IDENTITY) * (gl[i] as Quaternion)).normalized())
				sk.set_bone_pose_rotation(i, rot[i])
			sk.set_bone_pose_position(hb, hip)
			var low := minf(sk.get_bone_global_pose(feet[0]).origin.y, sk.get_bone_global_pose(feet[1]).origin.y)
			if low < sole:  # pernas de outro tamanho: o pe nao entra no chao
				hip.y += sole - low
		for i in sk.get_bone_count():
			var n := sk.get_bone_name(i)
			var finger := n.contains("Proximal") or n.contains("Intermediate") or n.contains("Distal") or n.contains("Metacarpal")
			if finger and s > 0:  # a mao fica na pose do comeco
				continue
			if last.has(i) and (last[i] as Quaternion).angle_to(rot[i]) < 0.004 and t < a.length:
				continue
			last[i] = rot[i]
			a.rotation_track_insert_key(tracks[i], t, rot[i])
		a.position_track_insert_key(ht, t, hip)
	return a
