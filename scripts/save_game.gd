class_name SaveGame
extends RefCounted
## Jogo salvo no celular: um arquivo so, mais a copia do salvamento anterior.
## Guarda o lugar, a hora, a vida, os itens, as armas e o que ja foi recolhido.
## O jogo salva sozinho (Game.autosave) e tambem pelo menu, no mesmo arquivo.
## Inimigos comuns nao ficam guardados: ao carregar, estao de volta aos postos.

const VERSION := 1
static var RETIRED: Array[String] = ["", "pedras"]  # os testes destes mapas esvaziam a lista
const PLACES := {"": "Val Cinerea", "pedras": "Vale das Pedras Altas", "abrigo": "Rocca Bellavalle", "caverna": "Caverna das Profundezas"}
const MAIN := "user://jogo.json"
const TRIAL := "user://teste_torneio.json"  # "Testar torneio": nunca toca no jogo de verdade
const HUNTED := "user://teste_procurados.json"  # "Testar: Procurados", tambem separado

static var path := MAIN  # os testes usam outro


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
	var moved := Game.map in RETIRED  # o lugar saiu do jogo: acorda na vila, com tudo o que tinha
	if moved:
		Game.map = "abrigo"
	Game.party = String(d.get("party", Game.party))
	Game.hour = fposmod(float(d.get("hour", 15.6)), 24.0)
	Game.day = clampi(int(d.get("day", 1)), 1, 99999)  # salvo antigo: comeca a contar agora
	Tourney.unpack(_table(d, "torneio"))
	Game.played = float(d.get("played", 0.0))
	Game.saved_at = Game.played
	Game.boss_down = bool(d.get("boss_down", false))
	Game.checkpoint = clampi(int(d.get("checkpoint", 0)), 0, Encounters.CHECKPOINTS.size() - 1)
	if d.get("styles") is Dictionary:
		Styles.unpack(d["styles"])
		Arms.owned = []
	else:  # salvo antes de existir o mestre: segue sabendo tudo
		Styles.reset()
		Arms.reset()
	for id: Variant in _list(d, "arms"):
		if Arms.ITEMS.has(id) and not Arms.has(id) and not Arms.ITEMS[id].has("loan"):
			Arms.owned.append(String(id))
	Arms.wielded = Arms.HANDS
	for k: String in ["blade", "bow", "wielded"]:
		var id := String(d.get(k, ""))
		if Arms.has(id):
			if Arms.is_blade(id) and k != "bow":
				Arms.blade = id
			elif Arms.is_bow(id) and k != "blade":
				Arms.bow = id
			if k == "wielded" and Arms.barred(id) == "":
				Arms.wielded = id
	Arms.arrows = clampi(int(d.get("arrows", Arms.ARROWS_MAX)), 0, Arms.ARROWS_MAX)
	var have := _table(d, "materials")
	for id: String in have:
		if Materials.ITEMS.has(id):
			Materials.have[id] = clampi(int(have[id]), 0, int(Materials.ITEMS[id]["max"]))
	for id: Variant in _list(d, "found"):
		Materials.found[String(id)] = true
	var taken := _table(d, "taken")
	for m: String in taken:
		if taken[m] is Array:
			var keys := {}
			for k: Variant in taken[m]:
				keys[String(k)] = true
			Game.taken[m] = keys
	Purse.unpack(_table(d, "purse"))
	Wardrobe.unpack(_table(d, "wardrobe"))
	Story.unpack(_table(d, "story"), Game.hour)
	Quests.unpack(_table(d, "quests"))
	FaunaLog.unpack(_table(d, "fauna"))
	Neighbors.unpack(_list(d, "vizinhos"))
	Wanted.unpack(_table(d, "procurados"))  # depois das roupas e armas: os premios vivem la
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
	if moved:
		Game.carry.erase("pos")
		Game.carry.erase("facing")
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
