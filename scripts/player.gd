class_name Player
extends CharacterBody3D
## Samurai controlado pelo jogador.
## □ ataque leve (combo de 3)  △ ataque forte  ✕ pular  ○ esquivar.

signal attack_landed(target: Node, strength: float)

enum State { MOVE, ATTACK, RECOVER, DODGE, AIR, LAND }

const WALK_SPEED := 1.7
const RUN_SPEED := 4.3
const SPRINT_SPEED := 6.6
const SPRINT_AFTER := 0.9  # segundos com o joystick no maximo
const TURN_SPEED := 12.0
const GRAVITY := 16.0
const JUMP_SPEED := 6.2
const DODGE_TIME := 0.62
const DODGE_DIST := 3.6
const BUFFER_TIME := 0.35  # quanto tempo um botao apertado "fica guardado"
const BLADE_ACTIVE_SPEED := 20.0  # m/s da ponta da lamina = golpe valendo

## Golpes: animacao, velocidade, recuperacao, proximo do combo, avanco (m), forca
const ATTACKS := {
	"light1": {"anim": "Sword_Regular_A", "speed": 1.05, "rec": "Sword_Regular_A_Rec", "next": "light2", "lunge": 0.7, "power": 1.0},
	"light2": {"anim": "Sword_Regular_B", "speed": 1.05, "rec": "Sword_Regular_B_Rec", "next": "light3", "lunge": 0.7, "power": 1.0},
	"light3": {"anim": "Sword_Regular_C", "speed": 1.2, "rec": "", "next": "", "lunge": 1.1, "power": 1.6, "cancel": 0.62},
	"heavy": {"anim": "Sword_Attack", "speed": 1.15, "rec": "", "next": "", "lunge": 1.2, "power": 2.2, "cancel": 0.6},
}

var samurai: Samurai
var trail: SwordTrail
var controls: TouchControls
var cam_basis := Basis.IDENTITY  # orientacao da camera (para mover relativo a ela)
var targets: Array = []  # bonecos que podem ser atingidos

var state := State.MOVE
var state_time := 0.0
var facing := 0.0  # angulo em Y
var move_input := Vector2.ZERO
var full_tilt_time := 0.0
var buffered := ""
var buffer_left := 0.0
var attack_id := ""
var attack_len := 0.0
var lunge_dir := Vector3.ZERO
var dodge_dir := Vector3.ZERO
var hit_this_swing := {}
var _prev_blade := []  # [base, tip] do quadro anterior (para o golpe nao "atravessar" o alvo)
const WINDOW_MARGIN := 0.04
const STRIKE_RANGE := 0.95  # distancia ideal ate o alvo: o avanco para ai
var lock_target: Node3D = null
var windows := {}  # animacao -> [[inicio, fim], ...] em segundos da animacao
var hitstop := 0.0
var loco_anim := ""
var combo_count := 0


func _ready() -> void:
	_setup_input_map()
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.32
	cap.height = 1.75
	cs.shape = cap
	cs.position.y = 0.875
	add_child(cs)
	floor_snap_length = 0.3
	samurai = Samurai.new()
	add_child(samurai)
	trail = SwordTrail.new()
	add_child(trail)
	_compute_hit_windows()
	samurai.play("Sword_Idle", 0.0)
	loco_anim = "Sword_Idle"


## Teclado (para testar no computador): WASD mover, J □, I △, K ✕, L ○.
func _setup_input_map() -> void:
	var keys := {"move_left": KEY_A, "move_right": KEY_D, "move_up": KEY_W, "move_down": KEY_S,
		"square": KEY_J, "triangle": KEY_I, "cross": KEY_K, "circle": KEY_L}
	for a in keys:
		if not InputMap.has_action(a):
			InputMap.add_action(a)
			var ev := InputEventKey.new()
			ev.physical_keycode = keys[a]
			InputMap.action_add_event(a, ev)


