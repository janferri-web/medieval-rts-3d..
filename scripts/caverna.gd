class_name Caverna
extends PedrasAltas
## Caverna das Profundezas: nove regioes de uma mesma gruta, da entrada ao
## portao atras da arena do chefe. Etapa atual: FORMA GERAL, sem decoracao.
##
## A rocha vem pronta de scenes/cave (uma cena por regiao, esculpida por
## tools/cave/sculpt.py). Aqui ficam as construcoes: pontes, plataformas da
## mina, celas, arena e portao. A agua do lago fica na altura 0.

const PLANK := Color(0.4, 0.29, 0.19, 0.6)
const BLOCK := Color(0.5, 0.47, 0.44, 0.5)
const RUST := Color(0.36, 0.25, 0.2, 0.98)
const FLOW := Color(0.62, 0.82, 0.88)
const OX := -98.0  # canto da grade da rocha
const OZ := -152.0
const DECK := 12.2  # andar de cima da mina
const ARENA := Vector3(0, 1.62, -112)

## Celas: [x, lado (1 = norte), aberta].
const CELLS := [[45.0, 1, true], [51.5, 1, false], [58.0, 1, true], [64.5, 1, true], [48.0, -1, true], [54.5, -1, false], [61.0, -1, true]]
## Caminhos principais (x, z), usados nos testes: cada um liga duas regioes.
const TRAILS := {
	"entrada > gruta solar": [[0, 117.5], [6, 108], [-4, 98], [3, 88], [1, 77], [9, 66]],
	"gruta solar > mina": [[9, 66], [5, 73], [-7, 74.5], [-14, 62], [-24, 66], [-31, 60], [-40, 54], [-52, 46]],
	"gruta solar > ametistas": [[9, 66], [8, 54], [2, 46], [6, 38], [2, 30], [1, 22], [3, 8]],
	"gruta solar > prisao": [[9, 66], [14, 60], [26, 63], [35, 56], [43, 50], [56, 50]],
	"mina > ametistas": [[-52, 46], [-48, 50], [-43, 50], [-41.5, 42], [-31, 30], [-24, 20], [-13, 14], [-4, 12], [3, 8]],
	"mina > ninho": [[-52, 46], [-60, 40], [-62, 34], [-69, 27], [-64, 20], [-61, 12], [-60, 2]],
	"ametistas > lago": [[3, 8], [2, -2], [10, -9], [7, -17], [3, -25]],
	"ninho > lago": [[-60, 2], [-55, -10], [-47, -20], [-38, -26], [-27, -36]],
	"prisao > estalactitas": [[56, 50], [68, 48], [77, 43], [75, 34], [66, 25]],
	"estalactitas por leste": [[66, 25], [68, 16], [68, 8], [65, 0], [59, -6]],
	"estalactitas por oeste": [[66, 25], [56.5, 23], [53.5, 14], [51.5, 6], [56, -1.5], [59, -6]],
	"estalactitas > lago (alto)": [[59, -6], [52, -16], [44, -22], [34, -30], [34.5, -45], [30, -57], [20, -64]],
	"margem oeste": [[3, -25], [-13, -25], [-27, -36], [-28.5, -46], [-26, -61.5], [-14, -66], [0, -68]],
	"margem leste": [[3, -25], [15, -25.5], [25, -33], [28, -45], [25, -57], [12, -65.5], [0, -68]],
	"ponte natural e ilha": [[3, -25], [2.6, -33], [0.5, -40], [-2, -44], [-1, -49], [-1, -56], [-1, -64], [0, -68]],
	"camara secreta": [[-28, -48], [-37, -49], [-45, -52]],
	"lago > santuario": [[0, -68], [0, -80], [0, -96], [0, -112]],
	"santuario > saida": [[0, -112], [0, -127], [0, -134], [0, -143]],
	"mina, andar de cima": [[-52, 46], [-61, 43], [-62.5, 45], [-62.5, 54], [-54, 54], [-54, 38], [-45.2, 38], [-45.2, 48]],
	"mina, ponte da vala": [[-59, 42.6], [-63, 42.6], [-71, 42.6], [-75, 46]],
}


