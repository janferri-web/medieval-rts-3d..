class_name Abrigo
extends PedrasAltas
## Rocca Bellavalle: vila de pedra na beira do rio, que sobe a encosta ate a
## abadia encaixada na boca de uma gruta enorme; em cima do paredao, o pasto.
## Etapa atual: FORMA GERAL (volumes em cor lisa, para acertar o desenho).
##
## A planta segue a imagem de cima: +x = direita, e a cidade sobe para -z.
## `d` = metros para dentro da cidade a partir da beira do cais (d = -z).

const QUAY := 2.6  # chao do cais (o rio fica em 0)
const WIDE := 62.0  # largura do rio
const SHELF := 4.0  # fundura das prateleiras: beiradas, templo, boca do cais e gruta
const BED := 16.0  # fundura do canal (contando os pocos e os bancos, a media do rio fica em 12 m)
const FOOT := -23.0  # ate onde descem os pilares e as estacas
## Bancos rasos no meio do rio, que continuam com a fundura das beiradas: [x, w, raio plano, talude].
const SHOALS := [[-52.0, 34.0, 11.0, 12.0], [-92.0, 13.0, 5.0, 10.0], [11.0, 4.0, 5.0, 9.0], [-27.0, 21.0, 7.0, 11.0], [-7.0, 47.0, 3.0, 12.0], [136.0, 22.0, 8.0, 11.0]]
## Pocos, patamares e o chao do navio: [x, w, raio plano, talude, fundura].
const POOLS := [[62.0, 36.0, 9.5, 10.0, 13.0], [-106.0, 32.0, 6.0, 14.0, 18.5], [25.0, 27.0, 5.0, 14.0, 18.0], [113.0, 30.0, 6.0, 12.0, 18.5], [84.0, 33.0, 6.0, 14.0, 17.0],
	[105.0, 20.0, 3.6, 5.0, 13.5], [112.0, 37.0, 3.6, 5.0, 16.0], [120.0, 18.0, 3.6, 5.0, 11.0], [122.0, 43.0, 3.6, 5.0, 12.0], [108.0, 49.0, 3.4, 4.0, 7.0]]
const PASTURE := 57.0
const CAVE := Vector2(45.0, 45.0)  # meio e meia largura da boca da gruta
const DEEP := 17.0
const SLOPE := [[0, QUAY], [14, 3.0], [30, 5.2], [44, 7.6], [58, 12.0], [72, 18.0], [84, 24.0], [96, 29.0], [112, 32.0]]

const PALE := Color(0.76, 0.66, 0.5, 0.5)
const GOLD := Color(0.8, 0.68, 0.5, 0.2)
const TILE_A := Color(0.55, 0.29, 0.19, 0.8)
const TILE_B := Color(0.48, 0.26, 0.19, 0.8)
const BEAM := Color(0.3, 0.2, 0.13, 0.6)
const DARK := Color(0.1, 0.09, 0.09, 0.5)
const IRON_DARK := Color(0.11, 0.1, 0.1, 1.0)
# paredes: o alfa escolhe o material (0.4 reboco, 0.37 reboco caido, 0.47 tijolo,
# 0.5 pedra, 0.6 madeira); as tintas ja sao desbotadas pelo tempo
# (cal com terra: nada de azul)
const OCHRE := Color(0.76, 0.57, 0.3, 0.4)
const CLAY_RED := Color(0.68, 0.43, 0.3, 0.4)
const CREAM := Color(0.85, 0.78, 0.6, 0.4)
const LIME := Color(0.79, 0.75, 0.66, 0.4)
const UMBER := Color(0.62, 0.49, 0.34, 0.4)
const BRICK := Color(0.52, 0.31, 0.23, 0.47)
const PLANKS := Color(0.44, 0.3, 0.19, 0.6)
const GREY_STONE := Color(0.62, 0.61, 0.57, 0.5)
const WARM_STONE := Color(0.74, 0.61, 0.42, 0.5)
## [parede, telhado, estilo] de cada casa fechada; vizinhas diferentes entre si.
## Telhados: 0 barro, 1 barro escuro, 2 tabuinhas, 3 ardosia, 4 palha.
const LOOKS := [[CREAM, 0, "timber"], [PALE, 1, "stone"], [OCHRE, 4, "timber"], [PLANKS, 2, "wood"], [LIME, 1, "timber"], [BRICK, 0, "timber"],
	[CLAY_RED, 0, "timber"], [GREY_STONE, 3, "stone"], [UMBER, 4, "peel"], [OCHRE, 3, "peel"], [WARM_STONE, 0, "stone"], [LIME, 2, "timber"],
	[CLAY_RED, 1, "plaster"], [PLANKS, 4, "wood"], [CREAM, 0, "peel"], [UMBER, 2, "timber"]]
const ROOFS := [Color(0.52, 0.29, 0.19, 0.8), Color(0.39, 0.21, 0.16, 0.8), Color(0.37, 0.29, 0.21, 0.7), Color(0.3, 0.31, 0.33, 0.7), Color(0.62, 0.5, 0.25, 0.6)]
const SHUTTERS := [Color(0.24, 0.31, 0.18, 0.6), Color(0.3, 0.2, 0.12, 0.6), Color(0.45, 0.15, 0.09, 0.6), Color(0.2, 0.14, 0.09, 0.6)]
const JETTY := 0.35  # quanto o andar de cima avanca sobre a rua
## Tinta do reboco nas casas em que se entra (multiplica a cor de fora).
const HOUSE_PAINT := {7: Vector3(1.0, 0.78, 0.5), 12: Vector3(0.95, 0.72, 0.68), 17: Vector3(0.88, 0.86, 0.66), 20: Vector3(1.0, 0.92, 0.76),
	22: Vector3(1.0, 0.7, 0.5), 24: Vector3(1.0, 0.86, 0.58), 26: Vector3(0.92, 0.62, 0.55)}
## Cor das paredes de pedra de alguns predios (o resto continua pedra clara).
const BLOCK_LOOKS := {"moinho": GREY_STONE, "taverna": WARM_STONE, "armazem": WARM_STONE,
	"prefeitura": OCHRE, "sobrado": CLAY_RED, "abadia": GREY_STONE, "claustro": CREAM}
const RED := Color(0.55, 0.1, 0.1, 0.1)

## Casas: [x, d, frente, fundo, parede, giro]
const HOUSES := [
	# bairro do poente (esquerda da imagem)
	[-76.5, 40, 8, 8, 5.4, 0.35], [-63.5, 36, 7, 7, 5.6, -0.2], [-50, 35, 7.5, 6.5, 5.2, 0.3], [-31.5, 69, 7.5, 7, 5.6, 0.2], [-29.8, 57.5, 9.5, 7, 4.6, -0.12], [-12.5, 50.5, 8, 6.5, 4.8, 0.3],
	[-32.5, 46, 8, 7, 5.0, 0.0], [-25, 34, 10, 8.5, 6.0, 0.08], [-10.5, 34, 8, 6.5, 5.6, 0.25], [-51.5, 20.4, 7, 6.5, 5.0, 0.0], [-39.5, 21.5, 8, 8, 6.2, 0.3], [-70, 19.5, 8, 7, 5.6, 0.0],
	# bairro do nascente (direita)
	[36, 48, 11, 8, 5.4, -0.2], [64, 56, 8, 8, 5.6, -0.35], [76, 58, 7, 8, 6.4, 0.1], [77, 71, 6.5, 7, 5.6, 0.0], [75, 45, 7.5, 8, 6.0, -0.2], [64.5, 38, 8, 7, 5.2, -0.15],
	[77, 31, 7, 7, 5.6, 0.2], [68.5, 24, 7, 6.5, 5.4, 0.0],
	# fileira que segue o rio
	[86, 13, 8, 8, 5.6, 0.2], [96, 17, 8, 7, 6.2, 0.3], [106, 21, 8, 8, 5.4, 0.35], [116, 25, 8, 8, 6.4, 0.35], [127, 29, 9, 8, 5.4, 0.35], [89, 28, 8, 8, 5.8, 0.1], [100, 33, 8, 8, 5.4, 0.4], [111, 37, 8, 7, 6.0, 0.35],
	[90, 44, 8, 8, 5.6, 0.0], [98, 49, 7, 8, 6.4, 0.3], [109, 52, 8, 8, 5.4, 0.35], [122, 43, 8, 8, 5.8, 0.35], [89, 60, 8, 7, 5.4, 0.1], [101, 64, 7, 7, 5.6, 0.2],
]
## Predios: [nome, x, d, frente, fundo, giro, chao (0 = o da encosta)]
const BLOCKS := [
	["moinho", -63.0, 5.5, 11.0, 9.5, 0.0, 0.0], ["estaleiro", -46.5, 11.0, 15.5, 11.0, 0.0, QUAY + 0.1], ["forja", -33.0, 10.7, 9.0, 8.6, 0.0, QUAY + 0.1], ["taverna", -20.0, 13.0, 13.5, 11.5, 0.0, 3.1],
	["portao", 0.0, 11.0, 9.4, 6.6, 0.0, 2.9], ["mercado", 29.5, 12.5, 36.0, 13.0, 0.0, 2.9], ["armazem", 62.0, 13.4, 11.5, 13.0, 0.0, QUAY + 0.1], ["prefeitura", 40.0, 33.0, 20.0, 11.0, 0.0, 6.2],
	["sobrado", 17.5, 39.0, 11.0, 9.0, -0.3, 7.4], ["estabulo", -7.0, 70.0, 15.0, 9.0, 0.0, 17.2], ["arena", -60.0, 62.0, 28.0, 28.0, 0.0, 15.6], ["torreao", -49.5, 83.0, 9.0, 9.0, 0.0, 23.0],
	["abadia", 58.0, 88.0, 25.0, 17.0, 0.0, 27.0], ["claustro", 27.0, 88.0, 31.0, 24.0, 0.0, 27.0],
]
## Clareiras da outra margem, onde ha o que ver: [x, z, raio].
const GLADES := [[34.0, 104.0, 9.0], [-30.0, 90.0, 10.0], [82.0, 102.0, 8.0], [12.0, 89.0, 4.0]]
## Ruas: [largura, pontos (x, d)]. A primeira e a orla.
const STREETS := [
	[7.0, [[-55.9, 3.6], [80, 3.6]]], [4.5, [[80, 3.6], [92, 8], [132, 22.5]]],
	[6.0, [[0, 2], [0, 22], [0, 31]]],
	[4.0, [[-3, 30], [-14, 27.5], [-32, 27.5], [-45, 28.5], [-58, 26], [-60, 19], [-56, 12.5], [-55.9, 4]]],
	[3.6, [[-45, 28.5], [-41, 33], [-40.5, 50], [-39.5, 62], [-40, 76], [-40.5, 92], [-46, 93.5]]], [3.2, [[-58, 26], [-69.4, 30], [-69.6, 42.5], [-58, 42.6], [-41, 42]]],
	[3.4, [[-3, 38], [-16, 41.5], [-21.6, 47], [-21, 57], [-22, 66], [-24, 78], [-27, 92]]], [3.0, [[-45, 28.5], [-45, 18.5]]], [3.0, [[-30, 27], [-28, 16], [-26, 6]]],
	# por tras da casa do canto, ate a gruta do poente
	[2.8, [[-69.4, 30], [-76, 29], [-83, 33], [-83.5, 40], [-83, 49]]],
	# escadaria da abadia
	[5.0, [[2, 42], [4, 51], [14, 57], [18, 62], [9, 71], [6.5, 80], [7.5, 88]]],
	[3.4, [[8, 30], [14, 25.5], [30, 24.5], [54, 25], [60, 27], [57, 44], [46, 55], [28, 58], [18, 62]]], [3.4, [[57, 44], [69, 50], [70, 66], [72.5, 74]]],
	[3.2, [[60, 27], [71, 37], [81.5, 37], [81.5, 53], [94, 55], [116, 60], [125, 67.5], [139, 76]]], [3.2, [[82, 37], [94, 40], [106, 44], [128, 36]]], [3.0, [[10, 24], [9, 8]]], [3.0, [[52, 24], [52, 6]]],
	# trilha do pasto, no alto: so se chega escalando
	[3.6, [[-66, 114], [-62, 128], [-40, 150], [20, 152], [60, 190], [90, 240]]],
	# caminho por tras da abadia ate a boca da caverna
	[3.6, [[7.5, 88], [9.5, 101], [13, 105.5], [28, 107], [45, 112], [45, 118]]],
	# outra margem: trilha na mata
	[3.6, [[0, -66], [2, -78], [22, -88], [60, -92], [110, -86]]],
]

## Colinas e baixadas dentro da vila: [x, d, raio, altura]. As ruas e as casas
## seguem este relevo, entao cada rua sobe e desce no caminho.
const KNOLLS := [
	[-68, 35, 20, 3.4], [-43, 44, 12, -2.2], [-29, 58, 13, 2.8], [-41, 72, 11, 2.2], [-52, 23, 9, -0.9],
	[17, 61, 9, 2.4], [8, 71, 8, -1.0], [28, 25.5, 8, 1.5], [57, 27, 10, 1.6],
	[70, 53, 16, 2.8], [83, 39, 11, -1.6], [98, 51, 15, 3.4], [112, 30, 14, 2.6], [122, 46, 12, 2.4],
]

## Rocha viva dentro da vila: [x, d, tamanho, altura sobre o chao]. Cada bloco
## cresce ate encostar nas ruas e nas casas, que parecem cavadas na pedra.
const ROCKS := [
	[-73, 7, 7, 7], [-78, 29, 9, 9], [-69, 51, 10, 10], [-53, 47.5, 8, 7], [-34, 37, 7, 9], [-34.5, 63.5, 6, 9], [-32, 80, 10, 13], [-47, 38.5, 6, 6],
	[-13, 60, 9, 9], [-15, 85, 11, 14], [-3, 82, 9, 11], [-9, 21.5, 5, 6], [-18, 35, 6, 7],
	[12, 49, 6, 7], [25, 50, 8, 10], [27, 68, 11, 10], [45, 65, 12, 11], [59, 71, 11, 12], [57, 37, 6, 9], [62, 48, 7, 8], [47, 47, 7, 8],
	[70, 38, 6, 8], [76, 51, 6, 9], [84, 66, 11, 12], [76, 83, 10, 15], [94, 37, 7, 9], [103, 50, 7, 9], [96, 75, 13, 14], [115, 70, 14, 14], [113, 31, 7, 8], [96, 25, 7, 7], [121, 52, 8, 10],
	[-36, 92, 9, 16], [95, 89, 13, 20], [-23, 97, 10, 18],
]

## Casas em que se entra: indice em HOUSES -> [estilo, porta em x, porao: aberturas].
const OPENED := {
	7: [0, 0.9, [["x+", 0.0]]], 12: [2, 0.9, [["z-", 0.0], ["x+", 0.0]]],  # com porao ligado as passagens
	17: [1, 0.9, null], 20: [0, 0.9, null], 22: [2, 0.9, null], 24: [1, 0.9, null], 26: [0, 0.9, null],
}
const POOL_FOG := Color(0.035, 0.15, 0.17)
const DOCA_FOG := Color(0.055, 0.125, 0.112)
const GATE_X := 11.0  # boca inundada no muro do cais
const HALL := Vector3(0, 0.6, -35)  # doca escondida, embaixo da praca
const CRYPT := Vector3(56, 16.5, -90)

var river_mat: Material
var holes: Array = []  # onde o chao se abre: [centro, raio, altura maxima (INF = so dentro do tubo), aperto do corte]
var aprons: Array = []  # soleiras das bocas: [ponto, meia largura, para dentro]
var cellars: Array = []  # poroes: [de fora para dentro, centro, metade]
var cuts: Array = []  # bocas no paredao: [centro, raio]
var outcrops: Array = []  # [centro, raios por angulo, altura do topo]
var pads: Array = []  # [x, z, meia frente, meio fundo, cos, sin, altura]
var roads: Array = []  # [a, ab, 1/len2, y0, dy, meia largura]
var climbs: Array = []  # as subidas pelo paredao: pontos onde pisar
var near := {}  # quadra de 16 m -> [ruas perto, casas perto]
var built := {}  # nome -> transformacao do predio
var daylight := 1.0  # 1 = dia, 0.3 = noite (tambem escurece a agua)
var lamps: Array = []  # [chama, tamanho]: lampioes, tochas e fogueiras, acesos a noite
var night_panes: Array = []  # [transformacao, tamanho]: janelas que acendem
var smoke_mats: Array = []
var cycle: DayCycle
var painted: LuzPintada
var spots: Array = []  # onde a gente da vila senta, bebe, racha lenha...: [o que e, transformacao]
var keepers: Array[Node3D] = []  # quem compra e vende: ferreiro, mercador e alfaiate


func _init() -> void:
	LuzPintada.names()
	MapMaterials.stage = 2
	ox = -140.0
	oz = -250.0
	gnx = 155
	gnz = 185
	paths = []
	zones = {}
	peaceful = true
	start = Vector2(0, 74)
	lap = 0.0  # os paredoes ficam na beira: o relevo de longe nao pode passar na frente
	deep_y = FOOT - 5.0  # agora se nada: so volta quem cair fora do mapa
	wet_y = 0.0
	lit_every = 5


func _build() -> void:
	noise.seed = 33
	bairros = Bairros.new()
	bairros.name = "Bairros"
	for step: Callable in [_plan, _environment, _terrain, _backdrop, _cliff, _outcrops, _water, _village, _bridge, _river, under_ground, _pasture, _torches, _nature, _decor, _street_life, _day_and_night, _districts]:
		var t0 := Time.get_ticks_msec()
		Diary.mark("montando a vila: " + step.get_method())
		step.call()
		times[step.get_method()] = Time.get_ticks_msec() - t0
		await _rest(step, 18)


# ------------------------------------------------------------------ relevo

## Beira do cais: reta na frente da vila; depois acompanha o rio para o fundo.
static func shore(x: float) -> float:
	return maxf(x - 80.0, 0.0) * 0.36 + maxf(-x - 82.0, 0.0) * 0.2


static func hill(d: float) -> float:
	return _table(d, SLOPE)


static func relief(x: float, d: float) -> float:
	var h := hill(d - shore(x))
	for k: Array in KNOLLS:
		var u := Vector2(x - k[0], d - k[1]).length_squared() / float(k[2] * k[2])
		if u < 1.0:
			h += k[3] * (1.0 - u) * (1.0 - u)
	return h


## Quanto a gruta se abre neste ponto (0 = paredao inteiro).
static func open(x: float) -> float:
	var u := (x - CAVE.x) / CAVE.y
	return sqrt(maxf(1.0 - u * u, 0.0))


func lip(x: float) -> float:
	var bend := noise.get_noise_2d(x * 1.2, 400.0) * 7.0 * smoothstep(-46.0, -34.0, x)
	return 104.0 + bend + maxf(x - 95.0, 0.0) * 0.36 - open(x) * 2.0


## Paredoes dos lados da vila.
func west(d: float) -> float:
	return -86.5 + noise.get_noise_2d(d * 2.0, 210.0) * 5.0


func east(d: float) -> float:
	return 142.0 + noise.get_noise_2d(d * 2.0, 310.0) * (1.0 if d < 72.0 else 5.0)


## Altura do alto do paredao: baixa perto do rio, sobe ate o pasto.
func plateau(x: float, z: float) -> float:
	var t := smoothstep(6.0, 98.0, -z - shore(x))
	return lerpf(24.0, PASTURE, t) + noise.get_noise_2d(x, z) * 2.5 * smoothstep(110.0, 170.0, -z) + maxf(-z - 190.0, 0.0) * 0.05


func _plan() -> void:
	for h: Array in HOUSES:
		_pad(h[0], h[1], h[2], h[3], h[5], relief(h[0], h[1] - h[3] * 0.25))
	for b: Array in BLOCKS:  # (a ordem de pads segue HOUSES e depois BLOCKS)
		_pad(b[1], b[2], b[3], b[4], b[5], b[6] if b[6] > 0.0 else relief(b[1], b[2]))
	for s: Array in STREETS:
		var pts: Array = s[1]
		for i in pts.size() - 1:
			var from := Vector2(pts[i][0], -pts[i][1])
			var to := Vector2(pts[i + 1][0], -pts[i + 1][1])
			var n := ceili(from.distance_to(to) / 4.0)  # pedacos curtos: a rua ondula
			for j in n:
				var a := from.lerp(to, float(j) / n)
				var b := from.lerp(to, float(j + 1) / n)
				var ya := _street_y(a)
				roads.append([a, b - a, 1.0 / (b - a).length_squared(), ya, _street_y(b) - ya, s[0] / 2.0])
	_dig()


func house_at(i: int) -> Transform3D:
	return Transform3D(Basis(Vector3.UP, HOUSES[i][5]), Vector3(HOUSES[i][0], pads[i][6], -HOUSES[i][1]))


## Eixo do tunel do cais, da boca ate a doca.
func doca_line() -> PackedVector3Array:
	for t: Dictionary in under.tubes:
		if t["id"] == "doca" and is_equal_approx((t["pts"] as PackedVector3Array)[0].x, GATE_X):
			return t["pts"]
	return PackedVector3Array()


## Ponto a `d` metros do comeco da linha, no piso: x para a direita de quem
## entra, y para cima, z para tras.
static func on_line(pts: PackedVector3Array, d: float) -> Transform3D:
	for i in pts.size() - 1:
		var l := pts[i].distance_to(pts[i + 1])
		if d <= l or i == pts.size() - 2:
			var dir := pts[i + 1] - pts[i]
			dir.y = 0.0
			return Transform3D(Basis.looking_at(dir, Vector3.UP), pts[i].lerp(pts[i + 1], d / l))
		d -= l
	return Transform3D.IDENTITY


