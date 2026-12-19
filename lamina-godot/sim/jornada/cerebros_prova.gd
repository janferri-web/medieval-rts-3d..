# Cérebros da Prova da Floresta (Missão 1; design/missao1/BRIEF.md). Mesmo contrato dos cérebros da
# jornada (sim/jornada/cerebros.gd): brain(w, e, dt, api, d, toP) → true quando cuidou do quadro; false
# deixa o comportamento comum de sim.gd (círculo, aproximação, golpe, reações a dano) seguir.
#
#   corredor  rivais e candidatos: correm a rota em waypoints (velBase × ritmo), tocam marcos e o sino,
#             duelam com Haruki conforme `encontraHaruki`, brigam com quem é de outro clã (rixa) e, longe
#             de Haruki (> TUNING.abstrato m), avançam "abstratos", só pelo tempo, sem navegação.
#   lobo      matilha que cerca; um ataca por vez (mordida rápida) e recua.
#   javali    investida em linha com aviso; bater numa árvore o atordoa; postura alta.
#   urso      golpe de pata que derruba; em pé, ruge e atordoa quem está perto.
#   cobra     escondida (dormente e `hidden`); a mordida envenena (o veneno do herói é tratado em prova.gd).
# Infiltrados usam os cérebros de inimigo que já existem (ashigaru: comportamento comum).
#
# Os números vêm de w.prova.tun (TUNING da prova, sim/jornada/prova.gd, sobreposto pelo JSON) e das
# definições MONSTROS abaixo (sobrepostas por `luta` no JSON). Nada de valor solto no código.
extends RefCounted

const U = preload("res://sim/util.gd")
const Cerebros = preload("res://sim/jornada/cerebros.gd")
const Mundo = preload("res://sim/jornada/mundo.gd")

## Estados de reação a um golpe do herói: o corredor passa a duelar e o comportamento comum resolve.
const REAC_GOLPE := {"hit": true, "stagger": true, "guard": true, "evade": true, "parried": true, "broken": true, "executed": true, "feared": true, "frozen": true, "shocked": true, "issenHeld": true}
## Estados que contam como uma troca na rajada do duelista (R4): ele ataca, ou leva/defende um golpe.
const TROCA := {"attack": true, "hit": true, "guard": true, "stagger": true, "parried": true}

