class_name Smithy
extends Node3D
## Forja do cais: predio medieval inteiro, por fora e por dentro, com fornalha,
## fole, bigorna e o ferreiro trabalhando. E uma peca so: basta por na cena com a
## frente (+Z) para a rua e dizer quem e o jogador.
## Medidas: 9 m de frente, 8 m de fundo.

const HW := 4.5
const HD := 4.0
const T := 0.4
const H := 3.5  # ate o telhado
const RISE := 2.7
const ARCH_X := 1.2  # meio da entrada
const ARCH_W := 2.9
const ARCH_Y := 2.15  # onde o arco comeca
const HEARTH := Vector3(-2.55, 0, -2.95)
const ANVIL := Vector3(0.35, 0, -1.25)
const COUNTER := Vector3(0.6, 0, 0.55)  # onde o freguez fala com ele

const WALL := Color(0.56, 0.52, 0.46, 0.5)
const DARK_WALL := Color(0.42, 0.39, 0.36, 0.5)
const DRESSED := Color(0.64, 0.58, 0.49, 0.5)
const BEAM := Color(0.23, 0.19, 0.15, 0.6)
const PLANK := Color(0.37, 0.32, 0.25, 0.6)
const TILES := Color(0.42, 0.2, 0.14, 0.8)
const BLACK := Color(0.05, 0.045, 0.045, 1.0)
const EMBER := Color(1.0, 0.3, 0.05, 0.9)

const COAL := """
shader_type spatial;
varying vec3 w;
uniform float heat = 1.0;
float hash(vec3 p) { return fract(sin(dot(p, vec3(41.3, 289.1, 117.7))) * 43758.5); }
float noise(vec3 p) {
	vec3 i = floor(p); vec3 f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
		mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
void vertex() { w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
void fragment() {
	float n = noise(w * 17.0) * 0.6 + noise(w * 41.0) * 0.4;
	float slow = noise(w * 4.0 + vec3(0.0, TIME * 0.35, TIME * 0.12));
	float hot = smoothstep(0.42, 0.8, n * 0.55 + slow * 0.6) * COLOR.r * heat;
	ALBEDO = vec3(0.018, 0.016, 0.016) * (0.6 + n);
	ROUGHNESS = 0.85;
	EMISSION = mix(vec3(0.75, 0.05, 0.0), vec3(1.0, 0.52, 0.14), hot) * hot * 3.2;
}
"""

var player: Player:
	set(v):
		player = v
		if fires:
			fires.follow = v
		if smith:
			smith.player = v
var talking := false:
	set(v):
		talking = v
		smith.talking = v
var inner: Node3D  # o que so se ve de perto
var body: StaticBody3D
var fires: Torches
var smith: Smith
var glow: OmniLight3D
var lamp: OmniLight3D
var coal_mat: ShaderMaterial
var bellows: Node3D
var cam: Camera3D  # vista da loja
var roar: AudioStreamPlayer3D
var clock := 0.0
var blow := 0.0  # 1 = o fole acabou de soprar
var _next_blow := 2.0
var _k: MeshKit
var _p: SmithyProps


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS  # o ferreiro segue vivo com a loja aberta
	body = StaticBody3D.new()
	add_child(body)
	inner = Node3D.new()
	add_child(inner)
	_k = MeshKit.new()
	_k.mat = skin()
	_p = SmithyProps.new()
	_shell()
	_hearth()
	_furniture()
	_walls()
	_outside()
	var mi := MeshInstance3D.new()
	mi.mesh = _k.mesh()
	add_child(mi)
	inner.add_child(_p.done())
	_displayed()
	_lights()
	smith = Smith.new()
	smith.position = ANVIL + Vector3(-0.04, 0, -0.78)
	smith.anvil = ANVIL + Vector3(-0.06, 0.93, 0.0)
	add_child(smith)
	smith.player = player
	smith.struck.connect(_sparks)
	cam = Camera3D.new()
	cam.fov = 40.0
	add_child(cam)
	cam.look_at_from_position(to_global(Vector3(1.75, 1.62, 1.75)), to_global(Vector3(1.3, 1.32, -2.0)))
	cam.set_as_top_level(false)
	_k = null
	_p = null


## Pedra e madeira com textura, qualquer que seja o jeito do mapa.
static func skin() -> Material:
	var keep := MapMaterials.stage
	MapMaterials.stage = 0
	var m := MapMaterials.build()
	MapMaterials.stage = keep
	return m


## Uma melhoria foi comprada: ele bate mais uma serie.
func pleased(made: bool) -> void:
	if made:
		smith.toil()


## O jogador esta dentro da forja?
func inside(p: Vector3) -> bool:
	var q := to_local(p)
	return absf(q.x) < HW and absf(q.z) < HD and q.y > -1.0 and q.y < H + RISE


## Perto o bastante para falar com o ferreiro?
func in_reach(p: Vector3) -> bool:
	var q := to_local(p)
	return inside(p) and Vector2(q.x - ANVIL.x, q.z - ANVIL.z).length() < 2.3


func _solid(size: Vector3, at: Vector3, yaw := 0.0) -> void:
	var cs := CollisionShape3D.new()
	var b := BoxShape3D.new()
	b.size = size
	cs.shape = b
	cs.transform = Transform3D(Basis(Vector3.UP, yaw), at)
	body.add_child(cs)


func _part(size: Vector3, at: Vector3, col: Color) -> void:
	_k.box(size, at, col)
	_solid(size, at)


# ------------------------------------------------------------------ predio

