class_name Neighbors
extends RefCounted
## A gente de Rocca Bellavalle: quem e cada um, a que horas vai aonde e quem o
## samurai ja ajudou. O que se FAZ em cada lugar esta no lugar (TownPlaces), nao
## na pessoa: para mudar uma rotina basta trocar [hora, lugar].

## look = figura da plateia do torneio; home = casa fechada (indice em Abrigo.HOUSES);
## day = rotina; size = altura; about = o que conta de si; night = o que diz tarde;
## hat = chapeu; cart = anda com o carrinho; dye = cor da roupa;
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
	"simao": {"name": "Simão", "job": "caçador", "look": "carregador", "home": 6, "bow": true, "hat": "feltro",
		"day": [[5.0, "mata_caca"], [11.0, "fregues"], [12.0, "taverna"], [14.0, "mata_caca"], [18.0, "fonte"], [19.8, "casa"]],
		"about": "Na mata, do outro lado da ponte, quem faz barulho volta de mãos vazias.",
		"night": "Os lobos andam cantando perto. Durmo com o arco na cabeceira.",
		"want": {"bag": "goods", "id": "pena", "n": 2, "say": "Preciso de duas penas de perdiz para terminar umas flechas.", "thanks": "Penas firmes. Essas flechas vão voar reto."}},
	"ines": {"name": "Inês", "job": "filha da Joana", "look": "menina", "home": 32, "size": 0.8,
		"day": [[8.0, "brincar"], [10.0, "ouvir"], [12.0, "casa"], [13.5, "brincar"], [15.0, "espada"], [17.0, "fonte"], [18.5, "casa"]],
		"about": "Eu corro mais rápido que todo mundo da rua. Menos o cachorro do moleiro.",
		"night": "Não conta para a minha mãe que eu estou acordada.",
		"want": {"bag": "goods", "id": "dente_lobo", "n": 1, "say": "Você já viu um lobo? Se eu tivesse um dente de lobo, ninguém mais me pegava no pega-pega.", "thanks": "UAU! É de verdade! Agora eu sou a mais corajosa da vila."}},
	"joana": {"name": "Joana", "job": "lavradora", "look": "camponesa", "home": 32, "hat": "palha",
		"day": [[6.0, "horta"], [9.0, "rega"], [11.0, "poco"], [12.0, "casa"], [13.5, "horta"], [16.5, "varal"], [18.0, "casa"]],
		"about": "Terra boa, essa daqui. Só não dá para tirar os olhos da Inês.",
		"night": "Shh. A menina acabou de dormir.",
		"want": {"bag": "goods", "id": "carne_pequena", "n": 1, "say": "Um pedaço de carne para a sopa e a semana melhora lá em casa.", "thanks": "A Inês vai comer dois pratos. Deus lhe pague."}},
	"aldo": {"name": "Aldo", "job": "moleiro", "look": "moleiro", "home": 11,
		"day": [[6.0, "moinho"], [12.0, "banco"], [13.0, "moinho"], [17.5, "taverna"], [21.0, "casa"]],
		"about": "A roda gira, a farinha cai, e eu espirro. É isso há vinte anos.",
		"night": "Escuta... até a roda do moinho parece cansada.",
		"want": {"bag": "coins", "id": "", "n": 10, "say": "A correia da mó arrebentou. Faltam dez moedas para uma nova.", "thanks": "Com isso a mó volta a girar. O pão de amanhã é por sua causa."}},
	"catarina": {"name": "Catarina", "job": "cesteira", "look": "artesa", "home": 9,
		"day": [[7.5, "cestos"], [12.0, "prosa"], [13.5, "cestos"], [17.0, "varal"], [18.5, "danca"], [21.0, "casa"]],
		"about": "Cada cesto tem um nó que é só meu. Procure embaixo, você vai achar.",
		"night": "Meus dedos ainda trançam, mesmo parados.",
		"want": {"bag": "goods", "id": "couro_corco", "n": 1, "say": "Couro de corço dá uma alça que não arrebenta. Anda em falta.", "thanks": "Couro fino e forte. O próximo cesto leva um nó com o seu nome."}},
	"berto": {"name": "Berto", "job": "taverneiro", "look": "taverneiro", "home": 2,
		"day": [[8.0, "varrer"], [9.5, "taverna_porta"], [15.0, "fregues"], [16.0, "taverna_porta"], [23.0, "casa"]],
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
	"lucio": {"name": "Lúcio", "job": "músico", "look": "carregador", "home": 33, "hat": "feltro", "dye": Vector3(0.68, 0.4, 0.34),
		"day": [[9.0, "musica_praca"], [12.0, "taverna"], [13.5, "banco"], [15.0, "musica_praca"], [17.8, "musica_cais"], [22.3, "casa"]],
		"about": "Toco na praça de dia e na taverna à noite. As moedas mudam, a música não.",
		"night": "Mais uma e eu guardo o alaúde. Ou mais duas.",
		"want": {"bag": "coins", "id": "", "n": 8, "say": "Arrebentei uma corda ontem. Oito moedas compram tripa boa.", "thanks": "Escuta como ficou afinado! A próxima é para você."}},
	"marta": {"name": "Marta", "job": "padeira", "look": "artesa", "home": 14, "dye": Vector3(0.95, 0.85, 0.65),
		"day": [[5.5, "varrer"], [6.5, "padaria"], [12.5, "banco"], [13.5, "padaria"], [17.0, "poco"], [18.0, "casa"]],
		"about": "Acordo antes do galo. Pão quente não espera ninguém.",
		"night": "A massa de amanhã já está descansando. Eu ainda não.",
		"want": {"bag": "goods", "id": "carne_pequena", "n": 2, "say": "Prometi empadas para hoje e fiquei sem recheio. Duas carnes pequenas resolvem.", "thanks": "Vai sair a melhor fornada do mês. Passe aqui sentindo o cheiro."}},
	"elias": {"name": "Elias", "job": "carpinteiro naval", "look": "ferreiro", "home": 0, "dye": Vector3(0.75, 0.6, 0.35),
		"day": [[6.8, "estaleiro"], [12.0, "taverna"], [13.2, "estaleiro"], [17.5, "taverna"], [20.5, "casa"]],
		"about": "Barco bom geme quando nasce. Se ficar quieto, desconfie.",
		"night": "Sonho com pregos. Toda noite, pregos.",
		"want": {"bag": "goods", "id": "couro_javali", "n": 1, "say": "Couro de javali veda uma junta como nada neste mundo. Sabe onde arranjo?", "thanks": "Agora sim! Este casco não bebe uma gota."}},
	"rui": {"name": "Rui", "job": "vendedor ambulante", "look": "pescador", "home": 31, "hat": "palha", "cart": true, "dye": Vector3(0.6, 0.45, 0.25),
		"day": [[7.5, "ambulante_nascente"], [10.0, "ambulante_ponte"], [12.5, "ambulante_poente"], [15.0, "ambulante_ponte"], [17.0, "ambulante_nascente"], [19.0, "casa"]],
		"about": "Maçã, repolho, abóbora! Se está no carrinho, está fresco. Se não está, vendi.",
		"night": "O carrinho dorme antes de mim. Sujeito de sorte.",
		"want": {"bag": "goods", "id": "ferradura", "n": 1, "say": "Uma ferradura pregada no carrinho traz freguês. Achou alguma por aí?", "thanks": "Já sinto a sorte rodando! Obrigado, amigo."}},
	"teresa": {"name": "Teresa", "job": "florista", "look": "mercadora", "home": 16, "hat": "palha", "dye": Vector3(0.6, 0.75, 0.45),
		"day": [[7.0, "flores"], [11.0, "prosa"], [12.0, "casa"], [14.0, "flores"], [17.0, "rega"], [18.4, "danca"], [20.5, "casa"]],
		"about": "As floreiras da fonte são minhas. Não no papel, mas são.",
		"night": "Flor também fecha à noite. Só eu que não aprendo.",
		"want": {"bag": "goods", "id": "pena", "n": 1, "say": "Com uma pena de perdiz eu espalho o pólen sem machucar a flor. Você teria uma?", "thanks": "Tão leve! Volte na primavera para ver o resultado."}},
	"nuno": {"name": "Nuno", "job": "aprendiz de guarda", "look": "guarda", "home": 1, "dye": Vector3(0.65, 0.5, 0.35),
		"day": [[7.0, "treino"], [11.5, "taverna"], [13.0, "treino"], [16.0, "portao"], [18.0, "prosa"], [20.0, "casa"]],
		"about": "Cem golpes de manhã, cem à tarde. O boneco ainda está ganhando.",
		"night": "Um dia a lanterna da ronda vai ser minha.",
		"want": {"bag": "goods", "id": "espada_soldado", "n": 1, "say": "Treino com um pau de vassoura. Uma espada de soldado já faria de mim outro homem.", "thanks": "Aço de verdade! Prometo não cortar o próprio pé."}},
	"bartolomeu": {"name": "Bartolomeu", "job": "contador de histórias", "look": "monge", "home": 23, "hat": "feltro",
		"day": [[8.5, "banco"], [9.8, "historia"], [12.2, "taverna"], [14.2, "historia"], [17.2, "banco"], [18.6, "taverna"], [21.8, "casa"]],
		"about": "Já contei a do dragão mil vezes. Ele fica maior a cada verão.",
		"night": "As melhores histórias só saem no escuro. Pena que o povo dorme.",
		"want": {"bag": "goods", "id": "presa_javali", "n": 1, "say": "Uma presa de javali na mão e o povo jura que é de dragão. Me ajuda nessa mentira?", "thanks": "Perfeita! Hoje o dragão perde um dente e eu ganho a praça."}},
	"rosa": {"name": "Rosa", "job": "lavadeira", "look": "camponesa", "home": 25, "dye": Vector3(0.5, 0.65, 0.8),
		"day": [[6.8, "lavar"], [10.0, "varal"], [12.0, "casa"], [13.5, "lavar"], [16.0, "varal"], [17.5, "prosa"], [18.6, "casa"]],
		"about": "Pela roupa eu sei de tudo: quem brigou, quem viajou e quem mentiu.",
		"night": "Se chover no varal de noite, eu choro.",
		"want": {"bag": "coins", "id": "", "n": 6, "say": "O sabão subiu de novo. Seis moedas e eu passo a semana.", "thanks": "Que alívio. Quando quiser, eu tiro o sangue desse seu manto."}},
}

