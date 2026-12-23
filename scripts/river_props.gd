class_name RiverProps
extends RefCounted
## Pecas do fundo do rio: carrega as malhas leves de assets/river e cria os
## materiais. Uma textura de cor e uma de relevo por peca; musgo, lodo e os
## reflexos do sol na agua saem do shader.

const DIR := "res://assets/river/"

## Desenho de luz que a superficie da agua projeta no fundo.
const CAUSTIC := """
float caustic(vec2 p) {
	float t = TIME * 0.6;
	vec2 q = p * 1.5;
	q += vec2(sin(q.y * 1.3 + t), cos(q.x * 1.1 - t * 0.8)) * 0.7;
	q += vec2(sin(q.y * 2.1 - t * 1.3), cos(q.x * 1.9 + t)) * 0.35;
	float a = 1.0 - abs(sin(q.x) + sin(q.y)) * 0.5;
	return a * a * a * a * a;
}
"""

## Madeira, pedra e ferro que ficaram anos na agua.
const RELIC := """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
uniform sampler2D tex : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2D nor : hint_normal, repeat_enable, filter_linear_mipmap;
uniform sampler2DArray tex_color : source_color, repeat_enable, filter_linear_mipmap;
uniform vec3 tint = vec3(1.0);
uniform float keep = 1.0;   // quanto da cor original fica
uniform float moss = 0.5;   // musgo por cima
uniform float dirt = 0.3;   // manchas de lodo
uniform float grain = 0.0;  // veio e desgaste extra na madeira lisa
uniform float rough = 0.85;
varying vec3 wpos;
varying vec3 wn;
""" + CAUSTIC + """
void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wn = normalize(MODEL_NORMAL_MATRIX * NORMAL);
}
void fragment() {
	vec3 c = texture(tex, UV).rgb;
	c = mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, keep) * tint;
	vec3 gn = normalize(wn);
	vec2 flat_uv = wpos.xz * 0.9 + wpos.y * vec2(0.37, 0.21);
	vec4 g = texture(tex_color, vec3(flat_uv, 0.0));
	float big = texture(tex_color, vec3(wpos.xz * 0.17 + wpos.y * 0.11, 3.0)).a;
	if (grain > 0.0) {
		vec4 w = texture(tex_color, vec3(UV * 5.0, 6.0));
		c *= mix(1.0, w.a * 1.7 + 0.15, grain);
	}
	c *= mix(1.0, 0.45 + big * 1.1, dirt);
	float m = smoothstep(0.42, 0.72, gn.y * 0.55 + (g.a - 0.5) * 0.7 + (big - 0.5) * 0.9 + moss - 0.25) * step(0.01, moss);
	c = mix(c, mix(vec3(dot(g.rgb, vec3(0.33))), g.rgb, 0.7) * vec3(0.34, 0.45, 0.22), m * 0.85);
	if (wpos.y < 0.0) {
		c *= 1.0 + caustic(wpos.xz + wpos.y * 0.4) * 1.1 * clamp(gn.y + 0.35, 0.0, 1.0);
	}
	ALBEDO = c;
	NORMAL_MAP = texture(nor, UV).rgb;
	NORMAL_MAP_DEPTH = 1.0 - m * 0.6;
	ROUGHNESS = mix(rough, 1.0, m);
	SPECULAR = 0.3;
}
"""

## Peixes: o corpo ondula, quase nada na cabeca e cada vez mais ate a cauda.
## Por bicho (INSTANCE_CUSTOM): r = fase da batida, g = forca da batida.
const SWIM := """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx, cull_disabled;
uniform sampler2D tex : source_color, filter_linear_mipmap_anisotropic;
uniform sampler2D nor : hint_normal, filter_linear_mipmap;
uniform float head;   // z da ponta da cabeca
uniform float len;    // comprimento
uniform float gloss = 0.4;
varying vec3 wpos;
""" + CAUSTIC + """
void vertex() {
	float s = clamp((head - VERTEX.z) / len, 0.0, 1.0);
	float a = INSTANCE_CUSTOM.r - s * 4.2;
	float k = 0.012 + 0.16 * s * s;
	VERTEX.x += sin(a) * k * len * INSTANCE_CUSTOM.g;
	NORMAL = normalize(NORMAL + vec3(0.0, 0.0, cos(a) * k * 4.0 * INSTANCE_CUSTOM.g * NORMAL.x));
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}
void fragment() {
	vec3 c = texture(tex, UV).rgb;
	ALBEDO = c * (1.0 + caustic(wpos.xz + wpos.y * 0.4) * 0.7);
	NORMAL_MAP = texture(nor, UV).rgb;
	ROUGHNESS = 1.0 - gloss;
	SPECULAR = 0.5;
	if (!FRONT_FACING) {
		NORMAL = -NORMAL;
	}
}
"""

