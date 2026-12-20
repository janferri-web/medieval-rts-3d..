class_name Dummy
extends StaticBody3D
## Boneco de treino (makiwara): balanca e pisca quando leva um golpe.

signal was_hit(strength: float)

const RADIUS := 0.2
const HEIGHT := 1.9

var top: Node3D
var straw_mat: StandardMaterial3D
var tilt := Vector2.ZERO  # inclinacao atual (x: frente/tras, y: lados)
var tilt_vel := Vector2.ZERO
var flash := 0.0
var hits := 0


func _ready() -> void:
	collision_layer = 2  # camada dos bonecos: a camera nao bate neles
	var cs := CollisionShape3D.new()
	var sh := CylinderShape3D.new()
	sh.radius = RADIUS
	sh.height = HEIGHT
	cs.shape = sh
	cs.position.y = HEIGHT / 2.0
	add_child(cs)
	top = Node3D.new()
	add_child(top)
	var wood := StandardMaterial3D.new()
	wood.albedo_color = Color(0.2, 0.12, 0.07)
	wood.roughness = 0.8
	var post := MeshInstance3D.new()
	var cm := CylinderMesh.new()
	cm.top_radius = 0.09
	cm.bottom_radius = 0.11
	cm.height = HEIGHT
	post.mesh = cm
	post.material_override = wood
	post.position.y = HEIGHT / 2.0
	top.add_child(post)
	straw_mat = StandardMaterial3D.new()
	straw_mat.albedo_color = Color(0.45, 0.36, 0.2)
	straw_mat.roughness = 0.95
	straw_mat.emission_enabled = true
	straw_mat.emission = Color(1.0, 0.25, 0.1)
	straw_mat.emission_energy_multiplier = 0.0
	var bundle := MeshInstance3D.new()
	var bm := CylinderMesh.new()
	bm.top_radius = 0.17
	bm.bottom_radius = 0.19
	bm.height = 0.9
	bundle.mesh = bm
	bundle.material_override = straw_mat
	bundle.position.y = 1.25
	top.add_child(bundle)
	for y in [0.92, 1.25, 1.58]:
		var rope := MeshInstance3D.new()
		var tm := TorusMesh.new()
		tm.inner_radius = 0.17
		tm.outer_radius = 0.21
		rope.mesh = tm
		rope.material_override = wood
		rope.position.y = y
		top.add_child(rope)


## Ponto de golpe: true se o ponto (global) esta dentro do boneco.
func contains(p: Vector3, margin := 0.05) -> bool:
	var local := p - global_position
	if local.y < 0.35 or local.y > HEIGHT:
		return false
	return Vector2(local.x, local.z).length() < RADIUS + margin


func hit(from_dir: Vector3, strength: float) -> bool:
	hits += 1
	var d := Vector3(from_dir.x, 0, from_dir.z).normalized()
	# empurra na direcao do golpe (eixo x = inclina para frente/tras em z)
	tilt_vel += Vector2(d.z, -d.x) * 3.5 * strength
	flash = 1.0
	was_hit.emit(strength)
	return true


func _physics_process(delta: float) -> void:
	# mola amortecida: volta para o lugar balancando
	var acc := -tilt * 60.0 - tilt_vel * 7.0
	tilt_vel += acc * delta
	tilt += tilt_vel * delta
	tilt = tilt.limit_length(0.45)
	top.rotation = Vector3(tilt.x, 0, tilt.y)
	if flash > 0.0:
		flash = maxf(0.0, flash - delta * 4.0)
		straw_mat.emission_energy_multiplier = flash * 2.5
