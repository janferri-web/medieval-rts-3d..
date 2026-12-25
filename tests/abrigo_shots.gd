extends SceneTree
## Fotos de Rocca Bellavalle: godot -s res://tests/abrigo_shots.gd -- <pasta> [letras]
## No lugar das letras, nomes escolhidos: c1,c6,v2
## Letras: v = os angulos das imagens de referencia, a = a pe, r = ruas, b = bosque,
## w = rio (dentro e fora da agua).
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
	if game.life:
		game.life._near_only()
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

func inn(n: String, p: Vector3, to: Vector2, pitch := -0.12) -> void:
	await at(n, p.x, p.z, to, p.y, pitch)

## Camera solta, dentro d'agua.
func dive(n: String, p: Vector3, to: Vector3) -> void:
	if not skip(n):
		game.set_process(false)
		(game.valley as Abrigo).under_water(1.0)
		await fly(n, p, to)
		game.set_process(true)

func swim(n: String, p: Vector3, to: Vector2, pitch: float) -> void:
	if skip(n):
		return
	game.player.global_position = p
	game.player._start_swim()
	game.player.diving = true
	game.player.samurai.play("Swim_Fwd", 0.0)
	game.player.loco_anim = "Swim_Fwd"
	await at(n, p.x, p.z, to, p.y - 0.15, pitch)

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
		await fly("vw1_praca", Vector3(1.5, 8.6, -21), Vector3(-1, 4.0, -40))
		await fly("vw2_fonte", Vector3(8.0, 7.0, -30), Vector3(-2, 4.2, -37))
		await fly("vw3_mercado", Vector3(9.0, 6.2, -1.5), Vector3(30, 3.6, -11))
		await fly("vw4_barracas", Vector3(17.0, 6.0, -29), Vector3(30, 3.6, -22))
		await fly("vw5_rua_poente", Vector3(-17.0, 6.4, -28.0), Vector3(-42, 5.0, -27))
		await fly("vw6_rua_norte", Vector3(-3.0, 7.4, -40), Vector3(-22, 6.0, -52))
		await fly("vw7_varal", Vector3(-48.6, 7.0, -13.0), Vector3(-48.0, 7.2, -26.0))
		await fly("vx1_varal_cais", Vector3(-30.0, 6.0, -2.0), Vector3(-29.0, 6.6, -16.0))
		for e: Array in [["vy1_tijolo", 6], ["vy2_caido", 9], ["vy3_caido", 10], ["vy4_tijolo", 14], ["vy5_reboco", 0], ["vy6_casa", 20], ["vy7_palha", 2], ["vy8_enxaimel", 4]]:
			var ht := v.house_at(e[1])
			var hl: float = Abrigo.HOUSES[e[1]][3] / 2.0
			await fly(e[0], ht * Vector3(3.4, 3.2, hl + 7.5), ht * Vector3(0, 2.6, hl))
		await fly("vz1_moinho", Vector3(-57.0, 7.0, 3.5), Vector3(-68.0, 3.6, -5.0))
		await fly("vz2_estaleiro", Vector3(-39.0, 6.4, 3.0), Vector3(-48.0, 3.6, -11.0))
		await fly("vz3_forja", Vector3(-28.0, 5.8, 1.0), Vector3(-33.0, 4.2, -9.0))
		await fly("vz4_taverna", Vector3(-11.0, 7.0, 3.0), Vector3(-21.0, 6.0, -10.0))
		await fly("vz5_armazem", Vector3(52.0, 7.5, 3.0), Vector3(63.0, 5.5, -10.0))
		await fly("vz6_estabulo", Vector3(3.0, 21.5, -58.0), Vector3(-8.0, 18.5, -69.0))
		await fly("vz7_roda", Vector3(-80.0, 6.5, 8.5), Vector3(-70.0, 3.0, -3.0))
		await fly("vz8_baias", Vector3(-2.0, 20.6, -61.5), Vector3(-10.0, 17.8, -70.0))
		await fly("vz9_serraria", Vector3(-43.0, 5.4, -3.0), Vector3(-50.0, 3.2, -12.0))
		# etapa 4: a altura vem do chao, mais `h`
		var g := func(x: float, z: float, h: float) -> Vector3: return Vector3(x, v.ground(x, z) + h, z)
		await fly("ve1_escadaria", g.call(-2.0, -38.0, 6.0), g.call(10.0, -58.0, 1.5))
		await fly("ve2_escadaria_alto", g.call(17.0, -68.0, 8.0), g.call(7.0, -84.0, 1.0))
		await fly("ve3_prefeitura", Vector3(30.0, 15.0, -16.5), Vector3(46.0, 13.0, -32.0))
		await fly("ve4_sobrado", Vector3(12.0, 13.5, -23.0), Vector3(17.0, 10.5, -39.0))
		await fly("ve5_arena", Vector3(-43.0, 29.0, -52.0), Vector3(-62.0, 16.5, -66.0))
		await fly("ve6_torreao", Vector3(-33.0, 34.0, -66.0), Vector3(-50.0, 31.0, -83.0))
		await fly("ve7_abadia", Vector3(70.0, 38.0, -60.0), Vector3(55.0, 33.0, -84.0))
		await fly("ve8_claustro", Vector3(24.0, 35.0, -60.0), Vector3(28.0, 30.0, -84.0))
		await fly("ve9_jardim", Vector3(40.0, 45.0, -73.0), Vector3(27.0, 27.0, -91.0))
		await fly("vf1_jardim", Vector3(20.0, 33.0, -81.0), Vector3(31.0, 27.0, -89.0))
		await fly("vf2_degraus", g.call(9.0, -69.0, 3.2), g.call(7.0, -82.0, 2.0))
		await fly("vf3_oratorio", g.call(3.0, -44.0, 3.0), g.call(14.0, -58.0, 1.0))
		await fly("vf4_arena_dentro", Vector3(-48.0, 19.6, -60.0), Vector3(-68.0, 16.6, -66.0))
		await fly("vf5_torreao_pe", Vector3(-37.0, 27.0, -68.0), Vector3(-51.0, 24.0, -81.0))
		await fly("vf6_arcada", Vector3(34.0, 9.6, -22.5), Vector3(40.0, 8.4, -31.0))
		await fly("vf7_cemiterio", Vector3(80.0, 34.0, -80.0), Vector3(70.0, 28.0, -90.0))
		await fly("vf8_entrada_arena", Vector3(-35.0, 21.0, -55.0), Vector3(-52.0, 18.0, -61.0))
		await fly("vg1_lasca", g.call(68.0, -101.0, 2.2), g.call(79.0, -87.0, 3.0))
		# etapa 5
		await fly("vg2_casas_atras", Vector3(-44.0, 17.0, -52.0), Vector3(-52.0, 7.0, -36.0))
		await fly("vg3_casas_lado", Vector3(72.0, 17.0, -12.0), Vector3(97.0, 9.0, -28.0))
		await fly("vg4_casas_fundo", Vector3(108.0, 25.0, -68.0), Vector3(94.0, 12.0, -48.0))
		await fly("vg5_pasto", Vector3(38.0, 68.0, -112.0), Vector3(8.0, 57.0, -138.0))
		await fly("vg6_carvalho", g.call(-8.0, -118.0, 6.0), g.call(-24.0, -130.0, 4.0))
		await fly("vg7_pasto_alto", Vector3(-10.0, 92.0, -100.0), Vector3(2.0, 57.0, -148.0))
		await fly("vg8_mata_trilha", g.call(-6.0, 68.0, 3.4), g.call(20.0, 88.0, 1.0))
		await fly("vg9_mata_meio", g.call(40.0, 98.0, 4.5), g.call(62.0, 90.0, 1.0))
		await fly("vg10_margem", Vector3(20.0, 9.0, 40.0), Vector3(30.0, 3.0, 74.0))
		await fly("vh1_curral", g.call(20.0, -119.0, 6.0), g.call(38.0, -137.0, 0.5))
		await fly("vh2_cabana", g.call(8.0, -117.0, 4.0), g.call(15.0, -133.0, 2.0))
		await fly("vh3_horta", g.call(9.0, -121.0, 5.5), g.call(-5.0, -137.0, 0.5))
		await fly("vh4_lenhador", g.call(28.0, 95.0, 4.0), g.call(35.0, 106.0, 0.8))
		await fly("vh5_capela", g.call(-24.0, 79.0, 4.5), g.call(-30.0, 90.0, 1.8))
		await fly("vh6_carroca", g.call(76.0, 95.0, 3.6), g.call(83.0, 103.0, 0.5))
		await fly("vh7_toras", g.call(26.0, 101.0, 2.6), g.call(31.0, 104.0, 0.6))
		await fly("vh8_borda", Vector3(-36.0, 17.0, -52.0), Vector3(-46.0, 13.0, -46.0))
		for e: Array in [["vh9_lado", 1, 1.0], ["vh10_fundos", 23, -1.0]]:
			var ht := v.house_at(e[1])
			var hw: float = Abrigo.HOUSES[e[1]][2] / 2.0
			var hl: float = Abrigo.HOUSES[e[1]][3] / 2.0
			await fly(e[0], ht * Vector3(hw + 6.5, 5.0, e[2] * (hl + 5.5)), ht * Vector3(0, 3.0, 0))
		for e: Array in [["vt1_amanhecer", 6.4], ["vt2_manha", 8.5], ["vt3_meiodia", 12.0], ["vt4_tarde", 15.6], ["vt5_dourada", 17.2], ["vt6_entardecer", 17.7], ["vt7_azul", 18.8], ["vt8_noite", 22.0]]:
			if skip(e[0]):
				continue
			Game.hour = e[1]
			v.cycle.apply()
			await fly(e[0], Vector3(-30, 22, 14), Vector3(8, 8, -50))
		for e: Array in [["vu1_rua", 22.0, "rua"], ["vu2_pasto", 22.0, "pasto"], ["vu3_entardecer_rua", 17.9, "rua"]]:
			if skip(e[0]):
				continue
			Game.hour = e[1]
			v.cycle.apply()
			if e[2] == "rua":
				await at(e[0], 2.0, -24.0, Vector2(-2.0, -48.0), INF, -0.06)
			else:
				await fly(e[0], g.call(8.0, -117.0, 4.0), g.call(22.0, -134.0, 1.5))
		for e: Array in [["vs1_ceu_entardecer", 17.9, Vector3(0, 14, -20), Vector3(60, 26, 20)], ["vs2_ceu_noite", 23.0, Vector3(0, 14, -40), Vector3(-30, 42, 30)]]:
			if skip(e[0]):
				continue
			Game.hour = e[1]
			v.cycle.apply()
			await fly(e[0], e[2], e[3])
		Game.hour = 15.6
		v.cycle.apply()
		for e: Array in [["vv1_casa", v.house_at(7) * Vector3(-1, 0.1, 1), Vector2(-18, -34)], ["vv2_porao", v.house_at(7) * Vector3(-2, -Homes.DEEP, 1), Vector2(-18, -34)], ["vv3_doca", Abrigo.HALL + Vector3(-1.5, 0, -4), Vector2(4, -28)], ["vv4_gruta", Vector3(45, 31.7, -124), Vector2(43, -140)]]:
			if skip(e[0]):
				continue
			Game.hour = 22.0
			v.cycle.apply()
			await inn(e[0], e[1], e[2])
		if not skip("vv5_agua"):
			Game.hour = 22.0
			v.cycle.apply()
			await swim("vv5_agua", Vector3(22, -3.0, 30), Vector2(-20, 24), -0.05)
		await fly("vk1_estabulo", Vector3(-1.0, 21.0, -54.5), Vector3(-7, 18.0, -68))
		await fly("vk2_lado", Vector3(-17.5, 18.9, -67.5), Vector3(-8, 17.9, -70))
		await fly("vk3_baias", Vector3(-9.0, 18.9, -65.3), Vector3(-5.5, 18.3, -71))
		await fly("vk4_patio", Vector3(-22.6, 18.9, -65.0), Vector3(-17.5, 17.9, -70.5))
		await fly("vk5_pasto", Vector3(9.0, 58.7, -116.0), Vector3(10.0, 57.6, -124))
		await fly("vk6_malhado", Vector3(46.5, 58.9, -145.5), Vector3(51.0, 58.0, -140))
		for e: Array in [["vq1_ponte", 0, Vector3(0, 0, 24), 0.0, Vector3(3.4, 1.6, 4.2)], ["vq2_cais", 1, Vector3(-30, 0, -4.0), PI / 2, Vector3(-2.6, 1.7, 4.4)], ["vq3_pasto", 3, Vector3(-4, 0, -126.0), 0.6, Vector3(-4.0, 1.5, 4.0)]]:
			if skip(e[0]):
				continue
			var h: Horse = game.life.herd[e[1]]
			var q: Vector3 = e[2]
			q.y = Abrigo.bridge_top(q.z) + 0.1 if e[1] == 0 else 2.9 if e[1] == 1 else v.ground(q.x, q.z) + 0.1
			game.player.global_position = q + Vector3(1.1, 0.1, 0)
			game.life._near_only()
			h.place(q, e[3])
			game.player.global_position = h.global_transform * Vector3(1.1, 0.1, 0.2)
			game.player.velocity = Vector3.ZERO
			for i in 60:
				await physics_frame
			print("montou ", game.player.riding.mount(h))
			for i in 200:
				await physics_frame
			await fly(e[0], h.global_transform * (e[4] as Vector3), h.global_position + Vector3.UP * 1.35)
		for e: Array in [["vp1_carpas", 1, 2.2], ["vp2_ayu", 0, 1.9], ["vp3_namazu", 2, 2.4], ["vp4_dourada", 6, 1.8]]:
			if skip(e[0]):
				continue
			var s: FishSchool = game.life.schools[e[1]]
			game.player.global_position = s.center + Vector3(0, 1.0, 12)
			game.life._near_only()
			for i in 90:
				await physics_frame
			var c := s.fishes[0].global_position
			await dive(e[0], c + Vector3(e[2], 0.35, e[2] * 0.6), c)
		await fly("vx2_porta", Vector3(-53.0, 7.6, -28.0), Vector3(-64.0, 5.4, -36.0))
		await fly("vw8_casas", Vector3(-62.0, 11.0, -31.0), Vector3(-48.0, 5.0, -36.0))
		await fly("vw9_do_alto", Vector3(-4, 40, 2), Vector3(-6, 5, -38))
		await fly("vv1_cais", Vector3(-35.0, 5.4, 4.5), Vector3(-12, 2.6, -5))
		await fly("vv2_cargas", Vector3(-57.5, 5.2, 3.8), Vector3(-52, 2.6, -2.5))
		await fly("vv3_portao", Vector3(3.0, 5.4, 6.5), Vector3(-0.6, 6.0, -8))
		await fly("vv4_ponte", Vector3(1.6, 8.6, 36), Vector3(-1.2, 5.4, 16))
		await fly("vv5_arcos", Vector3(15, 3.0, 30), Vector3(1, 4.2, 20))
		await fly("vv6_trapiche", Vector3(-41.0, 4.6, 10.5), Vector3(-49, 1.8, 3.0))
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
	if "p" in want:
		await at("p1_boca_grande", 45, -112, Vector2(45, -125))
		await fly("p2_boca_de_longe", Vector3(38, 36, -101), Vector3(45, 34, -120))
		await inn("p3_gruta_grande", Vector3(45, 31.7, -124), Vector2(43, -140))
		await inn("p4_cripta", Abrigo.CRYPT + Vector3(0, 0, 4), Vector2(56, -96))
		await inn("p5_doca", Abrigo.HALL + Vector3(-1.5, 0, -4), Vector2(4, -28))
		await inn("p6_porao", v.house_at(7) * Vector3(-2, -Homes.DEEP, 1), Vector2(-18, -34))
		await inn("p7_passagem", Vector3(46.5, 6.6, -55.5), Vector2(49.5, -61))
		await fly("p8_boca_nascente", Vector3(127, 15.5, -71), Vector3(142, 13, -76))
		await inn("p9_boca_poente", Vector3(-82, v.ground(-82, -47), -47), Vector2(-88, -49.5))
	if "q" in want:
		await inn("q1_poco", Vector3(-95.5, 1.0, -29), Vector2(-94, -15), -0.3)
		await swim("q2_boca_do_cais", Vector3(Abrigo.GATE_X, -3.0, 9), Vector2(Abrigo.GATE_X, 0), 0.0)
		await swim("q3_boca_do_poco", Vector3(-92, -3.0, 9), Vector2(-92, 0), 0.0)
		for i: int in [12, 24, 22]:
			var o := v.house_at(i) * Vector3(4, 3, 13)
			await fly("q%d_casa" % (4 + [12, 24, 22].find(i)), o, v.house_at(i) * Vector3(0, 2, 0))
		await inn("q7_dentro", v.house_at(24) * Vector3(0.5, 0, 2), Vector2(127, -31))
		await fly("q8_nascente", Vector3(128, 19, -66), Vector3(142, 13, -76))
		await fly("q9_poente", Vector3(-83.5, 11.5, -35), Vector3(-87, 10, -49))
	if "n" in want:
		for y: float in [-1.38, -2.8]:
			await swim("x", Vector3(20, y, 26), Vector2(0, 26), -0.25)
			game.player.diving = y < -2.0
			game.player.controls.move = Vector2(0.7, -0.7)
			await create_timer(1.6).timeout
			await snap("n%d_nadando" % (1 if y > -2.0 else 2))
			game.player.controls.move = Vector2.ZERO
	if "w" in want:
		await fly("w1_rio", Vector3(20, 26, 62), Vector3(-8, 0, 6))
		await fly("w2_escada", Vector3(-33, 5, 13), Vector3(-25, 1, 1))
		await swim("w3_boiando", Vector3(24, -1.38, 22), Vector2(0, 14), -0.15)
		await swim("w4_mergulho", Vector3(22, -3.0, 30), Vector2(-20, 24), -0.05)
		var ship: Transform3D = v.built["navio"]
		var a := ship * Vector3(12, 1.0, 1.0)
		var b := ship * Vector3(0, 1.0, 0.0)
		await swim("w5_navio", Vector3(a.x, -3.0, a.z), Vector2(b.x, b.z), -0.05)
		await swim("w6_ruina", Vector3(-46, -3.0, 45), Abrigo.RUIN, -0.05)
		v.under_water(0.0)
		await fly("w7_fim_do_rio", Vector3(-96, 9, 30), Vector3(-122, 0, 22))
	if "d" in want:  # decoracao do rio (R1)
		await dive("d0_carroca", Vector3(13.6, -2.2, 41.6), Vector3(9.6, -3.4, 38.2))
		await swim("d1_carroca", Vector3(14.5, -2.9, 42.5), Vector2(9.6, 38.6), -0.12)
		await swim("d2_pradaria", Vector3(12.5, -2.7, 34.0), Vector2(26, 36), -0.12)
		await swim("d3_bosque", Vector3(29.5, -2.7, 50.0), Vector2(38, 52.4), -0.02)
	if "D" in want:
		await dive("d4_leito", Vector3(20, -1.6, 26), Vector3(24, -4, 38))
		await fly("d5_flores", Vector3(20, 1.1, 54.6), Vector3(23, -0.2, 58.5))
		await swim("d6_carpa", Vector3(34.0, -2.7, 51.0), Vector2(42.5, 50.5), 0.0)
	if "o" in want:  # natureza do rio (R5): um trecho por vez
		var z := func(x: float, w: float, y: float) -> Vector3:
			return Vector3(x, y, w - Abrigo.shore(x))
		await dive("o1_salgueiros", z.call(-113.0, 30.0, -1.4), z.call(-103.0, 40.0, -3.0))
		await dive("o2_raizes", z.call(-108.0, 15.0, -1.3), z.call(-106.0, 4.0, -2.2))
		await dive("o3_juncal", z.call(-84.0, 38.0, -1.6), z.call(-75.0, 50.0, -2.4))
		await fly("o4_juncal", z.call(-80.0, 42.0, 2.2), z.call(-71.0, 56.0, 0.0))
		await dive("o5_ranunculos", z.call(-37.0, 24.0, -1.7), z.call(-27.0, 31.0, -1.8))
		await dive("o6_cascalheira", z.call(-11.0, 15.0, -2.4), z.call(-2.0, 24.0, -4.0))
		await dive("o7_floresta", z.call(73.0, 20.0, -1.7), z.call(84.0, 28.0, -2.4))
		await dive("o8_lajes", z.call(103.0, 12.0, -2.2), z.call(110.0, 24.0, -3.4))
		await dive("o9_ninfeias", z.call(128.0, 14.0, -2.3), z.call(136.0, 22.0, -0.8))
		var nat := v.find_child("Natureza do rio", true, false) as RiverNature
		for e: Array in [["oa_siluro", 5, 0, Vector3(-1.9, 0.6, 1.6)], ["ob_lucio", 0, 0, Vector3(-1.3, 0.3, 1.0)]]:
			if skip(e[0]):
				continue
			var p: Vector3 = nat.zones[e[1]]["shoals"][e[2]]["pos"][0]
			await dive(e[0], p + e[3], p)
	if "O" in want:  # R5 por cima
		var z := func(x: float, w: float, y: float) -> Vector3:
			return Vector3(x, y, w - Abrigo.shore(x))
		await fly("O1_ninfeias", z.call(127.0, 34.0, 4.5), z.call(138.0, 48.0, 0.0))
		await fly("O2_patos", z.call(129.5, 19.0, 1.3), z.call(133.0, 22.0, 0.0))
		await fly("O3_ranunculos", z.call(-37.0, 20.0, 3.0), z.call(-26.0, 33.0, 0.0))
		await fly("O4_floresta", z.call(68.0, 12.0, 4.0), z.call(84.0, 30.0, 0.0))
		await fly("O5_salgueiros", z.call(-96.0, 36.0, 3.5), z.call(-108.0, 52.0, 0.0))
		var n := v.find_child("Natureza do rio", true, false) as RiverNature
		var h: Node3D = n.zones[1]["herons"][0]["node"]
		await fly("O6_garca", h.global_position + Vector3(1.6, 1.3, -1.8), h.global_position + Vector3.UP * 0.6)
		var f: Vector3 = n.zones[1]["frogs"][2]["home"]
		await fly("O7_sapo", f + Vector3(0.45, 0.4, -0.45), f)
	if "f" in want:  # bichos de perto
		var d := v.find_child("Decoracao do rio", true, false) as RiverDecor
		var at_carp: Vector3 = d.carp["pos"]
		await dive("f1_carpa", at_carp + Vector3(-1.6, 0.5, 2.0), at_carp)
		var g := d.silver.pos[3]
		await dive("f2_cardume", g + Vector3(-1.0, 0.3, 1.3), g)
		await dive("f3_cagado", Vector3(33.0, -2.7, 49.9), Vector3(33.2, -3.3, 48.7))
		var c: Vector2 = d.crabs[0]["at"]
		await dive("f4_caranguejo", Vector3(c.x + 0.35, v.ground(c.x, c.y) + 0.35, c.y + 0.6), Vector3(c.x, v.ground(c.x, c.y), c.y))
	if "g" in want:
		await dive("g1_raizes", Vector3(34.0, -1.6, 53.0), Vector3(30.6, -2.6, 55.8))
		await dive("g2_raizes", Vector3(41.5, -1.4, 51.5), Vector3(46.0, -2.6, 55.6))
		await dive("g3_arco", Vector3(33.0, -2.2, 49.0), Vector3(37.5, -2.6, 52.6))
		await fly("g4_de_cima", Vector3(22, 7.5, 40), Vector3(30, -2, 54))
	if "s" in want or "S" in want or "t" in want:  # navio (R2), medidas no espaco dele
		var w: Transform3D = v.built["navio"]
		var shots := {
			"s": [["s1_rombo", Vector3(6.5, 1.6, 0.6), Vector3(0, 1.2, 0.3)], ["s2_guardada", Vector3(0.7, 1.75, -0.3), Vector3(-0.9, 0.95, 3.4)], ["s3_tombada", Vector3(1.6, 1.8, 0.6), Vector3(-0.8, 0.8, -3.0)], ["s4_volta", Vector3(0.3, 1.7, -5.0), Vector3(-0.75, 0.7, -2.2)], ["s5_bau", Vector3(-0.1, 1.75, -4.2), Vector3(-0.6, 0.9, -5.9)]],
			"S": [["s6_fora", Vector3(6.0, 1.3, 4.6), Vector3(2.4, 0.4, 2.2)], ["s7_proa", Vector3(2.6, 3.6, 12.4), Vector3(0, 3.1, 9.2)], ["s8_escotilha", Vector3(0.6, 3.75, -4.9), Vector3(-0.5, 0.6, -2.6)], ["s9_navio", Vector3(8.5, 1.6, 8.0), Vector3(0, 1.2, 1.5)]],
			"t": [["t1_machado", Vector3(0.0, 1.35, -3.6), Vector3(-0.75, 0.7, -2.3)], ["t2_machados", Vector3(-0.2, 1.7, 1.3), Vector3(-1.1, 0.95, 2.2)], ["t3_escudo", Vector3(-0.5, 1.6, 2.4), Vector3(-1.0, 1.2, 3.9)], ["t5_anfora", Vector3(-0.5, 1.75, 2.4), Vector3(-1.1, 1.0, 3.2)], ["t6_armadura", Vector3(0.3, 1.5, -1.2), Vector3(1.1, 0.7, -2.8)], ["t4_moedas", Vector3(-0.3, 1.5, -5.0), Vector3(-0.6, 0.85, -5.95)]],
		}
		for g: String in shots:
			if g in want:
				for e: Array in shots[g]:
					await dive(e[0], w * (e[1] as Vector3), w * (e[2] as Vector3))
	if "y" in want or "Y" in want or "z" in want or "Z" in want:  # templo (R3), no espaco dele
		var w: Transform3D = v.built["templo"]
		var shots := {
			"y": [["y1_chegada", Vector3(0.3, 1.9, 4.2), Vector3(0, 1.7, -3)], ["y2_arco", Vector3(0.4, 2.0, 1.0), Vector3(0, 1.5, -3.2)], ["y3_frente", Vector3(0.1, 1.9, -0.9), Vector3(0, 1.5, -3.2)]],
			"Y": [["y4_jarro", Vector3(-1.35, 2.22, -1.6), Vector3(0.3, 1.45, -3.1)], ["y5_perola", Vector3(-0.35, 1.95, -2.35), Vector3(0.31, 1.47, -3.12)], ["y6_volta", Vector3(1.6, 2.0, -4.2), Vector3(-0.4, 1.6, 0)]],
			"z": [["z1_colunas_esq", Vector3(-2.2, 1.6, 1.6), Vector3(-4.6, 1.3, -1.8)], ["z2_coluna3", Vector3(-2.6, 1.7, 4.9), Vector3(-4.6, 1.3, 3.4)], ["z3_coluna4", Vector3(6.4, 1.8, 5.4), Vector3(4.6, 1.4, 3.4)], ["z4_piso", Vector3(-0.5, 2.4, 0.2), Vector3(-0.4, 0.4, -1.5)]],
			"Z": [["z5_coluna5", Vector3(-3.0, 2.0, -2.5), Vector3(-4.6, 1.9, -3.4)], ["z6_coluna6", Vector3(2.8, 1.9, -2.5), Vector3(4.6, 1.8, -3.4)], ["z7_fora", Vector3(-9.0, 2.6, 7.5), Vector3(0, 1.5, 0)], ["z8_raiz_arco", Vector3(-0.9, 2.6, 2.6), Vector3(-1.8, 2.8, 0.5)]],
		}
		for g: String in shots:
			if g in want:
				for e: Array in shots[g]:
					await dive(e[0], w * (e[1] as Vector3), w * (e[2] as Vector3))
	if "u" in want or "U" in want:  # passagem do cais (R4)
		var g := Abrigo.GATE_X
		var f := RiverDecor.QUAY_FACE
		var y := v.ground(g, f + 0.4)
		var shots := {
			"u": [["u1_do_rio", Vector3(g - 5, 1.7, 13), Vector3(g + 1, 1.2, 0)], ["u2_da_esquerda", Vector3(g - 7, 1.4, 2.2), Vector3(g + 1, 1.0, 0.4)], ["u3_da_direita", Vector3(g + 7, 1.4, 2.4), Vector3(g - 1, 1.0, 0.3)]],
			"U": [["u4_frente", Vector3(g + 0.6, 1.5, 4.2), Vector3(g, 1.1, 0)], ["u5_volta", Vector3(g, 1.4, -3.2), Vector3(g, 1.2, 4)], ["u6_canto", Vector3(g - 3.6, 1.3, 2.0), Vector3(g + 0.4, 0.9, -1.0)]],
		}
		for k: String in shots:
			if k in want:
				for e: Array in shots[k]:
					var a := e[1] as Vector3
					var b := e[2] as Vector3
					await dive(e[0], Vector3(a.x, y + a.y, f + a.z), Vector3(b.x, y + b.y, f + b.z))
	for tag: String in ["1", "2", "3", "4"]:  # tunel do cais (P3): [nome, metro, para onde (metro), lado]
		if tag in want:
			var tun := v.doca_line()
			var views := {
				"1": [["p3_01_entrada", 1.0, 8.0, 0.2], ["p3_02_seis", 5.0, 12.0, 0.2]],
				"2": [["p3_03_apoio1", 11.6, 16.0, 0.35], ["p3_04_entre", 17.5, 23.0, 0.3]],
				"3": [["p3_05_apoio2", 19.4, 24.0, 0.35], ["p3_06_volta2", 25.0, 20.0, -0.2]],
				"4": [["p3_07_volta1", 17.6, 12.0, -0.2], ["p3_08_saida", 25.8, 33.0, 0.2]],
			}
			for e: Array in views[tag]:
				var a := Abrigo.on_line(tun, e[1])
				var b := Abrigo.on_line(tun, e[2])
				var q := a * Vector3(e[3], 0.35, 0)
				game.player.controls.move = Vector2(0, -1)
				await swim(e[0], q, Vector2(b.origin.x, b.origin.z), -0.05)
				game.player.controls.move = Vector2.ZERO
	for tag: String in ["6", "7", "8", "9"]:  # casa do irmao (K1): [nome, de onde, para onde, inclinacao]
		if tag in want:
			var home := v.house_at(7)
			var u := Homes.H0 + 0.16
			var views := {
				"6": [["k1_01_entrada", Vector3(0.9, 0, 3.4), Vector3(2.6, 0, -1.0), -0.12], ["k1_02_mesa_espadas", Vector3(-0.4, 0, 1.6), Vector3(-4.6, 0, 3.2), -0.12], ["k1_03_lareira", Vector3(-1.6, 0, 1.2), Vector3(2.0, 0, -2.6), -0.15]],
				"7": [["k1_04_chegada", Vector3(-4.05, u, -1.7), Vector3(-3.2, 0, -4.2), -0.05], ["k1_05_estudo", Vector3(3.2, u, 1.9), Vector3(4.1, 0, 4.2), -0.15], ["k1_06_quarto", Vector3(1.2, u, 0.4), Vector3(4.3, 0, -3.4), -0.2]],
				"8": [["k1_07_armadura", Vector3(2.7, 0, 1.0), Vector3(4.4, 0, -0.4), -0.08], ["k1_08_bonsai", Vector3(2.4, 0, 1.6), Vector3(4.4, 0, 3.0), -0.12], ["k1_09_do_porao", Vector3(-2.6, 0, -2.6), Vector3(1.0, 0, -0.4), -0.12]],
				"9": [["k1_10_sacada", Vector3(0.9, u, 4.6), Vector3(0.6, 0, -2.0), -0.1], ["k1_11_volta_escada", Vector3(-1.4, u, -2.4), Vector3(-4.0, 0, 1.0), -0.2]],
			}
			for e: Array in views[tag]:
				var a := home * (e[1] as Vector3)
				var b := home * (e[2] as Vector3)
				await at(e[0], a.x, a.z, Vector2(b.x, b.z), a.y, e[3])
	for tag: String in ["6", "7", "8", "9"]:  # as mesmas pecas, de perto
		if tag in want:
			var home := v.house_at(7)
			var u := Homes.H0 + 0.16
			var close := {
				"6": [["k1_p1_armadura", Vector3(2.5, 1.45, 0.6), Vector3(4.24, 1.0, -0.2)], ["k1_p2_espadas", Vector3(-2.2, 1.5, 2.75), Vector3(-2.45, 1.38, 3.95)]],
				"7": [["k1_p3_retrato", Vector3(-3.6, u + 1.55, -3.1), Vector3(-3.75, u + 1.46, -4.17)], ["k1_p4_mesa_estudo", Vector3(3.3, u + 1.6, 0.9), Vector3(4.0, u + 1.0, 3.0)]],
				"8": [["k1_p5_jogo", Vector3(0.3, 1.75, 0.5), Vector3(1.45, 0.6, -1.1)], ["k1_p6_bonsai", Vector3(2.9, 1.3, 1.5), Vector3(4.28, 0.75, 1.87)]],
				"9": [["k1_p7_cama", Vector3(0.9, u + 1.6, -0.9), Vector3(2.5, u + 0.45, -3.0)], ["k1_p8_mascara", Vector3(4.0, u + 1.6, 3.2), Vector3(4.1, u + 1.5, 4.17)]],
			}
			for e: Array in close[tag]:
				await fly(e[0], home * (e[1] as Vector3), home * (e[2] as Vector3))
	if "0" in want:  # a K1 por fora
		var home := v.house_at(7)
		await fly("k1_f1_fachada", home * Vector3(3.0, 3.5, 13.0), home * Vector3(0, 3.0, 0))
		await fly("k1_f2_lado", home * Vector3(13.0, 6.0, 6.0), home * Vector3(0, 3.0, 0))
		await fly("k1_f3_outro_lado", home * Vector3(-13.0, 6.0, 5.0), home * Vector3(0, 3.0, 0))
	if "5" in want:  # de perto
		var tun := v.doca_line()
		for e: Array in [["p3_10_par1", 14.5, 1.6, 1.15], ["p3_11_par2", 22.2, 1.6, 1.1], ["p3_12_manga", 22.45, 0.7, 1.1]]:
			var a := Abrigo.on_line(tun, e[1])
			await dive(e[0], a * Vector3(float(e[2]) - 1.3, float(e[3]) + 0.05, 0.25), a * Vector3(-1.5, float(e[3]), 0))
	if "k" in want:  # com o heroi, camera do jogo
		var g := Abrigo.GATE_X
		await swim("k1_ao_longo", Vector3(g - 8, -2.9, 3.4), Vector2(g + 6, 2.6), -0.05)
		await swim("k2_de_volta", Vector3(g + 8, -2.9, 3.4), Vector2(g - 6, 2.6), -0.05)
	if "K" in want:
		var g := Abrigo.GATE_X
		await swim("k3_na_boca", Vector3(g + 0.4, -3.0, 4.2), Vector2(g, -4), -0.05)
		await swim("k4_outro_trecho", Vector3(-40, -2.9, 3.6), Vector2(-52, 2.2), -0.05)
	if "x" in want:  # com o heroi e a camera do jogo
		var w: Transform3D = v.built["templo"]
		for e: Array in [["x1_heroi_arco", Vector3(0.0, 1.0, 3.4), Vector3(0, 0, -3.2)], ["x2_heroi_deusa", Vector3(-0.9, 0.9, -0.9), Vector3(0.3, 0, -3.1)], ["x3_heroi_jarro", Vector3(-0.75, 1.0, -1.75), Vector3(0.31, 0, -3.1)]]:
			var to := w * (e[2] as Vector3)
			await swim(e[0], w * (e[1] as Vector3), Vector2(to.x, to.z), -0.12)
	if "m" in want:  # o machado na mao e no cinto
		Arms.owned = [Arms.KATANA, Arms.LION_AXE]
		var p := game.player
		p.global_position = Vector3(20, v.ground(20, -6) + 0.1, -6)
		p.velocity = Vector3.ZERO
		p.wield(Arms.LION_AXE)
		p.facing = 0.4
		await create_timer(0.6).timeout
		var c := p.global_position
		await fly("m1_parado", c + Vector3(0.6, 1.4, 2.3), c + Vector3(0, 0.95, 0))
		p.press("square")
		await create_timer(0.2).timeout
		await fly("m2_golpe", c + Vector3(1.4, 1.5, 2.6), c + Vector3(0, 1.0, 0.3))
		await create_timer(1.2).timeout
		p.ammo["kunai_classica"] = 5
		p.equip("kunai_classica")
		await create_timer(0.5).timeout
		c = p.global_position
		await fly("m3_cinto", c + Vector3(-2.2, 1.3, 0.9), c + Vector3(0, 0.95, 0))
		p.wield(Arms.LION_AXE)
	if "F" in want:
		await dive("f5_carga", Vector3(12.0, -3.35, 40.3), Vector3(11.2, -4.0, 38.4))
		var d := v.find_child("Decoracao do rio", true, false) as RiverDecor
		var k: Vector3 = d.copper[1]["pos"]
		await dive("f6_cobre", k + Vector3(1.0, 0.4, 1.0), k)
		var c: Vector2 = d.cray[0]["home"]
		await dive("f7_lagostim", Vector3(c.x + 0.4, v.ground(c.x, c.y) + 0.3, c.y + 0.35), Vector3(c.x, v.ground(c.x, c.y), c.y))
	print("fim")
	quit()
