class_name Folk
extends Node
## O que cada pessoa da vila fala e o que acontece com cada escolha.

var game: Game
var menu: TalkMenu
var who: Villager
var soul: TownBody  # morador comum


func _ready() -> void:
	name = "Conversas"
	menu = TalkMenu.new()
	menu.game = game
	menu.picked.connect(_pick)
	game.hud.add_child(menu)
	game.training.ended.connect(_after)


func talking() -> bool:
	return menu.visible


func open(v: Villager) -> void:
	if menu.visible or v == null:
		return
	who = v
	soul = null
	game.sound.sfx.ui("ui_accept")
	game.quiet(true, menu)
	v.talking = true
	v.cam.make_current()
	menu.visible = true
	_hello()


func close() -> void:
	if not menu.visible:
		return
	game.sound.sfx.ui("ui_back")
	menu.visible = false
	if soul:
		if is_instance_valid(soul):
			soul.stop_talk()
		soul = null
	elif is_instance_valid(who):
		who.talking = false
	game.rig.cam.make_current()
	game.quiet(false, menu)


func _hello(words := "") -> void:
	match who.role:
		"mestre":
			_master(words)
		"desafiante":
			_rival(words)
		"pescador":
			_fisher(words)
		"guarda":
			_guard(words)
		"escrivao":
			game.show.desk.hello(words)


func _pick(id: String) -> void:
	if not menu.visible:
		return
	if id == "sair":
		close()
	elif soul:
		if id == "ajudar" and Neighbors.help(soul.who.id):
			game.sound.sfx.ui("ui_equip")
			_neighbor(Neighbors.FOLK[soul.who.id]["want"]["thanks"])
	elif who.role == "mestre":
		_pick_master(id)
	elif who.role == "escrivao":
		game.show.desk.pick(id)
	elif id == "duelo":
		close()
		game.training.start("duelo", who)
	elif id == "caminho":
		Quests.guide = "mestre"
		close()
	elif id == "entregar":
		_deliver()
	elif id == "aceitar":
		Quests.hunting = true
		Quests.kills = 0
		Quests.guide = "guarda"
		game.sound.sfx.ui("ui_equip")
		_guard("O acampamento fica do outro lado da ponte. A seta mostra o caminho. Leve remédio.")
	elif id == "premio":
		_reward()


func _sure(id: String, words: String, choices: Array, top := "") -> void:
	menu.say(words, choices + [["sair", id, ""]], top)


# ------------------------------------------------------------------ o mestre

func _master(words := "") -> void:
	if Quests.guide == "mestre":
		Quests.guide = ""
	if words == "":
		if Quests.bouts == 0:
			words = "Eu sou Genzo. Mãos vazias, armas na bolsa. Bom começo. Antes de ensinar, preciso ver como você luta. Não precisa me vencer."
		elif Quests.respect == 0:
			words = "Lute comigo outra vez. Ninguém aqui me vence, mas quem luta bem ganha o meu respeito, e com ele as lições."
		else:
			words = "Escolha com calma. Uma lição por vez, até o corpo aprender."
	var out := [["luta", "Lutar com o Mestre Genzo", "Ganha respeito e moedas", true, Quests.bouts == 0 or Quests.respect == 0]]
	for id: String in Quests.ORDER:
		if id in Styles.learned:
			continue
		var l: Dictionary = Quests.LESSONS[id]
		var no := Quests.barred(id)
		if no != "" and Quests.bouts == 0:
			continue
		out.append([id, "Aprender: " + l["name"], no if no != "" else "Custa %d de respeito" % l["cost"], no == ""])
	out.sort_custom(func(a: Array, b: Array) -> bool: return a[3] and not b[3])
	_sure("Até logo", words, out, "" if Quests.bouts == 0 else "Respeito: %d" % Quests.respect)


func _pick_master(id: String) -> void:
	if not Quests.LESSONS.has(id) or Quests.barred(id) != "":
		game.sound.sfx.ui("ui_deny")
		return
	close()
	game.training.start(id, who)


## Terminou uma luta combinada: quem estava com ele comenta e paga.
func _after(id: String, stars: int) -> void:
	var v := game.training.host
	if v == null or not is_instance_valid(v):
		return
	if id == "duelo":
		if stars == 0:
			_say_after(v, "Ainda falta aço em você. Volte quando quiser perder de novo.")
			return
		Quests.duel += 1
		if Quests.duel == 1 and not Arms.has("crepusculo"):
			game.give({"crepusculo": 1})
			_say_after(v, "Faz anos que ninguém me derruba. Esta lâmina é sua. Cuide dela melhor do que eu.")
		else:
			game.earn(60 + 20 * mini(Quests.duel, 5))
			_say_after(v, "De novo você. Tome, aposta é aposta.")
	elif id == "luta":
		Quests.bouts += 1
		if stars == 0:
			_say_after(v, "Você caiu, e levantou. Acerte mais, guarda alta, olhe os meus ombros e tente outra vez.")
			return
		Quests.respect += stars
		game.earn(stars * 15)
		_say_after(v, ["Você caiu, mas lutou. Serve, por hoje.", "Bom ritmo. Seus pés já sabem mais do que você pensa.", "Tive que lutar a sério. Faz tempo que ninguém me obriga a isso."][stars - 1])
	elif id in Styles.learned:
		game._center("Aprendeu: " + Quests.LESSONS[id]["name"], 2.4)
		game._update_throw_ui()
		var extra := " Escolha seu estilo no Inventário, na aba Estilo." if Styles.ITEMS.has(id) else (" Troque de arma com o botão das setas." if id in ["espada", "arco", "machado"] else "")
		_say_after(v, "Pronto. Isso agora é seu." + extra)


