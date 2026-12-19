# Guardião das Dunas — lógica (IA) do chefe e do clone de areia (porte de coroas/src/lamina/dunas/brain.js).
# Estados: enter → intro → circle · glide · shield · blast · coffin · tsunami · conjure · surge · recover.
# Defesa automática (autoGuard): a areia intercepta golpes e flechas enquanto houver areia no medidor.
extends RefCounted

const U = preload("res://sim/util.gd")
const DD = preload("res://sim/dunas_dados.gd")
const NB = preload("res://sim/nevoa_brain.gd")

const D2R := PI / 180.0
const ABILITY_STATES := {"shield": true, "blast": true, "coffin": true, "tsunami": true, "conjure": true, "surge": true}
const OPEN_STATES := {"recover": true, "stagger": true, "hit": true, "broken": true, "executed": true, "issenHeld": true, "frozen": true, "shocked": true, "parried": true, "dead": true}
const MY_STATES := {"enter": true, "intro": true, "circle": true, "idle": true, "approach": true, "glide": true, "recover": true, "shield": true, "blast": true, "coffin": true, "tsunami": true, "conjure": true, "surge": true}


static func _N() -> Dictionary:
	return DD.DUNAS


static func pickRange(w, ab: Array) -> float:
	return ab[0] + w.rand.r() * (ab[1] - ab[0])


static func _find(w, id):
	for a in w.actors:
		if a.id == id:
			return a
	return null


static func init(w, e) -> void:
	var N := _N()
	e.du = {
		"cd": {"shield": 1.0, "blast": 2.5, "coffin": 6.0, "tsunami": 9.0, "clone": 7.0, "surge": 0.5, "any": N.think.firstDelay},
		"thinkT": N.think.firstDelay, "seenArrows": {},
		"guard": {"v": N.guard.max, "t": 0.0, "broken": 0.0},
	}


static func cdK(e) -> float:
	var N := _N()
	return N.lowHp.cdK if e.hp < e.maxHp * N.lowHp.at else 1.0


static func useCd(e, k: String) -> void:
	var N := _N()
	e.du.cd[k] = N[k].cd * cdK(e)
	e.du.cd.any = N[k].get("any", N.globalCd)


# ------------------------------------------------------------------------------- defesa automática
## A areia está de prontidão (pode interceptar agora)?
static func guardReady(e) -> bool:
	var du = e.get("du")
	if du == null:
		return false
	var g = du.guard
	return e.alive and g.broken <= 0.0 and g.v > 0.0 and not OPEN_STATES.has(e.state)


## Golpe ou flecha chegando no chefe: a areia intercepta? true = bloqueou (sem dano).
static func autoGuard(w, e, kind: String, dirYaw: float, y: float, api) -> bool:
	if e.get("du") == null:
		init(w, e)
	if not guardReady(e):
		return false
	var G = _N().guard
	var g = e.du.guard
	g.v -= G.cost.get(kind, G.cost.light)
	g.t = G.delay
	var ang := dirYaw + PI
	var x: float = e.x + sin(ang) * 0.85
	var z: float = e.z + cos(ang) * 0.85
	w.events.append({"type": "duAutoGuard", "who": e.id, "x": x, "y": y, "z": z, "dir": dirYaw, "ang": ang, "kind": kind, "k": maxf(0.0, g.v) / G.max})
	if g.v <= 0.0:
		g.v = 0.0
		g.broken = G.breakT
		cancelAbility(w, e, api)
		api.setState(e, "stagger")
		e.hitHeavy = true
		api.knock(e, dirYaw, 0.8)
		w.events.append({"type": "duGuardBreak", "who": e.id, "x": e.x, "z": e.z, "t": G.breakT})
	return true


static func guardTick(w, e, dt: float) -> void:
	var G = _N().guard
	var g = e.du.guard
	if g.broken > 0.0:
		g.broken -= dt
		if g.broken <= 0.0:
			g.v = G.max * G.refill
			w.events.append({"type": "duGuardReform", "who": e.id, "x": e.x, "z": e.z})
		return
	if g.t > 0.0:
		g.t -= dt
	else:
		g.v = minf(G.max, g.v + G.regen * dt)


# ------------------------------------------------------------------------------- ataque normal
static func startSurge(w, e, api) -> void:
	useCd(e, "surge")
	api.setState(e, "surge")
	e.vx = 0.0
	e.vz = 0.0
	e.surge = {"launched": false}
	w.events.append({"type": "duSurgeWind", "who": e.id, "x": e.x, "z": e.z, "t": _N().surge.wind})


