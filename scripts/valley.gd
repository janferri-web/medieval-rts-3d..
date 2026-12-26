class_name Valley
extends Node3D
## Fase 1: Val Cinerea, um vale inspirado nas Dolomitas com construcoes
## medievais dos Alpes. Semi-aberto: um caminho principal com zonas livres.
## Etapa atual: formas, cor base e TEXTURAS. Tudo e gerado por codigo.
##
##   Estrada -> Pasto (opcional) -> Aldeia -> Lago (opcional) -> Bosque
##   -> Capela (opcional) -> Ponte -> Subida -> Castelo (chefe)

const CELL := 2.0
const X0 := -150.0
const Z0 := -50.0
const NX := 140
const NZ := 215
const CHUNK := 35  # celulas por pedaco do terreno
const LAKE := Vector3(-96, 3.9, 110)  # y = nivel da agua
const LAKE_R := 28.0
const GORGE_Z := 227.0
const GORGE_WATER := 3.0
const DEEP_Y := 2.8  # abaixo disso o samurai caiu na agua: volta para a margem
const START := Vector3(0, 4, 0)

## Trechos por onde se anda: cada ponto = (x, z, altura, meia largura).
const PATHS := [
	[Vector4(0, 0, 4, 4.5), Vector4(6, 30, 4.6, 4.5), Vector4(-8, 58, 5, 4), Vector4(0, 78, 5.5, 4.5)],  # estrada
	[Vector4(6, 30, 4.6, 3.5), Vector4(30, 38, 5.2, 4)],  # pasto
	[Vector4(-22, 102, 5.5, 4), Vector4(-60, 106, 5.2, 4)],  # lago
	[Vector4(14, 118, 5.5, 4), Vector4(28, 138, 7.5, 3.5), Vector4(38, 162, 10, 3.5), Vector4(16, 188, 12.5, 3.5), Vector4(0, 206, 14, 4),
		Vector4(0, 248, 14, 4), Vector4(-15, 266, 17, 4), Vector4(6, 284, 20, 4), Vector4(0, 300, 22, 4)],  # bosque, ponte e subida
	[Vector4(38, 162, 10, 3), Vector4(70, 172, 12, 3)],  # capela
]
## Zonas livres: (x, z, raio, altura).
const ZONES := {
	"Estrada do Vale": Vector4(0, 0, 9, 4),
	"Pasto Alto": Vector4(36, 40, 17, 5.2),
	"Aldeia de Cinerea": Vector4(0, 102, 33, 5.5),
	"Lago Smeraldo": Vector4(-62, 106, 20, 5.2),
	"Capela do Bosque": Vector4(74, 173, 13, 12),
	"Ponte da Garganta": Vector4(0, 210, 7, 14),
	"Rocca Cinerea": Vector4(0, 324, 27, 22),
}

## Tochas de pe: (x, z).
const TORCHES := [
	Vector2(-3.4, 7), Vector2(7.6, 21), Vector2(1.2, 36), Vector2(-8.6, 48), Vector2(-3.6, 68), Vector2(3.6, 77),  # estrada
	Vector2(30, 34), Vector2(43, 43),  # pasto
	Vector2(-6.5, 92), Vector2(5.5, 107), Vector2(-9, 107), Vector2(10, 95.5), Vector2(-4.6, 118.5), Vector2(15.5, 116),  # aldeia
	Vector2(-38, 107), Vector2(-64.5, 104.8),  # lago
	Vector2(30.5, 134), Vector2(24, 185),  # bosque
	Vector2(66, 175.5), Vector2(73, 167),  # capela
	Vector2(-3.5, 206), Vector2(3.5, 206), Vector2(3.4, 248), Vector2(-15.8, 262), Vector2(-1, 283.5),  # ponte e subida
	Vector2(-12, 314), Vector2(12, 314), Vector2(-14, 329), Vector2(14, 329),  # patio do castelo
]

## O alfa e a camada de textura / 10 (MapMaterials); 1.0 = sem textura.
const ROCK := Color(0.56, 0.52, 0.47, 0.2)
const SCREE := Color(0.66, 0.61, 0.55, 0.2)
const PLASTER := Color(0.8, 0.75, 0.65, 0.4)
const STONE := Color(0.54, 0.51, 0.47, 0.5)
const WOOD := Color(0.34, 0.22, 0.13, 0.6)
const WOOD_OLD := Color(0.42, 0.35, 0.28, 0.6)
const SHINGLE := Color(0.36, 0.3, 0.26, 0.7)
const HAY := Color(0.56, 0.48, 0.3, 0.0)

var sectors: Setores  # lugares que so existem com o heroi por perto
var bairros: Bairros  # mapa carregado por pedacos (so a vila)
var noise := FastNoiseLite.new()
var rng := RandomNumberGenerator.new()
var segs: Array = []  # [a: Vector2, ab: Vector2, 1/len2, h0, dh, w0, dw]
var zone_list: Array = []
var rows: Array = []  # alturas por linha da grade
var drows: Array = []  # distancia ate a area de andar
var solids: StaticBody3D  # colisao das construcoes, arvores e pedras
var torches: Torches
var lit_n := 0
var rooms := {}  # nome -> comodo por dentro (ver Interiors.shell)
var doors: Array = []  # [centro do vao, direcao para fora]
var candles: Array = []  # [chama, tamanho] de velas e lareiras
var beds: Array[Vector3] = []  # onde da para dormir
var loot_spots: Array = []
var build_ms := 0
# o que muda de um mapa para o outro (ver PedrasAltas)
var ox := X0
var oz := Z0
var gnx := NX
var gnz := NZ
var paths: Array = PATHS
var zones: Dictionary = ZONES
var lit_every := 11  # uma janela acesa a cada tantas
var peaceful := false  # sem inimigos, portao nem chefe
var start := Vector2.ZERO
var deep_y := DEEP_Y
var wet_y := LAKE.y
const WATER_FOG := Color(0.1, 0.33, 0.31)


signal finished
var built_all := false
var _did := 0


func _init() -> void:
	MapMaterials.stage = 0


func _ready() -> void:
	var t0 := Time.get_ticks_msec()
	noise.seed = 7
	noise.frequency = 0.018
	noise.fractal_octaves = 3
	rng.seed = 1234
	for path in paths:
		for i in path.size() - 1:
			var p: Vector4 = path[i]
			var q: Vector4 = path[i + 1]
			var ab := Vector2(q.x - p.x, q.y - p.y)
			segs.append([Vector2(p.x, p.y), ab, 1.0 / ab.length_squared(), p.z, q.z - p.z, p.w, q.w - p.w])
	zone_list = zones.values()
	solids = StaticBody3D.new()
	add_child(solids)
	await _build()  # sem a tela de carregar, nada aqui espera
	built_all = true
	build_ms = Time.get_ticks_msec() - t0
	finished.emit()


func _build() -> void:
	for step: Callable in [_environment, _terrain, _backdrop, _mountains, _water, _village, _landmarks, _torches, _nature]:
		step.call()
		await _rest(step, 9)


## Entre as etapas da montagem, com a tela de carregar aberta.
func _rest(step: Callable, of: int) -> void:
	_did += 1
	if Loading.on:
		Perfil.step("pronto: " + step.get_method())
		await Loading.on.beat("Montando o lugar", 0.14 + 0.48 * _did / of)


# ------------------------------------------------------------------ relevo

## (altura, distancia ate a area de andar; negativa = dentro dela).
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
		var w: float = 1.0 / (r * r + 9.0)
		w *= w
		hs += w * (s[3] + s[4] * t)
		ws += w
	for q: Vector4 in zone_list:
		var r: float = Vector2(x - q.x, z - q.y).length() - q.z
		d = minf(d, r)
		r = maxf(r, 0.0)
		var w: float = 1.0 / (r * r + 5.0)
		w *= w
		hs += w * q.w
		ws += w
	var h := hs / ws
	var ns := noise.get_noise_2d(x, z)
	# dentro: ondulacao leve; fora: barranco ingreme (nao da para subir) e encosta
	h += ns * 0.35 * clampf(1.0 + d * 0.2, 0.0, 1.0)
	h += smoothstep(0.5, 6.0, d) * (6.5 + ns * 2.0)
	if d > 6.0:
		var far := d - 6.0
		h += minf(far, 150.0) * (0.24 + ns * 0.16) + smoothstep(120.0, 330.0, d) * 30.0
		h += noise.get_noise_2d(x * 4.0, z * 4.0) * minf(far * 0.08, 2.5)
	# lago
	var dl := Vector2(x - LAKE.x, (z - LAKE.z) * 0.8).length()
	if dl < LAKE_R + 8.0:
		h = lerpf(h, 0.8, 1.0 - smoothstep(LAKE_R - 7.0, LAKE_R + 2.0, dl))
	# garganta do rio, atravessando o mapa
	var dg := absf(z - GORGE_Z - 7.0 * sin(x * 0.03))
	if dg < 10.0 and absf(x) < 190.0:
		h = lerpf(h, 1.2, 1.0 - smoothstep(5.0, 8.5, dg))
	return Vector2(h, d)


func _sample_row(j: int) -> void:
	var hr := PackedFloat32Array()
	var dr := PackedFloat32Array()
	hr.resize(gnx + 1)
	dr.resize(gnx + 1)
	for i in gnx + 1:
		var s := sample(ox + i * CELL, oz + j * CELL)
		hr[i] = s.x
		dr[i] = s.y
	rows[j] = hr
	drows[j] = dr


## Altura do chao (igual a malha, sem precisar da fisica).
func ground(x: float, z: float) -> float:
	return _lerp_grid(rows, x, z)


func walk_dist(x: float, z: float) -> float:
	return _lerp_grid(drows, x, z)


func _lerp_grid(g: Array, x: float, z: float) -> float:
	var fx := clampf((x - ox) / CELL, 0.0, gnx - 0.001)
	var fz := clampf((z - oz) / CELL, 0.0, gnz - 0.001)
	var i := int(fx)
	var j := int(fz)
	var u := fx - i
	var w := fz - j
	var a: float = g[j][i]
	var b: float = g[j][i + 1]
	var e: float = g[j + 1][i]
	var f: float = g[j + 1][i + 1]
	# mesma diagonal dos triangulos da malha
	if u + w <= 1.0:
		return a + (b - a) * u + (e - a) * w
	return f + (e - f) * (1.0 - u) + (b - f) * (1.0 - w)


