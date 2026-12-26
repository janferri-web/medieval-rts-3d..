class_name WantedBoard
extends Node3D
## O quadro da guarda, do lado de fora da prefeitura, sob a torre do relogio: ate
## tres cartazes, a folha de regras, a escrivaninha com o livro de capa vinho e o
## oficial de dia. No mercado, uma copia do cartaz de Dario aponta para ca.

const AT := Vector2(54.6, -28.05)  # meio do quadro, encostado na torre
const DESK := Vector2(51.5, -27.45)
const OFFICER := Vector2(50.35, -27.35)
const HOURS := [7.0, 19.0]  # quando o oficial esta na mesa
const SLOTS := [-0.42, 0.36, 1.14]

var scene: WantedScene
var spots := {}  # vaga do quadro -> Node3D
var officer: Node3D
var body: Samurai
var fish_copy: Node3D
var matrix: Node3D
var _state := ""


func _ready() -> void:
	name = "QuadroDaGuarda"
	var wood := WantedProps.WOOD
	var p := SmithyProps.Piece.new()
	for x: float in [-1.72, 1.72]:
		p.rod("madeira", Vector3(x, -0.3, 0), Vector3(x, 2.55, 0), 0.06, 0.055, wood, 8)
	for i in 6:
		WantedProps._box(p, Vector3(0, 0.98 + i * 0.235, 0.0), Vector3(3.36, 0.225, 0.05), wood.lightened(0.05 + 0.03 * (i % 2)))
	for y: float in [0.84, 2.28]:
		WantedProps._box(p, Vector3(0, y, 0.02), Vector3(3.5, 0.08, 0.1), wood.darkened(0.2))
	for s: float in [-1.0, 1.0]:  # telhadinho
		p.plate("madeira", WantedProps._rect(3.9, 0.46), 0.035, WantedProps.WINE.lightened(0.07) if s > 0 else wood, 0.0, 0.0, Transform3D(Basis(Vector3.RIGHT, -s * 0.95), Vector3(0, 2.52, s * 0.17)))
	WantedProps._box(p, Vector3(0, 2.66, 0), Vector3(3.95, 0.07, 0.09), wood.darkened(0.2))
	var frame := SmithyProps.single(p)
	frame.position = scene.ground(AT)
	frame.visibility_range_end = 90.0
	add_child(frame)
	_solid(frame.position + Vector3(0, 1.4, 0), Vector3(3.5, 2.8, 0.2))
	var rules := _poster_text(Vector2(0.62, 0.92), "REGRAS DA GUARDA\n\nReconheça antes de levantar a mão.\n\nEntregue vivo: vale mais.\n\nTraga o recibo à mesa. O livro está sempre aberto.", 34)
	rules.position = frame.position + Vector3(-1.2, 1.56, 0.032)
	add_child(rules)
	_desk()
	_copy()


func _solid(at: Vector3, size: Vector3) -> void:
	var b := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	var s := BoxShape3D.new()
	s.size = size
	cs.shape = s
	b.add_child(cs)
	b.position = at
	add_child(b)


