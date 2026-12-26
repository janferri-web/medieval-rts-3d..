class_name TownProps
extends RefCounted
## Objetos simples dos moradores: vara, machado, toco, cesto, lanterna e arco. Cada um e
## uma malha so, feita uma vez e dividida por todos.

const WOOD := Color(0.36, 0.23, 0.13)
const STRAW := Color(0.62, 0.48, 0.26)
const IRON := Color(0.3, 0.3, 0.32)
const FLAME := Color(1.0, 0.72, 0.35)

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
