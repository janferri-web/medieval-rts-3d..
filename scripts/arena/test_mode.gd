extends "res://scripts/arena/arena.gd"
## Modo Teste (tela inicial > Modo Teste): dojo grande para experimentar a luta
## contra cada personagem e o parkour. O botao "Testes" abre o painel.

const Hall := preload("res://scripts/arena/hall.gd")
const FIGHT_AT := Vector3(0, 0, -4.0)
const FOE_AT := Vector3(0, 0, 3.0)
const COURSE_AT := Vector3(0, 0, 9.8)
const POOL_AT := Vector3(0, 0, 40.2)

## Pista: tres trilhas lado a lado. [nome, x, z, largura, altura, fundura, so_a_laje]
const TRACK := [
	["muro_baixo", -5.5, 13.0, 3.4, 0.9, 0.4, false],
	["muro_baixo_2", -5.5, 17.0, 3.4, 0.9, 0.4, false],
	["muro_2m", -5.5, 21.5, 3.4, 2.2, 2.0, false],
	["muro_3m", -5.5, 28.0, 3.4, 3.4, 2.0, false],
	["salto_a", 0.0, 12.0, 3.0, 2.2, 3.0, false],
	["salto_b", 0.0, 19.0, 3.0, 2.2, 3.0, false],
	["salto_c", 0.0, 27.0, 3.0, 2.2, 3.0, false],
	["laje", 5.5, 13.0, 3.0, 3.2, 2.0, true],
	["degrau", 5.5, 20.0, 3.4, 2.4, 2.0, false],
	["torre", 5.5, 22.0, 3.4, 4.8, 2.0, false],
	["torre_alta", 5.5, 24.0, 3.4, 7.2, 2.0, false],
	["beirada_longa", 0.0, 33.0, 13.0, 3.2, 2.0, true],
	["degrau_agua", 7.7, 46.0, 2.2, 1.6, 2.0, false],  # para saltar na piscina
	["trampolim", 7.7, 48.0, 2.2, 3.2, 2.5, false],
]

var panel: Control
var foes: Array[String] = []  # quem esta na luta (volta se o jogador cair)
var foe_fights := true
var many := false
var endless := false  # vida infinita


func _build_world() -> void:
	add_child(Hall.new())


func _ready() -> void:
	mode = "teste"
	super()
	Enemy.hall = Rect2(-8.0, -8.0, 16.0, 16.0)
	player.auto_refill = true
	player.water = func(p: Vector3) -> float: return Hall.water_at(p, player.state == Player.State.SWIM)
	player.refill()
	player.fishing = SpearFishing.start(player)
	player.fishing.sounded.connect(func(id: String, at: Vector3, db: float, pitch: float): sound.sfx.at(id, at, db, pitch))
	player.fishing.speared.connect(func(_f): _center("Pegou! Suba para guardar", 1.4))
	player.fishing.landed.connect(func(what: String, _n: int, heal: float):
		_center("%s!  +%d de vida" % [what, int(heal)], 2.0))
	player.fishing.fighting.connect(func(): _center("Ele é forte! Aperte Quadrado várias vezes!", 1.8))
	player.fishing.broke_free.connect(func(): _center("Escapou da lança...", 1.6))
	player.fishing.lost.connect(func(): _center("Sem fôlego: o peixe escapou", 1.8))
	for s: Array in [["carpa", 5, -2.8], ["ayu", 7, -1.9], ["namazu", 1, -4.0], ["dourada", 1, -3.6]]:
		var school := FishSchool.new()
		school.kind = s[0]
		school.count = s[1]
		school.player = player
		school.inside = Hall.fish_floor if s[0] == "namazu" else Hall.fish_room
		school.position = Vector3(randf_range(-4, 4), s[2], randf_range(50, 53))
		add_child(school)
	course = ParkourCourse.new()
	add_child(course)
	course.build(TRACK)
	for id: String in course.spots:
		var s: Dictionary = course.spots[id]
		var l := Label3D.new()
		l.text = ("%.1f m" % s["top"]).replace(".", ",")
		l.font_size = 72
		l.pixel_size = 0.004
		l.modulate = Color(1.0, 0.9, 0.7)
		l.position = s["front"] + Vector3(0, minf(s["top"] * 0.6, 1.7), -0.03)
		l.rotation.y = PI  # de frente para quem chega
		if id in ["laje", "beirada_longa"]:
			l.position.y = s["top"] - 0.15
			l.font_size = 40
		course.add_child(l)
	var open := _button("Testes", 24, _toggle_panel)
	open.name = "Testes"
	open.anchor_left = 1.0
	open.anchor_right = 1.0
	open.offset_left = -396 - controls._safe_right
	open.offset_right = -216 - controls._safe_right
	open.offset_top = 18
	open.offset_bottom = 78
	hud.add_child(open)
	hud.move_child(open, inv_panel.get_index())  # por baixo do inventario
	# daqui nao se viaja pelos mapas: isso e na tela inicial
	for id in ["TrocarMapa", "VerAnimacoes"]:
		var b := inv_panel.find_child(id, true, false)
		if b:
			b.visible = false
	help.text = "Dojo de teste. Toque em TESTES para escolher o adversário ou ir para o parkour."
	_go(FIGHT_AT)
	_build_panel()