## Definições dos monstros (mesmo formato de FOES em sim_dados.gd / inimigos.gd). Entram em api.FOES
## na primeira prova; o JSON pode sobrepor vida e postura (`luta`).
const MONSTROS := {
	"lobo": {
		"name": "Lobo Cinzento", "model": "lobo", "brain": "lobo", "hp": 48.0, "posture": 40.0, "radius": 0.5,
		"run": 6.4, "walk": 2.6, "regen": 14.0, "scale": 1.0, "guard": 0.0, "evade": 0.35, "riposte": 0.0,
		"armor": 0.0, "flinch": true, "souls": 1.0,
		"attacks": [{"clip": "mordida", "dur": 0.62, "hit": 0.3, "dmg": 9.0, "range": 1.7, "arc": 70.0, "lunge": 1.6}],
	},
	"javali": {
		"name": "Javali de Musgo", "model": "javali", "brain": "javali", "hp": 260.0, "posture": 320.0, "radius": 0.85,
		"run": 5.0, "walk": 2.0, "regen": 10.0, "scale": 1.0, "guard": 0.0, "evade": 0.0, "riposte": 0.0,
		"armor": 1.0, "flinch": false, "souls": 5.0, "mini": true,
		"attacks": [{"clip": "chifrada", "dur": 1.0, "hit": 0.5, "dmg": 18.0, "range": 2.0, "arc": 90.0, "lunge": 0.8, "knock": true}],
	},
	"urso": {
		"name": "Urso de Cicatriz", "model": "urso", "brain": "urso", "hp": 380.0, "posture": 260.0, "radius": 1.0,
		"run": 4.6, "walk": 1.8, "regen": 10.0, "scale": 1.0, "guard": 0.0, "evade": 0.0, "riposte": 0.0,
		"armor": 1.0, "flinch": false, "souls": 6.0, "mini": true,
		"attacks": [
			{"clip": "pata", "dur": 1.15, "hit": 0.62, "dmg": 26.0, "range": 2.6, "arc": 120.0, "lunge": 0.9, "knock": true},
			{"clip": "pataDupla", "dur": 1.5, "hit": 0.95, "dmg": 32.0, "range": 2.8, "arc": 150.0, "lunge": 1.2, "knock": true, "red": true, "weight": 0.35},
		],
	},
	"aranha": {
		"name": "Aranha da Névoa", "model": "aranha", "brain": "aranha", "hp": 70.0, "posture": 50.0, "radius": 0.7,
		"run": 5.6, "walk": 2.2, "regen": 12.0, "scale": 1.0, "guard": 0.0, "evade": 0.3, "riposte": 0.0,
		"armor": 0.0, "flinch": true, "souls": 2.0,
		"attacks": [{"clip": "picada", "dur": 0.8, "hit": 0.4, "dmg": 12.0, "range": 1.9, "arc": 80.0, "lunge": 1.0}],
	},
	"centopeia": {
		"name": "Centopeia Gigante", "model": "centopeia", "brain": "centopeia", "hp": 700.0, "posture": 420.0, "radius": 1.6,
		"run": 5.5, "walk": 2.4, "regen": 10.0, "scale": 1.0, "guard": 0.0, "evade": 0.0, "riposte": 0.0,
		"armor": 1.0, "flinch": false, "souls": 10.0, "boss": true,
		"attacks": [
			{"clip": "mandibula", "dur": 1.0, "hit": 0.5, "dmg": 24.0, "range": 2.8, "arc": 100.0, "lunge": 1.0},
			{"clip": "cauda", "dur": 1.3, "hit": 0.8, "dmg": 28.0, "range": 3.4, "arc": 200.0, "lunge": 0.4, "knock": true, "red": true, "low": true, "weight": 0.4},
		],
	},
	# Mortos da Mata (estilos-luta §2.9.7, revisão do usuário 19/12): zumbi só na aparência; samurai que
	# guarda um posto (acorda a 9 m, desiste a 20 m do posto e volta sem recuperar a vida).
	"morto": {
		"name": "Morto da Mata", "model": "morto", "brain": "morto", "hp": 120.0, "posture": 110.0, "radius": 0.45,
		"run": 3.2, "walk": 1.3, "regen": 12.0, "scale": 1.0, "guard": 0.3, "evade": 0.08, "riposte": 0.25,
		"armor": 0.0, "flinch": false, "souls": 3.0, "guardiao": true,
		"attacks": [
			{"clip": "mtCut1", "dur": 0.95, "hit": 0.5, "dmg": 13.0, "range": 2.3, "arc": 100.0, "lunge": 1.0, "chain": 1.0},
			{"clip": "mtCut2", "dur": 0.9, "hit": 0.48, "dmg": 13.0, "range": 2.3, "arc": 90.0, "lunge": 0.9, "chain": 1.0},
			{"clip": "mtCut3", "dur": 1.35, "hit": 0.92, "dmg": 18.0, "range": 2.5, "arc": 80.0, "lunge": 1.3},
			{"clip": "mtRed", "dur": 1.3, "hit": 0.85, "dmg": 24.0, "range": 2.8, "arc": 60.0, "lunge": 2.0, "red": true, "weight": 0.25},
			{"clip": "mtGrab", "dur": 1.2, "hit": 0.6, "dmg": 12.0, "range": 1.8, "arc": 70.0, "lunge": 1.6, "red": true, "forma": "agarrao", "agarra": true, "weight": 0.3},
		],
	},
	"cobra": {
		"name": "Víbora do Capim", "model": "cobra", "brain": "cobra", "hp": 22.0, "posture": 20.0, "radius": 0.3,
		"run": 3.2, "walk": 1.2, "regen": 10.0, "scale": 1.0, "guard": 0.0, "evade": 0.5, "riposte": 0.0,
		"armor": 0.0, "flinch": true, "souls": 1.0,
		"attacks": [{"clip": "bote", "dur": 0.55, "hit": 0.22, "dmg": 6.0, "range": 1.5, "arc": 60.0, "lunge": 1.2, "low": true, "veneno": true}],
	},
}


static func entre(w, ab: Array) -> float:
	return ab[0] + w.rand.r() * (ab[1] - ab[0])


static func _tun(w) -> Dictionary:
	var P = w.get("prova")
	return P.tun if P != null else {}


# ------------------------------------------------------------------------------- derrota de participante
## Gancho de sim.gd → kill(): um participante da prova perdeu. Rende-se (`rendeSe`: ajoelha, vivo, sai da
## prova) ou morre normalmente. Registra a eliminação em w.prova. true = rendeu (kill não continua).
static func aoPerder(w, e, motivo: String) -> bool:
	if e.get("fora"):
		return true
	e.fora = true
	if e.get("rendeSe") or e.get("foge"):
		e.alive = false
		e.hp = maxf(1.0, e.hp)
		e.team = "neutro" # fora das listas de inimigos (encontros, alvos, repor)
		e.state = "fugiu" if e.get("foge") else "rendido"
		e.hidden = U.truthy(e.get("foge"))
		e.st = 0.0
		e.move = null
		e.red = false
		e.glint = false
		e.vx = 0.0
		e.vz = 0.0
		if w.lock == e.id:
			w.lock = null
		_eliminado(w, e, "fugiu" if e.get("foge") else "rendeu", motivo)
		return true
	_eliminado(w, e, "morreu", motivo)
	return false


static func _eliminado(w, e, como: String, motivo: String) -> void:
	var P = w.get("prova")
	if P == null:
		return
	if not P.eliminados.has(e.pid):
		P.eliminados.append(e.pid)
	w.events.append({"type": "provaEliminado", "id": e.pid, "who": e.id, "como": como, "motivo": motivo, "x": e.x, "z": e.z})



