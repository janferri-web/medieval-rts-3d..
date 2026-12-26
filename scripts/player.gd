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
signal webbed
signal poisoned(on: bool)
signal beaten  # caiu numa luta combinada (mercy)
signal arm_swapped
signal bow_loosed

enum State { MOVE, ATTACK, RECOVER, DODGE, AIR, LAND, TRI_HOLD, CHARGE, SHOOT, SLIDE, BLOCK, HURT, DOWN, DEAD, PLUNGE, THROW, CYCLONE, PICKUP, SCARED, SWIM, CLIMB_OUT, JUMP_PREP, HANG, CLIMB, VAULT, HARD_LAND, ROLL_LAND, WEBBED, MOUNT, RIDE, DISMOUNT, AIM }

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
# nado e mergulho
const SWIM_SURFACE := 1.38  # boiando: os pes ficam isso abaixo da linha da agua
const SWIM_SPEED := 2.6
const DIVE_SPEED := 2.0
const DIVE_VSPEED := 1.4
const DIVE_AT := 0.25  # mais fundo que isso abaixo da boia = mergulhando
const BREATH_MAX := 60.0  # segundos embaixo d'agua
const BREATH_REFILL := 25.0  # por segundo, na superficie
const DROWN_DAMAGE := 8.0  # vida por segundo sem folego
# pulos com o ✕: toque, dois toques, segurar
const TAP_TIME := 0.2  # soltou antes disso = pulo normal
const PREP_MAX := 1.0  # segurando mais que isso, pula sozinho
const DOUBLE_WINDOW := 0.35  # 2o toque ate aqui depois de sair do chao
const DOUBLE_HEIGHT := 1.9
const HIGH_HEIGHT := 2.6
# queda
const SAFE_DROP := 3.5  # ate aqui nao machuca
const FALL_DAMAGE := 18.0  # por metro alem disso
const ROLL_WINDOW := 0.35  # ○ apertado ate isso antes de tocar o chao
const ROLL_SHARE := 0.35  # rolando leva so isso do dano
const ROLL_DIST := 2.2
# beiradas e saltos (medidas tiradas das animacoes)
const LEDGE_MIN := 1.0  # beirada entre isso e LEDGE_MAX acima dos pes: agarra
const LEDGE_MAX := 2.45
const HANG_DIRECT := 2.4  # beirada ate isso do chao: sobe direto, sem ficar pendurado
const SHIMMY_SPEED := 0.7
const VAULT_MIN := 0.45  # altura do obstaculo que da para saltar correndo
const VAULT_MAX := 1.15
const VAULT_FROM := 0.2  # trecho usado da animacao
const VAULT_TO := 1.55
const VAULT_SPEED := 1.35
const VAULT_FACE := 1.45  # na animacao, a face do obstaculo fica aqui na frente
const RIDING := [State.MOUNT, State.RIDE, State.DISMOUNT]
const NO_SWORD := [State.SWIM, State.CLIMB_OUT, State.HANG, State.CLIMB, State.VAULT, State.MOUNT, State.RIDE, State.DISMOUNT]  # maos ocupadas
## Nestes estados a espada pode continuar guardada; qualquer outro (ataque,
## defesa, tecnica, levar golpe) a puxa na hora.
const SHEATH_OK := [State.MOVE, State.DODGE, State.AIR, State.LAND, State.SLIDE, State.DEAD, State.SCARED,
	State.PICKUP, State.JUMP_PREP, State.HARD_LAND, State.ROLL_LAND, State.SWIM, State.CLIMB_OUT, State.HANG, State.CLIMB, State.VAULT, State.MOUNT, State.RIDE, State.DISMOUNT]
const SHEATH_KEEP := 1.0  # segundos no chao ate a espada voltar para a mao
const WEB_TIME := 2.8  # preso na teia, sem apertar nada
const WEB_TAP := 0.42  # cada botao apertado corta isso do tempo
const WEB_AGAIN := 2.0  # depois de se soltar, outra teia nao prende logo
const POISON_DPS := 3.0  # vida por segundo; o veneno sozinho nao mata
const FIGHT_NEAR := 7.0  # com inimigo perto, um pulo comum nao guarda a espada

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
const BOW_REACH := 42.0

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
var slip_t := 0.0  # Contratempo: defesa atrasada, um instante sem atacar
var crit_attack := false
var sweep := 0.0  # contra-ataque da Katana da Serpente: alcanca todos neste raio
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

# Subir da agua numa beira (cais, barco, margem de pedra)
const SWIM_OUT := 1.1  # com pe no chao e agua mais rasa: volta a andar
const LEDGE := 3.2  # beira ate esta altura (acima do pe) da para subir da agua
const LEDGE_TIME := 0.85
var world: Valley  # diz onde ha agua nos mapas sem a funcao "water"
var ledge_from := Vector3.ZERO
var ledge_to := Vector3.ZERO
var cyclone_cd := 0.0
var cyclone_fired := false
var cyclones: Array = []  # ciclones lancados (para testes)

## Altura da agua funda num ponto do mapa (NAN = da pe). Quem sabe e o jogo.
var water := Callable()
var water_y := 0.0
var diving := false
var breath := BREATH_MAX
var web_left := 0.0
var web_safe := 0.0
var web_skin: Node3D
var poison_left := 0.0
var hands_free := 0.0  # tempo que a espada ainda fica guardada (parkour e agua)
var fishing: SpearFishing  # lanca de pesca (so onde ha peixe)
var _duck := 0.0  # □ boiando perto de peixe: afunda sozinho por um instante
var foot_bow: FootBow
var arrows_shot: Array = []  # flechas lancadas (para testes)
var _aim_tap := false
var _guarded := false  # inimigo por perto: fica em guarda
var _guard_look := -99
var _square_from := 0.0  # para onde olhar depois de um golpe torto
var _limb_i := -1  # qual golpe da sequencia ja comecou
var riding: Riding  # montar, cavalgar e descer
var _shape: CollisionShape3D
var _swim_offset := 0.0  # sobe o modelo para o corpo deitado ficar na linha d'agua
var _swim_pitch := 0.0
var safe := false  # torneio: a luta ja foi decidida, nada mais acerta
var wear := 0.0  # desempate: quanto a guarda ja deixa passar (0 a 1)
var mercy := false  # luta combinada: cai, mas nao morre
var flip := 0.0  # > 0: mortal para dentro d'agua; quanto ele dura
var _flipped := false
var plunge := 0.0  # s que o mergulho ainda leva para baixo depois de entrar
## Pulo e queda
var fall_top := 0.0  # ponto mais alto desde que saiu do chao
var roll_press := 0.0  # ha quanto tempo falta para o ○ deixar de valer
var jump_y := 0.0
var can_double := false
var _prep_crouch := false
var sneaking := false  # passo leve: anda baixo, sem barulho
var free_aim := Callable()  # devolve o ponto no centro da tela (mira sem alvo)
## Parkour
var braced := true  # pendurado com os pes na parede
var ledge_edge := Vector3.ZERO  # ponto da quina, na frente das maos
var grab_cooldown := 0.0
var climb_end := Vector3.ZERO
var climb_from := 0.0
var climb_to := 0.0
var _snap := Vector3.ZERO  # o modelo desliza ate o lugar quando o corpo e encaixado
var _hang_up := 0.0
var _hang_ready := false


func _ready() -> void:
	_setup_input_map()
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = 0.32
	cap.height = 1.75
	cs.shape = cap
	cs.position.y = 0.875
	add_child(cs)
	_shape = cs
	floor_snap_length = 0.3
	collision_mask = 1 | 2 | 4 | Horse.LAYER  # paredes/chao + bonecos + inimigos + cavalos
	samurai = Samurai.new()
	add_child(samurai)
	trail = SwordTrail.new()
	add_child(trail)
	_build_orb()
	Garments.stand_common(samurai)  # os tempos dos golpes nao dependem do tamanho do braco
	_compute_hit_windows()
	foot_bow = FootBow.wear(samurai)
	dress()
	_stand(0.0)
	riding = Riding.new(self)
	refill()
	wear_edge()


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
		"square": KEY_J, "triangle": KEY_I, "cross": KEY_K, "circle": KEY_L, "throw": KEY_U, "wind": KEY_O, "cyclone": KEY_P, "swap": KEY_Y}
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
	for id in Styles.MOVES:
		windows[id] = Styles.MOVES[id]["hits"]
	samurai.anim.stop()


func _blade_windows(an: String) -> Array:
	var sk := samurai.skeleton
	var hand := sk.find_bone("RightHand")
	var a := samurai.anim.get_animation(an)
	samurai.play(an, 0.0)
	var grip := samurai._grip_xf()  # sempre medido com a katana
	var list: Array = []
	var prev := Vector3.ZERO
	var start := -1.0
	var t := 0.0
	var dt := 1.0 / 60.0
	while t <= a.length + 0.001:
		samurai.anim.seek(t, true)
		var kt: Transform3D = sk.get_bone_global_pose(hand) * grip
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
	if state == State.ATTACK and (Styles.MOVES.has(attack_id) or _pace(ATTACKS[attack_id]) < float(ATTACKS[attack_id]["speed"])):
		buffer_left = 0.65  # golpes mais longos: o toque espera por eles


func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE and riding:
		riding.fight.free_all()
		riding.fight.riding = null  # desfaz o laco entre os dois


