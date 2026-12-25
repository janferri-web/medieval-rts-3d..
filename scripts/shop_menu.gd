class_name ShopMenu
extends Control
## Tela da loja: a esquerda ve-se o ferreiro ou o mercador; a direita, a lista, a
## peca girando em 3D e o preco. O jogo fica parado, quem atende nao.
## Para vender, o id e "v:<bolsa>:<peca>" (bolsas: peixe, achado, arma, erva).

signal closed

const PAPER := Color(0.97, 0.91, 0.81)
const DIM := Color(0.72, 0.62, 0.5)
const GOLD := Color(1.0, 0.74, 0.34)
const FORGE_TABS := [["katana", "Katana"], ["arremesso", "Arremesso"], ["cavalo", "Cavalo"], ["vender", "Vender"]]
const MARKET_TABS := [["vender", "Vender"], ["mantimentos", "Comprar"]]
const MARKET := ["remedio", "kunai_pequena", "shuriken_4"]
const HERB_PRICE := 10
const GOODS := {
	"fio_1": {"tab": "katana", "name": "Fio afiado", "price": 150, "about": "Pedra fina e óleo. A katana corta 15% mais fundo."},
	"fio_2": {"tab": "katana", "name": "Aço redobrado", "price": 400, "about": "Volta ao fogo e ganha mais dobras: 30% mais força. A linha da têmpera fica azul."},
	"fio_3": {"tab": "katana", "name": "Têmpera da brasa", "price": 900, "about": "O melhor que esta bigorna faz: 50% mais força. O fio guarda a cor do fogo."},
	"kunai_pequena": {"tab": "arremesso", "name": "Kunai pequena", "price": 20, "n": 4, "about": "Leve e certeira. Sai da mão num instante."},
	"kunai_classica": {"tab": "arremesso", "name": "Kunai clássica", "price": 30, "n": 3, "about": "Crava fundo e interrompe o golpe do inimigo."},
	"shuriken_4": {"tab": "arremesso", "name": "Shuriken 4 pontas", "price": 25, "n": 5, "about": "Boa para vários lançamentos seguidos."},
	"shuriken_8": {"tab": "arremesso", "name": "Shuriken 8 pontas", "price": 40, "n": 6, "about": "Sai em leque: três de uma vez."},
	"shuriken_gigante": {"tab": "arremesso", "name": "Shuriken gigante", "price": 60, "n": 1, "about": "Lenta e devastadora. Atravessa vários inimigos."},
	"remedio": {"tab": "arremesso", "name": "Erva medicinal", "price": 30, "n": 1, "about": "Fecha feridas na hora."},
	"lanca": {"tab": "cavalo", "name": "Lança de aço", "price": 350, "about": "Ponta forjada numa peça só: 35% mais força na estocada e na carga."},
	"arco": {"tab": "cavalo", "name": "Arco reforçado", "price": 350, "about": "Mais lâminas de bambu: a flecha sai 35% mais forte."},
	"flechas_fogo": {"tab": "cavalo", "name": "Flechas de fogo", "price": 60, "n": 10, "about": "O arco usa estas primeiro. O inimigo segue queimando depois do acerto."},
}

var game: Game
var keeper: Node3D  # Smithy ou Merchant
var tab := "katana"
var picked := "fio_1"
var tabs := {}
var list: VBoxContainer
var rows := {}
var purse_l: Label
var name_l: Label
var about_l: Label
var buy: Button
var all_b: Button  # vender o monte inteiro
var bar: HBoxContainer  # abas
var stage: SubViewport
var piece: WeaponView
var view: TextureRect
var bold: Font
var body: Font
var title: Font


