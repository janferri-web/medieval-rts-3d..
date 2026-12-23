extends SceneTree
## Construcoes: da para entrar em todas (jogador e grade dos inimigos), achados
## ao alcance, inimigos escondidos que saem para atacar, torre depois da Dama.
## Uso: godot --headless --fixed-fps 60 -s res://tests/house_test.gd

var game: Game
var p: Player
var v: Valley
var fails: Array[String] = []


func check(c: bool, msg: String) -> void:
	print(("ok    " if c else "FALHA ") + msg)
	if not c:
		fails.append(msg)


func _initialize() -> void:
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	run()


func frames(n: int) -> void:
	for i in n:
		await physics_frame


func put(q: Vector3) -> void:
	p.global_position = Vector3(q.x, v.ground(q.x, q.z) + 0.2, q.z)
	p.velocity = Vector3.ZERO
	p._enter(Player.State.MOVE)
	p._set_hp(Player.MAX_HP)
	p.controls.move = Vector2.ZERO
	await frames(12)


func walk(q: Vector3, near := 0.6) -> bool:
	for i in 260:
		var to := Vector2(q.x - p.global_position.x, q.z - p.global_position.z)
		if to.length() < near:
			break
		game.rig.yaw = atan2(to.x, to.y) + PI
		p.controls.move = Vector2(0, -0.8)
		await physics_frame
	p.controls.move = Vector2.ZERO
	return Vector2(q.x - p.global_position.x, q.z - p.global_position.z).length() < near + 0.3


## Erva e arma no chao; interromper antes de encostar nao perde o achado.
func grounds() -> void:
	for look: String in ["erva", "arma"]:
		var l: Loot = game.loots.filter(func(x): return x.look == look)[0]
		check(v.room_at(l.global_position) == "" and absf(l.global_position.y - v.ground(l.global_position.x, l.global_position.z)) < 0.1, look + " no chao, ao ar livre")
		game.remedies = 1
		p.ammo[l.id] = 0
		await put(l.global_position + Vector3(0.9, 0, 0.9))
		game.controls.press("use")
		await frames(20)
		p.take_hit(l, 1.0, false)
		await frames(40)
		check(not l.taken and p.samurai.sword_in_hand and l.visible, look + ": levou golpe antes de pegar, continua la")
		game.controls.press("use")
		var seen := false
		for i in 130:
			await physics_frame
			seen = seen or p.samurai.prop != null
		check(seen, look + " aparece na mao")
		check(not l.mark.visible, look + ": o contorno some")
		check(l.taken and not l.visible and (game.remedies == 2 if look == "erva" else int(p.ammo[l.id]) == l.gifts[l.id]), look + " guardada")
	var e: Loot = game.loots.filter(func(x): return x.look == "erva")[1]
	game.remedies = Game.REMEDY_MAX
	await put(e.global_position + Vector3(0.6, 0, 0.6))
	game.controls.press("use")
	await frames(10)
	check(not e.taken and p.state == Player.State.MOVE, "cheio de ervas: deixa para depois")
	game.remedies = 2