func _shell() -> void:
	var k := _k
	# piso de laje, um degrau acima da rua
	_part(Vector3(HW * 2, 0.6, HD * 2), Vector3(0, -0.3, 0), Color(0.44, 0.41, 0.38, 0.5))
	k.box(Vector3(ARCH_W + 0.5, 0.5, 0.9), Vector3(ARCH_X, -0.32, HD + 0.4), DRESSED.darkened(0.1))
	_solid(Vector3(ARCH_W + 0.5, 0.5, 0.9), Vector3(ARCH_X, -0.32, HD + 0.4))
	# fundo e lados
	_part(Vector3(HW * 2, H, T), Vector3(0, H / 2, -HD + T / 2), DARK_WALL)
	for s: float in [-1.0, 1.0]:
		_part(Vector3(T, H, HD * 2 - T * 2), Vector3(s * (HW - T / 2), H / 2, 0), DARK_WALL)
	_front()
	# pedras de canto, maiores e mais claras
	for sx: float in [-1.0, 1.0]:
		for sz: float in [-1.0, 1.0]:
			for i in 8:
				var long := i % 2 == 0
				k.box(Vector3(0.62 if long else 0.4, 0.42, 0.4 if long else 0.62), Vector3(sx * (HW - (0.27 if long else 0.16)), 0.22 + i * 0.44, sz * (HD - (0.16 if long else 0.27))), DRESSED.darkened(0.06 * (i % 3)))
	# telhado: visto de baixo mostra as tabuas
	k.gable(HW * 2, HD * 2, RISE, Vector3(0, H, 0), TILES, WALL.lightened(0.05), 0.65, 0.2)
	for s: float in [-1.0, 1.0]:  # empena por dentro
		k.tri(Vector3(-HW, H, s * (HD - 0.05)), Vector3(HW, H, s * (HD - 0.05)), Vector3(0, H + RISE, s * (HD - 0.05)), Vector3(0, 0, -s), DARK_WALL)
	var slope := atan2(RISE, HW)
	for i in 7:
		var z := lerpf(-HD + 0.35, HD - 0.35, i / 6.0)
		for s: float in [-1.0, 1.0]:
			k.box(Vector3(Vector2(HW, RISE).length(), 0.17, 0.13), Vector3(s * HW / 2, H + RISE / 2 - 0.12, z), BEAM, 0.0, -s * slope)
	for i in 3:  # tesouras
		var z: float = [-1.75, 0.55, 2.75][i]
		k.box(Vector3(HW * 2 - 0.3, 0.26, 0.24), Vector3(0, H - 0.05, z), BEAM)
		k.box(Vector3(0.2, RISE - 0.3, 0.2), Vector3(0, H + RISE / 2 - 0.1, z), BEAM)
		for s: float in [-1.0, 1.0]:
			k.box(Vector3(0.15, 1.5, 0.15), Vector3(s * (HW - 0.95), H - 0.62, z), BEAM, 0.0, -s * 0.85)
	k.box(Vector3(0.2, 0.24, HD * 2 - 0.2), Vector3(0, H + RISE - 0.22, 0), BEAM)
	# forro do telhado (nao deixa pular para fora)
	for s: float in [-1.0, 1.0]:
		var cs := CollisionShape3D.new()
		var b := BoxShape3D.new()
		b.size = Vector3(Vector2(HW, RISE).length() + 1.2, 0.3, HD * 2 + 1.0)
		cs.shape = b
		cs.transform = Transform3D(Basis(Vector3.BACK, -s * slope), Vector3(s * (HW / 2 + 0.2), H + RISE / 2, 0))
		body.add_child(cs)


## Frente: arco de pedra, janela com grade e a madeira do sotao.
func _front() -> void:
	var k := _k
	var z := HD - T / 2
	var a := ARCH_X - ARCH_W / 2
	var b := ARCH_X + ARCH_W / 2
	const WIN := Rect2(-3.45, 1.05, 1.5, 1.15)  # x, y, largura, altura
	_part(Vector3(WIN.position.x + HW, H, T), Vector3((WIN.position.x - HW) / 2, H / 2, z), WALL)
	_part(Vector3(a - WIN.end.x, H, T), Vector3((a + WIN.end.x) / 2, H / 2, z), WALL)
	_part(Vector3(WIN.size.x, WIN.position.y, T), Vector3(WIN.get_center().x, WIN.position.y / 2, z), WALL)
	_part(Vector3(WIN.size.x, H - WIN.end.y, T), Vector3(WIN.get_center().x, (H + WIN.end.y) / 2, z), WALL)
	_solid(Vector3(WIN.size.x, WIN.size.y, 0.1), Vector3(WIN.get_center().x, WIN.get_center().y, z))
	_part(Vector3(HW - b, H, T), Vector3((HW + b) / 2, H / 2, z), WALL)
	k.box(Vector3(WIN.size.x + 0.4, 0.16, T + 0.22), Vector3(WIN.get_center().x, WIN.position.y - 0.06, z), DRESSED)
	k.box(Vector3(WIN.size.x + 0.5, 0.24, T + 0.12), Vector3(WIN.get_center().x, WIN.end.y + 0.1, z), DRESSED)
	for i in 5:
		k.cone(0.017, 0.017, WIN.size.y, Vector3(lerpf(WIN.position.x + 0.15, WIN.end.x - 0.15, i / 4.0), WIN.position.y, z), BLACK, 6)
	for y: float in [0.33, 0.72]:
		k.box(Vector3(WIN.size.x, 0.035, 0.035), Vector3(WIN.get_center().x, WIN.position.y + WIN.size.y * y, z), BLACK)
	# arco: a parede desce ate a curva
	var r := ARCH_W / 2
	var rise := 0.85
	const N := 18
	for i in N:
		var x0 := lerpf(-r, r, float(i) / N)
		var x1 := lerpf(-r, r, float(i + 1) / N)
		var y0 := ARCH_Y + rise * sqrt(maxf(0.0, 1.0 - pow(x0 / r, 2.0)))
		var y1 := ARCH_Y + rise * sqrt(maxf(0.0, 1.0 - pow(x1 / r, 2.0)))
		for s: float in [-1.0, 1.0]:
			var zz := z + s * T / 2
			k.quad(Vector3(ARCH_X + x0, y0, zz), Vector3(ARCH_X + x1, y1, zz), Vector3(ARCH_X + x1, H, zz), Vector3(ARCH_X + x0, H, zz), Vector3(0, 0, s), WALL)
		k.quad(Vector3(ARCH_X + x0, y0, z - T / 2), Vector3(ARCH_X + x1, y1, z - T / 2), Vector3(ARCH_X + x1, y1, z + T / 2), Vector3(ARCH_X + x0, y0, z + T / 2), Vector3.DOWN, DRESSED.darkened(0.2))
	_solid(Vector3(ARCH_W, H - ARCH_Y - rise, T), Vector3(ARCH_X, (H + ARCH_Y + rise) / 2, z))
	for i in 11:  # aduelas
		var an := PI * (i + 0.5) / 11.0
		var p := Vector3(ARCH_X - cos(an) * (r + 0.17), ARCH_Y + sin(an) * (rise + 0.17), z)
		var tilt := atan2(sin(an) * r, -cos(an) * rise) - PI / 2
		k.box(Vector3(0.42 if i != 5 else 0.46, 0.38 if i != 5 else 0.52, T + 0.14 + 0.05 * (i % 2)), p, DRESSED.darkened(0.08 * (i % 3)), 0.0, tilt)
	for s: float in [-1.0, 1.0]:
		for i in 5:
			k.box(Vector3(0.5 if i % 2 else 0.36, 0.42, T + 0.14), Vector3(ARCH_X + s * (r + (0.23 if i % 2 else 0.16)), 0.22 + i * 0.43, z), DRESSED.darkened(0.07 * (i % 3)))
		# folha da porta, aberta contra a parede de fora
		var x := ARCH_X + s * (r + 0.95)
		if s > 0.0:
			x = ARCH_X + r + 0.98
		var w := 1.32
		for i in 5:
			k.box(Vector3(w / 5 - 0.012, 2.45 - 0.09 * absf(i - (0.0 if s > 0 else 4.0)), 0.07), Vector3(x + (i - 2) * w / 5, 1.24, HD + 0.16), PLANK.darkened(0.07 * (i % 2)))
		for y: float in [0.45, 1.25, 2.0]:
			k.box(Vector3(w, 0.09, 0.03), Vector3(x, y, HD + 0.21), BLACK)
		_solid(Vector3(w, 2.4, 0.12), Vector3(x, 1.2, HD + 0.16))
	# enxaimel na empena
	for q: Array in [[Vector3(HW * 2 + 0.1, 0.26, 0.16), Vector3(0, H + 0.02, HD + 0.05), 0.0], [Vector3(0.2, RISE, 0.14), Vector3(0, H + RISE / 2, HD + 0.05), 0.0],
			[Vector3(0.18, 2.0, 0.13), Vector3(-1.6, H + 0.72, HD + 0.05), 0.75], [Vector3(0.18, 2.0, 0.13), Vector3(1.6, H + 0.72, HD + 0.05), -0.75], [Vector3(4.0, 0.17, 0.13), Vector3(0, H + 1.45, HD + 0.05), 0.0]]:
		k.box(q[0], q[1], BEAM, 0.0, q[2])


