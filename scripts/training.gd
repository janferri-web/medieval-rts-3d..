class_name Training
extends Node
## Lutas combinadas na arena: as licoes do mestre e o duelo do desafiante.
## Ninguem morre aqui: quem chega ao limite se rende, e o samurai se levanta.

signal ended(id: String, stars: int)  # stars 0 = nao venceu ou saiu

const MID := Vector2(-60.0, -62.0)
const LIMIT := 13.4  # saiu da arena = desistiu
const BUTTS := [Vector2(-63.6, -69.0), Vector2(-60.0, -69.6), Vector2(-56.4, -69.0)]
const Butt := preload("res://scripts/arena/archery_target.gd")
const LABEL_TIME := 4.0

var game: Game
var id := ""  # licao, "luta", "duelo" ou "aposta:<quem>" (Duels)
var mid := MID  # centro da luta (cada duelista tem o seu lugar)
var limit := LIMIT
var out_t := 0.0  # s fora da roda, no duelo apostado
var host: Villager
var foe: Enemy
var steps: Array = []
var at := 0
var count := 0
var wait := 0.0
var time := 0.0
var last_label := ""
var label_time := 0.0
var walked := false
var butts: Array[Node3D] = []
var seen := 0  # acertos nos alvos ja contados
var before := {}  # arma, flechas e lugar de antes
var busy := false  # escurecendo
var board: PanelContainer
var line: Label
var keys_box: HBoxContainer
var dots: Label


func running() -> bool:
	return id != ""


func _ready() -> void:
	name = "Treino"
	var p := game.player
	p.attack_landed.connect(_landed)
	p.hurt.connect(func(kind: String): if kind in ["blocked", "parried"]: _did("guard"))
	p.move_started.connect(func(l: String):
		last_label = l
		label_time = LABEL_TIME
		if running() and at < steps.size() and steps[at]["do"] == "use" and l.begins_with(steps[at]["label"]):
			_did("use"))
	p.bow_loosed.connect(func(): walked = p.foot_bow.walking or p.move_input.length() > 0.2)
	p.beaten.connect(_beaten)


# ------------------------------------------------------------------ comeco e fim

func start(what: String, by: Villager) -> void:
	if running():
		return
	id = what
	host = by
	at = 0
	count = 0
	time = 0.0
	wait = 0.0
	busy = true
	var p := game.player
	before = {"arm": Arms.wielded, "blade": Arms.blade, "bow": Arms.bow, "arrows": Arms.arrows, "pos": p.global_position, "facing": p.facing, "lent": ""}
	var arm := Arms.HANDS
	var rival: Dictionary = Duels.ROSTER.get(what.trim_prefix("aposta:"), {}) if what.begins_with("aposta:") else {}
	mid = rival.get("ring", MID)
	limit = rival.get("limit", LIMIT)
	out_t = 0.0
	if not rival.is_empty():
		arm = Arms.wielded if Arms.is_blade(Arms.wielded) else Arms.HANDS
		steps = [{"do": "spar", "foe": what.trim_prefix("aposta:"), "say": "Vença " + String(rival["name"]).get_slice(",", 0), "keys": ""}]
	elif what in ["luta", "duelo"]:
		var armed: bool = Arms.is_blade(Arms.wielded)
		arm = Arms.wielded if armed else Arms.HANDS
		steps = [{"do": "spar", "foe": "desafiante" if what == "duelo" else ("mestre_espada" if armed else "mestre"), "say": "Vença o desafiante" if what == "duelo" else "Lute com o Mestre Genzo", "keys": ""}]
	else:
		var l: Dictionary = Quests.LESSONS[what]
		steps = l["steps"]
		Styles.trying = what
		if l.has("own"):
			arm = Quests.heavy()
		elif l.has("arm"):
			arm = _tool(l["arm"])
	await _dark(1.0)
	if not running():
		return
	p.mercy = true
	p.wield(arm)
	_heal()
	_put(p, Vector3(mid.x + (1.8 if rival.is_empty() else 2.8), 0, mid.y), -PI / 2)
	var style := ""
	for s: Dictionary in steps:
		style = s.get("foe", style)
	if style != "":
		_bring(style)
	else:
		_set_butts()
	game.rig.follow = p.global_position
	game.rig.yaw = p.facing + PI + (0.42 if foe else 0.0)  # de lado: o adversario nao fica escondido
	game.help_time = 0.0
	game.help.modulate.a = 0.0
	_panel()
	_open_step()
	await _dark(0.0)
	busy = false


