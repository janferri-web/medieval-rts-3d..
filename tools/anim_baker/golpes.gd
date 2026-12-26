extends SceneTree
## Passa golpes de maos vazias do Conselheiro para o corpo do samurai e faz as
## versoes espelhadas. Grava res://assets/animations/golpes.res.
## Uso (na raiz do jogo): godot --headless -s "$PWD/tools/anim_baker/golpes.gd"

const FPS := 30.0
const FROM_BOSS := ["Chapa", "Furacao", "Socos", "Esquiva", "Ginga"]
## nome novo -> [animacao, de quem]
const MIRROR := {"Chapa_D": ["Chapa", "boss"], "Furacao_D": ["Furacao", "boss"], "Gancho_E": ["Melee_Hook", "sam"], "Cruzado_E": ["Punch_Cross", "sam"], "Jab_D": ["Punch_Jab", "sam"]}


class Body:
	var root: Node3D
	var sk: Skeleton3D
	var pl: AnimationPlayer

	func _init(tree: SceneTree, glb: String, lib: String) -> void:
		root = load(glb).instantiate()
		tree.root.add_child(root)
		sk = root.find_children("*", "Skeleton3D", true, false)[0]
		pl = AnimationPlayer.new()
		root.add_child(pl)
		pl.root_node = NodePath("..")
		pl.add_animation_library("", load(lib))

	func at(an: String, t: float) -> void:
		sk.reset_bone_poses()
		pl.play(an, 0.0)
		pl.seek(t, true)

	func g(i: int) -> Quaternion:
		return sk.get_bone_global_pose(i).basis.orthonormalized().get_rotation_quaternion()

	func r(i: int) -> Quaternion:
		return sk.get_bone_global_rest(i).basis.orthonormalized().get_rotation_quaternion()


