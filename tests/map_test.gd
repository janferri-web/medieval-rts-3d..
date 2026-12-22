extends SceneTree
## Percorre o mapa Val Cinerea sozinho: caminho principal inteiro, desvios,
## barrancos que nao deixam sair, volta da agua e tecnicas na ladeira.
## Uso: godot --headless --fixed-fps 60 -s res://tests/map_test.gd

var game: Game
var p: Player
var v: Valley
var fails: Array[String] = []
var walked := 0.0


func check(c: bool, msg: String) -> void:
	print(("ok    " if c else "FALHA ") + msg)
	if not c:
		fails.append(msg)


func _initialize() -> void:
	game = load("res://scenes/main.tscn").instantiate()
	game.mode = "mapa"
	root.add_child(game)
	run()


func put(x: float, z: float) -> void:
	p.global_position = Vector3(x, v.ground(x, z) + 0.2, z)
	p.velocity = Vector3.ZERO
	p._enter(Player.State.MOVE)
	p.controls.move = Vector2.ZERO
	await frames(20)


func frames(n: int) -> void:
	for i in n:
		await physics_frame


## Corre ate o ponto com o joystick; devolve se chegou.
func go(x: float, z: float) -> bool:
	var limit := 120 + int(Vector2(x - p.global_position.x, z - p.global_position.z).length() / 3.0 * 60.0)
	for i in limit:
		var to := Vector2(x - p.global_position.x, z - p.global_position.z)
		if to.length() < 1.5:
			p.controls.move = Vector2.ZERO
			return true
		game.rig.yaw = atan2(to.x, to.y) + PI
		p.controls.move = Vector2(0, -1)
		var before := p.global_position
		await physics_frame
		walked += before.distance_to(p.global_position)
	p.controls.move = Vector2.ZERO
	print("   parou em ", p.global_position, " indo para ", Vector2(x, z))
	return false


func route(pts: Array) -> bool:
	for q: Vector2 in pts:
		if not await go(q.x, q.y):
			return false
	return true


func run() -> void:
	await frames(5)
	p = game.player
	v = game.valley
	print("montagem: %d ms" % v.build_ms)
	game.encounters.clear()  # aqui so o terreno; os inimigos tem o map_enemy_test
	await frames(30)
	check(p.is_on_floor() and absf(p.global_position.y - v.ground(0, 0)) < 0.2, "comeca de pe na estrada")
	var seen := {}
	# --- caminho principal, do comeco ao castelo, a pe
	check(await route([Vector2(6, 30), Vector2(-8, 58), Vector2(0, 78)]), "estrada ate a aldeia")
	seen[game.zone] = true
	check(await route([Vector2(5, 95), Vector2(14, 118)]), "atravessa a praca")
	seen[game.zone] = true
	check(await route([Vector2(28, 138), Vector2(38, 162), Vector2(16, 188), Vector2(0, 206)]), "bosque ate a ponte")
	seen[game.zone] = true
	check(await route([Vector2(0, 227)]) and p.global_position.y > 13.5, "em cima da ponte (%.1f m)" % p.global_position.y)
	check(await route([Vector2(0, 246), Vector2(-15, 266), Vector2(6, 284), Vector2(0, 297)]), "subida ate o portao")
	check(await route([Vector2(0, 312)]), "entra no patio do castelo")
	seen[game.zone] = true
	print("   caminho principal: %.0f m" % walked)
	# --- desvios opcionais
	await put(6, 30)
	check(await route([Vector2(28, 38), Vector2(42.5, 46)]), "desvio: pasto e dentro do celeiro")
	seen[game.zone] = true
	await put(-12, 101)
	check(await route([Vector2(-22, 102), Vector2(-60, 106), Vector2(-67, 108), Vector2(-80, 108)]) and p.global_position.y > 4.4, "desvio: lago e pier")
	seen[game.zone] = true
	await put(38, 162)
	check(await route([Vector2(67, 172)]), "desvio: capela do bosque")
	seen[game.zone] = true
	check(seen.size() >= 6, "nome das zonas aparece (%s)" % ", ".join(PackedStringArray(seen.keys())))
	# --- barrancos: correndo e pulando para fora, nao sai do mapa
	var r := RandomNumberGenerator.new()
	r.seed = 3
	var worst := 0.0
	var where := Vector3.ZERO
	for t in 36:
		var s: Array = v.segs[r.randi() % v.segs.size()]
		var k := r.randf()
		var c: Vector2 = s[0] + s[1] * k
		if absf(c.y - Valley.GORGE_Z) < 16.0:
			continue
		var side: Vector2 = (s[1] as Vector2).normalized().rotated(PI / 2 if t % 2 else -PI / 2)
		await put(c.x, c.y)
		for i in 260:
			game.rig.yaw = atan2(side.x, side.y) + PI
			p.controls.move = Vector2(0, -1)
			if i % 45 == 20:
				p.press("cross")
			await physics_frame
			var q := p.global_position
			if v.walk_dist(q.x, q.z) > worst and not game.sinking and q.y > 3.0:
				worst = v.walk_dist(q.x, q.z)
				where = q
	check(worst < 6.0, "barrancos seguram o samurai (maximo %.1f m fora, em %s)" % [worst, where])
	# --- agua: volta para o ultimo lugar firme
	await put(-68, 104)
	var safe := game.safe_pos
	await put(-90, 118)
	await frames(90)
	check(p.global_position.distance_to(safe) < 3.0, "cair no lago devolve para a margem")
	await put(0, 208)
	p.global_position = Vector3(9, 9, 227)
	await frames(150)
	check(p.global_position.y > 12.0, "cair na garganta devolve para a borda")
	# --- tecnicas acompanham a ladeira
	await put(-15, 266)
	var dir := Vector2(21, 18).normalized()
	p.facing = atan2(dir.x, dir.y)
	p.press("wind")
	await frames(45)
	check(p.winds.size() > 0, "Kamaitachi sai na ladeira")
	if p.winds.size() > 0 and is_instance_valid(p.winds[-1]):
		var w: WindBlade = p.winds[-1]
		check(absf(w.global_position.y - v.ground(w.global_position.x, w.global_position.z) - 1.0) < 0.5, "lamina de vento acompanha o chao")
	await frames(60)
	p.essence = 100.0
	p.press("cyclone")
	for i in 150:
		await physics_frame
		if p.cyclones.size() > 0:
			break
	await frames(60)
	check(p.cyclones.size() > 0, "Ciclone sai na ladeira")
	if p.cyclones.size() > 0 and is_instance_valid(p.cyclones[0]):
		var c: Node3D = p.cyclones[0]
		check(absf(c.global_position.y - v.ground(c.global_position.x, c.global_position.z)) < 0.5, "ciclone acompanha o chao")
	print("map_test: %d falhas" % fails.size())
	for f in fails:
		print("  - " + f)
	quit(1 if fails.size() > 0 else 0)
