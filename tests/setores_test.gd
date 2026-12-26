extends SceneTree
## O mundo por setores: carrega perto, solta longe (de verdade), nao fica indo e
## vindo na fronteira, volta igual; lojas so quando abertas; trocar de mapa solta o anterior.
## Uso: godot --headless --fixed-fps 60 -s res://tests/setores_test.gd

const K1 := "res://assets/k1/k1_cama.glb"
const SUIT := "res://assets/characters/trajes/general.glb"
var fails := 0


func check(ok: bool, msg: String, more: Variant = "") -> void:
	print("%s %s %s" % ["ok    " if ok else "FALHA", msg, more])
	if not ok:
		fails += 1


func steps(n: int) -> void:
	for i in n:
		await process_frame


func enter(map: String) -> Game:
	Game.map = map
	Loading.open(self)
	change_scene_to_file("res://scenes/main.tscn")
	await steps(3)
	var limit := Time.get_ticks_msec() + 90000  # tempo de verdade: os arquivos vem em segundo plano
	while (Loading.on or not current_scene is Game) and Time.get_ticks_msec() < limit:
		await process_frame
	await steps(20)
	return current_scene as Game


func put(g: Game, p: Vector3) -> void:
	g.player.global_position = p
	g.rig.global_position = p
	var limit := Time.get_ticks_msec() + 20000
	var i := 0
	while Time.get_ticks_msec() < limit:
		i += 1
		g.player.global_position = p
		g.player.velocity = Vector3.ZERO
		await process_frame
		if i > 40 and g.valley.sectors.count(Setores.COMING) + g.valley.sectors.count(Setores.READY) == 0:
			break


func _initialize() -> void:
	SaveGame.path = "user://teste_setores.json"
	Diary.path = "user://teste_andamento_setores.txt"
	Game.fresh()
	var g := await enter("abrigo")
	var m := g.valley.sectors
	check(m != null and m.list.size() >= 2, "a vila tem setores", m.list.map(func(s: Setores.Setor) -> String: return s.id))
	check(m.count(Setores.HERE) == 0 and not ResourceLoader.has_cached(K1), "na chegada, nada de longe na memoria")
	for s in m.list:
		await put(g, s.at + Vector3(0, 1.5, 0))
		check(s.state == Setores.HERE and s.node.get_child_count() > 0, s.id + ": monta com o heroi perto", s.node.get_child_count() if s.node else 0)
		var many := s.node.find_children("*", "", true, false).size()
		# na fronteira: ja saiu do alcance, ainda nao da folga
		var out := Vector3(0, 0, 1)
		await put(g, s.at + out * (s.reach + 4.0))
		check(s.state == Setores.HERE, s.id + ": na fronteira nao solta")
		await put(g, s.at + Vector3(0, 60, 260))
		await steps(20)
		check(s.state == Setores.AWAY and s.node == null, s.id + ": longe, solta")
		var kept := Array(s.paths).filter(func(p: String) -> bool: return ResourceLoader.has_cached(p))
		check(kept.is_empty(), s.id + ": arquivos fora da memoria", kept)
		await put(g, s.at + Vector3(0, 1.5, 0))
		check(s.state == Setores.HERE and s.node.find_children("*", "", true, false).size() == many, s.id + ": volta igual")
		await put(g, s.at + Vector3(0, 60, 260))
	check(not g.shop_open() and not is_instance_valid(g._till), "nenhuma loja montada sem abrir")
	g.near_keeper = g.keepers[0]
	g.open_shop(true)
	check(g.shop_open() and paused, "a loja abre")
	g.open_shop(false)
	check(not g.shop_open() and not paused and is_instance_valid(g._till), "fecha; ainda guardada para quem volta logo")
	g._shop_step(Game.SHOP_REST + 1.0)
	await steps(3)
	check(not is_instance_valid(g._till), "depois solta")
	# troca de mapa: o que era da vila sai
	await put(g, m.list[0].at + Vector3(0, 1.5, 0))
	var seen: Array = []
	for i in 3:
		g = await enter("caverna")
		check(not ResourceLoader.has_cached("res://assets/river/r1_pedra_rio.glb"), "na caverna, o rio da vila esta solto")
		g = await enter("abrigo")
		seen.append(int(Performance.get_monitor(Performance.OBJECT_RESOURCE_COUNT)))
	check(seen[2] <= seen[1] * 1.03, "ir e voltar tres vezes nao acumula recursos", seen)
	change_scene_to_file("res://scenes/inicio.tscn")
	await steps(5)
	print("recursos na tela inicial: ", Performance.get_monitor(Performance.OBJECT_RESOURCE_COUNT))
	for f: String in [SaveGame.path, Diary.path]:
		if FileAccess.file_exists(f):
			DirAccess.remove_absolute(f)
	print("%d falhas" % fails)
	quit(1 if fails else 0)
