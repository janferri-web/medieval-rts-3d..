extends SceneTree
## Fotos do Livro dos Procurados e do mundo. Uso (com tela):
## godot --rendering-driver opengl3 --fixed-fps 60 -s res://tests/procurados_shots.gd -- pasta livro|estreito|mundo

var g: Game
var dir := ""


func frames(n: int) -> void:
	for i in n:
		await process_frame


func shot(what: String) -> void:
	await frames(2)
	RenderingServer.render_loop_enabled = true  # so desenha na hora da foto
	await frames(2)
	root.get_texture().get_image().save_jpg("%s/%s.jpg" % [dir, what], 0.9)
	RenderingServer.render_loop_enabled = false


func _initialize() -> void:
	run()


func run() -> void:
	RenderingServer.render_loop_enabled = false
	await process_frame
	var a := OS.get_cmdline_user_args()
	dir = a[0]
	SaveGame.path = "user://fotos_procurados.json"
	Quality._loaded = true
	Quality.day = 0
	Game.fresh()
	Game.map = "abrigo"
	Game.hour = 10.0
	g = load("res://scenes/main.tscn").instantiate()
	root.add_child(g)
	await frames(10)
	var b := g.wanted.book
	root.disable_3d = not a[1] in ["mundo", "luta"]  # so o papel interessa: a foto sai em um instante
	if a[1] == "mundo":
		await world()
	elif a[1] == "luta":
		for id: String in a.slice(2):
			await duel(id)
	else:
		if a[1] == "livro":
			b.open("quadro", true)
			b._next_line()
			b._next_line()
			await shot("livro_licao")
			b.close()
		else:
			Wanted.told = true
			Wanted.open_book()
			Wanted.large = "grande" in a
		b.open("bolso")
		await frames(20)
		await shot(a[1] + "_dario")
		Wanted.close("LP01", true)
		Wanted.close("LP02", true)
		b.go("LP02")
		await frames(20)
		await shot(a[1] + "_lena")
		Wanted.unbeaten("LP04")
		b.go("LP04")
		await frames(20)
		await shot(a[1] + "_vera")
		if a[1] == "livro":
			b.go("LP05")
			await frames(20)
			await shot("livro_fechada")
			Wanted.close("LP03", true)
			b.close()
			b.open("mesa", true)
			await frames(20)
			await shot("livro_avulsa")
			Wanted.turned = true
			b.compared = true
			b._verify()
			await shot("livro_selos")
			for id in ["LP04", "LP05"]:
				Wanted.close(id, true)
			b.go("LP06")
			await frames(20)
			await shot("livro_copista")
			b.go("regras")
			await frames(20)
			await shot("livro_regras")
			b.close()
			g.wanted.ui.done(Wanted.close("LP06", true))
			await frames(4)
			await shot("livro_cartao")
		else:
			b.listing = true
			b.build()
			await shot(a[1] + "_indice")
	quit()


## Camera solta: de onde (x, z, altura) olhando para onde.
func look(from: Vector3, to: Vector3) -> void:
	var v := g.valley
	cam.global_position = Vector3(from.x, v.ground(from.x, from.z) + from.y, from.z)
	cam.look_at(Vector3(to.x, v.ground(to.x, to.z) + to.y, to.z))


var cam: Camera3D

const PLACES := {
	"quadro": [Vector3(54.0, 1.7, -23.2), Vector3(53.6, 1.4, -28.0)],
	"mesa": [Vector3(52.6, 1.75, -25.4), Vector3(51.2, 0.9, -27.6)],
	"copia": [Vector3.ZERO, Vector3.ZERO],
}


