class_name Torches
extends Node3D
## Tochas do mapa. As chamas de todas sao UM desenho so (shader); luz de
## verdade so nas mais perto do jogador, que vao trocando sem piscar.

const MAX_LIGHTS := 6  # o celular aceita ate 8 luzes por peca do cenario
const FAR := 46.0  # alem disso, so a chama e o halo
const RANGE := 12.0
const ENERGY := 3.0
const COLOR := Color(1.0, 0.72, 0.44)
const POST_H := 1.75

const FLAME := """
shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
uniform float power = 1.0;
varying float halo;
varying float seed;
varying float dim;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p) {
	vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void vertex() {
	halo = UV2.x;
	vec3 c = MODEL_MATRIX[3].xyz;
	seed = fract(c.x * 0.37 + c.z * 0.71) * 20.0;
	// de frente para a camera, sempre em pe
	vec3 to = CAMERA_POSITION_WORLD - c;
	dim = exp(-length(to) * 0.009) * power;
	vec3 side = normalize(vec3(to.z, 0.0, -to.x));
	float size = length(MODEL_MATRIX[0].xyz);
	vec3 w = c + (side * VERTEX.x + vec3(0.0, VERTEX.y, 0.0)) * size + normalize(to) * 0.12 * size;
	POSITION = PROJECTION_MATRIX * VIEW_MATRIX * vec4(w, 1.0);
}
void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	if (halo > 0.5) {
		float g = max(0.0, 1.0 - length(p));
		float fl = 0.85 + 0.15 * noise(vec2(TIME * 7.0, seed));
		ALBEDO = vec3(1.0, 0.42, 0.12) * g * g * 0.34 * fl * dim;
	} else {
		float y = 1.0 - UV.y;
		float t = TIME * 1.9 + seed;
		float n = noise(vec2(p.x * 2.2 + seed, y * 2.6 - t * 1.6)) * 0.65 + noise(vec2(p.x * 5.0, y * 6.0 - t * 3.1)) * 0.35;
		float x = p.x + (n - 0.5) * 1.1 * y;
		float width = mix(0.62, 0.03, pow(y, 0.8)) * smoothstep(0.0, 0.12, y);
		float body = smoothstep(width, width * 0.25, abs(x)) * smoothstep(1.0, 0.55, y + (n - 0.5) * 0.7);
		vec3 col = mix(vec3(1.0, 0.24, 0.03), vec3(1.0, 0.78, 0.35), body * (1.0 - y * 0.8));
		ALBEDO = col * body * 1.5 * dim;
	}
}
"""

var most := MAX_LIGHTS  # com a luz pintada, bastam as mais proximas
var strong := 1.0
var power := 1.0:  # 0 = apagadas (de dia)
	set(x):
		power = x
		if flames:
			flames.set_shader_parameter("power", x)
var flames: ShaderMaterial
var spots: PackedVector3Array = []  # centro de cada chama
var sizes: PackedFloat32Array = []  # 1 = tocha, 0.7 = lareira, 0.42 = vela
var follow: Node3D
var slots: Array = []  # [luz, tocha, forca 0..1]
var tick := 0.0
var clock := 0.0


## Tocha de pe: poste de madeira com cesto de ferro (peca desenhada em k).
static func post(k: MeshKit, p: Vector3) -> Vector3:
	var iron := Color(0.12, 0.11, 0.11)
	k.cone(0.07, 0.05, POST_H + 0.4, p - Vector3.UP * 0.4, Color(0.2, 0.13, 0.08), 6)
	k.cone(0.08, 0.17, 0.26, p + Vector3.UP * POST_H, iron, 8)
	k.cone(0.14, 0.1, 0.08, p + Vector3.UP * (POST_H + 0.2), Color(1.0, 0.36, 0.08, 0.9), 8)  # brasa
	return p + Vector3.UP * (POST_H + 0.24)


