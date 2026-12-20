extends SceneTree
## Joga o modo de jogo automaticamente e confere cada mecanica.
## Uso: godot --headless -s res://tests/game_test.gd

var game: Node
var p: Player
var fails: Array[String] = []


func check(c: bool, msg: String) -> void:
	print(("ok    " if c else "FALHA ") + msg)
	if not c:
		fails.append(msg)


func _initialize() -> void:
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	run()


func wait(t: float) -> void:
	await create_timer(t, true, true).timeout


func place(pos: Vector3, face: float) -> void:
	p.global_position = pos
	p.velocity = Vector3.ZERO
	p.facing = face
	p.state = Player.State.MOVE
	p.controls.move = Vector2.ZERO
	await wait(0.4)


func touch(idx: int, pos: Vector2, pressed: bool) -> void:
	var e := InputEventScreenTouch.new()
	e.index = idx
	e.position = pos
	e.pressed = pressed
	root.push_input(e, true)


func drag(idx: int, pos: Vector2, rel: Vector2) -> void:
	var e := InputEventScreenDrag.new()
	e.index = idx
	e.position = pos
	e.relative = rel
	root.push_input(e, true)


func run() -> void:
	await wait(0.5)
	p = game.player
	var c: TouchControls = game.controls
	check(p != null and p.is_on_floor(), "samurai nasce no chao")
	check(p.windows["Sword_Regular_A"].size() >= 1 and p.windows["Sword_Attack"].size() >= 1, "janelas de corte calculadas: %s" % str(p.windows["Sword_Regular_A"]))

	# --- andar e correr (para tras da camera = -Z, area livre)
	await place(Vector3(0.8, 0, 3.0), 0.0)
	c.move = Vector2(0, 0.45)
	await wait(0.8)
	check(p.loco_anim == "Walk", "joystick pela metade = andar (%s)" % p.loco_anim)
	c.move = Vector2(0, 1.0)
	await wait(0.5)
	check(p.loco_anim == "Jog_Fwd", "joystick no maximo = correr (%s)" % p.loco_anim)
	await wait(0.6)
	check(p.loco_anim == "Sprint" and Vector2(p.velocity.x, p.velocity.z).length() > 6.0, "segurar no maximo = disparar (%.1f m/s)" % Vector2(p.velocity.x, p.velocity.z).length())
	check(p.global_position.z < 0.0, "moveu na direcao da camera (z=%.2f)" % p.global_position.z)
	check(absf(wrapf(p.facing - PI, -PI, PI)) < 0.3, "virou de frente para onde anda")
	c.move = Vector2.ZERO
	await wait(0.6)
	check(p.loco_anim == "Sword_Idle" and Vector2(p.velocity.x, p.velocity.z).length() < 0.2, "solta o joystick = para em guarda")

	# --- combo leve no boneco da frente
	var target: Dummy = game.dummies[2]
	await place(target.global_position - Vector3(0, 0, 1.3), 0.0)
	var hits0 := target.hits
	p.press("square")
	await wait(0.3)
	p.press("square")
	await wait(0.32)
	p.press("square")
	await wait(0.2)
	check(p.attack_id == "light3", "tres quadrados = golpe final do combo (%s)" % p.attack_id)
	await wait(2.0)
	check(target.hits - hits0 == 3, "os 3 golpes acertaram o boneco (%d)" % (target.hits - hits0))
	check(game.hits >= 3, "contador de golpes na tela (%d)" % game.hits)
	check(p.state == Player.State.MOVE, "volta ao movimento depois do combo (%s)" % Player.State.keys()[p.state])

	# --- golpe forte
	await place(target.global_position - Vector3(0, 0, 1.3), 0.0)
	hits0 = target.hits
	p.press("triangle")
	await wait(0.15)
	check(p.attack_id == "heavy" and p.state == Player.State.ATTACK, "triangulo = ataque forte")
	await wait(1.4)
	check(target.hits - hits0 == 1, "ataque forte acertou (%d)" % (target.hits - hits0))

	# --- mira automatica: de lado para o boneco, o golpe vira para ele
	await place(target.global_position - Vector3(1.2, 0, 0.6), 0.0)
	hits0 = target.hits
	p.press("square")
	await wait(0.6)
	check(target.hits - hits0 == 1, "mira automatica vira para o boneco proximo")

	# --- esquiva
	await place(Vector3(0, 0, -1.0), 0.0)
	var start := p.global_position
	c.move = Vector2(0, 1.0)
	p.press("circle")
	await wait(0.05)
	c.move = Vector2.ZERO
	check(p.state == Player.State.DODGE, "bola = esquiva")
	await wait(0.9)
	var dist := p.global_position.distance_to(start)
	check(dist > 3.0 and dist < 4.5, "esquiva anda ~3,6 m (%.2f m)" % dist)
	check(p.global_position.z < start.z, "esquiva vai na direcao do joystick")

	# --- pulo
	await place(Vector3(0, 0, -1.0), 0.0)
	p.press("cross")
	var top := 0.0
	for i in 40:
		await physics_frame
		top = maxf(top, p.global_position.y)
	check(top > 0.9, "xis = pulo (altura %.2f m)" % top)
	await wait(1.0)
	check(p.is_on_floor() and p.state == Player.State.MOVE, "aterrissa e volta ao normal")

	# --- esquiva cancela recuperacao do ataque
	await place(Vector3(0, 0, -1.0), 0.0)
	p.press("square")
	await wait(0.45)
	p.press("circle")
	await wait(0.2)
	check(p.state == Player.State.DODGE, "esquiva cancela o fim do ataque")
	await wait(1.0)

	# --- toque de verdade na tela (multitoque)
	await place(Vector3(0, 0, -1.0), 0.0)
	var vp := root.get_visible_rect().size
	var stick_at := Vector2(260, vp.y - 220)
	touch(0, stick_at, true)
	drag(0, stick_at + Vector2(0, 90), Vector2(0, 90))
	await wait(0.1)
	check(c.move.y > 0.7, "dedo no joystick move (%.2f)" % c.move.y)
	var pressed := []
	c.button_pressed.connect(func(b): pressed.append(b))
	for b in ["square", "triangle", "cross", "circle"]:
		touch(1, c.button_pos(b), true)
		touch(1, c.button_pos(b), false)
	check(pressed == ["square", "triangle", "cross", "circle"], "os 4 botoes respondem ao toque (com o joystick apertado): %s" % str(pressed))
	touch(0, stick_at, false)
	await wait(0.1)
	check(c.move == Vector2.ZERO, "soltar o dedo zera o joystick")
	var yaw0: float = game.rig.yaw
	touch(2, Vector2(vp.x * 0.6, vp.y * 0.4), true)
	drag(2, Vector2(vp.x * 0.6 + 120, vp.y * 0.4), Vector2(120, 0))
	touch(2, Vector2(vp.x * 0.6 + 120, vp.y * 0.4), false)
	await wait(0.1)
	check(absf(game.rig.yaw - yaw0) > 0.3, "arrastar a tela gira a camera")
	await wait(2.0)

	# --- nada atravessa o dojo
	check(absf(p.global_position.x) < 7 and absf(p.global_position.z) < 7 and p.global_position.y > -0.5, "samurai continua dentro do dojo")

	print("game_test: %d falhas" % fails.size())
	quit(1 if fails.size() > 0 else 0)
