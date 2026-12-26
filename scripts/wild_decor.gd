class_name WildDecor
extends VillageDecor
## O que fica fora das ruas: o pasto no alto do paredao e a mata da outra margem.
## Capim, samambaia, cogumelo e junco repetem a mesma malha muitas vezes, em
## quadras que somem de longe, para nao pesar no celular.

const WOOL := Color(0.8, 0.75, 0.64, 1.0)
const FACE := Color(0.13, 0.11, 0.1, 1.0)
const BARK := Color(0.25, 0.18, 0.12, 0.6)
const CUT := Color(0.66, 0.5, 0.3, 1.0)
const HAYSTACK := Color(0.82, 0.66, 0.28, 0.6)
const RUIN_STONE := Color(0.56, 0.54, 0.48, 0.5)
const SHROOM := [Color(0.62, 0.14, 0.09, 1.0), Color(0.55, 0.36, 0.2, 1.0), Color(0.78, 0.72, 0.58, 1.0)]
## A trilha da outra margem (x, z).
const TRAIL := [Vector2(0, 66), Vector2(2, 78), Vector2(22, 88), Vector2(60, 92), Vector2(110, 86)]

var _spread := {}  # "planta/quadra" -> transformacoes
var _plants := {}  # planta -> [malha, distancia em que some]


func setup(map: Abrigo) -> void:
	_begin(map, "Pasto e mata", 977)
	_make_plants()
	_pasture_life()
	_old_oak()
	_woodcutter(Vector2(34, 104))
	_chapel_ruin(Vector2(-30, 90))
	_lost_cart(Vector2(82, 102))
	_wayside(Vector2(12, 89))
	_undergrowth()
	_riverside()
	_tall_grass()
	_sow_all()
	_flush()


# ------------------------------------------------------------------ plantas repetidas

func _make_plants() -> void:
	var k := MeshKit.new()
	for i in 8:  # samambaia: folhas em arco saindo do meio
		var a := TAU * i / 8.0 + rnd.randf() * 0.5
		var out := Vector3(cos(a), 0, sin(a))
		var side := out.cross(Vector3.UP)
		var long := rnd.randf_range(0.55, 0.8)
		var green := Color(0.2, 0.35, 0.12, 1.0).lightened(rnd.randf_range(0.0, 0.2))
		var mid := out * long * 0.55 + Vector3.UP * long * 0.62
		var tip := out * long * 1.15 + Vector3.UP * long * 0.34
		for f: float in [1.0, -1.0]:
			var up := Vector3.UP * f
			k.tri(Vector3.ZERO, mid + side * 0.15, mid - side * 0.15, up, green.darkened(0.15 if f > 0.0 else 0.35))
			k.tri(mid + side * 0.15, tip, mid - side * 0.15, up, green if f > 0.0 else green.darkened(0.3))
	_plants["samambaia"] = [k.mesh(), 48.0]
	k = MeshKit.new()
	for i in 46:  # moita
		var d := Vector3(rnd.randf_range(-1, 1), rnd.randf_range(-0.3, 1), rnd.randf_range(-1, 1)).normalized()
		_leaf(k, d * rnd.randf_range(0.35, 0.65) + Vector3.UP * 0.4, d, 0.2, Color(0.19, 0.31, 0.12, 1.0).lightened(rnd.randf_range(0.0, 0.22)))
	_plants["moita"] = [k.mesh(), 60.0]
	k = MeshKit.new()
	for i in 14:  # touceira de capim alto
		var a := rnd.randf() * TAU
		var o := Vector3(cos(a), 0, sin(a))
		var tip := o * rnd.randf_range(0.15, 0.45) + Vector3.UP * rnd.randf_range(0.35, 0.75)
		var w := o.cross(Vector3.UP) * 0.035
		var col := Color(0.34, 0.42, 0.17, 1.0).lerp(Color(0.66, 0.56, 0.27, 1.0), rnd.randf())
		for f: float in [1.0, -1.0]:
			k.tri(o * 0.08 - w, o * 0.08 + w, tip, o * f + Vector3.UP * 0.4, col)
	_plants["capim"] = [k.mesh(), 45.0]
	k = MeshKit.new()
	for i in 14:  # capim alto, onde da para se esconder dos bichos
		var a := rnd.randf() * TAU
		var o := Vector3(cos(a), 0, sin(a))
		var foot := o * rnd.randf_range(0.05, 0.38)
		var tip := foot + o * rnd.randf_range(0.1, 0.42) + Vector3.UP * rnd.randf_range(0.75, 1.2)
		var w := o.cross(Vector3.UP) * 0.034
		var col := Color(0.40, 0.47, 0.20, 1.0).lerp(Color(0.74, 0.65, 0.36, 1.0), rnd.randf())
		var mid := foot.lerp(tip, 0.55) + Vector3.UP * 0.12
		for f: float in [1.0, -1.0]:
			k.tri(foot - w, foot + w, mid, o * f * 0.5 + Vector3.UP, col.darkened(0.14))
			k.tri(mid - w * 0.7, mid + w * 0.7, tip, o * f * 0.5 + Vector3.UP, col)
	_plants["capinzal"] = [k.mesh(), 62.0]
	var blooms := [Color(0.86, 0.84, 0.76, 1.0), Color(0.88, 0.66, 0.14, 1.0), Color(0.62, 0.16, 0.16, 1.0), Color(0.46, 0.3, 0.62, 1.0)]
	for n in 4:
		k = MeshKit.new()
		for i in 7:
			var p := Vector3(rnd.randf_range(-0.4, 0.4), rnd.randf_range(0.2, 0.42), rnd.randf_range(-0.4, 0.4))
			k.box(Vector3(0.018, p.y, 0.018), Vector3(p.x, p.y / 2.0, p.z), Color(0.24, 0.36, 0.14, 1.0))
			_leaf(k, p, Vector3(rnd.randf_range(-0.2, 0.2), 1.0, rnd.randf_range(-0.2, 0.2)).normalized(), 0.075, blooms[n])
			k.box(Vector3(0.035, 0.03, 0.035), p + Vector3.UP * 0.012, Color(0.6, 0.45, 0.1, 1.0))
		_plants["flor%d" % n] = [k.mesh(), 40.0]
	for n in 3:
		k = MeshKit.new()
		for i in 5:  # ninho de cogumelos
			var p := Vector3(rnd.randf_range(-0.3, 0.3), 0, rnd.randf_range(-0.3, 0.3))
			var s := rnd.randf_range(0.6, 1.3)
			k.cone(0.03 * s, 0.022 * s, 0.13 * s, p, Color(0.8, 0.75, 0.62, 1.0), 6)
			k.cone(0.11 * s, 0.015 * s, 0.075 * s, p + Vector3.UP * 0.12 * s, SHROOM[n], 8)
		_plants["cogumelo%d" % n] = [k.mesh(), 32.0]
	k = MeshKit.new()
	for i in 9:  # junco com espiga
		var p := Vector3(rnd.randf_range(-0.35, 0.35), 0, rnd.randf_range(-0.35, 0.35))
		var h := rnd.randf_range(0.9, 1.7)
		rod(k, p, p + Vector3(p.x * 0.3, h, p.z * 0.3), 0.022, Color(0.3, 0.42, 0.18, 1.0))
		if i % 3 == 0:
			k.cone(0.045, 0.045, 0.24, p + Vector3(p.x * 0.3, h - 0.2, p.z * 0.3), Color(0.33, 0.2, 0.1, 1.0), 6)
		var tip := p + Vector3(rnd.randf_range(-0.5, 0.5), h * 0.7, rnd.randf_range(-0.5, 0.5))
		for f: float in [1.0, -1.0]:
			k.tri(p + Vector3(-0.03, 0, 0), p + Vector3(0.03, 0, 0), tip, Vector3(0, 0, f), Color(0.36, 0.46, 0.2, 1.0))
	_plants["junco"] = [k.mesh(), 70.0]


