extends CharacterBody3D
## O guerreiro: movimento, pulo, esquiva (com invencibilidade), combo de espada,
## ataque pesado, ataque aereo, bloqueio/parry, skills, ferramentas e cura.

const FX = preload("res://scripts/fx.gd")
const CharModel = preload("res://scripts/char_model.gd")
const Projectile = preload("res://scripts/projectile.gd")

enum S { MOVE, AIR, DODGE, ATTACK, BLOCK, HEAL, HIT, DEAD, REST, THROW, PLUNGE, INTERACT }

const WALK := 3.2
const RUN := 6.2
const SPRINT := 9.2
const GRAVITY := 26.0
const JUMP_V := 10.2
const DODGE_TIME := 0.5
const DODGE_SPEED := 11.5

const LIGHT := [
	{"anim": "1H_Melee_Attack_Slice_Diagonal", "speed": 1.55, "hit": [0.36], "dmg": 22.0, "range": 2.7, "arc": 120.0, "lunge": 3.2, "cost": 13.0, "chain": 0.52, "poise": 18.0},
	{"anim": "1H_Melee_Attack_Slice_Horizontal", "speed": 1.55, "hit": [0.34], "dmg": 24.0, "range": 2.8, "arc": 140.0, "lunge": 3.2, "cost": 13.0, "chain": 0.52, "poise": 18.0},
	{"anim": "1H_Melee_Attack_Chop", "speed": 1.4, "hit": [0.42], "dmg": 34.0, "range": 2.8, "arc": 100.0, "lunge": 4.0, "cost": 16.0, "chain": 0.62, "poise": 32.0},
]
const HEAVY := {"anim": "1H_Melee_Attack_Stab", "speed": 1.25, "hit": [0.42], "dmg": 52.0, "range": 3.2, "arc": 70.0, "lunge": 7.5, "cost": 26.0, "chain": 0.75, "poise": 65.0, "heavy": true}
const SPIN := {"anim": "2H_Melee_Attack_Spin", "speed": 1.7, "hit": [0.28, 0.46, 0.64], "dmg": 20.0, "range": 3.6, "arc": 360.0, "lunge": 2.0, "cost": 10.0, "fp": 20.0, "chain": 0.85, "poise": 25.0, "armor": true, "skill": "spin"}
const SLAM := {"anim": "2H_Melee_Attack_Chop", "speed": 1.25, "hit": [0.5], "dmg": 58.0, "range": 5.5, "arc": 360.0, "lunge": 3.0, "cost": 10.0, "fp": 30.0, "chain": 0.85, "poise": 90.0, "armor": true, "skill": "slam"}

var state := S.MOVE
var t := 0.0                    # tempo no estado atual
var facing := 0.0               # yaw do modelo (+Z = frente)
var model: Node3D
var dead := false

var hp := 100.0
var stamina := 100.0
var fp := 60.0
var max_fp := 60.0
var flasks := 3
var knives := 12
var bombs := 3
var _stam_delay := 0.0
var _ghost_hp := 100.0

var lock_target: Node3D = null
var _atk: Dictionary = {}
var _combo := 0
var _hits_done := 0
var _hit_set := {}
var _buffer := ""
var _buffer_t := 0.0
var _dodge_dir := Vector3.ZERO
var _dodge_held := 0.0
var _sprinting := false
var _block_start := -10.0
var _iframes := false
var _air_time := 0.0
var _hitstun := 0.0
var _knock := Vector3.ZERO
var _heal_done := false
var _throw_kind := ""
var _throw_done := false
var _step_t := 0.0
var input_enabled := true
var on_rest_exit: Callable


func _ready() -> void:
	add_to_group("player")
	collision_layer = 2
	collision_mask = 1
	floor_snap_length = 0.4
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.45
	cap.height = 2.0
	cs.shape = cap
	cs.position = Vector3(0, 1.0, 0)
	add_child(cs)
	model = CharModel.new()
	add_child(model)
	model.setup("res://assets/characters/Knight.glb", ["1H_Sword", "Round_Shield", "Knight_Helmet", "Knight_Cape"])
	model.play("Idle")
	refill()


