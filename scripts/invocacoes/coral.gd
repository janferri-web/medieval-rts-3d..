class_name Coral
extends Cobra
## Cobra-coral: agil, luta pulando. Ataque normal: Salto (passa por cima do
## inimigo mordendo, vira no chao e volta). Skills: Ninhada Coral (filhotes que
## saem da terra e atacam sozinhos, ver Filhote) e Roda Coral (fecha o corpo num
## aro e sai rolando por cima de todos). As mordidas dela e dos filhotes somam
## a mesma toxina: na sexta a vitima fica paralisada por um instante.

const LEAPS := 3
const LEAP_REACH := 5.0
const LEAP_SPEED := 15.0
const BEYOND := 2.3  # cai a esta distancia depois dele
const YOUNG := 5
const WHEEL_TIME := 2.8
const WHEEL_SPEED := 14.5
const NUMB := 6  # mordidas ate paralisar
const NUMB_TIME := 1.4
const NUMB_REST := 4.0  # segundos ate poder paralisar o mesmo de novo
const RED := Color(1.0, 0.34, 0.20)

var left := 0
var start := Vector3.ZERO
var way := Vector3.FORWARD  # direcao do salto
var far := 4.0  # comprimento do salto
var gone_by := 0.0  # metros ja voados
var top := 1.6
var brood: Array[Filhote] = []
var hatched := 0
var doses := {}  # vitima -> [mordidas, segundos ate passar, segundos sem poder paralisar]
var numbed := 0
var turn_round := 0.0
var _tick := 0.0


func _choose(d: float, ahead: bool) -> String:
	var crowd := _foes(9999.0, true).filter(func(e: Node3D) -> bool: return _flat(e.global_position - foe.global_position) < 9.0).size()
	if ready_at["ninhada"] <= 0.0 and d < 12.0 and young().is_empty():
		return "ninhada"
	if ready_at["roda"] <= 0.0 and d < 11.0 and d > 2.2 and ahead and (crowd >= 2 or chain >= 3) and _clear(foe.global_position):
		return "roda"
	if d < LEAP_REACH and ahead and _clear(foe.global_position):
		return "salto"
	return ""


func _strike(what: String) -> void:
	used[what] = int(used.get(what, 0)) + 1
	chain += 1
	match what:
		"salto":
			_enter(Mode.POUNCE)
			left = LEAPS
		"ninhada":
			_enter(Mode.BROOD)
			ready_at[what] = data["skills"][what]
			hatched = 0
			_shout(what)
		"roda":
			_enter(Mode.WHEEL)
			ready_at[what] = data["skills"][what]
			_shout(what)


func _shout(what: String) -> void:
	called.emit("%s — %s" % [data["name"], Cobras.SKILL_NAMES[what]])
	sounded.emit("coral_guizo", rig.head.origin, 0.0, 1.0)
	_fx("glint", rig.head.origin + aim_dir() * 0.5, RED, 2.2)


func _own_step(delta: float) -> void:
	match mode:
		Mode.POUNCE:
			_pounce_step(delta)
		Mode.BROOD:
			_brood_step(delta)
		Mode.WHEEL:
			_wheel_step(delta)


func _physics_process(delta: float) -> void:
	_toxin(delta)
	super(delta)
	if mode != Mode.WHEEL:
		rig.hoop = move_toward(rig.hoop, 0.0, 5.0 * delta)


## Nenhuma parede ate la (na altura do peito).
func _clear(at: Vector3) -> bool:
	var a := global_position + Vector3.UP * 0.9
	return get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(a, at + Vector3.UP * 0.9, 1)).is_empty()


# ------------------------------------------------------------------ toxina

## Mordida dela ou de um filhote. Dos filhotes o golpe nao interrompe o inimigo:
## quem trava e a toxina.
func bite(e: Node3D, power: float, dir: Vector3, small := false) -> void:
	if small and e is Enemy:
		if e.state in [Enemy.State.BLINK, Enemy.State.LEAP]:
			return
		var before: float = e.hp
		e.cyclone_damage(power * Enemy.DAMAGE_PER_POWER)
		dealt += maxf(before - e.hp, 0.0)
		_fx("spark", e.global_position + Vector3.UP * 1.0, RED, 1.1)
		landed.emit(e, power)
	else:
		_hurt(e, dir, power)
	if not fair(e):
		return
	var d: Array = doses.get_or_add(e, [0, 0.0, 0.0])
	d[1] = 4.0
	if float(d[2]) > 0.0:
		return
	d[0] = int(d[0]) + 1
	if int(d[0]) >= NUMB:
		d[0] = 0
		d[2] = NUMB_REST
		numbed += 1
		sounded.emit("peconha_choque", e.global_position + Vector3.UP, -2.0, 1.25)
		_fx("spark", e.global_position + Vector3.UP * 1.2, RED, 3.0)
		_fx("glint", e.global_position + Vector3.UP * 1.7, Color(1.0, 0.85, 0.45), 2.4)
		if e is Enemy:
			e.stagger(NUMB_TIME)