## Morte sem o herói (rixa entre candidatos): não passa por kill() para não contar abate nem soltar almas.
static func perderNaRixa(w, e, por) -> void:
	if aoPerder(w, e, "embate" if por == null else "rixa"):
		return
	e.alive = false
	e.hp = 0.0
	e.state = "dead"
	e.st = 0.0
	e.move = null
	e.vx = 0.0
	e.vz = 0.0
	var de: Dictionary = por if por != null else {"id": null, "x": e.x, "z": e.z - 1.0}
	w.events.append({"type": "death", "who": e.id, "by": de.id, "x": e.x, "z": e.z, "dir": atan2(e.x - de.x, e.z - de.z)})


# ------------------------------------------------------------------------------- corredor
## Posição na polilinha da rota para a distância percorrida `s`: [x, z, segmento].
static func pontoEm(C, s: float) -> Array:
	var pts: Array = C.pts
	var cum: PackedFloat64Array = C.cum
	var n := pts.size()
	if s <= 0.0:
		return [pts[0][0], pts[0][1], 0]
	if s >= cum[n - 1]:
		return [pts[n - 1][0], pts[n - 1][1], n - 2]
	var k: int = clampi(C.seg, 0, n - 2)
	while k > 0 and cum[k] > s:
		k -= 1
	while k < n - 2 and cum[k + 1] < s:
		k += 1
	var l: float = cum[k + 1] - cum[k]
	var u: float = (s - cum[k]) / l if l > 0.0 else 0.0
	return [pts[k][0] + (pts[k + 1][0] - pts[k][0]) * u, pts[k][1] + (pts[k + 1][1] - pts[k][1]) * u, k]


## Distância percorrida pela projeção de (x, z) no segmento `k` da rota.
static func projetar(C, k: int, x: float, z: float) -> float:
	var a: Array = C.pts[k]
	var b: Array = C.pts[k + 1]
	var dx: float = b[0] - a[0]
	var dz: float = b[1] - a[1]
	var l2 := dx * dx + dz * dz
	var u := 0.0 if l2 == 0.0 else clampf(((x - a[0]) * dx + (z - a[1]) * dz) / l2, 0.0, 1.0)
	return C.cum[k] + u * sqrt(l2)


static func corredor(w, e, dt: float, api, d: float, toP: float) -> bool:
	var C = e.corrida
	var Tn := _tun(w)
	var p = w.player
	if C.terminou:
		api.damp(e, dt, 10.0)
		return true
	# golpe do herói (ou reação a ele): passa a duelar; o comum (ou o cérebro base) resolve a reação
	if REAC_GOLPE.has(e.state):
		C.duelo = true
		C.rixa = null
	if C.rixa != null:
		return _rixa(w, e, dt, api)
	var D = Tn.duelo
	if C.duelo:
		var ocupado: bool = REAC_GOLPE.has(e.state) or e.state == "attack"
		if not ocupado and (not p.alive or d > D.raioFim or e.get("separado")):
			C.duelo = false
			C.retomar = true
			_fimImpasse(e)
			api.setState(e, "corre")
		else:
			return _duelar(w, e, dt, api, d, toP)
	elif p.alive and d < D.raio and not e.get("separado") and _querDuelar(w, e):
		C.duelo = true
		api.setState(e, "circle")
		e.cooldown = minf(e.cooldown, D.preparo)
		w.events.append({"type": "provaDuelo", "id": e.pid, "who": e.id})
		return _duelar(w, e, dt, api, d, toP)
	_correr(w, e, dt, api, d)
	return true


## `encontraHaruki`: "sempre" (padrão dos candidatos), "nunca", um id de trecho "trechoMarcoN" (BRIEF §8)
## ou o id de um marco: duela no trecho em que aquele marco (o N-ésimo, contando de 1) é o próximo dele, ou
## seja, o rival "guarda" a chegada àquele marco. "trechoSino" = depois do último marco.
static func _querDuelar(w, e) -> bool:
	var C = e.corrida
	var q = C.encontra
	if q == null or q == "nunca":
		return false
	if q == "sempre":
		return true
	# no posto (design/missao1/missao.md §2.4): Haruki a ≤ raioPosto de um rival que espera ali
	if C.noPosto and U.hypot(w.player.x - e.x, w.player.z - e.z) < _tun(w).duelo.raioPosto:
		return true
	var P = w.prova
	if str(q).begins_with("trechoMarco"):
		return C.marco == int(str(q).substr(11)) - 1
	if q == "trechoSino":
		return C.marco >= P.marcos.size()
	for i in P.marcos.size():
		if P.marcos[i].id == q:
			return C.marco == i
	return false # nome de lugar (posto): só no posto


