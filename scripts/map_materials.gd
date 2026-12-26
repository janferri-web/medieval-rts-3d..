class_name MapMaterials
extends RefCounted
## Materiais do mapa. Todas as texturas ficam em DUAS colecoes (cor+altura e
## normal+aspereza), uma camada por superficie: o mapa inteiro usa 3 materiais,
## o que mantem poucas chamadas de desenho no celular.

const DIR := "res://assets/textures/map/"
## Camadas da colecao (mesma ordem de tools/textures/pack.py).
enum { GRASS, DIRT, ROCK, GRAVEL, PLASTER, STONE, WOOD, SHINGLE, CLAY_TILE, CRAG, COBBLE, PEBBLES }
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

## Etapa 2 (cor base): uma cor lisa para cada coisa, sem textura nem brilho.
const FLAT_HEAD := """
shader_type spatial;
render_mode diffuse_burley, specular_disabled;
varying vec3 wn;
// um tom por lado, bem leve: as formas se leem tambem na sombra
float side(vec3 n) {
	return 0.88 + 0.16 * n.y + 0.09 * n.x + 0.06 * n.z;
}
vec3 srgb(vec3 c) {
	// paleta sobria: um pouco menos de cor e de claridade
	c = pow(c, vec3(2.2));
	return mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, 0.8) * 0.72;
}
"""
## bed = 1: o que fica abaixo do nivel 0 esta dentro do rio (areia, lodo e
## reflexos do sol na agua).
const FLAT_BUILD := FLAT_HEAD + LuzPintada.CODE + RiverProps.CAUSTIC + """
uniform sampler2DArray tex_color : source_color, repeat_enable, filter_linear_mipmap;
uniform sampler2DArray tex_normal : hint_normal, repeat_enable, filter_linear_mipmap_anisotropic;
uniform float bed = 0.0;
// detail = 1: pedra, telha, madeira e reboco por cima da cor lisa (vila ao ar
// livre). Casa em que se entra: dentro da caixa "room" fica liso.
uniform float detail = 0.0;
uniform mat4 room_inv;
uniform vec3 room_half = vec3(0.0);
uniform vec3 paint = vec3(1.0);  // tinta do reboco por fora (casas em que se entra)
varying vec3 wpos;
varying flat float layer;
varying flat float kind;  // 1: alfa um pouco abaixo da camada (tijolo a mostra)
void vertex() {
	wn = MODEL_NORMAL_MATRIX * NORMAL;
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	layer = COLOR.a > 0.95 ? -1.0 : floor(COLOR.a * 10.0 + 0.5);
	kind = (COLOR.a * 10.0 - layer) < -0.2 ? 1.0 : 0.0;
}
// tijolos de 46 x 16 cm com junta clara; de longe vira a cor media
vec3 bricks(vec3 face, vec2 uv) {
	vec2 q = uv / vec2(0.46, 0.16);
	float row = floor(q.y);
	q.x += mod(row, 2.0) * 0.5;
	vec2 w = fwidth(q);
	float soft = clamp(max(w.x, w.y) * 2.0, 0.0, 1.0);
	vec2 e = smoothstep(vec2(0.0), vec2(0.07, 0.14) + w, min(fract(q), 1.0 - fract(q)));
	float each = fract(sin(dot(vec2(floor(q.x), row), vec2(12.9898, 78.233))) * 43758.5453);
	vec3 one = face * (0.7 + 0.6 * each);
	vec3 joint = mix(face, vec3(0.3, 0.26, 0.2), 0.7);
	return mix(mix(joint, one, e.x * e.y), mix(face, joint, 0.18), soft);
}
void fragment() {
	vec3 n = normalize(wn);
	ALBEDO = srgb(COLOR.rgb) * side(n);
	float rough = 1.0;
	float k = detail * step(0.06, wpos.y) * step(0.0, layer) * step(layer, 8.5);
	float out_side = detail;  // dentro das casas a pintura da rua nao entra
	if (room_half.x > 0.0) {
		vec3 q = (room_inv * vec4(wpos, 1.0)).xyz;
		if (abs(q.x) < room_half.x && abs(q.z) < room_half.z && q.y < room_half.y) {
			k = 0.0;
			out_side = 0.0;
		}
	}
	if (k > 0.5) {
		vec4 c = texture(tex_color, vec3(UV, layer));
		vec4 t = texture(tex_normal, vec3(UV, layer));
		float lum = dot(c.rgb, vec3(0.3, 0.59, 0.11)) / 0.235;
		float big = texture(tex_color, vec3(UV * 0.13 + 0.37, layer)).a;
		if (room_half.x > 0.0 && layer == 4.0) {
			ALBEDO *= paint;
		}
		bool wall = abs(n.y) < 0.6;
		vec2 face = vec2(abs(n.x) > abs(n.z) ? wpos.z : wpos.x, wpos.y);
		if (kind > 0.5 && layer == 5.0 && wall) {  // parede de tijolo
			ALBEDO = bricks(ALBEDO, face);
			lum = mix(1.0, lum, 0.3);
		} else if (kind > 0.5 && layer == 4.0 && wall) {  // reboco caido: tijolo por baixo
			float hole = texture(tex_color, vec3(face * 0.075, 0.0)).a * 0.7 + texture(tex_color, vec3(face * 0.3 + 0.2, 3.0)).a * 0.3;
			float show = smoothstep(0.62, 0.65, hole);
			ALBEDO = mix(ALBEDO * (1.0 - 0.3 * smoothstep(0.595, 0.62, hole) * (1.0 - show)), bricks(srgb(vec3(0.62, 0.33, 0.22)) * side(n), face), show);
			lum = mix(lum, 1.0, show);
		}
		ALBEDO *= mix(1.0, clamp(lum, 0.35, 1.7), layer == 1.0 ? 0.25 : (layer == 2.0 ? 0.4 : 0.8)) * mix(0.82, 1.14, big);
		if (layer == 4.0 || layer == 5.0) {  // escorridos e sujeira nas paredes
			float u = abs(n.x) > abs(n.z) ? wpos.z : wpos.x;
			float drip = texture(tex_color, vec3(u * 0.23, wpos.y * 0.022, 3.0)).a;
			ALBEDO *= 1.0 - (1.0 - smoothstep(0.3, 0.6, abs(n.y))) * smoothstep(0.45, 0.78, drip) * 0.3;
		}
		ALBEDO *= 0.9;
		NORMAL_MAP = vec3(t.rg, 1.0);
		NORMAL_MAP_DEPTH = 0.9;
		rough = t.b;
	}
	if (bed * step(wpos.y, 0.06) > 0.5) {
		vec2 uv = abs(n.y) > 0.6 ? wpos.xz : vec2(abs(n.x) > abs(n.z) ? wpos.z : wpos.x, wpos.y);
		vec4 g = texture(tex_color, vec3(uv * 0.5, 5.0));
		float a = texture(tex_color, vec3(uv * 0.21 + 0.3, 0.0)).a;
		float slime = smoothstep(0.35, 0.75, a + 0.35 * smoothstep(-1.6, 0.0, wpos.y) + 0.2 * n.y);
		vec3 wet = ALBEDO * (0.45 + g.a * 0.75);
		ALBEDO = mix(wet, vec3(0.035, 0.055, 0.018) * (0.6 + a), slime * 0.8) * (1.0 + caustic(wpos.xz + wpos.y * 0.4) * 0.8 * clamp(n.y + 0.5, 0.0, 1.0));
	}
	if (out_side > 0.5) {
		ALBEDO *= vila_canto(wpos, n);
		EMISSION += ALBEDO * vila_clarao(wpos, n);
	}
	ROUGHNESS = rough;
}
"""
const FLAT_TERRAIN := FLAT_HEAD + LuzPintada.CODE + RiverProps.CAUSTIC + """
uniform sampler2DArray tex_color : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2DArray tex_normal : hint_normal, repeat_enable, filter_linear_mipmap_anisotropic;
uniform float detail = 0.0;  // grama, terra, calcamento e rocha na vila
uniform float bed = 0.0;
varying vec3 wpos;
varying vec3 glow;
varying float shade;
void vertex() {
	wn = NORMAL;
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	glow = vila_clarao(wpos, vec3(0.0, 1.0, 0.0));
	shade = vila_canto(wpos, vec3(0.0));
}
void fragment() {
	vec3 n = normalize(wn);
	vec3 c = mix(vec3(0.37, 0.37, 0.19), vec3(0.49, 0.43, 0.25), smoothstep(0.66, 0.7, COLOR.b));
	c = mix(c, vec3(0.43, 0.34, 0.25), smoothstep(0.47, 0.53, COLOR.r));
	c = mix(c, vec3(0.49, 0.45, 0.39), smoothstep(0.47, 0.53, COLOR.g));
	c = mix(c, vec3(0.48, 0.44, 0.39), smoothstep(0.27, 0.3, 1.0 - n.y));
	ALBEDO = srgb(c) * side(n);
	float rough = 1.0;
	if (detail > 0.5 && wpos.y > 0.3) {
		vec2 p = wpos.xz;
		vec2 dx = dFdx(p);
		vec2 dy = dFdy(p);
		float macro = texture(tex_color, vec3(p * 0.021, 0.0)).a * 0.6 + texture(tex_color, vec3(p * 0.0061, 3.0)).a * 0.4;
		// camada, escala e brilho medio de cada chao
		float lay = 0.0;
		float sc = 0.36;
		float mid = 0.247;
		float amount = 0.7;
		if (1.0 - n.y > 0.45) {
			lay = 2.0;
			sc = 0.16;
			mid = 0.329;
		} else if (COLOR.g > 0.5) {  // ruas e praca; perto da agua, seixos
			lay = wpos.y > 1.9 ? 10.0 : 11.0;
			sc = wpos.y > 1.9 ? 0.5 : 0.6;
			mid = wpos.y > 1.9 ? 0.174 : 0.202;
			amount = 0.85;
		} else if (COLOR.r > 0.5) {
			lay = 1.0;
			sc = 0.4;
			mid = 0.172;
			amount = 0.9;
		}
		vec4 g;
		vec3 nt;
		if (lay == 2.0) {  // barranco: pelo lado mais de frente, sem esticar
			bool sx = abs(n.x) > abs(n.z);
			vec2 uv = (sx ? vec2(wpos.z, -wpos.y) : vec2(wpos.x, -wpos.y)) * sc;
			g = texture(tex_color, vec3(uv, lay));
			nt = texture(tex_normal, vec3(uv, lay)).rgb;
		} else {
			g = textureGrad(tex_color, vec3(p * sc, lay), dx * sc, dy * sc);
			nt = textureGrad(tex_normal, vec3(p * sc, lay), dx * sc, dy * sc).rgb;
		}
		float lum = dot(g.rgb, vec3(0.3, 0.59, 0.11)) / mid;
		ALBEDO *= mix(1.0, clamp(lum, 0.35, 1.8), amount) * (0.72 + 0.56 * macro);
		rough = nt.b;
		vec2 bend = (nt.rg * 2.0 - 1.0) * (1.0 - smoothstep(25.0, 70.0, length(VERTEX)));
		NORMAL = normalize((VIEW_MATRIX * vec4(normalize(n + vec3(bend.x, 0.0, -bend.y)), 0.0)).xyz);
	}
	if (bed * step(wpos.y, 0.3) > 0.5) {
		vec2 p = wpos.xz;
		// nos taludes a pedra e vista de lado, senao o seixo estica
		float wall = smoothstep(0.84, 0.66, n.y);
		vec2 face = vec2(abs(n.x) > abs(n.z) ? p.y : p.x, wpos.y);
		vec4 peb = texture(tex_color, vec3((wall > 0.5 ? face : p) * 0.42, 11.0));
		vec4 dirt = texture(tex_color, vec3((wall > 0.5 ? face : p) * 0.3, 1.0));
		float big = texture(tex_color, vec3(p * 0.045, 0.0)).a * 0.6 + texture(tex_color, vec3(p * 0.017 + 0.4, 3.0)).a * 0.4;
		// areia clara com marolas da corrente e bolsoes de seixo
		float wave = sin(p.x * 5.5 + 2.2 * sin(p.y * 0.8) + big * 9.0);
		vec3 sand = vec3(0.30, 0.255, 0.165) * (0.62 + dirt.a * 0.6) * (1.0 + 0.09 * wave);
		float ps = smoothstep(0.5, 0.62, big + (peb.a - 0.5) * 0.35 + (1.0 - n.y) * 0.8);
		vec3 stone = mix(vec3(dot(peb.rgb, vec3(0.33))), peb.rgb, 0.5) * vec3(0.72, 0.74, 0.64);
		vec3 b = mix(sand, stone, ps);
		// paredao: barro e pedra em camadas, com limo
		float band = 0.5 + 0.5 * sin(wpos.y * 2.6 + big * 11.0 + sin((p.x + p.y) * 0.35) * 1.5);
		vec3 bank = mix(vec3(0.16, 0.135, 0.085), stone * 0.8, smoothstep(0.35, 0.75, band * 0.5 + peb.a * 0.6)) * (0.65 + dirt.a * 0.6);
		bank = mix(bank, vec3(0.05, 0.075, 0.03), smoothstep(0.5, 0.75, big + 0.15 * band) * 0.6);
		b = mix(b, bank, wall);
		b *= 1.0 + caustic(p + wpos.y * 0.4) * 0.75 * smoothstep(0.0, -0.5, wpos.y) * smoothstep(-15.0, -4.0, wpos.y);
		b *= mix(vec3(0.42, 0.55, 0.62), vec3(1.0), smoothstep(-17.0, -4.0, wpos.y));  // a luz mingua com a fundura
		ALBEDO = mix(ALBEDO, b, smoothstep(0.3, -0.15, wpos.y));
	}
	ALBEDO *= shade;
	EMISSION += ALBEDO * glow;
	ROUGHNESS = rough;
}
"""
const FLAT_ROCKS := FLAT_HEAD + LuzPintada.CODE + """
varying vec3 glow;
varying float shade;
void vertex() {
	wn = MODEL_NORMAL_MATRIX * NORMAL;
	vec3 wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	glow = vila_clarao(wp, normalize(wn));
	shade = vila_canto(wp, vec3(0.0));
}
void fragment() {
	vec3 n = normalize(wn);
	float moss = smoothstep(0.86, 0.89, n.y - (1.0 - COLOR.a) * 0.3) * step(0.02, COLOR.a);
	ALBEDO = srgb(mix(COLOR.rgb * vec3(0.95, 0.9, 0.83), vec3(0.4, 0.39, 0.2), moss)) * side(n) * shade;
	EMISSION = ALBEDO * glow;
	ROUGHNESS = 1.0;
}
"""
## A folha certa sai do canto do atlas: 4 cores por imagem.
const FLAT_LEAF := """
shader_type spatial;
render_mode cull_disabled, specular_disabled;
uniform sampler2D tex : source_color, repeat_disable, filter_linear_mipmap;
uniform vec3 tone[4];
void fragment() {
	ALPHA = texture(tex, UV).a;
	ALPHA_SCISSOR_THRESHOLD = 0.4;
	int q = (UV.x > 0.5 ? 1 : 0) + (UV.y > 0.5 ? 2 : 0);
	ALBEDO = pow(tone[q], vec3(2.2)) * 0.8 * mix(0.62, 1.05, COLOR.r);
	ROUGHNESS = 1.0;
	if (!FRONT_FACING) {
		NORMAL = -NORMAL;
	}
}
"""
const FLAT_RIVER := """
shader_type spatial;
render_mode specular_disabled;
void fragment() {
	// duas cores: verde no raso, azul no fundo (vermelho da cor = metros / 10)
	float k = smoothstep(0.1, 0.42, COLOR.r);
	ALBEDO = pow(mix(vec3(0.17, 0.36, 0.34), vec3(0.06, 0.18, 0.27), k), vec3(2.2));
	ALPHA = mix(0.5, 0.72, k);
	ROUGHNESS = 1.0;
}
"""
const FLAT := {"obras": FLAT_BUILD, "terreno": FLAT_TERRAIN, "pedras": FLAT_ROCKS, "folhas": FLAT_LEAF, "copas": FLAT_LEAF, "rio": FLAT_RIVER}
const TONES := {
	"folhas": [Vector3(0.18, 0.25, 0.18), Vector3(0.5, 0.37, 0.18), Vector3(0.35, 0.39, 0.21), Vector3(0.52, 0.46, 0.29)],
	"copas": [Vector3(0.36, 0.36, 0.17), Vector3(0.38, 0.29, 0.38), Vector3(0.44, 0.42, 0.26), Vector3(0.24, 0.31, 0.17)],
}