func _normal_at(i: int, j: int) -> Vector3:
	var l: float = rows[j][maxi(i - 1, 0)]
	var r: float = rows[j][mini(i + 1, gnx)]
	var u: float = rows[maxi(j - 1, 0)][i]
	var b: float = rows[mini(j + 1, gnz)][i]
	return Vector3(l - r, 2.0 * CELL, u - b).normalized()


func _ground_color(x: float, z: float, h: float, d: float) -> Color:
	# r = terra, g = cascalho, b = grama seca (a rocha vem da inclinacao)
	var dry := clampf(noise.get_noise_2d(x * 2.3 + 90.0, z * 2.3) * 0.9 + 0.35, 0.0, 1.0)
	# trilha de terra no meio dos caminhos
	var p := Vector2(x, z)
	var pd := INF
	for s in segs:
		var rel: Vector2 = p - s[0]
		var t := clampf(rel.dot(s[1]) * s[2], 0.0, 1.0)
		pd = minf(pd, (rel - s[1] * t).length())
	pd += noise.get_noise_2d(x * 6.0, z * 6.0) * 1.2
	var dirt := 1.0 - smoothstep(1.4, 3.2, pd)
	# praca da aldeia e patio do castelo
	dirt = maxf(dirt, 1.0 - smoothstep(10.0, 15.0, Vector2(x, z - 102.0).length()))
	dirt = maxf(dirt, 0.85 - smoothstep(18.0, 26.0, Vector2(x, z - 324.0).length()))
	var grav := 0.0
	# margem do lago: cascalho claro
	if h < LAKE.y + 0.8 and Vector2(x - LAKE.x, z - LAKE.z).length() < LAKE_R * 1.7:
		grav = smoothstep(LAKE.y + 0.8, LAKE.y + 0.1, h)
	grav = maxf(grav, smoothstep(70.0, 150.0, d) * 0.7)
	return Color(clampf(dirt, 0.0, 1.0), grav, dry)


func _terrain() -> void:
	rows.resize(gnz + 1)
	drows.resize(gnz + 1)
	var task := WorkerThreadPool.add_group_task(_sample_row, gnz + 1)
	WorkerThreadPool.wait_for_group_task_completion(task)
	var body := StaticBody3D.new()
	add_child(body)
	for cj in range(0, gnz, CHUNK):
		for ci in range(0, gnx, CHUNK):
			var w := mini(CHUNK, gnx - ci)
			var l := mini(CHUNK, gnz - cj)
			var v := PackedVector3Array()
			var n := PackedVector3Array()
			var c := PackedColorArray()
			var ix := PackedInt32Array()
			for j in l + 1:
				for i in w + 1:
					var gi := ci + i
					var gj := cj + j
					var x := ox + gi * CELL
					var z := oz + gj * CELL
					var h: float = rows[gj][gi]
					var nn := _normal_at(gi, gj)
					v.append(Vector3(x, h, z))
					n.append(nn)
					c.append(_ground_color(x, z, h, drows[gj][gi]))
			for j in l:
				for i in w:
					var a := j * (w + 1) + i
					var b := a + 1
					var e := a + w + 1
					var f := e + 1
					if _has_hole(ci + i, cj + j):
						_cut_cell([a, b, e, f], v, n, c, ix)
						continue
					ix.append_array([a, b, e, b, f, e])
			var mi := _surface(v, n, c, ix)
			body.add_child(mi)
			var cs := CollisionShape3D.new()
			cs.shape = mi.mesh.create_trimesh_shape()
			body.add_child(cs)


## Buracos no chao (entrada de gruta, alcapao). Val Cinerea nao tem.
func _has_hole(_i: int, _j: int) -> bool:
	return false


func _open_at(_p: Vector3) -> bool:
	return false


## Celula com buraco: pica em pedacinhos de 25 cm e tira os que estao no vao.
func _cut_cell(q: Array, v: PackedVector3Array, n: PackedVector3Array, c: PackedColorArray, ix: PackedInt32Array) -> void:
	const K := 8
	var at := func(a: Variant, b: Variant, e: Variant, f: Variant, u: float, w: float) -> Variant:
		if u + w <= 1.0:
			return a + (b - a) * u + (e - a) * w
		return f + (e - f) * (1.0 - u) + (b - f) * (1.0 - w)
	var o := v.size()
	for j in K + 1:
		for i in K + 1:
			var u := float(i) / K
			var w := float(j) / K
			v.append(at.call(v[q[0]], v[q[1]], v[q[2]], v[q[3]], u, w))
			n.append((at.call(n[q[0]], n[q[1]], n[q[2]], n[q[3]], u, w) as Vector3).normalized())
			c.append(at.call(c[q[0]], c[q[1]], c[q[2]], c[q[3]], u, w))
	for j in K:
		for i in K:
			var a := o + j * (K + 1) + i
			for t: Array in [[a, a + 1, a + K + 1], [a + 1, a + K + 2, a + K + 1]]:
				if not _open_at((v[t[0]] + v[t[1]] + v[t[2]]) / 3.0):
					ix.append_array(t)


func _ground_mat() -> Material:
	return MapMaterials.terrain()


func _surface(v: PackedVector3Array, n: PackedVector3Array, c: PackedColorArray, ix: PackedInt32Array) -> MeshInstance3D:
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_NORMAL] = n
	arr[Mesh.ARRAY_COLOR] = c
	arr[Mesh.ARRAY_INDEX] = ix
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	m.surface_set_material(0, _ground_mat())
	var mi := MeshInstance3D.new()
	mi.mesh = m
	return mi


## Encostas distantes (malha grossa, sem colisao), em volta do mapa.
var lap := 20.5  # quanto o relevo de longe entra por baixo do de perto

func _backdrop() -> void:
	var step := 20.0
	var x0 := -610.0
	var z0 := -510.0
	var nx := 61
	var nz := 66
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()
	var ix := PackedInt32Array()
	var hs := PackedFloat32Array()
	var x1 := ox + gnx * CELL
	var z1 := oz + gnz * CELL
	for j in nz + 1:
		for i in nx + 1:
			var x := x0 + i * step
			var z := z0 + j * step
			var s := sample(x, z)
			# por baixo do terreno detalhado, um pouco afundada (sem piscar)
			var inside := x > ox and x < x1 and z > oz and z < z1
			hs.append(s.x - (6.0 if inside else 0.0))
			v.append(Vector3(x, hs[-1], z))
			c.append(_ground_color(x, z, s.x, s.y))
	for j in nz + 1:
		for i in nx + 1:
			var l := hs[j * (nx + 1) + maxi(i - 1, 0)]
			var r := hs[j * (nx + 1) + mini(i + 1, nx)]
			var u := hs[maxi(j - 1, 0) * (nx + 1) + i]
			var b := hs[mini(j + 1, nz) * (nx + 1) + i]
			n.append(Vector3(l - r, 2.0 * step, u - b).normalized())
	for j in nz:
		for i in nx:
			var x := x0 + i * step
			var z := z0 + j * step
			if x >= ox + lap and x + step <= x1 - lap and z >= oz + lap and z + step <= z1 - lap:
				continue
			var a := j * (nx + 1) + i
			ix.append_array([a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1])
	var mi := _surface(v, n, c, ix)
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)


# ------------------------------------------------------------------ montanhas

## Torres de dolomia: paredes verticais claras com camadas horizontais.
func _mountains() -> void:
	# as tres torres atras do castelo (marco visivel desde o comeco)
	var k := MeshKit.new()
	for t in [[-62.0, 640.0, 29.0, 88.0], [4.0, 665.0, 38.0, 122.0], [72.0, 640.0, 28.0, 80.0], [-104.0, 670.0, 20.0, 48.0], [112.0, 680.0, 21.0, 44.0]]:
		_tower(k, t[0], t[1], t[2], t[3])
	_add_far(k)
	# paredoes dos lados e atras
	for wall in [[Vector2(330, -160), Vector2(400, 560), 15, 80.0, 62.0], [Vector2(-370, -120), Vector2(-350, 560), 14, 74.0, 78.0], [Vector2(-300, -330), Vector2(300, -350), 11, 70.0, 60.0]]:
		k = MeshKit.new()
		var a: Vector2 = wall[0]
		var b: Vector2 = wall[1]
		for i in int(wall[2]):
			var q := a.lerp(b, float(i) / (wall[2] - 1)) + Vector2(rng.randf_range(-25, 25), rng.randf_range(-12, 12))
			# picos em grupos: altos no meio de cada grupo, com vales entre eles
			var peak := pow(absf(sin(i * 0.95 + a.x)), 1.5)
			_tower(k, q.x, q.y, rng.randf_range(24, 40), float(wall[3]) * 0.55 + float(wall[4]) * peak + rng.randf_range(-12, 12))
		_add_far(k)


func _add_far(k: MeshKit) -> void:
	var mi := MeshInstance3D.new()
	mi.mesh = k.mesh()
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)


func _tower(k: MeshKit, x: float, z: float, r: float, h: float) -> void:
	k.tile = 46.0
	var sides := 18
	var levels := 15
	var base := sample(x, z).x - 25.0
	var total := h + 25.0
	var groove := PackedFloat32Array()
	var tops := PackedFloat32Array()
	for i in sides:
		groove.append(rng.randf_range(0.72, 1.18))
		tops.append(rng.randf_range(0.8, 1.0))
	var pts: Array = []
	var ledge := 1.0
	for l in levels + 1:
		var f := float(l) / levels
		var ring := PackedVector3Array()
		# saia de cascalho embaixo, parede quase vertical, degraus e topo quebrado
		var prof := lerpf(1.75, 1.0, smoothstep(0.0, 0.24, f)) * lerpf(1.0, 0.72, f)
		if l % 3 == 0 and l > 3:
			ledge -= 0.05
		if l > levels - 3:
			prof *= lerpf(1.0, 0.45, float(l - levels + 3) / 3.0)
		for i in sides:
			var a := TAU * i / sides
			var g := lerpf(1.0, groove[i], smoothstep(0.12, 0.35, f))
			var rr := r * prof * ledge * g * rng.randf_range(0.95, 1.05)
			var y := base + total * f * lerpf(1.0, tops[i], smoothstep(0.55, 1.0, f))
			ring.append(Vector3(x + sin(a) * rr, y, z + cos(a) * rr))
		pts.append(ring)
	for l in levels:
		var f := float(l) / levels
		var band := Color(0.72, 0.66, 0.6, 0.2).lerp(Color(0.8, 0.62, 0.53, 0.2), 0.5 + 0.5 * sin(l * 2.4 + x))
		if l % 3 == 2:
			band = band.darkened(0.16)
		if f < 0.2:
			band = SCREE
		for i in sides:
			var i1 := (i + 1) % sides
			var p0: Vector3 = pts[l][i]
			var p1: Vector3 = pts[l][i1]
			var p2: Vector3 = pts[l + 1][i1]
			var p3: Vector3 = pts[l + 1][i]
			var out := (p0 + p1) * 0.5 - Vector3(x, p0.y - r * 0.4, z)
			k.quad(p0, p1, p2, p3, out, band.lightened(rng.randf_range(0.0, 0.08)))
	var top := Vector3(x, base + total * 0.97, z)
	for i in sides:
		k.tri(top, pts[levels][i], pts[levels][(i + 1) % sides], Vector3.UP, Color(0.84, 0.8, 0.76, 0.2))


