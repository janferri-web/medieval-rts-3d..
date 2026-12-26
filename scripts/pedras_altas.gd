class_name PedrasAltas
extends Valley
## Vale das Pedras Altas: mapa separado, de aventura (escalar, nadar,
## mergulhar, cavalgar, explorar casas e passagens). Norte = +Z.
##
##   Mar de Pedras (oeste, sul) -> gruta -> Vilarejo -> pier
##   Rio Largo no meio, com o naufragio no fundo -> ponte -> Pastagens (leste)
##
## Feito em etapas: 1 formas, 2 cor base, 3 textura, 4 brilho, 5 luz,
## 6 nevoa, 7 agua e particulas, 8 acabamento. AGORA: etapa 4 (brilho: molhado, metal, louca).

const STAGE := 4
## O rio: [z, centro x, meia largura].
const RIV := [[-340, 60, 30], [-120, 34, 34], [-20, 20, 38], [60, 16, 40], [120, 14, 36], [170, 18, 26], [215, 24, 17], [260, 34, 12],
	[320, 22, 11], [390, 40, 10], [520, 10, 10], [760, 60, 12]]
const VIL := 4.5  # chao do vilarejo
const WELL := Vector2(-54, 190)
const QUAY_X := -21.0
const CAVE_A := Vector2(-116, 71)
const CAVE_B := Vector2(-117, 101)
const BRIDGE_Z := 240.0
const PLACES_P := [
	[Vector4(-70, 4, 12, 3), Vector4(-64, 30, 12, 3), Vector4(-84, 58, 11, 3), Vector4(-62, 88, 9, 3), Vector4(-74, 118, 7, 3), Vector4(-58, 150, 5, 3), Vector4(-57.7, 172, 5, 3), Vector4(-55, 184, 5, 3)],
	[Vector4(-84, 58, 11, 2.5), Vector4(-102, 68, 12, 2.5), Vector4(-115, 71, 13, 2.5)],
	[Vector4(-62, 88, 9, 2.5), Vector4(-40, 96, 4, 2.5), Vector4(-32, 112, 2, 2.5), Vector4(-34, 140, 2, 2.5), Vector4(-46, 157, 4, 2.5), Vector4(-57.5, 156.5, 4, 2.5)],
	[Vector4(-46, 203, 5, 3), Vector4(-43.5, 224, 5, 3), Vector4(-34, 231, 5, 3), Vector4(-18, 237, 5, 3), Vector4(6, 240, 5, 3)],
	[Vector4(60, 240, 5, 3), Vector4(84, 239, 5, 3), Vector4(118, 233, 5, 3), Vector4(127, 206, 5, 3), Vector4(126, 176, 6, 3), Vector4(96, 146, 5, 3), Vector4(118, 112, 6, 3),
		Vector4(94, 78, 5, 3), Vector4(112, 44, 6, 3), Vector4(92, 14, 5, 3)],
	[Vector4(-43.5, 224, 5, 3), Vector4(-47.5, 232.5, 5, 2.5), Vector4(-68, 233.6, 5, 2.5), Vector4(-88, 234.5, 5, 2.5), Vector4(-98, 240, 5, 2.5), Vector4(-99, 257, 10, 2.5), Vector4(-117, 268, 10, 2.5), Vector4(-101, 273, 15, 2.5)],
	[Vector4(-99, 257, 10, 2), Vector4(-86, 254, 10, 2), Vector4(-73, 262, 10, 2), Vector4(-73.5, 276, 10, 2), Vector4(-74, 288, 10, 2), Vector4(-76, 306, 10, 2), Vector4(-60, 305, 10, 2), Vector4(-49, 299.5, 10, 2), Vector4(-42, 291, 10, 2), Vector4(-8, 296, 10, 2)],
	[Vector4(60, 240, 5, 3), Vector4(78, 262, 6, 3), Vector4(68, 300, 7, 3), Vector4(104, 330, 9, 3), Vector4(92, 358, 10, 3)],
	[Vector4(-53, 192, 5, 2), Vector4(-69.4, 192, 11, 2), Vector4(-80, 192, 11, 2), Vector4(-94.6, 192, 19, 2), Vector4(-98.6, 193, 19, 2), Vector4(-100.2, 204, 19, 2), Vector4(-100.2, 226.6, 19, 2), Vector4(-103.5, 227.2, 19, 2), Vector4(-103.5, 210, 27, 1), Vector4(-103.5, 192, 36, 1), Vector4(-122, 192, 36, 2)],
	[Vector4(-79.7, 192, 11, 1), Vector4(-79.7, 163.4, 11, 1), Vector4(-69.6, 163.4, 11, 1), Vector4(-69.6, 192, 11, 1), Vector4(-69.6, 227, 11, 1), Vector4(-79.7, 227, 11, 1), Vector4(-79.7, 192, 11, 1)],
	[Vector4(-25, 187, 5, 2), Vector4(-37.4, 187, 5, 2), Vector4(-46, 187, 5, 2)],
]
## Casas que se visitam: [nome, x, z, frente, fundo, estilo, porta x, porao, giro, chao].
const HOMES := [
	["taverna", -34.0, 212.0, 10.0, 9.4, 2, 0.9, "vinho", -PI / 2, VIL], ["pescador", -32.0, 180.0, 8.0, 8.6, 2, 0.9, "contrabando", -PI / 2, VIL],
	["anciao", -85.2, 201.7, 9.4, 8.0, 2, 1.0, "livros", PI / 2, OldTown.MID], ["curandeira", -85.2, 210.9, 8.6, 8.0, 2, 0.9, "", PI / 2, OldTown.MID],
	["padeiro", -85.2, 182.7, 8.6, 8.0, 2, 0.9, "", PI / 2, OldTown.MID], ["tecela", -85.2, 173.9, 8.6, 8.0, 2, 0.9, "", PI / 2, OldTown.MID],
	["mercador", -74.5, 185.2, 8.0, 7.6, 2, 0.9, "", -PI / 2, OldTown.MID], ["viuva", -74.5, 198.8, 8.0, 7.6, 2, 0.9, "", -PI / 2, OldTown.MID],
	["cacador", -72.0, 148.0, 8.0, 8.6, 2, 0.9, "", 0.4, 5.2],
]
const FORGE := Vector2(-40.6, 163.0)
const CHURCH := Vector2(-57, 220)
const NAVE := Vector2(8.6, 14.0)
## Areas niveladas: (x, z, raio, altura).
## Penhascos, ao norte do vilarejo: platos (x, z, raio, altura do topo).
const MESAS := [Vector4(-91, 274, 13, 15.5), Vector4(-56, 285, 11, 18), Vector4(-28, 273, 11, 21.5), Vector4(-22, 311, 13, 25.5), Vector4(-62, 326, 14, 29.5), Vector4(-105, 313, 13, 33.5)]
## Pontes de corda entre eles, sempre subindo ate o mirante.
const ROPES := [[0, 1], [1, 2], [2, 3], [3, 4], [4, 5]]
## Agulhas soltas nos desfiladeiros: so escalando.
const SPIRES := [Vector4(-84, 296, 4.5, 23), Vector4(-39, 306, 4, 22), Vector4(-119, 288, 5, 21), Vector4(-2, 288, 4.5, 17)]
## Cabanas no alto: [nome, x, z, plato, giro].
const CABINS := [["cabana_vigia", -56.0, 289.8, 1, PI], ["cabana_eremita", -17.6, 314.6, 3, -2.3], ["cabana_alpina", -62.0, 332.4, 4, PI]]
## Rampas: (x, altura, z) de uma ponta a outra e meia largura.
const RAMPS := [[Vector3(-98, 4.6, 238), Vector3(-99, 10.0, 257), 3.0], [Vector3(-117, 10.0, 268), Vector3(-101, 15.5, 273), 2.6]]
const PADS := [Vector4(-114, 71, 5, 13), Vector4(-115, 101, 4, 13), Vector4(98, 208, 24, 5), Vector4(-70, 4, 6, 14.8), Vector4(-72, 148, 7, 5.2)]
const GREY := Color(0.52, 0.49, 0.46)

var smokes: Array[Vector3] = []
var under: Underground
var town: OldTown
var wreck_at: Transform3D
var forge_at: Transform3D
var times := {}  # ms de cada parte da montagem
var taken := {}  # celulas de 1 m ocupadas por blocos e casas
var hatches: Array = []  # [inversa, meia largura x, meia largura z, centro]
var mouths: Array = []  # [origem, direcao, comprimento, meia largura, y0, y1]
var blocks: Array = []  # [x, z, tamanho, giro, topo ou INF]


func _init() -> void:
	LuzPintada.names()
	MapMaterials.stage = STAGE
	ox = -170.0
	oz = -40.0
	gnx = 170
	gnz = 205
	paths = PLACES_P
	zones = {}
	peaceful = true
	start = Vector2(-70, 4)
	deep_y = -1.1
	wet_y = 0.0
	lit_every = 2


func _build() -> void:
	noise.seed = 21
	for step: Callable in [_plan, _environment, _terrain, _backdrop, _mountains, _massif, _water, _stones, _village, _landmarks, under_ground, _wreck, _torches, _nature, _cover]:
		var t0 := Time.get_ticks_msec()
		step.call()
		times[step.get_method()] = Time.get_ticks_msec() - t0
		await _rest(step, 15)


func under_ground() -> void:
	under.build()


static func home_at(h: Array) -> Transform3D:
	return Transform3D(Basis(Vector3.UP, h[8]), Vector3(h[1], h[9], h[2]))


## Tudo o que fura o chao e decidido antes do relevo.
func _plan() -> void:
	under = Underground.new()
	under.map = self
	var y := VIL - Homes.DEEP
	for h: Array in HOMES:
		if h[7] != "":
			var r := Homes.hatch(Vector2(h[3], h[4]))
			_add_hatch(home_at(h), r)
	for i in Castle.WINGS.size():
		if Castle.WINGS[i][2] != "":
			_add_hatch(Castle.wing_at(i), Homes.hatch(Castle.WING))
	var church := Transform3D(Basis(Vector3.UP, PI), Vector3(CHURCH.x, VIL, CHURCH.y))
	_add_hatch(church, _crypt_hatch())
	hatches.append([null, 0.95, 0.0, Vector3(WELL.x, VIL, WELL.y)])
	# passagens do vilarejo: cripta, taverna e casa do pescador se encontram no poco
	var w := Vector3(WELL.x, y, WELL.y)
	under.wells.append([WELL.x, WELL.y, 0.95, y + 2.3])
	under.add("poco", [[w + Vector3(-3, 0, 0), 2.9, 2.75], [w + Vector3(3, 0, 0), 2.9, 2.75]], true)
	under.tubes[-1]["caps"] = [0, -1]
	var c0: Vector3 = church * Vector3(1.4, -Homes.DEEP, NAVE.y / 2 - 0.05)
	under.add("passagem", [[c0, 0.98, 2.28], [c0 + Vector3(0, 0, -4), 0.98, 2.28], [w + Vector3(0.6, 0, 6), 0.98, 2.28], [w + Vector3(1.4, 0, 1.5), 0.98, 2.28]], true)
	var t0: Vector3 = home_at(HOMES[0]) * Vector3(1.4, -Homes.DEEP, HOMES[0][4] / 2 - 0.05)
	var t1: Vector3 = home_at(HOMES[0]) * Vector3(1.4, -Homes.DEEP, HOMES[0][4] / 2 + 3.0)
	under.add("passagem", [[t0, 0.98, 2.28], [t1, 0.98, 2.28], [w + (t1 - w).normalized() * 1.5, 0.98, 2.28]], true)
	var p0: Vector3 = home_at(HOMES[1]) * Vector3(1.4, -Homes.DEEP, HOMES[1][4] / 2 - 0.05)
	under.add("passagem", [[p0, 0.98, 2.28], [p0 + Vector3(-4, 0, 0), 0.98, 2.28], [w + Vector3(6, 0, -3), 0.98, 2.28], [w + Vector3(1.5, 0, -0.6), 0.98, 2.28]], true)
	var q0: Vector3 = home_at(HOMES[1]) * Vector3(1.4, -Homes.DEEP, -HOMES[1][4] / 2 + 0.05)
	under.add("passagem", [[q0, 0.98, 2.28], [Vector3(QUAY_X + 1.2, y, q0.z), 0.98, 2.28]], true)
	mouths.append([Vector3(QUAY_X - 3.5, y, q0.z), Vector3.RIGHT, 6.5, 0.95, y + 0.06, y + 2.3])
	# gruta: entra por baixo do morro de pedra e sai mais ao norte
	var a := Vector3(CAVE_A.x, 13.02, CAVE_A.y)
	var b := Vector3(CAVE_B.x, 13.02, CAVE_B.y)
	under.add("gruta", [[a, 1.9, 3.1], [a + Vector3(-7, 0, 0.5), 1.6, 2.9], [a + Vector3(-13, -0.6, 3), 4.6, 5.6], [a + Vector3(-19, -0.8, 7), 5.4, 6.4], [a + Vector3(-20, -0.6, 15), 2.0, 3.2],
		[a + Vector3(-19, -0.3, 22), 3.6, 4.4], [b + Vector3(-9, 0, -1.5), 1.6, 2.9], [b, 1.8, 3.0]], false)
	under.add("gruta", [[a + Vector3(-19, -0.8, 7), 1.6, 2.8], [a + Vector3(-27, -0.8, 6), 1.3, 2.4], [a + Vector3(-34, -1.2, 2), 3.2, 3.6], [a + Vector3(-36, -1.2, 1.5), 2.2, 2.8]], false)
	under.tubes[-1]["caps"] = [-1]
	mouths.append([a + Vector3(-0.3, 0, 0), Vector3.LEFT, 6.7, 1.7, 12.9, 16.0])
	mouths.append([b + Vector3(-0.3, 0, 0), Vector3.LEFT, 6.7, 1.6, 12.9, 15.9])


func _crypt_hatch() -> Rect2:
	return Rect2(-NAVE.x / 2 + 0.3, -NAVE.y / 2 + 2.0, 1.25, 4.0)


func _add_hatch(at: Transform3D, r: Rect2) -> void:
	var c := r.get_center()
	hatches.append([(at * Transform3D(Basis.IDENTITY, Vector3(c.x, 0, c.y))).affine_inverse(), r.size.x / 2 + 0.3, r.size.y / 2 + 0.3, at * Vector3(c.x, 0, c.y)])


# ------------------------------------------------------------------ relevo

func river(z: float) -> Vector2:
	for i in RIV.size() - 1:
		if z < RIV[i + 1][0]:
			var t := smoothstep(float(RIV[i][0]), float(RIV[i + 1][0]), z)
			return Vector2(lerpf(RIV[i][1], RIV[i + 1][1], t), lerpf(RIV[i][2], RIV[i + 1][2], t))
	return Vector2(RIV[-1][1], RIV[-1][2])


static func _table(z: float, t: Array) -> float:
	for i in t.size() - 1:
		if z < t[i + 1][0]:
			return lerpf(t[i][1], t[i + 1][1], smoothstep(float(t[i][0]), float(t[i + 1][0]), z))
	return t[-1][1]


func _wet(x: float, z: float) -> float:
	var rv := river(z)
	var calm := smoothstep(6.0, 16.0, absf(z - BRIDGE_Z)) * (1.0 - smoothstep(158.0, 170.0, z) * (1.0 - smoothstep(214.0, 224.0, z)))
	return absf(x - rv.x) - rv.y + noise.get_noise_2d(x * 1.7, z * 1.7) * 5.0 * calm


