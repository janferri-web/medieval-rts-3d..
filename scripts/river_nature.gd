class_name RiverNature
extends Node3D
## R5: o resto do Rio da Garca, em sete paisagens diferentes, como num rio
## europeu. De oeste (-x) para leste: poco dos salgueiros, juncal, prado de
## ranunculos, cascalheira da ponte, floresta afogada, lajes e lagoa das
## ninfeias. Os bichos de cada trecho dormem quando o jogador esta longe.

## nome, x inicial, x final
const ZONES := [["salgueiros", -119.0, -89.0], ["juncal", -88.0, -63.0], ["ranunculos", -39.0, -14.0],
	["cascalheira", -13.0, 9.0], ["floresta", 72.0, 100.0], ["lajes", 101.0, 125.0], ["ninfeias", 126.0, 145.0]]
const PIER := 12.4  # distancia entre os pilares da ponte

const SURFACE := ["junco", "taboa", "nenufar", "ranunculo"]

var d: RiverDecor
var v: Abrigo
var zones: Array[Dictionary] = []
var kinds := {}  # nome da zona -> conjunto do que foi plantado ou solto
var clock := 0.0
var rnd := RandomNumberGenerator.new()
var _lists := {}  # [tipo, bloco] -> transformacoes
var _bits := {}  # [malha, bloco] -> [transformacao, cor]
var _shapes := {}
var _zone := ""


func setup(decor: RiverDecor) -> void:
	d = decor
	v = d.v
	name = "Natureza do rio"
	rnd.seed = 505
	for z: Array in ZONES:
		var x: float = (float(z[1]) + float(z[2])) / 2
		var node := Node3D.new()
		node.name = z[0]
		add_child(node)
		zones.append({"name": z[0], "c": Vector2(x, 31.0 - Abrigo.shore(x)), "half": (float(z[2]) - float(z[1])) / 2,
			"node": node, "shoals": [], "ducks": [], "herons": [], "frogs": [], "flies": {}})
		kinds[z[0]] = {}
	_salgueiros(zones[0])
	_juncal(zones[1])
	_ranunculos(zones[2])
	_cascalheira(zones[3])
	_floresta(zones[4])
	_lajes(zones[5])
	_ninfeias(zones[6])
	_margins()
	_flush()


# ------------------------------------------------------------------ lugares

## Ponto do rio: x ao longo dele, w metros a partir da margem da vila.
func at(x: float, w: float) -> Vector2:
	return Vector2(x, w - Abrigo.shore(x))


func bed(q: Vector2) -> float:
	return v.ground(q.x, q.y)


## w onde o fundo tem `deep` metros, vindo da margem da mata (ou da vila).
func shallow(x: float, deep: float, far := true) -> float:
	var w := 61.8 if far else 0.4
	for i in 90:
		if bed(at(x, w)) < -deep:
			break
		w += -0.15 if far else 0.15
	return w


## O ponto raso mais perto, indo para uma das margens (ou para um banco).
func _to_shelf(q: Vector2) -> Vector2:
	var deep := rnd.randf_range(1.2, 4.0)
	for i in range(1, 60):
		for s: float in [1.0, -1.0]:
			var p := q + Vector2(0.0, s * i * 0.6)
			var w := p.y + Abrigo.shore(p.x)
			if w > 1.5 and w < 61.0 and bed(p) > -deep - 0.5:
				return p + Vector2(rnd.randf_range(-0.8, 0.8), 0.0)
	return q


## Livre para uma peca com colisao (arvore, tronco, laje)?
func room(q: Vector2, r: float) -> bool:
	var w := q.y + Abrigo.shore(q.x)
	if absf(q.x) < 5.0 + r and absf(w - snappedf(w, PIER)) < 1.6 + r:
		return false  # pilares da ponte
	if q.distance_to(Vector2(Abrigo.SHIP.x, Abrigo.SHIP.y)) < 13.0 + r or q.distance_to(Abrigo.RUIN) < 14.0 + r:
		return false
	if q.distance_to(Vector2(-94.0, -6.0)) < 9.0 + r:
		return false  # boca da gruta oeste
	for s: Array in Abrigo.STAIRS:
		if absf(q.x - float(s[0])) < 9.0 and w < 6.0:
			return false
	return not RiverDecor.taken(q, r)


func _under_rock(q: Vector2) -> bool:
	for k: Array in d.rocks:
		if Vector2(k[0].x, k[0].z).distance_to(q) < float(k[1]) * 0.75:
			return true
	return false


func _note(kind: String) -> void:
	if _zone != "":
		kinds[_zone][kind] = int(kinds[_zone].get(kind, 0)) + 1


# ------------------------------------------------------------------ plantas e miudezas

## Uma touceira. `tall` < 0: vai ate a superficie (passando -tall - 1 metros).
func plant(kind: String, q: Vector2, tall: float, wide := 1.0) -> void:
	if kind in SURFACE and bed(q) < -4.2:
		q = _to_shelf(q)  # raiz de planta que chega a tona nao alcanca o canal
	var y := bed(q)
	if y > -0.12 or _under_rock(q):
		return
	if not kind in SURFACE:
		tall *= 1.0 + 0.9 * smoothstep(-5.0, -14.0, y)  # no fundo crescem mais
	var h := tall
	if kind in ["junco", "taboa"]:
		h = -y + tall  # fica para fora da agua
	elif kind in ["nenufar", "ranunculo"]:
		h = -y + 0.055  # folhas e flores na linha d'agua
	else:
		h = minf(tall, -y - 0.35)
	if h < 0.15:
		return
	var look := kind
	if kind == "nenufar" and rnd.randf() < 0.3:
		look = "nenufar_flor"
	var key := [look, Vector2i(floori(q.x / 26.0), floori(q.y / 26.0))]
	if not _lists.has(key):
		_lists[key] = []
	var turn := 0.0 if kind == "ranunculo" else rnd.randf() * TAU  # a cabeleira segue a corrente
	if kind == "ranunculo":
		turn = rnd.randf_range(-0.2, 0.2)
	_lists[key].append(Transform3D(Basis(Vector3.UP, turn) * Basis.from_scale(Vector3(wide, h, wide)), Vector3(q.x, y - 0.02, q.y)))
	_note(kind)


