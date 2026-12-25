class_name Materials
extends RefCounted
## Materiais raros para aprimorar armas e armaduras. Guardados como as armas:
## valem em todos os mapas; numa partida nova voltam ao zero.

const PEARL := "perola_deusa_aguas"
const ITEMS := {
	PEARL: {"name": "Pérola da Deusa das Águas", "kind": "Materiais", "max": 9, "about": "Encontrada no jarro da Deusa das Águas. Serve para aprimorar armas e armaduras."},
}
static var have := {}  # material -> quantidade
static var found := {}  # achados unicos ja recolhidos, mesmo que o material seja gasto

static var _pearl_mat: StandardMaterial3D


static func reset() -> void:
	have = {}
	found = {}


static func count(id: String) -> int:
	return int(have.get(id, 0))


static func room(id: String) -> bool:
	return count(id) < int(ITEMS[id]["max"])


## Nacar: marfim, com azul e rosa so no reflexo.
static func model(id: String) -> Node3D:
	if _pearl_mat == null:
		var m := StandardMaterial3D.new()
		m.albedo_texture = load(RiverProps.DIR + "r3_perola_deusa_cor.jpg")
		m.albedo_color = Color(1.0, 0.96, 0.9)
		m.roughness = 0.28
		m.metallic_specular = 0.7
		m.rim_enabled = true
		m.rim = 0.35
		m.rim_tint = 0.6
		_pearl_mat = m
	var root := Node3D.new()
	var mi := MeshInstance3D.new()
	mi.mesh = RiverProps.mesh("r3_perola_deusa")
	mi.material_override = _pearl_mat
	root.add_child(mi)
	return root
