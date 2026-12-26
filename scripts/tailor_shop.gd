class_name TailorShop
extends Node3D
## Alfaiataria: o salao do terreo do sobrado, acima do mercado. As paredes de fora
## sao do Abrigo (`_sobrado`); aqui ficam o interior, os manequins, a alfaiate, as
## luzes e a placa. Frente (+Z) para a rua. Medidas do predio: 11 m por 9 m.

const T := 0.45  # paredes de fora
const HX := 5.5 - T  # meia largura e meio fundo por dentro
const HZ := 4.5 - T
const H := 3.9
const DOOR := 1.9
const DOOR_H := 2.75
const COUNTER := Vector3(-0.75, 0, -1.55)
const HER := COUNTER + Vector3(0.0, 0, -0.62)

const PLASTER := Color(0.6, 0.52, 0.4, 0.5)
const PANEL := Color(0.25, 0.155, 0.09, 0.6)
const PLANK := Color(0.36, 0.25, 0.16, 0.6)
const BEAM := Color(0.2, 0.135, 0.085, 0.6)
const BLACK := Color(0.05, 0.045, 0.045, 1.0)
const DYES := [Color(0.4, 0.045, 0.05), Color(0.06, 0.13, 0.27), Color(0.55, 0.36, 0.1), Color(0.09, 0.2, 0.12), Color(0.62, 0.55, 0.42), Color(0.23, 0.07, 0.2), Color(0.05, 0.2, 0.22), Color(0.5, 0.2, 0.08)]

var player: Player:
	set(v):
		player = v
		if fires:
			fires.follow = v
		if tailor:
			tailor.player = v
var talking := false:
	set(v):
		talking = v
		tailor.talking = v
var inner: Node3D  # o que so se ve de perto
var body: StaticBody3D
var tailor: Tailor
var fires: Torches
var lamps: Array[OmniLight3D] = []
var cam: Camera3D
var _k: MeshKit
var _p: SmithyProps
var _c: SmithyProps.Piece  # panos
var wares: Array = []  # [peca, lugar, manequim inteiro?]: so existem com o heroi perto


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	body = StaticBody3D.new()
	add_child(body)
	inner = Node3D.new()
	add_child(inner)
	_k = MeshKit.new()
	_k.mat = Smithy.skin()
	_p = SmithyProps.new()
	_c = SmithyProps.Piece.new()
	_room()
	_counter()
	_cloth_wall()
	_heads()
	_table()
	_fitting()
	_mannequins()
	_front()
	_lights()
	var mi := MeshInstance3D.new()
	mi.mesh = _k.mesh()
	add_child(mi)
	inner.add_child(_p.done())
	var cloth := MeshInstance3D.new()
	cloth.mesh = Garments._finish(_c)
	inner.add_child(cloth)
	var files := PackedStringArray()
	for w: Array in wares:
		var path: String = Wardrobe.DIR + w[0] + ".glb"
		if w[2] and ResourceLoader.exists(path):
			files.append(path)
	Setores.add(get_parent() as Valley, "alfaiataria", global_position, 34.0, inner, files, _dress_up)
	tailor = Tailor.new()
	tailor.position = HER
	add_child(tailor)
	tailor.player = player
	cam = Camera3D.new()
	cam.fov = 40.0
	add_child(cam)
	# ela fica no terco da esquerda; a lista cobre o resto
	cam.look_at_from_position(to_global(HER + Vector3(1.0, 1.62, 2.7)), to_global(HER + Vector3(1.28, 1.27, 0.0)))
	tailor.cam = cam
	_k = null
	_p = null
	_c = null


## Vendeu: ela junta as maos.
func pleased(_made: bool) -> void:
	tailor.glad = 1.0


func inside(p: Vector3) -> bool:
	var q := to_local(p)
	return absf(q.x) < HX and absf(q.z) < HZ + T and q.y > -1.0 and q.y < H


func in_reach(p: Vector3) -> bool:
	var q := to_local(p)
	return inside(p) and absf(q.x - COUNTER.x) < 1.9 and q.z > COUNTER.z + 0.3 and q.z < COUNTER.z + 1.9


func _solid(size: Vector3, at: Vector3, yaw := 0.0) -> void:
	var cs := CollisionShape3D.new()
	var b := BoxShape3D.new()
	b.size = size
	cs.shape = b
	cs.transform = Transform3D(Basis(Vector3.UP, yaw), at)
	body.add_child(cs)


## Solido de perfil [z, y] e largura `w`.
func _slab(profile: Array, x: float, w: float) -> void:
	var pts := PackedVector3Array()
	for q: Vector2 in profile:
		for s: float in [-0.5, 0.5]:
			pts.append(Vector3(x + s * w, q.y, q.x))
	var cs := CollisionShape3D.new()
	var c := ConvexPolygonShape3D.new()
	c.points = pts
	cs.shape = c
	body.add_child(cs)


# ------------------------------------------------------------------ salao

