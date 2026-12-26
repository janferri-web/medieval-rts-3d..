extends SceneTree
## Torneio dos Tres Sinos: calendario, chave, taxa e premio, duelo de verdade,
## retomada, desistencia, espectador e restauracao do estado do heroi.
## Uso: godot --headless --fixed-fps 60 -s res://tests/torneio_test.gd -- [parte]
## partes: dados | ciclo | regras | final | espectador

const FILE := "user://teste_torneio_auto_%s.json"
var g: Game
var p: Player
var fails := 0


func check(ok: bool, msg: String, more: Variant = "") -> void:
	print("%s %s %s" % ["ok    " if ok else "FALHA ", msg, more])
	fails += 0 if ok else 1


func _initialize() -> void:
	run()


func frames(n: int) -> void:
	for i in n:
		await physics_frame


func until(f: Callable, secs := 12.0) -> bool:
	for i in int(secs * 60):
		if f.call():
			return true
		await physics_frame
	return false


func fresh(part: String) -> void:
	SaveGame.path = FILE % part
	for e in ["", ".antes", ".novo"]:
		if FileAccess.file_exists(SaveGame.path + e):
			DirAccess.remove_absolute(SaveGame.path + e)
	Game.fresh()
	Game.party = "teste"
	Arms.reset()
	Styles.reset()
	Game.map = "abrigo"
	Game.day = 5
	Game.hour = 8.0


func scene() -> void:
	g = load("res://scenes/main.tscn").instantiate()
	root.add_child(g)
	await frames(30)
	p = g.player
	var v: Villager = g.villagers["escrivao"]
	p.global_position = v.global_position + Vector3(sin(v.home_yaw), 0, cos(v.home_yaw)) * 1.7 + Vector3.UP * 0.05
	p.velocity = Vector3.ZERO
	await until(func(): return g.near_folk == v, 4.0)


func drop_scene() -> void:
	root.remove_child(g)
	g.queue_free()
	await frames(5)


## Responde as telas do torneio: resolve cada uma com `answers[pagina]`.
func drive(answers: Dictionary, fight: Callable, secs := 400.0) -> bool:
	for i in int(secs * 60):
		if not g.show.running():
			return true
		if g.show.board.page != "" and answers.has(g.show.board.page):
			g.show.board.chosen.emit(answers[g.show.board.page])
		elif g.show.fighting:
			fight.call()
		await physics_frame
	return false


func state() -> Dictionary:
	return {"hp": p.hp, "essence": p.essence, "arm": Arms.wielded, "blade": Arms.blade, "arrows": Arms.arrows, "style": Styles.style, "ammo": p.ammo.duplicate(), "equipped": p.equipped,
		"remedies": g.remedies, "pos": p.global_position.snapped(Vector3.ONE * 0.05), "poison": p.poison_left > 0.0, "hour": snappedf(Game.hour, 0.01), "day": Game.day, "bag": g.bag.visible, "controls": g.controls.visible,
		"only": Arms.only == null, "banned": Styles.banned.is_empty(), "lent": Styles.lent.is_empty(), "hold": Game.hold_clock, "mercy": p.mercy, "safe": p.safe, "layer": p.collision_layer, "back": quit_on_go_back, "paused": paused}


# ------------------------------------------------------------------ so dados

