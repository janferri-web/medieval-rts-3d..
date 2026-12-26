extends SceneTree
## "Testar torneio" na tela inicial: jogo salvo a parte, dia 5, junto do escrivao,
## cartaz no mercado, e o jogo de verdade intacto.
## Uso: godot --headless --fixed-fps 60 -s res://tests/torneio_menu_test.gd

var fails := 0


func check(ok: bool, msg: String, info: Variant = "") -> void:
	print("ok     " if ok else "FALHA  ", msg, " ", info)
	fails += int(not ok)


func _initialize() -> void:
	run()


func frames(n: int) -> void:
	for i in n:
		await physics_frame


func run() -> void:
	await process_frame
	var real := FileAccess.get_md5(SaveGame.MAIN) if FileAccess.file_exists(SaveGame.MAIN) else ""
	for e: String in ["", ".antes", ".novo"]:
		if FileAccess.file_exists(SaveGame.TRIAL + e):
			DirAccess.remove_absolute(SaveGame.TRIAL + e)
	load("res://scripts/inicio.gd").shelf = true
	change_scene_to_file("res://scenes/inicio.tscn")
	await frames(5)
	(current_scene.find_child("TestarTorneio", true, false) as Button).pressed.emit()
	var limit := Time.get_ticks_msec() + 90000  # tempo de verdade: os arquivos vem em segundo plano
	while (Loading.on or not current_scene is Game) and Time.get_ticks_msec() < limit:
		await process_frame
	await frames(60)
	var g := current_scene as Game
	check(g != null and SaveGame.path == SaveGame.TRIAL, "abre num jogo salvo a parte")
	check(Game.day == 5 and Tourney.status() == "aberta", "dia da primeira edicao, inscricao aberta", Tourney.status())
	check(g.near_folk == g.villagers["escrivao"], "junto do escrivao")
	check(g.player.is_on_floor(), "em pe no chao", g.player.global_position)
	check(g.show.poster != null and g.show.poster.visible and "Hoje" in g.show.poster.lines[0].text, "cartaz no mercado")
	Game.day = 6
	g.show.poster.refresh()
	check(not g.show.poster.visible, "sem cartaz em dia comum")
	Game.day = 7
	g.show.poster.refresh()
	check(g.show.poster.visible and "Amanhã" in g.show.poster.lines[0].text, "cartaz na vespera")
	change_scene_to_file("res://scenes/inicio.tscn")
	await frames(5)
	check(SaveGame.path == SaveGame.MAIN, "de volta ao inicio, vale o jogo de verdade")
	check(real == (FileAccess.get_md5(SaveGame.MAIN) if FileAccess.file_exists(SaveGame.MAIN) else ""), "jogo de verdade intacto")
	print("torneio_menu_test: %d falhas" % fails)
	quit(1 if fails else 0)
