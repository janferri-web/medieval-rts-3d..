extends SceneTree
## Cada rival luta 60 s em cada modalidade contra outros dois, num chao vazio:
## tem de usar o golpe proprio, acertar, nao sair do circulo e nao parar.
## Uso: godot --headless --fixed-fps 60 -s res://tests/torneio_estilos_test.gd -- kenjutsu|corporal|livre

var fails := 0


func check(ok: bool, msg: String, info: Variant = "") -> void:
	print("ok     " if ok else "FALHA  ", msg, " ", info)
	fails += int(not ok)


func _initialize() -> void:
	run()


func run() -> void:
	await process_frame
	var mode: String = OS.get_cmdline_user_args()[0]
	seed(7)
	var w := Node3D.new()
	root.add_child(w)
	var floor_b := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	cs.shape = WorldBoundaryShape3D.new()
	floor_b.add_child(cs)
	w.add_child(floor_b)
	var sets := {}
	for id: String in Rivals.ORDER:
		var used := {}
		var hits := 0
		var got := 0.0
		var far := 0.0
		var i := Rivals.ORDER.find(id)
		for other: String in [Rivals.ORDER[(i + 3) % 8], Rivals.ORDER[(i + 6) % 8]]:
			var pair: Array[Duelist] = []
			for who: String in [id, other]:
				var d := Duelist.make(who, mode, 1)
				w.add_child(d)
				pair.append(d)
			var gun := pair[0].samurai.katana
			var seen := gun != null and not (gun.find_children("*", "MeshInstance3D", true, false) + ([gun] if gun is MeshInstance3D else [])).is_empty()
			if other == Rivals.ORDER[(i + 3) % 8]:
				check(seen == not Rivals.bare(id, mode), "%s: arma na mao como deve ser" % id, pair[0].arm_id)
			pair[0].player = pair[1]
			pair[1].player = pair[0]
			pair[0].reset_to(Vector3(0, 0.02, -1.75), 0.0)
			pair[1].reset_to(Vector3(0, 0.02, 1.75), PI)
			for d in pair:
				d.hold(false)
			var last := ["", 0.0]
			for f in 3600:
				await physics_frame
				var d := pair[0]
				far = maxf(far, Vector2(d.global_position.x, d.global_position.z).length())
				if d.state == Enemy.State.ATTACK:
					if d.attack_id != last[0] or d.state_time < last[1]:
						used[d.attack_id] = int(used.get(d.attack_id, 0)) + 1
					last = [d.attack_id, d.state_time]
				else:
					last = ["", 0.0]
				for e in pair:
					if e.hp < 40.0:  # segue lutando, para ver tambem o comportamento de pouca vida
						if e == pair[1]:
							got += e.max_hp - e.hp
							hits += 1
							e.hp = e.max_hp
						elif e.hp < 20.0:
							e.hp = 50.0
			got += pair[1].max_hp - pair[1].hp
			for d in pair:
				w.remove_child(d)
				d.free()
		var mark: String = Duelist.KITS[Rivals.ALL[id]["plan"]]["marca"][1 if mode == "corporal" or (mode == "livre" and Rivals.ALL[id]["arm"] == "") else 0]
		check(used.has(mark), "%s usa o golpe proprio (%s)" % [id, mark], used)
		check(got > 60.0 and got < 950.0, "%s acerta, sem massacre" % id, "%.0f de dano em 2 min" % got)
		check(far < 8.6, "%s fica no circulo" % id, "%.1f" % far)
		var names := used.keys()
		names.sort()
		sets[id] = names
	for a: String in sets:
		for b: String in sets:
			if a < b:
				check(sets[a] != sets[b], "%s e %s lutam diferente" % [a, b])
	print("torneio_estilos %s: %d falhas" % [mode, fails])
	quit(1 if fails else 0)
