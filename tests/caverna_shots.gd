extends SceneTree
## Fotos do Caverna das Profundezas: godot -s res://tests/caverna_shots.gd -- <pasta> [letras]
## No lugar das letras, nomes escolhidos: c1,c6,v2
## Letras: p = plantas (sem teto), c = a pe, na altura do jogador, e = C1 (entrada), g = C2 (gruta solar), n = C3 (mina).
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
	if "e" in want:  # C1, o tunel de entrada: indo e voltando
		await at("e1_boca", 0, 118.5, Vector2(4, 110))
		await at("e2_estreito", 4, 111, Vector2(5, 104))
		await at("e3_curva", 4.5, 105.5, Vector2(-4, 97))
		await at("e4_meio", -3, 98.5, Vector2(3, 88))
		await at("e5_fim", 2.6, 88, Vector2(1, 72))
		await at("e6_volta_fim", 1, 80, Vector2(3, 90))
		await at("e7_volta_meio", -1, 93, Vector2(-4, 100))
		await at("e8_volta_boca", 5, 107, Vector2(1, 118))
	if "k" in want:  # C1 de perto
		cam.fov = 55.0
		await fly("k1_escoras", Vector3(2.6, 15.8, 111.8), Vector3(7.0, 15.2, 109.0))
		await fly("k2_cunha", Vector3(3.4, 15.4, 107.6), Vector3(1.6, 13.7, 108.2))
		await fly("k3_riscos", Vector3(-2.6, 15.8, 97.4), Vector3(1.0, 12.6, 91.0))
		await fly("k4_lanterna", Vector3(-3.2, 15.3, 98.6), Vector3(-6.0, 14.8, 96.0))
	if "g" in want:  # C2, a gruta solar
		await at("g1_chegada", 0.5, 79.5, Vector2(-4, 62), INF, 0.02)
		await at("g2_lagoa", 3, 69, Vector2(-8, 60), INF, -0.14)
		await at("g3_cachoeira", 1, 62, Vector2(-12, 70), INF, 0.08)
		await at("g4_oposto", -2, 56, Vector2(14, 66), INF, 0.02)
		await at("g5_volta", 6, 50, Vector2(-6, 70), INF, 0.06)
		await at("g6_degraus", -5, 71, Vector2(-15, 76), INF, 0.02)
	if "m" in want:  # C2 de perto
		cam.fov = 55.0
		await fly("m1_margem", Vector3(-1.0, 15.4, 52.5), Vector3(-8.0, 11.8, 60.0))
		await fly("m2_queda", Vector3(-1.0, 15.2, 67.0), Vector3(-13.0, 13.4, 70.0))
	if "n" in want:  # C3, a mina
		await at("n1_chegada", -29, 62.5, Vector2(-56, 44), INF, -0.04)
		await at("n2_piso", -44, 53, Vector2(-66, 42), INF, -0.02)
		await at("n3_triagem", -48, 45, Vector2(-60, 56), INF, -0.06)
		await at("n4_vala", -58, 40, Vector2(-70, 58), INF, -0.16)
		await at("n5_alto", -55, 54.3, Vector2(-62, 40), 12.3, -0.22)
		await at("n6_recuo", -48, 38, Vector2(-62, 38), 12.3, -0.08)
		await at("n7_volta", -56, 48, Vector2(-34, 56), INF, 0.04)
	if "o" in want:  # C3 de perto
		cam.fov = 55.0
		await fly("o1_triagem", Vector3(-45.0, 10.6, 58.6), Vector3(-49.6, 8.6, 65.0))
		await fly("o2_veio", Vector3(-52.6, 10.0, 60.2), Vector3(-50.6, 9.2, 66.0))
		await fly("o3_recuo", Vector3(-55.5, 13.9, 53.2), Vector3(-51.6, 12.6, 54.8))
		await fly("o5_cristais", Vector3(-53.6, 10.2, 63.4), Vector3(-50.4, 9.3, 66.4))
		await fly("o4_marcas", Vector3(-38.6, 11.8, 56.0), Vector3(-47.5, 8.0, 62.0))
	if "q" in want:  # C4, as ametistas
		await at("q1_chegada", 0, 22, Vector2(9, 1), INF, 0.04)
		await at("q2_fratura", 2, 11, Vector2(14, 0), INF, 0.1)
		await at("q3_mineracao", -6, 14, Vector2(-18, 10), INF, -0.02)
		await at("q4_volta", 0, -1, Vector2(-4, 22), INF, 0.06)
	if "d" in want:  # C4 de perto
		cam.fov = 55.0
		await fly("d1_drusas", Vector3(4.0, 12.2, 6.0), Vector3(15.0, 10.8, 4.0))
		var n := 0
		for node: Node3D in root.find_children("c4_encaixe_*", "MeshInstance3D", true, false):
			if node.name in ["c4_encaixe_0", "c4_encaixe_20"]:
				await fly("d%d_encaixe" % (2 + n), node.global_position + node.global_basis.z * 3.0 + Vector3(0.6, 0.3, 0.0), node.global_position - Vector3.UP * 0.5)
				n += 1
	if "r" in want:  # C5, a prisao
		cam.fov = 38.0
		await fly("r1_grades", Vector3(50.6, 11.9, 51.6), Vector3(51.7, 10.6, 59.0))
		cam.fov = 65.0
		await at("r2_corredor", 43.0, 50.2, Vector2(62, 50.4), INF, -0.02)
		cam.fov = 55.0
		await fly("r3_preso", Vector3(51.2, 11.75, 56.2), Vector3(51.6, 10.6, 60.0))
	if "s" in want:  # C5, as celas abertas
		cam.fov = 65.0
		await fly("s1_palha", Vector3(45.0, 12.0, 55.4), Vector3(45.3, 10.0, 58.8))
		await fly("s2_marcas", Vector3(59.2, 11.7, 55.5), Vector3(55.8, 11.3, 57.4))
		await fly("s3_cobertor", Vector3(64.5, 12.0, 55.4), Vector3(64.6, 10.0, 58.4))
		await fly("s4_partida", Vector3(48.2, 12.0, 44.6), Vector3(48.0, 10.4, 40.0))
	if "t" in want:  # C6, as estalactites
		await at("t1_chegada", 66, 27, Vector2(58, -4), INF, 0.08)
		await at("t2_meio", 66, 12, Vector2(54, -2), INF, 0.14)
		cam.fov = 60.0
		await fly("t3_teia", Vector3(53.0, 8.6, 13.0), Vector3(51.0, 10.2, 4.0))
		await fly("t4_fio", Vector3(62.0, 9.5, 24.0), Vector3(62.0, 14.0, 6.0))
	if "u" in want:  # C7, o ninho
		await at("u1_chegada", -61, 16, Vector2(-64, -4), INF, 0.1)
		await at("u2_meio", -59, 3, Vector2(-70, -9), INF, 0.02)
		await at("u3_volta", -58, -5, Vector2(-64, 12), INF, 0.12)
	if "w" in want:  # C7 de perto
		cam.fov = 60.0
		await fly("w1_ovos", Vector3(-64.5, 7.6, -6.0), Vector3(-69.0, 5.3, -10.0))
		await fly("w2_cesto", Vector3(-57.5, 7.0, 8.0), Vector3(-55.3, 5.4, 11.4))
	if "v" in want:  # C8, o lago
		cam.fov = 70.0
		await fly("v1_varanda", Vector3(23.0, 8.8, -42.0), Vector3(-10.0, 0.5, -48.0))
		await fly("v2_margem", Vector3(2.0, 3.6, -22.0), Vector3(-6.0, 3.5, -55.0))
		await fly("v3_coletor", Vector3(-9.0, 3.2, -35.0), Vector3(-15.0, 1.6, -37.0))
	if "x" in want:  # C10, o laboratorio
		cam.fov = 68.0
		await fly("x1_sala", Vector3(-41.2, 3.4, -51.0), Vector3(-49.0, 2.0, -53.5))
		await fly("x2_mesa", Vector3(-45.4, 3.5, -53.6), Vector3(-46.4, 1.9, -56.4))
		await fly("x3_planta", Vector3(-47.0, 3.0, -52.0), Vector3(-51.0, 2.9, -52.0))
	if "y" in want:  # C9, o santuario
		cam.fov = 60.0
		await fly("y1_da_ponte", Vector3(0.0, 5.2, -84.0), Vector3(0.0, 9.0, -130.0))
		await fly("y2_arena", Vector3(-7.0, 4.6, -108.0), Vector3(1.5, 9.5, -132.0))
		await fly("y3_conselheiro", Vector3(1.6, 3.3, -119.0), Vector3(-0.3, 3.0, -124.0))
		await fly("y4_aranha", Vector3(5.0, 9.0, -120.0), Vector3(-0.5, 14.0, -136.0))
	if "z" in want:  # C11 e C12
		cam.fov = 70.0
		await fly("z1_ponte", Vector3(1.0, 3.6, -64.5), Vector3(-0.8, 2.6, -90.0))
		await fly("z2_bainha", Vector3(0.2, 4.1, -81.0), Vector3(2.3, 2.6, -83.2))
		await fly("z3_portao", Vector3(0.0, 4.4, -125.0), Vector3(1.6, 4.2, -135.0))
	if "j" in want:  # C13, os tuneis
		cam.fov = 75.0
		for q: Array in [["j1_minerio", -24.0, 65.0, -36.0, 57.0], ["j2_crosta", 4.5, 35.0, 1.0, 22.0], ["j3_ferro", 28.0, 62.5, 40.0, 52.0],
				["j4_fios", -69.0, 27.0, -61.0, 13.0], ["j5_agua", 7.5, -13.0, 3.0, -25.0], ["j6_ferro2", 73.0, 46.0, 76.0, 35.0]]:
			var from := Vector3(q[1], v.ground(q[1], q[2]) + 2.7, q[2])
			await fly(q[0], from, Vector3(q[3], v.ground(q[3], q[4]) + 1.0, q[4]))
	if "h" in want:  # C9 depois da primeira vitoria (Aranha solta)
		v.decor.set_state(1)
		cam.fov = 60.0
		await fly("h1_da_ponte", Vector3(0.0, 5.2, -84.0), Vector3(0.0, 6.0, -125.0))
		await fly("h2_arena", Vector3(-9.0, 5.5, -105.0), Vector3(1.0, 3.5, -118.0))
		v.decor.set_state(0)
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
