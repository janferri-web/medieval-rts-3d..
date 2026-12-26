class_name Fugitive
extends Enemy
## O assassino que foge pela vila: espera no telhado, salta para a rua e corre
## sempre a vista de quem persegue. Longe, para e atira kunais; de perto, quem
## dispara o alcanca. No fim do caminho saca a espada.

signal cornered
signal threw(at: Vector3)

## Caminho: ["telhado", ponto, segundos], ["salto", ponto] ou ["corre", ponto].
var route: Array = []
var leg := 0
var done := false
var perched := false
var perch_left := 0.0
var toss_cd := 2.5
var toss_t := -1.0  # arremesso em andamento
var tossed := false
var waiting := false
var stuck_t := 0.0
var stuck_at := Vector3.ZERO

const TOSS_TIME := 0.8
const TOSS_AT := 0.34
const TOSS_FAR := 24.0
const WAIT_FAR := 20.0  # mais longe que isso, espera
const WAIT_NEAR := 14.0


func _physics_process(delta: float) -> void:
	toss_cd -= delta
	if perched:
		state_time += delta
		perch_left -= delta
		velocity = Vector3.ZERO
		var to := _to_player()
		_face(to, delta, 9.0)
		samurai.rotation.y = facing
		_toss_step(delta)
		if toss_t < 0.0:
			if perch_left <= 0.0 or to.length() < 6.0:
				_next()
			elif toss_cd <= 0.0 and _player_alive():
				_toss()
		_update_bar()
		return
	super(delta)


## Comeca o trecho seguinte do caminho.
func _next() -> void:
	perched = false
	leg += 1
	start_leg()


func start_leg() -> void:
	stuck_t = 0.0
	stuck_at = global_position
	if leg >= route.size():
		if not done:
			done = true
			_set_state(State.IDLE)
			samurai.play(idle_anim, 0.2)
			cornered.emit()
		return
	var r: Array = route[leg]
	match r[0]:
		"telhado":
			if global_position.distance_to(r[1]) > 0.3:
				leap(r[1], 0.85)
			perch_left = r[2]
		"salto":
			leap(r[1], 0.8)
		"corre":
			_set_state(State.CHASE)
			samurai.play("Sprint", 0.15)


func _on_landed() -> void:
	super()
	if done or leg >= route.size():
		return
	if route[leg][0] == "telhado":
		perched = true
		samurai.play("Crouch_Idle", 0.15)
	else:
		_next()


## No telhado a kunai so o faz saltar antes da hora: ninguem morre la em cima.
func hit(from_dir: Vector3, power: float) -> bool:
	if perched:
		_damage(minf(power * DAMAGE_PER_POWER, hp - 1.0))
		perch_left = 0.0
		toss_t = -1.0
		return true
	toss_t = -1.0
	return super(from_dir, power)


func _think(to: Vector3, dist: float, delta: float) -> void:
	if done:
		super(to, dist, delta)
		return
	if toss_t >= 0.0:
		_brake(delta, 30.0)
		_face(to, delta, 12.0)
		_toss_step(delta)
		if toss_t < 0.0:
			_set_state(State.IDLE)
		return
	if leg >= route.size() or route[leg][0] != "corre":
		start_leg()
		return
	var goal: Vector3 = route[leg][1]
	var left := Vector2(goal.x - global_position.x, goal.z - global_position.z).length()
	if left < 0.9:
		_next()
		return
	if toss_cd <= 0.0 and dist > 6.5 and dist < TOSS_FAR and _player_alive() and _clear_shot():
		_toss()
		return
	waiting = dist > (WAIT_NEAR if waiting else WAIT_FAR)
	if waiting:
		_brake(delta)
		_face(to, delta)
		if state != State.IDLE or samurai.anim.current_animation == "Sprint":
			_set_state(State.IDLE)
			samurai.play(idle_anim, 0.2)
		return
	# quem dispara (6,6 m/s) chega nele; quem so corre, nao
	var spd := lerpf(6.1, 4.9, smoothstep(5.0, 15.0, dist))
	var dir := _steer(goal, delta)
	_face(dir, delta, 10.0)
	velocity.x = move_toward(velocity.x, dir.x * spd, 30.0 * delta)
	velocity.z = move_toward(velocity.z, dir.z * spd, 30.0 * delta)
	if state != State.CHASE or samurai.anim.current_animation != "Sprint":
		_set_state(State.CHASE)
		samurai.play("Sprint", 0.15, 0.95)
	# preso numa quina: passa por cima
	stuck_t += delta
	if stuck_t > 1.4:
		if global_position.distance_to(stuck_at) < 1.0:
			leap(Vector3(goal.x, nav.valley.ground(goal.x, goal.z) + 0.05, goal.z), 0.9)
			return
		stuck_t = 0.0
		stuck_at = global_position


func _clear_shot() -> bool:
	var q := PhysicsRayQueryParameters3D.create(global_position + Vector3.UP * 1.5, player.global_position + Vector3.UP * 1.1, 1, [player.get_rid()])
	return get_world_3d().direct_space_state.intersect_ray(q).is_empty()


func _toss() -> void:
	toss_t = 0.0
	tossed = false
	samurai.katana.visible = false
	samurai.play("OverhandThrow", 0.08, 1.5)
	var head := samurai.skeleton.get_bone_global_pose(samurai.skeleton.find_bone("Head")).origin
	FxBurst.spawn(get_parent(), "glint", samurai.to_global(head) + forward() * 0.15, Color(0.85, 0.9, 1.0, 0.8), 1.2)


func _toss_step(delta: float) -> void:
	if toss_t < 0.0:
		return
	toss_t += delta
	if not tossed and toss_t >= TOSS_AT:
		tossed = true
		var from := global_position + Vector3.UP * 1.55 + forward() * 0.35
		Thrown.at_player(get_parent(), "kunai_classica", from, player, self, 21.0, 9.0)
		threw.emit(from)
	if toss_t >= TOSS_TIME:
		toss_t = -1.0
		toss_cd = randf_range(3.2, 5.0)
		samurai.katana.visible = true
		samurai.play("Crouch_Idle" if perched else idle_anim, 0.15)
