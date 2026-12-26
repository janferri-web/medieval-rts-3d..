class_name Fresta
extends Node3D
## A Fresta da Muda, dos dois lados: na mata A22 de Rocca Bellavalle e na Pedra
## de Volta do vale. Atravessa quem entra andando no portal; a cavalo, no meio de
## uma luta ou com a vila em perigo, ele nao leva. No vale este no tambem cuida do
## que se examina e das passagens.

const AT := Vector2(-48.5, 84.0)  # as duas rochas, na mata (face para o poente)
const YAW := -PI / 2  # frente das rochas para -x, onde bate o sol
const FORK := Vector2(-43.0, 72.6)  # tronco em Y, na beira da trilha da margem
const OUT := Vector2(-53.4, 81.6)  # onde se reaparece: chao seco, fora do alcance da mao
const GLOW := Color(0.62, 0.95, 0.72)  # a luz que cobre a vista na travessia

var game: Game
var vale: ValeSerpentes
var portal: Portal
var going := false
var refused := false  # ja avisou; so volta a avisar depois de sair do vao
var label := ""
var time := 0.0
var leaves: Array[Node3D] = []
var hush := 0.0
var veil: ColorRect


# ------------------------------------------------------------------ na mata A22

static func frame(map: Valley) -> Transform3D:
	return Transform3D(Basis(Vector3.UP, YAW), Vector3(AT.x, map.ground(AT.x, AT.y) - 0.15, AT.y))


## Nenhuma arvore nasce no recanto nem no caminho ate ele.
static func clear(x: float, z: float) -> bool:
	var p := Vector2(x, z)
	if p.distance_to(AT) < 6.0 or p.distance_to(AT + Vector2(-8, -1)) < 9.0 or p.distance_to(FORK) < 3.0:
		return true
	return Geometry2D.get_closest_point_to_segment(p, FORK + Vector2(-2, 0), AT + Vector2(-4, -1)).distance_to(p) < 2.6 \
		or Geometry2D.get_closest_point_to_segment(p, Vector2(-5, 69.5), FORK + Vector2(0, -2.0)).distance_to(p) < 2.2


