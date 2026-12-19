# Lâmina — simulação do combate (porte de coroas/src/lamina/sim.js; sem renderização, roda em --headless).
#
# Unidades: metros, segundos, graus só nas tabelas. Ângulo `yaw` em radianos: 0 = +Z, cresce para +X
# (yaw = atan2(dx, dz)). Tudo determinístico a partir da semente.
#
# Uso (ver sim/README.md):
#   var sim = preload("res://sim/sim.gd").new()
#   var w = sim.createWorld({seed = 1, difficulty = "normal"})        # arena (ondas)
#   sim.step(w, 1.0 / 60.0, input)                                     # input = Sim.emptyInput() + campos
#   for ev in w.events: ...                                            # eventos do quadro ({type = ...})
# Atores, mundo e eventos são Dictionary/Array com as MESMAS chaves do JS (w.actors, w.player, ...).
# A instância também é o `api` passado aos cérebros (mesmos nomes do objeto API do JS).
extends RefCounted

const U = preload("res://sim/util.gd")
const SD = preload("res://sim/sim_dados.gd")
const NevoaC = preload("res://sim/nevoa_config.gd")
const DunasC = preload("res://sim/dunas_config.gd")
const GeneralC = preload("res://sim/general_config.gd")
const NevoaB = preload("res://sim/nevoa_brain.gd")
const DunasB = preload("res://sim/dunas_brain.gd")
const GeneralB = preload("res://sim/general_brain.gd")
const Inim = preload("res://sim/jornada/dados/inimigos.gd")
const Mundo = preload("res://sim/jornada/mundo.gd")
const Cerebros = preload("res://sim/jornada/cerebros.gd")
const Equip = preload("res://sim/jornada/equipamento.gd")
# Prova da Floresta (Missão 1): ganchos mínimos marcados com «prova» abaixo
const Prova = preload("res://sim/jornada/prova.gd")
const CerebrosProva = preload("res://sim/jornada/cerebros_prova.gd")

const D2R := PI / 180.0

var TUNING: Dictionary = SD.TUNING
var WAVES: Array = SD.WAVES
var NEVOA_WAVES: Array = SD.NEVOA_WAVES
var DUNAS_WAVES: Array = SD.DUNAS_WAVES
var GENERAL_WAVES: Array = SD.GENERAL_WAVES
var DIFFICULTY: Dictionary = SD.DIFFICULTY
var FOES: Dictionary = {}
var FOLEGO: Dictionary = Equip.FOLEGO()

static var _foes_cache: Dictionary = {}

const BOW_STATES := {"shoot": true, "aim": true, "loose": true, "flurryCharge": true, "flurry": true, "triad": true, "blast": true, "thunderCharge": true, "poison": true, "ice": true}
const BOW_REACT_STATES := {"circle": true, "idle": true, "recover": true, "approach": true, "guard": true}
const AIRBORNE_OK := {"air": true, "plunge": true, "vault": true, "dead": true}

var _near := {"o": [], "s": []}


func _init() -> void:
	if _foes_cache.is_empty():
		var f: Dictionary = SD.FOES_BASE.duplicate()
		for src in [NevoaC.nevoaFoes(), DunasC.dunasFoes(), GeneralC.generalFoes(), Inim.INIMIGOS]:
			for k in src:
				f[k] = src[k]
		_foes_cache = f
	FOES = _foes_cache


# ------------------------------------------------------------------------------- utilidades (também do api)
func clamp(v: float, a: float, b: float) -> float:
	return a if v < a else (b if v > b else v)


func wrap(a: float) -> float:
	while a > PI:
		a -= PI * 2.0
	while a < -PI:
		a += PI * 2.0
	return a


func dist2(a, b) -> float:
	var dx: float = a.x - b.x
	var dz: float = a.z - b.z
	return dx * dx + dz * dz


func yawTo(a, b) -> float:
	return atan2(b.x - a.x, b.z - a.z)


const GOLPE_STATES := {"attack": true, "plunge": true, "issen": true, "finisher": true}


func setState(a, s: String) -> void:
	a.state = s
	a.st = 0.0
	# id do golpe em curso (a cena escolhe o clipe por data/golpes_clipes.json)
	if a.get("team") == "player" and not GOLPE_STATES.has(s):
		a.golpe = null


func _r(w) -> float:
	return w.rand.r()


func _rules(w, k: String) -> bool:
	var r = w.get("rules")
	return r != null and U.truthy(r.get(k))


# ------------------------------------------------------------------------------- mundo
## Mapa pequeno: pátio circular com colunas, poço e muretas.
func arenaLayout() -> Dictionary:
	var obstacles := []
	for i in 6:
		var a := (float(i) / 6.0) * PI * 2.0 + 0.26
		obstacles.append({"x": sin(a) * 10.5, "z": cos(a) * 10.5, "r": 0.75, "kind": "broken" if i % 3 == 1 else "pillar"})
	obstacles.append({"x": 0.0, "z": -4.2, "r": 1.35, "kind": "well"})
	obstacles.append({"x": 6.2, "z": 5.8, "r": 0.9, "h": 1.0, "kind": "crates"})
	obstacles.append({"x": -7.4, "z": 3.6, "r": 0.8, "h": 0.85, "kind": "rock"})
	obstacles.append({"x": -9.4, "z": -7.4, "r": 2.0, "h": 1.15, "kind": "dais"})
	var gates := []
	for i in 4:
		var a := (float(i) / 4.0) * PI * 2.0 + PI / 4.0
		gates.append({"x": sin(a) * 16.2, "z": cos(a) * 16.2, "yaw": U.wrap(a + PI)})
	return {"radius": TUNING.arena, "obstacles": obstacles, "gates": gates}


## createWorld({seed, difficulty, waves, jornada}) — `jornada` = região (regiao.gd carregar()).
func createWorld(opts: Dictionary = {}) -> Dictionary:
	var seed = opts.get("seed", 1)
	var difficulty: String = opts.get("difficulty", "normal")
	var waves = opts.get("waves", WAVES)
	var jornada = opts.get("jornada", null)
	var w := {
		"t": 0.0,
		"rand": U.Rng.new(seed),
		"diff": DIFFICULTY.get(difficulty, DIFFICULTY.normal),
		"difficulty": difficulty,
		"map": arenaLayout(),
		"actors": [],
		"events": [],
		"nextId": 1,
		"hitstop": 0.0,
		"slow": {"t": 0.0, "scale": 1.0},
		"combo": {"n": 0, "t": 0.0, "best": 0},
		"waves": waves,
		"wave": -1,
		"waveT": 1.2,
		"state": "play",
		"stats": {"hits": 0, "parries": 0, "perfectDodges": 0, "finishers": 0, "kills": 0, "damageTaken": 0.0, "bestCombo": 0, "time": 0.0, "issens": 0},
		"lock": null,
		"souls": [],
		"arrows": [],
		"rains": [],
		"nextArrow": 1,
		"mist": {"t": 0.0, "dur": 0.0, "k": 0.0},
		"waters": [],
		"rewarded": {},
		"sand": {"shots": [], "waves": [], "hands": null},
		"capture": null,
		"jornada": null,
		"rules": null,
		"gnWaves": null,
		# gancho da cena: Callable(x: float, z: float) -> float com a altura do terreno (ver alturaChao)
		"alturaEm": null,
	}
	var P = TUNING.player
	w.player = addActor(w, {
		"team": "player", "type": "kael", "x": 0.0, "z": 6.0, "yaw": PI, "hp": P.hp, "maxHp": P.hp, "posture": 0.0, "maxPosture": P.posture, "radius": P.radius, "focus": 1.0,
		"weapon": "sword", "blastAmmo": TUNING.bow.blast.ammo, "shotChain": 0, "lastFireT": -9.0, "airShotT": -1.0, "airShots": 0,
	})
	if jornada != null:
		Mundo.iniciarJornada(w, jornada, self)
		aplicarEquipamento(w)
	return w


func addActor(w, o: Dictionary) -> Dictionary:
	var a := {
		"id": w.nextId, "x": 0.0, "y": 0.0, "z": 0.0, "vx": 0.0, "vy": 0.0, "vz": 0.0, "kx": 0.0, "kz": 0.0, "state": "idle", "st": 0.0, "move": null, "moveT": 0.0, "hitDone": {},
		"buffer": null, "bufferT": 0.0, "iframes": 0.0, "blockT": -1.0, "posture": 0.0, "postureDelay": 0.0, "alive": true, "speed": 0.0,
		"flinches": 0, "flinchT": 0.0, "cooldown": 1.0, "token": false, "circleDir": 1.0, "circleT": 0.0, "chain": 0, "red": false, "glint": false,
	}
	w.nextId += 1
	for k in o:
		a[k] = o[k]
	w.actors.append(a)
	return a


func spawnWave(w) -> void:
	w.wave += 1
	var def = w.waves[w.wave]
	var gates: Array = w.map.gates
	var i := 0
	for type in def.foes:
		var F = FOES[type]
		var g = gates[(i + int(w.wave)) % gates.size()]
		var side := (floorf(float(i) / gates.size()) - 0.5) * 1.6
		var cd: float = 1.4 + _r(w) * 1.5 + i * 0.35
		var cdir := -1.0 if _r(w) < 0.5 else 1.0
		var a := addActor(w, {
			"team": "enemy", "type": type, "x": g.x + cos(g.yaw) * side, "z": g.z - sin(g.yaw) * side, "yaw": g.yaw,
			"hp": F.hp, "maxHp": F.hp, "maxPosture": F.posture, "radius": F.radius * F.scale, "F": F,
			"state": "enter", "cooldown": cd, "circleDir": cdir,
		})
		a.enterT = 0.9 + i * 0.25
		i += 1
	var p = w.player
	if p and w.wave > 0:
		p.blastAmmo = minf(TUNING.bow.blast.ammo, p.blastAmmo + TUNING.bow.blast.refill)
	var boss := false
	for t in def.foes:
		if FOES[t].get("boss"):
			boss = true
	w.events.append({"type": "wave", "index": w.wave, "name": def.name, "count": def.foes.size(), "boss": boss})


func startMove(w, a, key: String, def: Dictionary) -> void:
	# jornada: o golpe passa pela arma equipada (tempos, dano, postura, alcance, impacto, fôlego)
	if a.team == "player" and a.get("arma") != null and not def.get("especial"):
		def = Equip.golpeComArma(a.arma, key, def)
	if a.team == "player" and _rules(w, "folego"):
		var fol = def.get("folego")
		if fol == null:
			fol = FOLEGO.golpes.get(key, 10.0)
		gastarFolego(w, a, fol)
	a.ghost = U.truthy(def.get("pierce"))
	var m := {"key": key}
	for k in def:
		m[k] = def[k]
	a.move = m
	a.moveT = 0.0
	a.hitDone = {}
	a.lungeDone = 0.0
	a.leapY0 = a.get("y", 0.0)
	a.leapLanded = false
	setState(a, "attack")
	if a.team == "player":
		a.golpe = key


# ------------------------------------------------------------------------------- jornada: arma, fôlego, técnicas
## Aplica o equipamento do inventário ao jogador (arma ativa, carga, armadura).
func aplicarEquipamento(w) -> void:
	var p = w.player
	if p.get("inv") == null:
		return
	p.arma = Equip.armaDerivada(p.inv.equip.arma)
	p.mob = Equip.mobilidade(p.inv)
	p.maxStamina = FOLEGO.max
	if not p.has("stamina"):
		p.stamina = p.maxStamina
	p.stamina = minf(p.stamina, p.maxStamina)
	w.events.append({"type": "equip", "who": p.id, "arma": p.inv.equip.arma, "armadura": p.inv.equip.armadura})


## Equipa um item do inventário (arma principal, secundária ou armadura) e reaplica a carga.
func equiparItem(w, id: String, slot = null) -> bool:
	var p = w.player
	if p.get("inv") == null or not Equip.equipar(p.inv, id, slot):
		return false
	aplicarEquipamento(w)
	return true


func gastarFolego(w, p, n) -> void:
	if not _rules(w, "folego") or not (float(n) > 0.0):
		return
	p.stamina = maxf(0.0, p.stamina - n)
	p.folegoT = FOLEGO.espera
	if p.stamina <= 0.0:
		p.folegoT = FOLEGO.exausto
		w.events.append({"type": "exausto", "who": p.id, "x": p.x, "z": p.z})


func temFolego(w, p) -> bool:
	if not _rules(w, "folego") or p.stamina > 0.0:
		return true
	w.events.append({"type": "semFolego", "who": p.id, "x": p.x, "z": p.z})
	return false


## Técnica conhecida? (fora da jornada, tudo liberado)
func sabe(w, key: String) -> bool:
	var inv = w.player.get("inv")
	if inv == null or not _rules(w, "tecnicas"):
		return true
	return Mundo.golpesDe(inv).has(key)


## Golpe da cadeia liberado? Só as chaves novas (TUNING.golpesNovos) passam pelo gate da técnica.
func liberado(w, key) -> bool:
	return key == null or not TUNING.golpesNovos.has(key) or sabe(w, key)


## Escolhe o alvo do golpe: o mais perto na direção pedida (ímã de alvo).
func pickTarget(w, a, dirYaw: float, maxD: float = 5.5):
	var best = null
	var bs := INF
	for e in w.actors:
		if e.team == a.team or not e.alive or e.state == "enter" or e.get("hidden"):
			continue
		var d := sqrt(dist2(a, e))
		if d > maxD:
			continue
		var da := absf(U.wrap(yawTo(a, e) - dirYaw))
		if da > 1.4 and d > 2.2:
			continue
		var s := d + da * 2.2 + (-3.0 if e.state == "broken" else 0.0)
		if s < bs:
			bs = s
			best = e
	return best


## Entrada do jogador (um quadro). Botões *Pressed são bordas; *Held são estados.
static func emptyInput() -> Dictionary:
	return {"mx": 0.0, "mz": 0.0, "sprint": false, "light": false, "heavy": false, "heavyHeld": false, "dodge": false, "block": false, "blockPressed": false, "kick": false, "heal": false, "lock": false, "jump": false, "lightHeld": false, "swap": false, "interact": false, "aimYaw": null, "toque": false}


## Entrada com alguns campos trocados: Sim.entrada({light = true})
static func entrada(o: Dictionary) -> Dictionary:
	var i := emptyInput()
	for k in o:
		i[k] = o[k]
	return i


func step(w, rdt: float, input = null) -> void:
	if input == null:
		input = emptyInput()
	w.events.clear()
	# gancho «prova»: rede prende e lamaçal freia (sem tocar no input de quem chamou)
	if w.get("prova") != null:
		input = Prova.filtrarEntrada(w, input)
	if w.state != "play":
		w.t += rdt
		for a in w.actors:
			a.st += rdt
		return
	bufferInput(w, input)
	if w.hitstop > 0.0:
		w.hitstop -= rdt
		return
	if w.slow.t > 0.0:
		w.slow.t -= rdt
		if w.slow.t <= 0.0:
			w.slow.scale = 1.0
	var dt: float = rdt * (w.slow.scale if w.slow.t > 0.0 else 1.0)
	w.t += dt
	w.stats.time += rdt

	# ondas (na jornada os inimigos vêm dos encontros do mapa)
	if w.jornada == null:
		var nfoes := 0
		for a in w.actors:
			if a.team == "enemy" and a.alive:
				nfoes += 1
		if nfoes == 0:
			if w.wave >= w.waves.size() - 1:
				if w.wave >= 0 and w.souls.is_empty():
					w.state = "win"
					w.events.append({"type": "win"})
					return
			w.waveT -= rdt
			if w.waveT <= 0.0:
				spawnWave(w)
				w.waveT = 2.6

	if w.combo.n:
		w.combo.t += rdt
		if w.combo.t > TUNING.comboReset:
			w.combo.n = 0
	if w.lock != null:
		var l = _find(w, w.lock)
		if l == null or not l.alive or l.get("hidden") or dist2(l, w.player) > 26.0 * 26.0:
			w.lock = null

	updatePlayer(w, dt, input)
	assignTokens(w)
	# como o for-of do JS: quem entra no meio (clone, reforço) também anda neste quadro
	var arr: Array = w.actors
	var ia := 0
	while ia < arr.size():
		var a = arr[ia]
		if a.team == "enemy":
			updateEnemy(w, a, dt)
		ia += 1
	physics(w, dt)
	NevoaB.nevoaWorld(w, dt, self)
	DunasB.dunasWorld(w, dt, self)
	GeneralB.generalWorld(w, dt, self)
	updateArrows(w, dt)
	updateSouls(w, dt)
	if w.jornada != null:
		Mundo.jornadaMundo(w, dt, self, input)
		# gancho «prova»: marcos, sino, vagas, rixas, perigos
		if w.get("prova") != null:
			Prova.passo(w, dt, self, input)
	elif w.player.hp <= 0 and w.state == "play":
		w.state = "lose"
		w.events.append({"type": "lose"})