func sow(kind: String, p: Vector3, s: float) -> void:
	if Vector2(p.x, p.z).distance_to(Fresta.AT) < 3.4:  # nada nasce dentro do portal
		rnd.randf()  # gasta o mesmo sorteio: o resto nao muda
		return
	var key := "%s/%d/%d" % [kind, floori(p.x / 32.0), floori(p.z / 32.0)]
	if not _spread.has(key):
		_spread[key] = []
	_spread[key].append(Transform3D(Basis(Vector3.UP, rnd.randf() * TAU) * Basis.from_scale(Vector3.ONE * s), p))


func _sow_all() -> void:
	var mat := MapMaterials.village(MapMaterials.build())
	for key: String in _spread:
		var plant: Array = _plants[key.get_slice("/", 0)]
		var list: Array = _spread[key]
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = plant[0]
		mm.instance_count = list.size()
		var mid := Vector3.ZERO
		for t: Transform3D in list:
			mid += t.origin
		mid /= list.size()
		for i in list.size():
			var t: Transform3D = list[i]
			t.origin -= mid
			mm.set_instance_transform(i, t)
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = mm
		mi.position = mid
		mi.material_override = mat
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.visibility_range_end = plant[1] + 16.0
		add_child(mi)
	_spread.clear()


## Longe de trilha e de construcao (para nada nascer no caminho).
func _open(x: float, z: float, gap: float) -> bool:
	return v._road_dist(x, z).x > gap and not blocked(_on_ground(x, z), 0.3)


# ------------------------------------------------------------------ pecas do campo

func sheep(p: Vector3, yaw: float, grazing: bool) -> void:
	var k := _kit(p.x, p.z)
	k.xf = Transform3D(Basis(Vector3.UP, yaw), p)
	var wool := WOOL.darkened(rnd.randf_range(0.0, 0.12))
	ball(k, Vector3(0, 0.62, 0), 0.34, wool, 1.0, 9)
	ball(k, Vector3(0, 0.64, 0.24), 0.28, wool.lightened(0.05), 1.0, 8)
	ball(k, Vector3(0, 0.62, -0.26), 0.3, wool.darkened(0.05), 1.0, 8)
	for i in 5:
		ball(k, Vector3(rnd.randf_range(-0.2, 0.2), rnd.randf_range(0.7, 0.86), rnd.randf_range(-0.3, 0.3)), 0.13, wool, 0.9, 6)
	var head := Vector3(0, 0.34, 0.66) if grazing else Vector3(0, 0.92, 0.6)
	rod(k, Vector3(0, 0.66, 0.34), head, 0.17, FACE)
	ball(k, head + Vector3(0, 0, 0.06), 0.13, FACE, 1.0, 7)
	k.box(Vector3(0.1, 0.09, 0.14), head + Vector3(0, -0.04, 0.17), FACE.lightened(0.08))
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.13, 0.045, 0.07), head + Vector3(s * 0.15, 0.06, 0.02), FACE, 0.0, s * -0.4)
		for z: float in [-0.24, 0.22]:
			k.box(Vector3(0.08, 0.42, 0.08), Vector3(s * 0.17, 0.21, z), FACE)
	k.xf = Transform3D.IDENTITY
	v._solid_round(p, 0.34, 0.9)
	_note("ovelha", p)


## Meda de feno em volta de um pau.
func haystack(p: Vector3, s: float) -> void:
	var k := _kit(p.x, p.z)
	k.cone(1.15 * s, 1.35 * s, 0.7 * s, p, HAYSTACK.darkened(0.14), 12)
	k.cone(1.35 * s, 0.85 * s, 0.9 * s, p + Vector3.UP * 0.7 * s, HAYSTACK, 12)
	k.cone(0.85 * s, 0.1 * s, 1.1 * s, p + Vector3.UP * 1.6 * s, HAYSTACK.darkened(0.06), 12)
	k.cone(0.07, 0.04, 0.8, p + Vector3.UP * 2.6 * s, WOOD, 6)
	straw(k, p, 1.7 * s, 70)
	v._solid_round(p, 1.15 * s, 2.2 * s)
	_note("meda", p)


