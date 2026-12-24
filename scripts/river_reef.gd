class_name RiverReef
extends Node3D
## Jardim de corais no rio inteiro: montes de recife cobertos de corais,
## anemonas e algas, forracao cheia no fundo e um caminho de areia serpenteando
## no meio. Tudo sem colisao e em blocos, para o celular nao pesar.

const CHUNK := 18.0
const SPACING := 4.8  # um monte a cada tantos metros
## Cores por tema: cada mancha do rio usa uma familia, para nao virar confete.
const THEMES := [
	[Color(1.0, 0.4, 0.1), Color(0.93, 0.13, 0.18), Color(1.0, 0.72, 0.08), Color(1.0, 0.36, 0.52)],  # fogo
	[Color(0.62, 0.22, 0.92), Color(0.96, 0.14, 0.66), Color(0.18, 0.42, 1.0), Color(0.74, 0.52, 1.0)],  # violeta
	[Color(0.04, 0.82, 0.74), Color(0.56, 0.9, 0.16), Color(1.0, 0.86, 0.12), Color(0.14, 0.68, 1.0)],  # lagoa
]
const GREENS := [Color(0.1, 0.6, 0.28), Color(0.3, 0.7, 0.14), Color(0.7, 0.58, 0.1), Color(0.04, 0.5, 0.42), Color(0.66, 0.1, 0.28)]
const ROCKS := [Color(0.36, 0.28, 0.4), Color(0.42, 0.32, 0.3), Color(0.24, 0.34, 0.36), Color(0.5, 0.36, 0.42)]

var d: RiverDecor
var v: Abrigo
var count := {}  # tipo -> quantas copias
var placed: Array = []  # [tipo, transformacao] de tudo (os testes conferem)
var rnd := RandomNumberGenerator.new()
var hue := FastNoiseLite.new()
var _lists := {}  # [tipo, bloco] -> [transformacao, cor]
var _crust := {}  # bloco -> [transformacao, cor]: o chao colorido sob os montes


func setup(decor: RiverDecor) -> void:
	d = decor
	v = d.v
	name = "Recife do rio"
	rnd.seed = 909
	hue.seed = 4
	hue.frequency = 0.022
	_mounds()
	_floor()
	_boulders()
	_flush()


## Meio do caminho de areia, em w, para cada x.
static func path_w(x: float) -> float:
	return 31.0 + 9.0 * sin(x * 0.06) + 3.0 * sin(x * 0.17)


## Que parte da altura cabe aqui: 0 = nao plantar, 1 = livre.
func allow(q: Vector2) -> float:
	var w := q.y + Abrigo.shore(q.x)
	if w < 1.3 or w > 61.0 or q.x < -119.5 or q.x > 145.5:
		return 0.0
	if absf(q.x - Abrigo.GATE_X) < 5.5 and w < 10.0:
		return 0.0  # a boca escondida do cais continua discreta
	if absf(q.x) < 4.5 and absf(w - snappedf(w, RiverNature.PIER)) < 1.9:
		return 0.0  # pilares da ponte
	if q.distance_to(Vector2(RiverDecor.CART.x, RiverDecor.CART.y)) < 4.2 or q.distance_to(Vector2(RiverDecor.ARCH.origin.x, RiverDecor.ARCH.origin.z)) < 3.4:
		return 0.0
	if q.distance_to(Vector2(RiverDecor.LOG.x, RiverDecor.LOG.y)) < 2.2 or q.distance_to(Vector2(45.6, 50.6)) < 2.0:
		return 0.0
	for e: Array in [["navio", 4.2, 11.0], ["templo", 7.0, 5.8]]:
		var p: Vector3 = (v.built[e[0]] as Transform3D).affine_inverse() * Vector3(q.x, -3.5, q.y)
		if absf(p.x) < float(e[1]) and absf(p.z) < float(e[2]):
			return 0.0
	if q.distance_to(Vector2(-94.0, -6.0)) < 8.0:
		return 0.35
	for s: Array in Abrigo.STAIRS:
		if absf(q.x - float(s[0])) < 9.0 and w < 6.0:
			return 0.35
	return 1.0


static func _maker(kind: String) -> Callable:
	return {"galhada": CoralMeshes.branch, "leque": CoralMeshes.fan, "tubos": CoralMeshes.tubes,
		"cerebro": CoralMeshes.brain, "pratos": CoralMeshes.plates, "anemona": CoralMeshes.anemone,
		"alga_folha": CoralMeshes.kelp, "pluma": CoralMeshes.plume, "roseta": CoralMeshes.rosette,
		"tufo": CoralMeshes.tuft, "monte": CoralMeshes.mound}[kind]


