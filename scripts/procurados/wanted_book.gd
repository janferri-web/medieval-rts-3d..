class_name WantedBook
extends Control
## O Livro dos Procurados na tela: capa de couro vinho, papel marfim e tinta. Deitado,
## o indice fica na folha esquerda e a ficha na direita; em tela estreita, uma folha
## por vez. Um toque no papel vira a pagina. O jogo fica parado.

signal closed

const PAPER := Color(0.91, 0.855, 0.72)
const EDGE := Color(0.62, 0.52, 0.36)
const INK := Color(0.13, 0.075, 0.06)
const FADED := Color(0.36, 0.26, 0.2)
const WINE := Color(0.4, 0.055, 0.085)
const DIR := "res://assets/ui/procurados/"
const TALK := [["Oficial", "O que você olha primeiro?"], ["Herói", "O rosto."], ["Oficial", "Olhe o verso. O selo da guarda deixa dois cortes. Se o papel estiver inteiro, alguém quer usar a sua espada."]]
const DOUBT := [["Herói", "Quanto tempo faz que isso está aqui?"], ["Oficial", "Tempo suficiente para alguém levar uma cópia."]]
const STATE := {"reservado": "Reservado", "publicado": "Publicado", "investigando": "Em investigação", "prova": "Prova encontrada", "identificado": "Identificado", "rendido": "Rendido", "custodia": "Sob custódia", "morte": "Morte comprovada", "registrado": "Registrado"}
const ASK := "A investigar"

var game: Game
var where := "bolso"  # quadro, mesa ou bolso
var guard := false  # o oficial esta na mesa
var page := "LP01"
var said := 0  # fala da apresentacao
var compared := false
var result := {}  # a entrega que acabou de acontecer
var asked := false
var narrow := false
var listing := false
var back: ColorRect
var cover: Cover
var left: Control
var right: Control
var flip: Flip
var bold: Font
var body: Font
var title: Font
var _down := Vector2.ZERO
var _down_at := 0


static func portrait(id: String) -> Texture2D:
	var f := DIR + id.to_lower() + ".webp"
	return load(f) if ResourceLoader.exists(f) else null


# ------------------------------------------------------------------ desenho

## Couro, miolo e as duas folhas.
class Cover:
	extends Control
	var pages: Array = []  # Rect2
	var speck: Texture2D

	func _ready() -> void:
		var n := FastNoiseLite.new()
		n.seed = 4
		n.frequency = 0.012
		n.fractal_octaves = 5
		var im := Image.create(256, 256, false, Image.FORMAT_RGBA8)
		for y in 256:
			for x in 256:
				var v := n.get_noise_2d(x, y)
				im.set_pixel(x, y, Color(0.45, 0.3, 0.14, clampf(0.1 + v * 0.36, 0.0, 0.3)))
		speck = ImageTexture.create_from_image(im)

	func _draw() -> void:
		if pages.is_empty():
			return
		var all: Rect2 = pages[0]
		for r: Rect2 in pages:
			all = all.merge(r)
		var c := all.grow(17)
		draw_rect(Rect2(c.position + Vector2(8, 12), c.size), Color(0, 0, 0, 0.45))
		var x := StyleBoxFlat.new()
		x.bg_color = WINE.darkened(0.25)
		x.set_corner_radius_all(12)
		x.border_color = WINE.darkened(0.6)
		x.set_border_width_all(3)
		draw_style_box(x, c)
		var in_ := c.grow(-8)
		var stitch := WINE.lightened(0.28)
		for i in int(in_.size.x / 16.0):  # costura
			for y: float in [in_.position.y, in_.end.y]:
				draw_line(Vector2(in_.position.x + i * 16 + 3, y), Vector2(in_.position.x + i * 16 + 11, y), stitch, 1.5)
		for i in int(in_.size.y / 16.0):
			for z: float in [in_.position.x, in_.end.x]:
				draw_line(Vector2(z, in_.position.y + i * 16 + 3), Vector2(z, in_.position.y + i * 16 + 11), stitch, 1.5)
		for i in 4:  # o miolo: folhas debaixo
			draw_rect(all.grow(4 - i), EDGE.lightened(0.09 * i) if i % 2 else EDGE.darkened(0.15))
		for k in pages.size():
			var r: Rect2 = pages[k]
			draw_rect(r, PAPER)
			draw_texture_rect(speck, r, true)
			var gutter := r.end.x if k == 0 and pages.size() > 1 else r.position.x  # sombra do meio
			var s := -1.0 if k == 0 and pages.size() > 1 else 1.0
			var w := minf(70.0, r.size.x * 0.2)
			draw_polygon(PackedVector2Array([Vector2(gutter, r.position.y), Vector2(gutter + s * w, r.position.y), Vector2(gutter + s * w, r.end.y), Vector2(gutter, r.end.y)]),
				PackedColorArray([Color(0.25, 0.13, 0.05, 0.42), Color(0.25, 0.13, 0.05, 0), Color(0.25, 0.13, 0.05, 0), Color(0.25, 0.13, 0.05, 0.42)]))
			for e: Array in [[r.position, Vector2(r.size.x, 0), Vector2(0, 26)], [Vector2(r.position.x, r.end.y), Vector2(r.size.x, 0), Vector2(0, -34)]]:  # beiras queimadas de sol
				draw_polygon(PackedVector2Array([e[0], e[0] + e[1], e[0] + e[1] + e[2], e[0] + e[2]]), PackedColorArray([Color(0.5, 0.33, 0.14, 0.3), Color(0.5, 0.33, 0.14, 0.3), Color(0.5, 0.33, 0.14, 0), Color(0.5, 0.33, 0.14, 0)]))