# ------------------------------------------------------------------ fornalha

func _hearth() -> void:
	var k := _k
	var c := HEARTH
	const W := 2.4
	const D := 1.35
	const Y := 0.82
	_solid(Vector3(W, 1.1, D), c + Vector3(0, 0.55, 0))
	# bloco com a boca da cinza na frente
	k.box(Vector3(W, 0.5, D), c + Vector3(0, 0.55, 0), DARK_WALL.lightened(0.06))
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.75, 0.32, D), c + Vector3(s * 0.825, 0.16, 0), DARK_WALL.lightened(0.03))
	k.box(Vector3(0.9, 0.3, 0.05), c + Vector3(0, 0.16, -0.2), BLACK)
	# borda de pedra em volta da brasa
	for i in 6:
		k.box(Vector3(0.39, 0.2, 0.24), c + Vector3(-1.0 + i * 0.4, Y + 0.08, D / 2 - 0.1), DRESSED.darkened(0.25 + 0.08 * (i % 3)))
	for s: float in [-1.0, 1.0]:
		for i in 3:
			k.box(Vector3(0.24, 0.2, 0.36), c + Vector3(s * (W / 2 - 0.11), Y + 0.08, -0.42 + i * 0.38), DRESSED.darkened(0.25 + 0.08 * (i % 2)))
	k.box(Vector3(W - 0.3, 0.06, D - 0.2), c + Vector3(0, Y, 0), BLACK)
	# coifa: tronco de piramide ate a chamine
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.34, 1.3, 0.42), c + Vector3(s * (W / 2 - 0.17), 1.45, -D / 2 + 0.18), DARK_WALL.lightened(0.08))
		k.box(Vector3(0.38, 0.22, 0.7), c + Vector3(s * (W / 2 - 0.17), 1.98, -D / 2 + 0.32), DRESSED.darkened(0.2))
	var y0 := 2.08
	var y1 := 3.7
	var lo := [Vector3(-W / 2 - 0.06, y0, -D / 2), Vector3(W / 2 + 0.06, y0, -D / 2), Vector3(W / 2 + 0.06, y0, D / 2 + 0.06), Vector3(-W / 2 - 0.06, y0, D / 2 + 0.06)]
	var hi := [Vector3(-0.5, y1, -D / 2), Vector3(0.5, y1, -D / 2), Vector3(0.5, y1, 0.2), Vector3(-0.5, y1, 0.2)]
	for i in 4:
		var j := (i + 1) % 4
		var out: Vector3 = ((lo[i] + lo[j]) as Vector3) / 2.0
		out.y = 0.0
		k.quad(c + lo[i], c + lo[j], c + hi[j], c + hi[i], out, WALL.darkened(0.12))
		k.quad(c + lo[i] * Vector3(0.94, 1, 0.94), c + lo[j] * Vector3(0.94, 1, 0.94), c + hi[j] * Vector3(0.9, 1, 0.9), c + hi[i] * Vector3(0.9, 1, 0.9), -out, Color(0.1, 0.09, 0.085, 0.5))
	k.box(Vector3(W + 0.2, 0.16, 0.14), c + Vector3(0, y0 + 0.02, D / 2 + 0.05), BEAM)
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.14, 0.16, D), c + Vector3(s * (W / 2 + 0.05), y0 + 0.02, 0.03), BEAM)
	k.box(Vector3(W + 0.24, 0.05, 0.03), c + Vector3(0, y0 + 0.02, D / 2 + 0.135), BLACK)
	k.box(Vector3(1.0, 4.4, 0.88), c + Vector3(0, 5.6, -D / 2 + 0.44), WALL.darkened(0.08))  # chamine
	k.box(Vector3(1.22, 0.24, 1.1), c + Vector3(0, 7.7, -D / 2 + 0.44), DRESSED.darkened(0.1))
	k.box(Vector3(0.6, 0.06, 0.5), c + Vector3(0, 7.84, -D / 2 + 0.44), BLACK)
	# carvao em brasa
	var rng := RandomNumberGenerator.new()
	rng.seed = 4
	coal_mat = ShaderMaterial.new()
	coal_mat.shader = Shader.new()
	coal_mat.shader.code = COAL
	var lump := SphereMesh.new()
	lump.radial_segments = 6
	lump.rings = 3
	lump.radius = 0.5
	lump.height = 0.9
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = lump
	mm.instance_count = 206
	for i in 206:
		var pile := i >= 140  # monte frio no canto
		var a := rng.randf() * TAU
		var r := sqrt(rng.randf())
		var p := c + Vector3(cos(a) * r * 0.88, Y + 0.05 + 0.2 * (1.0 - r * r), sin(a) * r * 0.44 + 0.02)
		var s := rng.randf_range(0.07, 0.15)
		var hot := 1.15 - r * 0.75
		if pile:
			p = Vector3(-3.6 + cos(a) * r * 0.42, 0.04 + 0.4 * (1.0 - r), -1.45 + sin(a) * r * 0.5)
			s = rng.randf_range(0.1, 0.2)
			hot = 0.0
		if i >= 190:  # restos quentes na boca da cinza
			p = c + Vector3(rng.randf_range(-0.36, 0.36), 0.03, 0.2 + rng.randf_range(-0.2, 0.25))
			s = rng.randf_range(0.06, 0.11)
			hot = 0.75
		mm.set_instance_transform(i, Transform3D(Basis.from_euler(Vector3(rng.randf() * TAU, rng.randf() * TAU, 0)).scaled(Vector3(s, s * 0.75, s * 0.9)), p))
		mm.set_instance_color(i, Color(hot, 0, 0))
	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = mm
	mmi.material_override = coal_mat
	mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	inner.add_child(mmi)
	_bellows(Vector3(-0.42, 0.78, -3.05))