## Tudo o que passa por baixo do chao. Medidas: [piso, meia largura, altura].
func _dig() -> void:
	under = Underground.new()
	under.map = self
	const W := 0.98
	const H := 2.28
	for i: int in OPENED:
		if OPENED[i][2] != null:
			_add_hatch(house_at(i), Homes.hatch(Vector2(HOUSES[i][2], HOUSES[i][3])))
			cellars.append([house_at(i).affine_inverse(), house_at(i).origin, Vector2(HOUSES[i][2], HOUSES[i][3]) / 2.0 + Vector2(0.1, 0.1)])
	var y := -Homes.DEEP
	# doca escondida: do muro do cais, por baixo d'agua, ate um salao sob a praca
	under.add("doca", [[HALL + Vector3(2.4, 0, 4.0), 4.4, 3.6], [HALL + Vector3(0, 0, -1), 5.4, 3.8], [HALL + Vector3(-1.5, 0, -6), 4.2, 3.4]], true)
	under.tubes[-1]["caps"] = [0, -1]
	under.add("doca", [[Vector3(GATE_X, -3.3, 1.03), 1.35, 2.4], [Vector3(GATE_X, -3.3, -10), 1.35, 2.4], [Vector3(8.0, -3.3, -18), 1.35, 2.6], [Vector3(6.0, -2.6, -21.5), 1.6, 3.4], [Vector3(3.0, 0.6, -28.6), 1.8, 3.2], [HALL + Vector3(1.6, 0, 2.6), 1.8, 3.2]], true)
	holes.append([Vector2(GATE_X, -1.0), 4.5, QUAY - 0.4, -0.3])  # corte folgado: nenhuma lasca do chao entra no tunel
	# doca > porao da casa do poente
	var a := house_at(7)
	var hx: float = HOUSES[7][2] / 2.0
	under.add("passagem", [[a * Vector3(hx - 0.05, y, 0), 1.3, 2.75], [a * Vector3(hx + 0.9, y, 0), W, H], [a * Vector3(hx + 2.4, y, 0), W, H], [Vector3(-16.6, 1.5, -28.6), W, H], [Vector3(-8.0, 0.6, -29.6), W, H], [HALL + Vector3(-2.4, 0, 1.5), W, H]], true)
	# doca > porao da casa do nascente
	var b := house_at(12)
	hx = HOUSES[12][2] / 2.0
	var hz: float = HOUSES[12][3] / 2.0
	under.add("passagem", [[HALL + Vector3(1.0, 0, -4.0), W, H], [Vector3(7, 0.6, -45), W, H], [Vector3(10, 1.2, -48), W, H], [Vector3(22, 3.0, -54.5), W, H], [b * Vector3(0, y, -hz - 3.0), W, H], [b * Vector3(0, y, -hz - 0.9), W, H], [b * Vector3(0, y, -hz + 0.05), 1.3, 2.75]], true)
	# porao do nascente > cripta, embaixo da abadia
	under.add("cripta", [[CRYPT + Vector3(0, 0, 5.5), 4.6, 3.9], [CRYPT + Vector3(0, 0, -5.5), 4.6, 3.9]], true)
	under.tubes[-1]["caps"] = [0, -1]
	under.add("passagem", [[b * Vector3(hx - 0.05, y, 0), 1.3, 2.75], [b * Vector3(hx + 0.9, y, 0), W, H], [b * Vector3(hx + 2.4, y, 0), W, H], [Vector3(48.5, 7.6, -58), W, H], [Vector3(53, 12.4, -71), W, H], [CRYPT + Vector3(-1.4, 0, 9.0), W, H], [CRYPT + Vector3(-0.6, 0, 4.6), W, H]], true)
	# caverna grande: boca no fundo da gruta da abadia; a cripta sobe ate ela
	var m := Vector3(45, relief(45, 116.5), -116.5)
	under.add("caverna", [[m, 2.4, 3.8], [m + Vector3(0, 0, -7), 2.0, 3.4], [m + Vector3(-1, -0.4, -16), 5.6, 6.4], [m + Vector3(-3, -0.8, -24), 2.4, 3.8], [m + Vector3(-3, -1.2, -34), 2.2, 3.6]], false)
	under.tubes[-1]["caps"] = [-1]
	aprons.append([m, 2.4, Vector3.FORWARD])
	_mouth(Vector2(45, -119.5), 7.0)
	gates.append([m + Vector3(-3, -1.0, -31), 3.0, "caverna", "entrada"])
	arrivals["entrada_fora"] = [m + Vector3(-2.4, -0.6, -21), PI * 0.02]
	under.add("passagem", [[CRYPT + Vector3(-0.6, 0, -4.6), W, H], [CRYPT + Vector3(-1.4, 0, -7.6), W, H], [Vector3(53, 20.4, -108), W, H], [Vector3(52.5, 26.2, -120), W, H], [m + Vector3(6.4, -0.4, -15.8), W, H], [m + Vector3(3.6, -0.4, -17), W, H]], true)
	# saida da caverna: paredao do nascente
	var e := Vector3(east(76) - 2.2, 0, -76)
	e.y = relief(e.x, 76)
	aprons.append([e, 2.2, Vector3.RIGHT])
	under.add("caverna", [[e, 2.2, 3.6], [e + Vector3(8, 0, 0), 1.9, 3.3], [e + Vector3(15, -0.5, -2), 3.2, 4.4], [e + Vector3(23, -0.8, -3), 2.0, 3.4]], false)
	under.tubes[-1]["caps"] = [-1]
	_mouth(Vector2(e.x + 4.0, -76), 6.5)
	gates.append([e + Vector3(21, -0.6, -2.8), 2.4, "caverna", "saida"])
	arrivals["saida_fora"] = [e + Vector3(13, -0.4, -1.6), -PI / 2]
	# gruta do poente: boca na rocha e um poco que desce ate o rio, por baixo d'agua
	var w := Vector3(west(49) + 1.4, 0, -49)
	w.y = relief(w.x, 49)
	aprons.append([w, 2.1, Vector3.LEFT])
	under.add("caverna", [[w, 2.1, 3.5], [w + Vector3(-7, 0, 0), 1.8, 3.2], [w + Vector3(-14, -0.4, 1), 5.0, 6.0], [w + Vector3(-13.5, -2.6, 10), 2.2, 3.6], [Vector3(-96, 0.7, -26), 4.2, 4.6],
		[Vector3(-94, -2.8, -15), 2.0, 3.4], [Vector3(-92, -3.6, -4), 1.8, 2.7], [Vector3(-92, -4.0, 9), 1.8, 2.7]], false)
	_mouth(Vector2(w.x - 4.0, -49), 6.5)
	holes.append([Vector2(-92, 1), 10.0, INF])
	cuts.append([Vector2(-92, -5), 4.0])


func _mouth(p: Vector2, r: float) -> void:
	holes.append([p, r, PASTURE - 34.0 if p.x < 0.0 else PASTURE - 3.0])
	cuts.append([p, r])


func _has_hole(i: int, j: int) -> bool:
	var p := Vector2(ox + (i + 0.5) * CELL, oz + (j + 0.5) * CELL)
	for h: Array in holes:
		if p.distance_to(h[0]) < h[1]:
			return true
	return super(i, j)


## O relevo atras do paredao e uma folha quase em pe: ali vale a planta do tubo.
func _open_at(p: Vector3) -> bool:
	for h: Array in holes:
		if Vector2(p.x, p.z).distance_to(h[0]) < h[1] + 2.0:
			if h[2] == INF:
				if under.inside(p, 0.1) >= 0:
					return true
			elif p.y < h[2] and under.inside_plan(p, h[3] if h.size() > 3 else 0.05):
				return true
	return super(p)

func _near(x: float, z: float) -> Array:
	var key := Vector2i(floori(x / 16.0), floori(z / 16.0))
	if not near.has(key):
		var c := (Vector2(key) + Vector2(0.5, 0.5)) * 16.0
		near[key] = [
			roads.filter(func(r: Array) -> bool: return absf(c.x - r[0].x) < 26.1 and absf(c.y - r[0].y) < 26.1),
			pads.filter(func(p: Array) -> bool: return absf(c.x - p[0]) < 32.1 and absf(c.y - p[1]) < 32.1)]
	return near[key]


func _street_y(p: Vector2) -> float:
	if p.y > 30.0:
		return 3.4 if p.y < 70.0 else 4.2
	if p.x > 0.0 and p.x < 18.0 and -p.y > 60.0 and -p.y < 90.0:  # escadaria chega no nivel da abadia
		return lerpf(relief(p.x, -p.y), 27.0, clampf((-p.y - 60.0) / 26.0, 0.0, 1.0) * smoothstep(18.0, 10.0, p.x))
	if -p.y > lip(p.x) + open(p.x) * DEEP - 1.0:
		return plateau(p.x, p.y)
	return relief(p.x, -p.y)


func _pad(x: float, d: float, w: float, l: float, yaw: float, y: float) -> void:
	pads.append([x, -d, w / 2 + 0.7, l / 2 + 0.7, cos(yaw), sin(yaw), y])


func _road_dist(x: float, z: float) -> Vector2:
	var best := Vector2(INF, 0.0)
	var p := Vector2(x, z)
	for r: Array in _near(x, z)[0]:
		var rel: Vector2 = p - r[0]
		if absf(rel.x) > 18.0 or absf(rel.y) > 18.0:
			continue
		var t := clampf(rel.dot(r[1]) * r[2], 0.0, 1.0)
		var q: float = (rel - r[1] * t).length() - r[5]
		if q < best.x:
			best = Vector2(q, r[3] + r[4] * t)
	return best


func _pad_dist(x: float, z: float) -> Vector2:
	var best := Vector2(INF, 0.0)
	for p: Array in _near(x, z)[1]:
		var dx: float = x - p[0]
		var dz: float = z - p[1]
		if absf(dx) > 24.0 or absf(dz) > 24.0:
			continue
		var q := maxf(absf(dx * p[4] - dz * p[5]) - p[2], absf(dx * p[5] + dz * p[4]) - p[3])
		if q < best.x:
			best = Vector2(q, p[6])
	return best


## 0 no miolo plano do banco ou poco, 1 fora do talude. A borda e irregular.
func _brink(e: Array, x: float, w: float) -> float:
	var l := Vector2(x - e[0], w - e[1]).length()
	if l <= e[2]:
		return 0.0
	l += (noise.get_noise_2d(x * 3.2 + 40.0, w * 3.2) * 9.0) * smoothstep(e[2], e[2] + 4.0, l)
	return smoothstep(e[2], e[2] + e[3], l)


## Fundura do rio a w metros da margem da vila: prateleira rasa junto das
## margens, talude, canal fundo e pocos; bancos rasos cortam o canal.
func depth_at(x: float, w: float, ns: float) -> float:
	var z := w - shore(x)
	var low := SHELF + ns * 0.7 + noise.get_noise_2d(x * 3.0 + 60.0, z * 3.0) * 0.5
	var wide := noise.get_noise_2d(x * 1.6, 820.0) * 5.0
	# do lado da mata a prateleira e larga no bosque submerso e no juncal
	var far := 4.5 - wide + 10.5 * smoothstep(19.0, 28.0, x) * smoothstep(59.0, 50.0, x) + 6.0 * smoothstep(-92.0, -84.0, x) * smoothstep(-58.0, -66.0, x)
	var k := smoothstep(0.0, 14.0, w - 6.0 - maxf(wide, 0.0)) * smoothstep(0.0, 14.0, WIDE - w - far)
	if k <= 0.0:
		return low
	for s: Array in SHOALS:
		k *= _brink(s, x, w)
	var deep := BED + noise.get_noise_2d(x * 1.3 + 300.0, z * 1.3) * 6.0 + ns
	for p: Array in POOLS:
		deep = lerpf(deep, p[4], 1.0 - _brink(p, x, w))
	return lerpf(low, deep, k)


## x = altura; y = distancia ate a area de andar.
func sample(x: float, z: float) -> Vector2:
	var ns := noise.get_noise_2d(x, z)
	var d := -z - shore(x)  # metros para dentro da margem da vila
	var town := smoothstep(-88.0, -78.0, x)
	var h: float
	if d > 0.0:
		h = relief(x, -z) + ns * 2.0 * smoothstep(8.0, 40.0, d)
		if town < 1.0 or x > 80.0:  # margem natural fora do cais
			var soft := maxf(1.0 - town, smoothstep(134.0, 142.0, x))
			h = lerpf(h, minf(h, d * 0.35), soft)
		# paredao de pedra nos tres lados da vila
		var side := minf(maxf(west(-z) - x, x - east(-z)), d - 6.0)
		var behind := maxf(side, -z - lip(x) - open(x) * DEEP) - 1.5
		h = lerpf(h, plateau(x, z), smoothstep(0.0, 2.0, behind))
	elif d > -WIDE:
		var edge := minf(-d, d + WIDE)
		h = -depth_at(x, -d, ns) * smoothstep(0.0, 9.0, edge)
		if d > -14.0 and town > 0.0:  # fundo ja no pe do muro do cais
			var silt := 0.27 * smoothstep(5.5, 1.5, absf(x - GATE_X)) * smoothstep(6.0, 2.0, z)  # areia ate a soleira da boca
			h = lerpf(h, minf(h, -3.6 + silt), town * (1.0 - smoothstep(134.0, 142.0, x)))
	else:
		var f := -d - WIDE
		h = minf(f * 0.4, 3.0) + smoothstep(8.0, 120.0, f) * (24.0 + ns * 22.0) + smoothstep(110.0, 420.0, f) * (30.0 + ns * 40.0)
	if d > 0.0 or d < -WIDE:
		var r := _road_dist(x, z)
		if r.x < 5.0:
			h = lerpf(h, r.y, 1.0 - smoothstep(0.3, 4.5 if d < 0.0 or -z > 96.0 else 2.6, r.x))
		var p := _pad_dist(x, z)
		if p.x < 2.2:
			h = lerpf(h, p.y, 1.0 - smoothstep(0.2, 2.0, p.x))
	return Vector2(h, maxf(maxf(-124.0 - x, x - 150.0), maxf(-236.0 - z, z - 104.0)))


func _path_dist(x: float, z: float) -> float:
	return _road_dist(x, z).x + 1.8


func _ground_color(x: float, z: float, h: float, _d: float) -> Color:
	var dry := clampf(noise.get_noise_2d(x * 2.3 + 90.0, z * 2.3) * 0.9 + 0.35, 0.0, 1.0)
	var r := _road_dist(x, z).x
	var plaza := Vector2(x, z + 36.0).length() - 13.5
	var stone := 1.0 - smoothstep(-0.2, 0.9, minf(minf(r, plaza), maxf(absf(x) - 79.0, -z - 17.0))) if z < 0.0 and z > -97.0 and x > -84.0 else 0.0
	var dirt := 1.0 - smoothstep(-0.6, 0.8, r) if stone == 0.0 else 0.0
	var sand := 1.0 - smoothstep(12.5, 13.5, Vector2(x + 60.0, z + 62.0).length())
	var grav := 1.0 - smoothstep(0.7, 1.6, h)
	return Color(maxf(dirt, sand), maxf(stone, grav), dry, 1.0)


# ------------------------------------------------------------------ luz e agua

func _environment() -> void:
	super()
	for c in get_children():
		if c is DirectionalLight3D:  # sol dourado, baixo, vindo da esquerda da vila
			c.basis = Basis.looking_at(Vector3(0.62, -0.56, -0.55), Vector3.UP)
			c.light_color = Color(1.0, 0.92, 0.78)
			c.light_energy = 1.05
			c.directional_shadow_max_distance = 90.0


func _water() -> void:
	var kit := RockKit.new()
	const ACROSS := 14
	var xs := PackedFloat32Array()
	for i in 24:
		xs.append(-620.0 + i * 20.0)
	for i in 76:
		xs.append(-140.0 + i * 4.0)
	for i in 24:
		xs.append(164.0 + i * 20.0)
	for x in xs:
		for i in ACROSS + 1:
			var z := -shore(x) - 4.0 + (WIDE + 10.0) * i / ACROSS
			kit.v.append(Vector3(x, 0, z))
			kit.n.append(Vector3.UP)
			kit.c.append(Color(maxf(-sample(x, z).x, 0.0) / 10.0, 0, 0))
	for j in xs.size() - 1:
		for i in ACROSS:
			var a := j * (ACROSS + 1) + i
			kit.ix.append_array([a, a + ACROSS + 1, a + 1, a + 1, a + ACROSS + 1, a + ACROSS + 2])
	var m := kit.mesh()
	var green := StandardMaterial3D.new()  # verde-escuro liso; agua de verdade na etapa 7
	green.albedo_color = Color(0.07, 0.27, 0.22, 0.86)
	green.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	green.roughness = 0.5
	green.cull_mode = BaseMaterial3D.CULL_DISABLED  # a superficie tambem se ve de baixo
	m.surface_set_material(0, green)
	river_mat = green
	var mi := MeshInstance3D.new()
	mi.mesh = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)


# ------------------------------------------------------------------ paredao

## Linha da borda do paredao: vem do rio, fecha a vila a oeste, passa pela gruta,
## fecha a leste e volta ao rio. Cada ponto: [lugar, para o lado da vila, gruta].
func _border() -> Array:
	var rim: Array = []
	for i in 27:
		var x := -200.0 + i * 4.2
		rim.append([Vector2(x, -shore(x) - 5.0 - noise.get_noise_2d(x * 3.0, 70.0) * 3.0), Vector2(0, 1), 0.0])
	rim.append([Vector2(-87, -7), Vector2(0.7, 0.7), 0.0])
	for i in 28:
		var d := 10.0 + i * 3.2
		rim.append([Vector2(west(d), -d), Vector2(1, 0), 0.0])
	rim.append([Vector2(-83, -101), Vector2(0.7, 0.7), 0.0])
	for i in 74:
		var x := -80.0 + i * 3.0
		rim.append([Vector2(x, -lip(x)), Vector2(0, 1), open(x)])
	rim.append([Vector2(141, -119), Vector2(-0.7, 0.7), 0.0])
	for i in 27:
		var d := 115.0 - i * 3.2
		rim.append([Vector2(east(d), -d), Vector2(-1, 0), 0.0])
	rim.append([Vector2(143.5, -29.5), Vector2(-0.7, 0.7), 0.0])
	for i in 8:
		var x := 147.0 + i * 4.2
		rim.append([Vector2(x, -shore(x) - 5.0 - noise.get_noise_2d(x * 3.0, 70.0) * 3.0), Vector2(0, 1), 0.0])
	return rim


## Uma folha de rocha: sobe do chao, dobra para dentro no teto da gruta e volta
## para a borda do pasto. Fora da gruta e um paredao reto com barrigas.
func _cliff() -> void:
	var k := MeshKit.new()
	k.mat = _town()
	var faces := PackedVector3Array()
	var cols: Array = []
	var rim := _border()
	for e: Array in rim:
		var o: Vector2 = e[0]
		var n: Vector2 = e[1]
		var p: float = e[2]
		var front := o + n * 4.0
		var low := (hill(-o.y) if p > 0.0 else ground(front.x, front.y)) - 3.0
		var top := plateau(o.x, o.y)
		var calm := 0.35 if _calm(o) else 1.0
		var ceil_y := lerpf(low + 3.0, 50.5, pow(p, 0.8)) if p > 0.0 else low + 3.0
		var pts := PackedVector3Array()
		var at := func(inn: float, y: float, rough: float) -> void:
			var b := noise.get_noise_3d(o.x * 3.2, y * 4.0, o.y * 3.2) * 5.0 + absf(noise.get_noise_2d((o.x + o.y) * 5.5, 900.0 + y)) * 3.0
			var q := o - n * (inn - b * rough * calm)
			pts.append(Vector3(q.x, y, q.y))
		at.call(DEEP * p, low, 0.2)
		at.call(DEEP * p * 0.98, low + 3.0 + 4.0 * p, 0.3)
		for i in 5:  # teto em abobada
			var f := (i + 1) / 6.0
			at.call(DEEP * p * cos(f * PI / 2), lerpf(low + 3.0 + 4.0 * p, ceil_y, sin(f * PI / 2)), 0.45)
		for i in 8:
			var f := i / 7.0
			at.call(-2.6 * p * (1.0 - f) - sin(f * PI) * 1.2, lerpf(ceil_y, top - 0.6, f), 1.0 - 0.6 * f * f)
		var edge := Vector2(pts[-1].x, pts[-1].z)
		for back: float in [2.2, maxf(4.5, DEEP * p + 5.0 + (edge - o).dot(n))]:
			var q := edge - n * back
			pts.append(Vector3(q.x, plateau(q.x, q.y) + 0.12, q.y))
		cols.append(pts)
	for i in cols.size() - 1:
		var a: PackedVector3Array = cols[i]
		var b: PackedVector3Array = cols[i + 1]
		var n: Vector2 = rim[i][1]
		for r in a.size() - 1:
			var tone := noise.get_noise_2d(i * 19.0, r * 31.0) * 0.32
			var col := GOLD.lightened(tone) if tone > 0.0 else GOLD.darkened(-tone)
			var out := Vector3(n.x, 0.1, n.y)
			if r >= a.size() - 3:
				col = Color(0.4, 0.44, 0.22, 0.0)
				out = Vector3(n.x * 0.4, 1, n.y * 0.4)
			elif r >= 1 and r < 7 and rim[i][2] > 0.0:
				out = Vector3(0, -1, 0.5)
				col = col.darkened(0.3)
			var q := [a[r], b[r], b[r + 1], a[r + 1]]
			if not _bored(k, q, out, col, faces):
				k.quad(q[0], q[1], q[2], q[3], out, col)
				faces.append_array([q[0], q[1], q[2], q[0], q[2], q[3]])
	# as duas subidas: rocha sobre rocha, em zigue-zague
	_climb(k, Vector2(-53, -99.2), Vector2(-1, 0), Vector2(0, -1), 8)
	_climb(k, Vector2(138.4, -42), Vector2(0, -1), Vector2(1, 0), 7)
	for a: Array in aprons:  # chao de pedra por baixo da boca: tapa as frestas do corte
		var half: float = a[1]
		var size := Vector3(half * 2 + 0.3, 1.0, 1.9)
		var c: Vector3 = a[0] + a[2] * 0.6 - Vector3.UP * 0.62
		var yaw := atan2(a[2].x, a[2].z)
		k.box(size, c, Color(0.55, 0.5, 0.45, 0.2), yaw)
		_solid(Transform3D.IDENTITY, size, c, yaw)
	_add_far(k)
	var body := StaticBody3D.new()
	add_child(body)
	Underground._collide(body, faces)


