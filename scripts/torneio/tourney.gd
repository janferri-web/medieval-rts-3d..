class_name Tourney
extends RefCounted
## Torneio dos Tres Sinos: calendario, chave, resultados, premios e a memoria da
## arena. So dados (nada aqui segura modelo ou no de cena); vai para o jogo salvo.

const MODES := {
	"kenjutsu": {"name": "Kenjutsu", "gear": "Katana de treino",
		"rule": "Só a espada de treino. Sem veneno, projéteis, remédios ou técnicas de energia e de vento.", "prize": "voz_do_sino"},
	"corporal": {"name": "Combate corporal", "gear": "Mãos vazias. O botão das setas troca de estilo",
		"rule": "Sem armas e sem elementos. Valem todos os estilos que você já aprendeu.", "prize": "faixas"},
	"livre": {"name": "Armas livres", "gear": "A sua arma de mão, ou uma emprestada",
		"rule": "Vale a sua arma de mão e as técnicas já aprendidas, com o custo normal. Sem arco, arremesso, remédios ou montaria.", "prize": "mascara"},
}
const PRIZES := {
	"voz_do_sino": "Katana Voz do Sino",
	"faixas": "Faixas do Primeiro Punho",
	"mascara": "Máscara do Último Sino",
	"ninjato": "Ninjatô",
	"kama": "Kama",
	"sai": "Sai",
	"tanto_lua": "Tantô da Lua Nova",
}
const RANKS := ["Desconhecido", "Lutador da praça", "Nome conhecido", "Favorito da arena", "Lenda dos Três Sinos"]
const PHASES := ["Quartas de final", "Semifinal", "Final"]
const PLACES := ["Eliminado nas quartas", "Eliminado na semifinal", "Vice-campeão", "Campeão"]
const TITLE := "Campeão de Bellavalle"
const HERO := Rivals.HERO
const RULES := "res://assets/torneio/regras.tres"

static var rules: TourneyRules = load(RULES)
static var ed := {}  # edicao em foco: a de hoje, ou a ultima resolvida
static var done := 0  # numero da ultima edicao resolvida
static var moved := {}  # edicao -> dia de reposicao
static var entries := 0  # participacoes oficiais confirmadas
static var rivals := {}  # id -> {met, won, lost, last}: won = ele venceu o heroi
static var form := {}  # id -> desempenho recente
static var champs := {}  # modalidade -> {who, defended}
static var past: Array = []  # vencedores, do mais novo ao mais velho
static var ledger := {}  # operacoes ja feitas (taxa, bolsa, premio)
static var titles: Array[String] = []  # modalidades em que o premio inedito ja saiu
static var fame := 0  # prestigio na arena
static var kit := {}  # armas de arremesso que ainda nao couberam na bolsa
static var champion := false  # venceu as tres
static var pending: Array[String] = []  # premios a retirar com o escrivao
static var looks: Array[String] = []  # faixas e mascara que ja recebeu
static var worn: Array[String] = []  # as que esta usando
static var finalist := ""  # contra quem venceu a final do combate corporal
static var nemesis := ""  # ultimo rival que eliminou o heroi
static var had_free := false  # a janela de hoje ja esteve livre
static var had_held := false  # a historia segurou a janela de hoje
## Missoes urgentes que tem prioridade: id -> motivo mostrado ao jogador. Quem
## conta a historia poe e tira daqui (ex.: a emboscada da segunda noite).
static var locks := {}


static func reset() -> void:
	ed = {}
	done = 0
	moved = {}
	entries = 0
	rivals = {}
	form = {}
	# quem mandava na arena antes do heroi chegar
	champs = {"kenjutsu": {"who": "mara", "defended": 0}, "corporal": {"who": "martim", "defended": 0}, "livre": {"who": "raul", "defended": 0}}
	past = [{"n": 0, "mode": "kenjutsu", "who": "mara", "defended": false}, {"n": 0, "mode": "livre", "who": "raul", "defended": false}, {"n": 0, "mode": "corporal", "who": "martim", "defended": false}, {"n": 0, "mode": "kenjutsu", "who": "rosa", "defended": false}]
	ledger = {}
	titles = []
	champion = false
	pending = []
	fame = 0
	kit = {}
	looks = []
	worn = []
	nemesis = ""
	finalist = ""
	had_free = false
	had_held = false
	locks = {}
	TourneyShow._free_rules()