# ------------------------------------------------------------------ agua e luz

func _water() -> void:
	var lake := PlaneMesh.new()
	lake.size = Vector2(LAKE_R * 2.4, LAKE_R * 2.9)
	_water_plane(lake, LAKE, Color(0.03, 0.09, 0.13, 0.95))
	# rio: faixa que acompanha a curva da garganta
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()
	var ix := PackedInt32Array()
	for i in 41:
		var x := -160.0 + i * 8.0
		var zc := GORGE_Z + 7.0 * sin(x * 0.03)
		v.append_array([Vector3(x, GORGE_WATER, zc - 8.0), Vector3(x, GORGE_WATER, zc + 8.0)])
		n.append_array([Vector3.UP, Vector3.UP])
		c.append_array([Color.WHITE, Color.WHITE])
		if i < 40:
			var a := i * 2
			ix.append_array([a, a + 2, a + 1, a + 2, a + 3, a + 1])
	var m := _surface(v, n, c, ix).mesh
	_water_plane(m, Vector3.ZERO, Color(0.08, 0.17, 0.22, 0.92))


func _water_plane(m: Mesh, p: Vector3, col: Color) -> void:
	var mat := StandardMaterial3D.new()
	mat.albedo_color = col
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.roughness = 0.2
	mat.metallic_specular = 0.12
	mat.emission_enabled = true  # reflexo do ceu
	mat.emission = Color(0.004, 0.014, 0.022)
	var mi := MeshInstance3D.new()
	mi.mesh = m
	mi.material_override = mat
	mi.position = p
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)


const SKY := """
shader_type sky;
uniform vec3 moon_dir;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
	vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void sky() {
	vec3 d = EYEDIR;
	float up = max(d.y, 0.0);
	vec3 col = mix(vec3(0.038, 0.057, 0.097), vec3(0.0045, 0.0085, 0.022), pow(up, 0.45));
	float m = dot(d, moon_dir);
	// nuvens rasgadas, claras perto da lua
	vec2 q = d.xz / (up + 0.18);
	float c = noise(q * 1.6) * 0.55 + noise(q * 3.7 + 4.0) * 0.3 + noise(q * 8.0) * 0.15;
	c = smoothstep(0.42, 0.78, c) * smoothstep(0.0, 0.12, up);
	float halo = pow(max(m, 0.0), 24.0);
	// estrelas
	vec2 sp = d.xz / (up + 0.35) * 70.0;
	float h = hash(floor(sp));
	float star = step(0.988, h) * smoothstep(0.35, 0.0, length(fract(sp) - 0.5)) * smoothstep(0.04, 0.3, up);
	col += vec3(0.7, 0.8, 1.0) * star * (h - 0.985) * 40.0 * (1.0 - c);
	// lua cheia com manchas
	vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), moon_dir));
	vec2 mp = vec2(dot(d, right), dot(d, cross(moon_dir, right))) / 0.042;
	float disc = smoothstep(1.0, 0.94, length(mp)) * step(0.0, m);
	vec3 face = vec3(0.6, 0.64, 0.7) * (0.55 + 0.6 * noise(mp * 2.3 + 7.0));
	col = mix(col, face, disc);
	col += vec3(0.12, 0.17, 0.27) * halo * 0.5;
	col = mix(col, vec3(0.014, 0.02, 0.036) + vec3(0.14, 0.18, 0.26) * halo, c * 0.75);
	COLOR = col;
}
"""
const MOON := Vector3(-0.36, 0.3, 0.88)  # onde a lua aparece: por cima do caminho


## Noite de lua cheia: luz fria e fraca, nevoa azulada; o calor vem das tochas.
func _environment() -> void:
	var sh := Shaders.of(SKY)
	var sky_mat := ShaderMaterial.new()
	sky_mat.shader = sh
	sky_mat.set_shader_parameter("moon_dir", MOON.normalized())
	var sky := Sky.new()
	sky.sky_material = sky_mat
	sky.radiance_size = Sky.RADIANCE_SIZE_128
	var e := Environment.new()
	e.background_mode = Environment.BG_SKY
	e.sky = sky
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color(0.3, 0.4, 0.62)
	e.ambient_light_energy = 0.27
	e.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	e.fog_enabled = true
	e.fog_light_color = Color(0.055, 0.078, 0.125)
	e.fog_density = 0.011
	e.fog_sky_affect = 0.0
	e.adjustment_enabled = true
	e.adjustment_contrast = 1.06
	e.adjustment_saturation = 0.85
	var we := WorldEnvironment.new()
	we.environment = e
	add_child(we)
	# a luz vem do lado da lua, porem mais de cima, para alcancar o vale
	var moon := DirectionalLight3D.new()
	moon.basis = Basis.looking_at(Vector3(0.66, -0.72, -0.4), Vector3.UP)
	moon.light_color = Color(0.56, 0.7, 1.0)
	moon.light_energy = 0.48
	moon.shadow_enabled = true
	moon.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	moon.directional_shadow_max_distance = 60.0
	add_child(moon)


## Tochas ao longo do caminho e nos lugares importantes. No bosque sao
## raras: ali o escuro faz parte.
func _torches() -> void:
	torches = Torches.new()
	var k := MeshKit.new()
	for t: Vector2 in TORCHES:
		var at := Vector3(t.x, ground(t.x, t.y), t.y)
		torches.spots.append(Torches.post(k, at))
		_solid_round(at, 0.12, 2.0)
	for s in [-1.0, 1.0]:
		var gate := Vector3(s * 2.9, 25.0, 324.0 - 24.0 * cos(deg_to_rad(15.0)) - 1.22)
		torches.spots.append(Torches.wall(k, gate, Vector3(0, 0, -1)))
		torches.spots.append(Torches.wall(k, Vector3(s * 2.2, 24.6, 334.25), Vector3(0, 0, -1)))
	_place(k, 0, 0, 0.0, 0.0)
	for t in torches.spots:
		torches.sizes.append(1.0)
	for c: Array in candles:
		torches.spots.append(c[0])
		torches.sizes.append(c[1])
	add_child(torches)


# ------------------------------------------------------------------ construcoes

func _place(k: MeshKit, x: float, z: float, yaw := 0.0, y := INF) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	if bairros:
		bairros.put(mi, k)
	else:
		mi.mesh = k.mesh()
	mi.position = Vector3(x, ground(x, z) if y == INF else y, z)
	mi.rotation.y = yaw
	add_child(mi)
	return mi


## Caixa de colisao no espaco da construcao `at`.
func _solid(at: Transform3D, size: Vector3, p: Vector3, yaw := 0.0) -> void:
	var cs := CollisionShape3D.new()
	var b := BoxShape3D.new()
	b.size = size
	cs.shape = b
	cs.transform = at * Transform3D(Basis(Vector3.UP, yaw), p)
	solids.add_child(cs)


## Pedra que abafa o som debaixo d'agua (so no rio do Abrigo).
func stone_near(_p: Vector3) -> float:
	return 0.0


func _solid_round(p: Vector3, r: float, h: float) -> void:
	var cs := CollisionShape3D.new()
	var s := CylinderShape3D.new()
	s.radius = r
	s.height = h
	cs.shape = s
	cs.position = p + Vector3.UP * h * 0.5
	solids.add_child(cs)


func _window(k: MeshKit, p: Vector3, yaw: float, shutter: Color) -> void:
	var keep := k.xf
	k.xf = keep * Transform3D(Basis(Vector3.UP, yaw), p)
	k.box(Vector3(0.95, 1.15, 0.1), Vector3.ZERO, WOOD.lightened(0.1))
	lit_n += 1
	var lit := lit_n % lit_every == lit_every / 3  # alguem ficou acordado...
	k.box(Vector3(0.75, 0.95, 0.14), Vector3.ZERO, Color(0.9, 0.4, 0.12, 0.9) if lit else Color(0.05, 0.05, 0.07))
	k.box(Vector3(0.06, 0.95, 0.17), Vector3.ZERO, WOOD)
	for s in [-1.0, 1.0]:
		k.box(Vector3(0.42, 1.1, 0.07), Vector3(s * 0.7, 0, 0.03), shutter)
	k.xf = keep