## A folha que vira.
class Flip:
	extends Control
	var rect := Rect2()
	var k := 1.0
	var way := 1.0

	func _draw() -> void:
		if k >= 1.0:
			return
		var spine := rect.position.x if way > 0 else rect.end.x
		var w := rect.size.x * (1.0 - k) * way
		var lift := sin(k * PI) * 26.0
		var pts := PackedVector2Array([Vector2(spine, rect.position.y), Vector2(spine + w, rect.position.y - lift), Vector2(spine + w, rect.end.y - lift * 0.4), Vector2(spine, rect.end.y)])
		draw_polygon(pts, PackedColorArray([PAPER.darkened(0.25), PAPER, PAPER.darkened(0.04), PAPER.darkened(0.3)]))
		draw_polyline(PackedVector2Array([pts[0], pts[1], pts[2], pts[3]]), EDGE.darkened(0.2), 1.5)


## Carimbo da guarda.
class Stamp:
	extends Control
	var text := ""
	var font: Font
	var tint := WINE
	var tilt := -0.12

	func _draw() -> void:
		draw_set_transform(size / 2, tilt)
		var w := font.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, 30).x
		var r := Rect2(-w / 2 - 12, -21, w + 24, 42)
		draw_rect(r, Color(tint, 0.1))
		draw_rect(r, Color(tint, 0.85), false, 3.5)
		draw_rect(r.grow(-5), Color(tint, 0.7), false, 1.2)
		draw_string(font, Vector2(-w / 2, 11), text, HORIZONTAL_ALIGNMENT_LEFT, -1, 30, Color(tint, 0.9))


## Cinco pinceladas: quantas cheias.
class Marks:
	extends Control
	var n := 0

	func _draw() -> void:
		for i in 5:
			var x := 4.0 + i * 25.0
			var p := PackedVector2Array([Vector2(x + 7, 3), Vector2(x + 15, 5), Vector2(x + 10, 21), Vector2(x + 1, 25)])
			if i < n:
				draw_colored_polygon(p, INK)
			else:
				p.append(p[0])
				draw_polyline(p, Color(FADED, 0.6), 1.4, true)


## Icone do estado: a forma diz o mesmo que o texto.
class Sign:
	extends Control
	var what := ""
	var tint := INK

	func _draw() -> void:
		var c := size / 2
		match what:
			"reservado":  # cadeado
				draw_rect(Rect2(c + Vector2(-8, -1), Vector2(16, 12)), tint)
				draw_arc(c + Vector2(0, -2), 5.5, PI, TAU, 12, tint, 2.6, true)
			"publicado":  # folha com prego
				draw_rect(Rect2(c + Vector2(-7, -9), Vector2(14, 19)), tint, false, 2.0)
				draw_circle(c + Vector2(0, -7), 2.6, tint)
			"investigando":  # lupa
				draw_arc(c + Vector2(-2, -2), 6.5, 0, TAU, 20, tint, 2.4, true)
				draw_line(c + Vector2(3, 3), c + Vector2(10, 10), tint, 3.4, true)
			"prova":  # folha escrita
				draw_rect(Rect2(c + Vector2(-8, -10), Vector2(16, 20)), tint, false, 2.0)
				for i in 3:
					draw_line(c + Vector2(-4, -4 + i * 5), c + Vector2(4, -4 + i * 5), tint, 1.8)
			"identificado":  # olho
				draw_arc(c + Vector2(0, 6), 12, -PI * 0.83, -PI * 0.17, 14, tint, 2.2, true)
				draw_arc(c + Vector2(0, -6), 12, PI * 0.17, PI * 0.83, 14, tint, 2.2, true)
				draw_circle(c, 3.6, tint)
			"rendido", "custodia":  # corda com no
				draw_arc(c + Vector2(-5, 0), 5.5, 0, TAU, 16, tint, 2.6, true)
				draw_arc(c + Vector2(6, 0), 5.5, 0, TAU, 16, tint, 2.6, true)
			"morte":  # espada para baixo
				draw_line(c + Vector2(0, -10), c + Vector2(0, 11), tint, 2.8, true)
				draw_line(c + Vector2(-6, -5), c + Vector2(6, -5), tint, 2.8, true)
			_:  # registrado: visto
				draw_polyline(PackedVector2Array([c + Vector2(-8, 0), c + Vector2(-2, 7), c + Vector2(9, -8)]), tint, 3.4, true)