static func _duelar(w, e, dt: float, api, d: float, toP: float) -> bool:
	if e.get("duelista") and _impasse(w, e, dt, api, d, toP):
		return true
	match e.F.get("brainBase"):
		"shinobi":
			return Cerebros.shinobi(w, e, dt, api, d, toP)
		"arqueiroJ":
			return Cerebros.arqueiroJ(w, e, dt, api, d, toP)
	if e.state == "corre" or e.state == "idle":
		api.setState(e, "circle")
	if e.state == "circle":
		Cerebros.investir(w, e, api, d, int(_tun(w).duelo.maxJuntos))
	return false


## Agenda do corredor (F1 de design/missao1/missao.md §3): o progresso `s` na rota anda pelo relógio da
## prova a `vel` = velBase × ritmo, para `paradaMarco` s em cada marco e espera no posto até `ate`
## (`ate` null = espera sem limite). É a mesma conta nos dois modos; não anda durante duelo ou rixa.
static func agenda(w, C, dt: float) -> void:
	var P = w.prova
	if C.largada > 0.0:
		C.largada -= dt
		return
	if C.espera > 0.0:
		C.espera -= dt
		return
	if C.posto < C.postos.size() and C.s >= C.postos[C.posto].s - 1e-6:
		var ate = C.postos[C.posto].ate
		if ate == null or P.t < float(ate):
			C.noPosto = true
			return
		C.noPosto = false
		C.posto += 1
	var lim: float = C.L
	if C.marco < C.sM.size():
		lim = minf(lim, C.sM[C.marco])
	if C.posto < C.postos.size():
		lim = minf(lim, C.postos[C.posto].s)
	C.s = minf(lim, C.s + C.vel * dt)
	if C.marco < C.sM.size() and C.s >= C.sM[C.marco] - 1e-6:
		C.marco += 1
		C.espera = _tun(w).corrida.tempoMarco
		w.events.append({"type": "provaMarcoRival", "id": C.pid, "marco": P.marcos[C.marco - 1].id, "i": C.marco - 1})


## Depois de um duelo ou rixa, a agenda retoma do ponto da rota mais perto de onde o ator está (sem
## descontar o tempo perdido; design/missao1/missao.md §2.4).
static func reprojetar(C, x: float, z: float) -> void:
	var best := INF
	var bs: float = C.s
	for k in C.pts.size() - 1:
		var sp := projetar(C, k, x, z)
		if sp < C.s - 80.0 or sp > C.s + 20.0:
			continue
		var q := pontoEm(C, sp)
		var dd := U.hypot(q[0] - x, q[1] - z)
		if dd < best:
			best = dd
			bs = sp
	C.s = bs
	while C.marco > 0 and C.sM[C.marco - 1] > C.s:
		C.marco -= 1
	while C.posto > 0 and C.postos[C.posto - 1].s > C.s:
		C.posto -= 1
	C.seg = pontoEm(C, C.s)[2]


## Longe de Haruki (> TUNING.abstrato): o corredor é só o ponto da agenda na rota (sem física nem
## navegação). Perto: é um ator que corre a `corrida` do modelo até o ponto da agenda e, adiantado, espera.
static func _correr(w, e, dt: float, api, d: float) -> void:
	var C = e.corrida
	var Tn := _tun(w)
	var P = w.prova
	if e.state != "corre":
		api.setState(e, "corre")
	if C.retomar:
		C.retomar = false
		reprojetar(C, e.x, e.z)
	agenda(w, C, dt)
	var q := pontoEm(C, C.s)
	C.seg = q[2]
	var abstrato: bool = d > Tn.abstrato
	C.abstrato = abstrato
	var nx: Array = C.pts[mini(C.seg + 1, C.pts.size() - 1)]
	if abstrato:
		if U.hypot(nx[0] - q[0], nx[1] - q[1]) > 0.01:
			e.yaw = atan2(nx[0] - q[0], nx[1] - q[1])
		e.x = q[0]
		e.z = q[1]
		e.okx = e.x
		e.okz = e.z
		e.vx = 0.0
		e.vz = 0.0
	else:
		var dd := U.hypot(q[0] - e.x, q[1] - e.z)
		if dd > Tn.corrida.chegou:
			var v: float = minf(e.F.run * Tn.corrida.lance, maxf(C.vel, dd * 2.0))
			if not Mundo.contornar(w, e, q[0], q[1], v, dt, api):
				var yaw := atan2(q[0] - e.x, q[1] - e.z)
				api.accelerate(e, sin(yaw) * v, cos(yaw) * v, Tn.corrida.acel, dt)
				e.yaw = api.turnTo(e.yaw, yaw, 8.0 * dt)
		else:
			api.damp(e, dt, 10.0)
			if U.hypot(nx[0] - e.x, nx[1] - e.z) > 0.01:
				e.yaw = api.turnTo(e.yaw, atan2(nx[0] - e.x, nx[1] - e.z), 4.0 * dt)
	# sino: todos os marcos, fim da agenda e (perto de Haruki) o ator chegou mesmo
	if C.marco >= P.marcos.size() and C.s >= C.L - P.sino.r - 1e-6 and (abstrato or U.hypot(e.x - P.sino.x, e.z - P.sino.z) < P.sino.r + Tn.corrida.chegou):
		C.terminou = true
		api.setState(e, "idle")
		e.vx = 0.0
		e.vz = 0.0
		P.tocouSino.append(e.pid)


