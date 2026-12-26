class_name Mamba
extends Cobra
## Mamba-negra: fina, veloz e venenosa. Nao segura ninguem: morde, some do
## lugar e morde de novo. Ataque normal: Picada (tres mordidas emendadas e uma
## escapada de lado). Skills: Rajada Negra (atravessa um inimigo atras do outro)
## e Chuva de Veneno (cusparadas que viram pocas). Toda mordida deixa Peconha.

const JABS := 3
const JAB_REACH := 4.4
const HOP_SPEED := 25.0
const HOP_SIGHT := 13.0
const SPITS := 5

var left := 0  # mordidas ou investidas que faltam
var last: Node3D  # quem ela acabou de atravessar
var tally := {}  # quantas vezes ja atravessou cada um nesta rajada
var start := Vector3.ZERO  # de onde saiu a investida
var past := 0.0  # metros depois do alvo
var spat := 0


func _choose(d: float, ahead: bool) -> String:
	var crowd := _foes(9999.0, true).filter(func(e: Node3D) -> bool: return _flat(e.global_position - foe.global_position) < 8.0).size()
	if ready_at["rajada"] <= 0.0 and d < 11.0 and (crowd >= 2 or chain >= 2) and _clear(foe):
		return "rajada"
	if ready_at["chuva"] <= 0.0 and d < 9.5 and d > 2.0 and (crowd >= 2 or chain >= 4) and _clear(foe):
		return "chuva"
	if d < JAB_REACH and ahead:
		return "picada"
	return ""


func _strike(what: String) -> void:
	used[what] = int(used.get(what, 0)) + 1
	chain += 1
	match what:
		"picada":
			_enter(Mode.JAB)
			left = JABS
		"rajada":
			_enter(Mode.DASH)
			ready_at[what] = data["skills"][what]
			left = clampi(_foes(SEE).size() + 1, 3, 6)
			last = null
			tally.clear()
			_shout(what)
		"chuva":
			_enter(Mode.SPIT)
			ready_at[what] = data["skills"][what]
			spat = 0
			_shout(what)


func _shout(what: String) -> void:
	called.emit("%s — %s" % [data["name"], Cobras.SKILL_NAMES[what]])
	sounded.emit("mamba_silvo", rig.head.origin, 0.0, 1.0)
	_fx("glint", rig.head.origin + aim_dir() * 0.6, Peconha.GREEN, 2.4)


func _own_step(delta: float) -> void:
	match mode:
		Mode.JAB:
			_jab_step(delta)
		Mode.DASH:
			_dash_step(delta)
		Mode.SPIT:
			_spit_step(delta)


## Nenhuma parede entre a cabeca e ele.
func _clear(e: Node3D) -> bool:
	var a := global_position + Vector3.UP * 0.9
	var b := e.global_position + Vector3.UP * 0.9
	return get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(a, b, 1)).is_empty()


func _bitten(e: Node3D, power: float, fling := Vector3.ZERO) -> void:
	_hurt(e, aim_dir(), power, fling)
	Peconha.bite(e, self)
	if not hush:
		Peconha.burst(get_parent(), e.global_position + Vector3.UP * 1.2, 8, 3.0)


# ------------------------------------------------------------------ picada

