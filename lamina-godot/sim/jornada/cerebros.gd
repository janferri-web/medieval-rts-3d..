# Cérebros dos inimigos da jornada (porte de coroas/src/lamina/jornada/cerebros.js). Mesmo contrato
# dos chefes: brain(w, e, dt, api, d, toP) → true quando cuidou do quadro; false deixa o comportamento
# comum (círculo, aproximação, golpe, reações a dano) seguir.
extends RefCounted

const Mundo = preload("res://sim/jornada/mundo.gd")
const U = preload("res://sim/util.gd")


static func entre(w, ab: Array) -> float:
	return ab[0] + w.rand.r() * (ab[1] - ab[0])


## Quem tem cérebro próprio não recebe a vez de atacar do sorteio comum: decide aqui (no máx. `max` juntos).
static func investir(w, e, api, d: float, mx: int = 2) -> bool:
	if e.cooldown > 0.0 or d > 10.0 or not w.player.alive or e.get("separado"):
		return false
	var n := 0
	for a in w.actors:
		if not is_same(a, e) and a.alive and a.team == "enemy" and a.F.get("brain") and (a.state == "approach" or a.state == "attack"):
			n += 1
	if n >= mx:
		return false
	api.setState(e, "approach")
	return true


## Arqueiro: mantém distância, mira (telegrafado com brilho) e atira; de perto, chuta e recua.
static func arqueiroJ(w, e, dt: float, api, d: float, toP: float) -> bool:
	var F = e.F
	var T = F.tiro
	var p = w.player
	match e.state:
		"mira":
			api.damp(e, dt, 12.0)
			e.yaw = api.turnTo(e.yaw, toP, 5.0 * dt)
			if not e.glint and e.st >= T.mira - T.brilho:
				e.glint = true
				w.events.append({"type": "glint", "who": e.id})
			if e.st >= T.mira:
				var tt: float = d / T.vel
				var ax: float = p.x + p.vx * tt * 0.55
				var az: float = p.z + p.vz * tt * 0.55
				Mundo.lancar(w, e, {"tipo": "flecha", "yaw": atan2(ax - e.x, az - e.z), "vel": T.vel, "dmg": T.dmg, "alcance": T.alcance, "y": 1.45})
				e.glint = false
				api.setState(e, "disparo")
				e.cooldown = entre(w, T.cd)
			return true
		"disparo":
			api.damp(e, dt, 12.0)
			if e.st > 0.4:
				api.setState(e, "circle")
			return true
		"enter", "idle", "circle", "approach":
			if not p.alive:
				api.damp(e, dt, 10.0)
				return true
			if e.state == "enter" and e.st < 0.25:
				return false
			e.yaw = api.turnTo(e.yaw, toP, 7.0 * dt)
			if d < 2.6 and e.cooldown <= 0.8:
				api.enemyAttack(w, e, 0)
				return true
			var a: float = T.dist[0]
			var b: float = T.dist[1]
			e.circleT = e.get("circleT", 0.0) - dt
			if e.circleT <= 0.0:
				e.circleT = 1.4 + w.rand.r() * 2.0
				e.circleDir = -1.0 if w.rand.r() < 0.5 else 1.0
			var radial := -1.0 if d < a else (1.0 if d > b else 0.0)
			var tx: float = sin(toP) * radial + cos(toP) * e.circleDir * 0.5
			var tz: float = cos(toP) * radial - sin(toP) * e.circleDir * 0.5
			var l := U.hypot(tx, tz)
			if l == 0.0:
				l = 1.0
			var s: float = F.run * 0.9 if (radial < 0.0 and d < a - 3.0) else (F.run if (radial > 0.0 and d > b + 6.0) else F.walk)
			api.accelerate(e, (tx / l) * s, (tz / l) * s, 12.0, dt)
			if e.cooldown <= 0.0 and d > 3.5 and d < T.alcance and not e.get("separado"):
				api.setState(e, "mira")
				e.glint = false
			elif e.state != "circle":
				api.setState(e, "circle")
			return true
	return false


## Some na fumaça e reaparece nas costas do jogador, já golpeando.
static func sumir(w, e, api) -> void:
	var S = e.F.fumaca
	api.setState(e, "fumaca")
	e.hidden = true
	e.move = null
	e.red = false
	e.glint = false
	e.vx = 0.0; e.vz = 0.0; e.kx = 0.0; e.kz = 0.0
	e.fumacaCd = entre(w, S.cd)
	if w.lock == e.id:
		w.lock = null
	w.events.append({"type": "fumaca", "who": e.id, "x": e.x, "z": e.z, "fantasma": U.truthy(e.F.get("fantasma"))})


