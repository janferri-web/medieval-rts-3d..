class_name Smith
extends Node3D
## O ferreiro: corpo do monge com avental de couro, barba, roupa de trabalho e
## martelo. Bate o ferro em brasa, vira a peca, olha para quem chega e conversa.

signal struck(at: Vector3)

const SIZE := 0.86
const CLOTH := """
shader_type spatial;
render_mode cull_disabled;
uniform sampler2D albedo : source_color, filter_linear_mipmap_anisotropic;
uniform sampler2D orm : filter_linear_mipmap;
uniform sampler2D bump : hint_normal, filter_linear_mipmap;
void fragment() {
	vec3 c = texture(albedo, UV).rgb;
	float g = dot(c, vec3(0.3, 0.55, 0.15));
	// a pele e avermelhada; pano e couro azulados viram linho e couro pardos
	float skin = smoothstep(1.35, 1.75, c.r / max(c.b, 0.004)) * smoothstep(0.03, 0.09, g);
	vec3 work = g * vec3(1.75, 1.3, 0.9);
	vec3 soot = c * mix(vec3(0.72, 0.6, 0.52), vec3(0.45, 0.36, 0.31), smoothstep(0.5, 0.75, texture(albedo, UV * 3.1 + 0.3).g));
	ALBEDO = mix(work, soot, skin);
	ROUGHNESS = clamp(texture(orm, UV).g + 0.05, 0.0, 1.0);
	METALLIC = 0.0;
	NORMAL_MAP = texture(bump, UV).rgb;
}
"""
## Avental e barba: pele do proprio corpo, afastada, recortada por UV2 (posicao no corpo).
const APRON := """
shader_type spatial;
render_mode cull_disabled;
varying vec3 at;
float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float n(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void vertex() { at = vec3(UV2, COLOR.r); }
void fragment() {
	float y = at.y;
	float x = abs(at.x);
	float half_w = mix(0.31, 0.2, smoothstep(1.25, 1.6, y));
	half_w = mix(half_w, 0.345, 1.0 - smoothstep(0.62, 1.1, y));
	float hem = 0.62 + 0.012 * sin(at.x * 23.0);
	float strap = step(1.76, y) * step(abs(x - 0.205), 0.024);
	float in_a = step(x, half_w) * step(hem, y) * step(y, 1.79);
	if (max(in_a, strap) < 0.5) { discard; }
	float worn = n(at.xy * 7.0) * 0.6 + n(at.xy * 31.0) * 0.4;
	vec3 c = mix(vec3(0.075, 0.034, 0.016), vec3(0.2, 0.1, 0.05), worn);
	c *= 1.0 - 0.65 * smoothstep(0.55, 0.8, n(at.xy * 4.0 + 7.0));  // manchas de fuligem
	float edge = min(half_w - x, min(y - hem, 1.79 - y));
	c = mix(c, vec3(0.045, 0.022, 0.012), 1.0 - smoothstep(0.012, 0.02, edge) * (1.0 - strap));
	float belt = smoothstep(0.03, 0.026, abs(y - 1.17));
	c = mix(c, vec3(0.035, 0.018, 0.01), belt);
	ALBEDO = c;
	ROUGHNESS = mix(0.55, 0.8, worn);
	SPECULAR = 0.4;
}
"""
const HAIR := """
shader_type spatial;
render_mode cull_disabled;
uniform float level = 0.0;  // 0 = pele, 1 = ponta do fio
varying vec2 at;
varying float layer;
float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float n(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void vertex() { at = UV2; layer = COLOR.r; }
void fragment() {
	float strand = n(vec2(at.x * 330.0 + sin(at.y * 40.0) * 2.0, at.y * 42.0));
	if (strand < layer * 0.92 - 0.06 + (1.0 - COLOR.g) * 0.9) { discard; }
	ALBEDO = mix(vec3(0.05, 0.03, 0.02), vec3(0.30, 0.20, 0.13), strand * (0.35 + 0.65 * layer));
	ROUGHNESS = 0.8;
	SPECULAR = 0.25;
}
"""

var player: Player
var anvil := Vector3.ZERO  # onde o martelo bate (no espaco da forja)
var body: Samurai
var pose: RiderPose
var hammer: MeshInstance3D
var tongs: MeshInstance3D
var iron: MeshInstance3D
var iron_mat: StandardMaterial3D
var talking := false  # com a loja aberta
var work := 0.0  # golpes pedidos (depois de uma compra)
var clock := 0.0
var t := 0.0  # tempo no golpe
var beat := 0  # golpe da serie
var rest := 1.5
var heat := 1.0
var up := 0.0  # 0 = martelo no ferro, 1 = no alto
var look := Vector3.FORWARD
var turn := 0.0
var _hit := false
var _chat := 0.0


