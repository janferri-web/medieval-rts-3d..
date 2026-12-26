class_name WantedHud
extends Control
## Avisos curtos dos Procurados sobre o jogo: a barra de reconhecer e prender, a
## nota e o cartao de missao completa. Nao pega toque.

var scene: WantedScene
var bold: Font
var body: Font
var note_l: Label
var note_t := 0.0
var card: PanelContainer
var card_t := 0.0


func _ready() -> void:
	name = "AvisosProcurados"
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	bold = Inventory.font("forte")
	body = Inventory.font("texto")
	note_l = Label.new()
	note_l.add_theme_font_override("font", bold)
	note_l.add_theme_font_size_override("font_size", 23)
	note_l.add_theme_color_override("font_color", Color(0.97, 0.9, 0.74))
	note_l.add_theme_color_override("font_outline_color", Color(0, 0, 0, 0.75))
	note_l.add_theme_constant_override("outline_size", 7)
	note_l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	note_l.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	note_l.offset_top = 96
	note_l.offset_bottom = 130
	note_l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	note_l.modulate.a = 0.0
	add_child(note_l)


func note(text: String) -> void:
	note_l.text = text
	note_t = 4.0


## Missao completa: o que valeu e o premio. O jogo nao para.
func done(r: Dictionary) -> void:
	if card:
		card.queue_free()
	card = PanelContainer.new()
	card.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var x := StyleBoxFlat.new()
	x.bg_color = WantedBook.PAPER
	x.border_color = WantedBook.EDGE
	x.set_border_width_all(2)
	x.set_corner_radius_all(3)
	x.set_content_margin_all(20)
	x.shadow_color = Color(0, 0, 0, 0.45)
	x.shadow_size = 10
	card.add_theme_stylebox_override("panel", x)
	var col := VBoxContainer.new()
	col.mouse_filter = Control.MOUSE_FILTER_IGNORE
	card.add_child(col)
	var id: String = r["id"]
	var rows := [["Missão completa", 28, bold], ["%s: %s" % [Wanted.CASES[id]["name"], WantedBook._fate(id).to_lower()], 24, body], ["%d moedas e %s" % [r["coins"], Wanted.PRIZES[r["prize"]][0]], 23, bold], ["O livro foi atualizado.", 21, body]]
	if Wanted.all_done():
		rows.append(["Agora chamam você de %s." % Wanted.TITLE, 23, bold])
	elif Wanted.count() == 3 and Wanted.sheet == "encontrada":
		rows.append(["Caiu um papel solto do livro.", 21, bold])
	for w: Array in rows:
		var l := Label.new()
		l.text = w[0]
		l.add_theme_font_size_override("font_size", w[1])
		l.add_theme_font_override("font", w[2])
		l.add_theme_color_override("font_color", WantedBook.INK)
		l.mouse_filter = Control.MOUSE_FILTER_IGNORE
		col.add_child(l)
	add_child(card)
	card.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	card.position = Vector2(size.x / 2 - 190, 140)
	card.custom_minimum_size.x = 380
	card_t = 6.5


func _process(delta: float) -> void:
	note_t -= delta
	note_l.modulate.a = clampf(note_t, 0.0, 1.0)
	card_t -= delta
	if card:
		card.modulate.a = clampf(card_t, 0.0, 1.0)
		if card_t <= 0.0:
			card.queue_free()
			card = null
	queue_redraw()


func _draw() -> void:
	if scene == null:
		return
	var k := 0.0
	var text := ""
	if scene.tie_t >= 0.0:
		k = scene.tie_t / WantedScene.TIE
		text = "Prendendo"
	elif scene.look_t > 0.05:
		k = scene.look_t / WantedScene.LOOK
		text = "Reconhecendo"
	if text == "":
		return
	var c := Vector2(size.x / 2, size.y * 0.7)
	var w := bold.get_string_size(text, HORIZONTAL_ALIGNMENT_LEFT, -1, 24).x
	draw_string_outline(bold, c + Vector2(-w / 2, -14), text, HORIZONTAL_ALIGNMENT_LEFT, -1, 24, 7, Color(0, 0, 0, 0.75))
	draw_string(bold, c + Vector2(-w / 2, -14), text, HORIZONTAL_ALIGNMENT_LEFT, -1, 24, Color(0.97, 0.9, 0.74))
	draw_rect(Rect2(c + Vector2(-122, -2), Vector2(244, 14)), Color(0, 0, 0, 0.6))
	draw_rect(Rect2(c + Vector2(-120, 0), Vector2(240 * clampf(k, 0, 1), 10)), Color(0.86, 0.72, 0.42))
