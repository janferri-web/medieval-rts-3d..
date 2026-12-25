class_name Riding
extends RefCounted
## Montar, cavalgar e descer. A subida e a descida sao feitas de poses-chave no
## espaco do cavalo (pe no estribo, impulso, a outra perna passa por cima da
## garupa, senta), iguais dos dois lados; o corpo e posto no lugar por RiderPose.

const UP_TIME := 2.0
const DOWN_TIME := 1.65
const HIP := 0.115  # do assento ate o osso do quadril
const ANKLE := 0.105  # da sola ate o tornozelo
## Cada linha: tempo, quadril (x para fora, y a partir de `base`, z), base,
## giro do corpo, inclinacao, pe de perto, pe de longe, peso das maos.
## x positivo = lado por onde sobe. base/pes: "c" chao, "s" sela, "e" estribo.
const UP := [
	{"t": 0.0, "hip": ["c", 0.38, 0.95, -0.12], "yaw": 1.0, "lean": 0.02, "near": ["c", 0.35, 0.0, 0.05], "far": ["c", 0.43, 0.0, -0.26], "hold": 0.0},
	{"t": 0.24, "hip": ["c", 0.36, 0.93, -0.12], "yaw": 1.0, "lean": 0.12, "near": ["e", 0.14, -0.30, -0.12], "far": ["c", 0.43, 0.0, -0.26], "hold": 0.8},
	{"t": 0.42, "hip": ["c", 0.36, 0.89, -0.14], "yaw": 1.0, "lean": 0.18, "near": ["e", 0.03, 0.0, 0.0], "far": ["c", 0.43, 0.0, -0.26], "hold": 1.0},
	{"t": 0.60, "hip": ["e", 0.24, 0.42, -0.10], "yaw": 0.95, "lean": 0.42, "near": ["e", 0.0, 0.0, 0.0], "far": ["c", 0.47, 0.22, -0.32], "hold": 1.0},
	{"t": 0.76, "hip": ["e", 0.12, 0.82, -0.12], "yaw": 0.75, "lean": 0.62, "near": ["e", 0.0, 0.0, 0.0], "far": ["s", 0.42, -0.42, -0.62], "hold": 1.0},
	{"t": 0.90, "hip": ["s", 0.20, 0.31, 0.0], "yaw": 0.45, "lean": 0.85, "near": ["e", 0.0, 0.0, 0.0], "far": ["s", 0.18, 0.22, -0.74], "hold": 1.0},
	{"t": 1.04, "hip": ["s", 0.08, 0.32, 0.02], "yaw": 0.2, "lean": 0.75, "near": ["e", 0.0, 0.0, 0.0], "far": ["s", -0.28, 0.20, -0.62], "hold": 1.0},
	{"t": 1.20, "hip": ["s", 0.02, 0.22, 0.02], "yaw": 0.05, "lean": 0.42, "near": ["e", 0.0, 0.0, 0.0], "far": ["s", -0.58, -0.30, -0.22], "hold": 1.0},
	{"t": 1.38, "hip": ["s", 0.0, 0.085, 0.0], "yaw": 0.0, "lean": 0.16, "near": ["e", 0.0, 0.0, 0.0], "far": ["f", 0.09, -0.04, -0.06], "hold": 1.0},
	{"t": 1.54, "hip": ["s", 0.0, 0.10, 0.0], "yaw": 0.0, "lean": 0.10, "near": ["e", 0.0, 0.0, 0.0], "far": ["f", 0.0, 0.0, 0.0], "hold": 1.0},
	{"t": 1.8, "hip": ["s", 0.0, 0.115, 0.0], "yaw": 0.0, "lean": 0.05, "near": ["e", 0.0, 0.0, 0.0], "far": ["f", 0.0, 0.0, 0.0], "hold": 1.0},
]

var player: Player
var horse: Horse
var pose: RiderPose
var side := 1.0
var t := 0.0
var leaving := false  # pediu para descer andando: primeiro para o cavalo
var _from := Transform3D.IDENTITY  # onde ele estava ao apertar
var _rise := 0.0
var _lean := 0.0
var fight: MountedFight


