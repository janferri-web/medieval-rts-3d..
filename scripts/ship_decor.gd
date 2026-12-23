class_name ShipDecor
extends RefCounted
## R2: o navio mercante afundado. A esquerda de quem entra pelo rombo, a carga
## que ficou no lugar; a direita, a que tombou, e atras dela o Machado do Leao.
## Medidas no espaco do navio: x para o lado do rombo, z para a proa.

const FLOOR := 0.6  # piso do porao, na altura da soleira do rombo
const HALF := 1.5
const FROM := -6.7
const TO := 5.9
const WOOD := {"tint": Vector3(0.62, 0.52, 0.42), "keep": 0.75, "moss": 0.12, "dirt": 0.7, "grain": 0.5}

var d: RiverDecor
var v: Abrigo
var at: Transform3D
var lots := {}  # peca -> [transformacoes no mundo]


func _init(decor: RiverDecor) -> void:
	d = decor
	v = d.v
	at = v.built["navio"]
	_hold()
	_kept()
	_fallen()
	_outside()
	_prow()
	_weeds()
	_finish()
	_specks()


static func turn(yaw := 0.0, pitch := 0.0, roll := 0.0) -> Basis:
	return Basis(Vector3.UP, yaw) * Basis(Vector3.RIGHT, pitch) * Basis(Vector3.BACK, roll)


## Poe a peca no navio (p no espaco dele). solid = colisao convexa.
func _put(id: String, p: Vector3, b := Basis.IDENTITY, solid := true) -> Transform3D:
	return _drop(id, at * Transform3D(b, p), solid)


## Igual, mas assentada: o ponto mais baixo da peca encosta em y.
func _rest(id: String, p: Vector3, b := Basis.IDENTITY, solid := true) -> Transform3D:
	var low := INF
	for q in RiverProps.mesh(id).get_faces():
		low = minf(low, (b * q).y)
	return _put(id, Vector3(p.x, p.y - low - 0.008, p.z), b, solid)


func _drop(id: String, t: Transform3D, solid := true) -> Transform3D:
	if not lots.has(id):
		lots[id] = []
	lots[id].append(t)
	if solid:
		d._hull(RiverProps.mesh(id), t)
	return t


## Na areia, ao lado do navio: x e z do navio, assentado no fundo.
func _sand(id: String, x: float, z: float, b: Basis, sink: float, solid := true) -> Transform3D:
	var p := at * Vector3(x, 0, z)
	var yaw := Basis(Vector3.UP, Abrigo.SHIP.z)
	return _drop(id, Transform3D(yaw * b, Vector3(p.x, v.ground(p.x, p.z) - sink, p.z)), solid)


## Tabuas do piso, cavernas do casco e vaus do conves.
func _hold() -> void:
	var k := MeshKit.new()
	var r := RandomNumberGenerator.new()
	r.seed = 21
	var old := Color(Abrigo.BEAM, 1.0)
	for i in 10:
		var x := -HALF + 0.15 + i * 0.3
		var z := FROM
		while z < TO - 0.2:
			var l := minf(r.randf_range(2.2, 3.6), TO - z)
			var narrow := absf(x) > Abrigo.hull_at(maxf(absf(z), absf(z + l)) * signf(z + l / 2), 0.2) - 0.1
			if not narrow:
				k.box(Vector3(0.28, 0.06, l - 0.02), Vector3(x, FLOOR - 0.03 - r.randf() * 0.012, z + l / 2), old.lightened(r.randf_range(0.0, 0.14)), 0.0, r.randf_range(-0.012, 0.012))
			z += l
	k.quad(Vector3(-HALF, FLOOR - 0.075, FROM), Vector3(HALF, FLOOR - 0.075, FROM), Vector3(HALF * 0.86, FLOOR - 0.075, TO), Vector3(-HALF * 0.86, FLOOR - 0.075, TO), Vector3.UP, old.darkened(0.6))
	v._solid(at, Vector3(HALF * 2.0, 0.1, TO - FROM), Vector3(0, FLOOR - 0.05, (TO + FROM) / 2))
	for i in 11:  # cavernas: acompanham a curva do casco
		var z := -7.2 + i * 1.44
		for s: float in [-1.0, 1.0]:
			if s > 0.0 and absf(z) < 1.5:
				continue  # rombo
			for j in 4:
				var u0 := 0.2 + j * 0.2
				var a := Vector3(s * (Abrigo.hull_at(z, u0) - 0.07), u0 * 3.0 - 0.05, z)
				var b := Vector3(s * (Abrigo.hull_at(z, u0 + 0.2) - 0.07), (u0 + 0.2) * 3.0, z)
				var e := b - a
				k.xf = Transform3D(Basis(Vector3.BACK, -atan2(e.x, e.y)), (a + b) / 2)
				k.box(Vector3(0.12, e.length() + 0.05, 0.16), Vector3.ZERO, old.darkened(0.12))
				k.xf = Transform3D.IDENTITY
		if z < -5.6 or z > -2.6:
			var w := Abrigo.hull_at(z, 0.92)
			k.box(Vector3(w * 2.0 - 0.1, 0.14, 0.14), Vector3(0, 2.8, z), old.darkened(0.08))
	for s: float in [-1.0, 1.0]:  # beiras da escotilha
		k.box(Vector3(5.2, 0.24, 0.12), Vector3(0, 2.96, -4.07 + s * 1.38), old.lightened(0.1))
	d.add_child(RiverProps.ship_wood(k, at))
	for z: float in [-6.5, -3.5, 0.0, 3.5, 6.5]:  # os peixes nao atravessam o casco
		var p := at * Vector3(0, 0, z)
		d.rocks.append([p, 3.0, 3.6])


