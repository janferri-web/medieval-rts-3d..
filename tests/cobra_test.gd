extends SceneTree
## Invocacao da Sucuri: botao, gesto, custo, chegada, ataques, as duas skills,
## quem ela poupa, a partida e o quanto pesa por quadro.
## Uso: godot --headless --fixed-fps 60 -s res://tests/cobra_test.gd -- [chamar|golpes|abraco|rolo|vila]
## (sem argumento roda tudo)

const O := Vector3(100, 0.1, 0)  # campo aberto ao lado da arena

var game: Game
var p: Player
var fails := 0


func check(ok: bool, msg: String, more: Variant = "") -> void:
	print("%s %s %s" % ["ok    " if ok else "FALHA", msg, more])
	if not ok:
		fails += 1


static func gone(w: WeakRef) -> bool:
	return w.get_ref() == null


func steps(n: int) -> void:
	for i in n:
		await physics_frame


func until(f: Callable, n: int) -> bool:
	for i in n:
		if f.call():
			return true
		await physics_frame
	return false


func _initialize() -> void:
	SaveGame.path = "user://teste_cobra.json"
	Diary.path = "user://teste_andamento_cobra.txt"
	run()


func field() -> void:
	game = load("res://tests/arena/arena.gd").new()
	game.mode = "arena"
	root.add_child(game)
	await steps(10)
	p = game.player
	for e in game.enemies.duplicate():
		e.queue_free()
	var sb := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	cs.shape = BoxShape3D.new()
	cs.shape.size = Vector3(90, 2, 90)
	sb.add_child(cs)
	sb.position = Vector3(O.x, -1, O.z)
	game.add_child(sb)
	await steps(3)
	await reset()


func reset() -> void:
	if is_instance_valid(game.invocador.cobra):
		game.invocador.cobra.free()
	game.invocador.cobra = null
	game.invocador.rest = 0.0
	for e in game.enemies.duplicate():
		if is_instance_valid(e):
			game.targets.erase(e)
			e.free()
	game.enemies.clear()
	p.global_position = O + Vector3(0, 0, 8)
	p.facing = PI
	p.velocity = Vector3.ZERO
	p.hp = p.max_hp if p.get("max_hp") != null else p.hp
	p.essence = Player.ESSENCE_MAX
	await until(func(): return p.state == Player.State.MOVE and p.is_on_floor(), 200)


func foe(style: String, at: Vector3, hp := 900.0) -> Enemy:
	var e := game.spawn_enemy(style, O + at)
	e.block_chance = 0.0
	e.dodge_chance = 0.0
	e.cooldown = 999.0
	e.max_hp = hp
	e.hp = hp
	return e


func call_snake(skills := {}, combo := ["bote"]) -> Cobra:
	p.press("summon")
	await until(func(): return is_instance_valid(game.invocador.cobra), 200)
	var c := game.invocador.cobra
	if c:
		c.data = c.data.duplicate()
		c.data["skills"] = skills
		c.data["combo"] = combo
	return c


func run() -> void:
	var part := OS.get_cmdline_user_args()[0] if OS.get_cmdline_user_args().size() > 0 else ""
	if part != "vila":
		await field()
	for k: String in ["chamar", "golpes", "abraco", "rolo", "vila"]:
		if part in ["", k]:
			if k == "vila" and game:
				game.free()
			print("--- " + k)
			await call(k)
	print("cobra_test: %d falhas" % fails)
	quit(1 if fails else 0)


