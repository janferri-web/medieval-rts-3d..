class_name ShopMenu
extends Control
## Tela da loja: a esquerda ve-se o ferreiro, o mercador ou a alfaiate; a direita, a lista, a
## peca girando em 3D e o preco. O jogo fica parado, quem atende nao.
## Para vender, o id e "v:<bolsa>:<peca>" (bolsas: peixe, achado, arma, lamina, erva).

signal closed

const PAPER := Color(0.97, 0.91, 0.81)
const DIM := Color(0.72, 0.62, 0.5)
const GOLD := Color(1.0, 0.74, 0.34)
const FORGE_TABS := [["espadas", "Espadas"], ["pesadas", "Pesadas"], ["arcos", "Arcos"], ["arremesso", "Arremesso"], ["melhorias", "Melhorias"], ["vender", "Vender"]]
const MARKET_TABS := [["vender", "Vender"], ["caca", "Caça"], ["mantimentos", "Comprar"]]
const TAILOR_TABS := [["traje", "Trajes"], ["tronco", "Tronco"], ["pernas", "Pernas"], ["cintura", "Cintura"], ["bracos", "Braços"], ["pes", "Pés"], ["cabeca", "Cabeça"], ["rosto", "Rosto"], ["costas", "Costas"], ["amuleto", "Amuletos"]]
const MARKET := ["remedio", "flechas", "kunai_pequena", "shuriken_4"]
const HERB_PRICE := 10
const CARD := Vector2(148, 158)
## Armas a venda (nome, preco e texto estao em Arms.ITEMS).
const RACK := {
	"espadas": ["espada_curta", "katana", "montante", "naginata", "nodachi"],
	"pesadas": ["maca_guerra", "machado_guerra", "tetsubo"],
	"arcos": ["arco_longo", "yari", "flechas", "flechas_fogo"],
}
const GOODS := {
	# so aparece para quem defendeu a vila (Story.defended)
	"guarda_vila": {"tab": "melhorias", "name": "Guarda da Praça", "price": 260, "about": "Encomenda especial: só para quem defendeu a vila. A mão fica mais firme e sobra mais tempo para aparar um golpe."},
	"fio_1": {"tab": "melhorias", "name": "Fio afiado", "price": 150, "about": "Pedra fina e óleo em todas as suas lâminas: cortam 15% mais fundo."},
	"fio_2": {"tab": "melhorias", "name": "Aço redobrado", "price": 400, "about": "As lâminas voltam ao fogo: 30% mais força. A linha da têmpera fica azul."},
	"fio_3": {"tab": "melhorias", "name": "Têmpera da brasa", "price": 900, "about": "O melhor que esta bigorna faz: 50% mais força. O fio guarda a cor do fogo."},
	"lanca": {"tab": "melhorias", "name": "Lança de aço", "price": 350, "about": "Ponta forjada numa peça só: 35% mais força na estocada e na carga a cavalo."},
	"arco": {"tab": "melhorias", "name": "Arcos reforçados", "price": 350, "about": "Mais lâminas de bambu: a flecha sai 35% mais forte."},
	"flechas": {"tab": "arcos", "name": "Flechas", "price": 15, "n": 10, "about": "Ponta de aço e penas de falcão. Servem em qualquer arco."},
	"flechas_fogo": {"tab": "arcos", "name": "Flechas de fogo", "price": 60, "n": 10, "about": "O arco usa estas primeiro. O inimigo segue queimando depois do acerto."},
	"kunai_pequena": {"tab": "arremesso", "name": "Kunai pequena", "price": 20, "n": 4, "about": "Leve e certeira. Sai da mão num instante."},
	"kunai_classica": {"tab": "arremesso", "name": "Kunai clássica", "price": 30, "n": 3, "about": "Crava fundo e interrompe o golpe do inimigo."},
	"shuriken_4": {"tab": "arremesso", "name": "Shuriken 4 pontas", "price": 25, "n": 5, "about": "Boa para vários lançamentos seguidos."},
	"shuriken_8": {"tab": "arremesso", "name": "Shuriken 8 pontas", "price": 40, "n": 6, "about": "Sai em leque: três de uma vez."},
	"shuriken_gigante": {"tab": "arremesso", "name": "Shuriken gigante", "price": 60, "n": 1, "about": "Lenta e devastadora. Atravessa vários inimigos."},
	"remedio": {"tab": "arremesso", "name": "Erva medicinal", "price": 30, "n": 1, "about": "Fecha feridas na hora."},
}

