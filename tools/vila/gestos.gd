extends SceneTree
## Gestos da gente da vila: junta num arquivo leve por esqueleto o que os moradores
## usam (andar, sentar, conversar, rachar lenha...). O que o corpo do torneio nao
## tem vem do samurai, osso por osso. Grava res://assets/vila/gestos_<corpo>.res.
## Uso (na raiz do jogo): godot --headless -s "$PWD/tools/vila/gestos.gd" [-- corpo ...]

const FPS := 15.0
const BODIES := ["bento", "lia", "mara", "martim", "nilo", "raul", "rosa"]
const OWN := ["Idle", "Walk", "Jog_Fwd", "Idle_Rail", "Sitting_Idle", "Sitting_Talking", "Saudacao"]  # ja prontos no corpo
const FROM_HERO := ["Idle_Talking", "Idle_FoldArms", "Yes", "Fixing_Kneeling", "Walk_Carry", "Interact", "Dance", "Idle_Lantern", "Crouch_Idle", "M_Cima",
	"Farm_Harvest", "Farm_PlantSeed", "Farm_Watering", "TreeChopping", "Consume", "Idle_No", "Idle_Rail_Call", "Sword_Regular_Combo"]
## Feitos aqui: um gesto de base e as maos levadas quadro a quadro (ver _hands).
const MADE := {"Varrer": "Idle", "Martelar": "Idle", "Escovar": "Idle", "Alaude": "Idle", "Walk_Carrinho": "Walk", "Carrinho": "Idle", "Beber": "Sitting_Idle", "Cochilar": "Sitting_Idle", "Lavar": "Fixing_Kneeling"}
const START := {"Lavar": 0.5}  # parte da base (0..1) em que o corpo fica
const LONG := {"Varrer": 1.8, "Martelar": 1.1, "Escovar": 1.6, "Alaude": 2.4, "Carrinho": 3.0, "Beber": 7.0, "Cochilar": 5.0, "Lavar": 1.4}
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
		for an: String in MADE:
			out.add_animation(an, _make(an, out.get_animation(MADE[an]), to))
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


# ------------------------------------------------------------------ gestos feitos aqui

## Onde vao as maos em `u` (0..1 do ciclo), em metros, com o corpo olhando para +Z e
## +X a esquerda dele: lado -> [punho, eixo do cabo (o +X do osso da mao)].
func _hands(an: String, u: float, sk: Skeleton3D) -> Dictionary:
	var s := sin(u * TAU)
	var c := cos(u * TAU)
	match an:
		"Varrer":
			var top := Vector3(-0.12 - s * 0.05, 1.2, 0.24)
			var low := Vector3(0.12 + s * 0.3, 0.0, 0.72 + c * 0.05)
			var d := (low - top).normalized()
			return {"Right": [top, d], "Left": [top + d * 0.42, d]}
		"Martelar":
			var up := smoothstep(0.0, 0.55, u) * (1.0 - smoothstep(0.62, 0.78, u))
			return {"Right": [Vector3(-0.2, 1.12, 0.42).lerp(Vector3(-0.3, 1.52, 0.16), up), Vector3(0.12, 0.1, 1.0).lerp(Vector3(0, 1.0, -0.35), up).normalized()],
				"Left": [Vector3(0.16, 1.1, 0.44), Vector3(-0.5, 0.0, 1.0).normalized()]}
		"Escovar":
			return {"Right": [Vector3(-0.1 + s * 0.2, 1.22 + c * 0.14, 0.46), Vector3(1, 0, 0)], "Left": [Vector3(0.24, 1.2, 0.42), Vector3(0, 1, 0)]}
		"Alaude":
			var b := sin(u * TAU * 4.0)
			return {"Right": [Vector3(-0.1, 1.06 + b * 0.035, 0.27), Vector3(1, 0.2, 0).normalized()], "Left": [Vector3(0.43 + 0.04 * signf(s), 1.25, 0.2), Vector3(0, 0.3, 1).normalized()]}
		"Walk_Carrinho", "Carrinho":
			var y := 0.9 + (0.0 if an == "Carrinho" else absf(s) * 0.012)
			return {"Right": [Vector3(-0.27, y, 0.3), Vector3(0, 0, 1)], "Left": [Vector3(0.27, y, 0.3), Vector3(0, 0, 1)]}
		"Beber":
			var hb := sk.get_bone_global_pose(sk.find_bone("Hips")).origin
			var hd := sk.get_bone_global_pose(sk.find_bone("Head"))
			var rest := hb + Vector3(-0.2, 0.26, 0.4)
			var lip := hd.origin + hd.basis.get_rotation_quaternion() * Vector3(0, 0.0, 0.0) + Vector3(-0.05, 0.0, 0.2)
			var up := smoothstep(0.25, 0.4, u) * (1.0 - smoothstep(0.6, 0.74, u))
			var tip := smoothstep(0.38, 0.46, u) * (1.0 - smoothstep(0.54, 0.62, u))
			return {"Right": [rest.lerp(lip, up), Vector3(0, 1, 0).lerp(Vector3(0, 0.35, -1), tip * 0.75).normalized()]}
		"Lavar":
			return {"Right": [Vector3(-0.12, 0.42 + absf(s) * 0.03, 0.5 + s * 0.09), Vector3(1, 0, 0)], "Left": [Vector3(0.12, 0.42 + absf(c) * 0.03, 0.5 - s * 0.09), Vector3(1, 0, 0)]}
	return {}


