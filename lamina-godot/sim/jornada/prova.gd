# Missão 1, «A Mata Sem Volta» (design/missao1/BRIEF.md v2): a prova de sobrevivência num labirinto,
# lida de data/missoes/m1_prova.json (formato v2 no BRIEF §7). A simulação manda e a cena desenha: a
# cena só lê w.prova e os eventos, e manda o botão Usar como `input.usar` (ou `interact`).
#
#   const Prova = preload("res://sim/jornada/prova.gd")
#   var M = Prova.lerMissao("res://data/missoes/m1_prova.json")
#   var w = Prova.criarMundo(sim, null, M, {"seed": 1})   # R = null: carrega data/<M.regiao> (Regiao.porNome)
#   sim.step(w, 1.0 / 60.0, input)                         # o passo da prova roda dentro de sim.step
#
# w.prova (só leitura para a cena):
#   estado "correndo" | "sucesso" | "falha" (a falha volta a "correndo" depois de tun.falha.espera s)
#   semPressa (bool do JSON da missão: sem falha por vagas; só a morte faz voltar à pedra)
#   vagas, vagasRestantes, classificacao [pid] (ordem de chegada; "haruki" = o herói), posicao (de Haruki;
#   0 = ainda não), fim {x, z, r} (Portão do Fim), pedras [{id, x, z, r, acesa}], ultimaPedra (id | null),
#   eliminados [pid], corredores {pid: actor id}, perto {tipo: "pedra"|"fim", id} | null (botão Usar),
#   presoT (s preso na rede/teia), falhas, perigos [{tipo, def, armado, ativo, px/pz/fase (tora),
#   celulas (capim)}], enfeiticadas (do JSON), nos/adj (grafo), t (relógio da prova).
# Eventos (sem texto):
#   provaInicio (cartão de título) · tocarPedra {id, nova} · enfeiticada {id, de, para} (fade de névoa)
#   provaVaga {id, posicao, x, z, haruki} (apaga uma pena) · provaFim {sucesso, posicao} (cartão de resultado)
#   provaFalha {falhas} · provaRetorno {x, z, pedra} · provaEliminado {id, como: rendeu|fugiu|morreu, motivo}
#   provaDuelo {id} · impasse {id, dur} · provaRixa {a, b} · rixaGolpe {who, alvo, dmg} · embate {id, vivo}
#   embateCancelado {id} · embateFim {id} · provaMarcoRival (só com marcos v1)
#   perigos: perigoFio, perigoEstacas, perigoRede, perigoTora, perigoAviso (pedras), perigoEnxame {ativo},
#   perigoFogo {x, z}, perigoVeneno, preso {por: rede|teia, dur}
#   criaturas: investidaAviso / investidaBate {tipo: javali|centopeia}, rugido, atordoado, aranhaDesce,
#   poisoned, poisonTick; projéteis novos: "teia", "pedra", "bomba".
extends RefCounted

const U = preload("res://sim/util.gd")
const Mundo = preload("res://sim/jornada/mundo.gd")
const Nav = preload("res://sim/jornada/navegacao.gd")
const Terreno = preload("res://sim/jornada/terreno.gd")
const CP = preload("res://sim/jornada/cerebros_prova.gd")
const Regiao = preload("res://sim/regiao.gd")

## Valores da prova. O JSON sobrepõe qualquer um em `tuning` (mesmas chaves; dicionários se fundem).
const TUNING := {
	"navMotor": "astar",
	"velBase": 4.2, # m/s do corredor com ritmo 1 (BRIEF §6: t = comprimento / (velBase × ritmo) + paradas)
	"abstrato": 40.0, # além disto de Haruki, o corredor é só um ponto na rota (missao.md §2.4): Android leve
	# tempoMarco = paradaMarco do JSON; lance = fração da `run` do modelo para alcançar o ponto da agenda
	"corrida": {"tempoMarco": 1.0, "chegou": 1.2, "acel": 16.0, "lance": 1.0},
	"duelo": {
		"raio": 8.0, "raioFim": 30.0, "raioPosto": 12.0, "preparo": 0.6, "maxJuntos": 2,
		# R4 (design/gdd/sensacao-combate.md §9): rajada e impasse dos duelistas (rivais nomeados)
		"impasse": {"golpes": [2, 4], "pausa": [1.8, 3.0], "vel": 0.9, "anel": 4.5, "apara": 0.6, "fecha": 2.5, "abre": 0.5},
	},
	"encontro": {"raio": 14.0}, # encontroRival: Haruki a menos disto de um rival nomeado (uma vez por rival)
	"rixa": {"chance": 0.0, "raio": 3.0, "intervalo": 0.5, "golpe": [0.7, 1.2], "danoK": 0.8, "distancia": 1.6},
	# falha (missao.md §2.5): volta ao instantâneo do último marco + folga por falha (regras.falha do JSON)
	"falha": {"espera": 2.5, "folgaPorFalha": 30.0, "folgaMax": 90.0},
	# embates fixos (missao.md §2.4.2): vivo se Haruki está a ≤ vivoSeAproxima m; com monstro ou
	# infiltrado num dos lados, o resultado do JSON vale `atrasoVivo` s depois de acordá-los
	"embate": {"vivoSeAproxima": 30.0, "atrasoVivo": 8.0},
	# Jun, plano B (missao.md §2.4.3): espera no santuário e toca o sino `tocaDepois` s depois de Haruki
	"jun": {"planoB": "santuarioDojo", "afasta": 2.0, "tocaDepois": 1.0},
	"lobo": {"anel": 3.6, "gira": 0.35, "intervalo": [0.9, 1.8], "cd": [1.6, 3.0], "recuo": 0.7, "recuoVel": 0.8},
	"javali": {"aviso": 0.9, "trava": 0.25, "vel": 12.0, "distancia": 18.0, "dist": [5.0, 16.0], "cd": [3.5, 5.5], "cdInicial": [1.0, 2.0],
		"dano": 30.0, "alcance": 0.3, "frente": 0.35, "atordoa": 2.6, "posturaBate": 0.35, "perto": 2.4, "cdAtaque": 1.2},
	"urso": {"raio": 4.5, "impacto": 0.7, "dur": 1.4, "atordoa": 1.2, "cd": [6.0, 9.0], "cdInicial": [2.0, 4.0]},
	"cobra": {"raioEnc": 4.0, "veneno": {"dur": 6.0, "dps": 2.5}},
	# Aranha da Névoa: dorme nas copas (escondida), desce e atira teia que prende `prende` s
	"aranha": {"raioEnc": 7.0, "cai": 5.0, "desce": 0.8, "mira": 0.6, "cd": [3.5, 5.5], "dist": [3.0, 11.0], "vel": 16.0, "dano": 4.0, "alcance": 14.0, "prende": 1.5},
	# Centopeia Gigante (chefe da missão): investida em curva (gira `curva` rad/s atrás do herói)
	"centopeia": {"aviso": 1.0, "trava": 0.2, "vel": 11.0, "curva": 0.9, "distancia": 24.0, "dist": [6.0, 20.0], "cd": [4.0, 6.0], "cdInicial": [1.5, 2.5],
		"dano": 34.0, "alcance": 0.4, "frente": 0.4, "atordoa": 2.2, "posturaBate": 0.25, "perto": 3.2, "cdAtaque": 1.0},
	"pedra": {"r": 3.0},
	"enfeiticada": {"pausa": 1.5},
	"monstros": {"raioEnc": 16.0, "espaco": 1.6},
	"morto": {"raio": 9.0, "raioCaca": 20.0, "agarraPrende": 1.0},
	"infiltrados": {"raioEnc": 12.0},
	"perigos": {
		"fioSino": {"len": 6.0, "largura": 0.35},
		"estacas": {"r": 1.4, "dano": 34.0},
		"rede": {"r": 1.3, "prende": 2.0},
		"tora": {"amp": 3.0, "periodo": 2.6, "r": 0.7, "dano": 28.0, "cd": 1.0},
		"pedras": {"r": 14.0, "aviso": 1.2, "cd": [3.0, 5.0], "vel": 9.0, "dano": 26.0, "largura": 0.8, "alcance": 40.0, "dist": 18.0},
		"lamacal": {"r": 5.0, "vel": 0.5},
		"vespeiro": {"r": 1.6, "raio": 9.0, "dps": 7.0, "rearma": 12.0},
		"nevoaVeneno": {"r": 10.0, "dur": 4.0, "dps": 1.5},
		"capim": {"r": 8.0, "celula": 2.0, "espalha": 1.4, "chance": 0.55, "dura": 7.0, "dps": 9.0},
	},
}

