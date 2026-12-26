extends SceneTree
## Estilos de luta, comeco de maos vazias, machado, arco a pe e o que fica salvo.
## Uso: godot --headless --fixed-fps 60 -s res://tests/estilos_test.gd

var game: Game
var p: Player
var fails := 0
var landed: Array = []


func check(c: bool, msg: String) -> void:
	print(("ok    " if c else "FALHA ") + msg)
	if not c:
		fails += 1


func _initialize() -> void:
	SaveGame.path = "user://teste_estilos.json"
	game = load("res://tests/arena/arena.gd").new()
	game.mode = "arena"
	root.add_child(game)
	run()


func wait(t: float) -> void:
	await create_timer(t, true, true).timeout


func place(face := 0.0) -> void:
	p.global_position = Vector3(0, 0.05, 0)
	p.velocity = Vector3.ZERO
	p.facing = face
	p._enter(Player.State.MOVE)
	p.loco_anim = ""
	p.controls.move = Vector2.ZERO
	p.controls.held.clear()
	p.buffered = ""
	p.trail.emitting = false
	landed.clear()
	await wait(0.25)


func calm(style: String, pos: Vector3) -> Enemy:
	var e := game.spawn_enemy(style, pos)
	e.block_chance = 0.0
	e.dodge_chance = 0.0
	e.cooldown = 999.0
	e.data = e.data.duplicate()
	e.data["attacks"] = []
	e.facing = PI
	e.hp = 9999.0
	e.max_hp = 9999.0
	return e


func chain(buttons: Array) -> void:
	for b: String in buttons:
		p.press(b)
		var n := p.attack_serial
		for i in 90:
			await physics_frame
			if p.attack_serial != n:
				break
	for i in 150:
		await physics_frame
		if p.state != Player.State.ATTACK:
			break