## Touceiras em manchas: `spots` manchas com `n` plantas cada.
func patches(kind: String, x0: float, x1: float, w0: float, w1: float, spots: int, n: int, r: float, lo: float, hi: float) -> void:
	for i in spots:
		var c := at(lerpf(x0, x1, (i + rnd.randf()) / spots), rnd.randf_range(w0, w1))
		for j in n:
			var a := rnd.randf() * TAU
			var k := sqrt(rnd.randf())
			var tall := rnd.randf_range(lo, hi)
			plant(kind, c + Vector2(cos(a) * r * 1.5, sin(a) * r) * k, tall, rnd.randf_range(0.8, 1.25))


func bit(mesh: Mesh, q: Vector2, size: Vector3, col: Color, sink := 0.3) -> void:
	var y := bed(q)
	if y > -0.05:
		return
	var key := [mesh, Vector2i(floori(q.x / 26.0), floori(q.y / 26.0))]
	if not _bits.has(key):
		_bits[key] = []
	var tilt := Basis(Vector3.UP, rnd.randf() * TAU) * Basis(Vector3.RIGHT, rnd.randf_range(-0.25, 0.25))
	_bits[key].append([Transform3D(tilt * Basis.from_scale(size), Vector3(q.x, y + size.y * (1.0 - sink * 2.0) * 0.5, q.y)), col])


func pebbles(x0: float, x1: float, w0: float, w1: float, n: int, colors: Array, lo: float, hi: float) -> void:
	var m := RiverPlants.pebble()
	var spots: Array[Vector2] = []
	for i in maxi(n / 40, 1):
		spots.append(Vector2(rnd.randf_range(x0, x1), rnd.randf_range(w0, w1)))
	for i in n:
		var c := spots[i % spots.size()]
		var u := Vector2(rnd.randfn(0.0, 1.8), rnd.randfn(0.0, 1.3))
		var s := lerpf(lo, hi, rnd.randf() * rnd.randf())
		bit(m, at(c.x + u.x, c.y + u.y), Vector3(s, s * rnd.randf_range(0.4, 0.75), s * rnd.randf_range(0.65, 1.0)), (colors[rnd.randi() % colors.size()] as Color).darkened(rnd.randf() * 0.18))
	_note("seixos")


func litter(x0: float, x1: float, w0: float, w1: float, n: int) -> void:
	var m := RiverPlants.dead_leaf()
	var colors := [Color("6e5622"), Color("5e3c1a"), Color("76682c"), Color("46381c"), Color("683018")]
	for i in n:
		var q := at(rnd.randf_range(x0, x1), rnd.randf_range(w0, w1))
		var y := bed(q)
		if y > -0.1:
			continue
		var key := [m, Vector2i(floori(q.x / 26.0), floori(q.y / 26.0))]
		if not _bits.has(key):
			_bits[key] = []
		var s := rnd.randf_range(0.045, 0.085)
		_bits[key].append([Transform3D(Basis(Vector3.UP, rnd.randf() * TAU) * Basis.from_scale(Vector3.ONE * s), Vector3(q.x, y + 0.015, q.y)), colors[rnd.randi() % colors.size()]])
	_note("folhas")


## Tapetes de algas e lodo rentes ao fundo: quebram a areia clara.
func carpet(x0: float, x1: float, w0: float, w1: float, spots: int, colors: Array) -> void:
	var m := RiverPlants.patch()
	for i in spots:
		var c := at(lerpf(x0, x1, (i + rnd.randf()) / spots), rnd.randf_range(w0, w1))
		var col: Color = colors[rnd.randi() % colors.size()]
		for j in 3:  # tres manchas sobrepostas fazem uma forma irregular
			var q := c + Vector2(rnd.randfn(0.0, 1.1), rnd.randfn(0.0, 0.7))
			var y := bed(q)
			if y > -0.3:
				continue
			var key := [m, Vector2i(floori(q.x / 26.0), floori(q.y / 26.0))]
			if not _bits.has(key):
				_bits[key] = []
			var size := Vector3(rnd.randf_range(0.9, 2.4), 1.0, rnd.randf_range(0.6, 1.5))
			var b := d._floor_basis(q, rnd.randf() * TAU) * Basis.from_scale(size)
			_bits[key].append([Transform3D(b, Vector3(q.x, y + 0.03 + j * 0.006, q.y)), col.darkened(rnd.randf() * 0.15)])
	_note("algas")


func shells(id: String, x0: float, x1: float, w0: float, w1: float, spots: int, n: int) -> void:
	var m := RiverProps.mesh(id)
	var mat := RiverProps.relic(id, {"moss": 0.18, "dirt": 0.25, "both": true})
	var list: Array = []
	for i in spots:
		var c := at(lerpf(x0, x1, (i + rnd.randf()) / spots), rnd.randf_range(w0, w1))
		for j in n:
			var q := c + Vector2(rnd.randfn(0.0, 0.35), rnd.randfn(0.0, 0.25))
			var tilt := Basis(Vector3.UP, rnd.randf() * TAU) * Basis(Vector3.RIGHT, rnd.randf_range(-0.3, 0.3))
			list.append(Transform3D(tilt * Basis.from_scale(Vector3.ONE * rnd.randf_range(0.9, 1.7)), Vector3(q.x, bed(q) + 0.004, q.y)))
	d._multi(m, list, mat, 24.0, false)
	_note(id)


## Laje, tronco ou arvore: peca unica com colisao.
func piece(mesh: Mesh, t: Transform3D, mat: Material, exact: bool, reach := 70.0) -> void:
	d._multi(mesh, [t], mat, reach)
	if not exact:  # pedra e tronco: a mesma casca leve do resto do rio
		d._hull(mesh, t)
		return
	if not _shapes.has(mesh):
		_shapes[mesh] = mesh.create_trimesh_shape()
	var body := StaticBody3D.new()
	var col := CollisionShape3D.new()
	col.shape = _shapes[mesh]
	body.add_child(col)
	body.transform = t
	add_child(body)


