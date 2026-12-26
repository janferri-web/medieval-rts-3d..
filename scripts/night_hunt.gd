class_name NightHunt
extends Node
## Missao 1, A Segunda Noite: a emboscada na praca, a cacada pelas ruas, o
## capitao e o interrogatorio. Tambem cuida das camas da vila.
## Onde a historia esta fica em Story; aqui so o que esta em cena.

const SQUARE := Vector2(0, -36)  # fonte da praca
const SQUARE_R := 17.0
const BELL := Vector3(0, 17.5, -11)  # torre do portao
const BELL_AFTER := 45.0  # segundos longe da praca ate o sino tocar
const LOST_FAR := 48.0  # largou a briga
const LOST_TIME := 25.0
const COINS := 150
const HUSH := 0.3  # quanto sobra das luzes da rua

## Beirais de onde eles saltam: a sola fica rente a telha desenhada.
const PERCHES := [Vector3(-8.6, 12.6, -33.0), Vector3(14.4, 13.4, -34.2), Vector3(-12.0, 14.9, -47.6), Vector3(31.5, 18.1, -29.0)]
const HOUSE_8 := Vector3(-9.3, 12.92, -33.4)
const HOUSE_7 := Vector3(-22.6, 12.35, -32.6)
## Por onde ele foge, depois dos telhados: rua do poente, beco, cais e mercado.
const WAY := [Vector2(-28.6, -20), Vector2(-28, -14), Vector2(-26.2, -7), Vector2(-20, -4.4), Vector2(-10, -4.4), Vector2(10, -4.4),
	Vector2(20, -4.2), Vector2(30, -4.2), Vector2(50.5, -4.6), Vector2(52, -14), Vector2(52, -23.6), Vector2(40, -24.8), Vector2(28, -24.8)]

const TALK := [
	["heroi", "Onde está meu irmão?", "m1_01"],
	["capitao", "Nunca me deixaram passar do pasto.", "m1_02"],
	["heroi", "Quem ia receber a notícia da minha morte?", "m1_03"],
	["capitao", "Um homem de lenço cor de vinho. Acima da aldeia, à esquerda do carvalho grande. Ele espera dois assobios.", "m1_04"],
	["heroi", "O que eu digo quando ele perguntar por vocês?", "m1_05"],
	["capitao", "Que a praça ficou em silêncio.", "m1_06"],
]

static var rehearsal := false  # "Testar" do menu: ja comeca na praca, na segunda noite

var game: Game
var nav: ValleyNav
var t := 0.0  # desde que o mapa abriu
var phase_t := 0.0
var away := 0.0
var tolled := false
var lost := 0.0
var reached := Story.LIVRE  # ate onde ja chegou: nao repete o que venceu
var retry_at := Vector3.ZERO
var wave: Array[Enemy] = []
var sent := 0  # quantos ja saltaram na praca
var next_t := 0.0
var runner: Fugitive
var guards := 0  # quem barra o caminho na cacada
var captain: Enemy
var arriving := 0.0
var talking := false
var restarting := false  # caiu: a cena foi limpa e ainda nao recomecou
var sleeping := false
var told_bed := false


## Corpos, roupas e animacoes da missao: vem da memoria do celular aos poucos,
## antes da noite, para o primeiro salto nao engasgar.
const HEAVY := ["res://assets/characters/enemies/shinobi/shinobi.glb", "res://assets/characters/enemies/ronin/ronin.glb",
	"res://assets/animations/enemy_shinobi.res", "res://assets/animations/enemy_ronin.res",
	"res://assets/missoes/assassino_cor.jpg", "res://assets/missoes/capitao_cor.jpg",
	"res://assets/missoes/katana_serpente_cor.jpg", "res://assets/missoes/katana_serpente_brilho.jpg"]
var asked := false
var kept: Array[Resource] = []


func _get_ready() -> void:
	if not asked:
		asked = true
		for f: String in HEAVY:
			ResourceLoader.load_threaded_request(f)
	elif kept.size() < HEAVY.size() and ResourceLoader.load_threaded_get_status(HEAVY[kept.size()]) == ResourceLoader.THREAD_LOAD_LOADED:
		kept.append(ResourceLoader.load_threaded_get(HEAVY[kept.size()]))


