class_name Sanctuary
extends RefCounted
## O paredao dourado que segura o castelo e, encostado nele a meia altura, o
## terraco com a igreja grande, a torre dos sinos e a escadaria que sobe pela
## rocha ate o portao.

const Y := OldTown.TERR
const C := OldTown.TOP
const ROCK := Color(0.88, 0.73, 0.54, 0.2)
const FACE := -107.4  # frente do paredao
const NORTH := 230.4
const SOUTH := 159.6
const BACK := -178.0
const NAVE := Vector2(12.8, 22.0)
const AT := Vector3(-101.0, Y, 174.2)  # porta virada para o norte, para o terraco
const DOOR_X := 3.2
const H := 12.5
const STAIR := -103.5

var v: PedrasAltas
var t: OldTown
var col := OldTown.SAND.lightened(0.12)


func build() -> void:
	t.kits = {}  # malhas novas: as da cidade ja foram entregues
	_cliff()
	_terrace()
	_stairway()
	_nave()
	_bells()
	for key in t.kits:
		var mi := MeshInstance3D.new()
		mi.mesh = (t.kits[key] as MeshKit).mesh()
		v.add_child(mi)


## Contorno do paredao: [ponto, para fora], de oeste pelo norte ate o sul.
static func rim() -> Array:
	var out: Array = []
	const R := 5.0
	var x := BACK
	while x < FACE - R:
		out.append([Vector2(x, NORTH), Vector2(0, 1)])
		x += 2.4
	for i in 5:
		var a := PI / 2 * i / 4.0
		out.append([Vector2(FACE - R, NORTH - R) + Vector2(sin(a), cos(a)) * R, Vector2(sin(a), cos(a))])
	var z := NORTH - R - 2.4
	while z > SOUTH + R:
		out.append([Vector2(FACE, z), Vector2(1, 0)])
		z -= 2.4
	for i in 5:
		var a := PI / 2 * i / 4.0
		out.append([Vector2(FACE - R, SOUTH + R) + Vector2(cos(a), -sin(a)) * R, Vector2(cos(a), -sin(a))])
	x = FACE - R - 2.4
	while x > BACK:
		out.append([Vector2(x, SOUTH), Vector2(0, -1)])
		x -= 2.4
	return out


func _cliff() -> void:
	const ROWS := 15
	var k := MeshKit.new()
	k.tile = 9.0
	var line := rim()
	var cols: Array = []
	for i in line.size():
		var p: Vector2 = line[i][0]
		var o: Vector2 = line[i][1]
		var low := minf(v.sample(p.x + o.x * 3.0, p.y + o.y * 3.0).x, C - 6.0) - 3.0
		if o.x > 0.7:
			low = Y - 1.0
		var pts := PackedVector3Array()
		for r in ROWS + 1:
			var f := float(r) / ROWS
			var y := lerpf(low, C + 0.06, f)
			# faixas de calcario: barriga em cima, reentrancia (abrigo) no meio
			var band := v.noise.get_noise_2d(y * 9.0, i * 2.0)
			var crack := v.noise.get_noise_2d(i * 17.0, y * 2.6 + 300.0)
			var d := 0.5 + band * 1.5 + crack * 1.5 + 0.9 * sin(f * PI * 1.7 + 0.6) * -1.0 + (1.0 - f) * 0.9
			if o.x > 0.7:
				d = clampf(d, -1.2, 1.3)
			if o.x > 0.2 and p.y < 186.5:
				d = minf(d, -0.5)  # atras da igreja a rocha recua
			pts.append(Vector3(p.x + o.x * d, y + crack * 0.5 * float(r > 0 and r < ROWS), p.y + o.y * d))
		pts.append(Vector3(p.x - o.x * 5.0, C + 0.06, p.y - o.y * 5.0))
		cols.append(pts)
	for i in cols.size() - 1:
		var a: PackedVector3Array = cols[i]
		var b: PackedVector3Array = cols[i + 1]
		var o: Vector2 = line[i][1]
		for r in ROWS + 1:
			var top := r == ROWS
			var tone := v.noise.get_noise_2d(i * 6.0, r * 23.0) * 0.3
			var tint := Color(0.36, 0.38, 0.22, 0.2) if top else (ROCK.lightened(tone) if tone > 0.0 else ROCK.darkened(-tone))
			k.quad(a[r], b[r], b[r + 1], a[r + 1], Vector3.UP if top else Vector3(o.x, 0.1, o.y), tint)
	v._add_far(k)
	var none := Transform3D.IDENTITY
	v._solid(none, Vector3(4.0, C - 6.0, NORTH - SOUTH), Vector3(FACE - 1.7, (C + 6.0) / 2 - 0.02, (NORTH + SOUTH) / 2))
	for s: float in [-1.0, 1.0]:
		var z := NORTH - 1.4 if s > 0.0 else SOUTH + 1.4
		v._solid(none, Vector3(FACE - BACK, C, 4.0), Vector3((FACE + BACK) / 2, C / 2 - 0.02, z))


