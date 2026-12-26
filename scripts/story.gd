class_name Story
extends RefCounted
## Arco 01, A Cacada ao Traidor: em que ponto da historia a partida esta.
## Vale em todos os mapas e vai para o jogo salvo.

## Fases da Missao 1. So LIVRE, RENDIDO e VIGIA ficam guardadas: quem sai da vila
## ou fecha o jogo no meio da emboscada a encontra de novo na proxima ocasiao.
const LIVRE := ""
const CERCO := "cerco"  # emboscada na praca
const CACA := "caca"  # o fugitivo pelas ruas
const CAPITAO := "capitao"
const RENDIDO := "rendido"  # de joelhos, a espera do interrogatorio
const VIGIA := "vigia"  # missao 1 feita: procurar o vigia no pasto alto

const DUSK := 19.0
const DAWN := 5.0

static var phase := LIVRE
static var nights := 0  # noites que ja cairam nesta partida
static var captive := []  # onde o capitao se rendeu: x, y, z, para onde olha
static var _dark := false


static func reset() -> void:
	phase = LIVRE
	nights = 0
	captive = []
	_dark = false


static func is_night(h: float) -> bool:
	return h >= DUSK or h < DAWN


## Acompanha o relogio. Vale tambem quando a hora pula (cama, ajustes).
static func tick(h: float) -> void:
	var now := is_night(h)
	if now and not _dark:
		nights += 1
	_dark = now


## A emboscada pode vir agora?
static func due() -> bool:
	return phase == LIVRE and nights >= 2 and is_night(Game.hour)


static func fighting() -> bool:
	return phase in [CERCO, CACA, CAPITAO]


## A vila ja sabe quem a defendeu.
static func defended() -> bool:
	return phase == VIGIA


static func pack() -> Dictionary:
	return {"phase": LIVRE if fighting() else phase, "nights": nights, "captive": captive}


static func unpack(d: Dictionary, hour: float) -> void:
	reset()
	_dark = is_night(hour)
	if d.is_empty():  # salvo antes de existir a historia: a primeira noite ja passou
		nights = 1
		return
	nights = maxi(int(d.get("nights", 0)), 0)
	var at: Variant = d.get("captive")
	var p := String(d.get("phase", LIVRE))
	if p == VIGIA:
		phase = p
	elif p == RENDIDO and at is Array and (at as Array).size() == 4:
		phase = p
		captive = at


## O que o diario mostra: [titulo, objetivo, o que ja se sabe].
static func page() -> Array:
	match phase:
		CERCO, CACA, CAPITAO:
			return ["A segunda noite", {CERCO: "Sobreviva à emboscada na praça.", CACA: "Não deixe o fugitivo escapar.", CAPITAO: "Vença o capitão dos assassinos."}[phase], []]
		RENDIDO:
			return ["A segunda noite", "O capitão largou a espada. Volte até ele e pergunte pelo seu irmão.", []]
		VIGIA:
			return ["Os homens da serra", "Procure o vigia nas pedras à esquerda do carvalho, no pasto alto.", [
				"O capitão recebia ordens, mas nunca o deixaram passar do pasto.",
				"Um homem de lenço cor de vinho espera notícias acima da aldeia. Ele responde a dois assobios.",
				"Se ele perguntar pelo capitão: “A praça ficou em silêncio.”",
				"(O vigia ainda não chegou ao jogo: é a próxima missão a ser feita.)"]]
	return ["O traidor", "Seu irmão matou quase todo o clã e sumiu. Descubra por que ele fez isso e quem o ajudou.", [
		"A casa dele fica perto da praça, abandonada. A cama no andar de cima serve para passar o tempo.",
		"Enquanto isso, treine com o Mestre Genzo, junte moedas e conheça a vila."]]
