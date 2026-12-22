class_name SoundDirector
extends Node3D
## Escolhe o que se ouve em cada momento: fundo de cada lugar, tensao com
## inimigo perto, luta, chefe, entrada em lugares, golpes e passos.
## So escuta o jogo (sinais e estados); nao muda nada nele.
## Gravacoes livres (CC0): assets/audio/CREDITOS.md

const LOOPS := "res://assets/audio/loops/"
const CFG := "user://som.cfg"
## camada -> [canal, volume cheio em dB, segundos para entrar, segundos para sair]
const LAYERS := {
	"vento": ["Ambiente", 0.0, 3.0, 4.0],
	"noite": ["Ambiente", -2.0, 4.0, 4.0],
	"musica_ruinas": ["Musica", -2.0, 5.0, 4.0],
	"musica_nevoa": ["Musica", -2.0, 5.0, 4.0],
	"musica_abismo": ["Musica", -2.0, 5.0, 4.0],
	"tensao": ["Musica", 1.0, 1.5, 3.0],
	"batalha": ["Musica", -4.0, 0.7, 3.5],
	"general": ["Musica", -2.0, 0.5, 4.0],
	"chefe": ["Musica", -2.0, 0.6, 5.0],
	"coracao": ["Efeitos", 2.0, 0.6, 1.0],
}
## lugar -> musica, forca do vento, forca dos bichos, sons soltos em volta
const PLACES := {
	"estrada": {"music": "musica_ruinas", "wind": 0.6, "night": 0.15, "far": ["corvo", "corvo", "flauta"]},
	"pasto": {"music": "musica_ruinas", "wind": 0.9, "night": 0.2, "far": ["corvo", "rangido"]},
	"aldeia": {"music": "musica_ruinas", "wind": 0.5, "night": 0.1, "far": ["rangido", "corvo", "sopro"], "enter": "corvo"},
	"lago": {"music": "musica_nevoa", "wind": 0.35, "night": 0.8, "far": ["coruja", "flauta"], "enter": "flauta"},
	"bosque": {"music": "musica_nevoa", "wind": 0.45, "night": 0.7, "far": ["coruja", "rangido", "sopro"], "enter": "coruja"},
	"capela": {"music": "musica_nevoa", "wind": 0.4, "night": 0.3, "far": ["rangido", "sopro"], "enter": "gongo"},
	"ponte": {"music": "musica_abismo", "wind": 1.0, "night": 0.0, "far": ["rangido"], "enter": "rangido"},
	"subida": {"music": "musica_abismo", "wind": 0.9, "night": 0.0, "far": ["corvo", "sopro"]},
	"castelo": {"music": "musica_abismo", "wind": 0.7, "night": 0.0, "far": ["corvo", "rangido"], "enter": "gongo"},
	"dojo": {"music": "", "wind": 0.35, "night": 0.0, "far": []},
}
const HEARTBEAT := 0.3  # parte da vida em que o coracao aparece
const STEP_FAR := 15.0
const FEET := ["LeftFoot", "RightFoot"]

static var master := {"Musica": 0.8, "Efeitos": 1.0}  # volumes escolhidos (0 a 1)
static var _loaded := false

var game: Game
var sfx: Sfx
var player: Player
var layers := {}  # nome -> AudioStreamPlayer
var level := {}  # nome -> volume atual 0..1
var want := {}  # nome -> volume desejado 0..1
var place := ""
var lament: AudioStreamPlayer3D  # canto da Dama, no lugar onde ela esta
var lament_k := 0.0
var fires: Array[AudioStreamPlayer3D] = []  # crepitar nas duas tochas mais perto
var fire_spot := [-1, -1]
var walkers := {}  # personagem (id) -> estado dos pes
var foes := {}  # inimigo (id) -> {state, cut, groan}
var last_state := -1
var was_cutting := false
var had_sword := true
var far_t := 12.0
var fight_hold := 0.0
var hush := 0.0  # segundos de silencio na musica (antes e depois de sustos)
var tick := 0.0
var steps := {}  # superficie -> passos dados (para testes)


