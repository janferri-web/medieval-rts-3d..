extends "res://tests/weeper_shots.gd"
## Fotos dos sinais dos achados: godot -s res://tests/loot_shots.gd -- <pasta> [erva,arma,bau,casa]
func run():
	await create_timer(0.5).timeout
	game.help_time = 0.01
	game.encounters.clear()
	for look in ["erva", "arma"]:
		if not on(look): continue
		var l: Loot = game.loots.filter(func(x): return x.look == look)[0]
		for d in [5.0, 1.6]:
			stand(l.global_position + Vector3(0.4, 0, -d), Vector3(0, 0, 1), -0.2 if d > 2 else -0.45)
			await create_timer(0.6).timeout
			await snap("%s_%d" % [look, int(d)])
	for r in ["curandeira", "familia"]:
		if not on(r): continue
		var l: Loot = game.loots.filter(func(x): return x.look == "bau" and game.valley.room_at(x.global_position) == r)[0]
		stand(l.global_position + l.global_basis.z * 3.4, -l.global_basis.z, -0.25)
		await create_timer(0.8).timeout
		await snap("bau_" + r)
	# de perto, com camera propria
	if on("perto"):
		game.hud.visible = false
		var cam := Camera3D.new()
		cam.fov = 40
		root.add_child(cam)
		for look in ["erva", "arma", "pote", "bau"]:
			var l: Loot = game.loots.filter(func(x): return x.look == look and (look != "pote" or game.valley.room_at(x.global_position) == "curandeira"))[0]
			stand(l.global_position + l.global_basis.z * 1.5 + l.global_basis.x * 0.9, -l.global_basis.z)
			await create_timer(0.4).timeout
			cam.global_position = l.global_position + l.global_basis.z * (2.0 if look != "erva" else -1.6) + Vector3.UP * 1.3
			cam.look_at(l.global_position + Vector3.UP * 0.2)
			cam.current = true
			await snap("perto_" + look)
	quit()
