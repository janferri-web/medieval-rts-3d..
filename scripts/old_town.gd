class_name OldTown
extends RefCounted
## Cidade velha do Vale das Pedras Altas: casas de pedra coladas umas nas
## outras em tres niveis, becos com arcos, muros de arrimo, escadarias e
## pedras gigantes no meio das casas. As casas fechadas entram em malhas por
## quarteirao (poucas chamadas de desenho) e todo telhado aguenta quem anda.

const SAND := Color(0.6, 0.49, 0.35, 0.5)  # pedra dourada
const TILES := [Color(0.6, 0.31, 0.19, 0.8), Color(0.54, 0.3, 0.21, 0.8), Color(0.64, 0.36, 0.22, 0.8)]
const PAINT := [Color(0.42, 0.1, 0.08, 0.6), Color(0.16, 0.28, 0.26, 0.6), Color(0.2, 0.26, 0.36, 0.6), Color(0.36, 0.24, 0.14, 0.6)]
const LOW := 4.5  # cais, praca e igreja
const MID := 11.0  # bairro alto
const TERR := 18.5  # terraco da igreja grande, a meia altura do paredao
const TOP := 36.0  # castelo
const FLAT := 0.42  # inclinacao do telhado: altura por metro de meia largura

## Casas fechadas: [x, z, frente, fundo, beiral, giro, cumeeira de lado, nivel, lados a vista]
## Lados: f frente, b fundo, l esquerda, r direita (vistos de dentro da casa).
const E := PI / 2
const HOUSES := [
	# encostadas no muro do bairro alto: do muro se passa direto ao telhado
	[-63.15, 185.1, 7.4, 6.3, 6.5, E, true, LOW, "fr"], [-63.2, 177.7, 7.6, 6.2, 7.2, E, true, LOW, "f"], [-63.1, 170.2, 7.6, 6.4, 6.6, E, true, LOW, "f"], [-63.2, 162.9, 7.2, 6.2, 7.4, E, false, LOW, "flr"],
	[-63.15, 199.1, 7.9, 6.3, 6.7, E, true, LOW, "fl"], [-63.2, 206.9, 7.8, 6.2, 7.3, E, false, LOW, "fr"],
	# rua do sul
	[-51.5, 163.2, 7.5, 7.8, 5.7, -E, true, LOW, "fbr"], [-51.4, 170.7, 7.7, 7.6, 5.2, -E, true, LOW, "fb"], [-51.5, 178.0, 7.2, 7.8, 6.0, -E, true, LOW, "fbl"],
	[-41.8, 172.1, 6.2, 6.4, 5.2, -E, true, LOW, "fbr"], [-41.7, 178.3, 6.4, 6.2, 6.0, -E, false, LOW, "fbl"],
	[-31.9, 171.1, 8.8, 8.2, 5.4, -E, true, LOW, "fblr"],
	# lado leste da praca
	[-33.3, 194.2, 9.2, 10.4, 6.0, -E, false, LOW, "fblr"], [-33.4, 203.9, 6.0, 10.2, 5.3, -E, false, LOW, "fbl"],
	# norte, no caminho da ponte e dos penhascos
	[-30.0, 222.0, 9.0, 7.0, 5.4, 0.04, true, LOW, "fblr"], [-42.0, 238.6, 8.0, 7.8, 6.1, PI, false, LOW, "fblr"], [-29.4, 240.2, 8.0, 7.0, 5.0, PI + 0.06, true, LOW, "fblr"],
	[-55.6, 239.6, 9.0, 7.8, 5.2, PI - 0.03, true, LOW, "fbl"], [-64.2, 240.0, 8.0, 7.6, 6.0, PI + 0.05, false, LOW, "fbr"],
	# bairro alto, fileira do mirante
	[-74.5, 176.3, 9.5, 7.4, 5.3, E, true, MID, "fb"], [-74.4, 168.2, 7.2, 7.6, 6.2, -E, false, MID, "fbl"],
	[-74.6, 207.2, 8.6, 7.4, 5.4, -E, true, MID, "fb"], [-74.4, 215.7, 8.6, 7.6, 6.3, E, false, MID, "fb"], [-74.5, 222.8, 5.8, 7.4, 5.2, -E, true, MID, "fbr"],
	# bairro alto, fileira do castelo
	[-85.2, 217.8, 5.4, 8.0, 5.9, E, true, MID, "fb"], [-85.2, 223.0, 5.2, 8.0, 5.1, E, true, MID, "fbl"], [-85.3, 167.0, 5.2, 8.0, 3.0, E, true, MID, "fr"],
]

