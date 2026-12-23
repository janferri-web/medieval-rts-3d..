class_name ValeShaders
extends RefCounted
## Materiais do Vale das Pedras Altas a partir da etapa 3 (textura).
## Usam as mesmas colecoes de MapMaterials, mais as camadas 8 a 11:
## 8 telha de barro, 9 rocha rachada, 10 calcamento, 11 seixos.

## Paleta aprovada na etapa 2: um pouco menos de cor e de claridade.
const GRADE := """
vec3 grade(vec3 c, float sat, float light) {
	return mix(vec3(dot(c, vec3(0.3, 0.59, 0.11))), c, sat) * light;
}
"""

## Brilho (etapa 4). `cover` = altura do teto ou do chao em cada ponto do mapa:
## o que esta por baixo nao reflete o ceu. A agua do rio fica na altura zero.
const SHINE := """
uniform sampler2D cover : repeat_disable, filter_linear;
uniform vec4 cover_area;  // canto x, canto z, 1/largura, 1/comprimento
uniform float damp_y = 4.0;  // abaixo disto, e coberto: porao, tunel, gruta
float roofed(vec3 p, vec3 n) {
	vec3 q = p + n * 0.5;
	return smoothstep(0.15, 0.8, textureLod(cover, (q.xz - cover_area.xy) * cover_area.zw, 0.0).r - q.y);
}
// beira do rio: encharcado ate um palmo, some perto de um metro
float shore(vec3 p, float spot) {
	return 1.0 - smoothstep(0.1, 1.0, p.y + (spot - 0.5) * 0.9);
}
uniform vec3 indoor = vec3(0.24, 0.215, 0.18);
// o que se reflete debaixo de teto: escuro dos lados, claridade no alto
vec3 room(vec3 view, vec3 n, mat4 inv) {
	float up = (inv * vec4(reflect(-view, n), 0.0)).y;
	return indoor * mix(0.12, 1.3, smoothstep(0.15, 0.9, up));
}
"""

const BUILD := """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
""" + MapMaterials.COMMON + GRADE + SHINE + """
varying flat float layer;
varying vec3 wpos;
varying vec3 wn;
void vertex() {
	// alfa: 0,98 = metal; 0,96 = louca e vidro; 1 = sem textura
	layer = COLOR.a > 0.99 ? -1.0 : COLOR.a > 0.97 ? -2.0 : COLOR.a > 0.95 ? -3.0 : floor(COLOR.a * 10.0 + 0.5);
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wn = MODEL_NORMAL_MATRIX * NORMAL;
	COLOR.rgb = pow(COLOR.rgb, vec3(2.2));
}
void fragment() {
	vec3 tint = COLOR.rgb;
	ALBEDO = grade(tint, 0.85, 0.8);
	ROUGHNESS = 0.9;
	SPECULAR = 0.3;
	vec3 gn = normalize(wn);
	float roof = layer == 8.0 || layer == 7.0 ? 0.0 : roofed(wpos, gn);
	RADIANCE = vec4(room(VIEW, NORMAL, INV_VIEW_MATRIX), roof);
	if (layer > 8.5) {
		ALBEDO = tint * 0.8;  // vidro e brasa: acendem na etapa da luz
		if (tint.r < 0.9) {  // vidro
			ROUGHNESS = 0.12;
			SPECULAR = 0.6;
		}
	} else if (layer < -2.5) {  // louca e garrafa
		ROUGHNESS = 0.18;
		SPECULAR = 0.55;
	} else if (layer < -1.5) {  // ferro batido: riscado, com pontos de ferrugem
		float wear = texture(tex_color, vec3(UV * 9.0, 9.0)).a * 0.7 + 0.14;
		ALBEDO = mix(vec3(0.16, 0.075, 0.035), tint * 3.0 + 0.1, smoothstep(0.2, 0.45, wear));
		METALLIC = smoothstep(0.2, 0.45, wear);
		ROUGHNESS = mix(0.8, 0.34, smoothstep(0.2, 0.6, wear));
		SPECULAR = 0.5;
	} else if (layer >= 0.0) {
		float l = layer == 2.0 ? 9.0 : layer;  // rocha deste mapa
		vec4 c = texture(tex_color, vec3(UV, l));
		vec3 n = texture(tex_normal, vec3(UV, l)).rgb;
		// mancha larga: quebra a repeticao e suja a parede
		vec4 wide = texture(tex_color, vec3(UV * 0.13 + 0.37, l));
		if (layer < 2.0) {
			c.rgb = vec3(dot(c.rgb, vec3(0.33))) * 0.9;  // feno, pano e terra: so o desenho
		}
		if (layer == 2.0) {
			c.rgb *= mix(vec3(0.7), wide.rgb * 5.0, 0.55);  // serra: desenho grande por cima
		}
		if (layer > 7.5) {
			tint = mix(tint, vec3(0.15, 0.09, 0.06), 0.45);  // barro velho, escurecido
		}
		// fresta escura entre pedras, tabuas e telhas
		float deep = mix(0.62, 1.0, smoothstep(0.05, 0.45, c.a));
		ALBEDO = grade(c.rgb * tint * 4.4 * mix(0.68, 1.12, wide.a) * deep, 0.88, 0.8);
		NORMAL_MAP = vec3(n.rg, 1.0);
		NORMAL_MAP_DEPTH = 1.0;
		ROUGHNESS = n.b;
		SPECULAR = layer < 2.0 ? 0.1 : layer == 6.0 ? 0.25 : 0.4;  // pano e feno foscos
		// molhado: beira do rio, e manchas de umidade nos subterraneos
		float wet = max(shore(wpos, wide.a), roof * step(wpos.y, damp_y) * smoothstep(0.42, 0.62, wide.a + (0.5 - c.a) * 0.3) * 0.8);
		if (layer == 2.0) {
			wet = 0.0;
		}
		ALBEDO *= mix(1.0, 0.55, wet);
		ROUGHNESS = mix(ROUGHNESS, 0.24, wet);
		SPECULAR = mix(SPECULAR, 0.6, wet);
	}
}
"""

