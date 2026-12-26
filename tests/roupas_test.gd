extends SceneTree
## Alfaiataria: entrar andando, comprar, vestir, o que cada peca muda na luta,
## guardar no jogo salvo e vestir pela bolsa.
## Uso: godot --headless --fixed-fps 60 -s res://tests/roupas_test.gd

const FILE := "user://teste_roupas.json"
var ok := 0
var bad := 0
var game: Game
var p: Player


func check(what: String, good: bool, more: Variant = "") -> void:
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


func walk(to: Vector3, most := 400) -> bool:
	for i in most:
		var d := to - p.global_position
		if Vector2(d.x, d.z).length() < 0.4:
			game.controls.move = Vector2.ZERO
			return true
		game.rig.yaw = atan2(d.x, d.z) + PI
		game.controls.move = Vector2(0, -1)
		await physics_frame
	game.controls.move = Vector2.ZERO
	return false


func only(list: Array) -> void:
	Wardrobe.reset()
	for id: String in list:
		if not Wardrobe.has(id):
			Wardrobe.owned.append(id)
		if not Wardrobe.on(id):
			Wardrobe.wear(id)
	p.dress()


func _initialize() -> void:
	Game.fresh()
	Game.map = "abrigo"
	SaveGame.path = FILE
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	run()


func body_mesh() -> MeshInstance3D:
	return Garments._skin(p.samurai)


func worn_node(slot: String) -> Node:
	return p.samurai.skeleton.get_node_or_null("Veste_" + slot)


