class_name TourneyCrowd
extends Node3D
## Publico da arena. Nenhum espectador tem IA, colisao, navegacao ou sombra.
## Cada setor e uma malha so (figuras simples ja posadas) e o movimento vem do
## shader; uns poucos destaques tem esqueleto e clipes curtos. Um controlador so
## escolhe as reacoes. Nunca entra em game.targets: a mira nao os enxerga.

const DIR := "res://assets/torneio/plateia/"
const LOOKS := ["artesa", "carregador", "mercadora", "pescador", "guarda", "camponesa", "moleiro", "viuva", "ferreiro", "menina", "monge", "taverneiro"]
## De que corpo do elenco vem o esqueleto (e os movimentos) de cada um.
const BASE := {"artesa": "mara", "carregador": "nilo", "mercadora": "lia", "pescador": "nilo", "guarda": "rosa", "camponesa": "mara",
	"moleiro": "bento", "viuva": "raul", "ferreiro": "martim", "menina": "mara", "monge": "raul", "taverneiro": "martim"}
const SMALL := {"menina": 0.8}  # crianca
const SIT := ["Sitting_Idle", "Sitting_Talking"]
const STAND := ["Idle_Rail", "Idle"]
const SEATS := 8  # por fila e setor
## A canela da figura sentada fica na origem dela: o raio e o da beirada do assento.
## setor: [angulo do meio, [raio, altura do assento, passo angular, sentado?] por fila]
const SECTORS := [
	[PI - 0.5, [[9.06, 0.6, 0.073, true], [10.36, 1.2, 0.064, true], [12.35, 1.8, 0.055, false]]],
	[PI + 0.5, [[9.06, 0.6, 0.073, true], [10.36, 1.2, 0.064, true], [12.35, 1.8, 0.055, false]]],
	[0.25, [[9.5, 0.46, 0.068, true], [10.55, 0.94, 0.0615, true]]],
	[-0.75, [[9.5, 0.46, 0.068, true], [10.55, 0.94, 0.0615, true]]],
]
const HIP := 0.47  # altura do assento na figura sentada
## reacao -> [prioridade, som, volume dB, forca do gesto, segundos, bracos no alto?]
const REACT := {
	"saudacao": [2, "torcida_palmas", -4.0, 0.35, 1.8, false],
	"defesa": [3, "torcida_oh", 0.0, 0.4, 1.0, false],
	"pesado": [3, "torcida_ai", 0.0, 0.45, 0.9, false],
	"apontar": [4, "torcida_oh", -3.0, 0.5, 1.4, true],
	"imitar": [4, "torcida_palmas", 0.0, 0.5, 1.8, false],
	"virada": [5, "torcida_viva", 2.0, 0.9, 2.2, true],
	"vitoria": [6, "torcida_viva", 0.0, 0.8, 2.4, true],
	"silencio": [7, "", 0.0, 0.0, 0.6, false],
	"campeao": [8, "torcida_festa", 2.0, 1.0, 4.2, true],
	"titulo": [8, "torcida_festa", 3.0, 1.0, 4.6, true],
}
const SHADER := """
shader_type spatial;
render_mode diffuse_lambert, specular_disabled, cull_disabled;
uniform sampler2D faces : source_color, filter_linear_mipmap;
uniform vec4 cheer = vec4(0.0);  // forca, bracos no alto, relogio, murmurio
instance uniform float sector = 0.0;
uniform vec4 force = vec4(0.0);  // por setor
uniform vec4 up = vec4(0.0);
varying vec3 dim;
// COLOR: r = braco (0 ombro .. 1 mao), g = altura do tronco, b = lado; UV2 = [figura, giro]
void vertex() {
	int s = int(sector + 0.5);
	float f = force[s];
	float who = UV2.x;
	float t = TIME * (4.6 + 1.6 * fract(who * 7.3)) + who * 6.28;
	float mine = step(fract(who * 3.7), 0.35 + f * 0.75) * f;  // nem todos reagem igual
	vec3 right = vec3(cos(UV2.y), 0.0, -sin(UV2.y));
	vec3 front = vec3(sin(UV2.y), 0.0, cos(UV2.y));
	vec3 pivot = CUSTOM0.xyz;
	float raise = COLOR.r * mine * (up[s] > 0.5 ? 1.9 + 0.35 * sin(t) : 0.55 + 0.25 * sin(t * 1.9));
	vec3 d = VERTEX - pivot;
	float z = dot(d, front);
	float y = d.y;
	float c = cos(raise);
	float k = sin(raise);
	VERTEX += front * (z * c - y * k - z) + vec3(0.0, z * k + y * c - y, 0.0);
	// palmas: as maos se encontram na frente
	VERTEX -= right * (COLOR.b - 0.5) * COLOR.r * mine * (1.0 - step(0.5, up[s])) * 0.16 * (0.5 + 0.5 * sin(t * 2.6));
	float sway = COLOR.g * (0.012 * sin(TIME * (0.7 + 0.5 * fract(who * 5.1)) + who * 40.0) + mine * 0.03 * sin(t));
	VERTEX += right * sway + front * COLOR.g * mine * 0.07;
	VERTEX.y += mine * COLOR.g * 0.05 * abs(sin(t * 0.9)) * step(0.5, up[s]);
}
void fragment() {
	ALBEDO = texture(faces, UV).rgb;
	ROUGHNESS = 0.95;
	if (!FRONT_FACING) { NORMAL = -NORMAL; }
}
"""