func chamar() -> void:
	var c := game.controls
	await steps(3)
	check(c.shown("summon") and c.button_at(c.button_pos("summon")) == "summon", "botao da invocacao existe e responde ao toque")
	var clear := true
	for b: String in c.BUTTONS:
		if b != "summon" and c.button_pos(b).distance_to(c.button_pos("summon")) < 85.0:
			clear = false
	var vp := c.get_viewport_rect().size
	var at := c.button_pos("summon")
	check(clear and at.x + 40 < vp.x and at.y + 40 < vp.y, "nao encosta em outro botao e cabe na tela", at)
	# gesto interrompido: nada gasto
	p.press("summon")
	await until(func(): return p.state == Player.State.PICKUP, 60)
	check(p.state == Player.State.PICKUP, "ele se abaixa para tocar o chao")
	p.controls.move = Vector2(1, 0)
	p.press("circle")
	await steps(90)
	p.controls.move = Vector2.ZERO
	check(game.invocador.cobra == null and game.invocador.rest == 0.0 and p.essence > 99.0, "gesto interrompido nao gasta nada")
	await reset()
	p.essence = 20.0
	p.press("summon")
	await steps(60)
	check(game.invocador.cobra == null and p.state == Player.State.MOVE, "sem Essencia nao invoca")
	p.essence = 100.0
	var s := await call_snake()
	check(s != null and p.essence < 45.0 and game.invocador.rest > 40.0, "invocou: gastou Essencia e comecou a recarga", int(p.essence))
	if s == null:
		return
	check(_flat(s.hole - p.global_position) > 3.0, "ela sai do chao longe dos pes dele")
	await until(func(): return s.mode != Cobra.Mode.SURGE, 400)
	check(s.mode == Cobra.Mode.FOLLOW, "saiu da terra e, sem inimigos, acompanha o samurai")
	await steps(150)
	var low := INF
	for q in s.rig.body:
		low = minf(low, q.y)
	check(low > -0.2, "o corpo inteiro saiu do buraco", snappedf(low, 0.01))
	var long := 0.0
	var gap := 0.0
	for i in s.rig.count - 1:
		var d := s.rig.body[i].distance_to(s.rig.body[i + 1])
		long += d
		gap = maxf(gap, d)
	check(long > 5.5 and gap < s.rig.gap * 1.5, "corpo comprido e sem se esticar", "%.1f m" % long)
	p.global_position = O + Vector3(-14, 0, -4)
	await until(func(): return _flat(s.global_position - p.global_position) < 8.0, 400)
	check(_flat(s.global_position - p.global_position) < 8.0, "vai atras dele")
	p.press("summon")
	await steps(30)
	check(game.invocador.cobra == s and get_nodes(Cobra) == 1, "nao invoca duas ao mesmo tempo")
	s.life = 0.05
	await until(gone.bind(weakref(s)), 500)
	check(not is_instance_valid(s) and get_nodes(CobraRig) == 0, "o tempo acaba: volta para a terra e some")
	await steps(90)
	check(get_nodes(Terra) == 0, "o chao se fecha")
	# paredes em volta: sem espaco
	await reset()
	var box: Array[Node] = []
	for d: Vector3 in [Vector3(2, 0, 0), Vector3(-2, 0, 0), Vector3(0, 0, 2), Vector3(0, 0, -2)]:
		var w := StaticBody3D.new()
		var cs := CollisionShape3D.new()
		cs.shape = BoxShape3D.new()
		cs.shape.size = Vector3(0.3 if d.x != 0.0 else 4.0, 4, 0.3 if d.z != 0.0 else 4.0)
		w.add_child(cs)
		w.position = p.global_position + d + Vector3.UP * 2
		game.add_child(w)
		box.append(w)
	await steps(3)
	p.press("summon")
	await steps(90)
	check(game.invocador.cobra == null and p.essence > 99.0, "dentro de um comodo apertado nao invoca nem gasta")
	for w in box:
		w.free()


func get_nodes(kind: Variant) -> int:
	return game.find_children("*", "", true, false).filter(func(n: Node) -> bool: return is_instance_of(n, kind)).size()


static func _flat(v: Vector3) -> float:
	return Vector2(v.x, v.z).length()


func golpes() -> void:
	for blow: String in ["bote", "marreta"]:
		await reset()
		var e := foe("ashigaru", Vector3(-3, 0, -5))
		var e2 := foe("ronin", Vector3(-4.6, 0, -5.6))
		var s := await call_snake({}, [blow])
		await until(func(): return s.dealt > 0.0 and int(s.used.get(blow, 0)) > 0 and not s.fighting(), 900)
		check(int(s.used.get(blow, 0)) > 0 and minf(e.hp, e2.hp) < 900.0, blow + " acerta", "%d de dano" % s.dealt)
	# quem nao esta lutando fica em paz
	await reset()
	var calm := foe("ashigaru", Vector3(-3, 0, -5))
	calm.mind = Enemy.Mind.GUARD
	var spar := foe("ronin", Vector3(3, 0, -5))
	spar.sparring = true
	var hero := p.hp
	var s := await call_snake()
	await steps(420)
	check(calm.hp == 900.0 and spar.hp == 900.0 and s.used.is_empty(), "nao ataca quem nao percebeu nem quem treina")
	check(p.hp == hero, "nunca machuca o samurai")
	# cauda: o inimigo chega por tras
	calm.free()
	spar.free()
	game.targets.clear()
	game.enemies.clear()
	var pv := s.rig.body[s.rig.tail_pivot + 6]
	var back := s.rig.sides[s.rig.tail_pivot]
	var e := foe("ashigaru", pv + back * 2.2 - O)
	e.global_position.y = 0.1
	await until(func(): return int(s.used.get("cauda", 0)) > 0 and s.mode != Cobra.Mode.TAIL, 400)
	check(int(s.used.get("cauda", 0)) > 0 and e.hp < 900.0, "varre com a cauda quem chega por tras", int(900.0 - e.hp))


