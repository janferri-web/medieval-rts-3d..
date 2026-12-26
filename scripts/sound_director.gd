class_name SoundDirector
extends Node3D
## Escolhe o que se ouve em cada momento: fundo de cada lugar, suspeita com
## inimigo perto, luta, a Dama, golpes, vozes, passos e os momentos de terror.
## So escuta o jogo (sinais e estados); nao muda nada nele.
## Prioridade: morte > duelo com a Dama > luta > suspeita > passeio.
## Quando um detalhe inquietante pode tocar: sound_fear.gd.
## Autores e licencas: assets/audio/CREDITOS.md e assets/audio/cinerea.csv

const LOOPS := "res://assets/audio/loops/"
const CFG := "user://som.cfg"
## canal -> [para onde manda, volume do jogador que manda nele ("" = nenhum)]
## Cena leva o eco do lugar; Musica e Ambiente recuam quando ha um aviso.
const BUSES := {
	"Musica": ["Master", "Musica"], "MusicaFX": ["Master", "Efeitos"], "Ambiente": ["Master", "Ambiente"],
	"Voz": ["Master", "Vozes"], "Efeitos": ["Master", "Efeitos"], "Cena": ["Efeitos", ""],
	"Combate": ["Cena", ""], "Passos": ["Cena", ""], "Mundo": ["Cena", ""], "Sinal": ["Efeitos", ""], "UI": ["Efeitos", ""],
}
## camada -> [canal, volume cheio em dB, segundos para entrar, segundos para sair]
const LAYERS := {
	# musica de fundo: bem baixa, sai e entra devagar (arquivos em -20 LUFS)
	"mus_sopro": ["Musica", -10.5, 6.0, 4.0],
	"mus_selva": ["Musica", -10.5, 6.0, 4.0],
	"mus_casa": ["Musica", -10.5, 4.0, 4.0],
	"vento": ["Ambiente", -5.0, 3.0, 3.0],
	"pinheiros": ["Ambiente", -5.0, 3.0, 3.0],
	"noite": ["Ambiente", -7.0, 3.0, 3.0],
	"coracao": ["Sinal", -8.0, 0.4, 0.5],
}
const FROM_START := ["coracao"]  # o resto entra num ponto qualquer
## lugar -> vento, pinheiros, bichos, sons ao longe, eco do lugar
const PLACES := {
	"estrada": {"wind": 0.7, "far": ["crow"], "echo": 0.03},
	"pasto": {"wind": 1.0, "night": 0.2, "far": ["crow"], "echo": 0.0},
	"aldeia": {"wind": 0.6, "far": ["crow", "rangido"], "echo": 0.08},
	"lago": {"wind": 0.3, "night": 0.8, "far": ["owl"], "echo": 0.04},
	"bosque": {"pines": 1.0, "night": 0.7, "far": ["owl"], "echo": 0.05},
	"capela": {"pines": 0.7, "far": ["owl"], "echo": 0.1},
	"ponte": {"wind": 1.0, "far": ["rangido"], "echo": 0.14},
	"subida": {"wind": 1.0, "far": ["crow", "rubble"], "echo": 0.05},
	"castelo": {"wind": 0.7, "far": [], "echo": 0.18},
	"pedras": {"wind": 0.8, "far": ["crow"], "echo": 0.08},
	"vila": {"wind": 0.35, "far": ["rangido"], "echo": 0.06},
	"margem": {"wind": 0.4, "far": ["crow"], "echo": 0.03},
	"campina": {"wind": 0.8, "night": 0.25, "far": ["crow"], "echo": 0.0},
	"gruta": {"far": ["rubble"], "echo": 0.24},
	"vale_agua": {"wind": 0.2, "far": [], "echo": 0.06},
	"vale_raizes": {"pines": 0.8, "far": ["rangido"], "echo": 0.04},
	"vale_basalto": {"wind": 0.45, "far": [], "echo": 0.14},
	"arena": {"wind": 0.35, "far": [], "echo": 0.05},
}
## lugar -> musica de fundo (dentro das construcoes, sempre a da casa)
const MUSIC := {"estrada": "mus_sopro", "pasto": "mus_sopro", "aldeia": "mus_sopro", "lago": "mus_selva", "bosque": "mus_selva",
	"capela": "mus_selva", "ponte": "mus_selva", "subida": "mus_casa", "castelo": "mus_casa",
	"pedras": "mus_sopro", "vila": "mus_sopro", "margem": "mus_selva", "campina": "mus_sopro", "gruta": "mus_casa",
	"vale_agua": "mus_selva", "vale_raizes": "mus_selva", "vale_basalto": "mus_selva"}
const HEARTBEAT := 0.3  # o coracao entra abaixo disso e so sai em 35%
const HEARTBEAT_OFF := 0.35
const WARY := 11.0  # inimigo de guarda a esta distancia = suspeita
const STEP_FAR := 15.0
const FEET := ["LeftFoot", "RightFoot"]
## segundos do comeco do arquivo ate a passagem da lamina
const PEAK := {"corte_ar": 0.04, "swing": 0.124, "heavy": 0.2}
## inimigo -> banco de vozes
const VOICE := {"ashigaru": "ashi", "ronin": "ronin", "carnical": "tank", "shinobi": "shin", "dama": "lady",
	"general": "tank", "monge": "tank", "bebado": "ronin", "pranteadora": "pranto", "conselheiro": "ronin", "aranha": "aranha", "filhote": "aranha",
	"assassino": "shin", "duas_laminas": "shin", "fugitivo": "shin", "capitao": "ronin"}
const TOWER := Vector3(3.1, 11.2, 121.4)  # sino da igreja (altura a partir do chao)
const PEDESTAL := Vector2(70, 170)
const PIER_TIP := Vector3(-84.5, 4.2, 108.0)
const FOUNTAIN := Vector2(0, 101)
const BARN := Vector2(44, 48)
const DOOR := Vector2(-22, 114)
const FENCES := [Vector2(-2, 18), Vector2(1, 30), Vector2(-3, 42), Vector2(9, 18)]