func refill() -> void:
	hp = Game.max_hp()
	_ghost_hp = hp
	stamina = Game.max_stamina()
	fp = max_fp
	flasks = Game.flasks_max
	knives = Game.knives_max
	bombs = Game.bombs_max


# ------------------------------------------------------------------ util
func forward() -> Vector3:
	return Vector3(sin(facing), 0, cos(facing))


func _move_input() -> Vector3:
	if not input_enabled:
		return Vector3.ZERO
	var v := Input.get_vector("move_left", "move_right", "move_forward", "move_back") + Game.touch_move
	if v.length() > 1.0:
		v = v.normalized()
	var rig = Game.camera_rig
	if rig == null:
		return Vector3(v.x, 0, v.y)
	return rig.right_flat() * v.x - rig.forward_flat() * v.y


func _face(dir: Vector3, delta: float, speed := 14.0) -> void:
	if dir.length() < 0.01:
		return
	var want := atan2(dir.x, dir.z)
	facing = lerp_angle(facing, want, clampf(speed * delta, 0.0, 1.0))


func _face_target_or(dir: Vector3, delta: float, speed := 14.0) -> void:
	if lock_target and is_instance_valid(lock_target) and not lock_target.dead:
		_face(lock_target.global_position - global_position, delta, speed)
	elif dir.length() > 0.01:
		_face(dir, delta, speed)
	else:
		_auto_aim(delta, speed)


## Mira leve: vira para o inimigo mais proximo a frente ao atacar.
func _auto_aim(delta: float, speed: float) -> void:
	var best: Node3D = null
	var best_d := 4.5
	for e in get_tree().get_nodes_in_group("enemies"):
		if e.dead:
			continue
		var to: Vector3 = e.global_position - global_position
		to.y = 0
		var d := to.length()
		if d < best_d and forward().dot(to.normalized()) > 0.2:
			best = e
			best_d = d
	if best:
		_face(best.global_position - global_position, delta, speed)


func _set_state(s: int) -> void:
	state = s
	t = 0.0
	_iframes = false


func _use_stamina(n: float) -> bool:
	if stamina <= 0.0:
		return false
	stamina -= n
	_stam_delay = 0.7
	return true


func is_attacking() -> bool:
	return state == S.ATTACK or state == S.PLUNGE


func is_resting() -> bool:
	return state == S.REST


func busy() -> bool:
	return state in [S.DEAD, S.REST, S.HIT]


# ------------------------------------------------------------------ entrada com buffer
func _read_buffer() -> void:
	if not input_enabled:
		return
	for a in ["attack", "heavy", "jump", "skill1", "skill2", "tool1", "tool2", "heal", "interact"]:
		if Input.is_action_just_pressed(a):
			_buffer = a
			_buffer_t = 0.35
	if Input.is_action_just_pressed("dodge"):
		_dodge_held = 0.0001
	if Input.is_action_pressed("dodge") and _dodge_held > 0.0:
		_dodge_held += get_physics_process_delta_time()
	if Input.is_action_just_released("dodge"):
		if _dodge_held > 0.0 and _dodge_held < 0.28:
			_buffer = "dodge"
			_buffer_t = 0.3
		_dodge_held = 0.0
	_sprinting = Input.is_action_pressed("dodge") and _dodge_held >= 0.28
	if Input.is_action_just_pressed("lock"):
		toggle_lock()


func _take(a: String) -> bool:
	if _buffer == a and _buffer_t > 0.0:
		_buffer = ""
		return true
	return false


func toggle_lock() -> void:
	if lock_target:
		lock_target = null
	else:
		lock_target = _find_lock_target()
	if Game.camera_rig:
		Game.camera_rig.lock_target = lock_target


func _find_lock_target() -> Node3D:
	var rig = Game.camera_rig
	var best: Node3D = null
	var best_score := 1e9
	for e in get_tree().get_nodes_in_group("enemies"):
		if e.dead:
			continue
		var to: Vector3 = e.global_position - global_position
		var d := to.length()
		if d > 22.0:
			continue
		var view: Vector3 = rig.forward_flat() if rig else forward()
		var ang := view.angle_to(Vector3(to.x, 0, to.z).normalized())
		var score := d + ang * 12.0
		if score < best_score:
			best_score = score
			best = e
	return best