func _room() -> void:
	var k := _k
	k.box(Vector3(HX * 2, 0.3, HZ * 2 + T), Vector3(0, -0.17, T / 2), BEAM)
	_solid(Vector3(HX * 2, 0.5, HZ * 2 + T), Vector3(0, -0.25, T / 2))
	for i in 24:  # tabuas do chao
		var x := lerpf(-HX, HX, (i + 0.5) / 24.0)
		k.box(Vector3(HX * 2 / 24.0 - 0.012, 0.04, HZ * 2), Vector3(x, -0.02, 0), PLANK.darkened(0.06 * ((i * 7) % 4)))
	k.box(Vector3(DOOR + 0.3, 0.34, 0.75), Vector3(0, -0.17, HZ + T + 0.2), Color(0.55, 0.5, 0.42, 0.5))
	# a rua cai 1,7 m na frente da porta: escada de pedra, que para os pes e uma rampa
	const STEPS := 11  # o primeiro e um patamar: o barranco so desce depois dele
	const RUN := 0.36
	const RISE := 0.17
	var z0 := HZ + T + 0.5
	var wide := DOOR + 0.5
	var step_stone := Color(0.55, 0.5, 0.42, 0.5)
	for i in STEPS:
		k.box(Vector3(wide, 0.7, RUN + 0.03), Vector3(0, -0.35 + minf(0.02 - RISE * i, 0.0), z0 + RUN * (i + 0.5)), step_stone.darkened(0.05 * ((i * 5) % 3)))
	var end := z0 + RUN * STEPS
	var low := 0.02 - RISE * (STEPS - 0.5)
	var crest := z0 + RUN * 0.6
	for s: float in [-1.0, 1.0]:  # muretas dos lados
		for i in STEPS:
			k.box(Vector3(0.24, 1.0, RUN + 0.01), Vector3(s * (wide / 2 + 0.12), -0.35 + minf(0.1 - RISE * (i - 0.5), 0.12), z0 + RUN * (i + 0.5)), step_stone.darkened(0.12))
		_slab([Vector2(z0, 0.27), Vector2(crest, 0.27), Vector2(end, low + 0.3), Vector2(end, low - 0.6), Vector2(z0, -0.6)], s * (wide / 2 + 0.12), 0.24)
	_slab([Vector2(z0 - 1.0, 0.0), Vector2(crest, 0.0), Vector2(end + 0.3, low - RISE * 0.8), Vector2(end + 0.3, low - 0.8), Vector2(z0 - 1.0, -0.8)], 0.0, wide)
	# paredes: lambri de madeira embaixo, reboco em cima
	const E := 0.05
	var sides := [[Vector3(HX * 2, 0, E), Vector3(0, 0, -HZ + E / 2)], [Vector3(E, 0, HZ * 2), Vector3(-HX + E / 2, 0, 0)], [Vector3(E, 0, HZ * 2), Vector3(HX - E / 2, 0, 0)]]
	var w := HX - DOOR / 2
	for s: float in [-1.0, 1.0]:
		sides.append([Vector3(w, 0, E), Vector3(s * (DOOR / 2 + w / 2), 0, HZ - E / 2)])
	for q: Array in sides:
		var size: Vector3 = q[0]
		var at: Vector3 = q[1]
		k.box(size + Vector3.UP * H, at + Vector3.UP * H / 2, PLASTER)
		var along := size.x > size.z
		var long := maxf(size.x, size.z)
		var fat := Vector3(0, 0, 0.05) if along else Vector3(0.05, 0, 0)
		k.box(size + fat + Vector3.UP * 1.15, at + Vector3.UP * 0.575, PANEL)
		k.box(size + fat * 2.4 + Vector3.UP * 0.09, at + Vector3.UP * 1.17, BEAM.lightened(0.05))
		k.box(size + fat * 1.8 + Vector3.UP * 0.16, at + Vector3.UP * 0.08, BEAM)
		k.box(size + fat * 3.0 + Vector3.UP * 0.14, at + Vector3.UP * (H - 0.07), BEAM)
		for i in int(long / 0.75):  # molduras do lambri
			var off := (i + 0.5) / int(long / 0.75) * long - long / 2
			var c := at + (Vector3(off, 0, 0) if along else Vector3(0, 0, off)) + Vector3.UP * 0.62
			k.box((Vector3(0.06, 1.0, E) if along else Vector3(E, 1.0, 0.06)) + fat * 1.7, c, BEAM.lightened(0.04))
	k.box(Vector3(DOOR, H - DOOR_H, E), Vector3(0, (H + DOOR_H) / 2, HZ - E / 2), PLASTER)
	# teto de tabuas com vigas
	k.box(Vector3(HX * 2, 0.08, HZ * 2), Vector3(0, H - 0.02, 0), PLANK.darkened(0.3))
	for i in 6:
		k.box(Vector3(0.2, 0.24, HZ * 2), Vector3(lerpf(-HX + 0.7, HX - 0.7, i / 5.0), H - 0.16, 0), BEAM)
	k.box(Vector3(HX * 2, 0.3, 0.28), Vector3(0, H - 0.42, 0.2), BEAM.darkened(0.1))
	_solid(Vector3(HX * 2, 0.3, HZ * 2), Vector3(0, H + 0.1, 0))
	# passadeira da porta ao balcao e tapete redondo na frente dos manequins
	var red := Color(0.33, 0.04, 0.045)
	var gold := Color(0.6, 0.42, 0.16)
	var runner := func(u: float, v: float) -> Vector3: return Vector3((u - 0.5) * 1.35 - 0.35 * (1.0 - v), 0.012 + 0.004 * sin(v * 23.0), lerpf(-0.7, 3.7, v))
	var weave := func(u: float, v: float) -> Color:
		var e := minf(u, 1.0 - u) * 1.35
		var f := minf(v, 1.0 - v) * 4.4
		var d := minf(e, f)
		if d < 0.04 or d > 0.1 and d < 0.13:
			return gold
		if d < 0.1:
			return Color(0.05, 0.09, 0.17)
		var q := Vector2(fmod(u * 1.35, 0.27) / 0.27 - 0.5, fmod(v * 4.4, 0.44) / 0.44 - 0.5)
		return gold.darkened(0.2) if absf(absf(q.x) + absf(q.y) - 0.36) < 0.07 else red
	Garments.sheet(_c, "pano", 54, 176, runner, weave, Vector3(0, -5, 1))