func sample(x: float, z: float) -> Vector2:
	var east := x > river(z).x
	var dr := _wet(x, z)
	var ns := noise.get_noise_2d(x, z)
	# --- fora da area livre
	var edge := ns * 7.0
	var d: float
	if east:
		d = maxf(x - 138.0 + edge, z - 362.0)
	else:
		d = maxf(lerpf(-134.0, -160.0, smoothstep(140.0, 158.0, z) * (1.0 - smoothstep(232.0, 248.0, z))) - x + edge, z - 346.0 + edge * 0.5)
	d = maxf(d, -14.0 - z)
	# --- altura base de cada margem
	var b: float
	if east:
		b = 4.6 + ns * 2.6 + maxf(x - 75.0, 0.0) * 0.045 + smoothstep(255.0, 350.0, z) * 5.0
	else:
		b = _table(z, [[-20, 13.0], [10, 12.5], [40, 11.0], [80, 9.0], [118, 7.0], [150, 5.0], [165, VIL], [232, VIL], [246, 5.2], [320, 5.6]])
		b += maxf(-x - 85.0, 0.0) * 0.12 * (1.0 - smoothstep(130.0, 165.0, z)) + ns * 2.2
		var flat := 1.0 - smoothstep(1.0, 1.22, Vector2((x + 60.0) / 48.0, (z - 194.0) / 46.0).length())
		b = lerpf(b, VIL, flat)
		b += 5.0 * smoothstep(246.0, 250.5, z + ns * 5.0)  # degrau de pedra: comecam os penhascos
	# --- margem e leito
	var wide := 16.0 if east else lerpf(34.0, 14.0, smoothstep(120.0, 160.0, z))
	if not east:
		wide = lerpf(wide, 7.0, smoothstep(250.0, 262.0, z))  # paredao sobre o rio
	wide = lerpf(8.0, wide, smoothstep(8.0, 20.0, absf(z - BRIDGE_Z)))
	var deep := _table(z, [[-20, 9.5], [90, 9.5], [170, 6.5], [240, 4.5], [400, 4.0]])
	var h: float
	if dr < 0.0:
		h = -deep * smoothstep(0.0, minf(15.0, river(z).y * 0.85), -dr)
	else:
		h = lerpf(minf(dr, 4.0) * 0.25, b, smoothstep(2.5, wide, dr))
		if not east:
			var kq := smoothstep(163.0, 167.0, z) * (1.0 - smoothstep(214.0, 218.0, z))
			if kq > 0.0:  # cais: o chao do vilarejo acaba num muro
				h = lerpf(h, VIL if x < QUAY_X else minf(VIL - Homes.DEEP, dr * 0.11), kq)
	# --- morro da gruta
	var cz := clampf(z, 62.0, 108.0)
	var rr := Vector2(x + 141.0, z - cz).length()
	h += (13.5 + ns * 4.0) * (1.0 - smoothstep(15.0, 20.5, rr))
	for p: Vector4 in PADS:
		var q := Vector2(x - p.x, z - p.y).length()
		if q < p.z * 1.7 and (rr > 21.5 or p.x > -100.0):
			h = lerpf(h, p.w, 1.0 - smoothstep(p.z, p.z * 1.7, q))
	if not east and z > 225.0:
		for i in MESAS.size() + SPIRES.size():
			var p: Vector4 = MESAS[i] if i < MESAS.size() else SPIRES[i - MESAS.size()]
			var q := Vector2(x - p.x, z - p.y).length()
			if q < p.z + 6.0:
				h = lerpf(h, p.w, 1.0 - smoothstep(p.z - 0.5, p.z + 2.4, q + ns * 5.0))
		for rp: Array in RAMPS:
			var a := Vector2(rp[0].x, rp[0].z)
			var ab := Vector2(rp[1].x, rp[1].z) - a
			var t := clampf((Vector2(x, z) - a).dot(ab) / ab.length_squared(), 0.0, 1.0)
			var q := (Vector2(x, z) - a - ab * t).length()
			h = lerpf(h, lerpf(rp[0].y, rp[1].y, t), 1.0 - smoothstep(rp[2], rp[2] + 2.5, q))
	if not east:  # cidade velha: pe da montanha, bairro alto e castelo
		h = maxf(h, OldTown.slope(x, z))
		var lv := OldTown.level(x, z)
		h = lerpf(h, lv.x, lv.y)
	# --- barranco e encosta em volta de tudo
	var keep := smoothstep(0.0, 12.0, dr)
	h += smoothstep(0.5, 6.0, d) * (7.0 + ns * 2.0) * keep
	if d > 6.0:
		var far := d - 6.0
		h += (minf(far, 170.0) * (0.2 + ns * 0.16) + smoothstep(120.0, 330.0, d) * 34.0 + noise.get_noise_2d(x * 4.0, z * 4.0) * minf(far * 0.08, 2.5)) * keep
	return Vector2(h, d)


func _ground_color(x: float, z: float, h: float, d: float) -> Color:
	var dry := clampf(noise.get_noise_2d(x * 2.3 + 90.0, z * 2.3) * 0.9 + 0.4, 0.0, 1.0)
	var dirt := 0.0
	if d < 20.0:
		dirt = 1.0 - smoothstep(1.6, 3.4, _path_dist(x, z) + noise.get_noise_2d(x * 6.0, z * 6.0) * 1.2)
	var grav := 1.0 - smoothstep(0.7, 1.6, h)
	var plaza := OldTown.paved(x, z)
	return Color(dirt, maxf(maxf(grav, plaza), smoothstep(70.0, 150.0, d) * 0.7), dry, 0.0 if plaza > 0.0 else 1.0)


func _has_hole(i: int, j: int) -> bool:
	var p := Vector2(ox + (i + 0.5) * CELL, oz + (j + 0.5) * CELL)
	for h: Array in hatches:
		if p.distance_to(Vector2(h[3].x, h[3].z)) < 4.2:
			return true
	for m: Array in mouths:
		var c: Vector3 = m[0] + m[1] * m[2] * 0.5
		if p.distance_to(Vector2(c.x, c.z)) < m[2] * 0.5 + 3.0:
			return true
	return false


func _open_at(p: Vector3) -> bool:
	for h: Array in hatches:
		if h[0] == null:
			if Vector2(p.x - h[3].x, p.z - h[3].z).length() < h[1] + 0.1:
				return true
			continue
		var q: Vector3 = h[0] * p
		if absf(q.x) < h[1] and absf(q.z) < h[2]:
			return true
	for m: Array in mouths:
		var q: Vector3 = p - m[0]
		var along: float = q.dot(m[1])
		if along > 0.0 and along < m[2] and absf(q.dot((m[1] as Vector3).cross(Vector3.UP))) < m[3] and p.y > m[4] and p.y < m[5]:
			return true
	return false


# ------------------------------------------------------------------ ceu, agua e montanhas

## Etapa 1: luz de estudio, so para ler as formas.
func _environment() -> void:
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color(0.66, 0.71, 0.8)
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color(0.7, 0.76, 0.9) if STAGE == 1 else Color(0.95, 0.94, 0.95)
	e.ambient_light_energy = 0.42 if STAGE == 1 else 0.6
	e.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	e.fog_enabled = STAGE == 1 or STAGE >= 6
	e.fog_light_color = Color(0.5, 0.56, 0.68)
	e.fog_density = 0.0016
	e.fog_sky_affect = 0.0
	if STAGE >= 4:  # ceu so para os reflexos; o que se ve entra na etapa da luz
		var pm := ProceduralSkyMaterial.new()
		pm.sky_top_color = Color(0.36, 0.47, 0.66)
		pm.sky_horizon_color = Color(0.76, 0.76, 0.76)
		pm.ground_horizon_color = Color(0.4, 0.38, 0.33)
		pm.ground_bottom_color = Color(0.16, 0.16, 0.12)
		pm.sun_angle_max = 0.0
		var sky := Sky.new()
		sky.sky_material = pm
		sky.radiance_size = Sky.RADIANCE_SIZE_128
		e.sky = sky
		e.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	var we := WorldEnvironment.new()
	we.environment = e
	add_child(we)
	var sun := DirectionalLight3D.new()
	sun.basis = Basis.looking_at(Vector3(0.62, -0.62, 0.35), Vector3.UP)
	sun.light_energy = 0.95
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun.directional_shadow_max_distance = 90.0
	add_child(sun)


## Imagem vista de cima (50 cm por ponto) com a altura do chao e dos tetos:
## os materiais sabem por ela o que esta coberto e nao reflete o ceu.
func _cover() -> void:
	const SUB := 4
	var flat := PackedFloat32Array()
	for row: PackedFloat32Array in rows:
		flat.append_array(row)
	var img := Image.create_from_data(gnx + 1, gnz + 1, false, Image.FORMAT_RF, flat.to_byte_array())
	img.resize((gnx + 1) * SUB, (gnz + 1) * SUB, Image.INTERPOLATE_BILINEAR)
	var px := CELL / SUB
	var o := Vector2(ox, oz) - Vector2.ONE * CELL * 0.5
	for id: String in rooms:
		var rm: Dictionary = rooms[id]
		var half: Vector2 = rm["half"]
		var c: Vector3 = (rm["at"] as Transform3D).origin
		var top: float = c.y + rm["h"]
		var reach := half.length()
		for j in range(maxi(0, int((c.z - reach - o.y) / px)), mini(img.get_height(), int((c.z + reach - o.y) / px) + 1)):
			for i in range(maxi(0, int((c.x - reach - o.x) / px)), mini(img.get_width(), int((c.x + reach - o.x) / px) + 1)):
				var q: Vector3 = (rm["inv"] as Transform3D) * Vector3(o.x + (i + 0.5) * px, c.y, o.y + (j + 0.5) * px)
				if absf(q.x) < half.x and absf(q.z) < half.y and img.get_pixel(i, j).r < top:
					img.set_pixel(i, j, Color(top, 0, 0))
	img.convert(Image.FORMAT_RH)
	var tex := ImageTexture.create_from_image(img)
	for m: ShaderMaterial in [MapMaterials.build(), MapMaterials.terrain(), MapMaterials.rocks()]:
		m.set_shader_parameter("cover", tex)
		m.set_shader_parameter("cover_area", Vector4(o.x, o.y, 1.0 / (img.get_width() * px), 1.0 / (img.get_height() * px)))
		m.set_shader_parameter("damp_y", VIL - 0.4)


## Serra nevada ao norte e morros de pedra dos lados.
func _mountains() -> void:
	for wall in [[Vector2(-520, 760), Vector2(560, 800), 15, 120.0, 130.0], [Vector2(-420, -80), Vector2(-430, 640), 10, 80.0, 90.0],
			[Vector2(440, -80), Vector2(470, 640), 10, 60.0, 80.0], [Vector2(-300, -380), Vector2(340, -390), 9, 60.0, 60.0]]:
		var k := MeshKit.new()
		for i in int(wall[2]):
			var q: Vector2 = (wall[0] as Vector2).lerp(wall[1], float(i) / (wall[2] - 1)) + Vector2(rng.randf_range(-22, 22), rng.randf_range(-30, 30))
			var h: float = wall[3] + wall[4] * pow(absf(sin(i * 1.13 + wall[0].x)), 1.4) + rng.randf_range(-12, 12)
			_peak(k, q.x, q.y, h * rng.randf_range(0.95, 1.2), h)
			for s in 2:  # ombros: cristas mais baixas coladas no pico
				var o := Vector2.from_angle(rng.randf() * TAU) * h * 0.62
				_peak(k, q.x + o.x, q.y + o.y, h * rng.randf_range(0.6, 0.8), h * rng.randf_range(0.5, 0.74))
		_add_far(k)


## A montanha em cujo pe fica a cidade: tres cumes encostados no castelo, com
## malha propria (6 m) porque se ve de perto. [x, z, raio, altura do cume]
const CREST := [Vector4(-268, 196, 112, 176), Vector4(-240, 122, 88, 108), Vector4(-256, 290, 100, 126)]

func _massif_y(x: float, z: float) -> float:
	var best := -40.0
	var fold := absf(noise.get_noise_2d(x * 1.1 + 700.0, z * 1.5))
	for c: Vector4 in CREST:
		var q := 1.0 - Vector2(x - c.x, z - c.y).length() / c.z
		var top := 14.0 + c.w * (signf(q) * pow(absf(q), 1.12))
		best = maxf(best, top + (18.0 - fold * 78.0) * smoothstep(0.0, 0.35, q))
	best += noise.get_noise_2d(x * 6.0, z * 6.0) * 7.0 * smoothstep(14.0, 40.0, best)
	return lerpf(best, snappedf(best, 13.0), 0.5)  # paredes e patamares


func _massif() -> void:
	const STEP := 6.0
	const NX := 37
	const NZ := 54
	var k := MeshKit.new()
	k.tile = 34.0
	var pts := PackedVector3Array()
	for j in NZ + 1:
		for i in NX + 1:
			var x := -154.0 - i * STEP + noise.get_noise_2d(i * 40.0, j * 40.0) * 3.0
			var z := 36.0 + j * STEP + noise.get_noise_2d(i * 40.0 + 500.0, j * 40.0) * 3.0
			pts.append(Vector3(x, _massif_y(x, z), z))
	for j in NZ:
		for i in NX:
			var a := pts[j * (NX + 1) + i]
			var b := pts[j * (NX + 1) + i + 1]
			var d := pts[(j + 1) * (NX + 1) + i + 1]
			var e := pts[(j + 1) * (NX + 1) + i]
			if maxf(maxf(a.y, b.y), maxf(d.y, e.y)) < 6.0:
				continue
			var y := (a.y + d.y) / 2
			var flat := (d - a).cross(e - b).normalized()
			var snow := y > 128.0 + noise.get_noise_2d(a.x * 3.0, a.z * 3.0) * 34.0 and absf(flat.y) > 0.4
			k.quad(a, b, d, e, Vector3.UP, Color(0.86, 0.88, 0.94, 1.0) if snow else Color(0.52, 0.49, 0.48, 0.2))
	_add_far(k)


## Pico piramidal com cristas; neve da metade para cima.
func _peak(k: MeshKit, x: float, z: float, r: float, h: float) -> void:
	k.tile = 60.0
	var sides := 20
	var levels := 9
	var base := sample(x, z).x - 20.0
	var ridge := PackedFloat32Array()
	for i in sides:
		ridge.append((1.3 if i % 4 == 0 else 0.74 if i % 4 == 2 else 1.0) * rng.randf_range(0.88, 1.12))
	var pts: Array = []
	var lean := Vector2(rng.randf_range(-0.16, 0.16), rng.randf_range(-0.16, 0.16)) * r
	for l in levels + 1:
		var f := float(l) / levels
		var ring := PackedVector3Array()
		for i in sides:
			var a := TAU * i / sides
			var rr := r * pow(1.0 - f, 1.3) * lerpf(1.0, ridge[i], smoothstep(0.0, 0.3, f)) * rng.randf_range(0.92, 1.08)
			ring.append(Vector3(x + sin(a) * rr + lean.x * f, base + (h + 20.0) * f + rng.randf_range(-0.02, 0.02) * h, z + cos(a) * rr + lean.y * f))
		pts.append(ring)
	for l in levels:
		for i in sides:
			var i1 := (i + 1) % sides
			var snow := l > 5 + (i * 7) % 3 - 1
			var col := Color(0.86, 0.88, 0.94, 1.0) if snow else Color(0.5, 0.47, 0.48, 0.2)
			k.quad(pts[l][i], pts[l][i1], pts[l + 1][i1], pts[l + 1][i], (pts[l][i] + pts[l][i1]) * 0.5 - Vector3(x, base - r * 0.3, z), col)


