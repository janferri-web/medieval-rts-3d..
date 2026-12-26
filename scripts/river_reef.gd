class_name RiverReef
extends Node3D
## Recife no rio inteiro: rochas soltas e empilhadas com corais em tons de
## terra, algas, forracao no fundo e um caminho de areia serpenteando no meio.
## So as rochas grandes tem colisao; o resto e em blocos, para o celular.

const CHUNK := 18.0
const SPACING := 4.8  # um monte a cada tantos metros
## Cores por tema, em tons de terra e pedra: cada mancha do rio usa uma familia.
const THEMES := [
	[Color(0.68, 0.38, 0.24), Color(0.6, 0.27, 0.24), Color(0.72, 0.56, 0.3), Color(0.7, 0.45, 0.42)],  # barro
	[Color(0.46, 0.34, 0.5), Color(0.58, 0.34, 0.44), Color(0.34, 0.4, 0.56), Color(0.62, 0.54, 0.6)],  # ametista
	[Color(0.27, 0.52, 0.48), Color(0.46, 0.56, 0.3), Color(0.7, 0.62, 0.34), Color(0.34, 0.48, 0.58)],  # lagoa
]
const GREENS := [Color(0.2, 0.42, 0.26), Color(0.34, 0.48, 0.22), Color(0.48, 0.44, 0.2), Color(0.16, 0.36, 0.32), Color(0.4, 0.22, 0.24)]
## Tons das rochas (pintam a textura de pedra): fria, parda e escura.
const STONES := [
	{"tint": Vector3(0.72, 0.78, 0.8), "keep": 0.3, "moss": 0.3, "dirt": 0.45},
	{"tint": Vector3(0.7, 0.68, 0.64), "keep": 0.3, "moss": 0.3, "dirt": 0.35},
	{"tint": Vector3(0.46, 0.5, 0.56), "keep": 0.22, "moss": 0.4, "dirt": 0.5},
]
## Trilha do bosque afundado, da ponte ate o navio: sem rocha no meio.
const TRAIL := [Vector2(14, 44.5), Vector2(22, 38), Vector2(30, 41), Vector2(35, 45.5), Vector2(43, 45), Vector2(50, 42)]
const STONE := "r1_pedra_rio"
const STONE_LIGHT := "r1_pedra_leve"  # 120 faces, mesma textura: as pequenas

var d: RiverDecor
var v: Abrigo
var count := {}  # tipo -> quantas copias
var placed: Array = []  # [tipo, transformacao] de tudo (os testes conferem)
var rnd := RandomNumberGenerator.new()
var hue := FastNoiseLite.new()
var _lists := {}  # [tipo, bloco] -> [transformacao, cor]
var _crust := {}  # bloco -> [transformacao, cor]: o chao manchado sob os montes
var _stone_lists := {}  # [tom, grande, bloco] -> transformacoes
var stones := 0  # rochas postas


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
	_pebbles()
	_flush()


## Meio do caminho de areia, em w, para cada x.
static func path_w(x: float) -> float:
	return 31.0 + 9.0 * sin(x * 0.06) + 3.0 * sin(x * 0.17)


## Quanto as pecas crescem onde o rio e fundo: 1 no raso, `most` no canal.
func _tall(p: Vector3, most: float) -> float:
	return lerpf(1.0, most, smoothstep(-5.0, -14.0, p.y))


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
		"tufo": CoralMeshes.tuft}[kind]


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
			if kind < 0.5:
				_reef(q)
			elif kind < 0.82:
				_outcrop(q)
			elif kind < 0.92:
				_grove(q)
			else:
				_anemones(q)
		x += SPACING
		row += 1


