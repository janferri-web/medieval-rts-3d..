extends SceneTree
## Passa para os corpos usados no torneio os golpes de maos vazias, as guardas e a
## saudacao que so o samurai (e o Conselheiro) tinham. Grava
## res://assets/animations/arena_<corpo>.res.
## Uso (na raiz do jogo): godot --headless -s "$PWD/tools/torneio/golpes.gd"

const FPS := 30.0
const BODIES := ["bebado", "monge", "dama"]
const LIST := ["Punch_Jab", "Punch_Cross", "Melee_Hook", "Chapa", "Chute_Frente", "Joelhada", "Guarda", "Guarda_Boxe", "Guarda_Ninja"]
const STILL := ["Idle_Rail", "Idle_Rail_Call", "Sitting_Idle", "Sitting_Talking"]  # destaques da torcida
## Saudacao: [t, quanto se curva em graus]
const BOW := [[0.0, 0.0], [0.45, 34.0], [0.95, 36.0], [1.45, 0.0]]


class Body:
	var root: Node3D
	var sk: Skeleton3D
	var pl: AnimationPlayer

	func _init(tree: SceneTree, glb: String, libs: Array) -> void:
		root = load(glb).instantiate()
		tree.root.add_child(root)
		sk = root.find_children("*", "Skeleton3D", true, false)[0]
		pl = AnimationPlayer.new()
		root.add_child(pl)
		pl.root_node = NodePath("..")
		var all := AnimationLibrary.new()
		for p: String in libs:
			var l: AnimationLibrary = load(p)
			for n in l.get_animation_list():
				if not all.has_animation(n):
					all.add_animation(n, l.get_animation(n))
		pl.add_animation_library("", all)

	func at(an: String, t: float) -> void:
		sk.reset_bone_poses()
		pl.play(an, 0.0)
		pl.seek(t, true)

	func g(i: int) -> Quaternion:
		return sk.get_bone_global_pose(i).basis.orthonormalized().get_rotation_quaternion()


func _initialize() -> void:
	await process_frame
	var sam := Body.new(self, "res://assets/characters/samurai/samurai.glb", ["res://assets/animations/samurai_ual.res", "res://assets/animations/golpes.res"])
	var paths: AnimationLibrary = load("res://assets/animations/enemy_conselheiro.res")
	for body: String in BODIES:
		var to := Body.new(self, "res://assets/characters/enemies/%s/%s.glb" % [body, body], ["res://assets/animations/enemy_%s.res" % body])
		_body(body, sam, to, paths)
	var hero := AnimationLibrary.new()  # o samurai so precisa da saudacao
	hero.add_animation("Saudacao", _bow(sam, "Idle"))
	ResourceSaver.save(hero, "res://assets/animations/arena_samurai.res", ResourceSaver.FLAG_COMPRESS)
	quit()


