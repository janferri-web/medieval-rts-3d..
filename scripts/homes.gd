class_name Homes
extends Interiors
## Casas do Vale das Pedras Altas: dois andares com escada, sacada, alcapao e
## porao. Mesma ideia de Interiors: tudo numa malha so por construcao.

const H0 := 3.0  # terreo
const H1 := 2.5  # andar de cima
const DEEP := 3.15  # fundura do porao
const WARM := Color(0.62, 0.4, 0.26, 0.9)  # por do sol na janela
const PLASTERED := Color(0.86, 0.77, 0.63, 0.4)
const TILE := Color(0.5, 0.29, 0.21, 0.8)  # telha de barro
const RED := Color(0.5, 0.12, 0.1, 0.1)  # pano

var hw := 0.0
var hl := 0.0
var castle := false  # ala do castelo: teto chato com ameias, sem sacada


static func make(map: Valley, xf: Transform3D, name: String, size: Vector2) -> Homes:
	var i := Homes.new()
	i.v = map
	i.k = MeshKit.new()
	i.at = xf
	i.id = name
	i.glass = WARM
	i.hw = size.x / 2
	i.hl = size.y / 2
	return i


## Buraco da escada do porao, no espaco da casa: (x, z, largura, comprimento).
static func hatch(size: Vector2) -> Rect2:
	return Rect2(-size.x / 2 + T, size.y / 2 - 5.9, 1.25, 4.0)


## Laje com um vao retangular.
func slab(rect: Rect2, hole: Rect2, top: float, thick: float, col: Color) -> void:
	var list: Array[Rect2] = [rect]
	if hole.size.x > 0.0:
		var a := hole.position
		var b := hole.end
		list = [Rect2(rect.position, Vector2(rect.size.x, a.y - rect.position.y)), Rect2(rect.position.x, b.y, rect.size.x, rect.end.y - b.y),
			Rect2(rect.position.x, a.y, a.x - rect.position.x, hole.size.y), Rect2(b.x, a.y, rect.end.x - b.x, hole.size.y)]
	for q in list:
		if q.size.x > 0.02 and q.size.y > 0.02:
			var c := q.get_center()
			part(Vector3(q.size.x, thick, q.size.y), Vector3(c.x, top - thick / 2, c.y), col)


## Escada reta ao longo de z: degraus a vista, rampa lisa na colisao.
func stairs(x: float, z0: float, y0: float, z1: float, y1: float, w: float, col: Color) -> void:
	var m := maxi(3, roundi(absf(y1 - y0) / 0.24))
	for i in m:
		var t := (i + 0.5) / m
		k.box(Vector3(w, 0.07, absf(z1 - z0) / m + 0.05), Vector3(x, lerpf(y0, y1, (i + 1.0) / m if y1 > y0 else float(i) / m) - 0.03, lerpf(z0, z1, t)), col)
	var a := Vector3(x, y0, z0)
	var b := Vector3(x, y1, z1)
	var bs := Basis.looking_at(b - a, Vector3.UP)
	var keep := k.xf
	k.xf = Transform3D(bs, (a + b) / 2)
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.07, 0.26, a.distance_to(b)), Vector3(s * w / 2, -0.12, 0), col.darkened(0.2))
	k.xf = keep
	if y1 < y0:  # descendo: a rampa chega rente ao piso, sem degrau na volta
		a.y += 0.06
		bs = Basis.looking_at(b - a, Vector3.UP)
	v._solid(at * Transform3D(bs, (a + b) / 2), Vector3(w, 0.12, a.distance_to(b) + 0.1), Vector3(0, -0.06, 0))


func rail(a: Vector3, b: Vector3, h := 0.9) -> void:
	var l := a.distance_to(b)
	var yaw := atan2(b.x - a.x, b.z - a.z)
	var mid := (a + b) / 2
	k.box(Vector3(0.08, 0.08, l), mid + Vector3.UP * h, Valley.WOOD, yaw)
	k.box(Vector3(0.05, 0.05, l), mid + Vector3.UP * h * 0.5, Valley.WOOD, yaw)
	for i in maxi(2, roundi(l / 0.7) + 1):
		var q := a.lerp(b, float(i) / maxi(1, roundi(l / 0.7)))
		k.box(Vector3(0.07, h, 0.07), q + Vector3.UP * h / 2, Valley.WOOD.lightened(0.05))
	v._solid(at, Vector3(0.1, h, l), mid + Vector3.UP * h / 2, yaw)


## Parede ao longo de x (side = ao longo de z) com um vao opcional.
func wall(a: Vector3, b: Vector3, h: float, col: Color, gap := INF, gap_w := 1.2, gap_h := 2.15) -> void:
	var along := (b - a).normalized()
	var l := a.distance_to(b)
	var piece := func(u0: float, u1: float, y0: float, y1: float) -> void:
		if u1 - u0 < 0.02:
			return
		var c := a + along * (u0 + u1) / 2 + Vector3.UP * (y0 + y1) / 2
		part(Vector3(u1 - u0, y1 - y0, T) if absf(along.x) > 0.5 else Vector3(T, y1 - y0, u1 - u0), c, col)
	if gap == INF:
		piece.call(0.0, l, 0.0, h)
		return
	piece.call(0.0, gap - gap_w / 2, 0.0, h)
	piece.call(gap + gap_w / 2, l, 0.0, h)
	piece.call(gap - gap_w / 2, gap + gap_w / 2, gap_h, h)


func lantern(p: Vector3, drop := 0.5) -> void:
	k.box(Vector3(0.02, drop, 0.02), p - Vector3.UP * drop / 2, IRON)
	var q := p - Vector3.UP * (drop + 0.16)
	k.box(Vector3(0.2, 0.03, 0.2), q + Vector3.UP * 0.16, IRON)
	k.box(Vector3(0.2, 0.03, 0.2), q - Vector3.UP * 0.14, IRON)
	k.box(Vector3(0.12, 0.22, 0.12), q, Color(1.0, 0.62, 0.25, 0.9))
	v.candles.append([at * (q - Vector3.UP * 0.05), 0.5])


func rug(p: Vector3, size: Vector2, col: Color, yaw := 0.0) -> void:
	k.box(Vector3(size.x, 0.02, size.y), p + Vector3.UP * 0.04, col, yaw)
	k.box(Vector3(size.x * 0.82, 0.02, size.y * 0.8), p + Vector3.UP * 0.047, col.lightened(0.16), yaw)
	k.box(Vector3(size.x * 0.6, 0.02, size.y * 0.55), p + Vector3.UP * 0.054, col.darkened(0.12), yaw)


