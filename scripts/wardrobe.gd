class_name Wardrobe
extends RefCounted
## Guarda-roupa do samurai: um traje no corpo e um acessorio em cada lugar.
## Cada peca tem peso e defesa; o peso decide a velocidade, a esquiva e o nado.
## Os corpos vestidos vem de tools/trajes/vestir.py; os acessorios, de Garments.

const DIR := "res://assets/characters/trajes/"
const START := "laca"  # a armadura com que ele nasce
const SLOTS := ["traje", "cabeca", "rosto", "costas", "amuleto"]
const EVEN := 12.0  # peso da armadura de laca: com ele tudo fica como sempre foi
const HEAVY := 24.0  # daqui para cima nao rola e nada mal
const SPEED := Vector2(0.75, 1.15)
const HARM := Vector2(0.4, 1.5)  # menor e maior parte do dano que chega
const FLINCH := 14.0  # com traje pesado, golpe mais fraco que isso nao interrompe o ataque

## armor: parte do dano que some (negativo = recebe mais). weight: peso.
## power: forca dos golpes de mao. stealth: de que distancia o inimigo percebe.
## swim: rapidez no nado. parry: segundos a mais para aparar. coins: moedas dos inimigos.
const ITEMS := {
	"viajante": {"slot": "traje", "name": "Quimono do viajante", "price": 120, "weight": 2.0, "armor": -0.35, "about": "Só pano entre você e a lâmina. Ninguém corre mais, e ninguém sangra mais."},
	"sombra": {"slot": "traje", "name": "Traje da sombra", "price": 320, "weight": 4.0, "armor": -0.2, "stealth": 0.6, "about": "Pano escuro que não faz barulho."},
	"cacador": {"slot": "traje", "name": "Gibão do caçador", "price": 260, "weight": 7.0, "armor": -0.08, "about": "Couro acolchoado das montanhas. Leve, quente e silencioso o bastante."},
	"laca": {"slot": "traje", "name": "Armadura de laca", "price": 0, "weight": 12.0, "armor": 0.0, "about": "A que veio com você de longe. Equilibrada em tudo."},
	"ronin": {"slot": "traje", "name": "Couro do ronin", "price": 380, "weight": 14.0, "armor": 0.13, "about": "Remendada por quem não tinha senhor, nem dinheiro, nem pressa de morrer."},
	"cavaleiro": {"slot": "traje", "name": "Placas do cavaleiro", "price": 900, "weight": 26.0, "armor": 0.4, "about": "Aço de Milão, do pescoço aos pés."},
	"general": {"slot": "traje", "name": "Armadura do general", "price": 1400, "weight": 30.0, "armor": 0.48, "about": "Ferro laqueado e ouro. Quem a veste não recua."},

	"chapeu_palha": {"slot": "cabeca", "name": "Chapéu de palha", "price": 60, "about": "Sombra no sol e abrigo na chuva."},
	"capuz": {"slot": "cabeca", "name": "Capuz de lã", "price": 140, "stealth": 0.85, "parry": -0.05, "about": "Esconde o rosto, mas tapa os ouvidos."},
	"barbuta": {"slot": "cabeca", "name": "Barbuta", "price": 280, "weight": 4.0, "armor": 0.08, "about": "Elmo italiano de uma peça só, com a fenda em T."},
	"kabuto": {"slot": "cabeca", "name": "Kabuto da lua", "price": 460, "weight": 6.0, "armor": 0.13, "about": "Elmo de lâminas de ferro, com a meia-lua dourada na testa."},

	"faixa": {"slot": "rosto", "name": "Faixa na testa", "price": 40, "about": "Um pano vermelho com um nó firme. Só pela promessa."},
	"mascara_veneza": {"slot": "rosto", "name": "Máscara de Veneza", "price": 90, "about": "Porcelana e ouro, de um carnaval que já acabou."},
	"mascara_oni": {"slot": "rosto", "name": "Máscara oni", "price": 350, "power": 1.2, "armor": -0.15, "about": "Quem a usa bate sem pensar em se defender."},

	"estandarte": {"slot": "costas", "name": "Estandarte", "price": 110, "about": "O seu sinal, alto, para todo o campo ver."},
	"capa": {"slot": "costas", "name": "Capa de viagem", "price": 160, "stealth": 0.8, "swim": 0.75, "about": "Lã grossa cor de musgo. Some na mata e pesa na água."},
	"manto_lobo": {"slot": "costas", "name": "Manto de lobo", "price": 300, "weight": 4.0, "armor": 0.08, "about": "Pele de inverno sobre os ombros. Amortece o golpe."},

	"pluma": {"slot": "amuleto", "name": "Pluma de corvo", "price": 220, "weight": -4.0, "armor": -0.07, "about": "Dizem que quem a leva pisa mais leve."},
	"dente": {"slot": "amuleto", "name": "Dente de lobo", "price": 260, "parry": 0.08, "power": 0.93, "about": "Paciência de caçador: espera o bote e responde."},
	"medalhao": {"slot": "amuleto", "name": "Medalhão do leão", "price": 340, "armor": 0.08, "coins": 0.75, "about": "Prata benzida. Guarda o corpo, não a bolsa."},
	"moeda": {"slot": "amuleto", "name": "Moeda da sorte", "price": 240, "coins": 1.3, "armor": -0.08, "about": "O dinheiro vem até você. As lâminas também."},
}

static var owned: Array[String] = [START]
static var worn := {"traje": START}


static func reset() -> void:
	owned = [START]
	worn = {"traje": START}


static func pack() -> Dictionary:
	return {"owned": owned, "worn": worn}


