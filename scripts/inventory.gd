class_name Inventory
extends Control
## Tela do inventario: uma noite de lua sobre a agua parada. A arma escolhida
## flutua grande no meio, em 3D (um dedo gira, dois aproximam), e se reflete na
## agua; os itens ficam numa fileira embaixo. Abas: Itens, Bolsa, Golpes e Ajustes.
## O jogo fica parado, e o mapa nem e desenhado, enquanto ela esta aberta.

signal closed

const UI := "res://assets/ui/"
const PAPER := Color(0.92, 0.95, 1.0)
const ICE := Color(0.62, 0.77, 1.0)  # destaque
const DIM := Color(0.57, 0.65, 0.8)
const TABS := [["itens", "Itens"], ["bolsa", "Bolsa"], ["golpes", "Golpes"], ["ajustes", "Ajustes"]]
const HERB := WeaponView.HERB
const KATANA := WeaponView.KATANA
const ABOUT := {
	"kunai_pequena": ["Arma de arremesso", "Leve e certeira. Sai da mão num instante."],
	"kunai_classica": ["Arma de arremesso", "Lâmina pesada, que crava fundo e interrompe o golpe do inimigo."],
	"shuriken_4": ["Arma de arremesso", "Quatro pontas. Boa para acertar vários lançamentos seguidos."],
	"shuriken_8": ["Arma de arremesso", "Sai em leque: três de uma vez, cobrindo a frente."],
	"shuriken_gigante": ["Arma de arremesso", "Lenta e devastadora. Atravessa vários inimigos e derruba."],
	"remedio": ["Cura", "Folhas amargas colhidas no vale. Fecham feridas na hora."],
}
## Cor de cada botao de acao, igual a da tela do jogo.
const KEYS := {"□": "square", "△": "triangle", "○": "circle", "✕": "cross"}

## Cenario: posicao da lua e da agua (em alturas de tela), iguais as de tools/ui_art.py.
const MOON_X := 0.63  # fracao da largura
const WATER := 0.74
const SCENE := "shader_type canvas_item;
uniform sampler2D night : filter_linear, repeat_disable;
uniform sampler2D noise : filter_linear, repeat_enable;
uniform sampler2D stage : filter_linear, repeat_disable;
uniform float aspect = 2.0;
uniform float moon_x = 0.63;
uniform float figure = 1.0;  // arma ou samurai
uniform float quiet = 0.0;  // golpes e ajustes: cenario recua
const float WATER = 0.74;
vec3 sky(vec2 p) { return texture(night, vec2((p.x + 1.62) / 2.7, p.y / WATER)).rgb; }
vec4 body(vec2 p) {
	vec2 s = vec2(p.x + 0.5, p.y + 0.1);
	if (s.x < 0.0 || s.x > 1.0 || s.y < 0.0 || s.y > 1.0) return vec4(0.0);
	return texture(stage, s) * figure;
}
void fragment() {
	vec2 p = vec2((UV.x - moon_x) * aspect, UV.y);
	vec3 c;
	if (p.y < WATER) {
		c = sky(p);
		float fog = texture(noise, vec2(p.x * 0.35 - TIME * 0.006, p.y * 1.3)).r * texture(noise, vec2(p.x * 0.2 + TIME * 0.004, p.y * 0.9 + 0.4)).r;
		c += fog * smoothstep(0.42, 0.74, p.y) * vec3(0.05, 0.085, 0.17) * exp(-p.x * p.x * 1.2);
	} else {
		float k = p.y - WATER;
		float w = texture(noise, vec2(p.x * 0.9 + TIME * 0.011, log(k + 0.02) * 1.1 - TIME * 0.02)).r
			+ texture(noise, vec2(p.x * 1.7 - TIME * 0.014, log(k + 0.02) * 2.3 + TIME * 0.015)).r - 1.0;
		vec2 m = vec2(p.x + w * (0.012 + k * 0.16), WATER - k * 1.25 + w * k * 0.35);
		c = sky(m) * 0.75;
		c += smoothstep(0.12, 0.34, w) * exp(-p.x * p.x * 9.0) * vec3(0.1, 0.16, 0.29) * smoothstep(0.0, 0.05, k);  // rastro da lua
		vec4 r = body(vec2(m.x, WATER - k + w * k * 0.25));
		c = mix(c, r.rgb * vec3(0.55, 0.68, 0.95) + c * (1.0 - r.a), 0.6);
		c += exp(-k / 0.006) * vec3(0.03, 0.055, 0.1);
	}
	float lum = dot(c, vec3(0.3, 0.5, 0.2));
	c = mix(c, vec3(0.012, 0.022, 0.05) + lum * vec3(0.06, 0.1, 0.18), quiet * 0.93);
	c *= mix(1.0, 0.42, smoothstep(-0.32, -0.95, p.x) * (1.0 - quiet));  // o texto fica no escuro
	c *= 1.0 - 0.62 * smoothstep(0.76, 1.0, p.y) * (1.0 - quiet);
	vec4 b = body(p);
	c = b.rgb + c * (1.0 - b.a);
	COLOR = vec4(c, 1.0);
}"

var game: Game
var tab := "itens"
var picked := KATANA
var slots := {}  # item -> Slot
var pages := {}  # aba -> Control
var tab_buttons := {}
var model: Samurai
var stage: SubViewport
var scene: ShaderMaterial
var piece: WeaponView  # a arma em exposicao
var swap: Button  # troca entre a arma e o samurai
var view: Control  # area dos dedos
var body_finger := -1  # dedo que gira o samurai
var turn := -0.5
var kind_l: Label
var name_l: Label
var about_l: Label
var stats: Stats
var act: Button
var life: Bar
var ess: Bar
var bold: Font
var body: Font
var title: Font
var fade: Tween
# aba Bolsa
var cells: Array[GoodsCard] = []
var cell := 0  # espaco escolhido
var bag_name: Label
var bag_kind: Label
var bag_about: Label
var bag_worth: Label
var bag_photo: TextureRect
var bag_full: Label
var purse: Label
var eat_b: Button
var drop_b: Button
var bag_side: Control
var bag_none: Label
var save_btn: Button
var load_btn: Button
var save_l: Label  # o que ha guardado
var save_say: Label  # resposta do ultimo toque
var sure := ""  # botao que espera o segundo toque