## Escrivaninha estreita: o livro, barbante e o sinete sobre um pano.
func _desk() -> void:
	var p := SmithyProps.Piece.new()
	var wood := WantedProps.WOOD.lightened(0.04)
	for x: float in [-0.5, 0.5]:
		for z: float in [-0.2, 0.2]:
			p.rod("madeira", Vector3(x, 0, z), Vector3(x * 0.96, 0.92, z * 0.9), 0.028, 0.034, wood, 7)
	WantedProps._box(p, Vector3(0, 0.95, 0), Vector3(1.16, 0.05, 0.52), wood)
	WantedProps._box(p, Vector3(0, 0.84, 0.2), Vector3(0.98, 0.14, 0.03), wood.darkened(0.15))
	# livro aberto em cima da capa
	WantedProps._box(p, Vector3(-0.12, 0.985, 0.02), Vector3(0.62, 0.025, 0.4), WantedProps.WINE, 0.0, "couro")
	for s: float in [-1.0, 1.0]:
		p.plate("couro", WantedProps._rect(0.285, 0.36), 0.03, WantedProps.PAPER.lightened(0.1), 0.0, 0.0, Transform3D(Basis(Vector3.BACK, s * 0.07) * Basis(Vector3.RIGHT, -PI / 2), Vector3(-0.12 + s * 0.146, 1.012, 0.02)))
		for i in 5:
			WantedProps._box(p, Vector3(-0.12 + s * 0.146, 1.031 + s * 0.0, -0.1 + i * 0.055), Vector3(0.19, 0.004, 0.008), WantedProps.INK, 0.0, "couro")
	p.rod("couro", Vector3(0.36, 0.975, 0.12), Vector3(0.36, 1.03, 0.12), 0.045, 0.045, WantedProps.ROPE, 12)  # barbante
	WantedProps._box(p, Vector3(0.4, 0.98, -0.08), Vector3(0.24, 0.008, 0.2), Color(0.55, 0.52, 0.46), 0.2, "couro")
	p.rod("ferro", Vector3(0.4, 0.985, -0.08), Vector3(0.4, 1.0, -0.08), 0.032, 0.032, Color(0.5, 0.35, 0.14), 14)
	p.lathe("madeira", [Vector2(0.0, 1.0), Vector2(0.014, 1.001), Vector2(0.012, 1.05), Vector2(0.024, 1.08), Vector2(0.0, 1.1)].map(func(v: Vector2) -> Vector2: return v), wood.darkened(0.3), 10)
	var m := SmithyProps.single(p)
	m.position = scene.ground(DESK)
	m.visibility_range_end = 60.0
	add_child(m)
	_solid(m.position + Vector3(0, 0.5, 0), Vector3(1.1, 1.0, 0.5))


## A copia do mercado, junto a venda de peixes. Nada de sinos: retrato e seta.
func _copy() -> void:
	fish_copy = _wanted_poster("LP01", true)
	var m: Transform3D = (scene.valley as Abrigo).built.get("mercado", Transform3D.IDENTITY)
	fish_copy.transform = m * Transform3D(Basis(Vector3.UP, PI / 2), Vector3(6.0, 1.72, 0.0))
	add_child(fish_copy)


static func _paper(w: float, h: float, fold := false) -> MeshInstance3D:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_normal(Vector3.BACK)
	var c := 0.13 if fold else 0.0
	var pts := [Vector2(-w / 2, -h / 2), Vector2(w / 2 - c, -h / 2), Vector2(w / 2, -h / 2 + c), Vector2(w / 2, h / 2), Vector2(-w / 2, h / 2)]
	st.set_color(Color(0.83, 0.75, 0.57))
	for t: Array in [[0, 2, 1], [0, 3, 2], [0, 4, 3]]:
		for i: int in t:
			st.add_vertex(Vector3(pts[i].x, pts[i].y, 0))
	if fold:  # a dobra do canto
		st.set_color(Color(0.58, 0.5, 0.36))
		for q: Vector3 in [Vector3(w / 2 - c, -h / 2, 0.002), Vector3(w / 2 - c * 1.02, -h / 2 + c, 0.02), Vector3(w / 2, -h / 2 + c, 0.002)]:
			st.add_vertex(q)
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.roughness = 0.95
	var n := MeshInstance3D.new()
	n.mesh = st.commit()
	n.material_override = m
	n.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	n.visibility_range_end = 45.0
	return n


static func _line(text: String, px: int, w: float, at: Vector3, font := "forte") -> Label3D:
	var l := Label3D.new()
	l.font = Inventory.font(font)
	l.font_size = px
	l.pixel_size = 0.001
	l.width = w * 1000.0
	l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	l.modulate = Color(0.12, 0.06, 0.05)
	l.outline_size = 0
	l.text = text
	l.position = at
	l.visibility_range_end = 16.0
	return l


func _poster_text(size: Vector2, text: String, px: int) -> Node3D:
	var n := _paper(size.x, size.y)
	n.add_child(_line(text, px, size.x - 0.08, Vector3(0, 0, 0.004), "texto"))
	return n