static func build(map: Abrigo) -> void:
	var at := frame(map)
	var made := ValeSerpentes.cleft()
	var root := Node3D.new()
	root.name = "FrestaDaMuda"
	map.add_child(root)
	var put := func(m: Mesh, xf: Transform3D, shade: bool) -> void:
		var mi := MeshInstance3D.new()
		mi.mesh = m
		mi.transform = xf
		mi.visibility_range_end = 95.0
		if not shade:
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		root.add_child(mi)
	put.call(made[0], at, true)
	for b: Array in made[1]:
		map._solid(at, b[1], b[0])
	put.call(ValeSerpentes.hung_skin(), at, true)
	Portal.put(root, Transform3D(at.basis, Vector3(at.origin.x, map.ground(at.origin.x, at.origin.z), at.origin.z)))
	# o tronco bifurcado
	var y := map.ground(FORK.x, FORK.y)
	var wood := ValeShapes.new()
	var leaf := ValeShapes.new()
	var bark := Color(0.4, 0.32, 0.24, 0.4)
	wood.tube(ValeShapes.curve([Vector3(0, -0.6, 0), Vector3(0.05, 0.8, 0), Vector3(0, 1.9, 0)], 3), ValeShapes.ramp(0.62, 0.46, 7), 10, bark, 0.12, 4)
	var rn := RandomNumberGenerator.new()
	rn.seed = 8
	for s: float in [-1.0, 1.0]:
		wood.tube(ValeShapes.curve([Vector3(0, 1.6, 0), Vector3(s * 0.95, 3.0, 0.1), Vector3(s * 2.0, 5.0, -0.1), Vector3(s * 2.7, 7.4, 0.2)], 4), ValeShapes.ramp(0.4, 0.13, 13), 8, bark, 0.12, 6 + int(s))
		for i in 4:
			leaf.puff(Vector3(s * (1.7 + i * 0.55), 6.0 + i * 0.7, sin(i * 2.0) * 1.2), 1.7, 11, 0.95, Color(0.3, 0.36, 0.12), Color(0.48, 0.45, 0.16), rn, Vector3(0, 6, 0))
	for i in 5:  # raizes
		var a := TAU * i / 5.0
		wood.tube([Vector3(sin(a) * 0.35, 0.5, cos(a) * 0.35), Vector3(sin(a) * 1.0, 0.1, cos(a) * 1.0), Vector3(sin(a) * 1.9, -0.25, cos(a) * 1.9)], [0.26, 0.18, 0.06], 6, bark, 0.1, i)
	put.call(leaf.add_to(wood.mesh(ValeMats.bark()), ValeMats.leaf()), Transform3D(Basis(Vector3.UP, 0.25), Vector3(FORK.x, y, FORK.y)), true)
	map._solid_round(Vector3(FORK.x, y, FORK.y), 0.6, 3.0)
	# folhas no pe das rochas e samambaias na sombra delas
	var litter := ValeShapes.litter(Color(0.42, 0.28, 0.12), Color(0.62, 0.42, 0.16))
	for q: Array in [[-0.6, 2.2, 1.6], [0.7, 2.9, 1.8], [-1.9, 2.6, 1.4], [2.4, 3.0, 1.6], [0.0, 4.2, 1.5], [1.4, 4.6, 1.3]]:
		var p: Vector3 = at * Vector3(q[0], 0, q[1])
		p.y = map.ground(p.x, p.z) + 0.01
		put.call(litter, Transform3D(Basis(Vector3.UP, q[0] * 3.0) * Basis.from_scale(Vector3.ONE * q[2]), p), false)
	var fern := ValeShapes.fern()
	for q: Array in [[-5.6, 0.6, 1.3], [-5.0, 2.5, 1.0], [6.3, 1.2, 1.2], [5.8, 2.9, 0.9], [-3.4, -2.2, 1.4], [3.8, -2.6, 1.3]]:
		var p: Vector3 = at * Vector3(q[0], 0, q[1])
		p.y = map.ground(p.x, p.z) - 0.04
		put.call(fern, Transform3D(Basis(Vector3.UP, q[1] * 2.0) * Basis.from_scale(Vector3.ONE * q[2]), p), false)
	map.arrivals["fresta"] = [Vector3(OUT.x, map.ground(OUT.x, OUT.y), OUT.y), atan2(FORK.x - OUT.x, FORK.y - OUT.y)]


# ------------------------------------------------------------------ durante o jogo

func _ready() -> void:
	process_priority = 20  # depois de quem limpa a mao: missao, bichos, procurados
	vale = game.valley as ValeSerpentes
	if vale:
		Serpentes.entered = true
		Serpentes.found = true
		vale.passages.opened.connect(_on_opened)
		portal = vale.portal
	else:
		portal = game.valley.get_node("FrestaDaMuda/Portal")
		_drift_leaves()
	if Game.door == "fresta" and Game.map in ["serpentes", "abrigo"] and not game.leaving:
		_veil(0.85)
		create_tween().tween_property(veil, "color:a", 0.0, 1.6).set_delay(0.5)


func _veil(a: float) -> void:
	if veil == null:
		veil = ColorRect.new()
		veil.set_anchors_preset(Control.PRESET_FULL_RECT)
		veil.mouse_filter = Control.MOUSE_FILTER_IGNORE
		game.hud.add_child(veil)
	veil.color = Color(GLOW, a)


func _process(delta: float) -> void:
	time += delta
	hush -= delta
	if vale:
		game.near_act = Callable()  # neste mapa ninguem mais cuida da mao
	var act: Array = [] if going or game.leaving else _hand()
	var now := ""
	if not act.is_empty() and not game.near_act.is_valid():
		game.near_act = act[1]
		now = act[0]
	if now != label:
		if now != "" or game.controls.use_label == label:
			game.controls.use_label = now
			game.controls.queue_redraw()
		label = now
	if not going and not game.leaving:
		_gate()
	if vale:
		_walk()
	else:
		_leaves_step()