func _jab_step(delta: float) -> void:
	rig.neck = move_toward(rig.neck, 1.0, 10.0 * delta)
	var first := left == JABS
	var at := foe.global_position if is_instance_valid(foe) else global_position + aim_dir() * 2.5
	match step:
		0:  # recolhe num S curto
			_turn_aim(at, delta, 20.0)
			quick = 24.0
			var s := 1.0 if left % 2 == 0 else -1.0
			off = Vector3(0.42 * s * float(not first), 1.75, -1.75)
			gaze = _look_at(at)
			rig.pulse = 0.7
			_still(delta)
			if mt > (0.10 if first else 0.03) and struck.is_empty():
				struck[self] = true
				jaw_to = 1.0
				if first:
					_fx("glint", rig.head.origin + _gaze * 0.8, Color(1.0, 0.75, 0.3), 1.3)
				sounded.emit("mamba_corte", rig.head.origin, -3.0, 1.15 + 0.08 * (JABS - left))
			if mt >= (0.20 if first else 0.10):
				step = 1
				mt = 0.0
				struck.clear()
				speed = clampf(_flat(at - global_position) - 0.72, 0.0, JAB_REACH) / 0.09
		1:  # dispara
			quick = 52.0
			var d := (at - global_position).dot(aim_dir())
			off = Vector3(0, clampf((at.y - global_position.y + 1.05) / big, 0.6, 2.3), clampf((d - 0.55) / big, -1.4, 0.35))  # a boca no peito dele
			gaze = (aim_dir() + Vector3.DOWN * 0.08).normalized()
			if d < 0.8:
				speed = 0.0
			_drive(aim_dir() * speed, delta)
			_jab_hits()
			if mt >= 0.12:
				step = 2
				mt = 0.0
				speed = 0.0
				jaw_to = 0.15
				facing = lerp_angle(facing, aim, 0.6)
				if struck.size() > 0:
					sounded.emit("cobra_morde", rig.mouth_at(), -3.0, data["voice"])
					shook.emit(0.45)
		2:  # emenda no mesmo ou no vizinho
			_still(delta)
			if mt < 0.05:
				_jab_hits()
			left -= 1
			var near := _foes(9999.0, true).filter(func(e: Node3D) -> bool: return _flat(e.global_position - global_position) < 3.2 and _clear(e))
			if left <= 0 or near.is_empty():
				step = 3
				mt = 0.0
				struck.clear()
				var side := Vector3.UP.cross(aim_dir())
				spin = 1.0 if side.dot(forward()) >= 0.0 else -1.0
				return
			var other := near.filter(func(e: Node3D) -> bool: return e != foe)
			if not other.is_empty() and left % 2 == 0:
				foe = other[0]
			step = 0
			mt = 0.0
			struck.clear()
		3:  # escapa de lado, sem tirar os olhos dele
			var to := at - global_position
			to.y = 0.0
			var dir := Vector3.UP.cross(to.normalized() if to.length() > 0.1 else aim_dir()) * spin
			if to.length() < 3.0:
				dir -= to.normalized() * 0.5
			facing = lerp_angle(facing, atan2(dir.x, dir.z), 1.0 - exp(-11.0 * delta))
			rig.neck = move_toward(rig.neck, 0.6, 14.0 * delta)
			quick = 12.0
			off = Vector3(0, 1.25, -0.6)
			_turn_aim(at, delta, 10.0)
			gaze = _look_at(at)
			_drive(forward() * 13.0 * (1.0 - 0.5 * smoothstep(0.25, 0.5, mt)), delta)
			if mt > 0.46:
				speed = 6.0
				_rest(0.05)


func _jab_hits() -> void:
	var m := rig.mouth_at()
	for e: Node3D in _foes(9999.0, true):
		if struck.has(e):
			continue
		var c := e.global_position + Vector3.UP * 1.1
		if c.distance_to(m) < 1.15 or c.distance_to(rig.head.origin) < 0.95:
			struck[e] = true
			_bitten(e, 0.65)


# ------------------------------------------------------------------ rajada negra

func _dash_step(delta: float) -> void:
	if step == 0:  # encolhe como mola
		rig.neck = move_toward(rig.neck, 1.0, 9.0 * delta)
		quick = 16.0
		var at := foe.global_position if is_instance_valid(foe) else global_position + aim_dir() * 4.0
		_turn_aim(at, delta, 16.0)
		off = Vector3(0, 1.15, -1.9)
		gaze = _look_at(at)
		jaw_to = 1.0
		rig.pulse = 1.0
		_still(delta)
		if mt > 0.30:
			facing = aim
			_hop()
		return
	mt = minf(mt, 9.0)
	rig.neck = move_toward(rig.neck, 0.22, 9.0 * delta)
	rig.pulse = 1.0
	quick = 26.0
	jaw_to = 1.0
	off = Vector3(0, 0.85, -0.1)
	var alive := fair(foe)
	var to: Vector3 = foe.global_position - global_position if is_instance_valid(foe) else forward()
	to.y = 0.0
	if past <= 0.0 and alive and to.length() > 0.5:
		var want := atan2(to.x, to.z)
		facing += clampf(wrapf(want - facing, -PI, PI), -17.0 * delta, 17.0 * delta)
	aim = facing
	gaze = (forward() + Vector3.DOWN * 0.04).normalized()
	var ahead := global_position + forward() * 1.6
	var cliff := absf(Ground.y(self, ahead, -99.0) - global_position.y) > 2.0
	var was := global_position
	_drive(forward() * (0.0 if cliff else HOP_SPEED), delta)
	side_step = 0.0
	var went := _flat(global_position - was)
	for e: Node3D in _foes(9999.0, true):
		if struck.has(e) or absf(e.global_position.y - global_position.y) > 1.8:
			continue
		if _flat(e.global_position - global_position) < 1.3:
			struck[e] = true
			tally[e] = int(tally.get(e, 0)) + 1
			if e == foe:
				past = 0.01
			var side := Vector3.UP.cross(forward()) * (1.0 if randf() < 0.5 else -1.0)
			_bitten(e, 1.0, Vector3.ZERO if left > 1 else forward() * 5.0 + side * 1.5 + Vector3.UP * 5.5)
			_fx("cut", e.global_position + Vector3.UP * 1.1, Peconha.GREEN, 1.5)
			sounded.emit("cobra_morde", e.global_position, -2.0, float(data["voice"]) * 1.1)
			shook.emit(0.6)
	if past > 0.0:
		past += went
	# passou por ele, bateu em algo ou demorou demais: proxima investida
	if past > 2.4 or went < HOP_SPEED * delta * 0.3 or mt > 0.75 or (not alive and past <= 0.0):
		if not hush:
			Peconha.streak(get_parent(), start + Vector3.UP * 0.5, global_position + Vector3.UP * 0.6, 0.65)
		left -= 1
		last = foe
		if left <= 0 or not _next_hop():
			speed = 8.0
			jaw_to = 0.0
			_dust(global_position, 0.7)
			_rest(0.35)
			return
		_hop()