func _ready() -> void:
	name = "Loja"
	process_mode = Node.PROCESS_MODE_ALWAYS
	visible = false
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	bold = Inventory.font("forte")
	body = Inventory.font("texto")
	title = Inventory.font("titulo")
	# escurece para a direita: o ferreiro fica limpo a esquerda
	var g := Gradient.new()
	g.offsets = PackedFloat32Array([0.0, 0.32, 0.46, 1.0])
	g.colors = PackedColorArray([Color(0.03, 0.015, 0.008, 0.0), Color(0.03, 0.015, 0.008, 0.1), Color(0.035, 0.018, 0.01, 0.9), Color(0.02, 0.01, 0.006, 0.97)])
	var gt := GradientTexture2D.new()
	gt.gradient = g
	gt.height = 4
	var shade := TextureRect.new()
	shade.texture = gt
	shade.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	shade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(shade)
	_stage()
	var edge := MarginContainer.new()
	edge.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	edge.anchor_left = 0.4
	edge.add_theme_constant_override("margin_right", 34 + int(game.controls._safe_right))
	edge.add_theme_constant_override("margin_top", 18)
	edge.add_theme_constant_override("margin_bottom", 22)
	edge.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(edge)
	var all := VBoxContainer.new()
	all.add_theme_constant_override("separation", 12)
	all.mouse_filter = Control.MOUSE_FILTER_IGNORE
	edge.add_child(all)
	all.add_child(_header())
	var cols := HBoxContainer.new()
	cols.size_flags_vertical = Control.SIZE_EXPAND_FILL
	cols.add_theme_constant_override("separation", 26)
	cols.mouse_filter = Control.MOUSE_FILTER_IGNORE
	all.add_child(cols)
	list = VBoxContainer.new()
	list.custom_minimum_size.x = 350
	list.add_theme_constant_override("separation", 8)
	list.mouse_filter = Control.MOUSE_FILTER_IGNORE
	list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var roll := ScrollContainer.new()  # muita coisa para vender: rola com o dedo
	roll.custom_minimum_size.x = 350
	roll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	roll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER
	roll.scroll_deadzone = 14
	roll.add_child(list)
	cols.add_child(roll)
	cols.add_child(_detail())


func _label(text: String, px: int, col: Color, f: Font) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_override("font", f)
	l.add_theme_font_size_override("font_size", px)
	l.add_theme_color_override("font_color", col)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


func _header() -> Control:
	var h := HBoxContainer.new()
	h.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h.add_theme_constant_override("separation", 22)
	bar = HBoxContainer.new()
	bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	bar.add_theme_constant_override("separation", 22)
	h.add_child(bar)
	var gap := Control.new()
	gap.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	gap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h.add_child(gap)
	var c := Coin.new()
	h.add_child(c)
	purse_l = _label("0", 28, GOLD, bold)
	purse_l.name = "Moedas"
	purse_l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	h.add_child(purse_l)
	var x := Button.new()
	x.name = "Fechar"
	x.text = "×"
	x.custom_minimum_size = Vector2(64, 60)
	Inventory.dress(x, body, 44, "solto")
	x.pressed.connect(func(): closed.emit())
	h.add_child(x)
	return h


## As abas de quem esta atendendo.
func _tabs() -> void:
	for c in bar.get_children():
		bar.remove_child(c)
		c.queue_free()
	tabs.clear()
	for q: Array in tab_list():
		var b := Button.new()
		b.name = "Aba_" + q[0]
		b.text = q[1]
		b.custom_minimum_size = Vector2(0, 60)
		Inventory.dress(b, title, 25, "solto")
		for s in ["normal", "hover", "pressed"]:
			b.add_theme_stylebox_override(s, StyleBoxEmpty.new())
		var u := ColorRect.new()
		u.color = GOLD
		u.mouse_filter = Control.MOUSE_FILTER_IGNORE
		u.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
		u.offset_top = -4
		u.offset_bottom = -2
		b.add_child(u)
		b.pressed.connect(func():
			game.sound.sfx.ui("ui_accept")
			show_tab(q[0]))
		bar.add_child(b)
		tabs[q[0]] = b


func tab_list() -> Array:
	return FORGE_TABS if keeper is Smithy else MARKET_TABS


