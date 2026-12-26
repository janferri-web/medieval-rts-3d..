class_name Portal
extends Node3D
## Portal da serpente: uma cobra de marfim e ouro morde a propria cauda e fecha
## um anel; outra, mais fina, de bronze, se enrola nela. Dentro, um redemoinho
## de luz. Entra-se andando, por qualquer um dos lados.
##
## Custo: ~3 mil triangulos, tres desenhos e uma luz pequena. A animacao toda e
## de shader. O no fica no chao; o vao olha para o seu +z.

signal entered

const R := 1.62  # raio da linha do corpo
const THICK := 0.27
const MID := 1.5  # altura do centro: a borda de baixo fica enterrada
const FAR := 90.0

const POOL := """
shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, depth_draw_never;
uniform sampler2DArray tex_color : source_color, repeat_enable, filter_linear_mipmap;
uniform float surge = 0.0;
vec2 turn(vec2 p, float a) {
	float c = cos(a);
	float s = sin(a);
	return vec2(c * p.x - s * p.y, s * p.x + c * p.y);
}
void vertex() {
	// a pele da luz respira para dentro e para fora
	float r = length(VERTEX.xy);
	VERTEX.z += 0.05 * sin(TIME * 1.7 - r * 5.0) * (1.0 - smoothstep(1.0, 1.5, r));
}
void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float r = length(p);
	// o fundo desliza com o olhar: parece um tunel, nao um disco
	vec3 v = normalize(VIEW);
	vec2 deep = p - v.xy / max(abs(dot(v, normalize(NORMAL))), 0.35) * 0.22 * (1.0 - r);
	float d = length(deep);
	float pull = TIME * 0.35;
	float a = texture(tex_color, vec3(turn(deep, 3.4 * (1.0 - d) + pull) * 0.42, 3.0)).a;
	float b = texture(tex_color, vec3(turn(deep, 5.2 * (1.0 - d) + pull * 1.9) * 0.75 + a * 0.12, 0.0)).a;
	float arms = 0.5 + 0.5 * sin(atan(deep.y, deep.x) * 3.0 + 7.0 * d - TIME * 1.6 + a * 3.0);
	float k = smoothstep(0.32, 0.9, a * 0.55 + b * 0.4 + arms * 0.24);
	float core = exp(-d * d * 9.0);
	float rim = smoothstep(0.62, 1.0, r);
	vec3 col = mix(vec3(0.0, 0.028, 0.026), vec3(0.01, 0.3, 0.17), k);
	col += vec3(0.25, 0.75, 0.42) * pow(k, 4.0) * 0.6;
	col += vec3(0.62, 0.95, 0.55) * core * (0.55 + 0.25 * b);
	col += vec3(0.95, 0.5, 0.1) * rim * rim * (0.35 + 0.7 * k);
	col += vec3(0.6, 1.0, 0.7) * surge;
	ALBEDO = col;
	ALPHA = (1.0 - smoothstep(0.97, 1.0, r)) * mix(0.96, 0.88, k);
}
"""

## Halo na terra e centelhas que espiralam para dentro do anel.
const SPARK := """
shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, depth_draw_never, blend_add;
varying float glow;
varying float spark;
void vertex() {
	spark = COLOR.r;
	glow = COLOR.a;
	if (spark > 0.5) {  // COLOR.g = fase, COLOR.b = angulo, NORMAL = centro do grao
		float f = fract(TIME * (0.13 + COLOR.g * 0.07) + COLOR.g);
		float a = COLOR.b * 6.283 + f * 5.0;
		float far = mix(2.35, 0.25, f * f);
		vec3 at = vec3(cos(a) * far, 1.5 + sin(a) * far, sin(COLOR.g * 40.0) * 0.55 * (1.0 - f));
		vec3 c = (MODELVIEW_MATRIX * vec4(at, 1.0)).xyz;
		float s = 0.05 * (0.6 + COLOR.g) * sin(f * 3.1416);
		VERTEX = (inverse(MODELVIEW_MATRIX) * vec4(c + vec3((UV - 0.5) * 2.0 * s, 0.0), 1.0)).xyz;
		glow = sin(f * 3.1416);
	} else {
		glow *= 0.8 + 0.2 * sin(TIME * 1.7);
	}
}
void fragment() {
	float m = spark > 0.5 ? smoothstep(1.0, 0.1, length(UV * 2.0 - 1.0)) : 1.0;
	ALBEDO = mix(vec3(0.05, 0.42, 0.2), vec3(1.0, 0.72, 0.25), spark) * glow * m;
}
"""

static var _mesh := {}  # corpo, luz, centelhas: os mesmos nos dois lados
var lit: OmniLight3D
var surge := 0.0


static func put(parent: Node3D, at: Transform3D) -> Portal:
	var p := Portal.new()
	p.name = "Portal"
	p.transform = at
	parent.add_child(p)
	return p