## R4 (design/gdd/sensacao-combate.md §9): rajada de 2-4 trocas e impasse de 1,8-3,0 s em que o duelista
## recua, rodeia devagar de guarda e apara `apara` (60%) dos golpes do herói (via e.aparaChance, lido em
## sim.gd hitEnemy). Termina pelo tempo ou quando o herói fecha a < `fecha` m. true = cuidou do quadro.
static func _impasse(w, e, dt: float, api, d: float, toP: float) -> bool:
	var C = e.corrida
	var I = _tun(w).duelo.impasse
	if C.get("limite") == null:
		C.limite = int(I.golpes[0]) + int(w.rand.r() * (int(I.golpes[1]) - int(I.golpes[0]) + 1))
		C.rajada = 0
		C.estAnt = e.state
	if e.state == "attack":
		# golpe novo (inclusive o encadeado, que não sai de "attack": o moveT recomeça)
		if C.estAnt != "attack" or e.moveT < C.get("mtAnt", 0.0):
			C.rajada += 1
		C.mtAnt = e.moveT
		if C.rajada >= C.limite:
			e.chain = 1 # não encadeia além do limite da rajada
	elif e.state != C.estAnt and TROCA.has(e.state):
		C.rajada += 1
	C.estAnt = e.state
	if e.state == "impasse":
		e.yaw = api.turnTo(e.yaw, toP, 8.0 * dt)
		var radial: float = -1.0 if d < I.anel - 0.3 else (0.4 if d > I.anel + 0.6 else 0.0)
		var tx: float = sin(toP) * radial + cos(toP) * e.circleDir
		var tz: float = cos(toP) * radial - sin(toP) * e.circleDir
		var l := U.hypot(tx, tz)
		# recua até o anel no passo de andar; depois rodeia devagar
		var v: float = e.F.walk if radial < 0.0 else I.vel
		api.accelerate(e, tx / l * v, tz / l * v, 10.0, dt)
		C.impD = maxf(C.get("impD", 0.0), d)
		# acaba pelo tempo, ou quando o herói avança: já tinha aberto distância e ele fechou a < `fecha`
		if e.st >= C.impasseT or (d < I.fecha and C.impD > I.fecha + I.abre):
			_fimImpasse(e)
			api.setState(e, "circle")
			e.cooldown = 0.0
			C.limite = int(I.golpes[0]) + int(w.rand.r() * (int(I.golpes[1]) - int(I.golpes[0]) + 1))
			C.estAnt = "circle"
		return true
	if e.get("aparaChance", 0.0) > 0.0:
		_fimImpasse(e)
	if C.rajada >= C.limite and (e.state == "circle" or e.state == "idle" or e.state == "corre"):
		C.rajada = 0
		C.impasseT = entre(w, I.pausa)
		C.impD = 0.0
		api.setState(e, "impasse")
		C.estAnt = "impasse"
		e.aparaChance = I.apara
		e.circleDir = -1.0 if w.rand.r() < 0.5 else 1.0
		w.events.append({"type": "impasse", "who": e.id, "id": e.pid, "dur": C.impasseT})
		return true
	return false


static func _fimImpasse(e) -> void:
	e.aparaChance = 0.0


# ------------------------------------------------------------------------------- rixa (candidato x candidato)
## Começa uma rixa entre dois corredores de clãs diferentes (prova.gd sorteia quem briga).
static func comecarRixa(w, a, b, api) -> void:
	for par in [[a, b], [b, a]]:
		var e = par[0]
		e.corrida.rixa = par[1].id
		e.corrida.rixaT = entre(w, _tun(w).rixa.golpe) * (0.5 if is_same(e, a) else 1.0)
		api.setState(e, "rixa")
		e.vx = 0.0
		e.vz = 0.0
	w.events.append({"type": "provaRixa", "a": a.pid, "b": b.pid, "x": (a.x + b.x) / 2.0, "z": (a.z + b.z) / 2.0})


static func _fimRixa(e, api) -> void:
	e.corrida.rixa = null
	e.corrida.retomar = true
	api.setState(e, "corre")


