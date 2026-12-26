extends SceneTree
## Os procurados na vila. Uso:
## godot --headless --fixed-fps 60 -s res://tests/procurados_luta_test.gd -- [lugares|livro|LP01...]
## lugares: o sorteio. livro: o que as paginas dizem. LPxx: luta, prender, perder,
## emboscada e morte.

const MOVES := {"LP01": ["d_corte"], "LP02": ["l_toque", "l_giro"], "LP03": ["b_empurrao"], "LP04": [], "LP05": ["p_nada", "r_corte"], "LP06": ["c_cruz", "c_investida"]}
const ACTS := {"LP01": ["RUN"], "LP02": ["FIGHT"], "LP03": ["TAP"], "LP04": ["DRAW", "LOOSE", "RUN"], "LP05": ["PREP"], "LP06": ["INK"]}

var bad := 0
var g: Game
var w: WantedScene
var p: Player


func check(c: bool, msg: String, more: Variant = "") -> void:
	print("%s %s %s" % ["ok   " if c else "FALHA", msg, more])
	if not c:
		bad += 1


func frames(n: int) -> void:
	for i in n:
		await physics_frame


func put(at: Vector3) -> void:
	p.global_position = at + Vector3.UP * 0.1
	p.velocity = Vector3.ZERO
	p.fall_top = at.y


func settle() -> void:
	for i in 120:
		await physics_frame
		if i > 5 and p.is_on_floor() and p.state == Player.State.MOVE:
			return


func start(at := Vector2(20, -20)) -> void:
	Game.fresh()
	Game.map = "abrigo"
	Game.hour = 10.0
	if g:
		g.queue_free()
		await frames(3)
	g = load("res://scenes/main.tscn").instantiate()
	root.add_child(g)
	await frames(12)
	w = g.wanted
	p = g.player
	var c := w.nav.nearest(w.ground(at))
	put(w.ground(Vector2(c)))


func _initialize() -> void:
	run()


func run() -> void:
	await process_frame
	root.size = Vector2i(1280, 720)
	Quality._loaded = true
	Quality.level = Quality.AUTOMATICA
	Quality.day = 0
	SaveGame.path = "user://procurados_auto.json"
	var list: Array = OS.get_cmdline_user_args()
	if list.is_empty():
		list = ["lugares", "livro"] + Wanted.ORDER
	for id: String in list:
		print("== ", id)
		if id == "lugares":
			await places()
		elif id == "livro":
			await pages()
		else:
			await one(id)
	print("procurados_luta_test: %d falhas" % bad)
	quit(1 if bad else 0)


# ------------------------------------------------------------------ o sorteio

func places() -> void:
	await start()
	Wanted.open_book()
	for from: Vector2 in [Vector2(20, -20), Vector2(5, 75), Vector2(-55, -80), Vector2(50, -170)]:
		var c := w.nav.nearest(w.ground(from))
		put(w.ground(Vector2(c)))
		await frames(3)
		var got: Array[Vector2] = []
		var t0 := Time.get_ticks_usec()
		for i in 12:
			w._draw_place()
			if not w.place.is_empty():
				got.append(w.place["at"])
		var ms := (Time.get_ticks_usec() - t0) / 12000.0
		var least := INF
		for i in range(1, got.size()):
			least = minf(least, got[i].distance_to(got[i - 1]))
		check(got.size() >= 10, "acha lugar em volta de %s" % from, "%d de 12, %.1f ms cada" % [got.size(), ms])
		check(least > 20.0, "nao repete o lugar anterior", "%.0f m no minimo" % least)
	# quem anda por perto vai mudando de pessoa e de canto com o tempo
	Wanted.close("LP01", true)
	Wanted.close("LP02", true)
	put(w.ground(Vector2(w.nav.nearest(w.ground(Vector2(20, -20))))))
	w._drop()
	var who := {}
	var spots := {}
	for i in 60 * 60 * 9:
		await physics_frame
		p.hp = Player.MAX_HP
		if is_instance_valid(w.target):
			who[w.target.id] = true
			spots[Vector2i(w.target.home.x, w.target.home.z)] = true
			if w.target.age > 20.0 and not w.target.fighting():
				w.target.age = 999.0
			if w.target.fighting():
				w._drop()
	check(who.size() >= 2 and spots.size() >= 4, "em 9 min apareceram pessoas e cantos diferentes", "%s %s" % [who.keys(), spots.keys()])