func picture(p: Vector3, size: Vector2, side: bool, col: Color) -> void:
	var s := func(x: float, y: float, z: float) -> Vector3: return Vector3(z, y, x) if side else Vector3(x, y, z)
	k.box(s.call(size.x + 0.12, size.y + 0.12, 0.05), p, Valley.WOOD.lightened(0.12))
	k.box(s.call(size.x, size.y, 0.07), p, col)
	k.box(s.call(size.x, size.y * 0.35, 0.075), p - Vector3.UP * size.y * 0.32, col.darkened(0.45))


func plates(p: Vector3) -> void:
	for i in 3:
		var q := p + Vector3((i - 1) * 0.42, 0, 0.12 * (i % 2))
		k.cone(0.09, 0.13, 0.03, q, Color(0.6, 0.55, 0.45, 0.96), 9)
		k.cone(0.045, 0.05, 0.11, q + Vector3(0.17, 0, -0.12), Valley.WOOD.lightened(0.15), 7)
	k.cone(0.03, 0.03, 0.2, p + Vector3(0.1, 0, 0.25), Color(0.12, 0.2, 0.14, 0.96), 6)
	k.cone(0.015, 0.012, 0.09, p + Vector3(0.1, 0.2, 0.25), Color(0.12, 0.2, 0.14, 0.96), 6)


func books(p: Vector3, count: int, side := false) -> void:
	var u := 0.0
	for i in count:
		var th: float = v.rng.randf_range(0.035, 0.07)
		var h: float = v.rng.randf_range(0.2, 0.3)
		var tone: Color = [Color(0.36, 0.1, 0.08), Color(0.12, 0.2, 0.3), Color(0.2, 0.27, 0.14), Color(0.42, 0.33, 0.18)][i % 4]
		var o := Vector3(0, h / 2, u) if side else Vector3(u, h / 2, 0)
		k.box(Vector3(0.18, h, th) if side else Vector3(th, h, 0.18), p + o, tone)
		u += th + 0.004


func bench(p: Vector3, l: float, side := false) -> void:
	k.box(Vector3(0.34, 0.07, l) if side else Vector3(l, 0.07, 0.34), p + Vector3.UP * 0.46, Valley.WOOD_OLD)
	for s: float in [-1.0, 1.0]:
		var o: float = s * (l / 2 - 0.15)
		k.box(Vector3(0.3, 0.45, 0.07) if side else Vector3(0.07, 0.45, 0.3), p + (Vector3(0, 0.22, o) if side else Vector3(o, 0.22, 0)), Valley.WOOD)


func wardrobe(p: Vector3, side := false) -> void:
	var s := func(x: float, y: float, z: float) -> Vector3: return Vector3(z, y, x) if side else Vector3(x, y, z)
	k.box(s.call(1.2, 1.9, 0.5), p + Vector3.UP * 0.95, Valley.WOOD.lightened(0.05))
	k.box(s.call(1.3, 0.1, 0.58), p + Vector3.UP * 1.92, Valley.WOOD)
	for e: float in [-1.0, 1.0]:
		k.box(s.call(0.5, 1.6, 0.54), p + s.call(e * 0.28, 0.95, 0.0), Valley.WOOD.darkened(0.12))
	v._solid(at, s.call(1.2, 1.9, 0.5), p + Vector3.UP * 0.95)


func sacks(p: Vector3, count := 3) -> void:
	for i in count:
		var q := p + Vector3((i % 2) * 0.5, 0.0, (i / 2) * 0.45)
		k.cone(0.26, 0.3, 0.34, q, Color(0.55, 0.46, 0.32, 0.1), 8, i * 0.3)
		k.cone(0.3, 0.09, 0.22, q + Vector3.UP * 0.34, Color(0.55, 0.46, 0.32, 0.1), 8, i * 0.3)


