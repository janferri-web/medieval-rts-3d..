class_name WantedScene
extends Node3D
## Livro dos Procurados na vila: as pistas pelo chao, as testemunhas, um alvo por
## vez, reconhecer, abordar, prender e o recibo. O que fica sabido e guardado mora
## em Wanted; o quadro da prefeitura e a WantedBoard; as paginas, a WantedBook.

const HAND := 2.1  # alcance da mao
const NEAR := 62.0  # daqui o alvo entra em cena
const AWAY := 85.0  # daqui sai
const LOOK := 1.5  # s de olho no gesto para reconhecer
const TIE := 1.0  # s para prender
const LOOK_FAR := 26.0

## Pistas no mundo: [ordem, o que e, lugar (x, z), rumo, objeto, rotulo, fala].
const CLUES := [
	["LP01", "alt", Vector2(-36.5, -2.9), 180.0, "cavalete", "Examinar", ""],
	["LP01", "prova", Vector2(-48.6, -6.6), 20.0, "rede", "Examinar", ""],
	["LP02", "alt", Vector2(54.6, -22.6), 0.0, "envelope", "Examinar", ""],
	["LP02", "prova", Vector2(63.9, -28.2), 200.0, "tubo", "Examinar", ""],
	["LP03", "aviso", Vector2(58.3, -28.35), 0.0, "aviso", "Ler", "“Passagem livre pela ponte, na ida e na volta. A guarda.”"],
	["LP03", "recibo", Vector2(-2.4, -4.4), 40.0, "recibo", "Examinar", "Um recibo rasgado: “Travessia, número 17. Pago.” Quem cobraria por uma passagem que é livre?"],
	["LP03", "prova", Vector2(8.6, -15.4), -70.0, "mesa", "Examinar", ""],
	["LP04", "feixe", Vector2(-47.4, -57.0), 0.0, "feixe", "Examinar", "Flechas de treino da arena. As penas foram aparadas com lâmina, num corte reto."],
	["LP04", "haste", Vector2(5.4, 70.6), 180.0, "haste", "Examinar", "Uma haste presa à cerca e duas penas claras, com um entalhe branco ao lado. Corte reto, de lâmina."],
	["LP04", "prova", Vector2(11.0, 76.0), 150.0, "malote", "Examinar", ""],
	["LP05", "alt", Vector2(-49.0, -51.6), 180.0, "boneco", "Examinar", ""],
	["LP05", "prova", Vector2(-59.6, -48.0), 180.0, "tira", "Examinar", ""],
	["LP06", "fardos", Vector2(60.6, -5.4), 0.0, "fardos", "Examinar", "Seis fardos com o anel azul do armazém. Nem sinal do sétimo."],
	["LP06", "nota", Vector2(-55.4, -4.2), 60.0, "nota", "Examinar", "Recibo do moinho: “Recebidos sete fardos.” O armazém só mandou seis."],
	["LP06", "prova", Vector2(-56.6, -6.4), 90.0, "matriz", "Examinar", ""],
]
## Quem viu alguma coisa: ordem, corpo, lugar, rumo, das x as y horas, gesto.
const WITNESS := {
	"Nilo": ["LP01", "torneio_nilo", Vector2(-33.6, -4.4), 200.0, 5.5, 20.5, "Idle"],
	"Lia": ["LP02", "torneio_lia", Vector2(51.4, -21.4), 30.0, 5.5, 19.0, "Idle"],
	"Rosa": ["LP03", "torneio_rosa", Vector2(-4.7, -14.0), 90.0, 6.0, 19.0, "Idle"],
	"Ina": ["LP04", "torneio_ina", Vector2(-66.0, -114.0), 160.0, 5.0, 20.0, "Idle"],
	"Raul": ["LP05", "torneio_raul", Vector2(-50.6, -55.6), 90.0, 5.0, 20.5, "Idle"],
}
const LATER := {
	"LP01": {"vivo": "Confessou até quem comprava as redes. Obrigado por trazer a minha de volta.", "morto": "Recuperei as redes. Quem pagava por elas ainda anda por aí."},
	"LP02": {"": "Agora entrego os tubos em mão. Ninguém mais mexe na dobra."},
	"LP03": {"": "A travessia continua livre, como sempre foi."},
	"LP04": {"": "A bolsa voltou ao mensageiro. A lista já está com a guarda."},
	"LP05": {"": "Quer ver a finta? A direita vai ao cabo, assim. E o ombro esquerdo baixa antes do corte. Pronto, sem duelo hoje."},
}
const FLOUR := Vector2(-50.0, -5.8)  # o patio seco do moinho
const PRINTS := 90

