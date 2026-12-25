extends Control
## Tela inicial: jogar (continua de onde parou), comecar do zero ou Modo Teste (dojo).


func _ready() -> void:
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	var bg := TextureRect.new()
	bg.texture = load("res://assets/ui/noite.jpg")
	bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	bg.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(bg)
	var center := CenterContainer.new()
	center.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(center)
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 22)
	center.add_child(box)
	var title := Label.new()
	title.text = "SAMURAI SOMBRIO"
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title.add_theme_font_override("font", Inventory.font("titulo"))
	title.add_theme_font_size_override("font_size", 72)
	title.add_theme_color_override("font_color", Inventory.PAPER)
	title.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.8))
	title.add_theme_constant_override("shadow_offset_y", 3)
	box.add_child(title)
	var air := Control.new()
	air.custom_minimum_size.y = 40
	box.add_child(air)
	var saved := SaveGame.exists()
	_choice(box, "Jogar", "Continuar" if saved else "Jogar", "cheio", "res://scenes/main.tscn", func():
		SaveGame.read()
		SaveGame.on = true)
	if saved:
		_choice(box, "DoZero", "Começar do zero", "fino", "res://scenes/main.tscn", func():
			SaveGame.wipe()
			SaveGame.on = true, "Apagar tudo e começar de novo?")
	_choice(box, "ModoTeste", "Modo Teste (dojo)", "fino", "res://scenes/dojo.tscn", func(): SaveGame.on = false)


## ask: pergunta que o botao faz antes; so o segundo toque vale.
func _choice(box: Container, id: String, text: String, how: String, scene: String, before: Callable, ask := "") -> void:
	var b := Button.new()
	b.name = id
	b.text = text
	b.custom_minimum_size = Vector2(420, 84)
	b.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	Inventory.dress(b, Inventory.font("forte"), 32, how)
	b.pressed.connect(func():
		if ask != "" and b.text != ask:
			b.text = ask
			get_tree().create_timer(4.0).timeout.connect(func():
				if is_instance_valid(b) and b.text == ask:
					b.text = text)
			return
		for o: Button in box.find_children("*", "Button", true, false):
			o.disabled = true
		b.text = "Carregando..."
		Game.map = ""
		Game.door = ""  # comeca do comeco, nao da ultima porta atravessada
		Game.carry = {}
		before.call()
		await get_tree().process_frame  # mostra o aviso antes de carregar
		await get_tree().process_frame
		get_tree().change_scene_to_file(scene))
	box.add_child(b)
