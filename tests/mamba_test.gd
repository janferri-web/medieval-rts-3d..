extends SceneTree
## Invocacao da Mamba-negra: troca de cobra no botao, picada, rajada, chuva de
## veneno, as doses de peconha, as pocas, quem ela poupa e a luta na vila.
## Uso: godot --headless --fixed-fps 60 -s res://tests/mamba_test.gd -- [troca|picada|rajada|chuva|vila]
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
	SaveGame.path = "user://teste_mamba.json"
	Diary.path = "user://teste_andamento_mamba.txt"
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


func call_snake(skills := {}) -> Mamba:
	game.invocador.chosen = "mamba"
	p.press("summon")
	await until(func(): return is_instance_valid(game.invocador.cobra), 200)
	var c := game.invocador.cobra as Mamba
	if c:  # so as skills pedidas; as outras nunca ficam prontas
		c.ready_at = {"rajada": 9999.0, "chuva": 9999.0}
		c.ready_at.merge(skills, true)
	return c


func run() -> void:
	var part := OS.get_cmdline_user_args()[0] if OS.get_cmdline_user_args().size() > 0 else ""
	if part != "vila":
		await field()
	for k: String in ["troca", "picada", "rajada", "chuva", "vila"]:
		if part in ["", k]:
			if k == "vila" and game:
				game.free()
			print("--- " + k)
			await call(k)
	print("mamba_test: %d falhas" % fails)
	quit(1 if fails else 0)


func finger(down: bool, at: Vector2) -> void:
	var t := InputEventScreenTouch.new()
	t.index = 3
	t.pressed = down
	t.position = at
	game.controls._input(t)


func troca() -> void:
	var c := game.controls
	var inv := game.invocador
	await steps(3)
	var at := c.button_pos("summon")
	check(inv.chosen == "sucuri" and c.summon_kinds == Invocador.known.size(), "comeca na Sucuri, com as outras para escolher")
	# segurar troca, sem invocar
	finger(true, at)
	for i in 60:
		await process_frame
	finger(false, at)
	await steps(40)
	check(inv.chosen == "mamba" and c.summon_kind == "mamba" and inv.cobra == null and p.essence > 99.0, "segurar o botao troca de cobra e nao gasta nada", inv.chosen)
	# toque curto invoca
	finger(true, at)
	await steps(4)
	check(p.state == Player.State.MOVE, "so invoca ao soltar o dedo")
	finger(false, at)
	await until(func(): return is_instance_valid(inv.cobra), 200)
	check(inv.cobra is Mamba and p.essence < 45.0, "toque curto invoca a escolhida")
	if inv.cobra == null:
		return
	inv.cycle()
	check(inv.chosen == "mamba", "com uma em campo nao troca")
	await until(func(): return inv.cobra.mode != Cobra.Mode.SURGE, 400)
	await steps(120)
	var s := inv.cobra
	var low := INF
	var gap := 0.0
	for i in s.rig.count:
		low = minf(low, s.rig.body[i].y)
		if i > 0:
			gap = maxf(gap, s.rig.body[i].distance_to(s.rig.body[i - 1]))
	check(low > -0.2 and gap < s.rig.gap * 1.5, "saiu inteira do buraco, sem se esticar")
	p.global_position = O + Vector3(-16, 0, -6)
	var t := 0
	while _flat(s.global_position - p.global_position) > 7.0 and t < 400:
		await physics_frame
		t += 1
	check(t < 150, "alcanca o samurai depressa", "%.1f s" % (t / 60.0))
	s.life = 0.05
	await until(gone.bind(weakref(s)), 500)
	check(not is_instance_valid(s) and get_nodes(CobraRig) == 0, "o tempo acaba: volta para a terra")
	inv.rest = 0.0
	inv.cycle()
	check(inv.chosen == "coral", "depois dela vem a Coral")
	inv.cycle()
	check(inv.chosen == "sucuri", "e volta para a primeira")


func get_nodes(kind: Variant) -> int:
	return game.find_children("*", "", true, false).filter(func(n: Node) -> bool: return is_instance_of(n, kind)).size()


static func _flat(v: Vector3) -> float:
	return Vector2(v.x, v.z).length()