## Fole de couro: a tabua de cima sobe e desce presa no bico.
func _bellows(at: Vector3) -> void:
	var k := _k
	k.box(Vector3(1.5, 0.09, 0.09), at + Vector3(0.05, -0.17, -0.25), BEAM)
	k.box(Vector3(1.5, 0.09, 0.09), at + Vector3(0.05, -0.17, 0.25), BEAM)
	for x: float in [-0.5, 0.65]:
		for z: float in [-0.25, 0.25]:
			k.box(Vector3(0.09, at.y - 0.17, 0.09), Vector3(at.x + x, (at.y - 0.17) / 2, at.z + z), BEAM)
	_solid(Vector3(1.5, 1.0, 0.7), Vector3(at.x, 0.5, at.z))
	bellows = Node3D.new()
	bellows.position = at + Vector3(-0.62, -0.06, 0)
	inner.add_child(bellows)
	# contorno em gota: do bico (x = 0) ate o fundo redondo
	var outline: Array[Vector2] = []
	for i in 15:
		var t := i / 14.0
		var x := 0.12 + 1.2 * sin(t * PI)
		outline.append(Vector2(minf(x, 1.25), -cos(t * PI) * (0.07 + 0.29 * sin(t * PI) * 1.0)))
	var p := SmithyProps.Piece.new()
	var s := p.tubes._st("couro")
	const FOLDS := 5
	for i in outline.size() - 1:
		var a := outline[i]
		var b := outline[i + 1]
		for f in FOLDS * 2:
			var u0 := f / (FOLDS * 2.0)
			var u1 := (f + 1) / (FOLDS * 2.0)
			var i0 := 0.0 if f % 2 == 0 else 0.055
			var i1 := 0.055 if f % 2 == 0 else 0.0
			var pt := func(q: Vector2, u: float, inn: float) -> Vector3:
				var m := Vector2(0.65, 0.0)
				var g := q + (m - q).normalized() * inn
				return Vector3(g.x, u * 0.42 * g.x, g.y)
			var out := Vector3((a + b).x / 2 - 0.65, 0, (a + b).y / 2)
			var col := SmithyProps.LEATHER.lightened(0.1 if f % 2 == 0 else 0.0)
			p._face(s, pt.call(a, u0, i0), pt.call(b, u0, i0), pt.call(b, u1, i1), out, col)
			p._face(s, pt.call(a, u0, i0), pt.call(b, u1, i1), pt.call(a, u1, i1), out, col)
	var wood: Array = []
	for q in outline:
		wood.append(q)
	var lay := Basis(Vector3.RIGHT, PI / 2)
	p.plate("madeira", wood, 0.045, SmithyProps.ASH, 0.0, 0.0, Transform3D(lay, Vector3(0, -0.01, 0)))
	p.plate("madeira", wood, 0.045, SmithyProps.ASH.lightened(0.06), 0.0, 0.0, Transform3D(Basis(Vector3.BACK, atan(0.42)) * lay, Vector3(0, 0.02, 0)))
	p.rod("madeira", Vector3(1.2, 0.52, 0), Vector3(1.55, 0.68, 0), 0.022, 0.018, SmithyProps.ASH, 8)
	var mi := SmithyProps.single(p)
	bellows.add_child(mi)
	var nose := SmithyProps.Piece.new()
	nose.rod("ferro", Vector3(0.14, 0.0, 0), Vector3(-0.34, 0.05, 0), 0.06, 0.03, SmithyProps.IRON.lightened(0.1), 10)
	_p.put(nose, Transform3D(Basis.IDENTITY, bellows.position))


# ------------------------------------------------------------------ moveis