static var master := {"Musica": 0.8, "Ambiente": 0.8, "Efeitos": 0.8, "Vozes": 0.8}  # 0.8 = como foi mixado
static var reduced := false  # opcao "Sustos reduzidos"
static var duck_db := 0.0
static var _loaded := false

var game: Game
var sfx: Sfx
var player: Player
var fear := SoundFear.new()
var ear: AudioListener3D  # ouvidos na cabeca do samurai, virados para onde a camera olha
var layers := {}  # nome -> AudioStreamPlayer
var level := {}  # nome -> volume atual 0..1
var want := {}  # nome -> volume desejado 0..1
var haste := {}  # nome -> segundos de transicao, quando precisa ser diferente
var spots: Array = []  # sons continuos num lugar: {node, reach}
var fire: AudioStreamPlayer3D  # so a tocha mais perto
var fire_spot := -1
var snap_t := 8.0
var lament: AudioStreamPlayer3D  # canto da Dama, no lugar onde ela esta
var lament_k := 0.0
var weep: AudioStreamPlayer3D  # choro da Pranteadora
var weep_k := 0.0
var weeper: Enemy  # a que esta chorando agora
var resume := {}  # musica -> onde parou, para continuar dali
var place := ""
var next_place := ""
var place_t := 0.0
var visit := 0
var walkers := {}  # personagem (id) -> estado dos pes
var foes := {}  # inimigo (id) -> estado dos sons dele
var last_state := -1
var was_cutting := false
var had_sword := true
var swing_serial := -1
var swings := {}  # cortes deste golpe que ja soaram
var charge_voice: AudioStreamPlayer3D
var far_t := 15.0
var creak_t := 6.0  # madeira do navio afundado
var fight_hold := 0.0
var fought := false
var calm := 0.0  # segundos sem luta nem suspeita
var suspicion := 0.0  # sobe com ameaca perto, desce sem ela
var suspicious := false
var hush := 0.0  # segundos sem musica
var duck_left := 0.0
var duck_goal := 0.0
var beating := false
var epoch := 0  # muda na morte e na volta: cancela o que estava marcado
var was_dead := false
var last_alert := -9.0
var bell_done := false
var ritual_done := false
var twig_done := false
var visited := {}
var wet := false
var still := 0.0
var tick := 0.0
var steps := {}  # superficie -> passos dados (para testes)
var echo: AudioEffectReverb


# ------------------------------------------------------------------ canais

static func setup_buses() -> void:
	for b: String in BUSES:
		if AudioServer.get_bus_index(b) < 0:
			AudioServer.add_bus()
			var i := AudioServer.bus_count - 1
			AudioServer.set_bus_name(i, b)
			AudioServer.set_bus_send(i, BUSES[b][0])
	if AudioServer.get_bus_effect_count(0) == 0:
		var l := AudioEffectHardLimiter.new()  # so protecao: muitos golpes juntos nao estouram
		l.ceiling_db = -1.5
		l.pre_gain_db = 3.0  # alto-falante de celular pede um pouco mais
		AudioServer.add_bus_effect(0, l)
	var c := AudioServer.get_bus_index("Cena")
	if AudioServer.get_bus_effect_count(c) == 0:
		var r := AudioEffectReverb.new()
		r.room_size = 0.62
		r.damping = 0.55
		r.hipass = 0.25
		r.predelay_msec = 28.0
		r.wet = 0.0
		AudioServer.add_bus_effect(c, r)
	for b: String in ["Cena", "Ambiente"]:  # mergulhado, tudo soa abafado
		var i := AudioServer.get_bus_index(b)
		var last := AudioServer.get_bus_effect_count(i) - 1
		if last < 0 or not AudioServer.get_bus_effect(i, last) is AudioEffectLowPassFilter:
			var f := AudioEffectLowPassFilter.new()
			f.cutoff_hz = 900.0
			AudioServer.add_bus_effect(i, f)
			AudioServer.set_bus_effect_enabled(i, last + 1, false)
	if not _loaded:
		_loaded = true
		var f := ConfigFile.new()
		if f.load(CFG) == OK:
			for k: String in master:
				master[k] = clampf(float(f.get_value("som", k, master[k])), 0.0, 1.0)
			reduced = bool(f.get_value("som", "sustos_reduzidos", false))
	apply_volume()


## k = quanto a camera esta dentro d'agua (0 a 1).
## stone = quao perto de uma coluna afundada ela esta.
static func muffle(k: float, stone := 0.0) -> void:
	for b: String in ["Cena", "Ambiente"]:
		var i := AudioServer.get_bus_index(b)
		var last := AudioServer.get_bus_effect_count(i) - 1
		if last < 0 or not AudioServer.get_bus_effect(i, last) is AudioEffectLowPassFilter:
			continue
		AudioServer.set_bus_effect_enabled(i, last, k > 0.0)
		(AudioServer.get_bus_effect(i, last) as AudioEffectLowPassFilter).cutoff_hz = lerpf(7000.0, 700.0, sqrt(k)) * (1.0 - 0.35 * stone * k)


## Volume escolhido pelo jogador + recuo do momento. Zero e zero: nada reabre um canal mudo.
static func apply_volume() -> void:
	for b: String in BUSES:
		var who: String = BUSES[b][1]
		if who == "":
			continue
		var v: float = master[who]
		var i := AudioServer.get_bus_index(b)
		AudioServer.set_bus_mute(i, v < 0.01)
		AudioServer.set_bus_volume_db(i, linear_to_db(maxf(v, 0.01) / 0.8) + (duck_db if b in ["Ambiente", "Musica"] else 0.0))


static func save_volume() -> void:
	var c := ConfigFile.new()
	for k: String in master:
		c.set_value("som", k, master[k])
	c.set_value("som", "sustos_reduzidos", reduced)
	c.save(CFG)


