extends SceneTree
## Fotos do combate com os zumbis: godot -s res://tests/combat_shots.gd -- <pasta>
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
	root.get_texture().get_image().save_png("%s/combate_%s.png" % [out, name])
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
func calm(style: String, pos: Vector3, face := PI) -> Enemy:
	var e := game.spawn_enemy(style, pos)
	e.block_chance = 0.0
	e.dodge_chance = 0.0
	e.data = e.data.duplicate()
	e.data["attacks"] = []
	e.facing = face
	return e
func clear() -> void:
	for e in game.enemies:
		if is_instance_valid(e):
			e.queue_free()
	await wait(0.1)
func run():
	await wait(0.5)
	var p: Player = game.player
	# os 5 estilos lado a lado
	await place(Vector3(0, 0, -2.2), 0.0, PI)
	var xs := [-2.6, -1.3, 0.0, 1.3, 2.6]
	var styles := Enemy.STYLES.keys()
	for i in 5:
		calm(styles[i], Vector3(xs[i], 0, 1.2))
	await wait(0.5)
	await snap("0_surgindo")
	await wait(1.4)
	game.rig.yaw = PI
	await snap("1_estilos")
	await clear()
	# zumbi ataca, jogador defende
	await place(Vector3(0, 0, 0), 0.0, PI + 1.2)
	var e := calm("ronin", Vector3(0, 0, 1.45))
	await wait(1.3)
	game.player.controls.held["circle"] = true
	p.press("circle")
	await wait(0.4)
	e.data["attacks"] = ["slash"]
	e.cooldown = 0.0
	var res := []
	p.hurt.connect(func(r): res.append(r))
	for i in 120:
		await physics_frame
		if res.size() > 0:
			break
	await snap("2_defesa")
	e.data["attacks"] = []
	await wait(0.4)
	game.player.controls.held.erase("circle")
	await wait(0.6)
	# zumbi tomando dano
	await place(Vector3(0, 0, 0), 0.0, PI + 1.3)
	e.state = Enemy.State.IDLE
	e.global_position = Vector3(0, 0, 1.3)
	e.facing = PI
	p.press("square")
	await wait(0.32)
	await snap("3_dano_zumbi")
	await wait(1.0)
	# zumbi defende
	e.block_chance = 1.0
	e.global_position = Vector3(0, 0, 1.3)
	e.state = Enemy.State.IDLE
	e.facing = PI
	await place(Vector3(0, 0, 0), 0.0, PI + 1.0)
	p.press("square")
	await wait(0.33)
	await snap("4_zumbi_defende")
	e.block_chance = 0.0
	await wait(1.0)
	# zumbi ataca (golpe pesado do carnical)
	await clear()
	await place(Vector3(0, 0, 0), 0.0, PI + 1.4)
	var c := calm("carnical", Vector3(0, 0, 1.6))
	await wait(1.3)
	c.data["attacks"] = ["heavy"]
	c.cooldown = 0.0
	await wait(0.62)
	await snap("5_ataque_zumbi")
	c.data["attacks"] = []
	await wait(2.5)
	p.revive()
	await clear()
	# Queda do Oni em 3 zumbis
	await place(Vector3(0, 0, 0), 0.0, PI + 0.8)
	calm("ashigaru", Vector3(-0.9, 0, 1.6))
	calm("shinobi", Vector3(0.9, 0, 1.6))
	calm("ashigaru", Vector3(0, 0, 2.4))
	await wait(1.4)
	p.press("cross")
	await wait(0.2)
	p.press("square")
	await wait(0.3)
	await snap("6_queda_no_ar")
	for i in 90:
		await physics_frame
		if p.plunge_phase == 2:
			break
	await wait(0.06)
	await snap("7_queda_impacto")
	await wait(0.5)
	await snap("8_derrubados")
	await clear()
	# chefe
	await place(Vector3(0, 0, -1.5), 0.0, PI + 0.5)
	var b := calm("general", Vector3(0, 0, 1.8))
	game.mode = "combate"
	game.wave = 5
	game.wave_label.text = "Onda 5"
	game.hp_fill.get_parent().visible = true
	await wait(1.6)
	b.hit(Vector3(0, 0, 1), 1.0)
	await wait(0.5)
	await snap("9_chefe")
	quit()
