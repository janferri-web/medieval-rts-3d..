class_name BeastRig
extends Node3D
## Corpo dos animais (assets/characters/animals, do Tripo por tools/fauna/converter.py).
## Nada e gravado: passo, trote, salto e galope saem das medidas de cada bicho; a
## pata que apoia anda para tras na velocidade do corpo, entao nao patina.

signal stepped(at: Vector3)

const DIR := "res://assets/characters/animals/"
const FEET: Array[String] = ["HL", "FL", "HR", "FR"]
## Ponta do focinho (y, z), do punho e do jarrete ate o meio da sola, meia largura deitado, velocidade em que
## troca passo->trote->galope; hop = so anda aos saltos.
const SHAPE := {
	"lebre": {"nose": Vector2(0.312, 0.280), "toe": Vector2(0.052, 0.135), "wide": 0.120, "trot": 0.9, "run": 1.6, "hop": true},
	"corco": {"nose": Vector2(0.855, 0.568), "toe": Vector2(0.039, 0.072), "wide": 0.137, "trot": 1.8, "run": 3.6},
	"raposa": {"nose": Vector2(0.429, 0.497), "toe": Vector2(0.044, 0.063), "wide": 0.080, "trot": 1.3, "run": 3.6},
	"javali": {"nose": Vector2(0.623, 0.791), "toe": Vector2(0.045, 0.093), "wide": 0.240, "trot": 1.6, "run": 4.0},
	"lobo": {"nose": Vector2(0.632, 0.821), "toe": Vector2(0.084, 0.092), "wide": 0.145, "trot": 1.6, "run": 4.2},
	"ursa": {"nose": Vector2(0.647, 1.185), "toe": Vector2(0.130, 0.115), "wide": 0.286, "trot": 1.7, "run": 3.6},
	"lince": {"nose": Vector2(0.676, 0.541), "toe": Vector2(0.062, 0.110), "wide": 0.149, "trot": 1.4, "run": 3.4},
	"perdiz": {"wide": 0.064},
	"vibora": {"wide": 0.025},
}
const GAITS := [  # fase de cada pata (HL, FL, HR, FR), parte no chao, altura do pe, balanco, flexao do lombo
	{"at": [0.0, 0.25, 0.5, 0.75], "duty": 0.64, "lift": 0.13, "bob": 0.010, "flex": 0.0},
	{"at": [0.0, 0.5, 0.5, 1.0], "duty": 0.46, "lift": 0.20, "bob": 0.030, "flex": 0.02},
	{"at": [0.0, 0.48, 0.12, 0.62], "duty": 0.30, "lift": 0.30, "bob": 0.070, "flex": 0.16},
	{"at": [0.0, 0.52, 0.03, 0.60], "duty": 0.34, "lift": 0.24, "bob": 0.110, "flex": 0.22},  # salto da lebre
]

const BOW := 0.16  # quanto o corpo todo se inclina para pastar

var species := "corco"
var pale := false  # pelagem clara
var floor_at := Callable()  # (x, z) -> altura do chao; vazio = chao plano
var skeleton: Skeleton3D
var body_mesh: MeshInstance3D

# ---- o que o comportamento pede
var speed := 0.0
var turning := 0.0
var graze := 0.0  # 0..1 focinho no chao
var alert := 0.0  # 0..1 cabeca alta, orelhas em pe
var crouch := 0.0  # 0..1 corpo baixo (tocaia, aviso)
var look := Vector2.ZERO  # para onde vira a cabeca (guinada, inclinacao)
var threat := 0.0  # 0..1 cabeca baixa e orelhas para tras
var strike := 0.0  # 0..1..0 golpe: focinho/pata para a frente
var paw := 0.0  # 0..1..0 pata da frente erguida
var flinch := 0.0
var rear := 0.0  # ursa de pe
var fly := 0.0  # perdiz
var coil := 1.0  # vibora enrolada
var down := 0.0  # 0..1 caindo morto
var fall_side := 1.0

var _i := {}
var _r := {}  # osso -> lugar de descanso
var _par := {}
var _g := {}  # osso -> transformacao calculada
var _t := 0.0
var _phase := 0.0
var _mix := 0.0
var _legs: Array[Dictionary] = []
var _hip := 0.6
var _graze_a := 0.0
var _slope := 0.0
var _drop := 0.0
var _s := {}  # valores suavizados
var _was := [true, true, true, true]
var _wag := 0.0