static func launchSurge(w, e) -> void:
	var S = _N().surge
	var p = w.player
	var d := U.hypot(p.x - e.x, p.z - e.z)
	var s := {
		"id": w.nextArrow, "owner": e.id, "kind": "surge", "x": e.x + sin(e.yaw) * 0.7, "z": e.z + cos(e.yaw) * 0.7, "yaw": e.yaw,
		"width": S.width, "speed": S.speed, "len": minf(S.len, d + 4.0), "height": S.height, "travel": 0.0, "t": 0.0, "hit": false, "dmg": S.dmg,
		"turn": S.turn * D2R, "trackUntil": S.trackUntil, "depth": 0.9,
	}
	w.nextArrow += 1
	w.sand.waves.append(s)
	e.surge.launched = true
	w.events.append({"type": "duSurge", "who": e.id, "id": s.id, "x": s.x, "z": s.z, "yaw": s.yaw, "width": s.width})


static func recover(w, e, api, t: float) -> void:
	api.setState(e, "recover")
	e.recoverT = t
	e.du.thinkT = pickRange(w, _N().think.every) * 0.5


# ------------------------------------------------------------------------------- escudo
static func startShield(w, e, api) -> void:
	useCd(e, "shield")
	api.setState(e, "shield")
	e.vx = 0.0
	e.vz = 0.0
	e.yaw = api.yawTo(e, w.player)
	e.shield = {"yaw": e.yaw, "phase": "form", "t": 0.0, "k": 0.0, "hits": 0, "obs": []}
	w.events.append({"type": "duShieldForm", "who": e.id, "x": e.x, "z": e.z, "yaw": e.yaw})


## Ângulo (a partir do chefe) dentro do setor da parede erguida?
static func shieldCovers(e, ang: float) -> bool:
	var s = e.get("shield")
	if s == null or not e.get("shieldUp"):
		return false
	var d: float = ang - s.yaw
	while d > PI:
		d -= PI * 2.0
	while d < -PI:
		d += PI * 2.0
	return absf(d) <= (_N().shield.arc / 2.0) * D2R


## Ponto da parede no ângulo dado.
static func shieldPoint(e, ang: float) -> Dictionary:
	var dist: float = _N().shield.dist
	return {"x": e.x + sin(ang) * dist, "z": e.z + cos(ang) * dist}


static func shieldObstacles(w, e, on: bool) -> void:
	var s = e.get("shield")
	if s == null:
		return
	var SH = _N().shield
	if on and s.obs.is_empty():
		for k in [-0.36, 0.0, 0.36]:
			var a: float = s.yaw + k * (SH.arc * D2R)
			var o := {"x": e.x + sin(a) * SH.dist, "z": e.z + cos(a) * SH.dist, "r": 0.5, "kind": "sandWall", "temp": e.id}
			w.map.obstacles.append(o)
			s.obs.append(o)
	elif not on and not s.obs.is_empty():
		var keep := []
		for o in w.map.obstacles:
			if not U.includes(s.obs, o):
				keep.append(o)
		w.map.obstacles = keep
		s.obs.clear()


static func endShield(w, e) -> void:
	if e.get("shield") == null:
		return
	shieldObstacles(w, e, false)
	e.shieldUp = false
	e.shield = null
	w.events.append({"type": "duShieldEnd", "who": e.id})


# ------------------------------------------------------------------------------- rajada
static func startBlast(w, e, api) -> void:
	useCd(e, "blast")
	api.setState(e, "blast")
	e.vx = 0.0
	e.vz = 0.0
	e.blast = {"fired": 0}
	w.events.append({"type": "duBlastWind", "who": e.id, "x": e.x, "z": e.z, "t": _N().blast.wind})


## Onde cada um dos 6 projéteis espera, em arco atrás dos ombros (espaço do chefe).
static func blastSlot(i: int) -> Dictionary:
	var a := (-70.0 + (i * 140.0) / 5.0) * D2R
	return {"lx": sin(a) * 1.05, "ly": 1.75 + cos(a) * 0.55, "lz": -0.45}


static func slotWorld(e, i: int) -> Dictionary:
	var s := blastSlot(i)
	var c := cos(e.yaw)
	var sn := sin(e.yaw)
	return {"x": e.x + s.lx * c + s.lz * sn, "y": e.get("y", 0.0) + s.ly * e.F.get("scale", 1.0), "z": e.z - s.lx * sn + s.lz * c}


