extends SceneTree
## Invocacao da Cobra-coral: salto, ninhada (os filhotes lutam sozinhos e vao
## embora), roda, a toxina que paralisa, quem ela poupa e a luta na vila.
## Uso: godot --headless --fixed-fps 60 -s res://tests/coral_test.gd -- [salto|ninhada|roda|peso|alto|rio|vila]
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
	SaveGame.path = "user://teste_coral.json"
	Diary.path = "user://teste_andamento_coral.txt"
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


func call_snake(skills := {}) -> Coral:
	game.invocador.chosen = "coral"
	p.press("summon")
	await until(func(): return is_instance_valid(game.invocador.cobra), 200)
	var c := game.invocador.cobra as Coral
	if c:  # so as skills pedidas; as outras nunca ficam prontas
		c.ready_at = {"ninhada": 9999.0, "roda": 9999.0}
		c.ready_at.merge(skills, true)
	return c


func run() -> void:
	var part := OS.get_cmdline_user_args()[0] if OS.get_cmdline_user_args().size() > 0 else ""
	if part not in ["vila", "rio"]:
		await field()
	for k: String in ["salto", "ninhada", "roda", "peso", "alto", "rio", "vila"]:
		if part in ["", k]:
			if k in ["vila", "rio"] and game:
				game.free()
			print("--- " + k)
			await call(k)
	print("coral_test: %d falhas" % fails)
	quit(1 if fails else 0)


func get_nodes(kind: Variant) -> int:
	return game.find_children("*", "", true, false).filter(func(n: Node) -> bool: return is_instance_of(n, kind)).size()


static func _flat(v: Vector3) -> float:
	return Vector2(v.x, v.z).length()


func salto() -> void:
	await reset()
	var e := foe("ashigaru", Vector3(-3, 0, -5))
	var s := await call_snake()
	await until(func(): return s.mode == Cobra.Mode.POUNCE, 900)
	var t := 0
	var bites := 0
	var hp := e.hp
	var high := 0.0
	var over := 0  # vezes que trocou de lado
	var side := 0.0
	while s.mode == Cobra.Mode.POUNCE and t < 400:
		await physics_frame
		t += 1
		if s.step == 1:
			high = maxf(high, s.rig.head.origin.y)
			var k := signf((e.global_position - s.global_position).dot(s.way))
			if side > 0.0 and k < 0.0:
				over += 1
			side = k
		if hp - e.hp > 10.0:
			bites += 1
		hp = e.hp
	check(bites >= 3 and t < 200, "tres saltos, tres mordidas", "%d em %.1f s" % [bites, t / 60.0])
	check(over >= 3 and high > 1.2, "passa por cima dele de um lado para o outro", "%d vezes, %.1f m de altura" % [over, high])
	var was := s.numbed
	await until(func(): return s.numbed > was, 900)
	check(s.numbed > was and e.state == Enemy.State.STAGGER, "a toxina paralisa")
	await steps(30)
	check(absf(s.global_position.y) < 0.6 and s.lift < 2.2, "nao fica no ar")
	# parede atras do inimigo
	await reset()
	e = foe("ashigaru", Vector3(0, 0, -7))
	var w := wall(Vector3(0, 2, -8.6))
	s = await call_snake()
	await until(func(): return s.mode == Cobra.Mode.POUNCE, 900)
	var past := false
	for i in 240:
		await physics_frame
		past = past or s.global_position.z < O.z - 8.6
	check(not past and e.hp < 900.0, "com parede atras dele nao atravessa")
	w.free()
	# quem nao esta na luta
	await reset()
	var calm := foe("ashigaru", Vector3(-3, 0, -5))
	calm.mind = Enemy.Mind.GUARD
	var spar := foe("ronin", Vector3(3, 0, -5))
	spar.sparring = true
	var hero := p.hp
	s = await call_snake({"ninhada": 0.0, "roda": 0.0})
	await steps(360)
	check(calm.hp == 900.0 and spar.hp == 900.0 and s.used.is_empty() and p.hp == hero, "nao toca em quem nao esta lutando nem no samurai")


func wall(at: Vector3) -> StaticBody3D:
	var w := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	cs.shape = BoxShape3D.new()
	cs.shape.size = Vector3(16, 4, 0.5)
	w.add_child(cs)
	w.position = O + at
	game.add_child(w)
	return w


