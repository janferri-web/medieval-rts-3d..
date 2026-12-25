class_name RiverPlants
extends RefCounted
## Plantas e pedrinhas do resto do rio (R5), feitas por contas. Todas as plantas
## tem 1 m de altura (o jogo estica em Y ate a superficie) e usam o shader de
## capim: alfa da cor do vertice = quanto balanca.

## Pedrinhas e folhas caidas: a cor vem de cada copia.
const PEBBLE := """
shader_type spatial;
render_mode diffuse_burley, specular_disabled, cull_disabled;
varying vec3 wpos;
varying vec3 lp;
""" + RiverProps.CAUSTIC + """
void vertex() {
	lp = VERTEX;
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}
void fragment() {
	float n = fract(sin(dot(floor(lp * 14.0), vec3(12.9, 78.2, 37.7))) * 43758.5);
	vec3 c = pow(COLOR.rgb, vec3(2.2)) * (0.85 + 0.25 * n);
	ALBEDO = c * (wpos.y < 0.0 ? 1.0 + caustic(wpos.xz + wpos.y * 0.4) * 0.9 : 1.0);
	ROUGHNESS = 0.9;
	if (!FRONT_FACING) {
		NORMAL = -NORMAL;
	}
}
"""

## Tapete de algas no fundo: beirada desfiada, some na areia.
const ALGAE := """
shader_type spatial;
render_mode blend_mix, depth_draw_never, diffuse_burley, specular_disabled;
varying vec3 wpos;
""" + RiverProps.CAUSTIC + """
float hash(vec2 p) {
	return fract(sin(dot(p, vec2(12.99, 78.23))) * 43758.5);
}
float noise(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}
void fragment() {
	float n = noise(wpos.xz * 2.2) * 0.6 + noise(wpos.xz * 6.5) * 0.4;
	float edge = 1.0 - length(UV * 2.0 - 1.0);
	ALPHA = smoothstep(0.0, 0.5, edge + (n - 0.55) * 1.1) * 0.82 * COLOR.a;
	vec3 c = pow(COLOR.rgb, vec3(2.2)) * (0.6 + 0.8 * noise(wpos.xz * 11.0));
	ALBEDO = c * (1.0 + caustic(wpos.xz + wpos.y * 0.4) * 0.9);
	ROUGHNESS = 0.95;
}
"""

## Asas de libelula: batem em volta do corpo.
const FLUTTER := """
shader_type spatial;
render_mode cull_disabled, diffuse_burley;
void vertex() {
	float w = COLOR.a;
	VERTEX.y += sin(TIME * 55.0 + float(INSTANCE_ID) * 2.0 + VERTEX.z * 40.0) * abs(VERTEX.x) * 0.55 * w;
}
void fragment() {
	ALBEDO = pow(COLOR.rgb, vec3(2.2));
	EMISSION = ALBEDO * 0.12;
	ROUGHNESS = 0.25;
	SPECULAR = 0.7;
}
"""

static var _cache := {}


static func _tri(o: Dictionary, p: Array, c: Array, n := Vector3.UP) -> void:
	for i in 3:
		o["v"].append(p[i])
		o["n"].append(n)
		o["c"].append(c[i])
		o["u"].append(Vector2(0.05, 0.0))


## Fita que segue um caminho: larguras e cores por ponto (alfa = balanco).
static func _strip(o: Dictionary, path: Array, wide: Array, cols: Array, side: Vector3) -> void:
	for i in path.size() - 1:
		var a: Vector3 = path[i]
		var b: Vector3 = path[i + 1]
		var sa := side * float(wide[i]) * 0.5
		var sb := side * float(wide[i + 1]) * 0.5
		var n := (b - a).cross(side).normalized()
		if n.y < 0.0:
			n = -n
		n = (n + Vector3.UP).normalized()
		_tri(o, [a - sa, a + sa, b + sb], [cols[i], cols[i], cols[i + 1]], n)
		_tri(o, [a - sa, b + sb, b - sb], [cols[i], cols[i + 1], cols[i + 1]], n)


