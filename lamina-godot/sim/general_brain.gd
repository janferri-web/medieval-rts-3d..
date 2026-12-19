# General Silencioso — lógica (IA) do chefe (porte de coroas/src/lamina/general/brain.js).
# Estados próprios: enter → intro → circle ⇄ approach → attack · stance · sheath · deflect · iai / final
# · flash · leap / backleap · phase · recover. Reações comuns ficam com a simulação (devolve false).
extends RefCounted

const U = preload("res://sim/util.gd")
const GD = preload("res://sim/general_dados.gd")
const NB = preload("res://sim/nevoa_brain.gd")

const D2R := PI / 180.0
const MY_STATES := {"enter": true, "intro": true, "circle": true, "idle": true, "approach": true, "attack": true, "stance": true, "sheath": true, "deflect": true, "iai": true, "final": true, "flash": true, "leap": true, "backleap": true, "phase": true, "recover": true}
const GUARD_STATES := {"circle": true, "idle": true, "approach": true, "recover": true, "stance": true, "deflect": true, "phase": true}


static func _N() -> Dictionary:
	return GD.GENERAL


static func pickRange(w, ab: Array) -> float:
	return ab[0] + w.rand.r() * (ab[1] - ab[0])


static func speedK(e) -> float:
	var g = e.get("gn")
	return _N().phase2.speed if g != null and g.phase == 2 else 1.0


static func init(w, e) -> void:
	var N := _N()
	e.gn = {
		"phase": 1,
		"cd": {"stance": 1.0, "iai": 3.0, "flash": 2.0, "leap": 4.0, "final": 4.0, "any": N.think.firstDelay},
		"thinkT": N.think.firstDelay,
		"read": 0.0,
		"readT": 0.0,
		"cutT": 0.0,
		"lastHp": e.hp,
		"prev": e.state,
		"hits": [],
		"waves": 0,
	}


static func useCd(e, k: String, scale: float = 1.0) -> void:
	var N := _N()
	var C: float = N[k].cd
	e.gn.cd[k] = C * scale
	e.gn.cd.any = N.globalCd


## Leitura do adversário: sobe a cada choque.
static func readUp(w, e, n: float = 1.0) -> void:
	var N := _N()
	var g = e.gn
	var before: float = g.read
	g.read = minf(N.read.max, g.read + n)
	g.readT = N.read.decay
	if before < N.read.max and g.read >= N.read.max:
		w.events.append({"type": "gnRead", "who": e.id, "x": e.x, "z": e.z})


static func wrapA(a: float) -> float:
	while a > PI:
		a -= PI * 2.0
	while a < -PI:
		a += PI * 2.0
	return a


static func front(e, dirYaw: float, arcDeg: float) -> bool:
	return absf(wrapA(e.yaw - (dirYaw + PI))) < arcDeg * D2R


# ------------------------------------------------------------------------------- defesa
## Golpe do jogador chegando nele (antes do dano). true = a lâmina aparou (sem dano).
static func swordGuard(w, e, m, dirYaw: float, api) -> bool:
	if e.get("gn") == null:
		init(w, e)
	var G = _N().guard
	var g = e.gn
	var p = w.player
	var isFront := front(e, dirYaw, G.arc)
	if not GUARD_STATES.has(e.state):
		return false
	if not isFront:
		if e.state == "stance":
			g.exposed = true
		return false
	if m.get("unblockable"):
		return false
	if m.get("kick") and e.state != "stance":
		api.setState(e, "stagger")
		e.hitHeavy = true
		e.move = null
		e.red = false
		e.glint = false
		w.events.append({"type": "gnGuardKicked", "who": e.id, "x": e.x, "z": e.z})
		return false
	var heavy: bool = U.truthy(m.get("heavy")) or U.truthy(m.get("guardBreak"))
	var chance: float
	if e.state == "stance" or e.state == "phase":
		chance = 1.0
	elif heavy:
		chance = G.heavy + g.read * 0.08
	else:
		chance = G.light + g.read * G.perRead
	if w.rand.r() >= chance * w.diff.react:
		return false
	e.posture += m.get("post", 10.0) * (G.heavyPost if heavy else G.post)
	e.postureDelay = 1.0
	e.yaw = dirYaw + PI
	api.knock(e, dirYaw, 0.6 if heavy else 0.25)
	api.knock(p, dirYaw + PI, 0.6 if heavy else 0.4)
	w.hitstop = maxf(w.hitstop, 0.06)
	var fromStance: bool = e.state == "stance" or e.state == "phase"
	w.events.append({"type": "gnDeflect", "who": e.id, "by": p.id, "x": (p.x + e.x) / 2.0, "y": 1.2, "z": (p.z + e.z) / 2.0, "dir": dirYaw, "heavy": heavy, "stance": fromStance})
	readUp(w, e)
	if e.posture >= e.maxPosture:
		e.posture = e.maxPosture - 1.0
		api.setState(e, "stagger")
		e.hitHeavy = true
		return true
	var riposte: bool = fromStance or g.get("deflects", 0) >= 1 or w.rand.r() < (G.riposte + g.read * G.riposteRead) * w.diff.react
	g.deflects = g.get("deflects", 0) + 1 if e.state == "deflect" else 1
	api.setState(e, "deflect")
	e.move = null
	e.red = false
	e.glint = false
	e.vx = 0.0
	e.vz = 0.0
	g.riposte = ("counter" if fromStance else "riposte") if riposte else null
	return true


