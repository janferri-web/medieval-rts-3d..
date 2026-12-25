extends SceneTree
## Mercado: bolsa, precos, venda, gravacao, espolios e se cada achado esta ao alcance.
## Uso: godot --headless --fixed-fps 60 -s res://tests/mercado_test.gd [-- contas | vale | abrigo | caverna | pedras]
## Sem nada, faz tudo. Separados, podem correr ao mesmo tempo.

const FILE := "user://teste_partida_%s.json"
var fails: Array[String] = []


func check(c: bool, msg: String) -> void:
	if not c:
		fails.append(msg)


func _initialize() -> void:
	run()


func run() -> void:
	var parts := OS.get_cmdline_user_args()
	if parts.is_empty():
		parts = PackedStringArray(["contas", "vale", "abrigo", "caverna", "pedras"])
	SaveGame.path = FILE % parts[0]
	for p in parts:
		clean()
		Game.fresh()
		if p == "contas":
			_sums()
		else:
			await _world("" if p == "vale" else p)
	clean()
	for f in fails:
		print("FALHOU: ", f)
	print("mercado_test %s: %d falhas" % [" ".join(parts), fails.size()])
	quit(1 if fails else 0)


func clean() -> void:
	for e in ["", ".antes", ".novo"]:
		if FileAccess.file_exists(SaveGame.path + e):
			DirAccess.remove_absolute(SaveGame.path + e)


## So se vende o que da para recolher: cada item tem de estar num mapa, num inimigo ou num rio.
func _sources() -> void:
	var from := {}
	for r: Array in Gather.VALE + Gather.VILA + Gather.RIO + Gather.CAVERNA + Gather.PEDRAS + Gather.LAKE_FISH + VillageLife.SCHOOLS:
		from[r[0]] = true
	for style: String in Gather.DROPS:
		for e: Array in Gather.DROPS[style][2]:
			from[e[0]] = true
	for id: String in Goods.ITEMS:
		check(from.has(id), "vende, mas nao se acha no jogo: " + id)
	for id: String in from:
		check(Goods.ITEMS.has(id), "acha-se no jogo, mas nao se vende: " + id)


func _sums() -> void:
	_sources()
	for id: String in Goods.ITEMS:
		var d: Dictionary = Goods.ITEMS[id]
		check(int(d["price"]) > 0 and int(d["stack"]) > 0 and d["about"] != "", "ficha incompleta: " + id)
		check(ResourceLoader.exists("res://assets/ui/icons/%s.png" % id), "sem icone: " + id)
		var m := Goods.model(id)
		check(m.get_child_count() > 0 and m.get_child_count() <= 6, "%s com %d malhas" % [id, m.get_child_count()])
		m.free()
	for id: String in Goods.GEAR:
		check(Goods.title(id) != id and Goods.price(id) > 0, "arma sem nome ou preco: " + id)
	check(Goods.price("katana") == 0, "a katana nao se vende")
	# bolsa: montes, limite e retirada
	check(Bag.add("carpa", 7) == 0 and Bag.slots.size() == 2 and Bag.count("carpa") == 7, "7 carpas em dois montes")
	check(not Bag.take("carpa", 8) and Bag.count("carpa") == 7, "nao tira mais do que tem")
	check(Bag.take("carpa", 3) and Bag.count("carpa") == 4 and Bag.slots.size() == 1, "tirar 3 deixa um monte de 4")
	check(Bag.space("idolo_jade") == Bag.SLOTS - 1, "espaco para item sem monte")
	check(Bag.add("idolo_jade", 40) == 40 - (Bag.SLOTS - 1) and Bag.slots.size() == Bag.SLOTS, "bolsa cheia devolve o resto")
	check(Bag.space("carpa") == 1 and Bag.add("carpa", 2) == 1, "monte aberto ainda aceita")
	# arquivo com valores errados nao derruba nem inventa itens
	var f := FileAccess.open(SaveGame.path, FileAccess.WRITE)
	f.store_string(JSON.stringify({"version": 1, "map": "", "pos": [0, 5, 0], "coins": "muitas", "bag": [["carpa", 3], ["nada", 2], "x", ["ayu", -4], [5, 5], ["ferro", "dois"]]}))
	f.close()
	check(SaveGame.restore() and Bag.coins == 0 and Bag.slots == [["carpa", 3]], "arquivo com valores errados: %s" % [Bag.slots])
	Bag.earn(50)
	Game.fresh()
	check(Bag.coins == 0 and Bag.slots.is_empty(), "novo jogo comeca com a bolsa vazia")


func _world(map: String) -> void:
	Game.map = map
	Game.door = ""
	Game.carry = {}
	var g: Game = load("res://scenes/main.tscn").instantiate()
	root.add_child(g)
	for i in 12:
		await physics_frame
	_reach(g, map)
	await _pick_and_drop(g)
	if map == "abrigo":
		await _sale(g)
	g.queue_free()
	paused = false
	for i in 4:
		await process_frame


