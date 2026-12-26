class_name TourneyBoard
extends Control
## Telas do torneio: rodada, chave, duelo (placar no alto), pausa e resultado.
## Durante a luta nada aqui cobre os botoes de ataque nem o joystick.

signal chosen(what: String)
signal paused
signal skipped

const GOLD := Color(1.0, 0.8, 0.45)
const WINE := Color(0.56, 0.15, 0.2)
const INDIGO := Color(0.24, 0.32, 0.6)

var game: Game
var page := ""  # "", fase, chave, pergunta, pausa, fora, fim
var shade: ColorRect
var sheet: VBoxContainer
var score: Control
var clock: Label
var fills: Array[ColorRect] = []
var fighters: Array = []
var stop: Button
var skip_b: Button
var words: VBoxContainer  # apresentacao, no terco de baixo
var call_l: Label
var verdict_box: VBoxContainer
var bells: Label
var bold: Font
var body: Font
var title_f: Font
var _tw: Tween
var _early := ""  # toque dado antes de alguem esperar por ele
var _shown := -1


func _ready() -> void:
	name = "Placar"
	chosen.connect(func(c: String): _early = c)
	process_mode = Node.PROCESS_MODE_ALWAYS
	set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	bold = Inventory.font("forte")
	body = Inventory.font("texto")
	title_f = Inventory.font("titulo")
	_build_score()
	words = VBoxContainer.new()
	words.mouse_filter = Control.MOUSE_FILTER_IGNORE
	words.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	words.offset_top = -230
	words.offset_bottom = -64
	words.alignment = BoxContainer.ALIGNMENT_END
	words.visible = false
	add_child(words)
	call_l = _label("", 40, Inventory.PAPER, title_f, true)
	call_l.set_anchors_and_offsets_preset(Control.PRESET_TOP_WIDE)
	call_l.offset_top = 112
	call_l.offset_bottom = 170
	call_l.modulate.a = 0.0
	add_child(call_l)
	verdict_box = VBoxContainer.new()
	verdict_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	verdict_box.set_anchors_and_offsets_preset(Control.PRESET_BOTTOM_WIDE)
	verdict_box.offset_top = -200
	verdict_box.offset_bottom = -56
	verdict_box.alignment = BoxContainer.ALIGNMENT_END
	verdict_box.visible = false
	add_child(verdict_box)
	skip_b = Button.new()
	skip_b.name = "Pular"
	skip_b.text = "Pular"
	skip_b.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)  # longe dos botoes de luta
	skip_b.offset_left = -290 - game.controls._safe_right
	skip_b.offset_right = -164 - game.controls._safe_right
	skip_b.offset_top = 74
	skip_b.offset_bottom = 132
	Inventory.dress(skip_b, bold, 24)
	skip_b.pressed.connect(func(): skipped.emit())
	skip_b.visible = false
	add_child(skip_b)
	shade = ColorRect.new()
	shade.color = Color(0.012, 0.018, 0.04, 0.9)
	shade.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	shade.visible = false
	add_child(shade)
	sheet = VBoxContainer.new()
	sheet.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	sheet.offset_left = 56 + game.controls._safe_left
	sheet.offset_right = -56 - game.controls._safe_right
	sheet.offset_top = 26
	sheet.offset_bottom = -26
	sheet.add_theme_constant_override("separation", 12)
	shade.add_child(sheet)


func _label(text: String, px: int, col := Inventory.PAPER, f: Font = null, mid := false) -> Label:
	var l := Label.new()
	l.text = text
	l.add_theme_font_override("font", f if f else body)
	l.add_theme_font_size_override("font_size", px)
	l.add_theme_color_override("font_color", col)
	l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.8))
	l.add_theme_constant_override("shadow_offset_y", 2)
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	if mid:
		l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	return l


# ------------------------------------------------------------------ placar da luta

func _build_score() -> void:
	score = Control.new()
	score.mouse_filter = Control.MOUSE_FILTER_IGNORE
	score.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	score.visible = false
	add_child(score)
	clock = _label("90", 44, Inventory.PAPER, title_f, true)
	clock.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	clock.offset_left = -70
	clock.offset_right = 70
	clock.offset_top = 8
	clock.offset_bottom = 66
	score.add_child(clock)
	stop = Button.new()
	stop.name = "PausaTorneio"
	stop.text = "Pausa"
	stop.set_anchors_and_offsets_preset(Control.PRESET_TOP_RIGHT)
	stop.offset_left = -150 - game.controls._safe_right
	stop.offset_right = -24 - game.controls._safe_right
	stop.offset_top = 74
	stop.offset_bottom = 132
	Inventory.dress(stop, bold, 22)
	stop.pressed.connect(func(): paused.emit())
	score.add_child(stop)


