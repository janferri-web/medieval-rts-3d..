extends SceneTree
## Percorre o Vale das Pedras Altas: trilhas, gruta, vilarejo, casas, porao,
## passagens, pontes de corda e pastagens. Sem escalar nem nadar ainda.
## Uso: godot --headless --fixed-fps 60 -s res://tests/pedras_test.gd
var game: Game
var p: Player
var v: PedrasAltas
var fails := 0

func check(c: bool, msg: String) -> void:
	print(("ok    " if c else "FALHA ") + msg)
	if not c:
		fails += 1

func _initialize() -> void:
	Game.map = "pedras"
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

func castle() -> void:
	var c := Castle.base()
	var top := Castle.C + Castle.WALK
	await put(Vector3(-114, Castle.C, 192))
	check(await walk(c, [Vector2(0, 9), Vector2(0, -3)]) and game.room == "salao", "castelo: do patio ao salao nobre")
	for i in 2:
		var at := Castle.wing_at(i)
		var id: String = Castle.WINGS[i][0]
		var hl := Castle.WING.y / 2
		var st := -Castle.WING.x / 2 + 0.92
		await put(at * Vector3(0.9, 0, hl + 1.9))
		check(await walk(at, [Vector2(0.9, hl - 0.85)]) and game.room == id, "castelo: entra na ala %s" % id)
		check(await walk(at, [Vector2(st + 0.3, hl - 0.8), Vector2(st, hl - 1.6), Vector2(st, hl - 6.0)]) and p.global_position.y > at.origin.y + 2.9, "%s: sobe ao andar de cima" % id)
		if Castle.WINGS[i][2] != "":
			await put(at * Vector3(-1.4, 0.1, hl - 6.4))
			check(await walk(at, [Vector2(st, hl - 6.4), Vector2(st, hl - 1.2), Vector2(-1.4, hl - 1.2), Vector2(-1.4, -3.0)]) and game.room == "porao_" + id, "%s: desce ao calabouco" % id)
	var kp := c * Transform3D(Basis.IDENTITY, Castle.KEEP)
	await put(Vector3(-97.8, OldTown.TERR, 187.2))
	check(await route([Vector2(-97.8, 182.6), Vector2(-100.6, 181.6), Vector2(-101.0, 167.0)]) and game.room == "santuario", "igreja grande: do terraco ao altar")
	await put(kp * Vector3(0, 0, 5.8))
	var ok := await walk(kp, [Vector2(0, 3.0)])
	for i in Castle.FLOORS:
		var x := -3.0 if i % 2 == 0 else 3.0
		ok = ok and await walk(kp, [Vector2(x * 0.5, 3.2), Vector2(x, 3.2), Vector2(x, -3.1), Vector2(0, -3.0), Vector2(0, 1.0)])
	check(ok and p.global_position.y > Castle.C + Castle.FH * Castle.FLOORS - 0.2, "torre de menagem ate o terraco (%.1f m)" % p.global_position.y)
	await put(Vector3(-125.5, Castle.C, 166.4))
	check(await route([Vector2(-112, 166.4), Vector2(-109.4, 166.4), Vector2(-109.4, 192), Vector2(-109.4, 225.4), Vector2(-147.2, 225.4), Vector2(-147.2, 164.6), Vector2(-110, 164.6)]) and p.global_position.y > top - 0.3, "volta completa pela muralha")

## Anda e pula de telhado em telhado, no rumo dado.
func hop(x: float, z: float) -> bool:
	var limit := 90 + int(Vector2(x - p.global_position.x, z - p.global_position.z).length() / 3.0 * 60.0)
	var last := p.global_position
	for i in limit:
		var to := Vector2(x - p.global_position.x, z - p.global_position.z)
		if to.length() < 0.9 and p.is_on_floor():
			p.controls.move = Vector2.ZERO
			return true
		game.rig.yaw = atan2(to.x, to.y) + PI
		p.controls.move = Vector2(0, -1)
		if p.is_on_floor() and i % 6 == 0:
			var ahead := p.global_position + Vector3(to.x, 0, to.y).normalized() * 0.55
			var q := PhysicsRayQueryParameters3D.create(ahead + Vector3.UP * 0.4, ahead - Vector3.UP * 0.9, 1, [p.get_rid()])
			if p.get_world_3d().direct_space_state.intersect_ray(q).is_empty() or (i > 20 and p.global_position.distance_to(last) < 0.12):
				p._start_jump()
			last = p.global_position
		await physics_frame
	p.controls.move = Vector2.ZERO
	print("   parou em ", p.global_position, " indo para ", Vector2(x, z))
	return false

