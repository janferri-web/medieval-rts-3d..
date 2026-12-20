extends SceneTree
## Testa os inimigos zumbis e o combate (defesa, parry, Queda do Oni, morte e ondas).
## Uso: godot --headless -s res://tests/enemy_test.gd

var game: Game
var p: Player
var fails: Array[String] = []


func check(c: bool, msg: String) -> void:
	print(("ok    " if c else "FALHA ") + msg)
	if not c:
		fails.append(msg)


func _initialize() -> void:
	_open("arena")  # sem ondas: os inimigos sao criados pelo teste
	run()


func _open(mode: String) -> void:
	if game:
		game.queue_free()
		await process_frame
	game = load("res://scenes/main.tscn").instantiate()
	game.mode = mode
	root.add_child(game)
	p = game.player


func wait(t: float) -> void:
	await create_timer(t, true, true).timeout


func place(pos: Vector3, face: float) -> void:
	p.global_position = pos
	p.velocity = Vector3.ZERO
	p.facing = face
	p.state = Player.State.MOVE
	p.controls.move = Vector2.ZERO
	await wait(0.3)


## Inimigo calmo (nao ataca, nao defende) a menos que o teste mude.
func calm(style: String, pos: Vector3) -> Enemy:
	var e := game.spawn_enemy(style, pos)
	e.block_chance = 0.0
	e.dodge_chance = 0.0
	e.cooldown = 999.0
	e.data = e.data.duplicate()
	e.data["attacks"] = []  # so ataca quando o teste mandar
	return e


func clear_enemies() -> void:
	for e in game.enemies:
		if is_instance_valid(e):
			e.queue_free()
	await wait(0.1)


