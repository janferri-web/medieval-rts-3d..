class_name Spider
extends Enemy
## Aranha Ametista (chefe) e os filhotes dela. Cacadora: ronda o jogador,
## espera e ataca de repente. A cabeca e o ponto fraco (a carapaca segura o
## resto); defender na hora certa a deixa tonta, com a cabeca no chao.
## Com metade da vida o cristal acende: fica mais rapida, ergue cristais e
## chama filhotes. O corpo e as patas ficam em SpiderRig.

signal sounded(id: String, at: Vector3, db: float, pitch: float)

const HEAD_K := 1.5  # dano na cabeca
const SHELL_K := 0.7  # dano no resto do corpo
const DAZED_K := 2.0  # tonta: tudo vale o dobro
const DAZE := 3.0
const POSTURE := 11.0  # forca acumulada na cabeca que tambem a deixa tonta
const RING := 4.6  # distancia da ronda
const BROOD := 3
const MAX_BROOD := 4

## len = duracao; hit = janela que acerta; reach/arc = alcance e abertura (cos);
## lunge = [de, ate, metros]; min/max = distancia para escolher; turn = quanto
## ainda mira durante o aviso. As trilhas (tr) sao [tempo, valor] do corpo e das
## patas (Vector3 no espaco do corpo; null = volta para o chao).
const MOVES := {
	"patada": {"len": 0.98, "hit": [0.5, 0.62], "reach": 2.55, "arc": 0.3, "damage": 13.0, "knock": false, "lunge": [0.46, 0.6, 0.8],
		"max": 3.0, "w": 4.0, "next": "patada_2", "tr": {
			"pitch": [[0, 0.0], [0.36, -0.16], [0.46, -0.16], [0.56, 0.12], [0.98, 0.0]], "roll": [[0, 0.0], [0.4, 0.14], [0.56, -0.1], [0.98, 0.0]],
			"y": [[0, 0.0], [0.4, 0.14], [0.56, -0.08], [0.98, 0.0]],
			"R1": [[0.05, null], [0.34, Vector3(-1.0, 2.35, 1.2)], [0.47, Vector3(-1.05, 2.45, 1.0)], [0.56, Vector3(-0.1, 0.75, 1.95)], [0.64, Vector3(0.45, 0.1, 1.7)], [0.94, null]]}},
	"patada_2": {"len": 0.95, "hit": [0.44, 0.56], "reach": 2.55, "arc": 0.3, "damage": 14.0, "knock": false, "lunge": [0.4, 0.54, 0.8],
		"next": "mordida", "chance": 0.4, "tr": {
			"pitch": [[0, 0.0], [0.3, -0.16], [0.4, -0.16], [0.5, 0.12], [0.95, 0.0]], "roll": [[0, 0.0], [0.34, -0.14], [0.5, 0.1], [0.95, 0.0]],
			"y": [[0, 0.0], [0.34, 0.14], [0.5, -0.08], [0.95, 0.0]],
			"L1": [[0.02, null], [0.28, Vector3(1.0, 2.35, 1.2)], [0.41, Vector3(1.05, 2.45, 1.0)], [0.5, Vector3(0.1, 0.75, 1.95)], [0.58, Vector3(-0.45, 0.1, 1.7)], [0.9, null]]}},
	"mordida": {"len": 1.25, "hit": [0.62, 0.78], "reach": 1.5, "arc": 0.45, "damage": 18.0, "knock": false, "poison": 4.0, "lunge": [0.56, 0.74, 1.7],
		"max": 3.0, "w": 3.0, "tr": {
			"z": [[0, 0.0], [0.42, -0.4], [0.56, -0.45], [0.68, 0.3], [0.85, 0.2], [1.25, 0.0]],
			"pitch": [[0, 0.0], [0.42, -0.34], [0.56, -0.36], [0.67, 0.2], [0.85, 0.16], [1.25, 0.0]],
			"y": [[0, 0.0], [0.42, 0.16], [0.56, 0.16], [0.68, -0.14], [1.25, 0.0]], "abd": [[0, 0.0], [0.5, -0.12], [0.68, 0.2], [1.25, 0.0]],
			"R1": [[0.05, null], [0.4, Vector3(-1.25, 1.5, 1.3)], [0.56, Vector3(-1.35, 1.6, 1.2)], [0.7, Vector3(-0.8, 0.1, 1.5)], [1.0, null]],
			"L1": [[0.05, null], [0.4, Vector3(1.25, 1.5, 1.3)], [0.56, Vector3(1.35, 1.6, 1.2)], [0.7, Vector3(0.8, 0.1, 1.5)], [1.0, null]]}},
	"giro": {"len": 1.45, "hit": [0.6, 1.02], "reach": 3.3, "arc": -2.0, "damage": 16.0, "knock": true, "spin": [0.55, 1.05],
		"tr": {
			"y": [[0, 0.0], [0.38, -0.32], [0.52, -0.34], [0.64, -0.05], [1.0, -0.05], [1.45, 0.0]], "yaw": [[0, 0.0], [0.45, -0.35], [0.55, -0.35], [0.65, 0.0]],
			"R1": [[0.4, null], [0.58, Vector3(-1.3, 0.75, 1.7)], [1.02, Vector3(-1.3, 0.75, 1.7)], [1.25, null]],
			"L1": [[0.4, null], [0.58, Vector3(1.1, 0.75, 1.8)], [1.02, Vector3(1.1, 0.75, 1.8)], [1.25, null]],
			"R3": [[0.4, null], [0.58, Vector3(-2.7, 0.7, -0.3)], [1.02, Vector3(-2.7, 0.7, -0.3)], [1.25, null]],
			"L3": [[0.4, null], [0.58, Vector3(2.7, 0.7, -0.3)], [1.02, Vector3(2.7, 0.7, -0.3)], [1.25, null]]}},
	"bote": {"len": 2.1, "reach": 1.9, "arc": -2.0, "damage": 22.0, "knock": true, "leap": [0.7, 0.58], "min": 3.4, "max": 8.5, "w": 4.0, "tr": {
			"y": [[0, 0.0], [0.4, -0.42], [0.68, -0.46], [0.78, 0.1], [1.26, 0.0], [1.34, -0.4], [1.75, -0.34], [2.1, 0.0]],
			"z": [[0, 0.0], [0.4, -0.3], [0.68, -0.38], [0.78, 0.0]], "abd": [[0, 0.0], [0.5, 0.16], [0.8, -0.1], [1.3, 0.14], [2.1, 0.0]],
			"pitch": [[0, 0.0], [0.5, -0.1], [0.68, -0.14], [0.85, -0.38], [1.24, 0.1], [1.34, 0.24], [1.75, 0.2], [2.1, 0.0]]}},
	"teia": {"len": 1.15, "shot": 0.62, "min": 2.8, "max": 9.0, "w": 2.5, "cd": 7.0, "tr": {
			"pitch": [[0, 0.0], [0.4, -0.3], [0.58, -0.36], [0.66, 0.06], [1.15, 0.0]], "z": [[0, 0.0], [0.5, -0.3], [0.66, 0.12], [1.15, 0.0]],
			"y": [[0, 0.0], [0.5, 0.14], [0.68, -0.06], [1.15, 0.0]], "abd": [[0, 0.0], [0.5, 0.34], [0.66, -0.05], [1.15, 0.0]]}},
	"veneno": {"len": 1.2, "shot": 0.66, "min": 2.8, "max": 8.5, "w": 2.2, "cd": 6.0, "tr": {
			"pitch": [[0, 0.0], [0.5, -0.46], [0.62, -0.5], [0.72, 0.1], [1.2, 0.0]], "y": [[0, 0.0], [0.5, 0.05], [0.72, 0.0], [1.2, 0.0]],
			"abd": [[0, 0.0], [0.5, -0.2], [0.7, 0.1], [1.2, 0.0]]}},
	"cristais": {"len": 1.75, "slam": 0.85, "min": 2.2, "max": 9.0, "w": 3.6, "cd": 6.0, "rage": true, "tr": {
			"pitch": [[0, 0.0], [0.5, -0.5], [0.76, -0.56], [0.87, 0.16], [1.3, 0.12], [1.75, 0.0]], "y": [[0, 0.0], [0.5, 0.35], [0.76, 0.42], [0.88, -0.28], [1.3, -0.24], [1.75, 0.0]],
			"R1": [[0.08, null], [0.5, Vector3(-0.8, 2.7, 1.3)], [0.76, Vector3(-0.8, 2.9, 1.2)], [0.87, Vector3(-0.55, 0.0, 1.6)], [1.3, Vector3(-0.55, 0.0, 1.6)], [1.6, null]],
			"L1": [[0.08, null], [0.5, Vector3(0.8, 2.7, 1.3)], [0.76, Vector3(0.8, 2.9, 1.2)], [0.87, Vector3(0.55, 0.0, 1.6)], [1.3, Vector3(0.55, 0.0, 1.6)], [1.6, null]]}},
	"filhotes": {"len": 1.9, "brood": 0.95, "min": 2.0, "max": 20.0, "w": 10.0, "cd": 18.0, "rage": true, "tr": {
			"abd": [[0, 0.0], [0.4, 0.42], [0.55, 0.3], [0.7, 0.44], [0.85, 0.3], [1.0, 0.46], [1.9, 0.0]], "y": [[0, 0.0], [0.4, -0.2], [1.2, -0.2], [1.9, 0.0]],
			"pitch": [[0, 0.0], [0.4, 0.14], [1.3, 0.14], [1.9, 0.0]]}},
	"recuo": {"len": 0.75, "max": 2.8, "w": 1.3, "cd": 6.0, "leap": [0.2, 0.36], "back": 3.0, "tr": {"y": [[0, 0.0], [0.16, -0.24], [0.3, 0.06], [0.75, 0.0]], "pitch": [[0, 0.0], [0.3, -0.16], [0.75, 0.0]]}},
	"furia": {"len": 1.7, "tr": {
			"pitch": [[0, 0.0], [0.4, -0.5], [1.2, -0.54], [1.7, 0.0]], "y": [[0, 0.0], [0.4, 0.4], [1.2, 0.44], [1.7, 0.0]],
			"R1": [[0.05, null], [0.4, Vector3(-1.3, 2.7, 1.3)], [0.7, Vector3(-1.6, 2.9, 1.0)], [1.0, Vector3(-1.2, 2.7, 1.4)], [1.25, Vector3(-1.5, 2.9, 1.1)], [1.6, null]],
			"L1": [[0.05, null], [0.4, Vector3(1.3, 2.7, 1.3)], [0.7, Vector3(1.6, 2.9, 1.0)], [1.0, Vector3(1.2, 2.7, 1.4)], [1.25, Vector3(1.5, 2.9, 1.1)], [1.6, null]]}},
	# dos filhotes
	"pulinho": {"len": 1.0, "reach": 0.8, "arc": 0.0, "damage": 5.0, "knock": false, "leap": [0.5, 0.3], "max": 2.2, "w": 1.0, "tr": {
			"y": [[0, 0.0], [0.4, -0.06], [0.5, 0.03], [1.0, 0.0]], "pitch": [[0, 0.0], [0.4, -0.25], [0.6, 0.1], [1.0, 0.0]]}},
}