# ------------------------------------------------------------------ loop
func _physics_process(delta: float) -> void:
	t += delta
	_buffer_t -= delta
	_read_buffer()
	if lock_target and (not is_instance_valid(lock_target) or lock_target.dead or lock_target.global_position.distance_to(global_position) > 28.0):
		lock_target = null
		if Game.camera_rig:
			Game.camera_rig.lock_target = null
	_regen(delta)

	match state:
		S.MOVE: _st_move(delta)
		S.AIR: _st_air(delta)
		S.DODGE: _st_dodge(delta)
		S.ATTACK: _st_attack(delta)
		S.BLOCK: _st_block(delta)
		S.HEAL: _st_heal(delta)
		S.HIT: _st_hit(delta)
		S.DEAD: _st_dead(delta)
		S.REST: _st_rest(delta)
		S.THROW: _st_throw(delta)
		S.PLUNGE: _st_plunge(delta)
		S.INTERACT: _st_interact(delta)

	if not is_on_floor() and state != S.PLUNGE:
		velocity.y -= GRAVITY * delta
	elif state != S.AIR and velocity.y < 0.0:
		velocity.y = -2.0
	_separate_from_enemies()
	move_and_slide()
	model.rotation.y = facing
	if global_position.y < -25.0 and not dead:
		take_hit(9999.0, global_position, 999.0, null, "fall")


func _regen(delta: float) -> void:
	_stam_delay -= delta
	var blocking := state == S.BLOCK
	if _stam_delay <= 0.0 and not _sprinting:
		stamina = min(Game.max_stamina(), stamina + (14.0 if blocking else 38.0) * delta)
	fp = min(max_fp, fp + 1.2 * delta)
	_ghost_hp = move_toward(_ghost_hp, hp, 40.0 * delta) if _ghost_hp > hp else hp


func _separate_from_enemies() -> void:
	for e in get_tree().get_nodes_in_group("enemies"):
		if e.dead:
			continue
		var to: Vector3 = global_position - e.global_position
		to.y = 0
		var d := to.length()
		var min_d: float = 0.5 + e.body_radius
		if d < min_d and d > 0.001:
			velocity += to / d * (min_d - d) * 12.0


# ------------------------------------------------------------------ estados
func _ground_actions() -> bool:
	## Acoes possiveis a partir do chao. Retorna true se trocou de estado.
	if _take("dodge"):
		return _start_dodge()
	if _take("jump") and _use_stamina(8.0):
		velocity.y = JUMP_V
		var mv := _move_input()
		velocity.x = mv.x * RUN
		velocity.z = mv.z * RUN
		model.play("Jump_Start", 0.08, 1.4)
		Game.sfx("jump", null, -6.0)
		_set_state(S.AIR)
		return true
	if _take("attack"):
		return _start_attack(LIGHT[0], 0)
	if _take("heavy"):
		return _start_attack(HEAVY, -1)
	if _take("skill1"):
		return _start_skill(SPIN)
	if _take("skill2"):
		return _start_skill(SLAM)
	if _take("tool1"):
		return _start_throw("knife")
	if _take("tool2"):
		return _start_throw("bomb")
	if _take("heal"):
		if flasks > 0:
			flasks -= 1
			_heal_done = false
			model.play("Use_Item", 0.1, 1.35, true)
			_set_state(S.HEAL)
			return true
		Game.hud.notify("Sem frascos de Estus")
	if _take("interact"):
		if Game.main.try_interact():
			return true
	if input_enabled and Input.is_action_pressed("block"):
		_block_start = Time.get_ticks_msec() / 1000.0
		model.play("Block", 0.08, 1.6, true)
		_set_state(S.BLOCK)
		return true
	return false


