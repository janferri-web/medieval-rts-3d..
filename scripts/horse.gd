class_name Horse
extends CharacterBody3D
## Cavalo: anda, trota, galopa, freia e vira com peso. Quem monta manda pelo
## `drive`; sem cavaleiro fica parado (pasta, olha em volta).

signal sounded(id: String, at: Vector3, db: float, pitch: float)
signal died(horse: Horse)

const LAYER := 8
const WALK := 1.5
const TROT := 3.7
const CANTER := 6.4
const TROT_AFTER := 1.3  # segundos no maximo ate passar do trote ao galope curto
const GRAVITY := 16.0
const REACH := 1.5  # distancia para poder montar
const TIRED_AFTER := 14.0  # segundos de galope
const REST := 6.0
const HEAL_AFTER := 12.0  # segundos sem apanhar ate comecar a se recuperar
const NOSE := 1.35  # do meio do corpo ate as patas da frente, com folga
const DROP := 1.25  # degrau que ele nao desce, por metro
const STOP := 12.0  # freada diante de uma beirada (m/s2)
const SOUL_COST := 1.0  # vida por segundo que o amaldicoado cobra no galope

var kind := "guerra"
var data := {}
var body := {}
var rig: HorseRig
var facing := 0.0
var speed := 0.0
var turning := 0.0
var rider: Node3D
var breath := 1.0
var tired := false
var galloping := false
var hp := 150.0
var max_hp := 150.0
var dead := false
var fall_side := 1.0
var barred: Callable  # (chao) -> bool: aqui ele nao pisa
var _safe := 99.0
var _gear: Node3D
var _full := 0.0
var _hooves := 0
var _snort := 6.0
var _reins: MeshInstance3D
var _rein_mesh: ImmediateMesh


func _ready() -> void:
	data = HorseKinds.KINDS[kind]
	body = HorseKinds.BODIES[data["body"]]
	add_to_group("cavalos")
	max_hp = float(body["hp"])
	hp = max_hp
	collision_layer = LAYER
	collision_mask = 1 | LAYER
	floor_snap_length = 0.6
	floor_max_angle = deg_to_rad(48)
	_shape_capsule(0.42, 1.7, Vector3(0, 0.87, 0))
	_shape_ball(0.38, Vector3(0, 1.2, 0.85))
	_shape_ball(0.4, Vector3(0, 1.2, -0.6))
	rig = HorseRig.new()
	rig.kind = kind
	rotation.y = facing
	add_child(rig)
	rig._t = randf() * 20.0
	rig.stepped.connect(_on_step)
	_rein_mesh = ImmediateMesh.new()
	_reins = MeshInstance3D.new()
	_reins.mesh = _rein_mesh
	_reins.top_level = true
	_reins.layers = 3
	_reins.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.11, 0.065, 0.04)
	m.roughness = 0.7
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	_reins.material_override = m
	add_child(_reins)


func _shape_capsule(r: float, h: float, at: Vector3) -> void:
	var cs := CollisionShape3D.new()
	var s := CapsuleShape3D.new()
	s.radius = r
	s.height = h
	cs.shape = s
	cs.position = at
	add_child(cs)


func _shape_ball(r: float, at: Vector3) -> void:
	var cs := CollisionShape3D.new()
	var s := SphereShape3D.new()
	s.radius = r
	cs.shape = s
	cs.position = at
	add_child(cs)


func forward() -> Vector3:
	return Vector3(sin(facing), 0, cos(facing))


func place(at: Vector3, yaw: float) -> void:
	global_position = at
	facing = yaw
	rotation.y = yaw
	speed = 0.0
	velocity = Vector3.ZERO
	rig.speed = 0.0
	rig.turning = 0.0
	rig.reset()


## Onde ficam presas a lanca e o arco: acompanha o balanco da sela.
func gear() -> Node3D:
	if _gear == null:
		_gear = Node3D.new()
		rig.add_child(_gear)
		_gear.transform = rig.body
	return _gear


func flinch(k: float) -> void:
	rig.flinch = maxf(rig.flinch, k)


## Levou um golpe. Ferido, corre menos; sem vida, cai e nao levanta mais.
func hurt(amount: float, from: Vector3) -> void:
	if dead:
		return
	hp = maxf(hp - amount, 0.0)
	_safe = 0.0
	flinch(clampf(amount / 18.0, 0.35, 1.0))
	var at := near_point(from) + Vector3.UP * (float((body["seat"] as Vector3).y) * 0.72)
	Thrown.blood(get_parent(), at, (at - from).normalized(), 6)
	if hp <= 0.0:
		_fall(from)
	elif amount > 7.0 or randf() < 0.4:
		sounded.emit("relincho", rig.bone_at("Head"), 0.0, randf_range(0.95, 1.06))


