class_name ValeShapes
extends RefCounted
## Formas do Vale das Serpentes, todas feitas por contas: colunas de basalto,
## arvores, raizes, plantas, corpo e pele de serpente.

var v := PackedVector3Array()
var n := PackedVector3Array()
var c := PackedColorArray()
var u := PackedVector2Array()
var ix := PackedInt32Array()

const STONE := Color(0.37, 0.38, 0.42)
const IVY := 3
const SPRIG := 0


static func lin(col: Color, sway := 0.0) -> Color:
	var l := col.srgb_to_linear()
	l.a = sway
	return l


func vert(p: Vector3, nn: Vector3, col: Color, uv: Vector2) -> int:
	v.append(p)
	n.append(nn)
	c.append(col)
	u.append(uv)
	return v.size() - 1


func add_to(m: ArrayMesh, mat: Material) -> ArrayMesh:
	if v.is_empty():
		return m
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_NORMAL] = n
	arr[Mesh.ARRAY_COLOR] = c
	arr[Mesh.ARRAY_TEX_UV] = u
	arr[Mesh.ARRAY_INDEX] = ix
	var st := SurfaceTool.new()
	st.create_from_arrays(arr)
	st.generate_tangents()
	st.commit(m)
	m.surface_set_material(m.get_surface_count() - 1, mat)
	return m


func mesh(mat: Material) -> ArrayMesh:
	return add_to(ArrayMesh.new(), mat)


## Quatro cantos em volta, vistos do lado de `out`; uv em metros.
func quad(a: Vector3, b: Vector3, d: Vector3, e: Vector3, out: Vector3, col: Color, uv0 := Vector2.ZERO) -> void:
	var nn := (b - a).cross(e - a).normalized()
	if nn.dot(out) < 0.0:
		nn = -nn
	var w := a.distance_to(b)
	var h := a.distance_to(e)
	var o := v.size()
	vert(a, nn, col, uv0)
	vert(b, nn, col, uv0 + Vector2(w, 0))
	vert(d, nn, col, uv0 + Vector2(w, h))
	vert(e, nn, col, uv0 + Vector2(0, h))
	_face(o, o + 1, o + 2, nn)
	_face(o, o + 2, o + 3, nn)


## A frente, no motor, e o lado de onde se ve no sentido do relogio.
func _face(a: int, b: int, d: int, out: Vector3) -> void:
	if (v[b] - v[a]).cross(v[d] - v[a]).dot(out) > 0.0:
		ix.append_array([a, d, b])
	else:
		ix.append_array([a, b, d])


func box(xf: Transform3D, size: Vector3, col: Color) -> void:
	var h := size * 0.5
	for ax in 3:
		for s: float in [-1.0, 1.0]:
			var nn := Vector3.ZERO
			nn[ax] = s
			var a := Vector3.ZERO
			var b := Vector3.ZERO
			a[(ax + 1) % 3] = h[(ax + 1) % 3]
			b[(ax + 2) % 3] = h[(ax + 2) % 3]
			var o := nn * h
			quad(xf * (o - a - b), xf * (o + a - b), xf * (o + a + b), xf * (o - a + b), xf.basis * nn, col)


