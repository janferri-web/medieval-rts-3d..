extends SceneTree
## Caca: sorteios, sentidos, fuga, ataques, corpos, venda, caderno e jogo salvo.
## Uso: godot --headless --fixed-fps 60 -s res://tests/fauna_test.gd [-- parte ...]
## Partes: contas ariscos bravos fera colheita mundo salvar (rode em paralelo).

const PARTS := ["dojo", "contas", "ariscos", "bravos", "fera", "colheita", "mundo", "salvar"]
const FILE := "user://teste_fauna_%d.json"
const SPOT := Vector3(66, 0, -166)  # campo aberto no pasto

var fails := 0
var done := false  # a parte chegou ao fim (um erro no meio nao passa batido)
var g: Game
var f: Fauna
var p: Player


func check(ok: bool, msg: String, more: Variant = "") -> void:
	print("%s %s %s" % ["ok    " if ok else "FALHA", msg, more])
	if not ok:
		fails += 1


func steps(n: int) -> void:
	for i in n:
		await process_frame


func secs(t: float) -> void:
	await steps(int(t * 60))


func _initialize() -> void:
	RenderingServer.render_loop_enabled = false
	SaveGame.path = FILE % OS.get_process_id()
	Diary.path = "user://teste_fauna_andamento_%d.txt" % OS.get_process_id()
	var want := OS.get_cmdline_user_args()
	for part: String in PARTS:
		if want.is_empty() or part in want:
			print("== ", part)
			done = false
			await call(part)
			check(done, part + " foi ate o fim")
	for e in ["", ".antes", ".novo"]:
		if FileAccess.file_exists(SaveGame.path + e):
			DirAccess.remove_absolute(SaveGame.path + e)
	if FileAccess.file_exists(Diary.path):
		DirAccess.remove_absolute(Diary.path)
	print("RESULTADO: %d falhas" % fails)
	quit(1 if fails else 0)


func open_game(hour := 12.0) -> void:
	Game.fresh()
	Game.party = "teste"
	Game.map = "abrigo"
	Game.hour = hour
	Styles.learned.append("arco")
	FaunaLog.reset()
	change_scene_to_file("res://scenes/main.tscn")
	await steps(30)
	g = current_scene as Game
	f = g.fauna
	p = g.player
	f.frozen = true


func put(at: Vector3, face := 0.0) -> void:
	p.global_position = Vector3(at.x, g.valley.ground(at.x, at.z) + 0.05, at.z)
	p.velocity = Vector3.ZERO
	p.facing = face
	g.rig.yaw = face + PI
	p._enter(Player.State.MOVE)
	g.controls.move = Vector2.ZERO
	p._set_hp(Player.MAX_HP)
	p.cure()
	await steps(20)


func bring(kind: String, dist: float, pale := false) -> Beast:
	for b: Beast in f.beasts.duplicate():
		f._store(b)
	await steps(2)
	f.land = "A21"
	var at := Vector3(SPOT.x, 0, SPOT.z - dist)
	at.y = f.floor_y(at.x, at.z)
	var m := {"id": FaunaLog.next_id, "hp": float(FaunaData.SPECIES[kind]["hp"]), "state": "vivo", "runs": 0}
	FaunaLog.next_id += 1
	var b := f.spawn(kind, at, m, pale, "A21")
	b.yaw = PI  # de costas para o samurai
	b._act = "olha"
	b._act_t = 99.0
	return b


## O que tampa a vista entre os dois (para entender uma falha).
func _block(b: Beast) -> Dictionary:
	return f.get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(b.rig.at("Head"), p.global_position + Vector3.UP * 1.25, 1))


## Um tiro de flecha neste ponto do corpo.
func arrow(b: Beast, where := "tronco", power := 1.36) -> void:
	b._spot = {"zone": where, "arrow": true}
	b.hit(Vector3(0, 0, -1), power)


# ------------------------------------------------------------------ Modo Teste

func dojo() -> void:
	Game.fresh()
	change_scene_to_file("res://scenes/dojo.tscn")
	await steps(30)
	g = current_scene as Game
	p = g.player
	for kind: String in FaunaData.SPECIES.keys() + ["corco_branco"]:
		g.go_wild(kind)
		await secs(2.5)
		f = g.fauna
		check(f.beasts.size() == 1 and not f.beasts[0].is_dead() and p.is_on_floor(), "Modo Teste: " + kind, f.beasts.size())
	var b := f.beasts[0]
	arrow(b, "cabeca", 2.0)
	await secs(1.5)
	check(f.laid.size() == 1 and FaunaLog.bodies.is_empty(), "o corpo do teste nao vai para o jogo")
	p.global_position = b.global_position + Vector3(0, 0.1, 1.2)
	await steps(20)
	g._on_button("use")
	await secs(3.5)
	check(Purse.goods.has("pele_clara") and f.laid.is_empty(), "recolhe no Modo Teste", Purse.goods)
	g.pair = true
	g.go_wild("lobo")
	await secs(1.0)
	check(f.beasts.size() == 2 and f.dead.is_empty(), "par de lobos, sem o corpo antigo")
	g.clear_foes()
	check(f.beasts.is_empty(), "Tirar inimigos leva os bichos")
	for k: String in FaunaData.CAPTIONS:
		for q: String in FaunaData.SPECIES:
			check(not FaunaData.CAPTIONS[k].to_lower().contains(String(FaunaData.SPECIES[q]["name"]).to_lower().get_slice("-", 0)), "legenda sem nome de bicho: " + k)
	done = true