func _turn(sk: Skeleton3D, bone: String, q: Quaternion) -> void:
	var i := sk.find_bone(bone)
	var p := sk.get_bone_global_pose(sk.get_bone_parent(i)).basis.get_rotation_quaternion()
	sk.set_bone_pose_rotation(i, (p.inverse() * q * p * sk.get_bone_pose_rotation(i)).normalized())


## Braco de dois ossos: o punho chega em `to`, o cotovelo cai para fora e para baixo.
func _reach(sk: Skeleton3D, side: String, to: Vector3, shaft: Vector3) -> void:
	var a := sk.find_bone(side + "UpperArm")
	var b := sk.find_bone(side + "LowerArm")
	var h := sk.find_bone(side + "Hand")
	var pa := sk.get_bone_global_pose(a).origin
	var la := pa.distance_to(sk.get_bone_global_pose(b).origin)
	var lb := sk.get_bone_global_pose(b).origin.distance_to(sk.get_bone_global_pose(h).origin)
	var way := to - pa
	var d := clampf(way.length(), 0.1, (la + lb) * 0.985)
	way = way.normalized()
	var pole := Vector3(0.45 if side == "Left" else -0.45, -1.0, -0.25)
	pole = (pole - way * pole.dot(way)).normalized()
	var x := (la * la - lb * lb + d * d) / (2.0 * d)
	var elbow := pa + way * x + pole * sqrt(maxf(la * la - x * x, 0.0))
	var now := sk.get_bone_global_pose(b).origin - pa
	_turn(sk, side + "UpperArm", Quaternion(now.normalized(), (elbow - pa).normalized()))
	var pb := sk.get_bone_global_pose(b).origin
	now = sk.get_bone_global_pose(h).origin - pb
	_turn(sk, side + "LowerArm", Quaternion(now.normalized(), (pa + way * d - pb).normalized()))
	# a mao fecha no cabo: X no eixo dele, dedos seguindo o antebraco
	var y := (pa + way * d - pb).normalized()
	y = (y - shaft * y.dot(shaft)).normalized()
	var want := Basis(shaft, y, shaft.cross(y)).get_rotation_quaternion()
	var pq := sk.get_bone_global_pose(sk.get_bone_parent(h)).basis.get_rotation_quaternion()
	sk.set_bone_pose_rotation(h, (pq.inverse() * want).normalized())


func _make(an: String, base: Animation, to: Dictionary) -> Animation:
	var sk: Skeleton3D = to["sk"]
	var a := Animation.new()
	a.length = LONG.get(an, base.length)
	var n := ceili(a.length * FPS)
	var tracks := {}
	for i in base.get_track_count():
		tracks[i] = a.add_track(base.track_get_type(i))
		a.track_set_path(tracks[i], base.track_get_path(i))
	for s in n + 1:
		var t := a.length * s / n
		var u := float(s) / n
		# gesto parado: a base quase congelada; o de andar segue a base inteira
		var bt: float = t if not LONG.has(an) else base.length * (float(START.get(an, 0.0)) + 0.02 * (1.0 - cos(u * TAU)))
		sk.reset_bone_poses()
		for i in base.get_track_count():
			var b := sk.find_bone(String(base.track_get_path(i)).get_slice(":", 1))
			if base.track_get_type(i) == Animation.TYPE_POSITION_3D:
				sk.set_bone_pose_position(b, base.position_track_interpolate(i, bt))
			else:
				sk.set_bone_pose_rotation(b, base.rotation_track_interpolate(i, bt))
		var w := sin(u * TAU)
		match an:
			"Varrer":
				_turn(sk, "Spine", Quaternion(Vector3.UP, w * 0.13) * Quaternion(Vector3.RIGHT, 0.16))
			"Martelar":
				_turn(sk, "Spine", Quaternion(Vector3.RIGHT, 0.1 + 0.05 * cos(u * TAU)))
			"Alaude":
				_turn(sk, "Spine", Quaternion(Vector3.BACK, w * 0.035))
				_turn(sk, "Head", Quaternion(Vector3.RIGHT, 0.12) * Quaternion(Vector3.UP, 0.25))
			"Cochilar":
				_turn(sk, "Spine", Quaternion(Vector3.RIGHT, 0.12 + 0.02 * w))
				_turn(sk, "Neck", Quaternion(Vector3.RIGHT, 0.3 + 0.05 * w))
				_turn(sk, "Head", Quaternion(Vector3.RIGHT, 0.3 + 0.05 * w))
			"Walk_Carrinho":
				_turn(sk, "Spine", Quaternion(Vector3.RIGHT, 0.12))
		var hands := _hands(an, u, sk)
		for side: String in hands:
			_reach(sk, side, hands[side][0], hands[side][1])
		for i in base.get_track_count():
			var bone := String(base.track_get_path(i)).get_slice(":", 1)
			var b := sk.find_bone(bone)
			if a.track_get_type(tracks[i]) == Animation.TYPE_POSITION_3D:
				a.position_track_insert_key(tracks[i], t, sk.get_bone_pose_position(b))
				continue
			var q := sk.get_bone_pose_rotation(b)
			var k := a.track_get_key_count(tracks[i])
			if k > 0 and (a.track_get_key_value(tracks[i], k - 1) as Quaternion).angle_to(q) < 0.004 and s < n:
				continue
			a.rotation_track_insert_key(tracks[i], t, q)
	return a
