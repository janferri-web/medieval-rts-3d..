class_name WantedProps
extends RefCounted
## Objetos das pistas: rede remendada, tubo, recibos, feixe de flechas, malote,
## matriz... Tudo desenhado aqui, uma malha por objeto, com a base na origem.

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
		"cavalete", "cavalete_novo":
			_rack(p, kind == "cavalete_novo")
		"rede":
			_heap(p)
		"envelope":
			_crate(p, Vector3(0, 0, 0), Vector3(0.62, 0.5, 0.46))
			sheet(p, Vector3(-0.1, 0.512, 0.02), 0.2, 0.13, 0.3)
			sheet(p, Vector3(0.12, 0.513, -0.03), 0.2, 0.13, -0.5)
			p.rod("couro", Vector3(-0.1, 0.51, 0.02), Vector3(-0.1, 0.522, 0.02), 0.018, 0.016, SCARLET, 8)
			p.rod("madeira", Vector3(0.45, 0, 0), Vector3(0.45, 1.9, 0), 0.035, 0.03, WOOD, 8)
			_ribbon(p, Vector3(0.45, 1.62, 0.035))
		"tubo":
			_bracket(p)
			p.rod("couro", Vector3(-0.21, 1.72, 0.06), Vector3(0.21, 1.72, 0.06), 0.045, 0.045, Color(0.26, 0.13, 0.06), 12)
			for x: float in [-0.22, 0.18]:
				p.rod("ferro", Vector3(x, 1.72, 0.06), Vector3(x + 0.04, 1.72, 0.06), 0.049, 0.049, Color(0.45, 0.3, 0.12), 12)
			_ribbon(p, Vector3(0.02, 1.7, 0.11))
		"aviso":
			p.plate("madeira", _rect(0.52, 0.68), 0.03, WOOD, 0.0, 0.0, Transform3D(Basis.IDENTITY, Vector3(0, 1.55, 0)))
			p.plate("couro", _rect(0.4, 0.54), 0.006, PAPER, 0.0, 0.0, Transform3D(Basis.IDENTITY, Vector3(0, 1.55, 0.02)))
		"recibo":
			sheet(p, Vector3(0, 0.015, 0), 0.2, 0.15, 0.6)
			p.rod("couro", Vector3(0.07, 0, 0.03), Vector3(0.09, 0.05, 0.04), 0.05, 0.03, Color(0.4, 0.38, 0.35), 7)
		"mesa":
			_table(p)
		"feixe":
			_bundle(p)
		"haste":
			_fence(p)
			_arrow(p, Vector3(0.2, 0.86, 0.06), Vector3(0.12, 0.2, 0.9), true)
			_feather(p, Vector3(-0.35, 0.98, 0.06), Vector3(0.2, 1, 0.1))
			_feather(p, Vector3(-0.27, 0.98, 0.06), Vector3(-0.1, 1, 0.1))
		"malote":
			_root(p)
		"boneco":
			_dummy(p)
		"tira":
			_fence(p)
			for i in 4:
				p.rod("couro", Vector3(0.1, 0.8 + i * 0.022, 0), Vector3(0.1, 0.822 + i * 0.022, 0), 0.052, 0.052, SCARLET.darkened(0.05 * i), 10)
			p.tubes.tube("couro", [Vector3(0.12, 0.82, 0.05), Vector3(0.17, 0.72, 0.07), Vector3(0.16, 0.6, 0.06)], [Vector2(0.024, 0.003), Vector2(0.022, 0.003), Vector2(0.012, 0.002)], [SCARLET], 6)
			p.plate("couro", _rect(0.16, 0.2), 0.006, PAPER, 0.0, 0.0, Transform3D(Basis(Vector3.RIGHT, -0.12), Vector3(0.1, 0.94, 0.058)))
		"fardos":
			for i in 6:
				_bale(p, Vector3((i % 3 - 1) * 0.72, 0.52 * (i / 3), 0), true)
		"nota":
			_crate(p, Vector3.ZERO, Vector3(0.5, 0.62, 0.4))
			sheet(p, Vector3(0, 0.632, 0), 0.24, 0.18, 0.25)
			p.rod("ferro", Vector3(0.05, 0.63, 0.04), Vector3(0.05, 0.7, 0.05), 0.006, 0.004, Color(0.2, 0.2, 0.21), 6)
		"matriz":
			_crate(p, Vector3.ZERO, Vector3(0.6, 0.45, 0.5))
			_matrix(p, Transform3D(Basis(Vector3.UP, 0.3) * Basis(Vector3.RIGHT, -PI / 2), Vector3(-0.08, 0.49, 0)))
			sheet(p, Vector3(0.18, 0.456, 0.05), 0.16, 0.21, -0.3)
			p.rod("tinta", Vector3(0.17, 0.457, 0.04), Vector3(0.17, 0.46, 0.04), 0.035, 0.03, INK, 10)
		"matriz_parede":
			p.plate("madeira", _rect(0.5, 0.62), 0.03, WOOD, 0.0, 0.0, Transform3D(Basis.IDENTITY, Vector3(0, 1.55, 0)))
			_matrix(p, Transform3D(Basis.IDENTITY, Vector3(0, 1.57, 0.035)))
	var m := SmithyProps.single(p)
	m.visibility_range_end = FAR
	return m


