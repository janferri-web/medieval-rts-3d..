class_name Tailor
extends Node3D
## A alfaiate: atras do balcao, com a fita metrica no pescoco. Olha para quem
## chega, alisa o pano e bate palmas quando vende. Frente em +Z.
## O corpo definitivo e assets/characters/enemies/alfaiate/alfaiate.glb (prompt 07 de
## docs/PROMPTS_MESHY_TRAJES.txt); ate ele chegar, ela usa o da Dama, com outras cores.

const OWN := "res://assets/characters/enemies/alfaiate/alfaiate.glb"
const OWN_ANIMS := "res://assets/animations/enemy_alfaiate.res"
const SIZE := 0.95
const DYE := """
shader_type spatial;
render_mode cull_disabled;
uniform sampler2D albedo : source_color, filter_linear_mipmap_anisotropic;
uniform sampler2D orm : filter_linear_mipmap;
uniform sampler2D bump : hint_normal, filter_linear_mipmap;
varying vec3 at;
const float HAND = 0.505;
const float EYES = 1.627;
const float MOUTH = 1.567;
void vertex() { at = vec3(UV2, COLOR.r - 0.5); }  // lugar de cada ponto no corpo parado (ver _still)
void fragment() {
	vec3 c = texture(albedo, UV).rgb;
	float g = dot(c, vec3(0.3, 0.55, 0.15));
	float hand = smoothstep(HAND, HAND + 0.02, abs(at.x));
	float oval = 1.0 - smoothstep(0.92, 1.02, length(vec2(at.x / 0.071, (at.y - 1.602) / 0.098)));
	float neck = smoothstep(1.455, 1.475, at.y) * (1.0 - smoothstep(1.53, 1.55, at.y)) * (1.0 - smoothstep(0.055, 0.065, abs(at.x)));
	float face = max(oval, neck) * smoothstep(0.03, 0.06, at.z);
	float red = smoothstep(1.2, 1.6, c.r / max(c.g, 0.004)) * smoothstep(0.04, 0.12, c.r);
	float sash = smoothstep(0.98, 1.0, at.y) * (1.0 - smoothstep(1.12, 1.14, at.y));
	// no rosto so ficam os olhos, as sobrancelhas e a boca: o resto e pele lisa
	float soft = dot(textureLod(albedo, UV, 4.5).rgb, vec3(0.3, 0.55, 0.15));
	float keep = max(exp(-pow((abs(at.x) - 0.032) / 0.02, 4.0) - pow((at.y - EYES) / 0.013, 4.0)), exp(-pow(at.x / 0.026, 4.0) - pow((at.y - MOUTH) / 0.012, 4.0)));
	float fg = mix(max(g, max(soft, 0.5)), g, keep);
	float bare = max(hand, face);
	float foot = 1.0 - smoothstep(0.1, 0.14, at.y);
	// o tecido manchado vira la lisa: so sobra a trama
	float gw = mix(g, 0.42, red * (1.0 - sash));
	gw = mix(gw, 0.2 + gw * 0.75, smoothstep(1.0, 1.02, at.y));
	vec3 wool = mix(vec3(0.05, 0.02, 0.026) + gw * vec3(0.9, 0.26, 0.3), gw * vec3(0.09, 0.27, 0.27), smoothstep(0.05, 0.22, gw));
	wool = mix(wool, vec3(0.5, 0.33, 0.12) * (0.4 + c.r), red * sash);
	vec3 skin = pow(vec3(mix(fg, 0.42 + g * 0.35, hand)), vec3(0.8)) * vec3(0.74, 0.5, 0.38);
	skin = mix(skin, vec3(0.42, 0.13, 0.11), exp(-pow(at.x / 0.022, 4.0) - pow((at.y - MOUTH) / 0.008, 4.0)) * (1.0 - smoothstep(0.3, 0.55, g)));
	float cheek = exp(-pow((abs(at.x) - 0.045) / 0.022, 2.0) - pow((at.y - 1.585) / 0.022, 2.0)) * face;
	skin = mix(skin, skin * vec3(1.12, 0.74, 0.68), cheek);
	float ax = abs(at.x);
	float brow = exp(-pow((ax - 0.034) / 0.018, 4.0) - pow((at.y - 1.651 + pow(abs(ax - 0.03) * 9.0, 2.0) * 0.12) / 0.0038, 2.0)) * oval;
	skin = mix(skin, vec3(0.16, 0.08, 0.05), brow * 0.75);
	vec3 hair = vec3(0.05, 0.022, 0.014) + min(g, 0.24) * vec3(0.5, 0.26, 0.16);
	vec3 o = mix(wool, skin, clamp(max(bare, foot * 0.8), 0.0, 1.0));
	o = mix(o, hair, max(smoothstep(1.46, 1.5, at.y), (1.0 - smoothstep(-0.12, -0.1, at.z)) * step(at.y, 1.46) * (1.0 - hand) * (1.0 - smoothstep(0.1, 0.16, g))) * (1.0 - bare));
	ALBEDO = o;
	ROUGHNESS = mix(0.9, 0.55, bare);
	SPECULAR = 0.3;
	NORMAL_MAP = mix(texture(bump, UV).rgb, vec3(0.5, 0.5, 1.0), face * (1.0 - keep));
}
"""

