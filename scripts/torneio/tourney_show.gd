class_name TourneyShow
extends Node
## A sessao na arena: apresentacoes, duelos, intervalos, espectador e cerimonia.
## O mundo la fora espera; na saida tudo volta ao que era (_restore). O que vale
## para sempre fica em Tourney e e gravado antes de cada passo seguinte.

signal finished(kind: String)
signal _gone  # nunca e emitido

const MID := Training.MID
const NEAR := 46.0  # a arena se arruma quando ele chega perto
const FAR := 62.0
const LOW_LIFE := 0.2

var game: Game
var desk: TourneyDesk
var board: TourneyBoard
var yard: TourneyYard
var poster: TourneyPoster
var crowd: TourneyCrowd
var kind := ""  # "" = nada; "oficial", "treino" ou "assistir"
var mode := "kenjutsu"
var busy := false  # escurecendo ou apresentando
var fighting := false
var base := {}  # jogo salvo com o heroi como estava ao entrar
var before := {}
var foe: Duelist
var other: Duelist  # espectador: o segundo competidor
var time := 0.0
var golden := false
var golden_t := 0.0
var clean := {}  # desempate: quem acertou neste instante
var fallen := {}
var fall_ticks := -1
var outcome := ""  # "heroi", "rival" ou "sair"
var skip := false
var arm := ""  # arma escolhida nas armas livres
var seat: Camera3D
var turned := {}  # quem ja teve a sua virada nesta luta
var low_hero := false
var was_low := false  # venceu com pouca vida (a torcida lembra)
var heavy_t := 0.0
var watch_t := 0.0
var fast := false  # testes: sem esperas de apresentacao
var clock_was := false
var ticks := 0


func running() -> bool:
	return kind != ""


func _ready() -> void:
	name = "Torneio"
	process_mode = Node.PROCESS_MODE_ALWAYS
	desk = TourneyDesk.new()
	desk.show = self
	desk.game = game
	board = TourneyBoard.new()
	board.game = game
	game.hud.add_child(board)
	board.paused.connect(_pause)
	board.skipped.connect(func(): skip = true)
	var p := game.player
	p.beaten.connect(func(): _fell("heroi"))
	p.hurt.connect(_hero_hurt)
	p.attack_landed.connect(_hero_landed)
	p.move_started.connect(func(l: String): if kind != "" and mode == "corporal" and fighting: board.flash(l))
	set_physics_process(false)
	if Tourney.live():
		_resume.call_deferred()


func _exit_tree() -> void:
	_free_rules()
	if kind != "":
		get_tree().quit_on_go_back = true


## Nada do que a luta impos fica valendo fora dela.
static func _free_rules() -> void:
	Arms.only = null
	Styles.banned = []
	Styles.lent = []
	Game.hold_clock = false


func _process(delta: float) -> void:
	watch_t -= delta
	if watch_t > 0.0 or get_tree().paused:
		return
	watch_t = 0.5
	if not running():
		Tourney.watch(barrier())
		if poster == null and game.valley.built.has("mercado"):
			poster = TourneyPoster.make(game.valley)
		if poster:
			poster.refresh()
	_keep_yard()


## Longe: so dados. Perto: cenario do dia, e o publico se for dia de torneio.
func _keep_yard() -> void:
	var at := game.player.global_position
	var d := Vector2(at.x, at.z).distance_to(MID)
	if yard == null and d < NEAR:
		yard = TourneyYard.new()
		yard.game = game
		game.valley.add_child(yard)
	elif yard and d > FAR and not running():
		yard.queue_free()
		yard = null
		_drop_crowd()
	if yard and not running():
		var on := Tourney.festive()
		yard.festive(on)
		if on and crowd == null and d < NEAR - 8.0:
			_bring_crowd(0, true)
		elif not on and crowd:
			_drop_crowd()


func _bring_crowd(phase: int, waiting := false) -> void:
	if crowd == null:
		crowd = TourneyCrowd.new()
		crowd.game = game
		game.valley.add_child(crowd)
	crowd.fill(phase, int(Tourney.rng(maxi(Tourney.edition_on(Game.day), 1), "publico").seed), waiting)


func _drop_crowd() -> void:
	if crowd:
		crowd.queue_free()
		crowd = null


