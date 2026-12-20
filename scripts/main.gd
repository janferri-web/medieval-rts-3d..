extends Node3D
## Orquestra o jogo: ambiente, mapa, jogador, inimigos, fogueiras, morte, chefe e vitoria.

const FX = preload("res://scripts/fx.gd")
const Level = preload("res://scripts/level.gd")
const Player = preload("res://scripts/player.gd")
const Enemy = preload("res://scripts/enemy.gd")
const CameraRig = preload("res://scripts/camera_rig.gd")
const Hud = preload("res://scripts/hud.gd")
const TouchControls = preload("res://scripts/touch_controls.gd")

var level: Node3D
var player: CharacterBody3D
var rig: Node3D
var hud: CanvasLayer
var touch: Control
var enemies_root: Node3D
var started := false
var last_bonfire := 0
var boss: Node = null
var boss_active := false
var boss_defeated := false
var bloodstain: Node3D = null
var bloodstain_souls := 0
var _hitstop_until := 0
var _respawn_pending := false
var _resting_at := -1

const CHEST_REWARDS := [
	{"text": "Frasco de Estus extra (+1)", "flask": 1, "souls": 150},
	{"text": "Bolsa de ferramentas: +4 facas e +1 bomba", "knives": 4, "bombs": 1, "souls": 200},
]


func _ready() -> void:
	Game.main = self
	_setup_environment()
	level = Level.new()
	add_child(level)
	level.build()
	enemies_root = Node3D.new()
	add_child(enemies_root)

	player = Player.new()
	add_child(player)
	Game.player = player
	player.global_position = level.player_start
	player.facing = PI
	player.input_enabled = false
	_add_embers()

	rig = CameraRig.new()
	add_child(rig)
	rig.target = player
	rig.yaw = player.facing - PI
	rig.snap_to_target()
	Game.camera_rig = rig

	hud = Hud.new()
	add_child(hud)
	Game.hud = hud
	touch = TouchControls.new()
	var touch_layer := CanvasLayer.new()
	touch_layer.layer = 4
	add_child(touch_layer)
	touch_layer.add_child(touch)

	spawn_enemies()


func _setup_environment() -> void:
	var we := WorldEnvironment.new()
	var env := Environment.new()
	env.background_mode = Environment.BG_SKY
	var sky := Sky.new()
	var psm := ProceduralSkyMaterial.new()
	psm.sky_top_color = Color(0.02, 0.03, 0.08)
	psm.sky_horizon_color = Color(0.2, 0.13, 0.2)
	psm.ground_horizon_color = Color(0.12, 0.08, 0.12)
	psm.ground_bottom_color = Color(0.02, 0.02, 0.03)
	psm.sun_angle_max = 6.0
	psm.sky_energy_multiplier = 1.0
	sky.sky_material = psm
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color(0.28, 0.3, 0.48)
	env.ambient_light_energy = 0.32
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = 1.0
	env.glow_enabled = true
	env.glow_intensity = 0.85
	env.glow_bloom = 0.08
	env.glow_hdr_threshold = 0.95
	env.fog_enabled = true
	env.fog_light_color = Color(0.06, 0.06, 0.11)
	env.fog_density = 0.014
	env.fog_sky_affect = 0.5
	env.adjustment_enabled = true
	env.adjustment_contrast = 1.08
	env.adjustment_saturation = 1.12
	we.environment = env
	add_child(we)
	var moon := DirectionalLight3D.new()
	moon.rotation_degrees = Vector3(-50, 30, 0)
	moon.light_color = Color(0.62, 0.7, 1.0)
	moon.light_energy = 0.5
	moon.shadow_enabled = true
	moon.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	moon.directional_shadow_max_distance = 48.0
	moon.shadow_blur = 1.5
	add_child(moon)