static func firePair(w, e, k: int, api) -> void:
	var B = _N().blast
	var p = w.player
	for i in [k, 5 - k]:
		var o := slotWorld(e, i)
		var side := 1.0 if i < 3 else -1.0
		var ya: float = api.yawTo(e, p)
		var tx: float = p.x + cos(ya) * side * B.spread * 0.5
		var tz: float = p.z - sin(ya) * side * B.spread * 0.5
		var ty: float = p.get("y", 0.0) + 1.0
		var dx: float = tx - o.x
		var dy: float = ty - o.y
		var dz: float = tz - o.z
		var l := U.hypot3(dx, dy, dz)
		if l == 0.0:
			l = 1.0
		var s := {"id": w.nextArrow, "owner": e.id, "x": o.x, "y": o.y, "z": o.z, "vx": (dx / l) * B.speed, "vy": (dy / l) * B.speed, "vz": (dz / l) * B.speed, "r": B.radius, "dmg": B.dmg, "travel": 0.0, "slot": i}
		w.nextArrow += 1
		w.sand.shots.append(s)
		w.events.append({"type": "duBlastFire", "who": e.id, "id": s.id, "slot": i, "x": o.x, "y": o.y, "z": o.z})


# ------------------------------------------------------------------------------- caixão
static func startCoffin(w, e, api) -> void:
	useCd(e, "coffin")
	api.setState(e, "coffin")
	e.vx = 0.0
	e.vz = 0.0
	e.coffin = {"phase": "wind"}
	w.events.append({"type": "duCoffinWind", "who": e.id, "x": e.x, "z": e.z, "t": _N().coffin.wind})


static func launchHands(w, e) -> void:
	var p = w.player
	var C = _N().coffin
	var fx := sin(e.yaw)
	var fz := cos(e.yaw)
	var sx := cos(e.yaw)
	var sz := -sin(e.yaw)
	var from := []
	for sd in [-1.0, 1.0]:
		from.append({"x": e.x + fx * 0.8 + sx * sd * 0.7, "z": e.z + fz * 0.8 + sz * sd * 0.7})
	e.coffin = {
		"phase": "travel", "t": 0.0, "tx": p.x, "tz": p.z, "from": from,
		"dur": maxf(0.5, U.hypot(p.x - e.x, p.z - e.z) / C.speed),
	}
	var h := handsPose(e)
	h.owner = e.id
	h.closed = 0.0
	h.k = 0.0
	w.sand.hands = h
	w.events.append({"type": "duHands", "who": e.id, "x": p.x, "z": p.z})


## Posição das duas mãos (e o ponto alvo) conforme a fase do caixão.
static func handsPose(e) -> Dictionary:
	var c = e.coffin
	var C = _N().coffin
	var dx: float = c.tx - e.x
	var dz: float = c.tz - e.z
	var l := U.hypot(dx, dz)
	if l == 0.0:
		l = 1.0
	var sx := dz / l
	var sz := -dx / l
	var u: float = minf(1.0, c.t / c.dur) if c.phase == "travel" else 1.0
	var close: float = minf(1.0, c.t / C.close) if c.phase == "close" else (0.0 if c.phase == "travel" else 1.0)
	var out := []
	var sides := [-1.0, 1.0]
	for i in 2:
		var sd: float = sides[i]
		var S = c.from[i]
		var off := 1.0 - 0.75 * close
		var Ex: float = c.tx + sx * sd * off
		var Ez: float = c.tz + sz * sd * off
		var Mx: float = (S.x + Ex) / 2.0 + sx * sd * 2.4
		var Mz: float = (S.z + Ez) / 2.0 + sz * sd * 2.4
		var q := 1.0 - u
		out.append({"x": q * q * S.x + 2.0 * q * u * Mx + u * u * Ex, "z": q * q * S.z + 2.0 * q * u * Mz + u * u * Ez, "sx": S.x, "sz": S.z, "mx": Mx, "mz": Mz, "u": u})
	return {"hands": out, "tx": c.tx, "tz": c.tz, "closed": close}


static func capture(w, e, api) -> void:
	var p = w.player
	api.setState(p, "captured")
	p.vx = 0.0; p.vz = 0.0; p.kx = 0.0; p.kz = 0.0
	p.move = null
	p.buffer = null
	w.capture = {"owner": e.id, "x": p.x, "z": p.z, "t": 0.0, "phase": "wrap", "k": 0.0, "crushed": false}
	e.coffin.phase = "hold"
	e.coffin.t = 0.0
	w.events.append({"type": "duCapture", "who": e.id, "x": p.x, "z": p.z})


## Solta o jogador do casulo (fim normal, chefe interrompido, morte ou reinício).
static func releaseCapture(w, api, crushed) -> void:
	var c = w.capture
	if c == null:
		return
	var p = w.player
	w.capture = null
	if p.state == "captured":
		if p.alive:
			api.setState(p, "down" if crushed else "idle")
			p.iframes = 1.2 if crushed else 0.4
	w.events.append({"type": "duRelease", "x": c.x, "z": c.z, "crushed": U.truthy(crushed)})