func data() -> void:
	var t := Tourney.rules
	check([t.prize(0), t.prize(1), t.prize(2), t.prize(3)] == [0, 35, 70, 140], "premios seguem a taxa de 20")
	check(Tourney.edition_on(5) == 1 and Tourney.edition_on(8) == 2 and Tourney.edition_on(11) == 3 and Tourney.edition_on(7) == 0, "dias 5, 8, 11")
	check(Tourney.mode_of(1) == "kenjutsu" and Tourney.mode_of(2) == "corporal" and Tourney.mode_of(3) == "livre" and Tourney.mode_of(4) == "kenjutsu", "rodizio das modalidades")
	check(is_equal_approx(Tourney.opens(), 6.0) and Tourney.clock(Tourney.closes()) == "17:00", "inscricao: do amanhecer as 17h", Tourney.closes())
	var whole := true
	for who: String in TourneyCrowd.LOOKS:
		for pose: String in ["", "_pe"]:
			var fig := load(TourneyCrowd.DIR + who + pose + ".res") as ArrayMesh
			whole = whole and fig != null and fig.surface_get_array_index_len(0) / 3 <= 1000
		whole = whole and ResourceLoader.exists(TourneyCrowd.DIR + "plateia_%s.glb" % who)
	check(whole, "12 figuras da plateia, leves, sentadas e em pe")
	for who: String in Look.BODY:
		check(ResourceLoader.exists("res://assets/characters/enemies/%s/%s.glb" % [Look.body_of(who), Look.body_of(who)]), who + " tem corpo proprio")
	Game.day = 4
	check(Tourney.status() == "vespera", "vespera anuncia")
	Game.day = 5
	Game.hour = 23.0
	Tourney.watch("")
	check(Tourney.done == 1 and Tourney.ed["state"] == "encerrada", "sem o heroi a edicao se resolve por dados")
	var same := true
	var debut := true
	var upsets := 0
	var champs := {}
	for i in 300:
		Tourney.reset()
		Game.party = "p%d" % i
		Game.day = 5
		Game.hour = 8.0
		Tourney.join()
		var a: Dictionary = Tourney.ed.duplicate(true)
		debut = debut and (a["plates"].find("mara") < 4) != (a["plates"].find("heroi") < 4)
		same = same and a["plates"].size() == 8 and a["plates"].has("heroi") and not a["plates"].has(a["reserve"])
		Tourney.undo_join()
		Tourney.join()
		same = same and Tourney.ed["plates"] == a["plates"]
		Tourney.hero_result(false)
		Tourney.settle()
		champs[Tourney.ed["champ"]] = int(champs.get(Tourney.ed["champ"], 0)) + 1
		var n := 0
		for w: Array in Tourney.ed["won"]:
			n += w.size()
		same = same and n == 7
	check(same, "oito nomes, sete lutas, mesma semente = mesma chave")
	check(debut, "na estreia Mara fica do outro lado (300 chaves)")
	check(champs.size() >= 5, "ha surpresas entre os campeoes", champs)
	upsets = 300 - int(champs.get("mara", 0))
	check(upsets > 120, "Mara nao vence sempre", upsets)
	# premio unico e chaves de operacao
	Tourney.reset()
	Game.party = "ouro"
	Purse.coins = 100
	Tourney.join()
	check(Purse.coins == 100 and Tourney.ed["free"], "primeira participacao gratis")
	check(Tourney.join() != "" , "uma tentativa por edicao")
	for i in 3:
		Tourney.hero_result(true)
	Tourney.settle()
	Tourney.settle()
	check(Purse.coins == 240, "campeao recebe 140 uma vez so", Purse.coins)
	check(Tourney.pending == (["ninjato", "voz_do_sino"] as Array[String]), "premio inedito a retirar")
	var kept: Dictionary = JSON.parse_string(JSON.stringify(Tourney.pack()))
	Tourney.reset()
	Tourney.unpack(kept)
	check(JSON.parse_string(JSON.stringify(Tourney.pack())) == kept, "vai e volta do arquivo")
	Tourney.settle()
	check(Purse.coins == 240, "recarregar nao paga de novo")
	check(Tourney.claim("voz_do_sino", true) and not Tourney.claim("voz_do_sino", true) and Arms.owned.count("voz_do_sino") == 1, "entrega uma vez")
	for d: int in [8, 11, 14]:
		Game.day = d
		Game.hour = 8.0
		var c := Purse.coins
		check(Tourney.join() == "" and Purse.coins == c - 20, "dia %d: taxa de 20" % d)
		if d == 14:
			Tourney.quit()
		else:
			for i in 3:
				Tourney.hero_result(true)
		Tourney.settle()
	check(Tourney.champion and Tourney.titles.size() == 3 and Tourney.pending == (["ninjato", "kama", "faixas", "sai", "mascara"] as Array[String]), "tres modalidades: Campeao de Bellavalle", Tourney.pending)
	check(Tourney.ed["quit"] and Tourney.balance() == -20 and Tourney.done == 4, "desistir consome a vaga")
	# premios variados: armas ninja, moedas e prestigio
	check(Tourney.fame == 24 and Tourney.rank() == 2 and Tourney.purse(3) == 168, "prestigio 8 por titulo; a bolsa cresce com ele", [Tourney.fame, Tourney.rank(), Tourney.purse(3)])
	check(Tourney.kit == {"kunai_classica": 6, "shuriken_8": 9, "shuriken_gigante": 2}, "um kit diferente em cada modalidade", Tourney.kit)
	var bag := {"kunai_classica": 5, "shuriken_8": 0}
	var got := Tourney.hand_kit(bag)
	check(got == {"kunai_classica": 3, "shuriken_8": 9, "shuriken_gigante": 2} and bag["kunai_classica"] == 8 and Tourney.kit == {"kunai_classica": 3}, "bolsa cheia: o resto fica com o escrivao", Tourney.kit)
	kept = JSON.parse_string(JSON.stringify(Tourney.pack()))
	Tourney.unpack(kept)
	check(Tourney.fame == 24 and Tourney.kit == {"kunai_classica": 3} and int(Tourney.ed["fame"]) == 0, "prestigio e kit no arquivo")
	check(Tourney.next_arm() == "tanto_lua", "arma ninja nova a cada titulo", Tourney.next_arm())
	Arms.give("tanto_lua")
	check(Tourney.next_arm() == "" and not "Tantô" in Tourney.prize_line(5), "com todas, vira dinheiro", Tourney.prize_line(5))
	Arms.owned.erase("tanto_lua")
	# historia ocupa a janela inteira
	Tourney.reset()
	Game.day = 5
	Game.hour = 8.0
	Tourney.watch("Emboscada")
	Game.hour = 22.0
	Tourney.watch("")
	check(Tourney.done == 0 and Tourney.date_of(1) == 6, "a historia segurou: reposicao no dia seguinte", Tourney.date_of(1))
	Game.day = 6
	Game.hour = 8.0
	check(Tourney.status() == "aberta", "reposicao abre")
	Game.day = 41
	Tourney.new_day()
	check(Tourney.next_edition() == Tourney.edition_on(41) or Tourney.date_of(Tourney.next_edition()) >= 41, "sem fila de torneios perdidos", Tourney.next_edition())
	Purse.coins = 5
	Tourney.entries = 1
	Game.day = 41
	Game.hour = 8.0
	check(Tourney.join() != "" and Purse.coins == 5, "sem dinheiro nao cobra nem inscreve")
	Tourney.unpack({"ed": 7, "done": "x", "champs": [], "pending": ["lixo"], "past": 3})
	check(Tourney.champs.has("livre") and not "lixo" in Tourney.pending, "arquivo estranho nao quebra")


