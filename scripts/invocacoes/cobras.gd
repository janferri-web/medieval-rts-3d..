class_name Cobras
extends RefCounted
## Fichas das cobras de invocacao. Para uma cobra nova: receita em
## tools/cobras/cobra.py (modelo e pintura), ficha aqui e, se ela tiver um golpe
## que nenhuma outra tem, a etapa dele em Cobra.

const ORDER: Array[String] = ["sucuri"]
const DATA := {
	"sucuri": {
		"name": "Sucuri", "length": 7.6, "bones": 36,
		"size": 0.8,  # aumento sobre as medidas do modelo: 7 m com a cabeca, 1,15 m de grossura
		# as mesmas medidas da receita do modelo: metros a partir do pescoco -> raio
		"girth": [[0.0, 0.32], [0.4, 0.34], [0.9, 0.43], [1.5, 0.56], [2.3, 0.67], [3.3, 0.72], [4.3, 0.7], [5.3, 0.56], [6.3, 0.34], [7.0, 0.17], [7.45, 0.07], [7.6, 0.02]],
		"cost": 60.0, "life": 35.0, "rest": 45.0,  # Essencia, segundos em campo, recarga
		"speed": 7.2, "turn": 3.4, "voice": 1.0,
		"combo": ["bote", "bote", "marreta"],  # a ordem dos ataques normais
		"skills": {"rolo": 12.0, "abraco": 8.0},  # segundos entre um uso e outro
	},
}
const SKILL_NAMES := {"rolo": "Rolo Compressor", "abraco": "Abraço Esmagador"}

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


## Arquivos que ela usa (para buscar em segundo plano enquanto a mao desce).
static func files(id: String) -> PackedStringArray:
	var o := PackedStringArray(["res://assets/characters/cobras/terra.png"])
	for n: String in [".glb", "_cor.png", "_relevo.png", "_escamas.png", "_escamas_relevo.png", "_olho.png"]:
		o.append(CobraRig.DIR % [id, id + n])
	return o
