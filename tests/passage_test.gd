extends SceneTree
## Passagens de Rocca Bellavalle: poroes, doca, cripta, grutas, portas para a caverna.
## Uso: godot --headless --fixed-fps 60 -s res://tests/passage_test.gd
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

## Anda pelo eixo de um tubo, do ponto i ao ponto j.
func tube(t: int, from: int, to: int) -> bool:
	var pts: PackedVector3Array = v.under.tubes[t]["pts"]
	var s := 1 if to > from else -1
	for i in range(from, to + s, s):
		if not await go(pts[i].x, pts[i].z):
			return false
	return true

func run() -> void:
	await frames(5)
	p = game.player
	v = game.valley as Abrigo
	await frames(20)
	for t in v.under.tubes.size():
		var pts: PackedVector3Array = v.under.tubes[t]["pts"]
		print("   tubo %d %s: %s -> %s" % [t, v.under.tubes[t]["id"], pts[0], pts[-1]])
	for i: int in Abrigo.OPENED:
		var at := v.house_at(i)
		var s := ""
		for z in 7:
			var q := at * Vector3(Abrigo.OPENED[i][1], 0, Abrigo.HOUSES[i][3] / 2.0 - 1.0 + z * 0.5)
			s += "%.2f " % v.ground(q.x, q.z)
		print("   casa %d piso %.2f chao na porta: %s" % [i, at.origin.y, s])
	# casas: entra pela porta e, se houver porao, desce
	for i: int in Abrigo.OPENED:
		var at := v.house_at(i)
		var o: Array = Abrigo.OPENED[i]
		var hl: float = Abrigo.HOUSES[i][3] / 2.0
		var a := at * Vector3(o[1], 0.3, hl + 2.2)
		await put(Vector3(a.x, maxf(a.y, v.ground(a.x, a.z)), a.z))
		var b := at * Vector3(o[1], 0, hl - 1.6)
		check(await go(b.x, b.z) and v.room_at(p.global_position) == "casa_%d" % i, "casa %d: entra (%s)" % [i, v.room_at(p.global_position)])
		if o[2] != null:
			var h := Homes.hatch(Vector2(Abrigo.HOUSES[i][2], Abrigo.HOUSES[i][3]))
			var c := h.get_center()
			var top := at * Vector3(c.x, 0, h.position.y - 0.5)
			var low := at * Vector3(c.x, 0, h.end.y + 0.4)
			check(await go(top.x, top.z) and await go(low.x, low.z) and p.global_position.y < at.origin.y - 2.8, "casa %d: desce ao porao (%.1f)" % [i, p.global_position.y - at.origin.y])
			check(await go(top.x, top.z) and p.global_position.y > at.origin.y - 0.2, "casa %d: volta para cima" % i)
	# passagens de ponta a ponta, ida e volta
	var n := v.under.tubes.size()
	for t in n:
		var id: String = v.under.tubes[t]["id"]
		var pts: PackedVector3Array = v.under.tubes[t]["pts"]
		if pts[0].y < -1.0 or t == n - 1:
			continue
		var last := pts.size() - 1
		if id == "caverna":
			last -= 1
			if t == n - 2: last -= 0
		var one := 2 if id in ["doca", "cripta"] else 1
		last -= 1 if id == "cripta" else 0
		await put(pts[one] + Vector3.UP * 0.1)
		game.leaving = true  # aqui so se anda; as portas vem depois
		check(await tube(t, one, last), "tubo %d (%s) ida" % [t, id])
		check(await tube(t, last, one), "tubo %d (%s) volta" % [t, id])
	game.leaving = false
	# doca: mergulha no rio, entra pela boca do cais e sobe no salao
	p.global_position = Vector3(Abrigo.GATE_X, -3.2, 6.0)
	await frames(6)
	await hold("circle", 6)
	check(await route([Vector2(Abrigo.GATE_X, 0), Vector2(Abrigo.GATE_X, -10), Vector2(8, -18), Vector2(6, -21.5)]), "doca: entra nadando pela boca do cais")
	check(await go(Abrigo.HALL.x, Abrigo.HALL.z) and p.state == Player.State.MOVE and p.global_position.y > 0.3, "doca: sai da agua no salao (%.2f)" % p.global_position.y)
	check(await route([Vector2(3, -28.6), Vector2(6, -21.5)]) and p.is_swimming(), "doca: e volta para a agua")
	# gruta do poente: do paredao ao rio
	var w: PackedVector3Array = v.under.tubes[n - 1]["pts"]
	await put(w[0] + Vector3.UP * 0.1)
	check(await route([Vector2(w[0].x - 7, -49), Vector2(w[0].x - 14, -48), Vector2(w[0].x - 13.5, -39), Vector2(-96, -26)]), "gruta do poente: desce ate o poco")
	check(await go(-94, -15) and p.is_swimming(), "gruta do poente: entra na agua")
	await hold("circle", 90)
	check(await route([Vector2(-92, -4), Vector2(-92, 4)]), "gruta do poente: passa por baixo da rocha")
	await go(-92, 14)
	await hold("cross", 160)
	check(p.global_position.y > -1.6 and p.global_position.z > 9.0, "gruta do poente: sai no rio (%s)" % p.global_position)
	await put(ground_at(Vector2(-69.4, -30)))
	check(await route([Vector2(-76, -29), Vector2(-83, -33), Vector2(-83.5, -40), Vector2(-83, -49), Vector2(-91, -49)]), "da rua a gruta do poente")
	# das ruas ate as bocas
	await put(ground_at(Vector2(9.5, -101)))
	check(await route([Vector2(13, -105.5), Vector2(28, -107), Vector2(45, -112), Vector2(45, -121)]), "da abadia a boca da caverna")
	await put(ground_at(Vector2(116, -60)))
	check(await route([Vector2(125, -67.5), Vector2(139, -76), Vector2(146, -76)]), "da rua a gruta do nascente")
	print("%d falhas" % fails)
	quit(fails)
