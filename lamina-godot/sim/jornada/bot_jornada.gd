# Robô que atravessa a região (porte de coroas/src/lamina/jornada/botJornada.js): segue uma rota de
# objetivos (ir, pegar, luta, descansar, equipar), anda pelo caminho da grade de navegação, luta com o
# robô de combate (sim/bot.gd) contra quem acordou, defende flechas e kunai, esquiva a lâmina fantasma
# e o golpe no chão, cura com ervas.
#
#   var b = preload("res://sim/jornada/bot_jornada.gd").new(w, sim)       # rota padrão da floresta
#   sim.step(w, 1.0 / 60.0, b.passo())
extends RefCounted

const U = preload("res://sim/util.gd")
const Bot = preload("res://sim/bot.gd")

var w
var sim
var rota: Array
var J
var combate = Bot.new()
var st := {"i": 0, "path": null, "pi": 0, "pathT": -9.0, "goalKey": "", "stuckT": 0, "lx": 0.0, "lz": 0.0, "blockHeld": false, "toggle": 0, "log": [], "objetivoT": 0.0, "falhas": []}
## Callable(String) opcional para acompanhar o robô.
var log_fn = null


## Rota padrão da Floresta dos Antigos: todos os encontros, itens importantes e santuários.
static func rotaFloresta() -> Array:
	var R := []
	var passos := [
		["pegar", "ervasEntrada"], ["luta", "lobosCedros"], ["luta", "ronin"], ["pegar", "rec_ronin"], ["equipar", "salgueiro"],
		["pegar", "ervasPonte"], ["descansar", "santuarioPonte"], ["luta", "riacho"], ["luta", "templo"], ["pegar", "rec_templo"],
		["pegar", "raiz"], ["descansar", "santuarioClareira"], ["luta", "clareira"], ["luta", "bambu"], ["pegar", "redemoinho"],
		["pegar", "ervasBambu"], ["pegar", "manto"], ["luta", "gruta"], ["pegar", "rec_gruta"], ["descansar", "santuarioAldeia"],
		["luta", "aldeia"], ["pegar", "wakizashiAldeia"], ["pegar", "moedas1"], ["luta", "acampamentoFora"], ["luta", "acampamento"],
		["pegar", "rec_acampamento"], ["pegar", "couro"], ["pegar", "falcao"], ["descansar", "santuarioEscadaria"], ["luta", "escadaria"],
		["pegar", "ervasEscadaria"], ["descansar", "santuarioDojo"], ["luta", "dojo"], ["pegar", "rec_dojo"],
	]
	for q in passos:
		R.append({"tipo": q[0], "id": q[1]})
	return R


## Rota da Prova (sim/jornada/prova.gd, Missão 1 «A Mata Sem Volta»): acender as Pedras de Descanso na
## ordem do arquivo (qualquer ordem vale; a do arquivo segue a trilha) e tocar o Portão do Fim, lutando
## com quem barrar o caminho. Uso: BotJornada.new(w, sim, BotJornada.rotaProva(w.prova)).
static func rotaProva(P) -> Array:
	var R := []
	for m in P.get("marcos", []):
		R.append({"tipo": "marco", "id": m.id})
	for pd in P.get("pedras", []):
		R.append({"tipo": "pedra", "id": pd.id})
	R.append({"tipo": "fim", "id": "fim"})
	return R


func _init(mundo, simulacao, r = null) -> void:
	w = mundo
	sim = simulacao
	rota = r if r != null else rotaFloresta()
	J = w.jornada


func say(s: String) -> void:
	var linha := "[%.1f] %s" % [w.t, s]
	st.log.append(linha)
	if log_fn is Callable:
		log_fn.call(linha)


func _with(inp: Dictionary, o: Dictionary) -> Dictionary:
	for k in o:
		inp[k] = o[k]
	return inp