const LIVRE := {"idle": true, "move": true, "block": true}


# ------------------------------------------------------------------------------- montagem
## Lê o JSON da missão (Dictionary; vazio se não existir).
static func lerMissao(caminho: String) -> Dictionary:
	if not FileAccess.file_exists(caminho):
		return {}
	var d = JSON.parse_string(FileAccess.get_file_as_string(caminho))
	return d if d is Dictionary else {}


static func _fundir(base: Dictionary, por: Dictionary) -> Dictionary:
	var out := base.duplicate(true)
	for k in por:
		if out.get(k) is Dictionary and por[k] is Dictionary:
			out[k] = _fundir(out[k], por[k])
		else:
			out[k] = por[k]
	return out


## TUNING + `tuning` do JSON + os campos de raiz que o desenho usa (velBase, paradaMarco).
static func _tuning(M: Dictionary) -> Dictionary:
	var tun := _fundir(TUNING, M.get("tuning", {}))
	if M.has("velBase"):
		tun.velBase = float(M.velBase)
	if M.has("paradaMarco"):
		tun.corrida.tempoMarco = float(M.paradaMarco)
	return tun


## Cria o mundo da jornada na região `R` com a prova `M` montada. opts: seed, difficulty,
## manterEncontros (padrão false: os encontros da região saem; ficam os monstros e infiltrados da prova).
static func criarMundo(api, R, M: Dictionary, opts: Dictionary = {}) -> Dictionary:
	var tun := _tuning(M)
	if R == null:
		# a região do JSON (`regiao`, ex. "mata_sem_volta"); opts.regiaoReserva se ela ainda não existir
		R = Regiao.porNome(M.get("regiao", "floresta"), opts.get("regiaoReserva", ""))
	for k in CP.MONSTROS:
		if not api.FOES.has(k):
			api.FOES[k] = CP.MONSTROS[k].duplicate(true)
	if R.get("nav") == null:
		R.nav = Nav.new(R.terreno, {"motor": tun.navMotor})
	var R2: Dictionary = R.duplicate()
	R2.encontros = (R.encontros.duplicate() if opts.get("manterEncontros", false) else []) + _encontros(M, tun)
	var w: Dictionary = api.createWorld({"seed": opts.get("seed", 1), "difficulty": opts.get("difficulty", "normal"), "jornada": R2})
	iniciar(w, M, api, tun)
	return w


## Embate v2 {t, no, a, b, vence: "a"|"b"} → o formato interno {id, t, x, z, lados, morrem}. O v1 passa direto.
static func _embateV2(P, e: Dictionary, i: int) -> Dictionary:
	if e.has("lados"):
		return e
	var q: Array = P.nos.get(e.get("no", ""), [e.get("x", 0.0), e.get("z", 0.0)])
	var A: Array = e.a if e.a is Array else [e.a]
	var B: Array = e.b if e.b is Array else [e.b]
	return {"id": e.get("id", "E%d" % (i + 1)), "t": e.t, "x": q[0], "z": q[1], "lados": [A, B], "morrem": B if e.get("vence", "a") == "a" else A}


## Caminho de navegação entre dois nós vizinhos do grafo (guardado). Sem caminho: a linha reta.
static func _trecho(w, a: String, b: String) -> Array:
	var P = w.prova
	var k := a + ">" + b
	if P.caminhos.has(k):
		return P.caminhos[k]
	var A: Array = P.nos[a]
	var B: Array = P.nos[b]
	var c = w.jornada.nav.caminho(A[0], A[1], B[0], B[1])
	var pts: Array = c if c != null and not c.is_empty() else [B]
	P.caminhos[k] = pts
	return pts


## Monstros e infiltrados viram encontros da jornada (dormem, acordam em grupo, desistem, repõem).
static func _encontros(M: Dictionary, tun: Dictionary) -> Array:
	var out := []
	for g in M.get("criaturas", []) + M.get("monstros", []):
		var n := int(g.get("n", 1))
		var r: float = g.get("r", tun.cobra.raioEnc if g.tipo == "cobra" else tun.monstros.raioEnc)
		if g.has("pontos"):
			# espalhados (víboras no capim): um encontro por ponto, cada um acorda sozinho
			var k := 0
			for q in g.pontos:
				out.append({"id": "%s#%d" % [g.id, k], "grupo": g.id, "x": q[0], "z": q[1], "r": r, "inimigos": [[g.tipo, 0.0, 0.0]], "prova": "monstro"})
				k += 1
			continue
		var enc := {"id": g.id, "x": g.x, "z": g.z, "r": r, "nome": g.get("nome"), "inimigos": _roda(g.tipo, n, tun.monstros.espaco), "prova": "monstro"}
		if g.tipo == "morto":
			# guardiões: o posto é o centro; acordam a r (9 m) e desistem a raioCaca (20 m) do posto
			var po = g.get("posto", {})
			enc.x = float(po.get("x", g.x))
			enc.z = float(po.get("z", g.z))
			enc.r = float(g.get("r", tun.morto.raio))
			enc.raioCaca = float(g.get("raioCaca", tun.morto.raioCaca))
			enc.tipo = "morto"
			var pyaw := float(po.get("yaw", 0.0))
			for ini in enc.inimigos:
				ini.append(pyaw)
		out.append(enc)
	for g in M.get("infiltrados", []):
		var n := int(g.get("n", 1))
		out.append({"id": g.id, "x": g.x, "z": g.z, "r": g.get("r", tun.infiltrados.raioEnc), "inimigos": _roda(g.get("modelo", "ashigaru"), n, tun.monstros.espaco), "prova": "infiltrado"})
	return out


