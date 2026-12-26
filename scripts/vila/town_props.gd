class_name TownProps
extends RefCounted
## Objetos simples dos moradores: vara, vassoura, alaude, carrinho, chapeus... Cada um e
## uma malha so, feita uma vez e dividida por todos.

const WOOD := Color(0.36, 0.23, 0.13)
const STRAW := Color(0.62, 0.48, 0.26)
const IRON := Color(0.3, 0.3, 0.32)
const FLAME := Color(1.0, 0.72, 0.35)

## Os que vao na mao direita; os outros ficam no chao da pessoa.
const HAND := ["machado", "vassoura", "martelo", "escova", "caneca", "pau", "regador"]

static var _made := {}
static var _plain: StandardMaterial3D
static var _glow: StandardMaterial3D


static func make(id: String) -> Node3D:
	if not _made.has(id):
		_made[id] = _build(id)
	var hold := Node3D.new()
	for m: ArrayMesh in _made[id]:
		var mi := MeshInstance3D.new()
		mi.mesh = m
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.visibility_range_end = 45.0 if id == "lanterna" else 28.0
		mi.layers |= 2
		hold.add_child(mi)
	return hold


static func _build(id: String) -> Array:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var lit := SurfaceTool.new()
	lit.begin(Mesh.PRIMITIVE_TRIANGLES)
	match id:
		"vara":
			_rod(st, Vector3(-0.12, 0.62, 0.0), Vector3(0.0, 2.0, 2.7), 0.018, WOOD)
			_rod(st, Vector3(0.0, 2.0, 2.7), Vector3(0.0, -2.6, 2.9), 0.004, Color(0.8, 0.8, 0.76))
		"machado":  # o cabo segue +X do osso da mao
			_rod(st, Vector3(-0.22, 0.085, 0.03), Vector3(0.5, 0.085, 0.03), 0.018, WOOD)
			_box(st, Vector3(0.45, 0.085, 0.1), Vector3(0.11, 0.035, 0.2), IRON)
		"toco":
			_rod(st, Vector3(0, -0.15, 0), Vector3(0, 0.42, 0), 0.27, WOOD.darkened(0.15))
			_rod(st, Vector3(0, 0.42, 0), Vector3(0, 0.425, 0), 0.27, STRAW)
			_box(st, Vector3(0, 0.427, 0), Vector3(0.36, 0.01, 0.36), STRAW)
			for e: Array in [[0.5, 0.1, 0.05], [0.46, 0.35, 0.05], [-0.52, 0.2, 0.05], [0.5, 0.22, 0.17]]:
				var c := Vector3(e[0], e[2], e[1])
				_rod(st, c - Vector3(0.05, 0, 0.24), c + Vector3(0.05, 0, 0.24), 0.07, WOOD.lightened(0.2))
		"vassoura":  # na mao direita, cabo em +X
			_rod(st, Vector3(-0.16, 0.085, 0.03), Vector3(1.02, 0.085, 0.03), 0.014, WOOD.lightened(0.1))
			_cone(st, Vector3(0.98, 0.085, 0.03), Vector3(1.32, 0.085, 0.03), 0.03, 0.13, STRAW)
		"martelo":
			_rod(st, Vector3(-0.08, 0.085, 0.03), Vector3(0.26, 0.085, 0.03), 0.015, WOOD)
			_box(st, Vector3(0.26, 0.085, 0.03), Vector3(0.06, 0.06, 0.15), IRON)
		"escova":
			_box(st, Vector3(0.0, 0.11, 0.05), Vector3(0.16, 0.07, 0.05), WOOD)
		"caneca":
			_cone(st, Vector3(-0.06, 0.085, 0.04), Vector3(0.08, 0.085, 0.04), 0.045, 0.05, WOOD.lightened(0.15))
		"pau":  # espada de brinquedo e de treino
			_rod(st, Vector3(-0.1, 0.085, 0.03), Vector3(0.75, 0.085, 0.03), 0.017, WOOD.lightened(0.25))
			_box(st, Vector3(0.06, 0.085, 0.03), Vector3(0.03, 0.03, 0.16), WOOD)
		"regador":
			_cone(st, Vector3(0.02, 0.0, 0.05), Vector3(0.02, 0.2, 0.05), 0.09, 0.11, IRON)
			_rod(st, Vector3(0.1, 0.06, 0.05), Vector3(0.3, 0.24, 0.05), 0.014, IRON)
		"alaude":  # daqui para baixo: no chao da pessoa, que olha para +Z
			for e: Array in [[-0.2, 0.05, 0.13], [-0.1, 0.13, 0.17], [0.02, 0.17, 0.11], [0.12, 0.11, 0.03]]:
				var g := Vector3(e[0], 1.07 + e[0] * 0.45, 0.2)
				_cone(st, g - Vector3(0.05, 0.022, 0), g + Vector3(0.055, 0.025, 0), e[1], e[2], WOOD.lightened(0.22))
			_rod(st, Vector3(0.1, 1.115, 0.22), Vector3(0.52, 1.305, 0.2), 0.022, WOOD.darkened(0.3))
			_rod(st, Vector3(0.52, 1.305, 0.2), Vector3(0.58, 1.28, 0.1), 0.026, WOOD.darkened(0.3))
			_rod(st, Vector3(-0.2, 0.985, 0.385), Vector3(0.52, 1.33, 0.225), 0.004, Color(0.85, 0.8, 0.66))
		"bacia":
			_cone(st, Vector3(0, 0.0, 0.62), Vector3(0, 0.3, 0.62), 0.27, 0.34, WOOD)
			_cone(st, Vector3(0, 0.27, 0.62), Vector3(0, 0.275, 0.62), 0.31, 0.31, Color(0.45, 0.58, 0.62))
			_box(st, Vector3(0.0, 0.33, 0.56), Vector3(0.36, 0.09, 0.2), Color(0.85, 0.82, 0.74))
			_cone(st, Vector3(0.62, 0.0, 0.5), Vector3(0.62, 0.28, 0.5), 0.16, 0.22, STRAW)
			_box(st, Vector3(0.62, 0.3, 0.5), Vector3(0.26, 0.1, 0.24), Color(0.55, 0.3, 0.28))
		"canteiro":  # terra mexida com mudas
			_box(st, Vector3(0, 0.03, 0.75), Vector3(1.7, 0.1, 0.8), Color(0.23, 0.15, 0.09))
			for i in 8:
				var g := Vector3(-0.7 + (i % 4) * 0.46, 0.06, 0.58 + (i / 4) * 0.36)
				for a in 3:
					_rod(st, g, g + Vector3(cos(a * 2.1 + i) * 0.11, 0.17, sin(a * 2.1 + i) * 0.11), 0.018, Color(0.24, 0.42, 0.16))
		"viga":  # o que o carpinteiro prega
			for sx: float in [-0.75, 0.75]:
				_box(st, Vector3(sx, 0.42, 0.72), Vector3(0.1, 0.84, 0.5), WOOD)
			_box(st, Vector3(0, 0.94, 0.72), Vector3(2.3, 0.18, 0.3), WOOD.lightened(0.18))
		"caixote":  # banquinho de quem fala para a rua
			_box(st, Vector3(0, 0.14, 0), Vector3(0.75, 0.28, 0.6), WOOD.lightened(0.05))
		"carrinho":
			for sx: float in [-0.27, 0.27]:
				_rod(st, Vector3(sx, 0.86, 0.12), Vector3(sx, 0.62, 1.95), 0.024, WOOD)
				_rod(st, Vector3(sx, 0.7, 0.85), Vector3(sx, 0.02, 0.8), 0.022, WOOD)
			_box(st, Vector3(0, 0.66, 1.3), Vector3(0.7, 0.05, 1.0), WOOD.lightened(0.1))
			for e: Array in [[Vector3(-0.36, 0.76, 1.3), Vector3(0.04, 0.2, 1.0)], [Vector3(0.36, 0.76, 1.3), Vector3(0.04, 0.2, 1.0)], [Vector3(0, 0.76, 1.8), Vector3(0.74, 0.2, 0.04)], [Vector3(0, 0.76, 0.82), Vector3(0.74, 0.2, 0.04)]]:
				_box(st, e[0], e[1], WOOD.lightened(0.1))
			_cone(st, Vector3(-0.04, 0.3, 1.86), Vector3(0.04, 0.3, 1.86), 0.3, 0.3, WOOD.darkened(0.2))
			for i in 11:  # macas, repolhos e abobora
				var g := Vector3(-0.24 + (i % 4) * 0.16, 0.8 + (i % 3) * 0.03, 0.95 + (i / 4) * 0.28)
				var r: float = [0.09, 0.11, 0.1][i / 4]
				var col: Color = [Color(0.68, 0.14, 0.1), Color(0.35, 0.52, 0.2), Color(0.82, 0.46, 0.12)][i / 4]
				_cone(st, g - Vector3(0, r, 0), g, r * 0.6, r, col)
				_cone(st, g, g + Vector3(0, r * 0.8, 0), r, r * 0.35, col.lightened(0.08))
		"palha":  # chapeus: no osso da cabeca
			_cone(st, Vector3(0, 0.13, 0.01), Vector3(0, 0.15, 0.01), 0.23, 0.13, STRAW)
			_cone(st, Vector3(0, 0.14, 0.01), Vector3(0, 0.25, 0.0), 0.125, 0.09, STRAW.lightened(0.08))
		"feltro":
			_cone(st, Vector3(0, 0.12, 0.02), Vector3(0, 0.145, 0.02), 0.19, 0.125, Color(0.2, 0.26, 0.17))
			_cone(st, Vector3(0, 0.14, 0.01), Vector3(0, 0.26, -0.02), 0.125, 0.06, Color(0.24, 0.31, 0.2))
			_rod(st, Vector3(0.12, 0.16, 0.0), Vector3(0.15, 0.36, -0.12), 0.012, Color(0.75, 0.3, 0.2))
		"cesto":
			for e: Array in [[0.0, 0.17], [0.1, 0.2], [0.2, 0.21]]:
				_box(st, Vector3(0, 1.0 + e[0], 0.36), Vector3(e[1] * 2.0, 0.1, e[1] * 1.5), STRAW.darkened(e[0]))
		"lanterna":
			_rod(st, Vector3(0, 0.08, 0.02), Vector3(0, 0.24, 0.02), 0.008, IRON)
			for y: float in [0.24, 0.44]:
				_box(st, Vector3(0, y, 0.02), Vector3(0.14, 0.02, 0.14), IRON)
			_box(lit, Vector3(0, 0.34, 0.02), Vector3(0.09, 0.17, 0.09), FLAME)
		"arco":
			var was := Vector3(0.0, 0.62, -0.17)
			for i in range(1, 9):
				var a := lerpf(-1.0, 1.0, i / 8.0)
				var q := Vector3(0.24 * (1.0 - a * a), -a * 0.62, -0.17)
				_rod(st, was, q, 0.014, WOOD)
				was = q
			_rod(st, Vector3(0, 0.62, -0.17), Vector3(0, -0.62, -0.17), 0.003, Color(0.8, 0.76, 0.66))
	st.generate_normals()
	st.set_material(plain())
	var out := [st.commit()]
	if id == "lanterna":
		lit.generate_normals()
		lit.set_material(glow())
		out.append(lit.commit())
	return out


