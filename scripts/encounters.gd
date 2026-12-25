class_name Encounters
extends Node3D
## Inimigos do mapa (por enquanto a Dama e o unico chefe): onde cada grupo fica, quem dorme longe do jogador,
## pontos de volta, e a luta da Dama no patio do castelo.
## Quando o jogador morre todos voltam, menos o chefe ja derrotado.

signal gate_moved(closed: bool)
signal gate_landed  # a grade bateu no chao
signal checkpoint_reached
signal group_cleared(id: String)
signal boss_fell

## Grupo -> [estilo, x, z, para onde olha (graus; 0 = norte do mapa), opcoes].
## Ninguem fica exposto: ambush = escondido, vem quando alguem se aproxima;
## corpse = deitado como mais um morto; room = x, z e angulo sao dentro do comodo
## (a porta fica em +z); patrol = segundo ponto da ronda.
const HID := {"ambush": true}
const DEAD := {"ambush": true, "corpse": true}
const GROUPS := {
	"curva": [["ashigaru", 9.6, 31.2, 200, HID], ["ashigaru", 3.4, 33, 120, DEAD]],
	"estrada": [["ashigaru", -11.2, 58.2, 170, HID], ["ashigaru", -6.4, 57.5, 60, DEAD], ["ronin", -2.4, 63.4, 200, HID]],
	"pasto": [["ashigaru", 31.6, 48.4, 230, DEAD]],
	"celeiro": [["ronin", 2.3, 2.6, -90, {"ambush": true, "room": "celeiro"}], ["ashigaru", 1.6, -1.2, 0, {"ambush": true, "corpse": true, "room": "celeiro"}]],
	"praca": [["ashigaru", 4.2, 105, 200, DEAD]],
	"taverna": [["ashigaru", 1.0, 2.6, -90, {"ambush": true, "room": "taverna"}]],
	"curandeira": [["ronin", 1.9, 2.6, -90, {"ambush": true, "room": "curandeira"}]],
	"armazem": [["ronin", 0.6, -2.6, 0, {"ambush": true, "room": "armazem"}], ["ashigaru", 2.6, 2.8, -90, {"ambush": true, "room": "armazem"}]],
	"pranteadora": [["pranteadora", 0.55, -3.15, 180, {"ambush": true, "room": "familia"}]],
	"igreja": [["ronin", -2.4, -4.0, 30, {"ambush": true, "room": "igreja"}]],
	"lago": [["ronin", 2.3, 2.6, -90, {"ambush": true, "room": "celeiro_lago"}]],
	"margem": [["ashigaru", -60, 104, 70, DEAD]],
	"bosque": [["shinobi", 36, 151, 210, HID], ["shinobi", 31, 157, 180, HID]],
	"bosque_fundo": [["shinobi", 23, 182, 120, HID]],
	"capela": [["carnical", 0.9, -0.6, 0, {"ambush": true, "room": "capela"}]],
	"subida": [["carnical", -1.6, 257.2, 190, HID], ["ashigaru", 2.4, 253, 180, DEAD]],
	"ladeira": [["carnical", -7.0, 277.2, 215, HID], ["ronin", -14, 268, 200, DEAD]],
}
const BOSS := ["dama", 0, 329, 180]
const ARENA := Vector2(0, 324)
const GATE_Z := 300.8
## Pontos de volta: (x, z). Vale o mais avancado que o jogador alcancou.
const CHECKPOINTS := [Vector2(0, 0), Vector2(0, 74), Vector2(0, 205), Vector2(0, 293)]
const SLEEP_FAR := 60.0
const SLEEP_NEAR := 54.0
const CALM := 27.0  # de guarda, alem disso, anima em ritmo reduzido e sem sombra
const GROUP_HEAL := 20.0

var game: Game
var nav: ValleyNav
var checkpoint := 0
var boss: Enemy
var boss_dead := false
var gate: StaticBody3D
var gate_closed := false
var keep_door: StaticBody3D  # torre do castelo: so abre depois da Dama
var tick := 0.0


