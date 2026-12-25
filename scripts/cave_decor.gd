class_name CaveDecor
extends RefCounted
## Decoracao da Caverna de Ametista, um ambiente por vez (C1 a C13).
## Objetos feitos para o jogo: qualidade boa, sem pesar (textura de 512).
## C2, a gruta solar: pedra clara onde a luz da claraboia encontra a agua, uma
## raiz grossa que a enquadra, estalactites nas paredes, pedras no pe delas e
## muito verde (o dono pediu uma decoracao rica).
## C1, o tunel de entrada: fenda natural que os mineradores alargaram. A pedra
## comeca cinza e seca na boca e vira ardosia molhada depois da primeira curva.
## Tudo encosta na rocha de verdade: a altura e a parede sao medidas na malha.

const DIR := "res://assets/cave/"
## Caminho dos pes em C1, da boca para a gruta solar (x, z).
const C1_PATH := [Vector2(0, 118), Vector2(6, 108), Vector2(-4, 98), Vector2(3, 88), Vector2(1, 77)]
## Os dois riscos paralelos no piso, ate sumirem no cascalho.
const SCRATCH := [Vector2(-3.2, 96.9), Vector2(-0.9, 93.4), Vector2(0.9, 90.9), Vector2(1.9, 89.5)]
const GRAVEL := Vector2(1.7, 89.7)  # onde os riscos somem
const LANTERN_FROM := Vector2(-1.0, 101.0)  # olhando em frente na primeira curva
const PROPS := [["c1_escora_a", Vector2(4.1, 111.2)], ["c1_escora_b", Vector2(5.5, 108.9)]]  # parede da direita
const WEDGE := Vector2(4.0, 106.0)  # parede da esquerda

const POOL := Vector2(-5, 64)  # lagoa da gruta solar (x, z)
const POOL_Y := 11.62
const FALL := Vector2(-11.2, 69.6)  # pe da cachoeira
const ROOM := Vector2(0, 62)  # meio da gruta solar

## Salas que vem depois de C3: [meio, meia largura, rocha, chao, molhado, quanto
## escurece o ar]. A pedra mistura os tons pela posicao, entao nao ha emenda.
const ZONES := [
	[Vector2(0, 12), Vector2(21, 23), Vector3(0.092, 0.084, 0.078), Vector3(0.116, 0.102, 0.086), 0.0, 0.13],  # ametistas
	[Vector2(54, 50), Vector2(21, 14), Vector3(0.128, 0.112, 0.096), Vector3(0.118, 0.104, 0.086), 0.0, 0.16],  # prisao
	[Vector2(62, 10), Vector2(15, 24), Vector3(0.138, 0.134, 0.116), Vector3(0.110, 0.100, 0.076), 0.35, 0.12],  # estalactites
	[Vector2(-60, 2), Vector2(18, 21), Vector3(0.072, 0.068, 0.066), Vector3(0.088, 0.080, 0.070), 0.0, 0.17],  # ninho
	[Vector2(-4, -45), Vector2(46, 29), Vector3(0.088, 0.106, 0.118), Vector3(0.122, 0.116, 0.096), 0.45, 0.08],  # lago e camara
	[Vector2(0, -112), Vector2(26, 34), Vector3(0.102, 0.092, 0.112), Vector3(0.122, 0.114, 0.116), 0.1, 0.12],  # santuario
]
const TUNNEL_ROCK := Vector3(0.112, 0.098, 0.084)  # C13: os tuneis
const TUNNEL_SOIL := Vector3(0.118, 0.100, 0.078)
## Pedra de C1 e C2, num material so (assim nao ha emenda entre os dois).
## C1: wet cresce para dentro. C2: pedra clara na margem sul da lagoa, molhado
## perto da cachoeira, musgo nas juntas dos degraus. Fora dos ambientes ja
## decorados a pedra volta a ser exatamente a de antes (old).
const ROCK := """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
uniform sampler2DArray tex_color : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2DArray tex_normal : hint_normal, repeat_enable, filter_linear_mipmap_anisotropic;
uniform vec2 scratch[4];
uniform vec2 rut[4];  // marcas de rodas (C3)
uniform vec3 crack[4];  // duas fendas escuras na rocha (a, b, a, b)
uniform vec4 zbox[6];
uniform vec3 zrock[6];
uniform vec3 zsoil[6];
uniform float zwet[6];
uniform vec3 path_rock;
uniform vec3 path_soil;
float crack_d(vec3 p, vec3 a, vec3 b) {
	vec3 d = b - a;
	return length(p - a - d * clamp(dot(p - a, d) / max(dot(d, d), 0.001), 0.0, 1.0));
}
uniform float lift = 1.0;  // pedra solta: um tom acima do chao
uniform vec3 tint = vec3(1.0);
uniform float soil_on = 1.0;  // 0 = formacao de pedra, sem terra em cima
varying vec3 wpos;
varying vec3 wnrm;
""" + RiverProps.CAUSTIC + """
void vertex() {
	COLOR.rgb = pow(COLOR.rgb, vec3(2.2));
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wnrm = MODEL_NORMAL_MATRIX * NORMAL;
}
float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
void fragment() {
	vec3 flat_n = normalize(cross(dFdx(VERTEX), dFdy(VERTEX)));
	flat_n *= sign(dot(flat_n, VIEW));
	vec3 p = wpos;
	// quanto de cada ambiente vale neste ponto
	float k1 = smoothstep(79.0, 90.0, p.z) * (1.0 - smoothstep(12.0, 16.0, abs(p.x)));
	float mine = smoothstep(-17.0, -23.0, p.x) * smoothstep(19.0, 30.0, p.z) * smoothstep(80.0, 73.0, p.z);
	float k3 = (1.0 - k1) * mine;
	float k2 = (1.0 - k1) * (1.0 - mine) * (1.0 - smoothstep(0.97, 1.17, length(vec2(p.x / 21.5, (p.z - 62.0) / 23.5))));
	float k4 = clamp(1.0 - k1 - k2 - k3, 0.0, 1.0);  // as outras salas e os tuneis
	vec3 n = normalize((INV_VIEW_MATRIX * vec4(normalize(mix(NORMAL, flat_n, 0.45)), 0.0)).xyz);
	vec3 w = pow(abs(n), vec3(5.0));
	w /= w.x + w.y + w.z;
	// pedra: a mesma foto em duas escalas, projetada pelos tres lados
	vec3 big = w.x * texture(tex_color, vec3(p.z * 0.21, -p.y * 0.21, 9.0)).rgb + w.y * texture(tex_color, vec3(p.xz * 0.21, 9.0)).rgb + w.z * texture(tex_color, vec3(p.x * 0.21, -p.y * 0.21, 9.0)).rgb;
	vec3 fine = w.x * texture(tex_color, vec3(p.z * 0.83, -p.y * 0.83, 9.0)).rgb + w.y * texture(tex_color, vec3(p.xz * 0.83, 9.0)).rgb + w.z * texture(tex_color, vec3(p.x * 0.83, -p.y * 0.83, 9.0)).rgb;
	vec3 tx = texture(tex_normal, vec3(p.z * 0.21, -p.y * 0.21, 9.0)).rgb;
	vec3 ty = texture(tex_normal, vec3(p.xz * 0.21, 9.0)).rgb;
	vec3 tz = texture(tex_normal, vec3(p.x * 0.21, -p.y * 0.21, 9.0)).rgb;
	vec3 relief = w.x * vec3(0.0, tx.g - 0.5, tx.r - 0.5) + w.y * vec3(ty.r - 0.5, 0.0, 0.5 - ty.g) + w.z * vec3(tz.r - 0.5, tz.g - 0.5, 0.0);
	float t = mix(lum(big), lum(fine), 0.4) / 0.221;
	t = clamp(mix(1.0, t, 1.25), 0.25, 1.9);
	float blot = texture(tex_color, vec3((p.xz + vec2(p.y * 0.73, p.y * 1.19)) * 0.047, 0.0)).a;
	float streak = (w.x * texture(tex_color, vec3(p.z * 0.36, p.y * 0.045, 3.0)).a + w.z * texture(tex_color, vec3(p.x * 0.36, p.y * 0.045, 3.0)).a) / max(w.x + w.z, 0.001);
	float ground_k = smoothstep(0.74, 0.9, n.y) * soil_on;
	float dirt = lum(texture(tex_color, vec3(p.xz * 0.37, 1.0)).rgb) / 0.172;
	float grit = lum(texture(tex_color, vec3(p.xz * 0.6, 3.0)).rgb) / 0.176;
	float soil_t = mix(dirt, grit, smoothstep(0.45, 0.7, blot) * 0.6);

	// ---- C1
	float wet = smoothstep(104.0, 92.0, p.z + (blot - 0.5) * 13.0);
	float drip = clamp(smoothstep(0.52, 0.7, streak) * (1.0 - ground_k) * smoothstep(109.0, 99.0, p.z) + wet, 0.0, 1.0);
	vec3 rock1 = mix(vec3(0.160, 0.142, 0.120), vec3(0.070, 0.090, 0.114), wet) * t;
	rock1 *= mix(1.0, 0.55, clamp(drip - wet, 0.0, 1.0));  // escorridos antes da ardosia
	vec3 soil1 = mix(vec3(0.180, 0.150, 0.110), vec3(0.072, 0.080, 0.088), wet) * soil_t;

	// ---- C2
	float splash = smoothstep(9.0, 2.5, distance(p.xz, vec2(-11.2, 69.6)) + (blot - 0.5) * 4.0);
	float rim = length(vec2((p.x + 5.0) / 1.25, p.z - 64.0));
	vec3 rock2 = mix(vec3(0.150, 0.136, 0.098), vec3(0.052, 0.068, 0.070), splash) * t;
	vec3 soil2 = mix(vec3(0.150, 0.124, 0.082), vec3(0.066, 0.064, 0.052), splash) * soil_t;
	float pale = smoothstep(8.4, 6.8, rim + (blot - 0.5) * 2.0) * smoothstep(65.5, 60.0, p.z) * ground_k;
	soil2 = mix(soil2, vec3(0.245, 0.220, 0.160) * mix(t, soil_t, 0.5), pale);
	float under = smoothstep(11.66, 11.45, p.y) * step(rim, 9.0);
	soil2 = mix(soil2, vec3(0.055, 0.075, 0.050) * soil_t, under);
	// musgo so nas juntas: onde os dois degraus encostam no chao e entre si
	float joint = max(1.0 - smoothstep(0.15, 1.1, abs(distance(p.xz, vec2(-13.0, 73.0)) - 5.5)), 1.0 - smoothstep(0.1, 0.8, abs(distance(p.xz, vec2(-15.0, 76.0)) - 3.8)));
	float moss = max(joint, splash * 0.45 * ground_k) * smoothstep(15.5, 13.5, p.y) * smoothstep(0.40, 0.62, blot + (0.22 - lum(fine)) * 1.6) * k2;

	// ---- C3: rocha seca em camadas, po claro na triagem, vala umida
	float strata = texture(tex_color, vec3((p.x + p.z) * 0.08, p.y * 0.19, 0.0)).a;
	vec2 va = vec2(-73.0, 58.0);
	vec2 vb = vec2(-68.0, 48.0);
	vec2 vc = vec2(-66.0, 39.0);
	float dv = min(length(p.xz - va - (vb - va) * clamp(dot(p.xz - va, vb - va) / dot(vb - va, vb - va), 0.0, 1.0)),
		length(p.xz - vb - (vc - vb) * clamp(dot(p.xz - vb, vc - vb) / dot(vc - vb, vc - vb), 0.0, 1.0)));
	float damp = smoothstep(4.6, 2.6, dv + (blot - 0.5) * 2.4) * step(p.y, 10.0);
	float work = smoothstep(16.0, 6.0, distance(p.xz, vec2(-49.0, 57.0)) + (blot - 0.5) * 8.0);
	vec3 rock3 = vec3(0.150, 0.116, 0.082) * t * mix(0.84, 1.10, smoothstep(0.36, 0.66, strata)) * mix(0.82, 1.14, blot);
	vec3 soil3 = mix(vec3(0.140, 0.108, 0.074), vec3(0.285, 0.240, 0.170), work) * mix(soil_t, 1.0, work * 0.45);
	rock3 = mix(rock3, rock3 * vec3(0.34, 0.38, 0.40), damp);
	soil3 = mix(soil3, vec3(0.052, 0.046, 0.036) * soil_t, damp);
	soil3 *= mix(1.0, 0.6, smoothstep(7.4, 5.8, p.y));  // fundo da vala
	float vd = min(crack_d(p, crack[0], crack[1]), crack_d(p, crack[2], crack[3])) + (blot - 0.5) * 1.5;
	float host = smoothstep(1.7, 0.5, vd) * (1.0 - ground_k);  // rocha escura de onde brotam os cristais

	// ---- as outras salas: tons pela posicao; fora delas, tunel
	vec3 zr = vec3(0.0);
	vec3 zs = vec3(0.0);
	float zw = 0.0;
	float zt = 0.0;
	for (int i = 0; i < 6; i++) {
		float q = 1.0 - smoothstep(0.84, 1.2, length((p.xz - zbox[i].xy) / zbox[i].zw) + (blot - 0.5) * 0.1);
		zr += zrock[i] * q;
		zs += zsoil[i] * q;
		zw += zwet[i] * q;
		zt += q;
	}
	float rest = max(1.0 - zt, 0.0);
	float share = max(zt + rest, 0.001);
	float low_w = smoothstep(0.5, -0.3, p.y);  // abaixo da linha d'agua
	float wet4 = max(zw / share * smoothstep(0.35, 0.75, blot + zw * 0.4 / share), low_w);
	vec3 rock4 = (zr + path_rock * rest) / share * t * mix(0.86, 1.10, smoothstep(0.36, 0.66, strata)) * mix(0.84, 1.14, blot);
	vec3 soil4 = (zs + path_soil * rest) / share * soil_t;
	rock4 = mix(rock4, rock4 * 0.6, wet4);
	soil4 = mix(soil4, soil4 * 0.55, wet4);

	vec3 rock = rock1 * k1 + rock2 * k2 + rock3 * k3 + rock4 * k4;
	vec3 soil = soil1 * k1 + soil2 * k2 + soil3 * k3 + soil4 * k4;
	vec3 c = mix(rock, soil, ground_k);
	c = mix(c, vec3(0.040, 0.070, 0.018) * soil_t * 1.2, moss);
	// dois riscos paralelos, de algo pesado arrastado (C1)
	float far = 99.0;
	float along = 0.0;
	float walked = 0.0;
	for (int i = 0; i < 3; i++) {
		vec2 a = scratch[i];
		vec2 d = scratch[i + 1] - a;
		float len = length(d);
		float h = clamp(dot(p.xz - a, d) / (len * len), 0.0, 1.0);
		float dist = length(p.xz - a - d * h);
		if (dist < far) {
			far = dist;
			along = walked + h * len;
		}
		walked += len;
	}
	float shake = (lum(fine) - 0.22) * 0.09 + sin(along * 4.3) * 0.012;
	float line = abs(far - 0.34 + shake);
	float on = ground_k * smoothstep(0.0, 1.2, along) * (1.0 - smoothstep(walked - 0.9, walked - 0.1, along));
	float gaps = smoothstep(0.1, 0.19, lum(fine));
	float groove = (1.0 - smoothstep(0.012, 0.038, line)) * on * gaps;
	float lip = (1.0 - smoothstep(0.008, 0.028, abs(far - 0.39 + shake))) * on * gaps;
	c = mix(c, c * 0.34, groove);
	c = mix(c, c * 1.4 + 0.012, lip);
	// marcas de rodas no po: param de repente
	float rfar = 99.0;
	float ralong = 0.0;
	float rlen = 0.0;
	for (int i = 0; i < 3; i++) {
		vec2 a = rut[i];
		vec2 d = rut[i + 1] - a;
		float len = length(d);
		float h = clamp(dot(p.xz - a, d) / (len * len), 0.0, 1.0);
		float dist = length(p.xz - a - d * h);
		if (dist < rfar) {
			rfar = dist;
			ralong = rlen + h * len;
		}
		rlen += len;
	}
	float ron = ground_k * k3 * smoothstep(0.5, 3.0, ralong) * step(ralong, rlen - 0.02);
	float wheel = abs(rfar - 0.445 + (lum(fine) - 0.22) * 0.07 + sin(ralong * 2.1) * 0.025);
	ron *= smoothstep(0.08, 0.2, lum(fine));
	c = mix(c, c * 0.62, (1.0 - smoothstep(0.02, 0.07, wheel)) * ron);
	c = mix(c, c * 1.18, (smoothstep(0.07, 0.09, wheel) - smoothstep(0.1, 0.14, wheel)) * ron);
	// o veio: pedra escura cortada por fios violeta
	c = mix(c, c * 0.55, host);
	c *= mix(1.0, 0.72, smoothstep(0.3, -0.6, n.y));  // teto
	c *= mix(mix(0.74, 1.18, smoothstep(0.36, 0.70, streak)), 1.0, soil_on);  // calcario escorrido
	ALBEDO = c * lift * tint;
	vec3 bumped = normalize(n + relief * mix(1.9, 0.3, ground_k));
	NORMAL = normalize((VIEW_MATRIX * vec4(bumped, 0.0)).xyz);
	float shine = drip * k1 + max(splash, under) * k2 + damp * k3 + wet4 * k4;
	ROUGHNESS = mix(0.96, mix(0.46, 0.76, ground_k) + 0.2 * (1.0 - blot), shine);
	SPECULAR = mix(0.08, mix(0.34, 0.18, ground_k), shine);
	RADIANCE = vec4(0.012, 0.015, 0.018, 1.0);  // debaixo da pedra nao ha ceu
	// o reflexo frio da agua tremendo nas paredes em volta da lagoa
	float near = k2 * smoothstep(20.0, 9.0, distance(p.xz, vec2(-5.0, 64.0))) * (1.0 - ground_k) * smoothstep(23.0, 15.0, p.y) * smoothstep(6.5, 9.0, distance(p.xz, vec2(-13.0, 73.0)));
	if (near > 0.01) {
		EMISSION = vec3(0.005, 0.016, 0.022) * caustic(vec2(p.x + p.z, p.y * 1.6) * 0.75) * near;
	}
}
"""

## Agua da lagoa: escura, com o reflexo frio e os aneis da queda.
const WATER := """
shader_type spatial;
render_mode blend_mix, cull_disabled, specular_schlick_ggx;
uniform vec2 fall;
uniform float bright = 1.0;  // quanto ceu a agua reflete
varying vec3 wpos;
void vertex() { wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
float wave(vec2 p) {
	float d = length(p - fall);
	float t = TIME;
	return (sin(p.x * 1.7 + t * 1.3) * sin(p.y * 2.3 - t * 0.9) + 0.5 * sin((p.x + p.y) * 3.1 + t * 2.0)) * 0.35 + sin(d * 7.0 - t * 5.0) * exp(-d * 0.4);
}
void fragment() {
	vec2 p = wpos.xz;
	float h = wave(p);
	float amp = 0.25 + 0.45 * bright;
	vec3 n = normalize(vec3((h - wave(p + vec2(0.08, 0.0))) * amp, 1.0, (h - wave(p + vec2(0.0, 0.08))) * amp));
	NORMAL = normalize((VIEW_MATRIX * vec4(n, 0.0)).xyz);
	float fres = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 2.5);
	float foam = clamp(smoothstep(3.2, 0.8, length(p - fall)) * (0.55 + 0.45 * sin(h * 7.0)), 0.0, 1.0);
	ALBEDO = mix(vec3(0.006, 0.050, 0.055) * (0.35 + 0.65 * bright), vec3(0.50, 0.66, 0.70), foam);
	ROUGHNESS = 0.07;
	SPECULAR = 0.6;
	RADIANCE = vec4(mix(vec3(0.02, 0.06, 0.08), vec3(0.16, 0.28, 0.38), fres) * bright, 1.0);
	ALPHA = clamp(0.58 + fres * 0.3 + foam, 0.0, 0.96);
}
"""

## Cachoeira: fios de espuma correndo, bordas desfeitas.
const CASCADE := """
shader_type spatial;
render_mode blend_mix, cull_disabled, depth_draw_never, specular_disabled;
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float noise(vec2 p) {
	vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void vertex() {
	VERTEX.z += sin(UV.x * 3.14159) * 0.45 + sin(UV.y * 23.0 - TIME * 5.0 + UV.x * 9.0) * 0.05;
}
void fragment() {
	float a = noise(vec2(UV.x * 13.0, UV.y * 7.0 - TIME * 2.6));
	float b = noise(vec2(UV.x * 31.0 + 4.0, UV.y * 15.0 - TIME * 4.1));
	float foam = smoothstep(0.45, 0.95, a * 0.65 + b * 0.45);
	float edge = smoothstep(0.0, 0.28, UV.x + (a - 0.5) * 0.3) * smoothstep(1.0, 0.72, UV.x + (a - 0.5) * 0.3);
	float low = smoothstep(0.86, 1.0, UV.y);
	ALBEDO = mix(vec3(0.16, 0.32, 0.38), vec3(0.82, 0.90, 0.93), clamp(foam + low, 0.0, 1.0));
	EMISSION = ALBEDO * 0.07;
	ALPHA = edge * clamp(0.22 + foam * 0.65 + low * 0.5, 0.0, 0.92);
	ROUGHNESS = 0.4;
}
"""