func _st_move(delta: float) -> void:
	if not is_on_floor():
		_air_time += delta
		if _air_time > 0.2:
			model.play("Jump_Idle", 0.2)
			_set_state(S.AIR)
			return
	else:
		_air_time = 0.0
	if _ground_actions():
		return
	var mv := _move_input()
	var amount := mv.length()
	var locked := lock_target != null and is_instance_valid(lock_target)
	var speed := WALK if amount < 0.55 else RUN
	if _sprinting and amount > 0.3 and stamina > 0.0:
		speed = SPRINT
		stamina -= 14.0 * delta
		_stam_delay = 0.5
	var want: Vector3 = mv.normalized() * speed * min(1.0, amount * 1.6) if amount > 0.08 else Vector3.ZERO
	velocity.x = move_toward(velocity.x, want.x, 60.0 * delta)
	velocity.z = move_toward(velocity.z, want.z, 60.0 * delta)
	if locked and speed != SPRINT:
		_face(lock_target.global_position - global_position, delta, 12.0)
	else:
		_face(mv, delta, 12.0)
	# Animacao de locomocao.
	var flat := Vector3(velocity.x, 0, velocity.z)
	var spd := flat.length()
	if spd < 0.4:
		model.play("Idle", 0.2)
	elif locked and speed != SPRINT:
		var fwd := forward()
		var right := fwd.cross(Vector3.UP)
		var f := flat.dot(fwd)
		var s := flat.dot(right)
		if absf(f) >= absf(s):
			model.play("Running_A" if f > 0 else "Walking_Backwards", 0.2, clampf(spd / RUN, 0.6, 1.4) * (1.0 if f > 0 else 1.3))
		else:
			model.play("Running_Strafe_Right" if s > 0 else "Running_Strafe_Left", 0.2, clampf(spd / RUN, 0.7, 1.3))
	elif spd < WALK + 0.5:
		model.play("Walking_A", 0.2, spd / WALK * 0.95)
	else:
		model.play("Running_A", 0.2, spd / RUN * 1.05)
	_step_t -= delta * spd
	if _step_t <= 0.0 and spd > 1.0:
		_step_t = 2.6
		Game.sfx("step", null, -16.0, 0.2)


func _st_air(delta: float) -> void:
	var mv := _move_input()
	velocity.x = move_toward(velocity.x, mv.x * RUN, 12.0 * delta)
	velocity.z = move_toward(velocity.z, mv.z * RUN, 12.0 * delta)
	_face(mv, delta, 6.0)
	if t > 0.25 and model.current == "Jump_Start":
		model.play("Jump_Idle", 0.15)
	if _take("attack") and t > 0.08:
		# Ataque aereo: desce golpeando.
		_hit_set.clear()
		model.play("1H_Melee_Attack_Chop", 0.08, 1.8, true)
		velocity.y = min(velocity.y, -4.0)
		Game.sfx("swing_heavy", null, -2.0)
		_set_state(S.PLUNGE)
		return
	if is_on_floor() and t > 0.05:
		model.play("Jump_Land", 0.08, 1.8)
		Game.sfx("land", null, -8.0)
		_air_time = 0.0
		_set_state(S.MOVE)


func _st_plunge(delta: float) -> void:
	velocity.y -= GRAVITY * 1.6 * delta
	velocity.x = move_toward(velocity.x, 0, 4.0 * delta)
	velocity.z = move_toward(velocity.z, 0, 4.0 * delta)
	if is_on_floor() and t > 0.05:
		var r := 3.2
		FX.ring(global_position, r, Color(1.0, 0.8, 0.4, 0.9), 0.35)
		FX.burst(global_position + forward(), Color(0.8, 0.7, 0.55, 0.8), 18, 4.0, 0.5, 0.7, 3.0, false)
		Game.sfx("slam", null, -3.0)
		Game.camera_rig.shake(0.35)
		_area_damage(r, 40.0 * Game.damage_mult(), 55.0)
		_atk = {"chain": 0.0}
		model.play("Jump_Land", 0.05, 1.5)
		velocity = Vector3.ZERO
		_set_state(S.MOVE)
		_stam_delay = 0.4