func _ready() -> void:
	boss_dead = Game.boss_down
	checkpoint = Game.checkpoint
	nav = ValleyNav.new(game.valley)
	if game.valley.peaceful:
		set_process(false)
		return
	_build_gate()
	_build_keep_door()
	_moonbeam()
	spawn_all()
	if boss_dead:
		_open_keep()


func spawn_all() -> void:
	if game.valley.peaceful:
		return
	for id: String in GROUPS:
		for d: Array in GROUPS[id]:
			_spawn(id, d)
	if not boss_dead:
		boss = _spawn("chefe", BOSS)
		boss.sight = 0.0  # espera o jogador entrar no patio
		boss.leash = 60.0


func _spawn(id: String, d: Array) -> Enemy:
	var opt: Dictionary = d[4] if d.size() > 4 else {}
	var at := Vector3(d[1], 0, d[2])
	var face := deg_to_rad(d[3])
	if opt.has("room"):
		var r: Transform3D = game.valley.rooms[opt["room"]]["at"]
		at = r * at
		face += r.basis.get_euler().y
	var c := Vector2(nav.nearest(at))
	if Enemy.STYLES[d[0]].has("weeper"):
		c = Vector2(at.x, at.z)  # rente a parede, no lugar exato
	var e := game.spawn_enemy(d[0], Vector3(c.x, game.valley.ground(c.x, c.y) + 0.05, c.y))
	e.guard_post(nav, id, face, opt)
	e.woke.connect(_on_woke)
	e.died.connect(_on_died)
	return e


func clear() -> void:
	for e in game.enemies:
		if is_instance_valid(e):
			e.queue_free()
	game.enemies.clear()
	game.targets.clear()
	boss = null
	_set_gate(false)


## O jogador morreu: todos voltam aos postos.
func reset() -> void:
	clear()
	Enemy.attackers = 0
	spawn_all()


func checkpoint_pos() -> Vector3:
	var c: Vector2 = game.valley.start if game.valley.peaceful else CHECKPOINTS[checkpoint]
	return Vector3(c.x, game.valley.ground(c.x, c.y) + 0.1, c.y)


## Um viu, o grupo todo vem.
func _on_woke(e: Enemy) -> void:
	for o in game.enemies:
		if is_instance_valid(o) and o != e and o.group_id == e.group_id and o.global_position.distance_to(e.global_position) < 22.0:
			o.wake()


func _on_died(e: Enemy) -> void:
	if e == boss:
		boss = null
		boss_dead = true
		Game.boss_down = true
		boss_fell.emit()
		_set_gate(false)
		_open_keep()
		return
	for o in game.enemies:
		if is_instance_valid(o) and not o.is_dead() and o.group_id == e.group_id:
			return
	group_cleared.emit(e.group_id)
	game.player._set_hp(game.player.hp + GROUP_HEAL)  # grupo vencido: respira um pouco


func _process(delta: float) -> void:
	tick -= delta
	if tick > 0.0:
		return
	tick = 0.2
	var p := game.player.global_position
	for e: Enemy in game.enemies:
		if is_instance_valid(e) and not e.is_dead():
			var d := e.global_position.distance_to(p)
			if e.asleep and d < SLEEP_NEAR:
				e.set_asleep(false)
			elif not e.asleep and d > SLEEP_FAR and not (e.is_fighting() and e.data.has("weeper")):  # ela nunca desiste
				e.set_asleep(true)
			e.set_calm(d > CALM)
	if game.player.is_dead():
		return
	for i in range(checkpoint + 1, CHECKPOINTS.size()):
		if Vector2(p.x, p.z).distance_to(CHECKPOINTS[i]) < 6.0:
			checkpoint = i
			Game.checkpoint = i
			checkpoint_reached.emit()
			game.player._set_hp(Player.MAX_HP)
			game.player.refill()
	if boss and not gate_closed and boss.global_position.z > GATE_Z + 2.0 \
			and p.z > GATE_Z + 4.0 and Vector2(p.x, p.z).distance_to(ARENA) < 23.0:
		_set_gate(true)
		boss.wake()


## Inimigo forte em luta (para a barra grande).
func active_boss() -> Enemy:
	for e in game.enemies:
		if is_instance_valid(e) and not e.is_dead() and e.data.get("boss", false) and e.is_fighting() and not e.asleep:
			return e
	return null