static func _static_init() -> void:
	reset()


# ------------------------------------------------------------------ calendario

static func date_of(n: int) -> int:
	return int(moved.get(n, rules.first_day + (n - 1) * rules.every))


static func mode_of(n: int) -> String:
	return rules.order[(n - 1) % rules.order.size()]


## Numero da edicao marcada para o dia (0 = nenhuma).
static func edition_on(day: int) -> int:
	for n: int in moved:
		if int(moved[n]) == day:
			return n
	var k := day - rules.first_day
	if k < 0 or k % rules.every != 0:
		return 0
	var n := k / rules.every + 1
	return 0 if moved.has(n) else n


## Proxima edicao a partir de hoje (a de hoje conta enquanto nao acabou).
static func next_edition() -> int:
	var n := edition_on(Game.day)
	if n > done:
		return n
	for d in range(Game.day + 1, Game.day + rules.every * 2 + 2):
		n = edition_on(d)
		if n > done:
			return n
	return done + 1


static func opens() -> float:
	return DayCycle.RISE + (DayCycle.SET - DayCycle.RISE) * rules.open_from


static func closes() -> float:
	return DayCycle.RISE + (DayCycle.SET - DayCycle.RISE) * rules.open_until


## Como esta o dia: "comum", "vespera", "cedo" (antes do amanhecer), "aberta",
## "inscrito", "assistindo" ou "encerrada".
static func status() -> String:
	var n := edition_on(Game.day)
	if n > done:
		if not ed.is_empty() and ed["n"] == n and ed["state"] in ["inscrito", "assistindo"]:
			return ed["state"]
		if Game.hour < opens():
			return "cedo"
		return "aberta" if Game.hour < closes() else "encerrada"
	if n > 0:
		return "encerrada"
	return "vespera" if edition_on(Game.day + 1) > done else "comum"


## Dia de torneio: faixas, placas e gente na arena.
static func festive() -> bool:
	return edition_on(Game.day) > 0 and Game.hour > DayCycle.RISE - 0.6 and Game.hour < DayCycle.SET


## Horas do jogo que faltam para fechar a inscricao.
static func time_left() -> String:
	var m := maxi(ceili((closes() - Game.hour) * 60.0), 0)
	return "%d h %02d min" % [m / 60, m % 60] if m >= 60 else "%d min" % m


static func clock(h: float) -> String:
	return "%02d:%02d" % [int(h), int(fposmod(h, 1.0) * 60.0)]


## Olha a janela de hoje: `barrier` = por que nao da para lutar agora ("" = da).
static func watch(barrier: String) -> void:
	match status():
		"aberta":
			if barrier == "":
				had_free = true
			else:
				had_held = true
		"encerrada":
			var n := edition_on(Game.day)
			if n > done:
				_missed(n)


## Virou o dia: resolve o que ficou para tras, sem criar fila.
static func new_day() -> void:
	for n in range(done + 1, done + 200):
		if date_of(n) >= Game.day:
			break
		_missed(n)
	had_free = false
	had_held = false


static func _missed(n: int) -> void:
	if had_held and not had_free and date_of(n) >= Game.day - 1:
		var d := maxi(Game.day, date_of(n)) + 1
		while edition_on(d) > 0:
			d += 1
		moved[n] = d  # a historia ocupou a janela inteira: mesma edicao, outro dia
		had_held = false
		return
	_draw(n, false)
	ed["state"] = "assistindo"
	settle()


# ------------------------------------------------------------------ inscricao

static func fee_now() -> int:
	return 0 if entries == 0 else rules.fee