## Folha chata: oval (ou redonda com corte) em volta do centro.
static func _leaf(o: Dictionary, at: Vector3, ax: Vector3, ay: Vector3, col: Color, sides := 8, notch := false) -> void:
	var edge := col.darkened(0.14)
	edge.a = col.a
	var n := ax.cross(ay).normalized()
	if n.y < 0.0:
		n = -n
	for i in sides:
		if notch and i == 0:
			continue
		var a := TAU * i / sides
		var b := TAU * (i + 1) / sides
		_tri(o, [at, at + ax * cos(a) + ay * sin(a), at + ax * cos(b) + ay * sin(b)], [col.lightened(0.1), edge, edge], n)


static func _col(c: Color, sway: float) -> Color:
	return Color(c.r, c.g, c.b, sway)


static func _mesh(key: String, build: Callable) -> ArrayMesh:
	if not _cache.has(key):
		var o := RiverProps._blank()
		var r := RandomNumberGenerator.new()
		r.seed = hash(key)
		build.call(o, r)
		_cache[key] = RiverProps._bake(o)
	return _cache[key]


## Junco: hastes retas em touceira, algumas dobradas na ponta.
static func reed() -> ArrayMesh:
	return _mesh("junco", func(o: Dictionary, r: RandomNumberGenerator) -> void:
		for i in 17:
			var base := Vector3(r.randf_range(-0.2, 0.2), 0, r.randf_range(-0.2, 0.2))
			var out := Vector3(r.randf_range(-1, 1), 0, r.randf_range(-1, 1)).normalized() * r.randf_range(0.02, 0.13)
			var tall := r.randf_range(0.66, 1.0)
			var col := Color(0.3, 0.42, 0.18).lerp(Color(0.56, 0.5, 0.28), r.randf())
			var path: Array = [base, base + out * 0.3 + Vector3.UP * tall * 0.55, base + out + Vector3.UP * tall]
			var wide: Array = [0.034, 0.027, 0.008]
			var cols: Array = [_col(col.darkened(0.35), 0.0), _col(col, 0.4), _col(col.lightened(0.1), 0.75)]
			if i % 6 == 0:
				path.append(base + out * 2.0 + Vector3.UP * tall * 0.9)
				wide = [0.034, 0.027, 0.018, 0.006]
				cols.append(_col(col.lightened(0.16), 0.9))
			_strip(o, path, wide, cols, Vector3(out.z, 0, -out.x).normalized()))


## Taboa: folhas largas e a espiga marrom no alto.
static func cattail() -> ArrayMesh:
	return _mesh("taboa", func(o: Dictionary, r: RandomNumberGenerator) -> void:
		for i in 9:
			var a := TAU * i / 9.0 + r.randf()
			var out := Vector3(sin(a), 0, cos(a))
			var tall := r.randf_range(0.6, 0.9)
			var col := Color(0.3, 0.45, 0.2).lerp(Color(0.52, 0.56, 0.26), r.randf())
			_strip(o, [out * 0.04, out * 0.1 + Vector3.UP * tall * 0.6, out * 0.3 + Vector3.UP * tall], [0.045, 0.035, 0.004],
				[_col(col.darkened(0.35), 0.0), _col(col, 0.35), _col(col.lightened(0.15), 0.8)], Vector3(out.z, 0, -out.x))
		for i in 4:
			var base := Vector3(r.randf_range(-0.12, 0.12), 0, r.randf_range(-0.12, 0.12))
			var top := base + Vector3(r.randf_range(-0.04, 0.04), r.randf_range(0.84, 0.94), r.randf_range(-0.04, 0.04))
			var stem := Color(0.42, 0.46, 0.22)
			var brown := Color(0.25, 0.15, 0.08)
			for side: Vector3 in [Vector3.RIGHT, Vector3.BACK]:
				_strip(o, [base, top], [0.014, 0.01], [_col(stem, 0.0), _col(stem, 0.55)], side)
				_strip(o, [top, top + Vector3.UP * 0.015, top + Vector3.UP * 0.12, top + Vector3.UP * 0.135], [0.02, 0.052, 0.048, 0.012],
					[_col(brown, 0.55), _col(brown, 0.56), _col(brown.lightened(0.1), 0.58), _col(brown, 0.6)], side)
				_strip(o, [top + Vector3.UP * 0.135, top + Vector3.UP * 0.2], [0.01, 0.003], [_col(stem, 0.6), _col(stem.lightened(0.2), 0.62)], side))


