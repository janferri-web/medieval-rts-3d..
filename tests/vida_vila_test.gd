extends SceneTree
## Cavalos e pesca em Rocca Bellavalle: do estabulo ao cais e a outra margem,
## beiradas, agua e portas que o cavalo recusa, e peixes no rio.
## Uso: godot --headless --fixed-fps 60 -s res://tests/vida_vila_test.gd

var ok := 0
var bad := 0
var game: Game
var v: Abrigo
var p: Player
var low := 99.0


func check(what: String, good: bool, more: Variant = "") -> void:
	if good:
		ok += 1
	else:
		bad += 1
	print("%s %s %s" % ["ok   " if good else "FALHA", what, more])


func steps(n: int) -> void:
	for i in n:
		await physics_frame


func until(f: Callable, most := 600) -> bool:
	for i in most:
		if f.call():
			return true
		await physics_frame
	return false


## Empurra o joystick para uma direcao do mundo.
func steer(dir: Vector3, k := 1.0) -> void:
	var b := game.rig.global_transform.basis
	var f := Vector3(-b.z.x, 0, -b.z.z).normalized()
	var r := Vector3(b.x.x, 0, b.x.z).normalized()
	game.controls.move = Vector2(dir.dot(r), -dir.dot(f)).normalized() * k if dir != Vector3.ZERO else Vector2.ZERO


func put(at: Vector3) -> void:
	p.global_position = at
	p.velocity = Vector3.ZERO
	p.fall_top = at.y


func mount(h: Horse) -> bool:
	for s: float in [1.1, -1.1]:
		put(h.global_transform * Vector3(s, 0.3, 0.2))
		await steps(20)
		if game.near_horse == h:
			game._on_button("use")
			return await until(func(): return p.state == Player.State.RIDE)
	return false


## Segue os pontos a cavalo; diz onde travou.
func follow(h: Horse, pts: Array) -> String:
	for q: Vector2 in pts:
		var got := await until(func():
			var to := Vector3(q.x - h.global_position.x, 0, q.y - h.global_position.z)
			steer(to.normalized(), 0.8 if to.length() < 8.0 else 1.0)
			low = minf(low, h.global_position.y)
			return to.length() < 2.2, 1500)
		if not got:
			steer(Vector3.ZERO)
			return "travou em %s indo para %s" % [h.global_position, q]
	steer(Vector3.ZERO)
	return ""


## Corre reto numa direcao e devolve onde parou.
func charge(h: Horse, from: Vector3, dir: Vector3, time := 480) -> Vector3:
	h.place(from, atan2(dir.x, dir.z))
	for i in time:
		steer(dir)
		game.controls.held["cross"] = true
		await physics_frame
	game.controls.held.clear()
	steer(Vector3.ZERO)
	await steps(60)
	return h.global_position


