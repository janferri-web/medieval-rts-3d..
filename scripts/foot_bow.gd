class_name FootBow
extends SkeletonModifier3D
## Arco a pe: o arco na mao esquerda, a aljava nas costas e os bracos acertados
## por cima da animacao (A_Flecha, A_Puxa, A_Frente...) para a mao ficar na corda
## e o arco seguir o alvo. Quem manda e o Player (estado AIM).

const NOCK := 0.34  # s: ate aqui a mao direita busca a flecha nas costas
const GRAB := 0.14  # s: a mao fecha na flecha
const SMALL := 0.72  # flechas da aljava
const FULL := 0.5  # s para puxar a corda toda

var bow: MountedArms.Bow
var quiver: Node3D
var held: Node3D  # a flecha na mao, das costas ate a corda
var shafts: Array[Node3D] = []  # as que se veem na aljava
var phase := ""  # "", mira, solta
var at := 0.0
var pull := 0.0
var aim := Vector3.FORWARD  # no mundo
var id := ""
var _rig := RiderPose.new()  # so as contas de braco dele
var _slot: BoneAttachment3D
var _w := 0.0  # braco do arco
var _r := 0.0  # braco da corda
var walking := false  # andando, a animacao nao busca a flecha: o braco vai sozinho
var _p := [Vector3.ZERO, Vector3.ZERO]
var _q := [Quaternion.IDENTITY, Quaternion.IDENTITY]
var _fist := {}
var _dt := 0.016
var _sam: Samurai


static func wear(s: Samurai) -> FootBow:
	var f := FootBow.new()
	f.name = "ArcoAPe"
	f._sam = s
	s.skeleton.add_child(f)
	f._slot = BoneAttachment3D.new()
	s.skeleton.add_child(f._slot)
	f._slot.bone_name = "LeftHand"
	var r := RiderPose.wear(s)
	f._fist = r._fist
	r.queue_free()
	f.active = false
	return f


func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE and is_instance_valid(_rig):
		_rig.free()


## Poe este arco nas costas ou na mao ("" = nenhum).
func carry(bow_id: String) -> void:
	if bow_id == id:
		return
	id = bow_id
	if bow:
		bow.queue_free()
		bow = null
	if quiver == null:
		quiver = _quiver()
		_sam.back().add_child(quiver)  # penas atras do ombro direito
		quiver.transform = Transform3D(Basis(Vector3.BACK, 0.4) * Basis(Vector3.RIGHT, 0.06), Vector3(-0.15, 0.13, -0.175))
		held = MountedArms.arrow()
		held.visible = false
		add_child(held)
	quiver.visible = id != ""
	if id != "":
		bow = Armory.bow(id)
		in_hand(true)
	active = id != ""


## Aljava de couro, estreita e funda: so as penas ficam para fora. Boca na origem, +Y = para cima.
func _quiver() -> Node3D:
	var f := MountedArms.Forge.new()
	var hide := Color(0.085, 0.045, 0.026)
	f.tube("pano", [Vector3(0, -0.47, 0), Vector3(0, -0.47, 0), Vector3(0, -0.44, 0), Vector3(0, -0.02, 0), Vector3(0, 0.0, 0), Vector3(0, -0.02, 0)],
		[Vector2(0, 0), Vector2(0.03, 0.022), Vector2(0.034, 0.026), Vector2(0.045, 0.033), Vector2(0.048, 0.036), Vector2(0.0, 0.0)], [hide], 12)
	for y: float in [-0.42, -0.24, -0.05]:
		var k := lerpf(0.0355, 0.0465, (y + 0.44) / 0.42)
		f.tube("pano", [Vector3(0, y, 0), Vector3(0, y + 0.012, 0), Vector3(0, y + 0.024, 0)], [Vector2(k, k * 0.76), Vector2(k + 0.003, k * 0.76 + 0.003), Vector2(k, k * 0.76)], [hide.lightened(0.09)], 12)
	var q := Node3D.new()
	q.name = "Aljava"
	q.add_child(f.done())
	for i in 7:
		var a := MountedArms.arrow()
		var x := (i % 4 - 1.5) * 0.017 + (0.008 if i > 3 else 0.0)
		var z := 0.011 if i > 3 else -0.009
		var tilt := Basis(Vector3.BACK, -x * 2.2) * Basis(Vector3.RIGHT, z * 3.0)
		a.transform = Transform3D((tilt * Basis(Vector3.DOWN, Vector3.RIGHT, Vector3.BACK)).scaled(Vector3.ONE * SMALL), Vector3(x, 0, z) + tilt * Vector3(0, 0.15 + 0.012 * (i % 3) - MountedArms.ARROW_LEN * 0.5 * SMALL, 0))
		q.add_child(a)
		shafts.append(a)
	count()
	return q


