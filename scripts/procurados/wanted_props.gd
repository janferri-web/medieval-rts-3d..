class_name WantedProps
extends RefCounted
## Pecas do quadro da guarda: cores, caixas e a matriz do Copista na parede.

const PAPER := Color(0.78, 0.7, 0.52)
const WOOD := Color(0.25, 0.155, 0.085)
const PALE := Color(0.44, 0.31, 0.18)
const ROPE := Color(0.5, 0.4, 0.24)
const INDIGO := Color(0.07, 0.12, 0.33)
const SCARLET := Color(0.5, 0.03, 0.035)
const INK := Color(0.05, 0.04, 0.045)
const WINE := Color(0.24, 0.03, 0.05)

const FAR := 55.0


static func build(kind: String) -> Node3D:
	var p := SmithyProps.Piece.new()
	match kind:
		"matriz_parede":
			p.plate("madeira", _rect(0.5, 0.62), 0.03, WOOD, 0.0, 0.0, Transform3D(Basis.IDENTITY, Vector3(0, 1.55, 0)))
			_matrix(p, Transform3D(Basis.IDENTITY, Vector3(0, 1.57, 0.035)))
	var m := SmithyProps.single(p)
	m.visibility_range_end = FAR
	return m


static func _rect(w: float, h: float) -> Array:
	return [Vector2(-w / 2, -h / 2), Vector2(w / 2, -h / 2), Vector2(w / 2, h / 2), Vector2(-w / 2, h / 2)]


static func _box(p: SmithyProps.Piece, at: Vector3, size: Vector3, col: Color, turn := 0.0, kind := "madeira") -> void:
	p.plate(kind, _rect(size.x, size.y), size.z, col, 0.0, 0.0, Transform3D(Basis(Vector3.UP, turn), at))


static func _matrix(p: SmithyProps.Piece, at: Transform3D) -> void:
	p.plate("madeira", _rect(0.3, 0.36), 0.05, PALE.darkened(0.1), 0.0, 0.0, at)
	var ring: Array = []
	for i in 20:
		ring.append(Vector2(cos(TAU * i / 20.0), sin(TAU * i / 20.0)) * 0.11)
	p.plate("tinta", ring, 0.02, INK, 0.0, 0.0, at * Transform3D(Basis.IDENTITY, Vector3(0, 0, 0.028)))
	for c: Array in [[-0.025, 0.15], [0.035, 0.09]]:
		p.plate("tinta", _rect(0.012, c[1]), 0.02, SCARLET.lightened(0.1), 0.0, 0.0, at * Transform3D(Basis(Vector3.BACK, -0.6), Vector3(c[0], 0, 0.034)))
