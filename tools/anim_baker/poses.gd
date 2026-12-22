extends SceneTree
## Animacoes feitas pose a pose (nao existem na UAL), gravadas junto das outras:
##   Pranteadora: Choro (loop), Susto, Corrida, Garra
##   Samurai: Recolher (chao), Recolher_Bau
## Uso: godot --headless -s res://tools/anim_baker/poses.gd
## Rodar depois de bake.sh / bake_enemies.sh (que refazem os .res do zero).

const FPS := 30.0
const FINGERS := ["Index", "Middle", "Ring", "Little"]

var sk: Skeleton3D
var ap: AnimationPlayer
var lib: AnimationLibrary


func _initialize() -> void:
	run()


func run() -> void:
	await process_frame
	_open("res://assets/characters/enemies/pranteadora/pranteadora.glb", "res://assets/animations/enemy_pranteadora.res")
	_ghost()
	_save("res://assets/animations/enemy_pranteadora.res")
	_open("res://assets/characters/samurai/samurai.glb", "res://assets/animations/samurai_ual.res")
	_pick("Recolher", 1.2, 0.5, Vector3(-0.1, 0.13, 0.5), true)
	_pick("Recolher_Bau", 1.3, 0.55, Vector3(-0.06, 0.34, 0.62), false)
	_save("res://assets/animations/samurai_ual.res")
	quit()


func _open(model: String, anims: String) -> void:
	var m: Node3D = load(model).instantiate()
	root.add_child(m)
	sk = m.find_children("*", "Skeleton3D", true, false)[0]
	ap = AnimationPlayer.new()
	m.add_child(ap)
	ap.root_node = NodePath("..")
	lib = load(anims)
	ap.add_animation_library("", lib)


func _save(path: String) -> void:
	print(path, " ", lib.get_animation_list().size(), " err=", ResourceSaver.save(lib, path, ResourceSaver.FLAG_COMPRESS))


# ------------------------------------------------------------------ poses

## Pose = {"hip": posicao, "rot": {osso: rotacao local}}
func base(an: String, t: float) -> void:
	sk.reset_bone_poses()
	ap.play(an, 0.0)
	ap.seek(t, true)
	ap.stop(true)


func grab() -> Dictionary:
	var rot := {}
	for i in sk.get_bone_count():
		rot[sk.get_bone_name(i)] = sk.get_bone_pose_rotation(i)
	return {"hip": sk.get_bone_pose_position(b("Hips")), "rot": rot}


func put(p: Dictionary) -> void:
	for n: String in p["rot"]:
		sk.set_bone_pose_rotation(b(n), p["rot"][n])
	sk.set_bone_pose_position(b("Hips"), p["hip"])


func mix(p: Dictionary, q: Dictionary, k: float) -> Dictionary:
	var rot := {}
	for n: String in p["rot"]:
		rot[n] = (p["rot"][n] as Quaternion).slerp(q["rot"][n], k)
	return {"hip": (p["hip"] as Vector3).lerp(q["hip"], k), "rot": rot}


func b(n: String) -> int:
	return sk.find_bone(n)


func at(n: String) -> Vector3:
	return sk.get_bone_global_pose(b(n)).origin


func hip(p: Vector3) -> void:
	sk.set_bone_pose_position(b("Hips"), p)


## Gira o osso (eixo no espaco do modelo), levando os filhos junto.
func turn(n: String, axis: Vector3, deg: float) -> void:
	_rotate(n, Basis(axis.normalized(), deg_to_rad(deg)))


func _rotate(n: String, r: Basis) -> void:
	var i := b(n)
	var par := sk.get_bone_parent(i)
	var pb := sk.get_bone_global_pose(par).basis.orthonormalized() if par >= 0 else Basis.IDENTITY
	var g := r * sk.get_bone_global_pose(i).basis.orthonormalized()
	sk.set_bone_pose_rotation(i, (pb.inverse() * g).get_rotation_quaternion())


## Vira o osso para que o filho fique nessa direcao.
func aim(n: String, child: String, dir: Vector3) -> void:
	_rotate(n, Basis(Quaternion((at(child) - at(n)).normalized(), dir.normalized())))


