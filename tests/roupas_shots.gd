extends SceneTree
## Fotos das roupas e da alfaiataria.
## Uso: xvfb-run godot --rendering-method mobile -s res://tests/roupas_shots.gd -- <pasta> <nome,nome> [hora]
## pecas | trajes | corre_<traje> | rua | porta | dentro | esquerda | direita | ela | tela_<peca> | bolsa_<peca>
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


func shot(n: String, vp: Viewport = root) -> void:
	for i in 6:
		await process_frame
	RenderingServer.render_loop_enabled = true
	await process_frame
	await process_frame
	await RenderingServer.frame_post_draw
	vp.get_texture().get_image().save_png("%s/%s.png" % [out, n])
	RenderingServer.render_loop_enabled = false


## Samurais lado a lado: [vestido, animacao, instante, giro].
func lineup(n: String, list: Array, high := 1.0, wide := 2.3) -> void:
	var vp := SubViewport.new()
	vp.size = Vector2i(1500, 640)
	vp.own_world_3d = true
	vp.msaa_3d = Viewport.MSAA_4X
	vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	root.add_child(vp)
	WeaponView.lights(vp)
	var cam := Camera3D.new()
	cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	cam.size = wide
	cam.position = Vector3(0, high, 6)
	vp.add_child(cam)
	cam.current = true
	var step := wide * 1500.0 / 640.0 / list.size()
	for i in list.size():
		var s := Samurai.new()
		vp.add_child(s)
		Garments.dress(s, list[i][0])
		s.position.x = (i - (list.size() - 1) / 2.0) * step
		s.rotation.y = list[i][3]
		s.play(list[i][1], 0.0, 0.0)
		s.anim.seek(list[i][2], true)
	await shot(n, vp)
	vp.queue_free()


func run() -> void:
	await process_frame
	var want := OS.get_cmdline_user_args()[1].split(",")
	for n: String in want:
		if n == "pecas":
			var a: Array = []
			for id in ["chapeu_palha", "capuz", "barbuta", "kabuto", "faixa", "mascara_veneza", "mascara_oni"]:
				a.append([{"traje": "viajante", Wardrobe.ITEMS[id]["slot"]: id}, "Idle", 0.3, 0.45])
			await lineup("pecas1", a, 1.62, 1.0)
			for q in a:
				q[3] = 2.4
			await lineup("pecas2", a, 1.62, 1.0)
		elif n == "costas":
			var a: Array = []
			for id in ["estandarte", "capa", "manto_lobo"]:
				a.append([{"traje": "viajante", "costas": id}, "Idle", 0.3, 2.6])
				a.append([{"traje": "laca", "costas": id}, "Jog_Fwd", 0.3, 0.9])
			await lineup("costas", a, 1.25, 2.9)
		elif n == "amuletos":
			var a: Array = []
			for id in ["pluma", "dente", "medalhao", "moeda"]:
				a.append([{"traje": "laca", "amuleto": id}, "Idle", 0.3, 0.75])
			await lineup("amuletos", a, 0.95, 0.75)
		elif n == "trajes":
			var a: Array = []
			for id in ["viajante", "sombra", "laca", "general"]:
				a.append([{"traje": id}, "Idle", 0.3, 0.4])
				a.append([{"traje": id}, "Sprint", 0.25, 1.0])
			await lineup("trajes1", a, 0.95, 2.1)
			for q in a:
				q[1] = "Sword_Attack"
				q[2] = 0.55
			for i in 4:
				a[i * 2 + 1] = [a[i * 2][0], "Roll", 0.45, 1.2]
			await lineup("trajes2", a, 0.95, 2.1)
		elif n == "alfaiate":
			var vp := SubViewport.new()
			vp.size = Vector2i(1400, 700)
			vp.own_world_3d = true
			vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
			root.add_child(vp)
			WeaponView.lights(vp)
			var cam := Camera3D.new()
			cam.projection = Camera3D.PROJECTION_ORTHOGONAL
			vp.add_child(cam)
			cam.current = true
			for i in 2:
				cam.size = 0.42 if i == 0 else 1.2
				cam.position = Vector3(0, 1.52 if i == 0 else 1.2, 5)
				for j in 2:
					var t := Tailor.new()
					vp.add_child(t)
					t.position.x = (j - 0.5) * cam.size
					t.rotation.y = 0.7 * j
				await shot("alfaiate%d" % i, vp)
				for t in vp.find_children("*", "Tailor", true, false):
					t.free()
			vp.queue_free()
	want = Array(want).filter(func(n): return not n in ["pecas", "costas", "amuletos", "trajes", "alfaiate"])
	if want.is_empty():
		quit()
		return
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	for i in 20:
		await process_frame
	var s: TailorShop = game.keepers.filter(func(k): return k is TailorShop)[0]
	var cam := Camera3D.new()
	cam.fov = 60.0
	cam.far = 1100.0
	root.add_child(cam)
	game.hud.visible = false
	var views := {"rua": [Vector3(-6.0, 3.4, 13.0), Vector3(0.5, 3.6, 3)], "porta": [Vector3(0.6, 1.8, 7.6), Vector3(-0.2, 1.6, 0)], "dentro": [Vector3(1.0, 2.1, 3.9), Vector3(-0.7, 1.3, -3)],
		"esquerda": [Vector3(1.6, 1.9, 0.6), Vector3(-5, 1.5, 1.2)], "direita": [Vector3(-1.6, 1.9, 2.4), Vector3(4.2, 1.3, 0.2)], "ela": [Vector3(-0.35, 1.6, -0.2), Vector3(-0.75, 1.35, -2.2)]}
	for n: String in want:
		game.player.global_position = s.to_global(Vector3(1.6, 0.1, 1.4))
		if views.has(n):
			cam.make_current()
			cam.look_at_from_position(s.to_global(views[n][0]), s.to_global(views[n][1]))
			for i in 30:
				await process_frame
			await shot(n)
		elif n.begins_with("tela_"):
			var id := n.trim_prefix("tela_")
			Purse.coins = 640
			for k in ["viajante", "capuz"]:
				if not Wardrobe.has(k):
					Wardrobe.owned.append(k)
			game.hud.visible = true
			game.player.global_position = s.to_global(TailorShop.COUNTER + Vector3(0.3, 0.1, 1.2))
			game.near_keeper = s
			game.open_shop(true)
			game.shop.show_tab(Wardrobe.ITEMS[id]["slot"])
			game.shop.pick(id)
			for i in 30:
				await process_frame
			await shot(n)
			game.open_shop(false)
			game.hud.visible = false
	quit()