static var batch := "malha"  # "malha" (uma por setor) ou "multimesh" (so para medir)

var game: Game
var salt := 0
var shown := 0
var sectors: Array[Node3D] = []
var stars: Array = []  # destaques: Samurai
var mat: ShaderMaterial
var murmur: AudioStreamPlayer3D
var murmur_goal := 0.6
var force := Vector4.ZERO
var ups := Vector4.ZERO
var plan: Array = []  # [segundos, setor, forca, bracos, duracao]
var fade := [0.0, 0.0, 0.0, 0.0]
var now_rank := -1
var rest := 0.0
var clock := 0.0
var log_: Array = []  # [tempo, reacao] para testes
var _jobs: Array = []
var _parts := {}


## Quantos cabem agora: a qualidade decide; nunca muda no meio de uma luta.
static func budget(phase: int) -> int:
	return (Tourney.rules.crowd_high if rich() else Tourney.rules.crowd_low)[clampi(phase, 0, 2)]


static func rich() -> bool:
	return Quality.level in [Quality.ALTA, Quality.AUTOMATICA]


func _ready() -> void:
	name = "Torcida"
	mat = ShaderMaterial.new()
	mat.shader = Shaders.of(SHADER)
	var tex := DIR + ("atlas.png" if rich() else "atlas_eco.png")
	if ResourceLoader.exists(tex):
		mat.set_shader_parameter("faces", load(tex))
	if ResourceLoader.exists("res://assets/audio/loops/torcida.ogg"):
		murmur = AudioStreamPlayer3D.new()
		var s := (load("res://assets/audio/loops/torcida.ogg") as AudioStream).duplicate() as AudioStreamOggVorbis
		s.loop = true
		murmur.stream = s
		murmur.bus = "Ambiente"
		murmur.unit_size = 9.0
		murmur.max_distance = 45.0
		murmur.volume_db = -40.0
		add_child(murmur)
		murmur.global_position = Vector3(TourneyShow.MID.x, 17.5, TourneyShow.MID.y)
		murmur.play.call_deferred(randf() * 8.0)