## Arma emprestada para a licao, se ele nao tem nenhuma do tipo.
func _tool(want: String) -> String:
	if Arms.is_bow(want):
		if Arms.has(Arms.bow) and Arms.is_bow(Arms.bow):
			return Arms.bow
	elif Arms.has(Arms.blade) and Arms.is_blade(Arms.blade) and not Arms.ITEMS[Arms.blade]["kind"] in Arms.HEAVY:
		return Arms.blade
	if not Arms.has(want):
		Arms.owned.append(want)
		before["lent"] = want
	return want


func _put(p: Player, to: Vector3, yaw: float) -> void:
	p.global_position = Vector3(to.x, _floor(to), to.z)
	p.velocity = Vector3.ZERO
	p.facing = yaw
	p.fall_top = p.global_position.y


func _floor(q: Vector3) -> float:
	var y := game.valley.ground(q.x, q.z)
	var r := PhysicsRayQueryParameters3D.create(Vector3(q.x, y + 2.0, q.z), Vector3(q.x, y - 1.0, q.z), 1)
	var hit := game.get_world_3d().direct_space_state.intersect_ray(r)
	return (hit["position"].y if hit else y) + 0.05


func _bring(style: String) -> void:
	var q := Vector3(mid.x - (1.8 if not id.begins_with("aposta:") else 2.8), 0, mid.y)
	q.y = _floor(q)
	foe = game.spawn_enemy(style, q)
	foe.set_drill("hit")
	foe.yielded.connect(_yielded)
	if id == "luta":
		foe.max_hp *= 1.0 + 0.12 * minf(Quests.bouts, 10.0)  # ele vai soltando o braco
		foe.hp = foe.max_hp
		foe.soft = minf(0.45 + 0.06 * Quests.bouts, 0.9)
	elif id == "duelo":
		foe.soft = minf(0.7 + 0.08 * Quests.duel, 1.1)
		foe.max_hp *= 1.0 + 0.1 * minf(Quests.duel, 8.0)
		foe.hp = foe.max_hp
	elif id.begins_with("aposta:"):  # a cada derrota ele volta um pouco mais serio
		var n := minf(Duels.won(id.substr(7)), 6.0)
		foe.soft = 0.85 + 0.05 * n
		foe.max_hp *= 1.0 + 0.08 * n
		foe.hp = foe.max_hp
	else:
		foe.soft = 0.5
	if host:
		host.set_away(true)


func _set_butts() -> void:
	for b: Vector2 in BUTTS:
		var t := Butt.new()
		var q := Vector3(b.x, 0, b.y)
		q.y = _floor(q) - 0.05
		t.position = q
		game.add_child(t)
		butts.append(t)
		game.targets.append(t)
	seen = 0
	_put(game.player, Vector3(MID.x, 0, MID.y + 5.0), PI)


