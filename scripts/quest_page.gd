class_name QuestPage
extends Control
## Aba "Missoes" do inventario: quem precisa do samurai, quanto falta e o botao
## que liga a seta ate a pessoa.

var inv: Inventory
var list: VBoxContainer


func _init(i: Inventory) -> void:
	inv = i
	mouse_filter = Control.MOUSE_FILTER_IGNORE


func _ready() -> void:
	list = VBoxContainer.new()
	list.add_theme_constant_override("separation", 12)
	list.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	var s := inv._scroll(list)
	s.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(s)


## A historia, no alto: o objetivo de agora e o que ja se descobriu.
func _story() -> Control:
	var s := Story.page()
	var col := VBoxContainer.new()
	col.mouse_filter = Control.MOUSE_FILTER_PASS
	col.add_theme_constant_override("separation", 6)
	col.add_child(inv.label(s[0], 40, Inventory.PAPER, inv.title))
	col.add_child(_wrap(s[1], 26, Inventory.PAPER))
	for x: String in s[2]:
		col.add_child(_wrap(x, 21, Color(0.78, 0.84, 0.95)))
	var air := Control.new()
	air.custom_minimum_size.y = 10
	air.mouse_filter = Control.MOUSE_FILTER_PASS
	col.add_child(air)
	return col


## A Fresta da Muda, depois de examinada.
func _cleft() -> void:
	var text := Serpentes.page()
	if text == "":
		return
	var col := VBoxContainer.new()
	col.name = "Fresta"
	col.mouse_filter = Control.MOUSE_FILTER_PASS
	col.add_theme_constant_override("separation", 6)
	col.add_child(inv.label("Vale das Serpentes" if Serpentes.entered else "Fresta da Muda", 32, Inventory.PAPER, inv.title))
	col.add_child(_wrap(text, 21, Color(0.78, 0.84, 0.95)))
	list.add_child(col)


## Caderno de caca: uma entrada curta para cada bicho ja visto.
func _hunting() -> void:
	if not Game.map == "abrigo" and FaunaLog.book.is_empty():
		return
	var head := inv.label("Caderno de caça", 32, Inventory.PAPER, inv.title)
	head.name = "Caderno"
	list.add_child(head)
	if FaunaLog.book.is_empty():
		list.add_child(_wrap("Nada anotado. O pasto no alto e a mata da outra margem têm caça; o começo e o fim do dia são as melhores horas.", 21, Color(0.78, 0.84, 0.95)))
		return
	for kind: String in FaunaData.SPECIES:
		if not FaunaLog.book.has(kind):
			continue
		var p := FaunaLog.page(kind)
		var row := HBoxContainer.new()
		row.mouse_filter = Control.MOUSE_FILTER_PASS
		row.add_theme_constant_override("separation", 22)
		var art := TextureRect.new()
		art.texture = load("res://assets/ui/fauna/%s.png" % ("corco_branco" if kind == "corco" and FaunaLog.book[kind]["white"] else kind))
		art.custom_minimum_size = Vector2(150, 110)
		art.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		art.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_CENTERED
		art.mouse_filter = Control.MOUSE_FILTER_PASS
		row.add_child(art)
		var col := VBoxContainer.new()
		col.mouse_filter = Control.MOUSE_FILTER_PASS
		col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(col)
		col.add_child(inv.label(p[0], 26, Inventory.PAPER, inv.title))
		for x: String in p[1]:
			col.add_child(_wrap(x, 20, Color(0.78, 0.84, 0.95)))
		list.add_child(row)


func _wrap(text: String, px: int, color: Color) -> Label:
	var l := inv.label(text, px, color)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	return l


## Copia de bolso do Livro dos Procurados.
func _wanted() -> void:
	if inv.game.wanted == null or not Wanted.opened:
		return
	var row := HBoxContainer.new()
	row.name = "Procurados"
	row.mouse_filter = Control.MOUSE_FILTER_PASS
	row.add_theme_constant_override("separation", 24)
	var col := VBoxContainer.new()
	col.mouse_filter = Control.MOUSE_FILTER_PASS
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(col)
	col.add_child(inv.label("Livro dos Procurados", 32, Inventory.PAPER, inv.title))
	var who := Wanted.hunters()
	col.add_child(_wrap("%d de 6 vencidos.%s" % [Wanted.count(), " %s está caçando você." % Wanted.CASES[who[0]]["name"] if not who.is_empty() else ""], 21, Color(0.78, 0.84, 0.95)))
	if Wanted.opened:
		var b := Button.new()
		b.name = "AbrirLivro"
		b.text = "Abrir o livro"
		b.custom_minimum_size = Vector2(230, 68)
		b.size_flags_vertical = Control.SIZE_SHRINK_CENTER
		b.mouse_filter = Control.MOUSE_FILTER_PASS
		Inventory.dress(b, inv.bold, 22, "cheio")
		b.pressed.connect(func():
			inv.game._toggle_inventory()
			inv.game.wanted.book.open("bolso"))
		row.add_child(b)
	list.add_child(row)


func refresh() -> void:
	for c in list.get_children():
		list.remove_child(c)
		c.queue_free()
	list.add_child(_story())
	_cleft()
	_wanted()
	for m: Array in Quests.board():
		var box := PanelContainer.new()
		box.mouse_filter = Control.MOUSE_FILTER_PASS
		var x := StyleBoxFlat.new()
		x.bg_color = Color(0.05, 0.08, 0.16, 0.7)
		x.border_color = Color(Inventory.ICE, 0.5 if Quests.guide == m[0] else 0.14)
		x.set_border_width_all(1)
		x.set_corner_radius_all(4)
		x.set_content_margin_all(16)
		x.content_margin_left = 24
		box.add_theme_stylebox_override("panel", x)
		var row := HBoxContainer.new()
		row.mouse_filter = Control.MOUSE_FILTER_PASS
		row.add_theme_constant_override("separation", 24)
		box.add_child(row)
		var col := VBoxContainer.new()
		col.mouse_filter = Control.MOUSE_FILTER_PASS
		col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		row.add_child(col)
		col.add_child(inv.label(m[1], 28, Inventory.PAPER if not m[4] else Inventory.DIM, inv.title))
		col.add_child(inv.label(m[2], 21, Color(0.78, 0.84, 0.95)))
		if m[3] != "":
			var r := inv.label(m[3], 21, Color(1.0, 0.78, 0.42), inv.bold)
			r.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
			r.size_flags_vertical = Control.SIZE_EXPAND_FILL
			row.add_child(r)
		if inv.game.villagers.has(m[0]):
			var on: bool = Quests.guide == m[0]
			var b := Button.new()
			b.name = "Guiar_" + m[0]
			b.text = "Seguindo" if on else "Mostrar caminho"
			b.custom_minimum_size = Vector2(230, 62)
			b.size_flags_vertical = Control.SIZE_SHRINK_CENTER
			b.mouse_filter = Control.MOUSE_FILTER_PASS
			Inventory.dress(b, inv.bold, 22, "cheio" if on else "fino")
			b.pressed.connect(func():
				Quests.guide = "" if on else m[0]
				inv.game.sound.sfx.ui("ui_accept")
				refresh())
			row.add_child(b)
		list.add_child(box)
	_hunting()
	if inv.game.villagers.is_empty():
		list.add_child(inv.label("Todos eles estão em Rocca Bellavalle.", 21, Inventory.DIM))