func _find(w, id):
	for a in w.actors:
		if a.id == id:
			return a
	return null


func _findAlive(w, id):
	for a in w.actors:
		if a.id == id and a.alive:
			return a
	return null


func bufferInput(w, inp) -> void:
	var p = w.player
	var press = null
	if inp.light: press = "light"
	elif inp.heavy: press = "heavy"
	elif inp.kick: press = "kick"
	elif inp.dodge: press = "dodge"
	elif inp.jump: press = "jump"
	elif inp.heal: press = "heal"
	elif inp.swap: press = "swap"
	if press == null and inp.blockPressed and p.weapon == "bow":
		press = "blast"
	if press != null:
		p.buffer = press
		p.bufferT = 0.0
		p.bufferDir = moveYaw(inp, p.yaw)
	if inp.blockPressed:
		p.blockPress = w.t
	# assistência de aparo no toque (janela TUNING.parryWindowToque)
	p.toque = U.truthy(inp.get("toque"))
	if inp.lock:
		if w.lock != null:
			w.lock = null
		else:
			var t = pickTarget(w, p, p.yaw, 18.0)
			w.lock = t.id if t != null else null


func moveYaw(inp, fallback: float) -> float:
	return atan2(inp.mx, inp.mz) if U.hypot(inp.mx, inp.mz) > 0.2 else fallback


func _mob(p, k: String, def: float = 1.0) -> float:
	var M = p.get("mob")
	return def if M == null else float(M.get(k, def))


# ------------------------------------------------------------------------------- jogador
func updatePlayer(w, dt: float, inp) -> void:
	var p = w.player
	var P = TUNING.player
	p.st += dt
	p.bufferT += dt
	# a esquiva fica guardada só TUNING.dodge.buffer; o resto, TUNING.bufferT
	if p.bufferT > (TUNING.dodge.buffer if p.buffer == "dodge" else TUNING.bufferT):
		p.buffer = null
	if p.iframes > 0.0:
		p.iframes -= dt
	if p.get("dodgeCd", 0.0) > 0.0:
		p.dodgeCd -= dt
	if p.get("counterT", 0.0) > 0.0:
		p.counterT -= dt
	p.postureDelay -= dt
	if p.postureDelay <= 0.0 and p.state != "block":
		p.posture = maxf(0.0, p.posture - P.postureRegen * dt)
	if _rules(w, "folego"):
		if p.get("folegoT", 0.0) > 0.0:
			p.folegoT -= dt
		elif p.state != "attack" and p.state != "dodge" and p.state != "charge" and not p.get("sprinting"):
			p.stamina = minf(p.maxStamina, p.stamina + FOLEGO.regen * _mob(p, "folego") * (FOLEGO.regenGuarda if p.state == "block" else 1.0) * dt)
	if not p.alive:
		return
	if p.state == "captured":
		p.vx = 0.0
		p.vz = 0.0
		p.buffer = null
		return

	var mag := minf(1.0, U.hypot(inp.mx, inp.mz))
	var lockT = _find(w, w.lock) if w.lock != null else null
	var free: bool = p.state == "idle" or p.state == "move" or p.state == "block"

	# no ar: controle reduzido; corte ou forte vira o ataque aéreo
	if p.state == "air":
		var J = TUNING.jump
		var b = p.buffer
		if p.weapon == "bow":
			airBow(w, p, dt, inp, lockT)
		elif b == "heavy" and not p.get("airSpun") and sabe(w, "JG") and p.y - groundAt(w, p.x, p.z) > 0.45:
			p.buffer = null
			p.airSpun = true
			startMove(w, p, "JG", TUNING.moves.JG)
			aimMove(w, p, yawTo(p, lockT) if lockT != null else p.yaw)
			w.events.append({"type": "swing", "who": p.id, "move": "JG"})
			w.events.append({"type": "leap", "who": p.id, "move": "JG", "x": p.x, "z": p.z, "y": p.y})
			return
		elif (b == "light" or b == "heavy") and sabe(w, "P") and p.y - groundAt(w, p.x, p.z) > 0.3:
			p.buffer = null
			startPlunge(w, p, lockT)
			return
		if mag > 0.1:
			var my := atan2(inp.mx, inp.mz)
			var s := maxf(p.get("airSpeed", 0.0), P.run * mag)
			accelerate(p, sin(my) * s, cos(my) * s, J.airAccel, dt)
			p.yaw = turnTo(p.yaw, yawTo(p, lockT) if lockT != null else my, 5.0 * dt)
		return
	if p.state == "plunge":
		runPlunge(w, p, dt)
		if not (p.plungeLand >= 0.0 and p.st - p.plungeLand >= TUNING.moves.P.cancel and p.buffer != null):
			return
	if p.state == "vault":
		runVault(w, p, dt)
		return

	# arco: estados de tiro
	if BOW_STATES.has(p.state):
		var cut: bool = (p.buffer == "dodge" and not (p.get("dodgeCd", 0.0) > 0.0)) or p.buffer == "jump" or p.buffer == "swap" or \
			((p.state == "shoot" or p.state == "triad" or p.state == "blast" or p.state == "loose" or p.state == "poison" or p.state == "ice") and p.buffer != null and p.st >= bowCancel(p.state))
		if not cut:
			runBow(w, p, dt, inp, lockT, mag)
			return

	# carga do golpe forte (segurar)
	if p.state == "charge":
		p.yaw = turnTo(p.yaw, yawTo(p, lockT) if lockT != null else moveYaw(inp, p.yaw), 6.0 * dt)
		var spin: bool = p.st >= TUNING.chargeMin and sabe(w, "HC")
		if not inp.heavyHeld or p.st > 0.95 or (not sabe(w, "HC") and p.st >= TUNING.chargeMin):
			startMove(w, p, "HC" if spin else "H", TUNING.moves["HC" if spin else "H"])
		if p.state == "attack":
			aimMove(w, p, p.yaw)
			w.events.append({"type": "swing", "who": p.id, "move": p.move.key})
			foesReact(w, p)
		damp(p, dt, P.decel)
		return

	# ação pronta para ser trocada? (livre ou na janela de cancelamento)
	var cancelable: bool = free or BOW_STATES.has(p.state) \
		or (p.state == "swap" and p.st >= TUNING.bow.swap.dur * 0.8) \
		or (p.state == "attack" and p.moveT >= p.move.cancel) \
		or (p.state == "dodge" and p.st >= TUNING.dodge.cancel) \
		or (p.state == "duck" and p.st >= TUNING.duck.cancel) \
		or p.state == "land" or p.state == "plunge" \
		or (p.state == "hit" and p.st > 0.32 and p.buffer == "dodge")
	if cancelable and p.buffer != null:
		var b: String = p.buffer
		var dirYaw: float = U.nz(p.get("bufferDir"), p.yaw)
		var dodgeReady: bool = not (p.get("dodgeCd", 0.0) > 0.0)
		if b == "jump":
			p.buffer = null
			if not temFolego(w, p):
				return
			if p.weapon == "sword" and sabe(w, "JA") and p.state == "attack" and p.move != null and not p.move.get("leap") and p.moveT >= p.move.hit and p.y - groundAt(w, p.x, p.z) < 0.2:
				p.airSpun = false
				startMove(w, p, "JA", TUNING.moves.JA)
				aimMove(w, p, yawTo(p, lockT) if lockT != null else dirYaw)
				w.events.append({"type": "swing", "who": p.id, "move": "JA"})
				w.events.append({"type": "leap", "who": p.id, "move": "JA", "x": p.x, "z": p.z, "y": p.y})
				foesReact(w, p)
				return
			gastarFolego(w, p, FOLEGO.pulo)
			startJump(w, p, inp, dirYaw)
			return
		if b == "swap":
			p.buffer = null
			setState(p, "swap")
			p.move = null
			p.swapped = false
			w.events.append({"type": "swapStart", "who": p.id, "to": "sword" if p.weapon == "bow" else "bow"})
			return
		if p.weapon == "bow" and (b == "light" or b == "heavy" or b == "blast"):
			p.buffer = null
			startBow(w, p, b, dirYaw, lockT, inp)
			return
		if b == "dodge" and dodgeReady and not temFolego(w, p):
			p.buffer = null
		elif b == "dodge" and dodgeReady and U.hypot(inp.mx, inp.mz) <= 0.2 and p.weapon != "bow":
			# sem direção: abaixa no lugar, debaixo do golpe
			p.buffer = null
			if lockT != null:
				p.yaw = yawTo(p, lockT)
			p.perfectChecked = false
			p.move = null
			setState(p, "duck")
			p.duckAt = w.t
			p.iframes = TUNING.duck.iframes
			gastarFolego(w, p, FOLEGO.abaixar)
			w.events.append({"type": "duck", "who": p.id, "x": p.x, "z": p.z})
		elif b == "dodge" and dodgeReady:
			p.buffer = null
			var yaw: float = atan2(inp.mx, inp.mz) if U.hypot(inp.mx, inp.mz) > 0.2 else p.yaw + PI
			p.dodgeYaw = yaw
			p.dodgeRel = U.wrap(yaw - p.yaw)
			p.dodgeFrom = {"x": p.x, "z": p.z}
			p.perfectChecked = false
			setState(p, "dodge")
			p.iframes = TUNING.dodge.iframes
			p.dodgeDist = TUNING.dodge.dist * _mob(p, "esquiva")
			p.dodgeDur = TUNING.dodge.dur * _mob(p, "esquivaTempo")
			gastarFolego(w, p, FOLEGO.esquiva)
			w.events.append({"type": "dodge", "who": p.id, "rel": p.dodgeRel})
		elif (b == "light" or b == "heavy" or b == "kick") and not temFolego(w, p):
			p.buffer = null
		elif b == "heavy" and inp.block and p.get("arma") != null and p.weapon == "sword" and Equip.especialDaArma(p.arma) != null:
			# técnica da arma: segurar a defesa e apertar △
			p.buffer = null
			var m = Equip.especialDaArma(p.arma)
			startMove(w, p, "S", m)
			aimMove(w, p, yawTo(p, lockT) if lockT != null else dirYaw)
			w.events.append({"type": "swing", "who": p.id, "move": "S", "heavy": U.truthy(m.get("heavy")), "especial": m.especial})
			foesReact(w, p)
		elif b == "light" or b == "heavy" or b == "kick":
			p.buffer = null
			# Golpe do Clarão: □ no instante do golpe inimigo
			var iss = issenTarget(w, p) if b == "light" and sabe(w, "issen") else null
			if iss != null:
				startIssen(w, p, iss)
				return
			var broken = null
			for e in w.actors:
				if e.team == "enemy" and e.alive and e.state == "broken" and dist2(p, e) < TUNING.finisher.range * TUNING.finisher.range:
					broken = e
					break
			var fromDuck: bool = sabe(w, "U") and (p.state == "duck" or w.t - p.get("duckAt", -9.0) < TUNING.duck.dur + TUNING.duck.follow)
			if b == "light" and broken != null:
				startFinisher(w, p, broken)
				return
			var key: String
			if b == "light":
				if fromDuck: key = "U"
				elif p.get("counterT", 0.0) > 0.0: key = "C"
				elif sabe(w, "DL") and (p.state == "dodge" or w.t - p.get("dodgeEnd", -9.0) < TUNING.dodgeFollow): key = "DL"
				elif p.state == "move" and p.get("sprinting") and p.speed > 5.5: key = "R"
				elif p.state == "attack" and p.move.get("next") and liberado(w, p.move.next): key = p.move.next
				else: key = "L1"
				p.counterT = 0.0
			elif b == "kick":
				key = "K"
			elif b == "heavy" and (fromDuck or p.get("counterT", 0.0) > 0.0):
				key = "T"
				p.counterT = 0.0
			elif b == "heavy" and sabe(w, "JF") and leapReady(w, p, inp, lockT):
				key = "JF"
			elif p.state == "attack" and p.move.get("nextH") and liberado(w, p.move.nextH):
				key = p.move.nextH
			else:
				# forte: segurar carrega
				setState(p, "charge")
				p.move = null
				w.events.append({"type": "charge", "who": p.id})
				return
			p.duckAt = -9.0
			p.dodgeEnd = -9.0
			startMove(w, p, key, TUNING.moves[key])
			aimMove(w, p, yawTo(p, lockT) if lockT != null else dirYaw)
			w.events.append({"type": "swing", "who": p.id, "move": key, "heavy": U.truthy(p.move.get("heavy"))})
			if key == "JF":
				w.events.append({"type": "leap", "who": p.id, "move": key, "x": p.x, "z": p.z, "y": p.y})
			foesReact(w, p)
		elif b == "heal" and (p.focus >= 1.0 or (p.get("inv") != null and p.inv.ervas > 0)) and p.hp < p.maxHp:
			p.buffer = null
			setState(p, "heal")
			p.healed = false
			w.events.append({"type": "healStart", "who": p.id})

	match p.state:
		"idle", "move", "block":
			var blocking: bool = inp.block and p.weapon != "bow"
			if blocking and p.state != "block":
				setState(p, "block")
				if not p.has("blockPress") or w.t - p.blockPress > 0.05:
					p.blockPress = w.t
			elif not blocking and p.state == "block":
				setState(p, "move" if mag > 0.1 else "idle")
			var blk: bool = p.state == "block"
			var speed := 0.0
			var yawWant: float = p.yaw
			if mag > 0.1:
				var my := atan2(inp.mx, inp.mz)
				var M = p.get("mob")
				var canSprint: bool = inp.sprint and (not _rules(w, "folego") or p.stamina > 0.0)
				if blk:
					speed = 1.8 * mag * _mob(p, "passoCombate")
				elif lockT != null:
					speed = (TUNING.bow.strafe if p.weapon == "bow" else P.strafe) * mag * (M.passoCombate * M.corrida if M != null else 1.0)
				elif canSprint:
					speed = P.sprint * (0.85 if p.weapon == "bow" else 1.0) * _mob(p, "corrida")
				else:
					speed = P.run * maxf(0.4, mag) * _mob(p, "corrida")
				if canSprint and lockT == null and not blk and _rules(w, "folego"):
					gastarFolego(w, p, FOLEGO.corrida * dt)
				if lockT != null and not inp.sprint:
					yawWant = yawTo(p, lockT)
				else:
					yawWant = yawTo(p, lockT) if blk and lockT != null else my
				accelerate(p, sin(my) * speed, cos(my) * speed, P.accel * _mob(p, "aceleracao"), dt)
				if not blk:
					p.state = "move"
			else:
				if lockT != null:
					yawWant = yawTo(p, lockT)
				damp(p, dt, P.decel)
				if not blk and p.state == "move" and U.hypot(p.vx, p.vz) < 0.3:
					p.state = "idle"
			p.sprinting = inp.sprint and lockT == null and mag > 0.1 and (not _rules(w, "folego") or p.stamina > 0.0)
			p.yaw = turnTo(p.yaw, yawWant, P.turn * _mob(p, "giro") * dt)
		"attack":
			p.moveT += dt
			runLunge(w, p, dt)
			var m = p.move
			if m.get("leap"):
				runLeap(w, p)
			if m.get("hits"):
				var i := 0
				for h in m.hits:
					if p.moveT >= h.t and not p.hitDone.has(-1 - i):
						p.hitDone[-1 - i] = true
						resolveSwing(w, p, U.spread(m, h))
					i += 1
			elif p.moveT >= m.hit and not p.hitDone.has(-1):
				p.hitDone[-1] = true
				resolveSwing(w, p)
			if p.moveT >= m.dur:
				p.move = null
				p.ghost = false
				# o Salto Ascendente termina no alto: continua o pulo
				if m.get("leap") and m.leap.get("rise"):
					setState(p, "air")
					p.vy = 0.6
					p.airSpeed = 0.0
					p.airShots = 0
					p.airShotT = -1.0
				else:
					setState(p, "idle")
		"dodge":
			var D = TUNING.dodge
			var dur: float = U.nz(p.get("dodgeDur"), D.dur)
			var dist: float = U.nz(p.get("dodgeDist"), D.dist)
			var u0 := U.clamp((p.st - dt) / dur, 0.0, 1.0)
			var u1 := U.clamp(p.st / dur, 0.0, 1.0)
			var d := ((1.0 - pow(1.0 - u1, 2.4)) - (1.0 - pow(1.0 - u0, 2.4))) * dist
			p.vx = 0.0
			p.vz = 0.0
			slide(w, p, sin(p.dodgeYaw) * d, cos(p.dodgeYaw) * d)
			if p.st >= dur:
				setState(p, "idle")
				p.dodgeCd = D.cooldown
				p.dodgeEnd = w.t
		"duck":
			var D = TUNING.duck
			var u0 := U.clamp((p.st - dt) / 0.2, 0.0, 1.0)
			var u1 := U.clamp(p.st / 0.2, 0.0, 1.0)
			var d: float = (U.smooth(u1) - U.smooth(u0)) * D.slide
			p.vx = 0.0
			p.vz = 0.0
			slide(w, p, sin(p.yaw) * d, cos(p.yaw) * d)
			if p.st >= D.dur:
				setState(p, "idle")
				p.dodgeCd = TUNING.dodge.cooldown
		"issen":
			runIssen(w, p, dt)
		"heal":
			damp(p, dt, P.decel)
			if not p.healed and p.st >= TUNING.heal.at:
				p.healed = true
				if p.focus >= 1.0:
					p.focus -= 1.0
				elif p.get("inv") != null and p.inv.ervas > 0:
					p.inv.ervas -= 1
				var amt := U.jsround(p.maxHp * P.healFrac)
				p.hp = minf(p.maxHp, p.hp + amt)
				w.events.append({"type": "heal", "who": p.id, "amount": amt})
			if p.st >= TUNING.heal.dur:
				setState(p, "idle")
		"hit":
			damp(p, dt, 14.0)
			if p.st >= p.hitDur:
				setState(p, "idle")
		"land":
			damp(p, dt, P.decel * (1.0 if p.hardLand else 0.4))
			if p.st >= (TUNING.jump.landHard if p.hardLand else TUNING.jump.land):
				setState(p, "move" if mag > 0.1 else "idle")
		"plunge":
			setState(p, "idle")
		"guardBroken":
			damp(p, dt, 10.0)
			if p.st >= 1.1:
				setState(p, "idle")
		"pegar":
			damp(p, dt, P.decel)
			if p.st >= 0.7:
				setState(p, "idle")
		"descanso":
			damp(p, dt, P.decel)
			if p.st >= 1.8:
				setState(p, "idle")
		"down":
			damp(p, dt, 8.0)
			if p.st >= 1.05:
				setState(p, "getup")
				p.iframes = 0.75
		"getup":
			if p.st >= 0.7:
				setState(p, "idle")
		"finisher":
			runFinisher(w, p, dt)
		"swap":
			damp(p, dt, P.decel)
			if not p.swapped and p.st >= TUNING.bow.swap.at:
				p.swapped = true
				p.weapon = "sword" if p.weapon == "bow" else "bow"
				p.shotChain = 0
				w.events.append({"type": "swap", "who": p.id, "weapon": p.weapon})
			if p.st >= TUNING.bow.swap.dur:
				setState(p, "idle")