func ninhada() -> void:
	await reset()
	var es: Array[Enemy] = []
	for i in 3:
		es.append(foe(["ashigaru", "ronin", "carnical"][i], Vector3(-4 + i * 4.0, 0, -8)))
	var s := await call_snake({"ninhada": 0.0})
	await until(func(): return s.mode == Cobra.Mode.BROOD, 900)
	await until(func(): return s.mode != Cobra.Mode.BROOD, 300)
	var kids := s.young().duplicate()
	check(kids.size() == Coral.YOUNG, "cinco filhotes saem da terra", kids.size())
	var size0: float = kids[0].rig.length if kids.size() > 0 else 0.0
	check(size0 < s.rig.length * 0.5, "bem menores que a mae", "%.1f m e %.1f m" % [size0, s.rig.length])
	# a mae fica de lado: so os filhotes lutam
	s.pause = 9999.0
	s.dealt = 0.0
	var hero := p.hp
	var t := 0
	var most := 0
	while t < 480:
		await physics_frame
		t += 1
		var on := {}
		for f: Variant in kids:
			if is_instance_valid(f) and f.foe:
				on[f.foe] = true
		most = maxi(most, on.size())
	var each := kids.map(func(f: Variant) -> int: return f.bites if is_instance_valid(f) else -1)
	check(s.dealt > 90.0, "mordem sozinhos", "%d de dano, mordidas %s" % [s.dealt, each])
	check(each.all(func(n: int) -> bool: return n >= 2), "nenhum fica parado")
	check(most >= 3 and es.all(func(e: Enemy) -> bool: return e.hp < 900.0), "se dividem entre os inimigos", most)
	check(p.hp == hero, "nao tocam no samurai")
	var low := INF
	for f: Variant in kids:
		if is_instance_valid(f):
			low = minf(low, f.global_position.y)
	check(low > -0.3, "andam no chao")
	await until(func(): return get_nodes(Filhote) == 0, 600)
	check(get_nodes(Filhote) == 0 and is_instance_valid(s), "o tempo deles acaba e voltam para a terra")
	# a mae vai embora antes: levam junto
	await reset()
	foe("ashigaru", Vector3(0, 0, -8))
	s = await call_snake({"ninhada": 0.0})
	await until(func(): return s.hatched == Coral.YOUNG, 900)
	await steps(60)
	s.dismiss()
	await until(gone.bind(weakref(s)), 900)
	await until(func(): return get_nodes(Filhote) == 0, 200)
	check(get_nodes(Filhote) == 0 and get_nodes(CobraRig) == 0, "a mae vai embora e a ninhada tambem")
	# some de repente (troca de mapa): ninguem fica preso
	await reset()
	foe("ashigaru", Vector3(0, 0, -8))
	s = await call_snake({"ninhada": 0.0})
	await until(func(): return s.hatched == Coral.YOUNG, 900)
	await steps(40)
	s.free()
	game.invocador.cobra = null
	await until(func(): return get_nodes(Filhote) == 0, 300)
	check(get_nodes(Filhote) == 0, "sem a mae eles somem")


func roda() -> void:
	await reset()
	var es: Array[Enemy] = []
	for i in 4:
		es.append(foe(["ashigaru", "ronin", "carnical", "general"][i], Vector3(-4 + i * 2.6, 0, -6 - (i % 2) * 2.0)))
	var s := await call_snake({"roda": 0.0})
	s.chain = 3
	await until(func(): return s.mode == Cobra.Mode.WHEEL, 900)
	var t := 0
	var shut := 0.0
	var tall := 0.0
	var dig := INF
	while s.mode == Cobra.Mode.WHEEL and t < 600:
		await physics_frame
		t += 1
		if s.mode == Cobra.Mode.WHEEL and s.step == 1:
			shut = maxf(shut, s.rig.head.origin.distance_to(s.rig.body[s.rig.count - 1]))
			for i in s.rig.count:
				tall = maxf(tall, s.rig.body[i].y - s.global_position.y)
				dig = minf(dig, s.rig.body[i].y - s.global_position.y)
	var hurt := es.filter(func(e: Enemy) -> bool: return e.hp < 900.0).size()
	check(hurt == 4, "atropela todos, ate o chefe", "%d de 4 em %.1f s" % [hurt, t / 60.0])
	check(shut < 0.8 and tall > 1.0 and dig > 0.0, "o corpo fecha num aro em pe, fora do chao", "%.2f m entre cabeca e cauda, %.1f m de altura" % [shut, tall])
	await steps(40)
	check(s.rig.hoop == 0.0 and absf(s.global_position.y) < 0.6, "abre o corpo e segue a luta")
	# encurralada numa parede
	await reset()
	var e := foe("ashigaru", Vector3(0, 0, -7))
	var w := wall(Vector3(0, 2, -8.6))
	s = await call_snake({"roda": 0.0})
	s.chain = 3
	await until(func(): return s.mode == Cobra.Mode.WHEEL, 900)
	var past := false
	t = 0
	while s.mode == Cobra.Mode.WHEEL and t < 400:
		await physics_frame
		t += 1
		past = past or s.global_position.z < O.z - 8.6
	check(not past and e.hp < 900.0 and t < 300, "com parede atras dele quica e termina")
	w.free()


