class_name ValeSerpentes
extends PedrasAltas
## Vale das Serpentes: mapa proprio, alcancado pela Fresta da Muda (mata A22 de
## Rocca Bellavalle). Planta de 90 x 125 m: leste = +x, norte = -z.
## Corredores fechados por paredoes que nao se escalam; so as clareiras abrem.
##
##   V1 Pedra de Volta -> V2 Clareira da Muda -> V3 Pocos Verdes (oeste)
##                                            -> V4 Mata das Raizes (leste) -> X abrigo
##   V2 -> [cauda da Rainha] -> V5 Garganta -> V6 Lago -> V7 Altar
##
## Leve para o celular: o que nao se ve do lugar onde o jogador esta fica
## escondido (SEES), as pecas repetidas vao em MultiMesh por secao, e a colisao
## dos paredoes e a do proprio terreno.

const LAGO := Vector3(0, 5.5, -93)
const DISK := 13.0  # raio do disco seco
const MOAT := 16.0  # ate onde vai a agua
const BRIDGE := 2.1  # meia largura das passagens secas
const TAIL := Vector3(0, 2.6, -44.5)
const ALTAR := Vector3(0, 8.5, -119.4)
const STAIR := Vector2(-110.4, -116.6)  # z do pe e do alto da escada
const TREE := Vector3(25.5, 6.2, -62.8)
const TREE_SIZE := 0.8
const SHELTER := Vector3(36, 7.0, -73)
const RETURN := Vector3(0, 0, -5.4)  # a fresta deste lado
const SOCKET := Vector2(-4.4, -39.4)  # a pedra das duas cavidades
## Pocos: [x, z, raio, nivel da agua], do alto para baixo.
const POOLS := [[-42.5, -70.5, 2.7, 3.1], [-43.0, -64.2, 3.0, 1.8], [-42.8, -57.2, 3.4, 0.4], [-40.8, -49.8, 3.4, -0.9], [-37.8, -43.0, 2.7, -1.9]]
const SHALLOW := Vector3(-32.6, -1.55, -56.6)  # lamina rasa dentro da clareira dos pocos
const LESSON := Vector3(3.3, 0.5, -21.8)  # agua rasa com a muda, na chegada
const RESTS := {"V1": Vector3(0, 0, -13), "V5": Vector3(1.6, 3.4, -58.5), "V6": Vector3(1.6, 5.0, -73.4)}
const SPOTS := {"V1": Vector3(0, 0, -13), "V2": Vector3(0, 2, -33), "V3": Vector3(-29, -1.5, -54), "V4": Vector3(29, 6, -54),
	"V5": Vector3(0, 4, -67), "V6": Vector3(0, 5.5, -93), "V7": Vector3(0, 8.5, -117.8), "X": Vector3(36, 7, -73)}
const NAMES := {"V1": "Pedra de Volta", "V2": "Clareira da Muda", "V3": "Poços Verdes", "V4": "Mata das Raízes", "V5": "Garganta de Basalto",
	"V6": "Lago da Rainha", "V7": "Altar do Pacto", "X": "Abrigo de treino"}
const MAIN := [Vector4(0, -13, 0, 2.0), Vector4(1.6, -19, 0.4, 1.9), Vector4(-1.4, -25, 1.0, 1.9), Vector4(0, -33, 2, 2.2)]
const WEST := [Vector4(0, -33, 2, 2.2), Vector4(-12, -31, 1, 1.7), Vector4(-21, -33.5, 0, 1.7), Vector4(-28, -38.5, -0.8, 1.7), Vector4(-30.5, -45, -1.3, 1.8), Vector4(-29, -54, -1.5, 2.0)]
const EAST := [Vector4(0, -33, 2, 2.2), Vector4(12, -31, 3, 1.7), Vector4(21, -33.5, 4, 1.7), Vector4(28, -38.5, 5, 1.7), Vector4(30.5, -45, 5.7, 1.8), Vector4(29, -54, 6, 2.0)]
const MIDDLE := [Vector4(0, -33, 2, 2.2), Vector4(0, -44, 2.6, 1.9), Vector4(1.0, -51, 3.0, 1.8), Vector4(0, -58, 3.4, 2.3), Vector4(0, -67, 4, 2.2),
	Vector4(0, -73, 5.3, 2.3), Vector4(0, -75, 5.5, 2.3), Vector4(0, -110, 5.5, 2.1), Vector4(0, -116.6, 8.5, 1.9), Vector4(0, -119, 8.5, 2.1)]
const CUT_W := [Vector4(-29, -54, -1.5, 1.8), Vector4(-21, -51, -0.6, 1.75), Vector4(-15, -46, 0.5, 1.75), Vector4(-10, -40, 1.4, 1.75), Vector4(0, -33, 2, 1.8)]
const CUT_E := [Vector4(29, -54, 6, 1.8), Vector4(21, -51, 5.0, 1.75), Vector4(15, -46, 3.9, 1.75), Vector4(10, -40, 2.8, 1.75), Vector4(0, -33, 2, 1.8)]
const TO_X := [Vector4(29, -54, 6, 2.0), Vector4(36, -61, 6.6, 1.7), Vector4(36, -73, 7, 2.0)]
const PORCH := [Vector4(0, -4.8, 0, 3.6), Vector4(0, -13, 0, 3.0)]  # em volta da porta de volta
const NOOK := [Vector4(29, -54, 6, 3.0), Vector4(25.5, -62.2, 6.2, 3.2)]  # recanto da arvore velha
## O que pode ser visto de cada secao: S sul, W pocos, E raizes, M garganta, N lago.
const SEES := {"S": "SWEM", "W": "WS", "E": "ES", "M": "MNS", "N": "NM"}

const RIDGE := 7.0  # largura do alto dos paredoes
const SLAB := 12  # celulas por pedaco de chao

var passages: ValePassages  # cauda e atalhos


func _init() -> void:
	LuzPintada.names()
	MapMaterials.stage = 0
	ox = -60.0
	oz = -134.0
	gnx = 60
	gnz = 67
	paths = [MAIN, WEST, EAST, MIDDLE, CUT_W, CUT_E, TO_X, NOOK, PORCH]
	zones = {"V1": Vector4(0, -12, 5.5, 0), "V2": Vector4(0, -33, 8, 2), "V3": Vector4(-29, -54, 8.5, -1.5), "V4": Vector4(29, -54, 9, 6),
		"V5": Vector4(0, -67, 6.0, 4), "V6": Vector4(0, -93, 16.5, 5.5), "V7": Vector4(0, -119, 4.2, 8.5), "X": Vector4(36, -73.4, 5.2, 7)}
	peaceful = true
	start = Vector2(0, -13)
	deep_y = -40.0
	wet_y = -30.0


func _build() -> void:
	noise.seed = 71
	rng.seed = 909
	arrivals = {"fresta": [Vector3(0, ground_plan(0, -12.8), -12.8), PI]}
	for step: Callable in [_environment, _terrain, _backdrop, _mountains, _waters, _walls, _lake, _altar, _roots, _shelter, _arrival, _skins, _nature, _haze, _torches, _sort]:
		var t0 := Time.get_ticks_msec()
		step.call()
		times[step.get_method()] = Time.get_ticks_msec() - t0
		await _rest(step, 16)
	passages = ValePassages.new()
	passages.map = self
	add_child(passages)
	_see("S")


# ------------------------------------------------------------------ relevo

func ground_plan(x: float, z: float) -> float:
	return sample(x, z).x


