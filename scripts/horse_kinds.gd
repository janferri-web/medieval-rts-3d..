class_name HorseKinds
extends RefCounted
## Tipos de cavalo. Quatro corpos (modelos do Tripo) e, sobre eles, pelagens
## feitas por uma mascara (tools/cavalos/preparar.py): sela e armadura ficam.

const DIR := "res://assets/characters/horses/"

## seat = onde o samurai senta; stirrup = estribo esquerdo (o direito e espelho);
## bit = freio, na boca (mouth = metade da largura); wide = meia largura na sela; hide/mane = luz media do pelo e da crina.
const BODIES := {
	"guerra": {"hp": 170.0, "seat": Vector3(0, 1.50, 0.06), "stirrup": Vector3(0.30, 0.89, 0.32), "hide": 0.0221, "mane": 0.0124, "wide": 0.33, "bit": Vector3(0, 1.46, 1.21), "mouth": 0.07},
	"blindado": {"hp": 280.0, "seat": Vector3(0, 1.655, 0.08), "stirrup": Vector3(0.33, 0.97, 0.36), "hide": 0.0510, "mane": 0.0262, "wide": 0.38, "bit": Vector3(0, 1.6, 1.49), "mouth": 0.09},
	"selvagem": {"hp": 130.0, "seat": Vector3(0, 1.46, 0.04), "stirrup": Vector3(0.30, 0.80, 0.26), "hide": 0.1716, "mane": 0.0166, "wide": 0.27, "bit": Vector3(-0.09, 1.45, 1.04), "mouth": 0.075},
	"amaldicoado": {"hp": 190.0, "seat": Vector3(0, 1.64, 0.05), "stirrup": Vector3(0.32, 0.95, 0.12), "hide": 0.1665, "mane": 0.0762, "wide": 0.33, "bit": Vector3(0.11, 1.62, 1.21), "mouth": 0.08},
}

## top = galope (m/s); turn = agilidade nas curvas; pull = arrancada.
## coat/mane = cor nova (sem = a do modelo); sock = meias brancas (0..1);
## star = estrela na testa; patch = manchas; tack = tinge sela e armadura;
## glow = brilho dos cristais e dos olhos.
const KINDS := {
	"guerra": {"name": "Cavalo de Guerra", "body": "guerra", "top": 10.0, "turn": 1.0, "pull": 1.0},
	"estrela": {"name": "Estrela Negra", "body": "guerra", "top": 10.8, "turn": 1.0, "pull": 1.1,
		"coat": Color(0.085, 0.082, 0.09), "mane": Color(0.05, 0.05, 0.055), "sock": 0.62, "star": 1.0},
	"alazao": {"name": "Alazão", "body": "guerra", "top": 10.4, "turn": 1.05, "pull": 1.0,
		"coat": Color(0.246, 0.148, 0.102), "mane": Color(0.292, 0.212, 0.157), "sock": 0.45, "star": 1.0},
	"blindado": {"name": "Cavalo Blindado", "body": "blindado", "top": 8.0, "turn": 0.75, "pull": 0.7},
	"blindado_rubro": {"name": "Blindado Rubro", "body": "blindado", "top": 8.2, "turn": 0.75, "pull": 0.7,
		"coat": Color(0.1, 0.095, 0.1), "mane": Color(0.05, 0.045, 0.045), "tack": Color(1.45, 0.36, 0.3)},
	"blindado_branco": {"name": "Blindado Branco", "body": "blindado", "top": 8.2, "turn": 0.8, "pull": 0.75,
		"coat": Color(0.416, 0.403, 0.385), "mane": Color(0.344, 0.331, 0.313)},
	"selvagem": {"name": "Tordilho Selvagem", "body": "selvagem", "top": 12.0, "turn": 1.25, "pull": 1.3},
	"baio": {"name": "Baio Dourado", "body": "selvagem", "top": 11.6, "turn": 1.2, "pull": 1.25, "coat": Color(0.301, 0.243, 0.176)},
	"castanho": {"name": "Castanho", "body": "selvagem", "top": 11.4, "turn": 1.2, "pull": 1.2, "coat": Color(0.186, 0.122, 0.088)},
	"palomino": {"name": "Palomino", "body": "selvagem", "top": 11.6, "turn": 1.2, "pull": 1.2,
		"coat": Color(0.35, 0.279, 0.197), "mane": Color(0.313, 0.288, 0.246), "star": 1.0, "points": 0.0, "sock": 0.4},
	"malhado": {"name": "Malhado", "body": "selvagem", "top": 11.4, "turn": 1.25, "pull": 1.2,
		"coat": Color(0.185, 0.118, 0.088), "mane": Color(0.13, 0.085, 0.065), "points": 0.0, "patch": Color(0.444, 0.425, 0.401), "sock": 0.75, "star": 1.0},
	"amaldicoado": {"name": "Cavalo Amaldiçoado", "body": "amaldicoado", "top": 11.0, "turn": 1.0, "pull": 1.1, "glow": Color(0.62, 0.2, 1.0), "soul": true},
	"infernal": {"name": "Corcel Infernal", "body": "amaldicoado", "top": 11.6, "turn": 0.95, "pull": 1.2,
		"coat": Color(0.09, 0.07, 0.07), "mane": Color(0.13, 0.04, 0.03), "glow": Color(1.0, 0.24, 0.03), "soul": true},
	"espectral": {"name": "Cavalo Espectral", "body": "amaldicoado", "top": 12.0, "turn": 1.1, "pull": 1.2,
		"coat": Color(0.201, 0.25, 0.299), "mane": Color(0.269, 0.343, 0.404), "glow": Color(0.2, 0.75, 1.0), "soul": true},
	"pestilento": {"name": "Cavalo Pestilento", "body": "amaldicoado", "top": 10.6, "turn": 1.0, "pull": 1.0,
		"coat": Color(0.187, 0.193, 0.144), "mane": Color(0.15, 0.17, 0.11), "glow": Color(0.42, 1.0, 0.15), "soul": true},
}

