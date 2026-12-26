extends SceneTree
## Fotos do Vale das Serpentes: godot -s res://tests/vale_shots.gd -- <pasta> [nomes separados por virgula] [serpentes|abrigo]
var game: Game
var out := "user://"
var only: PackedStringArray = []
var cam: Camera3D

func _initialize() -> void:
	var a := OS.get_cmdline_user_args()
	if a.size() > 0: out = a[0]
	if a.size() > 1 and a[1] != "": only = a[1].split(",")
	Game.map = a[2] if a.size() > 2 else "serpentes"
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	run()

func snap(n: String) -> void:
	# sem placa de video cada quadro custa caro: so desenha na hora da foto (rodar com --fixed-fps 60)
	root.disable_3d = false
	RenderingServer.render_loop_enabled = true
	for i in 3:
		await process_frame
	var vp := root.get_viewport_rid()
	var info := func(what: int) -> int: return RenderingServer.viewport_get_render_info(vp, RenderingServer.VIEWPORT_RENDER_INFO_TYPE_VISIBLE, what)
	print("%s: %d desenhos, %d triangulos" % [n, info.call(RenderingServer.VIEWPORT_RENDER_INFO_DRAW_CALLS_IN_FRAME), info.call(RenderingServer.VIEWPORT_RENDER_INFO_PRIMITIVES_IN_FRAME)])
	root.get_texture().get_image().save_jpg("%s/%s.jpg" % [out, n], 0.9)
	RenderingServer.render_loop_enabled = false
	root.disable_3d = true

func fly(n: String, from: Vector3, to: Vector3, fov := 50.0) -> void:
	if not only.is_empty() and not n in only: return
	cam.fov = fov
	cam.make_current()
	cam.look_at_from_position(from, to)
	await snap(n)

## A pe, com a camera do jogo.
func at(n: String, x: float, z: float, to: Vector2, pitch := -0.12) -> void:
	if not only.is_empty() and not n in only: return
	var p := game.player
	game.rig.cam.make_current()
	p.global_position = Vector3(x, game.valley.ground(x, z) + 0.25, z)
	p.velocity = Vector3.ZERO
	p.facing = atan2(to.x - x, to.y - z)
	game.rig.yaw = p.facing + PI
	game.rig.pitch = pitch
	game.rig.follow = p.global_position
	await create_timer(0.5).timeout
	await snap(n)

func run() -> void:
	root.disable_3d = true
	RenderingServer.render_loop_enabled = false
	await create_timer(0.8).timeout
	print("aberto em %d ms" % Time.get_ticks_msec())
	print("montagem: %d ms %s" % [game.valley.build_ms, game.valley.times])
	game.hud.visible = false
	cam = Camera3D.new()
	cam.far = 1500.0
	root.add_child(cam)
	if Game.map == "abrigo":
		await at("a1_ponte", 0, 66, Vector2(-30, 71))
		await at("a2_tronco", -34, 70.5, Vector2(-43, 72.6))
		await at("a3_recanto", -47.5, 76.5, Vector2(-49.5, 84))
		await at("a4_fresta", -54.5, 83.5, Vector2(-48.5, 84))
		await fly("a6_portal", Vector3(-51.9, 6.4, 82.4), Vector3(-48.5, 5.6, 84.1), 50.0)
		await fly("a5_alto", Vector3(-68, 16, 78), Vector3(-46, 4, 82))
		quit()
		return
	var env: Environment = (game.valley.find_children("*", "WorldEnvironment", true, false)[0] as WorldEnvironment).environment
	env.fog_density *= 0.12
	game.valley.set_process(false)
	for g in game.valley.find_children("*", "GeometryInstance3D", true, false):
		if only.is_empty() or "m1_alto" in only:
			g.visible = true
	await fly("m1_alto", Vector3(0, 105, 6), Vector3(0, 0, -62), 55.0)
	game.valley._see(game.valley.sector)
	game.valley.set_process(true)
	env.fog_density /= 0.12
	await at("v1_chegada", 0, -12, Vector2(1, -24))
	await at("v1_saida", 0, -10.5, Vector2(0, -5))
	await at("v2_clareira", 0, -27.5, Vector2(0, -44))
	await at("v2_cauda", 0, -38, Vector2(0, -44))
	await at("w_trilha", -14, -31.2, Vector2(-24, -35))
	await at("v3_pocos", -29.6, -47, Vector2(-41, -58))
	await at("v3_dentro", -24.5, -53, Vector2(-43, -54))
	await at("v4_subida", 13, -31.2, Vector2(24, -35))
	await at("v4_arvore", 31, -47.5, Vector2(26, -62))
	await at("x_abrigo", 36, -67.5, Vector2(36.5, -75))
	await at("v5_garganta", 0, -58, Vector2(0, -75))
	await at("v6_lago", 0, -73, Vector2(0, -93))
	await at("v6_disco", 2, -83, Vector2(-1, -112))
	await at("v7_altar", 0, -110, Vector2(0, -119))
	await fly("m2_altar", Vector3(3.2, 11.4, -115.4), Vector3(0, 9.4, -119.4))
	await fly("m3_lago", Vector3(0, 24, -66), Vector3(0, 4, -97))
	quit()