func _physics_process(delta: float) -> void:
	_tick_essence(delta)
	_tick_poison(delta)
	if hitstop > 0.0:
		hitstop -= delta
		if hitstop <= 0.0:
			samurai.anim.speed_scale = 1.0
		return
	_read_input(delta)
	_check_water(delta)
	grab_cooldown = maxf(grab_cooldown - delta, 0.0)
	roll_press = ROLL_WINDOW if state == State.AIR and buffered == "circle" and buffer_left >= BUFFER_TIME - delta else maxf(roll_press - delta, 0.0)
	state_time += delta
	counter_time = maxf(counter_time - delta, 0.0)
	slip_t = maxf(slip_t - delta, 0.0)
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
		State.JUMP_PREP:
			_state_jump_prep(delta)
		State.HANG:
			_state_hang(delta)
		State.CLIMB:
			_state_climb(delta)
		State.VAULT:
			_state_vault(delta)
		State.HARD_LAND:
			_state_hard_land(delta)
		State.ROLL_LAND:
			_state_roll_land(delta)
		State.WEBBED:
			_state_webbed(delta)
		State.CLIMB_OUT:
			_state_climb_out()
		State.AIM:
			_state_aim(delta)
		State.MOUNT, State.RIDE, State.DISMOUNT:
			riding.step(delta)
	_snap = _snap.move_toward(Vector3.ZERO, maxf(_snap.length() * 12.0, 1.0) * delta)
	if state not in [State.HANG, State.CLIMB, State.VAULT, State.CLIMB_OUT] and state not in RIDING:  # ali o corpo e levado na mao
		if not is_on_floor() and state not in [State.AIR, State.PLUNGE, State.SWIM]:
			velocity.y -= GRAVITY * delta
		move_and_slide()
	_pose_model()
	_update_hands(delta)
	_update_item(delta)
	if state != State.ATTACK or not _limb_trail():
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
	for b in ["square", "triangle", "cross", "circle", "throw", "wind", "cyclone", "swap"]:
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
	if sneaking and s not in [State.MOVE, State.AIM, State.PICKUP, State.LAND]:
		sneaking = false
	if state == State.CYCLONE and s != State.CYCLONE:
		samurai.anim.speed_scale = 1.0  # a concentracao mexe na velocidade
	if state == State.PICKUP and s != State.PICKUP:
		samurai.hold_prop(null)
		_set_throw_mode(throw_mode)  # a arma volta para a mao
	var left_water := state == State.SWIM and s != State.SWIM
	if state == State.WEBBED and s != State.WEBBED:
		_web_off()
	if state in NO_SWORD and s not in NO_SWORD:
		hands_free = SHEATH_KEEP
	var draw := hands_free > 0.0 and s not in SHEATH_OK
	if state == State.AIM and s != State.AIM:
		foot_bow.finish()
	var was_parkour := state in [State.HANG, State.CLIMB, State.VAULT]
	state = s
	state_time = 0.0
	if was_parkour and s not in [State.HANG, State.CLIMB, State.VAULT]:
		samurai.anim.speed_scale = 1.0
		_set_throw_mode(throw_mode)  # a arma volta para a mao
	if flip > 0.0 and s != State.AIR and s != State.SWIM:
		flip = 0.0
		_swim_pitch = 0.0
		_set_throw_mode(throw_mode)
	if left_water:
		diving = false
		_swim_offset = 0.0
		_swim_pitch = 0.0
		samurai.anim.speed_scale = 1.0
		samurai.set_swim_sheath(false)
		if fishing:
			fishing.leave()
		_set_throw_mode(throw_mode)  # a arma volta para a mao
	if riding.horse and s not in RIDING:
		riding.leave()
		_set_throw_mode(throw_mode)
	if draw:
		hands_free = 0.0
		_set_throw_mode(throw_mode)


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
	if _try_vault():
		return
	var dir := world_dir(move_input)
	var mag := move_input.length()
	var speed := 0.0
	var anim := idle_anim()
	var anim_speed := 1.0
	var pace := Wardrobe.speed()  # o peso do que ele veste
	if mag > 0.12:
		if sneaking:
			speed = FaunaData.SNEAK * clampf(mag / 0.6, 0.4, 1.0)
			anim = "Crouch_Fwd"
			anim_speed = speed / FaunaData.SNEAK
			full_tilt_time = 0.0
		elif full_tilt_time > SPRINT_AFTER:
			speed = SPRINT_SPEED * pace
			anim = "Sprint"
			anim_speed = pace
		elif mag > 0.6:
			speed = RUN_SPEED * pace
			anim = "Jog_Fwd"
			anim_speed = 1.05 * pace
		else:
			speed = WALK_SPEED * clampf(mag / 0.6, 0.5, 1.0) * pace
			anim = "Walk"
			anim_speed = speed / WALK_SPEED
		_face_towards(dir, delta)
	var hv := dir.normalized() * speed
	var acc := 30.0 if speed > 0.0 else 22.0
	velocity.x = move_toward(velocity.x, hv.x, acc * delta)
	velocity.z = move_toward(velocity.z, hv.z, acc * delta)
	if mag <= 0.12 and state_time < 0.35 and _square_from != 0.0:
		_face_towards(Vector3(sin(_square_from), 0, cos(_square_from)), delta, 14.0)
	elif state_time >= 0.35:
		_square_from = 0.0
	if anim != loco_anim:
		samurai.play(anim, 0.18, anim_speed)
		loco_anim = anim
	else:
		samurai.anim.speed_scale = anim_speed if anim in ["Walk", "Crouch_Fwd"] else 1.0
	if not is_on_floor() and velocity.y < -2.0:
		_start_fall()


## Acoes que podem comecar a partir do movimento livre.
func _try_actions() -> bool:
	if not is_on_floor():
		return false
	var running := loco_anim in ["Jog_Fwd", "Sprint"] and move_input.length() > 0.6
	var sprinting := loco_anim == "Sprint" and move_input.length() > 0.6
	if slip_t > 0.0 and buffered in ["square", "triangle"]:
		return false
	if _take("square"):
		_open_square(running)
		return true
	if _take("triangle"):
		# toque = ataque forte; segurando = carrega o corte de energia
		if armed() and Styles.knows("energia"):
			_enter(State.TRI_HOLD)
		else:
			_start_attack(opening("triangle"))
		return true
	if _take("swap"):
		swap_arm()
		return false
	if _take("circle"):
		if sprinting:
			_start_slide()
		elif move_input.length() < 0.3:
			_start_block()  # parado: defesa com a espada
		else:
			_start_dodge()
		return true
	if _take("cross"):
		if not sprinting and _cross_held():
			_start_jump_prep()  # soltando ja = pulo normal; segurando = pulo alto
		else:
			_start_jump(sprinting)
		return true
	if _take("wind") and _wind_ready():
		_start_attack("kamaitachi")
		return true
	if _take("cyclone") and _wind_ready():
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
	var data := move(id)
	var pace := _pace(data)
	attack_id = id
	_limb_i = -1
	_enter(State.ATTACK)
	samurai.anim.speed_scale = 1.0
	var a0: float = data.get("start", 0.0)
	var a1: float = minf(data.get("end", 99.0), samurai.anim.get_animation(data["anim"]).length)
	samurai.play(data["anim"], 0.1 if a0 > 0.0 else 0.08, pace)
	if a0 > 0.0:
		samurai.anim.seek(a0, true)
	attack_len = (a1 - a0) / pace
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
	sweep = Arms.stat(Arms.wielded, "counter", 0.0) if crit_attack and not data.has("limb") and not throw_mode else 0.0
	# mira: alvo proximo na frente, senao a direcao do joystick
	var aim := _auto_target(maxf(data.get("reach", 3.2), sweep * 1.4))
	if aim == Vector3.ZERO:
		aim = world_dir(move_input)
	if aim.length() > 0.1:
		facing = atan2(aim.x, aim.z)
	lunge_dir = forward()
	_square_from = 0.0
	if data.has("aim"):  # o golpe sai torto: o corpo compensa
		_square_from = facing
		facing -= float(data["aim"])
	if data.has("leap") and is_on_floor():
		velocity.y = data["leap"]
	wind_fired = false
	var wind: bool = data.get("wind", false)
	trail.color_base = Color(0.3, 0.5, 0.75) if wind else Color(1.0, 0.15, 0.08)
	trail.color_tip = Color(0.5, 0.68, 0.88) if wind else Color(1.0, 0.35, 0.2)
	if Arms.wielded == Arms.SERPENT and not wind:
		trail.color_base = Color(0.1, 0.6, 0.4) if sweep == 0.0 else Color(0.3, 1.0, 0.7)
		trail.color_tip = Color(0.3, 0.85, 0.6) if sweep == 0.0 else Color(0.75, 1.0, 0.9)
	if data.has("limb"):  # pele e pano: um risco de ar, quase nada
		trail.color_base = Color(0.4, 0.42, 0.45)
		trail.color_tip = Color(0.6, 0.62, 0.66)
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
		if not is_instance_valid(t) or quarry(t):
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
	var data := move(attack_id)
	var limb := data.has("limb")
	var near: float = data.get("near", 0.85 if limb else STRIKE_RANGE)
	var t_anim := samurai.anim.current_animation_position
	# avanco: passo curto para frente no inicio do golpe
	var lunge_t: float = data.get("lunge_t", 0.22)
	var v := 0.0
	if state_time < lunge_t:
		v = maxf(float(data["lunge"]), sweep * 0.8) / lunge_t * (1.0 - state_time / lunge_t) * 2.0
	if lock_target:
		var to := lock_target.global_position - global_position
		to.y = 0.0
		var room := to.length() - near
		v = clampf(v, -2.5, maxf(room, 0.0) / maxf(get_physics_process_delta_time(), 0.001))
		if room < -0.25:
			v = -2.0  # colado demais: recua um pouco para a lamina ter espaco
	if v < float(data.get("follow", 0.0)) and _in_windows(t_anim):
		v = data["follow"]  # sequencias: vai junto com quem recua
		if lock_target and _flat_to(lock_target) < near:
			v = 0.0
	var step := _anim_velocity()
	if lock_target and _flat_to(lock_target) < near + 0.1:
		step -= lunge_dir * maxf(step.dot(lunge_dir), 0.0)  # nao entra no alvo
	velocity.x = lunge_dir.x * v + step.x
	velocity.z = lunge_dir.z * v + step.z
	if data.get("air", false) and state_time > 0.05 and is_on_floor():
		trail.emitting = false
		_land()
		return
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
	elif limb:
		trail.emitting = active
		if active:
			_check_limb_hits(data, t_anim)
	else:
		trail.emitting = active or (trail.emitting and t_anim < w_end + 0.05)
		if active:
			_next_window(data, t_anim)
			_check_hits(float(data["power"]))
			if sweep > 0.0:
				_sweep_hit(float(data["power"]))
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
		if stance() != "lamina" and _try_spin(0.15):
			return  # soco curto: o dedo ainda esta no botao
		if data.get("rec", "") != "":
			_enter(State.RECOVER)
			samurai.play(data["rec"], 0.06, 1.1)
		elif not is_on_floor() and data.get("air", false):
			_enter(State.AIR)
			samurai.play("Jump", 0.15)
			loco_anim = "Jump"
		else:
			_enter(State.MOVE)