## Dois ossos ate o alvo, com o cotovelo/joelho virado para pole.
func reach(a: String, m: String, e: String, goal: Vector3, pole: Vector3) -> void:
	var l1 := at(a).distance_to(at(m))
	var l2 := at(m).distance_to(at(e))
	var d := goal - at(a)
	var len := clampf(d.length(), 0.05, (l1 + l2) * 0.995)
	d = d.normalized()
	var side := (pole - d * pole.dot(d)).normalized()
	var c := clampf((l1 * l1 + len * len - l2 * l2) / (2.0 * l1 * len), -1.0, 1.0)
	aim(a, m, d * c + side * sqrt(1.0 - c * c))
	aim(m, e, at(a) + d * len - at(m))


## Gira a mao para a palma olhar para esse lado (a palma e +Z do osso).
func palm(s: String, dir: Vector3) -> void:
	var i := b(s + "Hand")
	var g := sk.get_bone_global_pose(i).basis.orthonormalized()
	var y := g.y
	var want := (dir - y * dir.dot(y)).normalized()
	_rotate(s + "Hand", Basis(Quaternion(g.z, want)))


## Dedos: 0 = esticados, 1 = fechados (na pose atual do repouso).
func fingers(s: String, curl: float, spread := 0.0) -> void:
	for f in FINGERS.size():
		for seg: String in ["Proximal", "Intermediate", "Distal"]:
			var i := b(s + FINGERS[f] + seg)
			if i < 0:
				continue
			var q := sk.get_bone_rest(i).basis.get_rotation_quaternion()
			var x := Quaternion(Vector3.RIGHT, curl * (1.0 if seg == "Proximal" else 1.3))
			var z := Quaternion(Vector3.BACK, spread * (f - 1.5) * 0.12) if seg == "Proximal" else Quaternion.IDENTITY
			sk.set_bone_pose_rotation(i, q * z * x)


## Pe atravessando o chao: sobe o quadril o necessario.
func _floor() -> void:
	var up := 0.0
	for s: String in ["Left", "Right"]:
		up = maxf(up, maxf(0.055 - at(s + "Foot").y, 0.02 - at(s + "Toes").y))
	if up > 0.0:
		hip(sk.get_bone_pose_position(b("Hips")) + Vector3.UP * up)


## Grava a animacao chamando pose(t) em cada quadro.
func record(name: String, length: float, pose: Callable) -> void:
	var a := Animation.new()
	a.length = length
	var tr := {}
	for i in sk.get_bone_count():
		var t := a.add_track(Animation.TYPE_ROTATION_3D)
		a.track_set_path(t, NodePath("%GeneralSkeleton:" + sk.get_bone_name(i)))
		tr[i] = t
	var h := a.add_track(Animation.TYPE_POSITION_3D)
	a.track_set_path(h, NodePath("%GeneralSkeleton:Hips"))
	for f in int(round(length * FPS)) + 1:
		var t := minf(f / FPS, length)
		pose.call(t)
		_floor()
		for i: int in tr:
			a.rotation_track_insert_key(tr[i], t, sk.get_bone_pose_rotation(i))
		a.position_track_insert_key(h, t, sk.get_bone_pose_position(b("Hips")))
	if lib.has_animation(name):
		lib.remove_animation(name)
	lib.add_animation(name, a)


static func ease_io(k: float) -> float:
	k = clampf(k, 0.0, 1.0)
	return k * k * (3.0 - 2.0 * k)


static func part(t: float, a: float, z: float) -> float:
	return ease_io((t - a) / (z - a))


# ------------------------------------------------------------------ Pranteadora

