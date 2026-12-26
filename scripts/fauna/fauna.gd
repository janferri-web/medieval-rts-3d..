class_name Fauna
extends Node3D
## A mata viva: poe em cena o animal sorteado, longe e fora da vista; espalha as
## pistas; leva os barulhos do samurai ate os ouvidos deles; cuida dos corpos, do
## caderno e do passo leve. Os numeros estao em FaunaData; a memoria, em FaunaLog.
## No Modo Teste (sem mapa) so mostra os bichos que se pede.

const SIGN_DIR := "res://assets/textures/fauna/"
const HAND := 1.9  # alcance da mao
const SURVEY := 0.4

static var captions := true

var game: Game
var player: Player
var v: Valley  # nulo no Modo Teste
var nav: ValleyNav
var bounds := Rect2(-60, -60, 120, 120)  # so no Modo Teste
var height := Callable()  # idem: (x, z) -> chao
var land := ""
var beasts: Array[Beast] = []  # vivos, em cena
var dead := {}  # id -> Beast deitado
var laid: Array = []  # corpos do Modo Teste
var signs: Array[Node3D] = []
var gait := "parado"
var covered := false
var why := ""  # por que nao ha encontro (so para os testes)
var frozen := false  # testes: nada nasce sozinho

var _turn_of: Beast
var _survey := 0.0
var _step_noise := 0.0
var _was_state := -1
var _howl := 40.0
var _far := {}  # Beast -> segundos longe e sem ser visto
var _stare := {}  # Beast -> segundos olhando
var _reticle: Control
var _caption: Label
var _caption_t := 0.0
var _label := ""
var _near_t := 0.0
var _near_calm := false  # ha caca por perto (o passo leve aparece)
var _quads := {}


func setup(g: Game) -> void:
	game = g
	player = g.player
	v = g.valley
	name = "Fauna"


func _ready() -> void:
	Fauna.load_options()
	player.bow_loosed.connect(func() -> void: noise(player.global_position, "disparo"))
	player.attack_landed.connect(func(t: Node, _p: float) -> void:
		if t is Enemy or t is Beast:
			noise(player.global_position, "combate"))
	player.hurt.connect(func(r: String) -> void:
		if r in ["hit", "down"]:
			player.sneaking = false)
	player.free_aim = sight_point
	player.get_parent().child_entered_tree.connect(func(n: Node) -> void:
		if n is Thrown and n.get("prey") == null:
			(n as Thrown).stuck.connect(func(_w: String) -> void:
				if is_instance_valid(n) and (n as Node3D).is_inside_tree():
					noise((n as Node3D).global_position, "impacto")))
	_reticle = Control.new()
	_reticle.name = "Mira"
	_reticle.set_anchors_preset(Control.PRESET_CENTER)
	_reticle.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_reticle.visible = false
	_reticle.draw.connect(func() -> void:
		var c := Color(1.0, 0.95, 0.82, 0.9)
		for i in 4:
			var d := Vector2.RIGHT.rotated(PI / 2 * i)
			_reticle.draw_line(d * 9.0, d * 16.0, Color(0, 0, 0, 0.5), 4.0, true)
			_reticle.draw_line(d * 9.0, d * 16.0, c, 2.0, true)
		_reticle.draw_circle(Vector2.ZERO, 3.4, Color(0, 0, 0, 0.5))
		_reticle.draw_circle(Vector2.ZERO, 2.2, c))
	game.hud.add_child(_reticle)
	game.hud.move_child(_reticle, 0)
	_caption = Label.new()
	_caption.name = "Legenda"
	_caption.set_anchors_and_offsets_preset(Control.PRESET_CENTER_BOTTOM)
	_caption.offset_left = -300
	_caption.offset_right = 300
	_caption.offset_top = -64
	_caption.offset_bottom = -30
	_caption.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	_caption.add_theme_font_size_override("font_size", 22)
	_caption.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.8))
	_caption.mouse_filter = Control.MOUSE_FILTER_IGNORE
	game.hud.add_child(_caption)
	game.hud.move_child(_caption, 0)


func _process(delta: float) -> void:
	if v:
		FaunaLog.tick(Game.hour)
	_caption_t -= delta
	_caption.modulate.a = clampf(_caption_t * 2.0, 0.0, 1.0)
	_listen(delta)
	_survey -= delta
	if _survey <= 0.0:
		_survey = SURVEY
		_look_around(SURVEY)
	_watch(delta)
	_hand()
	_aim_step()


# ------------------------------------------------------------------ chao e caminhos

