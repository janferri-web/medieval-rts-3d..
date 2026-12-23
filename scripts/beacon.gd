class_name Beacon
extends MeshInstance3D
## Sinal dos achados: estrela que pisca, coluna fina de luz e faiscas subindo.
## Um unico quadro virado para a camera, sem luz de verdade (barato no celular).

const COLORS := {"erva": Color(0.45, 1.0, 0.55), "arma": Color(0.5, 0.78, 1.0), "bau": Color(1.0, 0.76, 0.36), "pote": Color(1.0, 0.76, 0.36)}
const STAR_Y := {"erva": 0.42, "arma": 0.3, "bau": 0.62, "pote": 0.56}

const CODE := "shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
uniform vec3 color : source_color;
uniform float star_y = 0.4;
uniform vec2 size = vec2(1.2, 2.4);
uniform float beam = 1.0;
instance uniform float near = 0.0;
instance uniform float seed = 0.0;
varying float fade;
void vertex() {
	vec3 at = MODEL_MATRIX[3].xyz;
	vec3 to = CAMERA_POSITION_WORLD - at;
	float d = length(to);
	vec3 f = normalize(vec3(to.x, 0.0001, to.z));
	vec3 r = normalize(cross(vec3(0.0, 1.0, 0.0), f));
	float big = 1.0 + smoothstep(8.0, 40.0, d) * 1.1;  // de longe nao some
	vec3 w = at + r * VERTEX.x * size.x * big + vec3(0.0, 1.0, 0.0) * (VERTEX.y * size.y) + f * 0.25;
	VERTEX = (VIEW_MATRIX * vec4(w, 1.0)).xyz;
	POSITION = PROJECTION_MATRIX * vec4(VERTEX, 1.0);
	fade = (1.0 - smoothstep(42.0, 55.0, d)) * smoothstep(0.5, 1.4, d);
}
float hash(float n) { return fract(sin(n * 91.7) * 4375.5); }
void fragment() {
	vec2 p = vec2((UV.x - 0.5) * size.x, (1.0 - UV.y) * size.y);
	float t = TIME + seed * 10.0;
	float beat = 0.5 + 0.5 * sin(t * 2.6);
	float h = p.y / size.y;
	float col = exp(-p.x * p.x / 0.006) * 0.42 + exp(-p.x * p.x / 0.05) * 0.13;
	col *= smoothstep(0.0, 0.08, h) * pow(1.0 - h, 1.6) * beam * (0.8 + 0.2 * beat);
	vec2 q = p - vec2(0.0, star_y);
	float r = length(q);
	float glow = exp(-r * r / 0.02) * 0.35;
	float glint = pow(max(0.0, sin(t * 1.3)), 6.0);  // cintilada de tempos em tempos
	float len = 0.1 + 0.1 * beat + 0.12 * glint + 0.08 * near;
	float ray = exp(-abs(q.y) / 0.008 - abs(q.x) / len * 1.6) + exp(-abs(q.x) / 0.008 - abs(q.y) / len * 1.6);
	float star = ray * (0.7 + 0.9 * glint + 0.5 * near) + glow * (0.8 + 0.5 * beat + 0.8 * near);
	float mote = 0.0;
	for (int i = 0; i < 6; i++) {
		float k = float(i) + seed * 37.0;
		float life = fract(t * (0.16 + 0.1 * hash(k)) + hash(k + 3.0));
		vec2 m = vec2((hash(k + 7.0) - 0.5) * 0.5 + sin(t + k) * 0.05, 0.1 + life * size.y * 0.6);
		vec2 e = p - m;
		mote += exp(-dot(e, e) / 0.00016) * sin(life * 3.1416);
	}
	float edge = smoothstep(0.5, 0.36, abs(UV.x - 0.5));
	float a = (col + star + mote * 1.1) * edge * fade;
	ALBEDO = mix(color, vec3(1.0), clamp(star * 0.55, 0.0, 0.85)) * a;
}"

## Brilho que passa pelo proprio objeto.
const SHINE := "shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, shadows_disabled, fog_disabled, cull_disabled;
uniform vec3 color : source_color;
uniform float power = 1.0;
instance uniform float near = 0.0;
void fragment() {
	float rim = pow(1.0 - abs(dot(normalize(NORMAL), normalize(VIEW))), 1.6);
	float beat = 0.55 + 0.45 * sin(TIME * 2.6);
	ALBEDO = color * (rim * 0.75 + 0.14) * (0.55 + 0.45 * beat + 0.7 * near) * power;
}"

static var _mats := {}
static var _quad: QuadMesh

var shining: Array = []
var shine_mat: ShaderMaterial


static func _material(code: String, key: String, values: Dictionary) -> ShaderMaterial:
	if not _mats.has(code):
		var s := Shader.new()
		s.code = code
		_mats[code] = s
	if not _mats.has(key):
		var m := ShaderMaterial.new()
		m.shader = _mats[code]
		for v: String in values:
			m.set_shader_parameter(v, values[v])
		_mats[key] = m
	return _mats[key]


## inside: dentro de casa a coluna e baixa e fraca, para nao clarear o comodo.
static func attach(l: Node3D, look: String, inside: bool) -> Beacon:
	if _quad == null:
		_quad = QuadMesh.new()
		_quad.size = Vector2.ONE
		_quad.center_offset = Vector3(0, 0.5, 0)
	var b := Beacon.new()
	b.mesh = _quad
	b.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	b.custom_aabb = AABB(Vector3(-1.4, 0, -1.4), Vector3(2.8, 2.6, 2.8))
	b.visibility_range_end = 56.0
	b.material_override = _material(CODE, "sinal %s %s" % [look, inside], {"color": COLORS[look], "star_y": STAR_Y[look],
		"size": Vector2(1.2, 1.3 if inside else 2.4), "beam": 0.35 if inside else 1.0})
	var shine := _material(SHINE, "brilho " + look, {"color": COLORS[look], "power": 0.2 if look in ["bau", "pote"] else 1.0})
	for mi: MeshInstance3D in l.find_children("*", "MeshInstance3D", true, false):
		mi.material_overlay = shine
		b.shining.append(mi)
	b.shine_mat = shine
	l.add_child(b)
	b.set_instance_shader_parameter("seed", fposmod(l.position.x * 0.37 + l.position.z * 0.71, 1.0))
	return b


## O samurai ja alcanca: brilha mais.
func set_near(on: bool) -> void:
	var v := 1.0 if on else 0.0
	set_instance_shader_parameter("near", v)
	for mi: MeshInstance3D in shining:
		mi.set_instance_shader_parameter("near", v)


func light(on: bool) -> void:
	visible = on
	for mi: MeshInstance3D in shining:
		mi.material_overlay = shine_mat if on else null