func sample(x: float, z: float) -> Vector2:
	var p := Vector2(x, z)
	var d := INF
	var hs := 0.0
	var ws := 0.0
	for s in segs:
		var rel: Vector2 = p - s[0]
		var t := clampf(rel.dot(s[1]) * s[2], 0.0, 1.0)
		var r: float = (rel - s[1] * t).length()
		d = minf(d, r - (s[5] + s[6] * t))
		var w: float = 1.0 / (r * r + 3.0)
		w *= w
		hs += w * (s[3] + s[4] * t)
		ws += w
	for q: Vector4 in zone_list:
		var r: float = Vector2(x - q.x, z - q.y).length() - q.z
		d = minf(d, r)
		r = maxf(r, 0.0)
		var w: float = 1.0 / (r * r + 2.0)
		w *= w
		hs += w * q.w
		ws += w
	var h := 0.0
	var ns := noise.get_noise_2d(x, z)
	var b := d  # distancia da beira, contando os pocos
	for q: Array in POOLS:
		var r := Vector2(x - q[0], z - q[1]).length()
		b = minf(b, r - q[2] - 2.7)
		r = maxf(r - q[2], 0.0)
		var w: float = 1.0 / (r * r + 2.0)
		w *= w
		hs += w * q[3]
		ws += w
	h = hs / ws + ns * 0.3 * clampf(1.0 + b * 0.2, 0.0, 1.0)
	# paredao: em dois metros sobe mais de sete; por cima, um patamar com mata
	h += smoothstep(0.4, 2.4, b) * (7.4 + ns * 1.5) + smoothstep(2.3, 9.0, b) * (1.5 + ns * 2.0)
	for q: Array in POOLS:
		var r := Vector2(x - q[0], z - q[1]).length()
		if r < q[2] + 2.0:
			var to: float = lerpf(q[3] - 0.75, q[3] + 0.05, smoothstep(q[2] - 1.6, q[2] + 0.4, r))
			h = lerpf(h, to, 1.0 - smoothstep(q[2] + 0.5, q[2] + 2.0, r))
	var rs := Vector2(x - SHALLOW.x, z - SHALLOW.z).length()
	h = lerpf(h, SHALLOW.y - 0.22, 1.0 - smoothstep(1.6, 3.4, rs))
	var rl := Vector2((x - LESSON.x) * 1.0, z - LESSON.z).length()
	h = lerpf(h, LESSON.y - 0.3, 1.0 - smoothstep(1.0, 2.8, rl))
	var ra := Vector2(x - LAGO.x, z - LAGO.z).length()
	if ra < MOAT + 2.4:
		var dry := 2.2 * smoothstep(3.6, 2.4, absf(x))  # nas passagens o chao fica na altura delas
		h = lerpf(LAGO.y - 0.45, h, smoothstep(MOAT - 0.4 - dry, MOAT + 2.2 - dry * 1.6, ra))
	if absf(x) < 4.0 and z < STAIR.x + 2.0 and z > ALTAR.z:  # por baixo da escada do altar
		var step := lerpf(LAGO.y, ALTAR.y, clampf((STAIR.x - z) / (STAIR.x - STAIR.y), 0.0, 1.0)) - 0.5 * smoothstep(STAIR.x + 1.0, STAIR.x - 1.0, z) * smoothstep(STAIR.y - 1.4, STAIR.y, z)
		h = lerpf(step, h, smoothstep(2.0, 3.8, absf(x)))
	if absf(x) < 4.5 and z < -74.0 and z > -79.0:  # a boca da passagem do lago, sem degrau
		h = lerpf(LAGO.y + 0.05, h, smoothstep(2.4, 4.4, absf(x)))
	return Vector2(h, d)


## Distancia da beira do que se anda, contando os pocos.
func _edge(x: float, z: float, d: float) -> float:
	for q: Array in POOLS:
		d = minf(d, Vector2(x - q[0], z - q[1]).length() - q[2] - 2.7)
	return d


## So existe chao ate RIDGE metros para tras da beira dos paredoes: o resto nunca
## se ve, entao nao e desenhado, nao tem colisao e nao ocupa memoria.
func _terrain() -> void:
	rows.resize(gnz + 1)
	drows.resize(gnz + 1)
	WorkerThreadPool.wait_for_group_task_completion(WorkerThreadPool.add_group_task(_sample_row, gnz + 1))
	var body := StaticBody3D.new()
	add_child(body)
	for cj in range(0, gnz, SLAB):
		for ci in range(0, gnx, SLAB):
			var v := PackedVector3Array()
			var n := PackedVector3Array()
			var c := PackedColorArray()
			var ix := PackedInt32Array()
			var made := {}  # canto da grade -> vertice
			for j in range(cj, mini(cj + SLAB, gnz)):
				for i in range(ci, mini(ci + SLAB, gnx)):
					if _edge(ox + (i + 0.5) * CELL, oz + (j + 0.5) * CELL, (drows[j][i] + drows[j + 1][i + 1]) * 0.5) > RIDGE:
						continue
					for q: Vector2i in [Vector2i(i, j), Vector2i(i + 1, j), Vector2i(i, j + 1), Vector2i(i + 1, j), Vector2i(i + 1, j + 1), Vector2i(i, j + 1)]:
						if not made.has(q):
							made[q] = v.size()
							var x := ox + q.x * CELL
							var z := oz + q.y * CELL
							var h: float = rows[q.y][q.x]
							v.append(Vector3(x, h, z))
							n.append(_normal_at(q.x, q.y))
							c.append(_ground_color(x, z, h, drows[q.y][q.x]))
						ix.append(made[q])
			if ix.is_empty():
				continue
			var mi := _surface(v, n, c, ix)
			body.add_child(mi)
			var cs := CollisionShape3D.new()
			cs.shape = mi.mesh.create_trimesh_shape()
			body.add_child(cs)


func _ground_mat() -> Material:
	return ValeMats.ground()


func _ground_color(x: float, z: float, _h: float, d: float) -> Color:
	var ns := noise.get_noise_2d(x * 5.0, z * 5.0)
	var pd := _path_dist(x, z) + ns * 1.3
	var dirt := 1.0 - smoothstep(0.9, 2.3, pd)
	for id: String in ["V2", "V5", "V1", "V4", "X"]:
		var q: Vector4 = zones[id]
		dirt = maxf(dirt, 0.9 - smoothstep(q.z * 0.55, q.z * 1.0, Vector2(x - q.x, z - q.y).length() + ns * 3.0))
	var lime := 1.0 - smoothstep(9.0, 13.0, Vector2(x + 30.0, z + 55.0).length() + ns * 3.0)
	for q: Array in POOLS:
		lime = maxf(lime, 1.0 - smoothstep(q[2] + 1.0, q[2] + 4.0, Vector2(x - q[0], z - q[1]).length()))
	lime = maxf(lime, 0.8 - smoothstep(1.2, 3.5, Vector2(x - LESSON.x, z - LESSON.z).length()))
	var rust := smoothstep(9.0, 20.0, x + ns * 5.0) * smoothstep(-22.0, -28.0, z) * smoothstep(-86.0, -80.0, z) * 0.75
	var bas := smoothstep(12.0, 7.0, absf(x) + ns * 3.0) * smoothstep(-39.0, -45.0, z)
	bas = maxf(bas, smoothstep(26.0, 20.0, Vector2(x, z - LAGO.z).length()))
	if d < 0.0:
		bas *= 0.35 if z > -76.0 else 0.75
		dirt *= 1.0 if z > -76.0 else 0.25
	return Color(clampf(dirt, 0.0, 1.0) * (1.0 - lime * 0.45), lime, rust, bas)


# ------------------------------------------------------------------ ceu e fundo

## Aqui e sempre fim de tarde: sol baixo do noroeste, bruma verde-dourada.
func _environment() -> void:
	var pm := ProceduralSkyMaterial.new()
	pm.sky_top_color = Color(0.36, 0.52, 0.66)
	pm.sky_horizon_color = Color(0.86, 0.82, 0.68)
	pm.ground_horizon_color = Color(0.5, 0.52, 0.4)
	pm.ground_bottom_color = Color(0.12, 0.15, 0.1)
	pm.sun_angle_max = 12.0
	var sky := Sky.new()
	sky.sky_material = pm
	sky.radiance_size = Sky.RADIANCE_SIZE_128
	var e := Environment.new()
	e.background_mode = Environment.BG_SKY
	e.sky = sky
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color(0.72, 0.76, 0.7)
	e.ambient_light_energy = 0.72
	e.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	e.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	e.tonemap_exposure = 1.12
	e.fog_enabled = true
	e.fog_light_color = Color(0.62, 0.69, 0.62)
	e.fog_density = 0.006
	e.fog_sun_scatter = 0.18
	e.fog_sky_affect = 0.25
	e.adjustment_enabled = true
	e.adjustment_contrast = 1.08
	e.adjustment_saturation = 1.08
	var we := WorldEnvironment.new()
	we.environment = e
	add_child(we)
	var sun := DirectionalLight3D.new()
	sun.basis = Basis.looking_at(Vector3(0.66, -0.66, 0.36), Vector3.UP)
	sun.light_color = Color(1.0, 0.86, 0.62)
	sun.light_energy = 1.75
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun.directional_shadow_max_distance = 45.0
	add_child(sun)


## Entre os paredoes so se ve ceu: bastam umas agulhas de basalto ao longe.
func _mountains() -> void:
	var list: Array = []
	for i in 13:
		var a := PI + (i - 6.0) * 0.27 + rng.randf_range(-0.05, 0.05)
		var r := rng.randf_range(85.0, 115.0)
		var s := rng.randf_range(0.45, 0.75)
		list.append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU) * Basis.from_scale(Vector3(s, s, s)), Vector3(sin(a) * r, -4.0, -75.0 + cos(a) * r)))
	_many(ValeShapes.columns(9, 1, 62.0, 7.0, 0.55, 0), list, 0.0, false)


## Fora do patamar nao ha nada: ninguem ve.
func _backdrop() -> void:
	pass


func _many(m: Mesh, list: Array, reach: float, shade := true) -> MultiMeshInstance3D:
	if list.is_empty():
		return null
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = m
	mm.instance_count = list.size()
	var mid := Vector3.ZERO
	for xf: Transform3D in list:
		mid += xf.origin / list.size()
	for i in list.size():
		mm.set_instance_transform(i, Transform3D(list[i].basis, list[i].origin - mid))
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.position = mid
	mi.visibility_range_end = reach
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if shade else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	return mi


