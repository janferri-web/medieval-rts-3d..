# Missão 1, «A Mata Sem Volta» (BRIEF v2): corrida dos guerreiros pelo grafo do labirinto, vagas, Pedras
# de Descanso, Portão do Fim, falha, trilhas enfeitiçadas, criaturas, perigos, rendição e morte, impasse
# dos duelistas (R4), embates fixos, robô da prova e a Floresta real com superfícies "grade".
# Usa o fixture tests/dados/m1_fixture.json (formato v2 do BRIEF §7, sobre o terreno da floresta) enquanto
# data/mata_sem_volta e o m1_prova.json v2 não existem; com eles, test_json_real_v2 roda o real.
extends RefCounted

const Sim = preload("res://sim/sim.gd")
const Regiao = preload("res://sim/regiao.gd")
const Mundo = preload("res://sim/jornada/mundo.gd")
const Prova = preload("res://sim/jornada/prova.gd")
const CP = preload("res://sim/jornada/cerebros_prova.gd")
const BotJornada = preload("res://sim/jornada/bot_jornada.gd")
const Terreno = preload("res://sim/jornada/terreno.gd")

const FIXTURE := "res://tests/dados/m1_fixture.json"
const REAL := "res://data/missoes/m1_prova.json"
## um trecho aberto e plano da trilha principal da floresta (linha de visada de z −124 a −51)
const TRILHA := Vector2(0.5, -118.0)
const LONGE := Vector2(-146.0, 30.0) # gruta: longe de todas as rotas do fixture


func _fixture() -> Dictionary:
	return Prova.lerMissao(FIXTURE)


## Missão mínima: o grafo, as pedras e o fim do fixture, sem ninguém; `extra` sobrepõe as chaves.
func _missao(extra: Dictionary = {}) -> Dictionary:
	var F := _fixture()
	var M := {"id": "teste", "versao": 2, "regiao": F.regiao, "vagas": 6, "velBase": F.velBase, "inicio": F.inicio, "fim": F.fim, "pedras": F.pedras,
		"grafo": F.grafo, "enfeiticadas": [], "rivais": [], "candidatos": [], "criaturas": [], "perigos": [], "embates": []}
	for k in extra:
		M[k] = extra[k]
	return M


func _mundo(A, M: Dictionary, seed: int = 1) -> Dictionary:
	return Prova.criarMundo(A.sim, null, M, {"seed": seed, "regiaoReserva": "floresta"})


func _ator(w, pid: String):
	for a in w.actors:
		if a.get("pid") == pid:
			return a
	return null


func _imortal(w) -> void:
	w.player.maxHp = 99999.0
	w.player.hp = 99999.0


func _usar(A, w) -> Array:
	return A.run(w, 0.2, func(_w, i): return A.press("usar") if i == 1 else Sim.emptyInput())


func _tem(evs: Array, tipo: String, campo: String = "", valor = null) -> bool:
	for e in evs:
		if e.type == tipo and (campo == "" or e.get(campo) == valor):
			return true
	return false


func _rival(i: int, extra: Dictionary = {}) -> Dictionary:
	var r: Dictionary = _fixture().rivais[i].duplicate(true)
	for k in extra:
		r[k] = extra[k]
	return r


static func _hyp(a: float, b: float) -> float:
	return sqrt(a * a + b * b)


static func _wrap(a: float) -> float:
	while a > PI:
		a -= TAU
	while a < -PI:
		a += TAU
	return a


# ------------------------------------------------------------------------------- região
func test_floresta_real_carrega_com_grade(A) -> bool:
	# a Floresta real tem 6 superfícies "grade"; antes do conserto o Piso abortava o carregamento
	var R = Regiao.carregar("res://data/floresta", false)
	var T = R.terreno
	var grades := []
	for s in T.superficies:
		if s is Terreno.Grade:
			grades.append(s)
	A.ok(grades.size() == 6, "6 superfícies grade (%d)" % grades.size())
	A.ok(T.superficies.size() == 46, "46 superfícies (%d)" % T.superficies.size())
	var g = grades[0]
	var k := 0
	while is_nan(g.h[k]):
		k += 1
	var lx: float = g.lx0 + (k % g.nx + 0.5) * g.cell
	var lz: float = g.lz0 + (k / g.nx + 0.5) * g.cell
	var wx: float = g.x + lx * g._c + lz * g._s
	var wz: float = g.z - lx * g._s + lz * g._c
	A.ok(g.alturaEm(wx, wz) != null and absf(g.alturaEm(wx, wz) - (g.y0 + g.h[k])) < 1e-4, "grade devolve y0 + h na célula")
	A.ok(T.alturaEm(wx, wz) >= g.y0 + g.h[k] - 1e-4, "alturaEm do terreno usa a grade")
	var w = A.sim.createWorld({"seed": 1, "jornada": R})
	A.ok(w.jornada != null and w.actors.size() > 1, "jornada criada na Floresta real")
	A.ok(Regiao.porNome("floresta").terreno != null, "Regiao.porNome")
	A.ok(Regiao.porNome("regiao_que_nao_existe", "floresta").nome == R.nome, "reserva quando a região não existe")
	return true