## Casa dos Alpes: terreo de pedra e reboco, andar de madeira mais largo,
## sacada e telhado de tabuinhas. A frente olha para +Z.
func _house(x: float, z: float, yaw: float, w: float, l: float, style: int, id: String) -> void:
	if style == 3:
		_ruin(x, z, yaw, w, l, id)
		return
	var k := MeshKit.new()
	var at := Transform3D(Basis(Vector3.UP, yaw), Vector3(x, ground(x, z), z))
	var dx := -w * 0.2
	var h0 := 2.9
	var h1 := 2.6
	var shutter: Color = [Color(0.36, 0.13, 0.09, 0.6), Color(0.17, 0.26, 0.17, 0.6), Color(0.2, 0.24, 0.3, 0.6)][style % 3]
	# alicerce aparente por fora, com o vao da porta
	for s in [-1.0, 1.0]:
		k.box(Vector3(0.24, 2.4, l + 0.25), Vector3(s * (w / 2 + 0.005), -0.6, 0), STONE)
	k.box(Vector3(w, 2.4, 0.24), Vector3(0, -0.6, -l / 2 - 0.005), STONE)
	k.box(Vector3(dx - 1.0 + w / 2, 2.4, 0.24), Vector3((dx - 1.0 - w / 2) / 2, -0.6, l / 2 + 0.005), STONE)
	k.box(Vector3(w / 2 - dx - 1.0, 2.4, 0.24), Vector3((dx + 1.0 + w / 2) / 2, -0.6, l / 2 + 0.005), STONE)
	var inn := Interiors.begin(self, k, at, id)
	inn.shell(w, l, h0, dx, PLASTER.darkened(0.06 * (style % 3)), WOOD_OLD.darkened(0.2), false)
	inn.beams(w, l, h0)
	inn.pane(Vector3(w * 0.22, 1.6, l / 2 - 0.32), Vector2(0.7, 0.9), false)
	for s in [-1.0, 1.0]:
		for q in [-0.24, 0.24]:
			inn.pane(Vector3(s * (w / 2 - 0.32), 1.75, l * q), Vector2(0.7, 0.8), true)
	inn.furnish(w, l)
	if style == 2:
		# enxaimel: reboco com vigas aparentes
		k.box(Vector3(w + 0.3, h1, l + 0.3), Vector3(0, h0 + h1 / 2, 0), PLASTER)
		for s in [-1.0, 1.0]:
			for i in 5:
				k.box(Vector3(0.18, h1, 0.1), Vector3(lerpf(-w / 2, w / 2, i / 4.0), h0 + h1 / 2, s * (l / 2 + 0.17)), WOOD)
				k.box(Vector3(0.1, h1, 0.18), Vector3(s * (w / 2 + 0.17), h0 + h1 / 2, lerpf(-l / 2, l / 2, i / 4.0)), WOOD)
			for y in [h0 + 0.1, h0 + h1 - 0.1]:
				k.box(Vector3(w + 0.4, 0.2, 0.1), Vector3(0, y, s * (l / 2 + 0.17)), WOOD)
				k.box(Vector3(0.1, 0.2, l + 0.4), Vector3(s * (w / 2 + 0.17), y, 0), WOOD)
	else:
		k.box(Vector3(w + 0.5, h1, l + 0.5), Vector3(0, h0 + h1 / 2, 0), WOOD.lightened(0.05 * style))
		for i in 4:  # juntas das tabuas
			k.box(Vector3(w + 0.56, 0.06, l + 0.56), Vector3(0, h0 + 0.3 + i * 0.65, 0), WOOD.darkened(0.35))
	k.gable(w + 0.5, l + 0.5, w * 0.42, Vector3(0, h0 + h1, 0), SHINGLE.lerp(Color(0.44, 0.24, 0.18, 0.7), 0.5 if style == 1 else 0.0), WOOD.darkened(0.1), 0.95)
	# porta, janelas e sacada
	var f := l / 2
	inn.door(dx, f, WOOD.darkened(0.1), WOOD.darkened(0.15))
	_window(k, Vector3(w * 0.22, 1.6, f + 0.02), 0.0, shutter)
	for s in [-0.24, 0.24]:
		_window(k, Vector3(w * s, h0 + 1.35, f + 0.28), 0.0, shutter)
		for side in [-1.0, 1.0]:
			_window(k, Vector3(side * (w / 2 + 0.28), h0 + 1.35, l * s), side * PI / 2, shutter)
			_window(k, Vector3(side * (w / 2 + 0.02), 1.6, l * s), side * PI / 2, shutter)
	if style != 2:
		k.box(Vector3(w + 0.4, 0.14, 1.2), Vector3(0, h0 + 0.05, f + 0.8), WOOD)
		k.box(Vector3(w + 0.4, 0.1, 0.1), Vector3(0, h0 + 1.0, f + 1.35), WOOD)
		for i in 11:
			k.box(Vector3(0.09, 0.9, 0.07), Vector3(lerpf(-w / 2 - 0.1, w / 2 + 0.1, i / 10.0), h0 + 0.55, f + 1.35), WOOD.lightened(0.08))
	k.box(Vector3(0.8, 2.6, 0.8), Vector3(w * 0.24, h0 + h1 + w * 0.3, -l * 0.2), STONE.darkened(0.1))
	# lenha empilhada na lateral
	k.box(Vector3(0.7, 1.2, l * 0.4), Vector3(w / 2 + 0.4, 0.6, -l * 0.2), WOOD_OLD)
	_place(k, x, z, yaw)
	_solid(at, Vector3(w + 0.4, h1, l + 0.4), Vector3(0, h0 + h1 / 2, 0))  # andar de cima = teto


## Casa destruida: paredes de pedra quebradas e vigas queimadas. Da para
## entrar pela frente (lugar de item escondido).
func _ruin(x: float, z: float, yaw: float, w: float, l: float, id: String) -> void:
	var k := MeshKit.new()
	var at := Transform3D(Basis(Vector3.UP, yaw), Vector3(x, ground(x, z), z))
	var inn := Interiors.begin(self, k, at, id)
	inn.loot(Vector3(-w / 2 + 0.95, 0.09, -l / 2 + 0.9), "pote", {"remedio": 1} if id == "ruina_leste" else {"kunai_pequena": 4})
	var burnt := Color(0.1, 0.08, 0.07, 0.6)
	k.box(Vector3(w, 1.6, l), Vector3(0, -0.72, 0), STONE.darkened(0.25))
	# [inicio, fim, altura no inicio, altura no fim]
	for s in [[Vector3(-w / 2, 0, l / 2), Vector3(-w / 2, 0, -l / 2), 1.2, 4.4], [Vector3(-w / 2, 0, -l / 2), Vector3(w / 2, 0, -l / 2), 4.6, 2.6],
			[Vector3(w / 2, 0, -l / 2), Vector3(w / 2, 0, l / 2), 2.4, 0.9], [Vector3(-w / 2, 0, l / 2), Vector3(-w * 0.2, 0, l / 2), 1.3, 2.4]]:
		var a: Vector3 = s[0]
		var b: Vector3 = s[1]
		var n := maxi(2, int(a.distance_to(b) / 1.1))
		var dirv := (b - a) / n
		for i in n:
			var h: float = lerpf(s[2], s[3], (i + 0.5) / n) + rng.randf_range(-0.35, 0.35)
			k.box(Vector3(0.55, h, dirv.length() + 0.02), a + dirv * (i + 0.5) + Vector3(0, h / 2, 0), PLASTER.darkened(rng.randf_range(0.22, 0.45)), atan2(dirv.x, dirv.z))
		_solid(at, Vector3(0.6, 3.0, a.distance_to(b)), (a + b) / 2 + Vector3(0, 1.5, 0), atan2(b.x - a.x, b.z - a.z))
	for i in 4:
		k.xf = Transform3D(Basis(Vector3.UP, rng.randf_range(-0.5, 0.5)) * Basis(Vector3.BACK, rng.randf_range(0.5, 0.95)), Vector3(-w * 0.12 + i * 0.3, 1.7, -l * 0.35 + i * l * 0.17))
		k.box(Vector3(w * 0.75, 0.24, 0.24), Vector3.ZERO, burnt)
	k.xf = Transform3D.IDENTITY
	for i in 14:
		var r := rng.randf_range(0.25, 0.6)
		k.box(Vector3(r, r * 0.7, r), Vector3(rng.randf_range(-w * 0.45, w * 0.55), r * 0.25, rng.randf_range(-l * 0.4, l * 0.7)), STONE.darkened(rng.randf_range(0, 0.3)), rng.randf() * 3.0)
	_place(k, x, z, yaw)


## Celeiro de madeira escurecida (tabia), aberto na frente: da para entrar.
func _barn(x: float, z: float, yaw: float, id: String, gifts: Dictionary) -> void:
	var k := MeshKit.new()
	var w := 7.0
	var l := 8.0
	var h := 3.4
	for part in [[Vector3(0.3, h, l), Vector3(-w / 2, h / 2, 0)], [Vector3(0.3, h, l), Vector3(w / 2, h / 2, 0)], [Vector3(w, h, 0.3), Vector3(0, h / 2, -l / 2)],
			[Vector3(1.6, h, 0.3), Vector3(-w / 2 + 0.8, h / 2, l / 2)], [Vector3(1.6, h, 0.3), Vector3(w / 2 - 0.8, h / 2, l / 2)]]:
		k.box(part[0], part[1], WOOD_OLD.darkened(0.12))
	k.box(Vector3(w + 0.3, 1.4, l + 0.3), Vector3(0, -0.66, 0), STONE)
	for i in 5:
		for s in [-1.0, 1.0]:
			k.box(Vector3(0.12, h, 0.18), Vector3(s * (w / 2 + 0.17), h / 2, lerpf(-l / 2, l / 2, i / 4.0)), WOOD)
	k.box(Vector3(w, 0.3, 0.35), Vector3(0, h, l / 2), WOOD)
	k.gable(w + 0.3, l + 0.3, 2.6, Vector3(0, h, 0), SHINGLE, WOOD_OLD.darkened(0.2), 1.0)
	k.box(Vector3(2.6, 1.3, 1.8), Vector3(-1.8, 0.65, -2.8), HAY)  # feno
	k.box(Vector3(1.6, 0.9, 1.4), Vector3(1.9, 0.45, -3.0), HAY.darkened(0.08), 0.3)
	var mi := _place(k, x, z, yaw)
	var at := mi.transform
	_solid(at, Vector3(0.4, h, l), Vector3(-w / 2, h / 2, 0))
	_solid(at, Vector3(0.4, h, l), Vector3(w / 2, h / 2, 0))
	_solid(at, Vector3(w, h, 0.4), Vector3(0, h / 2, -l / 2))
	_solid(at, Vector3(1.6, h, 0.4), Vector3(-w / 2 + 0.8, h / 2, l / 2))
	_solid(at, Vector3(1.6, h, 0.4), Vector3(w / 2 - 0.8, h / 2, l / 2))
	_solid(at, Vector3(2.6, 1.3, 1.8), Vector3(-1.8, 0.65, -2.8))
	_solid(at, Vector3(w + 0.6, 0.5, l + 0.6), Vector3(0, h + 0.7, 0))  # teto: segura a camera
	rooms[id] = {"at": at, "inv": at.affine_inverse(), "half": Vector2(w / 2, l / 2), "h": h, "stone": true, "door": at * Vector3(0, 0, l / 2)}
	doors.append([at * Vector3(0, 0, l / 2), at.basis * Vector3.BACK])
	Interiors.begin(self, k, at, id).loot(Vector3(0.4, 0.09, -3.2), "pote", gifts)


