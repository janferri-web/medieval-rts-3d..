extends SceneTree
## Nada e mergulha no lago do mapa sombrio.
## Uso: godot --headless --fixed-fps 60 -s res://tests/swim_test.gd
## Com um argumento (pasta), roda com video e salva fotos.

var game: Node
var p: Player
var c: TouchControls
var fails: Array[String] = []
var shots := ""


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
		RenderingServer.render_loop_enabled = false  # so desenha na hora da foto
	run()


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


func run() -> void:
	await wait(1.0)
	p = game.player
	c = game.controls
	check(p.water.is_valid(), "o mapa sombrio tem agua de nadar")
	for e in game.enemies.duplicate():
		e.queue_free()
	game.encounters.process_mode = Node.PROCESS_MODE_DISABLED
	# entra andando pela margem leste, sem teletransporte para dentro da agua
	var v: Valley = game.valley
	p.global_position = Vector3(-62, v.ground(-62, 107) + 0.1, 107)
	p.velocity = Vector3.ZERO
	game.rig.follow = p.global_position
	game.rig.yaw = PI / 2  # camera olhando para o lago (-X)
	await wait(0.5)
	c.move = Vector2(0, -0.8)
	var t := 0.0
	while p.state != Player.State.SWIM and t < 12.0:
		await wait(0.1)
		t += 0.1
	check(p.state == Player.State.SWIM, "andando para o fundo comeca a nadar (x=%.1f y=%.2f)" % [p.global_position.x, p.global_position.y])
	await wait(2.5)
	await shot("1_nadando")
	check(absf(p.global_position.y - (Valley.LAKE.y - Player.SWIM_SURFACE)) < 0.2, "boia na linha d'agua (y=%.2f)" % p.global_position.y)
	check(p.loco_anim == "Swim_Fwd" and not p.samurai.sword_in_hand, "nada com a katana guardada")
	check(not game.sinking and p.breath >= Player.BREATH_MAX - 0.01, "nao volta para a margem nem gasta folego boiando")
	await wait(1.5)
	c.move = Vector2.ZERO
	await wait(1.0)
	await shot("2_boiando")
	var y0 := p.global_position.y  # antes do □: com um peixe perto ele abaixa para pescar
	c.press("square")
	await wait(0.2)
	c.release("square")
	check(p.state == Player.State.SWIM, "□ na agua nao ataca")
	c.press("circle")
	c.move = Vector2(0, -0.6)
	await wait(2.0)
	await shot("3_mergulhando")
	c.release("circle")
	c.move = Vector2(0, -0.8)
	await wait(1.0)
	await shot("4_no_fundo")
	check(p.diving and p.global_position.y < y0 - 0.9, "○ mergulha (desceu %.2f m)" % (y0 - p.global_position.y))
	check(p.loco_anim == "Mergulho", "usa a animacao de mergulho")
	check(game.underwater.visible, "tela fica azulada com a camera na agua")
	check(p.breath < Player.BREATH_MAX - 2.0 and game.breath_holder.visible, "folego gasta e a barra aparece (%.1f)" % p.breath)
	c.move = Vector2.ZERO
	await wait(0.6)
	var y1 := p.global_position.y
	await wait(0.8)
	check(absf(p.global_position.y - y1) < 0.1 and p.diving, "sem apertar nada fica na mesma fundura")
	c.press("cross")
	await wait(2.5)
	c.release("cross")
	await wait(0.6)
	check(not p.diving and absf(p.global_position.y - y0) < 0.2, "✕ sobe ate a superficie (y=%.2f)" % p.global_position.y)
	await wait(3.0)
	check(p.breath >= Player.BREATH_MAX - 0.01, "folego volta na superficie")
	# sem folego
	c.press("circle")
	await wait(1.5)
	c.release("circle")
	p.breath = 0.2
	var hp0 := p.hp
	await wait(2.0)
	check(p.hp < hp0 - 8.0, "sem folego perde vida (%.0f -> %.0f)" % [hp0, p.hp])
	c.press("cross")
	await wait(2.5)
	c.release("cross")
	# volta para a margem
	c.move = Vector2(0, 0.9)
	t = 0.0
	while p.state == Player.State.SWIM and t < 25.0:
		await wait(0.1)
		t += 0.1
	c.move = Vector2.ZERO  # correndo na beira d'agua a katana fica guardada
	# sai escalando a beirada e so depois saca a espada
	t = 0.0
	while not p.samurai.sword_in_hand and t < 5.0:
		await wait(0.1)
		t += 0.1
	await wait(0.3)
	await shot("5_saindo")
	check(p.state == Player.State.MOVE and p.samurai.sword_in_hand, "sai andando da agua com a katana na mao (x=%.1f y=%.2f)" % [p.global_position.x, p.global_position.y])
	check(not game.sinking and p.samurai.position.length() < 0.01, "modelo volta ao normal")
	print("swim_test: %d falhas" % fails.size())
	quit(1 if fails.size() > 0 else 0)
