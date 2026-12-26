extends SceneTree
## Rio de Rocca Bellavalle: fundura, nadar, mergulhar, navio, ruina e saidas.
## Uso: godot --headless --fixed-fps 60 -s res://tests/river_test.gd
var game: Game
var p: Player
var v: Abrigo
var fails := 0

func check(c: bool, msg: String) -> void:
	print(("ok    " if c else "FALHA ") + msg)
	if not c:
		fails += 1

func _initialize() -> void:
	Game.map = "abrigo"
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	run()

func frames(n: int) -> void:
	for i in n:
		await physics_frame

func put(q: Vector3) -> void:
	p.global_position = q + Vector3.UP * 0.2
	p.velocity = Vector3.ZERO
	p._enter(Player.State.MOVE)
	p.controls.move = Vector2.ZERO
	await frames(15)

func go(x: float, z: float) -> bool:
	var limit := 90 + int(Vector2(x - p.global_position.x, z - p.global_position.z).length() / 1.7 * 60.0)  # o mergulho anda a 2 m/s
	for i in limit:
		var to := Vector2(x - p.global_position.x, z - p.global_position.z)
		if to.length() < 0.7:
			p.controls.move = Vector2.ZERO
			return true
		game.rig.yaw = atan2(to.x, to.y) + PI
		p.controls.move = Vector2(0, -1)
		await physics_frame
	p.controls.move = Vector2.ZERO
	print("   parou em ", p.global_position, " indo para ", Vector2(x, z))
	return false

func route(pts: Array) -> bool:
	for q: Vector2 in pts:
		if not await go(q.x, q.y):
			return false
	return true

func ground_at(q: Vector2) -> Vector3:
	return Vector3(q.x, v.ground(q.x, q.y), q.y)

func hold(b: String, n: int) -> void:
	p.controls.held[b] = true
	await frames(n)
	p.controls.held.erase(b)

func run() -> void:
	await frames(5)
	p = game.player
	v = game.valley as Abrigo
	await frames(20)
	# fundura
	var n := 0
	var sum := 0.0
	var low := 0.0
	var shoal := 0
	var well := 0
	for x in range(-110, 140, 5):
		for z in range(12, 50, 4):
			var h := v.ground(x, z - Abrigo.shore(x))
			n += 1
			sum += h
			low = minf(low, h)
			shoal += int(h > -6.0)
			well += int(h < -16.0)
	check(absf(sum / n + 12.0) < 0.8 and low < -17.0 and low > Abrigo.FOOT + 2.0, "fundura media %.1f m, maior %.1f m" % [-sum / n, -low])
	check(shoal > n / 10 and well > n / 10, "tem raso e tem poco: %d%% ate 6 m, %d%% com mais de 16 m" % [shoal * 100 / n, well * 100 / n])
	check(absf(v.ground(Abrigo.RUIN.x, Abrigo.RUIN.y) + 4.0) < 0.5 and v.ground(Abrigo.GATE_X, 3.0) > -4.5, "templo e boca do cais seguem no raso")
	# pula da ponte: cai, mergulha e boia
	await put(Vector3(10, 6.0, 30))
	await frames(260)
	check(p.is_swimming() and absf(p.global_position.y + Player.SWIM_SURFACE) < 0.2, "cai na agua e boia: pe em %.2f" % p.global_position.y)
	await hold("circle", 900)
	check(p.global_position.y < v.ground(10, 30) + 0.6 and p.is_swimming(), "mergulha ate o fundo: %.2f, folego %.0f de %.0f" % [p.global_position.y, p.breath, Player.BREATH_MAX])
	await frames(60)
	check(p.global_position.y < -8.0, "solto, fica no fundo")
	await hold("cross", 900)
	check(absf(p.global_position.y + Player.SWIM_SURFACE) < 0.2, "sobe de volta")
	# atravessa o rio e sai pela mata
	check(await go(14, 66), "nada ate a mata e sai pela margem")
	check(p.state == Player.State.MOVE and p.global_position.y > 0.0, "de pe na margem da mata: %.2f" % p.global_position.y)
	# escadas do cais
	for s: Array in Abrigo.STAIRS:
		var side: float = s[1]
		await put(Vector3(s[0] + side * 12.0, -1.0, 5.0))
		await frames(30)
		var ok := await route([Vector2(s[0] + side * 9.6, 2.2), Vector2(s[0] + side * 5.0, 2.2), Vector2(s[0] + side * 0.9, 2.2), Vector2(s[0] + side * 0.9, -2.5)])
		check(ok and p.global_position.y > 2.3, "escada do cais em x %.0f: da agua ao cais" % s[0])
		check(await route([Vector2(s[0] + side * 0.9, 2.2), Vector2(s[0] + side * 7.0, 2.2), Vector2(s[0] + side * 11.0, 3.0)]) and p.is_swimming(), "   e do cais para a agua")
	# navio: entra pelo rombo e sai pela escotilha
	var at: Transform3D = v.built["navio"]
	p.global_position = at * Vector3(6, 1.2, 0.0)
	await frames(2)
	p.diving = true
	var inn := at * Vector3(0.4, 0.9, 0.0)
	await hold("circle", 40)
	p.diving = true
	check(await go(inn.x, inn.z), "navio: entra pelo rombo")
	var out := at * Vector3(0.0, 1.2, -4.1)
	check(await go(out.x, out.z), "navio: anda por dentro do porao")
	await hold("cross", 700)
	check(p.global_position.y > -1.7, "navio: sobe pela escotilha (%.2f)" % p.global_position.y)
	# ruina: por baixo do arco e em volta da deusa
	var c: Transform3D = v.built["templo"]
	var a := c * Vector3(0, 0, 6)
	p.global_position = Vector3(a.x, -2.6, a.z)
	p.diving = true
	await frames(20)
	p.diving = true
	var ok := true
	for q: Vector2 in [Vector2(0, -1.3), Vector2(-2.3, -2.6), Vector2(-1.8, -5.2), Vector2(0, -6.0)]:
		var b := c * Vector3(q.x, 0, q.y)
		ok = await go(b.x, b.z) and ok
	check(ok, "ruina: passa por baixo do arco e contorna a deusa")
	# fim do mapa
	for x: float in Abrigo.ENDS:
		await put(Vector3(x - signf(x) * 5.0, -1.4, 25 - Abrigo.shore(x)))
		await go(x + signf(x) * 6.0, 25 - Abrigo.shore(x))
		check(absf(p.global_position.x) < absf(x), "cerca de toras segura em x %.0f" % x)
	# embaixo da agua ha nevoa; fora, nao
	p.global_position = Vector3(20, -3.6, 30)
	await hold("circle", 90)
	var e: Environment = v._air.get("env")
	check(game.wet > 0.9 and e.fog_enabled and e.fog_density > 0.05, "nevoa embaixo d'agua")
	await put(ground_at(Vector2(0, 80)))
	await frames(60)
	# fora d'agua sobra no maximo a neblina leve da hora do dia, nunca a da agua
	var air: bool = not e.fog_enabled or (e.fog_density < 0.003 and e.fog_light_color.is_equal_approx(v._air["col"]))
	check(game.wet == 0.0 and air, "fora d'agua, ar limpo")
	print("%d falhas" % fails)
	quit(fails)
