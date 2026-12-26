extends SceneTree
## Fotos da Missao 1. Uso: xvfb-run godot --resolution 1280x720 --fixed-fps 60 -s res://tests/segunda_noite_shots.gd -- <pasta> <parte>
## partes: praca, caca, capitao, diario

var game: Game
var out := ""


func _initialize() -> void:
	run()


func steps(n: int) -> void:
	RenderingServer.render_loop_enabled = false  # so desenha perto da foto (pede --fixed-fps)
	for i in n:
		await process_frame
	RenderingServer.render_loop_enabled = true


func snap(name: String) -> void:
	for i in 5:
		await process_frame
	await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_jpg("%s/%s.jpg" % [out, name], 0.9)
	print("foto ", name)


func until(f: Callable) -> void:
	RenderingServer.render_loop_enabled = false
	for i in 1500:
		if f.call():
			break
		await process_frame
	RenderingServer.render_loop_enabled = true


func look(e: Node3D) -> void:
	var d := e.global_position - game.player.global_position
	game.player.facing = atan2(d.x, d.z)
	game.rig.yaw = game.player.facing + PI


func run() -> void:
	var a := OS.get_cmdline_user_args()
	out = a[0]
	Game.fresh()
	Game.map = "abrigo"
	Game.hour = 21.0
	Arms.reset()
	Styles.reset()
	Story.unpack({"nights": 2}, 21.0)
	NightHunt.rehearsal = true
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	await steps(60)
	await call(a[1])
	quit()


func praca() -> void:
	await until(func(): return game.mission.sent == 2)
	await steps(20)
	look(game.mission.wave[0])
	await snap("1_salto")
	await steps(80)
	look(game.mission.wave[0])
	await steps(10)
	await snap("2_praca")


func caca() -> void:
	game.mission.reached = Story.CACA
	await until(func(): return game.mission.talking)
	await steps(40)
	await snap("3_telhado")
	await until(func(): return not game.mission.talking)
	var r := game.mission.runner
	await until(func(): return r.leg == 4 and r.state == Enemy.State.CHASE)
	game.player.global_position = game.mission._ground(Vector2(-30, -24.5))
	look(r)
	await steps(8)
	look(r)
	await snap("4_corrida")


func capitao() -> void:
	game.player.global_position = game.mission._ground(Vector2(30, -24.8))
	game.mission.reached = Story.CAPITAO
	game.mission.begin()
	await until(func(): return game.mission.talking)
	await steps(50)
	await snap("5_capitao_chega")
	await until(func(): return not game.mission.talking)
	var c := game.mission.captain
	await steps(30)
	look(c)
	await steps(15)
	await snap("6_capitao_luta")
	c._damage(9999)
	await steps(90)
	var near := c.global_position + c.forward() * 2.0
	game.player.global_position = near + Vector3.UP * 0.1
	look(c)
	await steps(40)
	await snap("7_rendido")
	game.mission.interrogate()
	await steps(50)
	await snap("8_fala_heroi")
	var t := game.hud.get_node("Cena") as Talk
	t.next()
	t.next()
	t.next()
	await steps(50)
	await snap("9_fala_capitao")
	t.finish()
	await until(func(): return game.hud.has_node("Recompensa"))
	await steps(60)
	await snap("10_premios")


func diario() -> void:
	Story.phase = Story.VIGIA
	Arms.give(Arms.SERPENT)
	Materials.have[Materials.MASK] = 1
	game._toggle_inventory()
	game.inv_panel.show_tab("missoes")
	await steps(30)
	await snap("11_jornada")
	game.inv_panel.show_tab("itens")
	game.inv_panel.pick(Arms.SERPENT)
	await steps(40)
	await snap("12_katana")
	game._toggle_inventory()
	Purse.coins = 300
	game.near_keeper = game.keepers.filter(func(k): return k is Smithy)[0]
	game.open_shop(true)
	await steps(40)
	await snap("13_encomenda")