# ------------------------------------------------------------------------------- pulo e escalada
## Obstáculos a considerar perto de (x, z): todos na arena; na jornada, os do índice espacial.
func obstaculos(w, x: float, z: float) -> Array:
	var T = w.map.get("terreno")
	return T.perto(x, z, _near).o if T != null else w.map.obstacles


## Altura do chão sob um ponto (topo de pedra, caixotes, estrado).
func groundAt(w, x: float, z: float) -> float:
	var T = w.map.get("terreno")
	if T != null:
		return T.topoObstaculo(x, z)
	var g := 0.0
	for o in obstaculos(w, x, z):
		var h = o.get("h")
		if h == null or h <= g:
			continue
		var dx: float = x - o.x
		var dz: float = z - o.z
		if dx * dx + dz * dz < o.r * o.r:
			g = h
	return g


## Altura absoluta do chão (terreno) em x, z. A simulação guarda `y` RELATIVO a este chão (como o
## JS: no plano é 0; na jornada é a altura do terreno da região). A cena desenha o ator em
## Vector3(a.x, alturaChao(w, a.x, a.z) + a.y, a.z). Fonte: `w.alturaEm` (Callable posto pela cena),
## senão o terreno da jornada (`w.map.terreno.alturaEm`), senão 0. `groundAt` continua relativo
## (topo dos obstáculos sobre esse chão).
func alturaChao(w, x: float, z: float) -> float:
	var f = w.get("alturaEm")
	if f is Callable and f.is_valid():
		return f.call(x, z)
	var T = w.map.get("terreno")
	if T != null:
		return T.alturaEm(x, z)
	return 0.0


## Borda alcançável à frente (para subir com a mão).
func findLedge(w, p, yaw: float):
	var V = TUNING.vault
	var best = null
	var bd := INF
	for o in obstaculos(w, p.x, p.z):
		if o.get("h") == null:
			continue
		var dh: float = o.h - p.y
		if dh < V.minH or dh > V.maxH:
			continue
		var d := U.hypot(o.x - p.x, o.z - p.z)
		var gap: float = d - o.r - p.radius
		if gap > V.reach:
			continue
		if absf(U.wrap(atan2(o.x - p.x, o.z - p.z) - yaw)) > 1.15 and gap > 0.05:
			continue
		if gap < bd:
			bd = gap
			best = o
	return best


func startJump(w, p, inp, dirYaw: float) -> void:
	var ledge = findLedge(w, p, dirYaw)
	if ledge != null:
		startVault(w, p, ledge, false)
		return
	setState(p, "air")
	p.airSpun = false
	p.move = null
	p.airShots = 0
	p.airShotT = -1.0
	p.vy = TUNING.jump.v0
	p.airSpeed = U.hypot(p.vx, p.vz)
	p.jumpFrom = p.y
	w.events.append({"type": "jump", "who": p.id, "x": p.x, "z": p.z})


func startVault(w, p, o, fromAir: bool) -> void:
	var V = TUNING.vault
	var dx: float = p.x - o.x
	var dz: float = p.z - o.z
	var l := U.hypot(dx, dz)
	if l == 0.0:
		l = 1.0
	var inset := maxf(0.0, o.r - 0.6)
	setState(p, "vault")
	p.move = null
	p.vaultDur = V.durAir if fromAir else V.dur
	p.vFrom = {"x": p.x, "y": p.y, "z": p.z}
	p.vTo = {"x": o.x + (dx / l) * inset, "y": o.h, "z": o.z + (dz / l) * inset}
	p.yaw = atan2(-dx, -dz)
	p.vx = 0.0; p.vz = 0.0; p.vy = 0.0; p.kx = 0.0; p.kz = 0.0
	w.events.append({"type": "vault", "who": p.id, "x": p.x, "z": p.z, "h": o.h, "air": fromAir})


func runVault(w, p, dt: float) -> void:
	var u := U.clamp(p.st / p.vaultDur, 0.0, 1.0)
	var a = p.vFrom
	var b = p.vTo
	var uy := U.smooth(U.clamp(u / 0.62, 0.0, 1.0))
	var ux := U.smooth(U.clamp((u - 0.22) / 0.78, 0.0, 1.0))
	p.y = a.y + (b.y - a.y) * uy + sin(PI * U.clamp(u / 0.8, 0.0, 1.0)) * 0.18
	p.x = a.x + (b.x - a.x) * ux
	p.z = a.z + (b.z - a.z) * ux
	p.vx = 0.0; p.vz = 0.0; p.vy = 0.0
	if u >= 1.0:
		p.y = b.y
		p.hardLand = false
		setState(p, "land")


func startPlunge(w, p, lockT) -> void:
	setState(p, "plunge")
	var t = lockT if lockT != null else pickTarget(w, p, p.yaw, 4.5)
	p.target = t.id if t != null else null
	if t != null:
		p.yaw = yawTo(p, t)
	p.move = U.spread({"key": "P"}, TUNING.moves.P)
	p.golpe = "P"
	p.plungeLand = -1.0
	p.vy = 2.2
	w.events.append({"type": "swing", "who": p.id, "move": "P"})


## Queda do ataque aéreo: procura o alvo embaixo; o golpe sai ao tocar o chão.
func runPlunge(w, p, dt: float) -> void:
	if p.plungeLand >= 0.0:
		damp(p, dt, 30.0)
		if p.st - p.plungeLand >= TUNING.moves.P.dur:
			p.move = null
			setState(p, "idle")
		return
	var t = _findAlive(w, p.target) if p.get("target") != null else null
	if t != null:
		var d := sqrt(dist2(p, t))
		var want := maxf(0.0, d - t.radius - 0.7)
		var s := minf(want / 0.2, 7.0)
		accelerate(p, sin(yawTo(p, t)) * s, cos(yawTo(p, t)) * s, 40.0, dt)
		p.yaw = turnTo(p.yaw, yawTo(p, t), 10.0 * dt)
	else:
		damp(p, dt, 6.0)


## Chamado pela física quando o jogador toca o chão.
func landed(w, p, vy: float) -> void:
	if p.state == "plunge" and p.plungeLand < 0.0:
		p.plungeLand = p.st
		p.vx = 0.0
		p.vz = 0.0
		var m = p.move
		var n := 0
		for e in w.actors.duplicate():
			if e.team == p.team or not e.alive or e.state == "enter" or e.state == "executed":
				continue
			if absf(e.y - p.y) > 1.4:
				continue
			if sqrt(dist2(p, e)) - e.radius > m.range:
				continue
			n += 1
			hitEnemy(w, p, e, m)
		w.hitstop = maxf(w.hitstop, TUNING.hitstop.heavy)
		w.events.append({"type": "plunge", "who": p.id, "x": p.x, "z": p.z, "hits": n})
		return
	p.airShotT = -1.0
	p.airShots = 0
	p.airSpun = false
	if p.state == "air":
		p.hardLand = vy < -10.0
		setState(p, "land")
		p.vx *= 0.5
		p.vz *= 0.5
		w.events.append({"type": "land", "who": p.id, "x": p.x, "z": p.z, "hard": p.hardLand})


## Inimigo cuja lâmina está a ponto de acertar o jogador (janela do Golpe do Clarão).
func issenTarget(w, p):
	var I = TUNING.issen
	if p.weapon == "bow" or p.y > 0.4:
		return null
	var best = null
	var bt := 9.0
	for e in w.actors:
		if e.team != "enemy" or not e.alive or e.state != "attack" or e.move == null or e.get("issenImmune", -9.0) > w.t:
			continue
		var left: float = e.move.hit - e.moveT
		if left < 0.0 or left > I.window:
			continue
		var d := sqrt(dist2(p, e))
		if d > e.move.range + p.radius + I.reach:
			continue
		var da := absf(U.wrap(yawTo(e, p) - e.yaw))
		if da > (e.move.arc / 2.0) * D2R + 0.35 and d > 1.2:
			continue
		if left < bt:
			bt = left
			best = e
	return best


func startIssen(w, p, first) -> void:
	var I = TUNING.issen
	var list := [first]
	var others := []
	for e in w.actors:
		if not is_same(e, first) and e.team == "enemy" and e.alive and e.state == "attack" and dist2(p, e) < I.chainR * I.chainR:
			others.append(e)
	U.sort_by(others, func(e): return dist2(p, e))
	for e in others:
		if list.size() <= I.chainMax:
			list.append(e)
	for e in list:
		setState(e, "issenHeld")
		e.move = null
		e.red = false
		e.glint = false
	p.move = null
	p.counterT = 0.0
	p.duckAt = -9.0
	var ids := []
	for e in list:
		ids.append(e.id)
	p.issen = {"list": ids, "i": 0}
	setState(p, "issen")
	p.golpe = "issen"
	p.yaw = yawTo(p, first)
	p.iframes = I.first + I.step * list.size() + I.end
	p.vx = 0.0
	p.vz = 0.0
	w.stats.issens += 1
	w.slow = {"t": 0.35 + I.step * list.size(), "scale": 0.3}
	w.events.append({"type": "issen", "who": p.id, "by": first.id, "n": list.size(), "x": p.x, "z": p.z, "dir": p.yaw})


func runIssen(w, p, dt: float) -> void:
	var I = TUNING.issen
	var s = p.get("issen")
	damp(p, dt, 20.0)
	if s != null and s.i < s.list.size() and p.st >= I.first + s.i * I.step:
		var e = _find(w, s.list[s.i])
		s.i += 1
		if e != null and e.alive:
			var dir := yawTo(p, e)
			p.yaw = dir
			var d: float = sqrt(dist2(p, e)) - p.radius - e.radius - 0.55
			if d > 0.0:
				slide(w, p, sin(dir) * d, cos(dir) * d)
			issenStrike(w, p, e, dir, s.i)
	if s == null or p.st >= I.first + s.list.size() * I.step + I.end:
		p.issen = null
		setState(p, "idle")


func issenStrike(w, p, e, dir: float, n: int) -> void:
	var I = TUNING.issen
	var F = e.F
	var dmg: float = I.dmgBoss if F.get("boss") else (I.dmgArmor if F.armor >= 1.0 else e.hp)
	e.hp -= dmg
	_comboHit(w)
	p.focus = minf(TUNING.player.focusMax, p.focus + I.focus)
	w.hitstop = maxf(w.hitstop, 0.12)
	w.events.append({"type": "issenHit", "who": e.id, "by": p.id, "dmg": dmg, "n": n, "dir": dir, "x": e.x, "z": e.z, "kill": e.hp <= 0.0})
	if e.hp <= 0.0:
		kill(w, e, dir, 2.4)
	elif F.get("issenStagger"):
		e.issenImmune = w.t + F.get("issenCd", 0.0)
		e.posture = minf(e.maxPosture - 1.0, e.posture + e.maxPosture * F.issenStagger)
		e.postureDelay = 1.6
		setState(e, "stagger")
		e.hitHeavy = true
		knock(e, dir, 1.4)
	else:
		e.posture = e.maxPosture
		breakPosture(w, e, dir)


func _comboHit(w) -> void:
	w.stats.hits += 1
	w.combo.n += 1
	w.combo.t = 0.0
	w.combo.best = maxi(w.combo.best, w.combo.n)
	w.stats.bestCombo = w.combo.best