## Flecha chegando de frente: corta no ar (com intervalo; na postura, sempre).
static func cutArrow(w, e, a, dirYaw: float, strong: bool, api) -> bool:
	if e.get("gn") == null:
		init(w, e)
	var C = _N().arrowCut
	var g = e.gn
	if not GUARD_STATES.has(e.state) or not front(e, dirYaw, C.arc):
		return false
	if w.t - g.cutT < C.gap:
		return false
	var stance: bool = e.state == "stance"
	if not stance and w.rand.r() >= (C.chance + g.read * 0.1) * w.diff.react:
		return false
	g.cutT = w.t
	if strong:
		e.posture += a.post * 0.6
		e.postureDelay = 1.0
	w.events.append({"type": "gnArrowCut", "who": e.id, "id": a.id, "x": a.x, "y": a.y, "z": a.z, "dir": dirYaw, "strong": strong})
	if not stance:
		api.setState(e, "deflect")
		e.move = null
		e.vx = 0.0
		e.vz = 0.0
		g.riposte = null
	e.yaw = dirYaw + PI
	return true


# ------------------------------------------------------------------------------- ataques
static func startCombo(w, e, api) -> void:
	var N := _N()
	var g = e.gn
	var opts := []
	for i in N.combos.size():
		var wt := 2.0
		if i == 3:
			wt = 1.2 if (g.read >= 1.0 or g.phase == 2) else 0.2
		elif i == 2:
			wt = 1.2
		opts.append([N.combos[i], wt])
	var keys: Array = U.sortear(opts, w.rand.r())
	var c := []
	for k in keys:
		c.append(N.strikes[k])
	e.combo = c
	e.comboIdx = 0
	NB.startStrike(w, e, e.combo[0], api, {"speed": speedK(e), "combo": true})


static func nextStrike(w, e, api) -> void:
	var def = e.combo[e.comboIdx]
	if e.comboIdx == e.combo.size() - 1 and e.combo.size() > 1 and w.rand.r() < _N().feint:
		def = U.spread(def, {"wind": def.wind + 0.25})
	NB.startStrike(w, e, def, api, {"speed": speedK(e), "combo": true})


static func sheathe(w, e, api, dur: float = -1.0) -> void:
	if dur < 0.0:
		dur = _N().sheath.dur
	api.setState(e, "sheath")
	e.sheathT = dur
	e.clicked = false
	e.move = null
	e.combo = null
	e.red = false
	e.glint = false
	w.events.append({"type": "gnSheath", "who": e.id, "dur": dur})


static func startStance(w, e, api) -> void:
	var N := _N()
	useCd(e, "stance")
	api.setState(e, "stance")
	e.stanceT = pickRange(w, N.stance.hold) * (N.phase2.stanceK if e.gn.phase == 2 else 1.0)
	e.vx = 0.0
	e.vz = 0.0
	e.move = null
	e.red = false
	e.glint = false
	w.events.append({"type": "gnStance", "who": e.id, "x": e.x, "z": e.z, "zone": N.stance.zone})


