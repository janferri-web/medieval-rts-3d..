class_name WaterArts
extends RefCounted
## Tecnicas do Goro, o Barqueiro da Bruma: a bruma, o reflexo que sobe da poca,
## a enguia da mare e o sino d'agua. Tudo feito em codigo, com um shader por efeito.

const FOAM := Color(0.78, 0.9, 0.88)
const RIVER := Color(0.1, 0.27, 0.27)

## Agua de verdade: ondulacao por ruido (nada de linhas desenhadas), o que esta
## atras aparece torto, brilho do ceu na borda e espuma so onde ela se rasga.
## Cada forma completa este miolo com o seu vertex() (_body).
const SURFACE := """
shader_type spatial;
render_mode cull_back, shadows_disabled, depth_draw_opaque, specular_schlick_ggx;
uniform sampler2D noise : repeat_enable, filter_linear_mipmap;
uniform sampler2D behind : hint_screen_texture, repeat_disable, filter_linear;
uniform float amount = 1.0;
varying vec2 skin;
varying float torn;  // 0 = lisa, 1 = virando espuma
%s
void fragment() {
	// veios compridos no sentido em que a agua corre
	vec2 drift = vec2(texture(noise, skin * vec2(1.0, 0.5) + vec2(0.0, -TIME * 0.3)).g - 0.5, 0.0) * 0.35;
	vec2 at = skin + drift;
	float h1 = texture(noise, at * vec2(1.0, 0.42) + vec2(TIME * 0.03, -TIME * 0.4)).r;
	float h2 = texture(noise, at * vec2(2.0, 0.7) + vec2(-TIME * 0.05, -TIME * 0.75)).g;
	float h3 = texture(noise, at * vec2(4.0, 1.6) + vec2(TIME * 0.07, -TIME * 1.3)).r;
	float h = h1 * 0.66 + h2 * 0.27 + h3 * 0.07;
	// relevo a partir da altura, sem precisar de tangentes
	vec3 dx = dFdx(VERTEX);
	vec3 dy = dFdy(VERTEX);
	vec3 r1 = cross(dy, NORMAL);
	vec3 r2 = cross(NORMAL, dx);
	float det = dot(dx, r1);
	vec3 slope = sign(det) * (dFdx(h) * r1 + dFdy(h) * r2);
	NORMAL = normalize(max(abs(det), 1e-7) * NORMAL - 0.13 * slope);
	if (dot(NORMAL, VIEW) < 0.08) {
		NORMAL = normalize(NORMAL + VIEW * (0.08 - dot(NORMAL, VIEW)));
	}
	float fres = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 3.0);
	float ragged = h1 * 0.55 + h3 * 0.45;
	float foam = smoothstep(0.98 - torn * 0.72, 1.16 - torn * 0.62, ragged + torn * 0.28) * (0.55 + 0.45 * h2);
	vec3 through = textureLod(behind, SCREEN_UV + NORMAL.xy * vec2(0.055, -0.055), 0.0).rgb;
	float thick = clamp(dot(NORMAL, VIEW), 0.0, 1.0);
	// no meio e fundo e escuro; onde a lamina afina a luz atravessa esverdeada
	vec3 body = mix(through * vec3(0.8, 0.95, 0.92), vec3(0.016, 0.05, 0.05), smoothstep(0.25, 1.0, thick) * (0.42 + 0.4 * h1));
	body += vec3(0.05, 0.12, 0.105) * smoothstep(0.42, 0.7, h1) * (0.35 + torn);
	ALBEDO = mix(vec3(0.02, 0.045, 0.045), vec3(0.8, 0.85, 0.85), foam);
	EMISSION = body * (1.0 - foam) * (1.0 - fres * 0.6) + vec3(0.36, 0.43, 0.46) * fres * 0.34 * (1.0 - foam);
	ROUGHNESS = mix(0.06, 0.85, foam);
	SPECULAR = 0.6;
	// some em farrapos, e nao por igual
	float holes = smoothstep(torn - 0.62, torn - 0.38, ragged * 0.75);
	ALPHA = clamp(holes * smoothstep(1.0 - amount - 0.12, 1.0 - amount + 0.12, ragged * 0.8 + 0.1 + 0.2 * amount), 0.0, 1.0) * step(0.001, amount);
}
"""