var player: Player
var cam: Camera3D
var talking := false
var body: Samurai
var pose: RiderPose
var clock := 0.0
var glad := 0.0  # vendeu: junta as maos
var look := Vector3.BACK


func _ready() -> void:
	var own := ResourceLoader.exists(OWN) and ResourceLoader.exists(OWN_ANIMS)
	body = Samurai.new()
	body.model_path = OWN if own else "res://assets/characters/enemies/dama/dama.glb"
	body.anims_path = OWN_ANIMS if own else "res://assets/animations/enemy_dama.res"
	body.with_sheath = false
	body.weapon_path = ""
	body.scale = Vector3.ONE * (1.0 if own else SIZE)
	add_child(body)
	body.play("Idle", 0.0, 0.8)
	if not own:
		var mi: MeshInstance3D = body.model.find_children("*", "MeshInstance3D", true, false)[0]
		var base := mi.get_active_material(0) as BaseMaterial3D
		var m := ShaderMaterial.new()
		m.shader = Shaders.of(DYE)
		m.set_shader_parameter("albedo", base.albedo_texture)
		m.set_shader_parameter("orm", base.roughness_texture if base.roughness_texture else base.metallic_texture)
		m.set_shader_parameter("bump", base.normal_texture)
		mi.mesh = _still(mi.mesh)
		mi.set_surface_override_material(0, m)
		_tools()
	pose = RiderPose.wear(body)
	pose.active = true
	pose._fist.clear()  # dedos soltos
	pose.solve = _solve
	look = global_basis.z


## Copia da malha que guarda, em cada ponto, onde ele fica no corpo parado: a tinta
## segue a mao e o rosto mesmo quando ela se mexe.
func _still(from: Mesh) -> ArrayMesh:
	var arr := from.surface_get_arrays(0)
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var at := PackedVector2Array()
	var deep := PackedColorArray()
	for p in v:
		at.append(Vector2(p.x, p.y))
		deep.append(Color(clampf(p.z + 0.5, 0.0, 1.0), 0, 0))
	arr[Mesh.ARRAY_TEX_UV2] = at
	arr[Mesh.ARRAY_COLOR] = deep
	var out := ArrayMesh.new()
	out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr, [], {}, Mesh.ARRAY_FLAG_USE_8_BONE_WEIGHTS if (arr[Mesh.ARRAY_BONES] as PackedInt32Array).size() == v.size() * 8 else 0)
	return out


## Fita metrica no pescoco e almofada de alfinetes no pulso.
func _tools() -> void:
	var sk := body.skeleton
	var p := SmithyProps.Piece.new()
	var line: Array = []
	var wide: Array = []
	for i in 31:
		var t := (i / 30.0 - 0.5) * 2.0
		var s := signf(t)
		var k := absf(t)
		if k < 0.42:  # por tras do pescoco
			var a := k / 0.42 * 1.75
			line.append(Vector3(s * sin(a) * 0.085, 1.475 - 0.02 * k, 0.045 - cos(a) * 0.085))
		else:
			var d := (k - 0.42) / 0.58
			line.append(Vector3(s * lerpf(0.084, 0.07, d), 1.465 - (0.4 if s > 0.0 else 0.3) * d, lerpf(0.06, 0.175, minf(d * 2.6, 1.0)) + 0.012))
		wide.append(Vector2(0.0085, 0.0022))
	p.tubes.tube("tinta", line, wide, [Color(0.82, 0.74, 0.5)], 6)
	_hang("UpperChest", p)
	var pin := SmithyProps.Piece.new()
	var wrist := sk.get_bone_global_rest(sk.find_bone("LeftHand")).origin
	pin.lathe("tinta", [Vector2(0.0, 0.0), Vector2(0.03, 0.004), Vector2(0.034, 0.016), Vector2(0.022, 0.03), Vector2(0.0, 0.034)], Color(0.42, 0.05, 0.07), 14)
	for i in 7:
		var a := i * 2.4
		var q := Vector3(cos(a) * 0.016, 0.026, sin(a) * 0.016)
		pin.rod("aco", q, q * 1.6, 0.0012, 0.0012, SmithyProps.STEEL, 4)
	var slot := BoneAttachment3D.new()
	sk.add_child(slot)
	slot.bone_name = "LeftHand"
	var mi := SmithyProps.single(pin)
	mi.transform = sk.get_bone_global_rest(sk.find_bone("LeftHand")).affine_inverse() * Transform3D(Basis(Vector3.BACK, -0.75), wrist + Vector3(0.0, 0.03, 0.0))
	slot.add_child(mi)