## Por que nao da para lutar agora ("" = da). A campanha tem prioridade.
func barrier() -> String:
	for id: String in Tourney.locks:
		return String(Tourney.locks[id])
	if game.training.running():
		return "Termine o treino antes."
	if game.player.is_dead() or game.leaving or game.sinking:
		return "Espere se recompor."
	if game.player.state in Player.RIDING:
		return "Desmonte antes. O cavalo espera do lado de fora."
	for e: Enemy in game.enemies:
		if is_instance_valid(e) and not e is Duelist and not e.is_dead() and e.is_fighting() and e.global_position.distance_to(game.player.global_position) < 40.0:
			return "Há inimigos atrás de você. Resolva isso primeiro."
	return ""


# ------------------------------------------------------------------ comecar

## Confirmou a inscricao: vaga, taxa e jogo salvo numa gravacao so.
func join() -> String:
	var no := barrier()
	if no != "":
		return no
	no = Tourney.join()
	if no != "":
		return no
	base = game.snapshot()
	if not commit():
		Tourney.undo_join()
		base = {}
		return "Não foi possível gravar no aparelho. Nada foi cobrado."
	_run("oficial")
	return ""


## So assistir: a edicao segue sem ele.
func spectate() -> String:
	var no := barrier()
	if no != "":
		return no
	if not Tourney.spectate():
		return "As inscrições estão fechadas."
	base = game.snapshot()
	commit()
	_run("assistir")
	return ""


func practice(what: String, who: String, special := false) -> String:
	var no := barrier()
	if no != "":
		return no
	_run("treino", {"mode": what, "foe": who, "special": special})
	return ""


## O aplicativo fechou no meio: refaz so o duelo que faltava decidir.
func _resume() -> void:
	await _wait(1.2)
	if not is_inside_tree() or not Tourney.live():
		return
	base = game.snapshot()
	_run("oficial" if Tourney.ed["state"] == "inscrito" else "assistir")


## Grava: o heroi como estava na inscricao, com bolsa, armas e torneio de agora.
func commit() -> bool:
	if base.is_empty():
		return false
	base["torneio"] = Tourney.pack()
	base["purse"] = Purse.pack()
	base["arms"] = Arms.owned.duplicate()
	base["quests"] = Quests.pack()
	base["when"] = int(Time.get_unix_time_from_system())
	return SaveGame.write(base.duplicate(true))


func _run(what: String, opt := {}) -> void:
	kind = what
	busy = true
	mode = String(opt.get("mode", Tourney.ed.get("mode", "kenjutsu")))
	get_tree().quit_on_go_back = false
	await _dark(1.0)
	_enter()
	if yard == null:
		_keep_yard()
	yard.festive(what != "treino" or Tourney.festive())
	if not Look.ready_for(mode):  # faltou arquivo: devolve tudo e explica
		if what == "oficial":
			Tourney.undo_join()
			commit()
		await _leave()
		game._center("A arena não pôde ser preparada. A inscrição foi devolvida.", 3.0)
		return
	match what:
		"treino":
			await _practice(opt)
		"assistir":
			await _spectate()
		_:
			await _official()
	await _leave()
	finished.emit(what)


func _official() -> void:
	if mode == "livre":
		arm = _best_arm()
	while Tourney.hero_in() and int(Tourney.ed["phase"]) < 3:
		var phase: int = Tourney.ed["phase"]
		_bring_crowd(phase)
		yard.level(phase)
		if board.page != "fase":
			board.round_page(arm if mode == "livre" else "")
		await _dark(0.0)
		busy = false
		var pick: String = await _choose_between()
		if pick == "sair":
			Tourney.quit()
			break
		busy = true
		await _dark(1.0)
		board.close()
		var win := await _duel(Tourney.foe(), phase)
		if outcome == "sair":
			Tourney.quit()
			break
		Tourney.hero_result(win, "virada" if win and was_low else "")
		commit()  # antes de abrir a rodada seguinte
		if not win:
			break
	if not commit():
		game._center("Não foi possível gravar no aparelho.", 2.5)
	if Tourney.ed["champ"] == "":  # ficou pelo caminho: pode ver o resto
		await _dark(1.0)
		_clear_ring()
		board.out_page()
		await _dark(0.0)
		if await board.answer() == "assistir":
			await _dark(1.0)
			board.close()
			Tourney.run_to_final()
			await _final_of_two()
	Tourney.settle()
	commit()
	await _ceremony()


func _choose_between() -> String:
	while true:
		var c: String = await board.answer()
		match c:
			"lutar":
				return c
			"chave":
				board.bracket_page()
			"voltar":
				board.round_page(arm if mode == "livre" else "")
			"arma":
				arm = _next_arm()
				board.round_page(arm)
			"desistir":
				board.ask_page("Desistir do torneio?", "A vaga desta edição é consumida. Você recebe o prêmio da colocação que já conquistou: %d moedas." % Tourney.purse(Tourney.place()), "Desistir")
			"sim":
				return "sair"
			"nao":
				board.round_page(arm if mode == "livre" else "")
	return "sair"