func snag(q: Vector2, s: float, yaw: float, lean: float) -> void:
	s *= 1.0 + 1.1 * smoothstep(-5.0, -14.0, bed(q))  # no canal, arvores inteiras
	if not room(q, 1.0 * s):
		return
	var t := Transform3D(Basis(Vector3.UP, yaw) * Basis(Vector3.BACK, lean) * Basis.from_scale(Vector3.ONE * s), Vector3(q.x, bed(q) - 0.15, q.y))
	piece(RiverProps.mesh("r5_arvore_afogada"), t, RiverProps.relic("r1_madeira", {"tint": Vector3(0.6, 0.56, 0.5), "moss": 0.45, "dirt": 0.55}), true, 90.0)
	d.rocks.append([Vector3(q.x, bed(q), q.y), 0.5 * s, 3.5 * s])
	_note("arvore")


func log_at(q: Vector2, s: float, yaw: float, roll := 0.0) -> void:
	if not room(q, 1.8 * s):
		return
	var t := Transform3D(Basis(Vector3.UP, yaw) * Basis(Vector3.BACK, roll) * Basis.from_scale(Vector3.ONE * s), Vector3(q.x, bed(q) - 0.08 + absf(roll) * s * 1.4, q.y))
	piece(RiverProps.mesh("r1_tronco_musgo"), t, RiverProps.relic("r1_madeira", {"tint": Vector3(0.7, 0.62, 0.52), "moss": 0.5, "dirt": 0.5}), false)
	_note("tronco")


func slab(q: Vector2, size: Vector3, lift: float, yaw: float, tilt: float) -> void:
	if not room(q, size.x * 0.5):
		return
	var m := RiverProps.mesh("r1_pedra_rio")
	var box := m.get_aabb().size
	var t := Transform3D(Basis(Vector3.UP, yaw) * Basis(Vector3.BACK, tilt) * Basis.from_scale(size / box), Vector3(q.x, bed(q) + lift, q.y))
	piece(m, t, RiverProps.relic("r1_pedra_rio", {"tint": Vector3(0.42, 0.48, 0.55), "keep": 0.2, "moss": 0.3, "dirt": 0.5}), false)
	if lift < 0.5:
		d.rocks.append([Vector3(q.x, bed(q), q.y), size.x * 0.45, size.y + lift])
	_note("laje")


## Raiz de salgueiro saindo do barranco.
func root_arch(q: Vector2, s: float, yaw: float) -> void:
	if not room(q, 1.5 * s):
		return
	var m := RiverProps.mesh("r1_raiz_arqueada")
	var t := Transform3D(Basis(Vector3.UP, yaw) * Basis.from_scale(Vector3(s, s * 0.75, s * 1.1)), Vector3(q.x, bed(q) - 0.25, q.y))
	piece(m, t, RiverProps.relic("r1_madeira", {"tint": Vector3(0.66, 0.58, 0.48), "moss": 0.55, "dirt": 0.5}), true)
	_note("raiz")


func _flush() -> void:
	var mats := {"nenufar_flor": RiverProps.material("weed_lily", RiverProps.WEED, "", {"sway": 0.12}), "junco": RiverProps.material("weed_reed", RiverProps.WEED, "", {"sway": 0.06}),
		"taboa": RiverProps.material("weed_reed", RiverProps.WEED, "", {"sway": 0.06}),
		"nenufar": RiverProps.material("weed_lily", RiverProps.WEED, "", {"sway": 0.12}),
		"ranunculo": RiverProps.weed(), "pinheirinho": RiverProps.weed(), "espiga": RiverProps.weed(), "capim": RiverProps.weed()}
	var makers := {"junco": RiverPlants.reed, "taboa": RiverPlants.cattail, "nenufar": RiverPlants.yellow_lily,
		"nenufar_flor": func() -> ArrayMesh: return RiverPlants.yellow_lily(true),
		"ranunculo": RiverPlants.crowfoot, "pinheirinho": RiverPlants.milfoil, "espiga": RiverPlants.pondweed,
		"capim": func() -> ArrayMesh: return RiverProps.ribbon_grass(9, 3, 1)}
	for key: Array in _lists:
		var kind: String = key[0]
		var tall := kind in ["junco", "taboa", "nenufar", "nenufar_flor"]  # aparecem de cima da agua
		d._multi(makers[kind].call(), _lists[key], mats[kind], 75.0 if tall else 42.0, false)
	for key: Array in _bits:
		var list: Array = _bits[key]
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_colors = true
		mm.mesh = key[0]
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
		mi.visibility_range_end = 34.0
		add_child(mi)
	_lists.clear()
	_bits.clear()


# ------------------------------------------------------------------ bichos

func _box(z: Dictionary) -> AABB:
	var c: Vector2 = z["c"]
	return AABB(Vector3(c.x - 26.0, -24.0, c.y - 40.0), Vector3(52.0, 27.0, 80.0))


## Cardume ou peixe sozinho dando voltas por `route` (pontos [x, w]).
## level: metros abaixo da superficie, ou acima do fundo se on_bed. sink: quanto
## acompanha o fundo onde ele passa dos 4 m (0 = fica em cima, 1 = desce junto).
func shoal(z: Dictionary, id: String, n: int, route: Array, level: float, o: Dictionary = {}) -> Dictionary:
	var pts := PackedVector2Array()
	for p: Array in route:
		pts.append(at(p[0], p[1]))
	var mat := RiverProps.swimmer(id, o.get("gloss", 0.5))
	if o.has("wave"):
		mat.set_shader_parameter("wave", o["wave"])
		mat.set_shader_parameter("base", 0.05)
	var s := {"id": id, "mm": d._herd(id, n, mat, o.get("reach", 36.0), z["node"], _box(z)), "route": pts, "at": 0.0,
		"level": level, "bed": o.get("bed", false), "sink": o.get("sink", 0.35), "pace": o.get("pace", 0.6), "flee": o.get("flee", 2.6),
		"fright": o.get("fright", 2.4), "rate": o.get("rate", 5.0), "room": o.get("room", 0.05),
		"spread": o.get("spread", Vector3(1.1, 0.4, 0.8)), "pos": PackedVector3Array(), "vel": PackedVector3Array(),
		"slot": PackedVector3Array(), "beat": PackedFloat32Array(), "size": PackedFloat32Array()}
	var spread: Vector3 = s["spread"]
	for i in n:
		var slot := Vector3(rnd.randf_range(-1, 1), rnd.randf_range(-1, 1), rnd.randf_range(-1, 1)) * spread
		s["slot"].append(slot)
		var p := Vector3(pts[0].x + slot.x, -2.0, pts[0].y + slot.z)
		p.y = _swim_y(s, Vector2(p.x, p.z)) + slot.y
		s["pos"].append(d._free(p, s["room"]))
		s["vel"].append(Vector3(0.3, 0, 0))
		s["beat"].append(rnd.randf() * TAU)
		s["size"].append(rnd.randf_range(0.82, 1.15))
	z["shoals"].append(s)
	_note(id)
	return s