## Regioes, na ordem de scenes/cave/CaveMain.tscn.
const REGIONS := ["Entrada", "Gruta Solar", "Mina", "Ametistas", "Prisão", "Estalactites", "Ninho", "Lago", "Santuário"]
## Construcoes que somem junto com a regiao.
const PARTS := {&"_mine": [2], &"_prison": [4], &"_bridges": [7], &"_sanctuary": [8]}
const ALL := 511

var pieces: Array = []  # [peca, regioes em que aparece]
var see := PackedFloat32Array()  # por quadrado de 4 m: regioes que se ve dali
var see_w := 0
var region := PackedByteArray()
var showing := ALL
var air_env: Environment
var decor: CaveDecor
var prison_mesh: MeshInstance3D  # alvenaria e grades das celas
var lake_mesh: MeshInstance3D
var deck_mesh: MeshInstance3D  # passarelas do lago
var bridge_mesh: MeshInstance3D  # ponte grande do santuario
var sanct_mesh: MeshInstance3D  # pilares, pisos e portao
var mine_mesh: MeshInstance3D  # plataformas, ponte e porticos da mina
var pools: Array[MeshInstance3D] = []  # aguas soltas (0 = gruta solar)
var falls: Array[MeshInstance3D] = []  # quedas (0 = gruta solar)


func _init() -> void:
	LuzPintada.names()
	MapMaterials.stage = 2
	for m: ShaderMaterial in [MapMaterials.terrain(), MapMaterials.build()]:
		m.set_shader_parameter("bed", 0.0)  # aqui o nivel 0 nao e o rio
	ox = OX
	oz = OZ
	gnx = 98
	gnz = 141
	paths = []
	zones = {}
	peaceful = true
	start = Vector2(0, 115.5)
	deep_y = -12.0
	wet_y = 0.0


func _build() -> void:
	gates = [[Vector3(0, 14.5, 121.5), 2.6, "abrigo", "entrada_fora"], [Vector3(0, 3.0, -146.5), 2.4, "abrigo", "saida_fora"]]
	arrivals = {"entrada": [Vector3(0, 14.1, 115.5), PI], "saida": [Vector3(0, 2.75, -141.0), 0.0]}
	for step: Callable in [_environment, _rock, _water, _mine, _prison, _bridges, _sanctuary, _torches, _decor]:
		var t0 := Time.get_ticks_msec()
		var had := get_child_count()
		step.call()
		for id: int in PARTS.get(step.get_method(), []):
			for i in range(had, get_child_count()):
				if get_child(i) is MeshInstance3D:
					pieces.append([get_child(i), 1 << id])
		times[step.get_method()] = Time.get_ticks_msec() - t0
		await _rest(step, 9)


func _rock() -> void:
	var main := (load("res://scenes/cave/CaveMain.tscn") as PackedScene).instantiate()
	add_child(main)
	for i in main.get_child_count():
		pieces.append([main.get_child(i).get_node("Rocha"), 1 << i])
	region = (load("res://scenes/cave/region.res") as Image).get_data()
	var t := load("res://scenes/cave/see.res") as Image
	see = t.get_data().to_float32_array()
	see_w = t.get_width()
	for n: String in ["floor", "air"]:
		var f := (load("res://scenes/cave/%s.res" % n) as Image).get_data().to_float32_array()
		var to: Array = []
		for j in gnz + 1:
			to.append(f.slice(j * (gnx + 1), (j + 1) * (gnx + 1)))
		if n == "floor":
			rows = to
		else:
			drows = to
	_solid(Transform3D.IDENTITY, Vector3(12, 12, 1), Vector3(0, 18, 123.5))  # boca: por enquanto acaba aqui