func _start_dodge() -> bool:
	if not _use_stamina(18.0):
		return false
	var mv := _move_input()
	var locked := lock_target != null and is_instance_valid(lock_target)
	var anim := "Dodge_Forward"
	if mv.length() < 0.1:
		_dodge_dir = -forward()
		anim = "Dodge_Backward"
	else:
		_dodge_dir = mv.normalized()
		if locked:
			_face(lock_target.global_position - global_position, 1.0, 1.0)
			var fwd := forward()
			var right := fwd.cross(Vector3.UP)
			var f := _dodge_dir.dot(fwd)
			var s := _dodge_dir.dot(right)
			if absf(f) >= absf(s):
				anim = "Dodge_Forward" if f > 0 else "Dodge_Backward"
			else:
				anim = "Dodge_Right" if s > 0 else "Dodge_Left"
		else:
			facing = atan2(_dodge_dir.x, _dodge_dir.z)
	model.play(anim, 0.05, model.length(anim) / DODGE_TIME, true)
	Game.sfx("roll", null, -4.0)
	_set_state(S.DODGE)
	return true


func _st_dodge(delta: float) -> void:
	_iframes = t > 0.03 and t < 0.36
	var k := 1.0 - clampf(t / DODGE_TIME, 0.0, 1.0)
	var sp := DODGE_SPEED * (0.35 + 0.65 * k)
	velocity.x = _dodge_dir.x * sp
	velocity.z = _dodge_dir.z * sp
	if t >= DODGE_TIME:
		_iframes = false
		velocity.x *= 0.3
		velocity.z *= 0.3
		_set_state(S.MOVE)
	elif t > DODGE_TIME * 0.7 and _buffer_t > 0.0 and _buffer in ["attack", "dodge"]:
		# Ataque rolando / esquiva encadeada.
		_iframes = false
		if _take("attack"):
			_start_attack(LIGHT[1], 1)
		elif _take("dodge"):
			_start_dodge()


func _start_attack(atk: Dictionary, combo_index: int) -> bool:
	if not _use_stamina(atk.cost):
		return false
	_atk = atk
	_combo = combo_index
	_hits_done = 0
	_hit_set.clear()
	_face_target_or(_move_input(), 1.0, 1.0)
	model.play(atk.anim, 0.08, atk.speed, true)
	Game.sfx("swing_heavy" if atk.get("heavy", false) else "swing", null, -3.0)
	_set_state(S.ATTACK)
	return true


func _start_skill(atk: Dictionary) -> bool:
	if fp < atk.fp:
		Game.hud.notify("FP insuficiente")
		return false
	if not _start_attack(atk, -2):
		return false
	fp -= atk.fp
	model.flash(Color(1.0, 0.7, 0.3, 0.7), 0.4)
	Game.sfx("spin" if atk.skill == "spin" else "swing_heavy", null, -1.0)
	return true


func _st_attack(delta: float) -> void:
	var dur: float = model.length(_atk.anim) / _atk.speed
	var frac := t / dur
	# Avanco (lunge) durante o golpe.
	var hits: Array = _atk.hit
	var lunge_win: bool = frac < hits[0] + 0.05
	var lunge: float = _atk.lunge if lunge_win else 0.0
	if lock_target and is_instance_valid(lock_target) and lunge_win:
		var dist := global_position.distance_to(lock_target.global_position)
		if dist < 1.6:
			lunge = 0.0
		_face(lock_target.global_position - global_position, delta, 10.0)
	elif frac < hits[0]:
		_face_target_or(_move_input(), delta, 6.0)
	var f := forward() * lunge
	velocity.x = move_toward(velocity.x, f.x, 50.0 * delta)
	velocity.z = move_toward(velocity.z, f.z, 50.0 * delta)
	# Momento(s) de acerto.
	while _hits_done < hits.size() and frac >= hits[_hits_done]:
		_hits_done += 1
		_hit_set.clear()
		_do_hit()
	# Encadeamento de combo.
	if frac >= _atk.chain:
		if _combo >= 0 and _take("attack"):
			var nxt := (_combo + 1) % LIGHT.size()
			_start_attack(LIGHT[nxt], nxt)
			return
		if _take("dodge"):
			_start_dodge()
			return
		if _take("heavy"):
			_start_attack(HEAVY, -1)
			return
		if _take("skill1"):
			_start_skill(SPIN)
			return
		if _take("skill2"):
			_start_skill(SLAM)
			return
	if frac >= 0.92:
		_set_state(S.MOVE)