## A casa inteira. style: 0 enxaimel, 1 tabuas em cima, 2 pedra ate em cima.
func home(style: int, door_x: float, cellar: bool) -> void:
	var w := hw * 2
	var l := hl * 2
	var st := hatch(Vector2(w, l))
	var none := Rect2()
	var stone_col := OldTown.SAND.lightened(0.06)
	var plaster := PLASTERED.darkened([0.0, 0.1, 0.05][style])
	var base_out: Color = stone_col if style != 0 else plaster.darkened(0.08)
	# --- terreo
	k.box(Vector3(w + 0.16, 1.5, 0.2), Vector3(0, -0.2, -hl), stone_col)
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.2, 1.5, l + 0.16), Vector3(s * hw, -0.2, 0), stone_col)
	for e in [[-hw, door_x - DOOR_W / 2], [door_x + DOOR_W / 2, hw]]:
		k.box(Vector3(e[1] - e[0], 1.5, 0.2), Vector3((e[0] + e[1]) / 2, -0.2, hl), stone_col)
	wall(Vector3(-hw, 0, -hl + T / 2), Vector3(hw, 0, -hl + T / 2), H0, base_out)
	for s: float in [-1.0, 1.0]:
		wall(Vector3(s * (hw - T / 2), 0, -hl + T), Vector3(s * (hw - T / 2), 0, hl - T), H0, base_out)
	wall(Vector3(-hw, 0, hl - T / 2), Vector3(hw, 0, hl - T / 2), H0, base_out, door_x + hw, DOOR_W, DOOR_H)
	slab(Rect2(-hw + 0.05, -hl + 0.05, w - 0.1, l - 0.1), st if cellar else none, 0.03, 0.3, Valley.WOOD_OLD.darkened(0.12))
	v.rooms[id] = {"at": at, "inv": at.affine_inverse(), "half": Vector2(hw, hl), "h": H0 + H1 + 2.0, "stone": false, "door": at * Vector3(door_x, 0, hl)}
	v.doors.append([at * Vector3(door_x, 0, hl), (at.basis * Vector3.BACK).normalized()])
	door(door_x, hl, Valley.WOOD, Valley.WOOD.lightened(0.05))
	if cellar:
		rail(Vector3(st.end.x + 0.05, 0, st.position.y + 0.9), Vector3(st.end.x + 0.05, 0, st.end.y))
		stairs(st.get_center().x, st.position.y, 0.0, st.end.y, -DEEP, 1.1, Valley.WOOD_OLD)
	# --- andar de cima, um pouco mais largo
	var up := H0 + 0.16
	var hole := Rect2(st.position.x, hl - 5.6, 1.25, 3.7)
	var x2 := hw + 0.22
	var z2 := hl + 0.22
	slab(Rect2(-x2, -z2, x2 * 2, z2 * 2), hole, up, 0.2, Valley.WOOD_OLD.darkened(0.05))
	stairs(st.get_center().x, hl - 1.3, 0.03, hl - 5.6, up, 1.1, Valley.WOOD_OLD)
	rail(Vector3(hole.end.x + 0.05, up, hole.position.y + 0.9), Vector3(hole.end.x + 0.05, up, hole.end.y))
	rail(Vector3(hole.position.x, up, hole.end.y + 0.05), Vector3(hole.end.x, up, hole.end.y + 0.05))
	var top_col: Color = [plaster, Valley.WOOD.lightened(0.12), stone_col][style]
	wall(Vector3(-x2, up, -z2 + T / 2), Vector3(x2, up, -z2 + T / 2), H1, top_col)
	for s: float in [-1.0, 1.0]:
		wall(Vector3(s * (x2 - T / 2), up, -z2 + T), Vector3(s * (x2 - T / 2), up, z2 - T), H1, top_col)
	wall(Vector3(-x2, up, z2 - T / 2), Vector3(x2, up, z2 - T / 2), H1, top_col, door_x + x2, 1.3, 2.1)
	if style != 2:
		_timber(x2, z2, up, door_x)
	else:
		k.box(Vector3(x2 * 2 + 0.1, 0.18, z2 * 2 + 0.1), Vector3(0, up - 0.1, 0), Valley.WOOD)
	var ey := up + H1
	var rise := 0.0 if castle else x2 * OldTown.FLAT
	if castle:
		slab(Rect2(-x2, -z2, x2 * 2, z2 * 2), none, ey + 0.3, 0.32, stone_col.darkened(0.12))
		Castle.crown(k, Vector3(0, ey + 0.3, 0), x2 * 2 + 0.2, z2 * 2 + 0.2, stone_col, "nsew")
		for s: float in [-1.0, 1.0]:
			v._solid(at, Vector3(x2 * 2, 1.3, 0.4), Vector3(0, ey + 0.95, s * (z2 - 0.1)))
			v._solid(at, Vector3(0.4, 1.3, z2 * 2), Vector3(s * (x2 - 0.1), ey + 0.95, 0))
	else:
		k.gable(x2 * 2, z2 * 2, rise, Vector3(0, ey, 0), OldTown.TILES[id.length() % 3], top_col, 0.36)
		for s: float in [-1.0, 1.0]:  # empena vista de dentro
			k.tri(Vector3(-x2, ey, s * (z2 - 0.06)), Vector3(x2, ey, s * (z2 - 0.06)), Vector3(0, ey + rise, s * (z2 - 0.06)), Vector3(0, 0, -s), top_col.darkened(0.2))
			var cs := CollisionShape3D.new()
			var shape := ConvexPolygonShape3D.new()
			for z: float in [s * (z2 - 0.2), s * z2]:
				for q: Vector2 in [Vector2(-x2, ey), Vector2(x2, ey), Vector2(0, ey + rise)]:
					shape.points = shape.points + PackedVector3Array([Vector3(q.x, q.y, z)])
			cs.shape = shape
			cs.transform = at
			v.solids.add_child(cs)
		var slope := Vector2(x2, rise).length() + 0.36
		for s: float in [-1.0, 1.0]:  # telhado firme: aguenta quem anda em cima
			var b := Basis(Vector3.BACK, -s * atan2(rise, x2))
			v._solid(at * Transform3D(b, Vector3(s * x2 / 2, ey + rise / 2, 0)), Vector3(slope, 0.24, z2 * 2 + 0.7), Vector3(s * 0.17, 0.08, 0))
	for i in 3:  # tesouras do telhado, a vista
		var z := lerpf(-z2 * 0.6, z2 * 0.6, i / 2.0)
		k.box(Vector3(x2 * 2 - 0.4, 0.2, 0.2), Vector3(0, ey, z), Valley.WOOD)
		if not castle:
			k.box(Vector3(0.16, rise * 0.9, 0.16), Vector3(0, ey + rise * 0.45, z), Valley.WOOD)
	beams(w, l, H0 - 0.02)
	# --- sacada curta sobre o beco, apoiada em maos-francesas
	var deep := 1.15
	var bx := w * 0.28
	part(Vector3(bx * 2, 0.14, deep), Vector3(door_x * 0.5, up - 0.07, z2 + deep / 2), Valley.WOOD)
	rail(Vector3(door_x * 0.5 - bx, up, z2 + deep - 0.05), Vector3(door_x * 0.5 + bx, up, z2 + deep - 0.05))
	for s: float in [-1.0, 1.0]:
		rail(Vector3(door_x * 0.5 + s * bx, up, z2 + 0.1), Vector3(door_x * 0.5 + s * bx, up, z2 + deep - 0.05))
		var foot := Vector3(door_x * 0.5 + s * (bx - 0.12), up - 0.55, z2 + deep * 0.4)
		var keep := k.xf
		k.xf = Transform3D(Basis(Vector3.RIGHT, 0.75), foot)
		k.box(Vector3(0.14, 1.2, 0.14), Vector3.ZERO, Valley.WOOD)
		k.xf = keep
	# --- janelas
	var shutter: Color = [Color(0.2, 0.3, 0.36, 0.6), Color(0.38, 0.16, 0.1, 0.6), Color(0.2, 0.3, 0.2, 0.6)][id.length() % 3]
	for s: float in [-1.0, 1.0]:
		for q: float in [-0.26, 0.22]:
			if s < 0.0 and q > 0.0:
				continue  # atras da escada
			_both(Vector3(s * hw, 1.65, l * q), s * PI / 2, shutter)
			_both(Vector3(s * x2, up + 1.3, l * q), s * PI / 2, shutter)
	_both(Vector3(-w * 0.12, up + 1.3, -z2), PI, shutter)
	var side_x := door_x - 2.1 if door_x > 0.0 else door_x + 2.1
	_both(Vector3(side_x, 1.65, hl), 0.0, shutter)
	# --- chamine, por tras da lareira
	var cx := hw * 0.45
	k.box(Vector3(1.5, H0, 0.6), Vector3(cx, H0 / 2, -hl - 0.25), stone_col)
	k.box(Vector3(0.9, H1 + rise * 0.75 + 1.2, 0.7), Vector3(cx, H0 + (H1 + rise * 0.75 + 1.2) / 2, -z2 - 0.2), stone_col)
	k.box(Vector3(1.1, 0.2, 0.9), Vector3(cx, H0 + H1 + rise * 0.75 + 1.2, -z2 - 0.2), stone_col.darkened(0.2))
	v._solid(at, Vector3(1.5, 6.5, 0.7), Vector3(cx, 3.25, -hl - 0.25))
	(v as PedrasAltas).smokes.append(at * Vector3(cx, H0 + H1 + rise * 0.75 + 1.3, -z2 - 0.2))
	hearth(Vector3(cx, 0, -hl + T + 0.42))