func _wanted_poster(id: String, copy := false) -> Node3D:
	var c: Dictionary = Wanted.CASES[id]
	var n := _paper(0.68, 0.98, id == "LP01")
	n.add_child(_line("PROCURADO" if not c["name"] in ["Lena", "Vera"] else "PROCURADA", 74, 0.66, Vector3(0, 0.415, 0.004)))
	var pic := WantedBook.portrait(id)
	if pic:
		var q := QuadMesh.new()
		q.size = Vector2(0.46, 0.575)
		var m := StandardMaterial3D.new()
		m.albedo_texture = pic
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		m.roughness = 0.95
		q.material = m
		var f := MeshInstance3D.new()
		f.mesh = q
		f.position = Vector3(0, 0.08, 0.003)
		f.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		f.visibility_range_end = 45.0
		n.add_child(f)
	n.add_child(_line(c["name"], 66, 0.6, Vector3(-0.02, -0.26, 0.004)))
	n.add_child(_line("Procure o quadro da prefeitura, sob a torre" if copy else "Grau %s   %d moedas" % [c["grade"], c["pay"]], 32 if copy else 40, 0.5, Vector3(-0.03, -0.37 if copy else -0.36, 0.004), "texto"))
	return n


## Troca os cartazes: so ordens publicadas e ainda abertas, tres por vez.
func refresh() -> void:
	var list := Wanted.ORDER.filter(func(id: String) -> bool: return (Wanted.published(id) or id == "LP01") and not Wanted.registered(id))
	var now := ",".join(list) + "|" + str(Wanted.registered("LP06"))
	if now == _state:
		return
	_state = now
	for n: Node3D in spots.values():
		n.queue_free()
	spots.clear()
	for i in mini(list.size(), 3):
		var n := _wanted_poster(list[i])
		n.position = scene.ground(AT) + Vector3(SLOTS[i], 1.56, 0.032)
		n.rotation.z = [0.012, -0.018, 0.01][i]
		add_child(n)
		spots[i] = n
	fish_copy.visible = not Wanted.registered("LP01")
	if Wanted.registered("LP06") and matrix == null:  # a matriz, presa na parede
		matrix = WantedProps.build("matriz_parede")
		matrix.position = scene.ground(DESK) + Vector3(-0.1, 0.35, -0.72)
		add_child(matrix)


## O oficial trabalha de dia; em dia de torneio o corpo dele esta na arena.
func on_duty() -> bool:
	return Game.hour > HOURS[0] and Game.hour < HOURS[1] and not Tourney.festive() and not Tourney.live()


func _process(_delta: float) -> void:
	var at := scene.ground(OFFICER)
	var d := scene.player.global_position.distance_to(at)
	var want := on_duty() and d < 52.0
	if officer == null and want and (d > 22.0 or not scene.in_view(at) or d < 1.0):
		officer = Node3D.new()
		body = Samurai.new()
		body.model_path = "res://assets/characters/enemies/torneio_arbitro/torneio_arbitro.glb"
		body.anims_path = "res://assets/animations/enemy_torneio_raul.res"
		body.with_sheath = false
		body.weapon_path = ""
		officer.add_child(body)
		officer.position = at
		add_child(officer)
		body.play("Idle", 0.0, 0.85)
		officer.rotation.y = 0.4
	elif officer != null and not want and (d > 52.0 or not scene.in_view(at)) and not scene.talk.visible and not scene.book.visible:
		officer.queue_free()
		officer = null
		body = null


## O que a mao faz junto ao quadro e a mesa.
func hand(p: Vector3) -> Array:
	if officer and scene._reach(p, OFFICER, 1.9) and Wanted.opened and _officer_news():
		return ["Falar com o oficial", _officer_talk]
	if scene._reach(p, DESK + Vector2(0, 0.7), 1.5):
		return ["Apresentar à guarda" if not Wanted.waiting().is_empty() else "Abrir o livro", open.bind("mesa")]
	if scene._reach(p, AT + Vector2(0, 0.9), 2.1):
		return ["Ler o quadro", open.bind("quadro")]
	var q := fish_copy.global_position
	if fish_copy.visible and Vector2(p.x - q.x, p.z - q.z).length() < 1.9 and absf(p.y - q.y) < 2.5 and not Wanted.opened:
		return ["Ler o cartaz", func() -> void: scene.tell("“Procurado: Dário, ladrão de redes. Procure o quadro da prefeitura, sob a torre do relógio.”", 7.0)]
	return ["", Callable()]


func open(where: String) -> void:
	scene.book.open(where, officer != null)


func _officer_news() -> bool:
	return Wanted.published("LP06") and not Wanted.knows("LP06", "fala") and not Wanted.ended("LP06")


func _officer_talk() -> void:
	if Wanted.clue("LP06", "fala"):
		scene._noted("LP06")
	scene._open_talk("fala", Wanted.CASES["LP06"]["talk"][1], [["sair", "Entendi", "", true, true]], "Oficial")