func _counter() -> void:
	var k := _k
	var c := COUNTER
	const W := 2.7
	k.box(Vector3(W, 0.9, 0.62), c + Vector3.UP * 0.45, PANEL)
	k.box(Vector3(W + 0.16, 0.07, 0.78), c + Vector3.UP * 0.965, PLANK.lightened(0.08))
	k.box(Vector3(W + 0.08, 0.1, 0.7), c + Vector3.UP * 0.05, BEAM)
	for i in 4:  # almofadas entalhadas
		var x := lerpf(-W / 2, W / 2, (i + 0.5) / 4.0)
		k.box(Vector3(0.52, 0.62, 0.03), c + Vector3(x, 0.5, 0.32), PANEL.lightened(0.07))
		k.box(Vector3(0.38, 0.48, 0.03), c + Vector3(x, 0.5, 0.335), PANEL.darkened(0.12))
	for i in 5:
		k.box(Vector3(0.07, 0.86, 0.06), c + Vector3(lerpf(-W / 2 + 0.03, W / 2 - 0.03, i / 4.0), 0.47, 0.33), BEAM.lightened(0.05))
	_solid(Vector3(W + 0.1, 1.05, 0.75), c + Vector3.UP * 0.52)
	var top := c + Vector3.UP * 1.0
	# pano em que ela trabalha, caindo na frente
	var drape := func(u: float, v: float) -> Vector3:
		var x := lerpf(-0.55, 0.32, u)
		var d := v * 1.25 - 0.3
		if d < 0.41:
			return top + Vector3(x, 0.012 + 0.006 * sin(x * 21.0 + d * 9.0), d)
		return top + Vector3(x * (1.0 + (d - 0.41) * 0.1), 0.012 - (d - 0.41), 0.405 + 0.014 * sin(x * 32.0) * (d - 0.3) + 0.012)
	Garments.sheet(_c, "pano", 40, 40, drape, func(u: float, v: float) -> Color: return Color(0.62, 0.45, 0.16) if v > 0.95 else Color(0.06, 0.2, 0.22) * (0.9 + 0.2 * sin(u * 28.0)), top + Vector3(0, -0.5, -0.5))
	_p.put(_shears(0.3), Transform3D(Basis(Vector3.UP, 0.7) * Basis(Vector3.RIGHT, PI / 2), top + Vector3(0.52, 0.012, 0.12)))
	for i in 4:
		_spool(top + Vector3(0.78 + 0.085 * (i % 2), 0.0, -0.08 + 0.09 * (i / 2)), DYES[i])
	# livro de medidas aberto, com a pena
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.17, 0.02, 0.25), top + Vector3(1.08 + s * 0.086, 0.014, 0.08), Color(0.7, 0.62, 0.46, 1.0), 0.0, -s * 0.08)
	k.box(Vector3(0.37, 0.012, 0.27), top + Vector3(1.08, 0.004, 0.08), Color(0.2, 0.07, 0.05, 1.0))
	for i in 7:
		for s: float in [-1.0, 1.0]:
			k.box(Vector3(0.12, 0.002, 0.004), top + Vector3(1.08 + s * 0.086, 0.0255, 0.0 + i * 0.027), Color(0.2, 0.14, 0.1, 1.0), 0.0, -s * 0.08)
	_candle(top + Vector3(-1.12, 0.0, 0.05), 0.2)
	# cofre das moedas
	k.box(Vector3(0.3, 0.17, 0.2), top + Vector3(-0.82, 0.085, -0.1), PLANK.darkened(0.3))
	for x: float in [-0.1, 0.1]:
		k.box(Vector3(0.03, 0.18, 0.21), top + Vector3(-0.82 + x, 0.087, -0.1), BLACK)