static func endHands(w, e, miss: bool) -> void:
	var h = w.sand.hands
	if h != null and h.owner == e.id:
		w.sand.hands = null
		w.events.append({"type": "duHandsMiss" if miss else "duHandsEnd", "who": e.id, "x": h.tx, "z": h.tz})


# ------------------------------------------------------------------------------- tsunami
static func startTsunami(w, e, api) -> void:
	var T = _N().tsunami
	useCd(e, "tsunami")
	api.setState(e, "tsunami")
	e.vx = 0.0
	e.vz = 0.0
	e.tsunami = {"launched": false}
	w.events.append({"type": "duTsunamiWind", "who": e.id, "x": e.x, "z": e.z, "yaw": e.yaw, "t": T.wind, "width": T.width})


static func launchTsunami(w, e) -> void:
	var T = _N().tsunami
	var s := {"id": w.nextArrow, "owner": e.id, "x": e.x + sin(e.yaw) * 1.4, "z": e.z + cos(e.yaw) * 1.4, "yaw": e.yaw, "width": T.width, "speed": T.speed, "len": T.len, "height": T.height, "travel": 0.0, "t": 0.0, "hit": false, "dmg": T.dmg}
	w.nextArrow += 1
	w.sand.waves.append(s)
	e.tsunami.launched = true
	w.events.append({"type": "duTsunami", "who": e.id, "id": s.id, "x": s.x, "z": s.z, "yaw": s.yaw, "width": s.width})


# ------------------------------------------------------------------------------- clone
static func clonesOf(w, e) -> Array:
	var out := []
	for a in w.actors:
		if a.alive and a.get("F") != null and a.F.get("clone") and a.get("owner") == e.id:
			out.append(a)
	return out


static func startConjure(w, e, api) -> void:
	var N := _N()
	useCd(e, "clone")
	api.setState(e, "conjure")
	e.vx = 0.0
	e.vz = 0.0
	var F = api.FOES.dunasClone
	var p = w.player
	var toP: float = api.yawTo(e, p)
	var side := -1.0 if w.rand.r() < 0.5 else 1.0
	var x: float = e.x + sin(toP) * 1.6 + cos(toP) * side * N.clone.side
	var z: float = e.z + cos(toP) * 1.6 - sin(toP) * side * N.clone.side
	var c = api.addActor(w, {
		"team": "enemy", "type": "dunasClone", "x": x, "z": z, "yaw": toP, "hp": F.hp, "maxHp": F.hp, "maxPosture": F.posture, "radius": F.radius * F.scale, "F": F,
		"state": "form", "cooldown": 0.4, "circleDir": side, "owner": e.id, "lifeT": N.clone.life,
	})
	api.collideStatic(w, c)
	e.glideTo = {"x": e.x - cos(toP) * side * N.clone.slide, "z": e.z + sin(toP) * side * N.clone.slide}
	w.events.append({"type": "duCloneForm", "who": c.id, "owner": e.id, "x": c.x, "z": c.z, "t": N.clone.form})


# ------------------------------------------------------------------------------- deslizar
static func startGlide(w, e, api, away: bool = true) -> void:
	var p = w.player
	var from: float = api.yawTo(p, e) + (w.rand.r() - 0.5) * 1.4 * (1.0 if away else 2.0)
	var r: float = _N().think.ring
	var x: float = p.x + sin(from) * r
	var z: float = p.z + cos(from) * r
	var R: float = w.map.radius - 2.0
	var l := U.hypot(x, z)
	if l > R:
		x *= R / l
		z *= R / l
	e.glideTo = {"x": x, "z": z}
	api.setState(e, "glide")
	w.events.append({"type": "duGlide", "who": e.id, "x": e.x, "z": e.z})


static func runGlide(w, e, dt: float, api, speed: float) -> bool:
	var g = e.get("glideTo")
	if g == null:
		return true
	var dx: float = g.x - e.x
	var dz: float = g.z - e.z
	var l := U.hypot(dx, dz)
	if l < 0.4:
		api.damp(e, dt, 20.0)
		return true
	var s := minf(speed, l * 4.0)
	api.accelerate(e, (dx / l) * s, (dz / l) * s, 30.0, dt)
	return false


# ------------------------------------------------------------------------------- decisão
static func _ready(cd, k: String) -> bool:
	return cd[k] <= 0.0 and cd.any <= 0.0