static func _roda(tipo: String, n: int, esp: float) -> Array:
	var out := []
	for i in n:
		if n == 1:
			out.append([tipo, 0.0, 0.0])
		else:
			var a := TAU * i / n
			out.append([tipo, sin(a) * esp, cos(a) * esp])
	return out


## Monta w.prova num mundo de jornada já criado (criarMundo chama).
static func iniciar(w, M: Dictionary, api, tun = null) -> Dictionary:
	if tun == null:
		tun = _tuning(M)
	# v2 (BRIEF §7): sem marcos em ordem; Pedras de Descanso em qualquer ordem e o Portão do Fim
	var marcos := []
	var sino: Dictionary = M.get("fim", M.get("sino", {"x": 0.0, "z": 0.0, "r": 4.0}))
	var pedras := []
	for q in M.get("pedras", []):
		pedras.append({"id": q.id, "x": float(q.x), "z": float(q.z), "r": float(q.get("r", tun.pedra.r)), "acesa": false})
	var nos := {}
	var adj := {}
	for n in M.get("grafo", {}).get("nos", []):
		nos[n.id] = [float(n.x), float(n.z)]
		adj[n.id] = []
	for ar in M.get("grafo", {}).get("arestas", []):
		if adj.has(ar[0]) and adj.has(ar[1]):
			adj[ar[0]].append(ar[1])
			adj[ar[1]].append(ar[0])
	var P := {
		"def": M, "tun": tun, "estado": "correndo", "vagas": int(M.get("vagas", 6)), "vagasRestantes": int(M.get("vagas", 6)), "semPressa": bool(M.get("semPressa", false)),
		"classificacao": [], "posicao": 0, "marcos": marcos, "proximoMarco": 0, "ultimoMarco": null,
		"sino": {"x": float(sino.x), "z": float(sino.z), "r": float(sino.get("r", 4.0))},
		"eliminados": [], "corredores": {}, "tocouSino": [], "perto": null, "falhas": 0, "falhaT": -1.0,
		"snap": {}, "encontrados": {}, "rixaT": 0.0, "rixasTentadas": {}, "perigos": [], "presoT": 0.0, "t": 0.0,
		"iniciou": false, "rixaChance": float(M.get("rixa", {}).get("chance", tun.rixa.chance)),
		"acompanhantes": [], "acompanhaT": -1.0, "embates": [], "grupos": {},
		"pedras": pedras, "ultimaPedra": null, "nos": nos, "adj": adj, "caminhos": {},
		"enfeiticadas": M.get("enfeiticadas", []), "enfeiticoT": 0.0,
	}
	P.fim = P.sino
	w.prova = P
	var ini: Dictionary = M.get("inicio", {})
	if ini.has("x"):
		Mundo.teleportar(w, ini.x, ini.z, ini.get("yaw", 0.0))
	for r in M.get("rivais", []):
		var r2: Dictionary = r.duplicate()
		if M.get("regras", {}).get("rende", []).has(r.id):
			r2.rendeSe = true
		if M.get("regras", {}).get("foge", []).has(r.id):
			r2.aoPerder = "foge"
		_participante(w, r2, api, tun, true)
	for c in M.get("candidatos", []):
		_participante(w, c, api, tun, false)
	for h in M.get("obstaculos", []) + M.get("perigos", []) + M.get("zonas", []):
		var n = _normalizar(h)
		if n != null:
			P.perigos.append(_perigo(n, tun))
	var RG: Dictionary = M.get("regras", {})
	if RG.has("falha"):
		for k in ["folgaPorFalha", "folgaMax"]:
			if RG.falha.has(k):
				tun.falha[k] = float(RG.falha[k])
	if RG.has("vivoSeAproxima"):
		tun.embate.vivoSeAproxima = float(RG.vivoSeAproxima)
	if RG.get("jun", {}).has("tocaDepois"):
		tun.jun.tocaDepois = float(RG.jun.tocaDepois)
	for g in M.get("grupos", []):
		P.grupos[g.id] = g.get("membros", [])
	var ne := 0
	for e in M.get("embates", []):
		P.embates.append({"def": _embateV2(P, e, ne), "feito": false, "resolverT": -1.0})
		ne += 1
	P.snap = _foto(w)
	return P