## Cada achado: no chao de verdade, sem nada por cima, e com lugar para o samurai.
func _reach(g: Game, map: String) -> void:
	var space := g.get_world_3d().direct_space_state
	var list: Array = {"": Gather.VALE, "abrigo": Gather.VILA + Gather.RIO, "caverna": Gather.CAVERNA, "pedras": Gather.PEDRAS}[map]
	check(g.gather.spots.size() == list.size(), "%s: %d achados de %d" % [map, g.gather.spots.size(), list.size()])
	var nav := g.encounters.nav
	var start := nav.nearest(g.player.global_position)
	for i in g.gather.spots.size():
		var l := g.gather.spots[i]
		var at := l.global_position
		var tag := "%s %s (%.0f, %.0f)" % [map if map else "vale", l.id, at.x, at.z]
		var wet: bool = map == "abrigo" and i >= Gather.VILA.size()
		var want := Vector2(list[i][1], float(list[i][2]) - (Abrigo.shore(list[i][1]) if wet else 0.0))
		check(want.distance_to(Vector2(at.x, at.z)) < 9.0, "%s foi parar a %.1f m do lugar pensado" % [tag, want.distance_to(Vector2(at.x, at.z))])
		var down := PhysicsRayQueryParameters3D.create(at + Vector3.UP * 1.5, at + Vector3.DOWN * 2.0, 1)
		var hit := space.intersect_ray(down)
		check(not hit.is_empty() and absf(hit["position"].y - at.y) < 0.35, "%s: chao a %s do achado" % [tag, "%.2f m" % (hit["position"].y - at.y) if hit else "nada"])
		var body := SphereShape3D.new()
		body.radius = 0.3
		var free := 0
		for k in 8:  # em volta tem de caber alguem
			var q := PhysicsShapeQueryParameters3D.new()
			q.shape = body
			q.collision_mask = 1
			q.transform.origin = at + Vector3(sin(k * PI / 4), 0, cos(k * PI / 4)) * 1.1 + Vector3.UP * 1.0
			free += 1 if space.intersect_shape(q, 1).is_empty() else 0
		check(free >= 3, "%s: so %d lados livres" % [tag, free])
		if not wet and l.once != "coracao_camara":  # a pe, de alguma das margens (o coracao: pelo tunel alagado, ver tunnel_test)
			var ends := [start] + g.valley.arrivals.values().map(func(a: Array) -> Vector2i: return nav.nearest(a[0]))
			check(ends.any(func(from: Vector2i) -> bool: return nav.grid.get_id_path(from, nav.nearest(at)).size() > 1), "%s: sem caminho ate ele" % tag)
		if wet:
			check(at.y < -1.0, "%s devia estar debaixo d'agua (y %.2f)" % [tag, at.y])


## Pega um achado, enche a bolsa e derruba um inimigo.
func _pick_and_drop(g: Game) -> void:
	Bag.reset()
	var l := g.gather.spots[0]
	var id := l.id
	var n: int = l.gifts[id]
	g._take(l)
	check(Bag.count(id) == n and l.taken and not l.visible, "pegar %s foi para a bolsa" % id)
	for x in g.gather.spots:  # minerio e tesouro acabam; o que e da natureza volta a crescer
		check(x.grows() == (Goods.ITEMS[x.id]["kind"] == Goods.WILD), "volta a crescer: " + x.id)
	Bag.slots = []
	Bag.add("idolo_jade", Bag.SLOTS)
	var l2 := g.gather.spots[1]
	check(not g._room_for(l2.id), "bolsa cheia recusa")
	Bag.take("idolo_jade", 1)
	Bag.add(l2.id, int(Goods.ITEMS[l2.id]["stack"]) - 1)
	l2.gifts = {l2.id: 3}
	g._take(l2)
	check(not l2.taken and l2.gifts[l2.id] == 2 and l2.visible, "o que nao coube fica no chao: %s" % l2.gifts)
	Bag.reset()
	for style: String in Gather.DROPS:
		check(Enemy.STYLES.has(style), "inimigo que nao existe: " + style)
		for i in 20:
			var got := g.gather.spoils(style)
			check(int(got[Goods.COINS]) >= int(Gather.DROPS[style][0]) and int(got[Goods.COINS]) <= int(Gather.DROPS[style][1]), "moedas fora da faixa")
	if g.valley.peaceful:
		return
	var at: Vector3 = g.player.global_position + Vector3(2, 0.1, 0)
	var e := g.spawn_enemy("ronin", at)
	for i in 6:
		await physics_frame
	var before := g.loots.size()
	g._on_enemy_died(e)
	for i in 110:
		await physics_frame
	check(g.loots.size() == before + 1 and g.loots[-1].look == "trouxa", "o inimigo deixou a trouxa")
	if g.loots[-1].look == "trouxa":
		g._take(g.loots[-1])
		check(Bag.coins >= int(Gather.DROPS["ronin"][0]), "moedas da trouxa no saldo")