var game: Game
var player: Player
var valley: Valley
var nav: ValleyNav
var board: WantedBoard
var book: WantedBook
var talk: TalkMenu
var ui: WantedHud
var props := {}  # "LP01.alt" -> Node3D
var people := {}  # nome -> Witness
var target: WantedTarget
var copies: Array = []
var watching := false  # tocou em Observar
var look_t := 0.0
var tie_t := -1.0
var look_cd := 0.0
var wait_t := 0.0  # espera para o alvo entrar fora da vista
var scared_t := 0.0
var close_with := ""  # conversa aberta com
var flour: MeshInstance3D
var prints: MultiMeshInstance3D
var print_i := 0
var _label := ""
var _slow := 0.0
var _hinted := {}


## So corpo e gesto: a testemunha fica parada e olha para quem chega.
class Witness:
	extends Node3D
	var who := ""
	var body: Samurai
	var home := 0.0
	var player: Player

	func _ready() -> void:
		var w: Array = WITNESS[who]
		body = Samurai.new()
		body.model_path = "res://assets/characters/enemies/%s/%s.glb" % [w[1], w[1]]
		body.anims_path = "res://assets/animations/enemy_%s.res" % w[1]
		body.with_sheath = false
		body.weapon_path = ""
		add_child(body)
		body.play(w[6], 0.0, 0.9)
		body.rotation.y = home
		var s := StaticBody3D.new()
		s.collision_layer = 2
		s.collision_mask = 0
		var cs := CollisionShape3D.new()
		var c := CapsuleShape3D.new()
		c.radius = 0.32
		c.height = 1.7
		cs.shape = c
		cs.position.y = 0.85
		s.add_child(cs)
		add_child(s)

	func _process(delta: float) -> void:
		var d := player.global_position - global_position
		var near := Vector2(d.x, d.z).length() < 4.5
		body.rotation.y = lerp_angle(body.rotation.y, atan2(d.x, d.z) if near else home, 1.0 - exp(-delta * 3.0))


func _ready() -> void:
	name = "Procurados"
	player = game.player
	valley = game.valley
	nav = game.encounters.nav
	ui = WantedHud.new()
	ui.scene = self
	game.hud.add_child(ui)
	talk = TalkMenu.new()
	talk.game = game
	game.hud.add_child(talk)
	talk.name = "ConversaProcurados"
	talk.picked.connect(_picked)
	board = WantedBoard.new()
	board.scene = self
	add_child(board)
	book = WantedBook.new()
	book.game = game
	game.hud.add_child(book)
	book.closed.connect(func() -> void: refresh())
	_flour()
	refresh()


# ------------------------------------------------------------------ o que esta no mundo

## As pistas que ainda interessam, e o que mudou depois de cada caso.
func refresh() -> void:
	for c: Array in CLUES:
		var key: String = c[0] + "." + c[1]
		var id: String = c[0]
		var on := _there(id, c[1])
		var kind: String = c[4]
		if key == "LP01.alt" and Wanted.registered("LP01"):
			kind = "cavalete_novo"
			on = true
		if props.has(key) and (not on or props[key].get_meta("feito") != kind):
			props[key].queue_free()
			props.erase(key)
		if on and not props.has(key):
			var n := WantedProps.build(kind)
			n.set_meta("feito", kind)
			n.position = ground(c[2])
			n.rotation.y = deg_to_rad(c[3])
			add_child(n)
			props[key] = n
	flour.visible = Wanted.published("LP06") and not Wanted.registered("LP06")
	prints.visible = flour.visible
	board.refresh()
	for w: String in people.keys():
		if not _shows(w):
			people[w].queue_free()
			people.erase(w)


