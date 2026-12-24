class_name CoralMeshes
extends RefCounted
## Corais, anemonas, esponjas e algas do jardim do rio, todos feitos por contas
## e bem leves. Cor do vertice: r = claro/escuro, g = quanto e ponta (clareia),
## a = quanto balanca. A cor de cada copia vem em INSTANCE_CUSTOM.

const SHADER := """
shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_schlick_ggx;
uniform float sway = 0.2;
uniform float glow = 0.2;
varying vec3 wpos;
varying vec3 base;
""" + RiverProps.CAUSTIC + """
void vertex() {
	base = INSTANCE_CUSTOM.rgb;
	vec3 o = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	vec3 p = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	float a = COLOR.a * COLOR.a;
	float t = TIME * 1.1 + o.x * 0.7 + o.z * 0.9 - COLOR.a * 2.2;
	p.x += (0.35 + 0.65 * sin(t)) * a * sway;
	p.z += 0.7 * sin(t * 0.73 + VERTEX.x * 9.0) * a * sway;
	wpos = p;
	VERTEX = (inverse(MODEL_MATRIX) * vec4(p, 1.0)).xyz;
}
void fragment() {
	vec3 tip = mix(base, vec3(1.0, 0.95, 0.8), 0.62);
	vec3 c = mix(base, tip, COLOR.g) * (0.3 + 0.75 * COLOR.r);
	vec3 q = wpos * 24.0;  // polipos: bolinhas claras, so de perto
	float h = fract(sin(dot(floor(q), vec3(12.99, 78.23, 37.72))) * 43758.5);
	float dot_ = smoothstep(0.36, 0.2, length(fract(q) - 0.5)) * step(0.45, h);
	c = mix(c, tip, dot_ * 0.45);
	c = pow(c, vec3(2.2));
	ALBEDO = c * (1.0 + caustic(wpos.xz + wpos.y * 0.4) * 0.8);
	EMISSION = c * glow;
	ROUGHNESS = 0.75;
	SPECULAR = 0.25;
	if (!FRONT_FACING) {
		NORMAL = -NORMAL;
	}
}
"""

static var _cache := {}
static var _mat: ShaderMaterial


static func material() -> ShaderMaterial:
	if _mat == null:
		var sh := Shader.new()
		sh.code = SHADER
		_mat = ShaderMaterial.new()
		_mat.shader = sh
	return _mat


static func _c(shade: float, tip: float, sway := 0.0) -> Color:
	return Color(shade, tip, 0.0, sway)


static func _tri(o: Dictionary, p: Array, c: Array, n: Array) -> void:
	for i in 3:
		o["v"].append(p[i])
		o["c"].append(c[i])
		o["n"].append(n[i])
		o["u"].append(Vector2.ZERO)


## Tubo que afina seguindo o caminho; uma cor por ponto do caminho.
static func _tube(o: Dictionary, path: Array, radii: Array, cols: Array, sides: int) -> void:
	var rings: Array = []
	var norms: Array = []
	var side := Vector3.ZERO
	for i in path.size():
		var p: Vector3 = path[i]
		var d: Vector3 = ((path[mini(i + 1, path.size() - 1)] as Vector3) - (path[maxi(i - 1, 0)] as Vector3)).normalized()
		if side == Vector3.ZERO:
			side = d.cross(Vector3.RIGHT if absf(d.x) < 0.9 else Vector3.BACK).normalized()
		else:
			side = (side - d * side.dot(d)).normalized()
		var up := d.cross(side)
		var ring: Array = []
		var nn: Array = []
		for j in sides:
			var a := TAU * j / sides
			var n := side * cos(a) + up * sin(a)
			ring.append(p + n * float(radii[i]))
			nn.append(n)
		rings.append(ring)
		norms.append(nn)
	for i in path.size() - 1:
		for j in sides:
			var k := (j + 1) % sides
			_tri(o, [rings[i][j], rings[i][k], rings[i + 1][k]], [cols[i], cols[i], cols[i + 1]], [norms[i][j], norms[i][k], norms[i + 1][k]])
			if float(radii[i + 1]) > 0.001:
				_tri(o, [rings[i][j], rings[i + 1][k], rings[i + 1][j]], [cols[i], cols[i + 1], cols[i + 1]], [norms[i][j], norms[i + 1][k], norms[i + 1][j]])


