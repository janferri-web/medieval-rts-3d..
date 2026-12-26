class_name Filhote
extends CharacterBody3D
## Filhote da Ninhada Coral: sai da terra, corre ate um inimigo, pula nele e
## morde, da a volta e pula de novo. Some no chao quando o tempo acaba ou a mae
## vai embora. O corpo e o mesmo CobraRig, com poucos ossos.

enum Mode { RISE, RUN, COIL, LEAP, SINK }

const LIFE := 11.0
const POWER := 0.32
const REACH := 2.8
const LEAP_SPEED := 9.0

var mother: Coral
var foe: Node3D
var rig: CobraRig
var data: Dictionary
var big := 0.36
var mode := Mode.RISE
var mt := 0.0
var life := LIFE
var facing := 0.0
var turn := 9.0
var speed := 0.0
var fall := 0.0
var lift := 0.0
var phase := 0.0
var wave := 0.0
var rest := 0.0
var path: Curve3D
var path_d := 0.0
var way := Vector3.FORWARD
var far := 2.0
var flown := 0.0
var bitten := false
var idle := 0.0
var steer_t := 0.0
var steer_to := Vector3.ZERO
var bites := 0
var veer := 1.0


static func hatch(from: Coral, at: Vector3, face: float, n: int) -> Filhote:
	var f := Filhote.new()
	f.mother = from
	f.facing = face
	f.position = at
	f.life = LIFE + n * 0.25  # nao somem todos no mesmo instante
	f.turn = 8.0 + (n % 3)
	f.phase = n * 1.3
	f.veer = 1.0 if n % 2 == 0 else -1.0
	from.get_parent().add_child(f)
	return f


func _ready() -> void:
	var id: String = mother.data["young"]
	data = Cobras.DATA[id]
	big = data["size"]
	collision_layer = 0
	collision_mask = 1
	floor_snap_length = 1.0
	floor_max_angle = deg_to_rad(55.0)
	var cs := CollisionShape3D.new()
	var sp := SphereShape3D.new()
	sp.radius = 0.2
	cs.shape = sp
	cs.position.y = 0.22
	add_child(cs)
	rig = CobraRig.new()
	rig.kind = id
	rig.size = big
	rig.length = data["length"]
	rig.count = data["bones"]
	rig.neck_bones = 6
	rig.light = true
	rig.tail_pivot = 9
	rig.girth = Cobras.girth(id)
	add_child(rig)
	rig.mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_to_group(Sombras.GROUP)  # so a mancha macia no chao
	rig.settle = false
	var s := Vector3.UP.cross(forward())
	for i in 40:
		rig.lead(position + Vector3.DOWN * (2.3 - i * 0.05), s)
	var f := forward()
	path = Curve3D.new()
	path.add_point(position + Vector3.DOWN * 0.3, Vector3.ZERO, Vector3.UP * 0.5)
	path.add_point(position + Vector3.UP * 0.95 + f * 0.25, (-f * 0.2 - Vector3.UP * 0.25), (f * 0.25 + Vector3.UP * 0.1))
	var to := position + f * 1.3
	to.y = Ground.y(self, to, position.y)
	path.add_point(to, -f * 0.4 + Vector3.UP * 0.4, Vector3.ZERO)
	if not mother.hush:
		Terra.rocks(get_parent(), position + Vector3.UP * 0.1, 5, 4.0, 0.35)
		FxBurst.spawn(get_parent(), "dust", position + Vector3.UP * 0.15, Color(0.42, 0.37, 0.3, 0.55), 0.7)


func forward() -> Vector3:
	return Vector3(sin(facing), 0, cos(facing))


## Para a mancha de sombra: debaixo da terra, meio do corpo e para onde ele se estende.
func under() -> bool:
	return mode == Mode.RISE and mt < 0.25 or mode == Mode.SINK and path_d > 1.2


func middle() -> Vector3:
	return rig.body[rig.count / 2]


func along() -> float:
	var d := rig.body[1] - rig.body[rig.count - 2]
	return atan2(d.x, d.z)