static func setup_buses() -> void:
	for b: String in ["Musica", "Ambiente", "Efeitos"]:
		if AudioServer.get_bus_index(b) < 0:
			AudioServer.add_bus()
			AudioServer.set_bus_name(AudioServer.bus_count - 1, b)
	if AudioServer.get_bus_effect_count(0) == 0:
		AudioServer.add_bus_effect(0, AudioEffectHardLimiter.new())  # muitos golpes juntos nao estouram
	if not _loaded:
		_loaded = true
		var c := ConfigFile.new()
		if c.load(CFG) == OK:
			for k: String in master:
				master[k] = clampf(float(c.get_value("som", k, master[k])), 0.0, 1.0)
	apply_volume()


static func apply_volume() -> void:
	for b: String in ["Musica", "Ambiente", "Efeitos"]:
		var v: float = master["Musica" if b == "Ambiente" else b]
		var i := AudioServer.get_bus_index(b)
		AudioServer.set_bus_mute(i, v < 0.01)
		AudioServer.set_bus_volume_db(i, linear_to_db(maxf(v, 0.01)))


static func save_volume() -> void:
	var c := ConfigFile.new()
	for k: String in master:
		c.set_value("som", k, master[k])
	c.save(CFG)


func _ready() -> void:
	setup_buses()
	player = game.player
	sfx = Sfx.new()
	add_child(sfx)
	for id: String in LAYERS:
		var a := AudioStreamPlayer.new()
		a.stream = _loop(id)
		a.bus = LAYERS[id][0]
		a.volume_db = -80.0
		a.process_mode = Node.PROCESS_MODE_ALWAYS
		add_child(a)
		layers[id] = a
		level[id] = 0.0
		want[id] = 0.0
	player.attack_landed.connect(_on_landed)
	player.attack_blocked.connect(func(t): sfx.at("espada_choque", _chest(t)))
	player.hurt.connect(_on_player_hurt)
	player.died.connect(_on_player_died)
	player.slam.connect(func(p): _boom(p))
	player.cyclone_cast.connect(func(_c): sfx.at("magia", player.global_position, 2.0, 0.7))
	game.child_entered_tree.connect(_on_child)
	if game.valley:
		_water_at(Vector3(0, Valley.GORGE_WATER + 2.0, Valley.GORGE_Z), 9.0)
		_water_at(Valley.LAKE, 5.0)
		for i in 2:
			var f := AudioStreamPlayer3D.new()
			f.stream = _loop("fogo")
			f.bus = "Ambiente"
			f.unit_size = 3.0
			f.max_distance = 18.0
			add_child(f)
			fires.append(f)
		var en := game.encounters
		en.gate_moved.connect(_on_gate)
		en.boss_fell.connect(_on_boss_fell)
		en.checkpoint_reached.connect(func(): sfx.ui("gongo", -4.0, 0.8))
		en.group_cleared.connect(func(_id): sfx.ui("flauta"))
		lament = AudioStreamPlayer3D.new()
		lament.stream = _loop("dama_canto")
		lament.bus = "Efeitos"
		lament.unit_size = 22.0
		lament.max_distance = 110.0
		lament.volume_db = -80.0
		add_child(lament)
	for e in game.enemies:
		_watch(e)


static func _loop(id: String) -> AudioStream:
	var s: AudioStreamOggVorbis = load(LOOPS + id + ".ogg")
	s.loop = true
	return s


func _water_at(p: Vector3, size: float) -> void:
	var a := AudioStreamPlayer3D.new()
	a.stream = _loop("rio")
	a.bus = "Ambiente"
	a.unit_size = size
	a.max_distance = 70.0
	a.position = p
	a.autoplay = true
	add_child(a)


# ------------------------------------------------------------------ mistura

func _process(delta: float) -> void:
	tick -= delta
	fight_hold -= delta
	hush -= delta
	if tick <= 0.0:
		tick = 0.15
		_mood()
		_fires()
	_mix(delta)
	_lament(delta)
	_player_step()
	_enemy_step(delta)
	_far_sounds(delta)