static func _participante(w, d: Dictionary, api, tun: Dictionary, nomeado: bool) -> Dictionary:
	var P = w.prova
	var modelo: String = d.get("modelo", "bandido")
	var base = api.FOES.get(modelo)
	if base == null:
		push_warning("prova: modelo desconhecido %s (%s); usando bandido" % [modelo, d.id])
		base = api.FOES.bandido
	var F: Dictionary = base.duplicate()
	F.brainBase = base.get("brain")
	F.brain = "corredor"
	F.boss = false
	F.mini = false
	F.erase("finisherDmg")
	F.erase("reward")
	var luta: Dictionary = d.get("luta", {})
	if luta.has("vida"):
		F.hp = float(luta.vida)
	if luta.has("postura"):
		F.posture = float(luta.postura)
	F.bombas = U.truthy(d.get("bombas"))
	# rota: ponto de partida (x, z do candidato, se houver) + rota + sino
	var pts := []
	if d.has("x"):
		pts.append([float(d.x), float(d.z)])
	var rota: Array = d.get("rota", [])
	if not rota.is_empty() and rota[0] is String:
		# rota v2: lista de nós; entre nós vizinhos, o caminho da navegação (astar na grade de bloqueio)
		if not P.nos.has(rota[0]):
			push_warning("prova: nó desconhecido %s na rota de %s" % [rota[0], d.id])
		else:
			pts.append(P.nos[rota[0]].duplicate())
			for i in range(1, rota.size()):
				if not P.nos.has(rota[i]):
					push_warning("prova: nó desconhecido %s na rota de %s" % [rota[i], d.id])
					continue
				for q in _trecho(w, rota[i - 1], rota[i]):
					pts.append([float(q[0]), float(q[1])])
	else:
		for q in rota:
			pts.append([float(q[0]), float(q[1])])
	var S = P.sino
	if pts.is_empty():
		pts.append([S.x, S.z])
	if U.hypot(pts[pts.size() - 1][0] - S.x, pts[pts.size() - 1][1] - S.z) > 0.5:
		pts.append([S.x, S.z])
	if pts.size() < 2:
		pts.append(pts[0].duplicate())
	var cum := PackedFloat64Array()
	cum.resize(pts.size())
	cum[0] = 0.0
	for i in range(1, pts.size()):
		cum[i] = cum[i - 1] + U.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1])
	var C := {
		"pts": pts, "cum": cum, "L": cum[pts.size() - 1], "sM": [], "s": 0.0, "seg": 0, "marco": 0,
		"vel": float(d.get("velBase", tun.velBase)) * float(d.get("ritmo", 1.0)),
		"largada": float(d.get("largada", 0.0)), "largada0": float(d.get("largada", 0.0)), "espera": 0.0, "terminou": false,
		"abstrato": false, "duelo": false, "rixa": null, "encontra": d.get("encontraHaruki", "sempre"), # Haruki é sempre alvo, salvo "nunca"
		"pid": d.id, "postos": [], "posto": 0, "noPosto": false, "retomar": false, "desvioMarcos": [], "acompanha": false,
	}
	# onde, na rota, cada marco é tocado (projeção mais próxima, em ordem)
	var sAnt := 0.0
	for mk in P.marcos:
		var best := INF
		var bs := sAnt
		for k in pts.size() - 1:
			var sp: float = CP.projetar(C, k, mk.x, mk.z)
			if sp < sAnt:
				continue
			var q := CP.pontoEm(C, sp)
			var dd := U.hypot(q[0] - mk.x, q[1] - mk.z)
			if dd < best:
				best = dd
				bs = sp
		C.desvioMarcos.append(best) # quanto a rota passa longe do marco (o toque é pelo progresso)
		C.sM.append(bs)
		sAnt = bs
	# postos (F1: espera até `ate`), na ordem da rota
	sAnt = 0.0
	for po in d.get("postos", []):
		var bs := sAnt
		var best := INF
		for k in pts.size() - 1:
			var sp: float = CP.projetar(C, k, po.x, po.z)
			if sp < sAnt:
				continue
			var q := CP.pontoEm(C, sp)
			var dd := U.hypot(q[0] - po.x, q[1] - po.z)
			if dd < best:
				best = dd
				bs = sp
		C.postos.append({"s": bs, "x": po.x, "z": po.z, "ate": po.get("ate")})
		if po.get("ate") == null:
			C.acompanha = true
		sAnt = bs
	var x: float = pts[0][0]
	var z: float = pts[0][1]
	var a: Dictionary = api.addActor(w, {
		"team": "enemy", "type": modelo, "x": x, "z": z, "yaw": atan2(pts[1][0] - x, pts[1][1] - z), "hp": F.hp, "maxHp": F.hp,
		"maxPosture": F.posture, "radius": F.radius * F.scale, "F": F, "state": "corre", "cooldown": 1.0 + w.rand.r(),
		"circleDir": -1.0 if w.rand.r() < 0.5 else 1.0, "okx": x, "okz": z,
		"participante": true, "pid": d.id, "clan": d.get("clan", ""), "nomeado": nomeado, "rendeSe": U.truthy(d.get("rendeSe")) or d.get("aoPerder") == "rende",
		"foge": d.get("aoPerder") == "foge",
		"duelista": U.truthy(d.get("duelista", nomeado)), "corrida": C,
	})
	P.corredores[d.id] = a.id
	if C.acompanha:
		_planoB(w, a)
	return a


## Jun, plano B: espera no santuário (tun.jun.planoB), fora da corrida e sem brigar; toca o sino logo
## depois de Haruki (passo → _classificar). Não reserva vaga (decisão em revisão).
static func _planoB(w, a) -> void:
	var J = w.jornada
	var Tj = w.prova.tun.jun
	for sa in J.santuarios:
		if sa.id == Tj.planoB:
			var r: float = sa.get("rot", 0.0)
			var q := Mundo.livre(J.T, sa.x + sin(r) * Tj.afasta, sa.z + cos(r) * Tj.afasta)
			a.x = q[0]
			a.z = q[1]
			a.okx = a.x
			a.okz = a.z
			a.yaw = r
	a.team = "neutro"
	a.state = "idle"
	w.prova.acompanhantes.append(a.corrida.pid)


## Aceita os nomes do JSON do desenho (data/missoes/m1_prova.json) e devolve o perigo no formato da sim, ou
## null para o que é só terreno/cena (troncos, ponte, vau, paliçada, barranco, névoa de visão).
static func _normalizar(h: Dictionary):
	var o: Dictionary = h.duplicate(true)
	match o.get("tipo", ""):
		"fioSino":
			if o.has("comp"):
				o.len = o.comp
		"lamacal":
			if o.has("veloc"):
				o.vel = o.veloc
		"nevoaVenenosa":
			o.tipo = "nevoaVeneno"
		"capimSeco":
			o.tipo = "capim"
			var f: Dictionary = o.get("fogo", {})
			if f.has("espalha"): o.espalha = f.espalha
			if f.has("queima"): o.dura = f.queima
			if f.has("dps"): o.dps = f.dps
		"vespeiro":
			var e: Dictionary = o.get("enxame", {})
			if e.has("dps"): o.dps = e.dps
			if e.has("raio"): o.raio = e.raio
		"pedras":
			if o.has("de") and o.has("ate"):
				# barranco de `de` até `ate`: as pedras saem de `de` e rolam para `ate`
				o.x = (o.de[0] + o.ate[0]) / 2.0
				o.z = (o.de[1] + o.ate[1]) / 2.0
				o.rot = atan2(o.ate[0] - o.de[0], o.ate[1] - o.de[1])
				o.r = U.hypot(o.ate[0] - o.de[0], o.ate[1] - o.de[1]) / 2.0 + 6.0
			if o.has("intervalo"): o.cd = o.intervalo
			if o.has("veloc"): o.vel = o.veloc
		"fosso":
			o.tipo = "estacas"
		"estacas", "rede", "tora", "nevoaVeneno", "capim":
			pass
		_:
			return null
	if not o.has("x") or not o.has("z"):
		return null
	return o


static func _perigo(h: Dictionary, tun: Dictionary) -> Dictionary:
	var D: Dictionary = _fundir(tun.perigos.get(h.tipo, {}), h)
	return {"def": D, "tipo": h.tipo, "id": h.get("id", h.tipo + "@%d,%d" % [int(h.x), int(h.z)]), "armado": true, "ativo": false, "t": 0.0, "cdT": 0.0, "avisoT": -1.0, "celulas": {}}