## Uma copia: `s` e o tamanho; a altura nunca passa da superficie.
func put(kind: String, p: Vector3, s: float, col: Color, tall := -1.0, tilt := 0.0) -> void:
	var sy := s if tall < 0.0 else tall
	var box: AABB = (_maker(kind).call() as Mesh).get_aabb()
	var top := box.end.y + absf(sin(tilt)) * box.size.z * 0.5  # inclinada, sobe um pouco
	var room := -p.y - 0.25
	if room < 0.12:
		return
	if top * sy > room:
		sy = room / top
		s = minf(s, sy * 1.6)
	var key := [kind, Vector2i(floori(p.x / CHUNK), floori(p.z / CHUNK))]
	if not _lists.has(key):
		_lists[key] = []
	var b := Basis(Vector3.UP, rnd.randf() * TAU) * Basis(Vector3.RIGHT, tilt)
	var j := rnd.randf_range(-0.07, 0.07)
	_lists[key].append([Transform3D(b * Basis.from_scale(Vector3(s, sy, s)), p),
		Color(clampf(col.r + j, 0.0, 1.0), clampf(col.g + j, 0.0, 1.0), clampf(col.b + j, 0.0, 1.0))])
	placed.append([kind, _lists[key][-1][0]])
	count[kind] = int(count.get(kind, 0)) + 1


func _bed(q: Vector2, lift := 0.0) -> Vector3:
	return Vector3(q.x, v.ground(q.x, q.y) + lift, q.y)


func _theme(q: Vector2) -> Array:
	var n := hue.get_noise_2d(q.x, q.y)
	return THEMES[0 if n < -0.09 else (1 if n < 0.14 else 2)]


func _pick(a: Array) -> Color:
	return a[rnd.randi() % a.size()]


## Coral grande do alto do monte.
func _crown(p: Vector3, theme: Array, s: float) -> void:
	var kind: String = ["galhada", "galhada", "leque", "tubos", "pratos", "cerebro"][rnd.randi() % 6]
	put(kind, p, s * (1.35 if kind == "cerebro" else 1.0), _pick(theme), -1.0, rnd.randf_range(-0.12, 0.12))


func _mounds() -> void:
	var x := -117.0
	var row := 0
	while x < 144.0:
		var w := 3.0 + (row % 2) * SPACING * 0.5
		while w < 60.0:
			var u := x + rnd.randf_range(-1.7, 1.7)
			var t := w + rnd.randf_range(-1.7, 1.7)
			w += SPACING
			var q := Vector2(u, t - Abrigo.shore(u))
			if absf(t - path_w(u)) < 3.2 or allow(q) < 0.9:
				continue
			var kind := rnd.randf()
			if kind < 0.68:
				_reef(q)
			elif kind < 0.86:
				_grove(q)
			else:
				_anemones(q)
		x += SPACING
		row += 1


## Monte de recife: pedra baixa com um coral grande em cima e menores em volta.
func _reef(q: Vector2) -> void:
	var theme := _theme(q)
	var r := rnd.randf_range(0.8, 1.4)
	var base := _bed(q, -0.02)
	put("monte", base, r, _pick(ROCKS), r * rnd.randf_range(0.65, 1.05))
	# um em cada seis montes leva um coral gigante
	var giant := rnd.randf() < 0.17
	_crown(base + Vector3.UP * r * 0.34, theme, rnd.randf_range(2.2, 2.9) if giant else rnd.randf_range(1.2, 1.9))
	_stain(q, r, _pick(theme))
	for i in rnd.randi_range(6, 9):
		var a := rnd.randf() * TAU
		var k := rnd.randf_range(0.35, 1.05)
		var side := q + Vector2(cos(a), sin(a)) * r * k
		if allow(side) <= 0.0:
			continue
		var p := _bed(side, r * 0.42 * maxf(1.0 - k * k, 0.0))
		var what: String = ["galhada", "tubos", "cerebro", "anemona", "pratos", "leque", "galhada"][rnd.randi() % 7]
		put(what, p, rnd.randf_range(0.7, 1.35), _pick(theme), -1.0, rnd.randf_range(-0.2, 0.2))
	for i in rnd.randi_range(2, 4):  # plumas e algas atras, dando fundo
		var a := rnd.randf() * TAU
		var side := q + Vector2(cos(a), sin(a)) * (r + rnd.randf_range(0.2, 0.9))
		if allow(side) <= 0.9:
			continue
		if rnd.randf() < 0.55:
			put("pluma", _bed(side), 1.0, _pick(theme if rnd.randf() < 0.5 else GREENS), rnd.randf_range(0.6, 1.5))
		else:
			put("alga_folha", _bed(side), 1.0, _pick(GREENS), rnd.randf_range(0.9, 2.4))


## Manchas coloridas de crosta no chao, em volta do monte.
func _stain(q: Vector2, r: float, col: Color) -> void:
	for i in 2:
		var p := q + Vector2(rnd.randfn(0.0, 0.7), rnd.randfn(0.0, 0.5))
		if allow(p) <= 0.0 or v.ground(p.x, p.y) > -0.4:
			continue
		var key := Vector2i(floori(p.x / CHUNK), floori(p.y / CHUNK))
		if not _crust.has(key):
			_crust[key] = []
		var size := Vector3(r * rnd.randf_range(1.2, 1.9), 1.0, r * rnd.randf_range(0.9, 1.5))
		var soft := col.lerp(Color(0.42, 0.34, 0.3), 0.58)
		soft.a = 0.62
		_crust[key].append([Transform3D(d._floor_basis(p, rnd.randf() * TAU) * Basis.from_scale(size), Vector3(p.x, v.ground(p.x, p.y) + 0.02 + i * 0.004, p.y)), soft])