# ------------------------------------------------------------------ pecas

## Item da fileira: so a imagem, sem caixa. O escolhido cresce e acende.
class Slot extends Button:
	var inv: Inventory
	var id := ""
	var icon_tex: Texture2D
	var glow := 0.0

	func _init() -> void:
		focus_mode = Control.FOCUS_NONE
		for s in ["normal", "hover", "pressed", "disabled", "focus"]:
			add_theme_stylebox_override(s, StyleBoxEmpty.new())

	func _process(delta: float) -> void:
		var goal := 1.0 if inv.picked == id else 0.0
		if glow != goal:
			glow = lerpf(glow, goal, 1.0 - exp(-14.0 * delta))
			if absf(glow - goal) < 0.01:
				glow = goal
			queue_redraw()

	func _draw() -> void:
		var n := inv.count(id)
		var mid := Vector2(size.x / 2, 54 - 6 * glow)
		var side := 90.0 + 22.0 * glow
		draw_texture_rect(icon_tex, Rect2(mid - Vector2.ONE * side / 2, Vector2.ONE * side), false,
			Color(1, 1, 1, lerpf(0.88, 1.0, glow)) if n > 0 else Color(0.5, 0.6, 0.8, 0.35))
		var y := 116.0
		draw_line(Vector2(0, y), Vector2(size.x, y), Color(Inventory.ICE, 0.22), 1.0)  # linha que une a fileira
		if glow > 0.0:
			var w := size.x * 0.5 * glow
			draw_line(Vector2(mid.x - w / 2, y), Vector2(mid.x + w / 2, y), Color(Inventory.PAPER, glow), 3.0)
		var t := str(n) if not Arms.ITEMS.has(id) else ""
		var c := Inventory.DIM.lerp(Inventory.PAPER, glow) if n > 0 else Color(Inventory.DIM, 0.5)
		if inv.in_use(id):
			t = "na mão" if t == "" else t + "  na mão"
			c = Inventory.ICE
		var tw := inv.bold.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, 21).x
		draw_string(inv.bold, Vector2(mid.x - tw / 2, y + 27), t, HORIZONTAL_ALIGNMENT_LEFT, -1, 21, c)


## Medidores do item: nome, linha fina e valor.
class Stats extends Control:
	var inv: Inventory
	var rows: Array = []  # [nome, 0..1, texto]

	func _draw() -> void:
		var y := 0.0
		for r: Array in rows:
			draw_string(inv.body, Vector2(0, y + 20), r[0], HORIZONTAL_ALIGNMENT_LEFT, -1, 21, Inventory.DIM)
			var x := 118.0
			var w := size.x - x - 78.0
			draw_line(Vector2(x, y + 14), Vector2(x + w, y + 14), Color(Inventory.ICE, 0.2), 2.0)
			draw_line(Vector2(x, y + 14), Vector2(x + w * clampf(r[1], 0.0, 1.0), y + 14), Inventory.PAPER, 4.0)
			draw_string(inv.bold, Vector2(x + w + 16, y + 21), r[2], HORIZONTAL_ALIGNMENT_LEFT, -1, 22, Inventory.PAPER)
			y += 36.0


## Vida ou Essencia, no alto.
class Bar extends Control:
	var inv: Inventory
	var title := ""
	var color := Color.WHITE
	var value := 1.0
	var text := ""

	func _draw() -> void:
		draw_string(inv.body, Vector2(0, 26), title, HORIZONTAL_ALIGNMENT_LEFT, -1, 19, Inventory.DIM)
		var tw := inv.bold.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, 20).x
		draw_string(inv.bold, Vector2(size.x - tw, 26), text, HORIZONTAL_ALIGNMENT_LEFT, -1, 20, Inventory.PAPER)
		draw_line(Vector2(0, 38), Vector2(size.x, 38), Color(1, 1, 1, 0.14), 3.0)
		draw_line(Vector2(0, 38), Vector2(size.x * value, 38), color, 3.0)


## Botao de acao desenhado como na tela do jogo.
class Key extends Control:
	var kind := ""

	func _init(k: String) -> void:
		kind = k
		custom_minimum_size = Vector2(38, 38)
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _draw() -> void:
		var c: Color = TouchControls.BUTTONS[kind]["color"]
		var m := size / 2
		draw_circle(m, 18, Color(0.01, 0.015, 0.035, 0.8))
		draw_arc(m, 17.5, 0, TAU, 40, Color(c, 0.55), 1.5, true)
		match kind:
			"square":
				draw_rect(Rect2(m - Vector2(7, 7), Vector2(14, 14)), c, false, 2.4)
			"triangle":
				draw_polyline(PackedVector2Array([m + Vector2(0, -9), m + Vector2(8.5, 6), m + Vector2(-8.5, 6), m + Vector2(0, -9), m + Vector2(8.5, 6)]), c, 2.4, true)
			"circle":
				draw_arc(m, 8, 0, TAU, 32, c, 2.4, true)
			"cross":
				draw_line(m - Vector2(7, 7), m + Vector2(7, 7), c, 2.4, true)
				draw_line(m + Vector2(-7, 7), m + Vector2(7, -7), c, 2.4, true)


# ------------------------------------------------------------------ montagem

static func font(kind: String) -> Font:
	var f := FontVariation.new()
	f.base_font = load(UI + kind + ".ttf")
	f.opentype_features = {TextServerManager.get_primary_interface().name_to_tag("lnum"): 1}  # algarismos alinhados
	if kind != "titulo":
		f.spacing_space = 2
	f.fallbacks = [ThemeDB.fallback_font]  # simbolos dos botoes
	return f


