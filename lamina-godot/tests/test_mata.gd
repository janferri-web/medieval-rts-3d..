# Dados da Mata Sem Volta (gerados por tools/mata_sem_volta/gerar.py): a largada justa (B7, plano-celular
# §3.2) na missão inteira e na Fatia Jogável, e o recorte da fatia (plano-fatia-jogavel.md §2):
# data/missoes/m1_fatia.json sobre data/mata_fatia.
extends RefCounted

const Sim = preload("res://sim/sim.gd")
const Prova = preload("res://sim/jornada/prova.gd")
const BotJornada = preload("res://sim/jornada/bot_jornada.gd")

const REAL := "res://data/missoes/m1_prova.json"
const FATIA := "res://data/missoes/m1_fatia.json"
## B7: com Haruki parado na largada, no máximo LARGADA_MAX inimigos a menos de LARGADA_RAIO m, por LARGADA_S s
const LARGADA_S := 45.0
const LARGADA_RAIO := 15.0
const LARGADA_MAX := 2


func _mundo(A, M: Dictionary, seed: int = 1) -> Dictionary:
	return Prova.criarMundo(A.sim, null, M, {"seed": seed, "regiaoReserva": "floresta"})


## Maior número de inimigos vivos a < raio de Haruki, amostrado a cada 1 s com ele parado.
func _pior_largada(A, M: Dictionary) -> Array:
	var w = _mundo(A, M, 1)
	var pior := 0
	var quando := 0.0
	for s in int(LARGADA_S):
		for i in 60:
			A.sim.step(w, 1.0 / 60.0, Sim.emptyInput())
		var n := 0
		for a in w.actors:
			if a.team == "player" or a.team == "neutro" or not a.alive:
				continue
			if Vector2(a.x - w.player.x, a.z - w.player.z).length() < LARGADA_RAIO:
				n += 1
		if n > pior:
			pior = n
			quando = w.t
	return [pior, quando, w.player.alive, w.jornada.mortes]


func test_largada_justa_missao_inteira(A) -> bool:
	if not FileAccess.file_exists(REAL):
		return true
	var r := _pior_largada(A, Prova.lerMissao(REAL))
	A.log("missão inteira: no máximo %d inimigos a < %.0f m (t = %.0f s), mortes %d" % [r[0], LARGADA_RAIO, r[1], r[3]])
	A.ok(r[0] <= LARGADA_MAX, "largada justa: ≤ %d inimigos perto de Haruki parado (%d)" % [LARGADA_MAX, r[0]])
	A.ok(r[3] == 0, "Haruki parado na largada não morre em %.0f s" % LARGADA_S)
	return true


func test_largada_justa_fatia(A) -> bool:
	if not FileAccess.file_exists(FATIA):
		A.log("m1_fatia.json não existe: pulado")
		return true
	var r := _pior_largada(A, Prova.lerMissao(FATIA))
	A.log("fatia: no máximo %d inimigos a < %.0f m (t = %.0f s), mortes %d" % [r[0], LARGADA_RAIO, r[1], r[3]])
	A.ok(r[0] <= LARGADA_MAX, "largada justa na fatia (%d)" % r[0])
	A.ok(r[3] == 0, "Haruki parado na largada da fatia não morre")
	return true


func test_fatia_recorte(A) -> bool:
	if not FileAccess.file_exists(FATIA):
		A.log("m1_fatia.json não existe: pulado")
		return true
	var M := Prova.lerMissao(FATIA)
	A.ok(M.get("fatia") is Dictionary and str(M.regiao) == "mata_fatia", "fatia marcada, região própria")
	A.ok(M.pedras.size() == 2, "2 Pedras de Descanso (%d)" % M.pedras.size())
	var tipos := {}
	var postos := 0
	for c in M.criaturas:
		tipos[c.tipo] = true
		if c.tipo == "morto":
			postos += 1
	A.ok(tipos.keys().all(func(t): return t in ["lobo", "javali", "morto"]), "só lobos, javali e Mortos (%s)" % [tipos.keys()])
	A.ok(postos == 2, "2 postos de Mortos da Mata (%d)" % postos)
	var clas := {}
	for c in M.candidatos:
		clas[c.clan] = true
	A.ok(clas.size() == 2 and M.rivais.is_empty(), "guerreiros de 2 clãs (%s), sem rivais nomeados" % [clas.keys()])
	A.ok(M.candidatos.any(func(c): return c.get("veterano", false)), "há veteranos (E1 fúria)")
	var w = _mundo(A, M, 1)
	A.ok(w.actors.size() <= 40, "a fatia cria poucos atores (%d)" % w.actors.size())
	var b = BotJornada.new(w, A.sim, BotJornada.rotaProva(w.prova))
	for i in int(900.0 * 60.0):
		A.sim.step(w, 1.0 / 60.0, b.passo())
		if w.prova.estado == "sucesso":
			break
	A.log("robô na fatia: %s em %.1f s, mortes %d" % [w.prova.estado, w.t, w.jornada.mortes])
	A.ok(w.prova.estado == "sucesso", "o robô chega à Torre provisória da fatia")
	return true