var game: Game
var keeper: Node3D  # Smithy, Merchant ou TailorShop
var tab := "espadas"
var picked := ""
var offered := false
var sure := ""  # peca rara: o segundo toque confirma
var tabs := {}
var list: GridContainer
var rows := {}
var purse_l: Label
var name_l: Label
var about_l: Label
var kind_l: Label
var meters: Meters  # dano, rapidez e alcance, contra a arma de agora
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
	g.offsets = PackedFloat32Array([0.0, 0.2, 0.34, 1.0])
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
	edge.anchor_left = 0.31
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
	list = GridContainer.new()
	list.columns = 3
	list.add_theme_constant_override("h_separation", 10)
	list.add_theme_constant_override("v_separation", 10)
	list.mouse_filter = Control.MOUSE_FILTER_IGNORE
	list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var roll := ScrollContainer.new()  # muita coisa para vender: rola com o dedo
	roll.custom_minimum_size.x = CARD.x * 3 + 22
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
	h.add_theme_constant_override("separation", 16)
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
	return TAILOR_TABS if keeper is TailorShop else (FORGE_TABS if keeper is Smithy else MARKET_TABS)


## Moedinha desenhada.
class Coin extends Control:
	var small := false

	func _init() -> void:
		custom_minimum_size = Vector2(26, 26)
		size_flags_vertical = Control.SIZE_SHRINK_CENTER
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _draw() -> void:
		var m := size / 2
		if small:
			draw_circle(m, 8.5, Color(0.62, 0.36, 0.1))
			draw_circle(m, 7, Color(1.0, 0.72, 0.3))
			return
		draw_circle(m, 12, Color(0.62, 0.36, 0.1))
		draw_circle(m, 10, Color(1.0, 0.72, 0.3))
		draw_arc(m, 7, 0, TAU, 24, Color(0.62, 0.36, 0.1), 1.6, true)


## Medidores da arma; a marca clara mostra a arma que esta na mao.
class Meters extends Control:
	var menu: ShopMenu
	var rows: Array = []  # [nome, 0..1, texto]
	var mine: Array = []

	func _draw() -> void:
		for i in rows.size():
			var r: Array = rows[i]
			var y := i * 35.0
			draw_string(menu.body, Vector2(0, y + 20), r[0], HORIZONTAL_ALIGNMENT_LEFT, -1, 20, ShopMenu.DIM)
			var x := 100.0
			var w := size.x - x - 76.0
			var v := clampf(r[1], 0.0, 1.0)
			draw_line(Vector2(x, y + 14), Vector2(x + w, y + 14), Color(ShopMenu.GOLD, 0.18), 5.0)
			draw_line(Vector2(x, y + 14), Vector2(x + w * v, y + 14), ShopMenu.PAPER, 5.0)
			if i < mine.size() and mine[i][0] == r[0]:
				var m := clampf(mine[i][1], 0.0, 1.0)
				if absf(m - v) > 0.01:  # ganha (verde) ou perde (vermelho)
					draw_line(Vector2(x + w * minf(m, v), y + 14), Vector2(x + w * maxf(m, v), y + 14), Color(0.45, 0.85, 0.45) if v > m else Color(0.85, 0.3, 0.22), 5.0)
			draw_string(menu.bold, Vector2(x + w + 14, y + 21), r[2], HORIZONTAL_ALIGNMENT_LEFT, -1, 20, ShopMenu.PAPER)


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
	kind_l = _label("", 20, GOLD, bold)
	v.add_child(kind_l)
	name_l = _label("", 36, PAPER, title)
	v.add_child(name_l)
	about_l = _label("", 21, Color(0.86, 0.78, 0.68), body)
	about_l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	about_l.custom_minimum_size = Vector2(0, 58)
	v.add_child(about_l)
	meters = Meters.new()
	meters.menu = self
	meters.custom_minimum_size.y = 104
	meters.mouse_filter = Control.MOUSE_FILTER_IGNORE
	v.add_child(meters)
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
	buy.pressed.connect(func():
		if state(picked) == "tem" and Arms.ITEMS.has(picked):
			wield(picked)
		elif state(picked) == "tem" and Wardrobe.ITEMS.has(picked):
			wear(picked)
		else:
			purchase(picked))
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
		if keeper is Smithy and Story.defended() and not Purse.guard and not offered:
			offered = true  # o ferreiro mostra a encomenda na primeira visita
			show_tab("melhorias")
			pick("guarda_vila")
		else:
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
		if first == "" or g == picked and id in ["vender", "caca"] or (state(first) == "tem" and state(g) != "tem"):
			first = g
		_card(g)
	pick(first)