func _ready() -> void:
	name = "Missao"
	nav = game.encounters.nav
	if Story.fighting():
		Story.phase = Story.LIVRE
	if rehearsal:
		rehearsal = false
		var at := _ground(Vector2(0, -27))
		game.player.global_position = at
		game.player.facing = PI
		game.rig.yaw = 0.0
		game.rig.follow = at
		game.safe_pos = at
	if Story.phase == Story.RENDIDO:
		_captive_again()


func _ground(q: Vector2) -> Vector3:
	var c := nav.nearest(Vector3(q.x, 0, q.y))
	return Vector3(c.x, game.valley.ground(c.x, c.y) + 0.06, c.y)


func _flat(p: Vector3) -> Vector2:
	return Vector2(p.x, p.z)


# ------------------------------------------------------------------ passo a passo

func _process(delta: float) -> void:
	t += delta
	phase_t += delta
	game.near_act = Callable()
	var p := game.player
	if talking or sleeping or game.leaving or restarting:
		return
	match Story.phase:
		Story.CERCO:
			_siege_step()
		Story.CACA:
			_hunt_step()
		Story.CAPITAO:
			_captain_step(delta)
		Story.RENDIDO:
			if is_instance_valid(captain) and p.state == Player.State.MOVE and captain.global_position.distance_to(p.global_position) < 2.7:
				game.near_act = interrogate
		_:
			_wait_step(delta)
	if Story.fighting():
		_lost_step(delta)
	elif not game.near_act.is_valid():
		_bed_step()


## Livre: espera a noite certa e o samurai a pe na praca.
func _wait_step(delta: float) -> void:
	if Story.phase == Story.LIVRE and Story.nights + (1 if Game.hour > 17.0 else 0) >= 2:
		_get_ready()
	if not Story.due():
		away = 0.0
		tolled = false
		return
	var p := game.player
	if t < 3.0 or p.is_dead() or not p.controls_free() or game.training.running():
		return
	var h := Game.hour
	if h < 19.5 and h > Story.DAWN:
		return
	if game.room == "" and p.state == Player.State.MOVE and _flat(p.global_position).distance_to(SQUARE) < SQUARE_R \
			and absf(p.global_position.y - game.valley.ground(p.global_position.x, p.global_position.z)) < 1.5:
		begin()
		return
	away += delta
	if away > BELL_AFTER and not tolled:
		toll()


## O sino chama quem esta longe da praca.
func toll() -> void:
	tolled = true
	game.sound.sfx.at("church", BELL)
	game.sound.sfx.ui("gong", -8.0)
	game._center("O sino da praça está tocando", 4.0)


func begin() -> void:
	tolled = true
	game.help_time = 0.01  # nada escrito na tela durante a luta
	_lights(HUSH)
	match reached:
		Story.CAPITAO:
			_start_captain()
		Story.CACA:
			_start_hunt()
		_:
			_start_siege()


func _enter(ph: String) -> void:
	Story.phase = ph
	reached = ph
	phase_t = 0.0
	lost = 0.0
	retry_at = _ground(_flat(game.player.global_position))


func _lights(goal: float) -> void:
	var c := (game.valley as Abrigo).cycle
	create_tween().tween_property(c, "hush", goal, 1.2)


# ------------------------------------------------------------------ inimigos

func _foe(style: String, at: Vector3) -> Enemy:
	var e := game.spawn_enemy(style, at)
	e.guard_post(nav, "missao", e.facing, {})
	e.keep_fighting = true
	e.wake()
	e.leapt.connect(func(x: Enemy): game.sound.sfx.at("cloth", x.global_position, 6.0, 0.8))
	return e


func _alive(e: Variant) -> bool:
	return is_instance_valid(e) and not (e as Enemy).is_dead()


## Chao aberto a uma distancia do samurai, a vista dele, do lado pedido.
func _spot(far: float, side: Vector3) -> Vector3:
	var p := game.player.global_position
	side.y = 0.0
	var a := side.normalized() if side.length() > 0.1 else game.player.global_basis.z
	for shrink: float in [1.0, 0.7, 0.5]:
		for k: float in [0.0, 0.5, -0.5, 1.0, -1.0, 1.6, -1.6, 2.4, -2.4, PI]:
			var q := p + a.rotated(Vector3.UP, k) * far * shrink
			var gy := game.valley.ground(q.x, q.z)
			if nav.is_open(q) and nav.clear(p, q) and absf(gy - p.y) < 2.5 and game.valley.room_at(Vector3(q.x, gy, q.z)) == "":
				return Vector3(q.x, gy + 0.05, q.z)
	return _ground(_flat(p))


