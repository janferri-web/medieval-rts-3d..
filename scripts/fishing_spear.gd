class_name FishingSpear
extends SkeletonModifier3D
## Lanca de pesca (yasu) na mao direita e o movimento dos bracos por cima da
## animacao de mergulho: carregar, armar e estocar. Ombro, cotovelo e punho sao
## calculados para a mao chegar no ponto certo; os dedos fecham como na katana.

const AXIS := Vector3(0.66, 0.75, 0.0)  # a haste cruza a palma na diagonal (osso da mao)
const GRIP := Vector3(0.0, 0.085, 0.03)
const TIP := 1.02  # da mao ate as pontas
const TAIL := 0.72

## Pontos da mao direita a partir do ombro: x para fora, y para as costas,
## z para onde a lanca aponta. Depois: giro do tronco, ombro para a frente,
## e a mao esquerda (mesma conta, do outro lado).
const CARRY := {"r": Vector3(0.10, -0.33, 0.10), "twist": 0.0, "reach": 0.0, "l": Vector3(0.1, -0.2, 0.3), "lw": 0.0}
const WOUND := {"r": Vector3(0.17, -0.10, -0.20), "twist": -0.38, "reach": -0.18, "l": Vector3(0.02, -0.14, 0.40), "lw": 0.85}
const STRUCK := {"r": Vector3(0.10, -0.19, 0.40), "twist": 0.42, "reach": 0.42, "l": Vector3(0.12, -0.2, -0.28), "lw": 0.85}

const BRACED := {"r": Vector3(-0.12, -0.24, 0.05), "twist": -0.15, "reach": 0.0, "l": Vector3(0.1, -0.2, 0.3), "lw": 0.0}

var aim := Vector3.FORWARD  # no mundo
var wind := 0.0  # 0 carregando .. 1 armada
var brace := 0.0  # 0 .. 1 segura com as duas maos (briga)
var thrust := 0.0  # 0 .. 1 estendida
var hold: Node3D  # a lanca
var tip: Node3D  # ponta (o peixe fica aqui)
var _fingers := {}  # osso -> rotacao fechada


## Prende no esqueleto do samurai e copia os dedos fechados da pose da espada.
static func wear(s: Samurai) -> FishingSpear:
	var f := FishingSpear.new()
	f.name = "Lanca"
	s.skeleton.add_child(f)
	var an := s.anim.get_animation("Sword_Idle")
	for i in s.skeleton.get_bone_count():
		var n := s.skeleton.get_bone_name(i)
		if not n.begins_with("Right") or not (n.contains("Proximal") or n.contains("Intermediate") or n.contains("Distal") or n.contains("Metacarpal")):
			continue
		for t in an.get_track_count():
			if an.track_get_type(t) == Animation.TYPE_ROTATION_3D and String(an.track_get_path(t)).ends_with(":" + n):
				f._fingers[i] = an.rotation_track_interpolate(t, 0.0)
	for r: int in f._fingers.keys():  # a esquerda fecha como a direita, no espelho
		var l := s.skeleton.find_bone(s.skeleton.get_bone_name(r).replace("Right", "Left"))
		var q: Quaternion = f._fingers[r]
		f._fingers[l] = Quaternion(q.x, -q.y, -q.z, q.w)
	f.hold = _build()
	s.hand_slot.add_child(f.hold)
	var a := AXIS.normalized()
	var side := a.cross(Vector3.BACK).normalized()
	f.hold.transform = Transform3D(Basis(side, a, side.cross(a)), GRIP)
	f.tip = f.hold.get_node("Ponta")
	f.show_spear(false)
	return f


func show_spear(on: bool) -> void:
	active = on
	hold.visible = on


