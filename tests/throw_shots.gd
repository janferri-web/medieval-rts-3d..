extends SceneTree
## Fotos das armas de arremesso: godot -s res://tests/throw_shots.gd -- <pasta>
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
	root.get_texture().get_image().save_png("%s/arremesso_%s.png" % [out, name])
func wait(t: float) -> void:
	await create_timer(t).timeout
func place(pos: Vector3, face: float, yaw: float, pitch := -1.0, dist := -1.0) -> void:
	var p: Player = game.player
	p.global_position = pos
	p.velocity = Vector3.ZERO
	p.facing = face
	p.state = Player.State.MOVE
	game.rig.yaw = yaw
	if pitch > -0.5: game.rig.pitch = pitch
	if dist > 0: game.rig.arm.spring_length = dist
	game.rig.follow = pos
	await wait(0.4)
func calm(style: String, pos: Vector3, face := PI) -> Enemy:
	var e := game.spawn_enemy(style, pos)
	e.block_chance = 0.0
	e.dodge_chance = 0.0
	e.data = e.data.duplicate()
	e.data["attacks"] = []
	e.facing = face
	return e
var cam: Camera3D
func close_cam(at: Vector3, from: Vector3) -> void:
	if cam == null:
		cam = Camera3D.new()
		cam.fov = 40
		game.add_child(cam)
	cam.current = true
	cam.global_position = from
	cam.look_at(at)
func free_cam() -> void:
	if cam:
		cam.current = false
		game.rig.cam.current = true
func hand_pos() -> Vector3:
	var sk: Skeleton3D = game.player.samurai.skeleton
	return sk.global_transform * sk.get_bone_global_pose(sk.find_bone("RightHand")).origin
func wait_release() -> void:
	var p: Player = game.player
	await wait(0.05)
	for k in 150:
		await physics_frame
		if p.state == Player.State.THROW and p.throw_released:
			return
func run():
	await wait(0.5)
	var p: Player = game.player
	var d0: float = game.rig.arm.spring_length
	# cada arma na mao (camera de frente, perto)
	var i := 1
	for id in Throwables.ORDER:
		p.equip(id)
		await place(Vector3(0, 0, 0), 0.0, 0.9, -0.3, 2.3)
		await wait(0.5)
		var h := hand_pos()
		var dist := 1.3 if id == "shuriken_gigante" else 0.75
		close_cam(h + Vector3(0, 0.0, 0.1), h + Vector3(-0.5, 0.3, 1.0).normalized() * dist)
		await snap("%d_mao_%s" % [i, id])
		free_cam()
		i += 1
	# sequencia do arremesso (de lado)
	p.equip("kunai_classica")
	await place(Vector3(0, 0, 0), 0.0, PI + 1.57)
	close_cam(Vector3(0, 1.1, 0.3), Vector3(-3.2, 1.4, 0.9))
	Engine.time_scale = 0.12
	p.press("throw")
	await wait(0.003)
	var t0 := Time.get_ticks_msec()
	var shots := 0
	for k in 200:
		await physics_frame
		var at := p.samurai.anim.current_animation_position
		if shots < 6 and at >= [0.05, 0.2, 0.27, 0.31, 0.36, 0.5][shots]:
			await snap("seq_%d" % shots)
			shots += 1
	Engine.time_scale = 1.0
	free_cam()
	# como o jogador ve: camera normal atras do samurai
	p.equip("kunai_classica")
	await place(Vector3(0, 0, 0), 0.4, PI + 0.4)
	await wait(0.6)
	await snap("jogo_kunai")
	p.equip("shuriken_4")
	await wait(0.4)
	await snap("jogo_shuriken")
	await wait(0.5)
	# arremesso da kunai no ronin
	p.equip("kunai_classica")
	var e := calm("ronin", Vector3(0, 0, 4.0))
	await place(Vector3(0, 0, 0), 0.0, PI + 1.35, -0.22, d0)
	await wait(0.5)
	p.press("throw")
	await wait_release()
	close_cam(Vector3(0, 1.2, 2.0), Vector3(3.2, 1.6, 1.6))
	await wait(0.03)
	await snap("6_kunai_voando")
	for k in 120:
		await physics_frame
		if p.thrown.back().state == "preso":
			break
	await wait(0.03)
	await snap("7_kunai_impacto")
	await wait(0.35)
	var kt: Thrown = p.thrown.back()
	var kp := kt.global_position if is_instance_valid(kt) else e.global_position + Vector3(0, 1.2, 0)
	print("kunai: ", kt.where if is_instance_valid(kt) else "sumiu", " ", kp)
	close_cam(kp, kp + Vector3(0.9, 0.3, -0.8))
	await snap("8_kunai_cravada")
	free_cam()
	await wait(1.5)
	# leque de shurikens
	p.equip("shuriken_8")
	e.state = Enemy.State.IDLE
	e.global_position = Vector3(0, 0, 4.0)
	await place(Vector3(0, 0, 0), 0.0, PI + 1.0)
	p.press("throw")
	await wait_release()
	close_cam(Vector3(0, 1.2, 2.0), Vector3(2.6, 1.5, 1.2))
	await wait(0.05)
	await snap("9_leque")
	free_cam()
	await wait(1.5)
	# gigante
	p.equip("shuriken_gigante")
	e.state = Enemy.State.IDLE
	e.global_position = Vector3(0, 0, 4.5)
	calm("ashigaru", Vector3(0.3, 0, 3.0))
	await place(Vector3(0, 0, 0), 0.0, PI + 1.2)
	p.press("throw")
	await wait_release()
	close_cam(Vector3(0, 1.1, 2.0), Vector3(3.2, 1.6, 1.4))
	await wait(0.08)
	await snap("10_gigante")
	free_cam()
	await wait(1.2)
	# parede
	for x in game.enemies:
		x.queue_free()
	p.equip("kunai_pequena")
	await place(Vector3(0, 0, 3.0), 0.0, PI + 1.5)
	p.press("throw")
	await wait(1.0)
	var th: Thrown = p.thrown.back()
	close_cam(th.global_position, th.global_position + Vector3(0.45, 0.2, -0.55))
	await snap("11_parede")
	free_cam()
	# inventario
	p.equip("shuriken_4")
	game._toggle_inventory()
	await wait(0.2)
	await snap("12_inventario")
	quit()
