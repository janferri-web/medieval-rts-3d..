class_name TempleDecor
extends RefCounted
## R3: o templo da Deusa das Aguas. Medidas no espaco do templo: o arco na
## origem, quem chega vem de z+, a deusa fica em z-. Piso em y = 0,4.

const FLOOR := 0.4
const BASE := Vector3(0, FLOOR, -3.2)  # centro da base da concha
const TURN := -26.0
const SIZE := 1.12
const PEARL := Vector3(0.286, 0.9553, -0.057)  # no espaco do GLB da deusa
## Colunas 1 a 6, pela distancia ao arco: [x, z, altura, para onde olha a inscricao].
const COLUMNS := [
	[-4.6, 0.0, 1.4, Vector2(1.0, 0.35)], [4.6, 0.0, 0.9, Vector2(-1.0, 0.3)],
	[-4.6, 3.4, 5.2, Vector2(1.0, 0.75)], [4.6, 3.4, 3.2, Vector2(-1.0, 0.0)],
	[-4.6, -3.4, 3.4, Vector2(1.0, 0.45)], [4.6, -3.4, 2.6, Vector2(-1.0, 0.5)],
]
const SIDES := 28

## Marmore antigo. COLOR: r = numero da coluna / 10 (ou tom do bloco), g = areia,
## b = 0 piso, 0,5 bloco, 1 coluna. UV = metros na superficie.
const MARBLE := """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
uniform sampler2DArray tex_color : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D marks : filter_linear_mipmap, repeat_disable;
varying vec3 wpos;
varying vec3 lp;
varying vec3 vt;
varying vec3 vb;
varying flat float kind;
const float Y0[7] = {0.0, 0.22, 0.16, 1.05, 0.0, 0.95, 0.75};
const float TALL[7] = {1.0, 1.1, 0.7, 1.3, 1.0, 1.5, 1.6};
const float CELL[7] = {7.0, 0.0, 1.0, 4.0, 7.0, 2.0, 3.0};
""" + RiverProps.CAUSTIC + """
void vertex() {
	lp = VERTEX;
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	vec3 t = abs(NORMAL.y) > 0.8 ? vec3(1.0, 0.0, 0.0) : normalize(cross(vec3(0.0, 1.0, 0.0), NORMAL));
	vt = MODEL_NORMAL_MATRIX * t;
	vb = MODEL_NORMAL_MATRIX * cross(NORMAL, t);
	kind = COLOR.b;
}
float soft(vec2 p) {  // mancha macia, 0 a 1
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	vec4 h = fract(sin(vec4(dot(i, vec2(12.98, 78.23)), dot(i + vec2(1.0, 0.0), vec2(12.98, 78.23)), dot(i + vec2(0.0, 1.0), vec2(12.98, 78.23)), dot(i + vec2(1.0), vec2(12.98, 78.23)))) * 437.58);
	return mix(mix(h.x, h.y, f.x), mix(h.z, h.w, f.x), f.y);
}
vec2 mark(vec2 q, float cell) {  // q = 0..1 no quadro, y para baixo
	vec2 k = step(vec2(0.0), q) * step(q, vec2(1.0));
	vec2 o = vec2(mod(cell, 4.0), floor(cell / 4.0));
	return textureLod(marks, (o + clamp(q, 0.01, 0.99)) / vec2(4.0, 2.0), 0.0).rg * k.x * k.y;
}
float seg(vec2 p, vec2 a, vec2 b) {
	vec2 e = b - a;
	return length(p - a - e * clamp(dot(p - a, e) / dot(e, e), 0.0, 1.0));
}
vec2 carve(vec2 uv, float id) {
	if (kind > 0.75) {
		int i = int(id + 0.5);
		float h = TALL[i];
		return mark(vec2(uv.x / (h * 0.5) + 0.5, 1.0 - (uv.y - Y0[i]) / h), CELL[i]);
	}
	if (kind < 0.25) {  // duas inscricoes no piso
		return max(mark((uv - vec2(-1.35, 1.0)) / vec2(1.0, 2.0), 5.0), mark((uv - vec2(-0.1, -2.35)) / vec2(0.9, 1.8), 6.0));
	}
	return vec2(0.0);
}
void fragment() {
	vec3 gn = normalize(cross(dFdy(wpos), dFdx(wpos)));
	float id = COLOR.r * 10.0;
	vec3 wn = normalize((INV_VIEW_MATRIX * vec4(NORMAL, 0.0)).xyz);
	vec2 q = kind < 0.25 ? lp.xz : UV + vec2(id * 1.7, id * 0.9);
	float big = 0.5 * soft(q * 0.9 + 3.0) + 0.3 * soft(q * 2.3) + 0.2 * soft(q * 6.1);
	vec4 fine = texture(tex_color, vec3(q * 0.55, 9.0));
	float warp = texture(tex_color, vec3(q * 0.33 + 0.4, 9.0)).g;
	float lum = dot(fine.rgb, vec3(0.33));
	vec3 c = vec3(0.4, 0.365, 0.28) * (0.3 + lum * 1.75) * (0.55 + big * 0.75);
	// veios cinza
	float v1 = abs(fract(dot(q, vec2(0.52, 0.31)) + warp * 1.7) - 0.5);
	float v2 = abs(fract(dot(q, vec2(-0.37, 0.83)) + warp * 2.3 + 0.3) - 0.5);
	float vein = max(smoothstep(0.05, 0.0, v1), 0.6 * smoothstep(0.03, 0.0, v2)) * smoothstep(0.25, 0.6, big + 0.15);
	c = mix(c, vec3(0.19, 0.205, 0.18), vein * 0.75);
	// anos de rio: escorridos nas paredes e sujeira perto do chao
	float run = 0.55 * soft(vec2(q.x * 5.0, q.y * 0.55)) + 0.45 * soft(vec2(q.x * 13.0, q.y * 0.9));
	float wall = kind < 0.25 ? 0.0 : 1.0;
	c *= 1.0 - wall * 0.42 * smoothstep(0.35, 0.85, run);
	c *= 1.0 - wall * 0.5 * smoothstep(0.9, 0.0, lp.y - 0.35);
	vec2 bump = vec2(0.0);
	float deep = 0.0;
	float sand = COLOR.g;
	if (kind < 0.25) {  // placas do piso
		vec2 s = lp.xz / 1.5 + vec2(0.0, 0.0);
		vec2 cell = floor(s);
		float h = fract(sin(dot(cell, vec2(12.98, 78.23))) * 43758.5);
		c *= 0.62 + 0.5 * h;
		vec2 e = (0.5 - abs(fract(s) - 0.5)) * 1.5;
		float gap = smoothstep(0.02, 0.004, min(e.x, e.y) + (lum - 0.5) * 0.05);
		// fissura no canto de duas placas; some antes da junta seguinte
		vec2 w = lp.xz + (vec2(warp, lum) - 0.5) * 0.16;
		float d = min(seg(w, vec2(-2.1, -1.0), vec2(-0.9, -1.62)), seg(w, vec2(-0.9, -1.62), vec2(0.75, -1.35)));
		d = min(d, seg(w, vec2(-0.5, -1.56), vec2(0.05, -2.3)));
		float crack = smoothstep(0.022, 0.004, d) * smoothstep(0.95, 0.2, lp.x);
		deep = max(gap, crack);
		sand += 0.12 + gap * 0.3 + 0.3 * smoothstep(0.42, 0.7, big);
	} else if (kind > 0.75 && COLOR.g < 0.5) {  // caneluras rasas, alisadas onde ha inscricao
		float a = UV.x * 6.2831853 / 0.166;
		float h = TALL[int(id + 0.5)];
		float y = (UV.y - Y0[int(id + 0.5)]) / h;
		float flat_part = CELL[int(id + 0.5)] > 6.5 ? 0.0 : smoothstep(0.62, 0.48, abs(UV.x) / (h * 0.5)) * smoothstep(-0.1, 0.0, y) * smoothstep(1.1, 1.0, y);
		float worn = smoothstep(0.2, 0.75, big + 0.2) * (1.0 - flat_part) * smoothstep(0.16, 0.2, UV.y);
		bump.x += sin(a) * 0.75 * worn;
		c *= 1.0 - (0.5 + 0.5 * cos(a)) * 0.3 * worn;
	}
	vec2 m = carve(kind < 0.25 ? lp.xz : UV, id);
	if (kind < 0.25 || kind > 0.75) {
		float s = 0.006;
		vec2 at = kind < 0.25 ? lp.xz : UV;
		bump += vec2(carve(at + vec2(s, 0.0), id).x - m.x, (carve(at + vec2(0.0, s), id).x - m.x) * (kind < 0.25 ? -1.0 : 1.0)) * 1.6;
		c *= 1.0 - m.x * 0.62;
		c = mix(c, vec3(0.36, 0.26, 0.095), m.y * 0.75);
	}
	c *= 1.0 - deep * 0.72;
	// limo nos recessos, ao longo dos veios e perto do chao
	float g = texture(tex_color, vec3(wpos.xz * 0.8 + wpos.y * vec2(0.5, 0.3), 0.0)).a;
	float moss = smoothstep(0.52, 0.85, big * 0.62 + g * 0.42 + vein * 0.12 + m.x * 0.1 + wn.y * (kind < 0.25 ? 0.0 : 0.16));
	c = mix(c, vec3(0.085, 0.115, 0.048) * (0.6 + g), moss * 0.75);
	sand = smoothstep(0.35, 0.75, sand + (lum - 0.5) * 0.5 + (big - 0.5) * 0.35) * step(0.02, sand);
	c = mix(c, vec3(0.37, 0.32, 0.215) * (0.7 + g * 0.6), sand);
	ALBEDO = c * (1.0 + (wpos.y < 0.0 ? caustic(wpos.xz + wpos.y * 0.4) * 1.0 * clamp(wn.y + 0.4, 0.0, 1.0) : 0.0));
	vec3 tv = normalize((VIEW_MATRIX * vec4(vt, 0.0)).xyz);
	vec3 bv = normalize((VIEW_MATRIX * vec4(vb, 0.0)).xyz);
	bump *= (1.0 - sand);
	NORMAL = normalize(NORMAL - tv * bump.x - bv * bump.y);
	ROUGHNESS = mix(0.72, 1.0, max(max(moss, sand), m.x * 0.6));
	SPECULAR = 0.3 + m.y * 0.4;
}
"""