func alvoDo(g):
	match g.tipo:
		"ir":
			return [g.x, g.z]
		"marco":
			for m in w.prova.marcos:
				if m.id == g.id:
					return "feito" if m.aceso else [m.x, m.z]
			return null
		"pedra":
			for pd in w.prova.pedras:
				if pd.id == g.id:
					return "feito" if pd.acesa else [pd.x, pd.z]
			return null
		"sino", "fim":
			var P = w.prova
			return "feito" if P.classificacao.has("haruki") else [P.fim.x, P.fim.z]
		"pegar":
			for it in J.itens:
				if it.id == g.id:
					return "feito" if it.pego else [it.x, it.z]
			return null
		"descansar":
			for s in J.santuarios:
				if s.id == g.id:
					var r: float = s.get("rot", 0.0)
					return [s.x + sin(r) * 1.4, s.z + cos(r) * 1.4]
			return null
		"luta":
			var E = null
			for k in J.encontros:
				if k.def.id == g.id:
					E = k
					break
			if E == null:
				return null
			if E.vencido:
				return "feito"
			var p = w.player
			var best = null
			var bd := INF
			for a in w.actors:
				if a.get("enc") != g.id or not a.alive:
					continue
				var d := U.hypot(a.x - p.x, a.z - p.z)
				if d < bd:
					bd = d
					best = a
			return [best.x, best.z] if best != null else [E.def.x, E.def.z]
	return null


func defesaProjeteis(p, inp: Dictionary):
	for pr in J.projeteis:
		var dx: float = p.x - pr.x
		var dz: float = p.z - pr.z
		var d := U.hypot(dx, dz)
		if d > 9.0 or pr.passou:
			continue
		var vind := (dx * sin(pr.yaw) + dz * cos(pr.yaw)) / (d if d != 0.0 else 1.0)
		if vind < 0.75:
			continue
		var tti: float = d / pr.vel
		if pr.red:
			if tti < 0.22 and p.state != "dodge":
				return _with(inp, {"dodge": true, "mx": cos(pr.yaw), "mz": -sin(pr.yaw)})
		elif tti < 0.3:
			var first: bool = not st.blockHeld
			st.blockHeld = true
			return _with(inp, {"block": true, "blockPressed": first, "mx": -dx / d * 0.01, "mz": -dz / d * 0.01})
	return null


func perigoArea(p, inp: Dictionary):
	for e in w.actors:
		if not e.alive or e.team != "enemy":
			continue
		if e.state == "golpeChao" and e.F.get("golpeChao") != null:
			var G = e.F.golpeChao
			var cx: float = e.x + sin(e.yaw) * G.frente
			var cz: float = e.z + cos(e.yaw) * G.frente
			var d := U.hypot(p.x - cx, p.z - cz)
			var l := d if d != 0.0 else 1.0
			if d < G.raio + 1.2 and G.mira - e.st < 0.32 and p.state != "dodge":
				return _with(inp, {"dodge": true, "mx": (p.x - cx) / l, "mz": (p.z - cz) / l})
			if d < G.raio + 2.0:
				return _with(inp, {"mx": (p.x - cx) / l, "mz": (p.z - cz) / l, "sprint": true})
	return null


