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
## patrol = segundo ponto da ronda; sight = alcance da visao; ambush = ve para todo lado.
const GROUPS := {
	"curva": [["ashigaru", 3, 28, 180], ["ashigaru", 7, 33, 200]],
	"estrada": [["ashigaru", -8, 55, 160], ["ashigaru", -4, 63, 200], ["ronin", -9, 61, 170]],
	"pasto": [["ashigaru", 36, 42, -110], ["ashigaru", 41, 38, -90, {"patrol": Vector2(33, 34)}], ["ronin", 45, 36, -80]],
	"aldeia": [["ashigaru", -7, 93, 170], ["ashigaru", 9, 98, 200], ["ronin", -2, 95, 180]],
	"praca": [["ronin", 7, 107, 180, {"patrol": Vector2(-7, 108)}], ["ronin", 4, 114, 180], ["ashigaru", -5, 113, 170]],
	"lago": [["ronin", -58, 106, 90], ["ashigaru", -63, 99, 70]],
	"bosque": [["shinobi", 36, 151, 210, {"ambush": true}], ["shinobi", 31, 157, 180, {"ambush": true}]],
	"bosque_fundo": [["shinobi", 23, 182, 120, {"ambush": true}]],
	"capela": [["carnical", 67, 172, -100]],
	"subida": [["carnical", 0, 253, 180], ["ashigaru", 3, 250, 180]],
	"ladeira": [["carnical", -11, 269, 215], ["ronin", -15, 264, 200]],
}
const BOSS := ["dama", 0, 329, 180]
const ARENA := Vector2(0, 324)
const GATE_Z := 300.8
## Pontos de volta: (x, z). Vale o mais avancado que o jogador alcancou.
const CHECKPOINTS := [Vector2(0, 0), Vector2(0, 74), Vector2(0, 205), Vector2(0, 293)]
const SLEEP_FAR := 60.0
const SLEEP_NEAR := 54.0
const CALM := 27.0  # de guarda, alem disso, anima em ritmo reduzido e sem sombra
const GROUP_HEAL := 30.0

var game: Game
var nav: ValleyNav
var checkpoint := 0
var boss: Enemy
var boss_dead := false
var gate: StaticBody3D
var gate_closed := false
var tick := 0.0


func _ready() -> void:
	nav = ValleyNav.new(game.valley)
	_build_gate()
	spawn_all()


func spawn_all() -> void:
	for id: String in GROUPS:
		for d: Array in GROUPS[id]:
			_spawn(id, d)
	if not boss_dead:
		boss = _spawn("chefe", BOSS)
		boss.sight = 0.0  # espera o jogador entrar no patio
		boss.leash = 60.0


func _spawn(id: String, d: Array) -> Enemy:
	var c := nav.nearest(Vector3(d[1], 0, d[2]))
	var e := game.spawn_enemy(d[0], Vector3(c.x, game.valley.ground(c.x, c.y) + 0.05, c.y))
	e.guard_post(nav, id, deg_to_rad(d[3]), d[4] if d.size() > 4 else {})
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
	var c: Vector2 = CHECKPOINTS[checkpoint]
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
		boss_fell.emit()
		_set_gate(false)
		game._center("Dama derrotada. Val Cinerea descansa", 4.0)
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
			elif not e.asleep and d > SLEEP_FAR:
				e.set_asleep(true)
			e.set_calm(d > CALM)
	if game.player.is_dead():
		return
	for i in range(checkpoint + 1, CHECKPOINTS.size()):
		if Vector2(p.x, p.z).distance_to(CHECKPOINTS[i]) < 6.0:
			checkpoint = i
			checkpoint_reached.emit()
			game.player._set_hp(Player.MAX_HP)
			game.player.refill()
			game._center("Ponto de retorno", 1.8)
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