## Arcos por cima da rua: [x, z, vao, fundo, topo, giro, nivel]. O topo e passagem.
const ARCHES := [
	[-57.7, 170.4, 4.8, 3.4, 4.7, 0.0, LOW], [-32.0, 186.8, 5.8, 3.6, 5.4, E, LOW], [-46.3, 177.8, 2.8, 2.6, 5.2, 0.0, LOW], [-33.6, 199.9, 2.4, 3.0, 5.0, E, LOW],
	[-74.5, 192.0, 5.4, 3.8, 5.4, E, MID], [-79.7, 176.0, 3.2, 2.6, 5.2, 0.0, MID], [-79.7, 216.0, 3.2, 2.8, 5.3, 0.0, MID],
]

## Pedras gigantes: [centro, tamanho, giro]
const BOULDERS := [
	[Vector3(-64.3, 7.4, 219.6), Vector3(5.6, 8.6, 10.0), 0.1], [Vector3(-85.6, 17.1, 166.6), Vector3(10.0, 7.6, 9.0), 0.35], [Vector3(-80.5, 7.6, 159.4), Vector3(10.0, 12.0, 6.6), -0.1],
	[Vector3(-71.6, 7.4, 229.6), Vector3(7.0, 11.0, 6.0), 0.3], [Vector3(-97.6, 11.6, 230.4), Vector3(10.0, 17.0, 7.0), 0.1], [Vector3(-72.8, 6.4, 242.0), Vector3(8.6, 7.4, 7.8), 0.5],
	[Vector3(-98.0, 13.0, 159.4), Vector3(11.0, 14.0, 7.0), -0.2], [Vector3(-49.6, 5.4, 230.0), Vector3(3.6, 3.6, 3.4), 0.8],
]

var v: PedrasAltas
var kits := {}
var footprints: Array = []  # [transformacao inversa, meia frente, meio fundo, centro]


func kit(x: float, z: float) -> MeshKit:
	var key := Vector2i(floori(x / 26.0), floori(z / 30.0))
	if not kits.has(key):
		kits[key] = MeshKit.new()
	return kits[key]


## Nivel do chao da cidade: [altura, quanto manda (0 a 1)]. A grade do relevo
## e de 2 m; cada degrau fica escondido dentro de um muro de arrimo.
static func level(x: float, z: float) -> Vector2:
	if x > -66.0 or z <= 160.0 or z >= 230.0:
		return Vector2(LOW, 0.0)
	var side := minf(smoothstep(160.0, 162.0, z), 1.0 - smoothstep(228.0, 230.0, z))
	return Vector2(lerpf(lerpf(MID, TERR, 1.0 - smoothstep(-94.0, -92.0, x)), TOP, 1.0 - smoothstep(-110.0, -108.0, x)), side * (1.0 - smoothstep(-68.0, -66.0, x)))


## A encosta: o pe da montanha comeca atras das casas de baixo, sobe junto com
## a cidade e continua por tras do castelo ate encostar na montanha.
static func slope(x: float, z: float) -> float:
	if x > -62.0:
		return -50.0
	var up := maxf(-74.0 - x, 0.0)
	var h := LOW * (1.0 - smoothstep(-74.0, -62.0, x)) + minf(up, 60.0) * 0.23
	h *= smoothstep(136.0, 160.0, z) * (1.0 - smoothstep(228.0, 241.0, z))
	return h