func run() -> void:
	await wait(0.4)
	p = game.player
	p.attack_landed.connect(func(t: Node, k: float): landed.append([p.attack_id, k, t]))
	# --- comeco da aventura
	Game.fresh()
	p.wield(Arms.wielded)
	await wait(0.2)
	check(Arms.owned == [Arms.BOKKEN, Arms.BOW] and Arms.wielded == "" and Styles.learned == [Styles.BASIC], "comeca com a espada de madeira e o arco guardados, sem saber usar")
	check(p.stance() == "maos" and not p.wield(Arms.BOKKEN) and not p.wield(Arms.BOW) and Arms.wielded == "", "sem a licao nao equipa")
	check(not p.samurai.sheath.visible and not p.samurai.sword.visible, "sem katana, sem bainha")
	game._update_throw_ui()
	check(not game.controls.shown("swap") and not game.controls.shown("wind") and not game.controls.shown("cyclone"), "botoes do que nao sabe ficam escondidos")
	check(p.idle_anim() == "Idle", "parado sem inimigo: a vontade")
	var e := calm("ashigaru" if Enemy.STYLES.has("ashigaru") else Enemy.STYLES.keys()[0], Vector3(0, 0.05, 1.3))
	e.wake()
	await wait(0.6)
	check(p.idle_anim() == "Guarda" and p.loco_anim == "Guarda", "com inimigo perto: em guarda")
	# --- cada estilo: os golpes saem e acertam
	for st: String in Styles.ORDER:
		Styles.learn(st)
		Styles.style = st
		for combo: Array in [["square"], ["square", "square", "square", "square"], ["triangle"], ["square", "triangle"]]:
			await place()
			e.global_position = Vector3(0, 0.05, 1.25)
			e._set_state(Enemy.State.IDLE)
			e.lying = false
			var t0 := Time.get_ticks_msec()
			await chain(combo)
			var names := landed.map(func(x: Array) -> String: return x[0])
			var n := p.combo_count
			check(landed.size() >= combo.size() - 1 and landed.size() > 0, "%s %s: %d acertos %s (%.2f m)" % [st, combo, landed.size(), names, p.global_position.distance_to(e.global_position)])
	# segurar □ (combos longos)
	for st: Array in [["boxe", 4], ["capoeira", 3], ["ninja", 2]]:
		Styles.style = st[0]
		await place()
		e.global_position = Vector3(0, 0.05, 1.2)
		e._set_state(Enemy.State.IDLE)
		p.controls.held["square"] = true
		await chain(["square"])
		p.controls.held.clear()
		check(landed.size() >= st[1], "%s segurando □: %d acertos %s" % [st[0], landed.size(), p.attack_id])
	# correndo
	for st: String in Styles.ORDER:
		Styles.style = st
		await place()
		e.global_position = Vector3(0, 0.05, 3.0)
		e._set_state(Enemy.State.IDLE)
		p._start_attack(p.opening("run"))
		for i in 80:
			await physics_frame
		check(landed.size() >= 1, "%s correndo: %s acerta a 3 m (%d)" % [st, p.attack_id, landed.size()])
	# pelas costas
	Styles.style = "ninja"
	await place()
	e.global_position = Vector3(0, 0.05, 1.2)
	e._set_state(Enemy.State.IDLE)
	e.facing = 0.0
	p._start_attack("nin_2")
	for i in 30:
		await physics_frame
	check(landed.size() == 1 and landed[0][1] > 0.9, "ninja pelas costas: dano maior %s" % [landed.map(func(x: Array) -> float: return x[1])])
	e.facing = PI
	# defesa e aparo
	Styles.style = "boxe"
	await place()
	e.global_position = Vector3(0, 0.05, 1.2)
	p._start_block()
	for i in 18:
		await physics_frame
	check(p.take_hit(e, 10.0, false) == "parried", "boxe: apara ainda aos 0,3 s")
	Styles.style = Styles.BASIC
	await place()
	p._start_block()
	p.controls.held["circle"] = true
	for i in 30:
		await physics_frame
	check(p.take_hit(e, 10.0, false) == "blocked" and p.samurai.anim.assigned_animation == "Defesa", "maos vazias: segura o golpe com os bracos")
	# no ar
	await place()
	e.global_position = Vector3(0, 0.05, 1.6)
	p._start_jump()
	for i in 10:
		await physics_frame
	p.press("square")
	for i in 60:
		await physics_frame
	check(landed.size() >= 1 and landed[0][0] == "ar_voadora" and p.state != Player.State.AIR, "no ar □: voadora %s" % [landed.size()])
	# --- espada depois da licao
	Styles.learn("espada")
	check(p.wield(Arms.BOKKEN) and p.stance() == "lamina" and p.samurai.katana.get_parent() == p.samurai.hand_slot, "depois da licao, empunha a espada de madeira")
	for id: String in ["bokken", "espada_curta", "montante", "nodachi", "naginata", "adaga", "sabre", "ninjato", "kama", "sai", "tanto_lua", "crepusculo"]:
		Arms.give(id)
		p.wield(id)
		await place()
		e.global_position = Vector3(0, 0.05, 1.2)
		e._set_state(Enemy.State.IDLE)
		await chain(["square", "square", "square"])
		check(landed.size() == 3, "%s: 3 cortes, %d acertos, forca %.2f" % [id, landed.size(), landed[0][1] if landed else 0.0])
	p.press("triangle")
	await wait(0.05)
	check(p.state == Player.State.ATTACK, "sem a licao de energia, △ ataca na hora")
	await wait(1.0)
	# --- machado
	Arms.give("machado_guerra")
	check(not p.wield("machado_guerra"), "machado pede a licao dele")
	Styles.learn("machado")
	check(p.wield("machado_guerra") and p.stance() == "machado" and p.idle_anim() == "M_Parado", "com a licao, postura de machado")
	for c: Array in [[["square", "square", "square"], 3], [["triangle"], 1], [["triangle", "triangle"], 1], [["square", "triangle"], 2]]:
		await place()
		e.global_position = Vector3(0, 0.05, 1.25)
		e._set_state(Enemy.State.IDLE)
		var t0 := game.get_tree().get_frame()
		await chain(c[0])
		check(landed.size() >= c[1], "machado %s: %d acertos %s" % [c[0], landed.size(), landed.map(func(x: Array) -> String: return "%s %.2f" % [x[0], x[1]])])
	await place()
	e.global_position = Vector3(0, 0.05, 3.6)
	e._set_state(Enemy.State.IDLE)
	p._start_attack("mac_salto")
	for i in 110:
		await physics_frame
	check(landed.size() == 1, "machado correndo: salto acerta a 3,6 m (parou a %.2f m)" % p.global_position.distance_to(e.global_position))
	await place()
	e.global_position = Vector3(0, 0.05, 1.3)
	e._set_state(Enemy.State.IDLE)
	p.controls.held["square"] = true
	await chain(["square"])
	p.controls.held.clear()
	check(landed.size() >= 3, "machado segurando □: %d acertos" % landed.size())
	# --- arco
	Styles.learn("arco")
	check(p.wield(Arms.BOW) and p.stance() == "arco" and p.foot_bow.bow.get_parent() == p.foot_bow._slot, "arco na mao esquerda")
	await place()
	e.global_position = Vector3(0, 0.05, 6.0)
	e._set_state(Enemy.State.IDLE)
	p.cam_basis = Basis(Vector3.UP, PI)
	var had := Arms.arrows
	p.controls.held["square"] = true
	p.press("square")
	await wait(1.0)
	check(p.state == Player.State.AIM and p.foot_bow.pull > 0.95 and p.lock_target == e, "segurando □ puxa a corda e mira")
	check(p.forward().dot(Vector3(0, 0, 1)) > 0.95 and p.samurai.anim.current_animation == "A_Puxa", "de frente para o alvo, corda puxada (%s)" % p.samurai.anim.current_animation)
	var x0 := p.global_position.x
	p.controls.move = Vector2(1, 0)
	await wait(0.8)
	check(p.state == Player.State.AIM and absf(p.global_position.x - x0) > 0.7 and p.samurai.anim.current_animation in ["A_Esquerda", "A_Direita"] and p.lock_target == e, "anda de lado sem parar de mirar (%.2f m, %s)" % [p.global_position.x - x0, p.samurai.anim.current_animation])
	p.controls.move = Vector2.ZERO
	p.controls.held.clear()
	await wait(0.8)
	check(Arms.arrows == had - 1 and landed.size() == 1 and p.state == Player.State.MOVE, "soltou: a flecha acerta a 6 m (%d)" % landed.size())
	p.controls.move = Vector2(1, 0)
	await wait(0.1)
	p.press("circle")
	await wait(0.15)
	check(p.state == Player.State.DODGE and p.samurai.anim.current_animation == "A_Mergulho", "esquiva com o arco: mergulho")
	p.controls.move = Vector2.ZERO
	await wait(1.0)
	Arms.arrows = 0
	p.press("square")
	await wait(0.2)
	check(p.state == Player.State.ATTACK and p.attack_id == "rua_1", "sem flechas: soco")
	await wait(0.8)
	# --- trocar
	Arms.arrows = 9
	p.wield(Arms.BOKKEN)
	var seen: Array = []
	for i in 3:
		p.press("swap")
		await wait(0.1)
		seen.append(Arms.wielded)
	check(seen == [Arms.BOW, "", Arms.BOKKEN], "botao de trocar: arco, maos, espada %s" % [seen])
	check(game.controls.shown("swap"), "botao de trocar aparece")
	# --- salvar
	Styles.style = "boxe"
	Arms.wielded = "machado_guerra"
	Arms.blade = "machado_guerra"
	var d := {"styles": Styles.pack(), "arms": Arms.owned, "wielded": Arms.wielded, "blade": Arms.blade, "bow": Arms.bow, "arrows": 9, "map": "abrigo", "pos": [0, 0, 0]}
	var kept := Arms.owned.duplicate()
	SaveGame.write(d)
	Game.fresh()
	check(SaveGame.restore() and Arms.owned == kept and Arms.wielded == "machado_guerra" and Arms.arrows == 9 and Styles.style == "boxe" and Styles.knows("machado") and not Styles.knows("vento"), "o jogo salvo guarda armas, flechas, estilos e licoes")
	SaveGame.write({"arms": ["katana"], "wielded": "katana", "map": "", "pos": [0, 0, 0]})
	check(SaveGame.restore() and Styles.knows("vento") and Arms.wielded == "katana", "jogo salvo antigo continua sabendo tudo")
	DirAccess.remove_absolute(SaveGame.path)
	DirAccess.remove_absolute(SaveGame.path + ".antes")
	print("%d falhas" % fails)
	quit(1 if fails else 0)
