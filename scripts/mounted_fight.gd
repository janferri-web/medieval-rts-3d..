class_name MountedFight
extends RefCounted
## Luta a cavalo: espada (corta do lado em que esta o inimigo), yari (estocada;
## segurando, carga com a forca do galope) e yumi (segura para puxar, solta para
## atirar). So mexe no tronco e nos bracos por cima da pose de cavalgar.
## Pontos das maos no espaco da bacia: x para a direita dele, y para cima, z para a frente.

const ARMS: Array[String] = ["espada", "lanca", "arco"]
const LABEL := {"espada": "Espada", "lanca": "Lança", "arco": "Arco"}
const KEEP := 9.0  # segundos sem usar ate guardar
const BOW_REACH := 46.0
const TRAMPLE := 5.0  # m/s
## Cortes: tempo, mao, direcao da lamina, para onde vai o fio, giro, tombo, inclinacao.
const CUT := {
	"dir": [
		{"t": 0.0, "at": Vector3(0.32, 0.72, -0.08), "s": Vector3(0.10, 0.62, -0.78), "e": Vector3(0.25, 0.75, 0.6), "twist": -0.30, "side": 0.02, "lean": 0.0},
		{"t": 0.09, "at": Vector3(0.46, 0.52, 0.30), "s": Vector3(0.42, 0.30, 0.86), "e": Vector3(0.30, -0.9, 0.2), "twist": 0.0, "side": 0.16, "lean": 0.16},
		{"t": 0.17, "at": Vector3(0.50, 0.16, 0.24), "s": Vector3(0.74, -0.60, 0.28), "e": Vector3(-0.15, -0.6, -0.8), "twist": -0.15, "side": 0.30, "lean": 0.22},
		{"t": 0.27, "at": Vector3(0.42, 0.08, -0.14), "s": Vector3(0.50, -0.45, -0.74), "e": Vector3(-0.2, 0.45, -0.85), "twist": -0.42, "side": 0.20, "lean": 0.12},
	],
	"esq": [
		{"t": 0.0, "at": Vector3(0.26, 0.74, 0.02), "s": Vector3(0.30, 0.55, -0.78), "e": Vector3(-0.2, 0.8, 0.5), "twist": -0.22, "side": 0.0, "lean": 0.02},
		{"t": 0.09, "at": Vector3(0.02, 0.56, 0.44), "s": Vector3(-0.30, 0.42, 0.86), "e": Vector3(-0.55, -0.75, 0.2), "twist": 0.30, "side": -0.14, "lean": 0.22},
		{"t": 0.17, "at": Vector3(-0.30, 0.22, 0.38), "s": Vector3(-0.76, -0.66, 0.34), "e": Vector3(-0.4, -0.3, -0.85), "twist": 0.75, "side": -0.42, "lean": 0.30},
		{"t": 0.27, "at": Vector3(-0.28, 0.18, 0.24), "s": Vector3(-0.74, -0.44, -0.55), "e": Vector3(0.45, 0.2, -0.85), "twist": 0.85, "side": -0.34, "lean": 0.20},
	],
}
const WIND := 0.17  # levantar a espada
const HOLD_MOST := 0.7  # espera o inimigo chegar ao alcance

var player: Player
var riding: Riding
var arm := "espada"  # escolhida
var held := ""  # na mao
var act := ""  # "", corte, lanca, mira, solta
var at := 0.0
var idle := 0.0
var spur := 0.0  # o galope continua um pouco depois de soltar o X
var side := "dir"
var foe: Node3D
var aim := Vector3.BACK  # no mundo
var pull := 0.0
var charging := false
var twist := 0.0
var lean := 0.0
var roll := 0.0
var bow: MountedArms.Bow
var bow_side := 1.0  # 1 = arco na mao esquerda
var lance: Node3D
var quiver: Node3D
var arrows := 0  # disparadas (para testes)
var _stow := -1.0
var _take := -1.0
var _swap := 0.0
var _tap := false  # soltou antes da hora: sai o golpe rapido
var _hit := {}
var _w := [0.0, 0.0]  # quanto cada mao obedece a luta (esq, dir)
var _p := [Vector3.ZERO, Vector3.ZERO]  # punhos, no espaco da bacia
var _q := [Quaternion.IDENTITY, Quaternion.IDENTITY]
var _goal_w := [0.0, 0.0]
var _goal_p := [Vector3.ZERO, Vector3.ZERO]
var _goal_q := [Quaternion.IDENTITY, Quaternion.IDENTITY]
var _speed := [12.0, 12.0]
var _slot_l: BoneAttachment3D
var _prev: Array = []
var _trod := {}
var _dt := 0.016
var _flip := false
var _next := false
var _held_for := 0.0
var _look := Vector3.ZERO


