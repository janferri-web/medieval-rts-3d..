class_name HorseRig
extends Node3D
## Corpo do cavalo. As passadas sao calculadas: passo (4 tempos), trote
## (diagonais), galope curto (3 tempos) e galope (4 tempos com voo). O casco que
## apoia fica preso num ponto do mundo; o que voa segue ate onde vai pisar.

signal stepped(at: Vector3, force: float)

const LEGS: Array[String] = ["LH", "LF", "RH", "RF"]
const NAMES := {"LH": "Hindleg_L", "LF": "Foreleg_L", "RH": "Hindleg_R", "RF": "Foreleg_R"}
## Por velocidade: tempo da passada, parte no chao, altura do casco, inicio de cada
## pata (LH, LF, RH, RF), balanco vertical, balanco de cabeca/garupa, corpo mais baixo.
const GAITS := [
	{"v": 1.35, "T": 1.04, "duty": 0.62, "lift": 0.10, "at": [0.0, 0.25, 0.5, 0.75], "bob": 0.012, "rock": 0.012, "low": 0.03},
	{"v": 3.4, "T": 0.68, "duty": 0.44, "lift": 0.17, "at": [0.0, 0.5, 0.5, 1.0], "bob": 0.032, "rock": 0.008, "low": 0.055},
	{"v": 6.0, "T": 0.56, "duty": 0.34, "lift": 0.24, "at": [0.0, 0.3, 0.7, 1.0], "bob": 0.05, "rock": 0.075, "low": 0.075},
	{"v": 11.0, "T": 0.45, "duty": 0.24, "lift": 0.33, "at": [0.0, 0.42, 0.88, 1.3], "bob": 0.055, "rock": 0.07, "low": 0.10},
]
const STILL := 0.12  # abaixo disso, parado (m/s)

var kind := "guerra"
var skeleton: Skeleton3D
var speed := 0.0  # para a frente (m/s)
var turning := 0.0  # rad/s
var braking := 0.0  # 0..1: joga o peso para tras
var clock := 0.0
var look := 0.0  # para onde vira o pescoco
var ride := false  # com cavaleiro: cabeca mais recolhida
var body := Transform3D.IDENTITY  # o corpo em relacao a pose original
var active := true
var flinch := 0.0  # 0..1: sobressalto do golpe
var down := 0.0  # 0..1: caindo morto
var fall_side := 1.0  # flanco que vai para o chao (1 = esquerdo)
var floor_mask := 1
var _legs: Array[Dictionary] = []
var _t := 0.0
var _slope := 0.0
var _rise := 0.0
var _lean := 0.0
var _graze := 0.0
var _graze_to := 0.0
var _graze_t := 5.0
var _brake := 0.0
var _rest := {}
var _tail := [0.0, 0.0]
var _low := 0.0
var _mix := 0.0  # 0 parado .. 1 andando


func _ready() -> void:
	add_to_group(Sombras.GROUP)
	var m := HorseKinds.model(kind)
	add_child(m)
	skeleton = m.find_children("*", "Skeleton3D", true, false)[0]
	for i in skeleton.get_bone_count():
		_rest[skeleton.get_bone_name(i)] = {"i": i, "g": skeleton.get_bone_global_rest(i), "l": skeleton.get_bone_rest(i)}
	for n: String in LEGS:
		var fore := n.ends_with("F")
		var b := NAMES[n] as String
		var l := {"fore": fore, "side": 1.0 if n[0] == "L" else -1.0, "bones": [b + "_Upper", b + "_Lower", b + "_Pastern", b.replace("leg", "hoof")]}
		var p: Array[Vector3] = []
		for q: String in l["bones"]:
			p.append((_rest[q]["g"] as Transform3D).origin)
		l["p"] = p
		l["la"] = p[0].distance_to(p[1])
		l["lb"] = p[1].distance_to(p[2])
		l["sole"] = Vector3(p[3].x, 0.0, p[3].z + 0.045)  # meio do casco no chao
		l["mode"] = 0  # 0 apoiada, 1 no ar, 2 acertando o pe parado
		l["u"] = 0.0
		_legs.append(l)
	# casa de cada casco: a media dos dois lados (um modelo veio com um pe atras)
	for i in 4:
		var a: Vector3 = _legs[i]["sole"]
		var b: Vector3 = _legs[(i + 2) % 4]["sole"]
		_legs[i]["home"] = Vector3((a.x - b.x) * 0.5, 0.0, (a.z + b.z) * 0.5)
	reset()


