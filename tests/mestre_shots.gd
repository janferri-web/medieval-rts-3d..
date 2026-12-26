extends SceneTree
## Fotos das pessoas da vila, conversas, treino e missoes.
## Uso: godot -s res://tests/mestre_shots.gd -- pasta vista1,vista2...

var g: Game
var out := ""


func _initialize() -> void:
	run()


func shot(name: String, frames := 6) -> void:
	RenderingServer.render_loop_enabled = false
	for i in frames:
		await process_frame
	print("  pronto ", Time.get_ticks_msec())
	RenderingServer.render_loop_enabled = true
	for i in 2:
		await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("%s/%s.png" % [out, name])
	print("  foto ", Time.get_ticks_msec())
	RenderingServer.render_loop_enabled = false


func run() -> void:
	await process_frame
	RenderingServer.render_loop_enabled = false
	var a := OS.get_cmdline_user_args()
	out = a[0]
	var want: PackedStringArray = a[1].split(",")
	Game.fresh()
	Game.map = "abrigo"
	g = load("res://scenes/main.tscn").instantiate()
	root.add_child(g)
	for i in 30:
		await process_frame
	Purse.fish = {"ayu": 2}
	var n := 0
	for w in want:
		n += 1
		print(w, " ", Time.get_ticks_msec())
		var tag := "%02d_%s" % [n, w]
		if w.begins_with("perto_"):
			var v: Villager = g.villagers[w.substr(6)]
			var f := Vector3(sin(v.home_yaw), 0, cos(v.home_yaw))
			g.player.global_position = v.global_position + f * 2.0 + Vector3.UP * 0.1
			g.player.facing = v.home_yaw + PI
			g.rig.follow = g.player.global_position
			g.rig.yaw = v.home_yaw + 0.5
			await shot(tag, 14)
		elif w.begins_with("fala_"):
			var v: Villager = g.villagers[w.substr(5)]
			g.player.global_position = v.global_position + Vector3(sin(v.home_yaw), 0, cos(v.home_yaw)) * 1.8
			for i in 4:
				await process_frame
			g.folk.open(v)
			await shot(tag, 30)
			g.folk.close()
		elif w.begins_with("treino_"):
			var id := w.substr(7)
			var who := "desafiante" if id == "duelo" else "mestre"
			if id == "machado":
				Arms.owned.append("machado_guerra")
			g.training.start(id, g.villagers[who])
			for i in 14:
				await process_frame
			await shot(tag)
			g.training.finish(false)
			for i in 16:
				await process_frame
			if g.folk.talking():
				g.folk.close()
		elif w == "missoes":
			g._toggle_inventory()
			g.inv_panel.show_tab("missoes")
			await shot(tag, 30)
			g._toggle_inventory()
		elif w == "respeito":
			Quests.respect = 3
			Arms.wielded = Arms.BOKKEN if false else Arms.wielded
			Quests.bouts = 2
			Styles.learn("espada")
		elif w == "seta":
			Quests.guide = "mestre"
			g.player.global_position = Vector3(0, g.valley.ground(0, 74) + 0.1, 74)
			g.rig.follow = g.player.global_position
			await shot(tag, 12)
		elif w == "bandidos":
			Quests.hunting = true
			Quests.guide = "guarda"
			g.player.global_position = Vector3(42, g.valley.ground(42, 96) + 0.1, 98)
			g.rig.follow = g.player.global_position
			g.rig.yaw = 0.0
			await shot(tag, 14)
	quit()