static func startFlash(w, e, api) -> void:
	useCd(e, "flash")
	api.setState(e, "flash")
	e.flash = {"fired": false}
	e.vx = 0.0
	e.vz = 0.0
	w.events.append({"type": "gnFlashWind", "who": e.id, "x": e.x, "z": e.z, "t": _N().flash.wind})


static func fireFlash(w, e) -> void:
	var F = _N().flash
	var n: int = 3 if e.gn.phase == 2 else 1
	if w.get("gnWaves") == null:
		w.gnWaves = []
	for i in n:
		var yaw: float = e.yaw + (i - (n - 1) / 2.0) * F.fan * D2R
		var s := {"id": w.nextArrow, "owner": e.id, "x": e.x + sin(yaw) * 0.9, "z": e.z + cos(yaw) * 0.9, "yaw": yaw, "speed": F.speed, "width": F.width, "len": F.len, "dmg": F.dmg, "travel": 0.0, "hit": false, "t": 0.0}
		w.nextArrow += 1
		w.gnWaves.append(s)
		w.events.append({"type": "gnFlash", "who": e.id, "id": s.id, "x": s.x, "z": s.z, "yaw": yaw})


## Saque que atravessa (um passe) ou o Saque Final (vários, em zigue-zague).
static func startIai(w, e, api, final: bool = false) -> void:
	var N := _N()
	useCd(e, "final" if final else "iai")
	if final:
		e.gn.cd.iai = maxf(e.gn.cd.iai, 3.0)
	api.setState(e, "final" if final else "iai")
	var wind: float = (N.final.wind if final else N.iai.wind) * speedK(e)
	e.iai = {"phase": "wind", "windT": wind, "passes": int(N.final.passes) if final else 1, "i": 0, "marks": 0, "checked": false, "final": final}
	e.vx = 0.0
	e.vz = 0.0
	e.move = null
	e.red = true
	w.events.append({"type": "gnFinalWind" if final else "gnIaiWind", "who": e.id, "x": e.x, "z": e.z, "t": wind})


static func beginPass(w, e, api) -> void:
	var N := _N()
	var k = e.iai
	var p = w.player
	var zig := 0.0
	if k.final:
		zig = (-1.0 if k.i % 2 else 1.0) * 22.0 * D2R * (1.0 if k.i > 0 else 0.0)
	var yaw: float = api.yawTo(e, p) + zig
	var d: float = sqrt(api.dist2(e, p))
	k.yaw = yaw
	k.left = minf(N.iai.maxDist, d) + N.iai.past
	k.checked = false
	k.phase = "dash"
	e.yaw = yaw
	e.ghost = true
	w.events.append({"type": "gnDash", "who": e.id, "x": e.x, "z": e.z, "yaw": yaw, "n": k.i, "final": k.final})


## Distância do ponto P ao segmento AB (no chão).
static func segDist(px: float, pz: float, ax: float, az: float, bx: float, bz: float) -> float:
	var dx := bx - ax
	var dz := bz - az
	var l2 := dx * dx + dz * dz
	if l2 == 0.0:
		l2 = 1e-9
	var t := maxf(0.0, minf(1.0, ((px - ax) * dx + (pz - az) * dz) / l2))
	return U.hypot(px - (ax + dx * t), pz - (az + dz * t))


