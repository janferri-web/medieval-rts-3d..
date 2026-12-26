extends SceneTree
## Pular da margem para o rio da vila: mortal, entrada de cabeca e volta a tona.
## Uso: godot --headless --fixed-fps 60 -s res://tests/mortal_rio_test.gd [-- pasta de fotos]

var game: Node
var p: Player
var fails := 0
var shots := ""


func check(ok: bool, msg: String) -> void:
	print(("ok    " if ok else "FALHA ") + msg)
	fails += 0 if ok else 1


func _initialize() -> void:
	var args := OS.get_cmdline_user_args()
	shots = args[0] if not args.is_empty() else ""
	Game.map = "abrigo"
	game = load("res://scripts/game.gd").new()
	root.add_child(game)
	run()


func frames(n: int) -> void:
	for i in n:
		await physics_frame


func jump(from: Vector3, yaw: float, tag := "") -> Dictionary:
	p.revive()
	p.global_position = from
	p.velocity = Vector3.ZERO
	p.facing = yaw
	game.rig.follow = from
	game.rig.yaw = yaw + PI
	await frames(20)
	game.controls.move = Vector2(0, -1)
	await frames(14)
	game.controls.press("cross")
	await frames(2)
	game.controls.held.erase("cross")
	var out := {"flip": false, "dive": false, "swim": false, "deep": 0.0, "hp": 0.0}
	var eye: Camera3D
	if shots != "" and tag != "":
		eye = Camera3D.new()
		eye.fov = 50.0
		root.add_child(eye)
		eye.current = true
	for i in 200:
		if i == 90:
			game.controls.move = Vector2.ZERO
		out["flip"] = out["flip"] or p.loco_anim == "Mortal_Rio"
		out["dive"] = out["dive"] or (p.state == Player.State.AIR and p.loco_anim == "Mergulho")
		out["swim"] = out["swim"] or p.state == Player.State.SWIM
		if p.state == Player.State.SWIM:
			out["deep"] = maxf(out["deep"], p.water_y - Player.SWIM_SURFACE - p.global_position.y)
		if eye and i % 11 == 0 and i < 110:
			var side := Basis(Vector3.UP, yaw) * Vector3(5.2, 1.2, 1.4)
			eye.look_at_from_position(p.global_position + side, p.global_position + Vector3.UP * 0.8)
			await RenderingServer.frame_post_draw
			root.get_texture().get_image().save_png("%s/%s_%03d.png" % [shots, tag, i])
		await physics_frame
	out["hp"] = p.hp
	out["state"] = p.state
	if eye:
		eye.queue_free()
	return out


func run() -> void:
	await frames(40)
	p = game.player
	for x in p.samurai.anim.get_animation_list():
		if x == "Mortal_Rio":
			check(true, "a animacao esta no samurai")
	var edge := Vector3(66, 0, -4)
	var q := PhysicsRayQueryParameters3D.create(Vector3(66, 12, -4), Vector3(66, 0, -4), 1)
	edge.y = p.get_world_3d().direct_space_state.intersect_ray(q)["position"].y + 0.05
	print("cais ", edge)
	var r := await jump(edge, 0.0, "cais")
	print(r)
	check(r["flip"], "correndo e pulando do cais: mortal")
	check(r["dive"], "termina o giro e entra de cabeca")
	check(r["swim"] and r["deep"] > 0.5, "mergulha fundo (%.2f)" % r["deep"])
	check(p.state == Player.State.SWIM and not p.diving, "volta a tona sozinho")
	check(is_equal_approx(r["hp"], Player.MAX_HP), "sem dano")
	check(absf(p._swim_pitch) < 0.2, "o corpo endireita")
	r = await jump(edge + Vector3(0, 0.1, -2), PI)
	check(not r["flip"], "pulando para terra: pulo normal")
	check(p.state != Player.State.SWIM and absf(p._swim_pitch) < 0.01, "e cai em pe")
	print("%d falhas" % fails)
	quit(1 if fails else 0)
