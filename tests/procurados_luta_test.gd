extends SceneTree
## Os seis encontros do Livro dos Procurados, jogados na vila: reconhecer, nao ferir
## quem ainda nao foi abordado, lutar, render, recarregar ajoelhado, prender,
## perder o rastro e o combate livre.
## Uso: godot --headless --fixed-fps 60 -s res://tests/procurados_luta_test.gd [-- LP01 LP02]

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


func start() -> void:
	if g:
		g.queue_free()
		await frames(3)
	g = load("res://scenes/main.tscn").instantiate()
	root.add_child(g)
	await frames(12)
	w = g.wanted
	p = g.player


func _initialize() -> void:
	run()


func run() -> void:
	await process_frame
	Quality._loaded = true
	Quality.level = Quality.AUTOMATICA
	Quality.day = 0
	SaveGame.path = "user://procurados_auto.json"
	var list: Array = OS.get_cmdline_user_args()
	if list.is_empty():
		list = Wanted.ORDER
	for id: String in list:
		print("== ", id)
		await one(id)
	print("procurados_luta_test: %d falhas" % bad)
	quit(1 if bad else 0)


## Espera o alvo entrar em cena.
func appear(id: String) -> bool:
	for i in 60 * 25:
		await physics_frame
		p.hp = Player.MAX_HP
		if is_instance_valid(w.target):
			return w.target.id == id
	return false


func settle() -> void:
	for i in 120:
		await physics_frame
		if i > 5 and p.is_on_floor() and p.state == Player.State.MOVE:
			return


func by(t: WantedTarget, d: float) -> void:
	put(t.global_position + t.forward() * d)
	var to := t.global_position - p.global_position
	p.facing = atan2(to.x, to.z)
	g.rig.yaw = p.facing + PI