func _ready() -> void:
	add_to_group(Sombras.GROUP)
	var m := (load(DIR + species + ".glb") as PackedScene).instantiate()
	add_child(m)
	skeleton = m.find_children("*", "Skeleton3D", true, false)[0]
	body_mesh = m.find_children("*", "MeshInstance3D", true, false)[0]
	body_mesh.material_override = skin(species, pale)
	for i in skeleton.get_bone_count():
		var n := skeleton.get_bone_name(i)
		_i[n] = i
		_r[n] = skeleton.get_bone_global_rest(i).origin
		var p := skeleton.get_bone_parent(i)
		_par[n] = skeleton.get_bone_name(p) if p >= 0 else ""
	for k: String in ["graze", "alert", "crouch", "threat", "lx", "ly", "fly", "coil"]:
		_s[k] = 0.0
	_s["coil"] = coil
	if _i.has("FL_U"):
		_hip = _r["HL_U"].y
		for n in FEET:
			var a: Vector3 = _r[n + "_U"]
			var b: Vector3 = _r[n + "_L"]
			var c: Vector3 = _r[n + "_F"]
			var toe: Vector2 = SHAPE[species]["toe"]
			var tip := Vector3(c.x, 0.0, c.z + (toe.x if n[0] == "F" else toe.y))
			_legs.append({"n": n, "a": a, "b": b, "c": c, "tip": tip, "la": a.distance_to(b), "lb": b.distance_to(c),
				"bend": signf((b - a).cross(c - a).x), "fore": n[0] == "F"})
		_graze_a = _find_graze()
	advance(0.0)


static func skin(kind: String, is_pale := false) -> StandardMaterial3D:
	var key := kind + ("_branco" if is_pale else "")
	if not _skins.has(key):
		var s := StandardMaterial3D.new()
		s.albedo_texture = load(DIR + key + ".png")
		s.normal_enabled = true
		s.normal_texture = load(DIR + kind + "_normal.png")
		s.roughness = 0.88
		s.metallic_specular = 0.22
		_skins[key] = s
	return _skins[key]


static var _skins := {}


## Quanto o pescoco desce para o focinho tocar o chao.
func _find_graze() -> float:
	var nose := Vector3(0, (SHAPE[species]["nose"] as Vector2).x, (SHAPE[species]["nose"] as Vector2).y)
	var best := 0.0
	var err := 9.0
	for i in 36:  # mais que isso o pescoco amassa; o resto quem desce e o peito
		var a := i * 0.04
		var bow: Vector3 = _r["Root"] + Basis(Vector3.RIGHT, a * BOW) * ((_r["Neck"] as Vector3) - (_r["Root"] as Vector3))
		var h: Vector3 = bow + Basis(Vector3.RIGHT, a) * (_r["Head"] - _r["Neck"])
		var q: Vector3 = h + Basis(Vector3.RIGHT, a * 0.62) * (nose - _r["Head"])
		var e := absf(q.y - 0.02 - _hip * 0.07)
		if e < err:
			err = e
			best = a
	return best


func _floor(p: Vector3) -> float:
	if not floor_at.is_valid():
		return 0.0
	var w := global_transform * p
	return clampf(float(floor_at.call(w.x, w.z)) - global_position.y, -_hip * 0.5, _hip * 0.5)


func advance(delta: float) -> void:
	_t += delta
	flinch = move_toward(flinch, 0.0, delta * 2.6)
	var k := 1.0 - exp(-delta * 7.0) if delta > 0.0 else 1.0
	for q: Array in [["graze", graze], ["alert", alert], ["crouch", crouch], ["threat", threat], ["lx", look.x], ["ly", look.y], ["fly", fly]]:
		_s[q[0]] = lerpf(_s[q[0]], q[1], k)
	_s["coil"] = move_toward(_s["coil"], coil, delta * 2.2)
	_g.clear()
	if species == "vibora":
		_snake(delta)
	elif species == "perdiz":
		_bird(delta)
	else:
		_beast(delta)
	_apply()


# ------------------------------------------------------------------ quatro patas

