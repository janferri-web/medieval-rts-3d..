extends SceneTree
## Fotos do chefe Monge Guerreiro: godot -s res://tests/boss_shots.gd -- <pasta>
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
	root.get_texture().get_image().save_png("%s/chefe_%s.png" % [out, name])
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
## Toca um ataque do chefe e tira fotos nos tempos pedidos (tempo da animacao).
func attack_shots(b: Enemy, id: String, times: Array, prefix: String) -> void:
	b.data["attacks"] = [id]
	b.cooldown = 0.0
	for i in 400:
		await physics_frame
		if b.state == Enemy.State.ATTACK:
			break
	b.data["attacks"] = []
	var k := 0
	for i in 600:
		await process_frame
		if k >= times.size() or b.state != Enemy.State.ATTACK:
			break
		if b.samurai.anim.current_animation_position >= times[k]:
			await snap("%s_%d" % [prefix, k])
			k += 1
	await wait(1.5)
func run():
	await wait(0.5)
	var p: Player = game.player
	await place(Vector3(0.6, 0, -1.6), 0.0, PI + 0.35)
	var b := game.spawn_enemy("monge", Vector3(0, 0, 1.6))
	b.data = b.data.duplicate()
	b.data["attacks"] = []
	b.cooldown = 999.0
	b.facing = PI
	await wait(1.0)
	await snap("0_parado")
	await place(Vector3(0.5, 0, -0.9), 0.0, PI + 0.5)
	await attack_shots(b, "smash", [2.3, 2.55, 2.68], "1_esmagar")
	p.revive()
	b.global_position = Vector3(0, 0, 1.6)
	b.facing = PI
	await place(Vector3(0.5, 0, -0.7), 0.0, PI + 0.5)
	await attack_shots(b, "sweep", [0.5, 0.75, 0.95], "2_varrer")
	p.revive()
	await place(Vector3(0, 0, -0.2), 0.0, PI + 1.2)
	b.global_position = Vector3(0, 0, 1.4)
	b.state = Enemy.State.IDLE
	b.facing = PI
	p.press("square")
	await wait(0.4)
	await snap("3_dano")
	await wait(1.0)
	quit()
