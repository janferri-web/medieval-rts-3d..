extends SceneTree
## Testa a Aranha Ametista no dojo: patas, golpes, teia, veneno, cristais,
## filhotes, ponto fraco, segunda fase e lutas inteiras sozinha.
## Uso: godot --headless --fixed-fps 60 -s res://tests/aranha_test.gd [-- golpes|poderes|luta]

var game: Game
var p: Player
var b: Spider
var fails: Array[String] = []
var results: Array = []


func check(c: bool, msg: String) -> void:
	print(("ok    " if c else "FALHA ") + msg)
	if not c:
		fails.append(msg)


func _initialize() -> void:
	seed(11)
	game = load("res://scenes/dojo.tscn").instantiate()
	root.add_child(game)
	run()


func frames(n: int) -> void:
	for i in n:
		await physics_frame


func until(f: Callable, n: int) -> bool:
	for i in n:
		if f.call():
			return true
		await physics_frame
	return false


func tap(btn: String) -> void:
	p.controls.held[btn] = true
	p.press(btn)
	await frames(3)
	p.controls.held.clear()


func setup(dist: float, turn := PI) -> void:
	game.clear_foes()
	game.respawn_time = -1.0
	await frames(3)
	p.revive()
	p.controls.held.clear()
	p.controls.move = Vector2.ZERO
	p.global_position = Vector3(0, 0.02, -3.0)
	p.velocity = Vector3.ZERO
	p.facing = 0.0
	b = game.spawn_enemy("aranha", Vector3(0, 0.05, -3.0 + dist))
	b.facing = turn
	b.data = b.data.duplicate()
	b.data["attacks"] = []
	await frames(15)
	results.clear()


## Solta um golpe e devolve o resultado no jogador.
func strike(id: String, dist: float, how := "", turn := PI) -> String:
	await setup(dist, turn)
	if how == "defesa":
		p.controls.held["circle"] = true
		p.press("circle")
		await frames(30)
	b._begin(id)
	var pressed := false
	while b.state == Enemy.State.ATTACK and b.attack_id == id:
		var a: Dictionary = Spider.MOVES[id]
		var at: float = a["hit"][0] if a.has("hit") else a["leap"][0] + a["leap"][1]
		if how == "parry" and not pressed and b.state_time > at - 0.14:
			pressed = true
			p.controls.held["circle"] = true
			p.press("circle")
		if how == "rola" and not pressed and b.state_time > at - 0.16:
			pressed = true
			p.controls.move = Vector2(1, 0)
			p.press("circle")
		await physics_frame
	p.controls.held.clear()
	p.controls.move = Vector2.ZERO
	return results[0] if not results.is_empty() else "nada"


func run() -> void:
	await frames(20)
	p = game.player
	p.hurt.connect(func(r): results.append(r))
	var part := "" if OS.get_cmdline_user_args().is_empty() else OS.get_cmdline_user_args()[0]
	if part in ["", "golpes"]:
		await legs()
		await blows()
		await weak()
	if part in ["", "poderes"]:
		await powers()
	if part in ["", "luta"]:
		await duels()
	print("== %d falha(s)" % fails.size())
	for f in fails:
		print("  - " + f)
	quit(mini(fails.size(), 100))


func legs() -> void:
	await setup(6.0)
	b.data["attacks"] = ["patada"]
	b.cooldown = 99.0
	var slide := 0.0
	var steps := 0
	var far := 0.0
	var was: Array[Vector3] = b.rig.plant.duplicate()
	var from := b.global_position
	var bad := false
	for i in 240:
		p.global_position = Vector3(sin(i * 0.02) * 3.0, 0.02, -3.0)
		await physics_frame
		for l in 8:
			if b.rig._step[l] < 0.0:
				var d := (b.rig.plant[l] - was[l])
				d.y = 0.0
				if d.length() < 0.3:  # o quadro em que pousa nao conta
					slide = maxf(slide, d.length() if d.length() > 0.08 else 0.0)
				else:
					steps += 1
			var t := b.rig.joints[l * 4 + 3]
			far = maxf(far, t.distance_to(b.rig._tip(l)))
			bad = bad or not t.is_finite()
		was = b.rig.plant.duplicate()
	check(b.global_position.distance_to(from) > 0.5, "ronda em volta do jogador (%.1f m)" % b.global_position.distance_to(from))
	check(slide < 0.2 and not bad, "pata plantada nao desliza (%.2f m)" % slide)
	check(far < 0.35, "a ponta da pata chega onde deve (erro maior %.2f m)" % far)


