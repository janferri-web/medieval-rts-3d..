class_name Wanted
extends RefCounted
## Livro dos Procurados: as seis ordens (CASES, que nunca mudam) e o que esta
## partida ja descobriu, prendeu e recebeu. Nada aqui mexe na cena.

const ORDER := ["LP01", "LP02", "LP03", "LP04", "LP05", "LP06"]
const ALIVE := 1.5  # entregue vivo: 150% do valor-base
const TITLE := "Olho de Bellavalle"
const LURE := 500  # escrito na folha falsa; nunca se paga
const RULE := "O selo da guarda deixa dois cortes no papel, um longo e um curto. A luz passa por eles. Se o papel estiver inteiro, a ordem é falsa."

## Horarios, em horas do relogio do jogo (o sol nasce as 6 e se poe as 18).
const WINDOWS := {
	"amanhecer": {"from": 5.0, "to": 8.4, "name": "Amanhecer", "say": "ao amanhecer"},
	"manha": {"from": 6.0, "to": 11.4, "name": "Manhã", "say": "de manhã"},
	"dia": {"from": 8.4, "to": 15.6, "name": "Dia pleno", "say": "com o sol alto"},
	"entardecer": {"from": 15.6, "to": 19.0, "name": "Entardecer", "say": "ao entardecer"},
	"noite": {"from": 19.0, "to": 5.0, "name": "Noite", "say": "à noite"},
}

