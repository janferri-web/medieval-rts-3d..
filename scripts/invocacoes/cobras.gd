class_name Cobras
extends RefCounted
## Fichas das cobras de invocacao. Para uma cobra nova: receita em
## tools/cobras/cobra.py (modelo e pintura), ficha aqui e, se ela tiver um golpe
## que nenhuma outra tem, a etapa dele em Cobra.

const ORDER: Array[String] = ["sucuri", "mamba", "coral"]
const DATA := {
	"sucuri": {
		"name": "Sucuri", "length": 7.6, "bones": 36,
		"size": 0.8,  # aumento sobre as medidas do modelo: 7 m com a cabeca, 1,15 m de grossura
		# as mesmas medidas da receita do modelo: metros a partir do pescoco -> raio
		"girth": [[0.0, 0.32], [0.4, 0.34], [0.9, 0.43], [1.5, 0.56], [2.3, 0.67], [3.3, 0.72], [4.3, 0.7], [5.3, 0.56], [6.3, 0.34], [7.0, 0.17], [7.45, 0.07], [7.6, 0.02]],
		"cost": 60.0, "life": 35.0, "rest": 45.0,  # Essencia, segundos em campo, recarga
		"speed": 7.2, "turn": 3.4, "voice": 1.0,
		"wave": [0.66, 5.0],  # o serpentear: metros para cada lado, metros por volta
		"first": "abraco",
		"hole": 4.5,  # largura da terra arrebentada
		"combo": ["bote", "bote", "marreta"],  # a ordem dos ataques normais
		"skills": {"rolo": 12.0, "abraco": 8.0},  # segundos entre um uso e outro
		"color": Color(0.72, 0.84, 0.36),
	},
	"mamba": {
		"name": "Mamba-negra", "length": 6.0, "bones": 36,
		"size": 0.5,  # 3,5 m com a cabeca: metade da sucuri, e bem mais fina
		"girth": [[0.0, 0.205], [0.35, 0.2], [0.9, 0.225], [1.7, 0.27], [2.7, 0.285], [3.6, 0.265], [4.5, 0.2], [5.2, 0.125], [5.7, 0.06], [6.0, 0.02]],
		"cost": 60.0, "life": 30.0, "rest": 45.0,
		"speed": 13.0, "turn": 8.0, "voice": 1.35,
		"wave": [0.60, 4.4],
		"first": "rajada",
		"hole": 2.3,
		"combo": ["picada"],
		"skills": {"rajada": 9.0, "chuva": 11.0},
		"color": Color(0.62, 0.95, 0.30),  # o verde do veneno
		"tongue": 0.62, "tongue_up": 0.11, "glow": 0.22, "eye": 1.8, "scales": "sucuri",
	},
	"coral": {
		"name": "Cobra-coral", "length": 5.2, "bones": 30,
		"size": 0.66,  # 4 m com a cabeca
		"girth": [[0.0, 0.205], [0.35, 0.205], [0.9, 0.225], [1.8, 0.25], [3.0, 0.25], [3.9, 0.22], [4.5, 0.16], [4.9, 0.1], [5.1, 0.055], [5.2, 0.012]],
		"cost": 60.0, "life": 32.0, "rest": 45.0,
		"speed": 11.0, "turn": 7.5, "voice": 1.25,
		"wave": [0.62, 3.6],
		"first": "ninhada",
		"hole": 2.5,
		"combo": ["salto"],
		"skills": {"ninhada": 15.0, "roda": 9.0},
		"color": Color(0.98, 0.40, 0.26),
		"glow": 0.20, "eye": 1.5, "scales": "sucuri",
		"young": "coral_mini",
	},
	# Filhote da ninhada: nao se invoca sozinho (ver Filhote)
	"coral_mini": {
		"name": "Filhote de coral", "length": 3.3, "bones": 14,
		"size": 0.36,  # 1,5 m
		"girth": [[0.0, 0.215], [0.3, 0.22], [0.9, 0.26], [1.7, 0.27], [2.3, 0.22], [2.8, 0.14], [3.1, 0.075], [3.3, 0.012]],
		"speed": 9.5, "wave": [0.75, 4.0],
		"scales": "sucuri", "skin": "coral",
	},
}
const SKILL_NAMES := {"rolo": "Rolo Compressor", "abraco": "Abraço Esmagador", "rajada": "Rajada Negra", "chuva": "Chuva de Veneno", "ninhada": "Ninhada Coral", "roda": "Roda Coral"}

static var _girth := {}


## Raio do corpo do pescoco (0) a ponta da cauda (1).
static func girth(id: String) -> Curve:
	if not _girth.has(id):
		var c := Curve.new()
		var d: Dictionary = DATA[id]
		for p: Array in d["girth"]:
			c.add_point(Vector2(p[0] / d["length"], p[1]))
		c.bake_resolution = 64
		c.bake()
		_girth[id] = c
	return _girth[id]


## Caminho de um arquivo dela; a pintura e as escamas podem ser as de outra cobra.
static func file(id: String, end: String) -> String:
	if end.begins_with("_escamas"):
		id = DATA[id].get("scales", id)
	elif end.begins_with("_"):
		id = DATA[id].get("skin", id)
	return CobraRig.DIR % [id, id + end]


## Arquivos que ela usa (para buscar em segundo plano enquanto a mao desce).
static func files(id: String) -> PackedStringArray:
	var o := PackedStringArray(["res://assets/characters/cobras/terra.png"])
	for n: String in [".glb", "_cor.png", "_relevo.png", "_escamas.png", "_escamas_relevo.png", "_olho.png"]:
		o.append(file(id, n))
	if DATA[id].has("young"):
		o.append(file(DATA[id]["young"], ".glb"))
	return o
