class_name ValeMats
extends RefCounted
## Materiais do Vale das Serpentes. Usam as texturas que o jogo ja tem
## (camadas de map_color / map_normal e o atlas de folhas), com cores proprias.

const HEAD := """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
uniform sampler2DArray tex_color : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2DArray tex_normal : hint_normal, repeat_enable, filter_linear_mipmap;
"""

## Chao. Cor do vertice: r = trilha de terra, g = calcario claro (pocos),
## b = folhas caidas (mata das raizes), a = basalto (garganta e lago).
const GROUND := HEAD + """
varying vec3 wpos;
varying vec3 wn;
varying vec4 zone;
void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wn = NORMAL;
	zone = COLOR;
}
void fragment() {
	vec3 n = normalize(wn);
	vec2 p = wpos.xz;
	vec2 dx = dFdx(p);
	vec2 dy = dFdy(p);
	float macro = texture(tex_color, vec3(p * 0.021, 0.0)).a * 0.6 + texture(tex_color, vec3(p * 0.0061, 3.0)).a * 0.4;
	float near = 1.0 - smoothstep(25.0, 70.0, length(VERTEX));
	float under = mix(0.5, 1.0, 1.0 - smoothstep(40.0, 130.0, length(VERTEX)));  // de longe, sombra da mata
	float steep = smoothstep(0.1, 0.2, 1.0 - n.y + (macro - 0.5) * 0.25);
	vec3 col = vec3(0.0);
	vec3 nn = vec3(0.5, 0.5, 0.95);
	vec3 out_n = n;
	if (steep < 0.99) {
		vec4 g = textureGrad(tex_color, vec3(p * 0.36, 0.0), dx * 0.36, dy * 0.36);
		float gl = dot(g.rgb, vec3(0.3, 0.59, 0.11));
		col = mix(vec3(0.05, 0.085, 0.022), vec3(0.125, 0.145, 0.036), macro) * (0.35 + gl * 3.0) * under;
		nn = textureGrad(tex_normal, vec3(p * 0.36, 0.0), dx * 0.36, dy * 0.36).rgb;
		vec4 d = textureGrad(tex_color, vec3(p * 0.4, 1.0), dx * 0.4, dy * 0.4);
		float wl = smoothstep(0.35, 0.7, zone.b + (g.a - 0.5) * 0.7 + (macro - 0.5) * 0.4);
		if (wl > 0.01) {  // tapete de folhas cor de ferrugem
			vec4 s = textureGrad(tex_color, vec3(p * 0.7, 3.0), dx * 0.7, dy * 0.7);
			vec3 leaf = mix(vec3(0.12, 0.035, 0.014), vec3(0.32, 0.085, 0.022), s.a) * (0.4 + s.a * 1.1);
			col = mix(col, leaf, wl * 0.85);
		}
		float wk = smoothstep(0.35, 0.7, zone.g + (g.a - 0.5) * 0.5);
		if (wk > 0.01) {  // calcario claro
			vec4 s = textureGrad(tex_color, vec3(p * 0.22, 9.0), dx * 0.22, dy * 0.22);
			col = mix(col, vec3(0.42, 0.355, 0.25) * (0.35 + s.g * 1.35), wk);
		}
		float wb = smoothstep(0.4, 0.7, zone.a + (g.a - 0.5) * 0.6);
		if (wb > 0.01) {  // laje de basalto
			vec4 s = textureGrad(tex_color, vec3(p * 0.2, 9.0), dx * 0.2, dy * 0.2);
			col = mix(col, vec3(0.115, 0.12, 0.135) * (0.4 + s.g * 1.6), wb);
		}
		float wd = smoothstep(0.32, 0.68, zone.r + (d.a - g.a) * 0.45);
		col = mix(col, mix(d.rgb * vec3(0.84, 0.86, 0.78), d.rgb * vec3(0.72, 0.56, 0.44), zone.b * 0.7) * mix(0.75, 1.2, macro), wd);
		nn = mix(nn, textureGrad(tex_normal, vec3(p * 0.4, 1.0), dx * 0.4, dy * 0.4).rgb, wd);
		vec3 t = nn * 2.0 - 1.0;
		out_n = normalize(n + vec3(t.x, 0.0, -t.y) * near);
	}
	if (steep > 0.01) {
		bool sx = abs(n.x) > abs(n.z);
		vec3 wx = dFdx(wpos);
		vec3 wy = dFdy(wpos);
		vec2 uv = (sx ? vec2(wpos.z, -wpos.y) : vec2(wpos.x, -wpos.y)) * 0.16;
		vec2 gx = (sx ? vec2(wx.z, -wx.y) : vec2(wx.x, -wx.y)) * 0.16;
		vec2 gy = (sx ? vec2(wy.z, -wy.y) : vec2(wy.x, -wy.y)) * 0.16;
		vec4 r = textureGrad(tex_color, vec3(uv, 9.0), gx, gy);
		vec3 tone = mix(vec3(0.17, 0.165, 0.15), vec3(0.105, 0.112, 0.13), zone.a);
		tone = mix(tone, vec3(0.5, 0.43, 0.31), zone.g * 0.8);
		vec3 rock = tone * (0.3 + r.g * 1.7) * mix(0.7, 1.2, macro);
		rock = mix(rock, vec3(0.07, 0.105, 0.025) * (0.6 + r.g), smoothstep(0.45, 0.62, macro + n.y * 0.25) * 0.4);  // musgo
		col = mix(col, rock, steep);
		vec3 rt = textureGrad(tex_normal, vec3(uv, 9.0), gx, gy).rgb * 2.0 - 1.0;
		out_n = normalize(mix(out_n, normalize(n + (sx ? vec3(0.0, rt.y, rt.x) : vec3(rt.x, rt.y, 0.0)) * near), steep));
	}
	NORMAL = normalize((VIEW_MATRIX * vec4(out_n, 0.0)).xyz);
	ALBEDO = col;
	ROUGHNESS = 0.92;
	SPECULAR = 0.25;
}
"""

