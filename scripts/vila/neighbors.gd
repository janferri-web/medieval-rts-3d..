class_name Neighbors
extends RefCounted
## A gente de Rocca Bellavalle: quem e cada um, a que horas vai aonde e quem o
## samurai ja ajudou. O que se FAZ em cada lugar esta no lugar (TownPlaces), nao
## na pessoa: para mudar uma rotina basta trocar [hora, lugar].

## look = figura da plateia do torneio; home = casa fechada (indice em Abrigo.HOUSES);
## day = rotina; size = altura; about = o que conta de si; night = o que diz tarde;
## want = o favor: o que falta, de onde sai (Purse.fish / Purse.goods / moedas).
const FOLK := {
	"tome": {"name": "Tomé", "job": "pescador", "look": "pescador", "home": 10,
		"day": [[5.5, "cais_pesca"], [10.5, "fregues"], [12.0, "taverna"], [13.5, "cais_pesca"], [18.0, "taverna"], [20.5, "casa"]],
		"about": "Pesco daqui da beira desde menino. O rio dá, o rio tira, e eu espero.",
		"night": "Peixe também dorme, sabia? Eu devia fazer o mesmo.",
		"want": {"bag": "fish", "id": "carpa", "n": 1, "say": "Hoje não mordeu nada. Uma carpa salvava o meu almoço.", "thanks": "Essa é das boas! Fico te devendo uma, forasteiro."}},
	"beatriz": {"name": "Beatriz", "job": "comerciante", "look": "mercadora", "home": 8,
		"day": [[7.0, "banca"], [12.5, "prosa"], [13.5, "banca"], [18.0, "fonte"], [19.5, "casa"]],
		"about": "Compro na serra, vendo no cais. O segredo é sorrir antes de dizer o preço.",
		"night": "A banca fechou, mas as contas não me deixam dormir.",
		"want": {"bag": "goods", "id": "pele_lebre", "n": 1, "say": "Uma pele de lebre macia e eu termino um par de luvas encomendado.", "thanks": "Macia como eu queria. Vou lembrar do seu rosto."}},
	"duarte": {"name": "Duarte", "job": "cavaleiro por gosto", "look": "guarda", "home": 5, "horse": true,
		"day": [[6.5, "estabulo"], [7.5, "passeio_mata"], [8.6, "passeio_cais"], [9.7, "passeio_mata"], [10.8, "estabulo"], [12.0, "taverna"], [14.5, "estabulo"], [15.3, "passeio_cais"], [16.2, "passeio_mata"], [17.2, "estabulo"], [18.3, "prosa"], [20.0, "casa"]],
		"about": "Tem gente que reza, tem gente que bebe. Eu monto e deixo o vento falar.",
		"night": "Já escovei o cavalo. Agora só falta eu.",
		"want": {"bag": "goods", "id": "ferradura", "n": 1, "say": "Perdi uma ferradura por essas ruas. Se achar alguma, eu agradeço.", "thanks": "Serve direitinho! O cavalo também agradece."}},
	"simao": {"name": "Simão", "job": "caçador", "look": "carregador", "home": 6, "bow": true,
		"day": [[5.0, "mata_caca"], [11.0, "fregues"], [12.0, "taverna"], [14.0, "mata_caca"], [18.0, "fonte"], [19.8, "casa"]],
		"about": "Na mata, do outro lado da ponte, quem faz barulho volta de mãos vazias.",
		"night": "Os lobos andam cantando perto. Durmo com o arco na cabeceira.",
		"want": {"bag": "goods", "id": "pena", "n": 2, "say": "Preciso de duas penas de perdiz para terminar umas flechas.", "thanks": "Penas firmes. Essas flechas vão voar reto."}},
	"ines": {"name": "Inês", "job": "filha da Joana", "look": "menina", "home": 32, "size": 0.8,
		"day": [[8.0, "brincar"], [12.0, "casa"], [13.5, "brincar"], [17.0, "fonte"], [18.5, "casa"]],
		"about": "Eu corro mais rápido que todo mundo da rua. Menos o cachorro do moleiro.",
		"night": "Não conta para a minha mãe que eu estou acordada.",
		"want": {"bag": "goods", "id": "dente_lobo", "n": 1, "say": "Você já viu um lobo? Se eu tivesse um dente de lobo, ninguém mais me pegava no pega-pega.", "thanks": "UAU! É de verdade! Agora eu sou a mais corajosa da vila."}},
	"joana": {"name": "Joana", "job": "lavradora", "look": "camponesa", "home": 32,
		"day": [[6.0, "horta"], [11.0, "poco"], [12.0, "casa"], [13.5, "horta"], [16.5, "varal"], [18.0, "casa"]],
		"about": "Terra boa, essa daqui. Só não dá para tirar os olhos da Inês.",
		"night": "Shh. A menina acabou de dormir.",
		"want": {"bag": "goods", "id": "carne_pequena", "n": 1, "say": "Um pedaço de carne para a sopa e a semana melhora lá em casa.", "thanks": "A Inês vai comer dois pratos. Deus lhe pague."}},
	"aldo": {"name": "Aldo", "job": "moleiro", "look": "moleiro", "home": 11,
		"day": [[6.0, "moinho"], [12.0, "banco"], [13.0, "moinho"], [17.5, "taverna"], [21.0, "casa"]],
		"about": "A roda gira, a farinha cai, e eu espirro. É isso há vinte anos.",
		"night": "Escuta... até a roda do moinho parece cansada.",
		"want": {"bag": "coins", "id": "", "n": 10, "say": "A correia da mó arrebentou. Faltam dez moedas para uma nova.", "thanks": "Com isso a mó volta a girar. O pão de amanhã é por sua causa."}},
	"catarina": {"name": "Catarina", "job": "cesteira", "look": "artesa", "home": 9,
		"day": [[7.5, "cestos"], [12.0, "prosa"], [13.5, "cestos"], [17.0, "varal"], [18.5, "casa"]],
		"about": "Cada cesto tem um nó que é só meu. Procure embaixo, você vai achar.",
		"night": "Meus dedos ainda trançam, mesmo parados.",
		"want": {"bag": "goods", "id": "couro_corco", "n": 1, "say": "Couro de corço dá uma alça que não arrebenta. Anda em falta.", "thanks": "Couro fino e forte. O próximo cesto leva um nó com o seu nome."}},
	"berto": {"name": "Berto", "job": "taverneiro", "look": "taverneiro", "home": 2,
		"day": [[9.0, "taverna_porta"], [15.0, "fregues"], [16.0, "taverna_porta"], [23.0, "casa"]],
		"about": "Aqui se ouve de tudo. Eu só repito metade, e mudo os nomes.",
		"night": "Última rodada! ...É o que eu digo toda noite.",
		"want": {"bag": "goods", "id": "carne_caca", "n": 1, "say": "Pediram assado de caça e a despensa está vazia. Me arranja uma peça?", "thanks": "Olha essa peça! Hoje a taverna vai cheirar bem."}},
	"anselmo": {"name": "Frei Anselmo", "job": "monge", "look": "monge", "home": 15,
		"day": [[5.5, "oratorio"], [9.0, "adro"], [12.0, "fonte"], [14.0, "cemiterio"], [16.5, "oratorio"], [19.0, "casa"]],
		"about": "Subo e desço essa escadaria todo dia. É a minha penitência e o meu remédio.",
		"night": "A noite é boa para rezar. E para ouvir passos.",
		"want": {"bag": "coins", "id": "", "n": 5, "say": "Faltam velas no oratório. Cinco moedas acendem uma semana inteira.", "thanks": "Uma das velas vai arder por você."}},
	"olivia": {"name": "Dona Olívia", "job": "viúva", "look": "viuva", "home": 19,
		"day": [[8.0, "cemiterio"], [11.0, "banco"], [13.0, "casa"], [15.0, "banco"], [18.0, "casa"]],
		"about": "Levo flores para o meu marido e as notícias da vila também. Ele sempre foi curioso.",
		"night": "Na minha idade, o sono visita pouco.",
		"want": {"bag": "fish", "id": "ayu", "n": 1, "say": "Meu marido trazia ayu do rio aos domingos. Faz tempo que não sinto o cheiro.", "thanks": "Igualzinho aos dele. Obrigada, meu bem."}},
	"gaspar": {"name": "Gaspar", "job": "lenhador", "look": "ferreiro", "home": 13,
		"day": [[6.5, "lenha"], [11.8, "taverna"], [13.0, "lenha"], [17.0, "prosa"], [18.5, "taverna"], [21.5, "casa"]],
		"about": "Racho lenha para metade da vila. A outra metade passa frio e reclama.",
		"night": "Amanhã tem mais lenha. Sempre tem mais lenha.",
		"want": {"bag": "goods", "id": "machado", "n": 1, "say": "Meu machado está no fim. Até um lascado serve, que eu mesmo afio.", "thanks": "Lascado, mas de freixo bom. Vai longe comigo."}},
}

