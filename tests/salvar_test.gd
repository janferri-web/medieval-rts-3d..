extends SceneTree
## Salvar pelo menu, continuar pela tela inicial, arquivo estragado, partida nova.
## Uso: godot --headless --fixed-fps 60 -s res://tests/salvar_test.gd

const FILE := "user://teste_jogo.json"
var fails := 0


func check(ok: bool, msg: String, more: Variant = "") -> void:
	print("%s %s %s" % ["ok    " if ok else "FALHA", msg, more])
	if not ok:
		fails += 1


func steps(n: int) -> void:
	for i in n:
		await process_frame


func clean() -> void:
	for e in ["", ".antes", ".novo"]:
		if FileAccess.file_exists(FILE + e):
			DirAccess.remove_absolute(FILE + e)


func btn(id: String) -> Button:
	return current_scene.find_child(id, true, false) as Button


func home() -> void:
	paused = false
	change_scene_to_file("res://scenes/inicio.tscn")
	await steps(4)


## Espera a tela de carregar sair.
func opened() -> void:
	await steps(40)
	var limit := Time.get_ticks_msec() + 90000  # tempo de verdade: os arquivos vem em segundo plano
	while (Loading.on or not current_scene is Game) and Time.get_ticks_msec() < limit:
		await process_frame
	await steps(20)


func press(id: String) -> Game:
	btn(id).pressed.emit()
	await opened()
	return current_scene as Game


func text(g: Game, id: String) -> String:
	return (g.inv_panel.find_child(id, true, false) as Label).text


