extends SceneTree
## Centro de treinamento e missoes: comeca de maos vazias, luta com o mestre,
## aprende cada licao, vence o desafiante, entrega peixes e limpa o acampamento.
## Uso: godot --headless --fixed-fps 60 -s res://tests/mestre_test.gd -- [parte]
## parte: botoes | licoes | missoes (sem nada: todas)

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


func stand_by(who: String) -> void:
	var v: Villager = g.villagers[who]
	p.global_position = v.global_position + Vector3(sin(v.home_yaw), 0, cos(v.home_yaw)) * 1.7 + Vector3.UP * 0.05
	p.velocity = Vector3.ZERO
	await until(func(): return g.near_folk == v, 4.0)


func talk(who: String) -> void:
	await stand_by(who)
	g._on_button("use")
	await process_frame


func choices() -> Array:
	return g.folk.menu.list.get_children().map(func(b): return String(b.name).trim_prefix("Fala_"))


func can(id: String) -> bool:
	var b := g.folk.menu.list.get_node_or_null("Fala_" + id) as Button
	return b != null and not b.disabled


## Golpe certeiro no mestre: o golpe comeca e o acerto e entregue.
func strike(move: String) -> void:
	p.attack_id = move
	g.training.foe.hit(Vector3.FORWARD, 1.0)
	p.attack_landed.emit(g.training.foe, 1.0)


func lesson(id: String) -> void:
	await talk("mestre")
	check(can(id), "o mestre oferece: " + id)
	var before := Quests.respect
	g.folk._pick(id)
	await until(func(): return g.training.running() and not g.training.busy)
	check(Styles.knows(id), id + ": da para usar durante o treino")
	var t := g.training
	var steps: Array = Quests.LESSONS[id]["steps"]
	for i in steps.size():
		var s: Dictionary = steps[i]
		await until(func(): return t.at == i and t.wait <= 0.0)
		if s["do"] == "spar":
			check(t.foe.teacher and not t.foe.sparring, id + ": luta no fim")
			t.foe._damage(9999.0)
			check(t.running() and not t.foe.is_dead() and t.foe.hp > 0.0, id + ": o mestre nao cai")
			fight_well(6.0)
			p.take_hit(t.foe, 9999.0, false)
		else:
			for k in int(s["n"]) + 2:
				if t.at != i:
					break
				match String(s["do"]):
					"hit":
						if s.has("label"):
							p.move_started.emit(s["label"])
						if s.has("moves"):
							strike("inexistente")
							check(t.count == k, id + ": golpe errado nao conta")
						strike(s["moves"][0] if s.has("moves") else "light1")
					"guard":
						p.hurt.emit("blocked")
					"use":
						p.move_started.emit(s["label"] + " x")
					"shoot":
						t.walked = s.has("walk")
						t.butts[k % 3].hit(Vector3.FORWARD, 1.0)
				await frames(2)
			check(t.at == i + 1, "%s: passo %d feito" % [id, i + 1])
	await until(func(): return not t.running())
	check(id in Styles.learned, "aprendeu " + id)
	check(Quests.respect == before - int(Quests.LESSONS[id]["cost"]), id + ": gastou o respeito")
	await until(func(): return g.folk.talking(), 6.0)
	check(g.folk.talking() and paused, "o mestre comenta no fim")
	g.folk.close()
	check(not paused and Styles.trying == "", "o jogo volta a andar")


## Merito de quem luta: acertos no mestre.
func fight_well(merit: float) -> void:
	for i in int(merit):
		g.training.foe._damage(Enemy.DAMAGE_PER_POWER)


func bout(well: bool) -> void:
	await talk("mestre")
	g.folk._pick("luta")
	await until(func(): return g.training.running() and not g.training.busy)
	if well:
		fight_well(20.0)
		check(g.training.stars() == 2, "so bater vale duas estrelas")
		for i in 4:
			p.hurt.emit("parried")
	p.take_hit(g.training.foe, 9999.0, false)
	await until(func(): return not g.training.running())
	await until(func(): return g.folk.talking(), 6.0)
	g.folk.close()


