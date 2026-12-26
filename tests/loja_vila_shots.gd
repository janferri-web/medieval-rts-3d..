extends SceneTree
## Fotos da forja e do mercador na vila. Uso: ... -- <pasta> <nome,nome> [hora]
var out := ""
var game: Game


func _initialize() -> void:
	var a := OS.get_cmdline_user_args()
	out = a[0]
	RenderingServer.render_loop_enabled = false
	Game.map = "abrigo"
	if a.size() > 2:
		Game.hour = float(a[2])
	run()


func shot(n: String) -> void:
	for i in 6:
		await process_frame
	RenderingServer.render_loop_enabled = true
	await process_frame
	await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("%s/%s.png" % [out, n])
	RenderingServer.render_loop_enabled = false


func run() -> void:
	await process_frame
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	for i in 20:
		await process_frame
	var want := OS.get_cmdline_user_args()[1].split(",")
	var s: Smithy = game.keepers.filter(func(k): return k is Smithy)[0]
	var m: Merchant = game.keepers.filter(func(k): return k is Merchant)[0]
	var cam := Camera3D.new()
	cam.fov = 55.0
	cam.far = 1100.0
	root.add_child(cam)
	game.hud.visible = false
	var views := {
		"rua": [s, Vector3(-7.5, 3.6, 12.5), Vector3(0.5, 2.8, 0)], "porta": [s, Vector3(2.4, 1.9, 8.0), Vector3(0.4, 1.8, 0)], "dentro": [s, Vector3(2.6, 1.9, 3.2), Vector3(-1.2, 1.4, -3)],
		"costas": [s, Vector3(9.0, 7.0, -7.0), Vector3(0, 2.5, 0)],
		"banca": [m, Vector3(1.2, 1.9, 5.6), Vector3(0, 1.35, 0)], "mercador": [m, Vector3(0.5, 1.65, 1.9), Vector3(0, 1.4, 0)], "mercado": [m, Vector3(5.5, 3.0, 11.0), Vector3(0, 1.8, 0)],
	}
	for n: String in want:
		if views.has(n):
			var w: Array = views[n]
			game.player.global_position = (w[0] as Node3D).to_global(Vector3(3.2, 0.3, 4.6))
			cam.make_current()
			cam.look_at_from_position((w[0] as Node3D).to_global(w[1]), (w[0] as Node3D).to_global(w[2]))
			await shot(n)
		elif n.begins_with("achado"):
			var l: Loot = game.loots.filter(func(q): return q.look == "venda")[int(n.trim_prefix("achado"))]
			game.player.global_position = l.global_position + Vector3(1.1, 0.1, 0.4)
			cam.make_current()
			cam.look_at_from_position(l.global_position + Vector3(1.4, 1.5, 2.2), l.global_position)
			await shot(n)
		elif n.begins_with("forja"):  # menu do ferreiro: forja_<peca>
			Purse.coins = 640
			Purse.goods = {"elmo": 1, "ferradura": 4}
			Arms.give("espada_curta")
			game.hud.visible = true
			game.near_keeper = s
			game.player.global_position = s.to_global(Vector3(0.3, 0.1, 0.2))
			game.open_shop(true)
			var id := n.trim_prefix("forja_")
			for t: Array in ShopMenu.FORGE_TABS:
				if id in game.shop._stock(t[0]):
					game.shop.show_tab(t[0])
			game.shop.pick(id)
			await shot(n.replace(":", "_"))
			game.open_shop(false)
			game.hud.visible = false
		elif n.begins_with("tela"):
			Purse.coins = 137
			Purse.fish = {"carpa": 3, "ayu": 2, "namazu": 1}
			Purse.goods = {"elmo": 1, "espada_longa": 2, "ferradura": 4}
			game.hud.visible = true
			game.near_keeper = m
			game.player.global_position = m.to_global(Vector3(0.2, 0.1, 2.6))
			game.open_shop(true)
			game.shop.pick({"tela1": "v:peixe:carpa", "tela2": "v:achado:elmo", "tela3": "v:achado:espada_longa"}[n])
			await shot(n)
			game.open_shop(false)
			game.hud.visible = false
	quit()
