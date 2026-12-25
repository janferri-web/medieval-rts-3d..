class_name Merchant
extends Node3D
## O mercador do mercado coberto: fica atras da banca, pesa moedas na mao, olha
## para quem chega e compra o que o samurai achou. Frente em +Z (a banca).

const SIZE := 1.0
const CLOTH := """
shader_type spatial;
render_mode cull_disabled;
uniform sampler2D albedo : source_color, filter_linear_mipmap_anisotropic;
uniform sampler2D orm : filter_linear_mipmap;
uniform sampler2D bump : hint_normal, filter_linear_mipmap;
varying float up;
void vertex() { up = VERTEX.y; }
void fragment() {
	vec3 c = texture(albedo, UV).rgb;
	float g = dot(c, vec3(0.3, 0.55, 0.15));
	float skin = smoothstep(1.12, 1.4, c.r / max(c.b, 0.004)) * smoothstep(0.015, 0.05, g);
	// o pano azul vira vinho, o cinza vira linho; a pele, a barba e o cabelo ficam
	vec3 dye = mix(vec3(1.25, 1.08, 0.78), vec3(1.7, 0.5, 0.42), smoothstep(1.0, 1.35, c.b / max(c.r, 0.004)));
	vec3 wool = g * 1.5 * dye;
	float hair = smoothstep(1.44, 1.48, up);
	ALBEDO = mix(mix(wool, c, max(skin, hair)), c, 0.12);
	ROUGHNESS = clamp(texture(orm, UV).g + 0.05, 0.0, 1.0);
	METALLIC = 0.0;
	NORMAL_MAP = texture(bump, UV).rgb;
}
"""

const FAR := 32.0

var player: Player
var talking := false:
	set(v):
		talking = v
		nod = 1.0
var body: Samurai
var pose: RiderPose
var cam: Camera3D
var coin: MeshInstance3D
var clock := 0.0
var nod := 0.0
var toss := 0.0  # moeda jogada para cima
var rest := 2.0
var look := Vector3.BACK
var on := true


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	body = Samurai.new()
	body.model_path = "res://assets/characters/enemies/bebado/bebado.glb"
	body.anims_path = "res://assets/animations/enemy_bebado.res"
	body.with_sheath = false
	body.weapon_path = ""
	body.scale = Vector3.ONE * SIZE
	add_child(body)
	body.play("Idle", 0.0, 0.8)
	var mi: MeshInstance3D = body.model.find_children("*", "MeshInstance3D", true, false)[0]
	var base := mi.get_active_material(0) as BaseMaterial3D
	var m := ShaderMaterial.new()
	m.shader = Shader.new()
	m.shader.code = CLOTH
	m.set_shader_parameter("albedo", base.albedo_texture)
	m.set_shader_parameter("orm", base.roughness_texture if base.roughness_texture else base.metallic_texture)
	m.set_shader_parameter("bump", base.normal_texture)
	mi.set_surface_override_material(0, m)
	pose = RiderPose.wear(body)
	pose.active = true
	pose._fist.clear()  # dedos soltos, nao de punho
	pose.solve = _solve
	_hat()
	coin = MeshInstance3D.new()
	coin.mesh = CoinDrop.coin()
	add_child(coin)
	cam = Camera3D.new()
	cam.fov = 40.0
	add_child(cam)
	cam.look_at_from_position(to_global(Vector3(1.35, 1.72, 2.75)), to_global(Vector3(0.8, 1.38, 0.0)))
	look = global_basis.z


## Chapeu de feltro de aba larga, com pena.
func _hat() -> void:
	var slot := BoneAttachment3D.new()
	slot.bone_name = "Head"
	body.skeleton.add_child(slot)
	var p := SmithyProps.Piece.new()
	var felt := Color(0.13, 0.17, 0.09)
	p.lathe("couro", [Vector2(0.1, 0.0), Vector2(0.185, -0.012 + 0.012), Vector2(0.19, 0.008), Vector2(0.115, 0.018), Vector2(0.112, 0.03), Vector2(0.108, 0.09), Vector2(0.085, 0.13), Vector2(0.0, 0.14)], felt, 22, 1.12)
	p.lathe("couro", [Vector2(0.113, 0.02), Vector2(0.117, 0.022), Vector2(0.115, 0.045), Vector2(0.11, 0.047)], Color(0.3, 0.05, 0.04), 22, 1.12)
	p.tubes.tube("tinta", [Vector3(0.11, 0.03, 0.0), Vector3(0.14, 0.1, -0.03), Vector3(0.15, 0.19, -0.09), Vector3(0.13, 0.25, -0.17)], [Vector2(0.003, 0.003), Vector2(0.004, 0.02), Vector2(0.004, 0.024), Vector2(0.001, 0.002)], [Color(0.75, 0.7, 0.6)], 6)
	var hat := SmithyProps.single(p)
	# no topo da cabeca, em pe com o corpo parado
	var rest_head := body.skeleton.get_bone_global_rest(body.skeleton.find_bone("Head"))
	hat.transform = rest_head.affine_inverse() * Transform3D(Basis(Vector3.RIGHT, -0.12), Vector3(0, 1.665, 0.015))
	slot.add_child(hat)