func _show(m: Mesh, at := Transform3D.IDENTITY, shade := true) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = m
	mi.transform = at
	if not shade:
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	return mi


# ------------------------------------------------------------------ agua

## Lamina de agua com borda ondulada; a espuma fica na beira.
func _sheet(at: Vector3, r: float, wob: float, seed_n: int, foam := 0.35) -> void:
	var k := ValeShapes.new()
	k.vert(at, Vector3.UP, Color(1, 0, 0), Vector2.ZERO)
	const N := 36
	for ring in 3:
		for i in N:
			var a := TAU * i / N
			var rr: float = r * [0.55, 0.86, 1.0][ring] * (1.0 + wob * sin(a * 3.0 + seed_n) + wob * 0.6 * sin(a * 5.0 - seed_n))
			k.vert(at + Vector3(sin(a) * rr, 0, cos(a) * rr), Vector3.UP, Color([0.85, 0.35, 0.0][ring], [0.0, foam * 0.35, foam][ring], 0), Vector2.ZERO)
	for i in N:
		k._face(0, 1 + i, 1 + (i + 1) % N, Vector3.UP)
		for ring in 2:
			var a := 1 + ring * N + i
			var b := 1 + ring * N + (i + 1) % N
			k._face(a, b, b + N, Vector3.UP)
			k._face(a, b + N, a + N, Vector3.UP)
	_show(k.mesh(ValeMats.water()), Transform3D.IDENTITY, false)


## Pocos de calcario em degraus: cada um transborda no de baixo.
func _waters() -> void:
	var rim := ValeShapes.new()
	var fall := ValeShapes.new()
	var lime := Color(0.78, 0.68, 0.5, 0.5)
	for i in POOLS.size():
		var q: Array = POOLS[i]
		var c := Vector3(q[0], q[3], q[1])
		_sheet(c, q[2] + 0.1, 0.0, i, 0.4)
		var spill := INF
		if i + 1 < POOLS.size():
			spill = atan2(POOLS[i + 1][0] - q[0], POOLS[i + 1][1] - q[1])
		var line: Array = []
		var wide: Array = []
		for j in 41:
			var a := TAU * j / 40.0
			var low := 1.0 if spill < INF and absf(angle_difference(a, spill)) < 0.62 else 0.0
			var r: float = q[2] + 0.25 + 0.16 * sin(a * 7.0 + i)
			line.append(c + Vector3(sin(a) * r, -0.12 + 0.05 * sin(a * 9.0) - 0.17 * low, cos(a) * r))
			wide.append(0.42 + 0.1 * sin(a * 5.0 + i * 2.0))
		rim.tube(line, wide, 8, lime.lerp(Color(0.62, 0.52, 0.36, 0.5), 0.5 + 0.5 * sin(i * 2.0)), 0.12, i, 0.8)
		if spill == INF:
			continue
		# saia de calcario escorrido e a queda por cima dela
		var next: Array = POOLS[i + 1]
		const M := 12
		for j in M:
			var pts: Array = []
			for a: float in [spill - 0.66 + 1.32 * j / M, spill - 0.66 + 1.32 * (j + 1) / M]:
				var o := Vector3(sin(a), 0, cos(a))
				var bulge := 0.25 * absf(sin(a * 11.0))
				pts.append([c + o * (q[2] + 0.55), Vector3(q[0], next[3] - 0.6, q[1]) + o * (q[2] + 1.35 + bulge), o])
			rim.quad(pts[0][0], pts[1][0], pts[1][1], pts[0][1], pts[0][2] + Vector3.UP * 0.3, lime, Vector2(j * 0.6, 0))
			var f := 1.0 - absf(j - (M - 1) * 0.5) / (M * 0.5)
			if j % 4 == 3 and i % 2 == 0:
				continue  # a agua se abre em fios
			var o0: Vector3 = pts[0][2]
			var o1: Vector3 = pts[1][2]
			var up := Vector3.UP * 0.1
			var ends := [pts[0][0] + up, pts[1][0] + up, pts[1][1] + o1 * 0.3 + Vector3.UP * 0.62, pts[0][1] + o0 * 0.3 + Vector3.UP * 0.62]
			var at := fall.v.size()
			for t in 4:
				fall.vert(ends[t], o0, Color(0, 0.0 if t < 2 else 1.0, 0, minf(f * 2.6, 1.0)), Vector2(j + (1 if t in [1, 2] else 0), 0.0 if t < 2 else c.y - next[3]))
			fall.ix.append_array([at, at + 1, at + 2, at, at + 2, at + 3])
			_foam_at.append(Vector3(ends[2].x, next[3] + 0.02, ends[2].z))
	_show(rim.mesh(ValeMats.masonry()))
	_show(fall.mesh(ValeMats.fall()), Transform3D.IDENTITY, false)
	# espuma onde a agua bate
	var foam := ValeShapes.new()
	for p in _foam_at:
		var o := foam.v.size()
		foam.vert(p, Vector3.UP, Color(0.2, 1.0, 0), Vector2.ZERO)
		for i in 8:
			var a := TAU * i / 8.0
			foam.vert(p + Vector3(sin(a), 0, cos(a)) * 0.75, Vector3.UP, Color(0.2, 0.25, 0), Vector2.ZERO)
		for i in 8:
			foam._face(o, o + 1 + i, o + 1 + (i + 1) % 8, Vector3.UP)
	_show(foam.mesh(ValeMats.water()), Transform3D.IDENTITY, false)
	_sheet(SHALLOW, 2.6, 0.07, 4, 0.2)
	_sheet(LESSON, 1.9, 0.08, 7, 0.15)

var sector := ""
var portal: Portal  # o de volta para a mata
var parts := {"S": [], "W": [], "E": [], "M": [], "N": []}
var _foam_at: Array[Vector3] = []


# ------------------------------------------------------------------ basalto

## Fora da area de andar, a `lo`..`hi` metros da beira.
func _off_path(x: float, z: float, lo: float, hi := INF) -> bool:
	var d := walk_dist(x, z)
	return d > lo and d < hi


func _in_pools(x: float, z: float, grow: float) -> bool:
	for q: Array in POOLS:
		if Vector2(x - q[0], z - q[1]).length() < q[2] + grow:
			return true
	return false


## O chao mais baixo em volta: rocha pousada ali nao fica pendurada na encosta.
func _foot(x: float, z: float, r: float) -> float:
	return minf(minf(ground(x - r, z), ground(x + r, z)), minf(minf(ground(x, z - r), ground(x, z + r)), ground(x, z)))


## Paredoes: uma fila de rochas (ou de colunas, na garganta e no lago) encostada
## na beira de tudo o que se anda. Quem segura o jogador e o terreno em pe por
## tras delas; so os batentes da cauda tem colisao propria.
func _walls() -> void:
	var rocks: Array = []
	for i in 4:
		var k := RockKit.new()
		var tone: Color = [Color(0.46, 0.45, 0.43), Color(0.52, 0.48, 0.42), Color(0.4, 0.41, 0.42), Color(0.48, 0.46, 0.44)][i]
		k.rock(Transform3D(Basis(Vector3.BACK, 0.1 * (i - 1.5)), Vector3(0, 3.4, 0)), Vector3(4.6, 11.0, 3.2), 700 + i * 13, tone, 0.75, 4)
		var m := k.mesh()
		m.surface_set_material(0, ValeMats.crag())
		rocks.append(m)
	var pillars: Array = []
	for i in 3:
		pillars.append(ValeShapes.columns(20 + i, 1, 9.0, 0.82, 0.3, 1))
	var sets := {}
	var put := func(kind: String, i: int, x: float, y: float, z: float, yaw: float, size: Vector3) -> void:
		var key := "%s/%d/%s/%d/%d" % [kind, i, sector_of(x, z), floori(x / 22.0), floori(z / 22.0)]
		if not sets.has(key):
			sets[key] = []
		sets[key].append(Transform3D(Basis(Vector3.UP, yaw) * Basis.from_scale(size), Vector3(x, y, z)))
	# batentes da passagem fechada pela cauda, e as duas agulhas do altar
	for q: Array in [[-4.9, -44.8, 1.0, 1.35], [5.0, -44.2, 1.05, 1.5], [-5.2, -48.4, 0.95, 1.2], [5.6, -48.0, 0.95, 1.2], [-6.6, -121.0, 1.2, 1.7], [6.8, -121.4, 1.25, 1.9]]:
		put.call("c", 0, q[0], _foot(q[0], q[1], 1.0), q[1], q[0], Vector3(q[2], q[3], q[2]))
		if q[1] > -50.0:
			_solid_round(Vector3(q[0], ground(0, q[1]) - 1.0, q[1]), 2.1 * q[2], 9.0)
	var spots: Array[Vector2] = [Vector2(-4.9, -44.8), Vector2(5.0, -44.2), Vector2(-5.2, -48.4), Vector2(5.6, -48.0), Vector2(-6.6, -121.0), Vector2(6.8, -121.4)]
	for t in 26000:
		var x := rng.randf_range(-52, 48)
		var z := rng.randf_range(-128, -4)
		var d := walk_dist(x, z)
		for q: Array in POOLS:
			d = minf(d, Vector2(x - q[0], z - q[1]).length() - q[2] - 2.7)
		if d < 1.55 or d > 2.3 or absf(x) < 5.4 and z > -7.5:
			continue
		var gorge := absf(x) < 9.5 and z < -40.0 or z < -76.0
		var close := false
		for o in spots:
			if o.distance_squared_to(Vector2(x, z)) < (6.8 if gorge else 8.4):
				close = true
				break
		if close:
			continue
		spots.append(Vector2(x, z))
		var i := rng.randi()
		var s := rng.randf_range(0.88, 1.12)
		var out := Vector2(walk_dist(x + 1.0, z) - walk_dist(x - 1.0, z), walk_dist(x, z + 1.0) - walk_dist(x, z - 1.0)).normalized()
		var y := minf(ground(x - out.x * 2.4, z - out.y * 2.4), ground(x - out.x * 1.6, z - out.y * 1.6))  # o piso em frente
		if gorge:
			# do lado do poente mais baixas: o sol da tarde entra no disco
			var tall := rng.randf_range(0.95, 1.4) * (0.8 if z < -76.0 and x < 6.0 else 1.0)
			put.call("c", i % 3, x + out.x * 0.5, y, z + out.y * 0.5, rng.randf() * TAU, Vector3(s, tall, s))
		else:
			put.call("r", i % 4, x, y, z, atan2(out.x, out.y) + PI * (i / 4 % 2) + rng.randf_range(-0.25, 0.25), Vector3(s, rng.randf_range(0.82, 1.12), s))
	for key: String in sets:
		var i := int(key.get_slice("/", 1))
		_many(rocks[i] if key[0] == "r" else pillars[i], sets[key], 0.0)