## won = concluiu. Volta tudo ao que era e avisa quem conversa.
func finish(won: bool, stars := 0) -> void:
	if not running() or busy:
		return
	busy = true
	var what := id
	await _dark(1.0)
	var p := game.player
	p.mercy = false
	Styles.trying = ""
	if won and Quests.LESSONS.has(what) and what != "luta":
		Quests.respect -= int(Quests.LESSONS[what]["cost"])
		Styles.learn(what)
		if Styles.ITEMS.has(what):
			Styles.style = what
	if before["lent"] != "":
		Arms.owned.erase(before["lent"])
	Arms.blade = before["blade"]
	Arms.bow = before["bow"]
	Arms.arrows = before["arrows"]
	if not p.wield(before["arm"]):
		p.wield(Arms.HANDS)
	_heal()
	if is_instance_valid(foe):
		if foe is Goro:
			(foe as Goro).calm_waters()
		game.targets.erase(foe)
		game.enemies.erase(foe)
		foe.queue_free()
	foe = null
	for b in butts:
		game.targets.erase(b)
		b.queue_free()
	butts.clear()
	if is_instance_valid(board):
		board.queue_free()
	board = null
	if host:
		host.set_away(false)
	if what == "duelo" or what.begins_with("aposta:"):
		_put(p, before["pos"], before["facing"])
	elif host:
		_put(p, host.global_position + Vector3(1.7, 0, 0), -PI / 2)
	game.rig.follow = p.global_position
	game.rig.yaw = p.facing + PI
	game._update_throw_ui()
	id = ""
	busy = false
	ended.emit(what, stars if won else 0)
	await _dark(0.0)


func _dark(to: float) -> void:
	if game.black == null:
		return
	var tw := create_tween()
	tw.tween_property(game.black, "color:a", to, 0.25)
	await tw.finished


func _heal() -> void:
	var p := game.player
	p.cure()
	p._set_hp(Player.MAX_HP)
	p.essence = Player.ESSENCE_MAX
	p.essence_changed.emit(p.essence, Player.ESSENCE_MAX)


# ------------------------------------------------------------------ passos

func _open_step() -> void:
	count = 0
	wait = 0.0
	time = 0.0
	if at >= steps.size():
		return
	var s: Dictionary = steps[at]
	if foe:
		match String(s["do"]):
			"guard":
				foe.set_drill("guard")
			"spar":
				foe.set_drill("")
				foe.hp = foe.max_hp
				foe.sparring = true
				foe.cooldown = 1.2
			_:
				foe.set_drill("hit")
	_write()


func _landed(t: Node, _power: float) -> void:
	if not running() or t != foe or at >= steps.size():
		return
	var s: Dictionary = steps[at]
	if s["do"] != "hit":
		return
	if s.has("moves") and not game.player.attack_id in s["moves"]:
		return
	if s.has("label") and not (label_time > 0.0 and last_label.begins_with(s["label"])):
		return
	_did("hit")


func _did(kind: String) -> void:
	if not running() or busy or wait > 0.0 or at >= steps.size() or steps[at]["do"] != kind:
		return
	count += 1
	_write()
	if count >= int(steps[at]["n"]):
		_next()


func _next() -> void:
	at += 1
	game.sound.sfx.ui("ui_accept")
	wait = 1.3
	if foe:
		foe.set_drill("hit")
	if is_instance_valid(line):
		line.text = "Muito bem"
		dots.text = ""
		_show_keys("")


func _yielded(_e: Enemy) -> void:
	if not running():
		return
	var k := game.player.hp / Player.MAX_HP
	if foe is Goro:
		(foe as Goro).calm_waters()
	var stars := 3 if k >= 0.6 else (2 if k >= 0.25 else 1)
	at = steps.size()
	game.sound.sfx.ui("ui_accept")
	line.text = "Você venceu"
	dots.text = ""
	_show_keys("")
	await get_tree().create_timer(1.8, false).timeout
	finish(true, stars)


## O samurai caiu: no duelo e no treino acaba; na licao, tenta de novo.
func _beaten() -> void:
	if not running() or busy or foe == null:
		return
	foe.set_drill("fim")
	if foe is Goro:
		(foe as Goro).calm_waters()
	line.text = "Você caiu"
	dots.text = ""
	_show_keys("")
	if id in ["luta", "duelo"] or id.begins_with("aposta:"):
		await get_tree().create_timer(2.4, false).timeout
		finish(false)
		return
	await get_tree().create_timer(2.6, false).timeout
	if running() and not busy:
		_heal()
		_open_step()