# ------------------------------------------------------------------------------- corrida
func _tempoChegada(A, tun: Dictionary) -> Array:
	var r := _rival(0, {"ritmo": 1.0, "largada": 0.0, "encontraHaruki": "nunca"})
	var w = _mundo(A, _missao({"rivais": [r], "tuning": tun}))
	Mundo.teleportar(w, LONGE.x, LONGE.y)
	_imortal(w)
	var C = _ator(w, r.id).corrida
	var esperado: float = C.L / C.vel # sem marcos nem postos (F1)
	var t := -1.0
	for i in int(esperado * 1.3 * 60.0):
		A.sim.step(w, 1.0 / 60.0, Sim.emptyInput())
		if _tem(w.events, "provaVaga", "id", r.id):
			t = w.t
			break
	return [t, esperado, C.pts.size()]


func test_rival_chega_no_tempo_da_formula(A) -> bool:
	var ab := _tempoChegada(A, {})
	A.log("abstrato: %.1f s, fórmula %.1f s (%d pontos de rota pelo grafo)" % [ab[0], ab[1], ab[2]])
	A.ok(ab[2] > 12, "a rota de nós vira o caminho da navegação")
	A.ok(ab[0] > 0.0 and absf(ab[0] - ab[1]) <= ab[1] * 0.05, "modo abstrato dentro de ±5%")
	var re := _tempoChegada(A, {"abstrato": 1.0e9}) # sempre ator: física e navegação
	A.log("real: %.1f s, fórmula %.1f s" % [re[0], re[1]])
	A.ok(re[0] > 0.0 and absf(re[0] - re[1]) <= re[1] * 0.05, "modo real dentro de ±5%")
	return true


func test_eliminado_nao_ocupa_vaga(A) -> bool:
	var rs := [_rival(1, {"ritmo": 1.4, "largada": 0.0, "encontraHaruki": "nunca"}), _rival(4, {"ritmo": 1.4, "largada": 0.0, "encontraHaruki": "nunca"})]
	var w = _mundo(A, _missao({"rivais": rs}))
	Mundo.teleportar(w, LONGE.x, LONGE.y)
	_imortal(w)
	A.sim.kill(w, _ator(w, rs[0].id), 0.0, 1.0)
	A.ok(w.prova.eliminados.has(rs[0].id), "morte elimina da prova")
	var evs: Array = A.run(w, 150.0)
	A.ok(_tem(evs, "provaVaga", "id", rs[1].id), "o outro chega ao fim")
	A.ok(not w.prova.classificacao.has(rs[0].id), "o eliminado não ocupa vaga")
	A.ok(w.prova.vagasRestantes == 5, "só uma vaga ocupada (%d restantes)" % w.prova.vagasRestantes)
	return true


func test_pedras_em_qualquer_ordem_e_portao_do_fim(A) -> bool:
	var w = _mundo(A, _missao())
	var P = w.prova
	var p = w.player
	var evs: Array = A.run(w, 0.1)
	A.ok(_tem(evs, "provaInicio"), "provaInicio (cartão de título)")
	Mundo.teleportar(w, P.pedras[2].x, P.pedras[2].z)
	p.hp = 10.0
	evs = _usar(A, w)
	A.ok(_tem(evs, "tocarPedra", "id", "pd3") and P.ultimaPedra == "pd3" and P.pedras[2].acesa, "pd3 primeiro conta")
	A.ok(p.hp == p.maxHp, "a pedra enche a vida")
	Mundo.teleportar(w, P.pedras[0].x, P.pedras[0].z)
	evs = _usar(A, w)
	A.ok(_tem(evs, "tocarPedra", "id", "pd1") and P.ultimaPedra == "pd1", "depois pd1: vira o retorno")
	Mundo.teleportar(w, P.fim.x, P.fim.z)
	evs = _usar(A, w)
	A.ok(_tem(evs, "provaVaga", "id", "haruki") and _tem(evs, "provaFim", "sucesso", true), "o Portão do Fim dá a vaga")
	A.ok(P.posicao == 1 and P.estado == "sucesso", "posição 1")
	return true