static func think(w, e, d: float, api) -> void:
	var N := _N()
	var p = w.player
	var cd = e.du.cd
	var opts := []
	var far: bool = d >= N.think.far
	if d < N.think.near:
		opts.append(["glide", 0.8])
	else:
		opts.append(["wait", 0.8 if far else 0.2])
	if _ready(cd, "surge"):
		opts.append(["surge", 1.4 if far else 6.0])
	if _ready(cd, "blast") and d >= N.blast.minDist:
		opts.append(["blast", 3.2 if p.weapon == "bow" else 2.6])
	if _ready(cd, "coffin") and d >= N.coffin.minDist and d <= N.coffin.maxDist:
		opts.append(["coffin", 2.6])
	if _ready(cd, "tsunami") and d >= N.tsunami.minDist:
		opts.append(["tsunami", 1.5])
	if _ready(cd, "clone") and clonesOf(w, e).is_empty():
		opts.append(["clone", 1.5 if far else 0.25])
	if d > 14.0:
		opts.append(["approach", 2.0])
	var pick = U.sortear(opts, w.rand.r())
	match pick:
		"glide": startGlide(w, e, api)
		"surge": startSurge(w, e, api)
		"blast": startBlast(w, e, api)
		"coffin": startCoffin(w, e, api)
		"tsunami": startTsunami(w, e, api)
		"clone": startConjure(w, e, api)
		"approach": api.setState(e, "approach")


## Escudo por reação: o jogador chegando perto (ou atacando), ou uma flecha vindo.
static func wantsShield(w, e, d: float) -> bool:
	var N := _N()
	if e.du.cd.shield > 0.0:
		return false
	var p = w.player
	if d < N.shield.trigger and (p.state == "attack" or p.state == "charge" or p.speed > 3.0 or p.state == "dodge"):
		return true
	for a in w.arrows:
		if e.du.seenArrows.has(a.id):
			continue
		var dx: float = e.x - a.x
		var dz: float = e.z - a.z
		var l := U.hypot(dx, dz)
		if l > 9.0 or l < 2.0:
			continue
		var v := U.hypot(a.vx, a.vz)
		if v == 0.0:
			v = 1.0
		if (dx * a.vx + dz * a.vz) / (l * v) < 0.9:
			continue
		e.du.seenArrows[a.id] = true
		if w.rand.r() < N.shield.arrowChance:
			return true
	return false


## Cancela o que estava no meio quando uma reação comum interrompe.
static func cancelAbility(w, e, api) -> void:
	if e.get("shield") != null:
		endShield(w, e)
	if e.get("blast") != null:
		e.blast = null
		w.events.append({"type": "duBlastCancel", "who": e.id})
	if e.get("coffin") != null:
		e.coffin = null
		endHands(w, e, true)
		if w.capture != null and w.capture.owner == e.id:
			releaseCapture(w, api, false)
	if e.get("tsunami") != null:
		if not e.tsunami.launched:
			w.events.append({"type": "duTsunamiCancel", "who": e.id})
		e.tsunami = null
	e.surge = null


