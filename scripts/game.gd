class_name Game
extends Node3D
## Modo de jogo: o samurai no dojo.
##  combate - ondas de guerreiros zumbis
##  treino  - bonecos de palha
##  mapa    - Val Cinerea (fase 1): inimigos em grupos e a Dama no castelo
## Joystick esquerdo move; □ ataque leve, △ ataque forte, ✕ pular, ○ esquivar/defender.

## Modo da proxima vez que a cena abrir (o botao Treino/Combate troca).
static var next_mode := "combate"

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
]
## Modo Chefe: os chefes em sequencia (Monge, Dama, Bebado), repetindo.
const BOSS_WAVES := [["monge"], ["dama"], ["bebado"]]
## Ordem do botao de modo.
const MODES := ["combate", "mapa", "chefe", "treino"]
const MODE_NAMES := {"combate": "Combate", "chefe": "Chefe", "treino": "Treino", "mapa": "Mapa"}
const MAX_ALIVE := 4
const SPAWN_SPOTS := [Vector3(-4.5, 0, 4.5), Vector3(4.5, 0, 4.5), Vector3(-4.5, 0, -4.5), Vector3(4.5, 0, -4.5),
	Vector3(0, 0, 5.2), Vector3(0, 0, -5.2), Vector3(5.2, 0, 0), Vector3(-5.2, 0, 0)]

const DUMMY_SPOTS := [Vector3(-2.2, 0, 2.5), Vector3(2.2, 0, 2.5), Vector3(0, 0, 4.2), Vector3(-4.0, 0, -2.0), Vector3(4.0, 0, -2.0)]

var mode := ""
var dojo: Dojo
var valley: Valley  # so no modo mapa
var encounters: Encounters  # inimigos do mapa
var sound: SoundDirector
var zone := ""
var safe_pos := Vector3.ZERO  # ultimo lugar firme (para voltar se cair na agua)
var safe_time := 0.0
var sinking := false
var fps_label: Label
var fps_time := 0.0
var black: ColorRect
var enemies: Array = []
var targets: Array = []  # tudo que o jogador pode acertar (mesma lista e passada adiante)
var wave := 0
var wave_queue: Array = []
var wave_pause := 0.0
var kills := 0
var respawn_time := -1.0
var hp_fill: ColorRect
var hp_back: ColorRect
var ess_fill: ColorRect  # Essencia (tecnicas elementais)
var wave_label: Label
var boss_box: VBoxContainer
var boss_name: Label
var boss_fill: ColorRect
var center_label: Label
var center_fade := 0.0
var mode_btn: Button
var player: Player
var rig: CameraRig
var controls: TouchControls
var dummies: Array = []
var hits := 0
var hits_label: Label
var combo_label: Label
var combo_fade := 0.0
var help: Label
var help_time := 9.0
var move_label: Label
var move_fade := 0.0
var moves_panel: PanelContainer
var inv_panel: PanelContainer
var inv_buttons := {}  # id do item -> Button

const MOVES := [
	["□", "Ataque leve. No ritmo: combo de 3 golpes"],
	["△", "Ataque forte. No ritmo (△ △ △): combo pesado"],
	["□ □ △", "Finalizador com o ombro"],
	["□ △", "Entra no combo pesado"],
	["Segurar △", "Concentra energia; solte para o corte de energia"],
	["Correndo + □", "Investida com corte"],
	["Disparando + ○", "Deslize"],
	["Disparando + ✕", "Pulo acrobático"],
	["Parado + ○", "Defesa com a espada (segure). Na hora certa: Parry!"],
	["Depois do Parry + □", "Contra-ataque (dano em dobro)"],
	["Parado + ○ (golpe por trás)", "Contragolpe Giratório: na hora certa gira e apara"],
	["Segurar □", "Corte Circular: gira 360° e acerta todos em volta"],
	["✕ e no ar □", "Queda do Oni: golpe do alto com onda de choque"],
	["Andando + ○", "Esquiva (rolamento); corta o fim de um ataque"],
	["✕", "Pular"],
	["Botão ✦ (arma equipada)", "Arremessa kunai/shuriken. Equipe no Inventário"],
	["Botão de vento", "Kamaitachi: corte que solta uma lâmina de vento à distância"],
	["Botão do tornado", "Estilo Vento — Ciclone da Garça: ciclone que puxa, levanta e arremessa (40% de Essência, recarga 12 s)"],
]