func _spectate() -> void:
	Tourney.run_to_final()
	commit()
	await _final_of_two()
	Tourney.settle()
	commit()
	await _ceremony()


func _practice(opt: Dictionary) -> void:
	if mode == "livre":
		arm = _best_arm()
	_clear_ring()
	var special: bool = opt.get("special", false)
	var win := await _duel(opt["foe"], 2 if special else 1)
	if special and win and Tourney._once("treino_finalista"):
		Quests.respect += 2  # vale como treino com instrutor
		game._center("Treino especial concluído\nRespeito do mestre: +2", 2.6)
		await _wait(2.2)


# ------------------------------------------------------------------ entrar e sair

func _enter() -> void:
	var p := game.player
	before = {"hp": p.hp, "essence": p.essence, "cd": p.cyclone_cd, "poison": p.poison_left, "breath": p.breath, "arm": Arms.wielded, "blade": Arms.blade, "bow": Arms.bow, "arrows": Arms.arrows,
		"style": Styles.style, "ammo": p.ammo.duplicate(), "equipped": p.equipped, "remedies": game.remedies, "pos": p.global_position, "facing": p.facing, "yaw": game.rig.yaw, "pitch": game.rig.pitch,
		"help": game.help_time, "horses": [], "master": game.villagers.get("mestre"), "heal": game.controls.heal_count}
	clock_was = Game.hold_clock
	Game.hold_clock = true
	p.mercy = true
	p.cure()
	game.remedies = 0
	game.controls.heal_count = 0
	if p.equipped != "":
		p.unequip()
	game.bag.visible = false
	game.help_time = 0.0
	game.help.modulate.a = 0.0
	if before["master"]:
		(before["master"] as Villager).set_away(true)
	for h: Horse in get_tree().get_nodes_in_group("cavalos"):  # montaria a salvo, fora da arena
		if Vector2(h.global_position.x, h.global_position.z).distance_to(MID) < 15.0:
			(before["horses"] as Array).append([h, h.global_position])
			var out := MID + Vector2(sin(1.75), cos(1.75)) * 18.5
			h.global_position = Vector3(out.x, game.valley.ground(out.x, out.y) + 0.05, out.y)
			h.velocity = Vector3.ZERO


## Volta tudo: serve para vitoria, derrota, desistencia, espectador e falha.
func _restore() -> void:
	var p := game.player
	_clear_ring()
	_free_rules()
	Game.hold_clock = clock_was
	p.mercy = false
	p.safe = false
	p.wear = 0.0
	p.visible = true
	p.set_physics_process(true)
	p.collision_layer = 1
	Styles.style = before["style"]
	Arms.blade = before["blade"]
	Arms.bow = before["bow"]
	Arms.arrows = before["arrows"]
	if not p.wield(before["arm"]):
		p.wield(Arms.HANDS)
	Arms.blade = before["blade"]
	p.ammo = before["ammo"]
	p.revive_quiet()
	p.ammo = before["ammo"]
	game.remedies = before["remedies"]
	game.controls.heal_count = before["heal"]
	if before["equipped"] != "":
		p.equip(before["equipped"])
	p._set_hp(before["hp"])
	p.essence = before["essence"]
	p.essence_changed.emit(p.essence, Player.ESSENCE_MAX)
	p.cyclone_cd = before["cd"]
	p.breath = before["breath"]
	if before["poison"] > 0.0:
		p.poison(before["poison"])
	_put(p, before["pos"], before["facing"])
	p.global_position = before["pos"]
	game.rig.cam.make_current()
	game.rig.yaw = before["yaw"]
	game.rig.pitch = before["pitch"]
	game.rig.follow = p.global_position
	game.controls.visible = true
	game.bag.visible = true
	if is_instance_valid(before["master"]):
		(before["master"] as Villager).set_away(false)
	for h: Array in before["horses"]:
		if is_instance_valid(h[0]):
			(h[0] as Horse).global_position = h[1]
	Engine.time_scale = 1.0
	get_tree().quit_on_go_back = true
	game._update_throw_ui()


func _leave() -> void:
	busy = true
	await _dark(1.0)
	board.close()
	board.bar(false)
	if seat:
		seat.queue_free()
		seat = null
	_restore()
	yard.level(-1)
	base = {}
	kind = ""
	arm = ""
	busy = false
	if Tourney.festive() and crowd:
		crowd.fill(0, crowd.salt, true)
	elif crowd:
		_drop_crowd()
	await _dark(0.0)


