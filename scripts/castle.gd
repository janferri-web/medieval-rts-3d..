class_name Castle
extends RefCounted
## Castelo no alto da cidade: muralha com passeio, portao entre duas torres
## redondas, patio com arcada, salao nobre, duas alas de dois andares,
## calabouco e a torre de menagem, que se sobe por dentro.

const C := OldTown.TOP
const WALK := 4.8  # passeio da muralha, acima do patio
const ORIGIN := Vector3(-137, C, 192)  # meio do salao; a frente olha para o leste
const SLATE := Color(0.32, 0.36, 0.44, 0.7)
const HALL := Vector2(20.0, 15.0)
const HALL_H := 8.4
const KEEP := Vector3(-24, 0, -2)  # torre de menagem, no espaco do castelo
const KW := 8.0
const FLOORS := 5
const FH := 4.4  # altura de cada andar da torre
## Alas: [nome, x no espaco do castelo, porao]
const WINGS := [["cozinha", 15.0, ""], ["armaria", -15.0, "calabouco"]]
const WING := Vector2(9.8, 15.0)

var v: PedrasAltas
var t: OldTown
var col := OldTown.SAND.lerp(Color(0.56, 0.52, 0.47, 0.5), 0.45).lightened(0.06)


static func base() -> Transform3D:
	return Transform3D(Basis(Vector3.UP, PI / 2), ORIGIN)


static func wing_at(i: int) -> Transform3D:
	return base() * Transform3D(Basis.IDENTITY, Vector3(WINGS[i][1], 0, 0))


func build() -> void:
	_walls()
	_court()
	_hall()
	for i in 2:
		var m := Homes.make(v, wing_at(i), WINGS[i][0], WING)
		m.castle = true
		m.home(2, 0.9, WINGS[i][2] != "")
		if WINGS[i][2] != "":
			m.cellar("porao_" + WINGS[i][0], Homes.DEEP - 0.3, [])
			m.fill_cellar(WINGS[i][2])
		m.fill()
		m.finish()
	_keep()


## Ameias em volta de um retangulo (meio em `c`, topo do piso em c.y).
static func crown(k: MeshKit, c: Vector3, sx: float, sz: float, tint: Color, sides := "nsew") -> void:
	for s: String in sides:
		var along := sx if s in "ns" else sz
		var o := Vector3(0, 0, sz / 2 - 0.2) * (1.0 if s == "n" else -1.0) if s in "ns" else Vector3(sx / 2 - 0.2, 0, 0) * (1.0 if s == "e" else -1.0)
		k.box(Vector3(along, 0.7, 0.4) if s in "ns" else Vector3(0.4, 0.7, along), c + o + Vector3.UP * 0.35, tint)
		var n := maxi(2, roundi(along / 1.7))
		for i in n:
			var u := ((i + 0.5) / n - 0.5) * along
			var q := c + o + (Vector3(u, 1.0, 0) if s in "ns" else Vector3(0, 1.0, u))
			k.box(Vector3(along / n * 0.56, 0.62, 0.4) if s in "ns" else Vector3(0.4, 0.62, along / n * 0.56), q, tint)
			k.box(Vector3(along / n * 0.62, 0.1, 0.5) if s in "ns" else Vector3(0.5, 0.1, along / n * 0.62), q + Vector3.UP * 0.34, tint.lightened(0.1))


## Torre redonda macica com chapeu de ardosia.
func _round(k: MeshKit, p: Vector3, r: float, y1: float, hat: float) -> void:
	k.cone(r * 1.08, r, y1 - p.y, p, col, 14)
	k.cone(r, r * 1.16, 0.5, Vector3(p.x, y1, p.z), col.lightened(0.06), 14)
	k.cone(r * 1.16, r * 1.16, 0.7, Vector3(p.x, y1 + 0.5, p.z), col, 14)
	k.cone(r * 1.32, 0.0, hat, Vector3(p.x, y1 + 1.2, p.z), SLATE, 14)
	k.cone(0.09, 0.05, 0.9, Vector3(p.x, y1 + 1.0 + hat, p.z), Interiors.IRON, 6)
	for i in 5:  # seteiras
		var a := TAU * i / 5.0 + 0.4
		k.box(Vector3(0.14, 0.9, 0.12), Vector3(p.x + sin(a) * r, y1 - 1.4, p.z + cos(a) * r), Color(0.04, 0.04, 0.05), a)
	v._solid_round(p, r * 1.05, y1 - p.y + 1.2)