## Moedinha desenhada.
class Coin extends Control:
	func _init() -> void:
		custom_minimum_size = Vector2(26, 26)
		size_flags_vertical = Control.SIZE_SHRINK_CENTER
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _draw() -> void:
		var m := size / 2
		draw_circle(m, 12, Color(0.62, 0.36, 0.1))
		draw_circle(m, 10, Color(1.0, 0.72, 0.3))
		draw_arc(m, 7, 0, TAU, 24, Color(0.62, 0.36, 0.1), 1.6, true)


func _stage() -> void:
	stage = SubViewport.new()
	stage.own_world_3d = true
	stage.transparent_bg = true
	stage.msaa_3d = Viewport.MSAA_4X
	stage.size = Vector2i(640, 640)
	stage.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(stage)
	WeaponView.lights(stage)
	piece = WeaponView.new()
	stage.add_child(piece)
	var c := Camera3D.new()
	c.fov = 24.0
	c.position = Vector3(0, 0, 5.0)
	stage.add_child(c)
	c.current = true


func _detail() -> Control:
	var v := VBoxContainer.new()
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.add_theme_constant_override("separation", 8)
	v.mouse_filter = Control.MOUSE_FILTER_IGNORE
	view = TextureRect.new()
	view.texture = stage.get_texture()
	view.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	view.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	view.size_flags_vertical = Control.SIZE_EXPAND_FILL
	view.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_child(view)
	name_l = _label("", 34, PAPER, title)
	v.add_child(name_l)
	about_l = _label("", 21, Color(0.86, 0.78, 0.68), body)
	about_l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	about_l.custom_minimum_size = Vector2(0, 92)
	v.add_child(about_l)
	buy = Button.new()
	buy.name = "Comprar"
	buy.custom_minimum_size = Vector2(0, 72)
	Inventory.dress(buy, bold, 27, "cheio")
	for s in ["normal", "hover", "pressed", "disabled"]:
		var x := buy.get_theme_stylebox(s).duplicate() as StyleBoxFlat
		x.bg_color = Color(1.0, 0.76, 0.4) if s in ["normal", "hover"] else (Color(1.0, 0.88, 0.65) if s == "pressed" else Color(0.9, 0.6, 0.3, 0.14))
		buy.add_theme_stylebox_override(s, x)
	for q in ["font_color", "font_hover_color", "font_pressed_color"]:
		buy.add_theme_color_override(q, Color(0.14, 0.06, 0.02))
	buy.add_theme_color_override("font_disabled_color", DIM)
	buy.pressed.connect(func(): purchase(picked))
	var foot := HBoxContainer.new()
	foot.mouse_filter = Control.MOUSE_FILTER_IGNORE
	foot.add_theme_constant_override("separation", 10)
	v.add_child(foot)
	buy.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	foot.add_child(buy)
	all_b = Button.new()
	all_b.name = "VenderTudo"
	all_b.custom_minimum_size = Vector2(0, 72)
	all_b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	Inventory.dress(all_b, bold, 23, "fino")
	all_b.pressed.connect(func(): purchase(picked, true))
	foot.add_child(all_b)
	return v


func open(on: bool) -> void:
	visible = on
	stage.render_target_update_mode = SubViewport.UPDATE_ALWAYS if on else SubViewport.UPDATE_DISABLED
	if on:
		_tabs()
		show_tab(tab if tabs.has(tab) else tab_list()[0][0])


func show_tab(id: String) -> void:
	tab = id
	for t: String in tabs:
		(tabs[t] as Button).add_theme_color_override("font_color", PAPER if t == id else DIM)
		(tabs[t].get_child(0) as ColorRect).visible = t == id
	for c in list.get_children():
		list.remove_child(c)
		c.queue_free()
	rows.clear()
	var first := ""
	for g: String in _stock(id):
		var d := info(g)
		if first == "" or g == picked and id == "vender" or (state(first) == "tem" and state(g) != "tem"):
			first = g
		var b := Button.new()
		b.name = "Item_" + g
		b.custom_minimum_size = Vector2(0, 66)
		b.mouse_filter = Control.MOUSE_FILTER_PASS
		Inventory.dress(b, body, 23, "fino")
		b.pressed.connect(func():
			game.sound.sfx.ui("ui_accept")
			pick(g))
		var l := _label(d["name"] + (" x%d" % d["n"] if d.get("n", 1) > 1 else ""), 23, PAPER, body)
		l.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		l.offset_left = 18
		l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		b.add_child(l)
		var r := _label("", 23, GOLD, bold)
		r.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		r.offset_right = -18
		r.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
		r.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
		b.add_child(r)
		list.add_child(b)
		rows[g] = [b, r]
	pick(first)