## Madeira da mina: a mesma textura das construcoes, com sombra por face (ali
## nao ha sol), frestas entre as tabuas e po claro por cima.
const TIMBER := """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
""" + MapMaterials.COMMON + """
varying flat float layer;
varying vec3 wpos;
varying vec3 wn;
void vertex() {
	layer = floor(COLOR.a * 10.0 + 0.5);
	COLOR.rgb = pow(COLOR.rgb, vec3(2.2));
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wn = normalize(MODEL_NORMAL_MATRIX * NORMAL);
}
void fragment() {
	vec4 c = texture(tex_color, vec3(UV, layer));
	vec3 n = texture(tex_normal, vec3(UV, layer)).rgb;
	float big = texture(tex_color, vec3(UV * 0.11 + wpos.xz * 0.037, layer)).a;
	float board = fract(sin(floor(UV.y * 5.0) * 91.7 + floor(wpos.x * 0.4 + wpos.z * 0.4)) * 4375.3);
	float seam = step(fract(UV.y * 5.0), 0.07) * step(0.9, wn.y);
	vec3 col = c.rgb * COLOR.rgb * 4.4 * mix(0.6, 1.3, big) * mix(0.78, 1.18, board);
	col *= 0.6 + 0.75 * clamp(dot(wn, normalize(vec3(0.55, 0.72, 0.42))), 0.0, 1.0) + 0.15 * abs(wn.x);
	col = mix(col, vec3(0.19, 0.155, 0.105), smoothstep(0.8, 0.95, wn.y) * smoothstep(0.35, 0.8, big) * 0.5);
	ALBEDO = col * (1.0 - seam * 0.75);
	NORMAL_MAP = vec3(n.rg, 1.0);
	NORMAL_MAP_DEPTH = 1.4;
	ROUGHNESS = n.b;
	SPECULAR = 0.2;
	RADIANCE = vec4(0.012, 0.012, 0.012, 1.0);
}
"""

## Cristal de ametista: cada face com o seu tom, escuro no pe.
const CRYSTAL := """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
varying vec3 wn;
varying float tall;
void vertex() {
	wn = MODEL_NORMAL_MATRIX * NORMAL;
	tall = COLOR.r;  // 0 no pe de cada cristal, 1 na ponta
}
void fragment() {
	float face = clamp(dot(normalize(wn), normalize(vec3(0.55, 0.55, -0.62))), 0.0, 1.0);
	vec3 col = mix(vec3(0.022, 0.014, 0.062), vec3(0.18, 0.13, 0.40), face * face);
	col *= mix(0.45, 1.35, smoothstep(0.1, 1.0, tall));
	ALBEDO = col;
	ROUGHNESS = 0.08;
	SPECULAR = 0.8;
	EMISSION = col * 0.10;
	RADIANCE = vec4(0.05, 0.05, 0.09, 1.0);
}
"""

## Linha de luz fraca que anda devagar (C5; o mesmo compasso volta em C9).
const PULSE := """
shader_type spatial;
render_mode unshaded, blend_add, depth_draw_never, cull_disabled;
uniform vec3 tint : source_color = vec3(0.55, 0.3, 0.95);
void fragment() {
	float wave = pow(0.5 + 0.5 * sin((UV.x * 1.6 - TIME / 2.4) * 6.2831), 6.0);
	float edge = 1.0 - abs(UV.y * 2.0 - 1.0);
	ALBEDO = tint * (0.16 + 0.75 * wave) * edge;
}
"""

## Alvenaria e ferro das celas: blocos talhados com junta, ferro enferrujado.
const MASONRY := """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
uniform vec3 arena = vec3(0.0, -99.0, 0.0);  // veios de ametista nas juntas
varying vec3 wp;
varying vec3 wn;
void vertex() {
	wp = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wn = MODEL_NORMAL_MATRIX * NORMAL;
}
float hash(vec3 p) { return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float noise(vec3 p) {
	vec3 i = floor(p);
	vec3 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
		mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
void fragment() {
	float grit = noise(wp * 9.0) * 0.6 + noise(wp * 31.0) * 0.4;
	if (COLOR.a > 0.9) {
		float rust = smoothstep(0.45, 0.85, noise(wp * 4.0) * 0.7 + grit * 0.3);
		ALBEDO = mix(vec3(0.038, 0.035, 0.032), vec3(0.072, 0.040, 0.024), rust) * (0.75 + 0.5 * grit);
		METALLIC = 0.6 * (1.0 - rust);
		ROUGHNESS = mix(0.45, 0.85, rust);
		SPECULAR = 0.5;
	} else if (COLOR.a > 0.55 && COLOR.a < 0.65) {
		vec3 n = abs(normalize(wn));
		float u = n.x > n.z ? wp.z : wp.x;
		float plank = floor(u / 0.24);
		float seam = step(fract(u / 0.24), 0.07);
		float fiber = noise(vec3(u * 22.0, wp.y * 1.4, plank));
		ALBEDO = vec3(0.062, 0.036, 0.020) * (0.55 + 0.9 * fiber) * (0.75 + 0.5 * hash(vec3(plank, 2.0, 1.0))) * (1.0 - 0.75 * seam);
		ROUGHNESS = 0.8;
		SPECULAR = 0.15;
	} else {
		vec3 n = abs(normalize(wn));
		bool flat_top = n.y > 0.6;
		float u = flat_top ? wp.x : (n.x > n.z ? wp.z : wp.x);
		float v = flat_top ? wp.z / 2.4 : wp.y;
		float row = floor(v / 0.38 + noise(wp * 1.3) * 0.12);
		float col = u / (flat_top ? 1.05 : 0.62) + mod(row, 2.0) * 0.5 + noise(wp * 2.1) * 0.1;
		float fy = fract(v / 0.38 + noise(wp * 1.3) * 0.12);
		float fx = fract(col);
		float joint = 1.0 - smoothstep(0.0, 0.09, min(min(fy, 1.0 - fy), min(fx, 1.0 - fx) * 1.6));
		float tone = 0.7 + 0.6 * hash(vec3(floor(col), row, 3.0));
		vec3 stone = vec3(0.105, 0.092, 0.078) * tone * (0.6 + 0.8 * grit);
		ALBEDO = mix(stone, stone * 0.35, joint);
		float inlay = joint * smoothstep(0.56, 0.72, noise(wp * 0.55)) * (flat_top ? 1.0 : 0.0) * (1.0 - smoothstep(13.0, 15.0, length(wp.xz - arena.xz)));
		ALBEDO = mix(ALBEDO, vec3(0.10, 0.058, 0.17), inlay * 0.55);
		ROUGHNESS = 0.95 - 0.6 * inlay;
		SPECULAR = 0.1;
	}
}
"""

## Lago: azul-petroleo no fundo, turquesa sobre a pedra rasa (fundura na cor).
const DEEP_WATER := """
shader_type spatial;
render_mode blend_mix, cull_disabled, specular_schlick_ggx;
varying vec3 wpos;
void vertex() { wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
float wave(vec2 p) {
	float t = TIME * 0.7;
	return (sin(p.x * 1.1 + t * 1.3) * sin(p.y * 1.5 - t * 0.9) + 0.5 * sin((p.x + p.y) * 2.3 + t * 2.0) + 0.3 * sin((p.x * 0.7 - p.y) * 4.1 - t * 2.4)) * 0.3;
}
void fragment() {
	vec2 p = wpos.xz;
	float h = wave(p);
	vec3 n = normalize(vec3((h - wave(p + vec2(0.1, 0.0))) * 0.22, 1.0, (h - wave(p + vec2(0.0, 0.1))) * 0.22));
	NORMAL = normalize((VIEW_MATRIX * vec4(n, 0.0)).xyz);
	float fres = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 2.5);
	float deep = smoothstep(0.04, 0.75, COLOR.r);
	ALBEDO = mix(vec3(0.035, 0.22, 0.20), vec3(0.003, 0.022, 0.042), deep);
	EMISSION = mix(vec3(0.008, 0.050, 0.046), vec3(0.000, 0.004, 0.010), deep);
	ROUGHNESS = 0.06;
	SPECULAR = 0.6;
	RADIANCE = vec4(mix(vec3(0.01, 0.04, 0.06), vec3(0.12, 0.23, 0.33), fres), 1.0);
	ALPHA = clamp(mix(0.34, 0.9, deep) + fres * 0.3, 0.0, 0.96);
}
"""

## Pulso que corre pelos fios dos coletores em intervalos irregulares.
const NET := """
shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, cull_disabled;
float hash(float n) { return fract(sin(n * 91.7) * 4375.3); }
void fragment() {
	float phase = TIME * 0.42 - UV.x * 0.16;
	float cell = floor(phase);
	float wave = step(0.5, hash(cell)) * pow(sin(fract(phase) * 3.14159), 24.0);
	ALBEDO = mix(vec3(0.17, 0.13, 0.20), vec3(0.62, 0.40, 1.0), wave);
	ALPHA = 0.75 + 0.25 * wave;
}
"""

## Relevo gasto talhado na pedra: o simbolo do estandarte (C12).
const RELIEF := """
shader_type spatial;
render_mode diffuse_burley, specular_disabled;
uniform sampler2D mark : filter_linear_mipmap;
float shape(vec2 uv) { vec3 c = texture(mark, uv).rgb; return smoothstep(0.30, 0.5, c.g); }
float hash(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
void fragment() {
	float m = shape(UV);
	float light = m - shape(UV + vec2(0.012, 0.008));
	float shade = m - shape(UV - vec2(0.012, 0.008));
	float worn = 0.75 + 0.5 * hash(floor(UV * vec2(34.0, 56.0)));
	vec3 stone = vec3(0.125, 0.11, 0.095) * worn;
	ALBEDO = stone * (1.0 + 0.25 * m) + vec3(0.14) * max(light, 0.0) * worn - stone * 0.7 * max(shade, 0.0);
	ROUGHNESS = 1.0;
	ALPHA = 1.0;
}
"""

## Samambaia e folhas soltas: cor por vertice, os dois lados, um balanco leve.
const LEAF := """
shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_disabled;
void vertex() {
	vec3 o = MODEL_MATRIX[3].xyz;
	float tip = length(VERTEX.xz);
	VERTEX.y += sin(TIME * 1.1 + o.x * 2.1 + o.z * 1.3) * 0.018 * tip;
}
void fragment() {
	if (!FRONT_FACING) { NORMAL = -NORMAL; }
	ALBEDO = pow(COLOR.rgb, vec3(2.2));
	BACKLIGHT = ALBEDO * 0.45;
	ROUGHNESS = 1.0;
}
"""

var v: Caverna
var tris := PackedVector3Array()  # malha da rocha do ambiente
var cells := {}  # quadrado de 2 m -> triangulos
var stone: ShaderMaterial
var loose: ShaderMaterial
var rock_mats: Array[ShaderMaterial] = []  # recebem fendas e marcas no fim
var groups := {}  # o que muda com a historia: nome -> no (ver set_state)
var cracks := PackedVector3Array([Vector3(0, -99, 0), Vector3(0, -99, 0), Vector3(0, -99, 0), Vector3(0, -99, 0)])
var rock_base: ShaderMaterial  # calcario das formacoes


func _init(cave: Caverna) -> void:
	v = cave
	_materials()
	_c1()
	_c2()
	_c3()
	_c4()
	_c5()
	_c6()
	_c7()
	_c8()
	_c10()
	_c9()
	_c11()
	_c12()
	_c13()
	set_state(0)
	for m in rock_mats:
		m.set_shader_parameter("crack", cracks)
		m.set_shader_parameter("rut", PackedVector2Array(RUTS))


## A pedra nova vai para os dois ambientes e para os vizinhos que encostam
## neles; longe dali ela desenha a pedra antiga.
func _materials() -> void:
	var sh := Shader.new()
	sh.code = ROCK
	stone = ShaderMaterial.new()
	stone.shader = sh
	stone.set_shader_parameter("tex_color", load(MapMaterials.DIR + "map_color.webp"))
	stone.set_shader_parameter("tex_normal", load(MapMaterials.DIR + "map_normal.webp"))
	stone.set_shader_parameter("scratch", PackedVector2Array(SCRATCH))
	loose = stone.duplicate() as ShaderMaterial
	loose.set_shader_parameter("lift", 1.6)
	var boxes := PackedVector4Array()
	var zr := PackedVector3Array()
	var zs := PackedVector3Array()
	var zw := PackedFloat32Array()
	for z: Array in ZONES:
		boxes.append(Vector4(z[0].x, z[0].y, z[1].x, z[1].y))
		zr.append(z[2])
		zs.append(z[3])
		zw.append(z[4])
	for m: ShaderMaterial in [stone, loose]:
		m.set_shader_parameter("zbox", boxes)
		m.set_shader_parameter("zrock", zr)
		m.set_shader_parameter("zsoil", zs)
		m.set_shader_parameter("zwet", zw)
		m.set_shader_parameter("path_rock", TUNNEL_ROCK)
		m.set_shader_parameter("path_soil", TUNNEL_SOIL)
		rock_mats.append(m)
	for i in Caverna.REGIONS.size():
		(v.pieces[i][0] as MeshInstance3D).material_override = stone


## Guarda os triangulos de um pedaco de rocha para medir chao e parede.
func _survey(rock: MeshInstance3D) -> void:
	tris = rock.mesh.get_faces()
	cells.clear()
	for i in range(0, tris.size(), 3):
		var lo := tris[i].min(tris[i + 1]).min(tris[i + 2])
		var hi := tris[i].max(tris[i + 1]).max(tris[i + 2])
		for x in range(floori(lo.x / 2.0), floori(hi.x / 2.0) + 1):
			for z in range(floori(lo.z / 2.0), floori(hi.z / 2.0) + 1):
				var key := Vector2i(x, z)
				if not cells.has(key):
					cells[key] = PackedInt32Array()
				cells[key].append(i)


## Primeiro ponto da rocha na direcao pedida (ou o fim do alcance).
func hit(from: Vector3, dir: Vector3, reach := 9.0) -> Vector3:
	var best := reach
	var seen := {}
	var steps := ceili(Vector2(dir.x, dir.z).length() * reach)
	for k in steps + 1:
		var q := from + dir * reach * (float(k) / maxi(steps, 1))
		var key := Vector2i(floori(q.x / 2.0), floori(q.z / 2.0))
		if seen.has(key):
			continue
		seen[key] = true
		for i: int in cells.get(key, PackedInt32Array()):
			var at: Variant = Geometry3D.ray_intersects_triangle(from, dir, tris[i], tris[i + 1], tris[i + 2])
			if at != null:
				best = minf(best, from.distance_to(at))
	return from + dir * best


func floor_at(x: float, z: float) -> float:
	var y := v.ground(x, z) + 1.6
	return hit(Vector3(x, y, z), Vector3.DOWN, 4.0).y


## Lado do caminho em que o ponto esta: direcao horizontal para a parede.
func _side(p: Vector2, right: bool) -> Vector3:
	var best := 1e9
	var d := Vector2.DOWN
	for i in C1_PATH.size() - 1:
		var near := Geometry2D.get_closest_point_to_segment(p, C1_PATH[i], C1_PATH[i + 1])
		if p.distance_to(near) < best:
			best = p.distance_to(near)
			d = (C1_PATH[i + 1] - C1_PATH[i]).normalized()
	var r := Vector3(-d.y, 0.0, d.x)
	return r if right else -r


## Pe da parede: onde ela esta a "h" metros do chao, saindo do caminho.
func wall(p: Vector2, out: Vector3, h: float) -> Vector3:
	return hit(Vector3(p.x, floor_at(p.x, p.y) + h, p.y), out)


func _put(name: String, at: Transform3D, bit: int, alias := "") -> Node3D:
	var o := (load(DIR + name + ".glb") as PackedScene).instantiate() as Node3D
	o.name = name if alias.is_empty() else alias
	o.transform = at
	v.add_child(o)
	v.pieces.append([o, bit])
	for m: GeometryInstance3D in K1Decor._meshes(o):
		m.material_override = K1Decor._dress((m as MeshInstance3D).mesh.surface_get_material(0))
	return o


func _light(at: Vector3, color: Color, energy: float, reach: float, bit: int) -> void:
	var o := OmniLight3D.new()
	o.position = at
	o.light_color = color
	o.light_energy = energy
	o.omni_range = reach
	o.omni_attenuation = 0.9
	o.shadow_enabled = false
	v.add_child(o)
	v.pieces.append([o, bit])


# ------------------------------------------------------------------ C1

func _c1() -> void:
	_survey(v.pieces[0][0] as MeshInstance3D)
	# duas escoras tortas, do chao ate encostar na parede
	for e: Array in PROPS:
		var p: Vector2 = e[1]
		var out := _side(p, true)
		var foot := wall(p, out, 0.35) - out * 0.8
		foot.y = floor_at(foot.x, foot.z) - 0.02
		var head := wall(p, out, 3.5) - out * 0.03
		var up := (head - foot).normalized()
		var x := (out - up * out.dot(up)).normalized()  # a mao-francesa vai para a parede
		var size := clampf(foot.distance_to(head) / 3.3, 0.85, 1.2)
		_put(e[0], Transform3D(Basis(x, up * size, x.cross(up)), foot), 1)
		v._solid_round(foot + out * 0.15, 0.24, 2.6)
	# cunha largada ao pe da outra parede
	var out := _side(WEDGE, false)
	var at := wall(WEDGE, out, 0.3) - out * 0.42
	at.y = floor_at(at.x, at.z) + 0.005
	var lay := Basis(Vector3.UP, atan2(out.x, out.z) + 0.55) * Basis(Vector3.RIGHT, 0.08)
	_put("c1_cunha", Transform3D(lay.scaled_local(Vector3.ONE * 1.45), at), 1)
	_lantern()
	_stones(at)
	# claridade da abertura
	_light(Vector3(0.2, 17.0, 119.6), Color(0.80, 0.88, 1.0), 1.35, 19.0, 1)


func _lantern() -> void:
	var dir := Vector3(-0.7, 0.0, -0.714).normalized()
	var spot := wall(LANTERN_FROM, dir, 1.95)
	var at := spot - dir * 0.02
	var turn := Basis(Vector3.UP, atan2(-dir.x, -dir.z))  # +Z sai da parede
	var o := _put("c1_lanterna", Transform3D(turn, at), 1)
	_glass(o)
	_light(at + turn * Vector3(0, -0.02, 0.45), Color(1.0, 0.62, 0.28), 1.15, 7.5, 1)


## O miolo aceso do lampiao.
func _glass(o: Node3D) -> void:
	var glass := MeshInstance3D.new()
	var c := CylinderMesh.new()
	c.top_radius = 0.104
	c.bottom_radius = 0.104
	c.height = 0.228
	c.radial_segments = 4
	c.rings = 1
	c.cap_top = false
	c.cap_bottom = false
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = Color(1.0, 0.64, 0.24)
	c.material = mat
	glass.mesh = c
	glass.position = Vector3(0, -0.019, 0.235)
	glass.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	o.add_child(glass)

## Pedra solta: cascalho onde os riscos somem, lascas na cunha e entulho no pe
## das paredes (menos nos primeiros metros). Tudo em um desenho so.
func _stones(wedge_at: Vector3) -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 1201
	var list: Array = []  # [posicao, raio]
	var along := (SCRATCH[3] - SCRATCH[1]).normalized() as Vector2
	for i in 340:
		var u := rng.randfn(0.0, 0.5)
		var w := rng.randfn(0.0, 0.27)
		var p := GRAVEL + along * u + Vector2(-along.y, along.x) * w
		var r := rng.randf_range(0.03, 0.07) * (1.0 if i % 9 else 1.7) * clampf(1.3 - absf(u) * 0.45, 0.45, 1.0)
		list.append([Vector3(p.x, floor_at(p.x, p.y) + r * 0.22, p.y), r])
	for i in 9:
		var p := Vector2(wedge_at.x, wedge_at.z) + Vector2.from_angle(rng.randf() * TAU) * rng.randf_range(0.38, 0.75)
		var r := rng.randf_range(0.02, 0.05)
		list.append([Vector3(p.x, floor_at(p.x, p.y) + r * 0.25, p.y), r])
	for i in C1_PATH.size() - 1:
		var a: Vector2 = C1_PATH[i]
		var b: Vector2 = C1_PATH[i + 1]
		var n := int(a.distance_to(b) / 0.85)
		for k in n:
			var p := a.lerp(b, (k + rng.randf()) / n)
			for right: bool in [false, true]:
				if p.y > 112.0 or p.y < 80.0 or rng.randf() < 0.35:
					continue
				var out := _side(p, right)
				var foot := wall(p, out, 0.25) - out * rng.randf_range(0.05, 0.35)
				var r := rng.randf_range(0.06, 0.17)
				list.append([Vector3(foot.x, floor_at(foot.x, foot.z) + r * 0.2, foot.z), r])
				for j in 3:
					var q := foot - out * rng.randf_range(0.1, 0.5) + out.cross(Vector3.UP) * rng.randf_range(-0.45, 0.45)
					var s := rng.randf_range(0.025, 0.06)
					list.append([Vector3(q.x, floor_at(q.x, q.z) + s * 0.25, q.z), s])
	_scatter("c1_pedras", _pebble(), list.map(func(e): return _rock_at(rng, e[0], e[1])), loose, 45.0, 1)


## Pedrinha de 20 faces e raio 1, com as quinas amaciadas.
func _pebble() -> ArrayMesh:
	var f := (1.0 + sqrt(5.0)) / 2.0
	var pts: Array[Vector3] = []
	for q: Array in [[-1, f, 0], [1, f, 0], [-1, -f, 0], [1, -f, 0], [0, -1, f], [0, 1, f], [0, -1, -f], [0, 1, -f], [f, 0, -1], [f, 0, 1], [-f, 0, -1], [-f, 0, 1]]:
		var k := 1.0 + 0.28 * sin(pts.size() * 2.4)
		pts.append(Vector3(q[0], q[1], q[2]).normalized() * k)
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for t: Array in [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]:
		var n := (pts[t[1]] - pts[t[0]]).cross(pts[t[2]] - pts[t[0]]).normalized()
		for i: int in [0, 2, 1]:
			st.set_normal(n.lerp(pts[t[i]].normalized(), 0.6).normalized())
			st.set_color(Color(0.5, 0.47, 0.42))
			st.add_vertex(pts[t[i]])
	return st.commit()


# ------------------------------------------------------------------ C2

## Borda da lagoa na direcao "a" (radianos, 0 = +z), e "out" metros alem dela.
func _shore(a: float, out: float) -> Vector3:
	var d := Vector2(sin(a), cos(a))
	var r := 2.0
	while r < 12.0 and floor_at(POOL.x + d.x * r, POOL.y + d.y * r) < POOL_Y:
		r += 0.2
	var p := POOL + d * (r + out)
	return Vector3(p.x, floor_at(p.x, p.y), p.y)


