class_name TourneyYard
extends Node3D
## O que o torneio poe na arena que ja existe: sino, quadro das placas, mesa do
## escrivao, corda do circulo, bancos e panos do dia. Nao muda muro, entrada,
## arquibancada nem escada; no dia comum so ficam o quadro, a mesa e o sino.

const WINE := Color(0.36, 0.07, 0.11, 1.0)
const INDIGO := Color(0.09, 0.12, 0.3, 1.0)
const OAK := Color(0.2, 0.13, 0.08, 0.6)
const ROPE := Color(0.56, 0.45, 0.27, 1.0)
const BRONZE := Color(0.5, 0.34, 0.14, 1.0)
const PAPER := Color(0.8, 0.74, 0.6, 1.0)
const BELL := Vector2(1.03, 10.9)  # [angulo, raio] em volta do meio da arena
const BOARD := Vector2(1.36, 12.75)
const TABLE := Vector2(1.38, 10.1)
const JUDGE := Vector2(0.97, 9.0)
const BENCHES := [0.25, -0.75]  # angulo do meio de cada lance de bancos
const BENCH_R := [9.7, 10.75]
const BENCH_H := [0.46, 0.94]

var game: Game
var day: Node3D  # so no dia do torneio
var last: Node3D  # so na final
var bell: MeshInstance3D
var judge: Samurai
var plates: Array[MeshInstance3D] = []
var top_l: Label3D
var fixed: Label3D
var swing := 0.0
var step_t := -1.0
var judge_at := Vector3.ZERO
var judge_back := 0.0
var _shown := ""


static func dir(a: float) -> Vector3:
	return Vector3(sin(a), 0, cos(a))


func spot(a: float, r: float) -> Vector3:
	var p := Vector3(TourneyShow.MID.x, 0, TourneyShow.MID.y) + dir(a) * r
	p.y = game.valley.ground(p.x, p.z)
	return p


func _ready() -> void:
	name = "PatioTorneio"
	_bell()
	_board()
	refresh()


func _mesh(k: MeshKit, parent: Node3D, shadow := true) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = k.mesh()
	mi.visibility_range_end = 70.0
	if not shadow:
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	return mi


func _kit() -> MeshKit:
	var k := MeshKit.new()
	k.mat = MapMaterials.village(MapMaterials.build())
	return k


func _solid(parent: Node3D, t: Transform3D, size: Vector3, p: Vector3) -> void:
	var b := StaticBody3D.new()
	b.collision_layer = 1
	b.collision_mask = 0
	var cs := CollisionShape3D.new()
	var s := BoxShape3D.new()
	s.size = size
	cs.shape = s
	b.add_child(cs)
	b.transform = t * Transform3D(Basis.IDENTITY, p)
	parent.add_child(b)


## Cavalete de carvalho com o sino de bronze.
func _bell() -> void:
	var at := Transform3D(Basis(Vector3.UP, BELL.x + PI), spot(BELL.x, BELL.y))
	var k := _kit()
	k.xf = at
	for s: float in [-0.72, 0.72]:
		k.box(Vector3(0.16, 2.5, 0.16), Vector3(s, 1.25, 0), OAK)
		k.box(Vector3(0.18, 0.14, 1.1), Vector3(s, 0.07, 0), OAK.darkened(0.2))
		for z: float in [-0.3, 0.3]:
			k.box(Vector3(0.09, 0.75, 0.09), Vector3(s, 0.4, z), OAK.darkened(0.1))
	k.box(Vector3(2.0, 0.17, 0.2), Vector3(0, 2.5, 0), OAK.lightened(0.05))
	k.box(Vector3(1.4, 0.09, 0.09), Vector3(0, 0.5, 0), OAK)
	for s: float in [-0.72, 0.72]:  # corda nas emendas
		k.cone(0.13, 0.13, 0.16, Vector3(s, 2.3, 0), ROPE, 8)
	_mesh(k, self)
	_solid(self, at, Vector3(1.8, 2.5, 0.5), Vector3(0, 1.25, 0))
	var b := _kit()
	var prof := [[0.36, -0.78], [0.33, -0.7], [0.27, -0.55], [0.235, -0.35], [0.215, -0.2], [0.17, -0.11], [0.06, -0.08]]
	for i in prof.size() - 1:
		b.cone(prof[i][0], prof[i + 1][0], prof[i + 1][1] - prof[i][1], Vector3(0, prof[i][1], 0), BRONZE.lightened(0.08 if i % 2 else 0.0), 18)
	b.cone(0.37, 0.37, 0.035, Vector3(0, -0.8, 0), BRONZE.darkened(0.3), 18)
	b.cone(0.05, 0.05, 0.1, Vector3(0, -0.08, 0), ROPE, 6)
	bell = _mesh(b, self)
	bell.transform = at * Transform3D(Basis.IDENTITY, Vector3(0, 2.42, 0))