func _terrace() -> void:
	for z: Array in [[161.0, 189.9], [194.1, 229.0]]:
		t.retain(Vector2(-93.0, z[0]), Vector2(-93.0, z[1]), OldTown.MID - 3.0, Y, 2.2)
		t.parapet(Vector2(-92.1, z[0]), Vector2(-92.1, z[1]), Y)
	for z: float in [161.0, 229.0]:
		t.retain(Vector2(-92.0, z), Vector2(-108.0, z), 3.0, Y, 2.2)
		t.parapet(Vector2(-92.0, z + signf(z - 190.0) * 0.8), Vector2(-107.0, z + signf(z - 190.0) * 0.8), Y)
	var m := Homes.make(v, Transform3D.IDENTITY, "terraco", Vector2.ONE)
	m.k = t.kit(-98, 200)
	m.bench(Vector3(-94.0, Y, 199.0), 2.2, true)
	m.bench(Vector3(-94.0, Y, 220.0), 2.2, true)
	m.barrel(Vector3(-100.6, Y, 186.4))
	m.crate(Vector3(-94.4, Y, 226.4), 0.9)
	# cruzeiro de pedra
	var k := m.k
	var c := Vector3(-97.4, Y, 199.4)
	k.cone(1.3, 1.3, 0.3, c, col.darkened(0.08), 8)
	k.cone(0.9, 0.9, 0.3, c + Vector3.UP * 0.3, col.darkened(0.03), 8)
	k.cone(0.2, 0.15, 3.0, c + Vector3.UP * 0.6, col, 8)
	k.box(Vector3(0.24, 1.3, 0.24), c + Vector3.UP * 4.2, col.lightened(0.05))
	k.box(Vector3(0.22, 0.24, 1.0), c + Vector3.UP * 4.35, col.lightened(0.05))
	v._solid_round(c, 1.25, 0.6)
	v._solid_round(c, 0.25, 4.0)


## Dois lances colados na rocha e o baluarte em frente ao portao.
func _stairway() -> void:
	var k := t.kit(STAIR, 214)
	var none := Transform3D.IDENTITY
	var mid := (Y + C) / 2
	var tint := OldTown.SAND.lightened(0.02)
	t.steps(k, Vector3(STAIR, Y, 224.4), Vector3(STAIR, mid, 211.6), 2.9, tint)
	t.steps(k, Vector3(STAIR, mid, 208.4), Vector3(STAIR, C, 194.5), 2.9, tint)
	# macico debaixo do patamar e do segundo lance, com arcos cegos
	var size := Vector3(3.5, mid - Y + 0.5, 17.4)
	var c := Vector3(STAIR, (Y + mid) / 2 - 0.25, 202.9)
	k.box(size, c, tint.darkened(0.06))
	v._solid(none, size, c)
	for i in 4:
		k.xf = Transform3D(Basis(Vector3.UP, PI / 2), Vector3(STAIR + 1.84, Y, 209.2 - i * 4.1))
		k.box(Vector3(2.7, 4.6, 0.1), Vector3(0, 2.3, -0.08), tint.darkened(0.42))
		OldTown.arch(k, 2.9, 0.34, 3.6, mid - Y - 0.4, tint.lightened(0.06))
	k.xf = none
	for z: Array in [[208.4, 211.6]]:
		t.parapet(Vector2(STAIR + 1.55, z[0]), Vector2(STAIR + 1.55, z[1]), mid)
	# baluarte
	# o topo fica 5 cm abaixo do patio: qualquer quina acima da rampa trava o passo
	var b0 := Vector3(6.8, C - Y + 0.95, 5.5)
	var bc := Vector3(-105.2, (C + Y - 1.05) / 2, 191.85)
	k.box(b0, bc, tint.darkened(0.04))
	v._solid(none, b0, bc)
	k.box(Vector3(7.1, 0.35, 5.8), Vector3(bc.x, C - 1.0, bc.z), tint.lightened(0.1))
	for i in 3:
		k.box(Vector3(0.2, 1.1, 0.16), Vector3(bc.x + 3.4, Y + 5.0 + i * 4.0, bc.z), Color(0.04, 0.04, 0.05))
	t.parapet(Vector2(-101.95, 189.2), Vector2(-101.95, 194.5), C)
	t.parapet(Vector2(-104.6, 189.3), Vector2(-101.9, 189.3), C)


