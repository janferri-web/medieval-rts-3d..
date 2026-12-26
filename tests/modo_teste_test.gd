extends SceneTree
## Tela inicial, Modo Teste (dojo): botoes, luta contra cada personagem e pista
## de parkour. Uso: godot --headless --fixed-fps 60 -s res://tests/modo_teste_test.gd
## Com um argumento (pasta), roda com video e salva fotos.

var fails: Array[String] = []
var g: Game
var p: Player
var c: TouchControls
var shots := ""
var peak := 0.0


func check(ok: bool, msg: String) -> void:
	print(("ok    " if ok else "FALHA ") + msg)
	if not ok:
		fails.append(msg)


func _initialize() -> void:
	if not OS.get_cmdline_user_args().is_empty():
		shots = OS.get_cmdline_user_args()[0]
		RenderingServer.render_loop_enabled = false
	physics_frame.connect(func(): if is_instance_valid(p): peak = maxf(peak, p.global_position.y))
	run()


func frames(n: int) -> void:
	for i in n:
		await physics_frame


func shot(name: String) -> void:
	if shots == "":
		return
	RenderingServer.render_loop_enabled = true
	for i in 3:
		await RenderingServer.frame_post_draw
	root.get_texture().get_image().save_png("%s/%s.png" % [shots, name])
	RenderingServer.render_loop_enabled = false  # so desenha na hora da foto


func button(where: Node, id: String) -> Button:
	return where.find_child(id, true, false) as Button


func until(cond: Callable, limit: int) -> bool:
	for i in limit:
		if cond.call():
			return true
		await physics_frame
	return false


## Leva ao obstaculo, de frente, a `back` metros da face.
func at(name: String, back: float, x := 0.0) -> void:
	for b in ["cross", "circle"]:
		c.release(b)
	c.move = Vector2.ZERO
	p.revive()
	var f: Vector3 = g.course.spots[name]["front"]
	g._go(f + Vector3(x, 0, -back))
	await frames(30)
	peak = p.global_position.y


