extends SceneTree
## Luta montada: trocar de arma, cortes dos dois lados, estocada, carga, arco nos
## dois lados e correndo, atropelar, vida e morte do cavalo.
## Uso: godot --headless --fixed-fps 60 -s res://tests/luta_cavalo_test.gd

var ok := 0
var bad := 0
var game: Game
var p: Player
var h: Horse
var f: MountedFight


func check(what: String, good: bool, more := "") -> void:
	if good:
		ok += 1
	else:
		bad += 1
	print("  %s %s %s" % ["ok  " if good else "FALHOU", what, more])


func steps(n: int) -> void:
	for i in n:
		await physics_frame


func until(c: Callable, most := 600) -> bool:
	for i in most:
		if c.call():
			return true
		await physics_frame
	return false


func hold(b: String, on: bool) -> void:
	if on:
		game.controls.press(b)
	else:
		game.controls.release(b)


func tap(b: String, n := 3) -> void:
	hold(b, true)
	await steps(n)
	hold(b, false)


func foe(style: String, x: float, z: float, still := true) -> Enemy:
	game.clear_foes()
	await steps(2)
	var q := h.global_transform * Vector3(x, 0, z)
	var e := game.spawn_enemy(style, game.field.at(q.x - game.field.global_position.x, q.z - game.field.global_position.z) + Vector3.UP * 0.05)
	if still:
		e.data = e.data.duplicate()
		e.data["attacks"] = []
		e.data["speed"] = 0.0
		e.block_chance = 0.0
		e.dodge_chance = 0.0
	await until(func(): return e.state != Enemy.State.SPAWN, 200)
	return e


func ride(kind: String) -> void:
	game.go_field(kind)
	await steps(10)
	h = game.herd[0]
	p.global_position = h.global_transform * Vector3(1.1, 0.3, 0.2)
	await steps(20)
	game._on_button("use")
	await until(func(): return p.state == Player.State.RIDE)
	f = p.riding.fight
	h.place(game.field.at(0, -30), PI * 0.5)
	game.rig.yaw = h.facing + PI
	await steps(20)


