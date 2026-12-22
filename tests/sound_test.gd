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
	await frames(20)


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
	check(used.size() > 30 and used.all(func(m): return Sfx.SOUNDS.has(m.get_string(1)) or m.get_string(1) == "passo_"), "todo som usado existe na tabela")
	for k: String in SoundDirector.PLACES:
		for id: String in SoundDirector.PLACES[k]["far"]:
			if not Sfx.SOUNDS.has(id):
				check(false, "%s: som ao longe %s" % [k, id])
	check(snd.layers.values().all(func(a): return a.stream.loop), "fundos em repeticao")

	# sem inimigos: so o fundo de cada lugar
	game.encounters.clear()
	await frames(20)
	check(snd.place == "estrada" and "musica_ruinas" in on() and not "batalha" in on(), "estrada: %s" % [on()])
	check(snd.layers["musica_ruinas"].playing, "musica de fundo tocando")
	for t: Array in [["lago", -58, 106, "musica_nevoa", INF], ["bosque", 38, 160, "musica_nevoa", INF], ["ponte", 0, 227, "musica_abismo", 14.2],
			["castelo", 0, 305, "musica_abismo", INF], ["aldeia", 0, 100, "musica_ruinas", INF], ["capela", 70, 172, "musica_nevoa", INF]]:
		await put(t[1], t[2], t[4])
		check(snd.place == t[0] and t[3] in on(), "%s: %s" % [t[0], on()])
	await put(-3.4, 9)
	await frames(10)
	check(snd.fires[0].playing and game.valley.torches.slots.any(func(s): return s[0].visible), "tocha perto: luz acesa e fogo crepitando")
	check(n("coruja") >= 1 and n("gongo") >= 1, "som ao entrar em lugares")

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

	# luta: inimigo de guarda -> tensao; percebeu -> batalha
	var e: Enemy = game.encounters._spawn("teste", ["ashigaru", 0, 14, 0])
	e.sight = 0.0
	await frames(25)
	check("tensao" in on() and not "batalha" in on(), "inimigo por perto: %s" % [on()])
	var v0 := n("morto_ataque")
	e.wake()
	await frames(25)
	check("batalha" in on() and not "musica_ruinas" in on() and not "tensao" in on(), "luta: %s" % [on()])
	check(n("morto_ataque") > v0, "inimigo grita ao perceber")
	await put(0, 12)
	var c0 := n("corte_ar")
	p.facing = 0.0
	p.press("square")
	await frames(50)
	check(n("corte_ar") > c0, "espada corta o ar")
	c0 = n("carne")
	snd.sfx.when.clear()
	e.state = Enemy.State.IDLE
	e.hit(Vector3(0, 0, 1), 1.0)
	p.attack_landed.emit(e, 1.0)
	check(n("carne") > c0, "golpe na carne")
	c0 = n("aparo")
	p._start_block()
	p.facing = atan2(e.global_position.x - p.global_position.x, e.global_position.z - p.global_position.z)
	p.take_hit(e, 5.0, false)
	check(n("aparo") > c0, "som de parry")
	p._enter(Player.State.MOVE)
	c0 = n("samurai_dor")
	p.state_time = 9.0
	p.take_hit(e, 5.0, false)
	check(n("samurai_dor") > c0, "samurai sente o golpe")
	c0 = n("morto_morte")
	e._damage(999.0)
	check(n("morto_morte") > c0, "voz da morte")
	await frames(200)
	check(not "batalha" in on() and "musica_ruinas" in on(), "depois da luta: %s" % [on()])

	# vida baixa
	p._set_hp(15.0)
	await frames(20)
	check("coracao" in on(), "coracao com vida baixa")

	# emboscada: silencio antes
	await put(33, 140)
	var s: Enemy = game.encounters._spawn("bosque", ["shinobi", 36, 151, 210, {"ambush": true}])
	s.sight = 0.0
	await frames(20)
	check(on().is_empty(), "silencio antes da emboscada: %s" % [on()])
	c0 = n("susto")
	s.wake()
	check(n("susto") > c0, "susto da emboscada")

	# castelo: canto, portao, chefe
	game.encounters.clear()
	await put(0, 294)
	game.encounters.spawn_all()
	await frames(220)
	check(snd.lament.playing and snd.lament_k > 0.5, "canto da Dama antes do portao")
	c0 = n("portao")
	await put(0, 312)
	await frames(60)
	check(game.encounters.gate_closed and n("portao") > c0, "portao cai com som")
	check("chefe" in on() and not snd.lament.playing, "musica da Dama e o canto para: %s" % [on()])
	c0 = n("portao")
	game.encounters.boss._damage(9999.0)
	await frames(30)
	check(n("portao") > c0 and not "chefe" in on(), "fim da luta: portao abre, musica para")

	# volume
	var sl: HSlider = game.inv_panel.find_child("VolumeMusica", true, false)
	var old: float = SoundDirector.master["Musica"]
	sl.value = 0.0
	check(AudioServer.is_bus_mute(AudioServer.get_bus_index("Musica")), "volume zero cala a musica")
	sl.value = old
	check(not AudioServer.is_bus_mute(AudioServer.get_bus_index("Musica")), "volume volta")

	print("sons: ", snd.sfx.count)
	print("%d falhas" % fails.size())
	quit(1 if fails.size() > 0 else 0)