func _walls() -> void:
	const X0 := -147.5
	const X1 := -109.0
	const Z0 := 164.2
	const Z1 := 225.8
	const TH := 2.4
	var k := MeshKit.new()
	var y := C + WALK
	# [de, ate, lado de fora, fundacao]
	for w: Array in [[Vector2(X1, Z0 - 1.2), Vector2(X1, 189.9), "e", C - 5.0], [Vector2(X1, 194.1), Vector2(X1, Z1 + 1.2), "e", C - 5.0], [Vector2(X0 - 1.2, Z0), Vector2(X1 + 1.2, Z0), "s", C - 5.0],
			[Vector2(X0 - 1.2, Z1), Vector2(X1 + 1.2, Z1), "n", C - 5.0], [Vector2(X0, Z0), Vector2(X0, Z1), "w", C - 9.0]]:
		var a: Vector2 = w[0]
		var b: Vector2 = w[1]
		var side: String = w[2]
		var ns := side in "ns"
		var l := a.distance_to(b)
		var c := Vector3((a.x + b.x) / 2, 0, (a.y + b.y) / 2)
		var low: float = w[3]
		var size := Vector3(l, y - low, TH) if ns else Vector3(TH, y - low, l)
		k.box(size, c + Vector3.UP * (y + low) / 2, col)
		v._solid(Transform3D.IDENTITY, size, c + Vector3.UP * (y + low) / 2)
		crown(k, c + Vector3.UP * y, l if ns else TH, TH if ns else l, col.darkened(0.04), side)
		var o := TH / 2 - 0.2
		var po := Vector3(0, y + 0.65, o if side == "n" else -o) if ns else Vector3(o if side == "e" else -o, y + 0.65, 0)
		v._solid(Transform3D.IDENTITY, Vector3(l, 1.3, 0.4) if ns else Vector3(0.4, 1.3, l), c + po)
	# portao: arco, grade erguida e duas torres
	k.xf = Transform3D(Basis(Vector3.UP, PI / 2), Vector3(X1, C, 192))
	OldTown.arch(k, 4.2, TH, 2.2, WALK, col)
	for i in 7:
		k.box(Vector3(0.07, 1.6, 0.07), Vector3(-1.5 + i * 0.5, 3.0, 0.3), Interiors.IRON)
	for i in 3:
		k.box(Vector3(3.4, 0.07, 0.07), Vector3(0, 2.5 + i * 0.5, 0.3), Interiors.IRON)
	crown(k, Vector3(0, WALK, 0), 4.2, TH, col.darkened(0.04), "n")
	k.xf = Transform3D.IDENTITY
	v._solid(Transform3D.IDENTITY, Vector3(TH, 0.9, 4.4), Vector3(X1, y - 0.45, 192))
	v._solid(Transform3D.IDENTITY, Vector3(0.4, 1.3, 4.4), Vector3(X1 + TH / 2 - 0.2, y + 0.65, 192))
	for s: float in [-1.0, 1.0]:
		_round(k, Vector3(-106.4, C - 9.0, 192 + s * 3.95), 1.6, C + 8.2, 4.4)
	_round(k, Vector3(X1 + 1.7, C - 11.0, Z0 - 1.7), 2.7, C + 8.6, 6.0)
	_round(k, Vector3(X1 + 1.7, C - 11.0, Z1 + 1.7), 2.7, C + 7.4, 6.4)
	_round(k, Vector3(X0 - 1.4, C - 11.0, Z0 - 1.4), 2.7, C + 9.4, 5.6)
	_round(k, Vector3(X0 - 1.4, C - 11.0, Z1 + 1.4), 2.7, C + 7.8, 6.0)
	# escada do patio ate o passeio, encostada no muro sul
	t.steps(k, Vector3(-124.0, C, Z0 + 2.2), Vector3(-113.2, y, Z0 + 2.2), 2.0, col.darkened(0.05), false)
	k.box(Vector3(3.0, WALK, 2.0), Vector3(-111.7, C + WALK / 2, Z0 + 2.2), col.darkened(0.05))
	v._solid(Transform3D.IDENTITY, Vector3(3.0, WALK, 2.0), Vector3(-111.7, C + WALK / 2 + 0.01, Z0 + 2.2))
	v._place(k, 0, 0, 0.0, 0.0)