func _dark(to: float) -> void:
	if game.black == null or fast:
		return
	if is_equal_approx(game.black.color.a, to):
		return
	var tw := create_tween()
	tw.tween_property(game.black, "color:a", to, 0.25)
	await tw.finished


## Um quadro. Fora da cena (trocou de mapa, voltou ao inicio) a sessao para aqui
## mesmo: nunca segue como derrota nem grava nada.
func _step(draw := false) -> void:
	if not is_inside_tree():
		await _gone
	await (get_tree().process_frame if draw else get_tree().physics_frame)
	if not is_inside_tree():
		await _gone


func _wait(s: float) -> void:
	if not is_inside_tree():
		await _gone
	if fast:
		await _step()
		return
	await get_tree().create_timer(s, false).timeout
	if not is_inside_tree():
		await _gone


## Espera que o jogador pode pular.
func _pause_or_skip(s: float) -> void:
	var t := 0.0
	while t < s and not skip and not fast:
		await _step(true)
		if not get_tree().paused:
			t += get_process_delta_time()


func _floor(q: Vector2) -> Vector3:
	return Vector3(q.x, game.training._floor(Vector3(q.x, 0, q.y)), q.y)


func _put(p: Player, to: Vector3, yaw: float) -> void:
	p.global_position = to
	p.velocity = Vector3.ZERO
	p.facing = yaw
	p.samurai.rotation.y = yaw
	p.fall_top = to.y
	p.reset_physics_interpolation()


# ------------------------------------------------------------------ equipamento

## Armas de mao que ele tem e sabe usar, mais a emprestada.
func arms() -> Array[String]:
	var list: Array[String] = []
	for id in Arms.owned:
		if Arms.is_blade(id) and Arms.barred(id) == "":
			list.append(id)
	list.append("katana_treino")
	return list


func _best_arm() -> String:
	var now: String = before.get("arm", "")
	return now if now in arms() else (String(before.get("blade", "")) if before.get("blade", "") in arms() else arms()[0])


func _next_arm() -> String:
	var l := arms()
	return l[(l.find(arm) + 1) % l.size()]


func _gear() -> void:
	var p := game.player
	Styles.banned = []
	Styles.lent = []
	match mode:
		"kenjutsu":
			Styles.banned = ["energia", "vento"]
			Styles.lent = ["espada"]
			Arms.only = ["katana_treino"]
			p.wield("katana_treino")
		"corporal":
			Styles.banned = ["energia", "vento"]
			Arms.only = [Arms.HANDS]
			p.wield(Arms.HANDS)
		_:
			Styles.lent = ["espada"]
			Arms.only = [arm]
			p.wield(arm)
	game._update_throw_ui()


# ------------------------------------------------------------------ duelo

## Um duelo inteiro. Devolve se o heroi venceu; `outcome` diz se ele saiu.
func _duel(who: String, phase: int) -> bool:
	busy = true
	skip = false
	outcome = ""
	_clear_ring()
	_gear()
	var p := game.player
	var gap := Tourney.rules.start_gap
	p.visible = true
	p.collision_layer = 1
	p.set_physics_process(true)
	p.safe = false
	p.revive_quiet()
	_fresh_hero()
	var yaw := PI / 2.0  # o heroi olha para +X, de costas para o fundo da arena
	_put(p, _floor(MID + Vector2(-gap, 0)), yaw)
	foe = _bring(who, phase, Vector2(gap, 0), -yaw, p)
	if kind == "treino":
		foe.soft = 0.75 if phase < 2 else 1.1
	game.rig.follow = p.global_position
	game.rig.yaw = yaw + PI + 0.34  # de lado, para o rival nao nascer atras do heroi
	game.rig.pitch = -0.16
	await _settle_in()
	_freeze(true)
	p.samurai.play(p.idle_anim(), 0.1)
	board.duel_bar(foe, null, Tourney.rules.seconds[phase], phase, kind == "treino")
	board.can_skip(true)
	yard.referee_ready(false)
	await _dark(0.0)
	await _introduce(who, phase)
	_fresh_hero()
	p.buffered = ""
	yard.referee_ready(true)
	board.can_skip(false)
	board.shout("Lutem!")
	_freeze(false)
	foe.hold(false)
	_open_fight(Tourney.rules.seconds[phase])
	while outcome == "":
		await _step()
	await _close_fight()
	return outcome == "heroi"


func _settle_in() -> void:
	for i in 3:
		await _step()