## Quadro: campeao de cada modalidade em cima, ultimos vencedores embaixo.
func _board() -> void:
	var at := Transform3D(Basis(Vector3.UP, BOARD.x + PI), spot(BOARD.x, BOARD.y))
	var k := _kit()
	k.xf = at
	for s: float in [-1.12, 1.12]:
		k.box(Vector3(0.13, 2.7, 0.13), Vector3(s, 1.35, 0), OAK)
	k.box(Vector3(2.2, 1.5, 0.07), Vector3(0, 1.62, 0), OAK.lightened(0.1))
	k.box(Vector3(2.5, 0.12, 0.42), Vector3(0, 2.72, 0.05), OAK.darkened(0.15))
	k.box(Vector3(2.2, 0.05, 0.12), Vector3(0, 1.62, 0.06), OAK.darkened(0.2))
	k.box(Vector3(0.62, 0.4, 0.012), Vector3(-0.72, 0.66, 0.045), PAPER)  # aviso preso embaixo
	k.box(Vector3(1.24, 0.17, 0.02), Vector3(0.36, 0.68, 0.045), BRONZE)  # placa fixa de quem venceu as tres
	_mesh(k, self)
	_solid(self, at, Vector3(2.4, 2.7, 0.25), Vector3(0, 1.35, 0))
	for i in 7:  # tres titulares e quatro vencedores: as mesmas placas, so trocam o rosto
		var q := MeshInstance3D.new()
		var quad := QuadMesh.new()
		quad.size = Vector2(0.52, 0.52) if i < 3 else Vector2(0.4, 0.4)
		q.mesh = quad
		q.transform = at * Transform3D(Basis.IDENTITY, Vector3(-0.68 + i * 0.68, 1.98, 0.05) if i < 3 else Vector3(-0.78 + (i - 3) * 0.52, 1.27, 0.05))
		q.visibility_range_end = 26.0
		q.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(q)
		plates.append(q)
	top_l = _sign(at * Transform3D(Basis.IDENTITY, Vector3(0, 2.36, 0.07)), 22, Color(0.92, 0.82, 0.6))
	fixed = _sign(at * Transform3D(Basis.IDENTITY, Vector3(0.36, 0.68, 0.062)), 17, Color(0.12, 0.08, 0.04))
	# mesa do escrivao com as placas do dia
	var ta := Transform3D(Basis(Vector3.UP, TABLE.x + PI), spot(TABLE.x + 0.1, TABLE.y))
	var t := _kit()
	t.xf = ta
	t.box(Vector3(1.3, 0.06, 0.62), Vector3(0, 0.76, 0), OAK.lightened(0.08))
	for x: float in [-0.55, 0.55]:
		for z: float in [-0.22, 0.22]:
			t.box(Vector3(0.07, 0.74, 0.07), Vector3(x, 0.37, z), OAK)
	t.box(Vector3(0.34, 0.02, 0.26), Vector3(-0.3, 0.8, 0.05), PAPER, 0.2)
	t.cone(0.035, 0.03, 0.07, Vector3(0.05, 0.79, -0.12), Color(0.08, 0.08, 0.1, 1.0), 8)
	for i in 4:
		t.box(Vector3(0.17, 0.022, 0.12), Vector3(0.38, 0.8 + i * 0.024, 0.02), OAK.lightened(0.25 - 0.04 * i), 0.12 * i)
	_mesh(t, self)
	_solid(self, ta, Vector3(1.3, 0.8, 0.62), Vector3(0, 0.4, 0))


func _sign(t: Transform3D, px: int, col: Color) -> Label3D:
	var l := Label3D.new()
	l.font = Inventory.font("titulo")
	l.font_size = px * 3
	l.pixel_size = 0.0013
	l.modulate = col
	l.outline_size = 0
	l.transform = t
	l.visibility_range_end = 18.0
	add_child(l)
	return l


## Rostos do quadro conforme a memoria da arena.
func refresh() -> void:
	var now := str(Tourney.champs) + str(Tourney.past) + str(Tourney.champion) + str(Tourney.next_edition()) + str(Game.day)
	if now == _shown:
		return
	_shown = now
	for i in 7:
		var who := ""
		if i < 3:
			who = Tourney.champs[Tourney.MODES.keys()[i]]["who"]
		elif i - 3 < Tourney.past.size():
			who = Tourney.past[i - 3]["who"]
		_face(plates[i], who)
	var n := Tourney.next_edition()
	var d := Tourney.date_of(n) - Game.day
	top_l.text = "%s: %s" % ["Hoje" if d <= 0 else ("Amanhã" if d == 1 else "Dia %d" % Tourney.date_of(n)), Tourney.MODES[Tourney.mode_of(n)]["name"]]
	fixed.text = "Você, " + Tourney.TITLE if Tourney.champion else ""