## Fogueira com pedras, panela num tripe e fumaca.
func campfire(p: Vector3, pot_on: bool) -> void:
	var k := _kit(p.x, p.z)
	for i in 9:
		var a := TAU * i / 9.0
		stone_bit(p + Vector3(cos(a), 0, sin(a)) * 0.55, 0.17)
	for i in 4:
		var a := TAU * i / 4.0 + 0.4
		rod(k, p + Vector3(cos(a) * 0.42, 0.06, sin(a) * 0.42), p + Vector3(0, 0.24, 0), 0.1, BARK.darkened(0.4))
	v.lamps.append([p + Vector3.UP * 0.4, 0.8])
	var hot := _fire(p)
	for i in 6:
		var a := i * 2.4
		ball(hot, p + Vector3(cos(a) * 0.16, 0.1, sin(a) * 0.16), 0.09, Color.WHITE, 0.5, 5)
		hot.cone(0.09, 0.0, rnd.randf_range(0.2, 0.55), p + Vector3(cos(a) * 0.1, 0.1, sin(a) * 0.1), Color.WHITE, 5)
	if pot_on:
		for i in 3:
			var a := TAU * i / 3.0
			rod(k, p + Vector3(cos(a) * 0.75, 0, sin(a) * 0.75), p + Vector3(0, 1.5, 0), 0.06, WOOD)
		rod(k, p + Vector3(0, 1.45, 0), p + Vector3(0, 0.82, 0), 0.02, IRON)
		k.cone(0.14, 0.23, 0.18, p + Vector3.UP * 0.5, IRON, 10)
		k.cone(0.23, 0.18, 0.14, p + Vector3.UP * 0.68, IRON, 10)
	smoke(p + Vector3.UP * 0.8, 0.7)
	v._solid_round(p, 0.6, 0.6)
	_note("fogueira", p)


## Tronco deitado com as pontas cortadas e musgo.
func log_on(p: Vector3, yaw: float, long: float, r: float, mossy := true) -> void:
	var k := _kit(p.x, p.z)
	var turn := Basis(Vector3.UP, yaw)
	k.xf = Transform3D(turn * Basis(Vector3.RIGHT, PI / 2), p + Vector3.UP * r * 0.8 - turn * Vector3(0, 0, long / 2.0))
	k.cone(r, r * 0.86, long, Vector3.ZERO, BARK, 9)
	k.cone(r * 0.8, r * 0.8, 0.012, Vector3.DOWN * 0.012, CUT, 9)
	k.cone(r * 0.68, r * 0.68, 0.012, Vector3.UP * long, CUT, 9)
	k.xf = Transform3D.IDENTITY
	for i in (int(long * 4.0) if mossy else 0):
		var q: Vector3 = p + turn * Vector3(rnd.randf_range(-r * 0.5, r * 0.5), r * 1.72, rnd.randf_range(-long * 0.45, long * 0.45))
		_leaf(k, q, Vector3(rnd.randf_range(-0.3, 0.3), 1.0, rnd.randf_range(-0.3, 0.3)).normalized(), rnd.randf_range(0.07, 0.15), MOSS.lightened(rnd.randf_range(0.0, 0.2)))


func stump(p: Vector3, r: float, axe := false) -> void:
	var k := _kit(p.x, p.z)
	k.cone(r * 1.35, r, 0.2, p - Vector3.UP * 0.06, BARK.darkened(0.15), 9)
	k.cone(r, r * 0.92, 0.45, p + Vector3.UP * 0.13, BARK, 9)
	k.cone(r * 0.82, r * 0.82, 0.014, p + Vector3.UP * 0.58, CUT, 9)
	if axe:
		rod(k, p + Vector3(0.05, 0.62, 0), p + Vector3(0.55, 1.05, 0.1), 0.055, WOOD.lightened(0.2))
		k.box(Vector3(0.11, 0.24, 0.05), p + Vector3(0.06, 0.66, 0), STEEL, 0.0, -0.75)
	v._solid_round(p, r, 0.6)


## Pedra grande com musgo por cima.
func boulder(p: Vector3, r: float) -> void:
	var k := _kit(p.x, p.z)
	var col := Color(0.6, 0.56, 0.48, 0.2).darkened(rnd.randf_range(0.0, 0.2))
	var yaw := rnd.randf() * TAU
	k.cone(r, r * 1.08, r * 0.45, p - Vector3.UP * r * 0.15, col.darkened(0.1), 7, yaw)
	k.cone(r * 1.08, r * rnd.randf_range(0.4, 0.65), r * rnd.randf_range(0.5, 0.85), p + Vector3.UP * r * 0.3, col, 7, yaw)
	for i in int(r * 34.0):
		var a := rnd.randf() * TAU
		var f := sqrt(rnd.randf()) * r * 0.6
		_leaf(k, p + Vector3(cos(a) * f, r * 0.98, sin(a) * f), Vector3(cos(a) * 0.3, 1.0, sin(a) * 0.3).normalized(), rnd.randf_range(0.09, 0.18), MOSS.lightened(rnd.randf_range(0.0, 0.18)))
	v._solid_round(p, r * 0.92, r * 0.95)
	_note("pedra", p)


## Cerca de mouroes e duas reguas, seguindo os pontos.
func fence(pts: Array) -> void:
	for i in pts.size() - 1:
		var a: Vector2 = pts[i]
		var b: Vector2 = pts[i + 1]
		var n := maxi(1, roundi(a.distance_to(b) / 2.4))
		for j in n:
			var p := _on_ground(lerpf(a.x, b.x, float(j) / n), lerpf(a.y, b.y, float(j) / n))
			var q := _on_ground(lerpf(a.x, b.x, float(j + 1) / n), lerpf(a.y, b.y, float(j + 1) / n))
			var k := _kit(p.x, p.z)
			k.box(Vector3(0.18, 1.25, 0.18), p + Vector3.UP * 0.55, WOOD.darkened(0.15), rnd.randf_range(-0.2, 0.2))
			for y: float in [0.45, 0.92]:
				rod(k, p + Vector3.UP * y, q + Vector3.UP * (y + rnd.randf_range(-0.05, 0.05)), 0.09, WOOD)
			v._solid(Transform3D.IDENTITY, Vector3(0.2, 1.2, p.distance_to(q)), (p + q) / 2.0 + Vector3.UP * 0.55, atan2(q.x - p.x, q.z - p.z))
		var last := _on_ground(b.x, b.y)
		_kit(last.x, last.z).box(Vector3(0.18, 1.25, 0.18), last + Vector3.UP * 0.55, WOOD.darkened(0.15))