func _fall(from: Vector3) -> void:
	dead = true
	fall_side = -side_of(from)  # cai para o lado contrario do golpe
	remove_from_group("cavalos")
	sounded.emit("relincho", rig.bone_at("Head"), 3.0, 0.86)
	draw_reins([])
	if rider is Player:
		add_collision_exception_with(rider)  # senao o corpo se apoia nele
		(rider as Player).riding.thrown()
	collision_layer = 0
	rig.fall_side = fall_side
	died.emit(self)


## Ponto do corpo do cavalo mais perto de alguem (para a distancia dos inimigos).
func near_point(p: Vector3) -> Vector3:
	var l := (p - global_position).dot(forward())
	return global_position + forward() * clampf(l, -0.75, 0.95)


func _physics_process(delta: float) -> void:
	if dead:
		speed = move_toward(speed, 0.0, delta * 9.0)
		var f := forward()
		velocity = Vector3(f.x * speed, -0.5 if is_on_floor() else velocity.y - GRAVITY * delta, f.z * speed)
		move_and_slide()
		var was := rig.down
		rig.speed = 0.0
		rig.turning = 0.0
		rig.down = minf(rig.down + delta / 1.15, 1.0)
		rig.advance(delta)
		if was < 0.62 and rig.down >= 0.62:
			sounded.emit("body", global_position, 4.0, 0.7)
			sounded.emit("impacto", global_position, 0.0, 0.6)
			FxBurst.spawn(get_parent(), "dust", global_position + Vector3.UP * 0.15, Color(0.42, 0.37, 0.3, 0.55), 1.5)
		set_physics_process(rig.down < 1.0 or not is_on_floor() or speed > 0.05)
		return
	_safe += delta
	if _safe > HEAL_AFTER:
		hp = minf(hp + 3.0 * delta, max_hp)
	if rider == null:
		drive(Vector3.ZERO, 0.0, false, delta)


## dir = para onde ir (mundo), mag = quanto do joystick, hurry = galope pedido.
func drive(dir: Vector3, mag: float, hurry: bool, delta: float) -> void:
	var top := float(data["top"]) * lerpf(0.72, 1.0, smoothstep(0.1, 0.45, hp / max_hp))
	var pull := float(data["pull"])
	var off := 0.0
	if mag > 0.12:
		off = wrapf(atan2(dir.x, dir.z) - facing, -PI, PI)
	_full = _full + delta if mag > 0.95 and absf(off) < 0.9 else maxf(_full - delta * 2.0, 0.0)
	# folego
	galloping = hurry and mag > 0.3 and not tired and speed > TROT * 0.8
	if data.has("soul"):
		breath = 1.0
	elif galloping:
		breath -= delta / TIRED_AFTER
		if breath <= 0.0:
			tired = true
			_snort = 0.0
	else:
		breath = minf(breath + delta / REST, 1.0)
		if breath > 0.6:
			tired = false
	# velocidade desejada
	var want := 0.0
	if mag > 0.12:
		want = WALK * clampf(mag / 0.6, 0.6, 1.0)
		if mag > 0.62:
			want = TROT
		if _full > TROT_AFTER or (hurry and speed > TROT * 0.7):
			want = CANTER
		if hurry and mag > 0.3:
			want = maxf(want, TROT)
			if speed > CANTER * 0.85 and not tired:
				want = top
		# curva fechada pede menos velocidade; para tras, freia antes de virar
		want *= clampf(1.25 - absf(off) * 0.55, 0.0, 1.0)
		if absf(off) > 2.0 and speed < 1.0:
			want = 0.55
	# beirada, agua funda ou porta: ele se nega a passar e freia forte
	if want > 0.0 or speed > 0.0:
		var free := _free_run()
		if want > free:
			want = free
		if speed > free:
			speed = maxf(free, speed - STOP * 1.6 * delta)
	var before := speed
	if want > speed:
		speed = move_toward(speed, want, pull * (2.4 if speed < WALK else 3.4) * delta)
	else:
		speed = move_toward(speed, want, (6.5 if mag < 0.12 or absf(off) > 1.6 else 3.2) * delta)
	rig.braking = clampf((before - speed) / maxf(delta, 0.001) / 6.5, 0.0, 1.0) * clampf(speed / 3.0, 0.0, 1.0)
	# giro: parado gira nos pes; correndo a curva e larga
	var agile := float(data["turn"])
	var most := lerpf(2.1, 1.15, clampf(speed / 9.0, 0.0, 1.0)) * agile
	var goal := clampf(off * 3.0, -most, most) if mag > 0.12 else 0.0
	turning = move_toward(turning, goal, 5.5 * agile * delta)
	facing = wrapf(facing + turning * delta, -PI, PI)
	rotation.y = facing
	var f := forward()
	velocity = Vector3(f.x * speed, velocity.y, f.z * speed)
	velocity.y = -0.5 if is_on_floor() else velocity.y - GRAVITY * delta
	move_and_slide()
	# parede: o corpo para e as patas param junto
	var real := get_real_velocity()
	var ahead := Vector2(real.x, real.z).dot(Vector2(f.x, f.z))
	if speed > 0.3 and is_on_wall() and ahead < speed * 0.7:
		speed = maxf(ahead, 0.0)
		_full = 0.0
	rig.speed = speed
	rig.turning = turning
	rig.ride = rider != null
	rig.look = clampf(off * 0.35, -0.4, 0.4) if mag > 0.12 else 0.0
	rig.advance(delta)
	if _gear:
		_gear.transform = rig.body
	_snort -= delta
	if _snort <= 0.0:
		_snort = randf_range(9.0, 22.0) if not tired else 2.2
		sounded.emit("bufo", rig.bone_at("Head"), 2.0 if tired else -3.0, randf_range(0.93, 1.07))


