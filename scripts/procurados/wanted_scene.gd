class_name WantedScene
extends Node3D
## Livro dos Procurados na vila. Um procurado por vez, sempre num lugar sorteado,
## que muda com o tempo e nao repete os ultimos. Reconhecer pelo rosto, lutar,
## prender quando ele esta quase vencido, e as emboscadas dos perigosos que ficaram
## sem ser vencidos. O que fica guardado mora em Wanted.

const NEAR := 62.0  # daqui ele entra em cena
const AWAY := 88.0  # daqui sai
const LOOK := 1.0  # s de olho no rosto para reconhecer
const LOOK_FAR := 18.0
const TIE := 1.0  # s para prender
const STAY := [110.0, 200.0]  # s que cada um fica por ali depois de aparecer
const WAIT := [35.0, 70.0]  # s que o lugar sorteado espera o heroi passar perto
const REST := [15.0, 45.0]  # s sem ninguem entre um e outro
const RING := [34.0, 88.0]  # distancia do sorteio, contada do heroi
const APART := 35.0  # longe assim dos ultimos lugares
const ANCHORS := [Vector2(51.5, -25.0), Vector2(0.0, 40.0)]  # vila e outra margem: a ponte separa o mapa de caminhos
const PRINTS := 60

var game: Game
var player: Player
var valley: Valley
var nav: ValleyNav
var board: WantedBoard
var book: WantedBook
var ui: WantedHud
var target: WantedTarget
var place := {}  # {id, at, left}: quem anda por perto e onde
static var last: Array[Vector2] = []  # ultimos lugares usados (vale entre um carregamento e outro)
var missed := false  # o heroi nao passou perto do ultimo sorteio
var rest_t := 20.0
var copies: Array = []
var look_t := 0.0
var tie_t := -1.0
var prints: MultiMeshInstance3D
var print_i := 0
var _label := ""
var _slow := 0.0
var _taught := false


func _ready() -> void:
	name = "Procurados"
	player = game.player
	valley = game.valley
	nav = game.encounters.nav
	ui = WantedHud.new()
	ui.scene = self
	game.hud.add_child(ui)
	board = WantedBoard.new()
	board.scene = self
	add_child(board)
	book = WantedBook.new()
	book.game = game
	game.hud.add_child(book)
	book.closed.connect(board.refresh)
	board.refresh()


## O chao de uma celula; em cima da ponte vale a altura do heroi.
func t_floor(c: Vector2i) -> Vector3:
	return ground(Vector2(c)) if valley.dry(c) else Vector3(c.x, player.global_position.y, c.y)


func ground(p: Vector2) -> Vector3:
	return Vector3(p.x, valley.ground(p.x, p.y), p.y)


# ------------------------------------------------------------------ a cada quadro

func _process(delta: float) -> void:
	_slow -= delta
	if target != null and not is_instance_valid(target):
		_forget()
	if is_instance_valid(target) and target.fighting() and player.is_dead():
		_unbeaten("")
	_clock(delta)
	if _slow <= 0.0:
		_slow = 0.4
		_target_step()
	_watch(delta)
	_tie(delta)
	var act := _hand()
	var label: String = act[0]
	if label != "" and (label == "Prender" or not game.near_act.is_valid()):
		game.near_act = act[1]
	elif label != "" and _label == "":
		label = ""  # a mao esta com outra coisa
	if label != "":
		if game.controls.use_label != label:
			game.controls.use_label = label
			game.controls.queue_redraw()
	elif _label != "":
		game.controls.use_label = game.fauna._label if game.fauna else ""
		game.controls.queue_redraw()
	_label = label


func busy() -> bool:
	return Story.fighting() or game.training.running() or game.show.running() or game.leaving or game.sinking or player.is_dead()


## O relogio dos sorteios e das emboscadas so anda com o jogo livre.
func _clock(delta: float) -> void:
	if busy() or is_instance_valid(target):
		return
	rest_t -= delta
	if not place.is_empty():
		place["left"] -= delta
	if not Wanted.hunters().is_empty() and not game.rig.indoor:
		Wanted.hunt_in -= delta * (2.5 if player.hp < Player.MAX_HP * 0.5 else 1.0)  # ferido, chama quem caca


