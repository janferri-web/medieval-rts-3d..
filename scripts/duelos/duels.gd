class_name Duels
extends RefCounted
## Duelos apostados: quem luta, onde, o que se arrisca e o que se ganha. Para um
## duelista novo basta uma linha em ROSTER, o lutador dele em Enemy.STYLES (ou
## classe propria, como Goro) e o lugar em Villager.CAST.

## level = 1 a 5: quanto maior, mais a aposta rende. ring = centro da luta;
## first = o que ele entrega na primeira vitoria apostada.
const ROSTER := {
	"goro": {"name": "Goro, o Barqueiro da Bruma", "level": 3, "how": "Pesado e paciente", "arts": "Bruma, reflexo, enguia e sino de água",
		"ring": Vector2(-8.0, 76.0), "limit": 9.5, "bets": [40, 100, 200], "first": {"leme_mudo": 1},
		"where": "Um balseiro espera na outra margem, à esquerda da ponte.",
		"hello": "A ponte levou os meus passageiros. Agora quem atravessa comigo paga de outro jeito. O que você põe na balsa?",
		"again": "O rio lembra de você, e eu também. O que vai na balsa hoje?",
		"poor": "Bolsos vazios não pesam na balsa. Lute por treino, se quiser.",
		"won_first": "Quarenta anos segurando esse leme. Leve. Uma balsa parada não precisa dele, e eu ainda tenho o de reserva.",
		"won": "A correnteza virou. Aposta é aposta: conte as moedas.",
		"lost": "Todo mundo afunda uma vez. A sua aposta fica comigo; venha buscar quando souber nadar.",
		"free_won": "Bom braço. Da próxima vez, ponha algo na balsa.",
		"free_lost": "De graça, e ainda assim saiu caro. Descanse."},
}
const PLAIN := 260  # valor de arma sem preco de loja
const NEVER := [Arms.BOKKEN, Arms.KATANA, Arms.BOW, Arms.LANCE]  # nao se apostam

static var wins := {}  # quem -> vitorias
static var losses := {}
static var held := {}  # quem -> {item: quantos} que ele ganhou do jogador
static var bet := {}  # aposta da luta de agora: {} | {"coins": n} | {"item": id}


static func reset() -> void:
	wins = {}
	losses = {}
	held = {}
	bet = {}


static func pack() -> Dictionary:
	return {"wins": wins.duplicate(), "losses": losses.duplicate(), "held": held.duplicate(true)}


static func unpack(d: Dictionary) -> void:
	reset()
	for k: Array in [["wins", wins], ["losses", losses]]:
		var had: Variant = d.get(k[0])
		if had is Dictionary:
			for who: String in had:
				if ROSTER.has(who):
					k[1][who] = clampi(int(had[who]), 0, 9999)
	var kept: Variant = d.get("held")
	if kept is Dictionary:
		for who: String in kept:
			if ROSTER.has(who) and kept[who] is Dictionary:
				var bag := {}
				for id: String in kept[who]:
					if (Goods.ITEMS.has(id) or Arms.ITEMS.has(id)) and int(kept[who][id]) > 0:
						bag[id] = int(kept[who][id])
				if not bag.is_empty():
					held[who] = bag


static func won(who: String) -> int:
	return int(wins.get(who, 0))


static func stars(who: String) -> String:
	var n: int = ROSTER[who]["level"]
	return "★".repeat(n) + "☆".repeat(5 - n)


static func value(id: String) -> int:
	return int(Goods.ITEMS[id]["price"]) if Goods.ITEMS.has(id) else int(Arms.ITEMS[id].get("price", PLAIN))


static func title(id: String) -> String:
	return String(Goods.ITEMS[id]["name"] if Goods.ITEMS.has(id) else Arms.ITEMS[id]["name"])


## Quantas moedas se ganha alem de ficar com a aposta.
static func prize(who: String, worth: int) -> int:
	return roundi(worth * (0.75 + 0.25 * int(ROSTER[who]["level"])))


## O que da para apostar: achados da bolsa e armas guardadas (nunca a que esta em
## uso), do mais caro para o mais barato.
static func items() -> Array[String]:
	var out: Array[String] = []
	for id: String in Purse.goods:
		if int(Purse.goods[id]) > 0 and value(id) >= 10:
			out.append(id)
	for id in Arms.owned:
		if not id in NEVER and id != Arms.wielded and id != Arms.blade and id != Arms.bow and not Arms.ITEMS[id].has("loan"):
			out.append(id)
	out.sort_custom(func(a: String, b: String) -> bool: return value(a) > value(b))
	return out


static func can(stake: Dictionary) -> bool:
	if stake.has("coins"):
		return Purse.coins >= int(stake["coins"])
	return stake.is_empty() or String(stake["item"]) in items()


## Fecha a conta. Devolve {coins, gifts, first, lost} para quem mostra na tela.
static func settle(who: String, victory: bool) -> Dictionary:
	var out := {"coins": 0, "gifts": {}, "first": false, "lost": ""}
	var stake := bet
	bet = {}
	if stake.is_empty():
		return out
	if victory:
		out["first"] = won(who) == 0
		wins[who] = won(who) + 1
		out["coins"] = prize(who, int(stake["coins"]) if stake.has("coins") else value(stake["item"]))
		out["gifts"] = (held.get(who, {}) as Dictionary).duplicate()  # devolve o que tinha levado
		held.erase(who)
		if out["first"]:
			for id: String in ROSTER[who]["first"]:
				if not Arms.has(id):
					out["gifts"][id] = ROSTER[who]["first"][id]
		return out
	losses[who] = int(losses.get(who, 0)) + 1
	if stake.has("coins"):
		var n := mini(int(stake["coins"]), Purse.coins)
		Purse.coins -= n
		out["lost"] = "%d moedas" % n
		return out
	var id: String = stake["item"]
	if Purse.goods.has(id):
		Purse.sell(Purse.goods, id, 1, 0)
	else:
		Arms.owned.erase(id)
	var bag: Dictionary = held.get(who, {})
	bag[id] = int(bag.get(id, 0)) + 1
	held[who] = bag
	out["lost"] = title(id)
	return out


static func held_text(who: String) -> String:
	var bag: Dictionary = held.get(who, {})
	return ", ".join(bag.keys().map(func(id: String) -> String: return title(id)))