func aimMove(w, p, dirYaw: float) -> void:
	var k: String = p.move.key
	var t = pickTarget(w, p, dirYaw, 7.0 if k == "C" else (8.5 if k == "JF" else 5.5))
	p.target = t.id if t != null else null
	p.yaw = yawTo(p, t) if t != null else dirYaw
	if k == "JF":
		p.lungeLen = U.clamp(sqrt(dist2(p, t)) - p.radius - t.radius - 0.6, 1.2, 5.2) if t != null else p.move.lunge
		return
	if t != null:
		var d: float = sqrt(dist2(p, t)) - p.radius - t.radius
		p.lungeLen = U.clamp(d - 0.55, 0.0, maxf(p.move.lunge, p.move.lunge * 2.2 if d > 3.0 else p.move.lunge))
	else:
		p.lungeLen = p.move.lunge * 0.6


## △ vira Salto Fendente: correndo, ou com alvo travado a meia distância empurrando para ele.
func leapReady(w, p, inp, lockT) -> bool:
	if p.weapon != "sword" or (p.state != "move" and p.state != "idle"):
		return false
	if p.get("sprinting") and p.speed > 5.5:
		return true
	if lockT == null or U.hypot(inp.mx, inp.mz) < 0.5:
		return false
	var d := sqrt(dist2(p, lockT))
	return d > 3.2 and d < 8.5 and absf(U.wrap(atan2(inp.mx, inp.mz) - yawTo(p, lockT))) < 0.8


func runLeap(w, p) -> void:
	var L = p.move.leap
	var u := U.clamp((p.moveT - L.t0) / (L.t1 - L.t0), 0.0, 1.0)
	var g := groundAt(w, p.x, p.z)
	var y: float
	if L.get("rise"):
		y = p.leapY0 + L.h * sin((u * PI) / 2.0)
	else:
		y = p.leapY0 + (g - p.leapY0) * u + L.h * sin(PI * u)
	p.y = g if (not L.get("rise") and u >= 1.0) else maxf(g, y)
	p.vy = 0.0
	if not L.get("rise") and u >= 1.0 and not p.leapLanded:
		p.leapLanded = true
		w.events.append({"type": "leapLand", "who": p.id, "move": p.move.key, "x": p.x, "z": p.z, "y": g})


func runLunge(w, a, dt: float) -> void:
	var m = a.move
	var t0: float = m.lungeT[0]
	var t1: float = m.lungeT[1]
	var u0 := U.clamp((a.moveT - dt - t0) / (t1 - t0), 0.0, 1.0)
	var u1 := U.clamp((a.moveT - t0) / (t1 - t0), 0.0, 1.0)
	var d: float = (U.smooth(u1) - U.smooth(u0)) * U.nz(a.get("lungeLen"), m.lunge)
	a.vx = 0.0
	a.vz = 0.0
	if d > 0.0:
		var t = _find(w, a.target) if a.get("target") != null else null
		if t != null and a.moveT < m.hit:
			a.yaw = turnTo(a.yaw, yawTo(a, t), 12.0 * dt)
		slide(w, a, sin(a.yaw) * d, cos(a.yaw) * d)


## Aplica o golpe do jogador em todos os inimigos dentro do arco.
func resolveSwing(w, p, m = null) -> void:
	if m == null:
		m = p.move
	var any := false
	for e in w.actors.duplicate():
		if e.team == p.team or not e.alive or e.state == "executed" or e.get("hidden"):
			continue
		if e.state == "enter" and w.jornada == null:
			continue
		if absf(e.y - p.y) > 1.4:
			continue
		var d: float = sqrt(dist2(p, e)) - e.radius
		if d > m.range:
			continue
		if w.jornada != null and Mundo.separados(w.map.terreno, p, e):
			continue
		var da := absf(U.wrap(yawTo(p, e) - p.yaw))
		if da > (m.arc / 2.0) * D2R and d > 0.6:
			continue
		any = true
		hitEnemy(w, p, e, m)
	if not any:
		w.events.append({"type": "whiff", "who": p.id, "move": m.key})


func hitEnemy(w, p, e, m) -> void:
	var F = e.F
	if w.jornada != null:
		m = Mundo.antesDoGolpe(w, p, e, m, self)
	var dirYaw := yawTo(p, e)
	# Escudo de Areia erguido
	if e.get("shieldUp") and DunasB.shieldCovers(e, dirYaw + PI):
		var q = DunasB.shieldPoint(e, dirYaw + PI)
		e.shield.hits += 1
		knock(p, dirYaw + PI, 0.5)
		w.hitstop = maxf(w.hitstop, TUNING.hitstop.block)
		w.events.append({"type": "duShieldHit", "who": e.id, "by": p.id, "x": q.x, "y": 1.2, "z": q.z, "dir": dirYaw})
		return
	if F.get("autoGuard") and DunasB.autoGuard(w, e, "kick" if m.get("kick") else ("heavy" if m.get("heavy") else "light"), dirYaw, 1.15, self):
		knock(p, dirYaw + PI, 0.35)
		w.hitstop = maxf(w.hitstop, TUNING.hitstop.block)
		return
	if F.get("swordGuard") and GeneralB.swordGuard(w, e, m, dirYaw, self):
		return
	var front := absf(U.wrap(e.yaw - (dirYaw + PI))) < 1.2
	var guarding: bool = front and (e.state == "guard" or ((e.state == "circle" or e.state == "idle" or e.state == "recover") and _r(w) < F.guard * 0.5))
	# gancho «prova» (R4): no impasse o duelista apara `aparaChance` dos golpes (o sorteio só existe nele)
	if not guarding and front and e.get("aparaChance", 0.0) > 0.0 and _r(w) < e.aparaChance:
		guarding = true
	if guarding and not m.get("guardBreak") and not m.get("unblockable"):
		e.posture += m.post * 0.5
		e.postureDelay = 1.2
		setState(e, "guard")
		e.guardHits = e.get("guardHits", 0) + 1
		e.yaw = dirYaw + PI
		knock(e, dirYaw, 0.35)
		knock(p, dirYaw + PI, 0.35)
		w.hitstop = maxf(w.hitstop, TUNING.hitstop.block)
		w.events.append({"type": "deflect", "who": e.id, "by": p.id, "x": (p.x + e.x) / 2.0, "z": (p.z + e.z) / 2.0})
		if e.posture >= e.maxPosture:
			breakPosture(w, e, dirYaw)
		elif e.guardHits >= 3 or (m.key != "L1" and _r(w) < F.get("riposte", 0.0) * w.diff.react):
			e.guardHits = 0
			enemyAttack(w, e, 0, true)
			w.events.append({"type": "riposte", "who": e.id})
		return
	var counter: bool = m.key == "C"
	var frozen: bool = e.state == "frozen"
	var dmg := U.jsround(m.dmg * (1.5 if e.state == "broken" else 1.0) * (1.15 if e.state == "attack" and not m.get("heavy") else 1.0) * (TUNING.bow.ice.frozenK if frozen else 1.0))
	e.hp -= dmg
	e.posture += m.post * (1.25 if e.state == "attack" else 1.0) * (1.4 if counter else 1.0)
	e.postureDelay = 1.6
	_comboHit(w)
	p.focus = minf(TUNING.player.focusMax, p.focus + TUNING.player.focusPerHit * (2.0 if m.get("heavy") else 1.0))
	var heavy := U.truthy(m.get("heavy"))
	w.hitstop = maxf(w.hitstop, TUNING.hitstop.heavy if heavy else TUNING.hitstop.light)
	w.events.append({"type": "hit", "who": e.id, "by": p.id, "dmg": dmg, "heavy": heavy, "move": m.key, "kick": U.truthy(m.get("kick")), "dir": dirYaw, "x": e.x, "z": e.z, "combo": w.combo.n})
	if e.hp <= 0.0:
		kill(w, e, dirYaw, 3.2 if heavy else 1.6)
		return
	if e.posture >= e.maxPosture:
		breakPosture(w, e, dirYaw)
		return
	if frozen:
		if heavy or m.get("kick") or m.get("guardBreak"):
			shatter(w, e, dirYaw)
		return
	var armored: bool
	var sa = F.get("superArmor")
	if sa != null and sa.has(e.state):
		armored = true
	elif F.get("poise"):
		armored = not heavy
	elif F.armor >= 1.0:
		armored = not m.get("guardBreak")
	elif F.armor > 0.0:
		armored = not heavy and e.state == "attack"
	else:
		armored = false
	if armored:
		knock(e, dirYaw, m.push * 0.2)
		return
	e.flinches = e.flinches + 1 if e.flinchT > 0.0 else 1
	e.flinchT = 2.0
	if e.flinches >= 5 and not heavy:
		e.flinches = 0
		knock(e, dirYaw, m.push * 0.4)
		enemyAttack(w, e, 0, true)
		return
	knock(e, dirYaw, m.push)
	setState(e, "stagger" if heavy and m.push > 2.0 else "hit")
	e.hitHeavy = heavy
	e.move = null
	e.red = false
	e.glint = false
	e.yaw = dirYaw + PI


func breakPosture(w, e, dirYaw: float) -> void:
	setState(e, "broken")
	e.move = null
	e.red = false
	e.glint = false
	e.posture = e.maxPosture
	e.yaw = dirYaw + PI
	knock(e, dirYaw, 0.8)
	w.hitstop = maxf(w.hitstop, TUNING.hitstop.heavy)
	w.events.append({"type": "postureBreak", "who": e.id, "x": e.x, "z": e.z})


func kill(w, e, dirYaw: float, push: float) -> void:
	# o clone não morre: estoura (sem almas, não conta como abate)
	if e.F.get("clone"):
		NevoaB.burstClone(w, e, dirYaw)
		return
	# gancho «prova»: participante do exame que se rende (rendeSe) ajoelha e sai vivo; os outros morrem
	if e.get("participante") and CerebrosProva.aoPerder(w, e, "finalizacao" if w.player.state == "finisher" else "vida"):
		return
	e.alive = false
	e.hp = 0.0
	setState(e, "dead")
	e.move = null
	e.red = false
	e.glint = false
	e.yaw = dirYaw + PI
	knock(e, dirYaw, push)
	w.stats.kills += 1
	if w.lock == e.id:
		w.lock = null
	w.events.append({"type": "death", "who": e.id, "x": e.x, "z": e.z, "dir": dirYaw})
	var finisher: bool = w.player.state == "finisher"
	var red := int(e.F.get("souls", 2.0))
	var blue := (2 if finisher else 0) + (1 if _r(w) < 0.4 else 0) + (3 if e.F.get("boss") else 0)
	for i in red + blue:
		var a := _r(w) * PI * 2.0
		var s := 1.0 + _r(w) * 1.6
		var y := 1.0 + _r(w) * 0.4
		var vy := 1.6 + _r(w) * 1.4
		w.souls.append({"kind": "red" if i < red else "blue", "x": e.x, "y": y, "z": e.z, "vx": sin(a) * s, "vy": vy, "vz": cos(a) * s, "t": -i * 0.04})
	var brain = e.F.get("brain")
	if brain == "nevoa":
		NevoaB.nevoaDeath(w, e)
	if brain == "dunas":
		DunasB.dunasDeath(w, e, self)
	if brain == "general":
		GeneralB.generalDeath(w, e)
	var R = e.F.get("reward")
	if R != null and not w.rewarded.get(e.type, false):
		w.rewarded[e.type] = true
		var p = w.player
		p.hp = minf(p.maxHp, p.hp + p.maxHp * R.heal)
		p.focus = maxf(p.focus, R.focus)
		var ns := int(R.souls)
		for i in ns:
			var a := (float(i) / ns) * PI * 2.0
			w.souls.append({"kind": "blue" if i % 2 else "red", "x": e.x, "y": 1.2, "z": e.z, "vx": sin(a) * 2.2, "vy": 2.6 + (i % 3) * 0.5, "vz": cos(a) * 2.2, "t": -0.3 - i * 0.03})
		w.stats.bossRewards = w.stats.get("bossRewards", 0) + 1
		w.events.append({"type": "bossReward", "who": e.id, "name": e.F.name, "x": e.x, "z": e.z})


func updateSouls(w, dt: float) -> void:
	var p = w.player
	var S = TUNING.souls
	var i: int = w.souls.size() - 1
	while i >= 0:
		var s = w.souls[i]
		s.t += dt
		if s.t < S.delay:
			var k := exp(-3.0 * dt)
			s.vx *= k
			s.vz *= k
			s.vy = s.vy * k + sin(s.t * 9.0 + i) * 0.4 * dt
		else:
			var tx: float = p.x - s.x
			var ty: float = p.y + 1.15 - s.y
			var tz: float = p.z - s.z
			var l := U.hypot3(tx, ty, tz)
			if l == 0.0:
				l = 1.0
			var sp: float = 4.0 + (s.t - S.delay) * 30.0
			var k := minf(1.0, 10.0 * dt)
			s.vx += ((tx / l) * sp - s.vx) * k
			s.vy += ((ty / l) * sp - s.vy) * k
			s.vz += ((tz / l) * sp - s.vz) * k
			if l < 0.4 or s.t > S.delay + 1.6:
				w.souls.remove_at(i)
				i -= 1
				if not p.alive:
					continue
				if s.kind == "red":
					p.hp = minf(p.maxHp, p.hp + maxf(1.0, U.jsround(p.maxHp * S.red)))
				else:
					p.focus = minf(TUNING.player.focusMax, p.focus + S.blue)
				w.events.append({"type": "soul", "kind": s.kind})
				continue
		s.x += s.vx * dt
		s.y += s.vy * dt
		s.z += s.vz * dt
		i -= 1


## Qual finalização: pela direção de onde o herói chega (costas, lado) e pela arma do alvo (lança).
## design/gdd/golpes-combos.md §2.4 e F1.
func finisherKind(w, p, e) -> String:
	var FS = TUNING.finishers
	var rel := absf(U.wrap(yawTo(e, p) - e.yaw))
	if rel >= FS.costas and sabe(w, "FC"):
		return "FC"
	if rel >= FS.lado and sabe(w, "FL"):
		return "FL"
	if U.truthy(e.F.get("longe")) and sabe(w, "FN"):
		return "FN"
	return "FF"


func startFinisher(w, p, e) -> void:
	var kind := finisherKind(w, p, e)
	var K = TUNING.finishers[kind]
	var relYaw := U.wrap(e.yaw - yawTo(p, e))
	setState(p, "finisher")
	p.golpe = kind
	p.finKind = kind
	p.move = null
	p.target = e.id
	p.iframes = K.dur + 0.3
	p.yaw = yawTo(p, e)
	p.vx = 0.0
	p.vz = 0.0
	setState(e, "executed")
	# de frente o alvo encara o herói; pelas costas fica de costas; pelo lado fica de lado
	if kind == "FC":
		e.yaw = p.yaw
	elif kind == "FL":
		e.yaw = p.yaw + (-PI / 2.0 if relYaw < 0.0 else PI / 2.0)
	else:
		e.yaw = p.yaw + PI
	e.vx = 0.0
	e.vz = 0.0
	var d := sqrt(dist2(p, e))
	var want: float = K.want + e.radius * 0.5
	p.fromX = p.x
	p.fromZ = p.z
	p.toX = e.x - sin(p.yaw) * want
	p.toZ = e.z - cos(p.yaw) * want
	if d < want:
		p.toX = p.x
		p.toZ = p.z
	w.slow = {"t": 0.45, "scale": 0.8}
	w.events.append({"type": "finisherStart", "who": e.id, "by": p.id, "x": e.x, "z": e.z, "kind": kind})


