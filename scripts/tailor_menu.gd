class_name TailorMenu
extends ShopMenu
## Provador da alfaiataria. A esquerda, o samurai no estrado, diante da cortina de veludo;
## a direita, a folha do catalogo da Bellavalle (docs/catalogo), uma colecao por pagina.
## Quatro cores e so: vinho, pergaminho, ouro velho e tinta. Compra, preco e estado das
## pecas sao os do ShopMenu.

const INK := Color(0.15, 0.09, 0.07)
const FADED := Color(0.45, 0.35, 0.27)
const WINE := Color(0.4, 0.045, 0.085)
const RULE := Color(0.66, 0.48, 0.23)
const SHEET := Color(0.925, 0.865, 0.785)
const CREAM := Color(0.96, 0.905, 0.82)
const GOOD := Color(0.33, 0.37, 0.13)  # oliva: conversa com o ouro e o vinho
const HARMS := Color(0.63, 0.19, 0.12)  # tijolo
const TOP := 84.0  # altura do cabecalho da folha
const PAGES := {"tronco": "Tronco", "pernas": "Calças", "cintura": "Cintos e Faixas", "bracos": "Braços e Mãos", "pes": "Calçados", "cabeca": "Elmos e Chapéus", "rosto": "Máscaras", "costas": "Para as Costas", "amuleto": "Amuletos"}
## Enquadramento de cada aba: altura do olhar, altura que cabe na tela, giro do corpo.
const FRAME := {"traje": Vector3(0.68, 2.62, 0.35), "tronco": Vector3(1.05, 1.8, 0.35), "pernas": Vector3(0.52, 1.9, 0.4), "cintura": Vector3(0.84, 1.15, 0.3), "bracos": Vector3(0.95, 1.9, 0.5), "pes": Vector3(0.36, 1.6, 0.7), "cabeca": Vector3(1.36, 1.35, 0.45), "rosto": Vector3(1.4, 1.0, 0.3), "costas": Vector3(0.7, 2.7, 2.65), "amuleto": Vector3(0.86, 1.15, 0.35), "estandarte": Vector3(1.1, 3.15, 2.65), "bruma_cais": Vector3(0.98, 1.8, 0.4), "folha_seca": Vector3(0.98, 1.8, 0.4), "meia_capa": Vector3(0.98, 1.8, 0.4)}
const FOV := 24.0
## Uma linha de cada colecao, embaixo do titulo.
const MOTTO := {
	"Da casa": "O que esta casa costura desde sempre.",
	"Guarda da Cidade": "Quem vigia o cais, a ponte e a serra.",
	"Armaduras de Guerra": "Do outro lado do mar, atadas à mão.",
	"Armaduras Leves": "Para quem prefere não ser acertado.",
	"Armaduras Raras": "Uma de cada. Não se repete.",
	"Guerreiros da Rus": "Malha, escama e juramento.",
	"Cavaleiros do Norte": "Feitas para a sela e para o gelo.",
	"Escolas de Luta": "Cada mestre reconhece os seus.",
	"Trajes de Viagem": "Estrada, rio e montanha.",
	"Rotas da Rus": "Pelos rios largos, com carga ou sem.",
	"Inverno da Rus": "O frio também é um inimigo.",
	"Tronco": "Combine com a calça que quiser.",
	"Calças": "Do cais à serra, cada barra tem a sua poeira.",
	"Cintos e Faixas": "O que segura o resto no lugar.",
	"Braços e Mãos": "Onde a luta começa.",
	"Calçados": "O caminho se escolhe pelos pés.",
	"Elmos e Chapéus": "A cabeça primeiro.",
	"Máscaras": "Quem você quer ser hoje?",
	"Para as Costas": "O que os outros veem quando você vai embora.",
	"Amuletos": "Pequenos, e cada um com a sua mania.",
	"Elmos de Armadura": "Vieram com o traje, servem em qualquer um.",
}
const HELLO := {
	"traje": ["Entre. Folheie à vontade, prove sem pressa.", "Primeiro o corpo. O resto a gente enfeita."],
	"tronco": ["Peça solta também veste bem. Combine.", "Respire fundo. Agora solte. Cabe."],
	"pernas": ["Dobre o joelho. A costura aguenta.", "Calça curta não esconde pé lento."],
	"cintura": ["Um bom nó já salvou muita gente.", "Aperte até lembrar da postura."],
	"bracos": ["Mostre as mãos. Calos de espada, claro.", "Punho firme, tecido também."],
	"pes": ["Limpe os pés antes de provar, por favor.", "Sapato bom ninguém escuta."],
	"cabeca": ["Chapéu ou elmo? Depende de quem quer a sua cabeça.", "Meça duas vezes. Perca a cabeça nenhuma."],
	"rosto": ["Em Veneza, todo mundo é outra pessoa.", "Uma máscara diz mais que um rosto."],
	"costas": ["Vire-se. Isso. As costas também entram na sala.", "O caimento está nos ombros."],
	"amuleto": ["Não costuro sorte, mas vendo.", "Pequeno, sim. Inútil, nem sempre."],
}

