class_name SpiderRig
extends Node3D
## Corpo da Aranha Ametista. Nao usa animacoes prontas (o esqueleto nao e de
## gente): cada pata fica plantada num ponto do chao e da um passo quando o
## corpo se afasta; as juntas sao calculadas para o pe alcancar esse ponto.
## Os golpes mexem so no corpo e em algumas patas (dicionario `pose`).

signal stepped(at: Vector3)

const MODEL := "res://assets/characters/enemies/aranha/aranha.glb"
const GLOW := "res://assets/characters/enemies/aranha/aranha_brilho.png"
const SHIFT := -1.4  # o modelo recua: a origem fica logo atras da cabeca (medida do modelo)
const LEGS: Array[String] = ["R1", "R2", "R3", "R4", "L1", "L2", "L3", "L4"]
const GROUP := [0, 1, 0, 1, 1, 0, 1, 0]  # as patas andam em dois grupos alternados
## Pontas das patas no modelo parado.
const TIPS := [Vector3(-1.70, 0, 4.33), Vector3(-4.64, 0, 3.75), Vector3(-5.96, 0, 1.08), Vector3(-5.96, 0, -3.16),
	Vector3(1.30, 0, 4.35), Vector3(4.58, 0, 3.69), Vector3(5.96, 0, 0.99), Vector3(5.83, 0, -4.37)]
const HEAD := Vector3(0, 2.25, 1.35)  # no modelo
const BELLY := Vector3(0, 3.1, -2.3)

static var _mats := {}

var size := 0.5  # metros por medida do modelo
var skeleton: Skeleton3D
var mesh: MeshInstance3D
var mat: StandardMaterial3D
var glow := 0.6
var glow_to := 0.6
var flicker := 0.0
## y, z (m), pitch (+ = cabeca para baixo), yaw, roll, abd (+ = abdomen para cima)
## e uma chave por pata ("R1": Vector3 no espaco do corpo, "R1w": quanto vale 0..1).
var pose := {}
var quick := 26.0  # rapidez com que o corpo segue a pose
var speed := Vector3.ZERO
var airborne := false
var ground_ray := true

var _now := {"y": 0.0, "z": 0.0, "pitch": 0.0, "yaw": 0.0, "roll": 0.0, "abd": 0.0}
var _w := PackedFloat32Array()
var _over: Array[Vector3] = []
var _home: Array[Vector3] = []
var plant: Array[Vector3] = []  # pontas no mundo
var _from: Array[Vector3] = []
var _step: PackedFloat32Array  # < 0 = plantada
var _step_len := 0.2
var _last_group := 1
var _legs: Array[Dictionary] = []
var _thorax := 0
var _abdomen := 0
var _th_rest: Transform3D
var _th_inv: Quaternion
var _ab_local: Quaternion
var _delta_t := Transform3D.IDENTITY
var joints: Array[Vector3] = []  # 4 por pata, no mundo (para os golpes na pata)
var _t := 0.0


func _ready() -> void:
	var m: Node3D = load(MODEL).instantiate()
	m.scale = Vector3.ONE * size
	m.position.z = SHIFT * size
	add_child(m)
	skeleton = m.find_children("*", "Skeleton3D", true, false)[0]
	mesh = m.find_children("*", "MeshInstance3D", true, false)[0]
	mesh.layers |= 2  # luz dos personagens
	mesh.extra_cull_margin = 2.0
	mat = (mesh.get_active_material(0) as StandardMaterial3D).duplicate()
	mat.emission_enabled = true
	mat.emission = Color.BLACK
	mat.emission_operator = BaseMaterial3D.EMISSION_OP_ADD
	mat.emission_texture = load(GLOW)
	mesh.set_surface_override_material(0, mat)
	_thorax = skeleton.find_bone("Thorax")
	_abdomen = skeleton.find_bone("Abdomen")
	_th_rest = skeleton.get_bone_global_rest(_thorax)
	_th_inv = _th_rest.basis.get_rotation_quaternion().inverse()
	_ab_local = skeleton.get_bone_rest(_abdomen).basis.get_rotation_quaternion()
	for i in 8:
		var l := {"b": [], "q": []}
		for part: String in ["Coxa", "Femur", "Tibia"]:
			var b := skeleton.find_bone("Leg_%s_%s" % [LEGS[i], part])
			l["b"].append(b)
			l["q"].append(skeleton.get_bone_global_rest(b).basis.get_rotation_quaternion())
			l[part] = skeleton.get_bone_global_rest(b).origin
		var tip: Vector3 = TIPS[i]
		l["flat"] = Vector2(tip.x - l["Coxa"].x, tip.z - l["Coxa"].z).angle()
		l["a"] = (l["Tibia"] - l["Femur"]).length()
		l["b_len"] = (tip - l["Tibia"]).length()
		l["tip"] = tip
		_legs.append(l)
		_home.append(Vector3(tip.x, 0, tip.z + SHIFT) * size)
		_over.append(Vector3.ZERO)
		for k in 4:
			joints.append(Vector3.ZERO)
	_w.resize(8)
	_step.resize(8)
	_step.fill(-1.0)
	reset()