## Janelas em que a lamina corta de verdade: onde a ponta passa de 20 m/s.
func _compute_hit_windows() -> void:
	var sk := samurai.skeleton
	var hand := sk.find_bone("RightHand")
	for id in ATTACKS:
		var an: String = ATTACKS[id]["anim"]
		var a := samurai.anim.get_animation(an)
		samurai.play(an, 0.0)
		var list: Array = []
		var prev := Vector3.ZERO
		var start := -1.0
		var t := 0.0
		var dt := 1.0 / 60.0
		while t <= a.length + 0.001:
			samurai.anim.seek(t, true)
			var kt: Transform3D = sk.get_bone_global_pose(hand) * samurai.katana.transform
			var tip := kt * Vector3(-0.48, 0.03, 0)
			var fast := t > 0.0 and tip.distance_to(prev) / dt > BLADE_ACTIVE_SPEED
			if fast and start < 0.0:
				start = t - dt
			elif not fast and start >= 0.0:
				list.append([start, t])
				start = -1.0
			prev = tip
			t += dt
		if start >= 0.0:
			list.append([start, a.length])
		windows[an] = list
	samurai.anim.stop()


func press(button: String) -> void:
	buffered = button
	buffer_left = BUFFER_TIME


func _physics_process(delta: float) -> void:
	if hitstop > 0.0:
		hitstop -= delta
		if hitstop <= 0.0:
			samurai.anim.speed_scale = 1.0
		return
	_read_input(delta)
	state_time += delta
	if buffer_left > 0.0:
		buffer_left -= delta
		if buffer_left <= 0.0:
			buffered = ""
	match state:
		State.MOVE:
			_state_move(delta)
		State.ATTACK:
			_state_attack(delta)
		State.RECOVER:
			_state_recover(delta)
		State.DODGE:
			_state_dodge(delta)
		State.AIR:
			_state_air(delta)
		State.LAND:
			_state_land(delta)
	if not is_on_floor() and state != State.AIR:
		velocity.y -= GRAVITY * delta
	move_and_slide()
	samurai.rotation.y = facing
	trail.add_sample(samurai.blade_base(), samurai.blade_tip())


func _read_input(delta: float) -> void:
	var v := Vector2.ZERO
	if controls:
		v = controls.move
	var kb := Input.get_vector("move_left", "move_right", "move_up", "move_down")
	if kb.length() > v.length():
		v = kb
	move_input = v.limit_length(1.0)
	if move_input.length() > 0.95:
		full_tilt_time += delta
	else:
		full_tilt_time = 0.0
	for b in ["square", "triangle", "cross", "circle"]:
		if Input.is_action_just_pressed(b):
			press(b)


## Direcao no mundo a partir do joystick, relativa a camera.
func world_dir(v: Vector2) -> Vector3:
	var f := -cam_basis.z
	f.y = 0.0
	f = f.normalized()
	var r := cam_basis.x
	r.y = 0.0
	r = r.normalized()
	return (r * v.x - f * v.y)


func _face_towards(dir: Vector3, delta: float, speed := TURN_SPEED) -> void:
	if dir.length() < 0.01:
		return
	var target := atan2(dir.x, dir.z)
	facing = lerp_angle(facing, target, clampf(speed * delta, 0.0, 1.0))


func forward() -> Vector3:
	return Vector3(sin(facing), 0, cos(facing))


func _enter(s: State) -> void:
	state = s
	state_time = 0.0


func _take(button: String) -> bool:
	if buffered == button:
		buffered = ""
		buffer_left = 0.0
		return true
	return false


# ------------------------------------------------------------------ estados

func _state_move(delta: float) -> void:
	if _try_actions():
		return
	var dir := world_dir(move_input)
	var mag := move_input.length()
	var speed := 0.0
	var anim := "Sword_Idle"
	var anim_speed := 1.0
	if mag > 0.12:
		if full_tilt_time > SPRINT_AFTER:
			speed = SPRINT_SPEED
			anim = "Sprint"
			anim_speed = 1.0
		elif mag > 0.6:
			speed = RUN_SPEED
			anim = "Jog_Fwd"
			anim_speed = 1.05
		else:
			speed = WALK_SPEED * clampf(mag / 0.6, 0.5, 1.0)
			anim = "Walk"
			anim_speed = speed / WALK_SPEED
		_face_towards(dir, delta)
	var hv := dir.normalized() * speed
	var acc := 30.0 if speed > 0.0 else 22.0
	velocity.x = move_toward(velocity.x, hv.x, acc * delta)
	velocity.z = move_toward(velocity.z, hv.z, acc * delta)
	if anim != loco_anim:
		samurai.play(anim, 0.18, anim_speed)
		loco_anim = anim
	else:
		samurai.anim.speed_scale = anim_speed if anim == "Walk" else 1.0
	if not is_on_floor() and velocity.y < -2.0:
		_start_fall()