func _initialize() -> void:
	SaveGame.path = FILE
	Diary.path = "user://teste_andamento.txt"
	clean()
	# da ultima vez fechou sozinho: a tela inicial conta onde parou
	Quality._loaded = true
	Quality.level = Quality.AUTOMATICA
	Diary._note = "montando a vila: _decor"
	Diary._write("aberto")
	await home()
	var said := current_scene.find_child("Relato", true, false) as Label
	check(said != null and said.text.contains("montando a vila: _decor"), "relato do jogo que fechou sozinho")
	check(Quality.level == Quality.ECONOMICA and said.text.contains("Econômica"), "fechou carregando: passa para a qualidade leve")
	Quality.level = Quality.AUTOMATICA
	Quality.save()
	await home()
	check(current_scene.find_child("Relato", true, false) == null, "o relato aparece uma vez so")
	check(btn("Continuar") == null and btn("Jogar").text == "Jogar", "sem jogo salvo: so Jogar")
	var g := await press("Jogar")
	check(FileAccess.get_file_as_string(Diary.path).contains("jogando em Rocca Bellavalle"), "anota onde o jogo esta")
	check(g.valley is Abrigo and g.life != null and g.player.is_on_floor(), "comeca direto na vila, com cavalos e peixes")
	check(Arms.wielded == Arms.HANDS and Arms.owned == [Arms.BOKKEN, Arms.BOW] and Styles.learned == [Styles.BASIC] and not g.player.samurai.sheath.visible, "comeca de maos vazias; espada de madeira e arco guardados")
	await home()
	SaveGame.RETIRED.clear()  # Val Cinerea saiu do menu, mas a regra de salvar segue valendo la
	Game.fresh()
	Arms.reset()
	Styles.reset()
	Loading.open(self)
	change_scene_to_file("res://scenes/main.tscn")
	await opened()
	g = current_scene
	check(g.valley != null and Game.map == "" and Game.party != "", "partida nova")
	# um achado do vale e os itens
	var chest: Loot = null
	for l in g.loots:
		if l.look == "bau":
			chest = l
			break
	var key := chest.key()
	g._take(chest)
	g.player.ammo["kunai_classica"] = 3
	g.remedies = 4
	g.player._set_hp(57.0)
	g.player.essence = 33.0
	Arms.owned.append(Arms.LION_AXE)
	g.player.wield(Arms.LION_AXE)
	Materials.have[Materials.PEARL] = 1
	Materials.found["templo"] = true
	g.player.equip("kunai_classica")
	Purse.unpack({"coins": 321, "edge": 2, "bow": true, "fire": 7, "fish": {"carpa": 2, "baleia": 5}, "goods": {"elmo": 1}})
	# passa para a vila levando tudo
	g._travel("abrigo", "")
	await opened()
	g = current_scene
	check(g.valley is Abrigo and g.remedies == 4, "na vila, com os itens")
	Game.hour = 21.5
	g.player.global_position = Vector3(-20, 3.3, -9)
	g.player.facing = 1.2
	await steps(60)
	var stood := g.player.global_position
	# salva pelo menu
	g._toggle_inventory()
	g.inv_panel.show_tab("salvar")
	check(text(g, "JogoSalvo").begins_with("Nenhum"), "menu diz que nao ha nada salvo")
	check(not btn("Salvar").disabled and not btn("Carregar").visible, "da para salvar; nada a carregar")
	btn("Salvar").pressed.emit()
	check(text(g, "Aviso") == "Jogo salvo!" and SaveGame.exists(), "salvou")
	check(text(g, "JogoSalvo").begins_with("Rocca Bellavalle"), "mostra o lugar", text(g, "JogoSalvo").replace("\n", " | "))
	# segue jogando, perde tudo e carrega pelo menu
	g.remedies = 0
	g.player._set_hp(5.0)
	Game.hour = 3.0
	btn("Carregar").pressed.emit()
	check(current_scene == g and btn("Carregar").text.contains("de novo"), "carregar pede confirmacao")
	btn("Carregar").pressed.emit()
	await opened()
	g = current_scene
	check(not paused and not root.disable_3d, "jogo solto depois de carregar")
	restored(g, stood, "pelo menu")
	# fecha e abre
	Game.fresh()
	await home()
	check(btn("Continuar") != null and btn("Jogar").text == "Novo jogo", "tela inicial oferece Continuar")
	g = await press("Continuar")
	restored(g, stood, "pela tela inicial")
	# a volta ao vale: o bau continua vazio
	g._travel("", "")
	await opened()
	g = current_scene
	var same: Loot = null
	for l in g.loots:
		if l.key() == key:
			same = l
	check(same != null and same.taken and same.opened, "bau recolhido continua vazio")
	check(g.loots.filter(func(l: Loot): return l.taken).size() == 1, "so ele")
	# no meio da luta nao salva
	await steps(5)
	var foe: Enemy = g.enemies[0]
	foe.global_position = g.player.global_position + Vector3(4, 0.2, 0)
	foe.set_asleep(false)
	foe.wake()
	check(foe.is_fighting() and g.save_block().contains("luta") and not g.save_game(), "no meio da luta nao salva", g.save_block())
	g.encounters.clear()
	await steps(3)
	check(g.save_block() == "" and g.save_game(), "depois da luta salva")
	# a Dama vencida e o ponto de volta
	Game.boss_down = true
	Game.checkpoint = 2
	check(g.save_game(), "salva de novo")
	Game.fresh()
	await home()
	g = await press("Continuar")
	check(g.encounters.boss == null and g.encounters.boss_dead and g.encounters.checkpoint == 2 and g.encounters.keep_door.collision_layer == 0, "Dama vencida, torre aberta e ponto de volta guardados")
	# arquivo cortado ao meio: vale o anterior
	var whole := FileAccess.get_file_as_string(FILE)
	put(whole.left(whole.length() / 2))
	check(SaveGame.exists(), "arquivo estragado: usa o anterior")
	# valores absurdos nao quebram nada
	put(JSON.stringify({"version": 1, "map": "", "pos": [0, 5, 74], "ammo": 3, "arms": ["x", KEY_A], "taken": {"": 1}, "hp": -9, "remedies": 999}))
	check(SaveGame.restore() and Game.carry["hp"] == 1.0 and Game.carry["remedies"] == Game.REMEDY_MAX and Arms.owned == [Arms.KATANA, Arms.BOW, Arms.LANCE], "valores absurdos ficam nos limites")
	for junk: String in ["", "[]", "{\"version\":1,\"map\":\"lua\",\"pos\":[0,0,0]}", "{\"version\":99}"]:
		put(junk)
		DirAccess.remove_absolute(FILE + ".antes") if FileAccess.file_exists(FILE + ".antes") else OK
		check(not SaveGame.exists(), "recusa: " + junk)
	put(whole)
	# lugar que deixou de existir: volta ao comeco do mapa
	var bad: Dictionary = JSON.parse_string(whole)
	bad["pos"] = [0, -300, 74]
	put(JSON.stringify(bad))
	await home()
	g = await press("Continuar")
	await steps(240)
	check(g.player.is_on_floor() and g.player.global_position.y > -20.0, "lugar que sumiu: recomeca em chao firme", g.player.global_position)
	put(whole)
	# partida nova: zera, e so troca o salvo com dois toques
	await home()
	btn("Jogar").pressed.emit()
	await steps(5)
	check(btn("Jogar").text.contains("de novo") and not Loading.on, "novo jogo avisa que troca o salvo")
	g = await press("Jogar")
	check(Arms.owned == [Arms.BOKKEN, Arms.BOW] and Arms.wielded == Arms.HANDS and Styles.learned == [Styles.BASIC] and Materials.have.is_empty() and Purse.coins == 0 and Purse.edge == 0 and Game.taken.is_empty() and Game.map == "abrigo", "novo jogo comeca do zero")
	check(FileAccess.get_file_as_string(FILE) == whole, "novo jogo nao mexe no salvo")
	g._toggle_inventory()
	g.inv_panel.show_tab("salvar")
	btn("Salvar").pressed.emit()
	check(FileAccess.get_file_as_string(FILE) == whole and btn("Salvar").text.contains("de novo"), "outra partida: pede confirmacao")
	btn("Salvar").pressed.emit()
	check(SaveGame.read()["party"] == Game.party, "segundo toque troca")
	Game.auto = false  # o automatico tem teste proprio: salvar_sozinho_test.gd
	# sair sem salvar avisa
	Game.played += 100.0
	var here := current_scene
	btn("TelaInicial").pressed.emit()
	await steps(3)
	check(current_scene == here and btn("TelaInicial").text.contains("sem salvar"), "sair sem salvar avisa")
	btn("TelaInicial").pressed.emit()
	await steps(4)
	check(btn("Continuar") != null, "segundo toque sai")
	# salvo num lugar que saiu do jogo: acorda na vila, com o que tinha
	SaveGame.RETIRED.assign(["", "pedras"])
	put(whole)
	await home()
	check(btn("Cinerea") == null and btn("ModoTeste") == null and btn("TestarTorneio") == null and btn("Relatorio") == null, "menu so com jogar: nada de lugares antigos nem testes")
	g = await press("Continuar")
	check(Game.map == "abrigo" and g.valley is Abrigo and g.player.is_on_floor() and Arms.has(Arms.LION_AXE) and Purse.coins == 321, "salvo de Val Cinerea abre na vila, com os itens")
	clean()
	print("%d falhas" % fails)
	quit(1 if fails else 0)


