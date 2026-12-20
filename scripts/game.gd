extends Node
## Estado global do Dragon Souls (autoload "Game"):
## atributos do jogador, almas, mapa de controles, entrada de toque e sons.

signal souls_changed(value: int)
signal stats_changed

# --- Atributos (sobem de nivel na fogueira) ---
var souls := 0
var level := 1
var vigor := 10        # vida
var endurance := 10    # estamina
var strength := 10     # dano
var flasks_max := 3
var knives_max := 12
var bombs_max := 3

# --- Entrada de toque (preenchida por touch_controls.gd) ---
var touch_move := Vector2.ZERO
var touch_look := Vector2.ZERO
var using_touch := false

# --- Referencias da cena ---
var player: Node = null
var main: Node = null
var camera_rig: Node = null
var hud: Node = null

const SOUNDS := [
	"swing", "swing_heavy", "hit", "hit_heavy", "block", "parry", "roll", "jump", "land",
	"bones", "hurt", "heal", "fire_cast", "explosion", "souls", "bonfire", "roar",
	"spin", "slam", "throw", "death", "ui", "chest", "spikes", "step",
]
var _sounds := {}
var _pool: Array[AudioStreamPlayer] = []
var _pool_i := 0
var music_ambient: AudioStreamPlayer
var music_boss: AudioStreamPlayer
var _boss_music_on := false


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	_setup_input()
	_setup_audio()


# ---------------------------------------------------------------- atributos
func max_hp() -> float:
	return 100.0 + (vigor - 10) * 14.0

func max_stamina() -> float:
	return 100.0 + (endurance - 10) * 9.0

func damage_mult() -> float:
	return 1.0 + (strength - 10) * 0.09

func level_cost() -> int:
	return int(60.0 + pow(float(level), 1.5) * 45.0)

func add_souls(n: int) -> void:
	souls = max(0, souls + n)
	souls_changed.emit(souls)

func level_up(stat: String) -> bool:
	var cost := level_cost()
	if souls < cost:
		return false
	souls -= cost
	level += 1
	match stat:
		"vigor": vigor += 1
		"endurance": endurance += 1
		"strength": strength += 1
	souls_changed.emit(souls)
	stats_changed.emit()
	return true


# ---------------------------------------------------------------- controles
func _setup_input() -> void:
	_bind("move_left", [KEY_A, KEY_LEFT], [], [], [[JOY_AXIS_LEFT_X, -1.0]])
	_bind("move_right", [KEY_D, KEY_RIGHT], [], [], [[JOY_AXIS_LEFT_X, 1.0]])
	_bind("move_forward", [KEY_W, KEY_UP], [], [], [[JOY_AXIS_LEFT_Y, -1.0]])
	_bind("move_back", [KEY_S, KEY_DOWN], [], [], [[JOY_AXIS_LEFT_Y, 1.0]])
	_bind("cam_left", [], [], [], [[JOY_AXIS_RIGHT_X, -1.0]])
	_bind("cam_right", [], [], [], [[JOY_AXIS_RIGHT_X, 1.0]])
	_bind("cam_up", [], [], [], [[JOY_AXIS_RIGHT_Y, -1.0]])
	_bind("cam_down", [], [], [], [[JOY_AXIS_RIGHT_Y, 1.0]])
	_bind("attack", [KEY_J], [], [JOY_BUTTON_RIGHT_SHOULDER, JOY_BUTTON_X])
	_bind("heavy", [KEY_K], [], [JOY_BUTTON_Y], [[JOY_AXIS_TRIGGER_RIGHT, 1.0]])
	_bind("block", [KEY_L], [], [JOY_BUTTON_LEFT_SHOULDER])
	_bind("dodge", [KEY_SHIFT], [], [JOY_BUTTON_B])
	_bind("jump", [KEY_SPACE], [], [JOY_BUTTON_A])
	_bind("lock", [KEY_Q, KEY_TAB], [], [JOY_BUTTON_RIGHT_STICK])
	_bind("skill1", [KEY_1], [], [JOY_BUTTON_DPAD_LEFT])
	_bind("skill2", [KEY_2], [], [JOY_BUTTON_DPAD_RIGHT])
	_bind("tool1", [KEY_3], [], [JOY_BUTTON_DPAD_UP])
	_bind("tool2", [KEY_4], [], [JOY_BUTTON_LEFT_STICK])
	_bind("heal", [KEY_R, KEY_H], [], [JOY_BUTTON_DPAD_DOWN])
	_bind("interact", [KEY_E, KEY_F], [], [JOY_BUTTON_BACK])
	_bind("start", [KEY_ENTER, KEY_ESCAPE], [], [JOY_BUTTON_START])