## Chao calcado: 1 dentro da cidade, some aos poucos na borda.
static func paved(x: float, z: float) -> float:
	var a := maxf(maxf(-68.0 - x, x + 21.0), maxf(157.0 - z, z - 234.0))
	var b := maxf(maxf(-147.0 - x, x + 66.0), maxf(161.0 - z, z - 229.0))
	return 1.0 - smoothstep(-1.0, 3.0, minf(a, b))


func build() -> void:
	for h: Array in HOUSES:
		_house(h)
	for a: Array in ARCHES:
		_arch(a)
	_terraces()
	_extras()
	var rocks := RockKit.new()
	for b: Array in BOULDERS:
		boulder(rocks, b[0], b[1], b[2])
	var mr := MeshInstance3D.new()
	mr.mesh = rocks.mesh()
	v.add_child(mr)
	for key in kits:
		var mi := MeshInstance3D.new()
		mi.mesh = (kits[key] as MeshKit).mesh()
		v.add_child(mi)


func boulder(kit3: RockKit, p: Vector3, size: Vector3, yaw: float) -> void:
	var xf := Transform3D(Basis(Vector3.UP, yaw), p)
	var hull := kit3.rock(xf, size, int(absf(p.x * 71.0 + p.z * 13.0)) + 3, Color(0.55, 0.5, 0.45), 0.7, 10, false)
	var cs := CollisionShape3D.new()
	var shape := ConvexPolygonShape3D.new()
	shape.points = hull
	cs.shape = shape
	cs.transform = xf
	v.solids.add_child(cs)


# ------------------------------------------------------------------ casas

func _house(h: Array) -> void:
	var w: float = h[2]
	var l: float = h[3]
	var top: float = h[4]
	var at := Transform3D(Basis(Vector3.UP, h[5]), Vector3(h[0], h[7], h[1]))
	var k := kit(h[0], h[1])
	var r := v.rng
	# cada casa com a sua pedra: da dourada a cinza, mais clara ou mais escura
	var tone := r.randf_range(-0.12, 0.14)
	var col := SAND.lerp(Color(0.52, 0.49, 0.45, 0.5), pow(r.randf(), 1.4) * 0.95)
	col = col.lightened(tone) if tone > 0.0 else col.darkened(-tone)
	footprints.append([at.affine_inverse(), w / 2, l / 2, at.origin])
	k.xf = at
	k.box(Vector3(w, top + 1.2, l), Vector3(0, top / 2 - 0.6, 0), col)
	k.box(Vector3(w + 0.18, 1.7, l + 0.18), Vector3(0, -0.15, 0), col.darkened(0.14))
	k.box(Vector3(w + 0.14, 0.16, l + 0.14), Vector3(0, top - 0.06, 0), col.lightened(0.1))
	if top > 4.4:
		k.box(Vector3(w + 0.1, 0.12, l + 0.1), Vector3(0, 2.95, 0), col.lightened(0.08))
	v._solid(at, Vector3(w, top + 1.0, l), Vector3(0, top / 2 - 0.5, 0))
	roof(k, at, w, l, top, h[6], TILES[r.randi() % 3], col)
	k.xf = at
	# porta em arco, com degrau
	var dx := r.randf_range(-0.2, 0.2) * w
	var paint: Color = PAINT[r.randi() % 4]
	var fz := l / 2
	for i in 7:
		var a := PI * i / 6.0
		k.box(Vector3(0.3, 0.34, 0.2), Vector3(dx + cos(a) * 0.68, 1.62 + sin(a) * 0.62, fz + 0.04), col.lightened(0.16), 0.0, a + PI / 2)
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.28, 1.65, 0.2), Vector3(dx + s * 0.68, 0.82, fz + 0.04), col.lightened(0.16))
	k.box(Vector3(1.1, 1.75, 0.1), Vector3(dx, 0.87, fz + 0.03), paint)
	k.box(Vector3(0.8, 0.4, 0.1), Vector3(dx, 1.88, fz + 0.025), paint)
	k.box(Vector3(0.06, 0.1, 0.08), Vector3(dx + 0.36, 1.0, fz + 0.1), Interiors.IRON)
	k.box(Vector3(1.7, 0.16, 0.5), Vector3(dx, 0.08, fz + 0.2), col.darkened(0.05))
	# janelas em cada lado a vista
	var sides := {"f": [0.0, w, l / 2], "b": [PI, w, l / 2], "l": [-E, l, w / 2], "r": [E, l, w / 2]}
	for s: String in h[8]:
		var yaw: float = sides[s][0]
		var span: float = sides[s][1]
		var reach: float = sides[s][2]
		var out := Vector3(sin(yaw), 0, cos(yaw))
		var along := Vector3(cos(yaw), 0, -sin(yaw))
		var n := maxi(1, int(span / 3.0))
		for fl in 3:
			var y := 1.7 + fl * 2.75
			if y > top - 0.75:
				break
			for i in n:
				var u := (i + 0.5) / n * span - span / 2 + r.randf_range(-0.2, 0.2)
				if fl == 0 and s == "f" and absf(u - dx) < 1.75 or r.randf() < 0.16:
					continue
				var p := out * reach + along * u + Vector3.UP * y
				v._window(k, p + out * 0.02, yaw, paint.lerp(PAINT[3], 0.3))
				k.xf = at
				if r.randf() < 0.3 and fl > 0:  # floreira
					k.xf = at * Transform3D(Basis(Vector3.UP, yaw), p)
					k.box(Vector3(1.0, 0.2, 0.26), Vector3(0, -0.72, 0.18), Valley.WOOD)
					for f in 6:
						k.cone(0.09, 0.02, 0.2, Vector3(-0.4 + f * 0.16, -0.63, 0.18), Color(0.2, 0.3, 0.12) if f % 2 else Color(0.5, 0.12, 0.1), 5)
					k.xf = at
	k.xf = Transform3D.IDENTITY