func test_falha_volta_a_ultima_pedra(A) -> bool:
	var r := _rival(3, {"ritmo": 1.5, "largada": 0.0, "encontraHaruki": "nunca"})
	var w = _mundo(A, _missao({"vagas": 1, "rivais": [r]}))
	_imortal(w)
	var P = w.prova
	A.run(w, 5.0)
	Mundo.teleportar(w, P.pedras[0].x, P.pedras[0].z)
	_usar(A, w)
	var C = _ator(w, r.id).corrida
	# o instantâneo é da hora do toque (o quadro do Usar), não do fim do _usar
	var s0: float = P.snap.c[r.id].s
	var t0: float = P.snap.t
	A.ok(s0 > 5.0 and t0 > 5.0, "instantâneo tirado na pedra")
	Mundo.teleportar(w, LONGE.x, LONGE.y)
	var evs := []
	for i in 60 * 200:
		A.sim.step(w, 1.0 / 60.0, Sim.emptyInput())
		evs.append_array(w.events.duplicate())
		if _tem(w.events, "provaRetorno"):
			break
	A.ok(_tem(evs, "provaFalha"), "a vaga única acabou: falha")
	A.ok(_tem(evs, "provaRetorno", "pedra", "pd1"), "volta à pd1")
	A.ok(_hyp(w.player.x - P.pedras[0].x, w.player.z - P.pedras[0].z) < 3.0, "Haruki na pd1")
	A.ok(P.vagasRestantes == 1 and P.classificacao.is_empty() and P.estado == "correndo", "vagas de novo")
	A.ok(absf(P.t - t0) < 0.05, "o relógio volta à hora da pedra")
	A.ok(absf(C.s - s0) < 0.5 and not C.terminou, "rival de volta ao instantâneo (s=%.1f, era %.1f)" % [C.s, s0])
	A.ok(absf(C.largada - P.tun.falha.folgaPorFalha) < 0.05, "atrasado pela folga da 1ª falha")
	return true


func test_sem_pressa_so_a_morte_faz_voltar(A) -> bool:
	# Decisão do usuário (19/12): na Missão 1 o tempo não importa; chegar vivo à torre final vence.
	var r := _rival(3, {"ritmo": 1.5, "largada": 0.0, "encontraHaruki": "nunca"})
	var w = _mundo(A, _missao({"vagas": 1, "semPressa": true, "rivais": [r]}))
	_imortal(w)
	var P = w.prova
	Mundo.teleportar(w, LONGE.x, LONGE.y)
	var evs := []
	for i in 60 * 200:
		A.sim.step(w, 1.0 / 60.0, Sim.emptyInput())
		evs.append_array(w.events.duplicate())
		if P.classificacao.has(r.id):
			break
	A.ok(P.classificacao.has(r.id) and P.vagasRestantes == 0, "o rival chegou e ocupou a única vaga")
	A.ok(not _tem(evs, "provaFalha") and P.estado == "correndo", "sem falha por vaga: a prova continua")
	Mundo.teleportar(w, P.fim.x, P.fim.z)
	evs = _usar(A, w)
	A.ok(_tem(evs, "provaFim", "sucesso", true) and P.estado == "sucesso", "Haruki chega depois e vence mesmo assim")
	A.ok(P.posicao == 2, "a posição é só registro (2º)")
	return true


# ------------------------------------------------------------------------------- Mortos da Mata
## Guardiões de posto (estilos-luta §2.9.7): acordam a ≤ 9 m, desistem a 20 m do posto e voltam sem curar
## a vida; o agarrão avisa ≥ 0,5 s antes e prende o herói.
func _postoMorto(extra: Dictionary = {}) -> Dictionary:
	var g := {"id": "cr.mortos", "tipo": "morto", "n": 2, "x": TRILHA.x, "z": TRILHA.y + 30.0, "r": 9, "raioCaca": 20,
		"posto": {"x": TRILHA.x, "z": TRILHA.y + 30.0, "yaw": PI}}
	for k in extra:
		g[k] = extra[k]
	return _missao({"criaturas": [g]})


