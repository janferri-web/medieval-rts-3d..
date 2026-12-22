extends SceneTree
## Sons: tudo carrega, cada lugar e cada momento liga as camadas certas,
## golpes, passos, vozes e portao tocam na hora. (Nao julga se soa bem!)
## Uso: godot --headless --fixed-fps 60 -s res://tests/sound_test.gd

var game: Game
var p: Player
var snd: SoundDirector
var fails: Array[String] = []


func check(c: bool, msg: String) -> void:
	print(("ok    " if c else "FALHA ") + msg)
	if not c:
		fails.append(msg)


func _initialize() -> void:
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	run()


func frames(n: int) -> void:
	for i in n:
		await physics_frame


func put(x: float, z: float, y := INF) -> void:
	p.global_position = Vector3(x, (game.valley.ground(x, z) if y == INF else y) + 0.2, z)
	p.velocity = Vector3.ZERO
	p._enter(Player.State.MOVE)
	p._set_hp(Player.MAX_HP)
	await frames(50)


func n(id: String) -> int:
	return int(snd.sfx.count.get(id, 0))


func on() -> Array:
	return snd.want.keys().filter(func(k): return snd.want[k] > 0.3)


func run() -> void:
	await frames(20)
	p = game.player
	snd = game.sound
	for id: String in Sfx.SOUNDS:
		if Sfx.library()[id].is_empty():
			check(false, "faltou gravacao: " + id)
	var used := RegEx.create_from_string('sfx\\.(?:at|ui)\\("(\\w+)"').search_all(FileAccess.get_file_as_string("res://scripts/sound_director.gd"))
	check(used.size() > 40 and used.all(func(m): return Sfx.SOUNDS.has(m.get_string(1))), "todo som usado existe na tabela")
	for k: String in SoundDirector.PLACES:
		for id: String in SoundDirector.PLACES[k]["far"]:
			if not Sfx.SOUNDS.has(id):
				check(false, "%s: som ao longe %s" % [k, id])
	check(snd.layers.values().all(func(a): return a.stream.loop), "fundos em repeticao")

	# sem inimigos: so o fundo de cada lugar
	game.encounters.clear()
	await frames(20)
	check(snd.place == "estrada" and on() == ["vento"], "estrada, sem musica: %s" % [on()])
	check(SoundDirector.LAYERS.keys().all(func(k): return SoundDirector.LAYERS[k][0] != "Musica") and snd.layers["vento"].playing, "nenhuma musica de fundo; vento tocando")
	for t: Array in [["lago", -58, 106, "noite", INF], ["bosque", 38, 160, "pinheiros", INF], ["ponte", 0, 227, "vento", 14.2],
			["castelo", 0, 305, "vento", INF], ["aldeia", 0, 100, "vento", INF], ["capela", 70, 172, "pinheiros", INF]]:
		await put(t[1], t[2], t[4])
		check(snd.place == t[0] and t[3] in on(), "%s: %s" % [t[0], on()])
	await put(-3.4, 9)
	await frames(10)
	check(snd.fire.playing and game.valley.torches.slots.any(func(s): return s[0].visible), "tocha perto: luz acesa e fogo crepitando")
	var lib := Sfx.library()
	var kinds := ["ashi", "ronin", "tank", "shin", "lady"]
	check(kinds.all(func(k): return ["attack", "pain", "death"].all(func(v): return not lib["%s_%s" % [k, v]].is_empty())), "cada inimigo tem as suas vozes")
	for id: String in Sfx.SOUNDS:
		if AudioServer.get_bus_index(Sfx.SOUNDS[id][4]) < 0:
			check(false, id + ": canal que nao existe")

	# passos com o joystick, em cada chao
	for t: Array in [["terra", 0, 3, INF], ["madeira", 0, 219, 14.2], ["pedra", 0, 312, INF], ["grama", 36, 40, INF]]:
		await put(t[1], t[2], t[3])
		var s0 := int(snd.steps.get(t[0], 0))
		p.controls.move = Vector2(0, -0.8)
		await frames(120)
		p.controls.move = Vector2.ZERO
		var d := int(snd.steps.get(t[0], 0)) - s0
		check(d >= 3 and d <= 12, "2 s andando em %s: %d passos" % [t[0], d])
	# parado: nenhum passo
	await put(0, 3)
	var s1: Dictionary = snd.steps.duplicate()
	await frames(120)
	check(snd.steps == s1, "parado nao faz passo")

	# luta
	var e: Enemy = game.encounters._spawn("teste", ["ashigaru", 0, 11, 0])
	e.sight = 0.0
	await frames(60)
	check(snd.suspicious, "inimigo por perto: detalhes de terror esperam")
	var v0 := n("ashi_alert")
	e.wake()
	await frames(25)
	check(snd._fighting(), "luta comecou")
	check(n("ashi_alert") > v0, "inimigo grita ao perceber")
	await put(0, 9)
	var c0 := n("corte_ar")
	p.facing = 0.0
	p.press("square")
	await frames(50)
	check(n("corte_ar") == c0 + 1, "golpe leve: um assobio so")
	c0 = n("carne")
	snd.sfx.when.clear()
	e.state = Enemy.State.IDLE
	e.hit(Vector3(0, 0, 1), 1.0)
	p.attack_landed.emit(e, 1.0)
	check(n("carne") > c0, "golpe na carne")
	c0 = n("parry")
	var clash := n("espada_choque")
	snd.duck_left = 0.0
	p._start_block()
	p.facing = atan2(e.global_position.x - p.global_position.x, e.global_position.z - p.global_position.z)
	p.take_hit(e, 5.0, false)
	check(n("parry") == c0 + 1 and n("espada_choque") == clash and snd.duck_goal < -3.0, "parry: sino proprio, sem bloqueio junto, musica recua")
	p._enter(Player.State.MOVE)
	c0 = n("samurai_dor")
	p.state_time = 9.0
	p.take_hit(e, 5.0, false)
	check(n("samurai_dor") > c0, "samurai sente o golpe")
	c0 = n("ashi_death")
	e._damage(999.0)
	check(n("ashi_death") > c0, "voz da morte")
	await frames(200)
	check(not snd._fighting() and "vento" in on(), "depois da luta: %s" % [on()])

	# vida baixa
	for t: Array in [[31.0, false], [29.0, true], [33.0, true], [36.0, false]]:
		p._set_hp(t[0])
		await frames(15)
		check(("coracao" in on()) == t[1], "vida %d: coracao %s" % [t[0], "bate" if t[1] else "quieto"])

	# emboscada: silencio antes
	await put(37, 138.5)
	var s: Enemy = game.encounters._spawn("bosque", ["shinobi", 36, 151, 210, {"ambush": true}])
	s.sight = 0.0
	await frames(20)
	check(on() == ["pinheiros"], "antes da emboscada, so vento nas arvores: %s" % [on()])
	check(n("twig") == 1, "galho estala perto do shinobi")
	snd.fear.next_shock = 0.0
	s.wake()
	check(n("scare") == 1, "susto da emboscada")
	c0 = n("shinobi_warn")
	s.cooldown = 0.0
	for i in 240:
		await physics_frame
		p._set_hp(Player.MAX_HP)
		if n("shinobi_warn") > c0:
			break
	check(n("shinobi_warn") > c0 and s.state == Enemy.State.ATTACK, "shinobi avisa antes do bote")
	s._damage(999.0)
	var s2: Enemy = game.encounters._spawn("bosque", ["shinobi", 36, 151, 210, {"ambush": true}])
	s2.wake()
	check(n("scare") == 1, "o susto nao se repete")

	# dentro de casa: o vento fica la fora, o chao e de tabua, a porta range
	game.encounters.clear()
	var room: Dictionary = game.valley.rooms["familia"]
	var q: Vector3 = room["at"] * Vector3(-1.4, 0, 1.0)
	var yard: Vector3 = room["at"] * Vector3(-1.4, 0, 8.0)
	await put(yard.x, yard.z)
	c0 = n("rangido")
	await put(q.x, q.z)
	check(snd.want["vento"] < 0.35 and n("rangido") > c0 and snd.surface(p.global_position) == "madeira", "dentro de casa: vento longe, porta range, tabuas")
	await extras()
	await castle()

	# volume
	var sl: HSlider = game.inv_panel.find_child("VolumeAmbiente", true, false)
	var old: float = SoundDirector.master["Ambiente"]
	sl.value = 0.0
	check(AudioServer.is_bus_mute(AudioServer.get_bus_index("Ambiente")), "volume zero cala o ambiente")
	sl.value = old
	check(not AudioServer.is_bus_mute(AudioServer.get_bus_index("Ambiente")), "volume volta")
	sl.value = 0.0
	snd.duck(4.0)
	await frames(60)
	check(AudioServer.is_bus_mute(AudioServer.get_bus_index("Ambiente")), "recuo do ambiente nao reabre canal zerado")
	sl.value = old
	check(snd.sfx.pool.size() + snd.sfx.flat.size() == 24, "24 tocadores")

	print("sons: ", snd.sfx.count)
	print("sem tocador livre: ", snd.sfx.dropped)
	print("%d falhas" % fails.size())
	quit(1 if fails.size() > 0 else 0)