## Faixa de agua que segue o rio; o vermelho da cor guarda a fundura.
func _water() -> void:
	var kit := RockKit.new()
	const ACROSS := 16
	var zs := PackedFloat32Array()
	for i in 22:
		zs.append(-460.0 + i * 20.0)
	for i in 103:
		zs.append(-40.0 + i * 4.0)
	for i in 18:
		zs.append(390.0 + i * 20.0)
	for z in zs:
		var rv := river(z)
		for i in ACROSS + 1:
			var x := rv.x + (float(i) / ACROSS * 2.0 - 1.0) * (rv.y + 7.0)
			var deep := maxf(-(ground(x, z) if z > oz and z < oz + gnz * CELL and x > ox and x < -ox else sample(x, z).x), 0.0)
			kit.v.append(Vector3(x, 0, z))
			kit.n.append(Vector3.UP)
			kit.c.append(Color(deep / 10.0, 0, 0))
	for j in zs.size() - 1:
		for i in ACROSS:
			var a := j * (ACROSS + 1) + i
			kit.ix.append_array([a, a + 1, a + ACROSS + 1, a + 1, a + ACROSS + 2, a + ACROSS + 1])
	var m := kit.mesh()
	var mat: Material
	if STAGE == 1:  # vidro cinza, para ver o fundo e o navio
		var s := StandardMaterial3D.new()
		s.albedo_color = Color(0.3, 0.36, 0.46, 0.42)
		s.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		s.roughness = 0.35
		mat = s
	else:
		mat = MapMaterials.river()
	m.surface_set_material(0, mat)
	var mi := MeshInstance3D.new()
	mi.mesh = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	# o rio sai do mapa: ate haver correnteza, uma parede invisivel segura
	for w: Array in [[Vector3(20, 5, -22), Vector3(130, 60, 2)], [Vector3(30, 5, 366), Vector3(90, 60, 2)], [Vector3(35, 5, 257), Vector3(28, 60, 2)]]:
		_solid(Transform3D.IDENTITY, w[1], w[0])


# ------------------------------------------------------------------ pedras

func _stones() -> void:
	var kits := {}
	# [x, z, tamanho, giro, altura do topo acima do chao]
	var list: Array = [
		# escadaria natural ate o alto do morro da gruta (degraus de 1,6 a 2,8 m)
		[-106.0, 84.0, Vector3(6, 3.4, 5.4), 0.2, 1.6], [-110.5, 88.5, Vector3(6, 6, 6), -0.15, 3.6], [-115.5, 87.0, Vector3(6, 9, 7), 0.3, 6.0],
		[-120.0, 91.0, Vector3(7, 12, 6), 0.1, 8.6], [-124.5, 87.5, Vector3(7, 14, 7), -0.2, 11.4],
		# molduras das duas bocas da gruta
		[-117.0, 67.0, Vector3(5, 7, 3.6), 0.15, 4.6], [-117.0, 75.0, Vector3(5, 7, 3.6), -0.2, 5.0],
		[-118.0, 97.2, Vector3(5, 7, 3.4), 0.1, 4.4], [-118.0, 104.8, Vector3(5, 7, 3.6), -0.1, 4.7],
		# portal de pedra sobre a trilha
		[-73.2, 103.4, Vector3(3.2, 6, 3.4), 0.4, 4.2], [-63.0, 107.0, Vector3(3.4, 6, 3.4), 0.1, 4.0],
		# blocos grandes que se escalam, em volta da trilha
		[-84.0, 22.0, Vector3(7, 5, 6), 0.4, 2.2], [-90.0, 27.0, Vector3(8, 8, 7), 0.1, 4.6], [-97.0, 23.0, Vector3(9, 11, 8), -0.3, 7.2],
		[-76.0, 44.0, Vector3(5, 4, 5), 0.7, 1.7], [-99.0, 48.0, Vector3(9, 9, 7), 0.3, 5.0], [-106.0, 54.0, Vector3(8, 12, 8), -0.1, 8.0],
		[-52.0, 26.0, Vector3(6, 5, 7), 0.5, 2.4], [-47.0, 33.0, Vector3(7, 8, 6), 0.0, 4.2], [-54.0, 62.0, Vector3(8, 7, 7), 0.6, 3.6], [-47.0, 68.0, Vector3(7, 10, 7), 0.2, 6.0],
		[-90.0, 86.0, Vector3(7, 6, 6), 0.3, 3.0], [-94.0, 93.0, Vector3(8, 9, 7), -0.4, 5.4], [-90.0, 112.0, Vector3(9, 8, 8), 0.2, 4.4], [-97.0, 119.0, Vector3(8, 11, 8), 0.5, 7.4],
		[-52.0, 120.0, Vector3(8, 7, 7), 0.1, 4.0], [-47.0, 127.0, Vector3(6, 5, 6), 0.8, 2.2], [-88.0, 134.0, Vector3(8, 7, 7), -0.2, 3.8],
		# fecham as saidas pela beira do rio
		[-24.0, -13.0, Vector3(12, 14, 9), 0.2, 9.0], [-34.0, -16.0, Vector3(11, 14, 9), -0.3, 9.0], [62.0, -14.0, Vector3(12, 13, 9), 0.1, 8.0], [72.0, -17.0, Vector3(11, 12, 9), 0.4, 8.0],
		[8.0, 349.0, Vector3(9, 12, 8), 0.2, 8.0], [-2.0, 352.0, Vector3(10, 13, 9), -0.2, 9.0], [54.0, 366.0, Vector3(12, 12, 8), 0.0, 8.0], [64.0, 367.0, Vector3(10, 12, 8), 0.3, 8.0],
		# pontas do muro do cais
		[-21.0, 163.0, Vector3(6, 7, 6), 0.3, 4.4], [-20.0, 218.0, Vector3(6, 7, 6), -0.3, 4.0],
	]
	for b: Array in list:
		_block3(kits, b[0], b[1], b[2], b[3], b[4])
	_cliffs(kits)
	# vergas das bocas da gruta: so por cima, sem tapar a passagem
	_slab3(kits, Vector3(-118.3, 17.6, 71.0), Vector3(4.4, 2.6, 9.0), Basis(Vector3.UP, 0.06))
	_slab3(kits, Vector3(-119.2, 17.4, 101.0), Vector3(4.4, 2.4, 8.4), Basis(Vector3.UP, -0.05))
	# laje inclinada do portal e a pedra equilibrada, marco do mapa
	_slab3(kits, Vector3(-68.0, ground(-68, 105) + 4.95, 105.2), Vector3(14.5, 1.7, 4.4), Basis(Vector3.UP, -0.33) * Basis(Vector3.BACK, -0.05))
	var top := ground(-133, 84)
	_slab3(kits, Vector3(-133, top + 1.6, 84), Vector3(4.2, 5.4, 4.0), Basis(Vector3.UP, 0.4))
	_slab3(kits, Vector3(-132.6, top + 6.4, 84), Vector3(9.4, 5.2, 7.6), Basis(Vector3.UP, 0.7) * Basis(Vector3.BACK, 0.12), false)
	# o resto do mar de pedras: sorteado, sem tapar trilha, casa ou vista
	var placed: Array = list.map(func(b): return Vector3(b[0], b[1], maxf(b[2].x, b[2].z) * 0.6))
	var tries := 0
	var n := 0
	while n < 95 and tries < 2600:
		tries += 1
		var x := rng.randf_range(-130, -26)
		var z := rng.randf_range(-12, 150)
		var s := lerpf(1.6, 7.5, pow(rng.randf(), 2.0))
		if _path_dist(x, z) < 2.6 + s * 0.62 or _wet(x, z) < 1.0 or walk_dist(x, z) > 3.0 or Vector2(x + 70, z - 4).length() < 9.0 + s:
			continue
		if x > -62 and z < 24 and s > 2.6:
			continue  # deixa ver o rio e o navio logo na saida
		if Vector2(x + 72, z - 148).length() < 9.0 + s or (x < -100 and absf(z - 71) < 6.0 + s) or (x < -108 and absf(z - 101) < 5.0 + s):
			continue
		if placed.any(func(q): return Vector2(q.x - x, q.y - z).length() < q.z + s * 0.45):
			continue
		placed.append(Vector3(x, z, s * 0.5))
		n += 1
		_block3(kits, x, z, Vector3(s * rng.randf_range(0.8, 1.3), s * rng.randf_range(0.9, 1.4), s), rng.randf() * TAU, s * rng.randf_range(0.4, 0.75))
	for t in 26:  # afloramentos no pasto e ilhas de pedra no raso
		var x := rng.randf_range(62, 134)
		var z := rng.randf_range(0, 356)
		var s := rng.randf_range(1.4, 4.0)
		if _path_dist(x, z) > 4.0 + s and _wet(x, z) > 2.0 and Vector2(x - 98, z - 208).length() > 30.0:
			_block3(kits, x, z, Vector3(s * 1.3, s, s), rng.randf() * TAU, s * 0.45)
	for key in kits:
		var mi := MeshInstance3D.new()
		mi.mesh = kits[key].mesh()
		add_child(mi)


## Paredoes dos penhascos: blocos altos encostados nos platos, em degraus,
## fora do caminho das pontes e das rampas.
func _cliffs(kits: Dictionary) -> void:
	for i in MESAS.size() + SPIRES.size():
		var m: Vector4 = MESAS[i] if i < MESAS.size() else SPIRES[i - MESAS.size()]
		var n := maxi(6, roundi(m.z * 0.95))
		for j in n:
			var a := TAU * (j + rng.randf_range(-0.2, 0.2)) / n
			var out := Vector2(sin(a), cos(a))
			var clear := true
			var drop := [0.5, 2.4, 1.2, 4.4, 0.8, 3.2][(j + i) % 6] as float
			var p := Vector2(m.x, m.y) + out * (m.z + 0.6 + drop * 0.35)
			clear = _rope_dist(p) > 5.4
			for rp: Array in RAMPS:
				var c := Geometry2D.get_closest_point_to_segment(p, Vector2(rp[0].x, rp[0].z), Vector2(rp[1].x, rp[1].z))
				clear = clear and c.distance_to(p) > 6.5
			if not clear or (_path_dist(p.x, p.y) < 4.6 and i != 0) or (i == 0 and p.y < 262.0 and _path_dist(p.x, p.y) < 4.6):
				continue
			var tall: float = m.w - drop - 8.0
			_slab3(kits, Vector3(p.x, m.w - drop - tall / 2, p.y), Vector3(rng.randf_range(5.0, 7.5), tall, rng.randf_range(4.0, 5.5)), Basis(Vector3.UP, a + rng.randf_range(-0.25, 0.25)))
			if drop > 1.0:  # bloco mais baixo na frente: apoio para subir
				var q := p + out.rotated(rng.randf_range(-0.4, 0.4)) * 4.2
				if _path_dist(q.x, q.y) > 4.2 and _rope_dist(q) > 4.4:
					_block3(kits, q.x, q.y, Vector3(rng.randf_range(3, 4.5), 6, rng.randf_range(3, 4)), a, rng.randf_range(1.6, 4.0))
	# muro natural entre o vilarejo e os penhascos, aberto na rampa
	for x: float in [-128.0, -119.0, -110.0, -86.0, -77.0, -68.0, -59.0, -50.0, -41.0, -32.0, -23.0, -14.0, -5.0]:
		_block3(kits, x, 247.6 + rng.randf_range(-1.0, 0.6), Vector3(9, 9, rng.randf_range(4, 5.5)), rng.randf_range(-0.3, 0.3), rng.randf_range(1.0, 3.4))
	# arco natural sobre o desfiladeiro
	for s: float in [-1.0, 1.0]:
		_block3(kits, -77.0 + s * 7.0, 309.0 + s * 1.5, Vector3(4.5, 12, 5), 0.3 * s, 7.5)
	_slab3(kits, Vector3(-77, ground(-77, 309) + 8.6, 309), Vector3(20, 2.6, 5), Basis(Vector3.UP, -0.2) * Basis(Vector3.BACK, 0.06))


## Distancia ate a ponte de corda mais perto (no plano).
func _rope_dist(p: Vector2) -> float:
	var d := INF
	for l: Array in ROPES:
		var a: Vector4 = MESAS[l[0]]
		var b: Vector4 = MESAS[l[1]]
		d = minf(d, Geometry2D.get_closest_point_to_segment(p, Vector2(a.x, a.y), Vector2(b.x, b.y)).distance_to(p))
	return d


## Onde o plato acaba nesta direcao: ali a ponte se apoia.
func _rim(m: Vector4, u: Vector2) -> Vector3:
	var r := m.z - 4.0
	while r < m.z + 6.0 and ground(m.x + u.x * (r + 0.25), m.y + u.y * (r + 0.25)) > m.w - 0.25:
		r += 0.25
	r -= 0.7
	var c := Vector2(m.x, m.y) + u * r
	return Vector3(c.x, maxf(ground(c.x, c.y), m.w - 0.2) + 0.09, c.y)


## Ponte de corda entre dois platos.
func _rope_bridge(a: Vector4, b: Vector4) -> void:
	var u := Vector2(b.x - a.x, b.y - a.y).normalized()
	var p := _rim(a, u)
	var q := _rim(b, -u)
	var side := Vector3(-u.y, 0, u.x)
	var flat := Vector2(q.x - p.x, q.z - p.z).length()
	var at := func(t: float) -> Vector3:
		var c := p.lerp(q, t)
		c.y = lerpf(p.y, q.y, smoothstep(0.0, 1.0, t)) - pow(sin(PI * t), 2.0) * flat * 0.05
		if t < 0.25 or t > 0.75:  # perto da borda as tabuas passam por cima da pedra
			for w in 3:
				var e := c + side * (w - 1.0)
				c.y = maxf(c.y, ground(e.x, e.z) + 0.05)
		return c
	var k := MeshKit.new()
	var yaw := atan2(u.x, u.y)
	var n := int(flat / 0.42)
	for i in n:
		var t := (i + 0.5) / n
		if i % 9 == 5 and i > 6 and i < n - 6:
			continue  # tabua que caiu
		var c: Vector3 = at.call(t)
		var d: Vector3 = at.call(minf(t + 0.02, 1.0)) - at.call(maxf(t - 0.02, 0.0))
		k.xf = Transform3D(Basis.looking_at(d, Vector3.UP) * Basis(Vector3.BACK, rng.randf_range(-0.04, 0.04)), c)
		k.box(Vector3(1.9 + rng.randf_range(-0.12, 0.12), 0.07, 0.34), Vector3(0, -0.03, 0), WOOD_OLD.darkened(rng.randf_range(0, 0.25)))
	k.xf = Transform3D.IDENTITY
	var m := maxi(6, int(flat / 1.6))
	var walk := PackedVector3Array()
	var deck_body := StaticBody3D.new()
	add_child(deck_body)
	for i in m:
		var a3: Vector3 = at.call(float(i) / m)
		var b3: Vector3 = at.call(float(i + 1) / m)
		var bs := Basis.looking_at(b3 - a3, Vector3.UP)
		var l := a3.distance_to(b3) + 0.08
		var mid := Transform3D(bs, (a3 + b3) / 2)
		k.xf = mid
		for s: float in [-1.0, 1.0]:
			for y: float in [-0.08, 0.55, 1.05]:
				k.box(Vector3(0.05, 0.05, l), Vector3(s * 0.98, y, 0), HAY.darkened(0.25))
			k.box(Vector3(0.035, 1.1, 0.035), Vector3(s * 0.98, 0.5, 0), HAY.darkened(0.3))
	# piso e cordas numa superficie so, sem degrau entre os trechos
	var fine := int(flat / 0.5)
	for i in fine:
		var a3: Vector3 = at.call(float(i) / fine)
		var b3: Vector3 = at.call(float(i + 1) / fine)
		if i == 0:
			a3 -= Vector3(u.x, 0.25, u.y) * 0.6
		if i == fine - 1:
			b3 += Vector3(u.x, -0.25, u.y) * 0.6
		for w: Array in [[-side, side, 0.0, 0.0], [-side * 1.02, -side * 1.02, -0.2, 1.1], [side * 1.02, side * 1.02, -0.2, 1.1]]:
			var c0: Vector3 = w[0] + Vector3.UP * w[2]
			var c1: Vector3 = w[1] + Vector3.UP * w[3]
			walk.append_array([a3 + c0, a3 + c1, b3 + c1, a3 + c0, b3 + c1, b3 + c0])
	Underground._collide(deck_body, walk)
	k.xf = Transform3D.IDENTITY
	for e: Vector3 in [p, q]:
		for s: float in [-1.0, 1.0]:
			k.cone(0.16, 0.13, 2.4, e + side * s * 1.05 - Vector3.UP * 0.9, WOOD, 7)
			_solid_round(e + side * s * 1.15, 0.16, 1.4)
	_place(k, 0, 0, yaw * 0.0, 0.0)


