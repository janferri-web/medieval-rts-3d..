class_name CameraJogo
extends RefCounted
## Câmera de terceira pessoa: porte de `updateCamera`, `focusEnemy`, `avoidObstacles` e
## `avoidJornada` de coroas/src/lamina/main.js — os números são os do navegador (afinados com os
## vídeos de referência). Por cima do ombro direito, de três quartos no duelo, vira sozinha para o
## adversário com quem se luta (zona morta larga), abre com vários inimigos em volta, chega perto e
## baixa na mira do arco e faz o plano lateral da execução.

## valores de design/gdd/sensacao-combate.md (câmera mais perto: herói a 40–50 % da altura da tela no duelo)
const CAM := {"dist": 3.9, "height": 1.55, "shoulder": 0.32, "pitch": 0.20, "crowd": 0.45, "crowdMax": 2.0, "fov": 47.0, "fovPortrait": 70.0, "explore": -0.5, "duelAngle": 0.70, "duelDist": 0.5, "dead": 0.5, "lockDist": 0.15, "crowdFov": 1.5, "crowdFovMax": 6.0, "occlusion": 0.30, "occlusionRate": 6.0, "colMin": 1.2, "colObstMin": 0.22}

var camera: Camera3D
var terreno = null   # sim/jornada/terreno.gd
var aim := 0.0
var yaw := PI
var pitch: float = CAM.pitch
var dist: float = CAM.dist
var fov_kick := 0.0      # cam.fov do JS (soco no campo de visão, decai)
var idle_look := 0.0
var cine := 0.0
var cine_side := 1.0
var punch := 0.0
var duel := 0.0
var duel_side := 1.0
var y := 0.0
var explore := 0.0
var input_yaw := PI
var recenter := 0.0
var px := 0.0
var pz := 0.0
var col := -1.0
var stick_held := false
var focus = null
var _near := {"o": [], "s": []}
# tremor (fx.shake / shakeOffset)
var trauma := 0.0
var shake_t := 0.0
var _fov_atual := 47.0
## empurrão direcional do impacto (m), decai rápido
var empurrao := Vector3.ZERO
var _near_n := 0
## altura do chão (Callable(x, z) -> float)
var altura: Callable

func _init(cam: Camera3D, t) -> void:
	camera = cam
	terreno = t
	altura = func(x: float, z: float) -> float: return terreno.alturaEm(x, z) if terreno != null else 0.0
	camera.fov = CAM.fov
	_fov_atual = CAM.fov

func shake(a: float) -> void:
	trauma = minf(1.0, trauma + a)

static func _hyp(a: float, b: float) -> float:
	return sqrt(a * a + b * b)

static func _lerp_angle(a: float, b: float, k: float) -> float:
	return a + wrapf(b - a, -PI, PI) * k

## inimigo em foco: o travado; senão aquele com quem se luta (último alvo, quem ataca, o mais perto)
func focus_enemy(w: Dictionary):
	var p: Dictionary = w.player
	if w.get("lock") != null:
		for a in w.actors:
			if a.id == w.lock:
				return a
		return null
	var live := []
	for a in w.actors:
		if a.team == "enemy" and a.alive and a.state != "enter":
			live.append(a)
	var d := func(a) -> float: return _hyp(a.x - p.x, a.z - p.z)
	var tgt = p.get("target")
	if tgt != null:
		for a in live:
			if a.id == tgt and d.call(a) < 7.0:
				return a
	var best = null
	var bd := INF
	for a in live:
		if a.state == "attack" and d.call(a) < 6.0 and d.call(a) < bd:
			bd = d.call(a)
			best = a
	if best != null:
		return best
	bd = INF
	for a in live:
		if d.call(a) < 6.0 and d.call(a) < bd:
			bd = d.call(a)
			best = a
	return best