# ------------------------------------------------------------------ so contas

func contas() -> void:
	for land: String in FaunaData.TABLES:
		for per in 4:
			var got := {}
			var pairs := {}
			var white := 0
			var n := 6000
			for i in n:
				var d := FaunaLog.roll(land, i * 4 + per, "conta")
				got[d["who"]] = int(got.get(d["who"], 0)) + 1
				if d["n"] == 2:
					pairs[d["who"]] = int(pairs.get(d["who"], 0)) + 1
				white += 1 if d["white"] else 0
			var worst := 0.0
			var table: Array = FaunaData.TABLES[land][per]
			for e: Array in table:
				worst = maxf(worst, absf(float(got.get(e[0], 0)) / n * 100.0 - e[1]))
			check(worst < 2.0 and got.size() <= table.size() + 1, "%s %s segue a tabela" % [land, FaunaData.PERIOD_NAMES[per]], "desvio %.1f" % worst)
			for k: String in pairs:
				check(k in ["perdiz", "lobo"] and absf(float(pairs[k]) / got[k] - 0.25) < 0.05, "%s: um quarto em par" % k, float(pairs[k]) / got[k])
			if FaunaData.LANDS[land]["white"] and per in [0, 2]:
				check(absf(float(white) / got["corco"] - 0.1) < 0.04, "corco branco: um em dez", float(white) / got["corco"])
			else:
				check(white == 0, "sem corco branco aqui")
	Game.fresh()
	Game.party = "x"
	FaunaLog.reset()
	var a := FaunaLog.draw("A21")
	check(FaunaLog.draw("A21") == a and FaunaLog.roll("A21", FaunaLog.w, "x") == FaunaLog.roll("A21", FaunaLog.w, "x"), "o sorteio da janela nao muda")
	check(FaunaData.period(6.0) == 0 and FaunaData.period(12.0) == 1 and FaunaData.period(17.0) == 2 and FaunaData.period(22.0) == 3 and FaunaData.period(2.0) == 3, "periodos do dia")
	# o relogio andando e pulando
	Game.hour = 12.0
	FaunaLog.reset()
	var w := FaunaLog.w
	FaunaLog.tick(12.5)
	check(FaunaLog.w == w, "mesma janela")
	FaunaLog.tick(20.5)
	check(FaunaLog.w == w + 2, "dormir pula a janela do entardecer", FaunaLog.w - w)
	FaunaLog.tick(6.5)
	check(FaunaLog.w == w + 3, "amanheceu")
	# pausas depois do abate
	for e: Array in [["lebre", 1], ["corco", 2], ["javali", 5], ["ursa", 9], ["lince", 9]]:
		FaunaLog.reset()
		var m := {"id": 1}
		FaunaLog.fell("A22", m, e[0], false, Vector3.ZERO, 0, 1, false)
		check(int(FaunaLog.rest["A22|" + e[0]]) == FaunaLog.w + e[1], "%s volta em %d janela(s)" % e)
	# especie em pausa: a janela fica vazia, sem novo sorteio
	FaunaLog.reset()
	var full := 0
	while FaunaLog.roll("A21", FaunaLog.w, Game.party)["who"] != "lebre":
		FaunaLog.w += 1
		full += 1
	FaunaLog.rest["A21|lebre"] = FaunaLog.w + 1
	check(FaunaLog.draw("A21")["who"] == "", "lebre em pausa: vazio", full)
	# colheita: bolsa cheia, uma vez so
	FaunaLog.reset()
	Purse.goods = {"carne_caca": FaunaData.STACK - 1}
	var b := FaunaLog.fell("A21", {"id": 5}, "corco", false, Vector3.ZERO, 0, 1, true)
	check(b["loot"] == {"carne_caca": 3, "couro_corco": 1}, "tiro limpo: uma carne a mais", b["loot"])
	var r := FaunaLog.collect(b)
	check(r[0] == {"carne_caca": 1, "couro_corco": 1} and r[1] == {"carne_caca": 2} and FaunaLog.bodies.size() == 1, "recolhe o que cabe e deixa o resto", r)
	Purse.goods.erase("carne_caca")
	FaunaLog.collect(b)
	check(Purse.goods["carne_caca"] == 2 and FaunaLog.bodies.is_empty() and FaunaLog.collect(b)[0].is_empty(), "o resto depois, e nunca duas vezes")
	var until := int(FaunaLog.fell("A21", {"id": 6}, "lebre", false, Vector3.ZERO, 0, 1, false)["until"])
	check(until - FaunaLog.w > 4, "o corpo fica mais de um dia")
	# corpos vencidos
	FaunaLog.w = until - 1
	FaunaLog.tick([6.0, 12.0, 17.0, 22.0][until % 4])
	check(FaunaLog.bodies.is_empty(), "corpo vencido some")
	# precos do documento, na moeda do jogo (peixe comum = 6 no lugar de 5)
	for e: Array in [["carne_pequena", 2], ["pele_lebre", 2], ["pena", 1], ["carne_caca", 4], ["couro_corco", 7], ["pele_raposa", 10], ["couro_javali", 8], ["presa_javali", 5], ["pele_lobo", 10],
			["dente_lobo", 4], ["pele_urso", 19], ["garra_urso", 8], ["pele_lince", 20], ["escama_vibora", 3], ["presa_vibora", 4], ["pele_clara", 22]]:
		check(int(Goods.ITEMS[e[0]]["price"]) == maxi(1, roundi(e[1] * Purse.FISH["ayu"] / 5.0)), "preco: " + e[0], Goods.ITEMS[e[0]]["price"])
	# jogo salvo estragado nao derruba
	FaunaLog.unpack({})
	FaunaLog.unpack({"version": 1, "draws": {"nada": {}, "A21": {"herd": 3}}, "bodies": [3, {"kind": "dragao"}], "book": {"dragao": {}}})
	check(FaunaLog.draws.is_empty() and FaunaLog.bodies.is_empty() and FaunaLog.book.is_empty(), "dados estragados: mata nova")
	done = true