func _mortos(w) -> Array:
	var out := []
	for a in w.actors:
		if a.type == "morto":
			out.append(a)
	return out


func test_morto_guarda_o_posto(A) -> bool:
	var w = _mundo(A, _postoMorto())
	_imortal(w)
	var ms := _mortos(w)
	A.ok(ms.size() == 2, "2 guardiões no posto")
	# longe (15 m): não acordam
	Mundo.teleportar(w, TRILHA.x, TRILHA.y + 15.0)
	var evs: Array = A.run(w, 3.0)
	A.ok(not _tem(evs, "mortoAlerta") and ms[0].get("dormente"), "a 15 m do posto ficam parados")
	# perto (7 m): acordam
	Mundo.teleportar(w, TRILHA.x, TRILHA.y + 23.0)
	evs = A.run(w, 1.5)
	A.ok(_tem(evs, "mortoAlerta", "id", "cr.mortos"), "a 7 m acordam (mortoAlerta)")
	evs = A.run(w, 4.0)
	A.ok(_tem(evs, "enemySwing") or _tem(evs, "hurt") or _tem(evs, "block"), "atacam quem está perto")
	# fere um deles e foge para longe do posto (30 m): desistem e voltam, sem curar a vida
	ms[0].hp = ms[0].maxHp * 0.5
	Mundo.teleportar(w, TRILHA.x, TRILHA.y - 2.0)
	evs = []
	for i in 60 * 12:
		A.sim.step(w, 1.0 / 60.0, Sim.emptyInput())
		evs.append_array(w.events.duplicate())
	A.ok(_tem(evs, "mortoVolta", "id", "cr.mortos"), "longe do posto desistem (mortoVolta)")
	var dPosto := _hyp(ms[0].x - TRILHA.x, ms[0].z - (TRILHA.y + 30.0))
	A.ok(dPosto < 3.0, "voltaram ao posto (%.1f m)" % dPosto)
	A.ok(ms[0].hp < ms[0].maxHp * 0.6, "a vida não volta (%.0f/%.0f)" % [ms[0].hp, ms[0].maxHp])
	var maxD := 0.0
	for a in ms:
		maxD = maxf(maxD, _hyp(a.x - TRILHA.x, a.z - (TRILHA.y + 30.0)))
	A.ok(maxD <= 21.0, "nenhum passou de ~20 m do posto")
	A.ok(absf(ms[1].yaw - PI) < 1.5 or absf(ms[1].yaw + PI) < 1.5, "de volta, olham para onde o posto aponta")
	return true


func test_morto_agarrao_avisa_e_prende(A) -> bool:
	var w = _mundo(A, _postoMorto({"n": 1}))
	var m = _mortos(w)[0]
	# só o agarrão, para o teste
	var F: Dictionary = m.F.duplicate(true)
	var grab = null
	for at in F.attacks:
		if at.get("agarra"):
			grab = at
	F.attacks = [grab]
	m.F = F
	_imortal(w)
	Mundo.teleportar(w, TRILHA.x, TRILHA.y + 27.5)
	var tAviso := -1.0
	var tHurt := -1.0
	var preso := false
	for i in 60 * 10:
		A.sim.step(w, 1.0 / 60.0, Sim.emptyInput())
		for e in w.events:
			if e.type == "agarraoAviso" and tAviso < 0.0:
				tAviso = w.t
			if e.type == "hurt" and e.get("by") == m.id and tHurt < 0.0:
				tHurt = w.t
			if e.type == "preso" and e.get("por") == "morto":
				preso = true
		if preso:
			break
	A.log("aviso %.2f s, contato %.2f s" % [tAviso, tHurt])
	A.ok(tAviso > 0.0 and tHurt > 0.0, "avisou e agarrou")
	A.ok(tHurt - tAviso >= 0.5, "aviso ≥ 0,5 s antes do contato (%.2f)" % (tHurt - tAviso))
	A.ok(preso and w.prova.presoT > 0.0, "o agarrão prende o herói")
	return true


func test_morto_nao_cambaleia_com_golpe_leve(A) -> bool:
	A.ok(not CP.MONSTROS.morto.flinch, "flinch desligado: golpe leve não faz recuar")
	A.ok(CP.MONSTROS.morto.guardiao, "marcado como guardião")
	return true


