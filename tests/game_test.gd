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
	game = load("res://tests/arena/arena.gd").new()
	game.mode = "treino"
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
	check(p.windows["light1"].size() >= 1 and p.windows["heavy"].size() >= 1, "janelas de corte calculadas: %s" % str(p.windows))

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
	var target: Node3D = game.dummies[2]
	await place(target.global_position - Vector3(0, 0, 1.3), 0.0)
	var hits0: int = target.hits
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
	c.move = Vector2(0, 1.0)
	p.press("circle")
	await wait(0.2)
	c.move = Vector2.ZERO
	check(p.state == Player.State.DODGE, "esquiva cancela o fim do ataque")
	await wait(1.0)

	# ================= golpes por situacao (etapa 1)
	var labels := []
	p.move_started.connect(func(l): labels.append(l))

	# --- correndo + □ = investida com corte
	game.rig.yaw = PI
	await place(target.global_position - Vector3(0, 0, 5.0), 0.0)
	hits0 = target.hits
	c.move = Vector2(0, -1.0)
	await wait(0.55)
	check(p.loco_anim == "Jog_Fwd", "correndo antes da investida (%s)" % p.loco_anim)
	p.press("square")
	await wait(0.05)
	c.move = Vector2.ZERO
	check(p.attack_id == "dash", "correndo + quadrado = investida (%s)" % p.attack_id)
	await wait(1.4)
	check(target.hits - hits0 == 1, "investida acertou o boneco (%d)" % (target.hits - hits0))

	# --- △ △ △ = combo pesado
	await place(target.global_position - Vector3(0, 0, 1.3), 0.0)
	hits0 = target.hits
	var seq := []
	p.press("triangle")
	await wait(0.3)
	seq.append(p.attack_id)
	p.press("triangle")
	await wait(0.45)
	seq.append(p.attack_id)
	p.press("triangle")
	await wait(0.45)
	seq.append(p.attack_id)
	check(seq == ["heavy", "heavy2", "heavy3"], "triangulo no ritmo = combo pesado %s" % str(seq))
	await wait(1.6)
	check(target.hits - hits0 == 3, "os 3 golpes pesados acertaram (%d)" % (target.hits - hits0))
	check(p.state == Player.State.MOVE, "volta ao normal depois do combo pesado (%s)" % Player.State.keys()[p.state])

	# --- □ □ △ = finalizador de ombro
	await place(target.global_position - Vector3(0, 0, 1.3), 0.0)
	hits0 = target.hits
	p.press("square")
	await wait(0.3)
	p.press("square")
	await wait(0.32)
	p.press("triangle")
	await wait(0.25)
	check(p.attack_id == "shoulder", "quadrado quadrado triangulo = finalizador (%s)" % p.attack_id)
	await wait(1.0)
	check(target.hits - hits0 == 3, "combo com finalizador acertou 3 vezes (%d)" % (target.hits - hits0))

	# --- □ △ = entra no combo pesado
	await place(target.global_position - Vector3(0, 0, 1.3), 0.0)
	p.press("square")
	await wait(0.3)
	p.press("triangle")
	await wait(0.25)
	check(p.attack_id == "heavy2", "quadrado triangulo = combo pesado (%s)" % p.attack_id)
	await wait(1.2)

	# --- segurar △ = corte de energia (acerta de longe)
	await place(target.global_position - Vector3(0, 0, 5.0), 0.0)
	hits0 = target.hits
	c.held["triangle"] = true
	p.press("triangle")
	await wait(0.9)
	check(p.state == Player.State.CHARGE and p.orb.visible, "segurar triangulo = concentrar energia")
	check(p.charge > 0.5, "energia acumulando (%.2f)" % p.charge)
	c.held.erase("triangle")
	await wait(0.15)
	check(p.waves.size() == 1, "soltar = corte de energia lancado")
	await wait(0.6)
	check(target.hits - hits0 == 1, "corte de energia acertou o boneco a 5 m (%d)" % (target.hits - hits0))
	await wait(0.5)
	check(p.state == Player.State.MOVE and not p.orb.visible, "volta ao normal depois do corte de energia")
	# soltar cedo demais nao lanca nada, vira ataque forte
	await place(Vector3(0, 0, -1.0), 0.0)
	c.held["triangle"] = true
	p.press("triangle")
	await wait(0.1)
	c.held.erase("triangle")
	await wait(0.1)
	check(p.attack_id == "heavy" and p.waves.size() == 1, "toque rapido no triangulo continua sendo ataque forte")
	await wait(1.4)

	# --- disparando + ○ = deslize
	await place(Vector3(5.0, 0, 0.5), -PI / 2)
	c.move = Vector2(1.0, 0)
	p.full_tilt_time = 1.0
	await wait(0.35)
	check(p.loco_anim == "Sprint", "disparando antes do deslize (%s)" % p.loco_anim)
	start = p.global_position
	p.press("circle")
	await wait(0.05)
	c.move = Vector2.ZERO
	check(p.state == Player.State.SLIDE, "disparando + bola = deslize")
	await wait(1.2)
	dist = p.global_position.distance_to(start)
	check(dist > 3.5 and dist < 6.5, "deslize anda %.2f m" % dist)
	check(p.state == Player.State.MOVE, "levanta do deslize")

	# --- disparando + ✕ = pulo acrobatico
	await place(Vector3(5.0, 0, 0.5), -PI / 2)
	c.move = Vector2(1.0, 0)
	p.full_tilt_time = 1.0
	await wait(0.35)
	start = p.global_position
	p.press("cross")
	top = 0.0
	for i in 70:
		await physics_frame
		top = maxf(top, p.global_position.y)
	c.move = Vector2.ZERO
	check(p.ninja, "disparando + xis = pulo acrobatico")
	check(top > 1.3, "pulo acrobatico mais alto (%.2f m)" % top)
	var horiz := Vector2(p.global_position.x - start.x, p.global_position.z - start.z).length()
	check(horiz > 5.0, "pulo acrobatico vai longe (%.2f m)" % horiz)
	await wait(1.0)
	check(p.is_on_floor() and p.state == Player.State.MOVE, "aterrissa do pulo acrobatico")
	check("Investida" in labels and "Combo pesado" in labels and "Finalizador" in labels and "Deslize" in labels and "Pulo acrobático" in labels, "nomes dos golpes aparecem na tela")
	game.rig.yaw = PI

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