## □ ainda segurado depois do 1o corte: emenda no Corte Circular.
func _try_spin(least := SPIN_HOLD) -> bool:
	if square_hold < least or attack_id != opening("square"):
		return false
	var next: String = _kit().get("hold", "") if stance() != "lamina" else ("spin" if Styles.knows("energia") else "")
	if next == "":
		return false
	trail.emitting = false
	_start_attack(next, true)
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
			_deliver(t, d, float(move(attack_id)["power"]))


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


## O revide da serpente pega quem estiver em volta, uma vez cada um.
func _sweep_hit(power: float) -> void:
	var r := sweep
	sweep = 0.0
	FxBurst.spawn(get_parent(), "dust", global_position, Color(0.2, 0.34, 0.28, 0.45), r / 3.2)
	for t in targets.duplicate():
		if not is_instance_valid(t) or hit_this_swing.has(t) or t is Enemy and t.is_dead():
			continue
		var d: Vector3 = (t as Node3D).global_position - global_position
		if absf(d.y) > 1.4 or Vector2(d.x, d.z).length() > r:
			continue
		d.y = 0.0
		hit_this_swing[t] = true
		_deliver(t, d, power)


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
	if state_time < 0.55 and _try_chain(move(attack_id)):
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
	if Wardrobe.heavy():  # armado demais para rolar: um passo curto
		samurai.play("Jog_Fwd", 0.06, 1.5)
	elif stance() == "arco" and not throw_mode:  # mergulho com o arco na mao
		samurai.play("A_Mergulho", 0.08, 1.95)
		samurai.anim.seek(0.12, true)
	else:
		samurai.play("Roll", 0.06, 1.35)
		samurai.anim.seek(0.08, true)
	loco_anim = ""
	combo_count = 0
	if _style_roll() > 1.0 and not Wardrobe.heavy():  # estilo ninja: some na fumaca
		FxBurst.spawn(get_parent(), "dust", global_position + Vector3(0, 0.5, 0), Color(0.2, 0.2, 0.22, 0.55), 0.9)


func _state_dodge(delta: float) -> void:
	# velocidade alta no comeco e freando no fim (distancia total ~DODGE_DIST)
	var k := clampf(state_time / DODGE_TIME, 0.0, 1.0)
	var v := DODGE_DIST * _dodge_k() / DODGE_TIME * 2.0 * (1.0 - k)
	velocity.x = dodge_dir.x * v
	velocity.z = dodge_dir.z * v
	if state_time > DODGE_TIME + 0.12:
		if _take("square"):
			_open_square()
			return
		if _take("triangle"):
			_start_attack(opening("triangle"))
			return
		if state_time > DODGE_TIME + 0.22 or move_input.length() > 0.3:
			_enter(State.MOVE)
			_state_move(delta)


func _cross_held() -> bool:
	return (controls != null and controls.held.has("cross")) or Input.is_action_pressed("cross")


func _start_jump_prep() -> void:
	_enter(State.JUMP_PREP)
	_prep_crouch = false


func _state_jump_prep(delta: float) -> void:
	if not is_on_floor():
		_start_fall()
		return
	var d := world_dir(move_input)
	if d.length() > 0.2:
		_face_towards(d, delta, 8.0)
	if not _cross_held():
		_start_jump(false, state_time >= TAP_TIME)
	elif state_time >= PREP_MAX:
		_start_jump(false, true)
	elif state_time >= TAP_TIME:  # agacha para pegar impulso
		if not _prep_crouch:
			_prep_crouch = true
			samurai.play("Crouch_Idle", 0.12)
			loco_anim = ""
		velocity.x = move_toward(velocity.x, 0.0, 30.0 * delta)
		velocity.z = move_toward(velocity.z, 0.0, 30.0 * delta)


func _start_jump(acrobatic := false, high := false) -> void:
	_enter(State.AIR)
	fall_top = global_position.y
	jump_y = global_position.y
	can_double = not acrobatic and not high
	ninja = acrobatic
	var d := world_dir(move_input)
	if d.length() > 0.2:
		facing = atan2(d.x, d.z)
	samurai.anim.speed_scale = 1.0
	flip = 0.0
	if d.length() > 0.2 and _start_flip():
		return
	if ninja:
		velocity.y = NINJA_JUMP_SPEED
		var f := forward() * SPRINT_SPEED * 1.05 * Wardrobe.speed()
		velocity.x = f.x
		velocity.z = f.z
		samurai.play("NinjaJump_Start", 0.05, 1.5)
		samurai.anim.seek(0.3, true)
		loco_anim = "NinjaJump_Start"
		move_started.emit("Pulo acrobático")
		return
	if high:
		velocity.y = sqrt(2.0 * GRAVITY * HIGH_HEIGHT)
		samurai.play("NinjaJump_Start", 0.08, 1.5)
		samurai.anim.seek(0.3, true)
		loco_anim = "NinjaJump_Start"
		move_started.emit("Pulo alto")
		return
	velocity.y = JUMP_SPEED
	samurai.play("Jump_Start", 0.05, 1.6)
	samurai.anim.seek(0.12, true)
	loco_anim = "Jump_Start"


## Pulando da margem para dentro do rio: um mortal e a entrada de cabeca.
func _start_flip() -> bool:
	var v := forward() * SPRINT_SPEED * 0.9 + Vector3.UP * NINJA_JUMP_SPEED
	var p := global_position + Vector3.UP * 0.1
	var secs := 0.0
	while secs < 2.4:  # segue o arco do salto ate achar agua funda ou bater em algo
		var to := p + v * 0.1
		v.y -= GRAVITY * 0.1
		secs += 0.1
		if not _ray(p, to).is_empty():
			return false
		p = to
		var level := water_level(p)
		if not is_nan(level) and p.y < level:
			if not _ray(p, Vector3(p.x, level - SWIM_SURFACE - 0.5, p.z)).is_empty():
				return false
			break
	if secs >= 2.4:
		return false
	velocity = forward() * SPRINT_SPEED * 0.9 + Vector3.UP * NINJA_JUMP_SPEED
	ninja = true
	can_double = false
	flip = 0.6 / clampf(0.6 / (secs * 0.62), 0.75, 1.3)
	samurai.set_sword_in_hand(false)
	samurai.show_item(false)
	samurai.play("Mortal_Rio", 0.08, 0.6 / flip)
	samurai.anim.seek(0.28, true)
	loco_anim = "Mortal_Rio"
	move_started.emit("Mortal no rio")
	return true


func _start_fall() -> void:
	_enter(State.AIR)
	flip = 0.0
	fall_top = global_position.y
	can_double = false
	ninja = false
	samurai.play("Jump", 0.2)
	loco_anim = "Jump"


func _state_air(delta: float) -> void:
	if flip == 0.0 and state_time > 0.06 and _take("square"):
		if armed() and Styles.knows("energia"):
			_start_plunge()
		else:
			_start_attack("ar_voadora")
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
		var want := dir * (RUN_SPEED if move_input.length() > 0.6 else WALK_SPEED * 1.5) * Wardrobe.speed()
		velocity.x = move_toward(velocity.x, want.x, 6.0 * delta)
		velocity.z = move_toward(velocity.z, want.z, 6.0 * delta)
		_face_towards(dir, delta, 5.0)
	if loco_anim == "Jump_Start" and state_time > 0.35:
		samurai.play("Jump", 0.25)
		loco_anim = "Jump"
	if loco_anim == "NinjaJump_Start" and state_time > 0.42:
		samurai.play("NinjaJump_Idle", 0.15)
		loco_anim = "NinjaJump_Idle"
	if flip > 0.0 and state_time > flip:  # terminou o giro: estica o corpo, maos na frente
		if loco_anim != "Mergulho":
			samurai.play("Mergulho", 0.22, 0.5)
			loco_anim = "Mergulho"
		_swim_pitch = lerp_angle(_swim_pitch, 1.05, clampf(7.0 * delta, 0.0, 1.0))
	fall_top = maxf(fall_top, global_position.y)
	if can_double and state_time < DOUBLE_WINDOW and state_time > 0.02 and _take("cross"):
		can_double = false
		velocity.y = sqrt(2.0 * GRAVITY * maxf(DOUBLE_HEIGHT - (global_position.y - jump_y), 0.3))
		samurai.play("NinjaJump_Start", 0.08, 1.6)
		samurai.anim.seek(0.35, true)
		loco_anim = "NinjaJump_Start"
	if flip == 0.0 and _try_grab():
		return
	if state_time > 0.1 and is_on_floor():
		_land()


func _land() -> void:
	var drop := fall_top - global_position.y
	var roll := roll_press > 0.0 and drop > 1.5 and not Wardrobe.heavy()
	if drop > 1.5 and buffered == "circle":
		buffered = ""  # esse ○ foi para a queda
	if drop > SAFE_DROP:
		var hurt_by := (drop - SAFE_DROP) * FALL_DAMAGE * (ROLL_SHARE if roll else 1.0)
		_set_hp(hp - hurt_by)
		if hp <= 0.0:
			_die()
			hurt.emit("hit")
			return
		hurt.emit("hit" if not roll else "blocked")
	if roll:
		_start_roll_land()
		return
	if drop > SAFE_DROP:
		_enter(State.HARD_LAND)
		velocity = Vector3.ZERO
		samurai.play("Aterrissagem_Pesada", 0.08, 1.4)
		samurai.anim.seek(0.55, true)
		loco_anim = ""
		if OS.has_feature("mobile"):
			Input.vibrate_handheld(90)
		return
	_enter(State.LAND)
	if ninja or loco_anim.begins_with("NinjaJump"):
		samurai.play("NinjaJump_Land", 0.05, 1.7)
		samurai.anim.seek(0.12, true)
	else:
		samurai.play("Jump_Land", 0.05, 1.5)
		samurai.anim.seek(0.08, true)
	loco_anim = ""


