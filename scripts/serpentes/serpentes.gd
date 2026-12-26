class_name Serpentes
extends RefCounted
## O que esta partida ja sabe do Vale das Serpentes. Vai para o jogo salvo.
## As provas, a Rainha e o contrato ainda nao existem: os campos delas entram
## aqui quando forem feitos (salvos antigos leem o que falta como "nao").

const POCOS := "pocos"  # V3
const RAIZES := "raizes"  # V4
const ABRIGO := "abrigo"  # X

static var found := false  # examinou a Fresta da Muda
static var entered := false  # ja atravessou
## Lugares visitados. Enquanto as provas nao existem, visitar V3 e V4 e o que
## abre os atalhos e recolhe a cauda. NAO sao vitorias.
static var seen := {}
static var tail_gone := false  # a cauda saiu do caminho do meio
static var rest := "V1"  # ultimo repouso alcancado


static func reset() -> void:
	found = false
	entered = false
	seen = {}
	tail_gone = false
	rest = "V1"


static func both() -> bool:
	return seen.has(POCOS) and seen.has(RAIZES)


static func pack() -> Dictionary:
	return {"found": found, "entered": entered, "seen": seen.keys(), "tail_gone": tail_gone, "rest": rest}


static func unpack(d: Dictionary) -> void:
	reset()
	found = bool(d.get("found", false))
	entered = bool(d.get("entered", false))
	var list: Variant = d.get("seen")
	if list is Array:
		for id: Variant in list:
			if String(id) in [POCOS, RAIZES, ABRIGO]:
				seen[String(id)] = true
	tail_gone = bool(d.get("tail_gone", false)) and both()
	var r := String(d.get("rest", "V1"))
	rest = r if ValeSerpentes.RESTS.has(r) else "V1"


## O que o diario mostra ("" = ainda nao descobriu).
static func page() -> String:
	if not found:
		return ""
	if not entered:
		return "Do outro lado da ponte, à direita, um tronco em Y marca a entrada da mata. Entre duas rochas quentes, uma serpente morde a própria cauda. As folhas correm para dentro do anel, contra o vento."
	if tail_gone:
		return "A faixa branca saiu do meio das pedras. O caminho segue até um lago redondo e um altar vazio."
	if both():
		return "Vi os poços e a mata vermelha. Na clareira, alguma coisa se mexeu entre os paredões."
	return "O portal dá num vale que não está em mapa nenhum. Da clareira saem dois caminhos: água de um lado, raízes do outro. No meio, algo branco fecha a passagem. E respira."
