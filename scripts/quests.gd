class_name Quests
extends RefCounted
## Missoes e licoes desta partida: o que o mestre ensina, o desafio, as
## encomendas de peixe e as cacadas do guarda. Vale em todos os mapas.

## Licoes do mestre. cost = respeito que se gasta; own = precisa ter a arma;
## arm = arma emprestada no treino. Passos: hit (acertar o mestre), guard
## (defender), shoot (acertar os alvos), use (usar um movimento) e spar (lutar).
const LESSONS := {
	"luta": {"name": "Lutar com o Mestre Genzo", "about": "Um treino de verdade. Quanto melhor você lutar, mais respeito e moedas ganha."},
	"espada": {"name": "Espada", "cost": 1, "arm": Arms.BOKKEN, "steps": [
		{"do": "hit", "n": 8, "say": "Acerte 8 golpes no Mestre Genzo", "keys": "□ □ □"},
		{"do": "hit", "n": 2, "say": "Termine a sequência com força", "keys": "□ □ △", "moves": ["shoulder", "heavy", "heavy2", "heavy3"]},
		{"do": "guard", "n": 3, "say": "Fique parado e defenda 3 golpes", "keys": "Segurar ○"},
		{"do": "spar", "foe": "mestre_espada", "say": "Agora lute com ele"}]},
	"arco": {"name": "Arco", "cost": 1, "arm": Arms.BOW, "steps": [
		{"do": "shoot", "n": 4, "say": "Acerte 4 flechas nos alvos de palha", "keys": "Segurar □ e soltar"},
		{"do": "shoot", "n": 3, "walk": true, "say": "Agora 3 flechas andando para o lado", "keys": "Segurar □ + direcional"}]},
	"boxe": {"name": "Boxe", "cost": 2, "steps": [
		{"do": "hit", "n": 10, "say": "Jab, direto e ganchos: acerte 10 socos", "keys": "□ □ □ □"},
		{"do": "hit", "n": 1, "say": "Acerte a chuva de socos", "keys": "Segurar □", "moves": ["boxe_chuva"]},
		{"do": "guard", "n": 4, "say": "Feche a guarda e defenda 4 golpes", "keys": "Segurar ○"},
		{"do": "spar", "foe": "mestre", "say": "Agora lute com ele"}]},
	"ninja": {"name": "Ninja", "cost": 2, "steps": [
		{"do": "hit", "n": 8, "say": "Mãos de faca e chutes: acerte 8", "keys": "□ □ □ □"},
		{"do": "hit", "n": 3, "say": "Acerte 3 voadoras", "keys": "△", "moves": ["nin_voadora"]},
		{"do": "spar", "foe": "mestre", "say": "Agora lute com ele"}]},
	"machado": {"name": "Machado", "cost": 2, "own": "machado", "steps": [
		{"do": "hit", "n": 6, "say": "Sinta o peso: acerte 6 golpes", "keys": "□ □ □", "moves": ["mac_1", "mac_2", "mac_3"]},
		{"do": "hit", "n": 3, "say": "Gire com o machado e acerte 3 vezes", "keys": "△ △", "moves": ["mac_baixo", "mac_alto"]},
		{"do": "hit", "n": 1, "say": "Salte e caia com o machado", "keys": "Correndo + □", "moves": ["mac_salto"]},
		{"do": "spar", "foe": "mestre_espada", "say": "Agora lute com ele"}]},
	"capoeira": {"name": "Capoeira", "cost": 3, "steps": [
		{"do": "hit", "n": 6, "say": "Entre na ginga: acerte 6 chutes", "keys": "□ □ □"},
		{"do": "hit", "n": 2, "say": "Acerte 2 rasteiras", "keys": "□ △", "moves": ["cap_rasteira"]},
		{"do": "hit", "n": 1, "say": "Acerte o furacão", "keys": "Segurar □", "moves": ["cap_furacao"]},
		{"do": "spar", "foe": "mestre", "say": "Agora lute com ele"}]},
	"energia": {"name": "Corte de energia", "cost": 3, "after": "espada", "arm": Arms.BOKKEN, "steps": [
		{"do": "hit", "n": 3, "say": "Junte energia e solte no Mestre Genzo", "keys": "Segurar △ e soltar", "label": "Corte de energia"},
		{"do": "hit", "n": 2, "say": "Gire cortando tudo em volta", "keys": "Segurar □", "moves": ["spin"]},
		{"do": "spar", "foe": "mestre_espada", "say": "Agora lute com ele"}]},
	"vento": {"name": "Golpes de vento", "cost": 3, "after": "energia", "arm": Arms.BOKKEN, "steps": [
		{"do": "hit", "n": 3, "say": "Solte a lâmina de vento", "keys": "Botão de vento", "label": "Kamaitachi"},
		{"do": "use", "n": 1, "say": "Chame o ciclone", "keys": "Botão do tornado", "label": "Estilo Vento"},
		{"do": "spar", "foe": "mestre_espada", "say": "Agora lute com ele"}]},
}
const ORDER := ["espada", "arco", "boxe", "ninja", "machado", "capoeira", "energia", "vento"]

