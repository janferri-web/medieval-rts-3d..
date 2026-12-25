class_name Shop
extends CanvasLayer
## A venda: o velho do mercado a esquerda, na banca dele, e a direita tudo o que
## o samurai tem para vender. So se vende; o preco e fixo (Goods). O jogo fica parado.

signal closed

const GOLD := GoodsCard.GOLD
const HELLO := ["Mostre o que o mundo lhe deu. Eu compro de tudo.", "Não pergunto de onde veio. Só digo quanto vale.", "Volta com os bolsos cheios, samurai?", "Toda coisa perdida acaba na minha banca."]
const EMPTY := "Mãos vazias... Pesque, lute, cave. Depois volte aqui."
const PICK := {
	Goods.FISH: "Fresco. Ainda cheira a rio.", Goods.SPOIL: "O dono não vai precisar mais disto.", Goods.TREASURE: "Ah... isto já passou por muitas mãos.",
	Goods.ORE: "A montanha não dá nada de graça.", Goods.WILD: "Os curandeiros vão querer.",
}
const DEAL := ["Negócio fechado.", "Justo. As moedas são suas.", "Vai ter boa casa comigo.", "A balança não mente."]
const RARE_DEAL := "Procurei por isto a vida inteira..."
const SURE := "Tem certeza? Desses eu não devolvo."
const COMMON_DEAL := "Levo tudo. Assim a sua bolsa respira."

var game: Game
var merchant: Merchant
var root: Control
var cam: Camera3D
var grid: GridContainer
var cards := {}  # id -> GoodsCard
var picked := ""
var many := 1
var sure := 0.0  # segundos para confirmar a venda de algo raro
var shown := 0.0  # saldo que aparece contando
var said := 0.0
var bold: Font
var body: Font
var title: Font
var speech: Label
var purse: Label
var photo: TextureRect
var name_l: Label
var kind_l: Label
var about_l: Label
var count_l: Label
var sell_b: Button
var less: Button
var more: Button
var all_b: Button
var common_b: Button
var detail: Control
var nothing: Label


static func start(g: Game, m: Merchant) -> Shop:
	var s := Shop.new()
	s.game = g
	s.merchant = m
	g.add_child(s)
	return s


# ------------------------------------------------------------------ negocio

## Tudo o que se pode vender agora: [[id, quantos], ...]. A katana nao se vende.
static func stock(g: Game) -> Array:
	var out := []
	for id: String in Goods.ITEMS:
		if Bag.count(id) > 0:
			out.append([id, Bag.count(id)])
	for id: String in Goods.GEAR:
		var n := gear_count(g, id)
		if n > 0:
			out.append([id, n])
	return out


static func gear_count(g: Game, id: String) -> int:
	if id == "remedio":
		return g.remedies
	if Arms.ITEMS.has(id):
		return 1 if Arms.has(id) else 0
	if Materials.ITEMS.has(id):
		return Materials.count(id)
	return int(g.player.ammo.get(id, 0))


static func owned(g: Game, id: String) -> int:
	return Bag.count(id) if Goods.ITEMS.has(id) else gear_count(g, id) if Goods.GEAR.has(id) else 0


## Vende n de uma vez. Devolve as moedas recebidas (0 se nao havia tantos).
static func sell(g: Game, id: String, n: int) -> int:
	if n < 1 or owned(g, id) < n:
		return 0
	if Goods.ITEMS.has(id):
		Bag.take(id, n)
	elif id == "remedio":
		g.remedies -= n
		g.controls.heal_count = g.remedies
	elif Arms.ITEMS.has(id):
		Materials.found["machado"] = true  # vendido: nao volta a aparecer no navio
		if Arms.wielded == id:
			g.player.wield(Arms.KATANA)
		Arms.owned.erase(id)
	elif Materials.ITEMS.has(id):
		Materials.have[id] = Materials.count(id) - n
	else:
		g.player.ammo[id] = int(g.player.ammo[id]) - n
		if int(g.player.ammo[id]) <= 0 and g.player.equipped == id:
			g.player.unequip()
	var gain := Goods.price(id) * n
	Bag.earn(gain)
	g._update_throw_ui()
	SaveGame.write(g)
	return gain


## O que o botao "vender os comuns" leva: so coisas da bolsa, nunca armas nem ervas.
static func commons() -> Array:
	return Goods.ITEMS.keys().filter(func(id: String) -> bool: return Goods.rare(id) == Goods.COMMON and Bag.count(id) > 0)


static func special(id: String) -> bool:
	return Goods.rare(id) >= Goods.RARE