func _init(p: Player, r: Riding) -> void:
	player = p
	riding = r


func _build() -> void:
	var sam := player.samurai
	free_all()
	if is_instance_valid(quiver):
		quiver.queue_free()
	_slot_l = BoneAttachment3D.new()
	sam.skeleton.add_child(_slot_l)
	_slot_l.bone_name = "LeftHand"
	lance = MountedArms.lance()
	bow = MountedArms.Bow.new()
	quiver = MountedArms.quiver()
	sam.hip_slot.add_child(quiver)
	# atras do quadril direito, penas para tras e para fora
	quiver.transform = Transform3D(Basis.from_euler(Vector3(-0.55, 0.0, 0.42)), Vector3(-0.19, 0.06, -0.15))


## O que ele tem e ja sabe usar em cima do cavalo.
func arms() -> Array[String]:
	var can: Array[String] = []
	if Arms.has(Arms.blade) and Arms.barred(Arms.blade) == "":
		can.append("espada")
	if Arms.has(Arms.LANCE) and Styles.knows("espada"):
		can.append("lanca")
	if Arms.has(Arms.bow) and Styles.knows("arco") and Arms.arrows > 0:
		can.append("arco")
	return can


## Subiu no cavalo: a lanca e o arco vao presos na sela.
func begin() -> void:
	if not is_instance_valid(lance) or not is_instance_valid(bow):
		_build()
	held = ""
	act = ""
	_stow = -1.0
	_take = -1.0
	spur = 0.0
	_w = [0.0, 0.0]
	quiver.visible = Arms.has(Arms.bow)
	lance.visible = Arms.has(Arms.LANCE)
	bow.visible = quiver.visible
	_hang(lance)
	_hang(bow)
	player.foot_bow.carry("")  # o arco vai na sela
	if "espada" in arms():
		player.samurai.set_arm(Arms.blade)
		player.wear_edge()
	player.samurai.set_sword_in_hand(false)
	riding.pose.solve = _solve


func finish() -> void:
	if not is_instance_valid(lance) or not is_instance_valid(bow):
		return
	for n: Node3D in [lance, bow]:
		if n.get_parent():
			n.get_parent().remove_child(n)
	quiver.visible = false
	bow.arrow.visible = false
	bow.set_pull(0.0)
	held = ""
	act = ""
	charging = false
	player.trail.emitting = false
	riding.pose.solve = Callable()
	riding.pose.grip_w = [0.0, 0.0]
	player.dress()


func free_all() -> void:
	if is_instance_valid(lance) and lance.get_parent() == null:
		lance.free()
	if is_instance_valid(bow) and bow.get_parent() == null:
		bow.free()


## Presas atras da sela: lanca do lado direito, arco do esquerdo.
func _hang(n: Node3D) -> void:
	if n.get_parent():
		n.get_parent().remove_child(n)
	var h := riding.horse
	h.gear().add_child(n)
	var seat: Vector3 = h.body["seat"]
	if n == lance:
		n.transform = Transform3D(Basis(Vector3.RIGHT, -0.78) * Basis(Vector3.BACK, 0.06), Vector3(-float(h.body["wide"]) - 0.02, seat.y - 0.06, seat.z - 0.74))
	else:
		bow.arrow.visible = false
		bow.set_pull(0.0)
		n.transform = Transform3D(Basis(Vector3.RIGHT, -1.0) * Basis(Vector3.UP, PI) * Basis(Vector3.BACK, 0.06), Vector3(float(h.body["wide"]) + 0.04, seat.y - 0.18, seat.z - 0.48))


func _grab(n: Node3D, left: bool) -> void:
	if n.get_parent():
		n.get_parent().remove_child(n)
	(_slot_l if left else player.samurai.hand_slot).add_child(n)
	var g := 0.0 if n == bow else 0.80
	var s := -1.0 if left else 1.0
	var y := Vector3(s * cos(g), sin(g), 0)
	var z := Vector3(-s * sin(g), cos(g), 0) * s if n != bow else Vector3(0, 1, 0)
	n.transform = Transform3D(Basis(y.cross(z), y, z), Vector3(0, 0.085, 0.03))
	if n == bow:
		bow.side = -s


# ------------------------------------------------------------------ comandos

func busy() -> bool:
	return act != ""


func gallops(pressed: bool, delta: float) -> bool:
	if pressed:
		spur = 1.6
	elif not busy():
		spur = maxf(spur - delta, 0.0)
	return pressed or spur > 0.0