## Luz de trabalho: clara o bastante para ler as formas; o clima vem depois.
func _environment() -> void:
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color(0.78, 0.86, 0.95)
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color(0.86, 0.88, 0.95)
	e.ambient_light_energy = 0.55
	e.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	air_env = e
	var we := WorldEnvironment.new()
	we.environment = e
	add_child(we)
	# uma lampada por salao, com o tom de cada regiao
	for l: Array in [[Vector3(0, 27, 62), 34.0, Color(0.86, 0.92, 0.98), 1.3], [Vector3(-58, 18, 48), 32.0, Color(1.0, 0.82, 0.62), 1.5], [Vector3(0, 18, 12), 28.0, Color(1.0, 0.93, 0.84), 1.3],
		[Vector3(56, 15.5, 50), 24.0, Color(1.0, 0.83, 0.66), 2.0], [Vector3(61, 15, 12), 30.0, Color(0.7, 0.83, 1.0), 2.4], [Vector3(-60, 13, 2), 26.0, Color(0.9, 0.85, 0.75), 1.7],
		[Vector3(-10, 17, -45), 44.0, Color(0.68, 0.92, 1.0), 2.8], [Vector3(20, 14, -48), 30.0, Color(0.7, 0.9, 1.0), 1.2], [Vector3(0, 18, -108), 40.0, Color(0.88, 0.82, 0.96), 1.6]]:
		var o := OmniLight3D.new()
		o.position = l[0]
		o.omni_range = l[1]
		o.omni_attenuation = 0.7
		o.light_color = l[2]
		o.light_energy = l[3]
		o.light_specular = 0.0
		add_child(o)
	for s: Array in [[Vector3(3, 47, 66), Vector3(-5, 12, 58), 22.0, 6.0], [Vector3(-15, 40, -55), Vector3(-19, 0, -58), 11.0, 6.0], [Vector3(1, 40, -115), Vector3(-1, 1, -113), 11.0, 6.0]]:
		var o := SpotLight3D.new()  # sol entrando pela claraboia
		add_child(o)
		o.look_at_from_position(s[0], s[1], Vector3.RIGHT)
		o.spot_range = 60.0
		o.spot_angle = s[2]
		o.spot_attenuation = 0.4
		o.light_energy = s[3]
		o.light_color = Color(1.0, 0.94, 0.8)
		o.shadow_enabled = s[2] > 15.0


func _water() -> void:
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.08, 0.5, 0.55, 0.78)
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.roughness = 0.4
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	# lago e fosso: so onde o chao fica abaixo da agua
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_normal(Vector3.UP)
	for j in gnz:
		for i in gnx:
			var low := false
			for c: Vector2i in [Vector2i(i, j), Vector2i(i + 1, j), Vector2i(i, j + 1), Vector2i(i + 1, j + 1)]:
				low = low or (rows[c.y][c.x] < 0.1 and drows[c.y][c.x] < 1.5)
			if low:
				var a := Vector3(ox + i * CELL, 0, oz + j * CELL)
				for q: Vector2 in [Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 0), Vector2(1, 1), Vector2(0, 1)]:
					var deep := clampf(-float(rows[j + int(q.y)][i + int(q.x)]) / 3.6, 0.0, 1.0)
					st.set_color(Color(deep, 0.0, 0.0))  # fundura, para a cor da agua
					st.add_vertex(a + Vector3(q.x, 0, q.y) * CELL)
	st.set_material(m)
	var lake := MeshInstance3D.new()
	lake.mesh = st.commit()
	lake.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(lake)
	lake_mesh = lake
	for w: Array in [[Vector3(-5, 11.62, 64), Vector2(20, 18)], [Vector3(-7, 7.83, 7), Vector2(9, 9)], [Vector3(6, 7.83, 2), Vector2(7, 7)]]:
		var p := PlaneMesh.new()
		p.size = w[1]
		p.material = m
		var mi := MeshInstance3D.new()
		mi.mesh = p
		mi.position = w[0]
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(mi)
		pools.append(mi)
	# quedas d'agua: so o volume, sem colisao
	var f := m.duplicate() as StandardMaterial3D
	f.albedo_color = Color(FLOW, 0.6)
	f.cull_mode = BaseMaterial3D.CULL_DISABLED
	for w: Array in [[Vector3(-11.2, 11.6, 69.6), 3.0, 18.0, 0.75], [Vector3(-30.6, 1.0, -48.6), 5.0, 24.0, PI / 2], [Vector3(19, 0.0, -24.4), 4.0, 24.0, -0.5], [Vector3(-21.5, 0.0, -109), 4.0, 22.0, PI / 2], [Vector3(21.5, 0.0, -109), 4.0, 22.0, PI / 2]]:
		var q := QuadMesh.new()
		q.size = Vector2(w[1], w[2])
		q.material = f
		var mi := MeshInstance3D.new()
		mi.mesh = q
		mi.position = w[0] + Vector3.UP * w[2] / 2
		mi.rotation.y = w[3]
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(mi)
		falls.append(mi)


