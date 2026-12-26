class_name RiverDecor
extends Node3D
## Decoracao do Rio da Garca. R1: bosque submerso, pradaria e a carroca junto a
## ponte, com os bichos. Do lado da ponte para o navio, no sentido do rio (+x).

const ARCH := Transform3D(Basis(Vector3.UP, PI / 2 + 0.22), Vector3(37.5, 0, 52.4))
const CART := Vector3(9.6, 38.6, 0.42)  # x, z, giro
const LOG := Vector3(33.4, 48.6, 0.5)
## Manchas de capim: [x, z, meio comprimento, meia largura, giro, altura, touceiras]
const PATCHES := [
	[17.5, 31.0, 7.0, 2.2, 0.12, 1.35, 105], [22.0, 41.5, 8.0, 2.0, -0.1, 1.5, 110], [27.5, 34.5, 5.0, 1.5, 0.2, 1.2, 60],
	[12.5, 48.0, 5.0, 1.8, 0.1, 1.1, 60], [24.0, 53.5, 6.5, 1.6, 0.0, 0.8, 70], [33.0, 25.5, 6.0, 1.6, -0.15, 1.3, 65],
	[31.5, 55.8, 2.6, 1.0, 0.1, 0.55, 26], [42.5, 54.5, 3.0, 1.2, 0.0, 0.6, 30], [36.5, 47.2, 2.4, 0.9, 0.3, 0.55, 20],
]
const LILIES := [[15.0, 57.6, 7], [23.0, 58.2, 8], [29.0, 57.4, 6], [46.0, 57.8, 6]]
const NEAR := 46.0  # longe disso os bichos dormem

var v: Abrigo
var rocks: Array = []  # [centro, raio, altura]: os peixes desviam
var reef_rocks := {}  # o mesmo para as pedras do recife, por quadro de 6 m (sao muitas)
var quay := {}  # plantas e pedras do pe do muro, por tipo e trecho
var tunnel := {}  # tunel do cais: tipo -> transformacoes
var loops: Array[MeshInstance3D] = []  # as quatro alcas do tunel
var silver: School
var copper: Array[Dictionary] = []
var copper_mm: MultiMesh
var carp := {}
var carp_mm: MultiMesh
var crabs: Array[Dictionary] = []
var crab_mm: MultiMesh
var cray: Array[Dictionary] = []
var cray_mm: MultiMesh
var roots: Array = []  # as raizes em arco (para testes)
var beasts: Node3D
var axe_at := Transform3D.IDENTITY  # onde o Machado do Leao espera (R2)
var pearl_at: Transform3D  # dentro do jarro da deusa
var temple: Node3D  # peixes do templo: acordam a parte
var temple_fish: School
var ship_fish: School
var log_at := Transform3D.IDENTITY
var awake := false
var clock := 0.0


## Cardume: cada peixe segue um ponto do grupo e abre espaco para o jogador.
class School:
	var mm: MultiMesh
	var pos := PackedVector3Array()
	var vel := PackedVector3Array()
	var slot := PackedVector3Array()
	var beat := PackedFloat32Array()
	var size := PackedFloat32Array()
	var route := PackedVector2Array()
	var at := 0.0
	var pace := 0.75
	var low := 0.0  # > 0: metros acima do fundo; 0 = a meia agua


## Lugar reservado para uma peca: as pedras grandes ficam de fora.
static func taken(q: Vector2, w: float) -> bool:
	for e: Array in [[Vector2(ARCH.origin.x, ARCH.origin.z), 5.2], [Vector2(CART.x, CART.y), 4.6], [Vector2(LOG.x, LOG.y), 2.6], [Vector2(45.6, 50.6), 2.8]]:
		if q.distance_to(e[0]) < float(e[1]) + w:
			return true
	for c: Vector3 in CARP_PATH:
		if q.distance_to(Vector2(c.x, c.z)) < 1.2 + w:
			return true
	return false


const QUAY_FACE := 1.0  # face de fora do muro do cais (z)


func setup(map: Abrigo) -> void:
	v = map
	name = "Decoracao do rio"
	_stones()
	_wood()
	_grass()
	_cart()
	ShipDecor.new(self)
	TempleDecor.new().dress(self)
	quay = QuayDecor.new(self).lots
	TunnelDecor.new(self)
	var nature := RiverNature.new()
	add_child(nature)
	nature.setup(self)
	var reef := RiverReef.new()
	add_child(reef)
	reef.setup(self)
	beasts = Node3D.new()
	add_child(beasts)
	_animals()
	beasts.visible = false
	_sort_sunk.call_deferred()


## O que fica todo debaixo d'agua: visto de fora, a agua escura cobre logo.
var sunk: Array[GeometryInstance3D] = []
var dry := false

func _sort_sunk() -> void:
	for n: Node in find_children("*", "GeometryInstance3D", true, false):
		var m := n as GeometryInstance3D
		if beasts.is_ancestor_of(m) or m.visibility_range_end <= 0.0 or m.visibility_range_begin > 0.0:
			continue
		if (m.global_transform * m.get_aabb()).end.y < -0.35:
			m.set_meta("sombra", m.cast_shadow)
			sunk.append(m)