## O inimigo e o samurai em cima de um cais e ela embaixo, bem perto na horizontal.
func alto() -> void:
	for id: String in Invocador.known:
		await reset()
		var deck := StaticBody3D.new()
		var cs := CollisionShape3D.new()
		cs.shape = BoxShape3D.new()
		cs.shape.size = Vector3(16, 4, 16)
		deck.add_child(cs)
		deck.position = O + Vector3(-18, 2, 0)
		game.add_child(deck)
		game.invocador.chosen = id
		p.press("summon")
		await until(func(): return is_instance_valid(game.invocador.cobra), 200)
		var s := game.invocador.cobra
		await until(func(): return s.mode == Cobra.Mode.FOLLOW and s.crawl_out <= 0.0, 600)
		p.global_position = O + Vector3(-17, 4.1, 0)
		var e := foe("ashigaru", Vector3(-10.6, 4.1, 0))
		s.global_position = O + Vector3(-9.2, 0.1, 0)
		s.facing = -PI / 2.0
		s.rig.clear()
		await until(func(): return s.global_position.y > O.y + 2.0, 720)
		check(s.global_position.y > O.y + 2.0, id + ": presa embaixo do cais, sobe para a luta", s.global_position.snapped(Vector3.ONE * 0.1))
		await until(func(): return e.hp < 900.0, 600)
		check(e.hp < 900.0, id + ": e ataca")
		deck.free()


func peso() -> void:
	await reset()
	for i in 5:
		foe("ashigaru", Vector3(-4 + i * 2, 0, -6))
	var s := await call_snake({"ninhada": 0.0, "roda": 0.0})
	await until(func(): return s.young().size() == Coral.YOUNG and s.mode != Cobra.Mode.BROOD, 900)
	await steps(60)
	var kids := s.young()
	var t0 := Time.get_ticks_usec()
	for i in 300:
		s._physics_process(0.0166)
	var a := (Time.get_ticks_usec() - t0) / 300000.0
	t0 = Time.get_ticks_usec()
	var n := 0
	for i in 60:
		for f in kids:
			if is_instance_valid(f) and not f.is_queued_for_deletion():
				f._physics_process(0.0166)
				n += 1
	var b := (Time.get_ticks_usec() - t0) / 1000.0 / maxi(n, 1) * Coral.YOUNG
	check(a + b < 3.0, "custo lutando", "mae %.3f ms, os cinco filhotes %.3f ms por quadro neste computador" % [a, b])


func village() -> void:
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


## Caiu no rio, sem ninguem para lutar: volta para o cais e fica (nao cai de novo).
func rio() -> void:
	await village()
	var bank := Vector3(-8, game.valley.ground(-8.0, -3.0) + 0.2, -3)
	for id: String in Invocador.known:
		p.global_position = bank
		await steps(40)
		game.invocador.rest = 0.0
		p.essence = 100.0
		game.invocador.chosen = id
		p.press("summon")
		await until(func(): return is_instance_valid(game.invocador.cobra), 200)
		var s := game.invocador.cobra
		if s == null:
			check(false, id + ": ha espaco para invocar")
			continue
		s.life = 60.0
		await until(func(): return s.mode == Cobra.Mode.FOLLOW and s.crawl_out <= 0.0, 600)
		s.global_position = Vector3(-4.6, -3.6, 4.8)
		s.rig.clear()
		await steps(30)
		check(s.global_position.y < p.global_position.y - 3.0, id + ": esta no fundo do rio")
		var up := func() -> bool: return s.mode == Cobra.Mode.FOLLOW and absf(s.global_position.y - p.global_position.y) < 1.5
		await until(up, 720)
		await steps(300)
		check(up.call(), id + ": volta para o cais e fica nele", s.global_position.snapped(Vector3.ONE * 0.1))
		s.free()
		game.invocador.cobra = null


func vila() -> void:
	await village()
	var spots := {"praca": Vector2(0, -28), "chegada": Vector2(p.global_position.x, p.global_position.z), "rua do poente": Vector2(-24, -27.5), "mercado": Vector2(22, -16), "orla": Vector2(-8, -3)}
	for n: String in spots:
		var at: Vector2 = spots[n]
		p.global_position = Vector3(at.x, game.valley.ground(at.x, at.y) + 0.2, at.y)
		await steps(40)
		game.invocador.rest = 0.0
		p.essence = 100.0
		var s := await call_snake({"ninhada": 1.0, "roda": 5.0})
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
		await until(func(): return get_nodes(Filhote) == 0, 300)
		check(not is_instance_valid(s) and get_nodes(Filhote) == 0, n + ": vai embora com a ninhada")
