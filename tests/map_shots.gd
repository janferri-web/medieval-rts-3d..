extends SceneTree
## Fotos do mapa Val Cinerea: godot -s res://tests/map_shots.gd -- <pasta>
var game: Game
var out := "user://"
func _initialize():
	var a := OS.get_cmdline_user_args()
	if a.size() > 0: out = a[0]
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	run()
func snap(n: String) -> void:
	for i in 3:
		await process_frame
	var vp := root.get_viewport_rid()
	print("%s: %d desenhos, %d triangulos" % [n, RenderingServer.viewport_get_render_info(vp, RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE, RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME), RenderingServer.viewport_get_render_info(vp, RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE, RenderingServer.VIEWPORT_RENDER_INFO_PRIMITIVES_IN_FRAME)])
	root.get_texture().get_image().save_png("%s/mapa_%s.png" % [out, n])
## Encontro: o samurai perto do grupo, com os inimigos ja em luta.
func fight(n: String, x: float, z: float, face_deg: float, secs := 1.2) -> void:
	if OS.get_cmdline_user_args().size() > 1 and not n.left(2) in OS.get_cmdline_user_args()[1].split(","):
		return
	game.encounters.reset()
	game.player._set_hp(Player.MAX_HP)
	await at(n, x, z, face_deg)
	await create_timer(secs).timeout
	await snap(n)
func at(n: String, x: float, z: float, face_deg: float, pitch := -0.12) -> void:
	if OS.get_cmdline_user_args().size() > 1 and not n.left(2) in OS.get_cmdline_user_args()[1].split(","):
		return
	var p: Player = game.player
	var f := deg_to_rad(face_deg)
	p.global_position = Vector3(x, game.valley.ground(x, z) + (0.3 if absf(z - 227) > 14 else 14.0), z)
	if absf(z - 227) <= 14: p.global_position.y = 14.4
	if n == "07_pier": p.global_position.y = 4.9
	p.velocity = Vector3.ZERO
	p.facing = f
	game.rig.yaw = f + PI
	game.rig.pitch = pitch
	game.rig.follow = p.global_position
	await create_timer(0.5).timeout
	game.center_fade = 0.01
	await snap(n)
## Dentro de uma construcao, logo depois da porta.
func inside(n: String, id: String) -> void:
	var r: Dictionary = game.valley.rooms[id]
	var q: Vector3 = r["inv"] * r["door"]
	var w: Vector3 = r["at"] * Vector3(q.x, 0, q.z - 2.6)
	var back: Vector3 = r["at"].basis * Vector3(0.25, 0, -1)
	await at(n, w.x, w.z, rad_to_deg(atan2(back.x, back.z)), -0.2)
	var out: Vector3 = r["at"] * Vector3(q.x + 1.0, 0, q.z + 6.0)
	await at(n + "_fora", out.x, out.z, rad_to_deg(atan2(back.x, back.z)), -0.08)
func run():
	await create_timer(0.5).timeout
	print("montagem: %d ms" % game.valley.build_ms)
	game.help_time = 0.01
	game.encounters.clear()
	await at("01_estrada", 0, 0, 5)
	await at("02_pasto", 26, 36, 60)
	await at("03_entrada_aldeia", -1, 70, 5)
	await at("04_praca", -4, 90, 10, -0.05)
	await at("05_ruina", 6, 88, 140)
	await at("06_lago", -56, 106, -88)
	await at("07_pier", -80, 108, -80)
	await at("08_bosque", 27, 138, 25)
	await at("09_capela", 62, 170, 80)
	await at("10_ponte", 0, 204, 0)
	await at("11_na_ponte", 0, 222, 0)
	await at("12_subida", -13, 262, 40)
	await at("13_portao", 0, 292, 0, -0.02)
	await at("14_patio", 0, 308, 0, -0.02)
	for t in [["30_ferreiro", "ferreiro"], ["31_taverna", "taverna"], ["32_familia", "familia"], ["33_curandeira", "curandeira"], ["34_armazem", "armazem"], ["35_tecela", "tecela"], ["36_igreja", "igreja"], ["37_capela", "capela"], ["38_torre", "torre"], ["39_celeiro", "celeiro"]]:
		await inside(t[0], t[1])
	await fight("20_luta_estrada", -5, 47, 5)
	await fight("21_luta_aldeia", -2, 86, 10)
	await fight("22_luta_bosque", 34, 146, 10)
	await fight("23_luta_ladeira", -14, 258, 10)
	await fight("24_luta_dama", 0, 318, 0)
	if OS.get_cmdline_user_args().size() > 1 and not "15" in OS.get_cmdline_user_args()[1]:
		quit()
		return
	game.encounters.clear()
	game.controls.visible = false
	var cam := Camera3D.new()
	cam.far = 1500
	game.add_child(cam)
	cam.position = Vector3(-110, 130, -70)
	cam.look_at(Vector3(0, 5, 170))
	cam.current = true
	await snap("15_aereo")
	cam.position = Vector3(-40, 34, 60)
	cam.look_at(Vector3(2, 4, 108))
	await snap("16_aldeia_alto")
	cam.position = Vector3(45, 52, 275)
	cam.look_at(Vector3(0, 24, 326))
	await snap("17_castelo_alto")
	quit()
