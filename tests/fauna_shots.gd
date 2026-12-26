extends SceneTree
## Fotos da caca (precisa de tela).
## Uso: godot --fixed-fps 30 -s res://tests/fauna_shots.gd -- <pasta> [mapa|mira|avisos|menus|ajustes]

var g: Game
var f: Fauna
var p: Player
var out := ""


func _initialize() -> void:
	RenderingServer.render_loop_enabled = false
	SaveGame.path = "user://fotos_fauna.json"
	Diary.path = "user://fotos_fauna.txt"
	var a := OS.get_cmdline_user_args()
	out = a[0]
	for part in a.slice(1):
		await call(part)
	quit()


func steps(n: int) -> void:
	for i in n:
		await process_frame


## Entre as fotos nada e desenhado (exige --fixed-fps; tirar daqui se o jogo usar GPUParticles).
func shot(n: String) -> void:
	paused = true
	RenderingServer.render_loop_enabled = true
	await steps(3)
	root.get_texture().get_image().save_png("%s/f_%s.png" % [out, n])
	RenderingServer.render_loop_enabled = false
	paused = false


func start(hour: float) -> void:
	Game.fresh()
	Game.party = "foto"
	Game.map = "abrigo"
	Game.hour = hour
	Styles.learned.append("arco")
	FaunaLog.reset()
	change_scene_to_file("res://scenes/main.tscn")
	await steps(8)
	g = current_scene as Game
	f = g.fauna
	p = g.player
	f.frozen = true


func put(x: float, z: float, yaw: float, pitch := -0.12) -> void:
	p.global_position = Vector3(x, g.valley.ground(x, z) + 0.05, z)
	p.facing = yaw + PI
	g.rig.yaw = yaw
	g.rig.pitch = pitch
	await steps(6)


func beast(kind: String, x: float, z: float, yaw: float, pale := false) -> Beast:
	f.land = FaunaData.land_at("abrigo", x, z)
	FaunaLog.next_id += 1
	var b := f.spawn(kind, Vector3(x, f.floor_y(x, z), z), {"id": FaunaLog.next_id, "hp": float(FaunaData.SPECIES[kind]["hp"]), "state": "vivo", "runs": 0}, pale, f.land)
	b.yaw = yaw
	b._act = "pasta"
	b._act_t = 99.0
	return b


func mapa() -> void:
	await start(7.2)
	await put(-56, -132, 0.0)
	beast("corco", -53, -148, 2.0)
	var b := beast("corco", -58, -151, 0.8)
	b._act = "olha"
	p.sneaking = true
	g.controls.move = Vector2(0, -0.6)
	await steps(8)
	await shot("pasto")
	g.controls.move = Vector2.ZERO
	await put(-56, -138.5, 0.0)
	await shot("capim")
	await put(60, -160, 0.4, -0.75)
	for i in FaunaData.SIGNS.size():
		var k: String = FaunaData.SIGNS.keys()[i]
		var s := f._print(k, Vector3(56.2 + i * 0.85, f.floor_y(56.2 + i * 0.85, -162.5), -162.5), 0.0)
		f.add_child(s)
	await put(59.5, -160, 0.0, -0.8)
	await shot("pistas")


func mira() -> void:
	await start(17.4)
	await put(66, -160, 0.0)
	var b := beast("corco", 66.6, -172, 1.5)
	b.set_process(false)
	Arms.bow = Arms.BOW
	p.wield(Arms.BOW)
	await steps(16)
	g.controls.held["square"] = true
	p.press("square")
	await steps(24)
	for i in 14:
		var cam := g.rig.cam
		var mid := cam.get_viewport().get_visible_rect().size * 0.5
		var want := (b.bullseye() - cam.project_ray_origin(mid)).normalized()
		var have := cam.project_ray_normal(mid)
		g.rig.yaw += angle_difference(atan2(have.x, have.z), atan2(want.x, want.z)) * 0.5
		g.rig.pitch += (asin(want.y) - asin(have.y)) * 0.5
		await process_frame
	await shot("mira")
	b.set_process(true)
	g.controls.held.erase("square")
	await steps(40)
	await put(b.global_position.x + 0.3, b.global_position.z + 1.6, 0.35, -0.5)
	await shot("corpo")
	g._on_button("use")
	await steps(44)
	await shot("recolhe")


func avisos() -> void:
	await start(12.0)
	for e: Array in [["javali", 5.5, 100.0], ["ursa", 9.0, 100.0], ["lobo", 7.0, 100.0]]:
		await put(66, -160, 0.0, -0.05)
		var b := beast(e[0], 66.0 + e[1] * 0.42, -160 - e[1] * 0.8, 0.4)
		b.suspicion = e[2]
		b.last_seen = p.global_position
		await steps(26)
		await shot("aviso_" + e[0])
		f._store(b)


func menus() -> void:
	await start(12.0)
	for k: String in ["lebre", "corco", "raposa", "vibora"]:
		FaunaLog.saw(k, "A21", k == "corco")
		FaunaLog.note(k)["act"] = true
	FaunaLog.note("corco")["loot"] = ["carne_caca", "couro_corco"]
	Purse.goods = {"carne_caca": 5, "couro_corco": 2, "pele_raposa": 1, "pele_clara": 1, "pena": 8, "pele_urso": 1, "presa_javali": 2, "escama_vibora": 1}
	var k: Node3D = g.keepers.filter(func(x: Node3D) -> bool: return x is Merchant)[0]
	g.add_keeper(k)
	g.keepers.pop_back()
	p.global_position = k.global_position + k.global_basis.z * 2.0 + Vector3.UP * 0.1
	await steps(10)
	g.near_keeper = k
	g.open_shop(true)
	await steps(12)
	g.shop.show_tab("caca")
	g.shop.pick("v:achado:pele_raposa")
	await steps(12)
	await shot("mercado")
	g.open_shop(false)
	await steps(4)
	var q := QuestPage.new(g.inv_panel)
	var bg := ColorRect.new()
	bg.color = Color(0.02, 0.03, 0.06)
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	g.hud.add_child(bg)
	bg.add_child(q)
	q.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	await steps(2)
	q.refresh()
	await steps(3)
	(q.list.get_parent() as ScrollContainer).scroll_vertical = 5000
	await shot("caderno")


func ajustes() -> void:
	Game.fresh()
	change_scene_to_file("res://scenes/dojo.tscn")
	await steps(12)
	g = current_scene as Game
	g._toggle_panel()
	await steps(2)
	await shot("teste_menu")
	g._toggle_wild()
	await shot("teste_animais")
	g._toggle_panel()
	g.go_wild("lince")
	p = g.player
	await steps(30)
	await shot("teste_campo")
	g._toggle_inventory()
	g.inv_panel.show_tab("ajustes")
	await steps(3)
	var b := g.inv_panel.find_child("LegendasMata", true, false) as Button
	var box := b.get_parent().get_parent() as ScrollContainer
	if box:
		box.ensure_control_visible(b)
	await steps(2)
	await shot("legendas")
