class_name Sfx
extends Node3D
## Efeitos sonoros: um numero fixo de tocadores reaproveitados e varias
## gravacoes por som (nunca repete a mesma em seguida). Quando faltam
## tocadores, sai primeiro a decoracao; aviso de ataque nunca e cortado.

const DIR := "res://assets/audio/sfx/"
const WORLD := 16  # tocadores no mundo
const ALERT := 4  # so para avisos e respostas do combate
const FLAT := 4
const EXTS := [".wav", ".ogg"]
const DECOR := 0
const STEP := 1
const HIT := 2
const SIGNAL := 3
## som -> [volume dB, variacao do tom, intervalo minimo entre dois iguais,
##         alcance em metros, canal, prioridade]
const SOUNDS := {
	# --- torneio (sintetizados: tools/audio/torneio.py). O publico usa o canal
	# Mundo e prioridade baixa: passos e avisos de ataque sempre passam por cima
	"sino_arena": [-2.0, 0.0, 0.5, 130.0, "Mundo", SIGNAL], "sino_bainha": [-17.0, 0.02, 0.6, 14.0, "Combate", STEP],
	"torcida_viva": [-9.0, 0.03, 0.2, 60.0, "Mundo", DECOR], "torcida_oh": [-10.0, 0.03, 0.2, 60.0, "Mundo", DECOR],
	"torcida_ai": [-11.0, 0.03, 0.2, 60.0, "Mundo", DECOR], "torcida_palmas": [-12.0, 0.03, 0.2, 60.0, "Mundo", DECOR],
	"torcida_festa": [-7.0, 0.02, 0.2, 70.0, "Mundo", DECOR],
	# --- Dama e portao
	"lady_in": [-3.0, 0.0, 0.3, 40.0, "Sinal", SIGNAL], "lady_out": [-9.0, 0.0, 0.3, 32.0, "Sinal", SIGNAL],
	"fury": [-5.0, 0.0, 2.0, 60.0, "Sinal", SIGNAL], "gate_lock": [-9.0, 0.0, 0.3, 40.0, "Mundo", HIT],
	"gate_drop": [-6.0, 0.0, 0.5, 60.0, "Mundo", HIT], "gate_hit": [-3.0, 0.0, 0.5, 80.0, "Sinal", SIGNAL],
	"gate_open": [-6.0, 0.0, 0.5, 70.0, "Mundo", HIT],
	"lady_attack": [-7.0, 0.0, 0.4, 40.0, "Voz", SIGNAL], "lady_pain": [-8.0, 0.0, 0.35, 40.0, "Voz", HIT],
	"lady_death": [-5.0, 0.0, 1.0, 80.0, "Voz", SIGNAL],
	# --- cobras de invocacao (sintetizados: tools/audio/cobra.py)
	"cobra_surge": [-3.0, 0.03, 0.3, 60.0, "Combate", SIGNAL], "cobra_rugido": [-4.0, 0.04, 0.3, 60.0, "Voz", SIGNAL],
	"cobra_bote": [-7.0, 0.05, 0.1, 34.0, "Combate", HIT], "cobra_morde": [-6.0, 0.05, 0.1, 34.0, "Combate", HIT],
	"cobra_aperta": [-6.0, 0.04, 0.1, 34.0, "Combate", HIT], "cobra_quebra": [-4.0, 0.03, 0.2, 45.0, "Combate", SIGNAL],
	"mamba_silvo": [-4.0, 0.03, 0.3, 50.0, "Voz", SIGNAL], "mamba_corte": [-7.0, 0.05, 0.05, 34.0, "Combate", HIT],
	"peconha_cospe": [-7.0, 0.06, 0.05, 34.0, "Combate", HIT], "peconha_ferve": [-9.0, 0.05, 0.12, 30.0, "Combate", HIT],
	"coral_guizo": [-4.0, 0.03, 0.3, 50.0, "Voz", SIGNAL], "coral_ninhada": [-4.0, 0.03, 0.3, 50.0, "Combate", SIGNAL],
	"coral_roda": [-5.0, 0.03, 0.3, 45.0, "Combate", HIT],
	"peconha_choque": [-5.0, 0.04, 0.12, 40.0, "Combate", SIGNAL],
	"cobra_rolo": [-5.0, 0.02, 0.5, 50.0, "Combate", HIT], "cobra_chicote": [-6.0, 0.05, 0.1, 34.0, "Combate", HIT],
	# --- bichos da mata
	"fauna_lebre": [-14.0, 0.05, 1.0, 26.0, "Mundo", HIT], "fauna_asas": [-7.0, 0.05, 0.4, 36.0, "Mundo", HIT],
	"fauna_corco": [-7.0, 0.04, 1.0, 60.0, "Voz", HIT], "fauna_raposa": [-11.0, 0.05, 1.0, 45.0, "Voz", HIT], "fauna_javali": [-6.0, 0.05, 0.5, 40.0, "Voz", SIGNAL],
	"fauna_lobo": [-6.0, 0.05, 0.6, 40.0, "Voz", SIGNAL], "fauna_uivo": [-9.0, 0.03, 12.0, 0.0, "Voz", HIT], "fauna_ursa": [-3.0, 0.04, 0.8, 55.0, "Voz", SIGNAL],
	"fauna_lince": [-7.0, 0.04, 0.6, 30.0, "Voz", SIGNAL], "fauna_vibora": [-9.0, 0.05, 0.6, 16.0, "Voz", SIGNAL],
	# --- espada
	"corte_ar": [-7.5, 0.06, 0.05, 20.0, "Combate", HIT], "swing": [-8.0, 0.03, 0.05, 20.0, "Combate", HIT],
	"heavy": [-6.0, 0.03, 0.08, 26.0, "Combate", HIT], "espada_choque": [-11.0, 0.05, 0.05, 26.0, "Combate", HIT],
	"parry": [-2.0, 0.0, 0.1, 0.0, "Sinal", SIGNAL], "aparo": [-15.0, 0.03, 0.1, 26.0, "Combate", HIT],
	"carne": [-7.0, 0.08, 0.04, 24.0, "Combate", HIT], "armor_hit": [-6.0, 0.04, 0.04, 26.0, "Combate", HIT],
	"impacto": [-10.0, 0.06, 0.05, 26.0, "Combate", HIT], "slam": [-5.0, 0.0, 0.2, 40.0, "Combate", HIT],
	"body": [-9.0, 0.03, 0.12, 24.0, "Mundo", HIT], "saca": [-9.0, 0.04, 0.2, 16.0, "Combate", HIT],
	"guarda": [-7.0, 0.04, 0.2, 16.0, "Combate", STEP], "metal": [-15.0, 0.05, 0.2, 14.0, "Combate", STEP],
	"kunai": [-9.0, 0.03, 0.1, 22.0, "Combate", HIT], "shuriken": [-9.0, 0.03, 0.1, 22.0, "Combate", HIT],
	"madeira": [-12.0, 0.06, 0.05, 22.0, "Mundo", HIT], "arrow_stone": [-9.0, 0.05, 0.05, 24.0, "Mundo", HIT],
	"kamai": [-6.0, 0.03, 0.1, 32.0, "Combate", HIT], "magia": [-8.0, 0.05, 0.1, 30.0, "Combate", HIT],
	"sopro": [-12.0, 0.04, 0.3, 18.0, "Combate", STEP],
	# --- vozes
	"samurai_dor": [-7.0, 0.0, 0.35, 0.0, "Voz", HIT], "samurai_morte": [-9.0, 0.0, 1.0, 0.0, "Voz", SIGNAL],
	"ashi_attack": [-9.0, 0.02, 0.2, 22.0, "Voz", HIT], "ashi_alert": [-7.0, 0.02, 0.5, 34.0, "Voz", HIT],
	"ashi_pain": [-9.0, 0.02, 0.15, 22.0, "Voz", HIT], "ashi_death": [-8.0, 0.02, 0.1, 26.0, "Voz", HIT],
	"ashi_idle": [-15.0, 0.02, 4.0, 24.0, "Voz", DECOR],
	"ronin_attack": [-9.0, 0.02, 0.2, 24.0, "Voz", HIT], "ronin_alert": [-7.0, 0.02, 0.5, 34.0, "Voz", HIT],
	"ronin_pain": [-9.0, 0.02, 0.15, 24.0, "Voz", HIT], "ronin_death": [-8.0, 0.02, 0.1, 26.0, "Voz", HIT],
	"ronin_idle": [-15.0, 0.02, 4.0, 26.0, "Voz", DECOR],
	"tank_attack": [-7.0, 0.02, 0.2, 28.0, "Voz", HIT], "tank_alert": [-5.0, 0.02, 0.5, 36.0, "Voz", HIT],
	"tank_pain": [-7.0, 0.02, 0.15, 26.0, "Voz", HIT], "tank_death": [-6.0, 0.02, 0.1, 30.0, "Voz", HIT],
	"tank_idle": [-14.0, 0.02, 4.0, 28.0, "Voz", DECOR],
	"shin_attack": [-10.0, 0.0, 0.3, 22.0, "Voz", HIT], "shin_pain": [-9.0, 0.0, 0.2, 22.0, "Voz", HIT],
	"shin_death": [-8.0, 0.0, 0.1, 24.0, "Voz", HIT], "shinobi_warn": [-3.0, 0.0, 0.15, 30.0, "Sinal", SIGNAL],
	# --- Pranteadora
	"pranto_susto": [0.0, 0.0, 3.0, 0.0, "Sinal", SIGNAL], "pranto_alert": [-4.0, 0.0, 1.0, 40.0, "Voz", SIGNAL],
	"pranto_attack": [-5.0, 0.03, 0.4, 28.0, "Voz", HIT], "pranto_pain": [-6.0, 0.03, 0.2, 26.0, "Voz", HIT],
	"pranto_idle": [-7.0, 0.04, 1.2, 30.0, "Voz", HIT], "pranto_death": [-4.0, 0.0, 1.0, 50.0, "Voz", SIGNAL],
	# --- passos e corpo
	"aranha_attack": [-6.0, 0.04, 0.25, 30.0, "Voz", HIT], "aranha_pain": [-8.0, 0.05, 0.3, 28.0, "Voz", HIT],
	"aranha_alert": [-3.0, 0.03, 0.8, 50.0, "Voz", SIGNAL], "aranha_death": [-3.0, 0.03, 0.5, 50.0, "Voz", SIGNAL],
	"aranha_idle": [-13.0, 0.06, 0.4, 26.0, "Voz", HIT], "teia": [-8.0, 0.06, 0.08, 26.0, "Combate", HIT],
	"estocada": [-9.0, 0.05, 0.1, 20.0, "Combate", HIT], "fisgou": [-6.0, 0.05, 0.1, 20.0, "Combate", HIT],
	"arco_puxa": [-17.0, 0.04, 0.3, 10.0, "Combate", DECOR], "arco_solta": [-7.0, 0.04, 0.1, 26.0, "Combate", HIT],
	"martelo": [-8.0, 0.03, 0.05, 30.0, "Mundo", HIT], "fole": [-14.0, 0.03, 0.5, 12.0, "Mundo", DECOR],
	"moeda": [-13.0, 0.05, 0.05, 0.0, "UI", SIGNAL], "tempera": [-10.0, 0.03, 0.5, 16.0, "Mundo", HIT],
	"casco": [-10.0, 0.04, 0.02, 34.0, "Passos", STEP], "sela": [-16.0, 0.06, 0.4, 10.0, "Passos", DECOR],
	"bufo": [-10.0, 0.04, 1.0, 22.0, "Mundo", HIT], "relincho": [-6.0, 0.03, 2.0, 60.0, "Mundo", HIT],
	"veneno": [-8.0, 0.05, 0.15, 24.0, "Combate", HIT], "cristal": [-9.0, 0.07, 0.05, 30.0, "Combate", HIT],
	"passo_terra": [-12.0, 0.06, 0.03, 17.0, "Passos", STEP], "passo_pedra": [-12.0, 0.05, 0.03, 19.0, "Passos", STEP],
	"passo_madeira": [-10.0, 0.05, 0.03, 19.0, "Passos", STEP], "passo_grama": [-13.0, 0.06, 0.03, 16.0, "Passos", STEP],
	"step_wet": [-12.0, 0.05, 0.03, 17.0, "Passos", STEP], "armadura": [-15.0, 0.06, 0.05, 17.0, "Passos", STEP],
	"cloth": [-9.0, 0.05, 0.1, 14.0, "Passos", STEP], "cota": [-14.0, 0.05, 0.1, 14.0, "Passos", STEP],
	"pouso": [-9.0, 0.04, 0.1, 17.0, "Passos", STEP],
	# --- lugares
	"church": [-6.0, 0.0, 60.0, 130.0, "Mundo", SIGNAL], "gong": [-9.0, 0.0, 5.0, 50.0, "Mundo", HIT],
	"scare": [-7.0, 0.0, 5.0, 0.0, "Sinal", SIGNAL], "twig": [-8.0, 0.0, 2.0, 30.0, "Mundo", HIT],
	"splash": [-3.0, 0.03, 0.5, 26.0, "Mundo", HIT], "torch_snap": [-15.0, 0.05, 2.0, 12.0, "Mundo", DECOR],
	"crow": [-10.0, 0.03, 50.0, 50.0, "Mundo", DECOR], "owl": [-10.0, 0.0, 55.0, 55.0, "Mundo", DECOR],
	"rubble": [-10.0, 0.04, 1.0, 26.0, "Mundo", HIT], "bridge_creak": [-14.0, 0.05, 3.0, 20.0, "Mundo", DECOR],
	"rangido": [-12.0, 0.05, 1.0, 24.0, "Mundo", HIT], "bridge_far": [-10.0, 0.0, 20.0, 36.0, "Mundo", DECOR],
	"fence": [-11.0, 0.0, 9.0, 20.0, "Mundo", DECOR], "barn": [-10.0, 0.0, 9.0, 34.0, "Mundo", DECOR],
	"wing": [-7.0, 0.0, 9.0, 46.0, "Mundo", DECOR], "door": [-10.0, 0.0, 9.0, 34.0, "Mundo", DECOR],
	"pier_reply": [-7.0, 0.0, 9.0, 18.0, "Mundo", HIT], "chapel_reply": [-12.0, 0.0, 9.0, 26.0, "Mundo", HIT],
	"ghost": [-13.0, 0.0, 70.0, 26.0, "Mundo", DECOR],
	# --- musica curta e menus (iguais nos dois ouvidos)
	"victory": [-5.0, 0.0, 5.0, 0.0, "MusicaFX", SIGNAL],
	"respawn": [-10.0, 0.0, 1.0, 0.0, "MusicaFX", HIT], "death": [-7.0, 0.0, 1.0, 0.0, "MusicaFX", SIGNAL],
	"ui_accept": [-13.0, 0.0, 0.05, 0.0, "UI", SIGNAL], "ui_back": [-14.0, 0.0, 0.05, 0.0, "UI", SIGNAL],
	"ui_deny": [-12.0, 0.0, 0.4, 0.0, "UI", SIGNAL], "ui_equip": [-12.0, 0.0, 0.05, 0.0, "UI", SIGNAL],
}

