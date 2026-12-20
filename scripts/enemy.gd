extends CharacterBody3D
## Inimigo com IA souls-like. O tipo (`kind`) define modelo, atributos e ataques.

const FX = preload("res://scripts/fx.gd")
const CharModel = preload("res://scripts/char_model.gd")
const Projectile = preload("res://scripts/projectile.gd")

enum S { IDLE, DORMANT, WAKE, CHASE, CIRCLE, ATTACK, RECOVER, HIT, STAGGER, BLOCK, DODGE, RETURN, ROAR, DEAD }

const W := "res://assets/weapons/"
const C := "res://assets/characters/"

const KINDS := {
	"minion": {
		"name": "Esqueleto", "model": C + "Skeleton_Minion.glb", "keep": [],
		"attach": {"handslot.r": W + "Skeleton_Blade.gltf"},
		"hp": 70.0, "souls": 35, "walk": 1.8, "run": 4.0, "poise": 15.0, "radius": 0.5, "height": 2.1,
		"aggro": 13.0, "flinch": true, "skeleton": true,
		"anims": {"idle": "Idle", "combat": "Idle_Combat", "walk": "Walking_D_Skeletons", "run": "Running_C", "death": "Death_C_Skeletons"},
		"attacks": [
			{"anim": "1H_Melee_Attack_Chop", "speed": 1.0, "hit": [0.5], "dmg": 14.0, "range": 2.3, "arc": 100.0, "lunge": 2.5, "cd": 1.6, "poise": 25.0},
			{"anim": "1H_Melee_Attack_Slice_Diagonal", "speed": 1.05, "hit": [0.45], "dmg": 12.0, "range": 2.3, "arc": 120.0, "lunge": 2.0, "cd": 1.4, "poise": 20.0},
		],
	},
	"warrior": {
		"name": "Guerreiro Esqueleto", "model": C + "Skeleton_Warrior.glb", "keep": [],
		"attach": {"handslot.r": W + "Skeleton_Blade.gltf", "handslot.l": W + "Skeleton_Shield_Large_A.gltf"},
		"hp": 160.0, "souls": 95, "walk": 2.0, "run": 4.3, "poise": 45.0, "radius": 0.55, "height": 2.2,
		"aggro": 14.0, "block": 0.5, "circle": true, "skeleton": true,
		"anims": {"idle": "Idle", "combat": "Idle_Combat", "walk": "Walking_D_Skeletons", "run": "Running_A", "death": "Death_C_Skeletons"},
		"attacks": [
			{"anim": "1H_Melee_Attack_Chop", "speed": 1.05, "hit": [0.48], "dmg": 20.0, "range": 2.5, "arc": 100.0, "lunge": 3.0, "cd": 1.5, "poise": 30.0},
			{"anim": "1H_Melee_Attack_Stab", "speed": 1.1, "hit": [0.42], "dmg": 24.0, "range": 3.6, "min": 2.0, "arc": 60.0, "lunge": 7.0, "cd": 2.5, "poise": 40.0},
			{"anim": "1H_Melee_Attack_Jump_Chop", "speed": 1.0, "hit": [0.55], "dmg": 28.0, "range": 6.5, "min": 4.0, "arc": 90.0, "leap": true, "cd": 5.0, "poise": 50.0},
		],
	},
	"mage": {
		"name": "Mago Esqueleto", "model": C + "Skeleton_Mage.glb", "keep": [],
		"attach": {"handslot.r": W + "Skeleton_Staff.gltf"},
		"hp": 60.0, "souls": 75, "walk": 2.0, "run": 3.8, "poise": 15.0, "radius": 0.5, "height": 2.1,
		"aggro": 17.0, "flinch": true, "ranged": true, "keep_dist": 8.0, "skeleton": true,
		"anims": {"idle": "Idle", "combat": "Spellcasting", "walk": "Walking_D_Skeletons", "run": "Running_A", "death": "Death_C_Skeletons"},
		"attacks": [
			{"anim": "Spellcast_Shoot", "speed": 0.9, "hit": [0.45], "dmg": 18.0, "range": 16.0, "min": 3.0, "type": "cast", "cd": 2.4},
			{"anim": "1H_Melee_Attack_Stab", "speed": 1.0, "hit": [0.45], "dmg": 10.0, "range": 2.2, "arc": 80.0, "lunge": 2.0, "cd": 1.8, "poise": 20.0},
		],
	},
	"rogue": {
		"name": "Ladino Renegado", "model": C + "Rogue.glb", "keep": ["Knife", "Knife_Offhand", "Rogue_Cape"], "attach": {},
		"hp": 110.0, "souls": 120, "walk": 2.4, "run": 5.8, "poise": 25.0, "radius": 0.5, "height": 2.1,
		"aggro": 14.0, "dodge": 0.55, "circle": true,
		"anims": {"idle": "Idle", "combat": "Idle", "walk": "Walking_B", "run": "Running_B", "death": "Death_B"},
		"attacks": [
			{"anim": "Dualwield_Melee_Attack_Stab", "speed": 1.35, "hit": [0.4], "dmg": 13.0, "range": 2.4, "arc": 80.0, "lunge": 4.5, "cd": 0.9, "poise": 15.0},
			{"anim": "Dualwield_Melee_Attack_Slice", "speed": 1.3, "hit": [0.3, 0.55], "dmg": 11.0, "range": 2.4, "arc": 130.0, "lunge": 3.0, "cd": 1.1, "poise": 15.0},
			{"anim": "Dualwield_Melee_Attack_Chop", "speed": 1.25, "hit": [0.45], "dmg": 16.0, "range": 2.4, "arc": 100.0, "lunge": 3.0, "cd": 1.3, "poise": 25.0},
		],
	},
	"barbarian": {
		"name": "Barbaro Saqueador", "model": C + "Barbarian.glb", "keep": ["2H_Axe", "Barbarian_Hat", "Barbarian_Cape"], "attach": {},
		"hp": 280.0, "souls": 240, "walk": 2.0, "run": 4.6, "poise": 95.0, "radius": 0.6, "height": 2.3,
		"aggro": 13.0, "circle": true,
		"anims": {"idle": "2H_Melee_Idle", "combat": "2H_Melee_Idle", "walk": "Walking_A", "run": "Running_A", "death": "Death_A"},
		"attacks": [
			{"anim": "2H_Melee_Attack_Chop", "speed": 0.95, "hit": [0.5], "dmg": 36.0, "range": 2.9, "arc": 80.0, "lunge": 3.5, "cd": 2.0, "poise": 70.0, "tell": true},
			{"anim": "2H_Melee_Attack_Slice", "speed": 1.0, "hit": [0.45], "dmg": 30.0, "range": 3.0, "arc": 170.0, "lunge": 3.0, "cd": 1.8, "poise": 55.0},
			{"anim": "2H_Melee_Attack_Spin", "speed": 1.15, "hit": [0.3, 0.48, 0.66], "dmg": 18.0, "range": 3.2, "arc": 360.0, "lunge": 3.0, "cd": 4.0, "poise": 40.0, "tell": true},
		],
	},
	"boss": {
		"name": "Valdrak, o Rei Dragao de Ossos", "model": C + "Skeleton_Warrior.glb", "keep": [],
		"attach": {"handslot.r": W + "Skeleton_Axe.gltf", "handslot.l": W + "Skeleton_Shield_Large_A.gltf"},
		"hp": 1700.0, "souls": 4000, "walk": 2.4, "run": 5.6, "poise": 99999.0, "radius": 1.1, "height": 4.6,
		"aggro": 0.0, "scale": 2.1, "boss": true, "skeleton": true,
		"anims": {"idle": "Idle_Combat", "combat": "Idle_Combat", "walk": "Walking_D_Skeletons", "run": "Running_A", "death": "Death_C_Skeletons"},
		"attacks": [
			{"anim": "1H_Melee_Attack_Chop", "speed": 0.85, "hit": [0.5], "dmg": 40.0, "range": 4.6, "arc": 90.0, "lunge": 4.0, "cd": 1.8, "poise": 70.0, "tell": true},
			{"anim": "1H_Melee_Attack_Slice_Horizontal", "speed": 0.85, "hit": [0.45], "dmg": 32.0, "range": 4.8, "arc": 180.0, "lunge": 3.0, "cd": 1.6, "poise": 55.0},
			{"anim": "2H_Melee_Attack_Spin", "speed": 1.0, "hit": [0.3, 0.48, 0.66], "dmg": 22.0, "range": 4.8, "arc": 360.0, "lunge": 4.0, "cd": 6.0, "poise": 45.0, "tell": true},
			{"anim": "1H_Melee_Attack_Jump_Chop", "speed": 0.8, "hit": [0.55], "dmg": 48.0, "range": 16.0, "min": 6.0, "type": "slam", "leap": true, "radius": 6.0, "cd": 7.0, "poise": 90.0, "tell": true},
			{"anim": "2H_Melee_Attack_Chop", "speed": 0.8, "hit": [0.52], "dmg": 44.0, "range": 4.0, "type": "slam", "radius": 5.0, "cd": 8.0, "poise": 90.0, "tell": true, "phase": 2},
			{"anim": "Spellcast_Summon", "speed": 1.0, "hit": [0.6], "range": 30.0, "type": "summon", "cd": 22.0, "phase": 2},
		],
	},
}

