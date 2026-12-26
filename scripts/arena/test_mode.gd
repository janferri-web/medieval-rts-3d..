extends "res://scripts/arena/arena.gd"
## Modo Teste (tela inicial > Modo Teste): dojo grande para experimentar a luta
## contra cada personagem e o parkour. O botao "Testes" abre o painel.

const Hall := preload("res://scripts/arena/hall.gd")
const Field := preload("res://scripts/arena/horse_field.gd")
const Mato := preload("res://scripts/arena/archery_target.gd")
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
var main_box: Control
var herd_box: Control
var wild_box: Control
var pair := false  # animal em par
var foes: Array[String] = []  # quem esta na luta (volta se o jogador cair)
var foe_fights := true
var many := false
var endless := false  # vida infinita
var hall: Node3D
var field: Field  # campo dos cavalos (feito na primeira visita)
var herd: Array[Horse] = []
var hall_env: Environment
var marks: Array[Node3D] = []  # bonecos e alvos do campo


func _build_world() -> void:
	hall = Hall.new()
	add_child(hall)


func _ready() -> void:
	mode = "teste"
	super()
	Enemy.hall = Rect2(-8.0, -8.0, 16.0, 16.0)
	player.auto_refill = true
	player.water = func(p: Vector3) -> float: return Hall.water_at(p, player.state == Player.State.SWIM)
	player.refill()
	start_fishing()
	for s: Array in [["carpa", 5, -2.8], ["ayu", 7, -1.9], ["namazu", 1, -4.0], ["dourada", 1, -3.6], ["tucunare", 3, -2.4], ["jau", 1, -4.0]]:
		var school := FishSchool.new()
		school.kind = s[0]
		school.count = s[1]
		school.player = player
		school.inside = Hall.fish_floor if FishSchool.SPECIES[s[0]].get("bottom", false) else Hall.fish_room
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
			if in_field():
				go_field()
				for style in again:
					_add_foe(style)
				return
			_go(FIGHT_AT if not again.is_empty() else COURSE_AT)
			for style in again:
				_add_foe(style)


func _wet(c: Vector3) -> bool:
	return c.y < Hall.LEVEL and Hall.POOL.has_point(Vector2(c.x, c.z))


func in_field() -> bool:
	return field != null and field.visible


## Troca o lugar: ceu, luz e o que aparece.
func _scenery(out: bool) -> void:
	if out == in_field():
		return
	var we: WorldEnvironment = hall.find_children("*", "WorldEnvironment", true, false)[0]
	if out:
		if field == null:
			field = Field.new()
			add_child(field)
			hall_env = we.environment
			_field_marks()
			# a forja, de frente para o largo dos cavalos
			add_smithy(Transform3D(Basis(Vector3.UP, PI / 2), Vector3(-18.0, 0.12, -3.0)), field)
		we.environment = field.env
	else:
		we.environment = hall_env
	field.visible = out
	hall.visible = not out
	course.visible = not out
	Enemy.hall = Rect2(Field.AT.x - 90.0, -90.0, 180.0, 180.0) if out else Rect2(-8.0, -8.0, 16.0, 16.0)
	for m in marks:
		if out:
			targets.append(m)
		else:
			targets.erase(m)


## Em volta da pista: bonecos na beira (espada e lanca) e alvos de palha mais longe (arco).
func _field_marks() -> void:
	for i in 20:
		var a := TAU * (i + 0.5) / 20.0
		var bow := i % 2 == 0
		var k := Vector2(sin(a), cos(a))
		var mid := Vector2(k.x * Field.RING.x, k.y * Field.RING.y)
		var out := Vector2(k.x / Field.RING.x, k.y / Field.RING.y).normalized()
		var off := (-9.0 if i % 4 == 0 else 8.0) if bow else (1.45 if i % 4 == 1 else -1.45)
		var q := mid + out * off
		var n: Node3D = Mato.new() if bow else Dummy.new()
		add_child(n)
		n.global_position = field.at(q.x, q.y)
		var face := (mid - q).normalized()
		n.rotation.y = atan2(face.x, face.y)
		marks.append(n)