func test_trilha_enfeiticada_leva_a_outra_clareira(A) -> bool:
	var ef := {"id": "ef.teste", "entrada": {"x": TRILHA.x, "z": TRILHA.y + 3.0, "r": 2.0}, "saida": {"x": 2.0, "z": 4.0, "yaw": 1.0}}
	var w = _mundo(A, _missao({"enfeiticadas": [ef]}))
	Mundo.teleportar(w, TRILHA.x, TRILHA.y, 0.0)
	# anda para o norte até o salto; depois para (a pausa do enfeitiço dura mais que o resto do teste)
	var evs: Array = A.run(w, 1.5, func(w_, _i): return Sim.emptyInput() if w_.prova.enfeiticoT > 0.0 else Sim.entrada({"mz": 1.0}))
	A.ok(_tem(evs, "enfeiticada", "id", "ef.teste"), "evento para o fade de névoa")
	A.ok(_hyp(w.player.x - 2.0, w.player.z - 4.0) < 3.0, "saiu na outra clareira (%.1f, %.1f)" % [w.player.x, w.player.z])
	return true


# ------------------------------------------------------------------------------- criaturas
func test_matilha_ataca_um_por_vez(A) -> bool:
	var M := _missao({"criaturas": [{"id": "cr.lobos", "tipo": "lobo", "n": 3, "x": TRILHA.x, "z": TRILHA.y + 6.0, "r": 16}]})
	var w = _mundo(A, M, 2)
	Mundo.teleportar(w, TRILHA.x, TRILHA.y)
	_imortal(w)
	var lobos := []
	for a in w.actors:
		if a.type == "lobo":
			lobos.append(a)
	A.ok(lobos.size() == 3, "3 lobos")
	var maxJuntos := 0
	var mordidas := 0
	var recuos := 0
	for i in 60 * 30:
		A.sim.step(w, 1.0 / 60.0, Sim.emptyInput())
		var n := 0
		for l in lobos:
			if l.alive and (l.state == "approach" or l.state == "attack"):
				n += 1
			if l.state == "recua" and l.st == 0.0:
				recuos += 1
		maxJuntos = maxi(maxJuntos, n)
		for e in w.events:
			if e.type == "enemySwing" and e.clip == "mordida":
				mordidas += 1
	A.log("mordidas %d, recuos %d, máx. juntos %d" % [mordidas, recuos, maxJuntos])
	A.ok(maxJuntos == 1, "no máximo um lobo atacando por vez")
	A.ok(mordidas >= 3, "a matilha morde (%d)" % mordidas)
	A.ok(recuos >= 2, "recua depois da mordida")
	return true


## Um tronco com `livre` m desimpedidos ao sul.
func _tronco(w, livre: float):
	var T = w.jornada.T
	for o in T.obstaculos:
		if o.get("kind") != "tronco" or o.get("h") != null or absf(o.x) > 60.0 or o.z < -100.0 or o.z > 60.0:
			continue
		var ok := true
		for k in range(4, int(livre * 2.0)):
			if CP._bate(w, o.x, o.z - o.r - 0.85 - 0.5 * k, 0.6):
				ok = false
				break
		if ok and not T.bloqueado(o.x, o.z + o.r + 1.5):
			return o
	return null


func test_javali_bate_na_arvore_e_atordoa(A) -> bool:
	var w = _mundo(A, _missao())
	_imortal(w)
	var alvo = _tronco(w, 13.0)
	A.ok(alvo != null, "achou um tronco")
	if alvo == null:
		return true
	Mundo.teleportar(w, alvo.x, alvo.z + alvo.r + 1.5, PI)
	var j = Mundo.criarInimigo(w, "javali", alvo.x, alvo.z - alvo.r - 10.0, 0.0, A.sim, {})
	j.state = "circle"
	j.investidaCd = 0.0
	var evs: Array = A.run(w, 4.0)
	A.ok(_tem(evs, "investidaAviso", "tipo", "javali"), "avisa antes da investida")
	A.ok(_tem(evs, "investidaBate", "who", j.id), "bate no tronco")
	A.ok(not _tem(evs, "hurt"), "o herói atrás do tronco não é atingido")
	A.ok(j.posture >= j.maxPosture * w.prova.tun.javali.posturaBate - 1.0, "a batida gasta a postura alta")
	return true