## Bosque de algas altas.
func _grove(q: Vector2) -> void:
	var col := _pick(GREENS)
	for i in rnd.randi_range(9, 14):
		var p := q + Vector2(rnd.randfn(0.0, 1.0), rnd.randfn(0.0, 0.8))
		if allow(p) <= 0.9:
			continue
		var tall := rnd.randf_range(0.8, 2.6)
		put("alga_folha" if rnd.randf() < 0.7 else "pluma", _bed(p), rnd.randf_range(0.9, 1.35), col if rnd.randf() < 0.8 else _pick(GREENS), tall)


## Campo de anemonas.
func _anemones(q: Vector2) -> void:
	var theme := _theme(q + Vector2(17, 5))
	var col := _pick(theme)
	for i in rnd.randi_range(8, 13):
		var p := q + Vector2(rnd.randfn(0.0, 0.85), rnd.randfn(0.0, 0.7))
		if allow(p) <= 0.0:
			continue
		put("anemona", _bed(p), rnd.randf_range(0.6, 1.5), col if rnd.randf() < 0.75 else _pick(theme))


## Forracao: tufos, rosetas e corais miudos cobrindo a areia entre os montes.
func _floor() -> void:
	var x := -119.0
	while x < 145.0:
		var w := 1.5
		while w < 61.0:
			var u := x + rnd.randf_range(-0.6, 0.6)
			var t := w + rnd.randf_range(-0.6, 0.6)
			w += 1.2
			var q := Vector2(u, t - Abrigo.shore(u))
			var lane := absf(t - path_w(u))
			if allow(q) <= 0.0 or lane < 1.4 or (lane < 2.6 and rnd.randf() < 0.6):
				continue
			var k := rnd.randf()
			if k >= 0.82:
				continue
			var theme := _theme(q)
			if k < 0.3:
				put("tufo", _bed(q), rnd.randf_range(1.0, 1.9), _pick(GREENS))
			elif k < 0.62:
				put("roseta", _bed(q), rnd.randf_range(1.1, 2.1), _pick(theme if rnd.randf() < 0.65 else GREENS))
			elif k < 0.68:
				put("cerebro", _bed(q), rnd.randf_range(0.35, 0.7), _pick(theme))
			elif k < 0.75:
				put("galhada", _bed(q), rnd.randf_range(0.45, 0.85), _pick(theme))
			elif k < 0.79:
				put("tubos", _bed(q), rnd.randf_range(0.4, 0.75), _pick(theme))
			else:
				put("anemona", _bed(q), rnd.randf_range(0.5, 0.9), _pick(theme))
		x += 1.2


## As pedras grandes que ja existiam ganham corais em cima.
func _boulders() -> void:
	for b: Array in v.boulders:
		var at: Vector3 = b[0]
		var half: float = b[1]
		var q := Vector2(at.x, at.z)
		if allow(q) <= 0.9:
			continue
		var theme := _theme(q)
		for i in rnd.randi_range(3, 6):
			var a := rnd.randf() * TAU
			var k := sqrt(rnd.randf()) * 0.55
			var p := Vector3(at.x + cos(a) * half * k, at.y + half * (0.86 - k * k * 0.55), at.z + sin(a) * half * k)
			var what: String = ["galhada", "leque", "tubos", "anemona", "cerebro"][rnd.randi() % 5]
			put(what, p, rnd.randf_range(0.5, 1.0), _pick(theme), -1.0, rnd.randf_range(-0.2, 0.2))


func _flush() -> void:
	for key: Array in _lists:
		var kind: String = key[0]
		var list: Array = _lists[key]
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_custom_data = true
		mm.mesh = _maker(kind).call()
		mm.instance_count = list.size()
		var mid := Vector3.ZERO
		for e: Array in list:
			mid += (e[0] as Transform3D).origin / list.size()
		for i in list.size():
			var t: Transform3D = list[i][0]
			t.origin -= mid
			mm.set_instance_transform(i, t)
			mm.set_instance_custom_data(i, list[i][1])
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = mm
		mi.position = mid
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.visibility_range_end = 26.0 if kind in ["roseta", "tufo"] else 38.0
		add_child(mi)
	_lists.clear()
	for key: Vector2i in _crust:
		var list: Array = _crust[key]
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_colors = true
		mm.mesh = RiverPlants.patch()
		mm.instance_count = list.size()
		var mid := Vector3.ZERO
		for e: Array in list:
			mid += (e[0] as Transform3D).origin / list.size()
		for i in list.size():
			var t: Transform3D = list[i][0]
			t.origin -= mid
			mm.set_instance_transform(i, t)
			mm.set_instance_color(i, list[i][1])
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = mm
		mi.position = mid
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.visibility_range_end = 26.0
		add_child(mi)
	_crust.clear()