# ------------------------------------------------------------------ secoes

static func sector_of(x: float, z: float) -> String:
	if z < -76.0 and absf(x) < 26.0:
		return "N"
	if z < -41.5 and absf(x) < 10.0:
		return "M"
	if z > -42.0 and absf(x) < 13.0:
		return "S"
	return "W" if x < 0.0 else "E"


## Guarda cada desenho na secao onde fica. O chao e as agulhas ao longe nao.
func _sort() -> void:
	for n in find_children("*", "GeometryInstance3D", true, false):
		var g := n as GeometryInstance3D
		if g is Label3D or g.get_parent() != self:
			continue
		var c: Vector3 = g.global_transform * g.get_aabb().get_center()
		if g.get_aabb().size.x > 60.0 or c.z < -130.0:
			continue
		(parts[sector_of(c.x, c.z)] as Array).append(g)


func _see(id: String) -> void:
	sector = id
	for k: String in parts:
		var on: bool = k in String(SEES[id])
		for g: GeometryInstance3D in parts[k]:
			g.visible = on


func _process(_delta: float) -> void:
	var cam := get_viewport().get_camera_3d()
	if cam:
		var id := sector_of(cam.global_position.x, cam.global_position.z)
		if id != sector:
			_see(id)


# ------------------------------------------------------------------ lago e altar

func _lake() -> void:
	# anel de agua rasa
	var k := ValeShapes.new()
	const N := 72
	for ring: Array in [[DISK - 0.4, 0.1, 0.5], [DISK + 0.5, 0.5, 0.12], [MOAT - 0.8, 0.9, 0.1], [MOAT + 1.0, 0.1, 0.45]]:
		for i in N:
			var a := TAU * i / N
			k.vert(LAGO + Vector3(sin(a) * ring[0], -0.17, cos(a) * ring[0]), Vector3.UP, Color(ring[1], ring[2], 0), Vector2.ZERO)
	for ring in 3:
		for i in N:
			var a := ring * N + i
			var b := ring * N + (i + 1) % N
			k._face(a, b, b + N, Vector3.UP)
			k._face(a, b + N, a + N, Vector3.UP)
	_show(k.mesh(ValeMats.water()), Transform3D.IDENTITY, false)
	# disco: placas de rocha polida com fissuras de verdade entre elas
	var s := ValeShapes.new()
	var dark := Color(0.33, 0.32, 0.34, 0.0)
	var pts: Array[Vector2] = [Vector2.ZERO]
	for q: Array in [[6, DISK * 0.33, 0.2], [10, DISK * 0.64, 0.5], [14, DISK * 0.91, 0.1]]:
		for i in int(q[0]):
			var a: float = TAU * i / float(q[0]) + q[2] + rng.randf_range(-0.14, 0.14)
			pts.append(Vector2(sin(a), cos(a)) * (q[1] + rng.randf_range(-0.9, 0.9)))
	for i in pts.size():
		var cell := PackedVector2Array()
		for j in 48:
			var a := TAU * j / 48.0
			cell.append(Vector2(sin(a), cos(a)) * DISK)
		for j in pts.size():  # corta pela metade do caminho ate cada vizinha
			if j == i or cell.is_empty():
				continue
			var nn := (pts[j] - pts[i]).normalized()
			var mid := (pts[i] + pts[j]) * 0.5 - nn * 0.028
			var keep := PackedVector2Array()
			for v0 in cell.size():
				var a := cell[v0]
				var b := cell[(v0 + 1) % cell.size()]
				var da := (a - mid).dot(nn)
				var db := (b - mid).dot(nn)
				if da <= 0.0:
					keep.append(a)
				if (da < 0.0) != (db < 0.0):
					keep.append(a.lerp(b, da / (da - db)))
			cell = keep
		var tone := rng.randf_range(0.86, 1.12)
		var col := Color(dark.r * tone, dark.g * tone, dark.b * tone, 0.0)
		var up := rng.randf_range(0.0, 0.025)
		var o := s.v.size()
		var turn := rng.randf() * TAU
		for v0 in cell:
			s.vert(LAGO + Vector3(v0.x, 0.02 + up, v0.y), Vector3.UP, col, v0.rotated(turn))
		for v0 in range(1, cell.size() - 1):
			s._face(o, o + v0, o + v0 + 1, Vector3.UP)
	# leito das fissuras e parede do disco
	for i in N:
		var a := TAU * i / N
		var b := TAU * (i + 1) / N
		var pa := LAGO + Vector3(sin(a), 0, cos(a)) * DISK
		var pb := LAGO + Vector3(sin(b), 0, cos(b)) * DISK
		var o := s.v.size()
		for q: Vector3 in [LAGO + Vector3.DOWN * 0.05, pa + Vector3.DOWN * 0.05, pb + Vector3.DOWN * 0.05]:
			s.vert(q, Vector3.UP, Color(0.08, 0.08, 0.085, 0.0), Vector2(q.x, q.z))
		s._face(o, o + 1, o + 2, Vector3.UP)
		s.quad(pa + Vector3.UP * 0.03, pb + Vector3.UP * 0.03, pb + Vector3.DOWN, pa + Vector3.DOWN, pa - LAGO, dark, Vector2(i, 0))
	var pave := Color(0.6, 0.56, 0.48, 0.3)
	# meio-fio de pedra por fora e por dentro da agua, aberto nas passagens
	for ring: Array in [[DISK + 0.02, 0.5, 0.16, 50], [MOAT + 0.7, 0.95, 0.34, 48]]:
		var count: int = ring[3]
		for i in count:
			var a := TAU * (i + 0.5) / count
			var at: Vector3 = LAGO + Vector3(sin(a), 0, cos(a)) * float(ring[0])
			if absf(at.x) < BRIDGE + 0.35:
				continue
			var t := rng.randf_range(0.85, 1.1)
			s.box(Transform3D(Basis(Vector3.UP, a + rng.randf_range(-0.03, 0.03)), at + Vector3.UP * (ring[2] * 0.5 - 0.22 + rng.randf_range(-0.03, 0.03))), Vector3(TAU * ring[0] / count * 0.95, 0.5 + ring[2], ring[1]), Color(pave.r * t, pave.g * t, pave.b * t, pave.a))
	# passagens secas, ao sul e ao norte
	for dir: float in [1.0, -1.0]:
		for i in 5:
			var z := LAGO.z + dir * (DISK + 0.05 + i * 0.86)
			for j in 2:
				var t := rng.randf_range(0.85, 1.1)
				var split := 0.35 * (1 if i % 2 else -1)
				var w := BRIDGE + (split if j else -split)
				var x := (-BRIDGE + w * 0.5) if j == 0 else (BRIDGE - w * 0.5)
				s.box(Transform3D(Basis.IDENTITY, Vector3(x, LAGO.y - 0.24, z)), Vector3(w - 0.03, 0.55, 0.83), Color(pave.r * t, pave.g * t, pave.b * t, 0.2))
		for side: float in [-1.0, 1.0]:  # marcos baixos na boca da passagem
			s.box(Transform3D(Basis(Vector3.UP, 0.06 * side), Vector3(side * (BRIDGE + 0.42), LAGO.y + 0.28, LAGO.z + dir * (MOAT + 0.7))), Vector3(0.75, 1.15, 0.9), pave)
			_solid(Transform3D.IDENTITY, Vector3(0.75, 1.15, 0.9), Vector3(side * (BRIDGE + 0.42), LAGO.y + 0.28, LAGO.z + dir * (MOAT + 0.7)))
		_solid(Transform3D.IDENTITY, Vector3(BRIDGE * 2.0, 1.0, 4.2 if dir > 0.0 else 5.2), Vector3(0, LAGO.y - 0.47, LAGO.z + dir * (DISK + (1.4 if dir > 0.0 else 1.9))))
	_show(s.mesh(ValeMats.masonry()))
	# o disco, com a beira em rampa: quem cai na agua rasa sai andando
	var hull := PackedVector3Array()
	for i in 32:
		var a := TAU * i / 32.0
		hull.append(LAGO + Vector3(sin(a) * DISK, 0.04, cos(a) * DISK))
		hull.append(LAGO + Vector3(sin(a) * (DISK + 1.3), -0.6, cos(a) * (DISK + 1.3)))
	var cs := CollisionShape3D.new()
	var shape := ConvexPolygonShape3D.new()
	shape.points = hull
	cs.shape = shape
	var body := StaticBody3D.new()
	body.add_child(cs)
	add_child(body)