## 0 = pronto; 1 a 8 = etapa de construcao do mapa. Cada mapa ajusta ao nascer.
static var stage := 0
static var _cache := {}


static func _shader(id: String, code: String) -> ShaderMaterial:
	if stage == 1:
		code = CLAY_LEAF if id in ["folhas", "copas"] else CLAY
	elif stage == 2:
		code = FLAT[id]
	elif stage >= 3:
		if id != "rio" or stage < 7:
			code = ValeShaders.CODE.get(id, code)
		# folhas mais sobrias que as do primeiro mapa
		code = code.replace("ALBEDO = c.rgb * COLOR.rgb;", "ALBEDO = mix(vec3(dot(c.rgb, vec3(0.3, 0.59, 0.11))), c.rgb, 0.68) * COLOR.rgb * vec3(0.84, 0.76, 0.78);")
	if stage == 3:  # textura, ainda sem brilho; a agua segue lisa ate a etapa 7
		code = FLAT_RIVER if id == "rio" else code.strip_edges().trim_suffix("}") + "	ROUGHNESS = 1.0;\n	SPECULAR = 0.0;\n}\n"
	var key := "%s_%d" % [id, stage]
	if not _cache.has(key):
		var sh := Shaders.of(code)
		var m := ShaderMaterial.new()
		m.shader = sh
		if stage == 2 and TONES.has(id):
			m.set_shader_parameter("tone", PackedVector3Array(TONES[id]))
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


## Copia de um material liso com o desenho das texturas ligado (vila do Abrigo).
static func village(base: ShaderMaterial) -> ShaderMaterial:
	var key := "vila_%s" % base.get_instance_id()
	if not _cache.has(key):
		var m := base.duplicate() as ShaderMaterial
		m.set_shader_parameter("detail", 1.0)
		m.set_shader_parameter("bed", 1.0)
		_cache[key] = m
	return _cache[key]


## O mesmo para uma casa em que se entra: por dentro da caixa continua liso.
## `paint` pinta so o reboco de fora.
static func village_house(inv: Transform3D, half: Vector3, paint := Vector3.ONE) -> ShaderMaterial:
	var m := village(build()).duplicate() as ShaderMaterial
	m.set_shader_parameter("room_inv", inv)
	m.set_shader_parameter("room_half", half)
	m.set_shader_parameter("paint", paint)
	return m


static func foliage() -> ShaderMaterial:
	return _shader("folhas", FOLIAGE)


static func leaves() -> ShaderMaterial:
	return _shader("copas", FOLIAGE)


static func rocks() -> ShaderMaterial:
	return _shader("pedras", ROCKS)


static func river() -> ShaderMaterial:
	return _shader("rio", RIVER)