## Figurantes: gente sem nome, com a mesma vida simples. [figura, casa, rotina, cor do pano, chapeu]
const EXTRAS := [
	["carregador", 21, "carga", Vector3(0.66, 0.51, 0.38)], ["pescador", 21, "carga", Vector3(0.48, 0.63, 0.44)],
	["guarda", 1, "guarda_a", Vector3.ZERO], ["guarda", 1, "guarda_b", Vector3(0.66, 0.73, 0.91)],
	["camponesa", 14, "compras", Vector3(0.80, 0.46, 0.39)], ["mercadora", 23, "compras", Vector3(0.49, 0.77, 0.64)],
	["artesa", 16, "casa_e_poco", Vector3(0.54, 0.63, 0.88)], ["camponesa", 25, "casa_e_poco", Vector3(0.61, 0.52, 0.77)],
	["menina", 8, "crianca", Vector3(0.84, 0.59, 0.31)], ["viuva", 28, "velho", Vector3(0.89, 0.64, 0.58)],
	["camponesa", 28, "lavoura", Vector3(0.7, 0.55, 0.35), "palha"], ["carregador", 32, "lavoura", Vector3(0.6, 0.62, 0.4), "palha"],
	["artesa", 30, "lavadeira", Vector3(0.62, 0.5, 0.58)], ["menina", 14, "crianca_b", Vector3(0.5, 0.58, 0.4)],
	["menina", 25, "crianca_b", Vector3(0.68, 0.5, 0.48)], ["guarda", 13, "recruta", Vector3(0.7, 0.6, 0.4)],
	["mercadora", 33, "feirante", Vector3(0.5, 0.55, 0.8), "palha"], ["pescador", 27, "pesca", Vector3(0.7, 0.55, 0.4), "palha"],
	["taverneiro", 11, "tratador", Vector3(0.6, 0.55, 0.4), "feltro"], ["camponesa", 2, "festa", Vector3(0.72, 0.42, 0.4)],
	["moleiro", 18, "oficio", Vector3(0.64, 0.57, 0.39)], ["ferreiro", 0, "oficio", Vector3(0.58, 0.74, 0.83)],
	["taverneiro", 30, "boemio", Vector3(0.43, 0.55, 0.43)], ["carregador", 27, "boemio", Vector3(0.49, 0.49, 0.67)],
]
const DAYS := {
	"carga": [[6.5, "armazem"], [7.3, "navio"], [8.1, "armazem"], [8.9, "navio"], [9.7, "armazem"], [10.5, "navio"], [12.0, "taverna"], [13.5, "armazem"], [14.3, "navio"], [15.1, "armazem"], [15.9, "navio"], [17.0, "prosa"], [19.5, "casa"]],
	"guarda_a": [[6.0, "casa"], [14.0, "portao"], [19.5, "ronda_poente"], [20.7, "ronda_praca"], [21.8, "ronda_cais"], [23.0, "ronda_poente"], [24.2, "ronda_praca"], [25.4, "ronda_cais"], [26.6, "ronda_poente"], [27.8, "ronda_praca"], [29.0, "ronda_cais"]],
	"guarda_b": [[5.8, "portao"], [13.0, "taverna"], [14.5, "casa"], [19.8, "ronda_nascente"], [21.2, "ronda_abadia"], [22.6, "ronda_nascente"], [24.0, "ronda_abadia"], [25.4, "ronda_nascente"], [26.8, "ronda_abadia"], [28.2, "ronda_nascente"]],
	"compras": [[8.0, "fregues"], [10.0, "prosa"], [11.5, "casa"], [14.0, "fonte"], [15.5, "fregues"], [17.0, "banco"], [18.5, "casa"]],
	"casa_e_poco": [[7.0, "poco"], [8.0, "varal"], [10.5, "fregues"], [12.0, "casa"], [14.5, "varal"], [16.0, "prosa"], [18.0, "casa"]],
	"lavoura": [[6.2, "horta"], [11.8, "banco"], [13.0, "horta"], [15.5, "rega"], [17.0, "banco"], [18.5, "casa"]],
	"lavadeira": [[7.2, "lavar"], [10.5, "varal"], [12.0, "casa"], [14.0, "lavar"], [16.5, "poco"], [17.5, "banco"], [18.8, "casa"]],
	"crianca_b": [[8.6, "espada"], [10.1, "ouvir"], [12.0, "casa"], [14.4, "ouvir"], [16.0, "brincar"], [17.8, "casa"]],
	"recruta": [[7.2, "treino"], [11.3, "banco"], [12.8, "treino"], [15.5, "taverna"], [17.5, "ronda_cais"], [19.4, "casa"]],
	"feirante": [[7.4, "feira"], [12.8, "taverna"], [14.0, "feira"], [17.8, "musica_ouve"], [20.0, "casa"]],
	"pesca": [[6.0, "cais_pesca"], [11.0, "fregues"], [12.5, "casa"], [14.5, "cais_pesca"], [17.6, "taverna"], [21.0, "casa"]],
	"tratador": [[6.5, "milho"], [9.0, "varrer"], [12.0, "taverna"], [13.8, "milho"], [16.5, "banco"], [18.0, "taverna"], [21.0, "casa"]],
	"festa": [[8.5, "varrer"], [10.0, "praca_ouve"], [12.0, "casa"], [15.2, "praca_ouve"], [18.0, "danca"], [22.0, "casa"]],
	"crianca": [[8.3, "brincar"], [12.0, "casa"], [13.8, "brincar"], [17.5, "casa"]],
	"velho": [[8.5, "banco"], [9.6, "praca_ouve"], [11.8, "casa"], [14.5, "banco"], [16.5, "oratorio"], [18.0, "casa"]],
	"oficio": [[6.8, "estaleiro"], [12.0, "taverna"], [13.2, "estaleiro"], [17.5, "banco"], [19.0, "casa"]],
	"boemio": [[10.0, "banco"], [12.0, "taverna"], [14.0, "prosa"], [16.0, "taverna"], [18.2, "musica_ouve"], [20.0, "taverna"], [22.5, "casa"]],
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