## Restam poucas: a aljava esvazia.
func count() -> void:
	for i in shafts.size():
		shafts[i].visible = i < Arms.arrows


## Na mao, ou atravessado nas costas (nadando, escalando, arremessando).
func in_hand(on: bool) -> void:
	if bow == null:
		return
	var to: Node3D = _slot if on else _sam.back()
	if bow.get_parent() != to:
		if bow.get_parent():
			bow.get_parent().remove_child(bow)
		to.add_child(bow)
	if on:
		var y := Vector3(-1, 0, 0)
		var z := Vector3(0, 1, 0)
		bow.transform = Transform3D(Basis(y.cross(z), y, z), Vector3(0, 0.085, 0.03))
		bow.side = 1.0
	else:
		bow.transform = Transform3D(Basis(Vector3.BACK, -0.62) * Basis(Vector3.UP, PI), Vector3(0.05, -0.22, -0.2))
	active = on


func begin() -> void:
	phase = "mira"
	at = 0.0
	pull = 0.0
	_slack()


func loosed() -> void:
	phase = "solta"
	at = 0.0
	pull = 0.0
	_slack()


func finish() -> void:
	phase = ""
	pull = 0.0
	_slack()


func _slack() -> void:
	if held:
		held.visible = false
	count()
	if bow:
		bow.arrow.visible = false
		bow.set_pull(0.0)


func step(delta: float) -> void:
	at += delta
	if phase != "mira":
		return
	held.visible = at > GRAB and at <= NOCK + 0.02
	bow.arrow.visible = at > NOCK + 0.02
	if at > NOCK + 0.1:
		pull = minf(pull + delta / (FULL * Arms.stat(id, "draw")), 1.0)
	bow.set_pull(smoothstep(0.0, 1.0, pull))


func _process_modification_with_delta(delta: float) -> void:
	var sk := get_skeleton()
	if sk == null or bow == null:
		return
	_dt = delta
	_w = move_toward(_w, 1.0 if phase == "mira" and (at > 0.2 or walking) or phase == "solta" and at < 0.25 else 0.0, delta * 7.0)
	_r = move_toward(_r, 1.0 if phase == "mira" and (at > NOCK or walking) else 0.0, delta * 9.0)
	if _w > 0.0 or _r > 0.0:
		_archer(sk)
	if held.visible:
		_carry_arrow(sk)
	for b: int in _fist:
		if sk.get_bone_name(b).begins_with("Left") or _r > 0.0:
			sk.set_bone_pose_rotation(b, sk.get_bone_pose_rotation(b).slerp(_fist[b], 1.0 if sk.get_bone_name(b).begins_with("Left") else _r * 0.8))


## A flecha presa nos dedos: sai da aljava de ponta para baixo e vira para o arco.
func _carry_arrow(sk: Skeleton3D) -> void:
	var h := sk.get_bone_global_pose(sk.find_bone("RightHand"))
	var c := sk.get_bone_global_pose(sk.find_bone("UpperChest"))
	var l := sk.get_bone_global_pose(sk.find_bone("LeftHand"))
	var nock := h.origin + h.basis.orthonormalized().y * 0.1
	var down := (c.basis.orthonormalized() * Vector3(0.38, -0.92, 0.05)).normalized()
	var on := (l * Vector3(0, 0.085, 0.03) - nock).normalized()
	var k := smoothstep(GRAB + 0.03, NOCK - 0.02, at)
	var d := Vector3(HorseRig._arc(down, on).get_axis())
	var a := down.angle_to(on)
	var dir := down.rotated(d.normalized(), a * k) if a > 0.01 and d.length() > 0.5 else on
	var side := dir.cross(Vector3.UP).normalized() if absf(dir.y) < 0.95 else dir.cross(Vector3.BACK).normalized()
	var z := side
	var s := lerpf(SMALL, 1.0, k)
	held.transform = Transform3D(Basis(dir, z.cross(dir), z).scaled(Vector3.ONE * s), nock + dir * MountedArms.ARROW_LEN * 0.5 * s)