func _shop(name: String) -> Homes:
	return Homes.make(self, Transform3D.IDENTITY, name, Vector2(8, 8))


func _post(m: Homes, x: float, z: float, y0: float, y1: float, s := 0.45) -> void:
	m.part(Vector3(s, y1 - y0, s), Vector3(x, (y0 + y1) / 2, z), PLANK.darkened(0.15))


## Mina: sala ampla embaixo, plataformas e passarela em cima.
func _mine() -> void:
	var m := _shop("mina")
	for r: Rect2 in [Rect2(-64, 52.4, 13, 3.9), Rect2(-56, 36, 12, 4), Rect2(-55.2, 40, 2.4, 12.4)]:
		var c := r.get_center()
		m.part(Vector3(r.size.x, 0.25, r.size.y), Vector3(c.x, DECK - 0.125, c.y), PLANK)
	m.stairs(-62.5, 45.6, 8.0, 52.4, DECK, 2.2, PLANK)
	m.stairs(-45.2, 46.8, 8.0, 40.0, DECK, 2.2, PLANK)
	for e: Array in [[-64, 56.3, -51, 56.3], [-51, 52.4, -51, 56.3], [-64, 52.4, -64, 56.3], [-61.3, 52.4, -55.2, 52.4], [-52.8, 52.4, -51, 52.4], [-55.2, 40, -55.2, 52.4], [-52.8, 40, -52.8, 52.4],
		[-56, 36, -44, 36], [-56, 36, -56, 40], [-44, 36, -44, 40], [-52.8, 40, -46.4, 40]]:
		m.rail(Vector3(e[0], DECK, e[1]), Vector3(e[2], DECK, e[3]), 1.0)
	for q: Array in [[-63.7, 56], [-57.5, 56], [-51.3, 56], [-51.3, 52.7], [-60.8, 52.7], [-55.7, 36.3], [-50, 36.3], [-44.3, 36.3], [-55.7, 39.7], [-46.8, 39.7], [-55, 46.2], [-53, 46.2]]:
		_post(m, q[0], q[1], ground(q[0], q[1]) - 0.5, DECK - 0.2)
	# ponte sobre a vala
	_deck(m, Vector3(-62.8, 7.6, 42.6), Vector3(-66.8, 8.35, 42.6), 2.4)
	_deck(m, Vector3(-66.8, 8.35, 42.6), Vector3(-70.9, 7.6, 42.6), 2.4)
	# porticos nas bocas: mina, e tunel do ninho
	for g: Array in [[-17.0, 63.2, 0.95, 2.3], [-37.0, 56.0, 0.95, 2.6], [-63.5, 32.2, 0.4, 2.3]]:
		var y := ground(g[0], g[1])
		m.k.xf = Transform3D(Basis(Vector3.UP, g[2]), Vector3(g[0], y, g[1]))
		for s: float in [-1.0, 1.0]:
			m.k.box(Vector3(0.45, 4.2, 0.45), Vector3(s * g[3], 1.9, 0), PLANK.darkened(0.15))
		m.k.box(Vector3(g[3] * 2 + 1.0, 0.5, 0.5), Vector3(0, 4.0, 0), PLANK.darkened(0.1))
		m.k.xf = Transform3D.IDENTITY
	m.finish()
	mine_mesh = get_child(get_child_count() - 1) as MeshInstance3D