## Abaixa musica e ambiente por um instante. Pedidos juntos nao se somam: vale o mais forte.
func duck(db: float, hold := 0.2) -> void:
	duck_goal = minf(duck_goal, -db)
	duck_left = maxf(duck_left, hold)


func _duck_step(delta: float) -> void:
	duck_left -= delta
	if duck_left <= 0.0:
		duck_goal = 0.0
	var old := duck_db
	duck_db = move_toward(duck_db, duck_goal, delta * (180.0 if duck_goal < duck_db else 12.0))
	if duck_db != old:
		apply_volume()


# ------------------------------------------------------------------ montagem

func _ready() -> void:
	duck_db = 0.0
	setup_buses()
	echo = AudioServer.get_bus_effect(AudioServer.get_bus_index("Cena"), 0)
	player = game.player
	sfx = Sfx.new()
	add_child(sfx)
	ear = AudioListener3D.new()
	add_child(ear)
	ear.make_current()
	for id: String in LAYERS:
		var a := AudioStreamPlayer.new()
		a.stream = _loop(id)
		a.bus = LAYERS[id][0]
		a.volume_db = -80.0
		a.process_mode = Node.PROCESS_MODE_PAUSABLE if id == "coracao" else Node.PROCESS_MODE_ALWAYS
		add_child(a)
		layers[id] = a
		level[id] = 0.0
		want[id] = 0.0
	player.attack_landed.connect(_on_landed)
	player.attack_blocked.connect(func(t): sfx.at("espada_choque", _chest(t)))
	player.hurt.connect(_on_player_hurt)
	player.died.connect(_on_player_died)
	player.bow_loosed.connect(func(): sfx.at("arco_solta", player.global_position + Vector3.UP * 1.4))
	player.slam.connect(func(p): sfx.at("slam", p))
	player.move_started.connect(func(label: String):
		if label.begins_with("Essência insuf") or label.begins_with("Ciclone recarr"):
			sfx.ui("ui_deny"))
	player.cyclone_cast.connect(func(c):
		if c.get("sound"):
			c.sound.bus = "Combate"
		sfx.at("magia", player.global_position + Vector3.UP, 0.0, 0.7))
	game.child_entered_tree.connect(_on_child)
	if game.valley and game.valley.peaceful:
		for s: Array in (game.valley as PedrasAltas).sound_spots():
			_spot(s[0], s[1], s[2], s[3], s[4])
		fire = _source("fogo", 3.0, 18.0, -7.0)
	elif game.valley:
		_spot("rio", Vector3(0, Valley.GORGE_WATER + 2.0, Valley.GORGE_Z), 9.0, 70.0, -5.0)
		_spot("lago", Valley.LAKE, 14.0, 62.0, -5.0)
		_spot("fonte", Vector3(FOUNTAIN.x, _ground(FOUNTAIN) + 0.8, FOUNTAIN.y), 4.0, 24.0, -10.0)
		fire = _source("fogo", 3.0, 18.0, -7.0)
		lament = _source("dama_canto", 22.0, 110.0, -80.0)
		lament.bus = "Voz"
		weep = _source("pranto", 3.5, 26.0, -80.0)
		weep.bus = "Voz"
		var en := game.encounters
		en.gate_moved.connect(_on_gate)
		en.gate_landed.connect(_on_gate_landed)
		en.boss_fell.connect(_on_boss_fell)
		en.checkpoint_reached.connect(func(): sfx.ui("respawn"))
	for e in game.enemies:
		_watch(e)


static func _loop(id: String) -> AudioStream:
	var s: AudioStreamOggVorbis = load(LOOPS + id + ".ogg")
	s.loop = true
	s.loop_offset = 0.0
	return s


func _source(id: String, size: float, reach: float, db: float) -> AudioStreamPlayer3D:
	var a := AudioStreamPlayer3D.new()
	a.stream = _loop(id)
	a.bus = "Ambiente"
	a.unit_size = size
	a.max_db = 0.0
	a.max_distance = reach
	a.volume_db = db
	add_child(a)
	return a


func _spot(id: String, p: Vector3, size: float, reach: float, db: float) -> void:
	var a := _source(id, size, reach, db)
	a.position = p
	spots.append({"node": a, "reach": reach})


func _ground(p: Vector2) -> float:
	return game.valley.ground(p.x, p.y)


# ------------------------------------------------------------------ mistura

func _process(delta: float) -> void:
	var real := delta / maxf(Engine.time_scale, 0.01)  # camera lenta nao arrasta as transicoes
	tick -= delta
	fight_hold -= delta
	hush -= delta
	place_t += delta
	if is_instance_valid(player):
		ear.global_position = player.global_position + Vector3.UP * 1.55
		ear.global_basis = Basis(Vector3.UP, game.rig.yaw)
	if tick <= 0.0:
		tick = 0.15
		_mood()
		_near_loops()
	_duck_step(real)
	_mix(real)
	_lament(real)
	_weep(real)
	_player_step()
	_enemy_step(delta)
	if game.valley and not player.is_dead():
		_moments(delta)
		_far_sounds(delta)
		_wreck(delta)


