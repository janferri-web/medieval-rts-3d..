extends SceneTree
## Fotos do Espadachim Bebado: godot -s res://tests/bebado_shots.gd -- <pasta>
var game: Game
var out := "user://"
func _initialize():
	var a := OS.get_cmdline_user_args()
	if a.size() > 0: out = a[0]
	game = load("res://scenes/main.tscn").instantiate()
	game.mode = "arena"
	root.add_child(game)
	run()
func snap(name: String) -> void:
	await process_frame
	await process_frame
	root.get_texture().get_image().save_png("%s/bebado_%s.png" % [out, name])
func wait(t: float) -> void:
	await create_timer(t).timeout
func place(pos: Vector3, face: float, yaw: float) -> void:
	var p: Player = game.player
	p.global_position = pos
	p.velocity = Vector3.ZERO
	p.facing = face
	p.state = Player.State.MOVE
	game.rig.yaw = yaw
	game.rig.follow = pos
	await wait(0.4)
func attack(b: Enemy, id: String) -> void:
	b.data["attacks"] = [id]
	b.cooldown = 0.0
	for i in 300:
		await physics_frame
		if b.state == Enemy.State.ATTACK:
			break
	b.data["attacks"] = []
func run():
	await wait(0.5)
	var p: Player = game.player
	await place(Vector3(0.6, 0, -1.4), 0.0, PI + 0.35)
	var b := game.spawn_enemy("bebado", Vector3(0, 0, 1.4))
	b.data = b.data.duplicate()
	b.data["attacks"] = []
	b.dodge_chance = 0.0
	b.cooldown = 999.0
	b.drink_cd = 999.0
	b.facing = PI
	await wait(1.2)
	await snap("0_parado")
	# finta: pausa antes do corte
	await place(Vector3(0.5, 0, -0.5), 0.0, PI + 0.5)
	await attack(b, "feint")
	while b.pause_left <= 0.0 and b.state == Enemy.State.ATTACK:
		await physics_frame
	await wait(0.2)
	await snap("1_finta_pausa")
	while b.pause_left > 0.0:
		await physics_frame
	await wait(0.12)
	await snap("2_finta_corte")
	await wait(1.5)
	p.revive()
	# empurrao de ombro
	b.global_position = Vector3(0, 0, 1.0)
	b.facing = PI
	await place(Vector3(0.4, 0, -0.3), 0.0, PI + 1.2)
	await attack(b, "bash")
	await wait(0.25)
	await snap("3_empurrao")
	await wait(1.5)
	p.revive()
	# bebendo
	b.global_position = Vector3(0, 0, 1.4)
	b.facing = PI
	await place(Vector3(0.7, 0, -1.0), 0.0, PI + 0.45)
	b.global_position = Vector3(0, 0, 1.4)
	b.state = Enemy.State.IDLE
	b.hp = b.max_hp * 0.5
	b._start_drink()
	await wait(0.6)
	await snap("4_bebendo")
	await wait(0.4)
	await snap("4_bebendo_b")
	await wait(1.5)
	# andando cambaleante
	b.cooldown = 999.0
	await place(Vector3(0.6, 0, -3.5), 0.0, PI + 0.4)
	b.global_position = Vector3(0, 0, 3.0)
	await wait(0.8)
	await snap("5_cambaleando")
	quit()