# ------------------------------------------------------------------------------- por quadro
## Gancho de sim.step, antes de updatePlayer: rede prende, lamaçal freia e tira a esquiva. Não muda `input`.
static func filtrarEntrada(w, input: Dictionary) -> Dictionary:
	var P = w.prova
	var p = w.player
	var inp: Dictionary = input.duplicate()
	if P.presoT > 0.0:
		for k in inp:
			if inp[k] is bool:
				inp[k] = false
		inp.mx = 0.0
		inp.mz = 0.0
		return inp
	for h in P.perigos:
		if h.tipo == "lamacal" and U.hypot(p.x - h.def.x, p.z - h.def.z) < h.def.r:
			inp.mx = inp.mx * h.def.vel
			inp.mz = inp.mz * h.def.vel
			inp.sprint = false
			inp.dodge = false
			break
	return inp


## Gancho de sim.step, depois da jornada.
static func passo(w, dt: float, api, input) -> void:
	var P = w.prova
	var p = w.player
	P.t += dt
	if not P.iniciou:
		P.iniciou = true
		w.events.append({"type": "provaInicio", "id": P.def.get("id", "m1.prova")}) # cartão de título
	if P.presoT > 0.0:
		P.presoT -= dt
	for a in w.actors:
		if a.type == "cobra" or a.type == "aranha":
			a.hidden = U.truthy(a.get("dormente")) and a.alive
		# a aranha está nas copas: percebe quem passa embaixo para qualquer lado que esteja virada
		if a.type == "aranha" and a.alive and U.truthy(a.get("dormente")) and p.alive and U.hypot(p.x - a.x, p.z - a.z) < P.tun.aranha.cai:
			var E = Mundo._encontro(w, a.get("enc"))
			if E != null:
				Mundo.acordar(w, E, api)
	_lerEventos(w, api)
	# quem tocou o sino neste quadro (os corredores enfileiram em P.tocouSino)
	for pid in P.tocouSino:
		_classificar(w, pid, api)
	P.tocouSino.clear()
	_heroi(w, api, input)
	_enfeiticadas(w, dt)
	if P.acompanhaT >= 0.0:
		P.acompanhaT -= dt
		if P.acompanhaT < 0.0:
			for pid in P.acompanhantes:
				var a = _ator(w, P.corredores[pid])
				if a != null and not a.get("fora"):
					_classificar(w, pid, api)
	_embates(w, api)
	P.rixaT -= dt
	if P.rixaT <= 0.0:
		P.rixaT = P.tun.rixa.intervalo
		_rixas(w, api)
	_perigos(w, dt, api)
	_veneno(w, dt)
	if P.estado == "falha":
		P.falhaT -= dt
		if P.falhaT <= 0.0:
			_recomecar(w, api)


static func _lerEventos(w, api) -> void:
	var P = w.prova
	var J = w.jornada
	var evs: Array = w.events.duplicate()
	for ev in evs:
		match ev.type:
			"renascer":
				_voltarAoMarco(w)
			"hurt":
				var a = _ator(w, ev.get("by"))
				if a != null and a.type == "cobra":
					envenenar(w, P.tun.cobra.veneno.dur, P.tun.cobra.veneno.dps)
				elif a != null and a.type == "morto" and a.get("lastAtk") != null and a.lastAtk.get("agarra"):
					prender(w, P.tun.morto.agarraPrende, "morto")
			"encontro":
				var E = Mundo._encontro(w, ev.get("id"))
				if E != null and E.def.get("tipo") == "morto":
					w.events.append({"type": "mortoAlerta", "id": ev.id, "x": E.def.x, "z": E.def.z})
			"desistem":
				var E = Mundo._encontro(w, ev.get("id"))
				if E != null and E.def.get("tipo") == "morto":
					w.events.append({"type": "mortoVolta", "id": ev.id, "x": E.def.x, "z": E.def.z})
			"death":
				var a = _ator(w, ev.get("who"))
				if a != null and a.type == "morto":
					w.events.append({"type": "mortoFim", "who": a.id, "x": a.x, "z": a.z})
			"projetil":
				var a = _ator(w, ev.get("who"))
				if a != null and a.F.get("bombas"):
					ev.tipo = "bomba"
					for pr in J.projeteis:
						if pr.id == ev.id:
							pr.tipo = "bomba"
			"projetilBate", "projetilAcerta":
				if ev.get("tipo") == "bomba":
					acender(w, ev.x, ev.z)
				var pp = w.player
				if ev.type == "projetilAcerta" and ev.get("tipo") == "teia" and not ev.get("defendido") and (pp.state == "hit" or pp.state == "down"):
					prender(w, P.tun.aranha.prende, "teia")


static func _ator(w, id):
	if id == null:
		return null
	for a in w.actors:
		if a.id == id:
			return a
	return null


static func _heroi(w, api, input) -> void:
	var P = w.prova
	var p = w.player
	P.perto = null
	if not p.alive:
		return
	for q in P.pedras:
		if U.hypot(p.x - q.x, p.z - q.z) < q.r:
			P.perto = {"tipo": "pedra", "id": q.id}
	if U.hypot(p.x - P.fim.x, p.z - P.fim.z) < P.fim.r:
		P.perto = {"tipo": "fim", "id": "fim"}
	var usar: bool = input != null and (U.truthy(input.get("usar")) or U.truthy(input.get("interact")))
	if not usar or P.perto == null or not LIVRE.has(p.state):
		return
	if P.perto.tipo == "pedra":
		var q = null
		for x in P.pedras:
			if x.id == P.perto.id:
				q = x
		var nova: bool = not q.acesa
		q.acesa = true
		P.ultimaPedra = q.id
		# descanso: vida cheia (os inimigos por perto não voltam)
		p.hp = p.maxHp
		p.posture = 0.0
		p.poison = null
		# instantâneo do relógio e da agenda dos corredores: a falha volta para cá
		P.snap = _foto(w)
		w.events.append({"type": "tocarPedra", "id": q.id, "nova": nova, "x": q.x, "z": q.z})
	elif P.perto.tipo == "fim" and not P.classificacao.has("haruki") and P.estado == "correndo":
		_classificar(w, "haruki", api)


## Trilhas enfeitiçadas (BRIEF §3): quem entra no círculo de entrada sai em outra clareira. A cena faz o
## fade de névoa pelo evento `enfeiticada` (sem texto). Depois do salto, `tun.enfeiticada.pausa` s sem outro.
static func _enfeiticadas(w, dt: float) -> void:
	var P = w.prova
	var p = w.player
	if P.enfeiticoT > 0.0:
		P.enfeiticoT -= dt
		return
	if not p.alive or p.state == "finisher":
		return
	for ef in P.enfeiticadas:
		var E: Dictionary = ef.entrada
		if U.hypot(p.x - E.x, p.z - E.z) < float(E.get("r", 4.0)):
			var S: Dictionary = ef.saida
			var de := {"x": p.x, "z": p.z}
			Mundo.teleportar(w, S.x, S.z, S.get("yaw", p.yaw))
			w.lock = null
			P.enfeiticoT = P.tun.enfeiticada.pausa
			w.events.append({"type": "enfeiticada", "id": ef.get("id", ""), "de": de, "para": {"x": p.x, "z": p.z, "yaw": p.yaw}})
			return