## Cartao: a peca, o nome e o preco.
func _card(g: String) -> void:
	var d := info(g)
	var b := Button.new()
	b.name = "Item_" + g
	b.custom_minimum_size = CARD
	b.mouse_filter = Control.MOUSE_FILTER_PASS
	Inventory.dress(b, body, 20, "fino")
	b.pressed.connect(func():
		game.sound.sfx.ui("ui_accept")
		pick(g))
	var art := TextureRect.new()
	art.texture = icon(g)
	art.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	art.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	art.mouse_filter = Control.MOUSE_FILTER_IGNORE
	art.position = Vector2(30, 8)
	art.size = Vector2(88, 80)
	b.add_child(art)
	var l := _label(d["name"], 18, PAPER, body)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART  # antes do tamanho, senao o nome comprido alarga o cartao
	l.position = Vector2(6, 90)
	l.size = Vector2(CARD.x - 12, 40)
	l.add_theme_constant_override("line_spacing", -5)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	b.add_child(l)
	if d.get("n", 1) > 1:
		var many := _label("x%d" % d["n"], 18, DIM, bold)
		many.position = Vector2(10, 6)
		b.add_child(many)
	var r := _label("", 19, GOLD, bold)
	r.position = Vector2(6, 130)
	r.size = Vector2(CARD.x - 12, 24)
	r.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	b.add_child(r)
	list.add_child(b)
	rows[g] = [b, r]


static func icon(id: String) -> Texture2D:
	var k := id.get_slice(":", 2) if id.begins_with("v:") else ("katana" if id.begins_with("fio_") else id)
	if Wardrobe.ITEMS.has(k) and ResourceLoader.exists("res://assets/ui/catalogo/%s.webp" % k):
		return load("res://assets/ui/catalogo/%s.webp" % k)
	if k.ends_with(Wardrobe.HELM) and not ResourceLoader.exists("res://assets/ui/icons/%s.png" % k):
		return load("res://assets/ui/icons/barbuta.png")
	if not ResourceLoader.exists("res://assets/ui/icons/%s.png" % k) and not ResourceLoader.exists("res://assets/ui/icons/loja_%s.png" % k):
		return null  # arma sem desenho: fica so o nome
	if id.begins_with("v:lamina:") or not ResourceLoader.exists("res://assets/ui/icons/loja_%s.png" % k):
		return load("res://assets/ui/icons/%s.png" % k)
	return load("res://assets/ui/icons/loja_%s.png" % k)


