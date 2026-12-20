extends SceneTree
## Tira screenshots de varias cenas do jogo (precisa de tela/Xvfb).
## Rodar: godot -s res://tests/screenshots.gd -- <pasta_saida>

var main
var Game: Node
var out := "user://shots"


func _init() -> void:
	var args := OS.get_cmdline_user_args()
	if args.size() > 0:
		out = args[0]
	DirAccess.make_dir_recursive_absolute(out)
	_run.call_deferred()


func frames(n: int) -> void:
	for i in n:
		await process_frame


func shot(name: String) -> void:
	await frames(2)
	var img := root.get_viewport().get_texture().get_image()
	img.save_png(out + "/" + name + ".png")
	print("shot ", name, " pos=", main.player.global_position if main and main.player else Vector3.ZERO, " dead=", main.player.dead if main and main.player else false)


func _run() -> void:
	Game = root.get_node("Game")
	main = load("res://scenes/main.tscn").instantiate()
	root.add_child(main)
	await frames(30)
	await shot("00_title")
	main.start_game()
	var p = main.player
	p.set_meta("god", true)
	Game.using_touch = true
	main.touch.visible = true
	main.touch._layout()
	await frames(60)
	await shot("01_start")
	# Patio dos ossos com inimigos.
	p.global_position = main.level.cell_pos(11, 25)
	p.facing = PI
	main.rig.yaw = 0.0
	main.rig.pitch = -0.35
	main.rig.snap_to_target()
	await frames(90)
	await shot("02_boneyard")
	# Combate: atacar.
	Input.action_press("attack")
	await frames(3)
	Input.action_release("attack")
	await frames(14)
	await shot("03_attack")
	await frames(60)
	# Salao principal.
	p.global_position = main.level.cell_pos(11, 16)
	main.rig.snap_to_target()
	await frames(60)
	await shot("04_hall")
	# Arena do chefe.
	p.global_position = main.level.gate_pos + Vector3(0, 0, -5)
	main.rig.yaw = 0.0
	main.rig.snap_to_target()
	await frames(120)
	await shot("05_boss")
	p.hp = 9999.0
	await frames(150)
	await shot("06_boss_fight")
	# Combate travado contra um ladino.
	var r = null
	for e in get_nodes_in_group("enemies"):
		if e.kind == "rogue":
			r = e
			break
	if r:
		p.global_position = r.global_position + Vector3(2.5, 0, 2.5)
		main.rig.snap_to_target()
		await frames(10)
		p.toggle_lock()
		await frames(40)
		Input.action_press("attack")
		await frames(3)
		Input.action_release("attack")
		await frames(10)
		await shot("07_lock_combat")
	# Menu da fogueira.
	main.boss_active = false
	p.global_position = main.level.bonfires[0].pos + Vector3(0, 0, 2.0)
	main.rig.snap_to_target()
	await frames(10)
	main.try_interact()
	await frames(40)
	await shot("08_rest_menu")
	quit()