var d: RiverDecor
var v: Abrigo
var at: Transform3D
var goddess: Transform3D
var pts := PackedVector3Array()
var nrm := PackedVector3Array()
var uvs := PackedVector2Array()
var col := PackedColorArray()


## A ruina: piso, seis colunas, arco e a coluna tombada. Faz parte do mapa.
static func ruin(map: Abrigo, frame: Transform3D) -> void:
	var t := TempleDecor.new()
	t.v = map
	t.at = frame
	t._floor()
	for i in 6:
		var e: Array = COLUMNS[i]
		t._column(Transform3D(Basis(Vector3.UP, atan2(e[3].x, e[3].y)), Vector3(e[0], FLOOR, e[1])), e[2], i + 1)
		map._solid_round(frame * Vector3(e[0], FLOOR, e[1]), 0.54, e[2])
	t._arch()
	# coluna tombada, na areia ao lado do piso: o vao do arco fica livre
	var a := frame * Vector3(7.5, 0, 3.0)
	var b := frame * Vector3(8.3, 0, -1.1)
	a.y = map.ground(a.x, a.z) + 0.3
	b.y = map.ground(b.x, b.z) + 0.3
	var up := (b - a).normalized()
	var side := up.cross(Vector3.UP).normalized()
	var lie := Transform3D(Basis(side, up, side.cross(up)), a)
	t._column(frame.affine_inverse() * lie, a.distance_to(b), 4)
	var cs := CollisionShape3D.new()
	cs.shape = CylinderShape3D.new()
	(cs.shape as CylinderShape3D).radius = 0.52
	(cs.shape as CylinderShape3D).height = a.distance_to(b)
	cs.transform = Transform3D(lie.basis, (a + b) / 2)
	map.solids.add_child(cs)
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = t.pts
	arr[Mesh.ARRAY_NORMAL] = t.nrm
	arr[Mesh.ARRAY_TEX_UV] = t.uvs
	arr[Mesh.ARRAY_COLOR] = t.col
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	var mi := MeshInstance3D.new()
	mi.name = "Templo"
	mi.mesh = m
	var mat := RiverProps.material("marmore", MARBLE, "")
	mat.set_shader_parameter("marks", load(RiverProps.DIR + "r3_inscricoes.png"))
	mi.material_override = mat
	mi.transform = frame
	map.add_child(mi)