## Telhado mais perto do ponto onde vai cair.
func _perch(near: Vector3) -> Vector3:
	var best: Vector3 = PERCHES[0]
	for q: Vector3 in PERCHES:
		if q.distance_to(near) < best.distance_to(near):
			best = q
	return best


func _drop_in(style: String, side: Vector3, far: float) -> Enemy:
	var to := _spot(far, side)
	var from := _perch(to)
	if from.distance_to(to) > 26.0:  # longe da praca nao ha telhado medido: vem do alto
		from = to + (to - game.player.global_position).normalized() * 5.0 + Vector3.UP * 6.5
	var e := _foe(style, from)
	e.home = to
	e.leap(to, 1.2)
	return e


## Crava uma kunai no chao, ao lado dele: so aviso.
func _warning_knife() -> void:
	var p := game.player
	var side := p.global_basis.x * 1.0 + p.global_basis.z * 1.3
	var at := p.global_position + side
	at.y = game.valley.ground(at.x, at.z)
	var from := _perch(at) + Vector3.UP * 1.5
	if from.distance_to(at) > 30.0:
		from = at + side.normalized() * 8.0 + Vector3.UP * 7.0
	var v := (at - from).normalized() * 30.0
	Thrown.launch(game, "kunai_classica", Transform3D(Basis.IDENTITY, from), v, [])
	game.sound.sfx.at("kunai", at, 6.0)


# ------------------------------------------------------------------ 1. a praca

func _start_siege() -> void:
	_enter(Story.CERCO)
	wave.clear()
	sent = 0
	next_t = 1.1
	_warning_knife()


func _siege_step() -> void:
	if phase_t < next_t or game.player.is_dead():
		return
	var left := wave.filter(_alive).size()
	var ahead := -game.rig.cam.global_basis.z  # os dois primeiros, a vista dele
	if sent < 2:
		wave.append(_drop_in("assassino", ahead.rotated(Vector3.UP, 0.7 if sent == 0 else -0.8), 6.0))
		sent += 1
		next_t = phase_t + 0.9
	elif sent == 2 and (left <= 1 or phase_t > 28.0):
		wave.append(_drop_in("duas_laminas", ahead, 7.0))
		sent += 1
		next_t = phase_t + 2.0
	elif sent == 3 and left == 0:
		next_t = phase_t + 1.6
		_start_hunt()


# ------------------------------------------------------------------ 2. a cacada

func _start_hunt() -> void:
	_enter(Story.CACA)
	guards = 0
	wave.clear()
	runner = _foe("fugitivo", HOUSE_8) as Fugitive
	runner.home = _ground(WAY[WAY.size() - 1])
	runner.route = [["telhado", HOUSE_8, 3.4], ["telhado", HOUSE_7, 2.6], ["salto", _ground(Vector2(-31, -27.3))]]
	for q: Vector2 in WAY:
		runner.route.append(["corre", _ground(q)])
	runner.toss_cd = 0.9
	runner.threw.connect(func(at: Vector3): game.sound.sfx.at("kunai", at, 2.0))
	runner.died.connect(func(e: Enemy):
		CoinDrop.spawn(game, e.global_position + Vector3.UP * 0.9, 45, game.player).taken.connect(func(_n): game.show_coins()))
	runner.start_leg()
	runner.perched = true
	runner.samurai.play("Crouch_Idle", 0.0)
	_glimpse(runner, 1.7)


## Um olhar rapido para quem chegou, sem texto.
func _glimpse(e: Enemy, seconds: float) -> void:
	if game.player.is_dead():
		return
	talking = true
	Talk.play(game, {"ele": ["", e.samurai]}, [["ele", "", "", seconds]], func(): talking = false)


func _hunt_step() -> void:
	if not _alive(runner):
		_start_captain()
		return
	var q := _flat(game.player.global_position)
	if guards == 0 and q.distance_to(Vector2(-28.4, -19.0)) < 6.0:
		guards = 1
		wave.append(_drop_in("duas_laminas", Vector3(0.1, 0, 1), 6.0))
	elif guards == 1 and q.y > -9.0 and q.x > 4.0 and q.x < 40.0:
		guards = 2
		wave.append(_drop_in("assassino", Vector3(1, 0, 0), 7.0))
	if runner.done and runner.global_position.distance_to(game.player.global_position) < 14.0:
		_start_captain()