## Cor do vertice: r = terra, g = pedrinha, b = grama seca, a = 0 na praca.
const TERRAIN := """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
""" + MapMaterials.COMMON + GRADE + SHINE + """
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
	vec2 dx = dFdx(p);
	vec2 dy = dFdy(p);
	vec3 wx = dFdx(wpos);
	vec3 wy = dFdy(wpos);
	float macro = texture(tex_color, vec3(p * 0.021, 0.0)).a * 0.6 + texture(tex_color, vec3(p * 0.0061, 3.0)).a * 0.4;
	float near = 1.0 - smoothstep(25.0, 70.0, dist);
	float wr = smoothstep(0.2, 0.34, 1.0 - gn.y + (macro - 0.5) * 0.24);
	vec3 col = vec3(0.0);
	vec3 nn = vec3(0.5, 0.5, 0.95);
	vec3 n_out = gn;
	float pool = 0.0;
	float stony = 0.0;
	if (wr < 0.99) {
		vec4 grass = textureGrad(tex_color, vec3(p * 0.36, 0.0), dx * 0.36, dy * 0.36);
		vec4 wide = textureGrad(tex_color, vec3(p.yx * 0.083, 0.0), dx.yx * 0.083, dy.yx * 0.083);
		vec3 g = mix(grass.rgb, wide.rgb, 0.4);
		g = mix(vec3(dot(g, vec3(0.33))), g, 0.75);
		// pasto dourado: verde fechado, com manchas secas
		float dry = smoothstep(0.45, 0.8, COLOR.b + (macro - 0.5) * 0.5);
		col = g * mix(vec3(0.54, 0.65, 0.4), vec3(0.88, 0.76, 0.5), dry) * mix(0.5, 1.2, macro);
		if (near > 0.0) {
			nn = textureGrad(tex_normal, vec3(p * 0.36, 0.0), dx * 0.36, dy * 0.36).rgb;
		}
		if (COLOR.r > 0.05) {
			vec4 dirt = textureGrad(tex_color, vec3(p * 0.4, 1.0), dx * 0.4, dy * 0.4);
			float wd = smoothstep(0.35, 0.65, COLOR.r + (dirt.a - grass.a) * 0.6);
			col = mix(col, dirt.rgb * vec3(0.74, 0.7, 0.66) * mix(0.6, 1.1, macro), wd);
			if (near > 0.0) {
				nn = mix(nn, textureGrad(tex_normal, vec3(p * 0.4, 1.0), dx * 0.4, dy * 0.4).rgb, wd);
			}
		}
		if (COLOR.g > 0.05) {
			bool plaza = COLOR.a < 0.5;
			float l = plaza ? 10.0 : 11.0;
			float s = plaza ? 0.34 : 0.42;
			vec4 st = textureGrad(tex_color, vec3(p * s, l), dx * s, dy * s);
			// a terra e a grama somem devagar entre as pedras
			float wg = smoothstep(0.4, 0.6, COLOR.g + (st.a - 0.5) * 0.7);
			float big = textureGrad(tex_color, vec3(p.yx * 0.06, l), dx.yx * 0.06, dy.yx * 0.06).a;
			vec3 sc = st.rgb * (plaza ? vec3(0.95, 0.88, 0.78) : vec3(0.92, 0.88, 0.82)) * mix(0.62, 1.08, smoothstep(0.0, 0.5, st.a)) * mix(0.7, 1.15, big);
			col = mix(col, sc, wg);
			if (near > 0.0) {
				nn = mix(nn, textureGrad(tex_normal, vec3(p * s, l), dx * s, dy * s).rgb, wg);
			}
			stony = wg;
			if (plaza) {  // poca rasa: enche primeiro as juntas do calcamento
				float low = texture(tex_color, vec3(p * 0.09 + 0.33, 9.0)).a * 0.6 + texture(tex_color, vec3(p.yx * 0.037, 3.0)).a * 0.4;
				pool = wg * smoothstep(0.02, 0.2, 0.37 - low + (0.45 - st.a) * 0.35);
			}
		}
		vec3 nt = (nn * 2.0 - 1.0) * (1.0 - pool * 0.94);
		n_out = normalize(gn + vec3(nt.x, 0.0, -nt.y) * near);
	}
	if (wr > 0.01) {
		bool sx = abs(gn.x) > abs(gn.z);
		vec2 uv = (sx ? vec2(wpos.z, -wpos.y) : vec2(wpos.x, -wpos.y)) * 0.17;
		vec2 gx = (sx ? vec2(wx.z, -wx.y) : vec2(wx.x, -wx.y)) * 0.17;
		vec2 gy = (sx ? vec2(wy.z, -wy.y) : vec2(wy.x, -wy.y)) * 0.17;
		vec4 rk = textureGrad(tex_color, vec3(uv, 9.0), gx, gy);
		float big = textureGrad(tex_color, vec3(uv.yx * 0.19, 9.0), gx.yx * 0.19, gy.yx * 0.19).a;
		vec3 rock = rk.rgb * vec3(0.96, 0.84, 0.69) * mix(0.5, 1.05, smoothstep(0.05, 0.5, rk.a)) * mix(0.6, 1.25, big);
		col = mix(col, rock, wr);
		if (near > 0.0) {
			vec3 rn = textureGrad(tex_normal, vec3(uv, 9.0), gx, gy).rgb;
			vec3 rt = rn * 2.0 - 1.0;
			n_out = normalize(mix(n_out, normalize(gn + (sx ? vec3(0.0, rt.y, rt.x) : vec3(rt.x, rt.y, 0.0)) * near), wr));
			nn.b = mix(nn.b, rn.b, wr);
		}
	}
	NORMAL = normalize((VIEW_MATRIX * vec4(n_out, 0.0)).xyz);
	ALBEDO = grade(col, 0.9, 0.85);
	// grama e terra foscas; pedra pega um pouco de luz
	float hard = max(stony, wr);
	ROUGHNESS = mix(max(nn.b, 0.88), nn.b, hard);
	SPECULAR = mix(0.12, 0.35, hard);
	float wet = max(shore(wpos, macro), 0.0) * mix(0.55, 1.0, hard);
	wet = max(wet, smoothstep(0.0, 0.5, pool) * 0.8);
	ALBEDO *= mix(1.0, 0.52, wet);
	ROUGHNESS = mix(mix(ROUGHNESS, 0.3, wet), 0.05, pool);
	SPECULAR = mix(SPECULAR, 0.55, wet);
	RADIANCE = vec4(room(VIEW, NORMAL, INV_VIEW_MATRIX), roofed(wpos, vec3(0.0, 1.6, 0.0)));
}
"""