## Patio: arcada com telhado de ardosia ao norte, poco, estandartes.
func _court() -> void:
	var k := MeshKit.new()
	const Z := 220.4  # frente da arcada
	const X0 := -134.0
	const N := 6
	const W := 3.6
	for i in N:
		k.xf = Transform3D(Basis.IDENTITY, Vector3(X0 + (i + 0.5) * W, C, Z))
		OldTown.arch(k, W - 0.5, 0.5, 2.1, 3.9, col)
	for i in N + 1:
		var p := Vector3(X0 + i * W, C, Z)
		k.xf = Transform3D.IDENTITY
		k.box(Vector3(0.5, 3.9, 0.5), p + Vector3.UP * 1.95, col)
		k.box(Vector3(0.7, 0.5, 0.7), p + Vector3.UP * 0.25, col.darkened(0.08))
		k.box(Vector3(0.66, 0.16, 0.66), p + Vector3.UP * 2.1, col.lightened(0.12))
		v._solid(Transform3D.IDENTITY, Vector3(0.6, 3.9, 0.6), p + Vector3.UP * 1.95)
	var a := Vector3(X0 - 0.3, C + 3.95, Z - 0.6)
	var b := Vector3(X0 + N * W + 0.3, C + 4.75, 224.7)
	k.quad(a, Vector3(b.x, a.y, a.z), b, Vector3(a.x, b.y, b.z), Vector3(0, 1, -0.3), SLATE)
	k.quad(a - Vector3.UP * 0.12, Vector3(b.x, a.y - 0.12, a.z), b - Vector3.UP * 0.12, Vector3(a.x, b.y - 0.12, b.z), Vector3(0, -1, 0.3), Valley.WOOD)
	k.box(Vector3(b.x - a.x, 0.18, 0.12), Vector3((a.x + b.x) / 2, a.y - 0.06, a.z), Valley.WOOD)
	var mid := (a + b) / 2
	v._solid(Transform3D(Basis(Vector3.RIGHT, -atan2(b.y - a.y, b.z - a.z)), mid), Vector3(b.x - a.x, 0.24, a.z - b.z if a.z > b.z else b.z - a.z + 0.3), Vector3(0, -0.1, 0))
	# chafariz no meio
	var f := Vector3(-119.5, C, 199.0)
	k.cone(1.9, 1.9, 0.75, f, col.darkened(0.05), 8, PI / 8)
	k.cone(1.5, 1.5, 0.04, f + Vector3.UP * 0.74, Color(0.1, 0.17, 0.2, 0.96), 8, PI / 8)
	k.cone(0.3, 0.22, 1.5, f, col.lightened(0.1), 8)
	k.cone(0.25, 0.75, 0.25, f + Vector3.UP * 1.5, col.lightened(0.1), 8)
	v._solid_round(f, 1.9, 0.8)
	v._solid_round(f, 0.3, 1.7)
	# estandartes na fachada
	for z: float in [184.5, 188.0, 196.0, 199.5]:
		var q := Vector3(-129.2, C + 6.4, z)
		k.box(Vector3(0.06, 0.08, 1.1), q, Valley.WOOD)
		var tone: Color = Homes.RED if int(z) % 2 == 0 else Color(0.1, 0.16, 0.3, 0.1)
		k.box(Vector3(0.03, 2.6, 0.9), q - Vector3.UP * 1.35, tone)
		k.box(Vector3(0.05, 0.5, 0.5), q - Vector3.UP * 1.2, Color(0.6, 0.48, 0.24, 0.1), 0.0, 0.0)
	var m := Homes.make(v, Transform3D.IDENTITY, "patio", Vector2.ONE)
	m.k = k
	for c: Array in [[-112.0, 204.0, 1.0], [-112.1, 205.2, 0.8], [-127.6, 170.6, 0.9], [-112.0, 184.0, 0.9]]:
		m.crate(Vector3(c[0], C, c[1]), c[2])
	m.barrel(Vector3(-112.2, C, 202.6))
	m.barrel(Vector3(-132.8, C, 223.2))
	m.loot(Vector3(-133.0, C + 0.05, 221.8), "bau", {"kunai_classica": 4}, PI / 2)
	v._place(k, 0, 0, 0.0, 0.0)