## Fora da agua, o fundo do rio aparece ate a metade da distancia e sem sombra.
func _set_dry(on: bool) -> void:
	dry = on
	for m in sunk:
		m.set_meta("corte", 0.55 if on else 1.0)
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF if on else m.get_meta("sombra")
		Quality.reach(m)


# ------------------------------------------------------------------ pecas paradas

func _multi(m: Mesh, list: Array, mat: Material, reach: float, shadow := true) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = m
	mm.instance_count = list.size()
	var mid := Vector3.ZERO
	for t: Transform3D in list:
		mid += t.origin / list.size()
	for i in list.size():
		var t: Transform3D = list[i]
		t.origin -= mid
		mm.set_instance_transform(i, t)
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.position = mid
	if mat:
		mi.material_override = mat
	mi.visibility_range_end = reach
	if not shadow:
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	return mi


## Colisao convexa da peca. `part` = [qual, de quantos]: so um pedaco do arco,
## para o vao continuar aberto. Os pontos ficam guardados por malha.
var _pts := {}

func _hull(m: Mesh, at: Transform3D, part := [0, 1]) -> void:
	var key := "%d/%s" % [m.get_instance_id(), part]
	if not _pts.has(key):
		var seen := {}
		for p in m.get_faces():
			if part[1] > 1:
				var t := atan2(p.y - 0.2, p.x) * float(part[1]) / PI - float(part[0])
				if t < -0.15 or t > 1.15:
					continue
			seen[p] = true
		var few := {}
		for i in 26:  # os mais distantes em 26 direcoes bastam
			var y := 1.0 - 2.0 * (i + 0.5) / 26.0
			var d := Vector3(cos(i * 2.4) * sqrt(1.0 - y * y), y, sin(i * 2.4) * sqrt(1.0 - y * y))
			var best := Vector3.ZERO
			var far := -INF
			for p: Vector3 in seen:
				var k := p.dot(d)
				if k > far:
					far = k
					best = p
			if far > -INF:
				few[best] = true
		_pts[key] = PackedVector3Array(few.keys())
	var pts: PackedVector3Array = _pts[key]
	if pts.size() < 5:
		return
	var shape := ConvexPolygonShape3D.new()
	shape.points = at * pts
	var cs := CollisionShape3D.new()
	cs.shape = shape
	v.solids.add_child(cs)


## Pedras do fundo: as grandes que ja existiam e as novas, em volta do capim.
func _stones() -> void:
	var m := RiverProps.mesh("r1_pedra_rio")
	var size := m.get_aabb().size
	var groups := {}
	var add := func(p: Vector3, half: float, tall: float, yaw: float, solid: bool) -> void:
		var b := Basis(Vector3.UP, yaw) * Basis.from_scale(Vector3(half * 2.0 / size.x, tall / size.y, half * 2.0 / size.x))
		var t := Transform3D(b, p)
		var key := Vector2i(floori(p.x / 34.0), floori(p.z / 34.0))
		if not groups.has(key):
			groups[key] = []
		groups[key].append(t)
		if solid:
			_hull(m, t)
			rocks.append([p, half, tall])
	for b: Array in v.boulders:
		add.call(b[0], b[1], b[1] * 1.0, b[2], true)
	var r := RandomNumberGenerator.new()
	r.seed = 12
	for e: Array in PATCHES:
		for s: float in [-1.0, 1.0]:
			var end := Vector2(e[0], e[1]) + Vector2(cos(e[4]), -sin(e[4])) * s * (float(e[2]) + 0.4)
			for i in r.randi_range(2, 4):
				var q := end + Vector2(r.randf_range(-1.1, 1.1), r.randf_range(-1.3, 1.3))
				var h := r.randf_range(0.16, 0.6)
				if q.distance_to(Vector2(ARCH.origin.x, ARCH.origin.z)) < 4.4 or q.distance_to(Vector2(CART.x, CART.y)) < 3.4:
					continue
				add.call(Vector3(q.x, v.ground(q.x, q.y) - h * 0.2, q.y), h, h * r.randf_range(0.7, 1.0), r.randf() * TAU, h > 0.4)
	var mat := RiverProps.relic("r1_pedra_rio", {"tint": Vector3(0.78, 0.83, 0.82), "keep": 0.35, "moss": 0.34, "dirt": 0.45})
	for k: Vector2i in groups:
		_multi(m, groups[k], mat, 120.0)