## Golpes trocados sem o herói (resolvidos pelo tempo, sem física de espada: a cena anima pelo evento).
static func _rixa(w, e, dt: float, api) -> bool:
	var C = e.corrida
	var R = _tun(w).rixa
	var o = null
	for a in w.actors:
		if a.id == C.rixa:
			o = a
			break
	if o == null or not o.alive or o.get("corrida") == null or o.corrida.rixa != e.id:
		_fimRixa(e, api)
		return true
	api.damp(e, dt, 12.0)
	var dd := U.hypot(o.x - e.x, o.z - e.z)
	var yaw := atan2(o.x - e.x, o.z - e.z)
	e.yaw = api.turnTo(e.yaw, yaw, 8.0 * dt)
	if dd > R.distancia:
		api.accelerate(e, sin(yaw) * e.F.walk, cos(yaw) * e.F.walk, 10.0, dt)
	C.rixaT -= dt
	if C.rixaT <= 0.0:
		C.rixaT = entre(w, R.golpe)
		var media := 0.0
		for at in e.F.attacks:
			media += at.dmg
		media /= maxf(1.0, e.F.attacks.size())
		var dmg := U.jsround(media * R.danoK * (0.6 + w.rand.r() * 0.8))
		o.hp -= dmg
		w.events.append({"type": "rixaGolpe", "who": e.id, "alvo": o.id, "dmg": dmg, "x": o.x, "z": o.z})
		if o.hp <= 0.0:
			perderNaRixa(w, o, e)
			_fimRixa(e, api)
	return true


# ------------------------------------------------------------------------------- lobo
static func _matilha(w, e) -> Dictionary:
	if not w.has("matilhas"):
		w.matilhas = {}
	var k = e.get("enc", "")
	if not w.matilhas.has(k):
		w.matilhas[k] = {"atacante": null, "proxT": 0.0, "sentido": -1.0 if w.rand.r() < 0.5 else 1.0}
	return w.matilhas[k]


static func lobo(w, e, dt: float, api, d: float, toP: float) -> bool:
	var L = _tun(w).lobo
	var M := _matilha(w, e)
	var p = w.player
	# libera a vez se o atacante saiu do ataque
	if M.atacante != null:
		var a = null
		for x in w.actors:
			if x.id == M.atacante:
				a = x
				break
		if a == null or not a.alive or not (a.state == "approach" or a.state == "attack" or a.state == "recua"):
			M.atacante = null
			M.proxT = w.t + entre(w, L.intervalo)
	match e.state:
		"recover":
			# depois da mordida: recua
			api.setState(e, "recua")
			return true
		"recua":
			api.accelerate(e, -sin(toP) * e.F.run * L.recuoVel, -cos(toP) * e.F.run * L.recuoVel, 18.0, dt)
			e.yaw = api.turnTo(e.yaw, toP, 8.0 * dt)
			if e.st >= L.recuo:
				api.setState(e, "circle")
				e.cooldown = entre(w, L.cd)
			return true
		"enter", "idle", "circle":
			if not p.alive:
				api.damp(e, dt, 8.0)
				return true
			if e.state == "enter" and e.st < 0.3:
				return false
			if e.state != "circle":
				api.setState(e, "circle")
			# cerca: cada lobo vai para a sua vaga no anel em volta do herói; o anel gira devagar
			var n := 0
			for x in w.actors:
				if x.alive and x.get("enc") == e.get("enc"):
					n += 1
			var vaga: float = w.t * L.gira * M.sentido + int(e.get("ordem", 0)) * TAU / maxf(1.0, n)
			var tx: float = p.x + sin(vaga) * L.anel
			var tz: float = p.z + cos(vaga) * L.anel
			var mx: float = tx - e.x
			var mz: float = tz - e.z
			var l := U.hypot(mx, mz)
			var s: float = minf(e.F.run, l * 3.0)
			if l > 0.01:
				api.accelerate(e, mx / l * s, mz / l * s, 14.0, dt)
			e.yaw = api.turnTo(e.yaw, toP, 8.0 * dt)
			if M.atacante == null and w.t >= M.proxT and e.cooldown <= 0.0 and not e.get("separado"):
				# o mais perto da matilha que está pronto
				var melhor = e
				for x in w.actors:
					if x.alive and x.get("enc") == e.get("enc") and x.state == "circle" and x.cooldown <= 0.0 and api.dist2(x, p) < api.dist2(melhor, p):
						melhor = x
				M.atacante = melhor.id
				api.setState(melhor, "approach")
				return is_same(melhor, e) == false
			return true
	return false


# ------------------------------------------------------------------------------- javali
static func javali(w, e, dt: float, api, d: float, toP: float) -> bool:
	return _investidor(w, e, dt, api, d, toP, _tun(w).javali)


## Centopeia Gigante (chefe): a mesma investida do javali, mas em curva (gira `curva` rad/s atrás do
## herói durante a corrida); o corpo de segmentos é simplificado num raio longo.
static func centopeia(w, e, dt: float, api, d: float, toP: float) -> bool:
	return _investidor(w, e, dt, api, d, toP, _tun(w).centopeia)