## O verso do papel contra a luz. true = os dois cortes; falso = riscos pintados.
class Seal:
	extends Control
	var real := true
	var t := 0.0

	func _process(d: float) -> void:
		t += d
		queue_redraw()

	func _draw() -> void:
		var r := Rect2(Vector2.ZERO, size)
		draw_rect(r, PAPER.darkened(0.1))
		draw_rect(r, EDGE.darkened(0.1), false, 2.0)
		var c := Vector2(size.x * 0.5, size.y * 0.52)
		var k := minf(size.x, size.y) * 0.34
		draw_circle(c, k, WINE if real else WINE.lerp(PAPER, 0.45))
		draw_arc(c, k * 0.78, 0, TAU, 40, WINE.lightened(0.18) if real else WINE.lerp(PAPER, 0.3), 2.5, true)
		var glow := 0.75 + 0.25 * sin(t * 2.2)
		var way := Vector2(0.52, -0.85)
		for s: Array in [[Vector2(-0.18, 0.0), 0.78], [Vector2(0.26, 0.1), 0.42]]:  # um longo e um curto
			var m: Vector2 = c + s[0] * k
			var a: Vector2 = m - way * k * s[1]
			var b: Vector2 = m + way * k * s[1]
			if real:  # aberto: a luz passa
				for w: Array in [[17.0, 0.12], [10.0, 0.25]]:
					draw_line(a, b, Color(1.0, 0.9, 0.55, w[1] * glow), w[0], true)
				draw_line(a, b, Color(0.2, 0.05, 0.03), 7.0, true)
				draw_line(a, b, Color(1.0, 0.96, 0.78, glow), 4.0, true)
			else:  # so tinta por cima, com a falha do pincel
				draw_line(a, b, INK, 5.0, true)
				draw_circle(b, 3.6, INK)


func _ready() -> void:
	name = "LivroProcurados"
	process_mode = Node.PROCESS_MODE_ALWAYS
	visible = false
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	bold = Inventory.font("forte")
	body = Inventory.font("texto")
	title = Inventory.font("titulo")
	back = ColorRect.new()
	back.color = Color(0.03, 0.02, 0.02, 0.8)
	back.mouse_filter = Control.MOUSE_FILTER_IGNORE
	back.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(back)
	cover = Cover.new()
	cover.mouse_filter = Control.MOUSE_FILTER_IGNORE
	cover.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(cover)
	left = Control.new()
	right = Control.new()
	for c: Control in [left, right]:
		c.mouse_filter = Control.MOUSE_FILTER_IGNORE
		add_child(c)
	flip = Flip.new()
	flip.mouse_filter = Control.MOUSE_FILTER_IGNORE
	flip.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(flip)
	resized.connect(func() -> void:
		if visible:
			build())


# ------------------------------------------------------------------ abrir e fechar

func open(from: String, officer := false) -> void:
	where = from
	guard = officer
	result = {}
	asked = false
	compared = Wanted.turned
	listing = false
	if not Wanted.told:
		page = "selo"
		said = 0
	elif where == "mesa" and not Wanted.waiting().is_empty():
		page = Wanted.waiting()[0]
	elif where == "mesa" and Wanted.sheet == "encontrada":
		page = "avulsa"
	elif Wanted.tracked != "":
		page = Wanted.tracked
	elif not page in Wanted.ORDER or page == "":
		page = _first()
	game.quiet(true, self)
	game.player.visible = true
	visible = true
	game.sound.sfx.ui("cloth")
	build()


func _first() -> String:
	for id: String in Wanted.ORDER:
		if Wanted.published(id) and not Wanted.registered(id):
			return id
	return "LP01"


func close() -> void:
	if not visible:
		return
	if page == "selo":
		_learned()
	visible = false
	game.quiet(false, self)
	game.sound.sfx.ui("ui_back")
	closed.emit()


func _notification(what: int) -> void:
	if what == NOTIFICATION_WM_GO_BACK_REQUEST and is_node_ready() and visible:
		step_back()


## Voltar do Android (ou Esc): primeiro fecha a lista, depois o livro.
func step_back() -> void:
	if listing:
		listing = false
		build()
	else:
		close()


func _unhandled_input(e: InputEvent) -> void:
	if visible and e.is_action_pressed("ui_cancel"):
		get_viewport().set_input_as_handled()
		step_back()


func _learned() -> void:
	Wanted.told = true
	Wanted.open_book()
	page = "LP01"


# ------------------------------------------------------------------ folhas

func pages() -> Array:
	var out: Array = Wanted.ORDER.duplicate()
	if Wanted.sheet != "":
		out.append("avulsa")
	if not Wanted.reserved().is_empty():
		out.append("reservadas")
	out.append("regras")
	return out


func go(to: String, way := 1.0) -> void:
	page = to
	result = {}
	asked = false
	listing = false
	game.sound.sfx.ui("cloth")
	build()
	flip.rect = Rect2(right.position, right.size)
	flip.way = way
	flip.k = 0.0
	flip.create_tween().tween_method(func(k: float) -> void:
		flip.k = k
		flip.queue_redraw(), 0.0, 1.0, 0.26)


func turn(way: int) -> void:
	if page == "selo":
		_next_line()
		return
	if not result.is_empty():
		return
	var l := pages()
	go(l[posmod(l.find(page) + way, l.size())], 1.0 if way > 0 else -1.0)


func px(n: int) -> int:
	return roundi(n * (1.3 if Wanted.large else 1.0))


func build() -> void:
	for c: Control in [left, right]:
		for n in c.get_children():
			c.remove_child(n)
			n.queue_free()
	var sl := 24.0 + game.controls._safe_left
	var sr := 24.0 + game.controls._safe_right
	var room := Rect2(sl, 22, size.x - sl - sr, size.y - 44)
	narrow = room.size.x < 900.0 or room.size.x < room.size.y * 1.15
	var w := minf(room.size.x, 660.0 if narrow else 1260.0) - 34
	var r := Rect2(room.position.x + (room.size.x - w) / 2, room.position.y + 15, w, room.size.y - 30)
	if narrow:
		cover.pages = [r]
		left.position = r.position
		left.size = r.size
		right.position = r.position
		right.size = r.size
		left.visible = listing
		right.visible = not listing
	else:
		var lw := roundf(w * 0.385)
		var a := Rect2(r.position, Vector2(lw, r.size.y))
		var b := Rect2(r.position + Vector2(lw + 2, 0), Vector2(w - lw - 2, r.size.y))
		cover.pages = [a, b]
		left.position = a.position
		left.size = a.size
		right.position = b.position
		right.size = b.size
		left.visible = true
		right.visible = true
	cover.queue_redraw()
	_index()
	_leaf()