func _init(p: Player) -> void:
	player = p
	fight = MountedFight.new(p, self)


func can_mount() -> bool:
	return player.state == Player.State.MOVE and player.is_on_floor()


func mount(h: Horse) -> bool:
	if not can_mount() or not h.in_reach(player.global_position):
		return false
	if pose == null:
		pose = RiderPose.wear(player.samurai)
	side = h.side_of(player.global_position)
	horse = h
	h.rider = player
	leaving = false
	t = -_walk_time()
	_from = Transform3D(Basis(Vector3.UP, player.facing), player.global_position)
	player._enter(Player.State.MOUNT)
	player.velocity = Vector3.ZERO
	player.buffered = ""
	player.trail.emitting = false
	player.samurai.anim.speed_scale = 1.0
	player.samurai.set_sword_in_hand(false)
	player.samurai.show_item(false)
	player._shape.disabled = true
	h.sounded.emit("bufo", h.rig.bone_at("Head"), -2.0, 1.0)
	return true


## Lugar no chao ao lado do estribo.
func _spot() -> Vector3:
	var p := Vector3(side * (float(horse.body["wide"]) + 0.38), 0.0, float((horse.body["stirrup"] as Vector3).z) - 0.12)
	return horse.rig._floor(horse.global_transform * p)


func _walk_time() -> float:
	return clampf(player.global_position.distance_to(_spot()) / 1.9, 0.12, 0.8)


func dismount() -> void:
	if player.state != Player.State.RIDE:
		return
	leaving = true


func _start_down() -> void:
	leaving = false
	fight.finish()
	player.samurai.set_sword_in_hand(false)
	side = _free_side()
	t = 0.0
	player._enter(Player.State.DISMOUNT)
	player.samurai.play("Idle", 0.4)


## Desce pela esquerda, como se faz; se houver parede, pela direita.
func _free_side() -> float:
	for s: float in [1.0, -1.0]:
		var a := horse.global_transform * Vector3(0, 1.0, 0)
		var b := horse.global_transform * Vector3(s * 1.35, 1.0, 0)
		if player._ray(a, b).is_empty() and not player._ray(b, b + Vector3.DOWN * 2.0).is_empty():
			return s
	return 1.0


func step(delta: float) -> void:
	if horse == null or not is_instance_valid(horse):
		horse = null
		player._enter(Player.State.MOVE)
		return
	match player.state:
		Player.State.MOUNT:
			_mounting(delta)
		Player.State.RIDE:
			_ride(delta)
		Player.State.DISMOUNT:
			_dismounting(delta)


func _mounting(delta: float) -> void:
	horse.drive(Vector3.ZERO, 0.0, false, delta)
	t += delta
	player.buffered = ""
	if t < 0.0:  # os passos ate o estribo
		var total := maxf(_from.origin.distance_to(_spot()) / 1.9, 0.12)
		var k := smoothstep(0.0, 1.0, clampf(1.0 + t / minf(total, 0.8), 0.0, 1.0))
		player.global_position = _from.origin.lerp(_spot(), k)
		var face := horse.facing + _yaw(1.0)
		player.facing = lerp_angle(_from.basis.get_euler().y, face, k)
		if player.loco_anim != "Walk" and _from.origin.distance_to(_spot()) > 0.2:
			player.samurai.play("Walk", 0.12, 1.1)
			player.loco_anim = "Walk"
		return
	if not pose.active:
		pose.active = true
		player.samurai.play("Idle", 0.25)
		player.loco_anim = ""
		horse.sounded.emit("sela", horse.rig.on_body(horse.body["seat"]), 0.0, 1.0)
	_keyed(t / UP_TIME * 1.8)
	if t >= UP_TIME:
		player._enter(Player.State.RIDE)
		fight.begin()
		player.samurai.play("Sitting_Idle", 0.4)
		horse.sounded.emit("sela", horse.rig.on_body(horse.body["seat"]), 2.0, 0.9)