func _wood() -> void:
	var arch := RiverProps.mesh("r1_raiz_arqueada")
	var log_mesh := RiverProps.mesh("r1_tronco_musgo")
	var mat := RiverProps.relic("r1_madeira", {"tint": Vector3(0.74, 0.68, 0.6), "moss": 0.42, "dirt": 0.5, "rough": 0.8})
	var list: Array = []
	# a raiz principal e as menores que saem da margem: cada uma assenta nos dois pes
	for e: Array in [[ARCH, 1.0, 9], [_root(30.6, 55.6, 1.9), 0.62, 5], [_root(44.2, 55.0, 1.2), 0.75, 5], [_root(48.4, 56.0, 1.75), 0.55, 5], [_root(26.4, 56.6, 1.35), 0.5, 5]]:
		var at: Transform3D = e[0]
		var s: float = e[1]
		var size := Basis.from_scale(Vector3(s, s * (1.0 if s == 1.0 else 0.72), s * 1.15))
		var yaw := at.basis
		var ha := 0.0
		var hb := 0.0
		var lean := 0.0
		for i in 6:  # inclina e desce ate os dois pes entrarem no chao
			at.basis = yaw * Basis(Vector3.BACK, lean) * size
			var a := at * Vector3(-2.4, 1.05, 0)  # a ponta da margem entra mais fundo na terra
			var b := at * Vector3(2.45, 0.4, 0)
			ha = v.ground(a.x, a.z)
			hb = v.ground(b.x, b.z)
			at.origin.y += ((ha - a.y) + (hb - b.y)) / 2
			lean += atan2((hb - b.y) - (ha - a.y), 4.9 * s)
		list.append(at)
		for foot: Vector3 in [at * Vector3(-2.4, 0, 0), at * Vector3(2.4, 0, 0)]:
			rocks.append([Vector3(foot.x, minf(ha, hb), foot.z), 0.55 * s, 2.0 * s])
		for i in int(e[2]):
			_hull(arch, at, [i, e[2]])
	roots = list
	_multi(arch, list, mat, 90.0)
	var logs: Array = []
	for e: Array in [[LOG.x, LOG.y, LOG.z, 1.0], [45.6, 50.6, -0.7, 1.15], [20.4, 56.0, 0.25, 0.8]]:
		var p := Vector3(e[0], v.ground(e[0], e[1]) - 0.1, e[1])
		var t := Transform3D(Basis(Vector3.UP, e[2]) * Basis.from_scale(Vector3.ONE * float(e[3])), p)
		if logs.is_empty():
			log_at = t
		logs.append(t)
		_hull(log_mesh, t)
	_multi(log_mesh, logs, mat, 90.0)


## Ponto mais alto da peca deitada, a `x` metros do meio dela.
func _top_of(m: Mesh, at: Transform3D, x: float) -> Vector3:
	var best := Vector3(x, 0, 0)
	for p in m.get_faces():
		if absf(p.x - x) < 0.14 and p.y > best.y:
			best = Vector3(x, p.y, p.z)
	return at * best


func _root(x: float, z: float, yaw: float) -> Transform3D:
	return Transform3D(Basis(Vector3.UP, yaw), Vector3(x, 0, z))


func _grass() -> void:
	var r := RandomNumberGenerator.new()
	r.seed = 5
	var kinds: Array[Mesh] = [RiverProps.ribbon_grass(9, 3, 1), RiverProps.ribbon_grass(8, 3, 2)]
	var put := func(list: Array, q: Vector2, tall: float) -> void:
		for k: Array in rocks:
			if Vector2(k[0].x, k[0].z).distance_to(q) < float(k[1]) * 0.8:
				return
		var y := v.ground(q.x, q.y)
		var h := minf(tall, -y - 0.35)  # nunca passa da superficie
		if h > 0.2:
			list.append(Transform3D(Basis(Vector3.UP, r.randf() * TAU) * Basis.from_scale(Vector3(lerpf(h, 1.0, 0.5), h, lerpf(h, 1.0, 0.5))), Vector3(q.x, y - 0.03, q.y)))
	for e: Array in PATCHES:
		var lists: Array = [[], []]
		for i in int(float(e[6]) * 1.9):
			var a := r.randf() * TAU
			var d := sqrt(r.randf())
			var u := Vector2(cos(a) * d * float(e[2]), sin(a) * d * float(e[3]) + 0.8 * sin(cos(a) * d * 3.0))
			put.call(lists[i % 2], Vector2(e[0], e[1]) + u.rotated(-float(e[4])), float(e[5]) * r.randf_range(0.65, 1.1) * (1.15 - 0.5 * d))
		for i in 2:
			if not lists[i].is_empty():
				_multi(kinds[i], lists[i], null, 42.0, false)
	# umas folhas entre as tabuas da carroca e junto da raiz
	var few: Array = []
	for q: Vector2 in [Vector2(-0.4, -1.3), Vector2(0.5, -0.7), Vector2(-0.9, 0.5), Vector2(1.5, -1.5), Vector2(-1.5, -0.6)]:
		put.call(few, Vector2(CART.x, CART.y) + q.rotated(-CART.z), r.randf_range(0.5, 0.95))
	_multi(kinds[1], few, null, 42.0, false)
	var lily := RiverProps.water_lily()
	for e: Array in LILIES:
		var list: Array = []
		for i in int(e[2]):
			var q := Vector2(e[0], e[1]) + Vector2(r.randf_range(-2.6, 2.6), r.randf_range(-1.1, 1.1))
			if v.ground(q.x, q.y) < -0.3:
				list.append(Transform3D(Basis(Vector3.UP, r.randf() * TAU) * Basis.from_scale(Vector3.ONE * r.randf_range(0.85, 1.4)), Vector3(q.x, 0.012, q.y)))
		_multi(lily, list, null, 60.0, false)


