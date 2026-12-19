# Robô da Missão 1 sem tela (QA): roda a prova com o JSON real (data/missoes/m1_prova.json) em várias
# sementes e mede o que o diretor pediu: tempo até a Torre Final, mortes por partida, quantos retornos à
# Pedra e travamentos (softlock: o herói vivo parado por muito tempo, ou morte sem volta à Pedra).
# Não mede colocação (a M1 é «sem pressa»).
#   godot --headless --path lamina-godot -s tools/qa/robo_prova.gd -- sementes=1,2,3 max=1800 saida=x.json
extends SceneTree

const Sim = preload("res://sim/sim.gd")
const Prova = preload("res://sim/jornada/prova.gd")
const BotJ = preload("res://sim/jornada/bot_jornada.gd")
const REAL := "res://data/missoes/m1_prova.json"
const DT := 1.0 / 60.0
## DoD S3 (production/direcao/missao1-pronto.md): parado > JANELA s fora de luta = suspeita de trava.
## «fora de luta»: nenhum inimigo vivo a < RAIO_LUTA m. Amostra a cada 1 s.
const JANELA := 10.0
const DESLOC := 1.5
const RAIO_LUTA := 15.0

func _init() -> void:
	var sementes := [1, 2, 3, 4, 5]
	var maxs := 1800.0
	var saida := ""
	for a in OS.get_cmdline_user_args():
		var kv: PackedStringArray = a.split("=", true, 1)
		if kv.size() != 2:
			continue
		match kv[0]:
			"sementes":
				sementes = []
				for s in kv[1].split(","):
					sementes.append(int(s))
			"max": maxs = float(kv[1])
			"saida": saida = kv[1]
	var M := Prova.lerMissao(REAL)
	var runs := []
	for s in sementes:
		runs.append(_rodar(M, int(s), maxs))
		print("QA-ROBO ", JSON.stringify(runs[-1]))
	var ok := 0
	var mortes := 0
	var trav := 0
	var tempos := []
	for r in runs:
		ok += 1 if r.chegou else 0
		mortes += int(r.mortes)
		trav += r.parados.size() + int(r.morte_sem_retorno)
		tempos.append(r.t_torre_s if r.chegou else -1.0)
	var res := {"data": Time.get_datetime_string_from_system(), "missao": str(M.get("id", "?")), "versao": M.get("versao", 1),
		"semPressa": bool(M.get("semPressa", false)), "regiao": str(M.get("regiao", "?")), "partidas": runs,
		"resumo": {"chegaram": ok, "de": runs.size(), "mortes_media": float(mortes) / maxf(1, runs.size()), "suspeitas_softlock": trav, "t_torre_s": tempos}}
	if saida != "":
		DirAccess.make_dir_recursive_absolute(saida.get_base_dir())
		var f := FileAccess.open(saida, FileAccess.WRITE)
		f.store_string(JSON.stringify(res, "  "))
		f.close()
	print("QA-ROBO-RESUMO ", JSON.stringify(res.resumo))
	quit(0)

func _em_luta(w, q: Vector2) -> bool:
	for a in w.actors:
		if a.team != "player" and a.get("alive", true) and float(a.get("hp", 1.0)) > 0.0:
			if absf(a.x - q.x) < RAIO_LUTA and absf(a.z - q.y) < RAIO_LUTA and Vector2(a.x, a.z).distance_to(q) < RAIO_LUTA:
				return true
	return false

func _rodar(M: Dictionary, semente: int, maxs: float) -> Dictionary:
	var sim = Sim.new()
	var t0 := Time.get_ticks_msec()
	var w = Prova.criarMundo(sim, null, M, {"seed": semente, "difficulty": "normal", "regiaoReserva": "floresta"})
	var b = BotJ.new(w, sim, BotJ.rotaProva(w.prova))
	var p: Dictionary = w.player
	var ref := Vector2(p.x, p.z)
	var ref_t := 0.0
	var parados := []
	var retornos := 0
	var morte_t := -1.0
	var morte_sem_retorno := 0
	var presos := 0
	var enfeit := 0
	var dist := 0.0
	var ult := Vector2(p.x, p.z)
	var chegou_t := -1.0
	var parado_reg := false
	var parado_s := 0.0
	for i in int(maxs / DT):
		sim.step(w, DT, b.passo())
		for e in w.events:
			match str(e.type):
				"morte": morte_t = w.t
				"provaRetorno":
					retornos += 1
					morte_t = -1.0
				"preso": presos += 1
				"enfeiticada": enfeit += 1
		var q := Vector2(p.x, p.z)
		dist += minf(q.distance_to(ult), 5.0)
		ult = q
		if morte_t >= 0.0 and w.t - morte_t > 12.0:
			morte_sem_retorno += 1
			morte_t = -1.0
		if i % 60 == 0:
			var luta := _em_luta(w, q)
			if not p.alive or luta or q.distance_to(ref) > DESLOC:
				ref = q
				ref_t = w.t
				parado_reg = false
			elif w.t - ref_t > JANELA and not parado_reg:
				parado_reg = true
				parados.append({"t": snappedf(w.t, 0.1), "x": snappedf(q.x, 0.1), "z": snappedf(q.y, 0.1), "estado": str(p.state)})
			if parado_reg:
				parado_s += 1.0
		if w.prova.estado == "sucesso":
			chegou_t = w.t
			break
	return {"semente": semente, "chegou": chegou_t >= 0.0, "t_torre_s": snappedf(chegou_t, 0.1), "t_jogo_s": snappedf(w.t, 0.1),
		"estado_prova": str(w.prova.estado), "mortes": int(w.jornada.mortes), "retornos_pedra": retornos, "morte_sem_retorno": morte_sem_retorno,
		"parados": parados, "parado_total_s": parado_s, "presos_rede_teia": presos, "enfeiticadas": enfeit, "distancia_m": snappedf(dist, 1.0),
		"hp_final": snappedf(float(p.hp), 0.1), "eliminados": w.prova.eliminados.size(), "ms_cpu": Time.get_ticks_msec() - t0}