## Janela alta em ogiva, por fora e por dentro.
func _lancet(m: Homes, p: Vector3, yaw: float, tall: float) -> void:
	var k := m.k
	k.xf = Transform3D(Basis(Vector3.UP, yaw), p)
	k.box(Vector3(1.0, tall, 0.1), Vector3.ZERO, Color(0.75, 0.5, 0.2, 0.9))
	k.tri(Vector3(-0.5, tall / 2, 0.05), Vector3(0.5, tall / 2, 0.05), Vector3(0, tall / 2 + 0.9, 0.05), Vector3.BACK, Color(0.75, 0.5, 0.2, 0.9))
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.2, tall, 0.22), Vector3(s * 0.6, 0, 0.04), col.lightened(0.14))
		k.box(Vector3(0.2, 1.1, 0.22), Vector3(s * 0.31, tall / 2 + 0.45, 0.04), col.lightened(0.14), 0.0, s * 0.52)
	k.box(Vector3(1.5, 0.16, 0.34), Vector3(0, -tall / 2 - 0.06, 0.06), col.lightened(0.1))
	k.box(Vector3(0.07, tall, 0.14), Vector3.ZERO, col)
	k.xf = Transform3D.IDENTITY


func _nave() -> void:
	var m := Homes.make(v, Transform3D(Basis.IDENTITY, AT), "santuario", NAVE)
	var k := m.k
	var hw := m.hw
	var hl := m.hl
	const RISE := 6.4
	m.slab(Rect2(-hw, -hl, hw * 2, hl * 2), Rect2(), 0.04, 0.5, col.darkened(0.25))
	for s: float in [-1.0, 1.0]:
		m.wall(Vector3(s * (hw - 0.2), 0, -hl + 0.3), Vector3(s * (hw - 0.2), 0, hl - 0.3), H, col)
	m.wall(Vector3(-hw, 0, -hl + 0.15), Vector3(hw, 0, -hl + 0.15), H, col)
	m.wall(Vector3(-hw, 0, hl - 0.15), Vector3(hw, 0, hl - 0.15), H, col, hw + DOOR_X, 2.4, 3.2)
	# contrafortes em degraus do lado da cidade, e janelas entre eles
	for i in 6:
		var z := lerpf(-hl + 0.5, hl - 0.5, i / 5.0)
		m.part(Vector3(1.0, H * 0.5, 0.9), Vector3(hw + 0.45, H * 0.25, z), col.darkened(0.05))
		k.box(Vector3(0.6, H * 0.36, 0.8), Vector3(hw + 0.25, H * 0.68, z), col.darkened(0.03))
		k.box(Vector3(1.1, 0.2, 1.0), Vector3(hw + 0.45, H * 0.5, z), col.lightened(0.1))
		if i < 5:
			var zw := z + (hl * 2 - 1.0) / 10.0
			_lancet(m, Vector3(hw + 0.02, 7.0, zw), PI / 2, 5.0)
			m.pane(Vector3(hw - 0.42, 7.0, zw), Vector2(1.0, 5.0), true)
	for x: float in [-3.6, 0.0]:
		_lancet(m, Vector3(x, 7.4, hl + 0.02), 0.0, 4.0)
		m.pane(Vector3(x, 7.4, hl - 0.33), Vector2(1.0, 4.0), false)
	for x: float in [-3.4, 0.0, 3.4]:
		_lancet(m, Vector3(x, 7.6, -hl - 0.02), PI, 4.4)
		m.pane(Vector3(x, 7.6, -hl + 0.33), Vector2(1.0, 4.4), false)
	k.box(Vector3(hw * 2 + 0.5, 0.4, hl * 2 + 0.5), Vector3(0, H + 0.1, 0), col.lightened(0.08))
	k.gable(hw * 2, hl * 2, RISE, Vector3(0, H + 0.25, 0), OldTown.TILES[1].darkened(0.12), col, 0.55)
	OldTown.wedge(v, m.at * Transform3D(Basis.IDENTITY, Vector3(0, H + 0.25, 0)), hw + 0.45, RISE, hl + 0.4, 0.2)
	v.rooms["santuario"] = {"at": m.at, "inv": m.at.affine_inverse(), "half": Vector2(hw, hl), "h": H, "stone": true, "door": m.at * Vector3(DOOR_X, 0, hl)}
	v.doors.append([m.at * Vector3(DOOR_X, 0, hl), Vector3.BACK])
	for i in 9:  # portal
		var a := PI * i / 8.0
		k.box(Vector3(0.5, 0.55, 0.6), Vector3(DOOR_X + cos(a) * 1.5, 2.6 + sin(a) * 1.2, hl + 0.1), col.lightened(0.14), 0.0, a + PI / 2)
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.5, 2.6, 0.6), Vector3(DOOR_X + s * 1.5, 1.3, hl + 0.1), col.lightened(0.14))
		k.box(Vector3(1.15, 3.0, 0.1), Vector3(DOOR_X + s * 2.2, 1.5, hl + 0.4), Valley.WOOD, -s * 0.2)
	# por dentro: colunas finas, arcos, forro de madeira
	k.box(Vector3(hw * 2 - 0.8, 0.12, hl * 2 - 0.6), Vector3(0, H - 0.1, 0), Valley.WOOD_OLD.darkened(0.25))
	for i in 5:
		var z := lerpf(-hl + 3.4, hl - 3.6, i / 4.0)
		for s: float in [-1.0, 1.0]:
			var p := Vector3(s * 3.9, 0, z)
			k.box(Vector3(1.0, 0.5, 1.0), p + Vector3.UP * 0.25, col.darkened(0.05))
			k.cone(0.36, 0.32, 7.6, p + Vector3.UP * 0.5, col.lightened(0.08), 10)
			k.cone(0.34, 0.62, 0.6, p + Vector3.UP * 8.1, col.lightened(0.14), 8)
			v._solid_round(m.at * p, 0.42, 8.4)
			for e: float in [-1.0, 1.0]:  # nervuras
				k.box(Vector3(2.9, 0.34, 0.34), p + Vector3(e * 0.95, 9.7, 0), col.lightened(0.06), 0.0, e * 0.95)
		k.box(Vector3(hw * 2 - 0.7, 0.4, 0.34), Vector3(0, H - 0.4, z), Valley.WOOD)
	m.rug(Vector3(DOOR_X * 0.5, 0, hl - 3.0), Vector2(5.0, 1.6), Homes.RED)
	m.rug(Vector3(0, 0, -1.0), Vector2(1.9, 15.0), Homes.RED)
	for i in 5:
		for s: float in [-1.0, 1.0]:
			m.bench(Vector3(s * 2.2, 0, 4.6 - i * 2.2), 2.0)
	m.part(Vector3(9.0, 0.24, 3.6), Vector3(0, 0.12, -hl + 2.1), col.darkened(0.12))
	m.part(Vector3(2.6, 1.0, 1.0), Vector3(0, 0.74, -hl + 1.6), col.lightened(0.1))
	k.box(Vector3(2.0, 0.04, 1.06), Vector3(0, 1.26, -hl + 1.6), Homes.RED)
	k.box(Vector3(0.12, 1.5, 0.1), Vector3(0, 2.1, -hl + 1.2), Color(0.5, 0.38, 0.16, 0.98))
	k.box(Vector3(0.8, 0.12, 0.1), Vector3(0, 2.35, -hl + 1.2), Color(0.5, 0.38, 0.16, 0.98))
	for s: float in [-1.0, 1.0]:
		m.candle(Vector3(s * 0.95, 1.25, -hl + 1.6))
		m.lantern(Vector3(0, H - 0.4, s * 4.6), 5.0)
	m.loot(Vector3(-hw + 1.2, 0.05, -hl + 1.2), "bau", {"kunai_gigante": 1, "remedio": 1})
	m.finish()