func world() -> void:
	cam = Camera3D.new()
	cam.fov = 55.0
	cam.far = 160.0
	g.add_child(cam)
	Wanted.told = true
	Wanted.open_book()
	for k: String in OS.get_cmdline_user_args().slice(2):
		if not PLACES.has(k):
			continue
		var from: Vector3 = PLACES[k][0]
		var to: Vector3 = PLACES[k][1]
		g.player.global_position = g.wanted.ground(Vector2(from.x, from.z)) + Vector3(0, 0.1, 0)
		g.hud.visible = false
		await frames(50)
		g.player.visible = false
		cam.current = true
		if k == "copia":
			var c := g.wanted.board.fish_copy.global_transform
			cam.global_position = c * Vector3(0.9, 0.3, 3.2)
			cam.look_at(c.origin)
		else:
			look(from, to)
		await shot("m_" + k)


## Dois retratos de cada encontro: a pessoa no lugar dela e um golpe (ou a rendicao).
func duel(id: String) -> void:
	SaveGame.path = SaveGame.HUNTED
	if cam == null:
		cam = Camera3D.new()
		cam.fov = 50.0
		g.add_child(cam)
	g.hud.visible = false
	var w := g.wanted
	g.player.global_position = w.ground({"LP01": Vector2(-30, -6), "LP02": Vector2(24, -22), "LP03": Vector2(8, -16), "LP04": Vector2(5, 72), "LP05": Vector2(50, -170), "LP06": Vector2(-50, -8)}[id])
	w.rehearse(id)
	if id == "LP06":
		Game.hour = 21.0
	for i in 2400:
		await process_frame
		if is_instance_valid(w.target) and not w.target.arriving:
			break
	var t := w.target
	await frame_pair(t.global_position, t.facing + 0.6, 3.4, "l_%s_solto" % id)
	g.player.global_position = t.refuge(t.global_position, t.forward(), 2.2, 3.0)
	w.begin()
	var want: Dictionary = {"LP01": "d_corte", "LP02": "l_giro", "LP03": "b_empurrao", "LP04": "", "LP05": "r_corte", "LP06": "c_cruz"}
	for i in 60 * 40:
		await process_frame
		g.player.hp = Player.MAX_HP
		if id == "LP06" and i == 120:
			t._damage(t.max_hp * 0.55)
		if id == "LP06":
			if t.act == WantedTarget.Act.INK and w.copies.size() == 2 and t.act_t > 1.7:
				break
		elif id == "LP04":
			if t.act == WantedTarget.Act.DRAW and t.act_t > 1.0:
				break
		elif t.attack_id == want[id] and t.state == Enemy.State.ATTACK and t.state_time > 0.35:
			break
	var p := g.player.global_position
	var mid := (t.global_position + p) / 2.0 if id != "LP04" else t.global_position
	var dir := p - t.global_position
	await frame_pair(mid, atan2(dir.x, dir.z) + 1.35, 5.2 if id != "LP06" else 9.0, "l_%s_luta" % id)
	for i in 900:
		await process_frame
		if t.state != Enemy.State.LEAP and t.act != WantedTarget.Act.ROOF:
			break
	for i in 600:
		if t.weak:
			break
		t._damage(9999.0)
		await process_frame
	g.player.global_position = t.refuge(t.global_position, t.forward(), 1.4, 1.8)
	g.player.hp = Player.MAX_HP
	t.surrender()
	await frames(60)
	await frame_pair(t.global_position, t.facing + 0.7, 3.0, "l_%s_preso" % id)
	w._drop()


## Camera do lado, recuando se houver parede no caminho.
func frame_pair(at: Vector3, yaw: float, dist: float, what: String) -> void:
	var best := 0.0
	for k: float in [0.0, 0.5, -0.5, 1.0, -1.0, 1.6, -1.6, 2.4]:
		var dir := Vector3(sin(yaw + k), 0.22, cos(yaw + k)).normalized()
		var h := g.get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(at + Vector3.UP * 1.1, at + Vector3.UP * 1.1 + dir * dist, 1, [g.player.get_rid()]))
		var d := (h["position"] as Vector3).distance_to(at + Vector3.UP * 1.1) - 0.2 if h else dist
		if d > best + 0.1:
			best = d
			cam.global_position = at + Vector3.UP * 1.1 + dir * d
	cam.look_at(at + Vector3.UP * 0.95)
	cam.current = true
	await shot(what)