static func _rect(w: float, h: float) -> Array:
	return [Vector2(-w / 2, -h / 2), Vector2(w / 2, -h / 2), Vector2(w / 2, h / 2), Vector2(-w / 2, h / 2)]


## Papel deitado, com linhas de tinta.
static func sheet(p: SmithyProps.Piece, at: Vector3, w: float, h: float, turn: float) -> void:
	var b := Transform3D(Basis(Vector3.UP, turn) * Basis(Vector3.RIGHT, -PI / 2), at)
	p.plate("couro", _rect(w, h), 0.004, PAPER, 0.0, 0.0, b)
	for i in 4:
		var y := h * (0.3 - 0.17 * i)
		p.plate("couro", _rect(w * (0.72 if i < 3 else 0.4), h * 0.045), 0.002, INK.lightened(0.12), 0.0, 0.0, b * Transform3D(Basis.IDENTITY, Vector3(0, y, 0.0025)))


static func _box(p: SmithyProps.Piece, at: Vector3, size: Vector3, col: Color, turn := 0.0, kind := "madeira") -> void:
	p.plate(kind, _rect(size.x, size.y), size.z, col, 0.0, 0.0, Transform3D(Basis(Vector3.UP, turn), at))


static func _crate(p: SmithyProps.Piece, at: Vector3, s: Vector3) -> void:
	_box(p, at + Vector3(0, s.y / 2, 0), s, PALE)
	for y: float in [0.06, s.y - 0.06]:
		_box(p, at + Vector3(0, y, 0), Vector3(s.x + 0.03, 0.07, s.z + 0.03), WOOD)


static func _ribbon(p: SmithyProps.Piece, at: Vector3) -> void:
	for s: float in [-1.0, 1.0]:  # dois nos, duas pontas
		p.rod("couro", at + Vector3(s * 0.018, 0, 0), at + Vector3(s * 0.018, 0.025, 0.012), 0.016, 0.013, SCARLET, 7)
		p.tubes.tube("couro", [at, at + Vector3(s * 0.05, -0.1, 0.02), at + Vector3(s * 0.045, -0.2 - 0.05 * s, 0.015)], [Vector2(0.014, 0.003), Vector2(0.013, 0.003), Vector2(0.007, 0.002)], [SCARLET], 6)


static func _bracket(p: SmithyProps.Piece) -> void:
	_box(p, Vector3(0, 1.64, 0), Vector3(0.62, 0.035, 0.26), WOOD)
	for x: float in [-0.24, 0.24]:
		p.rod("madeira", Vector3(x, 1.4, -0.1), Vector3(x, 1.63, 0.08), 0.018, 0.018, WOOD, 6)
		p.rod("madeira", Vector3(x, 0, -0.1), Vector3(x, 1.63, -0.1), 0.03, 0.028, WOOD, 6)


