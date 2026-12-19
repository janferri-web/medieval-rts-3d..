# Espadachim da Névoa — lógica (IA) do chefe e do clone de água (porte de coroas/src/lamina/nevoa/brain.js).
# Só decide e move. Usa os sistemas comuns da simulação através de `api` (a instância de sim.gd).
# Estados: enter → intro → circle ⇄ approach → attack · seal · dash · lurk · recover.
extends RefCounted

const U = preload("res://sim/util.gd")
const NC = preload("res://sim/nevoa_config.gd")
const ND = preload("res://sim/nevoa_dados.gd")

const D2R := PI / 180.0
const MY_STATES := {"enter": true, "intro": true, "circle": true, "idle": true, "approach": true, "attack": true, "recover": true, "seal": true, "dash": true, "lurk": true}


static func nvInit(w, e) -> void:
	var N: Dictionary = ND.NEVOA
	e.nv = {
		"phase": 1,
		"cd": {"dash": 2.5, "mist": 7.0, "clone": 10.0, "water": 3.5, "any": N.think.firstDelay},
		"thinkT": N.think.firstDelay,
		"ambushLeft": 0,
		"stepT": 0.0,
		"queue": null,
		"flank": 1.0,
	}


static func speedK(e) -> float:
	var nv = e.get("nv")
	return ND.NEVOA.phase2.speed if nv != null and nv.phase == 2 else 1.0


static func pickRange(w, ab: Array) -> float:
	return ab[0] + w.rand.r() * (ab[1] - ab[0])


## Começa um golpe (preparação → janela ativa → recuperação).
static func startStrike(w, e, def: Dictionary, api, opts: Dictionary = {}) -> void:
	var p = w.player
	var m := NC.moveDef(def, opts.get("speed", 1.0))
	m.key = "nv"
	m.ambush = U.truthy(opts.get("ambush"))
	e.move = m
	if not opts.get("combo"):
		e.combo = null
	e.moveT = 0.0
	e.hitDone = {}
	e.red = U.truthy(def.get("red"))
	e.glint = false
	e.target = null
	if not opts.get("keepYaw"):
		e.yaw = api.turnTo(e.yaw, api.yawTo(e, p), 70.0 * D2R)
	var d: float = sqrt(api.dist2(e, p)) - p.radius - e.radius
	e.lungeLen = api.clamp(d - 0.9, 0.0, def.lunge)
	api.setState(e, "attack")
	w.events.append({"type": "enemySwing", "who": e.id, "red": e.red, "clip": def.clip})
	if opts.get("ambush"):
		w.events.append({"type": "nvWindup", "who": e.id, "x": e.x, "z": e.z, "t": m.hit})


## Golpe em andamento: a lâmina varre de sweep[0] a sweep[1] graus durante a janela ativa. true = terminou.
static func runStrike(w, e, dt: float, api) -> bool:
	var m = e.move
	var p = w.player
	e.moveT += dt
	var toP: float = api.yawTo(e, p)
	var d: float = sqrt(api.dist2(e, p))
	if e.moveT < m.track:
		e.yaw = api.turnTo(e.yaw, toP, 6.0 * dt * w.diff.react)
	api.runLunge(w, e, dt)
	if not e.glint and not e.red and e.moveT >= m.hit - 0.36:
		e.glint = true
		w.events.append({"type": "glint", "who": e.id})
	if e.moveT >= m.hit and not e.hitDone.has(p.id) and not e.hitDone.has(-1):
		var act := maxf(1e-3, m.hitEnd - m.hit)
		var u0: float = api.clamp((e.moveT - dt - m.hit) / act, 0.0, 1.0)
		var u1: float = api.clamp((e.moveT - m.hit) / act, 0.0, 1.0)
		var a0: float = m.sweep[0] + (m.sweep[1] - m.sweep[0]) * u0
		var a1: float = m.sweep[0] + (m.sweep[1] - m.sweep[0]) * u1
		var rel: float = api.wrap(toP - e.yaw) / D2R
		var pad: float = atan2(p.radius + 0.15, maxf(0.3, d)) / D2R
		var lo := minf(a0, a1) - pad
		var hi := maxf(a0, a1) + pad
		var covered := d < 0.9
		for k in [-1, 0, 1]:
			if covered:
				break
			covered = rel + 360.0 * k >= lo and rel + 360.0 * k <= hi
		var dy: float = p.y - e.y
		var over: bool = dy > 0.5 if m.get("low") else absf(dy) > 1.3
		var inReach: bool = d <= m.range + p.radius
		if m.get("shock") and u1 > 0.0:
			var ix: float = e.x + sin(e.yaw) * m.range * 0.75
			var iz: float = e.z + cos(e.yaw) * m.range * 0.75
			if U.hypot(p.x - ix, p.z - iz) < m.shock + p.radius:
				covered = true
				inReach = true
		if covered and inReach and not over and p.alive:
			e.hitDone[p.id] = true
			api.enemyHitsPlayer(w, e, m)
			if e.state != "attack":
				return true
		elif e.moveT >= m.hitEnd:
			e.hitDone[-1] = true
			w.events.append({"type": "enemyWhiff", "who": e.id, "jumped": over})
	if m.get("shock") and not m.get("shockDone") and e.moveT >= m.hit:
		m.shockDone = true
		var ix: float = e.x + sin(e.yaw) * m.range * 0.75
		var iz: float = e.z + cos(e.yaw) * m.range * 0.75
		w.events.append({"type": "nvSlam", "who": e.id, "x": ix, "z": iz, "r": m.shock})
	return e.moveT >= m.dur