# ------------------------------------------------------------------ o que o livro diz

func _texts(n: Node) -> String:
	var out := ""
	for l: Node in n.find_children("*", "Label", true, false):
		out += (l as Label).text + "\n"
	return out


func _click(b: Control) -> void:
	for down: bool in [true, false]:
		var e := InputEventMouseButton.new()
		e.button_index = MOUSE_BUTTON_LEFT
		e.pressed = down
		e.position = b.get_global_rect().get_center() if b is Button else Vector2(b.global_position.x + b.size.x * 0.6, b.global_position.y + b.size.y - 20)
		e.global_position = e.position
		root.push_input(e, true)
		await process_frame
	await process_frame


func pages() -> void:
	await start()
	var b := w.book
	b.open("quadro", true)
	check(b.page == "selo" and paused, "primeira visita: a licao, com o jogo parado")
	b._notification(Node.NOTIFICATION_WM_GO_BACK_REQUEST)
	check(not b.visible and not paused and Wanted.opened, "Voltar do Android fecha e a copia de bolso fica")
	b.open("bolso")
	await process_frame
	check("Ficha fechada" in _texts(b.left) and not "Lena" in _texts(b), "ficha fechada nao diz o nome")
	for id: String in ["LP01", "LP02", "LP03", "LP04", "LP05"]:
		Wanted.close(id, true)
		Wanted.verify()
	var where := RegEx.create_from_string("(?i)\\b(cais|mercado|port[ãa]o|ponte|mata|trilha|pasto|pastagem|arena|moinho|estaleiro|viela|armaz[ée]m|amanhecer|entardecer|manh[ãa]|noite|lugar|hora|pista)\\b")
	for id: String in Wanted.ORDER:
		b.go(id)
		var t := _texts(b.right)
		t = t.replace(Wanted.PRIZES[Wanted.CASES[id]["prize"]][0], "")
		var hit := where.search(t)
		check(hit == null and "Crimes" in t and "Atributos" in t and "Recompensa" in t, id + ": so crimes, atributos e recompensa", hit.get_string() if hit else "")
	b.go("LP02")
	await create_timer(0.4).timeout
	await _click(b.right.get_node("Folha"))
	check(b.page == "LP03", "tocar no papel vira a folha", b.page)
	await _click(b.left.find_child("Ficha_LP05", true, false))
	check(b.page == "LP05", "tocar no indice abre a ficha", b.page)
	for big: bool in [false, true]:
		Wanted.large = big
		b.build()
		await process_frame
		await process_frame
		var small := []
		for n: Button in b.find_children("*", "Button", true, false):
			if n.size.y < 88.0 or n.size.x < 88.0 or (n.get_parent().name == "Rodape" and n.global_position.x + n.size.x > b.size.x):
				small.append(n.name)
		check(small.is_empty(), "botoes grandes o bastante e dentro da tela, letra %s" % ("maior" if big else "normal"), small)
	b.close()
	check(not paused and p.visible, "fechar devolve o jogo")


# ------------------------------------------------------------------ cada um

func by(t: WantedTarget, d: float) -> void:
	var at := t.refuge(t.global_position, t.forward(), d, d + 0.6, true)
	put(at)
	var to := t.global_position - p.global_position
	p.facing = atan2(to.x, to.z)
	g.rig.yaw = p.facing + PI
	g.rig.follow = p.global_position


func appear(id: String) -> WantedTarget:
	for i in 60 * 30:
		await physics_frame
		if is_instance_valid(w.target):
			return w.target if w.target.id == id else null
		if i % 300 == 299 and w.place.is_empty():
			w.rehearse(id)
	return null