## Corpo da enguia: o tubo se molda ao rastro. A cabeca e uma crista alta que
## tomba para a frente; do meio para tras a agua se espalha e rasga.
const EEL_SHAPE := """
uniform vec3 path[14];
uniform float born = 1.0;
vec3 point(float k) {
	float f = clamp(k, 0.0, 1.0) * 11.0 + 1.0;
	int i = int(min(floor(f), 11.0));
	float u = f - float(i);
	vec3 a = path[i - 1];
	vec3 b = path[i];
	vec3 c = path[i + 1];
	vec3 d = path[min(i + 2, 13)];
	return 0.5 * (2.0 * b + (c - a) * u + (2.0 * a - 5.0 * b + 4.0 * c - d) * u * u + (3.0 * b - a - 3.0 * c + d) * u * u * u);
}
void vertex() {
	float k = UV.y;
	vec3 c = point(k);
	float floor_ = c.y - (0.52 + 0.2 * exp(-pow((k - 0.16) / 0.14, 2.0)) - 0.4 * smoothstep(0.25, 1.0, k)) + 0.02;
	c.y -= 0.34 * smoothstep(0.16, 0.0, k);  // a testa da onda desce ate o chao
	vec3 way = normalize(point(max(k - 0.04, 0.0)) - point(k + 0.04) + vec3(0.0001));
	vec3 side = normalize(cross(way, vec3(0.0, 1.0, 0.0)));
	vec3 up = cross(side, way);
	float a = UV.x * 6.28318;
	float r = 0.4 * pow(clamp(k * 5.0, 0.0, 1.0), 0.42) * mix(1.0, 0.2, smoothstep(0.1, 1.0, k)) * born;
	float n = textureLod(noise, vec2(UV.x, k * 1.1 - TIME * 0.7), 1.5).r - 0.5;
	float n2 = textureLod(noise, vec2(UV.x * 2.0, k * 2.4 - TIME * 1.4), 2.5).g - 0.5;
	r *= 1.0 + n * 1.25 + n2 * 0.5;
	float top = max(sin(a), 0.0);
	float crest = pow(top, 3.0) * smoothstep(0.02, 0.2, k) * smoothstep(1.0, 0.35, k);
	float low = max(-sin(a), 0.0);
	vec3 out_ = side * cos(a) * (1.0 + low * 0.7) + up * sin(a) * (1.0 - low * 0.25);
	VERTEX = c + out_ * r;
	// a crista sobe, fica fina e tomba para a frente como onda quebrando
	float lift = crest * min(0.32 + 0.6 * max(n + 0.12, 0.0) + n2 * 0.3, 0.6) * born;
	VERTEX += up * lift + way * lift * lift * 1.5 - side * cos(a) * r * crest * 0.7;
	VERTEX += way * (0.34 * top - 0.12 * low) * smoothstep(0.22, 0.0, k) * born;
	VERTEX += side * n2 * 0.25 * k;
	// a barriga se arrasta no chao, sem vao por baixo
	VERTEX.y = max(mix(VERTEX.y, floor_, smoothstep(0.15, 0.75, low)), floor_);
	VERTEX += way * smoothstep(0.2, 0.0, k) * low * 0.34;
	NORMAL = normalize(out_ + way * smoothstep(0.1, 0.0, k) * 1.5);
	skin = vec2(UV.x * 2.0, k * 2.4);
	torn = clamp(0.1 + smoothstep(0.4, 1.0, k) * 0.75 + lift * 1.25 + smoothstep(0.07, 0.0, k) * 0.35 + low * 0.2 + smoothstep(0.34, 0.0, VERTEX.y - floor_) * 0.6, 0.0, 1.0);
}
"""

