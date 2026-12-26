class_name HuntLoot
extends RefCounted
## O que a caca rende, em 3D, para a vitrine do mercado e os icones: peles
## esticadas, carne no osso, presas, garra, pena e a muda da vibora.

const DIR := "res://assets/textures/fauna/"
const MEAT := Color(0.50, 0.10, 0.08)
const FAT := Color(0.86, 0.74, 0.62)
const BONE := Color(0.88, 0.83, 0.70)


static func model(id: String) -> Node3D:
	match id:
		"carne_pequena":
			return _meat(0.05, 0.13, true)
		"carne_caca":
			return _meat(0.105, 0.2, false)
		"presa_javali":
			return _fang(0.17, 0.017, 2.1, BONE)
		"dente_lobo":
			return _fang(0.055, 0.0085, 0.75, BONE.lightened(0.15))
		"garra_urso":
			return _fang(0.11, 0.0125, 1.25, Color(0.17, 0.13, 0.10))
		"presa_vibora":
			return _fang(0.03, 0.0021, 1.0, Color(0.93, 0.91, 0.83))
		"pena":
			return _sheet("penas", Vector2(0.09, 0.18), 0.02, 0.0)
		"escama_vibora":
			return _shed()
	return _sheet(id, Vector2.ONE * (1.5 if id == "pele_urso" else 0.9), 0.05, 0.03)


## Folha com a textura recortada, um pouco curva e ondulada.
static func _sheet(tex: String, size: Vector2, bow: float, wave: float) -> Node3D:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var n := 20
	for j in n + 1:
		for i in n + 1:
			var u := float(i) / n
			var v := float(j) / n
			var x := u * 2.0 - 1.0
			var y := v * 2.0 - 1.0
			var z := -(x * x + y * y * 0.4) * bow + (sin(x * 7.0 + y * 3.0) * 0.5 + sin(y * 9.0 - x * 4.0) * 0.5) * wave * (0.3 + absf(x)) * size.x
			st.set_uv(Vector2(u, v))
			st.add_vertex(Vector3(x * size.x * 0.5, -y * size.y * 0.5, z))
	for j in n:
		for i in n:
			var a := j * (n + 1) + i
			for k: int in [a, a + 1, a + n + 1, a + 1, a + n + 2, a + n + 1]:
				st.add_index(k)
	st.generate_normals()
	var m := StandardMaterial3D.new()
	m.albedo_texture = load(DIR + tex + ".png")
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
	m.alpha_scissor_threshold = 0.45
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.roughness = 0.62 if tex.begins_with("couro_corco") else 0.92
	m.metallic_specular = 0.3
	return _node(st.commit(), m)


static func _node(mesh: Mesh, m: Material) -> Node3D:
	var n := Node3D.new()
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = m
	n.add_child(mi)
	return n


static func _paint(rough: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.vertex_color_is_srgb = true
	m.roughness = rough
	m.metallic_specular = 0.5
	return m


## Tubo ao longo de uma linha: raio e cor em cada anel; lump = superficie irregular.
static func _tube(st: SurfaceTool, line: Array, radii: Array, cols: Array, sides: int, lump := 0.0, flat := 1.0) -> void:
	var rings: Array = []
	for i in line.size():
		var t: Vector3 = ((line[mini(i + 1, line.size() - 1)] as Vector3) - (line[maxi(i - 1, 0)] as Vector3)).normalized()
		var s := t.cross(Vector3.BACK).normalized()
		var b := t.cross(s)
		var ring := []
		for k in sides:
			var a := TAU * k / sides
			var l := 1.0 + lump * (sin(a * 3.0 + i * 0.9) * 0.6 + sin(a * 5.0 - i * 1.7) * 0.4)
			ring.append(line[i] + (s * cos(a) + b * sin(a) * flat) * float(radii[i]) * l)
		rings.append(ring)
	for i in line.size() - 1:
		for k in sides:
			var q := (k + 1) % sides
			for e: Array in [[i, k], [i + 1, k], [i, q], [i, q], [i + 1, k], [i + 1, q]]:
				var c: Color = cols[mini(e[0], cols.size() - 1)]
				st.set_color(c.darkened(0.12 * (0.5 + 0.5 * sin(e[1] * 2.3 + e[0] * 1.1))))
				st.set_smooth_group(0)
				st.add_vertex(rings[e[0]][e[1]])


static func _fang(long: float, r: float, bend: float, col: Color) -> Node3D:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var line := []
	var radii := []
	var cols := []
	var p := Vector3.ZERO
	for i in 17:
		var u := i / 16.0
		line.append(p)
		radii.append(maxf(r * (sqrt(1.0 - u) * 0.85 + 0.15 * (1.0 - u)), 0.00005) if i > 0 else 0.00005)
		cols.append((col.darkened(0.45) if u < 0.12 else col).lerp(col.lightened(0.12), u))
		p += Vector3(sin(bend * u), cos(bend * u), 0) * long / 16.0
	line[0] = line[1] - Vector3(0, long * 0.004, 0)
	_tube(st, line, radii, cols, 14)
	st.index()
	st.generate_normals()
	return _node(st.commit(), _paint(0.32))


## Peca de carne com a gordura em volta e o osso aparecendo.
static func _meat(r: float, long: float, leg: bool) -> Node3D:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var line := []
	var radii := []
	var cols := []
	var n := 22
	for i in n + 1:
		var u := float(i) / n
		line.append(Vector3(0, (u - 0.5) * long, 0))
		var body := pow(clampf(sin(PI * pow(u, 0.72 if leg else 0.9)), 0.0, 1.0), 0.62)
		radii.append(maxf(r * body, 0.0004))
		var fat := smoothstep(0.35, 0.5, absf(sin(u * 8.0))) * (0.25 if leg else 0.45)
		cols.append(MEAT.lerp(FAT, fat).darkened(0.15 * (1.0 - body)))
	_tube(st, line, radii, cols, 20, 0.07, 0.72)
	var top := long * 0.5
	var b := r * (0.17 if leg else 0.2)
	var bone := []
	var rb := []
	for e: Array in [[-0.12, 0.6], [0.0, 1.0], [0.26, 0.85], [0.36, 1.25], [0.44, 1.5], [0.50, 1.2], [0.53, 0.02]]:
		bone.append(Vector3(0, top - r * 0.25 + e[0] * long * 0.8, 0))
		rb.append(b * e[1])
	_tube(st, bone, rb, [BONE], 12)
	st.index()
	st.generate_normals()
	return _node(st.commit(), _paint(0.42))


## Muda da vibora, meio enrolada.
static func _shed() -> Node3D:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var n := 40
	for i in n + 1:
		var u := float(i) / n
		var c := Vector3(sin(u * 7.5) * 0.055, (u - 0.5) * 0.26, cos(u * 7.5) * 0.02)
		var w := 0.03 * sin(PI * clampf(u * 0.9 + 0.08, 0.0, 1.0))
		for k in 9:
			var a := (k / 8.0 - 0.5) * 2.6
			st.set_uv(Vector2(k / 8.0, u * 3.0))
			st.add_vertex(c + Vector3(sin(a) * w, 0, cos(a) * w))
	for i in n:
		for k in 8:
			var a := i * 9 + k
			for q: int in [a, a + 9, a + 1, a + 1, a + 9, a + 10]:
				st.add_index(q)
	st.generate_normals()
	var m := StandardMaterial3D.new()
	m.albedo_texture = load(DIR + "escama_vibora.png")
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.roughness = 0.38
	return _node(st.commit(), m)