## Bichos de pata: so as pernas mexem, uma sim e outra nao.
## INSTANCE_CUSTOM: r = fase do passo, g = forca do passo.
const CRAWL := """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
uniform sampler2D tex : source_color, filter_linear_mipmap_anisotropic;
uniform sampler2D nor : hint_normal, filter_linear_mipmap;
uniform float body = 0.06;  // meia largura do corpo
uniform float step_len = 0.012;
varying vec3 wpos;
""" + CAUSTIC + """
void vertex() {
	float leg = smoothstep(body, body * 1.6, abs(VERTEX.x));
	float a = INSTANCE_CUSTOM.r + floor(VERTEX.z / (body * 0.55)) * 2.4 + sign(VERTEX.x) * 1.1;
	VERTEX.y += max(sin(a), 0.0) * leg * step_len * INSTANCE_CUSTOM.g;
	VERTEX.x += cos(a) * leg * step_len * INSTANCE_CUSTOM.g;
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}
void fragment() {
	ALBEDO = texture(tex, UV).rgb * (1.0 + caustic(wpos.xz + wpos.y * 0.4) * 0.8);
	NORMAL_MAP = texture(nor, UV).rgb;
	ROUGHNESS = 0.55;
	SPECULAR = 0.4;
}
"""

## Capim-fita, algas e folhas de agua: a base fica presa e a ponta vai com a
## corrente (+x). Alfa da cor do vertice = quanto balanca.
const WEED := """
shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_disabled;
uniform float sway = 0.3;
varying vec3 wpos;
""" + CAUSTIC + """
void vertex() {
	vec3 w = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	float a = COLOR.a * COLOR.a;
	float t = TIME * 0.9 + w.x * 0.33 + w.z * 0.51;
	vec3 push = vec3(0.55 + 0.45 * sin(t - COLOR.a * 1.4), 0.0, 0.5 * sin(t * 0.7 + w.z - COLOR.a * 2.0)) * a * sway;
	push.y = -length(push.xz) * 0.35 * COLOR.a;
	vec3 p = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz + push;
	wpos = p;
	VERTEX = (inverse(MODEL_MATRIX) * vec4(p, 1.0)).xyz;
}
void fragment() {
	float line = 0.82 + 0.18 * sin(UV.x * 31.0) + 0.08 * sin(UV.x * 71.0 + UV.y * 5.0);
	vec3 c = pow(COLOR.rgb, vec3(2.2)) * line;
	ALBEDO = c * (wpos.y < -0.05 ? 1.0 + caustic(wpos.xz + wpos.y * 0.4) * 0.9 : 1.0);
	BACKLIGHT = c * 0.5;
	ROUGHNESS = 0.8;
	if (!FRONT_FACING) {
		NORMAL = -NORMAL;
	}
}
"""

static var _mesh := {}
static var _mat := {}


static func mesh(id: String) -> Mesh:
	if not _mesh.has(id):
		var root: Node = (load(DIR + id + ".glb") as PackedScene).instantiate()
		for n: Node in root.find_children("*", "MeshInstance3D", true, false):
			_mesh[id] = (n as MeshInstance3D).mesh
			break
		root.free()
	return _mesh[id]


static func material(id: String, code: String, tex: String, set_to: Dictionary = {}) -> ShaderMaterial:
	if not _mat.has(id):
		var sh := Shader.new()
		sh.code = code
		var m := ShaderMaterial.new()
		m.shader = sh
		if tex != "":
			m.set_shader_parameter("tex", load(DIR + tex + "_cor.jpg"))
			m.set_shader_parameter("nor", load(DIR + tex + "_relevo.jpg"))
		if code == RELIC:
			m.set_shader_parameter("tex_color", load(MapMaterials.DIR + "map_color.webp"))
		for k: String in set_to:
			m.set_shader_parameter(k, set_to[k])
		_mat[id] = m
	return _mat[id]


static func relic(tex: String, set_to: Dictionary = {}) -> ShaderMaterial:
	return material("relic/" + tex + str(set_to), RELIC, tex, set_to)


static func swimmer(id: String, gloss: float) -> ShaderMaterial:
	var b := mesh(id).get_aabb()
	return material("swim/" + id, SWIM, id, {"head": b.end.z, "len": b.size.z, "gloss": gloss})


static func crawler(id: String, body: float, stride: float) -> ShaderMaterial:
	return material("crawl/" + id, CRAWL, id, {"body": body, "step_len": stride})


static func weed() -> ShaderMaterial:
	return material("weed", WEED, "", {"sway": 0.3})


## Lamina de capim: faixa que afina ate a ponta, ja um pouco caida.
static func _blade(o: Dictionary, base: Vector3, yaw: float, tall: float, wide: float, lean: float, segs: int, col: Color) -> void:
	var out := Vector3(sin(yaw), 0, cos(yaw))
	var side := Vector3(cos(yaw), 0, -sin(yaw))
	for i in segs:
		for q: Vector2i in [Vector2i(0, 0), Vector2i(1, 0), Vector2i(1, 1), Vector2i(0, 0), Vector2i(1, 1), Vector2i(0, 1)]:
			var f := float(i + q.y) / segs
			var w := wide * (1.0 - pow(f, 2.2)) * (0.6 + 0.4 * minf(f * 4.0, 1.0))
			o["v"].append(base + out * lean * f * f * tall + Vector3.UP * tall * f * (1.0 - 0.12 * f) + side * (q.x - 0.5) * w)
			o["n"].append((Vector3.UP + out * 0.6).normalized())
			var k := lerpf(0.5, 1.12, f)
			o["c"].append(Color(col.r * k, col.g * k, col.b * k, f))
			o["u"].append(Vector2(q.x, f))