func run() -> void:
	await steps(10)
	p = game.player
	var shops := game.keepers.filter(func(k): return k is TailorShop)
	check("alfaiataria na vila", shops.size() == 1)
	var s: TailorShop = shops[0]
	var born := body_mesh().mesh
	check("comeca com a armadura de sempre", Wardrobe.on("laca") and Wardrobe.speed() == 1.0 and Wardrobe.harm() == 1.0 and Wardrobe.dodge() == 1.0)
	# o chao da rua nao entra no salao
	var worst := -9.0
	for x in 19:
		for z in 17:
			var q: Vector3 = s.global_transform * Vector3(lerpf(-5.0, 5.0, x / 18.0), 0, lerpf(-4.0, 4.3, z / 16.0))
			worst = maxf(worst, game.valley.ground(q.x, q.z) - q.y)
	check("rua abaixo do piso", worst < -0.02, worst)
	await put(s.to_global(Vector3(0, -1.4, 9.4)))
	var way := await walk(s.to_global(Vector3(0, 0, 2.6)))
	check("entra da rua andando", way and s.inside(p.global_position), s.to_local(p.global_position))
	await steps(20)
	check("camera de casa", game.rig.indoor and game.room == "alfaiataria", game.room)
	check("de perto ela aparece", s.tailor.visible and s.inner.visible)
	way = await walk(s.to_global(TailorShop.COUNTER + Vector3(0.2, 0, 1.1)))
	await steps(10)
	check("fala com a alfaiate", way and game.near_keeper == s and game.controls.use_visible, s.to_local(p.global_position))
	game._on_button("use")
	await process_frame
	var m := game.shop
	check("abre com as dez abas", m.visible and s.cam.current and m.tabs.keys() == ["traje", "tronco", "pernas", "cintura", "bracos", "pes", "cabeca", "rosto", "costas", "amuleto"], m.tabs.keys())
	var book := game.shop as TailorMenu
	var seen := {}
	var spill := []
	for slot: String in m.tabs:
		m.show_tab(slot)
		for q in book.book(slot).size():
			for id: String in m.rows:
				seen[id] = true
				m.pick(id)
				for f in 2:
					await process_frame
				# nenhum texto sai do cartao nem da ficha
				for l: Label in (m.rows[id][0] as Control).find_children("*", "Label", true, false):
					if l.size.x > (m.rows[id][0] as Control).size.x + 0.5 or l.get_line_count() * l.get_line_height() > 66:
						spill.append(id + ": " + l.text)
				if book.ficha.get_combined_minimum_size().y > book.ficha.size.y + 0.5 and book.ficha.size.y > book.size.y - TailorMenu.TOP - 65 or book.ficha.size.x > 263.0 or book.ficha.position.y + book.ficha.size.y > book.size.y - 10.0:
					spill.append("ficha " + id)
			book.flip(1)
	check("mostra todas as pecas", seen.size() == Wardrobe.WARES.size(), seen.size())
	for b: Control in m.tabs.values():  # os nomes das abas cabem todos na folha
		if b.position.x + b.size.x > book.tabs_row.size.x + 0.5 or book.tabs_row.position.x + book.tabs_row.size.x > book.bar.position.x + 0.5 or b.get_combined_minimum_size().x > b.size.x + 0.5:
			spill.append("aba " + b.name)
	check("nenhum texto fora do lugar", spill.is_empty(), spill)
	Purse.coins = 100
	check("sem moedas nao leva", not m.purchase("viajante") and not Wardrobe.has("viajante"))
	Purse.coins = 5000
	for id: String in Wardrobe.WARES:
		if not Wardrobe.ready(id):
			check("em breve nao vende: " + id, m.state(id) == "breve" and not m.purchase(id) and Purse.coins == 5000)
	check("compra e ja veste", m.purchase("viajante") and Purse.coins == 4880 and Wardrobe.on("viajante") and not m.purchase("viajante"))
	m.purchase("kabuto")
	m.purchase("capa")
	check("corpo e pecas trocados", body_mesh().mesh != born and worn_node("cabeca") != null and worn_node("costas") != null and worn_node("rosto") == null)
	check("cabeca com o material do samurai", body_mesh().mesh.get_surface_count() == 2 and body_mesh().get_surface_override_material(1) != null)
	m.closed.emit()
	await steps(5)
	check("fecha e sai andando", not m.visible and await walk(s.to_global(Vector3(0, 0, 2.6))) and await walk(s.to_global(Vector3(0, 0, 9.0))))
	# o jogo salvo
	var kept := JSON.stringify(Wardrobe.pack())
	Wardrobe.reset()
	Wardrobe.unpack(JSON.parse_string(kept))
	check("volta vestido do jogo salvo", Wardrobe.on("viajante") and Wardrobe.on("kabuto") and Wardrobe.on("capa") and Wardrobe.owned.size() == 4, Wardrobe.worn)
	Wardrobe.unpack({"owned": ["kabuto", "nada", 3, "leao"], "worn": {"cabeca": "barbuta", "traje": "general", "rosto": "kabuto"}})
	check("arquivo estranho nao quebra", Wardrobe.on("laca") and not Wardrobe.has("nada") and not Wardrobe.worn.has("cabeca") and not Wardrobe.worn.has("rosto"), Wardrobe.worn)
	# peso, defesa e luta
	var foe := Node3D.new()
	root.add_child(foe)
	var open := s.to_global(Vector3(0, -1.4, 10.0))
	var got := {}
	for set: Array in [["leve", ["viajante"]], ["meio", []], ["pesado", ["general"]]]:
		only(set[1])
		await put(open)
		p.hp = Player.MAX_HP
		foe.global_position = p.global_position + p.forward()
		p.take_hit(foe, 20.0, false)
		var lost: float = Player.MAX_HP - p.hp
		await put(open)
		var from := p.global_position
		p.facing = s.global_rotation.y + PI / 2
		p.move_input = Vector2.ZERO
		p._start_dodge()
		var anim: String = p.samurai.anim.current_animation
		var safe := 0
		for i in 40:
			await physics_frame
			if p.is_invulnerable():
				safe += 1
		got[set[0]] = [lost, from.distance_to(p.global_position), safe, anim]
	print("    dano, esquiva (m), quadros a salvo: ", got)
	check("pesado leva menos, leve leva mais", got["leve"][0] > got["meio"][0] * 1.3 and got["pesado"][0] < got["meio"][0] * 0.6)
	check("leve esquiva longe, pesado da um passo", got["leve"][1] > got["meio"][1] * 1.1 and got["pesado"][1] < got["meio"][1] * 0.55)
	check("pesado fica menos tempo a salvo", got["pesado"][2] < got["meio"][2] * 0.65)
	only(["general"])
	await put(open)
	p.hp = Player.MAX_HP
	p._enter(Player.State.ATTACK)
	p.take_hit(foe, 10.0, false)
	check("pesado nao para o ataque com golpe fraco", p.state == Player.State.ATTACK and p.hp < Player.MAX_HP)
	p.take_hit(foe, 25.0, true)
	check("golpe forte ainda derruba", p.state != Player.State.ATTACK)
	only(["general", "kabuto", "manto_lobo"])
	check("limites do peso", Wardrobe.speed() >= 0.75 and Wardrobe.harm() >= 0.4 and Wardrobe.heavy(), [Wardrobe.speed(), Wardrobe.harm()])
	only(["viajante", "pluma"])
	check("o mais leve de todos", Wardrobe.speed() <= 1.15 and Wardrobe.speed() > 1.1, Wardrobe.speed())
	only(["dente"])
	check("dente de lobo abre a janela do aparo", p.parry_window() > Player.PARRY_WINDOW and Wardrobe.power() < 1.0)
	# corrida de verdade
	var runs := {}
	for set: Array in [["leve", ["viajante"]], ["pesado", ["general"]]]:
		only(set[1])
		await put(open)
		p.hp = Player.MAX_HP
		await steps(50)
		var a := s.global_transform.basis.x
		game.rig.yaw = atan2(a.x, a.z) + PI
		game.controls.move = Vector2(0, -1)
		await steps(25)
		runs[set[0]] = Vector2(p.velocity.x, p.velocity.z).length()
		game.controls.move = Vector2.ZERO
		await steps(20)
	check("corre conforme o peso", runs["leve"] > runs["pesado"] * 1.3, runs)
	# elmo fechado guarda a mascara; tirar as pecas
	only(["mascara_oni", "barbuta"])
	check("barbuta esconde a mascara", worn_node("cabeca") != null and worn_node("rosto") == null)
	Wardrobe.wear("barbuta")
	p.dress()
	check("tirou o elmo, a mascara volta", worn_node("cabeca") == null and worn_node("rosto") != null)
	check("sem elmo, o corpo e o de sempre", body_mesh().mesh == born)
	# pela bolsa
	only(["capuz"])
	var inv := game.inv_panel
	game._toggle_inventory()
	for i in 5:
		await process_frame
	check("bolsa aberta", inv.visible)
	inv.pick("capuz")
	inv._act()
	check("tira o capuz pela bolsa", not Wardrobe.on("capuz") and worn_node("cabeca") == null)
	inv._act()
	check("veste de novo pela bolsa", Wardrobe.on("capuz") and worn_node("cabeca") != null)
	Game.fresh()
	check("partida nova volta ao comeco", Wardrobe.owned == [Wardrobe.START] and Wardrobe.worn == {"traje": Wardrobe.START}, Wardrobe.pack())
	print("%d ok, %d falhas" % [ok, bad])
	quit(1 if bad else 0)