func in_reach(p: Vector3) -> bool:
	var q := to_local(p)
	return absf(q.x) < 2.0 and q.z > 0.6 and q.z < 3.3 and absf(q.y) < 1.5


## Agradece a compra: a moeda voa mais alto.
func pleased(_made: bool) -> void:
	toss = 1.0
	rest = 3.0


func _process(delta: float) -> void:
	var eye := get_viewport().get_camera_3d()
	var near := eye == null or eye.global_position.distance_to(global_position) < FAR
	if near != on:
		on = near
		visible = near
		pose.active = near
		body.anim.active = near
	if not on:
		return
	clock += delta
	nod = move_toward(nod, 0.0, delta * 1.2)
	rest -= delta
	if rest <= 0.0:
		rest = randf_range(2.0, 4.5)
		toss = 1.0
	toss = move_toward(toss, 0.0, delta * 1.7)
	var want := global_basis * Vector3(0.35 * sin(clock * 0.31), -0.1, 1.0)
	if talking:
		want = cam.global_position - (global_position + Vector3.UP * 1.6)
	elif is_instance_valid(player) and player.global_position.distance_to(global_position) < 6.0:
		want = player.global_position + Vector3.UP * 1.5 - (global_position + Vector3.UP * 1.6)
	want = want.normalized() + Vector3.DOWN * 0.35 * sin(nod * PI * 2.0) * nod
	# nunca vira a cabeca para tras
	if want.dot(global_basis.z) < 0.25:
		want = global_basis.z
	look = look.slerp(want.normalized(), 1.0 - exp(-delta * 4.0)).normalized()
	var sk := body.skeleton
	var gt := global_transform
	var sway := sin(clock * 0.8) * 0.025
	var hip := sk.get_bone_global_rest(sk.find_bone("Hips")).origin * SIZE
	pose.hips = Transform3D(gt.basis, gt * Vector3(sway, hip.y - 0.02 + sin(clock * 1.6) * 0.004, 0.0))
	pose.lean = 0.10
	pose.twist = -0.10 + 0.05 * sin(clock * 0.5)
	pose.side = sway * 0.8
	pose.gaze = look
	for i in 2:
		var s := 1.0 if i == 0 else -1.0
		var foot := sk.get_bone_global_rest(sk.find_bone("LeftFoot" if i == 0 else "RightFoot")).origin * SIZE
		pose.feet[i] = gt * Vector3(s * 0.13, foot.y, 0.03 * s)
		pose.foot_dir[i] = gt.basis * Vector3(s * 0.25, 0, 1).normalized()
		pose.knee_dir[i] = gt.basis * Vector3(s * 0.15, 0, 1).normalized()
	pose.hands[0] = gt * LEFT
	pose.hands[1] = gt * _palm()
	var fly := toss * (1.0 - toss) * 4.0
	coin.global_transform = Transform3D(gt.basis * Basis(Vector3.RIGHT, toss * TAU * 2.0), gt * (_palm() + Vector3(0.0, 0.06 + fly * 0.3, 0.09)))


const LEFT := Vector3(0.30, 1.08, 0.36)  # apoiada na banca

func _palm() -> Vector3:
	return Vector3(-0.22, 1.16 + 0.015 * sin(clock * 1.1) + 0.05 * sin(toss * PI), 0.34)


## Esquerda espalmada na banca; direita aberta, palma para cima.
func _solve(sk: Skeleton3D, _h: Transform3D) -> void:
	var inv := sk.global_transform.affine_inverse()
	var spots := [LEFT, _palm()]
	# mao: +Y = dedos, +Z = palma, polegar em -X (esquerda) ou +X (direita)
	for i in 2:
		var palm := Vector3.DOWN if i == 0 else Vector3(0.1, 1.0, 0.1).normalized()
		var fingers := Vector3(-0.25, 0, 1).normalized() if i == 0 else Vector3(0.3, 0.0, 1).normalized()
		palm = (palm - fingers * palm.dot(fingers)).normalized()
		var b := global_basis.orthonormalized() * Basis(fingers.cross(palm), fingers, palm)
		pose.goal[i] = inv * (global_transform * (spots[i] as Vector3))
		pose.grip[i] = Quaternion((inv.basis.orthonormalized() * b).orthonormalized())
		pose.grip_w[i] = 1.0