static func _build() -> Node3D:
	var root := Node3D.new()
	var bamboo := StandardMaterial3D.new()
	bamboo.albedo_color = Color(0.24, 0.17, 0.09)
	bamboo.roughness = 0.6
	var iron := StandardMaterial3D.new()
	iron.albedo_color = Color(0.34, 0.33, 0.33)
	iron.metallic = 0.75
	iron.roughness = 0.45
	var rope := StandardMaterial3D.new()
	rope.albedo_color = Color(0.42, 0.35, 0.24)
	rope.roughness = 0.95
	var tube := func(r0: float, r1: float, from: Vector3, to: Vector3, m: Material, sides := 8) -> void:
		var c := CylinderMesh.new()
		c.bottom_radius = r0
		c.top_radius = r1
		c.height = from.distance_to(to)
		c.radial_segments = sides
		c.rings = 1
		var mi := MeshInstance3D.new()
		mi.mesh = c
		mi.material_override = m
		var y := (to - from).normalized()
		var x := y.cross(Vector3.BACK).normalized()
		mi.transform = Transform3D(Basis(x, y, x.cross(y)), (from + to) * 0.5)
		mi.layers |= 2
		root.add_child(mi)
	var shaft := TIP - 0.24
	tube.call(0.0135, 0.0115, Vector3(0, -TAIL, 0), Vector3(0, shaft, 0), bamboo)
	var y := -TAIL + 0.16
	while y < shaft - 0.1:  # nos do bambu
		tube.call(0.0162, 0.0162, Vector3(0, y, 0), Vector3(0, y + 0.012, 0), bamboo)
		y += 0.235
	for i in 7:  # corda que prende as pontas
		tube.call(0.0185, 0.0185, Vector3(0, shaft - 0.085 + i * 0.012, 0), Vector3(0, shaft - 0.076 + i * 0.012, 0), rope)
	for i in 5:  # e na pegada
		tube.call(0.017, 0.017, Vector3(0, -0.05 + i * 0.02, 0), Vector3(0, -0.036 + i * 0.02, 0), rope)
	for i in 3:  # tres pontas de ferro, com farpa
		var a := TAU * i / 3.0
		var out := Vector3(cos(a), 0, sin(a))
		var knee := out * 0.034 + Vector3(0, shaft + 0.06, 0)
		var end := out * 0.03 + Vector3(0, TIP, 0)
		tube.call(0.006, 0.0055, out * 0.01 + Vector3(0, shaft - 0.03, 0), knee, iron, 6)
		tube.call(0.0055, 0.0008, knee, end, iron, 6)
		tube.call(0.003, 0.0004, end - Vector3(0, 0.03, 0), end - Vector3(0, 0.055, 0) - out * 0.014, iron, 5)
	var t := Node3D.new()
	t.name = "Ponta"
	t.position.y = TIP - 0.09
	root.add_child(t)
	return root


func _mix(key: String) -> Variant:
	return lerp(lerp(lerp(CARRY[key], WOUND[key], wind), STRUCK[key], thrust), BRACED[key], brace)


func _process_modification_with_delta(_delta: float) -> void:
	var sk := get_skeleton()
	if sk == null:
		return
	var inv := sk.global_transform.basis.orthonormalized().inverse()
	var f := (inv * aim).normalized()
	# o tronco acompanha: gira para armar e se solta na estocada
	var tw: float = _mix("twist")
	for n in ["Spine", "Chest", "UpperChest"]:
		var b := sk.find_bone(n)
		sk.set_bone_pose_rotation(b, sk.get_bone_pose_rotation(b) * Quaternion(Vector3.UP, tw / 3.0))
	var chest := sk.get_bone_global_pose(sk.find_bone("UpperChest")).basis.orthonormalized()
	# costas = para onde o peito nao olha; "fora" = lado direito, em volta da mira
	var back := -chest.z
	if absf(back.dot(f)) > 0.75:  # corpo em pe: a frente dele e a mira
		back = chest.y
	back = (back - f * back.dot(f)).normalized()
	var out := f.cross(back).normalized()
	if out.dot(-chest.x) < 0.0:
		out = -out
	_shoulder(sk, "RightShoulder", f, _mix("reach"))
	_arm(sk, "Right", _mix("r"), out, back, f, 1.0, true)
	var lw: float = _mix("lw")
	if lw > 0.01:
		_arm(sk, "Left", _mix("l"), -out, back, f, lw, false)
	_look(sk, f, 0.35 + 0.5 * maxf(wind, thrust))
	if brace > 0.01:  # mao esquerda no cabo, adiante da direita
		var at := sk.get_bone_global_pose(sk.find_bone("RightHand")) * GRIP + f * 0.21
		var free := sk.get_bone_global_pose(sk.find_bone("LeftHand")).origin
		var goal := at
		for i in 2:
			_arm(sk, "Left", Vector3.ZERO, -out, back, f, 1.0, true, free.lerp(goal, brace))
			goal = at - sk.get_bone_global_pose(sk.find_bone("LeftHand")).basis.orthonormalized() * Vector3(-GRIP.x, GRIP.y, GRIP.z)
	for b: int in _fingers:
		if brace < 0.5 and sk.get_bone_name(b).begins_with("Left"):
			continue
		sk.set_bone_pose_rotation(b, _fingers[b])


