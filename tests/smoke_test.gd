extends SceneTree
## Teste automatizado: joga o jogo sem tela e verifica as mecanicas principais.
## Rodar: godot --headless -s res://tests/smoke_test.gd

var main
var fails := 0
var Game: Node


func _init() -> void:
	_run.call_deferred()


func check(cond: bool, msg: String) -> void:
	if cond:
		print("  OK   ", msg)
	else:
		fails += 1
		print("  FAIL ", msg)


func frames(n: int) -> void:
	for i in n:
		await physics_frame


func press(action: String, hold := 3) -> void:
	Input.action_press(action)
	await frames(hold)
	Input.action_release(action)
	await frames(1)


func nearest(kind: String) -> Node:
	var best = null
	var bd := 1e9
	for e in get_nodes_in_group("enemies"):
		if e.kind == kind and not e.dead:
			var d: float = e.global_position.distance_to(main.player.global_position)
			if d < bd:
				bd = d
				best = e
	return best


func _run() -> void:
	Game = root.get_node_or_null("Game")
	if Game == null:
		print("autoload Game ausente")
		quit(2)
		return
	main = load("res://scenes/main.tscn").instantiate()
	root.add_child(main)
	await frames(30)
	var p = main.player
	print("== Inicio")
	check(main.level.spawns.size() >= 15, "mapa tem %d inimigos" % main.level.spawns.size())
	check(main.level.bonfires.size() == 2, "2 fogueiras")
	check(get_nodes_in_group("enemies").size() == main.level.spawns.size(), "inimigos criados")
	var nav_polys: int = main.level.nav.navigation_mesh.get_polygon_count()
	check(nav_polys > 50, "malha de navegacao com %d poligonos" % nav_polys)
	main.start_game()
	await frames(10)
	check(p.input_enabled, "jogo iniciado")

	print("== Movimento")
	var start: Vector3 = p.global_position
	Input.action_press("move_forward")
	await frames(60)
	Input.action_release("move_forward")
	check(p.global_position.distance_to(start) > 3.0, "andou %.1f m" % p.global_position.distance_to(start))
	check(p.is_on_floor(), "esta no chao")
	await press("jump")
	await frames(6)
	check(p.global_position.y > 0.5, "pulou (y=%.2f)" % p.global_position.y)
	await frames(60)
	check(p.is_on_floor(), "aterrissou")
	var st0: float = p.stamina
	await press("dodge", 2)
	await frames(3)
	check(p.state == p.S.DODGE, "esquiva iniciada")
	check(p.stamina < st0, "esquiva gastou estamina")
	await frames(40)
	# Correr: segurar esquiva.
	Input.action_press("move_forward")
	Input.action_press("dodge")
	await frames(40)
	check(p._sprinting, "correndo (segurar esquiva)")
	Input.action_release("dodge")
	Input.action_release("move_forward")
	await frames(30)

	print("== Combate contra esqueleto")
	var e = nearest("minion")
	# Leva o jogador ate perto do esqueleto mais proximo que nao esta dormindo.
	for cand in get_nodes_in_group("enemies"):
		if cand.kind == "minion" and not cand.dormant:
			e = cand
			break
	p.global_position = e.global_position + Vector3(0, 0, 2.2)
	p.facing = PI
	await frames(5)
	var hp0: float = e.hp
	var souls0: int = Game.souls
	for i in 12:
		await press("attack", 2)
		await frames(14)
		if e.dead:
			break
	check(e.hp < hp0 or e.dead, "esqueleto levou dano (%.0f -> %.0f)" % [hp0, e.hp])
	for i in 20:
		if e.dead:
			break
		p.global_position = e.global_position + (p.global_position - e.global_position).normalized() * 2.0
		p.facing = atan2(e.global_position.x - p.global_position.x, e.global_position.z - p.global_position.z)
		await press("attack", 2)
		await frames(20)
	check(e.dead, "esqueleto derrotado")
	check(Game.souls > souls0, "ganhou almas (%d)" % Game.souls)

	print("== Skills e ferramentas")
	p.fp = 60.0
	p.hp = Game.max_hp()
	var w = nearest("warrior")
	p.global_position = w.global_position + Vector3(0, 0, 2.5)
	p.facing = PI
	await frames(3)
	var whp: float = w.hp
	await press("skill1")
	await frames(70)
	check(p.fp < 60.0, "Giro gastou FP")
	p.global_position = w.global_position + Vector3(0, 0, 2.5)
	await press("skill2")
	await frames(80)
	check(w.hp < whp or w.dead, "skills causaram dano no guerreiro (%.0f -> %.0f)" % [whp, w.hp])
	await press("lock")
	check(p.lock_target != null, "trava no alvo")
	await press("lock")
	# Ferramentas em area segura (longe dos inimigos).
	p.global_position = main.level.player_start
	await frames(40)
	var k0: int = p.knives
	await press("tool1")
	await frames(50)
	check(p.knives == k0 - 1, "arremessou faca")
	var b0: int = p.bombs
	await press("tool2")
	await frames(90)
	check(p.bombs == b0 - 1, "arremessou bomba")
	p.hp = 30.0
	var f0: int = p.flasks
	await press("heal")
	await frames(80)
	check(p.flasks == f0 - 1 and p.hp > 30.0, "bebeu Estus (hp=%.0f)" % p.hp)

	print("== Bloqueio e dano recebido")
	p.hp = Game.max_hp()
	p.stamina = Game.max_stamina()
	Input.action_press("block")
	await frames(30)
	check(p.state == p.S.BLOCK, "bloqueando")
	var hpb: float = p.hp
	p.take_hit(20.0, p.global_position + p.forward() * 2.0, 20.0, null, "melee")
	check(p.hp > hpb - 5.0, "bloqueio reduziu dano")
	Input.action_release("block")
	await frames(10)
	p.take_hit(20.0, p.global_position + p.forward() * 2.0, 20.0, null, "melee")
	check(p.hp < hpb - 5.0, "sem bloqueio levou dano")
	await frames(40)

	print("== Morte e renascer")
	var souls_before: int = Game.souls
	p.take_hit(9999.0, p.global_position + p.forward(), 99.0, null, "melee")
	check(p.dead, "jogador morreu")
	check(Game.souls == 0 and main.bloodstain != null, "almas ficaram no local")
	await frames(300)
	check(not p.dead and p.hp == Game.max_hp(), "renasceu na fogueira")
	p.global_position = main.bloodstain.global_position if main.bloodstain else p.global_position
	await frames(5)
	check(Game.souls == souls_before, "recuperou almas (%d)" % Game.souls)

	print("== Fogueira e subir de nivel")
	var bf: Vector3 = main.level.bonfires[0].pos
	p.global_position = bf + Vector3(0, 0, 2.0)
	await frames(5)
	Game.add_souls(5000)
	await press("interact")
	await frames(10)
	check(p.is_resting() and main.hud.menu.visible, "descansando na fogueira")
	var vig: int = Game.vigor
	main.hud._lvl("vigor")
	check(Game.vigor == vig + 1, "subiu Vigor")
	main.hud.close_rest_menu()
	await frames(60)
	check(not p.is_resting(), "levantou")

	print("== Chefe")
	var boss = main.boss
	check(boss != null, "chefe existe")
	p.global_position = main.level.gate_pos + Vector3(0, 0, -4.0)
	await frames(10)
	check(main.boss_active and boss.active, "luta do chefe comecou")
	check(main.level.gate_body.collision_layer == 1, "portao de nevoa fechou")
	await frames(200)
	boss.take_hit(boss.max_hp * 0.55, p.global_position, 10.0, p, "melee")
	await frames(5)
	check(boss.phase == 2, "chefe entrou na fase 2")
	p.hp = 9999.0
	await frames(400)
	print("     chefe estado=%d hp=%.0f, jogador hp=%.0f" % [boss.state, boss.hp, p.hp])
	boss.take_hit(9999.0, p.global_position, 10.0, p, "melee")
	await frames(10)
	check(main.boss_defeated, "chefe derrotado")
	check(main.level.gate_body.collision_layer == 0, "portao abriu")
	await frames(200)

	print("== Resultado: %d falha(s)" % fails)
	quit(1 if fails > 0 else 0)
