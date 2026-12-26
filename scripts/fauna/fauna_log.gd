class_name FaunaLog
extends RefCounted
## Memoria da caca nesta partida: o sorteio de cada territorio, as pausas depois
## de um abate, os corpos por recolher e o caderno. Vai para o jogo salvo.

const VERSION := 1

static var w := 1  # janela: conta os periodos que ja passaram; w % 4 = periodo
static var draws := {}  # territorio -> {w, who, white, herd: [{id, hp, x, z, state}], why}
static var rest := {}  # "territorio|especie" -> primeira janela em que pode voltar
static var white_day := -1  # dia que ja teve corco branco
static var white_from := 0  # janela em que o branco volta a ser possivel
static var bodies: Array = []  # {id, kind, white, x, z, yaw, side, loot, until, land}
static var book := {}  # especie -> {lands, times, act, loot, kills, white}
static var next_id := 1
static var told := {}  # dicas ja dadas
static var forced := {}  # so para testes: {"who": especie}


static func reset() -> void:
	w = FaunaData.period(Game.hour)
	draws = {}
	rest = {}
	white_day = -1
	white_from = 0
	bodies = []
	book = {}
	next_id = 1
	told = {}


## Acompanha o relogio, tambem quando a hora pula (dormir).
static func tick(hour: float) -> void:
	var now := FaunaData.period(hour)
	var step := posmod(now - w, 4)
	if step > 0:
		w += step
		bodies = bodies.filter(func(b: Dictionary) -> bool: return int(b["until"]) > w or b.has("held"))


## O sorteio deste territorio nesta janela: um so, sempre o mesmo.
static func draw(land: String) -> Dictionary:
	if draws.has(land) and int(draws[land]["w"]) == w:
		return draws[land]
	var d := roll(land, w, Game.party)
	var who: String = d["who"]
	if forced.has("who"):
		who = forced["who"]
		d = {"w": w, "who": who, "white": false, "n": 1, "why": ""}
	elif who != "":
		if int(rest.get("%s|%s" % [land, who], 0)) > w:
			d["why"] = "%s em descanso" % who
			d["who"] = ""
		elif d["white"]:
			if white_day == w / 4 or white_from > w:
				d["white"] = false
			else:
				white_day = w / 4
	d["herd"] = []
	if d["who"] != "":
		for i in int(d["n"]):
			d["herd"].append({"id": next_id, "hp": float(FaunaData.SPECIES[d["who"]]["hp"]), "state": "fora", "runs": 0})
			next_id += 1
	draws[land] = d
	return d


## So a conta, sem guardar nada (os testes conferem a distribuicao por aqui).
static func roll(land: String, window: int, party: String) -> Dictionary:
	var rng := RandomNumberGenerator.new()
	rng.seed = hash("%s|%s|%d" % [party, land, window])
	rng.randf()
	var per := window % 4
	var x := rng.randf() * 100.0
	var out := {"w": window, "who": "", "white": false, "n": 1, "why": "vazio"}
	for e: Array in FaunaData.TABLES[land][per]:
		x -= e[1]
		if x < 0.0:
			out["who"] = e[0]
			out["why"] = ""
			break
	var both := rng.randf()
	var pale := rng.randf()
	if out["who"] != "" and both < float(FaunaData.SPECIES[out["who"]].get("pair", 0.0)):
		out["n"] = 2
	if out["who"] == "corco" and FaunaData.LANDS[land]["white"] and per in [FaunaData.MADRUGADA, FaunaData.TARDE] and pale < FaunaData.WHITE:
		out["white"] = true
	return out


static func white(land: String, who: String) -> bool:
	return who == "corco" and draws.has(land) and bool(draws[land]["white"])


## Abatido pelo samurai: pausa a especie ali e guarda o que ha para recolher.
static func fell(land: String, m: Dictionary, kind: String, pale: bool, at: Vector3, yaw: float, side: float, bonus: bool) -> Dictionary:
	m["state"] = "morto"
	var s: Dictionary = FaunaData.SPECIES[kind]
	if land != "":
		rest["%s|%s" % [land, kind]] = w + int(s["rest"])
	if pale:
		white_from = w + FaunaData.WHITE_REST
	var loot: Dictionary = (FaunaData.WHITE_LOOT if pale else s["loot"]).duplicate()
	if bonus and s["meat"] != "":
		loot[s["meat"]] = int(loot[s["meat"]]) + 1
	var b := {"id": int(m["id"]), "kind": kind, "white": pale, "x": at.x, "z": at.z, "yaw": yaw, "side": side, "loot": loot, "until": w + FaunaData.BODY_LIFE, "land": land}
	if land != "":
		bodies.append(b)
	var n := note(kind)
	n["kills"] = int(n["kills"]) + 1
	return b


## Passa o que couber para a bolsa. Devolve [recolhido, ficou].
static func collect(b: Dictionary) -> Array:
	var got := {}
	var left := {}
	for id: String in b["loot"]:
		var n: int = b["loot"][id]
		var fit := clampi(FaunaData.STACK - int(Purse.goods.get(id, 0)), 0, n)
		if fit > 0:
			got[id] = fit
			Purse.goods[id] = int(Purse.goods.get(id, 0)) + fit
			var k := note(b["kind"])
			if not id in k["loot"]:
				k["loot"].append(id)
		if n > fit:
			left[id] = n - fit
	b["loot"] = left
	if left.is_empty():
		bodies.erase(b)
	return [got, left]


# ------------------------------------------------------------------ caderno

static func note(kind: String) -> Dictionary:
	if not book.has(kind):
		book[kind] = {"lands": [], "times": [], "act": false, "loot": [], "kills": 0, "white": false}
	return book[kind]