## Sino: cortina que sobe do chao e escorre; a boca ferve, o alto e quase liso.
const BELL_SHAPE := """
uniform float rise = 1.0;
void vertex() {
	float y = UV.y;
	float n = textureLod(noise, vec2(UV.x, y * 0.5 + TIME * 0.3), 1.5).r - 0.5;
	float n2 = textureLod(noise, vec2(UV.x * 2.0, y * 0.9 + TIME * 0.7), 2.0).g - 0.5;
	float lean = textureLod(noise, vec2(TIME * 0.12, y * 0.3), 2.0).r - 0.5;
	VERTEX.xz *= 1.0 + (n * 0.55 + n2 * 0.4) * (1.0 - y * 0.35) * mix(0.3, 1.0, smoothstep(0.0, 0.35, y));
	VERTEX.x += lean * y * 0.35;
	VERTEX.y *= rise * (1.0 + n * 0.4 * y * smoothstep(1.0, 0.7, y));
	skin = vec2(UV.x * 2.0, -y * 1.2);
	torn = clamp(0.12 + smoothstep(0.3, 0.0, y) * 0.7 + (1.0 - rise) * 0.7 + max(n2, 0.0) * 1.3 + smoothstep(0.7, 1.0, y) * 0.35, 0.0, 1.0);
}
"""

## Por cima de um corpo de gente (o reflexo): a forma treme e pinga.
const FLESH_SHAPE := """
uniform float loose = 0.0;
void vertex() {
	skin = vec2(VERTEX.x + VERTEX.z * 0.7, -VERTEX.y) * 0.9;
	float n = textureLod(noise, skin * 0.8 + vec2(0.0, -TIME * 0.5), 0.0).r - 0.5;
	VERTEX += NORMAL * (0.012 + n * 0.055 * (1.0 + loose * 3.0));
	torn = clamp(0.14 + max(n, 0.0) * 0.7 + loose, 0.0, 1.0);
}
"""

## Poca: contorno solto, quase um espelho escuro; ferve quando vai acontecer algo.
const POOL := """
shader_type spatial;
render_mode shadows_disabled, depth_draw_never, specular_schlick_ggx;
uniform sampler2D noise : repeat_enable, filter_linear_mipmap;
uniform float amount = 1.0;
uniform float warn = 0.0;
uniform float seed = 0.0;
void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float r = length(p);
	float lobe = texture(noise, p * 0.17 + seed).r;
	float fine = texture(noise, p * 0.55 + seed * 1.7).g;
	float shore = 0.52 + 0.55 * lobe + 0.12 * fine;
	float body = smoothstep(shore, shore - 0.09, r) * smoothstep(1.0, 0.9, r);
	vec2 q = p * 0.8;
	float a = texture(noise, q + vec2(TIME * 0.05, TIME * 0.03)).r;
	float b = texture(noise, q * 2.7 - vec2(TIME * 0.11, -TIME * 0.07)).g;
	float w = 0.03 + 0.22 * warn;
	vec2 ripple = vec2(a - 0.5, b - 0.5) * w + normalize(p + 0.0001) * sin(r * 17.0 - TIME * 8.0) * 0.035 * (1.0 - r);
	NORMAL = normalize(NORMAL + (VIEW_MATRIX * vec4(ripple.x, 0.0, ripple.y, 0.0)).xyz * 1.6);
	float boil = texture(noise, p * 1.9 + vec2(TIME * 0.35, -TIME * 0.28)).r * texture(noise, p * 1.1 - vec2(TIME * 0.2, TIME * 0.31)).g;
	float lip = smoothstep(shore - 0.34, shore - 0.06, r);
	float foam = smoothstep(0.30, 0.44, boil + lip * 0.09) * warn * (0.25 + 0.75 * lip);
	ALBEDO = mix(vec3(0.018, 0.034, 0.034), vec3(0.72, 0.78, 0.78), foam);
	ROUGHNESS = mix(0.05, 0.8, foam);
	SPECULAR = 0.75;
	ALPHA = body * amount * mix(0.72, 0.95, foam);
}
"""

## Nevoa fina de respingo (sprite com ruido, sempre de frente para a camera).
const SPRAY := """
shader_type spatial;
render_mode cull_disabled, shadows_disabled, depth_draw_never;
uniform sampler2D noise : repeat_enable, filter_linear_mipmap;
varying float born;
void vertex() {
	born = fract(float(INSTANCE_ID) * 0.37);
	float s = length(MODEL_MATRIX[0].xyz);
	MODELVIEW_MATRIX = VIEW_MATRIX * mat4(INV_VIEW_MATRIX[0] * s, INV_VIEW_MATRIX[1] * s, INV_VIEW_MATRIX[2] * s, MODEL_MATRIX[3]);
	NORMAL = vec3(0.0, 0.0, 1.0);
}
void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float n = texture(noise, UV * 0.55 + born).r * 0.65 + texture(noise, UV * 1.6 - born).g * 0.35;
	float shape = smoothstep(1.0, 0.15, length(p) + (0.5 - n) * 1.1);
	ALBEDO = vec3(0.66, 0.72, 0.73);
	ROUGHNESS = 1.0;
	ALPHA = shape * smoothstep(0.3, 0.75, n) * COLOR.a * 0.55;
}
"""