## Sentada nos calcanhares, curvada, o rosto nas maos. sob = soluco 0..1
func _kneel(breath: float, sob: float, sway: float) -> void:
	base("Idle", 0.0)
	hip(Vector3(0, 0.31 + breath * 0.008, -0.2))
	turn("Hips", Vector3.RIGHT, 14.0 + breath * 1.5)
	for s: String in ["Left", "Right"]:
		var x := 1.0 if s == "Left" else -1.0
		var foot := Vector3(x * 0.08, 0.06, -0.19)
		reach(s + "UpperLeg", s + "LowerLeg", s + "Foot", foot, Vector3(x * 0.3, 0.0, 1))
		aim(s + "Foot", s + "Toes", Vector3(-x * 0.1, -0.16, -1))
	turn("Spine", Vector3.RIGHT, 15.0 + sob * 3.0)
	turn("Chest", Vector3.RIGHT, 14.0 + sob * 4.0)
	turn("UpperChest", Vector3.RIGHT, 10.0 - breath * 3.0 + sob * 4.0)
	turn("UpperChest", Vector3.BACK, sway * 2.0)
	turn("Neck", Vector3.RIGHT, 4.0 + sob * 3.0)
	turn("Head", Vector3.RIGHT, 8.0 + sob * 5.0)
	turn("Head", Vector3.BACK, sway * 5.0)
	for s: String in ["Left", "Right"]:  # ombros sobem no soluco
		var x := 1.0 if s == "Left" else -1.0
		turn(s + "Shoulder", Vector3(0, 0, 1), x * (6.0 + sob * 9.0))
	var hd := sk.get_bone_global_pose(b("Head"))
	var face := hd.origin + hd.basis.orthonormalized() * Vector3(0, 0.02, 0.17)
	var up := hd.basis.orthonormalized().y
	var back := hd.basis.orthonormalized().z
	for s: String in ["Left", "Right"]:
		var x := 1.0 if s == "Left" else -1.0
		reach(s + "UpperArm", s + "LowerArm", s + "Hand", face - up * 0.07 + Vector3(x * 0.06, 0, 0), Vector3(x * 0.55, -1, 0.1))
		aim(s + "Hand", s + "MiddleProximal", up + Vector3(-x * 0.22, 0, 0) - back * 0.12)
		palm(s, -back)
		fingers(s, 0.18)


## Grito na cara: em pe, inclinada para a frente, garras abertas dos lados.
func _shriek(t: float) -> void:
	base("Zombie_Idle", 0.0)
	var jit := sin(t * 71.0) * 0.6 + sin(t * 113.0) * 0.4
	hip(Vector3(0, 0.86, 0.06))
	for s: String in ["Left", "Right"]:
		var x := 1.0 if s == "Left" else -1.0
		reach(s + "UpperLeg", s + "LowerLeg", s + "Foot", Vector3(x * 0.2, 0.09, 0.22 if s == "Left" else -0.2), Vector3(x * 0.25, 0, 1))
		aim(s + "Foot", s + "Toes", Vector3(x * 0.25, -0.45, 1))
	turn("Hips", Vector3.RIGHT, 6.0)
	turn("Spine", Vector3.RIGHT, 12.0)
	turn("Chest", Vector3.RIGHT, 12.0 + jit * 1.2)
	var neck := sk.get_bone_global_pose(b("Neck")).basis.orthonormalized()
	# cabeca erguida e esticada para o rosto do jogador, tremendo e torta
	aim("Neck", "Head", Vector3(0.0, 0.62, 0.8))
	var hb := sk.get_bone_global_pose(b("Head")).basis.orthonormalized()
	_rotate("Head", Basis(Quaternion(hb.z, Vector3(jit * 0.03, -0.02, 1).normalized())))
	turn("Head", Vector3.BACK, 13.0 + jit * 4.0)
	turn("Head", Vector3.UP, jit * 2.5)
	for s: String in ["Left", "Right"]:
		var x := 1.0 if s == "Left" else -1.0
		turn(s + "Shoulder", Vector3.BACK, x * 14.0)
		var up := 0.12 if s == "Left" else -0.05
		reach(s + "UpperArm", s + "LowerArm", s + "Hand", at(s + "UpperArm") + Vector3(x * 0.36, up + jit * 0.012, 0.30), Vector3(x, -0.5, -0.7))
		aim(s + "Hand", s + "MiddleProximal", Vector3(-x * 0.25, 0.55, 0.8))
		palm(s, Vector3(-x * 0.3, -0.4, 1))
		fingers(s, 0.42, 1.0)


