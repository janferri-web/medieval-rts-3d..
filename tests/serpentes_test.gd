extends SceneTree
## Vale das Serpentes: entrar e sair pela Fresta, andar as trilhas, a cauda, os
## atalhos, os paredoes que nao se escalam e o jogo salvo.
## Uso: godot --headless --fixed-fps 60 -s res://tests/serpentes_test.gd -- [viagem|trilhas|paredes]
var fails := 0
var g: Game


func check(ok: bool, what: String, more: Variant = "") -> void:
	print(("ok    " if ok else "FALHA ") + what + " " + str(more))
	if not ok:
		fails += 1


func frames(n: int) -> void:
	for i in n:
		await physics_frame


func open(map: String, door := "") -> void:
	Game.map = map
	Game.door = door
	paused = false
	change_scene_to_file("res://scenes/main.tscn")
	await frames(30)
	g = current_scene as Game


func arrive() -> void:
	var limit := Time.get_ticks_msec() + 60000
	var old := g
	while (current_scene == old or not current_scene is Game or Loading.on) and Time.get_ticks_msec() < limit:
		await physics_frame
	g = current_scene as Game
	await frames(50)


func put(p: Vector2) -> void:
	g.player.global_position = Vector3(p.x, g.valley.ground(p.x, p.y) + 0.4, p.y)
	g.player.velocity = Vector3.ZERO
	await frames(25)


## Empurra o joystick para `to`; devolve verdadeiro se chegou.
func walk(to: Vector2, seconds := 12.0) -> bool:
	for i in int(seconds * 60):
		var d := to - Vector2(g.player.global_position.x, g.player.global_position.z)
		if g.leaving or not is_instance_valid(g.player):
			return true
		if d.length() < 0.5:
			g.controls.move = Vector2.ZERO
			return true
		push(d.normalized())
		await physics_frame
	g.controls.move = Vector2.ZERO
	return false


func push(d: Vector2) -> void:
	var f := g.rig.global_transform.basis.z
	var back := Vector2(f.x, f.z).normalized()
	var side := Vector2(back.y, -back.x)
	g.controls.move = Vector2(d.dot(side), d.dot(back))


func trail(id: String, line: Array) -> void:
	var all: Array = line.duplicate()
	await put(Vector2(all[0].x, all[0].y))
	var stuck := ""
	for q: Vector4 in all:
		if stuck == "" and not await walk(Vector2(q.x, q.y)):
			stuck = "parou em %s indo a %s (%s)" % [g.player.global_position, q, touching()]
	check(stuck == "", "anda por " + id, stuck)


## Em que ele esta encostado.
func touching() -> Array:
	var list: Array = []
	for i in g.player.get_slide_collision_count():
		var c := g.player.get_slide_collision(i)
		var o := c.get_collider() as Node3D
		list.append([o.get_class(), o.global_position, c.get_collider_shape().shape.get_class(), c.get_normal(), c.get_position()])
	return list


func hand() -> String:
	return g.controls.use_label if g.near_act.is_valid() else ""


func _initialize() -> void:
	SaveGame.path = "user://teste_serpentes.json"
	Diary.path = "user://teste_andamento_vale.txt"
	create_timer(4000.0).timeout.connect(func(): print("FALHA tempo esgotado"); quit(1))
	var which := OS.get_cmdline_user_args()
	Game.fresh()
	await process_frame
	if which.is_empty() or which[0] == "viagem":
		await trips()
	if which.is_empty() or which[0] == "trilhas":
		await trails()
	if which.is_empty() or which[0] == "paredes":
		await walls()
	print("%d falhas" % fails)
	quit(fails)