static func reaparecer(w, e, api) -> void:
	var S = e.F.fumaca
	var p = w.player
	var T = w.map.get("terreno")
	for k in [PI, PI * 0.7, -PI * 0.7, PI / 2.0, -PI / 2.0, 0.0]:
		var yaw: float = p.yaw + k
		var x: float = p.x + sin(yaw) * S.atras
		var z: float = p.z + cos(yaw) * S.atras
		if T == null or not T.bloqueado(x, z):
			e.x = x
			e.z = z
			e.okx = x
			e.okz = z
			break
	e.hidden = false
	e.yaw = api.yawTo(e, p)
	w.events.append({"type": "reaparece", "who": e.id, "x": e.x, "z": e.z, "fantasma": U.truthy(e.F.get("fantasma"))})
	if p.alive:
		api.enemyAttack(w, e, 0, true)
		e.move.dur += 0.12
		e.move.hit += 0.12
		e.move.lungeT = [maxf(0.0, e.move.hit - 0.32), e.move.hit]
	else:
		api.setState(e, "circle")


## Shinobi: kunai à distância, fumaça e golpe pelas costas; muito rápido.
static func shinobi(w, e, dt: float, api, d: float, toP: float) -> bool:
	var F = e.F
	var K = F.kunai
	var p = w.player
	if e.get("kunaiCd") == null:
		e.kunaiCd = 1.0 + w.rand.r() * 2.0
	e.kunaiCd -= dt
	if e.get("fumacaCd") == null:
		e.fumacaCd = 2.0 + w.rand.r() * 3.0
	e.fumacaCd -= dt
	match e.state:
		"kunai":
			api.damp(e, dt, 14.0)
			e.yaw = api.turnTo(e.yaw, toP, 8.0 * dt)
			if not e.glint and e.st >= K.mira - 0.22:
				e.glint = true
				w.events.append({"type": "glint", "who": e.id})
			if e.st >= K.mira:
				for i in int(K.n):
					var off: float = (i - (K.n - 1) / 2.0) * K.abre
					Mundo.lancar(w, e, {"tipo": "kunai", "yaw": toP + off, "vel": K.vel, "dmg": K.dmg, "alcance": 22.0, "y": 1.25})
				e.glint = false
				api.setState(e, "disparo")
			return true
		"disparo":
			api.damp(e, dt, 12.0)
			if e.st > 0.3:
				api.setState(e, "circle")
			return true
		"fumaca":
			e.vx = 0.0
			e.vz = 0.0
			if e.st >= F.fumaca.some:
				reaparecer(w, e, api)
			return true
		"hit":
			if e.st > 0.12 and e.fumacaCd <= 0.0 and w.rand.r() < 0.5:
				sumir(w, e, api)
				return true
			return false
		"circle", "idle":
			if not p.alive:
				return false
			if e.kunaiCd <= 0.0 and d > K.dist[0] and d < K.dist[1] and not e.get("separado"):
				api.setState(e, "kunai")
				e.glint = false
				e.kunaiCd = entre(w, K.cd)
				return true
			if e.fumacaCd <= 0.0 and d < 7.0 and w.rand.r() < 0.6 * dt:
				sumir(w, e, api)
				return true
			investir(w, e, api, d, 2)
			return false
	return false