func floor_y(x: float, z: float) -> float:
	if v:
		return v.ground(x, z)
	return float(height.call(x, z)) if height.is_valid() else 0.0


func dark() -> bool:
	return v != null and FaunaData.period(Game.hour) == FaunaData.NOITE


func _nav() -> ValleyNav:
	if nav == null and v:
		nav = game.encounters.nav if game.encounters and game.encounters.nav else ValleyNav.new(v)
	return nav


## Pode pisar ali vindo de onde esta: chao livre e sem degrau.
func walkable(q: Vector3, from: Vector3) -> bool:
	if v == null:
		return bounds.has_point(Vector2(q.x, q.z))
	var n := _nav()
	if not n.is_open(q) and n.is_open(from):
		return false
	var y := floor_y(q.x, q.z)
	return y > 0.25 and y - floor_y(from.x, from.z) < 0.22 + Vector2(q.x - from.x, q.z - from.z).length() * 1.6


## Lugar onde um animal pode ficar: dentro do territorio e longe das casas.
func open_at(q: Vector3, from: Vector3) -> bool:
	if v == null:
		return bounds.grow(-2.0).has_point(Vector2(q.x, q.z))
	var id := land if land != "" else FaunaData.land_at(Game.map, from.x, from.z)
	if id == "":
		return false
	var l: Dictionary = FaunaData.LANDS[id]
	if not (l["area"] as Rect2).has_point(Vector2(q.x, q.z)) or FaunaData.kept_out(l, q.x, q.z) or not _nav().is_open(q):
		return false
	var y := floor_y(q.x, q.z)
	return y > 0.5 and absf(y - floor_y(from.x, from.z)) < 14.0


func clear(a: Vector3, b: Vector3) -> bool:
	return v == null or _nav().clear(a, b)


func route(a: Vector3, b: Vector3) -> Vector3:
	return b if v == null else _nav().next_point(a, b)


## Nada entre os dois pontos (arvore, pedra, morro)?
func sees(a: Vector3, b: Vector3) -> bool:
	return get_world_3d().direct_space_state.intersect_ray(_ray(a, b)).is_empty()


## So o cenario tapa a vista: nem o samurai nem o cavalo dele contam.
func _ray(a: Vector3, b: Vector3) -> PhysicsRayQueryParameters3D:
	var skip: Array[RID] = [player.get_rid()]
	if is_instance_valid(player.riding.horse):
		skip.append(player.riding.horse.get_rid())
	return PhysicsRayQueryParameters3D.create(a, b, 1, skip)


func sky_over(p: Vector3) -> bool:
	return sees(p + Vector3.UP * 0.4, p + Vector3.UP * 4.0)


## O samurai esta vendo este ponto?
func in_view(p: Vector3) -> bool:
	var cam := get_viewport().get_camera_3d()
	if cam == null or cam.global_position.distance_to(p) > 95.0 or not cam.is_position_in_frustum(p + Vector3.UP * 0.5):
		return false
	return sees(cam.global_position, p + Vector3.UP * 0.5)


func _dist(p: Vector3) -> float:
	return p.distance_to(player.global_position)


## Para onde fugir: longe do samurai, de preferencia num abrigo. INF = encurralado.
func refuge(b: Beast, band: Vector2) -> Vector3:
	var at := b.global_position
	var away := at - player.global_position
	away.y = 0.0
	away = away.normalized() if away.length() > 0.1 else b.forward()
	var picks: Array[Vector3] = []
	for i in 22:
		picks.append(at + away.rotated(Vector3.UP, b.rng.randf_range(-1.75, 1.75)) * b.rng.randf_range(band.x, band.y))
	if v and land != "":
		for h: Vector2 in FaunaData.LANDS[land]["hide"]:
			var d := Vector2(h.x - at.x, h.y - at.z).length()
			if d > band.x and d < band.y * 1.3:
				picks.append(Vector3(h.x, 0, h.y))
	var best := Vector3.INF
	var top := -INF
	for q in picks:
		if not open_at(q, at):
			continue
		var d := Vector3(q.x - at.x, 0, q.z - at.z)
		var score := d.normalized().dot(away) * 1.4 + (1.2 if clear(at, q) else 0.0)
		if absf(d.normalized().dot(away)) < 0.85:
			score += 0.35  # em diagonal
		score += 0.9 * (1.0 - clampf(_cover_dist(q) / 14.0, 0.0, 1.0))
		if Geometry3D.get_closest_point_to_segment(player.global_position, at, Vector3(q.x, at.y, q.z)).distance_to(player.global_position) < 2.5 and _dist(at) > 3.0:
			score -= 3.0
		if score > top:
			top = score
			best = q
	if best == Vector3.INF or top < -1.0:
		return Vector3.INF
	best.y = floor_y(best.x, best.z)
	return best