## Que camadas devem soar agora.
func _mood() -> void:
	for id in want:
		want[id] = 0.0
	var p := player.global_position
	var now := place_at(p)
	if now != place:
		var first := place == ""
		place = now
		var hello: String = PLACES[place].get("enter", "")
		if hello != "" and not first and not _fighting():
			sfx.ui(hello, -3.0)
	var info: Dictionary = PLACES[place]
	want["vento"] = info["wind"]
	want["noite"] = info["night"]
	want["coracao"] = 1.0 if not player.is_dead() and player.hp < Player.MAX_HP * HEARTBEAT else 0.0
	if player.is_dead():
		return
	var boss := ""
	var near := INF
	var lurking := INF
	var fight := false
	for e: Enemy in _alive():
		var d := e.global_position.distance_to(p)
		if e.is_fighting() and d < 40.0:
			fight = true
			if e.data.get("boss", false):
				boss = "general" if e.style == "general" else "chefe"
		elif e.ambush:
			lurking = minf(lurking, d)
		else:
			near = minf(near, d)
	if fight:
		fight_hold = 2.5  # nao corta a musica entre um inimigo e outro
	if boss != "":
		want[boss] = 1.0
	elif fight_hold > 0.0:
		want["batalha"] = 1.0
	elif hush <= 0.0:
		if info["music"] != "":
			want[info["music"]] = 1.0
		# inimigo por perto: a musica recua e a tensao cresce
		var t := clampf((26.0 - near) / 14.0, 0.0, 1.0)
		want["tensao"] = t
		if info["music"] != "":
			want[info["music"]] = 1.0 - 0.5 * t
		# emboscada: tudo se cala, ate os bichos
		if lurking < 24.0:
			for id: String in ["musica_ruinas", "musica_nevoa", "musica_abismo", "tensao", "noite"]:
				want[id] = 0.0
			want["vento"] = 0.2


func _fires() -> void:
	if fires.is_empty():
		return
	var t := game.valley.torches
	var near := t.nearest(player.global_position, 2, 18.0)
	for i in 2:
		if fire_spot[i] in near:
			near.erase(fire_spot[i])
		else:
			fire_spot[i] = -1
	for i in 2:
		if fire_spot[i] < 0:
			if near.is_empty():
				fires[i].stop()
			else:
				fire_spot[i] = near.pop_front()
				fires[i].position = t.spots[fire_spot[i]]
				fires[i].play(randf() * 20.0)


func _mix(delta: float) -> void:
	for id: String in layers:
		var a: AudioStreamPlayer = layers[id]
		var d: Array = LAYERS[id]
		var v: float = level[id]
		var goal: float = want[id]
		v = move_toward(v, goal, delta / float(d[2] if goal > v else d[3]))
		level[id] = v
		if v > 0.001:
			a.volume_db = float(d[1]) + linear_to_db(v)
			if not a.playing:
				# musica de luta comeca do inicio; o fundo, de um ponto qualquer
				a.play(0.0 if id in ["batalha", "general", "chefe", "coracao"] else randf() * a.stream.get_length() * 0.8)
		elif a.playing:
			a.stop()


func _fighting() -> bool:
	return fight_hold > 0.0


func _alive() -> Array:
	return game.enemies.filter(func(e): return is_instance_valid(e) and not e.is_dead() and not e.asleep)


func place_at(p: Vector3) -> String:
	if game.valley == null:
		return "dojo"
	if p.z > 296.0:
		return "castelo"
	if p.z > 241.0:
		return "subida"
	if p.z > 211.0:
		return "ponte"
	if p.x < -38.0:
		return "lago"
	if p.x > 60.0 and p.z > 158.0:
		return "capela"
	if p.z > 134.0:
		return "bosque"
	if Vector2(p.x, p.z - 102.0).length() < 34.0:
		return "aldeia"
	if p.x > 20.0:
		return "pasto"
	return "estrada"


