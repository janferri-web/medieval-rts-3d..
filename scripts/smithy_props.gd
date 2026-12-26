class_name SmithyProps
extends RefCounted
## Armas e ferramentas da forja, feitas em codigo e juntadas numa malha so (uma
## superficie por material). Cada peca nasce em pe: cabo na origem, ponta em +Y.

const STEEL := Color(0.62, 0.64, 0.68)
const IRON := Color(0.17, 0.165, 0.17)
const RUST := Color(0.30, 0.19, 0.13)
const ASH := Color(0.33, 0.235, 0.15)
const LEATHER := Color(0.16, 0.085, 0.045)
const BRASS := Color(0.66, 0.44, 0.17)

static var _mats := {}
var parts := {}  # material -> SurfaceTool


static func material(kind: String) -> Material:
	if _mats.has(kind):
		return _mats[kind]
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.albedo_texture = MountedArms._grain("aco" if kind in ["aco", "ferro"] else "laca")
	match kind:
		"aco":
			m.metallic = 0.75
			m.roughness = 0.3
		"ferro":
			m.metallic = 0.5
			m.roughness = 0.55
		"tinta":
			m.roughness = 0.6
		"couro":
			m.roughness = 0.75
		"madeira":
			m.roughness = 0.8
		"quente":
			m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_mats[kind] = m
	return m


## Junta uma peca pronta (Piece) neste conjunto.
func put(p: Piece, xf: Transform3D) -> void:
	for kind: String in p.st:
		if not parts.has(kind):
			var s := SurfaceTool.new()
			s.begin(Mesh.PRIMITIVE_TRIANGLES)
			parts[kind] = s
		(parts[kind] as SurfaceTool).append_from(p.mesh(kind), 0, xf)


func done() -> MeshInstance3D:
	var out := ArrayMesh.new()
	for kind: String in parts:
		out = (parts[kind] as SurfaceTool).commit(out)
		out.surface_set_material(out.get_surface_count() - 1, material(kind))
	var mi := MeshInstance3D.new()
	mi.mesh = out
	return mi


static func single(p: Piece) -> MeshInstance3D:
	var s := SmithyProps.new()
	s.put(p, Transform3D.IDENTITY)
	return s.done()


