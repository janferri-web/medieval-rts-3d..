extends StaticBody3D
## Alvo de palha (mato) num cavalete, para treinar o arco a cavalo.

const R := 0.48
const MID := 1.45

var disc: Node3D
var hits := 0
var _swing := 0.0
var _vel := 0.0


func _ready() -> void:
	collision_layer = 2
	var cs := CollisionShape3D.new()
	var c := CylinderShape3D.new()
	c.radius = 0.3
	c.height = 1.9
	cs.shape = c
	cs.position.y = 0.95
	add_child(cs)
	var f := MountedArms.Forge.new()
	var wood := Color(0.17, 0.10, 0.06)
	for s: float in [-1.0, 1.0]:
		f.rod("pano", Vector3(s * 0.42, -0.2, 0.05), Vector3(s * 0.10, 2.05, -0.10), 0.035, 0.03, wood)
	f.rod("pano", Vector3(0, -0.2, -0.75), Vector3(0, 2.0, -0.12), 0.035, 0.03, wood)
	f.rod("pano", Vector3(-0.42, 0.85, -0.02), Vector3(0.42, 0.85, -0.02), 0.028, 0.028, wood)
	add_child(f.done())
	disc = Node3D.new()
	disc.position = Vector3(0, MID, 0.07)
	disc.rotation.x = -0.09
	add_child(disc)
	var d := MountedArms.Forge.new()
	d.tube("pano", [Vector3(0, 0, -0.07), Vector3(0, 0, -0.07), Vector3(0, 0, 0.05), Vector3(0, 0, 0.05)], [0.0, R, R, 0.0], [Color(0.42, 0.33, 0.17)], 28)
	for i in 5:  # cordas de palha enroladas na borda
		var ring: Array = []
		for k in 29:
			var a := TAU * k / 28.0
			ring.append(Vector3(cos(a), sin(a), 0) * R + Vector3(0, 0, -0.06 + i * 0.026))
		d.tube("pano", ring, [0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017, 0.017], [Color(0.36, 0.27, 0.13).darkened(0.12 * (i % 2))], 5)
	var z := 0.052
	for r: Array in [[0.40, Color(0.72, 0.68, 0.58)], [0.33, Color(0.07, 0.06, 0.06)], [0.25, Color(0.72, 0.68, 0.58)], [0.17, Color(0.07, 0.06, 0.06)], [0.09, Color(0.45, 0.04, 0.03)]]:
		d.tube("pano", [Vector3(0, 0, z), Vector3(0, 0, z + 0.001)], [r[0], 0.0], [r[1]], 28)
		z += 0.0025
	disc.add_child(d.done())


func bullseye() -> Vector3:
	return disc.global_position


func contains(p: Vector3, margin := 0.05) -> bool:
	var l := disc.global_transform.affine_inverse() * p
	return absf(l.z) < 0.10 + margin and Vector2(l.x, l.y).length() < R + margin * 0.5


func hit(from_dir: Vector3, strength: float) -> bool:
	hits += 1
	_vel += signf(from_dir.dot(-global_transform.basis.z) + 0.01) * 1.6 * strength
	return true


func _physics_process(delta: float) -> void:
	if absf(_vel) < 0.001 and absf(_swing) < 0.001:
		return
	_vel += (-_swing * 70.0 - _vel * 6.0) * delta
	_swing = clampf(_swing + _vel * delta, -0.25, 0.25)
	disc.rotation.x = -0.09 - _swing