func _rock_at(rng: RandomNumberGenerator, p: Vector3, r: float, flat := 1.0) -> Transform3D:
	var turn := Basis.from_euler(Vector3(rng.randf_range(-0.3, 0.3) * flat, rng.randf() * TAU, rng.randf_range(-0.3, 0.3) * flat))
	return Transform3D(turn.scaled_local(Vector3(r, r * rng.randf_range(0.45, 0.75) * flat, r * rng.randf_range(0.7, 1.15))), p)


func _scatter(name: String, mesh: Mesh, list: Array, mat: Material, reach: float, bit: int, tint := Color.WHITE) -> void:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = tint != Color.WHITE
	var vary := RandomNumberGenerator.new()
	vary.seed = 5
	mm.mesh = mesh
	mm.instance_count = list.size()
	for i in list.size():
		mm.set_instance_transform(i, list[i])
		if mm.use_colors:
			mm.set_instance_color(i, tint.darkened(vary.randf() * 0.28).lerp(Color(0.62, 0.55, 0.3), vary.randf() * 0.25))
	var mi := MultiMeshInstance3D.new()
	mi.name = name
	mi.multimesh = mm
	if mat:
		mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.visibility_range_end = reach
	v.add_child(mi)
	v.pieces.append([mi, bit])


func _c2() -> void:
	const BIT := 2
	_survey(v.pieces[1][0] as MeshInstance3D)
	var rng := RandomNumberGenerator.new()
	rng.seed = 2202
	# agua e queda com movimento, no lugar das chapas lisas
	var water := ShaderMaterial.new()
	water.shader = Shader.new()
	water.shader.code = WATER
	water.set_shader_parameter("fall", FALL)
	v.pools[0].material_override = water
	var cascade := ShaderMaterial.new()
	cascade.shader = Shader.new()
	cascade.shader.code = CASCADE
	var fall := v.falls[0] as MeshInstance3D
	var quad := fall.mesh.duplicate() as QuadMesh
	quad.subdivide_width = 8
	quad.subdivide_depth = 24
	fall.mesh = quad
	fall.material_override = cascade
	# a raiz: nasce do chao a oeste, faz um arco sobre a margem e afunda ao sul
	var a := _shore(deg_to_rad(268.0), 2.0)
	var b := _shore(deg_to_rad(203.0), 0.7)
	var x := Vector3(b.x - a.x, 0.0, b.z - a.z)
	var long := x.length()
	x = x.normalized()
	var root := Transform3D(Basis(x * (long / 7.0), Vector3.UP * 1.3, x.cross(Vector3.UP) * 1.4), a)
	_put("c2_raiz", root, BIT)
	for q: Array in [[0.7, 0.45, 0.38], [1.8, 0.95, 0.32], [3.1, 1.4, 0.28], [4.4, 1.15, 0.25], [5.6, 0.6, 0.22], [6.4, 0.15, 0.16]]:
		var at := root * Vector3(q[0], 0.0, 0.0)
		var top := a.y + (float(q[1]) + float(q[2])) * 1.3
		var low := floor_at(at.x, at.z) - 0.1
		v._solid(Transform3D.IDENTITY, Vector3(1.0, top - low, 0.7), Vector3(at.x, (top + low) / 2.0, at.z), atan2(-x.z, x.x))
	# margem sul: lajes claras, samambaias e capim em tres alturas
	var slabs: Array = []
	var ferns: Array = []
	var tufts: Array = []
	for i in 46:
		var ang := deg_to_rad(rng.randf_range(132.0, 238.0))
		var p := _shore(ang, rng.randf_range(-0.1, 1.5))
		var r := rng.randf_range(0.12, 0.3) * (1.6 if i % 11 == 0 else 1.0)
		slabs.append(_rock_at(rng, p + Vector3.UP * r * 0.05, r, 0.5))
	# moitas: [angulo, metros da agua, quantas plantas]
	for e: Array in [[232.0, 1.5, 7], [208.0, 1.9, 5], [186.0, 1.2, 6], [160.0, 1.6, 7], [140.0, 1.1, 4], [262.0, 2.6, 4]]:
		var heart := _shore(deg_to_rad(e[0]), e[1])
		for i in int(e[2]):
			var q := Vector2(heart.x, heart.z) + Vector2.from_angle(rng.randf() * TAU) * rng.randf_range(0.1, 0.85)
			var y := floor_at(q.x, q.y)
			if y < POOL_Y + 0.02:
				continue
			var turn := Basis(Vector3.UP, rng.randf() * TAU)
			if i % 3 == 0:
				ferns.append(Transform3D(turn.scaled(Vector3.ONE * rng.randf_range(0.8, 1.45)), Vector3(q.x, y, q.y)))
			else:
				var tall: float = [0.9, 1.7, 2.6][rng.randi() % 3]  # tres alturas
				tufts.append(Transform3D(turn.scaled(Vector3(lerpf(tall, 1.0, 0.4), tall, lerpf(tall, 1.0, 0.4))), Vector3(q.x, y - 0.02, q.y)))
	# poucas samambaias no pe da queda; o outro lado fica quase nu
	for q: Vector2 in [Vector2(-14.2, 69.0), Vector2(-13.4, 67.6), Vector2(-9.4, 72.4), Vector2(-14.8, 66.8)]:
		ferns.append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3.ONE * rng.randf_range(0.7, 1.0)), Vector3(q.x, floor_at(q.x, q.y), q.y)))
	for i in 22:
		var p := _shore(deg_to_rad(rng.randf_range(-60.0, 130.0)), rng.randf_range(-0.15, 0.5))
		slabs.append(_rock_at(rng, p, rng.randf_range(0.04, 0.12)))
	var leaf := ShaderMaterial.new()
	leaf.shader = Shader.new()
	leaf.shader.code = LEAF
	_c2_rich(rng, leaf, slabs, ferns, tufts)
	_scatter("c2_lajes", _pebble(), slabs, loose, 60.0, BIT)
	_scatter("c2_samambaias", _fern(), ferns, leaf, 55.0, BIT)
	_scatter("c2_capim", v._tuft(2), tufts, null, 55.0, BIT, Color(0.55, 0.62, 0.45))


## Parede de um salao na direcao "a" a "h" metros do chao; vazio se ali for uma
## saida (o raio passa direto). O padrao e a gruta solar.
func _round_wall(a: float, h: float, mid := ROOM, half := Vector2(19.5, 21.0), ground := 12.0, start := 0.0) -> Array:
	var d := Vector3(sin(a), 0.0, cos(a))
	var center := Vector3(mid.x, ground + h, mid.y)
	var room := 1.0 / pow(pow(absf(d.x) / half.x, 2.4) + pow(absf(d.z) / half.y, 2.4), 1.0 / 2.4)
	var from := center + d * room * start  # start > 0: passa por fora das colunas do meio
	var p := hit(from, d, 34.0)
	var far := center.distance_to(p)
	return [] if far > room + 3.0 or from.distance_to(p) < 0.3 else [p, d]


## Longe das saidas, dos caminhos e do pe da queda?
func _clear(q: Vector2, gap: float) -> bool:
	for id: String in ["entrada > gruta solar", "gruta solar > mina", "gruta solar > ametistas", "gruta solar > prisao"]:
		var pts: Array = Caverna.TRAILS[id]
		for i in pts.size() - 1:
			var a := Vector2(pts[i][0], pts[i][1])
			var b := Vector2(pts[i + 1][0], pts[i + 1][1])
			if q.distance_to(Geometry2D.get_closest_point_to_segment(q, a, b)) < gap:
				return false
	return q.distance_to(FALL) > 1.2


## O resto do C2: estalactites, estalagmites, pedras e muito mais verde.
func _c2_rich(rng: RandomNumberGenerator, leaf: ShaderMaterial, slabs: Array, ferns: Array, tufts: Array) -> void:
	const BIT := 2
	var calcite := stone.duplicate() as ShaderMaterial
	calcite.set_shader_parameter("tint", Vector3(1.72, 1.6, 1.36))
	rock_mats.append(calcite)
	calcite.set_shader_parameter("soil_on", 0.0)
	var boulder := stone.duplicate() as ShaderMaterial
	boulder.set_shader_parameter("lift", 1.25)
	rock_mats.append(boulder)
	boulder.set_shader_parameter("soil_on", 0.0)
	var spikes: Array = [[], []]
	var mites: Array = []
	var rocks: Array = []
	var broad: Array = []
	var vines: Array = []
	var flowers: Array = []
	var down := Basis(Vector3.RIGHT, PI)
	var spike := func(base: Vector3, long: float, thick: float, turn: Basis) -> Transform3D:
		return Transform3D(turn.scaled_local(Vector3(thick, long, thick)), base)
	var tilt := func(amount: float) -> Basis:
		return Basis.from_euler(Vector3(rng.randf_range(-amount, amount), rng.randf() * TAU, rng.randf_range(-amount, amount)))

	# ---- estalactites do teto, em cachos junto das paredes
	for c in 30:
		var w := _round_wall(TAU * (c + rng.randf_range(-0.3, 0.3)) / 30.0, 7.0)
		if w.is_empty():
			continue
		var heart: Vector3 = w[0] - w[1] * rng.randf_range(1.0, 3.2)
		for i in rng.randi_range(4, 9):
			var q := heart + Vector3(rng.randf_range(-1.3, 1.3), 0.0, rng.randf_range(-1.3, 1.3))
			var from := Vector3(q.x, 17.5, q.z)
			var top := hit(from, Vector3.UP, 18.0)
			if top.y - from.y > 17.0 or Vector2(q.x + 3.0, q.z - 60.0).length() < 9.5:
				continue
			var long := rng.randf_range(1.1, 3.2) * (1.8 if i == 0 else 1.0)
			spikes[rng.randi() % 2].append(spike.call(top + Vector3.UP * 0.35, long, long * rng.randf_range(0.13, 0.2) + 0.12, down * (tilt.call(0.09) as Basis)))
	# ---- estalactites grudadas nas paredes, em cortinas, saindo de um ressalto
	for c in 34:
		var a := TAU * (c + rng.randf_range(-0.35, 0.35)) / 34.0
		var h := rng.randf_range(4.0, 11.0)
		var w := _round_wall(a, h)
		if w.is_empty():
			continue
		var out: Vector3 = w[1]
		var side := out.cross(Vector3.UP)
		var face := Basis(side, Vector3.UP, side.cross(Vector3.UP))
		var wide := rng.randf_range(1.1, 2.2)
		var count := rng.randi_range(5, 8)
		for i in count:
			var t := (i + rng.randf_range(0.2, 0.8)) / count * 2.0 - 1.0
			var long := rng.randf_range(1.8, 4.2) * (1.0 - 0.5 * t * t)
			var from := Vector3(ROOM.x, 12.0 + h + rng.randf_range(-0.2, 0.3), ROOM.y) + side * t * wide
			var at := hit(from, out, 32.0)
			if from.distance_to(at) > 30.0 or at.distance_to(w[0]) > 4.0:
				continue
			var thick := rng.randf_range(0.34, 0.56)
			spikes[rng.randi() % 2].append(Transform3D((face * down).scaled_local(Vector3(thick * 1.2, long, thick * 0.85)), at - out * 0.24))
		rocks.append(Transform3D((face * Basis.from_euler(Vector3(rng.randf_range(-0.5, 0.5), rng.randf_range(-0.6, 0.6), rng.randf_range(-0.4, 0.4)))).scaled_local(Vector3(wide * 0.8, 0.8, 0.6)), w[0] + out * 0.15 + Vector3.UP * 0.15))
	# ---- estalagmites e pedras no pe das paredes
	for c in 40:
		var w := _round_wall(TAU * (c + rng.randf_range(-0.3, 0.3)) / 40.0, 1.2)
		if w.is_empty():
			continue
		var heart: Vector3 = w[0] - w[1] * rng.randf_range(0.6, 1.9)
		if not _clear(Vector2(heart.x, heart.z), 2.8):
			continue
		var tall := c % 2 == 0
		for i in rng.randi_range(4, 8):
			var q := Vector2(heart.x, heart.z) + Vector2.from_angle(rng.randf() * TAU) * rng.randf_range(0.0, 1.3)
			if not _clear(q, 2.4):
				continue
			var y := floor_at(q.x, q.y)
			var at := Vector3(q.x, y, q.y)
			if tall and i < 3:
				var long := rng.randf_range(0.7, 1.8) * (2.0 if i == 0 else 1.0)
				var thick := long * rng.randf_range(0.17, 0.25) + 0.1
				mites.append(spike.call(at - Vector3.UP * 0.12, long, thick, tilt.call(0.08)))
				if long > 1.0:
					v._solid_round(at, thick * 0.8, long * 0.8)
			else:
				var r := rng.randf_range(0.22, 0.6) * (2.2 if i == 3 else 1.0)
				rocks.append(_rock_at(rng, at + Vector3.UP * r * 0.18, r))
				if r > 0.6:
					v._solid_round(at, r * 0.75, r * 0.7)
		# verde entre as pedras
		for i in rng.randi_range(2, 6):
			var q := Vector2(heart.x, heart.z) + Vector2.from_angle(rng.randf() * TAU) * rng.randf_range(0.5, 1.8)
			if not _clear(q, 2.0):
				continue
			var at := Vector3(q.x, floor_at(q.x, q.y), q.y)
			var turn := Basis(Vector3.UP, rng.randf() * TAU)
			match i % 3:
				0:
					ferns.append(Transform3D(turn.scaled(Vector3.ONE * rng.randf_range(0.9, 1.7)), at))
				1:
					tufts.append(Transform3D(turn.scaled(Vector3.ONE * rng.randf_range(0.9, 1.9)), at - Vector3.UP * 0.02))
				_:
					broad.append(Transform3D(turn.scaled(Vector3.ONE * rng.randf_range(0.8, 1.5)), at))
	# ---- pedras em volta da lagoa e da queda
	for i in 60:
		var p := _shore(rng.randf() * TAU, rng.randf_range(-0.1, 1.1))
		if Vector2(p.x, p.z).distance_to(FALL) < 1.2:
			continue
		var r := rng.randf_range(0.1, 0.34) * (2.0 if i % 13 == 0 else 1.0)
		rocks.append(_rock_at(rng, p + Vector3.UP * r * 0.1, r))
	# ---- a margem toda ganha verde: mais fechado ao sul e junto da queda
	for i in 240:
		var a := rng.randf_range(110.0, 290.0) if i % 4 != 0 else rng.randf_range(-70.0, 110.0)
		var p := _shore(deg_to_rad(a), rng.randf_range(0.15, 2.6) * (1.0 if i % 4 != 0 else 0.5))
		var turn := Basis(Vector3.UP, rng.randf() * TAU)
		if p.y < POOL_Y + 0.02 or Vector2(p.x, p.z).distance_to(FALL) < 1.2:
			continue
		match i % 8:
			0:
				ferns.append(Transform3D(turn.scaled(Vector3.ONE * rng.randf_range(0.6, 1.3)), p))
			1:
				broad.append(Transform3D(turn.scaled(Vector3.ONE * rng.randf_range(0.5, 1.1)), p))
			2:
				flowers.append(Transform3D(turn.scaled(Vector3.ONE * rng.randf_range(0.8, 1.3)), p))
			_:
				var tall: float = [0.7, 1.3, 2.1][rng.randi() % 3]
				tufts.append(Transform3D(turn.scaled(Vector3(lerpf(tall, 1.0, 0.4), tall, lerpf(tall, 1.0, 0.4))), p - Vector3.UP * 0.02))
	# ---- os degraus e o pe da queda
	for i in 110:
		var q := Vector2(-13.5, 73.5) + Vector2.from_angle(rng.randf() * TAU) * sqrt(rng.randf()) * 7.0
		if q.distance_to(FALL) < 1.4 or not _clear(q, 2.4):
			continue
		var at := Vector3(q.x, floor_at(q.x, q.y), q.y)
		var turn := Basis(Vector3.UP, rng.randf() * TAU)
		match i % 4:
			0:
				broad.append(Transform3D(turn.scaled(Vector3.ONE * rng.randf_range(0.7, 1.3)), at))
			1, 2:
				ferns.append(Transform3D(turn.scaled(Vector3.ONE * rng.randf_range(0.7, 1.5)), at))
			_:
				rocks.append(_rock_at(rng, at + Vector3.UP * 0.05, rng.randf_range(0.15, 0.45)))
	# ---- cipos: nas paredes e pendurados na borda da claraboia
	for c in 26:
		var w := _round_wall(TAU * (c + rng.randf_range(-0.3, 0.3)) / 26.0, rng.randf_range(8.0, 13.0))
		if w.is_empty():
			continue
		var out: Vector3 = w[1]
		var side := out.cross(Vector3.UP)
		for i in rng.randi_range(2, 6):
			var at: Vector3 = w[0] - out * rng.randf_range(0.12, 0.45) + side * rng.randf_range(-1.1, 1.1) + Vector3.UP * rng.randf_range(-0.4, 0.6)
			var long := rng.randf_range(0.9, 2.2)
			vines.append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3(1.6, long, 1.6)), at))
	for i in 46:
		var a := TAU * i / 46.0 + rng.randf_range(-0.1, 0.1)
		var q := Vector2(-3.0, 60.0) + Vector2.from_angle(a) * rng.randf_range(8.8, 10.0)
		var from := Vector3(q.x, 19.0, q.y)
		var top := hit(from, Vector3.UP, 14.0)
		if top.y - from.y > 13.0:
			continue
		vines.append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3(1.4, rng.randf_range(0.9, 2.3), 1.4)), top + Vector3.UP * 0.1))
	# ---- vitorias-regias na lagoa
	var lilies: Array = []
	for e: Array in [[300.0, 1.3], [325.0, 2.4], [75.0, 1.1], [105.0, 2.2], [60.0, 2.6]]:
		var p := _shore(deg_to_rad(e[0]), -float(e[1]))
		lilies.append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3.ONE * rng.randf_range(0.8, 1.35)), Vector3(p.x, POOL_Y + 0.015, p.z)))

	_scatter("c2_estalactites_a", _spike(11), spikes[0], calcite, 80.0, BIT)
	_scatter("c2_estalactites_b", _spike(29), spikes[1], calcite, 80.0, BIT)
	_scatter("c2_estalagmites", _spike(47), mites, calcite, 65.0, BIT)
	_scatter("c2_pedras", _boulder(), rocks, boulder, 65.0, BIT)
	_scatter("c2_folhas", _broadleaf(), broad, leaf, 55.0, BIT)
	_scatter("c2_cipos", _vine(), vines, leaf, 70.0, BIT)
	_scatter("c2_flores", _flowers(), flowers, leaf, 40.0, BIT)
	_scatter("c2_vitorias", RiverProps.water_lily(), lilies, leaf, 55.0, BIT)


## Espinho de calcario: base de raio 1 em y = 0, ponta em y = 1, com os aneis
## e as tortuosidades de quem cresceu gota a gota.
func _spike(sd: int) -> ArrayMesh:
	var r := RandomNumberGenerator.new()
	r.seed = sd
	const SIDES := 6
	const RINGS := 6
	var lean := Vector2(r.randf_range(-0.5, 0.5), r.randf_range(-0.5, 0.5))
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for j in RINGS:
		var t := float(j) / RINGS
		var wide := pow(1.0 - t, 1.15) * (1.0 + (0.28 if j % 2 == 1 else -0.08) + r.randf_range(-0.12, 0.12)) + 0.02
		if j == 0:
			wide = 1.45
		for i in SIDES:
			var a := TAU * i / SIDES + r.randf_range(-0.18, 0.18)
			var k := wide * r.randf_range(0.82, 1.18)
			st.set_color(Color(0.3, 0.29, 0.27))
			st.add_vertex(Vector3(cos(a) * k + lean.x * t * t, t, sin(a) * k + lean.y * t * t))
	st.set_color(Color(0.3, 0.29, 0.27))
	st.add_vertex(Vector3(lean.x, 1.0, lean.y))
	for j in RINGS - 1:
		for i in SIDES:
			var a := j * SIDES + i
			var b := j * SIDES + (i + 1) % SIDES
			for k: int in [a, b, a + SIDES, b, b + SIDES, a + SIDES]:
				st.add_index(k)
	for i in SIDES:
		for k: int in [(RINGS - 1) * SIDES + i, (RINGS - 1) * SIDES + (i + 1) % SIDES, RINGS * SIDES]:
			st.add_index(k)
	st.generate_normals()
	return st.commit()


## Cristal: prisma de seis faces com ponta, base de raio 1 em y = 0, altura 1.
func _crystal() -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	_add_crystal(st, Transform3D.IDENTITY)
	return st.commit()


func _add_crystal(st: SurfaceTool, at: Transform3D) -> void:
	var tip := Vector3(0.12, 1.0, -0.08)
	var turn := at.basis.inverse().transposed()
	for i in 6:
		var a := TAU * i / 6.0
		var b := TAU * (i + 1) / 6.0
		var p := Vector3(cos(a), 0.0, sin(a))
		var q := Vector3(cos(b), 0.0, sin(b))
		var hp := p * 0.92 + Vector3.UP * (0.68 if i % 2 else 0.74)
		var hq := q * 0.92 + Vector3.UP * (0.74 if i % 2 else 0.68)
		for t: Array in [[p, q, hq], [p, hq, hp], [hp, hq, tip]]:
			var cross := ((t[1] - t[0]) as Vector3).cross(t[2] - t[0])
			var n := cross.normalized()
			if n.dot((p + q) * 0.5 + Vector3.UP * 0.1) < 0.0:
				n = -n
			# o Godot desenha a face no sentido horario
			var order: Array = [t[0], t[2], t[1]] if cross.dot(n) > 0.0 else [t[0], t[1], t[2]]
			for corner: Vector3 in order:
				st.set_color(Color(corner.y, 0.0, 0.0))
				st.set_normal((turn * n).normalized())
				st.add_vertex(at * corner)