## Alguém tocou o sino: ocupa uma vaga (se ainda houver).
static func _classificar(w, pid: String, api) -> void:
	var P = w.prova
	if P.classificacao.has(pid):
		return
	# semPressa (Missão 1, decisão do usuário 19/12): o tempo não importa; Haruki vence ao chegar vivo,
	# mesmo que os rivais já tenham ocupado todas as vagas. Os rivais continuam chegando (só ambientação).
	if P.vagasRestantes <= 0 and not (P.semPressa and pid == "haruki"):
		return
	if pid != "haruki" and P.eliminados.has(pid):
		return
	P.classificacao.append(pid)
	P.vagasRestantes = maxi(0, P.vagas - P.classificacao.size())
	var pos: int = P.classificacao.size()
	var x: float = P.sino.x
	var z: float = P.sino.z
	if pid == "haruki":
		x = w.player.x
		z = w.player.z
	else:
		var a = _ator(w, P.corredores.get(pid))
		if a != null:
			x = a.x
			z = a.z
	w.events.append({"type": "provaVaga", "id": pid, "posicao": pos, "x": x, "z": z, "haruki": pid == "haruki"})
	if pid == "haruki":
		P.posicao = pos
		P.estado = "sucesso"
		P.acompanhaT = P.tun.jun.tocaDepois
		w.events.append({"type": "provaFim", "sucesso": true, "posicao": pos})
	elif P.vagasRestantes <= 0 and P.estado == "correndo" and not P.semPressa:
		P.estado = "falha"
		P.falhas += 1
		P.falhaT = P.tun.falha.espera
		w.events.append({"type": "provaFalha", "falhas": P.falhas})
		w.events.append({"type": "provaFim", "sucesso": false, "posicao": 0})


## Instantâneo da prova (ao começar e a cada marco tocado): o relógio e a agenda de cada corredor.
static func _foto(w) -> Dictionary:
	var P = w.prova
	var f := {"t": P.t, "c": {}}
	for pid in P.corredores:
		var a = _ator(w, P.corredores[pid])
		if a == null:
			continue
		var C = a.corrida
		f.c[pid] = {"s": C.s, "marco": C.marco, "posto": C.posto, "espera": C.espera, "largada": C.largada}
	return f


## Falha (design/missao1/missao.md §2.5): Haruki volta ao último marco; o relógio volta à hora em que ele o
## tocou e cada corredor vivo volta para onde estava naquela hora, mais min(folgaPorFalha × falhas,
## folgaMax) s de atraso. Itens, mortos e eliminados ficam; embates feitos não se repetem; monstros e
## infiltrados não vencidos são repostos. Sem marco aceso, recomeça do portão (com a folga).
static func _recomecar(w, api) -> void:
	var P = w.prova
	var Tf = P.tun.falha
	var folga: float = minf(Tf.folgaPorFalha * P.falhas, Tf.folgaMax)
	P.t = P.snap.t
	for pid in P.corredores:
		var a = _ator(w, P.corredores[pid])
		if a == null or a.get("fora") or a.corrida.acompanha:
			continue
		var C = a.corrida
		var f: Dictionary = P.snap.c.get(pid, {"s": 0.0, "marco": 0, "posto": 0, "espera": 0.0, "largada": C.largada0})
		C.s = f.s
		C.marco = f.marco
		C.posto = f.posto
		C.espera = f.espera
		C.largada = f.largada + folga
		C.noPosto = false
		C.retomar = false
		C.terminou = false
		C.duelo = false
		C.rixa = null
		var q := CP.pontoEm(C, C.s)
		C.seg = q[2]
		a.team = "enemy"
		a.x = q[0]
		a.z = q[1]
		a.okx = a.x
		a.okz = a.z
		a.vx = 0.0
		a.vz = 0.0
		a.move = null
		api.setState(a, "corre")
	P.classificacao.clear()
	P.vagasRestantes = P.vagas
	P.estado = "correndo"
	P.falhaT = -1.0
	P.rixasTentadas.clear()
	P.acompanhaT = -1.0
	for h in P.perigos:
		h.armado = true
		h.ativo = false
		h.celulas.clear()
	Mundo.reporEncontros(w, api)
	var p = w.player
	if not p.alive:
		p.alive = true
		api.setState(p, "idle")
		w.jornada.morteT = -1.0
	p.hp = maxf(p.hp, p.maxHp * 0.5)
	_voltarAoMarco(w)


## Volta à última Pedra de Descanso tocada (ou ao início).
static func _voltarAoMarco(w) -> void:
	var P = w.prova
	var x: float
	var z: float
	var q = null
	for k in P.pedras:
		if k.id == P.ultimaPedra:
			q = k
	if q != null:
		x = q.x
		z = q.z
	else:
		var ini: Dictionary = P.def.get("inicio", {"x": w.player.x, "z": w.player.z})
		x = ini.x
		z = ini.z
	Mundo.teleportar(w, x, z, w.player.yaw)
	P.enfeiticoT = P.tun.enfeiticada.pausa
	w.events.append({"type": "provaRetorno", "x": w.player.x, "z": w.player.z, "pedra": q.id if q != null else null})


# ------------------------------------------------------------------------------- embates fixos
## Membros de um lado do embate: ids de participante (rv.*, cd.*), de grupo (g.*: membros no JSON) ou de
## encontro (mo.*, in.*). Devolve {"atores": [...], "encontros": [E...]}.
static func _lado(w, ids: Array) -> Dictionary:
	var P = w.prova
	var out := {"atores": [], "encontros": []}
	for id in ids:
		var lista: Array = P.grupos.get(id, [id])
		for pid in lista:
			if P.corredores.has(pid):
				var a = _ator(w, P.corredores[pid])
				if a != null:
					out.atores.append(a)
				continue
			var E = Mundo._encontro(w, pid)
			if E != null:
				out.encontros.append(E)
	return out


static func _ladoVivo(w, L: Dictionary) -> bool:
	for a in L.atores:
		if a.alive and not a.get("fora"):
			return true
	for E in L.encontros:
		if not E.vencido:
			for a in Mundo.membros(w, E):
				if a.alive:
					return true
	return false