func run() -> void:
	check(ProjectSettings.get_setting("application/run/main_scene") == "res://scenes/inicio.tscn", "o jogo abre na tela inicial")
	change_scene_to_file("res://scenes/inicio.tscn")
	await frames(5)
	await shot("1_inicio")
	check(button(current_scene, "Jogar") != null, "tela inicial tem Jogar")
	var mid := button(current_scene, "Jogar").get_global_rect().get_center()
	var want := root.get_visible_rect().get_center()
	check(absf(mid.x - want.x) < 5.0 and absf(mid.y - want.y) < 160.0, "botoes no meio da tela (%s de %s)" % [mid, want])
	check(button(current_scene, "ModoTeste") == null, "o dojo saiu do menu")
	change_scene_to_file("res://scenes/dojo.tscn")  # segue no projeto, para os testes
	await until(func(): return current_scene is Game, 200)
	g = current_scene
	check(g.get("mode") == "teste", "Modo Teste abre o dojo")
	p = g.player
	c = g.controls
	await frames(60)
	await shot("2_dojo")
	check(p.is_on_floor(), "o samurai esta de pe no dojo")

	# --- painel
	button(g, "Testes").pressed.emit()
	await process_frame
	check(paused and g.panel.visible, "o botao Testes abre o painel e para a luta")
	await shot("3_painel")
	var bottom: float = 0.0
	for b: Button in g.panel.find_children("*", "Button", true, false):
		bottom = maxf(bottom, b.get_global_rect().end.y)
	check(bottom <= root.get_visible_rect().size.y, "o painel cabe na tela (%.0f)" % bottom)
	button(g, "Testes").pressed.emit()
	check(not paused, "fecha e volta")

	# --- cada personagem luta
	g.endless = true
	for style: String in Enemy.STYLES:
		if Enemy.STYLES[style].has("hidden"):
			continue
		g._toggle_panel()
		button(g.panel, "Luta_" + style).pressed.emit()
		await frames(5)
		var e: Enemy = g.enemies[0] if g.enemies.size() == 1 else null
		check(e != null and e.style == style and not paused, "luta: " + Enemy.STYLES[style]["name"])
		if e == null:
			continue
		var hit := [0]
		var count := func(_r): hit[0] += 1
		p.hurt.connect(count)
		await until(func(): return hit[0] > 0, 60 * 25)
		p.hurt.disconnect(count)
		check(hit[0] > 0, "   vem ate o jogador e ataca")
		if style == "conselheiro":
			await shot("4_luta")
	g.foe_fights = false
	g.fight("dama")
	var calm := true
	for i in 300:
		await physics_frame
		calm = calm and g.enemies[0].state != Enemy.State.ATTACK and g.enemies[0].state != Enemy.State.BLINK
	check(calm, "com 'inimigo ataca: nao', ele nao ataca")
	g.foe_fights = true
	g.many = true
	g.fight("ronin")
	check(g.enemies.size() == 2, "juntar varios: dois ao mesmo tempo")
	g.many = false

	# --- caiu na luta: volta com o mesmo adversario
	g.endless = false
	g.fight("conselheiro")
	await frames(10)
	p.take_hit(g.enemies[0], 999.0, true)
	check(p.is_dead(), "sem vida infinita, da para cair")
	await frames(60 * 4)
	check(not p.is_dead() and g.enemies.size() == 1 and g.enemies[0].style == "conselheiro" and g.enemies[0].hp > 500.0, "volta para outra tentativa")

	# --- parkour
	g.go_parkour()
	await frames(20)
	check(g.enemies.is_empty() and p.global_position.z > 9.0, "vai para a pista, sem inimigos")
	await frames(20)
	await shot("5_pista")
	for t: Array in [["muro_baixo", 0.9, 0], ["muro_2m", 2.2, 1], ["laje", 3.2, 2], ["muro_3m", 3.4, 2], ["degrau", 2.4, 1]]:
		await at(t[0], 1.0 if t[2] else 2.5)
		c.move = Vector2(0, -1)
		if t[2] == 0:
			await until(func(): return p.state == Player.State.VAULT, 120)
			check(p.state == Player.State.VAULT or p.global_position.z > g.course.spots[t[0]]["front"].z, "%s: passa por cima" % t[0])
			continue
		c.move = Vector2.ZERO
		if t[2] == 2:  # segura para o pulo mais alto
			c.press("cross")
			await frames(30)
			c.release("cross")
		else:
			c.press("cross")
			await frames(5)
			c.release("cross")
		await until(func(): return p.state == Player.State.AIR, 40)
		c.move = Vector2(0, -1)
		var on := func(): return p.is_on_floor() and p.global_position.y > t[1] - 0.1
		var hung := await until(func(): return p.state in [Player.State.HANG, Player.State.CLIMB] or on.call(), 120)
		if t[0] == "laje":
			await frames(10)
			await shot("6_laje")
		c.move = Vector2.ZERO
		if p.state == Player.State.HANG:
			await frames(30)
			c.press("cross")
			await frames(5)
			c.release("cross")
		await until(func(): return p.state == Player.State.MOVE and on.call(), 400)
		check(hung and p.global_position.y > t[1] - 0.15, "%s: sobe (%.2f m)" % [t[0], p.global_position.y])
	# salto entre plataformas, correndo
	for gap: Array in [["salto_a", "salto_b"], ["salto_b", "salto_c"]]:
		await at(gap[0], -0.6)
		p.global_position.y = 2.25
		await frames(10)
		c.move = Vector2(0, -1)
		var edge: float = g.course.spots[gap[0]]["front"].z + 2.75
		await until(func(): return p.global_position.z > edge, 180)
		c.press("cross")
		await frames(4)
		c.release("cross")
		var landed := await until(func(): return p.global_position.z > g.course.spots[gap[1]]["front"].z and p.global_position.z < g.course.spots[gap[1]]["front"].z + 3.0 and p.global_position.y > 2.1 and p.is_on_floor(), 200)
		check(landed, "salta de %s para %s (z %.1f, y %.1f)" % [gap[0], gap[1], p.global_position.z, p.global_position.y])
	c.move = Vector2.ZERO

	# --- piscina: entra andando, nada, mergulha e sai pela rampa
	g._toggle_panel()
	button(g.panel, "Ir_Piscina").pressed.emit()
	await frames(20)
	check(p.global_position.z > 39.5, "vai para a piscina")
	await shot("7_piscina")
	c.move = Vector2(0, -1)
	check(await until(func(): return p.state == Player.State.SWIM, 400), "descendo a rampa comeca a nadar")
	await frames(90)
	check(p.global_position.y < -1.2 and p.global_position.y > -1.8 and p.loco_anim == "Swim_Fwd", "nada na superficie (y %.2f)" % p.global_position.y)
	await shot("8_nadando")
	c.move = Vector2.ZERO
	c.press("circle")
	await frames(150)
	c.release("circle")
	check(p.diving and p.global_position.y < -3.5 and g.breath_holder.visible, "mergulha ate o fundo (y %.2f, folego %.0f)" % [p.global_position.y, p.breath])
	c.move = Vector2(0, -0.6)
	await frames(30)
	await shot("9_mergulho")
	c.move = Vector2.ZERO
	c.press("cross")
	await frames(200)
	c.release("cross")
	check(not p.diving, "volta para a superficie")
	c.move = Vector2(0, 1)
	await until(func(): return p.state == Player.State.MOVE and p.global_position.y > -0.1, 900)
	check(not p.samurai.sword_in_hand, "sai da agua com a espada ainda guardada")
	c.move = Vector2.ZERO
	await frames(90)
	check(p.state == Player.State.MOVE and p.global_position.y > -0.1 and p.samurai.sword_in_hand, "sai pela rampa com a katana na mao (z %.1f)" % p.global_position.z)
	# do trampolim para a agua: sem dano
	g._go(Vector3(7.0, 3.2, 49.2))
	await frames(20)
	check(p.global_position.y > 3.0, "de pe no trampolim")
	p.hp = Player.MAX_HP
	c.move = Vector2(1, 0)
	check(await until(func(): return p.state == Player.State.SWIM, 200) and p.hp == Player.MAX_HP, "pula do trampolim na agua sem se machucar")
	c.move = Vector2.ZERO
	await frames(60)
	g._toggle_panel()
	button(g.panel, "Ir_AreaDeLuta").pressed.emit()
	await frames(80)
	check(p.state == Player.State.MOVE and p.samurai.sword_in_hand, "sai da agua pelo painel")
	# --- espada guardada no parkour; ataque puxa na hora
	c.press("cross")
	await frames(6)
	c.release("cross")
	await until(func(): return p.state == Player.State.AIR, 30)
	await frames(12)
	check(not p.samurai.sword_in_hand, "no pulo (sem inimigo perto) a espada vai para a bainha")
	await until(func(): return p.state == Player.State.MOVE, 120)
	check(not p.samurai.sword_in_hand, "cai com ela ainda guardada")
	c.press("square")
	await frames(3)
	c.release("square")
	check(p.state == Player.State.ATTACK and p.samurai.sword_in_hand, "atacar puxa a espada na hora")
	await frames(90)
	g.foe_fights = false
	g.fight("ronin")
	await frames(20)
	c.press("cross")
	await frames(6)
	c.release("cross")
	await until(func(): return p.state == Player.State.AIR, 30)
	await frames(12)
	check(p.samurai.sword_in_hand, "com inimigo perto, pula de espada na mao")
	g.clear_foes()
	await frames(90)
	await at("muro_baixo", 3.4)
	await frames(70)
	c.move = Vector2(0, -1)
	var early := await until(func(): return not p.samurai.sword_in_hand and p.state == Player.State.MOVE, 120)
	check(early, "correndo para o muro, guarda antes de saltar")
	await until(func(): return p.state == Player.State.VAULT, 60)
	check(p.state == Player.State.VAULT and not p.samurai.sword_in_hand, "salta o muro com ela guardada")
	c.move = Vector2.ZERO

	# --- sair
	g._toggle_panel()
	for b: Button in g.panel.find_children("*", "Button", true, false):
		if b.text == "Tela inicial":
			b.pressed.emit()
	await frames(5)
	check(not paused and button(current_scene, "Jogar") != null, "volta para a tela inicial")
	button(current_scene, "Jogar").pressed.emit()
	var end := Time.get_ticks_msec() + 90000  # tempo de verdade: os arquivos vem em segundo plano
	while (Loading.on or not current_scene is Game) and Time.get_ticks_msec() < end:
		await process_frame
	check(current_scene is Game and current_scene.valley != null, "Jogar abre o mapa sombrio")
	check(current_scene.course == null and current_scene.find_children("*", "ParkourCourse", true, false).is_empty(), "mapa sombrio sem os obstaculos de teste")
	print("== %d falha(s)" % fails.size())
	for f in fails:
		print("  - ", f)
	quit(1 if not fails.is_empty() else 0)