func _ghost() -> void:
	# --- Choro: 4,8 s; dois acessos de soluco e a respiracao entre eles
	var cry := func(t: float) -> void:
		var w := TAU / 4.8
		var gate := pow(maxf(0.0, sin(w * t * 2.0)), 0.6) * (0.65 + 0.35 * sin(w * t))
		var sob := maxf(0.0, sin(w * t * 14.0)) * gate
		_kneel(sin(w * t * 2.0 + 1.0), sob, sin(w * t))
	record("Choro", 4.8, cry)
	# --- Susto: o choro para, a cabeca ergue, levanta de uma vez e grita.
	# (o giro de 180 graus e feito pelo jogo, entre 0,16 e 0,40 s)
	_kneel(0.0, 0.0, 0.0)
	var k0 := grab()
	put(k0)
	turn("Neck", Vector3.RIGHT, -22.0)
	turn("Head", Vector3.RIGHT, -26.0)
	for s: String in ["Left", "Right"]:
		var x := 1.0 if s == "Left" else -1.0
		reach(s + "UpperArm", s + "LowerArm", s + "Hand", Vector3(x * 0.2, 0.42, 0.42), Vector3(x, -0.6, -0.4))
		fingers(s, 0.4, 0.6)
	var k1 := grab()
	base("Zombie_Scratch", 0.4)
	hip(sk.get_bone_pose_position(b("Hips")) + Vector3(0, -0.14, 0))
	turn("Spine", Vector3.UP, 26.0)  # o corpo torce antes do rosto chegar
	turn("Chest", Vector3.UP, 20.0)
	turn("Head", Vector3.UP, 26.0)
	var k2 := grab()
	var scare := func(t: float) -> void:
		if t < 0.16:
			put(mix(k0, k1, part(t, 0.0, 0.14)))
		elif t < 0.3:
			put(mix(k1, k2, part(t, 0.16, 0.3)))
		else:
			_shriek(t)
			var k3 := grab()
			put(mix(k2, k3, part(t, 0.29, 0.4)))
			# da o bote com a cara e so depois assenta
			var pop := maxf(0.0, 1.0 - absf(t - 0.44) / 0.12)
			hip(sk.get_bone_pose_position(b("Hips")) + Vector3(0, 0, 0.1 * pop))
	record("Susto", 1.3, scare)
	# --- Corrida: pernas do Sprint, bracos esticados para agarrar, cara erguida
	var run := func(t: float) -> void:
		base("Sprint", fmod(t, 0.6666))
		var w := TAU * t / 0.6666
		turn("Spine", Vector3.RIGHT, 8.0)
		var hb := sk.get_bone_global_pose(b("Head")).basis.orthonormalized()
		_rotate("Head", Basis(Quaternion(hb.z, Vector3(sin(w) * 0.08, 0.02, 1).normalized())))
		turn("Head", Vector3.BACK, 9.0 + sin(w) * 7.0)
		for s: String in ["Left", "Right"]:
			var x := 1.0 if s == "Left" else -1.0
			var sw := sin(w + (0.0 if x > 0 else PI))
			reach(s + "UpperArm", s + "LowerArm", s + "Hand", at(s + "UpperArm") + Vector3(-x * 0.03, -0.03 + sw * 0.1, 0.44 + sw * 0.06), Vector3(x, -0.7, 0))
			aim(s + "Hand", s + "MiddleProximal", Vector3(-x * 0.1, 0.25, 1))
			palm(s, Vector3(-x * 0.2, -1, 0.3))
			fingers(s, 0.4, 1.0)
	record("Corrida", 0.6667, run)
	# --- Garra: dois golpes de unha, direita e esquerda (o corte passa em 0,30 e 0,62)
	var poses: Array = []
	for i in 5:
		# 0 guarda, 1 arma a direita, 2 direita passou, 3 arma a esquerda, 4 esquerda passou
		base("Zombie_Idle", 0.0)
		hip(Vector3(0, 0.88, 0.02 + 0.06 * (i % 2)))
		var tw: float = [0.0, -34.0, 34.0, 38.0, -34.0][i]
		var lead := i >= 2 and i <= 3
		for s: String in ["Left", "Right"]:
			var x := 1.0 if s == "Left" else -1.0
			var front := (s == "Right") if lead else (s == "Left")
			reach(s + "UpperLeg", s + "LowerLeg", s + "Foot", Vector3(x * 0.16, 0.09, 0.24 if front else -0.24), Vector3(x * 0.2, 0, 1))
			aim(s + "Foot", s + "Toes", Vector3(x * 0.2, -0.45, 1))
		turn("Spine", Vector3.RIGHT, 12.0)
		turn("Spine", Vector3.UP, tw * 0.45)
		turn("Chest", Vector3.UP, tw * 0.55)
		var hb := sk.get_bone_global_pose(b("Head")).basis.orthonormalized()
		_rotate("Head", Basis(Quaternion(hb.z, Vector3(0, 0, 1))))
		turn("Head", Vector3.BACK, [6.0, 14.0, -8.0, -14.0, 8.0][i])
		for s: String in ["Left", "Right"]:
			var x := 1.0 if s == "Left" else -1.0
			var goal := Vector3(x * 0.26, 1.18, 0.34)
			if i == 1 and s == "Right":
				goal = Vector3(-0.42, 1.78, -0.05)
			elif i == 2 and s == "Right":
				goal = Vector3(0.22, 1.0, 0.52)
			elif i == 3 and s == "Left":
				goal = Vector3(0.42, 1.78, -0.05)
			elif i == 4 and s == "Left":
				goal = Vector3(-0.22, 1.0, 0.52)
			reach(s + "UpperArm", s + "LowerArm", s + "Hand", goal, Vector3(x, -0.4, -0.3))
			aim(s + "Hand", s + "MiddleProximal", Vector3(-x * 0.2, 0.2, 1))
			palm(s, Vector3(-x * 0.4, -1, 0.2))
			fingers(s, 0.5, 1.0)
		poses.append(grab())
	var keys := [[0.0, 0], [0.2, 1], [0.34, 2], [0.5, 3], [0.64, 4], [0.95, 0]]
	var claw := func(t: float) -> void:
		for i in keys.size() - 1:
			if t <= keys[i + 1][0] + 0.001:
				var k: float = (t - keys[i][0]) / (keys[i + 1][0] - keys[i][0])
				put(mix(poses[keys[i][1]], poses[keys[i + 1][1]], ease_io(k)))
				return
	record("Garra", 0.95, claw)
	# parada: a respiracao de zumbi serve de guarda (o jogo pede "Sword_Idle")
	lib.remove_animation("Sword_Idle")
	lib.add_animation("Sword_Idle", (lib.get_animation("Zombie_Idle") as Animation).duplicate())


