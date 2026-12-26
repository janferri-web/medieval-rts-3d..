extends SceneTree
## Vila: forja no lugar, mercador no mercado, ferro velho nas ruas, pesca no rio e
## venda. Uso: godot --headless --fixed-fps 60 -s res://tests/loja_vila_test.gd

var ok := 0
var bad := 0
var game: Game
var p: Player
var v: Abrigo


func check(what: String, good: bool, more := "") -> void:
	if good:
		ok += 1
	else:
		bad += 1
	print("  %s %s %s" % ["ok  " if good else "FALHOU", what, more])


func steps(n: int) -> void:
	for i in n:
		await physics_frame


func put(q: Vector3) -> void:
	p.global_position = q
	p.velocity = Vector3.ZERO
	p._enter(Player.State.MOVE)
	await steps(20)


func walk(to: Vector3, most := 500) -> bool:
	for i in most:
		var d := to - p.global_position
		if Vector2(d.x, d.z).length() < 0.5:
			game.controls.move = Vector2.ZERO
			return true
		game.rig.yaw = atan2(d.x, d.z) + PI
		game.controls.move = Vector2(0, -1)
		await physics_frame
	game.controls.move = Vector2.ZERO
	return false


func _initialize() -> void:
	Game.fresh()
	Game.map = "abrigo"
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	run()


func run() -> void:
	await steps(10)
	p = game.player
	v = game.valley
	check("ferreiro, mercador e alfaiate na vila", game.keepers.size() == 3)
	var s: Smithy = game.keepers.filter(func(k): return k is Smithy)[0]
	var m: Merchant = game.keepers.filter(func(k): return k is Merchant)[0]
	check("longe, a forja descansa", not s.smith.visible and not s.inner.visible)
	# o chao nao invade a forja nem fica buraco na porta
	var worst := -9.0
	for x in 17:
		for z in 15:
			var q: Vector3 = s.global_transform * Vector3(lerpf(-4.0, 4.0, x / 16.0), 0, lerpf(-3.5, 3.9, z / 14.0))
			worst = maxf(worst, v.ground(q.x, q.z) - q.y)
	check("chao da rua abaixo do piso", worst < -0.02, str(worst))
	await put(s.to_global(Vector3(Smithy.ARCH_X, 0.6, 6.6)))
	var way := await walk(s.to_global(Vector3(Smithy.ARCH_X - 0.2, 0, 0.3)))
	check("entra da rua andando", way and s.inside(p.global_position), str(s.to_local(p.global_position)))
	await steps(20)
	check("camera de casa e comodo", game.rig.indoor and game.room == "forja")
	check("fala com o ferreiro", game.near_keeper == s and game.controls.use_visible)
	game._on_button("use")
	await process_frame
	check("abre a forja", game.shop.visible and s.cam.current and game.shop.tabs.has("espadas"))
	game.shop.closed.emit()
	await steps(5)
	check("sai andando", await walk(s.to_global(Vector3(Smithy.ARCH_X, 0, 6.6))))
	# mercador
	await put(m.to_global(Vector3(0.2, 0.3, 4.6)))
	await walk(m.to_global(Vector3(0.2, 0, 2.6)), 200)
	await steps(10)
	check("chega na banca", game.near_keeper == m, str(m.to_local(p.global_position)))
	game._on_button("use")
	await process_frame
	check("abre o mercado", game.shop.visible and m.cam.current and game.shop.tabs.has("vender") and not game.shop.tabs.has("espadas"))
	check("bolsa vazia", game.shop.picked == "" and game.shop.buy.disabled)
	Purse.fish = {"carpa": 2}
	Purse.goods = {"espada_longa": 1}
	p.ammo["kunai_pequena"] = 2
	game.shop.show_tab("vender")
	check("mercado compra de tudo", game.shop.rows.size() == 3)
	check("vende peixe", game.shop.purchase("v:peixe:carpa", true) and Purse.coins == 16)
	check("vende arma", game.shop.purchase("v:achado:espada_longa") and Purse.coins == 46)
	check("vende kunai pela metade", game.shop.purchase("v:arma:kunai_pequena") and Purse.coins == 48 and p.ammo["kunai_pequena"] == 1)
	game.shop.show_tab("mantimentos")
	check("compra erva", game.shop.purchase("remedio") and Purse.coins == 18)
	game.shop.closed.emit()
	await steps(3)
	# ferro velho
	var junk := game.loots.filter(func(l: Loot): return l.look == "venda")
	check("ferro velho espalhado", junk.size() == VillageDecor.LOST.filter(func(k): return Goods.ITEMS.has(k)).size(), str(junk.size()))
	var arms := game.loots.filter(func(l: Loot): return l.look == "arma")
	check("flechas e uma adaga pelo caminho", arms.size() == 3 and arms.any(func(l: Loot): return l.gifts.has("adaga")), str(arms.size()))
	var good := 0
	for l: Loot in junk:
		var sp := l.global_position
		await put(sp + Vector3(0.0, 0.1, 0.0))
		if absf(p.global_position.y - sp.y) < 0.35 and p.is_on_floor():
			good += 1
		else:
			print("     longe do chao: ", l.id, " ", sp, " ", p.global_position)
	check("todo ferro velho ao alcance", good == junk.size(), "%d de %d" % [good, junk.size()])
	var one: Loot = junk[0]
	await put(one.global_position + Vector3(0.6, 0.1, 0))
	Purse.goods = {}
	game._on_button("use")
	await steps(150)
	check("recolhe e nao volta", Purse.goods.get(one.id, 0) == 1 and Game.taken["abrigo"].has(one.key()))
	# pesca
	var schools := game.life.schools
	check("cardumes no rio", schools.size() == VillageLife.SCHOOLS.size())
	for f: FishSchool in schools:
		p.global_position = Vector3(f.center.x, -0.5, f.center.z)
		p._start_swim()
		await steps(40)
		var fine := f.visible and f.fishes.all(func(x: FishSchool.Fish): return x.global_position.y > v.ground(x.global_position.x, x.global_position.z) and x.global_position.y < -0.3)
		check("peixe dentro d'agua: " + f.kind, fine and v.ground(f.center.x, f.center.z) < -2.0, "fundo %.1f" % v.ground(f.center.x, f.center.z))
	var carp: FishSchool = schools.filter(func(f): return f.kind == "carpa")[0]
	Purse.fish = {}
	p.global_position = Vector3(carp.center.x, -2.2, carp.center.z)
	p.velocity = Vector3.ZERO
	p._start_swim()
	p.diving = true
	await steps(20)
	var fi := p.fishing
	check("mergulhado, lanca na mao", fi.on and fi.spear.hold.visible)
	carp.set_physics_process(false)
	var prey := carp.fishes[0]
	prey.fear = 0.0
	for other in carp.fishes:
		if other != prey:
			other.global_position += Vector3(0, 0, 9)  # so ela ao alcance
	prey.global_position = fi.chest() + p.forward() * 1.5
	game.controls.held["square"] = true
	await steps(45)
	game.controls.held.erase("square")
	await steps(60)
	check("espeta a carpa", not is_instance_valid(prey) or prey.caught)  # ja foi para a bolsa ou esta na lanca
	game.controls.held["cross"] = true
	for i in 500:
		await physics_frame
		if not p.diving:
			break
	game.controls.held.clear()
	await steps(5)
	check("fora d'agua o peixe vai para a bolsa", Purse.fish.get("carpa", 0) == 1, str(Purse.fish))
	print("%d ok, %d falhas" % [ok, bad])
	quit(1 if bad else 0)