var model: Samurai
var cam3: Camera3D
var flash: OmniLight3D
var turn := 0.35
var frame := FRAME["traje"] as Vector3
var rest := 9.0  # segundos desde o ultimo toque no samurai
var sheet: Sheet
var poster: Poster  # peca que ainda nao chegou: a figura da prancha no lugar da prova
var drape: ColorRect
var tabs_row: HBoxContainer
var tab_line: ColorRect
var purse: HBoxContainer
var heading: Label
var motto: Label
var shelf: Control  # figuras da pagina
var ficha: VBoxContainer
var turns := []  # setas de virar a pagina
var dots: Dots
var talk: Label
var plate: VBoxContainer
var cast: VBoxContainer  # efeitos da peca
var look: Glance
var scale_bar: Balance
var shown := {}  # o que o samurai do catalogo veste agora
var coins_shown := 0.0
var page := 0
var beat: Tween
var said: Tween
var slide: Tween
var turned := 0
var wide: Font  # titulo espacado, como nas pranchas
var from := 0.0  # onde o dedo tocou, para virar a pagina


func _ready() -> void:
	name = "Catalogo"
	process_mode = Node.PROCESS_MODE_ALWAYS
	visible = false
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	bold = Inventory.font("forte")
	body = Inventory.font("texto")
	title = Inventory.font("titulo")
	wide = Inventory.font("titulo")
	(wide as FontVariation).spacing_glyph = 3
	drape = ColorRect.new()
	drape.name = "Cortina"
	drape.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	drape.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var velvet := ShaderMaterial.new()
	velvet.shader = Shader.new()
	velvet.shader.code = VELVET
	drape.material = velvet
	add_child(drape)
	_stage()
	view = TextureRect.new()
	view.name = "Prova"
	view.texture = stage.get_texture()
	view.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	view.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	view.gui_input.connect(_touch_model)
	add_child(view)
	var dusk := TextureRect.new()  # a barra escurece para a fala ficar legivel
	dusk.name = "Penumbra"
	var g := GradientTexture2D.new()
	g.gradient = Gradient.new()
	g.gradient.set_color(0, Color(0.05, 0.01, 0.015, 0.0))
	g.gradient.set_color(1, Color(0.05, 0.01, 0.015, 1.0))
	g.gradient.set_offset(1, 0.55)
	g.fill_to = Vector2(0, 1)
	dusk.texture = g
	dusk.mouse_filter = Control.MOUSE_FILTER_IGNORE
	dusk.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	dusk.offset_top = -190
	add_child(dusk)
	poster = Poster.new()
	poster.name = "Prancha"
	poster.menu = self
	add_child(poster)
	_speech()
	sheet = Sheet.new()
	sheet.menu = self
	add_child(sheet)
	shelf = Control.new()
	shelf.name = "Pagina"
	shelf.mouse_filter = Control.MOUSE_FILTER_PASS
	shelf.gui_input.connect(_touch_page)
	add_child(shelf)
	_head()
	_ficha()
	_top()
	resized.connect(_lay)
	_lay()


## Lugar de tudo, em qualquer largura de tela. O que sobra num celular comprido vai
## metade para o provador e metade para a folha.
func _lay() -> void:
	if size.x < 100.0 or bar == null:
		return
	var l := float(game.controls._safe_left)
	var r := size.x - float(game.controls._safe_right)
	var spare := maxf(r - l - 1280.0, 0.0)
	var h := size.y
	var x := l + 408.0 + spare * 0.5
	sheet.position = Vector2(x, 14)
	sheet.size = Vector2(r - 14.0 - x, h - 28.0)
	var w := sheet.size.x
	tabs_row.position = Vector2(x + 78, 24)
	tabs_row.size = Vector2(minf(w - 78 - 84, 860), 66)
	bar.position = Vector2(x + w - 80, 24)
	bar.size = Vector2(62, 62)
	var fw := 262.0 + spare * 0.15
	var sw := w - fw - 80.0
	var y := 14.0 + TOP + 12.0
	heading.position = Vector2(x + 24 + 56, y)
	heading.size = Vector2(sw - 112, 34)
	motto.position = Vector2(x + 24, y + 34)
	motto.size = Vector2(sw, 26)
	(turns[0] as Control).position = Vector2(x + 24, y - 2)
	(turns[1] as Control).position = Vector2(x + 24 + sw - 60, y - 2)
	dots.position = Vector2(x + 24, y + 64)
	dots.size = Vector2(sw, 14)
	shelf.position = Vector2(x + 24, y + 86)
	shelf.size = Vector2(sw, h - 14 - 22 - shelf.position.y)
	ficha.position = Vector2(x + w - 28 - fw, y + 2)
	ficha.size = Vector2(fw, h - 14 - 24 - ficha.position.y)
	view.position = Vector2(0, 0)
	view.size = Vector2(x + 6, h)
	poster.position = Vector2(l + 58 + spare * 0.12, 92)
	poster.size = Vector2(x - 58 - spare * 0.12 - poster.position.x, h - 92 - 132)
	plate.position = Vector2(l + 26, h - 112)
	plate.size = Vector2(x - l - 52, 98)
	purse.position = Vector2(l + 26, 22)
	purse.size = Vector2(200, 40)
	(drape.material as ShaderMaterial).set_shader_parameter("spot", Vector2((x * 0.5) / size.x, 0.5))
	(drape.material as ShaderMaterial).set_shader_parameter("ratio", size.x / size.y)
	stage.size = Vector2i(view.size * minf(1.5, 1080.0 / view.size.y))
	if visible and not rows.is_empty():
		_fill()
		refresh()