## Esta pista existe agora?
func _there(id: String, what: String) -> bool:
	if Wanted.registered(id):
		return what in ["aviso", "feixe", "boneco", "fardos"] or (id == "LP05" and what == "alt")
	match id:
		"LP05":
			return what == "alt" or Wanted.fraud_known()  # o desafio cita o livro
		"LP06":
			return what == "fardos" or Wanted.published("LP06")
	return true


## A testemunha so vem quando o caso dela importa, e nunca em dia de torneio.
func _shows(who: String) -> bool:
	var w: Array = WITNESS[who]
	var id: String = w[0]
	if Tourney.festive() or Tourney.live() or Game.hour < w[4] or Game.hour > w[5] or Wanted.all_done():
		return false
	return id == "LP01" or Wanted.published(id)


func ground(p: Vector2) -> Vector3:
	return Vector3(p.x, valley.ground(p.x, p.y), p.y)


## Para onde o livro aponta: a regiao do caso, ou a mesa quando ha recibo.
func region() -> Vector3:
	var id := Wanted.tracked
	if Wanted.ended(id):
		return ground(WantedBoard.DESK)
	if not Wanted.knows(id, "prova"):
		for c: Array in CLUES:
			if c[0] == id and c[1] == "prova" and Wanted.hinted(id):
				return ground(c[2] + Vector2(3, 2))
		for w: String in WITNESS:
			if WITNESS[w][0] == id:
				return ground(WITNESS[w][2])
		return ground(WantedBoard.DESK)
	return ground(Wanted.CASES[id]["at"])


## Farinha derramada: manchas claras no chao, e as marcas que o peso deixa nela.
func _flour() -> void:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var rnd := RandomNumberGenerator.new()
	rnd.seed = 6
	const RING := 7.4
	const N := 22
	for i in N:
		for j in N:
			var q := []
			for k: Vector2 in [Vector2(i, j), Vector2(i + 1, j), Vector2(i + 1, j + 1), Vector2(i, j + 1)]:
				var o := (k / N - Vector2(0.5, 0.5)) * RING * 2.0
				var p := FLOUR + o
				var a := smoothstep(RING, RING * 0.62, Vector2(o.x, o.y * 1.5).length() + 0.9 * sin(p.x * 1.7) * cos(p.y * 2.1))
				q.append([Vector3(p.x, valley.ground(p.x, p.y) + 0.018, p.y), a])
			for t: Array in [[0, 1, 2], [0, 2, 3]]:
				for v: int in t:
					st.set_color(Color(0.86, 0.83, 0.74, 0.88 * float(q[v][1])))
					st.set_normal(Vector3.UP)
					st.add_vertex(q[v][0])
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.roughness = 1.0
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	flour = MeshInstance3D.new()
	flour.mesh = st.commit()
	flour.material_override = m
	flour.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	flour.visibility_range_end = 60.0
	add_child(flour)
	var sole := QuadMesh.new()
	sole.size = Vector2(0.13, 0.3)
	sole.orientation = PlaneMesh.FACE_Y
	var dark := StandardMaterial3D.new()
	dark.albedo_color = Color(0.13, 0.1, 0.08, 0.9)
	dark.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	dark.roughness = 1.0
	sole.material = dark
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = sole
	mm.instance_count = PRINTS
	for i in PRINTS:
		mm.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3.ONE * 0.001), Vector3(0, -50, 0)))
	prints = MultiMeshInstance3D.new()
	prints.multimesh = mm
	prints.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	prints.custom_aabb = AABB(Vector3(FLOUR.x - 9, -5, FLOUR.y - 9), Vector3(18, 20, 18))
	add_child(prints)


func on_flour(p: Vector3) -> bool:
	return Vector2(p.x - FLOUR.x, (p.z - FLOUR.y) * 1.5).length() < 7.0


## Um pe com peso: marca e levanta po.
func _step(at: Vector3, yaw: float) -> void:
	if not flour.visible or not on_flour(at):
		return
	at.y = valley.ground(at.x, at.z) + 0.03
	prints.multimesh.set_instance_transform(print_i, Transform3D(Basis(Vector3.UP, yaw), at))
	print_i = (print_i + 1) % PRINTS
	FxBurst.spawn(self, "dust", at, Color(0.86, 0.83, 0.74, 0.55), 0.22)


# ------------------------------------------------------------------ a cada quadro