func duel_bar(foe: Duelist, other: Duelist, seconds: float, phase: int, practice: bool) -> void:
	for c in score.get_children():
		if c.has_meta("lado"):
			score.remove_child(c)
			c.queue_free()
	fills.clear()
	fighters = [other, foe]
	# a barra do heroi ja existe no canto; a do rival fica do outro lado do relogio
	if other:
		_side_bar(other.who, -1)
	else:
		fills.append(null)
	_side_bar(foe.who, 1)
	var l := _label("Treino" if practice else Tourney.PHASES[phase], 18, Inventory.DIM, bold, true)
	l.set_meta("lado", 0)
	l.set_anchors_and_offsets_preset(Control.PRESET_CENTER_TOP)
	l.offset_left = -140
	l.offset_right = 140
	l.offset_top = 62
	score.add_child(l)
	_shown = -1
	tick(seconds, false)
	bar(true)


func _side_bar(who: String, side: int) -> void:
	var box := Control.new()
	box.set_meta("lado", side)
	box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.set_anchors_preset(Control.PRESET_CENTER_TOP)
	box.offset_left = 84.0 if side > 0 else -414.0
	box.offset_right = box.offset_left + 330.0
	box.offset_top = 14
	box.offset_bottom = 62
	score.add_child(box)
	var pic := TextureRect.new()
	pic.texture = Look.portrait(who)
	pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	pic.size = Vector2(46, 46)
	pic.position = Vector2(284 if side > 0 else 0, 0)
	pic.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.add_child(pic)
	var x := 0.0 if side > 0 else 54.0
	var n := _label(Rivals.title(who), 21, Inventory.PAPER, bold)
	n.position = Vector2(x, -4)
	n.size = Vector2(276, 26)
	n.horizontal_alignment = HORIZONTAL_ALIGNMENT_LEFT if side > 0 else HORIZONTAL_ALIGNMENT_RIGHT
	box.add_child(n)
	var back := ColorRect.new()
	back.color = Color(0.05, 0.02, 0.02, 0.85)
	back.position = Vector2(x, 27)
	back.size = Vector2(276, 16)
	back.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.add_child(back)
	var f := ColorRect.new()
	f.color = Color(0.75, 0.1, 0.07) if side > 0 else Color(0.35, 0.45, 0.85)
	f.position = Vector2(x + 2, 29)
	f.size = Vector2(272, 12)
	f.mouse_filter = Control.MOUSE_FILTER_IGNORE
	box.add_child(f)
	fills.append(f)


func bar(on: bool) -> void:
	score.visible = on
	if not on:
		fighters = []
		can_skip(false)
		card_off()


func tick(time: float, golden: bool) -> void:
	for i in fills.size():
		if fills[i] and is_instance_valid(fighters[i]):
			fills[i].size.x = 272.0 * clampf(fighters[i].hp / fighters[i].max_hp, 0.0, 1.0)
	var s := -2 if golden else maxi(ceili(time), 0)
	if s == _shown:
		return
	_shown = s
	clock.text = "1 golpe" if golden else str(s)
	clock.add_theme_font_size_override("font_size", 30 if golden else 44)
	clock.add_theme_color_override("font_color", GOLD if golden or s <= 10 else Inventory.PAPER)


func can_skip(on: bool) -> void:
	skip_b.visible = on


# ------------------------------------------------------------------ avisos

func card(top: String, mid: String, line: String) -> void:
	_wipe(words)
	bells = _label("", 30, GOLD, bold, true)
	words.add_child(bells)
	words.add_child(_label(top, 24, Inventory.ICE, bold, true))
	words.add_child(_label(mid, 40, Inventory.PAPER, title_f, true))
	if line != "":
		words.add_child(_label(line, 25, Inventory.PAPER.darkened(0.12), body, true))
	words.visible = true


func card_off() -> void:
	words.visible = false


## O toque do sino tambem aparece: um ponto por batida.
func toll(i: int, n: int) -> void:
	if bells:
		bells.text = "●".repeat(i) + "○".repeat(n - i)


func voice(text: String) -> void:
	_wipe(words)
	words.add_child(_label(text, 27, Inventory.PAPER, body, true))
	words.visible = true


func shout(text: String) -> void:
	call_l.text = text
	if _tw:
		_tw.kill()
	call_l.modulate.a = 1.0
	_tw = create_tween()
	_tw.tween_interval(1.1 + text.length() * 0.025)
	_tw.tween_property(call_l, "modulate:a", 0.0, 0.35)