func _cover_dist(q: Vector3) -> float:
	var d := INF
	if v == null or land == "":
		return 9.0
	for h: Vector2 in FaunaData.LANDS[land]["hide"]:
		d = minf(d, Vector2(h.x - q.x, h.y - q.z).length())
	for t: Array in FaunaData.TALL:
		d = minf(d, Vector2(t[0] - q.x, t[1] - q.z).length())
	return d


## Saida do territorio, do lado contrario ao samurai.
func way_out(b: Beast) -> Vector3:
	if v == null or land == "":
		return refuge(b, Vector2(20, 45))
	var at := b.global_position
	var away := (at - player.global_position).normalized()
	var best := Vector3.INF
	var top := -INF
	for e: Vector2 in FaunaData.LANDS[land]["exits"]:
		var q := Vector3(e.x, floor_y(e.x, e.y), e.y)
		var c := _nav().nearest(q)
		q = Vector3(c.x, q.y, c.y)
		var s := (q - at).normalized().dot(away) * 60.0 - at.distance_to(q) * 0.25
		if s > top:
			top = s
			best = q
	return best


# ------------------------------------------------------------------ barulho

func noise(p: Vector3, id: String, ground := 1.0) -> void:
	var n: Array = FaunaData.NOISE[id]
	for b in beasts:
		b.hear(p, float(n[0]) * ground, int(n[1]))


func alarm(from: Beast, radius: float) -> void:
	for b in beasts:
		if b != from and b.global_position.distance_to(from.global_position) < radius:
			b.startle(from.global_position)


func _ground_k() -> float:
	return FaunaData.GROUND.get(v.surface_at(player.global_position) if v else "grama", 1.0)


func _listen(delta: float) -> void:
	var p := player.global_position
	var flat := Vector2(player.velocity.x, player.velocity.z).length()
	var riding := player.state in Player.RIDING and player.riding.horse != null
	if riding:
		flat = absf(player.riding.horse.speed)
	if flat < 0.25:
		gait = "parado"
	elif riding:
		gait = "corrida" if flat > 4.5 else "passo"
	else:
		gait = "leve" if flat < FaunaData.LEVE else ("passo" if flat < 3.0 else "corrida")
	covered = false
	if gait != "corrida" and not riding:
		for t: Array in FaunaData.TALL if v else []:
			if Vector2(p.x - t[0], p.z - t[1]).length() < t[2]:
				covered = true
	if player.state != _was_state:
		if player.state in [Player.State.HARD_LAND, Player.State.ROLL_LAND]:
			noise(p, "queda", _ground_k())
		_was_state = player.state
	_step_noise -= delta
	if gait != "parado" and (riding or player.is_on_floor()) and _step_noise <= 0.0:
		_step_noise = 0.5
		var id := gait
		if riding:
			id = "galope" if flat > 4.5 else "cavalo"
		noise(p, id, _ground_k())


# ------------------------------------------------------------------ encontros

## De tempo em tempo: que territorio e este, quem devia estar aqui.
func _look_around(dt: float) -> void:
	var p := player.global_position
	if v:
		var now := FaunaData.land_at(Game.map, p.x, p.z)
		if now == "" and land != "":  # tolerancia na divisa
			var a: Rect2 = FaunaData.LANDS[land]["area"]
			now = land if a.grow(26.0).has_point(Vector2(p.x, p.z)) and absf(p.y - floor_y(p.x, p.z)) < 12.0 and (land != "A21" or p.y > 48.0) else ""
		if now == "A21" and p.y < 48.0:
			now = ""
		if now != land:
			_leave()
			land = now
		_encounter()
	_tend(dt)
	_bodies()
	_near_calm = beasts.any(func(b: Beast) -> bool: return _dist(b.global_position) < 70.0) or signs.any(func(s: Node3D) -> bool: return _dist(s.global_position) < 30.0)
	_near_t = 5.0 if _near_calm else _near_t - dt
	var show := (_near_t > 0.0 or player.sneaking) and not player.state in Player.RIDING and not Story.fighting()
	if game.controls.sneak_visible != show:
		game.controls.sneak_visible = show
		game.controls.queue_redraw()
		if show and not FaunaLog.told.has("leve"):
			FaunaLog.told["leve"] = true
			tell("Bichos por perto. Toque na pegada, ao lado do direcional, para andar sem barulho.", 7.0)


func _leave() -> void:
	for b in beasts.duplicate():
		_store(b)
	for s in signs:
		s.queue_free()
	signs.clear()