## Cabana de um comodo so, de troncos, para o alto dos penhascos.
func cabin() -> void:
	const H := 2.5
	var log_c := Valley.WOOD.lightened(0.1)
	k.box(Vector3(hw * 2 + 0.3, 1.6, hl * 2 + 0.3), Vector3(0, -0.76, 0), Valley.STONE)
	v._solid(at, Vector3(hw * 2, 0.3, hl * 2), Vector3(0, -0.09, 0))
	k.box(Vector3(hw * 2 - 0.2, 0.1, hl * 2 - 0.2), Vector3(0, 0.03, 0), Valley.WOOD_OLD)
	wall(Vector3(-hw, 0, -hl + T / 2), Vector3(hw, 0, -hl + T / 2), H, log_c)
	wall(Vector3(-hw, 0, hl - T / 2), Vector3(hw, 0, hl - T / 2), H, log_c, hw - 0.7, 1.4, 2.1)
	for s: float in [-1.0, 1.0]:
		wall(Vector3(s * (hw - T / 2), 0, -hl + T), Vector3(s * (hw - T / 2), 0, hl - T), H, log_c)
		for i in 8:  # troncos redondos a vista, cruzados nos cantos
			var y := 0.16 + i * 0.31
			k.xf = Transform3D(Basis(Vector3.RIGHT, PI / 2), Vector3(s * hw, y, -hl - 0.3))
			k.cone(0.16, 0.16, hl * 2 + 0.6, Vector3.ZERO, log_c.darkened(0.07 * (i % 3)), 7)
			if s < 0.0:
				k.xf = Transform3D(Basis(Vector3.BACK, -PI / 2), Vector3(-hw - 0.3, y + 0.1, -hl))
				k.cone(0.16, 0.16, hw * 2 + 0.6, Vector3.ZERO, log_c.darkened(0.07 * (i % 3)), 7)
			k.xf = Transform3D.IDENTITY
		_both(Vector3(s * (hw + 0.14), 1.5, 0.3), s * PI / 2, Color(0.2, 0.3, 0.36, 0.6))
	k.gable(hw * 2 + 0.3, hl * 2 + 0.2, 2.1, Vector3(0, H, 0), Valley.SHINGLE, log_c, 0.8)
	for s: float in [-1.0, 1.0]:
		k.tri(Vector3(-hw, H, s * (hl - 0.05)), Vector3(hw, H, s * (hl - 0.05)), Vector3(0, H + 2.0, s * (hl - 0.05)), Vector3(0, 0, -s), log_c.darkened(0.25))
		v._solid(at * Transform3D(Basis(Vector3.BACK, -s * atan2(2.1, hw)), Vector3(s * (hw + 0.6) / 2, H + 0.95, 0)), Vector3(Vector2(hw, 2.1).length() + 0.9, 0.24, hl * 2 + 1.6), Vector3.ZERO)
	k.box(Vector3(0.95, 2.1, 0.07), Vector3(-0.7 - 1.15, 1.05, hl + 0.35), Valley.WOOD, 0.3)  # porta aberta
	k.box(Vector3(0.8, 5.4, 0.7), Vector3(1.2, 2.2, -hl - 0.3), Valley.STONE)
	v._solid(at, Vector3(0.9, 5.4, 0.8), Vector3(1.2, 2.7, -hl - 0.3))
	(v as PedrasAltas).smokes.append(at * Vector3(1.2, 5.0, -hl - 0.3))
	v.rooms[id] = {"at": at, "inv": at.affine_inverse(), "half": Vector2(hw, hl), "h": H + 1.8, "stone": false, "door": at * Vector3(-0.7, 0, hl)}
	v.doors.append([at * Vector3(-0.7, 0, hl), (at.basis * Vector3.BACK).normalized()])
	hearth(Vector3(1.2, 0, -hl + T + 0.4))
	bed(Vector3(-hw + T + 0.6, 0, -hl + T + 1.1))
	rug(Vector3(0.2, 0.05, 0.4), Vector2(1.7, 1.3), RED)
	lantern(Vector3(0, H, 0.6), 0.3)
	table(Vector3(hw - T - 0.55, 0, 1.2), Vector2(0.9, 1.2))
	stool(Vector3(hw - T - 1.4, 0, 1.2))
	candle(Vector3(hw - T - 0.5, 0.86, 1.5))
	match id:
		"cabana_vigia":
			loot(Vector3(-0.2, 0.09, -hl + 0.75), "bau", {"shuriken_4": 5})
		"cabana_eremita":
			books(Vector3(hw - T - 0.5, 0.86, 0.7), 6, true)
			loot(Vector3(-0.2, 0.09, -hl + 0.75), "bau", {"remedio": 2})
		_:
			sacks(Vector3(-0.4, 0.08, -hl + 0.65), 2)
			loot(Vector3(-hw + 0.8, 0.09, 1.2), "pote", {"kunai_classica": 3}, PI / 2)


func _timber(x2: float, z2: float, up: float, _door_x: float) -> void:
	var wd := Valley.WOOD.darkened(0.12)
	for s: float in [-1.0, 1.0]:
		for i in 5:
			var t := i / 4.0
			k.box(Vector3(0.17, H1, 0.08), Vector3(lerpf(-x2 + 0.08, x2 - 0.08, t), up + H1 / 2, s * (z2 + 0.03)), wd)
			k.box(Vector3(0.08, H1, 0.17), Vector3(s * (x2 + 0.03), up + H1 / 2, lerpf(-z2 + 0.08, z2 - 0.08, t)), wd)
		for y in [up - 0.06, up + H1 - 0.1]:
			k.box(Vector3(x2 * 2 + 0.12, 0.22, 0.12), Vector3(0, y, s * (z2 + 0.02)), wd)
			k.box(Vector3(0.12, 0.22, z2 * 2 + 0.12), Vector3(s * (x2 + 0.02), y, 0), wd)
		for e: float in [-1.0, 1.0]:  # escoras inclinadas nos cantos
			var ln := Vector2(x2 * 0.5, H1).length()
			k.box(Vector3(0.14, ln, 0.07), Vector3(e * x2 * 0.75, up + H1 / 2, s * (z2 + 0.035)), wd, 0.0, e * atan2(x2 * 0.5, H1))