## Tocha de parede: "out" aponta para longe da parede.
static func wall(k: MeshKit, p: Vector3, out: Vector3) -> Vector3:
	var iron := Color(0.12, 0.11, 0.11)
	var q := p + out * 0.34
	k.box(Vector3(0.1, 0.1, 0.4), p + out * 0.18, iron, atan2(out.x, out.z))
	k.cone(0.05, 0.13, 0.42, q - Vector3.UP * 0.1, iron, 7)
	k.cone(0.11, 0.08, 0.07, q + Vector3.UP * 0.28, Color(1.0, 0.36, 0.08, 0.9), 7)
	return q + Vector3.UP * 0.31


func _ready() -> void:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for h in [[2.6, 2.6, -1.0, 1.0], [0.62, 1.05, -0.08, 0.0]]:  # halo, chama
		var c := [Vector3(-h[0] / 2, h[2], 0), Vector3(h[0] / 2, h[2], 0), Vector3(h[0] / 2, h[2] + h[1], 0), Vector3(-h[0] / 2, h[2] + h[1], 0)]
		var u := [Vector2(0, 1), Vector2(1, 1), Vector2(1, 0), Vector2(0, 0)]
		for i in [0, 1, 2, 0, 2, 3]:
			st.set_uv(u[i])
			st.set_uv2(Vector2(h[3], 0))
			st.add_vertex(c[i])
	var sh := Shaders.of(FLAME)
	var mat := ShaderMaterial.new()
	mat.shader = sh
	mat.render_priority = 5  # depois das folhas, que senao tapam o brilho
	mat.set_shader_parameter("power", power)
	flames = mat
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = st.commit()
	mm.instance_count = spots.size()
	for i in spots.size():
		mm.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3.ONE * sizes[i]), spots[i]))
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	for i in MAX_LIGHTS:
		var l := OmniLight3D.new()
		l.light_color = COLOR
		l.omni_range = RANGE
		l.omni_attenuation = 1.3
		l.light_specular = 0.4
		l.visible = false
		add_child(l)
		slots.append([l, -1, 0.0, 1.0])


## Tochas mais perto de um ponto, em ordem.
func nearest(p: Vector3, n: int, reach := FAR, min_size := 0.0) -> Array:
	var list: Array = []
	for i in spots.size():
		var d := spots[i].distance_squared_to(p)
		# vela e lareira so contam para quem esta perto da casa
		if sizes[i] >= min_size and d < pow(reach if sizes[i] > 0.9 else minf(reach, 11.0), 2.0):
			list.append([d, i])
	list.sort()
	return list.slice(0, n).map(func(a): return a[1])


func _process(delta: float) -> void:
	if follow == null:
		return
	clock += delta
	tick -= delta
	if tick <= 0.0:
		tick = 0.2
		var want := nearest(follow.global_position, most)
		for s in slots:
			if s[1] in want:
				want.erase(s[1])
			elif s[1] >= 0 and s[2] <= 0.0:
				s[1] = -1
			elif s[1] >= 0:
				s[1] = -2 - s[1]  # apagando
		for s in slots:
			if s[1] == -1 and not want.is_empty():
				s[1] = want.pop_front()
				(s[0] as OmniLight3D).position = spots[s[1]] + Vector3.UP * 0.35 * sizes[s[1]]
				s[0].omni_range = RANGE * lerpf(0.25, 1.0, sizes[s[1]])
				s[3] = lerpf(0.25, 1.0, sizes[s[1]])
	for s in slots:
		var l: OmniLight3D = s[0]
		s[2] = move_toward(s[2], 1.0 if s[1] >= 0 else 0.0, delta * 2.0)
		if s[1] < -1 and s[2] <= 0.0:
			s[1] = -1
		l.visible = s[2] > 0.0
		if l.visible:
			var k: float = l.position.x * 3.1 + l.position.z
			l.light_energy = ENERGY * strong * power * s[3] * s[2] * (0.88 + 0.08 * sin(clock * 11.0 + k) + 0.06 * sin(clock * 23.0 + k * 2.0))