## Modo Teste: tira todos os bichos e corpos.
func clear_out() -> void:
	_leave()
	for b: Beast in dead.values():
		b.queue_free()
	dead.clear()
	laid.clear()


func _encounter() -> void:
	if land == "" or frozen:
		why = "fora de territorio"
		return
	if not beasts.is_empty():
		why = "encontro em curso"
		return
	if Story.fighting() or game.training.running() or game.leaving:
		why = "luta da historia"
		return
	if game.wanted and is_instance_valid(game.wanted.target) and game.wanted.target.fighting():
		why = "procurado em cena"
		return
	if land == "A22" and game.hunt and game.hunt.active():
		why = "bandidos na mata"
		return
	var before: int = int(FaunaLog.draws[land]["w"]) if FaunaLog.draws.has(land) else -1
	var d := FaunaLog.draw(land)
	if before != int(d["w"]):
		for s in signs:
			s.queue_free()
		signs.clear()
	if d["who"] == "":
		why = String(d["why"])
		_show_signs(d)
		return
	var left := (d["herd"] as Array).filter(func(m: Dictionary) -> bool: return m["state"] in ["fora", "vivo"])
	if left.is_empty():
		why = "ja abatido ou fugiu"
		_show_signs(d)
		return
	why = "sem lugar fora da vista"
	var first: Beast = null
	for m: Dictionary in left:
		var at := _place(d["who"], m, first)
		if at == Vector3.INF:
			continue
		var b := spawn(d["who"], at, m, bool(d["white"]), land)
		if first == null:
			first = b
		else:
			b.leader = first
		m["state"] = "vivo"
	if first:
		why = ""
		if not d.has("signs"):
			_leave_signs(d, first)
		_show_signs(d)


## Um ponto do territorio longe e fora da vista. INF = agora nao da.
func _place(who: String, m: Dictionary, mate: Beast) -> Vector3:
	var l: Dictionary = FaunaData.LANDS[land]
	if mate:
		for i in 12:
			var q := mate.global_position + Vector3(randf_range(-6, 6), 0, randf_range(-6, 6))
			if open_at(q, mate.global_position):
				return Vector3(q.x, floor_y(q.x, q.z), q.z)
		return mate.global_position
	var picks: Array = []
	if m.has("x"):
		picks.append(Vector2(m["x"], m["z"]))
	var spots: Array = (l.get("only", {}) as Dictionary).get(who, l["feed"])
	spots = spots.duplicate()
	spots.shuffle()
	for s: Vector2 in spots:
		picks.append(s + Vector2(randf_range(-4, 4), randf_range(-4, 4)))
	var small := who in ["lebre", "perdiz", "vibora", "raposa"]
	for s: Vector2 in picks:
		var c := _nav().nearest(Vector3(s.x, 0, s.y))
		var q := Vector3(c.x, floor_y(c.x, c.y), c.y)
		var d := _dist(q)
		var back: bool = m.has("x") and s == picks[0]
		if d < (22.0 if back else FaunaData.COME.x) or d > 74.0 or not open_at(q, q):
			continue
		if in_view(q) and not (small and d > 50.0):
			continue
		return q
	return Vector3.INF


func spawn(who: String, at: Vector3, m: Dictionary, pale := false, where := "") -> Beast:
	var b := Beast.new()
	b.fauna = self
	b.kind = who
	b.pale = pale
	b.land = where
	b.entry = m
	b.home = at
	b.position = at
	b.fell.connect(_on_fell)
	b.reacted.connect(func(x: Beast) -> void:
		if in_view(x.global_position):
			FaunaLog.note(x.kind)["act"] = true)
	add_child(b)
	beasts.append(b)
	game.targets.append(b)
	return b


## Sai de cena, mas continua na mata (volta ao mesmo lugar).
func _store(b: Beast) -> void:
	free_turn(b)
	beasts.erase(b)
	game.targets.erase(b)
	_far.erase(b)
	_stare.erase(b)
	if b.state in ["foge", "sai", "voa"] and b.entry.has("runs"):
		b.entry["state"] = "escapou" if b.state == "sai" else b.entry["state"]
	b.queue_free()