func _swim_y(s: Dictionary, q: Vector2) -> float:
	var y := bed(q)
	return y + float(s["level"]) if s["bed"] else -float(s["level"]) + minf(y + 4.0, 0.0) * float(s["sink"])


func _swim(s: Dictionary, dt: float, hero: Vector3) -> void:
	var route: PackedVector2Array = s["route"]
	var a := d._on_route(route, s["at"])
	var b := d._on_route(route, float(s["at"]) + 0.05)
	var rush := clampf(1.0 - (Vector2(hero.x, hero.z).distance_to(a) - 2.0) / 5.0, 0.0, 1.0)
	var pace: float = s["pace"]
	s["at"] = fposmod(float(s["at"]) + dt * pace * (1.0 + rush) / maxf(a.distance_to(b) / 0.05, 0.5), route.size())
	var ahead := (b - a).normalized()
	var turn := ahead.angle()
	var pos: PackedVector3Array = s["pos"]
	var vel: PackedVector3Array = s["vel"]
	var beat: PackedFloat32Array = s["beat"]
	var flee: float = s["flee"]
	for i in pos.size():
		var o: Vector3 = s["slot"][i]
		o += Vector3(sin(clock * 0.45 + i * 1.7), 0.3 * sin(clock * 0.31 + i * 2.9), cos(clock * 0.39 + i)) * 0.2
		var q := Vector2(o.x, o.z).rotated(turn) + a
		var y: float = _swim_y(s, q) + o.y * (0.25 if s["bed"] else 1.0)
		var goal := Vector3(q.x, y, q.y)
		var p := pos[i]
		var want := ((goal - p) * 1.2).limit_length(1.4) + Vector3(ahead.x, 0, ahead.y) * pace * 0.6
		var away := p - hero
		var l := away.length()
		if l < flee:
			want += away / maxf(l, 0.25) * (flee - l) * float(s["fright"])
		var u := vel[i].lerp(want, 1.0 - exp(-dt * (4.5 if l < flee else 2.0)))
		vel[i] = u
		p = d._free(p + u * dt, s["room"])
		pos[i] = p
		var sp := u.length()
		beat[i] += dt * (float(s["rate"]) * 0.4 + sp * float(s["rate"]) * 1.3 + 0.2 * (i % 3))
		d._show(s["mm"], i, p, u, s["size"][i], beat[i], clampf(0.4 + sp * 0.55, 0.4, 1.25))
	s["pos"] = pos
	s["vel"] = vel
	s["beat"] = beat


func _visual(z: Dictionary, id: String, mat: Material, reach: float) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = RiverProps.mesh(id)
	mi.material_override = mat
	mi.visibility_range_end = reach
	(z["node"] as Node3D).add_child(mi)
	return mi


func ducks(z: Dictionary, x: float, w: float, n: int) -> void:
	var c := at(x, w)
	for i in n:
		var id := "r5_pato" if i % 2 == 0 else "r5_pata"
		var mi := _visual(z, id, RiverProps.relic("r5_paleta", {"moss": 0.0, "dirt": 0.08, "rough": 0.7, "both": true}), 70.0)
		mi.mesh = RiverProps.mesh(id)
		var duck := {"node": mi, "home": c, "c": c, "r": 1.2 + 0.5 * i, "a": TAU * i / n, "yaw": 0.0}
		mi.position = Vector3(c.x + cos(duck["a"]) * duck["r"], 0.0, c.y + sin(duck["a"]) * duck["r"])
		z["ducks"].append(duck)
	_note("pato")


func heron(z: Dictionary, x: float, far: bool, yaw: float) -> void:
	var mat := RiverProps.relic("r5_paleta", {"moss": 0.0, "dirt": 0.08, "rough": 0.7, "both": true})
	var root := Node3D.new()
	(z["node"] as Node3D).add_child(root)
	var body := _visual(z, "r5_garca_corpo", mat, 90.0)
	var neck := _visual(z, "r5_garca_pescoco", mat, 90.0)
	body.reparent(root, false)
	neck.reparent(root, false)
	neck.position = Vector3(0, 0.74, 0.17)
	var q := at(x, shallow(x, 0.3, far))
	root.position = Vector3(q.x, bed(q), q.y)
	root.rotation.y = yaw
	z["herons"].append({"node": root, "neck": neck, "home": q, "at": q, "far": far, "yaw": yaw, "wait": rnd.randf_range(2.0, 6.0), "strike": 0.0, "pitch": 0.0})
	_note("garca")


## Folhas redondas com um sapo em cima de algumas.
func frogs(z: Dictionary, x: float, far: bool, n: int) -> void:
	var lily := RiverProps.water_lily()
	var pads: Array = []
	var list: Array = z["frogs"]
	var first := list.size()
	for i in n:
		var fx := x + (i - n * 0.5) * 1.7 + rnd.randf_range(-0.6, 0.6)
		var q := at(fx, shallow(fx, rnd.randf_range(0.35, 0.7), far))
		pads.append(Transform3D(Basis(Vector3.UP, rnd.randf() * TAU) * Basis.from_scale(Vector3.ONE * rnd.randf_range(0.9, 1.3)), Vector3(q.x, 0.012, q.y)))
		list.append({"home": Vector3(q.x, 0.022, q.y), "yaw": rnd.randf() * TAU, "jump": -1.0, "away": 0.0, "far": far})
	d._multi(lily, pads, null, 60.0, false)
	var mm := d._herd("r5_ra", n, RiverProps.relic("r5_paleta", {"moss": 0.0, "dirt": 0.08, "rough": 0.45, "both": true}), 24.0, z["node"], _box(z))
	for i in n:
		list[first + i]["mm"] = mm
		list[first + i]["i"] = i
		_pose_frog(list[first + i], list[first + i]["home"], 1.0)
	_note("ra")