## Janela por fora e o vidro por dentro.
func _both(p: Vector3, yaw: float, shutter: Color) -> void:
	var out := Vector3(sin(yaw), 0, cos(yaw))
	v._window(k, p + out * 0.02, yaw, shutter)
	pane(p - out * (T + 0.02), Vector2(0.75, 0.95), absf(out.x) > 0.5)


## Sala de pedra embaixo da casa. opens: [lado ("x+", "x-", "z+", "z-"), posicao].
func cellar(name: String, h: float, opens: Array) -> void:
	var y := -DEEP
	var col := Valley.STONE.darkened(0.28)
	var gap := func(side: String) -> float:
		for o: Array in opens:
			if o[0] == side:
				return o[1]
		return INF
	for s: float in [-1.0, 1.0]:
		var g: float = gap.call("z+" if s > 0 else "z-")
		wall(Vector3(-hw, y, s * (hl - T / 2)), Vector3(hw, y, s * (hl - T / 2)), h, col, g + hw if g != INF else INF, 2.0, 2.3)
		g = gap.call("x+" if s > 0 else "x-")
		wall(Vector3(s * (hw - T / 2), y, -hl + T), Vector3(s * (hw - T / 2), y, hl - T), h, col, g + hl - T if g != INF else INF, 2.0, 2.3)
	part(Vector3(hw * 2, 0.3, hl * 2), Vector3(0, y - 0.15, 0), Valley.STONE.darkened(0.4))
	for i in 4:
		k.box(Vector3(hw * 2 - 1.8, 0.2, 0.22), Vector3(0.65, -0.38, lerpf(-hl * 0.7, hl * 0.7, i / 3.0)), Valley.WOOD)
	var low := at * Transform3D(Basis.IDENTITY, Vector3(0, y, 0))
	v.rooms[name] = {"at": low, "inv": low.affine_inverse(), "half": Vector2(hw, hl), "h": h - 0.2, "stone": true, "door": low * Vector3.ZERO}


func finish() -> void:
	var mi := MeshInstance3D.new()
	if v.bairros:
		v.bairros.put(mi, k)
	else:
		mi.mesh = k.mesh()
	mi.transform = at
	v.add_child(mi)


# ------------------------------------------------------------------ moveis