# ------------------------------------------------------------------ Samurai

## Abaixa, pega com a mao direita (em touch s), guarda no cinto e levanta.
func _pick(name: String, length: float, touch: float, spot: Vector3, knee: bool) -> void:
	base("Idle", 0.0)
	var stand := grab()
	if knee:
		base("Fixing_Kneeling", 1.2)
		turn("Spine", Vector3.RIGHT, 14.0)
	else:
		base("Farm_Harvest", 0.75)
		turn("Spine", Vector3.RIGHT, 6.0)
	turn("Chest", Vector3.UP, 10.0)  # o ombro direito vai junto
	var rest := at("LeftLowerLeg") + Vector3(0.02, 0.1, 0.06)
	reach("LeftUpperArm", "LeftLowerArm", "LeftHand", rest, Vector3(1, -0.2, -0.2))
	fingers("Left", 0.25)
	reach("RightUpperArm", "RightLowerArm", "RightHand", spot + Vector3(0, 0.12, -0.12), Vector3(-1, 0.1, -0.3))
	aim("RightHand", "RightMiddleProximal", Vector3(0.05, -0.75, 0.6))
	palm("Right", Vector3(0.2, -0.6, -0.8))
	fingers("Right", 0.15, 0.4)
	var open := grab()
	fingers("Right", 0.95)
	var shut := grab()
	put(mix(open, stand, 0.35))
	reach("RightUpperArm", "RightLowerArm", "RightHand", at("Hips") + Vector3(-0.1, 0.16, 0.26), Vector3(-1, -0.2, -0.4))
	aim("RightHand", "RightMiddleProximal", Vector3(0.9, -0.1, 0.1))
	palm("Right", Vector3(0, 0, -1))
	fingers("Right", 0.95)
	var belt := grab()
	record(name, length, func(t: float) -> void:
		if t < touch - 0.08:
			put(mix(stand, open, part(t, 0.0, touch - 0.08)))
		elif t < touch + 0.06:
			put(mix(open, shut, part(t, touch - 0.08, touch + 0.04)))
		elif t < length - 0.32:
			put(mix(shut, belt, part(t, touch + 0.06, length - 0.32)))
		else:
			put(mix(belt, stand, part(t, length - 0.32, length))))