func _pose_frog(f: Dictionary, p: Vector3, s: float) -> void:
	(f["mm"] as MultiMesh).set_instance_transform(f["i"], Transform3D(Basis(Vector3.UP, f["yaw"]).scaled_local(Vector3.ONE * s * 1.15), p))
	(f["mm"] as MultiMesh).set_instance_custom_data(f["i"], Color(0, 0, 0, 0))


func dragonflies(z: Dictionary, x: float, w: float, n: int) -> void:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = RiverPlants.dragonfly()
	mm.instance_count = n
	mm.custom_aabb = _box(z)
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.visibility_range_end = 40.0
	(z["node"] as Node3D).add_child(mi)
	var c := at(x, w)
	var pos := PackedVector3Array()
	var goal := PackedVector3Array()
	var wait := PackedFloat32Array()
	for i in n:
		var p := Vector3(c.x + rnd.randf_range(-5, 5), rnd.randf_range(0.35, 1.3), c.y + rnd.randf_range(-3, 3))
		pos.append(p)
		goal.append(p)
		wait.append(rnd.randf() * 2.0)
		mm.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3.ONE * 1.3), p))
	z["flies"] = {"mm": mm, "c": c, "pos": pos, "goal": goal, "wait": wait}
	_note("libelula")


func _fly(f: Dictionary, dt: float) -> void:
	var c: Vector2 = f["c"]
	var pos: PackedVector3Array = f["pos"]
	var goal: PackedVector3Array = f["goal"]
	var wait: PackedFloat32Array = f["wait"]
	var mm: MultiMesh = f["mm"]
	for i in pos.size():
		wait[i] -= dt
		if wait[i] <= 0.0:  # para no ar, depois dispara para outro ponto
			goal[i] = Vector3(c.x + rnd.randf_range(-5, 5), rnd.randf_range(0.3, 1.4), c.y + rnd.randf_range(-3, 3))
			wait[i] = rnd.randf_range(0.8, 2.8)
		var to := goal[i] - pos[i]
		pos[i] += to * minf(dt * 3.5, 1.0) + Vector3(0, sin(clock * 9.0 + i) * 0.05 * dt, 0)
		var dir := Vector3(to.x, 0, to.z)
		var old := mm.get_instance_transform(i).basis
		var b := Basis.looking_at(-dir.normalized(), Vector3.UP).scaled_local(Vector3.ONE * 1.3) if dir.length() > 0.15 else old
		mm.set_instance_transform(i, Transform3D(b, pos[i]))
	f["pos"] = pos
	f["goal"] = goal
	f["wait"] = wait


func _paddle(duck: Dictionary, dt: float, hero: Vector3) -> void:
	var node: MeshInstance3D = duck["node"]
	var c: Vector2 = duck["c"]
	var h := Vector2(hero.x, hero.z)
	var near := h.distance_to(Vector2(node.position.x, node.position.z)) < 5.0 and hero.y < 3.0
	var want: Vector2 = duck["home"]
	if near:
		want = c + (c - h).normalized() * 4.0
	var step := c.move_toward(want, dt * (1.4 if near else 0.3))
	if bed(step) < -0.5:
		c = step
	duck["c"] = c
	duck["a"] += dt * (0.55 if near else 0.22) / float(duck["r"])
	var a: float = duck["a"]
	var goal := c + Vector2(cos(a), sin(a) * 0.7) * float(duck["r"])
	var p := Vector2(node.position.x, node.position.z)
	var to := p.move_toward(goal, dt * (1.6 if near else 0.45))
	if (to - p).length() > 0.0005:
		duck["yaw"] = lerp_angle(duck["yaw"], atan2(to.x - p.x, to.y - p.y), 1.0 - exp(-dt * 4.0))
	node.position = Vector3(to.x, 0.012 * sin(clock * 2.3 + a * 3.0), to.y)
	node.rotation = Vector3(0.03 * sin(clock * 1.7 + a), duck["yaw"], 0.0)


## Garca: parada no raso, da o bote no peixe; se alguem chega, sai andando.
func _stalk(h: Dictionary, dt: float, hero: Vector3) -> void:
	var node: Node3D = h["node"]
	var neck: MeshInstance3D = h["neck"]
	var p: Vector2 = h["at"]
	var hp := Vector2(hero.x, hero.z)
	var near := hp.distance_to(p) < 7.0 and hero.y < 4.0
	var want: Vector2 = h["home"]
	if near:
		var x := clampf(p.x + signf(p.x - hp.x + 0.01) * 3.0, h["home"].x - 9.0, h["home"].x + 9.0)
		want = at(x, shallow(x, 0.3, h["far"]))
		h["strike"] = 0.0
	var moving := p.distance_to(want) > 0.1
	if moving:
		var to := p.move_toward(want, dt * (1.1 if near else 0.3))
		h["yaw"] = lerp_angle(h["yaw"], atan2(to.x - p.x, to.y - p.y), 1.0 - exp(-dt * 5.0))
		p = to
		h["at"] = p
		node.position = Vector3(p.x, bed(p) + 0.03 * absf(sin(clock * 7.0)), p.y)
	node.rotation.y = h["yaw"]
	h["wait"] -= dt
	if h["wait"] <= 0.0 and not near:
		h["strike"] = 1.3
		h["wait"] = rnd.randf_range(5.0, 11.0)
	h["strike"] = maxf(float(h["strike"]) - dt, 0.0)
	var t: float = h["strike"]
	var goal := -0.35 if near else (1.75 if t > 0.35 and t < 0.9 else 0.12 * sin(clock * 0.6))
	h["pitch"] = lerpf(h["pitch"], goal, 1.0 - exp(-dt * (9.0 if t > 0.0 else 3.0)))
	neck.rotation.x = h["pitch"]


func _hop(f: Dictionary, dt: float, hero: Vector3) -> void:
	var home: Vector3 = f["home"]
	if f["jump"] >= 0.0:
		f["jump"] += dt
		var k: float = f["jump"] / 0.55
		if k >= 1.0:
			f["jump"] = -1.0
			f["away"] = 14.0
			_pose_frog(f, home + Vector3(0, -30, 0), 0.001)
		else:
			var fwd := Vector3(sin(f["yaw"]), 0, cos(f["yaw"]))
			_pose_frog(f, home + fwd * k * 0.9 + Vector3.UP * (sin(k * PI) * 0.35 - maxf(k - 0.8, 0.0) * 0.6), 1.0)
	elif f["away"] > 0.0:
		f["away"] -= dt
		if f["away"] <= 0.0:
			if hero.distance_to(home) < 6.0:
				f["away"] = 3.0
			else:
				_pose_frog(f, home, 1.0)
	elif hero.distance_to(home) < 2.8:
		f["jump"] = 0.0
		f["yaw"] = atan2(home.x - hero.x, home.z - hero.z)