## Um fio de luar sobre a Pranteadora: da porta se ve so o vulto dela.
func _moonbeam() -> void:
	var d: Array = GROUPS["pranteadora"][0]
	var r: Transform3D = game.valley.rooms[d[4]["room"]]["at"]
	var l := SpotLight3D.new()
	l.light_color = Color(0.6, 0.75, 1.0)
	l.light_energy = 1.1
	l.spot_range = 4.5
	l.spot_angle = 48.0
	l.spot_angle_attenuation = 3.5
	l.distance_fade_enabled = true
	l.distance_fade_begin = 14.0
	l.distance_fade_length = 4.0
	add_child(l)
	var at := r * Vector3(d[1] + 0.7, 2.6, d[2] + 1.3)
	l.look_at_from_position(at, r * Vector3(d[1], 0.5, d[2]))


# ------------------------------------------------------------------ portao

func _build_gate() -> void:
	gate = StaticBody3D.new()
	gate.position = Vector3(0, 22, GATE_Z)
	add_child(gate)
	var k := MeshKit.new()
	var iron := Color(0.16, 0.15, 0.15)
	for i in 8:
		k.box(Vector3(0.12, 4.9, 0.12), Vector3(-2.1 + i * 0.6, 2.2, 0), iron)
	for i in 5:
		k.box(Vector3(4.6, 0.12, 0.09), Vector3(0, 0.4 + i * 1.0, 0), iron)
	var mi := MeshInstance3D.new()
	mi.name = "Grade"
	mi.mesh = k.mesh()
	mi.position.y = 4.5
	mi.visible = false
	gate.add_child(mi)
	var cs := CollisionShape3D.new()
	var b := BoxShape3D.new()
	b.size = Vector3(5.0, 6.0, 0.5)
	cs.shape = b
	cs.position.y = 3.0
	gate.add_child(cs)
	gate.collision_layer = 0


func _build_keep_door() -> void:
	keep_door = StaticBody3D.new()
	keep_door.position = game.valley.rooms["torre"]["door"] + Vector3(0, 0, 0.15)
	add_child(keep_door)
	var k := MeshKit.new()
	k.box(Vector3(2.0, 2.35, 0.16), Vector3(0, 1.17, 0), Valley.WOOD.darkened(0.2))
	for y in [0.4, 1.2, 2.0]:
		k.box(Vector3(2.0, 0.12, 0.2), Vector3(0, y, 0), Color(0.16, 0.15, 0.15))
	var mi := MeshInstance3D.new()
	mi.mesh = k.mesh()
	keep_door.add_child(mi)
	var cs := CollisionShape3D.new()
	var b := BoxShape3D.new()
	b.size = Vector3(2.2, 2.6, 0.3)
	cs.shape = b
	cs.position.y = 1.3
	keep_door.add_child(cs)
	_keep_nav(true)


func _keep_nav(shut: bool) -> void:
	nav.set_block(Rect2i(-1, roundi(keep_door.position.z), 3, 1), shut)
	if not shut:
		nav._carve(game.valley.doors.back()[0], game.valley.doors.back()[1])


func _open_keep() -> void:
	keep_door.collision_layer = 0
	_keep_nav(false)
	create_tween().tween_property(keep_door, "position:y", keep_door.position.y - 2.6, 2.5)


func _set_gate(closed: bool) -> void:
	if closed == gate_closed:
		return
	gate_closed = closed
	gate_moved.emit(closed)
	gate.collision_layer = 1 if closed else 0
	nav.set_block(Rect2i(-1, int(GATE_Z), 3, 2), closed)
	if boss:
		boss.keep_fighting = closed
	var mi := gate.get_node("Grade") as MeshInstance3D
	mi.visible = true
	var tw := create_tween()
	tw.tween_property(mi, "position:y", 0.0 if closed else 4.5, 0.45 if closed else 1.4).set_ease(Tween.EASE_IN).set_trans(Tween.TRANS_QUAD)
	if closed:
		tw.tween_callback(func():
			game.rig.add_shake(1.0)
			gate_landed.emit())
	else:
		tw.tween_callback(func(): mi.visible = false)