func _body(body: String, sam: Body, to: Body, paths: AnimationLibrary) -> void:
	var n := to.sk.get_bone_count()
	var mine := []
	for i in n:
		mine.append(sam.sk.find_bone(to.sk.get_bone_name(i)))
	# a mesma animacao nos dois corpos da a diferenca fixa de cada osso
	sam.at("Sword_Regular_A", 0.3)
	to.at("Sword_Regular_A", 0.3)
	var k := []
	for i in n:
		k.append(sam.g(mine[i]).inverse() * to.g(i) if mine[i] >= 0 else Quaternion.IDENTITY)
	var worst := 0.0
	for an: String in ["Roll", "Hit_Chest", "Sword_Attack"]:
		for t: float in [0.1, 0.4]:
			sam.at(an, t)
			to.at(an, t)
			for i in n:
				if mine[i] >= 0:
					worst = maxf(worst, rad_to_deg((sam.g(mine[i]) * (k[i] as Quaternion)).angle_to(to.g(i))))
	print("%s: maior diferenca na conferencia %.2f graus" % [body, worst])
	var hb := to.sk.find_bone("Hips")
	var hs := sam.sk.find_bone("Hips")
	var scale := to.sk.get_bone_global_rest(hb).origin.y / sam.sk.get_bone_global_rest(hs).origin.y
	var feet := [to.sk.find_bone("LeftFoot"), to.sk.find_bone("RightFoot")]
	to.at("Idle", 0.1)
	var sole := minf(to.sk.get_bone_global_pose(feet[0]).origin.y, to.sk.get_bone_global_pose(feet[1]).origin.y)
	var out := AnimationLibrary.new()
	for an: String in LIST + (STILL if body != "monge" else []):
		if not sam.pl.has_animation(an):
			print("  falta ", an)
			continue
		var long: float = sam.pl.get_animation(an).length
		var a := Animation.new()
		a.length = long
		var ht := a.add_track(Animation.TYPE_POSITION_3D)
		a.track_set_path(ht, "%GeneralSkeleton:Hips")
		var tracks := []
		for i in n:
			tracks.append(a.add_track(Animation.TYPE_ROTATION_3D))
			a.track_set_path(tracks[i], "%GeneralSkeleton:" + to.sk.get_bone_name(i))
		var steps := ceili(long * FPS)
		for s in steps + 1:
			var t := minf(s / FPS, long)
			sam.at(an, minf(t, long - 0.0005))
			var gl := []
			for i in n:
				gl.append(sam.g(mine[i]) * (k[i] as Quaternion) if mine[i] >= 0 else to.sk.get_bone_global_rest(i).basis.get_rotation_quaternion())
			var hip := sam.sk.get_bone_global_pose(hs).origin * scale
			to.sk.reset_bone_poses()
			for i in n:
				var p := to.sk.get_bone_parent(i)
				var l: Quaternion = (((gl[p] as Quaternion).inverse() if p >= 0 else Quaternion.IDENTITY) * (gl[i] as Quaternion)).normalized()
				a.rotation_track_insert_key(tracks[i], t, l)
				to.sk.set_bone_pose_rotation(i, l)
			to.sk.set_bone_pose_position(hb, hip)
			if not an in STILL:  # pernas de outro tamanho: o pe de apoio nao entra no chao
				var low := minf(to.sk.get_bone_global_pose(feet[0]).origin.y, to.sk.get_bone_global_pose(feet[1]).origin.y)
				if low < sole or an.begins_with("Guarda"):
					hip.y += sole - low
			a.position_track_insert_key(ht, t, hip)
		if paths.has_animation(an) and paths.get_animation(an).has_meta("raiz"):
			var way: PackedVector2Array = paths.get_animation(an).get_meta("raiz")
			for i in way.size():
				way[i] *= scale
			a.set_meta("raiz", way)
		a.loop_mode = Animation.LOOP_LINEAR if an.begins_with("Guarda") or an in STILL else Animation.LOOP_NONE
		out.add_animation(an, a)
	out.add_animation("Saudacao", _bow(to, "Idle"))
	ResourceSaver.save(out, "res://assets/animations/arena_%s.res" % body, ResourceSaver.FLAG_COMPRESS)
	to.root.queue_free()


## Curva o tronco a partir da pose parada; as pernas ficam.
func _bow(b: Body, base: String) -> Animation:
	var a := Animation.new()
	a.length = BOW.back()[0]
	var sk := b.sk
	var hb := sk.find_bone("Hips")
	var ht := a.add_track(Animation.TYPE_POSITION_3D)
	a.track_set_path(ht, "%GeneralSkeleton:Hips")
	var tracks := []
	for i in sk.get_bone_count():
		tracks.append(a.add_track(Animation.TYPE_ROTATION_3D))
		a.track_set_path(tracks[i], "%GeneralSkeleton:" + sk.get_bone_name(i))
	for s in ceili(a.length * FPS) + 1:
		var t := minf(s / FPS, a.length)
		var i1 := 1
		while i1 < BOW.size() - 1 and t > BOW[i1][0]:
			i1 += 1
		var f := smoothstep(BOW[i1 - 1][0], BOW[i1][0], t)
		var deg := lerpf(BOW[i1 - 1][1], BOW[i1][1], f)
		b.at(base, 0.1)
		for bn: String in ["Spine", "Chest", "UpperChest"]:
			var bi := sk.find_bone(bn)
			if bi < 0:
				continue
			var g := sk.get_bone_global_pose(bi)
			g.basis = Basis(Vector3.RIGHT, deg_to_rad(deg / 3.0)) * g.basis
			sk.set_bone_global_pose(bi, g)
		a.position_track_insert_key(ht, t, sk.get_bone_pose_position(hb))
		for i in tracks.size():
			a.rotation_track_insert_key(tracks[i], t, sk.get_bone_pose_rotation(i).normalized())
	return a