## Cavalete de redes. A rede remendada tem tres voltas de corda azul no no.
static func _rack(p: SmithyProps.Piece, whole: bool) -> void:
	for x: float in [-0.95, 0.95]:
		p.rod("madeira", Vector3(x, 0, 0.28), Vector3(x, 1.75, 0), 0.035, 0.03, WOOD, 7)
		p.rod("madeira", Vector3(x, 0, -0.28), Vector3(x, 1.75, 0), 0.035, 0.03, WOOD, 7)
	p.rod("madeira", Vector3(-1.1, 1.7, 0), Vector3(1.1, 1.7, 0), 0.03, 0.03, WOOD.lightened(0.06), 8)
	var long := 1.25 if whole else 0.95
	for i in 13:  # malha: fios cruzados
		var x := -0.84 + i * 0.14
		for s: float in [-1.0, 1.0]:
			var x2 := clampf(x + s * 0.3, -0.9, 0.9)
			p.rod("couro", Vector3(x, 1.7, 0.035), Vector3(x2, 1.7 - long, 0.1 + 0.02 * sin(i)), 0.0055, 0.0055, ROPE, 4)
	for y: float in [0.3, 0.62, 0.92]:
		p.rod("couro", Vector3(-0.9, 1.7 - y * long, 0.075), Vector3(0.9, 1.7 - y * long, 0.075), 0.0055, 0.0055, ROPE.darkened(0.1), 4)
	_knot(p, Vector3(0.28, 1.28, 0.09))


static func _knot(p: SmithyProps.Piece, at: Vector3) -> void:
	for i in 3:
		p.rod("couro", at + Vector3(-0.035 + i * 0.026, -0.03, 0), at + Vector3(-0.055 + i * 0.026, 0.03, 0.012), 0.013, 0.013, INDIGO.lightened(0.12), 7)
	p.rod("couro", at + Vector3(-0.1, -0.05, 0), at + Vector3(0.09, 0.03, 0), 0.008, 0.008, INDIGO.lightened(0.2), 6)


static func _heap(p: SmithyProps.Piece) -> void:
	p.lathe("couro", [Vector2(0.0, 0.0), Vector2(0.46, 0.005), Vector2(0.43, 0.08), Vector2(0.27, 0.17), Vector2(0.0, 0.21)], ROPE.darkened(0.35), 12, 0.8)
	for i in 16:
		var a := TAU * i / 16.0
		p.tube("couro", [Vector3(cos(a) * 0.5, 0.015, sin(a) * 0.4), Vector3(cos(a + 0.5) * 0.3, 0.17, sin(a + 0.5) * 0.24), Vector3(cos(a + 1.2) * 0.08, 0.22, sin(a + 1.2) * 0.07)], [0.007, 0.007, 0.007], ROPE, 4)
	_knot(p, Vector3(0.14, 0.23, 0.1))
	for i in 3:  # chumbos
		p.rod("ferro", Vector3(-0.4 + i * 0.1, 0.02, 0.38), Vector3(-0.36 + i * 0.1, 0.03, 0.4), 0.02, 0.02, Color(0.25, 0.26, 0.28), 7)
	sheet(p, Vector3(-0.2, 0.19, 0.22), 0.16, 0.12, 0.5)


## Mesa de cobranca: tabua sobre dois barris, recibos e uma caneca de moedas.
static func _table(p: SmithyProps.Piece) -> void:
	for x: float in [-0.6, 0.6]:
		p.lathe("madeira", [Vector2(0.0, 0.0), Vector2(0.2, 0.002), Vector2(0.255, 0.33), Vector2(0.2, 0.68), Vector2(0.0, 0.685)].map(func(v: Vector2) -> Vector2: return v), PALE, 14)
		for y: float in [0.1, 0.52]:
			p.rod("ferro", Vector3(x, y, 0), Vector3(x, y + 0.03, 0), 0.001, 0.001, INK, 4)
	_box(p, Vector3(0, 0.72, 0), Vector3(1.75, 0.045, 0.62), WOOD)
	sheet(p, Vector3(-0.3, 0.745, 0.08), 0.24, 0.17, 0.2)
	sheet(p, Vector3(0.02, 0.746, 0.05), 0.24, 0.17, -0.16)
	p.lathe("ferro", [Vector2(0.0, 0.743), Vector2(0.05, 0.744), Vector2(0.045, 0.84), Vector2(0.0, 0.8)], Color(0.35, 0.33, 0.3), 12)