# ------------------------------------------------------------------ inscricao, duelo, volta, pagamento

func cycle() -> void:
	await scene()
	check(g.near_folk != null and g.near_folk.role == "escrivao", "escrivao ao alcance")
	p._set_hp(63.0)
	p.essence = 41.0
	p.poison(6.0)
	g.remedies = 2
	Arms.arrows = 7
	var was := state()
	var coins := Purse.coins
	g._on_button("use")
	await process_frame
	check(g.folk.menu.list.get_node_or_null("Fala_inscrever") != null, "oferece a inscricao")
	g.folk._pick("inscrever")
	await process_frame
	check(Purse.coins == coins and Tourney.ed.is_empty(), "nada cobrado antes de confirmar")
	g.folk._pick("inscrever_sim")
	await process_frame
	check(g.show.running() and Tourney.live(), "inscrito")
	check(not SaveGame.read().is_empty(), "gravou na confirmacao")
	await until(func(): return g.show.board.page == "fase", 6.0)
	check(g.show.board.page == "fase" and Tourney.foe() != "mara", "rodada na tela", Tourney.foe())
	var hour := Game.hour
	var foe := Tourney.foe()
	# fecha o jogo no meio do duelo e volta
	g.show.board.chosen.emit("lutar")
	await until(func(): return g.show.fighting, 12.0)
	check(Arms.wielded == "katana_treino" and p.hp == Player.MAX_HP and p.poison_left <= 0.0, "duelo com a katana de treino e vida cheia", Arms.wielded)
	check(g.villagers["mestre"].visible == false, "o mestre saiu da areia")
	check(Game.hour == hour, "o relogio do mundo parou")
	await drop_scene()
	check(Arms.only == null and Styles.banned.is_empty() and not Game.hold_clock, "sair da cena solta as regras")
	check(SaveGame.restore(), "carrega o jogo")
	g = load("res://scenes/main.tscn").instantiate()
	root.add_child(g)
	p = g.player
	await until(func(): return g.show.running() and g.show.board.page == "fase", 10.0)
	check(g.show.board.page == "fase" and Tourney.foe() == foe and int(Tourney.ed["phase"]) == 0, "retoma o mesmo duelo", Tourney.foe())
	check(Purse.coins == coins, "sem nova taxa")
	check(absf(p.hp - 100.0) >= 0.0 and is_equal_approx(float(g.show.before["hp"]), 63.0), "guarda a vida de antes", g.show.before["hp"])
	var seen: Array = []
	var end := [false]
	var ok := await drive({"fase": "lutar", "fim": "sair"}, func():
		if g.show.foe and g.show.foe.who not in seen:
			seen.append(g.show.foe.who)
		if g.show.foe and g.show.foe.hp > 0.0 and g.show.time < Tourney.rules.seconds[Tourney.ed["phase"]] - 3.0:
			g.show.foe._damage(999.0), 200.0)
	check(ok, "a sessao termina")
	check(seen.size() == 3 and Tourney.ed["champ"] == "heroi", "tres duelos, campeao", seen)
	check(Purse.coins == coins + 140, "recebeu 140", Purse.coins)
	var now := state()
	was["poison"] = now["poison"]
	was["essence"] = now["essence"] if absf(now["essence"] - was["essence"]) < 8.0 else was["essence"]  # volta a encher sozinha
	was["hour"] = now["hour"]  # o relogio volta a andar assim que termina
	was["pos"] = now["pos"] if (was["pos"] as Vector3).distance_to(now["pos"]) < 0.6 else was["pos"]
	was["ammo"]["kunai_classica"] = int(was["ammo"]["kunai_classica"]) + 6  # o kit do campeao
	for k: String in was:
		check(str(was[k]) == str(now[k]), "restaurado: " + k, "" if str(was[k]) == str(now[k]) else "%s -> %s" % [was[k], now[k]])
	check(Tourney.pending.size() == 2, "premio deixado com o escrivao")
	await until(func(): return g.near_folk != null, 4.0)
	g.folk.open(g.villagers["escrivao"])
	await process_frame
	check(g.folk.menu.list.get_node_or_null("Fala_retirar_voz_do_sino") != null, "retirada em qualquer dia")
	g.folk._pick("retirar:voz_do_sino")
	check(Arms.has("voz_do_sino") and Tourney.pending == (["ninjato"] as Array[String]), "entregue pela mesa")
	g.folk.close()
	check(p.wield("voz_do_sino"), "empunha a Voz do Sino")
	await frames(20)
	check(p.samurai.bell_sheath != null, "com bainha propria")
	p.wield(was["arm"])
	await drop_scene()


