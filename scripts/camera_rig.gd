extends Node3D
## Camera em terceira pessoa: orbita, desvia de paredes, trava no alvo e treme com impactos.

var yaw := PI
var pitch := -0.32
var target: Node3D = null          # jogador
var lock_target: Node3D = null     # inimigo travado
var arm: SpringArm3D
var cam: Camera3D
var _trauma := 0.0
var _follow := Vector3.ZERO
var touch_sens := 0.0055
var mouse_sens := 0.0032
var pad_sens := 2.6
var arm_length := 5.8


func _ready() -> void:
	top_level = true
	arm = SpringArm3D.new()
	arm.spring_length = arm_length
	arm.collision_mask = 1
	arm.margin = 0.3
	var sh := SphereShape3D.new()
	sh.radius = 0.35
	arm.shape = sh
	add_child(arm)
	cam = Camera3D.new()
	cam.fov = 68.0
	cam.far = 160.0
	cam.near = 0.1
	arm.add_child(cam)
	cam.current = true


func snap_to_target() -> void:
	if target:
		_follow = target.global_position + Vector3.UP * 1.7
		global_position = _follow


func _unhandled_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED and event.device != -1:
		yaw -= event.relative.x * mouse_sens
		pitch -= event.relative.y * mouse_sens


func shake(amount: float) -> void:
	_trauma = clampf(_trauma + amount, 0.0, 1.0)


func _process(delta: float) -> void:
	if target == null:
		return
	# Entrada de olhar: toque, controle.
	var look := Game.touch_look
	Game.touch_look = Vector2.ZERO
	yaw -= look.x * touch_sens
	pitch -= look.y * touch_sens
	var pad := Input.get_vector("cam_left", "cam_right", "cam_up", "cam_down")
	yaw -= pad.x * pad_sens * delta
	pitch -= pad.y * pad_sens * 0.7 * delta

	var focus := target.global_position + Vector3.UP * 1.7
	if lock_target and is_instance_valid(lock_target) and not lock_target.dead:
		var tp: Vector3 = lock_target.global_position + Vector3.UP * lock_target.body_height * 0.6
		var to: Vector3 = tp - focus
		var want_yaw := atan2(-to.x, -to.z)
		yaw = lerp_angle(yaw, want_yaw, clampf(8.0 * delta, 0.0, 1.0))
		var flat := Vector2(to.x, to.z).length()
		var want_pitch := clampf(atan2(to.y - 0.6, flat) - 0.12, -0.6, 0.1)
		pitch = lerpf(pitch, want_pitch, clampf(4.0 * delta, 0.0, 1.0))
		focus = focus.lerp((focus + tp) * 0.5, 0.18)
	pitch = clampf(pitch, -1.15, 0.45)

	_follow = _follow.lerp(focus, clampf(14.0 * delta, 0.0, 1.0))
	global_position = _follow
	rotation = Vector3(pitch, yaw, 0)

	# Tremor da camera.
	_trauma = max(0.0, _trauma - delta * 1.8)
	var s := _trauma * _trauma
	cam.h_offset = randf_range(-1, 1) * 0.35 * s
	cam.v_offset = randf_range(-1, 1) * 0.35 * s


## Vetores de movimento relativos a camera (planos).
func forward_flat() -> Vector3:
	var f := -global_transform.basis.z
	f.y = 0
	return f.normalized()


func right_flat() -> Vector3:
	var r := global_transform.basis.x
	r.y = 0
	return r.normalized()
