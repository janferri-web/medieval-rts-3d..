extends SceneTree
## Pulos com o ✕, queda, saltar obstaculo e beiradas, nos obstaculos de teste.
## Uso: godot --headless --fixed-fps 60 -s res://tests/parkour_test.gd
## Com um argumento (pasta), roda com video e salva fotos.

var game: Node
var p: Player
var c: TouchControls
var fails: Array[String] = []
var shots := ""
var peak := 0.0
var seen := {}


func check(ok: bool, msg: String) -> void:
	print(("ok    " if ok else "FALHA ") + msg)
	if not ok:
		fails.append(msg)


func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	shots = args[0] if not args.is_empty() else ""
	game = load("res://scripts/game.gd").new()
	root.add_child(game)
	if shots != "":
		RenderingServer.render_loop_enabled = false
	physics_frame.connect(_watch)
	run()


func _watch() -> void:
	if p:
		peak = maxf(peak, p.global_position.y)
		seen[p.state] = true


func wait(t: float) -> void:
	await create_timer(t, true, true).timeout


func shot(name: String) -> void:
	if shots == "":
		return
	RenderingServer.render_loop_enabled = true
	for i in 3:
		await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("%s/%s.png" % [shots, name])
	RenderingServer.render_loop_enabled = false


## Poe o samurai parado num ponto, olhando para +Z (a camera atras dele).
func put(at: Vector3) -> void:
	for b in ["cross", "circle"]:
		c.release(b)
	c.move = Vector2.ZERO
	p.revive()
	p.global_position = at
	p.velocity = Vector3.ZERO
	p.fall_top = at.y
	p.facing = 0.0
	game.rig.yaw = PI
	game.rig.follow = at
	await wait(0.6)
	peak = p.global_position.y
	seen = {}


func front(name: String, back: float) -> Vector3:
	var f: Vector3 = game.course.spots[name]["front"]
	var z := f.z - back
	return Vector3(f.x, (game.valley as Valley).ground(f.x, z) + 0.05, z)


func until(cond: Callable, limit := 4.0) -> void:
	var t := 0.0
	while not cond.call() and t < limit:
		await wait(0.05)
		t += 0.05


func tap() -> void:
	c.press("cross")
	await wait(0.08)
	c.release("cross")