func _ready() -> void:
	if mode == "":
		mode = next_mode
	Enemy.attackers = 0
	if mode == "mapa":
		valley = Valley.new()
		add_child(valley)
	else:
		dojo = Dojo.new()
		add_child(dojo)
	if mode == "treino":
		for p in DUMMY_SPOTS:
			var d := Dummy.new()
			d.position = p
			add_child(d)
			dummies.append(d)
			targets.append(d)
	player = Player.new()
	if valley:
		player.position = Vector3(0, valley.ground(0, 0) + 0.05, 0)
		safe_pos = player.position
	add_child(player)
	player.targets = targets
	player.attack_landed.connect(_on_attack_landed)
	player.move_started.connect(_on_move_started)
	player.health_changed.connect(_on_health_changed)
	player.died.connect(_on_player_died)
	player.hurt.connect(_on_player_hurt)
	player.slam.connect(func(_p): rig.add_shake(1.3))
	player.attack_blocked.connect(func(_t): rig.add_shake(0.35))

	var layer := CanvasLayer.new()
	add_child(layer)
	controls = TouchControls.new()
	layer.add_child(controls)
	player.controls = controls
	controls.button_pressed.connect(player.press)

	rig = CameraRig.new()
	rig.target = player
	rig.controls = controls
	add_child(rig)
	_build_hud(layer)
	player.ammo_changed.connect(func(_id, _n): _update_throw_ui())
	player.essence_changed.connect(func(v, m): ess_fill.size.x = 300.0 * v / m)
	player.cyclone_cast.connect(func(_c): rig.add_shake(0.7))
	player.auto_refill = mode == "treino"
	if valley:
		rig.cam.far = 1100.0  # as montanhas ficam longe
		encounters = Encounters.new()
		encounters.game = self
		add_child(encounters)
	sound = SoundDirector.new()
	sound.game = self
	add_child(sound)
	_update_throw_ui()
	if mode in ["combate", "chefe"]:
		wave_pause = 1.5
	var warm := FxWarmup.new()
	warm.game = self
	warm.cover = ColorRect.new()
	warm.cover.color = Color.BLACK
	warm.cover.set_anchors_preset(Control.PRESET_FULL_RECT)
	warm.cover.mouse_filter = Control.MOUSE_FILTER_IGNORE
	layer.add_child(warm.cover)
	add_child(warm)


func spawn_enemy(style: String, pos: Vector3) -> Enemy:
	var e := Enemy.new()
	e.style = style
	e.player = player
	e.position = pos
	var to := player.global_position - pos
	e.facing = atan2(to.x, to.z)
	e.add_to_group("enemies")
	add_child(e)
	e.died.connect(_on_enemy_died)
	e.slammed.connect(func(_p): rig.add_shake(1.6))
	e.enraged.connect(func(x): _center("%s está furioso!" % x.display_name(), 2.0))
	e.healed.connect(func(x, amount): _center("%s bebeu saquê! +%d" % [x.display_name(), int(amount)], 1.6))
	enemies.append(e)
	targets.append(e)
	return e


func _start_wave() -> void:
	wave += 1
	var list: Array = BOSS_WAVES if mode == "chefe" else WAVES
	var idx := (wave - 1) % list.size()
	wave_queue = list[idx].duplicate()
	wave_label.text = "Onda %d" % wave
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


func _on_enemy_died(e: Enemy) -> void:
	kills += 1
	targets.erase(e)
	hits_label.text = "Abates: %d" % kills