## Que camadas devem soar agora (a cada 0,15 s).
func _mood() -> void:
	haste.clear()
	for id in want:
		want[id] = 0.0
	if was_dead and not player.is_dead():
		was_dead = false
		epoch += 1
		fear.respawn(sfx.clock)
		place = ""  # consulta de novo onde esta
	var p := player.global_position
	var now := place_at(p)
	if now != next_place:
		next_place = now
		place_t = 0.0
	if place == "" or (now != place and place_t > 0.5):  # nao fica trocando na borda
		place = now
		visit = fear.enter(place)
	var info: Dictionary = PLACES[place]
	echo.wet = move_toward(echo.wet, info["echo"], 0.03)
	want["vento"] = info.get("wind", 0.0)
	want["pinheiros"] = info.get("pines", 0.0)
	want["noite"] = info.get("night", 0.0)
	var life := player.hp / Player.MAX_HP
	beating = life < (HEARTBEAT_OFF if beating else HEARTBEAT)
	if player.is_dead():
		return
	if MUSIC.has(place) and hush <= 0.0:
		want["mus_casa" if game.room != "" else MUSIC[place]] = 1.0
	want["coracao"] = (0.6 if duck_left > 0.0 else 1.0) if beating else 0.0
	var near := INF
	var lurking := INF
	var fight := false
	weeper = null
	for e: Enemy in _alive():
		var d := e.global_position.distance_to(p)
		if e.weeping:
			weeper = e  # nao e ameaca visivel: so o choro denuncia
			continue
		if e.is_fighting() and d < 40.0:
			fight = true
		elif e.style == "shinobi":
			lurking = minf(lurking, d)
			if d < 12.5 and not twig_done and not _fighting():
				# o galho estala onde o shinobi esta de verdade, pouco antes do bote
				twig_done = true
				sfx.at("twig", e.global_position + Vector3.UP * 0.2)
		else:
			near = minf(near, d)
	if fight:
		fight_hold = 2.5  # nao solta o ambiente entre um inimigo e outro
		fought = true
	elif fought and fight_hold <= 0.0:
		fought = false
		fear.after_battle(sfx.clock)
	# suspeita: 0,6 s com ameaca para entrar, 2 s sem ela para sair
	suspicion = clampf(suspicion + (0.15 if near < WARY else -0.045), 0.0, 0.6)
	if suspicion >= 0.6:
		suspicious = true
	elif suspicion <= 0.0:
		suspicious = false
	calm = 0.0 if _fighting() or suspicious or lurking < 24.0 else calm + 0.15
	# emboscada no bosque: os bichos se calam; sobra so o vento nas arvores
	if lurking < 24.0 and not _fighting():
		want["noite"] = 0.12
		haste["noite"] = 1.0
		want["pinheiros"] = 0.75
		want[MUSIC.get(place, "mus_selva")] = 0.0
		want["mus_casa"] = 0.0
	# sem musica: depois de um susto ou do gongo, o proprio ambiente se cala
	if hush > 0.0 and not _fighting():
		for id: String in ["vento", "noite", "pinheiros"]:
			want[id] *= 0.35
			haste[id] = 1.0
	# perto do choro nao ha musica nem vento: so ela
	if weeper and _weep_goal() > 0.0:
		for id: String in LAYERS:
			if id != "coracao":
				want[id] *= 0.0 if id.begins_with("mus") else 0.4
				haste[id] = 1.5
	# dentro de casa o mundo la fora fica longe
	if game.room != "":
		for id: String in ["vento", "noite", "pinheiros"]:
			want[id] *= 0.5
			haste[id] = 0.8
		echo.wet = move_toward(echo.wet, 0.24 if game.valley.rooms[game.room]["stone"] else 0.1, 0.08)
	# a agua da fonte aparece mais: o vento recua 3 dB
	if place == "aldeia" and Vector2(p.x, p.z).distance_to(FOUNTAIN) < 9.0:
		want["vento"] = 0.42


func _near_loops() -> void:
	for s: Dictionary in spots:
		var a: AudioStreamPlayer3D = s["node"]
		var on: bool = a.position.distance_to(ear.global_position) < s["reach"]
		if on and not a.playing:
			a.play(randf() * a.stream.get_length() * 0.9)
		elif not on and a.playing:
			a.stop()
	if fire == null:
		return
	var t := game.valley.torches
	var near := t.nearest(player.global_position, 1, 18.0, 0.6)
	var i: int = near[0] if not near.is_empty() else -1
	# so troca de tocha quando a outra esta bem mais perto
	if i != fire_spot and i >= 0 and fire_spot >= 0 and fire.playing:
		var p := player.global_position
		if t.spots[i].distance_to(p) > t.spots[fire_spot].distance_to(p) - 1.5:
			i = fire_spot
	if i != fire_spot:
		fire_spot = i
		if i < 0:
			fire.stop()
		else:
			fire.position = t.spots[i]
			if not fire.playing:
				fire.play(randf() * 50.0)


func _mix(delta: float) -> void:
	for id: String in layers:
		var a: AudioStreamPlayer = layers[id]
		var d: Array = LAYERS[id]
		var v: float = level[id]
		var goal: float = want[id]
		v = move_toward(v, goal, delta / float(haste.get(id, d[2] if goal > v else d[3])))
		level[id] = v
		if v > 0.001:
			a.volume_db = float(d[1]) + linear_to_db(v)
			if not a.playing:
				a.play(0.0 if id in FROM_START else resume.get(id, 0.0) if id.begins_with("mus") else randf() * a.stream.get_length() * 0.8)
		elif a.playing:
			resume[id] = a.get_playback_position()
			a.stop()


func _fighting() -> bool:
	return fight_hold > 0.0


## Passeio livre: sem luta, suspeita, dano recente, vida critica nem menu.
func _safe() -> bool:
	return calm > 1.0 and not beating and player.state == Player.State.MOVE and not game.sinking


func _alive() -> Array:
	return game.enemies.filter(func(e): return is_instance_valid(e) and not e.is_dead() and not e.asleep)


func place_at(p: Vector3) -> String:
	if game.valley == null:
		return "arena"
	if game.valley.peaceful:
		return (game.valley as PedrasAltas).place_at(p)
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


# ------------------------------------------------------------------ momentos

## O canto da Dama se ouve da subida em diante e cresce ate o portao.
func _lament(delta: float) -> void:
	if lament == null:
		return
	var b := game.encounters.boss
	var sing := is_instance_valid(b) and not b.is_fighting() and player.global_position.z > 238.0 and not player.is_dead()
	var goal := 0.0 if not sing else (0.45 if _fighting() else 1.0)
	lament_k = move_toward(lament_k, goal, delta / (4.0 if goal > lament_k else (0.6 if sing else 0.25)))
	if lament_k > 0.001:
		if is_instance_valid(b):
			lament.global_position = b.global_position + Vector3.UP * 1.6
		lament.volume_db = 1.0 + linear_to_db(lament_k)
		if not lament.playing:
			lament.play()
	elif lament.playing:
		lament.stop()


