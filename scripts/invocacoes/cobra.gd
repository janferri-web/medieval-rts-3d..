class_name Cobra
extends CharacterBody3D
## Cobra de invocacao: luta sozinha ao lado do samurai e volta para a terra
## quando o tempo acaba. Este no e a cabeca andando no chao; o corpo inteiro
## (CobraRig) vem atras, pelo caminho que ela fez.
## Ataques normais: bote, marreta (cabecada de cima) e chicote de cauda.
## Skills da Sucuri: Abraco Esmagador e Rolo Compressor. A Mamba-negra e a
## Cobra-coral tem os golpes delas em Mamba e Coral.

signal shook(amount: float)
signal called(text: String)  # nome da skill, para a tela
signal sounded(id: String, at: Vector3, db: float, pitch: float)
signal landed(target: Node, power: float)
signal gone

enum Mode { SURGE, FOLLOW, HUNT, BITE, SLAM, TAIL, CRUSH, ROLL, JAB, DASH, SPIT, POUNCE, BROOD, WHEEL, LEAVE }

const GRAVITY := 45.0  # pesada: gruda na ladeira
const SEE := 20.0  # ate onde ela procura briga em volta do samurai
const LOST := 26.0  # longe demais: volta para junto dele
const BITE_WIND := 0.36
const BITE_HIT := 0.15
const BITE_REACH := 5.6
const SLAM_WIND := 0.50
const SLAM_HIT := 0.13
const SLAM_RADIUS := 2.9
# As medidas abaixo sao para tamanho 1; `big` (da ficha) aumenta todas.
const COIL_TURNS := 1.15  # no minimo; da mais um pouco para a cabeca acabar do lado de la da camera
const SQUEEZES := 3
const SQUEEZE_TIME := 0.46
const ROLL_TIME := 2.7

var kind := "sucuri"
var big := 1.0  # tamanho da ficha
var fuss := 1.0  # quanta terra ela levanta, perto da sucuri
var neck_n := 11  # ossos do pescoco erguido: sempre uns 3 m, seja qual for o comprimento
var coil_r := 1.02  # raio do eixo do corpo enrolado em alguem
var data: Dictionary
var player: Player
var nav: ValleyNav
var life := 30.0
var rig: CobraRig
var mode := Mode.SURGE
var mt := 0.0  # tempo no golpe atual
var step := 0  # etapa do golpe
var t := 0.0
var facing := 0.0
var aim := 0.0  # para onde o pescoco aponta (pode virar mais que o corpo)
var foe: Node3D
var pause := 0.6  # espera ate o proximo golpe
var chain := 0
var ready_at := {}  # skill -> segundos que faltam
var speed := 0.0
var lift := 0.0  # altura do corpo acima do chao
var phase := 0.0  # onda do serpentear
var side_step := 0.0
var fall := 0.0
var quick := 9.0
var off := Vector3(0, 1.7, -1.7)  # onde a cabeca quer ficar (frente = z)
var gaze := Vector3.FORWARD
var _off := Vector3(0, 0.6, -0.4)
var _gaze := Vector3.FORWARD
var _neck_abs := Vector3.INF  # pescoco num ponto do mundo (no abraco)
var jaw_to := 0.0
var from := Vector3.ZERO
var path: Curve3D
var path_d := 0.0
var hole := Vector3.ZERO
var struck := {}  # quem ja levou este golpe
var spin := 1.0
var angle := 0.0
var ring := 1.0
var apart_t := 0.0
var chase_t := 0.0  # ha quanto tempo nao chega mais perto do alvo
var chase_d := INF
var wrap_full := 0.0  # quanto gira ate parar de enrolar
var center := Vector3.ZERO
var grip: Node3D  # segura a vitima do abraco
var held := false
var whirl: MeshInstance3D
var steer_to := Vector3.ZERO
var steer_t := 0.0
var idle_t := 0.0
var stuck_t := 0.0
var bye := false
var crawl_out := 0.0  # metros que ainda faltam para sair toda do buraco
var dealt := 0.0  # dano que ja causou (testes e placar)
var venom := 0.0  # quanto disso foi veneno
var shocks := 0  # doses cheias
var used := {}  # golpe -> vezes
var hush := false  # sem efeitos (testes)


static func summon(parent: Node, id: String, who: Player, at: Vector3, dir: Vector3, n: ValleyNav) -> Cobra:
	var c: Cobra
	match id:
		"mamba":
			c = Mamba.new()
		"coral":
			c = Coral.new()
		_:
			c = Cobra.new()
	c.kind = id
	c.player = who
	c.nav = n
	c.position = at
	c.facing = atan2(dir.x, dir.z)
	parent.add_child(c)
	return c


func _ready() -> void:
	data = Cobras.DATA[kind]
	life = data["life"]
	big = data["size"]
	fuss = float(data["hole"]) / 4.5
	coil_r = 0.22 + 0.62 * big
	collision_layer = 0
	collision_mask = 1
	floor_snap_length = 1.6
	floor_max_angle = deg_to_rad(55.0)
	var cs := CollisionShape3D.new()
	var sp := SphereShape3D.new()
	sp.radius = 0.48 * big
	cs.shape = sp
	cs.position.y = 0.52 * big
	add_child(cs)
	rig = CobraRig.new()
	rig.kind = kind
	rig.size = big
	rig.length = data["length"]
	rig.count = data["bones"]
	neck_n = clampi(roundi(3.1 * (rig.count - 1) / rig.length), 8, 18)
	rig.neck_bones = neck_n
	rig.tail_pivot = clampi(neck_n + 4, 17, 20)
	rig.girth = Cobras.girth(kind)
	add_child(rig)
	grip = Node3D.new()
	grip.top_level = true
	add_child(grip)
	for k: String in data["skills"]:  # a primeira skill ja quase pronta, a outra daqui a pouco
		ready_at[k] = 1.2 if k == data["first"] else 5.0
	aim = facing
	hole = position
	_gaze = forward()
	gaze = _gaze
	_surge()


func forward() -> Vector3:
	return Vector3(sin(facing), 0, cos(facing))


func aim_dir() -> Vector3:
	return Vector3(sin(aim), 0, cos(aim))


func fighting() -> bool:
	return mode not in [Mode.SURGE, Mode.FOLLOW, Mode.HUNT, Mode.LEAVE]


func _enter(m: Mode) -> void:
	chase_t = 0.0
	chase_d = INF
	mode = m
	mt = 0.0
	step = 0
	struck.clear()
	quick = 9.0
	jaw_to = 0.0


