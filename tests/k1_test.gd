extends SceneTree
## Casa do irmao (K1): da para andar por tudo, as pecas estao no lugar e uma so vez.
## Uso: godot --headless --fixed-fps 60 -s res://tests/k1_test.gd

var game: Game
var p: Player
var v: Abrigo
var home: Transform3D
var fails := 0


func check(c: bool, msg: String) -> void:
	print(("ok    " if c else "FALHA ") + msg)
	if not c:
		fails += 1


func _initialize() -> void:
	Game.map = "abrigo"
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	run()


func here() -> Vector3:
	return home.affine_inverse() * p.global_position


## Anda pelos pontos da casa (x, z), so com o direcional. Devolve onde parou.
func walk(path: Array, msg: String, y: float) -> void:
	for q: Vector2 in path:
		var ok := false
		for i in 240:
			var d := q - Vector2(here().x, here().z)
			if d.length() < 0.3:
				ok = true
				break
			var w := home.basis * Vector3(d.x, 0, d.y)
			game.rig.yaw = atan2(w.x, w.z) + PI
			p.controls.move = Vector2(0, -0.8)
			await physics_frame
		p.controls.move = Vector2.ZERO
		if not ok:
			check(false, "%s: parou em %.2v indo para %.2v" % [msg, here(), q])
			return
	for i in 10:
		await physics_frame
	check(absf(here().y - y) < 0.35, "%s (altura %.2f)" % [msg, here().y])


func run() -> void:
	await physics_frame
	v = game.valley as Abrigo
	p = game.player
	home = v.house_at(7)
	for e in get_nodes_in_group("enemies"):
		e.queue_free()
	p.global_position = home * Vector3(0.9, 0.4, 6.0)
	p.velocity = Vector3.ZERO
	for i in 20:
		await physics_frame
	const U := Homes.H0 + 0.16
	await walk([Vector2(0.9, 3.2), Vector2(0.9, 0.7), Vector2(3.1, 0.7), Vector2(3.1, -2.3)], "rua, mesa e armadura", 0.0)
	await walk([Vector2(1.4, -2.55), Vector2(-0.6, -2.5), Vector2(-0.6, 0.8), Vector2(3.3, 1.6)], "volta da mesa ate o bonsai", 0.0)
	await walk([Vector2(-0.6, 0.8), Vector2(-0.6, -2.7), Vector2(-4.05, -2.7), Vector2(-4.05, -1.4), Vector2(-4.05, 2.2)], "desce ao porao", -Homes.DEEP)
	await walk([Vector2(-4.05, -1.4), Vector2(-4.05, -2.7), Vector2(-2.4, -2.5)], "volta do porao", 0.0)
	await walk([Vector2(-2.4, 2.9), Vector2(-4.05, 3.45), Vector2(-4.05, 2.6), Vector2(-4.05, -1.9)], "passa pelas espadas e sobe", U)
	await walk([Vector2(-3.7, -3.4), Vector2(-1.2, -3.4), Vector2(1.3, -1.6), Vector2(4.1, -1.3), Vector2(4.2, -2.6)], "retrato, janela do fundo e cama", U)
	await walk([Vector2(4.1, -0.8), Vector2(3.0, 1.0), Vector2(2.6, 3.3), Vector2(4.2, 3.4)], "escrivaninha, estante e mascara", U)
	await walk([Vector2(2.3, 3.3), Vector2(0.9, 3.0), Vector2(0.9, 5.0)], "sacada", U)
	await walk([Vector2(0.9, 3.0), Vector2(-2.4, 0.0), Vector2(-2.6, -2.6), Vector2(-4.05, -2.4), Vector2(-4.05, 2.8)], "volta e desce", 0.0)
	await walk([Vector2(-2.4, 2.9), Vector2(0.9, 2.9), Vector2(0.9, 6.0)], "sai para a rua", 0.0)
	# pecas
	check(v.find_children("*", "Node3D", true, false).filter(func(n): return n is K1Decor).size() == 1, "uma casa so com estes moveis")
	var k: K1Decor = v.find_children("*", "Node3D", true, false).filter(func(n): return n is K1Decor)[0]
	var kinds := {}
	var tris := 0
	var draws := 0
	for o in k.pieces:
		kinds[o.get_meta("peca")] = int(kinds.get(o.get_meta("peca"), 0)) + 1
		for m in K1Decor._meshes(o):
			for s in (m as MeshInstance3D).mesh.get_surface_count():
				draws += 1
				tris += (m as MeshInstance3D).mesh.surface_get_arrays(s)[Mesh.ARRAY_INDEX].size() / 3
	check(kinds.size() == 12 and k.pieces.size() == 14 and kinds["banco"] == 3, "12 tipos, 14 pecas, 3 bancos")
	check(tris < 42850, "%d triangulos em %d desenhos" % [tris, draws])
	var desk: Node3D = k.pieces.filter(func(o): return o.get_meta("peca") == "escrivaninha")[0]
	var drawer := desk.find_child("gaveta", true, false)
	check(drawer != null and drawer.find_child("desenho", true, false) != null, "gaveta solta, com o desenho dentro dela")
	for o in k.pieces:  # nada atravessa parede nem piso
		var b := AABB()
		for m in K1Decor._meshes(o):
			var t := k.global_transform.affine_inverse() * m.global_transform * m.get_aabb()
			b = t if b.size == Vector3.ZERO else b.merge(t)
		var up := b.position.y > 2.5
		var hx := 4.93 if up else 4.71
		var hz := 4.18 if up else 3.96
		check(b.position.x > -hx and b.end.x < hx and b.position.z > -hz and b.end.z < hz and b.position.y > (U - 0.02 if up else 0.02), "%s cabe (%.2v a %.2v)" % [o.get_meta("peca"), b.position, b.end])
	print("%d falhas" % fails)
	quit(1 if fails else 0)