## Cortina de veludo com um foco de luz atras do samurai.
const VELVET := """shader_type canvas_item;
uniform vec2 spot = vec2(0.17, 0.5);
uniform float ratio = 1.78;
void fragment() {
	vec2 p = vec2(UV.x * ratio, UV.y);
	float sway = p.x + 0.012 * sin(UV.y * 3.0 + p.x * 9.0);
	float fold = 0.5 + 0.5 * sin(sway * 46.0 + 1.7 * sin(sway * 11.0));
	fold = pow(fold, 1.6);
	vec2 d = (p - vec2(spot.x * ratio, spot.y)) * vec2(1.25, 0.95);
	float glow = exp(-dot(d, d) * 5.5);
	vec3 c = mix(vec3(0.045, 0.008, 0.014), vec3(0.2, 0.026, 0.045), fold);
	c *= 0.45 + 1.35 * glow;
	c += vec3(0.1, 0.045, 0.02) * glow * 0.6;
	c *= 1.0 - 0.55 * smoothstep(0.78, 1.0, UV.y);
	COLOR = vec4(c, 1.0);
}
"""


func _stage() -> void:
	stage = SubViewport.new()
	stage.own_world_3d = true
	stage.transparent_bg = true
	stage.msaa_3d = Viewport.MSAA_4X
	stage.size = Vector2i(560, 1280)
	stage.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(stage)
	WeaponView.lights(stage)
	for lamp in stage.find_children("*", "Light3D", true, false):  # luz de vela, nao de lua
		(lamp as Light3D).light_color = (lamp as Light3D).light_color.lerp(Color(1.0, 0.86, 0.68), 0.85)
	model = Samurai.new()
	stage.add_child(model)
	model.set_arm(Arms.HANDS)
	model.process_mode = Node.PROCESS_MODE_DISABLED
	# estrado redondo com friso dourado
	for q: Array in [[0.55, 0.1, -0.05, Color(0.17, 0.08, 0.045)], [0.56, 0.018, -0.012, Color(0.62, 0.42, 0.16)], [0.5, 0.012, 0.0, Color(0.16, 0.02, 0.03)], [0.62, 0.07, -0.13, Color(0.1, 0.045, 0.03)], [0.63, 0.012, -0.13, Color(0.45, 0.3, 0.12)]]:
		var mi := MeshInstance3D.new()
		var cy := CylinderMesh.new()
		cy.top_radius = q[0]
		cy.bottom_radius = q[0]
		cy.height = q[1]
		cy.radial_segments = 48
		var m := StandardMaterial3D.new()
		m.albedo_color = q[3]
		m.roughness = 0.6
		cy.material = m
		mi.mesh = cy
		mi.position.y = q[2] - q[1] * 0.5 + 0.002
		stage.add_child(mi)
	var warm := OmniLight3D.new()
	warm.position = Vector3(1.2, 1.9, 2.0)
	warm.omni_range = 5.0
	warm.light_color = Color(1.0, 0.76, 0.5)
	warm.light_energy = 1.3
	stage.add_child(warm)
	flash = OmniLight3D.new()
	flash.position = Vector3(0, 1.3, 1.4)
	flash.omni_range = 4.0
	flash.light_color = Color(1.0, 0.85, 0.6)
	flash.light_energy = 0.0
	stage.add_child(flash)
	cam3 = Camera3D.new()
	cam3.fov = FOV
	stage.add_child(cam3)
	cam3.current = true
	_aim(1.0)
	# o ShopMenu espera uma vitrine: aqui ela so guarda a peca escolhida
	piece = WeaponView.new()
	piece.visible = false
	piece.process_mode = Node.PROCESS_MODE_DISABLED
	stage.add_child(piece)


# ------------------------------------------------------------------ montagem

func _button(text: String, px: int) -> Button:
	var b := Button.new()
	b.text = text
	Inventory.dress(b, title, px, "solto")
	for q in ["font_color", "font_hover_color", "font_pressed_color"]:
		b.add_theme_color_override(q, INK)
	b.add_theme_color_override("font_disabled_color", Color(FADED, 0.35))
	return b


## Titulo da colecao entre as setas, com a frase dela e as marcas das paginas.
func _head() -> void:
	heading = _label("", 25, INK, wide)
	heading.name = "Colecao"
	heading.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	heading.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	add_child(heading)
	motto = _label("", 18, FADED, body)
	motto.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	add_child(motto)
	dots = Dots.new()
	dots.menu = self
	add_child(dots)
	for s: int in [-1, 1]:
		var b := _button("", 30)
		b.name = "Anterior" if s < 0 else "Proxima"
		b.size = Vector2(60, 64)
		var c := Chevron.new()
		c.way = s
		b.add_child(c)
		b.pressed.connect(flip.bind(s))
		add_child(b)
		turns.append(b)


func _top() -> void:
	tabs_row = HBoxContainer.new()
	tabs_row.name = "Abas"
	tabs_row.add_theme_constant_override("separation", 0)
	tabs_row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(tabs_row)
	tab_line = ColorRect.new()
	tab_line.color = WINE
	tab_line.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(tab_line)
	bar = HBoxContainer.new()
	bar.name = "Sair"
	bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var x := _button("×", 40)
	x.name = "Fechar"
	x.custom_minimum_size = Vector2(62, 62)
	x.pressed.connect(func(): closed.emit())
	bar.add_child(x)
	add_child(bar)
	purse = HBoxContainer.new()
	purse.name = "Bolsa"
	purse.mouse_filter = Control.MOUSE_FILTER_IGNORE
	purse.add_theme_constant_override("separation", 10)
	purse.add_child(Coin.new())
	purse_l = _label("0", 28, CREAM, bold)
	purse_l.name = "Moedas"
	purse.add_child(purse_l)
	add_child(purse)


