extends SceneTree
## Fotos do menu do personagem (itens e estilos). Uso: ... -- <pasta>
func _initialize() -> void:
	var out: String = OS.get_cmdline_user_args()[0]
	var g: Game = load("res://tests/arena/arena.gd").new()
	g.mode = "arena"
	root.add_child(g)
	await create_timer(2.5).timeout
	Game.fresh()
	g.player.wield("")
	g._toggle_inventory()
	await snap(out + "/1_inicio.png", 30)
	g.inv_panel.show_tab("estilo")
	await snap(out + "/2_estilo.png", 50)
	Styles.reset()
	for id: String in Arms.ITEMS:
		Arms.give(id)
	g.player.wield("machado_guerra")
	g.inv_panel.styles.pick("capoeira")
	await snap(out + "/3_capoeira.png", 62)
	g.inv_panel.styles.pick("machado")
	await snap(out + "/4_machado.png", 48)
	g.inv_panel.styles.pick("arco")
	await snap(out + "/5_arco.png", 66)
	g.inv_panel.show_tab("itens")
	g.inv_panel.pick("nodachi")
	await snap(out + "/6_itens.png", 20)
	g.inv_panel.show_tab("golpes")
	await snap(out + "/7_golpes.png", 20)
	g._toggle_inventory()
	await snap(out + "/8_tela.png", 6)
	quit()


func snap(path: String, n: int) -> void:
	for i in n:
		await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png(path)