func fill() -> void:
	var up := H0 + 0.16
	var bx := hw - T
	var bz := hl - T
	lantern(Vector3(0.6, H0 - 0.15, 0.4), 0.35)
	lantern(Vector3(0.6, up + H1, 0.0), 0.55)
	match id:
		"mercador":
			hall_rug(Color(0.4, 0.26, 0.12, 0.1))
			table(Vector3(bx - 1.0, 0, 0.6), Vector2(1.0, 2.0))
			for i in 4:
				k.cone(0.06, 0.05, 0.14, Vector3(bx - 1.2 + 0.25 * (i % 2), 0.86, 0.0 + i * 0.35), Color(0.5, 0.38, 0.16, 0.98), 7)
			shelf(Vector3(bx - 0.22, 0, -1.6), true)
			for i in 2:
				crate(Vector3(0.2 + i * 0.95, 0, -bz + 0.5), 0.8)
			bed(Vector3(bx - 0.7, up, -bz + 1.2))
			wardrobe(Vector3(bx - 0.3, up, 1.4), true)
			loot(Vector3(0.4, up + 0.05, -bz + 0.6), "bau", {"kunai_classica": 3})
		"viuva":
			hall_rug(Color(0.2, 0.12, 0.2, 0.1))
			table(Vector3(bx - 1.2, 0, 0.8), Vector2(1.3, 0.9))
			candle(Vector3(bx - 1.2, 0.86, 0.8))
			stool(Vector3(bx - 2.2, 0, 1.0), true)
			picture(Vector3(bx - 0.01, 1.7, -0.6), Vector2(0.7, 0.9), true, Color(0.24, 0.2, 0.2))
			barrel(Vector3(-0.6, 0, -bz + 0.45))
			bed(Vector3(bx - 0.7, up, -bz + 1.2))
			shelf(Vector3(bx - 0.22, up, 1.2), true)
			loot(Vector3(0.6, up + 0.05, -bz + 0.5), "pote", {"remedio": 1})
		"cozinha":
			for z: float in [-1.4, 2.2]:
				table(Vector3(1.2, 0, z), Vector2(2.6, 1.0))
				plates(Vector3(1.2, 0.87, z))
			for i in 6:  # panelas de ferro na viga
				k.cone(0.16, 0.2, 0.2, Vector3(0.0 + i * 0.5, H0 - 0.62, 0.4), IRON, 9)
			for i in 3:
				barrel(Vector3(-bx + 0.5 + i * 0.85, 0, -bz + 0.45))
			sacks(Vector3(bx - 0.9, 0, 4.6), 4)
			shelf(Vector3(bx - 0.22, 0, 0.6), true, 2.4)
			for i in 3:  # aposentos em cima
				bed(Vector3(bx - 0.7, up, -bz + 1.3 + i * 3.2))
			wardrobe(Vector3(0.6, up, -bz + 0.3))
			rug(Vector3(1.0, up, 0.5), Vector2(2.6, 5.0), RED)
			loot(Vector3(2.0, up + 0.05, -bz + 0.5), "bau", {"remedio": 2})
		"armaria":
			for i in 7:  # lancas e espadas na parede
				k.box(Vector3(0.05, 2.0, 0.05), Vector3(bx - 0.08, 1.3, -4.0 + i * 0.45), Valley.WOOD.lightened(0.1))
				k.cone(0.06, 0.0, 0.3, Vector3(bx - 0.08, 2.3, -4.0 + i * 0.45), IRON.lightened(0.2), 5)
			for i in 5:
				k.box(Vector3(0.04, 0.95, 0.07), Vector3(bx - 0.05, 1.7, 0.4 + i * 0.4), Color(0.45, 0.46, 0.5, 0.98))
			table(Vector3(1.4, 0, -2.0), Vector2(2.2, 1.0))
			candle(Vector3(1.0, 0.86, -2.0))
			crate(Vector3(0.4, 0, -bz + 0.6), 0.9)
			crate(Vector3(bx - 0.6, 0, 4.8), 1.0)
			for i in 3:  # biblioteca em cima
				shelf(Vector3(bx - 0.22, up, -4.6 + i * 2.8), true, 2.4)
				books(Vector3(bx - 0.2, up + 0.78, -5.4 + i * 2.8), 14, true)
			table(Vector3(0.8, up, 1.0), Vector2(1.8, 1.0))
			books(Vector3(0.3, up + 0.86, 1.0), 6)
			candle(Vector3(1.3, up + 0.86, 1.0))
			loot(Vector3(0.6, up + 0.05, -bz + 0.6), "bau", {"shuriken_4": 6})
		"taverna":
			rug(Vector3(1.2, 0, 0.8), Vector2(3.6, 2.6), RED)
			for p in [Vector3(bx - 1.1, 0, 0.2), Vector3(bx - 1.1, 0, 2.4), Vector3(0.3, 0, -1.0)]:
				table(p, Vector2(1.6, 0.85))
				bench(p + Vector3(0, 0, 0.68), 1.5)
				bench(p - Vector3(0, 0, 0.68), 1.5)
				plates(p + Vector3(0, 0.87, 0))
				candle(p + Vector3(0.6, 0.86, 0.2))
			for i in 3:
				barrel(Vector3(-0.9 + i * 0.85, 0, -bz + 0.45))
			for i in 2:
				k.box(Vector3(2.4, 0.06, 0.3), Vector3(-1.4, 1.5 + i * 0.5, -bz + 0.16), Valley.WOOD)
				for j in 7:
					k.cone(0.05, 0.045, 0.2, Vector3(-2.4 + j * 0.33, 1.53 + i * 0.5, -bz + 0.16), [Color(0.12, 0.2, 0.14, 0.96), Color(0.35, 0.22, 0.12, 0.96), Color(0.4, 0.12, 0.1, 0.96)][j % 3], 6)
			picture(Vector3(bx - 0.01, 1.75, 0.0), Vector2(0.9, 0.6), true, Color(0.25, 0.32, 0.38))
			for i in 2:
				bed(Vector3(bx - 0.6, up, -bz + 1.2 + i * 3.4))
				k.box(Vector3(0.5, 0.5, 0.5), Vector3(bx - 0.35, up + 0.25, -bz + 2.6 + i * 1.2), Valley.WOOD)
			rug(Vector3(0.4, up, 0.4), Vector2(2.0, 1.5), Color(0.14, 0.2, 0.3, 0.4))
			wardrobe(Vector3(-bx + 0.9, up, -bz + 0.3))
			loot(Vector3(bx - 1.9, up + 0.02, -bz + 0.4), "bau", {"kunai_pequena": 4})
		"pescador":
			rug(Vector3(0.8, 0, 0.6), Vector2(2.4, 1.8), Color(0.12, 0.2, 0.28, 0.4))
			table(Vector3(bx - 0.95, 0, 0.9), Vector2(1.3, 1.0))
			plates(Vector3(bx - 0.95, 0.87, 0.9))
			stool(Vector3(bx - 2.0, 0, 0.9))
			stool(Vector3(bx - 0.95, 0, 1.9))
			candle(Vector3(bx - 0.5, 0.86, 0.6))
			_net(Vector3(bx - 0.03, 1.7, -1.2), 1.8, 1.5)
			for i in 4:  # varas de pesca encostadas
				k.xf = Transform3D(Basis(Vector3.BACK, 0.09 + i * 0.02), Vector3(-0.5 + i * 0.16, 1.25, -bz + 0.2))
				k.box(Vector3(0.03, 2.5, 0.03), Vector3.ZERO, Valley.WOOD.lightened(0.15))
			k.xf = Transform3D.IDENTITY
			barrel(Vector3(-0.2, 0, -bz + 0.5))
			for i in 5:  # peixe secando na viga
				k.box(Vector3(0.05, 0.34, 0.12), Vector3(0.2 + i * 0.3, H0 - 0.45, -1.2), Color(0.5, 0.48, 0.42))
			bed(Vector3(bx - 0.6, up, -bz + 1.3))
			wardrobe(Vector3(bx - 0.3, up, 1.0), true)
			picture(Vector3(0.9, up + 1.45, -hl - 0.22 + T + 0.04), Vector2(1.0, 0.6), false, Color(0.2, 0.34, 0.42))
			loot(Vector3(0.6, up + 0.02, -bz + 0.4), "bau", {"kunai_classica": 3})
		"curandeira":
			shelf(Vector3(-1.4, 0, -bz + 0.22))
			shelf(Vector3(bx - 0.22, 0, 0.6), true)
			table(Vector3(0.9, 0, 0.5), Vector2(1.8, 0.9))
			candle(Vector3(1.6, 0.86, 0.5))
			for i in 4:
				k.cone(0.06, 0.05, 0.14, Vector3(0.2 + i * 0.28, 0.86, 0.35 + 0.2 * (i % 2)), [Color(0.2, 0.32, 0.2, 0.96), Color(0.4, 0.2, 0.12, 0.96), Color(0.2, 0.26, 0.36, 0.96), Color(0.5, 0.45, 0.3)][i], 7)
			for i in 9:
				k.cone(0.02, 0.12, 0.42, Vector3(-1.0 + i * 0.42, H0 - 0.6, 1.5 * (i % 2)), Color(0.24, 0.32, 0.16) if i % 3 else Color(0.36, 0.24, 0.4), 5)
			rug(Vector3(0.8, 0, 1.9), Vector2(2.2, 1.4), Color(0.18, 0.26, 0.16, 0.4))
			loot(Vector3(bx - 0.5, 0.05, -bz + 1.2), "pote", {"remedio": 1})
			bed(Vector3(bx - 0.6, up, -bz + 1.3))
			table(Vector3(bx - 0.6, up, 1.3), Vector2(0.9, 1.4))
			books(Vector3(bx - 0.6, up + 0.86, 0.8), 7, true)
			candle(Vector3(bx - 0.5, up + 0.86, 1.7))
			loot(Vector3(0.6, up + 0.02, -bz + 0.4), "bau", {"remedio": 2})
		"padeiro":
			# forno de barro ao lado da lareira
			k.cone(0.85, 0.8, 0.9, Vector3(-0.6, 0, -bz + 0.95), Valley.STONE, 10)
			k.cone(0.8, 0.12, 0.75, Vector3(-0.6, 0.9, -bz + 0.95), PLASTERED.darkened(0.35), 10)
			k.box(Vector3(0.5, 0.34, 0.1), Vector3(-0.6, 1.1, -bz + 1.68), Color(1.0, 0.35, 0.08, 0.9))
			v._solid(at, Vector3(1.6, 1.7, 1.6), Vector3(-0.6, 0.85, -bz + 0.95))
			v.candles.append([at * Vector3(-0.6, 1.1, -bz + 1.8), 0.6])
			table(Vector3(bx - 0.7, 0, 0.8), Vector2(1.0, 2.4))
			for i in 6:
				k.cone(0.13, 0.05, 0.11, Vector3(bx - 0.9 + 0.35 * (i % 2), 0.86, -0.05 + i * 0.32), Color(0.56, 0.35, 0.17), 8)
			sacks(Vector3(0.3, 0, 2.2 if hl > 4.2 else 1.6), 4)
			shelf(Vector3(1.0, 0, 0.0) if hw > 5.0 else Vector3(bx - 0.22, 0, -1.6), true)
			bed(Vector3(bx - 0.6, up, -bz + 1.3))
			bed(Vector3(bx - 0.6, up, 1.5))
			rug(Vector3(0.8, up, 0.6), Vector2(1.6, 2.2), RED)
			loot(Vector3(0.6, up + 0.02, -bz + 0.4), "pote", {"kunai_pequena": 3})
		"tecela":
			for z: float in [-1.4, 0.3]:
				k.box(Vector3(0.1, 1.9, 0.1), Vector3(bx - 0.6, 0.95, z), Valley.WOOD)
			for y: float in [0.5, 1.85]:
				k.box(Vector3(0.12, 0.1, 1.9), Vector3(bx - 0.6, y, -0.55), Valley.WOOD)
			k.box(Vector3(0.03, 1.3, 1.5), Vector3(bx - 0.6, 1.2, -0.55), Color(0.2, 0.26, 0.46, 0.4))
			v._solid(at, Vector3(0.3, 1.9, 1.9), Vector3(bx - 0.6, 0.95, -0.55))
			stool(Vector3(bx - 1.3, 0, -0.55))
			for i in 6:  # rolos de tecido
				k.xf = Transform3D(Basis(Vector3.RIGHT, PI / 2), Vector3(-0.8 + (i % 3) * 0.3, 0.16 + (i / 3) * 0.26, -bz + 0.2))
				k.cone(0.13, 0.13, 1.0, Vector3.ZERO, [RED, Color(0.2, 0.3, 0.44, 0.4), Color(0.58, 0.46, 0.2, 0.4)][i % 3], 9)
			k.xf = Transform3D.IDENTITY
			table(Vector3(0.6, 0, 1.2), Vector2(1.7, 0.9))
			k.box(Vector3(0.9, 0.03, 0.6), Vector3(0.6, 0.88, 1.2), RED)
			candle(Vector3(1.25, 0.86, 1.2))
			rug(Vector3(0.8, 0, -0.4), Vector2(2.2, 1.6), Color(0.4, 0.3, 0.14, 0.4))
			bed(Vector3(bx - 0.6, up, -bz + 1.3))
			wardrobe(Vector3(bx - 0.3, up, 1.2), true)
			loot(Vector3(0.6, up + 0.02, -bz + 0.4), "bau", {"shuriken_4": 4})
		"anciao":
			# a casa rica: biblioteca, mesa grande e escritorio em cima
			rug(Vector3(1.4, 0, 0.8), Vector2(4.0, 3.0), RED)
			table(Vector3(1.6, 0, 0.8), Vector2(2.6, 1.1))
			for s: float in [-1.0, 1.0]:
				bench(Vector3(1.6, 0, 0.8 + s * 0.85), 2.3)
			plates(Vector3(1.3, 0.87, 0.8))
			candle(Vector3(2.4, 0.86, 0.8))
			candle(Vector3(0.7, 0.86, 0.9))
			shelf(Vector3(-1.6, 0, -bz + 0.22), false, 2.2)
			shelf(Vector3(bx - 0.22, 0, 2.2), true, 2.0)
			picture(Vector3(-bx + 0.01, 1.8, -bz + 0.8), Vector2(0.8, 1.1), true, Color(0.3, 0.2, 0.14))
			for s: float in [-1.0, 1.0]:  # estandartes
				k.box(Vector3(0.6, 1.5, 0.03), Vector3(hw * 0.45 + s * 1.5, 1.9, -bz + 0.03), RED)
			table(Vector3(bx - 0.7, up, -1.0), Vector2(0.9, 1.8))
			books(Vector3(bx - 0.6, up + 0.86, -1.7), 9, true)
			candle(Vector3(bx - 0.8, up + 0.86, -0.4))
			k.box(Vector3(0.4, 0.01, 0.5), Vector3(bx - 0.8, up + 0.87, -1.0), Color(0.7, 0.62, 0.46))
			stool(Vector3(bx - 1.5, up, -1.0))
			shelf(Vector3(0.2, up, -bz + 0.1), false, 2.0)
			books(Vector3(-0.5, up + 1.38, -bz + 0.1), 14)
			bed(Vector3(bx - 0.6, up, 2.4))
			wardrobe(Vector3(bx - 2.2, up, 3.9 if hl > 4.6 else 3.4))
			rug(Vector3(1.2, up, 1.0), Vector2(2.4, 1.8), Color(0.12, 0.16, 0.3, 0.4))
			loot(Vector3(bx - 1.9, up + 0.02, -bz + 0.45), "bau", {"kunai_classica": 4})
		"cacador":
			table(Vector3(bx - 0.95, 0, 0.8), Vector2(1.3, 1.0))
			stool(Vector3(bx - 2.0, 0, 0.8))
			candle(Vector3(bx - 0.6, 0.86, 1.0))
			for i in 4:  # peles esticadas e galhadas
				k.box(Vector3(0.04, 0.8, 0.6), Vector3(bx - 0.02, 1.7, -2.4 + i * 0.75), Color(0.36, 0.25, 0.16, 0.4), 0.0, 0.0)
			for s: float in [-1.0, 1.0]:
				for j in 3:
					k.xf = Transform3D(Basis(Vector3.BACK, -s * (0.5 + j * 0.3)), Vector3(-0.6 + s * (0.1 + j * 0.1), 2.0 + j * 0.06, -bz + 0.12))
					k.cone(0.03, 0.01, 0.4, Vector3.ZERO, Color(0.66, 0.58, 0.44), 5)
			k.xf = Transform3D.IDENTITY
			rug(Vector3(0.8, 0, -0.6), Vector2(1.9, 1.5), Color(0.3, 0.22, 0.15, 0.4), 0.4)
			crate(Vector3(0.0, 0, 1.6), 0.7)
			bed(Vector3(bx - 0.6, up, -bz + 1.3))
			crate(Vector3(bx - 0.5, up, 1.4), 0.8)
			loot(Vector3(0.6, up + 0.02, -bz + 0.4), "bau", {"shuriken_8": 5})