## Carga alinhada, do lado da proa.
func _kept() -> void:
	_rest("r2_caixa_carga", Vector3(-1.14, FLOOR, 2.05), turn(0.02))
	_rest("r2_caixa_carga", Vector3(-1.12, FLOOR, 3.22), turn(-0.03))
	_rest("r2_barril", Vector3(-1.06, FLOOR, 4.22), turn(1.2))
	_rest("r2_bau_fechado", Vector3(-0.42, FLOOR, 5.2), turn(PI + 0.06))
	# dois machados iguais, lado a lado: cabeca no fundo da primeira caixa, cabo na borda
	for i in 2:
		_put("r2_machado_guerra", Vector3(-1.24 + i * 0.16, FLOOR + 0.4, 2.36 + i * 0.06), turn(0.04 - 0.1 * i, -PI / 2 - 0.36) * Basis(Vector3.UP, PI / 2), false)
	# anfora deitada na segunda, com o gargalo para fora
	_put("r2_anfora", Vector3(-1.1, FLOOR + 0.2, 3.5), turn(0.9, -0.8), false)
	# escudo sobre a carga, encostado no barril, de frente para quem entra
	_put("r2_escudo_leao", Vector3(-1.12, FLOOR + 0.77, 3.7), turn(PI + 0.12, -0.22), false)
	# armadura vazia apoiada no barril
	_rest("r2_armadura", Vector3(-0.5, FLOOR, 4.22), turn(PI - 0.35, -0.16))


## Carga que correu para o lado da popa, e o segredo.
func _fallen() -> void:
	# de lado, com o fundo virado para o casco: esconde a lamina de quem entra
	_rest("r2_caixa_carga", CRATE, turn(2.29) * Basis(Vector3.BACK, PI / 2))
	_rest("r2_bau_aberto", Vector3(-0.62, FLOOR, -5.95), turn(0.2))
	_put("r2_moedas_gemas", Vector3(-0.62, FLOOR + 0.17, -5.93), turn(0.2).scaled(Vector3(1.45, 1.6, 0.95)), false)
	_rest("r2_moedas_gemas", Vector3(-0.2, FLOOR, -1.0), turn(2.2).scaled(Vector3.ONE * 0.75), false)
	# armadura deitada de costas, junto ao casco
	_rest("r2_armadura", Vector3(1.12, FLOOR, -2.75), turn(0.5, -PI / 2 + 0.05), false)
	d.axe_at = at * Transform3D(AXE_TURN, AXE)


const CRATE := Vector3(-0.95, FLOOR, -1.9)
const AXE := Vector3(-0.5, FLOOR + 0.1, -2.46)
## Deitado: a cabeca para (-0,75; 0,66), o fio para longe da caixa.
const AXE_TURN := Basis(Vector3(0.66, 0, 0.75), Vector3(-0.75, 0, 0.66), Vector3(0, -1, 0))


## O que saiu pelo rombo, a favor da corrente.
func _outside() -> void:
	_sand("r2_escudo_leao", 2.12, 1.95, turn(PI / 2 - 0.1, -0.42), -0.3)
	_sand("r2_barril", 3.0, 3.6, turn(0.5, PI / 2), -0.3)
	_sand("r2_anfora", 3.5, 2.2, turn(1.9, PI / 2 - 0.12), -0.12, false)
	_sand("r2_moedas_gemas", 2.95, 2.45, turn(0.7).scaled(Vector3.ONE * 0.8), 0.03, false)