## O canto da Dama se ouve da subida em diante e para quando o portao fecha.
func _lament(delta: float) -> void:
	if lament == null:
		return
	var b := game.encounters.boss
	var sing := is_instance_valid(b) and not b.is_fighting() and player.global_position.z > 238.0 and not _fighting() and not player.is_dead()
	lament_k = move_toward(lament_k, 1.0 if sing else 0.0, delta / (4.0 if sing else 0.4))
	if lament_k > 0.001:
		if is_instance_valid(b):
			lament.global_position = b.global_position + Vector3.UP * 1.6
		lament.volume_db = 2.0 + linear_to_db(lament_k)
		if not lament.playing:
			lament.play()
	elif lament.playing:
		lament.stop()


## De vez em quando, algo ao longe.
func _far_sounds(delta: float) -> void:
	var list: Array = PLACES[place]["far"] if place != "" else []
	if list.is_empty() or _fighting() or player.is_dead():
		return
	far_t -= delta
	if far_t > 0.0:
		return
	far_t = randf_range(16.0, 38.0)
	var id: String = list.pick_random()
	if id == "flauta":
		sfx.ui(id, -5.0)
		return
	# de preferencia atras do jogador
	var ang := player.facing + PI + randf_range(-1.6, 1.6)
	sfx.at(id, player.global_position + Vector3(sin(ang), 0.3, cos(ang)) * randf_range(9.0, 17.0))


# ------------------------------------------------------------------ jogador

func _player_step() -> void:
	var p := player.global_position
	var s: int = player.state
	if s != last_state:
		match s:
			Player.State.DODGE, Player.State.SLIDE:
				sfx.at("roupa", p)
				sfx.at("cota", p, -4.0)
			Player.State.AIR:
				sfx.at("roupa", p, -3.0)
			Player.State.LAND:
				sfx.at("pouso", p)
			Player.State.BLOCK:
				sfx.at("metal", p + Vector3.UP, -6.0)
			Player.State.CHARGE:
				sfx.at("sopro", p, -6.0, 0.8)
			Player.State.PLUNGE:
				sfx.at("corte_ar", p, 2.0, 0.7)
		last_state = s
	var cutting := player.trail.emitting
	if cutting and not was_cutting:
		sfx.at("corte_ar", p + Vector3.UP * 1.2)
	was_cutting = cutting
	var sword := player.samurai.sword_in_hand
	if sword != had_sword:
		had_sword = sword
		sfx.at("saca" if sword else "guarda", p + Vector3.UP)
	if s in [Player.State.MOVE, Player.State.BLOCK] and player.is_on_floor():
		_feet(player, player.samurai, 0.0)


func _on_landed(t: Node, power: float) -> void:
	var at := _chest(t)
	if not t is Enemy:
		sfx.at("madeira", at)
		return
	sfx.at("carne", at, clampf(power - 1.0, -1.0, 3.0))
	if power >= 1.5:
		sfx.at("impacto", at)


func _on_player_hurt(result: String) -> void:
	var at := player.global_position + Vector3.UP * 1.2
	match result:
		"hit", "down":
			sfx.at("carne", at)
			sfx.at("impacto", at, -2.0)
			if not player.is_dead():
				sfx.at("samurai_dor", at)
			if result == "down":
				_later(0.45, func(): sfx.at("tombo", player.global_position))
		"blocked":
			sfx.at("espada_choque", at)
		"parried":
			sfx.at("aparo", at)
			sfx.at("espada_choque", at, -2.0, 1.15)


func _on_player_died() -> void:
	sfx.at("samurai_morte", player.global_position + Vector3.UP)
	_later(0.7, func(): sfx.at("tombo", player.global_position))
	_later(1.1, func(): sfx.ui("gongo", 2.0, 0.6))
	fight_hold = 0.0
	hush = 5.0