## Paredao furado: perto de uma boca, a placa vira quadradinhos e os que caem
## dentro do tubo somem. Devolve false se a placa nao toca boca nenhuma.
func _bored(k: MeshKit, q: Array, out: Vector3, col: Color, faces: PackedVector3Array) -> bool:
	var mid: Vector3 = (q[0] + q[1] + q[2] + q[3]) / 4.0
	var r := maxf(q[0].distance_to(mid), maxf(q[1].distance_to(mid), maxf(q[2].distance_to(mid), q[3].distance_to(mid))))
	var rooms_near := cellars.filter(func(c: Array) -> bool: return mid.distance_to(c[1]) < r + 8.0)
	if rooms_near.is_empty() and not under.close(mid, r):
		return false
	var nu := clampi(ceili(maxf(q[0].distance_to(q[1]), q[3].distance_to(q[2])) / 0.3), 1, 24)
	var nv := clampi(ceili(maxf(q[0].distance_to(q[3]), q[1].distance_to(q[2])) / 0.3), 1, 40)
	var at := func(u: float, w: float) -> Vector3: return (q[0] as Vector3).lerp(q[1], u).lerp((q[3] as Vector3).lerp(q[2], u), w)
	var any := false
	var keep: Array = []
	for j in nv:
		for i in nu:
			var p: Vector3 = at.call((i + 0.5) / nu, (j + 0.5) / nv)
			var gone := under.inside(p, 0.12) >= 0
			for c: Array in rooms_near:  # nada de rocha dentro dos poroes
				var e: Vector3 = (c[0] as Transform3D) * p
				gone = gone or (absf(e.x) < c[2].x and absf(e.z) < c[2].y and e.y > -Homes.DEEP - 0.3 and e.y < 0.0)
			if gone:
				any = true
			else:
				keep.append(Vector2i(i, j))
	if not any:
		return false
	for c: Vector2i in keep:
		var p0: Vector3 = at.call(float(c.x) / nu, float(c.y) / nv)
		var p1: Vector3 = at.call(float(c.x + 1) / nu, float(c.y) / nv)
		var p2: Vector3 = at.call(float(c.x + 1) / nu, float(c.y + 1) / nv)
		var p3: Vector3 = at.call(float(c.x) / nu, float(c.y + 1) / nv)
		k.quad(p0, p1, p2, p3, out, col)
		faces.append_array([p0, p1, p2, p0, p2, p3])
	return true


## Trechos de paredao liso onde ficam as subidas.
func _calm(p: Vector2) -> bool:
	for c: Array in cuts:
		if p.distance_to(c[0]) < c[1] + 3.0:
			return true
	return (p.x > -80.0 and p.x < -46.0 and p.y < -88.0) or (p.x > 128.0 and p.y < -34.0 and p.y > -68.0)


## Escada de pedras soltas ate o alto. `last` = comeco da fileira de cima,
## encostada no paredao; as de baixo ficam cada uma 2,6 m mais para fora.
func _climb(k: MeshKit, last: Vector2, along: Vector2, inward: Vector2, per: int) -> void:
	const RISE := 0.95
	const STEP := 2.35
	var end := last + inward * 5.0
	var top := 0.0
	var low := 0.0
	var runs := 1
	var n := 0
	for i in 12:  # quantas fileiras cabem daqui ate o alto
		top = plateau(end.x, end.y)
		var foot := last - inward * 2.6 * (runs - 1)
		low = ground(foot.x, foot.y)
		n = ceili((top - low - 0.2) / RISE)
		var j := (n - 1) % per
		end = last + inward * 5.0 + along * STEP * (j if (n - 1) / per % 2 == 0 else per - 1 - j)
		runs = maxi(runs, ceili(float(n) / per))
	var rise := (top - low - 0.18) / n
	var way: Array[Vector3] = []
	for i in n:
		var run := i / per
		var j := i % per if run % 2 == 0 else per - 1 - i % per
		var q := last - inward * 2.6 * (runs - 1 - run) + along * STEP * j
		way.append(Vector3(q.x, low + 0.3 + rise * (i + 1), q.y))
	var tip := way[-1]
	for i in 2:
		way.append(Vector3(tip.x + inward.x * 2.3 * (i + 1), top + 0.12, tip.z + inward.y * 2.3 * (i + 1)))
	for i in way.size():
		var q := way[i]
		var foot := minf(ground(q.x, q.z), low) - 1.0
		var y := q.y
		while y > foot:  # blocos empilhados, cada um de um jeito
			var tall := minf(rng.randf_range(1.3, 3.4), y - foot + 0.1)
			var tone := rng.randf_range(-0.2, 0.2)
			var col := GOLD.lightened(tone) if tone > 0.0 else GOLD.darkened(-tone)
			var deep := q.y - y  # os de baixo podem sobrar mais para fora
			var r := rng.randf_range(1.5, 1.75) if deep < 8.0 else rng.randf_range(1.6, 2.5)
			var off := Vector3(rng.randf_range(-0.2, 0.2), 0, rng.randf_range(-0.2, 0.2)) * (0.3 if deep < 8.0 else 2.0)
			k.cone(r * rng.randf_range(1.0, 1.2), r, tall, Vector3(q.x, y - tall, q.z) + off, col, rng.randi_range(5, 7), rng.randf() * TAU)
			y -= tall
		_solid_round(Vector3(q.x, foot, q.z), 1.5, q.y - foot)
	climbs.append(way)


## Ate onde a rocha pode ir nesta direcao: para na rua, na praca e na frente
## das casas; atras e dos lados ela abraca a parede.
func _room(c: Vector2, a: float, most: float) -> float:
	var dir := Vector2(sin(a), cos(a))
	var r := 0.0
	while r < most:
		var p := c + dir * (r + 0.5)
		if _calm(p) or _road_dist(p.x, p.y).x < 0.5 or Vector2(p.x, p.y + 36.0).length() < 13.5 or (p.y > -5.0 and p.x > -70.0):
			break
		var hit := false
		for q: Array in _near(p.x, p.y)[1]:
			var dx: float = p.x - q[0]
			var dz: float = p.y - q[1]
			var lx := absf(dx * q[4] - dz * q[5])
			var lz: float = dx * q[5] + dz * q[4]
			if lx < q[2] and lz < q[3] + 2.4 and lz > -q[3] + 1.6 and (lx < q[2] - 1.3 or lz > q[3] - 1.5):
				hit = true
				break
		if hit:
			break
		r += 0.5
	return r


## Entre um raio e outro a rocha cortava a quina da K1 e aparecia la dentro:
## encolhe os dois raios ate a parede. So nas casas ja decoradas.
func _spare_homes(c: Vector2, rs: PackedFloat32Array) -> void:
	var n := rs.size()
	for h: int in [7]:
		var b: Array = HOUSES[h]
		var mid := Vector2(b[0], -b[1])
		if c.distance_to(mid) > 24.0:
			continue
		var box := Rect2(-b[2] / 2.0 - 0.35, -b[3] / 2.0 - 0.35, b[2] + 0.7, b[3] + 0.7)
		var dir := func(i: int) -> Vector2: return Vector2(sin(TAU * i / n), cos(TAU * i / n))
		for i in n:
			var j := (i + 1) % n
			for turn in 40:
				var hit := false
				for t in 13:
					var q: Vector2 = c + (dir.call(i) * rs[i]).lerp(dir.call(j) * rs[j], t / 12.0) - mid
					hit = hit or box.has_point(q.rotated(b[5]))
				if not hit:
					break
				rs[i] *= 0.95
				rs[j] *= 0.95


func _outcrops() -> void:
	const ROUND := 26
	const LEVELS := [0.0, 0.16, 0.34, 0.4, 0.62, 0.7, 0.9, 1.0]
	const INSET := [0.0, 0.03, 0.05, 0.14, 0.17, 0.27, 0.31, 0.4]  # degraus da rocha
	var k := MeshKit.new()
	k.mat = _town()
	var faces := PackedVector3Array()
	for o: Array in ROCKS:
		var c := Vector2(o[0], -o[1])
		var base := ground(c.x, c.y)
		var top: float = base + o[3]
		var rs := PackedFloat32Array()
		for i in ROUND:
			var a := TAU * i / ROUND
			rs.append(_room(c, a, o[2] * (1.0 + noise.get_noise_2d(c.x + sin(a) * 40.0, c.y + cos(a) * 40.0) * 0.8)))
		var soft := PackedFloat32Array()  # sem lascas finas entre dois vizinhos
		for i in ROUND:
			soft.append(maxf(minf(rs[i], (rs[i - 1] + rs[(i + 1) % ROUND]) / 2.0 + 1.5), 0.6))
		var mean := 0.0
		for r in soft:
			mean += r / ROUND
		if mean < 2.2:  # nao coube: melhor nada do que uma coluna fina
			continue
		top = base + minf(o[3], mean * 1.9 + 1.0)
		outcrops.append([c, soft.duplicate(), top])  # contorno cheio: o sorteio das plantas nao muda
		_spare_homes(c, soft)
		var rings: Array = []
		for l in LEVELS.size():
			var ring := PackedVector3Array()
			for i in ROUND:
				var a := TAU * i / ROUND
				var dir := Vector3(sin(a), 0, cos(a))
				var foot := ground(c.x + dir.x * soft[i], c.y + dir.z * soft[i]) - 1.5
				var y: float = lerpf(minf(foot, top - 1.0), top, LEVELS[l]) + noise.get_noise_2d(a * 40.0 + c.x * 9.0, l * 60.0 + c.y) * 1.6 * LEVELS[l]
				var cut := absf(noise.get_noise_3d(c.x + dir.x * 34.0, y * 7.0, c.y + dir.z * 34.0)) * 0.3
				var p: Vector3 = dir * soft[i] * (1.0 - INSET[l] - cut * minf(LEVELS[l] * 4.0, 1.0))
				ring.append(Vector3(c.x + p.x, y, c.y + p.z))
			rings.append(ring)
		for shrink: float in [0.55, 0.0]:
			var ring := PackedVector3Array()
			for i in ROUND:
				var e: Vector3 = rings[7][i]
				ring.append(Vector3(lerpf(c.x, e.x, shrink), lerpf(top + 0.7, e.y + 0.3, shrink), lerpf(c.y, e.z, shrink)))
			rings.append(ring)
		for l in rings.size() - 1:
			for i in ROUND:
				var j := (i + 1) % ROUND
				var a := TAU * (i + 0.5) / ROUND
				var tone := noise.get_noise_2d(i * 23.0 + c.x * 7.0, l * 37.0 + c.y * 3.0) * 0.34
				var col := GOLD.lightened(tone) if tone > 0.0 else GOLD.darkened(-tone)
				var out := Vector3(sin(a), 0.25, cos(a))
				if l >= 6:
					col = Color(0.4, 0.44, 0.22, 0.0)
					out = Vector3.UP
				if _bored(k, [rings[l][i], rings[l][j], rings[l + 1][j], rings[l + 1][i]], out, col, faces):
					continue
				k.quad(rings[l][i], rings[l][j], rings[l + 1][j], rings[l + 1][i], out, col)
				faces.append_array([rings[l][i], rings[l][j], rings[l + 1][j], rings[l][i], rings[l + 1][j], rings[l + 1][i]])
		_carved(k, c, soft, top)
	for p: Array in pads:
		_skirt(k, p, faces)
	_add_far(k)
	var body := StaticBody3D.new()
	add_child(body)
	Underground._collide(body, faces)


## Onde o terreiro de uma casa acaba em barranco, o barranco vira rocha cortada.
func _skirt(k: MeshKit, p: Array, faces: PackedVector3Array) -> void:
	var hx: float = p[2]
	var hz: float = p[3]
	var rim: Array = []  # [ponto, para fora]
	for side in 4:
		var along := hx if side % 2 == 0 else hz
		var n := maxi(2, roundi(along * 2.0 / 1.7))
		for i in n:
			var t := lerpf(-along, along, float(i) / n)
			var q: Vector2 = [Vector2(t, hz), Vector2(hx, -t), Vector2(-t, -hz), Vector2(-hx, t)][side]
			var out: Vector2 = [Vector2(0, 1), Vector2(1, 0), Vector2(0, -1), Vector2(-1, 0)][side]
			if i == 0:
				out = (out + [Vector2(-1, 0), Vector2(0, 1), Vector2(1, 0), Vector2(0, -1)][side]).normalized()
			rim.append([Vector2(q.x * p[4] + q.y * p[5], -q.x * p[5] + q.y * p[4]) + Vector2(p[0], p[1]), Vector2(out.x * p[4] + out.y * p[5], -out.x * p[5] + out.y * p[4])])
	var cols: Array = []
	for e: Array in rim:
		var far: Vector2 = e[0] + e[1] * 2.5
		var low := ground(far.x, far.y)
		if p[6] - low < 1.6 or _road_dist(far.x, far.y).x < 0.7 or _road_dist(e[0].x, e[0].y).x < 0.7:
			cols.append(null)
			continue
		var col := PackedVector3Array()
		for l in 6:
			var f := l / 5.0
			var bump := noise.get_noise_3d(e[0].x * 7.0, l * 45.0, e[0].y * 7.0)
			var off := lerpf(1.0, 2.5, f) + bump * 0.9 * minf(l, 1.0)
			var at: Vector2 = e[0] + e[1] * off
			col.append(Vector3(at.x, lerpf(p[6] + 0.04, low - 0.7, f), at.y))
		col.insert(0, Vector3(e[0].x - e[1].x * 0.5, p[6] + 0.04, e[0].y - e[1].y * 0.5))
		cols.append(col)
	for i in cols.size():
		var j := (i + 1) % cols.size()
		if cols[i] == null or cols[j] == null:
			continue
		var out := Vector3(rim[i][1].x, 0.3, rim[i][1].y)
		for l in 6:
			var tone := noise.get_noise_2d(i * 31.0 + p[0] * 5.0, l * 43.0) * 0.34
			var col := GOLD.lightened(tone) if tone > 0.0 else GOLD.darkened(-tone)
			k.quad(cols[i][l], cols[j][l], cols[j][l + 1], cols[i][l + 1], Vector3.UP if l == 0 else out, col)
			faces.append_array([cols[i][l], cols[j][l], cols[j][l + 1], cols[i][l], cols[j][l + 1], cols[i][l + 1]])
		# onde o chao cai antes da borda, o barranco tambem se ve por dentro (so a vista)
		var a: Vector3 = cols[i][1]
		var b: Vector3 = cols[j][1]
		if p[6] - minf(ground(a.x, a.z), ground(b.x, b.z)) > 2.0:
			for l in range(1, 6):
				k.quad(cols[i][l], cols[j][l], cols[j][l + 1], cols[i][l + 1], -out, GOLD.darkened(0.2))


## Casas talhadas na pedra: porta, janelas e telhadinho na face que da para a rua.
func _carved(k: MeshKit, c: Vector2, rs: PackedFloat32Array, top: float) -> void:
	var last := Vector2(INF, INF)
	for i in rs.size():
		var a := TAU * i / rs.size()
		var dir := Vector2(sin(a), cos(a))
		var p := c + dir * rs[i]
		var road := _road_dist(p.x, p.y).x
		var y := ground(p.x, p.y)
		if rs[i] < 3.0 or road > 1.6 or top - y < 5.5 or p.distance_to(last) < 6.5 or _pad_dist(p.x, p.y).x < 2.2:
			continue
		last = p
		var wall := GOLD.lightened(0.1)
		var at := Transform3D(Basis(Vector3.UP, a), Vector3(p.x, y, p.y))
		k.xf = at
		_mass(k, at, Vector3(4.2, 5.6, 2.6), Vector3(0, 1.6, -1.35), wall)
		k.box(Vector3(1.25, 2.2, 0.16), Vector3(-0.8, 1.1, -0.04), BEAM)
		k.box(Vector3(1.7, 0.3, 0.3), Vector3(-0.8, 2.4, 0.0), wall.lightened(0.15))
		k.box(Vector3(0.8, 0.9, 0.14), Vector3(1.0, 1.7, -0.04), DARK)
		night_panes.append([k.xf * Transform3D(Basis(), Vector3(1.0, 1.7, 0.034)), Vector2(0.8, 0.9)])
		k.box(Vector3(0.7, 0.8, 0.14), Vector3(0.1, 3.5, -0.04), DARK)
		night_panes.append([k.xf * Transform3D(Basis(), Vector3(0.1, 3.5, 0.034)), Vector2(0.7, 0.8)])
		k.xf = at * Transform3D(Basis(Vector3.RIGHT, 0.45), Vector3(0, 4.55, -0.5))
		k.box(Vector3(4.8, 0.2, 2.0), Vector3.ZERO, TILE_A)
		k.xf = Transform3D.IDENTITY


## Distancia ate a rocha mais perto (negativa = dentro).
func _rock_dist(x: float, z: float) -> float:
	var best := INF
	for o: Array in outcrops:
		var rel := Vector2(x, z) - (o[0] as Vector2)
		if absf(rel.x) < 24.0 and absf(rel.y) < 24.0:
			var i := posmod(roundi(atan2(rel.x, rel.y) / TAU * o[1].size()), o[1].size())
			best = minf(best, rel.length() - o[1][i])
	return best


# ------------------------------------------------------------------ vila

## Obra ao ar livre: a cor lisa de sempre com o desenho da textura por cima.
func _town() -> Material:
	return MapMaterials.village(MapMaterials.build())


func _ground_mat() -> Material:
	return MapMaterials.village(MapMaterials.terrain())


func _village() -> void:
	var kits := {}
	var kit := func(x: float, z: float) -> MeshKit:
		var key := Vector2i(floori(x / 40.0), floori(z / 40.0))
		if not kits.has(key):
			kits[key] = MeshKit.new()
			(kits[key] as MeshKit).mat = _town()
		return kits[key]
	rng.seed = 5
	for i in HOUSES.size():
		var h: Array = HOUSES[i]
		var at := Transform3D(Basis(Vector3.UP, h[5]), Vector3(h[0], pads[i][6], -h[1]))
		if OPENED.has(i):
			var o: Array = OPENED[i]
			var m := Homes.make(self, at, "casa_%d" % i, Vector2(h[2], h[3]))
			# textura so por fora: o interior fica como foi aprovado
			m.k.mat = MapMaterials.village_house(at.affine_inverse(), Vector3(h[2] / 2.0 - Homes.T + 0.03, Homes.H0 + Homes.H1 + 0.7, h[3] / 2.0 - Homes.T + 0.03),
				HOUSE_PAINT.get(i, Vector3.ONE))
			m.home(o[0], o[1], o[2] != null)
			if o[2] != null:
				m.cellar("porao_%d" % i, Homes.DEEP - 0.3, o[2])
			m.finish()
			if i == 7:
				K1Decor.new(self, at)
			continue
		_casa(kit.call(h[0], -h[1]), at, h[2], h[3], h[4], i % 3 == 1, i)
	for i in BLOCKS.size():
		var b: Array = BLOCKS[i]
		var at := Transform3D(Basis(Vector3.UP, b[5]), Vector3(b[1], pads[HOUSES.size() + i][6], -b[2]))
		built[b[0]] = at
		var k: MeshKit = kit.call(b[1], -b[2])
		k.xf = at
		var from := k.c.size()
		call("_" + b[0], k, at, b[3], b[4])
		k.xf = Transform3D.IDENTITY
		if BLOCK_LOOKS.has(b[0]):
			_repaint(k, from, BLOCK_LOOKS[b[0]])
	_quays(kit.call(0.0, 0.0))
	_steps(kit)
	_fountain(kit.call(0.0, -36.0))
	for key in kits:
		_place(kits[key], 0, 0, 0.0, 0.0)


## Degraus de pedra onde a rua e ingreme. So a vista: quem anda pisa na rampa.
func _steps(kit: Callable) -> void:
	for r: Array in roads:
		var len: float = r[1].length()
		var rise: float = absf(r[4])
		var mid: Vector2 = r[0] + r[1] / 2.0
		if rise / len < 0.2 or rise / len > 0.8 or mid.y < -94.0 or mid.y > -18.0:
			continue
		var n := maxi(2, roundi(rise / 0.24))
		var yaw := atan2(r[1].x, r[1].y)
		for i in n:
			var q: Vector2 = r[0] + r[1] * ((i + 0.5) / n)
			var y: float = r[3] + r[4] * (i + 0.5) / n
			var side: Vector2 = Vector2(r[1].y, -r[1].x) / len * r[5] * 0.8
			if _pad_dist(q.x, q.y).x < 1.2 or absf(ground(q.x, q.y) - y) > 0.3 or absf(ground(q.x + side.x, q.y + side.y) - y) > 0.4 or absf(ground(q.x - side.x, q.y - side.y) - y) > 0.4:
				continue
			(kit.call(q.x, q.y) as MeshKit).box(Vector3(r[5] * 1.8, 0.7, len / n), Vector3(q.x, maxf(ground(q.x, q.y), y) - 0.27, q.y), PALE.darkened(0.04 + 0.1 * (i % 2)), yaw)


func _mass(k: MeshKit, at: Transform3D, size: Vector3, p: Vector3, col: Color) -> void:
	k.box(size, p, col)
	_solid(at, size, p)


