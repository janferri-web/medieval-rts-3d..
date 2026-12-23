extends "res://bake.gd"
## Acrescenta uma animacao do Mixamo ao .res do samurai, sem refazer as outras.
## Uso (pelo mixamo.sh): -- <samurai.glb> <samurai_ual.res> <fonte.fbx> <Nome>


func _process(_d):
	if started:
		return false
	started = true
	var args := OS.get_cmdline_user_args()
	var tgt: Node3D = load(args[0]).instantiate()
	root.add_child(tgt)
	var tsk: Skeleton3D = tgt.find_children("*", "Skeleton3D", true, false)[0]
	source_yaw = 0.0
	var tmp := AnimationLibrary.new()
	bake_source(args[2], tsk, tmp)
	var a: Animation = tmp.get_animation("mixamo_com")
	# no lugar: quem anda e o jogo, nao a animacao
	var hp := a.find_track(NodePath("%GeneralSkeleton:Hips"), Animation.TYPE_POSITION_3D)
	var rest := tsk.get_bone_global_rest(tsk.find_bone("Hips")).origin
	for k in a.track_get_key_count(hp):
		var v: Vector3 = a.track_get_key_value(hp, k)
		a.track_set_key_value(hp, k, Vector3(rest.x, v.y, rest.z))
	var lib: AnimationLibrary = load(args[1])
	if lib.has_animation(args[3]):
		lib.remove_animation(args[3])
	lib.add_animation(args[3], a)
	var err := ResourceSaver.save(lib, args[1], ResourceSaver.FLAG_COMPRESS)
	print(args[3], ": ", a.length, " s, total ", lib.get_animation_list().size(), " err=", err)
	quit()
	return false