# ------------------------------------------------------------------ tela

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	layer = 5
	bold = Inventory.font("forte")
	body = Inventory.font("texto")
	title = Inventory.font("titulo")
	shown = Bag.coins
	_frame_him()
	_build()
	fill()
	merchant.greet()
	say(EMPTY if cards.is_empty() else HELLO.pick_random())
	root.modulate.a = 0.0
	create_tween().tween_property(root, "modulate:a", 1.0, 0.25)


## A camera vai para a frente da banca, com o velho na metade esquerda.
func _frame_him() -> void:
	cam = Camera3D.new()
	cam.fov = 44.0
	cam.near = 0.05
	cam.far = 400.0
	merchant.add_child(cam)
	cam.position = Vector3(0.5, 1.72, 2.55)
	cam.look_at(merchant.to_global(Vector3(1.62, 1.5, -1.0)))
	cam.make_current()
	game.player.visible = false
	game.hud.visible = false


func label(text: String, px: int, color := Inventory.PAPER, f: Font = null) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_override("font", f if f else body)
	l.add_theme_font_size_override("font_size", px)
	l.add_theme_color_override("font_color", color)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


## Botao dourado, para as moedas.
static func gild(b: Button, f: Font, px: int) -> void:
	Inventory.dress(b, f, px, "cheio")
	for s in ["normal", "hover", "pressed", "disabled"]:
		var x := (b.get_theme_stylebox(s) as StyleBoxFlat).duplicate() as StyleBoxFlat
		x.bg_color = {"pressed": Color(1.0, 0.9, 0.62), "disabled": Color(0.9, 0.7, 0.35, 0.14)}.get(s, Color(0.95, 0.74, 0.34))
		x.set_corner_radius_all(7)
		b.add_theme_stylebox_override(s, x)
	for c in ["font_color", "font_hover_color", "font_pressed_color"]:
		b.add_theme_color_override(c, Color(0.16, 0.07, 0.02))


func _build() -> void:
	root = Control.new()
	root.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	root.mouse_filter = Control.MOUSE_FILTER_STOP
	add_child(root)
	# fundo escuro a direita, com uma barra de azulejo na beira
	var dark := ColorRect.new()
	dark.color = Color(0.045, 0.03, 0.06, 0.93)
	_right(dark, 0.42)
	root.add_child(dark)
	var tiles := TextureRect.new()
	tiles.texture = load(Goods.DIR + "zellige_cor.jpg")
	tiles.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	tiles.stretch_mode = TextureRect.STRETCH_TILE
	tiles.texture_repeat = CanvasItem.TEXTURE_REPEAT_ENABLED
	tiles.scale = Vector2(0.18, 0.18)
	tiles.mouse_filter = Control.MOUSE_FILTER_IGNORE
	dark.add_child(tiles)
	dark.resized.connect(func(): tiles.size = Vector2(128, dark.size.y / 0.18))
	for x: float in [0.0, 23.0]:
		var line := ColorRect.new()
		line.color = Color(0.86, 0.62, 0.26)
		line.position.x = x
		line.size.x = 2
		line.anchor_bottom = 1.0
		line.mouse_filter = Control.MOUSE_FILTER_IGNORE
		dark.add_child(line)
	# a fala do velho, embaixo, a esquerda
	var shade := TextureRect.new()
	var fall := GradientTexture2D.new()
	fall.gradient = Gradient.new()
	fall.gradient.colors = [Color(0.02, 0.01, 0.03, 0.0), Color(0.02, 0.01, 0.03, 0.86)]
	fall.fill_to = Vector2(0, 1)
	shade.texture = fall
	shade.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	shade.mouse_filter = Control.MOUSE_FILTER_IGNORE
	shade.anchor_right = 0.42
	shade.anchor_top = 0.66
	shade.anchor_bottom = 1.0
	root.add_child(shade)
	var left := int(game.controls._safe_left)
	var words := VBoxContainer.new()
	words.anchor_right = 0.42
	words.anchor_top = 1.0
	words.anchor_bottom = 1.0
	words.offset_left = 40 + left
	words.offset_right = -28
	words.offset_top = -148
	words.offset_bottom = -20
	words.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(words)
	words.add_child(label("O velho do mercado", 20, GOLD, bold))
	speech = label("", 27)
	speech.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	words.add_child(speech)

	var pad := MarginContainer.new()
	_right(pad, 0.42)
	pad.add_theme_constant_override("margin_left", 46)
	pad.add_theme_constant_override("margin_right", 26 + int(game.controls._safe_right))
	pad.add_theme_constant_override("margin_top", 14)
	pad.add_theme_constant_override("margin_bottom", 18)
	pad.mouse_filter = Control.MOUSE_FILTER_IGNORE
	root.add_child(pad)
	var all := VBoxContainer.new()
	all.add_theme_constant_override("separation", 10)
	pad.add_child(all)
	all.add_child(_head())
	var scroll := ScrollContainer.new()
	scroll.name = "Rolo"
	scroll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	scroll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER
	scroll.scroll_deadzone = 14
	scroll.size_flags_vertical = Control.SIZE_EXPAND_FILL
	all.add_child(scroll)
	grid = GridContainer.new()
	grid.add_theme_constant_override("h_separation", 8)
	grid.add_theme_constant_override("v_separation", 8)
	grid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	scroll.add_child(grid)
	scroll.resized.connect(func(): grid.columns = maxi(int((scroll.size.x + 8) / (GoodsCard.SIDE.x + 8)), 1))
	nothing = label("Nada para vender ainda.\n\nPesque nos rios, vença inimigos e olhe bem o chão,\nas cavernas e o fundo da água.", 24, Inventory.DIM.lightened(0.2))
	nothing.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	nothing.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	nothing.size_flags_vertical = Control.SIZE_EXPAND_FILL
	all.add_child(nothing)
	detail = _detail()
	all.add_child(detail)