func step(delta: float, button: String) -> void:
	_dt = delta
	at += delta
	idle += delta
	_goal_w = [0.0, 0.0]
	_speed = [12.0, 12.0]
	var want := {"twist": 0.0, "lean": 0.0, "side": 0.0}
	if not arm in arms():
		arm = "" if arms().is_empty() else arms()[0]
	if arm == "":
		button = ""  # nada que ele saiba usar montado
	if button != "":
		idle = 0.0
	if button == "triangle" and act == "" and _stow < 0.0:
		if held == arm:  # a de agora ja esta na mao: passa para a proxima
			var can := arms()
			arm = can[(can.find(arm) + 1) % can.size()]
			if arm != held:
				_put_away()
		else:
			_take_out()
	elif button == "square" and act == "" and _stow < 0.0:
		if held != arm:
			_tap = false
			_take_out()
			act = "saca"  # tira a arma e ja ataca
			at = 0.0
		else:
			_attack()
	if act == "" and held != "" and idle > KEEP and _stow < 0.0:
		_put_away(false)
	_handle(delta)
	match act:
		"saca":
			if held == arm and _take < 0.0:
				_attack()
		"corte":
			want = _cut(delta)
		"lanca":
			want = _spear(delta)
		"mira":
			want = _draw(delta)
		"solta":
			want = _loosed()
	if act == "" and held != "" and _stow < 0.0 and _take < 0.0:
		_rest()
	var k := 1.0 - exp(-delta * (26.0 if act == "corte" else 11.0))
	twist = lerpf(twist, want["twist"], k)
	lean = lerpf(lean, want["lean"], k)
	roll = lerpf(roll, want["side"], k)
	var pose := riding.pose
	var eye := Vector3.ZERO
	if act in ["mira", "solta", "lanca"]:
		eye = aim
	elif act == "corte" and is_instance_valid(foe):
		eye = (_chest_of(foe) - player.global_position - Vector3.UP * 2.2).normalized()
	if eye != Vector3.ZERO and eye.dot(riding.horse.forward()) > -0.6:
		_look = _look.slerp(eye, 1.0 - exp(-delta * 9.0)).normalized() if _look.length() > 0.5 else riding.horse.forward()
	elif _look != Vector3.ZERO:
		_look = _look.slerp(pose.gaze.normalized(), 1.0 - exp(-delta * 6.0)).normalized()
		if _look.dot(pose.gaze.normalized()) > 0.995:
			_look = Vector3.ZERO
	if _look != Vector3.ZERO:
		pose.gaze = _look
	pose.twist += twist
	pose.lean += lean
	pose.side += roll
	for i in 2:
		var kw := 1.0 - exp(-delta * _speed[i])
		_w[i] = lerpf(_w[i], _goal_w[i], 1.0 - exp(-delta * maxf(_speed[i], 9.0)))
		_p[i] = (_p[i] as Vector3).lerp(_goal_p[i], kw)
		_q[i] = (_q[i] as Quaternion).slerp(_goal_q[i], kw)
	_reins(pose)
	_trample(delta)


func _attack() -> void:
	at = 0.0
	idle = 0.0
	_hit.clear()
	_prev.clear()
	match held:
		"espada":
			act = "corte"
			_held_for = 0.0
			foe = _pick(9.0, 0.2, 3.2)
			_flip = not _flip
			var x := (riding.horse.global_transform.affine_inverse() * foe.global_position).x if foe else (1.0 if _flip else -1.0)
			side = "esq" if x > 0.0 else "dir"
		"lanca":
			act = "lanca"
			_tap = false
			charging = false
			foe = _pick(24.0, 0.86, 2.4)
		"arco":
			act = "mira"
			pull = 0.0
			_tap = false
			foe = _pick(BOW_REACH, 0.2)


func _take_out() -> void:
	_take = 0.0


func _put_away(next := true) -> void:
	_stow = 0.0
	_next = next  # guarda e ja pega a outra


## A mao vai ate onde a arma esta, e ela muda de lugar ali.
func _handle(delta: float) -> void:
	if _stow >= 0.0:
		_stow += delta
		_reach(1 if held != "arco" or bow_side < 0.0 else 0, held)
		if _stow > 0.24:
			match held:
				"espada":
					player.samurai.set_sword_in_hand(false)
				"lanca":
					_hang(lance)
				"arco":
					_hang(bow)
			_sound("sela", 0.0, 1.1)
			held = ""
			_stow = -1.0
			if _next:
				_take = 0.0
	elif _take >= 0.0:
		_take += delta
		_reach(0 if arm == "arco" else 1, arm)
		if _take > 0.24 and held == "":
			held = arm
			idle = 0.0
			match arm:
				"espada":
					player.samurai.set_sword_in_hand(true)
				"lanca":
					_grab(lance, false)
					_sound("sela", 2.0, 1.0)
				"arco":
					bow_side = 1.0
					_grab(bow, true)
					_sound("sela", 2.0, 1.2)
		if _take > 0.3:
			_take = -1.0


