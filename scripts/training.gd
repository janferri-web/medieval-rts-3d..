class_name Training
extends Node
## Lutas combinadas na arena: as licoes do mestre e o duelo do desafiante.
## Ninguem morre aqui: o desafiante se rende, e o samurai se levanta.
## O mestre nunca perde. O que vale contra ele e lutar bem: cada acerto, defesa,
## aparo e esquiva soma merito, e o merito da as estrelas (STARS).

signal ended(id: String, stars: int)  # stars 0 = nao venceu (ou nao lutou bem, com o mestre) ou saiu

const MID := Vector2(-60.0, -62.0)
const SPAR := "Acerte, defenda e esquive"
const LIMIT := 13.4  # saiu da arena = desistiu
const BUTTS := [Vector2(-63.6, -69.0), Vector2(-60.0, -69.6), Vector2(-56.4, -69.0)]
const Butt := preload("res://scripts/arena/archery_target.gd")
const LABEL_TIME := 4.0
const STARS := [5.0, 12.0, 18.0]  # merito de cada estrela
const STRIKES := 14.0  # so bater nao passa disto: a terceira pede defesa
const DEFENSE := 7.0  # e so se defender, disto
const HOLD := 75.0  # tempo ate o mestre parar de se conter (s)
const SURE := 10.0  # depois disso a guarda ja nao segura os golpes dele
const LAST := 20.0  # e o proximo que entrar derruba
const END := 32.0  # fugiu ate aqui: ele encerra, mesmo com o samurai de pe

var game: Game
var id := ""  # licao, "luta" ou "duelo"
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
var strikes := 0.0  # merito dos acertos
var defense := 0.0  # merito de defender, aparar e esquivar
var serious_t := 0.0
var over := false  # a luta com o mestre acabou, falta sair
var board: PanelContainer
var line: Label
var keys_box: HBoxContainer
var dots: Label
var medals: Control  # as estrelas da luta com o mestre


func running() -> bool:
	return id != ""


func _ready() -> void:
	name = "Treino"
	var p := game.player
	p.attack_landed.connect(_landed)
	p.hurt.connect(_struck)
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
	strikes = 0.0
	defense = 0.0
	busy = true
	var p := game.player
	before = {"arm": Arms.wielded, "blade": Arms.blade, "bow": Arms.bow, "arrows": Arms.arrows, "pos": p.global_position, "facing": p.facing, "lent": ""}
	var arm := Arms.HANDS
	if what in ["luta", "duelo"]:
		var armed: bool = Arms.is_blade(Arms.wielded)
		arm = Arms.wielded if armed else Arms.HANDS
		steps = [{"do": "spar", "foe": "desafiante" if what == "duelo" else ("mestre_espada" if armed else "mestre"), "say": "Vença o desafiante" if what == "duelo" else SPAR, "keys": ""}]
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
	_put(p, Vector3(MID.x + 1.8, 0, MID.y), -PI / 2)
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
	var q := Vector3(MID.x - 1.8, 0, MID.y)
	q.y = _floor(q)
	foe = game.spawn_enemy(style, q)
	foe.set_drill("hit")
	foe.yielded.connect(_yielded)
	foe.damaged.connect(_hurt_foe)
	if id == "luta":
		foe.max_hp *= 1.0 + 0.05 * minf(Quests.bouts, 10.0)  # ele vai soltando o braco
		foe.hp = foe.max_hp
	elif id == "duelo":
		foe.soft = minf(0.7 + 0.08 * Quests.duel, 1.1)
		foe.max_hp *= 1.0 + 0.1 * minf(Quests.duel, 8.0)
		foe.hp = foe.max_hp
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
	if what == "duelo":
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
	serious_t = 0.0
	over = false
	if at >= steps.size():
		return
	var s: Dictionary = steps[at]
	if foe:
		match String(s["do"]):
			"guard":
				foe.set_drill("guard")
			"spar":
				if with_master():
					foe.soft = _weight()
					foe.teach()
				else:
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
	var stars := 3 if k >= 0.6 else (2 if k >= 0.25 else 1)
	at = steps.size()
	game.sound.sfx.ui("ui_accept")
	line.text = "Você venceu"
	dots.text = ""
	_show_keys("")
	await get_tree().create_timer(1.8, false).timeout
	finish(true, stars)


## Luta com o mestre agora (e nao com o desafiante, nem num passo da licao).
func with_master() -> bool:
	return running() and id != "duelo" and foe != null and at < steps.size() and steps[at]["do"] == "spar"


## Quanto do dano o mestre poe no golpe.
func _weight() -> float:
	return minf(0.6 + 0.04 * Quests.bouts, 0.9) if id == "luta" else 0.6


