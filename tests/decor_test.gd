extends SceneTree
## Decoracao do rio: vaos livres, bichos fora das pedras, caminho a nado.
## Uso: godot --headless --fixed-fps 60 -s res://tests/decor_test.gd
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

func fits(q: Vector3, r: float) -> bool:
	var a := PhysicsShapeQueryParameters3D.new()
	var s := SphereShape3D.new()
	s.radius = r
	a.shape = s
	a.transform.origin = q
	for h: Dictionary in root.world_3d.direct_space_state.intersect_shape(a, 4):
		if h["collider"] != p:
			print("   bate em ", h["collider"], " em ", q)
			return false
	return true

func under(q: Vector3) -> void:
	p.global_position = q
	p.velocity = Vector3.ZERO
	p._start_swim()
	p.diving = true
	await frames(5)

func run() -> void:
	await frames(5)
	p = game.player
	v = game.valley as Abrigo
	await frames(20)
	var d := v.find_child("Decoracao do rio", true, false) as RiverDecor
	check(d != null, "decoracao montada")
	# raiz do bosque: 1,5 m livres no meio do vao
	var arch: Transform3D = RiverDecor.ARCH
	var mid := Vector3(arch.origin.x, 0, arch.origin.z)
	var through := Vector3(arch.basis.z.x, 0, arch.basis.z.z).normalized()
	var open := true
	for i in range(-6, 7):
		var q := mid + through * i * 0.4
		q.y = v.ground(q.x, q.z) + 1.15
		open = fits(q, 0.75) and open
	check(open, "vao da raiz com 1,5 m livres")
	var a := mid - through * 3.0
	var b := mid + through * 3.0
	await under(Vector3(a.x, v.ground(a.x, a.z) + 0.3, a.z))
	check(await go(b.x, b.z), "nada por baixo da raiz")
	await under(Vector3(b.x, -1.38, b.z))
	p.diving = false
	check(await route([Vector2(39.5, 46.8), Vector2(34.5, 46.8), Vector2(a.x, a.z)]), "volta pela superficie, ao lado da raiz")
	# carroca: passa entre ela e o pilar e em volta
	var c := RiverDecor.CART
	await under(Vector3(c.x - 0.5, -3.2, c.y + 4.5))
	var ring: Array = []
	for i in 9:
		var t := TAU * i / 8.0 + 0.2
		ring.append(Vector2(c.x + sin(t) * 3.4, c.y - 0.3 + cos(t) * 3.7))
	check(await route(ring), "contorna a carroca")
	open = true
	for i in range(-4, 5):
		open = fits(Vector3(6.55, v.ground(6.5, 37.2) + 0.95, 37.2 + i * 0.4), 0.72) and open
	check(open, "1,5 m entre a carroca e o pilar")
	# percurso: ponte, pradaria, bosque, navio
	await under(Vector3(6.6, -3.0, 44.0))
	check(await route([Vector2(14, 44.5), Vector2(22, 38), Vector2(30, 41), Vector2(35, 45.5), Vector2(43, 45), Vector2(50, 42)]), "da ponte ao navio pelo bosque")
	# bichos: um minuto com o jogador parado, depois no meio deles
	await under(Vector3(20, -3.0, 36))
	p.controls.held["cross"] = false
	var bad := 0
	var worst := ""
	var seen := {}
	for t in 2400:
		await physics_frame
		if t % 600 == 300:
			var s := d.silver.pos[0] if t < 1200 else (d.carp["pos"] as Vector3)
			await under(s + Vector3(0.8, 0, 0.8))
		if t % 10:
			continue
		var all: Array = [[d.carp["pos"], 0.3]]
		for q in d.silver.pos:
			all.append([q, 0.02])
		for f in d.copper:
			all.append([f["pos"], 0.05])
		for e: Array in all:
			var q: Vector3 = e[0]
			if not q.is_finite() or q.y > -0.25 or q.y < v.ground(q.x, q.z) + float(e[1]) or q.x < 4.0 or q.x > 58.0 or q.z < 20.0 or q.z > 60.0:
				bad += 1
				worst = str(e)
			for k: Array in d.rocks:
				if Vector2(q.x - k[0].x, q.z - k[0].z).length() < float(k[1]) * 0.8 and q.y < k[0].y + float(k[2]) * 0.8:
					bad += 1
					worst = "na pedra %s %s" % [q, k]
	check(bad == 0, "bichos na agua e fora das pedras (%d erros %s)" % [bad, worst])
	var spread := 0.0
	for q in d.silver.pos:
		spread = maxf(spread, q.distance_to(d.silver.pos[0]))
	check(spread < 9.0, "cardume junto (%.1f m)" % spread)
	# a carpa foge
	d.carp["fear"] = 0.0
	var c0: Vector3 = d.carp["pos"]
	await under(c0 + Vector3(-2.0, 0.0, -1.0))
	await frames(300)
	var gap := (d.carp["pos"] as Vector3).distance_to(p.global_position)
	check(gap > 5.0, "a carpa se afasta (%.1f m)" % gap)
	# cagado encostado no tronco
	# longe do rio, os bichos dormem
	await put(ground_at(Vector2(0, -36)))
	await frames(30)
	check(not d.awake and not d.beasts.visible, "longe do rio os bichos dormem")
	print("%d falhas" % fails)
	quit(1 if fails else 0)