## Projeteis e golpes a distancia entram na cena como filhos do jogo.
func _on_child(n: Node) -> void:
	if n is Enemy:
		_watch.call_deferred(n)
	elif n is Thrown:
		sfx.at("corte_ar", player.global_position + Vector3.UP * 1.3, -2.0, 1.4)
		n.blocked.connect(func(t): sfx.at("espada_choque", _chest(t), -2.0, 1.3))
		n.stuck.connect(func(where: String):
			if where != "inimigo" and is_instance_valid(n):
				sfx.at("madeira" if where == "parede" else "passo_terra", n.global_position, 0.0, 1.3))
	elif n is WindBlade or n is EnergyWave:
		sfx.at("magia", player.global_position + Vector3.UP, 0.0, 1.2)


# ------------------------------------------------------------------ inimigos

func _watch(e: Enemy) -> void:
	if not is_instance_valid(e) or foes.has(e.get_instance_id()):
		return
	var id := e.get_instance_id()
	foes[id] = {"state": e.state, "cut": -1, "groan": randf_range(2.0, 9.0)}
	e.tree_exited.connect(func():
		foes.erase(id)
		walkers.erase(id))
	e.damaged.connect(_on_foe_damaged)
	e.died.connect(_on_foe_died)
	e.woke.connect(_on_foe_woke)
	e.slammed.connect(_boom)
	e.enraged.connect(func(x):
		_voice(x, "morto_ataque", 4.0, 0.7)
		sfx.ui("gongo", 0.0, 0.7))
	e.healed.connect(func(x, _a): sfx.at("agua", _chest(x), -4.0))


## Voz de cada um: a Dama chora, o shinobi e quase humano, os grandes rosnam grave.
func _voice(e: Enemy, id: String, db := 0.0, pitch := 1.0) -> void:
	var at := _chest(e) + Vector3.UP * 0.4
	match e.style:
		"dama":
			sfx.at("dama_dor" if id != "morto_geme" else "sopro", at, db, 0.85 * pitch)
		"shinobi":
			sfx.at("samurai_dor" if id != "morto_geme" else "sopro", at, db - 4.0, 0.8 * pitch)
		_:
			sfx.at(id, at, db, pitch / clampf(float(e.data["scale"]), 0.9, 1.35))


func _on_foe_damaged(e: Enemy, _amount: float) -> void:
	if not e.hp <= 0.0 and randf() < 0.7:
		_voice(e, "morto_dor")


func _on_foe_died(e: Enemy) -> void:
	_voice(e, "morto_morte")
	var at := e.global_position
	_later(0.8, func(): sfx.at("tombo", at))


func _on_foe_woke(e: Enemy) -> void:
	if e.ambush:
		if sfx.clock - float(sfx.when.get("susto", -99.0)) > 20.0:
			sfx.ui("susto")
	elif not _fighting():
		sfx.at("espada_choque", _chest(e), -8.0, 0.7)
	_voice(e, "morto_ataque", 2.0)


func _enemy_step(delta: float) -> void:
	var p := player.global_position
	for e in game.enemies:
		if not is_instance_valid(e) or not foes.has(e.get_instance_id()) or e.asleep:
			continue
		var f: Dictionary = foes[e.get_instance_id()]
		var d: float = e.global_position.distance_to(p)
		if d > 40.0:
			continue
		if e.state != f["state"]:
			match e.state:
				Enemy.State.BLINK:
					sfx.at("sopro", _chest(e), 3.0, 1.2)
				Enemy.State.DODGE:
					sfx.at("roupa", _chest(e))
				Enemy.State.DOWN:
					var at: Vector3 = e.global_position
					_later(0.45, func(): sfx.at("tombo", at))
			f["state"] = e.state
		if e.state == Enemy.State.ATTACK:
			_cuts(e, f)
		else:
			f["cut"] = -1
			f["id"] = ""
		if e.is_dead():
			continue
		if d < STEP_FAR and e.state in [Enemy.State.IDLE, Enemy.State.CHASE] and e.is_on_floor():
			_feet(e, e.samurai, 1.0 if e.data["armor"] > 0.0 else 0.4)
		# gemidos de quem esta de guarda; na emboscada, silencio
		if not e.is_fighting() and not e.ambush and e.style != "dama" and d < 24.0:
			f["groan"] -= delta
			if f["groan"] <= 0.0:
				f["groan"] = randf_range(5.0, 13.0)
				_voice(e, "morto_geme")