func abraco() -> void:
	await reset()
	var e := foe("ronin", Vector3(-3, 0, -5))
	var s := await call_snake({"abraco": 8.0})
	s.ready_at["abraco"] = 0.0
	await until(func(): return s.held, 900)
	check(s.held and e.state == Enemy.State.CYCLONE, "agarra o inimigo comum")
	var top := 0.0
	var turns := 0.0
	var last := s.angle
	while is_instance_valid(s) and s.held:
		await physics_frame
		top = maxf(top, e.global_position.y)
		turns += absf(s.angle - last)
		last = s.angle
	check(turns / TAU >= 1.0, "da mais de uma volta nele", snappedf(turns / TAU, 0.01))
	check(top > 0.25, "ergue do chao", snappedf(top, 0.01))
	check(900.0 - e.hp >= 120.0, "aperta ate estalar", "%d de dano" % (900.0 - e.hp))
	await until(func(): return e.state in [Enemy.State.DOWN, Enemy.State.DEAD, Enemy.State.IDLE, Enemy.State.CHASE], 300)
	check(e.global_position.y < 0.6 and is_zero_approx(e.samurai.rotation.x), "solta e ele cai no chao, inteiro", e.global_position.y)
	# fraco: morre no meio e ela nao trava
	await reset()
	var w := foe("ashigaru", Vector3(-3, 0, -5), 25.0)
	s = await call_snake({"abraco": 8.0})
	s.ready_at["abraco"] = 0.0
	await until(func(): return w.is_dead(), 900)
	await until(func(): return not s.fighting(), 300)
	check(w.is_dead() and not s.fighting() and not s.held, "se ele morre no aperto, ela solta e segue")
	# chefe
	await reset()
	var b := foe("general", Vector3(-3, 0, -5))
	s = await call_snake({"abraco": 8.0})
	s.ready_at["abraco"] = 0.0
	await until(func(): return s.mode == Cobra.Mode.CRUSH and s.step == 2, 900)
	check(not s.held and b.state == Enemy.State.STAGGER and b.global_position.y < 0.4, "chefe: prende tonto, sem erguer")
	await until(func(): return s.mode != Cobra.Mode.CRUSH, 400)
	check(900.0 - b.hp >= 100.0, "chefe tambem sofre", "%d de dano" % (900.0 - b.hp))
	# interrompida no meio: a presa nao fica pendurada
	await reset()
	e = foe("ronin", Vector3(-3, 0, -5))
	s = await call_snake({"abraco": 8.0})
	s.ready_at["abraco"] = 0.0
	await until(func(): return s.held and s.step == 2, 900)
	s.queue_free()
	await steps(150)
	check(is_instance_valid(e) and e.state != Enemy.State.CYCLONE and e.global_position.y < 0.6, "se ela some de repente, a presa cai")


func rolo() -> void:
	await reset()
	var es: Array[Enemy] = []
	for i in 5:
		es.append(foe(["ashigaru", "ronin", "carnical"][i % 3], Vector3(-4 + i * 1.8, 0, -5 - (i % 2) * 1.5)))
	var s := await call_snake({"rolo": 12.0})
	s.ready_at["rolo"] = 0.0
	await until(func(): return s.mode == Cobra.Mode.ROLL, 900)
	var flying := 0
	var widest := 0.0
	while s.mode == Cobra.Mode.ROLL:
		await physics_frame
		widest = maxf(widest, s.ring)
		flying = maxi(flying, es.filter(func(e: Enemy) -> bool: return e.global_position.y > 0.6).size())
	var hurt := es.filter(func(e: Enemy) -> bool: return e.hp < 900.0).size()
	check(hurt >= 4 and flying >= 2, "atropela o grupo e joga para o alto", "%d feridos, %d no ar, roda de %.1f m" % [hurt, flying, widest])
	check(not is_instance_valid(s.whirl), "o anel de vento some")
	check(p.hp > 0, "samurai inteiro")
	# quanto custa por quadro
	s.free()
	game.invocador.cobra = null
	var c := Cobra.new()
	c.kind = "sucuri"
	c.player = p
	c.position = O + Vector3(0, 0, -3)
	game.add_child(c)
	await until(func(): return c.mode != Cobra.Mode.SURGE, 400)
	var t0 := Time.get_ticks_usec()
	for i in 600:
		c.rig.advance(0.0166)
	print("       corpo: %.3f ms por quadro neste computador" % ((Time.get_ticks_usec() - t0) / 600000.0))
	t0 = Time.get_ticks_usec()
	for i in 600:
		c._physics_process(0.0166)
	var ms := (Time.get_ticks_usec() - t0) / 600000.0
	check(ms < 3.0, "tudo junto", "%.3f ms por quadro neste computador" % ms)
	c.free()


