extends SceneTree
## Fotos de Rocca Bellavalle: godot -s res://tests/abrigo_shots.gd -- <pasta> [letras]
## No lugar das letras, nomes escolhidos: c1,c6,v2
## Letras: v = os angulos das imagens de referencia, a = a pe, r = ruas, b = bosque.
var game: Game
var out := "user://"
var want := "va"
var cam: Camera3D
var only: PackedStringArray = []

func skip(n: String) -> bool:
	return not only.is_empty() and not n.get_slice("_", 0) in only

func _initialize() -> void:
	var a := OS.get_cmdline_user_args()
	if a.size() > 0: out = a[0]
	if a.size() > 1: want = a[1]
	if "," in want or want.length() == 2 and want[1].is_valid_int():
		only = want.split(",")
	Game.map = "abrigo"
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	run()

func snap(n: String) -> void:
	root.disable_3d = false  # so desenha o 3D na hora da foto
	for i in 2:
		await process_frame
	var vp := root.get_viewport_rid()
	print("%s: %d desenhos, %d triangulos" % [n, RenderingServer.viewport_get_render_info(vp, RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE, RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME), RenderingServer.viewport_get_render_info(vp, RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE, RenderingServer.VIEWPORT_RENDER_INFO_PRIMITIVES_IN_FRAME)])
	root.get_texture().get_image().save_png("%s/%s.png" % [out, n])
	root.disable_3d = true

func fly(n: String, from: Vector3, to: Vector3) -> void:
	if skip(n):
		return
	cam.make_current()
	cam.look_at_from_position(from, to)
	await snap(n)

func at(n: String, x: float, z: float, to: Vector2, y := INF, pitch := -0.12) -> void:
	if skip(n):
		return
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

func run() -> void:
	root.disable_3d = true
	await create_timer(0.6).timeout
	var v := game.valley as Abrigo
	print("montagem: %d ms %s" % [v.build_ms, v.times])
	game.hud.visible = false
	game.help_time = 0.01
	cam = Camera3D.new()
	cam.far = 1500.0
	cam.fov = 50.0
	root.add_child(cam)
	if "v" in want:
		await fly("v1_do_alto", Vector3(-58, 72, 118), Vector3(6, 12, -62))
		await fly("v2_de_frente", Vector3(0, 7.5, 84), Vector3(0, 17, -40))
		await fly("v3_planta", Vector3(0, 132, 70), Vector3(0, 4, -44))
		await fly("v4_do_cais", Vector3(-59, 6.0, 1.5), Vector3(-8, 13, -24))
		await fly("v5_do_pasto", Vector3(-46, 63, -106), Vector3(40, 10, -30))
		await fly("v7_rochas", Vector3(-6, 34, 2), Vector3(14, 12, -66))
		await fly("v8_rochas_leste", Vector3(112, 34, 8), Vector3(66, 14, -58))
		await fly("v6_lado", Vector3(150, 40, 50), Vector3(20, 14, -50))
	if "a" in want:
		await at("a1_ponte", 0, 58, Vector2(0, -10), 5.2)
		await at("a2_praca", -2, -24, Vector2(4, -60), INF, 0.05)
		await at("a3_escadaria", 5, -53, Vector2(24, -80), INF, 0.15)
		await at("a4_gruta", 9, -86, Vector2(50, -100), INF, 0.12)
		await at("a5_arena", -50, -66, Vector2(-64, -60), INF, 0.05)
		await at("a6_borda", 0, -118, Vector2(20, 0), INF, -0.3)
	if "e" in want:
		await fly("e1_subida_oeste", Vector3(-34, 50, -66), Vector3(-66, 42, -100))
		await fly("e2_subida_leste", Vector3(108, 24, -34), Vector3(140, 15, -54))
		await at("e3_pe_da_subida", -50, -91, Vector2(-66, -100), INF, 0.25)
		await fly("e4_lado_oeste", Vector3(-20, 40, 40), Vector3(-90, 18, -40))
		await fly("e5_lado_leste", Vector3(60, 40, 50), Vector3(142, 14, -50))
		await fly("e6_geral", Vector3(10, 110, 140), Vector3(20, 10, -50))
	if "b" in want:
		await at("b1_bosque", 4, 84, Vector2(40, 96), INF, 0.08)
		await at("b2_bosque_vila", 14, 96, Vector2(-4, 0), INF, 0.05)
		await fly("b3_bosque_alto", Vector3(-20, 34, -4), Vector3(10, 4, 95))
	if "r" in want:
		await at("r1_ladeira_oeste", -58, -25, Vector2(-70, -34), INF, 0.1)
		await at("r2_sobe_desce", -69.5, -42, Vector2(-41, -42), INF, -0.02)
		await at("r3_leste", 60, -30, Vector2(69, -50), INF, 0.1)
		await at("r4_leste_alto", 81.5, -40, Vector2(96, -56), INF, 0.1)
		await at("r5_viela", -40.5, -40, Vector2(-39.5, -62), INF, 0.1)
		await at("r6_do_alto", 18, -62, Vector2(6, -40), INF, -0.15)
	print("fim")
	quit()