func _church(x: float, z: float, yaw: float, id: String, s := 1.0) -> void:
	var k := MeshKit.new()
	var at := Transform3D(Basis(Vector3.UP, yaw), Vector3(x, ground(x, z), z))
	k.xf = Transform3D(Basis.from_scale(Vector3.ONE * s), Vector3.ZERO)
	var white := Color(0.85, 0.81, 0.73, 0.4)
	for sd in [-1.0, 1.0]:
		k.box(Vector3(0.24, 2.0, 12.4), Vector3(sd * 3.58, -0.6, 0), STONE)
	k.gable(7, 12, 4.4, Vector3(0, 5.5, 0), SHINGLE.darkened(0.1), white, 0.5)
	for i in 4:  # abside: so a metade de fora
		var a0 := PI / 2 + PI * i / 4
		var a1 := a0 + PI / 4
		var d0 := Vector3(sin(a0), 0, cos(a0)) * 2.6
		var d1 := Vector3(sin(a1), 0, cos(a1)) * 2.6
		var o := Vector3(0, 0, -5.95)
		k.quad(o + d0, o + d1, o + d1 + Vector3.UP * 5, o + d0 + Vector3.UP * 5, d0 + d1, white)
	k.cone(2.9, 0.0, 2.6, Vector3(0, 5.0, -6), SHINGLE.darkened(0.1), 8, PI / 8)
	# torre com a flecha fina, tipica do Tirol
	k.box(Vector3(3.4, 13, 3.4), Vector3(-4.6, 6.5, 3.6), white.darkened(0.05))
	k.box(Vector3(3.8, 0.4, 3.8), Vector3(-4.6, 9.4, 3.6), STONE)
	k.box(Vector3(3.8, 0.4, 3.8), Vector3(-4.6, 13.0, 3.6), STONE)
	for i in 4:
		var d := Vector3(sin(i * PI / 2), 0, cos(i * PI / 2))
		k.box(Vector3(1.1, 1.9, 0.12), Vector3(-4.6, 11.2, 3.6) + d * 1.71, Color(0.12, 0.1, 0.1), i * PI / 2)
	k.cone(2.75, 0.0, 9.5, Vector3(-4.6, 13.2, 3.6), Color(0.42, 0.2, 0.15, 0.7), 4, PI / 4)
	k.box(Vector3(0.12, 1.5, 0.12), Vector3(-4.6, 23.2, 3.6), Color(0.2, 0.17, 0.12))
	k.box(Vector3(0.8, 0.12, 0.12), Vector3(-4.6, 23.4, 3.6), Color(0.2, 0.17, 0.12))
	# portal e janelas altas
	k.cone(0.8, 0.8, 0.2, Vector3(0, 6.6, 5.9), Color(0.15, 0.17, 0.25), 8)
	for i in 3:
		for sd in [-1.0, 1.0]:
			k.box(Vector3(0.14, 2.4, 0.8), Vector3(sd * 3.5, 3.2, -3.5 + i * 3.0), Color(0.15, 0.17, 0.25))
	# por dentro (em metros de verdade, sem a escala)
	k.xf = Transform3D.IDENTITY
	var w := 7.0 * s
	var l := 12.0 * s
	var h := 5.5 * s
	var inn := Interiors.begin(self, k, at, id)
	inn.shell(w, l, h, 0.0, white, STONE.darkened(0.2), true)
	inn.door(0.0, l / 2, STONE, WOOD.darkened(0.2))
	k.box(Vector3(w - 0.4, 0.12, l - 0.4), Vector3(0, h - 0.02, 0), WOOD.darkened(0.2))  # forro
	inn.beams(w, l, h - 0.05)
	for i in 3:
		for sd in [-1.0, 1.0]:
			inn.pane(Vector3(sd * (w / 2 - 0.32), 3.2 * s, (-3.5 + i * 3.0) * s), Vector2(0.75 * s, 2.2 * s), true)
	if id == "igreja":
		inn.pews(4, 2.6, 1.5, w)
		inn.altar(-l / 2 + 1.7)
		inn.loot(Vector3(2.2, 0.05, -l / 2 + 0.9), "bau", {"remedio": 2, "kunai_classica": 3})
	else:
		inn.altar(-l / 2 + 1.15, 1.2)
		inn.loot(Vector3(-w / 2 + 0.95, 0.05, 0.2), "bau", {"shuriken_gigante": 2, "remedio": 1}, PI / 2)
	_place(k, x, z, yaw)
	_solid(at, Vector3(w + 0.3, 0.5, l + 0.3), Vector3(0, h + 0.3, 0))
	_solid(at, Vector3(3.6, 14, 3.6) * s, Vector3(-4.6 - 0.3, 6.5, 3.6) * s)
	_solid(at, Vector3(4.6, 6, 2.6) * s, Vector3(0, 2.5, -7.3) * s)


func _village() -> void:
	var c := Vector2(0, 102)
	# [angulo em graus, raio, largura, comprimento, estilo]; frente para a praca
	for h in [[62, 24.5, 7.5, 8.5, 0, "ferreiro"], [92, 24, 8.5, 8, 2, "taverna"], [122, 24.5, 7.0, 8.5, 1, "familia"], [150, 24.5, 6.5, 7.5, 3, "ruina_leste"],
			[212, 25, 7.0, 8.0, 2, "curandeira"], [242, 24.5, 8.0, 8.5, 1, "armazem"], [298, 25, 8.0, 8.0, 3, "ruina_oeste"], [326, 25, 7.0, 8.0, 2, "tecela"]]:
		var a := deg_to_rad(h[0])
		_house(c.x + sin(a) * h[1], c.y + cos(a) * h[1], a + PI + deg_to_rad(rng.randf_range(-7, 7)), h[2], h[3], h[4], h[5])
	_church(-1.5, 125, PI, "igreja")
	# fonte da praca
	var k := MeshKit.new()
	k.cone(2.0, 2.0, 0.75, Vector3.ZERO, STONE, 8)
	k.cone(1.7, 1.7, 0.03, Vector3(0, 0.75, 0), Color(0.16, 0.36, 0.38), 8)
	k.cone(0.35, 0.25, 2.0, Vector3.ZERO, STONE.lightened(0.08), 6)
	k.cone(0.4, 0.0, 0.5, Vector3(0, 2.0, 0), STONE, 6)
	var f := _place(k, 0, 101)
	_solid_round(f.position, 2.0, 1.0)
	# carroca, caixotes e barris
	k = MeshKit.new()
	k.box(Vector3(1.6, 0.12, 2.8), Vector3(0, 0.8, 0), WOOD)
	for s in [-1.0, 1.0]:
		k.box(Vector3(0.08, 0.5, 2.8), Vector3(s * 0.8, 1.05, 0), WOOD.lightened(0.08))
		k.box(Vector3(0.1, 0.1, 1.9), Vector3(s * 0.5, 0.6, 2.2), WOOD)
		for i in 4:
			k.box(Vector3(0.1, 1.2, 0.16), Vector3(s * 0.95, 0.6, -0.4), WOOD.darkened(0.2), 0.0, 0.0)
			k.xf = Transform3D(Basis(Vector3.RIGHT, PI / 4 * (i + 1)), Vector3(0, 0.6, -0.4)) * Transform3D(Basis.IDENTITY, Vector3(0, -0.6, 0.4))
		k.xf = Transform3D.IDENTITY
	k.box(Vector3(1.3, 0.6, 1.8), Vector3(0, 1.1, -0.3), HAY)
	var cart := _place(k, 9, 92, 0.7)
	_solid(cart.transform, Vector3(2, 1.5, 3), Vector3(0, 0.75, 0))
	# sinais do ataque: carroca tombada na entrada, caixotes e lancas no chao
	var fallen := MeshInstance3D.new()
	fallen.mesh = cart.mesh
	fallen.position = Vector3(-6.5, ground(-6.5, 84) + 0.9, 84)
	fallen.rotation = Vector3(0, 1.2, 1.75)
	add_child(fallen)
	_solid(Transform3D(Basis(Vector3.UP, 1.2), fallen.position), Vector3(1.8, 1.8, 3), Vector3.ZERO)
	k = MeshKit.new()
	for i in 9:
		var q := Vector2(rng.randf_range(-13, 12), rng.randf_range(84, 114))
		if q.distance_to(Vector2(0, 101)) < 4.0 or absf(q.x) < 3.0:
			continue
		var g := ground(q.x, q.y)
		if i % 3 == 0:
			k.xf = Transform3D(Basis(Vector3.UP, rng.randf() * 6.0) * Basis(Vector3.RIGHT, 0.45), Vector3(q.x, g, q.y))
			k.box(Vector3(0.05, 2.4, 0.05), Vector3(0, 0.9, 0), WOOD)  # lanca cravada
			k.cone(0.07, 0.0, 0.3, Vector3(0, 2.1, 0), Color(0.4, 0.4, 0.42), 4)
			k.xf = Transform3D.IDENTITY
		else:
			var r := rng.randf_range(0.5, 0.8)
			k.box(Vector3(r, r * 0.8, r), Vector3(q.x, g + r * 0.35, q.y), WOOD_OLD, rng.randf() * 3.0, 0.03 * i)
	_place(k, 0, 0, 0.0, 0.0)
	for p in [Vector2(-10, 96), Vector2(-11, 97.2), Vector2(12, 108), Vector2(-9, 113)]:
		k = MeshKit.new()
		k.cone(0.38, 0.45, 0.5, Vector3.ZERO, WOOD.lightened(0.08), 9)
		k.cone(0.45, 0.38, 0.5, Vector3(0, 0.5, 0), WOOD.lightened(0.08), 9)
		k.cone(0.47, 0.47, 0.08, Vector3(0, 0.46, 0), Color(0.25, 0.24, 0.23), 9)
		_solid_round(_place(k, p.x, p.y).position, 0.45, 1.0)
	# entradas da aldeia
	_shrine(5.5, 72, PI)
	_shrine(-34, 108, -PI / 2)