static func plain() -> StandardMaterial3D:
	if _plain == null:
		_plain = StandardMaterial3D.new()
		_plain.vertex_color_use_as_albedo = true
		_plain.vertex_color_is_srgb = true
		_plain.roughness = 0.9
		_plain.cull_mode = BaseMaterial3D.CULL_DISABLED
	return _plain


static func glow() -> StandardMaterial3D:
	if _glow == null:
		_glow = StandardMaterial3D.new()
		_glow.albedo_color = FLAME
		_glow.emission_enabled = true
		_glow.emission = FLAME
		_glow.emission_energy_multiplier = 2.2
	return _glow


static func _rod(st: SurfaceTool, a: Vector3, b: Vector3, r: float, col: Color) -> void:
	var d := (b - a).normalized()
	var x := d.cross(Vector3.UP if absf(d.y) < 0.9 else Vector3.RIGHT).normalized() * r
	var z := d.cross(x)
	var ring := [x, z, -x, -z]
	for i in 4:
		var p: Vector3 = ring[i]
		var q: Vector3 = ring[(i + 1) % 4]
		_quad(st, a + p, a + q, b + q, b + p, col)


static func _cone(st: SurfaceTool, a: Vector3, b: Vector3, ra: float, rb: float, col: Color) -> void:
	const N := 9
	var d := (b - a).normalized()
	var x := d.cross(Vector3.UP if absf(d.y) < 0.9 else Vector3.RIGHT).normalized()
	var z := d.cross(x)
	for i in N:
		var p := x * cos(TAU * i / N) + z * sin(TAU * i / N)
		var q := x * cos(TAU * (i + 1) / N) + z * sin(TAU * (i + 1) / N)
		_quad(st, a + p * ra, a + q * ra, b + q * rb, b + p * rb, col)
		for e: Array in [[a, p, q, ra], [b, q, p, rb]]:
			for c: Vector3 in [e[0], e[0] + e[1] * e[3], e[0] + e[2] * e[3]]:
				st.set_color(col)
				st.add_vertex(c)


static func _box(st: SurfaceTool, c: Vector3, s: Vector3, col: Color) -> void:
	var h := s / 2.0
	for n: Vector3 in [Vector3.RIGHT, Vector3.LEFT, Vector3.UP, Vector3.DOWN, Vector3.BACK, Vector3.FORWARD]:
		var u := Vector3(n.y, n.z, n.x).abs()
		var w := n.cross(u)
		_quad(st, c + (n - u - w) * h, c + (n + u - w) * h, c + (n + u + w) * h, c + (n - u + w) * h, col)


static func _quad(st: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, d: Vector3, col: Color) -> void:
	for p: Vector3 in [a, b, c, a, c, d]:
		st.set_color(col)
		st.add_vertex(p)
