extends SceneTree
## Tunel dos Dois Nos (P3): segredo guardado do rio, caminho livre, ida e volta.
## Uso: godot --headless --fixed-fps 60 -s res://tests/tunnel_test.gd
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

var line: PackedVector3Array
var cams: Array[Vector3] = []

func seen(q: Vector3) -> bool:
	for c in cams:
		if not root.world_3d.direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(c, q, 1, [p.get_rid()])):
			return true
	return false

func at(d: float) -> Vector2:
	var o := Abrigo.on_line(line, d).origin
	return Vector2(o.x, o.z)

func along(from: float, to: float) -> bool:
	var pts: Array = []
	var n := int(absf(to - from) / 2.0) + 1
	for i in n + 1:
		pts.append(at(lerpf(from, to, float(i) / n)))
	return await route(pts)

func run() -> void:
	await frames(5)
	p = game.player
	v = game.valley as Abrigo
	await frames(20)
	line = v.doca_line()
	var d := v.find_child("Decoracao do rio", true, false) as RiverDecor
	var tube: Dictionary = {}
	for t: Dictionary in v.under.tubes:
		if t["pts"] == line:
			tube = t
	# 1. nada de gente se ve do rio
	for x: float in [-9.0, -5.0, -2.5, -1.6, -1.28, -0.8, 0.0, 0.8, 1.28, 1.6, 2.5, 5.0, 9.0]:
		for z: float in [1.05, 1.6, 2.8, 5.0, 9.0, 14.0]:
			for y: float in [-3.2, -2.6, -1.8, -1.0]:
				cams.append(Vector3(Abrigo.GATE_X + x, y, z))
	var last := 0.0
	for i in 40:
		var far := 10.5 + i * 0.1
		for y: float in [0.6, 1.0, 1.45]:
			var w := TunnelDecor.wall(tube, far, y, -1.0)
			if seen(w.origin + w.basis.z * 0.17):
				last = far
	var first := INF
	for e: Array in TunnelDecor.WORN:
		first = minf(first, float(e[0]) - float(e[3]))
	first = minf(first, TunnelDecor.PAIRS[0] - TunnelDecor.GAP / 2.0 - 0.22)
	print("   parede da esquerda: do rio se ve ate %.1f m; primeiro sinal de gente em %.2f m" % [last, first])
	check(first - last >= 0.75, "folga de 0,75 m entre o que se ve e o primeiro sinal")
	check(d.loops.size() == 4, "quatro alcas, uma vez so")
	var hidden := true
	var tris := 0
	var deep := 0.0
	for m in d.loops:
		var pts := m.mesh.get_faces()
		tris += pts.size() / 3
		for i in range(0, pts.size(), 40):
			if seen(m.global_transform * pts[i]):
				hidden = false
		deep = maxf(deep, m.mesh.get_aabb().end.z)
	check(hidden, "nenhuma ponta das alcas aparece do rio")
	check(tris <= 9600, "alcas leves: %d triangulos" % tris)
	check(deep <= 0.19, "alcas rentes a pedra: %.3f m" % deep)
	# 2. largura que sobra, com tudo o que foi posto
	var meshes := {"pedra": RiverProps.mesh("r1_pedra_rio"), "raiz": RiverProps.mesh("r3_raizes_arco"), "alga": RiverProps.hanging_weed(), "capim": RiverProps.ribbon_grass(9, 3, 1)}
	var reach := {}  # metro -> [esquerda, direita]
	var put_in := func(q: Vector3, loose: float) -> void:
		var far := 0.0
		var best := INF
		for i in line.size():
			var l := Vector2(q.x - line[i].x, q.z - line[i].z).length()
			if l < best:
				best = l
				far = i
		var a := line[maxi(int(far) - 1, 0)]
		var b := line[mini(int(far) + 1, line.size() - 1)]
		var dir := Vector2(b.x - a.x, b.z - a.z).normalized()
		var side := Vector2(q.x - line[int(far)].x, q.z - line[int(far)].z).dot(Vector2(-dir.y, dir.x))
		if not reach.has(int(far)):
			reach[int(far)] = [1.3, 1.3]
		var k := 0 if side < 0.0 else 1
		reach[int(far)][k] = minf(reach[int(far)][k], absf(side) - loose)
	for kind: String in d.tunnel:
		var pts: PackedVector3Array = (meshes[kind] as Mesh).get_faces()
		for x: Transform3D in d.tunnel[kind]:
			for q in pts:
				put_in.call(x * q, 0.09 if kind == "capim" else 0.03 if kind == "alga" else 0.0)
	for m in d.loops:
		for q in m.mesh.get_faces():
			put_in.call(m.global_transform * q, 0.02)
	var least := INF
	for k: int in reach:
		least = minf(least, reach[k][0] + reach[k][1])
	check(least >= 1.5, "menor largura livre: %.2f m" % least)
	# 3. ida e volta sem apertar nada alem do mergulho
	await under(Vector3(Abrigo.GATE_X, -3.0, 5.0))
	var t0 := Engine.get_physics_frames()
	var ok := await along(0.0, 24.0)
	check(ok, "do cais ate a segunda dupla")
	ok = await along(24.0, 35.0)
	check(ok and p.global_position.y > 0.3, "chega a pe na doca")
	print("   travessia direta: %.1f s" % ((Engine.get_physics_frames() - t0) / 60.0))
	t0 = Engine.get_physics_frames()
	ok = await along(35.0, 25.5)
	hold("circle", 50)
	ok = ok and await along(25.5, 0.0) and await go(Abrigo.GATE_X, 5.0)
	check(ok, "da doca de volta ao rio (%.1f s)" % ((Engine.get_physics_frames() - t0) / 60.0))
	# 4. colado nas alcas, meia-volta e colado de novo: nada prende
	for m: float in TunnelDecor.PAIRS:
		var o := Abrigo.on_line(line, m)
		var w := TunnelDecor.wall(tube, m, 0.0, -1.0)
		var near_wall := func(far: float) -> Vector2:
			var q := TunnelDecor.wall(tube, far, 0.0, -1.0)
			var e := q.origin + q.basis.z * 0.55
			return Vector2(e.x, e.z)
		await under(o.origin + Vector3.UP * 0.4)
		ok = await route([near_wall.call(m - 1.6), near_wall.call(m + 1.6), near_wall.call(m - 1.6), Vector2(o.origin.x, o.origin.z)])
		check(ok, "nada rente as alcas e da meia-volta no metro %.1f" % m)
		var cam := game.rig.cam.global_position
		check(v.under.inside(cam) >= 0, "camera dentro do tunel no metro %.1f" % m)
	# 5. la dentro abafa; no rio, nao
	check(v.stone_near(Vector3(Abrigo.on_line(line, 16).origin.x, -2, Abrigo.on_line(line, 16).origin.z)) > 0.9 and v.stone_near(Vector3(Abrigo.GATE_X, -2, 3)) == 0.0, "som abafado so dentro do tunel")
	print("%d falhas" % fails)
	quit(1 if fails else 0)