## Tubo por uma linha de pontos. `lumps` = quanto o contorno e irregular.
func tube(pts: Array, radii: Array, sides: int, col: Color, lumps := 0.0, seed_n := 1, flat := 1.0) -> void:
	var o := v.size()
	var along := 0.0
	var ref := Vector3.UP
	for i in pts.size():
		var dir: Vector3 = (pts[mini(i + 1, pts.size() - 1)] - pts[maxi(i - 1, 0)]).normalized()
		if absf(dir.dot(ref)) > 0.95:
			ref = Vector3.RIGHT if absf(dir.x) < 0.9 else Vector3.BACK
		var side := ref.cross(dir).normalized()
		var up := dir.cross(side)
		if i > 0:
			along += pts[i].distance_to(pts[i - 1])
		for s in sides + 1:
			var a := TAU * s / sides
			var r: float = radii[i] * (1.0 + lumps * (sin(a * 3.0 + seed_n + along * 0.7) * 0.6 + sin(a * 5.0 - seed_n * 2.0 - along * 0.9) * 0.4))
			var d := side * sin(a) + up * cos(a) * flat
			var tone := 1.0 - lumps * 0.9 * (0.5 - 0.5 * sin(a * 3.0 + seed_n + along * 0.7))
			vert(pts[i] + d * r, d.normalized(), Color(col.r * tone, col.g * tone, col.b * tone, col.a), Vector2(along, a * maxf(radii[0], 0.12)))
	for i in pts.size() - 1:
		for s in sides:
			var a := o + i * (sides + 1) + s
			var out := n[a] + n[a + 1]
			_face(a, a + 1, a + sides + 2, out)
			_face(a, a + sides + 2, a + sides + 1, out)


## Curva suave pelos pontos dados.
static func curve(pts: Array, steps: int) -> Array:
	var list: Array = []
	for i in pts.size() - 1:
		var p0: Vector3 = pts[maxi(i - 1, 0)]
		var p3: Vector3 = pts[mini(i + 2, pts.size() - 1)]
		for s in steps:
			list.append((pts[i] as Vector3).cubic_interpolate(pts[i + 1], p0, p3, float(s) / steps))
	list.append(pts[-1])
	return list


static func ramp(a: float, b: float, count: int, bend := 1.0) -> Array:
	var r: Array = []
	for i in count:
		r.append(lerpf(a, b, pow(float(i) / (count - 1), bend)))
	return r


## Folha do atlas num quadrado virado para `face`.
func card(at: Vector3, basis: Basis, size: Vector2, quad_n: int, col: Color, nn: Vector3) -> void:
	var o := v.size()
	for q: Vector2 in [Vector2(-1, 1), Vector2(1, 1), Vector2(1, -1), Vector2(-1, -1)]:
		var t := Vector2(q.x * 0.5 + 0.5, 0.5 - q.y * 0.5) * 0.985 + Vector2(0.0075, 0.0075)
		vert(at + basis * Vector3(q.x * size.x, q.y * size.y, 0), nn, col, (t + Vector2(quad_n % 2, quad_n / 2)) * 0.5)
	ix.append_array([o, o + 1, o + 2, o, o + 2, o + 3])


# ------------------------------------------------------------------ basalto

