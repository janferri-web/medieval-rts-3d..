class_name QuayDecor
extends RefCounted
## R4: o pe do muro do cais. Pedras baixas, capim, raizes e algas crescem ao
## longo de todo o muro; o grupo em volta da passagem inundada e so mais um
## deles. Nada marca a entrada: quem a acha e quem muda de angulo.

const WALL := RiverDecor.QUAY_FACE
## Medidas da boca: x a partir do centro, z a partir da face do muro.
const STONES := [[-2.36, -0.055, 0.54, 0.84, 23.0], [-1.85, -0.028, 1.05, 0.44, -36.0], [2.13, -0.045, 0.58, 0.56, -61.0], [3.51, -0.05, 0.36, 0.71, 145.0]]
const GRASS := [[-1.95, 0.424, 0.9, 157.0], [-2.12, 1.28, 1.12, 190.0], [-2.99, 0.59, 0.66, 139.0], [2.54, 0.317, 0.81, -161.0], [2.86, 0.7, 0.98, 142.0]]
const ROOT := [-2.2, 1.67, 1.08]
const ALGAE := [[-2.93, 0.69, 0.41], [1.86, 0.49, 0.34], [3.14, 0.88, 0.52]]
const CHUNK := 34.0

var d: RiverDecor
var v: Abrigo
var lots := {}  # "tipo/trecho" -> transformacoes


func _init(decor: RiverDecor) -> void:
	d = decor
	v = d.v
	var g := Abrigo.GATE_X
	for e: Array in STONES:
		_stone(g + e[0], WALL + e[2], e[3], deg_to_rad(e[4]), e[1])
	for e: Array in GRASS:
		_tuft(g + e[0], WALL + e[1], e[2], deg_to_rad(e[3]))
	_root(g + ROOT[0], v.ground(g + ROOT[0], WALL + 0.3) + ROOT[1] + 0.27, ROOT[2], 0.0)
	for e: Array in ALGAE:
		_alga(g + e[0], v.ground(g + e[0], WALL + 0.3) + float(e[1]), e[2])
	_along()
	var stone := RiverProps.relic("r1_pedra_rio", {"tint": Vector3(0.78, 0.83, 0.82), "keep": 0.35, "moss": 0.34, "dirt": 0.45})
	var bark := RiverProps.relic("r3_raizes_arco", {"tint": Vector3(0.95, 0.8, 0.68), "keep": 0.8, "moss": 0.1, "dirt": 0.4})
	for key: String in lots:
		match key.get_slice("/", 0):
			"pedra": d._multi(RiverProps.mesh("r1_pedra_rio"), lots[key], stone, 60.0)
			"capim0", "capim1": d._multi(RiverProps.ribbon_grass(9, 3, 1) if key[5] == "0" else RiverProps.ribbon_grass(8, 3, 2), lots[key], RiverProps.low_weed(), 42.0, false)
			"raiz": d._multi(RiverProps.mesh("r3_raizes_arco"), lots[key], bark, 42.0)
			"alga": d._multi(RiverProps.hanging_weed(), lots[key], RiverProps.weed(), 42.0, false)


## O resto do muro, com a mesma mistura e o mesmo espacamento irregular.
func _along() -> void:
	var r := RandomNumberGenerator.new()
	r.seed = 61
	var x := -76.0
	while x < 78.0:
		x += r.randf_range(3.6, 7.2)
		if absf(x - Abrigo.GATE_X) < 6.4 or not _wall_free(x, 1.8):
			continue
		var side := 1.0 if r.randf() < 0.5 else -1.0
		_stone(x, WALL + r.randf_range(0.42, 0.62), r.randf_range(0.5, 0.95), r.randf() * TAU, -0.05)
		if r.randf() < 0.55:
			_stone(x + side * r.randf_range(0.8, 1.2), WALL + r.randf_range(0.7, 1.15), r.randf_range(0.36, 0.55), r.randf() * TAU, -0.03)
		for i in r.randi_range(2, 4):
			_tuft(x + r.randf_range(-1.5, 1.5), WALL + r.randf_range(0.32, 1.3), r.randf_range(0.6, 1.15), r.randf() * TAU)
		if r.randf() < 0.45:
			_root(x + r.randf_range(-0.8, 0.8), v.ground(x, WALL + 0.3) + r.randf_range(1.5, 2.2), r.randf_range(0.8, 1.15), r.randf_range(-0.1, 0.1))
		for i in r.randi_range(0, 2):
			_alga(x + r.randf_range(-1.7, 1.7), v.ground(x, WALL + 0.3) + r.randf_range(0.45, 1.1), r.randf_range(0.32, 0.55))


## As escadas do cais ficam livres.
static func _wall_free(x: float, room: float) -> bool:
	for s: Array in Abrigo.STAIRS:
		var a: float = s[0]
		if x > minf(a - 2.0, a + s[1] * 12.0) - room and x < maxf(a + 2.0, a + s[1] * 12.0) + room:
			return false
	return true


func _add(kind: String, t: Transform3D) -> void:
	var key := "%s/%d" % [kind, floori(t.origin.x / CHUNK)]
	if not lots.has(key):
		lots[key] = []
	lots[key].append(t)


func _stone(x: float, z: float, s: float, yaw: float, sink: float) -> void:
	var t := Transform3D(Basis(Vector3.UP, yaw) * Basis.from_scale(Vector3.ONE * s * 1.2 / RiverProps.mesh("r1_pedra_rio").get_aabb().size.x), Vector3(x, v.ground(x, z) + sink, z))
	_add("pedra", t)
	if s > 0.5:
		d._hull(RiverProps.mesh("r1_pedra_rio"), t)


func _tuft(x: float, z: float, s: float, yaw: float) -> void:
	var h := s * 0.757
	for i in 2:  # duas touceiras juntas: a de tras mais baixa
		var k := h * (1.0 - 0.28 * i)
		_add("capim%d" % i, Transform3D(Basis(Vector3.UP, yaw + 1.3 * i) * Basis.from_scale(Vector3(h * 0.8, k, h * 0.8)), Vector3(x - 0.07 * i, v.ground(x, z) - 0.02, z + 0.05 * i)))


## O no encosta na junta e as pontas se afastam um pouco da pedra.
func _root(x: float, y: float, s: float, roll: float) -> void:
	_add("raiz", Transform3D((Basis(Vector3.BACK, roll) * Basis(Vector3.RIGHT, deg_to_rad(-12.0))).scaled(Vector3.ONE * s), Vector3(x, y, WALL - 0.05)))


func _alga(x: float, y: float, s: float) -> void:
	_add("alga", Transform3D(Basis(Vector3.RIGHT, deg_to_rad(-14.0)).scaled(Vector3.ONE * s), Vector3(x, y, WALL + 0.01)))
