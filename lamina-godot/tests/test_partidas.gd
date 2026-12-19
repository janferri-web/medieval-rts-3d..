# Partidas completas jogadas pelos robôs, comparadas no nível dos resultados com a simulação JS
# (tests/esperado_js.json, gerado por `node lamina-godot/tools/trace-js.mjs esperado`):
# quem vence, duração e contagens parecidas; na jornada, os 12 encontros, os 12 locais e as técnicas.
# Divergências pequenas de ponto flutuante são aceitas (tolerâncias abaixo).
extends RefCounted

const Sim = preload("res://sim/sim.gd")
const Bot = preload("res://sim/bot.gd")
const BotJ = preload("res://sim/jornada/bot_jornada.gd")
const Regiao = preload("res://sim/regiao.gd")

const CONTA := ["hit", "hurt", "parry", "block", "death", "finisher", "postureBreak", "dodge", "perfectDodge", "wave", "riposte"]
## tolerância relativa da duração e das contagens grandes
const TOL_T := 0.3
const TOL_N := 0.35


func _esperado(cena: String, seed: int):
	var J = JSON.parse_string(FileAccess.get_file_as_string("res://tests/esperado_js.json"))
	for c in J.cenas:
		if c.cena == cena and int(c.seed) == seed:
			return c
	return null


func _resumo(w, n: int, ev: Dictionary) -> Dictionary:
	var vivos := 0
	for a in w.actors:
		if a.team == "enemy" and a.alive:
			vivos += 1
	var out := {"passos": n, "t": snappedf(w.t, 0.01), "estado": w.state, "hp": snappedf(w.player.hp, 0.1), "vivo": w.player.alive, "inimigosVivos": vivos}
	for k in CONTA:
		out[k] = ev.get(k, 0)
	return out


func _rodar_combate(A, cena: String, seed: int) -> Dictionary:
	var sim = A.sim
	var waves = {"nevoa": sim.NEVOA_WAVES, "dunas": sim.DUNAS_WAVES, "general": sim.GENERAL_WAVES}.get(cena)
	var opts := {"seed": seed}
	if waves != null:
		opts.waves = waves
	var w = sim.createWorld(opts)
	var b = Bot.new()
	var secs := 120.0 if cena == "arena" else 300.0
	var ev := {}
	var n := 0
	for i in int(round(secs * 60.0)):
		sim.step(w, A.DT, b.jogar(w))
		n += 1
		for e in w.events:
			ev[e.type] = ev.get(e.type, 0) + 1
		if w.state != "play":
			break
	return _resumo(w, n, ev)


func _comparar(A, r: Dictionary, e: Dictionary, nome: String) -> void:
	A.log("%s  GD: t=%.2f estado=%s hp=%s hit=%d hurt=%d parry=%d death=%d" % [nome, r.t, r.estado, r.hp, r.hit, r.hurt, r.parry, r.death])
	A.log("%s  JS: t=%.2f estado=%s hp=%s hit=%d hurt=%d parry=%d death=%d" % [nome, e.t, e.estado, e.hp, int(e.hit), int(e.hurt), int(e.parry), int(e.death)])
	var igual: bool = int(e.passos) == r.passos
	for k in CONTA:
		igual = igual and int(e[k]) == r[k]
	A.log("%s  %s" % [nome, "idêntico ao JS" if igual else "diverge do JS (tolerado)"])
	A.ok(r.estado == e.estado, "%s: mesmo resultado (%s × %s)" % [nome, r.estado, e.estado])
	A.ok(r.vivo == e.vivo, "%s: jogador vivo igual" % nome)
	A.ok(absf(r.t - e.t) <= TOL_T * e.t + 2.0, "%s: duração parecida (%.1f × %.1f s)" % [nome, r.t, e.t])
	for k in ["hit", "death"]:
		A.ok(absf(r[k] - e[k]) <= TOL_N * e[k] + 3.0, "%s: %s parecido (%d × %d)" % [nome, k, r[k], int(e[k])])


func test_arena_robo_seed1(A) -> bool:
	_comparar(A, _rodar_combate(A, "arena", 1), _esperado("arena", 1), "arena#1")
	return true


func test_arena_robo_seed2(A) -> bool:
	_comparar(A, _rodar_combate(A, "arena", 2), _esperado("arena", 2), "arena#2")
	return true


func test_chefe_nevoa(A) -> bool:
	var r := _rodar_combate(A, "nevoa", 1)
	_comparar(A, r, _esperado("nevoa", 1), "névoa")
	A.ok(r.estado == "win", "o robô vence o Espadachim da Névoa")
	return true


func test_chefe_dunas(A) -> bool:
	var r := _rodar_combate(A, "dunas", 1)
	_comparar(A, r, _esperado("dunas", 1), "dunas")
	A.ok(r.estado == "win", "o robô vence o Guardião das Dunas")
	return true


func test_chefe_general(A) -> bool:
	var r := _rodar_combate(A, "general", 1)
	_comparar(A, r, _esperado("general", 1), "general")
	A.ok(r.estado == "win", "o robô vence o General Silencioso")
	return true


func _jornada(A, seed: int, motor: String = "gd") -> void:
	var sim = A.sim
	var R = Regiao.carregar("res://data/floresta-node", motor == "gd")
	if motor != "gd":
		R.nav = preload("res://sim/jornada/navegacao.gd").new(R.terreno, {"motor": motor})
	var w = sim.createWorld({"seed": seed, "jornada": R})
	var b = BotJ.new(w, sim)
	var J = w.jornada
	var ev := {}
	var n := 0
	var fim := false
	var t0 := Time.get_ticks_msec()
	for i in 1200 * 60:
		sim.step(w, A.DT, b.passo())
		n += 1
		for e in w.events:
			ev[e.type] = ev.get(e.type, 0) + 1
		for it in J.itens:
			if it.id == "rec_dojo" and it.pego:
				fim = true
		if fim:
			break
	var ms := Time.get_ticks_msec() - t0
	var r := _resumo(w, n, ev)
	var venc := 0
	for E in J.encontros:
		if E.vencido:
			venc += 1
	A.log("[%s] " % motor)
	A.log("jornada#%d: %d passos em %d ms (%.0f passos/s), vencidos %d/%d, locais %d, técnicas %d, mortes %d" % [seed, n, ms, n * 1000.0 / maxf(1.0, ms), venc, J.encontros.size(), J.descobertos.size(), w.player.inv.tecnicas.size(), J.mortes])
	var e = _esperado("jornada", seed)
	_comparar(A, r, e, "jornada#%d" % seed)
	A.ok(venc == J.encontros.size() and venc == 12, "todos os 12 encontros vencidos")
	A.ok(fim, "pegou a recompensa do dojo")
	A.ok(J.descobertos.size() == 12, "descobriu os 12 locais")
	A.ok(w.player.inv.tecnicas.size() >= 5, "aprendeu as técnicas")
	A.ok(b.st.falhas.is_empty(), "o robô não desistiu de nenhum objetivo: " + str(b.st.falhas))


func test_jornada_robo_seed2(A) -> bool:
	_jornada(A, 2)
	return true


func test_jornada_robo_seed5(A) -> bool:
	_jornada(A, 5)
	return true


func test_jornada_robo_seed2_astar(A) -> bool:
	_jornada(A, 2, "astar")
	return true