func test_centopeia_investe_em_curva(A) -> bool:
	var w = _mundo(A, _missao())
	_imortal(w)
	var p = w.player
	Mundo.teleportar(w, TRILHA.x, TRILHA.y + 14.0)
	var c = Mundo.criarInimigo(w, "centopeia", TRILHA.x, TRILHA.y, 0.0, A.sim, {})
	c.state = "circle"
	c.investidaCd = 0.0
	var yaw0 := INF
	var giro := 0.0
	for i in 60 * 4:
		A.sim.step(w, 1.0 / 60.0, Sim.emptyInput())
		if c.state == "investida":
			if yaw0 == INF:
				yaw0 = c.investYaw
				Mundo.teleportar(w, TRILHA.x + 4.0, p.z) # o herói sai de lado
			giro = maxf(giro, absf(_wrap(c.investYaw - yaw0)))
	A.log("giro máximo na investida: %.2f rad" % giro)
	A.ok(yaw0 != INF, "a centopeia investiu")
	A.ok(giro > 0.2, "a investida faz curva atrás do herói")
	return true


func test_aranha_desce_e_a_teia_prende(A) -> bool:
	var M := _missao({"criaturas": [{"id": "cr.aranha", "tipo": "aranha", "n": 1, "x": TRILHA.x, "z": TRILHA.y + 4.0, "r": 7.0}]})
	var w = _mundo(A, M, 3)
	_imortal(w)
	var ar = null
	for a in w.actors:
		if a.type == "aranha":
			ar = a
	Mundo.teleportar(w, TRILHA.x, TRILHA.y - 20.0, 0.0)
	A.run(w, 0.1)
	A.ok(ar.hidden, "escondida nas copas enquanto dorme")
	# passa embaixo dela (de costas, andando) e se afasta para a distância da teia
	Mundo.teleportar(w, TRILHA.x, TRILHA.y + 1.0, PI)
	var evs: Array = A.run(w, 12.0, func(_w, i): return Sim.entrada({"mz": -1.0}) if i < 50 else Sim.emptyInput())
	A.ok(_tem(evs, "aranhaDesce"), "desce quando acorda")
	A.ok(not ar.hidden, "aparece")
	A.ok(_tem(evs, "projetil", "tipo", "teia"), "atira teia")
	var preso := false
	for e in evs:
		if e.type == "preso" and e.por == "teia" and absf(e.dur - 1.5) < 1e-6:
			preso = true
	A.ok(preso, "a teia prende 1,5 s")
	return true


# ------------------------------------------------------------------------------- vale morte x rendição
func _finalizar(A, w, e) -> Array:
	Mundo.teleportar(w, e.x, e.z - 1.6, 0.0)
	e.yaw = PI
	e.corrida.largada = 99.0
	A.sim.breakPosture(w, e, 0.0)
	return A.run(w, 2.5, func(_w, i): return A.press("light") if i == 1 else Sim.emptyInput())


func test_rende_se_ou_morre(A) -> bool:
	var jun := _rival(0, {"encontraHaruki": "nunca"}) # rendeSe
	var miz := _rival(5, {"encontraHaruki": "nunca"}) # aoPerder: foge
	var cd: Dictionary = _fixture().candidatos[0].duplicate(true)
	cd.encontraHaruki = "nunca"
	var w = _mundo(A, _missao({"rivais": [jun, miz], "candidatos": [cd]}))
	_imortal(w)
	var a = _ator(w, jun.id)
	var evs := _finalizar(A, w, a)
	A.ok(_tem(evs, "finisher"), "finalização no rival")
	A.ok(a.state == "rendido" and a.team == "neutro" and a.hp > 0.0, "Jun ajoelha vivo (%s)" % a.state)
	A.ok(not _tem(evs, "death", "who", a.id), "sem morte")
	A.ok(_tem(evs, "provaEliminado", "como", "rendeu"), "eliminado: rendeu")
	var m = _ator(w, miz.id)
	evs = _finalizar(A, w, m)
	A.ok(m.state == "fugiu" and m.hidden and not _tem(evs, "death", "who", m.id), "Mizuchi foge, nunca morre")
	var c = _ator(w, cd.id)
	evs = _finalizar(A, w, c)
	A.ok(c.state == "dead" and not c.alive, "o genérico morre (%s)" % c.state)
	A.ok(_tem(evs, "death", "who", c.id) and _tem(evs, "provaEliminado", "como", "morreu"), "morte elimina")
	A.ok(w.prova.eliminados.size() == 3, "os três fora da prova")
	return true