var rig: SpiderRig
var small := false
var cds := {}  # golpe -> segundos ate poder de novo
var side := 1.0  # para que lado ronda
var side_t := 0.0
var hunt_t := 0.0  # correndo para chegar perto
var behind_t := 0.0
var plan := ""
var landed := false
var leaping := false
var spin_from := 0.0
var fired := false
var flinch_cd := 0.0
var mother: Spider
var _touch := Vector3.INF  # ultimo ponto em que uma arma encostou
var _shapes: Array[CollisionShape3D] = []


func _ready() -> void:
	data = STYLES[style]
	small = data.has("small")
	max_hp = data["hp"]
	hp = max_hp
	block_chance = 0.0
	dodge_chance = 0.0
	collision_layer = 4
	collision_mask = 1 | 4 | Horse.LAYER
	floor_snap_length = 0.3
	rig = SpiderRig.new()
	rig.size = data["size"]
	rig.rotation.y = facing
	rig.stepped.connect(func(at: Vector3):
		if not small and velocity.length() > 0.5:
			sounded.emit("passo", at, 0.0, 0.8))
	add_child(rig)
	if small:
		_ball(0.2, Vector3(0, 0.22, 0))
	else:
		_ball(0.5, Vector3(0, 0.75, 0))
		_ball(0.95, Vector3(0, 1.45, -1.75))
	_build_bar()
	bar.position.y = 0.75 if small else 3.3
	cooldown = randf_range(0.8, 1.6) if small else 1.8
	side = 1.0 if randf() < 0.5 else -1.0
	quick_pose()


