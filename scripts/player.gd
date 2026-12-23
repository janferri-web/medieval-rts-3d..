class_name Player
extends CharacterBody3D
## Samurai controlado pelo jogador.
## □ ataque leve (combo de 3)  △ ataque forte  ✕ pular  ○ esquivar.
## Golpes por situacao (sem R1/L1): correndo + □ investida, disparando + ○
## deslize, disparando + ✕ pulo acrobatico, △ no ritmo = combo pesado,
## □ □ △ = finalizador de ombro, segurar △ = corte de energia.

signal attack_landed(target: Node, strength: float)
signal move_started(label: String)
signal attack_blocked(target: Node)
signal health_changed(hp: float, max_hp: float)
signal hurt(result: String)  # "hit", "down", "blocked", "parried", "dodged"
signal died
signal slam(pos: Vector3)
signal ammo_changed(id: String, count: int)
signal essence_changed(value: float, max_value: float)
signal cyclone_cast(cyclone: Node3D)

enum State { MOVE, ATTACK, RECOVER, DODGE, AIR, LAND, TRI_HOLD, CHARGE, SHOOT, SLIDE, BLOCK, HURT, DOWN, DEAD, PLUNGE, THROW, CYCLONE, PICKUP, SCARED, SWIM, CLIMB_OUT }

const WALK_SPEED := 1.7
const RUN_SPEED := 4.3
const SPRINT_SPEED := 6.6
const SPRINT_AFTER := 0.9  # segundos com o joystick no maximo
const TURN_SPEED := 12.0
const GRAVITY := 16.0
const JUMP_SPEED := 6.2
const DODGE_TIME := 0.62
const DODGE_DIST := 3.6
const BUFFER_TIME := 0.35  # quanto tempo um botao apertado "fica guardado"
const BLADE_ACTIVE_SPEED := 20.0  # m/s da ponta da lamina = golpe valendo
const HOLD_TIME := 0.22  # segurar △ mais que isso = carregar o corte de energia
const CHARGE_MIN := 0.3  # carga minima para soltar o corte
const CHARGE_FULL := 1.1
const SLIDE_TIME := 1.05
const SLIDE_SPEED := 8.5
const NINJA_JUMP_SPEED := 7.0
const MAX_HP := 100.0
const PARRY_WINDOW := 0.25  # defesa comecada ate 0,25 s antes do golpe = parry
const COUNTER_TIME := 1.3  # depois do parry, o proximo golpe e contra-ataque (dano x2)
const SLAM_RADIUS := 2.4
const SPIN_HOLD := 0.32  # segurar □ ate aqui (no 1o corte) = Corte Circular
const SPIN_RADIUS := 2.5
const SPIN_TIME := 0.5  # duracao da volta completa (s)

## Golpes: animacao, velocidade, recuperacao, proximo com □ (next) e com △ (tri),
## avanco (m), forca. start/end recortam um trecho da animacao. body = golpe de
## corpo (acerta pela distancia na janela "hit", nao pela lamina).
const ATTACKS := {
	"light1": {"anim": "Sword_Regular_A", "speed": 1.05, "rec": "Sword_Regular_A_Rec", "next": "light2", "tri": "heavy2", "lunge": 0.7, "power": 1.0},
	"light2": {"anim": "Sword_Regular_B", "speed": 1.05, "rec": "Sword_Regular_B_Rec", "next": "light3", "tri": "shoulder", "lunge": 0.7, "power": 1.0},
	"light3": {"anim": "Sword_Regular_C", "speed": 1.2, "rec": "", "next": "", "lunge": 1.1, "power": 1.6, "cancel": 0.62},
	"heavy": {"anim": "Sword_Attack", "speed": 1.15, "rec": "", "next": "", "tri": "heavy2", "lunge": 1.2, "power": 2.2, "cancel": 0.6},
	"heavy2": {"anim": "Sword_Heavy_Combo", "start": 1.45, "end": 2.3, "speed": 1.1, "rec": "", "next": "", "tri": "heavy3", "lunge": 0.8, "power": 1.8, "label": "Combo pesado"},
	"heavy3": {"anim": "Sword_Heavy_Combo", "start": 2.3, "end": 3.9, "speed": 1.15, "rec": "", "next": "", "lunge": 0.6, "power": 2.8, "cancel": 0.6, "label": "Golpe esmagador"},
	"dash": {"anim": "Sword_Dash", "end": 1.4, "speed": 1.15, "rec": "", "next": "", "lunge": 3.2, "lunge_t": 0.32, "reach": 4.6, "power": 2.0, "cancel": 0.55, "label": "Investida"},
	"spin": {"anim": "Sword_Regular_C", "speed": 1.0, "rec": "", "next": "", "lunge": 0.25, "power": 1.6, "spin": true, "cancel": 0.8, "label": "Corte Circular"},
	# Kamaitachi: corte horizontal que solta uma lamina de vento (release = s da animacao)
	"kamaitachi": {"anim": "Sword_Regular_B", "speed": 0.95, "rec": "Sword_Regular_B_Rec", "next": "", "lunge": 0.25, "power": 1.2, "wind": true, "release": 0.25, "reach": 10.0, "label": "Kamaitachi"},
	"shoulder": {"anim": "Shield_OneShot", "speed": 1.1, "rec": "", "next": "", "lunge": 1.0, "power": 1.8, "body": true, "hit": [0.1, 0.4], "label": "Finalizador"},
}

var samurai: Samurai
var trail: SwordTrail
var controls: TouchControls
var cam_basis := Basis.IDENTITY  # orientacao da camera (para mover relativo a ela)
var targets: Array = []  # bonecos que podem ser atingidos

var state := State.MOVE
var state_time := 0.0
var facing := 0.0  # angulo em Y
var move_input := Vector2.ZERO
var full_tilt_time := 0.0
var buffered := ""
var buffer_left := 0.0
var attack_id := ""
var attack_len := 0.0
var lunge_dir := Vector3.ZERO
var dodge_dir := Vector3.ZERO
var hit_this_swing := {}
var _prev_blade := []  # [base, tip] do quadro anterior (para o golpe nao "atravessar" o alvo)
const WINDOW_MARGIN := 0.04
const STRIKE_RANGE := 0.95  # distancia ideal ate o alvo: o avanco para ai
var lock_target: Node3D = null
var windows := {}  # animacao -> [[inicio, fim], ...] em segundos da animacao
var hitstop := 0.0
var loco_anim := ""
var combo_count := 0
var charge := 0.0
var ninja := false  # pulo acrobatico
var slide_dir := Vector3.ZERO
var orb: MeshInstance3D  # energia acumulando na mao esquerda
var orb_mat: StandardMaterial3D
var orb_light: OmniLight3D
var waves: Array = []  # cortes de energia lancados (para testes)
var hp := MAX_HP
var attack_serial := 0  # muda a cada golpe (os inimigos usam para reagir)
var counter_time := 0.0
var crit_attack := false
var plunge_phase := 0
var plunge_t := 0.0
var knock_dir := Vector3.ZERO
var spin_from := 0.0
var spin_t0 := -1.0  # inicio da volta (state_time)
var square_hold := 0.0  # ha quanto tempo o □ esta apertado
## Armas de arremesso (inventario): municao por item e o que esta na mao esquerda.
var ammo := {}
var equipped := ""
var throw_mode := false  # arma de arremesso na mao direita, katana na bainha
var auto_refill := false  # modo treino: recarrega sozinho quando acaba
var refill_wait := 0.0
var throw_released := false
var throw_release_t := 0.0
var throw_end_t := 0.0
var throw_dir := Vector3.ZERO
var throw_target: Node3D = null
var thrown: Array = []  # projeteis lancados (para testes)
var wind_fired := false
var winds: Array = []  # laminas de vento lancadas (para testes)

# Estilo Vento - Ciclone da Garca
const ESSENCE_MAX := 100.0
const ESSENCE_REGEN := 3.5  # por segundo (40% volta em ~11 s)
const CYCLONE_COST := 40.0
const CYCLONE_COOLDOWN := 12.0
const CYCLONE_ANIM := "Sword_Heavy_Combo"
const CYCLONE_START := 1.45  # tronco torcido para tras, katana atras
const CYCLONE_CHARGE_END := 1.68  # ate aqui: concentrando, devagar
const CYCLONE_RELEASE := 1.79  # lamina passando na frente: nasce o ciclone
const CYCLONE_END := 2.25
const CYCLONE_CHARGE_SPEED := 0.4
const CYCLONE_CUT_SPEED := 1.2
var essence := ESSENCE_MAX
# recolher um achado
const PICK_TOUCH := {"Recolher": 0.5, "Recolher_Bau": 0.55}  # s da animacao em que a mao encosta
const PICK_SPEED := 1.15
const PICK_NEAR := 0.62
var pick_at := Vector3.ZERO
var pick_anim := ""
var pick_phase := 0  # 0 chegando, 1 abaixando, 2 ja pegou
var pick_begin: Callable
var pick_touch: Callable
var scare_from: Node3D
const SCARED_TIME := 1.15

