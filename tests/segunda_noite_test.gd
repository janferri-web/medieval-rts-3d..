extends SceneTree
## Missao 1 (A Segunda Noite), do sino ao interrogatorio.
## Uso: godot --headless --fixed-fps 60 -s res://tests/segunda_noite_test.gd -- [parte]
## partes: noites, praca, caca, capitao, prisao, volta, soco

const FILE := "user://teste_segunda_noite.json"
var game: Game
var bad := 0
var ended := false  # um erro no meio interrompe a parte


func _initialize() -> void:
	SaveGame.path = FILE
	run()


func check(ok: bool, what: String) -> void:
	print(("ok    " if ok else "FALHA ") + what)
	if not ok:
		bad += 1


func steps(n: int) -> void:
	for i in n:
		await physics_frame


func until(f: Callable, seconds: float) -> bool:
	for i in int(seconds * 60):
		if f.call():
			return true
		await physics_frame
	return f.call()


func open(nights: int, hour: float, keep := false) -> void:
	if game:
		paused = false
		game.queue_free()
		await steps(3)
	if not keep:
		Game.fresh()
		Game.map = "abrigo"
		Game.hour = hour
		Story.unpack({"nights": nights}, hour)
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	await steps(20)


func put(q: Vector2) -> void:
	game.player.global_position = game.mission._ground(q)
	game.player.velocity = Vector3.ZERO
	await steps(10)


func foes() -> Array:
	return game.enemies.filter(func(e): return is_instance_valid(e) and not e.is_dead())


## Passa as cenas (olhar rapido, conversa, recompensa).
func scenes_over() -> void:
	for i in 900:
		var c := game.hud.get_node_or_null("Cena") as Talk
		var r := game.hud.get_node_or_null("Recompensa") as Spoils
		if c:
			c.finish()
		elif r and r.t > 0.7:
			r.close()
		elif not paused and not game.mission.talking:
			return
		await process_frame


func strike(e: Enemy, power: float) -> void:
	var d := e.global_position - game.player.global_position
	d.y = 0
	for i in 60:
		if e.is_dead() or e.state == Enemy.State.YIELD:
			return
		e._damage(power * 20.0)
		if power > 5.0:
			return


func run() -> void:
	var a := OS.get_cmdline_user_args()
	for p: String in (a if not a.is_empty() else PackedStringArray(["noites", "praca", "caca", "capitao", "prisao", "volta", "soco"])):
		print("== ", p)
		ended = false
		await call(p)
		check(ended, p + ": foi ate o fim")
	if FileAccess.file_exists(FILE):
		DirAccess.remove_absolute(ProjectSettings.globalize_path(FILE))
	print("segunda_noite: ", "TUDO CERTO" if bad == 0 else "%d FALHAS" % bad)
	quit(bad)


## Contagem de noites, sono, sino e jogo antigo.
func noites() -> void:
	await open(0, 15.6)
	var g := game
	check(Story.nights == 0 and not Story.due(), "primeiro dia livre")
	Game.hour = 21.0
	await steps(90)
	await put(Vector2(0, -27))
	await steps(240)
	check(Story.nights == 1 and Story.phase == "" and foes().is_empty(), "primeira noite: praca em paz")
	Game.hour = 23.99
	await steps(120)
	Game.hour = 0.5
	await steps(30)
	check(Story.nights == 1, "virar a meia-noite nao conta outra noite")
	check(g.valley.beds.size() > 0, "ha camas (%d)" % g.valley.beds.size())
	# dorme: manha, e depois a segunda noite
	var bed: Vector3 = g.valley.beds[0]
	var ok := false
	for k in 8:
		g.player.global_position = bed + Vector3(1.2, 0.1, 0).rotated(Vector3.UP, k * PI / 4)
		g.player.velocity = Vector3.ZERO
		await steps(20)
		if g.near_act.is_valid():
			ok = true
			break
	check(ok, "a mao aparece ao lado da cama")
	g.player._set_hp(20.0)
	await g.mission.sleep()
	check(absf(Game.hour - 6.5) < 0.2 and g.player.hp == Player.MAX_HP, "dormir de noite: acorda de manha, curado")
	await g.mission.sleep()
	check(absf(Game.hour - 20.5) < 0.2 and Story.nights == 2, "dormir de dia: acorda na segunda noite")
	check(g.mission.tolled and Story.phase == "", "o sino acorda, sem teletransporte")
	check(foes().is_empty(), "ninguem nasce longe da praca")
	Game.hour = 7.0
	await steps(60)
	await put(Vector2(0, -27))
	await steps(200)
	check(Story.phase == "", "amanheceu: o ataque espera a proxima noite")
	Game.hour = 21.0
	await steps(260)
	check(Story.phase == Story.CERCO, "noite seguinte na praca: emboscada")
	Story.unpack({}, 15.6)
	check(Story.nights == 1, "jogo salvo antigo: vale a proxima noite")
	ended = true