func quick_pose() -> void:
	rig.pose = {}
	rig.reset()


func _ball(r: float, at: Vector3) -> void:
	var cs := CollisionShape3D.new()
	var s := SphereShape3D.new()
	s.radius = r
	cs.shape = s
	cs.set_meta("at", at)
	cs.position = at.rotated(Vector3.UP, facing)
	add_child(cs)
	_shapes.append(cs)


func dazed() -> bool:
	return state == State.STAGGER


# ------------------------------------------------------------------ cerebro

func _physics_process(delta: float) -> void:
	state_time += delta
	cooldown -= delta
	flinch_cd -= delta
	for id: String in cds:
		cds[id] -= delta
	if state not in [State.STAGGER, State.DEAD]:
		guard = maxf(guard - delta * 0.55, 0.0)
	var to := _to_player()
	var dist := to.length()
	match state:
		State.IDLE, State.CHASE:
			_hunt(to, dist, delta)
		State.ATTACK:
			_move_step(to, dist, delta)
		State.RECOVER, State.HIT:
			_brake(delta)
			if state == State.HIT:
				rig.pose = {"pitch": -0.22 * (1.0 - state_time / 0.32), "z": -0.15}
			else:
				rig.pose = {}
			if state_time > 0.32:
				_set_state(State.IDLE)
		State.STAGGER:
			_brake(delta)
			var w := sin(state_time * 5.0)
			rig.pose = {"y": -0.5, "pitch": 0.2 + 0.03 * w, "roll": 0.07 * w, "abd": -0.1}
			rig.flicker = 1.0
			if state_time > down_time:
				rig.flicker = 0.0
				guard = 0.0
				_set_state(State.IDLE)
				if _player_alive() and dist < 3.5 and not data["attacks"].is_empty():
					_begin("recuo")  # volta a ganhar espaco
		State.DEAD:
			_dead_step(delta)
			return
	if not is_on_floor() or leaping:
		velocity.y -= GRAVITY * delta
	else:
		velocity.y = 0.0
	var own := velocity
	velocity += Vector3(push.x, 0, push.z)
	move_and_slide()
	velocity.x = own.x
	velocity.z = own.z
	push = push.lerp(Vector3.ZERO, clampf(delta * 8.0, 0.0, 1.0))
	if nav == null:
		# dentro do espaco da luta
		var room := hall.grow(-0.4)
		position.x = clampf(position.x, room.position.x, room.end.x)
		position.z = clampf(position.z, room.position.y, room.end.y)
	_place(delta)
	_update_bar()
	if small and not is_instance_valid(mother) and mother != null:
		_damage(hp)