func _text(what: String, n: int, col := INK, f: Font = null, wrap := true) -> Label:
	var l := Label.new()
	l.text = what
	l.add_theme_font_override("font", f if f else body)
	l.add_theme_font_size_override("font_size", px(n))
	l.add_theme_color_override("font_color", col)
	l.mouse_filter = Control.MOUSE_FILTER_PASS
	if wrap:
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	return l


func _button(id: String, what: String, act: Callable, main := false, wide := 0.0) -> Button:
	var b := Button.new()
	b.name = id
	b.text = what
	b.focus_mode = Control.FOCUS_NONE
	b.mouse_filter = Control.MOUSE_FILTER_PASS
	b.custom_minimum_size = Vector2(wide, 68)
	b.add_theme_font_override("font", bold)
	b.add_theme_font_size_override("font_size", px(22) if px(22) < 28 else 27)
	b.add_theme_stylebox_override("focus", StyleBoxEmpty.new())
	for s in ["normal", "hover", "pressed", "disabled"]:
		var x := StyleBoxFlat.new()
		x.set_corner_radius_all(4)
		x.content_margin_left = 16
		x.content_margin_right = 16
		x.border_color = WINE if main else INK
		x.set_border_width_all(2)
		x.bg_color = (WINE if s != "pressed" else WINE.lightened(0.15)) if main else Color(0.4, 0.25, 0.1, 0.22 if s == "pressed" else 0.06)
		b.add_theme_stylebox_override(s, x)
	for c in ["font_color", "font_hover_color", "font_pressed_color"]:
		b.add_theme_color_override(c, PAPER.lightened(0.3) if main else INK)
	b.pressed.connect(act)
	return b


## Toque curto no papel (sem arrastar) vira a folha.
func _tap(e: InputEvent, way: int) -> void:
	if not e is InputEventMouseButton or e.button_index != MOUSE_BUTTON_LEFT:
		return
	var at: Vector2 = (e as InputEventMouseButton).global_position
	if e.pressed:
		_down = at
		_down_at = Time.get_ticks_msec()
	elif _down_at > 0 and at.distance_to(_down) < 14.0 and Time.get_ticks_msec() - _down_at < 450:
		_down_at = 0
		turn.call_deferred(way)


func _column(page_: Control, foot: float, way: int) -> VBoxContainer:
	var s := ScrollContainer.new()
	s.name = "Folha"
	s.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	s.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER
	s.scroll_deadzone = 14
	s.position = Vector2(30, 20)
	s.size = page_.size - Vector2(58, 26 + foot)
	page_.add_child(s)
	var c := VBoxContainer.new()
	c.name = "Coluna"
	c.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	c.size_flags_vertical = Control.SIZE_EXPAND_FILL
	c.add_theme_constant_override("separation", 8)
	c.mouse_filter = Control.MOUSE_FILTER_PASS
	s.add_child(c)
	s.gui_input.connect(_tap.bind(way))
	return c


func _foot(page_: Control) -> HBoxContainer:
	var h := HBoxContainer.new()
	h.name = "Rodape"
	h.add_theme_constant_override("separation", 10)
	h.position = Vector2(26, page_.size.y - 80)
	h.size = Vector2(page_.size.x - 52, 68)
	page_.add_child(h)
	return h


# ------------------------------------------------------------------ indice

func _index() -> void:
	var c := _column(left, 78, -1)
	c.add_theme_constant_override("separation", 5)
	c.add_child(_text("Livro dos Procurados", 32, INK, title))
	c.add_child(_text("%s   %d de 6 registrados" % [Wanted.TITLE + "." if Wanted.all_done() else "Guarda de Bellavalle.", Wanted.count()], 18, FADED))
	for id: String in Wanted.ORDER:
		c.add_child(_row(id))
	var l := pages()
	for extra: Array in [["avulsa", "Folha avulsa"], ["reservadas", "Ordens reservadas"], ["regras", "Regras da guarda"]]:
		if extra[0] in l:
			var b := _button("Pagina_" + extra[0], extra[1], go.bind(extra[0]))
			b.alignment = HORIZONTAL_ALIGNMENT_LEFT
			if page == extra[0]:
				_mark(b)
			c.add_child(b)
	var h := _foot(left)
	h.add_child(_button("Fechar", "Fechar", close, false, 118))
	h.add_child(_button("Letra", "Letra menor" if Wanted.large else "Letra maior", func() -> void:
		Wanted.large = not Wanted.large
		build(), false, 150))
	if narrow:
		h.add_child(_button("Voltar", "Ver ficha", func() -> void:
			listing = false
			build(), true, 130))


func _mark(b: Button) -> void:
	var x := (b.get_theme_stylebox("normal") as StyleBoxFlat).duplicate() as StyleBoxFlat
	x.bg_color = Color(0.45, 0.2, 0.08, 0.24)
	x.border_color = WINE
	x.set_border_width_all(3)
	for s in ["normal", "hover"]:
		b.add_theme_stylebox_override(s, x)