## Mirante no plato mais alto: circulo de pedras em pe e um bau.
func _lookout() -> void:
	var c: Vector4 = MESAS[5]
	var k := MeshKit.new()
	for i in 9:
		var a := TAU * i / 9 + 0.35
		var h: float = [2.6, 1.1, 2.9, 2.2, 0.7, 2.7, 1.9, 2.5, 1.4][i]
		var p := Vector3(c.x + sin(a) * 6.6, c.w, c.y + cos(a) * 6.6)
		k.box(Vector3(1.0, h + 0.6, 0.6), p + Vector3.UP * (h / 2 - 0.3), STONE.lightened(0.05), a, rng.randf_range(-0.1, 0.1))
		_solid(Transform3D(Basis(Vector3.UP, a), p), Vector3(1.0, h, 0.6), Vector3(0, h / 2, 0))
	k.cone(2.0, 1.9, 0.25, Vector3(c.x, c.w, c.y), STONE, 10)
	_solid_round(Vector3(c.x, c.w - 0.75, c.y), 1.9, 1.0)
	_place(k, 0, 0, 0.0, 0.0)
	loot_spots.append({"xf": Transform3D(Basis(Vector3.UP, 1.8), Vector3(c.x, c.w + 0.26, c.y)), "look": "bau", "gifts": {"shuriken_gigante": 2, "remedio": 1}, "room": ""})


func _kit(kits: Dictionary, x: float, z: float) -> RockKit:
	var key := Vector2i(floori(x / 40.0), floori(z / 40.0))
	if not kits.has(key):
		kits[key] = RockKit.new()
	return kits[key]


## Bloco apoiado no chao, com o topo `rise` metros acima dele.
func _block3(kits: Dictionary, x: float, z: float, size: Vector3, yaw: float, rise: float) -> void:
	size.y = maxf(size.y, rise + 1.6)
	_slab3(kits, Vector3(x, ground(x, z) + rise - size.y / 2, z), size, Basis(Vector3.UP, yaw))


func _slab3(kits: Dictionary, p: Vector3, size: Vector3, b: Basis, block := true) -> void:
	var xf := Transform3D(b, p)
	var tone := rng.randf_range(0.88, 1.12)
	var hull := _kit(kits, p.x, p.z).rock(xf, size, int(absf(p.x * 71.0 + p.z * 13.0)) + 3, Color(GREY.r * tone, GREY.g * tone, GREY.b * tone), 0.62, 8 if size.length() > 8.0 else 6, block)
	var cs := CollisionShape3D.new()
	var shape := ConvexPolygonShape3D.new()
	shape.points = hull
	cs.shape = shape
	cs.transform = xf
	solids.add_child(cs)
	if block:
		blocks.append([p.x, p.z, size, b, p.y + size.y / 2])


# ------------------------------------------------------------------ vilarejo

func _village() -> void:
	for h: Array in HOMES:
		var x := home_at(h)
		var m := Homes.make(self, x, h[0], Vector2(h[3], h[4]))
		m.home(h[5], h[6], h[7] != "")
		if h[7] != "":
			var opens: Array = {"taverna": [["z+", 1.4]], "pescador": [["z+", 1.4], ["z-", 1.4]]}.get(h[0], [])
			m.cellar("porao_" + h[0], Homes.DEEP - 0.3, opens)
			m.fill_cellar(h[7])
		m.fill()
		m.finish()
	_chapel()
	_forge()
	_quay()
	_market()
	town = OldTown.new()
	town.v = self
	town.build()
	var church := Sanctuary.new()
	church.v = self
	church.t = town
	church.build()
	var castle := Castle.new()
	castle.v = self
	castle.t = town
	castle.build()


## Igreja de pedra com a torre do sino aberta em cima e a cripta embaixo.
func _chapel() -> void:
	var at := Transform3D(Basis(Vector3.UP, PI), Vector3(CHURCH.x, VIL, CHURCH.y))
	var m := Homes.make(self, at, "igreja", NAVE)
	var k := m.k
	var hw := m.hw
	var hl := m.hl
	const H := 6.0
	var col := OldTown.SAND.lightened(0.08)
	for s: float in [-1.0, 1.0]:
		m.wall(Vector3(s * (hw - 0.15), 0, -hl + 0.3), Vector3(s * (hw - 0.15), 0, hl - 0.3), H, col)
		for i in 4:  # contrafortes
			m.part(Vector3(0.6, 4.4, 0.8), Vector3(s * (hw + 0.28), 2.0, lerpf(-hl + 0.8, hl - 0.8, i / 3.0)), col.darkened(0.08))
		for i in 3:
			var z := lerpf(-hl * 0.55, hl * 0.55, i / 2.0)
			k.box(Vector3(0.12, 2.6, 0.9), Vector3(s * (hw + 0.02), 3.4, z), Color(0.75, 0.5, 0.2, 0.9))
			m.pane(Vector3(s * (hw - 0.33), 3.4, z), Vector2(0.9, 2.6), true)
	m.wall(Vector3(-hw, 0, -hl + 0.15), Vector3(hw, 0, -hl + 0.15), H, col)
	m.wall(Vector3(-hw, 0, hl - 0.15), Vector3(hw, 0, hl - 0.15), H, col, hw, 2.0, 2.8)
	var hole := _crypt_hatch()
	m.slab(Rect2(-hw + 0.05, -hl + 0.05, hw * 2 - 0.1, hl * 2 - 0.1), hole, 0.03, 0.3, STONE.darkened(0.15))
	m.stairs(hole.get_center().x, hole.end.y, 0.0, hole.position.y, -Homes.DEEP, 1.1, STONE.darkened(0.2))
	m.rail(Vector3(hole.end.x + 0.05, 0, hole.position.y), Vector3(hole.end.x + 0.05, 0, hole.end.y - 0.9))
	m.rail(Vector3(hole.position.x, 0, hole.position.y - 0.05), Vector3(hole.end.x, 0, hole.position.y - 0.05))
	m.cellar("cripta", Homes.DEEP - 0.3, [["z+", 1.4]])
	m.fill_cellar("cripta")
	rooms["igreja"] = {"at": at, "inv": at.affine_inverse(), "half": Vector2(hw, hl), "h": H + 3.0, "stone": true, "door": at * Vector3(0, 0, hl)}
	doors.append([at * Vector3(0, 0, hl), at.basis * Vector3.BACK])
	m.door(0.0, hl, STONE, WOOD)
	k.gable(hw * 2 + 0.3, hl * 2, 4.4, Vector3(0, H, 0), Homes.TILE, col, 0.5)
	for s: float in [-1.0, 1.0]:
		k.tri(Vector3(-hw, H, s * (hl - 0.1)), Vector3(hw, H, s * (hl - 0.1)), Vector3(0, H + 4.3, s * (hl - 0.1)), Vector3(0, 0, -s), col.darkened(0.2))
		_solid(at * Transform3D(Basis(Vector3.BACK, -s * atan2(4.4, hw)), Vector3(s * (hw + 0.4) / 2, H + 2.1, 0)), Vector3(Vector2(hw, 4.4).length() + 0.5, 0.25, hl * 2 + 1), Vector3.ZERO)
	for i in 4:
		k.box(Vector3(hw * 2 - 0.4, 0.25, 0.25), Vector3(0, H, lerpf(-hl * 0.7, hl * 0.7, i / 3.0)), WOOD)
	m.pews(3, 3.9, 1.7, hw * 2)
	m.altar(-hl + 1.3, 1.6)
	m.rug(Vector3(0, 0, 0.6), Vector2(1.3, 9.0), Homes.RED)
	m.lantern(Vector3(0, H, 2.0), 2.0)
	m.lantern(Vector3(0, H, -2.5), 2.0)
	m.loot(Vector3(hw - 0.9, 0.05, -hl + 0.9), "bau", {"kunai_classica": 3})
	# torre: base oca (porta por fora), escada de mao por dentro, sino em cima
	var c := Vector3(-hw - 2.35, 0, hl - 2.5)
	const TW := 4.6
	const TH := 12.0
	for s: float in [-1.0, 1.0]:
		m.wall(c + Vector3(s * (TW / 2 - 0.15), 0, -TW / 2 + 0.3), c + Vector3(s * (TW / 2 - 0.15), 0, TW / 2 - 0.3), TH, col)
	m.wall(c + Vector3(-TW / 2, 0, -TW / 2 + 0.15), c + Vector3(TW / 2, 0, -TW / 2 + 0.15), TH, col)
	m.wall(c + Vector3(-TW / 2, 0, TW / 2 - 0.15), c + Vector3(TW / 2, 0, TW / 2 - 0.15), TH, col, TW / 2, 1.3, 2.3)
	m.slab(Rect2(c.x - TW / 2, c.z - TW / 2, TW, TW), Rect2(), 0.03, 0.3, STONE.darkened(0.2))
	m.slab(Rect2(c.x - TW / 2 - 0.2, c.z - TW / 2 - 0.2, TW + 0.4, TW + 0.4), Rect2(c.x - TW / 2 + 0.3, c.z - 0.6, 1.1, 1.2), TH, 0.3, STONE.darkened(0.1))
	for sx in [-1.0, 1.0]:
		k.box(Vector3(0.07, TH + 1.0, 0.07), c + Vector3(-TW / 2 + 0.42, (TH + 1.0) / 2, sx * 0.3), WOOD)
		for sz in [-1.0, 1.0]:
			m.part(Vector3(0.6, 3.0, 0.6), c + Vector3(sx * (TW / 2 - 0.25), TH + 1.5, sz * (TW / 2 - 0.25)), col)
	for i in 40:
		k.box(Vector3(0.05, 0.05, 0.6), c + Vector3(-TW / 2 + 0.42, 0.3 + i * 0.32, 0), WOOD.lightened(0.1))
	for s: float in [-1.0, 1.0]:
		m.rail(c + Vector3(s * (TW / 2 - 0.2), TH, -TW / 2 + 0.5), c + Vector3(s * (TW / 2 - 0.2), TH, TW / 2 - 0.5))
		m.rail(c + Vector3(-TW / 2 + 0.5, TH, s * (TW / 2 - 0.2)), c + Vector3(TW / 2 - 0.5, TH, s * (TW / 2 - 0.2)))
	k.box(Vector3(TW + 0.3, 0.3, TW + 0.3), c + Vector3(0, TH + 3.1, 0), WOOD)
	k.cone(TW * 0.86, 0.0, 4.6, c + Vector3(0, TH + 3.2, 0), Homes.TILE, 4, PI / 4)
	_solid(at, Vector3(TW, 1.0, TW), c + Vector3(0, TH + 3.8, 0))
	k.box(Vector3(TW - 0.6, 0.2, 0.2), c + Vector3(0, TH + 2.6, 0), WOOD)
	var bronze := Color(0.5, 0.36, 0.16)
	k.cone(0.55, 0.42, 0.25, c + Vector3(0, TH + 1.5, 0), bronze, 12)
	k.cone(0.42, 0.24, 0.6, c + Vector3(0, TH + 1.75, 0), bronze, 12)
	k.cone(0.24, 0.0, 0.2, c + Vector3(0, TH + 2.35, 0), bronze, 12)
	rooms["torre_sino"] = {"at": at * Transform3D(Basis.IDENTITY, c), "inv": (at * Transform3D(Basis.IDENTITY, c)).affine_inverse(), "half": Vector2(TW / 2, TW / 2), "h": TH - 0.5, "stone": true, "door": at * (c + Vector3(0, 0, TW / 2))}
	doors.append([at * (c + Vector3(0, 0, TW / 2)), at.basis * Vector3.BACK])
	m.finish()


## Forja: telheiro aberto com fornalha, fole e bigorna.
func _forge() -> void:
	var at := Transform3D(Basis(Vector3.UP, PI), Vector3(FORGE.x, VIL, FORGE.y))
	forge_at = at
	var m := Homes.make(self, at, "forja", Vector2(7.4, 6.4))
	var k := m.k
	m.slab(Rect2(-3.7, -3.2, 7.4, 6.4), Rect2(), 0.05, 0.8, STONE)
	m.wall(Vector3(-3.7, 0, -3.05), Vector3(3.7, 0, -3.05), 3.0, STONE)
	m.wall(Vector3(3.55, 0, -2.9), Vector3(3.55, 0, 0.4), 3.0, STONE)
	for x: float in [-3.5, 0.0, 3.5]:
		m.part(Vector3(0.24, 3.0, 0.24), Vector3(x, 1.5, 3.0), WOOD)
	m.part(Vector3(0.24, 3.0, 0.24), Vector3(-3.5, 1.5, 0), WOOD)
	k.gable(7.8, 6.8, 2.6, Vector3(0, 3.0, 0), Homes.TILE, WOOD_OLD, 0.7)
	for s: float in [-1.0, 1.0]:
		_solid(at * Transform3D(Basis(Vector3.BACK, -s * atan2(2.6, 3.9)), Vector3(s * 2.2, 4.2, 0)), Vector3(5.3, 0.25, 8.0), Vector3.ZERO)
	m.part(Vector3(2.2, 1.0, 1.4), Vector3(1.4, 0.5, -2.1), STONE.darkened(0.1))
	k.box(Vector3(1.4, 0.14, 0.8), Vector3(1.4, 1.02, -2.0), Color(1.0, 0.34, 0.07, 0.9))
	k.cone(1.1, 0.45, 1.8, Vector3(1.4, 1.9, -2.2), STONE.darkened(0.15), 4, PI / 4)
	k.box(Vector3(0.8, 3.4, 0.8), Vector3(1.4, 5.2, -2.3), STONE)
	candles.append([at * Vector3(1.4, 1.15, -1.9), 0.95])
	smokes.append(at * Vector3(1.4, 7.0, -2.3))
	k.box(Vector3(0.5, 0.6, 0.5), Vector3(-0.7, 0.3, -0.4), WOOD)
	k.box(Vector3(0.34, 0.3, 0.8), Vector3(-0.7, 0.75, -0.4), Interiors.IRON.lightened(0.12))
	k.box(Vector3(0.12, 0.12, 0.4), Vector3(-0.7, 0.84, 0.1), Interiors.IRON.lightened(0.12))
	_solid(at, Vector3(0.6, 0.95, 0.9), Vector3(-0.7, 0.47, -0.4))
	m.table(Vector3(-2.6, 0, -2.2), Vector2(1.6, 0.8))
	for i in 6:
		k.box(Vector3(0.05, 0.9, 0.04), Vector3(-3.0 + i * 0.35, 2.0, -2.86), Color(0.45, 0.46, 0.5, 0.98))
	m.barrel(Vector3(2.9, 0, 1.2))
	m.finish()