func _right(c: Control, from: float) -> void:
	c.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	c.anchor_left = from
	c.offset_left = 0


func _head() -> Control:
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 12)
	h.add_child(label("Vender", 40, Inventory.PAPER, title))
	var gap := Control.new()
	gap.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	h.add_child(gap)
	var c := TextureRect.new()
	c.texture = GoodsCard.picture(Goods.COINS)
	c.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	c.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	c.custom_minimum_size = Vector2(54, 54)
	h.add_child(c)
	purse = label(str(Bag.coins), 34, GOLD, bold)
	h.add_child(purse)
	var x := Button.new()
	x.name = "Fechar"
	x.text = "×"
	x.custom_minimum_size = Vector2(72, 60)
	Inventory.dress(x, body, 46, "solto")
	x.pressed.connect(close)
	h.add_child(x)
	return h


## Embaixo: o item escolhido, quantos e o botao de vender.
func _detail() -> Control:
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 10)
	var line := ColorRect.new()
	line.color = Color(GOLD, 0.35)
	line.custom_minimum_size.y = 1
	box.add_child(line)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 16)
	box.add_child(h)
	photo = TextureRect.new()
	photo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	photo.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	photo.custom_minimum_size = Vector2(128, 128)
	h.add_child(photo)
	var words := VBoxContainer.new()
	words.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	words.add_theme_constant_override("separation", 1)
	h.add_child(words)
	kind_l = label("", 19, GOLD, bold)
	words.add_child(kind_l)
	name_l = label("", 32, Inventory.PAPER, title)
	words.add_child(name_l)
	about_l = label("", 20, Color(0.8, 0.82, 0.9))
	about_l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	about_l.custom_minimum_size.y = 54
	words.add_child(about_l)
	var foot := HBoxContainer.new()
	foot.add_theme_constant_override("separation", 10)
	box.add_child(foot)
	less = _step("Menos", "−", func(): _amount(many - 1))
	foot.add_child(less)
	count_l = label("1", 28, Inventory.PAPER, bold)
	count_l.custom_minimum_size = Vector2(52, 64)
	count_l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	count_l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	foot.add_child(count_l)
	more = _step("Mais", "+", func(): _amount(many + 1))
	foot.add_child(more)
	all_b = _step("Tudo", "Todos", func(): _amount(owned(game, picked)))
	all_b.custom_minimum_size.x = 96
	all_b.add_theme_font_size_override("font_size", 22)
	foot.add_child(all_b)
	sell_b = Button.new()
	sell_b.name = "Vender"
	sell_b.custom_minimum_size = Vector2(0, 64)
	sell_b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	gild(sell_b, bold, 25)
	sell_b.pressed.connect(_sell)
	foot.add_child(sell_b)
	common_b = Button.new()
	common_b.name = "VenderComuns"
	common_b.custom_minimum_size = Vector2(0, 54)
	Inventory.dress(common_b, bold, 21)
	common_b.pressed.connect(_sell_commons)
	box.add_child(common_b)
	return box


func _step(id: String, text: String, does: Callable) -> Button:
	var b := Button.new()
	b.name = id
	b.text = text
	b.custom_minimum_size = Vector2(64, 64)
	Inventory.dress(b, bold, 30)
	b.pressed.connect(func():
		does.call()
		game.sound.sfx.ui("ui_accept"))
	return b


# ------------------------------------------------------------------ uso