func runFinisher(w, p, dt: float) -> void:
	var F = TUNING.finisher
	var K = TUNING.finishers[p.get("finKind", "FF")]
	var e = _find(w, p.target)
	var u := U.clamp(p.st / 0.22, 0.0, 1.0)
	p.x = p.fromX + (p.toX - p.fromX) * U.smooth(u)
	p.z = p.fromZ + (p.toZ - p.fromZ) * U.smooth(u)
	if e != null and e.alive and p.st >= K.kill and e.state == "executed":
		var dirYaw: float = p.yaw
		w.stats.finishers += 1
		var fd = e.F.get("finisherDmg")
		var survived: bool = fd != null and fd and e.hp > e.maxHp * fd
		if survived:
			e.hp -= U.jsround(e.maxHp * fd)
			e.posture = e.maxPosture * 0.3
			setState(e, "stagger")
			e.hitHeavy = true
			knock(e, dirYaw, 1.6)
		else:
			kill(w, e, dirYaw, 1.2)
		w.events.append({"type": "finisher", "who": e.id, "by": p.id, "x": e.x, "z": e.z, "dir": dirYaw, "survived": survived, "kind": p.get("finKind", "FF")})
		w.hitstop = TUNING.hitstop.finisher
		p.hp = minf(p.maxHp, p.hp + U.jsround(p.maxHp * F.heal))
		p.focus = minf(TUNING.player.focusMax, p.focus + 1.0)
		w.combo.n += 3
		w.combo.t = 0.0
		w.combo.best = maxi(w.combo.best, w.combo.n)
		w.stats.bestCombo = w.combo.best
		for o in w.actors:
			if o.team != "enemy" or not o.alive or o.F.get("boss"):
				continue
			if dist2(o, p) < K.fear * K.fear and (o.state == "circle" or o.state == "approach" or o.state == "idle"):
				setState(o, "feared")
				o.fearT = 1.4 + _r(w) * 0.6
	if p.st >= K.dur:
		setState(p, "idle")


## Golpe inimigo chega ao jogador. `e` pode ser um ator ou uma origem {id, F, x, z}.
func enemyHitsPlayer(w, e, atk) -> void:
	var p = w.player
	var D = w.diff
	var dirYaw := yawTo(e, p)
	if not p.alive or p.state == "captured":
		return
	if p.iframes > 0.0 and not atk.get("sure") and not (p.state == "duck" and atk.get("low")):
		if ((p.state == "dodge" and p.st <= TUNING.dodge.perfect) or (p.state == "duck" and p.st <= TUNING.duck.perfect)) and not p.get("perfectChecked"):
			p.perfectChecked = true
			p.counterT = TUNING.dodge.counterWindow
			w.stats.perfectDodges += 1
			w.slow = {"t": 0.55, "scale": 0.25}
			w.events.append({"type": "perfectDodge", "who": p.id, "by": e.id, "x": p.x, "z": p.z, "duck": p.state == "duck"})
		return
	var dmg := U.jsround(atk.dmg * D.dmg * (1.0 - _mob(p, "protecao", 0.0)))
	var facing := absf(U.wrap(p.yaw - (dirYaw + PI))) < 1.35
	if p.state == "block" and facing and not atk.get("red"):
		var sincePress: float = w.t - p.get("blockPress", -9.0)
		if sincePress <= (TUNING.parryWindowToque if p.get("toque", false) else TUNING.parryWindow):
			# aparo perfeito
			w.stats.parries += 1
			if atk.get("proj"):
				p.focus = minf(TUNING.player.focusMax, p.focus + 0.25)
				w.hitstop = TUNING.hitstop.parry
				w.events.append({"type": "parry", "who": e.id, "by": p.id, "x": p.x + sin(dirYaw + PI) * 0.6, "z": p.z + cos(dirYaw + PI) * 0.6, "dir": dirYaw, "proj": true})
				return
			e.posture = e.get("posture", 0.0) + 38.0 * (0.8 if e.F.get("boss") else 1.0)
			e.postureDelay = 2.0
			p.focus = minf(TUNING.player.focusMax, p.focus + 0.25)
			w.hitstop = TUNING.hitstop.parry
			w.slow = {"t": 0.35, "scale": 0.35}
			w.events.append({"type": "parry", "who": e.id, "by": p.id, "x": (p.x + e.x) / 2.0, "z": (p.z + e.z) / 2.0, "dir": dirYaw})
			knock(e, dirYaw + PI, 0.9)
			if e.posture >= e.get("maxPosture", INF):
				breakPosture(w, e, dirYaw + PI)
			else:
				setState(e, "parried")
				e.move = null
				e.red = false
				e.glint = false
			p.counterT = 0.6
			if _rules(w, "folego"):
				p.stamina = minf(p.maxStamina, p.stamina - FOLEGO.aparoPerfeito)
			return
		# defesa comum
		var chip := maxf(1.0, U.jsround(dmg * TUNING.blockChip))
		p.hp -= chip
		w.stats.damageTaken += chip
		var M = p.get("mob")
		var guardK: float = ((1.25 - 0.6 * M.defesa) / (1.25 - 0.6 * 0.62)) * M.firmeza if M != null else 1.0
		p.posture += dmg * TUNING.blockPost * guardK
		if _rules(w, "folego"):
			gastarFolego(w, p, dmg * FOLEGO.guardaPorDano * guardK)
			if p.stamina <= 0.0:
				p.posture = p.maxPosture
		p.postureDelay = 1.2
		knock(p, dirYaw, 1.2 if atk.get("knock") else 0.55)
		w.hitstop = maxf(w.hitstop, TUNING.hitstop.block)
		if p.posture >= p.maxPosture:
			p.posture = p.maxPosture * 0.5
			setState(p, "guardBroken")
			w.events.append({"type": "guardBreak", "who": p.id, "x": p.x, "z": p.z})
		else:
			w.events.append({"type": "block", "who": p.id, "by": e.id, "x": (p.x + e.x) / 2.0, "z": (p.z + e.z) / 2.0, "dir": dirYaw})
		return
	p.hp -= dmg
	w.stats.damageTaken += dmg
	w.combo.n = 0
	p.move = null
	p.buffer = null
	knock(p, dirYaw, 2.6 if atk.get("knock") else 1.0)
	w.hitstop = maxf(w.hitstop, TUNING.hitstop.heavy if atk.get("knock") else TUNING.hitstop.light)
	if atk.get("knock"):
		setState(p, "down")
		p.iframes = 1.2
	else:
		setState(p, "hit")
		p.hitDur = 0.42
		p.iframes = 0.18
	p.yaw = dirYaw + PI
	w.events.append({"type": "hurt", "who": p.id, "by": e.id, "dmg": dmg, "heavy": U.truthy(atk.get("knock")), "red": U.truthy(atk.get("red")), "x": p.x, "z": p.z, "dir": dirYaw})
	if p.hp <= 0.0:
		p.hp = 0.0
		p.alive = false
		setState(p, "dead")


# ------------------------------------------------------------------------------- inimigos
func assignTokens(w) -> void:
	var mx: int = int(w.diff.tokens) + (1 if w.player.weapon == "bow" else 0)
	# vaga extra (diff.tokensLonge) ocupada primeiro por quem tem `longe` (lanceiro); o resto usa as comuns
	var tl: int = int(w.diff.get("tokensLonge", 0))
	var freeL := tl
	var busy := 0
	for a in w.actors:
		if a.team == "enemy" and a.alive and not a.F.get("brain") and (a.state == "attack" or a.state == "approach"):
			busy += 1
			if a.F.get("longe") and freeL > 0:
				freeL -= 1
	var free := mx - (busy - (tl - freeL))
	if free <= 0 and freeL <= 0:
		return
	var p = w.player
	var ready := []
	for a in w.actors:
		if a.team == "enemy" and a.alive and a.state == "circle" and a.cooldown <= 0.0 and not a.F.get("brain"):
			ready.append(a)
	U.sort_by(ready, func(a): return dist2(a, p))
	for a in ready:
		if a.F.get("longe") and freeL > 0:
			freeL -= 1
		elif free > 0:
			free -= 1
		elif freeL > 0:
			continue
		else:
			break
		setState(a, "approach")


## O adversário vê o golpe saindo: levanta a guarda ou dá um passo para trás.
func foesReact(w, p) -> void:
	var m = p.move
	for e in w.actors:
		if e.team != "enemy" or not e.alive:
			continue
		if not (e.state == "circle" or e.state == "idle" or e.state == "recover" or e.state == "approach" or e.state == "guard"):
			continue
		var d := sqrt(dist2(p, e))
		if d > m.range + p.get("lungeLen", 0.0) + e.radius + 0.6:
			continue
		if absf(U.wrap(yawTo(p, e) - p.yaw)) > (m.arc / 2.0) * D2R + 0.3:
			continue
		var facing := absf(U.wrap(yawTo(e, p) - e.yaw)) < 1.1
		if not facing:
			continue
		var F = e.F
		var k: float = w.diff.react * (1.0 if e.id == p.get("target") else 0.5)
		var r := _r(w)
		var heavy: bool = U.truthy(m.get("guardBreak")) or U.truthy(m.get("unblockable"))
		var pg: float = 0.0 if heavy else F.guard * k
		var pe: float = F.get("evade", 0.0) * k * (1.5 if heavy else 1.0)
		if r < pg:
			if e.state != "guard":
				setState(e, "guard")
			e.guardT = TUNING.foeGuard
			e.yaw = yawTo(e, p)
			e.vx = 0.0
			e.vz = 0.0
			w.events.append({"type": "foeGuard", "who": e.id})
		elif r < pg + pe:
			setState(e, "evade")
			e.evadeYaw = yawTo(p, e) + (_r(w) - 0.5) * 0.8
			e.yaw = yawTo(e, p)
			e.vx = 0.0
			e.vz = 0.0
			w.events.append({"type": "foeEvade", "who": e.id, "x": e.x, "z": e.z})


func enemyAttack(w, e, chainIdx: int, forced: bool = false) -> void:
	var F = e.F
	var atks: Array = F.attacks
	var atk
	var la = e.get("lastAtk")
	if chainIdx > 0 and la != null and la.get("chain"):
		atk = atks[(U.index_of(atks, la) + 1) % atks.size()]
	else:
		var p = w.player
		var weights := []
		var tot := 0.0
		for a in atks:
			var wt: float = a.get("weight", 1.0) * (2.0 if a.get("red") and p.state == "block" else 1.0)
			weights.append(wt)
			tot += wt
		var r := _r(w) * tot
		atk = null
		for i in atks.size():
			r -= weights[i]
			if r <= 0.0:
				atk = atks[i]
				break
		if atk == null:
			atk = atks[0]
		if forced:
			for a in atks:
				if not a.get("red"):
					atk = a
					break
	var fast := 0.82 if F.get("boss") and e.hp < e.maxHp * 0.5 else 1.0
	e.move = U.spread(atk, {"dur": atk.dur * fast, "hit": atk.hit * fast, "lungeT": [maxf(0.0, atk.hit * fast - 0.32), atk.hit * fast]})
	e.lastAtk = atk
	e.moveT = 0.0
	e.hitDone = {}
	e.chain = chainIdx
	e.red = U.truthy(atk.get("red"))
	e.glint = false
	var p = w.player
	e.yaw = yawTo(e, p)
	e.target = p.id
	var d: float = sqrt(dist2(e, p)) - p.radius - e.radius
	e.lungeLen = U.clamp(d - 0.7, 0.0, atk.lunge)
	setState(e, "attack")
	w.events.append({"type": "enemySwing", "who": e.id, "red": e.red, "clip": atk.clip})


func _brain(w, e, dt: float, d: float, toP: float) -> bool:
	match e.F.brain:
		"nevoa": return NevoaB.nevoaBrain(w, e, dt, self, d, toP)
		"clone": return NevoaB.cloneBrain(w, e, dt, self, d, toP)
		"dunas": return DunasB.dunasBrain(w, e, dt, self, d, toP)
		"sandClone": return DunasB.sandCloneBrain(w, e, dt, self, d, toP)
		"general": return GeneralB.generalBrain(w, e, dt, self, d, toP)
		"arqueiroJ": return Cerebros.arqueiroJ(w, e, dt, self, d, toP)
		"shinobi": return Cerebros.shinobi(w, e, dt, self, d, toP)
		"mestre": return Cerebros.mestre(w, e, dt, self, d, toP)
		"comandante": return Cerebros.comandante(w, e, dt, self, d, toP)
		# «prova»: sim/jornada/cerebros_prova.gd
		"corredor": return CerebrosProva.corredor(w, e, dt, self, d, toP)
		"lobo": return CerebrosProva.lobo(w, e, dt, self, d, toP)
		"javali": return CerebrosProva.javali(w, e, dt, self, d, toP)
		"urso": return CerebrosProva.urso(w, e, dt, self, d, toP)
		"cobra": return CerebrosProva.cobra(w, e, dt, self, d, toP)
		"aranha": return CerebrosProva.aranha(w, e, dt, self, d, toP)
		"centopeia": return CerebrosProva.centopeia(w, e, dt, self, d, toP)
		"morto": return CerebrosProva.morto(w, e, dt, self, d, toP)
	return false


func _minRange(F) -> float:
	var r := INF
	for a in F.attacks:
		r = minf(r, a.range)
	return r


func _maxRange(F) -> float:
	var r := -INF
	for a in F.attacks:
		r = maxf(r, a.range)
	return r