static var _lib: Dictionary = {}

var rng := RandomNumberGenerator.new()
var pool: Array[AudioStreamPlayer3D] = []
var flat: Array[AudioStreamPlayer] = []
var menu: AudioStreamPlayer  # toca tambem com o jogo pausado
var rank := {}  # tocador -> prioridade do som que esta nele
var last := {}  # som -> ultima gravacao usada
var when := {}  # som -> quando tocou
var count := {}  # som -> quantas vezes tocou (para testes)
var history: Array = []  # [tempo, som, tomada, volume, distancia] dos ultimos sons
var dropped := {}  # som -> vezes que nao coube
var clock := 0.0  # tempo de verdade: a camera lenta nao muda o som


## Carrega tudo de uma vez, ao abrir a cena, para nao travar no meio da luta.
static func library() -> Dictionary:
	if _lib.is_empty():
		for id: String in SOUNDS:
			var list: Array[AudioStream] = []
			var found := true
			while found:
				found = false
				for ext: String in EXTS:
					var path := "%s%s_%d%s" % [DIR, id, list.size() + 1, ext]
					if ResourceLoader.exists(path):
						list.append(load(path))
						found = true
						break
			_lib[id] = list
	return _lib


func _ready() -> void:
	rng.randomize()
	library()
	for i in WORLD + ALERT:
		var a := AudioStreamPlayer3D.new()
		a.unit_size = 5.0  # ate 5 m, volume cheio
		a.max_db = 0.0
		a.panning_strength = 0.9
		add_child(a)
		pool.append(a)
	for i in FLAT:
		var f := AudioStreamPlayer.new()
		add_child(f)
		flat.append(f)
	menu = AudioStreamPlayer.new()
	menu.process_mode = Node.PROCESS_MODE_ALWAYS
	menu.max_polyphony = 2
	add_child(menu)