## Torre dos sinos no terraco e torreao redondo na quina da igreja.
func _bells() -> void:
	var k := MeshKit.new()
	const W := 5.0
	const TALL := 17.0
	var at := Transform3D(Basis.IDENTITY, Vector3(-96.2, Y, 209.4))
	k.xf = at
	k.box(Vector3(W, TALL - 4.6, W), Vector3(0, (TALL - 4.6) / 2, 0), col)
	v._solid(at, Vector3(W, TALL, W), Vector3(0, TALL / 2, 0))
	for y: float in [0.4, 6.2, TALL - 4.6, TALL]:
		k.box(Vector3(W + 0.4, 0.34, W + 0.4), Vector3(0, y, 0), col.lightened(0.1))
	for i in 4:
		k.xf = at * Transform3D(Basis(Vector3.UP, i * PI / 2), Vector3.ZERO)
		for x: float in [-1.05, 1.05]:  # campanario aberto: dois arcos por lado
			k.xf = at * Transform3D(Basis(Vector3.UP, i * PI / 2), Vector3(x, TALL - 4.6, W / 2 - 0.25))
			OldTown.arch(k, 1.6, 0.5, 2.7, 4.6, col)
		k.xf = at * Transform3D(Basis(Vector3.UP, i * PI / 2), Vector3.ZERO)
		k.box(Vector3(0.5, 4.6, 0.5), Vector3(0, TALL - 2.3, W / 2 - 0.25), col)
		k.box(Vector3(0.7, 4.6, 0.7), Vector3(W / 2 - 0.35, TALL - 2.3, W / 2 - 0.35), col.darkened(0.04))
		for y: float in [3.6, 9.2]:
			k.box(Vector3(0.45, 1.7, 0.1), Vector3(0, y, W / 2 + 0.01), Color(0.04, 0.04, 0.05))
			k.box(Vector3(0.75, 0.14, 0.24), Vector3(0, y - 0.9, W / 2 + 0.04), col.lightened(0.1))
	k.xf = at
	k.cone(0.55, 0.3, 0.9, Vector3(0, TALL - 2.6, 0), Color(0.42, 0.34, 0.16, 0.98), 12)
	k.box(Vector3(W - 0.6, 0.2, 0.2), Vector3(0, TALL - 1.6, 0), Valley.WOOD)
	k.cone(W * 0.78, 0.0, 3.0, Vector3(0, TALL + 0.17, 0), OldTown.TILES[1].darkened(0.12), 4, PI / 4)
	k.xf = Transform3D.IDENTITY
	var p := Vector3(-94.6, OldTown.MID, 185.6)
	var top := Y + 15.0
	k.cone(1.75, 1.6, top - p.y, p, col, 14)
	k.cone(1.6, 1.85, 0.5, Vector3(p.x, top, p.z), col.lightened(0.08), 14)
	k.cone(2.15, 0.0, 5.0, Vector3(p.x, top + 0.5, p.z), OldTown.TILES[1].darkened(0.12), 14)
	for i in 6:
		k.box(Vector3(0.14, 1.1, 0.12), Vector3(p.x + 1.64, Y + 3.0 + i * 2.1, p.z), Color(0.04, 0.04, 0.05), PI / 2)
	v._solid_round(p, 1.75, top - p.y)
	v._place(k, 0, 0, 0.0, 0.0)
