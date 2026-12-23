extends SceneTree
## Fotos do Vale das Pedras Altas: godot -s res://tests/pedras_shots.gd -- <pasta> [letras]
## Letras: v = vistas de cima, p = penhascos, c = a pe, i = por dentro, s = subterraneo e navio.
var game: Game
var out := "user://"
var want := "vpcis"
var cam: Camera3D

func _initialize() -> void:
	var a := OS.get_cmdline_user_args()
	if a.size() > 0: out = a[0]
	if a.size() > 1: want = a[1]
	Game.map = "pedras"
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	run()

func snap(n: String) -> void:
	for i in 3:
		await process_frame
	var vp := root.get_viewport_rid()
	print("%s: %d desenhos, %d triangulos" % [n, RenderingServer.viewport_get_render_info(vp, RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE, RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME), RenderingServer.viewport_get_render_info(vp, RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE, RenderingServer.VIEWPORT_RENDER_INFO_PRIMITIVES_IN_FRAME)])
	root.get_texture().get_image().save_png("%s/%s.png" % [out, n])

func fly(n: String, from: Vector3, to: Vector3) -> void:
	cam.make_current()
	cam.look_at_from_position(from, to)
	await snap(n)

func at(n: String, x: float, z: float, to: Vector2, y := INF, pitch := -0.12) -> void:
	var p := game.player
	game.rig.cam.make_current()
	p.global_position = Vector3(x, (game.valley.ground(x, z) if y == INF else y) + 0.15, z)
	p.velocity = Vector3.ZERO
	p.facing = atan2(to.x - x, to.y - z)
	game.rig.yaw = p.facing + PI
	game.rig.pitch = pitch
	game.rig.follow = p.global_position
	await create_timer(0.5).timeout
	await snap(n)

func inside(n: String, id: String, q: Vector3, to: Vector3, pitch := -0.18) -> void:
	var r: Transform3D = game.valley.rooms[id]["at"]
	var a := r * q
	var b := r * to
	await at(n, a.x, a.z, Vector2(b.x, b.z), a.y, pitch)

func run() -> void:
	await create_timer(0.6).timeout
	var v := game.valley as PedrasAltas
	print("montagem: %d ms %s" % [v.build_ms, v.times])
	game.hud.visible = false
	game.help_time = 0.01
	cam = Camera3D.new()
	cam.far = 1500.0
	cam.fov = 60.0
	root.add_child(cam)
	if "v" in want:
		await fly("v1_geral", Vector3(-20, 85, -75), Vector3(5, 0, 130))
		await fly("v2_vilarejo", Vector3(5, 32, 150), Vector3(-60, 5, 200))
		await fly("v3_pedras", Vector3(-50, 40, 40), Vector3(-112, 14, 88))
		await fly("v4_pastagens", Vector3(40, 38, 160), Vector3(105, 4, 235))
		await fly("v5_naufragio", Vector3(-10, 22, 28), Vector3(20, -4, 60))
	if "p" in want:
		await fly("p1_penhascos", Vector3(20, 62, 232), Vector3(-62, 14, 298))
		await fly("p2_de_lado", Vector3(-110, 48, 238), Vector3(-50, 14, 300))
		await at("p3_rampa", -99, 243, Vector2(-94, 270))
		await at("p4_ponte", -79, 273, Vector2(-56, 285), 15.5)
		await at("p5_desfiladeiro", -74, 281, Vector2(-77, 309))
		await at("p6_mirante", -96, 314, Vector2(-40, 200), 33.5)
	if "c" in want:
		await at("c1_inicio", -70, 4, Vector2(-40, 90))
		await at("c2_trilha", -72, 42, Vector2(-86, 60))
		await at("c3_gruta", -104, 69, Vector2(-117, 71))
		await at("c4_portal", -67, 94, Vector2(-70, 118))
		await at("c5_entrada_vila", -57, 160, Vector2(-54, 190))
		await at("c6_praca", -47, 184, Vector2(-62, 215))
		await at("c7_pier", -6, 187, Vector2(24, 60), 1.8)
		await at("c8_ponte", 2, 240, Vector2(60, 239))
		await at("c9_estabulo", 98, 206, Vector2(100, 220))
	if "i" in want:
		await inside("i1_taverna", "taverna", Vector3(0.9, 0.1, 3.3), Vector3(1.6, 0, -4))
		await inside("i2_taverna_cima", "taverna", Vector3(-3.6, 3.3, -3.4), Vector3(3, 3, 1))
		await inside("i3_anciao", "anciao", Vector3(1.0, 0.1, 3.8), Vector3(1.6, 0, -4))
		await inside("i4_pescador", "pescador", Vector3(0.9, 0.1, 3.0), Vector3(1.4, 0, -4))
		await inside("i5_igreja", "igreja", Vector3(0, 0.1, 5.5), Vector3(0, 0, -6))
		await inside("i6_estabulo", "estabulo", Vector3(0, 0.1, 4.0), Vector3(0, 0, -4))
		await inside("i7_padeiro", "padeiro", Vector3(0.9, 0.1, 3.2), Vector3(0.4, 0, -4))
	if "s" in want:
		await inside("s1_porao_taverna", "porao_taverna", Vector3(-1.0, 0.1, 3.4), Vector3(3, 0, -3))
		await inside("s2_cripta", "cripta", Vector3(1.4, 0.1, 5.5), Vector3(0.6, 0, -6))
		await at("s3_poco", -50, 187.6, Vector2(-54, 190), 1.4)
		await at("s4_boca_cais", -14, 184, Vector2(-21, 181))
		await at("s5_gruta", -122, 71.5, Vector2(-135, 78), 13.1)
		await at("s6_gruta_fundo", -146, 77, Vector2(-152, 73), 12.0)
		cam.fov = 75.0
		await fly("s7_navio_fora", Vector3(38, -3.0, 38), Vector3(20, -5, 60))
		var w := v.wreck_at
		await fly("s8_navio_dentro", w * Vector3(0.6, 2.8, 12.0), w * Vector3(0, 1.8, -8))
	if "w" in want:  # sala do poco e juncoes dos tuneis
		cam.fov = 80.0
		await fly("w1_sala", Vector3(-54, 3.2, 188), Vector3(-54, 2.0, 195))
		await fly("w2_piso", Vector3(-54, 3.7, 190), Vector3(-51, 1.4, 188.5))
		await fly("w3_tunel", Vector3(-48.5, 2.9, 187), Vector3(-54, 1.6, 190))
		await fly("w4_boca", Vector3(-108, 15, 70), Vector3(-120, 14.3, 71.3))
	print("fim")
	quit()