# Nado: joystick anda, X sobe, Bola mergulha. Solto, o corpo fica onde esta.
const SWIM_IN := 1.3  # agua acima disto (do pe a superficie): comeca a nadar
const SWIM_OUT := 1.1  # com pe no chao e agua mais rasa: volta a andar
const SWIM_FLOAT := 1.38  # pe a esta distancia da superficie: boiando
const SWIM_SPEED := 2.3
const SWIM_FAST := 3.5
const SWIM_RISE := 2.1
const LEDGE := 3.2  # beira ate esta altura (acima do pe) da para subir da agua
const LEDGE_TIME := 0.85
var world: Valley  # diz onde ha agua
var diving := false  # mergulhou de proposito; senao o corpo sobe sozinho
var ledge_from := Vector3.ZERO
var ledge_to := Vector3.ZERO
var cyclone_cd := 0.0
var cyclone_fired := false
var cyclones: Array = []  # ciclones lancados (para testes)


func _ready() -> void:
	_setup_input_map()
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.32
	cap.height = 1.75
	cs.shape = cap
	cs.position.y = 0.875
	add_child(cs)
	floor_snap_length = 0.3
	collision_mask = 1 | 2 | 4  # paredes/chao + bonecos + inimigos
	samurai = Samurai.new()
	add_child(samurai)
	trail = SwordTrail.new()
	add_child(trail)
	_build_orb()
	_compute_hit_windows()
	samurai.play("Sword_Idle", 0.0)
	loco_anim = "Sword_Idle"
	refill()


func _build_orb() -> void:
	var slot := BoneAttachment3D.new()
	slot.bone_name = "LeftHand"
	samurai.skeleton.add_child(slot)
	orb = MeshInstance3D.new()
	var sm := SphereMesh.new()
	sm.radius = 0.5
	sm.height = 1.0
	orb.mesh = sm
	orb_mat = StandardMaterial3D.new()
	orb_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	orb_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	orb_mat.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	orb_mat.albedo_color = Color(1.0, 0.08, 0.04, 0.7)
	orb.material_override = orb_mat
	orb.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	orb.position = Vector3(0, 0.12, 0.04)
	orb.visible = false
	slot.add_child(orb)
	orb_light = OmniLight3D.new()
	orb_light.light_color = Color(1.0, 0.2, 0.1)
	orb_light.omni_range = 3.5
	orb_light.light_energy = 0.0
	orb.add_child(orb_light)


## Teclado (para testar no computador): WASD mover, J □, I △, K ✕, L ○.
func _setup_input_map() -> void:
	var keys := {"move_left": KEY_A, "move_right": KEY_D, "move_up": KEY_W, "move_down": KEY_S,
		"square": KEY_J, "triangle": KEY_I, "cross": KEY_K, "circle": KEY_L, "throw": KEY_U, "wind": KEY_O, "cyclone": KEY_P}
	for a in keys:
		if not InputMap.has_action(a):
			InputMap.add_action(a)
			var ev := InputEventKey.new()
			ev.physical_keycode = keys[a]
			InputMap.action_add_event(a, ev)


## Janelas em que a lamina corta de verdade: onde a ponta passa de 20 m/s.
## windows[id] = [[inicio, fim], ...] em segundos da animacao, so no trecho do golpe.
func _compute_hit_windows() -> void:
	var per_anim := {}
	for id in ATTACKS:
		var an: String = ATTACKS[id]["anim"]
		if not per_anim.has(an) and not ATTACKS[id].get("body", false):
			per_anim[an] = _blade_windows(an)
	for id in ATTACKS:
		var data: Dictionary = ATTACKS[id]
		if data.get("body", false):
			windows[id] = [data["hit"]]
			continue
		var a0: float = data.get("start", 0.0)
		var a1: float = data.get("end", 99.0)
		var list: Array = []
		for w in per_anim[data["anim"]]:
			if w[1] > a0 and w[0] < a1:
				if not list.is_empty() and w[0] - list.back()[1] < 0.05:
					list.back()[1] = minf(w[1], a1)  # junta janelas quase coladas
				else:
					list.append([maxf(w[0], a0), minf(w[1], a1)])
		windows[id] = list
	samurai.anim.stop()


func _blade_windows(an: String) -> Array:
	var sk := samurai.skeleton
	var hand := sk.find_bone("RightHand")
	var a := samurai.anim.get_animation(an)
	samurai.play(an, 0.0)
	var list: Array = []
	var prev := Vector3.ZERO
	var start := -1.0
	var t := 0.0
	var dt := 1.0 / 60.0
	while t <= a.length + 0.001:
		samurai.anim.seek(t, true)
		var kt: Transform3D = sk.get_bone_global_pose(hand) * samurai.katana.transform
		var tip := kt * Vector3(-0.48, 0.03, 0)
		var fast := t > 0.0 and tip.distance_to(prev) / dt > BLADE_ACTIVE_SPEED
		if fast and start < 0.0:
			start = t - dt
		elif not fast and start >= 0.0:
			list.append([start, t])
			start = -1.0
		prev = tip
		t += dt
	if start >= 0.0:
		list.append([start, a.length])
	return list


func press(button: String) -> void:
	buffered = button
	buffer_left = BUFFER_TIME


func _physics_process(delta: float) -> void:
	_tick_essence(delta)
	if hitstop > 0.0:
		hitstop -= delta
		if hitstop <= 0.0:
			samurai.anim.speed_scale = 1.0
		return
	_read_input(delta)
	state_time += delta
	counter_time = maxf(counter_time - delta, 0.0)
	if buffer_left > 0.0:
		buffer_left -= delta
		if buffer_left <= 0.0:
			buffered = ""
	match state:
		State.MOVE:
			_state_move(delta)
		State.ATTACK:
			_state_attack(delta)
		State.RECOVER:
			_state_recover(delta)
		State.DODGE:
			_state_dodge(delta)
		State.AIR:
			_state_air(delta)
		State.LAND:
			_state_land(delta)
		State.TRI_HOLD:
			_state_tri_hold(delta)
		State.CHARGE:
			_state_charge(delta)
		State.SHOOT:
			_state_shoot(delta)
		State.SLIDE:
			_state_slide(delta)
		State.BLOCK:
			_state_block(delta)
		State.HURT:
			_state_hurt(delta)
		State.DOWN:
			_state_down(delta)
		State.DEAD:
			_state_dead(delta)
		State.PLUNGE:
			_state_plunge(delta)
		State.THROW:
			_state_throw(delta)
		State.CYCLONE:
			_state_cyclone(delta)
		State.PICKUP:
			_state_pickup(delta)
		State.SCARED:
			_state_scared(delta)
		State.SWIM:
			_state_swim(delta)
		State.CLIMB_OUT:
			_state_climb_out()
	if state not in [State.SWIM, State.CLIMB_OUT, State.DEAD] and water_over() > SWIM_IN:
		_start_swim()
	if not is_on_floor() and state not in [State.AIR, State.PLUNGE, State.SWIM, State.CLIMB_OUT]:
		velocity.y -= GRAVITY * delta
	move_and_slide()
	samurai.rotation.y = facing
	_update_item(delta)
	trail.add_sample(samurai.trail_base(), samurai.trail_tip())


func _read_input(delta: float) -> void:
	var v := Vector2.ZERO
	if controls:
		v = controls.move
	var kb := Input.get_vector("move_left", "move_right", "move_up", "move_down")
	if kb.length() > v.length():
		v = kb
	move_input = v.limit_length(1.0)
	if move_input.length() > 0.95:
		full_tilt_time += delta
	else:
		full_tilt_time = 0.0
	for b in ["square", "triangle", "cross", "circle", "throw", "wind", "cyclone"]:
		if Input.is_action_just_pressed(b):
			press(b)
	square_hold = square_hold + delta if _square_held() else 0.0


## Direcao no mundo a partir do joystick, relativa a camera.
func world_dir(v: Vector2) -> Vector3:
	var f := -cam_basis.z
	f.y = 0.0
	f = f.normalized()
	var r := cam_basis.x
	r.y = 0.0
	r = r.normalized()
	return (r * v.x - f * v.y)


func _face_towards(dir: Vector3, delta: float, speed := TURN_SPEED) -> void:
	if dir.length() < 0.01:
		return
	var target := atan2(dir.x, dir.z)
	facing = lerp_angle(facing, target, clampf(speed * delta, 0.0, 1.0))