static func comboList(e) -> Array:
	var N: Dictionary = ND.NEVOA
	var c: Array = N.combo.duplicate()
	if e.nv.phase == 2:
		c.insert(3, N.comboP2Extra)
	return c


static func startCombo(w, e, api) -> void:
	e.combo = comboList(e)
	e.comboIdx = 0
	startStrike(w, e, e.combo[0], api, {"speed": speedK(e), "combo": true})


static func startSeal(w, e, kind: String, api) -> void:
	var N: Dictionary = ND.NEVOA
	api.setState(e, "seal")
	var dur: float
	match kind:
		"mist": dur = N.mist.seal
		"clone": dur = N.clone.seal
		"water": dur = N.water.seal
		_: dur = N.phase2.roar
	e.seal = {"kind": kind, "dur": dur, "fired": false}
	e.vx = 0.0
	e.vz = 0.0
	e.move = null
	e.red = false
	e.glint = false
	w.events.append({"type": "nvSeal", "who": e.id, "kind": kind, "x": e.x, "z": e.z, "dur": dur})


static func startDash(w, e, api) -> void:
	api.setState(e, "dash")
	e.dashPhase = "wind"
	e.dashDist = 0.0
	e.move = null
	e.red = true
	w.events.append({"type": "nvDashWind", "who": e.id, "x": e.x, "z": e.z})


static func useCd(e, k: String) -> void:
	var N: Dictionary = ND.NEVOA
	var p2: bool = e.nv.phase == 2
	var C := 0.0
	match k:
		"dash": C = N.dash.cd
		"mist": C = N.mist.cd * (N.phase2.mistCd if p2 else 1.0)
		"clone": C = N.clone.cd * (N.phase2.cloneCd if p2 else 1.0)
		"water": C = N.water.cd
	e.nv.cd[k] = C
	e.nv.cd.any = N.globalCd


static func clonesOf(w, e) -> Array:
	var out := []
	for a in w.actors:
		if a.alive and a.get("F") != null and a.F.get("clone") and a.get("owner") == e.id:
			out.append(a)
	return out


## Algum ator vivo (fora o próprio c) sobreposto a c.
static func _ocupado(w, c) -> bool:
	for o in w.actors:
		if not is_same(o, c) and o.alive and U.hypot(c.x - o.x, c.z - o.z) < c.radius + o.radius:
			return true
	return false