func _net(p: Vector3, w: float, h: float) -> void:
	for i in 10:
		var t := i / 9.0
		k.box(Vector3(0.015, h, 0.015), p + Vector3(0, 0, (t - 0.5) * w), Color(0.5, 0.45, 0.34))
		k.box(Vector3(0.015, 0.015, w), p + Vector3(0, (t - 0.5) * h, 0), Color(0.5, 0.45, 0.34))


func hall_rug(col: Color) -> void:
	rug(Vector3(0.9, 0, 0.6), Vector2(2.2, 1.7), col)


func fill_cellar(kind: String) -> void:
	var y := -DEEP
	var bx := hw - T
	var bz := hl - T
	match kind:
		"vinho":
			for i in 4:  # toneis deitados
				k.xf = Transform3D(Basis(Vector3.BACK, PI / 2), Vector3(bx - 0.1, y + 0.62, -bz + 0.9 + i * 1.35))
				k.cone(0.46, 0.58, 0.62, Vector3.ZERO, Valley.WOOD.lightened(0.08), 11)
				k.cone(0.58, 0.46, 0.62, Vector3.UP * 0.62, Valley.WOOD.lightened(0.08), 11)
				for r in [0.12, 0.6, 1.08]:
					k.cone(0.58, 0.58, 0.07, Vector3.UP * r, IRON, 11)
				k.xf = Transform3D.IDENTITY
				v._solid(at, Vector3(1.3, 1.2, 1.2), Vector3(bx - 0.7, y + 0.6, -bz + 0.9 + i * 1.35))
			for i in 3:
				crate(Vector3(0.2 + i * 0.9, y, -bz + 0.5), 0.7)
			barrel(Vector3(-bx + 0.5, y, -bz + 0.5))
			candle(Vector3(0.2, y + 0.7, -bz + 0.5))
			loot(Vector3(1.1, y + 0.05, bz - 0.6), "bau", {"kunai_classica": 3, "remedio": 1}, PI)
		"contrabando":
			for c in [[bx - 0.6, -bz + 0.6, 1.0], [bx - 1.7, -bz + 0.6, 0.8], [bx - 0.6, 0.9, 0.9]]:
				crate(Vector3(c[0], y, c[1]), c[2])
			crate(Vector3(bx - 0.6, y + 1.0, -bz + 0.6), 0.7)
			table(Vector3(0.4, y, 0.2), Vector2(1.5, 0.8))
			candle(Vector3(0.0, y + 0.86, 0.2))
			k.box(Vector3(0.6, 0.01, 0.45), Vector3(0.5, y + 0.87, 0.2), Color(0.7, 0.6, 0.42))  # mapa aberto
			sacks(Vector3(-0.4, y, -bz + 0.5), 3)
			loot(Vector3(bx - 1.8, y + 0.05, -0.9), "bau", {"shuriken_4": 5})
		"cripta":
			for s: float in [-1.0, 1.0]:
				for i in 2:
					var p := Vector3(s * (bx - 1.0), y, 0.4 + i * 3.4) if s > 0.0 else Vector3(-bx + 1.0, y, 1.6 + i * 3.0)
					part(Vector3(1.1, 0.8, 2.2), p + Vector3.UP * 0.4, Valley.STONE.darkened(0.12))
					k.box(Vector3(1.25, 0.16, 2.35), p + Vector3(0.12 * i, 0.88, 0), Valley.STONE.darkened(0.05), 0.12 * i)
			candle(Vector3(-bx + 0.8, y + 0.97, 1.6))
			candle(Vector3(bx - 1.0, y + 0.97, 0.4))
			altar_low(Vector3(1.0, y, -bz + 0.8))
			loot(Vector3(bx - 0.6, y + 0.05, -bz + 0.5), "bau", {"shuriken_gigante": 1, "remedio": 1})
		"calabouco":
			for i in 3:  # celas com grades de ferro
				var z := -bz + 0.2 + i * 3.3
				k.box(Vector3(2.6, 2.7, 0.2), Vector3(bx - 1.3, y + 1.35, z + 3.2), OldTown.SAND.darkened(0.3))
				v._solid(at, Vector3(2.6, 2.7, 0.2), Vector3(bx - 1.3, y + 1.35, z + 3.2))
				for g in 8:
					if i == 1 and g in [3, 4, 5]:
						continue  # cela arrombada
					k.box(Vector3(0.05, 2.7, 0.05), Vector3(bx - 2.6, y + 1.35, z + 0.2 + g * 0.4), IRON)
				if i != 1:
					v._solid(at, Vector3(0.1, 2.7, 3.2), Vector3(bx - 2.6, y + 1.35, z + 1.6))
				else:
					v._solid(at, Vector3(0.1, 2.7, 1.0), Vector3(bx - 2.6, y + 1.35, z + 0.6))
				k.box(Vector3(0.8, 0.12, 1.8), Vector3(bx - 0.5, y + 0.4, z + 1.5), Valley.WOOD_OLD)
				k.box(Vector3(0.9, 0.06, 1.0), Vector3(bx - 1.4, y + 0.03, z + 2.4), Valley.HAY)
			table(Vector3(-1.6, y, -bz + 1.0), Vector2(1.4, 0.8))
			candle(Vector3(-1.6, y + 0.86, -bz + 1.0))
			loot(Vector3(bx - 1.5, y + 0.05, -bz + 4.4), "bau", {"shuriken_gigante": 1, "remedio": 1})
		"livros":
			shelf(Vector3(0.6, y, -bz + 0.22), false, 2.4)
			shelf(Vector3(bx - 0.22, y, 0.0), true, 2.4)
			for i in 2:
				books(Vector3(-0.3, y + 0.78 + i * 0.6, -bz + 0.22), 16)
			table(Vector3(0.9, y, 1.2), Vector2(1.7, 0.9))
			books(Vector3(0.5, y + 0.86, 1.2), 6)
			candle(Vector3(1.4, y + 0.86, 1.2))
			loot(Vector3(bx - 0.6, y + 0.05, bz - 0.6), "bau", {"kunai_pequena": 6}, PI)


func altar_low(p: Vector3) -> void:
	part(Vector3(1.6, 0.9, 0.7), p + Vector3.UP * 0.45, Valley.STONE.lightened(0.05))
	k.box(Vector3(1.7, 0.05, 0.76), p + Vector3.UP * 0.92, RED)
	for s: float in [-1.0, 1.0]:
		candle(p + Vector3(s * 0.6, 0.94, 0))