func forward() -> Vector3:
	return Vector3(sin(facing), 0, cos(facing))


func _enter(s: State) -> void:
	if s != State.SWIM:
		samurai.position.y = 0.0
	if state == State.CYCLONE and s != State.CYCLONE:
		samurai.anim.speed_scale = 1.0  # a concentracao mexe na velocidade
	if state == State.PICKUP and s != State.PICKUP:
		samurai.hold_prop(null)
		_set_throw_mode(throw_mode)  # a arma volta para a mao
	state = s
	state_time = 0.0


func _take(button: String) -> bool:
	if buffered == button:
		buffered = ""
		buffer_left = 0.0
		return true
	return false


# ------------------------------------------------------------------ estados

func _state_move(delta: float) -> void:
	if _try_actions():
		return
	var dir := world_dir(move_input)
	var mag := move_input.length()
	var speed := 0.0
	var anim := "Sword_Idle"
	var anim_speed := 1.0
	if mag > 0.12:
		if full_tilt_time > SPRINT_AFTER:
			speed = SPRINT_SPEED
			anim = "Sprint"
			anim_speed = 1.0
		elif mag > 0.6:
			speed = RUN_SPEED
			anim = "Jog_Fwd"
			anim_speed = 1.05
		else:
			speed = WALK_SPEED * clampf(mag / 0.6, 0.5, 1.0)
			anim = "Walk"
			anim_speed = speed / WALK_SPEED
		_face_towards(dir, delta)
	var hv := dir.normalized() * speed
	var acc := 30.0 if speed > 0.0 else 22.0
	velocity.x = move_toward(velocity.x, hv.x, acc * delta)
	velocity.z = move_toward(velocity.z, hv.z, acc * delta)
	if anim != loco_anim:
		samurai.play(anim, 0.18, anim_speed)
		loco_anim = anim
	else:
		samurai.anim.speed_scale = anim_speed if anim == "Walk" else 1.0
	if not is_on_floor() and velocity.y < -2.0:
		_start_fall()


## Acoes que podem comecar a partir do movimento livre.
func _try_actions() -> bool:
	if not is_on_floor():
		return false
	var running := loco_anim in ["Jog_Fwd", "Sprint"] and move_input.length() > 0.6
	var sprinting := loco_anim == "Sprint" and move_input.length() > 0.6
	if _take("square"):
		_start_attack("dash" if running else "light1")
		return true
	if _take("triangle"):
		# toque = ataque forte; segurando = carrega o corte de energia
		_enter(State.TRI_HOLD)
		return true
	if _take("circle"):
		if sprinting:
			_start_slide()
		elif move_input.length() < 0.3:
			_start_block()  # parado: defesa com a espada
		else:
			_start_dodge()
		return true
	if _take("cross"):
		_start_jump(sprinting)
		return true
	if _take("wind"):
		_start_attack("kamaitachi")
		return true
	if _take("cyclone"):
		if can_cyclone():
			_start_cyclone()
			return true
		move_started.emit("Essência insuficiente" if essence < CYCLONE_COST else "Ciclone recarregando: %d s" % ceili(cyclone_cd))
	if _take("throw"):
		if equipped != "" and not throw_mode:
			_set_throw_mode(true)  # guarda a katana e pega a arma de arremesso
		if can_throw():
			_start_throw()
			return true
	return false


func _square_held() -> bool:
	return (controls != null and controls.held.has("square")) or Input.is_action_pressed("square")


func _tri_held() -> bool:
	return (controls != null and controls.held.has("triangle")) or Input.is_action_pressed("triangle")


func _start_attack(id: String, chained := false) -> void:
	_sword_mode()
	var data: Dictionary = ATTACKS[id]
	attack_id = id
	_enter(State.ATTACK)
	samurai.anim.speed_scale = 1.0
	var a0: float = data.get("start", 0.0)
	var a1: float = minf(data.get("end", 99.0), samurai.anim.get_animation(data["anim"]).length)
	samurai.play(data["anim"], 0.1 if a0 > 0.0 else 0.08, data["speed"])
	if a0 > 0.0:
		samurai.anim.seek(a0, true)
	attack_len = (a1 - a0) / float(data["speed"])
	loco_anim = ""
	hit_this_swing.clear()
	_prev_blade = []
	combo_count = combo_count + 1 if chained else 1
	attack_serial += 1
	crit_attack = counter_time > 0.0
	if crit_attack:
		counter_time = 0.0
		move_started.emit("Contra-ataque!")
	elif data.has("label"):
		move_started.emit(data["label"])
	# mira: alvo proximo na frente, senao a direcao do joystick
	var aim := _auto_target(data.get("reach", 3.2))
	if aim == Vector3.ZERO:
		aim = world_dir(move_input)
	if aim.length() > 0.1:
		facing = atan2(aim.x, aim.z)
	lunge_dir = forward()
	wind_fired = false
	var wind: bool = data.get("wind", false)
	trail.color_base = Color(0.3, 0.5, 0.75) if wind else Color(1.0, 0.15, 0.08)
	trail.color_tip = Color(0.5, 0.68, 0.88) if wind else Color(1.0, 0.35, 0.2)
	if data.get("spin", false):
		spin_from = facing
		spin_t0 = -1.0


func _auto_target(reach := 3.2) -> Vector3:
	# alvo mais perto e mais alinhado com a direcao desejada (joystick ou frente)
	lock_target = null
	var best := Vector3.ZERO
	var best_score := INF
	var want := world_dir(move_input)
	var ref := want.normalized() if want.length() > 0.2 else forward()
	for t in targets:
		if not is_instance_valid(t):
			continue
		var d: Vector3 = (t as Node3D).global_position - global_position
		d.y = 0.0
		var dist := d.length()
		if dist > reach or dist < 0.01:
			continue
		var align := ref.dot(d / dist)
		if align < 0.3:
			continue
		var score := dist * (1.0 + 2.0 * (1.0 - align))
		if score < best_score:
			best_score = score
			best = d / dist
			lock_target = t
	return best


func _state_attack(delta: float) -> void:
	var data: Dictionary = ATTACKS[attack_id]
	var an: String = data["anim"]
	var t_anim := samurai.anim.current_animation_position
	# avanco: passo curto para frente no inicio do golpe
	var lunge_t: float = data.get("lunge_t", 0.22)
	var v := 0.0
	if state_time < lunge_t:
		v = float(data["lunge"]) / lunge_t * (1.0 - state_time / lunge_t) * 2.0
	if lock_target:
		var to := lock_target.global_position - global_position
		to.y = 0.0
		var room := to.length() - STRIKE_RANGE
		v = clampf(v, -2.5, maxf(room, 0.0) / maxf(get_physics_process_delta_time(), 0.001))
		if room < -0.25:
			v = -2.0  # colado demais: recua um pouco para a lamina ter espaco
	velocity.x = lunge_dir.x * v
	velocity.z = lunge_dir.z * v
	# corte valendo?
	var active := false
	var body: bool = data.get("body", false)
	for w in windows.get(attack_id, []):
		if t_anim >= w[0] - WINDOW_MARGIN and t_anim <= w[1] + WINDOW_MARGIN:
			active = true
	var w_end := _window_end(attack_id)
	if data.get("spin", false):
		_spin_step()
	elif data.get("wind", false):
		trail.emitting = active or (trail.emitting and t_anim < w_end + 0.05)
		if not wind_fired and t_anim >= float(data["release"]):
			_fire_wind()
	elif body:
		trail.emitting = false
		if active:
			_check_body_hits(float(data["power"]))
	else:
		trail.emitting = active or (trail.emitting and t_anim < w_end + 0.05)
		if active:
			_check_hits(float(data["power"]))
		else:
			_prev_blade = []
	# segurou □ no primeiro corte: emenda no Corte Circular
	if t_anim > w_end and _try_spin():
		return
	# combo: proximo golpe guardado, entra assim que o corte atual termina
	if t_anim > w_end and _try_chain(data):
		return
	# cancelar na esquiva depois do corte
	if t_anim > w_end and _take("circle"):
		trail.emitting = false
		if move_input.length() < 0.3:
			_start_block()
		else:
			_start_dodge()
		return
	var cancel: float = data.get("cancel", 1.0)
	if data.has("cancel") and state_time > attack_len * cancel and (move_input.length() > 0.3 or buffered != ""):
		trail.emitting = false
		_enter(State.MOVE)
		return
	if state_time >= attack_len - 0.02 or t_anim >= float(data.get("end", 99.0)) - 0.01:
		trail.emitting = false
		if data["rec"] != "":
			_enter(State.RECOVER)
			samurai.play(data["rec"], 0.06, 1.1)
		else:
			_enter(State.MOVE)


