extends SceneTree
## Gera o retrato do samurai para o icone: godot -s res://tests/make_icon.gd -- <saida.png>
var sam: Samurai
var cam: Camera3D
var n := 0
func _initialize():
	root.transparent_bg = true
	var w := Node3D.new(); root.add_child(w)
	var env := WorldEnvironment.new(); var e := Environment.new(); e.background_mode = Environment.BG_CLEAR_COLOR; e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR; e.ambient_light_color = Color(0.5,0.5,0.6); e.tonemap_mode = Environment.TONE_MAPPER_FILMIC; env.environment = e; w.add_child(env)
	var key := DirectionalLight3D.new(); key.rotation_degrees = Vector3(-25, 35, 0); key.light_energy = 1.3; key.light_color = Color(1.0, 0.85, 0.7); w.add_child(key)
	var rim := DirectionalLight3D.new(); rim.rotation_degrees = Vector3(-10, 200, 0); rim.light_energy = 2.4; rim.light_color = Color(1.0, 0.25, 0.2); w.add_child(rim)
	sam = Samurai.new(); w.add_child(sam)
	cam = Camera3D.new(); w.add_child(cam); cam.current = true; cam.fov = 30
func _process(_d):
	n += 1
	if n == 2:
		sam.play("Idle", 0.0); sam.anim.seek(0.5, true); sam.anim.pause()
		var head := sam.skeleton.get_bone_global_pose(sam.skeleton.find_bone("Head")).origin
		cam.look_at_from_position(head + Vector3(0.55, 0.12, 1.7), head + Vector3(0.0, -0.2, 0))
	if n == 6:
		root.get_texture().get_image().save_png(OS.get_cmdline_user_args()[0])
		quit()
	return false