func _hand() -> Array:
	if busy() or player.state != Player.State.MOVE or not player.is_on_floor() or book.visible or tie_t >= 0.0:
		return ["", Callable()]
	var p := player.global_position
	if is_instance_valid(target):
		var d := p.distance_to(target.global_position)
		if target.can_tie() and d < 2.6:
			return ["Prender", _start_tie]
		if target.fighting():
			return ["", Callable()]
		if target.known and d < 5.0 and target.act != WantedTarget.Act.KNEEL:
			return ["Enfrentar", begin]
	return board.hand(p)


func _reach(p: Vector3, at: Vector2, r: float) -> bool:
	return Vector2(p.x - at.x, p.z - at.y).length() < r and absf(p.y - valley.ground(at.x, at.y)) < 1.6


func tell(text: String, seconds := 6.0) -> void:
	game.help.text = text
	game.help.modulate.a = 1.0
	game.help_time = seconds


func in_view(p: Vector3) -> bool:
	var cam := get_viewport().get_camera_3d()
	if cam == null or not cam.is_position_in_frustum(p + Vector3.UP):
		return false
	return _clear(cam.global_position, p + Vector3.UP * 1.2)


func _clear(a: Vector3, b: Vector3) -> bool:
	var q := PhysicsRayQueryParameters3D.create(a, b, 1, [player.get_rid()])
	return get_world_3d().direct_space_state.intersect_ray(q).is_empty()


# ------------------------------------------------------------------ o sorteio

## Ele pode ficar aqui? Chao livre em volta, fora de casa, e da para chegar a pe.
func _good(c: Vector2i) -> bool:
	for d: Vector2i in [Vector2i.ZERO, Vector2i(2, 0), Vector2i(-2, 0), Vector2i(0, 2), Vector2i(0, -2)]:
		if not nav.is_open(Vector3(c.x + d.x, 0, c.y + d.y)):
			return false
	if not valley.dry(c):
		return false  # debaixo da ponte nao
	var at := ground(Vector2(c))
	if valley.room_at(at) != "":
		return false
	var hit := get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(at + Vector3.UP * 2.2, at + Vector3.DOWN, 1, [player.get_rid()]))
	if hit.is_empty() or absf(hit["position"].y - at.y) > 0.4:
		return false
	return ANCHORS.any(func(a: Vector2) -> bool: return not nav.grid.get_id_path(nav.nearest(ground(a)), c).is_empty())


## Um lugar qualquer do mapa, em volta do heroi mas longe dos ultimos usados.
func random_place(near := RING[0], far := RING[1]) -> Vector2:
	var p := player.global_position
	for i in 60:
		var a := randf() * TAU
		var r := sqrt(randf_range(near * near, far * far))  # espalha por igual na area
		var q := Vector2(p.x + sin(a) * r, p.z + cos(a) * r)
		var c := Vector2i(q.round())
		if not nav.grid.region.has_point(c) or (last if i < 40 else last.slice(-1)).any(func(o: Vector2) -> bool: return o.distance_to(q) < (APART if i < 40 else 22.0)):
			continue
		if _good(c):
			last.append(Vector2(c))
			if last.size() > 5:
				last.pop_front()
			return Vector2(c)
	return Vector2.INF


## Troca quem anda por ai e onde. Ninguem fica no mesmo lugar duas vezes seguidas.
func _draw_place(only := "") -> void:
	var before: String = place.get("id", "")
	place = {}
	var list := Wanted.ORDER.filter(Wanted.open) if only == "" else [only]
	if list.size() > 1:
		list.erase(before)
	if list.is_empty():
		return
	var at := random_place(RING[0], NEAR if missed else RING[1])
	if at == Vector2.INF:
		return
	missed = true
	place = {"id": list.pick_random(), "at": at, "left": randf_range(WAIT[0], WAIT[1])}


## A historia, o torneio e os bichos vem antes.
func _allowed() -> bool:
	return not (busy() or Story.due() or Tourney.festive() or Tourney.live() or game.rig.indoor or (game.hunt and game.hunt.active()) or (game.fauna and game.fauna.hostile_near()))


func _target_step() -> void:
	if is_instance_valid(target):
		_keep()
		return
	if not _allowed():
		return
	if not Wanted.hunters().is_empty() and Wanted.hunt_in <= 0.0 and game.enemies.is_empty():
		if ambush(Wanted.hunters().pick_random()):
			return
	if rest_t > 0.0:
		return
	var p := Vector2(player.global_position.x, player.global_position.z)
	if place.is_empty() or place["left"] <= 0.0 or p.distance_to(place["at"]) > 150.0 or not Wanted.open(place["id"]):
		_draw_place()
		return
	var at := ground(place["at"])
	var d := p.distance_to(place["at"])
	if d <= 16.0 or d < NEAR and in_view(at):
		var id: String = place["id"]
		var other := random_place(20.0, NEAR)  # o heroi esta olhando para la: outro canto, fora da vista
		if other == Vector2.INF or in_view(ground(other)):
			return
		at = ground(other)
		place["at"] = other
		_spawn(id, at)
	elif d < NEAR:
		_spawn(place["id"], at)


