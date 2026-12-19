class_name CapimPerto
extends Node3D
## Capim perto da câmera (ambiente.json → capim): uma MultiMesh por espécie, em volta da câmera, que
## se refaz a cada 4 m andados. As posições saem de um hash da célula do mundo, então o capim não
## "anda" quando a janela se move. Na borda do raio as touceiras encolhem (o fade barato, sem
## transparência). Fora: água, células bloqueadas e a faixa das trilhas.
## `folhas()` cria as folhas caindo (ambiente.json → folhasCaindo) com CPUParticles3D.

const PECAS := {
	"grass": "res://assets/cenario/vegetacao/grass_0.glb",
	"flowers": "res://assets/cenario/vegetacao/flowers_0.glb",
	"fern": "res://assets/cenario/vegetacao/fern_0.glb",
}
const MAT_CHAO := "res://assets/cenario/vegetacao/veg_ground.tres"
## passo (m) que a câmera anda antes de refazer o capim
const PASSO := 4.0

var T                       # sim/jornada/terreno.gd
var raio := 24.0
var densidade := 1.0
var escala := Vector2(0.7, 1.3)
var por_m2 := {"grass": 3.5, "flowers": 0.25, "fern": 0.12}
var trilhas: Array = []     # [[Vector2, Vector2], ...] segmentos das trilhas (regiao.json → trilhas)
var largura_trilha := 1.6
var _mm := {}               # espécie → MultiMesh
var _centro := Vector2(INF, INF)

## `C` = ambiente.json → capim; `regiao` = regiao.json (trilhas).
## `Q` = perfil de qualidade do celular (vazio no PC): capimRaio e capimDensidade.
func configurar(terreno, C: Dictionary, regiao: Dictionary, celular: bool, Q: Dictionary = {}) -> void:
	T = terreno
	raio = float(C.get("raioCelular", 16.0) if celular else C.get("raio", 24.0))
	densidade = float(C.get("densidadeCelular", 0.45) if celular else C.get("densidade", 1.0))
	raio = float(Q.get("capimRaio", raio))
	densidade = float(Q.get("capimDensidade", densidade))
	var e: Array = C.get("escala", [0.7, 1.3])
	escala = Vector2(float(e[0]), float(e[1]))
	if C.get("densidadePorM2") is Dictionary:
		por_m2 = C.densidadePorM2
	largura_trilha = 1.6
	for k in regiao.get("trilhas", {}):
		var pts: Array = regiao.trilhas[k]
		for i in range(pts.size() - 1):
			trilhas.append([Vector2(pts[i].x, pts[i].z), Vector2(pts[i + 1].x, pts[i + 1].z)])
	var mat: Material = load(MAT_CHAO) if ResourceLoader.exists(MAT_CHAO) else null
	for esp in C.get("especies", ["grass"]):
		if not PECAS.has(esp) or not ResourceLoader.exists(PECAS[esp]):
			continue
		var malha := _malha(PECAS[esp])
		if malha == null:
			continue
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = malha
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = mm
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		if mat != null and esp == "grass":
			mi.material_override = mat
		add_child(mi)
		_mm[esp] = mm

static func _malha(caminho: String) -> Mesh:
	var ps: PackedScene = load(caminho)
	if ps == null:
		return null
	var n := ps.instantiate()
	var ms := n.find_children("*", "MeshInstance3D", true, false)
	var m: Mesh = ms[0].mesh if ms.size() > 0 else null
	n.free()
	return m

func _perto_trilha(p: Vector2) -> bool:
	for s in trilhas:
		var a: Vector2 = s[0]
		var b: Vector2 = s[1]
		if absf(p.x - a.x) > 40.0 and absf(p.x - b.x) > 40.0:
			continue
		var ab := b - a
		var u := clampf((p - a).dot(ab) / maxf(1e-4, ab.length_squared()), 0.0, 1.0)
		if p.distance_to(a + ab * u) < largura_trilha:
			return true
	return false