# ------------------------------------------------------------------ pasto

func _pasture_life() -> void:
	# curral das ovelhas, com a porteira do lado da cabana
	fence([Vector2(27, -131), Vector2(27, -127), Vector2(43, -126), Vector2(44, -143), Vector2(28, -144), Vector2(27, -135)])
	for e: Array in [[31.0, -130.0, 0.4, false], [35.5, -131.5, 2.1, true], [40.0, -129.5, -1.0, true], [32.0, -137.0, 3.0, true], [38.0, -136.0, -2.3, false],
			[41.0, -140.0, 1.2, true], [34.0, -141.0, -0.4, false], [30.5, -133.5, 1.8, true],
			# soltas no pasto
			[-2.0, -120.0, 0.9, true], [2.0, -123.5, -2.0, true], [-7.0, -124.0, 2.6, false], [52.0, -136.0, -0.8, true], [56.0, -131.0, 1.5, true]]:
		sheep(_on_ground(e[0], e[1]), e[2], e[3])
	var trough := _on_ground(36.0, -142.4)
	var k := _kit(trough.x, trough.z)
	k.box(Vector3(2.2, 0.4, 0.7), trough + Vector3.UP * 0.24, WOOD.darkened(0.25))
	k.box(Vector3(2.0, 0.03, 0.52), trough + Vector3.UP * 0.45, Color(0.1, 0.18, 0.2, 1.0))
	v._solid(Transform3D.IDENTITY, Vector3(2.2, 0.5, 0.7), trough + Vector3.UP * 0.25)
	for e: Array in [[25.0, -146.0, 1.0], [30.0, -147.5, 0.85], [20.5, -145.0, 0.75]]:
		haystack(_on_ground(e[0], e[1]), e[2])
	# fogueira do pastor com troncos para sentar
	var fire := _on_ground(3.0, -127.0)
	campfire(fire, true)
	log_on(_on_ground(3.0, -129.3), PI / 2, 2.2, 0.24)
	log_on(_on_ground(0.6, -126.6), 0.2, 1.8, 0.22)
	stump(_on_ground(5.4, -126.4), 0.3)
	# horta com espantalho
	for row in 6:
		for i in 9:
			var p := _on_ground(-9.0 + i * 0.95, -136.5 - row * 1.05)
			var bed := _kit(p.x, p.z)
			bed.box(Vector3(0.98, 0.09, 0.62), p + Vector3.UP * 0.035, Color(0.26, 0.18, 0.1, 0.1))
			if row % 2 == 0:
				bush(p + Vector3.UP * 0.03, rnd.randf_range(0.2, 0.28), 14)
			else:
				ball(bed, p + Vector3.UP * 0.2, 0.17, Color(0.36, 0.5, 0.24, 1.0), 0.8, 8)
	fence([Vector2(-10.5, -135.3), Vector2(0.5, -135.3)])
	_scarecrow(_on_ground(-4.5, -139.2))
	# colmeias de palha num banco
	var comb := _on_ground(47.0, -124.0)
	k = _kit(comb.x, comb.z)
	k.box(Vector3(4.6, 0.12, 0.7), comb + Vector3.UP * 0.6, WOOD)
	for x: float in [-2.1, 0.0, 2.1]:
		k.box(Vector3(0.14, 0.6, 0.55), comb + Vector3(x, 0.3, 0), WOOD.darkened(0.2))
	for i in 5:
		var p := comb + Vector3(-1.8 + i * 0.9, 0.66, 0)
		for r in 4:
			k.cone(0.34 - r * 0.045, 0.3 - r * 0.06, 0.14, p + Vector3.UP * r * 0.13, HAYSTACK.darkened(0.08 + 0.1 * (r % 2)), 10)
		k.box(Vector3(0.09, 0.06, 0.03), p + Vector3(0, 0.07, 0.33), FACE)
	v._solid(Transform3D.IDENTITY, Vector3(4.6, 1.2, 0.7), comb + Vector3.UP * 0.6)
	# em volta da cabana
	var at: Transform3D = v.built["cabana"]
	woodpile(at * Vector3(-7.0, 0, 0.6), at.basis.get_euler().y - PI / 2)
	woodpile(at * Vector3(-7.0, 0, -1.6), at.basis.get_euler().y - PI / 2)
	bench(at * Vector3(2.8, 0.1, 5.0), at.basis.get_euler().y)
	_prop("r2_barril", Transform3D(at.basis, at * Vector3(5.9, 0.05, 5.0)))
	_prop("r2_barril", Transform3D(at.basis.scaled(Vector3.ONE * 0.85), at * Vector3(6.9, 0.05, 4.5)))
	lantern(at * Vector3(-0.6, 2.4, 6.5))
	lantern(at * Vector3(-3.8, 2.4, 6.5))
	wall_torch(at * Transform3D(Basis.IDENTITY, Vector3(-3.3, 1.8, 4.07)))
	handcart(_on_ground(-1.5 + 26.0, -122.0), 0.7)
	for x: float in [-4.6, -0.8, 1.8]:
		pot(at * Vector3(x, 0.1, 4.5), rnd.randf_range(1.0, 1.3), Color(0.7, 0.14, 0.2, 1.0))
	smoke(at * Vector3(4.9, 7.0, -4.4), 0.9)
	# cruz de pedra na beira do paredao, de frente para a vila
	var edge := _on_ground(-4.0, -(v.lip(-4.0) + 12.5))
	k = _kit(edge.x, edge.z)
	for i in 3:
		k.box(Vector3(2.0 - i * 0.5, 0.3, 2.0 - i * 0.5), edge + Vector3.UP * (0.1 + i * 0.3), RUIN_STONE.darkened(0.15 - i * 0.06))
	k.box(Vector3(0.36, 2.8, 0.36), edge + Vector3.UP * 2.3, RUIN_STONE)
	k.box(Vector3(1.5, 0.32, 0.32), edge + Vector3.UP * 3.05, RUIN_STONE)
	v._solid(Transform3D.IDENTITY, Vector3(1.6, 3.6, 1.6), edge + Vector3.UP * 1.6)
	crow(edge + Vector3(0.55, 3.22, 0), 0.6)
	crow(_on_ground(27.0, -131.0) + Vector3.UP * 1.2, -0.9)
	# pedras, capim e flores pelo campo
	for i in 46:
		var x := rnd.randf_range(-60.0, 95.0)
		var z := rnd.randf_range(-(v.lip(x) + 66.0), -(v.lip(x) + 13.0))
		if _open(x, z, 1.5) and not (x > -13.0 and x < 62.0 and z > -150.0 and z < -116.0) and Vector2(x + 24.0, z + 130.0).length() > 7.0:
			boulder(_on_ground(x, z), rnd.randf_range(0.3, 1.1))
	for patch in 420:
		var x := rnd.randf_range(-70.0, 105.0)
		var z := rnd.randf_range(-(v.lip(x) + 80.0), -(v.lip(x) + 10.0))
		var flower := "flor%d" % (patch % 3) if patch % 4 == 0 else ""
		for i in 6:
			var q := Vector2(x + rnd.randf_range(-2.0, 2.0), z + rnd.randf_range(-2.0, 2.0))
			if not _open(q.x, q.y, 0.3):
				continue
			if flower != "" and i < 4:
				sow(flower, _on_ground(q.x, q.y), rnd.randf_range(0.7, 1.1))
			else:
				sow("capim", _on_ground(q.x, q.y), rnd.randf_range(0.6, 1.15))