## Lugares ocupados nesta fase. Quem ja estava continua no mesmo lugar.
## Devolve por setor: [[aparencia, sentado?, transformacao, numero], ...]
static func seating(valley: Node, seed_: int, total: int) -> Array:
	var out: Array = []
	for s in SECTORS.size():
		var r := RandomNumberGenerator.new()
		r.seed = hash("%d|%d" % [seed_, s])
		var rows: Array = SECTORS[s][1]
		var spots: Array = []
		for row in rows.size():
			for i in SEATS:
				spots.append([row, i, r.randf() * 0.8 + row * 0.45])
		var n := total / SECTORS.size() + (1 if s < total % SECTORS.size() else 0)
		spots.sort_custom(func(a: Array, b: Array) -> bool: return a[2] < b[2])
		var taken := {}
		var list: Array = []
		for k in spots.size():  # sorteia todos os lugares; so os primeiros n aparecem
			var e: Array = spots[k]
			var row: Array = rows[e[0]]
			var look := r.randi() % LOOKS.size()
			for _t in LOOKS.size():  # vizinhos diferentes
				var clash := false
				for d: Vector2i in [Vector2i(0, -1), Vector2i(0, 1), Vector2i(-1, 0), Vector2i(1, 0), Vector2i(0, 2), Vector2i(0, -2)]:
					clash = clash or taken.get(Vector2i(e[0], e[1]) + d, -1) == look
				if not clash:
					break
				look = (look + 5) % LOOKS.size()
			taken[Vector2i(e[0], e[1])] = look
			var a: float = float(SECTORS[s][0]) + (e[1] - (SEATS - 1) / 2.0) * float(row[2]) + r.randf_range(-0.008, 0.008)
			var turn := a + PI + r.randf_range(-0.16, 0.16)
			var size := r.randf_range(0.95, 1.04) * float(SMALL.get(LOOKS[look], 1.0))
			if k >= n:
				continue
			var p := Vector3(TourneyShow.MID.x, 0, TourneyShow.MID.y) + TourneyYard.dir(a) * float(row[0])
			p.y = _base(valley, s, a, float(row[0])) + float(row[1])
			if row[3]:
				p += TourneyYard.dir(a) * 0.05
				p.y -= HIP * size
			list.append([look, row[3], Transform3D(Basis(Vector3.UP, turn).scaled(Vector3.ONE * size), p), turn, r.seed % 97 + k * 0.137])
		out.append(list)
	return out


## A pedra parte do nivel da arena; os bancos, do chao embaixo deles.
static func _base(valley: Node, s: int, a: float, r: float) -> float:
	if s < 2:
		return (valley.built["arena"] as Transform3D).origin.y
	var p: Vector3 = TourneyYard.dir(a) * r
	return valley.ground(TourneyShow.MID.x + p.x, TourneyShow.MID.y + p.z)


func fill(phase: int, seed_: int, waiting := false) -> void:
	if not ResourceLoader.exists(DIR + LOOKS[0] + ".res"):
		return
	var total := budget(phase)
	if waiting:
		murmur_goal = 0.45
	if seed_ == salt and total == shown:
		return
	salt = seed_
	shown = total
	_clear()
	var seats := seating(game.valley, seed_, total)
	var n_stars: int = Tourney.rules.stars_high if rich() else Tourney.rules.stars_low
	for i in n_stars:  # o destaque ocupa o lugar de uma figura do lote
		var s := i % 4
		var list: Array = seats[s]
		_star(list[0], s)  # o primeiro sorteado e quase sempre da fila da frente
		list.remove_at(0)
	for s in seats.size():
		var hold := Node3D.new()
		add_child(hold)
		sectors.append(hold)
		_jobs.append([s, seats[s], hold])


func _clear() -> void:
	_jobs.clear()
	for n: Node in sectors:
		n.queue_free()
	for e: Array in stars:
		(e[0] as Node).queue_free()
	sectors.clear()
	stars.clear()


func count() -> int:
	return shown


func _figure(look: int, seated: bool) -> ArrayMesh:
	var p: String = DIR + LOOKS[look] + ("" if seated else "_pe") + ".res"
	if not _parts.has(p):
		_parts[p] = load(p)
	return _parts[p]