func _row(id: String) -> Button:
	var c: Dictionary = Wanted.CASES[id]
	var st := Wanted.stage(id)
	var shut := st == "reservado"
	var b := _button("Ficha_" + id, "", go.bind(id))
	b.custom_minimum_size.y = 68 if not Wanted.large else 80
	if page == id:
		_mark(b)
	var g := _text(c["grade"], 32, WINE, title, false)
	g.position = Vector2(16, 12)
	b.add_child(g)
	var n := _text("Ficha fechada" if shut else c["name"], 23, FADED if shut else INK, bold, false)
	n.position = Vector2(56, 5)
	b.add_child(n)
	var i := Sign.new()
	i.what = st
	i.tint = FADED if shut else INK
	i.position = Vector2(54, 36 if not Wanted.large else 42)
	i.size = Vector2(26, 26)
	i.mouse_filter = Control.MOUSE_FILTER_IGNORE
	b.add_child(i)
	var end: String = STATE[st]
	if Wanted.registered(id):
		end = _fate(id) + " e pago"
	elif Wanted.tracked == id:
		end += ". Acompanhando"
	var t := _text(end, 18, FADED, body, false)
	t.position = Vector2(86, 36 if not Wanted.large else 42)
	b.add_child(t)
	for x: Label in [g, n, t]:
		x.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return b


static func _woman(id: String) -> bool:
	return id in ["LP02", "LP04"]


static func _fate(id: String) -> String:
	var s := "Preso" if Wanted.of(id)["end"] == "vivo" else "Morto"
	return s.left(-1) + "a" if _woman(id) else s


# ------------------------------------------------------------------ folha da direita

func _leaf() -> void:
	var foot := _foot(right)
	if narrow:
		foot.add_child(_button("Indice", "Índice", func() -> void:
			listing = true
			build(), false, 100))
	if not result.is_empty():
		_delivered(foot)
	elif page == "selo":
		_lesson(foot)
	elif page == "avulsa":
		_loose(foot)
	elif page == "reservadas":
		_reserved(foot)
	elif page == "regras":
		_rules(foot)
	else:
		_sheet(page, foot)


func _space(foot: HBoxContainer) -> void:
	var s := Control.new()
	s.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	s.mouse_filter = Control.MOUSE_FILTER_IGNORE
	foot.add_child(s)


func _arrows(foot: HBoxContainer) -> void:
	_space(foot)
	foot.add_child(_button("Anterior", "‹", turn.bind(-1), false, 68))
	foot.add_child(_button("Proxima", "›", turn.bind(1), false, 68))


func _fact(col: Container, head: String, what: String) -> void:
	var h := HBoxContainer.new()
	h.mouse_filter = Control.MOUSE_FILTER_PASS
	h.add_theme_constant_override("separation", 10)
	var a := _text(head, 19, FADED, bold, false)
	a.custom_minimum_size.x = px(94)
	a.vertical_alignment = VERTICAL_ALIGNMENT_TOP
	a.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	h.add_child(a)
	h.add_child(_text(what, 20, FADED if what == ASK else INK))
	col.add_child(h)


func _head(col: Container, what: String) -> void:
	var l := _text(what, 23, WINE, title)
	col.add_child(l)
	var r := ColorRect.new()
	r.color = Color(FADED, 0.45)
	r.custom_minimum_size.y = 1.5
	r.mouse_filter = Control.MOUSE_FILTER_PASS
	col.add_child(r)


func _picture(tex: Texture2D, size_: Vector2) -> TextureRect:
	var t := TextureRect.new()
	t.texture = tex
	t.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	t.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
	t.custom_minimum_size = size_
	t.mouse_filter = Control.MOUSE_FILTER_PASS
	return t


func _stamp(on: Control, text: String, at: Vector2, tilt := -0.12) -> void:
	var s := Stamp.new()
	s.name = "Carimbo"
	s.text = text.to_upper()
	s.font = bold
	s.tilt = tilt
	s.position = at
	s.size = Vector2(190, 60)
	s.mouse_filter = Control.MOUSE_FILTER_IGNORE
	on.add_child(s)


