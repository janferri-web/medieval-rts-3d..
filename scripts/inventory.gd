class_name Inventory
extends Control
## Tela do inventario: o samurai em 3D (arraste para girar) diante da lua
## azul, os itens com imagem, e as abas de golpes e ajustes.
## O jogo fica parado, e o mapa nem e desenhado, enquanto ela esta aberta.

signal closed

const UI := "res://assets/ui/"
const TRIM := Color(0.56, 0.66, 0.82)  # fio prateado
const PAPER := Color(0.88, 0.91, 0.96)
const DIM := Color(0.5, 0.56, 0.67)
const BLUE := Color(0.17, 0.36, 0.78)
const TABS := [["itens", "具", "Itens"], ["golpes", "技", "Golpes"], ["ajustes", "調", "Ajustes"]]
const HERB := WeaponView.HERB
const KATANA := WeaponView.KATANA
const ABOUT := {
	"katana": "Aço dobrado, fio vermelho. A companheira de sempre.",
	"kunai_pequena": "Leve e certeira. Sai da mão num instante.",
	"kunai_classica": "Lâmina pesada, que crava fundo e interrompe o golpe do inimigo.",
	"shuriken_4": "Quatro pontas. Boa para acertar vários lançamentos seguidos.",
	"shuriken_8": "Sai em leque: três de uma vez, cobrindo a frente.",
	"shuriken_gigante": "Lenta e devastadora. Atravessa vários inimigos e derruba.",
	"remedio": "Folhas amargas colhidas no vale. Fecham feridas na hora.",
}

var game: Game
var tab := "itens"
var picked := KATANA
var slots := {}  # item -> Slot
var pages := {}  # aba -> Control
var tab_buttons := {}
var model: Samurai
var stage: SubViewport
var piece: WeaponView  # a arma em exposicao
var swap: Button  # troca entre a arma e o samurai
var hint: Label
var view: TextureRect
var body_finger := -1  # dedo que gira o samurai
var turn := -0.5
var name_l: Label
var about_l: Label
var stats: Stats
var act: Button
var life: Bar
var ess: Bar
var bold: Font
var body: Font


# ------------------------------------------------------------------ pecas

## Quadro de um item: laca, cantos prateados, imagem, quantidade e o selo.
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
			glow = move_toward(glow, goal, delta * 7.0)
			queue_redraw()

	func _draw() -> void:
		var r := Rect2(Vector2.ZERO, size)
		var n := inv.count(id)
		draw_rect(r, Color(0.03, 0.042, 0.075, 0.92))
		for i in 6:  # brilho da laca, de cima para baixo
			draw_rect(Rect2(0, 0, size.x, size.y * (0.5 - i * 0.07)), Color(0.6, 0.75, 1, 0.01))
		if glow > 0.0:
			draw_rect(r, Color(Inventory.BLUE, 0.27 * glow))
		var pad := size.y * 0.03
		var side := size.y - pad * 2.0
		var tex := Rect2((size.x - side) / 2, pad, side, side).grow(size.y * 0.045 * glow)
		draw_texture_rect(icon_tex, tex, false, Color.WHITE if n > 0 else Color(0.55, 0.6, 0.7, 0.6))
		draw_rect(r.grow(-1), Color(Inventory.TRIM, 0.28 + 0.6 * glow), false, 1.5)
		var c := 16.0 + 8.0 * glow
		for q: Vector2 in [Vector2(0, 0), Vector2(1, 0), Vector2(0, 1), Vector2(1, 1)]:
			var p := q * size
			var d := Vector2(1, 1) - q * 2
			draw_line(p, p + Vector2(d.x * c, 0), Inventory.TRIM, 3.0)
			draw_line(p, p + Vector2(0, d.y * c), Inventory.TRIM, 3.0)
		var t := str(n) if id != Inventory.KATANA else ""
		var w := inv.bold.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, 30).x
		draw_string_outline(inv.bold, Vector2(size.x - w - 14, size.y - 12), t, HORIZONTAL_ALIGNMENT_LEFT, -1, 30, 8, Color(0, 0, 0, 0.8))
		draw_string(inv.bold, Vector2(size.x - w - 14, size.y - 12), t, HORIZONTAL_ALIGNMENT_LEFT, -1, 30, Inventory.PAPER if n > 0 else Inventory.DIM)
		if inv.in_use(id):  # selo azul: na mao
			var s := Rect2(10, 10, 34, 34)
			draw_rect(s, Inventory.BLUE)
			draw_rect(s.grow(-3), Color(0.85, 0.92, 1, 0.7), false, 1.0)
			draw_string(inv.bold, Vector2(14, 37), "装", HORIZONTAL_ALIGNMENT_LEFT, -1, 26, Color(0.93, 0.96, 1))