## Investida com aviso (javali, centopeia): `J` = tabela de TUNING. Bater em árvore/pedra/parede atordoa.
static func _investidor(w, e, dt: float, api, d: float, toP: float, J: Dictionary) -> bool:
	var p = w.player
	e.investidaCd = e.get("investidaCd", entre(w, J.cdInicial)) - dt
	match e.state:
		"aviso":
			api.damp(e, dt, 14.0)
			if e.st < J.aviso - J.trava:
				e.yaw = api.turnTo(e.yaw, toP, 6.0 * dt)
			e.red = true
			if e.st >= J.aviso:
				api.setState(e, "investida")
				e.investYaw = e.yaw
				e.investDist = 0.0
				e.acertou = false
			return true
		"investida":
			# em curva: persegue o herói girando no máximo `curva` rad/s (0 = linha reta)
			if J.get("curva", 0.0) > 0.0:
				e.investYaw = api.turnTo(e.investYaw, toP, J.curva * dt)
			var yaw: float = e.investYaw
			e.yaw = yaw
			e.red = true
			var passo: float = J.vel * dt
			e.investDist += passo
			e.vx = sin(yaw) * J.vel
			e.vz = cos(yaw) * J.vel
			# árvore, pedra ou parede logo à frente?
			var ax: float = e.x + sin(yaw) * (e.radius + J.frente)
			var az: float = e.z + cos(yaw) * (e.radius + J.frente)
			if _bate(w, ax, az, e.radius * 0.6):
				_atordoar(w, e, api, ax, az, J)
				return true
			if not e.acertou and p.alive and U.hypot(p.x - e.x, p.z - e.z) < e.radius + p.radius + J.alcance and p.y < 0.9:
				e.acertou = true
				api.enemyHitsPlayer(w, e, {"dmg": J.dano, "red": true, "knock": true})
			if e.investDist >= J.distancia:
				e.red = false
				api.setState(e, "recover")
				e.cooldown = J.cdAtaque
				e.investidaCd = entre(w, J.cd)
			return true
		"atordoado":
			api.damp(e, dt, 10.0)
			e.red = false
			if e.st >= J.atordoa:
				api.setState(e, "circle")
				e.investidaCd = entre(w, J.cd)
			return true
		"enter", "idle", "circle":
			if not p.alive:
				api.damp(e, dt, 8.0)
				return true
			if e.state == "enter" and e.st < 0.3:
				return false
			if e.state != "circle":
				api.setState(e, "circle")
			e.yaw = api.turnTo(e.yaw, toP, 4.0 * dt)
			if e.investidaCd <= 0.0 and d > J.dist[0] and d < J.dist[1] and not e.get("separado"):
				api.setState(e, "aviso")
				e.glint = false
				w.events.append({"type": "enemySwing", "who": e.id, "red": true, "clip": "investida"})
				w.events.append({"type": "investidaAviso", "who": e.id, "tipo": e.type, "x": e.x, "z": e.z, "yaw": e.yaw})
				return true
			if d < J.perto and e.cooldown <= 0.0:
				api.enemyAttack(w, e, 0)
				return true
			# mantém distância de investida
			var radial: float = -1.0 if d < J.dist[0] + 1.0 else (1.0 if d > J.dist[1] - 2.0 else 0.0)
			var tx: float = sin(toP) * radial + cos(toP) * e.circleDir * 0.5
			var tz: float = cos(toP) * radial - sin(toP) * e.circleDir * 0.5
			var l := U.hypot(tx, tz)
			if l > 0.0:
				api.accelerate(e, tx / l * e.F.walk, tz / l * e.F.walk, 8.0, dt)
			return true
	return false


## Há obstáculo sólido (tronco, pedra alta, parede) ou célula bloqueada em (x, z)?
static func _bate(w, x: float, z: float, r: float) -> bool:
	var T = w.map.get("terreno")
	if T == null:
		return false
	var perto: Dictionary = T.perto(x, z, {"o": [], "s": []})
	for o in perto.o:
		if (o.get("h") == null or o.h > 1.0) and U.hypot(x - o.x, z - o.z) < o.r + r:
			return true
	for s in perto.s:
		if T.segDist(x, z, s.x1, s.z1, s.x2, s.z2).d < s.r + r:
			return true
	return T.bloqueado(x, z)


static func _atordoar(w, e, api, x: float, z: float, J: Dictionary) -> void:
	api.setState(e, "atordoado")
	e.red = false
	e.vx = 0.0
	e.vz = 0.0
	e.posture = minf(e.maxPosture - 1.0, e.posture + e.maxPosture * J.posturaBate)
	e.postureDelay = J.atordoa
	w.hitstop = maxf(w.hitstop, 0.06)
	w.events.append({"type": "investidaBate", "who": e.id, "tipo": e.type, "x": x, "z": z})