## Lugares: sino, ritual da capela, pier, agua, ponto de retorno.
func extras() -> void:
	game.encounters.clear()
	snd.fight_hold = 0.0
	snd.bell_done = false
	snd.ritual_done = false
	snd.sfx.count.erase("church")
	snd.sfx.count.erase("gong")
	snd.sfx.when.clear()
	await put(0, 80)
	await frames(200)
	check(n("church") == 1, "sino da igreja ao entrar na aldeia calma")
	await put(0, 60)
	await put(0, 80)
	await frames(200)
	check(n("church") == 1, "sino toca uma vez so")
	await put(70, 167.5)
	await frames(200)
	check(n("gong") == 1 and snd.want["pinheiros"] < 0.3, "gongo no pedestal, com a mata calada")
	snd.fear.next_quiet = 0.0
	snd.fear.rng.seed = 3
	await frames(60 * 9)
	check(n("chapel_reply") <= 1, "resposta da capela: %d" % n("chapel_reply"))
	# pier: so parado na ponta
	await put(-84, 108, 4.7)
	snd.fear.used.clear()
	snd.fear.seen.clear()
	snd.fear.spent = 0
	snd.fear.next_quiet = 0.0
	snd.fear.rng.seed = 1  # sorteio favoravel
	while snd.fear.rng.randf() >= SoundFear.CHANCE:
		snd.fear.rng.seed += 1
	snd.fear.rng.seed = snd.fear.rng.seed
	await frames(150)
	check(n("pier_reply") == 1, "algo bate embaixo do pier")
	var c0 := n("splash")
	p.global_position = Vector3(-96, 3.0, 110)
	await frames(12)
	check(n("splash") == c0 + 1, "som ao cair na agua")
	await frames(90)
	# sustos reduzidos
	var f := SoundFear.new(10)
	f.reduced = true
	f.enter("bosque")
	check(not f.reveal_ambush(50.0), "sustos reduzidos: sem susto")
	f.enter("aldeia")
	check(not f.try_detail("wing", 230.0, f.visit, true, 1.0), "sustos reduzidos: sem detalhes")
	f = SoundFear.new(75)
	var v := f.enter("lago")
	check(not f.try_detail("pier_reply", 3.0, v, false, 1.0) and f.try_detail("pier_reply", 4.0, v, true, 1.0), "detalhe so em seguranca")
	f.enter("capela")
	check(not f.try_detail("ghost", 200.0, v, true, 1.0), "saiu do lugar: detalhe cancelado")
	f.begin_duel()
	check(f.try_fury(0.42) and not f.try_fury(0.3), "furia uma vez, mesmo pulando de 55 para 42%")


