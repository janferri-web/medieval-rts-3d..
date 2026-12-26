extends SceneTree
## Cada traje pronto em cada movimento: procura malha esticada, rasgada ou solta.
## Uso: godot --headless -s res://tests/trajes_test.gd [-- traje,traje]
## Pecas soltas, em conjuntos que juntos usam todas: -- soltas [resto] [de quantos]
## Compara arestas da pose com as do repouso; o protagonista antigo e a regua.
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
	var base := look({}, 1e9, Samurai.OLD)  # o corpo antigo, como nasceu
	if a.size() > 0 and a[0] == "soltas":
		ids = sets(int(a[1]) if a.size() > 1 else 0, int(a[2]) if a.size() > 2 else 1)
	print("regua (protagonista antigo): pior aresta +%.0f mm em %s, %d esticadas" % [base[0] * 1000, base[1], base[2]])
	for id: Variant in ids:
		var r := look(id if id is Dictionary else {"traje": id}, maxf(base[0] * 1.25, LONG))
		var ok: bool = r[3].is_empty()
		fails += 0 if ok else 1
		print("  %s %s: pior +%.0f mm em %s; anomalias: %s" % ["ok  " if ok else "FALHOU", id if id is String else " ".join(id.values()), r[0] * 1000, r[1], r[3]])
	print("%d trajes, %d falhas" % [ids.size(), fails])
	quit(1 if fails else 0)


## Cada peca solta aparece em pelo menos um conjunto.
func sets(rest: int, of: int) -> Array:
	var by := {}
	var most := 0
	for slot: String in Wardrobe.SLOTS:
		by[slot] = Wardrobe.WARES.keys().filter(func(i): return Wardrobe.ITEMS[i]["slot"] == slot and Garments.is_piece(i))
		most = maxi(most, by[slot].size())
	var out := []
	for i in most:
		if i % of == rest:
			var w := {}
			for slot: String in by:
				if not by[slot].is_empty():
					w[slot] = by[slot][(i + i / 6) % by[slot].size()]
			out.append(w)
	return out


## [pior crescimento, onde, arestas acima de LONG, {animacao: quantas passaram do limite}]
func look(worn: Dictionary, limit: float, body := Samurai.MODEL) -> Array:
	var s := Samurai.new()
	s.model_path = body
	root.add_child(s)
	if body == Samurai.MODEL:
		Garments.dress(s, worn)
	var worn_on := s.find_children("*", "MeshInstance3D", true, false).filter(func(m): return m.skin != null and m.visible)
	var mi: MeshInstance3D = worn_on[0]
	var sk: Skeleton3D = mi.get_node(mi.skeleton)
	var cand := []
	for m: MeshInstance3D in worn_on:
		for i in m.mesh.get_surface_count():
			if m != mi or i != 1:  # a cabeca e sempre a mesma
				cand.append_array(edges(m.mesh.surface_get_arrays(i), String(m.name) + str(i)))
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
				for p: Array in [c[1], c[2]]:
					var o := Vector3.ZERO
					for k: Array in p[1]:
						o += (pose[k[0]] * (p[0] as Vector3)) * (k[1] as float)
					e.append(o)
				var g: float = (e[0] as Vector3).distance_to(e[1]) - (c[1][0] as Vector3).distance_to(c[2][0])
				if g > worst:
					worst = g
					where = "%s %.0f%% em %s perto de %s" % [an, t * 100, c[3], (c[1][0] as Vector3).snappedf(0.01)]
				if g > LONG:
					many += 1
				if g > limit:
					bad[an] = bad.get(an, 0) + 1
	s.free()
	if hand < 0 or moved < 0.3:
		print("FALHOU: as animacoes nao mexeram o corpo")
		fails += 1
	print(" ".join(worn.values()), ": mao andou ate %.2f m entre poses" % moved)
	return [worst, where, many, bad]


## As arestas que mais podem esticar: as pontas seguem ossos diferentes.
func edges(arr: Array, from: String) -> Array:
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var ix: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
	var bn: PackedInt32Array = arr[Mesh.ARRAY_BONES]
	var w: PackedFloat32Array = arr[Mesh.ARRAY_WEIGHTS]
	var n := bn.size() / v.size()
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
	var end := func(p: int) -> Array:
		var held := []
		for k in n:
			if w[p * n + k] > 0.0:
				held.append([bn[p * n + k], w[p * n + k]])
		return [v[p], held]
	return cand.map(func(c: Array) -> Array: return [c[0], end.call(c[1]), end.call(c[2]), from])