# ------------------------------------------------------------------ sentidos e fuga

func ariscos() -> void:
	await open_game()
	# passo leve pela relva, por tras, ate 18 m: da tempo de puxar o arco
	await put(SPOT)
	var b := await bring("corco", 34.0)
	b.yaw = PI
	g.rig.yaw = 0.0  # stick para cima = -z
	p.press("sneak")
	p.sneaking = true
	g.controls.move = Vector2(0, -1)
	var top := 0.0
	var t := 0
	while p.global_position.distance_to(b.global_position) > 18.0 and t < 60 * 30:
		t += 1
		b.yaw = PI
		top = maxf(top, b.suspicion)
		await process_frame
	g.controls.move = Vector2.ZERO
	check(p.global_position.distance_to(b.global_position) <= 18.0 and b.state == "calmo", "corco: chega a 18 m pelas costas em passo leve", "%.0f s, suspeita %.0f, %s" % [t / 60.0, top, b.state])
	check(t / 60.0 > 9.0, "passo leve anda devagar")
	# de frente, andando: percebe e foge
	b.yaw = 0.0
	b._look = Vector2.ZERO
	g.controls.move = Vector2(0, -0.5)
	p.sneaking = false
	t = 0
	while b.state in ["calmo", "atento"] and t < 600:
		t += 1
		await process_frame
	check(b.state in ["foge", "sai"], "corco ve o samurai andando de frente e foge", "%.1f s" % (t / 60.0))
	g.controls.move = Vector2.ZERO
	var from := b.global_position
	await secs(5.0)
	var ran := from.distance_to(b.global_position) if is_instance_valid(b) else 99.0
	check(ran > 18.0, "fuga longa", "%.0f m" % ran)
	await put(SPOT)
	# corrida ouvida a 24 x 0,7 x 1,2 = 20 m
	for e: Array in [[18.0, true], [24.0, false]]:
		b = await bring("corco", e[0])
		b.suspicion = 0.0
		f.noise(p.global_position, "corrida", 0.7)
		check((b.suspicion > 0.0) == e[1], "corco %s a corrida na relva a %d m" % ["ouve" if e[1] else "nao ouve", int(e[0])])
	# pedra ou parede no meio: nao ve
	b = await bring("corco", 14.0)
	b.yaw = 0.0
	var wall := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	cs.shape = BoxShape3D.new()
	(cs.shape as BoxShape3D).size = Vector3(8, 8, 0.4)
	wall.add_child(cs)
	g.add_child(wall)
	wall.global_position = p.global_position + Vector3(0, 0, -5)
	await steps(5)
	b._sense(0.2)
	check(not b.seen_player, "pedra corta a visao")
	wall.queue_free()
	await steps(3)
	b._sense(0.2)
	check(b.seen_player, "sem a pedra, ve", _block(b))
	# noite: o corco ve menos, a raposa igual
	Game.hour = 22.0
	b = await bring("corco", 24.0)
	b.yaw = 0.0
	b._sense(0.2)
	check(not b.seen_player, "de noite o corco nao ve a 24 m")
	b = await bring("raposa", 24.0)
	b.yaw = 0.0
	b._sense(0.2)
	check(b.seen_player, "a raposa ve", _block(b))
	Game.hour = 12.0
	# a suspeita passa
	b = await bring("corco", 40.0)
	b.suspicion = 60.0
	b.yaw = PI
	b._quiet = 0.0
	await secs(4.5)
	check(b.suspicion < 15.0 and b.state == "calmo", "sem estimulo, volta a pastar", b.suspicion)
	# lebre: encolhe e dispara; perdiz: voa curto e avisa o corco
	b = await bring("lebre", 9.0)
	b.suspicion = 100.0
	b.last_seen = p.global_position
	await steps(8)
	check(b.state == "congela", "lebre se encolhe um instante", b.state)
	from = b.global_position
	await secs(1.2)
	check(b.state == "foge" and b._way.size() >= 1, "e dispara em ziguezague", b.state)
	await secs(4.0)
	check(is_instance_valid(b) and b.global_position.distance_to(from) > 8.0 and f.beasts.has(b), "pode ser reencontrada", "%.0f m" % b.global_position.distance_to(from))
	b = await bring("perdiz", 5.0)
	var deer := f.spawn("corco", b.global_position + Vector3(6, 0, -12), {"id": 900, "hp": 32.0, "state": "vivo"}, false, "A21")
	deer.yaw = PI
	b.suspicion = 100.0
	from = b.global_position
	await secs(0.9)
	check(b.state == "voa" and b.global_position.y > f.floor_y(b.global_position.x, b.global_position.z) + 0.4, "perdiz levanta voo", b.state)
	check(deer.suspicion >= 65.0, "e avisa o corco", deer.suspicion)
	await secs(3.0)
	var d := Vector2(b.global_position.x - from.x, b.global_position.z - from.z).length()
	check(b.state != "voa" and d > 5.0 and d < 24.0 and absf(b.global_position.y - f.floor_y(b.global_position.x, b.global_position.z)) < 0.05, "voo curto ate um chao de verdade", "%.0f m, %s" % [d, b.state])
	await put(SPOT)
	# raposa e lince vao embora sem brigar
	for k: String in ["raposa", "lince"]:
		b = await bring(k, 12.0)
		b.suspicion = 100.0
		b.last_seen = p.global_position
		await steps(5)
		check(b.state in ["foge", "sai"], k + " prefere fugir", b.state)
	# a mira e os golpes nao vao sozinhos para bicho manso
	b = await bring("corco", 2.0)
	check(Player.quarry(b) and p._auto_target() == Vector3.ZERO and not p._foe_near(), "sem mira automatica em bicho manso")
	done = true