## □ ainda segurado depois do 1o corte: emenda no Corte Circular.
func _try_spin() -> bool:
	if attack_id != "light1" or square_hold < SPIN_HOLD:
		return false
	trail.emitting = false
	_start_attack("spin", true)
	return true


## Corte Circular: o corpo gira 360 graus durante o corte e a lamina acerta
## quem estiver em volta quando passa por ele.
func _spin_step() -> void:
	var ws: Array = windows.get(attack_id, [])
	var w0: float = ws[0][0] if not ws.is_empty() else 0.3
	var t_anim := samurai.anim.current_animation_position
	if spin_t0 < 0.0 and t_anim >= w0 - 0.12:
		spin_t0 = state_time
	if spin_t0 < 0.0:
		trail.emitting = false
		return
	var p := clampf((state_time - spin_t0) / SPIN_TIME, 0.0, 1.0)
	var eased := p * p * (3.0 - 2.0 * p)
	facing = spin_from - TAU * eased
	samurai.rotation.y = facing
	trail.emitting = p < 1.0
	if p >= 1.0:
		return
	# a volta toda acerta todo mundo em volta (cada um uma vez)
	for t in targets:
		if not is_instance_valid(t) or hit_this_swing.has(t):
			continue
		var d: Vector3 = (t as Node3D).global_position - global_position
		d.y = 0.0
		if d.length() > SPIN_RADIUS:
			continue
		var ang := absf(angle_difference(facing, atan2(d.x, d.z)))
		if ang < 0.9 or p > 0.97:
			hit_this_swing[t] = true
			_deliver(t, d, float(ATTACKS[attack_id]["power"]))


## □ ou △ guardado continua o combo (next / tri do golpe atual).
func _try_chain(data: Dictionary) -> bool:
	var next: String = data.get("next", "")
	if next != "" and buffered == "square":
		_take("square")
		trail.emitting = false
		_start_attack(next, true)
		return true
	var tri: String = data.get("tri", "")
	if tri != "" and buffered == "triangle":
		_take("triangle")
		trail.emitting = false
		_start_attack(tri, true)
		return true
	return false


func _window_end(id: String) -> float:
	var ws: Array = windows.get(id, [])
	if ws.is_empty():
		return 0.0
	return ws.back()[1]


func _state_recover(_delta: float) -> void:
	velocity.x = move_toward(velocity.x, 0.0, 20.0 * _delta)
	velocity.z = move_toward(velocity.z, 0.0, 20.0 * _delta)
	if _try_spin():
		return
	# combo atrasado: □/△ durante a recuperacao ainda continua o combo
	if state_time < 0.55 and _try_chain(ATTACKS[attack_id]):
		return
	if state_time > 0.12 and (buffered != "" or move_input.length() > 0.3):
		_enter(State.MOVE)
		_state_move(_delta)
		return
	if not samurai.anim.is_playing():
		_enter(State.MOVE)


func _start_dodge() -> void:
	_enter(State.DODGE)
	var d := world_dir(move_input)
	dodge_dir = d.normalized() if d.length() > 0.2 else forward()
	facing = atan2(dodge_dir.x, dodge_dir.z)
	samurai.anim.speed_scale = 1.0
	samurai.play("Roll", 0.06, 1.35)
	samurai.anim.seek(0.08, true)
	loco_anim = ""
	combo_count = 0


func _state_dodge(delta: float) -> void:
	# velocidade alta no comeco e freando no fim (distancia total ~DODGE_DIST)
	var k := clampf(state_time / DODGE_TIME, 0.0, 1.0)
	var v := DODGE_DIST / DODGE_TIME * 2.0 * (1.0 - k)
	velocity.x = dodge_dir.x * v
	velocity.z = dodge_dir.z * v
	if state_time > DODGE_TIME + 0.12:
		if _take("square"):
			_start_attack("light1")
			return
		if _take("triangle"):
			_start_attack("heavy")
			return
		if state_time > DODGE_TIME + 0.22 or move_input.length() > 0.3:
			_enter(State.MOVE)
			_state_move(delta)


func _start_jump(acrobatic := false) -> void:
	_enter(State.AIR)
	ninja = acrobatic
	var d := world_dir(move_input)
	if d.length() > 0.2:
		facing = atan2(d.x, d.z)
	samurai.anim.speed_scale = 1.0
	if ninja:
		velocity.y = NINJA_JUMP_SPEED
		var f := forward() * SPRINT_SPEED * 1.05
		velocity.x = f.x
		velocity.z = f.z
		samurai.play("NinjaJump_Start", 0.05, 1.5)
		samurai.anim.seek(0.3, true)
		loco_anim = "NinjaJump_Start"
		move_started.emit("Pulo acrobático")
		return
	velocity.y = JUMP_SPEED
	samurai.play("Jump_Start", 0.05, 1.6)
	samurai.anim.seek(0.12, true)
	loco_anim = "Jump_Start"


func _start_fall() -> void:
	_enter(State.AIR)
	ninja = false
	samurai.play("Jump", 0.2)
	loco_anim = "Jump"


func _state_air(delta: float) -> void:
	if state_time > 0.06 and _take("square"):
		_start_plunge()
		return
	velocity.y -= GRAVITY * delta
	# controle no ar (menor que no chao)
	var dir := world_dir(move_input)
	if ninja:
		# pulo acrobatico mantem o impulso da corrida (so ajusta um pouco)
		var keep := Vector3(velocity.x, 0, velocity.z)
		if dir.length() > 0.2:
			keep = keep.slerp(dir.normalized() * keep.length(), clampf(2.0 * delta, 0.0, 1.0))
		velocity.x = keep.x
		velocity.z = keep.z
		_face_towards(keep, delta, 6.0)
	else:
		var want := dir * (RUN_SPEED if move_input.length() > 0.6 else WALK_SPEED * 1.5)
		velocity.x = move_toward(velocity.x, want.x, 6.0 * delta)
		velocity.z = move_toward(velocity.z, want.z, 6.0 * delta)
		_face_towards(dir, delta, 5.0)
	if loco_anim == "Jump_Start" and state_time > 0.35:
		samurai.play("Jump", 0.25)
		loco_anim = "Jump"
	if loco_anim == "NinjaJump_Start" and state_time > 0.42:
		samurai.play("NinjaJump_Idle", 0.15)
		loco_anim = "NinjaJump_Idle"
	if state_time > 0.1 and is_on_floor():
		_enter(State.LAND)
		if ninja:
			samurai.play("NinjaJump_Land", 0.05, 1.7)
			samurai.anim.seek(0.12, true)
		else:
			samurai.play("Jump_Land", 0.05, 1.5)
			samurai.anim.seek(0.08, true)
		loco_anim = ""


# ------------------------------------------------------------------ agua

## Quanto de agua ha acima dos pes (negativo = fora d'agua).
func water_over() -> float:
	return world.water_y(global_position) - global_position.y if world else -INF


func _start_swim() -> void:
	_enter(State.SWIM)
	diving = false
	velocity *= Vector3(0.5, 0.45, 0.5)  # a agua segura a queda
	samurai.anim.speed_scale = 1.0
	samurai.play("Swim_Idle", 0.3)
	loco_anim = "Swim_Idle"
	buffered = ""


func _state_swim(delta: float) -> void:
	var over := water_over()
	var top := over <= SWIM_FLOAT + 0.12  # na superficie
	var up := (controls != null and controls.held.has("cross")) or Input.is_action_pressed("cross")
	var down := _circle_held()
	buffered = ""
	if is_on_floor() and over < SWIM_OUT and not down:
		_enter(State.MOVE)
		loco_anim = ""
		return
	var dir := world_dir(move_input)
	var mag := move_input.length()
	if top and mag > 0.4 and state_time > 0.25 and _find_ledge(dir.normalized()):
		return
	var speed := 0.0
	if mag > 0.12:
		speed = SWIM_FAST if mag > 0.9 else SWIM_SPEED * clampf(mag / 0.6, 0.5, 1.0)
		_face_towards(dir, delta, 5.0)
	var want := dir.normalized() * speed
	velocity.x = move_toward(velocity.x, want.x, 7.0 * delta)
	velocity.z = move_toward(velocity.z, want.z, 7.0 * delta)
	var vy := 0.0
	if down:
		diving = true
	elif top:
		diving = false
	if down:
		vy = -SWIM_RISE
	elif up or not diving or over < SWIM_FLOAT + 0.35:  # perto da superficie, boia sozinho
		vy = clampf((over - SWIM_FLOAT) * 4.0, -SWIM_RISE, SWIM_RISE)
	elif speed > 0.0 and is_on_wall():
		vy = _slip_by(dir.normalized())
	velocity.y = move_toward(velocity.y, vy, 9.0 * delta)
	var anim := "Swim_Fwd" if speed > 0.0 else "Swim_Idle"
	if anim != loco_anim:
		samurai.play(anim, 0.35)
		loco_anim = anim
	samurai.anim.speed_scale = 1.25 if speed > SWIM_SPEED else 1.0
	# deitado, o corpo sobe para a flor da agua
	samurai.position.y = move_toward(samurai.position.y, 0.9 if top and speed > 0.0 else 0.0, 1.6 * delta)


