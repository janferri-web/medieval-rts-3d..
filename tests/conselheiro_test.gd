extends SceneTree
## Testa o chefe Conselheiro no dojo: cada golpe, a esquiva, a defesa, a leitura
## da luta e uma luta inteira sozinho contra um jogador de mentira.
## Uso: godot --headless --fixed-fps 60 -s res://tests/conselheiro_test.gd

var game: Game
var p: Player
var b: Enemy
var fails: Array[String] = []
var results: Array = []


func check(c: bool, msg: String) -> void:
	print(("ok    " if c else "FALHA ") + msg)
	if not c:
		fails.append(msg)


func _initialize() -> void:
	game = load("res://tests/arena/arena.gd").new()
	root.add_child(game)
	run()


func frames(n: int) -> void:
	for i in n:
		await physics_frame


## Chefe novo a `dist` metros, de frente para o jogador; so faz o que o teste manda.
func setup(dist: float, attacks: Array = []) -> void:
	if is_instance_valid(b):
		b.queue_free()
		game.targets.erase(b)
		await frames(2)
	p.revive()
	p.controls.held.clear()
	p.controls.move = Vector2.ZERO
	p.global_position = Vector3(0, 0, -1.5)
	p.velocity = Vector3.ZERO
	p.facing = 0.0
	p.state = Player.State.MOVE
	b = game.spawn_enemy("conselheiro", Vector3(0, 0, -1.5 + dist))
	b.facing = PI
	b.data = b.data.duplicate()
	b.data["attacks"] = attacks
	b.block_chance = 0.0
	b.dodge_chance = 0.0
	b.cooldown = 999.0
	await frames(20)
	results.clear()


## Solta um golpe e espera acabar. Devolve o que aconteceu com o jogador.
func strike(id: String, dist: float, hold_block := false, jump := false) -> Dictionary:
	await setup(dist)
	b.global_position = Vector3(0, 0, -1.5 + dist)
	if hold_block:
		p.controls.held["circle"] = true
		p.press("circle")
		await frames(30)  # passa da hora do parry
	b._start_attack(id)
	var t := 0
	var seen := {}
	var near := 99.0
	var jumped := false
	while b.state == Enemy.State.ATTACK and t < 400:
		if jump and not jumped and b.attack_id == "rasteira_giro":
			jumped = true
			p.press("cross")
		seen[b.attack_id] = true
		near = minf(near, Vector2(b.global_position.x - p.global_position.x, b.global_position.z - p.global_position.z).length())
		await physics_frame
		t += 1
	p.controls.held.clear()
	return {"r": results.duplicate(), "t": t / 60.0, "seen": seen.keys(), "near": near, "hp": p.hp}