func _on_health_changed(hp: float, max_hp: float) -> void:
	hp_fill.size.x = 300.0 * hp / max_hp


func _on_player_hurt(result: String) -> void:
	match result:
		"hit":
			rig.add_shake(0.6)
		"down":
			rig.add_shake(1.0)
		"parried":
			rig.add_shake(0.5)
			_slowmo()
		"blocked":
			rig.add_shake(0.3)


func _slowmo() -> void:
	Engine.time_scale = 0.35
	await get_tree().create_timer(0.3, true, false, true).timeout
	Engine.time_scale = 1.0


func _on_player_died() -> void:
	_center("Você caiu...", 2.6)
	respawn_time = 3.0


func _center(text: String, seconds: float) -> void:
	center_label.text = text
	center_fade = seconds


func _process(delta: float) -> void:
	player.cam_basis = rig.global_transform.basis
	_update_cyclone_ui()
	# limpa inimigos que ja sumiram
	for e in enemies.duplicate():
		if not is_instance_valid(e):
			enemies.erase(e)
			targets.erase(e)
	if mode in ["combate", "chefe"]:
		_combat_step(delta)
	if valley:
		_map_step(delta)
	if center_fade > 0.0:
		center_fade -= delta
		center_label.modulate.a = clampf(center_fade / 0.5, 0.0, 1.0)
	if combo_fade > 0.0:
		combo_fade -= delta
		combo_label.modulate.a = clampf(combo_fade / 0.4, 0.0, 1.0)
	if move_fade > 0.0:
		move_fade -= delta
		move_label.modulate.a = clampf(move_fade / 0.35, 0.0, 1.0)
	if help_time > 0.0:
		help_time -= delta
		help.modulate.a = clampf(help_time / 1.5, 0.0, 1.0)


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
		boss_name.text = boss.display_name()
		boss_fill.size.x = 520.0 * boss.hp / boss.max_hp
	if alive == 0 and wave_queue.is_empty() and wave > 0:
		_center("Onda %d vencida!" % wave, 2.0)
		player._set_hp(player.hp + 30.0)  # recupera um pouco entre as ondas
		wave_pause = 3.0


## Mapa: nome da zona ao entrar, volta a margem se cair na agua.
func _map_step(delta: float) -> void:
	var p := player.global_position
	var id := valley.zone_at(p)
	if id != "" and id != zone:
		zone = id
		_center(id, 2.4)
	fps_time += delta
	if fps_time > 0.5:
		fps_time = 0.0
		fps_label.text = "%d fps" % Engine.get_frames_per_second()
	var boss := encounters.active_boss()
	boss_box.visible = boss != null
	if boss:
		boss_name.text = boss.display_name()
		boss_fill.size.x = 520.0 * boss.hp / boss.max_hp
	if respawn_time > 0.0:
		respawn_time -= delta
		if respawn_time <= 0.0:
			_map_respawn()
		return
	if sinking:
		return
	if p.y < Valley.DEEP_Y:
		_sink()
		return
	safe_time -= delta
	if safe_time <= 0.0 and player.is_on_floor() and p.y > Valley.LAKE.y + 0.3 and valley.walk_dist(p.x, p.z) < 0.5:
		safe_time = 0.4
		safe_pos = p


## Morreu no mapa: volta ao ultimo ponto de retorno e os inimigos tambem voltam.
func _map_respawn() -> void:
	sinking = true
	var tw := create_tween()
	tw.tween_property(black, "color:a", 1.0, 0.35)
	await tw.finished
	safe_pos = encounters.checkpoint_pos()
	player.global_position = safe_pos
	player.velocity = Vector3.ZERO
	player.facing = 0.0
	player.revive()
	rig.follow = safe_pos
	rig.yaw = PI
	encounters.reset()
	sinking = false
	create_tween().tween_property(black, "color:a", 0.0, 0.6)