func _physics_process(delta: float) -> void:
	t += delta
	mt += delta
	pause -= delta
	for k: String in ready_at:
		ready_at[k] = maxf(ready_at[k] - delta, 0.0)
	if mode not in [Mode.SURGE, Mode.LEAVE]:
		life -= delta
		if (life <= 0.0 or bye or player.is_dead()) and not fighting():
			_leave()
	match mode:
		Mode.SURGE:
			_surge_step(delta)
		Mode.FOLLOW:
			_follow_step(delta)
		Mode.HUNT:
			_hunt_step(delta)
		Mode.BITE:
			_bite_step(delta)
		Mode.SLAM:
			_slam_step(delta)
		Mode.TAIL:
			_tail_step(delta)
		Mode.CRUSH:
			_crush_step(delta)
		Mode.ROLL:
			_roll_step(delta)
		Mode.LEAVE:
			_leave_step(delta)
		_:
			_own_step(delta)
	if is_queued_for_deletion():
		return
	_pose(delta)
	if mode not in [Mode.SURGE, Mode.LEAVE]:
		_shove(delta)


## Golpes que so uma cobra tem.
func _own_step(_delta: float) -> void:
	_rest(0.1)


## Volta para a terra assim que terminar o golpe.
func dismiss() -> void:
	bye = true


# ------------------------------------------------------------------ corpo

func _pose(delta: float) -> void:
	var k := 1.0 - exp(-quick * delta)
	_off = _off.lerp(off, k)
	_gaze = _gaze.lerp(gaze, k)
	if _gaze.length() < 0.05:
		_gaze = gaze
	_gaze = _gaze.normalized()
	rig.jaw = lerpf(rig.jaw, jaw_to, 1.0 - exp(-(26.0 if jaw_to > rig.jaw else 14.0) * delta))
	var f := aim_dir()
	var s := Vector3.UP.cross(f)
	# a cabeca balanca de leve, como quem mede a distancia
	var sway := s * sin(t * 1.9) * 0.13 + Vector3.UP * sin(t * 1.3) * 0.05
	rig.neck_at = global_position + Vector3.UP * lift + (f * _off.z + s * _off.x + Vector3.UP * _off.y + sway * rig.neck) * big
	if _neck_abs != Vector3.INF:
		rig.neck_at = rig.neck_at.lerp(_neck_abs, clampf(mt * 6.0, 0.0, 1.0)) if mode != Mode.CRUSH else _neck_abs
	rig.look = _gaze
	# lingua: de tempos em tempos, quando nao esta mordendo
	var flick := fmod(t, 2.6)
	rig.tongue = move_toward(rig.tongue, 1.0 if flick < 0.55 and jaw_to < 0.2 and mode in [Mode.FOLLOW, Mode.HUNT] else 0.0, delta * 9.0)
	rig.advance(delta)


## Anda pelo chao, virando aos poucos e serpenteando.
func _crawl(dir: Vector3, spd: float, delta: float, turn_k := 1.0) -> void:
	if dir.length() > 0.05 and spd > 0.05:
		var want := atan2(dir.x, dir.z)
		var d := wrapf(want - facing, -PI, PI)
		facing += clampf(d, -1.0, 1.0) * minf(float(data["turn"]) * turn_k * delta * (1.4 if absf(d) > 1.0 else 1.0), absf(d))
	facing = wrapf(facing, -PI, PI)
	if speed > 0.5 and _edge():
		speed = 0.0  # beirada: para e vira no lugar (se ficar presa, _rejoin resolve)
	else:
		speed = move_toward(speed, spd, 26.0 * delta)
	_drive(forward() * speed, delta)


## Um barranco logo a frente, sem que o alvo esteja la embaixo.
func _edge() -> bool:
	var there: Vector3 = foe.global_position if is_instance_valid(foe) else player.global_position
	if there.y < global_position.y - 1.5 or not is_on_floor():
		return false
	var ahead := global_position + forward() * (0.6 + speed * 0.08)
	return Ground.y(self, ahead, -99.0) < global_position.y - 2.0


func _drive(v: Vector3, delta: float) -> void:
	var before := global_position
	fall = 0.0 if is_on_floor() else fall - GRAVITY * delta
	velocity = Vector3(v.x, fall, v.z)
	move_and_slide()
	lift = move_toward(lift, 0.0, 3.2 * delta)
	var moved := Vector2(global_position.x - before.x, global_position.z - before.z).length()
	phase += moved * TAU / (float(data["wave"][1]) * big)
	side_step = lerpf(side_step, clampf(speed / 5.0, 0.0, 1.0) * float(data["wave"][0]) * big if mode in [Mode.FOLLOW, Mode.HUNT] else 0.0, 1.0 - exp(-4.0 * delta))
	rig.pulse = move_toward(rig.pulse, clampf(moved / delta / 8.0, 0.0, 0.7), 3.0 * delta)
	_trail()


func _trail() -> void:
	var s := Vector3.UP.cross(forward())
	rig.lead(global_position + Vector3.UP * lift + s * sin(phase) * side_step, s, global_position.y)


## O corpo grosso empurra quem esta no caminho (sem prender o samurai).
func _shove(delta: float) -> void:
	for e: Node3D in _foes(9999.0, true):
		if e is Enemy and e.push.length() < 1.0 and e.state != Enemy.State.CYCLONE and not (e == foe and mode == Mode.CRUSH):
			var n := rig.near(e.global_position, 2)
			var chin := e.global_position - global_position
			if n[0] < 0.32:
				e.push = (n[1] as Vector3) * 3.2
			elif _flat(chin) < 0.95 * big and absf(chin.y) < 1.0 and mode in [Mode.FOLLOW, Mode.HUNT]:
				chin.y = 0.0  # embaixo do queixo dela
				e.push = (chin.normalized() if chin.length() > 0.1 else aim_dir()) * 2.6
	if player.state in Player.RIDING or player.is_dead():
		return
	var n := rig.near(player.global_position, 2, rig.count - 4)
	if n[0] < 0.30 and player.global_position.y - rig.body[n[2]].y < 0.35:
		player.move_and_collide((n[1] as Vector3) * minf(0.30 - float(n[0]), 2.6 * delta))


# ------------------------------------------------------------------ alvos

static func fair(e: Variant) -> bool:
	if not is_instance_valid(e) or e.is_dead():
		return false
	if e is Enemy:
		return e.is_fighting() and not e.sparring and e.drill == "" and e.state not in [Enemy.State.YIELD, Enemy.State.SPAWN] and not e.lying
	return e is Beast and e.hostile()