## Botoes: "cheio" (acao principal, claro), "fino" (contorno) e "solto" (so texto).
static func dress(b: Button, f: Font, px: int, how := "fino") -> void:
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_override("font", f)
	b.add_theme_font_size_override("font_size", px)
	b.add_theme_stylebox_override("focus", StyleBoxEmpty.new())
	for s in ["normal", "hover", "pressed", "disabled"]:
		var x := StyleBoxFlat.new()
		x.set_corner_radius_all(4)
		x.content_margin_left = 20
		x.content_margin_right = 20
		if how == "cheio":
			x.bg_color = Color(0.8, 0.88, 1.0) if s != "pressed" else Color.WHITE
			if s == "disabled":
				x.bg_color = Color(0.5, 0.62, 0.85, 0.16)
		elif how == "fino":
			x.bg_color = Color(0.02, 0.035, 0.08, 0.6) if s != "pressed" else Color(0.14, 0.22, 0.42, 0.85)
			x.border_color = Color(ICE, 0.45)
			x.set_border_width_all(1)
		else:
			x.bg_color = Color(1, 1, 1, 0.08 if s == "pressed" else 0.0)
		b.add_theme_stylebox_override(s, x)
	for c in ["font_color", "font_hover_color", "font_pressed_color"]:
		b.add_theme_color_override(c, Color(0.03, 0.06, 0.15) if how == "cheio" else PAPER)
	b.add_theme_color_override("font_disabled_color", DIM)


func label(text: String, px: int, color := PAPER, f: Font = null) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_override("font", f if f else body)
	l.add_theme_font_size_override("font_size", px)
	l.add_theme_color_override("font_color", color)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	visible = false
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	bold = font("forte")
	body = font("texto")
	title = font("titulo")
	_scenery()
	view = Control.new()
	view.name = "Figura"
	view.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	view.anchor_left = MOON_X - 0.21
	view.offset_top = 96
	view.offset_bottom = -176
	view.mouse_filter = Control.MOUSE_FILTER_IGNORE  # os dedos chegam por _input
	add_child(view)
	var edge := MarginContainer.new()
	edge.name = "Margem"
	edge.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	edge.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(edge)
	var all := VBoxContainer.new()
	all.mouse_filter = Control.MOUSE_FILTER_IGNORE
	all.add_theme_constant_override("separation", 18)
	edge.add_child(all)
	all.add_child(_header())
	var room := Control.new()
	room.size_flags_vertical = Control.SIZE_EXPAND_FILL
	room.mouse_filter = Control.MOUSE_FILTER_IGNORE
	all.add_child(room)
	pages = {"itens": _items(), "bolsa": _bag(), "golpes": _moves(), "ajustes": _settings()}
	if game.valley:
		pages["salvar"] = _saving()
	for p: Control in pages.values():
		p.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		room.add_child(p)
	_fit()
	get_viewport().size_changed.connect(_fit)
	show_tab("itens")
	expose(true)
	pick(picked)


## Folga das bordas (recorte da camera) e nitidez da figura 3D.
func _fit() -> void:
	var e := get_node("Margem") as MarginContainer
	var c := game.controls
	e.add_theme_constant_override("margin_left", 56 + int(c._safe_left))
	e.add_theme_constant_override("margin_right", 48 + int(c._safe_right))
	e.add_theme_constant_override("margin_top", 22)
	e.add_theme_constant_override("margin_bottom", 18)
	var vp := get_viewport_rect().size
	scene.set_shader_parameter("aspect", vp.x / maxf(vp.y, 1.0))
	stage.size = Vector2i.ONE * clampi(DisplayServer.window_get_size().y, 480, 1080)


## O cenario inteiro e um retangulo com um shader; a figura vem de um palco 3D
## quadrado (uma altura de tela de lado) e e somada nele, com o reflexo.
func _scenery() -> void:
	stage = SubViewport.new()
	stage.own_world_3d = true
	stage.transparent_bg = true
	stage.msaa_3d = Viewport.MSAA_4X
	stage.size = Vector2i(720, 720)
	stage.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(stage)
	WeaponView.lights(stage)
	model = Samurai.new()
	stage.add_child(model)
	piece = WeaponView.new()
	piece.position.y = 1.16
	piece.visible = false
	stage.add_child(piece)
	var cam := Camera3D.new()
	cam.fov = 28.7  # 3,07 m de altura no palco: os pes caem na linha da agua
	cam.position = Vector3(0, 1.04, 6.0)
	stage.add_child(cam)
	cam.current = true
	scene = ShaderMaterial.new()
	scene.shader = Shader.new()
	scene.shader.code = SCENE
	scene.set_shader_parameter("night", load(UI + "noite.jpg"))
	scene.set_shader_parameter("noise", load(UI + "ruido.png"))
	scene.set_shader_parameter("stage", stage.get_texture())
	scene.set_shader_parameter("moon_x", MOON_X)
	var bg := ColorRect.new()
	bg.material = scene
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(bg)


func _header() -> Control:
	var h := HBoxContainer.new()
	h.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h.add_theme_constant_override("separation", 30)
	var tabs := TABS.duplicate()
	if game.valley:
		tabs.append(["salvar", "Salvar"])
	for t: Array in tabs:
		var b := Button.new()
		b.name = "Aba_" + t[0]
		b.text = t[1]
		b.custom_minimum_size = Vector2(96, 60)
		dress(b, title, 27, "solto")
		for s in ["normal", "hover", "pressed"]:
			var e := StyleBoxEmpty.new()
			b.add_theme_stylebox_override(s, e)
		b.pressed.connect(func():
			show_tab(t[0])
			game.sound.sfx.ui("ui_accept"))
		var u := ColorRect.new()
		u.color = ICE
		u.mouse_filter = Control.MOUSE_FILTER_IGNORE
		u.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
		u.offset_top = -4
		u.offset_bottom = -2
		b.add_child(u)
		h.add_child(b)
		tab_buttons[t[0]] = b
	var gap := Control.new()
	gap.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	gap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h.add_child(gap)
	life = Bar.new()
	life.title = "Vida"
	life.color = Color(0.86, 0.2, 0.17)
	ess = Bar.new()
	ess.title = "Essência"
	ess.color = Color(0.5, 0.88, 0.7)
	for b: Bar in [life, ess]:
		b.inv = self
		b.custom_minimum_size = Vector2(176, 60)
		b.mouse_filter = Control.MOUSE_FILTER_IGNORE
		h.add_child(b)
	var x := Button.new()
	x.name = "Fechar"
	x.text = "×"
	x.custom_minimum_size = Vector2(64, 60)
	dress(x, body, 44, "solto")
	x.pressed.connect(func(): closed.emit())
	h.add_child(x)
	return h