# ------------------------------------------------------------------ 3. o capitao

func _start_captain() -> void:
	_enter(Story.CAPITAO)
	captain = null
	arriving = 1.8


func _captain_step(delta: float) -> void:
	if captain == null:
		arriving -= delta
		if arriving > 0.0 or game.player.is_dead() or not game.player.is_on_floor():
			return
		captain = _drop_in("capitao", -game.rig.cam.global_basis.z, 7.5)
		captain.yielded.connect(_on_yield)
		captain.leapt.connect(func(e: Enemy): _glimpse(e, 1.9), CONNECT_ONE_SHOT)


func _on_yield(e: Enemy) -> void:
	Story.phase = Story.RENDIDO
	reached = Story.RENDIDO
	Story.captive = [e.global_position.x, e.global_position.y, e.global_position.z, e.facing]
	game.targets.erase(e)
	game.controls.queue_redraw()
	game.sound.sfx.at("kunai", e.global_position, 4.0, 0.6)  # a espada cai no chao
	_lay_sword(e)
	_scatter(e)
	_lights(1.0)
	await get_tree().create_timer(1.6, false).timeout
	if Story.phase == Story.RENDIDO:
		game.help.text = "Chegue perto e toque na mão para interrogar"
		game.help_time = 5.0


## A katana dele fica no chao, ao lado do joelho.
func _lay_sword(e: Enemy) -> void:
	var k := Armory.model(Arms.SERPENT)
	k.name = "Largada"
	e.add_child(k)
	k.top_level = true
	var dir := e.forward().rotated(Vector3.UP, 0.5)
	var a := e.global_position + e.forward().cross(Vector3.UP) * 0.75 + e.forward() * 0.2
	var b := a + dir * 0.75
	a.y = game.valley.ground(a.x, a.z) + 0.07  # deitada na ladeira, sem afundar
	b.y = game.valley.ground(b.x, b.z) + 0.07
	var y := (b - a).normalized()
	var x := y.cross(Vector3.UP).normalized()
	k.global_transform = Transform3D(Basis(x, y, x.cross(y)), a)


## Os que sobraram somem pelos telhados.
func _scatter(except: Enemy) -> void:
	for o: Enemy in game.enemies.duplicate():
		if o == except or not _alive(o) or o.group_id != "missao":
			continue
		game.targets.erase(o)
		o.leapt.connect(func(x: Enemy): x.queue_free())
		o.leap(o.global_position + (o.global_position - game.player.global_position).normalized() * 6.0 + Vector3.UP * 9.0, 1.0)


## Jogo carregado (ou morte) com ele ja rendido: esta la, de joelhos.
func _captive_again() -> void:
	reached = Story.RENDIDO
	var c := Story.captive
	captain = game.spawn_enemy("capitao", Vector3(c[0], c[1], c[2]))
	captain.guard_post(nav, "missao", c[3], {})
	captain.hp = captain.max_hp * float(captain.data["spare"])
	captain.surrender()
	captain.samurai.anim.advance(0.5)
	game.targets.erase(captain)
	_lay_sword(captain)


# ------------------------------------------------------------------ 4. o interrogatorio

func interrogate() -> void:
	if talking or not _alive(captain):
		return
	for e: Enemy in game.enemies:
		if e != captain and _alive(e) and e.is_fighting():
			return
	talking = true
	game.near_act = Callable()
	var p := game.player
	var to := captain.global_position - p.global_position
	to.y = 0.0
	if to.length() < 1.3:  # abre espaco para os dois rostos
		var back := _spot(1.7, captain.forward())
		if back.distance_to(captain.global_position) < 3.0:
			p.global_position = back
			to = captain.global_position - back
	p.velocity = Vector3.ZERO
	p.facing = atan2(to.x, to.z)
	p.samurai.rotation.y = p.facing
	captain.facing = p.facing + PI
	captain.samurai.rotation.y = captain.facing
	Talk.play(game, {"heroi": ["Você", p.samurai], "capitao": ["Capitão", captain.samurai]}, TALK, _learned)