func _stock(id: String) -> Array:
	if id == "mantimentos":
		return MARKET
	if id != "vender":
		return GOODS.keys().filter(func(g: String): return GOODS[g]["tab"] == id)
	var out := []
	for k: String in Purse.goods:
		out.append("v:achado:" + k)
	for k: String in Throwables.ORDER:
		if int(game.player.ammo.get(k, 0)) > 0:
			out.append("v:arma:" + k)
	if keeper is Merchant:  # o ferreiro so quer ferro
		var food := []
		for k: String in Purse.fish:
			food.append("v:peixe:" + k)
		out = food + out
		if game.remedies > 0:
			out.append("v:erva:remedio")
	return out


## Nome, preco e texto de uma linha da lista (para vender, preco de uma peca).
func info(id: String) -> Dictionary:
	if not id.begins_with("v:"):
		return GOODS[id]
	var k := id.get_slice(":", 2)
	match id.get_slice(":", 1):
		"peixe":
			return {"name": FishSchool.SPECIES[k]["name"], "price": Purse.FISH[k], "n": Purse.fish.get(k, 0), "about": "Fresco, do fundo do rio."}
		"achado":
			return {"name": Goods.ITEMS[k]["name"], "price": Goods.ITEMS[k]["price"], "n": Purse.goods.get(k, 0), "about": Goods.ITEMS[k]["about"]}
		"erva":
			return {"name": "Erva medicinal", "price": HERB_PRICE, "n": game.remedies, "about": "Cuidado: é a sua cura."}
	# de volta, vale metade do que custa
	return {"name": GOODS[k]["name"], "price": maxi(1, int(GOODS[k]["price"]) / int(GOODS[k]["n"]) / 2), "n": int(game.player.ammo.get(k, 0)), "about": "A sua munição de arremesso."}


## "pode", "caro", "tem" (ja comprado), "cheio", "antes" (falta o nivel anterior) ou "nada".
func state(id: String) -> String:
	if id == "":
		return "nada"
	if id.begins_with("v:"):
		return "pode" if int(info(id)["n"]) > 0 else "nada"
	if id.begins_with("fio_"):
		var n := int(id.get_slice("_", 1))
		if Purse.edge >= n:
			return "tem"
		if Purse.edge < n - 1:
			return "antes"
	elif id == "lanca" and Purse.lance or id == "arco" and Purse.bow:
		return "tem"
	elif id == "flechas_fogo":
		if Purse.fire >= Purse.FIRE_MAX:
			return "cheio"
	elif id not in ["lanca", "arco"] and not game._room_for(id):
		return "cheio"
	return "pode" if Purse.coins >= int(GOODS[id]["price"]) else "caro"


func pick(id: String) -> void:
	picked = id
	view.visible = id != ""
	if id != "":
		piece.show_item(id.get_slice(":", 2) if id.begins_with("v:") else "katana_%s" % id.get_slice("_", 1) if id.begins_with("fio_") else id)
	refresh()