func _hip(k: MeshKit, w: float, l: float, h: float, p: Vector3, col: Color, eave := 0.7) -> void:
	var a := w / 2 + eave
	var b := l / 2 + eave
	var r := maxf(a, b) - minf(a, b)
	var e := Vector3(r if a > b else 0.0, h, 0.0 if a > b else r)
	var q := [Vector3(-a, 0, b), Vector3(a, 0, b), Vector3(a, 0, -b), Vector3(-a, 0, -b)]
	var u := [Vector3(-e.x, h, e.z), Vector3(e.x, h, e.z), Vector3(e.x, h, -e.z), Vector3(-e.x, h, -e.z)]
	var out := [Vector3(0, 1, 1), Vector3(1, 1, 0), Vector3(0, 1, -1), Vector3(-1, 1, 0)]
	for i in 4:
		var j := (i + 1) % 4
		k.quad(p + q[i], p + q[j], p + u[j], p + u[i], out[i], col if i % 2 == 0 else col.darkened(0.08))
	k.box(Vector3(a * 2, 0.24, b * 2), p - Vector3.UP * 0.1, col.darkened(0.35))


func _panes(k: MeshKit, w: float, y: float, z: float, n: int, size := Vector2(0.9, 1.2)) -> void:
	for i in n:
		var x := ((i + 0.5) / n - 0.5) * w
		k.box(Vector3(size.x, size.y, 0.12), Vector3(x, y, z), DARK)
		night_panes.append([k.xf * Transform3D(Basis(), Vector3(x, y, z + 0.063)), size - Vector2(0.04, 0.04)])
		# grade de madeira e peitoril, como nas casas
		k.box(Vector3(0.05, size.y, 0.03), Vector3(x, y, z + 0.072), BEAM)
		k.box(Vector3(size.x, 0.05, 0.03), Vector3(x, y + size.y * 0.16, z + 0.072), BEAM)
		k.box(Vector3(size.x + 0.22, 0.12, 0.2), Vector3(x, y - size.y / 2 - 0.05, z + 0.05), BEAM)
		k.box(Vector3(size.x + 0.22, 0.12, 0.18), Vector3(x, y + size.y / 2 + 0.05, z + 0.04), BEAM)


func _merlons(k: MeshKit, r: float, y: float, col: Color, n := 10) -> void:
	for i in n:
		var a := TAU * i / n
		k.box(Vector3(TAU * r / n * 0.58, 0.9, 0.5), Vector3(sin(a) * (r - 0.25), y + 0.45, cos(a) * (r - 0.25)), col, a)


func _flag(k: MeshKit, p: Vector3) -> void:
	k.cone(0.08, 0.05, 5.0, p, BEAM, 6)
	k.box(Vector3(2.0, 1.2, 0.05), p + Vector3(1.05, 4.2, 0), RED)


## Troca a pedra clara (e seus tons) pela parede `look`, do vertice `from` em diante.
func _repaint(k: MeshKit, from: int, look: Color) -> void:
	for j in range(from, k.c.size()):
		var c := k.c[j]
		if absf(c.a - PALE.a) < 0.01 and c.r > 0.3:
			k.c[j] = Color(look.r * c.r / PALE.r, look.g * c.g / PALE.g, look.b * c.b / PALE.b, look.a)


static func look_of(n: int) -> Array:
	return LOOKS[(n * 7 + 3) % LOOKS.size()] if n >= 0 else [PALE, 0, "stone"]


## Quanto a fachada de cima da casa `n` avanca (0 = parede reta).
static func jetty_of(n: int) -> float:
	return JETTY if look_of(n)[2] in ["timber", "wood"] else 0.0


func _casa(k: MeshKit, at: Transform3D, w: float, l: float, h: float, side: bool, n := -1) -> void:
	k.xf = at
	var tone := rng.randf_range(-0.1, 0.12)
	var roof := TILE_A.lerp(TILE_B, rng.randf())
	var look := look_of(n)
	var base: Color = look[0]
	var col := base.lightened(tone * 0.6) if tone > 0.0 else base.darkened(-tone * 0.6)
	col.a = base.a  # o alfa e o material
	if look[2] == "peel":
		col.a = 0.37
	var stone := (WARM_STONE if n % 2 == 0 else GREY_STONE).darkened(0.1)
	var thick := 0.22
	if n >= 0:
		roof = ROOFS[look[1]].darkened(maxf(-tone, 0.0))
		thick = 0.46 if look[1] == 4 else 0.22
	var out := jetty_of(n) if n >= 0 else 0.0
	var low := maxf(2.85, h * 0.46)  # onde comeca o andar que avanca
	var deep := l + out * 2.0
	_mass(k, at, Vector3(w, h + 3.0, l), Vector3(0, (h - 3.0) / 2, 0), col)
	if side:  # cumeeira paralela a rua
		k.xf = at * Transform3D(Basis(Vector3.UP, PI / 2), Vector3.ZERO)
		k.gable(deep, w, l * 0.3, Vector3(0, h, 0), roof, col, 0.5, thick)
		k.xf = at
	else:
		k.gable(w, deep, w * 0.3, Vector3(0, h, 0), roof, col, 0.5, thick)
	var front := l / 2 + out
	if out > 0.0:  # andar de cima maior, sobre as pontas das vigas
		k.box(Vector3(w + 0.1, h - low, deep), Vector3(0, (h + low) / 2, 0), col)
		k.box(Vector3(w + 0.14, low + 1.5, l + 0.14), Vector3(0, (low - 1.5) / 2, 0), stone)
		for f: float in [-1.0, 1.0]:
			for i in int(w / 0.9) + 1:
				k.box(Vector3(0.18, 0.2, out + 0.12), Vector3(lerpf(-w / 2 + 0.15, w / 2 - 0.15, i / float(int(w / 0.9))), low - 0.08, f * (l / 2 + out / 2)), BEAM)
			for s: float in [-1.0, 1.0]:  # maos francesas nas quinas
				k.box(Vector3(0.14, 0.72, 0.16), Vector3(s * (w / 2 - 0.12), low - 0.36, f * (l / 2 + 0.16)), BEAM, PI / 2, f * 0.7)
		if look[2] == "timber":
			_timber(k, w + 0.1, deep, h, low)
		else:  # tabuas: so as vigas da borda
			for f: float in [-1.0, 1.0]:
				k.box(Vector3(w + 0.22, 0.2, 0.1), Vector3(0, low + 0.08, f * (front + 0.03)), BEAM)
	elif n >= 0 and look[2] != "stone":  # rodape de pedra
		k.box(Vector3(w + 0.14, 2.5, l + 0.14), Vector3(0, -0.25, 0), stone)
	if n < 0:
		_panes(k, w * 0.8, h * 0.72, l / 2, 2)
		k.box(Vector3(1.2, 2.2, 0.22), Vector3(-w * 0.2, 1.1, l / 2), BEAM)
	else:
		_windows(k, w, h, front, SHUTTERS[(n * 5 + 1) % SHUTTERS.size()], stone.lightened(0.1))
		_door(k, -w * 0.2, l / 2, SHUTTERS[(n * 3) % SHUTTERS.size()].darkened(0.2), stone.lightened(0.08))
	k.box(Vector3(0.8, 2.2, 0.8), Vector3(w * 0.26, h + minf(w, l) * 0.3, -l * 0.2), stone if n >= 0 else col.darkened(0.1))
	if n >= 0:
		_house_round(k, at, w, l, h, side, n, out, stone)
	k.xf = Transform3D.IDENTITY


## O resto da casa fechada: lados, fundos, sotao, chamine e alpendre.
func _house_round(k: MeshKit, at: Transform3D, w: float, l: float, h: float, side: bool, n: int, out: float, stone: Color) -> void:
	var paint: Color = SHUTTERS[(n * 5 + 1) % SHUTTERS.size()]
	var sill := stone.lightened(0.1)
	var y := h * 0.72
	for e: float in [-1.0, 1.0]:  # janelas nos lados
		k.xf = at * Transform3D(Basis(Vector3.UP, e * PI / 2), Vector3.ZERO)
		_small_window(k, l * (0.22 if (n + int(e)) % 2 == 0 else -0.22), y, w / 2 + 0.05, paint, sill, n % 3 != 0)
		if n % 2 == 0 and e > 0.0:
			_small_window(k, -l * 0.2, 1.55, w / 2 + 0.09, paint, sill, false)
	k.xf = at * Transform3D(Basis(Vector3.UP, PI), Vector3.ZERO)
	for e: float in [-1.0, 1.0]:  # fundos
		_small_window(k, e * w * 0.22, y, l / 2 + out + 0.05, paint, sill, n % 2 == 1)
	if n % 3 == 1:
		_door(k, w * 0.18, l / 2, SHUTTERS[(n * 7) % SHUTTERS.size()].darkened(0.25), stone)
	# janelinha do sotao, na empena
	var rise := (l if side else w) * 0.3
	if rise > 1.7:
		var half := (w / 2) if side else (l / 2 + out)
		for e: float in [-1.0, 1.0]:
			k.xf = at * Transform3D(Basis(Vector3.UP, (e * PI / 2) if side else (0.0 if e > 0.0 else PI)), Vector3.ZERO)
			k.box(Vector3(0.55, 0.62, 0.1), Vector3(0, h + rise * 0.33, half + 0.02), DARK)
			k.box(Vector3(0.75, 0.1, 0.16), Vector3(0, h + rise * 0.33 - 0.36, half + 0.05), BEAM)
			k.box(Vector3(0.75, 0.1, 0.16), Vector3(0, h + rise * 0.33 + 0.36, half + 0.05), BEAM)
			k.box(Vector3(0.05, 0.62, 0.04), Vector3(0, h + rise * 0.33, half + 0.08), BEAM)
	k.xf = at
	# boca da chamine
	var top := Vector3(w * 0.26, h + minf(w, l) * 0.3 + 1.1, -l * 0.2)
	k.box(Vector3(1.04, 0.16, 1.04), top + Vector3.UP * 0.08, stone.darkened(0.25))
	for e: float in [-0.2, 0.2]:
		k.cone(0.16, 0.12, 0.42, top + Vector3(e, 0.16, 0), Color(0.55, 0.3, 0.19, 0.8), 7)
	# alpendre sobre a porta
	if out == 0.0 and n % 2 == 0 and n % 3 != 0:
		var x := -w * 0.2
		k.xf = at * Transform3D(Basis(Vector3.RIGHT, 0.42), Vector3(x, 2.98, l / 2 + 0.45))
		k.box(Vector3(2.0, 0.1, 1.05), Vector3.ZERO, ROOFS[(n + 1) % 3])
		k.xf = at
		for e: float in [-0.86, 0.86]:
			k.box(Vector3(0.11, 0.11, 0.86), Vector3(x + e, 2.76, l / 2 + 0.4), BEAM)
			_stroke(k, Vector2(x + e, 2.3), Vector2(x + e, 2.75), l / 2 + 0.1, 0.11, 0.14, BEAM)


## Janela pequena de grade, com postigos abertos ou nao.
func _small_window(k: MeshKit, x: float, y: float, z: float, paint: Color, sill: Color, shutters: bool) -> void:
	k.box(Vector3(0.8, 1.0, 0.12), Vector3(x, y, z), DARK)
	night_panes.append([k.xf * Transform3D(Basis(), Vector3(x, y, z + 0.063)), Vector2(0.76, 0.96)])
	k.box(Vector3(0.045, 1.0, 0.03), Vector3(x, y, z + 0.075), BEAM.lightened(0.1))
	k.box(Vector3(0.8, 0.045, 0.03), Vector3(x, y + 0.14, z + 0.075), BEAM.lightened(0.1))
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.1, 1.1, 0.14), Vector3(x + s * 0.44, y, z + 0.04), BEAM)
		if shutters:
			k.box(Vector3(0.36, 1.0, 0.06), Vector3(x + s * 0.7, y, z + 0.09), paint)
			for b: float in [-0.3, 0.3]:
				k.box(Vector3(0.38, 0.06, 0.03), Vector3(x + s * 0.7, y + b, z + 0.13), IRON_DARK)
	k.box(Vector3(1.04, 0.12, 0.18), Vector3(x, y + 0.56, z + 0.05), BEAM)
	k.box(Vector3(1.08, 0.1, 0.22), Vector3(x, y - 0.55, z + 0.07), sill)


## Duas janelas com grade de madeira, peitoril e venezianas abertas.
func _windows(k: MeshKit, w: float, h: float, z: float, paint: Color, sill: Color) -> void:
	var y := h * 0.72
	for i in 2:
		var x := ((i + 0.5) / 2 - 0.5) * w * 0.8
		k.box(Vector3(0.9, 1.2, 0.12), Vector3(x, y, z), DARK)
		night_panes.append([k.xf * Transform3D(Basis(), Vector3(x, y, z + 0.063)), Vector2(0.86, 1.16)])
		for b: float in [-0.2, 0.2]:  # grade
			k.box(Vector3(0.045, 1.2, 0.03), Vector3(x + b, y, z + 0.075), BEAM.lightened(0.1))
			k.box(Vector3(0.9, 0.045, 0.03), Vector3(x, y + b * 1.5, z + 0.075), BEAM.lightened(0.1))
		for s: float in [-1.0, 1.0]:
			k.box(Vector3(0.1, 1.3, 0.14), Vector3(x + s * 0.49, y, z + 0.05), BEAM)
			k.box(Vector3(0.4, 1.2, 0.07), Vector3(x + s * 0.76, y, z + 0.11), paint)
			for b: float in [-0.36, 0.36]:
				k.box(Vector3(0.42, 0.07, 0.03), Vector3(x + s * 0.76, y + b, z + 0.155), IRON_DARK)
		k.box(Vector3(1.14, 0.13, 0.18), Vector3(x, y + 0.67, z + 0.06), BEAM)
		k.box(Vector3(1.18, 0.11, 0.22), Vector3(x, y - 0.66, z + 0.08), sill)


## Porta de tabuas com ferragens e arco de pedra.
func _door(k: MeshKit, x: float, z: float, wood: Color, stone: Color) -> void:
	k.box(Vector3(1.2, 2.2, 0.22), Vector3(x, 1.1, z), wood)
	k.box(Vector3(1.0, 0.26, 0.22), Vector3(x, 2.32, z), wood)
	k.box(Vector3(0.62, 0.18, 0.22), Vector3(x, 2.52, z), wood)
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.22, 2.2, 0.3), Vector3(x + s * 0.71, 1.1, z), stone)
	for i in 7:
		var a := PI * i / 6.0
		k.box(Vector3(0.24, 0.36, 0.3), Vector3(x + cos(a) * 0.71, 2.2 + sin(a) * 0.52, z), stone.darkened(0.06 * (i % 2)), 0.0, a - PI / 2)
	for y: float in [0.5, 1.7]:
		k.box(Vector3(1.16, 0.09, 0.03), Vector3(x, y, z + 0.12), IRON_DARK)
		for i in 5:
			k.box(Vector3(0.05, 0.05, 0.03), Vector3(x - 0.46 + i * 0.23, y + 0.16, z + 0.12), IRON_DARK)
	k.box(Vector3(0.14, 0.14, 0.04), Vector3(x + 0.34, 1.1, z + 0.13), IRON_DARK, 0.0, PI / 4)
	k.box(Vector3(1.6, 0.14, 0.5), Vector3(x, 0.02, z + 0.2), stone.darkened(0.12))


## Vigas de enxaimel no andar de cima (de `low` ate o beiral).
func _timber(k: MeshKit, w: float, l: float, h: float, low: float) -> void:
	var tall := h - low
	for f: float in [-1.0, 1.0]:
		for y: float in [low + 0.08, h - 0.1]:
			k.box(Vector3(w + 0.1, 0.2, 0.1), Vector3(0, y, f * (l / 2 + 0.04)), BEAM)
			k.box(Vector3(0.1, 0.2, l + 0.1), Vector3(f * (w / 2 + 0.04), y, 0), BEAM)
		for x: float in [-w / 2 + 0.1, 0.0, w / 2 - 0.1]:
			k.box(Vector3(0.18, tall, 0.09), Vector3(x, low + tall / 2, f * (l / 2 + 0.035)), BEAM)
		for z: float in [-l / 2 + 0.1, 0.0, l / 2 - 0.1]:
			k.box(Vector3(0.09, tall, 0.18), Vector3(f * (w / 2 + 0.035), low + tall / 2, z), BEAM)
		for s: float in [-1.0, 1.0]:  # escoras em diagonal nas quinas do lado
			k.box(Vector3(0.13, tall * 1.1, 0.08), Vector3(f * (w / 2 + 0.03), low + tall / 2, s * l * 0.36), BEAM, PI / 2, s * 0.6)


func _moinho(k: MeshKit, at: Transform3D, w: float, l: float) -> void:
	_mass(k, at, Vector3(w, 9.0, l), Vector3(0, 1.5, 0), PALE)
	k.gable(w, l, 3.0, Vector3(0, 6.0, 0), TILE_A, PALE)
	_panes(k, w * 0.7, 4.2, l / 2, 2)
	_door(k, 2.6, l / 2, SHUTTERS[1], PALE.lightened(0.05))
	for y: float in [3.0, 5.9]:
		k.box(Vector3(w + 0.1, 0.24, 0.14), Vector3(0, y, l / 2 + 0.05), BEAM)
	for i in 7:
		k.box(Vector3(0.18, 2.9, 0.1), Vector3(lerpf(-w / 2 + 0.1, w / 2 - 0.1, i / 6.0), 4.45, l / 2 + 0.035), BEAM)
	_mass(k, at, Vector3(8.5, 11.5, 7.0), Vector3(-6.0, 2.8, -5.5), PALE.darkened(0.05))
	k.gable(8.5, 7.0, 2.6, Vector3(-6.0, 8.5, -5.5), TILE_B, PALE)
	# roda d'agua dentro do rio, ao lado do moinho: as pas entram na agua
	var hub := at.affine_inverse() * Vector3(at.origin.x - w / 2 - 3.4, MILL_HUB.y, MILL_HUB.z)
	var still := k
	k = MeshKit.new()
	k.mat = _town()
	var turning := at * Transform3D(Basis.IDENTITY, hub)
	hub = Vector3.ZERO
	for s: float in [-0.7, 0.7]:
		for i in 16:
			var a := TAU * i / 16.0
			k.box(Vector3(1.75, 0.5, 0.18), hub + Vector3(cos(a) * 4.0, sin(a) * 4.0, s), BEAM, 0.0, a + PI / 2)
		for i in 4:
			k.box(Vector3(8.0, 0.3, 0.16), hub + Vector3(0, 0, s), BEAM.lightened(0.08), 0.0, PI * i / 4.0)
	for i in 16:
		var a := TAU * i / 16.0
		k.box(Vector3(0.9, 0.12, 1.4), hub + Vector3(cos(a) * 3.8, sin(a) * 3.8, 0), BEAM.lightened(0.12), 0.0, a)
	k.box(Vector3(0.45, 0.45, 2.8), hub + Vector3(0, 0, -0.5), BEAM)  # eixo que entra no cais
	_turn(k, turning)
	k = still


const MILL_HUB := Vector3(0, 2.4, 2.6)  # altura e z do eixo da roda


## Roda d'agua: gira devagar no proprio eixo.
func _turn(k: MeshKit, t: Transform3D) -> void:
	var axle := Node3D.new()
	axle.name = "Roda d'agua"
	axle.transform = t
	add_child(axle)
	var mi := MeshInstance3D.new()
	mi.mesh = k.mesh()
	axle.add_child(mi)
	mi.create_tween().set_loops().tween_property(mi, "rotation:z", TAU, 14.0).from(0.0)


## Galpao aberto na frente: esteios, tesoura e telhado de duas aguas.
func _shed(k: MeshKit, at: Transform3D, w: float, l: float, h: float, rise: float) -> void:
	_mass(k, at, Vector3(w, h, 0.4), Vector3(0, h / 2, -l / 2 + 0.2), BEAM.lightened(0.1))
	for s: float in [-1.0, 1.0]:
		for i in 3:
			_mass(k, at, Vector3(0.5, h, 0.5), Vector3(s * (w / 2 - 0.3), h / 2, lerpf(-l / 2 + 0.3, l / 2 - 0.3, i / 2.0)), BEAM)
		k.box(Vector3(0.4, 0.5, l), Vector3(s * (w / 2 - 0.3), h, 0), BEAM)
	k.box(Vector3(w, 0.5, 0.4), Vector3(0, h, l / 2 - 0.3), BEAM)
	k.box(Vector3(0.35, rise, 0.35), Vector3(0, h + rise / 2, l / 2 - 0.3), BEAM)
	k.gable(w, l, rise, Vector3(0, h + 0.2, 0), TILE_A, BEAM.darkened(0.3), 1.0)


func _estaleiro(k: MeshKit, at: Transform3D, w: float, l: float) -> void:
	_shed(k, at, w, l, 5.4, 4.6)
	_barco(k, at * Transform3D(Basis(Vector3.UP, PI / 2), Vector3(0, 1.7, 1.0)), 7.5)
	k.xf = at
	for s: float in [-2.0, 2.0]:
		k.box(Vector3(0.3, 1.5, 3.0), Vector3(s, 0.75, 1.0), BEAM)


## A loja de armas: predio inteiro, com o ferreiro trabalhando (Smithy).
func _forja(_k: MeshKit, at: Transform3D, _w: float, _l: float) -> void:
	var s := Smithy.new()
	s.transform = at * Transform3D(Basis.IDENTITY, Vector3(0, 0.12, 0))
	add_child(s)
	keepers.append(s)
	var o := s.transform
	rooms["forja"] = {"at": o, "inv": o.affine_inverse(), "half": Vector2(Smithy.HW, Smithy.HD), "h": Smithy.H + Smithy.RISE, "stone": true, "door": o * Vector3(Smithy.ARCH_X, 0, Smithy.HD)}


