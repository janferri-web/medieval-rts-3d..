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
	print("FOTO ", n, " ", Time.get_ticks_msec())
	RenderingServer.render_loop_enabled = false


## Samurais lado a lado: [vestido, animacao, instante, giro].
func lineup(n: String, list: Array, high := 1.0, wide := 2.3, part := false) -> void:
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
		s.anim.seek(list[i][2] * (s.anim.current_animation_length if part else 1.0), true)
		s.anim.pause()
	await shot(n, vp)
	vp.queue_free()


func run() -> void:
	await process_frame
	var want := OS.get_cmdline_user_args()[1].split(",")
	for n: String in want:
		if n.begins_with("perto_"):  # perto_<altura>_<tamanho>_<conjuntos>: de tres quartos, de lado e por tras
			var q := n.split("_")
			var a: Array = []
			for set_: String in "_".join(q.slice(3)).split("-"):
				Wardrobe.worn = {"traje": "laca"}
				for x in set_.split("+"):
					Wardrobe.worn = Wardrobe.with(x if Wardrobe.ITEMS.has(x) else Wardrobe.ITEMS.keys().filter(func(k): return Wardrobe.ITEMS[k].get("code", "") == x)[0])
				for turn in [0.5, 1.57, 3.5]:
					a.append([Wardrobe.worn, "Idle", 0.3, turn])
			await lineup(n.substr(0, 40), a, float(q[1]), float(q[2]))
		if n.begins_with("solto_"):  # solto_<peca+peca+...>-<peca+...>: cada conjunto de frente, de costas e correndo
			var a: Array = []
			for set_: String in n.trim_prefix("solto_").split("-"):
				var w := {"traje": "laca"}
				Wardrobe.worn = w
				for x in set_.split("+"):  # id ou codigo da prancha
					var id: String = x if Wardrobe.ITEMS.has(x) else Wardrobe.ITEMS.keys().filter(func(k): return Wardrobe.ITEMS[k].get("code", "") == x)[0]
					Wardrobe.worn = Wardrobe.with(id)
				for q in [["Idle", 0.3, 0.35], ["Idle", 0.3, 3.5], ["Sprint", 0.25, 0.9]]:
					a.append([Wardrobe.worn, q[0], q[1], q[2]])
			await lineup(n.substr(0, 40), a, 0.92, 1.95 if a.size() < 7 else 2.3)
		if n == "pecas":
			var a: Array = []
			for id in ["chapeu_palha", "gaviao", "sol_bronze", "raposa", "dentes_ferro", "corvo", "kabuto"]:
				a.append([{"traje": "viajante", Wardrobe.ITEMS[id]["slot"]: id}, "Idle", 0.3, 0.45])
			await lineup("pecas1", a, 1.62, 1.0)
			for q in a:
				q[3] = 2.4
			await lineup("pecas2", a, 1.62, 1.0)
		elif n == "pecas_move":
			var a: Array = []
			for q: Array in [["chapeu_palha", "Sprint", 0.3], ["gaviao", "Sword_Attack", 0.5], ["sol_bronze", "Chute_Frente", 0.5], ["raposa", "Jog_Fwd", 0.5], ["dentes_ferro", "Sword_Regular_B", 0.5], ["corvo", "Crouch_Fwd", 0.5]]:
				a.append([{"traje": "sombra" if a.size() % 2 else "viajante", Wardrobe.ITEMS[q[0]]["slot"]: q[0], "costas": "capa" if a.size() == 3 else ""}, q[1], q[2], 0.5])
			await lineup("pecas_move", a, 1.05, 2.2, true)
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
		elif n.begins_with("move_"):  # um traje nos movimentos que mais puxam a malha
			var id := n.trim_prefix("move_")
			var k := 0
			for list: Array in [[["Jog_Fwd", 0.3], ["Sprint", 0.5], ["Esquiva", 0.25], ["A_Mergulho", 0.5], ["Idle", 0.3], ["Roll", 0.4]], [["Sword_Heavy_Combo", 0.5], ["Sword_Regular_B", 0.5], ["Chute_Frente", 0.5], ["Crouch_Fwd", 0.5], ["Death01", 0.98], ["Subir_Beirada", 0.5]]]:
				var a: Array = []
				for q: Array in list:
					a.append([{"traje": id, "cabeca": id + Wardrobe.HELM if Wardrobe.ready(id) and Wardrobe.ITEMS.has(id + Wardrobe.HELM) and Wardrobe.ready(id + Wardrobe.HELM) else ""}, q[0], q[1], 0.6])
				k += 1
				await lineup("%s_%d" % [n, k], a, 0.95, 2.6, true)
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
	want = Array(want).filter(func(n): return not n in ["pecas", "pecas_move", "costas", "amuletos", "trajes", "alfaiate"] and not n.begins_with("move_") and not n.begins_with("solto_") and not n.begins_with("perto_"))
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
	if Array(want).all(func(n: String): return n.begins_with("tela_")):  # so a loja: a foto sai bem mais depressa
		for c in game.valley.get_children():
			if c is Node3D and c != s and not c is DirectionalLight3D:
				(c as Node3D).visible = false
		for l in game.find_children("*", "Light3D", true, false):
			(l as Light3D).shadow_enabled = false
		root.scaling_3d_scale = 0.3
	if OS.get_cmdline_user_args().size() > 3:  # celular comprido
		root.size = Vector2i(1600, 720)
	print("PRONTO ", Time.get_ticks_msec())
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