## Por que nao da para atravessar agora ("" = da).
func block() -> String:
	if game.player.is_dead():
		return "..."
	if game.player.riding.horse:
		return "O cavalo não entra. Desça primeiro."
	if Story.fighting() or Story.due():
		return "Agora não. A vila precisa de você."
	if game.save_block() != "" or (game.wanted and (game.wanted.busy() or is_instance_valid(game.wanted.target) and game.wanted.target.global_position.distance_to(game.player.global_position) < 45.0)):
		return "Não com alguém por perto."
	return ""


func _near(p: Vector3, r: float) -> bool:
	var d := game.player.global_position - p
	return absf(d.y) < 1.6 and Vector2(d.x, d.z).length() < r


func _hand() -> Array:
	var p := game.player
	if p.state != Player.State.MOVE or not p.is_on_floor() or p.is_dead():
		return []
	if vale == null:
		return []
	if _near(ValeSerpentes.ALTAR, 2.6):
		return ["Examinar", _look.bind(ValeSerpentes.ALTAR + Vector3.UP, "Um pergaminho enrolado em pele antiga. Há nomes escritos nele, e um espaço vazio.\nAinda não é hora.")]
	if _near(ValeSerpentes.SHELTER + Vector3(-1.5, 0, 0.6), 1.9):
		return ["Examinar", _look_post]
	if not Serpentes.tail_gone and _near(_socket(), 2.0):
		return ["Examinar", _look.bind(_socket() + Vector3.UP * 0.6, "Duas cavidades na pedra, do feitio de escamas. Estão vazias.")]
	for id: String in ["V5", "V6"]:
		if _near(ValeSerpentes.RESTS[id], 1.9):
			return ["Descansar", _rest_at.bind(id)]
	return []


func _socket() -> Vector3:
	return Vector3(ValeSerpentes.SOCKET.x, vale.ground(ValeSerpentes.SOCKET.x, ValeSerpentes.SOCKET.y), ValeSerpentes.SOCKET.y)


func tell(text: String, seconds := 6.0) -> void:
	game.help.text = text
	game.help.modulate.a = 1.0
	game.help_time = seconds


## O mesmo gesto do jogo de pegar coisas, sem tirar nada do lugar.
func _touch(at: Vector3, low: bool, then: Callable) -> void:
	game.player.pick_up(at, low, func() -> void: pass, func() -> Node3D:
		then.call()
		return null)


## De perto pela primeira vez: conta o que ve e anota no diario. Dentro do vao:
## atravessa.
func _gate() -> void:
	var p := game.player
	if vale == null and not Serpentes.found and not p.is_dead() and _near(portal.global_position, 7.0):
		Serpentes.found = true
		tell("Uma serpente morde a própria cauda. Dentro do anel, a luz gira para longe daqui.\nAnotado no Inventário, em Missões: a Fresta da Muda.", 8.0)
		game.sound.sfx.ui("ui_equip")
	if not portal.holds(p.global_position):
		refused = false
	elif not refused:
		cross()


func cross() -> void:
	var why := block()
	if why != "":
		refused = true
		tell(why, 3.5)
		game.sound.sfx.ui("ui_deny")
		return
	going = true
	portal.flash()
	game.rig.add_shake(0.2)
	game.sound.sfx.at("magia", portal.global_position + Vector3.UP * 1.5, 0.0, 0.6)
	_veil(0.0)
	var to := "abrigo" if vale else "serpentes"
	var tw := create_tween()
	tw.tween_property(veil, "color:a", 1.0, 0.45)
	tw.tween_callback(func():
		if game.player.is_dead() or game.leaving:
			veil.color.a = 0.0
			going = false
			return
		game._travel(to, "fresta"))


# ------------------------------------------------------------------ na mata: as folhas

func _drift_leaves() -> void:
	var m := ValeShapes.new()
	for q: Vector3 in [Vector3(0, 0, -1), Vector3(0.55, 0.15, -0.1), Vector3(0, 0, 1), Vector3(-0.55, 0.15, -0.1)]:
		m.vert(q * 0.13, Vector3.UP, ValeShapes.lin(Color(0.68, 0.44, 0.15)), Vector2.ZERO)
	m.ix.append_array([0, 1, 2, 0, 2, 3])
	var made := m.mesh(ValeMats.plant())
	for i in 3:
		var mi := MeshInstance3D.new()
		mi.mesh = made
		mi.visible = false
		add_child(mi)
		leaves.append(mi)