func _tend(dt: float) -> void:
	beasts.sort_custom(func(a: Beast, b: Beast) -> bool: return _dist(a.global_position) < _dist(b.global_position))
	var lim := FaunaData.limits()
	for i in beasts.size():
		beasts[i].mind = i < int(lim["minds"])
	for b: Beast in beasts.duplicate():
		var d := _dist(b.global_position)
		if v == null:
			continue
		if b.state == "sai" and d > 40.0 and not in_view(b.global_position):
			gone(b)
			continue
		_far[b] = float(_far.get(b, 0.0)) + dt if d > FaunaData.GONE and not in_view(b.global_position) else 0.0
		if _far[b] > 4.0:
			_store(b)
	# lobo por perto, de noite: um uivo de vez em quando
	_howl -= dt
	if _howl <= 0.0:
		_howl = randf_range(55.0, 100.0)
		for b in beasts:
			if b.kind == "lobo" and b.state == "calmo" and _dist(b.global_position) > 30.0:
				_play("fauna_uivo", b.global_position)
				_say("uivo", b.global_position)
				break


## Foi embora de vez: a chance desta janela acabou.
func gone(b: Beast) -> void:
	if v and _dist(b.global_position) < 40.0 and in_view(b.global_position):
		b.state = "atento"
		b.suspicion = 80.0
		b.home = b.global_position
		return
	b.entry["state"] = "escapou"
	_store(b)


func fled(b: Beast) -> void:
	free_turn(b)
	if v and land != "" and FaunaLog.draws.has(land) and FaunaLog.draws[land].has("signs"):
		var list: Array = FaunaLog.draws[land]["signs"]
		if list.size() < int(FaunaData.limits()["signs"]) and b.kind != "perdiz":
			var way := b.global_position - player.global_position
			list.append({"x": b.global_position.x, "z": b.global_position.z, "a": atan2(way.x, way.z), "k": b.kind})
			_show_signs(FaunaLog.draws[land])


# --------------------------------------------------- um ataque por vez

func take_turn(b: Beast) -> bool:
	if is_instance_valid(_turn_of) and _turn_of != b and not _turn_of.is_dead() and _turn_of.hostile():
		return false
	_turn_of = b
	return true


func free_turn(b: Beast) -> void:
	if _turn_of == b:
		_turn_of = null


func pack_near(b: Beast) -> bool:
	return beasts.any(func(x: Beast) -> bool: return x != b and x.kind == b.kind and not x.is_dead())


## Tem bicho atacando ou avisando em cima do samurai (nao da para salvar).
func hostile_near() -> bool:
	return beasts.any(func(b: Beast) -> bool: return (b.hostile() or b.state == "avisa" and b.kind != "vibora") and _dist(b.global_position) < 26.0)


# ------------------------------------------------------------------ corpos

func _on_fell(b: Beast) -> void:
	free_turn(b)
	beasts.erase(b)
	game.targets.erase(b)
	_far.erase(b)
	_stare.erase(b)
	var bonus := b.clean and b.hits == 1
	var body := FaunaLog.fell(b.land, b.entry, b.kind, b.pale, b.global_position, b.yaw, b.fallen_side, bonus)
	if b.land == "":
		laid.append(body)
	dead[int(body["id"])] = b
	b.set_meta("corpo", body)
	_play("body", b.global_position, -4.0)
	if bonus and String(b.data["meat"]) != "":
		game._center("Tiro limpo", 1.6)
	if not FaunaLog.told.has("corpo"):
		FaunaLog.told["corpo"] = true
		tell("Chegue perto e toque na mão para recolher. O corpo fica no lugar por um dia inteiro.", 7.0)


## Poe em cena os corpos guardados que estao perto; tira os vazios e os vencidos.
func _bodies() -> void:
	var all: Array = FaunaLog.bodies + laid
	var here := {}
	for body: Dictionary in all:
		if body["land"] != "" and not (v and FaunaData.LANDS[body["land"]]["map"] == Game.map):
			continue
		var at := Vector3(body["x"], floor_y(body["x"], body["z"]), body["z"])
		if _dist(at) < 70.0:
			here[int(body["id"])] = body
			if not dead.has(int(body["id"])) and dead.size() < int(FaunaData.limits()["bodies"]):
				var b := Beast.new()
				b.fauna = self
				b.kind = body["kind"]
				b.pale = body["white"]
				b.entry = {"id": body["id"], "hp": 0.0}
				b.position = at
				add_child(b)
				b.yaw = body["yaw"]
				b.lay(float(body["side"]))
				b.set_meta("corpo", body)
				dead[int(body["id"])] = b
	for id: int in dead.keys():
		var b: Beast = dead[id]
		if not here.has(id) and (not in_view(b.global_position) or b.state_t > 60.0):
			b.queue_free()
			dead.erase(id)
		elif not here.has(id):
			b.state_t += SURVEY