func _taverna(k: MeshKit, at: Transform3D, w: float, l: float) -> void:
	var plaster := Color(0.83, 0.74, 0.58, 0.4)
	_mass(k, at, Vector3(w - 1.0, 9.0, l - 1.0), Vector3(0, 2.5, 0), PALE)
	_mass(k, at, Vector3(w, 5.4, l), Vector3(0, 9.6, 0), plaster)
	k.gable(w, l, 7.4, Vector3(0, 12.2, 0), TILE_A, plaster, 1.1)
	var z := l / 2 + 0.05
	for y: float in [7.0, 9.6, 12.2]:
		k.box(Vector3(w + 0.1, 0.4, 0.25), Vector3(0, y, z), BEAM)
	for i in 6:
		k.box(Vector3(0.4, 5.2, 0.25), Vector3(lerpf(-w / 2 + 0.2, w / 2 - 0.2, i / 5.0), 9.6, z), BEAM)
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.36, 5.0, 0.22), Vector3(s * 2.9, 14.0, z), BEAM, 0.0, s * 0.7)
	k.box(Vector3(w * 0.7, 0.35, 0.22), Vector3(0, 14.4, z), BEAM)
	_panes(k, w * 0.8, 10.8, z, 3, Vector2(1.2, 1.5))
	_panes(k, 3.0, 13.4, z, 1, Vector2(1.2, 1.3))
	k.box(Vector3(w * 0.82, 0.25, 1.4), Vector3(0, 7.3, z + 0.7), BEAM)  # sacada florida
	for i in 13:
		k.box(Vector3(0.1, 0.9, 0.1), Vector3(lerpf(-w * 0.4, w * 0.4, i / 12.0), 7.85, z + 1.33), BEAM)
	k.box(Vector3(w * 0.82, 0.12, 0.16), Vector3(0, 8.34, z + 1.33), BEAM)
	_door(k, -1.5, l / 2 - 0.5, SHUTTERS[2].darkened(0.15), WARM_STONE.lightened(0.05))
	k.box(Vector3(0.9, 4.0, 0.9), Vector3(w * 0.3, 17.0, -l * 0.2), WARM_STONE.darkened(0.15))


func _portao(k: MeshKit, at: Transform3D, w: float, l: float) -> void:
	const PASS := 4.6
	const TALL := 13.5
	var side := (w - PASS) / 2
	for s: float in [-1.0, 1.0]:
		_mass(k, at, Vector3(side, TALL + 3.0, l), Vector3(s * (PASS + side) / 2, TALL / 2 - 1.5, 0), PALE)
	OldTown.arch(k, PASS, l, 3.8, TALL, PALE)
	_solid(at, Vector3(PASS, TALL - 6.0, l), Vector3(0, (TALL + 6.0) / 2, 0))
	k.box(Vector3(w + 0.6, 0.5, l + 0.6), Vector3(0, TALL, 0), PALE.lightened(0.1))
	Castle.crown(k, Vector3(0, TALL + 0.2, 0), w + 0.6, l + 0.6, PALE)
	k.box(Vector3(2.2, 4.4, 0.08), Vector3(0, 9.2, l / 2 + 0.08), RED)
	k.box(Vector3(0.8, 1.4, 0.1), Vector3(0, 9.4, l / 2 + 0.12), Color(0.8, 0.62, 0.2, 0.1))


## Barracas soltas do mercado, no local do predio.
const STALLS := [Vector3(-7, 0, -8.6), Vector3(-1, 0, -8.4), Vector3(5, 0, -8.6), Vector3(20.6, 0, -3)]


func _mercado(k: MeshKit, at: Transform3D, w: float, l: float) -> void:
	for i in 7:
		for z: float in [-l / 2 + 0.8, 0.0, l / 2 - 0.8]:
			var p := Vector3(lerpf(-w / 2 + 0.8, w / 2 - 0.8, i / 6.0), 0, z)
			_mass(k, at, Vector3(1.0, 1.2, 1.0), p + Vector3.UP * 0.6, PALE.darkened(0.08))
			k.box(Vector3(0.5, 3.4, 0.5), p + Vector3.UP * 2.8, BEAM)
	for z: float in [-l / 2 + 0.8, l / 2 - 0.8]:
		k.box(Vector3(w, 0.5, 0.5), Vector3(0, 4.4, z), BEAM)
	_hip(k, w, l, 6.0, Vector3(0, 4.8, 0), TILE_A, 1.3)
	for i in 6:
		var x := lerpf(-w / 2 + 3.6, w / 2 - 3.6, i / 5.0)
		_mass(k, at, Vector3(4.0, 1.0, 1.6), Vector3(x, 0.5, l / 2 - 2.4), BEAM.lightened(0.15))
		var tone: Color = [Color(0.86, 0.8, 0.66, 0.1), RED][i % 2]
		k.box(Vector3(4.4, 0.1, 2.0), Vector3(x, 3.5, l / 2 - 1.0), tone)
	for e: Vector3 in STALLS:  # barracas, fora da rua e em cima do chao
		var w_at: Vector3 = at * e
		var p := Vector3(e.x, maxf(0.0, ground(w_at.x, w_at.z) - at.origin.y), e.z)
		k.box(Vector3(3.6, 1.0, 1.6), p + Vector3.UP * 0.8, BEAM.lightened(0.15))
		# toldo de lona em listras, caindo para a frente, com a barra em pontas
		var dye := Color(0.46, 0.12, 0.09, 1.0) if int(e.x) % 2 else Color(0.22, 0.3, 0.16, 1.0)
		for j in 7:
			var u := -2.1 + j * 0.6
			var col: Color = dye if j % 2 == 0 else Color(0.74, 0.68, 0.53, 1.0)
			var back := p + Vector3(u, 3.62, -1.45)
			var front := p + Vector3(u, 3.18, 1.55)
			var right := Vector3(0.6, 0, 0)
			k.quad(back, back + right, front + right, front, Vector3.UP, col)
			k.quad(back, back + right, front + right, front, Vector3.DOWN, col.darkened(0.25))
			for side: float in [1.0, -1.0]:
				k.tri(front, front + right, front + Vector3(0.3, -0.3, 0), Vector3.BACK * side, col)
		for s: float in [-1.8, 1.8]:
			k.box(Vector3(0.12, 4.4, 0.12), p + Vector3(s, 1.2, 1.2), BEAM)


func _armazem(k: MeshKit, at: Transform3D, w: float, l: float) -> void:
	_mass(k, at, Vector3(w, 7.4, l), Vector3(0, 1.3, 0), PALE)
	_mass(k, at, Vector3(w + 0.8, 5.0, l + 0.8), Vector3(0, 7.5, 0), BEAM.lightened(0.16))
	k.gable(w + 0.8, l + 0.8, 5.0, Vector3(0, 10.0, 0), TILE_A, BEAM.lightened(0.12), 1.0)
	for s: float in [-2.8, 2.8]:
		_gate_door(k, s, l / 2, s > 0.0)
	var up := l / 2 + 0.42
	for x: float in [-3.6, 0.0, 3.6]:
		k.box(Vector3(1.5, 1.8, 0.12), Vector3(x, 7.8, up), DARK)
		for s: float in [-1.0, 1.0]:
			k.box(Vector3(0.14, 2.0, 0.18), Vector3(x + s * 0.8, 7.8, up + 0.05), BEAM)
			if x != 0.0:
				k.box(Vector3(0.72, 1.76, 0.08), Vector3(x + s * 0.37, 7.8, up + 0.09), SHUTTERS[1])
			else:  # postigo de carga aberto
				k.box(Vector3(0.72, 1.76, 0.08), Vector3(x + s * 1.02, 7.8, up + 0.4), SHUTTERS[1], s * 1.1)
		for y: float in [6.82, 8.78]:
			k.box(Vector3(1.76, 0.16, 0.2), Vector3(x, y, up + 0.05), BEAM)
	for i in 6:  # vigas do andar de cima
		var x := lerpf(-w / 2 - 0.25, w / 2 + 0.25, i / 5.0)
		k.box(Vector3(0.22, 4.9, 0.1), Vector3(x, 7.5, up + 0.03), BEAM)
	for y: float in [5.15, 9.9]:
		k.box(Vector3(w + 0.9, 0.26, 0.16), Vector3(0, y, up + 0.04), BEAM)
	# guindaste para o lado do rio
	k.box(Vector3(9.5, 0.6, 0.6), Vector3(w / 2 + 3.6, 11.0, 2.0), BEAM)
	k.box(Vector3(6.0, 0.4, 0.4), Vector3(w / 2 + 2.6, 8.9, 2.0), BEAM, 0.0, 0.75)
	k.box(Vector3(0.1, 5.4, 0.1), Vector3(w / 2 + 7.8, 8.2, 2.0), BEAM)
	k.cone(0.5, 1.0, 1.6, Vector3(w / 2 + 7.8, 3.8, 2.0), HAY, 8)


## Portao de carroca: duas folhas de tabuas com ferragens (uma aberta).
func _gate_door(k: MeshKit, x: float, z: float, ajar: bool) -> void:
	k.box(Vector3(3.4, 3.4, 0.14), Vector3(x, 1.7, z), DARK)
	var keep := k.xf
	for s: float in [-1.0, 1.0]:
		var open := 1.15 if ajar and s > 0.0 else 0.0
		k.xf = keep * Transform3D(Basis(Vector3.UP, s * open), Vector3(x + s * 1.7, 0, z + 0.12))
		k.box(Vector3(1.68, 3.36, 0.12), Vector3(-s * 0.85, 1.68, 0), SHUTTERS[1])
		for i in 3:
			k.box(Vector3(0.04, 3.36, 0.02), Vector3(-s * (0.42 + i * 0.42), 1.68, 0.07), SHUTTERS[3])
		for y: float in [0.5, 2.8]:
			k.box(Vector3(1.6, 0.14, 0.04), Vector3(-s * 0.82, y, 0.08), IRON_DARK)
	k.xf = keep
	k.box(Vector3(3.9, 0.35, 0.35), Vector3(x, 3.55, z + 0.05), BEAM)
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.28, 3.5, 0.3), Vector3(x + s * 1.82, 1.75, z + 0.04), WARM_STONE.darkened(0.1))


## Trave de pedra de `a` ate `b` num plano de fachada.
func _stroke(k: MeshKit, a: Vector2, b: Vector2, z: float, thick: float, deep: float, col: Color) -> void:
	k.box(Vector3(a.distance_to(b) + thick * 0.35, thick, deep), Vector3((a.x + b.x) / 2.0, (a.y + b.y) / 2.0, z), col, 0.0, (b - a).angle())


## Contorno de um arco: redondo (`point` = 0) ou ogival (1), da esquerda para a direita.
func _curve(x: float, y: float, half: float, point: float) -> PackedVector2Array:
	var out := PackedVector2Array()
	for i in 13:
		var t := i / 12.0
		if point == 0.0:
			out.append(Vector2(x - cos(PI * t) * half, y + sin(PI * t) * half))
		else:
			var left := t <= 0.5
			var a := lerpf(PI, PI * 2.0 / 3.0, t * 2.0) if left else lerpf(PI / 3.0, 0.0, t * 2.0 - 1.0)
			var cx := x + (half if left else -half)
			out.append(Vector2(cx + cos(a) * half * 2.0, y + sin(a) * half * 2.0))
	return out


## Aduelas de um arco, alternando dois tons.
func _arch_stones(k: MeshKit, x: float, y: float, z: float, half: float, point: float, thick: float, deep: float, col: Color) -> void:
	var c := _curve(x, y, half + thick / 2.0, point)
	for i in c.size() - 1:
		_stroke(k, c[i], c[i + 1], z, thick, deep, col.darkened(0.09 * (i % 2)))


## Vao em arco (vidro, madeira ou escuro) de `base` ate o arranque `y`.
func _arch_fill(k: MeshKit, x: float, base: float, y: float, z: float, half: float, point: float, col: Color) -> void:
	var c := _curve(x, y, half, point)
	var mid := Vector3(x, y, z)
	for i in c.size() - 1:
		k.tri(mid, Vector3(c[i].x, c[i].y, z), Vector3(c[i + 1].x, c[i + 1].y, z), Vector3.BACK, col)
	k.quad(Vector3(x - half, base, z), Vector3(x + half, base, z), Vector3(x + half, y, z), Vector3(x - half, y, z), Vector3.BACK, col)


## Janela em arco com moldura, peitoril e caixilho de chumbo.
func _window_arch(k: MeshKit, x: float, base: float, z: float, w: float, h: float, glass: Color, stone: Color, point := 1.0) -> void:
	var half := w / 2.0
	var y := base + h - half * (1.7 if point > 0.0 else 1.0)
	_arch_fill(k, x, base, y, z + 0.05, half, point, glass)
	_arch_stones(k, x, y, z + 0.08, half, point, 0.22, 0.24, stone)
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.22, y - base, 0.24), Vector3(x + s * (half + 0.11), (base + y) / 2.0, z + 0.08), stone)
	k.box(Vector3(w + 0.66, 0.18, 0.36), Vector3(x, base - 0.09, z + 0.12), stone.darkened(0.08))
	k.box(Vector3(0.06, y - base + half * 0.8, 0.04), Vector3(x, (base + y + half * 0.8) / 2.0, z + 0.09), IRON_DARK)
	for i in int((y - base) / 0.55):
		k.box(Vector3(w, 0.045, 0.04), Vector3(x, base + 0.55 * (i + 1), z + 0.09), IRON_DARK)


## Rosacea: vitral redondo com raios de pedra.
func _rose(k: MeshKit, x: float, y: float, z: float, r: float, stone: Color) -> void:
	const GLASS := [Color(0.42, 0.08, 0.07, 1.0), Color(0.62, 0.38, 0.08, 1.0), Color(0.09, 0.24, 0.14, 1.0)]
	var mid := Vector3(x, y, z + 0.05)
	for i in 24:
		var a := TAU * i / 24.0
		var b := TAU * (i + 1) / 24.0
		k.tri(mid, mid + Vector3(cos(a), sin(a), 0) * r, mid + Vector3(cos(b), sin(b), 0) * r, Vector3.BACK, GLASS[(i / 2) % 3])
		_stroke(k, Vector2(x, y) + Vector2(cos(a), sin(a)) * (r + 0.12), Vector2(x, y) + Vector2(cos(b), sin(b)) * (r + 0.12), z + 0.1, 0.26, 0.28, stone.darkened(0.08 * (i % 2)))
		_stroke(k, Vector2(x, y) + Vector2(cos(a), sin(a)) * r * 0.36, Vector2(x, y) + Vector2(cos(b), sin(b)) * r * 0.36, z + 0.11, 0.09, 0.08, stone)
	for i in 12:
		var a := TAU * i / 12.0
		_stroke(k, Vector2(x, y) + Vector2(cos(a), sin(a)) * r * 0.36, Vector2(x, y) + Vector2(cos(a), sin(a)) * r, z + 0.1, 0.09, 0.1, stone)


## Cunhais: pedras alternadas subindo numa quina.
func _quoins(k: MeshKit, x: float, z: float, y0: float, y1: float, col: Color) -> void:
	for i in int((y1 - y0) / 0.5):
		var long := 0.75 if i % 2 == 0 else 0.45
		var short := 1.2 - long
		k.box(Vector3(long, 0.44, short), Vector3(x - signf(x) * (long / 2.0 - 0.06), y0 + 0.25 + i * 0.5, z - signf(z) * (short / 2.0 - 0.06)), col.darkened(0.05 * (i % 2)))


func _prefeitura(k: MeshKit, at: Transform3D, w: float, l: float) -> void:
	const ARC := 4.6
	_mass(k, at, Vector3(w, 14.0, l - 3.4), Vector3(0, 4.0, -1.7), PALE)
	_mass(k, at, Vector3(w, 6.2, 3.4), Vector3(0, 7.9, l / 2 - 1.7), PALE.lightened(0.05))
	for i in 5:  # arcada
		_mass(k, at, Vector3(0.9, ARC, 0.9), Vector3(lerpf(-w / 2 + 0.45, w / 2 - 0.45, i / 4.0), ARC / 2, l / 2 - 0.45), PALE.lightened(0.05))
	for i in 4:
		k.xf = at * Transform3D(Basis.IDENTITY, Vector3(lerpf(-w / 2 + 0.45, w / 2 - 0.45, (i + 0.5) / 4.0), 0, l / 2 - 0.45))
		OldTown.arch(k, (w - 0.9) / 4.0 - 0.9, 0.9, 2.7, 4.9, PALE.lightened(0.05))
	k.xf = at
	_panes(k, w * 0.9, 7.8, l / 2, 6, Vector2(1.2, 2.4))
	for e: Array in [[5.75, 0.3, 0.4], [6.02, 0.14, 0.62], [10.55, 0.3, 0.5]]:  # cimalhas
		k.box(Vector3(w + 0.3, e[1], e[2]), Vector3(0, e[0], l / 2 + 0.05), WARM_STONE)
	for i in 6:  # sobrearco de cada janela
		var x := ((i + 0.5) / 6.0 - 0.5) * w * 0.9
		_arch_stones(k, x, 9.05, l / 2 + 0.06, 0.66, 0.0, 0.2, 0.22, WARM_STONE)
		_arch_fill(k, x, 9.0, 9.05, l / 2 + 0.04, 0.66, 0.0, WARM_STONE.darkened(0.25))
	for x: float in [-w / 2, w / 2]:
		_quoins(k, x, l / 2, 6.2, 10.4, WARM_STONE)
	# portao atras da arcada, com duas janelas gradeadas
	_gate_door(k, 0.0, l / 2 - 3.34, false)
	for x: float in [-6.6, 6.6]:
		_window_arch(k, x, 1.3, l / 2 - 3.42, 1.1, 2.0, DARK, WARM_STONE, 0.0)
	_hip(k, w, l, 3.6, Vector3(0, 11.1, 0), TILE_A, 0.8)
	# torre do relogio
	var t := Vector3(w / 2 + 3.6, 0, 1.0)
	const TALL := 25.0
	_mass(k, at, Vector3(7.2, TALL + 4.0, 7.2), t + Vector3.UP * (TALL / 2 - 2.0), PALE.lightened(0.03))
	k.box(Vector3(8.0, 0.8, 8.0), t + Vector3.UP * TALL, PALE.lightened(0.1))
	Castle.crown(k, t + Vector3.UP * (TALL + 0.4), 8.0, 8.0, PALE)
	var dial := Vector2(t.x, TALL - 5.0)
	k.xf = at * Transform3D(Basis(Vector3.RIGHT, PI / 2), Vector3(t.x, TALL - 5.0, t.z + 3.55))
	k.cone(2.05, 2.05, 0.2, Vector3.ZERO, Color(0.8, 0.72, 0.55, 1.0), 24)
	k.xf = at
	for i in 24:
		var a := TAU * i / 24.0
		var b := TAU * (i + 1) / 24.0
		_stroke(k, dial + Vector2(cos(a), sin(a)) * 2.2, dial + Vector2(cos(b), sin(b)) * 2.2, t.z + 3.75, 0.34, 0.34, WARM_STONE.darkened(0.1 * (i % 2)))
		if i % 2 == 0:  # marcas das horas
			_stroke(k, dial + Vector2(cos(a), sin(a)) * 1.55, dial + Vector2(cos(a), sin(a)) * 1.9, t.z + 3.79, 0.16 if i % 6 == 0 else 0.09, 0.04, IRON_DARK)
	for r: Array in [[0.5, 1.1], [-1.0, 1.6]]:
		_stroke(k, dial, dial + Vector2(sin(-r[0]), cos(r[0])) * r[1], t.z + 3.85, 0.16, 0.06, IRON_DARK)
	k.box(Vector3(0.3, 0.3, 0.12), Vector3(t.x, TALL - 5.0, t.z + 3.86), Color(0.62, 0.45, 0.16, 1.0), 0.0, PI / 4)
	for y: float in [5.4, 11.4]:
		_window_arch(k, t.x, y, t.z + 3.56, 0.8, 1.9, DARK, WARM_STONE, 0.0)
	_quoins(k, t.x + 3.6, t.z + 3.6, 0.0, TALL - 0.5, WARM_STONE)
	k.box(Vector3(7.6, 0.3, 7.6), t + Vector3.UP * 16.2, WARM_STONE)
	_flag(k, t + Vector3.UP * (TALL + 0.6))