func _sink() -> void:
	sinking = true
	var tw := create_tween()
	tw.tween_property(black, "color:a", 1.0, 0.35)
	await tw.finished
	player.global_position = safe_pos + Vector3(0, 0.1, 0)
	player.velocity = Vector3.ZERO
	rig.follow = safe_pos
	sinking = false
	create_tween().tween_property(black, "color:a", 0.0, 0.5)


func _next_mode() -> String:
	var i := MODES.find(mode)
	return MODES[(i + 1) % MODES.size()]


func _toggle_mode() -> void:
	next_mode = _next_mode()
	Engine.time_scale = 1.0
	get_tree().paused = false
	get_tree().reload_current_scene()


func _on_attack_landed(_t: Node, power: float) -> void:
	hits += 1
	if mode == "treino":
		hits_label.text = "Golpes: %d" % hits
	rig.add_shake(0.5 + 0.35 * power)
	if player.combo_count >= 2:
		combo_label.text = "Combo x%d" % player.combo_count
		combo_fade = 1.2


func _on_move_started(label: String) -> void:
	move_label.text = label
	move_fade = 1.1


func _toggle_moves() -> void:
	moves_panel.visible = not moves_panel.visible
	help_time = 0.0
	help.modulate.a = 0.0


func _build_hud(layer: CanvasLayer) -> void:
	var theme := Theme.new()
	theme.default_font_size = 24
	var top := HBoxContainer.new()
	top.theme = theme
	top.anchor_left = 1.0
	top.anchor_right = 1.0
	top.offset_left = -480
	top.offset_right = -24
	top.offset_top = 18
	top.offset_bottom = 82
	top.alignment = BoxContainer.ALIGNMENT_END
	layer.add_child(top)
	var anim_btn := Button.new()
	anim_btn.text = "Animações"
	anim_btn.custom_minimum_size = Vector2(170, 60)
	anim_btn.focus_mode = Control.FOCUS_NONE
	anim_btn.pressed.connect(func():
		get_tree().paused = false
		get_tree().change_scene_to_file("res://scenes/viewer.tscn"))
	top.add_child(anim_btn)
	var moves_btn := Button.new()
	moves_btn.text = "Golpes"
	moves_btn.custom_minimum_size = Vector2(130, 60)
	moves_btn.focus_mode = Control.FOCUS_NONE
	moves_btn.pressed.connect(_toggle_moves)
	top.add_child(moves_btn)
	top.move_child(moves_btn, 0)
	mode_btn = Button.new()
	mode_btn.text = MODE_NAMES[_next_mode()]
	mode_btn.custom_minimum_size = Vector2(130, 60)
	mode_btn.focus_mode = Control.FOCUS_NONE
	mode_btn.pressed.connect(_toggle_mode)
	top.add_child(mode_btn)
	top.move_child(mode_btn, 0)
	var inv_btn := Button.new()
	inv_btn.text = "Inventário"
	inv_btn.custom_minimum_size = Vector2(170, 60)
	inv_btn.focus_mode = Control.FOCUS_NONE
	inv_btn.process_mode = Node.PROCESS_MODE_ALWAYS
	inv_btn.pressed.connect(_toggle_inventory)
	top.add_child(inv_btn)
	top.move_child(inv_btn, 0)
	top.offset_left = -830
	_build_inventory(layer, theme)

	moves_panel = PanelContainer.new()
	moves_panel.theme = theme
	moves_panel.visible = false
	moves_panel.anchor_left = 0.5
	moves_panel.anchor_right = 0.5
	moves_panel.offset_left = -330
	moves_panel.offset_right = 330
	moves_panel.offset_top = 100
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(0.03, 0.02, 0.02, 0.86)
	sb.border_color = Color(0.6, 0.15, 0.1)
	sb.set_border_width_all(2)
	sb.set_corner_radius_all(10)
	sb.set_content_margin_all(18)
	moves_panel.add_theme_stylebox_override("panel", sb)
	moves_panel.gui_input.connect(func(e):
		if (e is InputEventMouseButton and e.pressed) or (e is InputEventScreenTouch and e.pressed):
			moves_panel.visible = false)
	layer.add_child(moves_panel)
	var grid := GridContainer.new()
	grid.columns = 2
	grid.add_theme_constant_override("h_separation", 26)
	grid.add_theme_constant_override("v_separation", 8)
	moves_panel.add_child(grid)
	for m in MOVES:
		var k := Label.new()
		k.text = m[0]
		k.add_theme_color_override("font_color", Color(1.0, 0.55, 0.4))
		grid.add_child(k)
		var d := Label.new()
		d.text = m[1]
		grid.add_child(d)

	var info := VBoxContainer.new()
	info.theme = theme
	info.position = Vector2(28, 18)
	info.mouse_filter = Control.MOUSE_FILTER_IGNORE
	layer.add_child(info)
	var title := Label.new()
	title.text = "SAMURAI SOMBRIO  ·  %s" % ("Val Cinerea" if valley else "dojo")
	title.add_theme_font_size_override("font_size", 18)
	title.add_theme_color_override("font_color", Color(0.85, 0.3, 0.25))
	_shadow(title)
	info.add_child(title)
	# vida do jogador
	var hp_holder := Control.new()
	hp_holder.custom_minimum_size = Vector2(304, 22)
	info.add_child(hp_holder)
	hp_back = ColorRect.new()
	hp_back.color = Color(0.05, 0.02, 0.02, 0.8)
	hp_back.size = Vector2(304, 22)
	hp_holder.add_child(hp_back)
	hp_fill = ColorRect.new()
	hp_fill.color = Color(0.75, 0.1, 0.07)
	hp_fill.position = Vector2(2, 2)
	hp_fill.size = Vector2(300, 18)
	hp_holder.add_child(hp_fill)
	hp_holder.visible = mode in ["combate", "chefe", "mapa"]
	# Essencia: barra branco-esverdeada embaixo da vida (tecnicas de vento)
	var ess_holder := Control.new()
	ess_holder.custom_minimum_size = Vector2(304, 12)
	info.add_child(ess_holder)
	var ess_back := ColorRect.new()
	ess_back.color = Color(0.02, 0.05, 0.04, 0.8)
	ess_back.size = Vector2(304, 12)
	ess_holder.add_child(ess_back)
	ess_fill = ColorRect.new()
	ess_fill.color = Color(0.55, 0.95, 0.72)
	ess_fill.position = Vector2(2, 2)
	ess_fill.size = Vector2(300, 8)
	ess_holder.add_child(ess_fill)
	# marca dos 40% (custo do Ciclone da Garca)
	var mark := ColorRect.new()
	mark.color = Color(1, 1, 1, 0.5)
	mark.position = Vector2(2 + 300.0 * Player.CYCLONE_COST / Player.ESSENCE_MAX, 0)
	mark.size = Vector2(2, 12)
	ess_holder.add_child(mark)
	wave_label = Label.new()
	wave_label.text = ""
	_shadow(wave_label)
	info.add_child(wave_label)
	hits_label = Label.new()
	hits_label.text = "Golpes: 0" if mode == "treino" else "Abates: 0"
	_shadow(hits_label)
	info.add_child(hits_label)
	if valley:
		fps_label = Label.new()
		fps_label.add_theme_font_size_override("font_size", 18)
		_shadow(fps_label)
		info.add_child(fps_label)
		black = ColorRect.new()
		black.color = Color(0, 0, 0, 0)
		black.set_anchors_preset(Control.PRESET_FULL_RECT)
		black.mouse_filter = Control.MOUSE_FILTER_IGNORE
		layer.add_child(black)
	combo_label = Label.new()
	combo_label.add_theme_font_size_override("font_size", 34)
	combo_label.add_theme_color_override("font_color", Color(1.0, 0.45, 0.3))
	combo_label.modulate.a = 0.0
	_shadow(combo_label)
	info.add_child(combo_label)

	move_label = Label.new()
	move_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	move_label.anchor_left = 0.0
	move_label.anchor_right = 1.0
	move_label.anchor_top = 1.0
	move_label.anchor_bottom = 1.0
	move_label.offset_top = -120
	move_label.offset_bottom = -70
	move_label.add_theme_font_size_override("font_size", 34)
	move_label.add_theme_color_override("font_color", Color(1.0, 0.4, 0.28))
	move_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	move_label.modulate.a = 0.0
	_shadow(move_label)
	layer.add_child(move_label)

	center_label = Label.new()
	center_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	center_label.anchor_right = 1.0
	center_label.anchor_top = 0.3
	center_label.anchor_bottom = 0.3
	center_label.offset_bottom = 60
	center_label.add_theme_font_size_override("font_size", 46)
	center_label.add_theme_color_override("font_color", Color(0.95, 0.85, 0.75))
	center_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	center_label.modulate.a = 0.0
	_shadow(center_label)
	layer.add_child(center_label)

	# barra do chefe
	boss_box = VBoxContainer.new()
	boss_box.anchor_left = 0.5
	boss_box.anchor_right = 0.5
	boss_box.offset_left = -262
	boss_box.offset_right = 262
	boss_box.offset_top = 96
	boss_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	boss_box.visible = false
	layer.add_child(boss_box)
	boss_name = Label.new()
	boss_name.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	boss_name.add_theme_font_size_override("font_size", 24)
	boss_name.add_theme_color_override("font_color", Color(1.0, 0.5, 0.4))
	_shadow(boss_name)
	boss_box.add_child(boss_name)
	var bb := Control.new()
	bb.custom_minimum_size = Vector2(524, 16)
	boss_box.add_child(bb)
	var bback := ColorRect.new()
	bback.color = Color(0.05, 0.02, 0.02, 0.85)
	bback.size = Vector2(524, 16)
	bb.add_child(bback)
	boss_fill = ColorRect.new()
	boss_fill.color = Color(0.85, 0.12, 0.05)
	boss_fill.position = Vector2(2, 2)
	boss_fill.size = Vector2(520, 12)
	bb.add_child(boss_fill)

	help = Label.new()
	help.text = "Quadrado: ataque leve (combo)   Triângulo: ataque forte   X: pular   Bola: esquivar\nParado + Bola: defesa   X e Quadrado no ar: Queda do Oni   Botão Golpes: lista completa"
	help.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	help.anchor_left = 0.0
	help.anchor_right = 1.0
	help.offset_top = 110
	help.offset_bottom = 180
	help.add_theme_font_size_override("font_size", 22)
	help.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_shadow(help)
	layer.add_child(help)