## Embates roteirizados (missao.md §2.4.2): na hora `t`, se algum lado já saiu da prova, o embate é
## cancelado. Com Haruki a ≤ vivoSeAproxima m, é vivo: participantes brigam de verdade (rixa) e monstros ou
## infiltrados acordam; o resultado do JSON vale atrasoVivo s depois para quem ainda estiver de pé. Longe,
## o resultado do JSON vale na hora (morrem, custo).
static func _embates(w, api) -> void:
	var P = w.prova
	var p = w.player
	for B in P.embates:
		var d: Dictionary = B.def
		if B.feito:
			if B.resolverT >= 0.0 and P.t >= B.resolverT:
				B.resolverT = -1.0
				_resultado(w, B, api)
			continue
		if P.t < float(d.t):
			continue
		B.feito = true
		var lados := []
		for ids in d.lados:
			lados.append(_lado(w, ids))
		var cancelado := false
		for L in lados:
			if not _ladoVivo(w, L):
				cancelado = true
		if cancelado:
			w.events.append({"type": "embateCancelado", "id": d.id, "x": d.x, "z": d.z})
			continue
		var vivo: bool = p.alive and U.hypot(p.x - d.x, p.z - d.z) <= P.tun.embate.vivoSeAproxima
		w.events.append({"type": "embate", "id": d.id, "vivo": vivo, "x": d.x, "z": d.z})
		if not vivo:
			_resultado(w, B, api)
			continue
		var A0: Array = lados[0].atores.filter(func(a): return a.alive and not a.get("fora"))
		var A1: Array = lados[1].atores.filter(func(a): return a.alive and not a.get("fora"))
		if lados[0].encontros.is_empty() and lados[1].encontros.is_empty():
			# só participantes: rixas de verdade, em pares
			for i in maxi(A0.size(), A1.size()):
				var a = A0[i % A0.size()]
				var b = A1[i % A1.size()]
				if a.corrida.rixa == null and b.corrida.rixa == null and not a.corrida.duelo and not b.corrida.duelo:
					CP.comecarRixa(w, a, b, api)
		else:
			for L in lados:
				for E in L.encontros:
					Mundo.acordar(w, E, api)
			B.resolverT = P.t + P.tun.embate.atrasoVivo


static func _resultado(w, B, api) -> void:
	var d: Dictionary = B.def
	var L := _lado(w, d.get("morrem", []))
	for a in L.atores:
		if a.alive and not a.get("fora") and not a.corrida.duelo:
			CP.perderNaRixa(w, a, null)
	for E in L.encontros:
		for a in Mundo.membros(w, E):
			if a.alive:
				a.alive = false
				a.hp = 0.0
				a.state = "dead"
				w.events.append({"type": "death", "who": a.id, "by": null, "x": a.x, "z": a.z, "dir": 0.0})
	var custo: Dictionary = d.get("custo", {})
	for pid in custo:
		var a = _ator(w, w.prova.corredores.get(pid))
		if a != null and a.alive and custo[pid].has("vida"):
			a.hp = maxf(1.0, a.hp + a.maxHp * float(custo[pid].vida))
	w.events.append({"type": "embateFim", "id": d.id, "x": d.x, "z": d.z})


## Corredores de clãs diferentes que se cruzam podem brigar (uma tentativa por par).
static func _rixas(w, api) -> void:
	var P = w.prova
	var R = P.tun.rixa
	var livres := []
	for pid in P.corredores:
		var a = _ator(w, P.corredores[pid])
		if a != null and a.alive and a.team == "enemy" and a.state == "corre" and not a.corrida.terminou and not a.corrida.duelo and a.corrida.rixa == null and a.corrida.largada <= 0.0:
			livres.append(a)
	for i in livres.size():
		var a = livres[i]
		if a.corrida.rixa != null:
			continue
		for j in range(i + 1, livres.size()):
			var b = livres[j]
			if b.corrida.rixa != null or a.clan == b.clan:
				continue
			if (a.x - b.x) * (a.x - b.x) + (a.z - b.z) * (a.z - b.z) > R.raio * R.raio:
				continue
			var key: String = a.pid + "|" + b.pid
			if P.rixasTentadas.has(key):
				continue
			P.rixasTentadas[key] = true
			if w.rand.r() < P.rixaChance:
				CP.comecarRixa(w, a, b, api)
				break


# ------------------------------------------------------------------------------- perigos
static func _origem(p, x: float, z: float) -> Dictionary:
	# de onde o golpe "vem" (direção do empurrão); nunca no mesmo ponto do herói
	if U.hypot(p.x - x, p.z - z) < 0.05:
		x = p.x - sin(p.yaw) * 0.5
		z = p.z - cos(p.yaw) * 0.5
	return {"id": -1, "x": x, "z": z, "F": {"boss": false}, "posture": 0.0}


## Prende o herói `dur` s (rede, teia): não anda nem age (filtrarEntrada); os inimigos perto aproveitam.
static func prender(w, dur: float, por: String) -> void:
	var P = w.prova
	var p = w.player
	P.presoT = maxf(P.presoT, dur)
	p.state = "hit"
	p.st = 0.0
	p.golpe = null
	p.hitDur = dur
	p.move = null
	p.buffer = null
	p.vx = 0.0
	p.vz = 0.0
	w.events.append({"type": "preso", "por": por, "dur": dur, "x": p.x, "z": p.z})


## Dano direto (enxame, fogo, veneno): não passa por bloqueio nem esquiva.
static func danoDireto(w, n: float) -> void:
	var p = w.player
	if not p.alive or n <= 0.0:
		return
	p.hp -= n
	w.stats.damageTaken += n
	if p.hp <= 0.0:
		p.hp = 0.0
		p.alive = false
		p.state = "dead"
		p.st = 0.0


## Envenena o herói (o mesmo campo `poison` dos inimigos: a física já deixa mais lento quem tem veneno).
static func envenenar(w, dur: float, dps: float) -> void:
	var p = w.player
	var novo: bool = p.get("poison") == null
	p.poison = {"t": dur, "dps": dps, "acc": 0.0 if novo else p.poison.get("acc", 0.0)}
	if novo:
		w.events.append({"type": "poisoned", "who": p.id, "stacks": 1, "x": p.x, "z": p.z})


static func _veneno(w, dt: float) -> void:
	var p = w.player
	var V = p.get("poison")
	if V == null or not p.alive or not V.has("dps"):
		return
	danoDireto(w, V.dps * dt)
	V.t -= dt
	V.acc += dt
	if V.acc >= 1.0:
		V.acc -= 1.0
		w.events.append({"type": "poisonTick", "who": p.id, "dmg": V.dps, "x": p.x, "z": p.z})
	if V.t <= 0.0:
		p.poison = null


## Acende o capim seco em (x, z) (bomba de Hotaru, tocha, cena). true = pegou fogo.
static func acender(w, x: float, z: float) -> bool:
	for h in w.prova.perigos:
		if h.tipo != "capim" or U.hypot(x - h.def.x, z - h.def.z) > h.def.r:
			continue
		var k := _celula(h, x, z)
		var c = h.celulas.get(k)
		if c == null or c.estado == "seco":
			h.celulas[k] = _celulaFogo(h, k)
			w.events.append({"type": "perigoFogo", "id": h.id, "x": h.celulas[k].x, "z": h.celulas[k].z})
			return true
	return false


