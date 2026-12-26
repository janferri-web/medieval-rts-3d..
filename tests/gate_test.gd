extends SceneTree
## Portas entre a aldeia e a caverna: passa por cada uma e volta.
## Uso: godot --headless --fixed-fps 60 -s res://tests/gate_test.gd
var fails := 0

func _initialize() -> void:
	Game.map = "abrigo"
	run()

func check(ok: bool, what: String) -> void:
	print(("ok    " if ok else "FALHA ") + what)
	if not ok:
		fails += 1

func frames(n: int) -> void:
	for i in n:
		await physics_frame

func run() -> void:
	await process_frame
	change_scene_to_file("res://scenes/main.tscn")
	for step: Array in [[0, "caverna", "entrada"], [0, "abrigo", "entrada_fora"], [1, "caverna", "saida"], [1, "abrigo", "saida_fora"]]:
		await frames(20)
		var g := current_scene as Game
		var from := Game.map
		g.player.essence = 33.0
		g.remedies = 2
		g.player.global_position = g.valley.gates[step[0]][0]
		await create_timer(0.7).timeout
		var limit := Time.get_ticks_msec() + 90000  # tempo de verdade: os arquivos vem em segundo plano
		while (current_scene == g or not current_scene is Game or Loading.on) and Time.get_ticks_msec() < limit:
			await physics_frame
		g = current_scene as Game
		await frames(60)
		check(Game.map == step[1] and Game.door == step[2], "%s > %s pela porta %s" % [from, step[1], step[2]])
		var to: Vector3 = g.valley.arrivals[step[2]][0]
		check(g.player.global_position.distance_to(to) < 0.8 and g.player.is_on_floor() and not g.leaving, "   de pe do outro lado (%s, porta em %s)" % [g.player.global_position, to])
		check(g.remedies == 2 and absf(g.player.essence - 33.0) < 5.0, "   leva o que tinha")
	print("%d falhas" % fails)
	quit(fails)