func _spawn(id: String, at: Vector3) -> WantedTarget:
	missed = false
	look_t = 0.0
	var t := WantedTarget.make(id)
	t.player = player
	t.nav = nav
	t.home = at
	t.position = at + Vector3.UP * 0.05
	t.facing = randf() * TAU
	t.stay = randf_range(STAY[0], STAY[1])
	target = t
	add_child(t)
	t.cornered.connect(func() -> void: tell("%s está quase vencid%s. Chegue perto e toque em Prender." % [Wanted.CASES[id]["name"], "a" if WantedBook._woman(id) else "o"], 6.0))
	t.yielded.connect(func(_e: Enemy) -> void: _out(t))
	t.died.connect(func(_e: Enemy) -> void: _fell(t))
	t.lost.connect(_unbeaten.bind("Perdeu o rastro."))
	t.stepped.connect(_step)
	t.copied.connect(_copies)
	t.slammed.connect(func(_p: Vector3) -> void: game.rig.add_shake(0.25))
	return t


## Sai de cena so longe ou fora da vista, nunca no meio de uma luta.
func _keep() -> void:
	if target.fighting() or tie_t >= 0.0 or target.state == Enemy.State.DEAD:
		return
	var d := target.global_position.distance_to(player.global_position)
	var gone := target.act == WantedTarget.Act.LEAVE and not target.arriving
	if d > AWAY or (gone and d > 9.0 and not in_view(target.global_position)):
		_drop()
	elif not gone and target.act != WantedTarget.Act.KNEEL and (busy() or target.age > target.stay):
		_send_off()


func _send_off() -> void:
	var away := target.global_position - player.global_position
	away.y = 0.0
	var c := nav.nearest(target.global_position + away.normalized().rotated(Vector3.UP, randf_range(-0.7, 0.7)) * 26.0)
	target.leave(ground(Vector2(c.x, c.y)))


func _drop() -> void:
	if is_instance_valid(target):
		game.enemies.erase(target)
		game.targets.erase(target)
		target.queue_free()
	_forget()


func _forget() -> void:
	target = null
	place = {}
	rest_t = randf_range(REST[0], REST[1])
	look_t = 0.0
	tie_t = -1.0
	_clear_copies()


# ------------------------------------------------------------------ reconhecer e lutar

func _watch(delta: float) -> void:
	if not is_instance_valid(target) or target.fighting() or busy() or target.act in [WantedTarget.Act.KNEEL, WantedTarget.Act.LEAVE] and not target.arriving:
		look_t = 0.0
		return
	var chest := target.global_position + Vector3.UP * 1.2
	var d := chest.distance_to(player.global_position)
	if player.state == Player.State.ATTACK and d < 2.4:  # bateu sem perguntar
		target.known = true
		begin()
		return
	if target.known:
		if Wanted.CASES[target.id]["danger"] and (d < 9.0 or target.known_t > 6.0 and d < 16.0):
			begin()  # os perigosos nao esperam
		return
	var cam := get_viewport().get_camera_3d()
	if d < LOOK_FAR and cam and (d < 4.5 or (-cam.global_basis.z).dot((chest - cam.global_position).normalized()) > 0.9) and _clear(player.global_position + Vector3.UP * 1.5, chest):
		look_t += delta
	else:
		look_t = maxf(look_t - delta * 2.0, 0.0)
	if look_t >= LOOK:
		look_t = 0.0
		target.known = true
		game.sound.sfx.ui("ui_equip")
		ui.note("É %s, procurad%s de grau %s" % [Wanted.CASES[target.id]["name"], "a" if WantedBook._woman(target.id) else "o", Wanted.CASES[target.id]["grade"]])


## So agora ele pode ser ferido e mirado.
func begin() -> void:
	if not is_instance_valid(target) or target in game.enemies or target.act == WantedTarget.Act.KNEEL:
		return
	target.known = true
	target.add_to_group("enemies")
	game.enemies.append(target)
	game.targets.append(target)
	target.confront()


