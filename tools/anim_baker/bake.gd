extends SceneTree
## Converte as animacoes da Universal Animation Library (Quaternius, CC0)
## para o esqueleto do samurai, osso por osso, no espaco do modelo.
## Uso: godot --headless -s res://bake.gd -- <samurai.glb> <saida.res> <fonte1.fbx> [fonte2.fbx...]

const FPS := 30.0
const HEEL := 0.09  # altura do tornozelo (osso Foot) acima da sola do calcanhar
const LIMB_CHILD := {
	"LeftShoulder": "LeftUpperArm", "LeftUpperArm": "LeftLowerArm", "LeftLowerArm": "LeftHand", "LeftHand": "LeftMiddleProximal",
	"RightShoulder": "RightUpperArm", "RightUpperArm": "RightLowerArm", "RightLowerArm": "RightHand", "RightHand": "RightMiddleProximal",
	"LeftUpperLeg": "LeftLowerLeg", "LeftLowerLeg": "LeftFoot", "LeftFoot": "LeftToes",
	"RightUpperLeg": "RightLowerLeg", "RightLowerLeg": "RightFoot", "RightFoot": "RightToes",
}
const FINGERS := ["Thumb", "Index", "Middle", "Ring", "Little"]

var started := false
var source_yaw := PI  # a UAL olha para -Z; Mixamo ja olha para +Z (0)

func _process(_d):
	if started:
		return false
	started = true
	var args := OS.get_cmdline_user_args()
	var tgt_path: String = args[0]
	var out_path: String = args[1]
	var tgt_scene: Node3D = load(tgt_path).instantiate()
	root.add_child(tgt_scene)
	var tsk: Skeleton3D = tgt_scene.find_children("*", "Skeleton3D", true, false)[0]
	var lib := AnimationLibrary.new()
	for src_path in args.slice(2):
		bake_source(src_path, tsk, lib)
	fix_floor(tgt_scene, tsk, lib)
	print("total animacoes: ", lib.get_animation_list().size())
	var err := ResourceSaver.save(lib, out_path, ResourceSaver.FLAG_COMPRESS)
	print("salvo ", out_path, " err=", err)
	quit()
	return false

func child_of(name: String) -> String:
	if LIMB_CHILD.has(name):
		return LIMB_CHILD[name]
	for side in ["Left", "Right"]:
		for f in FINGERS:
			var segs := ["Metacarpal", "Proximal", "Distal"] if f == "Thumb" else ["Proximal", "Intermediate", "Distal"]
			for i in 2:
				if name == side + f + segs[i]:
					return side + f + segs[i + 1]
	return ""

func rest_globals(sk: Skeleton3D, pre: Transform3D) -> Dictionary:
	var out := {}
	for i in sk.get_bone_count():
		out[sk.get_bone_name(i)] = pre * sk.get_bone_global_rest(i)
	return out

func bake_source(src_path: String, tsk: Skeleton3D, lib: AnimationLibrary) -> void:
	var src: Node3D = load(src_path).instantiate()
	root.add_child(src)
	var ssk: Skeleton3D = src.find_children("*", "Skeleton3D", true, false)[0]
	var ap: AnimationPlayer = src.find_children("*", "AnimationPlayer", true, false)[0]
	# A fonte olha para -Z; o samurai olha para +Z: gira a fonte 180 graus.
	var flip := Transform3D(Basis(Vector3.UP, source_yaw), Vector3.ZERO)
	var srest := rest_globals(ssk, flip)
	var trest := rest_globals(tsk, Transform3D.IDENTITY)
	# Correcao de pose A -> T: gira cada membro do alvo para a direcao do membro da fonte.
	var tref := {}
	for i in tsk.get_bone_count():
		var bn := tsk.get_bone_name(i)
		var tb: Basis = trest[bn].basis.orthonormalized()
		var corr := Basis.IDENTITY
		var p := tsk.get_bone_parent(i)
		if p >= 0 and tref.has(tsk.get_bone_name(p) + "#corr"):
			corr = tref[tsk.get_bone_name(p) + "#corr"]
		var ch := child_of(bn)
		if ch != "" and srest.has(bn) and srest.has(ch) and trest.has(ch):
			var dt: Vector3 = (trest[ch].origin - trest[bn].origin).normalized()
			var ds: Vector3 = (srest[ch].origin - srest[bn].origin).normalized()
			corr = swing(dt, ds)
		tref[bn + "#corr"] = corr
		tref[bn] = corr * tb
	var s_hip_h: float = srest["Hips"].origin.y
	var t_hip_h: float = trest["Hips"].origin.y
	var hscale := t_hip_h / s_hip_h
	var src_hips_rest: Vector3 = srest["Hips"].origin
	var tgt_hips_rest: Vector3 = trest["Hips"].origin
	var names := []
	for i in tsk.get_bone_count():
		names.append(tsk.get_bone_name(i))
	# BAKE_ONLY=Nome1,Nome2 converte so essas (inimigos usam poucas animacoes)
	var only := OS.get_environment("BAKE_ONLY").split(",", false)
	for an in ap.get_animation_list():
		if not only.is_empty() and not only.has(an.replace("Armature|", "")):
			continue
		var a: Animation = ap.get_animation(an)
		var length := a.length
		var frames := int(ceil(length * FPS)) + 1
		var out := Animation.new()
		out.length = length
		var tracks := {}
		for bn in names:
			if not srest.has(bn):
				continue
			var t := out.add_track(Animation.TYPE_ROTATION_3D)
			out.track_set_path(t, NodePath("%GeneralSkeleton:" + bn))
			tracks[bn] = t
		var hp := out.add_track(Animation.TYPE_POSITION_3D)
		out.track_set_path(hp, NodePath("%GeneralSkeleton:Hips"))
		ap.play(an)
		for f in frames:
			var time: float = min(f / FPS, length)
			ap.seek(time, true)
			var g := {}
			for bn in names:
				var bi := tsk.find_bone(bn)
				var sbi := ssk.find_bone(bn)
				if sbi < 0:
					continue
				var sg: Basis = (flip * ssk.get_bone_global_pose(sbi)).basis.orthonormalized()
				var delta: Basis = sg * (srest[bn].basis.orthonormalized()).inverse()
				g[bn] = delta * tref[bn]
			for bn in names:
				if not g.has(bn):
					continue
				var bi := tsk.find_bone(bn)
				var p := tsk.get_bone_parent(bi)
				var local: Basis = g[bn]
				if p >= 0:
					var pn := tsk.get_bone_name(p)
					var pg: Basis = g[pn] if g.has(pn) else trest[pn].basis.orthonormalized()
					local = pg.inverse() * g[bn]
				out.rotation_track_insert_key(tracks[bn], time, local.get_rotation_quaternion())
			var sh: Vector3 = (flip * ssk.get_bone_global_pose(ssk.find_bone("Hips"))).origin
			out.position_track_insert_key(hp, time, tgt_hips_rest + (sh - src_hips_rest) * hscale)
		var clean := an.replace("Armature|", "")
		if lib.has_animation(clean):
			continue
		lib.add_animation(clean, out)
	print(src_path, ": ", ap.get_animation_list().size(), " animacoes")
	src.queue_free()

