extends "res://bake.gd"
## Acrescenta animacoes do Mixamo ao .res do samurai, sem refazer as outras.
## Uso (pelo mixamo.sh): -- <samurai.glb> <samurai_ual.res> <fonte.fbx>:<Nome>:<modo> ...
## modo: lugar   = sem andar (quem move o corpo e o jogo)
##       inteiro = guarda o deslocamento do corpo (subir e saltar)
##       raiz    = como "lugar", e guarda o caminho do quadril (x, z a 30 qps) em
##                 meta "raiz": o jogo anda com o corpo por ele e o pe nao desliza
##       espelho = como "lugar" e cria tambem <Nome>_Esq, espelhada (Nome termina em _Dir)


func _process(_d):
	if started:
		return false
	started = true
	var args := OS.get_cmdline_user_args()
	var tgt: Node3D = load(args[0]).instantiate()
	root.add_child(tgt)
	var tsk: Skeleton3D = tgt.find_children("*", "Skeleton3D", true, false)[0]
	source_yaw = 0.0
	var lib: AnimationLibrary = load(args[1]) if ResourceLoader.exists(args[1]) else AnimationLibrary.new()
	for spec: String in args.slice(2):
		var part := spec.split(":")
		var tmp := AnimationLibrary.new()
		bake_source("res://src/" + part[0], tsk, tmp)
		var a: Animation = tmp.get_animation("mixamo_com")
		if part[2] != "inteiro":
			# no lugar: quem anda e o jogo, nao a animacao
			var hp := a.find_track(NodePath("%GeneralSkeleton:Hips"), Animation.TYPE_POSITION_3D)
			var rest := tsk.get_bone_global_rest(tsk.find_bone("Hips")).origin
			var walk := PackedVector2Array()
			for k in a.track_get_key_count(hp):
				var v: Vector3 = a.track_get_key_value(hp, k)
				walk.append(Vector2(v.x, v.z))
				a.track_set_key_value(hp, k, Vector3(rest.x, v.y, rest.z))
			if part[2] == "raiz":
				a.set_meta("raiz", walk)
		_put(lib, part[1], a)
		if part[2] == "espelho":
			_put(lib, part[1].replace("_Dir", "_Esq"), mirrored(a, tsk))
	var err := ResourceSaver.save(lib, args[1], ResourceSaver.FLAG_COMPRESS)
	print("total ", lib.get_animation_list().size(), " err=", err)
	quit()
	return false


func _put(lib: AnimationLibrary, id: String, a: Animation) -> void:
	if lib.has_animation(id):
		lib.remove_animation(id)
	lib.add_animation(id, a)
	print(id, ": ", a.length, " s")


static func _other(bone: String) -> String:
	if bone.begins_with("Left"):
		return "Right" + bone.substr(4)
	if bone.begins_with("Right"):
		return "Left" + bone.substr(5)
	return bone


## Troca direita e esquerda: cada osso copia o giro (no espaco do modelo) do par.
func mirrored(a: Animation, tsk: Skeleton3D) -> Animation:
	var out := a.duplicate(true) as Animation
	var m := Basis.from_scale(Vector3(-1, 1, 1))
	var track := {}
	var frames := 0
	for t in a.get_track_count():
		if a.track_get_type(t) == Animation.TYPE_ROTATION_3D:
			track[String(a.track_get_path(t).get_subname(0))] = t
			frames = maxi(frames, a.track_get_key_count(t))
	var rest := {}
	for i in tsk.get_bone_count():
		rest[tsk.get_bone_name(i)] = tsk.get_bone_global_rest(i).basis.orthonormalized()
	for k in frames:
		var g := {}  # giro global de cada osso neste quadro (pais vem antes)
		for i in tsk.get_bone_count():
			var bn := tsk.get_bone_name(i)
			var p := tsk.get_bone_parent(i)
			var local: Basis = tsk.get_bone_rest(i).basis.orthonormalized()
			if track.has(bn):
				local = Basis(a.track_get_key_value(track[bn], k) as Quaternion)
			g[bn] = local if p < 0 else g[tsk.get_bone_name(p)] * local
		var gm := {}
		for i in tsk.get_bone_count():
			var bn := tsk.get_bone_name(i)
			var o := _other(bn)
			gm[bn] = m * (g[o] * rest[o].inverse()) * m * rest[bn]
		for bn: String in track:
			var p := tsk.get_bone_parent(tsk.find_bone(bn))
			var local: Basis = gm[bn] if p < 0 else (gm[tsk.get_bone_name(p)] as Basis).inverse() * gm[bn]
			out.track_set_key_value(track[bn], k, local.get_rotation_quaternion())
	var hp := out.find_track(NodePath("%GeneralSkeleton:Hips"), Animation.TYPE_POSITION_3D)
	for k in out.track_get_key_count(hp):
		var v: Vector3 = out.track_get_key_value(hp, k)
		out.track_set_key_value(hp, k, Vector3(-v.x, v.y, v.z))
	return out