static func live() -> bool:
	return not ed.is_empty() and ed["state"] in ["inscrito", "assistindo"]


## Poe o heroi na chave e cobra a taxa. Devolve o motivo se nao der.
static func join() -> String:
	if status() != "aberta":
		return "As inscrições estão fechadas."
	var cost := fee_now()
	if Purse.coins < cost:
		return "Faltam %d moedas." % (cost - Purse.coins)
	var n := edition_on(Game.day)
	_draw(n, true)
	ed["state"] = "inscrito"
	ed["free"] = entries == 0
	ed["fee"] = cost
	ed["holder"] = String(champs[ed["mode"]]["who"]) == HERO
	entries += 1
	if _once("taxa:%d" % n):
		Purse.coins -= cost
	return ""


## A edicao segue sem o heroi, que so olha.
static func spectate() -> bool:
	if status() != "aberta":
		return false
	_draw(edition_on(Game.day), false)
	ed["state"] = "assistindo"
	run_to_final()
	return true


## Falha tecnica antes de comecar: devolve a taxa e a gratuidade.
static func undo_join() -> void:
	if ed.is_empty() or ed["state"] != "inscrito" or ed["phase"] > 0:
		return
	if ledger.erase("taxa:%d" % ed["n"]):
		Purse.coins += int(ed["fee"])
	entries = maxi(entries - 1, 0)
	ed = {}


## Primeira vez que esta operacao acontece? (repetir nao cobra nem paga de novo)
static func _once(op: String) -> bool:
	if ledger.has(op):
		return false
	ledger[op] = true
	return true


static func rng(n: int, salt: String) -> RandomNumberGenerator:
	var r := RandomNumberGenerator.new()
	r.seed = hash("%s|%d|%s" % [Game.party, n, salt])
	return r


## Sorteia a chave da edicao. Mesma partida e mesma edicao = mesma semente.
static func _draw(n: int, hero: bool) -> void:
	var r := rng(n, "chave")
	var mode := mode_of(n)
	var names: Array = Rivals.ORDER.duplicate()
	var reserve := ""
	if hero:  # fica de fora quem combina menos com a modalidade, com surpresa
		var worst := INF
		for id: String in names:
			var k: float = float((Rivals.ALL[id]["best"] as Dictionary)[mode]) + r.randf() * 0.16
			if id == nemesis:
				k += 0.3
			if id == String(champs[mode]["who"]) or (n == 1 and id == "mara"):
				k += 0.5  # o campeao da casa nao falta
			if k < worst:
				worst = k
				reserve = id
		names.erase(reserve)
	for i in range(names.size() - 1, 0, -1):
		var j := r.randi() % (i + 1)
		var t: Variant = names[i]
		names[i] = names[j]
		names[j] = t
	if hero:
		names.insert(r.randi() % 8, HERO)
		_arrange(names, r, n)
	var last_plates: Array = ed.get("plates", [])
	ed = {"n": n, "mode": mode, "seed": hash("%s|%d" % [Game.party, n]), "state": "", "plates": names, "reserve": reserve, "rounds": [names.duplicate(), [], []], "won": [[], [], []],
		"phase": 0, "out": -1, "wins": 0, "fee": 0, "free": false, "holder": false, "quit": false, "champ": "", "gross": 0, "fame": 0, "kit": {}, "gifts": [], "notes": [], "was": last_plates}


