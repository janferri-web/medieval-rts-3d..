extends SceneTree
## Peixes no lago de Val Cinerea.
## Uso: godot --headless --fixed-fps 60 -s res://tests/lago_test.gd

func _initialize() -> void:
	var bad := 0
	var check := func(good: bool, what: String) -> int:
		print(("ok    " if good else "FALHA ") + what)
		return 0 if good else 1
	var g: Game = load("res://scenes/main.tscn").instantiate()
	root.add_child(g)
	for i in 20:
		await physics_frame
	var lake: LakeFish = null
	for c in g.get_children():
		if c is LakeFish:
			lake = c
	bad += check.call(lake != null and not lake.schools[0].visible, "longe do lago os cardumes dormem")
	var p := g.player
	p.global_position = Valley.LAKE + Vector3(-8, -2.0, -6)
	p.velocity = Vector3.ZERO
	for i in 40:
		await physics_frame
	p.diving = true
	var wet := true
	for i in 300:
		await physics_frame
		for s in lake.schools:
			for f in s.fishes:
				var q := f.global_position
				wet = wet and q.y < Valley.LAKE.y - 0.4 and q.y > g.valley.ground(q.x, q.z) + 0.2
	bad += check.call(lake.schools[0].visible and p.is_swimming(), "nadando no lago")
	bad += check.call(wet, "peixes sempre dentro da agua")
	var shy: Node3D = null  # vai ate o peixe mais perto e olha para ele
	for s in lake.schools:
		for f in s.fishes:
			if shy == null or f.global_position.distance_to(p.global_position) < shy.global_position.distance_to(p.global_position):
				shy = f
	var side := (shy.global_position - p.global_position) * Vector3(1, 0, 1)
	p.global_position = shy.global_position - side.normalized() * 1.6 - Vector3.UP * 1.0
	p.facing = atan2(side.x, side.z)
	await physics_frame
	bad += check.call(p.fishing.fish_near(), "ha peixe para mirar")
	g.controls.press("square")
	g.controls.held["square"] = true
	for i in 30:
		await physics_frame
	g.controls.held.clear()
	for i in 120:
		await physics_frame
	bad += check.call(p.fishing.bag.size() == 1, "fisgou de primeira: %s" % [p.fishing.bag])
	print("%d falhas" % bad)
	quit(1 if bad else 0)