func fill() -> void:
	var have := stock(game)
	var ids := have.map(func(e: Array) -> String: return e[0])
	for id: String in cards.keys():
		if id not in ids:
			cards[id].queue_free()
			cards.erase(id)
	var i := 0
	for e: Array in have:
		if not cards.has(e[0]):
			var c := GoodsCard.new()
			c.name = "Item_" + e[0]
			c.bold = bold
			c.coin_tex = GoodsCard.picture(Goods.COINS)
			var id: String = e[0]
			c.pressed.connect(func():
				pick(id)
				game.sound.sfx.ui("ui_accept"))
			grid.add_child(c)
			cards[id] = c
		cards[e[0]].show_item(e[0], e[1], Goods.price(e[0]))
		grid.move_child(cards[e[0]], i)
		i += 1
	if not cards.has(picked):
		picked = ids[0] if not ids.is_empty() else ""
		many = 1
	grid.get_parent().visible = picked != ""
	detail.visible = picked != ""
	nothing.visible = picked == ""
	_amount(many)


func pick(id: String) -> void:
	picked = id
	many = 1
	_amount(1)
	if Goods.ITEMS.has(id):
		say(PICK[Goods.ITEMS[id]["kind"]])
	elif Arms.ITEMS.has(id) or Materials.ITEMS.has(id):
		say(RARE_DEAL)


func _amount(n: int) -> void:
	sure = 0.0
	if picked == "":
		return
	var top := owned(game, picked)
	many = clampi(n, 1, maxi(top, 1))
	for id: String in cards:
		cards[id].chosen = id == picked
	photo.texture = GoodsCard.picture(picked)
	name_l.text = Goods.title(picked)
	var item: Dictionary = Goods.ITEMS.get(picked, {})
	var kind := ""
	if item:
		kind = item["kind"]
		about_l.text = item["about"]
	elif Arms.ITEMS.has(picked) or Materials.ITEMS.has(picked):
		var d: Dictionary = Arms.ITEMS.get(picked, Materials.ITEMS.get(picked, {}))
		kind = d["kind"]
		about_l.text = d["about"]
	else:
		kind = Inventory.ABOUT[picked][0]
		about_l.text = Inventory.ABOUT[picked][1]
	kind_l.text = "%s  ·  %s" % [Goods.RARITY[Goods.rare(picked)], kind]
	kind_l.add_theme_color_override("font_color", Goods.TINT[Goods.rare(picked)])
	count_l.text = str(many)
	less.disabled = many <= 1
	more.disabled = many >= top
	all_b.disabled = many >= top
	_price_tag()
	var sum := 0
	for id: String in commons():
		sum += Goods.price(id) * Bag.count(id)
	common_b.visible = sum > 0
	common_b.text = "Vender todos os comuns da bolsa por %d" % sum


func _price_tag() -> void:
	sell_b.text = ("Vender mesmo por %d?" if sure > 0.0 else "Vender por %d") % (Goods.price(picked) * many)


func _sell() -> void:
	if special(picked) and sure <= 0.0:  # raro pede um segundo toque
		sure = 4.0
		_price_tag()
		merchant.refuse()
		say(SURE)
		game.sound.sfx.ui("ui_accept")
		return
	var rare := special(picked)
	if sell(game, picked, many) == 0:
		game.sound.sfx.ui("ui_deny")
		return
	_paid(RARE_DEAL if rare else DEAL.pick_random())


func _sell_commons() -> void:
	var sum := 0
	for id: String in commons():
		sum += sell(game, id, Bag.count(id))
	if sum > 0:
		_paid(COMMON_DEAL)


func _paid(line: String) -> void:
	game.sound.sfx.ui("moedas")
	merchant.agree()
	many = 1
	fill()
	say(line if not cards.is_empty() else line + " Volte quando tiver mais.")


func say(text: String) -> void:
	speech.text = text
	speech.visible_ratio = 0.0
	said = 0.0


func _process(delta: float) -> void:
	said += delta
	speech.visible_ratio = minf(said * 42.0 / maxf(speech.text.length(), 1.0), 1.0)
	if sure > 0.0:
		sure -= delta
		if sure <= 0.0:
			_price_tag()
	if int(shown) != Bag.coins:  # o saldo sobe contando
		shown = move_toward(shown, Bag.coins, maxf(absf(Bag.coins - shown) * 5.0, 12.0) * delta)
		if absf(shown - Bag.coins) < 0.5:
			shown = Bag.coins
		purse.text = str(int(shown))


func _unhandled_input(e: InputEvent) -> void:
	if e.is_action_pressed("ui_cancel"):
		close()


func close() -> void:
	if is_queued_for_deletion():
		return
	merchant.bye()
	game.player.visible = true
	game.hud.visible = true
	game.rig.cam.make_current()
	cam.queue_free()
	closed.emit()
	queue_free()