## Pedra solta, paredao e gruta: tres lados, sem emenda; musgo por cima.
const ROCKS := """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
""" + MapMaterials.COMMON + GRADE + SHINE + """
varying vec3 wpos;
varying vec3 wn;
void vertex() {
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wn = MODEL_NORMAL_MATRIX * NORMAL;
	COLOR.rgb = pow(COLOR.rgb, vec3(2.2));
}
void fragment() {
	vec3 gn = normalize(wn);
	vec3 p = wpos * 0.2;
	vec3 px = dFdx(p);
	vec3 py = dFdy(p);
	vec3 w = pow(abs(gn), vec3(6.0));
	w /= w.x + w.y + w.z;
	vec4 c = vec4(0.0);
	vec3 n = vec3(0.0);
	float rough = 0.0;
	if (w.x > 0.04) {
		vec3 t = textureGrad(tex_normal, vec3(p.z, -p.y, 9.0), vec2(px.z, -px.y), vec2(py.z, -py.y)).rgb;
		c += w.x * textureGrad(tex_color, vec3(p.z, -p.y, 9.0), vec2(px.z, -px.y), vec2(py.z, -py.y));
		n += w.x * vec3(0.0, t.g - 0.5, t.r - 0.5);
		rough += w.x * t.b;
	}
	if (w.y > 0.04) {
		vec3 t = textureGrad(tex_normal, vec3(p.xz, 9.0), px.xz, py.xz).rgb;
		c += w.y * textureGrad(tex_color, vec3(p.xz, 9.0), px.xz, py.xz);
		n += w.y * vec3(t.r - 0.5, 0.0, 0.5 - t.g);
		rough += w.y * t.b;
	}
	if (w.z > 0.04) {
		vec3 t = textureGrad(tex_normal, vec3(p.x, -p.y, 9.0), vec2(px.x, -px.y), vec2(py.x, -py.y)).rgb;
		c += w.z * textureGrad(tex_color, vec3(p.x, -p.y, 9.0), vec2(px.x, -px.y), vec2(py.x, -py.y));
		n += w.z * vec3(t.r - 0.5, t.g - 0.5, 0.0);
		rough += w.z * t.b;
	}
	float macro = texture(tex_color, vec3(wpos.xz * 0.05 + wpos.y * 0.031, 3.0)).a;
	// fenda escura, quina clara, mancha larga
	vec3 col = c.rgb * COLOR.rgb * vec3(1.0, 0.93, 0.83) * 3.9 * mix(0.45, 1.08, smoothstep(0.05, 0.5, c.a)) * mix(0.68, 1.2, macro);
	float moss = smoothstep(0.36, 0.58, gn.y * 0.9 + (macro - 0.5) * 0.9 + (0.5 - c.a) * 0.45 - (1.0 - COLOR.a)) * step(0.02, COLOR.a);
	if (moss > 0.01) {
		vec3 g = textureGrad(tex_color, vec3(p.xz * 2.1, 0.0), px.xz * 2.1, py.xz * 2.1).rgb;
		col = mix(col, vec3(dot(g, vec3(0.33))) * vec3(0.6, 0.62, 0.24), moss);
		rough = mix(rough, 1.0, moss);
	}
	ALBEDO = grade(col, 0.9, 0.85);
	float roof = roofed(wpos, gn);
	// gruta: agua que escorre pela parede e junta no chao
	float drip = texture(tex_color, vec3((wpos.x + wpos.z) * 0.16, wpos.y * 0.025, 9.0)).a;
	float cave = roof * (1.0 - step(0.02, COLOR.a)) * smoothstep(0.36, 0.54, mix(drip, macro, smoothstep(0.5, 0.8, abs(gn.y))) + (0.5 - c.a) * 0.25);
	float wet = max(shore(wpos, macro), cave) * (1.0 - moss * 0.6);
	ALBEDO *= mix(1.0, 0.45, wet);
	ROUGHNESS = mix(rough, 0.16, wet);
	SPECULAR = mix(mix(0.35, 0.1, moss), 0.6, wet);
	NORMAL = normalize((VIEW_MATRIX * vec4(gn + n * 2.2 * (1.0 - moss * 0.6), 0.0)).xyz);
	RADIANCE = vec4(room(VIEW, NORMAL, INV_VIEW_MATRIX), roof);
}
"""

## Agua ate a etapa 7: a cor lisa da etapa 2, agora espelhando o ceu.
const RIVER := """
shader_type spatial;
render_mode specular_schlick_ggx, diffuse_burley;
void fragment() {
	float k = smoothstep(0.1, 0.42, COLOR.r);
	float fres = pow(1.0 - clamp(dot(normalize(VIEW), NORMAL), 0.0, 1.0), 4.0);
	ALBEDO = pow(mix(vec3(0.15, 0.33, 0.31), vec3(0.05, 0.15, 0.22), k), vec3(2.2));
	ALPHA = mix(mix(0.45, 0.76, k), 0.97, fres);
	ROUGHNESS = 0.08;
	SPECULAR = 0.5;
}
"""

const CODE := {"obras": BUILD, "terreno": TERRAIN, "pedras": ROCKS, "rio": RIVER}
