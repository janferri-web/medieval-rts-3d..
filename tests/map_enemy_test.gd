extends SceneTree
## Inimigos no mapa: postos, visao, desvio de casas, volta ao posto, morte do
## jogador, pontos de retorno e a luta da Dama no castelo.
## Uso: godot --headless --fixed-fps 60 -s res://tests/map_enemy_test.gd

var game: Game
var p: Player
var v: Valley
var en: Encounters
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


func put(x: float, z: float, face := 0.0) -> void:
	p.global_position = Vector3(x, v.ground(x, z) + 0.2, z)
	p.velocity = Vector3.ZERO
	p.facing = face
	p._enter(Player.State.MOVE)
	p._set_hp(Player.MAX_HP)
	await frames(30)


func group(id: String) -> Array:
	return game.enemies.filter(func(e): return is_instance_valid(e) and not e.is_dead() and e.group_id == id)


func run() -> void:
	await frames(5)
	p = game.player
	v = game.valley
	en = game.encounters
	var t0 := Time.get_ticks_msec()
	ValleyNav.new(v)
	print("grade: %d ms" % (Time.get_ticks_msec() - t0))
	t0 = Time.get_ticks_msec()
	en.reset()
	print("recriar inimigos: %d ms" % (Time.get_ticks_msec() - t0))
	await frames(60)
	var total := 1
	for id: String in Encounters.GROUPS:
		total += Encounters.GROUPS[id].size()
	check(game.enemies.size() == total and total == 26, "%d guerreiros e a Dama" % (total - 1))
	check(game.enemies.filter(func(e): return e.data.get("boss", false)).size() == 1, "um chefe so no mapa")
	var awake := 0
	for z in range(0, 300, 6):  # quantos ficam acordados ao mesmo tempo, no pior ponto do caminho
		var q := Vector2(0, z)
		awake = maxi(awake, game.enemies.filter(func(e): return Vector2(e.home.x, e.home.z).distance_to(q) < Encounters.SLEEP_FAR).size())
	print("   no maximo %d acordados ao mesmo tempo" % awake)
	var ok := true
	for e: Enemy in game.enemies:
		ok = ok and en.nav.is_open(e.home) and e.mind == Enemy.Mind.GUARD
	check(ok, "todos em lugar livre e de guarda")
	check(group("ladeira")[0].asleep and not group("estrada")[0].asleep, "quem esta longe dorme")
	ok = true
	for i in Encounters.CHECKPOINTS.size() - 1:
		var a: Vector2 = Encounters.CHECKPOINTS[i]
		var b: Vector2 = Encounters.CHECKPOINTS[i + 1]
		var path := en.nav.grid.get_id_path(en.nav.nearest(Vector3(a.x, 0, a.y)), en.nav.nearest(Vector3(b.x, 0, b.y)))
		ok = ok and path.size() > 10
	check(ok, "a grade liga a estrada ao castelo")
	for c: Vector2 in Encounters.CHECKPOINTS:
		for e: Enemy in game.enemies:
			var d := Vector2(e.home.x, e.home.z).distance_to(c)
			if d < 11.0:
				check(false, "%s perto demais do ponto de retorno %s" % [e.style, c])

	# --- longe e de guarda: ritmo reduzido, mas continua se mexendo
	await put(0, 20)
	var slow: Array = game.enemies.filter(func(e): return e.calm)
	check(slow.size() > 0 and slow.all(func(e): return not e.is_fighting()), "%d ao longe em ritmo reduzido" % slow.size())
	var a0: float = slow[0].samurai.anim.current_animation_position
	await frames(20)
	check(slow[0].samurai.anim.current_animation_position != a0, "e a animacao deles continua")
	slow[0].wake()
	check(not slow[0].calm, "percebeu: volta ao ritmo normal")
	en.reset()
	await frames(30)

	# --- visao
	var post: Enemy = group("estrada")[1]
	await put(-4, 72)
	await frames(60)
	check(not post.is_fighting(), "de longe, ninguem percebe")
	await put(-7, 52.6)
	await frames(60)
	check(group("estrada").all(func(e): return e.is_fighting()), "chegou perto: o grupo inteiro sai do esconderijo")
	check(not group("praca").any(func(e): return e.is_fighting()), "a aldeia continua quieta")
	var hit := false
	for i in 900:
		await physics_frame
		if p.hp < Player.MAX_HP:
			hit = true
			break
	check(hit, "chegam e atacam")
	# --- desiste e volta ao posto
	await put(0, 6)
	await frames(60 * 3)
	check(not group("estrada").any(func(e): return e.is_fighting()), "desistem quando o jogador foge")
	await frames(60 * 22)
	check(post.mind == Enemy.Mind.GUARD and post.global_position.distance_to(post.home) < 1.5, "voltam ao posto")
	# --- desvia de casa: jogador atras da fonte e das casas da aldeia
	var r: Enemy = en._spawn("solto", ["ashigaru", 12, 90, 0])
	await put(-14, 116)
	r.wake()
	r.data = r.data.duplicate()
	r.data["attacks"] = []
	for id in ["praca", "taverna", "curandeira", "armazem", "igreja"]:
		for e: Enemy in group(id):
			e.queue_free()
	r.global_position = Vector3(12, v.ground(12, 90) + 0.1, 90)
	r.home = r.global_position
	r.leash = 80.0
	r.keep_fighting = true
	for i in 1500:
		await physics_frame
		if r.global_position.distance_to(p.global_position) < 2.2:
			break
	check(r.global_position.distance_to(p.global_position) < 2.2, "atravessa a praca desviando (%.1f m)" % r.global_position.distance_to(p.global_position))
	await put(0, 139)
	var far := r.global_position.distance_to(p.global_position)
	for i in 1500:
		await physics_frame
		if r.global_position.distance_to(p.global_position) < 2.6:
			break
	print("   igreja: de %.1f para %.1f m, em %s" % [far, r.global_position.distance_to(p.global_position), r.global_position])
	# --- caiu na agua
	await put(0, 208)
	r.global_position = Vector3(9, 6, 227)
	await frames(90)
	check(not is_instance_valid(r) or r.is_dead(), "inimigo que cai na garganta morre")
	# --- ponto de retorno e morte do jogador
	await put(0, 205)
	await frames(30)
	check(en.checkpoint == 2, "ponte vira ponto de retorno")
	await put(0, 248)
	p.take_hit(group("subida")[0], 999.0, false, true)
	check(p.is_dead(), "jogador morre")
	await frames(60 * 5)
	check(not p.is_dead() and p.hp == Player.MAX_HP and Vector2(p.global_position.x, p.global_position.z).distance_to(Vector2(0, 205)) < 1.5, "volta na ponte com vida cheia")
	check(game.enemies.size() == total and group("armazem").size() == 2, "todos os inimigos voltam (%d)" % game.enemies.size())
	await put(0, 293)
	# --- Dama
	check(not en.gate_closed, "portao aberto antes da luta")
	await put(0, 308)
	await frames(40)
	var boss := en.boss
	check(en.gate_closed and boss.is_fighting(), "entrar no patio fecha o portao e acorda a Dama")
	var inside := true
	var blinks := 0
	var last := Enemy.State.IDLE
	for i in 60 * 30:
		await physics_frame
		p._set_hp(Player.MAX_HP)
		var q := boss.global_position
		inside = inside and Vector2(q.x, q.z).distance_to(Encounters.ARENA) < 24.0 and absf(q.y - v.ground(q.x, q.z)) < 1.0
		if boss.state == Enemy.State.BLINK and last != Enemy.State.BLINK:
			blinks += 1
		last = boss.state
		if i % 200 == 100:  # passeia encostado no muro e no portao
			var a := i * 0.011
			p.global_position = Vector3(sin(a) * 19.0, 22.3, 324 - absf(cos(a)) * 19.0)
	check(inside and blinks > 0, "Dama teleporta sem sair do patio (%d vezes)" % blinks)
	p.global_position = Vector3(0, 22.3, 303)
	p.velocity = Vector3.ZERO
	game.rig.yaw = 0.0
	for i in 90:
		p._set_hp(Player.MAX_HP)
		p.controls.move = Vector2(0, -1)
		await physics_frame
	p.controls.move = Vector2.ZERO
	check(p.global_position.z > Encounters.GATE_Z, "portao fechado segura o jogador (z %.1f)" % p.global_position.z)
	boss._damage(9999.0)
	await frames(10)
	check(en.boss_dead and not en.gate_closed, "Dama derrotada: portao abre")
	p._enter(Player.State.MOVE)
	p.take_hit(group("ladeira")[0], 999.0, false, true)
	await frames(60 * 5)
	check(not p.is_dead() and en.boss == null and game.enemies.size() == total - 1 and en.checkpoint == 3, "depois de morrer, a Dama nao volta")
	print("map_enemy_test: %d falhas" % fails.size())
	for f in fails:
		print("  - " + f)
	quit(1 if fails.size() > 0 else 0)