## Quem ela pode atacar, ate reach metros do samurai (ou dela).
func _foes(reach: float, any := false) -> Array:
	return player.targets.filter(func(e: Variant) -> bool:
		if not fair(e):
			return false
		if any:
			return true
		return _flat(e.global_position - player.global_position) < reach and absf(e.global_position.y - global_position.y) < 9.0)


static func _flat(v: Vector3) -> float:
	return Vector2(v.x, v.z).length()


func _pick_foe() -> Node3D:
	var best: Node3D = null
	var bd := 1e9
	for e: Node3D in _foes(SEE):
		var d := _flat(e.global_position - global_position) + _flat(e.global_position - player.global_position) * 0.6
		if e == foe:
			d -= 2.0  # nao fica trocando
		if d < bd:
			bd = d
			best = e
	return best


## Espaco livre em volta de um ponto (as paredes mandam no raio dos golpes).
func _room(c: Vector3, want: float) -> float:
	var space := get_world_3d().direct_space_state
	var o := c + Vector3.UP * 0.9
	var r := want
	for i in 10:
		var d := Vector3(cos(TAU * i / 10.0), 0, sin(TAU * i / 10.0))
		var q := PhysicsRayQueryParameters3D.create(o, o + d * want, 1)
		var h := space.intersect_ray(q)
		if not h.is_empty():
			r = minf(r, _flat((h["position"] as Vector3) - c))
	return r


## Dano numa vitima. fling = joga longe com esta velocidade.
func _hurt(e: Node3D, dir: Vector3, power: float, fling := Vector3.ZERO) -> void:
	var before: float = e.hp if e.get("hp") != null else 0.0
	var thrown := false
	if fling != Vector3.ZERO and e.has_method("cyclone_capture"):
		thrown = e.cyclone_capture(self, 0.0, 0.0)
	if thrown:
		e.cyclone_damage(power * Enemy.DAMAGE_PER_POWER)
		e.cyclone_release(fling)
	else:
		e.hit(dir, power)
	var after: float = e.hp if e.get("hp") != null else 0.0
	dealt += maxf(before - after, 0.0)
	var at := e.global_position + Vector3.UP * 1.1
	_fx("spark", at, Color(1.0, 0.86, 0.5), 1.5 + power * 0.4)
	landed.emit(e, power)


func _fx(what: String, at: Vector3, col: Color, size: float) -> void:
	if not hush:
		FxBurst.spawn(get_parent(), what, at, col, size)


func _dust(at: Vector3, size: float) -> void:
	_fx("dust", Vector3(at.x, at.y + 0.1, at.z), Color(0.42, 0.37, 0.3, 0.55), size)


## Pancada no chao: acerta todos em volta.
func _quake(at: Vector3, radius: float, power: float, up: float) -> void:
	_dust(at, radius * 0.6)
	_dust(at, radius * 0.4)
	shook.emit(1.5)
	sounded.emit("slam", at, 2.0, 0.8)
	for e: Node3D in _foes(9999.0, true):
		var d: Vector3 = e.global_position - at
		if _flat(d) < radius + 0.3 and absf(d.y) < 2.0 and not struck.has(e):
			struck[e] = true
			d.y = 0.0
			var dir := d.normalized() if d.length() > 0.1 else aim_dir()
			_hurt(e, dir, power, dir * 4.0 + Vector3.UP * up)


# ------------------------------------------------------------------ chegada e partida

func _surge() -> void:
	mode = Mode.SURGE
	rig.neck = 0.0
	rig.settle = false
	var s := Vector3.UP.cross(forward())
	for i in 100:  # o corpo inteiro espera debaixo da terra
		rig.lead(hole + Vector3.DOWN * (14.0 - i * 0.125) * big, s)
	from = hole + Vector3.DOWN * 1.6 * big
	rig.lead(from, s)
	rig.neck_bones = roundi(neck_n * 0.55)
	Terra.open(get_parent(), hole, 2.2, data["hole"])


func _surge_step(delta: float) -> void:
	var s := Vector3.UP.cross(forward())
	var f := forward()
	match step:
		0:  # o chao estufa e treme
			shook.emit(4.0 * delta)
			if mt > 0.34:
				step = 1
				mt = 0.0
				shook.emit(2.2)
				sounded.emit("cobra_surge", hole, 0.0, data["voice"])
				Terra.smoke(get_parent(), hole + Vector3.UP * 0.5, Color(0.50, 0.42, 0.33), roundi(34 * fuss), 3.0 * fuss)
				_dust(hole, 1.6 * fuss)
				Terra.rocks(get_parent(), hole + Vector3.UP * 0.3, roundi(34 * sqrt(fuss)), 9.5 * sqrt(fuss), fuss)
		1:  # sobe de uma vez, reta, furando o chao
			var k := ease(clampf(mt / 0.42, 0.0, 1.0), 0.35)
			rig.lead(from.lerp(hole + Vector3.UP * 2.3 * big, k), s)
			rig.neck = smoothstep(0.35, 1.0, k)
			rig.pulse = 1.0
			off = Vector3(0, 3.1, 0.15)
			_off = off
			gaze = (f + Vector3.DOWN * 0.12).normalized()
			_gaze = _gaze.lerp(gaze, 0.3)
			if k > 0.6:
				jaw_to = 1.0
			if mt > 0.5 and struck.is_empty():
				struck[self] = true
				sounded.emit("cobra_rugido", rig.head.origin, 2.0, data["voice"])
				called.emit("Invocação — " + data["name"])
			if mt > 0.42:
				# urra la de cima, varrendo com a cabeca
				var w := clampf((mt - 0.42) / 0.85, 0.0, 1.0)
				gaze = (f.rotated(Vector3.UP, sin(w * TAU) * 0.6) + Vector3.DOWN * 0.18).normalized()
				off = Vector3(sin(w * TAU) * 0.35, 3.1 - 0.35 * sin(w * PI), 0.35)
				shook.emit(2.2 * delta)
			if mt > 1.25:
				step = 2
				mt = 0.0
				path = Curve3D.new()
				path.add_point(hole + Vector3.UP * 2.3 * big, Vector3.ZERO, (Vector3.UP * 1.2 + f * 0.3) * big)
				var to := hole + f * 4.3 * big
				to.y = Ground.y(self, to, hole.y)
				path.add_point(to, (-f * 1.7 + Vector3.UP * 0.35) * big, Vector3.ZERO)
				path_d = 0.0
				jaw_to = 0.2
		2:  # mergulha para a frente e o corpo sai do buraco atras dela
			path_d += 11.0 * big * delta
			var full := path.get_baked_length()
			var p := path.sample_baked(minf(path_d, full))
			rig.lead(p, s, lerpf(hole.y, path.get_point_position(1).y, clampf(path_d / full, 0.0, 1.0)))
			# a cabeca sai da pose e entra no mergulho
			rig.neck = 1.0 - smoothstep(0.0, 0.42, mt)
			rig.pulse = 0.8
			gaze = (f + Vector3.DOWN * 0.45).normalized()
			if path_d >= full:
				global_position = p + Vector3.UP * 0.05
				lift = 0.0
				speed = 7.0
				_dust(p, 0.9)
				shook.emit(0.8)
				rig.neck_bones = neck_n
				_off = Vector3(0, 0.6, -0.3)
				_enter(Mode.FOLLOW)
				crawl_out = rig.length * 0.72
				rig.settle = true
				pause = 0.0