func refresh() -> void:
	purse_l.text = str(Purse.coins)
	for g: String in rows:
		var s := state(g)
		var r: Label = rows[g][1]
		r.text = "feito" if s == "tem" else ("cheio" if s == "cheio" else str(info(g)["price"]))
		r.add_theme_color_override("font_color", GOLD if s == "pode" else DIM)
		var x := (rows[g][0] as Button).get_theme_stylebox("normal").duplicate() as StyleBoxFlat
		x.bg_color = Color(0.3, 0.14, 0.05, 0.75) if g == picked else Color(0.06, 0.03, 0.02, 0.6)
		x.border_color = Color(GOLD, 0.85 if g == picked else 0.2)
		for k in ["normal", "hover"]:
			(rows[g][0] as Button).add_theme_stylebox_override(k, x)
	var sell := picked == "" or picked.begins_with("v:")
	all_b.visible = false
	if picked == "":
		name_l.text = "Nada para vender"
		about_l.text = "Pesque no rio com a lança, junte armas dos inimigos e procure ferro velho pelas ruas." if keeper is Merchant else "Traga armas e ferro velho. Peixe, só no mercado."
		buy.disabled = true
		buy.text = "Bolsa vazia"
		return
	var d := info(picked)
	name_l.text = d["name"]
	about_l.text = d["about"]
	var have := _have(picked)
	if have != "":
		about_l.text += "\n" + have
	var st := state(picked)
	buy.disabled = st != "pode"
	if sell:
		buy.text = "Vender por %d" % d["price"] if d["n"] == 1 else "Vender 1 por %d" % d["price"]
		all_b.visible = d["n"] > 1
		all_b.text = "Todos por %d" % (d["price"] * d["n"])
		return
	buy.text = {"pode": "Comprar por %d" % d["price"], "caro": "Faltam %d moedas" % maxi(int(d["price"]) - Purse.coins, 0), "tem": "Já é seu", "cheio": "Você já tem o máximo", "antes": "Precisa da anterior"}[st]


func _have(id: String) -> String:
	match id:
		"remedio":
			return "Você tem %d." % game.remedies
		"flechas_fogo":
			return "Você tem %d." % Purse.fire
	return "Você tem %d." % int(game.player.ammo.get(id, 0)) if Throwables.ITEMS.has(id) else ""


func purchase(id: String, whole := false) -> bool:
	if state(id) != "pode":
		game.sound.sfx.ui("ui_deny")
		return false
	if id.begins_with("v:"):
		_sell(id, whole)
		return true
	Purse.coins -= int(GOODS[id]["price"])
	var made := false
	var n: int = GOODS[id].get("n", 1)
	if id.begins_with("fio_"):
		Purse.edge = int(id.get_slice("_", 1))
		game.player.wear_edge()
		made = true
	elif id == "lanca":
		Purse.lance = true
		made = true
	elif id == "arco":
		Purse.bow = true
		made = true
	elif id == "flechas_fogo":
		Purse.fire = mini(Purse.fire + n, Purse.FIRE_MAX)
	elif id == "remedio":
		game.remedies = mini(game.remedies + n, Game.REMEDY_MAX)
		game.controls.heal_count = game.remedies
	else:
		game.player.ammo[id] = mini(int(game.player.ammo.get(id, 0)) + n, int(Throwables.ITEMS[id]["max"]))
		game._update_throw_ui()
	keeper.pleased(made)
	game.sound.sfx.ui("moeda")
	refresh()
	return true


func _sell(id: String, whole: bool) -> void:
	var d := info(id)
	var k := id.get_slice(":", 2)
	var n: int = d["n"] if whole else 1
	match id.get_slice(":", 1):
		"peixe":
			Purse.sell(Purse.fish, k, n, d["price"])
		"achado":
			Purse.sell(Purse.goods, k, n, d["price"])
		"erva":
			game.remedies -= n
			game.controls.heal_count = game.remedies
			Purse.coins += n * int(d["price"])
		"arma":
			game.player.ammo[k] = int(game.player.ammo[k]) - n
			Purse.coins += n * int(d["price"])
			game._update_throw_ui()
	keeper.pleased(false)
	game.sound.sfx.ui("moeda")
	show_tab("vender")  # a linha some quando acaba


## Dedos na arma: gira e aproxima.
func _input(e: InputEvent) -> void:
	if visible and (e is InputEventScreenTouch or e is InputEventScreenDrag):
		var at: Vector2 = e.position
		if view.get_global_rect().has_point(at) or not piece.fingers.is_empty():
			piece.touch(e)
