extends SceneTree
## Templo da Deusa (R3): vao livre, a perola escondida e a coleta.
## Uso: godot --headless --fixed-fps 60 -s res://tests/temple_test.gd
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

func pearl() -> Loot:
	for l in game.loots:
		if l.look == "perola" and not l.taken:
			return l
	return null

func sees(a: Vector3, b: Vector3) -> bool:
	var q := PhysicsRayQueryParameters3D.create(a, b, 1, [p.get_rid()])
	return root.world_3d.direct_space_state.intersect_ray(q).is_empty()

func aim(from: Vector3, to: Vector3, back := false) -> void:
	await under(from)
	var d := to - from
	p.facing = atan2(d.x, d.z) + (PI if back else 0.0)
	await frames(4)

func run() -> void:
	await frames(5)
	p = game.player
	v = game.valley as Abrigo
	await frames(20)
	var at: Transform3D = v.built["templo"]
	var ok := true
	for x: float in [-0.95, 0.0, 0.95]:  # corpo de 0,5 m de raio em todo o vao
		for y: float in [1.0, 1.8, 2.6]:
			for z: float in [-0.5, 0.0, 0.5]:
				if not fits(at * Vector3(x, y, z), 0.5):
					ok = false
	check(ok, "vao de 3 m do arco livre em toda a altura")
	ok = true
	for e: Array in [[Vector3(0, 0, 4.5), Vector3(0, 0, -1.4)], [Vector3(-0.2, 0, -1.4), Vector3(-2.3, 0, -1.9)], [Vector3(-2.3, 0, -1.9), Vector3(-2.3, 0, -5.5)]]:
		for i in 13:
			var q := (e[0] as Vector3).lerp(e[1], i / 12.0)
			if not fits(at * Vector3(q.x, 1.4, q.z), 0.75):
				ok = false
				print("  aperta em ", q)
	check(ok, "faixa de 1,5 m ate a frente e a esquerda da concha")
	var l := pearl()
	check(l != null and l.mark == null, "uma perola, sem contorno nem luz")
	var a := l.global_position
	var seen := 0
	for i in 13:
		for y: float in [1.2, 1.6, 2.0, 2.4]:
			for z: float in [0.0, 1.5, 3.0]:
				if sees(at * Vector3(-1.4 + i * 2.8 / 12.0, y, z), a):
					seen += 1
	check(seen <= 4, "do arco a perola fica escondida (%d de 156 vistas)" % seen)
	seen = 0
	for x: float in [-1.7, -1.35, -1.0, -0.7]:
		for y: float in [1.9, 2.22, 2.5]:
			for z: float in [-1.9, -1.6, -1.2]:
				if sees(at * Vector3(x, y, z), a):
					seen += 1
	check(seen >= 12, "pela esquerda e do alto ela aparece (%d de 36 vistas)" % seen)
	# encosta no fundo do jarro sem atravessar a parede
	var gap := INF
	var under_gap := INF
	for i in 200:
		var y := 1.0 - 2.0 * (i + 0.5) / 200.0
		var d := Vector3(cos(i * 2.4) * sqrt(1.0 - y * y), y, sin(i * 2.4) * sqrt(1.0 - y * y))
		var h := root.world_3d.direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(a, a + d * 0.5, 1))
		if h:
			gap = minf(gap, a.distance_to(h["position"]))
			if d.y < -0.7:
				under_gap = minf(under_gap, a.distance_to(h["position"]))
	check(gap > 0.028 and under_gap < 0.06, "apoiada no fundo do jarro (parede a %.3f, fundo a %.3f, raio 0.034)" % [gap, under_gap])
	var here := at * Vector3(-0.7, 0.95, -1.75)
	await aim(here, a, true)
	check(game.near_loot != l, "de costas para a deusa nao pega")
	await aim(at * Vector3(1.4, 0.9, -4.0), a)
	check(game.near_loot != l, "atraves da concha e do jarro nao pega")
	await aim(here, a)
	check(game.near_loot == l and game.controls.use_visible, "de frente para o jarro, o botao aparece (%.2f m)" % p.global_position.distance_to(a))
	Materials.have[Materials.PEARL] = 9
	game.open_loot()
	check(not l.taken and l.visible and Materials.count(Materials.PEARL) == 9, "sem espaco, a perola fica no jarro")
	Materials.have.clear()
	game.open_loot()
	game.open_loot()
	await frames(3)
	check(Materials.count(Materials.PEARL) == 1 and l.taken and not l.visible and p.is_swimming(), "guarda uma so, mesmo tocando duas vezes")
	check(not Arms.has(Arms.LION_AXE) and p.equipped == "", "o resto do inventario nao muda")
	# contorna, volta de frente e sobe para respirar
	for q: Vector2 in [Vector2(-2.3, -2.6), Vector2(-1.6, -5.2), Vector2(2.2, -5.0), Vector2(2.4, -2.4), Vector2(0, -1.2), Vector2(0, 5.0)]:
		var w := at * Vector3(q.x, 0, q.y)
		ok = await go(w.x, w.z) and ok
	check(ok, "contorna a escultura e volta pelo arco")
	await hold("cross", 180)
	check(p.global_position.y > -1.7, "sobe para respirar (%.2f)" % p.global_position.y)
	# materiais no inventario
	await put(ground_at(Vector2(20, -6)))
	game._toggle_inventory()
	var inv := game.inv_panel
	check(inv.slots[Materials.PEARL].visible, "aparece na fileira")
	inv.pick(Materials.PEARL)
	check(inv.name_l.text == "Pérola da Deusa das Águas" and inv.kind_l.text == "Materiais" and not inv.act.visible, "ficha em Materiais, sem gastar nada")
	inv._act()
	check(Materials.count(Materials.PEARL) == 1, "tocar nao gasta a perola")
	inv.pick(Arms.KATANA)
	check(inv.act.visible, "o botao volta nas armas")
	game._toggle_inventory()
	# peixes do templo longe do jarro e fora das pedras
	var d := v.find_child("Decoracao do rio", true, false) as RiverDecor
	var close := INF
	for i in 1500:
		d._swim_silver(d.temple_fish, 0.05, Vector3(0, 1e4, 0))
		for q in d.temple_fish.pos:
			var u := at.affine_inverse() * q
			close = minf(close, Vector2(u.x, u.z + 3.2).length())
	check(close > 2.0, "peixes so pelas laterais (%.1f m da deusa)" % close)
	Materials.have.clear()  # gastou o material: o jarro continua vazio
	game.queue_free()
	await frames(3)
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	await frames(10)
	check(pearl() == null, "ao voltar, o jarro segue vazio mesmo com a perola gasta")
	Game.fresh()
	Game.map = "abrigo"
	game.queue_free()
	await frames(3)
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	await frames(10)
	check(pearl() != null, "partida nova: ha uma perola de novo")
	print("%d falhas" % fails)
	quit(1 if fails else 0)