# ------------------------------------------------------------------ territoriais

func until(cond: Callable, most: float) -> bool:
	for i in int(most * 60):
		if cond.call():
			return true
		await process_frame
	return cond.call()


func bravos() -> void:
	await open_game()
	await put(SPOT)
	# javali: avisa antes; quem recua nao apanha
	var b := await bring("javali", 10.0)
	b.yaw = 0.0
	b.suspicion = 70.0
	b.last_seen = p.global_position
	await steps(20)
	check(b.state == "avisa", "javali avisa a 10 m", b.state)
	await secs(4.0)
	check(b.state == "avisa" and p.hp == Player.MAX_HP, "e espera, sem investir")
	await put(SPOT + Vector3(0, 0, 14))
	check(await until(func() -> bool: return b.state in ["volta", "calmo"], 6.0), "recuar tres segundos acalma", b.state)
	# persistir: carga reta, da para sair de lado
	await put(SPOT)
	b = await bring("javali", 5.5)
	b.yaw = 0.0
	b.suspicion = 100.0
	b.last_seen = p.global_position
	var t0 := Time.get_ticks_msec()
	check(await until(func() -> bool: return b.state == "arma", 5.0), "ficar perto demais provoca a investida")
	check(await until(func() -> bool: return b.state == "golpe", 1.0) and b._from.distance_to(b.global_position) < 0.5, "prepara antes de correr")
	p.global_position += Vector3(2.6, 0, 0)
	var way := b._dir
	await until(func() -> bool: return b.state == "recupera", 3.0)
	check(p.hp == Player.MAX_HP and b._dir == way, "passo de lado: a carga passa reto", p.hp)
	check(b._from.distance_to(b.global_position) < 8.8, "carga de ate 8 m", b._from.distance_to(b.global_position))
	t0 = 0
	while b.state == "recupera" and t0 < 300:
		t0 += 1
		await process_frame
	check(t0 / 60.0 > 1.2, "e fica aberto depois", "%.1f s" % (t0 / 60.0))
	# parado na frente: apanha uma vez so
	await put(SPOT)
	b = await bring("javali", 5.5)
	b.yaw = 0.0
	b.suspicion = 100.0
	b.last_seen = p.global_position
	await until(func() -> bool: return b.state == "recupera", 8.0)
	check(p.hp < Player.MAX_HP and absf(Player.MAX_HP - p.hp - 24.0) < 1.0, "um golpe por investida", p.hp)
	# sobrevive a uma flecha e revida
	await put(SPOT)
	b = await bring("javali", 9.0)
	arrow(b)
	check(not b.is_dead() and b.state in ["avisa", "persegue", "arma"], "javali ferido reage", b.state)
	# limite do territorio
	await put(SPOT)
	b = await bring("javali", 8.0)
	arrow(b)
	b.home = b.global_position + Vector3(0, 0, -21)
	check(await until(func() -> bool: return b.state == "volta", 4.0), "nao passa do limite", b.state)
	# vibora: um bote curto, veneno, e nunca persegue
	await put(SPOT)
	b = await bring("vibora", 1.1)
	b.yaw = 0.0
	b.suspicion = 100.0
	b.last_seen = p.global_position
	await until(func() -> bool: return b.state == "recupera", 4.0)
	check(p.hp < Player.MAX_HP and p.poison_left > 0.0, "vibora: bote e veneno leve", p.hp)
	var here := b.global_position
	var left := p.poison_left
	await put(SPOT + Vector3(0, 0, 4))
	await secs(3.0)
	check(not is_instance_valid(b) or not b.hostile() and b.global_position.distance_to(p.global_position) > here.distance_to(p.global_position) - 0.5, "vibora nao persegue", left)
	# lince ferido de perto: um salto e some
	await put(SPOT)
	b = await bring("lince", 4.0)
	b.yaw = 0.0
	arrow(b, "pata")
	check(b.state == "arma", "lince ferido e encurralado se encolhe", b.state)
	await until(func() -> bool: return b.state in ["foge", "sai"], 4.0)
	check(b.state in ["foge", "sai"], "um salto e vai embora", b.state)
	check(g.save_block() == "", "bicho em fuga nao impede de salvar", g.save_block())
	done = true


