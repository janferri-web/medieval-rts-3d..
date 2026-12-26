class_name TalkMenu
extends Control
## Conversa: a pessoa a esquerda, a fala embaixo e as escolhas a direita.
## O jogo fica parado enquanto ela esta aberta.

signal picked(id: String)

const WIDE := 520.0

var game: Game
var words: Label
var list: VBoxContainer
var roll: ScrollContainer
var head: Label
var bold: Font
var body: Font
var shown := 0.0


func _ready() -> void:
	name = "Conversa"
	process_mode = Node.PROCESS_MODE_ALWAYS
	visible = false
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_STOP
	bold = Inventory.font("forte")
	body = Inventory.font("texto")
	for side: Array in [[Vector2(0.35, 0), Vector2(1, 0), 0.5], [Vector2(0, 0.45), Vector2(0, 1), 1.0]]:  # escurece a direita e embaixo
		var g := Gradient.new()
		g.colors = PackedColorArray([Color(0.01, 0.015, 0.035, 0.0), Color(0.01, 0.015, 0.035, 0.94)])
		var t := GradientTexture2D.new()
		t.gradient = g
		t.width = 64
		t.height = 64
		t.fill_from = side[0]
		t.fill_to = side[1]
		var r := TextureRect.new()
		r.texture = t
		r.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		r.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
		r.mouse_filter = Control.MOUSE_FILTER_IGNORE
		add_child(r)
	words = _label(27, Inventory.PAPER, body)
	words.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	words.vertical_alignment = VERTICAL_ALIGNMENT_BOTTOM
	words.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	words.offset_left = 60 + int(game.controls._safe_left)
	words.offset_right = -WIDE - 90 - int(game.controls._safe_right)
	words.offset_top = -190
	words.offset_bottom = -34
	add_child(words)
	var col := VBoxContainer.new()
	col.set_anchors_and_offsets_preset(Control.PRESET_RIGHT_WIDE)
	col.offset_left = -WIDE - 40 - int(game.controls._safe_right)
	col.offset_right = -40 - int(game.controls._safe_right)
	col.offset_top = 28
	col.offset_bottom = -30
	col.alignment = BoxContainer.ALIGNMENT_END
	col.add_theme_constant_override("separation", 10)
	col.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(col)
	head = _label(21, Inventory.ICE, bold)
	col.add_child(head)
	roll = ScrollContainer.new()
	roll.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	roll.vertical_scroll_mode = ScrollContainer.SCROLL_MODE_SHOW_NEVER
	roll.scroll_deadzone = 14
	col.add_child(roll)
	list = VBoxContainer.new()
	list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	list.add_theme_constant_override("separation", 8)
	roll.add_child(list)


func _label(px: int, col: Color, f: Font) -> Label:
	var l := Label.new()
	l.add_theme_font_override("font", f)
	l.add_theme_font_size_override("font_size", px)
	l.add_theme_color_override("font_color", col)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	return l


## choices: [[id, texto, nota, pode?, destaque?], ...]
func say(what: String, choices: Array, top := "") -> void:
	words.text = what
	words.visible_ratio = 0.0
	shown = 0.0
	head.text = top
	head.visible = top != ""
	for c in list.get_children():
		list.remove_child(c)
		c.queue_free()
	for c: Array in choices:
		var b := Button.new()
		b.name = "Fala_" + c[0]
		var ok: bool = c[3] if c.size() > 3 else true
		var tall := 74.0 if c[2] != "" else 62.0
		b.custom_minimum_size = Vector2(0, tall)
		b.mouse_filter = Control.MOUSE_FILTER_PASS
		b.disabled = not ok
		var main: bool = c.size() > 4 and c[4]
		Inventory.dress(b, bold, 24, "cheio" if main and ok else "fino")
		var ink := Color(0.03, 0.06, 0.15) if main and ok else (Inventory.PAPER if ok else Inventory.DIM)
		var t := _label(24, ink, bold)
		t.text = c[1]
		t.position = Vector2(20, 9 if c[2] != "" else 15)
		b.add_child(t)
		if c[2] != "":
			var n := _label(18, Color(ink, 0.8), body)
			n.text = c[2]
			n.position = Vector2(20, 41)
			b.add_child(n)
		b.pressed.connect(func(): picked.emit(c[0]))
		list.add_child(b)
	roll.scroll_vertical = 0
	_fit.call_deferred()


func _fit() -> void:
	var room := size.y - 58.0 - (34.0 if head.visible else 0.0)
	roll.custom_minimum_size.y = minf(list.get_combined_minimum_size().y, room)


func _process(delta: float) -> void:
	if visible and words.visible_ratio < 1.0:
		shown += delta * 55.0
		words.visible_ratio = clampf(shown / maxf(words.get_total_character_count(), 1.0), 0.0, 1.0)