## Uma peca em construcao.
class Piece:
	var tubes := MountedArms.Forge.new()
	var st: Dictionary:
		get:
			return tubes.parts
	var _done := {}

	func mesh(kind: String) -> ArrayMesh:
		if not _done.has(kind):
			_done[kind] = (st[kind] as SurfaceTool).commit()
		return _done[kind]

	func rod(kind: String, a: Vector3, b: Vector3, r0: float, r1: float, col: Color, sides := 8, flat := false) -> void:
		tubes.rod(kind, a, b, r0, r1, col, sides, flat)

	func tube(kind: String, pts: Array, radii: Array, col: Color, sides := 12, flat := false) -> void:
		tubes.tube(kind, pts, radii, [col], sides, flat)

	## Torneado em volta de Y: perfil [(raio, altura)].
	func lathe(kind: String, prof: Array, col: Color, sides := 18, squash := 1.0) -> void:
		var pts: Array = []
		var r: Array = []
		for i in prof.size():
			var y: float = prof[i].y
			if i > 0 and y <= (pts[i - 1] as Vector3).y:
				y = (pts[i - 1] as Vector3).y + 0.0002
			pts.append(Vector3(0, y, 0))
			r.append(Vector2(prof[i].x, prof[i].x * squash))
		tubes.tube(kind, pts, r, [col], sides)

	func _face(s: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, out: Vector3, col: Color) -> void:
		var n := (c - a).cross(b - a)
		if n.length_squared() < 1e-14:
			return
		if n.dot(out) < 0.0:
			n = -n
			var k := b
			b = c
			c = k
		for p: Vector3 in [a, b, c]:
			s.set_color(col)
			s.set_uv(Vector2(p.x + p.z, p.y) * 4.0)
			s.set_normal(n.normalized())
			s.add_vertex(p)

	## Chapa recortada no plano XY; `edge` = quanto a borda afina (0 = reta, 1 = fio).
	func plate(kind: String, poly: Array, thick: float, col: Color, edge := 0.0, inset := 0.02, at := Transform3D.IDENTITY) -> void:
		var s := tubes._st(kind)
		var pts := PackedVector2Array(poly)
		var core := pts
		if edge > 0.0:
			var small := Geometry2D.offset_polygon(pts, -inset, Geometry2D.JOIN_MITER)
			if not small.is_empty():
				core = small[0]
		var h := thick / 2.0
		var mid := Vector2.ZERO
		for p in pts:
			mid += p / pts.size()
		var ix := Geometry2D.triangulate_polygon(core)
		for sg: float in [-1.0, 1.0]:
			for i in range(0, ix.size(), 3):
				var q: Array = []
				for j in 3:
					q.append(at * Vector3(core[ix[i + j]].x, core[ix[i + j]].y, sg * h))
				_face(s, q[0], q[1], q[2], at.basis * Vector3(0, 0, sg), col)
		var rim := h * (1.0 - edge)
		for i in pts.size():
			var a := pts[i]
			var b := pts[(i + 1) % pts.size()]
			var out := Vector3((a + b).x / 2.0 - mid.x, (a + b).y / 2.0 - mid.y, 0)
			out = at.basis * out
			if edge > 0.0:  # chanfro do miolo ate a borda
				var ca := _near(core, a)
				var cb := _near(core, b)
				for sg: float in [-1.0, 1.0]:
					var w := out.normalized() * 0.3 + at.basis * Vector3(0, 0, sg)
					var bright := col.lightened(0.25)
					_face(s, at * Vector3(a.x, a.y, sg * rim), at * Vector3(b.x, b.y, sg * rim), at * Vector3(cb.x, cb.y, sg * h), w, bright)
					_face(s, at * Vector3(a.x, a.y, sg * rim), at * Vector3(cb.x, cb.y, sg * h), at * Vector3(ca.x, ca.y, sg * h), w, bright)
			if rim > 0.0:
				var v := [at * Vector3(a.x, a.y, -rim), at * Vector3(b.x, b.y, -rim), at * Vector3(b.x, b.y, rim), at * Vector3(a.x, a.y, rim)]
				_face(s, v[0], v[1], v[2], out, col)
				_face(s, v[0], v[2], v[3], out, col)

	func _near(list: PackedVector2Array, p: Vector2) -> Vector2:
		var best := list[0]
		for q in list:
			if q.distance_squared_to(p) < best.distance_squared_to(p):
				best = q
		return best


# ------------------------------------------------------------------ armas

static func sword(size := 0.86, wide := 0.027, guard := 0.12, grip := 0.15, metal := STEEL, wrap := LEATHER) -> Piece:
	var p := Piece.new()
	p.tubes.tube("aco", [Vector3(0, 0, 0), Vector3(0, size * 0.55, 0), Vector3(0, size * 0.9, 0), Vector3(0, size, 0)],
		[Vector2(wide, 0.006), Vector2(wide * 0.86, 0.0055), Vector2(wide * 0.62, 0.0045), Vector2(0.001, 0.001)], [metal], 4, true)
	p.rod("ferro", Vector3(0, 0.015, 0.0065), Vector3(0, size * 0.6, 0.0055), 0.004, 0.003, metal.darkened(0.55), 4)
	p.tube("ferro", [Vector3(-guard, 0.012, 0), Vector3(-guard, 0.012, 0), Vector3(-guard * 0.4, 0, 0), Vector3(guard * 0.4, 0, 0), Vector3(guard, 0.012, 0), Vector3(guard, 0.012, 0)],
		[0.0, 0.013, 0.009, 0.009, 0.013, 0.0], IRON.lightened(0.18), 8)
	p.tube("couro", [Vector3(0, -grip, 0), Vector3(0, -grip * 0.5, 0), Vector3(0, -0.005, 0)], [0.011, 0.015, 0.0125], wrap, 8)
	for i in 6:
		var y := -grip * (i + 0.5) / 6.0
		p.rod("couro", Vector3(0, y - 0.003, 0), Vector3(0, y + 0.003, 0), 0.0165, 0.0165, wrap.darkened(0.35), 8)
	p.lathe("ferro", [Vector2(0, -grip - 0.05), Vector2(0.018, -grip - 0.045), Vector2(0.026, -grip - 0.026), Vector2(0.018, -grip - 0.006), Vector2(0.0, -grip)], IRON.lightened(0.18), 12, 0.6)
	return p