const FOG := """
shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, depth_draw_never;
uniform float amount = 1.0;
uniform float seed = 0.0;
uniform vec3 tone = vec3(0.5, 0.56, 0.57);
varying float high;
void vertex() {
	high = VERTEX.y + 1.1;
	vec3 up = vec3(0.0, 1.0, 0.0);
	vec3 side = normalize(cross(up, INV_VIEW_MATRIX[2].xyz));
	MODELVIEW_MATRIX = VIEW_MATRIX * mat4(vec4(side, 0.0), vec4(up, 0.0), vec4(cross(side, up), 0.0), MODEL_MATRIX[3]);
}
void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float soft = smoothstep(1.0, 0.1, length(p));
	float drift = 0.7 + 0.3 * sin(p.x * 3.0 + TIME * 0.5 + seed) * sin(p.y * 2.6 - TIME * 0.35 + seed * 2.0);
	ALBEDO = tone;
	float near = smoothstep(0.8, 2.6, -VERTEX.z);
	ALPHA = soft * drift * amount * 0.44 * near * smoothstep(0.0, 1.1, high);  // some antes de cortar o chao
}
"""


static var _noise: Texture2D
static var _tube: ArrayMesh
static var _dome: ArrayMesh
static var _drop: Mesh
static var _puff: Mesh


## Ruido sem emenda ja gravado (tests/duelos/ruido_bake.gd): relevo no vermelho,
## detalhe no verde. Gerar na hora travaria o celular por segundos.
static func noise() -> Texture2D:
	if _noise == null:
		_noise = load("res://assets/duelos/agua_ruido.res")
	return _noise


static func mat(code: String) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = Shaders.of(code)
	m.set_shader_parameter("noise", noise())
	return m


static func water(shape: String) -> ShaderMaterial:
	return mat(SURFACE % shape)


static func pool(radius: float) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var q := PlaneMesh.new()
	q.size = Vector2.ONE * radius * 2.5
	mi.mesh = q
	var m := mat(POOL)
	m.set_shader_parameter("seed", randf() * 9.0)
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return mi


## Malha em volta de Y com UV corrido: x = volta, y = 0 a 1 ao longo.
static func _sleeve(rows: int, sides: int, at: Callable) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for j in rows + 1:
		for i in sides + 1:
			var k := float(j) / rows
			var a := TAU * i / sides
			var r: Vector2 = at.call(k)
			st.set_uv(Vector2(float(i) / sides, k))
			st.set_normal(Vector3(cos(a), 0.0 if k < 0.6 else (k - 0.6) * 2.2, sin(a)).normalized())
			st.add_vertex(Vector3(cos(a) * r.x, r.y, sin(a) * r.x))
	var w := sides + 1
	for j in rows:
		for i in sides:
			for n: int in [j * w + i, (j + 1) * w + i, j * w + i + 1, j * w + i + 1, (j + 1) * w + i, (j + 1) * w + i + 1]:
				st.add_index(n)
	return st.commit()


## Gotas finas, esticadas no rumo em que voam, mais a nevoa do impacto. k = tamanho.
static func splash(parent: Node, at: Vector3, k := 1.0, way := Vector3.UP) -> CPUParticles3D:
	var p := drops(int(90 * k), 0.75)
	p.one_shot = true
	p.explosiveness = 0.92
	p.direction = way
	p.spread = 58.0
	p.initial_velocity_min = 1.0 * sqrt(k)
	p.initial_velocity_max = 5.6 * sqrt(k)
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	p.emission_sphere_radius = 0.16 * k
	p.position = at
	p.top_level = true
	parent.add_child(p)
	p.emitting = true
	p.finished.connect(p.queue_free)
	var f := spray(int(7 + 5 * k), 0.7, 0.5 * sqrt(k))
	f.one_shot = true
	f.explosiveness = 0.9
	f.direction = way
	f.spread = 70.0
	f.initial_velocity_min = 0.4
	f.initial_velocity_max = 1.9 * sqrt(k)
	f.position = at
	f.top_level = true
	parent.add_child(f)
	f.emitting = true
	f.finished.connect(f.queue_free)
	return p