## Castelo: canto, portao em tres partes, sumico, furia, morte e vitoria.
func castle() -> void:
	await put(0, 294)
	game.encounters.spawn_all()
	await frames(260)
	check(snd.lament.playing and snd.lament_k > 0.5, "canto da Dama antes do portao")
	await put(0, 312)
	var boss := game.encounters.boss
	check(game.encounters.gate_closed and n("gate_lock") == 1 and n("gate_drop") == 1 and n("gate_hit") == 1, "portao: trava, descida e choque")
	var h := snd.sfx.history
	var t_drop: float = h.filter(func(x): return x[1] == "gate_drop")[0][0]
	var t_hit: float = h.filter(func(x): return x[1] == "gate_hit")[0][0]
	check(absf(t_hit - t_drop - 0.45) < 0.05, "choque quando a grade chega ao chao (%.2f s)" % (t_hit - t_drop))
	await frames(60)
	check(snd._fighting() and not snd.lament.playing, "duelo comeca e o canto para: %s" % [on()])
	# teleporte: some aqui, aparece la, antes do ataque
	for i in 600:
		await physics_frame
		p._set_hp(Player.MAX_HP)
		if n("lady_in") > 0 and boss.state == Enemy.State.ATTACK:
			break
	h = snd.sfx.history
	var out: Array = h.filter(func(x): return x[1] == "lady_out")
	var back: Array = h.filter(func(x): return x[1] == "lady_in")
	check(out.size() > 0 and out.size() == back.size(), "Dama: %d sumicos, %d chegadas" % [out.size(), back.size()])
	if not back.is_empty():
		var a: Dictionary = Enemy.ATTACKS[boss.attack_id]
		var lead: float = snd.sfx.clock - back.back()[0] + (boss.windows[0][0] - boss.samurai.anim.current_animation_position) / float(a["speed"])
		check(lead > 0.25, "aviso da chegada %.2f s antes do corte" % lead)
	# furia
	boss.hp = boss.max_hp * 0.55
	boss._damage(boss.max_hp * 0.13)
	await frames(3)
	check(n("fury") == 1, "furia aos 50%")
	boss._damage(5.0)
	check(n("fury") == 1, "furia so uma vez")
	# morte durante o teleporte: nada fica preso
	boss._start_blink()
	await frames(4)
	var c0 := n("lady_in")
	p.state_time = 9.0
	p._enter(Player.State.MOVE)
	p.take_hit(boss, 999.0, false, true)
	await frames(30)
	check(p.is_dead() and n("lady_in") == c0, "morreu no teleporte: sem chegada")
	await frames(60)
	check(n("death") == 1 and n("gong") == 1 and not "coracao" in on(), "morte: musica propria, sem gongo, tudo para")
	var opened := n("gate_open")
	await frames(60 * 3)
	check(not p.is_dead() and snd.epoch >= 2 and n("gate_open") == opened, "volta sem som de portao")
	# segunda tentativa e vitoria
	await put(0, 312)
	await frames(90)
	boss = game.encounters.boss
	check(snd._fighting() and n("gate_hit") == 2, "duelo recomeca: %s" % [on()])
	boss._damage(9999.0)
	await frames(30)
	check(n("gate_open") == opened + 1 and n("lady_death") == 1, "fim da luta: portao abre")
	await frames(220)
	check(n("victory") == 1, "vitoria uma vez")