static func spawnClone(w, e, api, side: float):
	var N: Dictionary = ND.NEVOA
	var F = api.FOES.nevoaClone
	var p = w.player
	var toP: float = api.yawTo(e, p)
	var s: float = N.clone.side * side
	var x: float = e.x + cos(toP) * s
	var z: float = e.z - sin(toP) * s
	var cd: float = 0.6 + w.rand.r() * 0.6
	var c = api.addActor(w, {
		"team": "enemy", "type": "nevoaClone", "x": x, "z": z, "yaw": toP, "hp": F.hp, "maxHp": F.hp, "maxPosture": F.posture, "radius": F.radius * F.scale, "F": F,
		"state": "rise", "cooldown": cd, "circleDir": side, "owner": e.id, "lifeT": N.clone.life,
	})
	api.collideStatic(w, c)
	# a borda ou um obstáculo empurrou o clone para cima de alguém: tenta o outro lado e depois as costas
	if _ocupado(w, c):
		var x0: float = c.x
		var z0: float = c.z
		var d: float = N.clone.side
		var opcoes := [[-cos(toP) * s, sin(toP) * s, -side], [-sin(toP) * d, -cos(toP) * d, side]]
		var achou := false
		for op in opcoes:
			c.x = e.x + op[0]
			c.z = e.z + op[1]
			api.collideStatic(w, c)
			if not _ocupado(w, c):
				c.circleDir = op[2]
				achou = true
				break
		if not achou:
			c.x = x0
			c.z = z0
	w.events.append({"type": "nvClone", "who": c.id, "owner": e.id, "x": c.x, "z": c.z})
	return c


## Estoura um clone em água (atingido, fim da vida, ou o chefe caiu).
static func burstClone(w, c, dirYaw: float = 0.0) -> void:
	c.alive = false
	c.hp = 0.0
	c.state = "dead"
	c.st = 0.0
	c.gone = true
	c.move = null
	c.red = false
	c.glint = false
	c.vx = 0.0; c.vz = 0.0; c.kx = 0.0; c.kz = 0.0
	if w.lock == c.id:
		w.lock = null
	w.events.append({"type": "cloneBurst", "who": c.id, "x": c.x, "z": c.z, "dir": dirYaw, "kind": c.F.get("cloneKind", "water")})


static func startMist(w) -> void:
	var N: Dictionary = ND.NEVOA
	var M = w.mist
	if M.dur > 0.0 and M.t < M.dur - N.mist.fadeOut:
		M.t = minf(M.t, N.mist.fadeIn)
	else:
		M.t = 0.0
	M.dur = N.mist.dur
	w.events.append({"type": "nvMist", "dur": M.dur})


static func _ready(cd, k: String) -> bool:
	return cd[k] <= 0.0 and cd.any <= 0.0


static func think(w, e, d: float, api) -> void:
	var N: Dictionary = ND.NEVOA
	var p = w.player
	var T = N.think
	var cd = e.nv.cd
	var archer: bool = p.weapon == "bow"
	var mistOn: bool = w.mist.dur > 0.0
	var p2: bool = e.nv.phase == 2
	var opts := []
	if d <= T.near + p.radius + e.radius:
		opts.append(["combo", 5.0])
		opts.append(["backstep", 1.3])
	else:
		opts.append(["approach", 1.5 if d > T.far else 3.0])
	if _ready(cd, "dash") and d >= N.dash.minDist:
		opts.append(["dash", (4.5 if archer else 2.0) + (3.0 if d > T.far else 0.0)])
	if _ready(cd, "water") and d >= N.water.minDist:
		opts.append(["water", 2.6 if archer else 1.6])
	if _ready(cd, "mist") and not mistOn:
		opts.append(["mist", 2.6 if p2 else 1.2])
	if _ready(cd, "clone") and clonesOf(w, e).size() < (N.clone.maxP2 if p2 else N.clone.max):
		opts.append(["clone", 2.2 if p2 else 1.0])
	var pick = U.sortear(opts, w.rand.r())
	match pick:
		"combo":
			startCombo(w, e, api)
		"approach":
			api.setState(e, "approach")
		"backstep":
			api.setState(e, "evade")
			e.evadeYaw = api.yawTo(p, e) + (w.rand.r() - 0.5) * 0.6
			e.vx = 0.0
			e.vz = 0.0
			w.events.append({"type": "foeEvade", "who": e.id, "x": e.x, "z": e.z})
		"dash":
			useCd(e, "dash")
			startDash(w, e, api)
		"water":
			useCd(e, "water")
			startSeal(w, e, "water", api)
		"mist":
			useCd(e, "mist")
			if p2 and cd.clone <= 1.5 and clonesOf(w, e).size() < N.clone.maxP2:
				e.nv.queue = "clone"
			startSeal(w, e, "mist", api)
		"clone":
			useCd(e, "clone")
			startSeal(w, e, "clone", api)


static func startLurk(w, e, api) -> void:
	api.setState(e, "lurk")
	e.nv.flank = -1.0 if w.rand.r() < 0.5 else 1.0
	e.nv.stepT = 0.0
	e.move = null
	e.red = false
	e.glint = false