const CODE := """
shader_type spatial;
uniform sampler2D cor : source_color, filter_linear_mipmap, repeat_disable;
uniform sampler2D normal_tex : hint_normal, filter_linear_mipmap;
uniform sampler2D rm : filter_linear_mipmap;
uniform sampler2D brilho : source_color, hint_default_black, filter_linear_mipmap;
uniform sampler2D mascara : filter_linear_mipmap;
uniform vec4 coat : source_color = vec4(0.0);
uniform vec4 mane : source_color = vec4(0.0);
uniform vec4 patch_col : source_color = vec4(0.0);
uniform vec3 tack = vec3(1.0);
uniform float hide_ref = 0.1;
uniform float mane_ref = 0.05;
uniform float points = 1.0;  // 0 = pernas da cor do corpo
uniform float sock = 0.0;
uniform float star = 0.0;
uniform vec3 glow : source_color = vec3(0.0);
uniform float glow_k = 1.0;
void fragment() {
	vec3 c = texture(cor, UV).rgb;
	vec4 m = texture(mascara, UV);
	float l = dot(c, vec3(0.3, 0.59, 0.11));
	float fur = pow(clamp(l / hide_ref, 0.02, 2.2), 0.8);
	float hair = pow(clamp(l / mane_ref, 0.02, 2.6), 0.75);
	vec3 o = mix(c * tack, c, clamp(m.r + m.g + step(0.02, m.b), 0.0, 1.0));
	o = mix(o, mix(c, coat.rgb * fur, coat.a), m.r);
	float low = step(0.012, m.b) * step(m.b, 0.55) * (1.0 - points);
	o = mix(o, mix(c, mix(mane.rgb, coat.rgb, low) * hair, mane.a), m.g);
	float skin = clamp(m.r + m.g, 0.0, 1.0);
	float spot = smoothstep(0.35, 0.65, (1.0 - m.a) * 2.0) * patch_col.a * m.r;
	o = mix(o, patch_col.rgb * mix(1.0, fur, 0.55), spot);
	// meias: a mascara guarda a altura na pata (0,5 = casco); acima disso, a testa
	vec3 white = vec3(0.5, 0.475, 0.44) * mix(1.0, clamp(max(fur, hair), 0.5, 1.3), 0.35);
	float leg = sock > 0.0 ? smoothstep(0.5 - sock * 0.3, 0.5 - sock * 0.3 + 0.05, m.b) * step(m.b, 0.53) : 0.0;
	float face = star * smoothstep(0.6, 0.8, m.b);
	o = mix(o, white, max(leg, face) * skin);
	ALBEDO = o;
	vec4 r = texture(rm, UV);
	ROUGHNESS = clamp(r.g, 0.35, 1.0);
	METALLIC = r.b * (1.0 - skin);
	NORMAL_MAP = texture(normal_tex, UV).rgb;
	float e = dot(texture(brilho, UV).rgb, vec3(0.34));
	EMISSION = glow * e * 5.0 * glow_k;
	// contraluz fraco: o cavalo escuro nao vira uma sombra so
	EMISSION += o * pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 3.0) * 0.25;
}
"""

static var _shader: Shader


## Corpo pronto (malha + esqueleto) com a pelagem do tipo.
static func model(kind: String) -> Node3D:
	var d: Dictionary = KINDS[kind]
	var body: String = d["body"]
	var root: Node3D = load(DIR + body + ".glb").instantiate()
	var mi: MeshInstance3D = root.find_children("*", "MeshInstance3D", true, false)[0]
	var base := mi.get_active_material(0) as BaseMaterial3D
	if _shader == null:
		_shader = Shader.new()
		_shader.code = CODE
	var m := ShaderMaterial.new()
	m.shader = _shader
	m.set_shader_parameter("cor", base.albedo_texture)
	m.set_shader_parameter("normal_tex", base.normal_texture)
	m.set_shader_parameter("rm", base.roughness_texture)
	m.set_shader_parameter("mascara", load(DIR + body + "_mascara.png"))
	if base.emission_texture:
		m.set_shader_parameter("brilho", base.emission_texture)
	for k: String in ["coat", "mane"]:
		if d.has(k):
			m.set_shader_parameter(k, d[k])
	if d.has("patch"):
		m.set_shader_parameter("patch_col", d["patch"])
	var t: Color = d.get("tack", Color.WHITE)
	m.set_shader_parameter("tack", Vector3(t.r, t.g, t.b))
	m.set_shader_parameter("hide_ref", BODIES[body]["hide"])
	m.set_shader_parameter("mane_ref", BODIES[body]["mane"])
	m.set_shader_parameter("points", d.get("points", 1.0))
	m.set_shader_parameter("sock", d.get("sock", 0.0))
	m.set_shader_parameter("star", d.get("star", 0.0))
	m.set_shader_parameter("glow", d.get("glow", Color.BLACK))
	mi.set_surface_override_material(0, m)
	mi.layers |= 2  # luz dos personagens
	mi.extra_cull_margin = 1.0
	return root