## A luta acabou sem vencedor: ele some, e os perigosos passam a cacar o heroi.
func _unbeaten(why: String) -> void:
	if not is_instance_valid(target) or not target.fighting():
		return
	var id := target.id
	Wanted.unbeaten(id)
	_out(target)
	if why != "":
		tell(why + (" %s vai procurar você." % Wanted.CASES[id]["name"] if Wanted.hunting(id) else ""), 6.0)
	_send_off()


func _out(t: WantedTarget) -> void:
	game.enemies.erase(t)
	game.targets.erase(t)
	t.remove_from_group("enemies")
	_clear_copies()
	if t.has_node("Fogo"):
		t.get_node("Fogo").queue_free()


# ------------------------------------------------------------------ emboscada

## Quem ficou sem ser vencido vem atras. Cada vez de um jeito: pelas costas, do
## telhado, de tocaia mais a frente ou, no caso de Vera, com uma flecha de longe.
func ambush(id: String, how := "") -> bool:
	var p := player.global_position
	var back := -player.velocity if player.velocity.length() > 1.0 else player.global_basis.z
	back.y = 0.0
	back = back.normalized() if back.length() > 0.1 else Vector3.BACK
	var riding := player.state in Player.RIDING
	if how == "":
		var ways := ["costas", "tocaia"] if not riding else ["tocaia"]
		if id == "LP04":
			ways = ["flecha"]
		elif not riding:
			ways.append_array(["telhado", "telhado"])
		how = ways.pick_random()
	var from := Vector3.INF
	var to := Vector3.INF
	match how:
		"costas":
			from = _hidden(back, 13.0, 20.0)
		"flecha":
			from = _hidden(back, 15.0, 24.0)
		"tocaia":
			from = _hidden(-back, 20.0, 34.0)
		"telhado":
			from = roof_near(p, 14.0)
			if from != Vector3.INF:
				var c := nav.nearest(p + (from - p).normalized() * 3.4)
				to = t_floor(c)
			else:
				from = _hidden(back, 13.0, 20.0)
	if from == Vector3.INF:
		return false
	var t := _spawn(id, from)
	t.known = true
	t.hunter = true
	t.facing = atan2(p.x - from.x, p.z - from.z)
	begin()
	if to != Vector3.INF:
		t.leap(to, 1.2)
	game.sound.sfx.ui("ui_equip")
	ui.note("%s encontrou você" % Wanted.CASES[id]["name"])
	return true


## Um ponto escondido da camera, na direcao pedida e com caminho ate o heroi.
func _hidden(way: Vector3, near: float, far: float) -> Vector3:
	var p := player.global_position
	for i in 26:
		var q := p + way.rotated(Vector3.UP, randf_range(-1.0, 1.0) * (0.5 + i * 0.1)) * randf_range(near, far)
		var c := Vector2i(roundi(q.x), roundi(q.z))
		if not nav.grid.region.has_point(c) or not nav.is_open(Vector3(c.x, 0, c.y)) or not valley.dry(c):
			continue
		var at := ground(Vector2(c))
		if absf(at.y - p.y) < 5.0 and valley.room_at(at) == "" and not in_view(at) and not nav.grid.get_id_path(c, nav.nearest(p)).is_empty():
			return at
	return Vector3.INF


## Um telhado baixo por perto, medido no proprio cenario.
func roof_near(p: Vector3, far: float) -> Vector3:
	var space := get_world_3d().direct_space_state
	var turn := randf() * TAU
	for r: float in [5.0, 7.0, 9.0, 11.0, far]:
		for i in 12:
			var x := p.x + sin(turn + TAU * i / 12.0) * r
			var z := p.z + cos(turn + TAU * i / 12.0) * r
			var h := space.intersect_ray(PhysicsRayQueryParameters3D.create(Vector3(x, p.y + 9.0, z), Vector3(x, p.y + 2.2, z), 1))
			if h and h["normal"].y > 0.6 and h["position"].y - valley.ground(x, z) > 2.2:
				return h["position"] + Vector3.UP * 0.05
	return Vector3.INF


# ------------------------------------------------------------------ prender

func _start_tie() -> void:
	if not is_instance_valid(target) or not target.can_tie():
		return
	target.surrender()
	tie_t = 0.0