static func afterAction(w, e, api, recoverT: float) -> void:
	api.setState(e, "recover")
	e.recoverT = recoverT
	e.move = null
	e.red = false
	e.glint = false
	e.nv.thinkT = pickRange(w, ND.NEVOA.think.every) * 0.6


## Cérebro do chefe. Devolve false para deixar a simulação comum tratar o estado.
static func nevoaBrain(w, e, dt: float, api, d: float, toP: float) -> bool:
	var N: Dictionary = ND.NEVOA
	if e.get("nv") == null:
		nvInit(w, e)
	var p = w.player
	var nv = e.nv
	for k in nv.cd:
		if nv.cd[k] > 0.0:
			nv.cd[k] -= dt
	if nv.thinkT > 0.0:
		nv.thinkT -= dt
	e.hidden = w.mist.k > 0.55 and d > N.mist.hideDist
	if e.hidden and w.lock == e.id:
		w.lock = null

	# fase 2: abaixo de 50%, assim que estiver livre: rugido → névoa (+ clone)
	if nv.phase == 1 and e.hp <= e.maxHp * N.phase2.at and (e.state == "circle" or e.state == "recover" or e.state == "approach"):
		nv.phase = 2
		nv.cd.mist = 0.0
		nv.cd.clone = 0.0
		nv.queue = "mist"
		w.events.append({"type": "nvPhase2", "who": e.id, "x": e.x, "z": e.z})
		startSeal(w, e, "roar", api)
		return true
	# contra-golpe a quem fica martelando
	if e.hp < nv.get("lastHp", e.hp):
		if nv.get("hits") == null:
			nv.hits = []
		nv.hits.append(w.t)
	nv.lastHp = e.hp
	if nv.get("hits") != null and not nv.hits.is_empty():
		var keep := []
		for t in nv.hits:
			if w.t - t < N.punish.window:
				keep.append(t)
		nv.hits = keep
	var nh: int = nv.hits.size() if nv.get("hits") != null else 0
	if nh >= N.punish.hits and not nv.cd.has("punish"):
		nv.cd.punish = 0.0
	if nh >= N.punish.hits and nv.cd.punish <= 0.0 and d < N.punish.strike.range + 1.2 and e.state in ["circle", "recover", "hit", "approach", "seal"]:
		nv.hits.clear()
		nv.cd.punish = N.punish.cd
		e.combo = null
		startStrike(w, e, N.punish.strike, api)
		return true
	if not MY_STATES.has(e.state):
		return false

	match e.state:
		"enter":
			e.yaw = api.turnTo(e.yaw, toP, 4.0 * dt)
			var s: float = N.walk * 1.1
			api.accelerate(e, sin(toP) * s, cos(toP) * s, 14.0, dt)
			if e.st > e.enterT or d < N.think.ring + 4.0:
				api.setState(e, "intro")
				w.events.append({"type": "nvIntro", "who": e.id, "x": e.x, "z": e.z})
		"intro":
			api.damp(e, dt, 10.0)
			e.yaw = api.turnTo(e.yaw, toP, 3.0 * dt)
			if e.st >= N.intro:
				api.setState(e, "circle")
		"idle", "circle":
			e.yaw = api.turnTo(e.yaw, toP, 6.0 * dt)
			e.circleT -= dt
			if e.circleT <= 0.0:
				e.circleT = 1.4 + w.rand.r() * 1.6
				e.circleDir = -1.0 if w.rand.r() < 0.5 else 1.0
			var ring: float = N.think.ring
			var radial: float = api.clamp((d - ring) * 1.1, -1.0, 1.0)
			var tx: float = sin(toP) * radial + cos(toP) * e.circleDir * 0.55
			var tz: float = cos(toP) * radial - sin(toP) * e.circleDir * 0.55
			var l := U.hypot(tx, tz)
			if l == 0.0:
				l = 1.0
			var s: float = N.walk * minf(1.0, l) * 0.8
			api.accelerate(e, (tx / l) * s, (tz / l) * s, 9.0, dt)
			if not p.alive:
				api.damp(e, dt, 10.0)
			elif nv.queue != null:
				var q = nv.queue
				nv.queue = null
				if q == "mist":
					useCd(e, "mist")
					nv.queue = "clone"
					startSeal(w, e, "mist", api)
				elif q == "clone":
					useCd(e, "clone")
					startSeal(w, e, "clone", api)
			elif nv.thinkT <= 0.0:
				nv.thinkT = pickRange(w, N.think.every)
				think(w, e, d, api)
		"approach":
			e.yaw = api.turnTo(e.yaw, toP, 9.0 * dt)
			var reach: float = N.think.near + p.radius + e.radius
			if d <= reach:
				startCombo(w, e, api)
			else:
				var s: float = N.run if d > 6.0 else N.run * 0.8
				api.accelerate(e, sin(toP) * s, cos(toP) * s, 22.0, dt)
				if e.st > 3.2:
					if nv.cd.dash <= 0.0:
						useCd(e, "dash")
						startDash(w, e, api)
					else:
						api.setState(e, "circle")
						nv.thinkT = 0.3
		"attack":
			var done := runStrike(w, e, dt, api)
			if e.state == "attack" and done:
				var c = e.get("combo")
				var m = e.move
				if m.get("ambush"):
					if nv.ambushLeft > 0 and w.mist.dur - w.mist.t > 2.5:
						nv.ambushLeft -= 1
						startLurk(w, e, api)
					else:
						afterAction(w, e, api, N.recover.end)
				elif c != null and m.get("key") == "nv" and e.comboIdx < c.size() - 1 and p.alive and d < m.range + N.comboBreak + p.radius:
					e.comboIdx += 1
					startStrike(w, e, c[e.comboIdx], api, {"speed": speedK(e), "combo": true})
				else:
					e.combo = null
					afterAction(w, e, api, N.recover.end if c != null and m.get("key") == "nv" and e.comboIdx == c.size() - 1 else N.recover.combo)
		"recover":
			api.damp(e, dt, 12.0)
			e.yaw = api.turnTo(e.yaw, toP, 3.0 * dt)
			if e.st > e.get("recoverT", 0.35):
				api.setState(e, "circle")
		"seal":
			var S = e.seal
			api.damp(e, dt, 14.0)
			if S.kind == "water":
				if e.st < N.water.aimLock:
					e.yaw = api.turnTo(e.yaw, toP, 4.0 * dt)
				elif not S.get("aimed"):
					S.aimed = true
					S.yaw = e.yaw
					S.kind2 = "wave" if nv.phase == 2 and w.rand.r() < 0.5 else "dragon"
					var W = N.water[S.kind2]
					w.events.append({"type": "nvWaterAim", "who": e.id, "x": e.x, "z": e.z, "yaw": S.yaw, "len": W.len, "width": W.width, "kind": S.kind2, "t": S.dur - N.water.aimLock})
			else:
				e.yaw = api.turnTo(e.yaw, toP, 2.5 * dt)
			if not S.fired and e.st >= S.dur * (1.0 if S.kind == "water" else 0.65):
				S.fired = true
				if S.kind == "mist":
					startMist(w)
				elif S.kind == "clone":
					var n := mini(2 if nv.phase == 2 else 1, int(N.clone.maxP2 if nv.phase == 2 else N.clone.max) - clonesOf(w, e).size())
					var first := -1.0 if w.rand.r() < 0.5 else 1.0
					var taken := []
					for c in clonesOf(w, e):
						taken.append(c.circleDir)
					var sides := []
					for sd in [first, -first]:
						if not taken.has(sd):
							sides.append(sd)
					sides.append(first)
					sides.append(-first)
					for i in n:
						spawnClone(w, e, api, sides[i])
				elif S.kind == "water":
					fireWater(w, e, S.yaw, S.kind2)
			if e.st >= S.dur:
				if S.kind == "roar":
					api.setState(e, "circle")
					nv.thinkT = 0.0
				elif S.kind == "mist" or (S.kind == "clone" and w.mist.dur > 0.0 and w.mist.t < 2.5):
					if nv.queue == "clone":
						nv.queue = null
						useCd(e, "clone")
						startSeal(w, e, "clone", api)
					else:
						nv.ambushLeft = int(N.mist.ambushP2) - 1 if nv.phase == 2 else 0
						startLurk(w, e, api)
				else:
					afterAction(w, e, api, 0.5 if S.kind == "water" else 0.3)
		"lurk":
			var M = N.mist
			var side: float = nv.flank
			var ang: float = p.yaw + side * (M.flankAngle if nv.ambushLeft > 0 or nv.phase == 1 else 180.0 - 30.0) * D2R
			var r: float = 7.0 if e.st < M.lurkMin * 0.55 else M.flankR
			var tx: float = p.x + sin(ang) * r
			var tz: float = p.z + cos(ang) * r
			var dx: float = tx - e.x
			var dz: float = tz - e.z
			var dl := U.hypot(dx, dz)
			if dl == 0.0:
				dl = 1.0
			var s: float = N.run * 0.9 * minf(1.0, dl / 1.2)
			api.accelerate(e, (dx / dl) * s, (dz / dl) * s, 18.0, dt)
			if e.speed > 0.6:
				e.yaw = api.turnTo(e.yaw, atan2(e.vx, e.vz), 8.0 * dt)
			nv.stepT -= dt
			if nv.stepT <= 0.0 and e.speed > 0.8:
				nv.stepT = M.stepEvery
				w.events.append({"type": "nvStep", "who": e.id, "x": e.x, "z": e.z})
			if (e.st >= M.lurkMin and dl < 0.8) or e.st >= M.lurkMax or w.mist.dur <= 0.0:
				e.vx *= 0.3
				e.vz *= 0.3
				startStrike(w, e, M.strike, api, {"speed": speedK(e), "ambush": true})
		"dash":
			var D = N.dash
			if e.dashPhase == "wind":
				api.damp(e, dt, 16.0)
				e.yaw = api.turnTo(e.yaw, toP, 10.0 * dt)
				if e.st >= D.wind * speedK(e):
					e.dashPhase = "rush"
					e.dashYaw = e.yaw
					e.dashT = 0.0
					e.dashPrev = {"x": e.x, "z": e.z}
					w.events.append({"type": "nvDash", "who": e.id, "x": e.x, "z": e.z, "yaw": e.dashYaw})
			else:
				e.dashT += dt
				var moved := U.hypot(e.x - e.dashPrev.x, e.z - e.dashPrev.z)
				e.dashDist += moved
				var blocked: bool = e.dashT > 0.12 and moved < D.speed * dt * 0.35
				e.dashPrev = {"x": e.x, "z": e.z}
				e.dashYaw = api.turnTo(e.dashYaw, toP, D.steer * dt)
				e.yaw = e.dashYaw
				e.vx = sin(e.dashYaw) * D.speed
				e.vz = cos(e.dashYaw) * D.speed
				if d <= D.stop + p.radius or e.dashDist >= D.maxDist or e.dashT >= D.maxT or blocked:
					e.vx *= 0.15
					e.vz *= 0.15
					startStrike(w, e, D.cut, api, {"speed": 1.0, "keepYaw": true})
	return true