## Campo dos cavalos: tres esperando na cerca, mais o que foi escolhido.
func go_field(kind := "") -> void:
	clear_foes()
	respawn_time = -1.0
	player.revive()
	_scenery(true)
	var line: Array[String] = ["guerra", "selvagem", "amaldicoado"]
	if kind != "":
		line.erase(kind)
		line = [kind, line[0], line[1]]
	for h in herd:
		h.queue_free()
	herd.clear()
	for i in line.size():
		var x: float = [0.0, -4.6, 4.6][i]
		herd.append(spawn_horse(line[i], field.at(x, 5.6) + Vector3.UP * 0.05, [-0.5, 0.35, -2.7][i]))
	_place(field.at(1.2, 0.5), 0.0)
	_center(HorseKinds.KINDS[line[0]]["name"], 1.8)
	help.text = "Montado:   Setas: trocar espada, lança e arco   Quadrado: atacar\nLança: segure para a carga   Arco: segure para puxar, solte para atirar   X: galope"
	help_time = 11.0


## Todas as roupas prontas no inventario, para provar em movimento.
func gain_clothes() -> void:
	for id: String in Wardrobe.WARES:
		if Wardrobe.ready(id):
			Wardrobe.gain(id)
	_center("Roupas", 1.6)
	help.text = "Todas as roupas prontas estão no inventário.   Vista e teste correndo e lutando"


## Forja: na porta, com moedas para experimentar a loja.
func go_forge() -> void:
	go_field()
	Purse.coins = maxi(Purse.coins, 1000)
	for id: String in player.ammo:  # meia carga, para haver o que comprar
		player.ammo[id] = ceili(player.ammo[id] / 2.0)
	_update_throw_ui()
	_place(smithy.global_transform * Vector3(Smithy.ARCH_X, 0.1, 7.5), PI * 1.5)
	_center("Forja", 1.6)
	help.text = "Entre e chegue perto da bigorna.   Mão: falar com o ferreiro\nInimigos derrubam moedas. Os peixes da piscina também se vendem aqui."
	help_time = 9.0


func _go(at: Vector3) -> void:
	_scenery(false)
	_place(at, 0.0)


func _place(at: Vector3, yaw: float) -> void:
	player.global_position = at + Vector3.UP * 0.05
	player.velocity = Vector3.ZERO
	player.fall_top = player.global_position.y
	player._enter(Player.State.MOVE)  # tambem sai da agua
	player.loco_anim = ""
	player.facing = yaw
	rig.yaw = yaw + PI
	rig.follow = player.global_position


func clear_foes() -> void:
	if fauna:
		fauna.clear_out()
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
	if in_field():  # no campo, o inimigo vem ate ele
		if player.is_dead():
			respawn_time = -1.0
			player.revive()
		_add_foe(style)
		_center(Enemy.STYLES[style]["name"], 1.6)
		return
	if player.is_dead() or player.global_position.z > 8.0 or enemies.is_empty():
		respawn_time = -1.0
		player.revive()
		_go(FIGHT_AT)
	_add_foe(style)
	_center(Enemy.STYLES[style]["name"], 1.6)


func _add_foe(style: String) -> void:
	foes.append(style)
	var side := [0.0, -2.5, 2.5, -5.0, 5.0][(foes.size() - 1) % 5] as float
	var at := FOE_AT + Vector3(side, 0.05, 0)
	if in_field():
		var f := player.forward()
		var q := player.global_position - field.global_position + f * 13.0 + Vector3(f.z, 0, -f.x) * side
		q.x = clampf(q.x, -85.0, 85.0)
		q.z = clampf(q.z, -85.0, 85.0)
		at = field.at(q.x, q.z) + Vector3.UP * 0.1
	var e := spawn_enemy(style, at)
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
	help.text = "Desça a rampa para nadar.   Segurar Bola: mergulhar   Segurar X: subir\nSegure Quadrado para mirar: o peixe brilha. Solte e o samurai avança e crava"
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
	var places := {"Parkour": go_parkour, "Piscina": go_pool, "Cavalos": _toggle_herd, "Animais": _toggle_wild, "Forja": go_forge, "Ganhar roupas": gain_clothes, "Área de luta": func(): _go(FIGHT_AT), "Tirar inimigos": clear_foes}
	for t: String in places:
		var b := _button(t, 20, func():
			if t not in ["Cavalos", "Animais"]:
				_toggle_panel()
			places[t].call())
		b.name = "Ir_" + {"Área de luta": "AreaDeLuta", "Tirar inimigos": "Tirar"}.get(t, t)
		go.add_child(b)
	go.add_child(_button("Tela inicial", 22, func():
		get_tree().paused = false
		get_tree().change_scene_to_file("res://scenes/inicio.tscn")))
	go.add_child(_button("Fechar", 22, _toggle_panel, "cheio"))
	main_box = box
	_build_herd()
	_build_wild()