func over(name: String, from: Vector3, low: float, pts: Array) -> void:
	await put(from)
	for q: Vector2 in pts:
		if not await hop(q.x, q.y) or p.global_position.y < low:
			print("   altura ", p.global_position, " indo para ", q)
			check(false, name)
			return
	check(true, name)

func roofs() -> void:
	await over("telhados: do mirante para as casas da praca, arco e rua do sul", Vector3(-69.4, OldTown.MID, 170.2), 8.0, [Vector2(-63.5, 170.2), Vector2(-60.6, 170.4), Vector2(-54.0, 170.6), Vector2(-51.4, 178.0)])
	await over("telhados: escada do beco ate a fileira do castelo e a da frente", Vector3(-90.5, OldTown.MID, 165.2), OldTown.MID - 0.2, [Vector2(-90.5, 178.4), Vector2(-87, 178.4), Vector2(-86, 175.4), Vector2(-82.4, 176.0), Vector2(-76.0, 176.2)])
	await over("telhados: fileira do mirante de ponta a ponta por cima do arco", Vector3(-75.4, 17.7, 176.2), OldTown.MID + 3.5, [Vector2(-75.4, 184.5), Vector2(-74.5, 192.0), Vector2(-75.4, 199.5), Vector2(-75.4, 207.0), Vector2(-74.2, 215.0)])
	await over("telhados: escada do norte ate a casa da curandeira", Vector3(-90.5, OldTown.MID, 198.0), OldTown.MID - 0.2, [Vector2(-90.5, 215.0), Vector2(-87, 215.2), Vector2(-85, 212.5)])
	await over("telhados: do pescador a taverna pelo arco do cais", Vector3(-33.4, 11.8, 180.0), 8.6, [Vector2(-32.0, 186.8), Vector2(-34.5, 194.0), Vector2(-33.6, 199.9), Vector2(-34.4, 204.0), Vector2(-34.4, 211.0)])