## Teto chato com ameias, onde se anda. hole = vao da escada.
func _flat(m: Homes, c: Vector3, sx: float, sz: float, y: float, sides: String, hole := Rect2()) -> void:
	m.slab(Rect2(c.x - sx / 2, c.z - sz / 2, sx, sz), hole, y, 0.35, col.darkened(0.12))
	crown(m.k, Vector3(c.x, y, c.z), sx + 0.3, sz + 0.3, col, sides)
	for s: String in sides:
		var ns := s in "ns"
		var o := Vector3(0, y + 0.65, (sz / 2 - 0.05) * (1.0 if s == "n" else -1.0)) if ns else Vector3((sx / 2 - 0.05) * (1.0 if s == "e" else -1.0), y + 0.65, 0)
		v._solid(m.at, Vector3(sx, 1.3, 0.4) if ns else Vector3(0.4, 1.3, sz), Vector3(c.x, 0, c.z) + o)


## Salao nobre: colunas, tapete, mesas compridas, lareiras e o trono.
func _hall() -> void:
	var m := Homes.make(v, base(), "salao", HALL)
	var k := m.k
	var hw := m.hw
	var hl := m.hl
	m.slab(Rect2(-hw, -hl, hw * 2, hl * 2), Rect2(), 0.03, 0.4, col.darkened(0.25))
	for s: float in [-1.0, 1.0]:
		m.wall(Vector3(s * (hw - 0.2), 0, -hl + 0.3), Vector3(s * (hw - 0.2), 0, hl - 0.3), HALL_H, col)
	m.wall(Vector3(-hw, 0, -hl + 0.15), Vector3(hw, 0, -hl + 0.15), HALL_H, col)
	m.wall(Vector3(-hw, 0, hl - 0.15), Vector3(hw, 0, hl - 0.15), HALL_H, col, hw, 2.6, 3.2)
	m.slab(Rect2(-hw, -hl, hw * 2, hl * 2), Rect2(), HALL_H + 0.25, 0.3, Valley.WOOD_OLD.darkened(0.2))
	# telhado de ardosia, mais alto que as alas
	var rf := Transform3D(Basis(Vector3.UP, PI / 2), Vector3(0, HALL_H + 0.25, 0))
	k.xf = rf
	k.gable(hl * 2, hw * 2, 4.2, Vector3.ZERO, SLATE, col, 0.45)
	k.xf = Transform3D.IDENTITY
	OldTown.wedge(v, m.at * rf, hl + 0.35, 4.2, hw + 0.4, 0.2)
	v.rooms["salao"] = {"at": m.at, "inv": m.at.affine_inverse(), "half": Vector2(hw, hl), "h": HALL_H, "stone": true, "door": m.at * Vector3(0, 0, hl)}
	v.doors.append([m.at * Vector3(0, 0, hl), m.at.basis * Vector3.BACK])
	# portal: arco, folhas abertas
	for i in 9:
		var a := PI * i / 8.0
		k.box(Vector3(0.45, 0.5, 0.5), Vector3(cos(a) * 1.55, 2.5 + sin(a) * 1.1, hl + 0.08), col.lightened(0.14), 0.0, a + PI / 2)
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.45, 2.5, 0.5), Vector3(s * 1.55, 1.25, hl + 0.08), col.lightened(0.14))
		k.box(Vector3(1.25, 3.0, 0.1), Vector3(s * 2.35, 1.5, hl + 0.32), Valley.WOOD, -s * 0.2)
		# janelas altas na frente e no fundo
		for x: float in [4.4, 7.4]:
			for z: float in [-hl, hl]:
				k.box(Vector3(0.9, 2.6, 0.12), Vector3(s * x, 4.4, z + signf(z) * 0.02), Color(0.75, 0.5, 0.2, 0.9))
				m.pane(Vector3(s * x, 4.4, z - signf(z) * 0.33), Vector2(0.9, 2.6), false)
	# galeria de coluninhas na fachada
	for i in 15:
		var x := lerpf(-hw + 0.8, hw - 0.8, i / 14.0)
		k.box(Vector3(0.14, 0.9, 0.2), Vector3(x, 6.4, hl + 0.12), col.lightened(0.16))
	for y: float in [5.9, 6.9]:
		k.box(Vector3(hw * 2, 0.14, 0.36), Vector3(0, y, hl + 0.14), col.lightened(0.1))
	# colunas e vigas
	for s: float in [-1.0, 1.0]:
		for i in 4:
			var p := Vector3(s * 5.4, 0, lerpf(-hl + 3.4, hl - 2.4, i / 3.0))
			k.cone(0.42, 0.36, HALL_H - 0.5, p, col.lightened(0.08), 10)
			k.box(Vector3(1.05, 0.4, 1.05), p + Vector3.UP * 0.2, col)
			k.box(Vector3(0.95, 0.35, 0.95), p + Vector3.UP * (HALL_H - 0.6), col.lightened(0.12))
			v._solid_round(m.at * p, 0.45, HALL_H - 0.4)
	for i in 6:
		k.box(Vector3(hw * 2 - 0.6, 0.35, 0.3), Vector3(0, HALL_H - 0.18, lerpf(-hl * 0.8, hl * 0.8, i / 5.0)), Valley.WOOD)
	# tapete, estrado e trono
	m.rug(Vector3(0, 0, 1.0), Vector2(2.4, 11.0), Homes.RED)
	m.part(Vector3(8.0, 0.22, 3.0), Vector3(0, 0.11, -hl + 1.8), col.darkened(0.1))
	m.part(Vector3(1.2, 0.75, 0.9), Vector3(0, 0.58, -hl + 1.1), Valley.WOOD)
	k.box(Vector3(1.3, 2.3, 0.2), Vector3(0, 1.4, -hl + 0.65), Valley.WOOD.darkened(0.1))
	k.box(Vector3(0.95, 0.1, 0.8), Vector3(0, 1.0, -hl + 1.15), Homes.RED)
	k.cone(0.65, 0.0, 0.5, Vector3(0, 2.55, -hl + 0.65), Color(0.5, 0.38, 0.16, 0.98), 4, PI / 4)
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.16, 0.9, 0.8), Vector3(s * 0.62, 1.0, -hl + 1.15), Valley.WOOD)
		k.box(Vector3(1.5, 4.2, 0.04), Vector3(s * 2.6, 4.3, -hl + 0.36), Homes.RED if s > 0.0 else Color(0.1, 0.16, 0.3, 0.1))
		# mesas compridas com bancos
		m.table(Vector3(s * 7.4, 0, 0.8), Vector2(1.2, 6.0))
		for e: float in [-0.95, 0.95]:
			m.bench(Vector3(s * 7.4 + e, 0, 0.8), 5.6, true)
		m.plates(Vector3(s * 7.4, 0.87, -0.8))
		m.plates(Vector3(s * 7.4, 0.87, 2.0))
		m.candle(Vector3(s * 7.4, 0.86, 0.6))
		m.lantern(Vector3(s * 2.8, HALL_H, 2.6), 2.4)
		m.lantern(Vector3(s * 2.8, HALL_H, -2.8), 2.4)
	m.loot(Vector3(-3.2, 0.27, -hl + 1.2), "bau", {"shuriken_gigante": 1, "remedio": 1})
	m.finish()