func _furniture() -> void:
	var k := _k
	# cepo e bigorna
	k.cone(0.34, 0.31, 0.5, ANVIL, Color(0.36, 0.25, 0.16, 0.6), 12)
	k.cone(0.325, 0.325, 0.05, ANVIL + Vector3.UP * 0.08, BLACK, 12)
	k.cone(0.32, 0.32, 0.05, ANVIL + Vector3.UP * 0.38, BLACK, 12)
	_solid(Vector3(0.6, 0.85, 0.42), ANVIL + Vector3.UP * 0.42)
	_p.put(SmithyProps.anvil(), Transform3D(Basis(Vector3.UP, PI).scaled(Vector3.ONE * 1.12), ANVIL + Vector3(0, 0.5, 0)))
	# tina de tempera
	var tub := Vector3(1.55, 0, -1.75)
	k.cone(0.34, 0.4, 0.62, tub, PLANK.darkened(0.15), 14)
	for y: float in [0.12, 0.48]:
		k.cone(0.385 + y * 0.05, 0.39 + y * 0.05, 0.05, tub + Vector3.UP * y, BLACK, 14)
	k.cone(0.36, 0.36, 0.004, tub + Vector3.UP * 0.622, Color(0.03, 0.05, 0.06, 1.0), 14)
	_solid(Vector3(0.7, 0.65, 0.7), tub + Vector3.UP * 0.32)
	_p.put(SmithyProps.tongs(0.7), Transform3D(Basis(Vector3.RIGHT, 0.5) * Basis(Vector3.BACK, PI), tub + Vector3(0.05, 0.75, -0.12)))
	# bancada do fundo
	var bench := Vector3(2.65, 0, -3.2)
	k.box(Vector3(2.6, 0.11, 0.72), bench + Vector3.UP * 0.86, PLANK)
	k.box(Vector3(2.4, 0.06, 0.55), bench + Vector3.UP * 0.28, PLANK.darkened(0.2))
	for x: float in [-1.18, 0.0, 1.18]:
		for z: float in [-0.27, 0.27]:
			k.box(Vector3(0.12, 0.82, 0.12), bench + Vector3(x, 0.41, z), BEAM)
	_solid(Vector3(2.6, 0.95, 0.72), bench + Vector3.UP * 0.47)
	for q: Array in [[SmithyProps.hammer(0.3, 0.05, 0.13), Vector3(-0.9, 0.945, 0.1), 0.6], [SmithyProps.hammer(0.38, 0.07, 0.17), Vector3(-0.35, 0.955, 0.15), -0.4], [SmithyProps.tongs(0.55), Vector3(0.75, 0.93, 0.05), 1.2]]:
		_p.put(q[0], Transform3D(Basis(Vector3.UP, q[2]) * Basis(Vector3.RIGHT, PI / 2), bench + q[1]))
	_p.put(SmithyProps.sword(0.8, 0.03, 0.1, 0.14, SmithyProps.IRON.lightened(0.15)), Transform3D(Basis(Vector3.UP, 1.45) * Basis(Vector3.RIGHT, PI / 2), bench + Vector3(-0.35, 0.94, -0.14)))
	for i in 5:  # barras de ferro embaixo
		var bar := SmithyProps.Piece.new()
		bar.rod("ferro", Vector3(-0.8, 0, 0), Vector3(0.7 + i * 0.06, 0, 0), 0.022, 0.022, SmithyProps.RUST.lerp(SmithyProps.IRON, 0.2 * i), 4, true)
		_p.put(bar, Transform3D(Basis(Vector3.UP, 0.05 * (i - 2)), bench + Vector3(-0.1, 0.34 + 0.04 * (i / 3), -0.16 + 0.09 * (i % 3))))
	k.cone(0.12, 0.1, 0.16, bench + Vector3(1.05, 0.32, 0.05), Color(0.35, 0.2, 0.13, 0.4), 9)
	# ferramentas penduradas
	k.box(Vector3(2.5, 0.13, 0.07), bench + Vector3(0, 2.05, -0.38), BEAM)
	for i in 8:
		var x := -1.1 + i * 0.315
		var peg := SmithyProps.Piece.new()
		peg.rod("ferro", Vector3.ZERO, Vector3(0, 0.02, 0.09), 0.009, 0.007, SmithyProps.IRON, 6)
		var at := bench + Vector3(x, 2.05, -0.34)
		_p.put(peg, Transform3D(Basis.IDENTITY, at))
		var piece: SmithyProps.Piece
		var up := Basis.IDENTITY
		var drop := -0.36
		match i:
			0, 5:
				piece = SmithyProps.tongs(0.62 if i == 0 else 0.52)
				drop = -0.16
			1, 6:
				piece = SmithyProps.hammer(0.3 + 0.03 * i / 6.0, 0.06, 0.15)
				drop = -0.31
			2, 7:
				piece = SmithyProps.horseshoe()
				up = Basis(Vector3.BACK, PI)
				drop = 0.055 - 0.13
			3:
				piece = SmithyProps.hammer(0.36, 0.075, 0.12)
				drop = -0.37
			_:
				piece = SmithyProps.mace()
				drop = -0.55
		_p.put(piece, Transform3D(up * Basis(Vector3.UP, 0.4 if i in [1, 3, 6] else 0.0), at + Vector3(0, drop, 0.06)))
	# rebolo de afiar
	var wheel := Vector3(3.25, 0, -0.95)
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.9, 0.09, 0.09), wheel + Vector3(0, 0.55, s * 0.2), PLANK)
		for x: float in [-0.38, 0.38]:
			k.box(Vector3(0.09, 0.55, 0.09), wheel + Vector3(x, 0.27, s * 0.2), PLANK.darkened(0.15))
	var stone := SmithyProps.Piece.new()
	stone.rod("madeira", Vector3(0, 0, -0.07), Vector3(0, 0, 0.07), 0.38, 0.38, Color(0.46, 0.38, 0.29), 22)
	stone.rod("ferro", Vector3(0, 0, -0.32), Vector3(0, 0, 0.32), 0.016, 0.016, SmithyProps.IRON, 8)
	stone.rod("ferro", Vector3(0, 0, 0.31), Vector3(0.14, 0.12, 0.31), 0.012, 0.012, SmithyProps.IRON, 6)
	stone.rod("madeira", Vector3(0.14, 0.12, 0.3), Vector3(0.14, 0.12, 0.42), 0.018, 0.018, SmithyProps.ASH, 8)
	_p.put(stone, Transform3D(Basis.IDENTITY, wheel + Vector3(0, 0.66, 0)))
	_solid(Vector3(0.95, 1.0, 0.55), wheel + Vector3.UP * 0.5)
	# barril com lancas e flechas, caixote com ferro velho
	_barrel(Vector3(3.55, 0, 3.05))
	for i in 5:
		var a := TAU * i / 5.0
		var lean := Basis(Vector3(sin(a), 0, -cos(a)), 0.075)
		_p.put(SmithyProps.pike(1.75 + 0.1 * (i % 3)) if i % 2 == 0 else SmithyProps.halberd(1.6 + 0.1 * i), Transform3D(lean * Basis(Vector3.UP, a), Vector3(3.55 + cos(a) * 0.14, 0.15, 3.05 + sin(a) * 0.14)))
	k.box(Vector3(0.75, 0.55, 0.55), Vector3(-3.6, 0.28, 3.15), PLANK.darkened(0.1))
	for y: float in [0.06, 0.48]:
		k.box(Vector3(0.8, 0.09, 0.6), Vector3(-3.6, y, 3.15), BEAM)
	_solid(Vector3(0.8, 0.6, 0.6), Vector3(-3.6, 0.3, 3.15))