## Acoes que podem comecar a partir do movimento livre.
func _try_actions() -> bool:
	if not is_on_floor():
		return false
	if _take("square"):
		_start_attack("light1")
		return true
	if _take("triangle"):
		_start_attack("heavy")
		return true
	if _take("circle"):
		_start_dodge()
		return true
	if _take("cross"):
		_start_jump()
		return true
	return false


func _start_attack(id: String) -> void:
	var data: Dictionary = ATTACKS[id]
	attack_id = id
	_enter(State.ATTACK)
	samurai.anim.speed_scale = 1.0
	samurai.play(data["anim"], 0.08, data["speed"])
	attack_len = samurai.anim.get_animation(data["anim"]).length / float(data["speed"])
	loco_anim = ""
	hit_this_swing.clear()
	_prev_blade = []
	combo_count = combo_count + 1 if id in ["light2", "light3"] else 1
	# mira: alvo proximo na frente, senao a direcao do joystick
	var aim := _auto_target()
	if aim == Vector3.ZERO:
		aim = world_dir(move_input)
	if aim.length() > 0.1:
		facing = atan2(aim.x, aim.z)
	lunge_dir = forward()


func _auto_target() -> Vector3:
	lock_target = null
	var best := Vector3.ZERO
	var best_d := 3.2
	var want := world_dir(move_input)
	var ref := want.normalized() if want.length() > 0.2 else forward()
	for t in targets:
		var d: Vector3 = (t as Node3D).global_position - global_position
		d.y = 0.0
		var dist := d.length()
		if dist < best_d and dist > 0.01 and ref.dot(d / dist) > 0.3:
			best_d = dist
			best = d / dist
			lock_target = t
	return best


func _state_attack(delta: float) -> void:
	var data: Dictionary = ATTACKS[attack_id]
	var an: String = data["anim"]
	var t_anim := samurai.anim.current_animation_position
	# avanco: passo curto para frente no inicio do golpe
	var lunge_t := 0.22
	var v := 0.0
	if state_time < lunge_t:
		v = float(data["lunge"]) / lunge_t * (1.0 - state_time / lunge_t) * 2.0
	if lock_target:
		var to := lock_target.global_position - global_position
		to.y = 0.0
		var room := to.length() - STRIKE_RANGE
		v = clampf(v, -2.5, maxf(room, 0.0) / maxf(get_physics_process_delta_time(), 0.001))
		if room < -0.25:
			v = -2.0  # colado demais: recua um pouco para a lamina ter espaco
	velocity.x = lunge_dir.x * v
	velocity.z = lunge_dir.z * v
	# corte valendo?
	var active := false
	for w in windows.get(an, []):
		if t_anim >= w[0] - WINDOW_MARGIN and t_anim <= w[1] + WINDOW_MARGIN:
			active = true
	trail.emitting = active or (trail.emitting and t_anim < _window_end(an) + 0.05)
	if active:
		_check_hits(float(data["power"]))
	else:
		_prev_blade = []
	# combo: proximo golpe guardado, entra assim que o corte atual termina
	var next: String = data["next"]
	if next != "" and buffered == "square" and t_anim > _window_end(an):
		_take("square")
		_start_attack(next)
		return
	# cancelar na esquiva depois do corte
	if t_anim > _window_end(an) and _take("circle"):
		trail.emitting = false
		_start_dodge()
		return
	var cancel: float = data.get("cancel", 1.0)
	if data.has("cancel") and state_time > attack_len * cancel and (move_input.length() > 0.3 or buffered != ""):
		trail.emitting = false
		_enter(State.MOVE)
		return
	if state_time >= attack_len - 0.02:
		trail.emitting = false
		if data["rec"] != "":
			_enter(State.RECOVER)
			samurai.play(data["rec"], 0.06, 1.1)
		else:
			_enter(State.MOVE)


func _window_end(an: String) -> float:
	var ws: Array = windows.get(an, [])
	if ws.is_empty():
		return 0.0
	return ws.back()[1]


func _state_recover(_delta: float) -> void:
	velocity.x = move_toward(velocity.x, 0.0, 20.0 * _delta)
	velocity.z = move_toward(velocity.z, 0.0, 20.0 * _delta)
	# combo atrasado: □ durante a recuperacao ainda continua o combo
	var next: String = ATTACKS[attack_id]["next"]
	if next != "" and state_time < 0.55 and _take("square"):
		_start_attack(next)
		return
	if state_time > 0.12 and (buffered != "" or move_input.length() > 0.3):
		_enter(State.MOVE)
		_state_move(_delta)
		return
	if not samurai.anim.is_playing():
		_enter(State.MOVE)