func _initialize() -> void:
	await process_frame
	game = load("res://scripts/arena/test_mode.gd").new()
	root.add_child(game)
	await steps(20)
	p = game.player
	seed(5)
	await ride("guerra")
	check("alvos no campo", game.marks.size() == 20 and game.targets.size() >= 20)
	check("botoes de luta montada", game.controls.arm == "espada" and not game.controls.shown("wind") and not game.controls.shown("circle"))
	check("armas presas no cavalo", f.lance.get_parent() == h.gear() and f.bow.get_parent() == h.gear() and f.held == "")
	await tap("triangle")
	await steps(40)
	check("tira a espada", f.held == "espada" and p.samurai.sword_in_hand)
	await tap("triangle")
	await steps(60)
	check("troca para a lanca", f.held == "lanca" and not p.samurai.sword_in_hand and f.lance.get_parent() == p.samurai.hand_slot)
	await tap("triangle")
	await steps(60)
	check("troca para o arco", f.held == "arco" and f.lance.get_parent() == h.gear())
	await tap("triangle")
	await steps(60)
	check("volta para a espada", f.held == "espada" and f.bow.get_parent() == h.gear())
	for s: float in [-1.0, 1.0]:
		var tag := " (direita)" if s < 0 else " (esquerda)"
		var e := await foe("ashigaru", s * 1.45, 0.9)
		var life := e.hp
		await tap("square")
		check("corte do lado certo" + tag, f.side == ("dir" if s < 0 else "esq"))
		await steps(50)
		check("corte acerta" + tag, e.hp < life, "%.0f -> %.0f" % [life, e.hp])
	# corte correndo: espera chegar no inimigo
	var hits := 0
	for i in 4:
		h.place(game.field.at(-20, -30), PI * 0.5)
		game.rig.yaw = h.facing + PI
		var e := await foe("ashigaru", 1.4 if i % 2 == 0 else -1.4, 26.0)
		var life := e.hp
		hold("cross", true)
		game.controls.move = Vector2(0, -1)
		await until(func(): return (h.global_transform.affine_inverse() * e.global_position).z < 6.5, 500)
		await tap("square")
		hold("cross", true)
		await steps(60)
		if e.hp < life:
			hits += 1
		else:
			print("    passou: lado ", f.side, " local ", h.global_transform.affine_inverse() * e.global_position, " v ", h.speed)
		hold("cross", false)
		game.controls.move = Vector2.ZERO
		f.spur = 0.0
		await until(func(): return h.speed < 0.2, 300)
	check("corte a galope", hits >= 3, "%d de 4" % hits)
	# lanca
	f.arm = "lanca"
	f._put_away()
	await steps(50)
	var e := await foe("ronin", -0.6, 2.6)
	var life := e.hp
	await tap("square")
	await steps(50)
	check("estocada acerta", e.hp < life, "%.0f -> %.0f" % [life, e.hp])
	h.place(game.field.at(-20, -30), PI * 0.5)
	game.rig.yaw = h.facing + PI
	e = await foe("carnical", -0.9, 30.0)
	life = e.hp
	hold("cross", true)
	game.controls.move = Vector2(0, -1)
	await steps(100)
	hold("cross", false)
	hold("square", true)  # o dedo sai do X para o quadrado
	var v := h.speed
	await steps(60)
	check("segue galopando com o dedo no quadrado", h.speed >= v - 0.5 and h.speed > 8.0, "%.1f" % h.speed)
	await until(func(): return e.hp < life or (h.global_transform.affine_inverse() * e.global_position).z < -2.0, 300)
	check("carga acerta forte", life - e.hp > 60.0, "dano %.0f a %.1f m/s" % [life - e.hp, h.speed])
	check("carga derruba", e.state in [Enemy.State.DOWN, Enemy.State.DEAD])
	hold("square", false)
	game.controls.move = Vector2.ZERO
	f.spur = 0.0
	await until(func(): return h.speed < 0.1, 300)
	check("para depois da carga", h.speed < 0.1 and f.act == "")
	# arco
	f.arm = "arco"
	f._put_away()
	await steps(60)
	for a: Array in [["frente", 0.05], ["esquerda", 1.3], ["direita", -1.3]]:
		var ang: float = a[1]
		h.place(game.field.at(0, -30), PI * 0.5)
		e = await foe("ronin", sin(ang) * 18.0, cos(ang) * 18.0)
		game.rig.yaw = h.facing + ang + PI
		await steps(5)
		life = e.hp
		hold("square", true)
		await steps(80)
		check("arco armado para a " + a[0], f.act == "mira" and f.pull > 0.95 and f.bow.arrow.visible and (f.bow_side < 0.0) == (a[0] == "direita"))
		var hand: Vector3 = (p.samurai.hand_slot if f.bow_side > 0.0 else f._slot_l).global_position
		check("mao na corda (" + a[0] + ")", hand.distance_to(f.bow.global_transform * f.bow.nock()) < 0.17, "%.2f m" % hand.distance_to(f.bow.global_transform * f.bow.nock()))
		hold("square", false)
		await steps(70)
		check("flecha acerta a " + a[0], e.hp < life, "%.0f -> %.0f" % [life, e.hp])
	# arco a galope, num inimigo de lado
	h.place(game.field.at(-30, -30), PI * 0.5)
	game.rig.yaw = h.facing + PI + 0.5
	e = await foe("ronin", 12.0, 45.0)
	life = e.hp
	hold("cross", true)
	game.controls.move = Vector2(0.479, -0.878)
	await steps(120)
	hold("cross", false)
	hold("square", true)
	await steps(66)
	v = h.speed
	hold("square", false)
	await steps(70)
	check("flecha acerta a galope", e.hp < life and v > 6.0, "%.0f -> %.0f a %.1f m/s" % [life, e.hp, v])
	var n := f.arrows
	await tap("square")
	await steps(90)
	check("toque curto tambem atira", f.arrows == n + 1)
	game.controls.move = Vector2.ZERO
	f.spur = 0.0
	await until(func(): return h.speed < 0.1, 300)
	# alvo de palha
	game.clear_foes()
	var mark: Node3D = game.marks[0]
	h.place(mark.global_position + mark.global_transform.basis.z * 12.0, mark.rotation.y + PI)
	h.global_position.y += 0.5
	game.rig.yaw = h.facing + PI
	await steps(20)
	n = mark.hits
	hold("square", true)
	await steps(75)
	hold("square", false)
	await steps(50)
	check("flecha crava no alvo de palha", mark.hits > n)
	# atropelar
	h.place(game.field.at(-20, -30), PI * 0.5)
	game.rig.yaw = h.facing + PI
	e = await foe("ashigaru", 0.1, 24.0)
	hold("cross", true)
	game.controls.move = Vector2(0, -1)
	check("atropela e derruba", await until(func(): return e.state == Enemy.State.DOWN, 400))
	hold("cross", false)
	game.controls.move = Vector2.ZERO
	f.spur = 0.0
	await until(func(): return h.speed < 0.1, 300)
	# vida do cavalo
	e = await foe("ashigaru", 0.0, 4.0, false)
	var hp0 := h.hp
	var p0 := p.hp
	check("inimigo a pe chega e fere", await until(func(): return h.hp < hp0, 1500))
	check("o cavalo leva mais que o samurai", hp0 - h.hp > p0 - p.hp, "cavalo %.1f, ele %.1f" % [hp0 - h.hp, p0 - p.hp])
	await steps(2)
	check("barra do cavalo aparece ferido", game.horse_holder.visible)
	game.clear_foes()
	f._take_out()
	await steps(30)
	hold("square", true)
	await steps(30)
	h.hurt(500.0, h.global_position + h.global_transform.basis.x * 2.0)
	hold("square", false)
	check("cavalo morre e derruba", h.dead and p.state == Player.State.DOWN and h.rider == null)
	await steps(200)
	check("samurai levanta com a espada", p.state == Player.State.MOVE and p.samurai.sword_in_hand and p.is_on_floor())
	check("armas somem com ele a pe", f.lance.get_parent() == null and f.bow.get_parent() == null and not f.quiver.visible and game.controls.arm == "")
	check("cavalo morto no chao", h.rig.down == 1.0 and absf(h.global_position.y - h.rig._floor(h.global_position + Vector3.UP * 0.2).y) < 0.15)
	check("nao da para montar o morto", not h.in_reach(h.global_position + Vector3.RIGHT))
	# descer com arma na mao, outro cavalo
	await ride("amaldicoado")
	f.arm = "lanca"
	await tap("square")
	await steps(80)
	check("botao de ataque ja tira a arma", f.held == "lanca")
	game._on_button("use")
	check("desce com a lanca guardada", await until(func(): return p.state == Player.State.MOVE) and f.lance.get_parent() == null)
	game._go(game.FIGHT_AT)
	await steps(5)
	check("dojo sem alvos do campo", game.targets.is_empty() and Enemy.hall.size.x == 16.0)
	print("%d ok, %d falhas" % [ok, bad])
	quit(1 if bad else 0)