func _say_after(v: Villager, words: String) -> void:
	await get_tree().create_timer(0.9, false).timeout
	if menu.visible or not is_instance_valid(v) or game.training.running() or game.shop_open():
		return
	open(v)
	_hello(words)


# ------------------------------------------------------------------ o desafiante

func _rival(words := "") -> void:
	if words == "":
		words = "Dizem que ninguém nesta vila me vence. Lute comigo na arena. Se eu cair, minha lâmina é sua." if Quests.duel == 0 else "Quer apostar de novo? Desta vez não vou pegar leve."
	_sure("Hoje não", words, [["duelo", "Aceitar o desafio", "Prêmio: a lâmina dele" if Quests.duel == 0 else "Aposta: %d moedas" % (60 + 20 * mini(Quests.duel + 1, 5)), true, true]])


# ------------------------------------------------------------------ o pescador

func _fisher(words := "") -> void:
	var o := Quests.order()
	if words == "":
		words = o["say"]
	_sure("Vou pescar", words, [["entregar", "Entregar os peixes", Quests.order_text(), Quests.can_deliver(), true]], "Paga %d moedas" % o["coins"])


func _deliver() -> void:
	if not Quests.can_deliver():
		game.sound.sfx.ui("ui_deny")
		return
	var o := Quests.order()
	for k: String in o["want"]:
		Purse.sell(Purse.fish, k, int(o["want"][k]), 0)
	game.earn(int(o["coins"]))
	if o.has("gift"):
		game.give(o["gift"])
	Quests.fish += 1
	_fisher("Frescos! Aqui está o combinado. E já que você leva jeito: " + String(Quests.order()["say"]))


# ------------------------------------------------------------------ o guarda

func _guard(words := "") -> void:
	var out := []
	if Quests.hunt_done():
		if words == "":
			words = "Eu vi a fumaça apagar daqui. Você fez o que o meu capitão não conseguiu."
		out.append(["premio", "Receber o prêmio", Quests.prize(), true, true])
	elif Quests.hunting:
		if words == "":
			words = "Ainda sobraram alguns. O acampamento fica do outro lado da ponte."
	elif Quests.hunt < Quests.HUNTS.size():
		if words == "":
			words = Quests.HUNTS[Quests.hunt]["say"]
			if not "espada" in Styles.learned and Quests.hunt == 0:
				words += " Mas aprenda a lutar antes: o Mestre Genzo treina gente na arena, no alto da vila."
		out.append(["aceitar", "Aceitar a caçada", Quests.prize(), true, "espada" in Styles.learned])
	elif words == "":
		words = "Estrada limpa, porto cheio. A vila deve isso a você."
	if not "espada" in Styles.learned:
		out.append(["caminho", "Onde fica o Mestre Genzo?", "A seta mostra o caminho", true, not Quests.hunting])
	_sure("Até logo", words, out)


func _reward() -> void:
	if not Quests.hunt_done():
		return
	var h: Dictionary = Quests.HUNTS[Quests.hunt]
	game.earn(int(h["coins"]))
	game.give(h["gift"])
	Quests.hunt += 1
	Quests.hunting = false
	Quests.kills = 0
	if Quests.guide == "guarda":
		Quests.guide = ""
	_guard()


# ------------------------------------------------------------------ os moradores

func meet(b: TownBody) -> void:
	if menu.visible or b == null:
		return
	soul = b
	game.sound.sfx.ui("ui_accept")
	game.quiet(true, menu)
	b.start_talk()
	menu.visible = true
	_neighbor()


func _neighbor(words := "") -> void:
	var id := soul.who.id
	var d: Dictionary = Neighbors.FOLK[id]
	var out := []
	if words == "":
		words = d["night"] if game.town.dark else d["about"]
		if not Neighbors.known.has(id):
			words += "\n" + String(d["want"]["say"])
	if not Neighbors.known.has(id):
		var can := Neighbors.can_help(id)
		out.append(["ajudar", "Ajudar", Neighbors.want_text(id), can, can])
	_sure("Até logo", words, out, "%s, %s" % [d["name"], d["job"]])