func _enter(m: Mode) -> void:
	mode = m
	mt = 0.0


func _alone() -> bool:
	return not is_instance_valid(mother) or mother.is_queued_for_deletion()


func _physics_process(delta: float) -> void:
	mt += delta
	life -= delta
	rest -= delta
	if (life <= 0.0 or _alone()) and mode in [Mode.RUN, Mode.COIL]:
		sink()
	match mode:
		Mode.RISE:
			_rise(delta)
		Mode.RUN:
			_run(delta)
		Mode.COIL:
			_coil(delta)
		Mode.LEAP:
			_leap(delta)
		Mode.SINK:
			_sink(delta)
	if is_queued_for_deletion():
		return
	rig.jaw = lerpf(rig.jaw, 1.0 if mode == Mode.LEAP and not bitten else 0.0, 1.0 - exp(-18.0 * delta))
	rig.advance(delta)


func _rise(delta: float) -> void:
	path_d += 6.5 * delta
	var full := path.get_baked_length()
	rig.lead(path.sample_baked(minf(path_d, full)), Vector3.UP.cross(forward()), position.y)
	if path_d >= full:
		global_position = path.get_point_position(2) + Vector3.UP * 0.03
		speed = 6.0
		rig.settle = true
		_enter(Mode.RUN)


func _drive(v: Vector3, delta: float) -> void:
	var was := global_position
	fall = 0.0 if is_on_floor() else fall - 40.0 * delta
	velocity = Vector3(v.x, fall, v.z)
	move_and_slide()
	var moved := Cobra._flat(global_position - was)
	phase += moved * TAU / (float(data["wave"][1]) * big)
	wave = lerpf(wave, float(data["wave"][0]) * big * clampf(speed / 5.0, 0.0, 1.0) if mode == Mode.RUN else 0.0, 1.0 - exp(-6.0 * delta))
	var s := Vector3.UP.cross(forward())
	rig.lead(global_position + Vector3.UP * lift + s * sin(phase) * wave, s, global_position.y)
	if global_position.y < mother.player.global_position.y - 12.0 if not _alone() else false:
		queue_free()  # caiu num buraco


func _head(delta: float, up: float, back: float, at: Vector3, k: float) -> void:
	rig.neck = move_toward(rig.neck, k, 6.0 * delta)
	rig.neck_at = global_position + Vector3.UP * up + forward() * back
	var d := at + Vector3.UP * 0.9 - rig.neck_at
	d.y = clampf(d.y, -0.4, 0.8)
	rig.look = rig.look.lerp(d.normalized().slerp(forward(), 0.4) if d.length() > 0.3 else forward(), 0.3).normalized()


func _run(delta: float) -> void:
	if not Cobra.fair(foe) or fmod(mt, 0.6) < delta:
		foe = mother.prey(self)
	var at: Vector3
	var near := 1.6
	if foe:
		idle = 0.0
		at = foe.global_position
	else:  # sem inimigo: anda em volta da mae, e logo vai embora
		idle += delta
		if idle > 2.2:
			sink()
			return
		at = mother.global_position + Vector3(cos(phase * 0.1), 0, sin(phase * 0.1)) * 1.8
	var to := at - global_position
	var d := Cobra._flat(to)
	if foe and d < REACH and rest <= 0.0 and absf(to.y) < 1.6 and _clear(at):
		var off_by := absf(wrapf(atan2(to.x, to.z) - facing, -PI, PI))
		if off_by < 0.6:
			_enter(Mode.COIL)
			return
	var goal := at
	if foe and rest > 0.0 and d < 3.2:  # acabou de morder: abre a volta antes do proximo
		goal = global_position + Vector3.UP.cross(to.normalized()) * veer * 3.0 - to * 0.35
	elif mother.nav and d > 3.0:
		steer_t -= delta
		if steer_t <= 0.0:
			steer_t = 0.35
			steer_to = mother.nav.next_point(global_position, at)
		goal = steer_to
	var w := goal - global_position
	var a := wrapf(atan2(w.x, w.z) - facing, -PI, PI)
	facing = wrapf(facing + clampf(a, -turn * delta, turn * delta), -PI, PI)
	speed = move_toward(speed, float(data["speed"]) * (0.45 if absf(a) > 0.9 else 1.0) * (1.0 if foe else 0.5), 30.0 * delta)
	_drive(forward() * speed * clampf(d / near, 0.4, 1.0), delta)
	_head(delta, 0.32, 0.05, at, 0.5)