func test_impasse_do_duelista(A) -> bool:
	var r := _rival(3, {"luta": {"vida": 9000, "postura": 9000}, "encontraHaruki": "sempre"}) # Reiko
	var w = _mundo(A, _missao({"rivais": [r]}), 1)
	_imortal(w)
	var e = _ator(w, r.id)
	Mundo.teleportar(w, e.x, e.z + 3.0, PI)
	# o herói fica de guarda, sem avançar: o duelista ataca em rajadas e para nos impasses
	var impasses := []
	var ini := -1.0
	var rajadaMax := 0
	var rajada := 0
	for i in 60 * 60:
		A.sim.step(w, 1.0 / 60.0, Sim.entrada({"block": true, "blockPressed": i == 0}))
		for ev in w.events:
			if ev.type == "impasse":
				ini = w.t
				rajadaMax = maxi(rajadaMax, rajada)
				rajada = 0
			if ev.type == "enemySwing" and ev.who == e.id:
				rajada += 1
		if ini >= 0.0 and e.state != "impasse":
			impasses.append(w.t - ini)
			ini = -1.0
	var cheios := 0
	var longos := 0
	for d in impasses:
		if d >= 1.75:
			cheios += 1
		if d > 3.05:
			longos += 1
	A.log("impasses: %s" % str(impasses))
	A.ok(cheios >= 3, "ao menos 3 impasses de 1,8-3,0 s (%d)" % cheios)
	A.ok(longos == 0, "nenhum impasse passa de 3,0 s")
	A.ok(rajadaMax <= 4, "nenhuma rajada passa de 4 golpes dele (%d)" % rajadaMax)
	return true


func test_embate_fixo_resolve_e_cancela(A) -> bool:
	var F := _fixture()
	var daigo := _rival(2, {"encontraHaruki": "nunca"})
	var cd4: Dictionary = F.candidatos[3].duplicate(true)
	cd4.encontraHaruki = "nunca"
	var emb := [{"t": 5, "no": "n1", "a": "rv.daigo", "b": ["cd.4"], "vence": "a"}]
	# longe: vale o resultado do JSON na hora
	var w = _mundo(A, _missao({"rivais": [daigo], "candidatos": [cd4], "embates": emb}))
	Mundo.teleportar(w, LONGE.x, LONGE.y)
	_imortal(w)
	var evs: Array = A.run(w, 6.0)
	A.ok(_tem(evs, "embate", "vivo", false), "embate resolvido sem Haruki")
	A.ok(_ator(w, "cd.4").state == "dead" and _ator(w, daigo.id).alive, "cd.4 morre, Daigo segue")
	# um lado já fora: cancelado
	w = _mundo(A, _missao({"rivais": [daigo], "candidatos": [cd4], "embates": emb}))
	Mundo.teleportar(w, LONGE.x, LONGE.y)
	_imortal(w)
	A.sim.kill(w, _ator(w, daigo.id), 0.0, 1.0) # Daigo se rende
	evs = A.run(w, 6.0)
	A.ok(_tem(evs, "embateCancelado"), "embate cancelado")
	A.ok(_ator(w, "cd.4").alive, "cd.4 continua na corrida")
	return true