static func _arrange(p: Array, r: RandomNumberGenerator, n: int) -> void:
	var me := p.find(HERO)
	var foe := me ^ 1
	var other_half := func() -> int: return (4 if me < 4 else 0) + r.randi() % 4
	var top: String = "mara" if n == 1 or mode_of(n) == "kenjutsu" else String(champs[mode_of(n)]["who"])
	if entries == 0 and top != HERO and p.has(top) and (p.find(top) < 4) == (me < 4):
		_swap(p, p.find(top), other_half.call())  # na estreia o campeao local fica do outro lado
		foe = me ^ 1
	# quem eliminou o heroi costuma voltar ao caminho dele
	if nemesis != "" and p.has(nemesis) and nemesis != top and r.randf() < 0.6:
		_swap(p, p.find(nemesis), foe if r.randf() < 0.5 else ((me ^ 2) & ~1) + r.randi() % 2)
	# o primeiro adversario nao repete o da edicao passada (fora a revanche)
	var old: Array = ed.get("plates", [])
	if old.has(HERO) and p[foe] == old[old.find(HERO) ^ 1] and p[foe] != nemesis:
		_swap(p, foe, ((me ^ 2) & ~1) + r.randi() % 2)


static func _swap(p: Array, a: int, b: int) -> void:
	var t: Variant = p[a]
	p[a] = p[b]
	p[b] = t


# ------------------------------------------------------------------ lutas

static func hero_in() -> bool:
	return live() and ed["state"] == "inscrito" and int(ed["out"]) < 0


## O adversario do heroi nesta fase ("" = nao ha).
static func foe() -> String:
	if not hero_in() or ed["phase"] > 2:
		return ""
	var line: Array = ed["rounds"][ed["phase"]]
	return line[line.find(HERO) ^ 1]


## Os dois da final (para assistir).
static func finalists() -> Array:
	return ed["rounds"][2]


static func _fight(a: String, b: String, phase: int, i: int) -> String:
	var mode: String = ed["mode"]
	var k := (Rivals.strength(a, mode, float(form.get(a, 0.0))) - Rivals.strength(b, mode, float(form.get(b, 0.0)))) * 4.0
	return a if rng(ed["n"], "luta%d_%d" % [phase, i]).randf() < 1.0 / (1.0 + exp(-k)) else b


## Acabou o duelo do heroi: anota, resolve as outras da fase e abre a seguinte.
static func hero_result(win: bool, note := "") -> void:
	if not hero_in():
		return
	var f := foe()
	var m: Dictionary = rivals.get(f, {"met": 0, "won": 0, "lost": 0, "last": ""})
	m["met"] = int(m["met"]) + 1
	m["lost" if win else "won"] = int(m["lost" if win else "won"]) + 1
	m["last"] = "perdeu" if win else "venceu"
	rivals[f] = m
	if note != "" and win:
		(ed["notes"] as Array).append("%s:%d" % [note, ed["phase"]])
	if win:
		ed["wins"] = int(ed["wins"]) + 1
		if nemesis == f:
			nemesis = ""
	else:
		ed["out"] = ed["phase"]
		nemesis = f
	_close_phase(HERO if win else f)


## Resolve por dados o que falta desta fase. `known` = vencedor do duelo encenado.
static func _close_phase(known := "") -> void:
	var p: int = ed["phase"]
	var line: Array = ed["rounds"][p]
	var won: Array = []
	for i in range(0, line.size(), 2):
		var a: String = line[i]
		var b: String = line[i + 1]
		if known != "" and known in [a, b]:
			won.append(known)
		elif ed["quit"] and HERO in [a, b]:
			won.append(b if a == HERO else a)
		else:
			won.append(_fight(a, b, p, i / 2))
	ed["won"][p] = won
	ed["phase"] = p + 1
	if p < 2:
		ed["rounds"][p + 1] = won.duplicate()
	else:
		ed["champ"] = won[0]


## Desistiu depois de confirmar: guarda a colocacao ja conquistada.
static func quit() -> void:
	if hero_in():
		ed["quit"] = true
		ed["out"] = ed["phase"]
		_close_phase()


static func run_to_final() -> void:
	while int(ed["phase"]) < 2:
		_close_phase()


## Final entre dois rivais, encenada ou nao ("" = decide por dados).
static func final_result(who := "") -> void:
	run_to_final()
	if ed["phase"] == 2:
		_close_phase(who)