# ------------------------------------------------------------------------------- urso
static func urso(w, e, dt: float, api, d: float, toP: float) -> bool:
	var Ru = _tun(w).urso
	var p = w.player
	e.rugidoCd = e.get("rugidoCd", entre(w, Ru.cdInicial)) - dt
	match e.state:
		"rugido":
			api.damp(e, dt, 14.0)
			e.red = e.st < Ru.impacto
			if e.st >= Ru.impacto and not e.get("rugiu"):
				e.rugiu = true
				e.red = false
				w.events.append({"type": "rugido", "who": e.id, "x": e.x, "z": e.z, "r": Ru.raio})
				if p.alive and d < Ru.raio and p.iframes <= 0.0 and p.y < 0.5:
					api.setState(p, "hit")
					p.hitDur = Ru.atordoa
					p.move = null
					p.buffer = null
					p.vx = 0.0
					p.vz = 0.0
					w.events.append({"type": "atordoado", "who": p.id, "by": e.id, "dur": Ru.atordoa})
			if e.st >= Ru.dur:
				api.setState(e, "circle")
				e.rugidoCd = entre(w, Ru.cd)
			return true
		"circle", "idle":
			if p.alive and e.rugidoCd <= 0.0 and d < Ru.raio and not e.get("separado"):
				api.setState(e, "rugido")
				e.rugiu = false
				w.events.append({"type": "enemySwing", "who": e.id, "red": true, "clip": "rugido"})
				return true
			Cerebros.investir(w, e, api, d, 3)
			return false
	return false


# ------------------------------------------------------------------------------- cobra
## A cobra fica escondida enquanto dorme (prova.gd mantém `hidden` = `dormente`); acordada, ataca sozinha.
static func cobra(w, e, dt: float, api, d: float, toP: float) -> bool:
	if e.state == "circle" or e.state == "idle":
		e.yaw = api.turnTo(e.yaw, toP, 6.0 * dt)
		if w.player.alive and e.cooldown <= 0.0 and d < e.F.attacks[0].range + e.radius + 1.0:
			api.enemyAttack(w, e, 0)
			return true
		if d > 2.0:
			api.accelerate(e, sin(toP) * e.F.run, cos(toP) * e.F.run, 10.0, dt)
		else:
			api.damp(e, dt, 10.0)
		return true
	return false


# ------------------------------------------------------------------------------- aranha
## Aranha da Névoa: dorme nas copas (escondida; prova.gd mantém `hidden` = `dormente`), desce quando
## acorda e atira teia (projétil "teia": quem é atingido fica preso tun.aranha.prende s; prova.gd).
static func aranha(w, e, dt: float, api, d: float, toP: float) -> bool:
	var A = _tun(w).aranha
	var p = w.player
	e.teiaCd = e.get("teiaCd", entre(w, A.cd) * 0.5) - dt
	if not e.get("desceu") and not e.get("dormente"):
		e.desceu = true
		api.setState(e, "desce")
		w.events.append({"type": "aranhaDesce", "who": e.id, "x": e.x, "z": e.z})
		return true
	match e.state:
		"desce":
			api.damp(e, dt, 12.0)
			if e.st >= A.desce:
				api.setState(e, "circle")
			return true
		"teia":
			api.damp(e, dt, 14.0)
			e.yaw = api.turnTo(e.yaw, toP, 6.0 * dt)
			if not e.glint and e.st >= A.mira - 0.25:
				e.glint = true
				w.events.append({"type": "glint", "who": e.id})
			if e.st >= A.mira:
				e.glint = false
				Mundo.lancar(w, e, {"tipo": "teia", "yaw": toP, "vel": A.vel, "dmg": A.dano, "alcance": A.alcance, "y": 1.0, "largura": 0.3})
				e.teiaCd = entre(w, A.cd)
				api.setState(e, "circle")
			return true
		"circle", "idle", "enter":
			if not p.alive:
				return false
			if e.teiaCd <= 0.0 and d > A.dist[0] and d < A.dist[1] and not e.get("separado"):
				api.setState(e, "teia")
				e.glint = false
				return true
			if e.state == "circle":
				Cerebros.investir(w, e, api, d, 3)
			return false
	return false


# ------------------------------------------------------------------------------- morto
## Morto da Mata: luta pela IA genérica de espadachim (guarda, aparo, cadeia mtCut1→2→3, golpe vermelho).
## Aqui só o aviso do agarrão (forma: braços abertos, `agarraoAviso` ≥ 0,5 s antes do contato); o território
## (acorda a 9 m, desiste a raioCaca do posto, volta sem curar a vida) fica em mundo.gd, e o agarrão que
## acerta prende o herói em prova.gd (_lerEventos, "hurt").
static func morto(w, e, dt: float, api, d: float, toP: float) -> bool:
	if e.state == "attack":
		var la = e.get("lastAtk")
		if la != null and la.get("agarra") and not e.get("agarraAvisado"):
			e.agarraAvisado = true
			w.events.append({"type": "agarraoAviso", "who": e.id, "x": e.x, "z": e.z, "dur": la.hit})
	else:
		e.agarraAvisado = false
	# guardiões em dupla revezam: um ataca, o outro rodeia (fora do sistema de vez geral, que ignora cérebros)
	if (e.state == "circle" or e.state == "idle") and not e.get("dormente"):
		Cerebros.investir(w, e, api, d, 1)
	return false