func _altar() -> void:
	var s := ValeShapes.new()
	var pave := Color(0.62, 0.58, 0.5, 0.3)
	const STEPS := 15
	var a := Vector3(0, LAGO.y, STAIR.x)
	var b := Vector3(0, ALTAR.y, STAIR.y)
	for i in STEPS:
		var f := (i + 1.0) / STEPS
		var p := a.lerp(b, (i + 0.5) / STEPS)
		var t := rng.randf_range(0.86, 1.1)
		s.box(Transform3D(Basis(Vector3.UP, rng.randf_range(-0.02, 0.02)), Vector3(rng.randf_range(-0.05, 0.05), lerpf(a.y, b.y, f) - 0.55, p.z)), Vector3(3.5 + rng.randf_range(-0.15, 0.15), 1.1, 0.56), Color(pave.r * t, pave.g * t, pave.b * t, pave.a))
	s.box(Transform3D(Basis.IDENTITY, Vector3(0, LAGO.y - 0.27, STAIR.x + 0.3)), Vector3(3.7, 0.55, 1.4), pave)
	# rampa lisa por baixo do passo
	var mid := (a + b) * 0.5
	var long := a.distance_to(b)
	_solid(Transform3D(Basis(Vector3.RIGHT, atan2(b.y - a.y, a.z - b.z)), mid + Vector3.DOWN * 0.42), Vector3(3.5, 1.0, long + 0.6), Vector3.ZERO)
	# patamar de lajes
	for i in 5:
		for j in 4:
			var at := Vector3(-3.2 + i * 1.6 + 0.4 * (j % 2), 0, STAIR.y - 1.0 - j * 1.2)
			if Vector2(at.x, at.z + 119.0).length() > 4.0:
				continue
			var t := rng.randf_range(0.8, 1.05)
			s.box(Transform3D(Basis(Vector3.UP, rng.randf_range(-0.05, 0.05)), Vector3(at.x, ground(at.x, at.z) - 0.1, at.z)), Vector3(1.5, 0.3, 1.2), Color(pave.r * t, pave.g * t, pave.b * t, 0.6))
	# a laje clara, de uma peca so, em dois apoios
	var y := ground(ALTAR.x, ALTAR.z) + 0.05
	var pale := Color(0.86, 0.82, 0.72, 0.0)
	s.box(Transform3D(Basis(Vector3.BACK, 0.012), Vector3(0, y + 0.94, ALTAR.z)), Vector3(2.7, 0.24, 1.1), pale)
	s.box(Transform3D(Basis.IDENTITY, Vector3(0, y + 0.8, ALTAR.z)), Vector3(2.4, 0.1, 0.9), pale.darkened(0.15))
	for x: float in [-0.85, 0.85]:
		s.box(Transform3D(Basis(Vector3.UP, x * 0.05), Vector3(x, y + 0.36, ALTAR.z)), Vector3(0.42, 0.86, 0.8), pale.darkened(0.2))
	_solid(Transform3D.IDENTITY, Vector3(2.7, 1.1, 1.1), Vector3(0, y + 0.52, ALTAR.z))
	_show(s.mesh(ValeMats.masonry()))
	# o pergaminho, enrolado em pele antiga
	var roll := ValeShapes.new()
	var c := Vector3(0, y + 1.15, ALTAR.z)
	roll.tube([c + Vector3(-0.42, 0, 0.03), c, c + Vector3(0.42, 0, -0.03)], [0.075, 0.08, 0.075], 12, Color(0.84, 0.74, 0.52, 0.0))
	for x: float in [-0.47, 0.47]:
		roll.tube([c + Vector3(x - 0.06, 0, -x * 0.07), c + Vector3(x + 0.06, 0, -x * 0.07)], [0.05, 0.05], 8, Color(0.3, 0.17, 0.09, 0.0))
	_show(roll.mesh(ValeMats.bark()))
	var glow := OmniLight3D.new()  # a laje guarda a luz da tarde
	glow.position = Vector3(0, y + 3.2, ALTAR.z + 1.6)
	glow.light_color = Color(1.0, 0.84, 0.58)
	glow.light_energy = 1.3
	glow.omni_range = 9.0
	add_child(glow)
	var wrap: Array = []
	for i in 15:
		var f := i / 14.0
		wrap.append(c + Vector3(lerpf(-0.3, 0.32, f), 0.1 * cos(f * 12.0), 0.1 * sin(f * 12.0)))
	wrap.append(c + Vector3(0.5, -0.06, 0.34))
	_show(ValeShapes.skin(wrap, 0.045), Transform3D.IDENTITY, false)


## Assentado no chao, inclinado como ele.
func _lay(x: float, z: float, e := 0.8) -> Transform3D:
	var up := Vector3(ground(x - e, z) - ground(x + e, z), 2.0 * e, ground(x, z - e) - ground(x, z + e)).normalized()
	return Transform3D(Basis(Quaternion(Vector3.UP, up)), Vector3(x, ground(x, z), z))


# ------------------------------------------------------------------ raizes e abrigo

func _roots() -> void:
	var base := ground(TREE.x, TREE.z)
	var made := ValeShapes.elder(func(x: float, z: float) -> float: return (ground(TREE.x + x * TREE_SIZE, TREE.z + z * TREE_SIZE) - base) / TREE_SIZE)
	_show(made[0], Transform3D(Basis.from_scale(Vector3.ONE * TREE_SIZE), Vector3(TREE.x, base, TREE.z)))
	_solid_round(Vector3(TREE.x, base - 0.5, TREE.z), 1.7, 8.0)
	for q: Array in made[1]:
		_solid_round(Vector3(TREE.x + q[0].x * TREE_SIZE, base - 0.4, TREE.z + q[0].z * TREE_SIZE), q[1] * TREE_SIZE, 0.95)
	# arcos de raiz por cima da subida da direita
	var k := ValeShapes.new()
	var bark := Color(0.4, 0.29, 0.2, 0.55)
	for q: Array in [[Vector2(16.5, -32.2), Vector2(0.96, -0.27), 4.4], [Vector2(24.6, -36.0), Vector2(0.82, -0.58), 4.8], [Vector2(29.6, -42.0), Vector2(0.36, -0.93), 4.6]]:
		var dir: Vector2 = (q[1] as Vector2).normalized()
		var side := Vector3(-dir.y, 0, dir.x)
		var c := Vector3(q[0].x, 0, q[0].y)
		for twin in 2:
			var pts: Array = []
			for f: float in [-1.25, -1.0, -0.72, 0.0, 0.7, 1.0, 1.3]:
				var p: Vector3 = c + side * f * 2.9 + Vector3(dir.x, 0, dir.y) * (sin(f * 2.4 + twin * 2.0) * 0.55 + twin * 0.4)
				var y0 := ground(p.x, p.z)
				var lift: float = q[2] * sqrt(maxf(1.0 - f * f * 0.62, 0.0)) * (1.0 - twin * 0.1)
				p.y = (ground(c.x, c.z) + lift) if absf(f) < 0.95 else y0 + (0.9 if absf(f) < 1.1 else -0.6)
				pts.append(p)
			var line := ValeShapes.curve(pts, 4)
			var wide: Array = []
			for i in line.size():
				wide.append((0.34 + 0.24 * absf(i / float(line.size() - 1) * 2.0 - 1.0)) * (1.0 - twin * 0.35))
			k.tube(line, wide, 8, bark.darkened(0.12 * twin), 0.14, int(c.x) + twin * 9)
		for f: float in [-1.0, 1.0]:
			var p: Vector3 = c + side * f * 2.9
			_solid_round(Vector3(p.x, ground(p.x, p.z) - 0.5, p.z), 0.4, 3.0)
	# o tronco rachado, na beira da luta
	var log_at := Vector3(35.2, ground(35.2, -49.5) + 0.42, -49.5)
	k.tube([log_at + Vector3(-1.2, 0.0, -2.4), log_at + Vector3(0, 0.12, 0), log_at + Vector3(0.9, 0.35, 2.5)], [0.5, 0.46, 0.38], 10, bark, 0.16, 5)
	k.tube([log_at + Vector3(0.9, 0.35, 2.5), log_at + Vector3(1.5, 1.4, 3.2)], [0.3, 0.05], 6, bark.lightened(0.15), 0.2, 6)
	_solid(Transform3D(Basis(Vector3.UP, 0.4), log_at), Vector3(0.95, 0.95, 5.2), Vector3.ZERO)
	_show(k.mesh(ValeMats.bark()))
	# degraus de pedra na subida
	var s := ValeShapes.new()
	for i in EAST.size() - 1:
		var a: Vector4 = EAST[i]
		var b: Vector4 = EAST[i + 1]
		var n := int(Vector2(a.x, a.y).distance_to(Vector2(b.x, b.y)) / 1.15)
		for j in n:
			if i == 0 and j < 7:
				continue
			var p := Vector2(a.x, a.y).lerp(Vector2(b.x, b.y), (j + 0.5) / n)
			if Vector2(p.x - 29.0, p.y + 54.0).length() < 9.5 or rng.randf() < 0.18:
				continue
			var yaw := atan2(b.x - a.x, b.y - a.y)
			var t := rng.randf_range(0.75, 1.0)
			s.box(_lay(p.x, p.y, 0.6) * Transform3D(Basis(Vector3.UP, yaw + rng.randf_range(-0.12, 0.12)), Vector3(0, -0.08, 0)), Vector3(rng.randf_range(1.5, 2.3), 0.24, 0.46), Color(0.4 * t, 0.37 * t, 0.33 * t, 0.42))
	_show(s.mesh(ValeMats.masonry()))


