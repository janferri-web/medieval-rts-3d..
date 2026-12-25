extends SceneTree
## Confere a decoracao da caverna: passagem livre, pecas no lugar e desenhos.
## Uso: godot --headless --fixed-fps 60 -s res://tests/cave_decor_test.gd
var game: Game
var fails := 0

func check(c: bool, msg: String) -> void:
	print(("ok    " if c else "FALHA ") + msg)
	if not c:
		fails += 1

func _initialize() -> void:
	Game.map = "caverna"
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	run()

## Largura livre em volta do caminho, medida de lado a lado contra tudo que barra.
func free_width(a: Vector2, b: Vector2, v: Caverna) -> float:
	var space := game.player.get_world_3d().direct_space_state
	var d := (b - a).normalized()
	var side := Vector3(-d.y, 0, d.x)
	var least := 99.0
	for k in int(a.distance_to(b) / 0.5):
		var p := a.lerp(b, k * 0.5 / a.distance_to(b))
		var wide := 0.0
		for s: float in [-1.0, 1.0]:
			var near := 8.0
			for h: float in [0.6, 1.1, 1.7]:
				var from := Vector3(p.x, v.ground(p.x, p.y) + h, p.y)
				var hit := space.intersect_ray(PhysicsRayQueryParameters3D.create(from, from + side * s * 8.0, 1, [game.player.get_rid()]))
				if hit:
					near = minf(near, from.distance_to(hit["position"]))
			wide += near
		least = minf(least, wide)
	return least

func run() -> void:
	for i in 8:
		await physics_frame
	var v := game.valley as Caverna
	print("montagem da decoracao: %d ms" % v.times[&"_decor"])
	var groups: Dictionary = v.decor.groups
	var want := [[true, true, false, true], [false, false, true, true], [false, false, false, true], [false, false, false, false]]
	var right := true
	for state in 4:
		v.decor.set_state(state)
		var got := ["conselheiro", "presa", "solta", "preso"].map(func(k): return (groups[k] as Node3D).visible)
		right = right and got == want[state]
	check(right, "os quatro estados ligam e desligam o certo (nunca duas Aranhas)")
	v.decor.set_state(0)
	for room: String in ["c1", "c2", "c3", "c4", "c5", "c6", "c7", "c8", "c9", "c10", "c11", "c12", "c13"]:
		var kinds := {}
		var tris := 0
		var draws := 0
		for e: Array in v.pieces:
			var o: Node = e[0]
			if String(o.name).begins_with(room + "_"):
				kinds[String(o.name).rstrip("0123456789").trim_suffix("_").trim_suffix("_a").trim_suffix("_b")] = true
				for m: Node in K1Decor._meshes(o):
					draws += 1
					if m is MultiMeshInstance3D:
						var mm := (m as MultiMeshInstance3D).multimesh
						tris += mm.instance_count * mm.mesh.get_faces().size() / 3
					else:
						tris += (m as MeshInstance3D).mesh.get_faces().size() / 3
		print("%s: %d tipos %s, %d desenhos, %d triangulos a mais" % [room, kinds.size(), kinds.keys(), draws, tris])
		check(kinds.size() >= (2 if room in ["c11", "c12"] else 4) and kinds.size() <= 12, room + ": ate 12 tipos de objeto")
	var least := 99.0
	for i in CaveDecor.C1_PATH.size() - 1:
		least = minf(least, free_width(CaveDecor.C1_PATH[i], CaveDecor.C1_PATH[i + 1], v))
	check(least >= 1.5, "C1: passagem continua livre (ponto mais justo: %.2f m)" % least)
	least = 99.0
	for id: String in ["entrada > gruta solar", "gruta solar > mina", "gruta solar > ametistas", "gruta solar > prisao"]:
		var pts: Array = Caverna.TRAILS[id]
		for i in pts.size() - 1:
			var a := Vector2(pts[i][0], pts[i][1])
			if a.distance_to(Vector2(0, 62)) < 22.0:
				least = minf(least, free_width(a, Vector2(pts[i + 1][0], pts[i + 1][1]), v))
	check(least >= 1.5, "C2: caminhos da gruta solar livres (ponto mais justo: %.2f m)" % least)
	least = 99.0
	for id: String in ["gruta solar > mina", "mina > ametistas", "mina > ninho"]:
		var pts: Array = Caverna.TRAILS[id]
		for i in pts.size() - 1:
			var a := Vector2(pts[i][0], pts[i][1])
			var b := Vector2(pts[i + 1][0], pts[i + 1][1])
			if a.x < -20.0 and b.x < -20.0 and a.y > 25.0 and b.y > 25.0:
				least = minf(least, free_width(a, b, v))
	check(least >= 1.5, "C3: caminhos da mina livres (ponto mais justo: %.2f m)" % least)
	for id: String in Caverna.TRAILS:  # todos os caminhos da caverna
		var pts: Array = Caverna.TRAILS[id]
		var tight := 99.0
		for i in pts.size() - 1:
			tight = minf(tight, free_width(Vector2(pts[i][0], pts[i][1]), Vector2(pts[i + 1][0], pts[i + 1][1]), v))
		print("   %s: %.2f m" % [id, tight])
	print("%d falhas" % fails)
	quit(fails)