var kind := "minion"
var cfg: Dictionary
var model: Node3D
var agent: NavigationAgent3D
var state := S.IDLE
var t := 0.0
var facing := 0.0
var dead := false
var hp := 100.0
var max_hp := 100.0
var body_radius := 0.5
var body_height := 2.1
var spawn_pos := Vector3.ZERO
var spawn_yaw := 0.0
var dormant := false
var summoned := false
var active := true        # chefe so luta quando ativado
var phase := 1
var show_bar_t := 0.0
var display_name := ""

var _atk: Dictionary = {}
var _hits_done := 0
var _cds := {}
var _poise_acc := 0.0
var _poise_t := 0.0
var _stun := 0.0
var _knock := Vector3.ZERO
var _react_cd := 0.0
var _iframes := false
var _dodge_dir := Vector3.ZERO
var _circle_dir := 1.0
var _circle_time := 0.0
var _repath := 0.0
var _los_t := 0.0
var _has_los := false
var _leap_target := Vector3.ZERO
var _speed_mult := 1.0
var _sink := 0.0


func setup(k: String, pos: Vector3, yaw := 0.0, is_dormant := false) -> void:
	kind = k
	cfg = KINDS[k]
	spawn_pos = pos
	spawn_yaw = yaw
	dormant = is_dormant
	display_name = cfg.name