func _toxin(delta: float) -> void:
	for e: Variant in doses.keys():
		if not is_instance_valid(e) or e.is_dead():
			doses.erase(e)
			continue
		var d: Array = doses[e]
		d[1] = float(d[1]) - delta
		d[2] = float(d[2]) - delta
		if d[1] <= 0.0 and d[2] <= 0.0:
			doses.erase(e)


# ------------------------------------------------------------------ salto

func _pounce_step(delta: float) -> void:
	var first := left == LEAPS
	var at := foe.global_position if is_instance_valid(foe) else global_position + aim_dir() * 3.0
	match step:
		0:  # encolhe como mola, a cabeca baixa
			rig.neck = move_toward(rig.neck, 1.0, 10.0 * delta)
			_turn_aim(at, delta, 18.0)
			quick = 20.0
			off = Vector3(0, 1.0, -1.5)
			gaze = _look_at(at)
			rig.pulse = 1.0
			_still(delta)
			if mt > (0.22 if first else 0.05):
				_spring(at)
		1:  # no ar: o corpo todo passa pelo arco que a cabeca desenhou
			rig.neck = move_toward(rig.neck, 0.0, 9.0 * delta)
			quick = 24.0
			jaw_to = 1.0 if gone_by < far * 0.75 else 0.1
			gaze = (way + Vector3.UP * lerpf(0.7, -0.8, gone_by / far)).normalized()
			rig.pulse = 0.4
			gone_by += LEAP_SPEED * delta
			var k := clampf(gone_by / far, 0.0, 1.0)
			lift = top * 4.0 * k * (1.0 - k) + 3.2 * delta  # _drive baixa um pouco a cada quadro
			var was := global_position
			_drive(way * LEAP_SPEED, delta)
			_leap_hits()
			if k >= 1.0 or _flat(global_position - was) < LEAP_SPEED * delta * 0.25:
				lift = 0.0
				if not hush:
					Peconha.streak(get_parent(), start + Vector3.UP * 0.4, global_position + Vector3.UP * 0.4, 0.5, RED)
				_dust(global_position, 0.6)
				step = 2
				mt = 0.0
				left -= 1
				struck.clear()
				speed = 9.0
				turn_round = 1.0 if randf() < 0.5 else -1.0
				if left <= 0:
					_rest(0.12)
		2:  # caiu: da a volta e encara de novo
			rig.neck = move_toward(rig.neck, 0.55, 8.0 * delta)
			quick = 14.0
			jaw_to = 0.0
			if not fair(foe) or left == 1:  # o ultimo salto pode ser num vizinho
				var near := _foes(SEE).filter(func(e: Node3D) -> bool: return e != foe and _flat(e.global_position - global_position) < LEAP_REACH + 1.0 and _clear(e.global_position))
				if not near.is_empty():
					foe = near[0]
			if not fair(foe):
				_rest(0.1)
				return
			var want := atan2(at.x - global_position.x, at.z - global_position.z)
			var d := wrapf(want - facing, -PI, PI)
			if absf(d) > 2.6:  # vira sempre para o mesmo lado, sem hesitar
				d = absf(d) * turn_round
			facing = wrapf(facing + clampf(d, -11.0 * delta, 11.0 * delta), -PI, PI)
			aim = lerp_angle(aim, facing, 1.0 - exp(-16.0 * delta))
			off = Vector3(0, 1.0, -0.6)
			gaze = _look_at(at)
			speed = move_toward(speed, 5.5, 14.0 * delta)
			_drive(forward() * speed, delta)
			if (absf(d) < 0.3 and mt > 0.18) or mt > 0.7:
				step = 0
				mt = 0.0
				if not _clear(at) or _flat(at - global_position) > LEAP_REACH + 2.0:
					_rest(0.1)


