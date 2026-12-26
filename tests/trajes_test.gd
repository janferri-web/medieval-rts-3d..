extends SceneTree
## Cada traje pronto em cada movimento: procura malha esticada, rasgada ou solta.
## Uso: godot --headless -s res://tests/trajes_test.gd [-- traje,traje]
## Compara arestas da pose com as do repouso; o traje original e a regua.
const TIMES := [0.0, 0.25, 0.5, 0.75, 0.98]
const LONG := 0.07  # metros que uma aresta pode crescer
const HAND := "LeftHand"
var fails := 0


func _initialize() -> void:
	run()


func run() -> void:
	await process_frame
	var ids: Array = Wardrobe.WARES.keys().filter(func(i): return Wardrobe.ITEMS[i]["slot"] == "traje" and Wardrobe.ready(i))
	var a := OS.get_cmdline_user_args()
	if a.size() > 0:
		ids = Array(a[0].split(","))
	ids.erase(Wardrobe.START)
	var base := look(Wardrobe.START, 1e9)
	print("regua (laca): pior aresta +%.0f mm em %s, %d esticadas" % [base[0] * 1000, base[1], base[2]])
	for id: String in ids:
		var r := look(id, maxf(base[0] * 1.25, LONG))
		var ok: bool = r[3].is_empty()
		fails += 0 if ok else 1
		print("  %s %s: pior +%.0f mm em %s; anomalias: %s" % ["ok  " if ok else "FALHOU", id, r[0] * 1000, r[1], r[3]])
	print("%d trajes, %d falhas" % [ids.size(), fails])
	quit(1 if fails else 0)


## [pior crescimento, onde, arestas acima de LONG, {animacao: quantas passaram do limite}]
func look(id: String, limit: float) -> Array:
	var s := Samurai.new()
	root.add_child(s)
	Garments.dress(s, {"traje": id})
	var mi: MeshInstance3D = s.find_children("*", "MeshInstance3D", true, false).filter(func(m): return m.skin != null and m.visible)[0]
	var sk: Skeleton3D = mi.get_node(mi.skeleton)
	var arr := mi.mesh.surface_get_arrays(0)
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var ix: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
	var bn: PackedInt32Array = arr[Mesh.ARRAY_BONES]
	var w: PackedFloat32Array = arr[Mesh.ARRAY_WEIGHTS]
	var n := bn.size() / v.size()
	# so interessam arestas cujas pontas seguem ossos diferentes
	var cand := []
	for i in range(0, ix.size(), 3):
		var p := ix[i]
		var q := ix[i + 1]
		var d := 0.0
		for k in n:
			var same := 0.0
			for j in n:
				if bn[q * n + j] == bn[p * n + k]:
					same += w[q * n + j]
			d += absf(w[p * n + k] - same)
		if d > 0.12:
			cand.append([d, p, q])
	cand.sort_custom(func(x, y): return x[0] > y[0])
	cand.resize(mini(cand.size(), 1500))
	var skin := mi.skin
	var bones := []
	for b in skin.get_bind_count():
		var nm := skin.get_bind_name(b)
		bones.append(sk.find_bone(nm) if nm != "" else skin.get_bind_bone(b))
	var hand := sk.find_bone(HAND)
	var was := Vector3.ZERO
	var moved := 0.0
	var worst := 0.0
	var where := ""
	var many := 0
	var bad := {}
	for an: String in s.anim.get_animation_list():
		if an == "RESET":
			continue
		var long := s.anim.get_animation(an).length
		s.anim.play(an, 0.0)
		s.anim.advance(0.0)
		for t: float in TIMES:
			s.anim.seek(long * t, true)
			sk.force_update_all_bone_transforms()
			var pose := []
			moved = maxf(moved, sk.get_bone_global_pose(hand).origin.distance_to(was))
			was = sk.get_bone_global_pose(hand).origin
			for b in bones.size():
				pose.append(sk.get_bone_global_pose(bones[b]) * skin.get_bind_pose(b))
			for c: Array in cand:
				var e := []
				for p: int in [c[1], c[2]]:
					var o := Vector3.ZERO
					for k in n:
						var f := w[p * n + k]
						if f > 0.0:
							o += (pose[bn[p * n + k]] * v[p]) * f
					e.append(o)
				var g: float = (e[0] as Vector3).distance_to(e[1]) - v[c[1]].distance_to(v[c[2]])
				if g > worst:
					worst = g
					where = "%s %.0f%% perto de %s" % [an, t * 100, v[c[1]].snappedf(0.01)]
				if g > LONG:
					many += 1
				if g > limit:
					bad[an] = bad.get(an, 0) + 1
	s.free()
	if hand < 0 or moved < 0.3:
		print("FALHOU: as animacoes nao mexeram o corpo")
		fails += 1
	print(id, ": mao andou ate %.2f m entre poses" % moved)
	return [worst, where, many, bad]