func _sheet(id: String, foot: HBoxContainer) -> void:
	var c: Dictionary = Wanted.CASES[id]
	var col := _column(right, 78, 1)
	var st := Wanted.stage(id)
	if st == "reservado":  # so o grau e o requisito
		col.add_child(_text("Ordem de grau " + c["grade"], 38, INK, title))
		col.add_child(_text("Ficha fechada", 24, FADED, bold))
		col.add_child(_text(Wanted.barred(id), 23))
		var lock := Sign.new()
		lock.what = "reservado"
		lock.tint = Color(FADED, 0.55)
		lock.scale = Vector2.ONE * 5.0
		lock.custom_minimum_size = Vector2(30, 26)
		lock.mouse_filter = Control.MOUSE_FILTER_PASS
		col.add_child(lock)
		if SaveGame.path == SaveGame.HUNTED:
			foot.add_child(_button("Testar", "Testar", func() -> void:
				close()
				game.wanted.rehearse(id), false, 90))
		_arrows(foot)
		return
	var known := Wanted.identified(id)
	var seen: Array = Wanted.of(id)["seen"]
	var top := HBoxContainer.new()
	top.mouse_filter = Control.MOUSE_FILTER_PASS
	top.add_theme_constant_override("separation", 18)
	col.add_child(top)
	var pic := _picture(portrait(id), Vector2(236, 295))
	pic.size_flags_vertical = Control.SIZE_SHRINK_BEGIN
	top.add_child(pic)
	var facts := VBoxContainer.new()
	facts.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	facts.mouse_filter = Control.MOUSE_FILTER_PASS
	facts.add_theme_constant_override("separation", 4)
	top.add_child(facts)
	facts.add_child(_text(c["name"], 40, INK, title))
	facts.add_child(_text("%s. Grau %s" % [c["nick"], c["grade"]], 22, WINE, bold))
	_fact(facts, "Motivo", c["kind"])
	_fact(facts, "Lugar", c["spot"] if Wanted.hinted(id) else c["area"])
	_fact(facts, "Hora", Wanted.WINDOWS[c["window"]]["name"])
	_fact(facts, "Paga", "%d moedas. Entregue %s: %d" % [c["pay"], "viva" if _woman(id) else "vivo", Wanted.pay(id, true)])
	_fact(facts, "Prêmio", Wanted.PRIZES[c["prize"]][0])
	if Wanted.registered(id):
		_stamp(pic, _fate(id), Vector2(20, 180))
		_stamp(pic, "Pago", Vector2(50, 236), 0.07)
	elif Wanted.ended(id):
		_stamp(pic, _fate(id), Vector2(20, 210))
	# a proxima acao, numa linha
	var next := PanelContainer.new()
	next.mouse_filter = Control.MOUSE_FILTER_PASS
	var x := StyleBoxFlat.new()
	x.bg_color = Color(0.45, 0.2, 0.08, 0.13)
	x.border_color = WINE
	x.border_width_left = 5
	x.set_content_margin_all(10)
	x.content_margin_left = 16
	next.add_theme_stylebox_override("panel", x)
	next.add_child(_text(Wanted.step(id), 22, INK, bold))
	col.add_child(next)
	_head(col, "O caso")
	col.add_child(_text(c["crime"], 20))
	_fact(col, "Aparência", c["look"] if Wanted.hinted(id) else ASK)
	_fact(col, "Sinal", ("Procure quem " + c["sign"] + ".") if Wanted.knows(id, "prova") else ASK)
	_head(col, "Pistas")
	_clues(id, col)
	_head(col, "Atributos de luta")
	if known:
		var grid := GridContainer.new()
		grid.columns = 2 if narrow or Wanted.large else 4
		grid.mouse_filter = Control.MOUSE_FILTER_PASS
		grid.add_theme_constant_override("h_separation", 14)
		for i in 4:
			if grid.columns == 4 and i % 2 == 0 and i > 0:
				pass
			grid.add_child(_text(Wanted.STATS[i], 20, INK, bold, false))
			var m := Marks.new()
			m.name = "Marcas" + str(i)
			m.n = c["stats"][i]
			m.custom_minimum_size = Vector2(132, 30)
			m.mouse_filter = Control.MOUSE_FILTER_PASS
			grid.add_child(m)
		col.add_child(grid)
	else:
		col.add_child(_text(ASK, 20, FADED))
	_head(col, "Arma e golpes")
	if known or not seen.is_empty():
		col.add_child(_picture(load(DIR + "arma_%s.webp" % id.to_lower()), Vector2(300, 118)))
		_fact(col, "Arma", c["weapon"])
	else:
		_fact(col, "Arma", ASK)
	for m: String in c["moves"]:
		_fact(col, "Golpe", c["moves"][m] if m in seen else ASK)
	_fact(col, "Conselho", c["tip"] if known else ASK)
	if Wanted.registered(id):
		_head(col, "Depois")
		col.add_child(_text(c["after"], 20))
	# botoes: o que faz sentido agora
	if where == "mesa" and Wanted.ended(id) and not Wanted.registered(id):
		foot.add_child(_button("Apresentar", "Apresentar à guarda", _deliver.bind(id), true))
	elif where == "mesa" and c["prize"] in Wanted.held:
		foot.add_child(_button("Retirar", "Retirar o prêmio", _take.bind(c["prize"]), true))
	elif not Wanted.registered(id):
		if Wanted.tracked == id:
			var on: bool = Wanted.pointing
			foot.add_child(_button("Regiao", "Esconder seta" if on else "Mostrar região", func() -> void:
				Wanted.pointing = not Wanted.pointing
				build(), not on))
		else:
			foot.add_child(_button("Acompanhar", "Acompanhar", func() -> void:
				Wanted.track(id)
				game.sound.sfx.ui("ui_accept")
				build(), true))
	if SaveGame.path == SaveGame.HUNTED:  # arquivo de teste: pula direto para o encontro
		foot.add_child(_button("Testar", "Testar", func() -> void:
			close()
			game.wanted.rehearse(id), false, 90))
	_arrows(foot)