func run() -> void:
	await wait(1.0)
	p = game.player
	c = game.controls
	for e in game.enemies.duplicate():
		e.queue_free()
	game.encounters.process_mode = Node.PROCESS_MODE_DISABLED
	var open := Vector3(1.0, (game.valley as Valley).ground(1.0, 2.0) + 0.05, 2.0)

	# --- pulos
	await put(open)
	var y0 := p.global_position.y
	await tap()
	await wait(1.2)
	var one := peak - y0
	check(one > 0.95 and one < 1.45, "um toque: pulo normal (%.2f m)" % one)
	await put(open)
	await tap()
	await wait(0.1)
	await tap()
	await wait(1.4)
	var two := peak - y0
	check(two > 1.65 and two < 2.15, "dois toques: mais alto (%.2f m)" % two)
	await put(open)
	c.press("cross")
	await wait(0.5)
	check(p.state == Player.State.JUMP_PREP, "segurando ✕ ele agacha")
	await shot("1_agachado")
	c.release("cross")
	await wait(1.9)
	var three := peak - y0
	check(three > 2.3 and three < 2.85, "segurar e soltar: o mais alto (%.2f m)" % three)
	check(p.hp == Player.MAX_HP and p.state == Player.State.MOVE, "o proprio pulo nao machuca (vida %.0f, estado %d)" % [p.hp, p.state])

	# --- queda
	await put(open)
	p.global_position.y += 6.0
	await until(func(): return p.state == Player.State.AIR, 1.0)
	await until(func(): return p.state != Player.State.AIR, 3.0)
	var hard := Player.MAX_HP - p.hp
	check(p.state == Player.State.HARD_LAND and hard > 25.0, "queda de 6 m: aterrissagem pesada e dano (%.0f)" % hard)
	await wait(0.3)
	await shot("2_queda")
	await wait(1.2)
	check(p.state == Player.State.MOVE, "depois levanta")
	await put(open)
	p.global_position.y += 6.0
	await until(func(): return p.state == Player.State.AIR, 1.0)
	await until(func(): return p.global_position.y < y0 + 1.6, 3.0)
	c.press("circle")
	await wait(0.05)
	c.release("circle")
	await until(func(): return p.state != Player.State.AIR, 2.0)
	var soft := Player.MAX_HP - p.hp
	check(p.state == Player.State.ROLL_LAND and soft > 0.0 and soft < hard * 0.5, "○ antes do chao: rola e machuca menos (%.0f)" % soft)
	await wait(0.3)
	await shot("3_rolando")
	await wait(1.0)

	# --- saltar o muro baixo correndo
	await put(front("muro_baixo", 3.0))
	var z0: float = game.course.spots["muro_baixo"]["front"].z
	c.move = Vector2(0, -0.85)
	await until(func(): return p.state == Player.State.VAULT, 3.0)
	check(p.state == Player.State.VAULT, "correndo contra o muro baixo ele salta")
	await wait(0.45)
	await shot("4_saltando")
	await until(func(): return p.state != Player.State.VAULT, 3.0)
	c.move = Vector2.ZERO
	await wait(0.6)
	check(p.global_position.z > z0 + 0.6 and p.is_on_floor(), "cai do outro lado (z=%.2f, muro em %.2f)" % [p.global_position.z, z0])
	check(p.samurai.sword_in_hand, "katana de volta na mao")

	# --- muro de 2,2 m: pula e sobe direto
	await put(front("muro_2m", 0.5))
	var top: float = game.course.spots["muro_2m"]["top"]
	await tap()
	await until(func(): return p.state == Player.State.CLIMB, 2.0)
	check(p.state == Player.State.CLIMB, "pulando de frente para o muro de 2 m ele agarra e sobe")
	await wait(0.5)
	await shot("5_subindo")
	await until(func(): return p.state == Player.State.MOVE, 4.0)
	await wait(0.5)
	check(absf(p.global_position.y - top) < 0.15 and p.is_on_floor(), "termina em cima (y=%.2f, alto %.2f)" % [p.global_position.y, top])

	# --- muro de 3,4 m: pendura, anda de lado, sobe
	await put(front("muro_3m", 0.5))
	top = game.course.spots["muro_3m"]["top"]
	c.press("cross")
	await wait(0.4)
	c.release("cross")
	await until(func(): return p.state == Player.State.HANG, 2.0)
	check(p.state == Player.State.HANG and p.braced, "no muro alto fica pendurado com os pes na parede")
	await wait(0.6)
	var sk := p.samurai.skeleton
	var hand := (p.samurai.global_transform * sk.get_bone_global_pose(sk.find_bone("LeftHand")).origin).y
	check(absf(top - hand) < 0.25, "a mao fica na quina (mao %.2f, quina %.2f)" % [hand, top])
	await shot("6_pendurado")
	var x0 := p.global_position.x
	c.move = Vector2(1, 0)  # direita da tela (camera atras) = direita dele
	await wait(0.8)
	await shot("7_de_lado")
	check(p.global_position.x < x0 - 0.3 and p.state == Player.State.HANG, "anda pendurado para a direita (%.2f m)" % (x0 - p.global_position.x))
	await wait(3.0)
	check(p.state == Player.State.HANG and p.global_position.x > game.course.spots["muro_3m"]["front"].x - 1.5, "para na ponta do muro")
	x0 = p.global_position.x
	c.move = Vector2(-1, 0)
	await wait(0.8)
	check(p.global_position.x > x0 + 0.3, "e para a esquerda")
	c.move = Vector2.ZERO
	await wait(0.2)
	await tap()
	await until(func(): return p.state == Player.State.MOVE, 4.0)
	await wait(0.5)
	check(absf(p.global_position.y - top) < 0.15 and p.is_on_floor(), "✕ sobe (y=%.2f, alto %.2f)" % [p.global_position.y, top])

	# --- soltar
	await put(front("muro_3m", 0.5))
	c.press("cross")
	await wait(0.4)
	c.release("cross")
	await until(func(): return p.state == Player.State.HANG, 2.0)
	await wait(0.4)
	c.press("circle")
	await wait(0.1)
	c.release("circle")
	await wait(1.5)
	check(p.state == Player.State.MOVE and p.global_position.y < top - 2.5, "○ solta e cai")

	# --- laje sem parede embaixo: so pelas maos
	await put(front("laje", 0.55))
	top = game.course.spots["laje"]["top"]
	c.press("cross")
	await wait(0.4)
	c.release("cross")
	await until(func(): return p.state == Player.State.HANG, 2.0)
	check(p.state == Player.State.HANG and not p.braced, "na laje fica pendurado so pelas maos")
	await wait(0.5)
	await shot("8_maos")
	c.move = Vector2(0, -1)  # joystick para a frente sobe
	await until(func(): return p.state == Player.State.CLIMB, 2.0)
	c.move = Vector2.ZERO
	await wait(1.1)
	await shot("9_puxando")
	await until(func(): return p.state == Player.State.MOVE, 5.0)
	await wait(0.5)
	check(absf(p.global_position.y - top) < 0.15 and p.is_on_floor(), "puxa o corpo e fica em cima (y=%.2f, alto %.2f)" % [p.global_position.y, top])
	print("parkour_test: %d falhas" % fails.size())
	quit(1 if fails.size() > 0 else 0)