## Oratorio de beira de estrada (comum nas trilhas dos Alpes).
func _shrine(x: float, z: float, yaw: float) -> void:
	var k := MeshKit.new()
	k.box(Vector3(0.9, 2.0, 0.7), Vector3(0, 0.8, 0), STONE.lightened(0.1))
	k.box(Vector3(0.55, 0.7, 0.1), Vector3(0, 1.35, 0.34), Color(0.16, 0.2, 0.3))
	k.gable(1.0, 0.8, 0.6, Vector3(0, 1.8, 0), SHINGLE, WOOD, 0.22, 0.08)
	var mi := _place(k, x, z, yaw)
	_solid(mi.transform, Vector3(0.9, 2.2, 0.7), Vector3(0, 1.1, 0))


func _landmarks() -> void:
	_barn(44, 48, -2.5, "celeiro", {"shuriken_4": 5})
	_barn(-68, 92, 0.9, "celeiro_lago", {"remedio": 1})
	_covers()
	for p in [Vector2(30, 46), Vector2(41, 31), Vector2(27, 33)]:  # montes de feno
		var k := MeshKit.new()
		k.cone(1.3, 1.1, 1.0, Vector3.ZERO, HAY.darkened(0.05), 9)
		k.cone(1.1, 0.1, 1.2, Vector3(0, 1.0, 0), HAY, 9)
		_solid_round(_place(k, p.x, p.y).position, 1.2, 1.8)
	# cercas de madeira na estrada e no pasto
	_fence([Vector2(-5, 6), Vector2(-2, 18), Vector2(1, 30), Vector2(-3, 42), Vector2(-11, 52)])
	_fence([Vector2(5, 4), Vector2(9, 18)])
	_fence([Vector2(24, 50), Vector2(33, 55), Vector2(40, 54)])
	_fence([Vector2(46, 28), Vector2(51, 36), Vector2(51, 43)])
	_pier()
	# capela do bosque e o pedestal da arma escondida
	_church(78, 178, -2.35, "capela", 0.7)
	var ped := MeshKit.new()
	ped.cone(1.5, 1.4, 0.3, Vector3.ZERO, STONE, 8)
	ped.cone(0.55, 0.45, 0.8, Vector3(0, 0.3, 0), STONE.lightened(0.1), 8)
	_solid_round(_place(ped, 70, 170).position, 0.6, 1.1)
	_bridge()
	_castle()


## Pilhas de lenha e feno na beira do caminho: escondem quem espera atras.
func _covers() -> void:
	for c in [[9.0, 28.6, 0.2], [-10.6, 55.6, -0.3], [-3.0, 61.0, 0.3], [-1.0, 254.6, 0.6], [-8.6, 274.6, -0.7]]:
		var k := MeshKit.new()
		for y in 6:
			for i in 3:
				var tone := WOOD_OLD.darkened(rng.randf_range(0.0, 0.3))
				k.box(Vector3(2.7 + rng.randf_range(-0.2, 0.2), 0.3, 0.3), Vector3(rng.randf_range(-0.08, 0.08), 0.1 + y * 0.31, (i - 1) * 0.31), tone)
		for e in [-1.0, 1.0]:
			k.box(Vector3(0.12, 2.5, 0.12), Vector3(e * 1.1, 0.8, 0.52), WOOD)
			k.box(Vector3(0.12, 2.5, 0.12), Vector3(e * 1.1, 0.8, -0.52), WOOD)
		var mi := _place(k, c[0], c[1], c[2])
		_solid(mi.transform, Vector3(2.8, 2.1, 1.0), Vector3(0, 0.95, 0))


func _fence(pts: Array) -> void:
	var k := MeshKit.new()
	for i in pts.size() - 1:
		var a: Vector2 = pts[i]
		var b: Vector2 = pts[i + 1]
		var n := maxi(1, int(round(a.distance_to(b) / 2.2)))
		for j in n:
			var p := a.lerp(b, float(j) / n)
			var q := a.lerp(b, float(j + 1) / n)
			var p3 := Vector3(p.x, ground(p.x, p.y), p.y)
			var q3 := Vector3(q.x, ground(q.x, q.y), q.y)
			var mid := (p3 + q3) * 0.5
			var yaw := atan2(q.x - p.x, q.y - p.y)
			k.box(Vector3(0.13, 1.5, 0.13), p3 + Vector3(0, 0.45, 0), WOOD_OLD, yaw)
			var len3 := p3.distance_to(q3)
			var b3 := Basis.looking_at(q3 - p3, Vector3.UP)
			for y in [0.5, 0.95]:
				k.xf = Transform3D(b3, mid + Vector3(0, y, 0))
				k.box(Vector3(0.06, 0.13, len3 + 0.2), Vector3.ZERO, WOOD_OLD.lightened(0.06))
			k.xf = Transform3D.IDENTITY
			_solid(Transform3D(b3, mid), Vector3(0.15, 1.1, len3), Vector3(0, 0.55, 0))
	var mi := MeshInstance3D.new()
	mi.mesh = k.mesh()
	add_child(mi)


## Pier do lago: plataforma de madeira entrando na agua.
func _pier() -> void:
	var k := MeshKit.new()
	var x0 := -69.0
	var x1 := -86.0
	var y := LAKE.y + 0.75
	var mid := Vector3((x0 + x1) / 2, y, 108)
	var l := x0 - x1
	for i in int(l / 0.42):
		k.box(Vector3(0.38, 0.1, 2.4), Vector3(-l / 2 + 0.2 + i * 0.42, 0, 0), WOOD_OLD.darkened(rng.randf_range(0, 0.18)))
	for i in 6:
		for s in [-1.0, 1.0]:
			k.box(Vector3(0.22, 3.4, 0.22), Vector3(lerpf(-l / 2 + 0.3, l / 2 - 0.3, i / 5.0), -1.2, s * 1.1), WOOD)
	var mi := _place(k, mid.x, mid.z, 0.0, y)
	_solid(mi.transform, Vector3(l, 0.2, 2.4), Vector3(0, -0.05, 0))
	_ramp(Vector3(x0 - 0.05, y + 0.05, 108), Vector3(1, 0, 0), 2.4)


## Rampa de tabuas da ponta de uma plataforma ate o chao (sem degrau).
func _ramp(top: Vector3, out: Vector3, width: float) -> void:
	var l := 2.4
	var foot := top + out * l
	foot.y = minf(ground(foot.x, foot.z) - 0.1, top.y - 0.1)
	var b := Basis.looking_at(foot - top, Vector3.UP)
	var at := Transform3D(b, (top + foot) * 0.5)
	var size := Vector3(width, 0.12, top.distance_to(foot))
	var k := MeshKit.new()
	k.xf = at
	k.box(size, Vector3(0, -0.06, 0), WOOD_OLD.darkened(0.1))
	_place(k, 0, 0, 0.0, 0.0)
	_solid(at, size, Vector3(0, -0.06, 0))


## Ponte coberta de madeira sobre a garganta.
func _bridge() -> void:
	var k := MeshKit.new()
	var l := 26.0
	var y := 14.15
	k.box(Vector3(5.0, 0.35, l), Vector3(0, -0.18, 0), WOOD)
	for i in 32:
		k.box(Vector3(4.6, 0.06, 0.72), Vector3(0, 0.02, -l / 2 + 0.4 + i * 0.81), WOOD_OLD.darkened(rng.randf_range(0, 0.2)))
	for s in [-1.0, 1.0]:
		k.box(Vector3(0.16, 1.05, l), Vector3(s * 2.3, 0.55, 0), WOOD_OLD.darkened(0.15))
		k.box(Vector3(0.3, 0.3, l), Vector3(s * 2.3, 3.3, 0), WOOD)
		for i in 9:
			k.box(Vector3(0.26, 3.4, 0.26), Vector3(s * 2.3, 1.65, lerpf(-l / 2 + 0.3, l / 2 - 0.3, i / 8.0)), WOOD)
		# escoras apoiadas na rocha
		for e in [-1.0, 1.0]:
			k.xf = Transform3D(Basis(Vector3.RIGHT, e * 0.85), Vector3(s * 2.0, -2.6, e * 5.5))
			k.box(Vector3(0.4, 8.0, 0.4), Vector3.ZERO, WOOD)
			k.xf = Transform3D.IDENTITY
	k.gable(5.0, l, 1.9, Vector3(0, 3.4, 0), SHINGLE, WOOD, 0.6, 0.15)
	for s in [-1.0, 1.0]:
		k.box(Vector3(6.4, 5, 2.4), Vector3(0, -2.6, s * 11.6), STONE)
	var mi := _place(k, 0, GORGE_Z, 0.0, y)
	_solid(mi.transform, Vector3(5.0, 0.4, l), Vector3(0, -0.18, 0))
	for s in [-1.0, 1.0]:
		_ramp(Vector3(0, y + 0.05, GORGE_Z + s * (l / 2 - 0.05)), Vector3(0, 0, s), 5.0)
		_solid(mi.transform, Vector3(0.3, 3.4, l), Vector3(s * 2.3, 1.7, 0))


## Muralha com ameias entre dois pontos locais.
func _rampart(k: MeshKit, at: Transform3D, a: Vector3, b: Vector3, h: float) -> void:
	var l := a.distance_to(b)
	var yaw := atan2(b.x - a.x, b.z - a.z)
	var mid := (a + b) * 0.5
	k.box(Vector3(1.8, h + 3, l), mid + Vector3(0, h / 2 - 1.5, 0), STONE, yaw)
	k.box(Vector3(2.1, 0.3, l), mid + Vector3(0, h - 0.6, 0), STONE.darkened(0.15), yaw)
	var n := int(l / 1.9)
	for i in n:
		var p := a.lerp(b, (i + 0.5) / n)
		k.box(Vector3(0.6, 0.95, 0.95), p + Vector3(0, h + 0.45, 0) + mid.normalized() * 0.55, STONE.lightened(rng.randf_range(0, 0.1)), yaw)
	_solid(at, Vector3(1.8, h + 3, l), mid + Vector3(0, h / 2 - 1.5, 0), yaw)


