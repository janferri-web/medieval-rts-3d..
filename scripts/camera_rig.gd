class_name CameraRig
extends Node3D
## Camera em terceira pessoa: segue o samurai, gira arrastando a tela,
## nao atravessa paredes (SpringArm) e treme nos golpes.

const SENSITIVITY := 0.0055
const DISTANCE := 3.4
const HEIGHT := 1.45

var target: Node3D
var controls: TouchControls
var yaw := PI  # comeca atras do samurai (que olha para +Z)
var pitch := -0.22
var arm: SpringArm3D
var cam: Camera3D
var shake := 0.0
var follow := Vector3.ZERO
signal stare_ended
var face_cam: Camera3D  # camera do susto: avanca ate o rosto dela
var face_of: Enemy
var face_t := 0.0
const FACE_IN := 0.27  # espera o corpo girar; ai a camera chega em 0,1 s
const FACE_OUT := 1.12
var indoor := false  # dentro de casa a camera chega mais perto
var _height := HEIGHT
var giant: Cobra  # cobra invocada em campo: a camera recua para ela caber na tela
var _wide := 0.0
var fill: OmniLight3D
var _ride := 0.0  # a cavalo a camera fica mais longe e mais alta
var shoulder := false  # mirando sem alvo: a camera sai para o ombro
var _aim := 0.0
var _calm := 0.0  # segundos sem arrastar a tela
var _side := 0.0  # pescando, a camera sai para o lado: o corpo nao tampa o peixe


func _ready() -> void:
	top_level = true
	arm = SpringArm3D.new()
	arm.spring_length = DISTANCE
	arm.margin = 0.15
	var sph := SphereShape3D.new()
	sph.radius = 0.2
	arm.shape = sph
	arm.collision_mask = 1  # so paredes e chao (atravessa os bonecos)
	add_child(arm)
	cam = Camera3D.new()
	cam.fov = 58.0
	cam.near = 0.05
	arm.add_child(cam)
	cam.current = true
	# luz suave que acompanha a camera (o samurai e muito escuro)
	fill = OmniLight3D.new()
	fill.light_color = Color(0.72, 0.82, 1.0)
	fill.light_energy = 0.9
	fill.light_cull_mask = 2  # so personagens
	fill.omni_range = 9.0
	fill.position = Vector3(0.6, 0.6, 0)
	cam.add_child(fill)
	if target:
		follow = target.global_position
		arm.add_excluded_object((target as CollisionObject3D).get_rid())


## Susto: por um instante a tela e o rosto dela.
func stare(e: Enemy) -> void:
	if face_cam == null:
		face_cam = Camera3D.new()
		face_cam.near = 0.03
		face_cam.far = 60.0
		add_child(face_cam)
		face_cam.top_level = true
		var l := OmniLight3D.new()  # luz fria de baixo: afunda os olhos
		l.light_color = Color(0.75, 0.85, 1.0)
		l.light_energy = 0.75
		l.light_cull_mask = 2
		l.omni_range = 1.8
		l.position = Vector3(0.1, -0.32, -0.12)
		face_cam.add_child(l)
	face_cam.visible = true
	face_of = e
	face_t = 0.0


func _stare_step(delta: float) -> void:
	face_t += delta
	if not is_instance_valid(face_of) or face_of.is_dead() or face_t > FACE_OUT:
		face_of = null
		face_cam.visible = false
		cam.current = true
		target.samurai.visible = true
		shake = 0.6
		stare_ended.emit()
		return
	if face_t < FACE_IN:
		return
	target.samurai.visible = false  # a camera passa por dentro dele
	var eye := face_of.eyes()
	var d := target.global_position - face_of.global_position
	d.y = 0.0
	d = d.normalized() if d.length() > 0.01 else face_of.forward()
	var k := clampf((face_t - FACE_IN) / 0.1, 0.0, 1.0)
	var near := lerpf(0.46, 0.31, clampf((face_t - FACE_IN) / (FACE_OUT - FACE_IN), 0.0, 1.0))
	var goal := Transform3D(Basis.IDENTITY, eye + d * near + Vector3.DOWN * 0.07).looking_at(eye + Vector3.UP * 0.01)
	var hit := maxf(0.25, 1.0 - (face_t - FACE_IN - 0.1) / 0.45)  # o tranco da chegada
	goal.origin += goal.basis * Vector3(randf_range(-1, 1), randf_range(-1, 1), 0) * 0.014 * hit
	goal.basis = goal.basis * Basis(Vector3.BACK, randf_range(-1, 1) * 0.035 * hit)
	face_cam.global_transform = cam.global_transform.interpolate_with(goal, k * k)
	face_cam.fov = lerpf(cam.fov, 47.0, k)
	face_cam.current = true


func add_shake(amount: float) -> void:
	shake = maxf(shake, amount)