static func _bake(o: Dictionary) -> ArrayMesh:
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = o["v"]
	arr[Mesh.ARRAY_NORMAL] = o["n"]
	arr[Mesh.ARRAY_COLOR] = o["c"]
	arr[Mesh.ARRAY_TEX_UV] = o["u"]
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	m.surface_set_material(0, weed())
	return m


static func _blank() -> Dictionary:
	return {"v": PackedVector3Array(), "n": PackedVector3Array(), "c": PackedColorArray(), "u": PackedVector2Array()}


## Touceira de capim-fita com 1 m de altura.
static func ribbon_grass(blades: int, segs: int, sd: int) -> ArrayMesh:
	var r := RandomNumberGenerator.new()
	r.seed = sd
	var o := _blank()
	for i in blades:
		var a := TAU * i / blades + r.randf_range(-0.4, 0.4)
		var col := Color(0.33, 0.45, 0.17).lerp(Color(0.5, 0.52, 0.22), r.randf()).darkened(r.randf() * 0.2)
		_blade(o, Vector3(sin(a), 0, cos(a)) * r.randf_range(0.02, 0.16), a, r.randf_range(0.55, 1.0), r.randf_range(0.03, 0.052), r.randf_range(0.12, 0.5), segs, col)
	return _bake(o)


## Folhas redondas na superficie com uma flor branca.
static func water_lily() -> ArrayMesh:
	var o := _blank()
	var add := func(p: Vector3, nn: Vector3, c: Color, uv: Vector2) -> void:
		o["v"].append(p)
		o["n"].append(nn)
		o["c"].append(Color(c.r, c.g, c.b, 0.0))
		o["u"].append(uv)
	for pad: Array in [[Vector3(0.0, 0, 0.0), 0.21, 0.4], [Vector3(0.34, 0, 0.16), 0.17, 2.2], [Vector3(-0.1, 0, 0.36), 0.15, 4.0], [Vector3(-0.32, 0, -0.08), 0.12, 5.1]]:
		var c0: Vector3 = pad[0]
		var green := Color(0.24, 0.36, 0.16)
		for i in 12:  # falta uma fatia: o corte da folha
			var pts: Array[Vector3] = []
			for a: float in [pad[2] + TAU * (i + 0.5) / 13.0, pad[2] + TAU * (i + 1.5) / 13.0]:
				pts.append(c0 + Vector3(sin(a), 0.012 + 0.012 * sin(a * 3.0), cos(a)) * float(pad[1]))
			add.call(c0 + Vector3.UP * 0.012, Vector3.UP, green.lightened(0.12), Vector2(0.0, 0))
			add.call(pts[0], Vector3.UP, green, Vector2(0.5, 1))
			add.call(pts[1], Vector3.UP, green.darkened(0.08), Vector2(0.1, 1))
	var heart := Vector3(0.1, 0.03, 0.12)
	for ring: Array in [[8, 0.095, 0.02, Color(0.86, 0.83, 0.78)], [7, 0.07, 0.05, Color(0.93, 0.9, 0.84)], [5, 0.04, 0.065, Color(0.95, 0.9, 0.76)]]:
		for i in int(ring[0]):
			var a := TAU * (i + float(ring[2]) * 9.0) / float(ring[0])
			var d := Vector3(sin(a), 0, cos(a))
			var s := Vector3(cos(a), 0, -sin(a)) * float(ring[1]) * 0.26
			var mid := heart + d * float(ring[1]) * 0.55 + Vector3.UP * float(ring[2]) * 0.55
			var tip := heart + d * float(ring[1]) + Vector3.UP * float(ring[2])
			var nn := (Vector3.UP + d * 0.5).normalized()
			var c: Color = ring[3]
			for p: Array in [[heart, c.darkened(0.25)], [mid - s, c], [mid + s, c], [mid - s, c], [tip, c.darkened(0.04)], [mid + s, c]]:
				add.call(p[0], nn, p[1], Vector2(0.05, 0))
	for i in 6:  # miolo
		var a := TAU * i / 6.0
		add.call(heart + Vector3.UP * 0.05, Vector3.UP, Color(0.8, 0.62, 0.16), Vector2.ZERO)
		add.call(heart + Vector3(sin(a) * 0.017, 0.035, cos(a) * 0.017), Vector3.UP, Color(0.7, 0.5, 0.12), Vector2.ZERO)
		add.call(heart + Vector3(sin(a + 1.05) * 0.017, 0.035, cos(a + 1.05) * 0.017), Vector3.UP, Color(0.7, 0.5, 0.12), Vector2.ZERO)
	return _bake(o)