## Cérebro do clone: aproxima, um golpe simples com preparação longa, recua; some com o tempo.
static func cloneBrain(w, e, dt: float, api, d: float, toP: float) -> bool:
	var N: Dictionary = ND.NEVOA
	var p = w.player
	e.lifeT -= dt
	var owner = null
	for a in w.actors:
		if a.id == e.owner:
			owner = a
			break
	e.hidden = w.mist.k > 0.55 and d > N.mist.hideDist
	if e.hidden and w.lock == e.id:
		w.lock = null
	if e.lifeT <= 0.0 or owner == null or not owner.alive:
		burstClone(w, e, toP)
		return true
	var C = N.clone
	match e.state:
		"rise":
			api.damp(e, dt, 10.0)
			e.yaw = api.turnTo(e.yaw, toP, 5.0 * dt)
			if e.st >= 0.5:
				api.setState(e, "circle")
			return true
		"idle", "circle":
			e.yaw = api.turnTo(e.yaw, toP, 6.0 * dt)
			var radial: float = api.clamp((d - 3.4) * 1.2, -1.0, 1.0)
			var tx: float = sin(toP) * radial + cos(toP) * e.circleDir * 0.5
			var tz: float = cos(toP) * radial - sin(toP) * e.circleDir * 0.5
			var l := U.hypot(tx, tz)
			if l == 0.0:
				l = 1.0
			api.accelerate(e, (tx / l) * C.walk, (tz / l) * C.walk, 9.0, dt)
			if e.cooldown <= 0.0 and p.alive:
				api.setState(e, "approach")
			return true
		"approach":
			e.yaw = api.turnTo(e.yaw, toP, 8.0 * dt)
			if d <= C.attack.range + p.radius + e.radius - 0.5:
				startStrike(w, e, C.attack, api)
			else:
				api.accelerate(e, sin(toP) * C.run, cos(toP) * C.run, 20.0, dt)
				if e.st > 4.0:
					api.setState(e, "circle")
			return true
		"attack":
			if runStrike(w, e, dt, api) and e.state == "attack":
				api.setState(e, "recover")
				e.recoverT = 0.5
				e.move = null
				e.red = false
				e.glint = false
				e.cooldown = pickRange(w, C.every)
			return true
		"recover":
			api.damp(e, dt, 12.0)
			if e.st > e.get("recoverT", 0.4):
				api.setState(e, "circle")
			return true
	return false