static func runIai(w, e, dt: float, api) -> void:
	var N := _N()
	var k = e.iai
	var p = w.player
	var I = N.iai
	if k.phase == "wind":
		api.damp(e, dt, 16.0)
		if e.st < k.windT * 0.8:
			e.yaw = api.turnTo(e.yaw, api.yawTo(e, p), 10.0 * dt)
		if e.st >= k.windT:
			beginPass(w, e, api)
		return
	if k.phase == "dash":
		var step := minf(k.left, I.speed * dt)
		var ax: float = e.x
		var az: float = e.z
		api.slide(w, e, sin(k.yaw) * step, cos(k.yaw) * step)
		var moved := U.hypot(e.x - ax, e.z - az)
		k.left -= step
		e.vx = 0.0
		e.vz = 0.0
		if not k.checked and p.alive and segDist(p.x, p.z, ax, az, e.x, e.z) <= I.width + p.radius:
			k.checked = true
			if p.y - e.y > 0.9:
				w.events.append({"type": "enemyWhiff", "who": e.id, "jumped": true})
			elif p.iframes > 0.0:
				api.enemyHitsPlayer(w, e, {"dmg": I.dmg, "red": true})
			else:
				k.marks += 1
				w.events.append({"type": "gnMarked", "who": p.id, "by": e.id, "x": p.x, "y": 1.1, "z": p.z, "yaw": k.yaw, "n": k.marks})
		if k.left <= 1e-4 or moved < step * 0.3:
			if not k.checked:
				w.events.append({"type": "enemyWhiff", "who": e.id})
			k.i += 1
			e.ghost = false
			if k.i < k.passes:
				k.phase = "turn"
				k.turnT = N.final.gap
			else:
				k.phase = "after"
				k.afterT = I.after
				w.events.append({"type": "gnPassEnd", "who": e.id, "x": e.x, "z": e.z, "yaw": k.yaw})
			e.st = 0.0
		return
	if k.phase == "turn":
		api.damp(e, dt, 20.0)
		e.yaw = api.turnTo(e.yaw, api.yawTo(e, p), 18.0 * dt)
		if e.st >= k.turnT:
			e.st = 0.0
			beginPass(w, e, api)
		return
	if k.phase == "after":
		api.damp(e, dt, 18.0)
		if e.st >= k.afterT:
			k.phase = "sheath"
			e.st = 0.0
			e.red = false
			w.events.append({"type": "gnSheath", "who": e.id, "dur": N.final.sheath if k.final else I.sheath})
		return
	if k.phase == "sheath":
		api.damp(e, dt, 18.0)
		var dur: float = N.final.sheath if k.final else I.sheath
		if e.st >= dur:
			w.events.append({"type": "gnClick", "who": e.id, "x": e.x, "z": e.z, "marks": k.marks, "final": k.final})
			if k.marks and p.alive:
				var dmg: float = N.final.dmg * k.marks if k.final else I.dmg
				w.events.append({"type": "gnCutLands", "who": p.id, "by": e.id, "x": p.x, "z": p.z, "n": k.marks, "final": k.final})
				api.enemyHitsPlayer(w, e, {"dmg": dmg, "red": true, "knock": true, "sure": true})
			e.iai = null
			api.setState(e, "recover")
			e.recoverT = 0.45
			e.gn.thinkT = pickRange(w, N.think.every) * 0.5


static func startLeap(w, e, api, back: bool = false) -> void:
	var N := _N()
	if not back:
		useCd(e, "leap")
	api.setState(e, "backleap" if back else "leap")
	var p = w.player
	var L = N.leap
	var tx: float
	var tz: float
	if back:
		var a: float = api.yawTo(p, e) + (w.rand.r() - 0.5) * 0.7
		tx = e.x + sin(a) * L.back.dist
		tz = e.z + cos(a) * L.back.dist
	else:
		var a: float = api.yawTo(e, p)
		var d: float = sqrt(api.dist2(e, p))
		var l := maxf(0.0, d - 1.1)
		tx = e.x + sin(a) * l
		tz = e.z + cos(a) * l
	e.leap = {"phase": "air" if back else "wind", "x0": e.x, "z0": e.z, "tx": tx, "tz": tz, "air": L.back.air if back else L.air, "h": L.back.h if back else L.h, "back": back, "done": false}
	e.vx = 0.0
	e.vz = 0.0
	e.move = null
	e.red = false
	e.glint = false
	e.airborne = true
	w.events.append({"type": "gnBackleap" if back else "gnLeapWind", "who": e.id, "x": e.x, "z": e.z})