## Medidores do item: tracos inclinados, como cortes.
class Stats extends Control:
	var inv: Inventory
	var rows: Array = []  # [nome, 0..1, texto]

	func _draw() -> void:
		var x := 0.0
		var w := size.x / 3.0
		for r: Array in rows:
			draw_string(inv.body, Vector2(x, 20), r[0], HORIZONTAL_ALIGNMENT_LEFT, -1, 19, Inventory.DIM)
			var tw := inv.bold.get_string_size(r[2], HORIZONTAL_ALIGNMENT_LEFT, -1, 21).x
			draw_string(inv.bold, Vector2(x + w - 28 - tw, 20), r[2], HORIZONTAL_ALIGNMENT_LEFT, -1, 21, Inventory.PAPER)
			var n := 10
			var step := (w - 28) / n
			for i in n:
				var a := Vector2(x + i * step, 40)
				var on: bool = (i + 0.5) / n < r[1]
				draw_colored_polygon(PackedVector2Array([a + Vector2(5, -9), a + Vector2(step - 1, -9), a + Vector2(step - 6, 3), a + Vector2(0, 3)]),
					Inventory.BLUE if on else Color(0.7, 0.82, 1, 0.1))
			x += w


## Barra fina de vida ou Essencia.
class Bar extends Control:
	var inv: Inventory
	var title := ""
	var color := Color.WHITE
	var value := 1.0
	var text := ""

	func _draw() -> void:
		draw_string(inv.body, Vector2(0, 19), title, HORIZONTAL_ALIGNMENT_LEFT, -1, 19, Inventory.DIM)
		var tw := inv.bold.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, 19).x
		draw_string(inv.bold, Vector2(size.x - tw, 19), text, HORIZONTAL_ALIGNMENT_LEFT, -1, 19, Inventory.PAPER)
		draw_rect(Rect2(0, 27, size.x, 9), Color(0, 0, 0, 0.7))
		draw_rect(Rect2(1, 28, (size.x - 2) * value, 7), color)
		draw_rect(Rect2(0, 27, size.x, 9), Color(Inventory.TRIM, 0.5), false, 1.0)


## Traco de pincel que afina nas pontas (separador e aba atual).
class Stroke extends Control:
	var color := Color.WHITE

	func _init(c: Color, h := 3.0) -> void:
		color = c
		custom_minimum_size = Vector2(0, h)
		mouse_filter = Control.MOUSE_FILTER_IGNORE

	func _draw() -> void:
		var m := size.y / 2
		draw_polygon(PackedVector2Array([Vector2(0, m), Vector2(size.x * 0.12, 0), Vector2(size.x * 0.7, m * 0.5), Vector2(size.x, m), Vector2(size.x * 0.6, size.y), Vector2(size.x * 0.08, m * 1.6)]),
			PackedColorArray([Color(color, 0), color, color, Color(color, 0), color, color]))


# ------------------------------------------------------------------ montagem

static func font(kind: String) -> Font:
	var f := FontVariation.new()
	f.base_font = load(UI + "shippori_%s.ttf" % kind)
	f.fallbacks = [ThemeDB.fallback_font]  # simbolos dos botoes
	return f