func _scarecrow(p: Vector3) -> void:
	var k := _kit(p.x, p.z)
	k.box(Vector3(0.12, 2.0, 0.12), p + Vector3.UP * 0.95, WOOD)
	k.box(Vector3(1.4, 0.09, 0.09), p + Vector3.UP * 1.45, WOOD)
	k.cone(0.34, 0.2, 0.7, p + Vector3.UP * 0.85, Color(0.34, 0.14, 0.1, 1.0), 9)
	for s: float in [-0.48, 0.48]:
		k.box(Vector3(0.5, 0.2, 0.2), p + Vector3(s, 1.43, 0), CLOTH.darkened(0.3))
		straw(k, p + Vector3(s * 1.55, 1.3, 0), 0.08, 10, 0.1)
	ball(k, p + Vector3.UP * 1.82, 0.2, CLOTH, 1.1, 8)
	k.cone(0.36, 0.36, 0.04, p + Vector3.UP * 1.98, BARK.darkened(0.3), 12)
	k.cone(0.2, 0.06, 0.28, p + Vector3.UP * 2.0, BARK.darkened(0.3), 10)
	v._solid_round(p, 0.25, 2.0)
	crow(p + Vector3(0.62, 1.52, 0), 1.3)


## Ao pe do carvalho gigante: raizes, oferendas e amuletos pendurados.
func _old_oak() -> void:
	var p := _on_ground(-24.0, -130.0)
	var k := _kit(p.x, p.z)
	for i in 9:
		var a := TAU * i / 9.0 + rnd.randf_range(-0.2, 0.2)
		var o := Vector3(cos(a), 0, sin(a))
		var mid := p + o * 2.3 + Vector3.UP * 0.35
		var end := _on_ground(p.x + o.x * rnd.randf_range(3.4, 4.8), p.z + o.z * rnd.randf_range(3.4, 4.8))
		rod(k, p + o * 1.0 + Vector3.UP * 1.1, mid, 0.5, BARK)
		rod(k, mid, end - Vector3.UP * 0.1, 0.3, BARK)
	for i in 14:
		var a := TAU * i / 14.0 + rnd.randf_range(-0.15, 0.15)
		var r := rnd.randf_range(2.6, 4.6)
		var top := p + Vector3(cos(a) * r, rnd.randf_range(5.6, 7.2), sin(a) * r)
		var end := top + Vector3.DOWN * rnd.randf_range(1.4, 3.2)
		rod(k, top, end, 0.025, ROPE.darkened(0.2))
		match i % 3:
			0:  # tira de pano
				k.box(Vector3(0.13, 0.62, 0.02), end + Vector3.DOWN * 0.3, Color(0.46, 0.07, 0.06, 1.0), rnd.randf() * TAU, rnd.randf_range(-0.2, 0.2))
			1:  # amuleto de gravetos
				for r2: float in [-0.8, 0.8, 0.0]:
					rod(k, end + Vector3(-cos(r2) * 0.22, -0.2 - sin(r2) * 0.22, 0), end + Vector3(cos(r2) * 0.22, -0.2 + sin(r2) * 0.22, 0), 0.035, BARK.lightened(0.25))
			_:  # sininho
				k.cone(0.09, 0.04, 0.14, end + Vector3.DOWN * 0.14, BRONZE, 8)
	# pedra de oferendas com velas
	var altar := _on_ground(-24.0, -126.2)
	k = _kit(altar.x, altar.z)
	for s: float in [-0.6, 0.6]:
		k.box(Vector3(0.36, 0.55, 0.6), altar + Vector3(s, 0.22, 0), RUIN_STONE.darkened(0.2))
	k.box(Vector3(1.8, 0.2, 0.85), altar + Vector3.UP * 0.58, RUIN_STONE)
	ball(k, altar + Vector3(0.1, 0.8, 0), 0.12, Color(0.72, 0.68, 0.58, 1.0), 0.9, 8)
	for s: float in [-0.06, 0.06]:
		k.box(Vector3(0.045, 0.045, 0.02), altar + Vector3(0.1 + s, 0.81, 0.12), FACE)
	for i in 7:
		var q := altar + Vector3(-0.75 + i * 0.25 + rnd.randf_range(-0.05, 0.05), 0.68, rnd.randf_range(-0.28, 0.28))
		if absf(q.x - altar.x - 0.1) < 0.18:
			continue
		var h := rnd.randf_range(0.1, 0.26)
		k.cone(0.035, 0.035, h, q, Color(0.82, 0.77, 0.62, 1.0), 6)
		_fire(altar).cone(0.022, 0.0, 0.08, q + Vector3.UP * h, Color.WHITE, 5)
	v._solid(Transform3D.IDENTITY, Vector3(1.8, 0.75, 0.85), altar + Vector3.UP * 0.37)
	bench(_on_ground(-19.5, -128.0), -1.1)
	bench(_on_ground(-28.5, -127.5), 1.0)
	for i in 40:
		var a := rnd.randf() * TAU
		var r := rnd.randf_range(1.9, 6.5)
		var q := _on_ground(p.x + cos(a) * r, p.z + sin(a) * r)
		sow("cogumelo%d" % (i % 3) if i % 3 == 0 else "capim", q, rnd.randf_range(0.7, 1.2))
	_note("carvalho", p)