func blows() -> void:
	for c: Array in [["patada", 1.6], ["patada", 2.5], ["patada_2", 1.6], ["patada_2", 2.5], ["mordida", 1.4], ["mordida", 2.6],
			["giro", 1.6], ["bote", 3.6], ["bote", 6.0], ["bote", 8.0]]:
		var r := await strike(c[0], c[1])
		check(r in ["hit", "down"], "%s a %.1f m acerta quem fica parado (%s, vida %.0f)" % [c[0], c[1], r, p.hp])
	check(await strike("giro", 3.0, "", 0.0) in ["hit", "down"], "giro pega quem esta atras")
	for id: String in ["patada", "mordida", "giro", "bote"]:
		var d := 5.0 if id == "bote" else 1.7
		check(await strike(id, d, "defesa") == "blocked", id + ": a defesa segura")
		var r := await strike(id, d, "parry")
		check(r == "parried" and b.dazed(), id + ": defesa na hora certa deixa tonta (%s)" % r)
		r = await strike(id, d, "rola")
		check(r in ["dodged", "nada"], id + ": rolando escapa (%s)" % r)
	check(await strike("mordida", 1.7) == "hit" and p.poison_left > 3.0, "a mordida envenena")


func cut(from: Vector3, look: float) -> float:
	p.global_position = from
	p.facing = look
	p._enter(Player.State.MOVE)
	p.loco_anim = ""
	await frames(3)
	var hp0 := b.hp
	await tap("square")
	await frames(40)
	return hp0 - b.hp


func weak() -> void:
	await setup(3.0)
	b.global_position = Vector3(0, 0.02, 0)
	var head: float = await cut(Vector3(0, 0.02, -1.5), 0.0)
	check(is_equal_approx(head, 30.0), "corte na cabeca tira 30 (%.0f)" % head)
	await setup(3.0)
	b.facing = 0.0
	b.global_position = Vector3(0, 0.02, 0)
	await frames(1)
	b.set_physics_process(false)
	var back: float = await cut(Vector3(0, 0.02, -3.2), 0.0)
	b.set_physics_process(true)
	check(is_equal_approx(back, 14.0), "corte nas costas tira 14 (%.0f)" % back)
	await setup(3.0)
	b.global_position = Vector3(0, 0.02, 0)
	b.stagger(3.0)
	await frames(20)
	var daze: float = await cut(Vector3(0, 0.02, -1.5), 0.0)
	check(is_equal_approx(daze, 60.0), "tonta, o corte na cabeca tira 60 (%.0f)" % daze)
	check(await until(func(): return not b.dazed(), 200), "volta a si depois de tonta")
	# muito golpe na cabeca tambem a deixa tonta
	await setup(3.0)
	b.global_position = Vector3(0, 0.02, -1.3)
	await frames(2)
	for i in 10:
		b.hit(Vector3(0, 0, 1), 1.0)
	check(not b.dazed(), "dez golpes seguidos na cabeca ela aguenta")
	b.hit(Vector3(0, 0, 1), 1.0)
	check(b.dazed(), "no seguinte fica tonta")
	# segunda fase
	await setup(5.0)
	b.data["attacks"] = Enemy.STYLES["aranha"]["attacks"]
	b._damage(900.0)
	check(b.enrage and b.attack_id == "furia" and b.rig.glow_to > 1.5, "com metade da vida o cristal acende")
	game.endless = true  # ninguem se defende: nao pode cair no meio
	var born := await until(func(): return b.brood() > 0, 60 * 40)
	game.endless = false
	check(born and b.brood() <= Spider.MAX_BROOD, "na segunda fase chama filhotes (%d)" % b.brood())
	b._damage(9999.0)
	await frames(5)
	check(b.is_dead() and b.brood() == 0, "ela morre e os filhotes caem juntos")
	check(await until(func(): return not is_instance_valid(b), 420), "o corpo some")