## Corrige pe atravessando o chao: as pernas do samurai tem proporcao
## diferente do manequim; quando o pe (calcanhar ou ponta) desce abaixo do
## chao, sobe o quadril exatamente o necessario naquele quadro.
func fix_floor(tgt_scene: Node3D, tsk: Skeleton3D, lib: AnimationLibrary) -> void:
	var ap := AnimationPlayer.new()
	tgt_scene.add_child(ap)
	ap.root_node = NodePath("..")
	ap.add_animation_library("", lib)
	var feet := [tsk.find_bone("LeftFoot"), tsk.find_bone("RightFoot")]
	var toes := [tsk.find_bone("LeftToes"), tsk.find_bone("RightToes")]
	var fixed := 0
	for an in lib.get_animation_list():
		var a: Animation = lib.get_animation(an)
		var hp := a.find_track(NodePath("%GeneralSkeleton:Hips"), Animation.TYPE_POSITION_3D)
		var n := a.track_get_key_count(hp)
		var lift := PackedFloat32Array()
		lift.resize(n)
		ap.play(an)
		for k in n:
			ap.seek(a.track_get_key_time(hp, k), true)
			var pen := 0.0
			for i in 2:
				pen = maxf(pen, -tsk.get_bone_global_pose(toes[i]).origin.y)
				pen = maxf(pen, HEEL - tsk.get_bone_global_pose(feet[i]).origin.y)
			lift[k] = pen
		ap.stop()
		# suaviza (maximo da vizinhanca) para nao tremer
		var smooth := PackedFloat32Array()
		smooth.resize(n)
		for k in n:
			var m := 0.0
			for j in range(max(0, k - 2), min(n, k + 3)):
				m = maxf(m, lift[j] * (1.0 - absf(j - k) * 0.25))
			smooth[k] = m
		var changed := false
		for k in n:
			if smooth[k] > 0.002:
				var v: Vector3 = a.track_get_key_value(hp, k)
				a.track_set_key_value(hp, k, v + Vector3(0, smooth[k], 0))
				changed = true
		# Em trechos muito rapidos o pe pode afundar entre dois quadros:
		# varre a 120 quadros/s e acrescenta chaves no quadril ate nao sobrar nada.
		ap.play(an)
		for _pass in 4:
			var added := 0
			var t := 0.0
			while t <= a.length:
				ap.seek(t, true)
				var pen := 0.0
				for i in 2:
					pen = maxf(pen, -tsk.get_bone_global_pose(toes[i]).origin.y)
					pen = maxf(pen, HEEL - tsk.get_bone_global_pose(feet[i]).origin.y)
				if pen > 0.004:
					var cur: Vector3 = a.position_track_interpolate(hp, t)
					a.position_track_insert_key(hp, t, cur + Vector3(0, pen + 0.002, 0))
					added += 1
					changed = true
				t += 1.0 / 120.0
			if added == 0:
				break
		ap.stop()
		if changed:
			fixed += 1
	print("pe no chao corrigido em ", fixed, " animacoes")
	ap.queue_free()


func swing(from: Vector3, to: Vector3) -> Basis:
	var axis := from.cross(to)
	var d := clampf(from.dot(to), -1.0, 1.0)
	if axis.length() < 1e-6:
		return Basis.IDENTITY
	return Basis(axis.normalized(), acos(d))