func _process(delta: float) -> void:
	look_cd -= delta
	scared_t -= delta
	_slow -= delta
	if _slow <= 0.0:
		_slow = 0.4
		_people_step()
		_target_step()
	if target != null and not is_instance_valid(target):
		_forget()
	_watch(delta)
	_tie(delta)
	_unknown_hit()
	var act := _hand()
	var label: String = act[0]
	if label != "" and not game.near_act.is_valid():
		game.near_act = act[1]
	elif label != "" and _label == "":
		label = ""  # a mao esta com outra coisa
	if label != "":
		if game.controls.use_label != label:
			game.controls.use_label = label
			game.controls.queue_redraw()
	elif _label != "":
		game.controls.use_label = game.fauna._label if game.fauna else ""
		game.controls.queue_redraw()
	_label = label


func busy() -> bool:
	return Story.fighting() or game.training.running() or game.show.running() or game.leaving or game.sinking or player.is_dead()


## O que a mao faz aqui: [rotulo, acao].
func _hand() -> Array:
	if busy() or player.state != Player.State.MOVE or not player.is_on_floor() or book.visible or talk.visible or tie_t >= 0.0:
		return ["", Callable()]
	var p := player.global_position
	if is_instance_valid(target):
		var d := p.distance_to(target.global_position)
		if target.act == WantedTarget.Act.KNEEL:
			if d < 2.0:
				return ["Prender", _start_tie]
		elif target.fighting():
			var o := target.offer()
			if o != "":
				return [o, _show_proof]
			return ["", Callable()]
		elif target.act != WantedTarget.Act.LEAVE or target.arriving:
			if Wanted.identified(target.id):
				if d < _approach():
					return ["Abordar", _approach_menu]
			elif Wanted.knows(target.id, "prova") and d < 13.0 and not watching:
				return ["Observar", func() -> void:
					watching = true
					look_t = 0.0
					if target.act == WantedTarget.Act.CALM:
						target.sign_wait = 0.0]
	for c: Array in CLUES:
		var key: String = c[0] + "." + c[1]
		if props.has(key) and not Wanted.got.has(key) and not Wanted.ended(c[0]) and _reach(p, c[2], 2.3):
			return [c[5], _examine.bind(c)]
	for w: String in people:
		if p.distance_to(people[w].global_position) < 2.3:
			return ["Falar com " + w, _speak.bind(w)]
	return board.hand(p)


func _reach(p: Vector3, at: Vector2, r: float) -> bool:
	return Vector2(p.x - at.x, p.z - at.y).length() < r and absf(p.y - valley.ground(at.x, at.y)) < 1.6


func _approach() -> float:
	return 30.0 if target.id == "LP04" else (9.0 if target.id == "LP05" else 5.0)


func tell(text: String, seconds := 6.0) -> void:
	game.help.text = text
	game.help.modulate.a = 1.0
	game.help_time = seconds


# ------------------------------------------------------------------ pistas e conversas

func _examine(c: Array) -> void:
	var at := ground(c[2])
	if c[4] in ["aviso", "tubo", "envelope", "cavalete", "boneco", "tira", "haste", "mesa"]:
		_found(c)
	else:
		player.pick_up(at, c[4] in ["rede", "recibo", "malote"], func() -> void: pass, func() -> Node3D:
			_found(c)
			return null)


func _found(c: Array) -> void:
	var id: String = c[0]
	var what: String = c[1]
	if not Wanted.clue(id, what):
		return
	var data: Dictionary = Wanted.CASES[id]
	var text: String = c[6]
	if what == "prova":
		text = data["proof"]
	elif text == "":
		text = data["alt"]
	elif Wanted.knows(id, "alt"):
		text += "\n" + data["alt"]
	game.sound.sfx.ui("ui_accept")
	tell(text, 8.0)
	_noted(id)


## O livro anotou. Ficha fechada: nada de nomes.
func _noted(id: String) -> void:
	if Wanted.published(id):
		if Wanted.tracked == "":
			Wanted.track(id)
		ui.note("Livro dos Procurados: " + Wanted.CASES[id]["name"])
	else:
		ui.note("Indício guardado. A guarda pode querer ver isto." if not Wanted.opened else "Indício guardado no livro")