static func _bow_curve(a: Vector2, b: Vector2, bulge: Vector2, n := 6) -> Array:
	var out: Array = []
	for i in n:
		var t := float(i) / n
		out.append(a.lerp(b, t) + bulge * 4.0 * t * (1.0 - t))
	return out


## Machado de guerra de uma ou duas laminas.
static func axe(tall := 0.95, head := 0.17, twin := false) -> Piece:
	var p := Piece.new()
	p.tube("madeira", [Vector3(0, -0.12, 0), Vector3(0, -0.1, 0), Vector3(0, tall * 0.4, 0), Vector3(0, tall, 0), Vector3(0, tall + 0.02, 0)],
		[0.0, Vector2(0.018, 0.014), Vector2(0.0155, 0.0125), Vector2(0.016, 0.013), 0.0], ASH, 8)
	for i in 5:
		p.rod("couro", Vector3(0, -0.08 + i * 0.045, 0), Vector3(0, -0.05 + i * 0.045, 0), 0.0195, 0.0195, LEATHER, 8)
	for s: float in ([1.0, -1.0] if twin else [1.0]):
		var y := tall - 0.09
		var poly: Array = [Vector2(0.0, y + 0.035), Vector2(s * head * 0.45, y + 0.03)]
		poly.append_array(_bow_curve(Vector2(s * head * 0.95, y + 0.135), Vector2(s * head * 0.85, y - 0.17), Vector2(s * 0.035, 0)))
		poly.append_array([Vector2(s * head * 0.85, y - 0.17), Vector2(s * head * 0.42, y - 0.03), Vector2(0.0, y - 0.035)])
		p.plate("aco", poly, 0.024, STEEL.darkened(0.12), 0.9, 0.022)
	p.rod("ferro", Vector3(0, tall - 0.14, 0), Vector3(0, tall - 0.04, 0), 0.025, 0.025, IRON.lightened(0.1), 8)
	if not twin:
		p.rod("aco", Vector3(-0.02, tall - 0.09, 0), Vector3(-0.12, tall - 0.1, 0), 0.016, 0.002, STEEL, 6)
	return p


static func halberd(tall := 2.05) -> Piece:
	var p := Piece.new()
	p.rod("madeira", Vector3.ZERO, Vector3(0, tall, 0), 0.018, 0.016, ASH, 8)
	p.tubes.tube("aco", [Vector3(0, tall, 0), Vector3(0, tall + 0.08, 0), Vector3(0, tall + 0.36, 0)], [Vector2(0.018, 0.012), Vector2(0.024, 0.008), Vector2(0.001, 0.001)], [STEEL], 4, true)
	var y := tall - 0.1
	var poly: Array = [Vector2(0.01, y + 0.07), Vector2(0.09, y + 0.06)]
	poly.append_array(_bow_curve(Vector2(0.19, y + 0.13), Vector2(0.17, y - 0.17), Vector2(0.025, 0)))
	poly.append_array([Vector2(0.17, y - 0.17), Vector2(0.08, y - 0.05), Vector2(0.01, y - 0.07)])
	p.plate("aco", poly, 0.02, STEEL.darkened(0.1), 0.9, 0.018)
	p.plate("aco", [Vector2(-0.01, y + 0.05), Vector2(-0.01, y - 0.05), Vector2(-0.17, y - 0.06)], 0.018, STEEL.darkened(0.15), 0.8, 0.012)
	p.rod("ferro", Vector3(0, y - 0.32, 0), Vector3(0, y + 0.12, 0), 0.0215, 0.0215, IRON.lightened(0.08), 8)
	return p


static func pike(tall := 2.3) -> Piece:
	var p := Piece.new()
	p.rod("madeira", Vector3.ZERO, Vector3(0, tall, 0), 0.017, 0.0145, ASH.darkened(0.15), 8)
	p.rod("ferro", Vector3(0, tall - 0.12, 0), Vector3(0, tall + 0.04, 0), 0.02, 0.013, IRON.lightened(0.1), 8)
	p.tubes.tube("aco", [Vector3(0, tall + 0.03, 0), Vector3(0, tall + 0.11, 0), Vector3(0, tall + 0.32, 0)], [Vector2(0.008, 0.006), Vector2(0.032, 0.007), Vector2(0.001, 0.001)], [STEEL], 4, true)
	return p