func picada() -> void:
	await reset()
	var e := foe("ashigaru", Vector3(-3, 0, -5))
	var s := await call_snake()
	await until(func(): return s.mode == Cobra.Mode.JAB, 900)
	var t := 0
	var bites := 0
	var hp := e.hp
	while s.mode == Cobra.Mode.JAB and t < 300:
		await physics_frame
		t += 1
		if hp - e.hp > 10.0:
			bites += 1
		hp = e.hp
	check(bites >= 3 and t < 110, "tres mordidas emendadas", "%d em %.1f s" % [bites, t / 60.0])
	check(Peconha.of(e) != null and Peconha.of(e).dose >= 3, "cada mordida deixa uma dose", Peconha.of(e).dose if Peconha.of(e) else 0)
	await until(func(): return s.shocks > 0, 400)
	check(s.shocks > 0 and e.state == Enemy.State.STAGGER, "na quinta dose ele trava com o choque")
	check(s.venom > 30.0, "o veneno tira vida sozinho", int(s.venom))
	# o veneno passa
	s.free()
	game.invocador.cobra = null
	await steps(330)
	hp = e.hp
	await steps(60)
	check(Peconha.of(e) == null and e.hp == hp, "sem mordida nova o veneno passa")
	# mata sem deixar nada preso
	await reset()
	var w := foe("ashigaru", Vector3(-3, 0, -5), 30.0)
	s = await call_snake()
	await until(func(): return w.is_dead(), 900)
	await steps(10)
	check(w.is_dead() and Peconha.of(w) == null, "ele morre e o veneno some")
	# quem nao esta na luta
	await reset()
	var calm := foe("ashigaru", Vector3(-3, 0, -5))
	calm.mind = Enemy.Mind.GUARD
	var spar := foe("ronin", Vector3(3, 0, -5))
	spar.sparring = true
	var hero := p.hp
	s = await call_snake({"rajada": 0.0, "chuva": 0.0})
	await steps(360)
	check(calm.hp == 900.0 and spar.hp == 900.0 and s.used.is_empty() and p.hp == hero, "nao toca em quem nao esta lutando nem no samurai")


func rajada() -> void:
	await reset()
	var es: Array[Enemy] = []
	for i in 4:
		es.append(foe(["ashigaru", "ronin", "carnical", "general"][i], Vector3(-4 + i * 2.4, 0, -6 - (i % 2) * 2.0)))
	var s := await call_snake({"rajada": 0.0})
	await until(func(): return s.mode == Cobra.Mode.DASH, 900)
	var t := 0
	var top := 0.0
	var was := s.global_position
	while s.mode == Cobra.Mode.DASH and t < 600:
		await physics_frame
		t += 1
		top = maxf(top, _flat(s.global_position - was) * 60.0)
		was = s.global_position
	var hurt := es.filter(func(e: Enemy) -> bool: return e.hp < 900.0).size()
	check(hurt == 4, "atravessa todos, ate o chefe", "%d de 4 em %.1f s" % [hurt, t / 60.0])
	check(top > 18.0, "veloz de verdade", "%.0f m/s" % top)
	check(es.all(func(e: Enemy) -> bool: return Peconha.of(e) != null), "todos envenenados")
	check(p.hp > 0 and absf(s.global_position.y) < 1.0, "acaba no chao")
	# parede no caminho
	await reset()
	var e := foe("ashigaru", Vector3(0, 0, -7))
	var w := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	cs.shape = BoxShape3D.new()
	cs.shape.size = Vector3(16, 4, 0.5)
	w.add_child(cs)
	w.position = O + Vector3(0, 2, -8.6)
	game.add_child(w)
	s = await call_snake({"rajada": 0.0})
	s.chain = 3
	await until(func(): return s.mode == Cobra.Mode.DASH, 900)
	await until(func(): return s.mode != Cobra.Mode.DASH, 600)
	check(s.global_position.z > O.z - 8.6 and s.mode != Cobra.Mode.DASH and e.hp < 900.0, "com parede atras dele nao atravessa nem trava", snappedf(s.global_position.z, 0.1))
	w.free()


func chuva() -> void:
	await reset()
	var es: Array[Enemy] = []
	for i in 3:
		es.append(foe(["ashigaru", "ronin", "carnical"][i], Vector3(-3 + i * 3.0, 0, -7)))
	var s := await call_snake({"chuva": 0.0})
	await until(func(): return s.mode == Cobra.Mode.SPIT, 900)
	await until(func(): return s.mode != Cobra.Mode.SPIT, 400)
	await steps(20)
	check(es.all(func(e: Enemy) -> bool: return Peconha.of(e) != null and e.hp < 900.0), "acerta todos com veneno")
	check(Peconha.Poca.all.size() >= 3 and Peconha.Poca.all.size() <= Peconha.POOLS, "deixa pocas no chao", Peconha.Poca.all.size())
	# a poca continua mordendo sem ela
	var e := es[0]
	var pool: Node3D = Peconha.Poca.all[0]
	s.life = 0.0
	e.global_position = pool.global_position + Vector3.UP * 0.05
	var hp := e.hp
	await steps(70)
	check(e.hp < hp, "quem fica na poca continua perdendo vida", int(hp - e.hp))
	p.global_position = pool.global_position
	var hero := p.hp
	await steps(60)
	check(p.hp == hero, "a poca nao machuca o samurai")
	await steps(330)
	check(Peconha.Poca.all.is_empty() and get_nodes(Peconha.Gota) == 0, "as pocas secam")
	# peso por quadro
	await reset()
	for i in 5:
		foe("ashigaru", Vector3(-4 + i * 2, 0, -6))
	s = await call_snake({"rajada": 0.0, "chuva": 0.0})
	await until(func(): return s.mode != Cobra.Mode.SURGE, 400)
	var t0 := Time.get_ticks_usec()
	for i in 600:
		s._physics_process(0.0166)
	var ms := (Time.get_ticks_usec() - t0) / 600000.0
	check(ms < 3.0, "custo lutando", "%.3f ms por quadro neste computador" % ms)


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
		var s := await call_snake({"rajada": 1.0, "chuva": 5.0})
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