static func _shears(size: float) -> SmithyProps.Piece:
	var p := SmithyProps.Piece.new()
	for s: float in [-1.0, 1.0]:
		var z := s * 0.003
		p.plate("aco", [Vector2(-s * 0.004, 0.0), Vector2(s * 0.016, 0.0), Vector2(s * 0.014, size * 0.35), Vector2(s * 0.002, size * 0.62)], 0.004, SmithyProps.STEEL, 0.4, 0.003, Transform3D(Basis(Vector3.BACK, -s * 0.12), Vector3(0, 0, z)))
		p.tube("ferro", [Vector3(s * 0.004, 0.0, z), Vector3(-s * 0.016, -size * 0.12, z), Vector3(-s * 0.03, -size * 0.2, z)], [0.007, 0.006, 0.005], SmithyProps.IRON.lightened(0.12), 6)
		var ring: Array = []
		var fat: Array = []
		for i in 15:
			var a := TAU * i / 14.0
			ring.append(Vector3(-s * 0.04 + cos(a) * 0.022, -size * 0.3 + sin(a) * 0.032, z))
			fat.append(0.0045)
		p.tube("ferro", ring, fat, SmithyProps.IRON.lightened(0.12), 6)
	p.rod("aco", Vector3(0, 0.004, -0.008), Vector3(0, 0.004, 0.008), 0.007, 0.007, SmithyProps.BRASS, 8)
	return p


func _spool(at: Vector3, col: Color) -> void:
	var p := SmithyProps.Piece.new()
	p.lathe("madeira", [Vector2(0.0, 0.0), Vector2(0.026, 0.001), Vector2(0.026, 0.008), Vector2(0.012, 0.012), Vector2(0.012, 0.07), Vector2(0.026, 0.074), Vector2(0.026, 0.081), Vector2(0.0, 0.082)], SmithyProps.ASH, 12)
	p.lathe("tinta", [Vector2(0.012, 0.012), Vector2(0.022, 0.014), Vector2(0.0235, 0.04), Vector2(0.022, 0.068), Vector2(0.012, 0.07)], col, 12)
	_p.put(p, Transform3D(Basis.IDENTITY, at))


var _wicks: Array = []  # [ponto, tamanho]

func _candle(at: Vector3, tall := 0.16) -> void:
	var p := SmithyProps.Piece.new()
	p.lathe("aco", [Vector2(0.0, 0.0), Vector2(0.06, 0.001), Vector2(0.062, 0.008), Vector2(0.02, 0.014), Vector2(0.018, 0.04), Vector2(0.03, 0.045), Vector2(0.0, 0.048)], SmithyProps.BRASS, 14)
	p.lathe("tinta", [Vector2(0.0, 0.045), Vector2(0.017, 0.046), Vector2(0.016, tall), Vector2(0.0, tall + 0.004)], Color(0.85, 0.76, 0.55), 10)
	_p.put(p, Transform3D(Basis.IDENTITY, at))
	_wicks.append([at + Vector3.UP * (tall + 0.005), 0.16])


# ------------------------------------------------------------------ paredes

## Fundo: estante de rolos de tecido atras dela, ate quase o teto.
func _cloth_wall() -> void:
	var k := _k
	const W := 4.6
	var c := Vector3(-0.75, 0, -HZ + 0.3)
	for i in 4:
		k.box(Vector3(0.08, 3.05, 0.52), c + Vector3(lerpf(-W / 2, W / 2, i / 3.0), 1.52, 0), BEAM.lightened(0.05))
	for j in 6:
		k.box(Vector3(W, 0.05, 0.5), c + Vector3(0, 0.1 + j * 0.56, 0), PLANK)
	k.box(Vector3(W + 0.25, 0.14, 0.62), c + Vector3(0, 3.1, 0), BEAM)
	k.box(Vector3(W, 3.0, 0.03), c + Vector3(0, 1.5, -0.22), PANEL.darkened(0.3))
	_solid(Vector3(W + 0.1, 3.1, 0.55), c + Vector3.UP * 1.55)
	var rng := RandomNumberGenerator.new()
	rng.seed = 7
	for j in 5:
		for b in 3:
			var x0 := c.x + lerpf(-W / 2, W / 2, b / 3.0) + 0.06
			var y := 0.13 + j * 0.56
			if (j + b) % 4 == 3:  # pecas dobradas em pilhas
				for q in 3:
					for f in 5:
						var dye: Color = DYES[rng.randi() % DYES.size()]
						k.box(Vector3(0.4, 0.062, 0.36), Vector3(x0 + 0.25 + q * 0.47, y + 0.03 + f * 0.068, c.z + rng.randf_range(-0.02, 0.03)), Color(dye.r, dye.g, dye.b, 1.0).lightened(0.03 * (f % 2)), rng.randf_range(-0.05, 0.05))
				continue
			for r in 2:
				for q in 7 - r:
					var dye: Color = DYES[rng.randi() % DYES.size()]
					_bolt(Vector3(x0 + 0.105 + (q + r * 0.5) * 0.2, y + 0.1 + r * 0.172, c.z + 0.02 + rng.randf_range(-0.02, 0.03)), dye * rng.randf_range(0.8, 1.15))