## Fita chata virada para `side`.
static func _strip(o: Dictionary, path: Array, wide: Array, cols: Array, side: Vector3) -> void:
	for i in path.size() - 1:
		var a: Vector3 = path[i]
		var b: Vector3 = path[i + 1]
		var sa := side * float(wide[i]) * 0.5
		var sb := side * float(wide[i + 1]) * 0.5
		var n := (b - a).cross(side).normalized()
		n = (n + Vector3.UP * 0.8).normalized()
		_tri(o, [a - sa, a + sa, b + sb], [cols[i], cols[i], cols[i + 1]], [n, n, n])
		_tri(o, [a - sa, b + sb, b - sb], [cols[i], cols[i + 1], cols[i + 1]], [n, n, n])


static func _build(key: String, build: Callable) -> ArrayMesh:
	if not _cache.has(key):
		var o := {"v": PackedVector3Array(), "c": PackedColorArray(), "n": PackedVector3Array(), "u": PackedVector2Array()}
		var r := RandomNumberGenerator.new()
		r.seed = hash(key)
		build.call(o, r)
		var arr := []
		arr.resize(Mesh.ARRAY_MAX)
		arr[Mesh.ARRAY_VERTEX] = o["v"]
		arr[Mesh.ARRAY_NORMAL] = o["n"]
		arr[Mesh.ARRAY_COLOR] = o["c"]
		arr[Mesh.ARRAY_TEX_UV] = o["u"]
		var m := ArrayMesh.new()
		m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		m.surface_set_material(0, material())
		_cache[key] = m
	return _cache[key]


## Coral galhada: tronco que se abre em galhos de pontas claras.
static func branch() -> ArrayMesh:
	return _build("galhada", func(o: Dictionary, r: RandomNumberGenerator) -> void:
		for i in 6:
			var a := TAU * i / 6.0 + r.randf_range(-0.4, 0.4)
			var out := Vector3(cos(a), 0, sin(a))
			var mid := out * r.randf_range(0.08, 0.17) + Vector3.UP * r.randf_range(0.18, 0.3)
			var end := mid + out * r.randf_range(0.03, 0.14) + Vector3.UP * r.randf_range(0.2, 0.34)
			_tube(o, [out * 0.03, mid, end], [0.055, 0.035, 0.016], [_c(0.35, 0.0), _c(0.75, 0.05), _c(1.0, 0.9)], 5)
			for j in 2:
				var from := mid.lerp(end, r.randf_range(0.0, 0.5))
				var turn := a + r.randf_range(-1.8, 1.8)
				var tip := from + Vector3(cos(turn) * 0.11, r.randf_range(0.1, 0.22), sin(turn) * 0.11)
				_tube(o, [from, from.lerp(tip, 0.6) + Vector3(0, -0.01, 0), tip], [0.028, 0.02, 0.009], [_c(0.75, 0.0), _c(0.9, 0.25), _c(1.0, 1.0)], 4))


## Leque: galhos achatados num plano so.
static func fan() -> ArrayMesh:
	return _build("leque", func(o: Dictionary, r: RandomNumberGenerator) -> void:
		var grow := func(me: Callable, from: Vector3, ang: float, long: float, wide: float, depth: int) -> void:
			var to := from + Vector3(sin(ang) * long, cos(ang) * long, r.randf_range(-0.015, 0.015))
			var f := from.y / 0.9
			_strip(o, [from, to], [wide, wide * 0.68], [_c(0.45 + f * 0.5, depth * 0.05 if depth < 4 else 0.7, f * 0.45), _c(0.55 + to.y * 0.5, 0.1 if depth < 4 else 1.0, to.y * 0.5)], Vector3(cos(ang), -sin(ang), 0))
			if depth < 4:
				for s: float in [-1.0, 1.0]:
					me.call(me, to, ang + s * r.randf_range(0.3, 0.62), long * r.randf_range(0.72, 0.86), wide * 0.68, depth + 1)
				if depth < 3:
					me.call(me, from.lerp(to, 0.5), ang + r.randf_range(-1.0, 1.0), long * 0.55, wide * 0.5, depth + 2)
		for a: float in [-0.45, 0.05, 0.5]:
			grow.call(grow, Vector3(0, 0.02, 0), a, 0.26, 0.06, 0)
		_tube(o, [Vector3(0, -0.03, 0), Vector3(0, 0.08, 0)], [0.06, 0.035], [_c(0.3, 0.0), _c(0.5, 0.0)], 5))