func powers() -> void:
	# teia
	await setup(6.0)
	b._begin("teia")
	check(await until(func(): return p.state == Player.State.WEBBED, 110), "a teia prende quem fica parado")
	var n := 0
	var taps := 0
	while p.state == Player.State.WEBBED and n < 300:
		await physics_frame
		n += 1
		if n % 9 == 0:
			taps += 1
			p.press("square")
	check(n < 75, "apertando os botoes se solta em %.1f s (%d toques)" % [n / 60.0, taps])
	check(p.state != Player.State.ATTACK and p.web_skin == null, "a teia some do corpo")
	await setup(6.0)
	p.web(b)
	n = 0
	while p.state == Player.State.WEBBED and n < 300:
		await physics_frame
		n += 1
	check(n > 150 and n < 180, "sem apertar nada, solta sozinho em %.1f s" % (n / 60.0))
	await setup(6.0)
	b._begin("teia")
	var got := []
	await until(func(): return not get_nodes_in_group("projetil_inimigo").is_empty(), 60)
	var shot: SpiderPowers.Shot = get_nodes_in_group("projetil_inimigo")[0]
	shot.burst.connect(func(k, _a): got.append(k))
	await until(func(): return not is_instance_valid(shot) or shot.global_position.distance_to(p.global_position) < 3.4, 60)
	await tap("square")
	await frames(20)
	check(got == ["cortada"] and p.state != Player.State.WEBBED, "a espada corta a teia no ar (%s)" % [got])
	await setup(6.0)
	p.controls.held["circle"] = true
	p.press("circle")
	b._begin("teia")
	await frames(110)
	check(p.state == Player.State.BLOCK, "a defesa segura a teia")
	p.controls.held.clear()
	# veneno
	await setup(6.0)
	b._begin("veneno")
	check(await until(func(): return p.poison_left > 0.0, 140), "o veneno acerta quem fica parado")
	var hp0 := p.hp
	await frames(60)
	check(p.hp < hp0 - 2.0 and p.state == Player.State.MOVE, "o veneno tira vida aos poucos (%.0f para %.0f)" % [hp0, p.hp])
	var pools := get_nodes_in_group("poder_aranha").size()
	check(pools == 1, "fica uma poca no chao (%d)" % pools)
	p.global_position = Vector3(4, 0.02, -5)
	check(await until(func(): return p.poison_left <= 0.0, 240), "fora da poca o veneno passa")
	check(await until(func(): return get_nodes_in_group("poder_aranha").is_empty(), 420), "a poca seca")
	p._set_hp(3.0)
	p.poison(4.0)
	await frames(200)
	check(p.hp >= 1.0 and not p.is_dead(), "so o veneno nao mata (%.0f)" % p.hp)
	game.remedies = 1
	p.poison(9.0)
	game.use_remedy()
	check(p.poison_left <= 0.0, "o remedio cura o veneno")
	# cristais
	await setup(5.5)
	b._begin("cristais")
	await until(func(): return not results.is_empty(), 200)
	check(results.has("down"), "os cristais pegam quem fica na linha (%s)" % [results])
	await setup(5.5)
	b._begin("cristais")
	await until(func(): return not get_nodes_in_group("poder_aranha").is_empty(), 90)
	p.controls.move = Vector2(1, 0)
	await frames(100)
	p.controls.move = Vector2.ZERO
	check(results.is_empty(), "andando para o lado depois do aviso, escapa (%s)" % [results])
	check(await until(func(): return get_nodes_in_group("poder_aranha").is_empty(), 200), "os cristais somem")
	# filhotes
	await setup(5.0)
	b._begin("filhotes")
	await frames(120)
	check(b.brood() == Spider.BROOD, "nascem %d filhotes" % b.brood())
	check(await until(func(): return results.has("hit"), 600), "os filhotes atacam (%s)" % [results])
	var kid: Spider = game.enemies.filter(func(e): return is_instance_valid(e) and e.style == "filhote" and not e.is_dead())[0]
	for e in game.enemies:
		if is_instance_valid(e) and e != kid and e.style == "filhote":
			e._damage(99.0)
	b.global_position = Vector3(6, 0.02, 6)
	p.revive()
	kid.cooldown = 99.0
	kid.global_position = p.global_position + p.forward() * 1.1
	await frames(2)
	await tap("square")
	await frames(25)
	check(not is_instance_valid(kid) or kid.is_dead(), "um corte mata um filhote")
	game.clear_foes()
	await frames(3)
	check(get_nodes_in_group("poder_aranha").is_empty() and game.enemies.is_empty(), "tirar inimigos limpa tudo")