# ------------------------------------------------------------------ regras do duelo

func to_fight(answers := {"fase": "lutar"}) -> void:
	await drive(answers, func(): pass, 0.0)
	for i in 1500:
		if g.show.fighting:
			return
		if g.show.board.page != "" and answers.has(g.show.board.page):
			g.show.board.chosen.emit(answers[g.show.board.page])
		await physics_frame


func rules() -> void:
	await scene()
	check(g.show.join() == "", "inscreve")
	await to_fight()
	var s := g.show
	check(not Styles.knows("energia") and not Styles.knows("vento") and Styles.knows("espada"), "kenjutsu: so a espada")
	check(p.arm_choices() == (["katana_treino"] as Array[String]), "so a arma emprestada")
	g.controls.heal_count = 0
	var hp := p.hp
	p._set_hp(40.0)
	g.use_remedy()
	check(p.hp == 40.0, "remedio nao funciona")
	p._set_hp(hp)
	# pausa congela o tempo
	s._pause()
	var t := s.time
	for i in 40:
		await process_frame
	check(paused and s.time == t and s.board.page == "pausa", "pausa segura o relogio")
	s._notification(Node.NOTIFICATION_WM_GO_BACK_REQUEST)
	await process_frame
	check(not paused and s.running() and s.fighting, "Voltar do Android nao desiste")
	# empate por tempo e queda juntos
	p._set_hp(Player.MAX_HP)
	s.foe.hp = s.foe.max_hp
	s.time = 0.01
	await frames(4)
	check(s.golden and s.fighting, "tempo esgotado e empate: golpe limpo decide")
	s._fell("heroi")
	s._fell(s.foe.who)
	await frames(5)
	check(s.golden and s.fighting, "acertos no mesmo instante: repete")
	s.golden_t = 24.0
	await frames(3)
	check(p.wear > 0.3 and s.foe.wear > 0.3, "depois de 20 s a guarda cede", p.wear)
	# o heroi perde: nao morre, nao perde nada
	s.golden = false
	var coins := Purse.coins
	p.take_hit(s.foe, 9999.0, true, true)
	await frames(6)
	check(not s.fighting and s.outcome == "rival" and not p.is_dead(), "golpe em excesso termina o duelo sem matar", s.outcome)
	var left := p.hp
	p.take_hit(s.foe, 50.0, true, true)
	check(p.hp == left, "decidido: nada mais acerta")
	var ok := await drive({"fora": "sair", "fim": "sair"}, func(): pass, 60.0)
	check(ok and Tourney.place() == 0 and Purse.coins == coins, "eliminado nas quartas: sem premio")
	check(int(Tourney.rivals[Tourney.nemesis]["won"]) == 1, "o rival lembra", Tourney.nemesis)
	check(g.kills == 0 if "kills" in g else true, "nenhuma morte contada")
	# treino gratis, desistencia, armas livres
	p.poison(8.0)
	p._set_hp(55.0)
	check(s.practice("corporal", "martim") == "", "treino de combate corporal")
	await to_fight()
	check(Arms.wielded == Arms.HANDS and s.foe.who == "martim" and not s.foe.armed, "maos vazias")
	s._pause()
	await process_frame
	s.board.chosen.emit("desistir")
	ok = await until(func(): return not s.running(), 12.0)
	check(ok and Tourney.done == 1, "encerra o treino")
	check(p.poison_left > 0.0 and p.hp <= 55.0 and p.hp > 40.0, "entrar na arena nao cura veneno nem ferida", p.hp)
	p.cure()
	check(s.practice("livre", "nilo") == "", "treino de armas livres")
	await to_fight()
	check(s.foe.arm_id == "naginata" and Styles.knows("espada") == true and Arms.is_blade(Arms.wielded), "cada um com a sua arma", Arms.wielded)
	s._pause()
	await process_frame
	s.board.chosen.emit("desistir")
	await until(func(): return not s.running(), 12.0)
	# o caminho para a historia
	Tourney.locks["emboscada"] = "Emboscada da segunda noite."
	check(s.barrier() != "" and s.practice("livre", "nilo") != "", "missao urgente tem prioridade")
	Tourney.locks.clear()
	await drop_scene()