func _v(p: Vector3, n: Vector3, u: Vector2, c: Color) -> void:
	pts.append(p)
	nrm.append(n)
	uvs.append(u)
	col.append(c)


## Quatro cantos em ordem, vistos do lado de n.
func _face(q: Array, n: Vector3, u: Array, c: Array) -> void:
	var flip := (q[2] - q[0] as Vector3).cross(q[1] - q[0]).dot(n) < 0.0
	for i: int in ([0, 2, 1, 0, 3, 2] if flip else [0, 1, 2, 0, 2, 3]):
		_v(q[i], n, u[i], c[i])


func _block(lo: Vector3, hi: Vector3, tone: float) -> void:
	var c := Color(tone, 0, 0.5)
	for k in 3:
		for s: float in [-1.0, 1.0]:
			var n := Vector3.ZERO
			n[k] = s
			var a := (k + 1) % 3
			var b := (k + 2) % 3
			var q: Array = []
			var u: Array = []
			for e: Vector2 in [Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 1)]:
				var p := Vector3.ZERO
				p[k] = hi[k] if s > 0.0 else lo[k]
				p[a] = lerpf(lo[a], hi[a], e.x)
				p[b] = lerpf(lo[b], hi[b], e.y)
				q.append(p)
				u.append(Vector2(p.x + p.z, p.y) if k != 1 else Vector2(p.x, p.z))
			_face(q, n, u, [c, c, c, c])