func _speak(who: String) -> void:
	var id: String = WITNESS[who][0]
	var c: Dictionary = Wanted.CASES[id]
	var text: String = c["talk"][1]
	if Wanted.registered(id):
		var how: Dictionary = LATER[id]
		text = how.get(Wanted.of(id)["end"], how.get("", ""))
	else:
		if Wanted.clue(id, "fala"):
			_noted(id)
	_open_talk("fala", text, [["sair", "Entendi", "", true, true]], who)


func _open_talk(kind: String, text: String, choices: Array, top: String) -> void:
	close_with = kind
	if not talk.visible:
		game.quiet(true, talk)
	player.visible = true
	talk.say(text, choices, top)


func _shut_talk() -> void:
	close_with = ""
	game.quiet(false, talk)


func _people_step() -> void:
	for w: String in WITNESS:
		var at: Vector2 = WITNESS[w][2]
		var d := Vector2(player.global_position.x - at.x, player.global_position.z - at.y).length()
		var on := _shows(w)
		if people.has(w):
			if (not on or d > 60.0) and (d > 60.0 or not in_view(people[w].global_position)) and not talk.visible:
				people[w].queue_free()
				people.erase(w)
		elif on and d < 48.0 and (d > 20.0 or not in_view(ground(at))):
			var n := Witness.new()
			n.who = w
			n.player = player
			n.home = deg_to_rad(WITNESS[w][3])
			n.position = ground(at)
			add_child(n)
			people[w] = n


# ------------------------------------------------------------------ o alvo entra e sai

func in_view(p: Vector3) -> bool:
	var cam := get_viewport().get_camera_3d()
	if cam == null or not cam.is_position_in_frustum(p + Vector3.UP):
		return false
	return _clear(cam.global_position, p + Vector3.UP * 1.2)


func _clear(a: Vector3, b: Vector3) -> bool:
	var q := PhysicsRayQueryParameters3D.create(a, b, 1, [player.get_rid()])
	return get_world_3d().direct_space_state.intersect_ray(q).is_empty()


## Quem poderia estar por perto agora. O caso acompanhado vem primeiro.
func _candidate() -> String:
	var list: Array = Wanted.ORDER.duplicate()
	if Wanted.tracked != "":
		list.erase(Wanted.tracked)
		list.push_front(Wanted.tracked)
	for id: String in list:
		var k := _kneeling(id)
		if not k.is_empty():
			if Vector3(k[0], k[1], k[2]).distance_to(player.global_position) < NEAR:
				return id
		elif Wanted.present(id, Game.day, Game.hour) and _allowed(id):
			var home: Vector2 = WantedTarget.WAY[id]["home"]
			if Vector2(player.global_position.x - home.x, player.global_position.z - home.y).length() < NEAR:
				return id
	return ""


func _kneeling(id: String) -> Array:
	return Wanted.file[id]["kneel"] if Wanted.file.has(id) else []


## A historia, o torneio e os bichos vem antes.
func _allowed(id: String) -> bool:
	if busy() or Story.due():
		return false
	if id in ["LP01", "LP05"] and (Tourney.festive() or Tourney.live()):
		return id != "LP05"
	if id == "LP04" and game.hunt and game.hunt.active():
		return false
	return not (game.fauna and game.fauna.hostile_near())


func _target_step() -> void:
	if is_instance_valid(target):
		_keep()
		return
	if scared_t > 0.0 or player.is_dead():
		return
	var id := _candidate()
	if id == "":
		wait_t = 0.0
		return
	var k := _kneeling(id)
	if not k.is_empty():
		var t := _spawn(id, Vector3(k[0], k[1], k[2]))
		t.facing = k[3]
		t.kneel_now()
		return
	var home := ground(WantedTarget.WAY[id]["home"])
	if home.distance_to(player.global_position) > 14.0 and not in_view(home):
		_spawn(id, home)
		return
	wait_t += 0.4
	if wait_t > 1.6:  # o jogador esta olhando para o lugar: ele chega andando
		for i in 14:
			var a := randf() * TAU
			var c := nav.nearest(home + Vector3(sin(a), 0, cos(a)) * randf_range(10.0, 24.0))
			var at := ground(Vector2(c.x, c.y))
			if absf(at.y - home.y) < 4.0 and at.distance_to(player.global_position) > 12.0 and not in_view(at) and not nav.grid.get_id_path(c, nav.nearest(home)).is_empty():
				_spawn(id, at).arrive()
				return