func _gait(v: float) -> Array:
	var s: Dictionary = SHAPE[species]
	if s.get("hop", false):
		return [GAITS[3], GAITS[3], 0.0]
	if v < float(s["run"]):
		return [GAITS[0], GAITS[1], smoothstep(float(s["trot"]) * 0.8, float(s["trot"]) * 1.15, v)]
	return [GAITS[1], GAITS[2], smoothstep(float(s["run"]), float(s["run"]) * 1.2, v)]


func _beast(delta: float) -> void:
	var v := absf(speed)
	var g := _gait(v)
	var a: Dictionary = g[0]
	var b: Dictionary = g[1]
	var gk: float = g[2]
	_mix = move_toward(_mix, 1.0 if v > 0.08 else 0.0, delta * 4.0)
	# passada: cresce com a velocidade e com o tamanho da perna
	var stride := _hip * clampf(1.15 + v / sqrt(9.8 * _hip) * 1.25, 1.2, 5.2)
	var T := clampf(stride / maxf(v, 0.15), 0.22, 1.7)
	if v > 0.02:
		_phase = fposmod(_phase + signf(speed) * delta / T, 1.0)
	var duty := lerpf(a["duty"], b["duty"], gk)
	var lift := lerpf(a["lift"], b["lift"], gk) * _hip * clampf(v / (0.8 * _hip + 0.2), 0.35, 1.0)
	var bob := lerpf(a["bob"], b["bob"], gk) * _hip * _mix
	var flex := lerpf(a["flex"], b["flex"], gk) * _mix * clampf(v / 4.0, 0.35, 1.0)
	var wave := TAU * (_phase - 0.28)
	var fast: bool = gk > 0.5 and b == GAITS[2] or a == GAITS[3]
	var up := (cos(wave) if fast else cos(TAU * 2.0 * _phase)) * bob
	# chao debaixo das maos e dos pes
	var ff := _floor(Vector3(0, 0, _r["FL_U"].z))
	var fh := _floor(Vector3(0, 0, _r["HL_U"].z))
	var ek := 1.0 - exp(-delta * 9.0) if delta > 0.0 else 1.0
	_slope = lerpf(_slope, atan2(fh - ff, _r["FL_U"].z - _r["HL_U"].z), ek)
	_drop = lerpf(_drop, (ff + fh) * 0.5, ek)
	var breath := sin(_t * TAU * (0.28 if v < 0.5 else 0.7)) * 0.006
	var low: float = _hip * (0.20 * _s["crouch"] + 0.05 * _s["threat"] + 0.045 * _mix * clampf(v / 5.0, 0.0, 1.0))
	var rock := sin(wave) * flex * 0.55
	var over := pow(smoothstep(0.12, 0.85, down), 1.4)
	var kneel := smoothstep(0.0, 0.35, down) * (1.0 - smoothstep(0.4, 0.8, down))
	var piv: Vector3 = _r["Root"]
	var turn := Basis.from_euler(Vector3(_slope + rock + kneel * 0.22 + _graze_a * BOW * _s["graze"] * (1.0 - over) - rear * 1.05 - flinch * 0.06, 0, -fall_side * over * 1.48 - turning * clampf(v / 9.0, 0.0, 0.25)))
	var y: float = piv.y + _drop + up - low - kneel * _hip * 0.3 - rear * _hip * 0.08 + strike * 0.0
	if down > 0.0:
		y = lerpf(y, _drop + float(SHAPE[species]["wide"]) * 0.98, over)
	var mid: float = (_r["FL_U"].z + _r["HL_U"].z) * 0.5
	var root := Transform3D(turn, Vector3(fall_side * over * _hip * 0.45, y, piv.z - mid) + turn * Vector3(0, 0, mid) + Vector3(0, 0, strike * _hip * 0.12))
	_g["Root"] = root
	_joint("Chest", Vector3(-rock * 1.7 - breath + crouch * 0.05 + rear * 0.15 + strike * 0.05, turning * 0.10, 0))
	# pescoco e cabeca
	var gz: float = _s["graze"] * (1.0 - over)
	var chew: float = sin(_t * 9.0) * 0.03 * gz + sin(_t * 0.9) * 0.10 * gz
	var na: float = _graze_a * (1.0 - BOW) * gz + chew - 0.22 * _s["alert"] + 0.30 * _s["threat"] + 0.15 * _s["crouch"] + rock * 0.9 - _slope * 0.5
	na += 0.10 * _mix * clampf(v / 6.0, 0.0, 1.0) + sin(TAU * 2.0 * _phase) * 0.03 * _mix + strike * 0.42 + rear * 0.65 + over * 0.25 + kneel * 0.2
	_joint("Neck", Vector3(na, _s["lx"] * 0.55 + turning * 0.12, -_s["lx"] * 0.1 + 0.25 * over * fall_side))
	_joint("Head", Vector3(-_graze_a * 0.38 * gz + 0.16 * _s["alert"] - 0.10 * _s["threat"] - strike * 0.55 + _s["ly"] + rear * 0.25 - na * 0.25 * (1.0 - gz), _s["lx"] * 0.5, 0))
	# orelhas: em pe no alerta, para tras na ameaca; um tremor de vez em quando
	var tic := maxf(sin(_t * 1.7) * sin(_t * 0.53) - 0.86, 0.0) * 6.0 * sin(_t * 40.0)
	var back: float = -0.75 * _s["threat"] - 0.55 * clampf(v / 6.0, 0.0, 1.0) * _mix + 0.15 * _s["alert"] - over * 0.3
	if species == "lebre":
		back = -1.05 * clampf(v / 5.0, 0.0, 1.0) * _mix - 0.45 * gz - 0.95 * _s["crouch"] + 0.12 * _s["alert"] - over * 0.6
	_joint("EarL", Vector3(back, 0, -0.12 * _s["alert"] * 0.0 + tic * 0.3 + (1.0 - _s["alert"]) * 0.10 * -1.0))
	_joint("EarR", Vector3(back, 0, (1.0 - _s["alert"]) * 0.10))
	# rabo
	_wag = lerpf(_wag, clampf(v / 5.0, 0.0, 1.0) * _mix, ek)
	var sway := sin(_t * 1.6) * 0.12 * (1.0 - _wag) + sin(TAU * _phase) * 0.10 * _wag
	var hold: float = 0.55 * _wag + 0.12 * _s["alert"] - 0.25 * _s["crouch"]
	if species == "corco" or species == "lebre":
		hold = 0.5 * _wag
	elif species == "javali":
		hold = 1.5 * _wag + 0.6 * _s["threat"]
	_joint("Tail1", Vector3(hold * 0.6, sway, 0))
	_joint("Tail2", Vector3(hold * 0.5 - 0.1 * sin(TAU * _phase * 2.0) * _wag, sway * 1.3, 0))
	# patas
	for i in 4:
		var l := _legs[i]
		var hip: Vector3 = (_g[_par[l["n"] + "_U"]] as Transform3D) * ((l["a"] as Vector3) - (_r[_par[l["n"] + "_U"]] as Vector3))
		if down > 0.0:
			_limp(l, hip, over, kneel)
			continue
		var at := lerpf(a["at"][i], b["at"][i], gk)
		var p := fposmod(_phase - at, 1.0)
		var reach := v * T * duty * 0.5 * signf(speed)
		var off := Vector3.ZERO
		var roll := 0.0
		var ground := p < duty
		if ground:
			off.z = lerpf(reach, -reach, p / duty)
			roll = smoothstep(0.7, 1.0, p / duty) * 0.35
		else:
			var u := (p - duty) / (1.0 - duty)
			off.z = lerpf(-reach, reach, smoothstep(0.0, 1.0, u))
			off.y = sin(PI * u) * lift
			roll = 0.35 * (1.0 - u) + sin(PI * u) * (0.85 if l["fore"] else 0.55)
		if ground and not _was[i] and v > 0.3 and delta > 0.0:
			stepped.emit(global_transform * ((l["tip"] as Vector3) + off))
		_was[i] = ground
		off *= _mix
		roll *= _mix
		var tip: Vector3 = l["tip"] + off
		tip.y += _floor(tip)
		if l["fore"] and rear > 0.0:
			tip = tip.lerp(hip + Vector3((l["a"] as Vector3).x * 0.3, -_hip * 0.42, _hip * 0.42), rear)
			roll = lerpf(roll, 0.9, rear)
		if l["n"] == "FR" and paw > 0.0:
			tip += Vector3(0, 0.30, 0.42) * _hip * paw
			roll += 0.5 * paw
		_leg(l, hip, tip, roll)