## Nadando contra a quina de um vao ou uma pedra baixa: se ha passagem um pouco
## acima ou abaixo, o corpo escorrega para la.
func _slip_by(dir: Vector3) -> float:
	for h: float in [-0.25, 0.25, -0.5, 0.5, -0.75, 0.75]:
		var at := global_transform
		if test_move(at, Vector3.UP * h):
			continue
		at.origin.y += h
		if not test_move(at, dir * 0.4):
			return signf(h) * 1.3
	return 0.0


## Beira firme logo a frente? Entao sobe nela (cais, barco, margem de pedra).
func _find_ledge(dir: Vector3) -> bool:
	var space := get_world_3d().direct_space_state
	for far: float in [0.7, 1.0, 1.35, 1.8, 2.3]:
		if far > 1.5 and get_slide_collision_count() == 0:
			break  # barranco comprido: so quando ja encostou nele
		if _climb_to(space, dir, far):
			return true
	return false


func _climb_to(space: PhysicsDirectSpaceState3D, dir: Vector3, far: float) -> bool:
	var ahead := global_position + dir * far
	var q := PhysicsRayQueryParameters3D.create(ahead + Vector3.UP * (LEDGE + 0.2), ahead + Vector3.UP * 0.9, 1, [get_rid()])
	q.hit_from_inside = true
	var hit := space.intersect_ray(q)
	if hit.is_empty() or hit["normal"].y < 0.72:
		return false
	var at: Vector3 = hit["position"]
	# caminho livre: para cima e depois para a frente (nao sobe atraves do teto)
	var way := [global_position + Vector3.UP * 0.9, Vector3(global_position.x, at.y + 1.0, global_position.z), at + Vector3.UP * 1.0]
	for i in 2:
		if not space.intersect_ray(PhysicsRayQueryParameters3D.create(way[i], way[i + 1], 1, [get_rid()])).is_empty():
			return false
	# cabe de pe la em cima, e nada atrapalha a subida?
	var shape := PhysicsShapeQueryParameters3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.28
	cap.height = 1.6
	shape.shape = cap
	shape.collision_mask = 1
	shape.exclude = [get_rid()]
	for p: Vector3 in [at, Vector3(global_position.x, at.y, global_position.z)]:
		shape.transform.origin = p + Vector3.UP * 0.92
		if not space.intersect_shape(shape, 1).is_empty():
			return false
	_enter(State.CLIMB_OUT)
	facing = atan2(dir.x, dir.z)
	ledge_from = global_position
	ledge_to = at + Vector3.UP * 0.02
	velocity = Vector3.ZERO
	samurai.play("ClimbUp_1m", 0.15, samurai.anim.get_animation("ClimbUp_1m").length / LEDGE_TIME)
	loco_anim = "ClimbUp_1m"
	return true


func _state_climb_out() -> void:
	var t := clampf(state_time / LEDGE_TIME, 0.0, 1.0)
	var rise := smoothstep(0.0, 0.65, t)
	var step := smoothstep(0.45, 1.0, t)
	global_position = Vector3(lerpf(ledge_from.x, ledge_to.x, step), lerpf(ledge_from.y, ledge_to.y, rise), lerpf(ledge_from.z, ledge_to.z, step))
	velocity = Vector3.ZERO
	if t >= 1.0:
		_enter(State.MOVE)
		loco_anim = ""


func is_swimming() -> bool:
	return state == State.SWIM


func _state_land(delta: float) -> void:
	velocity.x = move_toward(velocity.x, 0.0, 25.0 * delta)
	velocity.z = move_toward(velocity.z, 0.0, 25.0 * delta)
	if state_time > 0.18 and _try_actions():
		return
	if state_time > (0.55 if ninja else 0.45) or (state_time > 0.2 and move_input.length() > 0.3):
		_enter(State.MOVE)


# ---------------------------------------------------- △ segurado: corte de energia

func _state_tri_hold(delta: float) -> void:
	velocity.x = move_toward(velocity.x, 0.0, 25.0 * delta)
	velocity.z = move_toward(velocity.z, 0.0, 25.0 * delta)
	if not _tri_held():
		_start_attack("heavy")
	elif state_time >= HOLD_TIME:
		_start_charge()


func _start_charge() -> void:
	_sword_mode()
	_enter(State.CHARGE)
	charge = 0.0
	samurai.anim.speed_scale = 1.0
	samurai.play("Spell_Simple_Enter", 0.12, 1.3)
	loco_anim = "Spell_Simple_Enter"
	orb.visible = true
	_update_orb()
	move_started.emit("Concentrando...")


func _update_orb() -> void:
	var k := charge / CHARGE_FULL
	var pulse := 1.0 + 0.12 * sin(state_time * 22.0)
	orb.scale = Vector3.ONE * (0.06 + 0.16 * k) * pulse
	orb_light.light_energy = 0.4 + 2.6 * k
	orb_mat.albedo_color = Color(1.0, 0.08 + 0.25 * k * k, 0.04 + 0.1 * k * k, 0.7)


func _state_charge(delta: float) -> void:
	velocity.x = move_toward(velocity.x, 0.0, 25.0 * delta)
	velocity.z = move_toward(velocity.z, 0.0, 25.0 * delta)
	charge = minf(charge + delta, CHARGE_FULL)
	if loco_anim == "Spell_Simple_Enter" and state_time > 0.38:
		samurai.play("Spell_Simple_Idle", 0.15)
		loco_anim = "Spell_Simple_Idle"
	# mira: alvo na frente (ate 9 m), senao para onde o joystick aponta
	var aim := _auto_target(9.0)
	if aim == Vector3.ZERO:
		aim = world_dir(move_input)
	_face_towards(aim, delta, 8.0)
	_update_orb()
	if _take("circle"):
		orb.visible = false
		_start_dodge()
		return
	if not _tri_held():
		if charge >= CHARGE_MIN:
			_enter(State.SHOOT)
			samurai.play("Spell_Simple_Shoot", 0.06, 1.3)
			loco_anim = "Spell_Simple_Shoot"
		else:
			orb.visible = false
			_enter(State.MOVE)


func _state_shoot(delta: float) -> void:
	velocity.x = move_toward(velocity.x, 0.0, 25.0 * delta)
	velocity.z = move_toward(velocity.z, 0.0, 25.0 * delta)
	if orb.visible and state_time > 0.09:
		orb.visible = false
		_fire_wave()
	if loco_anim == "Spell_Simple_Shoot" and state_time > 0.36:
		samurai.play("Spell_Simple_Exit", 0.1, 1.3)
		loco_anim = "Spell_Simple_Exit"
	if state_time > 0.5 and (buffered != "" or move_input.length() > 0.3):
		_enter(State.MOVE)
	elif state_time > 0.68:
		_enter(State.MOVE)


func _fire_wave() -> void:
	var k := charge / CHARGE_FULL
	var w := EnergyWave.new()
	var power := 1.5 + 2.0 * k
	w.setup(global_position + Vector3(0, 1.05, 0) + forward() * 0.6, forward(), power, 0.7 + 0.6 * k, targets)
	w.hit_target.connect(func(t, pw): attack_landed.emit(t, pw))
	get_parent().add_child(w)
	waves.append(w)
	move_started.emit("Corte de energia" if k < 0.99 else "Corte de energia máximo")
	if OS.has_feature("mobile"):
		Input.vibrate_handheld(40)


## Kamaitachi: a lamina de vento sai no meio do corte, para o alvo travado.
func _fire_wind() -> void:
	wind_fired = true
	var dir := forward()
	if lock_target and is_instance_valid(lock_target):
		var d := lock_target.global_position - global_position
		d.y = 0.0
		if d.length() > 0.1:
			dir = d.normalized()
	var w := WindBlade.fire(get_parent(), global_position + Vector3(0, WindBlade.HEIGHT, 0) + dir * 0.6, dir, float(ATTACKS["kamaitachi"]["power"]), targets)
	w.hit_target.connect(_on_wind_hit)
	w.blocked.connect(func(t): attack_blocked.emit(t))
	winds.append(w)
	# rajada saindo dos pes (so poeira e folhas, sem anel no chao)
	WindBlade.dust_puff(get_parent(), global_position + dir * 0.5, 3)
	if OS.has_feature("mobile"):
		Input.vibrate_handheld(30)