func _clues(id: String, col: Container) -> void:
	var c: Dictionary = Wanted.CASES[id]
	var any := false
	if Wanted.knows(id, "confissao"):
		var by := ""
		for o: String in Wanted.ORDER:
			if Wanted.CASES[o]["next"] == id:
				by = Wanted.CASES[o]["name"]
		col.add_child(_text("%s confessou: “%s”" % [by, _confession(id)], 20))
		any = true
	if Wanted.knows(id, "fala"):
		col.add_child(_text("%s: “%s”" % [c["talk"][0], c["talk"][1]], 20))
		any = true
	if Wanted.knows(id, "alt"):
		col.add_child(_text(c["alt"], 20))
		any = true
	elif Wanted.HALVES.has(id):
		for h: String in Wanted.HALVES[id]:
			if Wanted.got.has(id + "." + h):
				for k: Array in WantedScene.CLUES:
					if k[0] == id and k[1] == h:
						col.add_child(_text(k[6], 20))
						any = true
	if Wanted.knows(id, "prova"):
		_fact(col, "Prova", c["proof"])
	elif not Wanted.ended(id):
		_fact(col, "Prova", ASK)
		if any:
			col.add_child(_text(c["where"]["prova"], 20, FADED))
		else:
			col.add_child(_text(c["where"]["fala"], 20, FADED))
			col.add_child(_text("Ou: " + c["where"]["alt"], 20, FADED))


## Quem confessou sobre este caso foi o anterior.
func _confession(id: String) -> String:
	for o: String in Wanted.ORDER:
		if Wanted.CASES[o]["next"] == id:
			return Wanted.CASES[o]["confess"]
	return ""


# ------------------------------------------------------------------ a primeira licao

func _lesson(foot: HBoxContainer) -> void:
	var col := _column(right, 78, 1)
	col.add_child(_text("O verso do papel", 34, INK, title))
	var s := Seal.new()
	s.name = "Selo"
	s.custom_minimum_size = Vector2(300, 250)
	s.mouse_filter = Control.MOUSE_FILTER_PASS
	col.add_child(s)
	if guard:
		for i in mini(said + 1, TALK.size()):
			_say(col, TALK[i])
	else:
		col.add_child(_text("O oficial não está. Um bilhete na primeira folha ensina:", 20, FADED))
		col.add_child(_text(Wanted.RULE, 23))
	_space(foot)
	if guard and said < TALK.size() - 1:
		foot.add_child(_button("Pular", "Pular", func() -> void:
			_learned()
			go("LP01"), false, 110))
		foot.add_child(_button("Continuar", "Continuar", _next_line, true, 170))
	else:
		foot.add_child(_button("Continuar", "Levar a cópia de bolso", _next_line, true))


func _say(col: Container, l: Array) -> void:
	col.add_child(_text(l[0], 18, WINE, bold))
	col.add_child(_text(l[1], 23))


func _next_line() -> void:
	if guard and said < TALK.size() - 1:
		said += 1
		game.sound.sfx.ui("ui_accept")
		build()
		return
	_learned()
	go("LP01")


func _rules(foot: HBoxContainer) -> void:
	var col := _column(right, 78, 1)
	col.add_child(_text("Regras da guarda", 34, INK, title))
	var s := Seal.new()
	s.custom_minimum_size = Vector2(300, 190)
	s.mouse_filter = Control.MOUSE_FILTER_PASS
	col.add_child(s)
	for t: String in [Wanted.RULE, "Primeiro uma pista, depois a prova. Com a prova, olhe o gesto da pessoa por um instante, ou chegue perto e toque em Observar.", "Conter: o último golpe não mata. A pessoa se ajoelha e você prende. Vale 150% do valor.", "Combate livre: se ela morrer, vale só o valor-base.", "Quem escapa volta no próximo horário. As provas continuam aqui.", "Traga o recibo à mesa da prefeitura. O livro está sempre aberto, mesmo sem o oficial."]:
		col.add_child(_text("•  " + t, 21))
	if not Wanted.held.is_empty():
		_head(col, "Prêmios reservados na mesa")
		for p: String in Wanted.held:
			col.add_child(_text(Wanted.PRIZES[p][0], 21, INK, bold))
			if where == "mesa":
				col.add_child(_button("Retirar_" + p, "Retirar", _take.bind(p), true))
	_arrows(foot)


func _reserved(foot: HBoxContainer) -> void:
	var col := _column(right, 78, 1)
	col.add_child(_text("Ordens reservadas", 34, INK, title))
	col.add_child(_text("Só para leitura. Estes casos seguem outro caminho e a guarda não paga por eles.", 20, FADED))
	for r: Array in Wanted.reserved():
		_head(col, r[0])
		col.add_child(_text(r[1], 21, WINE, bold))
		col.add_child(_text(r[2], 21))
	_arrows(foot)


# ------------------------------------------------------------------ a folha avulsa