## Golpes feitos por poses. De cada pose: t (s); hip = quanto o quadril sai do
## lugar; turn = giro dele (graus: x frente, y esquerda, z lado); twist = giro do
## peito em relacao ao quadril; bend = peito para a frente; rf/lf = pe (no chao
## fica no lugar da base); rh/lh = mao, a partir do meio do peito; toe = ponta do pe.
## Frente = +Z, esquerda dele = +X. O que falta fica como na pose anterior.
const GUARD := {"rh": Vector3(-0.13, 0.12, 0.24), "lh": Vector3(0.1, 0.1, 0.34)}
const KEYED := {
	"Chute_Frente": [
		{"t": 0.0, "hip": Vector3.ZERO, "turn": Vector3.ZERO, "twist": 0.0, "bend": 4.0},
		{"t": 0.13, "hip": Vector3(0.05, 0.03, 0.12), "turn": Vector3(-8, 14, 0), "twist": -8.0, "bend": 8.0, "rf": Vector3(-0.1, 0.62, 0.2), "toe": -25.0, "rk": Vector3(0, 0.3, 1)},
		{"t": 0.24, "hip": Vector3(0.05, 0.05, 0.2), "turn": Vector3(-22, 26, 0), "twist": -18.0, "bend": 14.0, "rf": Vector3(-0.03, 1.08, 1.02), "toe": 5.0, "rh": Vector3(-0.3, -0.12, 0.05)},
		{"t": 0.31, "hip": Vector3(0.05, 0.05, 0.21), "turn": Vector3(-23, 27, 0), "rf": Vector3(-0.03, 1.09, 1.04)},
		{"t": 0.43, "hip": Vector3(0.04, 0.03, 0.12), "turn": Vector3(-8, 14, 0), "twist": -6.0, "bend": 8.0, "rf": Vector3(-0.1, 0.62, 0.3), "toe": -20.0, "rh": Vector3(-0.13, 0.12, 0.24)},
		{"t": 0.62, "hip": Vector3.ZERO, "turn": Vector3.ZERO, "twist": 0.0, "bend": 4.0, "rf": null, "toe": 0.0}],
	"Joelhada": [
		{"t": 0.0, "hip": Vector3.ZERO, "turn": Vector3.ZERO, "twist": 0.0, "bend": 4.0},
		{"t": 0.1, "hip": Vector3(0, -0.03, 0.02), "turn": Vector3(4, -8, 0), "bend": 8.0, "rh": Vector3(-0.1, 0.12, 0.46), "lh": Vector3(0.1, 0.12, 0.46)},
		{"t": 0.24, "hip": Vector3(0.04, 0.07, 0.26), "turn": Vector3(-26, 22, 0), "twist": -12.0, "bend": 20.0, "rf": Vector3(-0.09, 0.8, 0.36), "toe": -45.0, "rk": Vector3(0.1, 0.9, 1), "rh": Vector3(-0.14, -0.22, 0.24), "lh": Vector3(0.14, -0.22, 0.24)},
		{"t": 0.32, "hip": Vector3(0.04, 0.07, 0.27), "rf": Vector3(-0.09, 0.82, 0.37)},
		{"t": 0.52, "hip": Vector3.ZERO, "turn": Vector3.ZERO, "twist": 0.0, "bend": 4.0, "rf": null, "toe": 0.0, "rk": Vector3(0, 0.3, 1), "rh": Vector3(-0.13, 0.12, 0.24), "lh": Vector3(0.1, 0.1, 0.34)}],
	"Gancho_Alto": [
		{"t": 0.0, "hip": Vector3.ZERO, "turn": Vector3.ZERO, "twist": 0.0, "bend": 4.0},
		{"t": 0.14, "hip": Vector3(-0.03, -0.17, 0.02), "turn": Vector3(6, -24, -6), "twist": -20.0, "bend": 16.0, "rh": Vector3(-0.24, -0.38, 0.1)},
		{"t": 0.26, "hip": Vector3(0.02, 0.04, 0.12), "turn": Vector3(-6, 34, 4), "twist": 24.0, "bend": -8.0, "rh": Vector3(-0.02, 0.36, 0.44)},
		{"t": 0.36, "hip": Vector3(0.02, 0.06, 0.12), "turn": Vector3(-8, 38, 4), "twist": 28.0, "bend": -10.0, "rh": Vector3(0.0, 0.46, 0.36)},
		{"t": 0.6, "hip": Vector3.ZERO, "turn": Vector3.ZERO, "twist": 0.0, "bend": 4.0, "rh": Vector3(-0.13, 0.12, 0.24)}],
	"Meia_Lua": [  # a perna sobe por fora e varre de um lado ao outro
		{"t": 0.0, "hip": Vector3.ZERO, "turn": Vector3.ZERO, "twist": 0.0, "bend": 4.0},
		{"t": 0.14, "hip": Vector3(0.06, 0.0, 0.1), "turn": Vector3(-6, -14, 4), "twist": 10.0, "rf": Vector3(-0.52, 0.5, 0.05), "toe": 10.0, "rk": Vector3(-0.6, 0.4, 1), "rh": Vector3(-0.5, 0.0, 0.0), "lh": Vector3(0.2, 0.1, 0.36)},
		{"t": 0.26, "hip": Vector3(0.06, 0.04, 0.16), "turn": Vector3(-20, 6, 6), "twist": -12.0, "bend": 12.0, "rf": Vector3(-0.62, 1.4, 0.95)},
		{"t": 0.36, "hip": Vector3(0.06, 0.05, 0.16), "turn": Vector3(-22, 34, 2), "twist": -30.0, "bend": 14.0, "rf": Vector3(0.3, 1.5, 1.05), "rh": Vector3(-0.42, 0.02, -0.12), "lh": Vector3(0.42, -0.1, 0.2)},
		{"t": 0.47, "hip": Vector3(0.05, 0.0, 0.14), "turn": Vector3(-6, 48, 0), "twist": -24.0, "bend": 8.0, "rf": Vector3(0.44, 0.6, 0.5), "rk": Vector3(0, 0.3, 1)},
		{"t": 0.7, "hip": Vector3.ZERO, "turn": Vector3.ZERO, "twist": 0.0, "bend": 4.0, "rf": null, "toe": 0.0, "rh": Vector3(-0.13, 0.12, 0.24), "lh": Vector3(0.1, 0.1, 0.34)}],
	"Voadora": [  # no ar: a perna direita estica, a esquerda recolhe
		{"t": 0.0, "hip": Vector3(0, 0.02, 0.0), "turn": Vector3(-10, 10, 0), "twist": 0.0, "bend": 10.0, "rf": Vector3(-0.12, 0.5, 0.2), "lf": Vector3(0.1, 0.45, -0.1), "toe": -20.0, "rk": Vector3(0, 0.5, 1)},
		{"t": 0.12, "hip": Vector3(0, 0.05, 0.02), "turn": Vector3(-30, 40, -8), "twist": -26.0, "bend": 16.0, "rf": Vector3(-0.02, 0.9, 0.86), "lf": Vector3(0.12, 0.56, 0.02), "toe": 10.0, "rh": Vector3(-0.42, -0.05, -0.1), "lh": Vector3(0.24, 0.05, 0.36)},
		{"t": 0.5, "hip": Vector3(0, 0.05, 0.02), "turn": Vector3(-28, 40, -8), "rf": Vector3(-0.02, 0.88, 0.87)}],
	"Mao_Faca": [  # corte com a mao direita aberta, de fora para dentro
		{"t": 0.0, "hip": Vector3.ZERO, "turn": Vector3.ZERO, "twist": 0.0, "bend": 4.0},
		{"t": 0.1, "hip": Vector3(-0.02, -0.05, 0.0), "turn": Vector3(0, -30, 0), "twist": -26.0, "rh": Vector3(-0.42, 0.3, -0.1), "lh": Vector3(0.1, 0.05, 0.42)},
		{"t": 0.19, "hip": Vector3(0.02, -0.06, 0.12), "turn": Vector3(4, 22, 0), "twist": 26.0, "bend": 10.0, "rh": Vector3(-0.5, 0.16, 0.46), "lh": Vector3(0.24, -0.1, 0.06)},
		{"t": 0.27, "hip": Vector3(0.02, -0.06, 0.12), "turn": Vector3(4, 30, 0), "twist": 36.0, "rh": Vector3(-0.26, 0.06, 0.58)},
		{"t": 0.46, "hip": Vector3.ZERO, "turn": Vector3.ZERO, "twist": 0.0, "bend": 4.0, "rh": Vector3(-0.13, 0.12, 0.24), "lh": Vector3(0.1, 0.1, 0.34)}],
	"Palma": [  # palma da mao esquerda, passo curto
		{"t": 0.0, "hip": Vector3.ZERO, "turn": Vector3.ZERO, "twist": 0.0, "bend": 4.0},
		{"t": 0.08, "hip": Vector3(0, -0.05, -0.03), "turn": Vector3(0, 22, 0), "twist": 18.0, "lh": Vector3(0.22, -0.04, 0.1), "rh": Vector3(-0.08, 0.1, 0.4)},
		{"t": 0.16, "hip": Vector3(0, -0.07, 0.14), "turn": Vector3(4, -20, 0), "twist": -24.0, "bend": 8.0, "lh": Vector3(0.02, 0.14, 0.62), "rh": Vector3(-0.24, -0.14, 0.05)},
		{"t": 0.22, "hip": Vector3(0, -0.07, 0.14), "lh": Vector3(0.02, 0.14, 0.63)},
		{"t": 0.4, "hip": Vector3.ZERO, "turn": Vector3.ZERO, "twist": 0.0, "bend": 4.0, "rh": Vector3(-0.13, 0.12, 0.24), "lh": Vector3(0.1, 0.1, 0.34)}],
	"Defesa": [  # bracos fechados na frente do rosto
		{"t": 0.0, "hip": Vector3.ZERO, "turn": Vector3.ZERO, "twist": 0.0, "bend": 4.0},
		{"t": 0.2, "hip": Vector3(0, -0.09, -0.04), "turn": Vector3(6, 0, 0), "twist": 0.0, "bend": 14.0, "rh": Vector3(-0.055, 0.2, 0.28), "lh": Vector3(0.075, 0.17, 0.3)},
		{"t": 1.0}],
	"Guarda": [  # briga comum: punhos na altura do peito, respira
		{"t": 0.0, "hip": Vector3(0, -0.02, 0), "turn": Vector3.ZERO, "twist": -6.0, "bend": 4.0, "rh": Vector3(-0.17, -0.04, 0.27), "lh": Vector3(0.13, 0.0, 0.38)},
		{"t": 0.75, "hip": Vector3(0.01, -0.035, 0.01), "twist": -4.0, "bend": 6.0, "rh": Vector3(-0.17, -0.02, 0.27), "lh": Vector3(0.13, 0.02, 0.38)},
		{"t": 1.5, "hip": Vector3(0, -0.02, 0), "twist": -6.0, "bend": 4.0, "rh": Vector3(-0.17, -0.04, 0.27), "lh": Vector3(0.13, 0.0, 0.38)}],
	"Guarda_Boxe": [  # queixo coberto, pulinhos
		{"t": 0.0, "hip": Vector3(0, -0.05, 0), "turn": Vector3(2, -14, 0), "twist": -8.0, "bend": 10.0, "rh": Vector3(-0.09, 0.17, 0.22), "lh": Vector3(0.09, 0.17, 0.32)},
		{"t": 0.2, "hip": Vector3(0.015, -0.005, 0.01), "twist": -5.0},
		{"t": 0.4, "hip": Vector3(0.02, -0.05, 0.01), "rh": Vector3(-0.09, 0.15, 0.22), "lh": Vector3(0.09, 0.15, 0.33)},
		{"t": 0.6, "hip": Vector3(0.005, -0.005, 0.0), "twist": -10.0},
		{"t": 0.8, "hip": Vector3(0, -0.05, 0), "twist": -8.0, "rh": Vector3(-0.09, 0.17, 0.22), "lh": Vector3(0.09, 0.17, 0.32)}],
	"Guarda_Ninja": [  # baixo, uma mao na frente e a outra recolhida
		{"t": 0.0, "hip": Vector3(-0.02, -0.17, -0.03), "turn": Vector3(6, -34, 0), "twist": 8.0, "bend": 10.0, "rh": Vector3(-0.2, -0.12, 0.12), "lh": Vector3(0.12, 0.04, 0.5)},
		{"t": 1.0, "hip": Vector3(-0.02, -0.185, -0.02), "twist": 10.0, "bend": 12.0, "rh": Vector3(-0.2, -0.1, 0.12), "lh": Vector3(0.12, 0.06, 0.5)},
		{"t": 2.0, "hip": Vector3(-0.02, -0.17, -0.03), "twist": 8.0, "bend": 10.0, "rh": Vector3(-0.2, -0.12, 0.12), "lh": Vector3(0.12, 0.04, 0.5)}],
}