## O choro: inteiro dentro do comodo dela, abafado ali na porta.
func _weep_goal() -> float:
	if not is_instance_valid(weeper) or not weeper.weeping or player.is_dead():
		return 0.0
	if game.room != "" and game.room == game.valley.room_at(weeper.global_position + Vector3.UP):
		return 1.0
	return 0.16 if weeper.global_position.distance_to(player.global_position) < 11.0 else 0.0


func _weep(delta: float) -> void:
	if weep == null:
		return
	var goal := _weep_goal()
	weep_k = move_toward(weep_k, goal, delta / 1.2)
	if weep_k > 0.001:
		if is_instance_valid(weeper):
			weep.global_position = weeper.global_position + Vector3.UP * 0.9
		weep.volume_db = 2.0 + linear_to_db(weep_k)
		weep.attenuation_filter_cutoff_hz = lerpf(1200.0, 20500.0, weep_k)
		if not weep.playing:
			weep.play(0.0)
	elif weep.playing:
		weep.stop()


## Virou: o choro corta seco, um instante de silencio, e o grito junto com o rosto.
func _on_scare(e: Enemy) -> void:
	weep_k = 0.0
	weep.stop()
	hush = 1.6
	for id: String in layers:
		if id.begins_with("mus"):
			level[id] = 0.0
	var close := e.global_position.distance_to(player.global_position) < 4.0
	_later(0.25, func():
		if reduced or not close:
			sfx.at("pranto_alert", _chest(e))
			return
		sfx.ui("pranto_susto")
		sfx.ui("scare")
		duck(18.0, 0.9))


## Oportunidades ligadas a lugares de verdade. Cada uma e sorteada uma vez so.
func _moments(delta: float) -> void:
	var p := player.global_position
	var q := Vector2(p.x, p.z)
	var moving := Vector2(player.velocity.x, player.velocity.z).length() > 0.3
	still = 0.0 if moving or player.state != Player.State.MOVE else still + delta
	var now := sfx.clock
	var safe := _safe()
	match place:
		"estrada":
			if safe:
				for f: Vector2 in FENCES:
					if q.distance_to(f) < 4.0 and moving and fear.next_quiet > 0.0:  # so depois da primeira luta
						_detail("fence", Vector3(f.x, _ground(f) + 0.8, f.y))
		"pasto":
			if safe and q.distance_to(BARN) < 13.0:
				_detail("barn", Vector3(BARN.x, _ground(BARN) + 3.5, BARN.y))
		"aldeia":
			var bell := Vector3(TOWER.x, _ground(Vector2(TOWER.x, TOWER.z)) + TOWER.y, TOWER.z)
			if safe and not bell_done and bell.distance_to(p) < 58.0:
				bell_done = true
				sfx.at("church", bell)
				far_t = maxf(far_t, 22.0)  # corvo, revoada e flauta esperam o sino morrer
				fear.next_quiet = maxf(fear.next_quiet, now + 18.0)
			elif safe and bell_done and q.distance_to(Vector2(TOWER.x, TOWER.z)) < 20.0:
				_detail("wing", bell)
			elif safe and q.distance_to(DOOR) < 14.0:
				_detail("door", Vector3(DOOR.x, _ground(DOOR) + 1.5, DOOR.y))
		"lago":
			# parado na ponta do pier: algo bate por baixo da tabua
			if safe and p.x < -81.5 and absf(p.z - 108.0) < 1.6 and still > 0.95:
				_detail("pier_reply", PIER_TIP)
		"capela":
			if safe and not ritual_done and q.distance_to(PEDESTAL) < 3.2:
				ritual_done = true
				var at := Vector3(PEDESTAL.x, _ground(PEDESTAL) + 1.0, PEDESTAL.y)
				sfx.at("gong", at)
				hush = 11.0
				var v := visit
				_later(8.6, func():
					if place == "capela" and v == visit:
						_detail("chapel_reply", Vector3(75.0, _ground(Vector2(75, 175)) + 1.8, 175.0), 0.75))
			elif safe and ritual_done and hush < 0.0 and still > 2.0:
				_detail("ghost", Vector3(75.0, _ground(Vector2(75, 175)) + 1.5, 175.0))
		"ponte":
			if absf(p.z - Valley.GORGE_Z) < 1.5 and not _fighting():
				sfx.at("bridge_far", p + Vector3(1.8, 2.6, 2.0))
	# entrou na agua (do seco para o fundo, uma vez)
	var level_y := game.valley.wet_y if game.valley.peaceful else Valley.LAKE.y if p.x < -38.0 else Valley.GORGE_WATER
	var under := p.y < level_y - 0.35
	if under and not wet:
		sfx.at("splash", p + Vector3.UP * 0.5)
	wet = under
	# estalo na tocha mais perto
	snap_t -= delta
	if snap_t <= 0.0:
		snap_t = randf_range(6.0, 15.0)
		if fire and fire.playing:
			sfx.at("torch_snap", fire.position)


func _detail(id: String, at: Vector3, chance := SoundFear.CHANCE) -> void:
	fear.reduced = reduced
	if fear.try_detail(id, sfx.clock, visit, _safe(), chance):
		sfx.at(id, at)


## Mergulhando perto do navio, a madeira range baixinho de tempos em tempos.
func _wreck(delta: float) -> void:
	var map := game.valley as Abrigo
	if map == null or not map.built.has("navio") or not player.is_swimming():
		return
	var ship: Vector3 = map.built["navio"].origin
	if player.global_position.distance_to(ship) > 14.0:
		return
	creak_t -= delta
	if creak_t <= 0.0:
		creak_t = randf_range(18.0, 40.0)
		sfx.at("rangido", ship + Vector3(randf_range(-3.0, 3.0), 1.5, randf_range(-1.0, 1.0)), -6.0, randf_range(0.55, 0.7))


