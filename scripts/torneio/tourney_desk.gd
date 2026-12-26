class_name TourneyDesk
extends RefCounted
## A conversa com o escrivao: inscritos, regras, inscricao, assistir, treinar,
## premios guardados e aparencia dos premios.

var game: Game
var show: TourneyShow
var step := ""  # onde a conversa esta
var picked_mode := ""
var top := ""


func hello(words := "") -> void:
	step = ""
	var st := Tourney.status()
	var n := Tourney.next_edition()
	var m: Dictionary = Tourney.MODES[Tourney.mode_of(n)]
	var out := []
	top = ""
	match st:
		"aberta":
			top = "Inscrições até %s  —  faltam %s" % [Tourney.clock(Tourney.closes()), Tourney.time_left()]
			var no := show.barrier()
			var cost := Tourney.fee_now()
			var poor := Purse.coins < cost
			if words == "":
				words = "Hoje é %s. As placas já estão na mesa. Quer a sua entre elas?" % String(m["name"]).to_lower() if no == "" else no + " A sua vaga fica livre até o fim das inscrições, sem cobrança."
			out.append(["inscrever", "Inscrever-se", "Grátis na primeira vez" if cost == 0 else ("Taxa: %d moedas" % cost if not poor else "Taxa: %d moedas. Você tem %d." % [cost, Purse.coins]), no == "" and not poor, true])
			out.append(["assistir", "Só assistir à final", "Esta edição segue sem você", no == ""])
		"vespera":
			if words == "":
				words = "O torneio é amanhã: %s. Inscrições do amanhecer até %s, aqui comigo." % [String(m["name"]).to_lower(), Tourney.clock(Tourney.closes())]
		"cedo":
			if words == "":
				words = "É hoje, mas ainda estou contando placas. Volte ao amanhecer."
		_:
			if words == "":
				var d := Tourney.date_of(n) - Game.day
				words = "A próxima edição é no dia %d: %s. Faltam %d dias. Até lá, a areia é de quem quiser treinar." % [Tourney.date_of(n), String(m["name"]).to_lower(), d]
	for id in Tourney.pending:
		out.append(["retirar:" + id, "Retirar: " + Tourney.PRIZES[id], "Prêmio seu, guardado comigo", true, true])
	if not Tourney.kit.is_empty():
		out.append(["retirar_kit", "Retirar armas ninja", Tourney.kit_text(Tourney.kit), true, true])
	out.append(["inscritos", "Consultar os inscritos", ""])
	out.append(["regras", "Regras e prêmios", ""])
	out.append(["treinar", "Treinar", "Sempre grátis, nas três modalidades", show.barrier() == ""])
	if not Tourney.looks.is_empty():
		out.append(["aparencia", "Faixas e máscara", "Usar ou guardar"])
	_say("Até logo", words, out)


func _say(bye: String, words: String, out: Array) -> void:
	game.folk.menu.say(words, out + [["sair", bye, ""]], top)


func pick(id: String) -> void:
	var f := game.folk
	if id == "voltar":
		hello()
	elif id == "inscritos":
		_list()
	elif id == "regras":
		_rules()
	elif id == "inscrever":
		_confirm()
	elif id == "inscrever_sim":
		f.close()
		var no := show.join()
		if no != "":
			_again(no)
	elif id == "assistir":
		f.menu.say("Se você só assistir, esta edição corre sem o seu nome e não dá para entrar depois. Não há taxa nem prêmio. A partida é salva ao confirmar.", [["assistir_sim", "Assistir à final", "Dois finalistas, visto da arquibancada", true, true], ["voltar", "Voltar", ""]], "Confirmar")
	elif id == "assistir_sim":
		f.close()
		var no := show.spectate()
		if no != "":
			_again(no)
	elif id == "treinar":
		_modes()
	elif id.begins_with("modo:"):
		picked_mode = id.get_slice(":", 1)
		_foes()
	elif id.begins_with("contra:"):
		var who := id.get_slice(":", 1)
		f.close()
		var no := show.practice(picked_mode, who)
		if no != "":
			_again(no)
	elif id == "finalista":
		f.close()
		show.practice("corporal", _finalist(), true)
	elif id == "retirar_kit":
		_claim_kit()
	elif id.begins_with("retirar:"):
		_claim(id.get_slice(":", 1))
	elif id == "aparencia":
		_looks()
	elif id.begins_with("usar:"):
		var k := id.get_slice(":", 1)
		if k in Tourney.worn:
			Tourney.worn.erase(k)
		else:
			Tourney.worn.append(k)
		Look.dress_hero(game.player)
		game.sound.sfx.ui("ui_equip")
		_looks()


func _again(words: String) -> void:
	await game.get_tree().create_timer(0.3, false).timeout
	var v: Villager = game.villagers.get("escrivao")
	if v and not game.folk.talking() and not show.running():
		game.folk.open(v)
		hello(words)