func _process(delta: float) -> void:
	super(delta)
	if endless and not player.is_dead():
		player._set_hp(Player.MAX_HP)
	var boss: Enemy = null
	for e in enemies:
		if is_instance_valid(e) and not e.is_dead() and e.data.get("boss", false):
			boss = e
	boss_box.visible = boss != null
	if boss:
		boss_fill.size.x = 520.0 * boss.hp / boss.max_hp
	if respawn_time > 0.0:
		respawn_time -= delta
		if respawn_time <= 0.0:
			player.revive()
			var again := foes.duplicate()
			clear_foes()
			_go(FIGHT_AT if not again.is_empty() else COURSE_AT)
			for style in again:
				_add_foe(style)


func _wet(c: Vector3) -> bool:
	return c.y < Hall.LEVEL and Hall.POOL.has_point(Vector2(c.x, c.z))


func _go(at: Vector3) -> void:
	player.global_position = at + Vector3.UP * 0.05
	player.velocity = Vector3.ZERO
	player.fall_top = player.global_position.y
	player._enter(Player.State.MOVE)  # tambem sai da agua
	player.loco_anim = ""
	player.facing = 0.0
	rig.yaw = PI
	rig.follow = player.global_position


func clear_foes() -> void:
	for e in enemies:
		if is_instance_valid(e):
			targets.erase(e)
			e.queue_free()
	enemies.clear()
	foes.clear()
	for g in ["poder_aranha", "projetil_inimigo"]:
		for n in get_tree().get_nodes_in_group(g):
			n.queue_free()


## Escolheu um adversario no painel.
func fight(style: String) -> void:
	if not many:
		clear_foes()
	if player.is_dead() or player.global_position.z > 8.0 or enemies.is_empty():
		respawn_time = -1.0
		player.revive()
		_go(FIGHT_AT)
	_add_foe(style)
	_center(Enemy.STYLES[style]["name"], 1.6)


func _add_foe(style: String) -> void:
	foes.append(style)
	var side := [0.0, -2.5, 2.5, -5.0, 5.0][(foes.size() - 1) % 5] as float
	var e := spawn_enemy(style, FOE_AT + Vector3(side, 0.05, 0))
	if not foe_fights:
		e.data = e.data.duplicate()
		e.data["attacks"] = []
		e.data["ghost"] = false
		e.block_chance = 0.0
		e.dodge_chance = 0.0


func go_parkour() -> void:
	clear_foes()
	respawn_time = -1.0
	player.revive()
	_go(COURSE_AT)
	help.text = "X: pular   X duas vezes: mais alto   Segurar X e soltar: mais alto ainda\nBola na hora de cair: rolar e se machucar menos"
	help_time = 9.0