func _initialize() -> void:
	Game.map = "abrigo"
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	await steps(20)
	v = game.valley
	p = game.player
	var life := game.life
	check("seis cavalos", life.herd.size() == 6)
	check("longe, cavalo do pasto dorme", not life.herd[3].visible and life.herd[3].process_mode == Node.PROCESS_MODE_DISABLED)
	var barn: Transform3D = v.built["estabulo"]
	for i in 6:
		put(life.post(i) * Vector3(2.0, 0.3, 0.3))
		await steps(60)
		var h := life.herd[i]
		check("%s de pe no posto" % h.kind, h.visible and h.is_on_floor() and h.global_position.distance_to(life.post(i).origin) < 0.4, h.global_position)
		var free := 0
		for s: float in [1.0, -1.0]:
			if p._ray(h.global_transform * Vector3(0, 1, 0), h.global_transform * Vector3(s * 1.2, 1, 0)).is_empty():
				free += 1
		check("%s: da para chegar ao estribo" % h.kind, free > 0)
	# do estabulo ate o cais e a outra margem
	for i in [0, 1]:
		var h := life.herd[i]
		check("monta no estabulo (%s)" % h.kind, await mount(h), p.global_position)
		var out := [barn * Vector3(h.global_position.x - barn.origin.x - 1.0, 0, 2.0), barn * Vector3(-8.5, 0, 1.8)].map(func(a: Vector3): return Vector2(a.x, a.z))
		var way: Array = out + [Vector2(-20, -68), Vector2(-22, -66), Vector2(-21, -57), Vector2(-21.6, -47), Vector2(-16, -41.5), Vector2(-3, -38), Vector2(0, -31), Vector2(0, -22), Vector2(0, -5)]
		if i == 0:
			way += [Vector2(0, 8), Vector2(0, 30), Vector2(0, 55), Vector2(0, 66), Vector2(2, 78)]
		low = 99.0
		var stuck := await follow(h, way)
		check("%s: do estabulo %s" % [h.kind, "ate a outra margem" if i == 0 else "ate o cais"], stuck == "", stuck)
		check("nao caiu na agua", low > -0.6, low)
		await steps(90)
		game._on_button("use")
		check("desce", await until(func(): return p.state == Player.State.MOVE))
		await steps(30)
		check("no chao depois de descer", p.is_on_floor(), p.global_position)
	# beiradas, agua e portas
	var h := life.herd[2]
	put(life.post(2) * Vector3(1.1, 0.3, 0.2))
	await steps(60)
	check("monta no patio", await mount(h))
	for e: Array in [["cais", Vector3(-20, 3.3, -9), Vector3.BACK], ["cais do leste", Vector3(40, 3.3, -9), Vector3.BACK], ["terraco do estabulo", barn * Vector3(-8.4, 0.1, 2.0), Vector3.BACK]]:
		var end := await charge(h, e[1], e[2])
		check("galope contra a beira: %s" % e[0], end.y > (e[1] as Vector3).y - 1.3 and h.is_on_floor(), "%s -> %s" % [e[1], end])
	for x: float in [30.0, -20.0]:
		var top := v.ground(x, 98.0)
		var end := await charge(h, Vector3(x, top + 0.1, 98.0), Vector3.FORWARD, 700)
		check("praia da outra margem: nao entra no fundo", end.y > -0.75, end)
	for id: String in v.rooms:
		if id.begins_with("porao"):
			continue
		var r: Dictionary = v.rooms[id]
		var door: Vector3 = r["door"]
		var to: Vector3 = (r["at"].origin - door) * Vector3(1, 0, 1)
		var from := door - to.normalized() * 4.0
		var hit := game.get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(from + Vector3.UP * 2.0, from - Vector3.UP * 4.0, 1))
		if hit.is_empty():
			continue
		var end := await charge(h, hit["position"] + Vector3.UP * 0.1, to.normalized(), 200)
		check("nao entra em %s" % id, v.room_at(end) == "", end)
	h.place(life.post(3) * Vector3(4, 0.1, 0), 0.0)
	var end := await charge(h, h.global_position, Vector3.BACK, 700)
	check("beira do pasto: nao cai do penhasco", end.y > 50.0, end)
	# morre longe: outro volta ao posto
	h.hurt(9999, h.global_position + Vector3.RIGHT)
	check("sem cavalo, fica de pe", await until(func(): return p.state == Player.State.MOVE, 900))
	put(Vector3(0, 3.3, -6))
	await steps(60)
	check("cavalo novo no patio", not life.herd[2].dead and life.herd[2].global_position.distance_to(life.post(2).origin) < 1.0)
	await fishing(life)
	print("%d ok, %d falhas" % [ok, bad])
	quit(1 if bad else 0)


func fishing(life: VillageLife) -> void:
	for i in life.schools.size():
		var s := life.schools[i]
		var c := Vector3(VillageLife.SCHOOLS[i][2], -1.2, VillageLife.SCHOOLS[i][3])
		put(c)
		await steps(3)
		p.diving = true
		var wet := true
		var stone := 0
		var top := -9.0
		for n in 300:
			await physics_frame
			for f in s.fishes:
				var q := f.global_position
				top = maxf(top, q.y)
				wet = wet and q.y < -0.6 and q.y > v.ground(q.x, q.z) + 0.2
				var ball := PhysicsPointQueryParameters3D.new()
				ball.position = q
				ball.collision_mask = 1
				if n % 30 == 0 and not game.get_world_3d().direct_space_state.intersect_point(ball, 1).is_empty():
					stone += 1
		check("cardume %d (%s) na agua" % [i, s.kind], s.visible and wet and s.fishes.size() == VillageLife.SCHOOLS[i][1], "topo %.2f" % top)
		check("cardume %d fora das pedras" % i, stone == 0, stone)
	check("cardume longe dorme", not life.schools[0].visible)
	# pesca uma carpa
	var s := life.schools[1]
	put(Vector3(21, -1.8, 24))
	await steps(3)
	p.diving = true
	await steps(60)
	check("mergulhado com a lanca", p.state == Player.State.SWIM and p.fishing.on)
	p._set_hp(40.0)
	s.set_physics_process(false)
	for f in s.fishes:
		f.fear = 0.0
		f.alarm = 0.0
	s.fishes[0].global_position = p.global_position + Vector3(0, 0.8, 0) + p.forward() * 1.5
	game.controls.held["square"] = true
	await steps(24)
	game.controls.held.clear()
	await steps(160)
	check("fisgou", p.fishing.bag == ["carpa"], p.fishing.bag)
	p.diving = false
	check("na tona, a carpa vai para a Bolsa", await until(func(): return Bag.count("carpa") == 1, 900), Bag.slots)
	Bag.add("idolo_jade", Bag.SLOTS)
	p.fishing.bag.append("ayu")
	check("Bolsa cheia: come na hora e recupera vida", await until(func(): return p.hp >= 49.5, 900), p.hp)
