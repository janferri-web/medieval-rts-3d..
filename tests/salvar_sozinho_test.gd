extends SceneTree
## Salvamento automatico: na hora certa, ao sair do aplicativo, nunca na luta.
## Uso: godot --headless --fixed-fps 60 -s res://tests/salvar_sozinho_test.gd

const FILE := "user://teste_sozinho.json"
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


func _initialize() -> void:
	SaveGame.path = FILE
	Diary.path = "user://teste_andamento_sozinho.txt"
	clean()
	await home()
	var g := await press("Jogar")
	check(not SaveGame.exists(), "acabou de chegar: ainda nao salvou")
	await steps(330)
	check(SaveGame.exists() and SaveGame.read()["party"] == Game.party, "partida nova salva logo na chegada, sem pedir nada")
	await alone(g)
	clean()
	print("%d falhas" % fails)
	quit(1 if fails else 0)


func alone(g: Game) -> void:
	check(Game.auto, "aventura de verdade salva sozinha")
	Purse.coins = 77
	g.auto_left = 0.5
	await steps(20)
	check(int(SaveGame.read()["purse"]["coins"]) != 77, "ainda nao deu a hora")
	await steps(20)
	check(int(SaveGame.read()["purse"]["coins"]) == 77 and g.auto_left > 50.0, "salvou sozinho")
	check(g.saved_l.text == "Jogo salvo" and g.saved_l.modulate.a > 0.0, "avisa no canto")
	var t := Time.get_ticks_usec()
	g.autosave()
	print("      um salvamento leva %.1f ms, %d bytes" % [(Time.get_ticks_usec() - t) / 1000.0, FileAccess.get_file_as_string(FILE).length()])
	# no meio da luta espera, e salva assim que acaba
	Purse.coins = 88
	var was := Story.phase
	g.mission.process_mode = Node.PROCESS_MODE_DISABLED  # so a fase, sem chamar os assassinos
	Story.phase = Story.CERCO
	g.auto_left = 0.0
	await steps(5)
	g._notification(Node.NOTIFICATION_APPLICATION_PAUSED)
	check(int(SaveGame.read()["purse"]["coins"]) == 77, "na luta nao salva, nem ao sair do aplicativo")
	Story.phase = was
	g.mission.process_mode = Node.PROCESS_MODE_INHERIT
	await steps(90)
	check(int(SaveGame.read()["purse"]["coins"]) == 88, "acabou a luta: salva em seguida")
	# tela escura (sono, viagem)
	Purse.coins = 99
	g.black.color.a = 1.0
	check(not g.autosave(), "tela escura: espera")
	g.black.color.a = 0.0
	# outro aplicativo por cima, com o jogo parado no inventario
	g._toggle_inventory()
	root.propagate_notification(Node.NOTIFICATION_APPLICATION_PAUSED)
	check(int(SaveGame.read()["purse"]["coins"]) == 99, "saiu do aplicativo: salvou")
	# tela inicial salva e sai sem perguntar
	Purse.coins = 111
	Game.played += 100.0
	btn("TelaInicial").pressed.emit()
	await steps(4)
	check(btn("Continuar") != null and int(SaveGame.read()["purse"]["coins"]) == 111, "tela inicial: salva e sai direto")
	g = await press("Continuar")
	check(Purse.coins == 111 and Game.auto, "continua do salvamento automatico")
	# disco cheio: avisa e tenta no proximo minuto
	var good := SaveGame.path
	SaveGame.path = "user://pasta_que_nao_existe/jogo.json"
	g.auto_left = 0.0
	await steps(5)
	check(g.saved_l.text.begins_with("Não foi") and g.auto_left > 50.0, "sem espaco: avisa")
	SaveGame.path = good
	# entradas de teste nunca salvam sozinhas
	Game.auto = false
	Purse.coins = 5
	g.auto_left = 0.0
	await steps(90)
	check(int(SaveGame.read()["purse"]["coins"]) == 111 and not g.autosave(), "fora da aventura nao salva sozinho")