## Muro do cais, escada, pier em T, barco e a boca da passagem.
func _quay() -> void:
	var k := MeshKit.new()
	var col := OldTown.SAND.darkened(0.1)
	var hole_z: float = under.tubes[4]["pts"][0].z
	var low := VIL - Homes.DEEP
	for w: Array in [[164.0, hole_z - 1.05], [hole_z + 1.05, 185.0], [189.0, 217.0]]:
		var l: float = w[1] - w[0]
		var mid := Vector3(QUAY_X, 0, (w[0] + w[1]) / 2)
		k.box(Vector3(2.4, VIL + 2.05, l), mid + Vector3(0, (VIL - 1.95) / 2, 0), col)
		_solid(Transform3D.IDENTITY, Vector3(2.4, VIL + 2.05, l), mid + Vector3(0, (VIL - 1.95) / 2, 0))
	# verga em cima da boca
	k.box(Vector3(2.4, VIL - low - 2.2, 2.2), Vector3(QUAY_X, (VIL + low + 2.3) / 2, hole_z), col)
	_solid(Transform3D.IDENTITY, Vector3(2.4, VIL - low - 2.3, 2.2), Vector3(QUAY_X, (VIL + low + 2.3) / 2, hole_z))
	for i in 7:  # arco aparente
		var a := PI * (i + 0.5) / 7
		k.box(Vector3(0.35, 0.5, 0.5), Vector3(QUAY_X + 1.22, low + 1.3 + sin(a) * 1.2, hole_z + cos(a) * 1.25), col.lightened(0.12))
	for w: Array in [[164.0, 185.0], [189.0, 217.0]]:  # parapeito
		var l: float = w[1] - w[0]
		k.box(Vector3(0.5, 0.8, l), Vector3(QUAY_X + 0.9, VIL + 0.45, (w[0] + w[1]) / 2), col.lightened(0.05))
		k.box(Vector3(0.62, 0.12, l), Vector3(QUAY_X + 0.9, VIL + 0.88, (w[0] + w[1]) / 2), col.lightened(0.12))
		_solid(Transform3D.IDENTITY, Vector3(0.5, 0.9, l), Vector3(QUAY_X + 0.9, VIL + 0.45, (w[0] + w[1]) / 2))
	# escada de pedra ate o pier
	const DECK := 1.7
	var m := Homes.make(self, Transform3D(Basis(Vector3.UP, PI / 2), Vector3(0, 0, 187)), "cais", Vector2(4, 4))
	for i in 12:
		var t := (i + 0.5) / 12
		var y := lerpf(VIL, DECK, t) + 0.1
		k.box(Vector3(0.52, y + 1.0, 4.0), Vector3(lerpf(QUAY_X - 1.4, QUAY_X + 4.2, t), y / 2 - 0.5, 187), col.lightened(0.06))
	var a3 := Vector3(QUAY_X - 1.6, VIL + 0.02, 187)
	var b3 := Vector3(QUAY_X + 4.3, DECK, 187)
	var bs := Basis.looking_at(b3 - a3, Vector3.UP)
	_solid(Transform3D(bs, (a3 + b3) / 2), Vector3(4.0, 0.3, a3.distance_to(b3) + 0.1), Vector3(0, -0.13, 0))
	# pier
	for part: Array in [[Vector2(QUAY_X + 4.1, 4.0), Vector2(185, 189)], [Vector2(4.0, 10.0), Vector2(176, 198)]]:
		var x0: float = part[0].x
		var x1: float = part[0].y
		var z0: float = part[1].x
		var z1: float = part[1].y
		var along := x1 - x0 > z1 - z0
		var l := maxf(x1 - x0, z1 - z0)
		for i in int(l / 0.42):
			var u := 0.2 + i * 0.42
			k.box(Vector3(0.38, 0.1, z1 - z0) if along else Vector3(x1 - x0, 0.1, 0.38), Vector3(x0 + u if along else (x0 + x1) / 2, DECK - 0.05, (z0 + z1) / 2 if along else z0 + u), WOOD_OLD.darkened(rng.randf_range(0, 0.2)))
		_solid(Transform3D.IDENTITY, Vector3(x1 - x0, 0.2, z1 - z0), Vector3((x0 + x1) / 2, DECK - 0.1, (z0 + z1) / 2))
		var np := int(l / 4.2) + 1
		for i in np:
			for s: float in [0.0, 1.0]:
				var q := Vector2(lerpf(x0 + 0.2, x1 - 0.2, float(i) / (np - 1)), lerpf(z0 + 0.1, z1 - 0.1, s)) if along else Vector2(lerpf(x0 + 0.1, x1 - 0.1, s), lerpf(z0 + 0.2, z1 - 0.2, float(i) / (np - 1)))
				var bed := minf(ground(q.x, q.y), 0.0) - 0.6
				var top := DECK + (0.9 if (i + int(s)) % 2 == 0 else 0.15)
				k.cone(0.17, 0.14, top - bed, Vector3(q.x, bed, q.y), WOOD.darkened(0.1), 7)
				if top > DECK + 0.5:
					_solid_round(Vector3(q.x, DECK, q.y), 0.17, 0.9)
	# redes penduradas, caixas e barris no pier
	for z: float in [178.0, 181.5]:
		for i in 9:
			var t := i / 8.0
			k.box(Vector3(0.03, 1.5 - 0.7 * sin(t * PI), 0.03), Vector3(3.95, DECK - 0.7, z + t * 3.0), Color(0.5, 0.45, 0.33))
	m.k = k
	m.at = Transform3D.IDENTITY
	for p in [Vector3(8.8, DECK, 177.4), Vector3(8.7, DECK, 196.8)]:
		m.crate(p, 0.8)
		m.barrel(p + Vector3(-1.1, 0, 0.3))
	m.sacks(Vector3(5.0, DECK, 196.6), 3)
	for p: Array in [[Vector3(-1.5, 0.0, 192.6), 0.35, 0.0], [Vector3(-14.5, 0.95, 199), 1.2, 0.28]]:
		_boat(k, Transform3D(Basis(Vector3.UP, p[1]) * Basis(Vector3.BACK, p[2]), p[0]))
	_place(k, 0, 0, 0.0, 0.0)


func _boat(k: MeshKit, at: Transform3D) -> void:
	k.xf = at
	var ring := func(t: float, y: float) -> Vector2: return Vector2(0.75 * sqrt(maxf(1.0 - pow(absf(t), 2.4), 0.0)) * lerpf(0.55, 1.0, y), 0.0)
	for i in 10:
		var t0 := i / 5.0 - 1.0
		var t1 := (i + 1) / 5.0 - 1.0
		for s: float in [-1.0, 1.0]:
			for y in 2:
				var a: Vector2 = ring.call(t0, y / 2.0)
				var b: Vector2 = ring.call(t1, y / 2.0)
				var c: Vector2 = ring.call(t1, (y + 1) / 2.0)
				var d: Vector2 = ring.call(t0, (y + 1) / 2.0)
				var y0 := -0.15 + y * 0.3
				var q := [Vector3(s * a.x, y0, t0 * 2.0), Vector3(s * b.x, y0, t1 * 2.0), Vector3(s * c.x, y0 + 0.3, t1 * 2.0), Vector3(s * d.x, y0 + 0.3, t0 * 2.0)]
				k.quad(q[0], q[1], q[2], q[3], Vector3(s, -0.3, 0), WOOD_OLD)
				k.quad(q[0], q[1], q[2], q[3], Vector3(-s, 0.3, 0), WOOD)
	k.box(Vector3(0.75, 0.05, 2.8), Vector3(0, -0.1, 0), WOOD)
	for z: float in [-0.8, 0.5]:
		k.box(Vector3(1.4, 0.05, 0.25), Vector3(0, 0.28, z), WOOD.lightened(0.1))
	k.xf = Transform3D.IDENTITY
	_solid(at, Vector3(1.3, 0.6, 3.6), Vector3(0, 0.15, 0))


func _market() -> void:
	# poco
	var k := MeshKit.new()
	var o := Vector3(WELL.x, VIL, WELL.y)
	for i in 12:
		var a := TAU * (i + 0.5) / 12
		k.box(Vector3(0.62, 0.95, 0.34), o + Vector3(sin(a) * 1.2, 0.4, cos(a) * 1.2), STONE.lightened(rng.randf_range(0, 0.12)), a)
		_solid(Transform3D(Basis(Vector3.UP, a), o + Vector3(sin(a) * 1.2, 0.5, cos(a) * 1.2)), Vector3(0.66, 1.0, 0.34), Vector3.ZERO)
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.16, 2.6, 0.16), o + Vector3(s * 1.25, 1.3, 0), WOOD)
	k.box(Vector3(2.6, 0.14, 0.14), o + Vector3(0, 2.0, 0), WOOD)
	k.cone(0.16, 0.13, 0.3, o + Vector3(0.3, 1.2, 0), WOOD_OLD, 8)
	k.box(Vector3(0.03, 0.6, 0.03), o + Vector3(0.3, 1.75, 0), HAY)
	k.gable(2.2, 2.9, 0.9, o + Vector3(0, 2.6, 0), Homes.TILE, WOOD, 0.25, 0.1)
	# barracas de feira com toldo
	for t: Array in [[-57.2, 199.4, 1.9], [-43.4, 199.2, -1.7], [-44.6, 184.6, -0.6]]:
		var at := Transform3D(Basis(Vector3.UP, t[2]), Vector3(t[0], VIL, t[1]))
		k.xf = at
		for x: float in [-1.5, 1.5]:
			k.box(Vector3(0.1, 2.7, 0.1), Vector3(x, 1.35, -0.9), WOOD)
			k.box(Vector3(0.1, 2.2, 0.1), Vector3(x, 1.1, 0.9), WOOD)
		for i in 7:
			var x0 := -1.8 + i * 0.514
			k.quad(Vector3(x0, 2.75, -1.1), Vector3(x0 + 0.514, 2.75, -1.1), Vector3(x0 + 0.514, 2.1, 1.3), Vector3(x0, 2.1, 1.3), Vector3.UP, Homes.RED if i % 2 == 0 else Homes.PLASTERED)
			k.quad(Vector3(x0, 2.73, -1.1), Vector3(x0 + 0.514, 2.73, -1.1), Vector3(x0 + 0.514, 2.08, 1.3), Vector3(x0, 2.08, 1.3), Vector3.DOWN, Homes.RED.darkened(0.3))
		k.box(Vector3(3.0, 0.1, 1.2), Vector3(0, 0.9, 0.2), WOOD_OLD)
		k.box(Vector3(2.9, 0.8, 0.08), Vector3(0, 0.45, 0.75), WOOD)
		for i in 5:
			k.box(Vector3(0.48, 0.16, 0.7), Vector3(-1.15 + i * 0.57, 1.02, 0.25), WOOD.lightened(0.12))
			for j in 6:
				k.cone(0.08, 0.05, 0.12, Vector3(-1.3 + i * 0.57 + (j % 3) * 0.14, 1.08, 0.05 + (j / 3) * 0.3), [Color(0.6, 0.2, 0.1), Color(0.55, 0.45, 0.15), Color(0.3, 0.42, 0.18)][i % 3], 6)
		k.xf = Transform3D.IDENTITY
		_solid(at, Vector3(3.0, 1.0, 1.2), Vector3(0, 0.5, 0.2))
	_place(k, 0, 0, 0.0, 0.0)


# ------------------------------------------------------------------ marcos

func _landmarks() -> void:
	_arch_bridge()
	for l: Array in ROPES:
		_rope_bridge(MESAS[l[0]], MESAS[l[1]])
	_lookout()
	for c: Array in CABINS:
		var m := Homes.make(self, Transform3D(Basis(Vector3.UP, c[4]), Vector3(c[1], MESAS[c[3]].w, c[2])), c[0], Vector2(5.6, 5.0))
		m.cabin()
		m.finish()
	_stable()
	# cerca do curral, com porteira aberta para o estabulo
	var ring: Array = []
	for i in 25:
		var a := deg_to_rad(20.0 + i * 320.0 / 24.0)
		ring.append(Vector2(98.0 + sin(a) * 17.0, 199.0 + cos(a) * 11.0))
	_fence(ring)
	for f: Array in [[Vector2(134, 206), Vector2(132, 186), Vector2(131, 170), Vector2(121, 158)], [Vector2(102, 140), Vector2(116, 124), Vector2(124, 112), Vector2(118, 100)],
			[Vector2(88, 82), Vector2(96, 64), Vector2(106, 50)], [Vector2(72, 268), Vector2(63, 286), Vector2(64, 300)], [Vector2(-60, 14), Vector2(-57, 24)]]:
		_fence(f)


## Ponte fortificada: cinco arcos, torre com grade no meio do rio e um
## portao menor do lado da cidade.
const BR := Vector2(2.0, 58.0)  # de onde ate onde
const PIERS := [15.5, 24.5, 33.5, 42.5]