## Junta as figuras de um setor numa malha so (um setor por quadro).
func _merge(s: int, list: Array, hold: Node3D) -> void:
	var v := PackedVector3Array()
	var nn := PackedVector3Array()
	var uv := PackedVector2Array()
	var uv2 := PackedVector2Array()
	var col := PackedColorArray()
	var piv := PackedFloat32Array()
	var ix := PackedInt32Array()
	for e: Array in list:
		var arr := _figure(e[0], e[1]).surface_get_arrays(0)
		var t: Transform3D = e[2]
		var from := v.size()
		var vv: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
		v.append_array(t * vv)
		nn.append_array(Transform3D(t.basis.orthonormalized(), Vector3.ZERO) * (arr[Mesh.ARRAY_NORMAL] as PackedVector3Array))
		uv.append_array(arr[Mesh.ARRAY_TEX_UV])
		col.append_array(arr[Mesh.ARRAY_COLOR])
		var tag := PackedVector2Array()
		tag.resize(vv.size())
		tag.fill(Vector2(fposmod(float(e[4]), 1.0), e[3]))
		uv2.append_array(tag)
		var pv: PackedFloat32Array = arr[Mesh.ARRAY_CUSTOM0]
		for i in vv.size():
			var q := t * Vector3(pv[i * 4], pv[i * 4 + 1], pv[i * 4 + 2])
			piv.append_array([q.x, q.y, q.z, 0.0])
		for i: int in arr[Mesh.ARRAY_INDEX] as PackedInt32Array:
			ix.append(from + i)
	if v.is_empty():
		return
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_NORMAL] = nn
	arr[Mesh.ARRAY_TEX_UV] = uv
	arr[Mesh.ARRAY_TEX_UV2] = uv2
	arr[Mesh.ARRAY_COLOR] = col
	arr[Mesh.ARRAY_CUSTOM0] = piv
	arr[Mesh.ARRAY_INDEX] = ix
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr, [], {}, Mesh.ARRAY_CUSTOM_RGBA_FLOAT << Mesh.ARRAY_FORMAT_CUSTOM0_SHIFT)
	m.surface_set_material(0, mat)
	var mi := MeshInstance3D.new()
	mi.mesh = m
	_dress(mi, s)
	hold.add_child(mi)


## Alternativa medida: um MultiMesh por figura e setor.
func _multi(s: int, list: Array, hold: Node3D) -> void:
	var by := {}
	for e: Array in list:
		var k := Vector2i(e[0], int(e[1]))
		if not by.has(k):
			by[k] = []
		by[k].append(e[2])
	for k: Vector2i in by:
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = _figure(k.x, k.y == 1)
		mm.instance_count = by[k].size()
		for i in by[k].size():
			mm.set_instance_transform(i, by[k][i])
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = mm
		mi.material_override = mat
		_dress(mi, s)
		hold.add_child(mi)


func _dress(mi: GeometryInstance3D, s: int) -> void:
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.set_instance_shader_parameter("sector", float(s))
	mi.extra_cull_margin = 0.6
	mi.visibility_range_end = 60.0


## Corpo com esqueleto de uma das figuras (a mesma malha leve dos lotes).
static func body(b: Samurai, look: String) -> void:
	b.model_path = DIR + "plateia_%s.glb" % look
	b.anims_path = "res://assets/animations/enemy_torneio_%s.res" % BASE[look]
	b.more_anims = "res://assets/animations/arena_torneio_%s.res" % BASE[look]
	b.with_sheath = false
	b.weapon_path = ""


## Destaque: o mesmo rosto com esqueleto, clipes curtos, sem sombra.
func _star(e: Array, s: int) -> void:
	var b := Samurai.new()
	body(b, LOOKS[e[0]])
	add_child(b)
	b.transform = e[2]
	var mi: MeshInstance3D = b.model.find_children("*", "MeshInstance3D", true, false)[0]
	var m := StandardMaterial3D.new()
	m.albedo_texture = mat.get_shader_parameter("faces")
	m.roughness = 0.95
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	mi.set_surface_override_material(0, m)
	for g: GeometryInstance3D in b.find_children("*", "GeometryInstance3D", true, false):
		g.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var idle: String = "Sitting_Idle" if e[1] else "Idle_Rail"
	b.play(idle, 0.0, randf_range(0.85, 1.1))
	if e[1]:  # o clipe senta mais alto que a figura parada
		b.position.y += HIP - _hip_of(b)
	stars.append([b, idle, s, float(e[4])])


