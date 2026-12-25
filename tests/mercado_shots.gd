extends SceneTree
## Fotos do mercado (precisa de tela): godot --fixed-fps 60 -s res://tests/mercado_shots.gd -- <pasta> [hora]
## Banca de longe e de perto, um achado no chao, a venda e a Bolsa.
var out := ""


func _initialize() -> void:
	RenderingServer.render_loop_enabled = false  # so desenha na hora da foto (precisa de --fixed-fps)
	run()


func snap(n: String) -> void:
	RenderingServer.render_loop_enabled = true
	for i in 4:
		await process_frame
	root.get_texture().get_image().save_png("%s/%s.png" % [out, n])
	RenderingServer.render_loop_enabled = false


func run() -> void:
	var a := OS.get_cmdline_user_args()
	out = a[0]
	Game.map = "abrigo"
	Game.hour = float(a[1]) if a.size() > 1 else 14.0
	var g: Game = load("res://scenes/main.tscn").instantiate()
	root.add_child(g)
	for i in 30:
		await process_frame
	var m: Merchant = (g.valley as Abrigo).merchant
	g.player.global_position = m.to_global(Vector3(0.3, 0.1, 2.3))
	g.player.facing = m.global_rotation.y + PI
	g.hud.visible = false
	var cam := Camera3D.new()
	cam.fov = 50
	cam.far = 1500
	root.add_child(cam)
	cam.make_current()
	for i in 20:
		await process_frame
	cam.look_at_from_position(m.to_global(Vector3(3.4, 2.4, 6.2)), m.to_global(Vector3(0, 1.4, 0)))
	await snap("banca_longe")
	var x := 1.0
	for id: String in ["cogumelo", "flor_lua", "moeda_antiga", "ferro", "raiz_dourada"]:  # achados no chao
		Loot.place(g, {"xf": Transform3D(Basis.IDENTITY, m.to_global(Vector3(x - 3.0, 0.0, 3.4))), "look": "bem", "gifts": {id: 1}})
		x += 0.8
	Loot.place(g, {"xf": Transform3D(Basis.IDENTITY, m.to_global(Vector3(2.0, 0.0, 3.4))), "look": "trouxa", "gifts": {"moedas": 9}})
	cam.look_at_from_position(m.to_global(Vector3(0, 1.6, 6.4)), m.to_global(Vector3(0, 0.3, 3.2)))
	for i in 3:
		await process_frame
	await snap("achados")
	for e: Array in [["carpa", 3], ["mascara", 1], ["anel_rubi", 1], ["ferro", 7], ["ametista", 2], ["cogumelo", 4]]:
		Bag.add(e[0], e[1])
	Bag.coins = 1240
	cam.queue_free()
	g.hud.visible = true
	g.near_merchant = m
	g.open_shop()
	for i in 80:
		await process_frame
	await snap("venda")
	g.shop.close()
	for i in 4:
		await process_frame
	g._toggle_inventory()
	g.inv_panel.show_tab("bolsa")
	for i in 40:
		await process_frame
	await snap("bolsa")
	quit()