## De vez em quando, algo ao longe.
func _far_sounds(delta: float) -> void:
	var list: Array = PLACES[place]["far"] if place != "" else []
	if list.is_empty() or calm < 3.0:
		return
	far_t -= delta
	if far_t > 0.0:
		return
	far_t = randf_range(22.0, 45.0)
	var id: String = list.pick_random()
	var ang := player.facing + PI + randf_range(-1.8, 1.8)
	var up := {"owl": 7.0, "crow": 9.0}.get(id, 0.6) as float
	sfx.at(id, player.global_position + Vector3(sin(ang) * 16.0, up, cos(ang) * 16.0))


# ------------------------------------------------------------------ jogador

func _player_step() -> void:
	var p := player.global_position
	var s: int = player.state
	if s != last_state:
		if last_state == Player.State.CHARGE and is_instance_valid(charge_voice) and charge_voice.playing and charge_voice.stream in Sfx.library()["sopro"]:
			var c := charge_voice
			var tw := create_tween()
			tw.tween_property(c, "volume_db", -50.0, 0.06)
			tw.tween_callback(c.stop)
		match s:
			Player.State.DODGE, Player.State.SLIDE:
				sfx.at("cloth", p)
				sfx.at("cota", p, -3.0)
			Player.State.AIR:
				sfx.at("cloth", p, -3.0)
			Player.State.LAND:
				sfx.at("pouso", p)
				sfx.at("cota", p, -3.0)
			Player.State.BLOCK:
				sfx.at("metal" if player.armed() else "cloth", p + Vector3.UP)
			Player.State.AIM:
				sfx.at("arco_puxa", p + Vector3.UP)
			Player.State.CHARGE:
				charge_voice = sfx.at("sopro", p + Vector3.UP, 0.0, 0.8)
		last_state = s
	_player_blade(s)
	var sword := player.samurai.sword_in_hand
	if sword != had_sword:
		had_sword = sword
		if Arms.is_blade(player.samurai.arm):
			sfx.at("saca" if sword else "guarda", p + Vector3.UP)
			if sword and player.samurai.arm == "voz_do_sino":
				sfx.at("sino_bainha", p + Vector3.UP)
	if s in [Player.State.MOVE, Player.State.BLOCK] and player.is_on_floor():
		_feet(player, player.samurai, 0.0)


## O assobio da lamina: comeca antes, para o ponto mais forte cair no meio do corte.
func _player_blade(s: int) -> void:
	var at := player.global_position + Vector3.UP * 1.2
	var cutting := player.trail.emitting
	var data: Dictionary = Player.move(player.attack_id) if player.attack_id != "" else {}
	if s == Player.State.ATTACK and data.has("limb"):
		if player.attack_serial != swing_serial:
			swing_serial = player.attack_serial
			sfx.at("cloth", at, 1.0, 1.15)
	elif s == Player.State.ATTACK and not data.get("body", false) and not data.get("spin", false):
		if player.attack_serial != swing_serial:
			swing_serial = player.attack_serial
			swings.clear()
		var power: float = data["power"]
		var kind := "heavy" if power >= 1.8 else ("swing" if power >= 1.2 else "corte_ar")
		_blade(kind, player.windows.get(player.attack_id, []), swings, player.samurai.anim.current_animation_position, player._pace(data), at)
	elif s == Player.State.ATTACK and data.get("body", false):
		if player.attack_serial != swing_serial:
			swing_serial = player.attack_serial
			sfx.at("cloth", at)
	elif cutting and not was_cutting:
		var kind := "swing" if s == Player.State.ATTACK else "heavy"
		sfx.at(kind, at, 0.0, 1.0, PEAK[kind] * 0.6)
	was_cutting = cutting


func _blade(kind: String, windows: Array, done: Dictionary, t: float, speed: float, at: Vector3, db := 0.0, pitch := 1.0) -> void:
	for i in windows.size():
		if done.has(i):
			continue
		var left: float = ((windows[i][0] + windows[i][1]) * 0.5 - t) / maxf(speed, 0.1)
		if left <= PEAK[kind] / pitch:
			done[i] = true
			sfx.at(kind, at, db, pitch, clampf(PEAK[kind] - left * pitch, 0.0, PEAK[kind]))


func _on_landed(t: Node, power: float) -> void:
	var at := _chest(t)
	if t is Beast:
		sfx.at("carne", at, -5.0)
		return
	if not t is Enemy:
		sfx.at("madeira", at)
		return
	if t is Duelist and Arms.stat(Arms.wielded, "blunt", 0.0) == 0.0 and not Player.move(player.attack_id).has("limb"):
		sfx.at("impacto", at, -2.0)  # no torneio nada corta de verdade
		return
	if player.state == Player.State.ATTACK and (Player.move(player.attack_id).has("limb") or Arms.stat(Arms.wielded, "blunt", 0.0) > 0.0):
		sfx.at("impacto", at, -3.0 if power < 1.4 else 0.0, 1.15 if power < 1.4 else 0.95)  # pancada, sem corte
		return
	# um material por golpe: placa no Blindado, tecido e carne nos outros
	var strong := power >= 1.6
	sfx.at("armor_hit" if t.data["armor"] > 0.0 and not t.data.has("flesh") else "carne", at, -4.0 if strong else 0.0)
	if strong:
		sfx.at("impacto", at)


func _on_player_hurt(result: String) -> void:
	var at := player.global_position + Vector3.UP * 1.2
	match result:
		"hit", "down":
			sfx.at("impacto", at, 1.0)
			if not (game.show and game.show.running()):
				sfx.at("carne", at, -5.0)
			if not player.is_dead():
				sfx.ui("samurai_dor")
			if result == "down":
				_later(0.45, func(): sfx.at("body", player.global_position))
		"blocked":
			sfx.at("espada_choque", at, 0.0, 0.92)
		"parried":
			sfx.ui("parry")
			sfx.at("aparo", at)  # o aco gravado de verdade, por baixo do sino do parry
			duck(4.0)


