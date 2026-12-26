extends SceneTree
## Verificacao automatica das animacoes do samurai (roda no CI).
## Erros (falham o teste): animacao faltando, valores invalidos.
## Avisos (relatorio): pe afundando no chao, salto brusco de osso,
## katana atravessando o corpo.
## Uso: godot --headless -s res://tests/anim_check.gd [-- --verbose]

const SAMPLE_FPS := 60.0
const FLOOR_TOL := -0.03  # metros abaixo do chao (calcanhar ou ponta do pe)
const POP_SPEED := 60.0  # rad/s; as originais da Quaternius chegam a 56 (golpes rapidos)
const LYING := ["Death01", "LayToIdle", "Roll", "Swim_Idle", "Swim_Fwd", "Slide", "Slide_Start", "Slide_Exit", "Sitting_Enter", "Sitting_Exit", "Sitting_Idle", "Sitting_Talking", "Driving"]

var sam: Samurai
var started := false
var errors: Array[String] = []
var warnings: Array[String] = []


func _initialize() -> void:
	sam = Samurai.new()
	root.add_child(sam)


func _process(_d: float) -> bool:
	if started:
		return false
	started = true
	run()
	print("\n==== RELATORIO ====")
	for w in warnings:
		print("AVISO: ", w)
	for e in errors:
		print("ERRO: ", e)
	print("%d avisos, %d erros" % [warnings.size(), errors.size()])
	quit(1 if errors.size() > 0 else 0)
	return false


func seg_dist(p: Vector3, a: Vector3, b: Vector3) -> float:
	var ab := b - a
	var t := clampf((p - a).dot(ab) / max(ab.length_squared(), 1e-6), 0.0, 1.0)
	return p.distance_to(a + ab * t)


## Cada textura tem que estar importada do tipo certo para o seu uso no material
## (ex.: cor comprimida como normal map deixa o samurai amarelo).
func check_materials() -> void:
	for f in [Samurai.MODEL, Samurai.KATANA, Samurai.SHEATH]:
		var s: Node = load(f).instantiate()
		for mi in s.find_children("*", "MeshInstance3D", true, false):
			var m: BaseMaterial3D = (mi as MeshInstance3D).mesh.surface_get_material(0)
			var slots := {"cor": [m.albedo_texture, false], "normal": [m.normal_texture, true]}
			for slot in slots:
				var tex: Texture2D = slots[slot][0]
				if tex == null:
					errors.append("%s: sem textura de %s" % [f.get_file(), slot])
					continue
				var cfg := ConfigFile.new()
				if cfg.load(tex.resource_path + ".import") != OK:
					continue
				var is_normal: bool = cfg.get_value("params", "compress/normal_map", 0) == 1
				if is_normal != slots[slot][1]:
					errors.append("%s: textura %s usada como %s mas importada como %s" % [f.get_file(), tex.resource_path.get_file(), slot, "normal" if is_normal else "cor"])
				if cfg.get_value("params", "compress/mode", 0) != 2:
					warnings.append("%s: textura %s sem compressao de GPU" % [f.get_file(), tex.resource_path.get_file()])
		s.free()


func run() -> void:
	check_materials()
	var sk := sam.skeleton
	var have := sam.animation_list()
	if have.size() != 143:
		errors.append("esperava 143 animacoes, achei %d" % have.size())
	var cat := {}
	for e in AnimCatalog.ENTRIES:
		cat[e[0]] = e
		if not e[0] in have:
			errors.append("catalogo cita animacao inexistente: " + e[0])
	for n in have:
		if not cat.has(n):
			errors.append("animacao fora do catalogo: " + n)
	var bones := {}
	for b in ["Hips", "Spine", "Neck", "Head", "LeftFoot", "RightFoot", "LeftToes", "RightToes", "LeftHand", "RightHand", "LeftUpperLeg", "RightUpperLeg", "LeftLowerLeg", "RightLowerLeg"]:
		bones[b] = sk.find_bone(b)
		if bones[b] < 0:
			errors.append("osso nao encontrado: " + b)
	if errors.size() > 0:
		return
	var hand := sk.find_bone("RightHand")

	for n in have:
		var a := sam.anim.get_animation(n)
		# 1) valores validos
		for t in a.get_track_count():
			for k in a.track_get_key_count(t):
				var v = a.track_get_key_value(t, k)
				if v is Quaternion:
					var q: Quaternion = v
					if not q.is_finite() or absf(q.length() - 1.0) > 0.01:
						errors.append("%s: rotacao invalida na trilha %s" % [n, a.track_get_path(t)])
						break
				elif v is Vector3 and not (v as Vector3).is_finite():
					errors.append("%s: posicao invalida" % n)
					break
		# 2) amostragem do esqueleto
		var in_hand: bool = cat[n][3] if cat.has(n) else false
		sam.set_sword_in_hand(in_hand)
		sam.play(n, 0.0)
		var steps := int(ceil(a.length * SAMPLE_FPS))
		var prev := {}
		var min_floor := 99.0
		var worst_pop := 0.0
		var pop_bone := ""
		var clip_frames := 0
		for i in steps + 1:
			var time := minf(i / SAMPLE_FPS, a.length)
			sam.anim.seek(time, true)
			var g := func(b: String) -> Vector3: return (sk.global_transform * sk.get_bone_global_pose(bones[b])).origin
			if not n in LYING:
				for side in ["Left", "Right"]:
					min_floor = minf(min_floor, g.call(side + "Toes").y)
					min_floor = minf(min_floor, g.call(side + "Foot").y - 0.09)
			for bi in sk.get_bone_count():
				var q := sk.get_bone_pose_rotation(bi)
				if prev.has(bi) and i > 0:
					var ang: float = (prev[bi] as Quaternion).angle_to(q) * SAMPLE_FPS
					if ang > worst_pop:
						worst_pop = ang
						pop_bone = sk.get_bone_name(bi)
				prev[bi] = q
			if in_hand:
				# lamina calculada direto do osso da mao (sem esperar o BoneAttachment)
				var kt: Transform3D = sk.global_transform * sk.get_bone_global_pose(hand) * sam.katana.transform
				var base := kt * Vector3(0.14, 0.0, 0.0)
				var tip := kt * Vector3(-0.48, 0.03, 0.0)
				var hit := false
				for s in range(1, 6):
					var p := base.lerp(tip, s / 5.0)
					if seg_dist(p, g.call("Hips"), g.call("Neck")) < 0.13:
						hit = true
					for side in ["Left", "Right"]:
						if seg_dist(p, g.call(side + "UpperLeg"), g.call(side + "LowerLeg")) < 0.07 or seg_dist(p, g.call(side + "LowerLeg"), g.call(side + "Foot")) < 0.06:
							hit = true
				if hit:
					clip_frames += 1
		if min_floor < FLOOR_TOL:
			warnings.append("%s: pe afunda %.0f cm no chao" % [n, -min_floor * 100.0])
		if worst_pop > POP_SPEED:
			warnings.append("%s: salto brusco no osso %s (%.0f rad/s)" % [n, pop_bone, worst_pop])
		if in_hand and clip_frames > 0:
			var pct := 100.0 * clip_frames / float(steps + 1)
			if pct >= 15.0:
				warnings.append("%s: katana atravessa o corpo em %.0f%% dos quadros" % [n, pct])
