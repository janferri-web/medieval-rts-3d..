class_name Arms
extends RefCounted
## Armas de mao do samurai (golpes de □ e △). A katana e a de sempre; as outras
## se acham pelo mundo, uma unica vez por partida.

const KATANA := "katana"
const LION_AXE := "machado_do_leao"
const RIVER := "res://assets/river/"
const ITEMS := {
	KATANA: {"name": "Katana", "kind": "Espada", "about": "Aço dobrado, fio vermelho. A companheira de sempre."},
	# usa os golpes da katana (mesma forca, alcance e rapidez) ate ter os seus
	LION_AXE: {"name": "Machado do Leão", "kind": "Machado", "about": "Aço, ouro gasto e um rubi na testa do leão. Dormia no porão do navio afundado."},
}
## Armas que o samurai tem nesta partida e a que esta em uso. Fica aqui (e nao
## no mapa) para valer em todos os mapas; uma partida nova comeca so com a katana.
static var owned: Array[String] = [KATANA]
static var wielded := KATANA

static var _axe_mat: StandardMaterial3D


static func reset() -> void:
	owned = [KATANA]
	wielded = KATANA


static func has(id: String) -> bool:
	return id in owned


## Machado do Leao: a cabeca para +Y, o fio para -X, a mao no couro (origem).
static func axe() -> Node3D:
	if _axe_mat == null:
		var m := StandardMaterial3D.new()
		m.albedo_texture = load(RIVER + "r2_machado_leao_cor.jpg")
		m.normal_enabled = true
		m.normal_texture = load(RIVER + "r2_machado_leao_relevo.jpg")
		m.metallic = 0.75
		m.metallic_texture = load(RIVER + "r2_machado_leao_metal.jpg")
		m.metallic_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_BLUE
		m.roughness_texture = m.metallic_texture
		m.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_GREEN
		_axe_mat = m
	var root := Node3D.new()
	var mi := MeshInstance3D.new()
	mi.mesh = RiverProps.mesh("r2_machado_leao")
	mi.material_override = _axe_mat
	mi.position.y = -0.024  # meio do couro
	root.add_child(mi)
	return root