func _process(delta: float) -> void:
	clock += delta / maxf(Engine.time_scale, 0.01)


func ear() -> Vector3:
	var l := get_viewport().get_audio_listener_3d()
	if l:
		return l.global_position
	var cam := get_viewport().get_camera_3d()
	return cam.global_position if cam else Vector3.ZERO


func _can(id: String) -> bool:
	return clock - float(when.get(id, -999.0)) >= float(SOUNDS[id][2]) and not _lib[id].is_empty()


func _pick(id: String) -> AudioStream:
	var list: Array = _lib[id]
	var i := rng.randi() % list.size()
	if list.size() > 1 and i == int(last.get(id, -1)):
		i = (i + 1) % list.size()
	last[id] = i
	when[id] = clock
	count[id] = int(count.get(id, 0)) + 1
	return list[i]


func _log(id: String, db: float, dist: float) -> void:
	history.append([clock, id, last[id] + 1, db, dist])
	if history.size() > 400:
		history = history.slice(200)


## Tocador livre; senao, tira um som menos importante (o mais perto do fim).
func _slot(list: Array, prio: int) -> Node:
	var best: Node = null
	var score := INF
	for a in list:
		if not a.playing:
			rank[a] = prio
			return a
		var r: int = rank.get(a, 0)
		if r < prio or (r == prio and prio != SIGNAL):
			var l: float = r * 100.0 + a.stream.get_length() - a.get_playback_position()
			if l < score:
				score = l
				best = a
	if best:
		rank[best] = prio
	return best