## Lutas inteiras: jogador de mentira que se defende as vezes e bate quando da.
func duels() -> void:
	var wins := 0
	var log := []
	for round in 4:
		var guards := round < 2  # os dois ultimos so batem, sem se defender
		await setup(7.0)
		b.data["attacks"] = Enemy.STYLES["aranha"]["attacks"]
		var used := {}
		var t := 0
		var outside := false
		while t < 60 * 100 and not p.is_dead() and is_instance_valid(b) and not b.is_dead():
			await physics_frame
			t += 1
			if b.state == Enemy.State.ATTACK:
				used[b.attack_id] = int(used.get(b.attack_id, 0)) + (1 if b.state_time < 0.02 else 0)
			# em repouso ela fica em -0,25; espremida num canto afunda 7 cm por um quadro
			outside = outside or absf(b.global_position.x) > 8.2 or absf(b.global_position.z) > 8.2 or b.global_position.y < -0.5 or b.global_position.y > 3.0
			var to := b.global_position - p.global_position
			to.y = 0.0
			game.rig.yaw = atan2(to.x, to.z) + PI
			var near := to.length() < 2.0
			p.controls.move = Vector2.ZERO if near else Vector2(0, -1)
			p.controls.held.clear()
			if p.state == Player.State.WEBBED:
				if t % 9 == 0:
					p.press("square")
			elif guards and b.state == Enemy.State.ATTACK and to.length() < 4.0 and not b.dazed():
				p.controls.move = Vector2.ZERO
				p.controls.held["circle"] = true
				if p.state != Player.State.BLOCK and t % 20 == 0:
					p.press("circle")
			elif near and t % 12 == 0:
				p.press("square")
		if p.is_dead():
			log.append("perdeu com ela em %.0f%%" % (100.0 * b.hp / b.max_hp))
		else:
			wins += 1
			log.append("venceu com %.0f de vida" % p.hp)
		log.append("%s: %.0f s, %d golpes diferentes" % ["defende" if guards else "so bate", t / 60.0, used.size()])
		check(not outside, "luta %d: nao sai do dojo" % (round + 1))
		# numa luta curta (quem so bate cai em 10 s) so ha tempo para uns 5 golpes
		var want := 5 if guards else (4 if t >= 60 * 12 else 3)
		check(used.size() >= want, "luta %d: varia os golpes %s" % [round + 1, used])
	print("lutas: ", log)
	check(wins < 4, "quem so bate, sem se defender, nao vence sempre (%d de 4)" % wins)