func praca() -> void:
	await open(2, 21.0)
	await put(Vector2(0, -27))
	check(await until(func(): return Story.phase == Story.CERCO, 6.0), "comeca na praca")
	check(await until(func(): return foes().size() == 2, 5.0), "dois saltam dos telhados")
	await steps(25)
	check(game.player.hp == Player.MAX_HP, "a kunai de aviso nao fere")
	await steps(85)
	for e: Enemy in foes():
		var gy := game.valley.ground(e.global_position.x, e.global_position.z)
		check(absf(e.global_position.y - gy) < 0.6 and e.state != Enemy.State.LEAP, "%s esta no chao" % e.style)
	check(game.save_block() != "", "nao salva no meio")
	var c := (game.valley as Abrigo).cycle
	check(c.hush < 0.5, "as luzes baixam")
	strike(foes()[0], 1.0)
	check(await until(func(): return game.mission.sent == 3, 4.0), "vem o de duas laminas")
	# cai: recomeca na praca, sem dobrar ninguem
	game.player._set_hp(0.0)
	game.player._die()
	check(await until(func(): return not game.player.is_dead() and game.mission.sent == 2, 12.0), "caiu: a praca recomeca")
	check(foes().size() == 2 and game.player.global_position.distance_to(Vector3(0, 5, -27)) < 8.0, "no mesmo lugar, com dois inimigos (%d)" % foes().size())
	# foge a cavalo ou a pe: eles desistem
	await put(Vector2(4, -121))
	check(await until(func(): return Story.phase == "", 30.0), "longe demais: a emboscada fica para depois")
	check(foes().is_empty(), "sem inimigos soltos")
	check(await until(func(): return c.hush > 0.9, 5.0), "as luzes voltam")
	ended = true


## Persegue o fugitivo por todo o caminho.
func caca() -> void:
	await open(2, 21.0)
	await put(Vector2(0, -27))
	game.mission.reached = Story.CACA
	await until(func(): return Story.phase == Story.CACA, 8.0)
	check(game.hud.get_node_or_null("Cena") != null, "a camera mostra o fugitivo")
	await scenes_over()
	var r := game.mission.runner
	check(r.global_position.y > 12.0, "ele esta no telhado")
	var far := 0.0
	var i := 0
	var knives := [0]
	r.threw.connect(func(_p): knives[0] += 1)
	var log := 0
	while is_instance_valid(r) and not r.done and i < 60 * 150:
		i += 1
		game.player.hp = Player.MAX_HP
		var to := r.global_position - game.player.global_position
		to.y = 0
		far = maxf(far, to.length())
		# o samurai corre pela mesma rua, a 6 m/s
		var goal := r.global_position
		if not game.mission.nav.clear(game.player.global_position, goal):
			var q: Vector3 = game.mission.nav.next_point(game.player.global_position, goal)
			goal = q
		var d := goal - game.player.global_position
		d.y = 0
		if to.length() > 7.0 and d.length() > 0.1:
			var n := game.player.global_position + d.normalized() * minf(d.length(), 0.1)
			n.y = maxf(game.valley.ground(n.x, n.z), n.y - 0.1)
			game.player.global_position = n
		game.player.velocity = Vector3.ZERO
		if i / 300 > log:
			log = i / 300
			print("      %ds fugitivo %s trecho %d estado %d dist %.1f" % [i / 60, r.global_position.snapped(Vector3.ONE * 0.1), r.leg, r.state, to.length()])
		if Story.phase != Story.CACA:
			break
		await physics_frame
	check(is_instance_valid(r) and r.done, "chega ao mercado (%d s)" % (i / 60))
	check(far < 45.0, "nunca some de vista (max %.0f m)" % far)
	check(knives[0] >= 3, "arremessa kunais (%d)" % knives[0])
	check(game.mission.guards == 2, "dois tentam barrar o caminho")
	check(await until(func(): return Story.phase == Story.CAPITAO, 5.0), "chega o capitao")
	# morrer na cacada: volta para ela, nao pula para o capitao
	await open(2, 21.0)
	await put(Vector2(0, -27))
	game.mission.reached = Story.CACA
	await until(func(): return Story.phase == Story.CACA, 8.0)
	await scenes_over()
	game.player._set_hp(0.0)
	game.player._die()
	await until(func(): return not game.player.is_dead(), 8.0)
	await until(func(): return game.mission.talking, 4.0)
	await scenes_over()
	check(Story.phase == Story.CACA and is_instance_valid(game.mission.runner) and foes().size() == 1, "caiu na cacada: ela recomeca")
	# e tambem quando ele cai no meio do caminho
	await open(2, 21.0)
	await put(Vector2(0, -27))
	game.mission.reached = Story.CACA
	await until(func(): return Story.phase == Story.CACA, 8.0)
	await scenes_over()
	r = game.mission.runner
	r.hit(Vector3.FORWARD, 40.0)
	check(not r.is_dead() and r.hp >= 1.0, "kunai no telhado o derruba sem matar")
	await until(func(): return r.state != Enemy.State.LEAP and not r.perched, 8.0)
	await steps(10)
	strike(r, 40.0)
	check(r.is_dead(), "alcancado na rua, cai")
	await steps(4)
	check(Story.phase == Story.CAPITAO, "e o capitao vem do mesmo jeito")
	ended = true