## Poe os quatro cascos embaixo do corpo (nasceu ou mudou de lugar).
func reset() -> void:
	for l in _legs:
		l["at"] = _floor(global_transform * (l["home"] as Vector3))
		l["from"] = l["at"]
		l["mode"] = 0
		l["u"] = 0.0
		l["a"] = 0.0
		l["c"] = 0.0
	_slope = 0.0
	_rise = 0.0
	advance(0.0)


func _floor(p: Vector3) -> Vector3:
	var y := global_position.y
	if is_inside_tree():
		var q := PhysicsRayQueryParameters3D.create(Vector3(p.x, y + 1.0, p.z), Vector3(p.x, y - 1.0, p.z), floor_mask)
		var hit := get_world_3d().direct_space_state.intersect_ray(q)
		if not hit.is_empty():
			return hit["position"]
	return Vector3(p.x, y, p.z)


func _gait(v: float) -> Dictionary:
	var a: Dictionary = GAITS[0]
	var b: Dictionary = GAITS[0]
	var k := 0.0
	for i in GAITS.size() - 1:
		if v > float(GAITS[i]["v"]):
			a = GAITS[i]
			b = GAITS[i + 1]
			k = clampf((v - float(a["v"])) / (float(b["v"]) - float(a["v"])), 0.0, 1.0)
	if k > 0.0:  # cada andadura domina a sua faixa; a troca e rapida
		k = smoothstep(0.3, 0.75, k)
	var g := {}
	for key: String in ["duty", "lift", "bob", "rock", "low"]:
		g[key] = lerpf(a[key], b[key], k)
	g["at"] = []
	for i in 4:
		g["at"].append(lerpf(a["at"][i], b["at"][i], k))
	# comprimento da passada cresce com a velocidade
	var stride_a: float = float(a["v"]) * float(a["T"])
	var stride_b: float = float(b["v"]) * float(b["T"])
	var stride := lerpf(stride_a, stride_b, k)
	if v < float(GAITS[0]["v"]):
		stride = lerpf(0.75, stride_a, v / float(GAITS[0]["v"]))
	g["T"] = clampf(stride / maxf(v, 0.2), 0.36, 1.9)
	return g


func advance(delta: float) -> void:
	_t += delta
	flinch = move_toward(flinch, 0.0, delta * 2.4)
	if down > 0.0:
		_collapse(delta)
		return
	var v := absf(speed)
	var moving := v > STILL
	var g := _gait(v)
	_mix = move_toward(_mix, 1.0 if moving else 0.0, delta * 3.0)
	var lead := signf(speed) if moving else 1.0
	if moving:
		clock = fposmod(clock + lead * delta / float(g["T"]), 1.0)
	_feet(delta, g, moving)
	_trunk(delta, g, v)
	for l in _legs:
		_solve(l)