## area = o que o cartaz diz; spot = o que as pistas refinam; at = centro da regiao
## (x, z); sign = o gesto que confirma; stats = forca, velocidade, tecnica, astucia.
const CASES := {
	"LP01": {"grade": "D", "pay": 20, "name": "Dário", "nick": "O Anzol", "body": "procurado_dario", "base": "torneio_nilo", "ink": Color(0.13, 0.2, 0.42),
		"kind": "Ladrão de redes", "crime": "Trabalhava no cais até vender a um pescador a mesma rede que tinha roubado dele. Agora carrega ordens de apreensão com o selo da guarda.",
		"look": "Lenço índigo, pequeno brinco de anzol e uma falha entre os dentes. Leva uma corda azul no ombro.",
		"area": "Cais", "spot": "No último cavalete de redes do cais, perto do estaleiro.", "window": "entardecer", "at": Vector2(-40.0, -6.5),
		"sign": "fecha o nó com três voltas para a esquerda", "stats": [2, 3, 2, 3], "weapon": "Faca de pesca", "arm": "faca_pesca",
		"moves": {"cortes": "Dois cortes curtos, um atrás do outro.", "fuga": "Olha para a saída antes de correr."},
		"tip": "Corte a curva pela pilha de velas e chegue antes dele à saída do estaleiro.",
		"talk": ["Nilo", "Tem muito lenço azul neste cais. Mas só um sujeito fecha a rede com três voltas para a esquerda."],
		"where": {"fala": "Ouvir Nilo no cais.", "alt": "Comparar o remendo no cavalete de redes do cais.", "prova": "Procurar uma rede sob o casco em reparo, no estaleiro."},
		"alt": "O remendo novo tem o mesmo nó da rede furtada: três voltas para a esquerda.",
		"proof": "Uma rede com o nó invertido. Preso ao chumbo, um recibo de apreensão. A tinta do selo manchou o fio.",
		"social": ["Mostrar o nó", "Você mostra a rede e o recibo. Dário olha para a saída, olha para você e solta a faca."],
		"prize": "no_cais", "next": "LP02", "confess": "Paguei à moça da trança por uma folha com o selo. Procure duas pontas de fita na escada do mercado.",
		"after": "O pescador voltou a estender a rede consertada no cavalete."},
	"LP02": {"grade": "C", "pay": 36, "name": "Lena", "nick": "Fita Rubra", "body": "procurado_lena", "base": "torneio_ina", "ink": Color(0.62, 0.1, 0.09),
		"kind": "Ladra de correspondência", "crime": "Já entregou cartas para a prefeitura. Depois que perdeu o trabalho, passou a roubar folhas em branco. Sempre devolve os envelopes com a dobra perfeita.",
		"look": "Trança ruiva, sardas e uma fita escarlate amarrada com dois nós. Corre com passos curtos.",
		"area": "Mercado", "spot": "Sob a marquise da viela, logo depois do canto leste do mercado.", "window": "manha", "at": Vector2(60.0, -28.0),
		"sign": "troca um tubo de mensagens sob a marquise", "stats": [2, 5, 3, 4], "weapon": "Bastão curto", "arm": "bastao_curto",
		"moves": {"giz": "Joga uma nuvem de pó de giz e salta para o telhado.", "giro": "Gira com o bastão. Depois precisa firmar o pé."},
		"tip": "Vá pela rua e chegue ao pátio antes dela. Depois do giro ela fica parada um instante.",
		"talk": ["Lia", "Os envelopes voltam fechados. O papel de dentro, não. Olhe a fita que ficou presa no toldo da escada."],
		"where": {"fala": "Conferir as entregas com Lia, no mercado.", "alt": "Comparar o lacre do envelope aberto com a fita presa no toldo do mercado.", "prova": "Procurar um tubo de mensagens no primeiro beiral baixo da viela."},
		"alt": "O fio que marcou o lacre é o mesmo da fita presa no toldo: escarlate, com dois nós.",
		"proof": "Um tubo de mensagens com a fita de dois nós. Dentro, a relação de folhas sem assinatura desviadas para o moinho.",
		"social": ["Mostrar o tubo", "Você ergue o tubo recuperado. Lena respira fundo e larga o bastão."],
		"prize": "fita_rubra", "next": "LP03", "confess": "O falso guarda anda com uma fivela partida. Procure os nomes que ele cobrou duas vezes junto ao portão.",
		"after": "A mensageira passou a entregar os tubos em mão."},
	"LP03": {"grade": "C", "pay": 36, "name": "Brás", "nick": "O Cobrador", "body": "procurado_bras", "base": "torneio_raul", "ink": Color(0.16, 0.27, 0.45),
		"kind": "Extorsão e falsa autoridade", "crime": "Veste uma capa da guarda para cobrar pela travessia da ponte. Quem mostra o recibo da manhã recebe uma segunda cobrança pela volta.",
		"look": "Rosto quadrado, bigode grisalho, manto azul e duas metades de uma fivela de bronze.",
		"area": "Portão de pedra", "spot": "Do lado de dentro do portão, junto a uma mesa de cobrança improvisada.", "window": "dia", "at": Vector2(7.0, -16.0),
		"sign": "cobra de um viajante com a fivela partida à mostra", "stats": [4, 2, 3, 2], "weapon": "Porrete e broquel", "arm": "porrete",
		"moves": {"broquel": "Segura quase tudo o que vem de frente.", "empurrao": "Bate duas vezes a borda no chão e empurra."},
		"tip": "Espere o segundo toque, dê um passo para o lado e acerte pelo flanco.",
		"talk": ["Rosa", "Não existe pedágio. Veja se os recibos da ida e da volta têm o mesmo número."],
		"where": {"fala": "Perguntar a Rosa pelo pedágio, junto ao portão.", "alt": "Ler o aviso de passagem livre na prefeitura e achar um recibo rasgado no começo da ponte.", "prova": "Olhar a mesa de cobrança perto do portão."},
		"alt": "O aviso diz: a passagem é livre. O recibo rasgado diz: pago. Um dos dois mente.",
		"proof": "Dois recibos diferentes com o mesmo número. Um deles traz um selo com dois riscos de tinta, sem corte nenhum.",
		"social": ["Apresentar os dois recibos", "O viajante lê os dois números em voz alta. Brás guarda o broquel, vermelho de raiva."],
		"prize": "capa_portao", "next": "LP04", "confess": "A arqueira não espera à beira da trilha. Quando você vê duas penas na cerca, ela já está na outra margem.",
		"after": "A mesa de cobrança sumiu. A travessia continua livre, como sempre foi."},
	"LP04": {"grade": "B", "pay": 64, "name": "Vera", "nick": "A Coruja", "body": "procurado_vera", "base": "torneio_lia", "ink": Color(0.27, 0.35, 0.16),
		"kind": "Arqueira de emboscada", "crime": "Escoltava viajantes pela mata. Hoje recebe por interceptar mensageiros. Abre os malotes, tira uma única carta e deixa o restante no lugar.",
		"look": "Capuz musgo, tranças com uma mecha clara e duas penas de coruja do mesmo lado. Sua aljava tem uma costura branca.",
		"area": "Mata da outra margem", "spot": "Numa trilha paralela ao rio, onde a mata clareia.", "window": "entardecer", "at": Vector2(77.0, 91.0),
		"sign": "recolhe o malote e tira uma única carta", "stats": [3, 3, 5, 4], "weapon": "Arco de madeira escura", "arm": "arco_coruja",
		"moves": {"flechas": "Duas flechas espaçadas. A pena clara aparece quando ela puxa a corda.", "recuo": "De perto, recua e apara com o arco."},
		"tip": "Use os dois troncos como abrigo e chegue pelo flanco, em passo leve.",
		"talk": ["Ina", "A pena que você viu na cerca foi cortada com lâmina. Procure o entalhe branco do outro lado da ponte."],
		"where": {"fala": "Ouvir Ina na borda do pasto.", "alt": "Comparar as flechas de treino, fora da arena, com a haste presa à cerca na chegada à mata.", "prova": "Seguir duas penas cortadas até uma raiz, na beira da mata."},
		"alt": "As penas foram aparadas do mesmo jeito: um corte reto, de lâmina. Nenhum bicho deixa isso.",
		"proof": "Um malote sob a raiz. Dentro há uma lista de nomes riscada; um deles não dá para ler.",
		"social": ["Exigir a rendição com a carta", "Você já está ao lado dela, com a carta na mão. Vera solta a corda devagar."],
		"prize": "arco_coruja", "next": "LP05", "confess": "Ren encosta a direita no cabo para enganar. Observe a esquerda quando ele ajeitar a bainha perto da arena.",
		"after": "A bolsa voltou ao mensageiro. As penas falsas sumiram da beira da mata."},
	"LP05": {"grade": "A", "pay": 100, "name": "Ren", "nick": "O Canhoto", "body": "procurado_ren", "base": "torneio_nilo", "ink": Color(0.42, 0.06, 0.1),
		"kind": "Espadachim renegado", "crime": "Aceitou uma ordem de captura sem conferir o selo. Quando a família do preso reclamou, Ren decidiu silenciar quem viu a entrega. Agora recebeu uma folha com o seu rosto.",
		"look": "Coque alto, cicatriz na sobrancelha, gola escura de forro vermelho. Carrega a bainha no quadril direito.",
		"area": "Alto da pastagem", "spot": "Num chão plano, na ponta mais distante do pasto alto.", "window": "amanhecer", "at": Vector2(58.0, -183.0),
		"sign": "ajeita com a esquerda a bainha do quadril direito", "stats": [4, 4, 5, 4], "weapon": "Katana de canhoto", "arm": "contratempo",
		"moves": {"finta": "A direita finge o saque. O corte vem da esquerda, depois que o ombro baixa.", "atraso": "Cansado, ele segura o corte por mais tempo.", "resposta": "Responde a quem ataca com pressa."},
		"tip": "Olhe os pés e a bainha, não a mão direita. Depois da sequência ele fica aberto.",
		"talk": ["Raul", "Todos olharam para a mão direita. A marca no boneco veio do lado oposto."],
		"where": {"fala": "Ouvir Raul, o veterano da arena.", "alt": "Examinar o boneco de treino do lado de fora da arena.", "prova": "Procurar uma tira vermelha na cerca, do lado de fora da arena."},
		"alt": "O corte entra pela esquerda. Uma tira de tecido vermelho ficou presa na madeira.",
		"proof": "Uma tira vermelha em volta de um desafio com o seu nome: “Devolva o livro antes do primeiro treino do dia. Alto da pastagem.”",
		"social": ["Mostrar a folha falsa", "Ren lê o verso liso. A mão dele para no meio do caminho."],
		"prize": "contratempo", "next": "LP06", "confess": "O Copista faz até a sombra parecer de verdade. Mas nunca consegui ouvir os passos das cópias. Compare as pegadas na farinha.",
		"after": "Raul mostra a finta a quem pede, sem começar outro duelo."},
	"LP06": {"grade": "S", "pay": 160, "name": "O Copista", "nick": "Rosto de papel", "body": "procurado_copista", "base": "torneio_raul", "ink": Color(0.55, 0.05, 0.05),
		"kind": "Falsificador e ilusionista", "crime": "Expulso de outra aldeia, aprendeu a transformar ordens falsas em perseguições reais. Marcou você para recuperar o livro que reúne os recibos e os depoimentos.",
		"look": "Máscara lisa cor de osso com um único risco vermelho vertical. Tiras de papel na gola preta e dedos manchados de tinta.",
		"area": "Moinho velho", "spot": "No pátio seco entre o moinho e o estaleiro, sobre a farinha derramada.", "window": "noite", "at": Vector2(-49.5, -8.5),
		"sign": "recolhe a matriz com a mão manchada de tinta", "stats": [3, 4, 5, 5], "weapon": "Duas lâminas curtas", "arm": "lamina_copista",
		"moves": {"cruzado": "Corte cruzado e um recuo.", "copias": "Faz duas imagens de tinta. Só o verdadeiro deixa pegadas na farinha.", "investida": "Ergue as lâminas antes de avançar. Depois fica aberto."},
		"tip": "Olhe o chão: a cópia não marca a farinha. Um golpe desmancha cada imagem.",
		"talk": ["Oficial", "O armazém recebeu seis fardos. O moinho acusou sete. Quem assinou pelo último já tinha abandonado o turno."],
		"where": {"fala": "Conferir o registro de papel com o oficial, na prefeitura.", "alt": "Comparar as marcas dos fardos, no armazém, com o recibo do moinho.", "prova": "Procurar sob o toldo do lado de fora do moinho."},
		"alt": "Seis fardos com a marca certa. O sétimo só existe no recibo do moinho.",
		"proof": "Uma matriz de madeira que repete o defeito do selo do seu cartaz. Uma prova manchada traz o enquadramento exato do seu retrato.",
		"social": [],
		"prize": "mascara_copista", "next": "", "confess": "Paguei pelo seu retrato. Queria que alguém me trouxesse o livro antes que você aprendesse a ler o verso.",
		"after": "O oficial prendeu a matriz na parede da prefeitura e arquivou a falsa ordem."},
}
## Pistas que valem a "alternativa" quando se tem as duas metades.
const HALVES := {"LP03": ["aviso", "recibo"], "LP04": ["feixe", "haste"], "LP06": ["fardos", "nota"]}
const STATS := ["Força", "Velocidade", "Técnica", "Astúcia"]
const PRIZES := {
	"no_cais": ["Nó do Cais", "Faixa índigo de cintura, trançada com um fio cor de cobre."],
	"fita_rubra": ["Fita Rubra", "Faixa curta escarlate, com duas pontas de comprimento diferente."],
	"capa_portao": ["Meia-capa do Portão", "Azul e curta. A guarda consertou o fecho de bronze."],
	"arco_coruja": ["Arco da Coruja", "Madeira escura e penas rajadas no punho. Firme na mira, mais lento de puxar."],
	"contratempo": ["Katana Contratempo", "Bainha carvão, fio vinho. Apare na hora certa e o primeiro contra-ataque sai mais forte."],
	"mascara_copista": ["Máscara do Copista", "Marfim fosco, um traço vermelho e laço preto."],
}