## Fecha a edicao: campeao, placas, memoria e bolsa do heroi. Pode repetir.
static func settle() -> void:
	if not live():
		return
	final_result()
	var n: int = ed["n"]
	var mode: String = ed["mode"]
	var who: String = ed["champ"]
	var joined: bool = ed["state"] == "inscrito"
	ed["state"] = "encerrada"
	done = maxi(done, n)
	moved.erase(n)
	if _once("placa:%d" % n):
		var held: bool = champs[mode]["who"] == who
		champs[mode] = {"who": who, "defended": int(champs[mode]["defended"]) + 1 if held else 0}
		past.push_front({"n": n, "mode": mode, "who": who, "defended": held})
		past.resize(mini(past.size(), 4))
		var wins := {}
		for line: Array in ed["won"]:
			for id: String in line:
				wins[id] = int(wins.get(id, 0)) + 1
		for id: String in ed["plates"]:
			if id != HERO:
				form[id] = snappedf(clampf(float(form.get(id, 0.0)) * 0.5 + 0.035 * int(wins.get(id, 0)) - 0.02, -0.1, 0.1), 0.001)
	if joined:
		if _once("bolsa:%d" % n):
			var arm := next_arm()
			ed["gross"] = purse(ed["wins"]) + (rules.no_arm if who == HERO and arm == "" else 0)
			Purse.coins += int(ed["gross"])
			ed["kit"] = kit_of(mode, ed["wins"])
			for id: String in ed["kit"]:
				kit[id] = int(kit.get(id, 0)) + int(ed["kit"][id])
			ed["fame"] = 0 if ed["quit"] else rules.fame[place()] + (rules.fame_defend if who == HERO and champs[mode]["defended"] > 0 else 0)
			fame += int(ed["fame"])
			ed["gifts"] = []
			if who == HERO and arm != "":
				pending.append(arm)
				ed["gifts"].append(arm)
		if who == HERO:
			_award(mode)
	for op: String in ledger.keys():  # taxa e bolsa de edicoes antigas ja nao podem voltar
		var k := op.get_slice(":", 1)
		if k.is_valid_int() and int(k) < n - 6:
			ledger.erase(op)


static func _award(mode: String) -> void:
	if _once("titulo:" + mode):
		titles.append(mode)
		pending.append(MODES[mode]["prize"])
		ed["gifts"].append(MODES[mode]["prize"])
		if mode == "corporal":
			var two: Array = ed["rounds"][2]
			finalist = two[two.find(HERO) ^ 1]
	if titles.size() >= MODES.size() and _once("campeao"):
		champion = true


## Patamar do prestigio, de 0 a RANKS.size() - 1.
static func rank() -> int:
	var r := 0
	for i in RANKS.size():
		if fame >= rules.fame_steps[i]:
			r = i
	return r


## Bolsa em moedas: cresce com o patamar.
static func purse(wins: int) -> int:
	return roundi(rules.prize(wins) * (1.0 + rules.rank_coins * rank()))


static func kit_of(mode: String, wins: int) -> Dictionary:
	var row: Array = rules.kits.get(mode, [])
	return (row[wins] as Dictionary).duplicate() if wins < row.size() else {}


## Arma ninja que o proximo campeao leva ("" = ja tem todas).
static func next_arm() -> String:
	for id: String in Arms.NINJA:
		if not id in Arms.owned and not id in pending:
			return id
	return ""


## Passa para a bolsa o que couber; o resto continua com o escrivao.
static func hand_kit(ammo: Dictionary) -> Dictionary:
	var got := {}
	for id: String in kit.keys():
		var n := mini(int(kit[id]), int(Throwables.ITEMS[id]["max"]) - int(ammo.get(id, 0)))
		if n <= 0:
			continue
		got[id] = n
		ammo[id] = int(ammo.get(id, 0)) + n
		kit[id] = int(kit[id]) - n
		if kit[id] <= 0:
			kit.erase(id)
	return got