func _freeze(on: bool) -> void:
	var p := game.player
	p.set_physics_process(not on)
	p.velocity = Vector3.ZERO
	if not on:
		p.loco_anim = ""
		p.samurai.anim.speed_scale = 1.0


func _fresh_hero() -> void:
	var p := game.player
	p.cure()
	p._set_hp(Player.MAX_HP)
	p.essence = Player.ESSENCE_MAX
	p.essence_changed.emit(p.essence, Player.ESSENCE_MAX)
	p.cyclone_cd = 0.0
	p.counter_time = 0.0
	p.wear = 0.0


func _bring(who: String, phase: int, off: Vector2, yaw: float, against: Node3D) -> Duelist:
	var d := Duelist.make(who, mode, phase)
	d.player = against
	d.position = _floor(MID + off)
	d.facing = yaw
	d.center = Vector3(MID.x, d.position.y, MID.y)
	d.ring = Tourney.rules.ring
	d.add_to_group("enemies")
	game.add_child(d)
	game.enemies.append(d)
	game.targets.append(d)
	d.hold(true)
	d.yielded.connect(func(_e: Enemy): _fell(d.who))
	d.damaged.connect(func(_e: Enemy, amount: float): _foe_hurt(d, amount))
	return d


## Sino, nomes, saudacao. Tudo pode ser pulado.
func _introduce(who: String, phase: int) -> void:
	var p := game.player
	if kind == "treino":
		board.card("Treino", Rivals.title(who), Rivals.ALL[who]["greet"])
		await _pause_or_skip(1.8)
	else:
		if crowd:
			crowd.hush(phase == 2)
		board.card(Tourney.PHASES[phase], Rivals.title(who), _line_for(who))
		await _tolls(phase + 1)
		if crowd and phase == 2 and not skip:
			await _remember()
	if crowd:
		crowd.react("saudacao")
	foe.salute()
	p.samurai.play("Saudacao", 0.2)
	if not p.samurai.anim.has_animation("Saudacao"):
		push_warning("sem saudacao")
	await _pause_or_skip(1.5)
	board.card_off()
	p.samurai.play(p.idle_anim(), 0.2)
	await _pause_or_skip(0.25)


func _tolls(n: int) -> void:
	for i in n:
		if skip:
			break
		yard.toll()
		board.toll(i + 1, n)
		await _pause_or_skip(1.7 if i < n - 1 else 1.3)


## O que ele diz ao reencontrar o heroi.
func _line_for(who: String) -> String:
	var r: Dictionary = Rivals.ALL[who]
	var m: Dictionary = Tourney.rivals.get(who, {})
	match String(m.get("last", "")):
		"venceu":
			return r["again_lost"]
		"perdeu":
			return r["again_won"]
	return r["greet"]


## A torcida lembra o que viu: so fatos anotados nesta edicao.
func _remember() -> void:
	var notes: Array = Tourney.ed.get("notes", [])
	if "virada:1" in notes:
		board.voice("Voz na grade:  “É o que virou a luta! Olha lá!”")
		crowd.react("apontar")
		await _pause_or_skip(1.8)
	elif Tourney.ed.get("holder", false):
		board.voice("O anunciador:  “De volta à arena, quem defende o título!”")
		crowd.react("imitar")
		await _pause_or_skip(1.8)


func _open_fight(seconds: float) -> void:
	time = seconds
	golden = false
	golden_t = 0.0
	fallen = {}
	clean = {}
	fall_ticks = -1
	turned = {}
	low_hero = false
	was_low = false
	fighting = true
	if crowd:
		crowd.settle_down()
	busy = false
	set_physics_process(true)


func _physics_process(delta: float) -> void:
	if get_tree().paused:
		return
	_hold_ring(game.player if other == null else null)
	_hold_ring(foe)
	_hold_ring(other)
	if not fighting:
		return
	if fall_ticks >= 0:  # espera um instante: os dois podem cair juntos
		fall_ticks -= 1
		if fall_ticks < 0:
			_judge()
		return
	time -= delta
	heavy_t -= delta
	if golden:
		golden_t += delta
		var w := clampf((golden_t - Tourney.rules.golden_wear) * Tourney.rules.wear_per_second, 0.0, 0.8)
		_side_a().wear = w
		foe.wear = w
		if w > 0.0 and w - delta * Tourney.rules.wear_per_second <= 0.0:
			board.shout("A guarda cede")
	elif time <= 0.0:
		_time_up()
	board.tick(time, golden)
	_drama()


func _side_a() -> Node3D:
	return other if other else game.player