## Pescoco e cabeca: olha para onde a lanca aponta, ate onde o pescoco deixa.
func _look(sk: Skeleton3D, f: Vector3, w: float) -> void:
	for n in ["Neck", "Head"]:
		var b := sk.find_bone(n)
		var g := sk.get_bone_global_pose(b)
		var q := _arc(sk.get_bone_global_pose(sk.find_bone("Head")).basis.z, f)
		var ang := minf(q.get_angle(), 0.75) * w * (0.4 if n == "Neck" else 0.75)
		if ang > 0.01:
			g.basis = Basis(q.get_axis().normalized(), ang) * g.basis
			sk.set_bone_global_pose(b, g)


## Clavicula: leva o ombro na direcao da mira.
func _shoulder(sk: Skeleton3D, name_: String, f: Vector3, amount: float) -> void:
	var b := sk.find_bone(name_)
	var g := sk.get_bone_global_pose(b)
	var along := g.basis.y.normalized()
	var ax := along.cross(f)
	if ax.length() < 0.05 or absf(amount) < 0.001:
		return
	g.basis = Basis(ax.normalized(), amount) * g.basis
	sk.set_bone_global_pose(b, g)


func _arm(sk: Skeleton3D, side: String, at: Vector3, out: Vector3, back: Vector3, f: Vector3, w: float, grip: bool, fixed := Vector3.INF) -> void:
	var bu := sk.find_bone(side + "UpperArm")
	var bl := sk.find_bone(side + "LowerArm")
	var bh := sk.find_bone(side + "Hand")
	var gu := sk.get_bone_global_pose(bu)
	var gl := sk.get_bone_global_pose(bl)
	var gh := sk.get_bone_global_pose(bh)
	var s := gu.origin
	var a := s.distance_to(gl.origin)
	var b := gl.origin.distance_to(gh.origin)
	var goal := gh.origin.lerp(s + out * at.x + back * at.y + f * at.z, w)
	if fixed != Vector3.INF:
		goal = fixed
	var d := goal - s
	var dist := clampf(d.length(), 0.12, a + b - 0.004)
	var dir := d.normalized()
	# o cotovelo aponta para fora, para baixo e para tras, como num braco de verdade
	var pole := out * 0.75 - f * 0.65 - back * 0.25
	pole = (pole - dir * pole.dot(dir)).normalized()
	var old := gl.origin - s
	old = (old - dir * old.dot(dir)).normalized()
	pole = old.lerp(pole, w).normalized()
	var c := clampf((a * a + dist * dist - b * b) / (2.0 * a * dist), -1.0, 1.0)
	var elbow := s + dir * a * c + pole * a * sqrt(1.0 - c * c)
	var hand := s + dir * dist
	gu.basis = Basis(_arc(gl.origin - gu.origin, elbow - s)) * gu.basis
	sk.set_bone_global_pose(bu, gu)
	gl = sk.get_bone_global_pose(bl)
	gh = sk.get_bone_global_pose(bh)
	gl.basis = Basis(_arc(gh.origin - gl.origin, hand - gl.origin)) * gl.basis
	sk.set_bone_global_pose(bl, gl)
	if not grip:
		return
	# punho: a haste na mira e os dedos o mais perto possivel do antebraco
	gh = sk.get_bone_global_pose(bh)
	var fore := (hand - elbow).normalized()
	var off := fore - f * fore.dot(f)
	off = off.normalized() if off.length() > 0.05 else (-back * 0.8 + out * 0.2).normalized()
	var ax := AXIS.normalized()
	var fingers := (f * ax.y + off * ax.x).normalized()
	var thumb := (f - fingers * ax.y) / (ax.x if side == "Right" else -ax.x)
	thumb = (thumb - fingers * thumb.dot(fingers)).normalized()
	var scl := gh.basis.get_scale()
	gh.basis = Basis(thumb, fingers, thumb.cross(fingers)).scaled_local(scl)
	sk.set_bone_global_pose(bh, gh)

static func _arc(from: Vector3, to: Vector3) -> Quaternion:
	var a := from.normalized()
	var b := to.normalized()
	var ax := a.cross(b)
	if ax.length() < 0.0001:
		return Quaternion.IDENTITY
	return Quaternion(ax.normalized(), a.angle_to(b))