func _ready() -> void:
	body = Samurai.new()
	body.model_path = "res://assets/characters/enemies/monge/monge.glb"
	body.anims_path = "res://assets/animations/enemy_monge.res"
	body.with_sheath = false
	body.weapon_path = ""
	body.scale = Vector3.ONE * SIZE
	add_child(body)
	body.play("Idle", 0.0, 0.8)
	_clothes()
	pose = RiderPose.wear(body)
	pose.active = true
	pose.solve = _solve
	hammer = SmithyProps.single(SmithyProps.hammer(0.36, 0.075, 0.18))
	body.hand_slot.add_child(hammer)
	hammer.transform = Transform3D(Basis(Vector3(0, 0, 1), Vector3(1, 0, 0), Vector3(0, 1, 0)).scaled(Vector3.ONE / SIZE), Vector3(0.0, 0.1, 0.035))
	tongs = SmithyProps.single(SmithyProps.tongs(0.62))
	add_child(tongs)
	var bar := SmithyProps.Piece.new()
	bar.tube("quente", [Vector3(0, -0.12, 0), Vector3(0, -0.119, 0), Vector3(0, 0.1, 0), Vector3(0, 0.2, 0), Vector3(0, 0.27, 0)], [0.0, Vector2(0.018, 0.008), Vector2(0.021, 0.007), Vector2(0.019, 0.006), 0.0], Color.WHITE, 4, true)
	iron = SmithyProps.single(bar)
	iron_mat = SmithyProps.material("quente").duplicate()
	iron.set_surface_override_material(0, iron_mat)
	iron.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(iron)
	look = global_basis.z


## Troca a cor da roupa e tira do proprio corpo a pele do avental e da barba.
func _clothes() -> void:
	var mi: MeshInstance3D = body.model.find_children("*", "MeshInstance3D", true, false)[0]
	var base := mi.get_active_material(0) as BaseMaterial3D
	var m := _shader(CLOTH)
	m.set_shader_parameter("albedo", base.albedo_texture)
	m.set_shader_parameter("orm", base.roughness_texture if base.roughness_texture else base.metallic_texture)
	m.set_shader_parameter("bump", base.normal_texture)
	mi.set_surface_override_material(0, m)
	var arr := mi.mesh.surface_get_arrays(0)
	_skin(mi, arr, _shader(APRON), [0.016], func(p: Vector3, n: Vector3) -> float:
		return 1.0 if n.z > -0.15 and p.z > -0.06 and absf(p.x) < 0.42 and p.y > 0.56 and p.y < 2.0 else 0.0)
	var layers: Array = []
	for i in 9:
		layers.append(0.003 + i * 0.0062)
	_skin(mi, arr, _shader(HAIR), layers, _beard)


## Onde ha barba: queixo e bochechas, ate as costeletas (peso 0..1).
func _beard(p: Vector3, _n: Vector3) -> float:
	var q := p - FACE
	if absf(q.x) > 0.13 or q.y < -0.16 or q.z < -0.09:
		return 0.0
	var top := lerpf(-0.045, 0.05, smoothstep(0.035, 0.1, absf(q.x)))
	return smoothstep(top + 0.012, top - 0.02, q.y) * smoothstep(-0.09, -0.03, q.z)

const FACE := Vector3(0, 2.06, 0.08)


func _shader(code: String) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = Shader.new()
	m.shader.code = code
	return m