## Uma aba para cada lugar do corpo; um fio de vinho marca a aberta.
func _tabs() -> void:
	for c in tabs_row.get_children():
		tabs_row.remove_child(c)
		c.queue_free()
	tabs.clear()
	for q: Array in TAILOR_TABS:
		var b := _button(q[1], 19)
		b.name = "Aba_" + q[0]
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		b.size_flags_stretch_ratio = title.get_string_size(q[1], HORIZONTAL_ALIGNMENT_LEFT, -1, 19).x + 14.0  # folga igual entre os nomes
		b.custom_minimum_size.y = 66
		for s in ["normal", "hover", "pressed"]:
			b.add_theme_stylebox_override(s, StyleBoxEmpty.new())
		b.pressed.connect(func():
			game.sound.sfx.ui("ui_accept")
			show_tab(q[0]))
		tabs_row.add_child(b)
		tabs[q[0]] = b


## Ficha da peca, a direita da folha.
func _ficha() -> void:
	ficha = VBoxContainer.new()
	ficha.name = "Ficha"
	ficha.add_theme_constant_override("separation", 5)
	ficha.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(ficha)
	kind_l = _label("", 18, WINE, bold)
	ficha.add_child(kind_l)
	name_l = _label("", 31, INK, title)
	name_l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	name_l.add_theme_constant_override("line_spacing", -7)
	ficha.add_child(name_l)
	cast = VBoxContainer.new()
	cast.name = "Efeitos"
	cast.add_theme_constant_override("separation", 3)
	cast.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ficha.add_child(cast)
	var gap := Control.new()
	gap.size_flags_vertical = Control.SIZE_EXPAND_FILL
	gap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ficha.add_child(gap)
	look = Glance.new()
	look.menu = self
	look.custom_minimum_size.y = 138
	look.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ficha.add_child(look)
	scale_bar = Balance.new()
	scale_bar.menu = self
	scale_bar.custom_minimum_size.y = 60
	scale_bar.mouse_filter = Control.MOUSE_FILTER_IGNORE
	ficha.add_child(scale_bar)
	buy = Button.new()
	buy.name = "Comprar"
	buy.custom_minimum_size = Vector2(0, 66)
	buy.clip_text = true
	Inventory.dress(buy, bold, 24, "cheio")
	for s in ["normal", "hover", "pressed", "disabled"]:
		var x := buy.get_theme_stylebox(s).duplicate() as StyleBoxFlat
		x.set_corner_radius_all(2)
		x.bg_color = WINE if s in ["normal", "hover"] else (WINE.lightened(0.15) if s == "pressed" else Color(FADED, 0.16))
		x.content_margin_left = 6
		x.content_margin_right = 6
		buy.add_theme_stylebox_override(s, x)
	for q in ["font_color", "font_hover_color", "font_pressed_color"]:
		buy.add_theme_color_override(q, Color(0.98, 0.93, 0.86))
	buy.add_theme_color_override("font_disabled_color", FADED)
	buy.pressed.connect(func():
		if state(picked) == "tem":
			wear(picked)
		else:
			purchase(picked))
	ficha.add_child(buy)


## O que ela diz, aos pes do samurai.
func _speech() -> void:
	plate = VBoxContainer.new()
	plate.name = "Fala"
	plate.mouse_filter = Control.MOUSE_FILTER_IGNORE
	plate.add_theme_constant_override("separation", 0)
	plate.alignment = BoxContainer.ALIGNMENT_CENTER
	talk = _label("", 20, CREAM, body)
	talk.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	talk.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	talk.add_theme_constant_override("line_spacing", -3)
	plate.add_child(talk)
	var who := _label("A alfaiate", 17, RULE.lightened(0.15), body)
	who.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	plate.add_child(who)
	add_child(plate)


func say(line: String) -> void:
	if talk.text == "“%s”" % line:
		return
	talk.text = "“%s”" % line
	talk.visible_ratio = 0.0
	if said:
		said.kill()
	said = create_tween()
	said.tween_property(talk, "visible_ratio", 1.0, minf(line.length() * 0.022, 1.3))


# ------------------------------------------------------------------ paginas

## As paginas de uma aba: [titulo, pecas].
func book(id: String) -> Array:
	if id == "traje":
		return Wardrobe.BOOK
	var out := []
	var all := _stock(id)
	var own := all.filter(func(g: String) -> bool: return Wardrobe.ITEMS[g].has("set"))
	all = all.filter(func(g: String) -> bool: return not g in own)
	for i in range(0, all.size(), 6):
		out.append([PAGES[id], all.slice(i, i + 6)])
	for i in range(0, own.size(), 6):
		out.append(["Elmos de Armadura", own.slice(i, i + 6)])
	return out


func open(on: bool) -> void:
	visible = on
	stage.render_target_update_mode = SubViewport.UPDATE_ALWAYS if on else SubViewport.UPDATE_DISABLED
	model.process_mode = Node.PROCESS_MODE_INHERIT if on else Node.PROCESS_MODE_DISABLED
	get_viewport().disable_3d = false
	if not on:
		return
	coins_shown = Purse.coins
	model.own_katana(Arms.has(Arms.KATANA))
	shown = {}
	_tabs()
	_lay()
	show_tab("traje")
	modulate.a = 0.0
	var show := create_tween()
	show.tween_property(self, "modulate:a", 1.0, 0.2)
	show.tween_callback(func(): get_viewport().disable_3d = visible)  # a cortina cobre a vila inteira