## Figurantes: gente sem nome, com a mesma vida simples. [figura, casa, rotina, cor do pano]
const EXTRAS := [
	["carregador", 21, "carga", Vector3(0.66, 0.51, 0.38)], ["pescador", 21, "carga", Vector3(0.48, 0.63, 0.44)],
	["guarda", 1, "guarda_a", Vector3.ZERO], ["guarda", 1, "guarda_b", Vector3(0.66, 0.73, 0.91)],
	["camponesa", 14, "compras", Vector3(0.80, 0.46, 0.39)], ["mercadora", 23, "compras", Vector3(0.49, 0.77, 0.64)],
	["artesa", 16, "casa_e_poco", Vector3(0.54, 0.63, 0.88)], ["camponesa", 25, "casa_e_poco", Vector3(0.61, 0.52, 0.77)],
	["menina", 8, "crianca", Vector3(0.84, 0.59, 0.31)], ["viuva", 28, "velho", Vector3(0.89, 0.64, 0.58)],
	["moleiro", 18, "oficio", Vector3(0.64, 0.57, 0.39)], ["ferreiro", 0, "oficio", Vector3(0.58, 0.74, 0.83)],
	["taverneiro", 30, "boemio", Vector3(0.43, 0.55, 0.43)], ["carregador", 27, "boemio", Vector3(0.49, 0.49, 0.67)],
]
const DAYS := {
	"carga": [[6.5, "armazem"], [7.3, "navio"], [8.1, "armazem"], [8.9, "navio"], [9.7, "armazem"], [10.5, "navio"], [12.0, "taverna"], [13.5, "armazem"], [14.3, "navio"], [15.1, "armazem"], [15.9, "navio"], [17.0, "prosa"], [19.5, "casa"]],
	"guarda_a": [[6.0, "casa"], [14.0, "portao"], [19.5, "ronda_poente"], [20.7, "ronda_praca"], [21.8, "ronda_cais"], [23.0, "ronda_poente"], [24.2, "ronda_praca"], [25.4, "ronda_cais"], [26.6, "ronda_poente"], [27.8, "ronda_praca"], [29.0, "ronda_cais"]],
	"guarda_b": [[5.8, "portao"], [13.0, "taverna"], [14.5, "casa"], [19.8, "ronda_nascente"], [21.2, "ronda_abadia"], [22.6, "ronda_nascente"], [24.0, "ronda_abadia"], [25.4, "ronda_nascente"], [26.8, "ronda_abadia"], [28.2, "ronda_nascente"]],
	"compras": [[8.0, "fregues"], [10.0, "prosa"], [11.5, "casa"], [14.0, "fonte"], [15.5, "fregues"], [17.0, "banco"], [18.5, "casa"]],
	"casa_e_poco": [[7.0, "poco"], [8.0, "varal"], [10.5, "fregues"], [12.0, "casa"], [14.5, "varal"], [16.0, "prosa"], [18.0, "casa"]],
	"crianca": [[8.3, "brincar"], [12.0, "casa"], [13.8, "brincar"], [17.5, "casa"]],
	"velho": [[8.5, "banco"], [11.8, "casa"], [14.5, "banco"], [16.5, "oratorio"], [18.0, "casa"]],
	"oficio": [[6.8, "estaleiro"], [12.0, "taverna"], [13.2, "estaleiro"], [17.5, "banco"], [19.0, "casa"]],
	"boemio": [[10.0, "banco"], [12.0, "taverna"], [14.0, "prosa"], [16.0, "taverna"], [22.5, "casa"]],
}