func updateEnemy(w, e, dt: float) -> void:
	var p = w.player
	var F = e.F
	e.st += dt
	if e.flinchT > 0.0:
		e.flinchT -= dt
	e.postureDelay -= dt
	if not e.alive:
		damp(e, dt, 5.0)
		return
	if e.get("poison") != null:
		tickPoison(w, e, dt)
		if not e.alive:
			return
	if e.postureDelay <= 0.0 and e.state != "broken" and e.get("poison") == null:
		e.posture = maxf(0.0, e.posture - F.regen * dt * (0.5 if e.hp / e.maxHp < 0.3 else 1.0))
	if e.cooldown > 0.0 and e.state != "attack":
		e.cooldown -= dt
	var d := sqrt(dist2(e, p))
	var toP := yawTo(e, p)
	var archer: bool = p.weapon == "bow"
	var ring: float = (4.4 + (int(e.id) % 3) * 0.7) * (0.75 if archer else 1.0)
	if w.jornada != null and Mundo.jornadaInimigo(w, e, dt, self):
		return
	if F.get("brain") and _brain(w, e, dt, d, toP):
		return

	match e.state:
		"enter":
			e.yaw = turnTo(e.yaw, toP, 4.0 * dt)
			var s: float = F.run * 0.8
			accelerate(e, sin(toP) * s, cos(toP) * s, 20.0, dt)
			if e.st > e.enterT or d < ring + 2.0:
				setState(e, "circle")
		"idle", "circle":
			e.yaw = turnTo(e.yaw, toP, 6.0 * dt)
			e.circleT -= dt
			if e.circleT <= 0.0:
				e.circleT = 1.2 + _r(w) * 2.0
				e.circleDir = -1.0 if _r(w) < 0.5 else 1.0
			var radial := U.clamp((d - ring) * 1.2, -1.0, 1.0)
			var tx: float = sin(toP) * radial + cos(toP) * e.circleDir * 0.45
			var tz: float = cos(toP) * radial - sin(toP) * e.circleDir * 0.45
			var l := U.hypot(tx, tz)
			if l == 0.0:
				l = 1.0
			var s: float = F.run * 0.62 if archer and d > ring + 2.0 else F.walk * minf(1.0, l) * 0.7
			accelerate(e, (tx / l) * s, (tz / l) * s, 9.0, dt)
			var stepT = e.get("stepT")
			if stepT == null:
				stepT = _r(w)
			e.stepT = stepT - dt
			if e.stepT <= 0.0 and d < 8.0 and p.alive:
				var S = TUNING.foeStep
				e.stepT = S.every[0] + _r(w) * (S.every[1] - S.every[0])
				var r := _r(w)
				var dir: float
				if d < ring - 0.9:
					dir = toP + PI
				elif d > ring + 0.9:
					dir = toP
				else:
					dir = toP if r < 0.3 else (toP + PI if r < 0.5 else toP + (1.0 if r < 0.75 else -1.0) * PI / 2.0)
				e.vx += sin(dir) * S.speed
				e.vz += cos(dir) * S.speed
				w.events.append({"type": "foeStep", "who": e.id})
			if not p.alive:
				damp(e, dt, 10.0)
		"approach":
			var atkRange: float = _minRange(F) + e.radius + p.radius - 0.4
			e.yaw = turnTo(e.yaw, toP, 9.0 * dt)
			if d <= atkRange + (1.5 if F.get("boss") else 0.6):
				enemyAttack(w, e, 0)
			else:
				var s: float = F.run * (1.15 if archer else 1.0) if d > 6.0 else F.run * 0.75
				accelerate(e, sin(toP) * s, cos(toP) * s, 24.0, dt)
				if e.st > (6.0 if archer else 4.0):
					setState(e, "circle")
					e.cooldown = 0.8
		"attack":
			var m = e.move
			e.moveT += dt
			if e.moveT < m.hit - 0.28:
				e.yaw = turnTo(e.yaw, toP, 5.0 * dt * w.diff.react)
			runLunge(w, e, dt)
			if not e.glint and not e.red and e.moveT >= m.hit - 0.36:
				e.glint = true
				w.events.append({"type": "glint", "who": e.id})
			if e.moveT >= m.hit and not e.hitDone.has(-1):
				e.hitDone[-1] = true
				e.red = false
				var reach: float = m.range + p.radius
				var da := absf(U.wrap(toP - e.yaw))
				var dy: float = p.y - e.y
				var over: bool = dy > 0.5 if m.get("low") else absf(dy) > 1.3
				if not over and not e.get("separado") and d <= reach and (da <= (m.arc / 2.0) * D2R or d < 0.9):
					enemyHitsPlayer(w, e, m)
				else:
					w.events.append({"type": "enemyWhiff", "who": e.id, "jumped": over})
			if e.state == "attack" and e.moveT >= m.dur:
				if m.get("chain") and e.chain == 0 and d < m.range + 2.0 and p.alive:
					enemyAttack(w, e, 1)
				else:
					setState(e, "recover")
					e.move = null
					var a: float = w.diff.cooldown[0]
					var b: float = w.diff.cooldown[1]
					e.cooldown = (a + _r(w) * (b - a)) * (0.6 if F.get("boss") else 1.0)
		"issenHeld":
			damp(e, dt, 14.0)
			if e.st > 3.0:
				setState(e, "circle")
		"recover":
			damp(e, dt, 12.0)
			e.yaw = turnTo(e.yaw, toP, 3.0 * dt)
			if e.st > 0.35:
				setState(e, "circle")
		"guard":
			if e.get("shieldWalk") and d > 2.6:
				accelerate(e, sin(toP) * F.walk * 0.85, cos(toP) * F.walk * 0.85, 10.0, dt)
			else:
				damp(e, dt, 12.0)
			e.yaw = turnTo(e.yaw, toP, 8.0 * dt)
			if e.st > e.get("guardT", 0.7):
				e.guardT = 0.7
				e.shieldWalk = false
				setState(e, "circle")
		"evade":
			var E = TUNING.foeEvade
			var u0 := U.clamp((e.st - dt) / E.dur, 0.0, 1.0)
			var u1 := U.clamp(e.st / E.dur, 0.0, 1.0)
			var dd: float = ((1.0 - pow(1.0 - u1, 2.2)) - (1.0 - pow(1.0 - u0, 2.2))) * E.dist
			e.vx = 0.0
			e.vz = 0.0
			slide(w, e, sin(e.evadeYaw) * dd, cos(e.evadeYaw) * dd)
			e.yaw = turnTo(e.yaw, toP, 10.0 * dt)
			if e.st >= E.dur:
				var reach: float = _maxRange(F) + p.radius + e.radius
				if p.alive and d < reach and _r(w) < F.get("riposte", 0.0) * 1.6 * w.diff.react:
					enemyAttack(w, e, 0, true)
					w.events.append({"type": "riposte", "who": e.id})
				else:
					setState(e, "circle")
		"hit":
			damp(e, dt, 9.0)
			if e.st > (0.6 if e.get("hitHeavy") else 0.42):
				setState(e, "circle")
		"stagger":
			damp(e, dt, 6.0)
			if e.st > 0.95:
				setState(e, "circle")
		"parried":
			damp(e, dt, 9.0)
			if e.st > F.get("parriedT", 0.95):
				setState(e, "circle")
		"broken":
			damp(e, dt, 8.0)
			if e.st > (2.0 if F.get("boss") else 2.6):
				e.posture = e.maxPosture * 0.4
				setState(e, "circle")
		"feared":
			e.yaw = turnTo(e.yaw, toP, 5.0 * dt)
			accelerate(e, -sin(toP) * F.walk, -cos(toP) * F.walk, 10.0, dt)
			if e.st > e.fearT:
				setState(e, "circle")
		"executed":
			damp(e, dt, 20.0)
		"frozen":
			e.vx = 0.0
			e.vz = 0.0
			if e.st >= e.frozenT:
				setState(e, "circle")
				w.events.append({"type": "thaw", "who": e.id, "x": e.x, "z": e.z})
		"shocked":
			damp(e, dt, 14.0)
			if e.st >= e.shockT:
				setState(e, "circle")


# ------------------------------------------------------------------------------- arco
func bowCancel(state: String) -> float:
	var B = TUNING.bow
	match state:
		"shoot": return B.quick.cancel
		"triad": return B.triad.cancel
		"blast": return B.blast.cancel
		"poison": return B.poison.cancel
		"ice": return B.ice.cancel
	return B.loose.cancel


## Alvo do arco: o travado, senão o mais perto num cone estreito à frente (até 28 m).
func bowTarget(w, p, dirYaw: float, lockT):
	if lockT != null and lockT.alive:
		return lockT
	var best = null
	var bs := INF
	for e in w.actors:
		if e.team == p.team or not e.alive or e.state == "enter" or e.state == "executed":
			continue
		var d := sqrt(dist2(p, e))
		if d > TUNING.bow.range:
			continue
		var da := absf(U.wrap(yawTo(p, e) - dirYaw))
		if da > (1.3 if d < 4.0 else 0.75):
			continue
		var sc := d * 0.12 + da * 3.0 + (-1.0 if e.state == "broken" else 0.0)
		if sc < bs:
			bs = sc
			best = e
	return best


func bowTargets(w, p, n: int) -> Array:
	var out := []
	for e in w.actors:
		if e.team != p.team and e.alive and e.state != "enter" and e.state != "executed" and dist2(p, e) < TUNING.bow.range * TUNING.bow.range and absf(U.wrap(yawTo(p, e) - p.yaw)) < 0.8:
			out.append(e)
	U.sort_by(out, func(e): return dist2(p, e))
	return out.slice(0, n)


func startBow(w, p, b: String, dirYaw: float, lockT, inp) -> void:
	var B = TUNING.bow
	var chained: bool = p.state == "shoot" or p.state == "triad" or w.t - p.lastFireT < 0.45
	var kind: String
	if b == "light":
		kind = "shoot"
		p.shotChain = p.shotChain + 1 if chained else 1
	elif b == "heavy":
		kind = "triad" if chained and p.shotChain >= 2 else ("poison" if chained and p.shotChain == 1 else "aim")
		p.shotChain = 0
	else:
		kind = "ice" if chained and p.shotChain >= 1 and p.focus >= B.ice.cost else "blast"
		p.shotChain = 0
	setState(p, kind)
	p.move = null
	p.fired = false
	p.released = false
	p.decided = false
	var aimDir: float = inp.aimYaw if inp.get("aimYaw") != null else dirYaw
	var t = bowTarget(w, p, aimDir, lockT)
	p.target = t.id if t != null else null
	if t != null:
		p.yaw = turnTo(p.yaw, yawTo(p, t), 1.2 if kind == "shoot" else 0.6)
	else:
		p.yaw = aimDir
	w.events.append({"type": "draw", "who": p.id, "kind": kind, "chain": p.shotChain})
	if t != null and kind != "shoot":
		foesReactArrow(w, p, t, kind, "draw")


func bowMoveSpeed(p) -> float:
	var B = TUNING.bow
	match p.state:
		"shoot": return B.quick.move
		"aim", "thunderCharge": return B.aim.move
		"flurryCharge": return B.flurry.move
		"loose": return 1.6
		"flurry": return 0.5
	return 1.0


func runBow(w, p, dt: float, inp, lockT, mag: float) -> void:
	var B = TUNING.bow
	var t = _findAlive(w, p.target) if p.get("target") != null else null
	if t == null and lockT != null:
		t = lockT
	if mag > 0.1:
		var my := atan2(inp.mx, inp.mz)
		var s := bowMoveSpeed(p) * mag
		accelerate(p, sin(my) * s, cos(my) * s, 20.0, dt)
	else:
		damp(p, dt, 18.0)
	if t != null:
		p.yaw = turnTo(p.yaw, yawTo(p, t), 10.0 * dt)
	elif inp.get("aimYaw") != null:
		p.yaw = turnTo(p.yaw, inp.aimYaw, 6.0 * dt)

	match p.state:
		"shoot":
			var Q = B.quick
			if not p.fired and p.st >= Q.release:
				if inp.lightHeld and p.focus >= B.flurry.cost:
					setState(p, "flurryCharge")
					w.events.append({"type": "flurryCharge", "who": p.id})
					return
				p.fired = true
				fireArrow(w, p, {"kind": "quick", "speed": Q.speed, "dmg": Q.dmg, "post": Q.post, "target": t, "aimY": 1.2})
			if p.st >= Q.dur:
				setState(p, "idle")
		"aim":
			var A = B.aim
			if not inp.heavyHeld:
				p.released = true
			if (p.released or p.st > A.maxHold) and p.st >= A.min:
				var kk := U.clamp((p.st - A.min) / (A.full - A.min), 0.0, 1.0)
				var full := kk >= 0.98
				fireArrow(w, p, {
					"kind": "full" if full else "heavy", "speed": A.speed, "dmg": U.jsround(A.dmg[0] + (A.dmg[1] - A.dmg[0]) * kk), "post": A.post[0] + (A.post[1] - A.post[0]) * kk,
					"target": t, "aimY": 1.62 if kk > 0.5 else 1.25, "pierce": kk >= A.pierceAt, "power": kk,
				})
				setState(p, "loose")
				p.fired = true
				p.loosePower = kk
		"loose":
			if p.st >= B.loose.dur:
				setState(p, "idle")
		"flurryCharge":
			var F = B.flurry
			if not inp.lightHeld or p.st > F.full + 0.9:
				var k := U.clamp(p.st / F.full, 0.0, 1.0)
				p.flurryN = U.jsround(F.min + (F.max - F.min) * k)
				p.flurryFired = 0
				p.focus -= F.cost
				setState(p, "flurry")
				w.events.append({"type": "flurry", "who": p.id, "n": p.flurryN})
				if t != null:
					foesReactArrow(w, p, t, "flurry", "release")
		"flurry":
			var F = B.flurry
			while p.flurryFired < p.flurryN and p.st >= p.flurryFired * F.every:
				var i: int = p.flurryFired
				p.flurryFired += 1
				var sp: float = (_r(w) - 0.5) * 2.0 * F.spread
				var ay := 0.9 + _r(w) * 0.75
				fireArrow(w, p, {"kind": "flurry", "speed": F.speed, "dmg": F.dmg, "post": F.post, "target": t, "aimY": ay, "spread": sp, "quiet": i > 0})
			if p.st >= p.flurryN * F.every + 0.3:
				p.lastFireT = w.t
				setState(p, "idle")
		"triad":
			var T = B.triad
			if not p.fired and p.st >= T.release:
				p.fired = true
				var ts := bowTargets(w, p, 3)
				for i in 3:
					var tt = ts[i % ts.size()] if ts.size() > 1 else t
					var spread: float = 0.0 if ts.size() > 1 and i < ts.size() else (i - 1) * T.spread
					fireArrow(w, p, {"kind": "triad", "speed": T.speed, "dmg": T.dmg, "post": T.post, "target": tt, "aimY": 1.25, "spread": spread, "quiet": i > 0})
			if p.st >= T.dur:
				setState(p, "idle")
		"blast":
			var X = B.blast
			if not p.fired and not p.decided and p.st >= B.thunder.decide:
				p.decided = true
				if inp.block and p.focus >= B.thunder.cost:
					setState(p, "thunderCharge")
					w.events.append({"type": "thunderCharge", "who": p.id})
					return
				if p.blastAmmo <= 0:
					w.events.append({"type": "noAmmo", "who": p.id})
					setState(p, "idle")
					return
			if not p.fired and p.st >= X.release:
				p.fired = true
				p.blastAmmo -= 1
				fireArrow(w, p, {"kind": "blast", "speed": X.speed, "dmg": X.dmg, "post": X.post, "target": t, "aimY": 1.0, "blast": true})
			if p.st >= X.dur:
				setState(p, "idle")
		"thunderCharge":
			var H = B.thunder
			if not inp.block or p.st > H.maxHold:
				var k := U.clamp(0.35 + 0.65 * (p.st / H.full), 0.0, 1.0)
				p.focus -= H.cost
				fireArrow(w, p, {"kind": "thunder", "speed": H.speed, "dmg": U.jsround(H.dmg[0] + (H.dmg[1] - H.dmg[0]) * k), "post": H.post, "target": t, "aimY": 1.2, "power": k, "thunder": true})
				setState(p, "loose")
				p.fired = true
		"poison":
			var V = B.poison
			if not p.fired and p.st >= V.release:
				p.fired = true
				fireArrow(w, p, {"kind": "poison", "speed": V.speed, "dmg": V.dmg, "post": V.post, "target": t, "aimY": 1.25})
			if p.st >= V.dur:
				setState(p, "idle")
		"ice":
			var I = B.ice
			if not p.fired and p.st >= I.release:
				p.fired = true
				p.focus -= I.cost
				fireArrow(w, p, {"kind": "ice", "speed": I.speed, "dmg": I.dmg, "post": I.post, "target": t, "aimY": 1.1, "pierce": true, "ice": true})
			if p.st >= I.dur:
				setState(p, "idle")


## No ar com o arco: □ = tiro aéreo; △ = chuva de flechas.
func airBow(w, p, dt: float, inp, lockT) -> void:
	var B = TUNING.bow
	var b = p.buffer
	var high: bool = p.y - groundAt(w, p.x, p.z) > 0.25
	var aim: float = U.nz(inp.get("aimYaw"), p.yaw)
	if b == "light" and high and p.airShotT < 0.0 and p.airShots < B.air.max:
		p.buffer = null
		p.airShots += 1
		p.airShotT = 0.0
		p.airFired = false
		var t = bowTarget(w, p, aim, lockT)
		p.target = t.id if t != null else null
		w.events.append({"type": "draw", "who": p.id, "kind": "air"})
	elif b == "heavy" and high and p.airShotT < 0.0 and p.focus >= B.rain.cost:
		p.buffer = null
		p.focus -= B.rain.cost
		p.airShotT = 0.0
		p.airFired = true
		p.vy = maxf(p.vy, B.air.hang)
		var t = bowTarget(w, p, aim, lockT)
		var R = B.rain
		var yaw: float = yawTo(p, t) if t != null else p.yaw
		p.yaw = yaw
		var cx: float = t.x if t != null else p.x + sin(yaw) * 7.0
		var cz: float = t.z if t != null else p.z + cos(yaw) * 7.0
		w.rains.append({"x": cx, "z": cz, "target": t.id if t != null else null, "t": -R.delay, "fired": 0})
		fireArrow(w, p, {"kind": "sky", "speed": 30.0, "dmg": 0.0, "post": 0.0, "target": null, "aimY": 0.0, "up": 1.3})
		w.events.append({"type": "rain", "who": p.id, "x": cx, "z": cz})
	if p.airShotT >= 0.0:
		p.airShotT += dt
		var t = _findAlive(w, p.target) if p.get("target") != null else null
		if t != null:
			p.yaw = turnTo(p.yaw, yawTo(p, t), 14.0 * dt)
		if not p.airFired and p.airShotT >= B.air.release:
			p.airFired = true
			p.vy = maxf(p.vy, B.air.hang)
			var Q = B.quick
			fireArrow(w, p, {"kind": "quick", "speed": Q.speed, "dmg": Q.dmg + 2.0, "post": Q.post, "target": t, "aimY": 1.1})
		if p.airShotT >= B.air.dur:
			p.airShotT = -1.0