## Resolve a perna: a canela gira em volta da ponta do pe; o resto e dois ossos.
func _leg(l: Dictionary, hip: Vector3, tip: Vector3, roll: float) -> void:
	var n: String = l["n"]
	var rest_f: Vector3 = (l["tip"] as Vector3) - (l["c"] as Vector3)
	var sole := Basis(Vector3.RIGHT, roll)
	var ankle := tip - sole * rest_f
	var d := ankle - hip
	var la: float = l["la"]
	var lb: float = l["lb"]
	var far := (la + lb) * 0.995
	var L := clampf(d.length(), absf(la - lb) + 0.01, 99.0)
	if L > far:  # nao alcanca: a canela cede
		ankle = hip + d.normalized() * far
		d = ankle - hip
		L = far
	var u := d / L
	var x := (la * la + L * L - lb * lb) / (2.0 * L)
	var h := sqrt(maxf(la * la - x * x, 0.0))
	var side := Vector3.RIGHT.cross(u).normalized() * -float(l["bend"])
	var knee := hip + u * x + side * h
	_aim(n + "_U", hip, (l["b"] as Vector3) - (l["a"] as Vector3), knee - hip)
	_aim(n + "_L", knee, (l["c"] as Vector3) - (l["b"] as Vector3), ankle - knee)
	_aim(n + "_F", ankle, rest_f, tip - ankle)