func fera() -> void:
	await open_game()
	await put(SPOT)
	# ursa: aviso de longe, carga de susto, limite
	var b := await bring("ursa", 15.0)
	b.yaw = 0.0
	b.suspicion = 100.0
	b.last_seen = p.global_position
	await steps(30)
	check(b.state == "avisa" and b.rig.rear > 0.1, "ursa ergue-se e avisa a 15 m", b.state)
	check(g.save_block() != "", "nao salva com a ursa em cima", g.save_block())
	await secs(5.0)
	check(b.state == "avisa" and p.hp == Player.MAX_HP, "a 15 m nao ataca")
	await put(SPOT + Vector3(0, 0, -6.5))
	b.yaw = 0.0
	check(await until(func() -> bool: return b.state == "golpe", 6.0), "chegar a menos de 10 m provoca")
	await until(func() -> bool: return b.state == "recupera", 3.0)
	check(p.hp == Player.MAX_HP and b._bluffed, "a primeira investida e so susto", "%.1f m" % b.global_position.distance_to(p.global_position))
	check(await until(func() -> bool: return p.hp < Player.MAX_HP, 12.0), "insistir machuca", p.hp)
	# lobos em par: um de cada vez
	await put(SPOT)
	b = await bring("lobo", 8.0)
	var c := f.spawn("lobo", b.global_position + Vector3(4, 0, 0), {"id": 901, "hp": 52.0, "state": "vivo"}, false, "A21")
	c.leader = b
	for w: Beast in [b, c]:
		w.suspicion = 100.0
		w.last_seen = p.global_position
	var most := 0
	var hit := false
	for i in 60 * 14:
		await process_frame
		most = maxi(most, (1 if b.hostile() else 0) + (1 if c.hostile() else 0))
		hit = hit or p.hp < Player.MAX_HP
	check(most == 1 and hit, "par de lobos: um ataca, o outro rodeia", most)
	# sozinho desiste de quem se afasta
	await put(SPOT)
	b = await bring("lobo", 13.0)
	b.yaw = 0.0
	b.suspicion = 100.0
	b.last_seen = p.global_position
	await secs(1.0)
	check(b.state == "avisa", "lobo rosna a 13 m", b.state)
	await put(SPOT + Vector3(0, 0, 9))
	var closest := 99.0
	for i in 60 * 6:
		await process_frame
		closest = minf(closest, b.global_position.distance_to(p.global_position))
	check(b.state in ["volta", "calmo", "atento"] and p.hp == Player.MAX_HP, "e deixa ir quem recua", b.state)
	# morto o samurai, a fera larga
	p.hp = 1.0
	arrow(b)
	b.global_position = p.global_position + Vector3(0, 0, -3)
	await until(func() -> bool: return p.is_dead(), 10.0)
	await secs(5.0)
	check(not is_instance_valid(b) or not b.hostile(), "samurai caido: a fera para")
	done = true