func _do_hit() -> void:
	var dmg: float = _atk.dmg * Game.damage_mult()
	if _atk.get("skill", "") == "slam":
		FX.ring(global_position + forward() * 1.5, _atk.range, Color(1.0, 0.55, 0.2, 0.95), 0.45)
		FX.burst(global_position + forward() * 1.5, Color(0.8, 0.65, 0.5, 0.8), 30, 7.0, 0.6, 0.8, 4.0, false)
		FX.flash_light(global_position + Vector3.UP, Color(1, 0.6, 0.3), 5.0, 0.35, 10.0)
		Game.sfx("slam")
		Game.camera_rig.shake(0.6)
		_area_damage(_atk.range, dmg, _atk.poise, global_position + forward() * 1.5)
		return
	if _atk.get("skill", "") == "spin":
		FX.ring(global_position, _atk.range * 0.9, Color(0.8, 0.9, 1.0, 0.7), 0.25)
	_melee(dmg, _atk.range, _atk.arc, _atk.poise)


func _melee(dmg: float, rng: float, arc: float, poise: float) -> void:
	var any := false
	for e in get_tree().get_nodes_in_group("enemies"):
		if e.dead or _hit_set.has(e):
			continue
		var to: Vector3 = e.global_position - global_position
		to.y = 0
		var d := to.length()
		if d > rng + e.body_radius:
			continue
		if arc < 360.0 and d > 0.3 and rad_to_deg(forward().angle_to(to.normalized())) > arc * 0.5:
			continue
		_hit_set[e] = true
		e.take_hit(dmg, global_position, poise, self, "melee")
		fp = min(max_fp, fp + 3.0)
		any = true
	if any:
		Game.main.hitstop(0.06 if poise < 50 else 0.1)
		Game.camera_rig.shake(0.18 if poise < 50 else 0.32)
	for b in get_tree().get_nodes_in_group("breakable"):
		if is_instance_valid(b) and b.global_position.distance_to(global_position + forward()) < rng:
			b.smash()


func _area_damage(r: float, dmg: float, poise: float, center: Vector3 = Vector3.INF) -> void:
	var c := global_position if center == Vector3.INF else center
	for e in get_tree().get_nodes_in_group("enemies"):
		if e.dead or _hit_set.has(e):
			continue
		if e.global_position.distance_to(c) < r + e.body_radius:
			_hit_set[e] = true
			e.take_hit(dmg, c, poise, self, "area")
	for b in get_tree().get_nodes_in_group("breakable"):
		if is_instance_valid(b) and b.global_position.distance_to(c) < r:
			b.smash()
	Game.main.hitstop(0.08)


func _st_block(delta: float) -> void:
	var mv := _move_input()
	velocity.x = move_toward(velocity.x, mv.x * WALK * 0.7, 30.0 * delta)
	velocity.z = move_toward(velocity.z, mv.z * WALK * 0.7, 30.0 * delta)
	_face_target_or(mv, delta, 8.0)
	if t > 0.2 and model.current == "Block":
		model.play("Blocking", 0.1)
	if not (input_enabled and Input.is_action_pressed("block")):
		model.play("Idle", 0.15)
		_set_state(S.MOVE)
		return
	if _take("attack"):
		# Contra-ataque com escudo levantado.
		_start_attack(LIGHT[0], 0)
	elif _take("dodge"):
		_start_dodge()