## A câmera não entra no morro nem atravessa paredes, rochas grandes e construções (troncos
## finos não contam: encurtar a cada árvore faria a câmera pular na floresta).
func avoid_jornada(pv: Vector3, d0: float, yw: float, pt: float) -> float:
	var dx := -sin(yw) * cos(pt)
	var dz := -cos(yw) * cos(pt)
	var dy := sin(pt)
	var best := d0
	var t := 0.5
	while t <= d0:
		var x := pv.x + dx * t
		var z := pv.z + dz * t
		var yy := pv.y + dy * t
		if altura.call(x, z) + 0.3 > yy:
			best = maxf(CAM.colMin, t - 0.3)
			break
		# paredes de mata do labirinto (bloqueio.u8): troncos colados, raízes, espinheiros
		if terreno != null and t > 0.8 and yy < altura.call(x, z) + 3.5 and terreno.bloqueado(x, z):
			best = maxf(CAM.colMin, t - 0.45)
			break
		t += 0.25
	if terreno == null:
		return best
	terreno.perto(pv.x + dx * d0 * 0.5, pv.z + dz * d0 * 0.5, _near)
	for o in _near.o:
		# troncos finos também (antes só r ≥ 0,75): a câmera não entra em tronco (auditoria-1 item 10)
		if o.r < CAM.colObstMin or (o.get("h") != null and float(o.h) < 1.6):
			continue
		var r: float = o.r + 0.25
		var ox: float = o.x - pv.x
		var oz: float = o.z - pv.z
		var tt := ox * dx + oz * dz
		if tt < 0.3:
			continue
		var cx := ox - dx * tt
		var cz := oz - dz * tt
		var h2 := r * r - (cx * cx + cz * cz)
		if h2 <= 0.0:
			continue
		var enter := tt - sqrt(h2)
		if enter < best:
			best = maxf(CAM.colMin, enter)
	var ex := pv.x + dx * best
	var ez := pv.z + dz * best
	for sg in _near.s:
		var d1x := ex - pv.x
		var d1z := ez - pv.z
		var d2x: float = sg.x2 - sg.x1
		var d2z: float = sg.z2 - sg.z1
		var den := d1x * d2z - d1z * d2x
		if absf(den) < 1e-6:
			continue
		var u: float = ((sg.x1 - pv.x) * d2z - (sg.z1 - pv.z) * d2x) / den
		var v: float = ((sg.x1 - pv.x) * d1z - (sg.z1 - pv.z) * d1x) / den
		if u > 0.0 and u < 1.0 and v >= 0.0 and v <= 1.0:
			best = maxf(CAM.colMin, minf(best, u * best - float(sg.get("r", 0.2)) - 0.2))
	return best