static var opened := false  # ja viu o quadro: tem a copia de bolso
static var told := false  # ouviu (ou pulou) a conversa dos dois cortes
static var tracked := ""
static var got := {}  # "LP01.fala" -> true
static var file := {}  # id -> {seen: [golpes], id: bool, end: ""|"vivo"|"morto", kneel: [x, y, z, rumo], paid: bool, gone: chave do horario perdido}
static var ledger := {}  # componentes ja entregues: "partida/LP01.moedas" -> true
static var held: Array[String] = []  # premios guardados na escrivaninha
static var sheet := ""  # folha avulsa: "", encontrada, verificada, arquivada
static var turned := false  # ja virou a folha
static var pointing := false  # a seta mostra a regiao do caso acompanhado
static var large := false  # letra maior no livro


static func reset() -> void:
	opened = false
	told = false
	tracked = ""
	got = {}
	file = {}
	ledger = {}
	held = []
	sheet = ""
	turned = false
	pointing = false
	large = false


static func pack() -> Dictionary:
	return {"opened": opened, "told": told, "tracked": tracked, "got": got.keys(), "file": file.duplicate(true), "ledger": ledger.keys(), "held": held.duplicate(), "sheet": sheet, "turned": turned, "pointing": pointing, "large": large}


## Jogo salvo antigo nao tem nada disto: fica tudo por descobrir.
static func unpack(d: Dictionary) -> void:
	reset()
	opened = bool(d.get("opened", false))
	told = bool(d.get("told", false))
	turned = bool(d.get("turned", false))
	pointing = bool(d.get("pointing", false))
	large = bool(d.get("large", false))
	for k: Variant in SaveGame._list(d, "got"):
		if CASES.has(str(k).get_slice(".", 0)):
			got[str(k)] = true
	for k: Variant in SaveGame._list(d, "ledger"):
		ledger[str(k)] = true
	for k: Variant in SaveGame._list(d, "held"):
		if PRIZES.has(k) and not str(k) in held:
			held.append(str(k))
	var f := SaveGame._table(d, "file")
	for id: String in ORDER:
		if not f.get(id) is Dictionary:
			continue
		var o: Dictionary = f[id]
		var end := str(o.get("end", ""))
		var r := of(id)
		r["id"] = bool(o.get("id", false))
		r["end"] = end if end in ["vivo", "morto"] else ""
		r["paid"] = bool(o.get("paid", false)) and r["end"] != ""
		r["gone"] = str(o.get("gone", ""))
		for m: Variant in SaveGame._list(o, "seen"):
			if CASES[id]["moves"].has(m) and not m in r["seen"]:
				r["seen"].append(str(m))
		var k := SaveGame._list(o, "kneel")
		if k.size() == 4 and r["end"] == "":
			r["kneel"] = k.map(func(v: Variant) -> float: return float(v))
	var s := str(d.get("sheet", ""))
	sheet = s if s in ["encontrada", "verificada", "arquivada"] else ""
	var t := str(d.get("tracked", ""))
	tracked = t if CASES.has(t) and open(t) else ""