func _st_heal(delta: float) -> void:
	var mv := _move_input()
	velocity.x = move_toward(velocity.x, mv.x * WALK * 0.5, 30.0 * delta)
	velocity.z = move_toward(velocity.z, mv.z * WALK * 0.5, 30.0 * delta)
	var dur: float = model.length("Use_Item") / 1.35
	if not _heal_done and t > dur * 0.45:
		_heal_done = true
		hp = min(Game.max_hp(), hp + Game.max_hp() * 0.45)
		_ghost_hp = hp
		FX.rise(self, Color(1.0, 0.75, 0.3, 1.0), 30)
		FX.flash_light(global_position + Vector3.UP, Color(1.0, 0.7, 0.3), 3.0, 0.6, 6.0)
		model.flash(Color(1.0, 0.8, 0.4, 0.6), 0.5)
		Game.sfx("heal")
	if t > dur * 0.9:
		_set_state(S.MOVE)


func _start_throw(kind: String) -> bool:
	if kind == "knife" and knives <= 0:
		Game.hud.notify("Sem facas de arremesso")
		return false
	if kind == "bomb" and bombs <= 0:
		Game.hud.notify("Sem bombas de fogo")
		return false
	if not _use_stamina(10.0):
		return false
	_throw_kind = kind
	_throw_done = false
	_face_target_or(_move_input(), 1.0, 1.0)
	model.play("Throw", 0.08, 1.8, true)
	_set_state(S.THROW)
	return true


func _st_throw(delta: float) -> void:
	velocity.x = move_toward(velocity.x, 0, 30.0 * delta)
	velocity.z = move_toward(velocity.z, 0, 30.0 * delta)
	var dur: float = model.length("Throw") / 1.8
	if t < dur * 0.4:
		_face_target_or(_move_input(), delta, 10.0)
	if not _throw_done and t > dur * 0.42:
		_throw_done = true
		var origin := global_position + Vector3.UP * 1.6 + forward() * 0.6
		var aim := forward()
		var target_pos := Vector3.INF
		if lock_target and is_instance_valid(lock_target):
			target_pos = lock_target.global_position + Vector3.UP * lock_target.body_height * 0.55
		else:
			var best = null
			var best_d := 18.0
			for e in get_tree().get_nodes_in_group("enemies"):
				if e.dead:
					continue
				var to: Vector3 = e.global_position - global_position
				if to.length() < best_d and forward().dot(Vector3(to.x, 0, to.z).normalized()) > 0.8:
					best = e
					best_d = to.length()
			if best:
				target_pos = best.global_position + Vector3.UP * best.body_height * 0.55
		Game.sfx("throw", null, -3.0)
		if _throw_kind == "knife":
			knives -= 1
			if target_pos != Vector3.INF:
				aim = (target_pos - origin).normalized()
			Projectile.spawn("knife", origin, aim * 28.0, 30.0 * Game.damage_mult(), true, self)
		else:
			bombs -= 1
			var dist := 9.0
			if target_pos != Vector3.INF:
				dist = clampf(Vector3(target_pos.x - origin.x, 0, target_pos.z - origin.z).length(), 3.0, 16.0)
			var tflight := 0.75
			var vel := forward() * (dist / tflight)
			vel.y = 0.5 * 22.0 * tflight - 1.4 / tflight
			Projectile.spawn("bomb", origin, vel, 70.0 * Game.damage_mult(), true, self)
	if t > dur * 0.85:
		_set_state(S.MOVE)


func _st_hit(delta: float) -> void:
	velocity.x = _knock.x
	velocity.z = _knock.z
	_knock = _knock.move_toward(Vector3.ZERO, 30.0 * delta)
	if t >= _hitstun:
		_set_state(S.MOVE)
	elif t > _hitstun * 0.6 and _take("dodge"):
		_start_dodge()


func _st_dead(delta: float) -> void:
	velocity.x = move_toward(velocity.x, 0, 20.0 * delta)
	velocity.z = move_toward(velocity.z, 0, 20.0 * delta)


func _st_rest(delta: float) -> void:
	velocity = Vector3(0, velocity.y, 0)
	if t > 0.9 and model.current == "Sit_Floor_Down":
		model.play("Sit_Floor_Idle", 0.2)


func _st_interact(delta: float) -> void:
	velocity.x = 0
	velocity.z = 0
	if t > 0.8:
		_set_state(S.MOVE)