func _round_tower(k: MeshKit, at: Transform3D, p: Vector3, r: float, h: float, roof: bool) -> void:
	k.cone(r * 1.12, r, h + 2, p - Vector3(0, 2, 0), STONE.lightened(0.04), 12)
	k.cone(r * 1.18, r * 1.18, 0.9, p + Vector3(0, h, 0), STONE.darkened(0.1), 12)
	if roof:
		k.cone(r * 1.35, 0.0, r * 2.1, p + Vector3(0, h + 0.9, 0), Color(0.36, 0.2, 0.17, 0.7), 12)
	else:
		for i in 8:
			var a := TAU * i / 8
			k.box(Vector3(0.9, 0.9, 0.55), p + Vector3(sin(a) * r, h + 1.3, cos(a) * r), STONE, a)
	_solid_round(at * p - Vector3(0, 2, 0), r * 1.1, h + 4)


## Rocca Cinerea: castelo em ruinas. O patio e a arena do chefe.
func _castle() -> void:
	var k := MeshKit.new()
	var at := Transform3D(Basis.IDENTITY, Vector3(0, 22, 324))
	var pts: Array[Vector3] = []
	for i in 9:  # poligono aberto no lado sul (portao)
		var a := deg_to_rad(180.0 + 15.0 + i * 330.0 / 8.0)
		pts.append(Vector3(sin(a), 0, cos(a)) * 24.0)
	for i in 8:
		var h := 7.0
		if i == 2:
			h = 4.0  # trecho desabado
		_rampart(k, at, pts[i], pts[i + 1], h)
	for i in range(1, 8):
		_round_tower(k, at, pts[i], 2.4, 6.5 if i in [2, 3] else 9.5, i in [1, 5, 7])
	# portao entre duas torres
	for e in [pts[0], pts[8]]:
		_round_tower(k, at, e, 3.0, 10.0, true)
	var gz := pts[0].z
	k.box(Vector3(8, 4.0, 2.4), Vector3(0, 6.6, gz), STONE)
	for i in 5:
		k.box(Vector3(0.95, 0.95, 0.7), Vector3(-3.4 + i * 1.7, 9.0, gz - 0.8), STONE.lightened(0.06))
	for s in [-1.0, 1.0]:
		k.box(Vector3(1.2, 5, 2.4), Vector3(s * 2.9, 2.4, gz), STONE.darkened(0.08))
		_solid(at, Vector3(1.6, 5, 2.4), Vector3(s * 3.0, 2.4, gz))
		k.box(Vector3(0.18, 4.0, 2.1), Vector3(s * 2.25, 2.0, gz + 2.2), WOOD, 0.0)
	for i in 6:
		k.box(Vector3(0.12, 1.0, 0.12), Vector3(-2.0 + i * 0.8, 4.2, gz - 0.6), Color(0.2, 0.19, 0.18))
	_solid(at, Vector3(8, 4, 2.4), Vector3(0, 6.6, gz))
	# torre de menagem no fundo
	var kz := 15.0
	var keep := Interiors.begin(self, k, at * Transform3D(Basis(Vector3.UP, PI), Vector3(0, 0, kz)), "torre")
	k.xf = Transform3D(Basis(Vector3.UP, PI), Vector3(0, 0, kz))
	keep.shell(9.4, 9.4, 3.6, 0.0, STONE.darkened(0.08), STONE.darkened(0.3), true)
	keep.beams(9.4, 9.4, 3.6)
	keep.table(Vector3(-3.6, 0, -0.6), Vector2(1.0, 2.2))
	keep.candle(Vector3(-3.6, 0.86, -1.0))
	keep.shelf(Vector3(2.6, 0, -4.1), false, 2.4)
	keep.barrel(Vector3(3.8, 0, 1.0))
	keep.altar(-3.2, 1.4)
	keep.loot(Vector3(-2.2, 0.05, -3.6), "bau", {"remedio": 3, "kunai_classica": 8, "shuriken_gigante": 3, "shuriken_8": 18})
	k.xf = Transform3D.IDENTITY
	k.box(Vector3(8.6, 15.4, 8.6), Vector3(0, 11.3, kz), STONE.lightened(0.05))
	k.box(Vector3(9.6, 0.9, 9.6), Vector3(0, 18.6, kz), STONE.darkened(0.1))
	for i in 5:
		for s in [-1.0, 1.0]:
			k.box(Vector3(1.0, 1.1, 0.7), Vector3(-4.2 + i * 2.1, 19.5, kz + s * 4.4), STONE)
			k.box(Vector3(0.7, 1.1, 1.0), Vector3(s * 4.4, 19.5, kz - 4.2 + i * 2.1), STONE)
	for y in [7.5, 12.5]:
		for x in [-2.0, 2.0]:
			k.box(Vector3(0.7, 1.9, 0.2), Vector3(x, y, kz - 4.3), Color(0.1, 0.1, 0.12))
	k.box(Vector3(2.2, 5.0, 0.12), Vector3(0, 13.0, kz - 4.45), Color(0.42, 0.08, 0.07))  # estandarte
	_solid(at, Vector3(9.4, 15, 9.4), Vector3(0, 11.1, kz))
	_place(k, at.origin.x, at.origin.z, 0.0, at.origin.y)


# ------------------------------------------------------------------ natureza

## Conifera de verdade: tronco + saias de galhos recortados (textura).
func _conifer(quad: int, levels: int, per: int, w0: float, w1: float, y0: float, step: float, drop: float) -> ArrayMesh:
	var k := MeshKit.new()
	k.cone(0.2, 0.06, y0 + step * levels, Vector3(0, -0.4, 0), WOOD.darkened(0.25), 6 if per > 5 else 3)
	var m := k.mesh()
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()
	var u := PackedVector2Array()
	var r := RandomNumberGenerator.new()
	r.seed = 11 + quad
	for l in levels:
		var f := float(l) / (levels - 1)
		var w := lerpf(w0, w1, pow(f, 0.85))
		var top := y0 + l * step + drop * lerpf(1.0, 0.75, f)
		var cards := per if l < levels - 2 else per - 2
		for i in cards:
			var a := TAU * (i + r.randf_range(-0.12, 0.12)) / cards + l * 0.63
			var len := w * r.randf_range(0.85, 1.15)
			var dy := drop * r.randf_range(0.8, 1.1) * lerpf(1.0, 0.8, f)
			var half := PI / cards * 1.35
			var d0 := Vector3(sin(a - half), 0, cos(a - half))
			var d1 := Vector3(sin(a + half), 0, cos(a + half))
			var mid := Vector3(sin(a), 0, cos(a))
			var pts := [mid * 0.03 + d0 * 0.1 + Vector3.UP * top, mid * 0.03 + d1 * 0.1 + Vector3.UP * top,
				d1 * len + Vector3.UP * (top - dy), d0 * len + Vector3.UP * (top - dy)]
			var tex := [Vector2(0.18, 0.0), Vector2(0.82, 0.0), Vector2(1.0, 1.0), Vector2(0.0, 1.0)]
			for q: int in [0, 1, 2, 0, 2, 3]:
				var p: Vector3 = pts[q]
				v.append(p)
				# normal "de volume": a copa inteira pega luz como um corpo so
				n.append((Vector3(p.x, 0, p.z).normalized() + Vector3.UP * 0.55).normalized())
				# mais escuro perto do tronco e embaixo (sombra de graca)
				var sh := (0.45 if q < 2 else 1.0) * lerpf(0.75, 1.1, f)
				c.append(Color(sh, sh, sh, (0.2 if q < 2 else 1.0) * (0.4 + f)))
				u.append(_foliage_uv(tex[q], quad))
	_add_foliage(m, v, n, c, u)
	return m


func _foliage_uv(p: Vector2, quad: int) -> Vector2:
	return (p * 0.985 + Vector2(0.0075, 0.0075) + Vector2(quad % 2, quad / 2)) * 0.5


func _add_foliage(m: ArrayMesh, v: PackedVector3Array, n: PackedVector3Array, c: PackedColorArray, u: PackedVector2Array) -> void:
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_NORMAL] = n
	arr[Mesh.ARRAY_COLOR] = c
	arr[Mesh.ARRAY_TEX_UV] = u
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	m.surface_set_material(m.get_surface_count() - 1, MapMaterials.foliage())


func _fir() -> ArrayMesh:
	return _conifer(0, 8, 7, 1.95, 0.4, 0.5, 0.85, 1.75)


## Larico: a conifera que fica dourada no outono dos Alpes.
func _larch() -> ArrayMesh:
	return _conifer(1, 8, 7, 1.6, 0.35, 1.0, 0.85, 1.6)


func _boulder() -> ArrayMesh:
	var k := MeshKit.new()
	var r := RandomNumberGenerator.new()
	r.seed = 5
	var rings: Array = []
	for l in 5:
		var a := PI * l / 4.0
		var ring := PackedVector3Array()
		for i in 7:
			var b := TAU * i / 7.0 + l * 0.4
			var rr := 1.0 if l in [0, 4] else r.randf_range(0.8, 1.2)
			ring.append(Vector3(sin(a) * sin(b), cos(a) * 0.75, sin(a) * cos(b)) * rr)
		rings.append(ring)
	for l in 4:
		for i in 7:
			var p0: Vector3 = rings[l][i]
			k.quad(p0, rings[l][(i + 1) % 7], rings[l + 1][(i + 1) % 7], rings[l + 1][i], p0 + rings[l + 1][(i + 1) % 7], ROCK.lightened(r.randf_range(0, 0.12)))
	return k.mesh()


## Moita de capim: tres planos cruzados com a textura.
func _tuft(quad: int) -> ArrayMesh:
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()
	var u := PackedVector2Array()
	for i in 3:
		var a := PI * i / 3.0
		var d := Vector3(sin(a), 0, cos(a)) * 0.3
		var pts := [-d + Vector3.UP * 0.34, d + Vector3.UP * 0.34, d, -d]
		var tex := [Vector2(0, 0), Vector2(1, 0), Vector2(1, 1), Vector2(0, 1)]
		for q: int in [0, 1, 2, 0, 2, 3]:
			v.append(pts[q])
			n.append(Vector3.UP)  # luz igual a do chao
			var sh := 1.0 if q < 2 else 0.6
			c.append(Color(sh, sh, sh, 0.9 if q < 2 else 0.0))
			u.append(_foliage_uv(tex[q], quad))
	var m := ArrayMesh.new()
	_add_foliage(m, v, n, c, u)
	return m