func _items() -> Control:
	var page := Control.new()
	page.mouse_filter = Control.MOUSE_FILTER_IGNORE
	# esquerda: o que e, para que serve, o que fazer
	var text := VBoxContainer.new()
	text.mouse_filter = Control.MOUSE_FILTER_IGNORE
	text.add_theme_constant_override("separation", 8)
	text.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	text.anchor_right = 0.0
	text.offset_right = 430
	text.offset_top = 8
	text.offset_bottom = -160
	page.add_child(text)
	kind_l = label("", 21, ICE, bold)
	text.add_child(kind_l)
	name_l = label("", 50, PAPER, title)
	text.add_child(name_l)
	about_l = label("", 23, Color(0.78, 0.84, 0.95))
	about_l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	about_l.custom_minimum_size.y = 62
	text.add_child(about_l)
	var air := Control.new()
	air.custom_minimum_size.y = 6
	text.add_child(air)
	stats = Stats.new()
	stats.inv = self
	stats.mouse_filter = Control.MOUSE_FILTER_IGNORE
	stats.custom_minimum_size = Vector2(0, 116)
	text.add_child(stats)
	act = Button.new()
	act.name = "Agir"
	act.custom_minimum_size = Vector2(230, 68)
	act.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	dress(act, bold, 27, "cheio")
	act.pressed.connect(_act)
	text.add_child(act)
	swap = Button.new()
	swap.name = "Trocar"
	swap.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT)
	swap.offset_left = -190
	swap.offset_top = -232
	swap.offset_bottom = -174
	dress(swap, bold, 22)
	swap.pressed.connect(func():
		expose(not piece.visible)
		game.sound.sfx.ui("ui_accept"))
	page.add_child(swap)
	# embaixo: a fileira
	var row := HBoxContainer.new()
	row.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	row.offset_top = -152
	row.add_theme_constant_override("separation", 0)
	row.mouse_filter = Control.MOUSE_FILTER_IGNORE
	page.add_child(row)
	for id: String in Arms.ITEMS.keys() + Throwables.ORDER + [HERB] + Materials.ITEMS.keys():
		var s := Slot.new()
		s.name = "Item_" + id
		s.inv = self
		s.id = id
		s.icon_tex = load(UI + "icons/%s.png" % id)
		s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		s.pressed.connect(func():
			pick(id)
			expose(true)
			game.sound.sfx.ui("ui_accept"))
		row.add_child(s)
		slots[id] = s
	return page


## Bolsa: os 24 espacos a esquerda; a direita, o escolhido.
func _bag() -> Control:
	var page := HBoxContainer.new()
	page.mouse_filter = Control.MOUSE_FILTER_IGNORE
	page.add_theme_constant_override("separation", 40)
	var box := GridContainer.new()
	box.columns = 6
	box.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	box.add_theme_constant_override("h_separation", 8)
	box.add_theme_constant_override("v_separation", 8)
	page.add_child(box)
	for i in Bag.SLOTS:
		var c := GoodsCard.new()
		c.name = "Espaco%d" % i
		c.bold = bold
		c.pressed.connect(func():
			cell = i
			_show_bag()
			game.sound.sfx.ui("ui_accept"))
		box.add_child(c)
		cells.append(c)
	var side := VBoxContainer.new()
	side.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	side.mouse_filter = Control.MOUSE_FILTER_IGNORE
	side.add_theme_constant_override("separation", 6)
	page.add_child(side)
	var top := HBoxContainer.new()
	top.add_theme_constant_override("separation", 10)
	side.add_child(top)
	var coin := TextureRect.new()
	coin.texture = GoodsCard.picture(Goods.COINS)
	coin.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	coin.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	coin.custom_minimum_size = Vector2(50, 50)
	top.add_child(coin)
	purse = label("0", 32, GoodsCard.GOLD, bold)
	purse.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(purse)
	bag_full = label("", 23, DIM, bold)
	top.add_child(bag_full)
	bag_none = label("A bolsa está vazia.\n\nPeixes, minérios, tesouros e o que os inimigos deixam vêm para cá. O velho do mercado de Rocca Bellavalle compra tudo.", 24, DIM.lightened(0.15))
	bag_none.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	side.add_child(bag_none)
	bag_side = VBoxContainer.new()
	bag_side.add_theme_constant_override("separation", 4)
	side.add_child(bag_side)
	bag_photo = TextureRect.new()
	bag_photo.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	bag_photo.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	bag_photo.custom_minimum_size = Vector2(0, 176)
	bag_side.add_child(bag_photo)
	bag_kind = label("", 20, ICE, bold)
	bag_side.add_child(bag_kind)
	bag_name = label("", 34, PAPER, title)
	bag_name.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	bag_side.add_child(bag_name)
	bag_about = label("", 21, Color(0.78, 0.84, 0.95))
	bag_about.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	bag_side.add_child(bag_about)
	bag_worth = label("", 21, GoodsCard.GOLD, bold)
	bag_side.add_child(bag_worth)
	var acts := HBoxContainer.new()
	acts.add_theme_constant_override("separation", 12)
	bag_side.add_child(acts)
	eat_b = Button.new()
	eat_b.name = "Comer"
	eat_b.custom_minimum_size = Vector2(150, 62)
	dress(eat_b, bold, 23, "cheio")
	eat_b.pressed.connect(_eat)
	acts.add_child(eat_b)
	drop_b = Button.new()
	drop_b.name = "JogarFora"
	drop_b.custom_minimum_size = Vector2(170, 62)
	dress(drop_b, bold, 22)
	drop_b.pressed.connect(_throw_away)
	acts.add_child(drop_b)
	return page