static func mace() -> Piece:
	var p := Piece.new()
	p.rod("madeira", Vector3(0, -0.1, 0), Vector3(0, 0.42, 0), 0.016, 0.014, ASH.darkened(0.2), 8)
	p.rod("ferro", Vector3(0, 0.38, 0), Vector3(0, 0.6, 0), 0.019, 0.019, IRON.lightened(0.15), 8)
	for i in 6:
		var b := Basis(Vector3.UP, TAU * i / 6.0)
		p.plate("aco", [Vector2(0.015, 0.41), Vector2(0.05, 0.44), Vector2(0.075, 0.5), Vector2(0.05, 0.56), Vector2(0.015, 0.59)], 0.012, STEEL.darkened(0.2), 0.7, 0.008, Transform3D(b, Vector3.ZERO))
	return p


# ------------------------------------------------------------------ escudos e armaduras (frente em +Z)

static func heater(field: Color, mark: Color, how := "cruz") -> Piece:
	var p := Piece.new()
	var out: Array = [Vector2(-0.27, 0.33), Vector2(0.27, 0.33), Vector2(0.27, 0.08)]
	for i in range(1, 7):
		var t := i / 7.0
		out.append(Vector2(0.27 * cos(t * PI / 2.0), 0.08 - 0.45 * sin(t * PI / 2.0)))
	out.append(Vector2(0, -0.38))
	for i in range(6, 0, -1):
		var t := i / 7.0
		out.append(Vector2(-0.27 * cos(t * PI / 2.0), 0.08 - 0.45 * sin(t * PI / 2.0)))
	out.append(Vector2(-0.27, 0.08))
	p.plate("ferro", out, 0.03, IRON.lightened(0.15), 0.4, 0.012)
	var inn: Array = []
	for q: Vector2 in out:
		inn.append(q * 0.93)
	var front := Transform3D(Basis.IDENTITY, Vector3(0, 0, 0.013))
	p.plate("tinta", inn, 0.014, field, 0.0, 0.0, front)
	var over := Transform3D(Basis.IDENTITY, Vector3(0, 0, 0.019))
	if how == "cruz":
		p.plate("tinta", [Vector2(-0.032, 0.3), Vector2(0.032, 0.3), Vector2(0.032, -0.29), Vector2(-0.032, -0.29)], 0.012, mark, 0.0, 0.0, over)
		p.plate("tinta", [Vector2(-0.245, 0.13), Vector2(0.245, 0.13), Vector2(0.245, 0.066), Vector2(-0.245, 0.066)], 0.0125, mark, 0.0, 0.0, over)
	elif how == "faixa":
		p.plate("tinta", [Vector2(-0.245, 0.3), Vector2(-0.12, 0.3), Vector2(0.21, -0.1), Vector2(0.15, -0.2)], 0.012, mark, 0.0, 0.0, over)
	else:
		p.plate("tinta", [Vector2(-0.24, 0.02), Vector2(0, 0.17), Vector2(0.24, 0.02), Vector2(0.23, -0.06), Vector2(0, 0.08), Vector2(-0.23, -0.06)], 0.012, mark, 0.0, 0.0, over)
	for q: Vector2 in [Vector2(-0.235, 0.3), Vector2(0.235, 0.3), Vector2(-0.235, 0.06), Vector2(0.235, 0.06), Vector2(0, -0.34)]:
		p.rod("ferro", Vector3(q.x, q.y, 0.01), Vector3(q.x, q.y, 0.029), 0.011, 0.007, STEEL.darkened(0.3), 6)
	return p


static func round_shield(field: Color, mark: Color) -> Piece:
	var p := Piece.new()
	var turn := func(prof: Array, kind: String, col: Color) -> void:
		var pts: Array = []
		var r: Array = []
		var z := -1.0
		for q: Vector2 in prof:
			z = maxf(q.y, z + 0.0002)
			pts.append(Vector3(0, 0, z))
			r.append(q.x)
		p.tubes.tube(kind, pts, r, [col], 26)
	turn.call([Vector2(0.31, -0.01), Vector2(0.325, 0.0), Vector2(0.31, 0.022), Vector2(0.29, 0.024)], "ferro", IRON.lightened(0.12))
	turn.call([Vector2(0.0, 0.0), Vector2(0.3, 0.0002)], "madeira", ASH.darkened(0.3))
	turn.call([Vector2(0.3, 0.014), Vector2(0.18, 0.036), Vector2(0.175, 0.037)], "tinta", field)
	turn.call([Vector2(0.18, 0.0355), Vector2(0.08, 0.046)], "tinta", mark)
	turn.call([Vector2(0.1, 0.043), Vector2(0.095, 0.052), Vector2(0.07, 0.056), Vector2(0.06, 0.08), Vector2(0.035, 0.1), Vector2(0.0, 0.106)], "aco", STEEL.darkened(0.2))
	for i in 8:
		var a := TAU * i / 8.0
		p.rod("ferro", Vector3(cos(a) * 0.3, sin(a) * 0.3, 0.015), Vector3(cos(a) * 0.3, sin(a) * 0.3, 0.032), 0.012, 0.007, STEEL.darkened(0.3), 6)
	return p


