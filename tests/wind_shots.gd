extends SceneTree
## Fotos da Kamaitachi (lamina de vento): godot -s res://tests/wind_shots.gd -- <pasta>
## Em camera lenta: saida do corte, voo, impacto (corte em X) e a lamina se
## desfazendo na parede.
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
	root.get_texture().get_image().save_png("%s/vento_%s.png" % [out, name])
func wait(t: float) -> void:
	await create_timer(t).timeout
func calm(style: String, pos: Vector3, face := PI) -> Enemy:
	var e := game.spawn_enemy(style, pos)
	e.block_chance = 0.0
	e.dodge_chance = 0.0
	e.data = e.data.duplicate()
	e.data["attacks"] = []
	e.facing = face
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
## Dispara e tira fotos a cada `every` segundos de jogo, ate `count` fotos.
func shoot(tag: String, count: int, every: float, slow: float, cam_fn := Callable()) -> void:
	var p: Player = game.player
	p.press("wind")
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
	await wait(0.5)
	var p: Player = game.player
	# 1) camera do jogo: tres inimigos em fila
	await place(Vector3(0, 0, -3), 0.0, PI + 0.35)
	calm("ronin", Vector3(0.2, 0, 2.0))
	calm("ashigaru", Vector3(-0.3, 0, 3.6))
	calm("shinobi", Vector3(0.4, 0, 5.2))
	await wait(0.8)
	await shoot("jogo", 10, 0.06, 0.25)
	await wait(1.0)
	for e in game.enemies:
		e.queue_free()
	await wait(1.0)
	# 2) de lado, bem perto, acompanhando a lamina
	await place(Vector3(0, 0, -3), 0.0, PI + 0.35)
	calm("ronin", Vector3(0, 0, 2.5))
	await wait(0.6)
	var cam := Camera3D.new()
	cam.fov = 50
	game.add_child(cam)
	cam.global_position = Vector3(2.6, 1.6, -2.0)
	cam.look_at(Vector3(0, 1.0, -1.5))
	cam.current = true
	var follow := func():
		if p.winds.size() > 0 and is_instance_valid(p.winds[-1]):
			var w: Node3D = p.winds[-1]
			var z := minf(w.global_position.z, 2.2)
			cam.global_position = Vector3(2.4, 1.7, z - 1.2)
			cam.look_at(Vector3(0, 1.0, z + 0.4))
	await shoot("lado", 12, 0.04, 0.12, follow)
	await wait(0.6)
	await snap("lado_depois")
	cam.queue_free()
	for e in game.enemies:
		e.queue_free()
	await wait(1.0)
	# 3) sem alvo: vai ate a parede e se desfaz em poeira
	await place(Vector3(0, 0, 0), 0.0, PI + 0.5)
	await shoot("parede", 8, 0.07, 0.3)
	await wait(0.4)
	quit()