## Ninguem sai do circulo: a corda segura, sem parede no meio da luta.
func _hold_ring(b: CharacterBody3D) -> void:
	if b == null or not is_instance_valid(b):
		return
	var d := Vector2(b.global_position.x, b.global_position.z) - MID
	var lim := Tourney.rules.ring
	if d.length() > lim:
		d = d.normalized() * lim
		b.global_position.x = MID.x + d.x
		b.global_position.z = MID.y + d.y


func _share_a() -> float:
	return other.hp / other.max_hp if other else game.player.hp / Player.MAX_HP


func _share_b() -> float:
	return foe.hp / foe.max_hp


func _time_up() -> void:
	var a := _share_a()
	var b := _share_b()
	if a == b:
		_go_golden("Empate. O próximo golpe limpo decide.")
	else:
		_decide(a > b, "Tempo! Mais inteiro: " + (_name_a() if a > b else String(foe.data["name"])))


func _name_a() -> String:
	return String(other.data["name"]) if other else "você"


## Igualdade: os dois no centro, inteiros, e o primeiro golpe limpo decide.
func _go_golden(say: String) -> void:
	golden = true
	golden_t = 0.0
	fallen = {}
	clean = {}
	fall_ticks = -1
	_clear_shots()
	board.shout(say)
	var gap := Tourney.rules.start_gap
	if other:
		other.reset_to(_floor(MID + Vector2(-gap, 0)), PI / 2.0)
		other.hold(false)
	else:
		var p := game.player
		p.revive_quiet()
		_fresh_hero()
		_put(p, _floor(MID + Vector2(-gap, 0)), PI / 2.0)
	foe.reset_to(_floor(MID + Vector2(gap, 0)), -PI / 2.0)
	foe.hold(false)
	foe.cooldown = 1.4


## Chegou ao fim da vida (o golpe em excesso ja foi segurado em zero).
func _fell(who: String) -> void:
	if not fighting:
		return
	fallen[who] = true
	if fall_ticks < 0:
		fall_ticks = 2


func _clean_hit(who: String) -> void:
	if not fighting or not golden:
		return
	clean[who] = true
	if fall_ticks < 0:
		fall_ticks = 2


func _judge() -> void:
	var a := "heroi" if other == null else other.who
	if golden:
		var ha: bool = clean.has(a) or fallen.has(foe.who)
		var hb: bool = clean.has(foe.who) or fallen.has(a)
		if ha and hb:
			_go_golden("Os dois acertaram. De novo!")
		elif ha or hb:
			_decide(ha, "Golpe limpo!")
		return
	if fallen.has(a) and fallen.has(foe.who):
		_go_golden("Caíram juntos. O próximo golpe limpo decide.")
	else:
		_decide(fallen.has(foe.who), "")


func _decide(first: bool, say: String) -> void:
	fighting = false
	outcome = "heroi" if first else "rival"
	was_low = first and low_hero
	game.player.safe = true
	if say != "":
		board.shout(say)


## Decidido: nada mais acerta ninguem, quem perdeu cai e se levanta.
func _close_fight() -> void:
	fighting = false
	busy = true
	var p := game.player
	p.safe = true
	_clear_shots()
	if outcome == "sair":
		board.bar(false)
		return
	var won := outcome == "heroi"
	var champ: bool = kind != "treino" and int(Tourney.ed["phase"]) == 2
	if crowd:
		crowd.react("silencio" if champ else "vitoria")
	if other:
		(foe if won else other).fall()
		(other if won else foe).set_drill("fim")
	elif won:
		foe.fall()
	else:
		foe.set_drill("fim")
		if p.state != Player.State.DOWN:
			p.sit_down()
	yard.referee_call(1 if won else -1)
	await _wait(1.1)
	board.verdict(("Vitória" if won else "Você caiu") if other == null else "%s venceu" % (other if won else foe).data["name"], "" if other else (Rivals.ALL[foe.who]["yield"] if won else ""))
	if champ and crowd:
		crowd.react("titulo" if _defended(won) else "campeao")
	await _wait(1.7)
	if other == null and not won:
		p.revive_quiet()
	elif won and other == null:
		foe.salute()
	await _wait(1.6)
	set_physics_process(false)
	board.bar(false)
	board.verdict("")


func _defended(won: bool) -> bool:
	var who: String = (other.who if other else Rivals.HERO) if won else foe.who
	return String(Tourney.champs[mode]["who"]) == who


