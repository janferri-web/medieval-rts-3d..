extends SceneTree
## Fotos do Caverna das Profundezas: godot -s res://tests/caverna_shots.gd -- <pasta> [letras]
## No lugar das letras, nomes escolhidos: c1,c6,v2
## Letras: p = plantas (sem teto), c = a pe, na altura do jogador.
var game: Game
var out := "user://"
var want := "pc"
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
	Game.map = "caverna"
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
	var v := game.valley as Caverna
	print("montagem: %d ms %s" % [v.build_ms, v.times])
	game.hud.visible = false
	game.help_time = 0.01
	cam = Camera3D.new()
	cam.far = 1500.0
	cam.fov = 50.0
	root.add_child(cam)
	if "p" in want:
		cam.far = 900.0
		(game.valley as Caverna).show_from(Vector3.INF)
		game.valley.set_process(false)
		await fly("p1_planta", Vector3(-4, 212, -12.0), Vector3(-4.1, 0, -12.0))
		await fly("p2_lago_alto", Vector3(-22, 16, -28), Vector3(6, 0, -70))
	game.valley.set_process(true)
	if "c" in want:
		await at("c01_entrada", 0, 117, Vector2(6, 108))
		await at("c02_gruta_solar", 1, 82, Vector2(-2, 50), INF, 0.1)
		await at("c03_mina", -42, 51, Vector2(-66, 46), INF, 0.05)
		await at("c04_mina_alto", -54, 50, Vector2(-54, 30), 12.3)
		await at("c05_ametistas", 1, 26, Vector2(0, 0), INF, 0.1)
		await at("c06_prisao", 42, 50, Vector2(70, 50), INF, 0.02)
		await at("c07_estalactitas", 66, 26, Vector2(60, 0), INF, 0.08)
		await at("c08_ninho", -61, 14, Vector2(-60, -10), INF, 0.05)
		await at("c09_lago", 3, -24, Vector2(0, -80), INF, 0.05)
		await at("c10_varanda", 34, -34, Vector2(0, -60), INF, -0.1)
		await at("c11_ponte", 0, -72, Vector2(0, -112), 1.75, 0.05)
		await at("c12_arena", 0, -99, Vector2(0, -130), INF, 0.1)
	print("fim")
	quit()