static func kit_text(k: Dictionary) -> String:
	var out: Array[String] = []
	for id: String in k:
		out.append("%s x%d" % [String(Throwables.ITEMS[id]["name"]).get_slice(" (", 0), int(k[id])])
	return ", ".join(out)


static func fame_text() -> String:
	var r := rank()
	return RANKS[r] + (" (%d de %d)" % [fame, rules.fame_steps[r + 1]] if r + 1 < RANKS.size() else " (%d)" % fame)


## Entrega um premio guardado com o escrivao (uma vez so). Devolve se entregou.
static func claim(id: String, wear: bool) -> bool:
	if not id in pending:
		return false
	pending.erase(id)
	if not _once("entrega:" + id):
		return false
	if Arms.ITEMS.has(id):
		Arms.give(id)
	elif not id in looks:
		looks.append(id)
		if wear:
			worn.append(id)
	return true


static func place() -> int:
	return clampi(int(ed.get("wins", 0)), 0, 3)


static func balance() -> int:
	return int(ed["gross"]) - int(ed["fee"])


# ------------------------------------------------------------------ textos

static func prize_line(n: int) -> String:
	var mode := mode_of(n)
	var all: Array[String] = ["%d moedas" % purse(3)]
	if next_arm() != "":
		all.append(PRIZES[next_arm()])
	all.append(kit_text(kit_of(mode, 3)))
	if not mode in titles:
		all.append(PRIZES[MODES[mode]["prize"]])
	return "Ao campeão: " + ", ".join(all) + " e prestígio"


## Aba Missoes: [quem, titulo, situacao, premio, feita]. So aviso, sem seguir.
static func note() -> Array:
	var n := next_edition()
	var mode: String = MODES[mode_of(n)]["name"]
	var d := date_of(n) - Game.day
	var s := ""
	match status():
		"aberta":
			s = "%s, hoje na arena. Inscrições até %s (faltam %s)." % [mode, clock(closes()), time_left()]
		"cedo":
			s = "%s, hoje. As inscrições abrem ao amanhecer." % mode
		"inscrito", "assistindo":
			s = "Edição em andamento na arena."
		"vespera":
			s = "Amanhã: %s. Inscrições do amanhecer até %s, com o escrivão da arena." % [mode, clock(closes())]
		_:
			s = "Próxima edição em %d dias: %s, no dia %d." % [d, mode, date_of(n)]
	s += "\nPrestígio na arena: %s." % fame_text()
	if not pending.is_empty() or not kit.is_empty():
		s += "\nHá um prêmio seu guardado com o escrivão."
	return ["escrivao", "Torneio dos Três Sinos", s, prize_line(n), false]


# ------------------------------------------------------------------ jogo salvo

static func pack() -> Dictionary:
	return {"ed": ed, "done": done, "moved": moved, "entries": entries, "rivals": rivals, "form": form, "champs": champs, "past": past, "ledger": ledger.keys(),
		"titles": titles, "champion": champion, "pending": pending, "looks": looks, "worn": worn, "fame": fame, "kit": kit, "nemesis": nemesis, "finalist": finalist, "free": had_free, "held": had_held}