func _stock(id: String) -> Array:
	if id == "mantimentos":
		return MARKET
	if keeper is TailorShop:
		return Wardrobe.ITEMS.keys().filter(func(g: String): return Wardrobe.ITEMS[g]["slot"] == id and not Wardrobe.ITEMS[g].has("only") and (not Wardrobe.ITEMS[g].has("set") or Wardrobe.has(g)))
	if RACK.has(id):
		return RACK[id]
	if id == "caca":
		var game_bag := []
		for k: String in Goods.ITEMS:
			if Goods.ITEMS[k].has("hunt") and Purse.goods.has(k):
				game_bag.append("v:achado:" + k)
		return game_bag
	if id != "vender":
		return GOODS.keys().filter(func(g: String): return GOODS[g]["tab"] == id and (g != "guarda_vila" or Story.defended()))
	var out := []
	for k: String in Purse.goods:
		if Goods.ITEMS[k].has("hunt"):  # na aba Caca do mercado
			continue
		out.append("v:achado:" + k)
	for k: String in Throwables.ORDER:
		if int(game.player.ammo.get(k, 0)) > 0:
			out.append("v:arma:" + k)
	if keeper is Smithy:
		for k in Arms.owned:
			if worth(k) > 0 and not k in [Arms.wielded, Arms.blade, Arms.bow]:
				out.append("v:lamina:" + k)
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
	if Wardrobe.ITEMS.has(id):
		return Wardrobe.ITEMS[id]
	if not id.begins_with("v:"):
		return Arms.ITEMS[id] if Arms.ITEMS.has(id) else GOODS[id]
	var k := id.get_slice(":", 2)
	match id.get_slice(":", 1):
		"lamina":
			return {"name": Arms.ITEMS[k]["name"], "price": worth(k), "n": 1, "about": "Uma das suas armas. Vendida, só comprando de novo."}
		"peixe":
			return {"name": FishSchool.SPECIES[k]["name"], "price": Purse.FISH[k], "n": Purse.fish.get(k, 0), "about": "Fresco, do fundo do rio."}
		"achado":
			return {"name": Goods.ITEMS[k]["name"], "price": Goods.ITEMS[k]["price"], "n": Purse.goods.get(k, 0), "about": Goods.ITEMS[k]["about"]}
		"erva":
			return {"name": "Erva medicinal", "price": HERB_PRICE, "n": game.remedies, "about": "Cuidado: é a sua cura."}
	# de volta, vale metade do que custa
	return {"name": GOODS[k]["name"], "price": maxi(1, int(GOODS[k]["price"]) / int(GOODS[k]["n"]) / 2), "n": int(game.player.ammo.get(k, 0)), "about": "A sua munição de arremesso."}


## Quanto o ferreiro paga por uma arma do samurai (0 = nao compra).
static func worth(id: String) -> int:
	return int(Arms.ITEMS[id].get("price", {"sabre": 300, "adaga": 200}.get(id, 0))) / 2


## Toma a arma nas maos ali mesmo.
func wield(id: String) -> void:
	var ok := game.player.wield(Arms.HANDS if Arms.wielded == id else id)
	game.sound.sfx.ui("ui_equip" if ok else "ui_deny")
	game._update_throw_ui()
	refresh()


## Veste a peca ali mesmo; tocar de novo tira.
func wear(id: String) -> void:
	Wardrobe.wear(id)
	game.player.dress()
	game.sound.sfx.ui("ui_equip")
	refresh()


## "pode", "caro", "tem" (ja comprado), "cheio", "antes" (falta o nivel anterior) ou "nada".
func state(id: String) -> String:
	if id == "":
		return "nada"
	if Wardrobe.ITEMS.has(id):
		if Wardrobe.has(id):
			return "tem"
		if not Wardrobe.ready(id):
			return "breve"
		return "pode" if Purse.coins >= int(info(id)["price"]) else "caro"
	if id.begins_with("v:"):
		return "pode" if int(info(id)["n"]) > 0 else "nada"
	if id.begins_with("fio_"):
		var n := int(id.get_slice("_", 1))
		if Purse.edge >= n:
			return "tem"
		if Purse.edge < n - 1:
			return "antes"
	elif Arms.ITEMS.has(id):
		if Arms.has(id):
			return "tem"
	elif id == "lanca" and Purse.lance or id == "arco" and Purse.bow or id == "guarda_vila" and Purse.guard:
		return "tem"
	elif id == "flechas_fogo":
		if Purse.fire >= Purse.FIRE_MAX:
			return "cheio"
	elif id not in ["lanca", "arco", "guarda_vila"] and not game._room_for(id):
		return "cheio"
	return "pode" if Purse.coins >= int(info(id)["price"]) else "caro"