func _clear_shots() -> void:
	var p := game.player
	for list: Array in [p.waves, p.winds, p.cyclones, p.thrown, p.arrows_shot]:
		for n: Variant in list:
			if is_instance_valid(n) and n is Node and not (n as Node).is_queued_for_deletion():
				(n as Node).queue_free()
		list.clear()
	for d: Duelist in [foe, other]:
		if is_instance_valid(d) and d.state == Enemy.State.CYCLONE:
			d.cyclone_release(Vector3.ZERO)


func _clear_ring() -> void:
	fighting = false
	set_physics_process(false)
	_clear_shots()
	for d: Duelist in [foe, other]:
		if is_instance_valid(d):
			game.targets.erase(d)
			game.enemies.erase(d)
			d.queue_free()
	foe = null
	other = null


# ------------------------------------------------------------------ o que a torcida ve

func _hero_hurt(result: String) -> void:
	if not fighting:
		return
	match result:
		"hit", "down":
			_clean_hit(foe.who)
			if result == "down":
				_loud(game.player.global_position)
			if _share_a() < LOW_LIFE:
				low_hero = true
		"blocked":
			if golden and game.player.wear > 0.3:
				_clean_hit(foe.who)
		"parried":
			if crowd:
				crowd.react("defesa", game.player.global_position)


func _hero_landed(t: Node, power: float) -> void:
	if fighting and t == foe and power >= 1.7:
		_loud(foe.global_position)


func _foe_hurt(d: Duelist, _amount: float) -> void:
	if not fighting:
		return
	_clean_hit("heroi" if other == null else (foe.who if d == other else other.who))
	if other and d.hp > 0.0 and d.state == Enemy.State.DOWN:
		_loud(d.global_position)


func _loud(at: Vector3) -> void:
	if crowd and heavy_t <= 0.0:
		heavy_t = 1.0
		crowd.react("pesado", at)


## Quem estava com menos de 20% passou na frente: uma vez por lutador.
func _drama() -> void:
	var a := _share_a()
	var b := _share_b()
	for e: Array in [["a", a, b], ["b", b, a]]:
		if e[1] < LOW_LIFE and e[1] > 0.0 and e[1] < e[2]:
			if not turned.has(e[0]):
				turned[e[0]] = "atras"
		elif e[1] > e[2] and turned.get(e[0], "") == "atras" and e[1] < LOW_LIFE * 1.01:
			turned[e[0]] = "virou"
			if e[0] == "a" and other == null:
				low_hero = true
			if crowd:
				crowd.react("virada")


# ------------------------------------------------------------------ espectador

## A final entre dois rivais, vista da arquibancada.
func _final_of_two() -> void:
	skip = false
	outcome = ""
	_clear_ring()
	_bring_crowd(2)
	yard.level(2)
	var p := game.player
	p.set_physics_process(false)
	p.visible = false
	p.collision_layer = 0
	_put(p, before["pos"], before["facing"])
	var two := Tourney.finalists()
	var gap := Tourney.rules.start_gap
	other = _bring(two[0], 2, Vector2(-gap, 0), PI / 2.0, null)
	foe = _bring(two[1], 2, Vector2(gap, 0), -PI / 2.0, other)
	other.player = foe
	for d: Duelist in [foe, other]:
		d.slow_mind = 3.0  # decide menos vezes; golpes e colisao seguem inteiros
		d.soft = 1.15
	seat = Camera3D.new()
	seat.fov = 46.0
	game.add_child(seat)
	var s := MID + Vector2(sin(PI + 0.42), cos(PI + 0.42)) * 10.2
	seat.position = Vector3(s.x, _floor(MID).y + 2.55, s.y)
	seat.look_at(_floor(MID) + Vector3.UP * 0.9)
	seat.make_current()
	game.controls.visible = false
	await _settle_in()
	board.duel_bar(foe, other, Tourney.rules.seconds[2], 2, false)
	board.can_skip(true)
	yard.referee_ready(false)
	await _dark(0.0)
	board.card("Final", "%s contra %s" % [other.data["name"], foe.data["name"]], "Você assiste da arquibancada")
	if crowd:
		crowd.hush(true)
	await _tolls(3)
	foe.salute()
	other.salute()
	await _pause_or_skip(1.5)
	board.card_off()
	yard.referee_ready(true)
	if not skip:
		board.shout("Lutem!")
		foe.hold(false)
		other.hold(false)
		_open_fight(Tourney.rules.seconds[2])
		while outcome == "" and not skip:
			await _step()
			if is_instance_valid(foe) and is_instance_valid(other):
				var m := (foe.global_position + other.global_position) / 2.0 + Vector3.UP * 0.95
				var want := seat.global_transform.looking_at(m)
				seat.global_transform = seat.global_transform.interpolate_with(want, 0.04)
	var who := ""
	if outcome in ["heroi", "rival"]:
		who = other.who if outcome == "heroi" else foe.who
		await _close_fight()
	else:
		fighting = false  # pulou: resultado por dados
	await _dark(1.0)
	Tourney.final_result(who)
	board.bar(false)
	_clear_ring()
	seat.queue_free()
	seat = null
	game.rig.cam.make_current()
	game.controls.visible = true