func _process(delta: float) -> void:
	var cam := get_viewport().get_camera_3d()
	if cam == null or delta <= 0.0:
		return
	var c := cam.global_position
	var dt := minf(delta, 0.05)
	clock += dt
	var hero := d._hero()
	for z in zones:
		var mid: Vector2 = z["c"]
		var gap := Vector2(maxf(absf(c.x - mid.x) - float(z["half"]), 0.0), maxf(absf(c.z - mid.y) - 31.0, 0.0)).length()
		var node: Node3D = z["node"]
		node.visible = gap < 42.0 and c.y < 16.0
		if not node.visible:
			continue
		for child: Node in node.get_children():
			if child is GeometryInstance3D and child.has_meta("alcance"):
				(child as GeometryInstance3D).visible = gap < float(child.get_meta("alcance")) * 0.6
		for s: Dictionary in z["shoals"]:
			_swim(s, dt, hero)
		for e: Dictionary in z["ducks"]:
			_paddle(e, dt, hero)
		for e: Dictionary in z["herons"]:
			_stalk(e, dt, hero)
		for e: Dictionary in z["frogs"]:
			_hop(e, dt, hero)
		if not (z["flies"] as Dictionary).is_empty():
			_fly(z["flies"], dt)


# ------------------------------------------------------------------ as sete paisagens

## Poco dos salgueiros: raizes no barranco, troncos caidos, folhas secas no
## fundo, nenufares e o lucio parado na sombra.
func _salgueiros(z: Dictionary) -> void:
	_zone = z["name"]
	for e: Array in [[-116.0, false, 0.75], [-108.0, false, 0.6], [-101.0, false, 0.85], [-115.0, true, 0.7], [-106.0, true, 0.9], [-97.0, true, 0.65]]:
		var far: bool = e[1]
		root_arch(at(e[0], shallow(e[0], 0.8, far)), e[2], PI / 2 + rnd.randf_range(-0.35, 0.35))
	log_at(at(-110, 20), 1.3, 0.4)
	log_at(at(-105, 41), 1.0, -0.9)
	log_at(at(-97, 30), 1.15, 1.9, 0.16)
	log_at(at(-113, 47), 0.8, 2.6)
	snag(at(-101, 47), 0.9, 0.7, 0.28)
	snag(at(-112, 33), 0.75, 2.9, -0.35)
	patches("nenufar", -118, -92, 46, 56, 4, 7, 2.0, 0, 0)
	patches("nenufar", -117, -100, 4, 10, 2, 6, 1.6, 0, 0)
	patches("espiga", -116, -92, 14, 44, 10, 11, 1.6, 0.7, 2.1)
	patches("pinheirinho", -114, -93, 22, 48, 5, 9, 1.3, 0.8, 1.9)
	patches("capim", -117, -91, 10, 52, 13, 13, 1.4, 0.3, 0.95)
	patches("junco", -117, -91, 57, 60.5, 6, 9, 1.0, 0.5, 1.1)
	litter(-118, -90, 5, 56, 650)
	carpet(-116, -92, 10, 52, 9, [Color("4a4a20"), Color("3a3218"), Color("5a4a22")])
	pebbles(-117, -90, 10, 52, 260, [Color("6a6458"), Color("4e4a40"), Color("7a6a50")], 0.07, 0.3)
	shells("r5_caramujo", -112, -92, 16, 46, 5, 4)
	shoal(z, "r5_lucio", 1, [[-111, 22], [-107, 18], [-102, 24], [-108, 27]], 1.6, {"pace": 0.16, "flee": 3.4, "fright": 2.2, "rate": 2.5, "room": 0.14})
	shoal(z, "r5_lucio", 1, [[-104, 44], [-99, 38], [-108, 37]], 2.4, {"pace": 0.12, "flee": 3.4, "rate": 2.5, "room": 0.14})
	shoal(z, "r5_perca", 6, [[-115, 30], [-104, 15], [-94, 26], [-100, 45], [-112, 44]], 2.0, {"pace": 0.55, "rate": 4.5})
	# no poco: lambaris a meia agua e enguias la embaixo
	shoal(z, "r1_peixe_prateado", 16, [[-114, 26], [-104, 24], [-97, 34], [-106, 41]], 1.8, {"pace": 0.8, "rate": 7.0, "gloss": 0.62, "sink": 0.5, "spread": Vector3(1.7, 0.8, 1.1)})
	shoal(z, "r5_enguia", 2, [[-110, 30], [-104, 36], [-100, 29], [-106, 25]], 0.25, {"bed": true, "pace": 0.35, "rate": 6.0, "wave": 9.5, "room": 0.02})
	heron(z, -103.0, true, 2.6)
	_zone = ""


## Juncal: juncos e taboas saindo da agua, sapos, libelulas, a garca e, no
## fundo, florestinhas de pinheirinho-d'agua.
func _juncal(z: Dictionary) -> void:
	_zone = z["name"]
	patches("junco", -87, -64, 53, 60.5, 16, 14, 1.3, 0.5, 1.2)
	patches("taboa", -86, -65, 52, 57, 8, 9, 1.0, 0.45, 0.9)
	patches("junco", -87, -78, 2, 8, 3, 8, 1.0, 0.3, 0.8)
	patches("pinheirinho", -87, -64, 24, 50, 12, 11, 1.5, 0.8, 2.2)
	patches("capim", -87, -63, 12, 52, 10, 12, 1.6, 0.4, 1.0)
	patches("espiga", -85, -66, 14, 34, 4, 9, 1.4, 0.6, 1.4)
	log_at(at(-80, 33), 0.9, 0.2)
	log_at(at(-70, 46), 0.75, -1.2, 0.2)
	litter(-87, -64, 40, 58, 300)
	carpet(-86, -65, 30, 55, 7, [Color("3c4c1c"), Color("52601e"), Color("40381c")])
	pebbles(-86, -65, 14, 40, 200, [Color("8a7c60"), Color("6a6450"), Color("9a8a6a")], 0.06, 0.24)
	shells("r5_mexilhao", -84, -66, 18, 44, 4, 9)
	shells("r5_caramujo", -86, -66, 30, 52, 5, 4)
	frogs(z, -76.0, true, 6)
	dragonflies(z, -74.0, 53.0, 9)
	heron(z, -70.0, true, -2.4)
	shoal(z, "r5_perca", 5, [[-84, 46], [-72, 49], [-66, 40], [-75, 33], [-83, 37]], 1.7, {"pace": 0.5, "rate": 4.5})
	shoal(z, "r1_peixe_prateado", 14, [[-85, 50], [-77, 45], [-67, 51], [-74, 55]], 1.1, {"pace": 0.9, "rate": 7.0, "gloss": 0.62, "spread": Vector3(1.2, 0.35, 0.8)})
	_zone = ""