static func drops(n: int, life: float) -> CPUParticles3D:
	if _drop == null:
		var s := SphereMesh.new()
		s.radius = 0.0055
		s.height = 0.04
		s.radial_segments = 5
		s.rings = 3
		var m := StandardMaterial3D.new()
		m.albedo_color = Color(0.66, 0.75, 0.76, 0.62)
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		m.roughness = 0.08
		m.metallic_specular = 0.8
		s.material = m
		_drop = s
	var p := CPUParticles3D.new()
	p.mesh = _drop
	p.amount = maxi(n, 4)
	p.lifetime = life
	p.particle_flag_align_y = true
	p.gravity = Vector3(0, -12.5, 0)
	p.scale_amount_min = 0.35
	p.scale_amount_max = 1.7
	p.lifetime_randomness = 0.45
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	p.emitting = false
	return p


static func spray(n: int, life: float, size: float) -> CPUParticles3D:
	if _puff == null:
		var q := QuadMesh.new()
		q.size = Vector2.ONE
		q.material = mat(SPRAY)
		_puff = q
	var p := CPUParticles3D.new()
	p.mesh = _puff
	p.amount = maxi(n, 3)
	p.lifetime = life
	p.gravity = Vector3(0, -1.6, 0)
	p.scale_amount_min = size * 0.6
	p.scale_amount_max = size * 1.5
	var grow := Curve.new()
	grow.add_point(Vector2(0, 0.35))
	grow.add_point(Vector2(1, 1.0))
	p.scale_amount_curve = grow
	var g := Gradient.new()
	g.offsets = PackedFloat32Array([0.0, 0.15, 1.0])
	g.colors = PackedColorArray([Color(1, 1, 1, 0.0), Color(1, 1, 1, 0.9), Color(1, 1, 1, 0.0)])
	p.color_ramp = g
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	p.emitting = false
	return p


## Sino de agua em volta de quem ficou preso: uma cortina que escorre.
static func bell() -> MeshInstance3D:
	if _dome == null:
		_dome = _sleeve(22, 36, func(k: float) -> Vector2:
			var shoulder := sqrt(maxf(1.0 - pow(clampf((k - 0.45) / 0.55, 0.0, 1.0), 2.4), 0.0))
			return Vector2((0.7 + 0.24 * pow(1.0 - k, 4.0)) * shoulder, 2.16 * k))
	var mi := MeshInstance3D.new()
	mi.mesh = _dome
	mi.material_override = water(BELL_SHAPE)
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.custom_aabb = AABB(Vector3(-1.3, 0, -1.3), Vector3(2.6, 2.6, 2.6))
	var drip := drops(26, 0.6)
	drip.emission_shape = CPUParticles3D.EMISSION_SHAPE_RING
	drip.emission_ring_axis = Vector3.UP
	drip.emission_ring_radius = 0.8
	drip.emission_ring_inner_radius = 0.65
	drip.emission_ring_height = 0.5
	drip.position.y = 0.5
	drip.direction = Vector3.UP
	drip.spread = 60.0
	drip.initial_velocity_max = 1.6
	mi.add_child(drip)
	mi.ready.connect(func(): drip.emitting = true)
	return mi


# ------------------------------------------------------------------ a bruma

class Mist extends Node3D:
	const COUNT := 13
	var left := 9.0
	var amount := 0.0
	var puffs: Array[MeshInstance3D] = []
	var t := 0.0

	func _ready() -> void:
		name = "Bruma"
		for i in COUNT:
			var mi := MeshInstance3D.new()
			var q := QuadMesh.new()
			q.size = Vector2(6.4, 3.4)
			mi.mesh = q
			var m := WaterArts.mat(WaterArts.FOG)
			m.set_shader_parameter("seed", i * 1.7)
			m.set_shader_parameter("amount", 0.0)
			mi.material_override = m
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			var a := TAU * i / COUNT * 2.0
			var r := 1.5 + 6.5 * sqrt((i + 0.5) / COUNT)
			mi.position = Vector3(cos(a) * r, 1.15 + 0.3 * sin(i * 2.1), sin(a) * r)
			add_child(mi)
			puffs.append(mi)

	func clear() -> void:
		left = minf(left, 0.0)

	func _process(delta: float) -> void:
		t += delta
		left -= delta
		amount = move_toward(amount, 1.0 if left > 0.0 else 0.0, delta * (0.9 if left > 0.0 else 1.3))
		rotation.y = t * 0.07
		for m in puffs:
			(m.material_override as ShaderMaterial).set_shader_parameter("amount", amount)
		if left <= 0.0 and amount <= 0.0:
			queue_free()


