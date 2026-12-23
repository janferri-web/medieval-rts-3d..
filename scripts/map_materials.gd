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

## Pedra solta, paredao e gruta: rocha projetada pelos tres lados (nenhuma
## emenda), com musgo por cima. Alfa da cor do vertice = quanto musgo.
const ROCKS := """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
""" + COMMON + """
varying vec3 wpos;
varying vec3 wn;
void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wn = MODEL_NORMAL_MATRIX * NORMAL;
}
void fragment() {
	vec3 gn = normalize(wn);
	vec3 a = abs(gn);
	vec3 p = wpos * 0.21;
	vec3 px = dFdx(p);
	vec3 py = dFdy(p);
	vec3 w = pow(a, vec3(6.0));
	w /= w.x + w.y + w.z;
	vec4 c = vec4(0.0);
	vec3 n = vec3(0.0);
	float rough = 0.0;
	if (w.x > 0.04) {
		vec3 t = textureGrad(tex_normal, vec3(p.z, -p.y, 2.0), vec2(px.z, -px.y), vec2(py.z, -py.y)).rgb;
		c += w.x * textureGrad(tex_color, vec3(p.z, -p.y, 2.0), vec2(px.z, -px.y), vec2(py.z, -py.y));
		n += w.x * vec3(0.0, t.g - 0.5, t.r - 0.5);
		rough += w.x * t.b;
	}
	if (w.y > 0.04) {
		vec3 t = textureGrad(tex_normal, vec3(p.xz, 2.0), px.xz, py.xz).rgb;
		c += w.y * textureGrad(tex_color, vec3(p.xz, 2.0), px.xz, py.xz);
		n += w.y * vec3(t.r - 0.5, 0.0, 0.5 - t.g);
		rough += w.y * t.b;
	}
	if (w.z > 0.04) {
		vec3 t = textureGrad(tex_normal, vec3(p.x, -p.y, 2.0), vec2(px.x, -px.y), vec2(py.x, -py.y)).rgb;
		c += w.z * textureGrad(tex_color, vec3(p.x, -p.y, 2.0), vec2(px.x, -px.y), vec2(py.x, -py.y));
		n += w.z * vec3(t.r - 0.5, t.g - 0.5, 0.0);
		rough += w.z * t.b;
	}
	float macro = texture(tex_color, vec3(wpos.xz * 0.05 + wpos.y * 0.031, 3.0)).a;
	vec3 col = mix(vec3(dot(c.rgb, vec3(0.33))), c.rgb, 0.3) * COLOR.rgb * mix(0.6, 1.25, macro);
	float moss = smoothstep(0.5, 0.8, gn.y + (macro - 0.5) * 0.9 + n.y * 0.8 - (1.0 - COLOR.a));
	moss *= step(0.02, COLOR.a);
	if (moss > 0.01) {
		vec3 g = textureGrad(tex_color, vec3(p.xz * 1.6, 0.0), px.xz * 1.6, py.xz * 1.6).rgb;
		col = mix(col, g * vec3(0.5, 0.62, 0.3), moss);
		rough = mix(rough, 1.0, moss);
	}
	ALBEDO = col;
	ROUGHNESS = rough;
	SPECULAR = 0.3;
	NORMAL = normalize((VIEW_MATRIX * vec4(gn + n * 2.2 * (1.0 - moss * 0.6), 0.0)).xyz);
}
"""