func _barrel(p: Vector3) -> void:
	_k.cone(0.29, 0.36, 0.42, p, PLANK, 12)
	_k.cone(0.36, 0.3, 0.42, p + Vector3.UP * 0.42, PLANK, 12)
	for q: Array in [[0.1, 0.325], [0.38, 0.372], [0.7, 0.33]]:
		_k.cone(q[1], q[1], 0.05, p + Vector3.UP * float(q[0]), BLACK, 12)
	_k.cone(0.27, 0.27, 0.006, p + Vector3.UP * 0.84, BLACK, 12)
	_solid(Vector3(0.66, 0.9, 0.66), p + Vector3.UP * 0.45)


# ------------------------------------------------------------------ armas nas paredes

func _walls() -> void:
	var k := _k
	# parede da direita (x = +4,1): painel de tabuas com escudos e espadas
	var x := HW - T - 0.04
	for i in 5:
		k.box(Vector3(0.05, 0.36, 3.1), Vector3(x, 0.95 + i * 0.37, 1.35), PLANK.darkened(0.08 * (i % 3)))
	for z: float in [-0.1, 1.35, 2.8]:
		k.box(Vector3(0.09, 2.1, 0.12), Vector3(x - 0.02, 1.7, z), BEAM)
	var out := Basis(Vector3.UP, -PI / 2)  # a frente das pecas (+Z) olha para -X, o meio da sala
	var on := func(z: float, y: float, turn: float, gap := 0.1) -> Transform3D:
		return Transform3D(out * Basis(Vector3.BACK, turn), Vector3(x - gap, y, z))
	_p.put(SmithyProps.sword(1.0, 0.034, 0.14, 0.2), on.call(1.35 - 0.5, 1.35, -0.8, 0.07))
	_p.put(SmithyProps.sword(1.0, 0.034, 0.14, 0.2), on.call(1.35 + 0.5, 1.35, 0.8, 0.09))
	_p.put(SmithyProps.heater(Color(0.36, 0.05, 0.04), Color(0.66, 0.5, 0.26)), on.call(1.35, 1.86, 0.0, 0.14))
	_p.put(SmithyProps.axe(0.85, 0.2, true), on.call(0.25, 1.3, 0.0, 0.08))
	_p.put(SmithyProps.round_shield(Color(0.1, 0.17, 0.26), Color(0.55, 0.5, 0.4)), on.call(2.45, 1.95, 0.0, 0.08))
	_p.put(SmithyProps.axe(0.7, 0.15), on.call(2.08, 0.98, 0.5, 0.07))
	_p.put(SmithyProps.axe(0.7, 0.15), on.call(2.82, 0.98, -0.5, 0.09))
	# cavalete de espadas em pe, na frente do painel
	var rack := Vector3(x - 0.42, 0, 1.15)
	for y: float in [0.1, 0.72]:
		k.box(Vector3(0.24, 0.07, 1.9), rack + Vector3.UP * y, PLANK)
	for z: float in [-0.92, 0.92]:
		k.box(Vector3(0.26, 0.85, 0.08), rack + Vector3(0, 0.42, z), BEAM)
	_solid(Vector3(0.6, 1.2, 1.9), rack + Vector3(0.1, 0.6, 0))
	for i in 7:
		var w := [0.72, 0.8, 0.66, 0.86, 0.74, 0.8, 0.7][i] as float
		var tone := SmithyProps.LEATHER if i % 3 else Color(0.22, 0.04, 0.035)
		# ponta para baixo
		_p.put(SmithyProps.sword(w, 0.026 + 0.004 * (i % 3), 0.1, 0.14, SmithyProps.STEEL.darkened(0.08 * (i % 3)), tone), Transform3D(Basis(Vector3.UP, PI / 2) * Basis(Vector3.RIGHT, PI + 0.0), rack + Vector3(0, w + 0.12, -0.72 + i * 0.24)))
	# parede da esquerda: prateleira de elmos e mesa com as armas do samurai
	var xl := -HW + T
	for y: float in [1.55, 2.1]:
		k.box(Vector3(0.36, 0.06, 2.2), Vector3(xl + 0.18, y, 1.0), PLANK)
		for z: float in [0.1, 1.0, 1.9]:
			k.box(Vector3(0.3, 0.05, 0.06), Vector3(xl + 0.16, y - 0.12, z), BEAM, 0.0, 0.6)
	for i in 3:
		_p.put(SmithyProps.helmet(i != 1), Transform3D(Basis(Vector3.UP, PI / 2 + [0.3, -0.15, -0.35][i]), Vector3(xl + 0.2, 2.135, 0.35 + i * 0.65)))
	for i in 4:
		_p.put(SmithyProps.horseshoe(), Transform3D(Basis(Vector3.UP, 0.4 * i) * Basis(Vector3.RIGHT, PI / 2), Vector3(xl + 0.18, 1.6 + 0.014 * (i % 2), 0.2 + 0.18 * i)))
	k.cone(0.07, 0.05, 0.2, Vector3(xl + 0.18, 1.58, 1.35), Color(0.3, 0.2, 0.14, 0.4), 9)
	k.cone(0.06, 0.08, 0.15, Vector3(xl + 0.2, 1.58, 1.62), Color(0.25, 0.27, 0.22, 0.4), 9)
	_p.put(SmithyProps.heater(Color(0.55, 0.5, 0.4), Color(0.12, 0.2, 0.13), "aspa"), Transform3D(Basis(Vector3.UP, PI / 2), Vector3(xl + 0.07, 1.85, 2.62)))
	_p.put(SmithyProps.heater(Color(0.1, 0.1, 0.1), Color(0.55, 0.36, 0.12), "faixa"), Transform3D(Basis(Vector3.UP, PI / 2 - 0.1) * Basis(Vector3.RIGHT, -0.26), Vector3(xl + 0.17, 0.4, -0.3)))
	var desk := Vector3(xl + 0.48, 0, 1.0)
	k.box(Vector3(0.8, 0.09, 2.0), desk + Vector3.UP * 0.8, PLANK.lightened(0.04))
	for z: float in [-0.88, 0.88]:
		k.box(Vector3(0.66, 0.76, 0.1), desk + Vector3(0, 0.38, z), BEAM)
	k.box(Vector3(0.82, 0.02, 1.5), desk + Vector3(0, 0.852, 0), Color(0.3, 0.05, 0.045, 0.4))  # pano
	k.box(Vector3(0.02, 0.22, 1.5), desk + Vector3(0.41, 0.75, 0), Color(0.26, 0.04, 0.035, 0.4))
	_solid(Vector3(0.82, 0.95, 2.0), desk + Vector3.UP * 0.47)
	# armadura junto da entrada
	_p.put(SmithyProps.armor_stand(), Transform3D(Basis(Vector3.UP, 2.3), Vector3(-1.45, 0, 3.05)))
	_p.put(SmithyProps.helmet(), Transform3D(Basis(Vector3.UP, 2.3), Vector3(-1.45, 1.52, 3.05)))
	_solid(Vector3(0.5, 1.7, 0.45), Vector3(-1.45, 0.85, 3.05))
	# corrente com a lanterna
	var chain := SmithyProps.Piece.new()
	for i in 9:
		var b := Vector3.RIGHT if i % 2 else Vector3.BACK
		chain.rod("ferro", Vector3(0, -i * 0.075, 0) + b * 0.012, Vector3(0, -i * 0.075 - 0.08, 0) + b * 0.012, 0.006, 0.006, SmithyProps.IRON, 5)
		chain.rod("ferro", Vector3(0, -i * 0.075, 0) - b * 0.012, Vector3(0, -i * 0.075 - 0.08, 0) - b * 0.012, 0.006, 0.006, SmithyProps.IRON, 5)
	chain.lathe("ferro", [Vector2(0.0, -1.0), Vector2(0.1, -0.995), Vector2(0.1, -0.97), Vector2(0.0, -0.965)], SmithyProps.IRON, 8)
	chain.lathe("ferro", [Vector2(0.11, -0.76), Vector2(0.105, -0.755), Vector2(0.02, -0.68), Vector2(0.0, -0.67)], SmithyProps.IRON, 8)
	for i in 4:
		var a := PI / 4 + i * PI / 2
		chain.rod("ferro", Vector3(cos(a) * 0.092, -0.98, sin(a) * 0.092), Vector3(cos(a) * 0.092, -0.75, sin(a) * 0.092), 0.007, 0.007, SmithyProps.IRON, 5)
	_p.put(chain, Transform3D(Basis.IDENTITY, Vector3(1.3, H - 0.17, 0.55)))