## Uma entrada por quadro.
func passo() -> Dictionary:
	var p = w.player
	var inp: Dictionary = sim.emptyInput()
	if not p.alive:
		return inp
	st.toggle += 1
	var perto := []
	for a in w.actors:
		if a.team == "enemy" and a.alive and not a.get("dormente") and not a.get("voltando") and not a.get("hidden") and not a.get("separado") \
				and U.hypot(a.x - p.x, a.z - p.z) < (26.0 if a.F.get("tiro") else 15.0) \
				and (a.get("corrida") == null or a.corrida.duelo):
			# na prova, corredor que só passa correndo (ou briga com outro) não é alvo
			perto.append(a)
	var prj = defesaProjeteis(p, inp)
	if prj != null:
		return prj
	var area = perigoArea(p, inp)
	if area != null:
		return area
	if st.blockHeld:
		var atacando := false
		for e in perto:
			if e.state == "attack":
				atacando = true
				break
		if not atacando:
			st.blockHeld = false
	if not perto.is_empty():
		st.objetivoT = 0.0
		return combate.jogar(w, perto)
	if p.hp < p.maxHp * 0.55 and (p.focus >= 1.0 or p.inv.ervas > 0) and p.state != "heal" and st.toggle % 20 == 0:
		return _with(inp, {"heal": true})

	var g = rota[st.i] if st.i < rota.size() else null
	while g != null:
		if g.tipo == "equipar":
			var tem := false
			for k in p.inv.itens:
				if k.id == g.id:
					tem = true
					break
			if tem and sim.equiparItem(w, g.id):
				say("equipou " + g.id)
			else:
				say("não tem para equipar: " + g.id)
			st.i += 1
			g = rota[st.i] if st.i < rota.size() else null
			continue
		var a = alvoDo(g)
		if (a is String and a == "feito") or (g.tipo == "descansar" and g.get("feito")):
			say("ok %s %s" % [g.tipo, g.get("id", "")])
			st.i += 1
			st.path = null
			st.objetivoT = 0.0
			g = rota[st.i] if st.i < rota.size() else null
			continue
		if a == null:
			say("objetivo inválido " + str(g))
			st.falhas.append(g)
			st.i += 1
			g = rota[st.i] if st.i < rota.size() else null
			continue
		break
	if g == null:
		return inp
	st.objetivoT += 1.0 / 60.0
	if st.objetivoT > 150.0:
		say("desistiu de " + str(g.get("id", g.tipo)))
		st.falhas.append(g)
		st.i += 1
		st.objetivoT = 0.0
		return inp
	var alvo: Array = alvoDo(g)
	var tx: float = alvo[0]
	var tz: float = alvo[1]
	var dGoal := U.hypot(tx - p.x, tz - p.z)
	if (g.tipo == "marco" or g.tipo == "sino" or g.tipo == "pedra" or g.tipo == "fim") and w.prova.perto != null and w.prova.perto.id == g.id and dGoal < 2.0:
		if st.toggle % 10 == 0:
			return _with(inp, {"interact": true})
		return inp
	if (g.tipo == "pegar" and dGoal < 1.2) or (g.tipo == "descansar" and dGoal < 1.0):
		if J.prompt != null and not J.prompt.bloqueado and st.toggle % 10 == 0:
			if g.tipo == "descansar":
				g.feito = true
			return _with(inp, {"interact": true})
		return inp
	var key: String = g.tipo + str(g.get("id", "")) + str(int(U.jsround(tx / 3.0))) + "," + str(int(U.jsround(tz / 3.0)))
	if st.path == null or st.goalKey != key or w.t - st.pathT > 4.0:
		st.path = J.nav.caminho(p.x, p.z, tx, tz)
		st.pi = 0
		st.pathT = w.t
		st.goalKey = key
		if st.path == null:
			st.path = [[tx, tz]]
			if st.toggle % 120 == 0:
				say("sem caminho para %s (%.0f,%.0f)" % [g.get("id", ""), tx, tz])
	var wx: float = st.path[st.pi][0]
	var wz: float = st.path[st.pi][1]
	while st.pi < st.path.size() - 1 and U.hypot(wx - p.x, wz - p.z) < 0.8:
		st.pi += 1
		wx = st.path[st.pi][0]
		wz = st.path[st.pi][1]
	var l := U.hypot(wx - p.x, wz - p.z)
	if l == 0.0:
		l = 1.0
	if st.toggle % 60 == 0:
		var mv := U.hypot(p.x - st.lx, p.z - st.lz)
		st.lx = p.x
		st.lz = p.z
		if mv < 0.5:
			st.stuckT += 1
			st.path = null
			if st.stuckT > 2:
				return _with(inp, {"jump": true, "mx": (wx - p.x) / l, "mz": (wz - p.z) / l})
		else:
			st.stuckT = 0
	var sprint: bool = dGoal > 10.0 and p.get("stamina", 0.0) > 30.0
	return _with(inp, {"mx": (wx - p.x) / l, "mz": (wz - p.z) / l, "sprint": sprint})