func _leave() -> void:
	_enter(Mode.LEAVE)
	_neck_abs = Vector3.INF
	rig.settle = false
	var f := forward()
	var a := global_position
	hole = a + f * 3.9 * big
	hole.y = Ground.y(self, hole, a.y)
	path = Curve3D.new()
	path.add_point(a, Vector3.ZERO, f * 1.3 * big)
	path.add_point(a + (f * 2.1 + Vector3.UP * 2.4) * big, (-f * 1.0 - Vector3.UP * 0.4) * big, f * 1.1 * big)
	path.add_point(hole + Vector3.DOWN * 0.4, Vector3.UP * 1.7 * big, Vector3.DOWN)
	path.add_point(hole + Vector3.DOWN * 15.0 * big, Vector3.UP, Vector3.ZERO)
	path_d = 0.0
	Terra.open(get_parent(), hole, 1.9, data["hole"])
	called.emit(data["name"] + " volta para a terra")
	sounded.emit("cobra_surge", hole, -5.0, 1.15)


## Mergulha de volta e o corpo todo some no buraco.
func _leave_step(delta: float) -> void:
	rig.neck = move_toward(rig.neck, 0.0, 4.0 * delta)
	rig.tail_k = move_toward(rig.tail_k, 0.0, 4.0 * delta)
	rig.pulse = 0.6
	if mt < 0.25:
		return
	path_d += minf(6.0 + (mt - 0.25) * 24.0, 19.0) * delta
	rig.lead(path.sample_baked(minf(path_d, path.get_baked_length())), Vector3.UP.cross(forward()))
	if step == 0 and path_d > 4.2 * big:
		step = 1
		_dust(hole, 1.2 * fuss)
		Terra.rocks(get_parent(), hole + Vector3.UP * 0.2, roundi(18 * sqrt(fuss)), 6.5 * sqrt(fuss), fuss)
		shook.emit(1.0)
	if path_d >= path.get_baked_length():
		Terra.smoke(get_parent(), hole + Vector3.UP * 0.4, Color(0.50, 0.42, 0.33), roundi(22 * fuss), 2.2 * fuss)
		_drop_all()
		gone.emit()
		queue_free()


func _drop_all() -> void:
	if held and is_instance_valid(foe) and foe.has_method("cyclone_release"):
		foe.cyclone_release(Vector3.UP * 2.0)
	held = false
	if is_instance_valid(whirl):
		whirl.queue_free()


func _exit_tree() -> void:
	_drop_all()


## Ficou para tras (outro andar, rio, porta estreita): some e volta junto dele.
func _rejoin() -> void:
	var spot := Invocador.spot(player)
	if spot.is_empty():
		return
	Terra.smoke(get_parent(), global_position + Vector3.UP * 0.6, Color(0.50, 0.42, 0.33), roundi(22 * fuss), 2.2 * fuss)
	hole = spot["at"]
	facing = spot["face"]
	aim = facing
	global_position = hole
	rig.clear()
	_enter(Mode.SURGE)
	_surge()


# ------------------------------------------------------------------ andar

func _go(to: Vector3, spd: float, delta: float, turn_k := 1.0) -> void:
	var goal := to
	if nav:
		steer_t -= delta
		if steer_t <= 0.0:
			steer_t = 0.25
			steer_to = nav.next_point(global_position, to)
		goal = steer_to
	var d := goal - global_position
	d.y = 0.0
	var was := global_position
	# em curva fechada anda mais devagar
	var turn := absf(wrapf(atan2(d.x, d.z) - facing, -PI, PI))
	spd *= lerpf(1.0, 0.55, clampf((turn - 0.5) / 1.5, 0.0, 1.0))
	if turn > 0.25:  # a curva tem que passar pelo ponto; rapida demais, ficaria girando em volta dele
		spd = minf(spd, maxf(float(data["turn"]) * turn_k * d.length() / (2.0 * sin(minf(turn, PI / 2.0))), 1.6))
	_crawl(d, spd, delta, turn_k)
	stuck_t = stuck_t + delta if _flat(global_position - was) < spd * delta * 0.15 else maxf(stuck_t - delta * 2.0, 0.0)


## Saindo da terra: nao para enquanto o corpo ainda esta no buraco. Se o alvo ja
## esta perto, da a volta nele.
func _slip_out(at: Vector3, delta: float) -> void:
	var to := at - global_position
	to.y = 0.0
	var goal := at
	if to.length() < 5.5 * big:
		var turn := Vector3.UP.cross(to.normalized())
		goal = global_position + turn * (4.0 if turn.dot(forward()) >= 0.0 else -4.0) + to * 0.25
	var was := global_position
	_go(goal, 11.0, delta, 1.7)
	crawl_out -= maxf(_flat(global_position - was), 3.0 * delta)
	aim = lerp_angle(aim, facing, 1.0 - exp(-7.0 * delta))
	off = Vector3(0, 1.1, -0.35)
	gaze = (forward() + Vector3.DOWN * 0.06).normalized()


func _alert_pose(at: Vector3) -> void:
	# alvo colado nela: recolhe mais o pescoco, para olha-lo de frente
	var near_k := 1.0 - clampf(_flat(at - global_position) / (2.6 * big), 0.0, 1.0)
	off = Vector3(0, 2.0 + 0.25 * near_k, -0.95 - 0.55 * near_k)
	gaze = _look_at(at)


## Olha para o alvo sem dobrar o pescoco para tras: a frente e sempre a da mira.
func _look_at(at: Vector3) -> Vector3:
	var h := rig.head.origin
	var ahead := maxf((at - h).dot(aim_dir()), 2.0)
	return (aim_dir() * ahead + Vector3.UP * clampf(at.y + 1.0 - h.y, -ahead * 0.75, ahead * 0.5)).normalized()