## As mesmas licoes, com os botoes de verdade.
func buttons() -> void:
	var t := g.training
	var c := g.controls
	Quests.bouts = 1
	Quests.respect = 9
	t.start("espada", g.villagers["mestre"])
	await until(func(): return t.running() and not t.busy)
	for i in 40:
		if t.at > 0:
			break
		c.press("square")
		c.held.erase("square")
		await frames(24)
	check(t.at == 1, "□ acerta o mestre ate passar de fase (%d)" % t.count)
	await until(func(): return t.wait <= 0.0)
	for i in 30:
		if t.at > 1:
			break
		for b in ["square", "square", "triangle"]:
			c.press(b)
			c.held.erase(b)
			await frames(20)
		await frames(40)
	check(t.at == 2, "□ □ △ passa de fase (%d)" % t.count)
	await until(func(): return t.wait <= 0.0)
	await frames(40)
	c.press("circle")
	await until(func(): return t.at > 2, 25.0)
	c.release("circle")
	check(t.at == 3, "segurando ○ defende (%d)" % t.count)
	await until(func(): return t.foe.teacher, 6.0)
	check(t.foe.teacher, "comeca a luta")
	await until(func(): return p.hp < 60.0, 40.0)
	check(p.hp < 60.0, "o mestre ataca de verdade (vida %d)" % p.hp)
	p._set_hp(1.0)
	await until(func(): return p.state == Player.State.DOWN and p.hp <= 1.0, 30.0)
	check(not p.is_dead(), "cair na licao nao mata")
	await until(func(): return t.foe.teacher and p.hp == Player.MAX_HP, 8.0)
	check(t.running() and t.at == 3, "e tenta de novo")
	t.finish(false)
	await until(func(): return not t.running())
	await frames(80)
	t.start("arco", g.villagers["mestre"])
	await until(func(): return t.running() and not t.busy)
	for k in 2:
		for i in 14:
			if t.at > k:
				break
			c.move = Vector2(0.9 if i % 2 else -0.9, 0) if k == 1 else Vector2.ZERO
			c.press("square")
			await frames(80)
			c.release("square")
			await frames(45)
		check(t.at == k + 1, "arco: fase %d com os botoes (%d)" % [k + 1, t.count])
		await until(func(): return t.wait <= 0.0, 3.0)
	c.move = Vector2.ZERO
	await until(func(): return not t.running())
	check("arco" in Styles.learned, "arco aprendido com os botoes")


func lessons() -> void:
	check(Arms.wielded == Arms.HANDS and Styles.learned == [Styles.BASIC], "comeca de maos vazias")
	check(Quests.guide == "mestre", "a seta leva ao mestre")
	await talk("mestre")
	check(g.folk.talking() and paused, "conversa com o mestre")
	check(choices() == ["luta", "sair"], "primeiro so da para lutar %s" % [choices()])
	g.folk.close()
	await bout(false)
	check(not p.is_dead() and p.hp == Player.MAX_HP, "cair contra o mestre nao mata")
	check(Quests.bouts == 1 and Quests.respect == 0, "caiu sem lutar: sem respeito")
	var coins := Purse.coins
	await bout(true)
	check(Quests.respect == 3 and Purse.coins == coins + 45, "perdeu, mas lutou muito bem: 3 de respeito e 45 moedas")
	await talk("mestre")
	check(can("espada") and not can("machado") and not can("energia") and not can("vento"), "licoes travadas ate a hora certa")
	g.folk.close()
	# sair no meio
	g.training.start("espada", g.villagers["mestre"])
	await until(func(): return g.training.running() and not g.training.busy)
	check(g.save_block() != "", "nao salva no meio do treino")
	p.global_position += Vector3(20, 3, 0)
	await until(func(): return not g.training.running())
	check(not "espada" in Styles.learned and Arms.wielded == Arms.HANDS, "saiu da arena: nao aprende e guarda a espada")
	await frames(90)
	if g.folk.talking():
		g.folk.close()
	Quests.respect = 30
	await lesson("espada")
	check(p.wield(Arms.BOKKEN), "agora usa a espada de madeira")
	var arrows := Arms.arrows
	await lesson("arco")
	check(Arms.arrows == arrows and p.wield(Arms.BOW), "arco aprendido, flechas devolvidas")
	p.wield(Arms.HANDS)
	for id in ["boxe", "ninja", "capoeira"]:
		await lesson(id)
		check(Styles.style == id, "passa a lutar assim")
	check(not Quests.barred("machado") == "", "machado: precisa ter um")
	Arms.owned.append("machado_guerra")
	await lesson("machado")
	await lesson("energia")
	await lesson("vento")
	check(Quests.board()[0][4], "mestre: tudo aprendido")
	check(g.training.foe == null and g.targets.all(func(t): return is_instance_valid(t)), "arena limpa")


