extends SceneTree
const Hall := preload("res://scripts/arena/hall.gd")
## Pesca com lanca na piscina do dojo.
## Uso: godot --headless --fixed-fps 60 -s res://tests/pesca_test.gd

var g: Node
var p: Player
var c: TouchControls
var fails := 0
var got := 0
var lost := 0
var missed := 0


func check(ok: bool, msg: String) -> void:
	print(("ok    " if ok else "FALHA ") + msg)
	if not ok:
		fails += 1


func _initialize() -> void:
	g = load("res://scenes/dojo.tscn").instantiate()
	root.add_child(g)
	run()


func frames(n: int) -> void:
	for i in n:
		await physics_frame


func dive() -> void:
	g.go_pool()
	p.global_position = Vector3(0, -2.6, 48.2)
	await frames(3)
	p.diving = true
	p.global_position = Vector3(0, -3.2, 48.2)
	p.velocity = Vector3.ZERO
	await frames(20)


func stab(school: FishSchool, at: Vector3) -> void:
	school.set_physics_process(false)
	if at != Vector3.INF:
		school.fishes[0].global_position = at
	c.held["square"] = true
	await frames(24)
	c.held.clear()
	await frames(50)


func run() -> void:
	await frames(10)
	p = g.player
	c = p.controls
	var school: FishSchool = get_first_node_in_group("cardume")
	var fi := p.fishing
	fi.landed.connect(func(_k, n, _h): got += n)
	fi.lost.connect(func(): lost += 1)
	fi.missed.connect(func(): missed += 1)
	check(not fi.spear.hold.visible, "fora d'agua a lanca nao aparece")
	# o cardume fica na agua e calmo quando ninguem mexe
	await frames(600)
	var out := 0
	for f in school.fishes:
		if f.global_position.distance_to(Hall.fish_room(f.global_position)) > 0.05:
			out += 1
	check(out == 0 and school.fishes.size() == 7, "sete peixes, todos dentro da parte funda")
	# quem chega devagar nao assusta; quem chega rapido, sim
	await dive()
	check(fi.on and fi.spear.hold.visible and not p.samurai.sword_in_hand, "mergulhado: lanca na mao, katana guardada")
	school.set_physics_process(false)
	var f0 := school.fishes[0]
	for pair: Array in [[0.6, false], [2.3, true]]:
		for f in school.fishes:
			f.fear = 0.0
			f.global_position = Hall.fish_room(Vector3(5, -1.2, 54))
		f0.global_position = fi.chest() + Vector3(0, 0, 2.6)
		p.velocity = Vector3(0, 0, pair[0])
		school._physics_process(1.0 / 60.0)
		check((f0.fear > 0.0) == pair[1], "a %.1f m/s o peixe %s" % [pair[0], "foge" if pair[1] else "fica calmo"])
	# erra: peixe fora do alcance
	await dive()
	for f in school.fishes:
		f.global_position = Hall.fish_room(Vector3(-5, -1.2, 54))
		f.fear = 0.0
	await stab(school, fi.chest() + p.forward() * 3.6)
	check(missed == 1 and fi.stuck == null and fi.bag.is_empty(), "longe demais: a estocada erra")
	check(school.fishes[0].fear > 0.0, "e o barulho assusta o cardume")
	# acerta para a frente, para cima e para o lado
	for off: Vector3 in [Vector3(0, 0, 1.6), Vector3(0, 0.8, 1.3), Vector3(0.9, -0.4, 1.2)]:
		await dive()
		p.hp = 50.0
		var before := got
		await stab(school, fi.chest() + Basis(Vector3.UP, p.facing) * off)
		check(fi.stuck != null, "acerta o peixe em %s" % off)
		if fi.stuck:
			check(fi.stuck.global_position.distance_to(fi.spear.tip.global_position) < 0.1, "ele fica na ponta da lanca")
		var hp := p.hp
		await frames(100)
		check(p.hp <= hp and got == before, "antes de subir nao conta")
		c.held["cross"] = true
		for i in 400:
			await physics_frame
			if not p.diving:
				break
		c.held.clear()
		await frames(5)
		check(got == before + 1 and p.hp >= hp + 19.0, "na tona o peixe da vida (%.0f -> %.0f)" % [hp, p.hp])
	# sem folego, escapa
	await dive()
	await stab(school, fi.chest() + p.forward() * 1.6)
	p.breath = 0.05
	await frames(15)
	check(lost == 1 and fi.bag.is_empty() and fi.stuck == null, "sem folego o peixe escapa")
	p.refill()
	# a mira gruda, e soltar cedo tambem estoca
	await dive()
	school.fishes[0].global_position = fi.chest() + p.forward() * 1.5
	c.press("square")
	await frames(2)
	c.held.clear()
	await frames(50)
	check(fi.stuck != null, "um toque rapido arma e estoca sozinho")
	# o cardume se refaz e sair da agua guarda a lanca
	school.set_physics_process(true)
	g._go(Vector3.ZERO)
	await frames(60 * 16)
	check(not fi.spear.hold.visible and not fi.busy(), "fora d'agua a lanca some")
	check(school.fishes.size() == 7, "outros peixes chegam (%d)" % school.fishes.size())
	print("RESULTADO: %s" % ("TUDO OK" if fails == 0 else "%d falhas" % fails))
	quit(1 if fails else 0)