## Prado de ranunculos: cabeleiras verdes levadas pela corrente, florzinhas
## brancas em cima e um cardume de trutas.
func _ranunculos(z: Dictionary) -> void:
	_zone = z["name"]
	patches("ranunculo", -37, -17, 16, 48, 14, 7, 1.3, 0, 0)
	patches("ranunculo", -34, -18, 8, 14, 3, 4, 1.0, 0, 0)
	patches("capim", -39, -15, 8, 55, 12, 10, 1.5, 0.25, 0.6)
	carpet(-37, -16, 14, 48, 6, [Color("34501c"), Color("486022")])
	patches("pinheirinho", -38, -15, 46, 55, 4, 10, 1.3, 0.6, 1.5)
	pebbles(-38, -15, 8, 52, 800, [Color("b8a880"), Color("8a7c60"), Color("a89070"), Color("6a6a60")], 0.05, 0.26)
	shells("r5_mexilhao", -34, -18, 20, 44, 3, 8)
	dragonflies(z, -26.0, 30.0, 6)
	shoal(z, "r5_truta", 8, [[-35, 24], [-24, 22], [-17, 28], [-22, 36], [-34, 34]], 1.5, {"pace": 0.8, "rate": 6.0, "spread": Vector3(1.6, 0.5, 1.1)})
	shoal(z, "r5_truta", 3, [[-30, 44], [-20, 46], [-22, 40]], 2.2, {"pace": 0.45, "rate": 6.0})
	_zone = ""


## Cascalheira embaixo da ponte: seixos claros, mexilhoes e barbos revirando
## o fundo.
func _cascalheira(z: Dictionary) -> void:
	_zone = z["name"]
	pebbles(-13, 8.5, 6, 56, 1500, [Color("d0c29c"), Color("b0a07c"), Color("e2d8bc"), Color("8a7c66"), Color("a8866a"), Color("7a8078")], 0.05, 0.3)
	shells("r5_mexilhao", -12, 6, 10, 52, 7, 12)
	shells("r5_caramujo", -12, 6, 10, 52, 6, 3)
	patches("capim", -13, -5, 10, 50, 5, 9, 1.0, 0.2, 0.5)
	patches("espiga", -12, -7, 40, 52, 2, 8, 1.0, 0.5, 1.2)
	log_at(at(-9, 31), 0.7, 1.4)
	shoal(z, "r5_barbo", 6, [[-10, 18], [-2, 19], [6, 26], [-1, 31], [-9, 27]], 0.3, {"bed": true, "pace": 0.35, "rate": 4.0, "room": 0.04, "spread": Vector3(1.4, 0.3, 1.0)})
	shoal(z, "r5_perca", 7, [[-9, 14], [2, 17], [6, 27], [-4, 33]], 2.2, {"pace": 0.5, "rate": 4.5, "sink": 0.4, "spread": Vector3(1.5, 0.7, 1.1)})
	shoal(z, "r5_barbo", 4, [[-8, 43], [2, 45], [-3, 52], [-10, 49]], 0.3, {"bed": true, "pace": 0.3, "rate": 4.0, "room": 0.04})
	_zone = ""


## Floresta afogada: troncos em pe, alguns saindo da agua, galhos caidos,
## enguias no fundo e percas entre os galhos.
func _floresta(z: Dictionary) -> void:
	_zone = z["name"]
	for e: Array in [[76, 16, 1.1], [83, 27, 0.9], [78, 44, 1.2], [88, 13, 0.8], [91, 38, 1.15], [97, 24, 1.0], [86, 50, 0.75], [95, 48, 0.9], [73, 29, 0.7]]:
		snag(at(e[0], e[1]), e[2], rnd.randf() * TAU, rnd.randf_range(-0.22, 0.22))
	for e: Array in [[80, 22, 1.2], [87, 34, 1.0], [94, 15, 0.9], [75, 37, 0.85], [92, 46, 1.1], [84, 42, 0.8]]:
		log_at(at(e[0], e[1]), e[2], rnd.randf() * TAU, rnd.randf_range(0.0, 0.2))
	patches("espiga", 73, 99, 12, 52, 8, 9, 1.4, 0.6, 1.6)
	patches("capim", 73, 99, 8, 54, 10, 10, 1.5, 0.3, 0.9)
	litter(72, 100, 6, 54, 700)
	carpet(74, 98, 10, 50, 11, [Color("2e2a18"), Color("3c3a1a"), Color("46401c")])
	pebbles(73, 99, 8, 50, 240, [Color("5a5448"), Color("6e6250"), Color("46423a")], 0.08, 0.32)
	shells("r5_caramujo", 74, 98, 14, 44, 6, 4)
	shoal(z, "r5_perca", 8, [[77, 22], [86, 19], [95, 30], [88, 41], [79, 36]], 1.9, {"pace": 0.5, "rate": 4.5, "spread": Vector3(1.5, 0.6, 1.1)})
	shoal(z, "r5_enguia", 2, [[79, 20], [85, 30], [82, 38], [76, 27]], 0.25, {"bed": true, "pace": 0.4, "rate": 6.0, "wave": 9.5, "flee": 2.2, "room": 0.02})
	shoal(z, "r1_peixe_prateado", 16, [[76, 30], [85, 25], [94, 34], [85, 42]], 1.6, {"pace": 0.85, "rate": 7.0, "gloss": 0.62, "sink": 0.3, "spread": Vector3(1.7, 0.8, 1.1)})
	shoal(z, "r5_enguia", 1, [[90, 44], [96, 36], [89, 28], [86, 38]], 0.25, {"bed": true, "pace": 0.3, "rate": 6.0, "wave": 9.5, "room": 0.02})
	_zone = ""