func _start_roll_land() -> void:
	_enter(State.ROLL_LAND)
	roll_press = 0.0
	var d := world_dir(move_input)
	if d.length() > 0.2:
		facing = atan2(d.x, d.z)
	dodge_dir = forward()
	samurai.play("Rolar_Queda", 0.08, 1.35)
	samurai.anim.seek(0.15, true)
	loco_anim = ""
	move_started.emit("Rolamento")


func _state_roll_land(delta: float) -> void:
	var k := clampf(state_time / 0.75, 0.0, 1.0)
	var v := ROLL_DIST / 0.75 * 2.0 * (1.0 - k)
	velocity.x = dodge_dir.x * v
	velocity.z = dodge_dir.z * v
	if state_time > 1.0 or (state_time > 0.8 and (move_input.length() > 0.3 or buffered != "")):
		_enter(State.MOVE)
		loco_anim = ""
		_state_move(delta)


func _state_hard_land(delta: float) -> void:
	velocity.x = move_toward(velocity.x, 0.0, 30.0 * delta)
	velocity.z = move_toward(velocity.z, 0.0, 30.0 * delta)
	if state_time > 1.15:
		_enter(State.MOVE)
		loco_anim = ""


# ------------------------------------------------------- parkour: beiradas

func _ray(a: Vector3, b: Vector3) -> Dictionary:
	var q := PhysicsRayQueryParameters3D.create(a, b, 1, [get_rid()])
	return get_world_3d().direct_space_state.intersect_ray(q)


## No ar, de frente para uma quina ao alcance das maos: agarra.
func _try_grab() -> bool:
	if grab_cooldown > 0.0 or velocity.y > 3.0 or is_on_floor():
		return false
	var fwd := forward()
	var p := global_position
	for d: float in [0.45, 0.65, 0.85]:
		var from := p + fwd * d + Vector3(0, LEDGE_MAX + 0.05, 0)
		var top := _ray(from, from + Vector3(0, -(LEDGE_MAX + 0.05 - LEDGE_MIN), 0))
		if top.is_empty() or (top["normal"] as Vector3).y < 0.8:
			continue
		var y: float = (top["position"] as Vector3).y
		var face := _ray(Vector3(p.x, y - 0.06, p.z), Vector3(p.x, y - 0.06, p.z) + fwd * 1.1)
		if face.is_empty():
			continue
		var n: Vector3 = face["normal"]
		if absf(n.y) > 0.3:
			continue
		n.y = 0.0
		n = n.normalized()
		if fwd.dot(-n) < 0.7:
			continue
		var edge: Vector3 = face["position"]
		edge.y = y
		# precisa ter onde ficar em cima
		if not _room_above(edge - n * 0.45):
			continue
		_grab(edge, -n)
		return true
	return false


func _room_above(at: Vector3, radius := 0.25) -> bool:
	var shape := CapsuleShape3D.new()
	shape.radius = radius
	shape.height = 1.5
	var q := PhysicsShapeQueryParameters3D.new()
	q.shape = shape
	q.transform = Transform3D(Basis.IDENTITY, at + Vector3(0, 0.9, 0))
	q.collision_mask = 1
	return get_world_3d().direct_space_state.intersect_shape(q, 1).is_empty()


## Onde o corpo fica para as maos da animacao caírem na quina.
func _anchor(edge: Vector3, hands_y: float, reach: float) -> Vector3:
	return edge - forward() * reach - Vector3(0, hands_y, 0)


func _move_body(to: Vector3) -> void:
	_snap += global_position - to
	global_position = to
	velocity = Vector3.ZERO


func _grab(edge: Vector3, into: Vector3) -> void:
	facing = atan2(into.x, into.z)
	ledge_edge = edge
	var below := edge + into * -0.15 - Vector3(0, 1.3, 0)
	braced = not _ray(below, below + into * 0.6).is_empty()
	var floor_hit := _ray(edge - into * 0.35 + Vector3(0, -0.05, 0), edge - into * 0.35 + Vector3(0, -8.0, 0))
	var high := floor_hit.is_empty() or edge.y - (floor_hit["position"] as Vector3).y > HANG_DIRECT
	samurai.set_sword_in_hand(false)
	samurai.show_item(false)
	trail.emitting = false
	if high:
		_start_hang()
	else:
		braced = true
		_start_climb()


func _start_hang() -> void:
	_enter(State.HANG)
	_hang_up = 0.0
	_hang_ready = false
	_move_body(_anchor(ledge_edge, 2.36 if braced else 2.2, 0.3 if braced else 0.0))
	var an := "Pendurado_Dir" if braced else "Maos_Dir"
	samurai.anim.stop()  # sem transicao: parado (velocidade 0) ela nunca terminaria
	samurai.play(an, 0.0)
	samurai.anim.seek(0.0, true)
	samurai.anim.speed_scale = 0.0
	loco_anim = an
	buffered = ""


func _state_hang(delta: float) -> void:
	velocity = Vector3.ZERO
	var d := world_dir(move_input)
	var into := forward()
	var right := Vector3(-into.z, 0, into.x)
	var side := d.dot(right) if move_input.length() > 0.3 else 0.0
	var ahead := d.dot(into) if move_input.length() > 0.3 else 0.0
	if move_input.length() < 0.3:
		_hang_ready = true  # quem chegou empurrando o joystick precisa soltar (ou insistir)
	_hang_up = _hang_up + delta if ahead > 0.7 else 0.0
	if _take("cross") or (_hang_up > (0.1 if _hang_ready else 0.6) and state_time > 0.3):
		_start_climb()
		return
	if _take("circle") or (ahead < -0.7 and _hang_ready):
		_drop()
		return
	var moving := absf(side) > 0.6 and _ledge_continues(right * signf(side))
	var an := ("Pendurado" if braced else "Maos") + ("_Esq" if side < 0.0 else "_Dir")
	if moving:
		var step := right * signf(side) * SHIMMY_SPEED * delta
		ledge_edge += step
		global_position += step
		if loco_anim != an:
			samurai.play(an, 0.2)
			loco_anim = an
		samurai.anim.speed_scale = 1.5
	else:
		samurai.anim.speed_scale = 0.0


func _ledge_continues(dir: Vector3) -> bool:
	var into := forward()
	var at := ledge_edge + dir * 0.4
	var top := _ray(at + into * 0.12 + Vector3(0, 0.3, 0), at + into * 0.12 + Vector3(0, -0.15, 0))
	if top.is_empty() or absf((top["position"] as Vector3).y - ledge_edge.y) > 0.08:
		return false
	var low := at - into * 0.4 - Vector3(0, 0.06, 0)
	return not _ray(low, low + into * 0.7).is_empty()


func _drop() -> void:
	grab_cooldown = 0.5
	_move_body(global_position - forward() * 0.1)
	_start_fall()


func _start_climb() -> void:
	_enter(State.CLIMB)
	buffered = ""
	var an := "Subir_Beirada" if braced else "Subir_Maos"
	# subir com os pes na parede: a animacao sobe 1,5 m e acaba 0,54 m a frente
	var hands := 1.5 if braced else 2.2
	_move_body(_anchor(ledge_edge, hands, 0.3 if braced else 0.0))
	climb_end = ledge_edge + forward() * (0.32 if braced else 0.55) + Vector3(0, 0.02, 0)
	samurai.anim.speed_scale = 1.0
	samurai.play(an, 0.0 if _snap.length() < 0.05 else 0.12, 1.0 if braced else 1.8)
	climb_to = samurai.anim.get_animation(an).length
	loco_anim = an


func _state_climb(_delta: float) -> void:
	velocity = Vector3.ZERO
	if samurai.anim.current_animation_position >= climb_to - 0.03 or not samurai.anim.is_playing():
		global_position = climb_end
		_snap = Vector3.ZERO
		_enter(State.MOVE)
		if braced:  # termina agachado: levanta
			samurai.play("Jump_Land", 0.0, 1.5)
			samurai.anim.seek(0.15, true)
			_enter(State.LAND)
			loco_anim = ""
		else:
			_stand(0.15)


# ------------------------------------------------------- parkour: saltar

## Correndo contra um muro baixo e fino: passa por cima.
func _try_vault() -> bool:
	if not is_on_floor() or move_input.length() < 0.7 or loco_anim not in ["Jog_Fwd", "Sprint"]:
		return false
	var fwd := forward()
	var p := global_position
	var hit := _ray(p + Vector3(0, 0.4, 0), p + Vector3(0, 0.4, 0) + fwd * 1.15)
	if hit.is_empty():
		return false
	var n: Vector3 = hit["normal"]
	if absf(n.y) > 0.3 or fwd.dot(-n) < 0.8:
		return false
	var face: Vector3 = hit["position"]
	var over := face + fwd * 0.08
	var top := _ray(Vector3(over.x, p.y + 1.6, over.z), Vector3(over.x, p.y + 0.3, over.z))
	if top.is_empty():
		return false
	var h: float = (top["position"] as Vector3).y - p.y
	if h < VAULT_MIN or h > VAULT_MAX:
		return false
	# fino o bastante, nada no caminho por cima e chao do outro lado
	var back := face + fwd * 0.9
	var thin := _ray(Vector3(back.x, p.y + 1.6, back.z), Vector3(back.x, p.y - 1.0, back.z))
	if thin.is_empty() or (thin["position"] as Vector3).y > p.y + h - 0.3:
		return false
	var high := Vector3(p.x, p.y + 1.45, p.z)
	if not _ray(high, high + fwd * 2.6).is_empty():
		return false
	var land := face + fwd * 1.45
	var ground := _ray(Vector3(land.x, p.y + 1.0, land.z), Vector3(land.x, p.y - 0.8, land.z))
	if ground.is_empty() or absf((ground["position"] as Vector3).y - p.y) > 0.45:
		return false
	# o corpo precisa caber onde cai (senao fica preso dentro de uma parede)
	for k: float in [1.0, 1.45]:
		var at := face + fwd * k
		if not _room_above(Vector3(at.x, (ground["position"] as Vector3).y + (h if k < 1.2 else 0.0), at.z), 0.42):
			return false
	_enter(State.VAULT)
	samurai.set_sword_in_hand(false)
	samurai.show_item(false)
	var start := Vector3(face.x, p.y, face.z) - fwd * VAULT_FACE
	climb_end = ground["position"]
	_move_body(start)
	samurai.anim.speed_scale = 1.0
	samurai.play("Saltar_Obstaculo", 0.12, VAULT_SPEED)
	samurai.anim.seek(VAULT_FROM, true)
	loco_anim = ""
	move_started.emit("Salto")
	return true