## Piso de placas; a areia se junta nas beiras e no lado abrigado das bases.
func _floor() -> void:
	v._solid(at, Vector3(12.0, 1.2, 9.0), Vector3(0, -0.2, 0))
	var sand := func(p: Vector3) -> float:
		var k := smoothstep(1.1, 0.0, minf(6.0 - absf(p.x), 4.5 - absf(p.z))) * 0.55
		for e: Array in COLUMNS + [[-2.0, 0.0], [2.0, 0.0], [0.0, -4.2]]:
			var q := Vector2(p.x - float(e[0]) - 0.35, p.z - float(e[1]) + 0.15)  # a corrente vem de um lado
			k = maxf(k, smoothstep(1.25, 0.55, q.length()) * 0.75)
		return k
	for i in 24:
		for j in 18:
			var q: Array = []
			var u: Array = []
			var c: Array = []
			for e: Vector2 in [Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 1)]:
				var p := Vector3(-6.0 + (i + e.x) * 0.5, FLOOR, -4.5 + (j + e.y) * 0.5)
				q.append(p)
				u.append(Vector2(p.x, p.z))
				c.append(Color(0, sand.call(p), 0))
			_face(q, Vector3.UP, u, c)
	for x in 4:  # degrau em volta
		for s: float in [-1.0, 1.0]:
			_block(Vector3(-6 + x * 3, -0.8, s * 4.45 - 0.05), Vector3(-3 + x * 3, FLOOR - 0.004, s * 4.45 + 0.05), 0.2 + 0.1 * x)
			if x < 3:
				_block(Vector3(s * 5.95 - 0.05, -0.8, -4.5 + x * 3), Vector3(s * 5.95 + 0.05, FLOOR - 0.004, -1.5 + x * 3), 0.3 + 0.1 * x)