static func dunasBrain(w, e, dt: float, api, d: float, toP: float) -> bool:
	var N := _N()
	if e.get("du") == null:
		init(w, e)
	var du = e.du
	var p = w.player
	for k in du.cd:
		if du.cd[k] > 0.0:
			du.cd[k] -= dt
	guardTick(w, e, dt)
	if du.thinkT > 0.0:
		du.thinkT -= dt
	if not ABILITY_STATES.has(e.state):
		cancelAbility(w, e, api)
	if not MY_STATES.has(e.state):
		return false

	match e.state:
		"enter":
			e.yaw = api.turnTo(e.yaw, toP, 4.0 * dt)
			api.accelerate(e, sin(toP) * N.walk * 1.2, cos(toP) * N.walk * 1.2, 10.0, dt)
			if e.st > e.enterT or d < N.think.ring + 3.0:
				api.setState(e, "intro")
				w.events.append({"type": "duIntro", "who": e.id, "x": e.x, "z": e.z})
		"intro":
			api.damp(e, dt, 8.0)
			e.yaw = api.turnTo(e.yaw, toP, 2.0 * dt)
			if e.st >= N.intro:
				api.setState(e, "circle")
		"idle", "circle":
			e.yaw = api.turnTo(e.yaw, toP, 4.0 * dt)
			e.circleT -= dt
			if e.circleT <= 0.0:
				e.circleT = 2.0 + w.rand.r() * 2.0
				e.circleDir = -1.0 if w.rand.r() < 0.5 else 1.0
			var radial: float = api.clamp((d - N.think.ring) * 0.8, -0.3, 1.0)
			var tx: float = sin(toP) * radial + cos(toP) * e.circleDir * 0.4
			var tz: float = cos(toP) * radial - sin(toP) * e.circleDir * 0.4
			var l := U.hypot(tx, tz)
			if l == 0.0:
				l = 1.0
			api.accelerate(e, (tx / l) * N.walk * minf(1.0, l), (tz / l) * N.walk * minf(1.0, l), 6.0, dt)
			if not p.alive or w.capture != null:
				api.damp(e, dt, 10.0)
			elif wantsShield(w, e, d):
				startShield(w, e, api)
			elif du.thinkT <= 0.0:
				du.thinkT = pickRange(w, N.think.everyNear if d < N.think.far else N.think.every)
				think(w, e, d, api)
		"approach":
			e.yaw = api.turnTo(e.yaw, toP, 4.0 * dt)
			api.accelerate(e, sin(toP) * N.walk * 1.6, cos(toP) * N.walk * 1.6, 8.0, dt)
			if d < N.think.ring + 1.0 or e.st > 4.0:
				api.setState(e, "circle")
		"glide":
			if runGlide(w, e, dt, api, N.glide) or e.st > 1.6:
				e.glideTo = null
				api.setState(e, "circle")
			e.yaw = api.turnTo(e.yaw, toP, 5.0 * dt)
		"recover":
			api.damp(e, dt, 12.0)
			e.yaw = api.turnTo(e.yaw, toP, 2.0 * dt)
			if e.st >= e.get("recoverT", 0.5):
				api.setState(e, "circle")
		"shield":
			var S = N.shield
			var s = e.shield
			api.damp(e, dt, 20.0)
			s.t += dt
			if s.phase == "form":
				s.k = minf(1.0, s.t / S.form)
				if s.t >= S.form * 0.5 and not e.get("shieldUp"):
					e.shieldUp = true
					shieldObstacles(w, e, true)
				if s.t >= S.form:
					s.phase = "hold"
					s.t = 0.0
			elif s.phase == "hold":
				s.k = 1.0
				if s.t >= S.hold:
					s.phase = "fall"
					s.t = 0.0
					w.events.append({"type": "duShieldFall", "who": e.id})
			else:
				s.k = maxf(0.0, 1.0 - s.t / S.fall)
				if s.k < 0.5 and e.get("shieldUp"):
					e.shieldUp = false
					shieldObstacles(w, e, false)
				if s.t >= S.fall:
					endShield(w, e)
					recover(w, e, api, S.recover)
		"blast":
			var B = N.blast
			api.damp(e, dt, 20.0)
			if e.st < B.wind:
				e.yaw = api.turnTo(e.yaw, toP, 3.0 * dt)
			var due: int = 0 if e.st < B.wind else mini(3, 1 + int(floor((e.st - B.wind) / B.gap)))
			while e.blast.fired < due:
				e.yaw = toP
				var k: int = e.blast.fired
				e.blast.fired = k + 1
				firePair(w, e, k, api)
			if e.st >= B.wind + 2.0 * B.gap + 0.2:
				e.blast = null
				recover(w, e, api, B.recover)
		"coffin":
			_coffinState(w, e, dt, api, toP)
		"tsunami":
			var T = N.tsunami
			api.damp(e, dt, 20.0)
			if e.st < T.wind * 0.5:
				e.yaw = api.turnTo(e.yaw, toP, 2.5 * dt)
			if not e.tsunami.launched and e.st >= T.wind:
				launchTsunami(w, e)
				e.tsunami = null
				recover(w, e, api, T.recover)
		"surge":
			var S = N.surge
			api.damp(e, dt, 20.0)
			if e.st < S.wind * 0.8:
				e.yaw = api.turnTo(e.yaw, toP, 5.0 * dt)
			if not e.surge.launched and e.st >= S.wind:
				launchSurge(w, e)
				e.surge = null
				recover(w, e, api, S.recover)
		"conjure":
			runGlide(w, e, dt, api, N.glide * 0.8)
			e.yaw = api.turnTo(e.yaw, toP, 4.0 * dt)
			if e.st >= N.clone.form:
				e.glideTo = null
				recover(w, e, api, 0.3)
	return true