# ------------------------------------------------------------------------- mundo: névoa e água
static func fireWater(w, e, yaw: float, kind: String) -> void:
	var W = ND.NEVOA.water[kind]
	var s := {"id": w.nextArrow, "owner": e.id, "kind": kind, "x": e.x + sin(yaw) * 0.9, "z": e.z + cos(yaw) * 0.9, "yaw": yaw, "speed": W.speed, "width": W.width, "len": W.len, "dmg": W.dmg, "height": W.height, "low": U.truthy(W.get("low")), "travel": 0.0, "hit": false, "t": 0.0}
	w.nextArrow += 1
	w.waters.append(s)
	w.events.append({"type": "nvWater", "who": e.id, "id": s.id, "kind": kind, "x": s.x, "z": s.z, "yaw": yaw})


## Atualiza a névoa (entra, fica, sai) e os ataques de água. Chamado uma vez por passo.
static func nevoaWorld(w, dt: float, api) -> void:
	var M = w.mist
	if M.dur > 0.0:
		var F = ND.NEVOA.mist
		M.t += dt
		if M.t < F.fadeIn:
			M.k = M.t / F.fadeIn
		elif M.t > M.dur - F.fadeOut:
			M.k = maxf(0.0, (M.dur - M.t) / F.fadeOut)
		else:
			M.k = 1.0
		if M.t >= M.dur:
			M.dur = 0.0
			M.t = 0.0
			M.k = 0.0
			w.events.append({"type": "nvMistEnd"})
	if w.waters.is_empty():
		return
	var p = w.player
	var i: int = w.waters.size() - 1
	while i >= 0:
		var s = w.waters[i]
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
			if s.kind == "wave" and o.get("h") != null and o.h <= s.height + 0.6:
				continue
			if U.hypot(s.x - o.x, s.z - o.z) < o.r + (0.2 if s.kind == "wave" else 0.35):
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
					owner = {"id": s.owner, "F": {}}
				var over: bool = p.y > s.height - 0.1 if s.low else p.y > s.height
				if not over:
					var src := {"id": owner.id, "F": owner.F, "x": p.x - dx, "z": p.z - dz}
					api.enemyHitsPlayer(w, src, {"dmg": s.dmg, "red": true, "knock": true, "low": s.low})
					w.events.append({"type": "nvWaterHit", "who": p.id, "x": p.x, "z": p.z, "kind": s.kind, "dir": s.yaw})
					if s.kind == "dragon":
						end = true
				else:
					w.events.append({"type": "enemyWhiff", "who": owner.id, "jumped": true})
		if end:
			w.waters.remove_at(i)
			w.events.append({"type": "nvWaterEnd", "id": s.id, "kind": s.kind, "x": s.x, "z": s.z, "yaw": s.yaw})
		i -= 1


## O chefe caiu: clones estouram, a névoa se desfaz, água some.
static func nevoaDeath(w, e) -> void:
	for c in w.actors:
		if c.alive and c.get("F") != null and c.F.get("clone") and c.get("owner") == e.id:
			burstClone(w, c)
	if w.mist.dur > 0.0:
		w.mist.t = maxf(w.mist.t, w.mist.dur - ND.NEVOA.mist.fadeOut)
	var keep := []
	for s in w.waters:
		if s.owner != e.id:
			keep.append(s)
	w.waters = keep


## Força uma ação (testes e depuração): combo, dash, mist, clone, water.
static func nevoaAction(w, e, kind: String, api) -> void:
	if e.get("nv") == null:
		nvInit(w, e)
	e.nv.thinkT = 99.0
	if kind == "combo":
		startCombo(w, e, api)
		return
	useCd(e, kind)
	if kind == "dash":
		startDash(w, e, api)
		return
	startSeal(w, e, kind, api)