func _shelter() -> void:
	var wood := ValeShapes.new()
	var old := Color(0.44, 0.34, 0.24, 0.15)
	var c := SHELTER + Vector3(1.6, 0, -2.4)
	var tops: Array = []
	for q: Array in [[-1.9, 1.3, 2.2], [1.9, 1.3, 2.15], [-1.9, -1.2, 3.0], [1.9, -1.2, 2.95]]:
		var p := c + Vector3(q[0], 0, q[1])
		p.y = ground(p.x, p.z)
		wood.tube([p + Vector3.DOWN * 0.4, p + Vector3(0.05, q[2], 0)], [0.09, 0.07], 7, old, 0.1, int(q[0]))
		tops.append(p + Vector3(0.05, q[2], 0))
		_solid_round(p, 0.12, q[2])
	for e: Array in [[0, 1], [2, 3], [0, 2], [1, 3]]:
		var d: Vector3 = (tops[e[1]] - tops[e[0]]).normalized() * 0.3
		wood.tube([tops[e[0]] - d, tops[e[1]] + d], [0.06, 0.055], 6, old.darkened(0.1))
	# pano gasto, com barriga, preso nas quatro pontas
	var cloth := ValeShapes.new()
	var tone := Color(0.66, 0.57, 0.42, 0.0)
	const N := 8
	for j in N + 1:
		for i in N + 1:
			var u := i / float(N)
			var w := j / float(N)
			var p: Vector3 = (tops[0] as Vector3).lerp(tops[1], u).lerp((tops[2] as Vector3).lerp(tops[3], u), w)
			p += Vector3((u - 0.5) * 0.5, 0.07 - 0.24 * sin(PI * u) * sin(PI * w), -(w - 0.5) * 0.6)
			cloth.vert(p, Vector3(0, 1, 0.3).normalized(), tone.darkened(0.18 * absf(sin(u * 9.0 + w * 3.0))), Vector2(u * 4, w * 3))
	for j in N:
		for i in N:
			if (i == 6 and j == 5) or (i == 2 and j == 2):
				continue  # rasgos
			var a := j * (N + 1) + i
			for up: float in [1.0, -1.0]:
				cloth._face(a, a + 1, a + N + 2, Vector3.UP * up)
				cloth._face(a, a + N + 2, a + N + 1, Vector3.UP * up)
	_show(cloth.mesh(ValeMats.bark()))
	# poste de treino: riscos de golpes, braco cruzado, a tira de pano e a marca
	var post := SHELTER + Vector3(-1.5, 0, 0.6)
	post.y = ground(post.x, post.z)
	wood.tube([post + Vector3.DOWN * 0.5, post + Vector3.UP * 1.95], [0.15, 0.135], 9, old.darkened(0.08), 0.08, 2)
	wood.tube([post + Vector3(-0.62, 1.42, 0.02), post + Vector3(0.62, 1.38, -0.02)], [0.055, 0.05], 7, old)
	wood.tube([post + Vector3(0, 0.85, 0.05), post + Vector3(0.12, 0.8, 0.6)], [0.05, 0.04], 6, old)
	for i in 7:
		var y := 0.75 + i * 0.13
		wood.box(Transform3D(Basis(Vector3.BACK, 0.35 - 0.16 * (i % 4)), post + Vector3(0, y, 0.142)), Vector3(0.17, 0.02, 0.012), Color(0.72, 0.6, 0.42, 0.0))
	_solid_round(post, 0.2, 2.0)
	var bench := SHELTER + Vector3(1.4, 0, -2.6)
	bench.y = ground(bench.x, bench.z)
	wood.box(Transform3D(Basis(Vector3.UP, 0.1), bench + Vector3.UP * 0.44), Vector3(1.7, 0.08, 0.36), old.lightened(0.06))
	for x: float in [-0.65, 0.65]:
		wood.box(Transform3D(Basis(Vector3.UP, 0.1), bench + Vector3(x, 0.2, 0)), Vector3(0.1, 0.44, 0.3), old.darkened(0.15))
	_solid(Transform3D(Basis(Vector3.UP, 0.1), bench), Vector3(1.7, 0.5, 0.4), Vector3.UP * 0.25)
	_show(wood.mesh(ValeMats.bark()))
	# a tira sem cor e a marca do cla, entalhada num disco de madeira clara
	var rag := ValeShapes.new()
	var red := ValeShapes.lin(Color(0.5, 0.36, 0.33), 0.0)
	for i in 6:
		var y0 := 1.62 - i * 0.13
		var o := rag.v.size()
		for q: Array in [[-0.05, 0], [0.05, 0], [0.05, 1], [-0.05, 1]]:
			var y: float = y0 - 0.13 * q[1]
			var s: float = (i + q[1]) / 6.0
			rag.vert(post + Vector3(-0.5 + q[0] + 0.03 * sin(s * 5.0), y - 0.16, 0.07 + s * 0.07), Vector3.BACK, Color(red.r, red.g, red.b, s), Vector2.ZERO)
		rag.ix.append_array([o, o + 1, o + 2, o, o + 2, o + 3])
	var mark := ValeShapes.lin(Color(0.16, 0.1, 0.07))
	for i in 24:  # anel e tres garras
		var a := TAU * i / 24.0
		var b := TAU * (i + 1) / 24.0
		var o := rag.v.size()
		for q: Array in [[a, 0.085], [b, 0.085], [b, 0.1], [a, 0.1]]:
			rag.vert(post + Vector3(sin(q[0]) * q[1], 1.72 + cos(q[0]) * q[1], 0.158), Vector3.BACK, mark, Vector2.ZERO)
		rag.ix.append_array([o, o + 1, o + 2, o, o + 2, o + 3])
	for i in 3:
		var a := TAU * i / 3.0
		var o := rag.v.size()
		for q: Vector2 in [Vector2(-0.35, 0.02), Vector2(0.35, 0.02), Vector2(0.12, 0.078)]:
			rag.vert(post + Vector3(sin(a + q.x) * q.y, 1.72 + cos(a + q.x) * q.y, 0.16), Vector3.BACK, mark, Vector2.ZERO)
		rag.ix.append_array([o, o + 1, o + 2])
	_show(rag.mesh(ValeMats.plant()), Transform3D.IDENTITY, false)


# ------------------------------------------------------------------ chegada e peles

