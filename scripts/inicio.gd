extends Control
## Tela inicial: jogar (mapa sombrio) ou Modo Teste (dojo).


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
	box.add_theme_constant_override("separation", 22 if not SaveGame.exists() else 14)
	center.add_child(box)
	var title := Label.new()
	title.text = "SAMURAI SOMBRIO"
	title.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	title.add_theme_font_override("font", Inventory.font("titulo"))
	title.add_theme_font_size_override("font_size", 72 if not SaveGame.exists() else 56)
	title.add_theme_color_override("font_color", Inventory.PAPER)
	title.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.8))
	title.add_theme_constant_override("shadow_offset_y", 3)
	box.add_child(title)
	var air := Control.new()
	air.custom_minimum_size.y = 40 if not SaveGame.exists() else 4
	box.add_child(air)
	var kept := SaveGame.read()
	if not kept.is_empty():
		_choice(box, "Continuar", "Continuar", "cheio", "res://scenes/main.tscn")
		var info := Label.new()
		info.text = SaveGame.describe(kept)
		info.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
		info.add_theme_font_override("font", Inventory.font("texto"))
		info.add_theme_font_size_override("font_size", 21)
		info.add_theme_color_override("font_color", Inventory.DIM.lightened(0.25))
		box.add_child(info)
	_choice(box, "Jogar", "Jogar" if kept.is_empty() else "Novo jogo", "cheio" if kept.is_empty() else "fino", "res://scenes/main.tscn")
	_choice(box, "Cinerea", "Val Cinerea (tudo liberado)", "fino", "res://scenes/main.tscn")
	_choice(box, "SegundaNoite", "Testar: A Segunda Noite", "fino", "res://scenes/main.tscn")
	var said := Diary.start(get_tree())
	if said != "":
		_tell(said)
	_choice(box, "ModoTeste", "Modo Teste (dojo)", "fino", "res://scenes/dojo.tscn")


## Relato do jogo que fechou sozinho, no pe da tela, para mandar uma foto.
func _tell(what: String) -> void:
	var l := Label.new()
	l.name = "Relato"
	l.text = "O jogo fechou sozinho da última vez. Mande uma foto desta tela:\n" + what
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.add_theme_font_size_override("font_size", 19)
	l.add_theme_color_override("font_color", Color(1.0, 0.8, 0.55))
	l.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE, Control.PRESET_MODE_MINSIZE, 14)
	l.grow_vertical = Control.GROW_DIRECTION_BEGIN
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(l)
	var why: Variant = Diary.reason()  # se algo der errado aqui, fica so a anotacao
	if why is String:
		l.text += why


func _choice(box: Container, id: String, text: String, how: String, scene: String) -> void:
	var b := Button.new()
	b.name = id
	b.text = text
	b.custom_minimum_size = Vector2(420, 84 if not SaveGame.exists() else 72)
	b.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	Inventory.dress(b, Inventory.font("forte"), 32, how)
	b.pressed.connect(func():
		for o: Button in box.find_children("*", "Button", true, false):
			o.disabled = true
		b.text = "Carregando..."
		if id != "Continuar" or not SaveGame.restore():
			Game.fresh()  # do comeco; o jogo salvo so muda quando se salva de novo
			if id == "Jogar":
				Game.map = "abrigo"  # a aventura comeca na vila, sem saber lutar
			else:
				Arms.reset()
				Styles.reset()
			if id == "SegundaNoite":  # tudo liberado, na praca, na noite do ataque
				Game.map = "abrigo"
				Game.hour = 21.0
				Story.unpack({"nights": 2}, Game.hour)
				NightHunt.rehearsal = true
				Quests.guide = ""
		await get_tree().process_frame  # mostra o aviso antes de carregar
		await get_tree().process_frame
		get_tree().change_scene_to_file(scene))
	box.add_child(b)