static func runLeap(w, e, dt: float, api) -> void:
	var N := _N()
	var k = e.leap
	var p = w.player
	var L = N.leap
	if k.phase == "wind":
		api.damp(e, dt, 18.0)
		e.yaw = api.turnTo(e.yaw, api.yawTo(e, p), 10.0 * dt)
		if e.st >= L.wind:
			var a: float = api.yawTo(e, p)
			var d: float = sqrt(api.dist2(e, p))
			var l := minf(L.maxDist, maxf(0.0, d - 1.1))
			k.x0 = e.x
			k.z0 = e.z
			k.tx = e.x + sin(a) * l
			k.tz = e.z + cos(a) * l
			k.phase = "air"
			e.st = 0.0
			w.events.append({"type": "gnLeap", "who": e.id, "x": e.x, "z": e.z})
		return
	if k.phase == "air":
		var u := minf(1.0, e.st / k.air)
		var ux: float = k.x0 + (k.tx - k.x0) * u
		var uz: float = k.z0 + (k.tz - k.z0) * u
		api.slide(w, e, ux - e.x, uz - e.z)
		e.y = 4.0 * k.h * u * (1.0 - u)
		e.vx = 0.0
		e.vz = 0.0
		e.yaw = api.turnTo(e.yaw, api.yawTo(e, p), (8.0 if k.back else 4.0) * dt)
		if u >= 1.0:
			e.y = 0.0
			e.airborne = false
			w.events.append({"type": "gnLand", "who": e.id, "x": e.x, "z": e.z, "back": k.back})
			if k.back:
				e.leap = null
				afterBackleap(w, e, api)
				return
			k.phase = "cut"
			e.st = 0.0
			var ix: float = e.x + sin(e.yaw) * 0.9
			var iz: float = e.z + cos(e.yaw) * 0.9
			var dp := U.hypot(p.x - ix, p.z - iz)
			var rel := absf(wrapA(api.yawTo(e, p) - e.yaw)) / D2R
			w.events.append({"type": "gnLeapCut", "who": e.id, "x": ix, "z": iz, "r": L.r})
			if p.alive and dp <= L.r + p.radius and (rel <= L.arc / 2.0 or dp < 1.2) and p.y < 1.0:
				api.enemyHitsPlayer(w, e, {"dmg": L.dmg, "knock": true})
			else:
				w.events.append({"type": "enemyWhiff", "who": e.id, "jumped": p.y >= 1.0})
		return
	api.damp(e, dt, 14.0)
	if e.st >= L.recover:
		e.leap = null
		sheathe(w, e, api, 0.45)


## Pousou do salto para trás: espera na postura, atravessa com o saque ou corta à distância.
static func afterBackleap(w, e, api) -> void:
	var N := _N()
	var p = w.player
	var A = N.afterBackleap
	var d: float = sqrt(api.dist2(e, p))
	var opts := [["stance", A.stance]]
	if e.gn.cd.iai <= 0.0 and d >= N.iai.minDist and d <= N.iai.maxDist:
		opts.append(["iai", A.iai])
	if e.gn.cd.flash <= 0.0 and d >= N.flash.minDist - 1.0:
		opts.append(["flash", A.flash])
	if e.gn.cd.leap <= 0.0 and d >= 3.0:
		opts.append(["leap", A.leap])
	var pick = U.sortear(opts, w.rand.r())
	match pick:
		"iai": startIai(w, e, api)
		"flash": startFlash(w, e, api)
		"leap": startLeap(w, e, api)
		_:
			startStance(w, e, api)
			e.gn.cd.stance = N.stance.cd


static func startPhase2(w, e, api) -> void:
	e.gn.phase = 2
	e.gn.cd.final = 1.5
	api.setState(e, "phase")
	e.vx = 0.0
	e.vz = 0.0
	e.move = null
	e.combo = null
	e.red = false
	e.glint = false
	w.events.append({"type": "gnPhase2", "who": e.id, "x": e.x, "z": e.z})


# ------------------------------------------------------------------------------- decisão
static func _ready(cd, k: String) -> bool:
	return cd[k] <= 0.0 and cd.any <= 0.0