# ------------------------------------------------------------------ abate, corpo, venda

func colheita() -> void:
	await open_game()
	await put(SPOT)
	p.wield(Arms.BOW)
	# flecha de verdade, com a mira livre no centro da tela
	var b := await bring("corco", 16.0)
	b.yaw = PI / 2
	b.set_process(false)
	Arms.bow = Arms.BOW
	p.wield(Arms.BOW)
	await secs(1.0)
	var n0 := Arms.arrows
	g.controls.held["square"] = true
	p.press("square")
	await secs(0.6)
	check(p.state == Player.State.AIM and p.lock_target == null and g.rig.shoulder, "mirando sem trava no corco", Player.State.keys()[p.state])
	for i in 90:  # leva o centro da tela ate o tronco
		var cam := g.rig.cam
		var mid := cam.get_viewport().get_visible_rect().size * 0.5
		var want := (b.bullseye() - cam.project_ray_origin(mid)).normalized()
		var have := cam.project_ray_normal(mid)
		g.rig.yaw += angle_difference(atan2(have.x, have.z), atan2(want.x, want.z)) * 0.3
		g.rig.pitch += (asin(want.y) - asin(have.y)) * 0.3
		await process_frame
	b.set_process(true)
	g.controls.held.erase("square")
	await secs(1.2)
	check(Arms.arrows == n0 - 1 and b.is_dead(), "uma flecha no tronco derruba o corco", "vida %.0f, golpes %d" % [b.hp, b.hits])
	check(not g.targets.has(b) and FaunaLog.bodies.size() == 1, "o corpo fica guardado")
	check(not FaunaLog.bodies.is_empty() and FaunaLog.bodies[0]["loot"].get("carne_caca", 0) == 3, "tiro limpo rende uma carne a mais", FaunaLog.bodies)
	if FaunaLog.bodies.is_empty():
		return
	# recolher com a mao; soltar no meio nao perde nada
	await put(b.global_position + Vector3(0, 0, 1.3), PI)
	check(g.near_act.is_valid() and g.controls.use_label == "Recolher", "a mao mostra Recolher", g.controls.use_label)
	var coins := Purse.coins
	g._on_button("use")
	await steps(10)
	p._enter(Player.State.MOVE)
	await secs(1.0)
	check(Purse.goods.is_empty() and FaunaLog.bodies.size() == 1, "interrompido: nada se perde")
	g._on_button("use")
	g._on_button("use")
	await secs(4.0)
	check(Purse.goods == {"carne_caca": 3, "couro_corco": 1} and FaunaLog.bodies.is_empty(), "recolhido uma vez", Purse.goods)
	check(Purse.coins == coins, "abater nao da moedas")
	check(g.help.text.contains("3 carnes de caça") and g.help.text.contains("1 couro de corço"), "diz o que entrou", g.help.text)
	# raspao na perna nao mata; lebre morre com uma
	b = await bring("corco", 12.0)
	arrow(b, "pata")
	check(not b.is_dead() and b.state in ["foge", "sai"], "raspao na perna: foge ferido", b.hp)
	arrow(b)
	check(b.is_dead() and not b.clean and FaunaLog.bodies[-1]["loot"]["carne_caca"] == 2, "depois da fuga nao ha premio")
	b = await bring("lebre", 12.0)
	arrow(b, "tronco", 1.0)
	check(b.is_dead(), "lebre cai com uma flecha")
	# todos tem corpo para a flecha achar, e ela fica presa nele
	for k: String in FaunaData.SPECIES:
		b = await bring(k, 10.0)
		b.suspicion = 0.0
		var life := b.hp
		var c := b.bullseye()
		var zona := b.zone(c)  # antes: ferido, ele sai do lugar
		var th := Thrown.launch(g, "flecha", Transform3D(Basis.IDENTITY, c + Vector3(0, 0.02, 2.0)), Vector3(0, 0, -46), g.targets)
		th.data = th.data.duplicate()
		th.data["power"] = 0.2
		await steps(12)
		check(b.hp < life and zona != "" and is_instance_valid(th) and th.get_parent() is BoneAttachment3D, "flecha acerta o tronco: " + k, "%s %.0f->%.0f" % [zona, life, b.hp])
	# espada na mao tambem alcanca
	b = await bring("lebre", 1.0)
	check(b.contains(b.global_position + Vector3(0, 0.4, 0)) and not b.contains(b.global_position + Vector3(0, 0.4, 0), 0.05), "a espada alcanca o bicho baixo; a flecha precisa acertar")
	# corpos vazios somem, os outros ficam
	check(f.dead.size() >= 2, "corpos em cena", f.dead.size())
	# mercado: aba Caca
	var shop := ShopMenu.new()
	shop.game = g
	var keeper := g.keepers.filter(func(k: Node3D) -> bool: return k is Merchant)
	check(not keeper.is_empty(), "ha um mercador")
	if not keeper.is_empty():
		g.hud.add_child(shop)
		shop.keeper = keeper[0]
		Purse.goods = {"carne_caca": 3, "pele_clara": 1, "ferradura": 1}
		shop.open(true)
		shop.show_tab("caca")
		check(shop.rows.size() == 2 and not shop.rows.has("v:achado:ferradura"), "a aba Caca so mostra caca", shop.rows.keys())
		shop.pick("v:achado:carne_caca")
		check(shop.buy.text == "Vender 1 por 5" and shop.all_b.text == "Todos por 15", "preco de um e do monte", shop.buy.text)
		coins = Purse.coins
		shop.purchase("v:achado:carne_caca")
		check(Purse.goods["carne_caca"] == 2 and Purse.coins == coins + 5, "vende uma parte")
		shop.purchase("v:achado:carne_caca", true)
		shop.purchase("v:achado:carne_caca", true)
		check(not Purse.goods.has("carne_caca") and Purse.coins == coins + 15, "toque duplo nao vende duas vezes", Purse.coins - coins)
		shop.pick("v:achado:pele_clara")
		check(not shop.purchase("v:achado:pele_clara") and Purse.goods["pele_clara"] == 1 and shop.buy.text.contains("rara"), "peca rara pede confirmacao", shop.buy.text)
		shop.purchase("v:achado:pele_clara")
		check(not Purse.goods.has("pele_clara") and Purse.coins == coins + 15 + 26, "o segundo toque vende")
		shop.show_tab("vender")
		check(shop.rows.keys().any(func(k: String) -> bool: return k.ends_with("ferradura")), "o resto continua em Vender")
		shop.open(false)
	done = true