static func of(id: String) -> Dictionary:
	if not file.has(id):
		file[id] = {"seen": [], "id": false, "end": "", "kneel": [], "paid": false, "gone": ""}
	return file[id]


# ------------------------------------------------------------------ ordens

static func registered(id: String) -> bool:
	return file.has(id) and bool(file[id]["paid"])


static func count() -> int:
	return ORDER.filter(registered).size()


static func fraud_known() -> bool:
	return sheet in ["verificada", "arquivada"]


## A guarda ja pregou esta ordem no quadro?
static func published(id: String) -> bool:
	if not opened:
		return false
	match id:
		"LP01":
			return true
		"LP02", "LP03":
			return registered("LP01")
		"LP04":
			return registered("LP02") or registered("LP03")
		"LP05":
			return registered("LP04") and fraud_known()
	return ORDER.slice(0, 5).all(registered) and fraud_known()


## O que uma ficha fechada diz: so o requisito, sem nomes.
static func barred(id: String) -> String:
	if published(id):
		return ""
	match id:
		"LP01":
			return "Veja o quadro da prefeitura."
		"LP02", "LP03":
			return "A guarda precisa registrar a primeira ordem."
		"LP04":
			return "A guarda precisa registrar uma das ordens de grau C."
		"LP05":
			return "Falta registrar a ordem de grau B e esclarecer um papel na mesa da guarda."
	return "Falta registrar as cinco ordens anteriores e esclarecer um papel na mesa da guarda."