## Pedra, casca e obras: UV em metros, cor do vertice = tom; alfa = musgo no que
## olha para cima. `layer` escolhe a textura.
const SOLID := HEAD + """
uniform float layer = 9.0;
uniform float scale = 0.3;
uniform float shine = 0.25;
uniform float grit = 1.5;
varying vec3 wn;
void vertex() {
	wn = MODEL_NORMAL_MATRIX * NORMAL;
	COLOR.rgb = pow(COLOR.rgb, vec3(2.2));
}
void fragment() {
	vec4 t = texture(tex_color, vec3(UV * scale, layer));
	vec3 nt = texture(tex_normal, vec3(UV * scale, layer)).rgb;
	float l = dot(t.rgb, vec3(0.3, 0.59, 0.11));
	vec3 col = COLOR.rgb * (0.4 + l * grit);
	float moss = smoothstep(0.35, 0.75, normalize(wn).y * 0.9 + (t.a - 0.5) * 0.8 - (1.0 - COLOR.a)) * step(0.02, COLOR.a);
	col = mix(col, vec3(0.085, 0.13, 0.025) * (0.5 + t.a), moss);
	ALBEDO = col;
	NORMAL_MAP = vec3(nt.rg, 1.0);
	NORMAL_MAP_DEPTH = 1.1;
	ROUGHNESS = mix(0.82, 1.0, moss);
	SPECULAR = shine;
}
"""

## Penhas: textura pelos tres lados do mundo, musgo no que olha para cima.
const CRAG := HEAD + """
varying vec3 wn;
varying vec3 wp;
void vertex() {
	wn = normalize(MODEL_NORMAL_MATRIX * NORMAL);
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	COLOR.rgb = pow(COLOR.rgb, vec3(2.2));
}
void fragment() {
	vec3 n = normalize(wn);
	vec3 an = abs(n);
	vec3 p = wp * vec3(0.3, 0.17, 0.3);  // estrias em pe
	vec3 px = dFdx(p);
	vec3 py = dFdy(p);
	bool top = an.y > an.x && an.y > an.z;
	bool sx = an.x > an.z;
	vec2 uv = top ? p.xz : (sx ? p.zy : p.xy);
	vec2 gx = top ? px.xz : (sx ? px.zy : px.xy);
	vec2 gy = top ? py.xz : (sx ? py.zy : py.xy);
	vec4 t = textureGrad(tex_color, vec3(uv, 9.0), gx, gy);
	vec3 nt = textureGrad(tex_normal, vec3(uv, 9.0), gx, gy).rgb * 2.0 - 1.0;
	float macro = texture(tex_color, vec3(wp.xz * 0.05 + wp.y * 0.03, 3.0)).a;
	vec3 col = COLOR.rgb * (0.25 + t.g * 1.9) * mix(0.75, 1.2, macro);
	float moss = smoothstep(0.42, 0.72, n.y * 0.85 + (macro - 0.5) * 0.7 + (t.a - 0.5) * 0.3);
	col = mix(col, vec3(0.075, 0.11, 0.024) * (0.5 + t.a), moss * 0.92);
	ALBEDO = col;
	vec3 d = top ? vec3(nt.x, 0.0, nt.y) : (sx ? vec3(0.0, nt.y, nt.x) : vec3(nt.x, nt.y, 0.0));
	NORMAL = normalize((VIEW_MATRIX * vec4(normalize(n + d * 0.8), 0.0)).xyz);
	ROUGHNESS = mix(0.8, 1.0, moss);
	SPECULAR = 0.25;
}
"""