func _process(delta: float) -> void:
	if not running() or busy:
		return
	time += delta
	label_time -= delta
	var p := game.player
	if Styles.trying == "vento":
		p.essence = Player.ESSENCE_MAX
		p.cyclone_cd = minf(p.cyclone_cd, 2.0)
	if not butts.is_empty():
		Arms.arrows = maxi(Arms.arrows, 12)
		var n := 0
		for b in butts:
			n += int(b.hits)
		if n > seen:
			seen = n
			if at < steps.size() and (walked or not steps[at].has("walk")):
				_did("shoot")
	if wait > 0.0:
		wait -= delta
		if wait <= 0.0:
			if at >= steps.size():
				finish(true)
			else:
				_heal()
				_open_step()
	var d := Vector2(p.global_position.x, p.global_position.z) - mid
	if id.begins_with("aposta:"):
		if at < steps.size() and p.hp > 1.0:
			_leaving(d.length() > limit, delta)
	elif d.length() > limit or p.is_swimming():
		finish(false)


## Com algo apostado, sair da roda avisa antes: ha 4 s para voltar.
func _leaving(out: bool, delta: float) -> void:
	if game.player.is_swimming():
		finish(false)
	elif out:
		out_t += delta
		line.text = "Volte para a roda: %d" % maxi(ceili(4.0 - out_t), 1)
		if out_t > 4.0:
			finish(false)
	elif out_t > 0.0:
		out_t = 0.0
		line.text = steps[at]["say"]


# ------------------------------------------------------------------ painel

func _panel() -> void:
	board = PanelContainer.new()
	board.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var x := StyleBoxFlat.new()
	x.bg_color = Color(0.015, 0.025, 0.06, 0.72)
	x.border_color = Color(Inventory.ICE, 0.35)
	x.border_width_bottom = 1
	x.set_corner_radius_all(4)
	x.content_margin_left = 26
	x.content_margin_right = 14
	x.content_margin_top = 8
	x.content_margin_bottom = 8
	board.add_theme_stylebox_override("panel", x)
	board.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	board.grow_horizontal = Control.GROW_DIRECTION_BOTH
	board.offset_top = 14
	var row := HBoxContainer.new()
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	row.add_theme_constant_override("separation", 22)
	board.add_child(row)
	var col := VBoxContainer.new()
	col.mouse_filter = Control.MOUSE_FILTER_IGNORE
	col.add_theme_constant_override("separation", 2)
	row.add_child(col)
	line = game.inv_panel.label("", 25, Inventory.PAPER, Inventory.font("forte"))
	col.add_child(line)
	keys_box = HBoxContainer.new()
	keys_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	col.add_child(keys_box)
	dots = game.inv_panel.label("", 30, Color(1.0, 0.78, 0.42), Inventory.font("forte"))
	dots.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	row.add_child(dots)
	var out := Button.new()
	out.name = "Desistir"
	out.text = "Sair"
	out.custom_minimum_size = Vector2(92, 54)
	out.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	Inventory.dress(out, Inventory.font("forte"), 20)
	out.pressed.connect(finish.bind(false))
	row.add_child(out)
	game.hud.add_child(board)


func _write() -> void:
	if not is_instance_valid(line) or at >= steps.size():
		return
	var s: Dictionary = steps[at]
	line.text = s["say"]
	dots.text = "%d/%d" % [count, s["n"]] if s.has("n") else ""
	if count == 0:
		_show_keys(String(s.get("keys", "")))


func _show_keys(what: String) -> void:
	for c in keys_box.get_children():
		keys_box.remove_child(c)
		c.queue_free()
	keys_box.visible = what != ""
	if what != "":
		var k := game.inv_panel.keys_row(what)
		k.mouse_filter = Control.MOUSE_FILTER_IGNORE
		keys_box.add_child(k)
	board.reset_size()