## Botao de laca com fio prateado (usado tambem no alto da tela do jogo).
static func dress(b: Button, f: Font, px: int, filled := false) -> void:
	b.focus_mode = Control.FOCUS_NONE
	b.add_theme_font_override("font", f)
	b.add_theme_font_size_override("font_size", px)
	for s in ["normal", "hover", "pressed", "disabled"]:
		var x := StyleBoxFlat.new()
		x.bg_color = Color(0.055, 0.13, 0.33, 0.95) if filled else Color(0.025, 0.035, 0.065, 0.82)
		if s == "pressed":
			x.bg_color = x.bg_color.lightened(0.18)
		elif s == "disabled":
			x.bg_color = Color(0.06, 0.07, 0.095, 0.9)
		x.border_color = Color(TRIM, 0.25 if s == "disabled" else 0.85)
		x.set_border_width_all(2)
		x.set_corner_radius_all(2)
		x.content_margin_left = 18
		x.content_margin_right = 18
		b.add_theme_stylebox_override(s, x)
	for c in ["font_color", "font_hover_color", "font_pressed_color"]:
		b.add_theme_color_override(c, PAPER)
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
	bold = font("bold")
	body = font("medium")
	var bg := TextureRect.new()
	bg.texture = load(UI + "fundo.jpg")
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	bg.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	bg.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(bg)
	var edge := MarginContainer.new()
	edge.name = "Margem"
	edge.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	edge.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(edge)
	_fit()
	get_viewport().size_changed.connect(_fit)
	var all := VBoxContainer.new()
	all.add_theme_constant_override("separation", 14)
	edge.add_child(all)
	all.add_child(_header())
	var row := HBoxContainer.new()
	row.size_flags_vertical = Control.SIZE_EXPAND_FILL
	row.add_theme_constant_override("separation", 34)
	all.add_child(row)
	row.add_child(_portrait())
	var right := Control.new()
	right.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	right.size_flags_stretch_ratio = 1.9
	row.add_child(right)
	pages = {"itens": _items(), "golpes": _moves(), "ajustes": _settings()}
	for p: Control in pages.values():
		p.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		right.add_child(p)
	show_tab("itens")
	expose(false)
	pick(picked)


## Folga das bordas, contando o recorte da camera do celular.
func _fit() -> void:
	var e := get_node("Margem") as MarginContainer
	var c := game.controls
	e.add_theme_constant_override("margin_left", 40 + int(c._safe_left))
	e.add_theme_constant_override("margin_right", 40 + int(c._safe_right))
	e.add_theme_constant_override("margin_top", 20)
	e.add_theme_constant_override("margin_bottom", 26)


func _header() -> Control:
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 4)
	var h := HBoxContainer.new()
	h.add_theme_constant_override("separation", 14)
	box.add_child(h)
	h.add_child(label("忍具", 40, BLUE, bold))
	h.add_child(label("Inventário", 36, PAPER, bold))
	var gap := Control.new()
	gap.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	gap.mouse_filter = Control.MOUSE_FILTER_IGNORE
	h.add_child(gap)
	for t: Array in TABS:
		var b := Button.new()
		b.name = "Aba_" + t[0]
		b.text = "%s  %s" % [t[1], t[2]]
		b.custom_minimum_size = Vector2(158, 62)
		b.focus_mode = Control.FOCUS_NONE
		b.add_theme_font_override("font", bold)
		b.add_theme_font_size_override("font_size", 25)
		for s in ["normal", "hover", "pressed"]:
			b.add_theme_stylebox_override(s, StyleBoxEmpty.new())
		b.pressed.connect(func():
			show_tab(t[0])
			game.sound.sfx.ui("ui_accept"))
		var u := Stroke.new(BLUE, 6)
		u.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
		u.offset_top = -8
		b.add_child(u)
		h.add_child(b)
		tab_buttons[t[0]] = b
	var x := Button.new()
	x.name = "Fechar"
	x.text = "×"
	x.custom_minimum_size = Vector2(76, 62)
	dress(x, bold, 38)
	x.pressed.connect(func(): closed.emit())
	h.add_child(x)
	box.add_child(Stroke.new(Color(TRIM, 0.7), 3))
	return box