## Armas de verdade do jogo, expostas na mesa.
func _displayed() -> void:
	var desk := Vector3(-HW + T + 0.48, 0.865, 1.0)
	var stand := SmithyProps.Piece.new()
	for z: float in [-0.22, 0.22]:
		stand.rod("madeira", Vector3(0, 0, z), Vector3(0, 0.17, z), 0.014, 0.011, Color(0.06, 0.02, 0.02), 8)
		stand.rod("madeira", Vector3(-0.05, 0.005, z), Vector3(0.05, 0.005, z), 0.014, 0.014, Color(0.06, 0.02, 0.02), 6)
	var sm := SmithyProps.single(stand)
	sm.position = desk + Vector3(-0.18, 0, 0)
	inner.add_child(sm)
	var list: Array = [[Samurai.KATANA, Vector3(-0.18, 0.185, 0.02), Basis(Vector3.UP, PI / 2) * Basis(Vector3.RIGHT, PI)]]
	var flat := {"kunai_classica": Vector3(0.12, 0.02, -0.5), "kunai_pequena": Vector3(0.12, 0.015, -0.3), "shuriken_4": Vector3(0.1, 0.012, 0.02), "shuriken_8": Vector3(0.14, 0.012, 0.22), "shuriken_gigante": Vector3(0.1, 0.02, 0.6)}
	for id: String in flat:
		list.append([Throwables.DIR + id + ".glb", flat[id], Basis(Vector3.UP, 0.3)])
	for q: Array in list:
		var n: Node3D = load(q[0]).instantiate()
		n.transform = Transform3D(q[2], desk + q[1])
		inner.add_child(n)
		for m: MeshInstance3D in n.find_children("*", "MeshInstance3D", true, false):
			m.visibility_range_end = 14.0
			m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF


# ------------------------------------------------------------------ fora

