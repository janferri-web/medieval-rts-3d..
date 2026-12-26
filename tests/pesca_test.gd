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


func refill(school: FishSchool) -> void:
	school.back.clear()
	while school.fishes.size() < 5:
		school._add(Vector3(-5, -1.2, 54))


func stab(school: FishSchool, at: Vector3) -> void:
	refill(school)
	school.set_physics_process(false)
	for f in school.fishes:
		f.fear = 0.0
		f.alarm = 0.0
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
	var school: FishSchool
	var big: FishSchool
	var others := {}
	for s: FishSchool in get_nodes_in_group("cardume"):
		others[s.kind] = s
		if s.kind == "carpa":
			school = s
		elif s.kind == "namazu":
			big = s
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
	check(out == 0 and school.fishes.size() == 5, "cinco carpas, todas dentro da parte funda")
	check(get_nodes_in_group("cardume").size() == 6 and big.fishes[0].global_position.y < -3.7, "seis especies; o bagre fica no fundo")
	check(others["jau"].fishes[0].global_position.y < -3.6 and others["jau"].fishes[0].size > 1.4, "o jau, grande, no fundo")
	for k: String in ["tucunare", "jau"]:
		var skin: MeshInstance3D = others[k].fishes[0].skin
		var box := skin.mesh.get_aabb().size
		check(box.z > 0.95 and box.z < 1.1 and Purse.FISH.has(k), "%s: modelo proprio, de 1 de comprimento, e o mercador compra" % k)
	for s: FishSchool in get_nodes_in_group("cardume"):  # so as carpas nos testes de mira
		if s != school:
			s.remove_from_group("cardume")
			s.set_physics_process(false)
	# quem chega devagar nao assusta; quem chega rapido, sim
	await dive()
	check(fi.on and fi.spear.hold.visible and not p.samurai.sword_in_hand, "mergulhado: lanca na mao, katana guardada")
	school.set_physics_process(false)
	var f0 := school.fishes[0]
	for pair: Array in [[0.6, false], [2.3, true]]:
		for f in school.fishes:
			f.fear = 0.0
			f.global_position = Hall.fish_room(Vector3(5, -1.2, 54))
		f0.global_position = fi.chest() + Vector3(0, 0, 1.2)
		f0.alarm = 0.0
		p.set_physics_process(false)
		p.velocity = Vector3(0, 0, pair[0])
		for i in 72:
			school._physics_process(1.0 / 60.0)
			if f0.fear > 0.0:
				break
			f0.global_position = fi.chest() + Vector3(0, 0, 1.2)
		p.set_physics_process(true)
		check((f0.fear > 0.0) == pair[1], "a %.1f m/s o peixe %s" % [pair[0], "foge" if pair[1] else "fica calmo"])
	# erra: nenhum peixe por perto
	await dive()
	var room := school.inside
	school.inside = func(q: Vector3) -> Vector3: return q
	for f in school.fishes:
		f.global_position = fi.chest() + p.forward() * 11.0
	await stab(school, Vector3.INF)
	check(missed == 1 and fi.stuck == null and fi.bag.is_empty(), "sem peixe perto: a estocada erra")
	school.inside = room
	# longe: o samurai avanca sozinho ate o peixe
	await dive()
	refill(school)
	for f in school.fishes:
		f.global_position = Hall.fish_room(Vector3(-5, -1.2, 54))
	var was := p.global_position
	await stab(school, fi.chest() + p.forward() * 4.6)
	check(fi.stuck != null and p.global_position.distance_to(was) > 2.0, "a 4,6 m: da o bote e crava (andou %.1f m)" % p.global_position.distance_to(was))
	fi.drop()
	# boiando, □ ja mergulha atras do peixe
	refill(school)
	school.set_physics_process(false)
	g.go_pool()
	p.global_position = Vector3(0, Hall.LEVEL - Player.SWIM_SURFACE, 48.2)
	await frames(30)
	for f in school.fishes:
		f.global_position = Hall.fish_room(Vector3(-5, -1.2, 54))
	school.fishes[0].global_position = Vector3(0, -2.4, 51.0)
	check(p.is_swimming() and not p.diving, "boiando")
	c.press("square")
	c.held["square"] = true
	await frames(50)
	check(p.diving and fi.target == school.fishes[0] and school.fishes[0].marked, "na tona, segurar □ mergulha e marca o peixe")
	c.held.clear()
	await frames(70)
	check(fi.stuck != null or not fi.bag.is_empty(), "e soltar crava")
	fi.drop()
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
	# peixe em fuga nao aceita a mira
	await dive()
	refill(school)
	school.fishes[0].fear = 1.0
	school.fishes[0].global_position = fi.chest() + p.forward() * 1.5
	for f in school.fishes.slice(1):
		f.global_position = Hall.fish_room(Vector3(-5, -1.2, 54))
	fi._seek(p.forward())
	check(fi.target != school.fishes[0], "peixe assustado foge da mira")
	school.fishes[0].fear = 0.0
	# a mira gruda, e soltar cedo tambem estoca
	await dive()
	refill(school)
	school.fishes[0].global_position = fi.chest() + p.forward() * 1.5
	c.press("square")
	await frames(2)
	c.held.clear()
	await frames(50)
	check(fi.stuck != null, "um toque rapido arma e estoca sozinho")
	refill(school)
	# susto passado pelo vizinho, sem ninguem na agua
	g._go(Vector3.ZERO)
	await frames(5)
	for f in school.fishes:
		f.alarm = 1.0
	school._physics_process(1.0 / 60.0)
	check(school.fishes.all(func(f): return f.global_position.is_finite() and f.vel.is_finite()), "susto sem ninguem na agua nao quebra o cardume")
	# os fortes brigam: sem apertar escapam, apertando a mao segura
	school.remove_from_group("cardume")
	for kind: String in ["namazu", "tucunare", "jau"]:
		big = others[kind]
		big.add_to_group("cardume")
		for press: bool in [false, true]:
			await dive()
			fi.drop()
			if big.fishes.is_empty():
				big._add(Vector3(0, -4, 52))
			p.hp = 30.0
			await stab(big, fi.chest() + p.forward() * 1.6)
			check(fi.phase == SpearFishing.Phase.FIGHT, "%s comeca a briga" % kind)
			var from := p.global_position
			var secs := 0.0
			while fi.phase == SpearFishing.Phase.FIGHT and secs < 8.0:
				if press:
					c.press("square")
				await frames(10)
				secs += 1.0 / 6.0
			c.held.clear()
			check((fi.stuck != null) == press, "%s (%.1f s, arrastou %.1f m)" % ["apertando, segura" if press else "sem apertar, escapa", secs, from.distance_to(p.global_position)])
		fi.drop()
		big.remove_from_group("cardume")
	school.add_to_group("cardume")
	# o cardume se refaz e sair da agua guarda a lanca
	school.set_physics_process(true)
	g._go(Vector3.ZERO)
	await frames(60 * 16)
	check(not fi.spear.hold.visible and not fi.busy(), "fora d'agua a lanca some")
	check(school.fishes.size() == 5, "outros peixes chegam (%d)" % school.fishes.size())
	print("RESULTADO: %s" % ("TUDO OK" if fails == 0 else "%d falhas" % fails))
	quit(1 if fails else 0)
