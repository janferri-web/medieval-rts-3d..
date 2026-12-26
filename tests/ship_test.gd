extends SceneTree
## Navio afundado (R2): entradas livres, o segredo e o Machado do Leao.
## Uso: godot --headless --fixed-fps 60 -s res://tests/ship_test.gd
var game: Game
var p: Player
var v: Abrigo
var fails := 0

func check(c: bool, msg: String) -> void:
	print(("ok    " if c else "FALHA ") + msg)
	if not c:
		fails += 1

func _initialize() -> void:
	Game.map = "abrigo"
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	run()

func frames(n: int) -> void:
	for i in n:
		await physics_frame

func put(q: Vector3) -> void:
	p.global_position = q + Vector3.UP * 0.2
	p.velocity = Vector3.ZERO
	p._enter(Player.State.MOVE)
	p.controls.move = Vector2.ZERO
	await frames(15)

func go(x: float, z: float) -> bool:
	var limit := 90 + int(Vector2(x - p.global_position.x, z - p.global_position.z).length() / 3.0 * 60.0)
	for i in limit:
		var to := Vector2(x - p.global_position.x, z - p.global_position.z)
		if to.length() < 0.7:
			p.controls.move = Vector2.ZERO
			return true
		game.rig.yaw = atan2(to.x, to.y) + PI
		p.controls.move = Vector2(0, -1)
		await physics_frame
	p.controls.move = Vector2.ZERO
	print("   parou em ", p.global_position, " indo para ", Vector2(x, z))
	return false

func route(pts: Array) -> bool:
	for q: Vector2 in pts:
		if not await go(q.x, q.y):
			return false
	return true

func ground_at(q: Vector2) -> Vector3:
	return Vector3(q.x, v.ground(q.x, q.y), q.y)

func hold(b: String, n: int) -> void:
	p.controls.held[b] = true
	await frames(n)
	p.controls.held.erase(b)

func fits(q: Vector3, r: float) -> bool:
	var a := PhysicsShapeQueryParameters3D.new()
	var s := SphereShape3D.new()
	s.radius = r
	a.shape = s
	a.transform.origin = q
	for h: Dictionary in root.world_3d.direct_space_state.intersect_shape(a, 4):
		if h["collider"] != p:
			print("   bate em ", h["collider"], " em ", q)
			return false
	return true

func under(q: Vector3) -> void:
	p.global_position = q
	p.velocity = Vector3.ZERO
	p._start_swim()
	p.diving = true
	await frames(5)

func axe() -> Loot:
	for l in game.loots:
		if l.look == "unica" and not l.taken:
			return l
	return null

func sees(a: Vector3, b: Vector3) -> bool:
	var q := PhysicsRayQueryParameters3D.create(a, b, 1, [p.get_rid()])
	return root.world_3d.direct_space_state.intersect_ray(q).is_empty()