func _process(delta: float) -> void:
	_calm += delta
	if controls and controls.camera_drag != Vector2.ZERO:
		_calm = 0.0
		var fine := SENSITIVITY * (1.0 - 0.5 * _aim)
		if shoulder and target is Player and target.velocity.length() < 0.3:  # Arco da Coruja: parado, a mira anda devagar
			fine *= Arms.stat(Arms.bow, "steady")
		yaw -= controls.camera_drag.x * fine
		pitch = clampf(pitch - controls.camera_drag.y * fine, -1.1, 0.35)
		controls.camera_drag = Vector2.ZERO
	if target:
		var at: Vector3 = target.focus_point() if target is Player else target.global_position
		follow = follow.lerp(at, clampf(delta * (10.0 + 6.0 * _ride), 0.0, 1.0))
	var on_horse: bool = target is Player and target.state in Player.RIDING
	_ride = move_toward(_ride, 1.0 if on_horse else 0.0, delta * 0.9)
	var fast: float = clampf(target.riding.horse.speed / 11.0, 0.0, 1.0) if on_horse and target.riding.horse else 0.0
	_aim = move_toward(_aim, 1.0 if shoulder else 0.0, delta * 4.0)
	var show := 0.0
	var birth := is_instance_valid(giant) and giant.mode == Cobra.Mode.SURGE
	if is_instance_valid(giant) and not indoor:
		var k := clampf(giant.big * 1.25, 0.0, 1.0)  # as menores pedem menos recuo
		show = k if birth else k * 0.55 * (1.0 - smoothstep(12.0, 20.0, giant.global_position.distance_to(follow)))
	_wide = move_toward(_wide, show, delta * (1.6 if birth else 0.5))
	arm.spring_length = move_toward(arm.spring_length, 2.5 if indoor else DISTANCE - 0.7 * _aim + _ride * (1.1 + fast * 0.9) + 2.4 * _wide, delta * (8.0 if _wide > 0.0 else 2.0))
	fill.omni_range = 9.0 + 8.0 * _wide  # a luz alcanca a cobra com a camera recuada
	fill.light_energy = 0.9 + 0.5 * _wide
	if birth and _calm > 0.4:  # ela esta saindo da terra: a camera se vira para mostrar
		var look := giant.hole - follow
		yaw += wrapf(atan2(-look.x, -look.z) + 0.3 - yaw, -PI, PI) * (1.0 - exp(-3.5 * delta))
		pitch = lerpf(pitch, -0.12, 1.0 - exp(-3.0 * delta))
	cam.fov = lerpf(cam.fov, 58.0 + fast * 9.0 - 8.0 * _aim, clampf(delta * 3.0, 0.0, 1.0))
	if fast > 0.1 and _calm > 1.0:  # sem o dedo na tela, volta devagar para tras do cavalo
		var turn := wrapf(target.riding.horse.facing + PI - yaw, -PI, PI)
		yaw += clampf(turn, -0.7, 0.7) * smoothstep(PI, 1.8, absf(turn)) * delta * 1.1 * (0.4 + fast)
	# mergulhando a camera desce junto, para ficar dentro d'agua com ele
	var dive: bool = target is Player and target.state == Player.State.SWIM and target.diving
	var spear: bool = dive and target.fishing != null and target.fishing.busy()
	_height = move_toward(_height, (1.2 if spear else 0.7) if dive else HEIGHT + 0.5 * _ride + 0.45 * _wide, delta * 1.5)
	_side = lerpf(_side, 1.0 if spear else 0.0, clampf(delta * 5.0, 0.0, 1.0))
	global_position = follow + Vector3(0, _height, 0)
	rotation = Vector3(pitch, yaw, 0)
	# tremor pelo deslocamento da lente (a posicao da camera e do SpringArm)
	var off := Vector2.ZERO
	if shake > 0.0:
		shake = maxf(0.0, shake - delta * 2.5)
		off = Vector2(randf_range(-1, 1), randf_range(-1, 1)) * shake * 0.06
	arm.rotation.y = _side * 0.42  # so o braco: o joystick continua certo
	cam.h_offset = off.x + _side * 0.35 + smoothstep(0.0, 1.0, _aim) * 0.55
	cam.v_offset = off.y + smoothstep(0.0, 1.0, _aim) * 0.12
	if face_of:
		_stare_step(delta)


func _unhandled_input(event: InputEvent) -> void:
	# mouse no computador (o toque ja vem pelo TouchControls)
	if event is InputEventMouseMotion and event.device != InputEvent.DEVICE_ID_EMULATION and event.button_mask & MOUSE_BUTTON_MASK_RIGHT:
		yaw -= event.relative.x * SENSITIVITY
		pitch = clampf(pitch - event.relative.y * SENSITIVITY, -1.1, 0.35)