func pick(id: String) -> void:
	picked = id
	sure = ""
	view.visible = id != "" and state(id) != "breve"
	if view.visible:
		piece.show_item(id.get_slice(":", 2) if id.begins_with("v:") else "katana_%s" % id.get_slice("_", 1) if id.begins_with("fio_") else id)
	refresh()


func refresh() -> void:
	purse_l.text = str(Purse.coins)
	for g: String in rows:
		var s := state(g)
		var r: Label = rows[g][1]
		r.text = "em breve" if s == "breve" else ("vestindo" if Wardrobe.on(g) else "é seu") if s == "tem" and Wardrobe.ITEMS.has(g) else ("é seu" if Arms.ITEMS.has(g) else "feito") if s == "tem" else ("cheio" if s == "cheio" else str(info(g)["price"]))
		r.add_theme_color_override("font_color", GOLD if s == "pode" else DIM)
		var x := (rows[g][0] as Button).get_theme_stylebox("normal").duplicate() as StyleBoxFlat
		x.bg_color = Color(0.3, 0.14, 0.05, 0.75) if g == picked else Color(0.06, 0.03, 0.02, 0.6)
		x.border_color = Color(GOLD, 0.85 if g == picked else 0.2)
		for k in ["normal", "hover"]:
			(rows[g][0] as Button).add_theme_stylebox_override(k, x)
	var sell := picked == "" or picked.begins_with("v:")
	all_b.visible = false
	var k := picked.get_slice(":", 2) if picked.begins_with("v:lamina:") else picked
	var arm: bool = Arms.ITEMS.has(k) and not Arms.ITEMS[k].has("mount")
	var cloth: bool = Wardrobe.ITEMS.has(picked)
	meters.visible = arm or cloth
	kind_l.text = Arms.ITEMS[k]["kind"] if Arms.ITEMS.has(k) else (Wardrobe.kind(picked) if cloth else "")
	kind_l.visible = kind_l.text != ""
	if cloth:  # o corpo inteiro com esta peca, contra o de agora
		meters.rows = Wardrobe.rows(Wardrobe.with(picked))
		meters.mine = Wardrobe.rows()
		meters.queue_redraw()
	elif arm:
		meters.rows = Inventory.arm_rows(k)
		var now := Arms.bow if Arms.is_bow(k) else Arms.blade
		meters.mine = Inventory.arm_rows(now) if Arms.has(now) and now != k else []
		meters.queue_redraw()
	if picked == "":
		name_l.text = "Nada para vender"
		if tab == "caca":
			name_l.text = "Nenhuma caça na bolsa"
			about_l.text = "Compro carne, pele e couro. O pasto no alto e a mata da outra margem têm bichos, melhor cedo ou no fim da tarde."
			buy.disabled = true
			buy.text = "Bolsa vazia"
			return
		about_l.text = "Pesque no rio com a lança, junte armas dos inimigos e procure ferro velho pelas ruas." if keeper is Merchant else "Traga armas e ferro velho. Peixe, só no mercado."
		buy.disabled = true
		buy.text = "Bolsa vazia"
		return
	var d := info(picked)
	name_l.text = d["name"]
	about_l.text = d["about"]
	if cloth:
		var fx := Wardrobe.effects(picked)
		if fx != "":
			about_l.text += "\n" + fx
		if state(picked) == "tem":
			var on := Wardrobe.on(picked)
			var last := on and picked == Wardrobe.START
			buy.disabled = last
			buy.text = "Vestindo" if last else ("Tirar" if on else "Vestir")
			return
	var have := _have(picked)
	if have != "":
		about_l.text += "\n" + have
	var st := state(picked)
	buy.disabled = st != "pode"
	if sell:
		buy.text = "Vender por %d" % d["price"] if d["n"] == 1 else "Vender 1 por %d" % d["price"]
		all_b.visible = d["n"] > 1
		all_b.text = "Todos por %d" % (d["price"] * d["n"])
		if sure == picked:
			buy.text = "Peça rara. Vender mesmo?"
			all_b.visible = false
		return
	if Arms.ITEMS.has(picked):
		var no := Arms.barred(picked)
		if no != "":
			about_l.text += "\n" + no
		if st == "tem" and not Arms.ITEMS[picked].has("mount"):
			buy.disabled = no != ""
			buy.text = "Falta aprender" if no != "" else ("Guardar" if Arms.wielded == picked else "Empunhar")
			return
	buy.text = {"pode": "Comprar por %d" % d["price"], "caro": "Faltam %d moedas" % maxi(int(d["price"]) - Purse.coins, 0), "tem": "Já é seu", "cheio": "Você já tem o máximo", "antes": "Precisa da anterior", "breve": "Ainda na costura"}[st]