static func unpack(d: Dictionary) -> void:
	reset()
	if d.get("owned") is Array:
		for id: Variant in d["owned"]:
			if ITEMS.has(id) and not has(id) and ready(id):
				owned.append(String(id))
	if d.get("worn") is Dictionary:
		for s: Variant in d["worn"]:
			var id := String(d["worn"][s])
			if has(id) and ITEMS[id]["slot"] == s:
				worn[String(s)] = id


static func has(id: String) -> bool:
	return id in owned


static func on(id: String) -> bool:
	return worn.get(ITEMS[id]["slot"], "") == id


## O modelo ja chegou? (os trajes entram no jogo um a um)
static func ready(id: String) -> bool:
	return ITEMS[id]["slot"] != "traje" or id == START or ResourceLoader.exists(DIR + id + ".glb")


## Veste. Tocar de novo num acessorio tira; o traje so se troca por outro.
static func wear(id: String) -> void:
	var s: String = ITEMS[id]["slot"]
	if not has(id):
		return
	if not on(id):
		worn[s] = id
	elif s == "traje":
		worn[s] = START
	else:
		worn.erase(s)


## Como ele ficaria com esta peca no lugar da que usa.
static func with(id: String) -> Dictionary:
	var w := worn.duplicate()
	w[ITEMS[id]["slot"]] = id
	return w


static func _sum(k: String, w: Dictionary) -> float:
	var t := 0.0
	for s: String in w:
		t += float(ITEMS[w[s]].get(k, 0.0))
	return t


static func _times(k: String, w: Dictionary) -> float:
	var t := 1.0
	for s: String in w:
		t *= float(ITEMS[w[s]].get(k, 1.0))
	return t


static func weight(w := worn) -> float:
	return maxf(_sum("weight", w), 0.0)


static func heavy(w := worn) -> bool:
	return weight(w) >= HEAVY


## Corrida: 1 = a de sempre.
static func speed(w := worn) -> float:
	var over := weight(w) - EVEN
	return clampf(1.0 - over * (0.0125 if over > 0.0 else 0.015), SPEED.x, SPEED.y)


## Parte do dano que chega nele.
static func harm(w := worn) -> float:
	return clampf(1.0 - _sum("armor", w), HARM.x, HARM.y)


## Distancia da esquiva: leve rola longe, pesado da so um passo.
static func dodge(w := worn) -> float:
	if heavy(w):
		return 0.42
	return clampf(1.0 - (weight(w) - EVEN) * 0.02, 0.8, 1.2)


static func swim(w := worn) -> float:
	return _times("swim", w) * (0.55 if heavy(w) else clampf(speed(w), 0.9, 1.1))


static func power(w := worn) -> float:
	return _times("power", w)


static func stealth(w := worn) -> float:
	return _times("stealth", w)


static func parry(w := worn) -> float:
	return _sum("parry", w)


static func coins(w := worn) -> float:
	return _times("coins", w)


static func _pct(v: float) -> String:
	return "%d%%" % roundi(absf(v) * 100.0)


## O que a peca faz, em uma linha ("" = so visual).
static func effects(id: String) -> String:
	var d: Dictionary = ITEMS[id]
	var out: Array[String] = []
	var a: float = d.get("armor", 0.0)
	if d["slot"] != "traje":
		if a != 0.0:
			out.append(("Defesa +" if a > 0.0 else "Defesa −") + _pct(a))
		if d.has("weight"):
			out.append("Peso %s%d" % ["+" if d["weight"] > 0.0 else "−", absi(int(d["weight"]))])
	if d.has("power"):
		out.append(("Golpes +" if d["power"] > 1.0 else "Golpes −") + _pct(d["power"] - 1.0))
	if d.has("stealth"):
		out.append("Inimigos percebem %s mais perto" % _pct(1.0 - d["stealth"]))
	if d.has("parry"):
		out.append("Aparar mais fácil" if d["parry"] > 0.0 else "Aparar mais difícil")
	if d.has("swim"):
		out.append("Nado −" + _pct(1.0 - d["swim"]))
	if d.has("coins"):
		out.append(("Moedas +" if d["coins"] > 1.0 else "Moedas −") + _pct(d["coins"] - 1.0))
	if float(d.get("weight", 0.0)) >= HEAVY:
		out.append("Não rola e nada mal. Golpes fracos não param o seu ataque")
	return ". ".join(out) + ("." if out else "")


static func kind(id: String) -> String:
	var d: Dictionary = ITEMS[id]
	if d["slot"] == "traje":
		var w: float = d["weight"]
		return "Traje " + ("leve" if w < 10.0 else ("médio" if w < HEAVY else "pesado"))
	return {"cabeca": "Cabeça", "rosto": "Rosto", "costas": "Costas", "amuleto": "Amuleto"}[d["slot"]] + ("" if effects(id) != "" else " · só visual")


## Medidores do conjunto inteiro (corpo todo, com o que mais estiver vestido).
static func rows(w := worn) -> Array:
	var cut := 1.0 - harm(w)
	var quick := speed(w)
	var roll := dodge(w)
	return [["Defesa", (cut + 0.5) / 1.1, "%s%d%%" % ["+" if cut > 0.004 else ("−" if cut < -0.004 else ""), absi(roundi(cut * 100.0))]],
		["Corrida", (quick - 0.65) / 0.5, "%d%%" % roundi(quick * 100.0)],
		["Esquiva", (roll - 0.2) / 1.0, "Passo" if heavy(w) else ("Longa" if roll > 1.05 else ("Média" if roll > 0.93 else "Curta"))]]