# ------------------------------------------------------------------ mata

## Acampamento do lenhador: abrigo de galhos, toras empilhadas e fogueira.
func _woodcutter(c: Vector2) -> void:
	var p := _on_ground(c.x, c.y)
	campfire(p, true)
	# meia-agua de galhos, aberta para o fogo
	var back := _on_ground(c.x, c.y + 3.6)
	var k := _kit(back.x, back.z)
	for x: float in [-1.9, 1.9]:
		rod(k, back + Vector3(x, -0.2, -1.2), back + Vector3(x, 2.0, -1.2), 0.16, WOOD)
		rod(k, back + Vector3(x, 2.0, -1.2), back + Vector3(x, -0.1, 1.2), 0.14, WOOD)
	rod(k, back + Vector3(-2.2, 2.0, -1.2), back + Vector3(2.2, 2.0, -1.2), 0.15, WOOD)
	for i in 22:
		var x := -2.0 + i * 0.19
		rod(k, back + Vector3(x, 2.05, -1.25), back + Vector3(x + rnd.randf_range(-0.1, 0.1), 0.0, 1.3), rnd.randf_range(0.11, 0.17), BARK.lightened(rnd.randf_range(0.0, 0.18)))
	straw(k, back + Vector3(0, 0.02, -0.2), 1.3, 90)
	v._solid(Transform3D.IDENTITY, Vector3(4.2, 1.2, 1.2), back + Vector3(0, 0.6, 0.7))
	sack(back + Vector3(-1.2, 0, -0.3), 1.1)
	sack(back + Vector3(-0.7, 0, 0.1), 0.9, 0.1)
	_prop("r2_caixa_carga", Transform3D(Basis(Vector3.UP, 0.3), back + Vector3(1.1, 0, -0.2)))
	# pilha de toras
	for row in 3:
		for i in 4 - row:
			var q := _on_ground(c.x - 4.6, c.y - 0.6 + i * 0.52 + row * 0.26)
			log_on(q + Vector3.UP * row * 0.43, PI / 2, 2.8, 0.25, false)
	v._solid(Transform3D.IDENTITY, Vector3(2.8, 1.2, 2.2), _on_ground(c.x - 4.6, c.y + 0.2) + Vector3.UP * 0.6)
	stump(_on_ground(c.x + 2.6, c.y - 0.6), 0.34, true)
	stump(_on_ground(c.x + 4.6, c.y + 2.0), 0.28)
	stump(_on_ground(c.x + 5.4, c.y - 2.4), 0.4)
	log_on(_on_ground(c.x + 1.6, c.y - 2.6), 1.2, 2.0, 0.22)
	for i in 180:
		var q := _on_ground(c.x + rnd.randf_range(-4.0, 5.0), c.y + rnd.randf_range(-3.0, 3.0))
		_leaf(_kit(q.x, q.z), q + Vector3.UP * 0.03, Vector3(rnd.randf_range(-0.3, 0.3), 1, rnd.randf_range(-0.3, 0.3)).normalized(), rnd.randf_range(0.04, 0.1), CUT.darkened(rnd.randf_range(0.0, 0.3)))
	_note("acampamento", p)