func flash(text: String) -> void:
	if text.begins_with("Estilo"):
		shout(text)


func verdict(big: String, line := "") -> void:
	verdict_box.visible = big != ""
	if big == "":
		return
	_wipe(verdict_box)
	verdict_box.add_child(_label(big, 46, GOLD, title_f, true))
	if line != "":
		verdict_box.add_child(_label("“" + line + "”", 25, Inventory.PAPER, body, true))


func _wipe(box: Node) -> void:
	for c in box.get_children():
		box.remove_child(c)
		c.queue_free()


# ------------------------------------------------------------------ telas

## Espera a escolha da tela aberta (vale tambem o toque dado durante o escurecer).
func answer() -> String:
	if _early == "":
		await chosen
	var a := _early
	_early = ""
	return a


func close() -> void:
	page = ""
	shade.visible = false
	_wipe(sheet)


func _open(what: String, head: String, sub: String) -> void:
	page = what
	_early = ""
	_wipe(sheet)
	shade.color.a = 0.6 if what == "fim" else 0.9
	shade.visible = true
	var top := HBoxContainer.new()
	top.add_theme_constant_override("separation", 24)
	sheet.add_child(top)
	top.add_child(_label(head, 38, Inventory.PAPER, title_f))
	var s := _label(sub, 22, Inventory.DIM.lightened(0.15), body)
	s.size_flags_vertical = Control.SIZE_SHRINK_END
	top.add_child(s)


func _buttons(list: Array) -> void:
	var fill := Control.new()
	fill.size_flags_vertical = Control.SIZE_EXPAND_FILL
	sheet.add_child(fill)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 16)
	row.alignment = BoxContainer.ALIGNMENT_END
	sheet.add_child(row)
	for e: Array in list:
		var b := Button.new()
		b.name = "T_" + e[0]
		b.text = e[1]
		b.custom_minimum_size = Vector2(170, 66)
		Inventory.dress(b, bold, 25, "cheio" if e.size() > 2 and e[2] else "fino")
		b.pressed.connect(func(): chosen.emit(e[0]))
		row.add_child(b)


func _plate(who: String, px: float, state := "", me := false) -> Control:
	var p := PanelContainer.new()
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	var x := StyleBoxFlat.new()
	x.bg_color = Color(0.05, 0.07, 0.13, 0.9) if state != "fora" else Color(0.03, 0.035, 0.06, 0.7)
	x.border_color = GOLD if state == "agora" else (Color(0.55, 0.7, 1.0, 0.8) if me else Color(Inventory.ICE, 0.18))
	x.set_border_width_all(2 if state == "agora" or me else 1)
	x.set_corner_radius_all(4)
	x.set_content_margin_all(5)
	p.add_theme_stylebox_override("panel", x)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 10)
	p.add_child(row)
	if who != "":
		var pic := TextureRect.new()
		pic.texture = Look.portrait(who)
		pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
		pic.custom_minimum_size = Vector2(px, px)
		row.add_child(pic)
	else:
		var hole := Control.new()
		hole.custom_minimum_size = Vector2(px, px)
		row.add_child(hole)
	var col := VBoxContainer.new()
	col.add_theme_constant_override("separation", -4)
	col.alignment = BoxContainer.ALIGNMENT_CENTER
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	row.add_child(col)
	col.add_child(_label(Rivals.title(who) if who != "" else "A definir", 23 if px > 44 else 20, Inventory.PAPER if who != "" and state != "fora" else Inventory.DIM, bold))
	if state == "fora":
		p.modulate.a = 0.55
	return p