func _add_embers() -> void:
	# Brasas e cinzas flutuando em volta do jogador.
	var p := CPUParticles3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(0.07, 0.07)
	p.mesh = q
	p.material_override = FX.particle_material(true)
	p.amount = 40
	p.lifetime = 5.0
	p.local_coords = false
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
	p.emission_box_extents = Vector3(14, 3, 14)
	p.direction = Vector3(0.3, 1, 0.1)
	p.spread = 40.0
	p.initial_velocity_min = 0.2
	p.initial_velocity_max = 0.7
	p.gravity = Vector3(0.1, 0.12, 0)
	var g := Gradient.new()
	g.set_color(0, Color(1.0, 0.55, 0.2, 0.0))
	g.add_point(0.3, Color(1.0, 0.5, 0.15, 0.9))
	g.set_color(g.get_point_count() - 1, Color(1.0, 0.3, 0.1, 0.0))
	p.color_ramp = g
	player.add_child(p)
	p.position = Vector3(0, 3, 0)


# ------------------------------------------------------------------ inimigos
func spawn_enemies() -> void:
	for e in enemies_root.get_children():
		e.queue_free()
	boss = null
	for s in level.spawns:
		if s.kind == "boss" and boss_defeated:
			continue
		var e := Enemy.new()
		e.setup(s.kind, s.pos, s.yaw, s.dormant)
		enemies_root.add_child(e)
		if s.kind == "boss":
			boss = e
			e.facing = 0.0
	hud.boss = boss


func summon_minions(center: Vector3, n: int) -> void:
	for i in n:
		var a := TAU * i / n + randf() * 0.5
		var pos := center + Vector3(cos(a), 0, sin(a)) * 4.5
		var e := Enemy.new()
		e.setup("minion", pos, randf() * TAU, true)
		e.summoned = true
		enemies_root.add_child(e)
		FX.burst(pos + Vector3.UP * 0.5, Color(0.5, 0.8, 1.0, 1.0), 20, 4.0, 0.4, 0.8, 2.0)
		e.call_deferred("alert")


func on_enemy_died(e: Node) -> void:
	if e == boss:
		boss_defeated = true
		boss_active = false
		Game.set_boss_music(false)
		level.remove_gate()
		hud.big_message("INIMIGO ABATIDO", Color(0.95, 0.8, 0.4), 6.0, "Valdrak caiu. Você conquistou as Almas do Dragão!")
		Game.add_souls(0)
		for m in get_tree().get_nodes_in_group("enemies"):
			if m.summoned:
				m.take_hit(9999.0, m.global_position, 999.0, null, "none")
		get_tree().create_timer(2.5).timeout.connect(func():
			if not player.dead:
				player.cheer()
				hud.notify("VITÓRIA! Explore livremente ou descanse na fogueira.", Color(1, 0.9, 0.5)))


# ------------------------------------------------------------------ fluxo
func _unhandled_input(event: InputEvent) -> void:
	if not started:
		var go := false
		if event is InputEventScreenTouch and event.pressed:
			go = true
		elif event is InputEventKey and event.pressed and not event.echo:
			go = true
		elif event is InputEventMouseButton and event.pressed and event.device != InputEvent.DEVICE_ID_EMULATION:
			go = true
		elif event is InputEventJoypadButton and event.pressed:
			go = true
		if go:
			start_game()
		return
	# Mouse (PC): botoes mapeados manualmente para ignorar toques emulados.
	if event is InputEventMouseButton and event.device != InputEvent.DEVICE_ID_EMULATION and not Game.using_touch:
		if hud.menu.visible:
			return
		if Input.mouse_mode != Input.MOUSE_MODE_CAPTURED and event.pressed:
			Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
			return
		var map := {MOUSE_BUTTON_LEFT: "attack", MOUSE_BUTTON_RIGHT: "block", MOUSE_BUTTON_MIDDLE: "lock"}
		if map.has(event.button_index):
			Game.touch_action(map[event.button_index], event.pressed)
	if event is InputEventKey and event.pressed and event.physical_keycode == KEY_ESCAPE:
		Input.mouse_mode = Input.MOUSE_MODE_VISIBLE