## Feixe de colunas de seis lados, umas mais altas que as outras. Altura do meio
## = `tall`; nasce em y = -2. `rich`: com hera e musgo.
static func columns(seed_n: int, rings: int, tall: float, r: float, taper: float, vines: int) -> ArrayMesh:
	var r_n := RandomNumberGenerator.new()
	r_n.seed = seed_n
	var k := ValeShapes.new()
	var ivy := ValeShapes.new()
	for q in range(-rings, rings + 1):
		for s in range(-rings, rings + 1):
			var hexd := maxi(absi(q), maxi(absi(s), absi(q + s)))
			if hexd > rings or (hexd == rings and r_n.randf() < 0.22):
				continue
			var at := Vector3(r * 1.72 * (q + s * 0.5), 0, r * 1.5 * s) + Vector3(r_n.randf_range(-0.1, 0.1), 0, r_n.randf_range(-0.1, 0.1)) * r
			var far := float(hexd) / maxf(rings, 1.0)
			var h := tall * (1.0 - taper * pow(far, 1.2)) * r_n.randf_range(0.8, 1.05)
			var lean := Vector3(at.x, 0, at.z) * 0.12 + Vector3(r_n.randf_range(-0.2, 0.2), 0, r_n.randf_range(-0.2, 0.2))
			var tone := r_n.randf_range(0.78, 1.15)
			var turn := r_n.randf_range(-0.12, 0.12)
			var levels := 1
			var ring := func(f: float, w: float) -> Array:
				var list: Array = []
				for i in 6:
					var a := PI / 6.0 + i * PI / 3.0 + turn
					list.append(at + lean * (1.0 - f) + Vector3(cos(a) * r * w, lerpf(-7.0, h, f) + (0.12 * sin(i * 2.1 + seed_n) if f > 0.99 else 0.0), sin(a) * r * w))
				return list
			var low: Array = ring.call(0.0, 1.0)
			for l in levels:
				var f1 := (l + 1.0) / levels
				var high: Array = ring.call(f1 - (0.02 if l == levels - 1 else 0.0), 0.98 - 0.03 * l)
				for i in 6:
					var j := (i + 1) % 6
					var out: Vector3 = (low[i] + low[j]) * 0.5 - at - lean
					out.y = 0.0
					var t := tone * (0.86 + 0.14 * sin(i * 2.7 + q * 3.1)) * lerpf(0.55, 1.0, minf(f1 * 1.6, 1.0))
					k.quad(low[i], low[j], high[j], high[i], out, Color(STONE.r * t, STONE.g * t, STONE.b * t, 0.55), Vector2(i * r + q * 3.3, low[i].y + s * 1.7))
				low = high
			var top: Array = ring.call(1.0, 0.86)
			var mid := Vector3.ZERO
			for i in 6:
				mid += top[i] / 6.0
			for i in 6:
				var j := (i + 1) % 6
				var t := tone * 1.1
				var col := Color(STONE.r * t, STONE.g * t, STONE.b * t, 0.95)
				k.quad(low[i], low[j], top[j], top[i], (low[i] - mid) * 0.4 + Vector3.UP, col, Vector2(i * r, 0))
				var o := k.v.size()
				for p: Vector3 in [top[i], top[j], mid]:
					k.vert(p, Vector3.UP, col, Vector2(p.x, p.z))
				k._face(o, o + 1, o + 2, Vector3.UP)
			if vines > 0:  # hera caindo do alto, e tufos em cima
				var out := Vector3(at.x, 0, at.z)
				if hexd == rings and out.length() > 0.1 and r_n.randf() < 0.45:
					out = out.normalized()
					var g := lin(Color(0.38, 0.5, 0.14).lerp(Color(0.56, 0.62, 0.2), r_n.randf()), 0.25)
					var drop := h * r_n.randf_range(0.22, 0.5)
					var yaw := Basis.looking_at(-out, Vector3.UP)
					for step in ceili(drop / 1.9):
						ivy.card(at + lean * 0.3 + out * r * (1.07 + 0.05 * step) + Vector3.UP * (h - 0.75 - step * 1.7), yaw * Basis(Vector3.UP, r_n.randf_range(-0.3, 0.3)), Vector2(r * r_n.randf_range(0.8, 1.15), 1.05), IVY, g, (out + Vector3.UP * 0.4).normalized())
				if r_n.randf() < 0.6:
					var g := lin(Color(0.42, 0.52, 0.13).lerp(Color(0.62, 0.6, 0.18), r_n.randf()), 0.6)
					for i in 2:
						var d := Vector3(r_n.randfn(), 0.8, r_n.randfn()).normalized()
						ivy.card(mid + Vector3.UP * 0.35 + d * 0.3, Basis.looking_at(d, Vector3.RIGHT) * Basis(Vector3.BACK, r_n.randf() * TAU), Vector2.ONE * r * 1.05, SPRIG, g, Vector3(d.x * 0.4, 1, d.z * 0.4).normalized())
	return ivy.add_to(k.mesh(ValeMats.basalt()), ValeMats.leaf())


# ------------------------------------------------------------------ arvores