## Telhado baixo de duas aguas, firme. side = cumeeira paralela a frente.
func roof(k: MeshKit, at: Transform3D, w: float, l: float, y: float, side: bool, tile: Color, wall: Color) -> void:
	var span := l if side else w
	var run := w if side else l
	var f := at * Transform3D(Basis(Vector3.UP, E if side else 0.0), Vector3(0, y, 0))
	var rise := span / 2 * FLAT
	k.xf = f
	k.gable(span, run, rise, Vector3.ZERO, tile, wall, 0.32, 0.2)
	wedge(v, f, span / 2 + 0.3, rise, run / 2 + 0.3, 0.2)
	# chamine
	var cp := Vector3(span * 0.2, rise * 0.6, run * v.rng.randf_range(-0.3, 0.3))
	k.box(Vector3(0.7, 1.7, 0.6), cp + Vector3.UP * 0.5, wall.darkened(0.08))
	k.box(Vector3(0.86, 0.12, 0.76), cp + Vector3.UP * 1.36, wall.lightened(0.05))
	v._solid(f, Vector3(0.7, 1.7, 0.6), cp + Vector3.UP * 0.5)
	if v.rng.randf() < 0.4:
		v.smokes.append(f * (cp + Vector3.UP * 1.5))
	k.xf = Transform3D.IDENTITY


## Prisma macico de telhado: meia largura (com beiral), altura e meio comprimento.
static func wedge(map: Valley, f: Transform3D, hx: float, rise: float, hz: float, up: float) -> void:
	var pts := PackedVector3Array()
	for z: float in [-hz, hz]:
		pts.append_array([Vector3(-hx, up - 0.3 * FLAT, z), Vector3(hx, up - 0.3 * FLAT, z), Vector3(0, rise + up, z), Vector3(-hx, -0.2, z), Vector3(hx, -0.2, z)])
	var cs := CollisionShape3D.new()
	var shape := ConvexPolygonShape3D.new()
	shape.points = pts
	cs.shape = shape
	cs.transform = f
	map.solids.add_child(cs)


# ------------------------------------------------------------------ rua