## Viu o bicho com calma: entra no caderno.
static func saw(kind: String, land: String, pale: bool) -> bool:
	var fresh := not book.has(kind) or (pale and not bool(book[kind]["white"]))
	var n := note(kind)
	if land != "" and not land in n["lands"]:
		n["lands"].append(land)
	var per := w % 4
	if land != "" and not per in n["times"]:
		n["times"].append(per)
	if pale:
		n["white"] = true
	return fresh


# ------------------------------------------------------------------ jogo salvo

static func pack() -> Dictionary:
	var keep := {}
	for land: String in draws:
		if int(draws[land]["w"]) == w or (draws[land]["herd"] as Array).any(func(m: Dictionary) -> bool: return m["state"] == "vivo"):
			keep[land] = draws[land]
	var hold := {}
	for k: String in rest:
		if int(rest[k]) > w:
			hold[k] = rest[k]
	var laid := []
	for b: Dictionary in bodies:
		var c := b.duplicate()
		c.erase("held")
		laid.append(c)
	return {"version": VERSION, "w": w, "draws": keep, "rest": hold, "white_day": white_day, "white_from": white_from, "bodies": laid, "book": book, "next": next_id, "told": told.keys()}


## Confere tudo: jogo antigo ou estragado abre com a mata ainda por sortear.
static func unpack(d: Dictionary) -> void:
	reset()
	if int(d.get("version", 0)) != VERSION:
		return
	w = maxi(int(d.get("w", w)), 0)
	tick(Game.hour)
	white_day = int(d.get("white_day", -1))
	white_from = int(d.get("white_from", 0))
	next_id = maxi(int(d.get("next", 1)), 1)
	for k: Variant in d.get("told", []):
		told[String(k)] = true
	var hold: Variant = d.get("rest")
	if hold is Dictionary:
		for k: String in hold:
			rest[k] = int(hold[k])
	var old: Variant = d.get("draws")
	if old is Dictionary:
		for land: String in old:
			var o: Dictionary = old[land]
			if not FaunaData.LANDS.has(land) or not o.get("herd") is Array:
				continue
			var who := String(o.get("who", ""))
			if who != "" and not FaunaData.SPECIES.has(who):
				continue
			var herd := []
			for m: Dictionary in o["herd"]:
				var c := {"id": int(m.get("id", 0)), "hp": float(m.get("hp", 1.0)), "state": String(m.get("state", "fora")), "runs": int(m.get("runs", 0))}
				if m.has("x"):
					c["x"] = float(m["x"])
					c["z"] = float(m["z"])
				herd.append(c)
			draws[land] = {"w": int(o.get("w", 0)), "who": who, "white": bool(o.get("white", false)), "n": herd.size(), "why": String(o.get("why", "")), "herd": herd}
			if o.get("signs") is Array:
				var marks := []
				for s: Dictionary in o["signs"]:
					if FaunaData.SIGNS.has(s.get("k")) and marks.size() < 3:
						marks.append({"x": float(s["x"]), "z": float(s["z"]), "a": float(s["a"]), "k": String(s["k"])})
				draws[land]["signs"] = marks
	for b: Variant in d.get("bodies", []):
		if not b is Dictionary or not FaunaData.SPECIES.has(b.get("kind")) or int(b.get("until", 0)) <= w or not b.get("loot") is Dictionary:
			continue
		var loot := {}
		for id: String in b["loot"]:
			if Goods.ITEMS.has(id) and int(b["loot"][id]) > 0:
				loot[id] = mini(int(b["loot"][id]), 4)
		if not loot.is_empty():
			bodies.append({"id": int(b["id"]), "kind": b["kind"], "white": bool(b["white"]), "x": float(b["x"]), "z": float(b["z"]), "yaw": float(b["yaw"]), "side": float(b["side"]), "loot": loot, "until": int(b["until"]), "land": String(b.get("land", ""))})
	var pages: Variant = d.get("book")
	if pages is Dictionary:
		for kind: String in pages:
			if FaunaData.SPECIES.has(kind):
				var p: Dictionary = pages[kind]
				var n := note(kind)
				n["lands"] = (p.get("lands", []) as Array).filter(func(l: Variant) -> bool: return FaunaData.LANDS.has(l))
				n["times"] = (p.get("times", []) as Array).map(func(t: Variant) -> int: return clampi(int(t), 0, 3))
				n["loot"] = (p.get("loot", []) as Array).filter(func(i: Variant) -> bool: return Goods.ITEMS.has(i))
				n["act"] = bool(p.get("act", false))
				n["kills"] = int(p.get("kills", 0))
				n["white"] = bool(p.get("white", false))


## Uma volta de clareza para o caderno: [titulo, linhas].
static func page(kind: String) -> Array:
	var n: Dictionary = book[kind]
	var s: Dictionary = FaunaData.SPECIES[kind]
	var where: Array = (n["lands"] as Array).map(func(l: String) -> String: return FaunaData.LANDS[l]["name"])
	var when: Array = (n["times"] as Array).map(func(t: int) -> String: return FaunaData.PERIOD_NAMES[t])
	var lines := []
	if not where.is_empty():
		lines.append("Visto: %s, %s." % [", ".join(PackedStringArray(where)), " e ".join(PackedStringArray(when))])
	if n["act"]:
		lines.append(s["habit"])
	if not (n["loot"] as Array).is_empty():
		lines.append("Rendeu: %s." % ", ".join(PackedStringArray((n["loot"] as Array).map(func(i: String) -> String: return String(Goods.ITEMS[i]["name"]).to_lower()))))
	if n["white"]:
		lines.append("Um deles era branco como marfim, com uma orelha escura.")
	return [s["name"], lines]