## Inventario: armas de arremesso. Tocar equipa (vai para a mao esquerda);
## tocar de novo desequipa. O jogo fica pausado enquanto esta aberto.
func _build_inventory(layer: CanvasLayer, theme: Theme) -> void:
	inv_panel = PanelContainer.new()
	inv_panel.theme = theme
	inv_panel.visible = false
	inv_panel.process_mode = Node.PROCESS_MODE_ALWAYS
	inv_panel.anchor_left = 0.5
	inv_panel.anchor_right = 0.5
	inv_panel.offset_left = -360
	inv_panel.offset_right = 360
	inv_panel.offset_top = 88
	var sb := StyleBoxFlat.new()
	sb.bg_color = Color(0.03, 0.02, 0.02, 0.92)
	sb.border_color = Color(0.75, 0.55, 0.2)
	sb.set_border_width_all(2)
	sb.set_corner_radius_all(10)
	sb.set_content_margin_all(20)
	inv_panel.add_theme_stylebox_override("panel", sb)
	layer.add_child(inv_panel)
	var box := VBoxContainer.new()
	box.add_theme_constant_override("separation", 10)
	inv_panel.add_child(box)
	var title := Label.new()
	title.text = "Inventário  ·  armas de arremesso"
	title.add_theme_font_size_override("font_size", 28)
	title.add_theme_color_override("font_color", Color(0.96, 0.78, 0.36))
	box.add_child(title)
	var tip := Label.new()
	tip.text = "Toque para equipar na mão esquerda. Toque de novo para guardar."
	tip.add_theme_font_size_override("font_size", 20)
	tip.add_theme_color_override("font_color", Color(0.8, 0.75, 0.7))
	box.add_child(tip)
	for id in Throwables.ORDER:
		var b := Button.new()
		b.custom_minimum_size = Vector2(680, 64)
		b.alignment = HORIZONTAL_ALIGNMENT_LEFT
		b.focus_mode = Control.FOCUS_NONE
		b.pressed.connect(_on_inventory_pick.bind(id))
		box.add_child(b)
		inv_buttons[id] = b
	var vols := HBoxContainer.new()
	vols.add_theme_constant_override("separation", 24)
	vols.add_child(_volume_row("Música", "Musica"))
	vols.add_child(_volume_row("Efeitos", "Efeitos"))
	box.add_child(vols)
	var close := Button.new()
	close.text = "Fechar"
	close.custom_minimum_size = Vector2(200, 60)
	close.focus_mode = Control.FOCUS_NONE
	close.pressed.connect(_toggle_inventory)
	box.add_child(close)