# ------------------------------------------------------------------------------- perigos
func test_perigos(A) -> bool:
	var x := TRILHA.x
	var z := TRILHA.y
	var M := _missao({"perigos": [
		{"tipo": "fosso", "x": x, "z": z + 4.0},
		{"tipo": "rede", "x": x, "z": z + 14.0},
		{"tipo": "lamacal", "x": x, "z": z + 30.0, "r": 6.0},
		{"tipo": "vespeiro", "x": x, "z": z + 50.0},
		{"tipo": "capim", "x": x - 4.0, "z": z + 58.0, "r": 6.0},
	]})
	var w = _mundo(A, M)
	_imortal(w)
	var p = w.player
	# fosso de estacas: dano e derruba
	Mundo.teleportar(w, x, z + 2.0, 0.0)
	var evs: Array = A.run(w, 0.8, func(_w, _i): return Sim.entrada({"mz": 1.0}))
	A.ok(_tem(evs, "perigoEstacas") and _tem(evs, "hurt"), "estacas ferem")
	A.ok(p.state == "down" or p.state == "getup", "estacas derrubam (%s)" % p.state)
	A.run(w, 1.5)
	# rede: prende 2 s mesmo com o direcional e a esquiva
	Mundo.teleportar(w, x, z + 13.0, 0.0)
	evs = A.run(w, 0.4, func(_w, _i): return Sim.entrada({"mz": 1.0}))
	A.ok(_tem(evs, "perigoRede") and _tem(evs, "preso", "por", "rede"), "a rede pega")
	var z0: float = p.z
	evs = A.run(w, 1.2, func(_w, _i): return Sim.entrada({"mz": 1.0, "dodge": true}))
	A.ok(absf(p.z - z0) < 0.3 and not _tem(evs, "dodge"), "preso: não anda nem esquiva")
	A.run(w, 1.0)
	# lamaçal: metade da velocidade, sem esquiva
	Mundo.teleportar(w, x, z + 20.0, 0.0)
	A.run(w, 0.3)
	var a0: float = p.z
	A.run(w, 1.0, func(_w, _i): return Sim.entrada({"mz": 1.0}))
	var fora: float = p.z - a0
	Mundo.teleportar(w, x, z + 27.0, 0.0)
	A.run(w, 0.3)
	a0 = p.z
	evs = A.run(w, 1.0, func(_w, i): return Sim.entrada({"mz": 1.0, "dodge": i == 30}))
	var dentro: float = p.z - a0
	A.log("lamaçal: %.2f m dentro x %.2f m fora" % [dentro, fora])
	A.ok(dentro < fora * 0.65 and dentro > fora * 0.3, "lamaçal anda à metade")
	A.ok(not _tem(evs, "dodge"), "sem esquiva no lamaçal")
	# vespeiro: dano enquanto fica na área; sair acaba
	Mundo.teleportar(w, x, z + 49.5, 0.0)
	var hp0: float = p.hp
	evs = A.run(w, 2.0)
	A.ok(_tem(evs, "perigoEnxame", "ativo", true) and p.hp < hp0 - 5.0, "enxame fere (%.1f)" % (hp0 - p.hp))
	Mundo.teleportar(w, x, z + 15.0, 0.0)
	evs = A.run(w, 0.2)
	A.ok(_tem(evs, "perigoEnxame", "ativo", false), "sair da área acaba o enxame")
	# fogo no capim: acende e espalha
	A.ok(Prova.acender(w, x - 4.0, z + 58.0), "bomba acende o capim")
	A.run(w, 6.0)
	var n := 0
	for h in w.prova.perigos:
		if h.tipo == "capim":
			n = h.celulas.size()
	A.ok(n > 3, "o fogo se espalha (%d células)" % n)
	return true


# ------------------------------------------------------------------------------- robô e dados reais
func _robo(A, M: Dictionary, segs: float) -> Dictionary:
	var w = _mundo(A, M, 1)
	var b = BotJornada.new(w, A.sim, BotJornada.rotaProva(w.prova))
	var t0 := Time.get_ticks_msec()
	for i in int(segs * 60.0):
		A.sim.step(w, 1.0 / 60.0, b.passo())
		if w.prova.estado == "sucesso":
			break
	A.log("robô: %s em %.1f s de jogo (%d ms; %d atores), posição %d, eliminados %d, falhas %d, mortes %d" % [w.prova.estado, w.t, Time.get_ticks_msec() - t0, w.actors.size(), w.prova.posicao, w.prova.eliminados.size(), w.prova.falhas, w.jornada.mortes])
	return w


func test_robo_da_prova_chega_ao_fim(A) -> bool:
	var w := _robo(A, _fixture(), 600.0)
	A.ok(w.prova.estado == "sucesso" and w.prova.posicao >= 1 and w.prova.posicao <= 6, "chegou ao Portão do Fim com vaga")
	return true


func test_json_real_v2(A) -> bool:
	var M := Prova.lerMissao(REAL)
	if int(M.get("versao", 1)) < 2:
		A.log("data/missoes/m1_prova.json ainda é v1: pulado (o fixture v2 cobre)")
		return true
	var w = _mundo(A, M, 1)
	A.ok(w.prova.corredores.size() >= 10, "guerreiros montados (%d)" % w.prova.corredores.size())
	A.ok(w.prova.pedras.size() >= 4, "pedras de descanso")
	var evs: Array = A.run(w, 20.0)
	A.ok(_tem(evs, "provaInicio") and w.state == "play", "20 s sem erro")
	var w2 := _robo(A, M, 1500.0)
	A.ok(w2.prova.estado == "sucesso", "o robô chega ao fim no JSON real")
	return true