## Esponjas-tubo: canudos abertos com a boca clara.
static func tubes() -> ArrayMesh:
	return _build("tubos", func(o: Dictionary, r: RandomNumberGenerator) -> void:
		for i in 6:
			var a := TAU * i / 6.0 + r.randf_range(-0.3, 0.3)
			var out := Vector3(cos(a), 0, sin(a))
			var base := out * (0.0 if i == 0 else r.randf_range(0.08, 0.17))
			var tall := r.randf_range(0.22, 0.66)
			var rad := r.randf_range(0.04, 0.075)
			var top := base + out * r.randf_range(0.02, 0.12) + Vector3.UP * tall
			_tube(o, [base, base.lerp(top, 0.5) + out * 0.015, top, top + Vector3.UP * 0.025], [rad * 0.7, rad * 0.9, rad, rad * 1.25],
				[_c(0.3, 0.0), _c(0.7, 0.0), _c(0.95, 0.15), _c(1.0, 0.9)], 7)
			_tube(o, [top + Vector3.UP * 0.025, top + Vector3.DOWN * 0.1], [rad * 0.82, rad * 0.4], [_c(0.55, 0.3), _c(0.05, 0.0)], 7))


## Coral-cerebro: cupula cheia de sulcos.
static func brain() -> ArrayMesh:
	return _build("cerebro", func(o: Dictionary, r: RandomNumberGenerator) -> void:
		const N := 18
		const M := 7
		var at := func(i: int, j: int) -> Array:
			var a := TAU * (i % N) / N
			var e := PI * 0.5 * j / M
			var g := sin(a * 7.0 + sin(e * 9.0) * 2.0) * sin(e * 8.0 + sin(a * 3.0) * 2.0)
			var rad := 0.34 * (1.0 + 0.08 * g) * (1.0 if j > 0 else 0.86)
			var p := Vector3(cos(a) * cos(e) * rad, sin(e) * rad * 0.8 - 0.02, sin(a) * cos(e) * rad)
			return [p, _c(0.42 + 0.5 * clampf(g + 0.5, 0.0, 1.0), clampf(g - 0.25, 0.0, 1.0)), Vector3(p.x, p.y * 1.3 + 0.03, p.z).normalized()]
		for j in M:
			for i in N:
				var q := [at.call(i, j), at.call(i + 1, j), at.call(i + 1, j + 1), at.call(i, j + 1)]
				_tri(o, [q[0][0], q[1][0], q[2][0]], [q[0][1], q[1][1], q[2][1]], [q[0][2], q[1][2], q[2][2]])
				if j < M - 1:
					_tri(o, [q[0][0], q[2][0], q[3][0]], [q[0][1], q[2][1], q[3][1]], [q[0][2], q[2][2], q[3][2]]))