## A carroca tombada para o lado da roda partida, e a carga que ela derramou.
func _cart() -> void:
	var m := RiverProps.mesh("r1_carroca_ponte")
	var y := v.ground(CART.x, CART.y)
	var at := Transform3D(Basis(Vector3.UP, CART.z) * Basis(Vector3.BACK, -0.24) * Basis(Vector3.RIGHT, -0.06), Vector3(CART.x, y - 0.27, CART.y))
	var mi := MeshInstance3D.new()
	mi.mesh = m
	mi.material_override = RiverProps.relic("r1_carroca_ponte", {"tint": Vector3(0.62, 0.52, 0.42), "keep": 0.8, "moss": 0.18, "dirt": 0.75, "grain": 0.75})
	mi.transform = at
	mi.visibility_range_end = 90.0
	add_child(mi)
	for b: Array in [[Vector3(1.8, 0.12, 2.1), Vector3(0, 0.95, -0.8)], [Vector3(0.1, 0.75, 2.1), Vector3(-0.85, 1.25, -0.8)], [Vector3(0.1, 0.75, 2.1), Vector3(0.85, 1.25, -0.8)], [Vector3(1.8, 0.75, 0.1), Vector3(0, 1.25, -1.85)], [Vector3(1.8, 0.75, 0.1), Vector3(0, 1.25, 0.22)], [Vector3(0.16, 1.2, 1.2), Vector3(-0.95, 0.65, -0.88)], [Vector3(0.16, 0.9, 1.2), Vector3(0.95, 0.8, -0.88)]]:
		v._solid(at, b[0], b[1])
	rocks.append([at.origin, 1.7, 1.7])
	# leque de moedas, fivela e cacos, no sentido da corrente
	var k := MeshKit.new()
	var r := RandomNumberGenerator.new()
	r.seed = 3
	var foot := at * Vector3(1.15, 0, -0.6)
	const BRONZE := Color(0.5, 0.36, 0.17)
	const BARRO := Color(0.6, 0.33, 0.2)
	var lay := func(d: float, side: float, tilt: float) -> void:
		var p := Vector3(foot.x + d, 0, foot.z + side)
		p.y = v.ground(p.x, p.z) + 0.012
		k.xf = Transform3D(Basis(Vector3.UP, r.randf() * TAU) * Basis(Vector3.RIGHT, tilt), p)
	for c: Array in [[0.1, 0.02, 0.2], [0.16, 0.07, 0.5], [0.22, -0.02, 0.1], [0.3, 0.1, 0.35], [0.45, -0.12, 0.15], [0.6, 0.18, 0.6], [0.8, -0.05, 0.25], [1.05, 0.25, 0.4], [1.3, -0.2, 0.2]]:
		lay.call(c[0], c[1], c[2])
		k.cone(0.027, 0.027, 0.006, Vector3.ZERO, BRONZE.darkened(r.randf() * 0.25), 9)
		k.cone(0.02, 0.018, 0.0025, Vector3(0, 0.006, 0), BRONZE.lightened(0.12), 7)
	lay.call(0.68, 0.03, 0.12)  # fivela com o pino torto
	for b: Array in [[Vector3(0.09, 0.01, 0.013), Vector3(0, 0, 0.035), 0.0], [Vector3(0.09, 0.01, 0.013), Vector3(0, 0, -0.035), 0.0], [Vector3(0.013, 0.01, 0.08), Vector3(0.045, 0, 0), 0.0], [Vector3(0.013, 0.01, 0.08), Vector3(-0.045, 0, 0), 0.0], [Vector3(0.1, 0.008, 0.01), Vector3(0.01, 0.008, 0.006), 0.3]]:
		k.box(b[0], b[1], BRONZE.darkened(0.2), b[2])
	for c: Array in [[0.98, -0.05, 0.3, 0.09], [1.18, 0.12, -0.4, 0.075], [1.36, 0.05, 0.2, 0.06]]:  # cacos curvos do jarro
		lay.call(c[0], c[1], c[2])
		var w: float = c[3]
		for i in 4:
			var a := -0.6 + 0.3 * i
			var p := func(t: float, h: float) -> Vector3: return Vector3(sin(t) * 0.16, cos(t) * 0.16 - 0.13, h)
			k.quad(p.call(a, -w * (0.7 + 0.2 * (i % 2))), p.call(a + 0.3, -w * (0.9 - 0.2 * (i % 2))), p.call(a + 0.3, w), p.call(a, w * (0.8 + 0.1 * i)), Vector3.UP, BARRO.darkened(0.06 * i))
			k.quad(p.call(a, -w * (0.7 + 0.2 * (i % 2))), p.call(a + 0.3, -w * (0.9 - 0.2 * (i % 2))), p.call(a + 0.3, w), p.call(a, w * (0.8 + 0.1 * i)), Vector3.DOWN, BARRO.darkened(0.35))
	for i in 5:  # a curva da alca
		var a := 0.5 + i * 0.45
		k.box(Vector3(0.018, 0.016, 0.03), Vector3(0.02, 0.02 + sin(a) * 0.045, cos(a) * 0.05), BARRO.lightened(0.05), 0.0, 0.0)
	k.xf = Transform3D.IDENTITY
	var load_mi := v._place(k, 0, 0, 0.0, 0.0)
	load_mi.visibility_range_end = 26.0
	load_mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF


# ------------------------------------------------------------------ bichos

func _herd(id: String, n: int, mat: Material, reach: float, to: Node3D = beasts, box := AABB(Vector3(-4, -24, 16), Vector3(86, 25, 46))) -> MultiMesh:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_custom_data = true
	mm.mesh = RiverProps.mesh(id)
	mm.instance_count = n
	# a caixa acompanha o grupo inteiro, senao somem na borda da tela
	mm.custom_aabb = box
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.set_meta("alcance", reach)
	to.add_child(mi)
	return mm


func _school(n: int, r: RandomNumberGenerator, route: PackedVector2Array, to: Node3D = beasts, box := AABB(Vector3(-4, -24, 16), Vector3(86, 25, 46)), low := 0.0) -> School:
	var s := School.new()
	s.low = low
	s.mm = _herd("r1_peixe_prateado", n, RiverProps.swimmer("r1_peixe_prateado", 0.62), 40.0, to, box)
	s.route = route
	var s0 := _on_route(route, 0.0)
	for i in n:
		var o := Vector3(r.randf_range(-0.9, 0.9), r.randf_range(-0.45, 0.45), r.randf_range(-0.6, 0.6))
		s.slot.append(o)
		s.pos.append(Vector3(s0.x, _mid(s0, s.low), s0.y) + o)
		s.vel.append(Vector3(0.5, 0, 0))
		s.beat.append(r.randf() * TAU)
		s.size.append(r.randf_range(0.85, 1.12))
	return s


func _animals() -> void:
	var r := RandomNumberGenerator.new()
	r.seed = 8
	silver = _school(10, r, PackedVector2Array([Vector2(9.5, 34.5), Vector2(14.5, 36.5), Vector2(20, 36.0), Vector2(27, 38.5), Vector2(33, 44.5), Vector2(37.2, 50.5), Vector2(38.4, 54.6), Vector2(42, 51.5), Vector2(38, 42), Vector2(32, 30), Vector2(24, 27), Vector2(16, 26.5), Vector2(10.5, 29)]))
	# quatro do mesmo cardume ficam do lado de fora do rombo do navio
	var ring := PackedVector2Array()
	for q: Vector2 in [Vector2(4.6, -3.0), Vector2(5.0, 0.5), Vector2(5.4, 4.0), Vector2(7.6, 5.0), Vector2(8.6, 0.5), Vector2(7.0, -3.6)]:
		var p: Vector3 = (v.built["navio"] as Transform3D) * Vector3(q.x, 0, q.y)
		ring.append(Vector2(p.x, p.z))
	ship_fish = _school(9, r, ring, beasts, AABB(Vector3(-4, -24, 16), Vector3(86, 25, 46)), 1.9)
	ship_fish.pace = 0.4
	temple = Node3D.new()
	add_child(temple)
	temple_fish = _school(4, r, TempleDecor.fish_route(v.built["templo"]), temple, AABB(Vector3(-82, -24, 10), Vector3(56, 25, 48)))
	temple_fish.pace = 0.5
	for i in 4:  # dois na frente, dois um pouco atras
		temple_fish.slot[i].x = (0.7 if i < 2 else -0.9) + 0.25 * (i % 2)
	copper_mm = _herd("r1_peixe_cobre", 5, RiverProps.swimmer("r1_peixe_cobre", 0.5), 40.0)
	for i in 5:
		var p := Vector3(17.0 + i * 0.5, -3.0, 33.8)
		copper.append({"pos": p, "vel": Vector3(0.1, 0, 0), "goal": p, "wait": 1.0 + i, "beat": r.randf() * TAU, "size": r.randf_range(0.9, 1.15), "pair": i / 2})
	carp_mm = _herd("r1_carpa_branca", 1, RiverProps.swimmer("r1_carpa_branca", 0.45), 60.0)
	carp = {"pos": Vector3(41.5, -2.6, 48.0), "vel": Vector3(0.3, 0, 0), "leg": 0, "beat": 0.0, "glide": 0.0, "fear": 0.0}
	crab_mm = _herd("r1_caranguejo", 2, RiverProps.crawler("r1_caranguejo", 0.062, 0.014), 22.0)
	for e: Array in [[25.6, 38.2, 0.6], [13.4, 44.6, 2.4]]:
		crabs.append({"home": Vector2(e[0], e[1]), "at": Vector2(e[0], e[1]), "to": Vector2(e[0], e[1]), "yaw": e[2], "wait": 2.0, "beat": 0.0})
	cray_mm = _herd("r1_lagostim", 2, RiverProps.crawler("r1_lagostim", 0.02, 0.006), 18.0)
	var c := Vector2(CART.x, CART.y)
	for e: Array in [[c.x + 0.25, c.y - 0.55, 0.9], [LOG.x + 0.9, LOG.y + 0.55, 2.6]]:
		cray.append({"home": Vector2(e[0], e[1]), "yaw": e[2], "back": 0.0, "want": 0.0, "beat": 0.0})
	# cagados: um descansa em cima do tronco, outro no fundo
	var turtle := RiverProps.mesh("r1_cagado")
	var tm := RiverProps.crawler("r1_cagado", 5.0, 0.0)
	var on_log := Transform3D(Basis(Vector3.UP, LOG.z + 1.3), _top_of(RiverProps.mesh("r1_tronco_musgo"), log_at, -0.35) - Vector3.UP * 0.015)
	var on_sand := Transform3D(Basis(Vector3.UP, -0.7), Vector3(40.3, v.ground(40.3, 48.4) + 0.01, 48.4))
	var mi := _multi(turtle, [on_log, on_sand], tm, 34.0)
	mi.reparent(beasts)
	for i in 2:
		_pose_crab(i)
		_pose_cray(i)