func show_tab(id: String) -> void:
	tab = id
	for t: String in tabs:
		for q in ["font_color", "font_hover_color", "font_pressed_color"]:
			(tabs[t] as Button).add_theme_color_override(q, WINE if t == id else FADED)
	turned += 1
	say(HELLO[id][turned % 2])
	# abre na pagina do que ele esta vestindo
	var on: String = Wardrobe.worn.get(id, "")
	page = maxi(_page_of(on), 0)
	_fill()
	pick(on if on in rows else rows.keys()[0])


func _page_of(id: String) -> int:
	var all := book(tab)
	for i in all.size():
		if id in all[i][1]:
			return i
	return -1


func flip(way: int) -> void:
	var n := book(tab).size()
	if n < 2:
		return
	page = posmod(page + way, n)
	game.sound.sfx.ui("ui_accept")
	_fill()
	if slide:
		slide.kill()
	var home := sheet.position.x + 24.0
	shelf.position.x = home + 46.0 * way  # a pagina chega deslizando
	slide = create_tween()
	slide.tween_property(shelf, "position:x", home, 0.2).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_CUBIC)
	pick(rows.keys()[0])


## Desenha a pagina: tres figuras em pe (trajes) ou duas filas de tres pecas.
func _fill() -> void:
	for c in shelf.get_children():
		shelf.remove_child(c)
		c.queue_free()
	rows.clear()
	var all := book(tab)
	page = clampi(page, 0, all.size() - 1)
	var items: Array = all[page][1]
	heading.text = (all[page][0] as String).to_upper()
	motto.text = MOTTO.get(all[page][0], "")
	dots.count = all.size()
	dots.now = page
	dots.queue_redraw()
	for b: Control in turns:
		b.visible = all.size() > 1
	var tall := items.size() <= 3
	const GAP := 12.0
	var cell := Vector2((shelf.size.x - GAP * 2.0) / 3.0, shelf.size.y if tall else (shelf.size.y - GAP) / 2.0)
	for i in items.size():
		_figure(items[i], Rect2(Vector2((cell.x + GAP) * (i % 3), (cell.y + GAP) * (i / 3)), cell), tall, i)


## Cartao: a figura num nicho claro e, embaixo, a tarja com nome e preco. O escolhido
## ganha tarja vinho e moldura dourada.
func _figure(g: String, at: Rect2, tall: bool, i: int) -> void:
	var b := Button.new()
	b.name = "Item_" + g
	b.mouse_filter = Control.MOUSE_FILTER_PASS
	Inventory.dress(b, body, 18, "solto")
	for s in ["normal", "hover", "pressed"]:
		b.add_theme_stylebox_override(s, StyleBoxEmpty.new())
	b.position = at.position
	b.size = at.size
	b.pressed.connect(func():
		if g != picked:
			game.sound.sfx.ui("ui_accept")
			pick(g))
	var low := 84.0 if tall else 64.0
	var mark := Mark.new()
	mark.low = low
	b.add_child(mark)
	var art := TextureRect.new()
	art.texture = icon(g)
	art.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	art.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	art.mouse_filter = Control.MOUSE_FILTER_IGNORE
	art.position = Vector2(8, 10)
	art.size = Vector2(at.size.x - 16, at.size.y - low - 20)
	art.pivot_offset = art.size / 2.0
	b.add_child(art)
	var y := at.size.y - low
	var l := _label(info(g)["name"], 19 if tall else 18, INK, title if tall else body)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART  # antes do tamanho, senao o texto alarga o cartao
	l.add_theme_constant_override("line_spacing", -6)
	l.position = Vector2(6, y + 4)
	l.size = Vector2(at.size.x - 12, low - 36)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	b.add_child(l)
	var cost := HBoxContainer.new()
	cost.position = Vector2(0, at.size.y - 32)
	cost.size = Vector2(at.size.x, 24)
	cost.alignment = BoxContainer.ALIGNMENT_CENTER
	cost.mouse_filter = Control.MOUSE_FILTER_IGNORE
	cost.add_theme_constant_override("separation", 4)
	var coin := Coin.new()
	coin.custom_minimum_size = Vector2(20, 20)
	coin.small = true
	cost.add_child(coin)
	var r := _label("", 18, INK, bold)
	cost.add_child(r)
	b.add_child(cost)
	shelf.add_child(b)
	rows[g] = [b, r, coin, mark, art, l]
	b.modulate.a = 0.0
	create_tween().tween_property(b, "modulate:a", 1.0, 0.18).set_delay(0.05 * i)


func _touch_page(e: InputEvent) -> void:
	if e is InputEventScreenTouch:
		if e.pressed:
			from = e.position.x
		elif absf(e.position.x - from) > 90.0:
			flip(-1 if e.position.x > from else 1)


# ------------------------------------------------------------------ prova

func pick(id: String) -> void:
	if id != "" and not rows.has(id):
		page = maxi(_page_of(id), 0)
		_fill()
	var fresh := id != picked or shown.is_empty()
	picked = id
	piece.id = id
	frame = FRAME.get(id, FRAME[tab])
	if fresh:
		rest = 0.0
		turn = frame.z
		var line: String = {"breve": "Esse ainda está na mesa de corte. Volte outro dia.", "caro": "Prove à vontade. Provar não custa."}.get(state(id), "")
		if line != "":
			say(line)
	refresh()


