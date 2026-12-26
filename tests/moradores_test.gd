extends SceneTree
## Moradores de Rocca Bellavalle: rotinas, caminhos, um dia inteiro da vila,
## corpos so por perto, conversa, favor, cumprimento, luta e jogo salvo.
## Uso: godot --headless --fixed-fps 60 -s res://tests/moradores_test.gd

var fails := 0
var g: Game
var t: Town
var p: Player


func check(c: bool, msg: String, more: Variant = "") -> void:
	print("%s %s %s" % ["ok   " if c else "FALHA", msg, more])
	if not c:
		fails += 1


func frames(n: int) -> void:
	for i in n:
		await process_frame


func put(at: Vector3) -> void:
	p.global_position = at + Vector3.UP * 0.1
	p.velocity = Vector3.ZERO
	p.fall_top = at.y


func who(id: String) -> Dweller:
	for w in t.people:
		if w.id == id:
			return w
	return null


## Muda a hora de uma vez e poe todos no lugar.
func clock(h: float) -> void:
	Game.hour = h
	t.settle()


func _initialize() -> void:
	run()


func run() -> void:
	await process_frame
	Quality._loaded = true
	Quality.level = Quality.AUTOMATICA
	Quality.day = 0  # o teste e que manda no relogio
	Game.fresh()
	Game.map = "abrigo"
	Game.hour = 10.0
	g = load("res://scenes/main.tscn").instantiate()
	root.add_child(g)
	await frames(20)
	t = g.town
	p = g.player
	plans()
	whole_day()
	await bodies()
	await give_way()
	await talk()
	await crafts()
	await ride()
	await battle()
	saved()
	print("moradores_test: %d falhas" % fails)
	quit(1 if fails else 0)


func plans() -> void:
	check(t.people.size() == Neighbors.FOLK.size() + Neighbors.EXTRAS.size(), "todos na vila", t.people.size())
	for w in t.people:
		for i: int in Abrigo.OPENED:
			if w.home.origin.distance_to(t.v.house_at(i).origin) <= 5.0:
				check(false, "casa de %s e loja" % w.look, i)
	var lost := {}
	var cut := {}
	var goat := {}
	var far := 0.0
	var tries := {}
	for w in t.people:
		var was := w.home.origin
		var before := -1.0
		for e: Array in w.day:
			if e[1] != "casa" and not t.places.all.has(e[1]):
				lost[e[1]] = true
				continue
			if float(e[0]) <= before:
				lost["ordem " + w.look] = true
			before = e[0]
			var spots: Array = [w.home] if e[1] == "casa" else t.places.all[e[1]].map(func(s: Array): return s[1])
			for s: Transform3D in spots:
				var key := "%s>%s" % [was.snapped(Vector3.ONE), s.origin.snapped(Vector3.ONE)]
				if tries.has(key):
					continue
				tries[key] = true
				var way := t.route(was, s.origin)
				var long := 0.0
				for i in way.size() - 1:
					var leg := Vector2(way[i + 1].x - way[i].x, way[i + 1].z - way[i].z).length()
					long += leg
					var h := t.places.floor_at(way[i])
					for j in range(1, int(leg) + 1):
						var up := t.places.floor_at(way[i].lerp(way[i + 1], j / leg))
						if absf(up - h) > 1.5:
							goat[way[i].snapped(Vector3.ONE)] = snappedf(up - h, 0.1)
						h = up
					if leg > 19.0 and not (absf(way[i].x) < 4.0 and way[i].z > -6.0):
						cut["%s: %s -> %s" % [e[1], way[i].snapped(Vector3.ONE), way[i + 1].snapped(Vector3.ONE)]] = true
				far = maxf(far, long)
			was = (spots[0] as Transform3D).origin
	check(lost.is_empty(), "toda rotina aponta para um lugar que existe, em ordem", lost.keys())
	check(cut.is_empty(), "todo caminho chega ao fim sem atravessar parede", cut.keys().slice(0, 8))
	check(goat.is_empty(), "ninguem escala barranco", goat)
	print("      %d caminhos, o mais longo %.0f m" % [tries.size(), far])