## Pedra grande de quinas: esfera de 80 faces amassada.
func _boulder() -> ArrayMesh:
	var r := RandomNumberGenerator.new()
	r.seed = 63
	var phi := (1.0 + sqrt(5.0)) / 2.0
	var pts: Array[Vector3] = []
	for q: Array in [[-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0], [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi], [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]]:
		pts.append(Vector3(q[0], q[1], q[2]).normalized())
	var size := {}
	var bump := func(p: Vector3) -> Vector3:
		var key := Vector3i((p * 100.0).round())
		if not size.has(key):
			size[key] = r.randf_range(0.7, 1.22)
		return p * float(size[key])
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for f: Array in [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]:
		var a := pts[f[0]]
		var b := pts[f[1]]
		var c := pts[f[2]]
		var ab := (a + b).normalized()
		var bc := (b + c).normalized()
		var ca := (c + a).normalized()
		for t: Array in [[a, ab, ca], [b, bc, ab], [c, ca, bc], [ab, bc, ca]]:
			var p0: Vector3 = bump.call(t[0])
			var p1: Vector3 = bump.call(t[1])
			var p2: Vector3 = bump.call(t[2])
			var n := (p1 - p0).cross(p2 - p0).normalized()
			if n.dot(p0 + p1 + p2) < 0.0:
				n = -n
			# o Godot desenha a face no sentido horario
			if (p1 - p0).cross(p2 - p0).dot(n) > 0.0:
				var keep := p1
				p1 = p2
				p2 = keep
			for p: Vector3 in [p0, p1, p2]:
				st.set_color(Color(0.3, 0.29, 0.27))
				st.set_normal(n)
				st.add_vertex(p)
	return st.commit()


func _leaf_tri(st: SurfaceTool, a: Vector3, b: Vector3, c: Vector3, col: Color) -> void:
	var n := (b - a).cross(c - a).normalized()
	if n.y < 0.0:
		n = -n
	for p: Vector3 in [a, b, c]:
		st.set_color(col)
		st.set_normal(n)
		st.add_vertex(p)


## Planta de folha larga (como as de beira d'agua): sete folhas em coracao.
func _broadleaf() -> ArrayMesh:
	var r := RandomNumberGenerator.new()
	r.seed = 91
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for f in 7:
		var ang := TAU * f / 7.0 + r.randf_range(-0.3, 0.3)
		var d := Vector3(sin(ang), 0, cos(ang))
		var side := d.cross(Vector3.UP)
		var high := r.randf_range(0.18, 0.55)
		var neck := d * r.randf_range(0.08, 0.22) + Vector3.UP * high
		var long := r.randf_range(0.24, 0.42)
		var col := Color(0.09, 0.22, 0.10).lerp(Color(0.18, 0.32, 0.13), r.randf())
		_leaf_tri(st, -side * 0.012, neck, side * 0.012, col.darkened(0.3))
		var mid := neck + d * long * 0.45 + Vector3.UP * 0.05
		var tip := neck + d * long - Vector3.UP * long * 0.28
		var edge: Array[Vector3] = [neck]
		for e: Array in [[-0.08, 0.30], [0.28, 0.44], [0.66, 0.30]]:
			edge.append(neck + d * long * float(e[0]) - side * long * float(e[1]) + Vector3.UP * (0.05 - 0.06 * float(e[0])))
		edge.append(tip)
		for e: Array in [[0.66, 0.30], [0.28, 0.44], [-0.08, 0.30]]:
			edge.append(neck + d * long * float(e[0]) + side * long * float(e[1]) + Vector3.UP * (0.05 - 0.06 * float(e[0])))
		for i in edge.size():
			_leaf_tri(st, mid, edge[i], edge[(i + 1) % edge.size()], col.lightened(0.1) if i < 4 else col)
	return st.commit()


## Cipo pendurado: tres fios de 2,4 m cheios de folhinhas.
func _vine() -> ArrayMesh:
	var r := RandomNumberGenerator.new()
	r.seed = 37
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for k in 3:
		var base := Vector3(r.randf_range(-0.22, 0.22), 0.0, r.randf_range(-0.22, 0.22))
		var long := 2.4 - k * 0.55
		var prev := base
		for i in 10:
			var t := (i + 1.0) / 10.0
			var p := base + Vector3(sin(t * 5.0 + k) * 0.09, -long * t, cos(t * 4.0 + k * 2.0) * 0.09)
			var col := Color(0.15, 0.28, 0.10).lerp(Color(0.32, 0.43, 0.16), r.randf())
			_leaf_tri(st, prev + Vector3(0.008, 0, 0), p, prev - Vector3(0.008, 0, 0), col.darkened(0.3))
			var d := Vector3.RIGHT.rotated(Vector3.UP, r.randf() * TAU)
			var w := d.cross(Vector3.UP) * 0.05
			var s := 0.18 * (1.0 - 0.4 * t)
			_leaf_tri(st, p, p + d * s * 0.6 + w, p + d * s - Vector3.UP * s * 0.7, col)
			_leaf_tri(st, p, p + d * s - Vector3.UP * s * 0.7, p + d * s * 0.6 - w, col.darkened(0.08))
			prev = p
	return st.commit()


## Florzinhas brancas de cinco petalas.
func _flowers() -> ArrayMesh:
	var r := RandomNumberGenerator.new()
	r.seed = 58
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for f in 7:
		var base := Vector3(r.randf_range(-0.22, 0.22), 0.0, r.randf_range(-0.22, 0.22))
		var head := base + Vector3(r.randf_range(-0.04, 0.04), r.randf_range(0.14, 0.32), r.randf_range(-0.04, 0.04))
		var green := Color(0.22, 0.36, 0.14)
		_leaf_tri(st, base + Vector3(0.006, 0, 0), head, base - Vector3(0.006, 0, 0), green)
		_leaf_tri(st, base, base + Vector3(0.09, 0.06, 0.02).rotated(Vector3.UP, f), base + Vector3(0.05, 0.02, -0.04).rotated(Vector3.UP, f), green)
		var white := Color(0.80, 0.80, 0.76) if f % 3 != 0 else Color(0.66, 0.62, 0.80)
		for i in 5:
			var a := TAU * i / 5.0 + f
			var d := Vector3(cos(a), 0.15, sin(a)) * 0.045
			var s := Vector3(-sin(a), 0, cos(a)) * 0.02
			_leaf_tri(st, head, head + d - s, head + d * 1.15 + s, white)
	return st.commit()


## Samambaia baixa: oito frondes em arco, cada uma com os seus foliolos.
func _fern() -> ArrayMesh:
	var r := RandomNumberGenerator.new()
	r.seed = 77
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var tri := func(a: Vector3, b: Vector3, c: Vector3, col: Color) -> void:
		var n := (b - a).cross(c - a).normalized()
		if n.y < 0.0:
			n = -n
		for p: Vector3 in [a, b, c]:
			st.set_color(col)
			st.set_normal(n)
			st.add_vertex(p)
	for f in 8:
		var ang := TAU * f / 8.0 + r.randf_range(-0.25, 0.25)
		var d := Vector3(sin(ang), 0, cos(ang))
		var side := d.cross(Vector3.UP)
		var long := r.randf_range(0.42, 0.68)
		var high := r.randf_range(0.2, 0.42)
		var at := func(t: float) -> Vector3:
			return d * long * t + Vector3.UP * high * sin(t * 2.4) * 1.1
		var col := Color(0.16, 0.29, 0.10).lerp(Color(0.30, 0.40, 0.15), r.randf())
		for i in 6:
			var t := (i + 1.0) / 7.0
			var p: Vector3 = at.call(t)
			var q: Vector3 = at.call(t + 0.143)
			var w := 0.11 * sin(PI * (t * 0.85 + 0.1))
			tri.call(p - side * 0.006, q, p + side * 0.006, col.darkened(0.35))
			for s: float in [-1.0, 1.0]:
				tri.call(p, p + side * s * w + (q - p) * 0.75 - Vector3.UP * w * 0.25, p + (q - p) * 0.7, col.lightened(0.1 * t))
	return st.commit()


# ------------------------------------------------------------------ C3

const MINE := Vector2(-58, 48)  # meio da mina
const RUTS := [Vector2(-35.5, 58.5), Vector2(-40.6, 56.2), Vector2(-44.4, 59.4), Vector2(-48.4, 61.4)]  # passam por fora da coluna
const VALA := [Vector2(-73, 58), Vector2(-68, 48), Vector2(-66, 39)]
const STAIR_FEET := [Vector2(-62.5, 45.6), Vector2(-45.2, 46.8)]


## Longe dos caminhos, da vala, do pe das escadas, das marcas e dos objetos?
func _free(q: Vector2, gap: float, keep: Array) -> bool:
	for id: String in ["gruta solar > mina", "mina > ametistas", "mina > ninho", "mina, andar de cima", "mina, ponte da vala"]:
		var pts: Array = Caverna.TRAILS[id]
		for i in pts.size() - 1:
			var near := Geometry2D.get_closest_point_to_segment(q, Vector2(pts[i][0], pts[i][1]), Vector2(pts[i + 1][0], pts[i + 1][1]))
			if q.distance_to(near) < gap:
				return false
	for i in VALA.size() - 1:
		if q.distance_to(Geometry2D.get_closest_point_to_segment(q, VALA[i], VALA[i + 1])) < 2.9:
			return false
	for i in RUTS.size() - 1:
		if q.distance_to(Geometry2D.get_closest_point_to_segment(q, RUTS[i], RUTS[i + 1])) < 0.9:
			return false
	for f: Vector2 in STAIR_FEET:
		if q.distance_to(f) < 2.2:
			return false
	for f: Vector2 in keep:
		if q.distance_to(f) < 1.5:
			return false
	return true


func _c3() -> void:
	const BIT := 4
	const FLOOR := 8.0
	_survey(v.pieces[2][0] as MeshInstance3D)
	var rng := RandomNumberGenerator.new()
	rng.seed = 3303
	_timber(v.mine_mesh)

	# ---- area de manutencao: a segunda vagoneta sobre duas vigas, junto a parede
	var north := wall(Vector2(-50.0, 58.0), Vector3.BACK, 1.0)
	var spot := Vector2(-50.0, north.z - 1.25)
	var low := floor_at(spot.x, spot.y)
	var park := Basis(Vector3.UP, PI / 2.0 + 0.06)
	_put("c3_vigas", Transform3D(park, Vector3(spot.x, low - 0.01, spot.y)), BIT)
	_put("c3_vagoneta", Transform3D(park, Vector3(spot.x, low + 0.03, spot.y)), BIT, "c3_vagoneta_a")
	v._solid(Transform3D.IDENTITY, Vector3(1.55, 1.2, 1.15), Vector3(spot.x, low + 0.6, spot.y), 0.06)
	# a primeira, quase vazia, no recuo da plataforma
	var deck := Vector3(-51.85, Caverna.DECK, 54.55)
	_put("c3_vagoneta", Transform3D(Basis(Vector3.UP, -0.07), deck), BIT, "c3_vagoneta_b")
	v._solid(Transform3D.IDENTITY, Vector3(1.05, 1.2, 1.5), deck + Vector3.UP * 0.6, -0.07)

	# o veio violeta na parede atras da vagoneta, com alguns cristais saindo
	var seam := wall(Vector2(spot.x - 1.3, spot.y - 0.6), Vector3.BACK, 1.45)
	cracks[0] = seam + Vector3(-1.4, -0.45, 0.0)
	cracks[1] = seam + Vector3(1.4, 0.55, 0.0)
	var violet := ShaderMaterial.new()
	violet.shader = Shader.new()
	violet.shader.code = CRYSTAL
	var gems: Array = []
	var seats: Array = []  # pedra de onde cada cacho brota
	# cachos: [ao longo da parede, altura, maior cristal]
	for e: Array in [[-1.0, -0.35, 0.52], [-0.3, -0.05, 0.85], [0.45, 0.12, 0.62], [1.1, 0.48, 0.42]]:
		var q := Vector2(seam.x + float(e[0]), seam.z - 2.5)
		var at := wall(q, Vector3.BACK, seam.y + float(e[1]) - floor_at(q.x, q.y)) + Vector3(0, 0, -0.08)
		var big := float(e[2])
		seats.append(Transform3D(Basis.from_euler(Vector3(rng.randf_range(-0.5, 0.5), rng.randf() * TAU, rng.randf_range(-0.5, 0.5))).scaled_local(Vector3(big * 0.55, big * 0.38, big * 0.4)), at + Vector3(0, -0.04, 0.05)))
		for i in 8:
			var long := big * (1.0 if i == 0 else rng.randf_range(0.35, 0.7))
			# abrem em leque, para o comprido do cristal aparecer de frente
			var side := 0.0 if i == 0 else (i - 4.0) / 3.5 * 1.3 + rng.randf_range(-0.2, 0.2)
			var dir := Vector3(sin(side), (0.75 if i == 0 else rng.randf_range(-0.25, 0.95)), -0.6).normalized()
			var off := Vector3(rng.randf_range(-0.14, 0.14), rng.randf_range(-0.08, 0.08), 0.0)
			gems.append(Transform3D(Basis(Quaternion(Vector3.UP, dir)).scaled_local(Vector3(long * 0.17, long, long * 0.17)), at + off))

	# ---- triagem: caixa mal fechada com o lampiao em cima, e o feixe de ferramentas
	var box := Vector2(-47.4, north.z - 0.95)
	box.y = wall(Vector2(box.x, 58.0), Vector3.BACK, 0.4).z - 0.75
	var by := floor_at(box.x, box.y)
	_put("c3_caixa", Transform3D(Basis(Vector3.UP, 0.22), Vector3(box.x, by - 0.01, box.y)), BIT)
	v._solid(Transform3D.IDENTITY, Vector3(0.95, 0.6, 0.66), Vector3(box.x, by + 0.3, box.y), 0.22)
	var lamp_at := Vector3(box.x - 0.18, by + 0.58 + 0.17, box.y - 0.22)
	var lamp := _put("c1_lanterna", Transform3D(Basis(Vector3.UP, PI + 0.3), lamp_at), BIT, "c3_lampiao")
	_glass(lamp)
	_light(Vector3(box.x - 0.2, by + 1.25, box.y - 0.75), Color(1.0, 0.66, 0.32), 1.7, 9.0, BIT)
	var rest := wall(Vector2(-45.4, 58.0), Vector3.BACK, 1.0)
	var ry := floor_at(rest.x, rest.z - 0.5)
	_put("c3_ferramentas", Transform3D(Basis.from_euler(Vector3(0.2, -0.35, 0.0)), Vector3(rest.x, ry, rest.z - 0.45)), BIT)
	v._solid_round(Vector3(rest.x, ry, rest.z - 0.45), 0.25, 1.0)
	var keep: Array = [spot, box, Vector2(rest.x, rest.z - 0.45)]
	var extra := 0
	for e: Array in [[Vector2(-47.4, 33.6), 0.9], [Vector2(-42.2, 60.0), -0.5]]:
		var q: Vector2 = e[0]
		if not _free(q, 1.8, keep):
			continue
		var y := floor_at(q.x, q.y)
		_put("c3_caixa", Transform3D(Basis(Vector3.UP, e[1]), Vector3(q.x, y - 0.02, q.y)), BIT, "c3_caixa_%d" % extra)
		v._solid(Transform3D.IDENTITY, Vector3(0.95, 0.6, 0.66), Vector3(q.x, y + 0.3, q.y), e[1])
		keep.append(q)
		extra += 1

	# ---- escoras encostadas nas paredes
	var n := 0
	for a: float in [-0.55, -1.2, -2.0, 2.45, 2.95, 0.55]:
		var w := _round_wall(a, 3.4, MINE, Vector2(24, 18), FLOOR)
		if w.is_empty():
			continue
		var out: Vector3 = w[1]
		var p := Vector2(w[0].x - out.x * 0.9, w[0].z - out.z * 0.9)
		if not _free(p, 1.8, keep):
			continue
		var head: Vector3 = w[0] - out * 0.05
		var foot := Vector3(p.x, floor_at(p.x, p.y) - 0.03, p.y)
		var up := (head - foot).normalized()
		var x := (out - up * out.dot(up)).normalized()
		var size := clampf(foot.distance_to(head) / 3.3, 0.85, 1.3)
		_put(["c1_escora_a", "c1_escora_b"][n % 2], Transform3D(Basis(x, up * size, x.cross(up)), foot), BIT, "c3_escora_%d" % n)
		v._solid_round(foot + out * 0.15, 0.24, 2.6)
		keep.append(p)
		n += 1

	# ---- pedra: estalactites, estalagmites, entulho e montes de minerio
	var calcite := stone.duplicate() as ShaderMaterial
	calcite.set_shader_parameter("tint", Vector3(1.85, 1.65, 1.38))
	rock_mats.append(calcite)
	calcite.set_shader_parameter("soil_on", 0.0)
	var boulder := stone.duplicate() as ShaderMaterial
	boulder.set_shader_parameter("lift", 1.3)
	rock_mats.append(boulder)
	boulder.set_shader_parameter("soil_on", 0.0)
	var spikes: Array = [[], []]
	var mites: Array = []
	var rocks: Array = seats.duplicate()
	var ore: Array = []
	var down := Basis(Vector3.RIGHT, PI)
	for c in 30:
		var w := _round_wall(TAU * (c + rng.randf_range(-0.3, 0.3)) / 30.0, 6.0, MINE, Vector2(24, 18), FLOOR)
		if w.is_empty():
			continue
		var heart: Vector3 = w[0] - w[1] * rng.randf_range(1.0, 3.4)
		for i in rng.randi_range(3, 8):
			var from := Vector3(heart.x + rng.randf_range(-1.3, 1.3), 13.5, heart.z + rng.randf_range(-1.3, 1.3))
			var top := hit(from, Vector3.UP, 16.0)
			if top.y - from.y > 15.0 or top.y < 14.5:
				continue
			var long := rng.randf_range(0.7, 2.4) * (1.7 if i == 0 else 1.0)
			var turn := down * Basis.from_euler(Vector3(rng.randf_range(-0.09, 0.09), rng.randf() * TAU, rng.randf_range(-0.09, 0.09)))
			spikes[rng.randi() % 2].append(Transform3D(turn.scaled_local(Vector3(long * 0.16 + 0.1, long, long * 0.16 + 0.1)), top + Vector3.UP * 0.35))
	for c in 46:
		var w := _round_wall(TAU * (c + rng.randf_range(-0.3, 0.3)) / 46.0, 1.0, MINE, Vector2(24, 18), FLOOR)
		if w.is_empty():
			continue
		var heart: Vector3 = w[0] - w[1] * rng.randf_range(0.5, 1.7)
		for i in rng.randi_range(4, 9):
			var q := Vector2(heart.x, heart.z) + Vector2.from_angle(rng.randf() * TAU) * rng.randf_range(0.0, 1.4)
			if not _free(q, 2.3, keep):
				continue
			var at := Vector3(q.x, floor_at(q.x, q.y), q.y)
			if c % 3 == 0 and i < 2:
				var long := rng.randf_range(0.6, 1.5) * (1.8 if i == 0 else 1.0)
				var turn := Basis.from_euler(Vector3(rng.randf_range(-0.08, 0.08), rng.randf() * TAU, rng.randf_range(-0.08, 0.08)))
				mites.append(Transform3D(turn.scaled_local(Vector3(long * 0.2 + 0.1, long, long * 0.2 + 0.1)), at - Vector3.UP * 0.12))
				if long > 1.0:
					v._solid_round(at, long * 0.16, long * 0.8)
			else:
				var r := rng.randf_range(0.14, 0.5) * (2.1 if i == 3 else 1.0)
				rocks.append(_rock_at(rng, at + Vector3.UP * r * 0.18, r))
				if r > 0.6:
					v._solid_round(at, r * 0.75, r * 0.7)
	# montes de minerio separado, na triagem e sob a plataforma
	for heap: Vector2 in [Vector2(-53.4, north.z - 1.0), Vector2(-42.6, 61.0), Vector2(-49.0, 33.0), Vector2(-59.0, 58.5)]:
		var top := 0.55
		for i in 34:
			var q := heap + Vector2.from_angle(rng.randf() * TAU) * absf(rng.randfn(0.0, 0.5))
			if not _free(q, 1.6, [spot, box]):
				continue
			var r := rng.randf_range(0.08, 0.22)
			var lift := maxf(0.0, top - q.distance_to(heap) * 0.6) * rng.randf()
			var t := _rock_at(rng, Vector3(q.x, floor_at(q.x, q.y) + r * 0.3 + lift, q.y), r)
			rocks.append(t)
			if i % 7 == 0:
				ore.append(Transform3D(Basis.from_euler(Vector3(rng.randf_range(-1.0, 1.0), rng.randf() * TAU, rng.randf_range(-1.0, 1.0))).scaled_local(Vector3(r * 0.3, r * 1.3, r * 0.3)), t.origin + Vector3.UP * r * 0.2))
	gems.append_array(ore)
	# cascalho espalhado pelo chao
	for i in 520:
		var q := MINE + Vector2(rng.randf_range(-22.0, 22.0), rng.randf_range(-17.0, 17.0))
		var at := Vector3(q.x, floor_at(q.x, q.y), q.y)
		if at.y < 7.6 or at.y > 9.0:
			continue
		rocks.append(_rock_at(rng, at, rng.randf_range(0.03, 0.09)))

	_scatter("c3_cristais", _crystal(), gems, violet, 60.0, BIT)
	_scatter("c3_estalactites_a", _spike(11), spikes[0], calcite, 85.0, BIT)
	_scatter("c3_estalactites_b", _spike(29), spikes[1], calcite, 85.0, BIT)
	_scatter("c3_estalagmites", _spike(47), mites, calcite, 70.0, BIT)
	_scatter("c3_pedras", _boulder(), rocks, boulder, 70.0, BIT)


# ------------------------------------------------------------ comum as salas

## Longe de todos os caminhos?
func _open(q: Vector2, gap: float) -> bool:
	for id: String in Caverna.TRAILS:
		var pts: Array = Caverna.TRAILS[id]
		for i in pts.size() - 1:
			var near := Geometry2D.get_closest_point_to_segment(q, Vector2(pts[i][0], pts[i][1]), Vector2(pts[i + 1][0], pts[i + 1][1]))
			if q.distance_to(near) < gap:
				return false
	return true


## Ponto na parede do salao "o", na direcao "a" (0 = +z) a "h" metros do chao.
func _on_wall(o: Dictionary, a: float, h: float) -> Array:
	return _round_wall(a, h, o.mid, o.half, o.floor, 0.68)