func _turn_aim(at: Vector3, delta: float, rate := 9.0) -> void:
	var d := at - global_position
	var want := clampf(wrapf(atan2(d.x, d.z) - facing, -PI, PI), -1.45, 1.45)
	aim = lerp_angle(aim, facing + want, 1.0 - exp(-rate * delta))


func _follow_step(delta: float) -> void:
	# andando, o pescoco acompanha a onda do corpo; parada, ele se ergue
	rig.neck = move_toward(rig.neck, 0.35 if speed > 1.2 or crawl_out > 0.0 else 1.0, 2.2 * delta)
	rig.tail_k = move_toward(rig.tail_k, 0.0, 4.0 * delta)
	foe = _pick_foe()
	if foe:
		_enter(Mode.HUNT)
		return
	var to := player.global_position - global_position
	var d := _flat(to)
	apart_t = apart_t + delta if absf(to.y) > 2.4 and player.is_on_floor() else 0.0  # embaixo do cais, noutro andar
	if d > LOST or absf(to.y) > 9.0 or stuck_t > 2.5 or apart_t > 3.0:
		stuck_t = 0.0
		apart_t = 0.0
		_rejoin()
		return
	if crawl_out > 0.0:
		_slip_out(player.global_position, delta)
	elif d > 5.0 * big or (d > 3.6 * big and speed > 1.0):
		idle_t = 0.0
		_go(player.global_position, clampf(d * 1.15, 2.5, float(data["speed"])), delta)
		aim = lerp_angle(aim, facing, 1.0 - exp(-7.0 * delta))
		off = Vector3(0, 0.98, -0.25)
		gaze = (forward() + Vector3.DOWN * 0.06).normalized()
	else:
		idle_t += delta
		_crawl(Vector3.ZERO, 0.0, delta)
		# parada: cabeca alta, vigia para onde ele olha e as vezes confere o dono
		var look := player.global_position + player.forward() * 9.0
		if fmod(idle_t, 7.0) > 5.2:
			look = player.global_position
		_turn_aim(look, delta, 2.2)
		_alert_pose(look)
		quick = 3.0


# ------------------------------------------------------------------ luta

func _hunt_step(delta: float) -> void:
	rig.neck = move_toward(rig.neck, 0.5 if speed > 2.0 or crawl_out > 0.0 else 1.0, 4.0 * delta)
	rig.tail_k = move_toward(rig.tail_k, 0.0, 5.0 * delta)
	quick = 9.0
	if not fair(foe) or fmod(t, 0.5) < delta:
		foe = _pick_foe()
	if foe == null:
		_enter(Mode.FOLLOW)
		return
	var to := foe.global_position - global_position
	var d := _flat(to)
	if d < chase_d - 0.4:  # chegou mais perto; um golpe tambem zera a conta (_enter)
		chase_t = 0.0
		chase_d = d
	else:
		chase_t += delta
	if d > LOST or stuck_t > 2.0 or chase_t > 4.0:
		stuck_t = 0.0
		chase_t = 0.0
		chase_d = INF
		_rejoin()
		return
	_turn_aim(foe.global_position, delta)
	_alert_pose(foe.global_position)
	if crawl_out > 0.0:
		_slip_out(foe.global_position, delta)
		return
	var ahead := absf(wrapf(atan2(to.x, to.z) - facing, -PI, PI)) < 1.5
	if pause <= 0.0:
		var next := _choose(d, ahead)
		if next != "":
			_strike(next)
			return
	if d > 4.0 * big or not ahead:
		_go(foe.global_position, float(data["speed"]) * clampf(d / 5.0, 0.55, 1.0), delta)
		if d > 7.5 * big:
			off = Vector3(0, 1.1, -0.35)
	else:
		_crawl(Vector3.ZERO, 0.0, delta)


## Que golpe cabe agora ("" = continua chegando perto).
func _choose(d: float, ahead: bool) -> String:
	var skills: Dictionary = data["skills"]
	var crowd := _foes(9999.0, true).filter(func(e: Node3D) -> bool: return _flat(e.global_position - foe.global_position) < 5.0).size()
	if skills.has("rolo") and ready_at["rolo"] <= 0.0 and d < 6.0 * big and (crowd >= 3 or (crowd == 2 and ready_at["abraco"] > 0.0) or chain >= 5) and _room(foe.global_position, 3.6 * big) > 2.5 * big:
		return "rolo"
	if skills.has("abraco") and ready_at["abraco"] <= 0.0 and d < 6.0 * big and ahead and _huggable(foe) and _room(foe.global_position, 2.0 * big) > coil_r + 0.72 * big:
		return "abraco"
	# alguem do lado da cauda: varre com ela
	for e: Node3D in _foes(9999.0, true):
		var pv := rig.body[rig.tail_pivot]
		var away := _flat(e.global_position - pv)
		if away < 4.0 * big and away > 0.7 * big and _flat(e.global_position - global_position) > 3.6 * big and absf(e.global_position.y - pv.y) < 1.5 and _room(pv + Vector3.DOWN * 0.4, 4.0 * big) > 2.6 * big:
			foe = e
			return "cauda"
	if d < BITE_REACH * big and ahead:
		return data["combo"][chain % (data["combo"] as Array).size()]
	return ""


static func _huggable(e: Node3D) -> bool:
	return e is Enemy and not e is Spider and e.state not in [Enemy.State.CYCLONE, Enemy.State.BLINK, Enemy.State.LEAP, Enemy.State.SCARE]


func _strike(what: String) -> void:
	used[what] = int(used.get(what, 0)) + 1
	chain += 1
	speed = 0.0
	from = global_position
	match what:
		"bote":
			_enter(Mode.BITE)
		"marreta":
			_enter(Mode.SLAM)
		"cauda":
			_enter(Mode.TAIL)
			var pv := rig.body[rig.tail_pivot]
			var back := rig.body[rig.tail_pivot + 1] - rig.body[rig.tail_pivot - 1]
			var to := foe.global_position - pv
			var a := wrapf(atan2(to.x, to.z) - atan2(back.x, back.z), -PI, PI)
			spin = signf(a) if absf(a) > 0.05 else 1.0
			angle = clampf(absf(a) + 0.7, 1.0, 2.7)
		"abraco":
			_enter(Mode.CRUSH)
			ready_at["abraco"] = data["skills"]["abraco"]
			called.emit("%s — %s" % [data["name"], Cobras.SKILL_NAMES[what]])
			sounded.emit("cobra_rugido", rig.head.origin, -3.0, 1.25)
			_fx("glint", rig.head.origin + aim_dir() * 0.6, Color(1.0, 0.8, 0.3), 2.6)
		"rolo":
			_enter(Mode.ROLL)
			ready_at["rolo"] = data["skills"]["rolo"]
			called.emit("%s — %s" % [data["name"], Cobras.SKILL_NAMES[what]])
			sounded.emit("cobra_rugido", rig.head.origin, -2.0, 0.95)