func _start_dodge() -> void:
	_enter(State.DODGE)
	var d := world_dir(move_input)
	dodge_dir = d.normalized() if d.length() > 0.2 else forward()
	facing = atan2(dodge_dir.x, dodge_dir.z)
	samurai.anim.speed_scale = 1.0
	samurai.play("Roll", 0.06, 1.35)
	samurai.anim.seek(0.08, true)
	loco_anim = ""
	combo_count = 0


func _state_dodge(delta: float) -> void:
	# velocidade alta no comeco e freando no fim (distancia total ~DODGE_DIST)
	var k := clampf(state_time / DODGE_TIME, 0.0, 1.0)
	var v := DODGE_DIST / DODGE_TIME * 2.0 * (1.0 - k)
	velocity.x = dodge_dir.x * v
	velocity.z = dodge_dir.z * v
	if state_time > DODGE_TIME + 0.12:
		if _take("square"):
			_start_attack("light1")
			return
		if _take("triangle"):
			_start_attack("heavy")
			return
		if state_time > DODGE_TIME + 0.22 or move_input.length() > 0.3:
			_enter(State.MOVE)
			_state_move(delta)


func _start_jump() -> void:
	_enter(State.AIR)
	velocity.y = JUMP_SPEED
	var d := world_dir(move_input)
	if d.length() > 0.2:
		facing = atan2(d.x, d.z)
	samurai.anim.speed_scale = 1.0
	samurai.play("Jump_Start", 0.05, 1.6)
	samurai.anim.seek(0.12, true)
	loco_anim = "Jump_Start"


func _start_fall() -> void:
	_enter(State.AIR)
	samurai.play("Jump", 0.2)
	loco_anim = "Jump"


func _state_air(delta: float) -> void:
	velocity.y -= GRAVITY * delta
	# controle no ar (menor que no chao)
	var dir := world_dir(move_input)
	var want := dir * (RUN_SPEED if move_input.length() > 0.6 else WALK_SPEED * 1.5)
	velocity.x = move_toward(velocity.x, want.x, 6.0 * delta)
	velocity.z = move_toward(velocity.z, want.z, 6.0 * delta)
	_face_towards(dir, delta, 5.0)
	if loco_anim == "Jump_Start" and state_time > 0.35:
		samurai.play("Jump", 0.25)
		loco_anim = "Jump"
	if state_time > 0.1 and is_on_floor():
		_enter(State.LAND)
		samurai.play("Jump_Land", 0.05, 1.5)
		samurai.anim.seek(0.08, true)
		loco_anim = ""


func _state_land(delta: float) -> void:
	velocity.x = move_toward(velocity.x, 0.0, 25.0 * delta)
	velocity.z = move_toward(velocity.z, 0.0, 25.0 * delta)
	if state_time > 0.18 and _try_actions():
		return
	if state_time > 0.45 or (state_time > 0.2 and move_input.length() > 0.3):
		_enter(State.MOVE)


# ------------------------------------------------------------------ golpes

func _check_hits(power: float) -> void:
	var base := samurai.blade_base()
	var tip := samurai.blade_tip()
	# a lamina anda ~0,5 m por quadro no corte: testa tambem o caminho entre
	# a posicao anterior e a atual
	var pb: Vector3 = base if _prev_blade.is_empty() else _prev_blade[0]
	var pt: Vector3 = tip if _prev_blade.is_empty() else _prev_blade[1]
	_prev_blade = [base, tip]
	var pts: Array[Vector3] = []
	for k in 5:
		var f := (k + 1) / 5.0
		var b := pb.lerp(base, f)
		var e := pt.lerp(tip, f)
		for i in 6:
			pts.append(b.lerp(e, (i + 1) / 6.0))
	for t in targets:
		if hit_this_swing.has(t):
			continue
		for p in pts:
			if t.contains(p):
				hit_this_swing[t] = true
				var dir: Vector3 = (t as Node3D).global_position - global_position
				t.hit(dir, power)
				_on_hit(t, power)
				break


func _on_hit(t: Node, power: float) -> void:
	# congelamento curto no impacto (hitstop): da peso ao golpe
	hitstop = 0.05 + 0.03 * power
	samurai.anim.speed_scale = 0.0
	velocity = Vector3.ZERO
	attack_landed.emit(t, power)
	if OS.has_feature("mobile"):
		Input.vibrate_handheld(int(25 + 15 * power))