## Pedra de um salao: estalactites no alto junto das paredes, cortinas nelas,
## estalagmites e entulho no pe e cascalho solto. "o": name, mid, half, floor,
## bit, high, tops, curtains, bases, gravel, keep (pontos a evitar).
func _formations(rng: RandomNumberGenerator, o: Dictionary) -> Array:
	var id: String = o.name
	var mid: Vector2 = o.mid
	var half: Vector2 = o.half
	var ground: float = o.floor
	var bit: int = o.bit
	var keep: Array = o.get("keep", [])
	var calcite := stone.duplicate() as ShaderMaterial
	calcite.set_shader_parameter("tint", o.get("tint", Vector3(1.6, 1.5, 1.3)))
	calcite.set_shader_parameter("soil_on", 0.0)
	var boulder := stone.duplicate() as ShaderMaterial
	boulder.set_shader_parameter("lift", 1.3)
	boulder.set_shader_parameter("soil_on", 0.0)
	rock_mats.append(calcite)
	rock_mats.append(boulder)
	var spikes: Array = [[], []]
	var mites: Array = []
	var rocks: Array = []
	var down := Basis(Vector3.RIGHT, PI)
	var free := func(q: Vector2, gap: float) -> bool:
		for k: Vector2 in keep:
			if q.distance_to(k) < 1.8:
				return false
		if q.distance_to(o.get("hollow", Vector2(1e6, 1e6))) < float(o.get("hollow_r", 0.0)):
			return false
		return _open(q, gap)
	var lean := func(amount: float) -> Basis:
		return Basis.from_euler(Vector3(rng.randf_range(-amount, amount), rng.randf() * TAU, rng.randf_range(-amount, amount)))
	var spike := func(at: Vector3, long: float, turn: Basis) -> Transform3D:
		var thick := long * rng.randf_range(0.14, 0.21) + 0.1
		return Transform3D(turn.scaled_local(Vector3(thick, long, thick)), at)
	var tops: int = o.get("tops", 26)
	for c in tops:
		var w := _on_wall(o, TAU * (c + rng.randf_range(-0.3, 0.3)) / tops, float(o.high) * 0.55)
		if w.is_empty() or absf(angle_difference(TAU * c / tops, PI)) < float(o.get("back_free", 0.0)):
			continue
		var heart: Vector3 = w[0] - w[1] * rng.randf_range(1.0, 3.2)
		for i in rng.randi_range(3, 8):
			var from := Vector3(heart.x + rng.randf_range(-1.3, 1.3), ground + float(o.high) * 0.55, heart.z + rng.randf_range(-1.3, 1.3))
			var top := hit(from, Vector3.UP, 20.0)
			if top.y - from.y > 19.0 or top.y - ground < 4.5:
				continue
			var long := rng.randf_range(0.7, 2.4) * (1.7 if i == 0 else 1.0) * float(o.get("size", 1.0))
			long = minf(long, top.y - maxf(ground, v.ground(from.x, from.z)) - 2.9)
			if long < 0.3:
				continue
			spikes[rng.randi() % 2].append(spike.call(top + Vector3.UP * 0.35, long, down * (lean.call(0.09) as Basis)))
	var curtains: int = o.get("curtains", 0)
	for c in curtains:
		var h := rng.randf_range(3.5, float(o.high) * 0.75)
		var w := _on_wall(o, TAU * (c + rng.randf_range(-0.35, 0.35)) / curtains, h)
		if w.is_empty() or absf(angle_difference(TAU * c / curtains, PI)) < float(o.get("back_free", 0.0)):
			continue
		var out: Vector3 = w[1]
		var side := out.cross(Vector3.UP)
		var face := Basis(side, Vector3.UP, side.cross(Vector3.UP))
		var wide := rng.randf_range(0.9, 1.8)
		var count := rng.randi_range(4, 7)
		for i in count:
			var t := (i + rng.randf_range(0.2, 0.8)) / count * 2.0 - 1.0
			var from := (w[0] as Vector3) - out * 4.0 + side * t * wide + Vector3.UP * rng.randf_range(-0.2, 0.3)
			var at := hit(from, out, 9.0)
			if from.distance_to(at) > 8.0 or at.distance_to(w[0]) > 4.0:
				continue
			var long := minf(rng.randf_range(1.4, 3.4) * (1.0 - 0.5 * t * t), h - 2.0)
			var thick := rng.randf_range(0.3, 0.5)
			spikes[rng.randi() % 2].append(Transform3D((face * down).scaled_local(Vector3(thick * 1.2, long, thick * 0.85)), at - out * 0.22))
		rocks.append(Transform3D((face * Basis.from_euler(Vector3(rng.randf_range(-0.5, 0.5), rng.randf_range(-0.6, 0.6), rng.randf_range(-0.4, 0.4)))).scaled_local(Vector3(wide * 0.8, 0.7, 0.55)), w[0] + out * 0.15))
	var bases: int = o.get("bases", 36)
	for c in bases:
		var w := _on_wall(o, TAU * (c + rng.randf_range(-0.3, 0.3)) / bases, 1.1)
		if w.is_empty():
			continue
		var heart: Vector3 = w[0] - w[1] * rng.randf_range(0.5, 1.7)
		for i in rng.randi_range(3, 8):
			var q := Vector2(heart.x, heart.z) + Vector2.from_angle(rng.randf() * TAU) * rng.randf_range(0.0, 1.4)
			if not free.call(q, 2.3):
				continue
			var at := Vector3(q.x, floor_at(q.x, q.y), q.y)
			if at.y < float(o.get("water", -INF)) - 0.4:
				continue
			if c % 3 == 0 and i < 2:
				var long := rng.randf_range(0.6, 1.5) * (1.9 if i == 0 else 1.0) * float(o.get("size", 1.0))
				mites.append(spike.call(at - Vector3.UP * 0.12, long, lean.call(0.08)))
				if long > 1.0:
					v._solid_round(at, long * 0.16, long * 0.8)
			else:
				var r := rng.randf_range(0.14, 0.5) * (2.1 if i == 3 else 1.0)
				rocks.append(_rock_at(rng, at + Vector3.UP * r * 0.18, r))
				if r > 0.6:
					v._solid_round(at, r * 0.75, r * 0.7)
	for i in int(o.get("gravel", 320)):
		var q := mid + Vector2(rng.randf_range(-half.x, half.x), rng.randf_range(-half.y, half.y))
		var at := Vector3(q.x, floor_at(q.x, q.y), q.y)
		if at.y < ground - 1.5 or at.y > ground + 2.5:
			continue
		rocks.append(_rock_at(rng, at, rng.randf_range(0.03, 0.1)))
	_scatter(id + "_estalactites_a", _spike(11), spikes[0], calcite, 85.0, bit)
	_scatter(id + "_estalactites_b", _spike(29), spikes[1], calcite, 85.0, bit)
	_scatter(id + "_estalagmites", _spike(47), mites, calcite, 70.0, bit)
	_scatter(id + "_pedras", _boulder(), rocks, boulder, 70.0, bit)
	return (spikes[0] as Array) + (spikes[1] as Array)


func _still_water(mesh: MeshInstance3D) -> void:
	var water := ShaderMaterial.new()
	water.shader = Shader.new()
	water.shader.code = WATER
	water.set_shader_parameter("fall", Vector2(9999, 9999))
	water.set_shader_parameter("bright", 0.22)
	mesh.material_override = water


func _mesh_at(name: String, mesh: Mesh, at: Transform3D, bit: int, mat: Material = null) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.name = name
	mi.mesh = mesh
	mi.transform = at
	if mat:
		mi.material_override = mat
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.visibility_range_end = 75.0
	v.add_child(mi)
	v.pieces.append([mi, bit])
	return mi