func _ready() -> void:
	if _mesh.is_empty():
		_mesh = {"corpo": _body(), "luz": _pool(), "faiscas": _sparks()}
	for id: String in _mesh:
		var mi := MeshInstance3D.new()
		mi.name = id
		mi.mesh = _mesh[id]
		mi.visibility_range_end = FAR if id != "faiscas" else 30.0
		if id != "corpo":
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			mi.custom_aabb = AABB(Vector3(-2.6, -0.2, -1.6), Vector3(5.2, 4.4, 3.2))
		add_child(mi)
	lit = OmniLight3D.new()
	lit.position = Vector3(0, MID - 0.3, 1.7)
	lit.light_color = Color(0.45, 1.0, 0.62)
	lit.light_energy = 0.7
	lit.omni_range = 5.5
	lit.distance_fade_enabled = true
	lit.distance_fade_begin = 26.0
	lit.distance_fade_length = 8.0
	add_child(lit)
	# o anel e solido nos lados; o meio fica livre
	for s: float in [-1.0, 1.0]:
		var body := StaticBody3D.new()
		var cs := CollisionShape3D.new()
		var b := BoxShape3D.new()
		b.size = Vector3(0.5, 3.2, 0.6)
		cs.shape = b
		body.add_child(cs)
		body.position = Vector3(s * (R + 0.02), 1.6, 0)
		add_child(body)


## O ponto esta dentro do vao?
func holds(p: Vector3) -> bool:
	var q := to_local(p)
	return absf(q.x) < R - THICK and absf(q.z) < 0.5 and q.y > -0.6 and q.y < 2.2


## Clarao de quem atravessa.
func flash() -> void:
	var m := (_mesh["luz"] as ArrayMesh).surface_get_material(0) as ShaderMaterial
	var tw := create_tween()
	tw.tween_method(func(v: float): m.set_shader_parameter("surge", v), 0.0, 0.9, 0.35)
	tw.parallel().tween_property(lit, "light_energy", 3.5, 0.35)


func _exit_tree() -> void:
	if _mesh.has("luz"):
		((_mesh["luz"] as ArrayMesh).surface_get_material(0) as ShaderMaterial).set_shader_parameter("surge", 0.0)


# ------------------------------------------------------------------ escultura

static func _ring(a: float, r: float) -> Vector3:
	return Vector3(sin(a) * r, MID + cos(a) * r, 0)


## Tubo em volta do anel, com o quadro preso ao raio: a escama nao torce.
static func _coil(k: ValeShapes, line: Array, radii: Array, sides: int, flat := 1.0) -> void:
	var o := k.v.size()
	var along := 0.0
	for i in line.size():
		var p: Vector3 = line[i]
		var dir: Vector3 = ((line[mini(i + 1, line.size() - 1)] as Vector3) - (line[maxi(i - 1, 0)] as Vector3)).normalized()
		var out := p - Vector3(0, MID, 0)
		out = (out - dir * out.dot(dir)).normalized()
		var side := dir.cross(out).normalized()
		if i > 0:
			along += p.distance_to(line[i - 1])
		for s in sides + 1:
			var a := TAU * s / sides
			var d := out * cos(a) * flat + side * sin(a)
			k.vert(p + d * float(radii[i]), d.normalized(), Color.WHITE, Vector2(along, float(s) / sides))
	for i in line.size() - 1:
		for s in sides:
			var a := o + i * (sides + 1) + s
			var way := k.n[a] + k.n[a + 1]
			k._face(a, a + 1, a + sides + 2, way)
			k._face(a, a + sides + 2, a + sides + 1, way)


static func _scaly(dense: float, metal: Color) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = ValeMats.scales().shader
	m.set_shader_parameter("dense", dense)
	m.set_shader_parameter("breath", 0.006)
	m.set_shader_parameter("tint", metal)
	return m