## Folhas do atlas: so o claro-escuro vem da imagem; a cor e a do vertice.
const LEAF := """
shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_disabled;
uniform sampler2D tex : source_color, repeat_disable, filter_linear_mipmap;
void vertex() {
	vec3 w = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	float t = TIME * 1.2 + w.x * 0.35 + w.z * 0.27 + VERTEX.y * 0.4;
	VERTEX.xz += vec2(sin(t) + 0.4 * sin(t * 2.7 + VERTEX.y), cos(t * 0.8)) * 0.06 * COLOR.a;
}
void fragment() {
	vec4 c = texture(tex, UV);
	vec2 px = UV * vec2(textureSize(tex, 0));
	float lod = max(0.0, 0.5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px)))));
	ALPHA = c.a * (1.0 + lod * 0.35);
	ALPHA_SCISSOR_THRESHOLD = 0.4;
	float l = dot(c.rgb, vec3(0.3, 0.59, 0.11));
	vec3 col = COLOR.rgb * (0.25 + l * 6.5);
	ALBEDO = col;
	BACKLIGHT = col * 0.55;
	ROUGHNESS = 1.0;
	if (!FRONT_FACING) {
		NORMAL = -NORMAL;
	}
}
"""

## Plantas de geometria (samambaia, lirio, folha solta): cor do vertice,
## alfa = quanto balanca.
const PLANT := """
shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_disabled;
void vertex() {
	vec3 w = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	float t = TIME * 1.5 + w.x * 0.6 + w.z * 0.4;
	VERTEX.xz += vec2(sin(t), cos(t * 0.8)) * 0.05 * COLOR.a;
}
void fragment() {
	ALBEDO = COLOR.rgb;
	BACKLIGHT = COLOR.rgb * 0.45;
	ROUGHNESS = 0.9;
	if (!FRONT_FACING) {
		NORMAL = -NORMAL;
	}
}
"""

## Agua verde-turquesa. Cor do vertice: r = fundura (1 = meio do poco), g = espuma.
const WATER := """
shader_type spatial;
render_mode specular_schlick_ggx, diffuse_burley;
uniform sampler2DArray tex_normal : hint_normal, repeat_enable, filter_linear_mipmap;
uniform sampler2DArray tex_color : source_color, repeat_enable, filter_linear_mipmap;
varying vec2 wp;
void vertex() {
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xz;
}
void fragment() {
	vec2 a = texture(tex_normal, vec3(wp * 0.11 + vec2(0.012, 0.017) * TIME, 0.0)).rg * 2.0 - 1.0;
	vec2 b = texture(tex_normal, vec3(wp * 0.19 - vec2(0.016, 0.009) * TIME, 9.0)).rg * 2.0 - 1.0;
	vec2 n = (a + b) * 0.16;
	float k = COLOR.r;
	float fr = pow(1.0 - clamp(dot(normalize(VIEW), normalize((VIEW_MATRIX * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), 0.0, 1.0), 3.0);
	float f = texture(tex_color, vec3(wp * 0.5 + n * 0.6 + vec2(0.03, 0.02) * TIME, 3.0)).a;
	float foam = smoothstep(0.55, 0.8, f * 0.6 + COLOR.g * 0.75) * step(0.02, COLOR.g);
	ALBEDO = mix(mix(vec3(0.03, 0.2, 0.145), vec3(0.004, 0.085, 0.07), k), vec3(0.75, 0.8, 0.74), foam);
	ALPHA = clamp(mix(0.62, 0.93, k) + fr * 0.35 + foam * 0.5, 0.0, 0.97);
	NORMAL = normalize((VIEW_MATRIX * vec4(n.x, 1.0, n.y, 0.0)).xyz);
	ROUGHNESS = 0.08;
	SPECULAR = 0.28;
}
"""