func _plain(color: Color, rough := 0.9, metal := 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = rough
	m.metallic = metal
	m.metallic_specular = 0.3
	return m


# ------------------------------------------------------------------ C4

## Drusa: pedra escura com um tufo de cristais nascendo dela (~1,4 m).
func _drusa(sd: int, rock: Material, gem: Material) -> ArrayMesh:
	var r := RandomNumberGenerator.new()
	r.seed = sd
	var base := _boulder()
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.append_from(base, 0, Transform3D(Basis.IDENTITY.scaled(Vector3(0.62, 0.3, 0.55)), Vector3(0, 0.05, 0)))
	var m := st.commit()
	var cr := SurfaceTool.new()
	cr.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in 22:
		var big := i < 4
		var long: float = [1.65, 1.25, 1.05, 0.9][i] if big else r.randf_range(0.28, 0.72)
		var a := r.randf() * TAU
		var spread := r.randf_range(0.05, 0.35) if big else r.randf_range(0.25, 1.0)
		var dir := Vector3(cos(a) * spread, 1.0, sin(a) * spread).normalized()
		var foot := Vector3(cos(a), 0.0, sin(a)) * (r.randf_range(0.0, 0.14) if big else r.randf_range(0.15, 0.46)) + Vector3.UP * 0.12
		var thick := long * r.randf_range(0.14, 0.19)
		_add_crystal(cr, Transform3D(Basis(Quaternion(Vector3.UP, dir)) * Basis.from_scale(Vector3(thick, long, thick)), foot))
	cr.commit(m)
	m.surface_set_material(0, rock)
	m.surface_set_material(1, gem)
	return m


func _c4() -> void:
	const BIT := 8
	const MID := Vector2(0, 12)
	var room := {"name": "c4", "mid": MID, "half": Vector2(18.5, 18.5), "floor": 8.0, "bit": BIT, "high": 14.0, "tops": 24, "curtains": 14, "bases": 34}
	_survey(v.pieces[3][0] as MeshInstance3D)
	var rng := RandomNumberGenerator.new()
	rng.seed = 4404
	for i in [1, 2]:
		_still_water(v.pools[i])
	var gem := ShaderMaterial.new()
	gem.shader = Shader.new()
	gem.shader.code = CRYSTAL
	var dark := loose.duplicate() as ShaderMaterial
	dark.set_shader_parameter("lift", 0.7)
	rock_mats.append(dark)
	var drusa := _drusa(5, dark, gem)
	# a fratura diagonal: sobe da esquerda para a direita na parede do fundo
	var path: Array = []  # [ponto na parede, para fora da parede]
	for i in 9:
		var t := i / 8.0
		var w := _on_wall(room, deg_to_rad(lerpf(138.0, 100.0, t)), lerpf(0.9, 6.2, t))
		if not w.is_empty():
			path.append([w[0], -(w[1] as Vector3)])
	cracks[2] = path[0][0]
	cracks[3] = path[path.size() - 1][0]
	var keep: Array = []
	var place := func(e: Array, size: float, up: float, n: int) -> void:
		var out: Vector3 = e[1]
		var dir := (out + Vector3.UP * up).normalized()
		var basis := Basis(Quaternion(Vector3.UP, dir)) * Basis(Vector3.UP, rng.randf() * TAU)
		_mesh_at("c4_drusa_%d" % n, drusa, Transform3D(basis.scaled_local(Vector3.ONE * size), (e[0] as Vector3) - out * 0.12), BIT)
		keep.append(Vector2(e[0].x, e[0].z))
	var mass := func(k: int, size: float, up: float, n0: int) -> void:
		var e: Array = path[k]
		var side := (e[1] as Vector3).cross(Vector3.UP).normalized()
		place.call(e, size, up, n0)
		for extra: Array in [[side * 0.85 + Vector3.DOWN * 0.45, 0.62, 0.1, 1], [-side * 0.8 + Vector3.UP * 0.55, 0.55, 0.9, 2]]:
			var from: Vector3 = (e[0] as Vector3) - (e[1] as Vector3) * -2.5 + (extra[0] as Vector3) * size
			var at := hit(from, -(e[1] as Vector3), 8.0)
			if from.distance_to(at) < 7.5:
				place.call([at, e[1]], size * float(extra[1]), extra[2], n0 * 10 + int(extra[3]))
	mass.call(6, 1.6, 0.55, 5)  # a mais alta
	mass.call(2, 1.4, 0.45, 6)
	var n := 2
	for e: Array in [[141.0, 0.75], [124.0, 0.62], [98.0, 0.56]]:
		var w := _on_wall(room, deg_to_rad(e[0]), 0.6)
		if w.is_empty():
			continue
		var at: Vector3 = w[0] - w[1] * 0.45
		at.y = floor_at(at.x, at.z)
		place.call([at, -(w[1] as Vector3) * 0.25], e[1], 1.0, n)
		n += 1
	# cristais soltos pontilhando a fenda
	var gems: Array = []
	for i in 26:
		var k := rng.randf_range(0.0, path.size() - 1.001)
		var a: Array = path[int(k)]
		var b: Array = path[int(k) + 1]
		var at: Vector3 = (a[0] as Vector3).lerp(b[0], k - int(k))
		var out: Vector3 = a[1]
		var dir := (out * 0.8 + Vector3(rng.randf_range(-0.7, 0.7), rng.randf_range(-0.2, 0.9), rng.randf_range(-0.7, 0.7))).normalized()
		var long := rng.randf_range(0.16, 0.45)
		gems.append(Transform3D(Basis(Quaternion(Vector3.UP, dir)).scaled_local(Vector3(long * 0.17, long, long * 0.17)), at - out * 0.05))
	_scatter("c4_cristais", _crystal(), gems, gem, 65.0, BIT)
	# a face violeta: uma luz baixa so ali
	var mid_path: Array = path[4]
	_light((mid_path[0] as Vector3) + (mid_path[1] as Vector3) * 2.2, Color(0.66, 0.42, 1.0), 1.5, 10.0, BIT)

	# lado da mineracao: dois encaixes de ferramenta e lascas opacas
	var shards: Array = []
	var chunks: Array = []
	var iron := _plain(Color(0.16, 0.14, 0.13), 0.55, 0.7)
	var wood := _plain(Color(0.24, 0.155, 0.085))
	var dull := _plain(Color(0.27, 0.23, 0.30), 0.5)
	var rod := func(long: float, thick: float) -> CylinderMesh:
		var c := CylinderMesh.new()
		c.top_radius = thick
		c.bottom_radius = thick
		c.height = long
		c.radial_segments = 6
		c.rings = 1
		return c
	var block := func(x: float, y: float, z: float) -> BoxMesh:
		var box := BoxMesh.new()
		box.size = Vector3(x, y, z)
		return box
	var s_n := 0
	for a: float in [262.0, 288.0]:
		var w := _on_wall(room, deg_to_rad(a), 1.45)
		if w.is_empty():
			continue
		var out: Vector3 = -(w[1] as Vector3)
		var at: Vector3 = w[0] + out * 0.12
		var face := Transform3D(Basis(Vector3.UP, atan2(out.x, out.z)), at)
		var part := 0
		var add := func(mesh: Mesh, local: Transform3D, mat: Material) -> void:
			_mesh_at("c4_encaixe_%d" % (s_n * 20 + part), mesh, face * local, BIT, mat)
			part += 1
		add.call(block.call(0.9, 0.2, 0.14), Transform3D.IDENTITY, wood)  # travessa presa na pedra
		for side: float in [-1.0, 1.0]:
			add.call(block.call(0.09, 0.3, 0.05), Transform3D(Basis.IDENTITY, Vector3(side * 0.34, 0.0, 0.09)), iron)  # cinta
			add.call(block.call(0.05, 0.05, 0.22), Transform3D(Basis.IDENTITY, Vector3(side * 0.17, -0.09, 0.17)), iron)  # gancho
			add.call(block.call(0.05, 0.13, 0.05), Transform3D(Basis.IDENTITY, Vector3(side * 0.17, -0.02, 0.27)), iron)
		if s_n == 0:  # picareta pendurada pela cabeca
			add.call(rod.call(1.0, 0.033), Transform3D(Basis.IDENTITY, Vector3(0.0, -0.45, 0.2)), wood)
			for side: float in [-1.0, 1.0]:
				var tip := CylinderMesh.new()
				tip.top_radius = 0.008
				tip.bottom_radius = 0.05
				tip.height = 0.36
				tip.radial_segments = 6
				tip.rings = 1
				add.call(tip, Transform3D(Basis(Vector3.BACK, -side * (PI / 2.0 + 0.24)), Vector3(side * 0.19, 0.015, 0.2)), iron)
			add.call(block.call(0.1, 0.11, 0.1), Transform3D(Basis.IDENTITY, Vector3(0.0, 0.05, 0.2)), iron)
		else:  # no outro sobrou um cabo partido
			add.call(rod.call(0.55, 0.033), Transform3D(Basis(Vector3.BACK, 1.35), Vector3(0.06, -0.035, 0.2)), wood)
		var heap := Vector2(at.x, at.z) + Vector2(out.x, out.z) * 0.55
		for i in 30:
			var far := rng.randf() * rng.randf()
			var q := heap + Vector2.from_angle(rng.randf() * TAU) * far * 1.5
			var long := rng.randf_range(0.26, 0.62) * (1.0 - far * 0.5)
			var y := floor_at(q.x, q.y) + maxf(0.0, 0.3 - far) * rng.randf_range(0.0, 0.8)
			var basis := Basis.from_euler(Vector3(PI / 2.0 + rng.randf_range(-0.7, 0.7), rng.randf() * TAU, rng.randf_range(-0.7, 0.7)))
			shards.append(Transform3D(basis.scaled_local(Vector3(long * 0.34, long, long * 0.24)), Vector3(q.x, y + long * 0.1, q.y)))
			if i % 3 == 0:
				var r := long * rng.randf_range(0.6, 1.0)
				chunks.append(_rock_at(rng, Vector3(q.x, y + r * 0.2, q.y), r, 0.8))
		keep.append(Vector2(at.x, at.z))
		_light(at + out * 1.6 + Vector3.UP * 0.5, Color(1.0, 0.82, 0.6), 0.8, 5.0, BIT)
		s_n += 1
	_scatter("c4_lascas", _crystal(), shards, dull, 45.0, BIT)
	_scatter("c4_lascas_pedra", _boulder(), chunks, loose, 45.0, BIT)
	var rim: Array = []
	for pool: Array in [[Vector2(-7, 7), Vector2(4.6, 4.6)], [Vector2(6, 2), Vector2(3.6, 3.6)]]:
		for i in 46:
			var a := rng.randf() * TAU
			var d := Vector2(sin(a), cos(a))
			var reach := 1.0
			while reach < 6.0 and floor_at(pool[0].x + d.x * reach, pool[0].y + d.y * reach) < 7.83:
				reach += 0.2
			var q: Vector2 = pool[0] + d * (reach + rng.randf_range(-0.15, 0.35))
			var r := rng.randf_range(0.07, 0.24)
			rim.append(_rock_at(rng, Vector3(q.x, floor_at(q.x, q.y) + r * 0.15, q.y), r, 0.7))
	_scatter("c4_pedras_a", _pebble(), rim, loose, 55.0, BIT)
	room["keep"] = keep
	room["tint"] = Vector3(1.6, 1.52, 1.4)
	_formations(rng, room)


# ------------------------------------------------------------ pecas comuns

## Corrente de elos entre dois pontos, com barriga; nao atravessa o chao.
func _chain(name: String, from: Vector3, to: Vector3, sag: float, bit: int, floor_y := -INF, size := 1.0) -> void:
	var link := TorusMesh.new()
	link.inner_radius = 0.017
	link.outer_radius = 0.031
	link.rings = 8
	link.ring_segments = 4
	var path: PackedVector3Array = []
	var total := 0.0
	for i in 25:
		var t := i / 24.0
		var q := from.lerp(to, t) + Vector3.DOWN * sag * 4.0 * t * (1.0 - t)
		q.y = maxf(q.y, floor_y + 0.03)
		if i:
			total += path[i - 1].distance_to(q)
		path.append(q)
	var list: Array = []
	var step := 0.058 * size
	var walked := 0.0
	var next := step * 0.5
	var turn := false
	for i in range(1, path.size()):
		var seg := path[i] - path[i - 1]
		var long := seg.length()
		if long < 0.001:
			continue
		var along := seg / long
		while next <= walked + long:
			var side := along.cross(Vector3.UP if absf(along.y) < 0.95 else Vector3.RIGHT).normalized()
			if turn:
				side = side.rotated(along, PI / 2.0)
			# o anel do torus fica no plano XZ: X de lado, Z no comprimento
			var basis := Basis(side, side.cross(along).normalized() * -1.0, along)
			list.append(Transform3D(basis.scaled_local(Vector3(1.0, 1.0, 1.35) * size), path[i - 1] + along * (next - walked)))
			turn = not turn
			next += step
		walked += long
	_scatter(name, link, list, _plain(Color(0.20, 0.17, 0.15), 0.45, 0.75), 45.0 * sqrt(size) * (1.0 if size < 1.5 else 1.4), bit)


## Fita fina por uma lista de pontos; UV.x leva os metros percorridos.
func _ribbon(st: SurfaceTool, route: Array, width: float) -> void:
	var run := 0.0
	for k in route.size() - 1:
		var a: Vector3 = route[k]
		var b: Vector3 = route[k + 1]
		var d := (b - a).normalized()
		var n := Vector3.UP if absf(d.y) < 0.7 else Vector3.LEFT
		var side := d.cross(n).normalized() * width * 0.5
		var next := run + a.distance_to(b)
		for c: Array in [[a - side, run, 0.0], [a + side, run, 1.0], [b + side, next, 1.0], [a - side, run, 0.0], [b + side, next, 1.0], [b - side, next, 0.0]]:
			st.set_uv(Vector2(c[1], c[2]))
			st.add_vertex(c[0])
		run = next


## Argola chumbada: "n" e o lado de fora da parede. Devolve onde a corrente prende.
func _ring_at(name: String, at: Vector3, n: Vector3, bit: int) -> Vector3:
	var basis := Basis(Vector3.UP, atan2(n.x, n.z))
	_put("c5_argola", Transform3D(basis, at + n * 0.085), bit, name)
	return at + n * 0.085 + basis * Vector3(0.0, -0.10, 0.072)


## Peca torneada: perfil de [raio, altura].
func _lathe(profile: Array, sides := 10) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in profile.size() - 1:
		var a: Vector2 = profile[i]
		var b: Vector2 = profile[i + 1]
		for k in sides:
			var u := Vector3(cos(TAU * k / sides), 0.0, sin(TAU * k / sides))
			var w := Vector3(cos(TAU * (k + 1) / sides), 0.0, sin(TAU * (k + 1) / sides))
			var q := [u * a.x + Vector3.UP * a.y, w * a.x + Vector3.UP * a.y, w * b.x + Vector3.UP * b.y, u * b.x + Vector3.UP * b.y]
			for t: int in [0, 1, 2, 0, 2, 3]:
				st.add_vertex(q[t])
	st.generate_normals()
	return st.commit()


## Pano dobrado largado no chao.
func _blanket(rng: RandomNumberGenerator, wide: float, long: float) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	const N := 9
	var pts: Array = []
	for j in N + 1:
		for i in N + 1:
			var u := i / float(N) - 0.5
			var w := j / float(N) - 0.5
			var h := 0.02 + 0.17 * maxf(0.0, sin(u * 9.0 + w * 4.0)) * (1.0 - absf(w)) + rng.randf_range(0.0, 0.05)
			if w < -0.2:
				h += 0.13
			pts.append(Vector3(u * wide * (1.0 + 0.1 * sin(w * 7.0)), h, w * long * (1.0 + 0.08 * sin(u * 8.0))))
	for j in N:
		for i in N:
			var a := j * (N + 1) + i
			for t: int in [a, a + 1, a + N + 2, a, a + N + 2, a + N + 1]:
				st.set_smooth_group(0)
				st.add_vertex(pts[t])
	st.generate_normals()
	return st.commit()


# ------------------------------------------------------------------ C5

func _c5() -> void:
	const BIT := 16
	const Y := 10.0
	_survey(v.pieces[4][0] as MeshInstance3D)
	var rng := RandomNumberGenerator.new()
	rng.seed = 5505
	var mason := ShaderMaterial.new()
	mason.shader = Shader.new()
	mason.shader.code = MASONRY
	v.prison_mesh.material_override = mason
	var back := func(x: float, side: float, h: float) -> Vector3:  # parede do fundo da cela
		return hit(Vector3(x, Y + h, 50.0 + side * 7.6), Vector3(0, 0, side), 6.0)
	var wall_x := func(z: float, x: float, dir: float, h: float) -> Vector3:  # parede do lado
		return hit(Vector3(x, Y + h, z), Vector3(dir, 0, 0), 5.0)

	# -------- o prisioneiro, na cela fechada do norte, encostado na parede
	var deep: Vector3 = back.call(51.5, 1.0, 0.8)
	var seat := Vector3(51.45, floor_at(51.45, deep.z - 0.55) + 0.028, deep.z - 0.33)
	var face := Basis(Vector3.UP, PI + 0.2)  # olhando para o corredor, meio de lado
	var first := v.pieces.size()
	_put("c5_prisioneiro", Transform3D(face, seat), BIT)
	_hold("preso", first)
	var wrists := [seat + face * Vector3(0.314, 0.317, 0.295), seat + face * Vector3(-0.256, 0.611, 0.443)]
	var i := 0
	for wrist: Vector3 in wrists:
		var out := 1.0 if wrist.x > seat.x else -1.0
		var spot: Vector3 = back.call(seat.x + out * 0.92, 1.0, wrist.y - Y + 0.55)
		var hook := _ring_at("c5_argola_%d" % i, spot, Vector3(0, 0, -1), BIT)
		var chain := v.pieces.size()
		_chain("c5_corrente_%d" % i, hook, wrist + Vector3(out * 0.045, -0.02, 0.03), 0.22, BIT, seat.y)
		_hold("preso", chain)
		i += 1
	# o coletor a um lado, com a linha de luz ate a junta da parede
	var cz := deep.z - 1.25
	var at := Vector3(53.05, floor_at(53.05, cz), cz)
	_put("c5_coletor", Transform3D(Basis(Vector3.UP, 2.4).scaled(Vector3.ONE * 0.68), at - Vector3.UP * 0.02), BIT)
	v._solid_round(at, 0.3, 1.2)
	var pulse := ShaderMaterial.new()
	pulse.shader = Shader.new()
	pulse.shader.code = PULSE
	var route: Array = [at + Vector3(0.3, 0.02, 0.05)]
	for k in 8:  # sobe encostada na rocha ate a junta
		var p: Vector3 = wall_x.call(cz + 0.45, at.x, 1.0, 0.04 + k * 0.19)
		route.append(Vector3(minf(p.x, at.x + 1.6) - 0.02, p.y, p.z))
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	_ribbon(st, route, 0.04)
	_mesh_at("c5_coletor_1", st.commit(), Transform3D.IDENTITY, BIT, pulse)
	_light(at + Vector3(0, 1.45, -0.1), Color(0.6, 0.4, 1.0), 0.32, 1.7, BIT)  # frio so no coletor
	_light(seat + Vector3(0.55, 1.45, -1.5), Color(1.0, 0.74, 0.48), 0.9, 3.6, BIT)  # o filete quente no rosto

	# -------- a outra cela fechada: sombra e uma corrente pendurada
	var far: Vector3 = back.call(54.5, -1.0, 2.0)
	var hung := _ring_at("c5_argola_2", far, Vector3(0, 0, 1), BIT)
	_chain("c5_corrente_2", hung, Vector3(54.62, floor_at(54.6, far.z + 0.6), far.z + 0.55), -0.05, BIT, Y)

	# -------- as cinco abertas, cada uma com um vestigio
	# 1. esteira de palha (45, norte)
	var mat_at := Vector3(45.3, 0.0, 58.7)
	mat_at.y = floor_at(mat_at.x, mat_at.z)
	var mat_box := BoxMesh.new()
	mat_box.size = Vector3(1.9, 0.05, 0.85)
	_mesh_at("c5_esteira", mat_box, Transform3D(Basis(Vector3.UP, 0.12), mat_at + Vector3.UP * 0.025), BIT, _plain(Color(0.30, 0.23, 0.10), 1.0))
	var straw := BoxMesh.new()
	straw.size = Vector3(0.012, 0.008, 0.26)
	var stalks: Array = []
	for k in 420:
		var q := Vector3(rng.randf_range(-0.98, 0.98), rng.randf_range(0.05, 0.075), rng.randf_range(-0.45, 0.45))
		stalks.append(Transform3D(Basis(Vector3.UP, 0.12 + PI / 2.0 + rng.randf_range(-0.5, 0.5)), mat_at + Basis(Vector3.UP, 0.12) * q))
	_scatter("c5_esteira_1", straw, stalks, _plain(Color(0.50, 0.40, 0.17), 1.0), 30.0, BIT)
	# 2. marcas de contagem na parede (58, norte)
	var tally := BoxMesh.new()
	tally.size = Vector3(0.012, 0.17, 0.012)
	var marks: Array = []
	for row in 3:
		for group in 6 - row:
			var z := 56.3 + group * 0.34
			var h := 1.75 - row * 0.27
			for k in 5:
				var zz := z + (k * 0.048 if k < 4 else 0.072)
				var p: Vector3 = wall_x.call(zz, 58.0, -1.0, h + rng.randf_range(-0.012, 0.012))
				var tilt := rng.randf_range(-0.08, 0.08) if k < 4 else 1.05
				marks.append(Transform3D(Basis(Vector3.RIGHT, tilt).scaled_local(Vector3(1.0, 1.0 if k < 4 else 1.25, 1.0)), p + Vector3(0.012, 0, 0)))
	_scatter("c5_marcas", tally, marks, _plain(Color(0.42, 0.39, 0.33), 1.0), 30.0, BIT)
	# 3. tigela e cobertor (64.5, norte)
	var bed := Vector3(64.2, 0.0, 58.6)
	bed.y = floor_at(bed.x, bed.z)
	var cloth := _plain(Color(0.17, 0.065, 0.07), 1.0)
	cloth.cull_mode = BaseMaterial3D.CULL_DISABLED
	_mesh_at("c5_cobertor", _blanket(rng, 1.05, 1.5), Transform3D(Basis(Vector3.UP, -0.4), bed), BIT, cloth)
	var bowl := _lathe([Vector2(0.0, 0.012), Vector2(0.09, 0.0), Vector2(0.16, 0.085), Vector2(0.145, 0.09), Vector2(0.085, 0.022), Vector2(0.0, 0.028)])
	var clay := _plain(Color(0.34, 0.17, 0.09), 0.7)
	clay.cull_mode = BaseMaterial3D.CULL_DISABLED
	var bx := Vector3(65.2, floor_at(65.2, 57.2), 57.2)
	_mesh_at("c5_tigela", bowl, Transform3D(Basis.IDENTITY, bx), BIT, clay)
	# 4. argola partida (48, sul): resto da peca no chao e a corrente caida
	var broke: Vector3 = back.call(48.0, -1.0, 1.25)
	var hang := _ring_at("c5_argola_3", broke, Vector3(0, 0, 1), BIT)
	_chain("c5_corrente_3", hang, Vector3(48.15, hang.y - 0.55, hang.z + 0.04), 0.0, BIT)
	_chain("c5_corrente_4", Vector3(47.5, floor_at(47.5, 41.6) + 0.03, 41.6), Vector3(48.45, floor_at(48.45, 42.3) + 0.03, 42.3), 0.0, BIT)
	var half := TorusMesh.new()
	half.inner_radius = 0.06
	half.outer_radius = 0.09
	half.rings = 10
	half.ring_segments = 5
	_mesh_at("c5_argola_9", half, Transform3D(Basis(Vector3.RIGHT, 0.25), Vector3(48.55, floor_at(48.55, 42.55) + 0.02, 42.55)), BIT, _plain(Color(0.22, 0.16, 0.12), 0.5, 0.7))
	# 5. a de 61 fica vazia

	# -------- o posto de vigia: caixa, lanterna apagada e argolas na alvenaria
	var post := Vector3(44.0, floor_at(44.0, 46.2), 46.2)
	_put("c3_caixa", Transform3D(Basis(Vector3.UP, 0.5), post), BIT, "c5_caixa")
	v._solid_round(post, 0.45, 0.7)
	_put("c1_lanterna", Transform3D(Basis(Vector3.UP, 0.9), post + Vector3(0.05, 0.72, 0.0)), BIT, "c5_lanterna")
	# entulho junto das paredes (o corredor fica livre)
	var rubble: Array = []
	for k in 520:
		var x := rng.randf_range(42.0, 70.5)
		var side := 1.0 if k % 2 else -1.0
		var z := 50.0 + side * (rng.randf_range(3.6, 4.9) if x < 68.0 else rng.randf_range(2.0, 4.9))
		var y := floor_at(x, z)
		if absf(y - Y) > 0.6 or not _open(Vector2(x, z), 1.3):
			continue
		var r := rng.randf_range(0.02, 0.07) * (2.2 if k % 37 == 0 else 1.0)
		rubble.append(_rock_at(rng, Vector3(x, y + r * 0.2, z), r, 0.7))
	_scatter("c5_pedras", _pebble(), rubble, loose, 40.0, BIT)


# ------------------------------------------------------------ seda

## Um fio: fita fina de "a" a "b" com barriga, virada para quem olha no eixo "face".
func _strand(st: SurfaceTool, a: Vector3, b: Vector3, width: float, sag: float, face: Vector3) -> void:
	var side := (b - a).cross(face).normalized() * width * 0.5
	if side.length() < 0.0001:
		side = (b - a).cross(Vector3.UP).normalized() * width * 0.5
	var last := a
	for i in range(1, 5):
		var t := i / 4.0
		var q := a.lerp(b, t) + Vector3.DOWN * sag * 4.0 * t * (1.0 - t)
		for c: Vector3 in [last - side, last + side, q + side, last - side, q + side, q - side]:
			st.set_normal(face)
			st.add_vertex(c)
		last = q


## Teia no plano de normal "face", presa onde os raios saidos de "hub" batem na
## rocha; onde nao ha apoio perto ela fica aberta. "torn": fracao rasgada.
func _web(st: SurfaceTool, rng: RandomNumberGenerator, hub: Vector3, face: Vector3, reach: float, torn: float, arc := Vector2(0, TAU), rays := 18) -> void:
	var u := face.cross(Vector3.UP).normalized()
	var w := u.cross(face).normalized()
	var ends: Array = []
	for i in rays:
		var a := arc.x + (arc.y - arc.x) * (i + rng.randf_range(-0.3, 0.3)) / rays
		var dir := u * cos(a) + w * sin(a)
		var at := hit(hub, dir, reach)
		var ok := hub.distance_to(at) < reach - 0.05 and hub.distance_to(at) > 0.4
		ends.append(at if ok else null)
		if ok:
			_strand(st, hub, at, 0.022, 0.03 * hub.distance_to(at) / 3.0, face)
	for ring in range(1, 9):
		var f := pow(ring / 9.0, 1.15)
		for i in rays:
			var j := (i + 1) % rays
			if arc.y - arc.x < TAU - 0.1 and j == 0:
				continue
			if ends[i] == null or ends[j] == null or rng.randf() < torn:
				continue
			var a := hub.lerp(ends[i], f * rng.randf_range(0.94, 1.04))
			var b := hub.lerp(ends[j], f * rng.randf_range(0.94, 1.04))
			_strand(st, a, b, 0.014, 0.05 * a.distance_to(b), face)


func _silk_mat() -> StandardMaterial3D:
	var m := _plain(Color(0.56, 0.54, 0.49), 0.6)
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.emission_enabled = true
	m.emission = Color(0.075, 0.072, 0.066)
	return m


## Mancha no chao que acompanha o relevo (escurece o que ja esta la).
func _stain(name: String, path: Array, wide: float, bit: int, dark: float) -> void:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var pts: Array = []
	for i in path.size() - 1:
		var a: Vector2 = path[i]
		var b: Vector2 = path[i + 1]
		var n := maxi(1, ceili(a.distance_to(b) / 0.4))
		for k in n:
			pts.append(a.lerp(b, float(k) / n))
	pts.append(path[path.size() - 1])
	var rows: Array = []
	for i in pts.size():
		var d: Vector2 = ((pts[mini(i + 1, pts.size() - 1)] as Vector2) - pts[maxi(i - 1, 0)]).normalized()
		var side := Vector2(-d.y, d.x)
		var row: Array = []
		var fade := minf(1.0, minf(i, pts.size() - 1 - i) / 3.0)
		for k in 5:
			var t := k / 4.0 - 0.5
			var q: Vector2 = pts[i] + side * t * wide
			row.append([Vector3(q.x, floor_at(q.x, q.y) + 0.035, q.y), dark * fade * (1.0 - absf(t) * 2.0)])
		rows.append(row)
	for i in rows.size() - 1:
		for k in 4:
			for c: Array in [rows[i][k], rows[i][k + 1], rows[i + 1][k + 1], rows[i][k], rows[i + 1][k + 1], rows[i + 1][k]]:
				st.set_color(Color(0.02, 0.016, 0.012, c[1]))
				st.add_vertex(c[0])
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.vertex_color_use_as_albedo = true
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	_mesh_at(name, st.commit(), Transform3D.IDENTITY, bit, m)


# ------------------------------------------------------------------ C6

func _c6() -> void:
	const BIT := 32
	const MID := Vector2(62, 10)
	_survey(v.pieces[5][0] as MeshInstance3D)
	var rng := RandomNumberGenerator.new()
	rng.seed = 6606
	var room := {"name": "c6", "mid": MID, "half": Vector2(13.5, 21.0), "floor": 6.0, "bit": BIT, "high": 12.0,
			"tops": 34, "curtains": 14, "bases": 34, "size": 1.2, "tint": Vector3(1.75, 1.72, 1.55)}
	var spikes := _formations(rng, room)
	# onde pinga: deposito claro no chao e a gota na ponta
	var pale := stone.duplicate() as ShaderMaterial
	pale.set_shader_parameter("tint", Vector3(2.1, 2.05, 1.8))
	pale.set_shader_parameter("soil_on", 0.0)
	rock_mats.append(pale)
	var mounds: Array = []
	var drops: Array = []
	var n := 0
	for t: Transform3D in spikes:
		var tip := t.origin + t.basis.y
		if t.basis.y.length() < 1.5 or t.basis.y.y > -t.basis.y.length() * 0.97:
			continue
		n += 1
		if n % 2:
			continue
		var y := floor_at(tip.x, tip.z)
		if tip.y - y < 2.0 or tip.y - y > 11.0:
			continue
		var r := rng.randf_range(0.28, 0.6)
		mounds.append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU).scaled_local(Vector3(r, r * 0.22, r * rng.randf_range(0.7, 1.0))), Vector3(tip.x, y, tip.z)))
		drops.append(Transform3D(Basis.IDENTITY.scaled(Vector3(0.035, 0.055, 0.035)), tip + Vector3.DOWN * 0.05))
	_scatter("c6_depositos", _boulder(), mounds, pale, 60.0, BIT)
	var wet := _plain(Color(0.55, 0.65, 0.7), 0.05)
	wet.metallic_specular = 0.9
	_scatter("c6_gotas", _pebble(), drops, wet, 30.0, BIT)
	# o primeiro indicio do ninho: um fio palido entre duas formacoes altas
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var a := hit(Vector3(56.0, 13.5, 10.0), Vector3.UP, 12.0) + Vector3.DOWN * 1.0
	var b := hit(Vector3(68.5, 13.0, 6.0), Vector3.UP, 12.0) + Vector3.DOWN * 1.2
	_strand(st, a, b, 0.045, 0.9, Vector3(0, 0, 1))
	_strand(st, a.lerp(b, 0.35) + Vector3.DOWN * 0.8, a + Vector3.UP * 0.5, 0.022, 0.15, Vector3(0, 0, 1))
	# depois, uma teia pequena e rompida, com a claridade atras
	# no vao entre a coluna e a parede, so na metade de cima: passa-se por baixo
	var hub := Vector3(51.2, floor_at(51.2, 5.0) + 3.7, 5.0)
	_web(st, rng, hub, Vector3(0.2, 0, 1).normalized(), 5.0, 0.3, Vector2(-0.45, PI + 0.45), 14)
	_light(hub + Vector3(-0.3, 0.3, -1.6), Color(0.75, 0.86, 1.0), 1.6, 5.0, BIT)
	_mesh_at("c6_fio", st.commit(), Transform3D.IDENTITY, BIT, _silk_mat())


# ------------------------------------------------------------------ C7

func _c7() -> void:
	const BIT := 64
	const MID := Vector2(-60, 2)
	_survey(v.pieces[6][0] as MeshInstance3D)
	var rng := RandomNumberGenerator.new()
	rng.seed = 7707
	var room := {"name": "c7", "mid": MID, "half": Vector2(15.5, 18.5), "floor": 5.0, "bit": BIT, "high": 11.5,
			"tops": 14, "curtains": 6, "bases": 22, "size": 0.8, "tint": Vector3(1.3, 1.36, 1.45), "gravel": 260}
	_formations(rng, room)
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	# a parede de seda antiga, no alto e de lado, contra a luz
	var hub := Vector3(-65.5, floor_at(-65.5, 11.0) + 4.6, 11.0)
	_web(st, rng, hub, Vector3(0, 0, 1), 9.0, 0.12, Vector2(0, TAU), 24)
	_web(st, rng, hub + Vector3(2.6, 1.4, -0.7), Vector3(0.25, 0, 1).normalized(), 6.0, 0.3, Vector2(0, TAU), 16)
	_light(hub + Vector3(-0.6, 0.4, -2.0), Color(0.78, 0.84, 1.0), 1.5, 7.0, BIT)
	# teias incompletas nos cantos, presas no teto, na parede e no chao
	var webs := 0
	for c: Array in [[40.0, 4.2], [130.0, 2.4], [205.0, 5.0], [318.0, 3.0]]:
		var w := _on_wall(room, deg_to_rad(c[0]), c[1])
		if w.is_empty():
			continue
		var out: Vector3 = w[1]
		var at: Vector3 = w[0] - out * 1.5
		at.y = maxf(at.y, floor_at(at.x, at.z) + 2.2)
		_web(st, rng, at, out.cross(Vector3.UP).normalized(), 5.0, 0.25, Vector2(0, TAU), 16)
		webs += 1
	_mesh_at("c7_teia", st.commit(), Transform3D.IDENTITY, BIT, _silk_mat())

	# as posturas: duas na parte protegida, uma num nicho de lado
	var lay := func(x: float, z: float, turn: float, size: float, n: int) -> void:
		var at := Vector3(x, floor_at(x, z) - 0.03, z)
		_put("c7_postura", Transform3D(Basis(Vector3.UP, turn).scaled_local(Vector3.ONE * size), at), BIT, "c7_postura_%d" % n)
		v._solid_round(at, 0.55 * size, 0.7 * size)
	lay.call(-69.5, -8.5, 0.4, 1.1, 0)
	lay.call(-66.5, -12.0, 2.3, 0.9, 1)
	lay.call(-71.5, 7.0, 4.0, 0.72, 2)
	# cascas vazias junto a margem seca
	for c: Array in [[-52.5, -4.0, 0.5, 1.0], [-50.5, -1.5, 3.4, 0.7], [-54.0, -7.5, 1.9, 0.8]]:
		_put("c7_casca", Transform3D(Basis(Vector3.UP, c[2]).scaled_local(Vector3.ONE * c[3]), Vector3(c[0], floor_at(c[0], c[1]), c[1])), BIT, "c7_casca_%d" % int(c[2] * 10))
	# quatro casulos em alturas diferentes, pendurados pelo topo
	var threads := SurfaceTool.new()
	threads.begin(Mesh.PRIMITIVE_TRIANGLES)
	var k := 0
	for c: Array in [[-65.0, -5.0, 2.5, 1.0], [-55.5, 6.5, 3.7, 0.85], [-68.0, 3.0, 4.6, 1.15], [-56.0, -10.5, 3.1, 0.75]]:
		var ground := floor_at(c[0], c[1])
		var top := Vector3(c[0], ground + c[2], c[1])
		var roof := hit(top, Vector3.UP, 16.0)
		_put("c7_casulo", Transform3D(Basis(Vector3.UP, k * 1.7).scaled_local(Vector3.ONE * c[3]), top), BIT, "c7_casulo_%d" % k)
		_strand(threads, top, roof, 0.028, 0.0, Vector3(0, 0, 1))
		for i in 3:
			var foot: Vector3 = top + Vector3.DOWN * (0.35 * float(c[3]))
			_strand(threads, foot, roof + Vector3(cos(i * 2.1 + k), 0.0, sin(i * 2.1 + k)) * 0.9, 0.013, 0.0, Vector3(cos(i * 2.1), 0, sin(i * 2.1)))
		k += 1
	# o cesto do mineiro, meio coberto de fios: da a escala
	var basket := Vector3(-55.5, floor_at(-55.5, 11.0), 11.0)
	_put("c7_cesto", Transform3D(Basis(Vector3.UP, 1.1), basket), BIT)
	v._solid_round(basket, 0.34, 0.5)
	# fios rentes ao chao em volta das posturas
	for i in 60:
		var c: Vector2 = [Vector2(-68.5, -10.0), Vector2(-71.0, 6.5), Vector2(-55.5, 11.0)][i % 3 if i % 5 else 0]
		var a := c + Vector2.from_angle(rng.randf() * TAU) * rng.randf_range(0.3, 1.4)
		var b := a + Vector2.from_angle((a - c).angle() + rng.randf_range(-0.6, 0.6)) * rng.randf_range(0.5, 1.7)
		if not _open(b, 1.3):
			continue
		_strand(threads, Vector3(a.x, floor_at(a.x, a.y) + 0.16, a.y), Vector3(b.x, floor_at(b.x, b.y) + 0.02, b.y), 0.008, 0.02, Vector3.UP)
	# o lugar mais fundo: a cama vazia, a seda rompida e o rasto de arrasto
	var nest := Vector2(-62.5, -12.5) if _open(Vector2(-62.5, -12.5), 2.6) else Vector2(-66.0, -3.0)
	for i in 34:
		var a := rng.randf() * TAU
		var from := nest + Vector2.from_angle(a) * rng.randf_range(1.5, 2.1)
		var to := nest + Vector2.from_angle(a + rng.randf_range(-0.35, 0.35)) * rng.randf_range(2.2, 3.4)
		_strand(threads, Vector3(from.x, floor_at(from.x, from.y) + rng.randf_range(0.05, 0.35), from.y), Vector3(to.x, floor_at(to.x, to.y) + 0.03, to.y), 0.014, 0.03, Vector3.UP)
	_mesh_at("c7_fios", threads.commit(), Transform3D.IDENTITY, BIT, _silk_mat())
	var circle: Array = []
	for i in 5:
		circle.append(nest + Vector2(-1.7 + i * 0.85, 0.0))
	_stain("c7_rastro", circle, 3.4, BIT, 0.8)
	for off: float in [-0.75, 0.1, 0.9]:
		var trail: Array = []
		for i in 7:
			var t := i / 6.0
			trail.append(nest + Vector2(lerpf(0.4, 7.5, t), off * (1.0 + t * 0.5) - 3.4 * t * t))
		_stain("c7_rastro_%d" % int(off * 10 + 20), trail, 0.5, BIT, 0.65)