func _face(q: MeshInstance3D, who: String) -> void:
	var tex := Look.portrait(who) as AtlasTexture
	q.visible = tex != null and who != ""
	if not q.visible:
		return
	var m := StandardMaterial3D.new()
	m.albedo_texture = tex.atlas
	var s := tex.atlas.get_size()
	m.uv1_scale = Vector3(tex.region.size.x / s.x, tex.region.size.y / s.y, 1)
	m.uv1_offset = Vector3(tex.region.position.x / s.x, tex.region.position.y / s.y, 0)
	m.roughness = 0.8
	q.material_override = m


## A placa do campeao entra no quadro na hora da entrega.
func seat_plate(who: String, _held: bool) -> void:
	refresh()
	var q: MeshInstance3D = plates[3]
	_face(q, who)
	var home := q.position
	q.position = home + Vector3.UP * 0.35 + (spot(0, 0) - home).normalized() * 0.3
	var tw := create_tween()
	tw.tween_property(q, "position", home, 0.7).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	tw.tween_callback(func(): game.sound.sfx.at("madeira", home, -4.0))


# ------------------------------------------------------------------ dia de torneio

func festive(on: bool) -> void:
	refresh()
	game.valley.set_meta("torneio", on)
	var posts: Node3D = game.valley.get_meta("bonecos_arena", null)
	if posts:  # os bonecos de treino saem do caminho dos bancos
		posts.visible = not on
		for c in posts.find_children("*", "CollisionShape3D", true, false):
			(c as CollisionShape3D).set_deferred("disabled", on)
	if on == (day != null):
		return
	if not on:
		day.queue_free()
		day = null
		last = null
		judge = null
		return
	day = Node3D.new()
	add_child(day)
	var k := _kit()
	_ring(k)
	_benches(k)
	for a: float in [1.75 - 0.2, 1.75 + 0.2]:  # panos na entrada, do lado da rua
		_flag(k, a, 15.2, WINE if a < 1.75 else INDIGO)
	for e: Array in [[0.78, WINE], [-0.25, INDIGO], [-1.3, WINE]]:
		_flag(k, e[0], 12.9, e[1])
	_mesh(k, day)
	last = Node3D.new()
	last.visible = false
	day.add_child(last)
	var f := _kit()
	for e: Array in [[2.08, INDIGO], [-2.05, WINE]]:
		_flag(f, e[0], 11.6, e[1])
	_mesh(f, last)
	judge = Samurai.new()
	judge.model_path = "res://assets/characters/enemies/%s/%s.glb" % [Look.body_of("arbitro"), Look.body_of("arbitro")]
	judge.anims_path = "res://assets/animations/enemy_%s.res" % Look.moves_of("arbitro")
	judge.more_anims = "res://assets/animations/arena_%s.res" % Look.moves_of("arbitro")
	judge.with_sheath = false
	judge.weapon_path = ""
	day.add_child(judge)
	judge.play("Idle", 0.0, 0.8)
	judge_at = spot(JUDGE.x, JUDGE.y)
	judge.position = judge_at
	judge.rotation.y = JUDGE.x + PI


func _flag(k: MeshKit, a: float, r: float, col: Color) -> void:
	k.xf = Transform3D(Basis(Vector3.UP, a + PI), spot(a, r))
	k.box(Vector3(0.08, 4.4, 0.08), Vector3(0, 2.2, 0), OAK)
	k.box(Vector3(1.0, 0.06, 0.06), Vector3(0.44, 4.2, 0), OAK)
	k.box(Vector3(0.8, 2.3, 0.02), Vector3(0.5, 3.0, 0), col)
	for s: float in [-1.0, 1.0]:
		k.tri(Vector3(0.1, 1.85, 0.0), Vector3(0.9, 1.85, 0.0), Vector3(0.5, 1.5, 0.0), Vector3(0, 0, s), col)
	for i in 3:  # os tres sinos
		k.cone(0.1, 0.05, 0.17, Vector3(0.5, 3.55 - i * 0.55, 0.0), BRONZE.lightened(0.15), 8)
	k.xf = Transform3D.IDENTITY