func _outside() -> void:
	var k := _k
	# placa com a bigorna
	var at := Vector3(-0.98, 3.05, HD + 0.95)
	var sign := SmithyProps.Piece.new()
	sign.rod("ferro", Vector3(0, 0.42, -0.95), Vector3(0, 0.42, 0.5), 0.02, 0.016, SmithyProps.IRON, 8)
	sign.rod("ferro", Vector3(0, -0.05, -0.93), Vector3(0, 0.42, -0.25), 0.014, 0.014, SmithyProps.IRON, 6)
	for z: float in [-0.28, 0.28]:
		sign.rod("ferro", Vector3(0, 0.28, z), Vector3(0, 0.42, z), 0.008, 0.008, SmithyProps.IRON, 5)
	sign.plate("madeira", [Vector2(-0.4, 0.28), Vector2(0.4, 0.28), Vector2(0.4, -0.2), Vector2(0, -0.34), Vector2(-0.4, -0.2)], 0.06, SmithyProps.ASH.darkened(0.25), 0.2, 0.02, Transform3D(Basis(Vector3.UP, PI / 2), Vector3.ZERO))
	for s: float in [-1.0, 1.0]:
		sign.plate("tinta", [Vector2(-0.1, -0.14), Vector2(0.1, -0.14), Vector2(0.06, -0.06), Vector2(0.06, 0.0), Vector2(0.14, 0.06), Vector2(0.14, 0.13), Vector2(-0.14, 0.13), Vector2(-0.29, 0.11), Vector2(-0.14, 0.05), Vector2(-0.06, 0.0), Vector2(-0.06, -0.06)], 0.012, Color(0.78, 0.56, 0.24), 0.0, 0.0,
			Transform3D(Basis(Vector3.UP, PI / 2), Vector3(s * 0.034, 0.03, 0)))
	_p.put(sign, Transform3D(Basis.IDENTITY, at))
	# lenha, barril e roda encostada
	for i in 9:
		var row := 0 if i < 4 else (1 if i < 7 else 2)
		var log_x: float = [i, i - 4, i - 7][row]
		k.xf = Transform3D(Basis(Vector3.RIGHT, PI / 2), Vector3(-4.0 + (log_x + row * 0.5) * 0.24 + 0.2, 0.0 + row * 0.2, HD + 0.2))
		k.cone(0.115, 0.115, 0.75, Vector3.ZERO, Color(0.34, 0.24, 0.16, 0.6).darkened(0.08 * (i % 3)), 8)
	k.xf = Transform3D.IDENTITY
	_solid(Vector3(1.2, 0.7, 0.8), Vector3(-3.55, 0.3, HD + 0.6))
	_barrel(Vector3(HW + 0.45, -0.1, 2.6))
	var wheel := SmithyProps.Piece.new()
	var ring: Array = []
	var rad: Array = []
	for i in 25:
		ring.append(Vector3(cos(TAU * i / 24.0) * 0.5, sin(TAU * i / 24.0) * 0.5, 0))
		rad.append(Vector2(0.035, 0.03))
	wheel.tubes.tube("madeira", ring, rad, [SmithyProps.ASH], 6)
	for i in 8:
		var d := Vector3(cos(TAU * i / 8.0), sin(TAU * i / 8.0), 0)
		wheel.rod("madeira", d * 0.08, d * 0.49, 0.024, 0.02, SmithyProps.ASH.darkened(0.1), 6)
	wheel.rod("ferro", Vector3(0, 0, -0.09), Vector3(0, 0, 0.09), 0.085, 0.075, SmithyProps.IRON, 10)
	_p.put(wheel, Transform3D(Basis(Vector3.UP, PI / 2) * Basis(Vector3.RIGHT, -0.22), Vector3(HW + 0.17, 0.42, 0.9)))


# ------------------------------------------------------------------ luz, som e movimento

func _lights() -> void:
	# as chamas usam pontos do mundo: este no fica na origem
	fires = Torches.new()
	fires.top_level = true
	var spots: Array = []
	for s: float in [-1.0, 1.0]:
		var p := Vector3(ARCH_X + s * 2.05 if s < 0.0 else HW - 0.12, 2.35, HD + 0.05)
		spots.append([Torches.wall(_torch_kit(), p, Vector3.BACK), 1.0])
	for i in 3:
		spots.append([HEARTH + Vector3(-0.42 + i * 0.4, 0.98, 0.0 + 0.1 * (i % 2)), [0.62, 0.85, 0.6][i]])
	spots.append([Vector3(1.3, H - 1.1, 0.55), 0.3])
	for q: Array in spots:
		fires.spots.append(global_transform * (q[0] as Vector3))
		fires.sizes.append(q[1])
	fires.follow = player
	add_child(fires)
	fires.global_transform = Transform3D.IDENTITY
	var iron := MeshInstance3D.new()
	iron.mesh = _torch_mesh.mesh()
	add_child(iron)
	_torch_mesh = null
	glow = OmniLight3D.new()
	glow.light_color = Color(1.0, 0.58, 0.3)
	glow.omni_range = 8.5
	glow.omni_attenuation = 1.1
	glow.position = HEARTH + Vector3(0.35, 1.35, 0.55)
	glow.shadow_enabled = true
	add_child(glow)
	lamp = OmniLight3D.new()
	lamp.light_color = Color(1.0, 0.86, 0.68)
	lamp.omni_range = 7.5
	lamp.omni_attenuation = 1.0
	lamp.light_energy = 2.3
	lamp.position = Vector3(1.6, 2.35, 1.0)
	add_child(lamp)
	roar = AudioStreamPlayer3D.new()
	roar.stream = load("res://assets/audio/loops/fogo.ogg")
	roar.bus = "Mundo"
	roar.unit_size = 2.5
	roar.max_distance = 16.0
	roar.volume_db = -6.0
	roar.position = HEARTH + Vector3.UP
	roar.autoplay = true
	add_child(roar)


var _torch_mesh: MeshKit
func _torch_kit() -> MeshKit:
	if _torch_mesh == null:
		_torch_mesh = MeshKit.new()
		_torch_mesh.mat = skin()
	return _torch_mesh


func _process(delta: float) -> void:
	var eye := get_viewport().get_camera_3d()
	var far := INF if eye == null else eye.global_position.distance_to(global_position)
	if eye == null:
		far = 0.0
	inner.visible = far < 60.0
	var near := far < 38.0
	glow.shadow_enabled = far < 16.0
	if near != smith.visible:
		smith.rest_now(not near)
		glow.visible = near
		lamp.visible = near
	if not near:
		return
	clock += delta
	_next_blow -= delta
	if _next_blow <= 0.0:  # sopra: a brasa aviva
		_next_blow = randf_range(5.0, 8.0)
		blow = 1.0
		_sound("fole", bellows.position, -12.0)
	blow = move_toward(blow, 0.0, delta / 1.5)
	bellows.scale.y = lerpf(1.0, 0.35, sin(blow * PI) if blow > 0.0 else 0.0)
	var k := 0.86 + 0.09 * sin(clock * 9.0) + 0.06 * sin(clock * 21.0 + 1.0) + 0.45 * sin(blow * PI)
	glow.light_energy = 3.4 * k
	coal_mat.set_shader_parameter("heat", 0.85 + 0.55 * sin(blow * PI))


func _sparks(at: Vector3) -> void:
	_sound("martelo", to_local(at), -5.0)
	for i in 2:
		FxBurst.spawn(self, "spark", at, Color(1.0, 0.6, 0.2), 0.7 + 0.3 * i)


## Som proprio: segue tocando com a loja aberta (jogo parado).
func _sound(id: String, at: Vector3, db := 0.0) -> void:
	var list: Array = Sfx.library().get(id, [])
	if list.is_empty() or not is_inside_tree():
		return
	var a := AudioStreamPlayer3D.new()
	a.stream = list.pick_random()
	a.bus = "Mundo"
	a.unit_size = 4.0
	a.max_distance = 30.0
	a.volume_db = db
	a.pitch_scale = randf_range(0.97, 1.03)
	a.position = at
	a.finished.connect(a.queue_free)
	add_child(a)
	a.play()