func _hang(bone: String, p: SmithyProps.Piece) -> void:
	var slot := BoneAttachment3D.new()
	body.skeleton.add_child(slot)
	slot.bone_name = bone
	var mi := SmithyProps.single(p)
	mi.transform = body.skeleton.get_bone_global_rest(body.skeleton.find_bone(bone)).affine_inverse()
	slot.add_child(mi)


func rest_now(on: bool) -> void:
	visible = not on
	pose.active = not on
	body.anim.active = not on


func _process(delta: float) -> void:
	if not visible:
		return
	clock += delta
	glad = move_toward(glad, 0.0, delta * 0.55)
	var eye := global_position + Vector3.UP * 1.55
	var want := global_basis * Vector3(0.45 * sin(clock * 0.27), -0.35 + 0.1 * sin(clock * 0.5), 1.0)  # olha o pano
	if talking and cam:
		want = cam.global_position - eye
	elif is_instance_valid(player) and player.global_position.distance_to(global_position) < 6.0:
		want = player.global_position + Vector3.UP * 1.5 - eye
	want = want.normalized() + Vector3.DOWN * 0.3 * sin(glad * PI * 3.0) * glad
	if want.dot(global_basis.z) < 0.25:
		want = global_basis.z
	look = look.slerp(want.normalized(), 1.0 - exp(-delta * 4.0)).normalized()
	var sk := body.skeleton
	var k := body.scale.x
	var gt := global_transform
	var sway := sin(clock * 0.7) * 0.02
	pose.hips = Transform3D(gt.basis, gt * Vector3(sway, sk.get_bone_global_rest(sk.find_bone("Hips")).origin.y * k - 0.015 + sin(clock * 1.5) * 0.004, 0.0))
	pose.lean = 0.07 + 0.05 * sin(glad * PI)
	pose.twist = 0.04 * sin(clock * 0.4)
	pose.side = sway * 0.8
	pose.gaze = look
	for i in 2:
		var s := 1.0 if i == 0 else -1.0
		var foot := sk.get_bone_global_rest(sk.find_bone("LeftFoot" if i == 0 else "RightFoot")).origin * k
		pose.feet[i] = gt * Vector3(s * 0.1, foot.y, 0.02 * s)
		pose.foot_dir[i] = gt.basis * Vector3(s * 0.2, 0, 1).normalized()
		pose.knee_dir[i] = gt.basis * Vector3(s * 0.12, 0, 1).normalized()
		pose.hands[i] = gt * _palm(i)


## Uma mao segura o balcao, a outra alisa o pano; feliz, junta as duas.
func _palm(i: int) -> Vector3:
	var s := 1.0 if i == 0 else -1.0
	var idle := Vector3(0.27, 1.045, 0.36) if i == 0 else Vector3(-0.2 + 0.09 * sin(clock * 0.9), 1.05, 0.4 + 0.03 * cos(clock * 0.9))
	return idle.lerp(Vector3(s * (0.035 + 0.03 * absf(sin(glad * 14.0))), 1.2, 0.3), smoothstep(0.0, 0.25, glad))


func _solve(sk: Skeleton3D, _h: Transform3D) -> void:
	var inv := sk.global_transform.affine_inverse()
	var up := smoothstep(0.0, 0.25, glad)
	for i in 2:
		var s := 1.0 if i == 0 else -1.0
		var palm := Vector3.DOWN.lerp(Vector3(-s, 0.0, 0.0), up).normalized()
		var fingers := Vector3(-s * 0.25, 0, 1).lerp(Vector3(0, 0.8, 0.6), up).normalized()
		palm = (palm - fingers * palm.dot(fingers)).normalized()
		var b := global_basis.orthonormalized() * Basis(fingers.cross(palm), fingers, palm)
		pose.goal[i] = inv * (global_transform * _palm(i))
		pose.grip[i] = Quaternion((inv.basis.orthonormalized() * b).orthonormalized())
		pose.grip_w[i] = 1.0
