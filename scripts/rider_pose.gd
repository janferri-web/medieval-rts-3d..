class_name RiderPose
extends SkeletonModifier3D
## Corpo do samurai no cavalo: a animacao de base so da a respiracao; o quadril
## vai na sela, os pes nos estribos e as maos na redea (ou onde a subida manda).
## Todos os pontos sao no mundo.

var hips := Transform3D.IDENTITY  # no mundo (+Z = frente dele)
var lean := 0.0  # tronco para a frente
var twist := 0.0
var side := 0.0
var feet := [Vector3.ZERO, Vector3.ZERO]  # tornozelos: esquerdo, direito
var foot_dir := [Vector3.BACK, Vector3.BACK]
var knee_dir := [Vector3.BACK, Vector3.BACK]
var hands := [Vector3.ZERO, Vector3.ZERO]
var hand_w := [1.0, 1.0]  # 0 = deixa o braco da animacao
var gaze := Vector3.ZERO  # para onde olha (zero = para a frente)
## Luta montada: `solve` roda depois do tronco e escreve o punho (espaco do
## esqueleto) e o giro da mao; grip_w diz quanto valem.
var solve := Callable()
var goal := [Vector3.ZERO, Vector3.ZERO]
var grip := [Quaternion.IDENTITY, Quaternion.IDENTITY]
var grip_w := [0.0, 0.0]
var _fist := {}


static func wear(s: Samurai) -> RiderPose:
	var r := RiderPose.new()
	r.name = "Montado"
	r.active = false
	s.skeleton.add_child(r)
	var an := s.anim.get_animation("Sword_Idle")
	for i in s.skeleton.get_bone_count():
		var n := s.skeleton.get_bone_name(i)
		if not n.begins_with("Right") or not (n.contains("Proximal") or n.contains("Intermediate") or n.contains("Distal") or n.contains("Metacarpal")):
			continue
		for t in an.get_track_count():
			if an.track_get_type(t) == Animation.TYPE_ROTATION_3D and String(an.track_get_path(t)).ends_with(":" + n):
				var q := an.rotation_track_interpolate(t, 0.0)
				r._fist[i] = q
				r._fist[s.skeleton.find_bone(n.replace("Right", "Left"))] = Quaternion(q.x, -q.y, -q.z, q.w)
	return r


func _process_modification_with_delta(_delta: float) -> void:
	var sk := get_skeleton()
	if sk == null:
		return
	var inv := sk.global_transform.affine_inverse()
	var hb := sk.find_bone("Hips")
	var h := inv * hips
	var rest := sk.get_bone_global_rest(hb)
	# a bacia tambem tomba para a frente, senao so o peito se curva
	sk.set_bone_global_pose(hb, Transform3D(h.basis.orthonormalized() * Basis(Vector3.RIGHT, lean * 0.6) * rest.basis, h.origin))
	for n: String in ["Spine", "Chest", "UpperChest"]:
		var b := sk.find_bone(n)
		sk.set_bone_pose_rotation(b, sk.get_bone_rest(b).basis.get_rotation_quaternion().slerp(sk.get_bone_pose_rotation(b), 0.35) * Quaternion.from_euler(Vector3(lean, twist, side) / 3.0))
	var hd := sk.find_bone("Head")
	var want := h.basis.z if gaze == Vector3.ZERO else (inv.basis * gaze).normalized()
	for n: String in ["Neck", "Head"]:
		var b := sk.find_bone(n)
		var g := sk.get_bone_global_pose(b)
		var q := HorseRig._arc(sk.get_bone_global_pose(hd).basis.z, want)
		g.basis = Basis(Quaternion.IDENTITY.slerp(q, 0.45 if n == "Neck" else 0.9)) * g.basis
		sk.set_bone_global_pose(b, g)
	if solve.is_valid():
		solve.call(sk, h)
	for i in 2:
		var s := "Left" if i == 0 else "Right"
		_limb(sk, s + "UpperLeg", s + "LowerLeg", s + "Foot", inv * (feet[i] as Vector3), (inv.basis * (knee_dir[i] as Vector3)).normalized())
		var fb := sk.find_bone(s + "Foot")
		var g := sk.get_bone_global_pose(fb)
		var fr := sk.get_bone_global_rest(fb)
		var fd := (inv.basis * (foot_dir[i] as Vector3)).normalized()
		var flat := Vector3(fd.x, 0, fd.z).normalized()
		var tilt := Basis(HorseRig._arc(flat, fd))
		g.basis = tilt * Basis(Vector3.UP, atan2(flat.x, flat.z)) * fr.basis
		sk.set_bone_global_pose(fb, g)
		var tb := sk.find_bone(s + "Toes")
		sk.set_bone_pose_rotation(tb, sk.get_bone_rest(tb).basis.get_rotation_quaternion())
		var w: float = hand_w[i]
		if w > 0.01:
			var out := h.basis.x * (1.0 if i == 0 else -1.0)
			var gw: float = grip_w[i]
			var hp := sk.get_bone_global_pose(sk.find_bone(s + "Hand")).origin.lerp(inv * (hands[i] as Vector3), w).lerp(goal[i], gw)
			_limb(sk, s + "UpperArm", s + "LowerArm", s + "Hand", hp, _pole(sk, s, hp, h, out, gw))
			_hand(sk, s, i, h, w)
			if gw > 0.0:
				var hi := sk.find_bone(s + "Hand")
				var g2 := sk.get_bone_global_pose(hi)
				g2.basis = Basis(g2.basis.orthonormalized().get_rotation_quaternion().slerp(grip[i], gw))
				sk.set_bone_global_pose(hi, g2)
	for b: int in _fist:
		var i := 0 if sk.get_bone_name(b).begins_with("Left") else 1
		sk.set_bone_pose_rotation(b, sk.get_bone_pose_rotation(b).slerp(_fist[b], hand_w[i]))