func _portrait() -> Control:
	var box := Control.new()
	box.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	box.custom_minimum_size.x = 360
	var moon := TextureRect.new()
	moon.texture = load(UI + "lua.png")
	moon.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	moon.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	moon.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	moon.offset_bottom = -96
	moon.offset_top = -6
	moon.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.add_child(moon)
	stage = SubViewport.new()
	stage.own_world_3d = true
	stage.transparent_bg = true
	stage.msaa_3d = Viewport.MSAA_4X
	stage.size = Vector2i(600, 760)
	stage.render_target_update_mode = SubViewport.UPDATE_DISABLED
	add_child(stage)
	WeaponView.lights(stage)
	model = Samurai.new()
	stage.add_child(model)
	piece = WeaponView.new()
	piece.position.y = 0.96
	piece.visible = false
	stage.add_child(piece)
	var cam := Camera3D.new()
	cam.fov = 27.0
	cam.position = Vector3(0, 0.93, 4.7)
	stage.add_child(cam)
	cam.current = true
	view = TextureRect.new()
	view.name = "Samurai"
	view.texture = stage.get_texture()
	view.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	view.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	view.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	view.offset_bottom = -92
	view.mouse_filter = Control.MOUSE_FILTER_IGNORE  # os dedos chegam por _input
	box.add_child(view)
	swap = Button.new()
	swap.name = "Trocar"
	swap.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_LEFT)
	swap.offset_left = 0
	swap.offset_right = 178
	swap.offset_top = -122
	swap.offset_bottom = -62
	dress(swap, bold, 21)
	swap.pressed.connect(func():
		expose(not piece.visible)
		game.sound.sfx.ui("ui_accept"))
	box.add_child(swap)
	hint = label("Gire com o dedo", 18, DIM)
	hint.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_RIGHT)
	hint.offset_left = -190
	hint.offset_top = -106
	hint.offset_bottom = -76
	hint.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	box.add_child(hint)
	var bars := HBoxContainer.new()
	bars.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	bars.offset_top = -46
	bars.add_theme_constant_override("separation", 26)
	box.add_child(bars)
	life = Bar.new()
	life.title = "Vida"
	life.color = Color(0.75, 0.1, 0.07)
	ess = Bar.new()
	ess.title = "Essência"
	ess.color = Color(0.5, 0.86, 0.66)
	for b: Bar in [life, ess]:
		b.inv = self
		b.custom_minimum_size = Vector2(0, 40)
		b.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		bars.add_child(b)
	return box


func _items() -> Control:
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 16)
	var grid := GridContainer.new()
	grid.columns = 4
	grid.size_flags_vertical = Control.SIZE_EXPAND_FILL
	grid.add_theme_constant_override("h_separation", 14)
	grid.add_theme_constant_override("v_separation", 14)
	box.add_child(grid)
	for id: String in [KATANA] + Throwables.ORDER + [HERB]:
		var s := Slot.new()
		s.name = "Item_" + id
		s.inv = self
		s.id = id
		s.icon_tex = load(UI + "icons/%s.png" % id)
		s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		s.size_flags_vertical = Control.SIZE_EXPAND_FILL
		s.pressed.connect(func():
			pick(id)
			expose(true)
			game.sound.sfx.ui("ui_accept"))
		grid.add_child(s)
		slots[id] = s
	var free := Panel.new()  # espaco para um achado futuro
	free.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var fb := StyleBoxFlat.new()
	fb.bg_color = Color(0.02, 0.028, 0.05, 0.6)
	fb.border_color = Color(TRIM, 0.14)
	fb.set_border_width_all(1)
	free.add_theme_stylebox_override("panel", fb)
	grid.add_child(free)
	var info := PanelContainer.new()
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(0.018, 0.026, 0.05, 0.85)
	sb.border_color = Color(TRIM, 0.4)
	sb.border_width_top = 1
	sb.border_width_bottom = 1
	sb.set_content_margin_all(16)
	sb.content_margin_left = 20
	info.add_theme_stylebox_override("panel", sb)
	box.add_child(info)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 22)
	info.add_child(row)
	var text := VBoxContainer.new()
	text.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	text.add_theme_constant_override("separation", 5)
	row.add_child(text)
	name_l = label("", 29, TRIM.lightened(0.25), bold)
	text.add_child(name_l)
	about_l = label("", 21)
	about_l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	about_l.custom_minimum_size.y = 58
	text.add_child(about_l)
	stats = Stats.new()
	stats.inv = self
	stats.custom_minimum_size = Vector2(0, 46)
	text.add_child(stats)
	act = Button.new()
	act.name = "Agir"
	act.custom_minimum_size = Vector2(184, 84)
	act.size_flags_vertical = Control.SIZE_SHRINK_CENTER
	dress(act, bold, 28, true)
	act.pressed.connect(_act)
	row.add_child(act)
	return box