## Um quadro de câmera. `inp` = { lookX, lookY } (giro acumulado do quadro, rad).
func atualizar(dt: float, w: Dictionary, inp: Dictionary, T: Dictionary) -> void:
	var p: Dictionary = w.player
	var look_x: float = inp.get("lookX", 0.0)
	var look_y: float = inp.get("lookY", 0.0)
	var user_look := absf(look_x) + absf(look_y) > 1e-4
	yaw -= look_x
	pitch = clampf(pitch + look_y, -0.08, 0.8)
	idle_look = 0.0 if user_look else idle_look + dt
	var lock_t = null
	if w.get("lock") != null:
		for a in w.actors:
			if a.id == w.lock:
				lock_t = a
	focus = focus_enemy(w)
	var c := 1.0 if p.state == "finisher" else 0.0
	cine += (c - cine) * (1.0 - exp(-(8.0 if c > 0.0 else 3.0) * dt))
	punch = maxf(0.0, punch - dt * 2.2)
	var alvo_y: float = float(p.get("y", 0.0)) + altura.call(p.x, p.z)
	if absf(alvo_y - y) > 6.0:
		y = alvo_y
	y += (alvo_y - y) * (1.0 - exp(-(10.0 if p.state == "vault" else 8.0) * dt))
	var fd: float = _hyp(focus.x - p.x, focus.z - p.z) if focus != null else 99.0
	var dl := 1.0 if focus != null and fd < 6.5 and c == 0.0 and p.state != "air" and p.state != "plunge" else 0.0
	duel += (dl - duel) * (1.0 - exp(-1.6 * dt))
	var any_near := false
	var near := 0
	for a in w.actors:
		if a.team == "enemy" and a.alive:
			var da := _hyp(a.x - p.x, a.z - p.z)
			if da < 9.0:
				any_near = true
			if a.state != "enter" and da < 7.0:
				near += 1
	_near_n = near
	explore += ((0.0 if any_near else 1.0) - explore) * (1.0 - exp(-1.2 * dt))
	recenter = maxf(0.0, recenter - dt)
	var move_yaw := atan2(float(p.vx), float(p.vz))
	var speed: float = p.speed
	if recenter > 0.0:
		# R1 sem alvo: volta para trás do herói
		yaw = _lerp_angle(yaw, p.yaw, 1.0 - exp(-9.0 * dt))
	elif focus != null and c == 0.0 and idle_look > (0.2 if lock_t != null else 0.8) and (lock_t != null or speed < 3.5):
		# vira para o adversário: travado = firme; em foco = suave, com zona morta
		var want := atan2(focus.x - p.x, focus.z - p.z)
		var side := wrapf(yaw - want, -PI, PI)
		if absf(side) > 0.25:
			duel_side = signf(side)
		want += duel_side * CAM.duelAngle * duel
		var diff := wrapf(want - yaw, -PI, PI)
		var dead: float = 0.0 if lock_t != null else CAM.dead
		if absf(diff) > dead:
			yaw += (diff - signf(diff) * dead) * (1.0 - exp(-(6.0 if lock_t != null else 1.5) * dt))
	if focus != null and c == 0.0 and duel > 0.3:
		# o adversário escondido atrás do herói: gira até ele aparecer
		var ae := atan2(focus.x - p.x, focus.z - p.z)
		if absf(wrapf(yaw - ae, -PI, PI)) < CAM.occlusion:
			yaw += duel_side * CAM.occlusionRate * dt
	elif idle_look > 0.5 and speed > 2.2 and absf(wrapf(move_yaw - yaw, -PI, PI)) < 2.1:
		# correndo: a câmera vem para trás do herói (devagar; correndo de frente para ela, não gira)
		yaw = _lerp_angle(yaw, move_yaw, (1.0 - exp(-1.8 * dt)) * minf(1.0, speed / 5.0))
	# direção do direcional: segue a câmera devagar enquanto ele está apertado
	input_yaw = yaw if (user_look or not stick_held) else _lerp_angle(input_yaw, yaw, 1.0 - exp(-2.2 * dt))
	if idle_look > 1.5:
		pitch += (CAM.pitch - pitch) * (1.0 - exp(-1.5 * dt))
	var want_d: float = CAM.dist + minf(CAM.crowdMax, maxf(0.0, near - 1) * CAM.crowd) + (CAM.lockDist if lock_t != null else 0.0) + (0.5 if p.get("sprinting", false) else 0.0) - punch * 0.5 + CAM.duelDist * duel + CAM.explore * explore
	dist += (want_d - dist) * (1.0 - exp(-2.5 * dt))
	# mira do arco: por cima do ombro direito, perto e baixa
	var bow: bool = p.get("weapon") == "bow"
	var ps: String = p.state
	var aiming := 0.0
	if bow and (ps == "aim" or ps == "flurryCharge" or ps == "flurry" or ps == "thunderCharge"):
		aiming = 1.0
	elif bow and (ps == "shoot" or ps == "triad" or ps == "blast" or ps == "loose" or ps == "poison" or ps == "ice"):
		aiming = 0.35
	aim += (aiming - aim) * (1.0 - exp(-(6.0 if aiming > aim else 3.0) * dt))
	if aiming >= 1.0 and not user_look and (p.get("target") != null or lock_t != null):
		yaw = _lerp_angle(yaw, p.yaw, 1.0 - exp(-7.0 * dt))
	var yw := yaw
	var pt: float = pitch + 0.04 * duel - 0.05 * explore
	var d := dist
	var height: float = CAM.height + 0.18 * duel - 0.08 * explore + y
	var shoulder: float = CAM.shoulder * (1.0 - 0.2 * duel)
	if aim > 0.01:
		var k := aim
		d += (2.15 - d) * k
		shoulder += (0.7 - shoulder) * k
		height += (1.62 + y - height) * k
		pt += (minf(pt, 0.14) - pt) * k
	if cine > 0.01:
		# execução: plano lateral baixo e perto (lado alternado a cada execução)
		yw = _lerp_angle(yw, p.yaw + cine_side * 1.95, cine)
		pt += (0.02 - pt) * cine
		d += (3.2 - d) * cine
		height += (1.15 + y - height) * cine
		shoulder *= 1.0 - cine
	var f := Vector3(sin(yw) * cos(pt), -sin(pt), cos(yw) * cos(pt))
	var s := Vector3(-cos(yw), 0.0, sin(yw))
	# o centro acompanha o herói com um pouco de atraso
	var kp := 1.0 - exp(-(20.0 if cine > 0.5 else 11.0) * dt)
	if _hyp(px - p.x, pz - p.z) > 4.0:
		px = p.x
		pz = p.z
	px += (p.x - px) * kp
	pz += (p.z - pz) * kp
	var pivot := Vector3(px, height, pz) + s * shoulder
	# colisão: encurta na hora, volta devagar
	var lim := avoid_jornada(pivot, d, yw, pt)
	if col < 0.0:
		col = d
	col = lim if lim < col else col + (lim - col) * (1.0 - exp(-2.5 * dt))
	d = minf(d, col)
	var pos := pivot - f * d + empurrao
	empurrao *= exp(-14.0 * dt)
	pos.y = maxf(0.4 + altura.call(pos.x, pos.z), pos.y)
	var look := pivot + f * 4.0
	if focus != null:
		# o olhar puxa um pouco para o adversário (enquadra os dois)
		var sc: float = 1.0
		var F = focus.get("F")
		if F is Dictionary:
			sc = float(F.get("scale", 1.0))
		var fc := Vector3(focus.x, 1.2 * sc + altura.call(focus.x, focus.z), focus.z)
		var kk: float = (0.45 if cine > 0.5 else maxf(0.25 if lock_t != null else 0.12, 0.42 * duel)) * (1.0 - 0.7 * aim)
		look = look.lerp(fc, kk)
	# tremor
	shake_t += dt
	trauma = maxf(0.0, trauma - dt * 1.9)
	var sh := trauma * trauma
	pos += Vector3(sin(shake_t * 61.0) * 0.18 * sh, sin(shake_t * 47.0 + 1.3) * 0.14 * sh, sin(shake_t * 53.0 + 2.1) * 0.18 * sh)
	camera.global_position = pos
	if not pos.is_equal_approx(look):
		camera.look_at(look, Vector3.UP)
	var vp := camera.get_viewport()
	var retrato := false
	if vp != null:
		var sz := vp.get_visible_rect().size
		retrato = sz.x < sz.y
	var base: float = CAM.fovPortrait if retrato else CAM.fov
	var aim_full: float = T.bow.aim.full
	var fov_want: float = base + minf(CAM.crowdFovMax, maxf(0.0, _near_n - 1) * CAM.crowdFov) - cine * 8.0 + (5.0 if p.get("sprinting", false) else 0.0) - punch * 7.0 + fov_kick - 9.0 * aim * (minf(1.0, float(p.st) / aim_full) if ps == "aim" else 0.5)
	_fov_atual += (fov_want - _fov_atual) * (1.0 - exp(-9.0 * dt))
	camera.fov = _fov_atual
	fov_kick *= exp(-6.0 * dt)

## Direções do direcional no referencial da câmera (frente, direita) no plano.
func eixos() -> Array:
	var iy := input_yaw
	return [Vector2(sin(iy), cos(iy)), Vector2(-cos(iy), sin(iy))]
