extends SceneTree
## Vitrine das kunais: godot -s res://tests/kunai_shots.gd -- <pasta>
const IDS := ["kunai_pequena", "kunai_classica", "kunai_corda", "kunai_grande"]
var out := "user://"
func _initialize():
	var a := OS.get_cmdline_user_args()
	if a.size() > 0: out = a[0]
	var root3 := Node3D.new()
	get_root().add_child(root3)
	var env := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color(0.06, 0.055, 0.07)
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color(0.5, 0.48, 0.55)
	e.ambient_light_energy = 0.5
	e.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.environment = e
	root3.add_child(env)
	var key := DirectionalLight3D.new()
	key.rotation = Vector3(-0.6, 0.5, 0)
	key.light_energy = 1.6
	root3.add_child(key)
	var rim := OmniLight3D.new()
	rim.position = Vector3(0, 0.25, -0.35)
	rim.light_color = Color(1.0, 0.55, 0.35)
	rim.light_energy = 1.6
	rim.omni_range = 1.5
	root3.add_child(rim)
	var fill := OmniLight3D.new()
	fill.position = Vector3(-0.4, 0.1, 0.5)
	fill.light_color = Color(0.6, 0.7, 1.0)
	fill.light_energy = 1.5
	fill.omni_range = 2.0
	root3.add_child(fill)
	var xs := [-0.27, -0.1, 0.08, 0.28]
	var ks: Array[Node3D] = []
	for i in 4:
		var k: Node3D = load("res://assets/weapons/kunai/%s.glb" % IDS[i]).instantiate()
		k.rotation = Vector3(0, 0, -PI / 2)  # ponta para cima
		k.rotate_y(PI / 2 - 0.35)
		k.position = Vector3(xs[i], 0, 0)
		root3.add_child(k)
		ks.append(k)
	var cam := Camera3D.new()
	cam.position = Vector3(0.0, 0.09, 0.78)
	cam.fov = 40
	root3.add_child(cam)
	cam.current = true
	for i in 3: await process_frame
	get_root().get_texture().get_image().save_png(out + "/kunai_1_todas.png")
	# detalhe da classica e da grande
	for k in ks: k.visible = false
	ks[3].visible = true
	ks[3].position = Vector3(-0.03, -0.08, 0)
	ks[3].rotation = Vector3(0, 0, -PI / 2 - 0.55)
	ks[3].rotate_object_local(Vector3.RIGHT, PI / 2 - 0.4)
	cam.position = Vector3(0, 0.0, 0.5)
	cam.look_at(Vector3(0, 0.0, 0))
	for i in 3: await process_frame
	get_root().get_texture().get_image().save_png(out + "/kunai_2_grande.png")
	ks[3].visible = false
	ks[2].visible = true
	ks[2].position = Vector3(0.0, -0.06, 0)
	ks[2].rotation = Vector3(0, 0, -PI / 2 + 0.55)
	ks[2].rotate_object_local(Vector3.RIGHT, PI / 2 + 0.4)
	cam.position = Vector3(0.0, 0.0, 0.42)
	cam.look_at(Vector3(0.0, 0.0, 0))
	for i in 3: await process_frame
	get_root().get_texture().get_image().save_png(out + "/kunai_3_corda.png")
	quit()
