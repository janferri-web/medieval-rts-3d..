class_name StylePage
extends Control
## Aba "Estilo" do inventario: escolher como lutar entre o que o mestre ja
## ensinou. O samurai, ao lado, vai mostrando os golpes do estilo tocado.

const LIST := ["basico", "boxe", "capoeira", "ninja", "espada", "machado", "arco"]
const SKILL := {
	"espada": {"name": "Espada", "about": "Cortes em sequência, investida e defesa com a lâmina."},
	"machado": {"name": "Machado", "about": "Golpes largos e pesados, para machados, maças e clavas."},
	"arco": {"name": "Arco", "about": "Puxar, mirar e soltar. Quanto mais puxado, mais forte."},
}
## Demonstracao: golpes mostrados em seguida.
const SHOW := {
	"basico": ["rua_1", "rua_2", "rua_3", "rua_chute", "rua_joelho"],
	"boxe": ["boxe_1", "boxe_2", "boxe_3", "boxe_4", "boxe_chuva"],
	"capoeira": ["cap_1", "cap_2", "cap_3", "cap_chapa", "cap_rasteira"],
	"ninja": ["nin_1", "nin_2", "nin_3", "nin_4", "nin_voadora"],
	"espada": ["light1", "light2", "light3", "heavy"],
	"machado": ["mac_1", "mac_2", "mac_3", "mac_baixo", "mac_alto"],
	"arco": [],
}

var inv: Inventory
var picked := "basico"
var buttons := {}
var name_l: Label
var state_l: Label
var about_l: Label
var moves: VBoxContainer
var act: Button
var bow: FootBow
var step := -1
var left := 0.0


func _init(i: Inventory) -> void:
	inv = i
	mouse_filter = Control.MOUSE_FILTER_IGNORE


func _ready() -> void:
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", 7)
	col.mouse_filter = Control.MOUSE_FILTER_IGNORE
	col.set_anchors_and_offsets_preset(Control.PRESET_LEFT_WIDE)
	col.offset_right = 210
	col.offset_top = 4
	add_child(col)
	for id: String in LIST:
		if id == "espada":
			var l := inv.label("Armas", 20, Inventory.DIM, inv.bold)
			l.custom_minimum_size.y = 34
			l.vertical_alignment = VERTICAL_ALIGNMENT_BOTTOM
			col.add_child(l)
		var b := Button.new()
		b.name = "Estilo_" + id
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.custom_minimum_size = Vector2(210, 58)
		b.pressed.connect(func():
			pick(id)
			inv.game.sound.sfx.ui("ui_accept"))
		col.add_child(b)
		buttons[id] = b
	var text := VBoxContainer.new()
	text.mouse_filter = Control.MOUSE_FILTER_IGNORE
	text.add_theme_constant_override("separation", 8)
	text.set_anchors_and_offsets_preset(Control.PRESET_LEFT_WIDE)
	text.offset_left = 250
	text.offset_right = 690
	add_child(text)
	state_l = inv.label("", 21, Inventory.ICE, inv.bold)
	text.add_child(state_l)
	name_l = inv.label("", 44, Inventory.PAPER, inv.title)
	text.add_child(name_l)
	about_l = inv.label("", 22, Color(0.78, 0.84, 0.95))
	about_l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	about_l.custom_minimum_size.y = 58
	text.add_child(about_l)
	act = Button.new()
	act.name = "UsarEstilo"
	act.custom_minimum_size = Vector2(250, 62)
	act.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	Inventory.dress(act, inv.bold, 25, "cheio")
	act.pressed.connect(_act)
	text.add_child(act)
	moves = VBoxContainer.new()
	moves.mouse_filter = Control.MOUSE_FILTER_PASS
	moves.add_theme_constant_override("separation", 10)
	var s := inv._scroll(moves)
	s.size_flags_vertical = Control.SIZE_EXPAND_FILL
	text.add_child(s)


func known(id: String) -> bool:
	return id in Styles.learned


func pick(id: String) -> void:
	picked = id
	refresh()
	step = -1
	left = 0.9
	_pose(0.2)