func _ready() -> void:
	add_to_group("enemies")
	collision_layer = 4
	collision_mask = 1
	var sc: float = cfg.get("scale", 1.0)
	body_radius = cfg.radius
	body_height = cfg.height
	max_hp = cfg.hp
	hp = max_hp
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = min(body_radius, 0.9)
	cap.height = max(body_height * 0.9, cap.radius * 2.0 + 0.1)
	cs.shape = cap
	cs.position = Vector3(0, cap.height * 0.5, 0)
	add_child(cs)
	model = CharModel.new()
	add_child(model)
	model.setup(cfg.model, cfg.keep, cfg.attach)
	model.scale = Vector3.ONE * sc
	agent = NavigationAgent3D.new()
	agent.radius = body_radius
	agent.height = body_height
	agent.path_desired_distance = 0.8
	agent.target_desired_distance = 0.6
	add_child(agent)
	global_position = spawn_pos
	facing = spawn_yaw
	model.rotation.y = facing
	if cfg.get("boss", false):
		active = false
	if dormant:
		model.play("Skeletons_Inactive_Floor_Pose", 0.0)
		_set_state(S.DORMANT)
	else:
		model.play(cfg.anims.idle, 0.0)


func forward() -> Vector3:
	return Vector3(sin(facing), 0, cos(facing))


func _set_state(s: int) -> void:
	state = s
	t = 0.0
	_iframes = false


func _face(dir: Vector3, delta: float, speed := 8.0) -> void:
	dir.y = 0
	if dir.length() < 0.01:
		return
	facing = lerp_angle(facing, atan2(dir.x, dir.z), clampf(speed * delta, 0.0, 1.0))


func _player_ok() -> bool:
	var p = Game.player
	return p != null and not p.dead and not p.is_resting()


func _check_los(delta: float) -> bool:
	_los_t -= delta
	if _los_t <= 0.0:
		_los_t = 0.3
		var from := global_position + Vector3.UP * body_height * 0.8
		var to: Vector3 = Game.player.global_position + Vector3.UP * 1.5
		var q := PhysicsRayQueryParameters3D.create(from, to, 1)
		_has_los = get_world_3d().direct_space_state.intersect_ray(q).is_empty()
	return _has_los


