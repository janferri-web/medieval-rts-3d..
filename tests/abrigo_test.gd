extends SceneTree
## Percorre Rocca Bellavalle: ponte, portao, todas as ruas, gruta e pasto.
## Uso: godot --headless --fixed-fps 60 -s res://tests/abrigo_test.gd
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
	var limit := 90 + int(Vector2(x - p.global_position.x, z - p.global_position.z).length() / 3.0 * 60.0)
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

## Caminho dentro de uma construcao, em coordenadas dela.
func walk(at: Transform3D, pts: Array) -> bool:
	for q: Vector2 in pts:
		var w := at * Vector3(q.x, 0, q.y)
		if not await go(w.x, w.z):
			return false
	return true

func ground_at(q: Vector2) -> Vector3:
	return Vector3(q.x, v.ground(q.x, q.y), q.y)

## Sobe de pedra em pedra, pulando quando trava.
func climb(way: Array) -> bool:
	for i in range(1, way.size()):
		var q: Vector3 = way[i]
		var ok := false
		for t in 150:
			var to := Vector2(q.x - p.global_position.x, q.z - p.global_position.z)
			if p.is_on_floor() and p.global_position.y > q.y - 0.3 and to.length() < 1.1:
				ok = true
				break
			game.rig.yaw = atan2(to.x, to.y) + PI
			p.controls.move = Vector2(0, -1) if to.length() > 0.4 else Vector2.ZERO
			if p.is_on_floor() and p.global_position.y < q.y - 0.3 and to.length() < 1.9:
				p._start_jump()
			await physics_frame
		if not ok:
			p.controls.move = Vector2.ZERO
			print("   parou em ", p.global_position, " na pedra %d de %d " % [i, way.size()], q)
			return false
	p.controls.move = Vector2.ZERO
	return true


func run() -> void:
	await frames(5)
	p = game.player
	v = game.valley as Abrigo
	print("montagem: %d ms %s" % [v.build_ms, v.times])
	await frames(30)
	check(p.is_on_floor() and game.enemies.is_empty(), "comeca de pe, sem inimigos")
	check(await route([Vector2(0, 40), Vector2(0, 2), Vector2(0, -20), Vector2(0, -29)]), "da mata a praca: ponte e por baixo do portao")
	for i in Abrigo.STREETS.size():
		var pts: Array = Abrigo.STREETS[i][1].map(func(q): return Vector2(q[0], -q[1]))
		await put(ground_at(pts[0]))
		check(await route(pts), "rua %d a pe" % i)
	await put(ground_at(Vector2(7, -87)))
	check(await route([Vector2(9.5, -101), Vector2(13, -105.5), Vector2(28, -107), Vector2(60, -106), Vector2(80, -98)]), "gruta: por tras da abadia de ponta a ponta")
	await put(ground_at(Vector2(28, -100.6)))
	check(await route([Vector2(16, -100.35), Vector2(28, -100.35), Vector2(43.4, -100.3), Vector2(43.5, -98.5), Vector2(47, -103)]), "da vala atras do claustro da para sair")
	for i in v.climbs.size():
		var way: Array = v.climbs[i]
		var foot: Vector3 = way[0]
		await put(foot)
		check(await climb(way), "subida %d: %d pedras, de %.0f a %.0f m" % [i, way.size(), foot.y, way[-1].y])
		check(way[0].y - v.ground(foot.x, foot.z) < 1.4, "   a primeira pedra da para alcancar do chao")
		var on: Vector2 = [Vector2(-60, -112), Vector2(147, -60)][i]
		check(await go(on.x, on.y), "   do alto da subida %d da para seguir a pe" % i)
	for i in Abrigo.STREETS.size():
		var up := 0.0
		var down := 0.0
		var pts: Array = Abrigo.STREETS[i][1]
		for j in pts.size() - 1:
			for t in 20:
				var a := Vector2(pts[j][0], -pts[j][1]).lerp(Vector2(pts[j + 1][0], -pts[j + 1][1]), t / 20.0)
				var b := Vector2(pts[j][0], -pts[j][1]).lerp(Vector2(pts[j + 1][0], -pts[j + 1][1]), (t + 1) / 20.0)
				var dy := v.ground(b.x, b.y) - v.ground(a.x, a.y)
				up += maxf(dy, 0.0)
				down += maxf(-dy, 0.0)
		print("   rua %d: sobe %.1f m, desce %.1f m" % [i, up, down])
	print("%d falhas" % fails)
	quit(fails)
