class_name GoodsCard
extends Button
## Quadrinho de um item na Bolsa e na venda: a foto sobre um brilho da cor da
## raridade, a quantidade e, na venda, o preco. Vazio, so a moldura.

const SIDE := Vector2(112, 122)
const GOLD := Color(1.0, 0.8, 0.42)

static var _glow: GradientTexture2D

var id := ""
var amount := 0
var price := 0  # 0: nao mostra
var chosen := false:
	set(v):
		if v != chosen:
			chosen = v
			queue_redraw()
var icon_tex: Texture2D
var coin_tex: Texture2D
var bold: Font


func _init() -> void:
	focus_mode = Control.FOCUS_NONE
	mouse_filter = Control.MOUSE_FILTER_PASS  # o dedo ainda rola a lista
	custom_minimum_size = SIDE
	for s in ["normal", "hover", "pressed", "disabled", "focus"]:
		add_theme_stylebox_override(s, StyleBoxEmpty.new())
	if _glow == null:
		_glow = GradientTexture2D.new()
		_glow.gradient = Gradient.new()
		_glow.gradient.colors = [Color(1, 1, 1, 0.62), Color(1, 1, 1, 0.16), Color(1, 1, 1, 0.0)]
		_glow.gradient.offsets = [0.0, 0.55, 1.0]
		_glow.fill = GradientTexture2D.FILL_RADIAL
		_glow.fill_from = Vector2(0.5, 0.5)
		_glow.fill_to = Vector2(0.5, 0.0)
		_glow.width = 96
		_glow.height = 96


func show_item(what: String, n: int, cost := 0) -> void:
	if what != id:
		icon_tex = picture(what) if what != "" else null
	id = what
	amount = n
	price = cost
	disabled = what == ""
	queue_redraw()


static func picture(what: String) -> Texture2D:
	return load(Inventory.UI + "icons/%s.png" % what)


func _draw() -> void:
	var r := Rect2(Vector2(2, 2), size - Vector2(4, 4))
	var tone: Color = Goods.TINT[Goods.rare(id)] if id != "" else Color(0.6, 0.66, 0.8)
	var box := StyleBoxFlat.new()
	box.set_corner_radius_all(9)
	box.bg_color = Color(0.05, 0.045, 0.075, 0.82) if id != "" else Color(0.04, 0.045, 0.075, 0.42)
	box.border_color = GOLD if chosen else Color(tone, 0.42 if id != "" else 0.13)
	box.set_border_width_all(3 if chosen else 1)
	draw_style_box(box, r)
	if id == "":
		return
	var low := 26.0 if price > 0 else 6.0
	var side := minf(r.size.x - 12.0, r.size.y - low - 6.0)
	var at := Vector2(size.x / 2, r.position.y + 5.0 + side / 2)
	draw_texture_rect(_glow, Rect2(at - Vector2.ONE * side * 0.56, Vector2.ONE * side * 1.12), false, Color(tone, 1.0 if chosen else 0.72))
	draw_texture_rect(icon_tex, Rect2(at - Vector2.ONE * side / 2, Vector2.ONE * side), false)
	if amount > 1:
		var t := "×%d" % amount
		var w := bold.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, 20).x
		draw_string_outline(bold, Vector2(r.end.x - w - 9, r.position.y + 25), t, HORIZONTAL_ALIGNMENT_LEFT, -1, 20, 7, Color(0.02, 0.02, 0.04, 0.95))
		draw_string(bold, Vector2(r.end.x - w - 9, r.position.y + 25), t, HORIZONTAL_ALIGNMENT_LEFT, -1, 20, Inventory.PAPER)
	if price > 0:
		var t := str(price)
		var w := bold.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, 19).x
		var x := size.x / 2 - (w + 24) / 2
		draw_texture_rect(coin_tex, Rect2(x - 2, r.end.y - 27, 24, 24), false)
		draw_string(bold, Vector2(x + 24, r.end.y - 9), t, HORIZONTAL_ALIGNMENT_LEFT, -1, 19, GOLD)