## Dispara uma flecha (com alvo: adianta o movimento dele e compensa a queda).
func fireArrow(w, p, o: Dictionary) -> Dictionary:
	var B = TUNING.bow
	var yaw0: float = p.yaw
	var sx: float = p.x + sin(yaw0) * 0.62 + cos(yaw0) * 0.04
	var sz: float = p.z + cos(yaw0) * 0.62 - sin(yaw0) * 0.04
	var sy: float = p.y + 1.46
	var vx: float
	var vy: float
	var vz: float
	var t = o.get("target")
	if t != null:
		var sc: float = t.F.get("scale", 1.0) if t.get("F") != null else 1.0
		var tx: float = t.x
		var tz: float = t.z
		var flight: float = U.hypot(tx - sx, tz - sz) / o.speed
		for i in 2:
			tx = t.x + t.vx * flight * 0.8
			tz = t.z + t.vz * flight * 0.8
			flight = U.hypot(tx - sx, tz - sz) / o.speed
		var ty: float = t.y + o.aimY * sc
		var yaw: float = atan2(tx - sx, tz - sz) + o.get("spread", 0.0)
		var hs: float = o.speed
		flight = maxf(0.02, flight)
		vx = sin(yaw) * hs
		vz = cos(yaw) * hs
		vy = (ty - sy) / flight + 0.5 * B.g * flight
		if not o.get("quiet"):
			p.yaw = atan2(tx - p.x, tz - p.z)
	else:
		var yaw: float = yaw0 + o.get("spread", 0.0)
		var up: float = o.get("up", 0.02)
		vx = sin(yaw) * o.speed * cos(up)
		vz = cos(yaw) * o.speed * cos(up)
		vy = sin(up) * o.speed
	var a := {
		"id": w.nextArrow, "kind": o.kind, "x": sx, "y": sy, "z": sz, "vx": vx, "vy": vy, "vz": vz, "t": 0.0, "dmg": o.dmg, "post": o.post,
		"pierce": U.truthy(o.get("pierce")), "blast": U.truthy(o.get("blast")), "thunder": U.truthy(o.get("thunder")), "ice": U.truthy(o.get("ice")), "power": o.get("power", 0.0), "hits": {}, "alive": true,
	}
	w.nextArrow += 1
	w.arrows.append(a)
	p.lastFireT = w.t
	w.events.append({"type": "arrowFire", "who": p.id, "id": a.id, "kind": a.kind, "quiet": U.truthy(o.get("quiet")), "x": sx, "y": sy, "z": sz})
	if t != null and not o.get("quiet") and o.kind != "quick":
		foesReactArrow(w, p, t, o.kind, "release")
	return a


## Defesa dos rivais contra o arco.
func foesReactArrow(w, p, t, kind: String, when: String) -> void:
	if not t.alive or not BOW_REACT_STATES.has(t.state):
		return
	var F = t.F
	var k: float = w.diff.react
	var r := _r(w)
	var shield: bool = t.type == "soldado" or t.type == "capitao"
	if when == "draw" and shield and kind != "blast":
		if r < F.guard * 1.8 * k:
			if t.state != "guard":
				setState(t, "guard")
			t.guardT = t.st + (2.4 if kind == "aim" else 1.0)
			t.shieldWalk = t.type == "soldado"
			t.yaw = yawTo(t, p)
			w.events.append({"type": "foeGuard", "who": t.id, "arrow": true})
	elif when == "release" and not shield and t.state != "guard":
		if r < F.get("evade", 0.0) * 1.4 * k:
			setState(t, "evade")
			t.evadeYaw = yawTo(p, t) + (1.0 if _r(w) < 0.5 else -1.0) * PI * 0.5
			t.yaw = yawTo(t, p)
			t.vx = 0.0
			t.vz = 0.0
			w.events.append({"type": "foeEvade", "who": t.id, "x": t.x, "z": t.z, "arrow": true})


## Voo das flechas.
func updateArrows(w, dt: float) -> void:
	var B = TUNING.bow
	var R = B.rain
	var i: int = w.rains.size() - 1
	while i >= 0:
		var r = w.rains[i]
		r.t += dt
		var t = _findAlive(w, r.target) if r.target != null else null
		if t != null:
			r.x += (t.x - r.x) * minf(1.0, 4.0 * dt)
			r.z += (t.z - r.z) * minf(1.0, 4.0 * dt)
		if r.t < 0.0:
			i -= 1
			continue
		var due := minf(R.n, floorf((r.t / R.over) * R.n) + 1.0)
		while r.fired < due:
			r.fired += 1
			var inside := []
			for e in w.actors:
				if e.team == "enemy" and e.alive and e.state != "enter" and U.hypot(e.x - r.x, e.z - r.z) < R.r + 1.0:
					inside.append(e)
			var a := _r(w) * PI * 2.0
			var x: float
			var z: float
			if not inside.is_empty() and _r(w) < R.aimed:
				var e = inside[int(floorf(_r(w) * inside.size()))]
				var rr: float = _r(w) * e.radius * 0.8
				x = e.x + sin(a) * rr + e.vx * 0.3
				z = e.z + cos(a) * rr + e.vz * 0.3
			else:
				var rr: float = sqrt(_r(w)) * R.r
				x = r.x + sin(a) * rr
				z = r.z + cos(a) * rr
			w.arrows.append({
				"id": w.nextArrow, "kind": "rain", "x": x - 1.2, "y": 10.0, "z": z - 0.4, "vx": 3.2, "vy": -28.0, "vz": 1.1, "t": 0.0, "dmg": R.dmg, "post": R.post,
				"pierce": false, "blast": false, "thunder": false, "ice": false, "power": 0.0, "hits": {}, "alive": true,
			})
			w.nextArrow += 1
		if r.fired >= R.n:
			w.rains.remove_at(i)
		i -= 1
	i = w.arrows.size() - 1
	while i >= 0:
		if i >= w.arrows.size():
			i = w.arrows.size() - 1
			if i < 0:
				break
		var a = w.arrows[i]
		a.t += dt
		if a.kind != "rain":
			a.vy -= B.g * dt
		var x0: float = a.x
		var y0: float = a.y
		var z0: float = a.z
		var x1: float = x0 + a.vx * dt
		var y1: float = y0 + a.vy * dt
		var z1: float = z0 + a.vz * dt
		var end = null
		if a.kind != "sky":
			var sx := x1 - x0
			var sz := z1 - z0
			var l2 := sx * sx + sz * sz
			if l2 == 0.0:
				l2 = 1e-9
			for e in w.actors.duplicate():
				if e.team != "enemy" or not e.alive or e.state == "enter" or e.state == "executed" or a.hits.has(e.id):
					continue
				var u: float = ((e.x - x0) * sx + (e.z - z0) * sz) / l2
				u = U.clamp(u, 0.0, 1.0)
				var px: float = x0 + sx * u
				var pz: float = z0 + sz * u
				var py: float = y0 + (y1 - y0) * u
				var reach: float = e.radius + (B.ice.path if a.ice else 0.06)
				if (px - e.x) * (px - e.x) + (pz - e.z) * (pz - e.z) > reach * reach:
					continue
				var sc: float = e.F.scale
				if py < e.y + (-0.4 if a.ice else 0.1) or py > e.y + (2.4 if a.ice else 1.86) * sc:
					continue
				a.hits[e.id] = true
				if a.thunder:
					end = {"x": px, "y": py, "z": pz, "thunder": e.id}
					break
				if a.ice:
					freezeHit(w, a, e, px, py, pz)
					continue
				var head: bool = a.kind != "rain" and py > e.y + 1.5 * sc
				var res = arrowHit(w, a, e, head, px, py, pz)
				if a.blast:
					end = {"x": px, "y": py, "z": pz, "blast": true}
					break
				if res == "blocked" or not a.pierce:
					end = {"x": px, "y": py, "z": pz, "inFoe": e.id}
					break
		if end == null:
			var g := groundAt(w, x1, z1)
			if y1 <= g:
				end = {"x": x1, "y": g, "z": z1, "ground": true}
			else:
				for o in w.map.obstacles:
					if o.get("h") != null and y1 > o.h:
						continue
					if (x1 - o.x) * (x1 - o.x) + (z1 - o.z) * (z1 - o.z) < o.r * o.r:
						end = {"x": x1, "y": y1, "z": z1, "ground": true}
						break
			if end == null and U.hypot(x1, z1) > w.map.radius + 0.6:
				end = {"x": x1, "y": y1, "z": z1, "ground": true, "wall": true}
		if end != null:
			a.alive = false
			var ix := U.index_of(w.arrows, a)
			if ix >= 0:
				w.arrows.remove_at(ix)
			if a.blast:
				explode(w, a, end.x, maxf(end.y, 0.2), end.z)
			elif a.thunder:
				thunderStrike(w, a, end.x, end.y, end.z, end.get("thunder"))
			if a.ice and end.get("ground"):
				frostBurst(w, a, end.x, maxf(end.y, 0.05), end.z)
			if a.blast or a.thunder:
				i -= 1
				continue
			if end.get("ground") and a.kind != "sky":
				w.events.append({"type": "arrowStick", "id": a.id, "kind": a.kind, "x": end.x, "y": end.y, "z": end.z, "vx": a.vx, "vy": a.vy, "vz": a.vz, "wall": U.truthy(end.get("wall"))})
			i -= 1
			continue
		a.x = x1
		a.y = y1
		a.z = z1
		if a.t > (0.7 if a.kind == "sky" else B.life):
			a.alive = false
			w.arrows.remove_at(i)
			if a.ice:
				frostBurst(w, a, a.x, a.y, a.z)
		i -= 1


## Flecha no inimigo: escudo de frente defende; cabeça e costas valem mais; só tiros fortes derrubam.
func arrowHit(w, a, e, head: bool, x: float, y: float, z: float):
	var B = TUNING.bow
	var p = w.player
	var F = e.F
	var dirYaw := atan2(a.vx, a.vz)
	var front := absf(U.wrap(e.yaw - (dirYaw + PI))) < 1.15
	var strong: bool = a.kind == "heavy" or a.kind == "full"
	if e.get("shieldUp") and a.kind != "rain" and DunasB.shieldCovers(e, dirYaw + PI):
		var q = DunasB.shieldPoint(e, dirYaw + PI)
		e.shield.hits += 1
		w.events.append({"type": "duShieldHit", "who": e.id, "id": a.id, "x": q.x, "y": y, "z": q.z, "dir": dirYaw, "arrow": true})
		return "blocked"
	if F.get("autoGuard") and a.kind != "rain" and DunasB.autoGuard(w, e, "strongArrow" if strong or a.blast or a.thunder else "arrow", dirYaw, y, self):
		return "blocked"
	if F.get("arrowCut") and a.kind != "rain" and not a.blast and GeneralB.cutArrow(w, e, a, dirYaw, strong, self):
		return "blocked"
	if a.kind != "rain" and not a.blast and front:
		var shield: bool = e.type == "soldado" or U.truthy(F.get("arrowShield"))
		var parry: bool = e.type == "capitao"
		var ready: bool = e.state == "guard" or ((e.state == "circle" or e.state == "idle" or e.state == "approach" or e.state == "recover") and _r(w) < F.guard * (0.7 if shield else 0.4) * w.diff.react)
		if (shield or parry) and ready:
			e.posture += a.post * (1.1 if strong else 0.5)
			e.postureDelay = 1.2
			if e.state != "guard":
				setState(e, "guard")
				e.guardT = 0.6
			e.yaw = dirYaw + PI
			if strong:
				knock(e, dirYaw, 0.4 + a.power * 0.8)
			w.events.append({"type": "arrowBlock", "who": e.id, "id": a.id, "x": x, "y": y, "z": z, "strong": strong, "parry": parry})
			if e.posture >= e.maxPosture:
				breakPosture(w, e, dirYaw)
			return "blocked"
	var frozen: bool = e.state == "frozen"
	var k: float = (B.headK if head else 1.0) * (B.backK if not front and a.kind != "rain" else 1.0) * (1.5 if e.state == "broken" else 1.0) * (B.ice.frozenK if frozen else 1.0)
	var dmg := maxf(1.0, U.jsround(a.dmg * k))
	e.hp -= dmg
	e.posture += a.post * (1.3 if head else 1.0) * F.get("arrowPost", 1.0)
	e.postureDelay = 1.4
	_comboHit(w)
	p.focus = minf(TUNING.player.focusMax, p.focus + TUNING.player.focusPerHit * (1.5 if strong else 0.45))
	if strong:
		w.hitstop = maxf(w.hitstop, 0.07 if a.kind == "full" else 0.045)
	w.events.append({"type": "arrowHit", "who": e.id, "id": a.id, "kind": a.kind, "dmg": dmg, "crit": head, "back": not front, "x": x, "y": y, "z": z, "vx": a.vx, "vy": a.vy, "vz": a.vz, "dir": dirYaw, "combo": w.combo.n, "power": a.power})
	if a.kind == "poison":
		poisonFoe(w, e)
	if e.hp <= 0.0:
		kill(w, e, dirYaw, 2.4 if strong else 0.8)
		return null
	if e.posture >= e.maxPosture:
		breakPosture(w, e, dirYaw)
		return null
	if frozen:
		if strong:
			shatter(w, e, dirYaw)
		return null
	if strong:
		var resists: bool = (a.kind != "full") if F.armor >= 1.0 else ((e.state == "attack" and a.power < 0.9) if F.armor > 0.0 else false)
		knock(e, dirYaw, 0.25 if resists else 1.0 + a.power)
		if not resists:
			setState(e, "stagger" if a.power > 0.6 else "hit")
			e.hitHeavy = true
			e.move = null
			e.red = false
			e.glint = false
	elif F.get("flinch") and e.state != "attack" and e.state != "evade" and e.state != "broken" and e.state != "stagger":
		knock(e, dirYaw, 0.12)
		if head or e.state != "hit":
			setState(e, "hit")
			e.hitHeavy = false
	return null