func _scroll(inside: Control) -> ScrollContainer:
	var s := ScrollContainer.new()
	s.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	inside.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	s.add_child(inside)
	return s


func _moves() -> Control:
	var list := VBoxContainer.new()
	list.add_theme_constant_override("separation", 7)
	list.mouse_filter = Control.MOUSE_FILTER_PASS
	for m: Array in Game.MOVES:
		var row := HBoxContainer.new()
		row.add_theme_constant_override("separation", 20)
		row.mouse_filter = Control.MOUSE_FILTER_PASS
		var k := label(m[0], 24, TRIM.lightened(0.2), bold)
		k.custom_minimum_size.x = 250
		k.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		row.add_child(k)
		var d := label(m[1], 21)
		d.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		d.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(d)
		list.add_child(row)
		var line := ColorRect.new()
		line.color = Color(TRIM, 0.16)
		line.custom_minimum_size.y = 1
		line.mouse_filter = Control.MOUSE_FILTER_IGNORE
		list.add_child(line)
	return _scroll(list)


func _settings() -> Control:
	var list := VBoxContainer.new()
	list.add_theme_constant_override("separation", 16)
	list.add_child(label("Som", 27, TRIM.lightened(0.25), bold))
	for r: Array in [["Música", "Musica"], ["Ambiente", "Ambiente"], ["Efeitos", "Efeitos"], ["Vozes", "Vozes"]]:
		list.add_child(_volume(r[0], r[1]))
	list.add_child(Stroke.new(Color(TRIM, 0.4), 3))
	var last := HBoxContainer.new()
	last.add_theme_constant_override("separation", 24)
	list.add_child(last)
	var soft := Button.new()
	soft.name = "SustosReduzidos"
	soft.toggle_mode = true
	soft.button_pressed = SoundDirector.reduced
	soft.custom_minimum_size = Vector2(330, 66)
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
	anims.text = "Ver animações"
	anims.custom_minimum_size = Vector2(230, 66)
	dress(anims, bold, 23)
	anims.pressed.connect(func():
		get_viewport().disable_3d = false
		get_tree().paused = false
		get_tree().change_scene_to_file("res://scenes/viewer.tscn"))
	last.add_child(anims)
	return _scroll(list)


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
	for part: Array in [["slider", Color(0, 0, 0, 0.75), 1], ["grabber_area", BLUE, 0], ["grabber_area_highlight", BLUE, 0]]:
		var x := StyleBoxFlat.new()
		x.bg_color = part[1]
		x.border_color = Color(TRIM, 0.5)
		x.set_border_width_all(part[2])
		x.content_margin_top = 5
		x.content_margin_bottom = 5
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

## Losango prateado do controle de volume.
static func _knob() -> ImageTexture:
	if _knob_tex == null:
		var im := Image.create(40, 40, false, Image.FORMAT_RGBA8)
		for y in 40:
			for x in 40:
				var d := absf(x - 19.5) + absf(y - 19.5)
				var c := TRIM if d > 14.5 else Color(0.04, 0.08, 0.2)
				im.set_pixel(x, y, Color(c, clampf(19.5 - d, 0.0, 1.0)))
		_knob_tex = ImageTexture.create_from_image(im)
	return _knob_tex