func _on_wind_hit(t: Node, power: float) -> void:
	attack_landed.emit(t, power)
	_world_freeze(0.06)


## Congela o mundo por um instante (impacto com peso). Nao mexe se outra
## coisa ja mudou a velocidade do jogo (camera lenta etc.).
func _world_freeze(sec: float) -> void:
	if Engine.time_scale != 1.0:
		return
	Engine.time_scale = 0.05
	get_tree().create_timer(sec, true, false, true).timeout.connect(_world_unfreeze)


func _world_unfreeze() -> void:
	if is_equal_approx(Engine.time_scale, 0.05):
		Engine.time_scale = 1.0


# ------------------------------------------------------------------ ciclone da garca

func _tick_essence(delta: float) -> void:
	var before := essence
	essence = minf(essence + ESSENCE_REGEN * delta, ESSENCE_MAX)
	cyclone_cd = maxf(cyclone_cd - delta, 0.0)
	if int(essence) != int(before):
		essence_changed.emit(essence, ESSENCE_MAX)


func can_cyclone() -> bool:
	return essence >= CYCLONE_COST and cyclone_cd <= 0.0 and not is_dead()


## Concentra o vento na katana com o tronco torcido para tras, depois o corte
## horizontal gira o corpo e, quando a lamina passa na frente, nasce o ciclone.
func _start_cyclone() -> void:
	_sword_mode()
	_enter(State.CYCLONE)
	cyclone_fired = false
	velocity = Vector3.ZERO
	var aim := _auto_target(9.0)
	if aim == Vector3.ZERO:
		aim = world_dir(move_input)
	if aim.length() > 0.1:
		facing = atan2(aim.x, aim.z)
	samurai.play(CYCLONE_ANIM, 0.15, CYCLONE_CHARGE_SPEED)
	samurai.anim.seek(CYCLONE_START, true)
	samurai.anim.speed_scale = 1.0
	loco_anim = ""
	trail.emitting = false
	trail.color_base = Color(0.35, 0.7, 0.5)
	trail.color_tip = Color(0.75, 1.0, 0.85)
	attack_serial += 1
	var ch := WindCyclone.Charge.new()
	ch.player = self
	get_parent().add_child(ch)
	move_started.emit("Estilo Vento — Ciclone da Garça")


func _state_cyclone(delta: float) -> void:
	velocity.x = move_toward(velocity.x, 0.0, 25.0 * delta)
	velocity.z = move_toward(velocity.z, 0.0, 25.0 * delta)
	var t_anim := samurai.anim.current_animation_position
	if samurai.anim.current_animation != CYCLONE_ANIM:
		_enter(State.MOVE)
		return
	if not cyclone_fired:
		# concentrando: ainda acompanha o alvo/joystick devagar
		var aim := _auto_target(9.0)
		if aim == Vector3.ZERO:
			aim = world_dir(move_input)
		if t_anim < CYCLONE_CHARGE_END:
			_face_towards(aim, delta, 6.0)
		else:
			samurai.anim.speed_scale = CYCLONE_CUT_SPEED / CYCLONE_CHARGE_SPEED
	var cut := t_anim >= CYCLONE_CHARGE_END and t_anim < CYCLONE_RELEASE + 0.12
	trail.emitting = cut
	if not cyclone_fired and t_anim >= CYCLONE_RELEASE:
		_fire_cyclone()
	if cyclone_fired and _take("circle"):
		trail.emitting = false
		samurai.anim.speed_scale = 1.0
		_start_dodge()
		return
	if t_anim >= CYCLONE_END:
		trail.emitting = false
		samurai.anim.speed_scale = 1.0
		_enter(State.MOVE)


func _fire_cyclone() -> void:
	cyclone_fired = true
	essence -= CYCLONE_COST
	essence_changed.emit(essence, ESSENCE_MAX)
	cyclone_cd = CYCLONE_COOLDOWN
	var dir := forward()
	var c := WindCyclone.spawn(get_parent(), global_position + dir * 1.4, dir, self, targets)
	c.flung.connect(func(t, pw): attack_landed.emit(t, pw))
	cyclones.append(c)
	cyclone_cast.emit(c)
	WindBlade.dust_puff(get_parent(), global_position + dir * 0.4, 4)
	if OS.has_feature("mobile"):
		Input.vibrate_handheld(60)


# ------------------------------------------------------------------ deslize

func _start_slide() -> void:
	_enter(State.SLIDE)
	var d := world_dir(move_input)
	slide_dir = d.normalized() if d.length() > 0.2 else forward()
	facing = atan2(slide_dir.x, slide_dir.z)
	samurai.anim.speed_scale = 1.0
	samurai.play("Slide_Start", 0.06, 1.7)
	samurai.anim.seek(0.15, true)
	loco_anim = "Slide_Start"
	combo_count = 0
	move_started.emit("Deslize")


func _state_slide(delta: float) -> void:
	var k := clampf(state_time / SLIDE_TIME, 0.0, 1.0)
	var v := SLIDE_SPEED * (1.0 - k * k)
	velocity.x = slide_dir.x * v
	velocity.z = slide_dir.z * v
	if loco_anim == "Slide_Start" and state_time > 0.36:
		samurai.play("Slide", 0.1)
		loco_anim = "Slide"
	if loco_anim == "Slide" and state_time > 0.68:
		samurai.play("Slide_Exit", 0.08, 1.4)
		loco_anim = "Slide_Exit"
	if state_time > 0.8 and _take("square"):
		_start_attack("light1")
		return
	if state_time > SLIDE_TIME:
		_enter(State.MOVE)
		_state_move(delta)


# ------------------------------------------------------------------ defesa

func _circle_held() -> bool:
	return (controls != null and controls.held.has("circle")) or Input.is_action_pressed("circle")


func _start_block() -> void:
	_sword_mode()
	_enter(State.BLOCK)
	samurai.anim.speed_scale = 1.0
	samurai.play("Sword_Block", 0.06, 1.8)
	samurai.anim.seek(0.05, true)
	loco_anim = ""
	trail.emitting = false
	var aim := _auto_target(3.5)
	if aim != Vector3.ZERO:
		facing = atan2(aim.x, aim.z)


func _state_block(delta: float) -> void:
	velocity.x = move_toward(velocity.x, 0.0, 20.0 * delta)
	velocity.z = move_toward(velocity.z, 0.0, 20.0 * delta)
	var aim := _auto_target(3.5)
	_face_towards(aim, delta, 10.0)
	var held := _circle_held()
	# segura a pose de defesa enquanto o botao estiver apertado
	if held and samurai.anim.current_animation_position > 0.45:
		samurai.anim.seek(0.42, true)
	if state_time > 0.12 and _take("square"):
		_start_attack("light1")
		return
	if not held and state_time > 0.3:
		_enter(State.MOVE)
		_state_move(delta)


func is_dead() -> bool:
	return state == State.DEAD


func is_invulnerable() -> bool:
	match state:
		State.DODGE:
			return state_time < 0.45
		State.SLIDE:
			return state_time < 0.7
		State.DOWN, State.DEAD, State.SCARED:
			return true
		State.PLUNGE:
			return plunge_phase < 2
	return false