func put(s: String) -> void:
	var f := FileAccess.open(FILE, FileAccess.WRITE)
	f.store_string(s)
	f.close()


func restored(g: Game, stood: Vector3, how: String) -> void:
	var p := g.player
	check(g.valley is Abrigo and p.global_position.distance_to(stood) < 0.5, "%s: mesmo lugar" % how, "%s / %s" % [p.global_position, stood])
	check(absf(p.facing - 1.2) < 0.05 and absf(Game.hour - 21.5) < 0.1, "%s: olhar e hora" % how, Game.hour)
	check(absf(p.hp - 57.0) < 0.5 and p.essence >= 32.9 and g.remedies == 4 and g.controls.heal_count == 4, "%s: vida, essencia, ervas" % how, [p.hp, p.essence, g.remedies])
	check(Purse.coins == 321 and Purse.edge == 2 and Purse.bow and not Purse.lance and Purse.fire == 7 and Purse.fish == {"carpa": 2} and Purse.goods == {"elmo": 1}, "%s: moedas, melhorias e bolsa" % how, Purse.pack())
	check(p.ammo["kunai_classica"] == 3 and p.equipped == "kunai_classica", "%s: arremessaveis" % how)
	check(Arms.has(Arms.LION_AXE) and Arms.wielded == Arms.LION_AXE and Materials.count(Materials.PEARL) == 1 and Materials.found.has("templo"), "%s: machado e perola" % how)