## Fuste com base arredondada e o topo quebrado. A frente (z+) leva a inscricao.
func _column(t: Transform3D, h: float, id: int) -> void:
	var r := RandomNumberGenerator.new()
	r.seed = 40 + id
	var prof := [[0.64, 0.0], [0.66, 0.05], [0.63, 0.12], [0.555, 0.17], [0.545, 0.3], [0.525, h * 0.55 + 0.15], [0.505, h]]
	var top := PackedFloat32Array()
	var ph := r.randf() * TAU
	for i in SIDES:
		var a := TAU * i / SIDES
		top.append(h - 0.09 + 0.07 * sin(a + ph) + 0.035 * sin(a * 3.0 + ph * 2.0) + r.randf_range(-0.012, 0.012))
	var c := Color(id / 10.0, 0, 1)
	for i in SIDES:
		var a0 := TAU * i / SIDES - PI
		var a1 := TAU * (i + 1) / SIDES - PI
		for k in prof.size() - 1:
			var q: Array = []
			var u: Array = []
			var ns: Array = []
			for e: Vector2 in [Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 1)]:
				var p: Array = prof[k + int(e.y)]
				var a := a1 if e.x > 0.5 else a0
				var y := float(p[1])
				if k + int(e.y) == prof.size() - 1:
					y = top[(i + int(e.x)) % SIDES]
				var dr := float(prof[mini(k + 1, prof.size() - 1)][0]) - float(prof[k][0])
				var dy := float(prof[mini(k + 1, prof.size() - 1)][1]) - float(prof[k][1])
				q.append(t * Vector3(sin(a) * float(p[0]), y, cos(a) * float(p[0])))
				ns.append((t.basis * Vector3(sin(a), -dr / dy, cos(a))).normalized())
				u.append(Vector2(a * 0.53, y))
			var flip := (q[2] - q[0] as Vector3).cross(q[1] - q[0]).dot(ns[0]) < 0.0
			for x: int in ([0, 2, 1, 0, 3, 2] if flip else [0, 1, 2, 0, 2, 3]):
				_v(q[x], ns[x], u[x], c)
		# quebra do topo
		var b0 := t * Vector3(sin(a0) * 0.505, top[i], cos(a0) * 0.505)
		var b1 := t * Vector3(sin(a1) * 0.505, top[(i + 1) % SIDES], cos(a1) * 0.505)
		var m := t * Vector3(0.05, h - 0.13, -0.08)
		var n := (b1 - m).cross(b0 - m).normalized()
		if n.dot(t.basis.y) < 0.0:
			n = -n
		var fan := [m, b0, b1] if (b1 - m).cross(b0 - m).dot(n) > 0.0 else [m, b1, b0]
		for p: Vector3 in fan:
			_v(p, n, Vector2(p.x, p.z), Color(0.7, 0, 0.5))