## Golpe de um inimigo. Devolve o que aconteceu.
func take_hit(attacker: Node3D, damage: float, knock: bool, unblockable := false) -> String:
	if is_dead():
		return "dodged"
	if is_invulnerable():
		hurt.emit("dodged")
		return "dodged"
	var from := attacker.global_position - global_position
	from.y = 0.0
	var front := forward().dot(from.normalized()) > 0.2
	var parry_time := state == State.BLOCK and state_time < PARRY_WINDOW and not unblockable
	if parry_time and not front:
		# Contragolpe Giratorio: golpe pelas costas na hora certa -> gira e apara
		facing = atan2(from.x, from.z)
		samurai.rotation.y = facing
		samurai.play("Sword_Block", 0.03, 1.8)
		samurai.anim.seek(0.3, true)
		state_time = 0.0
		counter_time = COUNTER_TIME
		FxBurst.spawn(get_parent(), "spark", global_position + Vector3(0, 1.3, 0) + from.normalized() * 0.45, Color(1.0, 0.9, 0.6), 2.4)
		move_started.emit("Contragolpe Giratório!")
		hurt.emit("parried")
		if OS.has_feature("mobile"):
			Input.vibrate_handheld(70)
		return "parried"
	if state == State.BLOCK and front and not unblockable:
		if state_time < PARRY_WINDOW:
			counter_time = COUNTER_TIME
			FxBurst.spawn(get_parent(), "spark", global_position + Vector3(0, 1.3, 0) + from.normalized() * 0.45, Color(1.0, 0.9, 0.6), 2.2)
			move_started.emit("Parry!")
			hurt.emit("parried")
			if OS.has_feature("mobile"):
				Input.vibrate_handheld(60)
			return "parried"
		FxBurst.spawn(get_parent(), "spark", global_position + Vector3(0, 1.25, 0) + from.normalized() * 0.4, Color(1.0, 0.75, 0.4), 1.2)
		velocity = -from.normalized() * (4.0 if knock else 2.5)
		state_time = minf(state_time, 0.3)
		_set_hp(hp - (damage * 0.15 if knock else 0.0))  # golpe pesado ainda machuca um pouco
		hurt.emit("blocked")
		return "blocked"
	_set_hp(hp - damage)
	trail.emitting = false
	orb.visible = false
	samurai.anim.speed_scale = 1.0
	if hp <= 0.0:
		_enter(State.DEAD)
		samurai.play("Death01", 0.06, 1.1)
		loco_anim = ""
		velocity = Vector3.ZERO
		died.emit()
		hurt.emit("hit")
		return "hit"
	if knock:
		_enter(State.DOWN)
		knock_dir = -from.normalized()
		facing = atan2(from.x, from.z)  # cai de costas, olhando para quem bateu
		samurai.play("Hit_Knockback", 0.05, 1.0)
		loco_anim = ""
		hurt.emit("down")
		return "down"
	_enter(State.HURT)
	samurai.play("Hit_Chest" if randf() < 0.5 else "Hit_Head", 0.05, 1.0)
	loco_anim = ""
	velocity = -from.normalized() * 2.5
	hurt.emit("hit")
	if OS.has_feature("mobile"):
		Input.vibrate_handheld(50)
	return "hit"


# ------------------------------------------------------------------ recolher

## Vai ate o achado, abaixa e pega. on_begin: a mao vai descer (abre o bau);
## on_touch: encostou (o achado muda de dono e devolve o que fica na mao).
func pick_up(at: Vector3, low: bool, on_begin: Callable, on_touch: Callable) -> bool:
	if state != State.MOVE or not is_on_floor():
		return false
	_enter(State.PICKUP)
	pick_at = at
	pick_anim = "Recolher" if low else "Recolher_Bau"
	pick_phase = 0
	pick_begin = on_begin
	pick_touch = on_touch
	buffered = ""
	samurai.anim.speed_scale = 1.0
	samurai.set_sword_in_hand(false)
	return true


func _state_pickup(delta: float) -> void:
	var to := pick_at - global_position
	to.y = 0.0
	_face_towards(to, delta, 14.0)
	# golpe, esquiva ou pulo interrompem; depois de pegar, andar tambem
	if buffered in ["square", "triangle", "circle", "cross"] or (pick_phase == 2 and state_time > 0.3 and move_input.length() > 0.5):
		_enter(State.MOVE)
		loco_anim = ""
		return
	var v := Vector3.ZERO
	if pick_phase == 0:
		if to.length() > PICK_NEAR and state_time < 0.7:
			v = to.normalized() * 2.6
			if loco_anim != "Walk":
				samurai.play("Walk", 0.12, 1.5)
				loco_anim = "Walk"
		else:
			pick_phase = 1
			state_time = 0.0
			loco_anim = ""
			samurai.play(pick_anim, 0.12, PICK_SPEED)
			pick_begin.call()
	elif pick_phase == 1 and state_time >= float(PICK_TOUCH[pick_anim]) / PICK_SPEED:
		pick_phase = 2
		state_time = 0.0
		samurai.hold_prop(pick_touch.call())
	elif pick_phase == 2:
		var left := (samurai.anim.get_animation(pick_anim).length - float(PICK_TOUCH[pick_anim])) / PICK_SPEED
		if state_time > left - 0.3:
			samurai.hold_prop(null)  # ja foi para o cinto
		if state_time >= left:
			_enter(State.MOVE)
			return
	velocity.x = move_toward(velocity.x, v.x, 30.0 * delta)
	velocity.z = move_toward(velocity.z, v.z, 30.0 * delta)


## A Pranteadora virou na cara dele: trava por um instante (e nao leva golpe).
func startle(from: Node3D) -> void:
	if state in [State.DEAD, State.DOWN]:
		return
	_enter(State.SCARED)
	scare_from = from
	trail.emitting = false
	orb.visible = false
	samurai.anim.speed_scale = 1.0
	samurai.play("Sword_Idle", 0.1)
	loco_anim = ""
	velocity = Vector3.ZERO
	if OS.has_feature("mobile"):
		get_tree().create_timer(0.3).timeout.connect(func(): Input.vibrate_handheld(350))


func _state_scared(delta: float) -> void:
	velocity.x = move_toward(velocity.x, 0.0, 20.0 * delta)
	velocity.z = move_toward(velocity.z, 0.0, 20.0 * delta)
	if is_instance_valid(scare_from):
		_face_towards(scare_from.global_position - global_position, delta, 14.0)
	buffered = ""
	if state_time > SCARED_TIME:
		_enter(State.MOVE)


func _set_hp(v: float) -> void:
	hp = clampf(v, 0.0, MAX_HP)
	health_changed.emit(hp, MAX_HP)


func revive() -> void:
	refill()
	_set_hp(MAX_HP)
	_enter(State.MOVE)
	samurai.play("Sword_Idle", 0.3)
	loco_anim = "Sword_Idle"


func _state_hurt(delta: float) -> void:
	velocity.x = move_toward(velocity.x, 0.0, 15.0 * delta)
	velocity.z = move_toward(velocity.z, 0.0, 15.0 * delta)
	if state_time > 0.4:
		_enter(State.MOVE)


func _state_down(delta: float) -> void:
	var k := clampf(1.0 - state_time / 0.5, 0.0, 1.0)
	velocity.x = knock_dir.x * 6.0 * k
	velocity.z = knock_dir.z * 6.0 * k
	if loco_anim == "" and state_time > 0.95:
		samurai.play("LayToIdle", 0.1, 1.4)
		loco_anim = "LayToIdle"
	if state_time > 0.95 + 1.53 / 1.4 - 0.05:
		_enter(State.MOVE)
		loco_anim = ""


func _state_dead(delta: float) -> void:
	velocity.x = move_toward(velocity.x, 0.0, 20.0 * delta)
	velocity.z = move_toward(velocity.z, 0.0, 20.0 * delta)


# ------------------------------------------------------- pulo + □: Queda do Oni

func _start_plunge() -> void:
	_sword_mode()
	_enter(State.PLUNGE)
	plunge_phase = 0
	plunge_t = 0.0
	velocity.y = maxf(velocity.y, 0.0) * 0.3 + 3.0  # sobe um pouco antes de descer
	velocity.x *= 0.5
	velocity.z *= 0.5
	samurai.anim.speed_scale = 1.0
	samurai.play("Sword_Heavy_Combo", 0.08, 1.2)
	samurai.anim.seek(2.25, true)
	loco_anim = ""
	attack_serial += 1
	hit_this_swing.clear()
	var aim := _auto_target(5.0)
	if aim != Vector3.ZERO:
		facing = atan2(aim.x, aim.z)
	move_started.emit("Queda do Oni")


func _state_plunge(delta: float) -> void:
	plunge_t += delta
	match plunge_phase:
		0, 1:
			# espada erguida acima da cabeca ate tocar o chao
			if samurai.anim.current_animation_position > 2.44:
				samurai.anim.seek(2.42, true)
			if plunge_phase == 0:
				velocity.y -= GRAVITY * delta
				if plunge_t > 0.22:
					plunge_phase = 1
					velocity.y = -20.0
			# puxa na direcao do alvo para cair na frente dele
			if lock_target and is_instance_valid(lock_target):
				var to := lock_target.global_position - global_position
				to.y = 0.0
				var room := to.length() - 1.0
				var hv := to.normalized() * clampf(room * 4.0, 0.0, 7.0)
				velocity.x = hv.x
				velocity.z = hv.z
			trail.emitting = plunge_phase == 1
			if plunge_phase == 1 and is_on_floor():
				_plunge_impact()
			elif plunge_t > 2.5:
				_enter(State.MOVE)
		2:
			velocity.x = move_toward(velocity.x, 0.0, 30.0 * delta)
			velocity.z = move_toward(velocity.z, 0.0, 30.0 * delta)
			if plunge_t > 0.25:
				trail.emitting = false
			if plunge_t > 0.5 and _take("square"):
				_start_attack("light1")
				return
			if plunge_t > 0.85 or (plunge_t > 0.6 and move_input.length() > 0.3):
				_enter(State.MOVE)