func _dismounting(delta: float) -> void:
	horse.drive(Vector3.ZERO, 0.0, false, delta)
	t += delta
	player.buffered = ""
	_keyed(1.8 * (1.0 - t / DOWN_TIME))
	if t >= DOWN_TIME:
		var at := player.global_position
		var yaw := player.facing
		player._enter(Player.State.MOVE)
		player.global_position = at
		player.facing = yaw
		player.samurai.play("Sword_Idle", 0.25)
		player.loco_anim = "Sword_Idle"


## Saiu do cavalo (desceu, caiu, morreu, mudou de lugar).
func leave() -> void:
	var h := horse
	var riding_now := player.state not in Player.RIDING and pose != null and pose.active and t < DOWN_TIME * 0.9
	fight.finish()
	horse = null
	leaving = false
	if pose:
		pose.active = false
	player._shape.disabled = false
	player.velocity = Vector3.ZERO
	player.fall_top = player.global_position.y
	if h and is_instance_valid(h):
		h.rider = null
		h.draw_reins([])
		if riding_now and player.global_position.distance_to(h.global_position) < 1.5:  # arrancado da sela: cai ao lado
			player.global_position = h.rig._floor(h.global_transform * Vector3(float(h.body["wide"]) + 0.5, 0, 0))


## O cavalo caiu: ele e jogado para a frente (correndo) ou para o lado.
func thrown() -> void:
	var h := horse
	var fast := h.speed > 3.5
	var s := h.fall_side
	player._enter(Player.State.DOWN)  # daqui o leave() ja o solta
	player.global_position = h.rig._floor(h.global_transform * Vector3(-s * 1.1, 0, 0.9 if fast else 0.1)) + Vector3.UP * (0.9 if fast else 0.3)
	player.fall_top = player.global_position.y
	player.knock_dir = (h.forward() * (1.0 if fast else 0.2) - h.global_transform.basis.x * s * 0.6).normalized()
	player.facing = atan2(-player.knock_dir.x, -player.knock_dir.z)
	player.samurai.play("Hit_Knockback", 0.08, 1.0)
	player.loco_anim = ""


func focus() -> Vector3:
	if horse == null or player.state != Player.State.RIDE:
		return player.global_position + Vector3(0, 0.3, 0)
	return horse.global_position + Vector3(0, 0.45, 0) + horse.forward() * 0.35


# ------------------------------------------------------------------ poses

## Para onde olha durante a subida: 1 = de frente para o cavalo, um pouco para a cabeca.
func _yaw(k: float) -> float:
	return -side * 1.05 * k


func _point(a: Array, near: bool) -> Vector3:
	var s := side if near else -side
	var st: Vector3 = horse.body["stirrup"]
	var seat: Vector3 = horse.body["seat"]
	match a[0]:
		"c":  # chao: x a partir da barriga
			var p := Vector3(side * (float(horse.body["wide"]) + a[1]), 0.0, st.z + a[3])
			var g := horse.rig._floor(horse.global_transform * p)
			p.y = (horse.global_transform.affine_inverse() * g).y + a[2]
			return horse.rig.body.affine_inverse() * p
		"s":
			return Vector3(seat.x + side * a[1], seat.y + a[2], seat.z + a[3])
		"e":
			return Vector3(side * (st.x + a[1]), st.y + a[2], st.z + a[3])
	return Vector3(s * (st.x + a[1]), st.y + a[2], st.z + a[3])  # "f": o outro estribo