## Uma rocha: `half` = meia largura, `tall` = altura. As grandes tem colisao e
## os peixes desviam; nenhuma passa da superficie nem fecha o caminho de areia.
func rock(p: Vector3, half: float, tall: float, tone: int) -> float:
	var m := RiverProps.mesh(STONE)
	var size := m.get_aabb().size
	if half >= 0.7 and not _open_water(Vector2(p.x, p.z), half):
		tall *= 0.65 / half  # ali nada pode barrar o caminho: fica pequena
		half = 0.65
	tall = minf(tall, -p.y - 0.5)
	if tall < 0.05:
		return 0.0
	var tilt := Basis(Vector3.RIGHT, rnd.randf_range(-0.14, 0.14)) * Basis(Vector3.BACK, rnd.randf_range(-0.14, 0.14))
	var b := Basis(Vector3.UP, rnd.randf() * TAU) * tilt * Basis.from_scale(Vector3(half * 2.0 / size.x, tall / size.y, half * 2.0 * rnd.randf_range(0.7, 1.1) / size.z))
	var t := Transform3D(b, p)
	var big := half >= 0.7
	var key := [tone, big, Vector2i(floori(p.x / CHUNK), floori(p.z / CHUNK))]
	if not _stone_lists.has(key):
		_stone_lists[key] = []
	_stone_lists[key].append(t)
	stones += 1
	placed.append(["rocha", t])
	if big:
		d._hull(m, t)
		var entry := [p, half * 0.9, tall]
		for cx in range(floori((p.x - half - 0.6) / 6.0), floori((p.x + half + 0.6) / 6.0) + 1):
			for cz in range(floori((p.z - half - 0.6) / 6.0), floori((p.z + half + 0.6) / 6.0) + 1):
				var cell := Vector2i(cx, cz)
				if not d.reef_rocks.has(cell):
					d.reef_rocks[cell] = []
				d.reef_rocks[cell].append(entry)
	return tall


## Uma rocha com colisao so entra longe das margens (por onde se sai da agua),
## das bocas de gruta e do caminho de areia.
func _open_water(q: Vector2, half: float) -> bool:
	var w := q.y + Abrigo.shore(q.x)
	if w < 8.0 + half or w > 49.0 - half or absf(w - path_w(q.x)) < half + 1.4 or allow(q) <= 0.9:
		return false
	if absf(q.x) < 12.0 + half:
		return false  # embaixo da ponte, onde se pula
	for i in TRAIL.size() - 1:
		if Geometry2D.get_closest_point_to_segment(q, TRAIL[i], TRAIL[i + 1]).distance_to(q) < half + 1.3:
			return false
	for place: String in ["navio", "templo"]:  # a chegada e a volta deles
		var at: Vector3 = (v.built[place] as Transform3D).origin
		if q.distance_to(Vector2(at.x, at.z)) < 13.0 + half:
			return false
	for tube: Dictionary in v.under.tubes:
		for end: Vector3 in [tube["pts"][0], tube["pts"][-1]]:
			if q.distance_to(Vector2(end.x, end.z)) < 9.0 + half:
				return false
	return true


## Cabe uma rocha deste tamanho aqui sem invadir o que tem de ficar livre?
func _clear(q: Vector2, half: float) -> bool:
	if absf(q.y + Abrigo.shore(q.x) - path_w(q.x)) < half + 1.6:
		return false
	for o: Vector2 in [Vector2.ZERO, Vector2(half, 0), Vector2(-half, 0), Vector2(0, half), Vector2(0, -half)]:
		if allow(q + o) <= 0.9:
			return false
	for k: Array in d.rocks:
		if Vector2(k[0].x, k[0].z).distance_to(q) < float(k[1]) * 0.7 + half:
			return false
	return true