func _show_bag() -> void:
	cell = clampi(cell, 0, maxi(Bag.slots.size() - 1, 0))
	for i in cells.size():
		var full := i < Bag.slots.size()
		cells[i].show_item(Bag.slots[i][0] if full else "", int(Bag.slots[i][1]) if full else 0)
		cells[i].chosen = full and i == cell
	purse.text = str(Bag.coins)
	bag_full.text = "%d / %d espaços" % [Bag.slots.size(), Bag.SLOTS]
	bag_full.add_theme_color_override("font_color", Color(1.0, 0.55, 0.4) if Bag.slots.size() >= Bag.SLOTS else DIM)
	bag_side.visible = not Bag.slots.is_empty()
	bag_none.visible = Bag.slots.is_empty()
	if Bag.slots.is_empty():
		return
	var id: String = Bag.slots[cell][0]
	var n := int(Bag.slots[cell][1])
	bag_photo.texture = GoodsCard.picture(id)
	bag_kind.text = "%s  ·  %s" % [Goods.RARITY[Goods.rare(id)], Goods.ITEMS[id]["kind"]]
	bag_kind.add_theme_color_override("font_color", Goods.TINT[Goods.rare(id)])
	bag_name.text = Goods.title(id)
	bag_about.text = Goods.ITEMS[id]["about"]
	bag_worth.text = "Vale %d moedas" % Goods.price(id) + ("  (%d no total)" % (Goods.price(id) * n) if n > 1 else "")
	var heal := Goods.heal(id)
	eat_b.visible = heal > 0.0
	eat_b.disabled = game.player.hp >= Player.MAX_HP or game.player.is_dead()
	eat_b.text = "Vida cheia" if eat_b.disabled else "Comer  +%d" % int(heal)
	drop_b.text = "Jogar fora"


func _eat() -> void:
	var id: String = Bag.slots[cell][0]
	if game.player.hp >= Player.MAX_HP or not Bag.take(id):
		return
	game.player._set_hp(minf(game.player.hp + Goods.heal(id), Player.MAX_HP))
	game.sound.sfx.ui("ui_equip")
	refresh()


## Joga fora uma unidade do espaco escolhido; so o segundo toque vale.
func _throw_away() -> void:
	if not drop_b.text.begins_with("Tem certeza"):
		drop_b.text = "Tem certeza?"
		return
	var s: Array = Bag.slots[cell]
	s[1] = int(s[1]) - 1
	if int(s[1]) <= 0:
		Bag.slots.remove_at(cell)
	game.sound.sfx.ui("ui_back")
	_show_bag()


func _scroll(inside: Control) -> ScrollContainer:
	var s := ScrollContainer.new()
	s.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	s.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER
	inside.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	s.add_child(inside)
	return s


## Golpes em duas colunas: os botoes desenhados e, embaixo, o que fazem.
func _moves() -> Control:
	var grid := GridContainer.new()
	grid.columns = 2
	grid.mouse_filter = Control.MOUSE_FILTER_PASS
	grid.add_theme_constant_override("h_separation", 70)
	grid.add_theme_constant_override("v_separation", 20)
	for m: Array in Game.MOVES:
		var cell := VBoxContainer.new()
		cell.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		cell.mouse_filter = Control.MOUSE_FILTER_PASS
		cell.add_theme_constant_override("separation", 4)
		var keys := HBoxContainer.new()
		keys.mouse_filter = Control.MOUSE_FILTER_PASS
		keys.custom_minimum_size.y = 38
		keys.add_theme_constant_override("separation", 8)
		var words := ""
		for w: String in String(m[0]).split(" ") + PackedStringArray([""]):
			if w != "" and not KEYS.has(w):
				words += (" " if words != "" else "") + w
				continue
			if words != "":
				keys.add_child(label(words, 23, PAPER, bold))
				words = ""
			if w != "":
				keys.add_child(Key.new(KEYS[w]))
		cell.add_child(keys)
		var d := label(m[1], 21, DIM.lightened(0.15))
		d.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		cell.add_child(d)
		grid.add_child(cell)
	return _scroll(grid)


