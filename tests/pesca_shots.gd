extends SceneTree
## Fotos da pesca com lanca na piscina do dojo.
## Uso: godot --fixed-fps 60 -s res://tests/pesca_shots.gd -- <pasta> [lado|cima|jogo|peixe]
var g: Node
var p: Player
var c: TouchControls
var cam: Camera3D
var out := ""
var view := "lado"


func _initialize() -> void:
	out = OS.get_cmdline_user_args()[0]
	view = OS.get_cmdline_user_args()[1]
	g = load("res://scenes/dojo.tscn").instantiate()
	root.add_child(g)
	run()


func frames(n: int) -> void:
	for i in n:
		await physics_frame


func shot(name: String) -> void:
	if view != "jogo":
		var at := p.global_position + Vector3(0, 0.8, 0)
		var f := p.forward()
		var r := f.cross(Vector3.UP)
		match view:
			"lado", "briga":
				cam.global_position = at + r * 2.5 + f * 0.6 + Vector3(0, 0.25, 0)
				cam.look_at(at + f * 0.6)
			"cima":
				cam.global_position = at + r * 1.0 + f * 2.3 + Vector3(0, 0.9, 0)
				cam.look_at(at + f * 0.3)
	RenderingServer.render_loop_enabled = true
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("%s/%s_%s.png" % [out, view, name])
	RenderingServer.render_loop_enabled = false


func run() -> void:
	RenderingServer.render_loop_enabled = false
	await frames(10)
	p = g.player
	c = p.controls
	cam = Camera3D.new()
	cam.fov = 45.0
	g.add_child(cam)
	var school: FishSchool
	var all := {}
	for s: FishSchool in get_nodes_in_group("cardume"):
		all[s.kind] = s
	school = all["namazu" if view == "briga" else "carpa"]
	if view != "jogo":
		for l in g.find_children("*", "CanvasLayer", true, false):
			l.visible = false
		cam.make_current()
	if view == "peixe":
		var fish: Node3D = school.fishes[0]
		await frames(60)
		school.set_physics_process(false)
		fish.global_position = Vector3(0, -2.4, 50)
		fish.rotation = Vector3(0, PI / 2.0, 0)
		cam.global_position = Vector3(0.05, -2.35, 48.9)
		cam.look_at(Vector3(0, -2.4, 50))
		await shot("lado")
		cam.global_position = Vector3(0.7, -2.0, 49.2)
		cam.look_at(Vector3(0, -2.4, 50))
		await shot("diag")
		var x := -1.0
		for k: String in all:
			all[k].set_physics_process(false)
			var o: Node3D = all[k].fishes[0]
			o.global_position = Vector3(x, -2.4 - 0.25 * (all.keys().find(k) % 2), 50)
			o.rotation = Vector3(0, PI / 2.0 - 0.3, 0)
			x += 0.72
		cam.global_position = Vector3(0.1, -2.35, 47.9)
		cam.look_at(Vector3(0.1, -2.5, 50))
		await shot("todos")
		quit()
		return
	g.go_pool()
	p.global_position = Vector3(0, -2.6, 48.2)
	await frames(3)
	p.diving = true
	p.global_position = Vector3(0, -3.2, 48.2)
	c.move = Vector2(0, -0.5)
	await frames(45)
	await shot("1_nada")
	c.move = Vector2.ZERO
	school.set_physics_process(false)
	var fish: Node3D = school.fishes[0]
	fish.global_position = p.global_position + p.forward() * 1.75 + Vector3(0.1, 0.75, 0)
	fish.rotation = Vector3(0, 1.2, 0)
	c.held["square"] = true
	await frames(26)
	await shot("2_armada")
	c.held.clear()
	RenderingServer.render_loop_enabled = true  # as particulas so andam desenhando
	await frames(5)
	await shot("3_estocada")
	RenderingServer.render_loop_enabled = true
	await frames(5)
	await shot("4_fisgou")
	await frames(16)
	await shot("5_volta")
	await frames(30)
	await shot("6_peixe")
	if view == "briga":
		for i in 3:
			for j in 4:
				c.press("square")
				await frames(8)
			await shot("7_luta%d" % i)
	if view == "briga":
		quit()
		return
	school.set_physics_process(true)
	c.move = Vector2.ZERO
	await frames(90)
	await shot("7_parado")
	quit()