func _skin(mi: MeshInstance3D, arr: Array, mat: Material, layers: Array, keep: Callable) -> void:
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var n: PackedVector3Array = arr[Mesh.ARRAY_NORMAL]
	var ix: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
	var bones: PackedInt32Array = arr[Mesh.ARRAY_BONES]
	var weights: PackedFloat32Array = arr[Mesh.ARRAY_WEIGHTS]
	var per := bones.size() / v.size()
	# mesma posicao = mesma normal, senao a pele abre nas emendas da textura
	var soft := {}
	for i in v.size():
		var key := v[i].snapped(Vector3.ONE * 0.0005)
		soft[key] = (soft.get(key, Vector3.ZERO) as Vector3) + n[i]
	var w := PackedFloat32Array()
	w.resize(v.size())
	for i in v.size():
		w[i] = keep.call(v[i], n[i])
	var out: Array = []
	out.resize(Mesh.ARRAY_MAX)
	var ov := PackedVector3Array()
	var on := PackedVector3Array()
	var ou := PackedVector2Array()
	var oc := PackedColorArray()
	var ob := PackedInt32Array()
	var ow := PackedFloat32Array()
	for l in layers.size():
		for f in range(0, ix.size(), 3):
			if w[ix[f]] + w[ix[f + 1]] + w[ix[f + 2]] < (2.5 if layers.size() == 1 else 0.05):
				continue
			for j in 3:
				var i := ix[f + j]
				var nn := (soft[v[i].snapped(Vector3.ONE * 0.0005)] as Vector3).normalized()
				var d := nn if layers.size() == 1 else (nn + Vector3(0, -0.9, 0.35) * (float(l) / layers.size())).normalized()
				ov.append(v[i] + d * float(layers[l]) * (1.0 if layers.size() == 1 else (0.4 + 0.6 * w[i])))
				on.append(nn)
				ou.append(Vector2(v[i].x, v[i].y))
				oc.append(Color(float(l) / maxf(layers.size() - 1, 1), w[i], 0))
				for b in per:
					ob.append(bones[i * per + b])
					ow.append(weights[i * per + b])
	if ov.is_empty():
		return
	out[Mesh.ARRAY_VERTEX] = ov
	out[Mesh.ARRAY_NORMAL] = on
	out[Mesh.ARRAY_TEX_UV2] = ou
	out[Mesh.ARRAY_COLOR] = oc
	out[Mesh.ARRAY_BONES] = ob
	out[Mesh.ARRAY_WEIGHTS] = ow
	var mesh := ArrayMesh.new()
	mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, out, [], {}, Mesh.ARRAY_FLAG_USE_8_BONE_WEIGHTS if per == 8 else 0)
	mesh.surface_set_material(0, mat)
	var e := MeshInstance3D.new()
	e.mesh = mesh
	e.skin = mi.skin
	e.layers = mi.layers
	if layers.size() > 1:
		e.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.get_parent().add_child(e)
	e.transform = mi.transform
	e.skeleton = mi.skeleton


# ------------------------------------------------------------------ trabalho

## Longe de todos: some e para de gastar.
func rest_now(off: bool) -> void:
	visible = not off
	set_process(not off)
	pose.active = not off
	body.anim.active = not off


## Bate mais uma serie (melhoria comprada).
func toil() -> void:
	work = 3.0
	rest = 0.0
	beat = 0  # serie inteira, sem pausa no meio
	heat = 1.0


func _process(delta: float) -> void:
	clock += delta
	var g := get_parent() as Node3D
	var near := is_instance_valid(player) and player.global_position.distance_to(global_position) < 5.0
	var idle := talking and work <= 0.0
	heat = move_toward(heat, 0.35, delta * 0.03)
	if rest > 0.0 or idle:
		rest -= delta
		up = move_toward(up, 0.0, delta * 2.2)
		if rest <= 0.0:
			beat = 0
			t = 0.0
			heat = 1.0
	else:
		t += delta
		# sobe devagar, para no alto, desce de uma vez e quica
		if t < 0.52:
			up = smoothstep(0.0, 0.52, t)
			_hit = false
		elif t < 0.6:
			up = 1.0
		elif t < 0.73:
			up = 1.0 - pow((t - 0.6) / 0.13, 2.0)
		else:
			if not _hit:
				_hit = true
				up = 0.0
				struck.emit(g.global_transform * anvil)
				work = maxf(work - 1.0, 0.0)
			up = 0.13 * sin(minf((t - 0.73) / 0.2, 1.0) * PI)
			if t > 0.98:
				t = 0.0
				beat += 1
				if beat >= 4:
					rest = randf_range(2.4, 4.0)
	# vira a peca entre as series
	turn = lerpf(turn, sin(clock * 0.7) * 0.5 if rest > 0.6 and not idle else 0.0, 1.0 - exp(-delta * 4.0))
	var c := g.global_transform * anvil
	var want := c - (global_position + Vector3.UP * 1.72)
	if talking or (near and rest > 0.0):
		var to := player.global_position + Vector3.UP * 1.6
		if talking:
			to = (g as Smithy).cam.global_position
		want = to - (global_position + Vector3.UP * 1.72)
	look = look.slerp(want.normalized(), 1.0 - exp(-delta * 5.0)).normalized()
	_chat = move_toward(_chat, 1.0 if idle else 0.0, delta * 1.6)
	_body()
	# ferro em brasa e tenaz
	var hand := global_transform * Vector3(0.36, 1.0, 0.36)
	var ax := (c - hand).normalized()
	var xf := Transform3D(_along(ax, turn), c - ax * 0.05 + Vector3.UP * 0.008)
	iron.global_transform = xf
	tongs.global_transform = Transform3D(_along(ax, turn), c - ax * 0.31 + Vector3.UP * 0.008)
	var hot := Color(1.0, 0.36, 0.06).lerp(Color(1.0, 0.72, 0.3), clampf(heat * 1.3 - 0.4, 0.0, 1.0))
	iron_mat.albedo_color = hot * (0.5 + 0.9 * heat)


