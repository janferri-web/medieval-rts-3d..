class_name K1Decor
extends Node3D
## Casa do irmao que partiu (K1, casa do poente): moveis e pertences dos dois
## andares. So visual, com colisao simples nos moveis; nada aqui se abre ou se
## pega. As pecas saem de tools/k1 e ficam em assets/k1.
## Coordenadas da casa: porta da rua em +Z, escada no canto -X.

const DIR := "res://assets/k1/k1_"
const UP := Homes.H0 + 0.16
const NEAR := {"Terreo": 17.0, "Andar": 13.0}  # dali para longe a casa volta a ser so a casca

## [peca, lugar, giro]
const GROUND := [
	["armadura", Vector3(4.24, 0.03, -0.2), -PI / 2 + 0.26],
	["tapete", Vector3(1.45, 0.031, -1.1), 0.0],
	["mesa", Vector3(1.45, 0.036, -1.1), 0.0],
	["banco", Vector3(1.47, 0.036, -0.6), 0.0],
	["banco", Vector3(1.4, 0.036, -1.75), 0.087],
	["tabuleiro", Vector3(1.3, 0.766, -1.18), 0.06],
	["espadas_treino", Vector3(-2.45, 1.4, 3.95), PI],
	["bonsai", Vector3(4.28, 0.03, 1.87), -PI / 2 + 0.25],
]
const UPPER := [
	["retrato", Vector3(-3.75, UP + 1.48, -4.17), 0.0],
	["cama", Vector3(2.5, UP, -3.1), 0.0],
	["escrivaninha", Vector3(4.12, UP, 2.3), PI],
	["banco", Vector3(4.05, UP, 1.7), 0.05],
	["estante", Vector3(3.35, UP + 1.37, 4.17), PI],
	["mascara", Vector3(4.3, UP + 1.55, 4.17), PI],
]
## Volume de quem barra o caminho: peca -> [tamanho, centro].
const SOLID := {
	"armadura": [Vector3(0.62, 1.7, 0.56), Vector3(0, 0.85, 0)],
	"mesa": [Vector3(1.5, 0.73, 0.86), Vector3(0, 0.365, 0)],
	"banco": [Vector3(0.7, 0.44, 0.3), Vector3(0, 0.22, 0)],
	"bonsai": [Vector3(0.42, 1.1, 0.38), Vector3(0, 0.55, 0)],
	"cama": [Vector3(1.2, 0.5, 2.1), Vector3(0, 0.25, 0)],
	"escrivaninha": [Vector3(1.5, 0.76, 0.68), Vector3(0, 0.38, 0)],
}
const FLAT := ["tapete", "tabuleiro", "retrato", "mascara"]  # sombra que ninguem veria

## Debaixo de teto nao se reflete o ceu: a peca espelha a claridade da casa.
const INSIDE := """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
uniform sampler2D tex : source_color, filter_linear_mipmap_anisotropic;
uniform sampler2D orm : filter_linear_mipmap;  // R contato, G aspereza, B metal
uniform sampler2D nor : hint_normal, filter_linear_mipmap;
uniform float plain = 0.0;  // pintura: so a cor
const vec3 indoor = vec3(0.30, 0.265, 0.215);
void fragment() {
	vec3 s = mix(texture(orm, UV).rgb, vec3(1.0, 0.8, 0.0), plain);
	ALBEDO = texture(tex, UV).rgb;
	AO = s.r;
	AO_LIGHT_AFFECT = 0.35;
	ROUGHNESS = s.g;
	METALLIC = s.b;
	SPECULAR = 0.4;
	if (plain < 0.5) {
		NORMAL_MAP = texture(nor, UV).rgb;
	}
	float up = (INV_VIEW_MATRIX * vec4(reflect(-VIEW, NORMAL), 0.0)).y;
	RADIANCE = vec4(indoor * mix(0.25, 1.5, smoothstep(-0.1, 0.9, up)), 1.0);
}
"""

static var _shader: Shader
static var _mats := {}

var pieces: Array[Node3D] = []


func _init(v: Valley, at: Transform3D) -> void:
	name = "K1"
	transform = at
	v.add_child(self)
	v.beds.append(at * Vector3(2.5, UP + 0.1, -3.1))
	var files := PackedStringArray()
	for e: Array in GROUND + UPPER:
		var path: String = DIR + e[0] + ".glb"
		if not path in files:
			files.append(path)
		if SOLID.has(e[0]):  # a colisao fica sempre: quem anda la dentro pode ser outro
			var s: Array = SOLID[e[0]]
			v._solid(at * Transform3D(Basis(Vector3.UP, e[2]), e[1]), s[0], s[1])
	Setores.add(v, "casa K1", at.origin, 30.0, self, files, _furnish, func(): _mats.clear())
	# luz de dentro, fraca e sem sombra: uma por andar
	for l: Array in [[Vector3(1.6, 2.1, 0.2), Color(1.0, 0.78, 0.55), 0.55, 6.5], [Vector3(1.4, UP + 1.9, 0.0), Color(1.0, 0.84, 0.66), 0.5, 6.5]]:
		var o := OmniLight3D.new()
		o.position = l[0]
		o.light_color = l[1]
		o.light_energy = l[2]
		o.omni_range = l[3]
		o.light_specular = 0.6
		o.shadow_enabled = false
		o.distance_fade_enabled = true
		o.distance_fade_begin = 14.0
		o.distance_fade_length = 6.0
		add_child(o)


func _furnish(to: Node3D) -> void:
	pieces.clear()
	to.tree_exiting.connect(pieces.clear)
	for floor_: Array in [["Terreo", GROUND], ["Andar", UPPER]]:
		var g := Node3D.new()
		g.name = floor_[0]
		to.add_child(g)
		for e: Array in floor_[1]:
			var o := (load(DIR + e[0] + ".glb") as PackedScene).instantiate() as Node3D
			o.name = e[0]
			o.transform = Transform3D(Basis(Vector3.UP, e[2]), e[1])
			o.set_meta("peca", e[0])
			g.add_child(o)
			pieces.append(o)
			for m: GeometryInstance3D in _meshes(o):
				m.visibility_range_end = NEAR[floor_[0]]
				m.material_override = _dress((m as MeshInstance3D).mesh.surface_get_material(0))
				if e[0] in FLAT:
					m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF


static func _dress(base: BaseMaterial3D) -> ShaderMaterial:
	if not _mats.has(base):
		if not _shader:
			_shader = Shaders.of(INSIDE)
		var m := ShaderMaterial.new()
		m.shader = _shader
		m.set_shader_parameter("tex", base.albedo_texture)
		if base.roughness_texture:
			m.set_shader_parameter("orm", base.roughness_texture)
			m.set_shader_parameter("nor", base.normal_texture)
		else:
			m.set_shader_parameter("plain", 1.0)
		_mats[base] = m
	return _mats[base]


static func _meshes(o: Node) -> Array[GeometryInstance3D]:
	var list: Array[GeometryInstance3D] = []
	if o is GeometryInstance3D:
		list.append(o)
	for c in o.get_children():
		list.append_array(_meshes(c))
	return list