static func _arrow(p: SmithyProps.Piece, at: Vector3, way: Vector3, pale := false) -> void:
	var w := way.normalized()
	p.rod("madeira", at, at + w * 0.75, 0.0065, 0.0065, Color(0.5, 0.36, 0.2), 6)
	p.rod("ferro", at - w * 0.05, at, 0.001, 0.009, Color(0.3, 0.3, 0.32), 5)
	for i in 3:
		var o := w.cross(Vector3.UP if absf(w.y) < 0.9 else Vector3.RIGHT).normalized().rotated(w, TAU * i / 3.0)
		p.tubes.tube("couro", [at + w * 0.6 + o * 0.014, at + w * 0.74 + o * 0.016], [Vector2(0.018, 0.002), Vector2(0.018, 0.002)], [Color(0.75, 0.7, 0.58) if pale or i == 0 else Color(0.2, 0.13, 0.08)], 4)


static func _bundle(p: SmithyProps.Piece) -> void:
	p.lathe("madeira", [Vector2(0.0, 0.0), Vector2(0.17, 0.002), Vector2(0.2, 0.5), Vector2(0.17, 0.51), Vector2(0.0, 0.3)], PALE, 12)
	for i in 9:
		var a := TAU * i / 9.0
		_arrow(p, Vector3(cos(a) * 0.05, 0.2, sin(a) * 0.05), Vector3(cos(a) * 0.14, 1.0, sin(a) * 0.14), true)


static func _feather(p: SmithyProps.Piece, at: Vector3, way: Vector3) -> void:
	var w := way.normalized()
	for k in 5:
		p.tubes.tube("couro", [at + w * 0.05 * k, at + w * (0.05 * k + 0.052)], [Vector2(0.024 - 0.002 * k, 0.003), Vector2(0.023 - 0.0025 * k, 0.003)], [Color(0.72, 0.66, 0.54) if k % 2 else Color(0.18, 0.12, 0.08)], 6)


static func _fence(p: SmithyProps.Piece) -> void:
	for x: float in [-0.95, 0.1, 1.1]:
		p.rod("madeira", Vector3(x, -0.25, 0), Vector3(x, 1.12, 0), 0.05, 0.045, WOOD.lightened(0.07), 7)
	for y: float in [0.45, 0.9]:
		p.rod("madeira", Vector3(-1.15, y, 0.02), Vector3(1.3, y + 0.03, 0.02), 0.034, 0.03, PALE.darkened(0.12), 6)
	_box(p, Vector3(-0.62, 0.92, 0.05), Vector3(0.1, 0.025, 0.02), Color(0.8, 0.74, 0.6))  # entalhe claro


## Malote sob a raiz: uma bolsa de couro e duas penas que apontam para ela.
static func _root(p: SmithyProps.Piece) -> void:
	for a: Array in [[Vector3(-0.8, 0, 0.2), Vector3(-0.35, 0.42, 0.0), Vector3(0.3, 0.38, -0.1), Vector3(0.8, -0.05, 0.05)], [Vector3(-0.5, -0.05, -0.35), Vector3(-0.1, 0.3, -0.2), Vector3(0.45, 0.24, -0.3), Vector3(0.75, -0.05, -0.5)]]:
		p.tube("madeira", a, [0.07, 0.1, 0.09, 0.05], WOOD.darkened(0.15), 8)
	_box(p, Vector3(0.02, 0.13, 0.08), Vector3(0.42, 0.26, 0.15), Color(0.3, 0.17, 0.08), 0.15, "couro")
	_box(p, Vector3(0.03, 0.2, 0.165), Vector3(0.43, 0.12, 0.02), Color(0.24, 0.13, 0.06), 0.15, "couro")
	p.rod("ferro", Vector3(0.05, 0.15, 0.17), Vector3(0.05, 0.15, 0.185), 0.018, 0.018, Color(0.45, 0.32, 0.13), 8)
	_feather(p, Vector3(-0.35, 0.02, 0.75), Vector3(0.7, 0.12, -1.0))
	_feather(p, Vector3(0.45, 0.02, 0.8), Vector3(-0.6, 0.12, -1.0))


