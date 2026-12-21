class_name Throwables
## Armas de arremesso: kunais e shurikens.
## Modelos (Meshy): kunai com a ponta em +X; shuriken deitada no plano XZ.

const DIR := "res://assets/weapons/throw/"

## kind: "kunai" voa de ponta; "shuriken" voa girando deitada.
## anim: "forte" (arremesso por cima, mao esquerda) ou "rapido" (jab da mao esquerda).
## grip: ponto do modelo que fica na mao. tip: distancia do centro ate a ponta. power: forca do golpe (dano = power x 20).
const ITEMS := {
	"kunai_pequena": {"name": "Kunai Pequena", "kind": "kunai", "max": 12, "power": 0.6, "speed": 24.0,
		"anim": "rapido", "grip": Vector3(-0.045, 0, 0), "hit_r": 0.03, "tip": 0.103},
	"kunai_classica": {"name": "Kunai Clássica", "kind": "kunai", "max": 8, "power": 1.1, "speed": 21.0,
		"anim": "forte", "grip": Vector3(-0.02, 0, 0), "hit_r": 0.04, "tip": 0.174},
	"shuriken_4": {"name": "Shuriken 4 Pontas", "kind": "shuriken", "max": 15, "power": 0.5, "speed": 22.0,
		"anim": "rapido", "grip": Vector3(-0.038, 0, 0), "hit_r": 0.06, "tip": 0.05},
	"shuriken_8": {"name": "Shuriken 8 Pontas (leque de 3)", "kind": "shuriken", "max": 18, "power": 0.45, "speed": 22.0,
		"anim": "rapido", "grip": Vector3(-0.034, 0, 0), "hit_r": 0.05, "tip": 0.045, "fan": 3},
	"shuriken_gigante": {"name": "Shuriken Gigante", "kind": "shuriken", "max": 3, "power": 2.6, "speed": 15.0,
		"anim": "forte", "grip": Vector3(-0.07, 0, 0), "hit_r": 0.3, "tip": 0.3, "pierce": true, "spin": 16.0},
}
const ORDER := ["kunai_pequena", "kunai_classica", "shuriken_4", "shuriken_8", "shuriken_gigante"]


static func model(id: String) -> Node3D:
	return load(DIR + id + ".glb").instantiate()
