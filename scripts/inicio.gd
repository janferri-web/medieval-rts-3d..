extends Control
## Tela inicial. O jogo acontece em Rocca Bellavalle e na caverna dela; Val Cinerea, o
## vale antigo e o dojo sairam do menu (seguem no projeto, para os testes).


var kept_l: Label  # o que diz do jogo salvo
var sure := false  # ja avisou que o novo jogo troca o salvo
static var shelf := false  # entradas de teste: so os testes automaticos ligam


func _ready() -> void:
	if SaveGame.path in [SaveGame.TRIAL, SaveGame.HUNTED]:  # voltou do teste: vale de novo o jogo de verdade
		SaveGame.path = SaveGame.MAIN
	Quality.read()
	Perfil.open(get_tree())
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
	box.add_theme_constant_override("separation", 16 if not SaveGame.exists() else 10)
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
		kept_l = info
	_choice(box, "Jogar", "Jogar" if kept.is_empty() else "Novo jogo", "cheio" if kept.is_empty() else "fino", "res://scenes/main.tscn")
	if shelf:
		_choice(box, "TestarTorneio", "Testar torneio", "fino", "res://scenes/main.tscn")
		_choice(box, "TestarProcurados", "Testar: Livro dos Procurados", "fino", "res://scenes/main.tscn")
		_choice(box, "SegundaNoite", "Testar: A Segunda Noite", "fino", "res://scenes/main.tscn")
	var said := Diary.start(get_tree())
	if said != "":
		_tell(said)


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
	if Perfil.wanted():
		var b := Button.new()
		b.name = "Relatorio"
		b.text = "Ver relatório"
		b.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT, Control.PRESET_MODE_MINSIZE, 16)
		b.offset_left = -246
		b.offset_bottom = 70
		Inventory.dress(b, Inventory.font("forte"), 20, "fino")
		b.pressed.connect(func(): add_child(Perfil.sheet()))
		add_child(b)
	if not what.begins_with("jogando") and not what.begins_with("tela inicial"):  # nem chegou a abrir
		Quality.read()
		if Quality.level != Quality.ECONOMICA:
			Quality.level = Quality.ECONOMICA
			Quality.save()
			l.text += "\nPara ajudar, a qualidade passou para Econômica. Dá para trocar no Inventário, em Ajustes."
	var why: Variant = Diary.reason()  # se algo der errado aqui, fica so a anotacao
	if why is String:
		l.text += why


func _choice(box: Container, id: String, text: String, how: String, scene: String) -> void:
	var b := Button.new()
	b.name = id
	b.text = text
	b.custom_minimum_size = Vector2(420, 72 if not SaveGame.exists() else 60)
	b.size_flags_horizontal = Control.SIZE_SHRINK_CENTER
	Inventory.dress(b, Inventory.font("forte"), 32, how)
	b.pressed.connect(func():
		if id == "Jogar" and kept_l and not sure:  # a partida nova salva sozinha por cima da antiga
			sure = true
			b.text = "Começar? Toque de novo"
			kept_l.text = "Esta partida salva será trocada pela nova:\n" + kept_l.text.replace("\n", ", ")
			return
		for o: Button in box.find_children("*", "Button", true, false):
			o.disabled = true
		b.text = "Carregando..."
		if id == "TestarTorneio":
			_trial()
		elif id == "TestarProcurados":
			_hunted()
		elif id != "Continuar" or not SaveGame.restore():
			Game.fresh()  # do comeco; o salvo antigo fica ate o primeiro salvamento desta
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
		Game.auto = id in ["Continuar", "Jogar"]
		if scene.ends_with("main.tscn"):
			Loading.open(get_tree())
		await get_tree().process_frame  # mostra o aviso antes de carregar
		await get_tree().process_frame
		get_tree().change_scene_to_file(scene))
	box.add_child(b)


## Livro na mao, tudo liberado, num jogo salvo a parte: cada ficha ganha os
## botoes Testar e Emboscada.
func _hunted() -> void:
	SaveGame.path = SaveGame.HUNTED
	if SaveGame.restore():
		return
	Game.fresh()
	Game.map = "abrigo"
	Game.hour = 9.0
	Arms.reset()
	Styles.reset()
	Quests.guide = ""
	Wanted.told = true
	Wanted.open_book()


## Dia da primeira edicao, na mesa do escrivao, sabendo tudo e com moedas, num jogo
## salvo a parte. Se o teste foi fechado no meio de uma edicao, retoma dali.
func _trial() -> void:
	SaveGame.path = SaveGame.TRIAL
	if SaveGame.restore() and Tourney.live():
		return
	Game.fresh()
	Game.map = "abrigo"
	Game.day = Tourney.rules.first_day
	Game.hour = 8.0
	Arms.reset()
	Styles.reset()
	Purse.coins = 200
	var ammo := {}
	for id: String in Throwables.ITEMS:
		ammo[id] = int(Throwables.ITEMS[id]["max"])
	Game.carry = {
		"ammo": ammo, "essence": Player.ESSENCE_MAX, "hp": Player.MAX_HP, "remedies": Game.REMEDY_MAX,
		"equipped": "", "pos": Vector3(-51.1, 15.9, -60.2), "facing": PI / 2,
	}