func _spring(at: Vector3) -> void:
	step = 1
	mt = 0.0
	gone_by = 0.0
	struck.clear()
	start = global_position
	var to := at - global_position
	to.y = 0.0
	way = to.normalized() if to.length() > 0.3 else aim_dir()
	# passa rente ao ombro, nao por dentro dele
	var side := Vector3.UP.cross(way) * (0.32 if left % 2 == 0 else -0.32)
	way = (to + side).normalized() if to.length() > 0.6 else way
	far = clampf(to.length() + BEYOND, 3.4, LEAP_REACH + 2.0 + BEYOND)
	# parede ou barranco atras dele: cai antes
	var space := get_world_3d().direct_space_state
	var a := global_position + Vector3.UP * 0.9
	var h := space.intersect_ray(PhysicsRayQueryParameters3D.create(a, a + way * (far + 0.6), 1))
	if not h.is_empty():
		far = maxf(_flat((h["position"] as Vector3) - a) - 0.7, 1.2)
	if absf(Ground.y(self, global_position + way * far, -99.0) - global_position.y) > 1.8:
		far = maxf(to.length() + 0.4, 1.2)
	var k := clampf(to.length() / far, 0.2, 0.8)
	top = clampf(1.30 / (4.0 * k * (1.0 - k)), 1.3, 2.1)  # na altura do ombro quando chega nele
	facing = atan2(way.x, way.z)
	aim = facing
	speed = LEAP_SPEED
	_dust(global_position, 0.5)
	sounded.emit("mamba_corte", global_position, -2.0, randf_range(1.15, 1.35))


func _leap_hits() -> void:
	for e: Node3D in _foes(9999.0, true):
		if struck.has(e) or absf(e.global_position.y - global_position.y) > 1.8:
			continue
		if _flat(e.global_position - global_position) < 1.0:
			struck[e] = true
			bite(e, 1.0 if left > 1 else 1.4, way)
			_fx("cut", e.global_position + Vector3.UP * 1.3, RED, 1.4)
			sounded.emit("cobra_morde", e.global_position + Vector3.UP, -3.0, data["voice"])
			shook.emit(0.5)


# ------------------------------------------------------------------ ninhada

func young() -> Array[Filhote]:
	var o: Array[Filhote] = []
	for f: Variant in brood:
		if is_instance_valid(f) and not f.is_queued_for_deletion():
			o.append(f)
	brood = o
	return o


## Ergue a cabeca, bate a cauda no chao e a ninhada sobe em volta.
func _brood_step(delta: float) -> void:
	rig.neck = move_toward(rig.neck, 1.0, 7.0 * delta)
	_still(delta)
	var at := foe.global_position if is_instance_valid(foe) else global_position + aim_dir() * 5.0
	_turn_aim(at, delta, 10.0)
	quick = 11.0
	rig.pulse = 1.0
	rig.tail_k = move_toward(rig.tail_k, 1.0 if step < 2 else 0.0, 6.0 * delta)
	rig.tail_angle = 0.35 * sin(t * 38.0)  # cauda erguida, tremendo
	if step == 0:
		rig.tail_lift = 0.75 * big
		off = Vector3(0, 2.5, -1.2)
		gaze = (aim_dir() + Vector3.UP * 0.5).normalized()
		jaw_to = 1.0
		if mt > 0.40:
			step = 1
			mt = 0.0
			sounded.emit("coral_ninhada", global_position, 0.0, 1.0)
			shook.emit(1.0)
	elif step == 1:
		off = Vector3(0, 1.7, -0.7)
		gaze = _look_at(at)
		while hatched < YOUNG and mt >= hatched * 0.09:
			_hatch(hatched)
			hatched += 1
		if mt > 0.55:
			step = 2
			mt = 0.0
			jaw_to = 0.0
	elif mt > 0.15:
		_rest(0.1)


## Um filhote sai do chao em volta dela, onde houver lugar.
func _hatch(n: int) -> void:
	for tries in 4:
		var a := aim + (n - (YOUNG - 1) * 0.5) * 0.95 + tries * 0.7
		var q := global_position + Vector3(sin(a), 0, cos(a)) * (1.9 + 0.35 * (n % 2) - 0.3 * tries)
		if not _clear(q):
			continue
		q.y = Ground.y(self, q, -99.0)
		if absf(q.y - global_position.y) > 1.2:
			continue
		brood.append(Filhote.hatch(self, q, a, n))
		return