## Um assobio de lamina em cada corte do golpe.
func _cuts(e: Enemy, f: Dictionary) -> void:
	var t := e.samurai.anim.current_animation_position
	if f.get("id", "") != e.attack_id:
		f["id"] = e.attack_id
		f["cut"] = -1
		if randf() < 0.6:
			_voice(e, "morto_ataque")
	for i in range(int(f["cut"]) + 1, e.windows.size()):
		if t >= e.windows[i][0] - 0.04:
			f["cut"] = i
			sfx.at("corte_ar", _chest(e), 0.0, 1.0 / float(e.data["scale"]) - (0.25 if e.data.get("heavy", false) else 0.0))


func _boom(p: Vector3) -> void:
	sfx.at("estrondo", p)
	sfx.at("impacto", p, 2.0, 0.7)


# ------------------------------------------------------------------ castelo

func _on_gate(closed: bool) -> void:
	sfx.at("portao", Vector3(0, 24, Encounters.GATE_Z))
	if closed:
		sfx.ui("susto")


func _on_boss_fell() -> void:
	fight_hold = 0.0
	hush = 7.0
	_later(2.5, func(): sfx.ui("flauta", 3.0))


# ------------------------------------------------------------------ passos

## Toca quando o pe do modelo encosta no chao: sempre certo com a animacao.
## (o tornozelo desce ate uns 6 cm mais alto correndo que andando: dai as folgas)
func _feet(who: CharacterBody3D, body: Samurai, armor: float) -> void:
	var id := who.get_instance_id()
	if not walkers.has(id):
		walkers[id] = {"bones": FEET.map(func(b): return body.skeleton.find_bone(b)), "low": [9.0, 9.0], "up": [false, false]}
	var w: Dictionary = walkers[id]
	var flat := Vector2(who.velocity.x, who.velocity.z).length()
	for i in 2:
		var y: float = body.to_local(body.skeleton.to_global(body.skeleton.get_bone_global_pose(w["bones"][i]).origin)).y
		w["low"][i] = minf(w["low"][i], y)
		var h: float = y - w["low"][i]
		if h > 0.15:
			w["up"][i] = true
		elif h < 0.09 and w["up"][i]:
			w["up"][i] = false
			if flat > 0.4:
				_step(who, flat, armor)


func _step(who: CharacterBody3D, spd: float, armor: float) -> void:
	var p := who.global_position
	var on := surface(p)
	steps[on] = int(steps.get(on, 0)) + 1
	var db := clampf((spd - 3.0) * 1.2, -4.0, 4.0)
	var big := 1.0
	if who is Enemy:
		big = 1.0 / float(who.data["scale"])
	sfx.at("passo_" + on, p, db, big)
	if armor > 0.0:
		sfx.at("armadura", p + Vector3.UP * 0.8, db + armor * 3.0, big)


func surface(p: Vector3) -> String:
	if game.valley == null:
		return "madeira"
	if absf(p.x) < 2.7 and absf(p.z - Valley.GORGE_Z) < 15.2 and p.y > 13.0:
		return "madeira"
	if p.x < -66.6 and absf(p.z - 108.0) < 1.4:
		return "madeira"
	if p.z > 299.0:
		return "pedra"
	if game.valley._path_dist(p.x, p.z) < 2.6 or Vector2(p.x, p.z - 102.0).length() < 14.0:
		return "terra"
	return "grama"


func _chest(n: Node) -> Vector3:
	return (n as Node3D).global_position + Vector3.UP * 1.2 if is_instance_valid(n) else player.global_position


func _later(sec: float, f: Callable) -> void:
	get_tree().create_timer(sec, false).timeout.connect(func():
		if is_inside_tree():
			f.call())