## Cotovelo: para baixo e para tras; com a mao alta, abre para fora.
func _pole(sk: Skeleton3D, s: String, hp: Vector3, h: Transform3D, out: Vector3, gw: float) -> Vector3:
	var low := (out * 0.45 - h.basis.y * 0.8 - h.basis.z * 0.55).normalized()
	var up := (hp - sk.get_bone_global_pose(sk.find_bone(s + "UpperArm")).origin).normalized().dot(h.basis.y)
	return low.lerp((out * 0.9 - h.basis.y * 0.45 - h.basis.z * 0.2).normalized(), gw * smoothstep(-0.3, 0.3, up)).normalized()


## Mao fechada na redea: dedos seguem o antebraco, palmas viradas uma para a outra.
func _hand(sk: Skeleton3D, s: String, i: int, h: Transform3D, w: float) -> void:
	var hb := sk.find_bone(s + "Hand")
	var g := sk.get_bone_global_pose(hb)
	var fore := (g.origin - sk.get_bone_global_pose(sk.find_bone(s + "LowerArm")).origin).normalized()
	var fingers := (fore * 0.7 + h.basis.z * 0.5).normalized()
	var palm := h.basis.x * (-1.0 if i == 0 else 1.0) - h.basis.y * 0.55  # +Z do osso = palma
	palm = (palm - fingers * palm.dot(fingers)).normalized()
	var b := Basis(fingers.cross(palm), fingers, palm)
	g.basis = Basis(g.basis.orthonormalized().get_rotation_quaternion().slerp(b.get_rotation_quaternion(), w))
	sk.set_bone_global_pose(hb, g)


## Dois ossos ate o ponto, com o joelho (ou cotovelo) virado para `pole`.
func _limb(sk: Skeleton3D, up: String, low: String, end: String, goal: Vector3, pole: Vector3) -> void:
	var bu := sk.find_bone(up)
	var bl := sk.find_bone(low)
	var be := sk.find_bone(end)
	var gu := sk.get_bone_global_pose(bu)
	var gl := sk.get_bone_global_pose(bl)
	var ge := sk.get_bone_global_pose(be)
	var a := gu.origin.distance_to(gl.origin)
	var b := gl.origin.distance_to(ge.origin)
	var d := goal - gu.origin
	var dist := clampf(d.length(), 0.14, (a + b) * 0.997)
	var dir := d.normalized()
	pole = (pole - dir * pole.dot(dir)).normalized()
	var c := clampf((a * a + dist * dist - b * b) / (2.0 * a * dist), -1.0, 1.0)
	var mid := gu.origin + dir * a * c + pole * a * sqrt(1.0 - c * c)
	gu.basis = Basis(HorseRig._arc(gl.origin - gu.origin, mid - gu.origin)) * gu.basis
	# a frente da coxa acompanha o joelho (senao a pele torce)
	var ax := (mid - gu.origin).normalized()
	var front := gu.basis.z if not up.contains("Arm") else Vector3.ZERO
	if front != Vector3.ZERO:
		front = (front - ax * front.dot(ax)).normalized()
		var to := (pole - ax * pole.dot(ax)).normalized()
		gu.basis = Basis(ax, front.signed_angle_to(to, ax)) * gu.basis
	sk.set_bone_global_pose(bu, gu)
	gl = sk.get_bone_global_pose(bl)
	ge = sk.get_bone_global_pose(be)
	gl.basis = Basis(HorseRig._arc(ge.origin - gl.origin, gu.origin + dir * dist - gl.origin)) * gl.basis
	sk.set_bone_global_pose(bl, gl)