## Planta todas as patas no lugar (ao nascer ou ao aparecer em outro ponto).
func reset() -> void:
	plant.clear()
	_from.clear()
	for i in 8:
		var p := _floor(global_transform * _home[i])
		plant.append(p)
		_from.append(p)
		_step[i] = -1.0
	advance(0.0)


func _floor(p: Vector3) -> Vector3:
	if ground_ray and is_inside_tree():
		var y := global_position.y
		var q := PhysicsRayQueryParameters3D.create(Vector3(p.x, y + 1.2, p.z), Vector3(p.x, y - 1.2, p.z), 1)
		var hit := get_world_3d().direct_space_state.intersect_ray(q)
		if not hit.is_empty():
			return hit["position"]
	return Vector3(p.x, global_position.y, p.z)


func advance(delta: float) -> void:
	_t += delta
	var k := 1.0 - exp(-quick * delta) if delta > 0.0 else 1.0
	for c: String in _now:
		_now[c] = lerpf(_now[c], float(pose.get(c, 0.0)), k)
	var flat := Vector3(speed.x, 0, speed.z)
	_feet(delta, k, flat)
	var life := sin(_t * 1.9) * 0.02 / 0.5 * size
	var bob := sin(_t * 17.0) * 0.022 * clampf(flat.length() / 4.0, 0.0, 1.0)
	var turn := Basis.from_euler(Vector3(_now["pitch"], _now["yaw"], _now["roll"]))
	var piv := _th_rest.origin
	_delta_t = Transform3D(turn, piv + Vector3(0, (float(_now["y"]) + life + bob) / size, float(_now["z"]) / size) - turn * piv)
	var tq := turn.get_rotation_quaternion()
	skeleton.set_bone_pose_position(_thorax, _parent_inv() * (_delta_t * _th_rest.origin))
	skeleton.set_bone_pose_rotation(_thorax, _root_q().inverse() * tq * _th_inv.inverse())
	# o eixo do abdomen e o do corpo: gira em X antes da pose original
	var ab: float = _now["abd"] + sin(_t * 1.9 - 0.7) * 0.025
	var ab_rest := _th_inv.inverse() * _ab_local
	skeleton.set_bone_pose_rotation(_abdomen, _th_inv * Quaternion(Vector3.RIGHT, ab) * ab_rest)
	var to_model := (_delta_t.affine_inverse() * skeleton.global_transform.affine_inverse())
	var to_world := skeleton.global_transform * _delta_t
	for i in 8:
		_solve(i, to_model * _tip(i), to_world)
	glow = move_toward(glow, glow_to, delta * 3.0)
	var f := 1.0 if flicker <= 0.0 else (0.25 + 0.75 * absf(sin(_t * 23.0) * sin(_t * 9.0)))
	mat.emission_energy_multiplier = glow * f * (1.0 + 0.12 * sin(_t * 3.0))


func _parent_inv() -> Transform3D:
	return skeleton.get_bone_global_rest(skeleton.get_bone_parent(_thorax)).affine_inverse()


func _root_q() -> Quaternion:
	return skeleton.get_bone_global_rest(skeleton.get_bone_parent(_thorax)).basis.get_rotation_quaternion()


## Onde a ponta da pata esta agora: no passo, plantada, ou na pose do golpe.
func _tip(i: int) -> Vector3:
	var p := plant[i]
	if _step[i] >= 0.0:
		p.y += sin(clampf(_step[i], 0.0, 1.0) * PI) * 0.34 * size / 0.5
	if _w[i] > 0.001:
		p = p.lerp(global_transform * _over[i], _w[i])
	return p