func _timber(mesh: MeshInstance3D) -> void:
	var wood := ShaderMaterial.new()
	wood.shader = Shader.new()
	wood.shader.code = TIMBER
	var old := mesh.mesh.surface_get_material(0) as ShaderMaterial
	wood.set_shader_parameter("tex_color", old.get_shader_parameter("tex_color"))
	wood.set_shader_parameter("tex_normal", old.get_shader_parameter("tex_normal"))
	mesh.material_override = wood


# ------------------------------------------------------------------ C8

func _c8() -> void:
	const BIT := 128
	const MID := Vector2(0, -45)
	_survey(v.pieces[7][0] as MeshInstance3D)
	var rng := RandomNumberGenerator.new()
	rng.seed = 8808
	var water := ShaderMaterial.new()
	water.shader = Shader.new()
	water.shader.code = DEEP_WATER
	v.lake_mesh.material_override = water
	_timber(v.deck_mesh)
	var cascade := ShaderMaterial.new()
	cascade.shader = Shader.new()
	cascade.shader.code = CASCADE
	for i in range(1, v.falls.size()):
		v.falls[i].material_override = cascade
	# tres coletores pequenos, ja meio tomados pela pedra, com fios para o teto
	var net := ShaderMaterial.new()
	net.shader = Shader.new()
	net.shader.code = NET
	var crust := stone.duplicate() as ShaderMaterial
	crust.set_shader_parameter("tint", Vector3(1.9, 1.85, 1.75))
	crust.set_shader_parameter("soil_on", 0.0)
	rock_mats.append(crust)
	var crusts: Array = []
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var keep: Array = []
	var n := 0
	for want: Vector2 in [Vector2(15.2, -50.6), Vector2(-14.8, -36.4), Vector2(-10.6, -55.0)]:
		var spot := want
		for k in 40:  # procura chao seco por perto
			if floor_at(spot.x, spot.y) > 0.3:
				break
			spot = want + Vector2.from_angle(k * 2.4) * (0.15 * k)
		var at := Vector3(spot.x, floor_at(spot.x, spot.y), spot.y)
		_put("c5_coletor", Transform3D(Basis(Vector3.UP, n * 2.1).scaled(Vector3.ONE * 0.55), at - Vector3.UP * 0.05), BIT, "c8_coletor_%d" % n)
		v._solid_round(at, 0.27, 1.0)
		keep.append(spot)
		for i in 14:
			var a := rng.randf() * TAU
			var far := rng.randf_range(0.18, 0.5)
			var r := rng.randf_range(0.09, 0.24)
			var y := r * 0.3 + (0.25 if i < 3 else 0.0)
			crusts.append(_rock_at(rng, at + Vector3(cos(a) * far, y, sin(a) * far), r, 0.8))
		var top := at + Vector3.UP * 0.92
		for i in 3:  # fios que somem nas fissuras do teto
			var a := n * 2.1 + i * 2.2
			var off := Vector3(cos(a), 0.0, sin(a))
			var roof := hit(top + off * rng.randf_range(2.0, 6.0), Vector3.UP, 30.0)
			var route: Array = []
			for k in 13:
				var t := k / 12.0
				var q := top.lerp(roof, t)
				q += off * sin(t * PI) * 1.2 + Vector3.DOWN * sin(t * PI) * 1.6 * (1.0 - t)
				route.append(q)
			_ribbon(st, route, 0.035)
		var lay: Array = [at + Vector3(0, 0.35, 0)]  # e um pela pedra, rente ao chao
		var dir := Vector2.from_angle(n * 2.1 + 4.0)
		for k in range(1, 12):
			var q := spot + dir.rotated(sin(k * 1.7) * 0.3) * k * 0.42
			var y := floor_at(q.x, q.y)
			if y < -0.2:
				break
			lay.append(Vector3(q.x, y + 0.04, q.y))
		if lay.size() > 1:
			_ribbon(st, lay, 0.04)
		n += 1
	_mesh_at("c8_fios", st.commit(), Transform3D.IDENTITY, BIT, net)
	_scatter("c8_crostas", _boulder(), crusts, crust, 70.0, BIT)
	var room := {"name": "c8", "mid": MID, "half": Vector2(32.0, 27.0), "floor": 1.2, "bit": BIT, "high": 22.0, "keep": keep,
			"tops": 34, "curtains": 24, "bases": 44, "size": 1.7, "gravel": 500, "water": 0.3, "tint": Vector3(1.5, 1.65, 1.7)}
	_formations(rng, room)


# ------------------------------------------------------------------ C10

func _c10() -> void:
	const BIT := 128
	_survey(v.pieces[7][0] as MeshInstance3D)
	var mid := Vector3(-45.5, 1.2, -52.0)
	var side := func(x: float, z: float, dir: Vector3, h: float) -> Vector3:  # parede da camara
		return hit(Vector3(x, floor_at(x, z) + h, z), dir, 9.0)
	# a mesa de estudos encostada na parede do norte
	var w: Vector3 = side.call(-46.2, mid.z, Vector3(0, 0, -1), 0.8)
	var table := Vector3(-46.2, floor_at(-46.2, w.z + 0.75), w.z + 0.66)
	_put("c10_mesa", Transform3D(Basis.IDENTITY, table), BIT)
	_solid_at(table, Vector3(1.85, 0.9, 0.95))
	# o coletor apagado no nicho ao lado
	var nook := Vector3(-48.4, 0.0, w.z + 0.75)
	nook.y = floor_at(nook.x, nook.z)
	_put("c5_coletor", Transform3D(Basis(Vector3.UP, 0.7).scaled(Vector3.ONE * 0.6), nook), BIT, "c10_coletor")
	v._solid_round(nook, 0.3, 1.1)
	# o armario de documentos na parede do sul
	var s: Vector3 = side.call(-46.8, mid.z, Vector3(0, 0, 1), 0.8)
	var cab := Vector3(-46.8, floor_at(-46.8, s.z - 0.45), s.z - 0.38)
	_put("c10_armario", Transform3D(Basis(Vector3.UP, PI), cab), BIT)
	_solid_at(cab, Vector3(1.05, 1.7, 0.5))
	# a planta da vila na parede do fundo, presa em duas varas
	var deep := -INF
	for dz: float in [-0.8, 0.0, 0.8]:
		for h: float in [1.0, 1.75, 2.5]:
			deep = maxf(deep, (side.call(mid.x, mid.z + dz, Vector3(-1, 0, 0), h) as Vector3).x)
	var chart := Vector3(deep + 0.14, floor_at(deep + 0.6, mid.z) + 1.72, mid.z)
	var sheet := QuadMesh.new()
	sheet.size = Vector2(1.7, 1.275)
	var parchment := StandardMaterial3D.new()
	parchment.albedo_texture = load(DIR + "c10_mapa.png")
	parchment.roughness = 0.95
	parchment.metallic_specular = 0.1
	parchment.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	_mesh_at("c10_mapa", sheet, Transform3D(Basis(Vector3.UP, PI / 2.0), chart), BIT, parchment)
	var rod := CylinderMesh.new()
	rod.top_radius = 0.028
	rod.bottom_radius = 0.028
	rod.height = 1.84
	rod.radial_segments = 8
	rod.rings = 1
	for e: float in [-1.0, 1.0]:
		_mesh_at("c10_mapa_%d" % int(e + 2), rod, Transform3D(Basis(Vector3.RIGHT, PI / 2.0), chart + Vector3(0.01, e * 0.65, 0)), BIT, _plain(Color(0.16, 0.09, 0.05), 0.5))
	# o pano bordo dobrado em cima de uma caixa
	var box := Vector3(-43.6, 0.0, w.z + 0.7)
	box.y = floor_at(box.x, box.z)
	_put("c3_caixa", Transform3D(Basis(Vector3.UP, -0.3).scaled(Vector3.ONE * 0.6), box), BIT, "c10_caixa")
	var wine := _plain(Color(0.17, 0.035, 0.045), 0.95)
	for i in 3:
		var fold := BoxMesh.new()
		fold.size = Vector3(0.46 - i * 0.03, 0.035, 0.32 - i * 0.02)
		_mesh_at("c10_pano_%d" % i, fold, Transform3D(Basis(Vector3.UP, -0.3 + i * 0.08), box + Vector3(0.0, 0.31 + i * 0.036, 0.0)), BIT, wine)
	# um unico foco quente, de lado, sobre os papeis
	var lamp := SpotLight3D.new()
	lamp.position = table + Vector3(1.7, 2.5, 0.9)
	lamp.light_color = Color(1.0, 0.72, 0.42)
	lamp.light_energy = 4.0
	lamp.spot_range = 6.0
	lamp.spot_angle = 40.0
	lamp.shadow_enabled = false
	v.add_child(lamp)
	lamp.look_at_from_position(lamp.position, table + Vector3(-0.2, 0.8, 0.0))
	v.pieces.append([lamp, BIT])
	_light(Vector3(deep + 1.5, chart.y + 0.4, mid.z), Color(1.0, 0.76, 0.5), 0.55, 3.2, BIT)


func _solid_at(at: Vector3, size: Vector3) -> void:
	v._solid(Transform3D.IDENTITY, size, at + Vector3.UP * size.y / 2.0)


# ------------------------------------------------------------------ C9

func _mason() -> ShaderMaterial:
	var mason := ShaderMaterial.new()
	mason.shader = Shader.new()
	mason.shader.code = MASONRY
	mason.set_shader_parameter("arena", Caverna.ARENA)
	return mason


func _c9() -> void:
	const BIT := 256
	var arena := Caverna.ARENA
	var floor_y := arena.y
	_survey(v.pieces[8][0] as MeshInstance3D)
	var rng := RandomNumberGenerator.new()
	rng.seed = 9909
	var mason := _mason()
	v.sanct_mesh.material_override = mason

	# o Conselheiro, de pe no eixo da ponte
	var boss := Vector3(0.0, floor_y + 0.05, -123.0)
	var first := v.pieces.size()
	_put("c9_conselheiro", Transform3D(Basis.IDENTITY, boss), BIT)
	# corpo a parte: e um personagem, quem assumir a luta remove este no
	var body := StaticBody3D.new()
	body.name = "c9_conselheiro_corpo"
	var shape := CollisionShape3D.new()
	var capsule := CylinderShape3D.new()
	capsule.radius = 0.3
	capsule.height = 1.8
	shape.shape = capsule
	body.add_child(shape)
	body.position = boss + Vector3.UP * 0.9
	v.add_child(body)
	# bengala destacavel, madeira escura com um anel de bronze
	var cane := CylinderMesh.new()
	cane.top_radius = 0.018
	cane.bottom_radius = 0.013
	cane.height = 0.96
	cane.radial_segments = 8
	cane.rings = 1
	_mesh_at("c9_conselheiro_1", cane, Transform3D(Basis(Vector3.RIGHT, -0.07), boss + Vector3(0.295, 0.47, 0.07)), BIT, _plain(Color(0.055, 0.032, 0.022), 0.35))
	var band := TorusMesh.new()
	band.inner_radius = 0.014
	band.outer_radius = 0.028
	band.rings = 12
	band.ring_segments = 6
	_mesh_at("c9_conselheiro_2", band, Transform3D(Basis(Vector3.RIGHT, -0.07), boss + Vector3(0.295, 0.82, 0.045)), BIT, _plain(Color(0.45, 0.30, 0.12), 0.35, 0.85))
	# o mesmo compasso da linha de C5, no antebraco enfaixado
	var pulse := ShaderMaterial.new()
	pulse.shader = Shader.new()
	pulse.shader.code = PULSE
	var arm := SurfaceTool.new()
	arm.begin(Mesh.PRIMITIVE_TRIANGLES)
	_ribbon(arm, [boss + Vector3(-0.305, 1.13, 0.035), boss + Vector3(-0.318, 1.03, 0.06), boss + Vector3(-0.322, 0.95, 0.085)], 0.018)
	_mesh_at("c9_conselheiro_3", arm.commit(), Transform3D.IDENTITY, BIT, pulse)
	_light(boss + Vector3(0.8, 2.9, 2.2), Color(1.0, 0.70, 0.38), 1.5, 6.5, BIT)  # ambar no rosto
	_hold("conselheiro", first)
	for i in 4:  # encaixes para os apendices da transformacao (parte futura)
		var mark := Marker3D.new()
		mark.name = "c9_encaixe_%d" % i
		mark.position = boss + Vector3((-0.12 if i % 2 == 0 else 0.12), 1.46 if i < 2 else 1.22, -0.17)
		v.add_child(mark)

	# o altar, partido no meio para deixar o caminho do portao livre
	for e: float in [-1.0, 1.0]:
		var k := MeshKit.new()
		k.box(Vector3(1.85, 1.0, 0.95), Vector3(0, 0.4, 0), Caverna.BLOCK)
		k.box(Vector3(2.1, 0.22, 1.2), Vector3(e * 0.03, 1.01, 0), Caverna.BLOCK.lightened(0.3))
		k.box(Vector3(0.45, 0.14, 0.5), Vector3(-e * 1.25, 0.07, 0.4), Caverna.BLOCK, e * 0.5)
		var at := Vector3(e * 2.1, floor_y, -128.8)
		var half := v._place(k, at.x, at.z, 0.0, at.y)
		half.name = "c9_altar_%d" % int(e + 2)
		half.material_override = mason
		v.pieces.append([half, BIT])
		v._solid(Transform3D.IDENTITY, Vector3(2.05, 1.3, 1.15), at + Vector3.UP * 0.5)

	# os dois coletores, fora da area de luta
	var tops: Array = []
	for e: float in [-1.0, 1.0]:
		var at := Vector3(e * 4.3, floor_at(e * 4.3, -128.2), -128.2)
		_put("c5_coletor", Transform3D(Basis(Vector3.UP, e * 1.3).scaled(Vector3.ONE * 0.85), at), BIT, "c9_coletor_%d" % int(e + 2))
		v._solid_round(at, 0.4, 1.5)
		tops.append(at + Vector3.UP * 1.45)

	# a Aranha, recolhida e presa na parede do fundo, bem acima do altar
	var back := hit(Vector3(0.0, 14.0, -120.0), Vector3(0, 0, -1), 24.0).z
	var turn := Basis(Vector3.RIGHT, deg_to_rad(78.0))
	var seat := Vector3(0.0, 15.2, maxf(back + 0.6, -137.5))
	var spider := Transform3D(turn.scaled(Vector3.ONE * 1.18), seat)
	first = v.pieces.size()
	_put("c9_aranha_ametista", spider, BIT)
	var knees := [Vector3(-1.475, 2.854, 2.100), Vector3(-2.110, 3.195, 1.577), Vector3(-2.448, 3.564, 0.285), Vector3(-2.753, 4.207, -1.411),
			Vector3(1.392, 2.889, 2.095), Vector3(2.071, 3.052, 1.546), Vector3(2.526, 3.561, 0.273), Vector3(2.940, 4.014, -1.576)]
	var feet := [Vector3(-1.735, 0.828, 2.854), Vector3(-2.957, 0.408, 2.273), Vector3(-3.716, 0.288, 0.513), Vector3(-3.962, 0.543, -2.196),
			Vector3(1.575, 0.858, 2.872), Vector3(2.867, 0.430, 2.202), Vector3(3.628, 0.726, 0.445), Vector3(3.979, 0.442, -2.523)]
	var heart := spider * Vector3(0.0, 2.1, 0.0)
	for i in 8:  # uma corrente por pata, ate a rocha
		var joint: Vector3 = spider * ((knees[i] as Vector3).lerp(feet[i], 0.55))
		var away := joint - heart
		away.z = 0.0
		var from := joint + Vector3(0, 0, 0.1)
		var anchor := hit(from, (away.normalized() * 1.0 + Vector3(0, 0, -0.45)).normalized(), 16.0)
		_chain("c9_corrente_%d" % i, anchor, joint, 0.35, BIT, -INF, 3.0)
		_ring_at("c9_corrente_%d" % (i + 20), anchor, Vector3(0, 0, 1), BIT)
	_light(Vector3(-2.0, 17.0, seat.z + 7.5), Color(0.55, 0.72, 1.0), 2.2, 13.0, BIT)  # frio no dorso

	# o fluxo: da Aranha aos coletores e deles ao broche
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var buckle := boss + Vector3(0.0, 1.06, 0.2)
	for i in 2:
		var top: Vector3 = tops[i]
		var a: Array = []
		var b: Array = []
		for k in 17:
			var t := k / 16.0
			a.append(heart.lerp(top, t) + Vector3(sin(t * PI) * (-1.2 if i == 0 else 1.2), sin(t * PI) * -1.0, sin(t * PI) * 1.2))
			var side := Vector3(-0.35 if i == 0 else 0.35, 0.0, 0.15)
			b.append(top.lerp(buckle, t) + side * sin(t * PI) + Vector3.DOWN * sin(t * PI) * 0.55)
		_ribbon(st, a, 0.09)
		_ribbon(st, b, 0.035)
	_mesh_at("c9_coletor_9", st.commit(), Transform3D.IDENTITY, BIT, pulse)
	_hold("presa", first)
	# solta: a mesma Aranha no meio da arena, apagada ate a primeira vitoria
	first = v.pieces.size()
	var loose_at := Vector3(0.0, floor_y + 0.67, -117.0)
	_put("c9_aranha_ametista", Transform3D(Basis.IDENTITY, loose_at), BIT, "c9_aranha_ametista_9")
	_light(loose_at + Vector3(-2.0, 6.0, 3.0), Color(0.55, 0.72, 1.0), 1.8, 12.0, BIT)
	_hold("solta", first)

	# braseiros em pares; a chama e a do proprio jogo (sem luz propria)
	var fire := Torches.new()
	var n := 0
	for spot: Vector2 in [Vector2(-6.2, -127.0), Vector2(6.2, -127.0), Vector2(-5.0, -97.4), Vector2(5.0, -97.4)]:
		var at := Vector3(spot.x, floor_at(spot.x, spot.y), spot.y)
		_put("c9_braseiro", Transform3D(Basis(Vector3.UP, n * 1.9), at), BIT, "c9_braseiro_%d" % n)
		v._solid_round(at, 0.42, 1.3)
		fire.spots.append(at + Vector3.UP * 1.27)
		fire.sizes.append(0.95)
		n += 1
	v.add_child(fire)
	v.pieces.append([fire, BIT])

	# dois estandartes nos pilares; um deles mais baixo e torto
	for e: Array in [[105.0, 1.25, 7.6, 0.0], [255.0, 1.12, 6.9, 0.05]]:
		var a := deg_to_rad(e[0])
		var d := Vector3(sin(a), 0.0, cos(a))
		var at := arena + d * (17.2 - 1.36) + Vector3.UP * float(e[2])
		var face := Basis(Vector3.UP, atan2(-d.x, -d.z)) * Basis(Vector3.BACK, e[3])
		_put("c9_estandarte", Transform3D(face.scaled_local(Vector3.ONE * float(e[1])), at), BIT, "c9_estandarte_%d" % int(e[0]))
	# ametista brotando no pe dos quatro pilares da moldura
	var gem := ShaderMaterial.new()
	gem.shader = Shader.new()
	gem.shader.code = CRYSTAL
	var gems: Array = []
	for deg: float in [75.0, 105.0, 255.0, 285.0]:
		var a := deg_to_rad(deg)
		var d := Vector3(sin(a), 0.0, cos(a))
		var foot := arena + d * (17.2 - 1.25) + Vector3.UP * 1.6
		for i in 9:
			var side := d.cross(Vector3.UP) * rng.randf_range(-0.8, 0.8)
			var dir := (-d * rng.randf_range(0.2, 0.9) + Vector3.UP + side * 0.5).normalized()
			var long := rng.randf_range(0.25, 0.85)
			gems.append(Transform3D(Basis(Quaternion(Vector3.UP, dir)).scaled_local(Vector3(long * 0.16, long, long * 0.16)), foot + side + Vector3.UP * rng.randf_range(-0.1, 0.25)))
	_scatter("c9_cristais", _crystal(), gems, gem, 70.0, BIT)

	var room := {"name": "c9", "mid": Vector2(0, -112), "half": Vector2(24.0, 24.0), "floor": 1.6, "bit": BIT, "high": 23.0,
			"tops": 34, "curtains": 18, "bases": 34, "size": 1.5, "gravel": 260, "water": 0.3, "back_free": 0.75,
			"hollow": Vector2(0, -112), "hollow_r": 18.2, "tint": Vector3(1.45, 1.35, 1.55)}
	_formations(rng, room)