## Tufos de folhas em volta de `at`.
func puff(at: Vector3, wide: float, cards: int, big: float, a: Color, b: Color, rn: RandomNumberGenerator, core: Vector3) -> void:
	for i in cards:
		var d := Vector3(rn.randfn(), rn.randfn() * 0.65 + 0.2, rn.randfn()).normalized()
		var o := at + d * rn.randf_range(0.35, 0.95) * wide * Vector3(1, 0.62, 1)
		var face := (d + Vector3(rn.randf_range(-0.6, 0.6), rn.randf_range(0.0, 0.9), rn.randf_range(-0.6, 0.6))).normalized()
		var bs := Basis.looking_at(face, Vector3.UP if absf(face.y) < 0.95 else Vector3.RIGHT) * Basis(Vector3.BACK, rn.randf() * TAU)
		var sh := clampf(0.62 + d.y * 0.42 + (o.y - core.y) * 0.03, 0.34, 1.15)
		var col := lin(a.lerp(b, rn.randf()), 0.8)
		card(o, bs, Vector2.ONE * big * rn.randf_range(0.8, 1.2), SPRIG, Color(col.r * sh, col.g * sh, col.b * sh, 0.8), (d + (o - core).normalized() * 0.7 + Vector3.UP * 0.35).normalized())


## Arvore torta de copa larga. detail: 2 = perto, 1 = longe.
static func tree(seed_n: int, tall: float, wide: float, a: Color, b: Color, detail: int) -> ArrayMesh:
	var rn := RandomNumberGenerator.new()
	rn.seed = seed_n
	var wood := ValeShapes.new()
	var leaf := ValeShapes.new()
	var bark := Color(0.36, 0.27, 0.19, 0.45)
	var lean := Vector3(rn.randf_range(-0.9, 0.9), 0, rn.randf_range(-0.9, 0.9))
	var fork := Vector3(0, tall * 0.42, 0) + lean
	var trunk := curve([Vector3(0, -0.8, 0), Vector3(0, 0.3, 0), fork * 0.55 - lean * 0.5, fork], 2 if detail > 1 else 1)
	wood.tube(trunk, ramp(tall * 0.062, tall * 0.03, trunk.size(), 0.6), 6 if detail > 1 else 4, bark, 0.12 if detail > 1 else 0.0, seed_n)
	var core := Vector3(lean.x, tall * 0.72, lean.z)
	var arms := 7
	for i in arms:
		var ang := TAU * i / arms + rn.randf_range(-0.3, 0.3)
		var out := Vector3(sin(ang), 0, cos(ang)) * wide * rn.randf_range(0.5, 0.82)
		var at := core + out + Vector3.UP * rn.randf_range(-0.12, 0.12) * tall
		if i == 0:
			at = core + Vector3.UP * tall * 0.2
		if detail > 1:
			wood.tube(curve([fork, fork.lerp(at, 0.5) + Vector3.UP * tall * 0.05, at], 1), ramp(tall * 0.024, tall * 0.008, 3), 4, bark, 0.0, seed_n + i)
		leaf.puff(at, wide * 0.46, 8 if detail > 1 else 3, wide * (0.33 if detail > 1 else 0.5), a, b, rn, core)
	return leaf.add_to(wood.mesh(ValeMats.bark()), ValeMats.leaf())


## Moita de copa cheia, para a crista dos paredoes.
static func bush(a: Color, b: Color) -> ArrayMesh:
	var rn := RandomNumberGenerator.new()
	rn.seed = 77
	var k := ValeShapes.new()
	for i in 3:
		k.puff(Vector3(sin(i * 2.1) * 0.9, 0.7, cos(i * 2.1) * 0.9), 1.1, 5, 0.85, a, b, rn, Vector3.ZERO)
	return k.mesh(ValeMats.leaf())