func _spawn(id: String, at: Vector3) -> WantedTarget:
	wait_t = 0.0
	look_t = 0.0
	watching = false
	var t := WantedTarget.make(id)
	t.player = player
	t.nav = nav
	t.home = at
	t.position = at + Vector3.UP * 0.05
	var f: Vector2 = WantedTarget.WAY[id]["face"]
	t.facing = atan2(f.x - at.x, f.y - at.z)
	target = t
	add_child(t)
	t.yielded.connect(func(_e: Enemy) -> void: _yielded(t))
	t.died.connect(func(_e: Enemy) -> void: _fell(t))
	t.lost.connect(_lost)
	t.stepped.connect(_step)
	t.copied.connect(_copies)
	t.slammed.connect(func(_p: Vector3) -> void: game.rig.add_shake(0.25))
	return t


## Sai de cena so longe ou fora da vista, nunca no meio de uma luta ou conversa.
func _keep() -> void:
	var d := target.global_position.distance_to(player.global_position)
	if target.fighting() or talk.visible or tie_t >= 0.0 or target.state == Enemy.State.DEAD:
		return
	if target.act == WantedTarget.Act.KNEEL:
		if d > AWAY:
			_drop()
		return
	var seen := d < 60.0 and in_view(target.global_position)
	if target.act == WantedTarget.Act.LEAVE and not target.arriving:
		if not seen and d > 9.0:
			_drop()
		return
	if d > AWAY:
		_drop()
	elif not Wanted.present(target.id, Game.day, Game.hour) or busy():
		_send_off()


func _send_off() -> void:
	var away := target.global_position - player.global_position
	away.y = 0.0
	var c := nav.nearest(target.global_position + away.normalized().rotated(Vector3.UP, randf_range(-0.7, 0.7)) * 26.0)
	target.leave(ground(Vector2(c.x, c.y)))


func _drop() -> void:
	if is_instance_valid(target):
		game.enemies.erase(target)
		game.targets.erase(target)
		target.queue_free()
	_forget()


func _forget() -> void:
	target = null
	watching = false
	look_t = 0.0
	tie_t = -1.0
	_clear_copies()


## Golpe perto de quem ainda nao foi reconhecido: a pessoa se assusta e vai embora.
func _unknown_hit() -> void:
	if not is_instance_valid(target) or target.fighting() or target.act in [WantedTarget.Act.KNEEL, WantedTarget.Act.LEAVE]:
		return
	if player.state == Player.State.ATTACK and player.global_position.distance_to(target.global_position) < 2.6:
		tell("A pessoa se assustou e foi embora. Reconheça antes de levantar a mão.", 5.0)
		scared_t = 45.0
		_send_off()


# ------------------------------------------------------------------ reconhecer

func _watch(delta: float) -> void:
	if not is_instance_valid(target) or target.fighting() or Wanted.identified(target.id) or target.act not in [WantedTarget.Act.CALM, WantedTarget.Act.SIGN] or busy():
		look_t = 0.0
		return
	var cam := get_viewport().get_camera_3d()
	var chest := target.global_position + Vector3.UP * 1.2
	var d := chest.distance_to(player.global_position)
	var framed := cam != null and d < LOOK_FAR and (-cam.global_basis.z).dot((chest - cam.global_position).normalized()) > 0.955
	if watching and d > 16.0:
		watching = false
	if not (framed or watching) or not _clear(player.global_position + Vector3.UP * 1.5, chest):
		look_t = maxf(look_t - delta * 2.0, 0.0)
		return
	if not Wanted.knows(target.id, "prova"):
		if target.signing() and not _hinted.has(target.id) and d < 14.0:
			_hinted[target.id] = true
			tell("Você viu quem %s. Falta uma prova para ter certeza." % Wanted.CASES[target.id]["sign"] if Wanted.opened else "Um gesto estranho. Sem uma prova, isto não diz nada.", 5.0)
		return
	if target.signing():
		look_t += delta
	if look_t >= LOOK:
		look_t = 0.0
		watching = false
		if Wanted.identify(target.id):
			game.sound.sfx.ui("ui_equip")
			ui.note("Reconhecido: " + Wanted.CASES[target.id]["name"])
			if Wanted.tracked == "":
				Wanted.track(target.id)