## Rolo de pano deitado, com a ponta para fora.
func _bolt(at: Vector3, col: Color) -> void:
	var p := SmithyProps.Piece.new()
	p.tubes.tube("tinta", [Vector3(0, 0, -0.2), Vector3(0, 0, -0.199), Vector3(0, 0, 0.215), Vector3(0, 0, 0.225), Vector3(0, 0, 0.226), Vector3(0, 0, 0.222), Vector3(0, 0, 0.2225)], [0.0, 0.092, 0.092, 0.086, 0.06, 0.055, 0.018],
		[col, col, col, col.lightened(0.12), col.darkened(0.25), col.lightened(0.05), col.darkened(0.4)], 12)
	p.rod("madeira", Vector3(0, 0, 0.2), Vector3(0, 0, 0.245), 0.018, 0.018, SmithyProps.ASH, 7)
	_p.put(p, Transform3D(Basis.IDENTITY, at))


## Esquerda: prateleira com as cabecas de madeira e o que esta a venda.
func _heads() -> void:
	var k := _k
	var x := -HX + 0.05
	k.box(Vector3(0.46, 0.06, 3.7), Vector3(x + 0.25, 1.32, 0.95), PLANK.lightened(0.05))
	k.box(Vector3(0.42, 0.75, 3.6), Vector3(x + 0.24, 0.4, 0.95), PANEL)
	for i in 6:
		k.box(Vector3(0.03, 0.55, 0.5), Vector3(x + 0.455, 0.42, -0.58 + i * 0.61), PANEL.lightened(0.07))
		k.box(Vector3(0.05, 0.05, 0.05), Vector3(x + 0.48, 0.42, -0.4 + i * 0.61), Color(0.5, 0.35, 0.14, 1.0))
	for i in 5:
		k.box(Vector3(0.36, 0.55, 0.06), Vector3(x + 0.2, 1.03, -0.85 + i * 0.9), BEAM)
	_solid(Vector3(0.5, 1.5, 3.7), Vector3(x + 0.25, 0.7, 0.95))
	var turn := Basis(Vector3.UP, PI / 2)
	var shown := ["kabuto", "barbuta", "capuz", "chapeu_palha"]
	for i in shown.size():
		var at := Vector3(x + 0.26, 1.35, -0.4 + i * 0.9)
		_head(at, turn)
		_show(shown[i], Transform3D(turn, at - Vector3(0, 1.4, 0)))
	# painel de veludo atras de tudo, com as mascaras penduradas
	var gilt := Color(0.5, 0.35, 0.14, 0.6)
	k.box(Vector3(0.04, 1.6, 3.6), Vector3(x + 0.03, 2.15, 0.95), Color(0.14, 0.022, 0.03, 1.0))
	for y: float in [1.38, 2.97]:
		k.box(Vector3(0.09, 0.07, 3.72), Vector3(x + 0.04, y, 0.95), gilt)
	for z: float in [-0.87, 2.77]:
		k.box(Vector3(0.09, 1.62, 0.07), Vector3(x + 0.04, 2.17, z), gilt)
	for i in 5:
		var at := Vector3(x + 0.07, 2.5 + 0.1 * (i % 2), 0.95 + (i - 2) * 0.66)
		k.box(Vector3(0.03, 0.02, 0.02), at + Vector3(0.0, 0.12, 0), gilt)
		_show(["mascara_veneza", "mascara_oni"][i % 2], Transform3D(turn * Basis.from_scale(Vector3.ONE * 1.15), at - Vector3(0, 1.62 * 1.15, 0)))


## Uma peca de verdade na vitrine.
func _show(id: String, at: Transform3D) -> void:
	wares.append([id, at, false])


func _dress_up(to: Node3D) -> void:
	for w: Array in wares:
		var m: Node3D = Garments.mannequin(w[0]) if w[2] else Garments.model(w[0])
		m.transform = w[1]
		to.add_child(m)
		for x: GeometryInstance3D in m.find_children("*", "GeometryInstance3D", true, false):
			x.visibility_range_end = 15.0
		if m is GeometryInstance3D:
			(m as GeometryInstance3D).visibility_range_end = 15.0


