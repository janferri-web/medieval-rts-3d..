extends SceneTree
## Natureza do resto do rio (R5): variedade em cada trecho, bichos dentro da
## agua e reagindo ao jogador, e nada fechando a passagem.
var game: Game
var fails := 0

func check(c: bool, msg: String) -> void:
	if not c:
		fails += 1
	print(("ok " if c else "FALHA ") + msg)

func _initialize() -> void:
	Game.map = "abrigo"
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	run()

func frames(n: int) -> void:
	for i in n:
		await process_frame

func run() -> void:
	await create_timer(0.6).timeout
	var v := game.valley as Abrigo
	var nat := v.find_child("Natureza do rio", true, false) as RiverNature
	check(nat != null, "natureza do rio montada")
	for z: Dictionary in nat.zones:
		var k: Dictionary = nat.kinds[z["name"]]
		check(k.size() >= 6, "%s: %d tipos diferentes %s" % [z["name"], k.size(), str(k.keys())])

	# o jardim de corais: cheio e variado, sem tampar o que precisa ficar livre
	var reef := v.find_child("Recife do rio", true, false) as RiverReef
	var total := 0
	for k: String in reef.count:
		total += int(reef.count[k])
	check(reef.count.size() >= 10 and total > 5000, "recife: %d tipos, %d pecas" % [reef.count.size(), total])
	check(reef.stones > 1500, "recife: %d rochas e pedras" % reef.stones)
	var high := 0
	var blocked := 0
	for e: Array in reef.placed:
		var t: Transform3D = e[1]
		var mesh: Mesh = RiverProps.mesh(RiverReef.STONE) if e[0] == "rocha" else (RiverReef._maker(e[0]).call() as Mesh)
		if t.origin.y + mesh.get_aabb().end.y * t.basis.get_scale().y > 0.02:
			high += 1
		var q := Vector2(t.origin.x, t.origin.z)
		if (absf(q.x - Abrigo.GATE_X) < 5.0 and q.y + Abrigo.shore(q.x) < 9.5) or q.distance_to(Vector2(RiverDecor.CART.x, RiverDecor.CART.y)) < 3.6:
			blocked += 1
	check(high == 0, "nenhum coral ou rocha passa da superficie (%d)" % high)
	check(blocked == 0, "boca do cais e carga da carroca livres (%d)" % blocked)

	var p := game.player
	p.set_physics_process(false)
	game.set_process(false)
	var cam := Camera3D.new()
	root.add_child(cam)
	cam.make_current()
	for z: Dictionary in nat.zones:
		var mid: Vector2 = z["c"]
		cam.global_position = Vector3(mid.x, -1.5, mid.y)
		p.global_position = Vector3(mid.x, -2.0, mid.y)
		await frames(240)
		var out := 0
		var fish := 0
		for s: Dictionary in z["shoals"]:
			for q: Vector3 in s["pos"]:
				fish += 1
				if q.y > -0.2 or q.y < v.ground(q.x, q.z) or not is_finite(q.x):
					out += 1
		check(out == 0, "%s: %d peixes, todos entre o fundo e a superficie" % [z["name"], fish])

	# garca sai de perto, sapo pula, pato se afasta
	var juncal: Dictionary = nat.zones[1]
	var heron: Dictionary = juncal["herons"][0]
	var at: Vector2 = heron["at"]
	cam.global_position = Vector3(at.x, 2.0, at.y - 6.0)
	p.global_position = Vector3(at.x + 2.0, -0.3, at.y - 2.0)
	await frames(180)
	check((heron["at"] as Vector2).distance_to(at) > 1.0, "a garca sai andando quando alguem chega (%.1f m)" % (heron["at"] as Vector2).distance_to(at))
	var frog: Dictionary = juncal["frogs"][0]
	var home: Vector3 = frog["home"]
	p.global_position = home + Vector3(1.2, -0.9, 0)
	await frames(90)
	check(float(frog["away"]) > 0.0, "o sapo pula na agua")
	var lake: Dictionary = nat.zones[6]
	var duck: Dictionary = lake["ducks"][0]
	var node: Node3D = duck["node"]
	cam.global_position = node.position + Vector3(0, 2, 4)
	p.global_position = node.position + Vector3(1.5, -0.9, 0)
	var gap := node.position.distance_to(p.global_position)
	await frames(200)
	check(node.position.distance_to(p.global_position) > gap + 0.8 and absf(node.position.y) < 0.05, "o pato se afasta, na linha d'agua: %.1f -> %.1f m" % [gap, node.position.distance_to(p.global_position)])

	# o meio do rio segue livre de ponta a ponta nas paisagens novas
	var space := root.world_3d.direct_space_state
	var shape := SphereShape3D.new()
	shape.radius = 0.5
	var shut: Array = []
	for z: Array in RiverNature.ZONES:
		var x: float = z[1]
		while x < float(z[2]):
			var free := false
			for w in range(8, 56, 2):
				var q := PhysicsShapeQueryParameters3D.new()
				q.shape = shape
				q.transform = Transform3D(Basis(), Vector3(x, -1.6, float(w) - Abrigo.shore(x)))
				if space.intersect_shape(q, 1).is_empty():
					free = true
					break
			if not free:
				shut.append(x)
			x += 1.0
	check(shut.is_empty(), "da para nadar ao longo do rio (fechado em %s)" % str(shut))
	print("%d falhas" % fails)
	quit(1 if fails else 0)