## Lajes: pedra escura empilhada, com vaos onde o siluro (o bagre gigante)
## se arrasta devagar; mexilhoes em volta.
func _lajes(z: Dictionary) -> void:
	_zone = z["name"]
	for c: Array in [[105, 20], [112, 37], [120, 18], [122, 43], [108, 49]]:
		var q := at(c[0], c[1])
		var yaw := rnd.randf() * TAU
		var side := Vector2(cos(yaw), -sin(yaw))
		slab(q - side * 1.5, Vector3(1.7, 1.5, 2.0), 0.35, yaw + 0.3, rnd.randf_range(-0.1, 0.1))
		slab(q + side * 1.5, Vector3(1.5, 1.3, 1.8), 0.3, yaw - 0.4, rnd.randf_range(-0.1, 0.1))
		slab(q, Vector3(4.8, 0.75, 3.2), 1.45, yaw, rnd.randf_range(-0.12, 0.12))  # a laje que faz o teto
		slab(q + side.orthogonal() * 2.6, Vector3(2.2, 0.55, 1.6), 0.05, yaw + 1.2, 0.2)
	patches("capim", 102, 124, 8, 54, 8, 9, 1.4, 0.25, 0.7)
	patches("pinheirinho", 102, 123, 8, 16, 3, 9, 1.1, 0.5, 1.4)
	pebbles(102, 124, 10, 52, 700, [Color("5c6066"), Color("46484c"), Color("72747a"), Color("8a8478")], 0.08, 0.4)
	shells("r5_mexilhao", 103, 123, 14, 48, 8, 12)
	shoal(z, "r5_siluro", 1, [[105, 20], [112, 28], [112, 37], [103, 33]], 0.5, {"bed": true, "pace": 0.22, "rate": 2.2, "flee": 3.0, "fright": 1.0, "room": 0.16, "reach": 44.0, "gloss": 0.3})
	shoal(z, "r5_siluro", 1, [[120, 18], [123, 30], [122, 43], [115, 32]], 0.5, {"bed": true, "pace": 0.18, "rate": 2.2, "flee": 3.0, "fright": 1.0, "room": 0.16, "reach": 44.0, "gloss": 0.3})
	shoal(z, "r5_barbo", 5, [[108, 44], [118, 49], [122, 36], [113, 33]], 0.45, {"bed": true, "pace": 0.35, "rate": 4.0})
	shoal(z, "r5_perca", 7, [[106, 32], [114, 27], [120, 33], [113, 38]], 2.4, {"pace": 0.5, "rate": 4.5, "sink": 0.7, "spread": Vector3(1.5, 0.7, 1.1)})
	shoal(z, "r5_truta", 4, [[104, 26], [116, 24], [118, 40], [106, 42]], 1.3, {"pace": 0.7, "rate": 6.0})
	_zone = ""


## Lagoa das ninfeias: folhas grandes e flores amarelas, patos, sapos e
## libelulas.
func _ninfeias(z: Dictionary) -> void:
	_zone = z["name"]
	patches("nenufar", 128, 144, 4, 12, 5, 8, 1.8, 0, 0)
	patches("nenufar", 128, 143, 18, 26, 2, 6, 1.6, 0, 0)
	patches("nenufar", 127, 144, 48, 57, 7, 8, 1.8, 0, 0)
	patches("junco", 127, 145, 1.5, 7, 8, 11, 1.1, 0.4, 1.0)
	patches("taboa", 128, 144, 55, 59, 6, 8, 1.0, 0.5, 0.9)
	patches("pinheirinho", 128, 144, 16, 46, 11, 11, 1.5, 0.9, 2.4)
	patches("espiga", 128, 144, 14, 44, 5, 9, 1.4, 0.8, 2.0)
	patches("capim", 127, 145, 8, 54, 8, 10, 1.6, 0.3, 0.8)
	log_at(at(134, 33), 1.0, 0.9, 0.12)
	litter(127, 145, 8, 50, 350)
	carpet(128, 144, 8, 52, 8, [Color("46581c"), Color("5a6a22"), Color("3a3c18")])
	shells("r5_caramujo", 128, 143, 12, 50, 5, 4)
	frogs(z, 135.0, true, 5)
	ducks(z, 133.0, 22.0, 4)
	dragonflies(z, 138.0, 48.0, 8)
	heron(z, 141.0, false, 0.6)
	shoal(z, "r1_peixe_prateado", 14, [[129, 20], [141, 24], [140, 40], [130, 36]], 1.3, {"pace": 0.9, "rate": 7.0, "gloss": 0.62, "spread": Vector3(1.3, 0.4, 0.9)})
	shoal(z, "r5_lucio", 1, [[136, 44], [143, 38], [137, 32], [131, 46]], 2.0, {"pace": 0.14, "flee": 3.4, "rate": 2.5, "room": 0.14})
	_zone = ""


## Beirada da mata entre um trecho e outro: tufos de junco e nenufares soltos,
## para o rio nao ficar pelado; e um casal de patos perto da ponte.
func _margins() -> void:
	for x0: float in [-62.0, -46.0, -30.0, -12.0, 8.0, 40.0, 58.0, 72.0, 92.0, 108.0]:
		if x0 == 40.0:
			continue
		patches("junco", x0, x0 + 14.0, 57.0, 60.5, 3, 8, 0.9, 0.4, 1.0)
		patches("taboa", x0, x0 + 14.0, 55.0, 58.0, 1, 7, 0.9, 0.4, 0.8)
		patches("capim", x0, x0 + 14.0, 50.0, 57.0, 2, 9, 1.2, 0.3, 0.8)
	patches("nenufar", -58, -40, 52, 56, 2, 6, 1.6, 0, 0)
	patches("nenufar", 76, 120, 53, 57, 4, 6, 1.6, 0, 0)
	ducks(zones[3], -11.0, 50.0, 2)