func _reach(i: int, what: String) -> void:
	var p := Vector3(-0.20, 0.12, 0.24)  # cabo da espada, no quadril esquerdo
	var s := Vector3(0.1, 0.55, 0.8)
	var palm := Vector3(-0.6, 0.0, -0.6)
	if what != "espada":
		var sx := 1.0 if i == 1 else -1.0
		p = Vector3(sx * 0.40, 0.02, -0.10)
		s = Vector3(0, 0.8, -0.6)
		palm = Vector3(-sx, 0.0, 0.1)
	_hand(i, p, s, palm, 0.0, 16.0)


# ------------------------------------------------------------------ poses

## Mao i no ponto p, com a haste para s e a palma para `palm`; g = quanto a
## haste cruza a palma na diagonal.
func _hand(i: int, p: Vector3, s: Vector3, palm: Vector3, g := 0.0, rate := 12.0) -> void:
	_goal_w[i] = 1.0
	_goal_p[i] = Vector3(-p.x, p.y, p.z)
	_goal_q[i] = _grip(i, Vector3(-s.x, s.y, s.z), Vector3(-palm.x, palm.y, palm.z), g)
	_speed[i] = rate


## Giro do osso da mao, no espaco em que vierem os vetores.
static func _grip(i: int, s: Vector3, palm: Vector3, g: float) -> Quaternion:
	s = s.normalized()
	var z := (palm - s * palm.dot(s)).normalized()
	var m := 1.0 if i == 1 else -1.0  # na esquerda o polegar fica em -X
	var t := z.cross(s) * m
	var x := (s * cos(g) - t * sin(g)) * m
	var y := s * sin(g) + t * cos(g)
	return Basis(x, y, z).orthonormalized().get_rotation_quaternion()


func _rest() -> void:
	var sway := sin(TAU * riding.horse.rig.clock) * 0.015 * clampf(riding.horse.speed, 0.0, 1.0)
	match held:
		"espada":
			_hand(1, Vector3(0.36, 0.14 + sway, 0.16), Vector3(0.22, 0.62, 0.74), Vector3(-1.0, 0.0, 0.25))
		"lanca":
			_hand(1, Vector3(0.38, 0.26 + sway, 0.20), Vector3(0.10, 0.97, 0.16), Vector3(-1.0, 0.0, 0.1), 0.8)
		"arco":
			var i := 0 if bow_side > 0.0 else 1
			var m := -1.0 if i == 0 else 1.0
			_hand(i, Vector3(m * 0.36, 0.16 + sway, 0.24), Vector3(m * 0.30, 0.55, 0.75), Vector3(-m, 0.0, 0.3))


## Chamado pela pose depois do tronco: maos no mundo do esqueleto.
func _solve(sk: Skeleton3D, h: Transform3D) -> void:
	var pose := riding.pose
	if act in ["mira", "solta"] and _swap <= 0.0:
		_archer(sk, h)
	for i in 2:
		pose.grip_w[i] = _w[i]
		if _w[i] < 0.004:
			continue
		pose.goal[i] = h * (_p[i] as Vector3)
		pose.grip[i] = h.basis.get_rotation_quaternion() * (_q[i] as Quaternion)


## Redea: na mao livre; com o arco puxado, solta sobre a sela.
func _reins(pose: RiderPose) -> void:
	var h := riding.horse
	var free_l: bool = _w[0] < 0.5
	var free_r: bool = _w[1] < 0.5
	var a: Vector3 = pose.hands[0]
	var b: Vector3 = pose.hands[1]
	if free_l and free_r:
		h.draw_reins([a, b])
	elif free_l:
		pose.hands[0] = a.lerp((a + b) * 0.5, _w[1])
		h.draw_reins([pose.hands[0], pose.hands[0]])
	elif free_r:
		pose.hands[1] = b.lerp((a + b) * 0.5, _w[0])
		h.draw_reins([pose.hands[1], pose.hands[1]])
	else:
		var seat: Vector3 = h.body["seat"]
		var rest := h.rig.on_body(seat + Vector3(0, 0.13, 0.30))
		h.draw_reins([rest, rest])


# ------------------------------------------------------------------ alvo