func _keyed(b: Body, keys: Array) -> Animation:
	var sk := b.sk
	b.at("Punch_Jab", 0.0)
	var n := sk.get_bone_count()
	var base := []
	for i in n:
		base.append(sk.get_bone_pose_rotation(i))
	var hb := sk.find_bone("Hips")
	var hip0 := sk.get_bone_pose_position(hb)
	var ankle := {"l": sk.get_bone_global_pose(sk.find_bone("LeftFoot")), "r": sk.get_bone_global_pose(sk.find_bone("RightFoot"))}
	# preenche o que falta com a pose anterior
	var full := []
	var now := {"hip": Vector3.ZERO, "turn": Vector3.ZERO, "twist": 0.0, "bend": 0.0, "rf": null, "lf": null, "toe": 0.0, "rk": Vector3(-0.15, 0, 1), "lk": Vector3(0.15, 0, 1), "rh": GUARD["rh"], "lh": GUARD["lh"]}
	for k: Dictionary in keys:
		now = now.duplicate()
		for q: String in k:
			now[q] = k[q]
		full.append(now)
	var long: float = keys.back()["t"]
	var a := Animation.new()
	a.length = long
	var ht := a.add_track(Animation.TYPE_POSITION_3D)
	a.track_set_path(ht, "%GeneralSkeleton:Hips")
	var tracks := []
	for i in n:
		tracks.append(a.add_track(Animation.TYPE_ROTATION_3D))
		a.track_set_path(tracks[i], "%GeneralSkeleton:" + sk.get_bone_name(i))
	var steps := ceili(long * FPS)
	for s in steps + 1:
		var t := minf(s / FPS, long)
		var i1 := 1
		while i1 < full.size() - 1 and t > full[i1]["t"]:
			i1 += 1
		var p: Dictionary = full[i1 - 1]
		var q: Dictionary = full[i1]
		var u := smoothstep(0.0, 1.0, clampf((t - p["t"]) / (q["t"] - p["t"]), 0.0, 1.0))
		var mix := func(id: String) -> Variant:
			return lerp(p[id], q[id], u)
		sk.reset_bone_poses()
		for i in n:
			sk.set_bone_pose_rotation(i, base[i])
		var turn: Vector3 = mix.call("turn") * PI / 180.0
		sk.set_bone_pose_position(hb, hip0 + mix.call("hip"))
		sk.set_bone_pose_rotation(hb, Basis.from_euler(turn).get_rotation_quaternion() * (base[hb] as Quaternion))
		var tw: float = deg_to_rad(mix.call("twist"))
		var be: float = deg_to_rad(mix.call("bend"))
		for bn: String in ["Spine", "Chest", "UpperChest"]:
			var bi := sk.find_bone(bn)
			var g := sk.get_bone_global_pose(bi)
			g.basis = Basis(Vector3.UP, tw / 3.0) * Basis(Vector3.RIGHT, be / 3.0) * g.basis
			sk.set_bone_global_pose(bi, g)
		for f: String in ["l", "r"]:
			var side := "Left" if f == "l" else "Right"
			var rest: Transform3D = ankle[f]
			var from: Vector3 = rest.origin if p[f + "f"] == null else p[f + "f"]
			var to: Vector3 = rest.origin if q[f + "f"] == null else q[f + "f"]
			var up := (0.0 if p[f + "f"] == null else 1.0) * (1.0 - u) + (0.0 if q[f + "f"] == null else 1.0) * u
			var goal := from.lerp(to, u)
			var pole: Vector3 = (Basis(Vector3.UP, turn.y) * (mix.call(f + "k") as Vector3)).normalized()
			_limb(sk, side + "UpperLeg", side + "LowerLeg", side + "Foot", goal, pole, true)
			var fi := sk.find_bone(side + "Foot")
			var g := sk.get_bone_global_pose(fi)
			var shin := (g.origin - sk.get_bone_global_pose(sk.find_bone(side + "LowerLeg")).origin).normalized()
			var toe: float = deg_to_rad(mix.call("toe")) if f == "r" else deg_to_rad(-25.0)
			# no ar o pe acompanha a canela
			var fwd := (pole - shin * pole.dot(shin)).normalized()
			var dir := (fwd * cos(toe) - shin * sin(toe)).normalized()
			var flat := rest.basis.orthonormalized().get_rotation_quaternion()
			var restg := sk.get_bone_global_rest(fi).basis.orthonormalized()
			var air := Basis(HorseRig._arc(Vector3.BACK, dir)) * restg
			g.basis = Basis(flat.slerp(air.get_rotation_quaternion(), up))
			sk.set_bone_global_pose(fi, g)
		var chest := sk.get_bone_global_pose(sk.find_bone("UpperChest"))
		var yaw := Basis(Vector3.UP, turn.y + tw)
		for h: String in ["l", "r"]:
			var side := "Left" if h == "l" else "Right"
			var sx := 1.0 if h == "l" else -1.0
			var goal: Vector3 = chest.origin + yaw * (mix.call(h + "h") as Vector3)
			_limb(sk, side + "UpperArm", side + "LowerArm", side + "Hand", goal, yaw * Vector3(sx * 0.55, -0.85, -0.2), false)
		a.position_track_insert_key(ht, t, sk.get_bone_pose_position(hb))
		for i in n:
			a.rotation_track_insert_key(tracks[i], t, sk.get_bone_pose_rotation(i).normalized())
	return a