## Morte: os joelhos da frente cedem, o corpo tomba de lado e o pescoco cai.
func _collapse(delta: float) -> void:
	_mix = 0.0
	var kneel := smoothstep(0.0, 0.42, down) * (1.0 - smoothstep(0.45, 0.8, down))
	var over := pow(smoothstep(0.22, 0.88, down), 1.5)
	var thud := sin(PI * clampf((down - 0.86) / 0.14, 0.0, 1.0)) * 0.03
	var turn := Basis.from_euler(Vector3(kneel * 0.30 + _slope * 0.92, 0.0, -fall_side * (over * 1.50 - thud)))
	var wide := float(HorseKinds.BODIES[HorseKinds.KINDS[kind]["body"]]["wide"])
	var piv := Vector3(0, 1.05, 0)
	var y := lerpf(1.05 - kneel * 0.34, wide * 0.93, over)
	body = Transform3D(turn, Vector3(fall_side * over * 0.45, y + _rise, 0) - turn * piv)
	_put("Root", body)
	var limp := smoothstep(0.3, 1.0, down)
	var s := fall_side * limp
	_bend("Neck1", Vector3(0.32 * limp - 0.25 * kneel, 0.13 * s, -0.13 * s))
	_bend("Neck2", Vector3(0.12 * limp, 0.10 * s, -0.10 * s))
	_bend("Head", Vector3(-0.1 * limp, 0, 0))
	for n: String in ["Tail1", "Tail2", "Tail3"]:
		_bend(n, Vector3(0.1, 0, -0.16 * s))
	var inv_g := global_transform
	for l in _legs:
		var fore: bool = l["fore"]
		# as patas de cima escorregam e ficam esticadas, um pouco dobradas
		var low: bool = float(l["side"]) == fall_side
		var home: Vector3 = l["home"]
		var lie := body * (home + Vector3(0, 0.13 if low else 0.07, (0.24 if fore else -0.16) + (0.10 if low else -0.08)))
		lie.y = maxf(lie.y, _rise + 0.05)
		var stand: Vector3
		if not l.has("stand"):
			l["stand"] = inv_g.affine_inverse() * (l["at"] as Vector3)
		stand = (l["stand"] as Vector3) - Vector3(0, 0, kneel * 0.38 if fore else 0.0)
		l["at"] = inv_g * stand.lerp(lie, smoothstep(0.2, 0.75, down))
		l["a"] = kneel * (1.2 if fore else 0.2) + limp * 0.35
		l["c"] = kneel * (0.9 if fore else 0.1) + limp * 0.25
		l["lay"] = Basis.IDENTITY.slerp(turn, smoothstep(0.2, 0.75, down))
		_solve(l)


# ------------------------------------------------------------------ cascos

func _feet(delta: float, g: Dictionary, moving: bool) -> void:
	var inv := global_transform.affine_inverse()
	var duty: float = g["duty"]
	var T: float = g["T"]
	var busy := 0
	for l in _legs:
		if l["mode"] == 2:
			busy += 1
	for i in 4:
		var l := _legs[i]
		var home: Vector3 = l["home"]
		if moving:
			var p := fposmod(clock - float(g["at"][i]), 1.0)
			if speed < 0.0:
				p = fposmod(1.0 - (p - duty), 1.0)
			if p < duty:
				if l["mode"] != 0:
					l["mode"] = 0
					l["at"] = _floor(l["at"])
					stepped.emit(l["at"], clampf(absf(speed) / 9.0, 0.12, 1.0))
				var s := p / duty * 2.0 - 1.0  # -1 acabou de pisar .. 1 vai sair
				var here := inv * (l["at"] as Vector3)
				# ficou longe demais (curva fechada): solta antes
				if here.distance_to(home) > 0.95:
					l["at"] = _floor(global_transform * home)
				l["a"] = smoothstep(0.55, 1.0, s) * 0.5 - smoothstep(-0.75, -1.0, s) * 0.1
				l["c"] = lerpf(-0.12, 0.34, s * 0.5 + 0.5)
			else:
				var u := (p - duty) / (1.0 - duty)
				if l["mode"] != 1:
					l["mode"] = 1
					l["from"] = inv * (l["at"] as Vector3)
				# pisa a frente, de modo que o apoio fique centrado embaixo do corpo
				var ahead := speed * T * duty * 0.5
				var yaw := turning * T * duty * 0.5
				var land := Basis(Vector3.UP, yaw) * (home + Vector3(0, 0, ahead))
				var k := smoothstep(0.0, 1.0, u)
				var q: Vector3 = (l["from"] as Vector3).lerp(land, k)
				var ground := _floor(global_transform * Vector3(q.x, 0, q.z))
				var up := sin(PI * pow(u, 0.8)) * float(g["lift"]) * (1.0 if l["fore"] else 0.82)
				var from_y: float = (l["from"] as Vector3).y
				l["at"] = ground + Vector3.UP * (up + maxf(from_y - (inv * ground).y, 0.0) * (1.0 - k))
				var curl := sin(PI * pow(u, 0.62))  # dobra logo que sai do chao
				var hard := clampf(absf(speed) / 6.0, 0.25, 1.0)
				l["a"] = curl * lerpf(0.7, 1.5, hard) + (1.0 - smoothstep(0.0, 0.25, u)) * 0.5 - smoothstep(0.75, 1.0, u) * 0.12
				l["c"] = curl * lerpf(0.5, 1.25, hard) * (1.0 if l["fore"] else 0.75) + lerpf(0.34, -0.12, smoothstep(0.0, 1.0, u))
		else:
			_settle(l, i, home, inv, delta, busy)
			if l["mode"] == 2:
				busy += 1


