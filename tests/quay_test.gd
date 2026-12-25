extends SceneTree
## Passagem do cais (R4): vao inteiro livre, entrar e sair nadando, muro sem ilha.
## Uso: godot --headless --fixed-fps 60 -s res://tests/quay_test.gd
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

const WIND := 0.09  # quanto a corrente leva a ponta do capim

## Tunel visto de fora: ate onde (z) chega o olhar.
func depth(from: Vector3) -> float:
	var far := 9.0
	for t in v.under.tubes:
		var pts: PackedVector3Array = t["pts"]
		if absf(pts[0].x - Abrigo.GATE_X) > 0.1 or absf(pts[0].z) > 3.0:
			continue
		for q in pts:
			for x: float in [-1.2, -0.8, -0.4, 0.0, 0.4, 0.8, 1.2]:
				for y: float in [0.06, 0.4, 0.9, 1.4, 1.9]:
					var to := q + Vector3(x, y, 0)
					if not root.world_3d.direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(from, to, 1, [p.get_rid()])):
						far = minf(far, to.z)
	return far

func run() -> void:
	await frames(5)
	p = game.player
	v = game.valley as Abrigo
	await frames(20)
	var g := Abrigo.GATE_X
	var sp := root.world_3d.direct_space_state
	var ok := true
	for x: float in [-1.28, -0.7, 0.0, 0.7, 1.28]:  # a boca e um arco de cantos cheios
		for y: float in [-3.2, -2.6, -2.0, -1.5]:
			if sp.intersect_ray(PhysicsRayQueryParameters3D.create(Vector3(g + x, y, 6), Vector3(g + x, y, -6), 1)):
				ok = false
				print("  tampado em ", x, " ", y)
	check(ok, "2,70 m de vao abertos, da margem ate o fundo")
	var top := sp.intersect_ray(PhysicsRayQueryParameters3D.create(Vector3(g, -2.5, 0.5), Vector3(g, 1, 0.5), 1))
	var low := sp.intersect_ray(PhysicsRayQueryParameters3D.create(Vector3(g, -2.5, 0.5), Vector3(g, -6, 0.5), 1))
	check(top["position"].y - low["position"].y >= 2.37, "2,40 m de altura (%.2f)" % (top["position"].y - low["position"].y))
	check(absf(v.ground(g, 2.0) - low["position"].y) < 0.12, "leito e soleira sem degrau (%.2f)" % absf(v.ground(g, 2.0) - low["position"].y))
	# nada da decoracao na frente do vao, com as pontas no maior balanco
	var near := INF
	var tris := 0
	var where := {}
	var lots: Dictionary = (v.find_child("Decoracao do rio", true, false) as RiverDecor).quay
	var meshes := {"pedra": RiverProps.mesh("r1_pedra_rio"), "raiz": RiverProps.mesh("r3_raizes_arco"), "alga": RiverProps.hanging_weed(), "capim0": RiverProps.ribbon_grass(9, 3, 1), "capim1": RiverProps.ribbon_grass(8, 3, 2)}
	print("   pedra ", meshes["pedra"].get_aabb().size)
	for key: String in lots:
		var kind := key.get_slice("/", 0)
		var pts: PackedVector3Array = meshes[kind].get_faces()
		var loose := {"alga": 0.03}.get(kind, WIND if kind.begins_with("capim") else 0.0) as float
		for x: Transform3D in lots[key]:
			where[roundi(x.origin.x / 4.0)] = true
			if absf(x.origin.x - g) > 4.5:
				continue
			tris += pts.size() / 3
			for q in pts:
				near = minf(near, absf((x * q).x - g) - loose)
	check(near > 1.35, "decoracao fora do vao: %.2f m do eixo, folhas no maior balanco" % near)
	check(where.size() > 18, "o muro inteiro tem a mesma vegetacao (%d trechos)" % where.size())
	print("   ", tris, " triangulos em volta da boca")
	# pelo centro e pelas duas beiradas, fundo e alto; ida e volta
	for x: float in [0.0, -0.8, 0.8]:
		await under(Vector3(g + x * 1.6, -3.1 if x <= 0.0 else -2.7, 6.0))
		var inn := await go(g + x, 0.2) and await go(g, -8.0)
		var out := await go(g + x, 0.2) and await go(g + x * 1.6, 6.0)
		check(inn and out, "entra e volta sem botao (x %.1f)" % x)
	# rente ao muro, nos dois sentidos
	await under(Vector3(g - 9, -2.9, 2.9))
	check(await go(g + 9, 2.9) and await go(g - 9, 2.9), "nada junto ao muro nos dois sentidos")
	for e: Array in [["quina esquerda", Vector3(g - 1.2, -2.4, 1.6)], ["quina direita", Vector3(g + 1.2, -2.4, 1.6)], ["centro", Vector3(g, -2.4, 1.6)], ["rente ao leito", Vector3(g, -3.1, 1.6)], ["alto", Vector3(g, -1.2, 1.6)]]:
		print("   de fora, %s: o olhar chega a z %.1f" % [e[0], depth(e[1])])
	print("%d falhas" % fails)
	quit(1 if fails else 0)