## Arco: dois apoios e a curva de pedras. Vao de 3 m, nunca mais baixo que antes.
func _arch() -> void:
	var r := RandomNumberGenerator.new()
	r.seed = 12
	for s: float in [-1.0, 1.0]:
		var y := 0.35
		for h: float in [0.8, 0.68, 0.74, 0.63]:
			var out := r.randf_range(0.0, 0.05)
			_block(Vector3(s * 2.0 - 0.5 + (0.0 if s > 0.0 else -out), y, -0.5 - r.randf() * 0.03), Vector3(s * 2.0 + 0.5 + (out if s > 0.0 else 0.0), y + h - 0.012, 0.5 + r.randf() * 0.03), r.randf())
			y += h
		v._solid(at, Vector3(1.0, 2.9, 1.0), Vector3(s * 2.0, 1.8, 0))
		v._solid(at, Vector3(1.05, 0.55, 1.0), Vector3(s * 2.0, 3.45, 0))
	v._solid(at, Vector3(3.0, 0.4, 1.0), Vector3(0, 3.72, 0))
	var under := func(x: float) -> float: return 3.2 if absf(x) > 1.5 else 3.2 + 0.3 * (1.0 - x * x / 2.25)
	var over := func(x: float) -> float: return 3.95 - 0.045 * x * x
	var cuts := [-2.5, -1.95, -1.5, -1.06, -0.63, -0.21, 0.21, 0.63, 1.06, 1.5, 1.95, 2.5]
	for i in cuts.size() - 1:
		var a: float = cuts[i] + 0.006
		var b: float = cuts[i + 1] - 0.006
		var f := 0.5 + r.randf_range(0.0, 0.035) + (0.05 if i == 5 else 0.0)
		var tone := r.randf()
		var c := Color(tone, 0, 0.5)
		var fan := 0.05  # as juntas abrem para cima
		var q := [Vector2(a, under.call(a)), Vector2(b, under.call(b)), Vector2(b * (1.0 + fan), over.call(b)), Vector2(a * (1.0 + fan), over.call(a))]
		for s: float in [-1.0, 1.0]:
			var w: Array = q.map(func(p: Vector2) -> Vector3: return Vector3(p.x, p.y, s * f))
			_face(w, Vector3(0, 0, s), q, [c, c, c, c])
		for k in 4:
			var p: Vector2 = q[k]
			var o: Vector2 = q[(k + 1) % 4]
			var n := Vector3(o.y - p.y, p.x - o.x, 0).normalized()
			_face([Vector3(p.x, p.y, -f), Vector3(o.x, o.y, -f), Vector3(o.x, o.y, f), Vector3(p.x, p.y, f)], n, [Vector2(p.x, -f), Vector2(o.x, -f), Vector2(o.x, f), Vector2(p.x, f)], [c, c, c, c])


# ------------------------------------------------------------------ o que a agua trouxe

func dress(decor: RiverDecor) -> void:
	d = decor
	v = d.v
	at = v.built["templo"]
	goddess = at * Transform3D(Basis(Vector3.UP, deg_to_rad(TURN)).scaled(Vector3.ONE * SIZE), BASE)
	_goddess()
	_roots()
	_rubble()
	_plants()
	for e: Array in COLUMNS + [[-2.0, 0.0, 3.4], [2.0, 0.0, 3.4], [0.0, -3.2, 2.2]]:  # os peixes contornam
		d.rocks.append([at * Vector3(e[0], 0, e[1]), 0.75 if e.size() > 3 else 1.2, float(e[2]) + 0.4])


func _goddess() -> void:
	var m := RiverProps.mesh("r3_deusa_concha")
	d._multi(m, [goddess], RiverProps.relic("r3_deusa_concha", {"tint": Vector3(1.2, 1.12, 0.94), "keep": 0.85, "moss": 0.12, "dirt": 0.6, "rough": 0.8}), 60.0)
	# colisao fiel: a boca do jarro continua aberta
	var shape := ConcavePolygonShape3D.new()
	shape.backface_collision = true
	shape.set_faces(goddess * m.get_faces())
	var cs := CollisionShape3D.new()
	cs.shape = shape
	v.solids.add_child(cs)
	d.pearl_at = goddess * Transform3D(Basis.from_scale(Vector3.ONE * 0.8), PEARL)


func _roots() -> void:
	var bark := {"tint": Vector3(0.95, 0.8, 0.68), "keep": 0.8, "moss": 0.1, "dirt": 0.4}
	var ring: Array = [
		at * Transform3D(Basis(Vector3.UP, 2.5), Vector3(-4.6, FLOOR - 0.03, 3.4)),
		at * Transform3D(Basis(Vector3.UP, -0.9) * Basis.from_scale(Vector3(0.985, 1.22, 0.985)), Vector3(4.6, FLOOR + 0.5, 3.4)),
	]
	d._multi(RiverProps.mesh("r3_raiz_coluna"), ring, RiverProps.relic("r3_raiz_coluna", bark), 40.0)
	var hang := Basis(Vector3.RIGHT, deg_to_rad(-12.0))
	d._multi(RiverProps.mesh("r3_raizes_arco"), [
		at * Transform3D(hang.scaled(Vector3.ONE * 1.1), Vector3(-2.12, 3.24, 0.5)),
		at * Transform3D((Basis(Vector3.BACK, 0.12) * hang).scaled(Vector3.ONE * 0.68), Vector3(2.12, 2.58, 0.51)),
	], RiverProps.relic("r3_raizes_arco", bark), 40.0)