## Encomendas do pescador, uma depois da outra; no fim repetem as ultimas.
const FISH := [
	{"want": {"ayu": 2}, "coins": 40, "say": "Duas ayus para o almoço. Elas ficam perto da ponte."},
	{"want": {"carpa": 3}, "coins": 70, "say": "A taverna quer três carpas hoje."},
	{"want": {"ayu": 3, "carpa": 2}, "coins": 95, "gift": {"flechas": 10}, "say": "Tem festa na vila: três ayus e duas carpas."},
	{"want": {"namazu": 1}, "coins": 130, "say": "Um namazu grande dorme no fundo. Ninguém aqui consegue pegar."},
	{"want": {"dourada": 1}, "coins": 190, "gift": {"remedio": 2}, "say": "Dizem que há uma dourada nesse rio. Traga e eu pago bem."},
	{"want": {"carpa": 4}, "coins": 80, "say": "Mais quatro carpas e a semana está feita."},
]
## Cacadas do guarda: bandidos acampados do outro lado do rio.
const HUNTS := [
	{"band": ["ashigaru", "ashigaru", "ronin"], "camp": Vector2(42, 88), "coins": 90, "gift": {"flechas": 15}, "say": "Três bandidos acamparam do outro lado da ponte e roubam quem passa. Preciso de alguém que os tire de lá."},
	{"band": ["ronin", "shinobi", "ashigaru", "shinobi", "ronin"], "camp": Vector2(-50, 78), "coins": 180, "gift": {"sabre": 1}, "say": "Voltaram em maior número. São cinco agora. Limpe o acampamento e o sabre do meu capitão é seu."},
	{"band": ["ashigaru", "shinobi", "ronin", "carnical", "shinobi", "carnical"], "camp": Vector2(-82, 76), "coins": 350, "gift": {"remedio": 3}, "say": "Falta o bando do chefe, com dois homens de armadura. Se eles caírem, a estrada é nossa."},
]

static var respect := 0
static var bouts := 0  # treinos de luta feitos (o mestre vai ficando mais duro)
static var duel := 0  # vezes que venceu o desafiante
static var fish := 0  # encomendas entregues
static var hunt := 0  # cacadas entregues
static var hunting := false
static var kills := 0
static var guide := ""  # quem a seta mostra


static func reset() -> void:
	respect = 0
	bouts = 0
	duel = 0
	fish = 0
	hunt = 0
	hunting = false
	kills = 0
	guide = ""
	Duels.reset()


## Comeco da aventura: a seta leva ao mestre.
static func start() -> void:
	reset()
	guide = "mestre"


static func pack() -> Dictionary:
	return {"respect": respect, "bouts": bouts, "duel": duel, "fish": fish, "hunt": hunt, "hunting": hunting, "kills": kills, "guide": guide, "duels": Duels.pack()}


static func unpack(d: Dictionary) -> void:
	reset()
	respect = clampi(int(d.get("respect", 0)), 0, 999)
	bouts = clampi(int(d.get("bouts", 0)), 0, 9999)
	duel = clampi(int(d.get("duel", 0)), 0, 9999)
	fish = clampi(int(d.get("fish", 0)), 0, 9999)
	hunt = clampi(int(d.get("hunt", 0)), 0, HUNTS.size())
	hunting = bool(d.get("hunting", false)) and hunt < HUNTS.size()
	kills = clampi(int(d.get("kills", 0)), 0, 9999)
	var bets: Variant = d.get("duels")
	Duels.unpack(bets if bets is Dictionary else {})
	var g := String(d.get("guide", ""))
	guide = g if Villager.CAST.has(g) else ""


