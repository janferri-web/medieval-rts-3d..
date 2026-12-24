class_name Underground
extends RefCounted
## Grutas e passagens por baixo do chao: tubos com piso plano que seguem uma
## linha. Onde dois tubos se cruzam, as paredes se abrem sozinhas.

const STEP := 1.1
const CELL := 4.0
const NONE: Array[int] = []
const SIDES := 13  # pontos da parede e do teto

var map: PedrasAltas
var tubes: Array = []  # {id, pts, w, h, stone, rough}
var cells: Dictionary = {}  # Vector3i(casa x, casa z, tubo) -> pedacos
var wells: Array = []  # [x, z, raio]: chamine aberta no teto


## knots: [[ponto no piso, meia largura, altura], ...]
func add(id: String, knots: Array, stone: bool) -> void:
	var pts := PackedVector3Array()
	var ws := PackedFloat32Array()
	var hs := PackedFloat32Array()
	for i in knots.size() - 1:
		var a: Vector3 = knots[i][0]
		var b: Vector3 = knots[i + 1][0]
		var pa: Vector3 = knots[maxi(i - 1, 0)][0]
		var pb: Vector3 = knots[mini(i + 2, knots.size() - 1)][0]
		var m := maxi(1, roundi(a.distance_to(b) / STEP))
		for j in m + (1 if i == knots.size() - 2 else 0):
			var t := float(j) / m
			pts.append(a.lerp(b, t) if stone else a.cubic_interpolate(b, pa, pb, t))
			var e := smoothstep(0.0, 1.0, t)
			ws.append(lerpf(knots[i][1], knots[i + 1][1], e))
			hs.append(lerpf(knots[i][2], knots[i + 1][2], e))
	var box := AABB(pts[0], Vector3.ZERO)
	var wide := 0.0
	for i in pts.size():
		wide = maxf(wide, maxf(ws[i], hs[i]))
		box = box.expand(pts[i])
	var t0 := tubes.size()
	for i in pts.size() - 1:  # quadro de 4 m: quais pedacos do tubo passam em cada casa
		var r := maxf(ws[i], ws[i + 1])
		var lo := Vector2(minf(pts[i].x, pts[i + 1].x) - r, minf(pts[i].z, pts[i + 1].z) - r) / CELL
		var hi := Vector2(maxf(pts[i].x, pts[i + 1].x) + r, maxf(pts[i].z, pts[i + 1].z) + r) / CELL
		for cz in range(floori(lo.y), floori(hi.y) + 1):
			for cx in range(floori(lo.x), floori(hi.x) + 1):
				var key := Vector3i(cx, cz, t0)
				if not cells.has(key):
					cells[key] = PackedInt32Array()
				cells[key].append(i)
	tubes.append({"id": id, "pts": pts, "w": ws, "h": hs, "stone": stone, "box": box.grow(wide)})


## Tubo onde o ponto esta (-1 = nenhum). less: encolhe o tubo.
func inside(p: Vector3, less := 0.0, skip := -1) -> int:
	for t in tubes.size():
		if t == skip:
			continue
		if inside_one(p, t, less):
			return t
	return -1


func inside_one(p: Vector3, t: int, less: float) -> bool:
	if not (tubes[t]["box"] as AABB).has_point(p):
		return false
	var pts: PackedVector3Array = tubes[t]["pts"]
	var last := pts.size() - 2
	if tubes[t]["stone"]:  # pontas retas
		for e: Array in [[0, 1], [last + 1, last]]:
			var rel := p - pts[e[0]]
			if rel.length() < tubes[t]["w"][e[0]] * 1.6 and rel.dot(pts[e[1]] - pts[e[0]]) < 0.0:
				return false
	for i: int in cells.get(Vector3i(floori(p.x / CELL), floori(p.z / CELL), t), NONE):
		var ab := pts[i + 1] - pts[i]
		var u := (p - pts[i]).dot(ab) / ab.length_squared()
		u = clampf(u, 0.0, 1.0)
		var q := pts[i] + ab * u
		var w := lerpf(tubes[t]["w"][i], tubes[t]["w"][i + 1], u) - less
		var h := lerpf(tubes[t]["h"][i], tubes[t]["h"][i + 1], u) - less
		if p.y < q.y - 0.4 or p.y > q.y + h:
			continue
		var x := Vector2(p.x - q.x, p.z - q.z).length() / w
		# mesma curva da parede: arco de cantos cheios
		if x < 1.0 and pow(x, 3.226) + pow(maxf(p.y - q.y, 0.0) / h, 3.226) < 1.0:
			return true
	return false