## Linha de volume (fica guardada no celular).
func _volume_row(text: String, bus: String) -> HBoxContainer:
	SoundDirector.setup_buses()
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 18)
	var l := Label.new()
	l.text = text
	l.custom_minimum_size = Vector2(84, 52)
	l.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	row.add_child(l)
	var s := HSlider.new()
	s.name = "Volume" + bus
	s.max_value = 1.0
	s.step = 0.05
	s.value = SoundDirector.master[bus]
	s.custom_minimum_size = Vector2(226, 52)
	s.focus_mode = Control.FOCUS_NONE
	s.value_changed.connect(func(v: float):
		SoundDirector.master[bus] = v
		SoundDirector.apply_volume())
	s.drag_ended.connect(func(_c): SoundDirector.save_volume())
	row.add_child(s)
	return row


func _toggle_inventory() -> void:
	inv_panel.visible = not inv_panel.visible
	help_time = 0.0
	help.modulate.a = 0.0
	moves_panel.visible = false
	get_tree().paused = inv_panel.visible
	_update_throw_ui()


func _on_inventory_pick(id: String) -> void:
	if player.equipped == id:
		player.unequip()
	else:
		player.equip(id)
	_update_throw_ui()


## Botao do Ciclone da Garca: cinza sem Essencia, fatia de recarga.
func _update_cyclone_ui() -> void:
	var has_ess := player.essence >= Player.CYCLONE_COST
	var cd := player.cyclone_cd
	if has_ess != controls.cyclone_ready or cd > 0.0 or controls.cyclone_cd > 0.0:
		controls.cyclone_ready = has_ess
		controls.cyclone_cd = cd
		controls.cyclone_cd_max = Player.CYCLONE_COOLDOWN
		controls.queue_redraw()


func _update_throw_ui() -> void:
	var eq := player.equipped
	controls.throw_visible = eq != ""
	controls.throw_count = int(player.ammo.get(eq, 0))
	controls.queue_redraw()
	for id in inv_buttons:
		var b: Button = inv_buttons[id]
		var d: Dictionary = Throwables.ITEMS[id]
		var mark := "✔  " if id == eq else "     "
		b.text = "%s%s      %d / %d%s" % [mark, d["name"], int(player.ammo.get(id, 0)), int(d["max"]), "      (equipado)" if id == eq else ""]
		b.modulate = Color(1.0, 0.85, 0.45) if id == eq else Color.WHITE


func _shadow(l: Label) -> void:
	l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.85))
	l.add_theme_constant_override("shadow_offset_x", 2)
	l.add_theme_constant_override("shadow_offset_y", 2)