func run() -> void:
	await wait(0.5)
	p = game.player
	var results: Array = []
	p.hurt.connect(func(r): results.append(r))

	# --- 5 estilos existem e surgem do chao
	var styles := Enemy.STYLES.keys()
	check(styles.size() >= 5, "%d estilos de inimigo: %s" % [styles.size(), str(styles)])
	await place(Vector3(0, 0, -4), 0.0)
	var xs := [-3.0, -1.5, 0.0, 1.5, 3.0]
	var list: Array = []
	for i in styles.size():
		list.append(calm(styles[i], Vector3(xs[i % 5], 0, 2.0)))
	await wait(0.6)
	var up := true
	for e in list:
		up = up and absf(e.global_position.y) < 0.1 and e.state in [Enemy.State.IDLE, Enemy.State.CHASE]
	check(up, "todos aparecem de pe, prontos para lutar")
	var models := {}
	for e in list:
		models[e.samurai.model_path] = true
		check(e.samurai.anim.has_animation("Sword_Block") and e.samurai.skeleton.find_bone("RightHand") >= 0, "%s: modelo proprio com animacoes" % e.style)
	check(models.size() == 5, "5 modelos diferentes")
	var boss: Enemy = list[styles.find("general")]
	check(boss.data["scale"] > 1.1, "general e maior")
	check(game.targets.size() == list.size(), "inimigos entram na lista de alvos do jogador")
	await clear_enemies()

	# --- combo leve machuca e mata
	var e: Enemy = calm("ashigaru", Vector3(0, 0, 1.3))
	await wait(0.3)
	await place(Vector3(0, 0, 0), 0.0)
	var died := []
	e.died.connect(func(x): died.append(x))
	var hp0 := e.hp
	p.press("square")
	await wait(0.35)
	check(e.hp < hp0, "□ machuca o zumbi (%.0f -> %.0f)" % [hp0, e.hp])
	check(e.state == Enemy.State.HIT and e.samurai.anim.current_animation in ["Hit_Head", "Hit_Chest"], "zumbi faz animacao de dano (%s)" % e.samurai.anim.current_animation)
	for i in 8:
		if e.is_dead():
			break
		p.press("square")
		await wait(0.35)
	check(e.is_dead() and died.size() == 1, "zumbi morre (hp %.0f)" % e.hp)
	check(e.samurai.anim.current_animation == "Death01", "animacao de morte")
	check(not game.targets.has(e), "morto sai da lista de alvos")
	await wait(4.6)
	check(not is_instance_valid(e), "corpo some depois de afundar")

	# --- inimigo ataca e machuca o jogador
	await place(Vector3(0, 0, 0), 0.0)
	e = calm("ronin", Vector3(0, 0, 1.5))
	e.facing = PI
	await wait(0.4)
	results.clear()
	e.data["attacks"] = ["slash"]
	e.cooldown = 0.0
	var t := 0.0
	while p.hp >= Player.MAX_HP and t < 3.0:
		await physics_frame
		t += 1.0 / 60.0
	check(p.hp < Player.MAX_HP, "zumbi acerta o jogador (vida %.0f)" % p.hp)
	check(p.state in [Player.State.HURT, Player.State.DOWN], "jogador faz animacao de dano (%s)" % Player.State.keys()[p.state])
	check(Enemy.attackers <= Enemy.MAX_ATTACKERS, "limite de atacantes ao mesmo tempo")
	e.data["attacks"] = []
	await wait(1.2)
	p.revive()

	# --- defesa: parado + ○ segurado
	await place(Vector3(0, 0, 0), 0.0)
	e.global_position = Vector3(0, 0, 1.4)
	e.facing = PI
	e.state = Enemy.State.IDLE
	p.controls.held["circle"] = true
	p.press("circle")
	await wait(0.5)
	check(p.state == Player.State.BLOCK and p.samurai.anim.current_animation == "Sword_Block", "parado + bola = defesa com a espada")
	var hpb := p.hp
	results.clear()
	e._try_hit_player(Enemy.ATTACKS["slash"])
	check(results == ["blocked"] and p.hp == hpb, "defesa segura o golpe: %s" % str(results))
	await wait(0.8)
	check(p.state == Player.State.BLOCK, "continua defendendo enquanto segura (t=%.1f)" % p.state_time)
	p.controls.held.erase("circle")
	await wait(0.5)
	check(p.state == Player.State.MOVE, "solta a bola = sai da defesa")

	# --- parry: defender bem na hora atordoa o zumbi; contra-ataque dobra o dano
	p.controls.held["circle"] = true
	p.press("circle")
	await wait(0.08)
	results.clear()
	e.state = Enemy.State.ATTACK
	e._try_hit_player(Enemy.ATTACKS["slash"])
	check(results == ["parried"], "defesa na hora certa = Parry (%s)" % str(results))
	check(e.state == Enemy.State.STAGGER and e.samurai.anim.current_animation == "Idle_Shield_Break", "parry deixa o zumbi tonto")
	p.controls.held.erase("circle")
	await wait(0.1)
	var hpe := e.hp
	p.press("square")
	await wait(0.4)
	check(p.crit_attack, "□ depois do parry = contra-ataque")
	check(hpe - e.hp >= 1.5 * 0.9 * Enemy.DAMAGE_PER_POWER, "contra-ataque tira dano dobrado (%.0f)" % (hpe - e.hp))
	await wait(0.8)

	# --- esquiva tem invencibilidade
	e.cooldown = 999.0
	await place(Vector3(0, 0, 0), 0.0)
	p.controls.move = Vector2(1, 0)
	p.press("circle")
	await wait(0.08)
	p.controls.move = Vector2.ZERO
	results.clear()
	hpb = p.hp
	var r: String = p.take_hit(e, 20.0, false)
	check(p.state == Player.State.DODGE and r == "dodged" and p.hp == hpb, "rolamento desvia do golpe (%s)" % r)
	await wait(1.0)

	# --- zumbi defende e o golpe forte quebra a guarda
	e.state = Enemy.State.BLOCK
	e.state_time = 0.0
	e.global_position = Vector3(0, 0, 1.4)
	e.facing = PI
	var dir := Vector3(0, 0, 1)
	hpe = e.hp
	check(not e.hit(dir, 1.0) and e.hp == hpe, "zumbi defende golpe leve de frente")
	check(e.hit(dir, 2.4) and e.state == Enemy.State.STAGGER and e.hp < hpe, "golpe forte quebra a defesa")
	# defesa de verdade: reage ao golpe do jogador
	e.state = Enemy.State.IDLE
	e.block_chance = 1.0
	await place(Vector3(0, 0, 0), 0.0)
	p.press("square")
	await wait(0.15)
	check(e.state == Enemy.State.BLOCK and e.samurai.anim.current_animation == "Sword_Block", "zumbi levanta a espada para defender")
	var blocked := []
	p.attack_blocked.connect(func(x): blocked.append(x))
	await wait(0.4)
	check(blocked.size() >= 1, "golpe do jogador bate na defesa e volta")
	e.block_chance = 0.0
	await wait(1.0)

	# --- golpe muito forte derruba e o zumbi levanta
	e.state = Enemy.State.IDLE
	e.hp = e.max_hp
	e.hit(dir, 2.4)
	check(e.state == Enemy.State.DOWN and e.samurai.anim.current_animation == "Hit_Knockback", "golpe forte derruba o zumbi")
	await wait(1.3)
	check(e.state == Enemy.State.GETUP and e.samurai.anim.current_animation == "LayToIdle", "zumbi levanta do chao")
	await wait(1.3)
	check(e.state in [Enemy.State.IDLE, Enemy.State.CHASE], "volta a lutar")
	await clear_enemies()

	# --- Queda do Oni: pulo + □ acerta varios
	await place(Vector3(0, 0, 0), 0.0)
	var group := [calm("ashigaru", Vector3(-0.9, 0, 1.6)), calm("ashigaru", Vector3(0.9, 0, 1.6)), calm("ashigaru", Vector3(0, 0, 2.4))]
	await wait(1.4)
	await place(Vector3(0, 0, 0), 0.0)
	var labels := []
	p.move_started.connect(func(l): labels.append(l))
	p.press("cross")
	await wait(0.2)
	p.press("square")
	await wait(0.1)
	check(p.state == Player.State.PLUNGE, "pulo + □ = Queda do Oni")
	var top := p.global_position.y
	var slams := []
	p.slam.connect(func(pos): slams.append(pos))
	t = 0.0
	while p.state == Player.State.PLUNGE and p.plunge_phase < 2 and t < 2.0:
		await physics_frame
		top = maxf(top, p.global_position.y)
		t += 1.0 / 60.0
	check(slams.size() == 1, "espada bate no chao com onda de choque")
	await wait(0.1)
	var hit_n := 0
	for g in group:
		if g.hp < g.max_hp:
			hit_n += 1
	check(hit_n == 3, "onda de choque acerta os 3 zumbis (%d)" % hit_n)
	check(labels.has("Queda do Oni"), "nome do golpe aparece")
	await wait(1.0)
	await clear_enemies()

	# --- jogador morre e volta (modo combate com ondas)
	await _open("combate")
	await wait(0.4)
	p = game.player
	await wait(2.5)
	check(game.wave == 1 and game.enemies.size() == 2, "onda 1 comeca com 2 zumbis (onda %d, %d)" % [game.wave, game.enemies.size()])
	for x in game.enemies:
		x._damage(9999.0)
	await wait(0.3)
	check(game.kills == 2, "abates contados (%d)" % game.kills)
	await wait(3.5)
	check(game.wave == 2 and game.enemies.size() >= 3, "proxima onda chega (onda %d)" % game.wave)
	p.hp = 5.0
	p.take_hit(game.enemies[0], 20.0, false)
	check(p.is_dead() and p.samurai.anim.current_animation == "Death01", "jogador morre")
	await wait(3.4)
	check(not p.is_dead() and p.hp == Player.MAX_HP, "jogador volta com vida cheia")
	await wait(1.6)
	check(game.wave == 2, "recomeca a mesma onda (onda %d)" % game.wave)
	check(game.hp_fill.size.x > 290.0, "barra de vida cheia")

	print("enemy_test: %d falhas" % fails.size())
	for f in fails:
		print("  - " + f)
	quit(1 if fails.size() > 0 else 0)