## Monte de recife: rocha com um coral no alto, pedras menores e corais em volta.
func _reef(q: Vector2) -> void:
	var theme := _theme(q)
	var tone := rnd.randi() % STONES.size()
	var r := rnd.randf_range(0.6, 1.15)
	var base := _bed(q, -0.12)
	var top := 0.0
	if _clear(q, r):
		top = rock(base, r, r * rnd.randf_range(0.7, 1.15), tone)
	_crown(base + Vector3.UP * top * 0.86, theme, rnd.randf_range(1.5, 2.2) if rnd.randf() < 0.12 else rnd.randf_range(0.8, 1.35))
	_stain(q, r, _pick(theme))
	_ring(q, r, tone, rnd.randi_range(3, 5))
	for i in rnd.randi_range(2, 4):  # corais encostados na rocha
		var a := rnd.randf() * TAU
		var k := rnd.randf_range(0.8, 1.3)
		var side := q + Vector2(cos(a), sin(a)) * r * k
		if allow(side) <= 0.0:
			continue
		var what: String = ["galhada", "tubos", "cerebro", "anemona", "pratos", "leque", "galhada"][rnd.randi() % 7]
		put(what, _bed(side, 0.02), rnd.randf_range(0.6, 1.05), _pick(theme), -1.0, rnd.randf_range(-0.2, 0.2))
	for i in rnd.randi_range(1, 3):  # plumas e algas atras, dando fundo
		var a := rnd.randf() * TAU
		var side := q + Vector2(cos(a), sin(a)) * (r + rnd.randf_range(0.3, 1.0))
		if allow(side) <= 0.9:
			continue
		if rnd.randf() < 0.45:
			put("pluma", _bed(side), 1.0, _pick(GREENS), rnd.randf_range(0.6, 1.5))
		else:
			put("alga_folha", _bed(side), _tall(_bed(side), 1.5), _pick(GREENS), rnd.randf_range(0.9, 2.4) * _tall(_bed(side), 2.4))


## Aglomerado de rochas: uma grande, as vezes com outra por cima, e pedras em volta.
func _outcrop(q: Vector2) -> void:
	var tone := rnd.randi() % STONES.size()
	var r := rnd.randf_range(1.1, 2.2)
	if not _clear(q, r):
		r = 0.65
		if not _clear(q, r):
			_ring(q, 0.6, tone, 4)
			return
	var base := _bed(q, -0.2)
	var top := rock(base, r, r * rnd.randf_range(0.8, 1.35) * _tall(base, 2.4), tone)  # no canal viram agulhas de pedra
	if rnd.randf() < 0.45 and top > 0.6:  # empilhada
		var up := base + Vector3(rnd.randf_range(-0.12, 0.12) * r, top * 0.55, rnd.randf_range(-0.12, 0.12) * r)
		top = top * 0.55 + rock(up, r * rnd.randf_range(0.45, 0.65), r * rnd.randf_range(0.45, 0.8), tone)
	for i in rnd.randi_range(1, 2):  # companheiras medias
		var a := rnd.randf() * TAU
		var side := q + Vector2(cos(a), sin(a)) * r * rnd.randf_range(1.0, 1.35)
		var h := r * rnd.randf_range(0.4, 0.6)
		if allow(side) > 0.9:
			rock(_bed(side, -0.12), h, h * rnd.randf_range(0.7, 1.4), tone)
	_ring(q, r, tone, rnd.randi_range(4, 7))
	if rnd.randf() < 0.6:
		var theme := _theme(q)
		put(["leque", "galhada", "anemona", "roseta"][rnd.randi() % 4], base + Vector3.UP * top * 0.9, rnd.randf_range(0.6, 1.0), _pick(theme))
	for i in rnd.randi_range(1, 3):
		var a := rnd.randf() * TAU
		var side := q + Vector2(cos(a), sin(a)) * (r + rnd.randf_range(0.1, 0.7))
		if allow(side) > 0.9:
			put("alga_folha", _bed(side), _tall(_bed(side), 1.5), _pick(GREENS), rnd.randf_range(0.7, 1.8) * _tall(_bed(side), 2.4))


## Pedras pequenas em volta de uma rocha.
func _ring(q: Vector2, r: float, tone: int, n: int) -> void:
	for i in n:
		var a := rnd.randf() * TAU
		var side := q + Vector2(cos(a), sin(a)) * r * rnd.randf_range(0.95, 1.8)
		var h := rnd.randf_range(0.14, 0.42)
		if allow(side) > 0.0:
			rock(_bed(side, -h * 0.25), h, h * rnd.randf_range(0.6, 1.1), tone)