# ------------------------------------------------------------------ a enguia

## A agua do rio se junta num corpo comprido e investe rente ao chao, solta spray
## pela crista e deixa o caminho molhado. Pular por cima, rolar ou defender resolve.
class Eel extends Node3D:
	const SPEED := 8.5
	const FAR := 11.0
	const LONG := 24.0  # comprimento, em amostras do rastro
	signal burst(at: Vector3)
	var player: Player
	var from: Enemy
	var way := Vector3.FORWARD
	var damage := 16.0
	var gone := 0.0
	var trail: Array[Vector3] = []
	var body: MeshInstance3D
	var look: ShaderMaterial
	var mist: CPUParticles3D
	var rain: CPUParticles3D
	var wet := 0.0
	var done := false
	var fade := 1.0
	var t := 0.0

	func _ready() -> void:
		name = "EnguiaDaMare"
		top_level = true
		if WaterArts._tube == null:
			WaterArts._tube = WaterArts._sleeve(60, 36, func(_k: float) -> Vector2: return Vector2(0.4, 0.0))
		look = WaterArts.water(WaterArts.EEL_SHAPE)
		body = MeshInstance3D.new()
		body.mesh = WaterArts._tube
		body.material_override = look
		body.top_level = true
		body.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		body.custom_aabb = AABB(Vector3(-400, -100, -400), Vector3(800, 300, 800))
		add_child(body)
		body.global_transform = Transform3D.IDENTITY  # os pontos do rastro ja sao do mundo
		mist = WaterArts.spray(22, 0.6, 0.62)
		mist.local_coords = false
		mist.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
		mist.emission_sphere_radius = 0.3
		mist.position.y = 0.4
		mist.initial_velocity_min = 0.5
		mist.initial_velocity_max = 1.6
		add_child(mist)
		rain = WaterArts.drops(130, 0.55)
		rain.local_coords = false
		rain.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
		rain.emission_sphere_radius = 0.34
		rain.position.y = 0.5
		rain.direction = Vector3.UP
		rain.spread = 50.0
		rain.initial_velocity_min = 1.0
		rain.initial_velocity_max = 3.6
		add_child(rain)
		trail = [global_position]
		_shape()

	func _physics_process(delta: float) -> void:
		t += delta
		if done:
			fade -= delta * 3.0
			look.set_shader_parameter("amount", maxf(fade, 0.0))
			body.global_position.y -= delta * 0.9  # o que sobrou cai no chao
			if fade <= -1.4:
				queue_free()
			return
		if is_instance_valid(player) and gone < FAR * 0.6:
			var to := player.global_position - global_position
			to.y = 0.0
			if to.length() > 1.2:  # corrige o rumo so um pouco: da para sair da frente
				way = way.slerp(to.normalized(), clampf(delta * 1.1, 0.0, 1.0)).normalized()
		var step := way * SPEED * delta
		global_position += step
		gone += step.length()
		global_position.y = Ground.y(self, global_position, global_position.y)
		trail.push_front(global_position)
		mist.emitting = true
		rain.emitting = true
		if trail.size() > 40:
			trail.pop_back()
		_shape()
		wet -= step.length()
		if wet <= 0.0:
			wet = 0.9
			WaterArts.damp(get_parent(), global_position, 0.6)
		if is_instance_valid(player) and not player.is_dead():
			var d := player.global_position - global_position
			if Vector2(d.x, d.z).length() < 0.75 and d.y < 0.55:
				if is_instance_valid(from):
					player.take_hit(from, damage, true)
				_end()
				return
		if gone >= FAR or _wall():
			_end()

	func _wall() -> bool:
		var q := PhysicsRayQueryParameters3D.create(global_position + Vector3.UP * 0.6, global_position + Vector3.UP * 0.6 + way * 0.5, 1, [player.get_rid()] if is_instance_valid(player) else [])
		return not get_world_3d().direct_space_state.intersect_ray(q).is_empty()

	func _end() -> void:
		done = true
		mist.emitting = false
		rain.emitting = false
		WaterArts.splash(get_parent(), global_position + Vector3.UP * 0.5, 2.6, (way + Vector3.UP * 1.3).normalized())
		WaterArts.splash(get_parent(), global_position - way * 0.9 + Vector3.UP * 0.35, 1.4)
		WaterArts.damp(get_parent(), global_position, 1.0)
		burst.emit(global_position)

	func _at(s: float) -> Vector3:
		var i := minf(s, trail.size() - 1.0)
		var a := int(i)
		var p := trail[a].lerp(trail[mini(a + 1, trail.size() - 1)], i - a)
		var k := s / LONG
		var side := Vector3(-way.z, 0, way.x)
		# a cabeca vem alta e pesada; o corpo ondula ate se deitar no chao
		var high := 0.52 + 0.2 * exp(-pow((k - 0.16) / 0.14, 2.0)) - 0.4 * smoothstep(0.25, 1.0, k)
		return p + side * sin(t * 7.0 - s * 0.32) * 0.26 * k + Vector3.UP * (high + sin(t * 9.0 - s * 0.42) * 0.07)

	func _shape() -> void:
		var pts := PackedVector3Array()
		for i in 14:
			pts.append(_at(maxf((i - 1) / 11.0, 0.0) * LONG))
		look.set_shader_parameter("path", pts)
		look.set_shader_parameter("born", smoothstep(0.0, 0.3, t))