func trips() -> void:
	await open("abrigo")
	var at := Fresta.frame(g.valley)
	var front := at * Vector3(0, 0, 3.2)
	var spot := Vector2(at.origin.x, at.origin.z)
	check(not Serpentes.found and Serpentes.page() == "", "de longe nao se sabe do portal")
	await put(Vector2(-43, 69.5))
	check(await walk(Vector2(-53.5, 77)) and await walk(Vector2(front.x, front.z)), "da margem ate o portal, a pe", g.player.global_position)
	await frames(150)
	check(Game.map == "abrigo" and not g.leaving, "ficar em frente nao atravessa")
	check(Serpentes.found and Serpentes.page() != "", "de perto, anota no diario")
	g.wanted.set_process(false)
	g.cleft.refused = false
	Tourney.reset()
	g.player.riding.horse = Horse.new()
	check(g.cleft.block() != "", "a cavalo nao entra", g.cleft.block())
	g.player.riding.horse.free()
	g.player.riding.horse = null
	g.player.essence = 33.0
	g.remedies = 2
	walk(spot, 3.0)
	await arrive()
	check(Game.map == "serpentes" and Game.door == "fresta" and g.valley is ValeSerpentes, "carrega o vale")
	check(g.player.is_on_floor() and g.player.global_position.distance_to(g.valley.arrivals["fresta"][0]) < 1.0, "de pe na Pedra de Volta", g.player.global_position)
	check(g.remedies == 2 and Serpentes.entered, "leva o que tinha")
	var hour := Game.hour
	await frames(120)
	check(is_equal_approx(hour, Game.hour), "o tempo da vila espera")
	var home := Vector2(ValeSerpentes.RETURN.x, ValeSerpentes.RETURN.z + 1.2)
	check(await walk(home - Vector2(0, 2.4)), "volta ate a frente do portal")
	await frames(60)
	check(Game.map == "serpentes" and not g.leaving, "em frente ainda nao sai")
	# salvo no vale
	Serpentes.seen[Serpentes.POCOS] = true
	var d: Dictionary = JSON.parse_string(JSON.stringify(g.snapshot()))
	check(SaveGame.write(d) and SaveGame.restore() and Game.map == "serpentes" and Serpentes.seen.has(Serpentes.POCOS) and Serpentes.entered, "guarda e recupera o que ja viu")
	d.erase("serpentes")
	d["map"] = "abrigo"
	SaveGame.write(d)
	check(SaveGame.restore() and not Serpentes.found and Serpentes.rest == "V1", "salvo antigo continua valendo")
	Serpentes.found = true
	await open("serpentes", "fresta")
	walk(home, 5.0)
	await arrive()
	check(Game.map == "abrigo" and g.player.is_on_floor() and g.player.global_position.distance_to(g.valley.arrivals["fresta"][0]) < 1.0, "de volta a mata", g.player.global_position)
	await frames(120)
	check(Game.map == "abrigo" and not g.leaving, "reaparece fora do portal")
	# com inimigo por perto nao passa
	g.wanted.set_process(false)
	Serpentes.found = true
	var before: int = Performance.get_monitor(Performance.OBJECT_NODE_COUNT)
	for i in 4:
		g.near_act = Callable()
		g._travel("serpentes" if i % 2 == 0 else "abrigo", "fresta")
		await arrive()
	var after: int = Performance.get_monitor(Performance.OBJECT_NODE_COUNT)
	check(Game.map == "abrigo" and after < before * 1.1, "idas e voltas nao acumulam nos", [before, after])