func _archer(sk: Skeleton3D) -> void:
	var inv := sk.global_transform.basis.orthonormalized().inverse()
	var f := (inv * aim).normalized()
	# rosto para o alvo
	var hd := sk.find_bone("Head")
	for n: String in ["Neck", "Head"]:
		var b := sk.find_bone(n)
		var g := sk.get_bone_global_pose(b)
		var turn := HorseRig._arc(sk.get_bone_global_pose(hd).basis.z, f)
		g.basis = Basis(Quaternion.IDENTITY.slerp(turn, (0.45 if n == "Neck" else 0.9) * _w)) * g.basis
		sk.set_bone_global_pose(b, g)
	var up := inv * Vector3.UP
	var right := f.cross(up).normalized()
	up = right.cross(f).normalized()
	var sb := sk.get_bone_global_pose(sk.find_bone("LeftUpperArm")).origin
	var raise := smoothstep(0.1, 0.4, at) if phase == "mira" else 1.0
	var top := (up + right * 0.22).normalized()
	var wrist := sb + f * 0.47 + up * (0.035 - 0.25 * (1.0 - raise))
	var q := MountedFight._grip(0, top, right, 0.0)
	_place(0, wrist, q, 26.0)
	var hold := wrist + Basis(q) * Vector3(0, 0.085, 0.03)
	var nock := hold + top * 0.03 - f * (MountedArms.BRACE + MountedArms.DRAW * bow.pull)
	var out := -right
	if phase == "mira" and at < NOCK - 0.08:  # andando: busca a flecha atras do ombro
		var h := sk.get_bone_global_pose(sk.find_bone("RightUpperArm")).origin
		_place(1, h - f * 0.1 + up * 0.24 + right * 0.02, MountedFight._grip(1, Vector3(0, 1, -0.6), Vector3(0, -0.4, -1), 0.0), 18.0)
	else:
		var fingers := (f + out * -0.15).normalized()
		var palm := (-up * 0.75 - out * 0.65).normalized()
		palm = (palm - fingers * palm.dot(fingers)).normalized()
		var qd := Basis(fingers.cross(palm), fingers, palm).get_rotation_quaternion()
		var pw := nock - fingers * 0.10 - palm * 0.025
		if phase != "mira":
			pw = nock - f * (MountedArms.DRAW + 0.16) - fingers * 0.08 + out * 0.05
		_place(1, pw, qd, 26.0 if phase == "mira" else 20.0)
	var hips := Transform3D(Basis.IDENTITY, sk.get_bone_global_pose(sk.find_bone("Hips")).origin)
	for i in 2:
		var s := "Left" if i == 0 else "Right"
		var hi := sk.find_bone(s + "Hand")
		var was := sk.get_bone_global_pose(hi)
		var w := _w if i == 0 else _r
		if w <= 0.0:
			continue
		var hp := was.origin.lerp(_p[i], w)
		_rig._limb(sk, s + "UpperArm", s + "LowerArm", s + "Hand", hp, _rig._pole(sk, s, hp, hips, Vector3(1.0 if i == 0 else -1.0, 0, 0), 1.0))
		var g := sk.get_bone_global_pose(hi)
		g.basis = Basis(g.basis.orthonormalized().get_rotation_quaternion().slerp(_q[i], w))
		sk.set_bone_global_pose(hi, g)


func _place(i: int, p: Vector3, q: Quaternion, rate: float) -> void:
	var k := 1.0 - exp(-_dt * rate)
	if (_w if i == 0 else _r) < 0.05:
		k = 1.0
	if phase == "mira" and pull > 0.0:
		k = maxf(k, smoothstep(0.0, 0.3, pull))  # ja na corda: sem atraso
	_p[i] = (_p[i] as Vector3).lerp(p, k)
	_q[i] = (_q[i] as Quaternion).slerp(q, k)