## Dois ossos ate o ponto, com o joelho (ou cotovelo) virado para `pole`.
func _limb(sk: Skeleton3D, up: String, low: String, end: String, goal: Vector3, pole: Vector3, leg: bool) -> void:
	var bu := sk.find_bone(up)
	var bl := sk.find_bone(low)
	var gu := sk.get_bone_global_pose(bu)
	var gl := sk.get_bone_global_pose(bl)
	var ge := sk.get_bone_global_pose(sk.find_bone(end))
	var a := gu.origin.distance_to(gl.origin)
	var b := gl.origin.distance_to(ge.origin)
	var d := goal - gu.origin
	var dist := clampf(d.length(), 0.14, (a + b) * 0.985)
	var dir := d.normalized()
	pole = (pole - dir * pole.dot(dir)).normalized()
	var c := clampf((a * a + dist * dist - b * b) / (2.0 * a * dist), -1.0, 1.0)
	var mid := gu.origin + dir * a * c + pole * a * sqrt(1.0 - c * c)
	gu.basis = Basis(HorseRig._arc(gl.origin - gu.origin, mid - gu.origin)) * gu.basis
	if leg:
		var ax := (mid - gu.origin).normalized()
		var front := (gu.basis.z - ax * gu.basis.z.dot(ax)).normalized()
		var to := (pole - ax * pole.dot(ax)).normalized()
		if absf(ax.dot(gu.basis.z)) < 0.9:
			gu.basis = Basis(ax, front.signed_angle_to(to, ax)) * gu.basis
	sk.set_bone_global_pose(bu, gu)
	gl = sk.get_bone_global_pose(bl)
	ge = sk.get_bone_global_pose(sk.find_bone(end))
	gl.basis = Basis(HorseRig._arc(ge.origin - gl.origin, gu.origin + dir * dist - gl.origin)) * gl.basis
	sk.set_bone_global_pose(bl, gl)


