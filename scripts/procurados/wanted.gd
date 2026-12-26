class_name Wanted
extends RefCounted
## Livro dos Procurados: as seis ordens (CASES, que nunca mudam) e o que esta
## partida ja prendeu. Nada aqui mexe na cena. O livro nunca diz onde alguem esta:
## cada um aparece num lugar sorteado do mapa (WantedScene).

const ORDER := ["LP01", "LP02", "LP03", "LP04", "LP05", "LP06"]
const ALIVE := 1.5  # preso: 150% do valor-base
const TITLE := "Olho de Bellavalle"
const LURE := 500  # escrito na folha falsa; nunca se paga
const RULE := "O selo da guarda deixa dois cortes no papel, um longo e um curto. A luz passa por eles. Se o papel estiver inteiro, a ordem é falsa."

## stats = forca, velocidade, tecnica, astucia. danger = ataca primeiro e, se nao for
## vencido, passa a cacar o heroi.
const CASES := {
	"LP01": {"grade": "D", "pay": 20, "name": "Dário", "nick": "O Anzol", "body": "procurado_dario", "base": "torneio_nilo", "arm": "faca_pesca", "danger": false,
		"crimes": ["Roubo armado: assaltou barcos e levou tudo dos pescadores.", "Agressão: esfaqueou um homem que tentou recuperar a própria rede."],
		"stats": [2, 3, 2, 3], "prize": "no_cais"},
	"LP02": {"grade": "C", "pay": 36, "name": "Lena", "nick": "Fita Rubra", "body": "procurado_lena", "base": "torneio_ina", "arm": "bastao_curto", "danger": false,
		"crimes": ["Sequestro: prendeu um mercador por nove dias e cobrou resgate.", "Chantagem: roubou cartas e ameaçou famílias inteiras.", "Invasão: entrou em casas e feriu a bastão quem acordou."],
		"stats": [2, 5, 3, 4], "prize": "fita_rubra"},
	"LP03": {"grade": "C", "pay": 36, "name": "Brás", "nick": "O Cobrador", "body": "procurado_bras", "base": "torneio_raul", "arm": "porrete", "danger": false,
		"crimes": ["Extorsão: quebrou as mãos de quem não quis pagar.", "Homicídio: espancou um devedor até a morte.", "Incêndio: queimou a casa de quem o denunciou."],
		"stats": [4, 2, 3, 2], "prize": "capa_portao"},
	"LP04": {"grade": "B", "pay": 64, "name": "Vera", "nick": "A Coruja", "body": "procurado_vera", "base": "torneio_lia", "arm": "arco_coruja", "danger": true,
		"crimes": ["Assassinato: matou onze viajantes que pagaram por sua proteção.", "Emboscada: flechou mensageiros pelas costas.", "Traição: vendeu a rota de uma caravana. Ninguém voltou."],
		"stats": [3, 3, 5, 4], "prize": "arco_coruja"},
	"LP05": {"grade": "A", "pay": 100, "name": "Ren", "nick": "O Canhoto", "body": "procurado_ren", "base": "torneio_nilo", "arm": "contratempo", "danger": true,
		"crimes": ["Morte por encomenda: dezenove vítimas confirmadas.", "Assassinato de guardas: matou quatro durante uma fuga.", "Eliminação de testemunhas: matou quem o viu e quem o ajudou."],
		"stats": [4, 4, 5, 4], "prize": "contratempo"},
	"LP06": {"grade": "S", "pay": 160, "name": "O Copista", "nick": "Rosto de papel", "body": "procurado_copista", "base": "torneio_raul", "arm": "lamina_copista", "danger": true,
		"crimes": ["Mandante de assassinatos: trinta e duas mortes com ordens falsas.", "Envenenamento: matou o juiz que descobriu o selo falso.", "Tortura: arrancou confissões e levou inocentes à forca."],
		"stats": [4, 5, 5, 5], "prize": "mascara_copista"},
}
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
static var file := {}  # id -> {end: ""|"vivo"|"morto", hunt: bool}
static var hunt_in := 0.0  # s de jogo livre ate a proxima emboscada
static var sheet := ""  # folha avulsa: "", encontrada, verificada, arquivada
static var turned := false  # ja virou a folha
static var large := false  # letra maior no livro


static func reset() -> void:
	opened = false
	told = false
	file = {}
	hunt_in = 0.0
	sheet = ""
	turned = false
	large = false