func _head(at: Vector3, turn: Basis) -> void:
	var p := SmithyProps.Piece.new()
	p.lathe("madeira", [Vector2(0.0, 0.0), Vector2(0.095, 0.002), Vector2(0.095, 0.02), Vector2(0.05, 0.035), Vector2(0.048, 0.1), Vector2(0.062, 0.135), Vector2(0.076, 0.18), Vector2(0.08, 0.24), Vector2(0.07, 0.29), Vector2(0.04, 0.32), Vector2(0.0, 0.328)], SmithyProps.ASH, 18, 1.18)
	_p.put(p, Transform3D(turn, at))


## Mesa de corte perto da janela da esquerda.
func _table() -> void:
	var k := _k
	var c := Vector3(-2.75, 0, 3.25)
	k.box(Vector3(2.0, 0.07, 0.95), c + Vector3.UP * 0.86, PLANK)
	for x: float in [-0.88, 0.88]:
		for z: float in [-0.36, 0.36]:
			k.box(Vector3(0.09, 0.84, 0.09), c + Vector3(x, 0.42, z), BEAM)
	k.box(Vector3(1.8, 0.05, 0.1), c + Vector3(0, 0.2, 0), BEAM)
	_solid(Vector3(2.0, 0.95, 0.95), c + Vector3.UP * 0.47)
	var t := c + Vector3.UP * 0.9
	var cut := func(u: float, v: float) -> Vector3:
		var q := Vector3(lerpf(-0.75, 0.4, u), 0.006 + 0.004 * sin(u * 17.0 + v * 6.0), lerpf(-0.34, 0.36, v))
		return t + q
	Garments.sheet(_c, "pano", 46, 30, cut, func(u: float, v: float) -> Color:
		var q := Vector2((u - 0.5) * 1.15, (v - 0.5) * 0.7)
		var chalk := absf(q.length() - 0.24 - 0.05 * sin(atan2(q.y, q.x) * 2.0)) < 0.012  # molde riscado a giz
		return Color(0.8, 0.78, 0.7) if chalk else Color(0.3, 0.045, 0.06), t + Vector3(0, -1, 0))
	_p.put(_shears(0.34), Transform3D(Basis(Vector3.UP, -0.9) * Basis(Vector3.RIGHT, PI / 2), t + Vector3(0.12, 0.02, 0.1)))
	k.box(Vector3(0.75, 0.012, 0.045), t + Vector3(0.0, 0.016, -0.26), Color(0.6, 0.45, 0.24, 0.6), 0.12)
	for i in 5:
		_spool(t + Vector3(0.6 + 0.075 * (i % 3), 0.0, -0.22 + 0.1 * (i / 3)), DYES[(i + 3) % DYES.size()])
	_candle(t + Vector3(0.8, 0.0, 0.25), 0.18)
	# cesto com rolos em pe
	var b := Vector3(-4.6, 0, 3.45)
	k.cone(0.26, 0.32, 0.5, b, Color(0.42, 0.3, 0.16, 0.6), 14)
	_solid(Vector3(0.6, 1.0, 0.6), b + Vector3.UP * 0.5)
	for i in 5:
		var a := TAU * i / 5.0
		var p := SmithyProps.Piece.new()
		p.rod("tinta", Vector3(cos(a) * 0.13, 0.1, sin(a) * 0.13), Vector3(cos(a) * 0.2, 1.05 + 0.09 * (i % 3), sin(a) * 0.2), 0.06, 0.06, DYES[(i * 3 + 1) % DYES.size()], 12)
		_p.put(p, Transform3D(Basis.IDENTITY, b))


## Fundo a direita: provador com cortina e o espelho grande.
func _fitting() -> void:
	var k := _k
	var z := -2.5
	k.box(Vector3(3.0, 0.06, 0.06), Vector3(3.5, 2.62, z), Color(0.5, 0.35, 0.14, 1.0))
	k.box(Vector3(0.12, 2.75, 0.12), Vector3(2.02, 1.37, z), BEAM.lightened(0.05))
	_solid(Vector3(3.1, 2.7, 0.2), Vector3(3.5, 1.35, z - 0.05))
	var red := Color(0.3, 0.03, 0.045)
	for s in 2:
		var curtain := func(u: float, v: float) -> Vector3:
			var pull := 0.24 * sin(v * PI * 0.62) if s == 0 else 0.0  # um lado esta preso
			var x: float = lerpf(2.1, 3.42, u * (1.0 - pull)) if s == 0 else lerpf(3.46, HX - 0.06, u)
			return Vector3(x, 2.58 - 2.5 * v, z + 0.055 * sin(u * 50.0) * (0.5 + 0.5 * v))
		Garments.sheet(_c, "pano", 70, 22, curtain, func(u: float, v: float) -> Color: return Color(0.6, 0.42, 0.16) if v > 0.94 and v < 0.97 else red * (0.72 + 0.4 * (0.5 + 0.5 * sin(u * 50.0))), Vector3(3.5, 1.4, z - 4.0))
	for i in 15:
		k.box(Vector3(0.02, 0.09, 0.09), Vector3(2.14 + i * 0.2, 2.62, z), Color(0.55, 0.4, 0.16, 1.0))
	k.box(Vector3(3.0, 2.6, 0.03), Vector3(3.55, 1.3, z - 0.35), Color(0.03, 0.02, 0.02, 1.0))
	# espelho de corpo inteiro, inclinado
	var m := Transform3D(Basis(Vector3.UP, -0.42), Vector3(2.35, 0, -1.62))
	k.xf = m
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.09, 1.95, 0.08), Vector3(s * 0.45, 1.05, 0), Color(0.5, 0.35, 0.14, 0.6))
		k.box(Vector3(0.1, 0.09, 0.62), Vector3(s * 0.45, 0.05, 0), BEAM)
	for y: float in [0.16, 2.0]:
		k.box(Vector3(0.99, 0.1, 0.08), Vector3(0, y, 0), Color(0.5, 0.35, 0.14, 0.6))
	k.box(Vector3(0.36, 0.17, 0.07), Vector3(0, 2.12, 0), Color(0.55, 0.38, 0.15, 0.6))
	k.xf = Transform3D.IDENTITY
	_solid(Vector3(1.05, 2.1, 0.3), m.origin + Vector3.UP * 1.05, -0.42)
	var glass := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(0.84, 1.78)
	var gm := StandardMaterial3D.new()
	gm.albedo_color = Color(0.5, 0.54, 0.56)
	gm.metallic = 1.0
	gm.roughness = 0.08
	q.material = gm
	glass.mesh = q
	glass.transform = m * Transform3D(Basis.IDENTITY, Vector3(0, 1.08, 0.03))
	inner.add_child(glass)