## Inimigo mais perto do rumo da camera (e do cavalo); bonecos e alvos so se nao houver inimigo.
func _pick(reach: float, least: float, across := 99.0) -> Node3D:
	var h := riding.horse
	var look := -player.cam_basis.z
	look.y = 0.0
	look = look.normalized() if look.length() > 0.1 else h.forward()
	if held != "arco":
		look = h.forward()
	var best: Node3D = null
	var low := INF
	for t: Node3D in player.targets:
		if not is_instance_valid(t) or (t is Enemy and (t as Enemy).is_dead()) or Player.quarry(t):
			continue
		var d := t.global_position - h.global_position
		var flat := Vector3(d.x, 0, d.z)
		var dist := flat.length()
		if dist > reach or dist < 0.1:
			continue
		var al := look.dot(flat / dist)
		if al < (least if dist > 3.0 or held == "arco" else -0.3) or absf(h.global_transform.basis.x.dot(flat)) > across:
			continue
		var score := (6.0 + dist) * (1.0 + 4.0 * (1.0 - al)) * (1.0 if t is Enemy else 2.5)
		if score < low:
			low = score
			best = t
	return best


func _chest_of(t: Node3D) -> Vector3:
	if t.has_method("bullseye"):
		return t.bullseye()
	var k := 1.0
	if t is Enemy:
		k = float((t as Enemy).data.get("scale", 1.0))
	return t.global_position + Vector3(0, 1.2 * k, 0)


func _strike(t: Node3D, power: float, dir: Vector3) -> bool:
	_hit[t] = true
	if t.hit(dir, power):
		player.attack_landed.emit(t, power)
		if t is Enemy:
			Thrown.blood(player.get_parent(), _chest_of(t), dir, 7)
		if OS.has_feature("mobile"):
			Input.vibrate_handheld(int(25 + 12 * power))
		return true
	player.attack_blocked.emit(t)
	return false


# ------------------------------------------------------------------ espada

func _cut(_delta: float) -> Dictionary:
	var ks: Array = CUT[side]
	var h := riding.horse
	var now := at - WIND
	# espera o inimigo entrar no alcance (o cavalo chega nele)
	if now >= 0.0 and now < 0.05 and _hit.is_empty() and is_instance_valid(foe) and h.speed > 1.5 and _held_for < HOLD_MOST:
		var l := h.global_transform.affine_inverse() * foe.global_position
		if l.z > 0.9 + h.speed * (0.155 if side == "esq" else 0.125) and l.z < 1.5 + h.speed * 0.75:
			at -= _dt
			_held_for += _dt
			now = at - WIND
	var late := maxf(at - WIND - 0.27, 0.0)
	var k: Dictionary = ks[0]
	var n: Dictionary = ks[0]
	var u := 0.0
	if now > 0.0:
		for i in 3:
			if now >= float(ks[i]["t"]):
				k = ks[i]
				n = ks[i + 1]
				u = clampf((now - float(k["t"])) / (float(n["t"]) - float(k["t"])), 0.0, 1.0)
	var out := {}
	for key: String in ["twist", "side", "lean"]:
		out[key] = lerpf(k[key], n[key], u)
	var s := (k["s"] as Vector3).normalized().slerp((n["s"] as Vector3).normalized(), u)
	var e := (k["e"] as Vector3).lerp(n["e"], u)
	# palma = lamina x fio (mao direita; o espelho de x inverte o sentido)
	_hand(1, (k["at"] as Vector3).lerp(n["at"], u), s, -s.cross(e), 0.0, 17.0 if now < 0.0 else 60.0)
	player.trail.color_base = Color(1.0, 0.15, 0.08)
	player.trail.color_tip = Color(1.0, 0.35, 0.2)
	player.trail.emitting = now > 0.03 and now < 0.25
	if now >= 0.0 and now - _dt < 0.0:
		player.attack_serial += 1
		_sound("cota", -3.0, 1.0)
	if now > 0.02 and late < 0.05:
		_blade()
	if late > 0.12:
		act = ""
		player.trail.emitting = false
		if player.buffered == "square":
			player.buffered = ""
			_attack()
	return out


func _blade() -> void:
	var a := player.samurai.blade_base()
	var b := player.samurai.blade_tip()
	b += (b - a) * 0.35
	var last := [a, b] if _prev.is_empty() else _prev
	_prev = [a, b]
	var h := riding.horse
	for t: Node3D in player.targets:
		if not is_instance_valid(t) or _hit.has(t) or not t.has_method("contains"):
			continue
		if t.global_position.distance_to(player.global_position) > 4.5:
			continue
		var done := false
		for i in 4:
			for j in 5:
				var q := (last[0] as Vector3).lerp(a, (i + 1) / 4.0).lerp((last[1] as Vector3).lerp(b, (i + 1) / 4.0), (j + 1) / 5.0)
				if t.contains(q, 0.34):
					done = true
					break
			if done:
				break
		if done:
			var d := (h.forward() + (t.global_position - h.global_position).normalized() * 0.6).normalized()
			_strike(t, (1.25 + h.speed * 0.11) * Arms.stat(player.samurai.arm, "power") * float(Purse.EDGE[Purse.edge]), d)