func _process(delta: float) -> void:
	var cam := get_viewport().get_camera_3d()
	if cam == null or delta <= 0.0:
		return
	var c := cam.global_position
	var dt := minf(delta, 0.05)
	if (c.y > 0.0) != dry and not sunk.is_empty():
		_set_dry(c.y > 0.0)
	temple.visible = Vector2(c.x - Abrigo.RUIN.x, c.z - Abrigo.RUIN.y).length() < 34.0 and c.y < 12.0
	if temple.visible:
		_swim_silver(temple_fish, dt, _hero())
	var d := Vector2(c.x - clampf(c.x, 9.0, 68.0), c.z - clampf(c.z, 26.0, 56.0)).length()
	awake = d < NEAR and c.y < 12.0
	beasts.visible = awake
	if not awake:
		return
	delta = minf(delta, 0.05)
	clock += delta
	var hero := _hero()
	for i in beasts.get_child_count():
		var b := beasts.get_child(i) as GeometryInstance3D
		if b.has_meta("alcance"):
			b.visible = d < float(b.get_meta("alcance"))
	_swim_silver(silver, delta, hero)
	_swim_silver(ship_fish, delta, hero)
	_swim_copper(delta, hero)
	_swim_carp(delta, hero)
	_walk_crabs(delta, hero)
	_walk_cray(delta, hero)


func _hero() -> Vector3:
	var g := get_tree().get_first_node_in_group("jogador")
	return (g as Node3D).global_position + Vector3.UP * 0.9 if g is Node3D else Vector3(0, 1e4, 0)


func _on_route(route: PackedVector2Array, t: float) -> Vector2:
	var n := route.size()
	var i := posmod(int(floor(t)), n)
	return route[i].cubic_interpolate(route[(i + 1) % n], route[(i - 1 + n) % n], route[(i + 2) % n], t - floor(t))


## Altura de nado: rente ao fundo ou a meia agua (mais baixo onde e fundo).
func _mid(q: Vector2, low := 0.0) -> float:
	var y := v.ground(q.x, q.y)
	return y + low if low > 0.0 else minf(-2.4, y * 0.42)


## Tira o peixe de dentro das pedras, do chao e da superficie.
func _free(p: Vector3, room: float) -> Vector3:
	for k: Array in rocks + reef_rocks.get(Vector2i(floori(p.x / 6.0), floori(p.z / 6.0)), []):
		var o: Vector3 = k[0]
		var r: float = k[1]
		if p.y > o.y + float(k[2]) + room:
			continue
		var d := Vector2(p.x - o.x, p.z - o.z)
		var l := d.length()
		if l < r * 0.9 + room and l > 0.01:
			d *= (r * 0.9 + room) / l
			p.x = o.x + d.x
			p.z = o.z + d.y
	p.y = clampf(p.y, v.ground(p.x, p.z) + 0.12 + room, -0.3 - room)
	return p


func _show(mm: MultiMesh, i: int, p: Vector3, dir: Vector3, s: float, beat: float, force: float) -> void:
	var f := Vector3(dir.x, clampf(dir.y, -0.5, 0.5) * 0.7, dir.z).normalized() if dir.length() > 0.001 else Vector3.BACK
	mm.set_instance_transform(i, Transform3D(Basis.looking_at(-f, Vector3.UP).scaled_local(Vector3.ONE * s), p))
	mm.set_instance_custom_data(i, Color(fmod(beat, TAU), force, 0, 0))