## Coral-mesa: pratos em degraus com a beirada clara.
static func plates() -> ArrayMesh:
	return _build("pratos", func(o: Dictionary, r: RandomNumberGenerator) -> void:
		for e: Array in [[Vector3(0, 0.36, 0), 0.34], [Vector3(0.24, 0.22, 0.1), 0.24], [Vector3(-0.22, 0.5, -0.08), 0.22], [Vector3(-0.12, 0.14, 0.22), 0.18]]:
			var c: Vector3 = e[0]
			var rad: float = e[1]
			_tube(o, [Vector3(c.x * 0.2, 0, c.z * 0.2), c + Vector3.DOWN * 0.03], [0.06, 0.03], [_c(0.3, 0.0), _c(0.55, 0.0)], 5)
			var rim: Array[Vector3] = []
			for i in 14:
				var a := TAU * i / 14.0
				var k := rad * r.randf_range(0.8, 1.15)
				rim.append(c + Vector3(cos(a) * k, 0.05 + r.randf_range(-0.012, 0.02), sin(a) * k))
			for i in 14:
				var p: Vector3 = rim[i]
				var q: Vector3 = rim[(i + 1) % 14]
				var up := Vector3.UP
				_tri(o, [c + Vector3.UP * 0.01, p, q], [_c(0.6, 0.0), _c(1.0, 0.85), _c(1.0, 0.85)], [up, up, up])
				_tri(o, [c + Vector3.DOWN * 0.04, q, p], [_c(0.25, 0.0), _c(0.55, 0.3), _c(0.55, 0.3)], [-up, -up, -up]))


## Anemona: um tufo de dedos moles que balancam.
static func anemone() -> ArrayMesh:
	return _build("anemona", func(o: Dictionary, r: RandomNumberGenerator) -> void:
		_tube(o, [Vector3(0, -0.02, 0), Vector3(0, 0.1, 0), Vector3(0, 0.13, 0)], [0.11, 0.09, 0.02], [_c(0.25, 0.0), _c(0.45, 0.0), _c(0.5, 0.0)], 8)
		for i in 24:
			var a := i * 2.4
			var k := sqrt((i + 0.5) / 24.0)
			var out := Vector3(cos(a), 0, sin(a))
			var from := out * k * 0.085 + Vector3.UP * 0.1
			var long := r.randf_range(0.14, 0.27)
			var mid := from + out * long * (0.25 + k * 0.5) + Vector3.UP * long * 0.7
			var end := mid + out * long * k * 0.55 + Vector3.UP * long * r.randf_range(0.1, 0.45)
			_tube(o, [from, mid, end], [0.014, 0.01, 0.007], [_c(0.55, 0.0, 0.0), _c(0.85, 0.15, 0.45), _c(1.0, 1.0, 0.8)], 3))


## Alga-folha: fitas largas e onduladas, 1 m de altura.
static func kelp() -> ArrayMesh:
	return _build("alga_folha", func(o: Dictionary, r: RandomNumberGenerator) -> void:
		for s in 7:
			var base := Vector3(r.randf_range(-0.14, 0.14), 0, r.randf_range(-0.14, 0.14))
			var a := r.randf() * TAU
			var out := Vector3(cos(a), 0, sin(a))
			var tall := r.randf_range(0.5, 1.0)
			var wave := r.randf() * TAU
			var path: Array = []
			var wide: Array = []
			var cols: Array = []
			for i in 9:
				var f := i / 8.0
				path.append(base + out * (0.26 * f * f) + Vector3(sin(f * 9.0 + wave) * 0.035 * f, tall * f, cos(f * 8.0 + wave) * 0.035 * f))
				wide.append((0.035 + 0.085 * sin(f * PI * 0.92)) * (1.0 + 0.22 * sin(f * 26.0 + wave)))
				cols.append(_c(0.4 + 0.55 * f, maxf(f - 0.65, 0.0) * 1.6, f * 0.95))
			_strip(o, path, wide, cols, Vector3(-out.z, 0, out.x)))


## Plumas: hastes cheias de folhinhas, como penas.
static func plume() -> ArrayMesh:
	return _build("pluma", func(o: Dictionary, r: RandomNumberGenerator) -> void:
		for s in 6:
			var base := Vector3(r.randf_range(-0.16, 0.16), 0, r.randf_range(-0.16, 0.16))
			var lean := Vector3(r.randf_range(-0.14, 0.22), 0, r.randf_range(-0.18, 0.18))
			var tall := r.randf_range(0.5, 1.0)
			var at := func(f: float) -> Vector3:
				return base + lean * f * f + Vector3.UP * tall * f
			_strip(o, [base, at.call(0.5), at.call(1.0)], [0.022, 0.016, 0.008], [_c(0.3, 0.0, 0.0), _c(0.6, 0.0, 0.45), _c(0.85, 0.3, 0.9)], Vector3.RIGHT)
			for k in 6:
				var f := (k + 1.2) / 7.2
				var p: Vector3 = at.call(f)
				for j in 4:
					var a := TAU * j / 4.0 + k * 0.8 + s
					var d := Vector3(sin(a), 0.5, cos(a)) * 0.115 * (1.2 - f * 0.55)
					var side := Vector3(d.z, 0, -d.x) * 0.24
					var c0 := _c(0.6 + f * 0.3, 0.0, f * 0.85)
					var c1 := _c(1.0, 0.35 + f * 0.6, f * 0.92)
					var n := Vector3(sin(a) * 0.4, 1.0, cos(a) * 0.4).normalized()
					_tri(o, [p, p + d * 0.6 + side, p + d], [c0, c1, c1], [n, n, n])
					_tri(o, [p, p + d, p + d * 0.6 - side], [c0, c1, c1], [n, n, n]))