## Rio: cor e transparencia pela fundura (vermelho da cor = metros / 10),
## ondinhas andando com a corrente e espuma na beira.
const RIVER := """
shader_type spatial;
render_mode specular_schlick_ggx, diffuse_burley;
uniform sampler2D waves : hint_normal, repeat_enable, filter_linear_mipmap;
varying vec2 wp;
void vertex() {
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xz;
}
void fragment() {
	float deep = COLOR.r * 10.0;
	float far = length(VERTEX);
	vec3 n1 = texture(waves, wp * 0.09 + vec2(0.006, 0.05) * TIME).rgb * 2.0 - 1.0;
	vec3 n2 = texture(waves, wp * 0.23 + vec2(-0.02, 0.075) * TIME).rgb * 2.0 - 1.0;
	vec2 n = (n1.xy + n2.xy) * mix(0.17, 0.05, smoothstep(10.0, 140.0, far));
	vec3 shallow = vec3(0.035, 0.17, 0.16);
	vec3 bottom = vec3(0.004, 0.03, 0.055);
	float k = smoothstep(0.3, 5.5, deep);
	float fres = pow(1.0 - clamp(dot(normalize(VIEW), normalize((VIEW_MATRIX * vec4(0.0, 1.0, 0.0, 0.0)).xyz)), 0.0, 1.0), 4.0);
	float foam = smoothstep(0.62, 0.9, n1.x * 0.5 + 0.5 + (1.0 - smoothstep(0.0, 0.5, deep)) * 0.32) * (1.0 - smoothstep(0.25, 0.9, deep));
	ALBEDO = mix(mix(shallow, bottom, k), vec3(0.55, 0.52, 0.52), foam * 0.6);
	ALPHA = clamp(mix(mix(0.25, 0.8, k), 0.97, fres) * smoothstep(0.0, 0.12, deep) + foam * 0.4, 0.0, 1.0);
	NORMAL = normalize((VIEW_MATRIX * vec4(n.x, 1.0, n.y, 0.0)).xyz);
	ROUGHNESS = 0.09;
	SPECULAR = 0.55;
}
"""

## Etapa 1 do mapa novo (so as formas): tudo sai em massa cinza.
const CLAY := """
shader_type spatial;
render_mode diffuse_burley, cull_disabled;
varying vec3 wn;
void vertex() {
	wn = MODEL_NORMAL_MATRIX * NORMAL;
}
void fragment() {
	// cada face com um tom: as formas se leem ate na sombra
	vec3 n = normalize(wn);
	ALBEDO = vec3(0.3) * (0.78 + 0.34 * n.y + 0.2 * n.x + 0.13 * n.z);
	ROUGHNESS = 0.95;
	SPECULAR = 0.15;
}
"""
const CLAY_LEAF := """
shader_type spatial;
render_mode cull_disabled;
uniform sampler2D tex : source_color, repeat_disable, filter_linear_mipmap;
void fragment() {
	ALPHA = texture(tex, UV).a;
	ALPHA_SCISSOR_THRESHOLD = 0.4;
	ALBEDO = vec3(0.27) * mix(0.6, 1.1, COLOR.r);
	ROUGHNESS = 1.0;
}
"""

static var clay := false  # cada mapa liga ou desliga ao ser criado
static var _cache := {}


static func _shader(id: String, code: String) -> ShaderMaterial:
	if clay:
		code = CLAY_LEAF if id in ["folhas", "copas"] else CLAY
	var key := id + ("_cinza" if clay else "")
	if not _cache.has(key):
		var sh := Shader.new()
		sh.code = code
		var m := ShaderMaterial.new()
		m.shader = sh
		if id == "folhas":
			m.set_shader_parameter("tex", load(DIR + "foliage.png"))
		elif id == "copas":
			m.set_shader_parameter("tex", load(DIR + "leaves.png"))
		elif id == "rio":
			var f := FastNoiseLite.new()
			f.frequency = 0.03
			f.fractal_octaves = 3
			var t := NoiseTexture2D.new()
			t.width = 256
			t.height = 256
			t.seamless = true
			t.as_normal_map = true
			t.bump_strength = 6.0
			t.noise = f
			m.set_shader_parameter("waves", t)
		else:
			m.set_shader_parameter("tex_color", load(DIR + "map_color.webp"))
			m.set_shader_parameter("tex_normal", load(DIR + "map_normal.webp"))
		_cache[key] = m
	return _cache[key]


static func build() -> ShaderMaterial:
	return _shader("obras", BUILD)


static func terrain() -> ShaderMaterial:
	return _shader("terreno", TERRAIN)


static func foliage() -> ShaderMaterial:
	return _shader("folhas", FOLIAGE)


static func leaves() -> ShaderMaterial:
	return _shader("copas", FOLIAGE)


static func rocks() -> ShaderMaterial:
	return _shader("pedras", ROCKS)


static func river() -> ShaderMaterial:
	return _shader("rio", RIVER)