# ------------------------------------------------------------------ lanca

## Toque: estocada. Segurando: abaixa a lanca e leva a carga no peito do cavalo.
func _spear(delta: float) -> Dictionary:
	var h := riding.horse
	var pressed := player._square_held()
	if not pressed and not charging and not _tap:
		_tap = true
		at = 0.0
	if pressed and at > 0.22 and not _tap and not charging:
		charging = true
	# mira: o alvo, dentro do que o braco alcanca; sem alvo, para a frente e um pouco baixo
	if charging or (_tap and at < 0.12):
		if not is_instance_valid(foe) or (foe is Enemy and (foe as Enemy).is_dead()) or (h.global_transform.affine_inverse() * foe.global_position).z < 0.4:
			foe = _pick(24.0, 0.86, 2.4)
	var from := h.global_transform * Vector3(-0.3, 1.75, 0.3)
	var goal := h.forward() - Vector3.UP * 0.10
	if is_instance_valid(foe):
		var to := (_chest_of(foe) - from).normalized()
		var a := wrapf(atan2(to.x, to.z) - h.facing, -PI, PI)
		a = clampf(a, -1.15, 0.75)
		goal = Vector3(sin(h.facing + a) * cos(asin(to.y)), clampf(to.y, -0.75, 0.2), cos(h.facing + a) * cos(asin(to.y)))
	aim = aim.lerp(goal, 1.0 - exp(-delta * 12.0)).normalized()
	var l := riding.pose.hips.basis.orthonormalized().inverse() * aim
	l.x = -l.x  # x para a direita
	var palm := Vector3(-0.75, 0.55, 0.0)
	var out := {"twist": -0.12 - l.x * 0.35, "lean": 0.12, "side": l.x * 0.12}
	if charging:
		var jolt := sin(TAU * h.rig.clock * 2.0) * 0.012
		_hand(1, Vector3(0.33, 0.30 + jolt, 0.10) + l * 0.06, l, palm, 0.8, 14.0)
		out["lean"] = 0.20
		out["twist"] = 0.10 - l.x * 0.35
		if h.speed > 2.6:
			_point(1.3 + h.speed * 0.34, true)
		if not pressed:
			charging = false
			act = ""
		elif not _hit.is_empty() and at > 0.5:
			_hit.clear()  # continua na carga: pode acertar o proximo
			at = 0.23
		return out
	if not _tap:  # ainda decidindo: abaixa a ponta
		_hand(1, Vector3(0.36, 0.28, -0.06), l, palm, 0.8, 16.0)
		return out
	if at < 0.13:
		_hand(1, Vector3(0.36, 0.30, -0.24), l, palm, 0.8, 24.0)
		out["twist"] = -0.42 - l.x * 0.3
	elif at < 0.34:
		if at - delta < 0.13:
			player.attack_serial += 1
			_prev.clear()
			_sound("swing", 0.0, 0.85)
			_sound("cota", -3.0, 1.0)
		_hand(1, Vector3(0.24, 0.36, 0.02) + l * 0.46, l, palm, 0.8, 34.0)
		out = {"twist": 0.42 - l.x * 0.3, "lean": 0.34, "side": l.x * 0.22}
		_point(1.5 + h.speed * 0.16, false)
	elif at < 0.58:
		_hand(1, Vector3(0.36, 0.28, 0.0), l, palm, 0.8, 13.0)
	else:
		act = ""
		if player.buffered == "square":
			player.buffered = ""
			_attack()
	return out


## Ferro da lanca contra os alvos, com o caminho andado neste quadro.
func _point(power: float, heavy: bool) -> void:
	var tip := lance.global_transform * Vector3(0, MountedArms.LANCE_TIP, 0)
	var low := lance.global_transform * Vector3(0, 0.55, 0)
	var last: Array = [low, tip] if _prev.is_empty() else _prev
	_prev = [low, tip]
	for t: Node3D in player.targets:
		if not is_instance_valid(t) or _hit.has(t) or not t.has_method("contains"):
			continue
		for i in 12:
			var u := (i % 6 + 1) / 6.0
			var q := (low.lerp(tip, u) if i < 6 else (last[0] as Vector3).lerp(last[1], u))
			if t.contains(q, 0.26):
				at = 0.23 if heavy else at
				if _strike(t, power * (Purse.LANCE if Purse.lance else 1.0), aim) and heavy:
					_sound("impacto", 2.0, 0.85)
					riding.horse.speed *= 0.86
				elif heavy:
					riding.horse.speed *= 0.6
				break


# ------------------------------------------------------------------ arco

func _can_aim(a: float) -> bool:
	return a > -0.45 if bow_side > 0.0 else a < 0.45