func _rest(secs: float) -> void:
	_neck_abs = Vector3.INF
	rig.squeeze = 0.0
	rig.coil = 0
	rig.settle = true
	rig.fat.fill(1.0)
	rig.neck_bones = neck_n
	pause = secs
	_enter(Mode.HUNT)


func _still(delta: float) -> void:
	_drive(Vector3.ZERO, delta)


## Bote: recolhe o pescoco num S, abre a boca e dispara.
func _bite_step(delta: float) -> void:
	rig.neck = move_toward(rig.neck, 1.0, 8.0 * delta)
	var at := foe.global_position if is_instance_valid(foe) else global_position + aim_dir() * 3.0
	if step == 0:
		_turn_aim(at, delta, 14.0)
		quick = 13.0
		off = Vector3(0, 2.05, -1.65)
		gaze = _look_at(at)
		rig.pulse = 0.8
		_still(delta)
		if mt > BITE_WIND * 0.45 and struck.is_empty():
			struck[self] = true
			jaw_to = 1.0
			_fx("glint", rig.head.origin + _gaze * 0.9, Color(1.0, 0.85, 0.4), 1.8)
			sounded.emit("cobra_bote", rig.head.origin, 0.0, data["voice"])
		if mt >= BITE_WIND:
			step = 1
			mt = 0.0
			struck.clear()
			var d := _flat(at - global_position)
			speed = clampf(d - 0.9 * big, 0.0, BITE_REACH * big) / BITE_HIT
	elif step == 1:
		quick = 34.0
		var d := (at - global_position).dot(aim_dir())
		off = Vector3(0, clampf((at.y - global_position.y + 0.95) / big, 0.35, 1.9), clampf(d / big - 0.95, -1.5, -0.12))
		if d < 1.05 * big:  # a boca ja chegou nele
			speed = 0.0
		gaze = (aim_dir() + Vector3.DOWN * 0.05).normalized()
		_drive(aim_dir() * speed, delta)
		_bite_hits(1.35 * big, 1.7)
		if mt >= BITE_HIT + 0.05:
			step = 2
			mt = 0.0
			speed = 0.0
			jaw_to = 0.0
			facing = lerp_angle(facing, aim, 0.7)
			sounded.emit("cobra_morde", rig.mouth_at(), 0.0 if struck.size() > 0 else -7.0, data["voice"])
			if struck.size() > 0:
				shook.emit(0.9)
	else:
		_still(delta)
		if mt < 0.10:
			_bite_hits(1.25 * big, 1.7)
		# sacode a presa e recolhe
		off = Vector3(sin(mt * 34.0) * 0.28 * float(struck.size() > 0) * (1.0 - clampf(mt / 0.25, 0.0, 1.0)), 1.1, -0.4)
		if mt > 0.30:
			_rest(0.14 if chain % 3 != 0 else 0.5)


func _bite_hits(reach: float, power: float) -> void:
	var m := rig.mouth_at()
	for e: Node3D in _foes(9999.0, true):
		if struck.has(e):
			continue
		var c := e.global_position + Vector3.UP * 0.95
		if c.distance_to(m) < reach or c.distance_to(rig.head.origin) < reach * 0.8:
			struck[e] = true
			_hurt(e, aim_dir(), power)


## Marreta: ergue o corpo o mais alto que da e desce a cabeca no chao.
func _slam_step(delta: float) -> void:
	rig.neck = move_toward(rig.neck, 1.0, 8.0 * delta)
	var at := foe.global_position if is_instance_valid(foe) else global_position + aim_dir() * 2.0
	if step == 0:
		_turn_aim(at, delta, 12.0)
		quick = 10.0
		off = Vector3(0, 3.35, -1.75)
		gaze = (aim_dir() + Vector3.DOWN * 0.35).normalized()
		jaw_to = 0.7
		rig.pulse = 1.0
		var d := _flat(at - global_position)  # chega junto enquanto sobe
		_drive(aim_dir() * clampf((d - 1.5 * big) * 4.0, 0.0, 9.0), delta)
		if mt > SLAM_WIND * 0.6 and struck.is_empty():
			struck[self] = true
			_fx("glint", rig.head.origin + _gaze * 0.9, Color(1.0, 0.45, 0.25), 2.4)
			sounded.emit("cobra_bote", rig.head.origin, 1.0, 0.72)
		if mt >= SLAM_WIND:
			step = 1
			mt = 0.0
			struck.clear()
	elif step == 1:
		quick = 30.0
		off = Vector3(0, 0.34, -0.05)
		gaze = (aim_dir() + Vector3.DOWN * 0.55).normalized()
		_still(delta)
		if mt >= SLAM_HIT:
			step = 2
			mt = 0.0
			jaw_to = 0.0
			_quake(global_position + aim_dir() * 0.8 * big, SLAM_RADIUS * big, 2.4, 5.0)
	else:
		_still(delta)
		off = Vector3(0, 0.40, -0.10)
		if mt > 0.22:
			quick = 7.0
			off = Vector3(0, 1.6, -0.9)
		if mt > 0.55:
			_rest(0.55)


## Chicote: a metade de tras do corpo levanta e varre um arco.
func _tail_step(delta: float) -> void:
	_still(delta)
	var at := foe.global_position if is_instance_valid(foe) else global_position
	_turn_aim(at, delta, 5.0)
	_alert_pose(at)
	if step == 0:  # arma para o lado contrario
		rig.tail_k = move_toward(rig.tail_k, 1.0, 5.0 * delta)
		rig.tail_angle = lerpf(rig.tail_angle, -spin * 0.7, 1.0 - exp(-9.0 * delta))
		rig.tail_lift = lerpf(rig.tail_lift, 0.75 * big, 1.0 - exp(-9.0 * delta))
		rig.pulse = 0.8
		if mt > 0.34:
			step = 1
			mt = 0.0
			sounded.emit("cobra_chicote", rig.body[28], 0.0, data["voice"])
	elif step == 1:
		var k := clampf(mt / 0.26, 0.0, 1.0)
		rig.tail_angle = lerpf(-spin * 0.7, spin * angle, ease(k, 0.75))
		rig.tail_lift = lerpf(0.75, 0.35, k) * big
		for e: Node3D in _foes(9999.0, true):
			if struck.has(e):
				continue
			var n := rig.near(e.global_position, rig.tail_pivot + 1)
			if n[0] < 0.55:
				struck[e] = true
				var back := (rig.body[rig.count - 1] - rig.body[rig.tail_pivot]).normalized()
				var push := (Vector3.UP.cross(back) * spin + back * 0.5).normalized()
				_hurt(e, push, 1.5, push * 7.0 + Vector3.UP * 4.0)
				shook.emit(0.9)
		if k >= 1.0:
			step = 2
			mt = 0.0
			_dust(rig.body[31], 0.8)
	else:
		rig.tail_lift = lerpf(rig.tail_lift, 0.0, 1.0 - exp(-8.0 * delta))
		if mt > 0.12:
			rig.tail_angle = lerpf(rig.tail_angle, 0.0, 1.0 - exp(-4.5 * delta))
		if mt > 0.5:
			_rest(0.25)