func _settings() -> Control:
	var list := VBoxContainer.new()
	list.add_theme_constant_override("separation", 14)
	list.custom_minimum_size.x = 760
	if game.valley is Abrigo:
		_day(list)
	list.add_child(label("Som", 32, PAPER, title))
	for r: Array in [["Música", "Musica"], ["Ambiente", "Ambiente"], ["Efeitos", "Efeitos"], ["Vozes", "Vozes"]]:
		list.add_child(_volume(r[0], r[1]))
	list.add_child(label("Imagem", 32, PAPER, title))
	list.add_child(_quality())
	var air := Control.new()
	air.custom_minimum_size.y = 10
	list.add_child(air)
	var last := HBoxContainer.new()
	last.add_theme_constant_override("separation", 20)
	list.add_child(last)
	var soft := Button.new()
	soft.name = "SustosReduzidos"
	soft.toggle_mode = true
	soft.button_pressed = SoundDirector.reduced
	soft.custom_minimum_size = Vector2(310, 64)
	dress(soft, bold, 23)
	var say := func(): soft.text = "Sustos reduzidos:  %s" % ("sim" if SoundDirector.reduced else "não")
	say.call()
	soft.toggled.connect(func(on: bool):
		SoundDirector.reduced = on
		SoundDirector.save_volume()
		say.call()
		game.sound.sfx.ui("ui_accept"))
	last.add_child(soft)
	var anims := Button.new()
	anims.name = "VerAnimacoes"
	anims.text = "Ver animações"
	anims.custom_minimum_size = Vector2(230, 64)
	dress(anims, bold, 23)
	anims.pressed.connect(func():
		if game.valley:  # na volta, continua de onde estava
			Game.carry = game.luggage()
			Game.carry["pos"] = game.firm
			Game.carry["facing"] = game.player.facing
		get_viewport().disable_3d = false
		get_tree().paused = false
		get_tree().change_scene_to_file("res://scenes/viewer.tscn"))
	last.add_child(anims)
	var go := Button.new()
	go.name = "TrocarMapa"
	go.text = {"": "Visitar Rocca Bellavalle", "abrigo": "Visitar a caverna", "caverna": "Visitar o vale antigo", "pedras": "Voltar ao primeiro mapa"}[Game.map]
	go.custom_minimum_size = Vector2(280, 64)
	dress(go, bold, 23)
	go.pressed.connect(func():
		Game.door = ""
		Game.carry = game.luggage() if game.valley else {}
		Game.map = {"": "abrigo", "abrigo": "caverna", "caverna": "pedras", "pedras": ""}[Game.map]
		get_viewport().disable_3d = false
		get_tree().paused = false
		get_tree().change_scene_to_file("res://scenes/main.tscn"))
	last.add_child(go)
	var home := Button.new()
	home.name = "TelaInicial"
	home.text = "Tela inicial"
	home.custom_minimum_size = Vector2(230, 64)
	home.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	dress(home, bold, 23)
	home.pressed.connect(func():
		if game.valley and Game.played - Game.saved_at > 20.0 and sure != "sair":
			sure = "sair"
			home.text = "Sair sem salvar? Toque de novo"
			return
		get_viewport().disable_3d = false
		get_tree().paused = false
		get_tree().change_scene_to_file("res://scenes/inicio.tscn"))
	list.add_child(home)
	var s := _scroll(list)
	list.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	return s


## Salvar e carregar. O que apaga alguma coisa pede um segundo toque.
func _saving() -> Control:
	var list := VBoxContainer.new()
	list.add_theme_constant_override("separation", 16)
	list.custom_minimum_size.x = 760
	list.add_child(label("Jogo salvo", 32, PAPER, title))
	save_l = label("", 25, DIM.lightened(0.2))
	save_l.name = "JogoSalvo"
	list.add_child(save_l)
	save_btn = Button.new()
	save_btn.name = "Salvar"
	save_btn.custom_minimum_size = Vector2(420, 84)
	save_btn.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	dress(save_btn, bold, 28, "cheio")
	save_btn.pressed.connect(_save)
	list.add_child(save_btn)
	load_btn = Button.new()
	load_btn.name = "Carregar"
	load_btn.custom_minimum_size = Vector2(420, 72)
	load_btn.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	dress(load_btn, bold, 24)
	load_btn.pressed.connect(_load)
	list.add_child(load_btn)
	save_say = label("", 25, ICE, bold)
	save_say.name = "Aviso"
	list.add_child(save_say)
	var s := _scroll(list)
	list.size_flags_horizontal = Control.SIZE_SHRINK_BEGIN
	return s


func _show_save(say: String) -> void:
	var d := SaveGame.read()
	var no := game.save_block()
	save_l.text = SaveGame.describe(d) if not d.is_empty() else "Nenhum jogo salvo ainda."
	save_btn.text = "Substituir? Toque de novo" if sure == "salvar" else "Salvar agora"
	save_btn.disabled = no != ""
	load_btn.text = "Carregar? Toque de novo" if sure == "carregar" else "Carregar jogo salvo"
	load_btn.visible = not d.is_empty()
	save_say.text = say if say != "" else no


func _save() -> void:
	var d := SaveGame.read()
	if not d.is_empty() and String(d.get("party", "")) != Game.party and sure != "salvar":
		sure = "salvar"
		_show_save("O jogo salvo é de outra partida e será trocado por esta.")
		game.sound.sfx.ui("ui_accept")
		return
	sure = ""
	var done := game.save_game()
	_show_save("Jogo salvo!" if done else "Não foi possível salvar. Veja se há espaço livre no celular.")
	game.sound.sfx.ui("ui_equip" if done else "ui_deny")


func _load() -> void:
	if sure != "carregar":
		sure = "carregar"
		_show_save("O que você fez depois de salvar será perdido.")
		game.sound.sfx.ui("ui_accept")
		return
	sure = ""
	if not SaveGame.restore():
		_show_save("Não foi possível carregar.")
		return
	get_viewport().disable_3d = false
	get_tree().paused = false
	get_tree().change_scene_to_file("res://scenes/main.tscn")


## Qualidade da imagem e medidor de desempenho.
func _quality() -> Control:
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	var picks: Array[Button] = []
	var paint := func():
		for i in picks.size():
			dress(picks[i], bold, 23, "cheio" if i == Quality.level else "fino")
	for i in Quality.NAMES.size():
		var b := Button.new()
		b.name = "Qualidade%d" % i
		b.text = Quality.NAMES[i]
		b.custom_minimum_size = Vector2(150, 64)
		b.pressed.connect(func():
			if i != Quality.level:
				Meter.clear()  # nao mistura medicoes de qualidades diferentes
			Quality.level = i
			Quality.save()
			Quality.apply(game.get_viewport(), game.valley)
			paint.call()
			game.sound.sfx.ui("ui_accept"))
		row.add_child(b)
		picks.append(b)
	paint.call()
	if game.valley == null:
		return row
	var m := Button.new()
	m.name = "Medidor"
	m.toggle_mode = true
	m.button_pressed = Quality.meter
	m.custom_minimum_size = Vector2(210, 64)
	dress(m, bold, 23)
	var say := func(): m.text = "Medidor:  %s" % ("ligado" if Quality.meter else "desligado")
	say.call()
	m.toggled.connect(func(on: bool):
		Quality.meter = on
		Quality.save()
		game.set_meter(on)
		say.call()
		game.sound.sfx.ui("ui_accept"))
	row.add_child(m)
	var r := Button.new()
	r.name = "VerMedicao"
	r.text = "Ver medição"
	r.custom_minimum_size = Vector2(180, 64)
	dress(r, bold, 23)
	r.pressed.connect(func(): add_child(Meter.sheet()))
	row.add_child(r)
	return row