func alert() -> void:
	if dead or not active:
		return
	if state in [S.IDLE, S.RETURN]:
		if cfg.get("skeleton", false) and randf() < 0.3 and model.has("Taunt") and not cfg.get("boss", false):
			model.play("Taunt", 0.15, 1.3, true)
			_set_state(S.ROAR)
		else:
			_set_state(S.CHASE)
	elif state == S.DORMANT:
		_wake()
	# Alerta os vizinhos.
	for e in get_tree().get_nodes_in_group("enemies"):
		if e != self and not e.dead and e.active and e.state in [S.IDLE, S.DORMANT] and e.global_position.distance_to(global_position) < 9.0:
			e.call_deferred("alert")


func _wake() -> void:
	model.play("Skeletons_Awaken_Floor", 0.1, 1.4, true)
	Game.sfx("bones", global_position, -4.0)
	_set_state(S.WAKE)


func activate_boss() -> void:
	active = true
	model.play("Taunt", 0.2, 0.9, true)
	Game.sfx("roar", null, 4.0)
	if Game.camera_rig:
		Game.camera_rig.shake(0.6)
	_set_state(S.ROAR)


# ------------------------------------------------------------------ loop
func _physics_process(delta: float) -> void:
	t += delta
	show_bar_t -= delta
	_react_cd -= delta
	_poise_t -= delta
	if _poise_t <= 0.0:
		_poise_acc = 0.0
	for k in _cds.keys():
		_cds[k] -= delta

	if dead:
		_st_dead(delta)
		return

	match state:
		S.IDLE: _st_idle(delta)
		S.DORMANT: _st_dormant(delta)
		S.WAKE: _st_timed(delta, model.length("Skeletons_Awaken_Floor") / 1.4, S.CHASE)
		S.ROAR: _st_timed(delta, model.length(model.current) / max(0.1, model.anim.speed_scale) * 0.9, S.CHASE)
		S.CHASE: _st_chase(delta)
		S.CIRCLE: _st_circle(delta)
		S.ATTACK: _st_attack(delta)
		S.RECOVER: _st_recover(delta)
		S.HIT, S.STAGGER: _st_hit(delta)
		S.BLOCK: _st_block(delta)
		S.DODGE: _st_dodge(delta)
		S.RETURN: _st_return(delta)

	if not is_on_floor():
		velocity.y -= 26.0 * delta
	else:
		velocity.y = -1.0
	_separate(delta)
	move_and_slide()
	model.rotation.y = facing
	if global_position.y < -20.0:
		_die()


func _separate(_delta: float) -> void:
	for e in get_tree().get_nodes_in_group("enemies"):
		if e == self or e.dead:
			continue
		var to: Vector3 = global_position - e.global_position
		to.y = 0
		var d := to.length()
		var md: float = body_radius + e.body_radius
		if d < md and d > 0.001:
			velocity += to / d * (md - d) * 6.0


func _st_timed(delta: float, dur: float, nxt: int) -> void:
	velocity.x = 0
	velocity.z = 0
	if _player_ok():
		_face(Game.player.global_position - global_position, delta, 3.0)
	if t >= dur:
		_set_state(nxt)


func _st_idle(delta: float) -> void:
	velocity.x = move_toward(velocity.x, 0, 20 * delta)
	velocity.z = move_toward(velocity.z, 0, 20 * delta)
	model.play(cfg.anims.idle, 0.25)
	if not active or not _player_ok():
		return
	var d: float = Game.player.global_position.distance_to(global_position)
	if d < cfg.aggro and (d < 4.0 or _check_los(delta)):
		alert()


func _st_dormant(delta: float) -> void:
	velocity = Vector3.ZERO
	if _player_ok() and Game.player.global_position.distance_to(global_position) < cfg.aggro * 0.55:
		alert()


func _dist_to_player() -> float:
	var to: Vector3 = Game.player.global_position - global_position
	to.y = 0
	return to.length()