static func _coffinState(w, e, dt: float, api, toP: float) -> void:
	var C = _N().coffin
	var c = e.coffin
	var p = w.player
	api.damp(e, dt, 20.0)
	if c.phase == "wind":
		e.yaw = api.turnTo(e.yaw, toP, 3.0 * dt)
		if e.st >= C.wind:
			launchHands(w, e)
		return
	c.t += dt
	if c.phase == "travel":
		var dx: float = p.x - c.tx
		var dz: float = p.z - c.tz
		var l := U.hypot(dx, dz)
		if l > 1e-3:
			var m := minf(l, C.track * dt)
			c.tx += (dx / l) * m
			c.tz += (dz / l) * m
		if c.t >= c.dur:
			c.phase = "close"
			c.t = 0.0
			w.events.append({"type": "duHandsClose", "who": e.id, "x": c.tx, "z": c.tz})
	elif c.phase == "close":
		if c.t >= C.close:
			var inside: bool = U.hypot(p.x - c.tx, p.z - c.tz) < C.catchR + p.radius * 0.5
			if p.alive and inside and p.y < 0.6 and not (p.iframes > 0.0) and p.state != "captured":
				capture(w, e, api)
				w.sand.hands.closed = 1.0
			else:
				endHands(w, e, true)
				e.coffin = null
				w.events.append({"type": "enemyWhiff", "who": e.id})
				recover(w, e, api, C.missRecover)
	elif c.phase == "hold":
		var cap = w.capture
		if cap == null:
			endHands(w, e, false)
			e.coffin = null
			recover(w, e, api, C.recover)
			return
		cap.t += dt
		if cap.phase == "wrap":
			cap.k = minf(1.0, cap.t / C.wrap)
			if cap.t >= C.wrap:
				cap.phase = "pause"
				cap.t = 0.0
		elif cap.phase == "pause":
			if cap.t >= C.pause:
				cap.phase = "crush"
				cap.t = 0.0
				cap.crushed = true
				var dmg: float = U.jsround(C.dmg * w.diff.dmg)
				var real := minf(dmg, maxf(0.0, p.hp - 1.0))
				p.hp -= real
				w.stats.damageTaken += real
				w.combo.n = 0
				w.events.append({"type": "duFuneral", "who": e.id, "x": cap.x, "z": cap.z, "dmg": real})
				w.events.append({"type": "hurt", "who": p.id, "by": e.id, "dmg": real, "heavy": true, "red": false, "x": p.x, "z": p.z, "dir": e.yaw})
		elif cap.t >= C.crush:
			releaseCapture(w, api, true)
			endHands(w, e, false)
			e.coffin = null
			recover(w, e, api, C.recover)
	if w.sand.hands != null and e.get("coffin") != null and e.coffin.phase != "hold":
		var hp := handsPose(e)
		for k in hp:
			w.sand.hands[k] = hp[k]


## Clone de areia: forma-se, avança, um golpe de braço com preparação visível; some com o tempo.
static func sandCloneBrain(w, e, dt: float, api, d: float, toP: float) -> bool:
	var p = w.player
	var C = _N().clone
	e.lifeT -= dt
	var owner = _find(w, e.owner)
	if e.lifeT <= 0.0 or owner == null or not owner.alive:
		NB.burstClone(w, e, toP)
		return true
	match e.state:
		"form":
			api.damp(e, dt, 10.0)
			e.yaw = api.turnTo(e.yaw, toP, 3.0 * dt)
			if e.st >= C.form:
				api.setState(e, "approach")
			return true
		"idle", "circle":
			e.yaw = api.turnTo(e.yaw, toP, 5.0 * dt)
			api.damp(e, dt, 6.0)
			if e.cooldown <= 0.0 and p.alive and w.capture == null:
				api.setState(e, "approach")
			return true
		"approach":
			e.yaw = api.turnTo(e.yaw, toP, 6.0 * dt)
			if w.capture != null:
				api.setState(e, "circle")
				return true
			if d <= C.attack.range + p.radius + e.radius - 0.5:
				NB.startStrike(w, e, C.attack, api)
			else:
				api.accelerate(e, sin(toP) * C.run, cos(toP) * C.run, 14.0, dt)
				if e.st > 5.0:
					api.setState(e, "circle")
			return true
		"attack":
			if NB.runStrike(w, e, dt, api) and e.state == "attack":
				api.setState(e, "recover")
				e.recoverT = 0.6
				e.move = null
				e.red = false
				e.glint = false
				e.cooldown = pickRange(w, C.every)
			return true
		"recover":
			api.damp(e, dt, 12.0)
			if e.st > e.get("recoverT", 0.5):
				api.setState(e, "circle")
			return true
	return false


