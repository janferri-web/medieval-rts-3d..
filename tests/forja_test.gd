extends SceneTree
## Forja: entrar andando, falar com o ferreiro, comprar, vender, efeito das
## melhorias, moedas dos inimigos e flecha de fogo.
## Uso: godot --headless --fixed-fps 60 -s res://tests/forja_test.gd

var ok := 0
var bad := 0
var game: Game
var p: Player


func check(what: String, good: bool, more := "") -> void:
	if good:
		ok += 1
	else:
		bad += 1
	print("  %s %s %s" % ["ok  " if good else "FALHOU", what, more])


func steps(n: int) -> void:
	for i in n:
		await physics_frame


func _initialize() -> void:
	run()


func run() -> void:
	await process_frame
	Purse.reset()
	game = load("res://scripts/arena/test_mode.gd").new()
	root.add_child(game)
	await steps(20)
	p = game.player
	check("sem forja por perto, sem mao", game.near_keeper == null)
	game.go_forge()
	await steps(20)
	var s := game.smithy
	check("moedas para experimentar", Purse.coins == 1000)
	check("chega fora, de frente para a porta", not s.inside(p.global_position) and p.is_on_floor(), str(s.to_local(p.global_position)))
	# entra andando
	var into := s.global_basis * Vector3(0, 0, -1)
	game.rig.yaw = atan2(-into.x, -into.z)
	game.controls.move = Vector2(0, -1)
	for i in 300:
		await physics_frame
		if game.near_keeper != null:
			break
	game.controls.move = Vector2.ZERO
	await steps(30)
	check("entrou pela porta andando", s.inside(p.global_position), str(s.to_local(p.global_position)))
	check("camera de dentro de casa", game.rig.indoor)
	check("a mao aparece perto do ferreiro", game.near_keeper != null and game.controls.use_visible)
	check("piso firme", absf(s.to_local(p.global_position).y) < 0.05)
	# o ferreiro trabalha
	var hits := [0]
	s.smith.struck.connect(func(_a): hits[0] += 1)
	await steps(420)
	check("ferreiro bate o ferro", hits[0] >= 3, str(hits[0]))
	# loja
	var hud := game.hud.get_children().map(func(c): return c.visible if c is CanvasItem else null)
	game._on_button("use")
	await process_frame
	check("abre a loja e para o jogo", game.shop.visible and paused and s.cam.current)
	check("so a loja na tela", game.hud.get_children().all(func(c): return not (c is CanvasItem) or c == game.shop or not c.visible))
	var shop := game.shop
	for t: Array in ShopMenu.FORGE_TABS:
		shop.show_tab(t[0])
		check("aba %s tem itens e modelo" % t[1], shop.rows.size() > 0 and shop.piece.visible)
	check("nivel 2 pede o nivel 1", shop.state("fio_2") == "antes" and not shop.purchase("fio_2") and Purse.edge == 0)
	check("compra o fio", shop.purchase("fio_1") and Purse.edge == 1 and Purse.coins == 850)
	var blade: MeshInstance3D = p.samurai.katana.find_children("*", "MeshInstance3D", true, false)[0]
	check("a katana muda de aparencia", blade.get_surface_override_material(0) != null)
	check("nao compra duas vezes", shop.state("fio_1") == "tem" and not shop.purchase("fio_1"))
	hits[0] = 0
	for i in 260:
		await process_frame
	check("ferreiro bate com o jogo parado", hits[0] == 3, str(hits[0]))
	var had := int(p.ammo["kunai_classica"])
	check("compra kunais", shop.purchase("kunai_classica") and int(p.ammo["kunai_classica"]) == mini(had + 3, Throwables.ITEMS["kunai_classica"]["max"]) and Purse.coins == 820)
	p.ammo["kunai_classica"] = Throwables.ITEMS["kunai_classica"]["max"]
	check("bolsa cheia nao gasta moedas", shop.state("kunai_classica") == "cheio" and not shop.purchase("kunai_classica") and Purse.coins == 820)
	game.remedies = 0
	check("compra erva", shop.purchase("remedio") and game.remedies == 1)
	check("compra arco e lanca", shop.purchase("arco") and shop.purchase("lanca") and Purse.bow and Purse.lance and Purse.coins == 90)
	check("compra flechas de fogo", shop.purchase("flechas_fogo") and Purse.fire == 10 and Purse.coins == 30)
	check("sem moedas nao compra", not shop.purchase("shuriken_gigante") and Purse.coins == 30)
	Purse.fish = {"carpa": 2, "dourada": 1}
	Purse.goods = {"elmo": 1, "ferradura": 3}
	shop.show_tab("vender")
	check("ferreiro compra ferro, nao peixe", shop.rows.has("v:achado:elmo") and not shop.rows.has("v:peixe:carpa"))
	check("vende um", shop.purchase("v:achado:ferradura") and Purse.coins == 36 and Purse.goods["ferradura"] == 2)
	check("vende o monte", shop.purchase("v:achado:ferradura", true) and Purse.coins == 48 and not Purse.goods.has("ferradura") and not shop.rows.has("v:achado:ferradura"))
	check("nao vende o que nao tem", not shop.purchase("v:achado:ferradura") and Purse.coins == 48)
	shop.closed.emit()
	await steps(3)
	check("fecha e volta ao jogo", not shop.visible and not paused and game.rig.cam.current and p.visible)
	var after := game.hud.get_children().filter(func(c): return c != shop).map(func(c): return c.visible if c is CanvasItem else null)  # a loja so nasce ao abrir
	check("a tela volta como estava", hud == after, "" if hud == after else str(hud, after))
	# efeitos
	game.go_field("malhado")
	await steps(10)
	var lost := []
	for lv: int in [0, 3]:
		Purse.edge = lv
		var e := game.spawn_enemy("ronin", p.global_position + Vector3(0, 0.1, -1.4))
		await steps(3)
		var before := e.hp
		p.crit_attack = false
		p._deliver(e, Vector3(0, 0, -1), 1.0)
		lost.append(before - e.hp)
		e.queue_free()
		game.targets.erase(e)
		await steps(2)
	check("katana melhorada tira 50% a mais", lost[0] > 0.0 and is_equal_approx(lost[1], lost[0] * 1.5), str(lost))
	var foe := game.spawn_enemy("ronin", p.global_position + Vector3(3, 0.1, -6))
	await steps(3)
	var hp := foe.hp
	Burn.start(foe)
	Burn.start(foe)
	await steps(280)
	check("fogo queima e apaga", is_equal_approx(hp - foe.hp, Burn.DAMAGE * Burn.TIME) and foe.get_node_or_null("Fogo") == null, str(hp - foe.hp))
	Purse.coins = 0
	foe._damage(9999.0)
	for i in 400:
		await physics_frame
		if Purse.coins == Purse.worth(foe):
			break
	check("inimigo morto da moedas", Purse.coins == Purse.worth(foe) and Purse.coins > 0, str(Purse.coins))
	check("contador aparece e some", game.coin_box.visible)
	await steps(200)
	check("contador sumiu", not game.coin_box.visible)
	# a arma do chefe cai e se pega com a mao
	Purse.goods = {}
	var boss := game.spawn_enemy("bebado", p.global_position + Vector3(0, 0.1, -3))
	await steps(5)
	boss._damage(9999.0)
	await steps(120)
	var drop: Loot = game.loots.back() if not game.loots.is_empty() else null
	check("chefe deixa a arma no chao", drop != null and drop.look == "venda" and drop.id == "katana_gasta" and not boss.samurai.katana.visible)
	if drop:
		p.global_position = drop.global_position + Vector3(0, 0.05, 1.0)
		await steps(10)
		game._on_button("use")
		await steps(150)
		check("arma recolhida para vender", Purse.goods.get("katana_gasta", 0) == 1, str(Purse.goods))
	for id: String in Goods.ITEMS:
		var n := Goods.lying(id)
		var box := Goods.box_of(n)
		check("achado deitado: " + id, absf(box.position.y - 0.012) < 0.01 and box.size.y < 0.34, str(box.size))
		n.free()
	Purse.reset()
	check("partida nova zera tudo", Purse.coins == 0 and Purse.edge == 0 and Purse.fire == 0 and not Purse.lance)
	print("%d ok, %d falhas" % [ok, bad])
	quit(1 if bad else 0)