func _state_vault(delta: float) -> void:
	velocity = Vector3.ZERO
	if samurai.anim.current_animation_position >= VAULT_TO:
		var hips := _hips_offset()
		var to := global_position + Vector3(hips.x, 0, hips.z)
		to.y = climb_end.y
		global_position = to
		_snap = Vector3.ZERO
		_enter(State.MOVE)
		samurai.play("Jog_Fwd" if move_input.length() > 0.5 else idle_anim(), 0.0)
		loco_anim = samurai.anim.current_animation
		velocity = forward() * (RUN_SPEED if move_input.length() > 0.5 else 0.0)
	# o chao de um lado pode ser um pouco mais alto que do outro
	var k := clampf((samurai.anim.current_animation_position - 1.0) / (VAULT_TO - 1.0), 0.0, 1.0)
	if state == State.VAULT:
		global_position.y = move_toward(global_position.y, lerpf(global_position.y, climb_end.y, k), 2.0 * delta)


## Quanto o quadril da animacao andou em relacao ao corpo, no mundo.
func _hips_offset() -> Vector3:
	var sk := samurai.skeleton
	return samurai.global_transform * sk.get_bone_global_pose(sk.find_bone("Hips")).origin - global_position


## Para onde a camera olha (no parkour o modelo anda e o corpo fica parado).
func focus_point() -> Vector3:
	if state in [State.CLIMB, State.VAULT, State.HANG]:
		return global_position + _hips_offset() - Vector3(0, 0.9, 0)
	if state in RIDING:
		return riding.focus()
	return global_position


# ------------------------------------------------------------ agua: ajudas

## Linha d'agua no ponto p, ou NAN onde nao se nada.
func water_level(p: Vector3) -> float:
	if water.is_valid():
		return float(water.call(p))
	var y := world.water_y(p) if world else -INF
	return NAN if y == -INF else y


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
		_start_attack(opening("triangle"))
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


# ------------------------------------------------------------------ nado e mergulho

## Entra na agua quando ela passa do peito; sai quando volta a dar pe.
func _check_water(delta: float) -> void:
	if state == State.CLIMB_OUT:
		return
	var y := water_level(global_position)
	if state != State.SWIM:
		breath = minf(breath + BREATH_REFILL * delta, BREATH_MAX)
		if not is_nan(y) and state != State.DEAD and global_position.y < y - SWIM_SURFACE + 0.05:
			water_y = y
			_start_swim()
	elif is_nan(y):
		_enter(State.MOVE)
		loco_anim = ""
	else:
		water_y = y


func _start_swim() -> void:
	var dive := state == State.AIR and flip > 0.0
	var hard := state == State.AIR and velocity.y < -4.0
	_enter(State.SWIM)
	flip = 0.0
	diving = dive
	plunge = 0.5 if dive else 0.0
	if hard:
		_spray()
	orb.visible = false
	trail.emitting = false
	samurai.anim.speed_scale = 1.0
	samurai.set_sword_in_hand(false)
	samurai.set_swim_sheath(true)
	samurai.show_item(false)
	if not dive:
		samurai.play("Swim_Idle", 0.25)
		loco_anim = "Swim_Idle"
	combo_count = 0
	velocity.y *= 0.6  # quem cai do alto afunda um pouco antes de boiar
	move_started.emit("Nadando")


## Agua que sobe quando o corpo entra.
func _spray() -> void:
	var g := CPUParticles3D.new()
	g.one_shot = true
	g.explosiveness = 0.92
	g.amount = 46
	g.lifetime = 0.85
	g.direction = Vector3.UP
	g.spread = 38.0
	g.initial_velocity_min = 1.6
	g.initial_velocity_max = 4.6
	g.gravity = Vector3(0, -9.8, 0)
	g.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	g.emission_sphere_radius = 0.3
	g.scale_amount_min = 0.35
	g.scale_amount_max = 1.0
	var m := SphereMesh.new()
	m.radius = 0.035
	m.height = 0.1
	m.radial_segments = 6
	m.rings = 3
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_PER_VERTEX
	mat.albedo_color = Color(0.62, 0.72, 0.76)
	mat.roughness = 0.2
	m.material = mat
	g.mesh = m
	g.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	get_parent().add_child(g)
	g.global_position = Vector3(global_position.x, water_y + 0.02, global_position.z)
	g.finished.connect(g.queue_free)
	g.emitting = true


## Joystick nada; ○ afunda, ✕ sobe. Folego so gasta mergulhado.
func _state_swim(delta: float) -> void:
	var up := (controls != null and controls.held.has("cross")) or Input.is_action_pressed("cross")
	var tap := buffered == "square"
	buffered = ""  # na agua nao se luta
	if fishing and tap and not diving and fishing.fish_near():
		_duck = 0.55
		fishing.armed = true
	_duck = maxf(_duck - delta, 0.0)
	plunge = maxf(plunge - delta, 0.0)
	var down := _circle_held() or _duck > 0.0 or plunge > 0.0
	var over := water_y - global_position.y
	if is_on_floor() and over < SWIM_OUT and not down:
		_enter(State.MOVE)
		loco_anim = ""
		return
	var float_y := water_y - SWIM_SURFACE
	var depth := float_y - global_position.y
	var surfacing := _flipped and plunge == 0.0  # o mergulho do salto volta sozinho
	_flipped = plunge > 0.0
	if down:
		diving = true  # so o ○ mergulha; cair do alto afunda e volta sozinho
	elif diving and (depth < 0.08 or surfacing):
		diving = false
	var vy := 0.0
	if not diving:
		vy = clampf(depth * 4.0, -2.5, 2.5)
	elif down:
		vy = -DIVE_VSPEED
	elif up:
		vy = DIVE_VSPEED
	var dir := world_dir(move_input)
	var mag := move_input.length()
	if plunge > 0.0 and mag < 0.5:  # o embalo do salto
		dir = forward()
		mag = 0.8
	var moving := mag > 0.12
	# na superficie, empurrando contra uma beira: sobe nela
	if over <= SWIM_SURFACE + 0.12 and mag > 0.4 and state_time > 0.25 and _find_ledge(dir.normalized()):
		return
	if diving and not down and not up and moving and (is_on_wall() or is_on_ceiling()):
		vy = _slip_by(dir.normalized())  # quina de um vao: escorrega para a passagem
	velocity.y = move_toward(velocity.y, vy, 12.0 * delta)
	var aiming := false
	if fishing:
		fishing.step(delta, diving and depth > DIVE_AT, _square_held(), tap)
		aiming = fishing.busy()
		if aiming:
			mag *= 0.45  # de lanca armada, nada devagar
	var hv := dir.normalized() * (DIVE_SPEED if diving else SWIM_SPEED) * Wardrobe.swim() * mag if moving else Vector3.ZERO
	velocity.x = move_toward(velocity.x, hv.x, 7.0 * delta)
	velocity.z = move_toward(velocity.z, hv.z, 7.0 * delta)
	if aiming:
		_face_towards(fishing.aim, delta, 9.0)
		if fishing.phase == SpearFishing.Phase.DART:
			velocity = velocity.lerp(fishing.aim * SpearFishing.DART_SPEED, clampf(12.0 * delta, 0.0, 1.0))
		elif fishing.phase == SpearFishing.Phase.STRIKE:
			velocity = fishing.aim * SpearFishing.LUNGE
		elif fishing.phase == SpearFishing.Phase.FIGHT:
			velocity = velocity.lerp(fishing.drag, clampf(6.0 * delta, 0.0, 1.0))
	elif moving:
		_face_towards(dir, delta, 6.0)
	var swimming := moving or aiming or (diving and (down or up))
	var anim := "Swim_Idle"
	if swimming:
		anim = "Mergulho" if diving else "Swim_Fwd"
	if anim != loco_anim:
		samurai.play(anim, 0.35)
		loco_anim = anim
	samurai.anim.speed_scale = 0.45 if aiming else (clampf(mag, 0.6, 1.0) if moving else 1.0)
	# o modelo: corpo na linha d'agua e inclinado para onde sobe ou desce
	var offset := 0.0
	var pitch := 0.0
	if anim == "Swim_Fwd":
		offset = 1.1
	elif anim == "Mergulho":
		offset = -0.1
		pitch = clampf(atan2(-velocity.y, maxf(Vector2(velocity.x, velocity.z).length(), 0.6)), -0.9, 0.9)
		if aiming:
			pitch = clampf(-asin(fishing.aim.y), -0.9, 0.9)
	elif diving:
		pitch = 0.6  # parado no fundo: corpo solto, inclinado para a frente
	_swim_offset = move_toward(_swim_offset, offset, 3.0 * delta)
	_swim_pitch = lerp_angle(_swim_pitch, pitch, clampf(5.0 * delta, 0.0, 1.0))
	if diving and depth > DIVE_AT:
		breath = maxf(breath - delta, 0.0)
		if breath <= 0.0:
			_set_hp(hp - DROWN_DAMAGE * delta)
			if hp <= 0.0:
				_die()
				hurt.emit("hit")
	else:
		breath = minf(breath + BREATH_REFILL * delta, BREATH_MAX)


## Vira o modelo; na agua tambem inclina em torno do quadril.
func _pose_model() -> void:
	var r := Vector3(_swim_pitch, facing, 0.0)
	var hip := Vector3(0, 0.65, 0)
	var yaw := Basis(Vector3.UP, facing)
	samurai.rotation = r
	samurai.position = _snap + Vector3(0, _swim_offset, 0) + yaw * hip - Basis.from_euler(r) * hip