## O mesmo para quem ouviu tudo e para quem pulou.
func _learned() -> void:
	Story.phase = Story.VIGIA
	Story.captive = []
	reward()
	var tw := create_tween()
	tw.tween_property(game.black, "color:a", 1.0, 0.5)
	await tw.finished
	if is_instance_valid(captain):
		game.enemies.erase(captain)
		captain.queue_free()
	captain = null
	_lights(1.0)
	await get_tree().create_timer(0.5, false).timeout
	var s := Spoils.show_all(game, "A praça ficou em silêncio", [
		[Arms.SERPENT, Arms.ITEMS[Arms.SERPENT]["name"], "Apare um golpe e responda: o contra-ataque varre todos em volta."],
		[Materials.MASK, Materials.ITEMS[Materials.MASK]["name"], "Troféu da noite em que o capitão caiu. Mais %d moedas." % COINS],
	], "A guarda levou o capitão. O ferreiro quer falar com quem defendeu a praça.")
	game.black.color.a = 0.0
	await s.closed
	talking = false
	game.sound.sfx.ui("moeda")
	game.help.text = "Novo objetivo no Inventário, em Missões:\n" + Story.page()[1]
	game.help_time = 8.0


## So uma vez: a fase muda antes, e ela nao volta.
func reward() -> void:
	Arms.give(Arms.SERPENT)
	Materials.have[Materials.MASK] = 1
	Purse.coins += COINS


# ------------------------------------------------------------------ morte e desistencia

func retry_pos() -> Vector3:
	return retry_at


## Depois de cair: o mesmo trecho comeca de novo (os inimigos ja sairam de cena).
func retry() -> void:
	wave.clear()
	runner = null
	captain = null
	if Story.phase == Story.RENDIDO:
		_captive_again()
		return
	if not Story.fighting():
		return
	var ph := Story.phase
	restarting = true
	await get_tree().create_timer(1.2, false).timeout
	restarting = false
	if Story.phase != ph:
		return
	match ph:
		Story.CERCO:
			_start_siege()
		Story.CACA:
			_start_hunt()
		Story.CAPITAO:
			_start_captain()


## Foi embora no meio: eles somem, e a praca continua esperando por ele.
func _lost_step(delta: float) -> void:
	if game.player.is_dead() or game.respawn_time > 0.0:
		return
	var near := captain == null and Story.phase == Story.CAPITAO
	for e: Enemy in game.enemies:
		if _alive(e) and e.global_position.distance_to(game.player.global_position) < LOST_FAR:
			near = true
	if Story.phase == Story.CERCO and wave.filter(_alive).is_empty():
		near = true
	lost = 0.0 if near else lost + delta
	if lost < LOST_TIME:
		return
	for e: Enemy in game.enemies.duplicate():
		if is_instance_valid(e) and e.group_id == "missao":
			game.targets.erase(e)
			game.enemies.erase(e)
			e.queue_free()
	Story.phase = Story.LIVRE
	captain = null
	runner = null
	wave.clear()
	away = 0.0
	tolled = false
	_lights(1.0)


# ------------------------------------------------------------------ camas

func _bed_step() -> void:
	var p := game.player
	if p.state != Player.State.MOVE or not p.is_on_floor():
		return
	for b in game.valley.beds:
		var d := p.global_position - b
		if absf(d.y) < 1.0 and Vector2(d.x, d.z).length() < 1.7:
			game.near_act = sleep
			if not told_bed:
				told_bed = true
				game.help.text = "Toque na mão para dormir: recupera a vida e passa o tempo"
				game.help_time = 5.0
			return


## De dia acorda ao anoitecer; de noite, de manha. O sino acorda quem dorme na
## noite do ataque.
func sleep() -> void:
	if sleeping or game.save_block() != "":
		return
	sleeping = true
	game.near_act = Callable()
	get_tree().paused = true
	var tw := create_tween().set_pause_mode(Tween.TWEEN_PAUSE_PROCESS)
	tw.tween_property(game.black, "color:a", 1.0, 0.7)
	await tw.finished
	var alarm := Story.due()
	if not alarm:
		Game.pass_time(6.5 if Story.is_night(Game.hour) else 20.5)  # dormir vira o dia
		Story.tick(Game.hour)
		alarm = Story.due()
	game.player.cure()
	game.player._set_hp(Player.MAX_HP)
	(game.valley as Abrigo).cycle.apply()
	get_tree().paused = false
	await get_tree().create_timer(0.6, false).timeout
	create_tween().tween_property(game.black, "color:a", 0.0, 1.0)
	sleeping = false
	if alarm:
		toll()