## Quem um filhote deve atacar: perto dele e com menos irmaos em cima.
func prey(f: Filhote) -> Node3D:
	var best: Node3D = null
	var bd := 1e9
	for e: Node3D in _foes(SEE):
		var d := _flat(e.global_position - f.global_position)
		for o in brood:
			if is_instance_valid(o) and o != f and o.foe == e:
				d += 3.0
		if d < bd:
			bd = d
			best = e
	return best


func _leave() -> void:
	for f in young():
		f.sink()
	super()


# ------------------------------------------------------------------ roda

func _wheel_step(delta: float) -> void:
	var at := foe.global_position if is_instance_valid(foe) else global_position + aim_dir() * 4.0
	var r := rig.hoop_r
	rig.tail_k = 0.0
	if step == 0:  # morde a propria cauda e fecha o aro, girando no lugar
		rig.neck = move_toward(rig.neck, 0.0, 6.0 * delta)
		rig.hoop = move_toward(rig.hoop, 1.0, 3.2 * delta)
		_turn_aim(at, delta, 12.0)
		facing = lerp_angle(facing, aim, 1.0 - exp(-10.0 * delta))
		_still(delta)
		rig.hoop_spin += (4.0 + 24.0 * mt / 0.45) * delta
		lift = 0.0
		if mt > 0.45:
			step = 1
			mt = 0.0
			struck.clear()
			speed = WHEEL_SPEED * 0.6
			sounded.emit("coral_roda", global_position, 0.0, 1.0)
	else:
		rig.hoop = 1.0
		# procura quem ainda nao foi atropelado
		if not fair(foe) or struck.has(foe):
			var best: Node3D = null
			var bd := 1e9
			for e: Node3D in _foes(SEE):
				var d := _flat(e.global_position - global_position) + (8.0 if struck.has(e) else 0.0)
				if d < bd and _clear(e.global_position):
					bd = d
					best = e
			if best:
				foe = best
		var to := at - global_position
		to.y = 0.0
		if fair(foe) and to.length() > 0.8:
			var d := wrapf(atan2(to.x, to.z) - facing, -PI, PI)
			facing += clampf(d, -5.5 * delta, 5.5 * delta)
			speed = move_toward(speed, WHEEL_SPEED * (0.62 if absf(d) > 1.0 else 1.0), 40.0 * delta)
		aim = facing
		var cliff := absf(Ground.y(self, global_position + forward() * 1.4, -99.0) - global_position.y) > 1.6
		var was := global_position
		_drive(forward() * (0.0 if cliff else speed), delta)
		var went := _flat(global_position - was)
		if went < speed * delta * 0.3 and mt > 0.1:  # bateu: quica de volta
			facing = wrapf(facing + PI * 0.8, -PI, PI)
			_dust(global_position, 0.8)
			shook.emit(0.6)
		rig.hoop_spin += went / r + 4.0 * delta
		_tick -= went
		if _tick <= 0.0:
			_tick = 1.1
			_dust(global_position - forward() * r * 0.5, 0.55)
			shook.emit(0.22)
		for e: Node3D in _foes(9999.0, true):
			var d := e.global_position - global_position
			if _flat(d) > 1.15 or absf(d.y) > 1.8 or mt - float(struck.get(e, -9.0)) < 0.9:
				continue
			if e is Enemy and e.state == Enemy.State.CYCLONE:
				continue
			struck[e] = mt
			var side := Vector3.UP.cross(forward()) * (1.0 if d.dot(Vector3.UP.cross(forward())) >= 0.0 else -1.0)
			_hurt(e, forward(), 1.3, forward() * 4.5 + side * 2.5 + Vector3.UP * 6.0)
			_fx("cut", e.global_position + Vector3.UP * 0.9, RED, 1.7)
			sounded.emit("impacto", e.global_position, 0.0, 1.0)
			shook.emit(0.8)
		var over := _foes(SEE).is_empty()
		if mt >= WHEEL_TIME or (over and mt > 0.5):
			speed = 8.0
			struck.clear()
			_rest(0.35)
	rig.hoop_at = global_position + Vector3.UP * (r + rig.radius(8) * 0.9)
	rig.hoop_dir = forward()