static func _hash(i: int, j: int, k: int) -> float:
	var h := (i * 73856093) ^ (j * 19349663) ^ (k * 83492791)
	h = (h ^ (h >> 13)) * 1274126177
	return float(h & 0xffff) / 65535.0

## Refaz o capim se a câmera andou mais de PASSO metros.
func atualizar(cam_pos: Vector3) -> void:
	if T == null:
		return
	var c := Vector2(cam_pos.x, cam_pos.z)
	if c.distance_to(_centro) < PASSO:
		return
	_centro = c
	var k := 0
	for esp in _mm:
		k += 1
		var dens: float = float(por_m2.get(esp, 0.5)) * densidade
		if dens <= 0.0:
			continue
		var lado := 1.0 / sqrt(dens)
		var n := ceili(raio / lado)
		var gi := floori(c.x / lado)
		var gj := floori(c.y / lado)
		var xs: Array[Transform3D] = []
		for dj in range(-n, n + 1):
			for di in range(-n, n + 1):
				var i := gi + di
				var j := gj + dj
				var p := Vector2((i + _hash(i, j, k)) * lado, (j + _hash(j, i, k + 7)) * lado)
				var d := p.distance_to(c)
				if d > raio:
					continue
				if T.bloqueado(p.x, p.y) or not is_nan(T.aguaEm(p.x, p.y)) or _perto_trilha(p):
					continue
				# fade: encolhe nos últimos 30 % do raio
				var f := 1.0 - smoothstep(raio * 0.7, raio, d)
				var s := lerpf(escala.x, escala.y, _hash(i, j, k + 3)) * f
				if s < 0.05:
					continue
				var b := Basis(Vector3.UP, _hash(i, j, k + 5) * TAU).scaled(Vector3.ONE * s)
				xs.append(Transform3D(b, Vector3(p.x, float(T.alturaEm(p.x, p.y)) - 0.02, p.y)))
		var mm: MultiMesh = _mm[esp]
		mm.instance_count = xs.size()
		for q in xs.size():
			mm.set_instance_transform(q, xs[q])

## Folhas caindo (ambiente.json → folhasCaindo): um CPUParticles3D por área, no máximo `teto` no total.
static func folhas(pai: Node, amb: Dictionary, celular: bool, teto_celular := 120) -> int:
	var total := 0
	for F in amb.get("folhasCaindo", []):
		var q := int(F.get("quantidadeCelular", 60) if celular else F.get("quantidade", 200))
		if celular:
			q = mini(q, teto_celular - total)
		if q <= 0:
			break
		total += q
		var c: Array = F.get("centro", [0, 0, 0])
		var p := CPUParticles3D.new()
		p.name = "Folhas"
		p.amount = q
		p.lifetime = 9.0
		p.preprocess = 9.0
		p.position = Vector3(float(c[0]), float(c[1]) + float(F.get("altura", 14.0)), float(c[2]))
		p.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
		var r := float(F.get("raio", 25.0))
		p.emission_box_extents = Vector3(r, 1.0, r)
		p.direction = Vector3(0.6, -1.0, 0.4)
		p.spread = 25.0
		p.gravity = Vector3(0.3, -0.9, 0.2)
		p.initial_velocity_min = 0.2
		p.initial_velocity_max = 0.6
		p.angular_velocity_min = -180.0
		p.angular_velocity_max = 180.0
		p.angle_max = 360.0
		var quad := QuadMesh.new()
		var t := float(F.get("tamanho", 0.11))
		quad.size = Vector2(t, t * 0.7)
		var m := StandardMaterial3D.new()
		m.albedo_color = Color(0.78, 0.22, 0.1) if str(F.get("cor", "red")) == "red" else Color(0.75, 0.6, 0.2)
		m.cull_mode = BaseMaterial3D.CULL_DISABLED
		m.roughness = 0.9
		quad.material = m
		p.mesh = quad
		p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		p.visibility_aabb = AABB(Vector3(-r - 4, -30, -r - 4), Vector3(2 * r + 8, 34, 2 * r + 8))
		pai.add_child(p)
	return total