# ------------------------------------------------------------------ abordar

func _approach_menu() -> void:
	if not is_instance_valid(target):
		return
	var id := target.id
	var c: Dictionary = Wanted.CASES[id]
	var list := []
	if Wanted.tracked != id:
		list.append(["seguir", "Acompanhar", "Passa a ser o caso em destaque no livro"])
	var o := target.offer()
	if o != "":
		list.append(["social", o, "Resolver com a prova na mão", true, true])
	list.append(["conter", "Conter", "Vale %d moedas. O último golpe não mata" % Wanted.pay(id, true), true, o == ""])
	list.append(["livre", "Combate livre", "Se morrer, vale só %d moedas" % Wanted.pay(id, false)])
	list.append(["sair", "Ainda não", ""])
	_open_talk("abordar", "%s, %s. %s" % [c["name"], c["nick"] if id != "LP06" else c["nick"].to_lower(), c["tip"]], list, "Abordar")


func _picked(what: String) -> void:
	if close_with == "abordar" and is_instance_valid(target):
		match what:
			"seguir":
				Wanted.track(target.id)
				_approach_menu()
				return
			"social":
				var id := target.id
				var words: String = Wanted.CASES[id]["social"][1]
				if id == "LP03":
					target.accept()
					var keep: Array = [["conter", "Conter", "Vale %d moedas. O último golpe não mata" % Wanted.pay(id, true), true, true], ["livre", "Combate livre", "Se morrer, vale só %d moedas" % Wanted.pay(id, false)], ["sair", "Ainda não", ""]]
					_open_talk("abordar", words, keep, "Abordar")
					return
				_shut_talk()
				begin(true)
				target.accept()
				tell(words, 6.0)
				return
			"conter", "livre":
				_shut_talk()
				begin(what == "conter")
				return
	_shut_talk()


## A briga comeca: so agora ele pode ser ferido e mirado.
func begin(hold: bool) -> void:
	if not is_instance_valid(target) or target in game.enemies:
		return
	if Wanted.tracked == "":
		Wanted.track(target.id)
	target.add_to_group("enemies")
	game.enemies.append(target)
	game.targets.append(target)
	target.confront(hold)


func _show_proof() -> void:
	if not is_instance_valid(target) or target.offer() == "":
		return
	tell(Wanted.CASES[target.id]["social"][1], 6.0)
	game.sound.sfx.ui("cloth")
	target.accept()


func _lost() -> void:
	if not is_instance_valid(target) or not target.fighting():
		return
	var id := target.id
	Wanted.escaped(id, Game.day, Game.hour)
	game.enemies.erase(target)
	game.targets.erase(target)
	target.remove_from_group("enemies")
	_clear_copies()
	tell("Perdeu o rastro. %s volta %s. As provas continuam no livro." % [Wanted.CASES[id]["name"], Wanted.WINDOWS[Wanted.CASES[id]["window"]]["say"]], 6.0)
	_send_off()


# ------------------------------------------------------------------ rendido, preso ou morto

func _yielded(t: WantedTarget) -> void:
	game.enemies.erase(t)
	game.targets.erase(t)
	t.remove_from_group("enemies")
	_clear_copies()
	if t.has_node("Fogo"):
		t.get_node("Fogo").queue_free()
	if t.id == "LP06" and not t.has_meta("matriz"):
		t.set_meta("matriz", true)
		var m := WantedProps.build("matriz_parede")
		m.transform = Transform3D(Basis(Vector3.RIGHT, -PI / 2), Vector3(0.3, 0.05, 2.2))
		m.scale = Vector3.ONE * 0.7
		t.samurai.add_child(m)
	if _kneeling(t.id).is_empty():
		Wanted.kneel(t.id, t.global_position, t.facing)
		_save()
		tell("%s se rendeu. Chegue perto e toque em Prender." % Wanted.CASES[t.id]["name"], 6.0)


func _start_tie() -> void:
	tie_t = 0.0