# ------------------------------------------------------------------ no mapa de verdade

func mundo() -> void:
	await open_game(6.0)
	f.frozen = true
	# todos os lugares das tabelas sao chao livre, longe das casas
	for id in ["A21", "A22"]:
		var l: Dictionary = FaunaData.LANDS[id]
		f.land = id
		var bad := []
		for list: String in ["feed", "hide"]:
			for q: Vector2 in l[list]:
				var c := f._nav().nearest(Vector3(q.x, 0, q.y))
				var at := Vector3(c.x, f.floor_y(c.x, c.y), c.y)
				if not f.open_at(at, at) or Vector2(c).distance_to(q) > 4.0:
					bad.append([list, q])
		check(bad.is_empty(), id + ": pontos de comer e de abrigo valem", bad)
		var exits := 0
		for e: Vector2 in l["exits"]:
			var from: Vector2 = l["feed"][0]
			var a := Vector3(from.x, 0, from.y)
			var c := f._nav().nearest(Vector3(e.x, 0, e.y))
			var path := f._nav().grid.get_id_path(f._nav().nearest(a), c, true)
			if not path.is_empty() and path[-1].distance_to(c) < 3.0:
				exits += 1
		check(exits >= 2, id + ": ao menos duas saidas ligadas", exits)
	# ninguem na vila, na ponte ou no quintal da cabana
	for q: Vector3 in [Vector3(0, 0, -30), Vector3(0, 0, 66), Vector3(16, 0, -133), Vector3(36, 0, -135), Vector3(-24, 0, -130)]:
		f.land = FaunaData.land_at("abrigo", q.x, q.z)
		check(f.land == "" or not f.open_at(q, q), "zona segura livre", q)
	f.land = ""
	# lobo: aparece longe, escondido; ao sair e voltar dez vezes, e sempre o mesmo
	f.frozen = false
	FaunaLog.forced = {"who": "corco"}
	FaunaLog.draws.clear()
	await put(Vector3(-58, 0, -122))
	var ok := await until(func() -> bool: return not f.beasts.is_empty(), 20.0)
	check(ok, "corco aparece no pasto", f.why)
	if not ok:
		return
	var id0 := int(f.beasts[0].entry["id"])
	var d := f.beasts[0].global_position.distance_to(p.global_position)
	check(d >= 34.0 and d < 76.0 and f.beasts.size() == 1, "longe do samurai", "%.0f m" % d)
	check(f.signs.size() >= 1 and f.signs.size() <= 3, "com pistas", f.signs.size())
	var s: Dictionary = f.signs[0].get_meta("pista")
	check(f.read_sign(s).contains("Rastro fresco em direção "), "a pista aponta um rumo", f.read_sign(s))
	await put(f.signs[0].global_position + Vector3(0.6, 0, 0))
	await steps(5)
	check(g.controls.use_label == "Examinar", "a mao mostra Examinar", g.controls.use_label)
	g._on_button("use")
	await secs(3.0)
	check(g.help.text.contains("Corço"), "examinar conta o que e", g.help.text)
	var ids := {}
	for i in 10:
		await put(Vector3(0, 0, -30))
		await secs(1.0)
		check(f.beasts.is_empty(), "na vila nao ha bicho em cena") if i == 0 else null
		await put(Vector3(-58, 0, -122))
		await secs(1.2)
		for b in f.beasts:
			ids[int(b.entry["id"])] = true
	check(ids.keys() == [id0] or ids.is_empty(), "cruzar a divisa dez vezes nao cria outro", ids.keys())
	# fugiu de vez: nada mais ate a proxima janela
	for b: Beast in f.beasts.duplicate():
		b.entry["state"] = "escapou"
		f._store(b)
	FaunaLog.draws["A21"]["herd"][0]["state"] = "escapou"
	await secs(2.0)
	check(f.beasts.is_empty() and f.read_sign(s).contains("Rastro antigo"), "fugiu: o rastro fica velho", f.why)
	Game.hour = 12.0
	await secs(2.0)
	check(int(FaunaLog.draws["A21"]["w"]) == FaunaLog.w, "janela nova, sorteio novo")
	# cada especie do sorteio nasce em algum lugar dos dois territorios
	for e: Array in [["A21", "lebre", Vector3(-40, 0, -150)], ["A21", "perdiz", Vector3(20, 0, -152)], ["A21", "raposa", Vector3(60, 0, -190)], ["A22", "corco", Vector3(22, 0, 88)], ["A22", "lobo", Vector3(60, 0, 92)],
			["A22", "lince", Vector3(22, 0, 88)], ["A22", "vibora", Vector3(60, 0, 92)], ["A22", "raposa", Vector3(2, 0, 78)]]:
		for b: Beast in f.beasts.duplicate():
			f._store(b)
		FaunaLog.draws.clear()
		FaunaLog.forced = {"who": e[1]}
		await put(e[2], 0.0)
		g.rig.pitch = -0.6
		var got := false
		for i in 40:
			g.rig.yaw += 0.35
			await steps(12)
			if not f.beasts.is_empty() and f.beasts[0].kind == e[1]:
				got = true
				break
		check(got, "%s nasce em %s" % [e[1], e[0]], f.why)
	# a noite do ataque e os bandidos tem prioridade
	for b: Beast in f.beasts.duplicate():
		f._store(b)
	FaunaLog.draws.clear()
	Quests.hunting = true
	await secs(1.5)
	check(f.beasts.is_empty() == g.hunt.active(), "com bandidos na mata, sem fauna em A22", f.why)
	Quests.hunting = false
	FaunaLog.forced = {}
	done = true


