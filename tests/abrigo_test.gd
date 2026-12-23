extends SceneTree
## Percorre a Vila do Abrigo: ponte, portao, todas as ruas, gruta e pasto.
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
	check(await route([Vector2(9.5, -101), Vector2(28, -106), Vector2(60, -106), Vector2(80, -98)]), "gruta: por tras da abadia de ponta a ponta")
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