static func think(w, e, d: float, api) -> void:
	var N := _N()
	var p = w.player
	var T = N.think
	var g = e.gn
	var cd = g.cd
	var archer: bool = p.weapon == "bow"
	var reach: float = T.near + p.radius + e.radius
	var opts := []
	if d <= reach:
		opts.append(["combo", 4.0])
		if _ready(cd, "stance"):
			opts.append(["stance", 1.8])
		opts.append(["backleap", 0.9 + 0.3 * g.read])
	elif d <= T.far:
		opts.append(["approach", 2.2])
		if _ready(cd, "stance") and d >= N.stance.minDist:
			opts.append(["stance", 0.8 if archer else 3.0])
		if _ready(cd, "iai") and d >= N.iai.minDist:
			opts.append(["iai", 3.5 if archer else 2.4])
		if _ready(cd, "leap") and d >= N.leap.minDist and d <= N.leap.maxDist:
			opts.append(["leap", 1.4])
		if _ready(cd, "flash") and d >= N.flash.minDist:
			opts.append(["flash", 3.0 if archer else 1.2])
	else:
		opts.append(["approach", 2.0])
		if _ready(cd, "flash"):
			opts.append(["flash", 4.0 if archer else 3.0])
		if _ready(cd, "iai") and d <= N.iai.maxDist:
			opts.append(["iai", 2.0])
	if g.phase == 2 and _ready(cd, "final") and d >= N.final.minDist and d <= N.final.maxDist:
		opts.append(["final", 2.6])
	var pick = U.sortear(opts, w.rand.r())
	match pick:
		"combo": startCombo(w, e, api)
		"approach": api.setState(e, "approach")
		"stance": startStance(w, e, api)
		"backleap": startLeap(w, e, api, true)
		"iai": startIai(w, e, api)
		"final": startIai(w, e, api, true)
		"leap": startLeap(w, e, api)
		"flash": startFlash(w, e, api)