## Rodada de agora: o seu duelo em destaque e os outros em lista.
func round_page(arm: String) -> void:
	var ed := Tourney.ed
	var ph: int = ed["phase"]
	var m: Dictionary = Tourney.MODES[ed["mode"]]
	_open("fase", Tourney.PHASES[ph], "%s  —  %d segundos" % [m["name"], Tourney.rules.seconds[ph]])
	var foe := Tourney.foe()
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 30)
	sheet.add_child(row)
	var pic := TextureRect.new()
	pic.texture = Look.portrait(foe)
	pic.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	pic.custom_minimum_size = Vector2(250, 250)
	row.add_child(pic)
	var col := VBoxContainer.new()
	col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	col.add_theme_constant_override("separation", 6)
	row.add_child(col)
	col.add_child(_label("Você contra", 21, Inventory.ICE, bold))
	col.add_child(_label(Rivals.title(foe), 40, Inventory.PAPER, title_f))
	var gear: String = m["gear"] if ed["mode"] != "livre" else (Arms.ITEMS[arm]["name"] if arm != "" else "Mãos vazias")
	col.add_child(_label("Sua arma: " + gear, 22, GOLD, body))
	var met: Dictionary = Tourney.rivals.get(foe, {})
	if int(met.get("met", 0)) > 0:
		col.add_child(_label("Reencontro. Da última vez, " + ("você venceu." if met["last"] == "perdeu" else "%s venceu." % Rivals.title(foe)), 21, Inventory.ICE, body))
	var others := HBoxContainer.new()
	others.add_theme_constant_override("separation", 18)
	sheet.add_child(others)
	var line: Array = ed["rounds"][ph]
	for i in range(0, line.size(), 2):
		if Rivals.HERO in [line[i], line[i + 1]]:
			continue
		others.add_child(_label("%s contra %s" % [Rivals.title(line[i]), Rivals.title(line[i + 1])], 21, Inventory.DIM, body))
	if others.get_child_count() > 0:
		others.add_child(_label("também lutam agora", 21, Inventory.DIM.darkened(0.2), body))
	var b := [["desistir", "Desistir"], ["chave", "Ver chave completa"]]
	if ed["mode"] == "livre":
		b.append(["arma", "Trocar arma"])
	b.append(["lutar", "Lutar" if ph == 0 else "Próximo duelo", true])
	_buttons(b)


func bracket_page() -> void:
	var ed := Tourney.ed
	_open("chave", "Chave da edição %d" % ed["n"], Tourney.MODES[ed["mode"]]["name"])
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 26)
	row.size_flags_vertical = Control.SIZE_EXPAND_FILL
	sheet.add_child(row)
	for ph in 4:
		var col := VBoxContainer.new()
		col.size_flags_horizontal = Control.SIZE_EXPAND_FILL
		col.add_theme_constant_override("separation", 4)
		row.add_child(col)
		col.add_child(_label(["Quartas", "Semifinal", "Final", "Campeão"][ph], 20, Inventory.ICE, bold))
		var count := 8 >> ph
		var line: Array = ed["rounds"][ph] if ph < 3 else ([ed["champ"]] if ed["champ"] != "" else [])
		for i in count:
			var hold := VBoxContainer.new()
			hold.size_flags_vertical = Control.SIZE_EXPAND_FILL
			hold.alignment = BoxContainer.ALIGNMENT_CENTER
			col.add_child(hold)
			var who: String = line[i] if i < line.size() else ""
			var won: Array = ed["won"][ph] if ph < 3 else []
			var st := ""
			if ph < 3 and who != "" and not won.is_empty() and not won.has(who):
				st = "fora"
			elif ph == int(ed["phase"]) and Tourney.hero_in() and who != "" and (line.find(Rivals.HERO) / 2 == i / 2):
				st = "agora"
			hold.add_child(_plate(who, 40.0 if ph == 0 else 46.0 if ph == 1 else 58.0, st, who == Rivals.HERO))
	_buttons([["voltar", "Voltar", true]])


func ask_page(head: String, text: String, yes: String) -> void:
	_open("pergunta", head, "")
	var l := _label(text, 27, Inventory.PAPER, body)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	sheet.add_child(l)
	_buttons([["sim", yes], ["nao", "Continuar no torneio", true]])


## Ficou pelo caminho: ver o resto ou encerrar.
func out_page() -> void:
	var ed := Tourney.ed
	_open("fora", Tourney.PLACES[Tourney.place()], "Edição %d" % ed["n"])
	var by: String = ed["rounds"][ed["out"]][(ed["rounds"][ed["out"]] as Array).find(Rivals.HERO) ^ 1]
	var l := _label("%s segue na chave. O torneio continua na areia: dá para ver a final daqui de cima antes de receber." % Rivals.title(by), 27, Inventory.PAPER, body)
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	sheet.add_child(l)
	_buttons([["sair", "Ir para o resultado"], ["assistir", "Assistir à final", true]])


func pause_page(kind: String) -> void:
	_open("pausa", "Pausa", "O tempo do duelo está parado")
	if kind == "oficial":
		var ed := Tourney.ed
		sheet.add_child(_label("Se o jogo fechar, você volta a este mesmo duelo, sem nova taxa.", 24, Inventory.PAPER, body))
		sheet.add_child(_label("Garantido até aqui: %d moedas" % Tourney.purse(int(ed["wins"])), 24, GOLD, body))
	var b := [["desistir", {"oficial": "Desistir", "treino": "Encerrar treino"}.get(kind, "Pular a luta")]]
	if kind != "treino":
		b.append(["chave", "Ver chave"])
	b.append(["continuar", "Continuar", true])
	_buttons(b)