# ------------------------------------------------------------------ C11

func _c11() -> void:
	const BIT := 384  # visto do lago e do santuario
	var mason := _mason()
	v.bridge_mesh.material_override = mason
	var deck := func(z: float) -> float: return v.bridge_height(z)
	# dois postes antigos na chegada e a corrente de um lado so, ate o meio
	for e: float in [-1.0, 1.0]:
		var k := MeshKit.new()
		var tall := 2.1 if e < 0 else 1.55  # um deles quebrado
		k.box(Vector3(0.52, 0.3, 0.52), Vector3(0, 0.1, 0), Caverna.BLOCK)
		k.box(Vector3(0.32, tall, 0.32), Vector3(0, tall / 2.0 + 0.1, 0), Caverna.BLOCK)
		if e < 0:
			k.box(Vector3(0.46, 0.18, 0.46), Vector3(0, tall + 0.17, 0), Caverna.BLOCK)
		var at := Vector3(e * 2.55, deck.call(-69.0), -69.0)
		var post := v._place(k, at.x, at.z, 0.0, at.y)
		post.name = "c11_poste_%d" % int(e + 2)
		post.material_override = mason
		v.pieces.append([post, BIT])
	var z := -69.0
	var i := 0
	while z > -81.0:
		var next := z - 3.0
		_chain("c11_corrente_%d" % i, Vector3(-2.5, deck.call(z) + (1.7 if i == 0 else 1.12), z), Vector3(-2.5, deck.call(next) + 1.12, next), 0.36, BIT, deck.call((z + next) / 2.0), 1.6)
		z = next
		i += 1
	_chain("c11_corrente_9", Vector3(-2.5, deck.call(-81.0) + 1.1, -81.0), Vector3(-2.2, deck.call(-82.0), -82.0), 0.05, BIT, deck.call(-82.0), 1.6)
	# uma bainha vazia, largada contra a mureta
	var lacquer := _plain(Color(0.085, 0.012, 0.014), 0.22, 0.1)
	var brass := _plain(Color(0.55, 0.38, 0.13), 0.35, 0.7)
	var foot := Vector3(1.55, deck.call(-82.5) + 0.04, -82.5)
	var head := Vector3(2.68, deck.call(-83.5) + 0.62, -83.5)
	var point := func(t: float) -> Vector3:  # curva leve, como a da espada
		return foot.lerp(head, t) + Vector3(0.0, 0.0, 0.11 * sin(PI * t))
	_mesh_at("c11_bainha", _tube(point, 0.0, 1.0, 0.038, 12), Transform3D.IDENTITY, BIT, lacquer)
	var n := 0
	for band: Array in [[0.0, 0.07, 0.046], [0.7, 0.735, 0.044], [0.95, 1.01, 0.047]]:
		_mesh_at("c11_bainha_%d" % n, _tube(point, band[0], band[1], band[2], 2), Transform3D.IDENTITY, BIT, brass)
		n += 1
	var cord := _plain(Color(0.20, 0.05, 0.08), 0.9)
	var knot: Vector3 = point.call(0.72)
	var drop := func(t: float) -> Vector3:
		return knot + Vector3(-0.3 * t, -0.34 * sin(t * 1.9), 0.22 * t * t)
	_mesh_at("c11_bainha_3", _tube(drop, 0.0, 1.0, 0.011, 10), Transform3D.IDENTITY, BIT, cord)


## Cano liso seguindo uma curva point(t), do trecho a ate b.
func _tube(point: Callable, a: float, b: float, radius: float, steps: int) -> ArrayMesh:
	const SIDES := 8
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var rings: Array = []
	for i in steps + 1:
		var t := lerpf(a, b, float(i) / steps)
		var at: Vector3 = point.call(t)
		var dir: Vector3 = ((point.call(t + 0.01) as Vector3) - (point.call(t - 0.01) as Vector3)).normalized()
		var side := dir.cross(Vector3.UP).normalized()
		var up := side.cross(dir)
		var ring: Array = []
		for k in SIDES:
			var ang := TAU * k / SIDES
			ring.append([at + (side * cos(ang) + up * sin(ang)) * radius, side * cos(ang) + up * sin(ang), at])
		rings.append(ring)
	var put := func(v0: Array, v1: Array, v2: Array) -> void:
		var n: Vector3 = (v0[1] as Vector3) + (v1[1] as Vector3) + (v2[1] as Vector3)
		var tri := [v0, v1, v2]
		if ((v1[0] - v0[0]) as Vector3).cross(v2[0] - v0[0]).dot(n) > 0.0:
			tri = [v0, v2, v1]  # frente no sentido horario
		for q: Array in tri:
			st.set_normal(q[1])
			st.add_vertex(q[0])
	for i in steps:
		for k in SIDES:
			var j := (k + 1) % SIDES
			put.call(rings[i][k], rings[i][j], rings[i + 1][j])
			put.call(rings[i][k], rings[i + 1][j], rings[i + 1][k])
	for e in [0, steps]:  # tampas
		var dir: Vector3 = ((point.call(b) as Vector3) - (point.call(a) as Vector3)).normalized() * (-1.0 if e == 0 else 1.0)
		var mid := [rings[e][0][2], dir]
		for k in SIDES:
			put.call(mid, [rings[e][k][0], dir], [rings[e][(k + 1) % SIDES][0], dir])
	return st.commit()


# ------------------------------------------------------------------ C12

func _c12() -> void:
	const BIT := 256
	_survey(v.pieces[8][0] as MeshInstance3D)
	var rng := RandomNumberGenerator.new()
	rng.seed = 1212
	var ground := v.ground(0, -134)
	var mark := ShaderMaterial.new()
	mark.shader = Shader.new()
	mark.shader.code = RELIEF
	mark.set_shader_parameter("mark", load(DIR + "c9_simbolo.png"))
	var plate := QuadMesh.new()
	plate.size = Vector2(1.3, 2.17)
	_mesh_at("c12_relevo", plate, Transform3D(Basis.IDENTITY, Vector3(3.4, ground + 3.0, -133.08)), BIT, mark)
	# pedra natural caida dos dois lados do tunel; o violeta acaba aqui
	var rocks: Array = []
	for i in 260:
		var side := 1.0 if i % 2 else -1.0
		var z := rng.randf_range(-143.0, -135.5)
		var from := Vector3(0.0, floor_at(0.0, z) + 0.4, z)
		var w := hit(from, Vector3(side, 0, 0), 8.0)
		var x := w.x - side * rng.randf_range(0.1, 0.9)
		if absf(x) < 1.6:
			continue
		var r := rng.randf_range(0.04, 0.16) * (2.4 if i % 41 == 0 else 1.0)
		rocks.append(_rock_at(rng, Vector3(x, floor_at(x, z) + r * 0.2, z), r, 0.75))
	_scatter("c12_pedras", _boulder(), rocks, loose, 45.0, BIT)


# ------------------------------------------------------------------ C13

## Pistas dos tuneis, so junto as paredes: [tipo, trecho do eixo, regioes].
const HINTS := [
	["minerio", [Vector2(-23, 65.5), Vector2(-31, 60), Vector2(-36, 57)], 6],
	["minerio", [Vector2(-40, 40), Vector2(-33, 32.5)], 12],
	["crosta", [Vector2(6, 38), Vector2(2, 30), Vector2(1.5, 24)], 10],
	["crosta", [Vector2(-24, 20), Vector2(-16, 15)], 12],
	["ferro", [Vector2(27, 62.5), Vector2(35, 56), Vector2(40, 52)], 18],
	["ferro", [Vector2(73, 46), Vector2(77, 43), Vector2(76, 37)], 48],
	["fios", [Vector2(-69, 27), Vector2(-64, 20), Vector2(-61, 14)], 68],
	["fios", [Vector2(-55, -10), Vector2(-49, -17)], 192],
	["agua", [Vector2(8, -14), Vector2(7, -17), Vector2(4, -23)], 136],
	["agua", [Vector2(-42, -23.5), Vector2(-33, -29)], 192],
	["agua", [Vector2(46, -21), Vector2(38, -27)], 160],
]


## Triangulos da rocha (de todas as regioes) perto dos pontos dados.
func _survey_near(spots: Array, reach: float) -> void:
	var want := {}
	for q: Vector2 in spots:
		for x in range(floori((q.x - reach) / 4.0), floori((q.x + reach) / 4.0) + 1):
			for z in range(floori((q.y - reach) / 4.0), floori((q.y + reach) / 4.0) + 1):
				want[Vector2i(x, z)] = true
	tris = PackedVector3Array()
	cells.clear()
	for r in Caverna.REGIONS.size():
		var faces := (v.pieces[r][0] as MeshInstance3D).mesh.get_faces()
		for i in range(0, faces.size(), 3):
			var a := faces[i]
			var b := faces[i + 1]
			var c := faces[i + 2]
			if not want.has(Vector2i(floori((a.x + b.x + c.x) / 12.0), floori((a.z + b.z + c.z) / 12.0))):
				continue
			var at := tris.size()
			tris.append(a)
			tris.append(b)
			tris.append(c)
			for x in range(floori(minf(a.x, minf(b.x, c.x)) / 2.0), floori(maxf(a.x, maxf(b.x, c.x)) / 2.0) + 1):
				for z in range(floori(minf(a.z, minf(b.z, c.z)) / 2.0), floori(maxf(a.z, maxf(b.z, c.z)) / 2.0) + 1):
					var key := Vector2i(x, z)
					if not cells.has(key):
						cells[key] = PackedInt32Array()
					cells[key].append(at)


## Mancha irregular que acompanha a rocha; dir aponta para dentro dela.
func _patch(st: SurfaceTool, rng: RandomNumberGenerator, center: Vector3, dir: Vector3, size: Vector2, color: Color) -> void:
	const N := 8
	var side := dir.cross(Vector3.FORWARD if absf(dir.y) > 0.9 else Vector3.UP).normalized()
	var up := side.cross(dir)
	var grid: Array = []
	for i in N:
		var row: Array = []
		for j in N:
			var t := Vector2(i, j) / (N - 1.0) * 2.0 - Vector2.ONE
			var from := center + side * t.x * size.x * 0.5 + up * t.y * size.y * 0.5 - dir * 0.9
			var far := hit(from, dir, 2.4)
			var found := from.distance_to(far) < 2.35
			var soft := clampf((1.0 - t.length()) * 1.5, 0.0, 1.0) * rng.randf_range(0.35, 1.0)
			row.append([far - dir * 0.03, color.a * soft if found else 0.0, found])
		grid.append(row)
	for i in N - 1:
		for j in N - 1:
			for tri: Array in [[grid[i][j], grid[i][j + 1], grid[i + 1][j + 1]], [grid[i][j], grid[i + 1][j + 1], grid[i + 1][j]]]:
				if not (tri[0][2] and tri[1][2] and tri[2][2]):
					continue
				var n := ((tri[2][0] - tri[0][0]) as Vector3).cross(tri[1][0] - tri[0][0]).normalized()
				for c: Array in tri:
					st.set_color(Color(color.r, color.g, color.b, c[1]))
					st.set_normal(n)
					st.add_vertex(c[0])


func _patch_mat(rough: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.vertex_color_use_as_albedo = true
	m.roughness = rough
	m.metallic_specular = 0.9 if rough < 0.2 else 0.1
	return m


func _c13() -> void:
	var spots: Array = []
	for h: Array in HINTS:
		var path: Array = h[1]
		for i in path.size() - 1:
			var a: Vector2 = path[i]
			var b: Vector2 = path[i + 1]
			for k in maxi(1, ceili(a.distance_to(b) / 2.6)):
				var t := (k + 0.5) / maxi(1, ceili(a.distance_to(b) / 2.6))
				var d := (b - a).normalized()
				spots.append([h[0], a.lerp(b, t), Vector3(-d.y, 0.0, d.x), h[2]])
	_survey_near(spots.map(func(x): return x[1]), 9.0)
	var rng := RandomNumberGenerator.new()
	rng.seed = 1313
	var lists := {}  # "tipo|regioes" -> [SurfaceTool ou lista, quantos]
	var surface := func(key: String) -> SurfaceTool:
		if not lists.has(key):
			var st := SurfaceTool.new()
			st.begin(Mesh.PRIMITIVE_TRIANGLES)
			lists[key] = st
		return lists[key]
	var group := func(key: String) -> Array:
		if not lists.has(key):
			lists[key] = []
		return lists[key]
	var n := 0
	for spot: Array in spots:
		var kind: String = spot[0]
		var p: Vector2 = spot[1]
		var bit: int = spot[3]
		n += 1
		for e: float in [1.0, -1.0]:
			var out: Vector3 = spot[2] * e
			var at := wall(p, out, 0.55)
			var far := Vector2(at.x - p.x, at.z - p.y).length()
			if far > 7.0 or far < 1.2:
				continue
			var foot := Vector3(at.x, 0.0, at.z) - out * 0.35
			foot.y = floor_at(foot.x, foot.z)
			match kind:
				"minerio":  # po ocre no pe da parede e pedrinhas de minerio
					_patch(surface.call("po|%d" % bit), rng, foot, Vector3.DOWN, Vector2(2.4, 2.4), Color(0.27, 0.165, 0.07, 0.55))
					for i in 7:
						var r := rng.randf_range(0.07, 0.2)
						var q := foot + Vector3(rng.randf_range(-0.55, 0.55), 0.0, rng.randf_range(-0.7, 0.7))
						q.y = floor_at(q.x, q.z) + r * 0.25
						group.call("minerio|%d" % bit).append(_rock_at(rng, q, r, 0.95))
						if i % 2 == 0:  # pontas douradas no minerio
							var dir := Vector3(rng.randf_range(-0.8, 0.8), 1.0, rng.randf_range(-0.8, 0.8)).normalized()
							group.call("ouro|%d" % bit).append(Transform3D(Basis(Quaternion(Vector3.UP, dir)).scaled_local(Vector3(r * 0.35, r * 1.25, r * 0.35)), q))
				"crosta":  # ametista brotando da parede
					var h := rng.randf_range(0.25, 1.5)
					var base := wall(p, out, h)
					_patch(surface.call("po_violeta|%d" % bit), rng, base, out, Vector2(1.3, 1.2), Color(0.07, 0.045, 0.14, 0.8))
					for i in 11:
						var q := base + out.cross(Vector3.UP) * rng.randf_range(-0.2, 0.2) + Vector3.UP * rng.randf_range(-0.16, 0.16)
						var dir := (-out + Vector3(rng.randf_range(-0.7, 0.7), rng.randf_range(-0.2, 0.9), rng.randf_range(-0.7, 0.7))).normalized()
						var long := rng.randf_range(0.22, 0.6) * (1.0 if i else 1.4)
						var back := hit(q - out * 0.8, out, 2.0)
						group.call("crosta|%d" % bit).append(Transform3D(Basis(Quaternion(Vector3.UP, dir)).scaled_local(Vector3(long * 0.24, long, long * 0.24)), back + out * 0.04))
				"ferro":  # ferrugem escorrida e uma argola com corrente
					for i in 2:
						var drip := wall(p + Vector2(spot[2].z, -spot[2].x) * rng.randf_range(-0.5, 0.5), out, rng.randf_range(0.8, 1.2))
						_patch(surface.call("ferrugem|%d" % bit), rng, drip, out, Vector2(rng.randf_range(0.22, 0.4), rng.randf_range(1.2, 2.0)), Color(0.115, 0.045, 0.018, 0.75))
					if (n + (1 if e > 0 else 0)) % 3 == 0:
						var anchor := wall(p, out, 1.7)
						var hook := _ring_at("c13_argola_%d" % (n * 2 + int(e > 0)), anchor - out * 0.02, -out, bit)
						_chain("c13_argola_%d" % (n * 2 + int(e > 0) + 400), hook, hook - out * 0.12 + Vector3.DOWN * 1.05, 0.02, bit, -INF, 1.5)
				"fios":  # poucos fios, mais densos perto do ninho
					var top := wall(p, out, 3.3)
					var st: SurfaceTool = surface.call("fios|%d" % bit)
					for i in 3:
						var low := wall(p + Vector2(spot[2].z, -spot[2].x) * rng.randf_range(-0.8, 0.8), out, rng.randf_range(1.2, 2.4))
						_strand(st, top - out * 0.05, low - out * 0.05, 0.007, rng.randf_range(0.08, 0.22), -out)
					_web(st, rng, wall(p, out, 2.6) - out * 0.18, -out, 1.1, 0.3, Vector2(0.2, PI * 0.9), 6)
				"agua":  # pedra molhada, escura e lisa
					var st: SurfaceTool = surface.call("agua|%d" % bit)
					_patch(st, rng, foot - out * 0.15, Vector3.DOWN, Vector2(2.3, 2.6), Color(0.012, 0.024, 0.032, 0.88))
					_patch(st, rng, wall(p, out, 0.8), out, Vector2(1.7, 1.7), Color(0.010, 0.020, 0.028, 0.7))
					for i in 6:
						var r := rng.randf_range(0.05, 0.14)
						var q := foot + Vector3(rng.randf_range(-0.6, 0.6), 0.0, rng.randf_range(-0.6, 0.6))
						q.y = floor_at(q.x, q.z) + r * 0.2
						group.call("seixos|%d" % bit).append(_rock_at(rng, q, r, 0.6))
	var gold := _plain(Color(0.78, 0.55, 0.18), 0.28, 0.55)
	gold.emission_enabled = true
	gold.emission = Color(0.07, 0.045, 0.01)
	var gem := ShaderMaterial.new()
	gem.shader = Shader.new()
	gem.shader.code = CRYSTAL
	var silk := _plain(Color(0.46, 0.45, 0.41), 0.6)
	silk.cull_mode = BaseMaterial3D.CULL_DISABLED
	var mats := {"po": _patch_mat(1.0), "po_violeta": _patch_mat(0.5), "ferrugem": _patch_mat(0.75), "agua": _patch_mat(0.08), "fios": silk}
	var count := 0
	for key: String in lists:
		var kind := key.get_slice("|", 0)
		var bit := int(key.get_slice("|", 1))
		var name := "c13_%s_%d" % [kind, count]
		count += 1
		match kind:
			"minerio":
				_scatter(name, _boulder(), lists[key], loose, 40.0, bit)
			"ouro":
				_scatter(name, _crystal(), lists[key], gold, 30.0, bit)
			"crosta":
				_scatter(name, _crystal(), lists[key], gem, 45.0, bit)
			"seixos":
				_scatter(name, _pebble(), lists[key], loose, 40.0, bit)
			_:
				_mesh_at(name, (lists[key] as SurfaceTool).commit(), Transform3D.IDENTITY, bit, mats[kind])
	# perto do santuario o ferro da lugar a bronze lavado nos postes da ponte
	var bronze := _plain(Color(0.36, 0.30, 0.17), 0.42, 0.75)
	for e: float in [-1.0, 1.0]:
		for h: float in [0.45, 1.3]:
			var band := BoxMesh.new()
			band.size = Vector3(0.36, 0.08, 0.36)
			_mesh_at("c13_bronze_%d" % int(e * 10 + h * 100), band, Transform3D(Basis.IDENTITY, Vector3(e * 2.55, v.bridge_height(-69.0) + h, -69.0)), 384, bronze)


## Passa o que foi criado desde pieces[from] para um grupo da historia. O grupo
## liga e desliga por cima do corte por regiao (que mexe em cada peca).
func _hold(key: String, from: int) -> void:
	if not groups.has(key):
		var g := Node3D.new()
		g.name = "estado_" + key
		v.add_child(g)
		groups[key] = g
	for i in range(from, v.pieces.size()):
		(v.pieces[i][0] as Node).reparent(groups[key], false)


## Os quatro estados da ficha: 0 exploracao e primeira luta (o inicial),
## 1 depois da primeira vitoria, 2 depois da segunda, 3 depois da libertacao.
func set_state(state: int) -> void:
	var on := {"conselheiro": state == 0, "presa": state == 0, "solta": state == 1, "preso": state < 3}
	for key: String in on:
		(groups[key] as Node3D).visible = on[key]
	var body := v.get_node_or_null("c9_conselheiro_corpo")
	if body:
		(body.get_child(0) as CollisionShape3D).disabled = not on["conselheiro"]


## Claridade do ar: cai dentro dos ambientes ja decorados (chamado a cada quadro).
static func ambient(cam: Vector3) -> float:
	var c1 := smoothstep(82.0, 93.0, cam.z) * (1.0 - 0.6 * smoothstep(112.0, 123.0, cam.z)) * (1.0 - smoothstep(12.0, 18.0, absf(cam.x)))
	var c2 := (1.0 - smoothstep(0.95, 1.3, Vector2(cam.x / 21.5, (cam.z - 62.0) / 23.5).length())) * (1.0 - c1)
	var c3 := smoothstep(-19.0, -30.0, cam.x) * smoothstep(20.0, 30.0, cam.z) * smoothstep(80.0, 73.0, cam.z)
	var light := 0.55 - 0.15 * c1 - 0.11 * c2 - 0.13 * c3
	for z: Array in ZONES:
		light -= float(z[5]) * (1.0 - smoothstep(0.9, 1.25, ((Vector2(cam.x, cam.z) - z[0]) / z[1]).length()))
	return maxf(light, 0.34)
