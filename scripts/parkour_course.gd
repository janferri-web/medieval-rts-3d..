class_name ParkourCourse
extends StaticBody3D
## Obstaculos de TESTE do parkour: ao lado da estrada no comeco do mapa sombrio
## e, com outra lista, na pista do dojo (Modo Teste).
## Ficam num arquivo separado para nao mexer no mapa: para tirar, basta apagar
## a chamada em game.gd.

const STONE := Color(0.36, 0.38, 0.42)
const WOOD := Color(0.4, 0.27, 0.15)

## [nome, x, z, largura, altura, fundura, so_a_laje (vao embaixo)]
const BLOCKS := [
	["muro_baixo", -2.6, 7.0, 2.4, 0.9, 0.4, false],
	["muro_2m", -2.8, 12.0, 2.8, 2.2, 2.0, false],
	["muro_3m", -2.8, 22.5, 2.8, 3.4, 2.0, false],
	["laje", 6.8, 12.0, 2.4, 3.2, 2.0, true],
	["degrau", 7.4, 19.0, 2.6, 2.4, 2.0, false],
	["torre", 7.4, 21.0, 2.6, 4.8, 2.0, false],
]

var spots := {}  # nome -> {"front": meio da face virada para o inicio, "top": altura do alto}


## Sem mapa (dojo) o chao e plano, na altura 0.
func build(valley: Valley, blocks := BLOCKS) -> void:
	for d: Array in blocks:
		var x: float = d[1]
		var z: float = d[2]
		var w: float = d[3]
		var h: float = d[4]
		var depth: float = d[5]
		var ground := valley.ground(x, z) if valley else 0.0
		var top := ground + h
		var low := 0.0 if d[6] else 0.6  # enterra um pouco: o chao nao e liso
		var size := Vector3(w, 0.3, depth) if d[6] else Vector3(w, h + low, depth)
		var at := Vector3(x, top - size.y / 2.0, z + depth / 2.0)
		_box(size, at, WOOD if h < 1.0 or d[6] else STONE)
		if d[6]:  # postes atras, para a frente ficar livre
			for side in [-1.0, 1.0]:
				_box(Vector3(0.2, h, 0.2), Vector3(x + side * (w / 2.0 - 0.1), ground + h / 2.0 - 0.3, z + depth - 0.1), WOOD)
		spots[d[0]] = {"front": Vector3(x, ground, z), "top": top}
	if valley == null:
		return
	for z: float in [8.0, 18.0]:
		var lamp := OmniLight3D.new()
		lamp.light_color = Color(1.0, 0.82, 0.55)
		lamp.light_energy = 1.4
		lamp.omni_range = 11.0
		lamp.position = Vector3(1.0, valley.ground(1.0, z) + 4.5, z)
		add_child(lamp)


func _box(size: Vector3, at: Vector3, color: Color) -> void:
	var shape := CollisionShape3D.new()
	var b := BoxShape3D.new()
	b.size = size
	shape.shape = b
	shape.position = at
	add_child(shape)
	var mesh := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = size
	mesh.mesh = bm
	var mat := StandardMaterial3D.new()
	mat.albedo_color = color
	mat.roughness = 0.9
	mesh.material_override = mat
	mesh.position = at
	add_child(mesh)
	# fio claro na borda de cima: onde as maos pegam
	var edge := MeshInstance3D.new()
	var em := BoxMesh.new()
	em.size = Vector3(size.x + 0.04, 0.06, size.z + 0.04)
	edge.mesh = em
	var lm := StandardMaterial3D.new()
	lm.albedo_color = color.lightened(0.45)
	edge.material_override = lm
	edge.position = at + Vector3(0, size.y / 2.0 - 0.03, 0)
	add_child(edge)