func _on_player_died() -> void:
	epoch += 1
	was_dead = true
	fight_hold = 0.0
	hush = 5.0
	beating = false
	sfx.hush_all(["Combate", "Mundo"])
	sfx.ui("samurai_morte")
	_later(0.7, func(): sfx.at("body", player.global_position))
	_later(0.9, func(): sfx.ui("death"))


## Projeteis e golpes a distancia entram na cena como filhos do jogo.
func _on_child(n: Node) -> void:
	if n is Enemy:
		_watch.call_deferred(n)
	elif n is Thrown:
		if n.id != "flecha":
			sfx.at("kunai" if n.data["kind"] == "kunai" else "shuriken", player.global_position + Vector3.UP * 1.4)
		n.blocked.connect(func(t): sfx.at("espada_choque", _chest(t), -2.0, 1.2))
		n.stuck.connect(func(where: String):
			if where == "inimigo" or not is_instance_valid(n):
				return
			if where == "parede" or (n.id == "flecha" and place != "arena"):
				sfx.at("arrow_stone" if place in ["castelo", "capela", "subida"] else "madeira", n.global_position)
			else:
				sfx.at(_step_id(surface(n.global_position)), n.global_position, 2.0, 1.25))
	elif n is WindBlade:
		sfx.at("kamai", player.global_position + Vector3.UP)
	elif n is EnergyWave:
		sfx.at("magia", player.global_position + Vector3.UP, 0.0, 1.15)


# ------------------------------------------------------------------ inimigos

func _watch(e: Enemy) -> void:
	if not is_instance_valid(e) or foes.has(e.get_instance_id()):
		return
	var id := e.get_instance_id()
	foes[id] = {"state": e.state, "attack": -1.0, "done": {}, "groan": randf_range(3.0, 12.0), "said": -9.0, "blink": 0}
	e.tree_exited.connect(func():
		foes.erase(id)
		walkers.erase(id))
	if e is Spider:
		(e as Spider).sounded.connect(func(sid: String, at: Vector3, db: float, pitch: float):
			if sid == "passo":
				sfx.at(_step_id(surface(at)), at, -2.0, pitch)
			elif Sfx.SOUNDS.has(sid):
				sfx.at(sid, at, db, pitch))
	e.damaged.connect(_on_foe_damaged)
	e.died.connect(_on_foe_died)
	e.woke.connect(_on_foe_woke)
	e.slammed.connect(func(p): sfx.at("slam", p))
	e.scared.connect(_on_scare)
	e.enraged.connect(_on_enraged)
	e.healed.connect(func(x, _a): sfx.at("splash", _chest(x), -8.0, 1.3))


## Cada inimigo tem o seu banco de vozes. kind: attack, alert, pain, death, idle.
func _voice(e: Enemy, kind: String, db := 0.0) -> AudioStreamPlayer3D:
	if e is Duelist or e is WantedTarget:  # gente da vila: so pano, pes e aco; nada de gemido de morto
		return null
	var id: String = VOICE.get(e.style, "ronin") + "_" + kind
	if not Sfx.SOUNDS.has(id):
		return null
	return sfx.at(id, e.global_position + Vector3.UP * 1.6 * float(e.data["scale"]), db)


func _on_foe_damaged(e: Enemy, _amount: float) -> void:
	if e.hp > 0.0 and randf() < 0.75:
		_voice(e, "pain")


func _on_foe_died(e: Enemy) -> void:
	_voice(e, "death")
	var at := e.global_position
	_later(0.8, func(): sfx.at("body", at))


func _on_foe_woke(e: Enemy) -> void:
	if e.data.has("weeper"):
		return  # _on_scare cuida
	if e.ambush:
		fear.reduced = reduced
		if fear.reveal_ambush(sfx.clock):
			sfx.ui("scare")
		if e.style == "shinobi":
			return  # ataca calado: o aviso dele e o aco saindo da bainha
	# so a primeira voz do grupo; os outros vem em silencio
	if sfx.clock - last_alert > 1.5:
		last_alert = sfx.clock
		_voice(e, "alert")


func _on_enraged(e: Enemy) -> void:
	if e.style != "dama":
		_voice(e, "alert", 2.0)
		return
	if fear.try_fury(e.hp / e.max_hp):
		sfx.at("fury", _chest(e))
		duck(4.0, 0.25)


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
					f["blink"] = 0
					sfx.at("lady_out", _chest(e))  # fica onde ela sumiu
				Enemy.State.DODGE:
					sfx.at("cloth", _chest(e))
				Enemy.State.DOWN:
					var at: Vector3 = e.global_position
					_later(0.45, func(): sfx.at("body", at))
			f["state"] = e.state
		if e.state == Enemy.State.BLINK and e.blink_phase == 1 and f["blink"] == 0:
			# ja esta no lugar novo: avisa uns 0,3 s antes de o ataque comecar
			f["blink"] = 1
			if not player.is_dead():
				sfx.at("lady_in", _chest(e))
				duck(4.0, 0.25)
		if e is Spider:
			continue  # ela mesma avisa cada som (signal sounded)
		if e.state == Enemy.State.ATTACK:
			_attack_sounds(e, f)
		else:
			f["attack"] = -1.0
		if e.is_dead():
			continue
		if d < STEP_FAR and e.state in [Enemy.State.IDLE, Enemy.State.CHASE] and e.is_on_floor():
			_feet(e, e.samurai, 1.0 if e.data["armor"] > 0.0 and not e.data.has("flesh") else (0.4 if e.style == "ronin" else 0.0))
		# gemidos de quem esta de guarda; na emboscada, silencio
		if e.weeping:
			continue
		if e.data.has("weeper"):
			# perseguindo: soluca e geme sem parar, da para saber onde ela esta
			f["groan"] = minf(f["groan"], 2.5) - delta
			if f["groan"] <= 0.0 and e.state != Enemy.State.SCARE:
				f["groan"] = randf_range(1.4, 2.5)
				_voice(e, "idle")
		elif not e.is_fighting() and e.style != "shinobi" and not e.lying and not e.data.get("boss", false) and d < 22.0:
			f["groan"] -= delta
			if f["groan"] <= 0.0:
				f["groan"] = randf_range(14.0, 28.0)
				_voice(e, "idle")