## Velocidade maxima para ainda parar antes do que ele nao passa: apalpa o chao
## a frente, passo a passo.
func _free_run() -> float:
	var f := forward()
	var y := global_position.y
	var far := NOSE + 0.2 + speed * 0.15 + speed * speed / (2.0 * STOP)
	var space := get_world_3d().direct_space_state
	var d := NOSE
	while true:
		var p := global_position + f * d
		var q := PhysicsRayQueryParameters3D.create(Vector3(p.x, y + 1.4, p.z), Vector3(p.x, y - DROP, p.z), 1)
		var hit := space.intersect_ray(q)
		if hit.is_empty() or (barred.is_valid() and barred.call(hit["position"])):
			return sqrt(2.0 * STOP * maxf(d - NOSE - 0.1, 0.0))
		y = (hit["position"] as Vector3).y
		if d >= far:
			return INF
		d = minf(d + 1.0, far)
	return INF


func _on_step(at: Vector3, force: float) -> void:
	if at.distance_to(get_viewport().get_camera_3d().global_position if get_viewport().get_camera_3d() else at) > 30.0:
		return
	sounded.emit("casco", at, lerpf(-9.0, 3.0, force), lerpf(0.9, 1.06, force) * randf_range(0.95, 1.05))
	_hooves += 1
	if force > 0.55 and _hooves % 2 == 0:
		FxBurst.spawn(get_parent(), "dust", at + Vector3.UP * 0.05, Color(0.42, 0.37, 0.3, 0.5), 0.35 + force * 0.35)
	if speed > 5.0 and _hooves % 7 == 0:
		sounded.emit("sela", rig.on_body(body["seat"]), -6.0, 1.0)


## Lado em que esta alguem: 1 = esquerda (+X), -1 = direita.
func side_of(p: Vector3) -> float:
	return 1.0 if (global_transform.affine_inverse() * p).x >= 0.0 else -1.0


## Da para montar daqui? (perto da barriga, de qualquer lado)
func in_reach(p: Vector3) -> bool:
	var q := global_transform.affine_inverse() * p
	return not dead and rider == null and speed < 0.3 and absf(q.y) < 1.0 and absf(q.x) < REACH and absf(q.z) < 1.35


## Redea: do freio ate cada mao, com uma barriga que balanca.
func draw_reins(hands: Array) -> void:
	_rein_mesh.clear_surfaces()
	if hands.is_empty():
		return
	var cam := get_viewport().get_camera_3d()
	var eye := cam.global_position if cam else global_position + Vector3(0, 2, -4)
	_rein_mesh.surface_begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in 2:
		var bit: Vector3 = body["bit"]
		bit.x += float(body["mouth"]) * (1.0 if i == 0 else -1.0)
		var a := rig.carried("Head", bit)
		var b: Vector3 = hands[i]
		var sag := 0.10 + 0.05 * sin(rig.clock * TAU * 2.0 + i) * clampf(speed / 3.0, 0.0, 1.0)
		# passa por fora do pescoco
		var out := global_transform.basis.x * (0.13 if i == 0 else -0.13)
		var last := a
		var width := Vector3.ZERO
		for k in range(1, 11):
			var t := k / 10.0
			var bow := 4.0 * t * (1.0 - t)
			var p := a.lerp(b, t) - Vector3.UP * sag * bow + out * bow
			var n := (p - last).cross(eye - p).normalized() * 0.0085
			if k == 1:
				width = n
			_rein_mesh.surface_set_normal((eye - p).normalized())
			for v: Vector3 in [last - width, last + width, p + n, last - width, p + n, p - n]:
				_rein_mesh.surface_add_vertex(v)
			last = p
			width = n
	_rein_mesh.surface_end()