## Duas rochas que guardam o portal, uma de cada lado do vao. A frente e +z.
## Serve aqui e na mata A22. Devolve a malha e as caixas [centro, tamanho].
static func cleft() -> Array:
	var k := RockKit.new()
	k.rock(Transform3D(Basis(Vector3.BACK, 0.05), Vector3(-3.5, 1.75, -0.2)), Vector3(3.3, 5.0, 2.7), 811, Color(0.4, 0.38, 0.36), 0.6, 8)
	k.rock(Transform3D(Basis(Vector3.BACK, -0.03), Vector3(3.8, 2.1, -0.3)), Vector3(3.9, 6.0, 3.1), 823, Color(0.68, 0.55, 0.38), 0.55, 8)
	k.rock(Transform3D(Basis(Vector3.UP, 0.4), Vector3(4.9, 0.25, 1.75)), Vector3(2.0, 1.2, 1.5), 31, Color(0.46, 0.43, 0.39), 0.7, 5, false)
	k.rock(Transform3D(Basis(Vector3.UP, 1.1), Vector3(-4.7, 0.1, 1.3)), Vector3(1.6, 1.1, 1.3), 37, Color(0.42, 0.4, 0.37), 0.7, 5, false)
	for q: Array in [[-1.75, 0.35, 41], [1.8, -0.3, 43], [-1.5, -0.6, 45], [1.55, 0.55, 49]]:  # calcos no pe do anel
		k.rock(Transform3D(Basis(Vector3.UP, q[0] * 2.0), Vector3(q[0], 0.12, q[1])), Vector3(0.9, 0.75, 0.75), q[2], Color(0.5, 0.46, 0.4), 0.6, 4)
	var m := k.mesh()
	m.surface_set_material(0, ValeMats.crag())
	return [m, [[Vector3(-3.5, 1.75, -0.2), Vector3(3.1, 5.0, 2.4)], [Vector3(3.8, 2.1, -0.3), Vector3(3.7, 6.0, 2.8)]]]


## A muda em S que cai da rocha maior ate as folhas (3 m).
static func hung_skin() -> ArrayMesh:
	return ValeShapes.skin([Vector3(2.7, 4.8, 0.8), Vector3(3.0, 4.35, 1.6), Vector3(3.5, 3.4, 1.66), Vector3(4.2, 2.75, 1.56), Vector3(3.8, 1.9, 1.66), Vector3(3.2, 1.25, 1.78), Vector3(3.5, 0.55, 2.0), Vector3(4.0, 0.16, 2.6), Vector3(4.5, 0.1, 3.1)], 0.2)


func _arrival() -> void:
	var made := cleft()
	var at := Transform3D(Basis(Vector3.UP, PI), Vector3(RETURN.x, ground(RETURN.x, RETURN.z) - 0.2, RETURN.z + 1.2))
	_show(made[0], at)
	for b: Array in made[1]:
		_solid(at, b[1], b[0])
	_show(ValeShapes.skin([Vector3(-3.0, 3.9, 0.8), Vector3(-3.1, 3.2, 1.3), Vector3(-3.4, 2.2, 1.42), Vector3(-3.1, 1.3, 1.52)], 0.08), at, false)
	portal = Portal.put(self, Transform3D(Basis(Vector3.UP, PI), Vector3(RETURN.x, ground(RETURN.x, RETURN.z + 1.2), RETURN.z + 1.2)))
	# rochas soltas pelo vale: clareira, pocos, beira dos caminhos
	var k := RockKit.new()
	k.rock(Transform3D(Basis(Vector3.UP, 0.3), Vector3(-2.4, ground(-2.4, -15.8) + 0.55, -15.8)), Vector3(0.95, 1.9, 0.7), 5, Color(0.6, 0.57, 0.5), 0.5, 6)  # marco
	_solid_round(Vector3(-2.4, ground(-2.4, -15.8), -15.8), 0.4, 1.4)
	for id: String in ["V5", "V6"]:  # pedra de descanso, chata
		var p: Vector3 = RESTS[id]
		p.y = ground(p.x, p.z)
		k.rock(Transform3D(Basis(Vector3.UP, 0.5), p + Vector3.UP * 0.16), Vector3(1.9, 0.62, 1.3), 91, Color(0.62, 0.58, 0.5), 0.35, 6)
		_solid(Transform3D(Basis(Vector3.UP, 0.5), p), Vector3(1.8, 0.45, 1.2), Vector3.UP * 0.22)
	# a pedra das duas cavidades, ao lado da cauda
	var o := Vector3(SOCKET.x, ground(SOCKET.x, SOCKET.y), SOCKET.y)
	k.rock(Transform3D(Basis(Vector3.UP, 0.35), o + Vector3.UP * 0.5), Vector3(1.7, 1.5, 1.1), 64, Color(0.5, 0.48, 0.45), 0.3, 6)
	_solid(Transform3D(Basis(Vector3.UP, 0.35), o), Vector3(1.6, 1.3, 1.0), Vector3.UP * 0.6)
	for t in 260:  # pedras soltas no pe dos paredoes
		var x := rng.randf_range(-40, 42)
		var z := rng.randf_range(-76, -9)
		var d := walk_dist(x, z)
		if d < -0.9 or d > -0.1 or _in_pools(x, z, 1.0) or rng.randf() > 0.7:
			continue
		var s := rng.randf_range(0.3, 0.75)
		k.rock(Transform3D(Basis(Vector3.UP, rng.randf() * TAU), Vector3(x, ground(x, z) + s * 0.12, z)), Vector3(s * 1.4, s, s * 1.1), t + 7, Color(0.56, 0.49, 0.38) if x < -18.0 else Color(0.43, 0.42, 0.42), 0.75, 2, false)
	_show(k.mesh())
	# as cavidades em forma de escama
	var cav := ValeShapes.new()
	var face := Transform3D(Basis(Vector3.UP, 0.35), o)
	for i in 2:
		var col := ValeShapes.lin(Color(0.12, 0.11, 0.1))
		var c := face * Vector3(-0.2 + i * 0.36, 0.82 - i * 0.42, 0.6)
		var b0 := cav.v.size()
		for q: Vector2 in [Vector2(0, 0.22), Vector2(0.14, 0.05), Vector2(0.1, -0.12), Vector2(0, -0.2), Vector2(-0.1, -0.12), Vector2(-0.14, 0.05)]:
			cav.vert(c + face.basis * Vector3(q.x, q.y, 0), face.basis.z, col, Vector2.ZERO)
		cav.ix.append_array([b0, b0 + 1, b0 + 2, b0, b0 + 2, b0 + 3, b0, b0 + 3, b0 + 4, b0, b0 + 4, b0 + 5])
	_show(cav.mesh(ValeMats.plant()), Transform3D.IDENTITY, false)


## Mudas pelo caminho, sempre onde contam alguma coisa.
func _skins() -> void:
	var y := LESSON.y + 0.05
	var o0 := Vector3(LESSON.x, y, LESSON.z)
	_show(ValeShapes.skin([o0 + Vector3(-1.0, 0, 1.0), o0 + Vector3(-0.4, 0.04, 0.4), o0, o0 + Vector3(0.5, 0.05, 0.2), o0 + Vector3(0.9, 0, -0.4), o0 + Vector3(0.7, 0, -1.0)], 0.07), Transform3D.IDENTITY, false)
	for q: Array in [[Vector3(-4.6, 0, -65), 0.4], [Vector3(4.4, 0, -70), 2.6], [Vector3(22.4, 0, -51), 0.9]]:
		var at: Vector3 = q[0]
		at.y = ground(at.x, at.z) + 0.1
		_show(ValeShapes.skin([Vector3(-1.0, 0.4, 0), Vector3(-0.5, 0.15, 0.3), Vector3(0, 0.05, 0), Vector3(0.5, 0.06, -0.3), Vector3(1.1, 0.05, 0.1)], 0.12), Transform3D(Basis(Vector3.UP, q[1]), at), false)
	# escamas soltas na margem do lago
	var k := ValeShapes.new()
	for i in 34:
		var a := rng.randf() * TAU
		var p := LAGO + Vector3(sin(a), 0, cos(a)) * rng.randf_range(DISK - 4.0, DISK - 0.7) + Vector3.UP * 0.06
		var s := rng.randf_range(0.07, 0.13)
		var bs := Basis(Vector3.UP, rng.randf() * TAU) * Basis(Vector3.RIGHT, rng.randf_range(-0.2, 0.2))
		var o := k.v.size()
		for q: Vector3 in [Vector3(0, 0, -1), Vector3(0.75, 0.1, 0), Vector3(0, 0, 1.1), Vector3(-0.75, 0.1, 0)]:
			k.vert(p + bs * q * s, Vector3.UP, ValeShapes.lin(Color(0.86, 0.83, 0.76)), Vector2.ZERO)
		k.ix.append_array([o, o + 1, o + 2, o, o + 2, o + 3])
	_show(k.mesh(ValeMats.plant()), Transform3D.IDENTITY, false)


# ------------------------------------------------------------------ mata

const GREEN := [Color(0.27, 0.37, 0.1), Color(0.5, 0.53, 0.15)]
const DEEP := [Color(0.15, 0.25, 0.08), Color(0.28, 0.36, 0.11)]
const RED := [Color(0.5, 0.06, 0.04), Color(0.76, 0.13, 0.06)]
const ORANGE := [Color(0.78, 0.32, 0.04), Color(0.92, 0.52, 0.09)]
const KINDS := {"verde": GREEN, "fundo": DEEP, "rubra": RED, "laranja": ORANGE}