static func ended(id: String) -> bool:
	return file.has(id) and file[id]["end"] != ""


## Ordem publicada e ainda sem desfecho.
static func open(id: String) -> bool:
	return published(id) and not ended(id)


## reservado, publicado, investigando, prova, identificado, rendido, custodia, morte, registrado
static func stage(id: String) -> String:
	if not published(id):
		return "reservado"
	if registered(id):
		return "registrado"
	if ended(id):
		return "custodia" if of(id)["end"] == "vivo" else "morte"
	if file.has(id) and not (file[id]["kneel"] as Array).is_empty():
		return "rendido"
	if file.has(id) and file[id]["id"]:
		return "identificado"
	if knows(id, "prova"):
		return "prova"
	return "investigando" if hinted(id) else "publicado"


static func track(id: String) -> void:
	tracked = id if id != "" and published(id) and not registered(id) else ""


## Primeira visita ao quadro: ganha a copia de bolso.
static func open_book() -> void:
	opened = true


# ------------------------------------------------------------------ pistas

static func knows(id: String, what: String) -> bool:
	if what == "alt" and HALVES.has(id):
		return HALVES[id].all(func(h: String) -> bool: return got.has(id + "." + h))
	return got.has(id + "." + what)


## Guarda uma pista pelo ID, mesmo antes da ordem. false = ja sabia, ou o caso acabou.
static func clue(id: String, what: String) -> bool:
	var key := id + "." + what
	if got.has(key) or ended(id):
		return false
	got[key] = true
	return true