func _along(y: Vector3, roll: float) -> Basis:
	var x := y.cross(Vector3.UP).normalized()
	return Basis(y, roll) * Basis(x, y, x.cross(y))


func _body() -> void:
	var breath := sin(clock * 1.7) * 0.006
	var sk := body.skeleton
	var gt := global_transform
	var hip := sk.get_bone_global_rest(sk.find_bone("Hips")).origin * SIZE
	var lean := lerpf(0.20, 0.02, up) * (1.0 - _chat * 0.7)
	pose.hips = Transform3D(gt.basis * Basis(Vector3.UP, 0.12 * up), gt * Vector3(-0.02 + 0.03 * up, hip.y - 0.045 + breath, -0.03 - lean * 0.2))
	pose.lean = lean
	pose.twist = lerpf(0.10, -0.38, up)
	pose.side = lerpf(0.02, -0.06, up)
	pose.gaze = look
	for i in 2:
		var s := 1.0 if i == 0 else -1.0
		var foot := sk.get_bone_global_rest(sk.find_bone("LeftFoot" if i == 0 else "RightFoot")).origin * SIZE
		pose.feet[i] = gt * Vector3(s * 0.2, foot.y, 0.1 if i == 0 else -0.13)
		pose.foot_dir[i] = gt.basis * Vector3(s * 0.35, 0, 1).normalized()
		pose.knee_dir[i] = gt.basis * Vector3(s * 0.25, 0, 1).normalized()
	# mao esquerda na tenaz; a direita fica com o martelo (ver _solve)
	pose.hands[0] = gt * Vector3(0.36, 1.0 + breath, 0.36)
	pose.hands[1] = gt * Vector3(-0.3, 1.1, 0.4)


func _solve(sk: Skeleton3D, _h: Transform3D) -> void:
	var inv := sk.global_transform.affine_inverse()
	var g := get_parent() as Node3D
	var c := g.global_transform * anvil
	var gt := global_transform
	# direita: do ferro ate o alto do ombro
	var h0 := Vector3(0.24, 0.12, 0.96).normalized()
	var d0 := Vector3(0.02, -1.0, 0.13)
	var h1 := Vector3(-0.05, 0.86, -0.5).normalized()
	var d1 := Vector3(0.1, 0.5, 0.86)
	var hd := h0.slerp(h1, up).normalized()
	var dd := d0.lerp(d1, up)
	if up > 0.0 and up < 1.0:
		dd += Vector3(0, 0.0, 0.7) * sin(up * PI)
	dd = (dd - hd * dd.dot(hd)).normalized()
	var low := gt.affine_inverse() * c - h0 * 0.36 + Vector3(0, 0.095, 0)
	var high := Vector3(-0.42, 1.72, 0.1)
	var at := low.lerp(high, up) + Vector3(-0.05, 0.0, 0.16) * sin(up * PI)
	pose.goal[1] = inv * (gt * at)
	var b := Basis(hd, dd, hd.cross(dd))
	pose.grip[1] = Quaternion((inv.basis.orthonormalized() * gt.basis * b).orthonormalized())
	pose.grip_w[1] = 1.0
	# esquerda: punho fechado no cabo da tenaz
	var hand := gt * Vector3(0.36, 1.0, 0.36)
	var ax := gt.basis.inverse() * (c - hand).normalized()
	var fd := Vector3(-0.45, -0.25, 0.75)
	fd = (fd - ax * fd.dot(ax)).normalized()
	var lb := Basis(-ax, fd, (-ax).cross(fd))
	pose.goal[0] = inv * hand
	pose.grip[0] = Quaternion((inv.basis.orthonormalized() * gt.basis * lb).orthonormalized())
	pose.grip_w[0] = 0.85