static func _celula(h, x: float, z: float) -> Vector2i:
	var c: float = h.def.celula
	return Vector2i(int(floor((x - h.def.x) / c)), int(floor((z - h.def.z) / c)))


static func _celulaFogo(h, k: Vector2i) -> Dictionary:
	var c: float = h.def.celula
	return {"estado": "fogo", "t": 0.0, "prox": h.def.espalha, "x": h.def.x + (k.x + 0.5) * c, "z": h.def.z + (k.y + 0.5) * c}


static func _naAgua(w, x: float, z: float) -> bool:
	var T = w.jornada.T
	var a: float = T.aguaEm(x, z)
	return not is_nan(a) and a > T.alturaEm(x, z)


static func _perigos(w, dt: float, api) -> void:
	var P = w.prova
	var p = w.player
	var T = w.jornada.T
	for h in P.perigos:
		var D = h.def
		var d := U.hypot(p.x - D.x, p.z - D.z)
		var noChao: bool = p.alive and p.y < 0.3
		if h.cdT > 0.0:
			h.cdT -= dt
		match h.tipo:
			"fioSino":
				var rot: float = D.get("rot", 0.0)
				var hl: float = D.len / 2.0
				var dd: float = Terreno.segDist(p.x, p.z, D.x - sin(rot) * hl, D.z - cos(rot) * hl, D.x + sin(rot) * hl, D.z + cos(rot) * hl).d
				if h.armado and noChao and dd < D.largura:
					h.armado = false
					var E = Mundo._encontro(w, D.get("acorda"))
					if E != null and not E.vencido:
						Mundo.acordar(w, E, api)
					w.events.append({"type": "perigoFio", "id": h.id, "x": p.x, "z": p.z, "acorda": D.get("acorda")})
			"estacas":
				if h.armado and noChao and d < D.r and p.iframes <= 0.0:
					h.armado = false
					api.enemyHitsPlayer(w, _origem(p, D.x, D.z), {"dmg": D.dano, "red": true, "knock": true, "sure": true})
					w.events.append({"type": "perigoEstacas", "id": h.id, "x": D.x, "z": D.z})
			"rede":
				if h.armado and noChao and d < D.r:
					h.armado = false
					prender(w, D.prende, "rede")
					var E = Mundo._encontro(w, D.get("acorda"))
					if E != null and not E.vencido:
						Mundo.acordar(w, E, api)
					w.events.append({"type": "perigoRede", "id": h.id, "x": p.x, "z": p.z, "dur": D.prende, "acorda": D.get("acorda")})
			"tora":
				# pêndulo ao longo de `rot`: a cena desenha em (h.px, h.pz)
				var u: float = sin(TAU * P.t / D.periodo)
				var rot: float = D.get("rot", 0.0)
				h.px = D.x + sin(rot) * u * D.amp
				h.pz = D.z + cos(rot) * u * D.amp
				h.fase = u
				if p.alive and h.cdT <= 0.0 and p.y < 1.0 and U.hypot(p.x - h.px, p.z - h.pz) < D.r + p.radius:
					h.cdT = D.cd
					var hp0: float = p.hp
					api.enemyHitsPlayer(w, _origem(p, h.px - sin(rot) * signf(cos(TAU * P.t / D.periodo)), h.pz - cos(rot) * signf(cos(TAU * P.t / D.periodo))), {"dmg": D.dano, "red": true, "knock": true})
					w.events.append({"type": "perigoTora", "id": h.id, "x": h.px, "z": h.pz, "acertou": p.hp < hp0})
			"pedras":
				var rot: float = D.get("rot", 0.0)
				if h.avisoT >= 0.0:
					h.avisoT -= dt
					if h.avisoT < 0.0:
						Mundo.lancar(w, {"id": -1, "x": h.sx, "z": h.sz, "y": 0.0}, {"tipo": "pedra", "yaw": rot, "vel": D.vel, "dmg": D.dano, "red": true, "knock": true, "largura": D.largura, "alcance": D.alcance, "y": 0.5})
				elif p.alive and d < D.r and h.cdT <= 0.0:
					h.cdT = CP.entre(w, D.cd)
					h.avisoT = D.aviso
					if D.has("de"):
						h.sx = D.de[0]
						h.sz = D.de[1]
					else:
						h.sx = p.x - sin(rot) * D.dist
						h.sz = p.z - cos(rot) * D.dist
					w.events.append({"type": "perigoAviso", "id": h.id, "x": h.sx, "z": h.sz, "yaw": rot, "dur": D.aviso})
			"vespeiro":
				if h.ativo:
					if not p.alive or d > D.raio or _naAgua(w, p.x, p.z):
						h.ativo = false
						h.cdT = D.rearma
						w.events.append({"type": "perigoEnxame", "id": h.id, "ativo": false, "x": D.x, "z": D.z})
					else:
						danoDireto(w, D.dps * dt)
				elif p.alive and h.cdT <= 0.0 and d < D.r:
					h.ativo = true
					w.events.append({"type": "perigoEnxame", "id": h.id, "ativo": true, "x": D.x, "z": D.z})
			"nevoaVeneno":
				if p.alive and d < D.r:
					if p.get("poison") == null:
						w.events.append({"type": "perigoVeneno", "id": h.id, "x": p.x, "z": p.z})
					envenenar(w, D.dur, D.dps)
			"capim":
				_fogo(w, h, dt)


static func _fogo(w, h, dt: float) -> void:
	if h.celulas.is_empty():
		return
	var D = h.def
	var p = w.player
	var novas := {}
	for k in h.celulas:
		var c = h.celulas[k]
		if c.estado != "fogo":
			continue
		c.t += dt
		c.prox -= dt
		if c.prox <= 0.0:
			c.prox = D.espalha
			for v in [Vector2i(1, 0), Vector2i(-1, 0), Vector2i(0, 1), Vector2i(0, -1)]:
				var n: Vector2i = k + v
				if h.celulas.has(n) or novas.has(n):
					continue
				var cx: float = D.x + (n.x + 0.5) * D.celula
				var cz: float = D.z + (n.y + 0.5) * D.celula
				if U.hypot(cx - D.x, cz - D.z) > D.r or w.rand.r() >= D.chance:
					continue
				novas[n] = _celulaFogo(h, n)
		if c.t >= D.dura:
			c.estado = "queimado"
	for n in novas:
		h.celulas[n] = novas[n]
		w.events.append({"type": "perigoFogo", "id": h.id, "x": novas[n].x, "z": novas[n].z})
	if p.alive and p.y < 0.6:
		var c = h.celulas.get(_celula(h, p.x, p.z))
		if c != null and c.estado == "fogo":
			danoDireto(w, D.dps * dt)