func _limp(l: Dictionary, hip: Vector3, over: float, kneel: float) -> void:
	var stand: Vector3 = l["tip"]
	stand.y += _floor(stand)
	var root: Transform3D = _g[_par[l["n"] + "_U"]]
	var lie := root * ((l["tip"] as Vector3) + Vector3(0, _hip * 0.16, _hip * (0.16 if l["fore"] else -0.12)) - (_r[_par[l["n"] + "_U"]] as Vector3))
	lie.y = maxf(lie.y, _drop + _hip * 0.045)
	_leg(l, hip, stand.lerp(lie, over), kneel * 0.8 + over * 0.45)


# ------------------------------------------------------------------ perdiz

func _bird(delta: float) -> void:
	var f: float = _s["fly"]
	var v := absf(speed)
	if v > 0.02:
		_phase = fposmod(_phase + delta * clampf(v * 5.0, 1.2, 6.5), 1.0)
	_mix = move_toward(_mix, 1.0 if v > 0.05 else 0.0, delta * 5.0)
	var walk := _mix * (1.0 - f)
	var gz: float = _s["graze"] * (1.0 - f)
	var peck := maxf(sin(_t * 7.0), 0.0) * gz * 0.25
	var over := smoothstep(0.0, 0.7, down)
	var beat := _t * TAU * 11.0
	var flap := sin(beat)
	_drop = _floor(Vector3.ZERO) if f < 0.5 else 0.0
	var turn := Basis.from_euler(Vector3(0.35 * gz - 0.18 * _s["alert"] - 0.30 * f + 0.25 * _s["crouch"], 0, fall_side * over * 1.7 - turning * 0.25 * f))
	_g["Root"] = Transform3D(turn, Vector3(0, lerpf(_r["Root"].y - 0.045 * _s["crouch"], 0.07, over) + _drop - flap * 0.012 * f + absf(sin(TAU * _phase)) * 0.006 * walk, 0))
	var nod := (fposmod(_phase * 2.0, 1.0) - 0.5) * 0.35 * walk
	_joint("Neck", Vector3(1.15 * gz + peck - 0.25 * _s["alert"] + nod + 0.9 * f + over * 0.7 + 0.5 * _s["crouch"], _s["lx"] * 0.5, 0))
	_joint("Head", Vector3(-0.3 * gz - nod - 0.6 * f, _s["lx"] * 0.6, 0))
	_joint("Tail1", Vector3(0.25 * f - 0.1 * over, 0, 0))
	for s: float in [1.0, -1.0]:
		var c := "L" if s > 0.0 else "R"
		var shut := 1.0 - f
		# fechada: o braco encolhe e as penas longas viram para tras, no flanco; aberta: bate
		_joint_b("Wing" + c, Basis(Vector3.BACK, s * (flap * 0.85 * f + 0.15 * f - 1.02 * shut + over * 0.35)) * Basis(Vector3.UP, s * -0.10 * shut))
		skeleton.set_bone_pose_scale(_i["Wing" + c], Vector3(lerpf(0.34, 1.0, f), 1, lerpf(0.92, 1.0, f)))
		_joint_b("Tip" + c, Basis(Vector3.UP, s * 1.22 * shut) * Basis(Vector3.BACK, s * sin(beat - 0.9) * 0.45 * f))
		var p := _phase + (0.0 if s > 0.0 else 0.5)
		var sw := sin(TAU * p) * 0.6 * walk
		_joint("H%s_U" % c, Vector3(-sw + 1.15 * f + 0.5 * _s["crouch"] + over * 0.9, 0, 0))
		_joint("H%s_L" % c, Vector3(maxf(cos(TAU * p), 0.0) * 0.9 * walk - 0.5 * f - 0.4 * _s["crouch"], 0, 0))