func _place(delta: float) -> void:
	for cs in _shapes:
		cs.position = (cs.get_meta("at") as Vector3).rotated(Vector3.UP, facing)
	rig.rotation.y = facing
	rig.speed = velocity
	rig.airborne = leaping and landed == false and not is_on_floor()
	rig.advance(delta)


func _turn(dir: Vector3, delta: float, rate: float) -> void:
	if dir.length() > 0.01:
		facing = rotate_toward(facing, atan2(dir.x, dir.z), rate * delta)


func _angle_to(to: Vector3) -> float:
	return absf(angle_difference(facing, atan2(to.x, to.z))) if to.length() > 0.01 else 0.0


## Ronda em volta do jogador ate a hora de atacar; ai escolhe um golpe e, se
## for de perto, corre para cima dele.
func _hunt(to: Vector3, dist: float, delta: float) -> void:
	rig.pose = {}
	if not _player_alive() or (nav and mind != Mind.FIGHT):
		_brake(delta)
		return
	var k := speed_k
	var ang := _angle_to(to)
	_turn(to, delta, (4.5 if small else 2.5) * k)
	if (data["attacks"] as Array).is_empty():
		_brake(delta)
		return
	# quem fica colado atras dela leva o giro
	behind_t = behind_t + delta if not small and dist < 3.4 and ang > 1.25 else 0.0
	if behind_t > 0.55 and float(cds.get("giro", 0.0)) <= 0.0:
		behind_t = 0.0
		cds["giro"] = 4.0
		_begin("giro")
		return
	var dir := to.normalized() if dist > 0.01 else forward()
	if small:
		_small_hunt(dir, dist, ang, delta)
		return
	if player.state == Player.State.WEBBED and cooldown > 0.25 and dist < 8.0:
		cooldown = 0.25  # presa na teia: vai para cima
		plan = ""
	if cooldown <= 0.0:
		if plan == "":
			plan = _choose(dist)
			hunt_t = 0.0
		if plan != "":
			var a: Dictionary = MOVES[plan]
			hunt_t += delta
			if dist <= float(a.get("max", 99.0)) - 0.35 and dist >= float(a.get("min", 0.0)) and ang < 0.4:
				var id := plan
				plan = ""
				_begin(id)
				return
			if hunt_t > 2.2:  # nao conseguiu chegar: tenta outra coisa
				plan = "bote" if dist > 3.6 else ""
				hunt_t = 0.0
			var close := dist > float(a.get("max", 99.0)) - 0.35
			var go := dir * 5.0 * k if close else Vector3.ZERO
			if dist < float(a.get("min", 0.0)):
				go = -dir * 3.6 * k
			_walk_to(go, delta)
			return
	# ronda: de lado, mantendo a distancia, as vezes parada olhando
	side_t -= delta
	if side_t <= 0.0:
		side_t = randf_range(0.9, 2.2)
		side = [1.0, -1.0, 1.0, -1.0, 0.0][randi() % 5]
	var ring := RING - (0.7 if enrage else 0.0)
	var tang := Vector3(dir.z, 0, -dir.x) * side
	# encostada na parede: ronda para o outro lado
	if nav == null and side != 0.0 and not hall.grow(-1.6).has_point(Vector2(global_position.x + tang.x, global_position.z + tang.z)) \
			and hall.grow(-1.6).has_point(Vector2(global_position.x - tang.x, global_position.z - tang.z)):
		side = -side
		tang = -tang
	var mv := tang * 2.2 + dir * clampf((dist - ring) * 1.6, -2.4, 3.2)
	_walk_to(mv * k if mv.length() > 0.35 else Vector3.ZERO, delta)