func _initialize() -> void:
	await process_frame
	var sam := Body.new(self, "res://assets/characters/samurai/samurai.glb", "res://assets/animations/samurai_ual.res")
	var boss := Body.new(self, "res://assets/characters/enemies/conselheiro/conselheiro.glb", "res://assets/animations/enemy_conselheiro.res")
	var n := sam.sk.get_bone_count()
	# a mesma animacao nos dois corpos da a diferenca fixa de cada osso
	sam.at("Melee_Hook", 0.1)
	boss.at("Melee_Hook", 0.1)
	var k := []
	for i in n:
		k.append(boss.g(boss.sk.find_bone(sam.sk.get_bone_name(i))).inverse() * sam.g(i))
	var worst := 0.0
	for an: String in ["Punch_Jab", "Roll", "Sprint", "Idle_FoldArms"]:
		for t: float in [0.1, 0.4]:
			sam.at(an, t)
			boss.at(an, t)
			for i in n:
				worst = maxf(worst, rad_to_deg((boss.g(boss.sk.find_bone(sam.sk.get_bone_name(i))) * k[i]).angle_to(sam.g(i))))
	print("maior diferenca na conferencia: %.2f graus" % worst)
	var hb := sam.sk.find_bone("Hips")
	var hbb := boss.sk.find_bone("Hips")
	var scale := sam.sk.get_bone_global_rest(hb).origin.y / boss.sk.get_bone_global_rest(hbb).origin.y
	var out := AnimationLibrary.new()
	for an: String in FROM_BOSS + MIRROR.keys():
		var flip: bool = MIRROR.has(an)
		var name_: String = MIRROR[an][0] if flip else an
		var who: Body = boss if not flip or MIRROR[an][1] == "boss" else sam
		var long: float = who.pl.get_animation(name_).length
		var a := Animation.new()
		a.length = long
		var tracks := []
		var ht := a.add_track(Animation.TYPE_POSITION_3D)
		a.track_set_path(ht, "%GeneralSkeleton:Hips")
		for i in n:
			var tr := a.add_track(Animation.TYPE_ROTATION_3D)
			a.track_set_path(tr, "%GeneralSkeleton:" + sam.sk.get_bone_name(i))
			tracks.append(tr)
		var steps := ceili(long * FPS)
		for s in steps + 1:
			var t := minf(s / FPS, long - 0.0005)
			who.at(name_, t)
			var globals := []
			for i in n:
				var bn := sam.sk.get_bone_name(i)
				var q: Quaternion = sam.g(i) if who == sam else boss.g(boss.sk.find_bone(bn)) * k[i]
				globals.append(q)
			var hip: Vector3 = who.sk.get_bone_global_pose(hb if who == sam else hbb).origin * (1.0 if who == sam else scale)
			if flip:
				hip.x = -hip.x
				var g2 := []
				for i in n:
					var bn := sam.sk.get_bone_name(i)
					var o := sam.sk.find_bone(bn.replace("Left", "Right") if bn.begins_with("Left") else bn.replace("Right", "Left"))
					var d: Quaternion = globals[o] * sam.r(o).inverse()
					g2.append(Quaternion(d.x, -d.y, -d.z, d.w) * sam.r(i))
				globals = g2
			a.position_track_insert_key(ht, s / FPS if s < steps else long, hip)
			for i in n:
				var p := sam.sk.get_bone_parent(i)
				var l: Quaternion = ((globals[p] as Quaternion).inverse() if p >= 0 else Quaternion.IDENTITY) * (globals[i] as Quaternion)
				a.rotation_track_insert_key(tracks[i], s / FPS if s < steps else long, l.normalized())
		out.add_animation(an, a)
		print(an, " %.2f s" % long)
	for an: String in KEYED:
		out.add_animation(an, _keyed(sam, KEYED[an]))
	ResourceSaver.save(out, "res://assets/animations/golpes.res", ResourceSaver.FLAG_COMPRESS)
	quit()