func _near_body() -> Beast:
	var best: Beast = null
	var low := INF
	for b: Beast in dead.values():
		var body: Dictionary = b.get_meta("corpo")
		var d := b.global_position.distance_to(player.global_position)
		if not (body["loot"] as Dictionary).is_empty() and d < HAND + float(b.data["r"]) and d < low:
			low = d
			best = b
	return best


func _collect(b: Beast) -> void:
	var body: Dictionary = b.get_meta("corpo")
	if body.has("held"):
		return
	if not (body["loot"] as Dictionary).keys().any(func(id: String) -> bool: return int(Purse.goods.get(id, 0)) < FaunaData.STACK):
		game.sound.sfx.ui("ui_deny")
		tell("A bolsa está cheia disso. Venda no mercado e volte: o corpo ainda fica aqui %s." % _stay(body), 6.0)
		return
	if not player.pick_up(b.global_position, true, func() -> void: pass, func() -> Node3D: return _take(body)):
		return


## A mao encostou: so aqui muda de dono, uma vez.
func _take(body: Dictionary) -> Node3D:
	var res := FaunaLog.collect(body)
	if (res[1] as Dictionary).is_empty():
		laid.erase(body)
	if (res[0] as Dictionary).is_empty():
		return null
	game.sound.sfx.at("cloth", player.global_position)
	var line := "Recolhido: %s." % listed(res[0])
	if not (res[1] as Dictionary).is_empty():
		line += "\nNão coube: %s. O corpo fica aqui %s." % [listed(res[1]), _stay(body)]
	tell(line, 5.0)
	return null


func _stay(body: Dictionary) -> String:
	var n := int(body["until"]) - FaunaLog.w
	return "por mais um dia" if n >= 4 else ("por mais meio dia" if n >= 2 else "por pouco tempo")


static func listed(d: Dictionary) -> String:
	var out := PackedStringArray()
	for id: String in d:
		var n: int = d[id]
		var it: Dictionary = Goods.ITEMS[id]
		out.append("%d %s" % [n, String(it["name"] if n == 1 else it["many"]).to_lower()])
	return ", ".join(out)


# ------------------------------------------------------------------ pistas

## Ate tres marcas entre a trilha e o bicho; a primeira, na beira do caminho.
func _leave_signs(d: Dictionary, b: Beast) -> void:
	var list := []
	d["signs"] = list
	var path: Array = FaunaData.LANDS[land]["path"]
	var start := Vector2.INF
	var me := Vector2(player.global_position.x, player.global_position.z)
	for i in path.size() - 1:
		var q := Geometry2D.get_closest_point_to_segment(me, path[i], path[i + 1])
		if start == Vector2.INF or q.distance_to(me) < start.distance_to(me):
			start = q
	var to := Vector2(b.global_position.x, b.global_position.z)
	if start.distance_to(to) > 70.0:
		start = me.lerp(to, 0.2)
	var rng := RandomNumberGenerator.new()
	rng.seed = int(b.entry["id"]) * 31
	var most: int = int(FaunaData.limits()["signs"]) - 1  # sobra uma para a fuga
	for i in most:
		var q := start.lerp(to, [0.08, 0.5, 0.75][i]) + Vector2(rng.randf_range(-2, 2), rng.randf_range(-2, 2))
		var c := _nav().nearest(Vector3(q.x, 0, q.y))
		if open_at(Vector3(c.x, 0, c.y), b.global_position):
			list.append({"x": float(c.x), "z": float(c.y), "a": atan2(to.x - c.x, to.y - c.y), "k": b.kind})


func _show_signs(d: Dictionary) -> void:
	var list: Array = d.get("signs", [])
	while signs.size() < list.size():
		var s: Dictionary = list[signs.size()]
		var n := _print(s["k"], Vector3(s["x"], floor_y(s["x"], s["z"]), s["z"]), float(s["a"]))
		n.set_meta("pista", s)
		add_child(n)
		signs.append(n)
		if not FaunaLog.told.has("pista"):
			FaunaLog.told["pista"] = true
			tell("Marcas no chão, por perto. Chegue junto e toque na mão para examinar.", 7.0)


