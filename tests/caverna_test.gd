extends SceneTree
## Percorre todos os caminhos da Caverna das Profundezas, nos dois sentidos.
## Uso: godot --headless --fixed-fps 60 -s res://tests/caverna_test.gd
var game: Game
var p: Player
var v: Caverna
var fails := 0

func check(c: bool, msg: String) -> void:
	print(("ok    " if c else "FALHA ") + msg)
	if not c:
		fails += 1

func _initialize() -> void:
	Game.map = "caverna"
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
	v = game.valley as Caverna
	print("montagem: %d ms %s" % [v.build_ms, v.times])
	await frames(30)
	check(p.is_on_floor() and game.enemies.is_empty(), "comeca de pe, sem inimigos")
	# o Conselheiro e personagem, nao parte do mapa (como os inimigos)
	var boss := v.get_node_or_null("c9_conselheiro_corpo")
	if boss:
		boss.free()
	for id: String in Caverna.TRAILS:
		var pts: Array = Caverna.TRAILS[id].map(func(q): return Vector2(q[0], q[1]))
		await put(ground_at(pts[0]))
		var ok := await route(pts)
		pts.reverse()
		check(ok and await route(pts), id + " (ida e volta)")
	# celas: entra nas abertas, para nas fechadas
	for c: Array in Caverna.CELLS:
		await put(ground_at(Vector2(c[0], 50)))
		await go(c[0], 50 + c[1] * 7.0)
		check((absf(p.global_position.z - 50.0) > 6.0) == c[2], "cela em x %.1f %s" % [c[0], "aberta" if c[2] else "fechada"])
	# teto: a camera (2,2 m acima da cabeca) cabe em todos os caminhos
	var tight := 0
	var space := p.get_world_3d().direct_space_state
	for id: String in Caverna.TRAILS:
		if "andar de cima" in id or "secreta" in id:
			continue
		for q: Array in Caverna.TRAILS[id]:
			var at := ground_at(Vector2(q[0], q[1]))
			at.y = maxf(at.y, 0.0) + 3.4  # acha o piso de verdade (chao ou ponte)
			var down := space.intersect_ray(PhysicsRayQueryParameters3D.create(at, at - Vector3.UP * 5.0, 1, [p.get_rid()]))
			if down:
				at = down["position"] + Vector3.UP * 0.5
			var hit := space.intersect_ray(PhysicsRayQueryParameters3D.create(at, at + Vector3.UP * 3.0, 1, [p.get_rid()]))
			if hit:
				tight += 1
				print("   teto baixo em ", at, " a ", hit["position"].y - at.y + 0.5)
	check(tight == 0, "teto com mais de 3,5 m em todos os caminhos")
	# arena livre: nada no caminho de um corpo grande
	var free := true
	for i in 24:
		var a := TAU * i / 24.0
		var c := PhysicsShapeQueryParameters3D.new()
		var ball := SphereShape3D.new()
		ball.radius = 1.6
		c.shape = ball
		c.exclude = [p.get_rid()]
		c.transform.origin = Caverna.ARENA + Vector3(sin(a) * 12.5, 2.2, cos(a) * 12.5)
		free = free and space.intersect_shape(c, 1).is_empty()
	check(free, "arena livre para um chefe grande")
	# lago: cai na agua, nada e sai pela margem
	await put(ground_at(Vector2(3, -25)))
	await frames(40)
	await put(Vector3(12, 0.5, -43))
	await frames(220)
	check(p.is_swimming() and absf(p.global_position.y + Player.SWIM_SURFACE) < 0.25, "lago: boia na superficie (pe em %.2f)" % p.global_position.y)
	check(await go(26, -36), "lago: nada ate a margem e sai andando")
	await frames(30)
	check(p.global_position.y > 0.4 and p.state == Player.State.MOVE, "lago: de pe na margem")
	print("%d falhas" % fails)
	quit(fails)
