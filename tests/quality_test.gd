extends SceneTree
## Qualidade grafica, medidor e a tabela do que se ve na caverna.
## Uso: godot --headless --fixed-fps 60 -s res://tests/quality_test.gd
var fails := 0

func check(c: bool, msg: String) -> void:
	print(("ok    " if c else "FALHA ") + msg)
	if not c:
		fails += 1

func _initialize() -> void:
	run()

func open(map: String) -> Game:
	Game.map = map
	var g: Game = load("res://scenes/main.tscn").instantiate()
	root.add_child(g)
	for i in 20:
		await process_frame
	return g

func ranges(g: Game) -> Array:
	return g.valley.find_children("*", "MultiMeshInstance3D", true, false).map(func(m): return [m.visibility_range_begin, m.visibility_range_end])

func run() -> void:
	Quality._loaded = true  # nao usa nem estraga o que o jogador guardou
	Quality.level = Quality.ALTA
	Quality.meter = false
	var g := await open("")
	var full := ranges(g)
	check(root.scaling_3d_scale == 1.0 and Engine.max_fps == 0 and g.meter == null, "alta: imagem cheia, sem limite, medidor fora")
	Quality.level = Quality.ECONOMICA
	Quality.apply(root, g.valley)
	Quality.apply(root, g.valley)
	var low := ranges(g)
	var fits := true
	for i in full.size():
		fits = fits and is_equal_approx(low[i][1], full[i][1] * 0.6) and is_equal_approx(low[i][0], full[i][0] * 0.6)
	check(fits and full.any(func(r): return r[1] > 0.0), "economica: vegetacao vai menos longe, e aplicar duas vezes nao encolhe de novo")
	check(is_equal_approx(root.scaling_3d_scale, 0.7) and Engine.max_fps == 60, "economica: 3D menor e limite de 60")
	Quality.level = Quality.ALTA
	Quality.apply(root, g.valley)
	check(ranges(g) == full and root.scaling_3d_scale == 1.0 and Engine.max_fps == 0, "voltar para alta devolve tudo")
	# automatica: aperta quando o aparelho nao acompanha, volta quando sobra
	Quality.level = Quality.AUTOMATICA
	Quality.apply(root, g.valley)
	var s0 := root.scaling_3d_scale
	for i in 200:
		Quality.tune(root, 1.0 / 30.0)
	var s1 := root.scaling_3d_scale
	check(s1 < s0 - 0.2 and s1 >= Quality.LOW, "automatica: lento, a imagem 3D diminui (%.2f -> %.2f)" % [s0, s1])
	for i in 60 * 400:
		Quality.tune(root, 1.0 / 60.0)
	check(root.scaling_3d_scale > s1 + 0.1 and root.scaling_3d_scale <= s0, "automatica: folgado, volta a crescer (%.2f)" % root.scaling_3d_scale)
	Quality.level = Quality.ALTA
	Quality.apply(root, g.valley)
	# contas do medidor
	var d := Meter.blank()
	for i in 98:
		Meter.add(d, 10.0)
	Meter.add(d, 40.0)
	Meter.add(d, 120.0)
	check(d["n"] == 100 and d["slow"] == 1 and d["worst"] == 120.0 and absf(Meter.part(d, 0.5) - 10.0) <= 0.25 and absf(Meter.part(d, 0.99) - 40.0) <= 0.25, "contas: 99%%=%.2f pior=%.0f travadas=%d" % [Meter.part(d, 0.99), d["worst"], d["slow"]])
	# medidor no jogo: liga, conta por lugar, para no inventario
	g.set_meter(true)
	g.meter.wait = 0.05
	for i in 60:
		await process_frame
	var rows := Meter.rows("")
	check(rows.size() >= 1 and rows[0][0] == "Estrada do Vale", "conta no lugar certo: %s" % [rows.map(func(r): return r[0])])
	g._toggle_inventory()
	var n: int = Meter.log[""][rows[0][0]]["n"]
	for i in 30:
		await process_frame
	check(Meter.log[""][rows[0][0]]["n"] == n, "parado no inventario: nao conta")
	var sheet := Meter.sheet()
	g.inv_panel.add_child(sheet)
	await process_frame
	sheet.find_child("Zerar", true, false).pressed.emit()
	await process_frame
	check(Meter.log.is_empty() and not is_instance_valid(sheet), "zerar limpa e fecha a folha")
	g._toggle_inventory()
	g.set_meter(false)
	g.queue_free()
	for i in 5:
		await process_frame
	# caverna: raios sorteados, diferentes dos da tabela, nunca acertam regiao escondida
	g = await open("caverna")
	var v := g.valley as Caverna
	var main := v.get_node("CaveMain")
	for i in main.get_child_count():
		main.get_child(i).get_node("Colisao").set_meta("r", i)
	await physics_frame
	var space := g.get_world_3d().direct_space_state
	var rng := RandomNumberGenerator.new()
	rng.seed = 99
	var q := PhysicsRayQueryParameters3D.new()
	var spots := 0
	var miss := 0
	var shown := 0
	var worst := {}
	while spots < 700:
		var x := rng.randf_range(-96, 96)
		var z := rng.randf_range(-150, 126)
		if v.walk_dist(x, z) > -0.4:
			continue
		q.from = Vector3(x, maxf(v.ground(x, z), 0.0) + rng.randf_range(0.5, 5.0), z)
		q.to = q.from - Vector3.UP * 20.0
		var down := space.intersect_ray(q)
		if down.is_empty() or absf(down["position"].y - v.ground(x, z)) > 1.0 or not down["collider"].has_meta("r"):
			continue
		if space.intersect_ray(PhysicsRayQueryParameters3D.create(down["position"] - Vector3.UP * 0.05, down["position"] - Vector3.UP * 20.0, 1)):
			continue  # o ponto caiu dentro da pedra
		spots += 1
		var m := v.seen_from(q.from)
		for r in 9:
			shown += (m >> r) & 1
		for k in 1200:
			q.to = q.from + Vector3(rng.randfn(), rng.randfn(), rng.randfn()).normalized() * 300.0
			var hit := space.intersect_ray(q)
			if hit and hit["collider"].has_meta("r") and not (m >> int(hit["collider"].get_meta("r"))) & 1:
				miss += 1
				worst[[int(hit["collider"].get_meta("r")), Vector3i(q.from)]] = true
	print("   ", worst.keys().slice(0, 6))
	check(miss == 0, "caverna: %d de %d raios achariam um salao escondido; desenha em media %.1f de 9" % [miss, spots * 1200, float(shown) / spots])
	check(v.place_name(Vector3(-58, 9, 48)) == "Mina" and v.place_name(Vector3(0, 2, -112)) == "Santuário", "nomes dos lugares da caverna")
	print("%d falhas" % fails)
	quit(fails)