const FALL := """
shader_type spatial;
render_mode cull_disabled, specular_disabled, shadows_disabled;
uniform sampler2DArray tex_color : source_color, repeat_enable, filter_linear_mipmap;
void fragment() {
	float a = texture(tex_color, vec3(UV.x * 0.55, UV.y * 0.11 - TIME * 0.55, 3.0)).a;
	float b = texture(tex_color, vec3(UV.x * 1.3 + 0.4, UV.y * 0.2 - TIME * 0.8, 0.0)).a;
	float s = smoothstep(0.38, 0.78, a * 0.6 + b * 0.5 + COLOR.g * 0.3);
	ALBEDO = mix(vec3(0.18, 0.42, 0.36), vec3(0.86, 0.9, 0.86), s);
	ALPHA = COLOR.a * mix(0.3, 0.9, s);
}
"""

## Escamas da Rainha: marfim perolado, linhas de ouro, corpo que respira.
## UV: x = metros pelo corpo, y = 0..1 em volta (0.5 = ventre).
const SCALES := """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
uniform float breath = 0.035;
uniform float dense = 1.0;  // escamas menores em corpo fino
uniform vec3 tint : source_color = vec3(1.0);
varying vec2 uv;
float cell(vec2 p, out vec2 at) {
	vec2 a = fract(p) - 0.5;
	vec2 b = fract(p + 0.5) - 0.5;
	float da = abs(a.x) + abs(a.y);
	float db = abs(b.x) + abs(b.y);
	at = da < db ? a : b;
	return min(da, db) * 2.0;
}
void vertex() {
	uv = vec2(UV.x * dense, UV.y);
	VERTEX += NORMAL * sin(TIME * 1.3 - UV.x * 0.35) * breath;
}
void fragment() {
	vec2 at;
	float turn = uv.y * 16.0;
	vec2 q = vec2(uv.x * 1.7, turn);
	float d = cell(q, at);
	float soft = clamp(fwidth(q.x) * 1.6 + fwidth(q.y) * 0.6, 0.0, 1.0);
	float sharp = 1.0 - soft;
	// cada escama nasce escura debaixo da anterior e clareia ate a ponta
	vec2 id = floor(q - at + 0.25);
	float tone = fract(sin(dot(id, vec2(12.99, 78.23))) * 437.58);
	float lift = smoothstep(-0.5, 0.35, at.x);
	float gap = smoothstep(0.86, 1.0, d) * sharp;
	float belly = smoothstep(0.13, 0.07, abs(uv.y - 0.5));
	float plates = smoothstep(0.9, 1.0, fract(uv.x * 2.2)) * sharp;
	vec3 ivory = mix(vec3(0.6, 0.55, 0.46), vec3(0.8, 0.78, 0.71), mix(0.7, lift, sharp)) * mix(1.0, 0.86 + 0.2 * tone, sharp);
	ivory *= 1.0 - mix(gap * 0.45, plates * 0.35, belly);
	// faixas douradas em espiral, como fitas
	float w = fract(uv.x * 0.16 + uv.y * 2.0) - 0.5;
	float gold = smoothstep(0.052, 0.036, abs(w)) * (1.0 - belly);
	gold = max(gold, smoothstep(0.014, 0.008, abs(abs(w) - 0.1)) * (1.0 - belly));
	ivory *= tint;
	ALBEDO = mix(ivory, vec3(0.55, 0.34, 0.09) * mix(1.0, 0.7 + 0.4 * lift, sharp), gold * 0.9);
	NORMAL = normalize(NORMAL + (TANGENT * at.x + BINORMAL * at.y) * 0.35 * sharp * (1.0 - belly));
	METALLIC = gold * 0.4;
	ROUGHNESS = mix(0.36, 0.3, gold);
	SPECULAR = 0.55;
	RIM = 0.35;
	RIM_TINT = 0.4;
	vec3 bump = vec3(at.x, at.y, 0.0) * 0.55 * (1.0 - soft) * (1.0 - belly);
	NORMAL = normalize(NORMAL + TANGENT * bump.x + BINORMAL * bump.y);
}
"""

