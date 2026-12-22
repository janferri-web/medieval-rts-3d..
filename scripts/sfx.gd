class_name Sfx
extends Node3D
## Efeitos sonoros: um punhado de tocadores reaproveitados e varias gravacoes
## por som (nunca repete a mesma em seguida, com tom um pouco diferente).

const DIR := "res://assets/audio/sfx/"
const VOICES := 20
const EXTS := [".wav", ".ogg"]
## som -> [volume em dB, variacao do tom, intervalo minimo entre dois iguais]
const SOUNDS := {
	"passo_terra": [-7.0, 0.1, 0.03], "passo_pedra": [-9.0, 0.08, 0.03], "passo_madeira": [-6.0, 0.08, 0.03],
	"passo_grama": [-6.0, 0.12, 0.03], "armadura": [-14.0, 0.12, 0.05], "pouso": [-3.0, 0.06, 0.1],
	"roupa": [-4.0, 0.1, 0.1], "cota": [-7.0, 0.1, 0.1],
	"corte_ar": [-3.0, 0.1, 0.05], "espada_choque": [0.0, 0.06, 0.05], "aparo": [3.0, 0.04, 0.1],
	"saca": [-4.0, 0.05, 0.2], "guarda": [-5.0, 0.05, 0.2], "carne": [-1.0, 0.12, 0.04],
	"impacto": [-4.0, 0.08, 0.05], "madeira": [-3.0, 0.1, 0.05], "tombo": [-3.0, 0.1, 0.1],
	"estrondo": [2.0, 0.08, 0.15], "magia": [-3.0, 0.06, 0.1], "agua": [0.0, 0.05, 0.2], "metal": [-5.0, 0.1, 0.05],
	"samurai_dor": [-1.0, 0.05, 0.25], "samurai_morte": [1.0, 0.03, 0.5],
	"morto_ataque": [-4.0, 0.1, 0.15], "morto_dor": [-3.0, 0.1, 0.1], "morto_morte": [-1.0, 0.08, 0.1],
	"morto_geme": [-3.0, 0.1, 1.0], "dama_dor": [-2.0, 0.05, 0.15], "sopro": [0.0, 0.08, 0.3],
	"coruja": [-4.0, 0.03, 5.0], "corvo": [-5.0, 0.05, 5.0], "rangido": [-4.0, 0.1, 2.0], "portao": [3.0, 0.0, 1.0],
	"gongo": [0.0, 0.0, 0.5], "susto": [1.0, 0.0, 3.0], "flauta": [-6.0, 0.0, 3.0],
}

static var _lib: Dictionary = {}

var rng := RandomNumberGenerator.new()
var pool: Array[AudioStreamPlayer3D] = []
var flat: Array[AudioStreamPlayer] = []
var last := {}  # som -> ultima gravacao usada
var when := {}  # som -> quando tocou
var count := {}  # som -> quantas vezes tocou (para testes)
var clock := 0.0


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
	for i in VOICES:
		var a := AudioStreamPlayer3D.new()
		a.bus = "Efeitos"
		a.unit_size = 7.0
		a.max_distance = 48.0
		a.max_db = 6.0
		a.panning_strength = 0.8
		add_child(a)
		pool.append(a)
	for i in 4:
		var f := AudioStreamPlayer.new()
		f.bus = "Efeitos"
		add_child(f)
		flat.append(f)


func _process(delta: float) -> void:
	clock += delta


func _pick(id: String) -> AudioStream:
	if clock - float(when.get(id, -99.0)) < float(SOUNDS[id][2]):
		return null
	var list: Array = _lib[id]
	if list.is_empty():
		return null
	var i := rng.randi() % list.size()
	if list.size() > 1 and i == int(last.get(id, -1)):
		i = (i + 1) % list.size()
	last[id] = i
	when[id] = clock
	count[id] = int(count.get(id, 0)) + 1
	return list[i]


## Som num ponto do mundo.
func at(id: String, pos: Vector3, db := 0.0, pitch := 1.0) -> void:
	var cam := get_viewport().get_camera_3d()
	if cam and cam.global_position.distance_to(pos) > 48.0:
		return
	var s := _pick(id)
	if s == null:
		return
	# livre; senao, o que esta mais perto do fim
	var best: AudioStreamPlayer3D = null
	var left := INF
	for a in pool:
		if not a.playing:
			best = a
			break
		var l := a.stream.get_length() - a.get_playback_position()
		if l < left:
			left = l
			best = a
	best.stream = s
	best.global_position = pos
	best.volume_db = float(SOUNDS[id][0]) + db
	best.pitch_scale = maxf(0.3, pitch * (1.0 + rng.randf_range(-1.0, 1.0) * float(SOUNDS[id][1])))
	best.play()


## Som sem lugar (gongo, flauta, susto): igual nos dois ouvidos.
func ui(id: String, db := 0.0, pitch := 1.0) -> void:
	var s := _pick(id)
	if s == null:
		return
	var best := flat[0]
	for f in flat:
		if not f.playing:
			best = f
			break
	best.stream = s
	best.volume_db = float(SOUNDS[id][0]) + db
	best.pitch_scale = pitch
	best.play()