func refresh() -> void:
	if picked == "":
		return
	for g: String in rows:
		var s := state(g)
		var r: Label = rows[g][1]
		var on := s == "tem" and Wardrobe.on(g)
		(rows[g][2] as Control).visible = s in ["pode", "caro"]
		r.text = "em breve" if s == "breve" else ("vestindo" if on else "é seu") if s == "tem" else str(info(g)["price"])
		var here := g == picked
		r.add_theme_color_override("font_color", CREAM if here else (WINE if on else (INK if s == "pode" else FADED)))
		(rows[g][5] as Label).add_theme_color_override("font_color", CREAM if here else INK)
		(rows[g][3] as Mark).on = here
		(rows[g][4] as Control).scale = Vector2.ONE * (1.0 if here else 0.94)
	# o samurai prova por cima do que ja usa
	var st := state(picked)
	var set := Wardrobe.with(picked) if st != "breve" else Wardrobe.worn.duplicate()
	var helm := picked + Wardrobe.HELM
	if st in ["pode", "caro"] and Wardrobe.ITEMS.has(helm) and Wardrobe.ready(helm):
		set["cabeca"] = helm  # a armadura se prova completa
	if set != shown:
		var had := not shown.is_empty()
		shown = set
		Garments.dress(model, set)
		if had:
			model.rotation.y -= 1.9  # da uma volta para mostrar
			_blink(2.2)
	view.visible = st != "breve"
	poster.visible = not view.visible
	if poster.visible and poster.art != icon(picked):
		poster.art = icon(picked)
		poster.modulate.a = 0.0
		create_tween().tween_property(poster, "modulate:a", 1.0, 0.25)
	var d := info(picked)
	kind_l.text = ("%s  ·  " % d["code"] if d.has("code") else "") + Wardrobe.kind(picked)
	name_l.text = d["name"]
	_marks()
	look.rows = Wardrobe.rows(Wardrobe.with(picked))
	look.mine = Wardrobe.rows()
	scale_bar.want = Wardrobe.weight(Wardrobe.with(picked))
	scale_bar.now = Wardrobe.weight()
	var price := int(d["price"])
	var on := Wardrobe.on(picked)
	var last := on and picked == Wardrobe.START
	buy.disabled = last or st in ["caro", "breve"]
	match st:
		"tem":
			buy.text = "Vestindo" if last else ("Tirar" if on else "Vestir")
		"breve":
			buy.text = "Ainda na costura"
		"caro":
			buy.text = "Faltam %d moedas" % (price - Purse.coins)
		_:
			buy.text = "Comprar por %d" % price


func _marks() -> void:
	for c in cast.get_children():
		cast.remove_child(c)
		c.queue_free()
	var list := Wardrobe.marks(picked)
	if Wardrobe.ITEMS[picked].has("helm"):
		list.append(["Vem com o elmo", true])
	for m: Array in list:
		var h := HBoxContainer.new()
		h.mouse_filter = Control.MOUSE_FILTER_IGNORE
		h.add_theme_constant_override("separation", 8)
		var a := Arrow.new()
		a.good = m[1]
		h.add_child(a)
		var l := _label(m[0], 18, GOOD if m[1] else HARMS, body)
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		l.add_theme_constant_override("line_spacing", -4)
		h.add_child(l)
		cast.add_child(h)


func wear(id: String) -> void:
	super(id)
	_blink(2.6)
	say("Assim está melhor." if Wardrobe.on(id) else "Tirou? Eu guardo aqui na sua medida.")


func purchase(id: String, whole := false) -> bool:
	var ok := super(id, whole)
	if ok:
		_blink(5.0)
		say(["Caiu como uma luva. E a luva também é minha.", "Bainha feita. Tente não sangrar nela.", "Ótima escolha. Vista já, que o mundo repara."][Wardrobe.owned.size() % 3])
	elif state(id) == "caro":
		say("Seda não se paga com promessa. Volte com moedas.")
	return ok


func _blink(k: float) -> void:
	if beat:
		beat.kill()
	flash.light_energy = k
	beat = create_tween()
	beat.tween_property(flash, "light_energy", 0.0, 0.6).set_ease(Tween.EASE_OUT)


## O dedo gira o samurai.
func _touch_model(e: InputEvent) -> void:
	if e is InputEventScreenDrag:
		turn += e.relative.x * 0.012
		rest = 0.0


func _aim(k: float) -> void:
	var far := frame.y * 0.5 / tan(deg_to_rad(FOV * 0.5))
	cam3.position = cam3.position.lerp(Vector3(0, frame.x + frame.y * 0.05, far), k)
	cam3.rotation.x = -atan(frame.y * 0.05 / far)


func _process(delta: float) -> void:
	if not visible:
		return
	rest += delta
	if rest > 4.0 and tab == "traje":
		turn += delta * 0.35  # parado, gira devagar como numa vitrine
	model.rotation.y = lerpf(model.rotation.y, turn, 1.0 - exp(-delta * 7.0))
	_aim(1.0 - exp(-delta * 7.0))
	coins_shown = move_toward(coins_shown, Purse.coins, maxf(absf(coins_shown - Purse.coins) * delta * 5.0, delta * 40.0))
	purse_l.text = str(roundi(coins_shown))
	if tabs.has(tab):  # o fio corre ate a aba aberta
		var b: Control = tabs[tab]
		var to := Vector2(tabs_row.position.x + b.position.x + 5.0, sheet.position.y + TOP - 3.0)
		tab_line.position = tab_line.position.lerp(to, 1.0 - exp(-delta * 14.0)) if tab_line.position.y > 1.0 else to
		tab_line.size = Vector2(b.size.x - 10.0, 4)