func _hip_of(b: Samurai) -> float:
	b.anim.seek(0.2, true)
	return b.skeleton.get_bone_global_pose(b.skeleton.find_bone("Hips")).origin.y - 0.1


# ------------------------------------------------------------------ reacoes

func _process(delta: float) -> void:
	if not _jobs.is_empty():
		var j: Array = _jobs.pop_front()
		if batch == "malha":
			_merge(j[0], j[1], j[2])
		else:
			_multi(j[0], j[1], j[2])
	clock += delta
	rest -= delta
	if rest <= 0.0:
		now_rank = -1
	for i in range(plan.size() - 1, -1, -1):
		var e: Array = plan[i]
		e[0] -= delta
		if e[0] > 0.0:
			continue
		force[e[1]] = e[2]
		ups[e[1]] = 1.0 if e[3] else 0.0
		fade[e[1]] = e[4]
		for st: Array in stars:
			if st[2] == e[1] and e[2] > 0.3:
				_star_react(st, e[3], e[4])
		plan.remove_at(i)
	for s in 4:
		fade[s] = float(fade[s]) - delta
		if fade[s] < 0.0:
			force[s] = move_toward(force[s], 0.0, delta * 1.6)
	mat.set_shader_parameter("force", force)
	mat.set_shader_parameter("up", ups)
	if murmur:
		var want := linear_to_db(maxf(murmur_goal, 0.001)) - 10.0
		murmur.volume_db = move_toward(murmur.volume_db, want, delta * 26.0)


func _star_react(st: Array, high: bool, secs: float) -> void:
	var b: Samurai = st[0]
	b.play("Idle_Rail_Call" if high and st[1] == "Idle_Rail" else ("Sitting_Talking" if st[1] == "Sitting_Idle" else "Saudacao"), 0.25, 1.15)
	get_tree().create_timer(secs, false).timeout.connect(func():
		if is_instance_valid(b):
			b.play(st[1], 0.35))


## Uma reacao de cada vez; so uma mais importante interrompe. `at` = onde foi.
func react(kind: String, at := Vector3.INF) -> bool:
	var d: Array = REACT[kind]
	var rank: int = d[0]
	if rank <= now_rank and rest > 0.0:
		return false
	if rank >= 6:
		plan.clear()  # a vitoria cala o que vinha antes
	now_rank = rank
	rest = Tourney.rules.react_gap if rank < 5 else float(d[4])
	log_.append([clock, kind])
	var mid := Vector3(TourneyShow.MID.x, 17.0, TourneyShow.MID.y)
	for s in 4:
		var wait: float = 0.05 + s * 0.11 if kind == "virada" else 0.1 + 0.1 * ((s * 7 + salt) % 4)
		if at != Vector3.INF:  # quem esta perto reage antes
			wait = clampf(0.1 + (mid + TourneyYard.dir(SECTORS[s][0]) * 10.0).distance_to(at) * 0.016, 0.1, 0.4)
		plan.append([wait * (2.6 if kind == "virada" else 1.0), s, d[3], d[5], d[4]])
	if kind == "silencio":
		murmur_goal = 0.04
		return true
	if d[1] != "" and game.sound:
		var from := at if at != Vector3.INF else mid
		var out := from - mid
		out.y = 0.0
		if out.length() < 1.0:
			out = TourneyYard.dir(SECTORS[(salt + rank) % 4][0])
		# a voz vem da arquibancada, nunca de cima dos lutadores
		game.sound.sfx.at(d[1], mid + out.normalized() * 10.5, d[2])
	if rank >= 6:
		murmur_goal = 0.9
	return true


## O primeiro toque da final cala a arena.
func hush(all: bool) -> void:
	murmur_goal = 0.03 if all else 0.35
	plan.clear()
	force = Vector4.ZERO


## A luta comecou: volta um murmurio baixo.
func settle_down() -> void:
	murmur_goal = 0.35