func _arch_bridge() -> void:
	var ya := ground(BR.x, BRIDGE_Z)
	var yb := ground(BR.y, BRIDGE_Z)
	var top := func(x: float) -> float:
		var u := (x - BR.x) / (BR.y - BR.x)
		return lerpf(ya, yb, u) + 0.04 + 2.5 * smoothstep(0.0, 0.3, u) * smoothstep(0.0, 0.3, 1.0 - u)
	const HALF := 3.35
	const SPRING := 1.5
	var xs := PackedFloat32Array()
	for i in 57:
		xs.append(lerpf(BR.x, BR.y, i / 56.0))
	var mids := PackedFloat32Array()
	for i in PIERS.size() + 1:
		mids.append(11.0 + i * 9.0)
		for e: float in [-1.0, 1.0]:
			for f: float in [1.0, 0.985, 0.94, 0.86]:
				xs.append(mids[i] + e * HALF * f)
			xs.append(mids[i] + e * (HALF + 0.01))
	xs.sort()
	var under_y := func(x: float) -> float:
		for c in mids:
			var u: float = (x - c) / HALF
			if absf(u) <= 1.0001:
				return minf(SPRING + HALF * sqrt(maxf(1.0 - u * u, 0.0)), top.call(x) - 0.6)
		return -6.5
	var k := MeshKit.new()
	var faces := PackedVector3Array()
	var col := OldTown.SAND.lightened(0.04)
	var z0 := BRIDGE_Z - 2.7
	var z1 := BRIDGE_Z + 2.7
	for i in xs.size() - 1:
		var x0 := xs[i]
		var x1 := xs[i + 1]
		if x1 - x0 < 0.001:
			continue
		var t0: float = top.call(x0)
		var t1: float = top.call(x1)
		var a0: float = under_y.call(x0)
		var a1: float = under_y.call(x1)
		k.quad(Vector3(x0, t0, z0), Vector3(x1, t1, z0), Vector3(x1, t1, z1), Vector3(x0, t0, z1), Vector3.UP, col.darkened(0.12))
		var down := Vector3.DOWN if absf(a1 - a0) < 3.0 else Vector3(1.0 if a1 > a0 else -1.0, -0.01, 0)
		k.quad(Vector3(x0, a0, z0), Vector3(x1, a1, z0), Vector3(x1, a1, z1), Vector3(x0, a0, z1), down, col.darkened(0.2))
		var q := [[Vector3(x0, t0, z0), Vector3(x1, t1, z0), Vector3(x1, t1, z1), Vector3(x0, t0, z1)]]
		for s: float in [-1.0, 1.0]:
			var z := BRIDGE_Z + s * 2.7
			q.append([Vector3(x0, a0, z), Vector3(x1, a1, z), Vector3(x1, t1, z), Vector3(x0, t0, z)])
			k.quad(q[-1][0], q[-1][1], q[-1][2], q[-1][3], Vector3(0, 0, s), col)
			if a0 > SPRING - 0.1 and a1 > SPRING - 0.1:  # aduelas
				var zv := z + s * 0.07
				k.quad(Vector3(x0, a0, zv), Vector3(x1, a1, zv), Vector3(x1, a1 + 0.5, zv), Vector3(x0, a0 + 0.5, zv), Vector3(0, 0, s), col.lightened(0.13))
		for f: Array in q:
			faces.append_array([f[0], f[1], f[2], f[0], f[2], f[3]])
	for i in 28:  # parapeito acompanha a subida
		var x0 := lerpf(BR.x, BR.y, i / 28.0)
		var x1 := lerpf(BR.x, BR.y, (i + 1) / 28.0)
		var t0: float = top.call(x0)
		var t1: float = top.call(x1)
		var bs := Basis.looking_at(Vector3(x1 - x0, t1 - t0, 0), Vector3.UP)
		var l := Vector2(x1 - x0, t1 - t0).length() + 0.04
		for s: float in [-1.0, 1.0]:
			var mid := Vector3((x0 + x1) / 2, (t0 + t1) / 2, BRIDGE_Z + s * 2.5)
			k.xf = Transform3D(bs, mid)
			k.box(Vector3(0.4, 0.9, l), Vector3(0, 0.42, 0), col)
			k.box(Vector3(0.54, 0.14, l), Vector3(0, 0.92, 0), col.lightened(0.1))
			k.xf = Transform3D.IDENTITY
			_solid(Transform3D(bs, mid), Vector3(0.4, 1.1, l), Vector3(0, 0.45, 0))
	var rocks := RockKit.new()
	for x: float in PIERS:  # talha-mares e pedras no pe dos pilares
		for s: float in [-1.0, 1.0]:
			var p := Vector3(x, -6.5, BRIDGE_Z + s * 2.7)
			k.cone(1.35, 1.35, 8.6, p, col.darkened(0.05), 4)
			k.cone(1.35, 0.0, 1.3, p + Vector3.UP * 8.6, col.lightened(0.06), 4)
			_solid_round(p, 1.0, 9.0)
			var bed := ground(x, p.z + s * 1.6)
			town.boulder(rocks, Vector3(x + s * 0.5, maxf(bed + 0.7, -1.0), p.z + s * 1.9), Vector3(4.4, 3.4, 3.6), x)
	var mr := MeshInstance3D.new()
	mr.mesh = rocks.mesh()
	add_child(mr)
	_gate_tower(k, 24.5, top.call(24.5), Vector2(5.4, 9.4), 11.0, col, -6.5)
	_gate_tower(k, 4.4, top.call(4.4), Vector2(3.0, 8.4), 6.4, col, 2.0)
	_place(k, 0, 0, 0.0, 0.0)
	var body := StaticBody3D.new()
	add_child(body)
	Underground._collide(body, faces)


## Torre atravessada pela estrada: passagem em arco, grade erguida e ameias.
func _gate_tower(k: MeshKit, x: float, deck: float, size: Vector2, h: float, col: Color, base: float) -> void:
	const PASS := 3.7
	var at := Transform3D(Basis(Vector3.UP, PI / 2), Vector3(x, deck, BRIDGE_Z))
	var pier := (size.y - PASS) / 2
	k.xf = at
	for s: float in [-1.0, 1.0]:
		var c := Vector3(s * (PASS + pier) / 2, (h + base - deck) / 2, 0)
		k.box(Vector3(pier, h - base + deck, size.x), c, col)
		_solid(at, Vector3(pier, h - base + deck, size.x), c)
		for y: float in [h * 0.55, h * 0.8]:
			for z: float in [-1.0, 1.0]:
				k.box(Vector3(0.18, 1.0, 0.1), Vector3(c.x, y, z * size.x / 2), Color(0.04, 0.04, 0.05))
	OldTown.arch(k, PASS, size.x, 2.7, h, col)
	_solid(at, Vector3(PASS, h - 4.1, size.x), Vector3(0, (h + 4.1) / 2, 0))
	for i in 7:
		k.box(Vector3(0.08, 1.7, 0.08), Vector3(-1.44 + i * 0.48, 3.5, 0.4), Interiors.IRON)
	for i in 3:
		k.box(Vector3(PASS - 0.2, 0.08, 0.08), Vector3(0, 2.95 + i * 0.55, 0.4), Interiors.IRON)
	k.box(Vector3(size.y + 0.4, 0.4, size.x + 0.4), Vector3(0, h, 0), col.lightened(0.05))
	Castle.crown(k, Vector3(0, h + 0.2, 0), size.y + 0.4, size.x + 0.4, col, "nsew")
	if h > 8.0:
		for z: float in [-1.0, 1.0]:
			_window(k, Vector3(0, h * 0.7, z * size.x / 2), 0.0 if z > 0.0 else PI, OldTown.PAINT[3])
			k.xf = at
	k.xf = Transform3D.IDENTITY


## Estabulo: corredor no meio, baias dos dois lados e mezanino de feno.
func _stable() -> void:
	var at := Transform3D(Basis(Vector3.UP, PI), Vector3(100, 5.0, 220))
	at.origin.y = ground(100, 220)
	var m := Homes.make(self, at, "estabulo", Vector2(13, 11))
	var k := m.k
	var hw := m.hw
	var hl := m.hl
	const H := 4.4
	var wood := WOOD_OLD.lightened(0.04)
	for s: float in [-1.0, 1.0]:
		m.wall(Vector3(s * (hw - 0.15), 0, -hl + 0.3), Vector3(s * (hw - 0.15), 0, hl - 0.3), H, wood)
		m.wall(Vector3(-hw, 0, s * (hl - 0.15)), Vector3(hw, 0, s * (hl - 0.15)), H, wood, hw, 3.4, 3.4)
		doors.append([at * Vector3(0, 0, s * hl), at.basis * Vector3(0, 0, s)])
		for i in 7:
			k.box(Vector3(0.12, H, 0.2), Vector3(s * (hw + 0.04), H / 2, lerpf(-hl + 0.1, hl - 0.1, i / 6.0)), WOOD)
		for e: float in [-1.0, 1.0]:  # folhas do portao, abertas
			k.box(Vector3(1.7, 3.3, 0.1), Vector3(e * 2.6, 1.65, s * (hl + 0.1)), WOOD.lightened(0.06))
			k.box(Vector3(1.9, 0.16, 0.14), Vector3(e * 2.6, 1.65, s * (hl + 0.12)), WOOD, 0.0, e * 1.05)
	k.box(Vector3(hw * 2 + 0.2, 1.2, hl * 2 + 0.2), Vector3(0, -0.58, 0), STONE)
	_solid(at, Vector3(hw * 2, 0.3, hl * 2), Vector3(0, -0.13, 0))
	k.gable(hw * 2 + 0.3, hl * 2 + 0.3, 4.2, Vector3(0, H, 0), SHINGLE, wood, 1.0)
	for s: float in [-1.0, 1.0]:
		k.tri(Vector3(-hw, H, s * (hl - 0.05)), Vector3(hw, H, s * (hl - 0.05)), Vector3(0, H + 4.1, s * (hl - 0.05)), Vector3(0, 0, -s), wood.darkened(0.25))
		_solid(at * Transform3D(Basis(Vector3.BACK, -s * atan2(4.2, hw)), Vector3(s * (hw + 0.7) / 2, H + 1.95, 0)), Vector3(Vector2(hw, 4.2).length() + 1.0, 0.25, hl * 2 + 2), Vector3.ZERO)
		for i in 3:  # baias
			var z := lerpf(-hl + 0.4, hl - 0.4, (i + 0.5) / 3.0)
			if i > 0:
				m.part(Vector3(3.4, 1.5, 0.12), Vector3(s * (hw - 2.0), 0.75, z - (hl * 2 - 0.8) / 6.0), WOOD)
			m.part(Vector3(0.2, H, 0.2), Vector3(s * (hw - 3.8), H / 2, z - (hl * 2 - 0.8) / 6.0), WOOD)
			m.part(Vector3(0.1, 1.2, 1.9), Vector3(s * (hw - 3.8), 0.62, z + 0.75), WOOD.lightened(0.1))
			m.part(Vector3(0.5, 0.6, 1.8), Vector3(s * (hw - 0.6), 0.5, z), WOOD_OLD)
			k.box(Vector3(0.4, 0.12, 1.6), Vector3(s * (hw - 0.6), 0.82, z), HAY)
			k.box(Vector3(2.6, 0.1, 2.4), Vector3(s * (hw - 2.2), 0.06, z), HAY.darkened(0.1))
	# mezanino no fundo, com escada de mao
	m.slab(Rect2(-hw + 0.3, -hl + 0.3, hw * 2 - 0.6, 3.6), Rect2(), 3.5, 0.2, WOOD)
	for i in 5:
		k.box(Vector3(1.3, 0.7, 0.8), Vector3(-hw + 1.4 + i * 2.4, 3.85, -hl + 1.0), HAY, 0.1 * i)
		k.box(Vector3(1.3, 0.7, 0.8), Vector3(-hw + 1.6 + i * 2.4, 4.5, -hl + 0.8), HAY.darkened(0.06), -0.1 * i)
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.08, 4.2, 0.08), Vector3(1.9 + s * 0.3, 2.1, -hl + 4.0), WOOD)
	for i in 11:
		k.box(Vector3(0.6, 0.05, 0.05), Vector3(1.9, 0.35 + i * 0.35, -hl + 4.0), WOOD.lightened(0.1))
	for i in 3:
		k.box(Vector3(hw * 2 - 0.4, 0.24, 0.24), Vector3(0, H, lerpf(-hl * 0.6, hl * 0.6, i / 2.0)), WOOD)
	m.lantern(Vector3(0, H, 2.6), 0.7)
	m.lantern(Vector3(0, 3.3, -3.2), 0.3)
	rooms["estabulo"] = {"at": at, "inv": at.affine_inverse(), "half": Vector2(hw, hl), "h": H + 3.0, "stone": false, "door": at * Vector3(0, 0, hl)}
	# telheiro encostado e fardos no curral
	m.part(Vector3(6.4, 0.2, 6.0), Vector3(hw + 3.3, 3.3, -1.0), SHINGLE)
	for z: float in [-3.8, 1.8]:
		m.part(Vector3(0.22, 3.2, 0.22), Vector3(hw + 6.2, 1.6, z), WOOD)
	m.crate(Vector3(hw + 1.2, 0, -3.2), 1.1)
	m.crate(Vector3(hw + 2.5, 0, -3.2), 0.9)
	m.sacks(Vector3(hw + 4.2, 0, -3.2), 4)
	for p in [Vector3(5.5, 0, 20.0), Vector3(6.8, 0, 20.4), Vector3(6.1, 0.8, 20.2)]:
		m.part(Vector3(1.3, 0.8, 0.9), p + Vector3.UP * 0.4, HAY)
	m.finish()
	_wagon(Vector3(84, ground(84, 229), 229), 0.9)


func _wagon(p: Vector3, yaw: float) -> void:
	var k := MeshKit.new()
	k.box(Vector3(1.9, 0.14, 3.6), Vector3(0, 1.0, 0), WOOD)
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.08, 0.6, 3.6), Vector3(s * 0.95, 1.35, 0), WOOD_OLD)
		k.box(Vector3(0.1, 0.1, 2.6), Vector3(s * 0.5, 0.8, 3.0), WOOD)
		for z: float in [-1.1, 1.1]:
			var hub := Vector3(s * 1.12, 0.62, z)
			for i in 12:
				k.xf = Transform3D(Basis(Vector3.RIGHT, TAU * i / 12), hub)
				k.box(Vector3(0.1, 0.1, 0.36), Vector3(0, 0.58, 0), WOOD.darkened(0.2))
				if i % 2 == 0:
					k.box(Vector3(0.06, 0.56, 0.06), Vector3(0, 0.29, 0), WOOD)
			k.xf = Transform3D.IDENTITY
	for i in 4:  # arcos e lona
		for j in 6:
			var a0 := PI * j / 6
			var a1 := PI * (j + 1) / 6
			if i < 3:
				var z0 := -1.7 + i * 1.13
				var f := func(a: float, z: float) -> Vector3: return Vector3(cos(a) * 1.0, 1.6 + sin(a) * 1.25, z)
				k.quad(f.call(a0, z0), f.call(a1, z0), f.call(a1, z0 + 1.13), f.call(a0, z0 + 1.13), Vector3(cos(a0), sin(a0) + 0.1, 0), Homes.PLASTERED)
				k.quad(f.call(a0, z0), f.call(a1, z0), f.call(a1, z0 + 1.13), f.call(a0, z0 + 1.13), -Vector3(cos(a0), sin(a0) + 0.1, 0), Homes.PLASTERED.darkened(0.4))
	_solid(_place(k, p.x, p.z, yaw, p.y).transform, Vector3(2.2, 2.6, 3.7), Vector3(0, 1.3, 0))