func _move_towards(target: Vector3, speed: float, delta: float) -> void:
	var dir := target - global_position
	_repath -= delta
	if _repath <= 0.0:
		_repath = 0.3
		agent.target_position = target
	var map := agent.get_navigation_map()
	if map.is_valid() and NavigationServer3D.map_get_iteration_id(map) > 0 and not agent.is_navigation_finished():
		var nxt := agent.get_next_path_position()
		var nd := nxt - global_position
		nd.y = 0
		if nd.length() > 0.05:
			dir = nd
	dir.y = 0
	dir = dir.normalized()
	velocity.x = move_toward(velocity.x, dir.x * speed, 25.0 * delta)
	velocity.z = move_toward(velocity.z, dir.z * speed, 25.0 * delta)
	_face(dir, delta, 9.0)


func _pick_attack(d: float) -> Dictionary:
	var options := []
	for a in cfg.attacks:
		if a.get("phase", 1) > phase:
			continue
		if _cds.get(a.anim + str(a.get("type", "")), 0.0) > 0.0:
			continue
		if d > a.range or d < a.get("min", 0.0):
			continue
		options.append(a)
	if options.is_empty():
		return {}
	return options[randi() % options.size()]


func _st_chase(delta: float) -> void:
	if not _player_ok():
		_set_state(S.RETURN)
		return
	var d := _dist_to_player()
	if spawn_pos.distance_to(global_position) > 38.0 and not cfg.get("boss", false):
		_set_state(S.RETURN)
		return
	if _try_react():
		return
	var atk := _pick_attack(d)
	if not atk.is_empty() and (d < 3.5 or _check_los(delta)):
		_start_attack(atk)
		return
	var p: Vector3 = Game.player.global_position
	if cfg.get("ranged", false):
		var keep: float = cfg.keep_dist
		if d < keep - 2.0:
			var away := (global_position - p).normalized()
			_move_towards(global_position + away * 3.0, cfg.walk * 1.4, delta)
			_face(p - global_position, delta, 10.0)
			model.play("Walking_Backwards", 0.2, 1.2)
			return
		if d < keep + 4.0 and _check_los(delta):
			velocity.x = move_toward(velocity.x, 0, 20 * delta)
			velocity.z = move_toward(velocity.z, 0, 20 * delta)
			_face(p - global_position, delta, 8.0)
			model.play(cfg.anims.combat, 0.25)
			return
	if cfg.get("circle", false) and d < 5.5 and d > 2.0 and randf() < delta * 0.9:
		_circle_dir = 1.0 if randf() < 0.5 else -1.0
		_circle_time = randf_range(1.0, 2.2)
		_set_state(S.CIRCLE)
		return
	var close: bool = d < 6.0
	var spd: float = (cfg.walk * 1.5 if close else cfg.run) * _speed_mult
	if d < 1.6:
		spd = 0.0
		velocity.x = move_toward(velocity.x, 0, 20 * delta)
		velocity.z = move_toward(velocity.z, 0, 20 * delta)
		_face(p - global_position, delta, 10.0)
		model.play(cfg.anims.combat, 0.2)
	else:
		_move_towards(p, spd, delta)
		model.play(cfg.anims.walk if close else cfg.anims.run, 0.2, _speed_mult * (1.25 if close else 1.0))


func _st_circle(delta: float) -> void:
	if not _player_ok():
		_set_state(S.RETURN)
		return
	var p: Vector3 = Game.player.global_position
	var to := p - global_position
	to.y = 0
	_face(to, delta, 10.0)
	var side := to.normalized().cross(Vector3.UP) * _circle_dir
	var d := to.length()
	var radial := to.normalized() * (d - 3.8) * 0.6
	var v := side * 2.4 + radial
	velocity.x = move_toward(velocity.x, v.x, 20 * delta)
	velocity.z = move_toward(velocity.z, v.z, 20 * delta)
	model.play("Running_Strafe_Left" if _circle_dir > 0 else "Running_Strafe_Right", 0.25, 0.7)
	if _try_react():
		return
	if t > _circle_time or d > 7.0:
		_set_state(S.CHASE)
	elif d < 3.0 and t > 0.4:
		var atk := _pick_attack(d)
		if not atk.is_empty():
			_start_attack(atk)


