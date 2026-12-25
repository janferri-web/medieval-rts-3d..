class_name SaveGame
extends RefCounted
## Jogo salvo no celular: um arquivo so, mais a copia do salvamento anterior.
## Guarda o lugar, a hora, a vida, os itens, a bolsa, as moedas, as armas e o que ja foi recolhido.
## Inimigos comuns nao ficam guardados: ao carregar, estao de volta aos postos.

const VERSION := 1
const PLACES := {"": "Val Cinerea", "pedras": "Vale das Pedras Altas", "abrigo": "Rocca Bellavalle", "caverna": "Caverna das Profundezas"}
static var path := "user://jogo.json"  # os testes usam outro


static func exists() -> bool:
	return not read().is_empty()


## O salvamento que vale: o atual ou, se estiver estragado, o anterior.
static func read() -> Dictionary:
	for f: String in [path, path + ".antes"]:
		var d := _open(f)
		if not d.is_empty():
			return d
	return {}


static func _open(f: String) -> Dictionary:
	if not FileAccess.file_exists(f):
		return {}
	var j := JSON.new()
	if j.parse(FileAccess.get_file_as_string(f)) != OK or not j.data is Dictionary:
		return {}
	var d: Dictionary = j.data
	var pos: Variant = d.get("pos")
	if int(d.get("version", 0)) != VERSION or not PLACES.has(d.get("map")) or not pos is Array or (pos as Array).size() != 3:
		return {}
	return d


## Escreve ao lado, confere e so entao troca: se a bateria acabar no meio, o
## salvamento antigo continua inteiro.
static func write(d: Dictionary) -> bool:
	d["version"] = VERSION
	var fresh := path + ".novo"
	var f := FileAccess.open(fresh, FileAccess.WRITE)
	if f == null:
		return false
	f.store_string(JSON.stringify(d))
	f.close()
	if _open(fresh).is_empty():
		return false
	if not _open(path).is_empty():
		DirAccess.copy_absolute(path, path + ".antes")
	return DirAccess.rename_absolute(fresh, path) == OK


## Prepara a partida guardada; quem chama abre a cena do jogo em seguida.
static func restore() -> bool:
	var d := read()
	if d.is_empty():
		return false
	Game.fresh()
	Game.map = d["map"]
	Game.party = String(d.get("party", Game.party))
	Game.hour = fposmod(float(d.get("hour", 15.6)), 24.0)
	Game.played = float(d.get("played", 0.0))
	Game.saved_at = Game.played
	Game.boss_down = bool(d.get("boss_down", false))
	Game.checkpoint = clampi(int(d.get("checkpoint", 0)), 0, Encounters.CHECKPOINTS.size() - 1)
	for id: Variant in _list(d, "arms"):
		if Arms.ITEMS.has(id) and not Arms.has(id):
			Arms.owned.append(String(id))
	if Arms.has(String(d.get("wielded", ""))):
		Arms.wielded = d["wielded"]
	var have := _table(d, "materials")
	for id: String in have:
		if Materials.ITEMS.has(id):
			Materials.have[id] = clampi(int(have[id]), 0, int(Materials.ITEMS[id]["max"]))
	var coins: Variant = d.get("coins", 0)
	Bag.earn(int(coins) if coins is float or coins is int else 0)
	for e: Variant in _list(d, "bag"):
		if e is Array and e.size() == 2 and Goods.ITEMS.has(e[0]) and (e[1] is float or e[1] is int) and e[1] >= 1:
			Bag.add(String(e[0]), int(e[1]))
	for id: Variant in _list(d, "found"):
		Materials.found[String(id)] = true
	var taken := _table(d, "taken")
	for m: String in taken:
		if taken[m] is Array:
			var keys := {}
			for k: Variant in taken[m]:
				keys[String(k)] = true
			Game.taken[m] = keys
	var ammo := {}
	var bag := _table(d, "ammo")
	for id: String in Throwables.ITEMS:
		ammo[id] = clampi(int(bag.get(id, 0)), 0, int(Throwables.ITEMS[id]["max"]))
	var worn := String(d.get("equipped", ""))
	Game.carry = {
		"ammo": ammo,
		"essence": clampf(float(d.get("essence", 0.0)), 0.0, Player.ESSENCE_MAX),
		"hp": clampf(float(d.get("hp", Player.MAX_HP)), 1.0, Player.MAX_HP),
		"remedies": clampi(int(d.get("remedies", 0)), 0, Game.REMEDY_MAX),
		"equipped": worn if Throwables.ITEMS.has(worn) else "",
		"pos": Vector3(d["pos"][0], d["pos"][1], d["pos"][2]),
		"facing": float(d.get("facing", 0.0)),
	}
	return true


static func _list(d: Dictionary, k: String) -> Array:
	return d[k] if d.get(k) is Array else []


static func _table(d: Dictionary, k: String) -> Dictionary:
	return d[k] if d.get(k) is Dictionary else {}


## "Rocca Bellavalle, 25/12 às 14:30, 1 h 20 min de jogo"
static func describe(d: Dictionary) -> String:
	var t := Time.get_datetime_dict_from_unix_time(int(d.get("when", 0)) + int(Time.get_time_zone_from_system()["bias"]) * 60)
	var m := int(float(d.get("played", 0.0)) / 60.0)
	var long := "%d h %02d min" % [m / 60, m % 60] if m >= 60 else "%d min" % m
	return "%s\n%02d/%02d às %02d:%02d  —  %s de jogo" % [PLACES[d["map"]], t["day"], t["month"], t["hour"], t["minute"], long]