# ------------------------------------------------------------------ uso

## Mostra a arma (em 3D, para girar) ou o samurai.
func expose(on: bool) -> void:
	piece.visible = on
	model.visible = not on
	piece.show_item(picked)
	swap.text = "Ver samurai" if on else "Ver item"
	hint.text = "Gire com o dedo"


## Dedos sobre a figura. Por aqui (e nao pela interface) para o segundo dedo
## contar e para soltar fora dela nao deixar um dedo preso.
func _input(e: InputEvent) -> void:
	if not visible or not (e is InputEventScreenTouch or e is InputEventScreenDrag):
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
	return game.player.equipped == ("" if id == KATANA else id)


func count(id: String) -> int:
	if id == KATANA:
		return 1
	return game.remedies if id == HERB else int(game.player.ammo.get(id, 0))


func show_tab(id: String) -> void:
	tab = id
	for t: String in pages:
		pages[t].visible = t == id
		var b: Button = tab_buttons[t]
		b.get_child(0).visible = t == id
		for c in ["font_color", "font_hover_color", "font_pressed_color"]:
			b.add_theme_color_override(c, PAPER if t == id else DIM)


func pick(id: String) -> void:
	picked = id
	if piece.visible:
		piece.show_item(id)
	refresh()


## O botao azul: equipar, guardar ou usar.
func _act() -> void:
	if picked == HERB:
		game.use_remedy()
	elif picked == KATANA:
		if game.player.equipped != "":
			game._on_inventory_pick(game.player.equipped)  # guarda a outra
	else:
		game._on_inventory_pick(picked)
	refresh()


func refresh() -> void:
	var p := game.player
	for s: Slot in slots.values():
		s.queue_redraw()
	life.value = p.hp / Player.MAX_HP
	life.text = "%d / %d" % [ceili(p.hp), int(Player.MAX_HP)]
	ess.value = p.essence / Player.ESSENCE_MAX
	ess.text = "%d / %d" % [int(p.essence), int(Player.ESSENCE_MAX)]
	life.queue_redraw()
	ess.queue_redraw()
	about_l.text = ABOUT[picked]
	if picked == KATANA:
		var light := float(Player.ATTACKS["light1"]["power"]) * Enemy.DAMAGE_PER_POWER
		var heavy := float(Player.ATTACKS["heavy"]["power"]) * Enemy.DAMAGE_PER_POWER
		name_l.text = "Katana"
		stats.rows = [["Leve", light / 52.0, "%d" % int(light)], ["Forte", heavy / 52.0, "%d" % int(heavy)], ["Rapidez", 0.7, "Média"]]
		act.text = "Em uso" if in_use(KATANA) else "Empunhar"
		act.disabled = in_use(KATANA)
	elif picked == HERB:
		name_l.text = "Erva medicinal"
		stats.rows = [["Cura", Game.REMEDY_HEAL / Player.MAX_HP, "%d" % int(Game.REMEDY_HEAL)], ["Quantidade", game.remedies / float(Game.REMEDY_MAX), "%d / %d" % [game.remedies, Game.REMEDY_MAX]]]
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
			["Quantidade", n / float(d["max"]), "%d / %d" % [n, d["max"]]]]
		act.text = "Guardar" if p.equipped == picked else "Equipar"
		act.disabled = false
	stats.queue_redraw()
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
	picked = game.player.equipped if game.player.equipped != "" else KATANA
	piece.fingers.clear()
	body_finger = -1
	expose(false)
	refresh()
	modulate.a = 0.0
	create_tween().tween_property(self, "modulate:a", 1.0, 0.16)


func _process(delta: float) -> void:
	if visible:
		model.rotation.y = lerp_angle(model.rotation.y, turn, clampf(delta * 12.0, 0.0, 1.0))