## A arvore vermelha da Mata das Raizes: tronco torcido, galhos em espiral, raizes
## que andam pelo chao. `floor_at(x, z)` da o chao, relativo ao pe da arvore.
static func elder(floor_at: Callable) -> Array:
	var rn := RandomNumberGenerator.new()
	rn.seed = 404
	var wood := ValeShapes.new()
	var leaf := ValeShapes.new()
	var bark := Color(0.52, 0.4, 0.29, 0.3)
	var spine := curve([Vector3(0, -1.2, 0), Vector3(0.1, 0.6, 0), Vector3(0.9, 2.8, 0.3), Vector3(0.3, 5.2, 0.9), Vector3(-0.9, 7.2, 0.5), Vector3(-1.2, 8.6, 0.1)], 5)
	# feixe de cordas que se torcem: le-se como um tronco muito velho
	for s in 6:
		var line: Array = []
		var wide: Array = []
		for i in spine.size():
			var f := float(i) / (spine.size() - 1)
			var ang := TAU * s / 6.0 + f * 3.4
			var off := lerpf(1.35, 0.42, pow(f, 0.55))
			line.append(spine[i] + Vector3(sin(ang), 0, cos(ang)) * off)
			wide.append(lerpf(0.86, 0.36, pow(f, 0.6)))
		wood.tube(line, wide, 6, bark.darkened(0.05 * (s % 3)), 0.1, s * 7)
	wood.tube(spine, ramp(1.7, 0.55, spine.size(), 0.6), 6, bark.darkened(0.35), 0.05, 3)
	var top: Vector3 = spine[-1]
	var core := top + Vector3(0, 1.5, 0)
	for i in 11:
		var ang := TAU * i / 11.0 + rn.randf_range(-0.2, 0.2)
		var from: Vector3 = spine[spine.size() - 1 - (i % 4) * 3]
		var reach := rn.randf_range(6.5, 10.5) if i % 3 else rn.randf_range(4.0, 5.5)
		var d := Vector3(sin(ang), 0, cos(ang))
		var side := Vector3(d.z, 0, -d.x) * rn.randf_range(-1.6, 1.6)
		var rise := rn.randf_range(1.2, 3.2) if i % 3 else rn.randf_range(4.0, 5.2)
		var end := from + d * reach + Vector3.UP * rise
		var arm := curve([from, from + d * reach * 0.3 + Vector3.UP * rise * 0.75 + side, from + d * reach * 0.68 + Vector3.UP * rise * 0.7 - side * 0.6, end], 3)
		wood.tube(arm, ramp(0.5, 0.1, arm.size(), 0.8), 5, bark, 0.1, i * 5)
		for j in 3:
			var f: Vector3 = arm[arm.size() - 1 - j * 2]
			var at := f + Vector3(rn.randf_range(-1, 1), rn.randf_range(0.3, 1.1), rn.randf_range(-1, 1)) * (1.0 + j * 0.4)
			leaf.puff(at, 2.5, 13, 1.25, Color(0.62, 0.1, 0.06), Color(0.86, 0.24, 0.1), rn, core)
	for i in 4:
		leaf.puff(core + Vector3(rn.randf_range(-3, 3), rn.randf_range(1.5, 3.0), rn.randf_range(-3, 3)), 2.7, 14, 1.3, Color(0.68, 0.12, 0.07), Color(0.9, 0.3, 0.12), rn, core)
	var hits: Array = []  # [ponto, raio] das raizes grossas, para a colisao
	for i in 13:
		var ang := TAU * i / 13.0 + rn.randf_range(-0.15, 0.15)
		var d := Vector3(sin(ang), 0, cos(ang))
		var long := rn.randf_range(4.5, 8.5)
		var side := Vector3(d.z, 0, -d.x)
		var pts: Array = [Vector3(d.x * 0.9, 1.5, d.z * 0.9)]
		var bend := rn.randf_range(-1.5, 1.5)
		for j in range(1, 6):
			var f := j / 5.0
			var q := d * (1.2 + long * f) + side * sin(f * 4.0 + i) * bend * f
			pts.append(Vector3(q.x, float(floor_at.call(q.x, q.z)) + lerpf(0.55, -0.22, f) + (0.35 if j == 2 and i % 3 == 0 else 0.0), q.z))
		var line := curve(pts, 3)
		wood.tube(line, ramp(0.62, 0.1, line.size(), 0.7), 5, bark, 0.12, i * 3)
		hits.append([pts[1], 0.5])
	return [leaf.add_to(wood.mesh(ValeMats.bark()), ValeMats.leaf()), hits]