func _confirm() -> void:
	var n := Tourney.edition_on(Game.day)
	var m: Dictionary = Tourney.MODES[Tourney.mode_of(n)]
	var r := Tourney.rules
	var cost := Tourney.fee_now()
	var words := "%s. %s.\n%s\nBolsa: %d, %d ou %d moedas para semifinalista, vice e campeão, mais armas ninja e prestígio." % [m["name"], m["gear"], m["rule"], Tourney.purse(1), Tourney.purse(2), Tourney.purse(3)]
	var note := "É grátis na estreia" if cost == 0 else "Cobra %d moedas agora" % cost
	var kept := SaveGame.read()
	var warn := "A partida é salva ao confirmar e a cada resultado."
	if not kept.is_empty() and String(kept.get("party", "")) != Game.party:
		warn += " Isso substitui o jogo salvo de outra aventura."
	game.folk.menu.say(words + "\n" + warn, [["inscrever_sim", "Confirmar inscrição", note, true, true], ["voltar", "Ainda não", "Nada é cobrado"]], "Uma tentativa por edição")


func _list() -> void:
	var n := Tourney.next_edition()
	var names: Array = Rivals.ORDER.map(func(id: String) -> String: return Rivals.title(id))
	var words := "Oito nomes, sete entram na chave com você: " + "; ".join(names) + ".\nQuem enfrenta quem, só depois da inscrição."
	var out := []
	for id: String in Rivals.ORDER:
		var m: Dictionary = Tourney.rivals.get(id, {})
		if int(m.get("met", 0)) > 0:
			out.append(["voltar", Rivals.title(id), "Vocês lutaram %d vez%s. Você venceu %d." % [m["met"], "" if int(m["met"]) == 1 else "es", m["lost"]]])
	top = "Edição %d  —  %s" % [n, Tourney.MODES[Tourney.mode_of(n)]["name"]]
	game.folk.menu.say(words, out + [["voltar", "Voltar", ""]], top)


func _rules() -> void:
	var r := Tourney.rules
	var n := Tourney.next_edition()
	var m: Dictionary = Tourney.MODES[Tourney.mode_of(n)]
	var words := "%s: %s\nTrês duelos, um por fase: %d, %d e %d segundos. Acabou o tempo, vence quem estiver mais inteiro. Empate ou queda juntos: volta ao centro e o primeiro golpe limpo decide; depois de %d segundos a guarda começa a ceder. Ninguém morre e nada seu se gasta." % [m["name"], m["rule"], r.seconds[0], r.seconds[1], r.seconds[2], r.golden_wear]
	var out := []
	for i in range(1, 4):
		out.append(["voltar", Tourney.PLACES[i], "%d moedas, %s, prestígio +%d" % [Tourney.purse(i), Tourney.kit_text(Tourney.kit_of(Tourney.mode_of(n), i)), r.fame[i]]])
	out.append(["voltar", "Arma ninja do campeão", Tourney.PRIZES[Tourney.next_arm()] if Tourney.next_arm() != "" else "Você já tem todas: %d moedas a mais" % r.no_arm])
	out.append(["voltar", "Seu prestígio", Tourney.fame_text() + (": bolsa %d%% maior" % roundi(Tourney.rank() * r.rank_coins * 100.0) if Tourney.rank() > 0 else "")])
	out.append(["voltar", "Primeira vitória", Tourney.PRIZES[m["prize"]] + (" (já é seu)" if Tourney.mode_of(n) in Tourney.titles else "")])
	game.folk.menu.say(words, out + [["voltar", "Voltar", ""]], "Taxa: %s" % ("grátis na estreia" if Tourney.fee_now() == 0 else "%d moedas" % Tourney.fee_now()))


func _modes() -> void:
	var out := []
	for k: String in Tourney.MODES:
		out.append(["modo:" + k, Tourney.MODES[k]["name"], Tourney.MODES[k]["gear"]])
	if "faixas" in Tourney.looks:
		out.append(["finalista", "Treino especial com " + Rivals.title(_finalist()), "Força total, mãos vazias"])
	game.folk.menu.say("Treino não vale prêmio, nem placa. O que vai ser?", out + [["voltar", "Voltar", ""]], "Treino livre")


## Quem foi o outro finalista na vitoria do combate corporal.
func _finalist() -> String:
	var f: String = Tourney.finalist
	return f if Rivals.ALL.has(f) else "martim"


func _foes() -> void:
	var out := []
	for id: String in Rivals.ORDER:
		out.append(["contra:" + id, Rivals.title(id), ""])
	game.folk.menu.say("Contra quem? Todos passam por aqui de manhã.", out + [["voltar", "Voltar", ""]], Tourney.MODES[picked_mode]["name"])


func _claim(id: String) -> void:
	Tourney.claim(id, true)
	Look.dress_hero(game.player)
	game.sound.sfx.ui("ui_equip")
	hello("Aqui está: %s. Assinado e entregue." % Tourney.PRIZES[id])


func _claim_kit() -> void:
	var p := game.player
	var got := Tourney.hand_kit(p.ammo)
	if got.is_empty():
		hello("A sua bolsa de arremesso está cheia. Gaste algumas e volte: ficam comigo.")
		return
	for id: String in got:
		p.ammo_changed.emit(id, p.ammo[id])
	game.sound.sfx.ui("ui_equip")
	hello("Aqui está: %s." % Tourney.kit_text(got))


func _looks() -> void:
	var out := []
	for id in Tourney.looks:
		out.append(["usar:" + id, Tourney.PRIZES[id], "Usando. Toque para guardar" if id in Tourney.worn else "Guardado. Toque para usar", true, id in Tourney.worn])
	game.folk.menu.say("Fica bem em você. Fica bem em qualquer um que tenha vencido.", out + [["voltar", "Voltar", ""]], "Aparência")