func start_game() -> void:
	started = true
	hud.title_visible = false
	player.input_enabled = true
	Game.start_music()
	Game.sfx("bonfire", null, -2.0)
	hud.big_message("DRAGON SOULS", Color(0.95, 0.78, 0.45), 3.0, "Derrote Valdrak, o Rei Dragão de Ossos, no topo da fortaleza")
	if not Game.using_touch and not DisplayServer.is_touchscreen_available():
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED


func hitstop(time: float) -> void:
	Engine.time_scale = 0.08
	var until := Time.get_ticks_msec() + int(time * 1000.0)
	_hitstop_until = max(_hitstop_until, until)


func _process(delta: float) -> void:
	if _hitstop_until > 0 and Time.get_ticks_msec() >= _hitstop_until:
		_hitstop_until = 0
		Engine.time_scale = 1.0
	if not started:
		rig.yaw += delta * 0.12
		return
	_update_prompt()
	# Recuperar almas perdidas.
	if bloodstain and player and not player.dead:
		if bloodstain.global_position.distance_to(player.global_position) < 1.8:
			Game.add_souls(bloodstain_souls)
			FX.soul_orbs(bloodstain.global_position, 10)
			Game.sfx("souls")
			hud.notify("Almas recuperadas: %d" % bloodstain_souls, Color(0.6, 1.0, 0.7))
			bloodstain.queue_free()
			bloodstain = null
			bloodstain_souls = 0
	# Entrada na arena do chefe.
	if boss and not boss_active and not boss_defeated and not player.dead and is_instance_valid(boss):
		if player.global_position.z < level.gate_pos.z - 2.6:
			boss_active = true
			level.set_gate_closed(true)
			boss.activate_boss()
			Game.set_boss_music(true)
			hud.big_message("VALDRAK", Color(0.9, 0.3, 0.2), 3.0, "o Rei Dragão de Ossos")


# ------------------------------------------------------------------ interacao
func _nearest_interactable() -> Dictionary:
	var best := {}
	var best_d := 2.8
	for i in level.bonfires.size():
		var b: Dictionary = level.bonfires[i]
		var d: float = b.pos.distance_to(player.global_position)
		if d < best_d:
			best_d = d
			best = {"type": "bonfire", "index": i, "text": "Descansar" if b.lit else "Acender fogueira"}
	for c in level.chests:
		if c.opened:
			continue
		var d: float = c.pos.distance_to(player.global_position)
		if d < best_d:
			best_d = d
			best = {"type": "chest", "data": c, "text": "Abrir baú"}
	return best


func _update_prompt() -> void:
	if player.dead or player.is_resting() or hud.menu.visible:
		hud.prompt = ""
		return
	if boss_active:
		hud.prompt = ""
		return
	var it := _nearest_interactable()
	hud.prompt = it.get("text", "")


func try_interact() -> bool:
	if boss_active:
		return false
	var it := _nearest_interactable()
	if it.is_empty():
		return false
	match it.type:
		"bonfire":
			var idx: int = it.index
			if not level.bonfires[idx].lit:
				level.light_bonfire(idx)
				Game.sfx("bonfire", null, 2.0)
				hud.big_message("FOGUEIRA ACESA", Color(1.0, 0.75, 0.4), 3.0)
				last_bonfire = idx
				player.play_interact()
				return true
			rest_at(idx)
			return true
		"chest":
			_open_chest(it.data)
			return true
	return false


