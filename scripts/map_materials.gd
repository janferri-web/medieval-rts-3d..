class_name MapMaterials
extends RefCounted
## Materiais do mapa. Todas as texturas ficam em DUAS colecoes (cor+altura e
## normal+aspereza), uma camada por superficie: o mapa inteiro usa 3 materiais,
## o que mantem poucas chamadas de desenho no celular.

const DIR := "res://assets/textures/map/"
## Camadas da colecao (mesma ordem de tools/textures/pack.py).
enum { GRASS, DIRT, ROCK, GRAVEL, PLASTER, STONE, WOOD, SHINGLE }
const GLOW := 0.9  # alfa da cor = brilha no escuro
const NONE := 1.0  # alfa da cor = sem textura

const COMMON := """
uniform sampler2DArray tex_color : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2DArray tex_normal : hint_normal, repeat_enable, filter_linear_mipmap_anisotropic;
"""

## Construcoes e pedras: a cor do vertice tinge; o alfa diz qual camada.
const BUILD := """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
""" + COMMON + """
varying flat float layer;
void vertex() {
	layer = COLOR.a > 0.95 ? -1.0 : floor(COLOR.a * 10.0 + 0.5);
	COLOR.rgb = pow(COLOR.rgb, vec3(2.2));
}
void fragment() {
	vec3 tint = COLOR.rgb;
	ALBEDO = tint;
	ROUGHNESS = 0.9;
	SPECULAR = 0.3;
	if (layer > 8.5) {
		ALBEDO = vec3(0.0);
		EMISSION = tint * 1.6;  // brasa e janela acesa
	} else if (layer >= 0.0) {
		vec4 c = texture(tex_color, vec3(UV, layer));
		vec3 n = texture(tex_normal, vec3(UV, layer)).rgb;
		// mancha larga: quebra a repeticao e suja a parede
		float big = texture(tex_color, vec3(UV * 0.13 + 0.37, layer)).a;
		if (layer < 3.0) {
			c.rgb = mix(vec3(dot(c.rgb, vec3(0.33))), c.rgb, 0.3) * 0.85;  // rocha clara, feno sobrio
		}
		// a textura traz o desenho; a cor da peca manda no tom
		ALBEDO = c.rgb * tint * 4.2 * mix(0.75, 1.15, big);
		NORMAL_MAP = vec3(n.rg, 1.0);
		NORMAL_MAP_DEPTH = 1.0;
		ROUGHNESS = n.b;
		SPECULAR = 0.35;
	}
}
"""