# ------------------------------------------------------------------------------- mundo
static func dunasWorld(w, dt: float, api) -> void:
	var p = w.player
	var S = w.sand
	var N := _N()
	var i: int = S.shots.size() - 1
	while i >= 0:
		var s = S.shots[i]
		var px: float = s.x
		var py: float = s.y
		var pz: float = s.z
		s.x += s.vx * dt
		s.y += s.vy * dt
		s.z += s.vz * dt
		s.travel += U.hypot3(s.vx, s.vy, s.vz) * dt
		var end: bool = s.travel > N.blast.range or s.y < 0.05 or U.hypot(s.x, s.z) > w.map.radius
		for o in w.map.obstacles:
			if o.get("temp") == s.owner:
				continue
			if (o.get("h") == null or s.y < o.h) and U.hypot(s.x - o.x, s.z - o.z) < o.r + s.r:
				end = true
		if not end and p.alive and p.state != "captured":
			var vx: float = s.x - px
			var vz: float = s.z - pz
			var l2 := vx * vx + vz * vz
			if l2 == 0.0:
				l2 = 1e-6
			var u := maxf(0.0, minf(1.0, ((p.x - px) * vx + (p.z - pz) * vz) / l2))
			var cx := px + vx * u
			var cz := pz + vz * u
			var cy: float = py + (s.y - py) * u
			if U.hypot(p.x - cx, p.z - cz) < p.radius + s.r and cy > p.y - 0.1 and cy < p.y + 1.9:
				var owner = _find(w, s.owner)
				if owner == null:
					owner = {"id": s.owner, "F": {}}
				api.enemyHitsPlayer(w, {"id": owner.id, "F": owner.F, "x": p.x - s.vx * 0.05, "z": p.z - s.vz * 0.05}, {"dmg": s.dmg})
				end = true
		if end:
			S.shots.remove_at(i)
			w.events.append({"type": "duShotEnd", "id": s.id, "x": s.x, "y": maxf(0.1, s.y), "z": s.z})
		i -= 1
	i = S.waves.size() - 1
	while i >= 0:
		var s = S.waves[i]
		s.t += dt
		if s.get("turn", 0.0) != 0.0 and p.alive:
			var rx: float = p.x - s.x
			var rz: float = p.z - s.z
			if U.hypot(rx, rz) > s.trackUntil:
				var da: float = atan2(rx, rz) - s.yaw
				da = atan2(sin(da), cos(da))
				s.yaw += maxf(-s.turn * dt, minf(s.turn * dt, da))
			else:
				s.turn = 0.0
		var dx := sin(s.yaw)
		var dz := cos(s.yaw)
		var px: float = s.x
		var pz: float = s.z
		var step: float = s.speed * dt
		s.x += dx * step
		s.z += dz * step
		s.travel += step
		if not s.hit and p.alive and p.state != "captured":
			var rx: float = p.x - px
			var rz: float = p.z - pz
			var along := rx * dx + rz * dz
			var lat := absf(rx * dz - rz * dx)
			if along >= -0.6 and along <= step + 0.6 and lat <= s.width / 2.0 + p.radius:
				s.hit = true
				if p.y < s.height:
					var owner = _find(w, s.owner)
					if owner == null:
						owner = {"id": s.owner, "F": {}}
					api.enemyHitsPlayer(w, {"id": owner.id, "F": owner.F, "x": p.x - dx, "z": p.z - dz}, {"dmg": s.dmg, "red": true, "knock": s.get("kind") != "surge"})
		if s.travel >= s.len or U.hypot(s.x, s.z) > w.map.radius + 1.0:
			S.waves.remove_at(i)
			w.events.append({"type": "duSurgeEnd" if s.get("kind") == "surge" else "duTsunamiEnd", "id": s.id, "x": s.x, "z": s.z, "yaw": s.yaw, "width": s.width})
		i -= 1
	var cap = w.capture
	if cap != null:
		var o = _find(w, cap.owner)
		if o == null or not o.alive or o.state != "coffin":
			releaseCapture(w, api, cap.crushed)
			if o != null:
				endHands(w, o, false)


## O chefe caiu: desfaz escudo, projéteis, mãos, casulo, ondas e clones.
static func dunasDeath(w, e, api) -> void:
	cancelAbility(w, e, api)
	for c in w.actors:
		if c.alive and c.get("F") != null and c.F.get("clone") and c.get("owner") == e.id:
			NB.burstClone(w, c)
	var keep := []
	for s in w.sand.shots:
		if s.owner == e.id:
			w.events.append({"type": "duShotEnd", "id": s.id, "x": s.x, "y": s.y, "z": s.z})
		else:
			keep.append(s)
	w.sand.shots = keep
	keep = []
	for s in w.sand.waves:
		if s.owner == e.id:
			w.events.append({"type": "duTsunamiEnd", "id": s.id, "x": s.x, "z": s.z, "yaw": s.yaw, "width": s.width})
		else:
			keep.append(s)
	w.sand.waves = keep
	if w.capture != null and w.capture.owner == e.id:
		releaseCapture(w, api, false)
	endHands(w, e, false)


## Força uma ação (testes e depuração): shield, blast, coffin, tsunami, clone, glide, surge.
static func dunasAction(w, e, kind: String, api) -> void:
	if e.get("du") == null:
		init(w, e)
	e.du.thinkT = 99.0
	cancelAbility(w, e, api)
	match kind:
		"shield": startShield(w, e, api)
		"blast": startBlast(w, e, api)
		"coffin": startCoffin(w, e, api)
		"tsunami": startTsunami(w, e, api)
		"clone": startConjure(w, e, api)
		"glide": startGlide(w, e, api)
		"surge": startSurge(w, e, api)