func _prow() -> void:
	_put("r2_leao_proa", Vector3(0, 2.72, 8.9), Basis.from_scale(Vector3.ONE * 1.15))


## Algas nas pontas das tabuas quebradas; a base presa em cima ou em baixo.
func _weeds() -> void:
	var m := RiverProps.hanging_weed()
	var list: Array = []
	for e: Array in [[2.5, 2.42, 1.3, 0.5], [2.62, 2.42, -1.2, 0.4], [1.75, 0.6, 1.36, 0.28], [2.5, 1.6, -1.42, 0.35], [0.2, 2.86, -2.7, 0.55], [-1.6, 2.86, -5.4, 0.45]]:
		list.append(at * Transform3D(turn(float(e[2]) * 3.0).scaled(Vector3.ONE * float(e[3]) / 0.6), Vector3(e[0], e[1], e[2])))
	d._multi(m, list, RiverProps.weed(), 40.0, false)


func _finish() -> void:
	var looks := {
		"r2_caixa_carga": WOOD, "r2_barril": WOOD,
		"r2_bau_fechado": {"tint": Vector3(0.8, 0.72, 0.62), "keep": 0.8, "moss": 0.1, "dirt": 0.5, "metal": 0.5},
		"r2_bau_aberto": {"both": true, "tint": Vector3(0.8, 0.72, 0.62), "keep": 0.8, "moss": 0.1, "dirt": 0.5, "metal": 0.5},
		"r2_anfora": {"both": true, "tint": Vector3(0.95, 0.82, 0.7), "keep": 0.8, "moss": 0.02, "dirt": 0.45},
		"r2_machado_guerra": {"tint": Vector3(0.8, 0.76, 0.7), "moss": 0.0, "dirt": 0.5, "metal": 0.6},
		"r2_armadura": {"both": true, "tint": Vector3(0.72, 0.72, 0.7), "keep": 0.8, "moss": 0.08, "dirt": 0.65, "metal": 0.6},
		"r2_escudo_leao": {"tint": Vector3(0.95, 0.88, 0.8), "moss": 0.06, "dirt": 0.45, "metal": 0.5},
		"r2_moedas_gemas": {"tint": Vector3(1.0, 0.9, 0.72), "moss": 0.0, "dirt": 0.35, "metal": 0.7},
		"r2_leao_proa": {"tint": Vector3(0.95, 0.86, 0.72), "moss": 0.2, "dirt": 0.4, "metal": 0.4},
	}
	for id: String in lots:
		var tex := "r2_bau" if id.begins_with("r2_bau") else id
		d._multi(RiverProps.mesh(id), lots[id], RiverProps.relic(tex, looks[id]), 45.0 if id != "r2_leao_proa" else 90.0)
	# o leao da casa, pequeno, nos fechos dos baus e no peito das armaduras
	var small: Array = []
	for t: Transform3D in lots["r2_bau_fechado"] + lots["r2_bau_aberto"]:
		small.append(t * Transform3D(Basis.from_scale(Vector3(0.155, 0.155, 0.12)), LOCK))
	for t: Transform3D in lots["r2_armadura"]:
		small.append(t * Transform3D(Basis.from_scale(Vector3(0.085, 0.085, 0.05)), CHEST))
	d._multi(RiverProps.mesh("r2_leao_pequeno"), small, RiverProps.relic("r2_escudo_leao", looks["r2_escudo_leao"]), 20.0, false)


const LOCK := Vector3(0, 0.255, 0.262)
const CHEST := Vector3(0, 0.392, 0.1)


## Poeira parada na luz da escotilha.
func _specks() -> void:
	var c := CPUParticles3D.new()
	c.amount = 14
	c.lifetime = 9.0
	c.preprocess = 9.0
	c.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
	c.emission_box_extents = Vector3(1.6, 1.0, 1.2)
	c.gravity = Vector3.ZERO
	c.direction = Vector3(1, -0.2, 0)
	c.spread = 60.0
	c.initial_velocity_min = 0.01
	c.initial_velocity_max = 0.04
	var q := QuadMesh.new()
	q.size = Vector2.ONE * 0.012
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.albedo_color = Color(0.6, 0.72, 0.6, 0.35)
	q.material = m
	c.mesh = q
	c.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	c.visibility_range_end = 14.0
	c.transform = at * Transform3D(Basis.IDENTITY, Vector3(0, 1.8, -4.0))
	d.add_child(c)