## Capela em ruinas: paredes quebradas, um arco, lapides e hera.
func _chapel_ruin(c: Vector2) -> void:
	var p := _on_ground(c.x, c.y)
	var turn := Basis(Vector3.UP, 0.25)
	# fileiras de paredes: [de, ate, alturas em cada ponta]
	for w: Array in [[Vector2(-4, -3), Vector2(-4, 4), 3.4, 1.4], [Vector2(-4, 4), Vector2(1, 4), 2.6, 0.8], [Vector2(4, 4), Vector2(4, -1), 0.7, 2.2], [Vector2(-4, -3), Vector2(-1.7, -3), 4.2, 3.4], [Vector2(1.7, -3), Vector2(4, -3), 3.2, 1.0]]:
		var a: Vector2 = w[0]
		var b: Vector2 = w[1]
		var n := roundi(a.distance_to(b) / 0.75)
		var wa: Vector3 = turn * Vector3(a.x, 0, a.y)
		var wb: Vector3 = turn * Vector3(b.x, 0, b.y)
		var yaw := atan2(wb.x - wa.x, wb.z - wa.z)
		for i in n:
			var q := p + wa.lerp(wb, (i + 0.5) / n)
			q.y = v.ground(q.x, q.z)
			var high := lerpf(w[2], w[3], (i + 0.5) / n) + rnd.randf_range(-0.35, 0.35)
			var k := _kit(q.x, q.z)
			var y := -0.2
			while y < high:
				k.box(Vector3(0.6 + rnd.randf_range(-0.06, 0.08), 0.36, a.distance_to(b) / n + rnd.randf_range(-0.04, 0.04)), q + Vector3.UP * (y + 0.18), RUIN_STONE.darkened(rnd.randf_range(0.0, 0.22)), yaw + rnd.randf_range(-0.04, 0.04))
				y += 0.36
			v._solid(Transform3D.IDENTITY, Vector3(0.6, high + 0.2, a.distance_to(b) / n), q + Vector3.UP * (high / 2.0), yaw)
	# o arco da porta, ainda em pe
	var front := Transform3D(turn, p + turn * Vector3(0, 0, -3))
	var k := _kit(p.x, p.z)
	k.xf = front
	for i in 13:
		var t := PI * i / 12.0
		k.box(Vector3(0.55, 0.42, 0.66), Vector3(-cos(t) * 1.7, 2.7 + sin(t) * 1.5, 0), RUIN_STONE.darkened(0.1 * (i % 2)), 0.0, atan2(cos(t) * 1.5, sin(t) * 1.7))
	for s: float in [-1.7, 1.7]:
		k.box(Vector3(0.7, 3.0, 0.7), Vector3(s, 1.3, 0), RUIN_STONE)
	k.box(Vector3(0.2, 0.9, 0.2), Vector3(0, 4.8, 0), RUIN_STONE)
	k.box(Vector3(0.66, 0.2, 0.2), Vector3(0, 4.95, 0), RUIN_STONE)
	k.xf = Transform3D.IDENTITY
	for s: float in [-1.7, 1.7]:
		v._solid(front, Vector3(0.7, 3.0, 0.7), Vector3(s, 1.3, 0))
	ivy(front * Vector3(-1.7, 3.3, -0.36), -turn.z, 0.9, 2.6)
	ivy(p + turn * Vector3(-4.34, 3.0, 0), -turn.x, 3.0, 2.6)
	ivy(p + turn * Vector3(-2.8, 3.8, -3.34), -turn.z, 1.6, 3.0)
	# pedra do altar, velas, blocos caidos e lapides
	var altar := p + turn * Vector3(0, 0, 2.6)
	altar.y = v.ground(altar.x, altar.z)
	shrine(altar, 0.25 + PI)
	for i in 34:
		var q := p + turn * Vector3(rnd.randf_range(-5.6, 5.6), 0, rnd.randf_range(-5.0, 5.4))
		if Vector2(q.x - p.x, q.z - p.z).length() < 2.0:
			continue
		q.y = v.ground(q.x, q.z)
		var bk := _kit(q.x, q.z)
		bk.box(Vector3(rnd.randf_range(0.25, 0.7), rnd.randf_range(0.18, 0.34), rnd.randf_range(0.2, 0.45)), q + Vector3.UP * 0.08, RUIN_STONE.darkened(rnd.randf_range(0.0, 0.25)), rnd.randf() * TAU, rnd.randf_range(-0.3, 0.3))
	for i in 8:
		var q := p + turn * Vector3(5.8 + (i % 2) * 1.5, 0, -2.5 + (i / 2) * 1.6)
		q.y = v.ground(q.x, q.z)
		grave(q, 0.25 + PI / 2 + rnd.randf_range(-0.2, 0.2), i)
	for i in 60:
		var q := _on_ground(c.x + rnd.randf_range(-6.0, 8.0), c.y + rnd.randf_range(-5.5, 6.0))
		sow("samambaia" if i % 3 == 0 else "capim", q, rnd.randf_range(0.6, 1.0))
	crow(front * Vector3(1.7, 2.85, 0), 2.4)
	_note("ruina", p)


## Carroca abandonada, com a carga espalhada.
func _lost_cart(c: Vector2) -> void:
	var p := _on_ground(c.x, c.y)
	var k := _kit(p.x, p.z)
	var tip := Transform3D(Basis(Vector3.UP, 0.8) * Basis(Vector3.BACK, 0.34), p + Vector3.UP * 0.05)
	k.xf = tip
	k.box(Vector3(1.5, 0.12, 2.6), Vector3(0, 0.62, 0), WOOD)
	for s: float in [-0.75, 0.75]:
		k.box(Vector3(0.08, 0.5, 2.6), Vector3(s, 0.9, 0), WOOD.darkened(0.12))
		k.box(Vector3(0.09, 0.09, 1.7), Vector3(s * 0.7, 0.5, 2.0), WOOD)
	k.box(Vector3(1.5, 0.5, 0.08), Vector3(0, 0.9, -1.3), WOOD.darkened(0.12))
	k.xf = tip * Transform3D(Basis(Vector3.UP, PI / 2), Vector3(0.92, 0.6, -0.2))
	cart_wheel(k, Vector3.ZERO, 0.66)
	k.xf = Transform3D(Basis(Vector3.RIGHT, -PI / 2 + 0.1), p + Vector3(-2.2, 0.12, 0.9))
	cart_wheel(k, Vector3.ZERO, 0.66)
	k.xf = Transform3D.IDENTITY
	v._solid(Transform3D(Basis(Vector3.UP, 0.8), p), Vector3(1.7, 1.3, 2.7), Vector3(0, 0.65, 0))
	for e: Array in [[1.8, 0.6, 0.0], [2.3, -0.3, 0.6], [1.4, -1.7, 1.4]]:
		_prop("r2_caixa_carga", Transform3D(Basis(Vector3.UP, e[2]) * Basis(Vector3.BACK, rnd.randf_range(-0.2, 0.2)), _on_ground(c.x + e[0], c.y + e[1])))
	_prop("r2_barril", Transform3D(Basis(Vector3.UP, 1.1) * Basis(Vector3.RIGHT, PI / 2), _on_ground(c.x - 1.3, c.y - 2.0) + Vector3.UP * 0.3))
	sack(_on_ground(c.x + 0.6, c.y - 1.9), 1.0, 0.5)
	sack(_on_ground(c.x + 1.0, c.y - 2.4), 0.85, -0.3)
	for i in 7:  # flechas cravadas: houve luta
		var q := p + Vector3(rnd.randf_range(-3.0, 3.0), 0, rnd.randf_range(-3.0, 2.5))
		q.y = v.ground(q.x, q.z)
		var lean := Vector3(rnd.randf_range(-0.2, 0.2), rnd.randf_range(0.4, 0.62), rnd.randf_range(0.1, 0.35))
		rod(k, q, q + lean, 0.022, WOOD)
		k.box(Vector3(0.09, 0.1, 0.012), q + lean, Color(0.42, 0.07, 0.07, 1.0), atan2(lean.x, lean.z))
	crow(tip * Vector3(0.75, 1.2, -1.0), 0.3)
	crow(_on_ground(c.x - 0.4, c.y - 2.8), -1.2)
	_note("carroca", p)