## Ja ha por onde comecar?
static func hinted(id: String) -> bool:
	return knows(id, "fala") or knows(id, "alt") or knows(id, "confissao") or knows(id, "prova")


static func identify(id: String) -> bool:
	if not open(id) or not knows(id, "prova") or of(id)["id"]:
		return false
	of(id)["id"] = true
	return true


static func identified(id: String) -> bool:
	return file.has(id) and bool(file[id]["id"])


static func saw(id: String, move: String) -> void:
	if CASES[id]["moves"].has(move) and not move in of(id)["seen"]:
		of(id)["seen"].append(move)


## A linha curta do objetivo.
static func step(id: String) -> String:
	var c: Dictionary = CASES[id]
	match stage(id):
		"reservado":
			return barred(id)
		"publicado":
			return c["where"]["fala"]
		"investigando":
			return c["where"]["prova"]
		"prova":
			return "Observe quem %s. %s, %s." % [c["sign"], c["area"], WINDOWS[c["window"]]["say"]]
		"identificado":
			return "Aborde %s. %s, %s." % [c["name"], c["area"], WINDOWS[c["window"]]["say"]]
		"rendido":
			return "%s se rendeu. Volte e prenda." % c["name"]
		"custodia", "morte":
			return "Apresente o recibo à guarda, na prefeitura."
	return c["after"]


# ------------------------------------------------------------------ relogio

static func in_window(win: String, h: float) -> bool:
	var w: Dictionary = WINDOWS[win]
	return h >= w["from"] and h < w["to"] if w["from"] < w["to"] else h >= w["from"] or h < w["to"]


## Nome deste turno, para nao repetir quem escapou nele. A noite pertence ao dia em que comecou.
static func shift(win: String, day: int, h: float) -> String:
	return "%s%d" % [win, day - 1 if win == "noite" and h < WINDOWS[win]["to"] else day]