static func pack() -> Dictionary:
	return {"opened": opened, "told": told, "file": file.duplicate(true), "hunt_in": hunt_in, "sheet": sheet, "turned": turned, "large": large}


## Jogo salvo antigo nao tem nada disto: comeca do zero.
static func unpack(d: Dictionary) -> void:
	reset()
	opened = bool(d.get("opened", false))
	told = bool(d.get("told", false))
	turned = bool(d.get("turned", false))
	large = bool(d.get("large", false))
	hunt_in = clampf(float(d.get("hunt_in", 0.0)), 0.0, 900.0)
	var f := SaveGame._table(d, "file")
	for id: String in ORDER:
		if not f.get(id) is Dictionary:
			continue
		var end := str(f[id].get("end", ""))
		of(id)["end"] = end if end in ["vivo", "morto"] else ""
		of(id)["hunt"] = bool(f[id].get("hunt", false)) and not ended(id) and CASES[id]["danger"]
	var s := str(d.get("sheet", ""))
	sheet = s if s in ["encontrada", "verificada", "arquivada"] else ""
	if sheet == "" and count() >= 3:
		sheet = "encontrada"


static func of(id: String) -> Dictionary:
	if not file.has(id):
		file[id] = {"end": "", "hunt": false}
	return file[id]


# ------------------------------------------------------------------ ordens

static func ended(id: String) -> bool:
	return file.has(id) and file[id]["end"] != ""


static func count() -> int:
	return ORDER.filter(ended).size()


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
			return ended("LP01")
		"LP04":
			return ended("LP02") or ended("LP03")
		"LP05":
			return ended("LP04") and fraud_known()
	return ORDER.slice(0, 5).all(ended) and fraud_known()


## O que uma ficha fechada diz: so o requisito, sem nomes.
static func barred(id: String) -> String:
	if published(id):
		return ""
	match id:
		"LP01":
			return "Veja o quadro da prefeitura."
		"LP02", "LP03":
			return "Vença primeiro a ordem de grau D."
		"LP04":
			return "Vença uma das ordens de grau C."
		"LP05":
			return "Vença a ordem de grau B e mostre à guarda o papel solto do livro."
	return "Vença as cinco ordens anteriores e mostre à guarda o papel solto do livro."


## Ordem publicada e ainda sem desfecho.
static func open(id: String) -> bool:
	return published(id) and not ended(id)


## reservado, solto, cacando, preso, morto
static func stage(id: String) -> String:
	if ended(id):
		return "preso" if of(id)["end"] == "vivo" else "morto"
	if not published(id):
		return "reservado"
	return "cacando" if hunting(id) else "solto"


## Primeira visita ao quadro: ganha a copia de bolso.
static func open_book() -> void:
	opened = true


# ------------------------------------------------------------------ quem caca o heroi

static func hunting(id: String) -> bool:
	return file.has(id) and bool(file[id]["hunt"])


static func hunters() -> Array:
	return ORDER.filter(func(id: String) -> bool: return open(id) and hunting(id))


## A luta acabou sem vencedor (fuga ou queda do heroi). Os perigosos nao esquecem.
static func unbeaten(id: String) -> void:
	if ended(id) or not CASES[id]["danger"]:
		return
	hunt_in = randf_range(240.0, 480.0) if hunting(id) else randf_range(120.0, 300.0)
	of(id)["hunt"] = true


# ------------------------------------------------------------------ desfecho

static func pay(id: String, alive: bool) -> int:
	var base: int = CASES[id]["pay"]
	return roundi(base * ALIVE) if alive else base


## Prendeu ou matou: paga, premia e atualiza o livro, tudo de uma vez e uma vez so.
## Quem chama grava o arquivo logo depois. Devolve {} se nao havia o que fechar.
static func close(id: String, alive: bool) -> Dictionary:
	if not open(id):
		return {}
	of(id)["end"] = "vivo" if alive else "morto"
	of(id)["hunt"] = false
	Purse.coins += pay(id, alive)
	var prize: String = CASES[id]["prize"]
	if not owns(prize):
		if Wardrobe.ITEMS.has(prize):
			Wardrobe.gain(prize)
		else:
			Arms.owned.append(prize)
	if count() == 3 and sheet == "":
		sheet = "encontrada"
	if all_done():
		archive()
	return {"id": id, "alive": alive, "coins": pay(id, alive), "prize": prize}


static func owns(prize: String) -> bool:
	return Wardrobe.has(prize) if Wardrobe.ITEMS.has(prize) else prize in Arms.owned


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