func _plunge_impact() -> void:
	plunge_phase = 2
	plunge_t = 0.0
	velocity = Vector3.ZERO
	samurai.anim.seek(2.5, true)
	FxBurst.spawn(get_parent(), "dust", global_position + forward() * 0.6, Color(0.3, 0.28, 0.26, 0.5), 1.0)
	slam.emit(global_position)
	for t in targets:
		if not is_instance_valid(t) or hit_this_swing.has(t):
			continue
		var d: Vector3 = (t as Node3D).global_position - global_position
		d.y = 0.0
		if d.length() < SLAM_RADIUS:
			hit_this_swing[t] = true
			_deliver(t, d, 2.4)
	if OS.has_feature("mobile"):
		Input.vibrate_handheld(80)


# ------------------------------------------------------------------ golpes

## Golpe de corpo (ombro/empurrao): acerta quem estiver colado na frente.
func _check_body_hits(power: float) -> void:
	for t in targets:
		if hit_this_swing.has(t) or not is_instance_valid(t) or not t.contains(t.global_position + Vector3(0, 1.0, 0)):
			continue
		var d: Vector3 = (t as Node3D).global_position - global_position
		d.y = 0.0
		if d.length() < 1.35 and forward().dot(d.normalized()) > 0.4:
			hit_this_swing[t] = true
			_deliver(t, d, power)


func _check_hits(power: float) -> void:
	var base := samurai.blade_base()
	var tip := samurai.blade_tip()
	# a lamina anda ~0,5 m por quadro no corte: testa tambem o caminho entre
	# a posicao anterior e a atual
	var pb: Vector3 = base if _prev_blade.is_empty() else _prev_blade[0]
	var pt: Vector3 = tip if _prev_blade.is_empty() else _prev_blade[1]
	_prev_blade = [base, tip]
	var pts: Array[Vector3] = []
	for k in 5:
		var f := (k + 1) / 5.0
		var b := pb.lerp(base, f)
		var e := pt.lerp(tip, f)
		for i in 6:
			pts.append(b.lerp(e, (i + 1) / 6.0))
	for t in targets:
		if hit_this_swing.has(t) or not is_instance_valid(t):
			continue
		for p in pts:
			if t.contains(p):
				hit_this_swing[t] = true
				var dir: Vector3 = (t as Node3D).global_position - global_position
				_deliver(t, dir, power)
				break


## Entrega o golpe ao alvo; se ele defender, a espada quica.
func _deliver(t: Node, dir: Vector3, power: float) -> void:
	var p := power * (2.0 if crit_attack else 1.0)
	if t.hit(dir, p):
		_on_hit(t, p)
	else:
		hitstop = 0.07
		samurai.anim.speed_scale = 0.0
		velocity = -dir.normalized() * 1.5
		attack_blocked.emit(t)


func _on_hit(t: Node, power: float) -> void:
	# congelamento curto no impacto (hitstop): da peso ao golpe
	hitstop = 0.05 + 0.03 * power
	samurai.anim.speed_scale = 0.0
	velocity = Vector3.ZERO
	attack_landed.emit(t, power)
	if OS.has_feature("mobile"):
		Input.vibrate_handheld(int(25 + 15 * power))


# ------------------------------------------------------------------ arremesso

## Enche a municao de todas as armas de arremesso.
func refill() -> void:
	for id in Throwables.ITEMS:
		ammo[id] = int(Throwables.ITEMS[id]["max"])
		ammo_changed.emit(id, ammo[id])


## Equipa uma arma de arremesso: a katana vai para a bainha e a arma fica na
## mao direita. Vazio = desequipar (a katana volta para a mao).
func equip(id: String) -> void:
	equipped = id
	samurai.hold_item(id)
	_set_throw_mode(id != "")
	ammo_changed.emit(id, int(ammo.get(id, 0)))


## Empunha uma arma de mao que ele tem (katana ou Machado do Leao).
func wield(id: String) -> void:
	if not Arms.has(id):
		return
	Arms.wielded = id
	samurai.set_arm(id)
	if equipped != "":
		unequip()


## Troca rapida: arma de arremesso na mao (katana guardada) ou katana na mao.
func _set_throw_mode(on: bool) -> void:
	throw_mode = on and equipped != ""
	samurai.set_sword_in_hand(not throw_mode)
	samurai.show_item(throw_mode)


## □, △, defesa e Queda do Oni precisam da espada: guarda a arma de arremesso.
func _sword_mode() -> void:
	if throw_mode:
		_set_throw_mode(false)


func unequip() -> void:
	equip("")


func can_throw() -> bool:
	return equipped != "" and int(ammo.get(equipped, 0)) > 0 and is_on_floor()


func _update_item(delta: float) -> void:
	if equipped == "":
		return
	var n := int(ammo.get(equipped, 0))
	samurai.show_item(throw_mode and n > 0 and state != State.PICKUP and not (state == State.THROW and throw_released) and state != State.DEAD)
	if auto_refill and n == 0:
		refill_wait += delta
		if refill_wait > 2.5:
			refill_wait = 0.0
			refill()
			move_started.emit("Reabastecido")


func _start_throw() -> void:
	var data: Dictionary = Throwables.ITEMS[equipped]
	_enter(State.THROW)
	trail.emitting = false
	loco_anim = ""
	throw_released = false
	samurai.anim.speed_scale = 1.0
	# arremesso por cima do ombro com a mao direita; solta quando a mao passa
	# da cabeca indo para a frente
	samurai.play("OverhandThrow", 0.08, float(data["throw_speed"]))
	throw_release_t = 0.31
	throw_end_t = 0.8
	# mira: alvo mais proximo na frente (ou na direcao do joystick)
	var aim := _auto_target(14.0)
	throw_target = lock_target
	lock_target = null
	if aim == Vector3.ZERO:
		aim = world_dir(move_input)
		if aim.length() < 0.1:
			aim = forward()
	facing = atan2(aim.x, aim.z)
	throw_dir = aim.normalized()


func _state_throw(delta: float) -> void:
	velocity.x = move_toward(velocity.x, 0.0, 20.0 * delta)
	velocity.z = move_toward(velocity.z, 0.0, 20.0 * delta)
	var t_anim := samurai.anim.current_animation_position
	if not throw_released:
		if is_instance_valid(throw_target):
			var to := throw_target.global_position - global_position
			to.y = 0.0
			_face_towards(to, delta, 14.0)
		if t_anim >= throw_release_t:
			_release_throw()
		return
	# depois de soltar: pode esquivar, atacar ou andar
	if _take("circle"):
		if move_input.length() < 0.3:
			_start_block()
		else:
			_start_dodge()
		return
	if t_anim >= throw_end_t or (state_time > 0.25 and (move_input.length() > 0.3 or buffered != "")):
		_enter(State.MOVE)
		_state_move(delta)


func _release_throw() -> void:
	throw_released = true
	var id := equipped
	var data: Dictionary = Throwables.ITEMS[id]
	var from: Vector3 = samurai.held_item.global_position if samurai.held_item else global_position + Vector3(0, 1.4, 0)
	# direcao: no peito do alvo, ou reto para a frente na altura do peito
	var aim_at: Vector3
	if is_instance_valid(throw_target):
		var k: float = throw_target.data["scale"] if "data" in throw_target and throw_target.data is Dictionary and throw_target.data.has("scale") else 1.0
		aim_at = throw_target.global_position + Vector3(0, 1.15 * k, 0)
	else:
		aim_at = global_position + forward() * 12.0 + Vector3(0, 1.15, 0)
	var dir := (aim_at - from).normalized()
	var speed: float = data["speed"]
	var n := mini(int(data.get("fan", 1)), int(ammo[id]))
	for i in n:
		var ang := 0.0 if n == 1 else lerpf(-0.21, 0.21, float(i) / (n - 1))
		var d := dir.rotated(Vector3.UP, ang)
		# compensa a queda (gravidade baixa) mirando um pouquinho acima
		d = (d + Vector3.UP * 0.02).normalized()
		var th := Thrown.launch(get_parent(), id, Transform3D(Basis.IDENTITY, from), d * speed, targets)
		th.landed.connect(func(t, p): attack_landed.emit(t, p))
		th.blocked.connect(func(t): attack_blocked.emit(t))
		thrown.append(th)
	ammo[id] = int(ammo[id]) - n
	ammo_changed.emit(id, ammo[id])
	attack_serial += 1
	if OS.has_feature("mobile"):
		Input.vibrate_handheld(20)