## Parado: acerta um pe de cada vez quando fica longe do lugar (ou ao girar).
func _settle(l: Dictionary, i: int, home: Vector3, inv: Transform3D, delta: float, busy: int) -> void:
	var here := inv * (l["at"] as Vector3)
	if l["mode"] == 1:
		l["mode"] = 2
		l["from"] = here
		l["u"] = 0.3
	elif l["mode"] == 0:
		l["a"] = move_toward(l["a"], 0.0, delta * 3.0)
		l["c"] = move_toward(l["c"], 0.0, delta * 3.0)
		var off := Vector2(here.x - home.x, here.z - home.z).length()
		var pair := _legs[(i + 2) % 4]
		if off > 0.09 and busy < (2 if absf(turning) > 0.8 else 1) and pair["mode"] == 0:
			l["mode"] = 2
			l["from"] = here
			l["u"] = 0.0
	if l["mode"] == 2:
		l["u"] = minf(l["u"] + delta / 0.34, 1.0)
		var u: float = l["u"]
		var q: Vector3 = (l["from"] as Vector3).lerp(Basis(Vector3.UP, turning * 0.15) * home, smoothstep(0.0, 1.0, u))
		var ground := _floor(global_transform * Vector3(q.x, 0, q.z))
		l["at"] = ground + Vector3.UP * (sin(PI * u) * 0.09 + maxf(q.y - (inv * ground).y, 0.0) * (1.0 - u))
		l["a"] = sin(PI * u) * 0.6
		l["c"] = sin(PI * u) * 0.5
		if u >= 1.0:
			l["mode"] = 0
			stepped.emit(l["at"], 0.1)


# ------------------------------------------------------------------ tronco