## Um segundo ao lado do rendido. Afastou-se ou apanhou: e so tentar de novo.
func _tie(delta: float) -> void:
	if tie_t < 0.0:
		return
	if not is_instance_valid(target) or target.act != WantedTarget.Act.KNEEL or player.state != Player.State.MOVE or player.global_position.distance_to(target.global_position) > 2.6:
		tie_t = -1.0
		return
	tie_t += delta
	if tie_t >= TIE:
		tie_t = -1.0
		_arrest()


func _arrest() -> void:
	var t := target
	if not Wanted.finish(t.id, true):
		return
	_save()  # primeiro a custodia, depois o corpo sai
	game.sound.sfx.ui("cloth")
	var id := t.id
	var tw := create_tween().set_pause_mode(Tween.TWEEN_PAUSE_PROCESS)
	tw.tween_property(game.black, "color:a", 1.0, 0.25)
	tw.tween_callback(_drop)
	tw.tween_interval(0.25)
	tw.tween_property(game.black, "color:a", 0.0, 0.4)
	tw.tween_callback(func() -> void:
		ui.receipt(id, true)
		refresh())


func _fell(t: WantedTarget) -> void:
	game.enemies.erase(t)
	game.targets.erase(t)
	_clear_copies()
	if Wanted.finish(t.id, false):
		_save()
		var id := t.id
		get_tree().create_timer(1.6, false).timeout.connect(func() -> void:
			if is_inside_tree():
				ui.receipt(id, false)
				refresh())
	target = null  # o corpo some sozinho


func _save() -> void:
	SaveGame.write(game.snapshot())
	Game.saved_at = Game.played


# ------------------------------------------------------------------ teste

## So no arquivo de teste: deixa este caso pronto para o encontro e vai ate la.
func rehearse(id: String) -> void:
	_drop()
	Wanted.told = true
	Wanted.open_book()
	for o: String in Wanted.ORDER.slice(0, Wanted.ORDER.find(id)):
		if Wanted.registered(o):
			continue
		Wanted.clue(o, "prova")
		Wanted.of(o)["id"] = true
		Wanted.of(o)["end"] = "vivo"
		Wanted.register(o)
		if Wanted.count() == 3:
			Wanted.verify()
	Wanted.file.erase(id)
	Wanted.ledger.erase(Wanted._key(id, "moedas"))
	Wanted.clue(id, "fala")
	Wanted.clue(id, "prova")
	Wanted.track(id)
	var w: Dictionary = Wanted.WINDOWS[Wanted.CASES[id]["window"]]
	Game.pass_time(w["from"] + 0.3)
	if Tourney.festive() or Tourney.live():
		Game.day += 1
	var home: Vector2 = WantedTarget.WAY[id]["home"]
	var c := Vector2i(home)
	for i in 24:
		var a := TAU * i / 24.0
		var q := nav.nearest(Vector3(home.x + sin(a) * 17.0, 0, home.y + cos(a) * 17.0))
		if absf(valley.ground(q.x, q.y) - valley.ground(home.x, home.y)) < 2.5 and not nav.grid.get_id_path(q, nav.nearest(ground(home))).is_empty():
			c = q
			break
	player.global_position = ground(Vector2(c)) + Vector3.UP * 0.1
	player.velocity = Vector3.ZERO
	var to := home - Vector2(c)
	player.facing = atan2(to.x, to.y)
	game.rig.yaw = player.facing + PI
	game.rig.follow = player.global_position
	refresh()


# ------------------------------------------------------------------ imagens de tinta

func _copies(at: Array) -> void:
	_clear_copies()
	for i in at.size():
		var c := InkCopy.new()
		c.player = player
		c.side = 1.0 if i == 0 else -1.0
		c.position = at[i]
		add_child(c)
		FxBurst.spawn(self, "dust", at[i] + Vector3.UP * 0.8, Color(0.02, 0.02, 0.03, 0.9), 1.2)
		copies.append(c)
		game.targets.append(c)
		c.gone.connect(func(x: InkCopy) -> void:
			game.targets.erase(x)
			copies.erase(x))


func _clear_copies() -> void:
	for c: Variant in copies.duplicate():
		if is_instance_valid(c):
			c.fade()
	copies.clear()