func run() -> void:
	await frames(5)
	p = game.player
	v = game.valley as Abrigo
	await frames(20)
	var at: Transform3D = v.built["navio"]
	var ok := true
	for i in 9:  # rombo -> porao -> escotilha
		var t := i / 8.0
		var q := Vector3(3.2, 1.65, 0).lerp(Vector3(0.45, 1.65, -0.6), minf(t * 2.0, 1.0)).lerp(Vector3(0.4, 1.7, -4.1), maxf(t * 2.0 - 1.0, 0.0))
		ok = fits(at * q, 0.75) and ok
	check(ok, "faixa de 1,5 m do rombo ate a escotilha")
	ok = true
	for y: float in [1.6, 2.4, 3.2]:
		ok = fits(at * Vector3(0.2, y, -4.1), 0.75) and ok
	check(ok, "descida da escotilha livre")
	var l := axe()
	check(l != null and not l.mark.parts[0].visible, "um machado no navio, sem contorno de longe")
	var a := l.global_position
	var blade := l.global_transform * Vector3(-0.1, 0.45, 0) + Vector3.UP * 0.05
	check(not sees(at * Vector3(1.7, 1.7, 0.5), blade), "do rombo, a caixa esconde a lamina")
	check(sees(at * Vector3(0.1, 1.5, -4.6), blade), "voltando do bau, a lamina aparece")
	# do outro lado da caixa nao se pega
	await under(at * Vector3(-0.6, 0.75, -0.75))
	await frames(5)
	check(game.near_loot != l, "atraves da caixa nao pega")
	# entra nadando e pega
	await under(at * Vector3(5.0, 0.3, 0.0))
	var inn := at * Vector3(0.6, 0, -0.4)
	var near := at * Vector3(0.4, 0, -3.0)
	check(await route([Vector2(inn.x, inn.z), Vector2(near.x, near.z)]), "nada do rombo ate atras da caixa")
	await frames(10)
	check(game.near_loot == l and game.controls.use_visible and l.mark.parts[0].visible, "botao de pegar aparece (%.1f m)" % p.global_position.distance_to(a))
	game.open_loot()
	game.open_loot()
	await frames(5)
	check(Arms.owned == [Arms.KATANA, Arms.BOW, Arms.LANCE, Arms.LION_AXE] and l.taken and not l.visible, "guardado uma vez so, mesmo tocando duas")
	check(Arms.wielded == Arms.KATANA and p.is_swimming() and p.samurai.katana == p.samurai.sword, "segue nadando com a katana")
	game.sound.creak_t = 0.0
	await frames(4)
	check(game.sound.creak_t > 10.0, "a madeira range perto do navio")
	var out := at * Vector3(0.2, 0, -4.1)
	check(await go(out.x, out.z), "vai ate a escotilha")
	await hold("cross", 700)  # o navio esta a 13 m
	check(p.global_position.y > -1.7, "sobe pela escotilha (%.2f)" % p.global_position.y)
	# inventario
	await put(ground_at(Vector2(20, -6)))
	await frames(int(Player.SHEATH_KEEP * 60) + 20)  # saiu da agua: a espada volta a mao
	game._toggle_inventory()
	var inv := game.inv_panel
	check(inv.slots[Arms.LION_AXE].visible and inv.picked == Arms.KATANA, "aparece no inventario")
	inv.pick(Arms.LION_AXE)
	check(inv.name_l.text == "Machado do Leão" and inv.act.text == "Empunhar", "ficha do machado")
	inv._act()
	check(inv.act.text == "Guardar" and p.samurai.katana == p.samurai.gear[Arms.LION_AXE] and p.samurai.sword.get_parent() == p.samurai.hip_slot, "empunha; a katana vai para a bainha")
	game._toggle_inventory()
	# mesma janela de golpe e mesmo alcance da katana
	var tip := p.samurai.blade_tip()
	p.wield(Arms.KATANA)
	check(tip.distance_to(p.samurai.blade_tip()) < 0.01, "mesmo alcance da katana")
	p.wield(Arms.LION_AXE)
	p.ammo["kunai_classica"] = 3
	p.equip("kunai_classica")
	check(p.samurai.gear[Arms.LION_AXE].get_parent() == p.samurai.hip_slot, "com a kunai na mao, o machado fica no cinto")
	p.unequip()
	check(p.samurai.gear[Arms.LION_AXE].get_parent() == p.samurai.hand_slot, "e volta para a mao")
	await frames(60)
	p.press("square")
	await frames(12)
	check(p.state in [Player.State.ATTACK, Player.State.RECOVER], "golpeia com ele (estado %d, pausa %s, %s)" % [p.state, paused, p.samurai.anim.current_animation])
	await frames(60)
	# outro mapa e volta: continua com ele, e o navio fica vazio
	game.queue_free()
	await frames(3)
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	await frames(10)
	p = game.player
	check(axe() == null and Arms.wielded == Arms.LION_AXE and p.samurai.katana == p.samurai.gear[Arms.LION_AXE], "ao voltar ao mapa, segue com ele e nao ha outro")
	Game.fresh()
	Game.map = "abrigo"
	game.queue_free()
	await frames(3)
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	await frames(10)
	check(axe() != null and Arms.owned == [Arms.BOKKEN, Arms.BOW] and Arms.wielded == Arms.HANDS and game.player.samurai.arm == Arms.HANDS, "partida nova: o segredo volta")
	print("%d falhas" % fails)
	quit(1 if fails else 0)