func _draw(delta: float) -> Dictionary:
	var h := riding.horse
	if not player._square_held():
		_tap = true  # toque curto: atira assim que a corda tiver forca
	if not is_instance_valid(foe) or (foe is Enemy and (foe as Enemy).is_dead()) or foe.global_position.distance_to(h.global_position) > BOW_REACH + 6.0:
		foe = _pick(BOW_REACH, 0.2)
	var goal := _aim_at()
	aim = goal if at <= delta * 1.5 else aim.slerp(goal, 1.0 - exp(-delta * 14.0)).normalized()
	var a := wrapf(atan2(aim.x, aim.z) - h.facing, -PI, PI)  # + = esquerda
	if _swap > 0.0:  # passa o arco para a outra mao, na frente do corpo
		var was := _swap
		_swap -= delta
		_hand(0, Vector3(-0.05, 0.34, 0.36), Vector3(0, 1, 0.2), Vector3(1, 0, 0), 0.0, 22.0)
		_hand(1, Vector3(0.05, 0.34, 0.36), Vector3(0, 1, 0.2), Vector3(-1, 0, 0), 0.0, 22.0)
		if was > 0.12 and _swap <= 0.12:
			bow_side = -bow_side
			_grab(bow, bow_side > 0.0)
		at = 0.12
		return {"twist": 0.0, "lean": 0.05, "side": 0.0}
	if not _can_aim(a) and pull < 0.75:
		_swap = 0.24
		pull = 0.0
		bow.arrow.visible = false
		bow.set_pull(0.0)
		return {"twist": 0.0, "lean": 0.05, "side": 0.0}
	bow.arrow.visible = at > 0.22
	if at > 0.36 and pull == 0.0:
		_sound("arco_puxa", 0.0, 1.0)
	if at > 0.36:
		pull = minf(pull + delta / 0.55, 1.0)
	bow.set_pull(smoothstep(0.0, 1.0, pull))
	if _tap and pull >= 0.55:
		_loose()
	return _stance(a)


## Tronco para o tiro: de lado para o alvo, com o ombro do arco na frente.
func _stance(a: float) -> Dictionary:
	var t := clampf(a - bow_side * 1.15, -1.25, 1.25)
	return {"twist": t, "lean": 0.06, "side": 0.0}


func _aim_at() -> Vector3:
	var h := riding.horse
	var from := h.global_transform * Vector3(0, 2.05, 0.15)
	if not is_instance_valid(foe):
		var c := -player.cam_basis.z
		c.y = 0.0
		return (c.normalized() + Vector3.UP * 0.035).normalized()
	var to := _chest_of(foe)
	var v := Vector3.ZERO
	if foe is CharacterBody3D:
		v = (foe as CharacterBody3D).velocity
	var speed: float = MountedArms.ARROW["speed"]
	var t := from.distance_to(to) / speed
	to += Vector3(v.x, 0, v.z) * t + Vector3.UP * 1.5 * t * t  # adianta e compensa a queda
	return (to - from).normalized()


func _loose() -> void:
	act = "solta"
	at = 0.0
	arrows += 1
	bow.arrow.visible = false
	var from := bow.global_transform * Vector3(0, 0.03, 0.12)
	var dir := aim
	if is_instance_valid(foe):  # sai da mao, nao do meio do corpo
		var to := _chest_of(foe)
		var v := (foe as CharacterBody3D).velocity if foe is CharacterBody3D else Vector3.ZERO
		var t := from.distance_to(to) / float(MountedArms.ARROW["speed"])
		dir = (to + Vector3(v.x, 0, v.z) * t + Vector3.UP * 1.5 * t * t - from).normalized()
	MountedArms.shoot(player, from, dir, pull)
	Arms.arrows -= 1
	player.attack_serial += 1
	_sound("arco_solta", 0.0, lerpf(1.12, 1.0, pull))
	pull = 0.0
	bow.set_pull(0.0)
	if OS.has_feature("mobile"):
		Input.vibrate_handheld(25)


func _loosed() -> Dictionary:
	idle = 0.0
	var a := wrapf(atan2(aim.x, aim.z) - riding.horse.facing, -PI, PI)
	if at > 0.34:
		act = ""
		if player._square_held() or player.buffered == "square":
			player.buffered = ""
			_attack()
	return _stance(a)