## Dia e noite: quanto dura um dia e pular para uma hora.
func _day(list: VBoxContainer) -> void:
	var head := label("", 32, PAPER, title)
	list.add_child(head)
	var clock := func():
		var m := int(Game.hour * 60.0)
		head.text = "Dia e noite  —  %02d:%02d" % [m / 60, m % 60]
	clock.call()
	head.visibility_changed.connect(clock)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	list.add_child(row)
	var picks: Array[Button] = []
	var lengths := [12, 24, 48, 0]
	var paint := func():
		for n in picks.size():
			dress(picks[n], bold, 23, "cheio" if lengths[n] == Quality.day else "fino")
	for m: int in lengths:
		var b := Button.new()
		b.name = "Dia%d" % m
		b.text = "Parado" if m == 0 else "Dia de %d min" % m
		b.custom_minimum_size = Vector2(175, 64)
		b.pressed.connect(func():
			Quality.day = m
			Quality.save()
			paint.call()
			game.sound.sfx.ui("ui_accept"))
		row.add_child(b)
		picks.append(b)
	paint.call()
	var jump := HBoxContainer.new()
	jump.add_theme_constant_override("separation", 14)
	list.add_child(jump)
	for r: Array in [["Amanhecer", 6.4], ["Meio-dia", 12.0], ["Tarde", 15.6], ["Entardecer", 17.6], ["Noite", 22.0]]:
		var b := Button.new()
		b.name = "Hora%d" % int(r[1])
		b.text = r[0]
		b.custom_minimum_size = Vector2(140, 64)
		dress(b, bold, 23, "fino")
		b.pressed.connect(func():
			Game.hour = r[1]
			(game.valley as Abrigo).cycle.apply()
			clock.call()
			game.sound.sfx.ui("ui_accept"))
		jump.add_child(b)


## Linha de volume (fica guardada no celular).
func _volume(text: String, bus: String) -> HBoxContainer:
	SoundDirector.setup_buses()
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 20)
	var l := label(text, 24)
	l.custom_minimum_size = Vector2(130, 56)
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	row.add_child(l)
	var s := HSlider.new()
	s.name = "Volume" + bus
	s.max_value = 1.0
	s.step = 0.05
	s.value = SoundDirector.master[bus]
	s.custom_minimum_size = Vector2(0, 56)
	s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	s.focus_mode = Control.FOCUS_NONE
	for part: Array in [["slider", Color(0.6, 0.72, 0.95, 0.16), 0], ["grabber_area", ICE, 0], ["grabber_area_highlight", ICE, 0]]:
		var x := StyleBoxFlat.new()
		x.bg_color = part[1]
		x.content_margin_top = 2
		x.content_margin_bottom = 2
		s.add_theme_stylebox_override(part[0], x)
	for g in ["grabber", "grabber_highlight"]:
		s.add_theme_icon_override(g, _knob())
	row.add_child(s)
	var pct := label("", 23, PAPER, bold)
	pct.custom_minimum_size = Vector2(70, 56)
	pct.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	pct.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	pct.text = "%d%%" % roundi(s.value * 100)
	row.add_child(pct)
	s.value_changed.connect(func(v: float):
		pct.text = "%d%%" % roundi(v * 100)
		SoundDirector.master[bus] = v
		SoundDirector.apply_volume())
	s.drag_ended.connect(func(_c): SoundDirector.save_volume())
	return row


static var _knob_tex: ImageTexture

## Bolinha clara do controle de volume.
static func _knob() -> ImageTexture:
	if _knob_tex == null:
		var im := Image.create(36, 36, false, Image.FORMAT_RGBA8)
		for y in 36:
			for x in 36:
				im.set_pixel(x, y, Color(PAPER, clampf(13.0 - Vector2(x - 17.5, y - 17.5).length(), 0.0, 1.0)))
		_knob_tex = ImageTexture.create_from_image(im)
	return _knob_tex


# ------------------------------------------------------------------ uso

## Mostra a arma (em 3D, para girar) ou o samurai.
func expose(on: bool) -> void:
	piece.visible = on
	model.visible = not on
	piece.show_item(picked)
	swap.text = "Ver samurai" if on else "Ver item"
	_appear()


## A figura surge aos poucos.
func _appear() -> void:
	if fade:
		fade.kill()
	fade = create_tween()
	fade.tween_method(func(v: float): scene.set_shader_parameter("figure", v), 0.0, 1.0 if tab == "itens" else 0.0, 0.28)


## Dedos sobre a figura. Por aqui (e nao pela interface) para o segundo dedo
## contar e para soltar fora dela nao deixar um dedo preso.
func _input(e: InputEvent) -> void:
	if not visible or tab != "itens" or not (e is InputEventScreenTouch or e is InputEventScreenDrag):
		return
	if e is InputEventScreenTouch and e.pressed:
		if not view.get_global_rect().has_point(e.position) or swap.get_global_rect().has_point(e.position):
			return
		if not piece.visible:
			body_finger = e.index
	if piece.visible:
		if e is InputEventScreenDrag and not piece.fingers.has(e.index):
			return
		piece.touch(e)
	elif e.index == body_finger:
		if e is InputEventScreenDrag:
			turn += e.relative.x * 0.011
		elif not e.pressed:
			body_finger = -1


func in_use(id: String) -> bool:
	if Arms.ITEMS.has(id):
		return game.player.equipped == "" and Arms.wielded == id
	return game.player.equipped == id