func _keyed(now: float) -> void:
	now = clampf(now, 0.0, 1.799)
	var i := 0
	while i < UP.size() - 2 and now >= float(UP[i + 1]["t"]):
		i += 1
	var ks := [UP[maxi(i - 1, 0)], UP[i], UP[i + 1], UP[mini(i + 2, UP.size() - 1)]]
	var t0: float = ks[1]["t"]
	var t1: float = ks[2]["t"]
	var u := (now - t0) / (t1 - t0)
	var pre := minf(float(ks[0]["t"]) - t0, -0.001)
	var post := maxf(float(ks[3]["t"]) - t0, t1 - t0 + 0.001)
	var bend := func(get_v: Callable) -> Variant:
		var v := [get_v.call(ks[0]), get_v.call(ks[1]), get_v.call(ks[2]), get_v.call(ks[3])]
		if v[0] is Vector3:
			return (v[1] as Vector3).cubic_interpolate_in_time(v[2], v[0], v[3], u, t1 - t0, pre, post)
		return cubic_interpolate_in_time(v[1], v[2], v[0], v[3], u, t1 - t0, pre, post)
	var up_ankle := Vector3(0, ANKLE, -0.05)
	var near: Vector3 = bend.call(func(k: Dictionary) -> Vector3: return _point(k["near"], true) + up_ankle)
	var far: Vector3 = bend.call(func(k: Dictionary) -> Vector3: return _point(k["far"], false) + up_ankle)
	var hip: Vector3 = bend.call(func(k: Dictionary) -> Vector3: return _point(k["hip"], true))
	var yaw := _yaw(bend.call(func(k: Dictionary) -> float: return k["yaw"]))
	var hold := clampf(bend.call(func(k: Dictionary) -> float: return k["hold"]), 0.0, 1.0)
	var rig := horse.rig
	var hb := horse.global_transform.basis * rig.body.basis
	pose.hips = Transform3D(hb * Basis(Vector3.UP, yaw), rig.on_body(hip))
	pose.lean = bend.call(func(k: Dictionary) -> float: return k["lean"])
	pose.twist = 0.0
	pose.side = 0.0
	var n := 0 if side > 0.0 else 1  # pe de perto: esquerdo se sobe pela esquerda
	var f := 1 - n
	pose.feet[n] = rig.on_body(near)
	pose.feet[f] = rig.on_body(far)
	var ahead := hb * Basis(Vector3.UP, yaw) * Vector3.BACK
	pose.foot_dir[n] = ahead
	var swing := smoothstep(0.62, 0.85, now) * (1.0 - smoothstep(1.2, 1.5, now))
	pose.foot_dir[f] = (ahead - Vector3.UP * swing * 0.9).normalized()
	pose.knee_dir[n] = (ahead + hb.x * side * 0.35).normalized()
	pose.knee_dir[f] = (ahead - hb.x * side * 0.45 * smoothstep(0.8, 1.1, now) - Vector3.UP * swing * 0.4).normalized()
	# maos: a de perto na crina, a outra no arcao; no fim, na redea
	var seat: Vector3 = horse.body["seat"]
	var mane := rig.on_body(seat + Vector3(side * 0.05, 0.19, 0.40))
	var bow := rig.on_body(seat + Vector3(side * 0.02, 0.15, 0.22))
	var sit := smoothstep(1.35, 1.75, now)
	var r := _rein_hands()
	pose.hands[n] = mane.lerp(r[n], sit)
	pose.hands[f] = bow.lerp(r[f], sit)
	pose.hand_w = [hold, hold]
	pose.gaze = Vector3.ZERO if sit > 0.5 else ahead.slerp(hb.z, 0.4) - Vector3.UP * 0.25
	horse.draw_reins([pose.hands[0], pose.hands[1]] if hold > 0.9 else [])
	# o corpo do jogador acompanha (camera, inimigos, sombra)
	var at := pose.hips.origin
	var high := smoothstep(0.42, 1.0, now)
	var foot := rig._floor(at)
	player.global_position = foot.lerp(horse.global_position, high)
	player.facing = horse.facing + yaw