func _arch(a: Array) -> void:
	var at := Transform3D(Basis(Vector3.UP, a[5]), Vector3(a[0], a[6], a[1]))
	var k := kit(a[0], a[1])
	k.xf = at
	arch(k, a[2], a[3], minf(2.3, a[4] - 0.6 - a[2] * 0.36), a[4], SAND.darkened(0.04))
	for s: float in [-1.0, 1.0]:  # mureta dos dois lados de quem passa por cima
		k.box(Vector3(a[2], 0.5, 0.25), Vector3(0, a[4] + 0.25, s * (a[3] / 2 - 0.12)), SAND.lightened(0.06))
		v._solid(at, Vector3(a[2], 0.5, 0.25), Vector3(0, a[4] + 0.25, s * (a[3] / 2 - 0.12)))
		if a[4] > 5.1:
			v._window(k, Vector3(0, a[4] - 0.75, s * a[3] / 2), 0.0 if s > 0.0 else PI, PAINT[3])
			k.xf = at
	k.xf = Transform3D.IDENTITY
	v._solid(at, Vector3(a[2] + 0.4, 1.0, a[3]), Vector3(0, a[4] - 0.5, 0))
	footprints.append([at.affine_inverse(), a[2] / 2, a[3] / 2, at.origin])


## Arco de volta redonda achatado, em colunas; vao ao longo de x.
static func arch(k: MeshKit, w: float, d: float, spring: float, top: float, col: Color) -> void:
	const N := 12
	var high := w * 0.36
	for i in N:
		var u0 := float(i) / N * 2.0 - 1.0
		var u1 := float(i + 1) / N * 2.0 - 1.0
		var y0 := spring + sqrt(maxf(1.0 - u0 * u0, 0.0)) * high
		var y1 := spring + sqrt(maxf(1.0 - u1 * u1, 0.0)) * high
		var x0 := u0 * w / 2
		var x1 := u1 * w / 2
		for s: float in [-1.0, 1.0]:
			var z := s * d / 2
			k.quad(Vector3(x0, y0, z), Vector3(x1, y1, z), Vector3(x1, top, z), Vector3(x0, top, z), Vector3(0, 0, s), col)
			var z2 := z + s * 0.06  # aduelas
			k.quad(Vector3(x0, y0, z2), Vector3(x1, y1, z2), Vector3(x1 * 1.09, y1 + 0.34, z2), Vector3(x0 * 1.09, y0 + 0.34, z2), Vector3(0, 0, s), col.lightened(0.14))
		k.quad(Vector3(x0, y0, -d / 2 - 0.06), Vector3(x1, y1, -d / 2 - 0.06), Vector3(x1, y1, d / 2 + 0.06), Vector3(x0, y0, d / 2 + 0.06), Vector3(-(u0 + u1), -1.0, 0), col.darkened(0.12))
	k.quad(Vector3(-w / 2, top, -d / 2), Vector3(w / 2, top, -d / 2), Vector3(w / 2, top, d / 2), Vector3(-w / 2, top, d / 2), Vector3.UP, col)


