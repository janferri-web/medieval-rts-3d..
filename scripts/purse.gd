class_name Purse
extends RefCounted
## Bolsa do samurai: moedas, o que ele ja melhorou na forja e os peixes guardados
## para vender. Vale em todos os mapas; uma partida nova comeca do zero.

const EDGE := [1.0, 1.15, 1.3, 1.5]  # forca da katana em cada nivel
const LANCE := 1.35
const BOW := 1.35
const GUARD := 0.09  # segundos a mais para aparar
const FIRE_MAX := 30
const FISH := {"ayu": 6, "carpa": 8, "namazu": 40, "dourada": 60, "tucunare": 22, "jau": 95}  # preco de cada peixe

static var coins := 0
static var edge := 0  # nivel do fio da katana
static var lance := false  # lanca de aco
static var bow := false  # arco reforcado
static var guard := false  # Guarda da Praca: mais tempo para aparar
static var fire := 0  # flechas de fogo
static var fish := {}  # especie -> quantos
static var goods := {}  # achados para vender (Goods.ITEMS) -> quantos


static func reset() -> void:
	coins = 0
	edge = 0
	lance = false
	bow = false
	guard = false
	fire = 0
	fish = {}
	goods = {}


## O que vai para o jogo salvo.
static func pack() -> Dictionary:
	return {"coins": coins, "edge": edge, "lance": lance, "bow": bow, "guard": guard, "fire": fire, "fish": fish, "goods": goods}


static func unpack(d: Dictionary) -> void:
	reset()
	coins = clampi(int(d.get("coins", 0)), 0, 999999)
	edge = clampi(int(d.get("edge", 0)), 0, EDGE.size() - 1)
	lance = bool(d.get("lance", false))
	bow = bool(d.get("bow", false))
	guard = bool(d.get("guard", false))
	fire = clampi(int(d.get("fire", 0)), 0, FIRE_MAX)
	for e: Array in [["fish", fish, FISH], ["goods", goods, Goods.ITEMS]]:
		var had: Variant = d.get(e[0])
		if had is Dictionary:
			for id: String in had:
				if e[2].has(id) and int(had[id]) > 0:
					e[1][id] = int(had[id])


## Quantas moedas um inimigo derruba.
static func worth(e: Enemy) -> int:
	if e.data.get("small", false):
		return 0
	return clampi(roundi(e.max_hp * 0.16 * Wardrobe.coins()), 3, 280)


## Tira um punhado da bolsa e paga por ele.
static func sell(from: Dictionary, id: String, n: int, each: int) -> int:
	n = mini(n, int(from.get(id, 0)))
	from[id] = int(from.get(id, 0)) - n
	if from[id] <= 0:
		from.erase(id)
	coins += n * each
	return n * each


## A lamina mostra o nivel: polida, com a linha da tempera azulada, e por fim em brasa.
static func dress(katana: Node3D, level: int) -> void:
	for mi: MeshInstance3D in katana.find_children("*", "MeshInstance3D", true, false):
		for i in mi.mesh.get_surface_count():
			var base := mi.mesh.surface_get_material(i) as StandardMaterial3D
			if base == null:
				continue
			if level == 0:
				mi.set_surface_override_material(i, null)
				continue
			var m: StandardMaterial3D = base.duplicate()
			m.roughness = base.roughness * [1.0, 0.75, 0.6, 0.5][level]
			m.emission_enabled = true
			m.emission = [Color.BLACK, Color(0.85, 0.93, 1.0), Color(0.3, 0.68, 1.0), Color(1.0, 0.38, 0.08)][level]
			m.emission_energy_multiplier = [1.0, 1.5, 2.6, 3.6][level]
			mi.set_surface_override_material(i, m)