# ------------------------------------------------------------------ vibora

func _snake(delta: float) -> void:
	_phase += delta * speed * 2.6
	var c: float = _s["coil"] * (1.0 - smoothstep(0.0, 0.8, down) * 0.35)
	_drop = _floor(Vector3.ZERO)
	var lunge := sin(PI * clampf(strike, 0.0, 1.0))
	var belly := smoothstep(0.2, 1.0, down)
	var rise: float = (0.10 + 0.05 * _s["alert"]) * c * (1.0 - belly)
	var head := Vector3(0, 0.028 + _drop + rise, 0.0 + lunge * 0.34)
	var pitch: float = -0.55 * c * (1.0 - lunge) * (1.0 - belly) + 0.05 * lunge
	_g["Root"] = Transform3D(Basis.from_euler(Vector3(pitch, sin(_phase) * 0.35 * (1.0 - c), belly * PI * fall_side)), head)
	_joint("Head", Vector3(0.55 * c * (1.0 - lunge) * (1.0 - belly) + threat * sin(_t * 3.0) * 0.05, _s["lx"] * 0.8, 0))
	var y := head.y
	for i in range(1, 16):
		var n := "S%d" % i
		var pn: String = _par[n]
		var pt: Transform3D = _g[pn]
		var off: Vector3 = _r[n] - _r[pn]
		var org := pt * off
		# anda em S; enrolada, cada volta fica por fora da anterior
		var s_yaw := cos(_phase - i * 0.62) * 0.36
		var c_yaw := lerpf(0.98, 0.40, clampf((i - 2) / 9.0, 0.0, 1.0)) if i > 2 else 0.25
		var yaw := lerpf(s_yaw, c_yaw, c * (1.0 - lunge * (0.55 if i < 7 else 0.1)))
		var fwd := pt.basis * Vector3(0, 0, -1)
		var flat := atan2(-fwd.x, -fwd.z) + yaw
		var want := _drop + 0.028 + (0.030 * c if i < 6 else 0.0)
		var fall := -clampf((org.y - want) / 0.0575 * 0.7, -0.9, 0.9)
		_g[n] = Transform3D(Basis(Vector3.UP, flat) * Basis(Vector3.RIGHT, fall) * Basis(Vector3.BACK, belly * PI * fall_side), org)
	y = 0.0


# ------------------------------------------------------------------ ossos

func _joint(n: String, e: Vector3) -> void:
	_joint_b(n, Basis.from_euler(e))


func _joint_b(n: String, b: Basis) -> void:
	var p: Transform3D = _g[_par[n]]
	_g[n] = Transform3D(p.basis * b, p * ((_r[n] as Vector3) - (_r[_par[n]] as Vector3)))


func _aim(n: String, at: Vector3, rest: Vector3, now: Vector3) -> void:
	_g[n] = Transform3D(Basis(Quaternion(rest.normalized(), now.normalized())), at)


func _apply() -> void:
	for n: String in _g:
		var g: Transform3D = _g[n]
		var i: int = _i[n]
		var p: String = _par[n]
		if p == "":
			skeleton.set_bone_pose_position(i, g.origin)
			skeleton.set_bone_pose_rotation(i, g.basis.get_rotation_quaternion())
		else:
			skeleton.set_bone_pose_rotation(i, ((_g[p] as Transform3D).basis.inverse() * g.basis).get_rotation_quaternion())


## Lugar de um osso no mundo.
func at(n: String) -> Vector3:
	return global_transform * ((_g[n] as Transform3D).origin if _g.has(n) else (_r[n] as Vector3))