func _sobrado(k: MeshKit, at: Transform3D, w: float, l: float) -> void:
	# o terreo e a alfaiataria: paredes em volta do salao, tudo macico em cima
	const T := TailorShop.T
	const LOW := TailorShop.H + 0.12
	_mass(k, at, Vector3(w, 10.0 - LOW, l), Vector3(0, (10.0 + LOW) / 2.0, 0), PALE)
	_mass(k, at, Vector3(w, 3.0, l), Vector3(0, -1.5, 0), PALE)
	_mass(k, at, Vector3(w, LOW, T), Vector3(0, LOW / 2, -l / 2 + T / 2), PALE)
	for s: float in [-1.0, 1.0]:
		_mass(k, at, Vector3(T, LOW, l - T * 2), Vector3(s * (w / 2 - T / 2), LOW / 2, 0), PALE)
		var side := w / 2 - TailorShop.DOOR / 2
		_mass(k, at, Vector3(side, LOW, T), Vector3(s * (w / 2 - side / 2), LOW / 2, l / 2 - T / 2), PALE)
	_mass(k, at, Vector3(TailorShop.DOOR, LOW - TailorShop.DOOR_H, T), Vector3(0, (LOW + TailorShop.DOOR_H) / 2, l / 2 - T / 2), PALE)
	var shop := TailorShop.new()
	shop.transform = at * Transform3D(Basis.IDENTITY, Vector3(0, 0.12, 0))
	add_child(shop)
	keepers.append(shop)
	var o := shop.transform
	rooms["alfaiataria"] = {"at": o, "inv": o.affine_inverse(), "half": Vector2(w / 2, l / 2), "h": TailorShop.H, "stone": false, "door": o * Vector3(0, 0, l / 2)}
	k.gable(w, l, 3.4, Vector3(0, 10.0, 0), TILE_A, PALE)
	_mass(k, at, Vector3(6.0, 9.0, 7.0), Vector3(-w / 2 - 2.6, 1.5, 0.8), PALE.darkened(0.05))
	k.gable(6.0, 7.0, 2.0, Vector3(-w / 2 - 2.6, 6.0, 0.8), TILE_B, PALE)
	k.box(Vector3(w * 0.8, 0.3, 1.8), Vector3(0.6, 5.8, l / 2 + 0.9), BEAM)
	for i in 15:  # balaustres
		k.box(Vector3(0.1, 0.92, 0.1), Vector3(lerpf(-w * 0.4, w * 0.4, i / 14.0) + 0.6, 6.4, l / 2 + 1.72), BEAM)
	k.box(Vector3(w * 0.8 + 0.1, 0.12, 0.18), Vector3(0.6, 6.9, l / 2 + 1.72), BEAM)
	for x: float in [-3.6, 4.6]:  # maos francesas
		k.box(Vector3(0.18, 0.18, 2.0), Vector3(x, 5.55, l / 2 + 0.8), BEAM)
		_stroke(k, Vector2(x, 4.7), Vector2(x, 5.6), l / 2 + 0.1, 0.18, 0.2, BEAM)
	_panes(k, w * 0.8, 7.6, l / 2, 3)
	for i in 3:  # postigos abertos
		var x := ((i + 0.5) / 3.0 - 0.5) * w * 0.8
		for e: float in [-1.0, 1.0]:
			k.box(Vector3(0.42, 1.2, 0.07), Vector3(x + e * 0.72, 7.6, l / 2 + 0.11), SHUTTERS[1])
	for y: float in [6.1, 9.75]:
		k.box(Vector3(w + 0.1, 0.24, 0.12), Vector3(0, y, l / 2 + 0.04), BEAM)
	for x: float in [-5.4, -1.45, 1.45, 5.4]:
		k.box(Vector3(0.2, 3.7, 0.1), Vector3(x, 7.9, l / 2 + 0.03), BEAM)
	for x: float in [-3.3, 3.3]:
		_window_arch(k, x, 1.2, l / 2, 1.1, 1.9, DARK, WARM_STONE, 0.0)
	for x: float in [-w / 2 - 3.9, -w / 2 - 1.6]:
		_window_arch(k, x, 2.2, 4.3, 0.8, 1.5, DARK, WARM_STONE, 0.0)
	_quoins(k, w / 2, l / 2, 0.0, 9.8, WARM_STONE)


func _estabulo(k: MeshKit, at: Transform3D, w: float, l: float) -> void:
	k.xf = at * Transform3D(Basis(Vector3.UP, PI / 2), Vector3.ZERO)
	k.gable(l, w, 3.4, Vector3(0, 4.6, 0), TILE_A, BEAM, 1.1)
	k.xf = at
	_mass(k, at, Vector3(w, 4.6, 0.4), Vector3(0, 2.3, -l / 2 + 0.2), BEAM.lightened(0.1))
	for i in 4:
		var x := lerpf(-w / 2 + 0.3, w / 2 - 0.3, i / 3.0)
		_mass(k, at, Vector3(0.5, 4.6, 0.5), Vector3(x, 2.3, l / 2 - 0.3), BEAM)
		# baias so no fundo: na frente fica o corredor por onde os cavalos saem para o patio
		_mass(k, at, Vector3(0.3, 1.6, l / 2 - 0.2), Vector3(x, 0.8, -l / 4 + 0.4), BEAM)
	k.box(Vector3(w, 0.2, 0.2), Vector3(0, 1.3, l / 2 - 0.3), BEAM)
	_solid(at, Vector3(w, 1.4, 0.2), Vector3(0, 0.7, l / 2 - 0.3))


func _arena(k: MeshKit, at: Transform3D, w: float, _l: float) -> void:
	var r := w / 2
	for i in 28:  # muro redondo, aberto do lado da rua
		var a := TAU * (i + 0.5) / 28.0
		if absf(angle_difference(a, 1.75)) < 0.24:
			continue
		var p := Vector3(sin(a) * r, 0, cos(a) * r)
		var size := Vector3(TAU * r / 28.0 + 0.2, 4.4, 0.9)
		k.box(size, p - Vector3.UP * 0.6, PALE.darkened(0.06), a)
		_solid(at, size, p - Vector3.UP * 0.6, a)
	for s in 3:  # arquibancada no fundo
		for i in 11:
			var a := PI + (i - 5) * 0.2
			var rr := r - 1.6 - s * 1.3
			var size := Vector3(rr * 0.21, 1.8 - s * 0.6, 1.35)
			var p := Vector3(sin(a) * rr, size.y / 2, cos(a) * rr)
			k.box(size, p, PALE.lightened(0.04 + s * 0.04), a)
			_solid(at, size, p, a)
	for s: float in [-0.27, 0.27]:  # pilares da entrada
		var a := 1.75 + s
		var p := Vector3(sin(a) * r, 0, cos(a) * r)
		k.box(Vector3(1.3, 6.4, 1.3), p + Vector3.UP * 2.6, PALE.darkened(0.12), a)
		k.box(Vector3(1.55, 0.35, 1.55), p + Vector3.UP * 5.9, PALE, a)
		k.cone(0.8, 0.0, 1.0, p + Vector3.UP * 6.05, PALE.darkened(0.2), 4)
		_solid(at, Vector3(1.3, 6.4, 1.3), p + Vector3.UP * 2.6, a)
	var gate := Vector3(sin(1.75), 0, cos(1.75)) * r * cos(0.27)
	k.box(Vector3(2.0 * r * sin(0.27) + 0.6, 0.45, 0.5), gate + Vector3.UP * 5.3, BEAM, 1.75)
	for i in 3:  # alvos
		var foot := Vector3(-4.0 + i * 3.4, 0, -r + 1.6)
		for e: float in [-0.75, 0.75]:
			k.box(Vector3(0.14, 4.0, 0.14), foot + Vector3(e * 0.55, 1.9, 0.1), BEAM, 0.0, e * 0.2)
		k.box(Vector3(0.14, 0.14, 1.4), foot + Vector3(0, 2.3, -0.5), BEAM)
		k.xf = at * Transform3D(Basis(Vector3.RIGHT, PI / 2 - 0.2), Vector3(-4.0 + i * 3.4, 3.4, -r + 1.6))
		k.cone(1.1, 1.1, 0.25, Vector3.ZERO, HAY.lightened(0.25), 14)
		k.cone(0.72, 0.72, 0.27, Vector3.ZERO, BEAM.lightened(0.2), 12)
		k.cone(0.4, 0.4, 0.3, Vector3.ZERO, RED, 10)
		k.xf = at
	# muralha em volta, do lado do mato, subindo ate o torreao
	var wall := [Vector3(-19.5, 1.5, 6), Vector3(-19.0, 4.0, -10), Vector3(-11.0, 7.0, -18.5), Vector3(4.5, 9.5, -20.5)]
	for i in 3:
		_muralha(k, at, wall[i], wall[i + 1])
	_muralha(k, at, Vector3(11.5, 9.0, -17.5), Vector3(16.0, 4.0, -9.0))
	_flag(k, wall[0] + Vector3(0, 3.0, 0))
	_flag(k, Vector3(16.0, 7.0, -9.0))


func _muralha(k: MeshKit, at: Transform3D, a: Vector3, b: Vector3) -> void:
	var n := maxi(2, roundi(a.distance_to(b) / 2.2))
	var yaw := atan2(b.x - a.x, b.z - a.z)
	for i in n:
		var p := a.lerp(b, (i + 0.5) / n)
		var l := Vector2(b.x - a.x, b.z - a.z).length() / n + 0.05
		var size := Vector3(1.6, 11.0, l)
		k.box(size, p - Vector3.UP * 2.5, PALE.darkened(0.05), yaw)
		k.box(Vector3(0.6, 0.9, l * 0.55), p + Vector3.UP * 3.4, PALE, yaw)
		_solid(at, size, p - Vector3.UP * 2.5, yaw)


func _torreao(k: MeshKit, at: Transform3D, _w: float, _l: float) -> void:
	const TALL := 18.0
	k.cone(5.0, 4.5, TALL + 5.0, Vector3(0, -5, 0), PALE.darkened(0.02), 18)
	k.cone(4.5, 5.3, 1.2, Vector3(0, TALL, 0), PALE.lightened(0.06), 18)
	k.cone(5.3, 5.3, 1.0, Vector3(0, TALL + 1.2, 0), PALE, 18)
	_merlons(k, 5.3, TALL + 2.2, PALE, 12)
	_solid_round(at * Vector3(0, -5, 0), 4.9, TALL + 7.0)
	_door(k, 0.0, 4.86, SHUTTERS[3], WARM_STONE)
	for y: float in [7.0, 12.5]:
		_window_arch(k, 0.0, y - 0.9, 4.7 - (y - 7.0) * 0.02, 0.5, 1.8, DARK, WARM_STONE, 0.0)
	var keep := k.xf
	for i in 8:  # seteiras em volta
		var a := TAU * (i + 0.5) / 8.0
		k.xf = keep * Transform3D(Basis(Vector3.UP, a), Vector3.ZERO)
		var y := 4.0 + (i % 3) * 4.2
		var z := 4.99 - (y + 5.0) * 0.022
		k.box(Vector3(0.18, 1.3, 0.12), Vector3(0, y, z), DARK)
		for e: float in [-0.8, 0.8]:
			k.box(Vector3(0.55, 0.18, 0.2), Vector3(0, y + e, z), WARM_STONE)
	for i in 24:  # cachorros de pedra segurando o coroamento
		k.xf = keep * Transform3D(Basis(Vector3.UP, TAU * i / 24.0), Vector3.ZERO)
		k.box(Vector3(0.34, 0.34, 0.85), Vector3(0, TALL + 0.85, 4.8), WARM_STONE.darkened(0.1))
		k.box(Vector3(0.34, 0.34, 0.45), Vector3(0, TALL + 0.5, 4.6), WARM_STONE.darkened(0.2))
	for i in 28:  # cordao no meio da torre
		k.xf = keep * Transform3D(Basis(Vector3.UP, TAU * i / 28.0), Vector3.ZERO)
		k.box(Vector3(1.1, 0.3, 0.24), Vector3(0, 9.6, 4.75), WARM_STONE.darkened(0.12))
	k.xf = keep
	_flag(k, Vector3(0, TALL + 2.2, 0))
	# entrada no alto, com patamar e escada de madeira
	k.box(Vector3(3.0, 0.2, 1.7), Vector3(-0.2, -0.1, 5.7), BEAM.lightened(0.15))
	for i in 12:
		k.box(Vector3(0.42, 0.12, 1.3), Vector3(-1.9 - i * 0.36, -0.2 - i * 0.3, 5.9), BEAM.lightened(0.15))
	_stroke(k, Vector2(-1.8, 0.0), Vector2(-6.0, -3.5), 6.55, 0.1, 0.1, BEAM)
	for x: float in [-1.6, 1.2]:
		k.box(Vector3(0.22, 5.0, 0.22), Vector3(x, -2.6, 6.45), BEAM)
		k.box(Vector3(0.1, 1.0, 0.1), Vector3(x, 0.5, 6.45), BEAM)
	k.box(Vector3(2.9, 0.1, 0.1), Vector3(-0.2, 1.0, 6.45), BEAM)


# ------------------------------------------------------------------ abadia

func _abadia(k: MeshKit, at: Transform3D, w: float, l: float) -> void:
	const H := 15.0
	_mass(k, at, Vector3(w, H + 6.0, l), Vector3(0, H / 2 - 3.0, 0), PALE.lightened(0.08))
	_hip(k, w, l, 7.0, Vector3(0, H, 0), TILE_B, 0.8)
	for i in 8:  # contrafortes altos
		var x := lerpf(-w / 2 + 0.7, w / 2 - 0.7, i / 7.0)
		k.box(Vector3(1.0, H + 3.0, 1.5), Vector3(x, H / 2 - 2.6, l / 2 + 0.6), PALE.lightened(0.02))
		# pinaculo no alto do contraforte
		k.box(Vector3(0.62, 1.1, 0.62), Vector3(x, H - 0.55, l / 2 + 0.9), WARM_STONE)
		k.cone(0.55, 0.0, 1.5, Vector3(x, H, l / 2 + 0.9), WARM_STONE.darkened(0.12), 4)
		k.box(Vector3(1.16, 0.22, 1.7), Vector3(x, 6.4, l / 2 + 0.62), WARM_STONE)
		if i < 7:
			var mid := x + (w - 1.4) / 14.0
			if i == 3:
				_portal(k, mid, l / 2)
				_rose(k, mid, 10.8, l / 2, 1.05, WARM_STONE)
			else:
				var glass: Color = [Color(0.3, 0.07, 0.07, 1.0), Color(0.09, 0.19, 0.12, 1.0), Color(0.46, 0.28, 0.07, 1.0)][i % 3]
				_window_arch(k, mid, 8.6, l / 2, 1.1, 4.2, glass, WARM_STONE)
				_window_arch(k, mid, 3.4, l / 2, 0.8, 2.0, DARK, WARM_STONE)
	for x: float in [-4.0, 4.0]:  # cruzes de pedra na cumeeira
		k.box(Vector3(0.24, 1.7, 0.24), Vector3(x, H + 7.8, 0), WARM_STONE)
		k.box(Vector3(0.24, 0.24, 1.0), Vector3(x, H + 8.2, 0), WARM_STONE)
	# fundo da igreja: rosacea grande, janelas e porta lateral
	k.xf = at * Transform3D(Basis(Vector3.UP, PI / 2), Vector3(w / 2, 0, 0))
	_rose(k, 0.0, 10.4, 0.0, 2.2, WARM_STONE)
	for x: float in [-5.4, 5.4]:
		_window_arch(k, x, 6.6, 0.0, 1.2, 4.4, Color(0.09, 0.19, 0.12, 1.0), WARM_STONE)
	_window_arch(k, 0.0, 0.0, 0.0, 1.7, 3.4, SHUTTERS[3], WARM_STONE)
	k.xf = at
	# corpo baixo e torreao redondo que ligam a igreja ao claustro
	_mass(k, at, Vector3(8.0, 14.0, 13.0), Vector3(-w / 2 - 3.6, 3.0, 0.5), PALE.lightened(0.04))
	k.xf = at * Transform3D(Basis(Vector3.UP, PI / 2), Vector3(-w / 2 - 3.6, 10.0, 0.5))
	k.gable(13.0, 8.0, 3.0, Vector3.ZERO, TILE_A, PALE)
	k.xf = at
	_panes(k, 6.0, 6.0, l / 2 - 1.4, 3, Vector2(0.9, 2.0))
	var t := Vector3(-w / 2 - 6.4, -4, l / 2 - 0.4)
	k.cone(2.6, 2.4, 19.0, t, PALE.lightened(0.06), 14)
	k.cone(3.1, 0.0, 5.6, t + Vector3.UP * 19.0, TILE_B, 14)
	_solid_round(at * t, 2.5, 19.0)
	for y: float in [7.2, 12.2]:
		_window_arch(k, t.x, t.y + y + 4.0, t.z + 2.44, 0.6, 1.7, DARK, WARM_STONE)


## Portal de igreja: porta de duas folhas dentro de tres arcos, um dentro do outro.
func _portal(k: MeshKit, x: float, z: float) -> void:
	_arch_fill(k, x, 0.0, 2.6, z + 0.06, 1.0, 1.0, SHUTTERS[3])
	k.box(Vector3(0.08, 4.2, 0.03), Vector3(x, 2.1, z + 0.09), IRON_DARK)
	for y: float in [0.5, 1.5, 2.5]:
		k.box(Vector3(1.9, 0.1, 0.03), Vector3(x, y, z + 0.09), IRON_DARK)
	for i in 3:
		var half := 1.0 + i * 0.24
		var out := z + 0.1 + i * 0.22
		_arch_stones(k, x, 2.6, out, half, 1.0, 0.24, 0.24, WARM_STONE.darkened(0.14 - i * 0.07))
		for s: float in [-1.0, 1.0]:
			k.box(Vector3(0.24, 2.6, 0.24), Vector3(x + s * (half + 0.12), 1.3, out), WARM_STONE.darkened(0.14 - i * 0.07))
	for i in 3:  # degraus
		k.box(Vector3(3.6 - i * 0.4, 0.14, 0.5), Vector3(x, -0.3 + i * 0.14, z + 1.5 - i * 0.4), WARM_STONE.darkened(0.2))


func _claustro(k: MeshKit, at: Transform3D, w: float, l: float) -> void:
	const ARM := 5.0
	const H := 6.4
	var col := PALE.lightened(0.06)
	# quatro alas em volta do jardim; a da frente tem arcada para a vila
	for a: Array in [[Vector3(0, 0, -l / 2 + ARM / 2), w, 0.0, H + 2.0], [Vector3(-w / 2 + ARM / 2, 0, 0), l - ARM * 2, PI / 2, H + 0.6], [Vector3(0, 0, l / 2 - ARM / 2), w - 5.0, 0.0, H - 0.6]]:
		var f := at * Transform3D(Basis(Vector3.UP, a[2]), a[0])
		k.xf = f
		var len: float = a[1]
		var hh: float = a[3]
		var front: bool = a[0].z > 0.0
		var thick := 0.6 if front else ARM - 1.8
		var mid := Vector3(0, hh / 2 - 2.0, -ARM / 2 + 0.4 if front else -0.9)
		k.box(Vector3(len, hh + 4.0, thick), mid, col)
		# 8 cm mais magra que a parede: na vala dos fundos so cabe uma pessoa
		_solid(f, Vector3(len, hh + 4.0, thick - 0.16), mid)
		k.box(Vector3(len, hh - 3.9, ARM), Vector3(0, (hh + 3.9) / 2, 0), col)
		_solid(f, Vector3(len, hh - 3.9, ARM), Vector3(0, (hh + 3.9) / 2, 0))
		k.box(Vector3(len, 4.0, ARM), Vector3(0, -2.0, 0), col.darkened(0.08))
		_solid(f, Vector3(len, 4.0, ARM), Vector3(0, -1.98, 0))
		var n := maxi(3, roundi(len / 3.0))
		for i in n:
			k.xf = f * Transform3D(Basis.IDENTITY, Vector3(((i + 0.5) / n - 0.5) * len, 0, ARM / 2 - 0.3))
			OldTown.arch(k, len / n - 0.5, 0.6, 2.4, 4.0, col.lightened(0.05))
		for i in n + 1:
			k.xf = f
			_mass(k, f, Vector3(0.5, 4.0, 0.6), Vector3((float(i) / n - 0.5) * (len - 0.5), 2.0, ARM / 2 - 0.3), col.lightened(0.05))
		k.xf = f * Transform3D(Basis(Vector3.UP, PI / 2), Vector3(0, hh, 0))
		k.gable(ARM, len, 1.8, Vector3.ZERO, TILE_A, col, 0.5)
	k.xf = at
	# muro de arrimo com arcos cegos, embaixo da ala da frente
	for i in 9:
		var x := lerpf(-11.5, 11.5, i / 8.0)
		_arch_fill(k, x, -3.6, -1.5, l / 2 + 0.03, 0.95, 0.0, DARK)
		_arch_stones(k, x, -1.5, l / 2 + 0.06, 0.95, 0.0, 0.28, 0.2, WARM_STONE)
		for e: float in [-1.09, 1.09]:
			k.box(Vector3(0.28, 2.1, 0.2), Vector3(x + e, -2.55, l / 2 + 0.06), WARM_STONE)
		if i % 2 == 0:  # grade de ferro
			for e: float in [-0.6, -0.2, 0.2, 0.6]:
				k.box(Vector3(0.07, 2.7, 0.05), Vector3(x + e, -2.25, l / 2 + 0.08), IRON_DARK)
	# jardim
	for sx: float in [-1.0, 1.0]:
		for sz: float in [-1.0, 1.0]:
			# canteiro de terra com borda de pedra
			var mid := Vector3(2.5 + sx * 4.4, 0, -0.4 + sz * 3.2)
			k.box(Vector3(6.2, 0.28, 4.0), mid + Vector3.UP * 0.14, Color(0.25, 0.17, 0.1, 0.1))
			for e: float in [-1.0, 1.0]:
				k.box(Vector3(6.5, 0.42, 0.25), mid + Vector3(0, 0.21, e * 2.1), WARM_STONE)
				k.box(Vector3(0.25, 0.42, 4.0), mid + Vector3(e * 3.12, 0.21, 0), WARM_STONE)
			_solid(at, Vector3(6.5, 0.5, 4.4), mid + Vector3.UP * 0.2)
	k.box(Vector3(15.6, 0.04, 1.9), Vector3(2.5, 0.02, -0.4), Color(0.72, 0.66, 0.52, 0.3))  # caminhos
	k.box(Vector3(1.9, 0.05, 11.0), Vector3(2.5, 0.025, -0.4), Color(0.72, 0.66, 0.52, 0.3))
	# torre dos sinos entre o claustro e a igreja
	var t := Vector3(w / 2 - 1.0, 0, -4.5)
	const TALL := 21.0
	_mass(k, at, Vector3(6.4, TALL - 1.0, 6.4), t + Vector3.UP * (TALL / 2 - 4.5), col)
	for sx: float in [-1.0, 1.0]:
		for sz: float in [-1.0, 1.0]:
			k.box(Vector3(1.2, 4.6, 1.2), t + Vector3(sx * 2.6, TALL - 2.4, sz * 2.6), col)
	k.box(Vector3(0.7, 4.6, 6.0), t + Vector3.UP * (TALL - 2.4), col)
	k.box(Vector3(6.0, 4.6, 0.7), t + Vector3.UP * (TALL - 2.4), col)
	k.box(Vector3(7.0, 0.7, 7.0), t + Vector3.UP * TALL, col.lightened(0.05))
	Castle.crown(k, t + Vector3.UP * (TALL + 0.3), 7.0, 7.0, col)
	k.box(Vector3(6.7, 0.35, 6.7), t + Vector3.UP * (TALL - 4.9), WARM_STONE)
	# sinos de bronze nos quatro vaos, e os arcos por cima deles
	var keep := k.xf
	for i in 4:
		k.xf = keep * Transform3D(Basis(Vector3.UP, i * PI / 2), t)
		for x: float in [-1.15, 1.15]:
			var bronze := Color(0.45, 0.31, 0.13, 1.0)
			k.box(Vector3(1.9, 0.22, 0.22), Vector3(x, TALL - 1.0, 2.7), BEAM)
			k.cone(0.55, 0.36, 0.3, Vector3(x, TALL - 2.6, 2.7), bronze, 10)
			k.cone(0.36, 0.22, 0.75, Vector3(x, TALL - 2.3, 2.7), bronze.darkened(0.08), 10)
			k.cone(0.22, 0.05, 0.3, Vector3(x, TALL - 1.55, 2.7), bronze, 10)
			k.box(Vector3(0.1, 0.45, 0.1), Vector3(x, TALL - 2.75, 2.7), IRON_DARK)
			_arch_stones(k, x, TALL - 1.6, 3.2, 0.88, 0.0, 0.3, 0.3, WARM_STONE)
	k.xf = keep