## Mestre Ancestral: espírito; some e reaparece, e solta a lâmina fantasma (onda vermelha) à distância.
static func mestre(w, e, dt: float, api, d: float, toP: float) -> bool:
	var F = e.F
	var O = F.onda
	var p = w.player
	e.ondaCd = e.get("ondaCd", 3.0) - dt
	e.fumacaCd = e.get("fumacaCd", 4.0) - dt
	var fase2: bool = e.hp < e.maxHp * 0.5
	var st: String = e.state
	if st == "enter":
		# acaba de acordar e o jogador ainda está longe: abre com a lâmina fantasma
		if e.st < 0.3 or d < O.dist[0] or e.ondaCd > 1.5 or e.get("separado"):
			return false
		e.ondaCd = 0.0
		st = "circle"
	match st:
		"onda":
			api.damp(e, dt, 14.0)
			e.yaw = api.turnTo(e.yaw, toP, (6.0 if e.st < O.mira - 0.3 else 1.0) * dt)
			e.red = true
			if e.st >= O.mira:
				Mundo.lancar(w, e, {"tipo": "onda", "yaw": e.yaw, "vel": O.vel, "dmg": O.dmg, "alcance": 24.0, "red": true, "largura": O.largura, "y": 1.0, "knock": true})
				if fase2:
					for k in [-0.35, 0.35]:
						Mundo.lancar(w, e, {"tipo": "onda", "yaw": e.yaw + k, "vel": O.vel * 0.9, "dmg": O.dmg * 0.8, "alcance": 20.0, "red": true, "largura": O.largura, "y": 1.0})
				e.red = false
				api.setState(e, "disparo")
				e.ondaCd = entre(w, O.cd) * (0.7 if fase2 else 1.0)
			return true
		"disparo":
			api.damp(e, dt, 12.0)
			if e.st > 0.5:
				api.setState(e, "circle")
			return true
		"fumaca":
			e.vx = 0.0
			e.vz = 0.0
			if e.st >= F.fumaca.some:
				reaparecer(w, e, api)
			return true
		"parried", "hit":
			if e.st > 0.2 and e.fumacaCd <= 0.0 and w.rand.r() < 0.4:
				sumir(w, e, api)
				return true
			return false
		"circle", "idle", "approach":
			if not p.alive:
				return false
			if e.ondaCd <= 0.0 and d > O.dist[0] and d < O.dist[1] and not e.get("separado"):
				api.setState(e, "onda")
				w.events.append({"type": "enemySwing", "who": e.id, "red": true, "clip": "onda"})
				return true
			if e.fumacaCd <= 0.0 and (d > 9.0 or w.rand.r() < 0.5 * dt):
				sumir(w, e, api)
				return true
			if e.state != "approach":
				investir(w, e, api, d, 3)
			return false
	return false


## Comandante Kurogane: armadura pesada; golpe no chão em área (vermelho: pule ou esquive) e reforços.
static func comandante(w, e, dt: float, api, d: float, toP: float) -> bool:
	var F = e.F
	var G = F.golpeChao
	var p = w.player
	e.chaoCd = e.get("chaoCd", 4.0) - dt
	if not e.get("chamou") and e.hp < e.maxHp * F.reforcos.em and e.state != "golpeChao":
		e.chamou = true
		api.setState(e, "grito")
		e.vx = 0.0
		e.vz = 0.0
		w.events.append({"type": "grito", "who": e.id, "x": e.x, "z": e.z})
		return true
	match e.state:
		"grito":
			api.damp(e, dt, 14.0)
			if e.st >= 0.5 and not e.get("reforcou"):
				e.reforcou = true
				var i := 0
				for t in F.reforcos.tipos:
					var a: float = e.yaw + PI + (i - 0.5) * 1.4
					api.reforco(w, e, t, e.x + sin(a) * 5.0, e.z + cos(a) * 5.0)
					i += 1
			if e.st >= 1.4:
				api.setState(e, "circle")
			return true
		"golpeChao":
			api.damp(e, dt, 14.0)
			if e.st < G.mira - 0.35:
				e.yaw = api.turnTo(e.yaw, toP, 4.0 * dt)
			e.red = e.st < G.mira
			if e.st >= G.mira and not e.get("bateu"):
				e.bateu = true
				e.red = false
				var cx: float = e.x + sin(e.yaw) * G.frente
				var cz: float = e.z + cos(e.yaw) * G.frente
				w.events.append({"type": "golpeChao", "who": e.id, "x": cx, "z": cz, "r": G.raio})
				w.hitstop = maxf(w.hitstop, 0.05)
				var dd := U.hypot(p.x - cx, p.z - cz)
				if dd < G.raio + p.radius and p.y < 0.5:
					api.enemyHitsPlayer(w, e, {"dmg": G.dmg, "red": true, "knock": true, "low": true})
			if e.st >= G.mira + 0.9:
				api.setState(e, "recover")
				e.cooldown = 1.2
				e.chaoCd = entre(w, G.cd)
			return true
		"circle", "approach":
			if p.alive and e.chaoCd <= 0.0 and d < G.raio + 1.5 and not e.get("separado"):
				api.setState(e, "golpeChao")
				e.bateu = false
				w.events.append({"type": "enemySwing", "who": e.id, "red": true, "clip": "golpeChao"})
				return true
			if e.state == "circle":
				investir(w, e, api, d, 3)
			return false
	return false