func _hop() -> void:
	step = 1
	mt = 0.0
	past = 0.0
	struck.clear()
	start = global_position
	speed = HOP_SPEED
	_dust(global_position, 0.6)
	sounded.emit("mamba_corte", global_position, 0.0, randf_range(0.92, 1.08))


## O proximo a ser atravessado: o mais perto que nao seja o ultimo.
func _next_hop() -> bool:
	var best: Node3D = null
	var bd := 1e9
	for e: Node3D in _foes(SEE):
		var d := _flat(e.global_position - global_position) + (4.0 if e == last else 0.0) + 7.0 * int(tally.get(e, 0))
		if d < bd and _flat(e.global_position - global_position) < HOP_SIGHT and _clear(e):
			bd = d
			best = e
	if best:
		foe = best
	return best != null


# ------------------------------------------------------------------ chuva de veneno

func _spit_step(delta: float) -> void:
	rig.neck = move_toward(rig.neck, 1.0, 7.0 * delta)
	_still(delta)
	var at := foe.global_position if is_instance_valid(foe) else global_position + aim_dir() * 5.0
	if step == 0:  # ergue-se o mais alto que pode, de boca aberta
		_turn_aim(at, delta, 12.0)
		quick = 12.0
		off = Vector3(0, 2.75, -1.35)
		gaze = (aim_dir() + Vector3.UP * 0.35).normalized()
		jaw_to = 1.0
		rig.pulse = 1.0
		if mt > 0.42:
			step = 1
			mt = 0.0
	elif step == 1:
		var k := clampf(mt / 0.75, 0.0, 1.0)
		_turn_aim(at, delta, 4.0)
		quick = 22.0
		var kick := fmod(k * SPITS, 1.0)  # um tranco a cada cusparada
		off = Vector3(lerpf(-0.8, 0.8, k), 2.45, -0.95 + 0.35 * (1.0 - kick))
		gaze = (aim_dir().rotated(Vector3.UP, lerpf(-0.5, 0.5, k)) + Vector3.DOWN * 0.12).normalized()
		while spat < SPITS and k * SPITS >= spat + 0.5:
			var to := _mark(spat)
			to.y = Ground.y(self, to, global_position.y)
			Peconha.Gota.spit(self, rig.mouth_at(), to)
			if not hush:
				Peconha.burst(get_parent(), rig.mouth_at(), 5, 2.0)
			sounded.emit("peconha_cospe", rig.mouth_at(), -2.0, randf_range(0.92, 1.12))
			spat += 1
		if mt > 0.85:
			step = 2
			mt = 0.0
			jaw_to = 0.0
	else:
		quick = 8.0
		_alert_pose(at)
		if mt > 0.25:
			_rest(0.2)


## Onde cai cada cusparada: uma em cada inimigo, e as que sobram em leque.
func _mark(n: int) -> Vector3:
	var es := _foes(SEE).filter(func(e: Node3D) -> bool: return _flat(e.global_position - global_position) < 12.0)
	es.sort_custom(func(a: Node3D, b: Node3D) -> bool: return _flat(a.global_position - global_position) < _flat(b.global_position - global_position))
	if n < es.size():
		return es[n].global_position
	var mid: Vector3 = es[0].global_position if not es.is_empty() else global_position + aim_dir() * 5.0
	var a := TAU * n / SPITS + float(chain)
	return mid + Vector3(cos(a), 0, sin(a)) * (1.7 + 0.5 * (n % 2))