func _nature() -> void:
	var groups := {}  # "tipo/pedaco" -> transformacoes
	# arvores: mais fechadas no bosque, abertas no pasto
	for t in 9000:
		var x := rng.randf_range(X0 + 3, -X0 - 23)
		var z := rng.randf_range(Z0 + 3, Z0 + NZ * CELL - 3)
		var d := walk_dist(x, z)
		if d < 1.8:
			continue
		var forest := 1.0 if z > 128 and z < 212 else 0.0
		var dens := noise.get_noise_2d(x * 1.4 + 300, z * 1.4) + 0.12 + forest * 0.45
		# deixa a vista do lago aberta
		if x < -60 and absf(z - LAKE.z) < 45:
			dens -= 0.3
		if rng.randf() > dens * (0.75 if d > 5.0 else 0.35):
			continue
		var y := ground(x, z)
		if absf(z - GORGE_Z - 7.0 * sin(x * 0.03)) < 10.0 or y < LAKE.y + 0.8:
			continue
		if Vector2(x, z - 324).length() < 34.0:
			continue
		var s := rng.randf_range(0.8, 1.55)
		var kind := "larico" if noise.get_noise_2d(x * 2.0, z * 2.0 + 500) > 0.12 else "abeto"
		_add_group(groups, kind, Vector3(x, y - 0.2, z), s, Vector3(1, rng.randf_range(0.9, 1.25), 1), 48.0)
		if d < 7.0:
			_solid_round(Vector3(x, y - 0.3, z), 0.24 * s, 4.0)
	# algumas arvores dentro das zonas livres
	for p in [Vector2(25, 41), Vector2(38, 52), Vector2(-52, 96), Vector2(-54, 118), Vector2(-64, 119), Vector2(68, 180), Vector2(83, 168), Vector2(66, 166)]:
		var y := ground(p.x, p.y)
		_add_group(groups, "larico", Vector3(p.x, y - 0.1, p.y), 1.2, Vector3.ONE, 70.0)
		_solid_round(Vector3(p.x, y - 0.3, p.y), 0.28, 4.0)
	# pedras nos barrancos e na garganta
	for t in 900:
		var x := rng.randf_range(X0 + 3, -X0 - 23)
		var z := rng.randf_range(Z0 + 3, Z0 + NZ * CELL - 3)
		var d := walk_dist(x, z)
		if d < -1.5 or d > 30.0 or rng.randf() > 0.55 or Vector2(x, z - 324).length() < 27.0 or Vector2(x, z - 102).length() < 30.0:
			continue
		var s := rng.randf_range(0.25, 1.5) if d > 1.5 else rng.randf_range(0.15, 0.4)
		_add_group(groups, "pedra", Vector3(x, ground(x, z) - s * 0.15, z), s, Vector3(rng.randf_range(0.8, 1.3), rng.randf_range(0.7, 1.2), 1), 90.0)
	# capim baixo, so perto de onde se anda (some de longe)
	for t in 24000:
		var x := rng.randf_range(-90, 95)
		var z := rng.randf_range(-12, 300)
		var d := walk_dist(x, z)
		if d > 1.5 or Vector2(x, z - 102).length() < 15.0 or room_at(Vector3(x, ground(x, z), z), 0.4) != "":
			continue
		var y := ground(x, z)
		if y < LAKE.y + 0.7 or absf(z - GORGE_Z) < 13.0 or _path_dist(x, z) < 2.4:
			continue
		_add_group(groups, "capim" if noise.get_noise_2d(x * 2.3 + 90.0, z * 2.3) < 0.05 else "palha", Vector3(x, y - 0.02, z), rng.randf_range(0.8, 1.7), Vector3.ONE, 24.0)
	# floresta distante, nas encostas
	for t in 3800:
		var x := rng.randf_range(-420, 420)
		var z := rng.randf_range(-330, 640)
		if x > X0 and x < X0 + NX * CELL and z > Z0 and z < Z0 + NZ * CELL:
			continue
		var s := sample(x, z)
		if s.y > 230.0 or noise.get_noise_2d(x, z + 900) < -0.15:
			continue
		_add_group(groups, "longe", Vector3(x, s.x - 1.5, z), rng.randf_range(1.2, 2.0), Vector3.ONE, 280.0)
	var meshes := {"abeto": _fir(), "larico": _larch(), "pedra": _boulder(), "capim": _tuft(2), "palha": _tuft(3), "longe": _conifer(0, 4, 5, 2.1, 0.7, 0.3, 1.6, 2.9),
		"larico_longe": _conifer(1, 4, 5, 1.75, 0.6, 0.8, 1.6, 2.7)}
	_plant(groups, meshes, {"abeto": "longe", "larico": "larico_longe"}, ["capim", "palha", "longe"], {"capim": 42.0, "palha": 42.0})


## Desenha os grupos de plantas e pedras. far_of: versao simples para longe;
## flat: nao fazem sombra; reach: somem a esta distancia.
func _plant(groups: Dictionary, meshes: Dictionary, far_of: Dictionary, flat: Array, reach: Dictionary) -> void:
	const LOD := 75.0  # daqui para longe, arvore simples (menos folhas sobrepostas)
	for key: String in groups:
		var kind := key.get_slice("/", 0)
		var list: Array = groups[key]
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = meshes[kind]
		mm.instance_count = list.size()
		var center := Vector3.ZERO
		for xf: Transform3D in list:
			center += xf.origin
		center /= list.size()
		for i in list.size():
			var xf: Transform3D = list[i]
			xf.origin -= center
			mm.set_instance_transform(i, xf)
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = mm
		mi.position = center
		if kind in flat:
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		if reach.has(kind):
			mi.visibility_range_end = reach[kind]
		add_child(mi)
		if far_of.has(kind):
			mi.visibility_range_end = LOD
			var far_mm := MultiMesh.new()
			far_mm.transform_format = MultiMesh.TRANSFORM_3D
			far_mm.mesh = meshes[far_of[kind]]
			far_mm.instance_count = list.size()
			for i in list.size():
				far_mm.set_instance_transform(i, Transform3D(list[i].basis, list[i].origin - center))
			var far := MultiMeshInstance3D.new()
			far.multimesh = far_mm
			far.position = center
			far.visibility_range_begin = LOD
			far.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			add_child(far)
			# de perto se ve a completa, mas quem faz a sombra e a simples
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			var shade := MultiMeshInstance3D.new()
			shade.multimesh = far_mm
			shade.position = center
			shade.visibility_range_end = LOD
			shade.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY
			add_child(shade)


func _path_dist(x: float, z: float) -> float:
	var p := Vector2(x, z)
	var pd := INF
	for s in segs:
		var rel: Vector2 = p - s[0]
		pd = minf(pd, (rel - s[1] * clampf(rel.dot(s[1]) * s[2], 0.0, 1.0)).length())
	return pd


func _add_group(groups: Dictionary, kind: String, p: Vector3, s: float, stretch: Vector3, size: float) -> void:
	var key := "%s/%d/%d" % [kind, floori(p.x / size), floori(p.z / size)]
	if not groups.has(key):
		groups[key] = []
	groups[key].append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU) * Basis.from_scale(stretch * s), p))


# ------------------------------------------------------------------ zonas

## Chao firme para quem anda (barranco, lago e garganta ficam de fora).
func dry(c: Vector2i) -> bool:
	if absf(c.y - GORGE_Z) < 15.5:
		return absi(c.x) <= 1  # em cima da ponte
	return walk_dist(c.x, c.y) < 1.0 and ground(c.x, c.y) > LAKE.y - 0.3


## Passagens por cima da agua, alem da ponte.
func decks() -> Array[Rect2i]:
	return [Rect2i(-86, 108, 20, 1)]  # pier


## Nome da zona onde o ponto esta ("" = no caminho entre elas).
func zone_at(p: Vector3) -> String:
	for id: String in zones:
		var q: Vector4 = zones[id]
		if Vector2(p.x - q.x, p.z - q.y).length() < q.z:
			return id
	return ""


## Passagens para outros mapas: [centro, raio, mapa, porta de la].
var gates: Array = []
## Onde se aparece ao chegar por uma porta: {porta: [lugar, para onde olha]}.
var arrivals: Dictionary = {}

## Altura da agua onde da para nadar (-INF = nenhuma).
func water_y(_p: Vector3) -> float:
	return -INF


## Muda o ar para agua (0 = fora, 1 = mergulhado).
var _air: Dictionary = {}

func under_water(k: float) -> void:
	if (k == 0.0 and _air.is_empty()) or (not _air.is_empty() and _air["k"] == k):
		return
	if _air.is_empty():
		for c in get_children():
			if c is WorldEnvironment:
				var e: Environment = c.environment
				_air = {"k": 0.0, "env": e, "fog": e.fog_enabled, "col": e.fog_light_color, "den": e.fog_density, "sun": e.fog_sun_scatter, "sky": e.fog_sky_affect, "en": e.fog_light_energy, "mode": e.fog_mode}
	if _air.is_empty():
		return
	_air["k"] = k
	var e: Environment = _air["env"]
	e.fog_enabled = _air["fog"] or k > 0.0
	e.fog_mode = Environment.FOG_MODE_EXPONENTIAL if k > 0.0 else _air["mode"]
	e.fog_light_color = (_air["col"] as Color).lerp(WATER_FOG, k)
	e.fog_light_energy = lerpf(_air["en"], 1.0, k)
	e.fog_density = lerpf(_air["den"] if _air["fog"] else 0.0, 0.075, k)
	e.fog_sun_scatter = lerpf(_air["sun"], 0.0, k)
	e.fog_sky_affect = lerpf(_air["sky"], 1.0, k)


## Nome do lugar, para o medidor de desempenho.
func place_name(p: Vector3) -> String:
	if room_at(p) != "":
		return "Dentro de casa"
	var id := zone_at(p)
	return id if id != "" else "Caminho"


## O jogador entrou ou saiu de um comodo.
func on_room(_id: String) -> void:
	pass


## Comodo onde o ponto esta ("" = ao ar livre).
func room_at(p: Vector3, grow := 0.0) -> String:
	for id: String in rooms:
		var r: Dictionary = rooms[id]
		var q: Vector3 = r["inv"] * p
		if absf(q.x) < r["half"].x + grow and absf(q.z) < r["half"].y + grow and q.y > -1.0 and q.y < r["h"]:
			return id
	return ""