func weaken(t: WantedTarget) -> void:
	for i in 60 * 20:
		await physics_frame
		p.hp = Player.MAX_HP
		if not is_instance_valid(t) or t.weak:
			return
		if t.state != Enemy.State.LEAP and t.act != WantedTarget.Act.ROOF:
			t._damage(9999.0)


func one(id: String) -> void:
	var danger: bool = Wanted.CASES[id]["danger"]
	await start()
	w.rehearse(id)
	var t := await appear(id)
	check(t != null, "apareceu", t.global_position if t else "")
	if t == null:
		return
	check(not t in g.enemies and g.save_block() == "", "andando por ali, ainda nao e inimigo")
	t._damage(500.0)
	check(t.hp == t.max_hp, "antes da luta nao se fere")
	for i in 60 * 12:
		if i % 60 == 0 and not t.known:
			by(t, 7.0 if i < 360 else 3.0)
		await physics_frame
		if t.known:
			break
	check(t.known, "reconhecido pelo rosto")
	if not danger:
		by(t, 3.0)
		await settle()
		by(t, 3.0)
		await settle()
		var h := w._hand()
		check(h[0] == "Enfrentar", "mao oferece Enfrentar", h[0])
		w.begin()
	else:
		for i in 60 * 9:
			by(t, 6.0) if i % 60 == 0 and not t.fighting() else null
			await physics_frame
			if t.fighting():
				break
	check(t.fighting() and t in g.enemies, "luta comecou" + (" (ele atacou primeiro)" if danger else ""))
	var acts := {}
	var atk := {}
	var hurt := 0.0
	for i in 60 * 45:
		await physics_frame
		if not is_instance_valid(t) or not t.fighting():
			break
		hurt = maxf(hurt, Player.MAX_HP - p.hp)
		p.hp = Player.MAX_HP
		acts[WantedTarget.Act.keys()[t.act]] = true
		atk[t.attack_id] = true
		if OS.has_environment("VER") and i % 40 == 0:
			var th := get_nodes_in_group("projetil_inimigo")
			print("      > ", i / 60, " ", WantedTarget.Act.keys()[t.act], " ", Enemy.State.keys()[t.state], " d=%.1f t=%.1f" % [t.global_position.distance_to(p.global_position), t.act_t], " tiros ", t.shots, " ve ", t._sees(t.global_position), " flechas ", th.map(func(x: Variant) -> String: return "%s %s" % [x.state, x.global_position]), " heroi ", p.global_position)
		if i % 90 == 0 and t.act != WantedTarget.Act.ROOF and t.global_position.distance_to(p.global_position) > (16.0 if id == "LP04" else 7.0):
			by(t, 10.0 if id == "LP04" else 2.4)
		if i % 120 == 60 and t.hp > t.max_hp * 0.42 and i > 60 * 12:
			t._damage(t.max_hp * 0.07)
	check(is_instance_valid(t) and t.fighting(), "45 s de luta sem sumir nem travar")
	if not is_instance_valid(t):
		return
	print("      atos ", acts.keys(), " golpes ", atk.keys(), " maior dano %.0f" % hurt)
	check(MOVES[id].all(func(m: String) -> bool: return atk.has(m)) and ACTS[id].all(func(a: String) -> bool: return acts.has(a)), "usou as habilidades dele")
	check(not t.can_tie(), "com vida nao da para prender")
	await weaken(t)
	check(t.weak and not t.is_dead() and t.hp > 0.0, "golpe enorme deixa quase vencido, nao mata", t.hp)
	Burn.start(t)
	await frames(300)
	check(is_instance_valid(t) and not t.is_dead(), "fogo sozinho nao mata quem ja pode ser preso")
	t.stagger(4.0)
	by(t, 1.5)
	await settle()
	var act := w._hand()
	check(act[0] == "Prender", "mao oferece Prender", [act[0], p.global_position.distance_to(t.global_position)])
	var c0 := Purse.coins
	if act[1].is_valid():
		act[1].call()
	await frames(150)
	check(Wanted.stage(id) == "preso" and Purse.coins == c0 + Wanted.pay(id, true) and not is_instance_valid(w.target), "missao completa e paga na hora", Purse.coins - c0)
	check(Wanted.owns(Wanted.CASES[id]["prize"]) and SaveGame.read()["procurados"]["file"][id]["end"] == "vivo", "premio e livro ja estao no arquivo")

	print("  -- escapar")
	await start()
	w.rehearse(id)
	t = await appear(id)
	if t == null:
		check(false, "segunda vez")
		return
	var first := t.home
	by(t, 6.0)
	await settle()
	w.begin()
	await frames(5)
	var run_to := Vector2.ZERO
	for q: Vector2 in [Vector2(20, -20), Vector2(5, 75), Vector2(-55, -80), Vector2(50, -170)]:
		if q.distance_to(Vector2(t.global_position.x, t.global_position.z)) > run_to.distance_to(Vector2(t.global_position.x, t.global_position.z)):
			run_to = q
	put(w.ground(Vector2(w.nav.nearest(w.ground(run_to)))))
	await frames(2)
	print("      longe %.0f m, " % (t.global_position.distance_to(p.global_position) if is_instance_valid(t) else -1.0), WantedTarget.Act.keys()[t.act] if is_instance_valid(t) else "")
	await frames(400)
	check(Wanted.hunting(id) == danger and Wanted.open(id), "fugiu: %s" % ("vai cacar o heroi" if danger else "volta noutro lugar"))
	check(not g.enemies.any(func(e: Variant) -> bool: return e is WantedTarget), "a luta acabou")
	w._drop()
	if danger:
		for how: String in (["costas", "telhado", "tocaia"] if id != "LP04" else ["flecha"]):
			put(w.ground(Vector2(w.nav.nearest(w.ground(Vector2(24, -24))))))
			await settle()
			p.hp = Player.MAX_HP
			var ok := false
			for k in 5:
				ok = w.ambush(id, how)
				if ok:
					break
				await frames(20)
			check(ok, "emboscada: " + how)
			if not ok:
				continue
			t = w.target
			var worst := Player.MAX_HP
			for i in 60 * 14:
				await physics_frame
				worst = minf(worst, p.hp)
				if OS.has_environment("VER") and i % 60 == 0:
					print("      ", how, " ", i / 60, " ", WantedTarget.Act.keys()[t.act], " ", Enemy.State.keys()[t.state], " d=%.1f " % t.global_position.distance_to(p.global_position), t.attack_id, " ", t.global_position, p.global_position, " att=", Enemy.attackers, " ", Player.State.keys()[p.state])
				if worst < Player.MAX_HP or p.is_dead():
					break
			check(worst < Player.MAX_HP, "chegou e acertou o heroi parado", "%.0f" % worst)
			w._drop()
		Wanted.of(id)["hunt"] = true
		Wanted.hunt_in = 1.0
		var came := false
		for i in 60 * 20:
			await physics_frame
			if is_instance_valid(w.target) and w.target.hunter:
				came = true
				break
		check(came, "a emboscada vem sozinha quando chega a hora")
		if came:
			p.take_hit(w.target, 9999.0, true)
			for i in 200:
				await physics_frame
				if p.is_dead():
					break
			await frames(30)
			check(p.is_dead() and Wanted.hunting(id) and Wanted.hunt_in > 60.0, "derrubou o heroi: volta mais tarde", Wanted.hunt_in)
		await start()
	else:
		await start()
	w.rehearse(id)
	t = await appear(id)
	if t == null:
		check(false, "terceira vez")
		return
	check(t.home.distance_to(first) > 3.0, "noutro lugar", "%s e %s" % [first, t.home])
	by(t, 6.0)
	await settle()
	w.begin()
	await weaken(t)
	c0 = Purse.coins
	for i in 600:
		await physics_frame
		if not is_instance_valid(t) or t.is_dead():
			break
		if t.state != Enemy.State.LEAP and t.act != WantedTarget.Act.ROOF:
			t.by_hand = true
			t._damage(9999.0)
			t.by_hand = false
	await frames(20)
	check(Wanted.stage(id) == "morto" and Purse.coins == c0 + Wanted.CASES[id]["pay"], "continuou batendo: morre e vale so o base", Purse.coins - c0)