# ------------------------------------------------------------------ desenhos

## A folha: pergaminho, moldura dourada dupla com cantoneiras e o selo da casa.
class Sheet extends Control:
	var menu: TailorMenu

	func _init() -> void:
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _draw() -> void:
		for i in 6:  # sombra macia sobre a cortina
			draw_rect(Rect2(Vector2(-i * 3, -i * 2 + 4), size + Vector2(i * 6, i * 4)), Color(0, 0, 0, 0.09))
		draw_rect(Rect2(Vector2.ZERO, size), TailorMenu.SHEET)
		draw_rect(Rect2(Vector2(6, 6), size - Vector2(12, 12)), TailorMenu.RULE, false, 1.5)
		for c: Array in [[Vector2(6, 6), 1, 1], [Vector2(size.x - 6, 6), -1, 1], [size - Vector2(6, 6), -1, -1], [Vector2(6, size.y - 6), 1, -1]]:
			var p: Vector2 = c[0]
			var k := Vector2(c[1], c[2])
			draw_polyline(PackedVector2Array([p + Vector2(20, 5) * k, p + Vector2(5, 5) * k, p + Vector2(5, 20) * k]), TailorMenu.RULE, 1.5)
		var t := TailorMenu.TOP
		draw_line(Vector2(24, t), Vector2(size.x - 24, t), Color(TailorMenu.RULE, 0.7), 1.0)
		var o := Vector2(24, 26)
		draw_rect(Rect2(o, Vector2(36, 36)), TailorMenu.WINE)
		draw_rect(Rect2(o + Vector2(3, 3), Vector2(30, 30)), Color(TailorMenu.RULE, 0.9), false, 1.0)
		for k in 2:
			draw_line(o + Vector2(11 + k * 8, 26), o + Vector2(17 + k * 8, 10), TailorMenu.CREAM, 2.0, true)
		var a := menu.ficha.position.x - position.x - 14.0
		draw_line(Vector2(a, t + 18), Vector2(a, size.y - 24), Color(TailorMenu.RULE, 0.45), 1.0)


## Peca que ainda nao tem corpo: a prancha dela, pendurada na cortina.
class Poster extends Control:
	var menu: TailorMenu
	var art: Texture2D:
		set(v):
			art = v
			queue_redraw()

	func _init() -> void:
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _draw() -> void:
		if art == null:
			return
		var pin := Vector2(size.x / 2.0, -34)
		for x: float in [18.0, size.x - 18.0]:  # cordao
			draw_line(pin, Vector2(x, 2), TailorMenu.RULE.darkened(0.25), 2.0, true)
		draw_circle(pin, 6, TailorMenu.RULE, true, -1.0, true)
		for i in 5:
			draw_rect(Rect2(Vector2(-i * 2, 5 - i), size + Vector2(i * 4, i * 3)), Color(0, 0, 0, 0.1))
		draw_rect(Rect2(Vector2.ZERO, size), TailorMenu.SHEET)
		draw_rect(Rect2(Vector2(7, 7), size - Vector2(14, 14)), TailorMenu.RULE, false, 1.5)
		var room := size - Vector2(36, 74)
		var k := minf(room.x / art.get_width(), room.y / art.get_height())
		var fit := art.get_size() * k
		draw_texture_rect(art, Rect2(Vector2((size.x - fit.x) / 2.0, 20 + (room.y - fit.y) / 2.0), fit), false)
		draw_string(menu.wide, Vector2(0, size.y - 24), "EM BREVE", HORIZONTAL_ALIGNMENT_CENTER, size.x, 20, TailorMenu.WINE)


## Nicho e tarja do cartao.
class Mark extends Control:
	var low := 84.0
	var on := false:
		set(v):
			on = v
			queue_redraw()

	func _init() -> void:
		mouse_filter = Control.MOUSE_FILTER_IGNORE
		set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

	func _draw() -> void:
		var r := Rect2(Vector2.ZERO, size)
		var high := size.y - low
		draw_rect(r, TailorMenu.CREAM if on else Color(TailorMenu.CREAM, 0.55))
		var dim := Color(0.5, 0.33, 0.17, 0.2 if on else 0.13)  # o nicho escurece para baixo
		draw_polygon(PackedVector2Array([Vector2(0, high * 0.45), Vector2(size.x, high * 0.45), Vector2(size.x, high), Vector2(0, high)]), PackedColorArray([Color(dim, 0), Color(dim, 0), dim, dim]))
		if on:
			draw_rect(Rect2(0, high, size.x, low), TailorMenu.WINE)
			draw_rect(r, TailorMenu.RULE, false, 3.0)
			draw_line(Vector2(0, high), Vector2(size.x, high), TailorMenu.RULE, 2.0)
		else:
			draw_rect(r, Color(TailorMenu.RULE, 0.5), false, 1.0)
			draw_line(Vector2(12, high), Vector2(size.x - 12, high), Color(TailorMenu.RULE, 0.45), 1.0)