## Um passo de circulo em volta de center, no chao dele.
func _orbit(spd: float, r: float, delta: float) -> void:
	ring = r
	angle += spin * spd / maxf(r, 0.6) * delta
	var p := center + Vector3(cos(angle), 0, sin(angle)) * r
	p.y = center.y
	global_position = p
	var tan := Vector3(-sin(angle), 0, cos(angle)) * spin
	facing = atan2(tan.x, tan.z)
	rig.lead(p + Vector3.UP * lift, Vector3.UP.cross(tan), p.y)


func _start_orbit(c: Vector3) -> void:
	center = c
	var d := global_position - c
	angle = atan2(d.z, d.x)
	ring = maxf(_flat(d), 0.7)
	# gira para o lado em que ja vinha
	spin = 1.0 if Vector3(-sin(angle), 0, cos(angle)).dot(forward()) >= 0.0 else -1.0
	side_step = 0.0


## Abraco Esmagador: corre ate a presa, da voltas nela, ergue do chao e aperta.
func _crush_step(delta: float) -> void:
	var alive: bool = is_instance_valid(foe) and not foe.is_dead()
	match step:
		0:  # avanca
			rig.neck = move_toward(rig.neck, 0.35, 5.0 * delta)
			jaw_to = 1.0
			if not alive or mt > 0.9 or not _huggable(foe):
				_rest(0.1)
				return
			lift = 0.0
			var to := foe.global_position - global_position
			off = Vector3(0, 0.8, 0.0)
			gaze = to.normalized() if to.length() > 0.1 else forward()
			facing = lerp_angle(facing, atan2(to.x, to.z), 1.0 - exp(-12.0 * delta))
			aim = facing
			if _flat(to) > coil_r + 0.6:
				speed = minf(14.0, (_flat(to) - coil_r) / delta)
				_drive(forward() * speed, delta)
			else:
				step = 1
				mt = 0.0
				_start_orbit(foe.global_position)
				var away := (-player.cam_basis.z).rotated(Vector3.UP, 0.55)
				wrap_full = COIL_TURNS * TAU + fposmod((atan2(away.z, away.x) - angle) * spin - COIL_TURNS * TAU, TAU)
				grip.global_position = center
				held = foe.seize(grip)
				if not held:
					foe.stagger(2.6)  # chefe: grande demais para erguer, mas nao sai do lugar
				rig.squeeze_run = rig.travelled()
				rig.squeeze_at = center
				rig.coil = roundi(TAU * coil_r / rig.gap)
				rig.coil_floor = center.y
				rig.settle = false
				sounded.emit("cobra_aperta", center, -2.0, 1.2)
				_hurt_held(8.0)
		1:  # enrola
			rig.neck = move_toward(rig.neck, 0.0, 8.0 * delta)
			rig.pulse = 1.0
			var full := wrap_full
			var done := mt * 17.0 / coil_r
			_orbit(17.0, lerpf(ring, coil_r, 1.0 - exp(-14.0 * delta)), delta)
			grip.global_position = center + Vector3.UP * _perch() * smoothstep(0.0, 1.0, done / full)
			if done >= full:
				step = 2
				mt = 0.0
				rig.neck_bones = roundi(neck_n * 0.55)
				speed = 0.0
		2:  # aperta
			rig.neck = move_toward(rig.neck, 1.0, 5.0 * delta)
			var top := center + Vector3.UP * (_perch() + 0.8 + 1.25 * big)
			var d := Vector3(cos(angle), 0, sin(angle))
			_neck_abs = rig.neck_at.lerp(top + d * 1.55 * big, 1.0 - exp(-9.0 * delta))
			gaze = (grip.global_position + Vector3.UP * 1.5 - _neck_abs).normalized()
			quick = 12.0
			grip.global_position.y = lerpf(grip.global_position.y, center.y + _perch(), 1.0 - exp(-8.0 * delta))
			var k := fmod(mt, SQUEEZE_TIME) / SQUEEZE_TIME
			rig.squeeze = 0.24 * pow(sin(k * PI), 0.8)
			jaw_to = 0.55 + 0.45 * sin(k * PI)
			for i in range(8, 30):
				rig.fat[i] = 1.0 + 0.07 * sin(k * PI) * sin(i * 0.9 + mt * 9.0)
			var n := int(mt / SQUEEZE_TIME)
			if k > 0.35 and not struck.has(n) and n < SQUEEZES:
				struck[n] = true
				shook.emit(0.9)
				sounded.emit("cobra_aperta", center + Vector3.UP, 0.0, 1.0 + 0.08 * n)
				_fx("spark", grip.global_position + Vector3.UP * 1.1, Color(1.0, 0.5, 0.3), 1.8)
				if alive:
					_hurt_held(20.0)
			if mt >= SQUEEZES * SQUEEZE_TIME or (not alive and mt > 0.3):
				step = 3
				mt = 0.0
		3:  # o estalo
			var k := clampf(mt / 0.16, 0.0, 1.0)
			rig.squeeze = 0.34 * k
			jaw_to = 1.0
			if k >= 1.0:
				step = 4
				mt = 0.0
				struck.clear()
				sounded.emit("cobra_quebra", center + Vector3.UP, 3.0, 1.0)
				sounded.emit("cobra_rugido", rig.head.origin, -2.0, 1.1)
				shook.emit(2.0)
				_fx("spark", grip.global_position + Vector3.UP * 1.1, Color(1.0, 0.92, 0.7), 4.0)
				_fx("cut", grip.global_position + Vector3.UP * 1.1, Color(1.0, 0.7, 0.5), 2.2)
				_dust(center, 1.6)
				var out := -Vector3(cos(angle), 0, sin(angle))
				if alive:
					var before: float = foe.hp
					if held:
						foe.cyclone_damage(60.0)
						foe.cyclone_release(out * 5.0 + Vector3.UP * 8.5)
					else:
						foe.cyclone_pressure(60.0, 3.0, out)  # chefe: a guarda quebra
					dealt += maxf(before - foe.hp, 0.0)
					landed.emit(foe, 3.0)
				elif held and is_instance_valid(foe):
					foe.cyclone_release(out * 4.0 + Vector3.UP * 7.0)
				held = false
		4:  # solta e desce
			rig.squeeze = move_toward(rig.squeeze, 0.0, 2.2 * delta)
			rig.fat.fill(1.0)
			rig.pulse = 0.4
			if mt > 0.22:
				if _neck_abs != Vector3.INF:
					lift = maxf(rig.body[0].y - rig.radius(0) - center.y, 0.0)
					rig.coil = 0  # as voltas se soltam e caem
					rig.settle = true
					_neck_abs = Vector3.INF
					_off = Vector3(0, 1.5, 0.0)
					off = Vector3(0, 1.0, -0.3)
					rig.neck = 0.6
				rig.neck = move_toward(rig.neck, 0.0, 3.0 * delta)
				lift = move_toward(lift, 0.0, 2.6 * big * delta)
				_orbit(6.5, move_toward(ring, 2.1 * big, 2.2 * big * delta), delta)
				aim = facing
				gaze = forward()
			if lift <= 0.02 and mt > 0.4:
				rig.neck = 0.0
				speed = 5.0
				_rest(0.45)