func explode(w, a, x: float, y: float, z: float) -> void:
	var X = TUNING.bow.blast
	var n := 0
	for e in w.actors.duplicate():
		if e.team != "enemy" or not e.alive or e.state == "enter" or e.state == "executed":
			continue
		if absf(e.y - y) > 2.2:
			continue
		var d := U.hypot(e.x - x, e.z - z)
		if d > X.r + e.radius:
			continue
		var f := 1.0 - 0.5 * U.clamp(d / X.r, 0.0, 1.0)
		var dirYaw: float = atan2(e.x - x, e.z - z) if d > 0.05 else atan2(a.vx, a.vz)
		var dmg := U.jsround(X.dmg * f * (1.5 if e.state == "broken" else 1.0))
		e.hp -= dmg
		e.posture += X.post * f
		e.postureDelay = 1.6
		n += 1
		_comboHit(w)
		w.events.append({"type": "arrowHit", "who": e.id, "id": a.id, "kind": "blast", "dmg": dmg, "crit": false, "back": false, "x": e.x, "y": e.y + 1.1, "z": e.z, "dir": dirYaw, "combo": w.combo.n, "power": 1.0})
		if e.hp <= 0.0:
			kill(w, e, dirYaw, 3.2)
			continue
		if e.posture >= e.maxPosture:
			breakPosture(w, e, dirYaw)
			continue
		if e.F.armor >= 1.0:
			knock(e, dirYaw, 0.8)
		else:
			knock(e, dirYaw, 2.4 * f)
			setState(e, "stagger")
			e.hitHeavy = true
			e.move = null
			e.red = false
			e.glint = false
			e.yaw = dirYaw + PI
	w.player.focus = minf(TUNING.player.focusMax, w.player.focus + TUNING.player.focusPerHit * n)
	w.hitstop = maxf(w.hitstop, 0.06)
	w.events.append({"type": "blast", "x": x, "y": y, "z": z, "r": X.r, "hits": n})


func elementDamage(w, e, dmg: float, post: float, dirYaw: float, kind: String, x: float, y: float, z: float) -> bool:
	e.hp -= dmg
	e.posture += post
	e.postureDelay = 1.4
	_comboHit(w)
	w.events.append({"type": "arrowHit", "who": e.id, "kind": kind, "dmg": dmg, "crit": false, "back": false, "x": x, "y": y, "z": z, "vx": sin(dirYaw), "vy": 0.0, "vz": cos(dirYaw), "dir": dirYaw, "combo": w.combo.n, "power": 1.0, "noStick": true})
	if e.hp <= 0.0:
		kill(w, e, dirYaw, 1.2)
		return false
	return true


func poisonFoe(w, e) -> void:
	var V = TUNING.bow.poison
	var old = e.get("poison")
	var st: float = minf(V.stacks, old.stacks + 1.0) if old != null else 1.0
	e.poison = {"t": V.time, "stacks": st, "acc": old.acc if old != null else 0.0}
	w.events.append({"type": "poisoned", "who": e.id, "stacks": st, "x": e.x, "z": e.z})


func tickPoison(w, e, dt: float) -> void:
	var V = TUNING.bow.poison
	var P = e.poison
	P.t -= dt
	P.acc += dt
	if P.acc >= V.tick:
		P.acc -= V.tick
		var dmg := maxf(1.0, U.jsround(V.dps * P.stacks * V.tick))
		e.hp -= dmg
		w.player.focus = minf(TUNING.player.focusMax, w.player.focus + 0.01)
		w.events.append({"type": "poisonTick", "who": e.id, "dmg": dmg, "x": e.x, "y": e.y + 1.7 * e.F.scale, "z": e.z, "stacks": P.stacks})
		if e.hp <= 0.0:
			e.poison = null
			kill(w, e, e.yaw + PI, 0.3)
			w.events.append({"type": "poisonKill", "who": e.id})
			return
	if P.t <= 0.0:
		e.poison = null


func _thunderLive(e) -> bool:
	return e.team == "enemy" and e.alive and e.state != "enter" and e.state != "executed"


func thunderStrike(w, a, x: float, y: float, z: float, firstId) -> void:
	var H = TUNING.bow.thunder
	var cur = _find(w, firstId) if firstId != null else null
	if cur == null:
		var near := []
		for e in w.actors:
			if _thunderLive(e) and U.hypot(e.x - x, e.z - z) < 2.4:
				near.append(e)
		U.sort_by(near, func(e): return U.hypot(e.x - x, e.z - z))
		cur = near[0] if not near.is_empty() else null
	var chain := []
	var hit := {}
	var dmg: float = a.dmg
	var fx := x
	var fz := z
	var i := 0
	while cur != null and i <= H.chain:
		hit[cur.id] = true
		var dirYaw := atan2(cur.x - fx, cur.z - fz)
		if dirYaw == 0.0:
			dirYaw = atan2(a.vx, a.vz)
		chain.append({"id": cur.id, "x": cur.x, "y": cur.y + 1.1 * cur.F.scale, "z": cur.z})
		if elementDamage(w, cur, U.jsround(dmg), H.post * (H.chainK if i else 1.0), dirYaw, "thunder", cur.x, cur.y + 1.3 * cur.F.scale, cur.z):
			if cur.posture >= cur.maxPosture:
				breakPosture(w, cur, dirYaw)
			elif cur.state != "frozen":
				setState(cur, "shocked")
				cur.shockT = H.stunBoss if cur.F.get("boss") else H.stun * (0.75 if i else 1.0)
				cur.move = null
				cur.red = false
				cur.glint = false
				cur.vx = 0.0
				cur.vz = 0.0
		fx = cur.x
		fz = cur.z
		dmg *= H.chainK
		var c = cur
		var near := []
		for e in w.actors:
			if _thunderLive(e) and not hit.has(e.id) and U.hypot(e.x - c.x, e.z - c.z) < H.chainR:
				near.append(e)
		U.sort_by(near, func(e): return U.hypot(e.x - c.x, e.z - c.z))
		cur = near[0] if not near.is_empty() else null
		i += 1
	w.player.focus = minf(TUNING.player.focusMax, w.player.focus + TUNING.player.focusPerHit * chain.size() * 0.5)
	w.hitstop = maxf(w.hitstop, 0.07)
	w.events.append({"type": "thunder", "x": x, "y": y, "z": z, "chain": chain, "power": a.power})


func freezeHit(w, a, e, x: float, y: float, z: float) -> void:
	var I = TUNING.bow.ice
	var dirYaw := atan2(a.vx, a.vz)
	if not elementDamage(w, e, a.dmg, a.post, dirYaw, "ice", x, maxf(y, e.y + 1.0), z):
		return
	if e.posture >= e.maxPosture:
		breakPosture(w, e, dirYaw)
		return
	var T: float = I.freezeBoss if e.F.get("boss") else (I.freezeArmor if e.F.armor >= 1.0 else I.freeze)
	if e.state == "frozen":
		e.frozenT = maxf(e.frozenT, e.st + T)
	else:
		setState(e, "frozen")
		e.frozenT = T
	e.move = null
	e.red = false
	e.glint = false
	e.vx = 0.0; e.vz = 0.0; e.kx = 0.0; e.kz = 0.0
	w.events.append({"type": "freeze", "who": e.id, "x": e.x, "z": e.z, "t": T})


func frostBurst(w, a, x: float, y: float, z: float) -> void:
	var I = TUNING.bow.ice
	for e in w.actors.duplicate():
		if e.team != "enemy" or not e.alive or e.state == "enter" or e.state == "executed" or a.hits.has(e.id):
			continue
		if U.hypot(e.x - x, e.z - z) > I.burst + e.radius or absf(e.y - y) > 2.0:
			continue
		a.hits[e.id] = true
		freezeHit(w, a, e, e.x, e.y + 1.0, e.z)
	w.events.append({"type": "frost", "x": x, "y": y, "z": z, "r": I.burst})


func shatter(w, e, dirYaw: float) -> void:
	var I = TUNING.bow.ice
	e.hp -= I.shatter
	w.events.append({"type": "shatter", "who": e.id, "dmg": I.shatter, "x": e.x, "y": e.y + 1.0, "z": e.z})
	if e.hp <= 0.0:
		kill(w, e, dirYaw, 2.0)
		return
	setState(e, "stagger")
	e.hitHeavy = true
	knock(e, dirYaw, 1.2)


# ------------------------------------------------------------------------------- física
func accelerate(a, tx: float, tz: float, acc: float, dt: float) -> void:
	var dx: float = tx - a.vx
	var dz: float = tz - a.vz
	var l := sqrt(dx * dx + dz * dz)
	var m := acc * dt
	if l <= m:
		a.vx = tx
		a.vz = tz
	else:
		a.vx += (dx / l) * m
		a.vz += (dz / l) * m


func damp(a, dt: float, dec: float) -> void:
	var vx: float = a.vx
	var vz: float = a.vz
	var l := sqrt(vx * vx + vz * vz)
	if l < 1e-4:
		a.vx = 0.0
		a.vz = 0.0
		return
	var k := maxf(0.0, l - dec * dt) / l
	a.vx = vx * k
	a.vz = vz * k


func turnTo(yaw: float, want: float, mx: float) -> float:
	var d := U.wrap(want - yaw)
	return U.wrap(yaw + (-mx if d < -mx else (mx if d > mx else d)))


## Empurrão (recuo): velocidade que decai, percorrendo ~`dist` metros.
func knock(a, yaw: float, dist: float) -> void:
	var v := dist * 7.0
	a.kx = sin(yaw) * v
	a.kz = cos(yaw) * v


## Move com colisão contra obstáculos e o limite da arena (desliza ao longo deles).
func slide(w, a, dx: float, dz: float) -> void:
	a.x += dx
	a.z += dz
	collideStatic(w, a)


func collideStatic(w, a) -> void:
	var T = w.map.get("terreno")
	if T != null:
		# caminho rápido do terreno (mesma conta, com vetores numéricos): ver Terreno.empurrar
		var ledge = T.empurrar(a, a.team == "player" and a.state == "air", TUNING.vault.catch)
		if ledge != null:
			a.ledge = ledge
		if T.bloqueado(a.x, a.z):
			var okx: float = U.nz(a.get("okx"), a.x)
			var okz: float = U.nz(a.get("okz"), a.z)
			if not T.bloqueado(a.x, okz):
				a.z = okz
			elif not T.bloqueado(okx, a.z):
				a.x = okx
			else:
				a.x = okx
				a.z = okz
		a.okx = a.x
		a.okz = a.z
		return
	var obs: Array = w.map.obstacles
	var ay: float = a.y
	var ar: float = a.radius
	for o in obs:
		var oh = o.get("h")
		if oh != null and ay >= oh - 0.3:
			continue
		var ox: float = a.x - o.x
		var oz: float = a.z - o.z
		var r: float = o.r + ar
		var l2 := ox * ox + oz * oz
		if l2 < r * r:
			var l := sqrt(l2)
			if l == 0.0:
				l = 1e-3
			a.x = o.x + (ox / l) * r
			a.z = o.z + (oz / l) * r
			if a.team == "player" and a.state == "air" and oh != null and oh - ay < TUNING.vault.catch and oh - ay > 0.0:
				a.ledge = o
	var R: float = w.map.radius - ar
	var l := U.hypot(a.x, a.z)
	if l > R and a.state != "enter":
		a.x *= R / l
		a.z *= R / l


func physics(w, dt: float) -> void:
	var kd := exp(-7.0 * dt)
	var pslow: float = TUNING.bow.poison.slow
	for a in w.actors:
		if a.state == "vault" or (a.state == "finisher" and a.team == "player"):
			a.kx = 0.0
			a.kz = 0.0
			continue
		var slow: float = pslow if a.get("poison") != null else 1.0
		var dx: float = a.vx * dt * slow
		var dz: float = a.vz * dt * slow
		dx += (a.kx * (1.0 - kd)) / 7.0
		dz += (a.kz * (1.0 - kd)) / 7.0
		a.kx *= kd
		a.kz *= kd
		a.x += dx
		a.z += dz
		a.speed = U.hypot(a.vx, a.vz)
	separateBodies(w, 2)
	for a in w.actors:
		if a.state != "vault":
			collideStatic(w, a)
	separateBodies(w, 1)
	for a in w.actors.duplicate():
		if a.state == "vault":
			continue
		collideStatic(w, a)
		gravity(w, a, dt)


func separateBodies(w, passes: int) -> void:
	# mesma conta do JS, com as posições copiadas para vetores (as passadas são sequenciais)
	var live := []
	for a in w.actors:
		if a.alive and a.state != "executed":
			live.append(a)
	var n := live.size()
	if n < 2:
		return
	var X := PackedFloat64Array()
	var Z := PackedFloat64Array()
	var Y := PackedFloat64Array()
	var RR := PackedFloat64Array()
	var K := PackedFloat64Array()
	var skip := PackedByteArray()
	X.resize(n); Z.resize(n); Y.resize(n); RR.resize(n); K.resize(n); skip.resize(n)
	for i in n:
		var a = live[i]
		X[i] = a.x
		Z[i] = a.z
		Y[i] = a.y
		RR[i] = a.radius
		K[i] = 0.0 if a.team == "player" and a.state == "dodge" else 1.0
		var st: String = a.state
		skip[i] = 1 if st == "finisher" or st == "vault" or a.get("ghost") or a.get("hidden") else 0
	var moved := false
	for it in passes:
		for i in n:
			if skip[i]:
				continue
			for j in range(i + 1, n):
				if skip[j]:
					continue
				var r := RR[i] + RR[j]
				var dx := X[j] - X[i]
				if dx > r or dx < -r:
					continue
				var dz := Z[j] - Z[i]
				if dz > r or dz < -r:
					continue
				if absf(Y[i] - Y[j]) > 0.9:
					continue
				var l2 := dx * dx + dz * dz
				if l2 < r * r and l2 > 1e-8:
					var ka := K[i]
					var kb := K[j]
					if ka == 0.0 and kb == 0.0:
						continue
					var l := sqrt(l2)
					var push := (r - l) / 2.0
					var sa := ka / (ka + kb) * 2.0
					var sb := kb / (ka + kb) * 2.0
					X[i] -= (dx / l) * push * sa
					Z[i] -= (dz / l) * push * sa
					X[j] += (dx / l) * push * sb
					Z[j] += (dz / l) * push * sb
					moved = true
	if moved:
		for i in n:
			live[i].x = X[i]
			live[i].z = Z[i]


## Altura: pulo, queda das bordas e pouso.
func gravity(w, a, dt: float) -> void:
	if a.team == "player" and a.state == "attack" and a.move != null and a.move.get("leap"):
		return
	if a.get("airborne"):
		return
	var g := groundAt(w, a.x, a.z)
	if a.y <= g + 1e-3 and a.vy <= 0.0:
		a.y = g
		a.vy = 0.0
		return
	if a.team == "player" and a.get("ledge") != null and a.state == "air" and a.vy < 3.0:
		var o = a.ledge
		a.ledge = null
		startVault(w, a, o, true)
		return
	a.ledge = null
	var J = TUNING.jump
	var plunging: bool = a.state == "plunge" and a.st > J.plungeHang
	if plunging:
		a.vy = minf(a.vy, -2.0) - J.plungeG * dt
	else:
		a.vy -= J.g * dt
	a.y += a.vy * dt
	if a.team == "player" and not AIRBORNE_OK.has(a.state) and (a.state == "idle" or a.state == "move" or a.state == "block" or a.state == "land"):
		setState(a, "air")
		a.airSpeed = U.hypot(a.vx, a.vz)
	if a.y <= g:
		var vy: float = a.vy
		a.y = g
		a.vy = 0.0
		if a.team == "player":
			landed(w, a, vy)


## Progresso normalizado da ação para a animação (alinha o impacto do clipe ao da simulação).
static func actionPhase(t: float, dur: float, hit: float, clipImpact: float) -> float:
	if t <= hit:
		return (t / hit) * clipImpact
	return clipImpact + ((t - hit) / maxf(1e-3, dur - hit)) * (1.0 - clipImpact)


## api.reforco (jornada): reforço chamado no meio da luta.
func reforco(w, e, tipo: String, x: float, z: float):
	return Mundo.reforco(w, e, tipo, x, z, self)


## Testes/depuração: força uma ação dos chefes.
func forceNevoa(w, e, kind: String) -> void:
	NevoaB.nevoaAction(w, e, kind, self)


func forceGeneral(w, e, kind: String) -> void:
	GeneralB.generalAction(w, e, kind, self)


func forceDunas(w, e, kind: String) -> void:
	DunasB.dunasAction(w, e, kind, self)