## 24 horas em passos de 0,1 s, sem desenhar nada: a camera fica longe.
func whole_day() -> void:
	clock(6.0)
	var twice := 0
	var slow := {}
	var out := {}
	var walking := {}
	var ms := 0.0
	for i in 14400:
		Game.hour = fposmod(6.0 + i * 0.1 / 60.0, 24.0)
		var t0 := Time.get_ticks_usec()
		t._process(0.1)
		ms += (Time.get_ticks_usec() - t0) / 1000.0
		if i % 100 == 0:
			var used := {}
			for w in t.people:
				if w.slot >= 0:
					var key := "%s%d" % [w.spot, w.slot]
					twice += int(used.has(key))
					used[key] = true
				walking[w] = int(walking.get(w, 0)) + 1 if w.state == Dweller.WALK else 0
				if walking[w] > 40:  # 6 min e 40 s andando sem chegar
					slow[w.id + w.look] = w.place
		if i % 1200 == 0:
			var n := t.people.filter(func(w: Dweller) -> bool: return w.state != Dweller.HOME).size()
			out[int(Game.hour)] = n
	check(twice == 0, "nunca dois na mesma vaga", twice)
	check(slow.is_empty(), "todos chegam aonde vao", slow)
	print("      gente fora de casa por hora: ", out)
	check(out[10] >= 34 and out[2] <= 4 and out[0] <= 6, "dia cheio, noite quase vazia")
	print("      conta de todos: %.3f ms por quadro" % (ms / 14400.0))
	check(ms / 14400.0 < 1.0, "a conta da vila inteira e leve")


func bodies() -> void:
	put(Vector3(0, 3.0, 60))
	clock(3.0)
	await frames(60)
	check(t.people.all(func(w: Dweller) -> bool: return w.body == null), "longe, ninguem tem corpo")
	clock(12.6)
	put(Vector3(-19, 3.2, -4.0))
	await frames(200)
	var on := t.people.filter(func(w: Dweller) -> bool: return w.body != null)
	check(on.size() >= 4 and on.size() <= Town.LIMIT[Quality.AUTOMATICA][0], "perto da taverna aparecem, dentro do limite", on.size())
	var bad := on.filter(func(w: Dweller) -> bool: return not w.mounted and absf(w.body.global_position.y - t.places.floor_at(w.body.global_position)) > 0.7)
	check(bad.is_empty(), "todos com o pe no chao", bad.map(func(w: Dweller) -> String: return "%s %s" % [w.place, w.body.global_position]))
	check(not g.targets.any(func(x: Variant) -> bool: return x is TownBody), "golpe nao mira morador")
	print("      com %d corpos: %.2f ms por quadro" % [on.size(), t.cost])
	Quality.level = Quality.ECONOMICA
	await frames(30)
	check(t.people.filter(func(w: Dweller) -> bool: return w.body != null).size() <= 6, "economica: menos corpos")
	Quality.level = Quality.AUTOMATICA
	# quem vem andando desvia dele
	clock(12.0)
	var w := who("aldo")
	w.pos = Vector3(-30, 2.8, -3.6)
	w.path = PackedVector3Array([w.pos, Vector3(-10, 2.8, -3.6)])
	w.at = 0
	w.state = Dweller.WALK
	w.place = w.due(Game.hour)
	put(Vector3(-22, 2.8, -3.6 - w.lane))
	var least := 99.0
	for i in 700:
		await process_frame
		if w.body and w.state == Dweller.WALK:
			least = minf(least, w.body.global_position.distance_to(p.global_position))
	check(least > 0.45 and least < 3.0, "passa ao lado, sem atravessar o samurai", "%.2f m" % least)


## Parado no caminho dele: da um passo para o lado e volta.
func give_way() -> void:
	clock(9.0)
	var w := who("marta")
	for id in t.places.all:
		for s: Array in t.places.all[id]:
			var o: Vector3 = s[1].origin
			if absf(o.x) < 2.4 and o.z < 0.0 and o.z > -20.0:
				check(false, "ninguem para no vao do portao", id)
	w = who("nuno")
	var side := Vector3(sin(w.yaw), 0, cos(w.yaw))
	put(w.pos - side * 2.0)
	await frames(60)
	var from := p.global_position
	for i in 200:
		var to := w.pos + side * 1.2 - p.global_position
		g.rig.yaw = atan2(to.x, to.z) + PI
		p.controls.move = Vector2(0, -1)
		await process_frame
		if p.global_position.distance_to(from) > 2.5:
			break
	p.controls.move = Vector2.ZERO
	check(p.global_position.distance_to(from) > 2.5, "morador no caminho da passagem", p.global_position.distance_to(from))
	put(w.pos - side * 4.0)
	await frames(90)
	check(w.body != null and absf(w.body.aside) < 0.05, "e volta para o lugar")