func run() -> void:
	await frames(5)
	p = game.player
	v = game.valley as PedrasAltas
	print("montagem: %d ms %s" % [v.build_ms, v.times])
	await frames(30)
	check(p.is_on_floor() and game.enemies.is_empty(), "comeca de pe, sem inimigos")
	check(p.ammo.values().all(func(n): return n == 0) and game.remedies == 0, "comeca sem armas de arremesso nem ervas")
	for i in PedrasAltas.PLACES_P.size():
		var pts: Array = PedrasAltas.PLACES_P[i].map(func(q): return Vector2(q.x, q.y))
		await put(ground_at(pts[0]))
		check(await route(pts), "trilha %d a pe" % i)
	var a := PedrasAltas.CAVE_A
	await put(ground_at(Vector2(-104, 68.5)))
	check(await route([a, a + Vector2(-7, 0.5), a + Vector2(-13, 3), a + Vector2(-19, 7), a + Vector2(-20, 15), a + Vector2(-19, 22), PedrasAltas.CAVE_B + Vector2(-9, -1.5), PedrasAltas.CAVE_B, Vector2(-111, 101)]), "gruta: entra por uma boca e sai pela outra")
	await put(Vector3(a.x - 19, 12.3, a.y + 7))
	check(await route([a + Vector2(-27, 6), a + Vector2(-34, 2)]) and game.room == "gruta", "gruta: salao do fundo")
	# casas: entra, sobe a escada, sai na sacada; desce ao porao onde ha
	for h: Array in PedrasAltas.HOMES:
		var at: Transform3D = v.rooms[h[0]]["at"]
		var hl: float = h[4] / 2
		var st: float = -h[3] / 2 + 0.92
		await put(at * Vector3(h[6], 0.0, hl + 1.9))
		check(await walk(at, [Vector2(h[6], hl + 1), Vector2(h[6], hl - 0.85)]) and game.room == h[0], "%s: entra pela porta" % h[0])
		check(await walk(at, [Vector2(st + 0.3, hl - 0.8), Vector2(st, hl - 1.6), Vector2(st, hl - 6.0)]) and p.global_position.y > at.origin.y + 2.9, "%s: sobe a escada" % h[0])
		check(await walk(at, [Vector2(0.3, hl - 6.0), Vector2(h[6], hl - 1.0), Vector2(h[6], hl + 0.9)]) and p.global_position.y > at.origin.y + 2.9, "%s: sai na sacada" % h[0])
		if h[7] != "":
			await put(at * Vector3(0.0, 0.1, hl - 6.2))
			check(await walk(at, [Vector2(st, hl - 6.2), Vector2(st, hl - 1.2)]) and p.global_position.y < at.origin.y - 2.8 and game.room == "porao_" + h[0], "%s: desce ao porao" % h[0])
	# passagens: cripta -> poco -> taverna, e poco -> pescador -> cais
	var ch: Transform3D = v.rooms["igreja"]["at"]
	var hx := -PedrasAltas.NAVE.x / 2 + 0.92
	await put(ch * Vector3(0, 0.1, 9.0))
	check(await walk(ch, [Vector2(0, 6), Vector2(0, 0.6), Vector2(hx, -0.4), Vector2(hx, -5.6)]) and game.room == "cripta", "igreja: desce a cripta")
	var w := PedrasAltas.WELL
	await put(ch * Vector3(1.4, -3.1, 5.5))
	var t: Array = v.under.tubes
	var ends := func(i: int, back := false) -> Array:
		var l: Array = Array(t[i]["pts"]).map(func(q): return Vector2(q.x, q.z))
		if back:
			l.reverse()
		return l.filter(func(q): return l.find(q) % 3 == 0) + [l[-1]]
	check(await route(ends.call(1)) and game.room == "passagem", "passagem da cripta ate o poco")
	check(await route([w] + ends.call(2, true)), "do poco a adega da taverna")
	await put(Vector3(w.x, 1.4, w.y))
	check(await route(ends.call(3, true)), "do poco ao porao do pescador")
	var fi: Transform3D = v.rooms["pescador"]["at"]
	check(await walk(fi, [Vector2(1.4, 2.6), Vector2(-0.9, 1.2), Vector2(-0.9, -2.6), Vector2(1.4, -3.4)]) and await route(ends.call(4) + [Vector2(-16.5, 181)]), "do porao do pescador a praia do cais")
	# pier e ponte
	await put(ground_at(Vector2(-27, 187)))
	check(await route([Vector2(-22, 187), Vector2(-15, 187), Vector2(6, 187), Vector2(7, 194)]) and p.global_position.y > 1.5, "escada do cais e ponta do pier")
	await put(ground_at(Vector2(0, 240)))
	check(await route([Vector2(30, 240)]) and p.global_position.y > 6.0 and await go(60, 240), "ponte fortificada, por baixo das duas torres")
	# penhascos: rampas e todas as pontes de corda ate o mirante
	await put(ground_at(Vector2(-98, 238)))
	var up: Array = [Vector2(-99, 257), Vector2(-117, 268), Vector2(-101, 273)]
	for m: Vector4 in PedrasAltas.MESAS:
		up.append(Vector2(m.x, m.y))
	up[-1] = Vector2(-101, 314)
	check(await route(up) and p.global_position.y > 33.0, "penhascos: do vilarejo ao mirante pelas pontes (%.1f m)" % p.global_position.y)
	for c: Array in PedrasAltas.CABINS:
		var at: Transform3D = v.rooms[c[0]]["at"]
		await put(at * Vector3(-0.7, 0.0, 4.6))
		check(await walk(at, [Vector2(-0.7, 2.3), Vector2(-0.4, 0.9)]) and game.room == c[0], "%s: entra" % c[0])
	await castle()
	await roofs()
	# estabulo de um portao ao outro
	var es: Transform3D = v.rooms["estabulo"]["at"]
	await put(es * Vector3(0, 0, 8))
	check(await walk(es, [Vector2(0, 0), Vector2(0, -8)]), "atravessa o estabulo")
	# agua funda devolve a margem
	await put(ground_at(Vector2(-30, 118)))
	await frames(40)
	await put(Vector3(10, 0.5, 118))
	await frames(150)
	check(p.global_position.y > 0.2, "agua funda: volta para a margem")
	# achados ao alcance: nenhum no ar nem enterrado
	var bad := 0
	for l in game.loots:
		var q := PhysicsRayQueryParameters3D.create(l.global_position + Vector3.UP * 0.6, l.global_position - Vector3.UP * 0.35, 1)
		if p.get_world_3d().direct_space_state.intersect_ray(q).is_empty():
			bad += 1
			print("   sem chao: ", l.global_position)
	check(bad == 0, "%d achados apoiados no chao" % game.loots.size())
	print("%d falhas" % fails)
	quit(fails)