static var known := {}  # quem ele ja ajudou


static func reset() -> void:
	known = {}


static func pack() -> Array:
	return known.keys()


static func unpack(list: Array) -> void:
	reset()
	for id: Variant in list:
		if id is String and FOLK.has(id):
			known[id] = true


## Quem cumprimenta: quem ele ajudou e, depois que ele defendeu a vila, todos.
static func friend(id: String) -> bool:
	return known.has(id) or Story.defended()


static func _bag(w: Dictionary) -> Dictionary:
	return Purse.fish if w["bag"] == "fish" else Purse.goods


static func can_help(id: String) -> bool:
	var w: Dictionary = FOLK[id]["want"]
	return not known.has(id) and (Purse.coins >= int(w["n"]) if w["bag"] == "coins" else int(_bag(w).get(w["id"], 0)) >= int(w["n"]))


## "1 Carpa (você tem 0)"
static func want_text(id: String) -> String:
	var w: Dictionary = FOLK[id]["want"]
	if w["bag"] == "coins":
		return "%d moedas (você tem %d)" % [w["n"], Purse.coins]
	var name_: String = FishSchool.SPECIES[w["id"]]["name"] if w["bag"] == "fish" else Goods.ITEMS[w["id"]].get("many", Goods.ITEMS[w["id"]]["name"]) if w["n"] > 1 else Goods.ITEMS[w["id"]]["name"]
	return "%d %s (você tem %d)" % [w["n"], name_, int(_bag(w).get(w["id"], 0))]


static func help(id: String) -> bool:
	if not can_help(id):
		return false
	var w: Dictionary = FOLK[id]["want"]
	if w["bag"] == "coins":
		Purse.coins -= int(w["n"])
	else:
		Purse.sell(_bag(w), w["id"], int(w["n"]), 0)
	known[id] = true
	return true