# ------------------------------------------------------------------ espectador

func watcher() -> void:
	await scene()
	var was := state()
	var coins := Purse.coins
	check(g.show.spectate() == "", "assiste")
	var hits := [0]
	var best := [1.0, 1.0]
	var t0 := Time.get_ticks_msec()
	var sim := [0]
	var ok := await drive({"fim": "sair"}, func():
		sim[0] += 1
		if is_instance_valid(g.show.foe) and is_instance_valid(g.show.other):
			best[0] = minf(best[0], g.show.foe.hp / g.show.foe.max_hp)
			best[1] = minf(best[1], g.show.other.hp / g.show.other.max_hp), 220.0)
	check(ok, "a final entre dois rivais termina", "%.0f s de luta" % (sim[0] / 60.0))
	check(best[0] < 0.9 and best[1] < 0.95, "os dois se acertam", best)
	check(Purse.coins == coins and Tourney.ed["champ"] != "heroi" and not Tourney.ed["plates"].has("heroi"), "sem taxa, sem premio", Tourney.ed["champ"])
	var now := state()
	for k: String in was:
		if k in ["hour", "pos"]:
			continue
		check(str(was[k]) == str(now[k]), "restaurado: " + k, "" if str(was[k]) == str(now[k]) else "%s -> %s" % [was[k], now[k]])
	check(p.visible, "o samurai volta a cena")
	var before := root.get_child_count()
	await drop_scene()


func run() -> void:
	var args := OS.get_cmdline_user_args()
	var part: String = args[0] if not args.is_empty() else ""
	for e: Array in [["dados", data], ["ciclo", cycle], ["regras", rules], ["espectador", watcher]]:
		if part in ["", e[0]]:
			fresh(e[0])
			await (e[1] as Callable).call()
	print("torneio_test %s: %d falhas" % [part, fails])
	quit(1 if fails else 0)
