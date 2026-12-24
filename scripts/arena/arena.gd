extends Game
## Arena dos testes automaticos e base do Modo Teste (test_mode.gd): dojo fechado, sem inimigos ("arena"),
## com bonecos ("treino") ou com ondas ("combate", "chefe").

const Dojo := preload("res://scripts/arena/dojo.gd")
const Dummy := preload("res://scripts/arena/dummy.gd")

## Ondas: estilos de inimigo. Depois da ultima, repete mais forte.
const WAVES := [
	["ashigaru", "ashigaru"],
	["ashigaru", "ronin", "ashigaru"],
	["ronin", "shinobi", "carnical"],
	["carnical", "shinobi", "ronin", "ashigaru"],
	["general", "ashigaru", "ashigaru"],
	["monge"],
	["ronin", "shinobi", "ashigaru"],
	["dama"],
	["carnical", "ronin", "shinobi"],
	["bebado"],
	["ashigaru", "shinobi", "ronin"],
	["conselheiro"],
]
## Modo Chefe: os chefes em sequencia (Monge, Dama, Bebado, Conselheiro), repetindo.
const BOSS_WAVES := [["monge"], ["dama"], ["bebado"], ["conselheiro"]]
const MAX_ALIVE := 4
const SPAWN_SPOTS := [Vector3(-4.5, 0, 4.5), Vector3(4.5, 0, 4.5), Vector3(-4.5, 0, -4.5), Vector3(4.5, 0, -4.5),
	Vector3(0, 0, 5.2), Vector3(0, 0, -5.2), Vector3(5.2, 0, 0), Vector3(-5.2, 0, 0)]

const DUMMY_SPOTS := [Vector3(-2.2, 0, 2.5), Vector3(2.2, 0, 2.5), Vector3(0, 0, 4.2), Vector3(-4.0, 0, -2.0), Vector3(4.0, 0, -2.0)]

var mode := "arena"
var dummies: Array = []
var wave := 0
var wave_queue: Array = []
var wave_pause := 0.0


func _build_world() -> void:
	add_child(Dojo.new())
	if mode == "treino":
		for p in DUMMY_SPOTS:
			var d := Dummy.new()
			d.position = p
			add_child(d)
			dummies.append(d)
			targets.append(d)


func _ready() -> void:
	super()
	Enemy.hall = Rect2(-5.5, -5.5, 11.0, 11.0)
	player.auto_refill = mode == "treino"
	if mode in ["combate", "chefe"]:
		wave_pause = 1.5


func _process(delta: float) -> void:
	super(delta)
	if mode in ["combate", "chefe"]:
		_combat_step(delta)


func _start_wave() -> void:
	wave += 1
	var list: Array = BOSS_WAVES if mode == "chefe" else WAVES
	var idx := (wave - 1) % list.size()
	wave_queue = list[idx].duplicate()
	_center("Onda %d" % wave, 1.8)
	player.refill()  # kunais e shurikens voltam a cada onda


func _spawn_from_queue() -> void:
	var alive := 0
	for e in enemies:
		if is_instance_valid(e) and not e.is_dead():
			alive += 1
	while not wave_queue.is_empty() and alive < MAX_ALIVE:
		var style: String = wave_queue.pop_front()
		# ponto longe do jogador
		var spots := SPAWN_SPOTS.duplicate()
		spots.shuffle()
		var pos: Vector3 = spots[0]
		for sp in spots:
			if (sp as Vector3).distance_to(player.global_position) > 4.0:
				pos = sp
				break
		var e := spawn_enemy(style, pos)
		# a cada volta completa das ondas, os inimigos ficam mais fortes
		var loop := (wave - 1) / (BOSS_WAVES if mode == "chefe" else WAVES).size()
		e.max_hp *= 1.0 + 0.35 * loop
		e.hp = e.max_hp
		alive += 1


func _combat_step(delta: float) -> void:
	if respawn_time > 0.0:
		respawn_time -= delta
		if respawn_time <= 0.0:
			# volta a onda do comeco
			for e in enemies:
				if is_instance_valid(e):
					e.queue_free()
			enemies.clear()
			targets.clear()
			wave_queue.clear()
			wave = maxi(wave - 1, 0)
			player.global_position = Vector3.ZERO
			player.revive()
			wave_pause = 1.0
		return
	if wave_pause > 0.0:
		wave_pause -= delta
		if wave_pause <= 0.0:
			_start_wave()
		return
	_spawn_from_queue()
	var alive := 0
	var boss: Enemy = null
	for e in enemies:
		if is_instance_valid(e) and not e.is_dead():
			alive += 1
			if e.data.get("boss", false):
				boss = e
	boss_box.visible = boss != null
	if boss:
		boss_fill.size.x = 520.0 * boss.hp / boss.max_hp
	if alive == 0 and wave_queue.is_empty() and wave > 0:
		_center("Onda %d vencida!" % wave, 2.0)
		player._set_hp(player.hp + 30.0)  # recupera um pouco entre as ondas
		wave_pause = 3.0
