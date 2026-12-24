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
uniform vec3 vein = vec3(0.0, -99.0, 0.0);  // rocha escura do veio (C3)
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
	float sum = max(k1 + k2 + k3, 0.001);
	float old = clamp(1.0 - k1 - k2 - k3, 0.0, 1.0);
	vec3 n = normalize((INV_VIEW_MATRIX * vec4(normalize(mix(NORMAL, flat_n, mix(0.45, 0.7, old))), 0.0)).xyz);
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
	float vd = length((p - vein) * vec3(1.0, 1.35, 1.0)) + (blot - 0.5) * 1.6;
	float host = smoothstep(3.0, 1.7, vd) * (1.0 - ground_k) * k3;  // rocha escura em volta do veio

	vec3 rock = (rock1 * k1 + rock2 * k2 + rock3 * k3) / sum;
	vec3 soil = (soil1 * k1 + soil2 * k2 + soil3 * k3) / sum;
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
	c = mix(c, c * 0.38, host);
	c *= mix(1.0, 0.72, smoothstep(0.3, -0.6, n.y));  // teto
	c *= mix(mix(0.74, 1.18, smoothstep(0.36, 0.70, streak)), 1.0, soil_on);  // calcario escorrido
	ALBEDO = mix(c * lift * tint, COLOR.rgb, old);
	vec3 bumped = normalize(n + relief * mix(1.9, 0.3, ground_k) * (1.0 - old));
	NORMAL = normalize((VIEW_MATRIX * vec4(bumped, 0.0)).xyz);
	float shine = (drip * k1 + max(splash, under) * k2 + damp * k3) / sum * (1.0 - old);
	ROUGHNESS = mix(mix(0.96, mix(0.46, 0.76, ground_k) + 0.2 * (1.0 - blot), shine), 1.0, old);
	SPECULAR = mix(0.08, mix(0.34, 0.18, ground_k), shine) * (1.0 - old);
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
	vec3 n = normalize(vec3((h - wave(p + vec2(0.08, 0.0))) * 0.7, 1.0, (h - wave(p + vec2(0.0, 0.08))) * 0.7));
	NORMAL = normalize((VIEW_MATRIX * vec4(n, 0.0)).xyz);
	float fres = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 2.5);
	float foam = clamp(smoothstep(3.2, 0.8, length(p - fall)) * (0.55 + 0.45 * sin(h * 7.0)), 0.0, 1.0);
	ALBEDO = mix(vec3(0.006, 0.050, 0.055), vec3(0.50, 0.66, 0.70), foam);
	ROUGHNESS = 0.07;
	SPECULAR = 0.6;
	RADIANCE = vec4(mix(vec3(0.02, 0.06, 0.08), vec3(0.16, 0.28, 0.38), fres), 1.0);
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
	tall = VERTEX.y;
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


func _init(cave: Caverna) -> void:
	v = cave
	_materials()
	_c1()
	_c2()
	_c3()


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
	for i in 5:  # entrada, gruta solar, mina, ametistas, prisao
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
func _round_wall(a: float, h: float, mid := ROOM, half := Vector2(19.5, 21.0), ground := 12.0) -> Array:
	var d := Vector3(sin(a), 0.0, cos(a))
	var from := Vector3(mid.x, ground + h, mid.y)
	var p := hit(from, d, 34.0)
	var room := 1.0 / pow(pow(absf(d.x) / half.x, 2.4) + pow(absf(d.z) / half.y, 2.4), 1.0 / 2.4)
	return [] if from.distance_to(p) > room + 3.0 else [p, d]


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
	calcite.set_shader_parameter("soil_on", 0.0)
	var boulder := stone.duplicate() as ShaderMaterial
	boulder.set_shader_parameter("lift", 1.25)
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
	var tip := Vector3(0.12, 1.0, -0.08)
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
				st.set_normal(n)
				st.add_vertex(corner)
	return st.commit()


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
	var wood := ShaderMaterial.new()
	wood.shader = Shader.new()
	wood.shader.code = TIMBER
	var old := v.mine_mesh.mesh.surface_get_material(0) as ShaderMaterial
	wood.set_shader_parameter("tex_color", old.get_shader_parameter("tex_color"))
	wood.set_shader_parameter("tex_normal", old.get_shader_parameter("tex_normal"))
	v.mine_mesh.material_override = wood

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
	for m: ShaderMaterial in [stone, loose]:
		m.set_shader_parameter("vein", seam)
		m.set_shader_parameter("rut", PackedVector2Array(RUTS))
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
	calcite.set_shader_parameter("soil_on", 0.0)
	var boulder := stone.duplicate() as ShaderMaterial
	boulder.set_shader_parameter("lift", 1.3)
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


## Claridade do ar: cai dentro dos ambientes ja decorados (chamado a cada quadro).
static func ambient(cam: Vector3) -> float:
	var c1 := smoothstep(82.0, 93.0, cam.z) * (1.0 - 0.6 * smoothstep(112.0, 123.0, cam.z)) * (1.0 - smoothstep(12.0, 18.0, absf(cam.x)))
	var c2 := (1.0 - smoothstep(0.95, 1.3, Vector2(cam.x / 21.5, (cam.z - 62.0) / 23.5).length())) * (1.0 - c1)
	var c3 := smoothstep(-19.0, -30.0, cam.x) * smoothstep(20.0, 30.0, cam.z) * smoothstep(80.0, 73.0, cam.z)
	return 0.55 - 0.15 * c1 - 0.11 * c2 - 0.13 * c3