## Forracao: roseta de folhas curtas e largas.
static func rosette() -> ArrayMesh:
	return _build("roseta", func(o: Dictionary, r: RandomNumberGenerator) -> void:
		for i in 11:
			var a := TAU * i / 11.0 + r.randf_range(-0.2, 0.2)
			var out := Vector3(cos(a), 0, sin(a))
			var long := r.randf_range(0.12, 0.24)
			var up := r.randf_range(0.04, 0.17)
			_strip(o, [out * 0.01, out * long * 0.6 + Vector3.UP * up, out * long + Vector3.UP * up * 0.8], [0.02, 0.07, 0.004],
				[_c(0.35, 0.0, 0.0), _c(0.8, 0.1, 0.2), _c(1.0, 0.85, 0.3)], Vector3(-out.z, 0, out.x)))


## Forracao: tufo de capim curto e fino.
static func tuft() -> ArrayMesh:
	return _build("tufo", func(o: Dictionary, r: RandomNumberGenerator) -> void:
		for i in 16:
			var base := Vector3(r.randf_range(-0.13, 0.13), 0, r.randf_range(-0.13, 0.13))
			var out := Vector3(r.randf_range(-1, 1), 0, r.randf_range(-1, 1)).normalized()
			var tall := r.randf_range(0.14, 0.36)
			_strip(o, [base, base + out * 0.03 + Vector3.UP * tall * 0.6, base + out * 0.1 + Vector3.UP * tall], [0.022, 0.015, 0.002],
				[_c(0.35, 0.0, 0.0), _c(0.75, 0.0, 0.3), _c(1.0, 0.6, 0.6)], Vector3(out.z, 0, -out.x)))


## Monte de recife: pedra baixa e esburacada, com crostas claras.
static func mound() -> ArrayMesh:
	return _build("monte", func(o: Dictionary, r: RandomNumberGenerator) -> void:
		const N := 14
		const M := 5
		var bump: Array = []
		for j in M + 1:
			for i in N:
				bump.append([r.randf_range(0.74, 1.24), r.randf()])
		var at := func(i: int, j: int) -> Array:
			var a := TAU * (i % N) / N
			var e := PI * 0.5 * j / M
			var b: Array = bump[j * N + (i % N)] if j < M else bump[M * N]
			var k: float = b[0]
			var p := Vector3(cos(a) * cos(e) * k, sin(e) * k * 0.55 - 0.08, sin(a) * cos(e) * k)
			var crust: float = 1.0 if float(b[1]) > 0.8 else 0.0
			return [p, _c(0.25 + 0.5 * float(b[1]) + 0.25 * j / M, crust * 0.55), Vector3(p.x, p.y * 2.0 + 0.2, p.z).normalized()]
		for j in M:
			for i in N:
				var q := [at.call(i, j), at.call(i + 1, j), at.call(i + 1, j + 1), at.call(i, j + 1)]
				_tri(o, [q[0][0], q[1][0], q[2][0]], [q[0][1], q[1][1], q[2][1]], [q[0][2], q[1][2], q[2][2]])
				if j < M - 1:
					_tri(o, [q[0][0], q[2][0], q[3][0]], [q[0][1], q[2][1], q[3][1]], [q[0][2], q[2][2], q[3][2]]))
