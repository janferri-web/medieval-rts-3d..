extends SceneTree
## Testa as armas de arremesso: equipar na mao, arremessar, cravar no inimigo,
## ricochete na defesa, parede, shuriken gigante atravessando, municao e inventario.
## Uso: godot --headless -s res://tests/throw_test.gd

var game: Game
var p: Player
var fails: Array[String] = []


func check(c: bool, msg: String) -> void:
	print(("ok    " if c else "FALHA ") + msg)
	if not c:
		fails.append(msg)


func _initialize() -> void:
	game = load("res://tests/arena/arena.gd").new()
	game.mode = "arena"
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
	await wait(0.3)


func calm(style: String, pos: Vector3) -> Enemy:
	var e := game.spawn_enemy(style, pos)
	e.block_chance = 0.0
	e.dodge_chance = 0.0
	e.cooldown = 999.0
	e.data = e.data.duplicate()
	e.data["attacks"] = []
	e.facing = PI
	return e


func throw_and_wait(t := 1.0) -> void:
	p.press("throw")
	await wait(t)


func run() -> void:
	await wait(0.5)
	p = game.player
	check(p.equipped == "" and p.samurai.held_item == null, "comeca sem arma de arremesso")
	check(p.ammo["kunai_pequena"] == 12 and p.ammo["shuriken_gigante"] == 3, "municao cheia no inicio")

	# --- equipar / desequipar
	p.equip("kunai_classica")
	await wait(0.1)
	var item := p.samurai.held_item
	check(item != null and item.visible and item.get_parent() == p.samurai.hand_slot, "kunai equipada aparece na mao direita")
	check(p.samurai.katana.get_parent() == p.samurai.hip_slot, "com a kunai na mao a katana vai para a bainha")
	var hand := p.samurai.skeleton.get_bone_global_pose(p.samurai.skeleton.find_bone("RightHand"))
	var hand_g := p.samurai.skeleton.global_transform * hand.origin
	check(item.global_position.distance_to(hand_g) < 0.2, "kunai fica junto da mao (%.2f m)" % item.global_position.distance_to(hand_g))
	# □ guarda a kunai e ataca com a katana; ✦ pega a kunai de novo
	p.press("square")
	await wait(0.15)
	check(p.state == Player.State.ATTACK and p.samurai.katana.get_parent() == p.samurai.hand_slot and not item.visible, "□ com kunai na mao: volta a katana e ataca")
	await wait(1.0)
	p.press("throw")
	await wait(0.1)
	check(p.throw_mode and item.visible and p.samurai.katana.get_parent() == p.samurai.hip_slot, "✦ guarda a katana e pega a kunai")
	await wait(1.0)
	p.unequip()
	await wait(0.1)
	check(p.samurai.held_item == null and p.samurai.katana.get_parent() == p.samurai.hand_slot, "desequipar tira da mao e a katana volta")
	p.press("throw")
	await wait(0.2)
	check(p.state != Player.State.THROW, "sem nada equipado o botao nao arremessa")

	# --- kunai crava no inimigo
	await place(Vector3(0, 0, -2), 0.0)
	var e := calm("ronin", Vector3(0, 0, 2.5))
	await wait(0.4)
	p.equip("kunai_classica")
	var hp0 := e.hp
	p.press("throw")
	await wait(0.15)
	check(p.state == Player.State.THROW and p.samurai.anim.current_animation == "OverhandThrow", "kunai: arremesso por cima do ombro (%s)" % p.samurai.anim.current_animation)
	await wait(0.8)
	check(p.ammo["kunai_classica"] == 6, "gasta 1 kunai por arremesso (%d)" % p.ammo["kunai_classica"])
	check(e.hp < hp0, "kunai acerta o inimigo (%.0f -> %.0f)" % [hp0, e.hp])
	var th: Thrown = p.thrown.back()
	check(is_instance_valid(th) and th.state == "preso" and th.where == "inimigo" and e.is_ancestor_of(th), "kunai fica cravada no inimigo")
	await wait(1.6)
	check(not is_instance_valid(th), "kunai cravada some depois de um tempo")

	# --- shuriken: arremesso rapido
	p.equip("shuriken_4")
	e.state = Enemy.State.IDLE
	await place(Vector3(0, 0, -2), 0.0)
	hp0 = e.hp
	p.press("throw")
	await wait(0.1)
	check(p.samurai.anim.current_animation == "OverhandThrow" and p.samurai.anim.get_playing_speed() > 1.7, "shuriken: arremesso mais rapido")
	await wait(0.6)
	check(e.hp < hp0 and p.ammo["shuriken_4"] == 14, "shuriken acerta (%.0f -> %.0f)" % [hp0, e.hp])

	# --- leque de 3
	p.equip("shuriken_8")
	await place(Vector3(0, 0, -2), 0.0)
	var n0 := p.thrown.size()
	await throw_and_wait(0.6)
	check(p.thrown.size() - n0 == 3 and p.ammo["shuriken_8"] == 15, "shuriken 8 pontas sai em leque de 3")

	# --- defesa: ricocheteia
	e.state = Enemy.State.BLOCK
	e.state_time = 0.0
	e.facing = PI
	var blocked := []
	p.attack_blocked.connect(func(t): blocked.append(t))
	p.equip("kunai_pequena")
	await place(Vector3(0, 0, -2), 0.0)
	e.state = Enemy.State.BLOCK
	e.state_time = 0.0
	hp0 = e.hp
	p.press("throw")
	for i in 30:
		await wait(0.03)
		e.state_time = 0.0
	check(blocked.size() >= 1 and e.hp == hp0, "inimigo defendendo rebate a kunai")
	await wait(0.5)
	e.state = Enemy.State.IDLE

	# --- parede: crava sem dano
	e.global_position = Vector3(0, 0, -4)  # atras: a mira nao pega
	await place(Vector3(0, 0, 0), 0.0)
	p.equip("kunai_classica")
	await throw_and_wait(1.4)
	th = p.thrown.back()
	check(is_instance_valid(th) and th.state == "preso" and th.where == "parede", "kunai crava na parede (%s)" % (th.where if is_instance_valid(th) else "?"))

	# --- gigante atravessa 2 inimigos e derruba
	e.global_position = Vector3(0, 0, 1.5)
	e.facing = PI
	var e2 := calm("ashigaru", Vector3(0.1, 0, 3.2))
	await place(Vector3(0, 0, -1), 0.0)
	await wait(0.3)
	p.equip("shuriken_gigante")
	var h1 := e.hp
	var h2 := e2.hp
	await throw_and_wait(1.2)
	check(e.hp < h1 and e2.hp < h2, "shuriken gigante atravessa e acerta os dois")
	check(e2.state == Enemy.State.DOWN or e2.state == Enemy.State.DEAD, "shuriken gigante derruba")

	# --- municao acaba
	p.ammo["shuriken_gigante"] = 0
	await wait(0.1)
	check(not p.samurai.held_item.visible, "sem municao a mao fica vazia")
	p.state = Player.State.MOVE
	p.press("throw")
	await wait(0.2)
	check(p.state != Player.State.THROW, "sem municao nao arremessa")
	p.revive()
	check(p.ammo["shuriken_gigante"] == 3, "municao recarrega ao voltar")

	# --- inventario
	game._toggle_inventory()
	await wait(0.1)
	check(game.inv_panel.visible and root.get_tree().paused, "inventario abre e pausa o jogo")
	game._on_inventory_pick("kunai_pequena")
	check(p.equipped == "kunai_pequena", "equipa pelo inventario")
	game._on_inventory_pick("kunai_pequena")
	check(p.equipped == "", "tocar de novo desequipa")
	var inv: Inventory = game.inv_panel
	check(root.disable_3d and inv.slots.size() == 6, "mapa nao e desenhado; 6 itens")
	(inv.slots["shuriken_8"] as Button).pressed.emit()
	check(inv.picked == "shuriken_8" and p.equipped == "", "tocar no item so mostra")
	inv.act.pressed.emit()
	check(p.equipped == "shuriken_8" and inv.model.held_id == "shuriken_8" and inv.act.text == "Guardar", "botao equipa, e o samurai da tela segura")
	inv.act.pressed.emit()
	check(p.equipped == "" and inv.model.sword_in_hand, "botao guarda")
	(inv.slots["remedio"] as Button).pressed.emit()
	p._set_hp(Player.MAX_HP)
	inv.refresh()
	check(inv.act.disabled, "vida cheia: nao gasta erva")
	p._set_hp(40.0)
	game.remedies = 2
	inv.refresh()
	inv.act.pressed.emit()
	check(p.hp == 85.0 and game.remedies == 1, "usa a erva pelo inventario")
	for t in ["golpes", "ajustes", "itens"]:
		inv.show_tab(t)
		check(inv.pages[t].visible and inv.pages.values().filter(func(x): return x.visible).size() == 1, "aba " + t)
	inv.find_child("Fechar", true, false).pressed.emit()
	await wait(0.1)
	check(not root.disable_3d and not game.inv_panel.visible and not root.get_tree().paused, "inventario fecha e o jogo volta")
	check(not game.controls.throw_visible, "botao de arremesso some sem nada equipado")
	p.equip("shuriken_4")
	await wait(0.1)
	check(game.controls.throw_visible and game.controls.throw_count == p.ammo["shuriken_4"], "botao de arremesso mostra a quantidade")

	print("throw_test: %d falhas" % fails.size())
	for f in fails:
		print("  - " + f)
	quit(1 if fails.size() > 0 else 0)