## Direita: estrado com os trajes em manequins.
func _mannequins() -> void:
	var k := _k
	var x := 3.95
	k.box(Vector3(1.9, 0.2, 5.0), Vector3(x + 0.12, 0.1, 1.2), PANEL)
	k.box(Vector3(1.96, 0.04, 5.06), Vector3(x + 0.12, 0.215, 1.2), PLANK.lightened(0.08))
	_solid(Vector3(1.9, 2.2, 5.0), Vector3(x + 0.12, 1.1, 1.2))
	var suits: Array = Wardrobe.ITEMS.keys().filter(func(g: String) -> bool: return Wardrobe.ITEMS[g]["slot"] == "traje" and g != Wardrobe.START and Wardrobe.ready(g))
	if suits.size() > 3:  # os mais diferentes entre si
		suits = [suits[0], suits[suits.size() / 2], suits[-1]]
	for i in suits.size():
		var at := Vector3(x, 0.24, -0.45 + i * 1.65)
		k.cone(0.34, 0.32, 0.05, at, BEAM, 20)
		var stand := Transform3D(Basis(Vector3.UP, -PI / 2 + 0.25 * (1 - i)), at + Vector3.UP * 0.05)
		wares.append([suits[i], stand, true])
		if suits[i] == "general":
			_show("kabuto", stand)
	# tapecarias atras deles
	for i in 3:
		var z := -0.45 + i * 1.65
		var dye: Color = [Color(0.06, 0.12, 0.24), Color(0.33, 0.04, 0.05), Color(0.08, 0.17, 0.11)][i]
		var hang := func(u: float, v: float) -> Vector3: return Vector3(HX - 0.12 - 0.012 * sin(u * 19.0) * v, 3.3 - 1.9 * v - 0.16 * v * absf(u - 0.5) * 2.0 * v, z + (u - 0.5) * 1.15)
		var tone := func(u: float, v: float) -> Color:
			var gold := Color(0.6, 0.43, 0.17)
			var q := Vector2((u - 0.5) * 1.15, (v - 0.42) * 1.9)
			if u < 0.05 or u > 0.95 or v < 0.03 or v > 0.95:
				return gold
			var a := atan2(q.y, q.x)
			var star := 0.27 + 0.07 * cos(a * 8.0)
			return gold if q.length() < star and q.length() > star - 0.07 or q.length() < 0.07 else dye
		Garments.sheet(_c, "pano", 40, 60, hang, tone, Vector3(HX + 3.0, 2.0, z))


# ------------------------------------------------------------------ fora e luz