func go_pool() -> void:
	clear_foes()
	respawn_time = -1.0
	player.revive()
	_go(POOL_AT)
	help.text = "Desça a rampa para nadar.   Segurar Bola: mergulhar   Segurar X: subir\nMergulhado, segure Quadrado para mirar no peixe e solte para a estocada. Chegue devagar:\no arco vermelho mostra o quanto ele desconfia"
	help_time = 14.0


# ------------------------------------------------------------------ painel

func _button(text: String, px: int, todo: Callable, how := "fino") -> Button:
	var b := Button.new()
	b.text = text
	b.custom_minimum_size = Vector2(0, 62)
	b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	Inventory.dress(b, Inventory.font("forte"), px, how)
	b.pressed.connect(todo)
	return b


func _build_panel() -> void:
	panel = ColorRect.new()
	(panel as ColorRect).color = Color(0.01, 0.015, 0.035, 0.9)
	panel.name = "PainelTeste"
	panel.set_anchors_preset(Control.PRESET_FULL_RECT)
	panel.process_mode = Node.PROCESS_MODE_ALWAYS
	panel.visible = false
	hud.add_child(panel)
	var box := VBoxContainer.new()
	box.set_anchors_preset(Control.PRESET_FULL_RECT)
	box.offset_left = 60 + controls._safe_left
	box.offset_right = -60 - controls._safe_right
	box.offset_top = 24
	box.offset_bottom = -24
	box.add_theme_constant_override("separation", 12)
	panel.add_child(box)
	box.add_child(_title("Lutar contra"))
	var grid := GridContainer.new()
	grid.columns = 4
	grid.add_theme_constant_override("h_separation", 12)
	grid.add_theme_constant_override("v_separation", 12)
	box.add_child(grid)
	for style: String in Enemy.STYLES:
		if Enemy.STYLES[style].has("hidden"):
			continue
		var b := _button(Enemy.STYLES[style]["name"], 20, func():
			_toggle_panel()
			fight(style))
		b.name = "Luta_" + style
		b.clip_text = true
		grid.add_child(b)
	box.add_child(_title("Ajustes do teste"))
	var opts := _row(box)
	_option(opts, "Inimigo ataca", foe_fights, func(on: bool): foe_fights = on)
	_option(opts, "Juntar vários", many, func(on: bool): many = on)
	_option(opts, "Vida infinita", endless, func(on: bool): endless = on)
	box.add_child(_title("Ir para"))
	var go := _row(box)
	var places := {"Parkour": go_parkour, "Piscina": go_pool, "Área de luta": func(): _go(FIGHT_AT), "Tirar inimigos": clear_foes}
	for t: String in places:
		var b := _button(t, 21, func():
			_toggle_panel()
			places[t].call())
		b.name = "Ir_" + {"Área de luta": "AreaDeLuta", "Tirar inimigos": "Tirar"}.get(t, t)
		go.add_child(b)
	go.add_child(_button("Tela inicial", 22, func():
		get_tree().paused = false
		get_tree().change_scene_to_file("res://scenes/inicio.tscn")))
	go.add_child(_button("Fechar", 22, _toggle_panel, "cheio"))


func _title(text: String) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_override("font", Inventory.font("titulo"))
	l.add_theme_font_size_override("font_size", 28)
	l.add_theme_color_override("font_color", Inventory.PAPER)
	return l


func _row(box: Container) -> HBoxContainer:
	var r := HBoxContainer.new()
	r.add_theme_constant_override("separation", 12)
	box.add_child(r)
	return r


func _option(row: Container, text: String, on: bool, change: Callable) -> void:
	var b := _button("", 22, func(): pass)
	b.name = "Opcao_" + text.validate_node_name().replace(" ", "")
	b.toggle_mode = true
	b.button_pressed = on
	b.text = "%s:  %s" % [text, "sim" if on else "não"]
	b.toggled.connect(func(v: bool):
		b.text = "%s:  %s" % [text, "sim" if v else "não"]
		change.call(v)
		sound.sfx.ui("ui_accept"))
	row.add_child(b)


func _toggle_panel() -> void:
	var on := not panel.visible
	panel.visible = on
	get_tree().paused = on
	help_time = 0.0
	help.modulate.a = 0.0
	sound.sfx.ui("ui_accept" if on else "ui_back")