func refresh() -> void:
	for id: String in buttons:
		var b: Button = buttons[id]
		Inventory.dress(b, inv.bold, 24, "cheio" if id == picked else "solto")
		var d: Dictionary = Styles.ITEMS.get(id, SKILL.get(id, {}))
		b.text = d["name"]
		b.modulate.a = 1.0 if known(id) or id == picked else 0.5
	var skill := SKILL.has(picked)
	var data: Dictionary = SKILL[picked] if skill else Styles.ITEMS[picked]
	name_l.text = data["name"]
	about_l.text = data["about"]
	var yes := known(picked)
	state_l.text = ("Em uso" if not skill and Styles.style == picked else "Aprendido") if yes else "Ainda não aprendido"
	state_l.add_theme_color_override("font_color", Inventory.ICE if yes else Inventory.DIM)
	if not yes:
		about_l.text += "\nO Mestre Genzo ensina no centro de treinamento da vila."
	act.visible = yes
	if skill:
		var id := weapon()
		act.disabled = id == "" or Arms.wielded == id
		act.text = "Na mão" if id != "" and Arms.wielded == id else ("Empunhar" if id != "" else "Falta a arma")
	else:
		var on := Styles.style == picked and Arms.wielded == Arms.HANDS
		act.disabled = on
		act.text = "Em uso" if on else "Lutar assim"
	for c in moves.get_children():
		c.queue_free()
	var list: Array = data["moves"] if not skill else {"espada": Styles.SWORD_MOVES, "machado": Styles.AXE_MOVES, "arco": Styles.BOW_MOVES}[picked]
	for m: Array in list:
		var cell := VBoxContainer.new()
		cell.mouse_filter = Control.MOUSE_FILTER_PASS
		cell.add_theme_constant_override("separation", 2)
		cell.add_child(inv.keys_row(m[0]))
		var l := inv.label(m[1], 20, Inventory.DIM.lightened(0.15))
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		cell.add_child(l)
		moves.add_child(cell)
	moves.modulate.a = 1.0 if yes else 0.45


## Arma que ele tem para este jeito de lutar ("" = nenhuma).
func weapon() -> String:
	if picked == "arco":
		return Arms.bow if Arms.has(Arms.bow) else ""
	var heavy := picked == "machado"
	if Arms.has(Arms.blade) and Arms.is_blade(Arms.blade) and (Arms.ITEMS[Arms.blade]["kind"] in Arms.HEAVY) == heavy:
		return Arms.blade
	for id in Arms.owned:
		if Arms.is_blade(id) and (Arms.ITEMS[id]["kind"] in Arms.HEAVY) == heavy:
			return id
	return ""


func _act() -> void:
	var p := inv.game.player
	if SKILL.has(picked):
		p.wield(weapon())
	else:
		Styles.style = picked
		p.wield(Arms.HANDS)
	p.loco_anim = ""
	inv.game.sound.sfx.ui("ui_equip")
	inv.game._update_throw_ui()
	refresh()


## Veste o samurai da vitrine e o deixa em guarda.
func _pose(blend: float) -> void:
	var m := inv.model
	if bow == null:
		bow = FootBow.wear(m)
	m.hold_item("")
	var w := weapon() if SKILL.has(picked) else ""
	if SKILL.has(picked) and w == "":
		w = {"espada": Arms.BOKKEN, "machado": "machado_guerra", "arco": Arms.BOW}[picked]
	m.set_arm(w if Arms.is_blade(w) else Arms.HANDS)
	m.own_katana(Arms.has(Arms.KATANA) or w == Arms.KATANA)
	m.set_sword_in_hand(true)
	bow.carry(w if Arms.is_bow(w) else "")
	var idle: String = {"espada": "Sword_Idle", "machado": "M_Parado", "arco": "A_Parado"}[picked] if SKILL.has(picked) else Styles.ITEMS[picked]["idle"]
	m.play(idle, blend)
	inv.turn = {"arco": -0.9}.get(picked, 0.75)


## Saiu da aba: o samurai volta a mostrar o que ele tem na mao.
func leave() -> void:
	if bow:
		bow.finish()
		bow.carry("")
	inv.model.play("Sword_Idle" if Arms.is_blade(Arms.wielded) else "Idle", 0.0)


func _process(delta: float) -> void:
	if not is_visible_in_tree() or not inv.visible:
		return
	left -= delta
	if picked == "arco":
		bow.aim = Vector3(sin(inv.model.rotation.y), 0.04, cos(inv.model.rotation.y))
		if left <= 0.0:
			match bow.phase:
				"":
					bow.begin()
					inv.model.play("A_Flecha", 0.12, 1.35)
					left = 1.5
				"mira":
					bow.loosed()
					inv.model.play("A_Solta", 0.05)
					left = 0.7
				_:
					bow.finish()
					inv.model.play("A_Parado", 0.25)
					left = 1.0
		if bow.phase != "":
			bow.step(delta)
		return
	if left > 0.0:
		return
	var list: Array = SHOW[picked]
	step += 1
	if step >= list.size():
		step = -1
		left = 1.6
		_pose(0.25)
		return
	var d := Player.move(list[step])
	var m := inv.model
	var a0: float = d.get("start", 0.0)
	var a1: float = minf(d.get("end", 99.0), m.anim.get_animation(d["anim"]).length)
	m.anim.play(d["anim"], 0.1, d["speed"])
	m.anim.seek(a0, true)
	left = (a1 - a0) / float(d["speed"]) - 0.02