func _loose(foot: HBoxContainer) -> void:
	var col := _column(right, 78, 1)
	if not compared:
		if not Wanted.turned:  # a frente
			for t: Array in [["PROCURADO", 40, title], ["", 0, null], ["O SAMURAI DE BELLAVALLE", 25, bold], ["TRAZER COM VIDA", 27, title], ["Entregar também o livro. Sem abri-lo.", 21, body], ["500 moedas", 26, bold]]:
				if t[0] == "":
					col.add_child(_picture(portrait("heroi"), Vector2(200, 214)))
					continue
				var l := _text(t[0], t[1], INK, t[2])
				l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
				col.add_child(l)
			for d: Array in DOUBT:
				_say(col, d)
			foot.add_child(_button("Virar", "Virar a folha", func() -> void:
				Wanted.turned = true
				go("avulsa"), true))
		else:
			col.add_child(_text("O verso", 34, INK, title))
			var s := Seal.new()
			s.real = false
			s.custom_minimum_size = Vector2(300, 260)
			s.mouse_filter = Control.MOUSE_FILTER_PASS
			col.add_child(s)
			col.add_child(_text("Os dois riscos do selo são tinta. O verso é liso: nenhuma luz passa.", 23))
		foot.add_child(_button("Comparar", "Comparar com o selo da guarda", func() -> void:
			compared = true
			Wanted.turned = true
			go("avulsa"), Wanted.turned))
		return
	col.add_child(_text("Folha avulsa", 34, INK, title))
	var two := HBoxContainer.new()
	two.mouse_filter = Control.MOUSE_FILTER_PASS
	two.add_theme_constant_override("separation", 16)
	col.add_child(two)
	for real: bool in [true, false]:
		var v := VBoxContainer.new()
		v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		v.mouse_filter = Control.MOUSE_FILTER_PASS
		var s := Seal.new()
		s.name = "SeloVerdadeiro" if real else "SeloFalso"
		s.real = real
		s.custom_minimum_size = Vector2(150, 210)
		s.mouse_filter = Control.MOUSE_FILTER_PASS
		v.add_child(s)
		v.add_child(_text("Papel da guarda" if real else "A folha com o seu rosto", 21, INK, bold))
		v.add_child(_text("Dois cortes abertos, um longo e um curto. A luz atravessa." if real else "Dois riscos pintados. O papel está inteiro e a luz não passa.", 20))
		two.add_child(v)
	if Wanted.sheet == "encontrada":
		if where == "mesa":
			foot.add_child(_button("Mostrar", "Mostrar ao oficial" if guard else "Deixar o relato na mesa", _verify, true))
		else:
			col.add_child(_text("Mostre à guarda, na mesa da prefeitura.", 22, WINE, bold))
	else:
		_stamp(two, "Falsificada", Vector2.ZERO)
		var st := two.get_node("Carimbo") as Control
		two.remove_child(st)
		st.custom_minimum_size = Vector2(230, 64)
		col.add_child(st)
		col.add_child(_text("A guarda declarou a ordem falsa. Ninguém paga por esta folha. A cópia que sumiu está com alguém.", 21))
		if Wanted.sheet == "arquivada":
			col.add_child(_text("Arquivada: a matriz que imprimiu esta folha está presa na parede da prefeitura.", 21))
	_arrows(foot)


func _verify() -> void:
	Wanted.verify()
	_save()
	game.sound.sfx.ui("ui_equip")
	build()


# ------------------------------------------------------------------ entrega

func _save() -> void:
	SaveGame.write(game.snapshot())
	Game.saved_at = Game.played


## Paga, premia e anota de uma vez, e so depois mostra. Repetir nao paga de novo.
func _deliver(id: String) -> void:
	var before := Wanted.sheet
	var r := Wanted.register(id)
	if r.is_empty():
		return
	if Wanted.all_done():
		Wanted.archive()
	_save()
	game.show_coins()
	game.sound.sfx.ui("ui_equip")
	result = r
	result["avulsa"] = before == "" and Wanted.sheet == "encontrada"
	asked = false
	build()


func _delivered(foot: HBoxContainer) -> void:
	var id: String = result["id"]
	var c: Dictionary = Wanted.CASES[id]
	var col := _column(right, 78, 1)
	col.add_child(_text("Caso registrado", 34, INK, title))
	var top := HBoxContainer.new()
	top.mouse_filter = Control.MOUSE_FILTER_PASS
	top.add_theme_constant_override("separation", 18)
	col.add_child(top)
	var pic := _picture(portrait(id), Vector2(170, 212))
	top.add_child(pic)
	_stamp(pic, _fate(id), Vector2(-10, 120))
	_stamp(pic, "Pago", Vector2(6, 168), 0.07)
	var v := VBoxContainer.new()
	v.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	v.mouse_filter = Control.MOUSE_FILTER_PASS
	top.add_child(v)
	v.add_child(_text("%s, %s" % [c["name"], c["nick"]], 25, INK, bold))
	_fact(v, "Prova", c["proof"].get_slice(".", 0) + ".")
	_fact(v, "Valor", "%d moedas" % result["coins"])
	_fact(v, "Prêmio", Wanted.PRIZES[c["prize"]][0])
	v.add_child(_text(Wanted.PRIZES[c["prize"]][1], 19, FADED))
	if result["alive"]:
		if asked:
			_say(col, [c["name"], c["confess"]])
	if Wanted.all_done():
		_head(col, Wanted.TITLE)
		col.add_child(_text("A guarda escreve este nome na capa do seu livro. A matriz vai para a parede e a falsa ordem, para o arquivo.", 21))
		if Wanted.all_alive():
			_say(col, ["Oficial", "Os seis estão vivos. São seis testemunhas que podem responder por cada acusação."])
	if result["alive"] and not asked:
		foot.add_child(_button("Perguntar", "Quem mais estava envolvido?", func() -> void:
			asked = true
			build()))
	if c["prize"] in Wanted.held:
		foot.add_child(_button("Retirar", "Retirar o prêmio", _take.bind(c["prize"]), true))
	else:
		_space(foot)
		foot.add_child(_button("Seguir", "Continuar", func() -> void:
			var loose: bool = result["avulsa"]
			go("avulsa" if loose else (Wanted.waiting()[0] if not Wanted.waiting().is_empty() else _first())), true))


func _take(prize: String) -> void:
	if Wanted.take(prize):
		_save()
		game.sound.sfx.ui("ui_equip")
	build()