## Altura em que a presa fica: o peito na beira da ultima volta, para ser vista.
func _perch() -> float:
	var top := 0.0
	for i in range(5, 24):
		top = maxf(top, rig.body[i].y + rig.radius(i) - center.y)
	return clampf(top - 0.85, 0.3, 3.0)


## Machuca a presa sem solta-la.
func _hurt_held(amount: float) -> void:
	var before: float = foe.hp
	if held:
		foe.cyclone_damage(amount)
	else:
		foe.cyclone_pressure(amount, 0.6, -aim_dir())
		if not foe.is_dead():
			foe.stagger(1.4)
	dealt += maxf(before - foe.hp, 0.0)
	landed.emit(foe, 1.0)


## Rolo Compressor: vira uma roda viva que cresce e atropela tudo.
func _roll_step(delta: float) -> void:
	rig.neck = move_toward(rig.neck, 0.0, 6.0 * delta)
	rig.pulse = 1.0
	if step == 0:
		var c := foe.global_position if is_instance_valid(foe) else global_position + forward() * 2.0 * big
		var to := c - global_position
		facing = lerp_angle(facing, atan2(to.x, to.z), 1.0 - exp(-12.0 * delta))
		if _flat(to) > 2.3 * big and mt < 0.45:
			_drive(forward() * 14.0, delta)
			return
		step = 1
		mt = 0.0
		_start_orbit(global_position + forward() * minf(_flat(to), 2.0 * big))
		center.y = global_position.y
		from = Vector3(_room(center, 4.1 * big) - 0.72 * big, 0, 0)  # raio que cabe aqui
		sounded.emit("cobra_rolo", center, 2.0, 1.0)
		if not hush:
			whirl = Terra.whirl(get_parent())
		return
	jaw_to = 0.5
	var wide := clampf(from.x, 1.25 * big, 2.9 * big)
	var r := lerpf(1.35 * big, wide, smoothstep(0.35, 1.5, mt))
	if mt > ROLL_TIME - 0.5:
		r = lerpf(wide, minf(wide, 2.4 * big), smoothstep(ROLL_TIME - 0.5, ROLL_TIME, mt))
	# a roda anda na direcao de quem sobrou
	var next: Node3D = null
	var bd := 1e9
	for e: Node3D in _foes(SEE):
		var k := _flat(e.global_position - center) + (7.0 if struck.has(e) else 0.0)  # primeiro quem ainda nao levou
		if k < bd:
			bd = k
			next = e
	if next:
		var go := next.global_position - center
		go.y = 0.0
		if go.length() > r * 0.6 and _room(center + go.normalized() * 0.6, wide + 0.8 * big) > wide + 0.6 * big:
			center += go.normalized() * minf(5.6 * smoothstep(0.1, 0.5, mt), go.length() / delta) * delta
			center.y = lerpf(center.y, Ground.y(self, center, center.y), 0.2)
	_orbit(lerpf(13.0, 25.0, clampf(mt / 0.6, 0.0, 1.0)), lerpf(ring, r, 1.0 - exp(-7.0 * delta)), delta)
	aim = facing
	gaze = forward()
	lift = 0.0
	shook.emit(2.4 * delta)
	if is_instance_valid(whirl):
		whirl.global_position = center
		whirl.scale = Vector3(ring + 0.1, big * (1.0 + 0.3 * sin(mt * 5.0)), ring + 0.1)
		var m: ShaderMaterial = whirl.material_override
		m.set_shader_parameter("time_k", mt * -spin)
		m.set_shader_parameter("fade", smoothstep(0.2, 0.6, mt) * (1.0 - smoothstep(ROLL_TIME - 0.3, ROLL_TIME, mt)))
	if fmod(mt, 0.16) < delta:
		_dust(rig.body[randi_range(4, 24)] + Vector3.DOWN * 0.45 * big, 0.8)
	for e: Node3D in _foes(9999.0, true):
		var d := e.global_position - center
		if _flat(d) > ring + 1.1 * big or absf(d.y) > 2.0 or mt - float(struck.get(e, -9.0)) < 0.75:
			continue
		if e is Enemy and e.state == Enemy.State.CYCLONE:
			continue
		var n := rig.near(e.global_position)
		if n[0] > 0.55 and _flat(d) > 0.7 * big:
			continue
		struck[e] = mt
		d.y = 0.0
		var out := d.normalized() if d.length() > 0.1 else forward()
		var tan := Vector3(-out.z, 0, out.x) * spin
		_hurt(e, out, 1.5, out * 6.5 + tan * 3.5 + Vector3.UP * 5.5)
		sounded.emit("impacto", e.global_position, 2.0, 0.7)
		shook.emit(0.7)
	if mt >= ROLL_TIME:
		if is_instance_valid(whirl):
			whirl.queue_free()
		speed = 9.0
		struck.clear()
		_quake(rig.body[rig.count - 5], 2.4 * big, 1.2, 4.0)
		_rest(0.7)