func _front() -> void:
	var k := _k
	var z := HZ + T
	var stone := Color(0.62, 0.56, 0.46, 0.5)
	# batente de pedra e as folhas abertas para fora
	for s: float in [-1.0, 1.0]:
		for i in 6:
			k.box(Vector3(0.3 if i % 2 else 0.22, 0.45, T + 0.12), Vector3(s * (DOOR / 2 + (0.13 if i % 2 else 0.09)), 0.22 + i * 0.45, z - T / 2 + 0.03), stone.darkened(0.06 * (i % 3)))
		var x := s * (DOOR / 2 + 0.72)
		for i in 5:
			k.box(Vector3(0.19, 2.5, 0.06), Vector3(x + (i - 2) * 0.195, 1.27, z + 0.13), Color(0.08, 0.2, 0.2, 0.6).lightened(0.03 * (i % 2)))
		for y: float in [0.45, 2.05]:
			k.box(Vector3(0.96, 0.08, 0.03), Vector3(x, y, z + 0.175), BLACK)
		_solid(Vector3(0.98, 2.5, 0.1), Vector3(x, 1.25, z + 0.13))
	k.box(Vector3(DOOR + 0.7, 0.32, T + 0.18), Vector3(0, DOOR_H + 0.02, z - T / 2 + 0.05), stone.lightened(0.04))
	# placa: a tesoura dourada
	var sign := SmithyProps.Piece.new()
	sign.rod("ferro", Vector3(0, 0.5, -0.75), Vector3(0, 0.5, 0.45), 0.02, 0.016, SmithyProps.IRON, 8)
	for zz: float in [-0.28, 0.28]:
		sign.rod("ferro", Vector3(0, 0.34, zz), Vector3(0, 0.5, zz), 0.008, 0.008, SmithyProps.IRON, 5)
	var round: Array = []
	for i in 24:
		var a := TAU * i / 24.0
		round.append(Vector2(cos(a) * 0.42, sin(a) * 0.38))
	var side := Basis(Vector3.UP, PI / 2)
	sign.plate("madeira", round, 0.06, Color(0.05, 0.13, 0.14), 0.2, 0.02, Transform3D(side, Vector3.ZERO))
	_p.put(sign, Transform3D(Basis.IDENTITY, Vector3(2.15, 3.45, z + 0.75)))
	for s: float in [-1.0, 1.0]:
		var big := SmithyProps.Piece.new()
		for e: float in [-1.0, 1.0]:
			big.plate("tinta", [Vector2(-e * 0.01, -0.02), Vector2(e * 0.035, -0.02), Vector2(e * 0.03, 0.14), Vector2(0.0, 0.27)], 0.012, Color(0.78, 0.55, 0.2), 0.0, 0.0, Transform3D(Basis(Vector3.BACK, -e * 0.24), Vector3(0, 0, e * 0.004)))
			var ring: Array = []
			var fat: Array = []
			for i in 17:
				var a := TAU * i / 16.0
				ring.append(Vector3(-e * 0.1 + cos(a) * 0.06, -0.17 + sin(a) * 0.075, 0))
				fat.append(0.013)
			big.tube("tinta", ring, fat, Color(0.78, 0.55, 0.2), 6)
			big.rod("tinta", Vector3(e * 0.01, 0.0, 0), Vector3(-e * 0.075, -0.11, 0), 0.016, 0.013, Color(0.78, 0.55, 0.2), 6)
		_p.put(big, Transform3D(side, Vector3(2.15 + s * 0.035, 3.45, z + 0.75)))


func _lights() -> void:
	# roda de velas no teto
	var c := Vector3(0.6, 2.72, 0.9)
	var p := SmithyProps.Piece.new()
	var ring: Array = []
	var fat: Array = []
	for i in 25:
		ring.append(c + Vector3(cos(TAU * i / 24.0) * 0.55, 0, sin(TAU * i / 24.0) * 0.55))
		fat.append(Vector2(0.022, 0.03))
	p.tube("ferro", ring, fat, SmithyProps.IRON, 6)
	for i in 6:
		var a := TAU * i / 6.0
		var q := c + Vector3(cos(a) * 0.55, 0.02, sin(a) * 0.55)
		p.rod("tinta", q, q + Vector3.UP * 0.12, 0.018, 0.017, Color(0.85, 0.76, 0.55), 8)
		_wicks.append([q + Vector3.UP * 0.125, 0.15])
		if i % 2 == 0:
			p.rod("ferro", q, Vector3(c.x, H - 0.3, c.z), 0.007, 0.007, SmithyProps.IRON, 5)
	_p.put(p, Transform3D.IDENTITY)
	fires = Torches.new()
	fires.top_level = true
	for q: Array in _wicks:
		fires.spots.append(global_transform * (q[0] as Vector3))
		fires.sizes.append(q[1])
	fires.follow = player
	add_child(fires)
	fires.global_transform = Transform3D.IDENTITY
	for q: Array in [[Vector3(0.7, 2.45, 1.0), 8.0, 2.6], [HER + Vector3(1.15, 2.05, 1.45), 5.0, 1.5]]:
		var l := OmniLight3D.new()
		l.position = q[0]
		l.omni_range = q[1]
		l.light_energy = q[2]
		l.light_color = Color(1.0, 0.82, 0.6)
		add_child(l)
		lamps.append(l)
	lamps[0].shadow_enabled = true


func _process(_delta: float) -> void:
	var eye := get_viewport().get_camera_3d()
	var far := 0.0 if eye == null else eye.global_position.distance_to(global_position)
	var near := far < 26.0
	if near != tailor.visible:
		inner.visible = near
		tailor.rest_now(not near)
		fires.visible = near
		for l in lamps:
			l.visible = near
	lamps[0].shadow_enabled = far < 12.0