func capitao() -> void:
	await open(2, 21.0)
	await put(Vector2(30, -24.8))
	game.mission.reached = Story.CAPITAO
	game.mission.begin()
	check(await until(func(): return is_instance_valid(game.mission.captain) and game.mission.captain.state != Enemy.State.LEAP, 6.0), "o capitao salta para a rua")
	await scenes_over()
	var c := game.mission.captain
	check(await until(func(): return game.encounters.active_boss() == c, 2.0), "barra de chefe")
	# apanha seguido: fecha a guarda e revida
	var seen := {}
	for i in 60 * 14:
		game.player.hp = Player.MAX_HP
		if i % 26 == 0:
			var d := c.global_position - game.player.global_position
			d.y = 0
			if d.length() < 3.0:
				c.hit(d.normalized(), 0.3)
		seen[c.attack_id] = true
		if seen.has("revide"):
			break
		await physics_frame
	check(seen.has("revide"), "bloqueia e responde (golpes vistos: %s)" % ", ".join(seen.keys()))
	strike(c, 900.0)
	check(c.state == Enemy.State.YIELD and not c.is_dead(), "golpe fortissimo: ele se rende, nao morre")
	check(Story.phase == Story.RENDIDO, "fase: rendido")
	c._damage(9999.0)
	c.hit(Vector3.FORWARD, 99.0)
	check(not c.is_dead() and not c in game.targets, "de joelhos ninguem o fere nem mira nele")
	await steps(30)
	check(game.encounters.active_boss() == null, "a barra some")
	check(c.samurai.anim.current_animation == "Fixing_Kneeling", "de joelhos")
	# agua: outro capitao, no rio
	game.enemies.erase(c)
	c.queue_free()
	var w := game.spawn_enemy("capitao", Vector3(30, -8, 30))
	w.guard_post(game.encounters.nav, "missao", 0.0, {})
	w.home = game.mission._ground(Vector2(30, -24.8))
	w.wake()
	await steps(5)
	check(not w.is_dead() and w.global_position.y > 0.0, "cair no rio nao mata o capitao")
	ended = true