func _small_hunt(dir: Vector3, dist: float, ang: float, delta: float) -> void:
	if cooldown <= 0.0 and dist < 2.0 and ang < 0.5 and attackers < 1:
		_begin("pulinho")
		return
	var ring := 1.4 if cooldown <= 0.3 else 2.6
	var sep := Vector3.ZERO
	for e in get_tree().get_nodes_in_group("enemies"):
		if e != self and e is Spider and (e as Spider).small:
			var d: Vector3 = global_position - (e as Node3D).global_position
			d.y = 0.0
			if d.length() < 1.0 and d.length() > 0.01:
				sep += d.normalized() * (1.0 - d.length()) * 3.0
	_walk_to(dir * clampf((dist - ring) * 3.0, -2.0, 3.4) + Vector3(dir.z, 0, -dir.x) * side * 0.8 + sep, delta)


func _walk_to(v: Vector3, delta: float) -> void:
	velocity.x = move_toward(velocity.x, v.x, 14.0 * delta)
	velocity.z = move_toward(velocity.z, v.z, 14.0 * delta)
	var s := State.CHASE if v.length() > 0.2 else State.IDLE
	if s != state:
		_set_state(s)


func brood() -> int:
	var n := 0
	for e in get_tree().get_nodes_in_group("enemies"):
		if e is Spider and (e as Spider).small and not (e as Spider).is_dead():
			n += 1
	return n


func _choose(dist: float) -> String:
	if player.state == Player.State.WEBBED:
		return "bote" if dist > 3.6 else "mordida"
	var total := 0.0
	var odds := {}
	for id: String in data["attacks"] + ["recuo"]:
		var a: Dictionary = MOVES[id]
		if not a.has("w") or float(cds.get(id, 0.0)) > 0.0 or (a.has("rage") and not enrage):
			continue
		if id == "filhotes" and brood() > 1:
			continue
		var w: float = a["w"]
		if dist < float(a.get("min", 0.0)):
			continue
		if id == "recuo" and dist > 2.8:
			continue
		if dist > float(a["max"]):
			w *= 0.45 if dist < 6.0 else 0.15  # teria de correr
		if id == last_attack:
			w *= 0.3
		odds[id] = w
		total += w
	var r := randf() * total
	for id: String in odds:
		r -= odds[id]
		if r <= 0.0:
			return id
	return ""


func _choose_far() -> String:
	var far := ["bote", "teia", "veneno", "cristais"].filter(func(id): return id in data["attacks"] \
		and float(cds.get(id, 0.0)) <= 0.0 and (enrage or not MOVES[id].has("rage")))
	return "" if far.is_empty() else far[randi() % far.size()]


# ------------------------------------------------------------------ golpes

func _start_attack(id: String) -> void:
	_begin(id)


func _begin(id: String) -> void:
	var a: Dictionary = MOVES[id]
	state = State.ATTACK
	state_time = 0.0
	attack_id = id
	if a.has("w"):
		last_attack = id
	if small and not counted_attacker:
		counted_attacker = true
		attackers += 1
	if a.has("cd"):
		cds[id] = float(a["cd"]) * randf_range(0.9, 1.3)
	attack_hit_done = false
	last_hit_result = ""
	landed = false
	leaping = false
	fired = false
	spin_from = facing
	if id in ["recuo"]:
		return
	# aviso: brilho nos olhos
	FxBurst.spawn(get_parent(), "glint", rig.head() + forward() * 0.35 * rig.size / 0.5, Color(0.85, 0.6, 1.0, 0.9), 0.6 if small else 1.7)
	if small:
		return
	match id:
		"patada", "patada_2", "giro", "mordida", "bote":
			sounded.emit("aranha_attack", rig.head(), 0.0, 1.0)
		"cristais", "filhotes":
			sounded.emit("aranha_idle", rig.head(), 6.0, 0.85)
			rig.glow = 3.2
		"furia":
			sounded.emit("aranha_alert", rig.head(), 2.0, 0.9)
		_:
			sounded.emit("aranha_idle", rig.head(), 5.0, 1.1)


## Valor de uma trilha no tempo t (null = pata no chao).
static func track(keys: Array, t: float) -> Variant:
	if t <= float(keys[0][0]):
		return keys[0][1]
	for i in range(1, keys.size()):
		if t < float(keys[i][0]):
			var a: Array = keys[i - 1]
			var b: Array = keys[i]
			if a[1] == null:
				return b[1]
			if b[1] == null:
				return a[1]
			return lerp(a[1], b[1], smoothstep(float(a[0]), float(b[0]), t))
	return keys.back()[1]


## Quanto a pata segue a trilha (0 = no chao).
static func weight(keys: Array, t: float) -> float:
	if t <= float(keys[0][0]):
		return 0.0 if keys[0][1] == null else 1.0
	for i in range(1, keys.size()):
		if t < float(keys[i][0]):
			var from := 0.0 if keys[i - 1][1] == null else 1.0
			var to := 0.0 if keys[i][1] == null else 1.0
			return lerpf(from, to, smoothstep(float(keys[i - 1][0]), float(keys[i][0]), t))
	return 0.0 if keys.back()[1] == null else 1.0