func _trunk(delta: float, g: Dictionary, v: float) -> void:
	var k := 1.0 - exp(-delta * 7.0) if delta > 0.0 else 1.0
	# ladeira: a altura media dos cascos no chao
	var inv := global_transform.affine_inverse()
	var f := 0.0
	var h := 0.0
	for l in _legs:
		var q := _floor(global_transform * Vector3(0, 0, (l["sole"] as Vector3).z)) if not l.has("gy") or delta == 0.0 or Engine.get_physics_frames() % 2 == 0 else l["gy"] as Vector3
		l["gy"] = q
		var y := (inv * q).y
		if l["fore"]:
			f += y * 0.5
		else:
			h += y * 0.5
	_slope = lerpf(_slope, atan2(h - f, 1.2), k)
	_rise = lerpf(_rise, (f + h) * 0.5, k)
	_lean = lerpf(_lean, clampf(-turning * v * 0.022, -0.2, 0.2), k)
	_brake = lerpf(_brake, braking, k)
	_low = lerpf(_low, float(g["low"]) * _mix, k)
	var gallop := smoothstep(4.2, 6.2, v)
	var trot := smoothstep(1.7, 2.8, v) * (1.0 - gallop)
	var duty: float = g["duty"]
	var bob := 0.0
	var rock := 0.0
	if gallop > 0.0:
		bob += float(g["bob"]) * cos(TAU * (clock - 0.80)) * gallop
		rock += -float(g["rock"]) * cos(TAU * (clock - 0.06)) * gallop
	bob += -float(g["bob"]) * cos(TAU * 2.0 * (clock - duty * 0.5)) * (1.0 - gallop) * _mix
	rock += float(g["rock"]) * sin(TAU * 2.0 * clock) * (1.0 - gallop) * _mix
	var breath := sin(_t * 1.5) * 0.004 * (1.0 - _mix)
	var sway := sin(TAU * clock) * 0.022 * _mix * (1.0 - gallop) * (1.0 - trot * 0.6)
	var start := sin(PI * minf(flinch * 1.2, 1.0))
	var pitch := rock + _slope * 0.92 - _brake * 0.09 - start * 0.10
	var turn := Basis.from_euler(Vector3(pitch, 0.0, _lean + sway))
	var piv := Vector3(0, 1.05, 0.0)
	body = Transform3D(turn, piv + Vector3(0, _rise + bob - _low - _brake * 0.05 + breath, 0) - turn * piv)
	_put("Root", body)
	# pescoco: compensa o balanco; estica no galope; vira para a curva
	if delta > 0.0:
		_graze_t -= delta
		if _graze_t <= 0.0:
			_graze_t = randf_range(6.0, 13.0)
			_graze_to = 1.0 if _graze_to < 0.5 and not ride and randf() < 0.6 else 0.0
	if _mix > 0.05 or ride:
		_graze_to = 0.0
	_graze = move_toward(_graze, _graze_to, delta * 0.55)
	var down := smoothstep(0.0, 1.0, _graze)
	var nod := -rock * 1.1 * gallop + sin(TAU * 2.0 * (clock - 0.12)) * 0.05 * (1.0 - gallop) * (1.0 - trot) * _mix
	nod -= start * 0.42
	var side := clampf(look + turning * 0.22, -0.7, 0.7) + sin(_t * 0.37) * sin(_t * 0.23 + 1.0) * 0.28 * (1.0 - _mix)
	var chew := sin(_t * 5.0) * 0.02 * down
	_bend("Neck1", Vector3(nod + gallop * 0.22 + down * 0.95 - _brake * 0.16 - _slope * 0.4 + breath * 3.0, side * 0.4, 0))
	_bend("Neck2", Vector3(nod * 0.6 + gallop * 0.1 + down * 0.5 - _brake * 0.06, side * 0.35, 0))
	_bend("Head", Vector3(-nod * 0.8 - gallop * 0.24 - down * 0.35 + _brake * 0.2 + chew + (0.06 if ride else 0.0), side * 0.25, 0))
	if _rest.has("Jaw"):
		_bend("Jaw", Vector3(maxf(chew, 0.0) * 2.0, 0, 0))
	# cauda: sobe com a velocidade, balanca e chega atrasada nas curvas
	var fly := smoothstep(2.0, 9.0, v)
	_tail[0] = lerpf(_tail[0], -turning * 0.22, 1.0 - exp(-delta * 3.0))
	var swish := sin(_t * 1.7) * 0.10 + maxf(sin(_t * 0.51), 0.0) ** 6.0 * sin(_t * 7.0) * 0.4 * (1.0 - _mix)
	var wave := sin(TAU * clock * (1.0 if gallop > 0.5 else 2.0) - 0.8)
	_bend("Tail1", Vector3(0.15 * _mix + fly * 0.35 + wave * 0.06 * _mix, 0, _tail[0] + swish * 0.5))
	_bend("Tail2", Vector3(fly * 0.55 + wave * 0.12 * _mix, 0, _tail[0] * 0.8 + swish))
	_bend("Tail3", Vector3(fly * 0.35 + sin(TAU * clock * (1.0 if gallop > 0.5 else 2.0) - 1.9) * 0.2 * _mix, 0, _tail[0] + swish * 1.2))


## Gira um osso a partir da pose original, nos eixos do corpo do cavalo.
func _bend(n: String, e: Vector3) -> void:
	var r: Dictionary = _rest[n]
	var g := (r["g"] as Transform3D).basis.orthonormalized()
	var local := g.inverse() * Basis.from_euler(e) * g
	skeleton.set_bone_pose_rotation(r["i"], ((r["l"] as Transform3D).basis.orthonormalized() * local).get_rotation_quaternion())