## Segunda pagina do painel: escolher o cavalo.
func _build_herd() -> void:
	herd_box = VBoxContainer.new()
	herd_box.set_anchors_preset(Control.PRESET_FULL_RECT)
	herd_box.offset_left = main_box.offset_left
	herd_box.offset_right = main_box.offset_right
	herd_box.offset_top = 24
	herd_box.offset_bottom = -24
	herd_box.add_theme_constant_override("separation", 14)
	herd_box.visible = false
	panel.add_child(herd_box)
	herd_box.add_child(_title("Escolha o cavalo"))
	var grid := GridContainer.new()
	grid.columns = 3
	grid.add_theme_constant_override("h_separation", 12)
	grid.add_theme_constant_override("v_separation", 12)
	herd_box.add_child(grid)
	for kind: String in HorseKinds.KINDS:
		var b := _button(HorseKinds.KINDS[kind]["name"], 21, func():
			_toggle_panel()
			go_field(kind))
		b.name = "Cavalo_" + kind
		grid.add_child(b)
	var row := _row(herd_box)
	row.add_child(_button("Voltar", 22, _toggle_herd))
	row.add_child(_button("Fechar", 22, _toggle_panel, "cheio"))


func _toggle_herd() -> void:
	herd_box.visible = not herd_box.visible
	main_box.visible = not herd_box.visible


## Terceira pagina: escolher o animal (no jogo, o javali e a ursa ainda esperam o mapa deles).
func _build_wild() -> void:
	wild_box = VBoxContainer.new()
	wild_box.set_anchors_preset(Control.PRESET_FULL_RECT)
	wild_box.offset_left = main_box.offset_left
	wild_box.offset_right = main_box.offset_right
	wild_box.offset_top = 24
	wild_box.offset_bottom = -24
	wild_box.add_theme_constant_override("separation", 14)
	wild_box.visible = false
	panel.add_child(wild_box)
	wild_box.add_child(_title("Escolha o animal"))
	var grid := GridContainer.new()
	grid.columns = 5
	grid.add_theme_constant_override("h_separation", 12)
	grid.add_theme_constant_override("v_separation", 12)
	wild_box.add_child(grid)
	for kind: String in FaunaData.SPECIES.keys() + ["corco_branco"]:
		var b := _button("Corço branco" if kind == "corco_branco" else FaunaData.SPECIES[kind]["name"], 20, func():
			_toggle_panel()
			go_wild(kind))
		b.name = "Animal_" + kind
		b.icon = load("res://assets/ui/fauna/%s.png" % kind)
		b.expand_icon = true
		b.icon_alignment = HORIZONTAL_ALIGNMENT_CENTER
		b.vertical_icon_alignment = VERTICAL_ALIGNMENT_TOP
		b.custom_minimum_size = Vector2(215, 170)
		grid.add_child(b)
	var row := _row(wild_box)
	_option(row, "Em par", pair, func(on: bool): pair = on)
	row.add_child(_button("Voltar", 22, _toggle_wild))
	row.add_child(_button("Fechar", 22, _toggle_panel, "cheio"))


func _toggle_wild() -> void:
	wild_box.visible = not wild_box.visible
	main_box.visible = not wild_box.visible


## Campo aberto com um animal pastando ao longe.
func go_wild(kind: String) -> void:
	go_field()
	if fauna == null:
		fauna = Fauna.new()
		fauna.setup(self)
		fauna.bounds = Rect2(Field.AT.x - 80.0, Field.AT.z - 80.0, 160.0, 160.0)
		fauna.height = func(x: float, z: float) -> float: return field.at(x - field.position.x, z - field.position.z).y
		add_child(fauna)
	Arms.arrows = Arms.ARROWS_MAX
	_update_throw_ui()
	_place(field.at(0, -16), PI)
	var who := kind.replace("_branco", "")
	var far := -18.0 if who in FaunaData.TERRITORIAL else -32.0
	for i in 2 if pair else 1:
		FaunaLog.next_id += 1
		var b := fauna.spawn(who, field.at(3.0 + i * 4.0, -16.0 + far), {"id": FaunaLog.next_id, "hp": float(FaunaData.SPECIES[who]["hp"]), "state": "vivo", "runs": 0}, kind != who)
		b.yaw = PI
	help.text = "%s\nToque na pegada para o passo leve.   Arco: segure o quadrado, mire com o dedo e solte." % FaunaData.SPECIES[who]["habit"]
	help_time = 11.0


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
	if on and herd_box.visible:
		_toggle_herd()
	if on and wild_box.visible:
		_toggle_wild()
	get_tree().paused = on
	help_time = 0.0
	help.modulate.a = 0.0
	sound.sfx.ui("ui_accept" if on else "ui_back")