func _pose_at(id: String, t: float) -> void:
	var tr: Dictionary = MOVES[id]["tr"]
	var p := {}
	for c: String in tr:
		var keys: Array = tr[c]
		if c in SpiderRig.LEGS:
			var w := weight(keys, t)
			if w > 0.0:
				p[c] = track(keys, t)
				p[c + "w"] = w
		else:
			p[c] = track(keys, t)
	rig.pose = p


func _move_step(to: Vector3, dist: float, delta: float) -> void:
	var a: Dictionary = MOVES[attack_id]
	# na furia tudo corre um pouco mais depressa
	var t := state_time * speed_k
	_pose_at(attack_id, t)
	var v := Vector3.ZERO
	var strike: float = a["hit"][0] if a.has("hit") else (a["leap"][0] if a.has("leap") else a.get("shot", a.get("slam", 0.0)))
	if t < strike - 0.12 and not a.has("spin") and attack_id != "recuo":
		_turn(to, delta, 3.4 * speed_k)
	if a.has("lunge"):
		var l: Array = a["lunge"]
		if t >= l[0] and t < l[1] and dist > 1.15:
			v = forward() * float(l[2]) / (float(l[1]) - float(l[0])) * speed_k
	if a.has("spin"):
		var s: Array = a["spin"]
		facing = spin_from + TAU * smoothstep(float(s[0]), float(s[1]), t)
		if t > s[0] and not fired:
			fired = true
			sounded.emit("heavy", global_position + Vector3.UP, 2.0, 0.8)
	if a.has("leap"):
		_leap_step(a, to, dist, t)
	else:
		velocity.x = v.x
		velocity.z = v.z
	if a.has("hit") and not attack_hit_done and t >= a["hit"][0] and t <= a["hit"][1]:
		if not fired:
			fired = true
			sounded.emit("heavy", rig.head(), 0.0, 1.05)
		_strike(a)
		if state != State.ATTACK:
			return
	if a.has("shot") and not fired and t >= a["shot"]:
		fired = true
		_shoot(attack_id)
	if a.has("slam") and not fired and t >= a["slam"]:
		fired = true
		_crystals()
	if a.has("brood") and not fired and t >= a["brood"]:
		fired = true
		_spawn_brood()
	if t < float(a["len"]):
		return
	var nxt: String = a.get("next", "")
	if nxt != "" and _player_alive() and dist < 3.0 and _angle_to(to) < 0.8 and randf() < float(a.get("chance", 0.75)):
		_begin(nxt)
		return
	leaping = false
	_set_state(State.IDLE)
	if attack_id == "recuo":
		# abriu espaco: usa um poder de longe
		cooldown = 0.35
		plan = _choose_far()
		hunt_t = 0.0
	elif attack_id != "furia":
		cooldown = float(data["cooldown"]) * randf_range(0.8, 1.35) * (0.7 if enrage else 1.0)


## Pulo: encolhe, voa ate onde o jogador estava e cai de cabeca baixa.
func _leap_step(a: Dictionary, to: Vector3, dist: float, t: float) -> void:
	var at: float = a["leap"][0]
	var air: float = a["leap"][1] / speed_k
	if t < at:
		velocity.x = 0.0
		velocity.z = 0.0
		return
	if not leaping and not landed:
		leaping = true
		var go := -forward() * float(a["back"]) if a.has("back") else to.normalized() * clampf(dist - (0.4 if small else 1.0), 0.0, 1.8 if small else 7.5)
		velocity = go / air
		velocity.y = GRAVITY * air * 0.5
		if not small:
			sounded.emit("cloth", global_position, 4.0, 0.7)
		return
	if leaping and is_on_floor() and t > at + 0.12:
		leaping = false
		landed = true
		velocity = Vector3.ZERO
		if a.has("back"):
			return
		if not small:
			FxBurst.spawn(get_parent(), "dust", global_position + forward() * 0.4, Color(0.3, 0.28, 0.26, 0.5), 0.9)
			slammed.emit(global_position)
		_strike(a)
	elif landed:
		_brake(1.0)


func _strike(a: Dictionary) -> void:
	if attack_hit_done or not _player_alive():
		return
	var to := _to_player()
	if to.length() > float(a["reach"]) or (to.length() > 0.2 and forward().dot(to.normalized()) < float(a["arc"])):
		return
	if absf(player.global_position.y - global_position.y) > (0.5 if small else 1.3):
		return
	attack_hit_done = true
	last_hit_result = player.take_hit(self, float(a["damage"]), bool(a["knock"]))
	if last_hit_result == "parried":
		leaping = false
		if small:
			_damage(hp)
		else:
			stagger(DAZE)
	elif last_hit_result in ["hit", "down"] and a.has("poison"):
		player.poison(float(a["poison"]))
		sounded.emit("veneno", player.global_position + Vector3.UP, -4.0, 1.2)