func _feet(delta: float, k: float, flat: Vector3) -> void:
	var xf := global_transform
	var worst := [0.0, 0.0]
	var moving := [false, false]
	var spd := flat.length()
	_step_len = lerpf(0.24, 0.12, clampf(spd / 5.0, 0.0, 1.0))
	var lead := flat * _step_len * 0.55
	for i in 8:
		var id := LEGS[i]
		var want: float = pose.get(id + "w", 1.0 if pose.has(id) else 0.0)
		if pose.has(id):
			_over[i] = pose[id] if _w[i] < 0.02 else _over[i].lerp(pose[id], k)
		elif airborne:
			# no ar as patas encolhem para perto do corpo
			want = 1.0
			_over[i] = _home[i] * Vector3(0.72, 0, 0.8) + Vector3(0, 0.25 * size, 0)
		_w[i] = lerpf(_w[i], want, k)
		if want > 0.5:
			plant[i] = Vector3((xf * _over[i]).x, xf.origin.y, (xf * _over[i]).z)
			_step[i] = -1.0
			continue
		var goal := xf * _home[i] + lead
		if _step[i] >= 0.0:
			_step[i] += delta / _step_len
			var s := smoothstep(0.0, 1.0, minf(_step[i], 1.0))
			var to := Vector3(goal.x, _from[i].y, goal.z)
			plant[i] = _from[i].lerp(to, s)
			moving[GROUP[i]] = true
			if _step[i] >= 1.0:
				_step[i] = -1.0
				plant[i] = _floor(plant[i])
				if i in [0, 3, 4, 7]:
					stepped.emit(plant[i])
		else:
			var d := goal - plant[i]
			d.y = 0.0
			worst[GROUP[i]] = maxf(worst[GROUP[i]], d.length())
	var limit := 0.34 * size / 0.5
	var g := 0 if worst[0] > worst[1] + 0.05 or _last_group == 1 else 1
	if moving[0] or moving[1] or worst[g] < limit:
		return
	_last_group = g
	for i in 8:
		if GROUP[i] == g and _step[i] < 0.0 and _w[i] < 0.5:
			_step[i] = 0.0
			_from[i] = plant[i]


## Juntas de uma pata: gira a base para o lado do alvo e dobra o joelho para cima.
func _solve(i: int, goal: Vector3, to_world: Transform3D) -> void:
	var l := _legs[i]
	var p0: Vector3 = l["Coxa"]
	var turn := clampf(angle_difference(Vector2(goal.x - p0.x, goal.z - p0.z).angle(), l["flat"]), -1.25, 1.25)
	var q1 := Quaternion(Vector3.UP, turn)
	var p1: Vector3 = p0 + q1 * (l["Femur"] - p0)
	var a_vec: Vector3 = q1 * (l["Tibia"] - l["Femur"])
	var b_vec: Vector3 = q1 * (l["tip"] - l["Tibia"])
	var a: float = l["a"]
	var b: float = l["b_len"]
	var d := goal - p1
	var dist := clampf(d.length(), absf(a - b) + 0.05, a + b - 0.02)
	var dir := d.normalized() if d.length() > 0.01 else Vector3.DOWN
	# o joelho sobe no plano que sai do corpo na direcao da pata
	var out := Vector3(cos(l["flat"] - turn), 0, sin(l["flat"] - turn))
	var up := Vector3.UP + out * 0.35
	up = (up - dir * up.dot(dir)).normalized()
	var c := clampf((a * a + dist * dist - b * b) / (2.0 * a * dist), -1.0, 1.0)
	var knee := p1 + dir * a * c + up * a * sqrt(1.0 - c * c)
	var tip := p1 + dir * dist
	var q2 := Quaternion(a_vec.normalized(), (knee - p1).normalized()) * q1
	var q3 := Quaternion(b_vec.normalized(), (tip - knee).normalized()) * q1
	var r: Array = l["q"]
	var bones: Array = l["b"]
	skeleton.set_bone_pose_rotation(bones[0], _th_inv * q1 * r[0])
	skeleton.set_bone_pose_rotation(bones[1], (q1 * r[0]).inverse() * q2 * r[1])
	skeleton.set_bone_pose_rotation(bones[2], (q2 * r[1]).inverse() * q3 * r[2])
	joints[i * 4] = to_world * p0
	joints[i * 4 + 1] = to_world * p1
	joints[i * 4 + 2] = to_world * knee
	joints[i * 4 + 3] = to_world * tip


func head() -> Vector3:
	return skeleton.global_transform * (_delta_t * HEAD)


func belly() -> Vector3:
	return skeleton.global_transform * (_delta_t * BELLY)


## A lamina encostou numa pata?
func touches_leg(p: Vector3, r: float) -> bool:
	for i in 8:
		for k in 3:
			var a := joints[i * 4 + k]
			if Geometry3D.get_closest_point_to_segment(p, a, joints[i * 4 + k + 1]).distance_squared_to(p) < r * r:
				return true
	return false