# ------------------------------------------------------------------ defesa

func _circle_held() -> bool:
	return (controls != null and controls.held.has("circle")) or Input.is_action_pressed("circle")


func _start_block() -> void:
	_sword_mode()
	_enter(State.BLOCK)
	samurai.anim.speed_scale = 1.0
	_play_guard(0.06, 0.05)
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
	if held and samurai.anim.assigned_animation == "Sword_Block" and samurai.anim.current_animation_position > 0.45:
		samurai.anim.seek(0.42, true)
	if state_time > 0.12 and slip_t <= 0.0 and _take("square"):
		_open_square()
		return
	if not held and state_time > 0.3:
		_enter(State.MOVE)
		_state_move(delta)


## De pe e obedecendo aos botoes?
func controls_free() -> bool:
	return state == State.MOVE and is_on_floor()


func is_dead() -> bool:
	return state == State.DEAD


## Lugar do corpo mais perto de quem ataca (montado, conta o cavalo).
func near_point(from: Vector3) -> Vector3:
	return riding.horse.near_point(from) if state in RIDING and riding.horse else global_position


func is_invulnerable() -> bool:
	if safe:
		return true
	match state:
		State.DODGE:
			return state_time < (0.22 if Wardrobe.heavy() else 0.45)
		State.SLIDE:
			return state_time < 0.7
		State.DOWN, State.DEAD, State.SCARED, State.CLIMB, State.VAULT:
			return true
		State.ROLL_LAND:
			return state_time < 0.6
		State.PLUNGE:
			return plunge_phase < 2
	return false


## Golpe de um inimigo. Devolve o que aconteceu.
func take_hit(attacker: Node3D, damage: float, knock: bool, unblockable := false) -> String:
	if is_dead():
		return "dodged"
	var raw := damage
	damage *= Wardrobe.harm()
	if state in RIDING and riding.horse:  # montado: o cavalo leva a maior parte
		var h := riding.horse
		_set_hp(hp - damage * 0.35)
		hurt.emit("hit")
		if hp <= 0.0:
			_die()
		else:
			h.hurt(raw * (0.8 if knock else 0.65), attacker.global_position)
		return "hit"
	if state == State.SWIM:  # na agua o golpe so tira vida
		_set_hp(hp - damage)
		if hp <= 0.0:
			_die()
		hurt.emit("hit")
		return "hit"
	if state == State.HANG and not is_dead():  # pendurado: o golpe derruba
		_set_hp(hp - damage)
		hurt.emit("hit")
		if hp <= 0.0:
			_die()
		else:
			_drop()
		return "hit"
	if is_invulnerable():
		hurt.emit("dodged")
		return "dodged"
	var from := attacker.global_position - global_position
	from.y = 0.0
	var front := forward().dot(from.normalized()) > 0.2
	var parry_time := state == State.BLOCK and state_time < parry_window() and not unblockable
	if parry_time and not front:
		# Contragolpe Giratorio: golpe pelas costas na hora certa -> gira e apara
		facing = atan2(from.x, from.z)
		samurai.rotation.y = facing
		_play_guard(0.03, 0.3)
		state_time = 0.0
		counter_time = COUNTER_TIME
		FxBurst.spawn(get_parent(), "spark", global_position + Vector3(0, 1.3, 0) + from.normalized() * 0.45, Color(1.0, 0.9, 0.6), 2.4)
		move_started.emit("Contragolpe Giratório!")
		hurt.emit("parried")
		if OS.has_feature("mobile"):
			Input.vibrate_handheld(70)
		return "parried"
	if state == State.BLOCK and front and not unblockable:
		if state_time < parry_window():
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
		slip_t = Arms.stat(Arms.wielded, "slip", 0.0)
		_set_hp(hp - damage * maxf(wear, 0.15 if knock else (0.08 if not armed() else 0.0)))  # golpe pesado ainda machuca um pouco
		if hp <= 0.0:
			_die()
		hurt.emit("blocked")
		return "blocked"
	_set_hp(hp - damage)
	if hp > 0.0 and state == State.ATTACK and not knock and raw < Wardrobe.FLINCH and Wardrobe.heavy():
		hurt.emit("hit")  # o peso segura o golpe: o ataque continua
		return "hit"
	trail.emitting = false
	orb.visible = false
	samurai.anim.speed_scale = 1.0
	if hp <= 0.0:
		_die()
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
	if state in [State.DEAD, State.DOWN, State.SWIM, State.CLIMB_OUT, State.HANG, State.CLIMB, State.VAULT] or state in RIDING:
		return
	_enter(State.SCARED)
	scare_from = from
	trail.emitting = false
	orb.visible = false
	samurai.anim.speed_scale = 1.0
	samurai.play(idle_anim(), 0.1)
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


func _die() -> void:
	if mercy:
		_set_hp(1.0)
		_enter(State.DOWN)
		knock_dir = -forward()
		samurai.anim.speed_scale = 1.0
		samurai.play("Hit_Knockback", 0.05, 1.0)
		loco_anim = ""
		beaten.emit()
		return
	_enter(State.DEAD)
	samurai.play("Death01", 0.06, 1.1)
	loco_anim = ""
	velocity = Vector3.ZERO
	died.emit()


func _set_hp(v: float) -> void:
	hp = clampf(v, 0.0, MAX_HP)
	health_changed.emit(hp, MAX_HP)


func revive() -> void:
	refill()
	cure()
	web_safe = 0.0
	breath = BREATH_MAX
	fall_top = global_position.y
	_snap = Vector3.ZERO
	_set_hp(MAX_HP)
	_enter(State.MOVE)
	_stand(0.3)


## De pe e parado, sem mexer na vida nem na municao (arena).
func revive_quiet() -> void:
	cure()
	web_safe = 0.0
	hitstop = 0.0
	buffered = ""
	trail.emitting = false
	orb.visible = false
	fall_top = global_position.y
	_snap = Vector3.ZERO
	velocity = Vector3.ZERO
	samurai.anim.speed_scale = 1.0
	_enter(State.MOVE)
	_stand(0.2)


## Perdeu por tempo ou por golpe limpo: baixa a guarda e poe o joelho no chao.
func sit_down() -> void:
	_enter(State.DOWN)
	knock_dir = Vector3.ZERO
	samurai.anim.speed_scale = 1.0
	samurai.play("Hit_Knockback", 0.1, 1.0)
	loco_anim = ""


# ------------------------------------------------------------------ teia e veneno

## A teia prende: apertar qualquer botao vai cortando os fios.
## kind "agua" = o sino do Goro, em vez da teia da aranha.
func web(from: Node3D, kind := "teia") -> bool:
	if is_dead() or is_invulnerable() or web_safe > 0.0 or state in [State.WEBBED, State.SWIM, State.CLIMB_OUT, State.HANG, State.CLIMB, State.VAULT, State.HURT] or state in RIDING:
		return false
	_enter(State.WEBBED)
	web_left = WEB_TIME
	buffered = ""
	trail.emitting = false
	orb.visible = false
	samurai.anim.speed_scale = 1.0
	samurai.play("Hit_Chest", 0.08, 0.5)
	loco_anim = ""
	velocity = Vector3.ZERO
	if is_instance_valid(from):
		var to := from.global_position - global_position
		facing = atan2(to.x, to.z)
	web_skin = Node3D.new()
	add_child(web_skin)
	if kind == "agua":
		web_skin.add_child(WaterArts.bell())
	for i in 3 if kind == "teia" else 0:  # tres folhas de teia em volta do corpo
		var w := SpiderPowers.disc(0.95, SpiderPowers.WEB_CODE)
		w.rotation = Vector3(PI / 2.0, PI * i / 3.0, 0)
		w.position.y = 0.95
		w.scale = Vector3(0.62, 1.0, 1.05)
		web_skin.add_child(w)
	var base := SpiderPowers.disc(1.1, SpiderPowers.WEB_CODE) if kind == "teia" else WaterArts.pool(1.1)
	base.position.y = 0.03
	web_skin.add_child(base)
	webbed.emit()
	if OS.has_feature("mobile"):
		Input.vibrate_handheld(60)
	return true


func _state_webbed(delta: float) -> void:
	velocity.x = 0.0
	velocity.z = 0.0
	web_left -= delta
	if buffered != "":
		buffered = ""
		web_left -= WEB_TAP
		samurai.play("Hit_Chest" if samurai.anim.current_animation == "Hit_Head" else "Hit_Head", 0.05, 0.9)
		if OS.has_feature("mobile"):
			Input.vibrate_handheld(20)
	if web_skin:
		var k := clampf(web_left / WEB_TIME, 0.0, 1.0)
		for w: MeshInstance3D in web_skin.get_children():
			(w.material_override as ShaderMaterial).set_shader_parameter("amount", 0.35 + 0.65 * k)
			(w.material_override as ShaderMaterial).set_shader_parameter("rise", smoothstep(0.0, 0.3, state_time))
	if web_left <= 0.0:
		FxBurst.spawn(get_parent(), "cut", global_position + Vector3(0, 1.0, 0), Color(0.9, 0.88, 1.0), 1.1)
		_enter(State.MOVE)
		loco_anim = ""


func _web_off() -> void:
	web_safe = WEB_AGAIN
	if is_instance_valid(web_skin):
		web_skin.queue_free()
	web_skin = null


func poison(seconds: float) -> void:
	if is_dead():
		return
	if poison_left <= 0.0:
		poisoned.emit(true)
	poison_left = maxf(poison_left, seconds)


func cure() -> void:
	if poison_left > 0.0:
		poison_left = 0.0
		poisoned.emit(false)


func _tick_poison(delta: float) -> void:
	web_safe = maxf(web_safe - delta, 0.0)
	if poison_left <= 0.0:
		return
	if is_dead():
		cure()
		return
	if hp > 1.0:
		_set_hp(maxf(hp - POISON_DPS * delta, 1.0))
	poison_left -= delta
	if poison_left <= 0.0:
		poison_left = 0.0
		poisoned.emit(false)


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
				_open_square()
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