func _shoot(kind: String) -> void:
	if not is_instance_valid(player):
		return
	var from := rig.head() + forward() * 0.45 - Vector3.UP * 0.15
	var n := 3 if kind == "veneno" and enrage else 1
	for i in n:
		var s := SpiderPowers.Shot.new()
		s.kind = kind
		s.player = player
		s.spider = self
		var aim := player.global_position + Vector3.UP * 0.95
		if kind == "teia":
			var d := aim - from
			s.vel = d.normalized() * 12.5
		else:
			# arco que cai nos pes; na furia, tres pocas espalhadas
			var d := player.global_position - from
			var flat := Vector3(d.x, 0, d.z).rotated(Vector3.UP, 0.42 * (i - (n - 1) * 0.5))
			var time := clampf(flat.length() / 8.5, 0.4, 0.95)
			s.vel = flat / time
			s.vel.y = d.y / time + 14.0 * time * 0.5
		s.position = from
		get_parent().add_child(s)
		s.global_position = from
		s._aim()
		s.burst.connect(func(k: String, at: Vector3): sounded.emit("veneno" if k == "veneno" else "teia", at, 0.0, 1.0 if k != "cortada" else 1.4))
	sounded.emit("teia", from, 2.0, 0.85 if kind == "veneno" else 1.0)


func _crystals() -> void:
	sounded.emit("slam", global_position + forward() * 1.6, 0.0, 1.0)
	slammed.emit(global_position + forward() * 1.6)
	var to := _to_player()
	var dir := to.normalized() if to.length() > 0.1 else forward()
	if forward().dot(dir) < 0.6:
		dir = forward()
	var fan := [0.0] if hp > max_hp * 0.25 else [-0.45, 0.0, 0.45]  # no fim, em leque
	for f: float in fan:
		var c := SpiderPowers.Crystals.new()
		c.dir = dir.rotated(Vector3.UP, f)
		c.player = player
		c.spider = self
		c.position = global_position + c.dir * 1.9
		c.rose.connect(func(at: Vector3):
			sounded.emit("cristal", at, 0.0, 0.8)
			sounded.emit("rubble", at, 4.0, 1.0))
		c.broke.connect(func(at: Vector3): sounded.emit("cristal", at, -3.0, 1.25))
		get_parent().add_child(c)


func _spawn_brood() -> void:
	var world := get_parent()
	if not world.has_method("spawn_enemy"):
		return
	var n := mini(BROOD, MAX_BROOD - brood())
	for i in n:
		var dir := -forward().rotated(Vector3.UP, 0.9 * (i - (n - 1) * 0.5))
		var at := global_position + dir * 2.9
		if nav == null:
			var room := hall.grow(-0.6)
			at.x = clampf(at.x, room.position.x, room.end.x)
			at.z = clampf(at.z, room.position.y, room.end.y)
		var e: Spider = world.spawn_enemy("filhote", at + Vector3.UP * 0.1)
		e.mother = self
		e.push = dir * 3.0
		e.cooldown = 1.2 + i * 0.7
		FxBurst.spawn(world, "dust", at, Color(0.4, 0.25, 0.5, 0.45), 0.5)
	sounded.emit("aranha_idle", rig.belly(), 6.0, 1.5)


# ------------------------------------------------------------------ levar golpe

func contains(p: Vector3, margin := 0.06) -> bool:
	if state == State.DEAD:
		return false
	var d := p - global_position
	if small:
		return d.y > -0.1 and d.y < 1.35 and Vector2(d.x, d.z).length() < 0.42 + margin
	if d.length() > 4.5:
		return false
	var on := p.distance_to(rig.head()) < 0.52 + margin or p.distance_to(rig.belly()) < 1.05 + margin \
		or (d.y > 0.35 and d.y < 1.75 and Vector2(d.x, d.z).length() < 0.6 + margin) or rig.touches_leg(p, 0.1 + margin)
	if on:
		_touch = p
	return on


## O golpe pegou na cabeca? De perto e de frente, a espada passa pelas patas
## e chega nela; para o que vem de longe vale o ponto em que encostou.
func on_head(from_dir: Vector3) -> bool:
	if small:
		return false
	var h := rig.head()
	if is_instance_valid(player):
		var d := player.global_position - h
		d.y = 0.0
		var a := player.global_position - global_position
		a.y = 0.0
		if d.length() < 2.0 and a.length() > 0.01 and forward().dot(a.normalized()) > 0.55:
			return true
	return _touch.distance_to(h) < 0.75 and forward().dot(-from_dir) > 0.2