## Prisao: sete celas cavadas na rocha, com grade; quatro ou cinco abertas.
func _prison() -> void:
	var m := _shop("prisao")
	for c: Array in CELLS:
		var x: float = c[0]
		var s: float = c[1]
		var z: float = 50.0 + s * 5.1
		const HALF := 2.7
		const TALL := 3.9
		m.k.box(Vector3(HALF * 2 + 0.6, 0.5, 0.6), Vector3(x, 10.0 + TALL, z), BLOCK)
		for e: float in [-1.0, 1.0]:
			m.part(Vector3(0.5, TALL, 0.6), Vector3(x + e * (HALF + 0.05), 10.0 + TALL / 2, z), BLOCK)
		var bars := func(a: float, b: float, at: Transform3D) -> void:
			m.k.xf = at
			var n := roundi((b - a) / 0.3)
			for i in n + 1:
				m.k.box(Vector3(0.06, TALL, 0.06), Vector3(lerpf(a, b, float(i) / n), TALL / 2, 0), RUST)
			for y: float in [0.15, 1.3, 2.6, TALL - 0.3]:
				m.k.box(Vector3(b - a, 0.1, 0.09), Vector3((a + b) / 2, y, 0), RUST)
			m.k.xf = Transform3D.IDENTITY
			_solid(at, Vector3(b - a, TALL, 0.12), Vector3((a + b) / 2, TALL / 2, 0))
		var at := Transform3D(Basis.IDENTITY, Vector3(x, 10.0, z))
		bars.call(-HALF + 0.2, -0.75, at)
		bars.call(0.75, HALF - 0.2, at)
		if c[2]:  # porta aberta para dentro da cela
			bars.call(0.0, 1.4, at * Transform3D(Basis(Vector3.UP, s * -1.75), Vector3(-0.75, 0, s * 0.1)))
		else:
			bars.call(-0.75, 0.75, at)
	# posto de vigia, num canto do salao
	m.part(Vector3(3.2, 1.1, 0.35), Vector3(43.6, 10.5, 47.6), BLOCK)
	m.part(Vector3(0.35, 1.1, 1.6), Vector3(45.0, 10.5, 46.6), BLOCK)
	m.finish()
	prison_mesh = get_child(get_child_count() - 1) as MeshInstance3D


## Passarela com corrimao; pontas enterradas no chao nao deixam degrau.
func _deck(m: Homes, a: Vector3, b: Vector3, w: float) -> void:
	var at := Transform3D(Basis.looking_at(b - a, Vector3.UP), (a + b) / 2)
	var l := a.distance_to(b)
	m.k.xf = at
	m.k.box(Vector3(w, 0.22, l), Vector3(0, -0.11, 0), PLANK)
	_solid(at, Vector3(w, 0.22, l), Vector3(0, -0.11, 0))
	for s: float in [-1.0, 1.0]:
		var x := s * (w / 2 - 0.08)
		m.k.box(Vector3(0.1, 0.1, l), Vector3(x, 1.0, 0), PLANK.darkened(0.1))
		_solid(at, Vector3(0.12, 1.1, l), Vector3(x, 0.55, 0))
		for i in maxi(2, roundi(l / 2.2) + 1):
			var z := lerpf(-l / 2 + 0.1, l / 2 - 0.1, float(i) / maxi(1, roundi(l / 2.2)))
			m.k.box(Vector3(0.16, 1.1, 0.16), Vector3(x, 0.5, z), PLANK.darkened(0.2))
			m.k.box(Vector3(0.24, 6.0, 0.24), Vector3(x, -3.2, z), PLANK.darkened(0.25))
	m.k.xf = Transform3D.IDENTITY