## Pinheirinho-d'agua: hastes com aneis de folhas finas como penas.
static func milfoil() -> ArrayMesh:
	return _mesh("pinheirinho", func(o: Dictionary, r: RandomNumberGenerator) -> void:
		for s in 6:
			var base := Vector3(r.randf_range(-0.25, 0.25), 0, r.randf_range(-0.25, 0.25))
			var lean := Vector3(r.randf_range(0.0, 0.24), 0, r.randf_range(-0.12, 0.12))
			var tall := r.randf_range(0.55, 1.0)
			var col := Color(0.28, 0.46, 0.2).lerp(Color(0.54, 0.4, 0.2), r.randf() * 0.7)
			var at := func(f: float) -> Vector3:
				return base + lean * f * f + Vector3.UP * tall * f
			_strip(o, [base, at.call(0.5), at.call(1.0)], [0.014, 0.01, 0.006], [_col(col.darkened(0.3), 0.0), _col(col, 0.45), _col(col, 0.9)], Vector3.RIGHT)
			for k in 9:
				var f := (k + 1.0) / 9.5
				var p: Vector3 = at.call(f)
				for j in 5:
					var a := TAU * j / 5.0 + k * 0.7
					var d := Vector3(sin(a), 0.45, cos(a)) * 0.075 * (1.15 - f * 0.5)
					var c := _col(col.lightened(f * 0.2), f * 0.9)
					_tri(o, [p, p + d + Vector3(d.z, 0, -d.x) * 0.16, p + d - Vector3(d.z, 0, -d.x) * 0.16], [c, c, c]))


## Espiga-d'agua: folhas ovais cor de oliva e bronze, em degraus.
static func pondweed() -> ArrayMesh:
	return _mesh("espiga", func(o: Dictionary, r: RandomNumberGenerator) -> void:
		for s in 5:
			var base := Vector3(r.randf_range(-0.22, 0.22), 0, r.randf_range(-0.22, 0.22))
			var lean := Vector3(r.randf_range(0.05, 0.3), 0, r.randf_range(-0.15, 0.15))
			var tall := r.randf_range(0.6, 1.0)
			var col := Color(0.42, 0.48, 0.18).lerp(Color(0.6, 0.36, 0.18), r.randf())
			var top := base + lean + Vector3.UP * tall
			_strip(o, [base, base + lean * 0.4 + Vector3.UP * tall * 0.55, top], [0.012, 0.009, 0.006], [_col(col.darkened(0.4), 0.0), _col(col.darkened(0.2), 0.4), _col(col, 0.85)], Vector3.RIGHT)
			for k in 8:
				var f := (k + 1.0) / 8.5
				var p := base + lean * f * f + Vector3.UP * tall * f
				var a := k * 2.4 + s
				var d := Vector3(sin(a), 0.25, cos(a))
				_leaf(o, p + d * 0.06, d * 0.075, d.cross(Vector3.UP).normalized() * 0.028, _col(col.lightened(f * 0.15), f * 0.85), 6))