# ------------------------------------------------------------------ plantas

static func fern() -> ArrayMesh:
	var k := ValeShapes.new()
	var rn := RandomNumberGenerator.new()
	rn.seed = 12
	for f in 6:
		var ang := TAU * f / 6.0 + rn.randf_range(-0.2, 0.2)
		var d := Vector3(sin(ang), 0, cos(ang))
		var side := Vector3(d.z, 0, -d.x)
		var long := rn.randf_range(0.7, 1.0)
		var col := Color(0.2, 0.31, 0.08).lerp(Color(0.38, 0.47, 0.13), rn.randf())
		var at := func(t: float) -> Vector3: return d * long * t + Vector3.UP * (0.72 * sin(t * 2.45) * long)
		for i in 9:
			var a := 0.14 + i / 10.4
			var w := 0.2 * pow(sin(PI * clampf(a * 0.86 + 0.12, 0.0, 1.0)), 0.8) + 0.015
			var p: Vector3 = at.call(a)
			var q: Vector3 = at.call(a + 0.075)
			for s: float in [-1.0, 1.0]:
				var o := k.v.size()
				var tip: Vector3 = at.call(a + 0.11) + side * s * w + Vector3.DOWN * w * 0.35
				var n := (Vector3.UP + side * s * 0.35 + d * 0.2).normalized()
				var c := col.darkened(0.4 * (1.0 - a) + (0.1 if i % 2 else 0.0))
				k.vert(p, n, lin(c.darkened(0.15), a), Vector2.ZERO)
				k.vert(q, n, lin(c.darkened(0.15), a), Vector2.ZERO)
				k.vert(tip, n, lin(c, a), Vector2.ZERO)
				k.ix.append_array([o, o + 1, o + 2])
	return k.mesh(ValeMats.plant())


## Lirio amarelo: folhas em lanca e flores de seis petalas.
static func lily() -> ArrayMesh:
	var k := ValeShapes.new()
	var rn := RandomNumberGenerator.new()
	rn.seed = 21
	for i in 11:
		var ang := rn.randf() * TAU
		var d := Vector3(sin(ang), 0, cos(ang))
		var side := Vector3(d.z, 0, -d.x) * 0.035
		var h := rn.randf_range(0.45, 0.8)
		var a := d * 0.06
		var b := d * 0.17 + Vector3.UP * h * 0.7
		var t := d * rn.randf_range(0.35, 0.55) + Vector3.UP * h * 0.78
		var g := Color(0.27, 0.4, 0.1).lerp(Color(0.4, 0.52, 0.14), rn.randf())
		var o := k.v.size()
		for q: Array in [[a - side, 0.5], [a + side, 0.5], [b + side, 1.0], [b - side, 1.0], [t, 1.1]]:
			k.vert(q[0], (Vector3.UP + d * 0.5).normalized(), lin(g * float(q[1]), 0.0 if q[1] < 0.6 else 0.7), Vector2.ZERO)
		k.ix.append_array([o, o + 1, o + 2, o, o + 2, o + 3, o + 3, o + 2, o + 4])
	for i in 6:
		var ang := TAU * i / 6.0 + rn.randf_range(-0.4, 0.4)
		var at := Vector3(sin(ang) * 0.26, rn.randf_range(0.68, 0.98), cos(ang) * 0.26)
		var stem := lin(Color(0.3, 0.42, 0.12), 0.6)
		var o := k.v.size()
		for q: Vector3 in [Vector3(-0.012, 0, 0), Vector3(0.012, 0, 0), at]:
			k.vert(q, Vector3.UP, stem, Vector2.ZERO)
		k.ix.append_array([o, o + 1, o + 2])
		var look := (Vector3(sin(ang), 0.9, cos(ang))).normalized()
		var bs := Basis.looking_at(look, Vector3.RIGHT)
		for p in 6:
			var pa := TAU * p / 6.0
			var d := bs * Vector3(sin(pa), cos(pa), 0)
			var sd := bs * Vector3(cos(pa), -sin(pa), 0) * 0.04
			var y := Color(0.95, 0.72, 0.06) if p % 2 else Color(1.0, 0.8, 0.14)
			o = k.v.size()
			k.vert(at, look, lin(Color(0.8, 0.46, 0.03), 0.9), Vector2.ZERO)
			k.vert(at + d * 0.075 + sd + look * 0.035, look, lin(y, 0.9), Vector2.ZERO)
			k.vert(at + d * 0.16 + look * 0.03, look, lin(y, 0.9), Vector2.ZERO)
			k.vert(at + d * 0.075 - sd + look * 0.035, look, lin(y, 0.9), Vector2.ZERO)
			k.ix.append_array([o, o + 1, o + 2, o, o + 2, o + 3])
	return k.mesh(ValeMats.plant())