## O navio no fundo do rio: casco com tabuas faltando, cavernas a mostra, porao
## por onde se nada, camarote na popa e o mastro saindo da agua.
func _wreck() -> void:
	const L := 44.0
	var c := Vector2(20, 58)
	var at := Transform3D(Basis(Vector3.UP, 0.5) * Basis(Vector3.BACK, 0.2) * Basis(Vector3.RIGHT, -0.05), Vector3(c.x, ground(c.x, c.y) - 0.7, c.y))
	wreck_at = at
	var k := MeshKit.new()
	var faces := PackedVector3Array()
	var old := WOOD_OLD.darkened(0.1)
	var r := RandomNumberGenerator.new()
	r.seed = 12
	# meia secao do casco: t = -1 popa, 1 proa; u = 0 quilha, 1 borda
	var skin := func(t: float, u: float) -> Vector3:
		var beam := 5.0 * (1.0 - pow(maxf(t, 0.0), 2.6)) * (1.0 - 0.28 * pow(maxf(-t, 0.0), 3.0))
		var x := beam * pow(sin(minf(u * 1.25, 1.0) * PI / 2), 0.8) * lerpf(1.0, 0.92, maxf(u - 0.8, 0.0) * 5.0)
		var rise := pow(absf(t), 3.0) * 1.7
		return Vector3(x, lerpf(rise * 0.8, 5.6 + rise, pow(u, 1.25)), t * L / 2)
	const N := 34
	const U := 9
	for i in N:
		var t0 := float(i) / N * 2.0 - 1.0
		var t1 := float(i + 1) / N * 2.0 - 1.0
		for s: float in [-1.0, 1.0]:
			for j in U:
				# rombo grande a boreste, no meio, e tabuas soltas por todo lado
				var big: bool = s > 0.0 and absf(t0 - 0.12) < 0.17 and j > 2 and j < 8
				if big or (j > 1 and r.randf() < 0.1):
					continue
				var u0 := float(j) / U
				var u1 := float(j + 1) / U - 0.012
				var q: Array = [skin.call(t0, u0), skin.call(t1, u0), skin.call(t1, u1), skin.call(t0, u1)]
				for w in 4:
					q[w].x *= s
				var out := Vector3(s, -0.35, 0)
				var inn: Array = q.map(func(p: Vector3): return p - Vector3(s * 0.14, 0, 0))
				var tone := old.darkened(r.randf_range(0.0, 0.3))
				k.quad(q[0], q[1], q[2], q[3], out, tone)
				k.quad(inn[0], inn[1], inn[2], inn[3], -out, tone.darkened(0.2))
				k.quad(q[2], q[3], inn[3], inn[2], Vector3.UP, tone)
				faces.append_array([q[0], q[1], q[2], q[0], q[2], q[3]])
		if i % 2 == 0:  # cavernas
			for s: float in [-1.0, 1.0]:
				for j in U:
					var a: Vector3 = skin.call(t0, float(j) / U)
					var b: Vector3 = skin.call(t0, float(j + 1) / U)
					a = Vector3(s * maxf(a.x - 0.26, 0.0), a.y + 0.06, a.z)
					b = Vector3(s * maxf(b.x - 0.26, 0.0), b.y + 0.06, b.z)
					if a.distance_to(b) < 0.05:
						continue
					var d := b - a
					k.xf = Transform3D(Basis(Vector3.BACK, -atan2(d.x, d.y)), (a + b) / 2)
					k.box(Vector3(0.24, d.length() + 0.1, 0.26), Vector3.ZERO, WOOD.darkened(0.2))
					k.xf = Transform3D.IDENTITY
	k.box(Vector3(0.5, 0.6, L * 0.86), Vector3(0, -0.1, 0), WOOD.darkened(0.25))
	# popa fechada
	for j in U:
		var a: Vector3 = skin.call(-1.0, float(j) / U)
		var b: Vector3 = skin.call(-1.0, float(j + 1) / U)
		k.quad(Vector3(-a.x, a.y, a.z), Vector3(a.x, a.y, a.z), Vector3(b.x, b.y, b.z), Vector3(-b.x, b.y, b.z), Vector3(0, 0, -1), old)
		k.quad(Vector3(-a.x, a.y, a.z + 0.1), Vector3(a.x, a.y, a.z + 0.1), Vector3(b.x, b.y, b.z + 0.1), Vector3(-b.x, b.y, b.z + 0.1), Vector3(0, 0, 1), old.darkened(0.2))
		faces.append_array([Vector3(-a.x, a.y, a.z), Vector3(a.x, a.y, a.z), Vector3(b.x, b.y, b.z), Vector3(-a.x, a.y, a.z), Vector3(b.x, b.y, b.z), Vector3(-b.x, b.y, b.z)])
	# conves quebrado, com escotilha grande aberta no meio
	var deck_box := func(size: Vector3, p: Vector3, tone: Color, roll := 0.0) -> void:
		k.box(size, p, tone, 0.0, roll)
		_solid(at * Transform3D(Basis(Vector3.BACK, roll), p), size, Vector3.ZERO)
	for i in 60:
		var z := lerpf(-L / 2 + 1.0, L / 2 - 4.0, i / 59.0)
		var half: float = (skin.call(z / (L / 2), 0.78) as Vector3).x - 0.2
		var y: float = (skin.call(z / (L / 2), 0.78) as Vector3).y
		if half < 0.3:
			continue
		var tone := old.darkened(r.randf_range(0.0, 0.25))
		var open := z > -3.5 and z < 6.5
		for s: float in [-1.0, 1.0]:
			if r.randf() < 0.1 or (open and s > 0.0 and r.randf() < 0.45):
				continue
			var from := 1.9 if open else 0.0
			if half > from + 0.2:
				k.box(Vector3(half - from, 0.1, 0.62), Vector3(s * (half + from) / 2, y, z), tone, 0.0, r.randf_range(-0.02, 0.02))
	for w: Array in [[-L / 2 + 1.0, -3.5, 0.0], [6.5, L / 2 - 5.0, 0.0]]:
		_solid(at, Vector3(7.6, 0.14, w[1] - w[0]), Vector3(0, 4.15, (w[0] + w[1]) / 2))
	for s: float in [-1.0, 1.0]:
		_solid(at, Vector3(2.6, 0.14, 10.0), Vector3(s * 3.3, 4.15, 1.5))
	# camarote do capitao: anteparo com porta, teto e janelas da popa
	for s: float in [-1.0, 1.0]:
		deck_box.call(Vector3(3.0, 3.4, 0.16), Vector3(s * 2.3, 2.5, -L / 2 + 8.0), old)
		deck_box.call(Vector3(0.16, 2.5, 7.4), Vector3(s * 3.6, 5.9, -L / 2 + 4.3), old.darkened(0.1))
		deck_box.call(Vector3(2.7, 2.5, 0.16), Vector3(s * 2.3, 5.9, -L / 2 + 8.0), old)
	deck_box.call(Vector3(7.6, 0.16, 7.8), Vector3(0, 7.2, -L / 2 + 4.3), old.darkened(0.15))
	# amurada, mastros partidos e gurupes
	for i in 26:
		var t := i / 25.0 * 1.7 - 0.9
		var p: Vector3 = skin.call(t, 1.0)
		for s: float in [-1.0, 1.0]:
			if r.randf() > 0.25:
				k.box(Vector3(0.14, 0.9, 0.14), Vector3(s * (p.x - 0.1), p.y + 0.4, p.z), WOOD, 0.0, r.randf_range(-0.15, 0.15))
	var mast := func(p: Vector3, len: float, rad: float, lean: Basis) -> void:
		k.xf = Transform3D(lean, p)
		k.cone(rad, rad * 0.72, len, Vector3.ZERO, WOOD.lightened(0.06), 10)
		for i in 5:  # farpas na ponta quebrada
			k.cone(rad * 0.24, 0.0, 0.5 + 0.35 * (i % 3), Vector3(sin(i * 1.26) * rad * 0.45, len, cos(i * 1.26) * rad * 0.45), HAY, 4)
		k.box(Vector3(6.4, 0.24, 0.24), Vector3(0.3, len * 0.8, 0.3), WOOD, 0.1, 0.16)
		k.cone(rad * 1.25, rad * 1.25, 0.22, Vector3(0, len * 0.76, 0), Interiors.IRON, 10)
		for s: float in [-1.0, 1.0]:  # cabos soltos
			k.box(Vector3(0.05, 2.4, 0.05), Vector3(s * 2.3, len * 0.8 - 1.2 + s * 0.3, 0.3), HAY.darkened(0.3))
		k.xf = Transform3D.IDENTITY
		_solid(at * Transform3D(lean, p), Vector3(rad * 1.7, len, rad * 1.7), Vector3(0, len / 2, 0))
	mast.call(Vector3(0, 0.4, 8.5), 17.5, 0.5, Basis(Vector3.BACK, 0.05) * Basis(Vector3.RIGHT, 0.12))
	mast.call(Vector3(0, 0.4, -8.0), 6.6, 0.46, Basis(Vector3.BACK, 0.2))
	k.xf = Transform3D(Basis(Vector3.RIGHT, 1.25), Vector3(0, 6.6, L / 2 - 1.5))
	k.cone(0.3, 0.16, 8.0, Vector3.ZERO, WOOD, 8)
	k.xf = Transform3D(Basis(Vector3.UP, 0.9) * Basis(Vector3.BACK, 1.5), Vector3(8.5, 0.9, 3.0))  # mastro caido no leito
	k.cone(0.42, 0.3, 11.0, Vector3.ZERO, WOOD, 8)
	k.xf = Transform3D.IDENTITY
	# carga espalhada no porao
	var m := Homes.make(self, at, "navio", Vector2.ONE)
	m.k = k
	for p in [Vector3(1.6, 0.9, -6.0), Vector3(-1.6, 0.9, -4.6), Vector3(1.4, 0.9, 10.0)]:
		m.crate(p, 1.0)
	for p in [Vector3(-1.8, 0.9, 2.0), Vector3(-1.2, 0.9, 3.4), Vector3(1.9, 0.9, -2.0)]:
		m.barrel(p)
	m.finish()
	var body := StaticBody3D.new()
	body.transform = at
	add_child(body)
	Underground._collide(body, faces)


func _torches() -> void:
	torches = Torches.new()
	var k := MeshKit.new()
	for t: Vector2 in [Vector2(-112.6, 67.6), Vector2(-112.6, 74.6), Vector2(-60.3, 157.6), Vector2(-59.3, 189.0), Vector2(-59.3, 195.0), Vector2(-46.6, 186.0), Vector2(-46.4, 211.2), Vector2(-70.3, 189.0), Vector2(-70.3, 195.0), Vector2(-80.6, 188.6), Vector2(-80.6, 195.4), Vector2(-95.6, 188.8), Vector2(-95.6, 195.2), Vector2(-127.8, 189.4), Vector2(-127.8, 194.6), Vector2(-124.0, 217.6), Vector2(-99.4, 185.8), Vector2(-98.8, 227.4), Vector2(-111.6, 188.6), Vector2(-111.6, 195.4), Vector2(-24.4, 184), Vector2(-24.4, 190), Vector2(0.4, 236.0), Vector2(0.4, 244.0), Vector2(59, 236.4), Vector2(59, 243.6), Vector2(94, 212), Vector2(106, 212)]:
		var at := Vector3(t.x, ground(t.x, t.y), t.y)
		torches.spots.append(Torches.post(k, at))
		torches.sizes.append(1.0)
		_solid_round(at, 0.12, 2.0)
	# por baixo do chao: tochas de parede na gruta e nas passagens
	for i: int in [4, 13, 20, 30]:
		_wall_torch(k, under.tubes[5 if under.tubes[5]["id"] == "gruta" else 0], i)
	for t: Array in [[1, 5], [2, 5], [3, 5], [0, 1]]:
		_wall_torch(k, under.tubes[t[0]], t[1])
	_place(k, 0, 0, 0.0, 0.0)
	for c: Array in candles:
		torches.spots.append(c[0])
		torches.sizes.append(c[1])
	add_child(torches)
	torches.visible = STAGE >= 5  # fogo e luz sao a etapa 5


func _wall_torch(k: MeshKit, tb: Dictionary, i: int) -> void:
	var pts: PackedVector3Array = tb["pts"]
	i = clampi(i, 1, pts.size() - 2)
	var side := (pts[i + 1] - pts[i - 1]).normalized().cross(Vector3.UP)
	torches.spots.append(Torches.wall(k, pts[i] + side * (tb["w"][i] - (0.05 if tb["stone"] else 0.25)) + Vector3.UP * 1.45, -side))
	torches.sizes.append(1.0)


# ------------------------------------------------------------------ natureza

## Carvalho: tronco torto, galhos e a copa em nuvens de folhas.
func _oak(cards: int, big: float) -> ArrayMesh:
	var k := MeshKit.new()
	var r := RandomNumberGenerator.new()
	r.seed = 77
	var bark := WOOD.lerp(Color(0.3, 0.26, 0.22, 0.6), 0.6)
	var near := cards > 5  # de longe o tronco e um traco e os galhos nem se veem
	k.cone(0.42, 0.27, 1.3, Vector3(0, -0.4, 0), bark, 8 if near else 3)
	k.xf = Transform3D(Basis(Vector3.BACK, 0.16), Vector3(0, 0.85, 0))
	k.cone(0.27, 0.19, 1.3, Vector3.ZERO, bark, 7 if near else 3)
	k.xf = Transform3D.IDENTITY
	var puffs := [Vector3(0, 4.4, 0), Vector3(1.7, 3.6, 0.4), Vector3(-1.6, 3.8, 0.7), Vector3(0.3, 3.5, -1.7), Vector3(-0.5, 3.4, 1.8), Vector3(0.9, 4.8, -0.6), Vector3(-1.0, 4.7, -0.8)]
	for p: Vector3 in puffs if near else puffs.slice(0, 1):
		var from := Vector3(-0.2, 1.9, 0)
		var d := p - from
		k.xf = Transform3D(Basis(Quaternion(Vector3.UP, d.normalized())), from)
		k.cone(0.13, 0.05, d.length(), Vector3.ZERO, bark, 5)
	k.xf = Transform3D.IDENTITY
	var m := k.mesh()
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()
	var u := PackedVector2Array()
	for p: Vector3 in puffs:
		for i in cards:
			var d := Vector3(r.randfn(), r.randfn() * 0.75 + 0.15, r.randfn()).normalized()
			var o := p + d * r.randf_range(0.35, 0.95)
			var face := (d + Vector3(r.randf_range(-0.5, 0.5), r.randf_range(-0.5, 0.5), r.randf_range(-0.5, 0.5))).normalized()
			var b := Basis.looking_at(face, Vector3.UP if absf(face.y) < 0.95 else Vector3.RIGHT) * Basis(Vector3.BACK, r.randf() * TAU)
			var s := big * r.randf_range(0.8, 1.15)
			var sh := clampf(0.55 + (o.y - 2.8) * 0.2 + d.y * 0.15, 0.4, 1.1)
			for q: Vector2 in [Vector2(-1, -1), Vector2(1, -1), Vector2(1, 1), Vector2(-1, -1), Vector2(1, 1), Vector2(-1, 1)]:
				v.append(o + b * Vector3(q.x * s, q.y * s, 0))
				n.append((d + (o - Vector3(0, 3.4, 0)) * 0.3 + Vector3.UP * 0.3).normalized())
				c.append(Color(sh, sh, sh, 0.7))
				u.append(_foliage_uv((q + Vector2.ONE) * 0.5, 0))
	_add_foliage(m, v, n, c, u)
	m.surface_set_material(1, MapMaterials.leaves())
	return m


func _bush(quad: int, w: float, h: float, planes: int) -> ArrayMesh:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()
	var u := PackedVector2Array()
	for i in planes:
		var a := PI * i / planes
		var d := Vector3(sin(a), 0, cos(a)) * w / 2
		var o := Vector3(cos(a), 0, -sin(a)) * w * 0.12
		for q: int in [0, 1, 2, 0, 2, 3]:
			v.append([o - d + Vector3.UP * h, o + d + Vector3.UP * h, o + d, o - d][q])
			n.append(Vector3.UP)
			var sh := 1.0 if q < 2 else 0.6
			c.append(Color(sh, sh, sh, 0.8 if q < 2 else 0.0))
			u.append(_foliage_uv([Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 1)][q], quad))
	var m := ArrayMesh.new()
	_add_foliage(m, v, n, c, u)
	m.surface_set_material(0, MapMaterials.leaves())
	return m


func _pebble(sub: int) -> ArrayMesh:
	var k := RockKit.new()
	k.rock(Transform3D.IDENTITY, Vector3(1.25, 0.9, 1.0), 41, GREY, 0.55, sub, false)
	return k.mesh()