## Reage aos ataques do jogador: bloquear (guerreiro) ou esquivar (ladino).
func _try_react() -> bool:
	if _react_cd > 0.0:
		return false
	var p = Game.player
	if not p.is_attacking() or p.t > 0.25:
		return false
	var d := _dist_to_player()
	if d > 4.0:
		return false
	_react_cd = 1.3
	if randf() < cfg.get("dodge", 0.0):
		var away: Vector3 = (global_position - p.global_position)
		away.y = 0
		away = away.normalized()
		var side := away.cross(Vector3.UP) * (1.0 if randf() < 0.5 else -1.0)
		_dodge_dir = (away * 0.6 + side).normalized()
		_face(-away, 1.0, 1.0)
		var fwd := forward()
		var right := fwd.cross(Vector3.UP)
		var anim := "Dodge_Backward"
		if absf(_dodge_dir.dot(right)) > 0.5:
			anim = "Dodge_Right" if _dodge_dir.dot(right) > 0 else "Dodge_Left"
		model.play(anim, 0.05, model.length(anim) / 0.45, true)
		Game.sfx("roll", global_position, -6.0)
		_set_state(S.DODGE)
		return true
	if randf() < cfg.get("block", 0.0):
		_face(p.global_position - global_position, 1.0, 1.0)
		model.play("Blocking", 0.08, 1.0)
		_set_state(S.BLOCK)
		return true
	return false


func _start_attack(atk: Dictionary) -> void:
	_atk = atk
	_hits_done = 0
	_cds[atk.anim + str(atk.get("type", ""))] = atk.cd * randf_range(0.8, 1.3)
	var spd: float = atk.speed * _speed_mult
	model.play(atk.anim, 0.12, spd, true)
	if atk.get("tell", false):
		model.flash(Color(1.0, 0.3, 0.08, 0.22), 0.35)
	if atk.get("leap", false):
		_leap_target = Game.player.global_position
	_set_state(S.ATTACK)


func _st_attack(delta: float) -> void:
	var spd: float = _atk.speed * _speed_mult
	var dur: float = model.length(_atk.anim) / spd
	var frac := t / dur
	var hits: Array = _atk.hit
	var first: float = hits[0]
	var p = Game.player
	if frac < first * 0.8 and _player_ok():
		_face(p.global_position - global_position, delta, 6.0 if not cfg.get("boss", false) else 4.0)
	if _atk.get("leap", false):
		if frac < first:
			var to := _leap_target - global_position
			to.y = 0
			var remain: float = max(0.05, first * dur - t)
			var want := to / remain if to.length() > body_radius + 0.8 else Vector3.ZERO
			velocity.x = want.x
			velocity.z = want.z
		else:
			velocity.x = move_toward(velocity.x, 0, 40 * delta)
			velocity.z = move_toward(velocity.z, 0, 40 * delta)
	else:
		var lunge: float = _atk.get("lunge", 0.0) if (frac > first * 0.55 and frac < first + 0.05) else 0.0
		if _player_ok() and _dist_to_player() < body_radius + 1.0:
			lunge = 0.0
		var f := forward() * lunge
		velocity.x = move_toward(velocity.x, f.x, 40 * delta)
		velocity.z = move_toward(velocity.z, f.z, 40 * delta)
	while _hits_done < hits.size() and frac >= hits[_hits_done]:
		_hits_done += 1
		_attack_hit()
	if frac >= 0.95:
		_set_state(S.RECOVER)


func _attack_hit() -> void:
	var p = Game.player
	var typ: String = _atk.get("type", "melee")
	var sc: float = cfg.get("scale", 1.0)
	match typ:
		"cast":
			var origin: Vector3 = model.hand_position(true) + Vector3.UP * 0.3
			var aim: Vector3 = (p.global_position + Vector3.UP * 1.2 - origin).normalized()
			Projectile.spawn("fireball", origin, aim * 13.0, _atk.dmg, false, self)
			Game.sfx("fire_cast", global_position, -2.0)
		"summon":
			Game.main.summon_minions(global_position, 3)
			Game.sfx("roar", null, -2.0)
		"slam":
			var center := global_position + forward() * 1.6 * sc
			var r: float = _atk.radius
			FX.ring(center, r, Color(1.0, 0.4, 0.15, 0.95), 0.5)
			FX.burst(center, Color(0.75, 0.65, 0.55, 0.85), 34, 8.0, 0.8, 0.9, 3.0, false)
			FX.flash_light(center + Vector3.UP, Color(1, 0.5, 0.2), 6.0, 0.4, r * 2.5)
			Game.sfx("slam", center, 4.0)
			Game.camera_rig.shake(0.8)
			if _player_ok():
				var d: float = Vector3(p.global_position.x - center.x, 0, p.global_position.z - center.z).length()
				# Pular por cima da onda de choque evita o dano!
				var airborne: bool = not p.is_on_floor() and p.global_position.y > global_position.y + 0.35
				if d < r + 0.4 and not airborne:
					p.take_hit(_atk.dmg, center, _atk.poise, self, "slam")
		_:
			Game.sfx("swing_heavy" if _atk.get("tell", false) else "swing", global_position, -4.0)
			if not _player_ok():
				return
			var to: Vector3 = p.global_position - global_position
			to.y = 0
			var d := to.length()
			var reach: float = _atk.range + 0.6 if not _atk.get("leap", false) else body_radius + 2.4 * sc
			if d <= reach + 0.45:
				var ang := rad_to_deg(forward().angle_to(to.normalized())) if d > 0.2 else 0.0
				if ang <= _atk.get("arc", 90.0) * 0.5 + 10.0:
					p.take_hit(_atk.dmg, global_position, _atk.get("poise", 30.0), self, "melee")


