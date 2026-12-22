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
var indoor := false  # dentro de casa a camera chega mais perto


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
	var fill := OmniLight3D.new()
	fill.light_color = Color(0.72, 0.82, 1.0)
	fill.light_energy = 0.9
	fill.light_cull_mask = 2  # so personagens
	fill.omni_range = 9.0
	fill.position = Vector3(0.6, 0.6, 0)
	cam.add_child(fill)
	if target:
		follow = target.global_position
		arm.add_excluded_object((target as CollisionObject3D).get_rid())


func add_shake(amount: float) -> void:
	shake = maxf(shake, amount)


func _process(delta: float) -> void:
	if controls and controls.camera_drag != Vector2.ZERO:
		yaw -= controls.camera_drag.x * SENSITIVITY
		pitch = clampf(pitch - controls.camera_drag.y * SENSITIVITY, -1.1, 0.35)
		controls.camera_drag = Vector2.ZERO
	if target:
		follow = follow.lerp(target.global_position, clampf(delta * 10.0, 0.0, 1.0))
	arm.spring_length = move_toward(arm.spring_length, 2.5 if indoor else DISTANCE, delta * 2.0)
	global_position = follow + Vector3(0, HEIGHT, 0)
	rotation = Vector3(pitch, yaw, 0)
	# tremor pelo deslocamento da lente (a posicao da camera e do SpringArm)
	var off := Vector2.ZERO
	if shake > 0.0:
		shake = maxf(0.0, shake - delta * 2.5)
		off = Vector2(randf_range(-1, 1), randf_range(-1, 1)) * shake * 0.06
	cam.h_offset = off.x
	cam.v_offset = off.y


func _unhandled_input(event: InputEvent) -> void:
	# mouse no computador (o toque ja vem pelo TouchControls)
	if event is InputEventMouseMotion and event.device != InputEvent.DEVICE_ID_EMULATION and event.button_mask & MOUSE_BUTTON_MASK_RIGHT:
		yaw -= event.relative.x * SENSITIVITY
		pitch = clampf(pitch - event.relative.y * SENSITIVITY, -1.1, 0.35)
