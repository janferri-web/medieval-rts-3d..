extends SceneTree
## Icones do inventario, fotografados dos modelos do jogo (precisa de tela):
## godot -s res://tools/ui_icons.gd   -> assets/ui/icons/<item>.png

## item -> rotacao do modelo (graus) e folga em volta
const VIEW := {
	"kunai_pequena": [Vector3(25, 0, 50), 1.12], "kunai_classica": [Vector3(25, 0, 50), 1.05],
	"shuriken_4": [Vector3(62, 12, 0), 1.2], "shuriken_8": [Vector3(62, 12, 0), 1.2], "shuriken_gigante": [Vector3(62, 20, 0), 1.05],
	"remedio": [Vector3(38, 0, 0), 1.05],
}


func _initialize() -> void:
	run()


func run() -> void:
	await process_frame
	var vp := SubViewport.new()
	vp.size = Vector2i(512, 512)
	vp.transparent_bg = true
	vp.own_world_3d = true
	vp.msaa_3d = Viewport.MSAA_4X
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(vp)
	var we := WorldEnvironment.new()
	we.environment = Environment.new()
	we.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	we.environment.ambient_light_color = Color(0.75, 0.8, 0.95)
	we.environment.ambient_light_energy = 1.5
	vp.add_child(we)
	for d: Array in [[Vector3(-0.7, 0.7, 0), Color(1, 0.93, 0.82), 2.6], [Vector3(0.3, 2.6, 0), Color(1, 0.45, 0.3), 2.0]]:
		var l := DirectionalLight3D.new()
		l.rotation = d[0]
		l.light_color = d[1]
		l.light_energy = d[2]
		vp.add_child(l)
	var cam := Camera3D.new()
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.position.z = 5
	vp.add_child(cam)
	cam.current = true
	for id: String in VIEW:
		var m: Node3D = Loot.herb_mesh(14, 0.34) if id == "remedio" else Throwables.model(id)
		var h := Node3D.new()
		h.add_child(m)
		var r: Vector3 = VIEW[id][0]
		h.basis = Basis(Vector3.BACK, deg_to_rad(r.z)) * Basis(Vector3.RIGHT, deg_to_rad(r.x)) * Basis(Vector3.UP, deg_to_rad(r.y))
		vp.add_child(h)
		we.environment.ambient_light_energy = 0.7 if id == "remedio" else 2.2
		for l in vp.find_children("*", "DirectionalLight3D", true, false):
			l.light_energy = 0.45 if id == "remedio" else 2.6
		var box := AABB()
		var first := true
		var list := h.find_children("*", "MeshInstance3D", true, false)
		for mi: MeshInstance3D in list:
			mi.visibility_range_end = 0.0
			var b := mi.global_transform * mi.get_aabb()
			box = b if first else box.merge(b)
			first = false
		h.position = -box.get_center()
		cam.size = maxf(box.size.x, box.size.y) * float(VIEW[id][1])
		for i in 4:
			await process_frame
		var im := vp.get_texture().get_image()
		im.resize(256, 256, Image.INTERPOLATE_LANCZOS)
		im.save_png("res://assets/ui/icons/%s.png" % id)
		h.queue_free()
		await process_frame
	quit()