func hit(from_dir: Vector3, power: float) -> bool:
	if state == State.DEAD:
		return false
	var dir := Vector3(from_dir.x, 0, from_dir.z).normalized()
	if small:
		_damage(power * DAMAGE_PER_POWER)
		push = dir * 5.0
		return true
	var head := on_head(dir)
	_touch = Vector3.INF
	var k := (HEAD_K if head else SHELL_K) * (DAZED_K if dazed() else 1.0)
	if head:
		FxBurst.spawn(get_parent(), "spark", rig.head() - dir * 0.3, Color(0.85, 0.45, 1.0), 2.0 if dazed() else 1.4)
		rig.glow = maxf(rig.glow, 2.6)
	else:
		FxBurst.spawn(get_parent(), "spark", global_position - dir * 0.6 + Vector3.UP * 1.1, Color(0.7, 0.7, 0.75), 0.7)
	_damage(power * DAMAGE_PER_POWER * k)
	if state == State.DEAD or dazed() or attack_id == "furia" and state == State.ATTACK:
		return true
	if head:
		guard += power
		if guard >= POSTURE:
			stagger(DAZE * 0.75)
		elif power >= 2.2 and state != State.ATTACK and flinch_cd <= 0.0:
			flinch_cd = 3.0
			_set_state(State.HIT)
			push = dir * 1.5
	return true


func _damage(amount: float) -> void:
	if state == State.DEAD:
		return
	wake()
	hp = maxf(hp - amount, 0.0)
	damaged.emit(self, amount)
	if hp <= 0.0:
		_die()
	elif not small and not enrage and hp < max_hp * 0.5:
		enrage = true
		speed_k = 1.15
		rig.glow_to = 1.9
		rig.flicker = 0.0
		cds["filhotes"] = 5.0
		cds["cristais"] = 0.0
		leaping = false
		_set_state(State.IDLE)
		_begin("furia")
		cooldown = 0.6
		enraged.emit(self)


func stagger(seconds: float) -> void:
	if state == State.DEAD or (state == State.ATTACK and attack_id == "furia"):
		return
	if small:
		_damage(hp)
		return
	leaping = false
	plan = ""
	_set_state(State.STAGGER)
	down_time = seconds
	guard = 0.0
	sounded.emit("aranha_pain", rig.head(), 3.0, 0.7)


func _die() -> void:
	_set_state(State.DEAD)
	bar.visible = false
	collision_layer = 0
	collision_mask = 1
	leaping = false
	rig.flicker = 0.0
	rig.glow_to = 0.0
	velocity = Vector3.ZERO
	if not small:
		for e in get_tree().get_nodes_in_group("enemies"):
			if e is Spider and (e as Spider).mother == self and not (e as Spider).is_dead():
				(e as Spider)._damage(9999.0)  # sem a mae, os filhotes caem
	died.emit(self)


## Morta: cai e as patas se fecham por baixo do corpo.
func _dead_step(delta: float) -> void:
	var t := state_time
	var fall := smoothstep(0.0, 0.45, t)
	var curl := smoothstep(0.25, 1.3, t)
	var s: float = rig.size / 0.5
	var p := {"y": -0.55 * s * fall, "pitch": 0.12 * fall, "roll": 0.1 * fall, "abd": -0.1 * fall}
	for i in 8:
		var h: Vector3 = rig._home[i]
		var id: String = SpiderRig.LEGS[i]
		p[id] = Vector3(h.x * lerpf(1.0, 0.42, curl), 0.12 * s * curl, (h.z + 0.27 * s) * lerpf(1.0, 0.5, curl) - 0.27 * s)
		p[id + "w"] = 1.0
	rig.quick = 14.0
	rig.pose = p
	if not is_on_floor() and t < 2.0:
		velocity.y -= GRAVITY * delta
	push = push.lerp(Vector3.ZERO, clampf(delta * 6.0, 0.0, 1.0))
	velocity.x = push.x
	velocity.z = push.z
	var gone := 1.4 if small else 3.2
	if t < gone:
		move_and_slide()
	else:
		position.y -= delta * (0.4 if small else 1.1)
	rig.speed = Vector3.ZERO
	rig.airborne = false
	rig.rotation.y = facing
	rig.advance(delta)
	if t > gone + 1.8:
		queue_free()


# ------------------------------------------------------------------ ciclone

func cyclone_capture(_c: Node3D, _angle: float, _radius: float) -> bool:
	if small:
		_damage(hp)  # leve demais: o vento acaba com ele
	return false


func cyclone_pressure(amount: float, posture: float, _from_dir: Vector3) -> void:
	if state == State.DEAD:
		return
	_damage(amount)
	if state != State.DEAD and not dazed():
		guard += posture * 2.0
		if guard >= POSTURE:
			stagger(DAZE * 0.75)


# O resto de Enemy mexe no corpo de samurai, que ela nao tem.
func set_asleep(on: bool) -> void:
	asleep = on
	visible = not on
	process_mode = Node.PROCESS_MODE_DISABLED if on else Node.PROCESS_MODE_INHERIT


func set_calm(_on: bool) -> void:
	pass


func eyes() -> Vector3:
	return rig.head()