## Tres folhas secas correm para dentro da fresta quando ele chega perto.
func _leaves_step() -> void:
	var at := frame(game.valley)
	var close := game.player.global_position.distance_to(at.origin) < 13.0
	const LAP := 6.5
	var t := fmod(time, LAP)
	for i in leaves.size():
		var f := (t - i * 0.45) / 2.6
		leaves[i].visible = close and f > 0.0 and f < 1.0
		if not leaves[i].visible:
			continue
		var e := f * f * (3.0 - 2.0 * f)
		var p: Vector3 = at * Vector3((0.9 - i * 0.8) * (1.0 - e) - 0.02, 0, lerpf(4.6 + i * 0.4, 0.05, e))
		p.y = game.valley.ground(p.x, p.z) + 0.07 + 0.12 * absf(sin(f * 13.0 + i)) + 1.1 * smoothstep(0.7, 1.0, f)
		leaves[i].global_transform = Transform3D(Basis(Vector3.UP, f * 9.0 + i) * Basis(Vector3.RIGHT, sin(f * 11.0)), p)
	if close and t < 0.2 and hush <= 0.0:
		hush = LAP - 1.0
		game.sound.sfx.at("twig", at * Vector3(0, 0.3, 2.5), -9.0, 1.7)
		game.sound.sfx.at("fauna_vibora", at * Vector3(0, 0.6, 0.6), -12.0, 0.8)


# ------------------------------------------------------------------ no vale

func _look(at: Vector3, text: String) -> void:
	_touch(at, false, func(): tell(text, 7.0))


func _look_post() -> void:
	_touch(ValeSerpentes.SHELTER + Vector3(-1.5, 1.3, 0.6), false, func():
		Serpentes.seen[Serpentes.ABRIGO] = true
		tell("Um poste de treino, riscado de golpes. A marca no alto é a do seu clã.\nAlguém treinou aqui há muito tempo.", 8.0))


func _rest_at(id: String) -> void:
	_touch(ValeSerpentes.RESTS[id], true, func():
		Serpentes.rest = id
		game.player.cure()
		game.player._set_hp(Player.MAX_HP)
		game.sound.sfx.ui("respawn")
		tell("Você descansou. Se cair, volta para cá.", 4.0))


## Repousos alcancados, lugares visitados e a cauda.
func _walk() -> void:
	var p := game.player.global_position
	for id: String in ValeSerpentes.RESTS:
		if id > Serpentes.rest and _near(ValeSerpentes.RESTS[id], 3.5):
			Serpentes.rest = id
	var r: Vector3 = ValeSerpentes.RESTS[Serpentes.rest]
	vale.start = Vector2(r.x * 0.2, r.z + (1.6 if Serpentes.rest != "V1" else 0.0))
	for q: Array in [[Serpentes.POCOS, "V3", "Uma pedra correu do lugar. Abriu um atalho de volta à clareira."], [Serpentes.RAIZES, "V4", "As raízes se afastaram. Abriu um atalho de volta à clareira."]]:
		if not Serpentes.seen.has(q[0]) and _near(ValeSerpentes.SPOTS[q[1]], 5.0):
			Serpentes.seen[q[0]] = true
			vale.passages.open(q[0], 2.6)
			tell(q[2], 6.0)
			_scrape(vale.passages.parts[q[0]][0].global_position)
	if not Serpentes.tail_gone and Serpentes.both() and (_near(ValeSerpentes.SPOTS["V2"], 7.0) or _near(ValeSerpentes.TAIL, 8.0)):
		Serpentes.tail_gone = true
		vale.passages.open("cauda", 6.5)
		game.rig.add_shake(0.5)
		tell("A faixa branca se move. Não era pedra.", 6.0)
		_scrape(ValeSerpentes.TAIL)


func _scrape(at: Vector3) -> void:
	game.sound.sfx.at("rubble", at, 3.0, 0.7)
	game.sound.sfx.at("slam", at, -6.0, 0.6)


func _on_opened(_id: String) -> void:
	game.rig.add_shake(0.25)