func _st_recover(delta: float) -> void:
	velocity.x = move_toward(velocity.x, 0, 25 * delta)
	velocity.z = move_toward(velocity.z, 0, 25 * delta)
	model.play(cfg.anims.combat, 0.2)
	if _player_ok():
		_face(Game.player.global_position - global_position, delta, 5.0)
	var wait := 0.35 if cfg.get("boss", false) and phase == 2 else 0.6
	if kind == "rogue":
		wait = 0.25
	if t >= wait:
		_set_state(S.CHASE)


func _st_hit(delta: float) -> void:
	velocity.x = _knock.x
	velocity.z = _knock.z
	_knock = _knock.move_toward(Vector3.ZERO, 25.0 * delta)
	if t >= _stun:
		_set_state(S.CHASE)


func _st_block(delta: float) -> void:
	velocity.x = move_toward(velocity.x, 0, 20 * delta)
	velocity.z = move_toward(velocity.z, 0, 20 * delta)
	if _player_ok():
		_face(Game.player.global_position - global_position, delta, 10.0)
	if t > 1.1:
		# Contra-ataque apos bloquear.
		var atk := _pick_attack(_dist_to_player()) if _player_ok() else {}
		if not atk.is_empty():
			_start_attack(atk)
		else:
			_set_state(S.CHASE)


func _st_dodge(delta: float) -> void:
	_iframes = t < 0.32
	var sp := 9.0 * (1.0 - t / 0.45)
	velocity.x = _dodge_dir.x * sp
	velocity.z = _dodge_dir.z * sp
	if t >= 0.45:
		_iframes = false
		if randf() < 0.6 and _player_ok():
			var atk := _pick_attack(_dist_to_player())
			if not atk.is_empty():
				_start_attack(atk)
				return
		_set_state(S.CHASE)


func _st_return(delta: float) -> void:
	var to := spawn_pos - global_position
	to.y = 0
	hp = min(max_hp, hp + max_hp * 0.25 * delta)
	if to.length() < 0.8:
		velocity.x = 0
		velocity.z = 0
		facing = lerp_angle(facing, spawn_yaw, 0.1)
		_set_state(S.IDLE)
		return
	_move_towards(spawn_pos, cfg.run * 0.8, delta)
	model.play(cfg.anims.run, 0.2)
	if _player_ok() and _dist_to_player() < cfg.aggro * 0.6 and spawn_pos.distance_to(global_position) < 20.0:
		_set_state(S.CHASE)


func _st_dead(delta: float) -> void:
	velocity.x = move_toward(velocity.x, 0, 20 * delta)
	velocity.z = move_toward(velocity.z, 0, 20 * delta)
	if t > 2.2:
		_sink += delta
		model.position.y = -_sink * 1.2
		if _sink > 1.6:
			queue_free()
	if not is_on_floor():
		velocity.y -= 26.0 * delta
	move_and_slide()