func _have(id: String) -> String:
	match id:
		"remedio":
			return "Você tem %d." % game.remedies
		"flechas":
			return "Você tem %d." % Arms.arrows
		"flechas_fogo":
			return "Você tem %d." % Purse.fire
	return "Você tem %d." % int(game.player.ammo.get(id, 0)) if Throwables.ITEMS.has(id) else ""


func purchase(id: String, whole := false) -> bool:
	if state(id) != "pode":
		game.sound.sfx.ui("ui_deny")
		return false
	if id.begins_with("v:"):
		if id.begins_with("v:achado:") and Goods.ITEMS[id.get_slice(":", 2)].has("rare") and sure != id:
			sure = id
			game.sound.sfx.ui("ui_accept")
			refresh()
			return false
		sure = ""
		_sell(id, whole)
		return true
	Purse.coins -= int(info(id)["price"])
	var made := false
	var n: int = info(id).get("n", 1)
	if Wardrobe.ITEMS.has(id):
		Wardrobe.gain(id)
		for k: String in [id, id + Wardrobe.HELM]:  # sai da loja vestido
			if Wardrobe.has(k) and not Wardrobe.on(k):
				Wardrobe.wear(k)
		game.player.dress()
		made = true
	elif Arms.ITEMS.has(id):
		Arms.give(id)
		if Arms.is_bow(id):
			Arms.bow = id
		elif Arms.is_blade(id):
			Arms.blade = id  # a proxima que o botao de trocar puxa
		game.player.dress()
		made = true
	elif id == "flechas":
		Arms.arrows = mini(Arms.arrows + n, Arms.ARROWS_MAX)
		game._update_throw_ui()
	elif id.begins_with("fio_"):
		Purse.edge = int(id.get_slice("_", 1))
		game.player.wear_edge()
		made = true
	elif id == "lanca":
		Purse.lance = true
		made = true
	elif id == "arco":
		Purse.bow = true
		made = true
	elif id == "guarda_vila":
		Purse.guard = true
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
		"lamina":
			Arms.owned.erase(k)
			Purse.coins += int(d["price"])
			game.player.dress()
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
	show_tab(tab if tab == "caca" else "vender")  # a linha some quando acaba


## Dedos na arma: gira e aproxima.
func _input(e: InputEvent) -> void:
	if visible and (e is InputEventScreenTouch or e is InputEventScreenDrag):
		var at: Vector2 = e.position
		if view.get_global_rect().has_point(at) or not piece.fingers.is_empty():
			piece.touch(e)