func talk() -> void:
	clock(9.0)
	var w := who("tome")
	put(w.pos + Vector3(0, 0, -1.5))
	await frames(60)
	check(w.body != null and w.body.clip == "Sitting_Idle" and w.body.prop == "vara", "Tome pesca sentado no cais")
	check(g.near_soul() == w.body, "da para falar com ele")
	g._on_button("use")
	await frames(5)
	check(g.folk.talking() and paused and w.body.talking, "a mao abre a conversa")
	check(not Neighbors.can_help("tome"), "sem a carpa nao da para ajudar")
	g.folk._pick("ajudar")
	check(not Neighbors.known.has("tome"), "e o botao nao engana")
	Purse.fish["carpa"] = 1
	g.folk._pick("ajudar")
	check(Neighbors.known.has("tome") and not Purse.fish.has("carpa"), "entregou a carpa")
	g.folk._pick("sair")
	await frames(5)
	check(not g.folk.talking() and not paused, "fecha e o jogo volta")
	for id: String in Neighbors.FOLK:
		check(Neighbors.want_text(id).length() > 5, "favor de %s: %s" % [id, Neighbors.want_text(id)])
	# cumprimento: so de quem ele ajudou
	clock(9.0)
	var b := who("beatriz")
	Neighbors.known.erase("beatriz")
	put(b.pos + Vector3(0, 0, 2.6))
	await frames(200)
	check(b.body != null and b.body.clip != "Saudacao" and b.quiet <= 0.0, "quem nao conhece so olha", b.body.look if b.body else "")
	Neighbors.known["beatriz"] = true
	var bowed := false
	for i in 200:
		await process_frame
		bowed = bowed or (b.body and b.body.clip == "Saudacao")
	check(bowed, "quem ele ajudou faz reverencia")


## Cada gesto e objeto dos lugares existe em todos os corpos; oficios em acao.
func crafts() -> void:
	var gone := {}
	for look: String in TourneyCrowd.LOOKS:
		var lib: AnimationLibrary = load("res://assets/vila/gestos_%s.res" % TourneyCrowd.BASE[look])
		for id: String in TownPlaces.ACTS:
			var a: Dictionary = TownPlaces.ACTS[id]
			for n: String in [a["clip"], a.get("pair", a["clip"])] + a.get("vary", []).map(func(e: Array) -> String: return e[0]):
				if not lib.has_animation(n):
					gone[look + " " + n] = true
	check(gone.is_empty(), "todo gesto existe em todo corpo", gone.keys())
	for e: Array in [["lucio", 10.0, "Alaude", "alaude"], ["elias", 9.0, "Martelar", "viga"], ["rosa", 8.0, "Lavar", "bacia"], ["rui", 11.0, "Carrinho", "carrinho"], ["bartolomeu", 11.0, "Idle_Talking", "caixote"], ["nuno", 9.0, "Sword_Regular_Combo", ""], ["marta", 9.0, "Interact", ""], ["teresa", 8.5, "Farm_Watering", ""]]:
		clock(e[1])
		var w := who(e[0])
		put(w.pos + Vector3(2.5, 0.2, 0))
		var seen := false
		for i in 1300:
			await process_frame
			seen = seen or (w.body != null and w.body.clip == e[2] and w.body.based == e[3])
			if seen:
				break
		check(seen, "%s trabalha: %s" % [w.id, e[2]], w.body.clip if w.body else w.place)
	clock(11.0)
	var r := who("rui")
	put(r.pos + Vector3(-3, 0.2, 0))
	await frames(20)
	Game.hour = 12.8
	t._hour = 12.8
	await frames(200)
	check(r.state == Dweller.WALK and r.body != null and r.body.clip == "Walk_Carrinho", "Rui sai empurrando o carrinho", r.body.clip if r.body else r.place)


func ride() -> void:
	clock(8.4)
	var w := who("duarte")
	check(w.mounted and w.pos.z > 60.0, "Duarte passeia na mata a cavalo", w.pos)
	put(w.pos + Vector3(5, 0.3, 4))
	await frames(40)
	check(w.body != null and t.steed != null and t.steed.global_position.distance_to(w.body.global_position) < 0.1, "montado no cavalo dele")
	check(t.steed != null and not t.steed.in_reach(t.steed.global_position + Vector3.RIGHT), "ninguem rouba o cavalo")
	Game.hour = 9.1
	t._hour = 9.1
	await frames(300)
	check(w.state == Dweller.WALK and w.body != null and t.steed.speed > 2.0, "cavalga ate o cais", t.steed.speed if t.steed else 0.0)
	clock(12.5)
	await frames(10)
	check(not w.mounted, "na taverna esta a pe")


func battle() -> void:
	clock(22.0)
	put(Vector3(-10, 5.4, -28))
	await frames(60)
	Story.phase = Story.CERCO
	await frames(120)
	var late := t.people.filter(func(x: Dweller) -> bool: return x.state != Dweller.HOME)
	check(late.all(func(x: Dweller) -> bool: return x.place == "casa" and x.hurry), "na emboscada correm para casa", late.size())
	check(g.near_soul() == null, "e ninguem conversa")
	Story.phase = Story.LIVRE


func saved() -> void:
	Neighbors.reset()
	Neighbors.known["olivia"] = true
	var d: Dictionary = JSON.parse_string(JSON.stringify(g.snapshot()))
	Neighbors.reset()
	Neighbors.unpack(d["vizinhos"] + ["ninguem", 3])
	check(Neighbors.pack() == ["olivia"], "jogo salvo guarda quem ele ajudou")