func _put(n: String, moved: Transform3D) -> void:
	var r: Dictionary = _rest[n]
	var t := moved * (r["l"] as Transform3D)
	skeleton.set_bone_pose_position(r["i"], t.origin)
	skeleton.set_bone_pose_rotation(r["i"], t.basis.get_rotation_quaternion())


# ------------------------------------------------------------------ patas

## Do casco para cima: casco, quartela (ou canela de tras) e, com dois ossos, o
## joelho. A escapula desliza com a passada, como no cavalo de verdade.
func _solve(l: Dictionary) -> void:
	var p: Array = l["p"]
	var target := global_transform.affine_inverse() * (l["at"] as Vector3)
	var reach := target.z - (l["sole"] as Vector3).z
	var glide := Vector3(0, 0, clampf(reach * (0.24 if l["fore"] else 0.12), -0.14, 0.14))
	var a0 := body * ((p[0] as Vector3) + glide)
	var lay: Basis = l.get("lay", Basis.IDENTITY)
	var ha := lay * Basis(Vector3.RIGHT, l["a"])
	var tilt := lay * Basis(Vector3.RIGHT, l["c"])
	# levantando o calcanhar, o casco gira na ponta
	var toe := Vector3(0, 0, 0.055) if not l.has("lay") else Vector3.ZERO
	var sole := target + (toe - ha * toe) if float(l["a"]) > 0.0 else target
	var d := sole + ha * ((p[3] as Vector3) - (l["sole"] as Vector3))
	var c := d + tilt * ((p[2] as Vector3) - (p[3] as Vector3))
	var la: float = l["la"]
	var lb: float = l["lb"]
	var v := c - a0
	var dist := clampf(v.length(), absf(la - lb) + 0.06, (la + lb) * 0.998)
	var dir := v.normalized()
	var fix := a0 + dir * dist - c
	c += fix
	d += fix
	var fwd := body.basis.z
	var pole := (fwd - dir * fwd.dot(dir)).normalized()
	var ca := clampf((la * la + dist * dist - lb * lb) / (2.0 * la * dist), -1.0, 1.0)
	var b := a0 + dir * la * ca + pole * la * sqrt(1.0 - ca * ca)
	l["joints"] = [a0, b, c, d]
	var bones: Array = l["bones"]
	var par: Transform3D = body * (_rest["Chest" if l["fore"] else "Pelvis"]["g"] as Transform3D)
	var pts := [a0, b, c, d]
	for i in 4:
		var r: Dictionary = _rest[bones[i]]
		var g0 := r["g"] as Transform3D
		var q: Basis
		if i < 3:
			q = Basis(_arc(body.basis * ((p[i + 1] as Vector3) - (p[i] as Vector3)), pts[i + 1] - pts[i])) * body.basis * g0.basis
		else:
			q = ha * g0.basis
		var g := Transform3D(q.orthonormalized(), pts[i])
		var local := par.affine_inverse() * g
		skeleton.set_bone_pose_position(r["i"], local.origin)
		skeleton.set_bone_pose_rotation(r["i"], local.basis.get_rotation_quaternion())
		par = g


static func _arc(from: Vector3, to: Vector3) -> Quaternion:
	var a := from.normalized()
	var b := to.normalized()
	var ax := a.cross(b)
	if ax.length() < 0.0001:
		return Quaternion.IDENTITY
	return Quaternion(ax.normalized(), a.angle_to(b))


## Ponto do corpo (sela, estribo) no mundo, com o balanco.
func on_body(p: Vector3) -> Vector3:
	return global_transform * (body * p)


func bone_at(n: String, p := Vector3.ZERO) -> Vector3:
	return skeleton.global_transform * (skeleton.get_bone_global_pose(_rest[n]["i"]) * p)


## Ponto dado na pose original, levado pelo osso.
func carried(n: String, rest_point: Vector3) -> Vector3:
	return bone_at(n, (_rest[n]["g"] as Transform3D).affine_inverse() * rest_point)


func rest_of(n: String) -> Vector3:
	return (_rest[n]["g"] as Transform3D).origin


func hooves() -> Array:
	return _legs