## Cruz de caminho: oratorio com pedras empilhadas e velas.
func _wayside(c: Vector2) -> void:
	var p := _on_ground(c.x, c.y)
	shrine(p, atan2(20.0 - c.x, 80.0 - c.y))
	for n in 3:
		var q := _on_ground(c.x - 1.8 + n * 0.3, c.y + 1.4 - n * 1.3)
		var k := _kit(q.x, q.z)
		var y := 0.0
		for i in 4:
			var r := 0.3 - i * 0.055
			k.cone(r, r * 0.7, r * 0.7, q + Vector3.UP * y, RUIN_STONE.darkened(rnd.randf_range(0.0, 0.2)), 7, rnd.randf() * TAU)
			y += r * 0.66


func _undergrowth() -> void:
	# junto da trilha, mais cheio
	for i in TRAIL.size() - 1:
		var a: Vector2 = TRAIL[i]
		var b: Vector2 = TRAIL[i + 1]
		var side := (b - a).orthogonal().normalized()
		var u := 0.0
		while u < a.distance_to(b):
			var q := a.move_toward(b, u)
			u += 0.55
			for s: float in [1.0, -1.0]:
				var o := q + side * s * rnd.randf_range(2.3, 5.0)
				if not _open(o.x, o.y, 0.5):
					continue
				var dice := rnd.randf()
				if dice < 0.5:
					sow("capim", _on_ground(o.x, o.y), rnd.randf_range(0.55, 1.0))
				elif dice < 0.8:
					sow("samambaia", _on_ground(o.x, o.y), rnd.randf_range(0.6, 1.05))
				elif dice < 0.88:
					sow("flor%d" % rnd.randi_range(0, 3), _on_ground(o.x, o.y), rnd.randf_range(0.7, 1.1))
				elif dice < 0.93:
					sow("cogumelo%d" % rnd.randi_range(0, 2), _on_ground(o.x, o.y), rnd.randf_range(0.8, 1.4))
	# pelo resto da mata, em moitas
	for patch in 620:
		var x := rnd.randf_range(-82.0, 138.0)
		var z := rnd.randf_range(68.0, 132.0) - Abrigo.shore(x)
		var kind := "samambaia" if patch % 5 < 3 else ("moita" if patch % 5 == 3 else "capim")
		for i in (2 if kind == "moita" else 6):
			var q := Vector2(x + rnd.randf_range(-2.2, 2.2), z + rnd.randf_range(-2.2, 2.2))
			if _open(q.x, q.y, 1.0):
				sow(kind, _on_ground(q.x, q.y), rnd.randf_range(0.7, 1.3))
		if patch % 7 == 0 and _open(x, z, 1.0):
			sow("cogumelo%d" % (patch % 3), _on_ground(x, z), rnd.randf_range(1.0, 1.5))
	# troncos caidos, tocos e pedras com musgo, longe da trilha
	var n := 0
	while n < 74:
		var x := rnd.randf_range(-76.0, 130.0)
		var z := rnd.randf_range(70.0, 112.0) - Abrigo.shore(x)
		if not _open(x, z, 2.6):
			continue
		n += 1
		match n % 3:
			0:
				log_on(_on_ground(x, z), rnd.randf() * PI, rnd.randf_range(2.0, 3.6), rnd.randf_range(0.2, 0.36))
				v._solid_round(_on_ground(x, z), 0.4, 0.6)
				for i in 4:
					sow("cogumelo%d" % (n % 3), _on_ground(x + rnd.randf_range(-1.2, 1.2), z + rnd.randf_range(-1.2, 1.2)), rnd.randf_range(0.7, 1.2))
			1:
				stump(_on_ground(x, z), rnd.randf_range(0.24, 0.42))
			2:
				boulder(_on_ground(x, z), rnd.randf_range(0.35, 1.2))
				sow("samambaia", _on_ground(x + 1.1, z + 0.4), rnd.randf_range(0.8, 1.2))
				sow("samambaia", _on_ground(x - 0.6, z - 1.0), rnd.randf_range(0.7, 1.0))


## Manchas de capim alto e moitas: a cobertura de quem caca (FaunaData.TALL).
func _tall_grass() -> void:
	for t: Array in FaunaData.TALL:
		var r: float = t[2]
		for i in int(r * r * 2.0):
			var a := i * 2.39996
			var d := r * sqrt((i + 0.5) / (r * r * 2.0))
			var q := Vector2(t[0] + cos(a) * d, t[1] + sin(a) * d) + Vector2(rnd.randf_range(-0.35, 0.35), rnd.randf_range(-0.35, 0.35))
			if _open(q.x, q.y, 0.6):
				sow("capinzal", _on_ground(q.x, q.y), rnd.randf_range(0.8, 1.2) * (1.0 - 0.25 * d / r))
		for i in 5:
			var a := TAU * i / 5.0 + rnd.randf()
			var q := Vector2(t[0] + cos(a) * r, t[1] + sin(a) * r)
			if _open(q.x, q.y, 1.0):
				sow("moita", _on_ground(q.x, q.y), rnd.randf_range(1.0, 1.5))


## Juncos e pedras na beira do rio, do lado da mata.
func _riverside() -> void:
	var x := -100.0
	while x < 135.0:
		x += rnd.randf_range(0.8, 3.4)
		var z := Abrigo.WIDE - Abrigo.shore(x) - 3.0
		while z < Abrigo.WIDE - Abrigo.shore(x) + 8.0 and v.ground(x, z) < -0.45:
			z += 0.4
		var y := v.ground(x, z)
		if y > 0.9 or absf(x) < 6.0:  # barranco alto ou a cabeca da ponte
			continue
		for i in rnd.randi_range(1, 4):
			var q := Vector2(x + rnd.randf_range(-0.8, 0.8), z + rnd.randf_range(-0.7, 0.5))
			sow("junco", _on_ground(q.x, q.y), rnd.randf_range(0.7, 1.1))
		if rnd.randf() < 0.16:
			boulder(_on_ground(x, z + 0.6), rnd.randf_range(0.3, 0.7))