static func _body() -> ArrayMesh:
	# a grande: da nuca, no alto, da a volta e afina ate a ponta, dentro da boca
	var big := ValeShapes.new()
	var line: Array = []
	var wide: Array = []
	const N := 60
	for i in N + 1:
		var f := i / float(N)
		var a := lerpf(0.42, TAU + 0.1, f)
		line.append(_ring(a, R + 0.03 * sin(f * 22.0)))
		wide.append(lerpf(0.21, THICK, smoothstep(0.0, 0.12, f)) * lerpf(1.0, 0.26, smoothstep(0.6, 1.0, f)))
	_coil(big, line, wide, 12)
	# cabeca: cranio em cunha e as duas mandibulas fechadas sobre a cauda
	var skull: Array = []
	var broad: Array = []
	for q: Array in [[0.62, 0.0, 0.2], [0.5, 0.05, 0.3], [0.39, 0.12, 0.42], [0.28, 0.17, 0.45], [0.15, 0.18, 0.36], [0.02, 0.15, 0.27], [-0.09, 0.1, 0.19], [-0.15, 0.06, 0.1], [-0.17, 0.05, 0.02]]:
		skull.append(_ring(q[0], R + q[1]))
		broad.append(q[2])
	_coil(big, skull, broad, 12, 0.62)
	var jaw: Array = []
	var thin: Array = []
	for q: Array in [[0.52, -0.05, 0.2], [0.38, -0.15, 0.3], [0.24, -0.23, 0.28], [0.1, -0.27, 0.2], [-0.02, -0.26, 0.13], [-0.09, -0.24, 0.03]]:
		jaw.append(_ring(q[0], R + q[1]))
		thin.append(q[2])
	_coil(big, jaw, thin, 10, 0.45)
	var mesh := big.mesh(_scaly(3.4, Color(0.62, 0.57, 0.47)))
	# a fina: bronze, em helice por cima da grande
	var small := ValeShapes.new()
	line = []
	wide = []
	const M := 116
	for i in M + 1:
		var f := i / float(M)
		var a := lerpf(0.62, TAU - 0.35, f)
		var t := f * TAU * 6.5
		var gap := (THICK * lerpf(1.0, 0.3, smoothstep(0.6, 1.0, f * 0.92)) + 0.05)
		line.append(_ring(a, R + cos(t) * gap) + Vector3(0, 0, sin(t) * gap))
		wide.append(0.075 * minf(minf(f * 14.0 + 0.1, (1.0 - f) * 7.0 + 0.05), 1.0))
	_coil(small, line, wide, 6)
	small.add_to(mesh, _scaly(12.0, Color(0.34, 0.2, 0.09)))
	# olhos, e um chifre curto sobre cada um
	var eyes := ValeShapes.new()
	for s: float in [-1.0, 1.0]:
		var c := _ring(0.2, R + 0.27) + Vector3(0, 0, s * 0.33)
		eyes.tube([c + Vector3(0.05, 0, 0), c + Vector3(0.03, 0.0, s * 0.02), c + Vector3(-0.03, 0.0, s * 0.02), c + Vector3(-0.05, 0, 0)], [0.014, 0.062, 0.062, 0.014], 7, Color.WHITE)
	var horns := ValeShapes.new()
	for s: float in [-1.0, 1.0]:
		var c := _ring(0.27, R + 0.36) + Vector3(0, 0, s * 0.24)
		horns.tube([c, c + Vector3(0.16, 0.1, s * 0.05), c + Vector3(0.36, 0.12, s * 0.06)], [0.075, 0.05, 0.008], 6, Color.WHITE)
	for s: float in [-1.0, 1.0]:  # presas
		var c := _ring(-0.04, R + 0.02) + Vector3(0, 0, s * 0.13)
		horns.tube([c, c + Vector3(0.0, -0.13, 0), c + Vector3(0.05, -0.24, 0)], [0.035, 0.025, 0.004], 5, Color.WHITE)
	var bone := StandardMaterial3D.new()
	bone.albedo_color = Color(0.75, 0.55, 0.22)
	bone.metallic = 0.5
	bone.roughness = 0.35
	horns.add_to(mesh, bone)
	var em := StandardMaterial3D.new()
	em.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	em.albedo_color = Color(0.35, 1.0, 0.45)
	eyes.add_to(mesh, em)
	return mesh


static func _pool() -> ArrayMesh:
	var k := ValeShapes.new()
	const RINGS := 4
	const N := 32
	for j in RINGS + 1:
		for i in N + 1:
			var p := Vector2.from_angle(TAU * i / N) * (j / float(RINGS))
			k.vert(Vector3(p.x * (R - 0.08), MID + p.y * (R - 0.08), 0), Vector3.BACK, Color.WHITE, p * 0.5 + Vector2.ONE * 0.5)
	for j in RINGS:
		for i in N:
			var a := j * (N + 1) + i
			k._face(a, a + 1, a + N + 2, Vector3.BACK)
			k._face(a, a + N + 2, a + N + 1, Vector3.BACK)
	var m := ShaderMaterial.new()
	m.shader = Shaders.of(POOL)
	m.set_shader_parameter("tex_color", load(MapMaterials.DIR + "map_color.webp"))
	return k.mesh(m)


static func _sparks() -> ArrayMesh:
	var k := ValeShapes.new()
	const N := 20
	k.vert(Vector3(0, 0.07, 0), Vector3.UP, Color(0, 0, 0, 0.5), Vector2.ZERO)
	for i in N + 1:
		var a := TAU * i / N
		k.vert(Vector3(sin(a) * 2.3, 0.07, cos(a) * 1.7), Vector3.UP, Color(0, 0, 0, 0), Vector2.ZERO)
	for i in N:
		k._face(0, 1 + i, 2 + i, Vector3.UP)
	for i in 26:
		var o := k.v.size()
		var c := Color(1, fposmod(i * 0.618, 1.0), fposmod(i * 0.377, 1.0), 1)
		for q: Vector2 in [Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 1)]:
			k.vert(Vector3(0, MID, 0) + Vector3(q.x, q.y, 0) * 0.01, Vector3.BACK, c, q)
		k.ix.append_array([o, o + 1, o + 2, o, o + 2, o + 3])
	var m := ShaderMaterial.new()
	m.shader = Shaders.of(SPARK)
	return k.mesh(m)