## Marcas de verdade no chao: uma fileira de pegadas, penas, terra revolvida.
func _print(who: String, at: Vector3, a: float) -> Node3D:
	var root := Node3D.new()
	root.position = at
	var rng := RandomNumberGenerator.new()
	rng.seed = hash(at)
	var tex: String = FaunaData.SIGNS[who][0]
	# [quantas, tamanho, passo, afastamento do eixo]
	var how: Array = {"lebre": [4, 0.5, 0.95, 0.0], "perdiz": [8, 0.27, 0.0, 0.55], "corco": [7, 0.25, 0.55, 0.11], "raposa": [8, 0.2, 0.42, 0.02], "javali": [3, 1.0, 0.8, 0.25],
		"lobo": [7, 0.29, 0.62, 0.1], "ursa": [6, 0.44, 0.75, 0.22], "lince": [7, 0.26, 0.6, 0.09], "vibora": [3, 0.8, 0.62, 0.0]}[who]
	if not _quads.has(tex):
		var q := PlaneMesh.new()
		q.size = Vector2.ONE
		var m := StandardMaterial3D.new()
		m.albedo_texture = load(SIGN_DIR + tex + ".png")
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		m.roughness = 1.0
		m.metallic_specular = 0.1
		m.render_priority = 1
		q.material = m
		_quads[tex] = q
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = _quads[tex]
	mm.instance_count = how[0]
	var fwd := Vector3(sin(a), 0, cos(a))
	var side := Vector3(cos(a), 0, -sin(a))
	for i in int(how[0]):
		var p := fwd * (i - (int(how[0]) - 1) * 0.5) * float(how[2]) + side * float(how[3]) * (1.0 if i % 2 else -1.0)
		var turn := a + rng.randf_range(-0.12, 0.12)
		if how[2] == 0.0:
			p = Vector3(rng.randf_range(-1, 1), 0, rng.randf_range(-1, 1)) * float(how[3])
			turn = rng.randf() * TAU
		var x := at.x + p.x
		var z := at.z + p.z
		var y := floor_y(x, z)
		var up := Vector3(floor_y(x - 0.25, z) - floor_y(x + 0.25, z), 0.5, floor_y(x, z - 0.25) - floor_y(x, z + 0.25)).normalized()
		var s: float = float(how[1]) * rng.randf_range(0.92, 1.1)
		var bz := (Vector3(sin(turn), 0, cos(turn)) - up * up.dot(Vector3(sin(turn), 0, cos(turn)))).normalized()
		mm.set_instance_transform(i, Transform3D(Basis(up.cross(bz), up, bz) * Basis.from_scale(Vector3(s, 1, s)), Vector3(p.x, y - at.y + 0.025, p.z)))
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.visibility_range_end = 34.0
	root.add_child(mi)
	return root


func read_sign(s: Dictionary) -> String:
	var who: Beast = null
	for b in beasts:
		if b.kind == s["k"]:
			who = b
	var name_: String = FaunaData.SPECIES[s["k"]]["name"]
	var what: String = FaunaData.SIGNS[s["k"]][1]
	if who == null:
		return "%s: %s. Rastro antigo: já se foi." % [name_, what]
	var from := Vector2(s["x"], s["z"])
	var to := Vector2(who.global_position.x, who.global_position.z) - from
	return "%s: %s. Rastro fresco em direção %s." % [name_, what, toward(from, to)]


## "aos pinheiros": o que ha de conhecido naquele rumo.
func toward(from: Vector2, dir: Vector2) -> String:
	var best := ""
	var top := -INF
	for w: Array in FaunaData.LANDS[land]["way"] if land != "" else [["o campo", Vector2.ZERO]]:
		var al := ((w[1] as Vector2) - from).normalized().dot(dir.normalized())
		if al > top:
			top = al
			best = w[0]
	if best.begins_with("os "):
		return "a" + best
	if best.begins_with("o "):
		return "a" + best
	return "à" + best.substr(1)


# ------------------------------------------------------------------ a mao

func _hand() -> void:
	if v == null:
		game.near_act = Callable()
	var label := ""
	if not game.near_act.is_valid() and player.state == Player.State.MOVE and player.is_on_floor():
		var b := _near_body()
		if b:
			game.near_act = _collect.bind(b)
			label = "Recolher"
		else:
			for s in signs:
				if _dist(s.global_position) < HAND and not hostile_near():
					game.near_act = _examine.bind(s)
					label = "Examinar"
					break
	if label != _label:
		_label = label
		game.controls.use_label = label
		game.controls.queue_redraw()


func _examine(s: Node3D) -> void:
	player.pick_up(s.global_position, true, func() -> void: pass, func() -> Node3D:
		if is_instance_valid(s):
			tell(read_sign(s.get_meta("pista")), 6.0)
			game.sound.sfx.at("passo_grama", s.global_position, -4.0)
		return null)


func tell(text: String, seconds: float) -> void:
	game.help.text = text
	game.help.modulate.a = 1.0
	game.help_time = seconds


