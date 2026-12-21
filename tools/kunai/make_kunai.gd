extends SceneTree
## Gera os modelos 3D das kunais (por codigo) e exporta em .glb.
## Uso: godot --headless -s res://tools/kunai/make_kunai.gd
## Convencao (igual a katana): ponta em -X, argola em +X, origem no meio do cabo.

const OUT := "res://assets/weapons/kunai/"

## comprimentos em metros
const KUNAIS := {
	"kunai_pequena": {"blade": 0.085, "width": 0.0115, "thick": 0.0032, "handle": 0.055, "grip_r": 0.0058,
		"ring": 0.011, "ring_t": 0.0024, "wrap": Color(0.55, 0.06, 0.05), "steel": Color(0.16, 0.17, 0.19), "edge": Color(0.62, 0.64, 0.68)},
	"kunai_classica": {"blade": 0.145, "width": 0.021, "thick": 0.0048, "handle": 0.095, "grip_r": 0.0085,
		"ring": 0.0175, "ring_t": 0.0034, "wrap": Color(0.2, 0.2, 0.22), "steel": Color(0.13, 0.135, 0.15), "edge": Color(0.7, 0.72, 0.76)},
	"kunai_corda": {"blade": 0.175, "width": 0.019, "thick": 0.005, "handle": 0.11, "grip_r": 0.0088,
		"ring": 0.019, "ring_t": 0.0036, "wrap": Color(0.32, 0.18, 0.09), "steel": Color(0.2, 0.2, 0.22), "edge": Color(0.75, 0.76, 0.8),
		"tassel": Color(0.72, 0.08, 0.06), "slim": true},
	"kunai_grande": {"blade": 0.25, "width": 0.037, "thick": 0.0075, "handle": 0.13, "grip_r": 0.0115,
		"ring": 0.027, "ring_t": 0.005, "wrap": Color(0.08, 0.1, 0.2), "steel": Color(0.07, 0.07, 0.08), "edge": Color(0.78, 0.8, 0.85),
		"fuller": true},
}


func _initialize() -> void:
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(OUT))
	for id in KUNAIS:
		var root := build(id, KUNAIS[id])
		get_root().add_child(root)
		var doc := GLTFDocument.new()
		var st := GLTFState.new()
		doc.append_from_scene(root, st)
		var err := doc.write_to_filesystem(st, OUT + id + ".glb")
		print(id, " -> ", err)
		root.queue_free()
	quit()


