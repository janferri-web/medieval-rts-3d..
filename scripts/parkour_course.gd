class_name ParkourCourse
extends StaticBody3D
## Obstaculos de TESTE do parkour: a pista do dojo (Modo Teste, scripts/arena/).

const STONE := Color(0.36, 0.38, 0.42)
const WOOD := Color(0.4, 0.27, 0.15)

var spots := {}  # nome -> {"front": meio da face virada para o inicio, "top": altura do alto}


## blocks: [nome, x, z, largura, altura, fundura, so_a_laje (vao embaixo)]. Chao na altura 0.
func build(blocks: Array) -> void:
	for d: Array in blocks:
		var x: float = d[1]
		var z: float = d[2]
		var w: float = d[3]
		var h: float = d[4]
		var depth: float = d[5]
		var ground := 0.0
		var top := ground + h
		var low := 0.0 if d[6] else 0.6  # enterra um pouco: o chao nao e liso
		var size := Vector3(w, 0.3, depth) if d[6] else Vector3(w, h + low, depth)
		var at := Vector3(x, top - size.y / 2.0, z + depth / 2.0)
		_box(size, at, WOOD if h < 1.0 or d[6] else STONE)
		if d[6]:  # postes atras, para a frente ficar livre
			for side in [-1.0, 1.0]:
				_box(Vector3(0.2, h, 0.2), Vector3(x + side * (w / 2.0 - 0.1), ground + h / 2.0 - 0.3, z + depth - 0.1), WOOD)
		spots[d[0]] = {"front": Vector3(x, ground, z), "top": top}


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