## Chao molhado que seca aos poucos.
static func damp(parent: Node, at: Vector3, radius: float) -> void:
	var p := pool(radius)
	parent.add_child(p)
	p.global_position = at + Vector3(0, 0.025, 0)
	p.rotation.y = randf() * TAU
	var m := p.material_override as ShaderMaterial
	var tw := p.create_tween()
	tw.tween_method(func(a: float): m.set_shader_parameter("amount", a), 0.75, 0.0, 2.4)
	tw.tween_callback(p.queue_free)


# ------------------------------------------------------------------ o sino

## Circulo de agua que se fecha embaixo do jogador: quem ficar parado e preso.
class BellTrap extends Node3D:
	const WAIT := 1.0
	const RADIUS := 1.25
	signal rang(caught: bool, at: Vector3)
	var player: Player
	var from: Enemy
	var t := 0.0
	var disc: MeshInstance3D
	var up: MeshInstance3D
	var shut := false

	func _ready() -> void:
		name = "SinoDagua"
		disc = WaterArts.pool(RADIUS * 1.15)
		disc.position.y = 0.04
		add_child(disc)
		up = WaterArts.bell()
		up.visible = false
		add_child(up)

	func _physics_process(delta: float) -> void:
		t += delta
		var m := disc.material_override as ShaderMaterial
		if not shut:
			var k := clampf(t / WAIT, 0.0, 1.0)
			m.set_shader_parameter("warn", k)
			disc.scale = Vector3.ONE * lerpf(0.35, 1.0, sqrt(k))
			if t < WAIT:
				return
			shut = true
			t = 0.0
			var d := player.global_position - global_position if is_instance_valid(player) else Vector3.ONE * 99.0
			var caught := false
			if Vector2(d.x, d.z).length() < RADIUS and d.y < 0.6 and is_instance_valid(from):
				caught = player.web(from, "agua")
			up.visible = not caught
			WaterArts.splash(get_parent(), global_position + Vector3.UP * 0.2, 1.5)
			rang.emit(caught, global_position)
			return
		var k2 := clampf(t / 0.5, 0.0, 1.0)
		m.set_shader_parameter("amount", 1.0 - k2)
		up.scale = Vector3(1.0 + 0.35 * k2, 1.0, 1.0 + 0.35 * k2)
		(up.material_override as ShaderMaterial).set_shader_parameter("rise", 1.0 - 0.8 * k2 * k2)
		(up.material_override as ShaderMaterial).set_shader_parameter("amount", 1.0 - k2)
		if k2 >= 1.0:
			queue_free()