## Ranunculo de rio: cabeleiras compridas levadas pela corrente, com
## filamentos, e florzinhas brancas onde elas chegam na superficie.
static func crowfoot() -> ArrayMesh:
	return _mesh("ranunculo", func(o: Dictionary, r: RandomNumberGenerator) -> void:
		for s in 18:
			var base := Vector3(r.randf_range(-0.3, 0.2), 0, r.randf_range(-0.3, 0.3))
			var long := r.randf_range(1.6, 3.2)
			var high := r.randf_range(0.5, 0.97)
			var up := s % 2 == 0  # metade chega na superficie e da flor
			if up:
				high = 0.99
			var col := Color(0.16, 0.34, 0.16).lerp(Color(0.34, 0.47, 0.18), r.randf())
			var side := r.randf_range(-0.45, 0.45)
			var wave := r.randf() * TAU
			var at := func(f: float) -> Vector3:
				return base + Vector3(long * f, high * (1.0 - pow(1.0 - f, 3.2)), side * f + 0.14 * sin(f * 8.0 + wave) * f)
			var path: Array = []
			var wide: Array = []
			var cols: Array = []
			for i in 9:
				var f := i / 8.0
				path.append(at.call(f))
				wide.append(0.034 * (1.0 - f * 0.55))
				cols.append(_col(col.lightened(f * 0.16).darkened(0.25 * (1.0 - f)), 0.2 + f * 0.5))
			_strip(o, path, wide, cols, Vector3.BACK)
			for k in 3:  # filamentos que abrem para os lados
				var f := 0.35 + k * 0.22
				var p: Vector3 = at.call(f)
				for j: float in [-1.0, 1.0]:
					var tip := p + Vector3(0.34, r.randf_range(-0.02, 0.012), j * r.randf_range(0.05, 0.14))
					tip.y = minf(tip.y, 0.99)
					_strip(o, [p, tip], [0.012, 0.003], [_col(col, 0.2 + f * 0.5), _col(col.lightened(0.2), 0.3 + f * 0.5)], Vector3.BACK)
			if up:
				for k in 2:
					var f := 0.72 + k * 0.24
					var p: Vector3 = at.call(f)
					var head := Vector3(p.x, 1.0, p.z + r.randf_range(-0.08, 0.08))
					for j in 5:
						var a := TAU * j / 5.0 + s + k
						_leaf(o, head + Vector3(sin(a), 0, cos(a)) * 0.022, Vector3(sin(a), 0, cos(a)) * 0.022, Vector3(cos(a), 0, -sin(a)) * 0.016, _col(Color(0.95, 0.95, 0.9), 0.2), 4)
					_leaf(o, head + Vector3.UP * 0.003, Vector3(0.011, 0, 0), Vector3(0, 0, 0.011), _col(Color(0.95, 0.76, 0.16), 0.2), 4))


## Nenufar amarelo: talos curvos do fundo ate a folha grande; com `flower`,
## tambem um botao ou uma flor em taca.
static func yellow_lily(flower := false) -> ArrayMesh:
	return _mesh("nenufar_flor" if flower else "nenufar", func(o: Dictionary, r: RandomNumberGenerator) -> void:
		var stem := Color(0.24, 0.3, 0.12)
		for i in 6:
			var a := TAU * i / 6.0 + r.randf_range(-0.3, 0.3)
			var reach := r.randf_range(0.35, 0.95)
			var top := Vector3(sin(a) * reach, 1.0, cos(a) * reach)
			var bend := Vector3(-top.z, 0, top.x) * r.randf_range(-0.35, 0.35)
			var path: Array = []
			var wide: Array = []
			var cols: Array = []
			for k in 6:
				var f := k / 5.0
				path.append(Vector3(top.x * f * f, f, top.z * f * f) + bend * sin(f * PI))
				wide.append(0.013 - f * 0.005)
				cols.append(_col(stem.darkened(0.3 * (1.0 - f)), 0.3 * sin(f * PI) + 0.05 * f))
			_strip(o, path, wide, cols, Vector3(cos(a), 0, -sin(a)))
			var s := r.randf_range(0.16, 0.3)
			var yaw := r.randf() * TAU
			var green := Color(0.18, 0.36, 0.14).lerp(Color(0.42, 0.46, 0.16), r.randf())
			_leaf(o, top, Vector3(cos(yaw), 0, sin(yaw)) * s, Vector3(-sin(yaw), 0, cos(yaw)) * s * 0.82, _col(green, 0.05), 14, true)
		for i in 5:  # folhas fundas, bem abertas
			var a := r.randf() * TAU
			var p := Vector3(sin(a) * 0.34, r.randf_range(0.14, 0.45), cos(a) * 0.34)
			_strip(o, [Vector3.ZERO, p * Vector3(0.4, 0.8, 0.4), p], [0.016, 0.012, 0.01], [_col(stem, 0.0), _col(stem, 0.2), _col(stem, 0.4)], Vector3(cos(a), 0, -sin(a)))
			_leaf(o, p, Vector3(sin(a), 0, cos(a)) * 0.24, Vector3(cos(a), 0.05, -sin(a)) * 0.17, _col(Color(0.34, 0.44, 0.17), 0.45), 10)
		if flower:
			var at := Vector3(r.randf_range(-0.2, 0.2), 1.0, r.randf_range(-0.2, 0.2))
			_strip(o, [Vector3.ZERO, at * Vector3(0.3, 0.5, 0.3), at + Vector3.UP * 0.012], [0.018, 0.012, 0.012], [_col(stem, 0.0), _col(stem, 0.3), _col(stem, 0.05)], Vector3.RIGHT)
			for j in 6:
				var a := TAU * j / 6.0
				var d := Vector3(sin(a), 0, cos(a))
				_leaf(o, at + d * 0.034 + Vector3.UP * 0.034, d * 0.026 + Vector3.UP * 0.026, Vector3(d.z, 0, -d.x) * 0.03, _col(Color(0.96, 0.76, 0.08), 0.05), 8)
			_leaf(o, at + Vector3.UP * 0.036, Vector3(0.02, 0, 0), Vector3(0, 0, 0.02), _col(Color(0.8, 0.5, 0.05), 0.05), 6))