# ------------------------------------------------------------ estilo e arma

## "maos", "lamina", "machado" ou "arco": decide os golpes e as guardas.
func stance() -> String:
	var id := Arms.wielded
	if Arms.is_bow(id):
		return "arco"
	if not Arms.is_blade(id):
		return "maos"
	return "machado" if Arms.ITEMS[id]["kind"] in Arms.HEAVY and Styles.knows("machado") else "lamina"


## Com aco (ou madeira) na mao.
func armed() -> bool:
	return Arms.is_blade(Arms.wielded)


func _kit() -> Dictionary:
	return Styles.AXE if stance() == "machado" else Styles.now()


## Primeiro golpe de cada botao: square, triangle ou run (correndo + □).
func opening(what: String) -> String:
	match stance():
		"lamina":
			return {"square": "light1", "triangle": "heavy", "run": "dash"}[what]
		"arco":
			return {"square": "rua_1", "triangle": "rua_chute", "run": "rua_corrida"}[what]
	return _kit()[what]


static func move(id: String) -> Dictionary:
	return ATTACKS[id] if ATTACKS.has(id) else Styles.MOVES[id]


func _open_square(running := false) -> void:
	if stance() == "arco" and not throw_mode:
		if Arms.arrows > 0:
			_start_aim()
			return
		move_started.emit("Sem flechas")
	_start_attack(opening("run" if running else "square"))


func _wind_ready() -> bool:
	if not Styles.knows("vento"):
		return false
	if not armed():
		move_started.emit("Precisa de uma arma na mão")
		return false
	return true


func _pace(data: Dictionary) -> float:
	return float(data["speed"]) * (1.0 if data.has("limb") else Arms.stat(Arms.wielded, "pace"))


## Quanto o golpe vale com o que esta na mao, contra este alvo.
func _force(t: Node, dir: Vector3) -> float:
	var data := move(attack_id) if state == State.ATTACK else {}
	var k := 1.0
	var crush: float = data.get("crush", 1.0)
	var limb := data.has("limb")
	var back: float = Arms.stat(Arms.wielded, "back") if not limb else Styles.now().get("back", 1.0) if stance() == "maos" else 1.0
	if limb:
		if _from_behind(t, dir, back):
			k = back
	else:
		k = Arms.stat(Arms.wielded, "power")
		if float(data.get("power", 1.0)) >= 1.8:
			k *= Arms.stat(Arms.wielded, "heft")
		crush *= Arms.stat(Arms.wielded, "crush")
		if Arms.stat(Arms.wielded, "blunt", 0.0) == 0.0:
			k *= float(Purse.EDGE[Purse.edge])
		if _from_behind(t, dir, back):
			k *= back
	k *= Wardrobe.power()
	if crush > 1.0 and t is Enemy:  # peso contra defesa
		(t as Enemy).guard += crush - 1.0
	return k


## O alvo esta de costas? (so vale para quem tem golpe que se aproveita disso)
func _from_behind(t: Node, dir: Vector3, back: float) -> bool:
	if back <= 1.0 or not t is Enemy or (t as Enemy).forward().dot(Vector3(dir.x, 0, dir.z).normalized()) <= 0.45:
		return false
	move_started.emit("Pelas costas!")
	return true


func _dodge_k() -> float:
	return _style_roll() * Wardrobe.dodge()


func _style_roll() -> float:
	return float(Styles.now().get("roll", 1.0)) if stance() == "maos" else 1.0


func parry_window() -> float:
	return PARRY_WINDOW + (Purse.GUARD if Purse.guard and stance() == "lamina" else 0.0) + (float(Styles.now().get("parry", 0.0)) if stance() == "maos" else Arms.stat(Arms.wielded, "poise", 0.0)) + Wardrobe.parry()


## Parado: em guarda quando ha com quem lutar; senao, a vontade.
func idle_anim() -> String:
	match stance():
		"lamina":
			return "Sword_Idle"
		"machado":
			return Styles.AXE["idle"]
	var now := Engine.get_physics_frames()
	if now - _guard_look > 18:
		_guard_look = now
		_guarded = _foe_near()
	if stance() == "arco":
		return "A_Parado" if equipped == "" else "Idle"
	return Styles.now()["idle"] if _guarded and equipped == "" else "Idle"


func _stand(blend: float) -> void:
	loco_anim = idle_anim()
	samurai.play(loco_anim, blend)


func _play_guard(blend: float, from: float) -> void:
	match stance():
		"lamina":
			samurai.play("Sword_Block", blend, 1.8)
		"machado":
			samurai.play("M_Defesa", blend + 0.06)
			return
		"maos" when Styles.now().has("parry"):
			samurai.play("Guarda_Boxe", blend + 0.05)
			return
		_:
			samurai.play("Defesa", blend + 0.02, 1.6)
	samurai.anim.seek(from, true)


func _flat_to(t: Node3D) -> float:
	var d := t.global_position - global_position
	return Vector2(d.x, d.z).length()


## O passo que vem na propria animacao (chapa, furacao, machado).
func _anim_velocity() -> Vector3:
	var a := samurai.anim.get_animation(samurai.anim.current_animation) if samurai.anim.is_playing() else null
	if a == null or not a.has_meta("raiz"):
		return Vector3.ZERO
	var path: PackedVector2Array = a.get_meta("raiz")
	var i := clampi(int(samurai.anim.current_animation_position * 30.0), 0, path.size() - 2)
	var d := (path[i + 1] - path[i]) * 30.0 * samurai.anim.get_playing_speed()
	return Vector3(d.x, 0, d.y).rotated(Vector3.UP, facing)


func _in_windows(t: float) -> bool:
	for w in windows.get(attack_id, []):
		if t > w[0] and t < w[1]:
			return true
	return false


## Cada trecho de uma sequencia acerta de novo.
func _next_window(data: Dictionary, t: float) -> int:
	var ws: Array = windows.get(attack_id, [])
	for i in ws.size():
		if t >= ws[i][0] - WINDOW_MARGIN and t <= ws[i][1] + WINDOW_MARGIN and i > _limb_i:
			_limb_i = i
			hit_this_swing.clear()
			if data.has("slam"):
				_slam_hit(data)
	return _limb_i


## Salto do machado: treme o chao e pega quem estiver junto.
func _slam_hit(data: Dictionary) -> void:
	FxBurst.spawn(get_parent(), "dust", global_position + forward() * 1.1, Color(0.3, 0.28, 0.26, 0.5), 1.0)
	slam.emit(global_position + forward())
	var c := global_position + forward() * 0.9
	for t in targets:
		if is_instance_valid(t) and (t as Node3D).global_position.distance_to(c) < float(data["slam"]):
			hit_this_swing[t] = true
			_deliver(t, (t as Node3D).global_position - global_position, float(data["power"]))


## Punho ou pe: acerta quem estiver ao alcance na direcao do golpe.
func _check_limb_hits(data: Dictionary, t_anim: float) -> void:
	_next_window(data, t_anim)
	var near: float = data.get("near", 0.85)
	var way := Vector3(sin(facing + float(data.get("aim", 0.0))), 0, cos(facing + float(data.get("aim", 0.0))))
	for t in targets:
		if hit_this_swing.has(t) or not is_instance_valid(t):
			continue
		var d: Vector3 = (t as Node3D).global_position - global_position
		if absf(d.y) > 1.5:
			continue
		d.y = 0.0
		var girth := 0.0
		if t is Enemy:
			girth = 0.4 * maxf(float((t as Enemy).data.get("scale", 1.0)) - 1.0, 0.0)
			if (t as Enemy).is_dead():
				continue
		if d.length() > near + 0.42 + girth or (not data.get("round", false) and d.length() > 0.3 and way.dot(d.normalized()) < 0.5):
			continue
		hit_this_swing[t] = true
		_deliver(t, d if d.length() > 0.05 else way, float(data["power"]))


## Risco de ar da mao ou do pe que bate, no lugar do rastro da lamina.
func _limb_trail() -> bool:
	var data := move(attack_id)
	if not data.has("limb"):
		return false
	var limb: String = data["limb"][clampi(_limb_i, 0, (data["limb"] as Array).size() - 1)]
	var up := limb.replace("Foot", "LowerLeg").replace("Hand", "LowerArm")
	if limb.ends_with("LowerLeg"):
		up = limb.replace("LowerLeg", "UpperLeg")
	var sk := samurai.skeleton
	var a := sk.to_global(sk.get_bone_global_pose(sk.find_bone(up)).origin)
	var b := sk.to_global(sk.get_bone_global_pose(sk.find_bone(limb)) * Vector3(0, 0.08, 0))
	trail.add_sample(a.lerp(b, 0.6), b)
	return true


# ------------------------------------------------------------------ arco a pe

const AIM_WALK := 1.7  # m/s mirando

func _start_aim() -> void:
	_enter(State.AIM)
	samurai.anim.speed_scale = 1.0
	loco_anim = ""
	_aim_tap = false
	trail.emitting = false
	foot_bow.aim = forward()
	_draw_arrow()
	_pick_mark()


## Busca uma flecha nas costas e encaixa na corda.
func _draw_arrow() -> void:
	foot_bow.begin()
	foot_bow.walking = move_input.length() > 0.3
	if not foot_bow.walking:
		loco_anim = "A_Flecha"
		samurai.play("A_Flecha", 0.12, 1.35)
		samurai.anim.seek(0.12, true)


