extends SceneTree
## Fotos (e quadros para video) do Conselheiro no dojo.
## (nesta nuvem, se o desenho por software quebrar: GALLIUM_OVERRIDE_CPU_CAPS=avx)
## Uso: godot --fixed-fps 30 -s res://tests/conselheiro_shots.gd -- <pasta> [golpe ...]
## Cada golpe vira uma sequencia de quadros <pasta>/<golpe>_000.png a 15 por segundo.
var game: Game
var p: Player
var out := ""
var cam: Camera3D


func _initialize() -> void:
	out = OS.get_cmdline_user_args()[0]
	game = load("res://tests/arena/arena.gd").new()
	root.add_child(game)
	run()


func frames(n: int) -> void:
	for i in n:
		await process_frame


func run() -> void:
	await frames(10)
	p = game.player
	cam = Camera3D.new()
	cam.fov = 48.0
	game.add_child(cam)
	cam.position = Vector3(4.6, 1.7, -0.6)
	cam.look_at(Vector3(0, 0.85, -0.4))
	for l in game.find_children("*", "CanvasLayer", true, false):
		l.visible = false
	cam.make_current()
	for id: String in OS.get_cmdline_user_args().slice(1):
		p.revive()
		p.global_position = Vector3(0, 0, -0.9)
		p.facing = 0.0
		p.state = Player.State.MOVE
		var b := game.spawn_enemy("conselheiro", Vector3(0, 0, 1.4))
		b.facing = PI
		b.data = b.data.duplicate()
		b.data["attacks"] = []
		b.cooldown = 999.0
		await frames(20)
		var n := 38
		match id:
			"ginga":
				n = 52
			"esquiva":
				b.dodge_chance = 0.0
				b.global_position = Vector3(0, 0, 0.7)
				p.press("square")
				b.last_player_attack = p.attack_serial + 1
				await frames(1)
				b._start_duck()
				b.data["attacks"] = ["jab"]  # para poder responder
			_:
				b._start_attack(id)
		for i in n:
			RenderingServer.render_loop_enabled = true
			await RenderingServer.frame_post_draw
			root.get_texture().get_image().save_png("%s/%s_%03d.png" % [out, id, i])
			RenderingServer.render_loop_enabled = false
			await process_frame
		b.queue_free()
		game.targets.erase(b)
		await frames(3)
	quit()