func _clear(at: Vector3) -> bool:
	var a := global_position + Vector3.UP * 0.6
	return get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(a, at + Vector3.UP * 0.8, 1)).is_empty()


func _coil(delta: float) -> void:
	if not Cobra.fair(foe):
		_enter(Mode.RUN)
		return
	var to := foe.global_position - global_position
	facing = lerp_angle(facing, atan2(to.x, to.z), 1.0 - exp(-16.0 * delta))
	speed = 0.0
	_drive(Vector3.ZERO, delta)
	_head(delta, 0.62, -0.38, foe.global_position, 1.0)
	if mt > 0.16:
		_enter(Mode.LEAP)
		way = Vector3(to.x, 0, to.z).normalized() if Cobra._flat(to) > 0.2 else forward()
		way = way.rotated(Vector3.UP, 0.14 * veer)
		facing = atan2(way.x, way.z)
		far = Cobra._flat(to) + 1.3
		flown = 0.0
		bitten = false
		if not _alone():
			mother.sounded.emit("cobra_bote", global_position, -9.0, randf_range(1.7, 2.1))


## Salta no peito dele, morde e cai do outro lado.
func _leap(delta: float) -> void:
	rig.neck = move_toward(rig.neck, 0.0, 10.0 * delta)
	flown += LEAP_SPEED * delta
	var k := clampf(flown / far, 0.0, 1.0)
	lift = 1.15 * 4.0 * k * (1.0 - k)
	speed = LEAP_SPEED
	var was := global_position
	_drive(way * LEAP_SPEED, delta)
	if not bitten and not _alone() and Cobra.fair(foe) and Cobra._flat(foe.global_position - global_position) < 0.75:
		bitten = true
		bites += 1
		mother.bite(foe, POWER, way, true)
		mother.sounded.emit("cobra_morde", rig.head.origin, -10.0, randf_range(1.6, 1.9))
	if k >= 1.0 or Cobra._flat(global_position - was) < LEAP_SPEED * delta * 0.2:
		lift = 0.0
		speed = 6.0
		veer = -veer
		rest = randf_range(0.45, 0.85)
		foe = null
		_enter(Mode.RUN)


## Fura o chao de volta.
func sink() -> void:
	if mode == Mode.SINK or mode == Mode.RISE and mt < 0.1:
		return
	_enter(Mode.SINK)
	rig.settle = false
	var f := forward()
	var a := global_position + Vector3.UP * lift
	var to := global_position + f * 1.1
	to.y = Ground.y(self, to, global_position.y)
	path = Curve3D.new()
	path.add_point(a, Vector3.ZERO, f * 0.35)
	path.add_point(a + f * 0.6 + Vector3.UP * 0.5, -f * 0.25, f * 0.25)
	path.add_point(to, Vector3.UP * 0.4, Vector3.DOWN * 0.4)
	path.add_point(to + Vector3.DOWN * 2.6, Vector3.UP, Vector3.ZERO)
	path_d = 0.0


func _sink(delta: float) -> void:
	rig.neck = move_toward(rig.neck, 0.0, 8.0 * delta)
	var was := path_d
	path_d += 6.5 * delta
	rig.lead(path.sample_baked(minf(path_d, path.get_baked_length())), Vector3.UP.cross(forward()))
	if was < 1.7 and path_d >= 1.7:
		FxBurst.spawn(get_parent(), "dust", path.get_point_position(2) + Vector3.UP * 0.12, Color(0.42, 0.37, 0.3, 0.55), 0.7)
	if path_d >= path.get_baked_length():
		queue_free()
