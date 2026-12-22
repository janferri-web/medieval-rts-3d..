extends SceneTree
## Grava o som do jogo (canal Master) num percurso automatico, em tempo real.
## Serve para ouvir, medir volume e comparar versoes com o mesmo roteiro.
## Uso: godot --headless -s res://tests/sound_record.gd -- <estrada|aldeia|bosque|lago|castelo> saida.wav

var game: Node3D
var p: Node3D
var rec := AudioEffectRecord.new()
var peak_voices := 0
var worst := 0.0


func _initialize() -> void:
	seed(7)
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	run()


func _process(_d: float) -> bool:
	if game and game.get("sound") and game.sound.sfx:
		var s = game.sound.sfx
		var n: int = s.pool.filter(func(a): return a.playing).size() + s.flat.filter(func(a): return a.playing).size()
		peak_voices = maxi(peak_voices, n)
		worst = maxf(worst, Performance.get_monitor(Performance.TIME_PROCESS))
	return false


func wait(sec: float) -> void:
	await create_timer(sec).timeout


func put(x: float, z: float, yaw := PI, y := INF) -> void:
	p.global_position = Vector3(x, (game.valley.ground(x, z) if y == INF else y) + 0.1, z)
	p.velocity = Vector3.ZERO
	p.facing = yaw - PI
	game.rig.yaw = yaw
	game.rig.follow = p.global_position


## Anda ate um ponto.
func go(x: float, z: float, limit := 12.0, amount := 0.8) -> void:
	var t := 0.0
	while t < limit:
		var d := Vector2(x - p.global_position.x, z - p.global_position.z)
		if d.length() < 0.8:
			break
		game.rig.yaw = lerp_angle(game.rig.yaw, atan2(d.x, d.y) + PI, 0.12)
		p.controls.move = Vector2(0, -amount)
		await physics_frame
		t += 1.0 / 60.0
	p.controls.move = Vector2.ZERO


## Luta sozinho: encara o mais perto, ataca, defende de vez em quando.
func fight(sec: float) -> void:
	var t := 0.0
	var next := 0.0
	var i := 0
	while t < sec:
		await physics_frame
		t += 1.0 / 60.0
		p._set_hp(maxf(p.hp, 45.0))
		var best: Node3D = null
		for e in game.enemies:
			if is_instance_valid(e) and not e.is_dead() and not e.asleep and (best == null or e.global_position.distance_to(p.global_position) < best.global_position.distance_to(p.global_position)):
				best = e
		if best == null:
			continue
		var d := best.global_position - p.global_position
		game.rig.yaw = lerp_angle(game.rig.yaw, atan2(d.x, d.z) + PI, 0.08)
		var danger: bool = best.state == 2 and best.state_time > 0.35 and best.state_time < 0.7
		if danger and i % 3 != 0:
			p.controls.held["circle"] = true
			p.controls.move = Vector2.ZERO
			if p.state == 0:
				p.press("circle")
			next = t + 0.5
			continue
		p.controls.held.erase("circle")
		p.controls.move = Vector2(0, -0.8) if d.length() > 2.2 and p.state == 0 else Vector2.ZERO
		if t > next and d.length() < 2.6:
			i += 1
			p.press("triangle" if i % 5 == 0 else "square")
			next = t + 0.42
	p.controls.held.erase("circle")
	p.controls.move = Vector2.ZERO


func run() -> void:
	var a := OS.get_cmdline_user_args()
	await wait(1.0)
	p = game.player
	AudioServer.add_bus_effect(0, rec)
	rec.set_recording_active(true)
	match a[0]:
		"estrada":
			await go(-1, 22, 9.0)
			await fight(12.0)
			await go(-6, 52, 8.0)
			await fight(18.0)
		"aldeia":
			put(0, 74)
			await go(0, 86, 6.0, 0.5)
			await wait(4.0)
			await go(0, 92, 4.0)
			await fight(28.0)
		"bosque":
			for e in game.enemies:
				if e.group_id == "praca" or e.group_id == "aldeia":
					e.queue_free()
			put(24, 136, PI + 1.0)
			await wait(4.0)
			await go(33, 148, 7.0)
			await fight(16.0)
			await wait(6.0)
		"lago":
			for e in game.enemies:
				if e.group_id in ["lago", "capela"]:
					e.queue_free()
			put(-62, 108, PI / 2, INF)
			await go(-83.5, 108, 9.0)
			await wait(7.0)
			put(66, 164)
			await wait(1.5)
			await go(68.5, 168, 4.0)
			await wait(14.0)
		"castelo":
			put(0, 286)
			await wait(5.0)
			await go(0, 306, 9.0)
			await fight(12.0)
			var b = game.encounters.boss
			if b:
				b._damage(b.max_hp * 0.51)
			await fight(12.0)
			b = game.encounters.boss
			if b:
				b._damage(9999.0)
			await wait(10.0)
	rec.set_recording_active(false)
	rec.get_recording().save_to_wav(a[1])
	print(a[0], ": ", peak_voices, " vozes no maximo; processo ", "%.1f ms" % (worst * 1000.0), " ", game.sound.sfx.count)
	quit()