## Pele vazia: rede de escamas cor de palha, quase transparente no meio de cada uma.
const SKIN := """
shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_schlick_ggx;
uniform vec2 count = vec2(17.0, 15.0);
void vertex() {
	float k = COLOR.r;
	VERTEX.xz += vec2(sin(TIME * 0.9 + UV.x * 2.0), cos(TIME * 0.7 + UV.x * 1.6)) * 0.018 * k;
}
void fragment() {
	vec2 q = UV * count;
	vec2 a = fract(q) - 0.5;
	vec2 b = fract(q + 0.5) - 0.5;
	float d = min(abs(a.x) + abs(a.y), abs(b.x) + abs(b.y)) * 2.0;
	float soft = clamp(length(fwidth(q)), 0.0, 1.0);
	float net = mix(smoothstep(0.62, 0.92, d), 0.45, soft);
	float torn = sin(UV.y * 41.0) * 0.5 + sin(UV.y * 97.0) * 0.3;
	float rag = smoothstep(0.0, 0.05, COLOR.g - 0.05 + torn * 0.04);
	ALBEDO = mix(vec3(0.62, 0.5, 0.31), vec3(0.8, 0.7, 0.5), net);
	ALPHA = mix(0.34, 0.95, net) * rag;
	BACKLIGHT = vec3(0.55, 0.42, 0.24);
	ROUGHNESS = 0.4;
	SPECULAR = 0.5;
	if (!FRONT_FACING) {
		NORMAL = -NORMAL;
	}
}
"""

## Nevoa e raios de sol: mancha macia, sem luz.
const HAZE := """
shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, depth_draw_never, fog_disabled;
uniform vec4 tint : source_color = vec4(0.8, 0.85, 0.85, 0.3);
uniform float ray = 0.0;
void fragment() {
	vec2 q = UV * 2.0 - 1.0;
	float soft = ray > 0.5 ? (1.0 - q.x * q.x) * (1.0 - q.x * q.x) * smoothstep(1.0, 0.1, UV.y) * smoothstep(0.0, 0.2, UV.y)
		: pow(max(1.0 - length(q * vec2(1.0, 1.0 + 0.3 * sin(UV.x * 7.0 + TIME * 0.05))), 0.0), 1.4);
	// de perto some: nunca vira uma parede branca na camera
	float d = length(VERTEX);
	ALBEDO = tint.rgb;
	ALPHA = tint.a * soft * smoothstep(6.0, 26.0, d);
}
"""

const LEAVES := "res://assets/textures/map/leaves.png"
static var _made := {}


static func _of(key: String, code: String, set_to := {}) -> ShaderMaterial:
	if not _made.has(key):
		var m := ShaderMaterial.new()
		m.shader = Shaders.of(code)
		if "tex_color" in code:
			m.set_shader_parameter("tex_color", load(MapMaterials.DIR + "map_color.webp"))
		if "tex_normal" in code:
			m.set_shader_parameter("tex_normal", load(MapMaterials.DIR + "map_normal.webp"))
		for k: String in set_to:
			m.set_shader_parameter(k, set_to[k])
		_made[key] = m
	return _made[key]


static func ground() -> ShaderMaterial:
	return _of("chao", GROUND)


static func basalt() -> ShaderMaterial:
	return _of("basalto", SOLID, {"layer": 9.0, "scale": 0.3, "shine": 0.35, "grit": 1.7})


static func crag() -> ShaderMaterial:
	return _of("penha", CRAG)


static func bark() -> ShaderMaterial:
	return _of("casca", SOLID, {"layer": 6.0, "scale": 0.55, "shine": 0.1, "grit": 1.9})


static func masonry() -> ShaderMaterial:
	return _of("cantaria", SOLID, {"layer": 9.0, "scale": 0.45, "shine": 0.25, "grit": 1.5})


static func leaf() -> ShaderMaterial:
	return _of("folha", LEAF, {"tex": load(LEAVES)})


static func plant() -> ShaderMaterial:
	return _of("planta", PLANT)


static func water() -> ShaderMaterial:
	return _of("agua", WATER)


static func fall() -> ShaderMaterial:
	return _of("queda", FALL)


static func scales() -> ShaderMaterial:
	return _of("escamas", SCALES)


static func skin() -> ShaderMaterial:
	return _of("pele", SKIN)


static func haze(tint: Color, ray := false) -> ShaderMaterial:
	return _of("nevoa_%s_%s" % [tint.to_html(), ray], HAZE, {"tint": tint, "ray": 1.0 if ray else 0.0})