## Pedra pequena arredondada (32 faces).
static func pebble() -> ArrayMesh:
	if not _cache.has("seixo"):
		var o := RiverProps._blank()
		var p: Array[Vector3] = [Vector3.RIGHT, Vector3.UP, Vector3.BACK, Vector3.LEFT, Vector3.DOWN, Vector3.FORWARD]
		var r := RandomNumberGenerator.new()
		r.seed = 3
		var bump := {}
		var at := func(q: Vector3) -> Vector3:
			var u := q.normalized()
			var key := Vector3i((u * 100.0).round())
			if not bump.has(key):
				bump[key] = r.randf_range(0.82, 1.18)
			return u * float(bump[key])
		for f: Array in [[0, 1, 2], [2, 1, 3], [3, 1, 5], [5, 1, 0], [2, 4, 0], [3, 4, 2], [5, 4, 3], [0, 4, 5]]:
			var a: Vector3 = p[f[0]]
			var b: Vector3 = p[f[1]]
			var c: Vector3 = p[f[2]]
			for t: Array in [[a, a + b, a + c], [a + b, b, b + c], [a + c, b + c, c], [a + b, b + c, a + c]]:
				for q: Vector3 in t:
					var v: Vector3 = at.call(q)
					o["v"].append(v)
					o["n"].append(v.normalized())
					o["c"].append(Color.WHITE)
					o["u"].append(Vector2.ZERO)
		var m := RiverProps._bake(o)
		m.surface_set_material(0, RiverProps.material("seixo", PEBBLE, ""))
		_cache["seixo"] = m
	return _cache["seixo"]


## Folha seca caida no fundo.
static func dead_leaf() -> ArrayMesh:
	if not _cache.has("folha"):
		var o := RiverProps._blank()
		var w := Color.WHITE
		_leaf(o, Vector3(0, 0.012, 0), Vector3(1.0, 0.2, 0), Vector3(0, 0.05, 0.55), w, 8)
		var m := RiverProps._bake(o)
		m.surface_set_material(0, RiverProps.material("seixo", PEBBLE, ""))
		_cache["folha"] = m
	return _cache["folha"]


## Quadrado de 2 x 2 m, levemente abaulado no meio, para o tapete de algas.
static func patch() -> Mesh:
	if not _cache.has("tapete"):
		var m := PlaneMesh.new()
		m.size = Vector2(2.0, 2.0)
		m.material = RiverProps.material("algas", ALGAE, "")
		_cache["tapete"] = m
	return _cache["tapete"]


static func dragonfly() -> ArrayMesh:
	if not _cache.has("libelula"):
		var o := RiverProps._blank()
		var blue := Color(0.1, 0.42, 0.72, 0.0)
		for side: Vector3 in [Vector3.RIGHT, Vector3.UP]:
			_strip(o, [Vector3(0, 0, 0.035), Vector3(0, 0, 0.018), Vector3(0, 0, -0.005), Vector3(0, 0, -0.075)], [0.006, 0.016, 0.008, 0.004],
				[blue.darkened(0.4), blue, blue.lightened(0.2), Color(0.05, 0.2, 0.4, 0.0)], side)
		for s: float in [-1.0, 1.0]:
			for z: float in [0.016, -0.004]:
				var wing := Color(0.75, 0.86, 0.95, 1.0)
				_leaf(o, Vector3(s * 0.038, 0.006, z), Vector3(s * 0.034, 0, -0.004), Vector3(0, 0, 0.0075), wing, 6)
		var m := RiverProps._bake(o)
		m.surface_set_material(0, RiverProps.material("libelula", FLUTTER, ""))
		_cache["libelula"] = m
	return _cache["libelula"]