## Lago: passarelas de madeira. Vao do santuario: a ponte grande de pedra.
func _bridges() -> void:
	var m := _shop("pontes")
	_deck(m, Vector3(-1, 1.3, -45.5), Vector3(-1, 2.1, -56), 2.6)
	_deck(m, Vector3(-1, 2.1, -56), Vector3(-1, 0.9, -66.5), 2.6)
	_deck(m, Vector3(32.4, 5.8, -44), Vector3(22, 6.4, -44), 3.0)  # mirante sobre o lago
	m.part(Vector3(0.12, 1.1, 3.0), Vector3(22, 6.95, -44), PLANK)
	m.finish()
	deck_mesh = get_child(get_child_count() - 1) as MeshInstance3D
	# ponte grande, em arcos
	const HW := 3.0
	const Z0 := -68.5
	const Z1 := -98.5
	var k := MeshKit.new()
	var faces := PackedVector3Array()
	var top := func(z: float) -> float: return 0.95 + 1.7 * sin(PI * clampf((Z0 - z) / (Z0 - Z1), 0.0, 1.0)) + 0.4 * clampf((Z0 - z) / (Z0 - Z1), 0.0, 1.0)
	const N := 64
	for i in N:
		var a := lerpf(Z0, Z1, float(i) / N)
		var b := lerpf(Z0, Z1, float(i + 1) / N)
		var low := func(z: float) -> float:
			var u := fposmod((z + 73.0) / 7.0, 1.0) * 2.0 - 1.0
			return -4.6 if z > -73.0 or z < -94.0 or absf(u) > 0.8 else minf(0.2 + sqrt(1.0 - u * u / 0.64) * 2.0, top.call(z) - 0.6)
		var ta: float = top.call(a)
		var tb: float = top.call(b)
		var la: float = low.call(a)
		var lb: float = low.call(b)
		k.quad(Vector3(-HW, ta, a), Vector3(HW, ta, a), Vector3(HW, tb, b), Vector3(-HW, tb, b), Vector3.UP, BLOCK.lightened(0.08))
		k.quad(Vector3(-HW, la, a), Vector3(HW, la, a), Vector3(HW, lb, b), Vector3(-HW, lb, b), Vector3(0, -0.2, 1.0 if la < lb else -1.0), BLOCK.darkened(0.2))
		faces.append_array([Vector3(-HW, ta, a), Vector3(HW, ta, a), Vector3(HW, tb, b), Vector3(-HW, ta, a), Vector3(HW, tb, b), Vector3(-HW, tb, b)])
		for s: float in [-1.0, 1.0]:
			k.quad(Vector3(s * HW, la, a), Vector3(s * HW, lb, b), Vector3(s * HW, tb, b), Vector3(s * HW, ta, a), Vector3(s, 0, 0), BLOCK)
	for i in 14:
		var a := lerpf(Z0 - 2.5, Z1 + 2.5, i / 14.0)
		var b := lerpf(Z0 - 2.5, Z1 + 2.5, (i + 1) / 14.0)
		for s: float in [-1.0, 1.0]:
			var p := Vector3(s * (HW - 0.25), top.call(a), a)
			var q := Vector3(s * (HW - 0.25), top.call(b), b)
			var at := Transform3D(Basis.looking_at(q - p, Vector3.UP), (p + q) / 2)
			k.xf = at
			k.box(Vector3(0.5, 1.0, p.distance_to(q) * 1.02), Vector3(0, 0.45, 0), BLOCK.darkened(0.08))
			k.box(Vector3(0.75, 1.5, 0.75), Vector3(0, 0.6, p.distance_to(q) / 2), BLOCK)
			_solid(at, Vector3(0.5, 1.4, p.distance_to(q) * 1.02), Vector3(0, 0.6, 0))
	k.xf = Transform3D.IDENTITY
	bridge_mesh = _place(k, 0, 0, 0.0, 0.0)
	var body := StaticBody3D.new()
	add_child(body)
	Underground._collide(body, faces)


## Santuario: arena redonda de 30 m, pilares na borda e o portao no fundo.
## Piso da ponte grande do santuario em z.
func bridge_height(z: float) -> float:
	var t := clampf((-68.5 - z) / 30.0, 0.0, 1.0)
	return 0.95 + 1.7 * sin(PI * t) + 0.4 * t