## Torre de menagem: quatro andares com escada em zigue-zague e terraco.
func _keep() -> void:
	var at := base() * Transform3D(Basis.IDENTITY, KEEP)
	var m := Homes.make(v, at, "menagem", Vector2(KW, KW))
	var k := m.k
	var hw := KW / 2
	var full := FH * FLOORS
	var tint := col.darkened(0.03)
	for s: float in [-1.0, 1.0]:
		m.wall(Vector3(s * (hw - 0.15), 0, -hw + 0.3), Vector3(s * (hw - 0.15), 0, hw - 0.3), full, tint)
	m.wall(Vector3(-hw, 0, -hw + 0.15), Vector3(hw, 0, -hw + 0.15), full, tint)
	m.wall(Vector3(-hw, 0, hw - 0.15), Vector3(hw, 0, hw - 0.15), full, tint, hw, 1.6, 2.4)
	k.box(Vector3(KW + 0.3, 1.6, KW + 0.3), Vector3(0, -0.75, 0), tint.darkened(0.1))
	m.slab(Rect2(-hw, -hw, KW, KW), Rect2(), 0.03, 0.4, col.darkened(0.25))
	for i in FLOORS:
		var s := -1.0 if i % 2 == 0 else 1.0  # lado da escada troca a cada andar
		var x := s * (hw - 1.0)
		var z0 := 2.6
		var z1 := -2.4
		m.stairs(x, z0, i * FH + 0.03, z1, (i + 1) * FH + 0.03, 1.2, Valley.WOOD_OLD)
		var hole := Rect2(x - 0.68, z1, 1.36, 3.9)
		if i < FLOORS - 1:
			m.slab(Rect2(-hw + 0.25, -hw + 0.25, KW - 0.5, KW - 0.5), hole, (i + 1) * FH + 0.03, 0.25, Valley.WOOD_OLD.darkened(0.1))
		else:
			_flat(m, Vector3.ZERO, KW + 0.5, KW + 0.5, (i + 1) * FH + 0.03, "nsew", hole)
		var y := (i + 1) * FH + 0.03
		m.rail(Vector3(x - s * 0.72, y, z1 + 0.3), Vector3(x - s * 0.72, y, z1 + 3.9))
		m.rail(Vector3(x - 0.66, y, z1 + 3.95), Vector3(x + 0.66, y, z1 + 3.95))
		m.lantern(Vector3(0, (i + 1) * FH - 0.25, 0.6), 0.5)
		for w: float in [-1.0, 1.0]:
			m._both(Vector3(w * hw, i * FH + 2.3, 0.4), w * PI / 2, OldTown.PAINT[3])
		if i > 0:
			m._both(Vector3(0.0, i * FH + 1.8, hw), 0.0, OldTown.PAINT[3])
	for sx: float in [-1.0, 1.0]:  # guaritas nos cantos
		for sz: float in [-1.0, 1.0]:
			var p := Vector3(sx * (hw + 0.1), full - 1.6, sz * (hw + 0.1))
			k.cone(0.25, 0.85, 1.2, p, col.lightened(0.04), 10)
			k.cone(0.85, 0.85, 2.6, p + Vector3.UP * 1.2, col, 10)
			k.cone(1.05, 0.0, 1.9, p + Vector3.UP * 3.8, SLATE, 10)
			v._solid_round(at * p, 0.85, 4.0)
	v.rooms["menagem"] = {"at": at, "inv": at.affine_inverse(), "half": Vector2(hw, hw), "h": full - 0.3, "stone": true, "door": at * Vector3(0, 0, hw)}
	v.doors.append([at * Vector3(0, 0, hw), at.basis * Vector3.BACK])
	m.door(0.0, hw, OldTown.SAND, Valley.WOOD)
	# moveis: guarda, deposito, quarto do vigia
	m.table(Vector3(1.6, 0, -1.6), Vector2(1.3, 0.8))
	m.candle(Vector3(1.6, 0.86, -1.6))
	m.crate(Vector3(-1.4, FH + 0.03, 0.2), 0.9)
	m.barrel(Vector3(-1.4, FH + 0.03, 1.2))
	m.sacks(Vector3(-3.3, FH + 0.03, 2.4), 3)
	m.bed(Vector3(1.5, FH * 2 + 0.03, -0.3))
	m.loot(Vector3(-2.8, FH * 3 + 0.08, 2.6), "bau", {"kunai_pequena": 8, "remedio": 1}, PI)
	# mastro com bandeira
	k.cone(0.07, 0.04, 5.0, Vector3(2.2, full, 2.2), Valley.WOOD, 6)
	k.box(Vector3(1.7, 0.95, 0.03), Vector3(3.05, full + 4.3, 2.2), Homes.RED)
	m.finish()