# ------------------------------------------------------------------ dano
func take_hit(amount: float, from_pos: Vector3, poise_dmg: float, attacker: Node, hit_kind := "melee") -> void:
	if dead:
		return
	if _iframes:
		return
	if not active:
		return
	show_bar_t = 6.0
	if state == S.DORMANT:
		_wake()
	elif state in [S.IDLE, S.RETURN]:
		alert()
	var to_att := from_pos - global_position
	to_att.y = 0
	var front := forward().dot(to_att.normalized()) > 0.3 if to_att.length() > 0.01 else true
	if state == S.BLOCK and front:
		if poise_dmg >= 60.0:
			Game.hud.notify("Guarda quebrada!", Color(1, 0.85, 0.4))
			_stagger(1.2)
		else:
			hp -= amount * 0.1
			FX.sparks(global_position + Vector3.UP * 1.3 + forward() * 0.6, Color(1, 0.85, 0.5, 1), 14)
			Game.sfx("block", global_position, -2.0)
			model.play("Block_Hit", 0.05, 1.5, true)
			t = 0.3
			return
	var crit := state == S.STAGGER
	if crit:
		amount *= 2.0
	hp -= amount
	Game.hud.damage_number(global_position + Vector3.UP * (body_height + 0.3), amount, Color(1, 0.95, 0.6) if not crit else Color(1, 0.5, 0.2), crit)
	model.flash(Color(1, 1, 1, 0.85), 0.15)
	var hp_pos := global_position + Vector3.UP * body_height * 0.55
	if cfg.get("skeleton", false):
		FX.burst(hp_pos, Color(0.9, 0.88, 0.8, 1.0), 10, 5.0, 0.2, 0.5, -10.0, false)
	FX.sparks(hp_pos, Color(1.0, 0.7, 0.35, 1.0), 10)
	Game.sfx("hit_heavy" if poise_dmg >= 50.0 else "hit", global_position, 0.0)
	if hp <= 0.0:
		_die()
		return
	if cfg.get("boss", false) and phase == 1 and hp < max_hp * 0.5:
		_enter_phase2()
		return
	_poise_acc += poise_dmg
	_poise_t = 3.0
	if _poise_acc >= cfg.poise:
		_poise_acc = 0.0
		_knock = -to_att.normalized() * 6.0
		_stun = 0.75
		model.play("Hit_B", 0.05, 1.3, true)
		_set_state(S.HIT)
	elif cfg.get("flinch", false) and state != S.ATTACK:
		_knock = -to_att.normalized() * 3.0
		_stun = 0.4
		model.play("Hit_A", 0.05, 1.5, true)
		_set_state(S.HIT)
	elif cfg.get("flinch", false) and kind == "minion":
		_knock = -to_att.normalized() * 3.0
		_stun = 0.4
		model.play("Hit_A", 0.05, 1.5, true)
		_set_state(S.HIT)


func _stagger(time: float) -> void:
	_stun = time
	_knock = -forward() * 3.0
	model.play("Hit_B", 0.05, 0.8, true)
	_set_state(S.STAGGER)


## Chamado pelo jogador quando ele faz um parry neste inimigo.
func parried() -> void:
	if dead:
		return
	show_bar_t = 6.0
	_stagger(0.9 if cfg.get("boss", false) else 1.6)
	model.flash(Color(1, 0.9, 0.5, 0.8), 0.5)


func _enter_phase2() -> void:
	phase = 2
	_speed_mult = 1.18
	model.play("Taunt", 0.15, 1.0, true)
	model.flash(Color(1, 0.2, 0.1, 0.8), 1.2)
	Game.sfx("roar", null, 6.0)
	Game.camera_rig.shake(0.9)
	Game.hud.notify("Valdrak desperta sua furia!", Color(1, 0.4, 0.3))
	FX.ring(global_position, 9.0, Color(1, 0.2, 0.1, 0.9), 0.8)
	_cds.clear()
	_cds["Spellcast_Summonsummon"] = 3.0
	_set_state(S.ROAR)


func _die() -> void:
	if dead:
		return
	dead = true
	hp = 0.0
	collision_layer = 0
	remove_from_group("enemies")
	add_to_group("dead_enemies")
	model.play(cfg.anims.death, 0.1, 1.0, true)
	Game.sfx("bones" if cfg.get("skeleton", false) else "death", global_position, 2.0)
	if cfg.get("skeleton", false):
		FX.bone_dust(global_position + Vector3.UP)
	var souls: int = cfg.souls if not summoned else 10
	Game.add_souls(souls)
	FX.soul_orbs(global_position, clampi(souls / 20, 3, 14))
	Game.sfx("souls", null, -6.0)
	t = 0.0
	state = S.DEAD
	Game.main.on_enemy_died(self)