static func mat(c: Color, metal: float, rough: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.metallic = metal
	m.roughness = rough
	return m


static func build(id: String, k: Dictionary) -> Node3D:
	var root := Node3D.new()
	root.name = id
	var hl: float = k["handle"]
	var x0 := -hl * 0.5  # inicio da lamina (frente do cabo)
	_add(root, "Lamina", _blade(k, x0, false), mat(k["steel"], 0.85, 0.42))
	_add(root, "Fio", _blade(k, x0, true), mat(k["edge"], 1.0, 0.18))
	_add(root, "Colar", _tube(x0 - 0.004, x0 + 0.006, k["grip_r"] * 1.35, k["grip_r"] * 1.15, 16), mat(k["steel"], 0.85, 0.4))
	_add(root, "Cabo", _wrap(x0 + 0.006, hl * 0.5 - 0.004, k["grip_r"]), mat(k["wrap"], 0.0, 0.85))
	_add(root, "Pomo", _tube(hl * 0.5 - 0.006, hl * 0.5 + 0.004, k["grip_r"] * 1.1, k["grip_r"] * 1.25, 16), mat(k["steel"], 0.85, 0.4))
	var rr: float = k["ring"]
	_add(root, "Argola", _torus(Vector3(hl * 0.5 + 0.002 + rr, 0, 0), rr, k["ring_t"]), mat(k["steel"], 0.9, 0.35))
	if k.has("tassel"):
		_add(root, "Corda", _tassel(Vector3(hl * 0.5 + 0.002 + rr * 2.0, 0, 0), k), mat(k["tassel"], 0.0, 0.9))
	return root


static func _add(root: Node3D, n: String, m: ArrayMesh, material: Material) -> void:
	var mi := MeshInstance3D.new()
	mi.name = n
	m.surface_set_material(0, material)
	mi.mesh = m
	root.add_child(mi)
	mi.owner = root


## largura da folha ao longo da lamina (t=0 no colar, t=1 na ponta)
static func _width(t: float, k: Dictionary) -> float:
	var w: float = k["width"]
	var peak := 0.38 if not k.get("slim", false) else 0.3
	if t < peak:
		var s := t / peak
		return w * lerpf(0.42, 1.0, s * s * (3.0 - 2.0 * s))
	var u := (t - peak) / (1.0 - peak)
	return w * (1.0 - pow(u, 1.35 if not k.get("slim", false) else 1.1))


## lamina em losango com chanfro: edge=false -> corpo escuro, true -> fio claro
static func _blade(k: Dictionary, x0: float, edge: bool) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_smooth_group(-1)
	var n := 40
	var L: float = k["blade"]
	var H: float = k["thick"]
	var fuller: bool = k.get("fuller", false)
	var rings: Array = []
	for i in n + 1:
		var t := float(i) / n
		var x := x0 - L * t
		var w := _width(t, k)
		var h := H * (1.0 - 0.75 * t) * 0.5
		var bw := w * 0.72  # onde comeca o chanfro do fio
		var bh := h * 0.22
		var ridge := h
		if fuller and t > 0.06 and t < 0.66:
			ridge = h * (1.0 - 0.5 * sin(PI * (t - 0.06) / 0.6))  # canaleta no meio
		# secao: [fio+, chanfro+ cima, centro cima, chanfro- cima, fio-, chanfro- baixo, centro baixo, chanfro+ baixo]
		rings.append([Vector3(x, 0, w), Vector3(x, bh, bw), Vector3(x, ridge, 0), Vector3(x, bh, -bw),
			Vector3(x, 0, -w), Vector3(x, -bh, -bw), Vector3(x, -ridge, 0), Vector3(x, -bh, bw)])
	var edge_faces := [0, 3, 4, 7]  # faces do fio (entre fio e chanfro)
	for i in n:
		var a: Array = rings[i]
		var b: Array = rings[i + 1]
		for f in 8:
			if (f in edge_faces) != edge:
				continue
			var j := (f + 1) % 8
			_quad(st, a[f], a[j], b[j], b[f])
	if not edge:
		# tampa da base da lamina
		var a: Array = rings[0]
		for f in range(1, 7):
			st.add_vertex(a[0])
			st.add_vertex(a[f + 1])
			st.add_vertex(a[f])
	st.generate_normals()
	return st.commit()


static func _quad(st: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, d: Vector3) -> void:
	st.add_vertex(a); st.add_vertex(b); st.add_vertex(c)
	st.add_vertex(a); st.add_vertex(c); st.add_vertex(d)


static func _tube(xa: float, xb: float, ra: float, rb: float, seg: int) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for s in seg:
		var a0 := TAU * s / seg
		var a1 := TAU * (s + 1) / seg
		var p := func(x: float, r: float, a: float) -> Vector3: return Vector3(x, cos(a) * r, sin(a) * r)
		_quad(st, p.call(xa, ra, a0), p.call(xb, rb, a0), p.call(xb, rb, a1), p.call(xa, ra, a1))
		st.add_vertex(Vector3(xa, 0, 0)); st.add_vertex(p.call(xa, ra, a0)); st.add_vertex(p.call(xa, ra, a1))
		st.add_vertex(Vector3(xb, 0, 0)); st.add_vertex(p.call(xb, rb, a1)); st.add_vertex(p.call(xb, rb, a0))
	st.generate_normals()
	return st.commit()


## cabo enrolado com cordao: raio com ondas em espiral cruzada
static func _wrap(xa: float, xb: float, r: float) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var seg := 24
	var nx := int((xb - xa) / (r * 0.35)) + 1
	var turns := (xb - xa) / (r * 1.6)
	var grid: Array = []
	for i in nx + 1:
		var x := lerpf(xa, xb, float(i) / nx)
		var row: Array = []
		for s in seg + 1:
			var a := TAU * s / seg
			var ph := TAU * turns * float(i) / nx
			var bump := maxf(absf(sin(a + ph)), absf(sin(a - ph)))
			var rad := r * (0.9 + 0.16 * pow(bump, 6.0))
			row.append(Vector3(x, cos(a) * rad, sin(a) * rad))
		grid.append(row)
	for i in nx:
		for s in seg:
			_quad(st, grid[i][s], grid[i + 1][s], grid[i + 1][s + 1], grid[i][s + 1])
	st.generate_normals()
	return st.commit()


## argola no plano da lamina (XZ)
static func _torus(c: Vector3, R: float, tr: float) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var n1 := 28
	var n2 := 10
	var pts: Array = []
	for i in n1 + 1:
		var u := TAU * i / n1
		var row: Array = []
		for j in n2 + 1:
			var v := TAU * j / n2
			var d := R + tr * cos(v)
			row.append(c + Vector3(cos(u) * d, tr * sin(v), sin(u) * d))
		pts.append(row)
	for i in n1:
		for j in n2:
			_quad(st, pts[i][j], pts[i][j + 1], pts[i + 1][j + 1], pts[i + 1][j])
	st.generate_normals()
	return st.commit()


## cordao vermelho pendurado na argola
static func _tassel(c: Vector3, k: Dictionary) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var tr: float = k["ring_t"] * 0.7
	var strands := [[0.0, 0.0, 0.11], [0.004, 0.003, 0.1], [-0.004, -0.002, 0.09]]
	for sd in strands:
		var pts: Array = []
		var m := 12
		for i in m + 1:
			var t := float(i) / m
			pts.append(c + Vector3(0.05 * t + sd[0], -sd[2] * t * t * 0.9, sd[1] + 0.01 * sin(t * 3.0)))
		for i in m:
			var d: Vector3 = (pts[i + 1] - pts[i]).normalized()
			var side := d.cross(Vector3.FORWARD).normalized()
			var up := d.cross(side).normalized()
			for s in 6:
				var a0 := TAU * s / 6
				var a1 := TAU * (s + 1) / 6
				var o0 := (side * cos(a0) + up * sin(a0)) * tr
				var o1 := (side * cos(a1) + up * sin(a1)) * tr
				_quad(st, pts[i] + o0, pts[i + 1] + o0, pts[i + 1] + o1, pts[i] + o1)
	# no da corda
	var knot := c + Vector3(0.008, -0.002, 0)
	for s in 8:
		var a0 := TAU * s / 8
		var a1 := TAU * (s + 1) / 8
		var r: float = k["ring_t"] * 1.6
		_quad(st, knot + Vector3(-0.004, cos(a0) * r, sin(a0) * r), knot + Vector3(0.006, cos(a0) * r, sin(a0) * r),
			knot + Vector3(0.006, cos(a1) * r, sin(a1) * r), knot + Vector3(-0.004, cos(a1) * r, sin(a1) * r))
	st.generate_normals()
	return st.commit()
