extends SceneTree
## Fotos do Ciclone da Garca: godot -s res://tests/cyclone_shots.gd -- <pasta>
## Concentracao, corte, ciclone nascendo, inimigos levantados e arremessados.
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
	root.get_texture().get_image().save_png("%s/ciclone_%s.png" % [out, name])
func wait(t: float) -> void:
	await create_timer(t).timeout
func calm(style: String, pos: Vector3) -> Enemy:
	var e := game.spawn_enemy(style, pos)
	e.block_chance = 0.0
	e.dodge_chance = 0.0
	e.data = e.data.duplicate()
	e.data["attacks"] = []
	e.facing = PI
	e.cooldown = 999.0
	return e
func place(pos: Vector3, face: float, yaw: float) -> void:
	var p: Player = game.player
	p.global_position = pos
	p.velocity = Vector3.ZERO
	p.facing = face
	p.state = Player.State.MOVE
	game.rig.yaw = yaw
	game.rig.follow = pos
	await wait(0.4)
## Lanca e tira `count` fotos, uma a cada `every` s de jogo, em camera lenta.
func cast(tag: String, count: int, every: float, slow: float, cam_fn := Callable()) -> void:
	var p: Player = game.player
	p.essence = Player.ESSENCE_MAX
	p.cyclone_cd = 0.0
	p.press("cyclone")
	Engine.time_scale = slow
	var n := 0
	var t := 0.0
	while n < count:
		await physics_frame
		t += (1.0 / Engine.physics_ticks_per_second) * Engine.time_scale
		if cam_fn.is_valid():
			cam_fn.call()
		if t >= every * n:
			await snap("%s_%02d" % [tag, n])
			n += 1
	Engine.time_scale = 1.0
func run():
	await wait(0.6)
	# 1) camera do jogo, um pouco de lado: 3 inimigos no caminho e 1 chefe
	await place(Vector3(0, 0, -4.5), 0.0, PI + 0.55)
	game.rig.pitch = -0.3
	calm("ashigaru", Vector3(0.3, 0, -1.0))
	calm("ronin", Vector3(-1.2, 0, 0.6))
	calm("shinobi", Vector3(1.0, 0, 1.8))
	calm("monge", Vector3(-0.6, 0, 3.2))
	await wait(1.0)
	await cast("jogo", 16, 0.2, 0.5)
	await wait(1.5)
	await snap("jogo_depois")
	for e in game.enemies:
		e.queue_free()
	await wait(1.0)
	# 2) camera parada de lado, longe: forma do ciclone inteiro
	await place(Vector3(0, 0, -4.0), 0.0, PI)
	calm("ashigaru", Vector3(0, 0, -0.5))
	calm("ashigaru", Vector3(0.6, 0, 1.5))
	await wait(0.8)
	var cam := Camera3D.new()
	cam.fov = 55
	game.add_child(cam)
	cam.global_position = Vector3(6.2, 2.4, -1.0)
	cam.look_at(Vector3(0, 1.8, -0.5))
	cam.current = true
	await cast("lado", 12, 0.25, 0.5)
	cam.queue_free()
	for e in game.enemies:
		e.queue_free()
	await wait(1.0)
	# 3) concentracao de perto
	await place(Vector3(0, 0, 0), 0.0, PI + 1.2)
	var cam2 := Camera3D.new()
	cam2.fov = 45
	game.add_child(cam2)
	cam2.global_position = Vector3(1.9, 1.5, 1.7)
	cam2.look_at(Vector3(0, 1.0, 0))
	cam2.current = true
	await cast("carga", 6, 0.12, 0.3)
	cam2.queue_free()
	quit()
