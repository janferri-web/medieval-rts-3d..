extends SceneTree
## Duelos apostados: conversa, aposta de moedas e de item, vitoria, derrota,
## saida da roda, jogo salvo e cada tecnica do Goro.
## Uso: godot --headless --fixed-fps 60 -s res://tests/duelos/duelos_test.gd -- [apostas | tecnicas]

var g: Game
var p: Player
var fails := 0


func check(ok: bool, msg: String) -> void:
	print(("ok    " if ok else "FALHA ") + msg)
	fails += 0 if ok else 1


func _initialize() -> void:
	run()


func frames(n: int) -> void:
	for i in n:
		await physics_frame


func until(f: Callable, secs := 12.0) -> bool:
	for i in int(secs * 60):
		if f.call():
			return true
		await physics_frame
	return false


func talk() -> void:
	var v: Villager = g.villagers["goro"]
	p.global_position = v.global_position + Vector3(sin(v.home_yaw), 0, cos(v.home_yaw)) * 1.7 + Vector3.UP * 0.05
	p.velocity = Vector3.ZERO
	await until(func(): return g.near_folk == v, 4.0)
	g._on_button("use")
	await process_frame


func has(id: String) -> bool:
	var b := g.folk.menu.list.get_node_or_null("Fala_" + id.validate_node_name()) as Button
	return b != null and not b.disabled


func begin(id: String) -> void:
	g.folk._pick(id)
	await until(func(): return g.training.running() and not g.training.busy)


func over() -> void:
	await until(func(): return not g.training.running())
	await until(func(): return g.folk.talking(), 6.0)
	g.folk.close()
	await frames(5)


func bets() -> void:
	Purse.coins = 100
	await talk()
	check(g.folk.talking() and paused, "conversa com o Goro")
	check(has("m:40") and has("m:100") and not has("m:200") and has("m:0"), "so oferece a aposta que cabe na bolsa")
	var from := p.global_position
	await begin("m:40")
	var foe := g.training.foe
	check(foe is Goro and foe.sparring, "o lutador e o Goro")
	check(Purse.coins == 100, "a aposta so sai da bolsa no fim")
	check(g.save_block() != "", "nao salva no meio do duelo")
	check(not g.villagers["goro"].visible, "quem conversa sai de cena")
	foe._damage(9999.0)
	await over()
	check(Purse.coins == 100 + 60, "vitoria paga 60 (tem %d)" % Purse.coins)
	check(Arms.has("leme_mudo") and Duels.won("goro") == 1, "primeira vitoria: Leme-Mudo")
	check(p.global_position.distance_to(from) < 3.0, "volta para onde estava")
	check(p.wield("leme_mudo"), "da para empunhar o Leme-Mudo")
	p.wield(Arms.KATANA)
	# derrota com item
	Arms.give("sabre")
	check("sabre" in Duels.items() and not Arms.KATANA in Duels.items(), "aposta arma guardada, nunca a que esta em uso")
	await talk()
	g.folk._pick("itens")
	await process_frame
	check(has("i:sabre"), "lista os itens")
	await begin("i:sabre")
	p.take_hit(g.training.foe, 9999.0, false)
	check(not p.is_dead(), "cair no duelo nao mata")
	await over()
	check(not Arms.has("sabre") and Duels.held["goro"] == {"sabre": 1} and Purse.coins == 160, "perdeu o sabre, e so ele")
	var kept := Quests.pack()
	Quests.unpack(JSON.parse_string(JSON.stringify(kept)))
	check(Duels.held["goro"] == {"sabre": 1} and Duels.won("goro") == 1, "o jogo salvo lembra")
	Quests.unpack({"duels": {"wins": {"ninguem": 3, "goro": -2}, "held": {"goro": {"nada": 1}}}})
	check(Duels.wins == {"goro": 0} and Duels.held == {}, "arquivo estranho nao quebra")
	Quests.unpack(kept)
	# vence e recupera
	await talk()
	await begin("m:100")
	g.training.foe._damage(9999.0)
	await over()
	check(Arms.has("sabre") and Duels.held.is_empty() and Purse.coins == 310, "venceu: sabre de volta e 150 moedas")
	# derrota com moedas, saindo da roda
	await talk()
	await begin("m:200")
	p.global_position += Vector3(12.0, 0.5, 0)
	await frames(60)
	check(g.training.running(), "sair da roda avisa primeiro")
	p.global_position += Vector3(-12.0, 0.5, 0)
	await frames(200)
	check(g.training.running(), "voltou a tempo: a luta segue")
	p.mercy = true
	g.training.foe.set_drill("hit")
	p.global_position = Vector3(g.training.mid.x + 12.0, p.global_position.y + 0.8, g.training.mid.y)
	await over()
	check(Purse.coins == 110, "ficou fora: perdeu 200 (tem %d)" % Purse.coins)
	# treino sem aposta
	await talk()
	await begin("m:0")
	g.training.foe._damage(9999.0)
	await over()
	check(Purse.coins == 110 and Duels.won("goro") == 2, "sem aposta: nada muda")
	Purse.coins = 0
	Arms.owned = [Arms.KATANA, Arms.BOW, Arms.LANCE]
	Purse.goods = {}
	await talk()
	check(has("m:0") and not has("m:40") and not has("itens"), "sem nada, so treino")
	g.folk.close()
	check(Quests.board().any(func(m): return m[0] == "goro"), "aparece na aba Missoes")