## Rendicao guardada, interrogatorio ouvido e pulado, premios uma vez so.
func prisao() -> void:
	var facts := []
	for skip: bool in [false, true]:
		await open(2, 21.0)
		await put(Vector2(30, -24.8))
		game.mission.reached = Story.CAPITAO
		game.mission.begin()
		await until(func(): return is_instance_valid(game.mission.captain) and game.mission.captain.state != Enemy.State.LEAP, 8.0)
		await scenes_over()
		strike(game.mission.captain, 900.0)
		await steps(20)
		var at := game.mission.captain.global_position
		if not skip:
			await put(Vector2(0, -27))
			check(game.save_game(), "da para salvar com ele rendido: " + game.save_block())
			Game.fresh()
			check(SaveGame.restore() and Story.phase == Story.RENDIDO, "recarrega: ainda rendido")
			await open(0, 0, true)
			check(is_instance_valid(game.mission.captain) and game.mission.captain.global_position.distance_to(at) < 0.6, "no mesmo lugar")
			check(game.mission.captain.state == Enemy.State.YIELD, "de joelhos")
			await steps(200)
			check(foes().size() == 1, "sem outra emboscada")
		var c := game.mission.captain
		var near := game.mission._spot(1.8, Vector3.RIGHT)
		near = at + c.forward() * 1.8
		game.player.global_position = Vector3(near.x, game.valley.ground(near.x, near.z) + 0.1, near.z)
		check(await until(func(): return game.near_act.is_valid() and game.controls.use_visible, 3.0), "a mao aparece perto dele")
		var coins := Purse.coins
		game._on_button("use")
		await process_frame
		var talk := game.hud.get_node("Cena") as Talk
		check(paused and talk != null and talk.text_l.text == "Onde está meu irmão?", "a conversa abre")
		if skip:
			talk.skip_b.pressed.emit()
		else:
			for n in 6:
				talk.next()
		await scenes_over()
		check(not paused and Story.phase == Story.VIGIA, "fase: procurar o vigia")
		check(Arms.has(Arms.SERPENT) and Materials.count(Materials.MASK) == 1 and Purse.coins == coins + NightHunt.COINS, "premios entregues")
		check(foes().is_empty() and game.controls.visible and game.rig.cam.current, "a vila volta ao normal")
		facts.append([Story.pack(), Story.page()])
		await steps(300)
		check(Story.phase == Story.VIGIA and Purse.coins == coins + NightHunt.COINS, "nada se repete")
	check(facts[0] == facts[1], "pular ou ouvir: mesmos fatos")
	check(game.save_game(), "salva depois")
	Game.fresh()
	SaveGame.restore()
	await open(0, 0, true)
	await steps(250)
	check(Story.phase == Story.VIGIA and Arms.has(Arms.SERPENT) and foes().is_empty(), "recarregado: missao feita, sem repetir")
	# encomenda
	check("guarda_vila" in game.shop._stock("melhorias"), "o ferreiro oferece a encomenda")
	var w: float = game.player.parry_window()
	Purse.coins = 260
	game.shop.keeper = game.keepers.filter(func(k): return k is Smithy)[0]
	game.shop.purchase("guarda_vila")
	Styles.learn("espada")
	game.player.wield(Arms.SERPENT)
	check(Purse.guard and Purse.coins == 0, "encomenda comprada")
	check(game.player.parry_window() > w + 0.05, "sobra mais tempo para aparar")
	Story.reset()
	check(not "guarda_vila" in game.shop._stock("melhorias"), "sem defender a vila, nada de encomenda")
	ended = true


## O contra-ataque da serpente pega todos em volta, uma vez.
func volta() -> void:
	await open(0, 12.0)
	Styles.reset()
	Arms.give(Arms.SERPENT)
	check(game.player.wield(Arms.SERPENT), "empunha a Katana da Serpente")
	await put(Vector2(0, -27))
	for counter: bool in [false, true]:
		var list: Array[Enemy] = []
		for k in 3:
			var e := game.spawn_enemy("assassino", game.player.global_position + Vector3(0, 0, 1.9 if k == 0 else 2.1).rotated(Vector3.UP, game.player.facing + k * TAU / 3.0))
			e.set_physics_process(false)
			e._set_state(Enemy.State.IDLE)
			e.data = e.data.duplicate()
			e.data["block"] = 0.0
			e.data["dodge"] = 0.0
			list.append(e)
		await steps(5)
		game.player.counter_time = 1.0 if counter else 0.0
		game.player.press("square")
		await steps(50)
		var n := list.filter(func(e: Enemy): return e.hp < e.max_hp).size()
		check(n == 3 if counter else n <= 2, "%s: %d de 3 feridos" % ["contra-ataque" if counter else "golpe comum", n])
		for e in list:
			game.enemies.erase(e)
			game.targets.erase(e)
			e.queue_free()
		await steps(60)
	ended = true


## So com os punhos, defendendo um pouco: da para vencer o capitao?
func soco() -> void:
	seed(7)
	await open(2, 21.0)
	await put(Vector2(30, -24.8))
	game.mission.reached = Story.CAPITAO
	game.mission.begin()
	await until(func(): return is_instance_valid(game.mission.captain) and game.mission.captain.state != Enemy.State.LEAP, 8.0)
	await scenes_over()
	var c := game.mission.captain
	var p := game.player
	var i := 0
	var taken := 0.0
	var last := p.hp
	while c.state != Enemy.State.YIELD and i < 60 * 240:
		i += 1
		if p.hp < last:
			taken += last - p.hp
		if p.hp < 45.0:
			p._set_hp(Player.MAX_HP)
		last = p.hp
		var d := c.global_position - p.global_position
		d.y = 0
		var busy := c.state == Enemy.State.ATTACK
		if d.length() < 1.9 and not busy and i % 18 == 0:
			p.facing = atan2(d.x, d.z)
			p.press("square")
		elif busy and c.state_time < 0.05:
			p.facing = atan2(d.x, d.z)
			p.press("circle")
		elif d.length() > 2.4 and p.state == Player.State.MOVE:
			p.global_position += d.normalized() * 0.06
		await physics_frame
	check(c.state == Enemy.State.YIELD, "vence so com os punhos (%d s, sofreu %d de dano)" % [i / 60, taken])
	ended = true