# ------------------------------------------------------------------ orla e ponte

## Face do muro na boca inundada: a mesma pedra do resto, com o vao no feitio
## exato do tunel. Atras dela so ha o tunel: nada do muro aparece por dentro.
func _gate_face(k: MeshKit, x: float) -> void:
	var col := PALE.darkened(0.16)
	var up := QUAY
	var face := func(x0: float, x1: float, y0: float, y1: float, t0: float, t1: float) -> void:
		k.quad(Vector3(x0, y0, 1.0), Vector3(x1, y1, 1.0), Vector3(x1, t1, 1.0), Vector3(x0, t0, 1.0), Vector3.BACK, col)
	face.call(x - 3.025, x - 1.35, QUAY - 8.0, QUAY - 8.0, up, up)
	face.call(x + 1.35, x + 3.025, QUAY - 8.0, QUAY - 8.0, up, up)
	face.call(x - 1.35, x + 1.35, QUAY - 8.0, QUAY - 8.0, -3.3, -3.3)
	var n := Underground.SIDES
	for s in n - 1:
		var q: Array = []
		for i: int in [s + 1, s]:
			var a := PI * i / (n - 1)
			q.append(Vector2(x + signf(cos(a)) * pow(absf(cos(a)), 0.62) * 1.35, -3.3 + pow(maxf(sin(a), 0.0), 0.62) * 2.4))
		if q[1].x - q[0].x > 0.001:
			face.call(q[0].x, q[1].x, q[0].y, q[1].y, up, up)


func _quays(k: MeshKit) -> void:
	for i in 27:
		var x := -80.0 + i * 6.0 + 1.0
		if absf(x - GATE_X) < 0.1:  # boca inundada
			_gate_face(k, x)
		else:
			k.box(Vector3(6.05, 8.0, 3.4), Vector3(x, QUAY - 4.0, -0.7), PALE.darkened(0.16))
		k.box(Vector3(6.05, 0.4, 1.9), Vector3(x, QUAY + 0.02, 0.2), PALE.lightened(0.04))
		if absf(x) > 6.0:
			k.cone(0.32, 0.28, 3.2, Vector3(x, QUAY - 2.0, 1.3), BEAM, 7)
	for e: Array in [[-81.0, GATE_X - 1.32], [GATE_X + 1.32, 81.0]]:
		_solid(Transform3D.IDENTITY, Vector3(e[1] - e[0], 8.0, 3.6), Vector3((e[0] + e[1]) / 2.0, QUAY - 3.98, -0.7))
	_solid(Transform3D.IDENTITY, Vector3(2.64, QUAY + 0.92, 3.6), Vector3(GATE_X, (QUAY - 0.88) / 2.0, -0.7))
	# cais que acompanha a curva do rio
	var a := Vector3(80, 0, 0)
	var b := Vector3(138, 0, -shore(138.0))
	var yaw := atan2(b.x - a.x, b.z - a.z)
	k.box(Vector3(4.0, 8.0, a.distance_to(b)), (a + b) / 2 + Vector3.UP * (QUAY - 4.0), PALE.darkened(0.16), yaw)
	_solid(Transform3D.IDENTITY, Vector3(4.0, 8.0, a.distance_to(b)), (a + b) / 2 + Vector3.UP * (QUAY - 3.98), yaw)
	_mass(k, Transform3D.IDENTITY, Vector3(8.0, 0.4, 7.0), Vector3(-48, 1.5, 4.4), BEAM.lightened(0.12))  # trapiche
	for x: float in [-51.5, -44.5]:
		k.cone(0.3, 0.3, 6.0, Vector3(x, -3.0, 7.6), BEAM, 7)
	for q: Array in [[-35, 4.0, 9.0], [-16, 3.6, 7.5], [14, 3.4, 6.5], [40, 3.6, 7.0], [57, 3.6, 7.5]]:
		_barco(k, Transform3D(Basis(Vector3.UP, PI / 2 + 0.05 * sin(q[0])), Vector3(q[0], -0.25, q[1])), q[2])


## Barco de tabuas, comprido em z.
func _barco(k: MeshKit, at: Transform3D, len: float) -> void:
	k.xf = at
	const N := 8
	for i in N:
		var u0 := float(i) / N * 2.0 - 1.0
		var u1 := float(i + 1) / N * 2.0 - 1.0
		var w0 := len * 0.17 * sqrt(maxf(1.0 - u0 * u0 * u0 * u0, 0.0))
		var w1 := len * 0.17 * sqrt(maxf(1.0 - u1 * u1 * u1 * u1, 0.0))
		var y0 := 1.0 + u0 * u0 * 0.5
		var y1 := 1.0 + u1 * u1 * 0.5
		for s: float in [-1.0, 1.0]:
			var q := [Vector3(s * w0 * 0.45, 0, u0 * len / 2), Vector3(s * w1 * 0.45, 0, u1 * len / 2), Vector3(s * w1, y1, u1 * len / 2), Vector3(s * w0, y0, u0 * len / 2)]
			k.quad(q[0], q[1], q[2], q[3], Vector3(s, -0.2, 0), BEAM.lightened(0.16))
			k.quad(q[0], q[1], q[2], q[3], Vector3(-s, 0.2, 0), BEAM.lightened(0.05))
		k.quad(Vector3(-w0 * 0.5, 0.2, u0 * len / 2), Vector3(w0 * 0.5, 0.2, u0 * len / 2), Vector3(w1 * 0.5, 0.2, u1 * len / 2), Vector3(-w1 * 0.5, 0.2, u1 * len / 2), Vector3.UP, BEAM.lightened(0.1))
	for u: float in [-0.4, 0.1, 0.5]:
		k.box(Vector3(len * 0.3, 0.12, 0.4), Vector3(0, 0.85, u * len / 2), BEAM.lightened(0.2))
	k.xf = Transform3D.IDENTITY


func _fountain(k: MeshKit) -> void:
	var p := Vector3(0, ground(0, -36), -36)
	k.cone(3.6, 3.6, 1.0, p, PALE, 16)
	k.cone(3.1, 3.1, 0.06, p + Vector3.UP * 1.0, Color(0.16, 0.34, 0.34, 0.1), 16)
	k.cone(0.6, 0.4, 2.6, p, PALE.lightened(0.08), 10)
	k.cone(0.5, 1.5, 0.4, p + Vector3.UP * 2.5, PALE.lightened(0.08), 12)
	k.cone(0.35, 0.1, 1.2, p + Vector3.UP * 2.9, PALE.lightened(0.08), 8)
	_solid_round(p, 3.6, 1.1)


## Altura do tabuleiro da ponte em z (vai de -1 a WIDE + 6).
static func bridge_top(z: float) -> float:
	var u := (z + 1.0) / (WIDE + 7.0)
	return lerpf(QUAY + 0.06, 3.45, u) + 3.4 * smoothstep(0.0, 0.42, u) * smoothstep(0.0, 0.42, 1.0 - u)


## Ponte de pedra: cinco arcos, da mata ate o portao.
func _bridge() -> void:
	const HW := 3.6
	const N := 5
	var k := MeshKit.new()
	k.mat = _town()
	var faces := PackedVector3Array()
	var z0 := -1.0
	var z1 := WIDE + 6.0
	var top := func(z: float) -> float:
		return Abrigo.bridge_top(z)
	var span := WIDE / N
	var zs := PackedFloat32Array()
	for i in 47:
		zs.append(lerpf(z0, z1, i / 46.0))
	for i in N:
		for f: float in [-1.001, -1.0, -0.97, -0.88, -0.7, -0.35, 0.0, 0.35, 0.7, 0.88, 0.97, 1.0, 1.001]:
			zs.append((i + 0.5) * span + f * (span / 2 - 1.3))
	zs.sort()
	var low := func(z: float) -> float:
		var r := span / 2 - 1.3
		var u := (z - (floorf(z / span) + 0.5) * span) / r
		return FOOT if absf(u) > 1.0005 or z < 0.0 or z > WIDE else minf(0.3 + sqrt(maxf(1.0 - u * u, 0.0)) * r * 0.78, top.call(z) - 0.7)
	for i in zs.size() - 1:
		var a := zs[i]
		var b := zs[i + 1]
		if b - a < 0.0005:
			continue
		var ta: float = top.call(a)
		var tb: float = top.call(b)
		var la: float = low.call(a)
		var lb: float = low.call(b)
		k.quad(Vector3(-HW, ta, a), Vector3(HW, ta, a), Vector3(HW, tb, b), Vector3(-HW, tb, b), Vector3.UP, PALE.lightened(0.04))
		k.quad(Vector3(-HW, la, a), Vector3(HW, la, a), Vector3(HW, lb, b), Vector3(-HW, lb, b), Vector3.DOWN if absf(la - lb) < 3.0 else Vector3(0, -0.01, 1.0 if lb > la else -1.0), PALE.darkened(0.2))
		faces.append_array([Vector3(-HW, ta, a), Vector3(HW, ta, a), Vector3(HW, tb, b), Vector3(-HW, ta, a), Vector3(HW, tb, b), Vector3(-HW, tb, b)])
		for s: float in [-1.0, 1.0]:
			k.quad(Vector3(s * HW, la, a), Vector3(s * HW, lb, b), Vector3(s * HW, tb, b), Vector3(s * HW, ta, a), Vector3(s, 0, 0), PALE)
	for i in 26:
		var a := lerpf(z0 + 0.8, z1, i / 26.0)
		var b := lerpf(z0 + 0.8, z1, (i + 1) / 26.0)
		var ta: float = top.call(a)
		var tb: float = top.call(b)
		for s: float in [-1.0, 1.0]:
			var f := Transform3D(Basis.looking_at(Vector3(0, tb - ta, b - a), Vector3.UP), Vector3(s * (HW - 0.3), (ta + tb) / 2, (a + b) / 2))
			k.xf = f
			_mass(k, f, Vector3(0.6, 1.1, (b - a) * 1.03), Vector3(0, 0.5, 0), PALE.darkened(0.04))
	k.xf = Transform3D.IDENTITY
	for i in range(1, N):  # talha-mares
		for s: float in [-1.0, 1.0]:
			k.cone(1.9, 1.9, 1.6 - FOOT, Vector3(s * HW, FOOT, i * span), PALE.darkened(0.08), 4)
			k.cone(1.9, 0.0, 1.6, Vector3(s * HW, 1.6, i * span), PALE, 4)
	_place(k, 0, 0, 0.0, 0.0)
	var body := StaticBody3D.new()
	add_child(body)
	Underground._collide(body, faces)


func _street_life() -> void:
	var d := VillageDecor.new()
	add_child(d)
	d.setup(self)
	var w := WildDecor.new()
	add_child(w)
	w.setup(self)


# ------------------------------------------------------------------ dentro do rio

var boulders: Array = []  # pedras grandes do leito: [lugar, meia largura, giro]


func _decor() -> void:
	for m: ShaderMaterial in [MapMaterials.terrain(), MapMaterials.build()]:
		m.set_shader_parameter("bed", 1.0)
	var d := RiverDecor.new()
	add_child(d)
	d.setup(self)
	if not Arms.has(Arms.LION_AXE):  # um so por partida
		loot_spots.append({"xf": d.axe_at, "look": "unica", "gifts": {Arms.LION_AXE: 1}})
	if not Materials.found.has("templo"):
		loot_spots.append({"xf": d.pearl_at, "look": "perola", "gifts": {Materials.PEARL: 1}})


const STAIRS := [[-22.0, -1.0], [22.5, 1.0]]  # escadas do cais: [x do alto, para que lado descem]
const SHIP := Vector3(62, 36, 1.05)  # x, z, giro
const RUIN := Vector2(-52, 34)
const ENDS := [-121.0, 147.0]  # cercas de toras que fecham o rio

func _river() -> void:
	var k := MeshKit.new()
	k.mat = _town()
	for s: Array in STAIRS:
		_water_stairs(k, s[0], s[1])
	_ship()
	_sunken_ruin()
	# pedras grandes do fundo: algumas chegam perto da superficie
	var r := RandomNumberGenerator.new()
	r.seed = 77
	for i in 46:
		var x := r.randf_range(-112, 138)
		var z := r.randf_range(7.0, WIDE - 9.0) - shore(x)
		if absf(x) < 14.0 or Vector2(x + 92.0, z - 8.0).length() < 9.0 or Vector2(x - SHIP.x, z - SHIP.y).length() < 13.0 or Vector2(x, z).distance_to(RUIN) < 12.0:
			continue
		var w := r.randf_range(0.9, 3.0) * (1.0 + 0.5 * smoothstep(-7.0, -13.0, ground(x, z)))  # no fundo, maiores
		var yaw := r.randf() * TAU
		for j in 43:
			r.randf()
		if not RiverDecor.taken(Vector2(x, z), w):
			boulders.append([Vector3(x, ground(x, z) - w * 0.2, z), w * 0.95, yaw])
	# toras cravadas de margem a margem: o mapa acaba aqui
	for x: float in ENDS:
		var z0 := -shore(x) - 5.0
		var n := int((WIDE + 9.0) / 1.5)
		for i in n:
			var z := z0 + i * 1.5
			var foot := minf(ground(x, z), 0.0) - 1.0
			k.cone(0.24, 0.2, maxf(7.6, 2.4 - foot), Vector3(x + 0.3 * sin(i * 2.1), foot, z), BEAM.darkened(0.05 * (i % 3)), 6)
		k.box(Vector3(0.24, 0.3, n * 1.5), Vector3(x, 0.8, z0 + n * 0.75), BEAM.lightened(0.05))
		_solid(Transform3D.IDENTITY, Vector3(0.6, 8.0 - FOOT, n * 1.5), Vector3(x, (8.0 + FOOT) / 2.0, z0 + n * 0.75))
	_place(k, 0, 0, 0.0, 0.0)
	for w: Array in [[Vector3(4, 0, -28), Vector2(11, 14)], [Vector3(-94.5, 0, -18), Vector2(9, 20)]]:  # agua dentro das grutas
		var pm := PlaneMesh.new()
		pm.size = w[1]
		pm.material = river_mat
		var mi := MeshInstance3D.new()
		mi.mesh = pm
		mi.position = w[0]
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(mi)


## Escada de pedra colada no cais: do alto do cais ate dentro d'agua.
func _water_stairs(k: MeshKit, x: float, side: float) -> void:
	const FLAT := 1.8
	const RUN := 6.6
	const LOW := -1.5
	const N := 17
	var z := 2.2
	_mass(k, Transform3D.IDENTITY, Vector3(FLAT, 7.0, 2.4), Vector3(x + side * FLAT / 2, QUAY + 0.02 - 3.5, z), PALE.darkened(0.08))
	for i in N:
		var y := lerpf(QUAY + 0.02, LOW, (i + 1.0) / N)
		k.box(Vector3(RUN / N + 0.01, y + 5.0, 2.4), Vector3(x + side * (FLAT + (i + 0.5) * RUN / N), (y - 5.0) / 2.0, z), PALE.darkened(0.06 + 0.06 * (i % 2)))
	var a := Vector3(x + side * FLAT, QUAY + 0.02, z)
	var b := Vector3(x + side * (FLAT + RUN), LOW, z)
	var at := Transform3D(Basis.looking_at(b - a, Vector3.UP), (a + b) / 2)
	_solid(at, Vector3(2.4, 0.5, a.distance_to(b)), Vector3(0, -0.25, 0))


## Meia largura do casco do navio a z metros do meio, na altura u (0 a 1).
static func hull_at(z: float, u: float) -> float:
	var t := clampf(z / 9.5, -1.0, 1.0)
	var beam := 2.9 * (1.0 - pow(maxf(t, 0.0), 2.4)) * (1.0 - 0.3 * pow(maxf(-t, 0.0), 3.0))
	return beam * pow(sin(minf(u * 1.3, 1.0) * PI / 2), 0.7)


## Barco de carga afundado, deitado no leito: da para entrar pelo rombo e sair
## pela escotilha. So o casco; o resto vem com a decoracao.
func _ship() -> void:
	const L := 19.0
	const HALF := 2.9
	const TALL := 3.0
	const N := 14
	const U := 5
	var at := Transform3D(Basis(Vector3.UP, SHIP.z) * Basis(Vector3.BACK, 0.16) * Basis(Vector3.RIGHT, 0.03), Vector3(SHIP.x, ground(SHIP.x, SHIP.y) - 0.12, SHIP.y))
	built["navio"] = at
	var k := MeshKit.new()
	var faces := PackedVector3Array()
	var skin := func(t: float, u: float) -> Vector3:
		var beam := HALF * (1.0 - pow(maxf(t, 0.0), 2.4)) * (1.0 - 0.3 * pow(maxf(-t, 0.0), 3.0))
		return Vector3(beam * pow(sin(minf(u * 1.3, 1.0) * PI / 2), 0.7), u * TALL + pow(absf(t), 3.0) * 0.8, t * L / 2)
	for i in N:
		var t0 := float(i) / N * 2.0 - 1.0
		var t1 := float(i + 1) / N * 2.0 - 1.0
		for s: float in [-1.0, 1.0]:
			for j in U:
				if s > 0.0 and i in [6, 7] and j in [1, 2, 3]:
					continue  # rombo: 2,7 m de largura
				var q: Array = [skin.call(t0, float(j) / U), skin.call(t1, float(j) / U), skin.call(t1, float(j + 1) / U), skin.call(t0, float(j + 1) / U)]
				for w in 4:
					q[w].x *= s
				var tone := BEAM.lightened(0.08 * ((i + j) % 3))
				k.quad(q[0], q[1], q[2], q[3], Vector3(s, -0.3, 0), tone)
				k.quad(q[0], q[1], q[2], q[3], Vector3(-s, 0.3, 0), tone.darkened(0.2))
				faces.append_array([q[0], q[1], q[2], q[0], q[2], q[3]])
		if i in [3, 4]:
			continue  # escotilha
		var a: Vector3 = skin.call(t0, 1.0)
		var b: Vector3 = skin.call(t1, 1.0)
		var d := [Vector3(-a.x, TALL - 0.1, a.z), Vector3(a.x, TALL - 0.1, a.z), Vector3(b.x, TALL - 0.1, b.z), Vector3(-b.x, TALL - 0.1, b.z)]
		k.quad(d[0], d[1], d[2], d[3], Vector3.UP, BEAM.lightened(0.2))
		k.quad(d[0], d[1], d[2], d[3], Vector3.DOWN, BEAM)
		faces.append_array([d[0], d[1], d[2], d[0], d[2], d[3]])
	var e: Vector3 = skin.call(-1.0, 1.0)  # popa
	k.box(Vector3(e.x * 2, TALL + 0.8, 0.2), Vector3(0, (TALL + 0.8) / 2, -L / 2), BEAM.lightened(0.05))
	_solid(at, Vector3(e.x * 2, TALL + 0.8, 0.2), Vector3(0, (TALL + 0.8) / 2, -L / 2))
	k.xf = Transform3D(Basis(Vector3.RIGHT, 1.25), Vector3(0.6, TALL, 2.6))
	k.cone(0.26, 0.16, 9.0, Vector3.ZERO, Color(BEAM, 1.0), 8)  # mastro caido
	add_child(RiverProps.ship_wood(k, at))
	var body := StaticBody3D.new()
	body.transform = at
	add_child(body)
	Underground._collide(body, faces)


## Ruina afundada: piso de pedra, colunas (uma aparece acima d'agua) e arco.
## Quem vem das escadas do cais entra pelo arco de frente para a deusa.
func _sunken_ruin() -> void:
	var at := Transform3D(Basis(Vector3.UP, 0.4 + PI), Vector3(RUIN.x, ground(RUIN.x, RUIN.y) - 0.1, RUIN.y))
	built["templo"] = at
	TempleDecor.ruin(self, at)


## 0 a 1: quanto o ponto esta fundo no tunel inundado do cais.
func in_doca(p: Vector3) -> float:
	if p.y > 0.0 or p.z > 0.5 or p.x < -4.0 or p.x > 14.0:
		return 0.0
	return smoothstep(-1.0, -12.0, p.z)