func salvar() -> void:
	await open_game(6.0)
	FaunaLog.forced = {"who": "corco"}
	f.frozen = false
	await put(Vector3(-58, 0, -122))
	await until(func() -> bool: return not f.beasts.is_empty(), 20.0)
	check(not f.beasts.is_empty(), "corco em cena", f.why)
	if f.beasts.is_empty():
		return
	var b := f.beasts[0]
	var id := int(b.entry["id"])
	arrow(b, "pata", 1.0)
	var hp := b.hp
	await steps(10)
	var laid := FaunaLog.fell("A21", {"id": 777}, "lebre", false, p.global_position + Vector3(2, 0, 0), 1.0, 1.0, false)
	FaunaLog.saw("corco", "A21", false)
	check(g.save_game(), "salva com o corco ferido fugindo", g.save_block())
	FaunaLog.reset()
	check(SaveGame.restore(), "abre")
	var d: Dictionary = FaunaLog.draws.get("A21", {})
	check(not d.is_empty() and int(d["herd"][0]["id"]) == id and absf(float(d["herd"][0]["hp"]) - hp) < 0.1, "o mesmo corco, com a mesma vida", d)
	check(FaunaLog.bodies.size() == 1 and FaunaLog.bodies[0]["loot"] == laid["loot"], "o corpo por recolher tambem", FaunaLog.bodies)
	check(FaunaLog.book.has("corco") and FaunaLog.next_id > id, "e o caderno")
	change_scene_to_file("res://scenes/main.tscn")
	await steps(60)
	g = current_scene as Game
	f = g.fauna
	await secs(3.0)
	check(f.beasts.size() <= 1 and (f.beasts.is_empty() or int(f.beasts[0].entry["id"]) == id and not f.beasts[0].hostile()), "ao voltar: um so, sem atacar", f.why)
	check(f.dead.size() == 1, "o corpo continua la", f.dead.size())
	# jogo de antes da caca
	var old := SaveGame.read()
	old.erase("fauna")
	check(SaveGame.write(old) and SaveGame.restore() and FaunaLog.draws.is_empty() and FaunaLog.bodies.is_empty(), "jogo antigo abre com a mata nova")
	FaunaLog.forced = {}
	done = true