## Por que esta licao ainda nao pode ("" = pode).
static func barred(id: String) -> String:
	var l: Dictionary = LESSONS[id]
	if id == "luta":
		return ""
	if bouts == 0:
		return "Primeiro, lute com ele"
	if l.has("after") and not l["after"] in Styles.learned:
		return "Aprenda antes: %s" % LESSONS[l["after"]]["name"]
	if l.has("own") and heavy() == "":
		return "Traga um machado ou uma maça"
	if respect < int(l["cost"]):
		return "Falta respeito: %d de %d" % [respect, l["cost"]]
	return ""


## Machado ou maca que o samurai tem ("" = nenhum).
static func heavy() -> String:
	if Arms.has(Arms.blade) and Arms.is_blade(Arms.blade) and Arms.ITEMS[Arms.blade]["kind"] in Arms.HEAVY:
		return Arms.blade
	for id in Arms.owned:
		if Arms.is_blade(id) and Arms.ITEMS[id]["kind"] in Arms.HEAVY:
			return id
	return ""


static func order() -> Dictionary:
	return FISH[fish] if fish < FISH.size() else FISH[1 + fish % (FISH.size() - 1)]


static func can_deliver() -> bool:
	var w: Dictionary = order()["want"]
	return w.keys().all(func(k: String) -> bool: return int(Purse.fish.get(k, 0)) >= int(w[k]))


## "2 Ayu, 1 Carpa (voce tem 1 e 0)"
static func order_text() -> String:
	var parts := PackedStringArray()
	var w: Dictionary = order()["want"]
	for k: String in w:
		parts.append("%s %d/%d" % [FishSchool.SPECIES[k]["name"], mini(int(Purse.fish.get(k, 0)), int(w[k])), w[k]])
	return ",  ".join(parts)


static func hunt_done() -> bool:
	return hunting and kills >= (HUNTS[hunt]["band"] as Array).size()


## "90 moedas e 15 flechas"
static func prize() -> String:
	var h: Dictionary = HUNTS[hunt]
	var g: Dictionary = h["gift"]
	return "%d moedas e %s" % [h["coins"], "um sabre" if g.has("sabre") else ("%d flechas" % g["flechas"] if g.has("flechas") else "%d remédios" % g["remedio"])]


## O que aparece na aba Missoes: [quem, titulo, situacao, premio, feita]
static func board() -> Array:
	var out := []
	var n := ORDER.filter(func(k: String) -> bool: return k in Styles.learned).size()
	out.append(["mestre", "Aprender com o Mestre Genzo", "Lute com ele na arena, no alto da vila." if bouts == 0 else "Aprendido: %d de %d.  Respeito: %d." % [n, ORDER.size(), respect], "Novos golpes e moedas", n == ORDER.size()])
	out.append(["desafiante", "O desafio", "Um guerreiro espera no fim do cais, à direita da vila." if duel == 0 else "Vencido. Ele aceita revanche.", "Uma lâmina única" if duel == 0 else "Moedas", duel > 0])
	for who: String in Duels.ROSTER:
		var r: Dictionary = Duels.ROSTER[who]
		var kept := Duels.held_text(who)
		var n_won := Duels.won(who)
		out.append([who, "Duelo: " + r["name"], "Está com ele: %s. Vença para recuperar." % kept if kept != "" else (String(r["where"]) if n_won == 0 else "Vitórias: %d. Ele aceita revanche." % n_won),
			"A arma dele" if n_won == 0 else "Moedas", n_won > 0 and kept == ""])
	out.append(["pescador", "Peixe fresco", order_text(), "%d moedas" % order()["coins"], false])
	if hunt >= HUNTS.size():
		out.append(["guarda", "A estrada do vale", "A estrada está segura.", "", true])
	else:
		var h: Dictionary = HUNTS[hunt]
		out.append(["guarda", "A estrada do vale", ("Pronto. Volte ao guarda para receber." if hunt_done() else "Bandidos vencidos: %d de %d." % [kills, h["band"].size()]) if hunting else "O guarda do portão precisa de ajuda.", prize(), false])
	out.append(Tourney.note())
	return out