func _bind(action: String, keys: Array, mouse: Array, joy: Array, axes: Array = []) -> void:
	if not InputMap.has_action(action):
		InputMap.add_action(action, 0.25)
	for k in keys:
		var e := InputEventKey.new()
		e.physical_keycode = k
		InputMap.action_add_event(action, e)
	for m in mouse:
		var e := InputEventMouseButton.new()
		e.button_index = m
		InputMap.action_add_event(action, e)
	for j in joy:
		var e := InputEventJoypadButton.new()
		e.button_index = j
		InputMap.action_add_event(action, e)
	for a in axes:
		var e := InputEventJoypadMotion.new()
		e.axis = a[0]
		e.axis_value = a[1]
		InputMap.action_add_event(action, e)


## Pressiona/solta uma acao a partir dos botoes de toque.
func touch_action(action: String, pressed: bool) -> void:
	if pressed:
		Input.action_press(action)
	else:
		Input.action_release(action)


# ---------------------------------------------------------------- audio
func _setup_audio() -> void:
	for n in SOUNDS:
		var p := "res://audio/%s.wav" % n
		if ResourceLoader.exists(p):
			_sounds[n] = load(p)
	for i in 20:
		var ap := AudioStreamPlayer.new()
		add_child(ap)
		_pool.append(ap)
	music_ambient = _make_music("res://audio/music_ambient.wav", -60.0)
	music_boss = _make_music("res://audio/music_boss.wav", -60.0)


func _make_music(path: String, vol: float) -> AudioStreamPlayer:
	var ap := AudioStreamPlayer.new()
	ap.volume_db = vol
	if ResourceLoader.exists(path):
		ap.stream = load(path)
		ap.finished.connect(ap.play)
	add_child(ap)
	return ap


func start_music() -> void:
	if music_ambient.stream and not music_ambient.playing:
		music_ambient.play()
	if music_boss.stream and not music_boss.playing:
		music_boss.play()


func set_boss_music(on: bool) -> void:
	_boss_music_on = on


func _process(delta: float) -> void:
	# Crossfade entre musica ambiente e musica do chefe.
	if not music_ambient.playing:
		return
	var target_boss := -7.0 if _boss_music_on else -60.0
	var target_amb := -60.0 if _boss_music_on else -13.0
	music_boss.volume_db = move_toward(music_boss.volume_db, target_boss, 25.0 * delta)
	music_ambient.volume_db = move_toward(music_ambient.volume_db, target_amb, 25.0 * delta)


## Toca um efeito sonoro. Se `pos` for dado, atenua pela distancia ao jogador.
func sfx(sound: String, pos: Variant = null, vol_db := 0.0, pitch_var := 0.12) -> void:
	if not _sounds.has(sound):
		return
	var v := vol_db
	if pos != null and player != null and is_instance_valid(player):
		var d: float = (pos as Vector3).distance_to(player.global_position)
		if d > 45.0:
			return
		v -= d * 0.45
	var ap := _pool[_pool_i]
	_pool_i = (_pool_i + 1) % _pool.size()
	ap.stream = _sounds[sound]
	ap.volume_db = v
	ap.pitch_scale = 1.0 + randf_range(-pitch_var, pitch_var)
	ap.play()