func _sanctuary() -> void:
	var k := MeshKit.new()
	for r: Array in [[15.0, 0.0], [14.2, 0.12], [9.0, 0.0], [8.4, 0.12], [3.2, 0.0], [2.8, 0.2]]:
		k.cone(r[0], r[0], 0.02, ARENA + Vector3.UP * (0.02 * (15.0 - r[0]) / 15.0), BLOCK.darkened(0.1 + r[1]), 40)
	for i in 12:
		var a := TAU * (i + 0.5) / 12.0
		var p := ARENA + Vector3(sin(a), 0, cos(a)) * 17.2
		if absf(p.x) < 5.0:
			continue
		k.box(Vector3(3.2, 6.0, 3.2), p - Vector3.UP * 1.4, BLOCK, a)
		k.cone(1.25, 1.1, 11.0, p + Vector3.UP * 1.6, BLOCK.lightened(0.05), 12)
		k.box(Vector3(3.0, 1.0, 3.0), p + Vector3.UP * 13.0, BLOCK, a)
		_solid(Transform3D.IDENTITY, Vector3(3.2, 6.0, 3.2), p - Vector3.UP * 1.4, a)
		_solid_round(p + Vector3.UP * 1.6, 1.25, 11.0)
	var g := Vector3(0, ground(0, -134), -134)
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(1.6, 9.0, 1.8), g + Vector3(s * 3.4, 3.6, 0), BLOCK)
		_solid(Transform3D.IDENTITY, Vector3(1.6, 9.0, 1.8), g + Vector3(s * 3.4, 3.6, 0))
		# folhas entreabertas: por enquanto da para passar
		var at := Transform3D(Basis(Vector3.UP, s * 1.15), g + Vector3(s * 2.6, 0, -0.4))
		k.xf = at
		k.box(Vector3(2.5, 5.6, 0.35), Vector3(-s * 1.25, 2.7, 0), PLANK.darkened(0.2))
		_solid(at, Vector3(2.5, 5.6, 0.35), Vector3(-s * 1.25, 2.7, 0))
		k.xf = Transform3D.IDENTITY
		# pedestais das estatuas
		var q := Vector3(s * 8.5, 1.6, -129.0)
		k.box(Vector3(2.6, 2.0, 2.6), q + Vector3.UP * 0.8, BLOCK)
		k.box(Vector3(1.5, 4.2, 1.2), q + Vector3.UP * 3.9, BLOCK.lightened(0.1))
		_solid(Transform3D.IDENTITY, Vector3(2.6, 6.5, 2.6), q + Vector3.UP * 2.8)
	k.xf = Transform3D(Basis.IDENTITY, g)
	OldTown.arch(k, 5.2, 1.8, 3.6, 8.2, BLOCK)
	k.xf = Transform3D.IDENTITY
	sanct_mesh = _place(k, 0, 0, 0.0, 0.0)


func _torches() -> void:
	torches = Torches.new()
	add_child(torches)
	torches.visible = false  # fogo entra com a decoracao


func _decor() -> void:
	decor = CaveDecor.new(self)


# ------------------------------------------------------------------ jogo

## So desenha os saloes que a camera pode ver de onde esta (colisao fica sempre).
func _process(_delta: float) -> void:
	var cam := get_viewport().get_camera_3d()
	if cam:
		show_from(cam.global_position)
		air_env.ambient_light_energy = CaveDecor.ambient(cam.global_position)


func seen_from(p: Vector3) -> int:
	var i := roundi((p.x - OX - 1.0) / 4.0)
	var j := roundi((p.z - OZ - 1.0) / 4.0)
	if i < 0 or i >= see_w or j < 0 or j * see_w + i >= see.size():
		return ALL
	var m := int(see[j * see_w + i])
	return m if m else ALL


func show_from(p: Vector3) -> void:
	var m := seen_from(p)
	if m == showing:
		return
	showing = m
	for e: Array in pieces:
		(e[0] as Node3D).visible = (m & int(e[1])) != 0


func place_name(p: Vector3) -> String:
	var i := clampi(roundi((p.x - OX) / CELL), 0, gnx)
	var j := clampi(roundi((p.z - OZ) / CELL), 0, gnz)
	return REGIONS[region[j * (gnx + 1) + i]]


func water_y(p: Vector3) -> float:
	return 0.0 if p.y < 0.5 and p.z < -15.0 else -INF


func sample(x: float, z: float) -> Vector2:
	return Vector2(ground(x, z), walk_dist(x, z))


func _path_dist(_x: float, _z: float) -> float:
	return 99.0


func surface_at(p: Vector3) -> String:
	if p.y < 0.2:
		return "molhado"
	return "madeira" if p.y > ground(p.x, p.z) + 0.7 and p.z > -66.0 else "pedra"


func place_at(_p: Vector3) -> String:
	return "gruta"


func sound_spots() -> Array:
	return [["rio", Vector3(-8, 13, 68), 8.0, 40.0, -10.0], ["rio", Vector3(-28, 3, -48), 10.0, 60.0, -8.0], ["rio", Vector3(0, 2, -100), 10.0, 50.0, -12.0]]


func zone_at(_p: Vector3) -> String:
	return ""


func room_at(_p: Vector3, _grow := 0.0) -> String:
	return ""


func on_room(_id: String) -> void:
	pass


func dry(c: Vector2i) -> bool:
	return walk_dist(c.x, c.y) < -1.0 and ground(c.x, c.y) > 0.1


func decks() -> Array[Rect2i]:
	return [Rect2i(-3, -97, 7, 33)]