static func _dummy(p: SmithyProps.Piece) -> void:
	p.rod("madeira", Vector3(0, -0.2, 0), Vector3(0, 1.75, 0), 0.05, 0.045, WOOD, 8)
	p.rod("madeira", Vector3(-0.5, 1.3, 0), Vector3(0.5, 1.3, 0), 0.032, 0.032, WOOD, 7)
	p.lathe("couro", [Vector2(0.0, 0.72), Vector2(0.17, 0.74), Vector2(0.21, 1.1), Vector2(0.2, 1.36), Vector2(0.08, 1.46), Vector2(0.0, 1.47)], Color(0.56, 0.43, 0.2), 12, 0.8)
	p.lathe("couro", [Vector2(0.0, 1.5), Vector2(0.1, 1.52), Vector2(0.12, 1.64), Vector2(0.08, 1.75), Vector2(0.0, 1.77)], Color(0.6, 0.47, 0.24), 10)
	for y: float in [0.85, 1.05, 1.28]:
		p.lathe("couro", [Vector2(0.0, y), Vector2(0.213, y + 0.002), Vector2(0.213, y + 0.025), Vector2(0.0, y + 0.027)], ROPE.darkened(0.2), 12, 0.8)
	# o corte vem do lado oposto ao de um destro
	p.rod("couro", Vector3(0.19, 1.34, 0.1), Vector3(-0.1, 0.94, 0.19), 0.011, 0.016, INK, 5)
	p.tubes.tube("couro", [Vector3(0.05, 0.5, 0.05), Vector3(0.09, 0.38, 0.07), Vector3(0.07, 0.27, 0.06)], [Vector2(0.024, 0.003), Vector2(0.02, 0.003), Vector2(0.01, 0.002)], [SCARLET], 6)


static func _bale(p: SmithyProps.Piece, at: Vector3, marked: bool) -> void:
	_box(p, at + Vector3(0, 0.25, 0), Vector3(0.66, 0.48, 0.5), Color(0.55, 0.47, 0.32), 0.0, "couro")
	for x: float in [-0.18, 0.18]:
		_box(p, at + Vector3(x, 0.25, 0), Vector3(0.025, 0.495, 0.515), ROPE.darkened(0.35), 0.0, "couro")
	if marked:
		p.rod("tinta", at + Vector3(0, 0.27, 0.25), at + Vector3(0, 0.27, 0.256), 0.08, 0.08, INDIGO, 14)
		p.rod("tinta", at + Vector3(0, 0.27, 0.25), at + Vector3(0, 0.27, 0.258), 0.05, 0.05, Color(0.6, 0.52, 0.36), 14)


## Matriz de madeira que imita o selo: dois riscos em relevo, cheios de tinta.
static func _matrix(p: SmithyProps.Piece, at: Transform3D) -> void:
	p.plate("madeira", _rect(0.3, 0.36), 0.05, PALE.darkened(0.1), 0.0, 0.0, at)
	var ring: Array = []
	for i in 20:
		ring.append(Vector2(cos(TAU * i / 20.0), sin(TAU * i / 20.0)) * 0.11)
	p.plate("tinta", ring, 0.02, INK, 0.0, 0.0, at * Transform3D(Basis.IDENTITY, Vector3(0, 0, 0.028)))
	for c: Array in [[-0.025, 0.15], [0.035, 0.09]]:
		p.plate("tinta", _rect(0.012, c[1]), 0.02, SCARLET.lightened(0.1), 0.0, 0.0, at * Transform3D(Basis(Vector3.BACK, -0.6), Vector3(c[0], 0, 0.034)))