func _swim_silver(s: School, dt: float, hero: Vector3) -> void:
	var n := s.route.size()
	var a := _on_route(s.route, s.at)
	var b := _on_route(s.route, s.at + 0.05)
	var rush := clampf(1.0 - (Vector2(hero.x, hero.z).distance_to(a) - 2.0) / 5.0, 0.0, 1.0)
	s.at = fposmod(s.at + dt * s.pace * (1.0 + rush * 0.8) / maxf(a.distance_to(b) / 0.05, 0.5), n)
	var ahead := (b - a).normalized()
	var turn := ahead.angle()
	for i in s.pos.size():
		var o := s.slot[i]
		o += Vector3(sin(clock * 0.5 + i * 1.7), 0.5 * sin(clock * 0.37 + i * 2.9), cos(clock * 0.43 + i)) * 0.22
		var q := Vector2(o.x, o.z).rotated(turn) + a
		var goal := _free(Vector3(q.x, _mid(q, s.low) + o.y + 0.5 * sin(clock * 0.21), q.y), 0.05)
		var p := s.pos[i]
		var pull := (goal - p) * 1.6
		var want := pull.limit_length(2.0) + Vector3(ahead.x, 0, ahead.y) * s.pace * 0.6
		var away := p - hero
		var l := away.length()
		if l < 2.4:  # os mais perto abrem caminho primeiro
			want += away / maxf(l, 0.2) * (2.4 - l) * 2.6
		var u := s.vel[i].lerp(want, 1.0 - exp(-dt * (5.0 if l < 2.4 else 2.4)))
		s.vel[i] = u
		p = _free(p + u * dt, 0.03)
		s.pos[i] = p
		var sp := u.length()
		s.beat[i] += dt * (5.0 + sp * 8.0 + (i % 3))
		_show(s.mm, i, p, u, s.size[i], s.beat[i], clampf(0.45 + sp * 0.5, 0.45, 1.3))


## Peixes de cobre: param na borda do capim e trocam de mancha em pares.
func _swim_copper(dt: float, hero: Vector3) -> void:
	for i in copper.size():
		var f := copper[i]
		var p: Vector3 = f["pos"]
		var to_goal: Vector3 = f["goal"] - p
		var away := p - hero
		var near := away.length() < 2.2
		if to_goal.length() < 0.5:
			f["wait"] -= dt
			if f["wait"] <= 0.0 and i % 2 == 0:
				_new_patch(int(f["pair"]))
		if near and f["wait"] > 0.0:
			f["wait"] = 0.0
			if i % 2 == 1:
				_new_patch(int(f["pair"]))
		var want := to_goal.limit_length(1.0) * (0.9 if to_goal.length() > 0.5 else 0.12)
		if near:
			want += away.normalized() * (2.2 - away.length()) * 2.2
		want += Vector3(sin(clock * 0.6 + i * 2.0), 0.3 * sin(clock * 0.45 + i), cos(clock * 0.5 + i * 1.3)) * 0.07
		var u: Vector3 = (f["vel"] as Vector3).lerp(want, 1.0 - exp(-dt * 1.8))
		f["vel"] = u
		p = _free(p + u * dt, 0.08)
		f["pos"] = p
		var sp := u.length()
		f["beat"] += dt * (2.2 + sp * 7.0)
		_show(copper_mm, i, p, u, f["size"], f["beat"], clampf(0.3 + sp * 0.55, 0.3, 1.1))


func _new_patch(pair: int) -> void:
	var e: Array = PATCHES[randi() % 6]
	var side := -1.0 if randf() < 0.5 else 1.0
	var q := Vector2(e[0], e[1]) + Vector2(randf_range(-0.7, 0.7) * float(e[2]), side * (float(e[3]) + 0.6)).rotated(-float(e[4]))
	var w := randf_range(4.0, 11.0)
	for f in copper:
		if f["pair"] == pair:
			var g := q + Vector2(randf_range(-0.6, 0.6), randf_range(-0.4, 0.4))
			f["goal"] = _free(Vector3(g.x, v.ground(g.x, g.y) + randf_range(0.4, 1.1), g.y), 0.12)
			f["wait"] = w + randf() * 2.0


## A carpa branca da voltas largas atras da raiz e se esconde de quem chega.
const CARP_PATH := [Vector3(41.8, -2.7, 46.2), Vector3(46.5, -2.9, 48.6), Vector3(47.8, -2.3, 53.0), Vector3(43.4, -2.2, 53.6), Vector3(40.6, -2.6, 50.0)]
const CARP_HIDE := [Vector3(51.5, -3.0, 47.0), Vector3(50.8, -2.4, 54.0), Vector3(28.5, -2.7, 50.6), Vector3(39.0, -3.0, 38.8)]