## Algum tubo passa a menos de r deste ponto?
func close(p: Vector3, r: float) -> bool:
	for tb: Dictionary in tubes:
		if not (tb["box"] as AABB).grow(r).has_point(p):
			continue
		var pts: PackedVector3Array = tb["pts"]
		for i in range(0, pts.size(), 2):
			if p.distance_to(pts[i]) < r + tb["w"][i] + 3.0:
				return true
	return false


## O ponto esta sobre a planta de algum tubo, do piso dele para cima?
func inside_plan(p: Vector3, less: float) -> bool:
	for tb: Dictionary in tubes:
		var bx: AABB = tb["box"]
		if p.x < bx.position.x or p.x > bx.end.x or p.z < bx.position.z or p.z > bx.end.z:
			continue
		var pts: PackedVector3Array = tb["pts"]
		var rel := p - pts[0]  # na boca o corte acaba reto, onde o piso comeca
		rel.y = 0.0
		if rel.length() < tb["w"][0] * 1.6 and rel.dot(pts[1] - pts[0]) < 0.0:
			continue
		for i in pts.size() - 1:
			var a := Vector2(pts[i].x, pts[i].z)
			var ab := Vector2(pts[i + 1].x, pts[i + 1].z) - a
			var u := clampf((Vector2(p.x, p.z) - a).dot(ab) / maxf(ab.length_squared(), 0.001), 0.0, 1.0)
			if (Vector2(p.x, p.z) - a - ab * u).length() < lerpf(tb["w"][i], tb["w"][i + 1], u) - less and p.y > lerpf(pts[i].y, pts[i + 1].y, u) - 0.4:
				return true
	return false


## Este ponto da parede do tubo t atrapalha outro tubo? O mais estreito (criado
## depois) entra meio metro no maior; o piso do maior fica inteiro.
func _gone(p: Vector3, t: int, floor_part: bool) -> bool:
	for o in tubes.size():
		if o != t and (tubes[o]["id"] == "gruta") == (tubes[t]["id"] == "gruta"):
			if floor_part and t < o:
				continue
			if inside_one(p, o, ((0.02 if tubes[t]["stone"] else 0.9) if floor_part else 0.3) if t > o else 0.06):
				return true
	return not floor_part and _in_well(p, float(tubes[t]["pts"][0].y) + 1.8)


func build() -> void:
	var body := StaticBody3D.new()
	map.add_child(body)
	for t in tubes.size():
		_tube(body, t)
	for w: Array in wells:
		_shaft(body, w)