## Um segundo ao lado do rendido. Afastou-se: ele continua ajoelhado, e so voltar.
func _tie(delta: float) -> void:
	if tie_t < 0.0:
		return
	if not is_instance_valid(target) or target.act != WantedTarget.Act.KNEEL or player.is_dead() or player.global_position.distance_to(target.global_position) > 3.2:
		tie_t = -1.0
		return
	tie_t += delta
	if tie_t >= TIE:
		tie_t = -1.0
		_arrest()


func _arrest() -> void:
	var r := _close(target.id, true)
	if r.is_empty():
		return
	game.sound.sfx.ui("cloth")
	var tw := create_tween().set_pause_mode(Tween.TWEEN_PAUSE_PROCESS)
	tw.tween_property(game.black, "color:a", 1.0, 0.25)
	tw.tween_callback(_drop)
	tw.tween_interval(0.25)
	tw.tween_property(game.black, "color:a", 0.0, 0.4)
	tw.tween_callback(ui.done.bind(r))


func _fell(t: WantedTarget) -> void:
	_out(t)
	var r := _close(t.id, false)
	_forget()  # o corpo some sozinho
	if not r.is_empty():
		get_tree().create_timer(1.6, false).timeout.connect(ui.done.bind(r))


## Missao completa: paga, premia, atualiza o livro e grava, tudo junto.
func _close(id: String, alive: bool) -> Dictionary:
	var r := Wanted.close(id, alive)
	if not r.is_empty():
		SaveGame.write(game.snapshot())
		Game.saved_at = Game.played
		game.show_coins()
		board.refresh()
	return r


# ------------------------------------------------------------------ teste

## So no arquivo de teste: poe este procurado (ou a emboscada dele) por perto.
func rehearse(id: String, hunt := false) -> void:
	_drop()
	Wanted.told = true
	Wanted.open_book()
	for o: String in Wanted.ORDER.slice(0, Wanted.ORDER.find(id)):
		Wanted.close(o, true)
		Wanted.verify()
	Wanted.file.erase(id)
	board.refresh()
	if hunt:
		Wanted.of(id)["hunt"] = true
		Wanted.hunt_in = 4.0
		return
	rest_t = 0.0
	place = {}
	var at := random_place(20.0, 40.0)
	if at != Vector2.INF:
		place = {"id": id, "at": at, "left": 200.0}


# ------------------------------------------------------------------ imagens de tinta

func _copies(at: Array) -> void:
	_clear_copies()
	for i in at.size():
		var c := InkCopy.new()
		c.player = player
		c.side = 1.0 if i == 0 else -1.0
		c.position = at[i]
		add_child(c)
		FxBurst.spawn(self, "dust", at[i] + Vector3.UP * 0.8, Color(0.02, 0.02, 0.03, 0.9), 1.2)
		copies.append(c)
		game.targets.append(c)
		c.gone.connect(func(x: InkCopy) -> void:
			game.targets.erase(x)
			copies.erase(x))
	if not _taught:
		_taught = true
		tell("Só o verdadeiro deixa pegadas de tinta.", 5.0)


func _clear_copies() -> void:
	for c: Variant in copies.duplicate():
		if is_instance_valid(c):
			c.fade()
	copies.clear()


## O pe do Copista de verdade marca o chao; o das imagens, nao.
func _step(at: Vector3, yaw: float) -> void:
	if not is_instance_valid(target) or target.id != "LP06" or copies.is_empty():
		return
	if prints == null:
		_make_prints()
	at.y = valley.ground(at.x, at.z) + 0.03
	prints.multimesh.set_instance_transform(print_i, Transform3D(Basis(Vector3.UP, yaw), at))
	print_i = (print_i + 1) % PRINTS
	FxBurst.spawn(self, "dust", at, Color(0.5, 0.45, 0.36, 0.5), 0.22)


func _make_prints() -> void:
	var sole := QuadMesh.new()
	sole.size = Vector2(0.15, 0.34)
	sole.orientation = PlaneMesh.FACE_Y
	var dark := StandardMaterial3D.new()
	dark.albedo_color = Color(0.42, 0.02, 0.03, 0.95)
	dark.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	dark.emission_enabled = true  # tinta vermelha: aparece tambem de noite
	dark.emission = Color(0.3, 0.01, 0.02)
	sole.material = dark
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = sole
	mm.instance_count = PRINTS
	for i in PRINTS:
		mm.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3.ONE * 0.001), Vector3(0, -50, 0)))
	prints = MultiMeshInstance3D.new()
	prints.multimesh = mm
	prints.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	prints.custom_aabb = AABB(Vector3(-400, -50, -400), Vector3(800, 200, 800))
	add_child(prints)
