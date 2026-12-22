extends "res://tests/map_shots.gd"
## Fotos da Pranteadora, das ervas e de recolher: godot -s res://tests/weeper_shots.gd -- <pasta> [a,b,c]
func on(k: String) -> bool:
	var a := OS.get_cmdline_user_args()
	return a.size() < 2 or k in a[1].split(",")
func stand(q: Vector3, dir: Vector3, pitch := -0.2) -> void:
	var p: Player = game.player
	p.global_position = Vector3(q.x, game.valley.ground(q.x, q.z) + 0.1, q.z)
	p.velocity = Vector3.ZERO
	p.facing = atan2(dir.x, dir.z)
	game.rig.yaw = p.facing + PI
	game.rig.pitch = pitch
	game.rig.follow = p.global_position
func until(f: Callable, n := 400) -> void:
	for i in n:
		if f.call(): return
		await process_frame
func run():
	await create_timer(0.5).timeout
	game.help_time = 0.01
	SoundDirector.reduced = false
	var p: Player = game.player
	var e: Enemy = game.enemies.filter(func(x): return x.style == "pranteadora")[0]
	var at: Transform3D = game.valley.rooms["familia"]["at"]
	var wall: Vector3 = at.basis * Vector3.FORWARD
	if on("a"):
		stand(e.global_position - wall * 4.6 + at.basis * Vector3(0.3, 0, 0), wall)
		await create_timer(0.8).timeout
		await snap("a_longe")
		stand(e.global_position - wall * 2.3 + at.basis * Vector3(0.8, 0, 0), wall, -0.3)
		await create_timer(0.6).timeout
		await snap("a_perto")
	if on("b"):
		stand(e.global_position - wall * 1.7, wall)
		game.rig.arm.spring_length = 2.5
		await until(func(): return e.state == Enemy.State.SCARE)
		Engine.time_scale = 0.5
		for t in [0.3, 0.4, 0.6]:
			await until(func(): return e.state_time >= t)
			root.get_texture().get_image().save_png("%s/mapa_b_%.2f.png" % [out, e.state_time])
		await until(func(): return e.samurai.anim.current_animation == "Garra" and e.samurai.anim.current_animation_position > 0.25)
		root.get_texture().get_image().save_png("%s/mapa_b_garra.png" % out)
		Engine.time_scale = 1.0
	if on("c"):
		for look in ["erva", "arma"]:
			var l: Loot = game.loots.filter(func(x): return x.look == look)[0]
			stand(l.global_position + Vector3(0.5, 0, -1.3), Vector3(-0.5, 0, 1.3).normalized(), -0.45)
			await create_timer(0.6).timeout
			await snap("c_%s_0" % look)
			game.open_loot()
			game.rig.yaw += 1.2
			await until(func(): return p.pick_phase == 1 and p.state_time > 0.25)
			root.get_texture().get_image().save_png("%s/mapa_c_%s_1.png" % [out, look])
			await until(func(): return p.pick_phase == 2 and p.state_time > 0.05)
			root.get_texture().get_image().save_png("%s/mapa_c_%s_2.png" % [out, look])
			await create_timer(0.8).timeout
	if on("d"):
		var l: Loot = game.loots.filter(func(x): return x.look == "bau" and game.valley.room_at(x.global_position) == "curandeira")[0]
		game.encounters.clear()
		stand(l.global_position + l.global_basis.z * 1.1, -l.global_basis.z, -0.4)
		await create_timer(0.8).timeout
		game.open_loot()
		game.rig.yaw += 0.9
		await until(func(): return p.pick_phase == 1 and p.state_time > 0.25)
		root.get_texture().get_image().save_png("%s/mapa_d_bau_1.png" % out)
		await until(func(): return p.pick_phase == 2 and p.state_time > 0.05)
		root.get_texture().get_image().save_png("%s/mapa_d_bau_2.png" % out)
	quit()