# ------------------------------------------------------------------------------- cérebro
static func generalBrain(w, e, dt: float, api, d: float, toP: float) -> bool:
	var N := _N()
	if e.get("gn") == null:
		init(w, e)
	var p = w.player
	var g = e.gn
	for k in g.cd:
		if g.cd[k] > 0.0:
			g.cd[k] -= dt
	if g.thinkT > 0.0:
		g.thinkT -= dt
	if g.readT > 0.0:
		g.readT -= dt
		if g.readT <= 0.0 and g.read > 0.0:
			g.read -= 1.0
			g.readT = N.read.decay
	var took: bool = e.hp < g.lastHp
	if took:
		g.hits.append(w.t)
	if took and (e.state == "stagger" or e.state == "broken" or (e.state == "hit" and e.get("hitHeavy"))) and g.read > 0.0 and w.t - g.get("readDropT", -9.0) > 1.5:
		g.read -= 1.0
		g.readDropT = w.t
	g.lastHp = e.hp
	var keep := []
	for t in g.hits:
		if w.t - t < 1.8:
			keep.append(t)
	g.hits = keep
	var prev = g.prev
	g.prev = e.state
	if e.state == "parried" and prev != "parried":
		readUp(w, e)
	if not MY_STATES.has(e.state):
		e.ghost = false
		e.airborne = false
		if e.get("y", 0.0) > 0.0 and e.state != "dead":
			e.y = maxf(0.0, e.y - dt * 6.0)
		e.iai = null
		e.leap = null
		e.flash = null
		return false
	if e.state == "circle" and (prev == "hit" or prev == "stagger") and p.alive:
		if w.rand.r() < N.hurt.backhop:
			startLeap(w, e, api, true)
			return true
		g.thinkT = minf(g.thinkT, 0.2)
	if g.phase == 1 and e.hp <= e.maxHp * N.phase2.at and (e.state == "circle" or e.state == "recover" or e.state == "approach" or e.state == "stance"):
		startPhase2(w, e, api)
		return true

	match e.state:
		"enter":
			e.yaw = api.turnTo(e.yaw, toP, 4.0 * dt)
			var s: float = N.walk * 1.2
			api.accelerate(e, sin(toP) * s, cos(toP) * s, 14.0, dt)
			if e.st > e.enterT or d < N.think.ring + 4.0:
				api.setState(e, "intro")
				w.events.append({"type": "gnIntro", "who": e.id, "x": e.x, "z": e.z})
		"intro":
			api.damp(e, dt, 10.0)
			e.yaw = api.turnTo(e.yaw, toP, 3.0 * dt)
			if e.st >= N.intro:
				api.setState(e, "circle")
		"idle", "circle":
			e.yaw = api.turnTo(e.yaw, toP, 6.0 * dt)
			e.circleT -= dt
			if e.circleT <= 0.0:
				e.circleT = 1.6 + w.rand.r() * 1.8
				e.circleDir = -1.0 if w.rand.r() < 0.5 else 1.0
			var ring: float = N.think.ring
			var radial: float = api.clamp((d - ring) * 0.9, -0.6, 1.0)
			var tx: float = sin(toP) * radial + cos(toP) * e.circleDir * 0.5
			var tz: float = cos(toP) * radial - sin(toP) * e.circleDir * 0.5
			var l := U.hypot(tx, tz)
			if l == 0.0:
				l = 1.0
			var s: float = N.walk * minf(1.0, l) * 0.85
			api.accelerate(e, (tx / l) * s, (tz / l) * s, 8.0, dt)
			if not p.alive:
				api.damp(e, dt, 10.0)
			elif g.thinkT <= 0.0:
				g.thinkT = pickRange(w, N.think.everyNear if d < N.think.far else N.think.every)
				think(w, e, d, api)
		"approach":
			e.yaw = api.turnTo(e.yaw, toP, 9.0 * dt)
			var reach: float = N.think.near + p.radius + e.radius
			if d <= reach:
				startCombo(w, e, api)
			else:
				var s: float = N.run if d > 6.0 else N.walk * 1.9
				api.accelerate(e, sin(toP) * s, cos(toP) * s, 20.0, dt)
				if e.st > 3.2:
					api.setState(e, "circle")
					g.thinkT = 0.2
		"attack":
			var done := NB.runStrike(w, e, dt, api)
			if e.state == "attack" and done:
				var c = e.get("combo")
				if c != null and e.comboIdx < c.size() - 1 and p.alive and d < e.move.range + 1.8 + p.radius:
					e.comboIdx += 1
					nextStrike(w, e, api)
				else:
					sheathe(w, e, api)
		"sheath":
			api.damp(e, dt, 12.0)
			e.yaw = api.turnTo(e.yaw, toP, 2.5 * dt)
			if not e.clicked and e.st >= e.sheathT * N.sheath.click / N.sheath.dur:
				e.clicked = true
				w.events.append({"type": "gnClick", "who": e.id, "x": e.x, "z": e.z, "marks": 0})
			if e.st >= e.sheathT:
				if p.alive and d < N.think.near + p.radius + e.radius and w.rand.r() < N.sheathHop:
					startLeap(w, e, api, true)
				else:
					api.setState(e, "circle")
					g.thinkT = minf(g.thinkT, pickRange(w, N.think.everyNear))
		"deflect":
			api.damp(e, dt, 16.0)
			e.yaw = api.turnTo(e.yaw, toP, 8.0 * dt)
			if g.get("riposte") != null and e.st >= 0.08:
				var kind = g.riposte
				g.riposte = null
				g.deflects = 0
				NB.startStrike(w, e, N.counter if kind == "counter" else N.strikes.riposte, api, {"speed": speedK(e)})
				w.events.append({"type": "gnCounter", "who": e.id, "x": e.x, "z": e.z})
			elif e.st >= N.guard.dur:
				g.deflects = 0
				sheathe(w, e, api, 0.32)
		"stance":
			api.damp(e, dt, 14.0)
			e.yaw = api.turnTo(e.yaw, toP, N.stance.turn * dt)
			if g.get("exposed"):
				g.exposed = false
				startLeap(w, e, api, true)
			else:
				var gap: float = d - p.radius - e.radius
				var facing: bool = absf(wrapA(toP - e.yaw)) < N.stance.arc * D2R
				if p.alive and gap <= N.stance.zone and facing and p.y < 1.4:
					NB.startStrike(w, e, N.counter, api, {"speed": speedK(e)})
					w.events.append({"type": "gnCounter", "who": e.id, "x": e.x, "z": e.z, "zone": true})
				elif e.st >= e.stanceT:
					if g.cd.final <= 0.0 and g.phase == 2 and d >= N.final.minDist and d <= N.final.maxDist:
						startIai(w, e, api, true)
					elif g.cd.iai <= 0.0 and d >= N.iai.minDist and d <= N.iai.maxDist:
						startIai(w, e, api)
					elif g.cd.flash <= 0.0 and d >= N.flash.minDist:
						startFlash(w, e, api)
					else:
						api.setState(e, "approach")
		"iai", "final":
			runIai(w, e, dt, api)
		"flash":
			var F = N.flash
			api.damp(e, dt, 16.0)
			var wind: float = F.wind * speedK(e)
			if e.st < wind * 0.8:
				e.yaw = api.turnTo(e.yaw, toP, 8.0 * dt)
			if not e.flash.fired and e.st >= wind:
				e.flash.fired = true
				fireFlash(w, e)
			if e.st >= wind + F.recover:
				e.flash = null
				sheathe(w, e, api, 0.45)
		"leap", "backleap":
			runLeap(w, e, dt, api)
		"phase":
			api.damp(e, dt, 12.0)
			e.yaw = api.turnTo(e.yaw, toP, 2.0 * dt)
			if e.st >= N.phase2.pose:
				api.setState(e, "circle")
				g.thinkT = 0.2
		"recover":
			api.damp(e, dt, 12.0)
			e.yaw = api.turnTo(e.yaw, toP, 3.0 * dt)
			if e.st > e.get("recoverT", 0.35):
				api.setState(e, "circle")
	return true