func _swim_carp(dt: float, hero: Vector3) -> void:
	var p: Vector3 = carp["pos"]
	var gap := p.distance_to(hero)
	if gap < 4.8:
		if carp["fear"] <= 0.0:  # foge para o esconderijo mais longe do jogador, sem passar por ele
			var best := 0
			var score := -INF
			for i in CARP_HIDE.size():
				var h: Vector3 = CARP_HIDE[i]
				var k: float = h.distance_to(hero) - h.distance_to(p) * 0.4 + 5.0 * (h - p).normalized().dot((p - hero).normalized())
				if k > score:
					score = k
					best = i
			carp["hide"] = best
		carp["fear"] = 9.0
	carp["fear"] = maxf(carp["fear"] - dt, 0.0)
	var scared: bool = carp["fear"] > 0.0
	var goal: Vector3 = CARP_HIDE[carp["hide"]] if scared else CARP_PATH[carp["leg"]]
	var to := goal - p
	if to.length() < 1.3 and not scared:
		carp["leg"] = (int(carp["leg"]) + 1) % CARP_PATH.size()
	var speed := 0.55 if not scared else clampf(to.length() * 0.6, 0.12, 2.1)
	var dir: Vector3 = (carp["vel"] as Vector3).normalized()
	# vira aos poucos: um bicho de 1,80 m nao gira no lugar
	var want := to.normalized()
	var ang := dir.angle_to(want)
	if ang > 0.001:
		var axis := dir.cross(want)
		axis = axis.normalized() if axis.length() > 0.01 else Vector3.UP
		dir = dir.rotated(axis, minf(ang, dt * (0.55 if not scared else 1.5)))
	var now: float = (carp["vel"] as Vector3).length()
	now = lerpf(now, speed, 1.0 - exp(-dt * (0.8 if not scared else 2.5)))
	carp["vel"] = dir * now
	carp["pos"] = _free(p + dir * now * dt, 0.42)
	# bate a cauda e desliza
	carp["glide"] = fmod(float(carp["glide"]) + dt / 6.0, 1.0)
	var push := 0.35 + 0.65 * smoothstep(0.0, 0.15, carp["glide"]) * (1.0 - smoothstep(0.5, 0.75, carp["glide"]))
	carp["beat"] += dt * (1.3 + now * 2.6)
	_show(carp_mm, 0, carp["pos"], dir, 1.0, carp["beat"], 1.0 if scared else push * 0.75)


func _floor_basis(q: Vector2, yaw: float) -> Basis:
	var n := Vector3(v.ground(q.x - 0.4, q.y) - v.ground(q.x + 0.4, q.y), 0.8, v.ground(q.x, q.y - 0.4) - v.ground(q.x, q.y + 0.4)).normalized()
	var b := Basis(Vector3.UP, yaw)
	var x := (b.x - n * b.x.dot(n)).normalized()
	return Basis(x, n, x.cross(n))


func _pose_crab(i: int) -> void:
	var c := crabs[i]
	var q: Vector2 = c["at"]
	crab_mm.set_instance_transform(i, Transform3D(_floor_basis(q, c["yaw"]).scaled_local(Vector3.ONE * 0.95), Vector3(q.x, v.ground(q.x, q.y) - 0.002, q.y)))
	crab_mm.set_instance_custom_data(i, Color(fmod(c["beat"], TAU), c.get("force", 0.0), 0, 0))


## Caranguejo: anda de lado, um pouquinho, e para.
func _walk_crabs(dt: float, hero: Vector3) -> void:
	for i in crabs.size():
		var c := crabs[i]
		var q: Vector2 = c["at"]
		var to: Vector2 = c["to"] - q
		var walk := to.length() > 0.02
		if walk:
			var sp := 0.16 if not c.get("run", false) else 0.5
			c["at"] = q + to.normalized() * minf(sp * dt, to.length())
			c["beat"] += dt * sp * 90.0
		else:
			c["wait"] -= dt
			var close := Vector2(hero.x, hero.z).distance_to(q) < 1.8 and hero.y < v.ground(q.x, q.y) + 3.0
			if c["wait"] <= 0.0 or (close and c["wait"] < 6.0):
				var side := Vector2(cos(c["yaw"]), -sin(c["yaw"])) * (-1.0 if randf() < 0.5 else 1.0)
				if close and side.dot(q - Vector2(hero.x, hero.z)) < 0.0:
					side = -side
				var t := q + side * randf_range(0.25, 0.8)
				if t.distance_to(c["home"]) > 1.4:
					t = q - side * 0.6
				c["to"] = t
				c["run"] = close
				c["wait"] = randf_range(3.0, 9.0) if not close else 8.0
		c["force"] = move_toward(c.get("force", 0.0), 1.0 if walk else 0.0, dt * 5.0)
		if walk or c["force"] > 0.0:
			_pose_crab(i)


func _pose_cray(i: int) -> void:
	var c := cray[i]
	var yaw: float = c["yaw"]
	var q: Vector2 = c["home"] - Vector2(sin(yaw), cos(yaw)) * float(c["back"])
	cray_mm.set_instance_transform(i, Transform3D(_floor_basis(q, yaw), Vector3(q.x, v.ground(q.x, q.y) + 0.002, q.y)))
	cray_mm.set_instance_custom_data(i, Color(fmod(c["beat"], TAU), c.get("force", 0.0), 0, 0))


## Lagostim: quieto na fresta; recua de costas se alguem chega perto.
func _walk_cray(dt: float, hero: Vector3) -> void:
	for i in cray.size():
		var c := cray[i]
		var near := hero.distance_to(Vector3(c["home"].x, v.ground(c["home"].x, c["home"].y), c["home"].y)) < 2.6
		c["want"] = 7.0 if near else maxf(float(c["want"]) - dt, 0.0)
		var goal := 0.38 if float(c["want"]) > 0.0 else 0.0
		var old: float = c["back"]
		c["back"] = move_toward(old, goal, dt * (0.9 if goal > 0.0 else 0.05))
		var walk: bool = c["back"] != old
		c["beat"] += dt * 14.0
		c["force"] = 1.0 if walk else 0.0
		if walk or c.get("moved", false):
			_pose_cray(i)
		c["moved"] = walk