## Quatro pedacos de fuste, fora do eixo.
func _rubble() -> void:
	var m := RiverProps.mesh("r3_fragmento_marmore")
	var list: Array = []
	for e: Array in [[-5.5, 0.28, 0.85, 0.35, 0.04, 0.0], [-5.42, -0.42, 0.46, 2.2, 0.02, 0.25], [5.5, 3.75, 0.72, -0.8, 0.03, -0.15], [6.55, -3.7, 0.55, 1.2, 0.1, 0.3]]:
		var p := at * Vector3(e[0], FLOOR, e[1])
		if absf(e[0]) > 6.0:
			p.y = v.ground(p.x, p.z)
		list.append(Transform3D(at.basis * Basis(Vector3.UP, e[3]) * Basis(Vector3.BACK, e[5]) * Basis.from_scale(Vector3.ONE * float(e[2])), p - Vector3.UP * float(e[4])))
		d._hull(m, list[-1])
	d._multi(m, list, RiverProps.relic("r3_fragmento_marmore", {"tint": Vector3(0.74, 0.76, 0.72), "keep": 0.65, "moss": 0.12, "dirt": 0.45}), 40.0)


func _plants() -> void:
	var list: Array = []
	for e: Array in [[-1.075, -0.23, 0.43, 159.0], [0.94, 0.37, 0.34, 8.0], [1.19, 0.15, 0.49, -9.0], [1.07, -0.38, 0.38, 44.0]]:
		list.append(at * Transform3D(Basis(Vector3.UP, deg_to_rad(e[3])) * Basis.from_scale(Vector3(1.7, 1.0, 1.7) * float(e[2]) * 0.8), BASE + Vector3(e[0], -0.02, e[1])))
	for e: Array in [[5.3, 0.25, 0.4, 1.0], [-5.35, -3.75, 0.34, 2.0]]:
		list.append(at * Transform3D(Basis(Vector3.UP, e[3]) * Basis.from_scale(Vector3(1.6, 1.0, 1.6) * float(e[2])), Vector3(e[0], FLOOR - 0.02, e[1])))
	d._multi(RiverProps.ribbon_grass(9, 3, 1), list, RiverProps.low_weed(), 30.0, false)
	var weed: Array = []
	for e: Array in [[1.72, 3.2, 0.24, 0.3], [2.32, 3.2, 0.17, -0.4], [-1.72, 3.2, 0.28, 0.1]]:
		weed.append(at * Transform3D(Basis(Vector3.UP, e[3]).scaled(Vector3.ONE * float(e[2]) / 0.45), Vector3(e[0], e[1], 0.54)))
	d._multi(RiverProps.hanging_weed(), weed, RiverProps.weed(), 30.0, false)


## Volta larga do cardume: passa pelos lados do templo e some por muito tempo.
static func fish_route(frame: Transform3D) -> PackedVector2Array:
	var out := PackedVector2Array()
	for q: Vector2 in [Vector2(-7.4, 7.0), Vector2(-6.7, 2.0), Vector2(-6.6, -2.0), Vector2(-7.0, -6.5), Vector2(0, -8.0), Vector2(6.9, -6.0), Vector2(6.6, -2.4), Vector2(6.4, 1.6), Vector2(7.0, 6.0), Vector2(13, 9), Vector2(18, 4), Vector2(20, 10), Vector2(8, 13), Vector2(-3, 12)]:
		var p := frame * Vector3(q.x, 0, q.y)
		out.append(Vector2(p.x, p.z))
	return out