func play_interact() -> void:
	model.play("Interact", 0.1, 1.4, true)
	_set_state(S.INTERACT)


func sit_rest(at: Vector3) -> void:
	_face(at - global_position, 1.0, 1.0)
	model.play("Sit_Floor_Down", 0.2, 1.2, true)
	velocity = Vector3.ZERO
	_set_state(S.REST)


func stand_up() -> void:
	model.play("Sit_Floor_StandUp", 0.15, 1.3, true)
	_set_state(S.INTERACT)


func cheer() -> void:
	model.play("Cheer", 0.2, 1.0, true)
	_set_state(S.INTERACT)
	t = -2.0


# ------------------------------------------------------------------ dano
func take_hit(amount: float, from_pos: Vector3, poise: float, attacker: Node, kind := "melee") -> void:
	if dead or state == S.REST:
		return
	if _iframes or has_meta("god"):
		return
	var to_att := from_pos - global_position
	to_att.y = 0
	var front := forward().dot(to_att.normalized()) > 0.25 if to_att.length() > 0.01 else true
	if state == S.BLOCK and front and kind != "fall" and kind != "slam":
		var now := Time.get_ticks_msec() / 1000.0
		if now - _block_start < 0.22 and kind == "melee" and attacker and attacker.has_method("parried"):
			# PARRY!
			attacker.parried()
			FX.sparks(global_position + Vector3.UP * 1.3 + forward() * 0.6, Color(1, 1, 0.7, 1), 26)
			Game.sfx("parry", null, 2.0)
			Game.hud.notify("PARRY!", Color(1, 0.9, 0.5))
			Input.vibrate_handheld(60)
			Game.main.hitstop(0.14)
			Game.camera_rig.shake(0.3)
			model.play("Block_Attack", 0.05, 1.4, true)
			fp = min(max_fp, fp + 15.0)
			return
		var cost := amount * 1.1
		stamina -= cost
		_stam_delay = 0.8
		FX.sparks(global_position + Vector3.UP * 1.3 + forward() * 0.6, Color(1, 0.85, 0.5, 1), 12)
		Game.sfx("block", null, -2.0)
		_knock = -to_att.normalized() * 4.0
		velocity.x = _knock.x
		velocity.z = _knock.z
		if stamina > 0.0:
			model.play("Block_Hit", 0.05, 1.5, true)
			hp -= amount * 0.1
			if hp <= 0.0:
				_die()
			return
		# Guarda quebrada.
		Game.hud.notify("Guarda quebrada!", Color(1, 0.5, 0.4))
		amount *= 0.6
		poise = 999.0
	hp -= amount
	Game.hud.damage_number(global_position + Vector3.UP * 2.2, amount, Color(1, 0.35, 0.3))
	FX.hit_player(global_position + Vector3.UP * 1.2)
	model.flash(Color(1, 0.2, 0.2, 0.7), 0.25)
	Game.sfx("hurt", null, -2.0)
	Game.camera_rig.shake(0.35)
	Input.vibrate_handheld(45)
	if hp <= 0.0:
		_die()
		return
	var armored: bool = state == S.ATTACK and _atk.get("armor", false)
	if armored and poise < 80.0:
		return
	_knock = -to_att.normalized() * (3.0 if poise < 40.0 else 8.0)
	_hitstun = 0.35 if poise < 40.0 else 0.65
	model.play("Hit_A" if poise < 40.0 else "Hit_B", 0.05, 1.5, true)
	_set_state(S.HIT)


func _die() -> void:
	hp = 0.0
	dead = true
	lock_target = null
	if Game.camera_rig:
		Game.camera_rig.lock_target = null
	model.play("Death_A", 0.1, 0.9, true)
	Game.sfx("death")
	_set_state(S.DEAD)
	Game.main.on_player_died()


func revive_at(pos: Vector3, yaw: float) -> void:
	dead = false
	global_position = pos
	velocity = Vector3.ZERO
	facing = yaw
	refill()
	model.play("Idle", 0.0, 1.0, true)
	_set_state(S.MOVE)