func _nature() -> void:
	var groups := {}
	var x1 := -ox - 3.0
	var z1 := oz + gnz * CELL - 3.0
	# arvores: carvalho nas pedras, no vilarejo e no pasto; abeto no mato do norte
	for t in 7500:
		var x := rng.randf_range(ox + 3, x1)
		var z := rng.randf_range(oz + 3, z1)
		var d := walk_dist(x, z)
		var wild := d > 1.5
		var east := x > 20.0
		var dens := noise.get_noise_2d(x * 1.4 + 300, z * 1.4)
		var chance := (0.22 + dens * 0.8) if wild else (0.05 + maxf(dens, 0.0) * 0.12 if east else 0.05)
		if not wild and not east and z > 252.0:
			chance = 0.1 + maxf(dens, 0.0) * 0.4  # pinheiros nos desfiladeiros e nos platos
		if wild and not east and z > 170.0:
			chance += 0.4
		if OldTown.paved(x, z) > 0.0 or rng.randf() > chance or _wet(x, z) < 4.0 or (d < 6.0 and _path_dist(x, z) < 4.5):
			continue
		if d < 2.0 and _busy(x, z, 3.2):
			continue
		var y := ground(x, z)
		var pine := (wild or (not east and z > 250.0)) and (d > 14.0 or z > 200.0) and noise.get_noise_2d(x * 2.0, z * 2.0 + 500) > -0.12
		var s := rng.randf_range(0.8, 1.5) if pine else rng.randf_range(0.85, 1.45)
		_add_group(groups, "abeto" if pine else "carvalho", Vector3(x, y - 0.15, z), s, Vector3(1, rng.randf_range(0.9, 1.2), 1), 48.0)
		if d < 7.0:
			_solid_round(Vector3(x, y - 0.3, z), (0.24 if pine else 0.36) * s, 3.0)
	for p in [Vector2(-79, 9), Vector2(-48.8, 201.5), Vector2(-120.5, 176), Vector2(-87, 239), Vector2(84, 212)]:
		_add_group(groups, "carvalho", Vector3(p.x, ground(p.x, p.y) - 0.15, p.y), 1.35, Vector3.ONE, 48.0)
		_solid_round(Vector3(p.x, ground(p.x, p.y) - 0.3, p.y), 0.45, 3.0)
	# verde na cidade: copas baixas nos cantos, arbustos e trepadeiras
	for p: Array in [[-60.6, 210.9, 0.42, 0], [-46.6, 206.6, 0.4, 0], [-39.6, 200.0, 0.34, 0], [-37.6, 183.0, 0.3, 0], [-60.8, 157.4, 0.5, 0], [-47.6, 168.4, 0.3, 0], [-24.4, 199.5, 0.5, 0], [-24.6, 172.0, 0.45, 0], [-90.8, 189.6, 0.34, 4],
			[-87.4, 228.4, 0.36, 4], [-70.6, 194.0, 0.3, 4], [-86.0, 188.6, 0.3, 4], [-82.0, 163.4, 0.42, 4], [-112.2, 217.0, 0.55, 8], [-126.6, 214.6, 0.5, 8], [-127.6, 184.6, 0.36, 8], [-115.0, 171.0, 0.5, 8], [-61.0, 234.6, 0.4, 0], [-36.4, 234.6, 0.4, 0]]:
		_add_group(groups, "carvalho", Vector3(p[0], [VIL, OldTown.MID, OldTown.TOP][p[3] / 4] - 3.2 * p[2], p[1]), p[2] * 1.5, Vector3(1, 0.8, 1), 48.0)
	# mata agarrada no paredao: na borda de cima, no pe e nos patamares
	var line := Sanctuary.rim()
	for i in line.size():
		var p: Vector2 = line[i][0]
		var o: Vector2 = line[i][1]
		var gate := absf(p.y - 192.0) < 5.5 and o.x > 0.7
		if p.x > -152.0 and not gate:
			var s := rng.randf_range(0.3, 0.52)
			var q := p + o * rng.randf_range(-0.6, 0.5)
			_add_group(groups, "carvalho", Vector3(q.x, OldTown.TOP - 2.6 * s, q.y), s * 1.3, Vector3(1, 0.75, 1), 48.0)
		if p.x > -152.0 and rng.randf() < 0.45 and not (o.x > 0.7 and p.y < 212.0):  # tufos nas saliencias
			var s := rng.randf_range(0.16, 0.3)
			var q := p + o * 0.9
			_add_group(groups, "carvalho", Vector3(q.x, rng.randf_range(OldTown.TERR + 3.0, OldTown.TOP - 3.0) - 2.6 * s, q.y), s * 1.3, Vector3(1, 0.8, 1), 48.0)
		if absf(o.y) > 0.5:
			for e in 2:
				var q := p + o * rng.randf_range(2.5, 9.0)
				var s := rng.randf_range(0.55, 1.1)
				_add_group(groups, "carvalho", Vector3(q.x, sample(q.x, q.y).x - 1.6 * s, q.y), s, Vector3(1, rng.randf_range(0.8, 1.0), 1), 48.0)
	for z: float in [163.4, 168.0, 174.0, 179.0, 198.0, 203.6, 214.6, 218.0, 223.4]:
		_add_group(groups, "carvalho", Vector3(-93.4, OldTown.TERR - 0.9, z), 0.36, Vector3(1.1, 0.7, 1.1), 48.0)
	# ciprestes
	for p: Vector3 in [Vector3(-94.6, OldTown.TERR, 213.6), Vector3(-94.6, OldTown.TERR, 196.6), Vector3(-94.8, OldTown.TERR, 223.6), Vector3(-101.2, OldTown.TERR, 187.4), Vector3(-68.6, OldTown.MID, 162.6), Vector3(-68.8, OldTown.MID, 227.4), Vector3(-60.4, VIL, 214.0), Vector3(-47.4, VIL, 157.6),
			Vector3(-25.2, VIL, 205.2), Vector3(-25.0, VIL, 166.6), Vector3(-116.0, OldTown.TOP, 222.6), Vector3(-116.2, OldTown.TOP, 168.6), Vector3(-37.6, VIL, 227.6), Vector3(-60.6, VIL, 231.4)]:
		_add_group(groups, "abeto", p - Vector3.UP * 0.4, rng.randf_range(0.6, 0.85), Vector3(0.42, 1.25, 0.42), 48.0)
		_solid_round(p, 0.3, 3.0)
	# pedregulho: na beira do rio e no mar de pedras
	for t in 5200:
		var x := rng.randf_range(ox + 3, x1)
		var z := rng.randf_range(oz + 3, z1)
		var w := _wet(x, z)
		var shore := w > -5.0 and w < 6.0
		if not shore and (x > 8.0 or (z > 158.0 and z < 248.0) or walk_dist(x, z) > 12.0):
			continue
		if (not shore and rng.randf() > 0.45) or _path_dist(x, z) < 2.0 or _busy(x, z, 0.3) or (x < 12 and absf(z - 187) < 14 and x > -26):
			continue
		var s := lerpf(0.2, 1.7, pow(rng.randf(), 3.0))
		_add_group(groups, "pedra", Vector3(x, ground(x, z) + s * 0.12, z), s, Vector3(rng.randf_range(0.8, 1.35), rng.randf_range(0.7, 1.2), 1), 60.0)
		if s > 0.75:
			_solid_round(Vector3(x, ground(x, z) - 0.3, z), s * 0.52, s * 0.4 + 0.45)
	# plantas baixas: capim, urze entre as pedras, juncos na agua rasa
	for t in 30000:
		var x := rng.randf_range(-134, 138)
		var z := rng.randf_range(-13, 360)
		if walk_dist(x, z) > 1.5 or ground(x, z) < -1.0:
			continue
		var w := _wet(x, z)
		if w < 1.6:
			if noise.get_noise_2d(x * 3.0 + 40.0, z * 3.0) > 0.02 and not (absf(z - 187) < 30 and x < 14):
				_add_group(groups, "junco", Vector3(x, ground(x, z) - 0.05, z), rng.randf_range(0.8, 1.4), Vector3.ONE, 32.0)
			continue
		if w < 4.0 or _path_dist(x, z) < 2.4 or _busy(x, z, 0.2) or OldTown.paved(x, z) > 0.0:
			continue
		var kind := "capim" if noise.get_noise_2d(x * 2.3 + 90.0, z * 2.3) < 0.0 else "palha"
		if noise.get_noise_2d(x * 2.6 + 700.0, z * 2.6) > (0.12 if x < 0.0 else 0.27):
			kind = "urze"
		_add_group(groups, kind, Vector3(x, ground(x, z) - 0.03, z), rng.randf_range(0.8, 1.6), Vector3.ONE, 32.0)
	# mata distante
	for t in 3400:
		var x := rng.randf_range(-430, 440)
		var z := rng.randf_range(-330, 700)
		if (x > ox and x < -ox and z > oz and z < oz + gnz * CELL) or _wet(x, z) < 14.0:
			continue
		var s := sample(x, z)
		if s.y > 260.0 or noise.get_noise_2d(x, z + 900) < -0.1:
			continue
		_add_group(groups, "longe", Vector3(x, s.x - 1.5, z), rng.randf_range(1.2, 2.0), Vector3.ONE, 280.0)
	var meshes := {"abeto": _fir(), "carvalho": _oak(9, 0.78), "carvalho_longe": _oak(3, 1.25), "pedra": _pebble(4), "capim": _tuft(2), "palha": _tuft(3),
		"urze": _bush(1, 0.8, 0.55, 3), "junco": _bush(2, 0.9, 1.25, 3), "longe": _conifer(0, 4, 5, 2.1, 0.7, 0.3, 1.6, 2.9)}
	_plant(groups, meshes, {"abeto": "longe", "carvalho": "carvalho_longe"}, ["capim", "palha", "urze", "junco", "longe"],
		{"capim": 42.0, "palha": 42.0, "urze": 60.0, "junco": 70.0, "pedra": 130.0})


## Ja ha construcao, bloco de pedra ou movel de rua aqui?
func _busy(x: float, z: float, grow: float) -> bool:
	if taken.is_empty():
		_mark_taken()
	var d: float = taken.get(Vector2i(roundi(x), roundi(z)), 9.0)
	return d < grow or _on_ramp(x, z, grow)


## Distancia de cada metro do chao ate o obstaculo mais perto (ate 4 m).
func _mark_taken() -> void:
	var put := func(c: Vector2, reach: float, dist: Callable) -> void:
		for z in range(int(c.y - reach) - 5, int(c.y + reach) + 6):
			for x in range(int(c.x - reach) - 5, int(c.x + reach) + 6):
				var d: float = dist.call(Vector2(x, z))
				if d < 4.0 and d < taken.get(Vector2i(x, z), 9.0):
					taken[Vector2i(x, z)] = d
	for b: Array in blocks:
		var c := Vector2(b[0], b[1])
		var r: float = maxf(b[2].x, b[2].z) * 0.55
		put.call(c, r, func(p: Vector2) -> float: return p.distance_to(c) - r)
	for id: String in rooms:
		var rm: Dictionary = rooms[id]
		if id.begins_with("porao") or id == "cripta":
			continue
		var inv: Transform3D = rm["inv"]
		var half: Vector2 = rm["half"] + Vector2.ONE * 1.6
		put.call(Vector2(rm["at"].origin.x, rm["at"].origin.z), half.length(), func(p: Vector2) -> float:
			var q := inv * Vector3(p.x, rm["at"].origin.y, p.y)
			return maxf(absf(q.x) - half.x, absf(q.z) - half.y))
	for f: Array in town.footprints:
		put.call(Vector2(f[3].x, f[3].z), Vector2(f[1], f[2]).length() + 0.3, func(p: Vector2) -> float:
			var q: Vector3 = f[0] * Vector3(p.x, f[3].y, p.y)
			return maxf(absf(q.x) - f[1], absf(q.z) - f[2]) - 0.3)
	put.call(FORGE, 5.5, func(p: Vector2) -> float: return p.distance_to(FORGE) - 5.5)
	put.call(Vector2(98, 199), 17.0, func(p: Vector2) -> float: return Vector2(p.x - 98.0, (p.y - 199.0) * 1.5).length() - 17.0)
	put.call(Vector2(-6, 188), 30.0, func(p: Vector2) -> float: return maxf(maxf(-24.0 - p.x, p.x - 12.0), absf(p.y - 188.0) - 28.0))


func _on_ramp(x: float, z: float, grow: float) -> bool:
	if z < 236.0 or x > 6.0:
		return false
	var p := Vector2(x, z)
	for rp: Array in RAMPS:
		if Geometry2D.get_closest_point_to_segment(p, Vector2(rp[0].x, rp[0].z), Vector2(rp[1].x, rp[1].z)).distance_to(p) < 2.5 + grow:
			return true
	for l: Array in ROPES:
		var a: Vector4 = MESAS[l[0]]
		var b: Vector4 = MESAS[l[1]]
		if Geometry2D.get_closest_point_to_segment(p, Vector2(a.x, a.y), Vector2(b.x, b.y)).distance_to(p) < 1.8 + grow:
			return true
	return p.distance_to(Vector2(MESAS[5].x, MESAS[5].y)) < 8.0


# ------------------------------------------------------------------ zonas

func place_name(p: Vector3) -> String:
	return {"gruta": "Gruta", "campina": "Campina", "margem": "Margem", "vila": "Vila"}.get(place_at(p), "Pedras")


func zone_at(p: Vector3) -> String:
	return place_at(p)


func room_at(p: Vector3, grow := 0.0) -> String:
	var id := super(p, grow)
	if id != "" or p.y > 20.0:
		return id
	var t := under.inside(p + Vector3.UP * 0.4)
	if t < 0:
		return ""
	id = "gruta" if under.tubes[t]["id"] == "gruta" else "passagem"
	if not rooms.has(id):
		var o := Transform3D(Basis.IDENTITY, p)
		rooms[id] = {"at": o, "inv": o.affine_inverse(), "half": Vector2.ZERO, "h": 0.0, "stone": true, "door": p}
	return id


func place_at(p: Vector3) -> String:
	if p.y > 11.0 and p.x < -119.0 and p.y < 20.0 and under.inside(p + Vector3.UP * 0.4) >= 0:
		return "gruta"
	if p.x > 50.0 or (p.z > 236.0 and p.x > 6.0):
		return "campina"
	if _wet(p.x, p.z) < 7.0:
		return "margem"
	return "vila" if p.z > 156.0 and p.z < 246.0 else "pedras"


func surface_at(p: Vector3) -> String:
	if p.x > QUAY_X + 4.0 and p.x < 10.2 and p.z > 175.0 and p.z < 199.0 and p.y > 1.5:
		return "madeira"
	if absf(p.z - BRIDGE_Z) < 3.0 and p.x > BR.x and p.x < BR.y:
		return "pedra"
	if p.y < 0.2:
		return "molhado"
	if p.y > ground(p.x, p.z) + 0.4 or OldTown.paved(p.x, p.z) > 0.5:
		return "pedra"
	return "terra" if _path_dist(p.x, p.z) < 2.6 else "grama"


func sound_spots() -> Array:
	var list: Array = []
	for z: float in [0.0, 60.0, 120.0, 180.0, 240.0, 320.0]:
		list.append(["rio", Vector3(river(z).x, 1.0, z), 12.0, 75.0, -8.0])
	return list


func dry(c: Vector2i) -> bool:
	return walk_dist(c.x, c.y) < 1.0 and ground(c.x, c.y) > 0.1


func decks() -> Array[Rect2i]:
	return [Rect2i(2, 239, 56, 3), Rect2i(-24, 186, 29, 3), Rect2i(5, 177, 5, 21)]