func _attack_sounds(e: Enemy, f: Dictionary) -> void:
	var a: Dictionary = e.moves[e.attack_id]
	if f["attack"] < 0.0 or e.state_time < f["attack"]:
		# golpe novo. A voz sai uma vez por combo.
		var fresh: bool = f["attack"] < 0.0
		f["done"] = {}
		if e.data.get("body", e.style) == "shinobi":
			sfx.at("shinobi_warn", _chest(e))
			duck(3.0, 0.15)
		if fresh and sfx.clock - float(f["said"]) > 1.8 and (e.style == "dama" or randf() < 0.65):
			f["said"] = sfx.clock
			_voice(e, "attack")
	f["attack"] = e.state_time
	var heavy: bool = e.data.get("heavy", false) or a["knock"] or e.style == "carnical"
	var kind := "heavy" if heavy else ("corte_ar" if a.get("multi", false) else "swing")
	if a.has("limb"):  # mao ou pe: pano, nao lamina
		if not f["done"].has("pano"):
			f["done"]["pano"] = true
			sfx.at("cloth", _chest(e), 1.0, 1.1)
		return
	_blade(kind, e.windows, f["done"], e.samurai.anim.current_animation_position, float(a["speed"]) * e.speed_k, _chest(e), 0.0, 0.85 if e.data["scale"] > 1.2 else 1.0)


# ------------------------------------------------------------------ castelo

## Trava, descida e choque: tres partes do mesmo ferro, casadas com a grade.
func _on_gate(closed: bool) -> void:
	var at := Vector3(0, 24, Encounters.GATE_Z)
	if closed:
		fear.begin_duel()
		hush = 1.6  # tudo se cala antes do ferro bater
		sfx.at("gate_lock", at)
		sfx.at("gate_drop", at, 0.0, 1.0, 0.26)  # o ultimo elo cai junto com a grade (0,45 s)
	elif game.encounters.boss_dead:
		sfx.at("gate_lock", at)
		sfx.at("gate_open", at)


func _on_gate_landed() -> void:
	sfx.at("gate_hit", Vector3(0, 22.6, Encounters.GATE_Z), -5.0 if reduced else 0.0)
	duck(4.0, 0.25)


func _on_boss_fell() -> void:
	epoch += 1
	fight_hold = 0.0
	hush = 11.0
	_later(3.4, func(): sfx.ui("victory"))


# ------------------------------------------------------------------ passos

## Toca quando o pe do modelo encosta no chao: sempre certo com a animacao.
## (o tornozelo desce ate uns 6 cm mais alto correndo que andando: dai as folgas)
func _feet(who: CharacterBody3D, body: Samurai, armor: float) -> void:
	if who == player and player.state in [Player.State.SWIM, Player.State.HANG, Player.State.CLIMB, Player.State.VAULT]:
		return  # boiando ou pendurado nao ha passo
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
	sfx.at(_step_id(on), p, db, big)
	if armor > 0.0:
		sfx.at("armadura", p + Vector3.UP * 0.8, db + armor * 3.0, big)
	elif who == player and on == "madeira" and game.valley and game.room == "":
		sfx.at("bridge_creak", p, db)  # a tabua cede sob o peso, no maximo a cada 3 s


static func _step_id(on: String) -> String:
	return "step_wet" if on == "molhado" else "passo_" + on


func surface(p: Vector3) -> String:
	if game.valley == null:
		return "madeira" if p.x < 200.0 else "grama"  # longe do dojo: campo dos cavalos
	if game.room != "" and p.distance_to(player.global_position) < 12.0:
		var r := game.valley.room_at(p)
		if r != "":
			return "pedra" if game.valley.rooms[r]["stone"] else "madeira"
	if game.valley.peaceful:
		return (game.valley as PedrasAltas).surface_at(p)
	if absf(p.x) < 2.7 and absf(p.z - Valley.GORGE_Z) < 15.2 and p.y > 13.0:
		return "madeira"
	if p.x < -66.6 and absf(p.z - 108.0) < 1.4:
		return "madeira"
	if p.x < -38.0 and p.y < Valley.LAKE.y + 0.35:
		return "molhado"
	if p.z > 299.0:
		return "pedra"
	if game.valley._path_dist(p.x, p.z) < 2.6 or Vector2(p.x, p.z - 102.0).length() < 14.0:
		return "terra"
	return "grama"


## Entrou ou saiu de uma construcao: a porta range na primeira vez.
func on_room(id: String) -> void:
	if id != "" and not visited.has(id):
		visited[id] = true
		sfx.at("rangido", game.valley.rooms[id]["door"] + Vector3.UP * 1.2, 2.0)


func on_loot(l: Loot) -> void:
	var at := l.global_position + Vector3.UP * 0.3
	if l.look == "pote":
		sfx.at("rubble", at, 0.0, 1.4)
	elif l.look == "erva":
		sfx.at("cloth", at, 0.0, 1.3)
	elif l.look == "perola":
		sfx.at("cloth", at, -6.0, 1.5)
	elif l.look in ["arma", "unica", "venda"]:
		sfx.at("metal", at, 2.0, 1.2)
	else:
		sfx.at("gate_lock", at, -4.0, 1.3)
		sfx.at("rangido", at, -2.0, 1.25)


func _chest(n: Node) -> Vector3:
	return (n as Node3D).global_position + Vector3.UP * 1.2 if is_instance_valid(n) else player.global_position


## Marca um som para daqui a pouco. Morte, volta e fim do duelo cancelam.
func _later(sec: float, f: Callable) -> void:
	var e := epoch
	get_tree().create_timer(sec, false).timeout.connect(func():
		if is_inside_tree() and e == epoch:
			f.call())
