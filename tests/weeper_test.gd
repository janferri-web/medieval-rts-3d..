extends SceneTree
## Pranteadora: chora de cara para a parede, so reage de muito perto, susto na
## camera, persegue mais rapido que todos (atravessando a porta) ate morrer.
## Uso: godot --headless --fixed-fps 60 -s res://tests/weeper_test.gd

var game: Game
var p: Player
var v: Valley
var fails: Array[String] = []


func check(c: bool, msg: String) -> void:
	print(("ok    " if c else "FALHA ") + msg)
	if not c:
		fails.append(msg)


func _initialize() -> void:
	game = load("res://scenes/main.tscn").instantiate()
	root.add_child(game)
	run()


func frames(n: int) -> void:
	for i in n:
		await physics_frame


func put(q: Vector3) -> void:
	p.global_position = Vector3(q.x, v.ground(q.x, q.z) + 0.2, q.z)
	p.velocity = Vector3.ZERO
	p._enter(Player.State.MOVE)
	p._set_hp(Player.MAX_HP)
	p.controls.move = Vector2.ZERO
	await frames(12)


func weeper() -> Enemy:
	return game.enemies.filter(func(e): return is_instance_valid(e) and e.style == "pranteadora")[0]


func run() -> void:
	SoundDirector.reduced = false
	await frames(5)
	p = game.player
	v = game.valley
	var snd := game.sound
	var r: Dictionary = v.rooms["familia"]
	var at: Transform3D = r["at"]
	var e := weeper()
	check(v.room_at(e.global_position + Vector3.UP * 0.5) == "familia" and e.weeping, "chora dentro da casa")
	var wall: Vector3 = (at.basis * Vector3.FORWARD).normalized()
	check(e.forward().dot(wall) > 0.98, "de cara para a parede do fundo")
	var head := e.samurai.skeleton.find_bone("Head")
	var d: Vector3 = r["inv"] * r["door"]
	await put(at * Vector3(d.x, 0, d.z + 25.0))
	await frames(100)
	check(snd.weep_k == 0.0, "de longe nao se ouve nada")
	await put(at * Vector3(d.x, 0, d.z - 1.2))
	await frames(120)
	check(game.room == "familia" and snd.weep.playing and snd.weep_k > 0.9, "entrou no comodo: ouve o choro")
	check(snd.want["mus_casa"] == 0.0, "sem musica perto dela")
	check(e.samurai.skeleton.get_bone_global_pose(head).origin.y < 1.1 and e.samurai.anim.current_animation == "Choro", "ajoelhada")
	await put(e.global_position - wall * 2.6)
	await frames(180)
	check(e.weeping and e.forward().dot(wall) > 0.98 and p.hp == Player.MAX_HP, "a 2,6 m ela nem se mexe")
	# susto
	await put(e.global_position - wall * 1.6)
	check(e.state == Enemy.State.SCARE and p.state == Player.State.SCARED, "perto demais: susto")
	await frames(12)
	var to := (p.global_position - e.global_position).normalized()
	check(e.state_time < 0.45 and e.forward().dot(to) > 0.95, "virou em %.2f s" % e.state_time)
	await frames(12)
	var cam := root.get_camera_3d()
	check(cam == game.rig.face_cam and cam.global_position.distance_to(e.eyes()) < 0.75, "o rosto dela toma a tela (%.2f m)" % cam.global_position.distance_to(e.eyes()))
	var s := cam.unproject_position(e.eyes()) / root.get_visible_rect().size
	check(absf(s.x - 0.5) < 0.2 and absf(s.y - 0.5) < 0.25 and not cam.is_position_behind(e.eyes()), "rosto no meio da tela %s" % s)
	check(int(snd.sfx.count.get("pranto_susto", 0)) == 1 and not snd.weep.playing, "o choro corta e ela grita")
	await frames(60)
	check(root.get_camera_3d() == game.rig.cam and p.samurai.visible and p.state == Player.State.MOVE, "camera e controle voltam")
	var hit := -1
	for i in 60 * 5:
		await physics_frame
		if p.hp < Player.MAX_HP:
			hit = i
			break
	check(hit >= 6, "ataca com as unhas (%.1f s depois)" % (hit / 60.0))
	check(e.samurai.anim.current_animation == "Garra", "animacao das garras")
	# perseguicao pela porta e pela estrada
	await put(at * Vector3(d.x, 0, d.z + 16.0))
	var top := 0.0
	var last := e.global_position
	hit = -1
	for i in 60 * 12:
		p._set_hp(p.hp)
		await physics_frame
		top = maxf(top, Vector2(e.velocity.x, e.velocity.z).length())
		if p.hp < Player.MAX_HP:
			hit = i
			break
	check(hit > 0 and v.room_at(e.global_position) == "", "sai da casa atras dele (%.1f s)" % (hit / 60.0))
	check(top > Player.RUN_SPEED + 0.8 and top < Player.SPRINT_SPEED, "corre a %.1f m/s" % top)
	await put(Vector3(0, 0, 10))
	await frames(120)
	check(e.is_fighting() and not e.asleep and e.samurai.anim.current_animation == "Corrida", "nao desiste nem de longe (%.0f m)" % e.global_position.distance_to(p.global_position))
	# parry: fica tonta
	e.stagger(1.0)
	await frames(5)
	check(e.samurai.anim.current_animation == "Idle_Shield_Break", "parry a deixa tonta")
	for an: String in ["Choro", "Susto", "Corrida", "Garra", "Sword_Idle", "Zombie_Walk_Fwd", "Hit_Head", "Hit_Chest", "Hit_Knockback", "LayToIdle", "Death01"]:
		if not e.samurai.anim.has_animation(an):
			check(false, "falta a animacao " + an)
	# golpes: leve tira vida; morre
	await put(e.global_position + Vector3(0, 0, 1.2))
	var h := e.hp
	e.hit(Vector3(0, 0, -1), 1.0)
	check(e.hp == h - 20.0, "golpe tira vida")
	e.hit(Vector3(0, 0, -1), 20.0)
	check(e.is_dead(), "morre")
	# morreu o jogador: ela volta a chorar
	game.encounters.reset()
	await frames(20)
	e = weeper()
	check(e.weeping and e.keep_fighting, "depois da morte do samurai, volta ao lugar")
	# acordada de longe por um arremesso: sem tomar a camera
	await put(e.global_position - wall * 5.0)
	e.hit(wall, 0.5)
	await frames(30)
	check(e.state == Enemy.State.SCARE and p.state == Player.State.MOVE and root.get_camera_3d() == game.rig.cam, "ferida de longe: levanta sem travar o jogador")
	# sustos reduzidos
	await put(at * Vector3(d.x, 0, d.z + 9.0))
	game.encounters.reset()
	SoundDirector.reduced = true
	await frames(20)
	e = weeper()
	await put(e.global_position - wall * 1.6)
	await frames(24)
	check(e.state == Enemy.State.SCARE and p.state == Player.State.MOVE and root.get_camera_3d() == game.rig.cam, "sustos reduzidos: sem camera no rosto")
	SoundDirector.reduced = false
	# o bau ao lado dela da para pegar sem acorda-la
	await put(at * Vector3(d.x, 0, d.z + 9.0))
	game.encounters.reset()
	await frames(20)
	e = weeper()
	var l: Loot = game.loots.filter(func(x): return x.look == "bau" and v.room_at(x.global_position) == "familia")[0]
	await put(l.global_position - wall * 1.5)
	game.controls.press("use")
	await frames(130)
	check(l.taken and e.weeping, "bau ao lado dela, com cuidado (%.1f m)" % p.global_position.distance_to(e.global_position))
	print("weeper_test: %d falhas" % fails.size())
	for f in fails:
		print("  - " + f)
	quit(1 if fails.size() > 0 else 0)