## Olhou com calma para um bicho: vai para o caderno. O branco pede 2 s no meio da tela.
func _watch(delta: float) -> void:
	var cam := get_viewport().get_camera_3d()
	if cam == null or beasts.is_empty():
		return
	var b := beasts[0]
	var known: bool = FaunaLog.book.has(b.kind) and (land == "" or land in FaunaLog.book[b.kind]["lands"] and FaunaLog.w % 4 in FaunaLog.book[b.kind]["times"]) and (not b.pale or FaunaLog.book[b.kind]["white"])
	if known:
		return
	var at := b.global_position + Vector3.UP * 0.4
	var dir := (at - cam.global_position).normalized()
	var facing := dir.dot(-cam.global_basis.z)
	var ok := facing > (0.97 if b.pale else 0.85) and _dist(at) < (45.0 if b.pale else 30.0)
	if ok:
		ok = sees(cam.global_position + dir * 4.0, at)
	_stare[b] = float(_stare.get(b, 0.0)) + delta if ok else 0.0
	if _stare[b] > (2.0 if b.pale else 1.2):
		if FaunaLog.saw(b.kind, land, b.pale):
			game.sound.sfx.ui("ui_accept", -6.0)
			tell("Anotado no caderno de caça.", 3.0)
		_stare[b] = 0.0


# ------------------------------------------------------------------ mira livre

func _aim_step() -> void:
	var on := player.state == Player.State.AIM and not is_instance_valid(player.lock_target)
	game.rig.shoulder = on
	if _reticle.visible != on:
		_reticle.visible = on
	game.controls.aiming = player.state == Player.State.AIM
	if game.controls.sneaking != player.sneaking:
		game.controls.sneaking = player.sneaking
		game.controls.queue_redraw()


## O ponto do mundo no centro da tela (num bicho, se ele estiver no caminho).
func sight_point() -> Vector3:
	var cam := game.rig.cam
	var mid := cam.get_viewport().get_visible_rect().size * 0.5
	var from := cam.project_ray_origin(mid)
	var dir := cam.project_ray_normal(mid)
	from += dir * maxf((player.global_position + Vector3.UP * 1.3 - from).dot(dir) + 0.6, 0.0)
	var far := from + dir * 70.0
	var hit := get_world_3d().direct_space_state.intersect_ray(_ray(from, far))
	if not hit.is_empty():
		far = hit["position"]
	for b in beasts:
		var p := Geometry3D.get_closest_point_to_segment(b.bullseye(), from, far)
		if p.distance_to(b.bullseye()) < 0.55 * maxf(b.size, 1.0) + float(b.data["r"]):
			return p
	return far


# ------------------------------------------------------------------ sons

func _play(id: String, at: Vector3, db := 0.0, pitch := 1.0) -> void:
	if Sfx.SOUNDS.has(id):
		game.sound.sfx.at(id, at, db, pitch)


func voice(b: Beast) -> void:
	_play("fauna_" + b.kind, b.global_position + Vector3.UP * 0.4, 0.0, 2.0 - b.size)
	if _dist(b.global_position) < 34.0:
		_say(b.kind, b.global_position)


func sound(b: Beast, id: String) -> void:
	match id:
		"asas":
			_play("fauna_asas", b.global_position)
			_say("perdiz", b.global_position)
		"investida":
			_play("cloth", b.global_position, 0.0, 0.8)


func hoof(b: Beast, at: Vector3) -> void:
	if b.speed > 3.0 and b.kind != "perdiz" and _dist(at) < 24.0:
		_play("passo_grama" if b.kind != "ursa" else "body", at, {"ursa": -3.0, "javali": 1.0, "corco": 0.0}.get(b.kind, -6.0), {"ursa": 0.8, "javali": 0.8, "corco": 1.1}.get(b.kind, 1.3))


## Legenda do som, com o lado de onde vem.
func _say(id: String, at: Vector3) -> void:
	if not captions:
		return
	var cam := get_viewport().get_camera_3d()
	if cam == null:
		return
	var d := cam.global_transform.affine_inverse() * at
	var side := "atrás" if d.z > absf(d.x) else ("à esquerda" if d.x < -absf(d.z) * 0.35 else ("à direita" if d.x > absf(d.z) * 0.35 else "à frente"))
	_caption.text = "%s %s" % [FaunaData.CAPTIONS[id], side]
	_caption_t = 3.0


static func load_options() -> void:
	var c := ConfigFile.new()
	if c.load("user://fauna.cfg") == OK:
		captions = bool(c.get_value("mata", "legendas", true))


static func save_options() -> void:
	var c := ConfigFile.new()
	c.set_value("mata", "legendas", captions)
	c.save("user://fauna.cfg")