func stars() -> int:
	var m := minf(strikes, STRIKES) + minf(defense, DEFENSE)
	return STARS.filter(func(s: float) -> bool: return m >= s).size()


func _hurt_foe(_e: Enemy, amount: float) -> void:
	if with_master() and not over:
		_merit(clampf(amount / Enemy.DAMAGE_PER_POWER, 0.0, 2.5), 0.0)


func _struck(kind: String) -> void:
	if kind in ["blocked", "parried"]:
		_did("guard")
	if not with_master() or over:
		return
	if kind == "parried":
		_merit(0.0, 1.5)
	elif kind == "blocked":
		_merit(0.0, 0.5)
	elif kind == "dodged" and game.player.state in [Player.State.DODGE, Player.State.SLIDE]:
		_merit(0.0, 1.0)  # no chao tambem nao apanha, mas isso nao e esquiva


func _merit(hit: float, held: float) -> void:
	var had := stars()
	strikes += hit
	defense += held
	if stars() > had:
		game.sound.sfx.ui("ui_accept")
		_write()


## O mestre se contem ate o samurai mostrar tudo, ou ate a hora passar. Dai em
## diante luta para vencer, e vence.
func _master_step(delta: float) -> void:
	if not foe.serious:
		if stars() >= STARS.size() or foe.hp <= foe.max_hp * Enemy.FLOOR or time > HOLD:
			foe.get_serious()
			line.text = "Agora ele luta a sério"
			_fit()
		return
	serious_t += delta
	if serious_t > SURE:
		foe.sure = true
	if serious_t > LAST:
		foe.soft = 20.0
	if serious_t > END:
		_master_won()


## O mestre venceu, como sempre. Quem lutou bem aprende do mesmo jeito.
func _master_won() -> void:
	over = true
	var n := stars()
	foe.set_drill("fim")
	line.text = "O mestre venceu. " + ["Lute mais", "Lutou bem", "Boa luta", "Grande luta"][n]
	_show_keys("")
	await get_tree().create_timer(2.6, false).timeout
	if not running() or busy:
		return
	if n > 0 or id == "luta":
		finish(n > 0, n)
	else:  # na licao tenta de novo; o merito que ja tem continua valendo
		_heal()
		_open_step()


## O samurai caiu: no duelo acaba; com o mestre, conta como ele lutou.
func _beaten() -> void:
	if not running() or busy or foe == null or over:
		return
	if with_master():
		_master_won()
		return
	foe.set_drill("fim")
	line.text = "Você caiu"
	dots.text = ""
	_show_keys("")
	if id == "duelo":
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
	if with_master() and not over:
		_master_step(delta)
	var d := Vector2(p.global_position.x, p.global_position.z) - MID
	if d.length() > LIMIT or p.is_swimming():
		finish(false)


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
	medals = Control.new()
	medals.mouse_filter = Control.MOUSE_FILTER_IGNORE
	medals.custom_minimum_size = Vector2(34 * STARS.size(), 34)
	medals.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	medals.draw.connect(_draw_medals)
	medals.visible = false
	row.add_child(medals)
	var out := Button.new()
	out.name = "Desistir"
	out.text = "Sair"
	out.custom_minimum_size = Vector2(92, 54)
	out.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	Inventory.dress(out, Inventory.font("forte"), 20)
	out.pressed.connect(finish.bind(false))
	row.add_child(out)
	game.hud.add_child(board)


## Uma estrela por marca de merito: cheia = ganha. Desenhada, porque a letra nao tem o sinal.
func _draw_medals() -> void:
	for i in STARS.size():
		var pts := PackedVector2Array()
		for k in 11:
			pts.append(Vector2(17 + 34 * i, 18) + Vector2.from_angle(-PI / 2 + k * PI / 5) * (14.0 if k % 2 == 0 else 6.0))
		if i < stars():
			medals.draw_colored_polygon(pts.slice(0, 10), Color(1.0, 0.78, 0.42))
		medals.draw_polyline(pts, Color(1.0, 0.78, 0.42, 1.0 if i < stars() else 0.5), 1.5, true)


func _write() -> void:
	if not is_instance_valid(line) or at >= steps.size():
		return
	var s: Dictionary = steps[at]
	line.text = "Agora ele luta a sério" if with_master() and foe.serious else String(s["say"])
	dots.text = "%d/%d" % [count, s["n"]] if s.has("n") else ""
	medals.visible = with_master()
	medals.queue_redraw()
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
	_fit()


## O painel fica sempre no meio, seja qual for o texto.
func _fit() -> void:
	board.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP, Control.PRESET_MODE_MINSIZE)
	board.offset_bottom += 14.0
	board.offset_top = 14.0