# ------------------------------------------------------------------------------- mundo
## Arcos de ar do corte à distância. Chamado uma vez por passo.
static func generalWorld(w, dt: float, api) -> void:
	var list = w.get("gnWaves")
	if list == null or list.is_empty():
		return
	var p = w.player
	var i: int = list.size() - 1
	while i >= 0:
		var s = list[i]
		s.t += dt
		var dx := sin(s.yaw)
		var dz := cos(s.yaw)
		var px: float = s.x
		var pz: float = s.z
		var step: float = s.speed * dt
		s.x += dx * step
		s.z += dz * step
		s.travel += step
		var end: bool = s.travel >= s.len or U.hypot(s.x, s.z) > w.map.radius - 0.3
		for o in w.map.obstacles:
			if o.get("h") != null and o.h < 1.0:
				continue
			if U.hypot(s.x - o.x, s.z - o.z) < o.r + 0.3:
				end = true
		if not s.hit and p.alive:
			var rx: float = p.x - px
			var rz: float = p.z - pz
			var along := rx * dx + rz * dz
			var lat := absf(rx * dz - rz * dx)
			if along >= -0.5 and along <= step + 0.5 and lat <= s.width / 2.0 + p.radius:
				s.hit = true
				var owner = null
				for a in w.actors:
					if a.id == s.owner:
						owner = a
						break
				if owner == null:
					owner = {"id": s.owner, "F": {}, "posture": 0.0}
				if p.y > 1.7:
					w.events.append({"type": "enemyWhiff", "who": owner.id, "jumped": true})
				else:
					var src := {"id": owner.id, "F": owner.F, "x": p.x - dx, "z": p.z - dz, "posture": 0.0}
					api.enemyHitsPlayer(w, src, {"dmg": s.dmg, "proj": true})
					w.events.append({"type": "gnFlashHit", "who": p.id, "x": p.x, "z": p.z, "dir": s.yaw, "id": s.id})
					end = true
		if end:
			list.remove_at(i)
			w.events.append({"type": "gnFlashEnd", "id": s.id, "x": s.x, "z": s.z, "yaw": s.yaw})
		i -= 1


## O chefe caiu: os arcos em voo se desfazem.
static func generalDeath(w, e) -> void:
	if w.get("gnWaves") != null:
		var keep := []
		for s in w.gnWaves:
			if s.owner != e.id:
				keep.append(s)
		w.gnWaves = keep
	e.ghost = false
	e.airborne = false


## Força uma ação (testes e depuração): combo, stance, iai, final, flash, leap, backleap, phase2.
static func generalAction(w, e, kind: String, api) -> void:
	if e.get("gn") == null:
		init(w, e)
	e.gn.thinkT = 99.0
	match kind:
		"combo": startCombo(w, e, api)
		"stance": startStance(w, e, api)
		"iai": startIai(w, e, api)
		"final":
			e.gn.phase = 2
			startIai(w, e, api, true)
		"flash": startFlash(w, e, api)
		"leap": startLeap(w, e, api)
		"backleap": startLeap(w, e, api, true)
		"phase2": startPhase2(w, e, api)