func vila() -> void:
	Game.fresh()
	Game.map = "abrigo"
	Game.day = 5
	Game.hour = 11.0
	Loading.open(self)
	change_scene_to_file("res://scenes/main.tscn")
	await steps(3)
	var limit := Time.get_ticks_msec() + 90000  # tempo de verdade: os arquivos vem em segundo plano
	while (Loading.on or not current_scene is Game) and Time.get_ticks_msec() < limit:
		await process_frame
	game = current_scene as Game
	p = game.player
	await steps(20)
	var spots := {"praca": Vector2(0, -28), "chegada": Vector2(p.global_position.x, p.global_position.z), "rua do poente": Vector2(-24, -27.5), "mercado": Vector2(22, -16), "orla": Vector2(-8, -3)}
	for n: String in spots:
		var at: Vector2 = spots[n]
		p.global_position = Vector3(at.x, game.valley.ground(at.x, at.y) + 0.2, at.y)
		await steps(40)
		game.invocador.rest = 0.0
		p.essence = 100.0
		var s := await call_snake({"abraco": 8.0, "rolo": 12.0}, ["bote", "bote", "marreta"])
		check(s != null, n + ": ha espaco para invocar")
		if s == null:
			continue
		await until(func(): return s.mode != Cobra.Mode.SURGE, 400)
		var f := p.forward() if n != "orla" else Vector3.LEFT
		for i in 3:
			var q := p.global_position + f.rotated(Vector3.UP, (i - 1) * 0.5) * 6.0
			q.y = Ground.y(p, q, q.y) + 0.1
			var e := game.spawn_enemy(["ashigaru", "ronin", "carnical"][i], q)
			e.cooldown = 999.0
		await until(func(): return s.dealt > 150.0, 1500)
		check(s.dealt > 150.0, n + ": luta na vila", "%d de dano, golpes %s" % [s.dealt, s.used])
		var under := 0.0
		for i in s.rig.count:
			var y := game.valley.ground(s.rig.body[i].x, s.rig.body[i].z)
			under = maxf(under, y - s.rig.body[i].y - s.rig.radius(i))
		check(under < 1.0, n + ": o corpo acompanha a ladeira", snappedf(under, 0.01))
		if n == "orla":  # caiu no rio: volta para perto dele, no cais
			await until(func(): return s.mode == Cobra.Mode.FOLLOW and absf(s.global_position.y - p.global_position.y) < 1.5, 900)
			check(absf(s.global_position.y - p.global_position.y) < 1.5, n + ": volta para junto dele", s.global_position)
		s.dismiss()
		await until(gone.bind(weakref(s)), 900)
		check(not is_instance_valid(s), n + ": vai embora")
	# nadando
	game.invocador.rest = 0.0
	p.essence = 100.0
	p.global_position = Vector3(-8, 0.0, 0)
	await steps(60)
	p.press("summon")
	await steps(90)
	check(p.state == Player.State.SWIM and game.invocador.cobra == null and p.essence > 99.0, "nadando nao invoca nem gasta")
	# torneio: sem ajuda de fora
	if game.show == null:
		check(false, "a vila tem torneio")
		return
	p.global_position = Vector3(0, game.valley.ground(0, -28) + 0.2, -28)
	await steps(60)
	game.invocador.rest = 0.0
	p.essence = 100.0
	game.show.kind = "duelo"
	p.press("summon")
	await steps(90)
	check(game.invocador.cobra == null and p.essence > 99.0 and not game.controls.summon_visible, "no torneio nao se invoca e o botao some")
	game.show.kind = ""