func _tube(body: StaticBody3D, t: int) -> void:
	var tb: Dictionary = tubes[t]
	var pts: PackedVector3Array = tb["pts"]
	var stone: bool = tb["stone"]
	var rings: Array = []
	var ns := FastNoiseLite.new()
	ns.frequency = 0.24
	ns.seed = t
	for i in pts.size():
		var dirv := (pts[mini(i + 1, pts.size() - 1)] - pts[maxi(i - 1, 0)])
		dirv.y = 0.0
		var side := dirv.normalized().cross(Vector3.UP)
		var ring := PackedVector3Array()
		var w: float = tb["w"][i]
		var h: float = tb["h"][i]
		for s in SIDES:
			var a := PI * s / (SIDES - 1)
			var x := signf(cos(a)) * pow(absf(cos(a)), 0.62)
			var y := pow(maxf(sin(a), 0.0), 0.62)
			var p := pts[i] + side * x * w + Vector3.UP * y * h
			if not stone:
				var out := (side * x + Vector3.UP * y).normalized()
				p += out * (ns.get_noise_3dv(p * 1.7) * 0.75 + 0.1) * smoothstep(0.0, 0.35, y + 0.1)
			ring.append(p)
		for s in [0.62, 0.0, -0.62]:  # piso
			ring.append(pts[i] - side * s * w + Vector3.UP * (0.0 if stone else ns.get_noise_3dv(pts[i] * 2.0 + side * s * 9.0) * 0.12))
		rings.append(ring)
	var m := SIDES + 3
	var faces := PackedVector3Array()
	var kit := MeshKit.new()
	var vs := PackedVector3Array()
	var nn := PackedVector3Array()
	var cs := PackedColorArray()
	var ix := PackedInt32Array()
	var tris: Array = []
	for ring: PackedVector3Array in rings:
		for p in ring:
			vs.append(p)
			nn.append(Vector3.ZERO)
			cs.append(Color(0.62, 0.58, 0.55, 0.0))
	for i in rings.size() - 1:
		var mid: Vector3 = (pts[i] + pts[i + 1]) * 0.5 + Vector3.UP * tb["h"][i] * 0.45
		for s in m:
			var q := [i * m + s, i * m + (s + 1) % m, (i + 1) * m + (s + 1) % m, (i + 1) * m + s]
			for tr: Array in [[q[0], q[1], q[2]], [q[0], q[2], q[3]]]:
				var a: Vector3 = vs[tr[0]]
				var b: Vector3 = vs[tr[1]]
				var d: Vector3 = vs[tr[2]]
				var ctr := (a + b + d) / 3.0
				var fn := (d - a).cross(b - a)
				if fn.length_squared() < 1e-9:
					continue
				if fn.dot(mid - ctr) < 0.0:
					fn = -fn
					var tmp := b
					b = d
					d = tmp
					tr = [tr[0], tr[2], tr[1]]
				for k: int in tr:
					nn[k] += fn
				tris.append([tr[0], tr[1], tr[2], s])
	for i in nn.size():
		nn[i] = nn[i].normalized()
	# recorta onde outro tubo cruza: perto da borda, pica em pedacos menores
	var work: Array = tris.map(func(tr): return [[vs[tr[0]], vs[tr[1]], vs[tr[2]]], [nn[tr[0]], nn[tr[1]], nn[tr[2]]], 0, tr[3] >= SIDES - 1, tr])
	if stone:  # paredes retas nas pontas fechadas
		for cap: int in tb.get("caps", []):
			var e := pts.size() - 1 if cap < 0 else 0
			var back := (pts[1 if e == 0 else e - 1] - pts[e]).normalized()
			for s in m:
				work.append([[rings[e][s], rings[e][(s + 1) % m], pts[e] + Vector3.UP * tb["h"][e] * 0.4], [back, back, back], 0, false, []])
	for first: Array in work:
		var low: bool = first[3]
		var todo: Array = [first]
		while not todo.is_empty():
			var it: Array = todo.pop_back()
			var q: Array = it[0]
			var e: Array = it[1]
			var out: Array = q.map(func(p: Vector3) -> bool: return _gone(p, t, low))
			out.append(_gone((q[0] + q[1] + q[2]) / 3.0, t, low))
			var gone := out.count(true)
			if gone == 4:
				continue
			var size := maxf(q[0].distance_to(q[1]), maxf(q[1].distance_to(q[2]), q[2].distance_to(q[0])))
			if it[2] < 4 and size > 0.3 and (gone > 0 or (stone and size > 0.7 and tubes.size() > 1 and _near(q, t))):
				var m0: Vector3 = (q[0] + q[1]) / 2
				var m1: Vector3 = (q[1] + q[2]) / 2
				var m2: Vector3 = (q[2] + q[0]) / 2
				var n0: Vector3 = (e[0] + e[1]).normalized()
				var n1: Vector3 = (e[1] + e[2]).normalized()
				var n2: Vector3 = (e[2] + e[0]).normalized()
				for part: Array in [[[q[0], m0, m2], [e[0], n0, n2]], [[m0, q[1], m1], [n0, e[1], n1]], [[m2, m1, q[2]], [n2, n1, e[2]]], [[m0, m1, m2], [n0, n1, n2]]]:
					todo.append([part[0], part[1], it[2] + 1])
				continue
			# corte exato: acha na aresta o ponto onde o outro tubo comeca
			var pp: Array = []
			var pn: Array = []
			for k in 3:
				var k2 := (k + 1) % 3
				if not out[k]:
					pp.append(q[k])
					pn.append(e[k])
				if out[k] != out[k2]:
					var a: Vector3 = q[k]
					var b: Vector3 = q[k2]
					for bis in 7:
						var h: Vector3 = (a + b) / 2
						if _gone(h, t, low) == out[k]:
							a = h
						else:
							b = h
					pp.append((a + b) / 2)
					pn.append((e[k] + e[k2]).normalized())
			for k in range(1, pp.size() - 1):
				faces.append_array([pp[0], pp[k], pp[k + 1]])
				if stone:
					kit.tri(pp[0], pp[k], pp[k + 1], pn[0] + pn[k] + pn[k + 1], Valley.STONE.darkened(0.42 if low else 0.3))
				elif it[2] == 0 and gone == 0:
					ix.append_array([first[4][0], first[4][1], first[4][2]])
				else:
					for w: int in [0, k, k + 1]:
						ix.append(vs.size())
						vs.append(pp[w])
						nn.append(pn[w])
						cs.append(Color(0.62, 0.58, 0.55, 0.0))
	# fecha a ponta que termina na rocha
	for cap: int in ([] if stone else tb.get("caps", [])):
		var e := pts.size() - 1 if cap < 0 else 0
		var c: Vector3 = pts[e] + Vector3.UP * tb["h"][e] * 0.4
		var o := vs.size()
		vs.append(c + (pts[e] - pts[1 if e == 0 else e - 1]).normalized() * 0.7)
		nn.append(pts[1 if e == 0 else e - 1] - pts[e])
		cs.append(Color(0.62, 0.58, 0.55, 0.0))
		var base := (rings.size() - 1 if cap < 0 else 0) * m
		for s in m:
			var a := base + s
			var b := base + (s + 1) % m
			ix.append_array([a, b, o])
			faces.append_array([vs[a], vs[b], vs[o]])
	var mi := MeshInstance3D.new()
	if stone:
		mi.mesh = kit.mesh()
	else:
		# a parede vale dos dois lados: onde o tubo alarga, um triangulo pode virar
		var back := PackedInt32Array()
		for i in range(0, ix.size(), 3):
			back.append_array([ix[i], ix[i + 2], ix[i + 1]])
		ix.append_array(back)
		var k := RockKit.new()
		k.v = vs
		k.n = nn
		k.c = cs
		k.ix = ix
		mi.mesh = k.mesh()
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_DOUBLE_SIDED  # o sol nao entra
	map.add_child(mi)
	tb["node"] = mi
	_collide(body, faces)