## Som num ponto do mundo. from = pula o comeco (para casar com a animacao).
func at(id: String, pos: Vector3, db := 0.0, pitch := 1.0, from := 0.0) -> AudioStreamPlayer3D:
	var d: Array = SOUNDS[id]
	var dist := ear().distance_to(pos)
	if (d[3] > 0.0 and dist > d[3]) or not _can(id):
		return null
	var prio: int = d[5]
	var a: AudioStreamPlayer3D = _slot(pool.slice(ALERT) if prio < SIGNAL else pool, prio)
	if a == null:
		dropped[id] = int(dropped.get(id, 0)) + 1
		return null
	a.stream = _pick(id)
	a.global_position = pos
	a.bus = d[4]
	a.max_distance = d[3]
	# de longe o som perde brilho; os avisos nao, para nunca ficarem abafados
	a.attenuation_filter_cutoff_hz = 20500.0 if prio == SIGNAL else 5000.0
	a.volume_db = float(d[0]) + db
	a.pitch_scale = maxf(0.3, pitch * (1.0 + rng.randf_range(-1.0, 1.0) * float(d[1])))
	a.play(from)
	_log(id, a.volume_db, dist)
	return a


## Som sem lugar (parry, gongo de vitoria, menus): igual nos dois ouvidos.
func ui(id: String, db := 0.0, pitch := 1.0) -> void:
	if not _can(id):
		return
	var d: Array = SOUNDS[id]
	var a: AudioStreamPlayer = menu if d[4] == "UI" else _slot(flat, d[5])
	if a == null and d[5] == SIGNAL:  # so ha avisos tocando: cede o que esta mais perto do fim
		for f in flat:
			if a == null or f.stream.get_length() - f.get_playback_position() < a.stream.get_length() - a.get_playback_position():
				a = f
	if a == null:
		dropped[id] = int(dropped.get(id, 0)) + 1
		return
	a.stream = _pick(id)
	a.bus = d[4]
	a.volume_db = float(d[0]) + db
	a.pitch_scale = pitch
	a.play()
	_log(id, a.volume_db, 0.0)


func voices() -> int:
	return pool.filter(func(a): return a.playing).size() + flat.filter(func(a): return a.playing).size()


## Para tudo que esta no meio (morte, troca de cena).
func hush_all(keep: Array = []) -> void:
	for a in pool:
		if a.playing and not (a.bus in keep):
			a.stop()