## O alvo pode estar no lugar agora?
static func present(id: String, day: int, h: float) -> bool:
	var win: String = CASES[id]["window"]
	return open(id) and in_window(win, h) and (not file.has(id) or file[id]["gone"] != shift(win, day, h))


## Perdeu o rastro: so volta no proximo turno. As provas ficam.
static func escaped(id: String, day: int, h: float) -> void:
	of(id)["gone"] = shift(CASES[id]["window"], day, h)


# ------------------------------------------------------------------ desfecho

static func pay(id: String, alive: bool) -> int:
	var base: int = CASES[id]["pay"]
	return roundi(base * ALIVE) if alive else base


static func kneel(id: String, at: Vector3, yaw: float) -> void:
	of(id)["kneel"] = [at.x, at.y, at.z, yaw]


## Custodia ou morte: vale uma vez, e so para quem foi identificado.
static func finish(id: String, alive: bool) -> bool:
	if not open(id) or not identified(id):
		return false
	of(id)["end"] = "vivo" if alive else "morto"
	of(id)["kneel"] = []
	return true


static func _key(id: String, part: String) -> String:
	return "%s/%s.%s" % [Game.party, id, part]


## Faz uma parte da entrega uma unica vez.
static func _once(id: String, part: String) -> bool:
	var k := _key(id, part)
	if ledger.has(k):
		return false
	ledger[k] = true
	return true


## A entrega inteira, numa conta so: cada parte tem a sua marca, entao repetir (dois
## toques, ou o jogo fechado no meio) nao paga nem premia de novo. Quem chama grava
## o arquivo logo depois. Devolve {} se nao havia o que entregar.
static func register(id: String) -> Dictionary:
	if not ended(id) or registered(id):
		return {}
	var alive: bool = of(id)["end"] == "vivo"
	var n := pay(id, alive)
	if _once(id, "moedas"):
		Purse.coins += n
	var prize: String = CASES[id]["prize"]
	if _once(id, "premio") and not owns(prize) and not prize in held:
		held.append(prize)  # primeiro fica reservado; sair da mesa com ele e outro passo
	var to: String = CASES[id]["next"]
	if alive and to != "" and _once(id, "pista"):
		got[to + ".confissao"] = true
	of(id)["paid"] = true
	if tracked == id:
		tracked = ""
	if count() == 3 and sheet == "":
		sheet = "encontrada"
	return {"id": id, "alive": alive, "coins": n, "prize": prize}


static func owns(prize: String) -> bool:
	return Wardrobe.has(prize) if Wardrobe.ITEMS.has(prize) else prize in Arms.owned


## Retira um premio reservado. Nunca sai um segundo.
static func take(prize: String) -> bool:
	if not prize in held:
		return false
	held.erase(prize)
	if owns(prize):
		return false
	if Wardrobe.ITEMS.has(prize):
		Wardrobe.gain(prize)
	else:
		Arms.owned.append(prize)
	return true


## Ordens a apresentar na mesa.
static func waiting() -> Array:
	return ORDER.filter(func(id: String) -> bool: return ended(id) and not registered(id))


static func all_done() -> bool:
	return count() == ORDER.size()


static func all_alive() -> bool:
	return all_done() and ORDER.all(func(id: String) -> bool: return file[id]["end"] == "vivo")


# ------------------------------------------------------------------ folha avulsa

static func verify() -> void:
	if sheet == "encontrada":
		turned = true
		sheet = "verificada"


static func archive() -> void:
	if sheet == "verificada":
		sheet = "arquivada"


## So o que o heroi ja sabe; nada se paga aqui.
static func reserved() -> Array:
	var out := []
	if Story.defended():
		out.append(["Seu irmão", "Foragido", "Matou quase todo o clã e sumiu. O capitão que atacou a praça recebia ordens dele. Um vigia espera notícias acima do pasto."])
	return out