static func helmet(nose := true) -> Piece:
	var p := Piece.new()
	p.lathe("aco", [Vector2(0.112, 0.0), Vector2(0.12, 0.0), Vector2(0.121, 0.07), Vector2(0.112, 0.13), Vector2(0.085, 0.185), Vector2(0.04, 0.222), Vector2(0.0, 0.235)], STEEL.darkened(0.2), 20, 1.18)
	p.lathe("ferro", [Vector2(0.12, 0.0), Vector2(0.127, 0.002), Vector2(0.127, 0.028), Vector2(0.12, 0.03)], BRASS.darkened(0.2), 20, 1.18)
	p.tube("aco", [Vector3(0, 0.1, 0.142), Vector3(0, 0.16, 0.122), Vector3(0, 0.21, 0.07), Vector3(0, 0.24, 0), Vector3(0, 0.21, -0.07), Vector3(0, 0.12, -0.14)], [0.006, 0.008, 0.008, 0.008, 0.008, 0.006], STEEL.darkened(0.1), 6)
	if nose:
		p.plate("aco", [Vector2(-0.016, 0.05), Vector2(0.016, 0.05), Vector2(0.021, -0.06), Vector2(0, -0.08), Vector2(-0.021, -0.06)], 0.008, STEEL.darkened(0.15), 0.4, 0.006, Transform3D(Basis.IDENTITY, Vector3(0, 0, 0.148)))
	return p


## Peitoral num busto de madeira, com ombreiras, elmo e saiote de malha.
static func armor_stand() -> Piece:
	var p := Piece.new()
	p.rod("madeira", Vector3(0, 0, 0), Vector3(0, 1.62, 0), 0.035, 0.035, ASH, 8)
	for a: float in [0.0, PI / 2]:
		var d := Vector3(cos(a), 0, sin(a)) * 0.28
		p.rod("madeira", -d + Vector3.UP * 0.035, d + Vector3.UP * 0.035, 0.035, 0.035, ASH.darkened(0.15), 6)
	p.lathe("ferro", [Vector2(0.235, 0.62), Vector2(0.24, 0.625), Vector2(0.205, 0.86), Vector2(0.185, 0.96)], IRON.lightened(0.1), 22, 0.78)  # malha
	p.lathe("aco", [Vector2(0.2, 0.93), Vector2(0.21, 0.94), Vector2(0.176, 1.0), Vector2(0.18, 1.03), Vector2(0.222, 1.17), Vector2(0.228, 1.26), Vector2(0.205, 1.36), Vector2(0.15, 1.43), Vector2(0.085, 1.455), Vector2(0.08, 1.48)], STEEL.darkened(0.1), 24, 0.76)
	p.tube("aco", [Vector3(0, 0.99, 0.14), Vector3(0, 1.1, 0.165), Vector3(0, 1.24, 0.175), Vector3(0, 1.36, 0.15)], [0.004, 0.01, 0.01, 0.004], STEEL, 6)
	p.lathe("couro", [Vector2(0.186, 0.985), Vector2(0.19, 0.99), Vector2(0.187, 1.025), Vector2(0.18, 1.03)], LEATHER, 22, 0.8)
	for s: float in [-1.0, 1.0]:
		for i in 3:
			var y := 1.38 - i * 0.055
			var c := Vector3(s * (0.215 + i * 0.022), y, 0)
			p.tube("aco", [c + Vector3(0, 0, -0.11), c + Vector3(0, 0, -0.1), c + Vector3(s * 0.02, 0.012, 0), c + Vector3(0, 0, 0.1), c + Vector3(0, 0, 0.11)],
				[0.0, Vector2(0.034, 0.05), Vector2(0.045, 0.062), Vector2(0.034, 0.05), 0.0], STEEL.darkened(0.12 + i * 0.06), 10)
	return p