func arts() -> void:
	Purse.coins = 500
	await talk()
	await begin("m:0")
	var b := g.training.foe as Goro
	var used: Array = []
	b.art_used.connect(func(id): used.append(id))
	var mid := Vector3(g.training.mid.x, b.global_position.y, g.training.mid.y)
	var place := func(dist: float) -> void:
		b.set_drill("fim")
		b.calm_waters()
		p.revive_quiet()
		p._set_hp(Player.MAX_HP)
		b.global_position = mid + Vector3(-dist / 2, 0.1, 0)
		p.global_position = mid + Vector3(dist / 2, 0.1, 0)
		b.facing = PI / 2
		p.facing = -PI / 2
	# enguia
	place.call(6.0)
	await frames(20)
	b._start_art("enguia")
	await until(func(): return p.hp < Player.MAX_HP, 4.0)
	check(p.hp < Player.MAX_HP and p.state == Player.State.DOWN, "enguia derruba quem fica parado (vida %d)" % p.hp)
	await frames(100)
	place.call(6.0)
	await frames(20)
	b._start_art("enguia")
	await until(func(): return b.art_done)
	for i in 120:
		p.global_position.z = mid.z + minf(i * 0.075, 5.0)
		p.velocity = Vector3.ZERO
		await physics_frame
	check(p.hp == Player.MAX_HP, "enguia: correr para o lado escapa")
	# sino
	place.call(5.0)
	await frames(20)
	b._start_art("sino")
	await until(func(): return p.state == Player.State.WEBBED, 4.0)
	check(p.state == Player.State.WEBBED, "sino prende quem fica parado")
	for i in 5:
		p.press("square")
		await frames(4)
	await until(func(): return p.state != Player.State.WEBBED, 1.0)
	check(p.state != Player.State.WEBBED, "apertar os botoes quebra o sino")
	place.call(5.0)
	p.web_safe = 0.0
	await frames(20)
	b._start_art("sino")
	await until(func(): return b.art_done)
	p.global_position.z += 2.5
	await frames(90)
	check(p.state != Player.State.WEBBED, "sair do circulo escapa do sino")
	# reflexo
	place.call(6.0)
	await frames(20)
	b._start_art("reflexo")
	await until(func(): return b.art_done)
	await frames(80)
	var r: WaterArts.Reflection = null
	for w in b.works:
		if is_instance_valid(w) and w is WaterArts.Reflection:
			r = w
	check(r != null and g.targets.has(r), "o reflexo vira alvo")
	if r:
		check(r.contains(r.global_position + Vector3.UP), "da para acertar o reflexo")
		r.hit(Vector3.FORWARD, 1.0)
		check(r.is_dead() and not g.targets.has(r), "um golpe desfaz o reflexo")
	await frames(60)
	place.call(6.0)
	await frames(20)
	b._start_art("reflexo")
	await until(func(): return p.hp < Player.MAX_HP, 5.0)
	check(p.hp < Player.MAX_HP, "o reflexo acerta quem o ignora (vida %d)" % p.hp)
	# bruma
	await frames(60)
	place.call(6.0)
	await frames(20)
	b.set_drill("")
	b.sparring = true
	b._start_art("bruma")
	await until(func(): return b.veil > 0.9, 5.0)
	check(b.veil > 0.9 and is_instance_valid(b.mist), "some na bruma")
	check(b.samurai.skeleton.find_children("Lanterna", "OmniLight3D", true, false).size() == 1 and b.samurai.skeleton.find_child("Chama", true, false).visible, "a lanterna continua acesa")
	b.hit(Vector3.RIGHT, 1.0)
	check(b.state == Enemy.State.STAGGER, "achado na bruma: fica tonto")
	await until(func(): return b.veil < 0.05, 4.0)
	check(b.veil < 0.05, "e a bruma se desfaz")
	# gesto interrompido
	b.set_drill("fim")
	place.call(3.0)
	await frames(20)
	b.set_drill("")
	b._start_art("enguia")
	await frames(10)
	b.hit(Vector3.RIGHT, 1.4)
	check(b.state == Enemy.State.HIT and not b.art_done, "um golpe interrompe a tecnica")
	# peso: do gesto ao corte da tempo de reagir, e depois sobra uma brecha
	for id: String in Goro.BLOWS:
		var mv: Dictionary = Goro.BLOWS[id]
		place.call(12.0)
		await frames(20)
		b._start_attack(id)
		var clock := 0.0
		var cut := -1.0
		var last := 0.0
		while b.state == Enemy.State.ATTACK and b.attack_id == id and clock < 9.0:
			await physics_frame
			clock += 1.0 / 60.0
			var at := b.samurai.anim.current_animation_position
			if cut < 0.0 and at >= b.windows[0][0]:
				cut = clock
			if b.state == Enemy.State.ATTACK and b.attack_id == id and at <= b.windows.back()[1]:
				last = clock
		print("      %-10s corta em %.2f s, recolhe %.2f s, total %.2f s, dano %d, cortes %s" % [id, cut, clock - last, clock, mv["damage"], b.windows])
		check(cut >= 0.5 and clock - last >= 0.5 and clock < 7.0, "golpe pesado: " + id)
	place.call(5.0)
	b.set_drill("")
	b.sparring = true
	# deixado solto, ele usa tudo o que sabe
	used.clear()
	var blows := {}
	b.max_hp = 100000.0
	b.hp = 40000.0
	b.yield_at = 0.0
	b.rest_left = 0.0
	for k: String in b.ready_in:
		b.ready_in[k] = 0.0
	seed(int(OS.get_environment("SEMENTE")) if OS.has_environment("SEMENTE") else 11)  # sorteio igual em toda rodada
	for i in 60 * 120:
		if used.size() > 0 and Goro.ARTS.keys().all(func(k): return k in used) and Goro.BLOWS.keys().all(func(k): return blows.has(k)):
			break
		p._set_hp(Player.MAX_HP)
		p.velocity = Vector3.ZERO
		if i % 240 == 0:
			p.global_position = mid + Vector3(2.0, 0.1, 0).rotated(Vector3.UP, i * 0.01)
			b.global_position = mid - Vector3(3.6 if i % 480 == 0 else 0.4, -0.1, 0).rotated(Vector3.UP, i * 0.01)
		if b.state == Enemy.State.ATTACK:
			blows[b.attack_id] = true
		await physics_frame
	for id: String in Goro.ARTS:
		check(id in used, "usa sozinho: " + id)
	for id: String in Goro.BLOWS:
		check(blows.has(id), "golpe usado: " + id)
	check(Enemy.attackers <= 1, "contagem de atacantes em dia (%d)" % Enemy.attackers)
	b.yield_at = 0.08
	b.sparring = true
	b._damage(999999.0)
	await over()
	check(g.targets.all(func(t): return is_instance_valid(t)) and g.training.foe == null, "roda limpa no fim")


func run() -> void:
	var a := OS.get_cmdline_user_args()
	var part := a[0] if not a.is_empty() else ""
	Game.fresh()
	Game.map = "abrigo"
	g = load("res://scenes/main.tscn").instantiate()
	root.add_child(g)
	await frames(40)
	p = g.player
	Arms.reset()
	Styles.learn("espada")
	p.wield(Arms.KATANA)
	if part in ["", "apostas"]:
		await bets()
	if part in ["", "tecnicas"]:
		await arts()
	print("duelos_test: %d falhas" % fails)
	quit(1 if fails else 0)