func trails() -> void:
	Serpentes.reset()
	await open("serpentes")
	var v := g.valley as ValeSerpentes
	await trail("V1 a V2", ValeSerpentes.MAIN)
	await put(Vector2(0, -39))
	check(not await walk(Vector2(0, -50), 5.0) and g.player.global_position.z > -44.0, "a cauda fecha o meio", g.player.global_position)
	for q: Array in [[Vector2(-12.5, -43.5), Vector2(-21, -51), "atalho dos pocos fechado"], [Vector2(12.5, -43.5), Vector2(21, -51), "atalho das raizes fechado"]]:
		await put(q[0])
		check(not await walk(q[1], 5.0), q[2], g.player.global_position)
	await trail("V2 a V3", ValeSerpentes.WEST)
	check(Serpentes.seen.has(Serpentes.POCOS) and not Serpentes.tail_gone, "chegou aos pocos")
	await frames(200)
	await trail("atalho dos pocos", ValeSerpentes.CUT_W)
	check(not Serpentes.tail_gone, "um lado so nao move a cauda")
	await trail("V2 a V4", ValeSerpentes.EAST)
	await trail("V4 ao abrigo", ValeSerpentes.TO_X)
	await put(Vector2(29, -54))
	await trail("atalho das raizes", ValeSerpentes.CUT_E)
	check(Serpentes.tail_gone, "de volta a clareira, a cauda se recolhe")
	await frames(430)
	await trail("V2 ao altar", ValeSerpentes.MIDDLE.slice(0, 9) + [Vector4(0, -118, 0, 0)])
	await frames(20)
	check(hand() == "Examinar" and g.player.global_position.y > 8.0, "no altar", g.player.global_position)
	var back: Array = ValeSerpentes.MIDDLE.slice(0, 9)
	back.reverse()
	await trail("altar a V2", back)
	# cai na agua rasa do lago e sai sozinho pela passagem
	await put(Vector2(10, -93))
	check(await walk(Vector2(0, -80)), "anda no disco")
	var a := 0.8
	await put(Vector2(sin(a), cos(a)) * 14.5 + Vector2(0, -93))
	check(g.player.is_on_floor() and await walk(Vector2(3, -90)), "sai do fosso raso", [g.player.global_position, g.player.state, touching()])
	for q: Array in ValeSerpentes.POOLS:
		await put(Vector2(q[0], q[1]))
		await frames(40)
		check(g.player.is_on_floor() and g.player.state == Player.State.MOVE, "de pe no poco", [g.player.global_position, g.player.state, g.player.is_on_floor(), touching()])
	await put(Vector2(-42.5, -70.5))
	check(await walk(Vector2(-43, -64)) and await walk(Vector2(-42.5, -57)) and await walk(Vector2(-36, -55)), "desce dos pocos ate a clareira", g.player.global_position)
	check(v.place_name(Vector3(0, 0, -93)) == "Lago da Rainha", "nome do lugar")


## Empurra contra os paredoes em toda a volta, pulando: ninguem sobe nem sai.
func walls() -> void:
	Serpentes.seen = {Serpentes.POCOS: true, Serpentes.RAIZES: true}
	Serpentes.tail_gone = true
	await open("serpentes")
	var v := g.valley as ValeSerpentes
	var tries := 0
	var bad: Array = []
	for line: Array in [ValeSerpentes.MAIN, ValeSerpentes.WEST, ValeSerpentes.EAST, ValeSerpentes.MIDDLE, ValeSerpentes.CUT_W, ValeSerpentes.CUT_E, ValeSerpentes.TO_X]:
		for i in line.size() - 1:
			var a := Vector2(line[i].x, line[i].y)
			var b := Vector2(line[i + 1].x, line[i + 1].y)
			var mid := a.lerp(b, 0.5)
			var side := (b - a).normalized().orthogonal()
			for s: float in [-1.0, 1.0]:
				await put(mid)
				for f in 170:
					push(side * s)
					if f % 45 == 20:
						g.controls.button_pressed.emit("cross")
					await physics_frame
				g.controls.move = Vector2.ZERO
				tries += 1
				var p := g.player.global_position
				if v.walk_dist(p.x, p.z) > 1.6 and not v._in_pools(p.x, p.z, 2.7):
					bad.append([mid, s, p, snappedf(v.walk_dist(p.x, p.z), 0.1)])
	for id: String in v.zones:
		var q: Vector4 = v.zones[id]
		for i in 6:
			var dir := Vector2.from_angle(TAU * i / 6.0 + 0.3)
			await put(Vector2(q.x, q.y))
			for f in 60 + int(q.z * 13):
				push(dir)
				if f % 45 == 20:
					g.controls.button_pressed.emit("cross")
				await physics_frame
			g.controls.move = Vector2.ZERO
			tries += 1
			var p := g.player.global_position
			if v.walk_dist(p.x, p.z) > 1.6 and not v._in_pools(p.x, p.z, 2.7):
				bad.append([id, i, p, snappedf(v.walk_dist(p.x, p.z), 0.1)])
	check(bad.is_empty(), "paredoes nao se escalam (%d tentativas)" % tries, bad)