func _open_chest(c: Dictionary) -> void:
	c.opened = true
	player.play_interact()
	Game.sfx("chest", null, 0.0)
	if c.lid:
		var tw: Tween = c.lid.create_tween()
		tw.tween_property(c.lid, "rotation:x", c.lid.rotation.x - deg_to_rad(100), 0.6).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	FX.burst(c.pos + Vector3.UP * 0.9, Color(1.0, 0.85, 0.4, 1.0), 30, 4.0, 0.25, 1.0, 1.5)
	FX.flash_light(c.pos + Vector3.UP, Color(1, 0.85, 0.5), 4.0, 1.0, 6.0)
	var r: Dictionary = CHEST_REWARDS[c.index % CHEST_REWARDS.size()]
	Game.flasks_max += r.get("flask", 0)
	Game.knives_max += r.get("knives", 0)
	Game.bombs_max += r.get("bombs", 0)
	player.flasks += r.get("flask", 0)
	player.knives += r.get("knives", 0)
	player.bombs += r.get("bombs", 0)
	Game.add_souls(r.get("souls", 0))
	hud.notify("Obtido: " + r.text, Color(1, 0.9, 0.55))


func rest_at(idx: int) -> void:
	_resting_at = idx
	last_bonfire = idx
	player.sit_rest(level.bonfires[idx].pos)
	player.refill()
	if player.lock_target:
		player.toggle_lock()
	Game.sfx("bonfire", null, 0.0)
	FX.rise(player, Color(1.0, 0.7, 0.35, 1.0), 30)
	spawn_enemies()
	hud.notify("Os inimigos renasceram...", Color(0.8, 0.75, 0.7))
	hud.open_rest_menu(idx)
	Input.mouse_mode = Input.MOUSE_MODE_VISIBLE


func leave_rest() -> void:
	_resting_at = -1
	player.stand_up()
	if not Game.using_touch:
		Input.mouse_mode = Input.MOUSE_MODE_CAPTURED


func travel_to(idx: int) -> void:
	var b: Dictionary = level.bonfires[idx]
	var spot: Vector3 = b.pos + Vector3(0, 0, 2.2)
	player.global_position = spot
	rig.yaw = 0.0
	rig.snap_to_target()
	rest_at(idx)


# ------------------------------------------------------------------ morte
func on_player_died() -> void:
	if _respawn_pending:
		return
	_respawn_pending = true
	hud.big_message("VOCÊ MORREU", Color(0.75, 0.08, 0.06), 4.0)
	# Almas ficam no local da morte.
	if bloodstain:
		bloodstain.queue_free()
		bloodstain = null
	if Game.souls > 0:
		bloodstain_souls = Game.souls
		Game.souls = 0
		Game.souls_changed.emit(0)
		bloodstain = _make_bloodstain(player.global_position)
	get_tree().create_timer(4.2).timeout.connect(_respawn)


func _make_bloodstain(pos: Vector3) -> Node3D:
	var n := Node3D.new()
	add_child(n)
	var floor_pos := pos
	floor_pos.y = max(0.0, pos.y)
	n.global_position = floor_pos
	var p := FX.fire(n, Vector3(0, 0.3, 0), 0.8, 14)
	var g := Gradient.new()
	g.set_color(0, Color(0.5, 1.0, 0.6, 1.0))
	g.set_color(1, Color(0.1, 0.6, 0.3, 0.0))
	p.color_ramp = g
	var l := OmniLight3D.new()
	l.light_color = Color(0.4, 1.0, 0.5)
	l.light_energy = 1.5
	l.omni_range = 4.0
	n.add_child(l)
	l.position = Vector3(0, 0.8, 0)
	return n


func _respawn() -> void:
	_respawn_pending = false
	boss_active = false
	Game.set_boss_music(false)
	if not boss_defeated:
		level.set_gate_closed(false)
	var b: Dictionary = level.bonfires[last_bonfire]
	player.revive_at(b.pos + Vector3(0, 0, 2.2), PI)
	rig.yaw = 0.0
	rig.pitch = -0.3
	rig.snap_to_target()
	spawn_enemies()
	Game.sfx("bonfire", null, -2.0)
