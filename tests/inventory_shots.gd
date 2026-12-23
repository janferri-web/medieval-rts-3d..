extends SceneTree
## Fotos do inventario: godot -s res://tests/inventory_shots.gd -- <pasta>
func _initialize(): run()
func run():
	var out := OS.get_cmdline_user_args()[0]
	var g: Game = load("res://tests/arena/arena.gd").new()
	g.mode = "treino"
	root.add_child(g)
	await create_timer(4.0).timeout
	g.player.ammo["shuriken_gigante"] = 0
	g.player.ammo["kunai_pequena"] = 6
	g.player._set_hp(62)
	g.remedies = 2
	await process_frame
	root.get_texture().get_image().save_png(out + "/inv_0.png")
	g._toggle_inventory()
	g._on_inventory_pick("kunai_classica")
	g.inv_panel.pick("kunai_classica")
	for id in g.inv_panel.slots:
		g.inv_panel.slots[id].pressed.emit()
		for i in 12: await process_frame
		root.get_texture().get_image().save_png(out + "/ver_%s.png" % id)
	g.inv_panel.expose(false)
	for t in ["itens", "erva", "golpes", "ajustes"]:
		if t == "erva":
			g.inv_panel.pick("remedio")
			g._on_inventory_pick("kunai_classica")
		else: g.inv_panel.show_tab(t)
		for i in 14: await process_frame
		root.get_texture().get_image().save_png(out + "/inv_%s.png" % t)
	quit()