func count(id: String) -> int:
	if Arms.ITEMS.has(id):
		return 1 if Arms.has(id) else 0
	if Materials.ITEMS.has(id):
		return Materials.count(id)
	return game.remedies if id == HERB else int(game.player.ammo.get(id, 0))


func show_tab(id: String) -> void:
	tab = id
	for t: String in pages:
		pages[t].visible = t == id
		var b: Button = tab_buttons[t]
		b.get_child(0).visible = t == id
		for c in ["font_color", "font_hover_color", "font_pressed_color"]:
			b.add_theme_color_override(c, PAPER if t == id else DIM)
	sure = ""
	var home := find_child("TelaInicial", true, false) as Button
	if home:
		home.text = "Tela inicial"
	scene.set_shader_parameter("quiet", 0.0 if id == "itens" else 1.0)
	piece.fingers.clear()
	body_finger = -1
	if id == "salvar":
		_show_save("")
	_appear()


func pick(id: String) -> void:
	picked = id
	if piece.visible:
		piece.show_item(id)
	refresh()


## O botao azul: equipar, guardar ou usar.
func _act() -> void:
	if Materials.ITEMS.has(picked):
		return
	if picked == HERB:
		game.use_remedy()
	elif Arms.ITEMS.has(picked):
		game.player.wield(picked)
		game.sound.sfx.ui("ui_equip")
		game._update_throw_ui()
	else:
		game._on_inventory_pick(picked)
	refresh()


func refresh() -> void:
	var p := game.player
	for s: Slot in slots.values():
		s.queue_redraw()
		s.visible = count(s.id) > 0 or not (Arms.ITEMS.has(s.id) or Materials.ITEMS.has(s.id))  # o que falta achar nem aparece
	life.value = p.hp / Player.MAX_HP
	life.text = "%d / %d" % [ceili(p.hp), int(Player.MAX_HP)]
	ess.value = p.essence / Player.ESSENCE_MAX
	ess.text = "%d / %d" % [int(p.essence), int(Player.ESSENCE_MAX)]
	life.queue_redraw()
	ess.queue_redraw()
	_show_bag()
	var arm: Dictionary = Arms.ITEMS.get(picked, {})
	var stuff: Dictionary = Materials.ITEMS.get(picked, {})
	act.visible = stuff.is_empty()
	var card := arm if arm else stuff
	kind_l.text = card["kind"] if card else ABOUT[picked][0]
	about_l.text = card["about"] if card else ABOUT[picked][1]
	if stuff:  # so guardado: ainda nao ha receita de melhoria
		name_l.text = stuff["name"]
		stats.rows = []
	elif arm:
		var light := float(Player.ATTACKS["light1"]["power"]) * Enemy.DAMAGE_PER_POWER
		var heavy := float(Player.ATTACKS["heavy"]["power"]) * Enemy.DAMAGE_PER_POWER
		name_l.text = arm["name"]
		stats.rows = [["Leve", light / 52.0, "%d" % int(light)], ["Forte", heavy / 52.0, "%d" % int(heavy)], ["Rapidez", 0.7, "Média"]]
		act.text = "Em uso" if in_use(picked) else "Empunhar"
		act.disabled = in_use(picked)
	elif picked == HERB:
		name_l.text = "Erva medicinal"
		stats.rows = [["Cura", Game.REMEDY_HEAL / Player.MAX_HP, "%d" % int(Game.REMEDY_HEAL)], ["Quantidade", game.remedies / float(Game.REMEDY_MAX), "%d/%d" % [game.remedies, Game.REMEDY_MAX]]]
		var full := p.hp >= Player.MAX_HP
		act.text = "Vida cheia" if full and game.remedies > 0 else ("Nenhuma" if game.remedies <= 0 else "Usar")
		act.disabled = full or game.remedies <= 0 or p.is_dead()
	else:
		var d: Dictionary = Throwables.ITEMS[picked]
		var n := count(picked)
		var dmg := float(d["power"]) * Enemy.DAMAGE_PER_POWER
		var fan := int(d.get("fan", 1))
		name_l.text = String(d["name"]).get_slice(" (", 0)
		stats.rows = [["Dano", dmg * fan / 52.0, ("%d × %d" % [int(dmg), fan]) if fan > 1 else "%d" % int(dmg)],
			["Rapidez", (float(d["throw_speed"]) - 0.8) / 1.1, ["Lenta", "Média", "Alta"][clampi(int((float(d["throw_speed"]) - 1.0) / 0.35), 0, 2)]],
			["Quantidade", n / float(d["max"]), "%d/%d" % [n, d["max"]]]]
		act.text = "Guardar" if p.equipped == picked else "Equipar"
		act.disabled = false
	stats.queue_redraw()
	model.set_arm(Arms.wielded)
	if model.held_id != p.equipped:
		model.hold_item(p.equipped)
		model.set_sword_in_hand(p.equipped == "")
		turn = _best_turn()


## Lado do samurai que mostra o que ele tem na mao.
func _best_turn() -> float:
	return -0.5 if game.player.equipped == "" else 1.45


## Abre ou fecha. Com ela aberta o mapa deixa de ser desenhado.
func open(on: bool) -> void:
	visible = on
	get_viewport().disable_3d = on
	stage.render_target_update_mode = SubViewport.UPDATE_ALWAYS if on else SubViewport.UPDATE_DISABLED
	model.process_mode = Node.PROCESS_MODE_INHERIT if on else Node.PROCESS_MODE_DISABLED
	if not on:
		return
	turn = _best_turn()
	show_tab("itens")
	picked = game.player.equipped if game.player.equipped != "" else Arms.wielded
	piece.fingers.clear()
	body_finger = -1
	expose(true)
	refresh()
	modulate.a = 0.0
	create_tween().tween_property(self, "modulate:a", 1.0, 0.16)


func _process(delta: float) -> void:
	if visible:
		model.rotation.y = lerp_angle(model.rotation.y, turn, clampf(delta * 12.0, 0.0, 1.0))