func _rein_hands() -> Array[Vector3]:
	var rig := horse.rig
	var seat: Vector3 = horse.body["seat"]
	var out: Array[Vector3] = []
	# a mao segue um pouco a boca do cavalo
	var rest := rig.rest_of("Neck2")
	var give := horse.global_transform.affine_inverse() * rig.bone_at("Neck2") - rest
	for i in 2:
		var s := 1.0 if i == 0 else -1.0
		out.append(rig.on_body(Vector3(seat.x + s * 0.085, seat.y + 0.30, seat.z + 0.37)) + horse.global_transform.basis * Vector3(0, give.y * 0.3, clampf(give.z, -0.2, 0.2) * 0.35))
	return out


func _ride(delta: float) -> void:
	var dir := player.world_dir(player.move_input)
	var mag := 0.0 if leaving else player.move_input.length()
	var hurry := fight.gallops(player._cross_held(), delta) and not leaving
	var button := "" if leaving else player.buffered
	if button != "square" or not fight.busy():  # um □ no meio do golpe vale para o proximo
		player.buffered = ""
	horse.drive(dir, mag, hurry, delta)
	if horse.galloping and horse.data.has("soul") and player.hp > 6.0:
		player._set_hp(player.hp - Horse.SOUL_COST * delta)
	player.global_position = horse.global_position
	player.facing = horse.facing
	player.velocity = horse.velocity
	_sit(delta)
	fight.step(delta, button)
	if leaving and horse.speed < 0.25 and not fight.busy():
		_start_down()


## Sentado: no passo acompanha a sela; no trote sobe e desce (um tempo sim, outro
## nao); no galope fica de pe nos estribos, tronco para a frente.
func _sit(delta: float) -> void:
	var rig := horse.rig
	var v := horse.speed
	var trot := smoothstep(2.2, 3.2, v) * (1.0 - smoothstep(4.4, 5.6, v))
	var canter := smoothstep(4.6, 6.0, v)
	var race := smoothstep(7.2, 9.5, v)
	var k := 1.0 - exp(-delta * 6.0)
	_rise = lerpf(_rise, race * 0.15, k)
	_lean = lerpf(_lean, 0.03 + trot * 0.12 + canter * 0.12 + race * 0.42 - rig.braking * 0.22, k)
	var post := maxf(sin(TAU * rig.clock), 0.0) * 0.075 * trot
	var c := cos(TAU * (rig.clock - 0.06))
	var seat: Vector3 = horse.body["seat"]
	var hb := horse.global_transform.basis * rig.body.basis
	# a bacia nao segue todo o balanco do cavalo: o quadril dele amortece
	var level := Basis(Vector3.UP, horse.facing)
	var turn := level.get_rotation_quaternion().slerp(hb.orthonormalized().get_rotation_quaternion(), 0.55)
	var sway := sin(TAU * rig.clock) * 0.02 * (1.0 - canter) * clampf(v, 0.0, 1.0)
	pose.hips = Transform3D(Basis(turn), rig.on_body(seat + Vector3(sway, HIP + _rise + post + canter * (0.015 - 0.015 * c), 0.02 * canter + post * 0.5 + _rise * 0.35)))
	pose.lean = _lean + post * 0.9 - canter * (1.0 - race) * c * 0.08
	pose.twist = clampf(horse.turning * 0.16, -0.3, 0.3)
	pose.side = clampf(-horse.turning * v * 0.004, -0.08, 0.08)
	var st: Vector3 = horse.body["stirrup"]
	for i in 2:
		var s := 1.0 if i == 0 else -1.0
		pose.feet[i] = rig.on_body(Vector3(seat.x + s * st.x, st.y + ANKLE, st.z - 0.05 - race * 0.05))
		pose.foot_dir[i] = (hb * Vector3(s * 0.28, 0.12, 1.0)).normalized()
		pose.knee_dir[i] = (hb * Vector3(s * 0.62, 0.25, 1.0)).normalized()
	var r := _rein_hands()
	for i in 2:
		pose.hands[i] = r[i] + hb * Vector3(0, 0, race * 0.10)
	pose.hand_w = [1.0, 1.0]
	pose.gaze = Vector3(sin(horse.facing + horse.turning * 0.25), -0.05, cos(horse.facing + horse.turning * 0.25))