func one(id: String) -> void:
	Game.fresh()
	Game.map = "abrigo"
	Game.hour = 9.0
	await start()
	w.rehearse(id)
	check(await appear(id), "alvo entrou em cena")
	if not is_instance_valid(w.target):
		return
	var t := w.target
	for i in 60 * 25:
		if not t.arriving:
			break
		await physics_frame
	check(t.global_position.distance_to(t.spot(WantedTarget.WAY[id]["home"])) < 2.0, "esta no lugar dele", t.global_position)
	check(not t in g.enemies and g.save_block() == "", "antes da abordagem nao e inimigo", g.save_block())
	t.hit(Vector3.FORWARD, 9.0)
	t._damage(500.0)
	check(t.hp == t.max_hp, "sem abordar nao se fere")
	# reconhecer pelo gesto
	by(t, 6.0)
	await settle()
	var h := w._hand()
	check(h[0] == "Observar", "mao oferece Observar", [h[0], Player.State.keys()[p.state], p.is_on_floor(), p.global_position, t.global_position, WantedTarget.Act.keys()[t.act]])
	if h[1].is_valid():
		h[1].call()
	for i in 60 * 14:
		await physics_frame
		if Wanted.identified(id):
			break
	check(Wanted.identified(id), "reconhecido pelo gesto")
	by(t, 2.0)
	await settle()
	h = w._hand()
	check(h[0] == "Abordar", "mao oferece Abordar", [h[0], Player.State.keys()[p.state], p.is_on_floor(), p.global_position, t.global_position, WantedTarget.Act.keys()[t.act]])
	# deixa lutar
	w.begin(true)
	check(t.fighting() and t in g.enemies, "luta comecou")
	var acts := {}
	var atk := {}
	var lost := false
	for i in 60 * 40:
		await physics_frame
		if not is_instance_valid(t) or not t.fighting():
			lost = true
			break
		p.hp = Player.MAX_HP
		acts[WantedTarget.Act.keys()[t.act]] = true
		if t.attack_id != "":
			atk[t.attack_id] = true
		if i % 90 == 0 and t.act != WantedTarget.Act.ROOF:
			var d := t.global_position.distance_to(p.global_position)
			var far := 9.0 if id == "LP04" and i < 60 * 25 else 2.4
			if d > far + 5.0 or (id == "LP04" and d < 6.0 and i < 60 * 25):
				var c := w.nav.nearest(t.global_position + t.forward() * far)
				put(w.ground(Vector2(c.x, c.y)))
		if OS.has_environment("VER") and i % 60 == 0:
			print("      ", i / 60, " ", WantedTarget.Act.keys()[t.act], " ", Enemy.State.keys()[t.state], " d=%.1f cd=%.1f cuts=%d " % [t.global_position.distance_to(p.global_position), t.cooldown, t.cuts], t.attack_id, " guard=%.0f hp=%.0f " % [t.guard, t.hp], Player.State.keys()[p.state])
		if id == "LP05" and t.phase2 and i % 45 == 0 and not "resposta" in Wanted.of(id)["seen"]:  # bate de frente: ele defende e responde
			t.hit((t.global_position - p.global_position).normalized(), 0.6)
		if i % 120 == 60 and t.hp > t.max_hp * 0.45 and i > 60 * 14:
			t.guard = maxf(t.guard, 50.0)
			t._damage(t.max_hp * 0.09)
	check(not lost, "40 s de luta sem sumir nem travar")
	print("      atos ", acts.keys(), " golpes ", atk.keys())
	if lost:
		return
	var seen: Array = Wanted.of(id)["seen"]
	check(seen.size() == Wanted.CASES[id]["moves"].size(), "o livro anotou os golpes", "%s de %s" % [seen, Wanted.CASES[id]["moves"].keys()])
	check(absf(t.global_position.y - w.valley.ground(t.global_position.x, t.global_position.z)) < 6.0, "nao caiu do mapa")
	# conter: nada mata, nem dano enorme
	for i in 60 * 12:  # espera sair do telhado
		if t.state != Enemy.State.LEAP and t.act != WantedTarget.Act.ROOF:
			break
		await physics_frame
	t._damage(9999.0)
	check(t.act == WantedTarget.Act.KNEEL and t.hp == 1.0 and not t.is_dead(), "golpe fatal vira rendicao")
	await frames(30)
	check(not t in g.enemies and not Wanted.of(id)["kneel"].is_empty(), "rendido: fora da luta e guardado")
	t._damage(9999.0)
	Burn.start(t)
	await frames(120)
	check(is_instance_valid(t) and not t.is_dead(), "rendido nao morre")
	# fecha o jogo agora
	var at := t.global_position
	Game.fresh()
	check(SaveGame.restore(), "jogo salvo abre")
	await start()
	put(at + Vector3(2.0, 0, 0))
	check(await appear(id), "voltou ajoelhado")
	t = w.target
	if t == null:
		return
	check(t.act == WantedTarget.Act.KNEEL and t.global_position.distance_to(at) < 2.5, "no mesmo lugar", t.global_position.distance_to(at))
	by(t, 1.4)
	await frames(10)
	h = w._hand()
	check(h[0] == "Prender", "mao oferece Prender", h[0])
	var c0 := Purse.coins
	if h[1].is_valid():
		h[1].call()
	await frames(150)
	check(Wanted.stage(id) == "custodia" and not is_instance_valid(w.target), "preso e fora de cena", Wanted.stage(id))
	check(Purse.coins == c0, "nada pago antes da mesa")
	var disk: Dictionary = SaveGame.read()
	check(disk["procurados"]["file"][id]["end"] == "vivo", "custodia ja esta no arquivo")
	var r := Wanted.register(id)
	check(r["coins"] == Wanted.pay(id, true), "pago na mesa", r["coins"])
	# perder o rastro, e combate livre
	Game.fresh()
	Game.map = "abrigo"
	Game.hour = 9.0
	await start()
	w.rehearse(id)
	if not await appear(id):
		check(false, "segunda vez em cena")
		return
	t = w.target
	Wanted.identify(id)
	w.begin(false)
	await frames(5)
	put(w.ground(WantedBoard.DESK + Vector2(0, 1) if id in ["LP01", "LP06"] else Vector2(-46, -5)))
	await frames(300)
	check(not Wanted.present(id, Game.day, Game.hour) and Wanted.knows(id, "prova") and not Wanted.ended(id), "perdeu o rastro, a prova fica")
	w._drop()
	Wanted.of(id)["gone"] = ""
	w.rehearse(id)
	if not await appear(id):
		check(false, "terceira vez em cena")
		return
	t = w.target
	Wanted.identify(id)
	w.begin(false)
	for i in 60 * 14:
		await physics_frame
		p.hp = Player.MAX_HP
		if t.state != Enemy.State.LEAP and t.act != WantedTarget.Act.ROOF:
			break
	t._damage(9999.0)
	await frames(60)
	check(Wanted.of(id)["end"] == "morto" and Wanted.stage(id) == "morte", "combate livre: morte comprovada", Wanted.stage(id))
	r = Wanted.register(id)
	check(r.get("coins", 0) == Wanted.CASES[id]["pay"], "vale so o base", r.get("coins", 0))