## Punhado de folhas secas no chao.
static func litter(a: Color, b: Color) -> ArrayMesh:
	var k := ValeShapes.new()
	var rn := RandomNumberGenerator.new()
	rn.seed = 31
	for i in 26:
		var at := Vector3(rn.randfn() * 0.5, 0.02 + rn.randf() * 0.02, rn.randfn() * 0.5)
		var bs := Basis(Vector3.UP, rn.randf() * TAU) * Basis(Vector3.RIGHT, rn.randf_range(-0.35, 0.35)) * Basis.from_scale(Vector3.ONE * rn.randf_range(0.045, 0.08))
		var col := lin(a.lerp(b, rn.randf()))
		var o := k.v.size()
		for q: Vector3 in [Vector3(0, 0, -1), Vector3(0.55, 0.12, -0.1), Vector3(0, 0, 1), Vector3(-0.55, 0.12, -0.1)]:
			k.vert(at + bs * q, Vector3.UP, col, Vector2.ZERO)
		k.ix.append_array([o, o + 1, o + 2, o, o + 2, o + 3])
	return k.mesh(ValeMats.plant())


# ------------------------------------------------------------------ serpente

## Corpo da Rainha por uma linha de pontos. UV: metros ao longo, volta de 0 a 1
## com o ventre em 0.5.
static func body(pts: Array, radii: Array, sides := 18) -> ArrayMesh:
	var k := ValeShapes.new()
	k.tube(pts, radii, sides, Color.WHITE)
	var row := 0
	for i in k.u.size():
		row = i % (sides + 1)
		k.u[i].y = float(row) / sides
	return k.mesh(ValeMats.scales())


## Pele vazia, achatada, com a boca aberta de um lado e a ponta rasgada do outro.
static func skin(pts: Array, wide: float) -> ArrayMesh:
	var line := curve(pts, 6)
	var k := ValeShapes.new()
	var radii: Array = []
	for i in line.size():
		var f := float(i) / (line.size() - 1)
		radii.append(wide * (0.55 + 0.45 * sin(PI * pow(f, 0.7))) * (1.0 + 0.08 * sin(i * 1.7)))
	k.tube(line, radii, 14, Color.WHITE, 0.0, 1, 0.34)
	var long := k.u[k.u.size() - 1].x
	for i in k.u.size():
		var f := k.u[i].x / long
		k.u[i] = Vector2(k.u[i].x, float(i % 15) / 14.0)
		k.c[i] = Color(sin(f * PI), minf(f, 1.0 - f) * 1.6, 0, 1)
	return k.mesh(ValeMats.skin())