## Seixos e pedras miudas espalhados pela areia.
func _pebbles() -> void:
	var x := -119.0
	while x < 145.0:
		var w := 1.5
		while w < 61.0:
			var u := x + rnd.randf_range(-1.0, 1.0)
			var t := w + rnd.randf_range(-1.0, 1.0)
			w += 2.3
			var q := Vector2(u, t - Abrigo.shore(u))
			if allow(q) <= 0.0 or absf(t - path_w(u)) < 1.2 or rnd.randf() < 0.3:
				continue
			var h := rnd.randf_range(0.1, 0.45) if rnd.randf() < 0.93 else rnd.randf_range(0.45, 0.68)
			rock(_bed(q, -h * 0.3), h, h * rnd.randf_range(0.5, 1.0), rnd.randi() % STONES.size())
		x += 2.3


## Manchas coloridas de crosta no chao, em volta do monte.
func _stain(q: Vector2, r: float, col: Color) -> void:
	for i in 1:
		var p := q + Vector2(rnd.randfn(0.0, 0.7), rnd.randfn(0.0, 0.5))
		if allow(p) <= 0.0 or v.ground(p.x, p.y) > -0.4:
			continue
		var key := Vector2i(floori(p.x / CHUNK), floori(p.y / CHUNK))
		if not _crust.has(key):
			_crust[key] = []
		var size := Vector3(r * rnd.randf_range(1.2, 1.9), 1.0, r * rnd.randf_range(0.9, 1.5))
		var soft := col.lerp(Color(0.42, 0.34, 0.3), 0.58)
		soft.a = 0.45
		_crust[key].append([Transform3D(d._floor_basis(p, rnd.randf() * TAU) * Basis.from_scale(size), Vector3(p.x, v.ground(p.x, p.y) + 0.02 + i * 0.004, p.y)), soft])


## Bosque de algas altas.
func _grove(q: Vector2) -> void:
	var col := _pick(GREENS)
	_ring(q, 0.8, rnd.randi() % STONES.size(), 4)
	for i in rnd.randi_range(8, 12):
		var p := q + Vector2(rnd.randfn(0.0, 1.0), rnd.randfn(0.0, 0.8))
		if allow(p) <= 0.9:
			continue
		var tall := rnd.randf_range(0.8, 2.6) * _tall(_bed(p), 2.6)
		put("alga_folha" if rnd.randf() < 0.7 else "pluma", _bed(p), rnd.randf_range(0.9, 1.35), col if rnd.randf() < 0.8 else _pick(GREENS), tall)


## Campo de anemonas.
func _anemones(q: Vector2) -> void:
	var theme := _theme(q + Vector2(17, 5))
	var col := _pick(theme)
	_ring(q, 0.7, rnd.randi() % STONES.size(), 4)
	for i in rnd.randi_range(5, 8):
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
			if k >= 0.64:
				continue
			var theme := _theme(q)
			if k < 0.3:
				put("tufo", _bed(q), rnd.randf_range(1.0, 1.9), _pick(GREENS))
			elif k < 0.5:
				put("roseta", _bed(q), rnd.randf_range(1.0, 1.8), _pick(theme if rnd.randf() < 0.35 else GREENS))
			elif k < 0.53:
				put("cerebro", _bed(q), rnd.randf_range(0.35, 0.7), _pick(theme))
			elif k < 0.57:
				put("galhada", _bed(q), rnd.randf_range(0.45, 0.85), _pick(theme))
			elif k < 0.6:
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
		for i in rnd.randi_range(1, 3):
			var a := rnd.randf() * TAU
			var k := sqrt(rnd.randf()) * 0.55
			var p := Vector3(at.x + cos(a) * half * k, at.y + half * (0.86 - k * k * 0.55), at.z + sin(a) * half * k)
			var what: String = ["galhada", "leque", "tubos", "anemona", "cerebro"][rnd.randi() % 5]
			put(what, p, rnd.randf_range(0.5, 1.0), _pick(theme), -1.0, rnd.randf_range(-0.2, 0.2))


func _flush() -> void:
	for key: Array in _stone_lists:
		d._multi(RiverProps.mesh(STONE if key[1] else STONE_LIGHT), _stone_lists[key], RiverProps.relic(STONE, STONES[key[0]]), 46.0 if key[1] else 26.0, false)
	_stone_lists.clear()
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