func run() -> void:
	await frames(20)
	p = game.player
	p.hurt.connect(func(r): results.append(r))

	await setup(4.0)
	var an := b.samurai.anim
	check(b.data["boss"] and b.samurai.weapon_path == "", "chefe de maos vazias")
	for n in ["Ginga", "Esquiva", "Socos", "Chapa", "Furacao"]:
		var path: PackedVector2Array = an.get_animation(n).get_meta("raiz", PackedVector2Array())
		check(absf((path.size() - 1) / 30.0 - an.get_animation(n).length) < 0.05, "%s: caminho do corpo completo (%d pontos)" % [n, path.size()])

	# --- cada golpe da lista e do meio dos combos acerta quem fica parado
	for c in [["jab", 1.6], ["jab", 2.1], ["direto", 1.5], ["gancho", 1.6], ["gancho", 2.1], ["dois_socos", 1.6], ["dois_socos", 2.2],
			["sequencia", 1.6], ["sequencia", 2.1], ["chapa", 1.5], ["chapa", 2.4], ["chapa", 3.3], ["chapa_curta", 1.6],
			["furacao", 1.9], ["furacao", 3.0], ["furacao", 4.2], ["rasteira", 1.4], ["rasteira", 2.2], ["rasteira", 3.1]]:
		var o: Dictionary = await strike(c[0], c[1])
		check(o["r"].has("hit") or o["r"].has("down"), "%s a %.1f m acerta: %s (vida %.0f, %.1f s, perto %.2f) %s" % [c[0], c[1], str(o["r"]), o["hp"], o["t"], o["near"], str(o["seen"])])
		check(o["near"] > 0.6, "nao entra dentro do jogador (%.2f m)" % o["near"])

	var o: Dictionary = await strike("furacao", 3.0)
	check(o["seen"] == ["furacao", "furacao_giro", "furacao_pouso"], "furacao: salta, gira e pousa")
	o = await strike("chapa", 2.4, true)
	check(o["r"] == ["blocked"], "a chapa da para defender (%s)" % str(o["r"]))
	o = await strike("rasteira", 2.2, true)
	check(o["r"] == ["down"], "a rasteira passa por baixo da defesa (%s)" % str(o["r"]))
	o = await strike("rasteira", 2.2, false, true)
	check(o["hp"] == Player.MAX_HP, "pulando, a rasteira nao pega (%s)" % str(o["r"]))

	# --- ginga em volta e nao se afasta
	await setup(1.9)
	var far := 0.0
	var side := 0.0
	for i in 360:
		await physics_frame
		far = maxf(far, b.global_position.distance_to(p.global_position))
		side = maxf(side, absf(b.global_position.x))
	check(b.samurai.anim.current_animation == "Ginga" and side > 0.3 and far < 3.0, "ginga de um lado para o outro (%.2f m) sem se afastar (%.2f m)" % [side, far])

	# --- esquiva: a espada passa por cima e ele responde
	await setup(1.6, ["jab"])
	b.dodge_chance = 1.0
	b.last_player_attack = -1
	var hp0 := b.hp
	var ducked := false
	var answer := false
	for tries in 6:
		p.press("square")
		for i in 90:
			await physics_frame
			ducked = ducked or (b.ducking and b.samurai.anim.current_animation == "Esquiva")
			answer = answer or (ducked and b.state == Enemy.State.ATTACK)
		if answer:
			break
		b.global_position = p.global_position + p.forward() * 1.6
		b.cooldown = 999.0
	check(ducked, "abaixa para fugir do corte")
	check(answer, "e contra-ataca em seguida")
	print("      vida dele depois das esquivas: %.0f de %.0f" % [b.hp, hp0])

	# --- defesa com os punhos e resposta
	await setup(1.6)
	b._set_state(Enemy.State.BLOCK)
	b.samurai.play("Socos", 0.0)
	check(not b.hit(Vector3(0, 0, 1), 1.0) and b.hp == b.max_hp, "defende golpe leve com os bracos")
	await frames(48)
	check(b.state == Enemy.State.ATTACK and b.attack_id == "dois_socos", "depois de defender, responde com socos")

	# --- apanhou duas vezes seguidas: escapa do combo
	await setup(1.6)
	b.dodge_chance = 0.3
	b.hit(Vector3(0, 0, 1), 1.0)
	check(b.state == Enemy.State.HIT, "primeiro golpe: sente")
	await frames(10)
	b.hit(Vector3(0, 0, 1), 1.0)
	check(b.ducking and b.state == Enemy.State.DODGE, "segundo golpe seguido: escapa por baixo")

	# --- golpe leve nao para a chapa; pesado derruba
	await setup(2.0)
	b._start_attack("chapa")
	await frames(10)
	b.hit(Vector3(0, 0, 1), 1.0)
	check(b.state == Enemy.State.ATTACK, "golpe leve nao interrompe a chapa")
	b.hit(Vector3(0, 0, 1), 2.4)
	check(b.state == Enemy.State.DOWN, "golpe forte derruba no meio da chapa")

	# --- le a luta: contra quem se defende, usa mais a rasteira
	await setup(2.0)
	var all: Array = Enemy.STYLES["conselheiro"]["attacks"]
	var count := func() -> int:
		var n := 0
		for i in 2000:
			b.last_attack = ""
			n += int(b._fighter_pick(all) == "rasteira")
		return n
	var normal: int = count.call()
	p.state = Player.State.BLOCK
	var guarding: int = count.call()
	p.state = Player.State.MOVE
	check(guarding > normal * 2, "contra a defesa, mais rasteiras (%d contra %d em 2000)" % [guarding, normal])

	# --- jogador caido: cruza os bracos e espera
	await setup(2.0, ["jab"])
	b.cooldown = 0.0
	p.take_hit(b, 5.0, true)
	await frames(30)
	check(b.state == Enemy.State.IDLE and b.samurai.anim.current_animation == "Idle_FoldArms", "jogador no chao: cruza os bracos")

	await _duel()
	print("== %d falha(s)" % fails.size())
	for f in fails:
		print("  - ", f)
	quit(1 if not fails.is_empty() else 0)