# ------------------------------------------------------------------ o reflexo

## Um Goro de agua sobe da poca, da uma remada e se desfaz. Um golpe acaba com ele.
class Reflection extends StaticBody3D:
	const RISE := 0.9
	const SWING := 0.75  # quando a remada passa, depois de subir
	signal burst(at: Vector3)
	var player: Player
	var from: Enemy
	var targets: Array = []
	var facing := 0.0
	var damage := 11.0
	var t := 0.0
	var body: Samurai
	var disc: MeshInstance3D
	var look: ShaderMaterial
	var struck := false
	var ended := false

	func _ready() -> void:
		name = "ReflexoDaPoca"
		collision_layer = 0
		collision_mask = 0
		disc = WaterArts.pool(0.95)
		disc.position.y = 0.035
		add_child(disc)
		body = Samurai.new()
		body.model_path = "res://assets/characters/enemies/%s/%s.glb" % [Goro.BODY, Goro.BODY]
		body.anims_path = "res://assets/animations/enemy_%s.res" % Goro.BONES
		body.more_anims = Goro.MOVES_LIB
		body.with_sheath = false
		body.weapon_path = ""
		add_child(body)
		body.set_arm("leme_mudo")
		body.set_sword_in_hand(true)
		GoroLook.wear(body, false)
		look = WaterArts.water(WaterArts.FLESH_SHAPE)
		for mi: GeometryInstance3D in body.find_children("*", "GeometryInstance3D", true, false):
			mi.material_override = look
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		body.rotation.y = facing
		body.position.y = -2.0
		var drip := WaterArts.drops(34, 0.6)
		drip.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
		drip.emission_box_extents = Vector3(0.28, 0.6, 0.22)
		drip.position.y = 1.1
		drip.initial_velocity_max = 0.5
		body.add_child(drip)
		drip.emitting = true
		body.play("M_Lado", 0.0, 0.0)
		body.anim.seek(0.35, true)
		targets.append(self)

	func is_dead() -> bool:
		return ended

	func contains(p: Vector3, margin := 0.05) -> bool:
		var l := p - global_position
		return not ended and t > RISE * 0.6 and l.y > 0.1 and l.y < 1.9 and Vector2(l.x, l.z).length() < 0.36 + margin

	func hit(_dir: Vector3, _power: float) -> bool:
		_end()
		return true

	func _physics_process(delta: float) -> void:
		t += delta
		if ended:
			var m := disc.material_override as ShaderMaterial
			m.set_shader_parameter("amount", clampf(1.0 - t * 1.6, 0.0, 1.0))
			if t > 0.7:
				queue_free()
			return
		var k := clampf(t / RISE, 0.0, 1.0)
		body.position.y = -2.0 * (1.0 - k * k * (3.0 - 2.0 * k))
		look.set_shader_parameter("loose", 0.55 * (1.0 - k))
		(disc.material_override as ShaderMaterial).set_shader_parameter("warn", 1.0 - k)
		disc.scale = Vector3.ONE * clampf(t / 0.3, 0.05, 1.0)
		if not is_instance_valid(player):
			_end()
			return
		var to := player.global_position - global_position
		to.y = 0.0
		if t < RISE + 0.35 and to.length() > 0.05:
			facing = lerp_angle(facing, atan2(to.x, to.z), clampf(delta * 6.0, 0.0, 1.0))
			body.rotation.y = facing
		if t >= RISE and body.anim.get_playing_speed() == 0.0:
			body.play("M_Lado", 0.0, 0.85)
			body.anim.seek(0.35, true)
		if not struck and t >= RISE + SWING:
			struck = true
			var f := Vector3(sin(facing), 0, cos(facing))
			if to.length() < 2.4 and f.dot(to.normalized()) > 0.3 and not player.is_dead() and is_instance_valid(from):
				if player.take_hit(self, damage, false) == "parried":
					_end()
					return
		if t > RISE + SWING + 0.45:
			_end()

	func _end() -> void:
		if ended:
			return
		ended = true
		t = 0.0
		targets.erase(self)
		body.visible = false
		WaterArts.splash(get_parent(), global_position + Vector3.UP * 0.9, 1.8)
		burst.emit(global_position)

	func _exit_tree() -> void:
		targets.erase(self)