class Chevron extends Control:
	var way := 1

	func _init() -> void:
		mouse_filter = Control.MOUSE_FILTER_IGNORE
		set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)

	func _draw() -> void:
		var m := size / 2.0
		draw_polyline(PackedVector2Array([m + Vector2(-7 * way, -13), m + Vector2(7 * way, 0), m + Vector2(-7 * way, 13)]), TailorMenu.WINE, 3.5, true)


## Marcas das paginas.
class Dots extends Control:
	var menu: TailorMenu
	var count := 1
	var now := 0

	func _init() -> void:
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _draw() -> void:
		if count < 2:
			return
		var gap := minf(26.0, size.x / count)
		var x := size.x / 2.0 - gap * (count - 1) / 2.0
		for i in count:
			var c := Vector2(x + gap * i, size.y / 2.0)
			var k := 7.0 if i == now else 4.5
			draw_colored_polygon(PackedVector2Array([c + Vector2(0, -k), c + Vector2(k, 0), c + Vector2(0, k), c + Vector2(-k, 0)]), TailorMenu.WINE if i == now else Color(TailorMenu.RULE, 0.8))


class Arrow extends Control:
	var good := true

	func _init() -> void:
		custom_minimum_size = Vector2(15, 24)
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _draw() -> void:
		var s := -1.0 if good else 1.0
		var m := Vector2(7, 13)
		draw_colored_polygon(PackedVector2Array([m + Vector2(-6, -s * 4), m + Vector2(6, -s * 4), m + Vector2(0, s * 6)]), TailorMenu.GOOD if good else TailorMenu.HARMS)


## Medidores do conjunto: cheio = como fica; a ponta colorida = o que ganha ou perde.
class Glance extends Control:
	var menu: TailorMenu
	var rows: Array = []
	var mine: Array = []
	var seen: Array = [0.0, 0.0, 0.0]

	func _process(delta: float) -> void:
		if not is_visible_in_tree():
			return
		for i in rows.size():
			seen[i] = lerpf(seen[i], clampf(rows[i][1], 0.0, 1.0), 1.0 - exp(-delta * 10.0))
		queue_redraw()

	func _draw() -> void:
		for i in rows.size():
			var y := i * 46.0
			var v: float = clampf(rows[i][1], 0.0, 1.0)
			var m: float = clampf(mine[i][1], 0.0, 1.0)
			var tone := TailorMenu.INK if absf(m - v) < 0.01 else (TailorMenu.GOOD if v > m else TailorMenu.HARMS)
			draw_string(menu.body, Vector2(0, y + 19), rows[i][0], HORIZONTAL_ALIGNMENT_LEFT, -1, 19, TailorMenu.FADED)
			var text: String = rows[i][2]
			var long := menu.bold.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, 21).x
			draw_string(menu.bold, Vector2(size.x - long, y + 19), text, HORIZONTAL_ALIGNMENT_LEFT, -1, 21, tone)
			var at: float = seen[i]
			draw_rect(Rect2(0, y + 27, size.x, 8), Color(TailorMenu.RULE, 0.25))
			draw_rect(Rect2(0, y + 27, size.x * minf(at, m), 8), TailorMenu.INK)
			if absf(at - m) > 0.004:
				draw_rect(Rect2(size.x * minf(at, m), y + 27, size.x * absf(at - m), 8), TailorMenu.GOOD if at > m else TailorMenu.HARMS)


## Peso de tudo o que ele veste, numa fita metrica com as tres faixas.
class Balance extends Control:
	var menu: TailorMenu
	var want := 12.0
	var now := 12.0
	var at := 12.0
	const FULL := 40.0

	func _process(delta: float) -> void:
		if is_visible_in_tree():
			at = lerpf(at, want, 1.0 - exp(-delta * 8.0))
			queue_redraw()

	func _draw() -> void:
		var w := size.x
		var heavy := want >= Wardrobe.HEAVY
		draw_string(menu.body, Vector2(0, 17), "Peso", HORIZONTAL_ALIGNMENT_LEFT, -1, 19, TailorMenu.FADED)
		var text := "%d · %s" % [roundi(want), "leve" if want < 10.0 else ("pesado" if heavy else "médio")]
		var long := menu.bold.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, 19).x
		draw_string(menu.bold, Vector2(w - long, 17), text, HORIZONTAL_ALIGNMENT_LEFT, -1, 19, TailorMenu.GOOD if want < 10.0 else (TailorMenu.HARMS if heavy else TailorMenu.INK))
		var x0 := 0.0
		for z: Array in [[10.0, TailorMenu.RULE.lightened(0.45)], [Wardrobe.HEAVY, TailorMenu.RULE.lightened(0.1)], [FULL, TailorMenu.RULE.darkened(0.4)]]:
			var x1: float = w * z[0] / FULL
			draw_rect(Rect2(x0, 25, x1 - x0, 12), Color(z[1], 0.7))
			x0 = x1
		for i in 21:  # riscos da fita
			var x := w * i / 20.0
			draw_line(Vector2(x, 25), Vector2(x, 25 + (9 if i % 5 == 0 else 5)), Color(TailorMenu.INK, 0.55), 1.0)
		var m := clampf(now / FULL, 0.0, 1.0) * w
		draw_line(Vector2(m, 22), Vector2(m, 40), Color(TailorMenu.INK, 0.6), 2.0)
		var p := Vector2(clampf(at / FULL, 0.02, 0.98) * w, 36)
		draw_colored_polygon(PackedVector2Array([p, p + Vector2(-8, 13), p + Vector2(8, 13)]), TailorMenu.WINE)