# ------------------------------------------------------------------ ferramentas

static func hammer(tall := 0.34, head := 0.055, long := 0.15) -> Piece:
	var p := Piece.new()
	p.tube("madeira", [Vector3(0, -0.09, 0), Vector3(0, -0.085, 0), Vector3(0, 0.05, 0), Vector3(0, tall, 0)], [0.0, Vector2(0.017, 0.021), Vector2(0.014, 0.017), Vector2(0.012, 0.015)], ASH, 8)
	var h := head / 2.0
	p.tube("ferro", [Vector3(0, tall, -long * 0.45), Vector3(0, tall, -long * 0.45), Vector3(0, tall, -long * 0.1), Vector3(0, tall, long * 0.35), Vector3(0, tall, long * 0.5), Vector3(0, tall, long * 0.5)],
		[0.0, Vector2(h * 0.9, h * 0.35), Vector2(h * 1.2, h * 1.2), Vector2(h * 1.2, h * 1.2), Vector2(h * 1.35, h * 1.35), 0.0], IRON.lightened(0.16), 8, true)
	p.rod("ferro", Vector3(0, tall - 0.01, 0), Vector3(0, tall + h * 1.3, 0), 0.012, 0.01, IRON, 6)
	return p


## Tenaz: aperta em +Y, cabos para baixo.
static func tongs(size := 0.62) -> Piece:
	var p := Piece.new()
	for s: float in [-1.0, 1.0]:
		p.tube("ferro", [Vector3(s * 0.035, -size * 0.72, 0), Vector3(s * 0.03, -size * 0.3, 0), Vector3(s * 0.008, 0, 0), Vector3(-s * 0.026, size * 0.12, 0), Vector3(-s * 0.012, size * 0.24, 0), Vector3(-s * 0.009, size * 0.3, 0)],
			[0.006, 0.007, 0.011, 0.009, 0.009, 0.006], IRON.lightened(0.12), 6)
	p.rod("ferro", Vector3(0, 0, -0.016), Vector3(0, 0, 0.016), 0.012, 0.012, IRON.lightened(0.25), 8)
	return p


static func horseshoe() -> Piece:
	var p := Piece.new()
	var pts: Array = []
	var r: Array = []
	for i in 13:
		var a := lerpf(-0.75, PI + 0.75, i / 12.0)
		pts.append(Vector3(cos(a) * 0.062, sin(a) * 0.075, 0))
		r.append(Vector2(0.006, 0.013) if i > 0 and i < 12 else 0.0)
	p.tube("ferro", pts, r, RUST.lerp(IRON, 0.5).lightened(0.1), 6)
	return p


## Bigorna de verdade: pe largo, cintura, mesa de aco e o chifre em +X.
static func anvil() -> Piece:
	var p := Piece.new()
	var side: Array = [Vector2(-0.17, 0), Vector2(0.17, 0), Vector2(0.16, 0.045), Vector2(0.085, 0.09), Vector2(0.075, 0.14), Vector2(0.15, 0.2), Vector2(0.17, 0.3), Vector2(-0.27, 0.3), Vector2(-0.27, 0.255), Vector2(-0.13, 0.2), Vector2(-0.075, 0.14), Vector2(-0.085, 0.09), Vector2(-0.16, 0.045)]
	p.plate("ferro", side, 0.13, IRON.lightened(0.04), 0.12, 0.008)
	p.plate("ferro", [Vector2(-0.18, 0), Vector2(0.18, 0), Vector2(0.165, 0.045), Vector2(-0.165, 0.045)], 0.24, IRON, 0.1, 0.008)
	p.plate("aco", [Vector2(-0.272, 0.298), Vector2(0.15, 0.298), Vector2(0.15, 0.312), Vector2(-0.272, 0.312)], 0.134, STEEL, 0.0)
	p.tube("ferro", [Vector3(0.15, 0.245, 0), Vector3(0.2, 0.25, 0), Vector3(0.28, 0.264, 0), Vector3(0.36, 0.284, 0), Vector3(0.41, 0.298, 0)],
		[Vector2(0.052, 0.062), Vector2(0.05, 0.058), Vector2(0.038, 0.042), Vector2(0.02, 0.021), Vector2(0.004, 0.004)], IRON.lightened(0.12), 14)
	return p