static func _collide(body: StaticBody3D, faces: PackedVector3Array) -> void:
	var shape := ConcavePolygonShape3D.new()
	shape.backface_collision = true
	shape.set_faces(faces)
	var cs := CollisionShape3D.new()
	cs.shape = shape
	body.add_child(cs)


## Algum outro tubo passa perto deste triangulo?
func _near(q: Array, t: int) -> bool:
	for o in tubes.size():
		if o != t and tubes[o]["stone"]:
			var bx: AABB = tubes[o]["box"]
			if bx.has_point(q[0]) or bx.has_point(q[1]) or bx.has_point(q[2]):
				return true
	return false


func _in_well(p: Vector3, from_y: float) -> bool:
	for w: Array in wells:
		if p.y > from_y and Vector2(p.x - w[0], p.z - w[1]).length() < w[2]:
			return true
	return false


## Poco: cilindro de pedra visto por dentro, do teto da passagem ate a boca.
func _shaft(body: StaticBody3D, w: Array) -> void:
	var k := MeshKit.new()
	var top: float = map.ground(w[0], w[1]) + 0.9
	var low: float = w[3]
	var faces := PackedVector3Array()
	for i in 12:
		var a: Vector3 = Vector3(sin(TAU * i / 12), 0, cos(TAU * i / 12)) * (w[2] + 0.12)
		var b: Vector3 = Vector3(sin(TAU * (i + 1) / 12), 0, cos(TAU * (i + 1) / 12)) * (w[2] + 0.12)
		var o := Vector3(w[0], 0, w[1])
		k.quad(o + a + Vector3.UP * low, o + b + Vector3.UP * low, o + b + Vector3.UP * top, o + a + Vector3.UP * top, -a - b, Valley.STONE.darkened(0.35))
		faces.append_array([o + a + Vector3.UP * low, o + b + Vector3.UP * low, o + b + Vector3.UP * top, o + a + Vector3.UP * low, o + b + Vector3.UP * top, o + a + Vector3.UP * top])
	var mi := MeshInstance3D.new()
	mi.mesh = k.mesh()
	map.add_child(mi)
	_collide(body, faces)