## Salvo antigo (sem torneio): comeca do zero, no dia em que estiver.
static func unpack(d: Dictionary) -> void:
	reset()
	if d.is_empty():
		return
	done = maxi(int(d.get("done", 0)), 0)
	entries = maxi(int(d.get("entries", 0)), 0)
	champion = bool(d.get("champion", false))
	fame = clampi(int(d.get("fame", 0)), 0, 9999)
	kit = _kit(d, "kit")
	had_free = bool(d.get("free", false))
	had_held = bool(d.get("held", false))
	for k: String in _dict(d, "moved"):
		moved[int(k)] = int(d["moved"][k])
	for id: String in _dict(d, "rivals"):
		if Rivals.ALL.has(id) and d["rivals"][id] is Dictionary:
			var m: Dictionary = d["rivals"][id]
			rivals[id] = {"met": int(m.get("met", 0)), "won": int(m.get("won", 0)), "lost": int(m.get("lost", 0)), "last": String(m.get("last", ""))}
	for id: String in _dict(d, "form"):
		if Rivals.ALL.has(id):
			form[id] = clampf(float(d["form"][id]), -0.1, 0.1)
	for m: String in _dict(d, "champs"):
		if MODES.has(m) and d["champs"][m] is Dictionary and _known(d["champs"][m].get("who")):
			champs[m] = {"who": String(d["champs"][m]["who"]), "defended": int(d["champs"][m].get("defended", 0))}
	var list: Array = []
	for w: Variant in _list(d, "past"):
		if w is Dictionary and _known(w.get("who")) and MODES.has(w.get("mode")):
			list.append({"n": int(w.get("n", 0)), "mode": String(w["mode"]), "who": String(w["who"]), "defended": bool(w.get("defended", false))})
	if not list.is_empty():
		past = list.slice(0, 4)
	for op: Variant in _list(d, "ledger"):
		ledger[String(op)] = true
	for m: Variant in _list(d, "titles"):
		if MODES.has(m) and not m in titles:
			titles.append(String(m))
	for id: Variant in _list(d, "pending"):
		if PRIZES.has(id) and not id in pending:
			pending.append(String(id))
	for id: Variant in _list(d, "looks"):
		if PRIZES.has(id) and not Arms.ITEMS.has(id) and not id in looks:
			looks.append(String(id))
	for id: Variant in _list(d, "worn"):
		if id in looks and not id in worn:
			worn.append(String(id))
	finalist = String(d.get("finalist", ""))
	nemesis = String(d.get("nemesis", ""))
	if not Rivals.ALL.has(nemesis):
		nemesis = ""
	ed = _edition(_dict(d, "ed"))


static func _kit(d: Dictionary, k: String) -> Dictionary:
	var out := {}
	var from := _dict(d, k)
	for id: Variant in from:
		if Throwables.ITEMS.has(id) and int(from[id]) > 0:
			out[String(id)] = clampi(int(from[id]), 1, 99)
	return out


static func _edition(e: Dictionary) -> Dictionary:
	var p: Array = _list(e, "plates")
	if p.size() != 8 or not p.all(_known) or not MODES.has(e.get("mode")):
		return {}
	var out := {"n": int(e["n"]), "mode": String(e["mode"]), "seed": int(e.get("seed", 0)), "state": String(e.get("state", "encerrada")), "plates": p.map(func(x: Variant) -> String: return String(x)), "reserve": String(e.get("reserve", "")),
		"rounds": [[], [], []], "won": [[], [], []], "phase": clampi(int(e.get("phase", 0)), 0, 3), "out": int(e.get("out", -1)), "wins": clampi(int(e.get("wins", 0)), 0, 3), "fee": int(e.get("fee", 0)),
		"free": bool(e.get("free", false)), "holder": bool(e.get("holder", false)), "quit": bool(e.get("quit", false)), "champ": String(e.get("champ", "")), "gross": int(e.get("gross", 0)), "fame": int(e.get("fame", 0)), "kit": _kit(e, "kit"), "gifts": _list(e, "gifts").filter(func(x: Variant) -> bool: return PRIZES.has(x)), "notes": _list(e, "notes"), "was": _list(e, "was")}
	for k: String in ["rounds", "won"]:
		var a := _list(e, k)
		for i in mini(a.size(), 3):
			if a[i] is Array:
				out[k][i] = (a[i] as Array).filter(_known)
	for i in 3:  # chave remendada: melhor nenhuma
		if i <= int(out["phase"]) and (out["rounds"][i] as Array).size() != 8 >> i:
			return {}
	return out


static func _known(id: Variant) -> bool:
	return id is String and (id == HERO or Rivals.ALL.has(id))


static func _list(d: Dictionary, k: String) -> Array:
	return d[k] if d.get(k) is Array else []


static func _dict(d: Dictionary, k: String) -> Dictionary:
	return d[k] if d.get(k) is Dictionary else {}