func _sale(g: Game) -> void:
	var m: Merchant = (g.valley as Abrigo).merchant
	Bag.reset()
	g.player.global_position = m.to_global(Vector3(0, 0.1, 1.7))
	g.player.velocity = Vector3.ZERO
	for i in 30:
		await physics_frame
	check(g.near_merchant == m and g.controls.use_visible, "a mao aparece diante do balcao")
	for l in g.loots:
		check(l.global_position.distance_to(m.to_global(Vector3(0, 0, 1.7))) > 3.0, "achado em cima da banca")
	Bag.add("carpa", 6)
	Bag.add("ferro", 4)
	Bag.add("anel_rubi", 1)
	Arms.owned.append(Arms.LION_AXE)
	g.player.wield(Arms.LION_AXE)
	Materials.have[Materials.PEARL] = 1
	g.player.ammo["shuriken_8"] = 5
	g.player.equip("shuriken_8")
	g.remedies = 2
	g._on_button("use")
	await process_frame
	check(g.shop != null and paused and not g.hud.visible, "a venda abriu e o jogo parou")
	if g.shop == null:
		return
	var s := g.shop
	var ids := Shop.stock(g).map(func(x: Array) -> String: return x[0])
	check("katana" not in ids and "carpa" in ids and Arms.LION_AXE in ids and "remedio" in ids and Materials.PEARL in ids, "lista da venda: %s" % [ids])
	check(s.cards.size() == ids.size(), "um quadrinho por item")
	s.pick("carpa")
	s._amount(99)
	check(s.many == 6, "nao passa do que tem")
	s._sell()
	check(Bag.coins == 72 and Bag.count("carpa") == 0 and not s.cards.has("carpa"), "vendeu 6 carpas por 72 (saldo %d)" % Bag.coins)
	s.pick("anel_rubi")
	s._sell()
	check(Bag.coins == 72 and Bag.count("anel_rubi") == 1, "raro pede confirmacao")
	s._sell()
	check(Bag.coins == 157 and Bag.count("anel_rubi") == 0, "segundo toque vende o raro")
	s._sell_commons()
	check(Bag.coins == 189 and Bag.count("ferro") == 0 and g.remedies == 2 and g.player.ammo["shuriken_8"] == 5, "comuns da bolsa, sem mexer em armas e ervas")
	check(Shop.sell(g, "shuriken_8", 5) == 5 and g.player.equipped == "", "vendeu a arma da mao e ela foi solta")
	check(Shop.sell(g, Arms.LION_AXE, 1) == 350 and not Arms.has(Arms.LION_AXE) and Arms.wielded == Arms.KATANA and Materials.found.has("machado"), "vendeu o machado e voltou a katana")
	check(Shop.sell(g, Arms.KATANA, 1) == 0 and Shop.sell(g, "carpa", 1) == 0 and Shop.sell(g, "remedio", -1) == 0, "vendas impossiveis nao dao moedas")
	check(Shop.sell(g, Materials.PEARL, 1) == 400 and Shop.sell(g, "remedio", 2) == 12, "perola e ervas")
	var all := Bag.coins
	check(all == 956, "saldo final %d" % all)
	s.close()
	await process_frame
	await process_frame
	check(not paused and g.shop == null and g.hud.visible and g.player.visible and g.rig.cam.current, "fechou e o jogo voltou")
	# aba Bolsa: comer e jogar fora
	Bag.add("carpa", 2)
	g.player._set_hp(40.0)
	g._toggle_inventory()
	g.inv_panel.show_tab("bolsa")
	g.inv_panel.refresh()
	g.inv_panel._eat()
	check(Bag.count("carpa") == 1 and g.player.hp > 40.0, "comer o peixe cura")
	g.inv_panel._throw_away()
	check(Bag.count("carpa") == 1, "jogar fora pede confirmacao")
	g.inv_panel._throw_away()
	check(Bag.count("carpa") == 0, "segundo toque joga fora")
	g._toggle_inventory()
	# salva e carrega
	Bag.add("lagrima", 2)
	g.player.ammo["kunai_classica"] = 3
	check(g.save_game(), "salvou")
	Game.fresh()
	check(SaveGame.restore() and Bag.coins == all and Bag.count("lagrima") == 2 and Materials.found.has("machado") and Game.map == "abrigo", "a partida volta igual")
	check(int(Game.carry["ammo"]["kunai_classica"]) == 3 and Game.carry["remedies"] == 0, "municao e ervas gravadas")
	Game.carry = {}
