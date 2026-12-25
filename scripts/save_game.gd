class_name SaveGame
extends RefCounted
## Guarda no celular as moedas, a bolsa, as armas e os achados unicos. So liga
## quando se joga pela tela inicial (os testes e o Modo Teste nao gravam).
## Grava num arquivo novo e so depois troca: se o jogo cair no meio, o antigo fica.

const VERSION := 1

static var on := false
static var path := "user://partida.cfg"
static var kit := {}  # municao, ervas, vida: o que o proximo mapa recebe


static func exists() -> bool:
	return FileAccess.file_exists(path) or FileAccess.file_exists(path + ".bak")


## Partida nova: tudo ao comeco, na memoria e no disco.
static func wipe() -> void:
	_blank()
	for f: String in [path, path + ".bak", path + ".tmp"]:
		if FileAccess.file_exists(f):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(f))


static func _blank() -> void:
	Bag.reset()
	Arms.reset()
	Materials.reset()
	kit = {}


## to, by: mapa e porta para onde ele vai, quando grava na travessia.
static func write(g: Game, to := Game.map, by := Game.door) -> void:
	if not on or g.valley == null or g.player == null:
		return
	kit = {"ammo": g.player.ammo.duplicate(), "essence": g.player.essence, "remedies": g.remedies, "equipped": g.player.equipped,
		"hp": g.player.hp if g.player.hp > 0.0 else Player.MAX_HP}
	var c := ConfigFile.new()
	c.set_value("jogo", "versao", VERSION)
	c.set_value("jogo", "hora", Game.hour)
	c.set_value("jogo", "mapa", to)
	c.set_value("jogo", "porta", by)
	c.set_value("bolsa", "moedas", Bag.coins)
	c.set_value("bolsa", "espacos", Bag.slots)
	c.set_value("armas", "tem", Array(Arms.owned))
	c.set_value("armas", "em_uso", Arms.wielded)
	c.set_value("achados", "materiais", Materials.have)
	c.set_value("achados", "unicos", Materials.found)
	for k: String in kit:
		c.set_value("samurai", k, kit[k])
	if c.save(path + ".tmp") != OK:
		return
	var d := DirAccess.open(path.get_base_dir())
	if FileAccess.file_exists(path):
		d.rename(path, path + ".bak")
	d.rename(path + ".tmp", path)


## Le a partida. Arquivo estragado: usa a copia anterior.
static func read() -> bool:
	_blank()
	for f: String in [path, path + ".bak"]:
		var c := ConfigFile.new()
		if FileAccess.file_exists(f) and c.load(f) == OK and c.has_section_key("jogo", "versao"):
			_fill(c)
			return true
	return false


static func _fill(c: ConfigFile) -> void:
	Game.hour = fposmod(_num(c.get_value("jogo", "hora", 15.6), 15.6), 24.0)
	var at: Variant = c.get_value("jogo", "mapa", "")
	Game.map = at if at is String and at in ["", "abrigo", "caverna", "pedras"] else ""
	var by: Variant = c.get_value("jogo", "porta", "")
	Game.door = by if by is String else ""
	Bag.earn(int(_num(c.get_value("bolsa", "moedas", 0))))
	for s: Variant in _list(c.get_value("bolsa", "espacos", [])):
		if s is Array and s.size() == 2 and Goods.ITEMS.has(s[0]) and _num(s[1]) >= 1.0:
			Bag.add(s[0], int(s[1]))
	for id: Variant in _list(c.get_value("armas", "tem", [])):
		if Arms.ITEMS.has(id) and not Arms.has(id):
			Arms.owned.append(id)
	var use: Variant = c.get_value("armas", "em_uso", Arms.KATANA)
	Arms.wielded = use if use is String and Arms.has(use) else Arms.KATANA
	var have := _dict(c.get_value("achados", "materiais", {}))
	for id: Variant in have:
		if Materials.ITEMS.has(id):
			Materials.have[id] = clampi(int(_num(have[id])), 0, int(Materials.ITEMS[id]["max"]))
	Materials.found = _dict(c.get_value("achados", "unicos", {}))
	var ammo := {}
	var had := _dict(c.get_value("samurai", "ammo", {}))
	for id: String in Throwables.ITEMS:
		ammo[id] = clampi(int(_num(had.get(id, 0))), 0, int(Throwables.ITEMS[id]["max"]))
	var held: Variant = c.get_value("samurai", "equipped", "")
	kit = {"ammo": ammo, "equipped": held if held is String and int(ammo.get(held, 0)) > 0 else "",
		"essence": clampf(_num(c.get_value("samurai", "essence", Player.ESSENCE_MAX)), 0.0, Player.ESSENCE_MAX),
		"remedies": clampi(int(_num(c.get_value("samurai", "remedies", 0))), 0, Game.REMEDY_MAX),
		"hp": clampf(_num(c.get_value("samurai", "hp", Player.MAX_HP)), 1.0, Player.MAX_HP)}


static func _num(x: Variant, other := 0.0) -> float:
	return float(x) if x is int or (x is float and is_finite(x)) else other


static func _list(x: Variant) -> Array:
	return x if x is Array else []


static func _dict(x: Variant) -> Dictionary:
	return x if x is Dictionary else {}