## Pernas enquanto mira: parado, ou andando para os quatro lados sem tirar o olho do alvo.
func _aim_legs(delta: float) -> void:
	var d := world_dir(move_input)
	var go := move_input.length() > 0.3
	var v := d.normalized() * (FaunaData.SNEAK if sneaking else AIM_WALK) * clampf(move_input.length(), 0.5, 1.0) if go else Vector3.ZERO
	velocity.x = move_toward(velocity.x, v.x, 12.0 * delta)
	velocity.z = move_toward(velocity.z, v.z, 12.0 * delta)
	if go:
		var a := angle_difference(facing, atan2(d.x, d.z))
		var side := "A_Frente" if absf(a) < 0.8 else ("A_Tras" if absf(a) > 2.35 else ("A_Esquerda" if a > 0.0 else "A_Direita"))
		if loco_anim != side:
			loco_anim = side
			samurai.play(side, 0.18, 1.45)
			foot_bow.walking = true
	elif foot_bow.phase == "mira":
		if loco_anim != "A_Puxa" and (loco_anim != "A_Flecha" or foot_bow.at > FootBow.NOCK + 0.25):
			loco_anim = "A_Puxa"
			samurai.play("A_Puxa", 0.2)
	elif loco_anim != "A_Solta":
		loco_anim = "A_Solta"
		samurai.play("A_Solta", 0.05)


## Bicho que nao esta atacando: a mira e os golpes nao vao sozinhos para ele.
static func quarry(t: Node) -> bool:
	return t is Beast and not (t as Beast).hostile()


func _pick_mark() -> void:
	# olha para onde a camera aponta e escolhe o melhor alvo (o joystick anda)
	var look := -cam_basis.z
	look.y = 0.0
	look = look.normalized() if look.length() > 0.1 else forward()
	lock_target = null
	var low := INF
	for t: Node3D in targets:
		if not is_instance_valid(t) or (t is Enemy and (t as Enemy).is_dead()) or quarry(t):
			continue
		var d := t.global_position - global_position
		d.y = 0.0
		var dist := d.length()
		if dist > BOW_REACH or dist < 0.1:
			continue
		var al := look.dot(d / dist)
		if al < (0.75 if dist > 4.0 else 0.0):
			continue
		var score := (6.0 + dist) * (1.0 + 6.0 * (1.0 - al)) * (1.0 if t is Enemy else 1.6)
		if score < low:
			low = score
			lock_target = t


func _bow_way(from: Vector3) -> Vector3:
	if not is_instance_valid(lock_target) and free_aim.is_valid():
		var at: Vector3 = free_aim.call()
		var s := from.distance_to(at) / float(MountedArms.ARROW["speed"])
		return (at + Vector3.UP * 1.5 * s * s - from).normalized()
	if not is_instance_valid(lock_target):
		var c := -cam_basis.z
		return (c + Vector3.UP * 0.12).normalized()  # a camera olha de cima
	var to := riding.fight._chest_of(lock_target)
	var v := (lock_target as CharacterBody3D).velocity if lock_target is CharacterBody3D else Vector3.ZERO
	var t := from.distance_to(to) / float(MountedArms.ARROW["speed"])
	return (to + Vector3(v.x, 0, v.z) * t + Vector3.UP * 1.5 * t * t - from).normalized()


func _state_aim(delta: float) -> void:
	_aim_legs(delta)
	if _take("circle"):
		if move_input.length() < 0.3:
			_start_block()
		else:
			_start_dodge()
		return
	if _take("triangle"):
		_start_attack(opening("triangle"))
		return
	foot_bow.step(delta)
	if foot_bow.phase == "mira" and (not is_instance_valid(lock_target) or (lock_target is Enemy and (lock_target as Enemy).is_dead()) or foot_bow.pull < 0.4):
		_pick_mark()
	var way := _bow_way(global_position + Vector3(0, 1.45, 0))
	foot_bow.aim = foot_bow.aim.slerp(way, 1.0 - exp(-delta * 13.0)).normalized()
	facing = lerp_angle(facing, atan2(foot_bow.aim.x, foot_bow.aim.z), 1.0 - exp(-delta * 12.0))
	if not _square_held():
		_aim_tap = true
	if foot_bow.phase == "mira":
		if _aim_tap and foot_bow.pull >= 0.5:
			_loose()
	elif foot_bow.at > 0.3:
		if (_square_held() or buffered == "square") and Arms.arrows > 0:
			_take("square")
			_aim_tap = false
			_draw_arrow()
		elif foot_bow.at > 0.6 or move_input.length() > 0.3 or buffered != "":
			_enter(State.MOVE)


func _loose() -> void:
	var from := foot_bow.bow.global_transform * Vector3(0, 0.03, 0.12)
	var th := MountedArms.shoot(self, from, _bow_way(from), foot_bow.pull)
	arrows_shot.append(th)
	Arms.arrows -= 1
	foot_bow.count()
	attack_serial += 1
	foot_bow.loosed()
	bow_loosed.emit()
	if OS.has_feature("mobile"):
		Input.vibrate_handheld(25)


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


## As laminas mostram o que a forja ja fez nelas.
func wear_edge() -> void:
	if Arms.is_blade(samurai.arm) and Arms.stat(samurai.arm, "blunt", 0.0) == 0.0:
		Purse.dress(samurai.katana, Purse.edge)


## Entrega o golpe ao alvo; se ele defender, a espada quica.
func _deliver(t: Node, dir: Vector3, power: float) -> void:
	var p := power * (2.0 * Arms.stat(Arms.wielded, "riposte") if crit_attack else 1.0) * _force(t, dir)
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
func wield(id: String) -> bool:
	if id != Arms.HANDS and (not Arms.has(id) or Arms.barred(id) != ""):
		return false
	Arms.wielded = id
	if Arms.is_blade(id):
		Arms.blade = id
	elif Arms.is_bow(id):
		Arms.bow = id
	dress()
	if equipped != "":
		unequip()
	if state == State.MOVE:
		loco_anim = ""
	return true


## O corpo mostra a arma em uso.
func dress() -> void:
	var id := Arms.wielded
	samurai.set_arm(id if Arms.is_blade(id) else Arms.HANDS)
	samurai.own_katana(Arms.has(Arms.KATANA))
	foot_bow.carry(id if Arms.is_bow(id) else "")
	Garments.dress(samurai, Wardrobe.worn)
	wear_edge()
	_set_throw_mode(throw_mode)


## Botao de trocar: maos -> arma -> arco, so o que ele tem e ja sabe usar.
func arm_choices() -> Array[String]:
	if Arms.only != null:
		var few: Array[String] = []
		few.append_array(Arms.only)
		return few
	var list: Array[String] = [Arms.HANDS]
	for id: String in [Arms.blade, Arms.bow]:
		if Arms.has(id) and Arms.barred(id) == "":
			list.append(id)
	return list


## Torneio de maos vazias: o botao das setas passa pelos estilos que ele sabe.
func style_choices() -> Array:
	return Styles.ORDER.filter(func(s: String) -> bool: return s in Styles.learned) if Arms.only == [Arms.HANDS] else []


func swap_arm() -> void:
	var ways := style_choices()
	if ways.size() > 1:
		Styles.style = ways[(ways.find(Styles.style) + 1) % ways.size()]
		loco_anim = ""
		move_started.emit(Styles.ITEMS[Styles.style]["name"])
		arm_swapped.emit()
		return
	var list := arm_choices()
	var i := list.find(Arms.wielded)
	wield(list[(i + 1) % list.size()])
	arm_swapped.emit()


## Troca rapida: arma de arremesso na mao (katana guardada) ou katana na mao.
func _set_throw_mode(on: bool) -> void:
	throw_mode = on and equipped != ""
	var busy := state in NO_SWORD or hands_free > 0.0
	samurai.set_sword_in_hand(not throw_mode and not busy)
	samurai.show_item(throw_mode and not busy)
	foot_bow.in_hand(foot_bow.id != "" and not throw_mode and not busy)


## Guarda a espada antes de agarrar ou de cair na agua, e a devolve depois.
func _update_hands(delta: float) -> void:
	if state not in SHEATH_OK or state in NO_SWORD or state in [State.PICKUP, State.DEAD]:
		return
	if _needs_hands():
		var fresh := hands_free <= 0.0
		hands_free = SHEATH_KEEP
		if fresh:
			_set_throw_mode(throw_mode)
	elif hands_free > 0.0 and is_on_floor():
		hands_free -= delta
		if hands_free <= 0.0:
			_set_throw_mode(throw_mode)


func _needs_hands() -> bool:
	var fwd := forward()
	var p := global_position
	var going := move_input.length() > 0.3
	if state == State.JUMP_PREP or (state == State.AIR and state_time > 0.12):  # descer um degrau nao conta
		if not _foe_near():
			return true
		# no meio da luta, so se for mesmo agarrar uma parede
		var wall := _ray(p + Vector3(0, 1.5, 0), p + Vector3(0, 1.5, 0) + fwd * 1.3)
		if going and not wall.is_empty() and fwd.dot(-(wall["normal"] as Vector3)) > 0.7:
			return true
	if state == State.MOVE and going and loco_anim in ["Jog_Fwd", "Sprint"]:
		# correndo para um muro baixo: vai passar por cima
		var from := p + Vector3(0, 0.5, 0)
		var low := _ray(from, from + fwd * 2.4)
		if not low.is_empty() and fwd.dot(-(low["normal"] as Vector3)) > 0.8 and _ray(from + Vector3(0, 0.95, 0), from + Vector3(0, 0.95, 0) + fwd * 3.0).is_empty():
			return true
	if going or state == State.AIR:
		# agua funda logo a frente ou embaixo
		var ahead := p + fwd * (1.0 if going else 0.0)
		for d: float in [1.6, 2.6, 4.0]:
			var level := water_level(ahead - Vector3(0, d, 0))
			if is_nan(level):
				continue
			# nos mapas sem a funcao "water" o nivel existe tambem sobre o chao:
			# so conta se nao houver piso ate a fundura de nadar
			if water.is_valid() or (level < p.y and _ray(ahead + Vector3.UP * 0.5, Vector3(ahead.x, level - SWIM_OUT, ahead.z)).is_empty()):
				return true
	return false


func _foe_near() -> bool:
	for t in targets:
		if is_instance_valid(t) and not quarry(t) and (t as Node3D).global_position.distance_to(global_position) < FIGHT_NEAR:
			if not (t is Enemy) or (not t.is_dead() and t.is_fighting()):
				return true
	return false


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
	samurai.show_item(throw_mode and n > 0 and state != State.PICKUP and state not in NO_SWORD and hands_free <= 0.0 and not (state == State.THROW and throw_released) and state != State.DEAD)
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