## Terreno: grama, terra, cascalho e rocha misturados pela altura da textura.
## Cor do vertice: r = terra, g = cascalho, b = grama seca.
const TERRAIN := """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
""" + COMMON + """
varying vec3 wpos;
varying vec3 wnormal;
void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wnormal = NORMAL;
}
void fragment() {
	vec3 gn = normalize(wnormal);
	float dist = length(VERTEX);
	vec2 p = wpos.xz;
	// derivadas fora dos "if": so le as camadas que aparecem no pixel
	vec2 dx = dFdx(p);
	vec2 dy = dFdy(p);
	vec3 wx = dFdx(wpos);
	vec3 wy = dFdy(wpos);
	float macro = texture(tex_color, vec3(p * 0.021, 0.0)).a * 0.6 + texture(tex_color, vec3(p * 0.0061, 3.0)).a * 0.4;
	float steep = 1.0 - gn.y;
	float near = 1.0 - smoothstep(25.0, 70.0, dist);
	float wr = smoothstep(0.2, 0.36, steep + (macro - 0.5) * 0.2);
	vec3 col = vec3(0.0);
	vec3 nn = vec3(0.5, 0.5, 0.95);
	vec3 n_out = gn;
	if (wr < 0.99) {
		vec4 grass = textureGrad(tex_color, vec3(p * 0.36, 0.0), dx * 0.36, dy * 0.36);
		// pasto alpino: puxa o tom para o verde fechado, com manchas secas
		vec3 g_col = mix(vec3(dot(grass.rgb, vec3(0.33))), grass.rgb, 0.8) * mix(vec3(0.62, 0.86, 0.5), vec3(1.0, 0.92, 0.62), COLOR.b);
		col = g_col * mix(0.45, 1.25, macro);
		if (near > 0.0) {
			nn = textureGrad(tex_normal, vec3(p * 0.36, 0.0), dx * 0.36, dy * 0.36).rgb;
		}
		if (COLOR.r > 0.05) {
			vec4 dirt = textureGrad(tex_color, vec3(p * 0.4, 1.0), dx * 0.4, dy * 0.4);
			// a terra entra primeiro entre as folhas
			float wd = smoothstep(0.35, 0.65, COLOR.r + (dirt.a - grass.a) * 0.45);
			col = mix(col, dirt.rgb * vec3(0.86, 0.84, 0.82) * mix(0.7, 1.1, macro), wd);
			if (near > 0.0) {
				nn = mix(nn, textureGrad(tex_normal, vec3(p * 0.4, 1.0), dx * 0.4, dy * 0.4).rgb, wd);
			}
		}
		if (COLOR.g > 0.05) {
			vec4 gravel = textureGrad(tex_color, vec3(p * 0.33, 3.0), dx * 0.33, dy * 0.33);
			float wg = smoothstep(0.35, 0.65, COLOR.g + (gravel.a - 0.5) * 0.5);
			col = mix(col, gravel.rgb, wg);
			if (near > 0.0) {
				nn = mix(nn, textureGrad(tex_normal, vec3(p * 0.33, 3.0), dx * 0.33, dy * 0.33).rgb, wg);
			}
		}
		vec3 nt = nn * 2.0 - 1.0;
		n_out = normalize(gn + vec3(nt.x, 0.0, -nt.y) * near);
	}
	if (wr > 0.01) {
		// rocha projetada pelo lado mais de frente (sem esticar no barranco)
		bool sx = abs(gn.x) > abs(gn.z);
		vec2 uv = (sx ? vec2(wpos.z, -wpos.y) : vec2(wpos.x, -wpos.y)) * 0.15;
		vec2 gx = (sx ? vec2(wx.z, -wx.y) : vec2(wx.x, -wx.y)) * 0.15;
		vec2 gy = (sx ? vec2(wy.z, -wy.y) : vec2(wy.x, -wy.y)) * 0.15;
		vec3 rock = textureGrad(tex_color, vec3(uv, 2.0), gx, gy).rgb;
		// dolomia: calcario claro e acinzentado, com um resto de rosa
		rock = mix(vec3(dot(rock, vec3(0.33))), rock, 0.42) * vec3(0.8, 0.75, 0.72) * mix(0.55, 1.15, macro);
		col = mix(col, rock, wr);
		if (near > 0.0) {
			vec3 rn = textureGrad(tex_normal, vec3(uv, 2.0), gx, gy).rgb;
			vec3 rt = rn * 2.0 - 1.0;
			vec3 side_n = normalize(gn + (sx ? vec3(0.0, rt.y, rt.x) : vec3(rt.x, rt.y, 0.0)) * near);
			n_out = normalize(mix(n_out, side_n, wr));
			nn.b = mix(nn.b, rn.b, wr);
		}
	}
	NORMAL = normalize((VIEW_MATRIX * vec4(n_out, 0.0)).xyz);
	ALBEDO = col;
	ROUGHNESS = nn.b;
	SPECULAR = 0.25;
}
"""

## Folhas: recorte por transparencia, luz atravessando e balanco no vento.
const FOLIAGE := """
shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_disabled, alpha_to_coverage;
uniform sampler2D tex : source_color, repeat_disable, filter_linear_mipmap_anisotropic;
void vertex() {
	vec3 w = (MODEL_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	// alfa da cor = quanto balanca
	float t = TIME * 1.3 + w.x * 0.35 + w.z * 0.27;
	VERTEX.xz += vec2(sin(t) + 0.4 * sin(t * 2.7 + VERTEX.y), cos(t * 0.8)) * 0.07 * COLOR.a;
}
void fragment() {
	vec4 c = texture(tex, UV);
	// mantem as folhas cheias de longe (o alfa encolhe nos mipmaps)
	vec2 px = UV * vec2(textureSize(tex, 0));
	float lod = max(0.0, 0.5 * log2(max(dot(dFdx(px), dFdx(px)), dot(dFdy(px), dFdy(px)))));
	ALPHA = c.a * (1.0 + lod * 0.35);
	ALPHA_SCISSOR_THRESHOLD = 0.4;
	ALPHA_ANTIALIASING_EDGE = 0.3;
	ALPHA_TEXTURE_COORDINATE = UV * vec2(textureSize(tex, 0));
	ALBEDO = c.rgb * COLOR.rgb;
	ROUGHNESS = 1.0;
	BACKLIGHT = c.rgb * 0.35;
	if (!FRONT_FACING) {
		NORMAL = -NORMAL;
	}
}
"""

static var _cache := {}


static func _shader(id: String, code: String) -> ShaderMaterial:
	if not _cache.has(id):
		var sh := Shader.new()
		sh.code = code
		var m := ShaderMaterial.new()
		m.shader = sh
		if id == "folhas":
			m.set_shader_parameter("tex", load(DIR + "foliage.png"))
		else:
			m.set_shader_parameter("tex_color", load(DIR + "map_color.webp"))
			m.set_shader_parameter("tex_normal", load(DIR + "map_normal.webp"))
		_cache[id] = m
	return _cache[id]


static func build() -> ShaderMaterial:
	return _shader("obras", BUILD)


static func terrain() -> ShaderMaterial:
	return _shader("terreno", TERRAIN)


static func foliage() -> ShaderMaterial:
	return _shader("folhas", FOLIAGE)