const PATCH := 18.0  # lado do canteiro: pequeno, para o que esta atras da camera nao pesar


func _leaves(groups: Dictionary, x: float, z: float, s: float) -> void:
	_add_group(groups, "folhas", Vector3(x, 0, z), s, Vector3.ONE, PATCH)
	var key := "folhas/%d/%d" % [floori(x / PATCH), floori(z / PATCH)]
	groups[key][-1] = _lay(x, z) * Transform3D(groups[key][-1].basis, Vector3.ZERO)


func _nature() -> void:
	var groups := {}
	# no alto dos paredoes: moitas na beira, que escondem a crista, e arvores atras
	for t in 5200:
		var x := rng.randf_range(-54, 54)
		var z := rng.randf_range(-128, -4)
		var d := walk_dist(x, z)
		if d < 2.3 or d > 6.0 or _in_pools(x, z, 2.6) or Vector2(x - TREE.x, z - TREE.z).length() < 4.5:
			continue
		var east := x > 10.0 and z < -25.0 and z > -84.0
		if d < 4.2:
			if rng.randf() < 0.34:
				_add_group(groups, "moita_rubra" if east and rng.randf() < 0.7 else "moita", Vector3(x, ground(x, z) - 0.2, z), rng.randf_range(0.8, 1.35), Vector3.ONE, 24.0)
			continue
		if rng.randf() > (0.09 if z < -76.0 else 0.17):
			continue
		var kind := "verde" if rng.randf() < 0.55 else "fundo"
		if east:
			kind = "rubra" if rng.randf() < 0.6 else "laranja"
		_add_group(groups, kind + "_longe", Vector3(x, ground(x, z) - 0.4, z), rng.randf_range(0.7, 1.05), Vector3.ONE, 30.0)
	# arvores escolhidas, de perto: na beira das clareiras
	for q: Array in [["verde", -6.4, -29.0, 0.8], ["laranja", 6.6, -30.2, 0.75], ["rubra", 35.6, -58.4, 0.8], ["laranja", 21.6, -49.0, 0.65], ["verde", -23.4, -59.0, 0.8]]:
		_add_group(groups, q[0], Vector3(q[1], ground(q[1], q[2]) - 0.15, q[2]), q[3], Vector3.ONE, 30.0)
		_solid_round(Vector3(q[1], ground(q[1], q[2]) - 0.3, q[2]), 0.35, 4.0)
	# mato baixo, so no pe dos paredoes
	for t in 9000:
		var x := rng.randf_range(-42, 42)
		var z := rng.randf_range(-124, -8)
		var d := walk_dist(x, z)
		if d < -0.75 or d > 0.15 or _in_pools(x, z, 0.4) or Vector2(x, z - LAGO.z).length() < MOAT + 1.4 or absf(x) < 2.6 and (z < -108.0 or z > -9.5):
			continue
		if Vector2(x - SHALLOW.x, z - SHALLOW.z).length() < 2.8 or Vector2(x - LESSON.x, z - LESSON.z).length() < 2.2:
			continue
		var y := ground(x, z)
		var east := x > 10.0 and z < -26.0 and z > -80.0
		var dice := rng.randf()
		if east and dice < 0.4:
			_leaves(groups, x, z, rng.randf_range(0.9, 1.4))
		elif dice < 0.16:
			_add_group(groups, "samambaia", Vector3(x, y - 0.05, z), rng.randf_range(0.6, 1.0) + maxf(d, 0.0) * 0.3, Vector3.ONE, PATCH)
		elif x < 6.0 and dice < 0.24:
			_add_group(groups, "lirio", Vector3(x, y - 0.03, z), rng.randf_range(0.7, 1.1), Vector3.ONE, PATCH)
		elif dice < 0.85:
			_add_group(groups, "capim", Vector3(x, y - 0.03, z), rng.randf_range(0.9, 1.7), Vector3.ONE, PATCH)
	for q: Array in POOLS:  # lirios em volta dos pocos
		for i in 7:
			var a := rng.randf() * TAU
			var p: Vector2 = Vector2(q[0], q[1]) + Vector2(sin(a), cos(a)) * (q[2] + rng.randf_range(0.8, 1.3))
			if not _in_pools(p.x, p.y, 0.6):
				_add_group(groups, "lirio" if i % 3 else "samambaia", Vector3(p.x, ground(p.x, p.y) - 0.03, p.y), rng.randf_range(0.8, 1.2), Vector3.ONE, PATCH)
	for t in 110:  # folhas caidas na clareira da arvore velha
		var a := rng.randf() * TAU
		var p := Vector2(28.0, -56.0) + Vector2(sin(a), cos(a)) * sqrt(rng.randf()) * 10.0
		if walk_dist(p.x, p.y) < 0.0:
			_leaves(groups, p.x, p.y, rng.randf_range(0.9, 1.5))
	var meshes := {"samambaia": ValeShapes.fern(), "lirio": ValeShapes.lily(), "capim": _tuft(2), "folhas": ValeShapes.litter(Color(0.62, 0.2, 0.05), Color(0.85, 0.42, 0.1)),
		"moita": ValeShapes.bush(DEEP[1], GREEN[1]), "moita_rubra": ValeShapes.bush(RED[1], ORANGE[1])}
	var far := {}
	for id: String in KINDS:
		var c: Array = KINDS[id]
		meshes[id] = ValeShapes.tree(hash(id) % 100, 8.5, 3.7, c[0], c[1], 2)
		meshes[id + "_longe"] = ValeShapes.tree(hash(id) % 100, 8.5, 3.7, c[0], c[1], 1)
		far[id] = id + "_longe"
	_plant(groups, meshes, far, ["samambaia", "lirio", "capim", "folhas", "moita", "moita_rubra"] + far.values(),
		{"samambaia": 26.0, "lirio": 28.0, "capim": 22.0, "folhas": 26.0})


## Bruma no fundo e poucos raios de sol: transparencia grande custa no celular.
func _haze() -> void:
	var q := QuadMesh.new()
	q.size = Vector2.ONE
	var mist := _show(q, Transform3D(Basis.from_scale(Vector3(46, 15, 1)), Vector3(0, 14, -128)), false)
	mist.material_override = ValeMats.haze(Color(0.86, 0.9, 0.86, 0.34))
	var ray := ValeMats.haze(Color(1.0, 0.9, 0.62, 0.15), true)
	var down := Vector3(0.66, -0.66, 0.36).normalized()
	for p: Vector3 in [Vector3(-34, 6, -57), Vector3(2, 9, -98)]:
		var side := down.cross(Vector3(0, 0, 1)).normalized()
		var mi := _show(q, Transform3D(Basis(side * 3.5, -down * 20.0, side.cross(-down)), p), false)
		mi.material_override = ray


## Sem tochas, mas o som e o jogo contam com o no.
func _torches() -> void:
	torches = Torches.new()
	add_child(torches)


# ------------------------------------------------------------------ jogo

func dry(c: Vector2i) -> bool:
	return walk_dist(c.x, c.y) < 0.8 and not _in_pools(c.x, c.y, 0.0)


func decks() -> Array[Rect2i]:
	return []


func water_y(_p: Vector3) -> float:
	return -INF


func under_water(_k: float) -> void:
	pass


func room_at(_p: Vector3, _grow := 0.0) -> String:
	return ""


## Codigo do lugar (V1 a V7, X) ou "" no caminho.
func spot_at(p: Vector3) -> String:
	for id: String in zones:
		var q: Vector4 = zones[id]
		if Vector2(p.x - q.x, p.z - q.y).length() < q.z:
			return id
	return ""


func zone_at(_p: Vector3) -> String:
	return ""


func place_name(p: Vector3) -> String:
	return NAMES.get(spot_at(p), "Vale das Serpentes")


func place_at(p: Vector3) -> String:
	if p.x < -13.0:
		return "vale_agua"
	return "vale_raizes" if p.x > 13.0 else "vale_basalto"


func surface_at(p: Vector3) -> String:
	var ra := Vector2(p.x, p.z - LAGO.z).length()
	if ra < MOAT and absf(p.x) > BRIDGE and ra > DISK or Vector2(p.x - SHALLOW.x, p.z - SHALLOW.z).length() < 2.3 or Vector2(p.x - LESSON.x, p.z - LESSON.z).length() < 1.8 or _in_pools(p.x, p.z, 0.0):
		return "molhado"
	if p.z < -76.0 or p.x < -20.0 and p.z < -46.0:
		return "pedra"
	return "terra" if _path_dist(p.x, p.z) < 2.4 or spot_at(p) != "" else "grama"


func sound_spots() -> Array:
	var list: Array = []
	for i: int in [1, 3]:
		list.append(["fonte", Vector3(POOLS[i][0], POOLS[i][3], POOLS[i][1]), 4.0, 30.0, -5.0])
	list.append(["lago", LAGO + Vector3(0, 0, -14), 8.0, 34.0, -10.0])
	return list
