class_name ValleyNav
extends RefCounted
## Por onde os inimigos podem andar no mapa: grade de 1 m tirada do relevo e
## das colisoes (casas, arvores, cercas). Serve para desviar dos obstaculos.

const BODY := 0.45  # folga do corpo ate a parede

var grid := AStarGrid2D.new()
var valley: Valley


func _init(v: Valley = null) -> void:
	if v == null:
		return  # TownWays monta a sua a partir de outra
	valley = v
	var w := int(valley.gnx * Valley.CELL)
	var l := int(valley.gnz * Valley.CELL)
	grid.region = Rect2i(int(valley.ox), int(valley.oz), w, l)
	grid.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
	grid.default_compute_heuristic = AStarGrid2D.HEURISTIC_OCTILE
	grid.default_estimate_heuristic = AStarGrid2D.HEURISTIC_OCTILE
	grid.update()
	grid.fill_solid_region(grid.region, true)
	# abre so a area de andar (barranco, lago e garganta ficam fechados)
	for j in valley.gnz:
		var dr: PackedFloat32Array = valley.drows[j]
		for i in valley.gnx:
			if dr[i] > 3.0:
				continue
			for n in 4:
				var c := Vector2i(int(valley.ox) + i * 2 + n % 2, int(valley.oz) + j * 2 + n / 2)
				grid.set_point_solid(c, not valley.dry(c))
	for r: Rect2i in valley.decks():
		grid.fill_solid_region(r, false)
	for cs in valley.solids.get_children():
		_block(cs)
	for d: Array in valley.doors:
		_carve(d[0], d[1])


## Vao de porta: garante uma passagem ligada na grade, mesmo com a casa torta.
func _carve(p: Vector3, dir: Vector3) -> void:
	var last := cell(p - dir * 1.5)
	for i in 31:
		var c := cell(p + dir * (-1.5 + i * 0.1))
		grid.set_point_solid(c, false)
		if c.x != last.x and c.y != last.y:
			grid.set_point_solid(Vector2i(c.x, last.y), false)
			grid.set_point_solid(Vector2i(last.x, c.y), false)
		last = c


func _block(cs: CollisionShape3D) -> void:
	var half: Vector3
	var mid := Vector3.ZERO  # centro da peca, quando os pontos dela ja estao no lugar do mapa
	if cs.shape is ConcavePolygonShape3D:
		return  # a deusa, no fundo do rio
	if cs.shape is BoxShape3D:
		half = (cs.shape as BoxShape3D).size * 0.5
	elif cs.shape is ConvexPolygonShape3D:
		var pts := (cs.shape as ConvexPolygonShape3D).points
		if cs.transform == Transform3D.IDENTITY:
			var box := AABB(pts[0], Vector3.ZERO)
			for q in pts:
				box = box.expand(q)
			mid = box.get_center()
		for q in pts:
			half = half.max((q - mid).abs())
		half *= Vector3(0.9, 1, 0.9)
	else:
		var s := cs.shape as CylinderShape3D
		half = Vector3(s.radius, s.height * 0.5, s.radius)
	var o := cs.position + mid
	# tabuado fino (da para pisar) e verga de portao (da para passar embaixo)
	if half.y < 0.25 or o.y + half.y < valley.ground(o.x, o.z) + 0.3 or o.y - half.y > valley.ground(o.x, o.z) + 2.0:
		return
	var inv := cs.transform.affine_inverse()
	var r := int(ceil(Vector2(half.x, half.z).length() + BODY))
	for z in range(int(o.z) - r - 1, int(o.z) + r + 2):
		for x in range(int(o.x) - r - 1, int(o.x) + r + 2):
			var c := Vector2i(x, z)
			var p := inv * Vector3(x, o.y, z) - mid
			if grid.is_in_boundsv(c) and absf(p.x) < half.x + BODY and absf(p.z) < half.z + BODY:
				grid.set_point_solid(c, true)


func cell(p: Vector3) -> Vector2i:
	return Vector2i(roundi(p.x), roundi(p.z))


func is_open(p: Vector3) -> bool:
	var c := cell(p)
	return grid.is_in_boundsv(c) and not grid.is_point_solid(c)


## Celula livre mais perto do ponto.
func nearest(p: Vector3) -> Vector2i:
	var c := cell(p)
	for r in 9:
		var best := c
		var bd := INF
		for y in range(-r, r + 1):
			for x in range(-r, r + 1):
				if maxi(absi(x), absi(y)) != r:
					continue
				var q := c + Vector2i(x, y)
				var d := Vector2(q.x - p.x, q.y - p.z).length()
				if d < bd and grid.is_in_boundsv(q) and not grid.is_point_solid(q):
					bd = d
					best = q
		if bd < INF:
			return best
	return c


## Da para ir em linha reta?
func clear(a: Vector3, b: Vector3) -> bool:
	var n := int(ceil(Vector2(b.x - a.x, b.z - a.z).length() / 0.5))
	for i in range(1, n):
		if not is_open(a.lerp(b, float(i) / n)):
			return false
	return true


## Proximo ponto para onde andar (o mais longe do caminho em linha livre).
func next_point(from: Vector3, to: Vector3) -> Vector3:
	if clear(from, to):
		return to
	var path := grid.get_id_path(nearest(from), nearest(to), true)
	if path.is_empty():
		return from
	var out := Vector3(path[0].x, from.y, path[0].y)
	for i in range(1, mini(path.size(), 14)):
		var q := Vector3(path[i].x, from.y, path[i].y)
		if i > 1 and not clear(from, q):
			break
		out = q
	return out


func set_block(rect: Rect2i, solid: bool) -> void:
	grid.fill_solid_region(rect, solid)