## Escadaria macica de pedra: sobe de `a` ate `b` (pontos no meio da pista).
func steps(k: MeshKit, a: Vector3, b: Vector3, w: float, col: Color, walls := true) -> void:
	var flat := Vector2(b.x - a.x, b.z - a.z)
	var run := flat.length()
	var rise := b.y - a.y
	var at := Transform3D(Basis(Vector3.UP, atan2(flat.x, flat.y)), a)
	k.xf = at
	var n := maxi(2, roundi(rise / 0.2))
	for i in n:
		var y := rise * (i + 1) / n
		k.box(Vector3(w, y + 0.6, run / n), Vector3(0, y / 2 - 0.3, run * (i + 0.5) / n), col.lightened(0.05 if i % 2 else 0.0))
	var pts := PackedVector3Array()
	for x: float in [-w / 2, w / 2]:
		pts.append_array([Vector3(x, -0.6, -0.25), Vector3(x, 0.0, -0.25), Vector3(x, rise + 0.02, run), Vector3(x, -0.6, run)])
	var cs := CollisionShape3D.new()
	var shape := ConvexPolygonShape3D.new()
	shape.points = pts
	cs.shape = shape
	cs.transform = at
	v.solids.add_child(cs)
	if walls:
		var tilt := Transform3D(Basis.looking_at(Vector3(0, rise, run), Vector3.UP), Vector3(0, rise / 2, run / 2))
		for s: float in [-1.0, 1.0]:
			k.xf = at * tilt
			var ln := Vector2(run, rise).length()
			k.box(Vector3(0.35, 1.5, ln), Vector3(s * (w / 2 + 0.12), 0.1, 0), col)
			k.box(Vector3(0.45, 0.12, ln), Vector3(s * (w / 2 + 0.12), 0.9, 0), col.lightened(0.12))
			v._solid(at * tilt, Vector3(0.35, 1.6, ln), Vector3(s * (w / 2 + 0.12), 0.1, 0))
	k.xf = Transform3D.IDENTITY


## Muro de arrimo reto, com pequena inclinacao aparente e capa em cima.
func retain(a: Vector2, b: Vector2, y0: float, y1: float, thick: float) -> void:
	var c := (a + b) / 2
	var l := a.distance_to(b)
	var yaw := atan2(b.x - a.x, b.y - a.y)
	var k := kit(c.x, c.y)
	k.box(Vector3(thick, y1 - y0, l), Vector3(c.x, (y0 + y1) / 2, c.y), SAND.darkened(0.12), yaw)
	k.box(Vector3(thick + 0.16, 0.16, l + 0.05), Vector3(c.x, y1 - 0.02, c.y), SAND.lightened(0.04), yaw)
	v._solid(Transform3D.IDENTITY, Vector3(thick, y1 - y0 + 0.06, l), Vector3(c.x, (y0 + y1) / 2 + 0.03, c.y), yaw)


func parapet(a: Vector2, b: Vector2, y: float) -> void:
	var c := (a + b) / 2
	var l := a.distance_to(b)
	var yaw := atan2(b.x - a.x, b.y - a.y)
	var k := kit(c.x, c.y)
	k.box(Vector3(0.4, 0.85, l), Vector3(c.x, y + 0.42, c.y), SAND.darkened(0.05), yaw)
	k.box(Vector3(0.54, 0.12, l + 0.06), Vector3(c.x, y + 0.88, c.y), SAND.lightened(0.1), yaw)
	v._solid(Transform3D.IDENTITY, Vector3(0.4, 0.95, l), Vector3(c.x, y + 0.46, c.y), yaw)


func _terraces() -> void:
	# bairro alto sobre a praca; no meio, a escadaria
	for z: Array in [[160.0, 189.4], [194.6, 230.0]]:
		retain(Vector2(-67.2, z[0]), Vector2(-67.2, z[1]), 2.5, MID, 1.8)
	retain(Vector2(-68.0, 161.0), Vector2(-93.0, 161.0), 1.5, MID, 2.2)
	retain(Vector2(-68.0, 229.0), Vector2(-93.0, 229.0), 1.5, MID, 2.2)
	parapet(Vector2(-67.0, 160.3), Vector2(-92.0, 160.3), MID)
	parapet(Vector2(-67.0, 229.7), Vector2(-92.0, 229.7), MID)
	# mureta do mirante: aberta na altura de cada telhado
	for z: Array in [[160.3, 161.8], [163.6, 169.4], [171.0, 176.9], [178.5, 184.3], [185.9, 189.4], [194.6, 198.3], [199.9, 206.1], [207.7, 229.7]]:
		parapet(Vector2(-66.6, z[0]), Vector2(-66.6, z[1]), MID)
	steps(kit(-62, 192), Vector3(-56.8, LOW, 192), Vector3(-68.0, MID, 192), 4.9, SAND)
	retain(Vector2(-67.2, 189.4), Vector2(-67.2, 194.6), 2.5, MID - 1.2, 1.8)
	steps(kit(-86, 192), Vector3(-82.0, MID, 192), Vector3(-94.0, TERR, 192), 4.2, SAND)
	# escadas de fora: do beco ate o beiral, comeco do caminho pelos telhados
	steps(kit(-90, 172), Vector3(-90.55, MID, 166.8), Vector3(-90.55, MID + 5.5, 177.4), 1.9, SAND.darkened(0.05), false)
	_landing(Vector3(-90.55, MID + 5.5, 178.6), Vector3(2.2, 0, 2.4), MID)
	steps(kit(-90, 214), Vector3(-90.55, MID, 203.8), Vector3(-90.55, MID + 6.2, 213.3), 1.9, SAND.darkened(0.05), false)
	_landing(Vector3(-90.55, MID + 6.2, 214.6), Vector3(2.2, 0, 2.6), MID)
	steps(kit(-46, 170), Vector3(-46.3, LOW, 161.0), Vector3(-46.3, LOW + 5.1, 171.6), 1.5, SAND.darkened(0.05), false)
	_landing(Vector3(-46.3, LOW + 5.1, 172.7), Vector3(2.6, 0, 2.2), LOW, true)