func run() -> void:
	await frames(5)
	p = game.player
	v = game.valley
	var en := game.encounters
	var nav := en.nav
	en.clear()
	check(v.rooms.size() == 11, "%d construcoes por dentro" % v.rooms.size())
	en._open_keep()
	await frames(10)
	for id: String in v.rooms:
		var r: Dictionary = v.rooms[id]
		var at: Transform3D = r["at"]
		var d: Vector3 = r["inv"] * r["door"]
		var top := -INF
		for i in 25:
			var q := at * Vector3(lerpf(-1, 1, (i % 5) / 4.0) * r["half"].x, 0, lerpf(-1, 1, (i / 5) / 4.0) * r["half"].y)
			top = maxf(top, v.ground(q.x, q.z) - at.origin.y)
		check(top < 0.04, "%s: chao plano (%.2f)" % [id, top])
		await put(at * Vector3(d.x, 0, d.z + 3.5))
		var ok: bool = await walk(at * Vector3(d.x, 0, d.z - 1.6))
		await frames(3)
		check(ok and game.room == id and game.rig.indoor, "%s: entra pela porta (%s)" % [id, game.room])
		var a := nav.nearest(at * Vector3(d.x, 0, d.z - 1.6))
		var b := nav.nearest(at * Vector3(d.x, 0, d.z + 4.0))
		check(v.room_at(Vector3(a.x, at.origin.y + 0.5, a.y)) == id and nav.grid.get_id_path(a, b).size() > 2, id + ": inimigo passa pela porta")
	# achados: alcancaveis a pe pela grade
	for l in game.loots:
		var c := nav.nearest(l.global_position)
		var hall := nav.nearest(Vector3(0, 0, 92) if l.global_position.z < 200 else Vector3(0, 0, 312))
		var far := Vector2(c.x - l.global_position.x, c.y - l.global_position.z).length()
		check(far < Loot.REACH and nav.grid.get_id_path(hall, c).size() > 1, "%s em %s ao alcance (%.1f m)" % [l.look, l.global_position.round(), far])
	var n0 := game.remedies
	var l: Loot = game.loots.filter(func(x): return x.gifts.has("remedio"))[0]
	var c := nav.nearest(l.global_position)
	await put(Vector3(c.x, 0, c.y))
	check(game.controls.use_visible, "botao da mao aparece")
	game.controls.press("use")
	check(p.state == Player.State.PICKUP and not l.taken, "samurai se abaixa para pegar")
	await frames(110)
	check(p.state == Player.State.MOVE and p.samurai.sword_in_hand and p.samurai.prop == null, "levanta com a katana na mao")
	check(l.taken and game.remedies > n0 and not game.controls.use_visible, "abre e guarda o remedio")
	await grounds()
	p._set_hp(40.0)
	game.controls.press("heal")
	check(p.hp == 85.0, "remedio cura 45")
	p._set_hp(Player.MAX_HP)
	n0 = game.remedies
	game.controls.press("heal")
	check(game.remedies == n0, "com a vida cheia nao gasta")

	# escondidos
	en.reset()
	await frames(30)
	check(game.enemies.all(func(e): return e.ambush or e.data.get("boss", false)), "nenhum guerreiro exposto")
	for e: Enemy in game.enemies:
		if e.corpse and not e.lying:
			check(false, "%s devia estar deitado" % e.group_id)
	for id: String in ["taverna", "armazem", "igreja", "capela", "celeiro", "curandeira"]:
		var g: Array = game.enemies.filter(func(e): return is_instance_valid(e) and e.group_id == id)
		check(g.all(func(e): return v.room_at(e.home) == id), id + ": inimigos dentro")
		var r: Dictionary = v.rooms[id]
		var d: Vector3 = r["inv"] * r["door"]
		await put(r["at"] * Vector3(d.x, 0, d.z + 3.0))
		await walk(r["at"] * Vector3(d.x, 0, d.z - (5.0 if id == "igreja" else 1.2)))
		var hit := false
		for i in 60 * 9:
			await physics_frame
			if p.hp < Player.MAX_HP:
				hit = true
				break
		check(hit, id + ": quem entra e atacado")
		for e in g:
			if is_instance_valid(e):
				e._damage(9999.0)
		await frames(10)
	# morto que levanta
	var m: Enemy = game.enemies.filter(func(e): return e.group_id == "praca")[0]
	await put(m.home + Vector3(0, 0, -9))
	await frames(30)
	check(m.lying and not m.is_fighting() and m.samurai.skeleton.get_bone_global_pose(m.samurai.skeleton.find_bone("Head")).origin.y < 0.6, "de longe, so um corpo no chao")
	await put(m.home + Vector3(0, 0, -4.5))
	await frames(30)
	check(m.state == Enemy.State.GETUP and not m.lying, "chegou perto: levanta")
	await frames(90)
	check(m.is_fighting() and m.state != Enemy.State.GETUP, "e parte para a luta")
	# torre fechada ate a Dama cair
	game.queue_free()
	await frames(2)
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	await frames(10)
	p = game.player
	v = game.valley
	await put(Vector3(0, 0, 331))
	game.encounters.boss.sight = 0.0
	game.encounters.boss.attack_id = ""
	await walk(Vector3(0, 0, 337))
	check(p.global_position.z < 335.0, "torre do castelo trancada antes da luta")
	game.encounters.boss._damage(9999.0)
	await frames(170)
	p._set_hp(Player.MAX_HP)
	await walk(Vector3(0, 0, 337))
	check(p.global_position.z > 336.0, "Dama derrotada: a torre abre")
	print("house_test: %d falhas" % fails.size())
	for f in fails:
		print("  - " + f)
	quit(1 if fails.size() > 0 else 0)