## Resultado e premiacao. `again`: ja tinha aparecido (nao repete a chegada).
func end_page(took_part: bool, again := false) -> void:
	var ed := Tourney.ed
	var champ: String = ed["champ"]
	var held: bool = (Tourney.past[0] as Dictionary)["defended"]
	var mine := champ == Rivals.HERO
	page = "fim"
	_early = ""
	_wipe(sheet)
	shade.color.a = 0.0  # a premiacao pinta o proprio fundo
	shade.visible = true
	var a := TourneyAwards.new()
	a.show_up = not again
	a.small = "Torneio dos Três Sinos  ·  Edição %d  ·  %s" % [ed["n"], Tourney.MODES[ed["mode"]]["name"]]
	a.who = Rivals.HERO if took_part else champ
	a.wins = Tourney.place() if took_part else 3
	a.fame = int(ed["fame"]) if took_part and int(ed["fame"]) > 0 else -1
	var news := "%s: %s" % ["Campeão mantido" if held else "Novo campeão", Rivals.title(champ)]
	if took_part:
		a.head = ("Título defendido" if held else "Campeão") if mine else Tourney.PLACES[Tourney.place()]
		a.line = news
		if mine:
			a.line = "%s. As três modalidades são suas." % Tourney.TITLE if Tourney.champion else "Defesa número %d. Sua placa continua no quadro." % int(Tourney.champs[ed["mode"]]["defended"]) if held else "Sua placa agora está no quadro da arena."
		a.cards = _prizes()
		a.note = "Sem bolsa desta vez. A próxima edição é em %d dias." % maxi(Tourney.date_of(Tourney.next_edition()) - Game.day, 1)
	else:
		a.head = Rivals.title(champ)
		a.line = "Campeão mantido" if held else "Novo campeão"
		a.note = "Você assistiu desta vez. Não há taxa nem prêmio."
	sheet.add_child(a)
	if took_part and not Tourney.pending.is_empty():
		var id: String = Tourney.pending[0]
		_buttons([["deixar", "Deixar com o escrivão"], ["guardar", "Guardar"], ["equipar", "Equipar " + Tourney.PRIZES[id].get_slice(" ", 0), true]])
		(sheet.get_child(-1).get_node("T_deixar") as Button).pressed.connect(func(): chosen.emit("sair"))
	else:
		_buttons([["chave", "Ver chave"], ["sair", "Voltar à arena", true]])
	(sheet.get_child(-1) as HBoxContainer).alignment = BoxContainer.ALIGNMENT_CENTER
	sheet.get_child(-2).queue_free()  # o espaco vazio: a premiacao ja ocupa tudo
	sheet.remove_child(sheet.get_child(-2))


## Um cartao por premio; aceso o que esta sendo entregue agora.
func _prizes() -> Array[Dictionary]:
	var ed := Tourney.ed
	var out: Array[Dictionary] = []
	var next: String = Tourney.pending[0] if not Tourney.pending.is_empty() else ""
	var gifts: Array = ed["gifts"]
	for id: String in gifts + Tourney.pending.filter(func(x: String) -> bool: return x == next and not x in gifts):
		var foot := "Guardado com o escrivão" if id in Tourney.pending and id != next else "Já é seu"
		if id == next:
			foot = String(Arms.ITEMS[id]["about"]).get_slice(".", 0) if Arms.ITEMS.has(id) else {"faixas": "Pano vinho e fio de ouro", "mascara": "Aço escuro, laca por dentro"}.get(id, "")
		out.append({"id": id, "cap": "Arma do campeão" if id in Arms.NINJA else "Prêmio inédito", "name": Tourney.PRIZES[id], "foot": foot, "on": id == next})
	if int(ed["gross"]) > 0:
		out.append({"id": "moedas", "cap": "Bolsa", "name": "", "coins": int(ed["gross"]), "foot": "Estreia sem taxa" if ed["free"] else "Taxa de %d, saldo %+d" % [ed["fee"], Tourney.balance()], "on": false})
	for id: String in ed["kit"]:
		out.append({"id": id, "cap": "Arremesso", "name": Tourney.kit_text({id: ed["kit"][id]}), "foot": "Parte ficou com o escrivão: bolsa cheia" if Tourney.kit.has(id) else "Já na sua bolsa", "on": false})
	return out