## Patamar no fim da escada; vazado embaixo quando o beco passa por la.
func _landing(p: Vector3, size: Vector3, base: float, open := false) -> void:
	var k := kit(p.x, p.z)
	var h := 0.4 if open else p.y - base + 0.4
	k.box(Vector3(size.x, h, size.z), p - Vector3.UP * h / 2, SAND.darkened(0.03))
	v._solid(Transform3D.IDENTITY, Vector3(size.x, h, size.z), p - Vector3.UP * h / 2)


func _extras() -> void:
	var m := Homes.make(v, Transform3D.IDENTITY, "rua", Vector2.ONE)
	# caixas e barris nos cantos (alguns servem de degrau)
	for c: Array in [[-59.2, 180.9, LOW, 0.9], [-59.3, 196.2, LOW, 1.0], [-46.9, 182.8, LOW, 1.1], [-39.5, 182.4, LOW, 0.8], [-37.8, 199.9, LOW, 0.9], [-26.8, 175.0, LOW, 1.1], [-26.7, 191.0, LOW, 0.9],
			[-39.6, 205.2, LOW, 0.8], [-78.6, 194.0, MID, 1.0], [-81.6, 195.9, MID, 0.8], [-70.3, 173.2, MID, 0.8], [-70.3, 210.0, MID, 0.9], [-90.6, 221.6, MID, 1.0], [-50.8, 235.0, LOW, 0.9]]:
		m.k = kit(c[0], c[1])
		var p := Vector3(c[0], c[2], c[1])
		m.crate(p, c[3])
		m.barrel(p + Vector3(0.15, 0, 0.95))
	# roupa no varal entre as casas
	for s: Array in [[-55.6, -59.8, 176.2, LOW + 3.7], [-78.1, -81.3, 183.4, MID + 4.9], [-78.1, -81.3, 209.6, MID + 4.8], [-38.7, -36.4, 172.6, LOW + 4.2], [-78.1, -81.3, 170.8, MID + 4.6]]:
		var k := kit(s[0], s[2])
		var l: float = absf(s[1] - s[0])
		var mid := Vector3((s[0] + s[1]) / 2, s[3], s[2])
		k.box(Vector3(l, 0.025, 0.025), mid, Color(0.45, 0.4, 0.3))
		var n := int(l / 0.75)
		for i in n:
			var cw := v.rng.randf_range(0.4, 0.62)
			var ch := v.rng.randf_range(0.5, 0.95)
			k.box(Vector3(cw, ch, 0.03), mid + Vector3(-l / 2 + (i + 0.5) * l / n, -ch / 2, 0), [Color(0.7, 0.66, 0.56, 0.1), Color(0.44, 0.16, 0.12, 0.1), Color(0.24, 0.3, 0.38, 0.1), Color(0.56, 0.46, 0.28, 0.1)][v.rng.randi() % 4])