func missions() -> void:
	# desafiante
	await talk("desafiante")
	check(can("duelo"), "o desafiante aceita lutar")
	var from := p.global_position
	g.folk._pick("duelo")
	await until(func(): return g.training.running() and not g.training.busy)
	check(g.training.foe.style == "desafiante" and g.training.foe.sparring and not g.training.foe.teacher, "luta na arena")
	g.training.foe._damage(9999.0)
	await until(func(): return not g.training.running())
	await until(func(): return g.folk.talking(), 6.0)
	check(Arms.has("crepusculo") and Quests.duel == 1, "ganhou a lamina dele")
	check(p.global_position.distance_to(from) < 3.0, "volta para onde estava")
	g.folk.close()
	# pescador
	await talk("pescador")
	check(not can("entregar"), "sem peixe nao entrega")
	g.folk.close()
	Purse.fish = {"ayu": 5}
	var coins := Purse.coins
	await talk("pescador")
	g.folk._pick("entregar")
	check(Purse.coins == coins + 40 and Purse.fish["ayu"] == 3 and Quests.fish == 1, "entregou 2 ayus por 40 moedas")
	g.folk.close()
	for i in 12:
		Quests.fish = i
		check(Quests.order()["want"].keys().all(func(k): return FishSchool.SPECIES.has(k)), "encomenda %d existe" % i)
	Quests.fish = 1
	# guarda
	for h in Quests.HUNTS.size():
		var hunt: Dictionary = Quests.HUNTS[h]
		await talk("guarda")
		check(can("aceitar"), "cacada %d oferecida" % (h + 1))
		g.folk._pick("aceitar")
		g.folk.close()
		check(Quests.hunting and g.hunt.active(), "cacada aceita")
		await frames(5)
		var c: Vector2 = hunt["camp"]
		p.global_position = Vector3(c.x + 7, g.valley.ground(c.x + 7, c.y) + 0.1, c.y)
		p.mercy = true
		await until(func(): return not g.hunt.band.is_empty(), 3.0)
		check(g.hunt.band.size() == hunt["band"].size(), "%d bandidos no acampamento" % g.hunt.band.size())
		check(g.hunt.band.all(func(e): return absf(e.global_position.y - g.valley.ground(e.global_position.x, e.global_position.z)) < 1.0), "de pe no chao")
		g.hunt.band[0]._damage(9999.0)
		await frames(10)
		check(Quests.kills == 1, "conta o primeiro")
		p.global_position = Vector3(c.x, g.valley.ground(c.x, 140) + 0.1, 140)
		await frames(20)
		if g.hunt.band.is_empty():
			p.global_position = Vector3(c.x + 7, g.valley.ground(c.x + 7, c.y) + 0.1, c.y)
			await until(func(): return not g.hunt.band.is_empty(), 3.0)
			check(g.hunt.band.size() == hunt["band"].size() - 1, "foi embora e voltou: quem caiu nao volta")
		for e in g.hunt.band.duplicate():
			if is_instance_valid(e) and not e.is_dead():
				e._damage(9999.0)
		await frames(5)
		check(Quests.hunt_done(), "acampamento limpo")
		coins = Purse.coins
		await talk("guarda")
		g.folk._pick("premio")
		check(Purse.coins >= coins + int(hunt["coins"]) and Quests.hunt == h + 1 and not Quests.hunting, "premio recebido")
		g.folk.close()
	check(Arms.has("sabre"), "ganhou o sabre")
	check(g.remedies > 0, "ganhou remedios")
	await talk("guarda")
	check(not can("aceitar"), "acabaram as cacadas")
	g.folk.close()
	# salvar e carregar
	var kept := Quests.pack()
	Quests.unpack(JSON.parse_string(JSON.stringify(kept)))
	check(Quests.pack() == kept, "missoes voltam iguais do arquivo")
	Quests.unpack({"hunt": 99, "guide": "ninguem", "respect": -4})
	check(Quests.hunt == Quests.HUNTS.size() and Quests.guide == "" and Quests.respect == 0, "arquivo estranho nao quebra")
	Quests.unpack(kept)
	g.inv_panel.open(true) if g.inv_panel.has_method("open") else g._toggle_inventory()
	g.inv_panel.show_tab("missoes")
	check((g.inv_panel.pages["missoes"] as QuestPage).list.get_child_count() >= 6, "aba Missoes lista a historia, as quatro, o torneio e o caderno de caca")


func run() -> void:
	var part := OS.get_cmdline_user_args()[0] if not OS.get_cmdline_user_args().is_empty() else ""
	Game.fresh()
	Game.map = "abrigo"
	g = load("res://scenes/main.tscn").instantiate()
	root.add_child(g)
	await frames(30)
	p = g.player
	check(g.villagers.size() == 5, "cinco pessoas na vila")
	if part in ["", "botoes"]:
		await buttons()
		await frames(70)  # o mestre ainda comenta a ultima licao
		if g.folk.talking():
			g.folk.close()
		Game.fresh()
		p.wield(Arms.HANDS)
	if part in ["", "licoes"]:
		await lessons()
	if part in ["", "missoes"]:
		await missions()
	print("mestre_test: %d falhas" % fails)
	quit(1 if fails else 0)