## Bracos do arqueiro: o do arco estendido para o alvo, o outro puxa a corda
## pela mesma linha ate atras do rosto.
func _archer(sk: Skeleton3D, h: Transform3D) -> void:
	var inv := sk.global_transform.basis.orthonormalized().inverse()
	var f := (inv * aim).normalized()
	var ib := 0 if bow_side > 0.0 else 1
	var idr := 1 - ib
	var up := inv * Vector3.UP
	var right := f.cross(up).normalized()  # direita de quem mira
	up = right.cross(f).normalized()
	var names := ["Left", "Right"]
	var sb := sk.get_bone_global_pose(sk.find_bone(names[ib] + "UpperArm")).origin
	var hi := h.affine_inverse()
	var hq := h.basis.get_rotation_quaternion().inverse()
	var raise := smoothstep(0.05, 0.36, at) if act == "mira" else 1.0
	# o topo do arco tomba um pouco para fora, como no yabusame
	var m := 1.0 if ib == 0 else -1.0
	var top := (up + right * 0.22 * m).normalized()
	var wrist := sb + f * 0.47 + up * (0.035 - 0.25 * (1.0 - raise))
	var q := _grip(ib, top, right * m, 0.0)
	_place(ib, hi * wrist, hq * q, 26.0)
	var hold := wrist + Basis(q) * Vector3(0, 0.085, 0.03)
	var nock := hold + Basis(q) * Vector3(0, 0, 0) + top * 0.03 - f * (MountedArms.BRACE + MountedArms.DRAW * bow.pull)
	var out := right * -m  # lado da mao que puxa e o de fora do arco
	if act == "mira" and at < 0.24:  # busca a flecha atras do quadril direito
		_goal_w[idr] = 1.0
		var back := hi.basis * (h.basis.x * (0.30 if idr == 0 else -0.30) - h.basis.z * 0.16 + h.basis.y * 0.20)
		_place(idr, back, _grip(idr, Vector3(0, 0.3, -1), Vector3(0, -0.4, -1), 0.0), 18.0)
		return
	var fingers := (f + out * -0.15).normalized()
	var palm := (-up * 0.75 - out * 0.65).normalized()
	palm = (palm - fingers * palm.dot(fingers)).normalized()
	var qd := Basis(fingers.cross(palm), fingers, palm).get_rotation_quaternion()
	var pw := nock - fingers * 0.10 - palm * 0.025
	if act == "solta":  # a mao foge para tras quando a corda escapa
		pw = nock - f * (MountedArms.DRAW + 0.16) - fingers * 0.08 + out * 0.05
	_place(idr, hi * pw, hq * qd, 26.0 if act == "mira" else 20.0)


func _place(i: int, p: Vector3, q: Quaternion, rate: float) -> void:
	# a pose roda depois do passo: aqui o alvo do quadro e escrito direto
	var k := 1.0 - exp(-_dt * rate)
	_goal_w[i] = 1.0
	_w[i] = lerpf(_w[i], 1.0, k)
	_goal_p[i] = p
	_goal_q[i] = q
	_p[i] = (_p[i] as Vector3).lerp(p, k)
	_q[i] = (_q[i] as Quaternion).slerp(q, k)
	if act == "mira" and pull > 0.0:  # ja na corda: sem atraso
		_p[i] = (_p[i] as Vector3).lerp(p, smoothstep(0.0, 0.3, pull))
		_q[i] = (_q[i] as Quaternion).slerp(q, smoothstep(0.0, 0.3, pull))


# ------------------------------------------------------------------ atropelar

func _trample(delta: float) -> void:
	for t: Variant in _trod.keys():
		_trod[t] -= delta
		if _trod[t] <= 0.0:
			_trod.erase(t)
	var h := riding.horse
	if h.speed < TRAMPLE:
		return
	var inv := h.global_transform.affine_inverse()
	for t: Node3D in player.targets:
		if not is_instance_valid(t) or not t is Enemy or _trod.has(t):
			continue
		var e := t as Enemy
		if e.is_dead() or e.lying or e.state in [Enemy.State.DOWN, Enemy.State.GETUP, Enemy.State.SPAWN, Enemy.State.BLINK]:
			continue
		var l := inv * e.global_position
		if absf(l.x) > 0.62 or l.z < 0.3 or l.z > 1.95 or absf(l.y) > 1.5:
			continue
		_trod[e] = 1.6
		var big: bool = e.data.get("heavy", false) or e.data.get("boss", false) or e.data.has("spider")
		var dir := (h.forward() + h.global_transform.basis.x * signf(l.x) * 0.7).normalized()
		e.hit(dir, 0.7)
		_sound("impacto", 0.0, 0.9)
		if big:  # grande demais: quem para e o cavalo
			h.speed *= 0.25
			h.flinch(0.7)
		elif not e.is_dead():
			e._knockdown(dir)
			h.speed *= 0.84


func _sound(id: String, db: float, pitch: float) -> void:
	riding.horse.sounded.emit(id, player.global_position + Vector3.UP * 1.9, db, pitch)