## No tunel a agua nao tem a claridade do rio: a nevoa escurece aos poucos.
func under_water(k: float) -> void:
	super(k)
	var cam := get_viewport().get_camera_3d() if is_inside_tree() else null
	if k <= 0.0 or _air.is_empty() or cam == null:
		return
	var deep := in_doca(cam.global_position)
	var e: Environment = _air["env"]
	var down := smoothstep(-5.0, -17.0, cam.global_position.y) * (1.0 - deep)  # nos pocos a claridade quase some
	e.fog_light_color = (_air["col"] as Color).lerp(WATER_FOG.lerp(POOL_FOG, down).lerp(DOCA_FOG, deep) * Color(daylight, daylight, daylight), k)
	# no rio aberto a agua e mais clara, para as cores do recife aparecerem
	e.fog_density = lerpf(_air["den"] if _air["fog"] else 0.0, lerpf(0.052, 0.075, maxf(deep, down * 0.35)), k)


## 0 a 1: quanto a pedra mais proxima abafa o som debaixo d'agua.
func stone_near(p: Vector3) -> float:
	var shut := in_doca(p)
	if shut > 0.0 or not built.has("templo"):
		return shut
	var q: Vector3 = (built["templo"] as Transform3D).affine_inverse() * p
	var k := 0.0
	for e: Array in TempleDecor.COLUMNS:
		if q.y < float(e[2]) + 0.6:
			k = maxf(k, smoothstep(1.7, 0.8, Vector2(q.x - float(e[0]), q.z - float(e[1])).length()))
	return k


# ------------------------------------------------------------------ pasto e mata

func _pasture() -> void:
	var k := MeshKit.new()
	k.mat = _town()
	var at := Transform3D(Basis(Vector3.UP, 0.15), Vector3(16, ground(16, -133), -133))
	built["cabana"] = at
	_cabin(k, at, 13.0, 8.0)
	var prev := Vector3.ZERO
	for i in 46:  # cerca na beira do paredao
		var x := -42.0 + i * 3.6
		var z := -(lip(x) + 9.0 + 2.0 * sin(x * 0.05))
		var p := Vector3(x, maxf(ground(x, z), PASTURE), z)
		k.box(Vector3(0.24, 1.6, 0.24), p + Vector3.UP * 0.7, WOOD_OLD)
		if i > 0:
			for y: float in [0.6, 1.15]:
				k.box(Vector3(0.1, 0.16, prev.distance_to(p)), (p + prev) / 2 + Vector3.UP * y, WOOD_OLD, atan2(p.x - prev.x, p.z - prev.z))
			_solid(Transform3D.IDENTITY, Vector3(0.3, 1.5, prev.distance_to(p)), (p + prev) / 2 + Vector3.UP * 0.7, atan2(p.x - prev.x, p.z - prev.z))
		prev = p
	_place(k, 0, 0, 0.0, 0.0)


## A cabana do pastor: pedra embaixo, madeira em cima, telhado de colmo e alpendre.
func _cabin(k: MeshKit, at: Transform3D, w: float, l: float) -> void:
	const H := 4.2
	k.xf = at
	_mass(k, at, Vector3(w, 5.4, l), Vector3(0, -0.3, 0), WARM_STONE.darkened(0.08))
	_mass(k, at, Vector3(w, H - 2.4, l), Vector3(0, (H + 2.4) / 2, 0), PLANKS)
	_timber(k, w, l, H, 2.4)
	k.xf = at * Transform3D(Basis(Vector3.UP, PI / 2), Vector3.ZERO)
	k.gable(l, w, 2.9, Vector3(0, H, 0), ROOFS[4], PLANKS, 0.7, 0.46)
	k.xf = at
	_door(k, -2.2, l / 2, SHUTTERS[3].darkened(0.2), GREY_STONE)
	for x: float in [1.4, 4.2]:
		_small_window(k, x, 1.55, l / 2 + 0.05, SHUTTERS[1], GREY_STONE, true)
	_small_window(k, -4.8, 1.55, l / 2 + 0.05, SHUTTERS[1], GREY_STONE, false)
	for e: float in [-1.0, 1.0]:
		k.xf = at * Transform3D(Basis(Vector3.UP, e * PI / 2), Vector3.ZERO)
		_small_window(k, 0.0, 1.55, w / 2 + 0.05, SHUTTERS[1], GREY_STONE, true)
	k.xf = at
	# chamine de pedra, por fora
	_mass(k, at, Vector3(1.5, 9.0, 1.2), Vector3(w / 2 - 1.6, 2.0, -l / 2 - 0.4), GREY_STONE)
	k.box(Vector3(1.8, 0.2, 1.5), Vector3(w / 2 - 1.6, 6.6, -l / 2 - 0.4), GREY_STONE.darkened(0.25))
	# alpendre
	k.xf = at * Transform3D(Basis(Vector3.RIGHT, 0.3), Vector3(0, 2.95, l / 2 + 1.25))
	k.box(Vector3(w + 0.6, 0.22, 2.7), Vector3.ZERO, ROOFS[4].darkened(0.1))
	k.xf = at
	for x: float in [-w / 2 + 0.3, -3.8, -0.6, 3.0, w / 2 - 0.3]:
		_mass(k, at, Vector3(0.2, 2.6, 0.2), Vector3(x, 1.3, l / 2 + 2.3), BEAM)
	k.box(Vector3(w, 0.16, 0.16), Vector3(0, 2.52, l / 2 + 2.3), BEAM)
	k.box(Vector3(w, 0.14, 2.4), Vector3(0, 0.03, l / 2 + 1.2), BEAM.lightened(0.18))
	k.xf = Transform3D.IDENTITY


## Guarda o detalhe dos predios e deixa so o que esta perto (ver Bairros).
func _districts() -> void:
	bairros.start(self)
	add_child(bairros)


func _torches() -> void:
	torches = Torches.new()  # entra em cena no fim, quando ja se sabe onde ha fogo


## So algumas janelas acendem, sempre as mesmas.
func pane_lit(p: Vector3) -> bool:
	return absi(int(p.x * 7.3) + int(p.z * 3.1) + int(p.y * 5.7)) % 5 < 3


func _exit_tree() -> void:
	LuzPintada.hour(0.0, false)


## Acende o que ha para acender e liga o relogio do dia.
func _day_and_night() -> void:
	for c: Array in lamps + candles:
		torches.spots.append(c[0])
		torches.sizes.append(c[1])
	torches.most = 3
	torches.strong = 0.75
	add_child(torches)
	var kit := MeshKit.new()
	for p: Array in night_panes:
		var t: Transform3D = p[0]
		if pane_lit(t.origin):
			kit.xf = t
			kit.box(Vector3(p[1].x, p[1].y, 0.004), Vector3.ZERO, Color.WHITE)
	cycle = DayCycle.new()
	if kit.v.size() > 0:
		var glow := StandardMaterial3D.new()
		glow.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		glow.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		glow.albedo_color = Color(1.0, 0.66, 0.26, 0.0)
		kit.mat = glow
		var mi := MeshInstance3D.new()
		mi.mesh = kit.mesh()
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(mi)
		cycle.panes = glow
		cycle.panes_mesh = mi
	cycle.smokes = smoke_mats
	painted = LuzPintada.new()
	painted.setup(self)
	cycle.setup(self)
	add_child(cycle)


func _nature() -> void:
	var groups := {}
	rng.seed = 91
	var x1 := ox + gnx * CELL - 3.0
	var z1 := oz + gnz * CELL - 3.0
	for t in 9000:
		var x := rng.randf_range(ox + 3, x1)
		var z := rng.randf_range(oz + 3, z1)
		var d := -z - shore(x)
		if d < 3.0 and d > -WIDE - 4.0:
			continue
		var road := _road_dist(x, z).x
		var pad := _pad_dist(x, z).x
		if road < 1.6 or pad < 2.0:
			continue
		var dens := noise.get_noise_2d(x * 1.6 + 300, z * 1.6)
		var s := rng.randf_range(1.2, 1.9)
		if d < 0.0:  # bosque aberto na outra margem, com clareiras
			if Vector2(x, z - 74.0).length() < 11.0 or _glade(x, z) or road < 2.6 or rng.randf() > clampf(0.17 + dens * 0.5, 0.03, 0.4):
				continue
			_wood(groups, x, z, dens)
			continue
		elif x < west(-z) + 3.0 or x > east(-z) - 3.0:  # mata no alto dos paredoes laterais
			if d < 12.0 or (x > west(-z) - 5.0 and x < east(-z) + 5.0) or -z > 150.0 or rng.randf() > 0.3:
				continue
			_wood(groups, x, z, dens)
			continue
		elif -z > lip(x) - 3.0:
			if -z < 205.0 + noise.get_noise_2d(x, 77.0) * 30.0 or rng.randf() > dens:
				continue
		else:  # verde entre as casas: copas menores
			if Vector2(x, z + 36.0).length() < 15.0 or Vector2(x + 60.0, z + 62.0).length() < 17.0 or rng.randf() > 0.5 + dens:
				continue
			if d < 16.0 and x > -84.0 and x < 80.0:
				continue
			if _rock_dist(x, z) < 1.0 or _calm(Vector2(x, z)):
				continue
			s = rng.randf_range(0.5, 1.0) if pad > 3.5 and road > 3.0 else rng.randf_range(0.28, 0.45)
			_add_group(groups, "carvalho", Vector3(x, ground(x, z) - 1.5 * s, z), s, Vector3(1, 0.85, 1), 48.0)
			continue
		_add_group(groups, "carvalho", Vector3(x, ground(x, z) - 0.3, z), s, Vector3(1, rng.randf_range(0.9, 1.15), 1), 48.0)
	for o: Array in outcrops:  # mato e um cipreste no alto das rochas
		for i in 4:
			var a := rng.randf() * TAU
			var j := roundi(a / TAU * o[1].size()) % int(o[1].size())
			var p: Vector2 = o[0] + Vector2(sin(a), cos(a)) * o[1][j] * rng.randf_range(0.1, 0.5)
			var s := rng.randf_range(0.25, 0.5)
			if i == 0:
				_add_group(groups, "cipreste", Vector3(p.x, o[2] - 0.2, p.y), rng.randf_range(0.7, 1.0), Vector3(0.4, 1.2, 0.4), 48.0)
			else:
				_add_group(groups, "carvalho", Vector3(p.x, o[2] - 1.4 * s, p.y), s, Vector3(1, 0.8, 1), 48.0)
	# o carvalho gigante do pasto
	_add_group(groups, "carvalho", Vector3(-24, ground(-24, -130) - 0.6, -130), 3.9, Vector3(1.25, 0.85, 1.25), 48.0)
	_solid_round(Vector3(-24, ground(-24, -130), -130), 1.6, 6.0)
	# mata na borda e nas saliencias do paredao
	var x := -80.0
	while x < 138.0:
		if rng.randf() < 0.75:
			var s := rng.randf_range(0.3, 0.7)
			_add_group(groups, "carvalho", Vector3(x, PASTURE - 1.6 * s, -(lip(x) + rng.randf_range(1.0, 5.0))), s, Vector3(1, 0.7, 1), 48.0)
		if open(x) == 0.0 and not _calm(Vector2(x, -100.0)):
			for i in 2:
				var s := rng.randf_range(0.6, 1.2)
				var z := -(lip(x) - rng.randf_range(4.0, 11.0))
				if _road_dist(x, z).x > 1.5 and _pad_dist(x, z).x > 2.5:
					_add_group(groups, "carvalho", Vector3(x, ground(x, z) - s, z), s, Vector3.ONE, 48.0)
		x += 2.6
	for p: Vector2 in [Vector2(-39, -55), Vector2(-35.5, -80), Vector2(-68, -53), Vector2(-71, -57), Vector2(2.5, -64), Vector2(20.5, -49), Vector2(24, -70), Vector2(30, -71), Vector2(47, -72), Vector2(74, -86), Vector2(-3, -58), Vector2(58, -47), Vector2(82, -46), Vector2(93, -31)]:
		_add_group(groups, "cipreste", Vector3(p.x, ground(p.x, p.y) - 0.4, p.y), rng.randf_range(1.0, 1.35), Vector3(0.4, 1.25, 0.4), 48.0)
	for t in 5200:
		var fx := rng.randf_range(-480, 480)
		var fz := rng.randf_range(-430, 420)
		var d := -fz - shore(fx)
		if (fx > ox and fx < x1 and fz > oz and fz < z1) or (d < 6.0 and d > -WIDE - 6.0):
			continue
		if d > 0.0 and (noise.get_noise_2d(fx, fz) < (0.12 if absf(fx) > 150.0 else 0.3) or d < 110.0 and fx > 100.0 and rng.randf() < 0.3):
			continue
		if d < 0.0 and rng.randf() > 0.6 + noise.get_noise_2d(fx * 1.6, fz * 1.6):
			continue
		# como nos Carpatos: folhosas embaixo, abetos no alto
		var fy := sample(fx, fz).x
		if rng.randf() < smoothstep(20.0, 75.0, fy) * 0.8 + 0.08:
			_add_group(groups, "abeto_longe", Vector3(fx, fy - 0.5, fz), rng.randf_range(1.6, 2.6), Vector3.ONE, 240.0)
		else:
			_add_group(groups, "longe", Vector3(fx, fy - 0.5, fz), rng.randf_range(1.5, 2.6), Vector3.ONE, 240.0)
	var meshes := {"carvalho": _oak(9, 0.78), "carvalho_longe": _oak(3, 1.25), "cipreste": _fir(), "abeto": _fir(), "abeto_longe": _conifer(0, 5, 4, 1.95, 0.4, 0.5, 1.36, 2.4), "longe": _oak(2, 1.5)}
	var far := {"carvalho": "carvalho_longe", "abeto": "abeto_longe", "cipreste": "abeto_longe"}
	for id: String in TREES:
		meshes[id] = _broadleaf(id, 9, 1.0)
		meshes[id + "_longe"] = _broadleaf(id, 3, 1.65)
		far[id] = id + "_longe"
	_plant(groups, meshes, far, ["longe", "abeto_longe"], {})


func _glade(x: float, z: float) -> bool:
	for g: Array in GLADES:
		if Vector2(x, z).distance_to(Vector2(g[0], g[1])) < g[2]:
			return true
	return false


## Escolhe a arvore da mata: manchas de faia, com carvalho, carpino, betula nas
## clareiras e abeto subindo o morro.
func _wood(groups: Dictionary, x: float, z: float, dens: float) -> void:
	var y := ground(x, z)
	var patch := noise.get_noise_2d(x * 0.9 - 500.0, z * 0.9)
	var dice := rng.randf()
	var id := "faia"
	if dice < clampf(0.12 + (y - 8.0) * 0.012 + patch * 0.5, 0.03, 0.6):
		id = "abeto"
	elif dice > 0.86 - maxf(-dens, 0.0) * 0.4:
		id = "betula"
	elif dice > 0.68:
		id = "carpino"
	elif dice > 0.5:
		id = "carvalho"
	var s: float = {"abeto": rng.randf_range(1.5, 2.5), "carvalho": rng.randf_range(1.4, 2.1)}.get(id, rng.randf_range(0.8, 1.25))
	_add_group(groups, id, Vector3(x, y - 0.2, z), s, Vector3(1, rng.randf_range(0.92, 1.12), 1), 64.0)
	if id != "betula":
		_solid_round(Vector3(x, y - 0.5, z), 0.3 * maxf(s, 1.0), 4.0)


## Folhosas romenas: altura, raio do tronco, onde comeca a copa, largura da
## copa, numero de tufos, cor da casca e cor da folha.
const TREES := {
	"faia": [15.0, 0.38, 5.2, 3.3, 11, Color(0.5, 0.49, 0.46, 0.6), Color(0.92, 1.12, 0.72)],
	"carpino": [9.5, 0.3, 2.4, 2.7, 9, Color(0.36, 0.34, 0.31, 0.6), Color(0.72, 0.94, 0.62)],
	"betula": [12.0, 0.17, 4.2, 1.7, 8, Color(0.84, 0.82, 0.77, 0.4), Color(1.2, 1.22, 0.72)],
}


func _broadleaf(id: String, cards: int, big: float) -> ArrayMesh:
	var t: Array = TREES[id]
	var tall: float = t[0]
	var low: float = t[2]
	var wide: float = t[3]
	var near := cards > 5
	var r := RandomNumberGenerator.new()
	r.seed = hash(id)
	var k := MeshKit.new()
	k.cone(t[1] * 1.25, t[1] * 0.22, tall * 0.92, Vector3(0, -0.5, 0), t[5], 8 if near else 4)
	if id == "betula" and near:  # marcas escuras da casca
		for i in 9:
			k.box(Vector3(0.24, 0.07, 0.1), Vector3(0, 0.5 + i * 0.62, 0) + Vector3(sin(i * 2.4), 0, cos(i * 2.4)) * t[1] * 0.95, Color(0.12, 0.11, 0.1, 0.6), i * 2.4)
	var puffs: Array[Vector3] = []
	for i in int(t[4]):
		var f := (i + 0.5) / float(t[4])
		var a := i * 2.4
		var w := wide * sin(PI * clampf(0.2 + f * 0.72, 0.0, 1.0)) * r.randf_range(0.55, 0.8)
		var p := Vector3(sin(a) * w, lerpf(low + 0.8, tall - 1.0, f), cos(a) * w)
		puffs.append(p)
		var from := Vector3(0, p.y - w * 1.1, 0)
		var d := p - from
		if near and d.length() > 0.3:
			k.xf = Transform3D(Basis(Quaternion(Vector3.UP, d.normalized())), from)
			k.cone(t[1] * 0.3, 0.03, d.length(), Vector3.ZERO, t[5], 5)
			k.xf = Transform3D.IDENTITY
	var m := k.mesh()
	var v := PackedVector3Array()
	var n := PackedVector3Array()
	var c := PackedColorArray()
	var u := PackedVector2Array()
	var leaf: Color = t[6]
	var core := Vector3(0, (low + tall) / 2.0, 0)
	for p in puffs:
		for i in cards:
			var d := Vector3(r.randfn(), r.randfn() * 0.8 + 0.1, r.randfn()).normalized()
			var o := p + d * r.randf_range(0.3, 0.55) * wide * 0.62
			var face := (d + Vector3(r.randf_range(-0.5, 0.5), r.randf_range(-0.5, 0.5), r.randf_range(-0.5, 0.5))).normalized()
			var b := Basis.looking_at(face, Vector3.UP if absf(face.y) < 0.95 else Vector3.RIGHT) * Basis(Vector3.BACK, r.randf() * TAU)
			var s := big * wide * 0.36 * r.randf_range(0.8, 1.2)
			var sh := clampf(0.5 + (o.y - low) / (tall - low) * 0.45 + d.y * 0.15, 0.4, 1.1)
			for q: Vector2 in [Vector2(-1, -1), Vector2(1, -1), Vector2(1, 1), Vector2(-1, -1), Vector2(1, 1), Vector2(-1, 1)]:
				v.append(o + b * Vector3(q.x * s, q.y * s, 0))
				n.append((d + (o - core) * 0.2 + Vector3.UP * 0.3).normalized())
				c.append(Color(sh * leaf.r, sh * leaf.g, sh * leaf.b, 0.7))
				u.append(_foliage_uv((q + Vector2.ONE) * 0.5, 0))
	_add_foliage(m, v, n, c, u)
	m.surface_set_material(1, MapMaterials.leaves())
	return m


# ------------------------------------------------------------------ jogo

func water_y(p: Vector3) -> float:
	return 0.0 if p.y < 0.5 else -INF  # nada seco fica abaixo do nivel do rio


func surface_at(p: Vector3) -> String:
	if p.y < 0.2:
		return "molhado"
	if p.y > ground(p.x, p.z) + 0.4 or (_road_dist(p.x, p.z).x < 0.5 and p.z < 1.0 and p.z > -97.0):
		return "pedra"
	return "terra" if _road_dist(p.x, p.z).x < 0.8 else "grama"


func place_at(p: Vector3) -> String:
	if p.y > 50.0:
		return "campina"
	if under.inside(p + Vector3.UP * 0.4) >= 0:
		return "gruta"
	return "margem" if p.z > -9.0 else "vila"


func sound_spots() -> Array:
	var list: Array = []
	for x: float in [-90.0, -30.0, 30.0, 90.0]:
		list.append(["rio", Vector3(x, 1.0, 20.0), 12.0, 75.0, -8.0])
	return list


func place_name(p: Vector3) -> String:
	var t := under.inside(p + Vector3.UP * 0.4)
	if t >= 0:
		return {"doca": "Doca escondida", "cripta": "Cripta", "caverna": "Grutas na rocha"}.get(under.tubes[t]["id"], "Passagens")
	var d := -p.z
	if p.y < -0.8:
		return "Fundo do rio"
	if d < -34.0:
		return "Mata"
	if d < 1.0:
		return "Rio e ponte"
	if d < 20.0:
		return "Cais"
	if p.y > 48.0:
		return "Pasto no alto"
	return "Ruas de baixo" if d < 62.0 else "Parte alta e abadia"


func zone_at(_p: Vector3) -> String:
	return ""


func room_at(p: Vector3, grow := 0.0) -> String:
	for id: String in rooms:
		var r: Dictionary = rooms[id]
		var q: Vector3 = r["inv"] * p
		if absf(q.x) < r["half"].x + grow and absf(q.z) < r["half"].y + grow and q.y > -1.0 and q.y < r["h"]:
			return id
	var t := under.inside(p + Vector3.UP * 0.4)
	if t < 0:
		return ""
	var id := "gruta" if under.tubes[t]["id"] == "caverna" else "passagem"
	if not rooms.has(id):
		var o := Transform3D(Basis.IDENTITY, p)
		rooms[id] = {"at": o, "inv": o.affine_inverse(), "half": Vector2.ZERO, "h": 0.0, "stone": true, "door": p}
	return id


func dry(c: Vector2i) -> bool:
	return walk_dist(c.x, c.y) < 1.0 and ground(c.x, c.y) > 0.1


func decks() -> Array[Rect2i]:
	return [Rect2i(-2, -1, 5, 70)]