## Luta livre: o chefe decide tudo; o jogador de mentira ataca, defende e rola.
func _duel() -> void:
	await setup(4.0)
	b.queue_free()
	await frames(2)
	seed(7)
	b = game.spawn_enemy("conselheiro", Vector3(0, 0, 3.0))
	var used := {}
	var states := {}
	var last := ""
	var hits := 0
	var stuck := 0
	var stuck_max := 0
	var t := 0
	results.clear()
	while t < 60 * 90 and is_instance_valid(b) and not b.is_dead():
		if p.is_dead() or p.hp < 25.0:
			p._set_hp(Player.MAX_HP)
		var d := b.global_position - p.global_position
		d.y = 0
		p.controls.move = Vector2.ZERO
		if p.state == Player.State.MOVE:
			p.facing = atan2(d.x, d.z)
			if t % 70 == 0:
				p.controls.held.clear()
				var r := randf()
				if r < 0.55 and d.length() < 2.2:
					p.press("square")
				elif r < 0.7:
					p.controls.held["circle"] = true
					p.press("circle")
				elif d.length() > 2.0:
					p.global_position += d.normalized() * 0.5
		elif p.state == Player.State.ATTACK and t % 20 == 0:
			p.press("square")
		if p.state == Player.State.BLOCK and p.state_time > 1.2:
			p.controls.held.clear()
		var now := b.attack_id if b.state == Enemy.State.ATTACK else ""
		if now != last and now != "":
			used[now] = int(used.get(now, 0)) + 1
		last = now
		states[Enemy.State.keys()[b.state]] = int(states.get(Enemy.State.keys()[b.state], 0)) + 1
		stuck = stuck + 1 if b.state in [Enemy.State.IDLE, Enemy.State.CHASE] and p.state != Player.State.DOWN else 0
		stuck_max = maxi(stuck_max, stuck)
		if absf(b.global_position.x) > 8.0 or absf(b.global_position.z) > 8.0 or b.global_position.y < -0.5 or b.global_position.y > 0.6:
			check(false, "saiu do dojo: %s" % str(b.global_position))
			break
		await physics_frame
		t += 1
	for r in results:
		hits += int(r in ["hit", "down"])
	print("      luta de %.0f s: golpes %s" % [t / 60.0, str(used)])
	print("      estados %s; jogador: %d acertos em %s; vida do chefe %s" % [str(states), hits, str(results.size()), str(b.hp) if is_instance_valid(b) else "0"])
	check(used.size() >= 9, "usa golpes variados sozinho (%d diferentes)" % used.size())
	check(states.has("DODGE") and states.has("BLOCK"), "se defende e se esquiva sozinho")
	check(hits >= 5, "machuca o jogador (%d)" % hits)
	check(stuck_max < 60 * 5, "nunca fica muito tempo parado (%.1f s)" % (stuck_max / 60.0))