## Corda baixa em volta da luta e a areia batida no centro.
func _ring(k: MeshKit) -> void:
	var r := Tourney.rules.ring + 0.55
	var n := 20
	for i in n:
		var a := TAU * i / n
		var b := TAU * (i + 1) / n
		var p := spot(a, r)
		k.box(Vector3(0.09, 0.62, 0.09), p + Vector3.UP * 0.31, OAK, a)
		if absf(angle_difference((a + b) / 2.0, 1.75)) < 0.2:
			continue  # a passagem
		var q := spot(b, r)
		var m := (p + q) / 2.0 + Vector3.UP * 0.42
		for seg: Array in [[p + Vector3.UP * 0.54, m], [m, q + Vector3.UP * 0.54]]:
			var u: Vector3 = seg[1] - seg[0]
			k.xf = Transform3D(Basis.looking_at(u.normalized(), Vector3.UP), (seg[0] + seg[1]) / 2.0)
			k.box(Vector3(0.05, 0.05, u.length()), Vector3.ZERO, ROPE)
			k.xf = Transform3D.IDENTITY
	var rnd := RandomNumberGenerator.new()
	rnd.seed = 5
	for i in 26:  # pegadas e sulcos
		var a := rnd.randf() * TAU
		var p := spot(a, sqrt(rnd.randf()) * 6.5)
		var turn := rnd.randf() * TAU
		for s: float in [-0.09, 0.09]:
			k.box(Vector3(0.1, 0.008, 0.26), p + Basis(Vector3.UP, turn) * Vector3(s, 0.012, s * 2.2), Color(0.36, 0.3, 0.24, 1.0), turn)


func _benches(k: MeshKit) -> void:
	for mid: float in BENCHES:
		for row in 2:
			var r: float = BENCH_R[row]
			var h: float = BENCH_H[row]
			for i in 4:  # modulos de 1,3 m
				var a := mid + (i - 1.5) * 1.3 / r
				var t := Transform3D(Basis(Vector3.UP, a + PI), spot(a, r))
				k.xf = t
				k.box(Vector3(1.28, 0.07, 0.42), Vector3(0, h - 0.035, 0), OAK.lightened(0.12))
				for x: float in [-0.5, 0.5]:
					k.box(Vector3(0.1, h - 0.07, 0.34), Vector3(x, (h - 0.07) / 2.0, 0), OAK)
				if row == 1:  # onde apoiam os pes
					k.box(Vector3(1.28, 0.06, 0.36), Vector3(0, 0.45, 0.42), OAK)
				k.xf = Transform3D.IDENTITY
				_solid(day, t, Vector3(1.28, h, 0.44), Vector3(0, h / 2.0, 0))


## -1 = manha de treino ou espera; 0 a 2 = fase.
func level(phase: int) -> void:
	if last:
		last.visible = phase == 2


# ------------------------------------------------------------------ sino e arbitro

func toll() -> void:
	swing = 1.0
	game.sound.sfx.at("sino_arena", bell.global_position)


func _process(delta: float) -> void:
	if swing > 0.0:
		swing = maxf(swing - delta * 0.5, 0.0)
		bell.basis = Basis(Vector3.UP, BELL.x + PI) * Basis(Vector3.RIGHT, sin((1.0 - swing) * 22.0) * 0.16 * swing)
	if judge and step_t >= 0.0:  # um passo para tras antes de soltar a luta
		step_t = minf(step_t + delta / 0.6, 1.0)
		var want := judge_at + dir(JUDGE.x) * 0.7 * judge_back
		judge.position = judge.position.lerp(want, step_t)
		if step_t >= 1.0:
			step_t = -1.0


func referee_ready(released: bool) -> void:
	if judge == null:
		return
	judge_back = 1.0 if released else 0.0
	step_t = 0.0
	judge.play("Shield_OneShot" if released else "Idle", 0.2, 0.9)
	if released:
		get_tree().create_timer(0.9, false).timeout.connect(func():
			if is_instance_valid(judge):
				judge.play("Idle", 0.3, 0.8))


func referee_call(side: int) -> void:
	if judge == null or not is_inside_tree():
		return
	judge.rotation.y = JUDGE.x + PI + 0.35 * side
	judge.play("Saudacao", 0.2)
	get_tree().create_timer(1.6, false).timeout.connect(func():
		if is_instance_valid(judge):
			judge.play("Idle", 0.3, 0.8)
			judge.rotation.y = JUDGE.x + PI)


# ------------------------------------------------------------------ cerimonia

func hero_spot() -> Vector3:
	return spot(1.17, 9.9)


func hero_yaw() -> float:
	var d := spot(BOARD.x, BOARD.y) - hero_spot()
	return atan2(d.x, d.z)


## O quadro, o escrivao e o vencedor no mesmo quadro de camera.
func aim_ceremony(cam: Camera3D) -> void:
	var at := spot(BOARD.x - 0.09, 6.6) + Vector3.UP * 1.75
	cam.position = at
	cam.look_at(spot(BOARD.x - 0.04, BOARD.y) + Vector3.UP * 1.0)