# ------------------------------------------------------------------ cerimonia

func _ceremony() -> void:
	var ed := Tourney.ed
	var hero_won: bool = ed["champ"] == Rivals.HERO
	var p := game.player
	await _dark(1.0)
	_clear_ring()
	p.visible = true
	p.collision_layer = 1
	p.revive_quiet()
	yard.level(2)
	game.controls.visible = false
	seat = Camera3D.new()
	seat.fov = 44.0
	game.add_child(seat)
	yard.aim_ceremony(seat)
	seat.make_current()
	if ed["state"] == "encerrada" and (Tourney.place() > 0 or hero_won or int(ed["fee"]) > 0 or kind == "oficial"):
		var at := yard.hero_spot()
		_put(p, _floor(Vector2(at.x, at.z)), yard.hero_yaw())
	else:
		p.visible = false
	p.set_physics_process(false)
	p.samurai.play("Idle", 0.0)
	await _dark(0.0)
	yard.seat_plate(ed["champ"], bool((Tourney.past[0] as Dictionary)["defended"]))
	if crowd:
		crowd.react("campeao" if not (Tourney.past[0] as Dictionary)["defended"] else "titulo")
	if hero_won:
		p.samurai.play("Saudacao", 0.2)
	if kind == "oficial" and not Tourney.hand_kit(before["ammo"]).is_empty():
		base["ammo"] = (before["ammo"] as Dictionary).duplicate()
		commit()
	board.end_page(kind == "oficial")
	while true:
		var c: String = await board.answer()
		if c in ["equipar", "guardar", "deixar"]:
			_hand_over(c)
			board.end_page(true, true)
		elif c == "chave":
			board.bracket_page()
		elif c == "voltar":
			board.end_page(kind == "oficial", true)
		else:
			break


## Entrega o premio inedito (a gravacao vem antes de qualquer outra tela).
func _hand_over(how: String) -> void:
	if Tourney.pending.is_empty() or how == "deixar":
		return
	var id: String = Tourney.pending[0]
	if Tourney.claim(id, how == "equipar"):
		if how == "equipar" and Arms.ITEMS.has(id):
			before["arm"] = id
			before["blade"] = id
			base["blade"] = id
			base["wielded"] = id if "espada" in Styles.learned else base["wielded"]
			if not "espada" in Styles.learned:
				before["arm"] = Arms.HANDS
		commit()
		Look.dress_hero(game.player)
		game.sound.sfx.ui("ui_equip")


# ------------------------------------------------------------------ pausa e Android

func _pause() -> void:
	if not running() or busy and not fighting or board.page != "":
		return
	get_tree().paused = true
	board.pause_page(kind)
	while true:
		var c: String = await board.answer()
		match c:
			"continuar", "nao":
				board.close()
				get_tree().paused = false
				return
			"chave":
				board.bracket_page()
			"voltar":
				board.pause_page(kind)
			"desistir":
				if kind != "oficial" or other:
					c = "sim"
				else:
					board.ask_page("Desistir do torneio?", "A vaga desta edição é consumida. Você recebe o prêmio da colocação que já conquistou: %d moedas." % Tourney.purse(Tourney.place()), "Desistir")
		if c == "sim":
			board.close()
			get_tree().paused = false
			if other:
				skip = true
			else:
				fighting = false
				outcome = "sair"
			return


## Voltar, sair do aplicativo ou perder o foco nunca e desistir: so pausa.
func _notification(what: int) -> void:
	if not is_node_ready() or kind == "":
		return
	if what == NOTIFICATION_WM_GO_BACK_REQUEST:
		if board.page == "chave" or board.page == "pergunta":
			board.chosen.emit("voltar" if board.page == "chave" else "nao")
		elif board.page == "pausa":
			board.chosen.emit("continuar")
		else:
			_pause()
	elif what in [NOTIFICATION_APPLICATION_PAUSED, NOTIFICATION_WM_WINDOW_FOCUS_OUT] and fighting and OS.has_feature("mobile"):
		_pause()
