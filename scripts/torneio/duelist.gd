class_name Duelist
extends Enemy
## Competidor do torneio. Luta com as mesmas regras de todo inimigo (golpes,
## defesa, reacoes); aqui fica so o jeito de cada rival escolher o que fazer.
## Serve contra o samurai e contra outro competidor (modo espectador).

signal guard_held(e: Duelist)  # segurou um golpe

## Golpes que so existem na arena. "pause" = segura a pose (aviso) antes do corte.
const MOVES := {
	# espada
	"a_par": {"anim": "Sword_Regular_A", "speed": 0.85, "reach": 2.0, "damage": 11.0, "knock": false, "lunge": 0.7, "next": "a_par2"},
	"a_par2": {"anim": "Sword_Regular_B", "speed": 0.9, "reach": 2.0, "damage": 11.0, "knock": false, "lunge": 0.6, "next": ""},
	"a_toque": {"anim": "Sword_Regular_A", "speed": 1.1, "reach": 2.0, "range": 3.2, "damage": 10.0, "knock": false, "lunge": 1.5, "lunge_t": 0.22, "next": ""},
	"a_peso": {"anim": "Sword_Attack", "speed": 0.8, "reach": 2.3, "damage": 20.0, "knock": true, "lunge": 0.9, "pause": 0.42, "resume": 1.35, "next": ""},
	"a_malho": {"anim": "Sword_Heavy_Combo", "start": 2.0, "end": 3.2, "speed": 0.6, "reach": 2.3, "damage": 16.0, "knock": true, "lunge": 0.7, "next": ""},
	"a_resposta": {"anim": "Sword_Regular_B", "speed": 1.2, "reach": 2.1, "damage": 13.0, "knock": false, "lunge": 0.7, "next": ""},
	"a_ponta": {"anim": "Sword_Dash", "speed": 0.95, "reach": 2.0, "range": 4.2, "min": 1.9, "damage": 14.0, "knock": false, "lunge": 2.2, "lunge_t": 0.3, "end": 1.2, "next": ""},
	"a_flanco": {"anim": "Sword_Regular_B", "speed": 1.15, "reach": 2.0, "range": 2.8, "damage": 11.0, "knock": false, "lunge": 1.2, "lunge_t": 0.22, "next": ""},
	"a_atraso": {"anim": "Sword_Attack", "speed": 0.95, "reach": 2.2, "damage": 19.0, "knock": false, "lunge": 0.8, "pause": 0.5, "resume": 1.6, "next": ""},
	"a_seco": {"anim": "Sword_Regular_A", "speed": 1.15, "reach": 2.0, "damage": 10.0, "knock": false, "lunge": 0.7, "next": ""},
	"a_investida": {"anim": "Sword_Dash", "speed": 1.1, "reach": 2.0, "range": 5.0, "min": 2.2, "damage": 17.0, "knock": false, "lunge": 3.0, "lunge_t": 0.3, "end": 1.2, "pause": 0.4, "resume": 1.15, "next": ""},
	"a_afobado": {"anim": "Sword_Regular_Combo", "speed": 1.05, "reach": 2.0, "damage": 6.0, "knock": false, "lunge": 0.6, "multi": true, "next": ""},
	"a_ombro": {"anim": "Shield_OneShot", "speed": 0.95, "reach": 1.6, "range": 2.3, "damage": 9.0, "knock": false, "lunge": 1.1, "lunge_t": 0.1, "hit": [0.12, 0.4], "pause": 0.42, "resume": 1.1, "unblock": true, "armor": 1.6, "next": ""},
	"a_rede": {"anim": "M_Giro_Baixo", "start": 0.4, "end": 1.65, "speed": 1.0, "reach": 2.2, "damage": 15.0, "knock": true, "lunge": 0.2, "hit": [0.9, 1.08], "pause": 0.2, "resume": 1.1, "next": ""},
	"a_volta": {"anim": "Sword_Regular_C", "speed": 1.05, "reach": 2.1, "range": 2.6, "damage": 14.0, "knock": false, "lunge": 1.0, "next": ""},
	# arma pesada ou de haste, nas armas livres
	"f_lado": {"anim": "M_Lado", "start": 0.4, "end": 1.42, "speed": 1.0, "reach": 2.2, "range": 2.6, "damage": 13.0, "knock": false, "lunge": 0.8, "hit": [0.86, 1.04], "next": ""},
	"f_cima": {"anim": "M_Cima", "start": 0.3, "end": 1.6, "speed": 0.95, "reach": 2.2, "range": 2.5, "damage": 16.0, "knock": true, "lunge": 0.8, "hit": [0.79, 0.93], "pause": 0.36, "resume": 1.2, "next": ""},
	# maos vazias
	"m_jab": {"anim": "Punch_Jab", "end": 0.45, "speed": 0.85, "reach": 1.5, "range": 2.2, "damage": 7.0, "knock": false, "lunge": 0.9, "lunge_t": 0.12, "hit": [0.17, 0.28], "aim": 0.2, "limb": ["LeftHand"], "next": ""},
	"m_dois": {"anim": "Punch_Jab", "end": 0.45, "speed": 0.8, "reach": 1.5, "range": 2.2, "damage": 7.0, "knock": false, "lunge": 0.9, "lunge_t": 0.12, "hit": [0.17, 0.28], "aim": 0.2, "limb": ["LeftHand"], "next": "m_direto"},
	"m_direto": {"anim": "Punch_Cross", "end": 0.55, "speed": 0.95, "reach": 1.5, "damage": 10.0, "knock": false, "lunge": 0.7, "lunge_t": 0.14, "hit": [0.21, 0.33], "aim": -0.3, "limb": ["RightHand"], "next": "", "quiet": true},
	"m_gancho": {"anim": "Melee_Hook", "speed": 0.75, "reach": 1.7, "range": 2.2, "damage": 15.0, "knock": false, "lunge": 0.7, "lunge_t": 0.15, "hit": [0.24, 0.36], "limb": ["RightHand"], "next": ""},
	"m_malho": {"anim": "Melee_Hook", "speed": 0.6, "reach": 1.75, "range": 2.3, "damage": 24.0, "knock": true, "lunge": 0.9, "lunge_t": 0.16, "hit": [0.24, 0.38], "limb": ["RightHand"], "pause": 0.42, "resume": 1.4, "armor": 1.6, "next": ""},
	"m_atraso": {"anim": "Punch_Cross", "end": 0.7, "speed": 0.9, "reach": 1.6, "range": 2.3, "damage": 14.0, "knock": false, "lunge": 0.8, "lunge_t": 0.14, "hit": [0.21, 0.34], "aim": -0.3, "limb": ["RightHand"], "pause": 0.45, "resume": 1.5, "next": ""},
	"m_chute": {"anim": "Chute_Frente", "speed": 0.8, "reach": 1.75, "range": 2.8, "min": 1.1, "damage": 13.0, "knock": false, "lunge": 1.0, "lunge_t": 0.16, "hit": [0.18, 0.36], "limb": ["RightFoot"], "next": ""},
	"m_entrada": {"anim": "Chute_Frente", "speed": 0.9, "reach": 1.75, "range": 4.0, "min": 1.8, "damage": 14.0, "knock": false, "lunge": 2.2, "lunge_t": 0.17, "hit": [0.18, 0.36], "limb": ["RightFoot"], "next": ""},
	"m_joelho": {"anim": "Joelhada", "speed": 0.9, "reach": 1.4, "range": 1.8, "damage": 14.0, "knock": false, "lunge": 0.7, "lunge_t": 0.14, "hit": [0.15, 0.34], "limb": ["RightLowerLeg"], "next": ""},
	"m_chapa": {"anim": "Chapa", "start": 0.8, "end": 2.75, "speed": 1.25, "reach": 1.7, "range": 3.2, "min": 1.4, "damage": 22.0, "knock": true, "lunge": 1.2, "lunge_t": 0.4, "hit": [2.16, 2.38], "aim": -0.68, "limb": ["LeftFoot"], "armor": 1.6, "next": ""},
	"m_afobado": {"anim": "Socos", "start": 0.55, "end": 3.85, "speed": 1.2, "reach": 1.5, "range": 2.2, "damage": 4.5, "knock": false, "lunge": 0.6, "lunge_t": 0.15, "multi": true,
		"hits": [[0.78, 0.9], [1.14, 1.3], [1.88, 2.0], [2.25, 2.42], [2.86, 3.02], [3.54, 3.7]], "limb": ["LeftHand", "RightHand", "LeftHand", "RightHand", "LeftHand", "RightHand"], "follow": 1.4, "steer": 1.5, "next": ""},
	"m_meialua": {"anim": "Meia_Lua", "speed": 0.75, "reach": 1.75, "range": 2.7, "damage": 11.0, "knock": false, "lunge": 1.0, "lunge_t": 0.16, "hit": [0.2, 0.44], "limb": ["RightFoot"], "next": ""},
	"m_giro": {"anim": "Chapa_D", "start": 1.2, "end": 2.65, "speed": 1.15, "reach": 1.75, "range": 2.6, "min": 1.0, "damage": 15.0, "knock": false, "lunge": 0.9, "lunge_t": 0.3, "hit": [2.12, 2.4], "aim": 0.68, "limb": ["RightFoot"], "next": ""},
	"m_ombro": {"anim": "Shield_OneShot", "speed": 0.95, "reach": 1.55, "range": 2.4, "damage": 9.0, "knock": false, "lunge": 1.1, "lunge_t": 0.1, "hit": [0.12, 0.4], "limb": ["LeftHand"], "pause": 0.42, "resume": 1.1, "unblock": true, "armor": 1.6, "next": ""},
	"m_alto": {"anim": "Gancho_Alto", "speed": 0.9, "reach": 1.5, "range": 2.0, "damage": 17.0, "knock": true, "lunge": 0.8, "lunge_t": 0.12, "hit": [0.17, 0.34], "limb": ["RightHand"], "next": ""},
	"m_faca": {"anim": "Mao_Faca", "speed": 1.0, "reach": 1.5, "range": 2.4, "damage": 7.0, "knock": false, "lunge": 1.1, "lunge_t": 0.1, "hit": [0.12, 0.28], "limb": ["RightHand"], "next": "m_palma"},
	"m_palma": {"anim": "Palma", "speed": 1.0, "reach": 1.5, "damage": 8.0, "knock": false, "lunge": 0.6, "lunge_t": 0.08, "hit": [0.1, 0.24], "limb": ["LeftHand"], "next": "", "quiet": true},
	"m_voadora": {"anim": "Voadora", "speed": 0.95, "reach": 1.6, "range": 4.2, "min": 2.0, "damage": 16.0, "knock": true, "lunge": 0.0, "glide": 4.6, "hit": [0.08, 0.48], "limb": ["RightFoot"], "pause": 0.4, "resume": 1.0, "leap": 3.0, "next": ""},
	"m_volta": {"anim": "Gancho_E", "speed": 0.8, "reach": 1.6, "range": 2.1, "damage": 13.0, "knock": false, "lunge": 0.6, "lunge_t": 0.15, "hit": [0.24, 0.36], "limb": ["LeftHand"], "next": ""},
}
## Repertorio de cada plano: espada, maos vazias (cada um com a sua escola) e, se
## houver, arma pesada nas armas livres. "marca" = golpe proprio, com hora certa.
const KITS := {
	"aprendiz": {"espada": ["a_par"], "maos": ["m_dois", "m_chute"], "marca": ["a_afobado", "m_afobado"], "guarda": "Guarda"},
	"mensageira": {"espada": ["a_toque"], "maos": ["m_meialua", "m_giro"], "marca": ["a_toque", "furacao"], "guarda": "Ginga", "passo": "Jog_Fwd"},
	"ferreiro": {"espada": ["a_peso", "a_malho"], "maos": ["m_malho", "m_gancho"], "marca": ["a_ombro", "m_ombro"], "guarda": "Guarda", "livre": ["f_cima", "f_lado"]},
	"guarda": {"espada": ["a_seco", "a_resposta"], "maos": ["m_jab", "m_dois"], "marca": ["a_resposta", "m_alto"], "guarda": "Guarda_Boxe"},
	"pescador": {"espada": ["a_ponta", "a_toque"], "maos": ["m_entrada", "m_chute"], "marca": ["a_rede", "rasteira"], "guarda": "Guarda", "livre": ["a_ponta", "f_lado"]},
	"cacadora": {"espada": ["a_flanco", "a_seco", "a_toque"], "maos": ["m_faca", "m_chute", "m_joelho"], "marca": ["a_volta", "m_voadora"], "guarda": "Guarda_Ninja", "passo": "Jog_Fwd"},
	"veterano": {"espada": ["a_seco", "a_par", "a_peso"], "maos": ["m_dois", "m_volta", "m_gancho"], "marca": ["a_atraso", "m_atraso"], "guarda": "Guarda_Boxe", "livre": ["f_lado", "f_cima"]},
	"campea": {"espada": ["a_investida", "a_seco", "a_par", "a_resposta"], "maos": ["m_voadora", "m_dois", "m_gancho", "m_meialua"], "marca": ["a_investida", "m_alto"], "guarda": "Guarda_Boxe", "passo": "Jog_Fwd"},
}
const REACT := 0.15  # s entre ver o golpe comecar e responder (tempo de gente)

enum Way { NEAR, SIDE, BACK, WAIT }

var who := "bento"
var mode := "kenjutsu"
var plan := "aprendiz"
var arm_id := ""
var slow_mind := 1.0  # > 1: decide menos vezes por segundo (dois NPCs)
var center := Vector3.ZERO  # meio do circulo de luta
var ring := 7.6
var armed := true
var way := Way.NEAR
var way_t := 0.0
var side := 1.0
var skew := 0.0  # o corpo acompanha o passo de lado
var open_t := 0.0  # guarda aberta: nao defende nem desvia
var react_t := -1.0
var think_t := 0.0
var want := ""  # golpe decidido, a espera da distancia
var seen: Array[String] = []  # ultimos golpes que o outro ja executou
var seen_serial := -1
var last_seen := 9.0  # s desde o ultimo golpe do outro
var gap := 1.2  # espera entre os golpes
var changed := false  # veterano: ja mudou o ritmo
var beat := 0
var mark := ""  # golpe proprio deste rival
var sprung := false
var guards_seen := 0.0  # s que o outro passou defendendo
var missed := false
var wear := 0.0
var attack_serial := 0
var foe_dodge := false
var body_look := ""  # aparencia (Look); vazio = o corpo de base


static func make(id: String, for_mode: String, phase: int) -> Duelist:
	var r: Dictionary = Rivals.ALL[id]
	var t := Tourney.rules
	var d := Duelist.new()
	d.who = id
	d.mode = for_mode
	d.plan = r["plan"]
	d.style = "torneio_" + id
	d.armed = for_mode == "kenjutsu" or (for_mode == "livre" and r["arm"] != "")
	d.arm_id = "" if not d.armed else ("katana_treino" if for_mode == "kenjutsu" else String(r["arm"]))
	var kit: Dictionary = KITS[d.plan]
	var arm: Dictionary = Arms.ITEMS.get(d.arm_id, {})
	var list: Array = kit["maos"] if not d.armed else (kit.get("livre", kit["espada"]) if for_mode == "livre" else kit["espada"])
	d.mark = kit["marca"][0 if d.armed else 1]
	var book: Dictionary = Enemy.ATTACKS.duplicate()
	for m: String in MOVES:
		var a: Dictionary = MOVES[m].duplicate()
		if d.armed and for_mode == "livre" and not a.has("limb"):  # alcance, peso e velocidade da arma de verdade
			a["reach"] = float(a["reach"]) + float(arm["reach"]) - 0.715
			a["damage"] = float(a["damage"]) * lerpf(1.0, float(arm["power"]), 0.75)
			a["speed"] = float(a["speed"]) * float(arm["pace"])
			if a.has("range"):
				a["range"] = float(a["range"]) + float(arm["reach"]) - 0.715
		book[m] = a
	d.moves = book
	var size: float = r.get("size", 1.0)
	d.made = {"name": r["name"], "body": r["body"], "hp": t.free_foe_hp * float(r["life"]) if for_mode == "livre" else t.foe_hp, "speed": r["speed"], "block": r["block"], "dodge": r["dodge"],
		"attacks": list, "cooldown": 1.3, "scale": 1.0, "weapon": 1.0, "gait": kit.get("passo", "Walk"), "gait_speed": clampf(float(r["speed"]) * (0.62 if kit.get("passo", "Walk") == "Walk" else 0.36), 0.8, 1.7), "armor": r.get("armor", 0.0),
		"weapon_path": "", "near": float(r["near"]) - (0.0 if d.armed else 0.15), "lib": "res://assets/animations/arena_%s.res" % r["body"], "hidden": true, "down_power": 2.4}
	d.made["size"] = size
	if d.armed:
		d.made["arm"] = d.arm_id
	else:
		d.made["fighter"] = true
		d.made["idle"] = kit["guarda"]
		d.made["rest"] = "Idle"
		d.made["block_anim"] = "Guarda_Boxe"
	if for_mode == "livre" and kit.has("livre"):
		d.made["idle"] = "M_Parado"  # arma comprida ou pesada: as duas maos
	d.soft = t.foe_damage * t.phase_soft[clampi(phase, 0, 2)]
	return d


func _ready() -> void:
	super()
	samurai.scale = Vector3.ONE * float(made["size"])
	sparring = true
	yield_at = 0.0
	keep_fighting = true
	idle_anim = data.get("idle", "Sword_Idle")
	var m := mark
	while m != "":  # mede o golpe proprio agora, nao no meio da luta
		if not moves[m].has("hit") and not moves[m].has("hits"):
			samurai.blade_windows(moves[m]["anim"])
		m = moves[m]["next"]
	samurai.play(idle_anim, 0.0)
	bar.visible = false
	side = 1.0 if randf() < 0.5 else -1.0
	if limb_trail:
		limb_trail.color_base = Color(0.5, 0.42, 0.34)
		limb_trail.color_tip = Color(0.95, 0.88, 0.76)
	if armed and mode != "kenjutsu":
		var r: float = float(Arms.ITEMS[arm_id]["reach"]) - 0.715
		data["near"] = float(data["near"]) + r * 0.6


## A vida aparece no placar, nao em cima da cabeca.
func _update_bar() -> void:
	bar.visible = false


func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE:
		player = null


# ------------------------------------------------------------------ o outro lutador

func near_point(_from: Vector3) -> Vector3:
	return global_position


func _rival() -> Duelist:
	return player as Duelist


func _foe_attacks() -> bool:
	return player.state == (State.ATTACK if player is Duelist else Player.State.ATTACK)


func _foe_down() -> bool:
	return player.state in ([State.DOWN, State.GETUP] if player is Duelist else [Player.State.DOWN])


func _foe_dodges() -> bool:
	return player.state == (State.DODGE if player is Duelist else Player.State.DODGE)


func _foe_open() -> bool:
	return player.state in ([State.RECOVER, State.STAGGER, State.HIT] if player is Duelist else [Player.State.RECOVER, Player.State.HURT, Player.State.LAND])


func _foe_guards() -> bool:
	return player.state == (State.BLOCK if player is Duelist else Player.State.BLOCK)


func is_invulnerable() -> bool:
	return state in [State.DOWN, State.GETUP, State.DEAD] or drill == "fim" or (state == State.DODGE and state_time < 0.5)


## Golpe de outro competidor.
func take_hit(attacker: Node3D, damage: float, knock: bool, _unblockable := false) -> String:
	if is_invulnerable():
		return "dodged"
	var dir := global_position - attacker.global_position
	var p := damage / DAMAGE_PER_POWER
	if hit(dir, maxf(p, 2.4) if knock and not blocking_from(dir) and damage > 20.0 else p):
		return "hit"
	return "blocked"


func hit(from_dir: Vector3, power: float) -> bool:
	var was := hp
	var ok := super(from_dir, power)
	if not ok and state == State.BLOCK:
		guard_held.emit(self)
		if wear > 0.0:  # desempate longo: a guarda ja nao segura tudo
			_damage(power * DAMAGE_PER_POWER * wear)
		_after_block()
	elif was > hp:
		want = ""
		way_t = 0.0
		if state == State.ATTACK:
			missed = false
	return ok


# ------------------------------------------------------------------ reacao

func _physics_process(delta: float) -> void:
	open_t -= delta
	last_seen += delta
	guards_seen = guards_seen + delta if is_instance_valid(player) and _foe_guards() else maxf(guards_seen - delta * 0.12, 0.0)
	super(delta)
	var off := global_position - center  # a corda segura quem e empurrado
	off.y = 0.0
	if off.length() > ring + 0.5:
		off = off.normalized() * (ring + 0.5)
		global_position = Vector3(center.x + off.x, global_position.y, center.z + off.z)
	if state == State.CHASE and way != Way.NEAR:
		skew = lerpf(skew, {Way.SIDE: -0.75 * side, Way.BACK: -0.35}.get(way, 0.0), clampf(delta * 6.0, 0.0, 1.0))
	else:
		skew = lerpf(skew, 0.0, clampf(delta * 9.0, 0.0, 1.0))
	if absf(skew) > 0.01:
		samurai.rotation.y = facing + skew


## Ve o golpe comecar, demora um instante de gente e so entao responde. Nunca
## olha botao: so golpe que ja saiu.
func _react_to_player() -> void:
	if drill != "" or not _player_alive():
		return
	if player.attack_serial != seen_serial and _foe_attacks():
		if seen_serial >= 0:
			_note_attack(String(player.attack_id))
		seen_serial = player.attack_serial
		last_seen = 0.0
		react_t = REACT * randf_range(0.8, 1.25)
	if react_t > 0.0:
		react_t -= get_physics_process_delta_time()
		if react_t <= 0.0:
			_respond()


## light/heavy/dash/... : a especie do golpe, para reconhecer repeticao.
static func kind_of(id: String) -> String:
	if id.begins_with("light") or id in ["rua_1", "rua_2", "rua_3", "boxe_1", "boxe_2", "boxe_3", "nin_1", "nin_2", "nin_3", "cap_1", "mac_1", "mac_2"] or id in ["m_jab", "m_dois", "m_direto", "m_faca", "m_palma", "a_seco", "a_par", "a_par2"]:
		return "leve"
	if id in ["dash", "rua_corrida", "boxe_corrida", "nin_voadora", "cap_furacao", "mac_salto", "a_investida", "a_ponta", "m_entrada", "m_voadora", "furacao", "a_toque"]:
		return "investida"
	return "forte"


func _note_attack(id: String) -> void:
	seen.append(kind_of(id))
	if seen.size() > 6:
		seen.pop_front()


## Quantas vezes seguidas o outro ja repetiu a mesma especie de golpe.
func repeats() -> int:
	var n := 0
	for i in range(seen.size() - 1, -1, -1):
		if seen[i] != seen.back():
			break
		n += 1
	return n


func _respond() -> void:
	if state not in [State.IDLE, State.CHASE, State.RECOVER] or open_t > 0.0:
		return
	var to := _to_player()
	if to.length() > 3.0 or forward().dot(to.normalized()) < 0.4:
		return
	var g := block_chance
	var d := dodge_chance
	match plan:
		"guarda":
			g += 0.14 * maxf(repeats() - 1, 0)  # sequencia repetida: segura e pune
			if last_seen > 0.9:
				g *= 0.35
		"campea":
			if repeats() >= 3:  # ja viu isto: muda a resposta
				g += 0.3 if seen.back() == "leve" else 0.0
				d += 0.35 if seen.back() != "leve" else 0.0
		"veterano":
			if changed:
				g -= 0.12
	if limb_trail:
		g *= 0.85
	var r := randf()
	if r < g:
		_block()
	elif r < g + d:
		_slip(to)


func _block() -> void:
	held_hit = false
	_set_state(State.BLOCK)
	samurai.play("Sword_Block" if armed else "Guarda_Boxe", 0.08, 1.6)
	samurai.anim.seek(0.1, true)


func _slip(to: Vector3) -> void:
	ducking = false
	_set_state(State.DODGE)
	var s := Vector3(-to.z, 0, to.x).normalized() * (1.0 if randf() < 0.5 else -1.0)
	var away := (s - to.normalized() * 0.5).normalized()
	if (global_position + away * 2.4 - center).length() > ring:
		away = (away.lerp((center - global_position).normalized(), 0.7)).normalized()
	facing = atan2(away.x, away.z)
	samurai.play("Roll", 0.06, 1.4)
	samurai.anim.seek(0.08, true)


func _after_block() -> void:
	match plan:
		"guarda":
			if repeats() >= 2:
				want = mark
				cooldown = 0.0
				state_time = maxf(state_time, 0.72)  # solta a guarda e responde
		"campea", "veterano":
			if repeats() >= 3:
				want = "a_resposta" if armed else "m_gancho"
				cooldown = minf(cooldown, 0.15)


# ------------------------------------------------------------------ cabeca

func _think(to: Vector3, dist: float, delta: float) -> void:
	if drill != "" or not _player_alive():
		super(to, dist, delta)
		return
	if _foe_down():
		_give_room(to, dist, delta)
		return
	_face(to, delta, 6.0)
	way_t -= delta
	think_t -= delta
	_shift_gear()
	if think_t <= 0.0:
		think_t = 0.1 * slow_mind
		if way_t <= 0.0:
			_choose_way(dist)
		if cooldown <= 0.0 and open_t <= 0.0 and want == "":
			want = _choose_attack(dist)
	if want != "" and cooldown <= 0.0:
		var a: Dictionary = moves[want]
		var far: float = float(a.get("range", a["reach"]))
		if dist <= far and dist >= float(a.get("min", 0.0)):
			var w := want
			want = ""
			missed = true
			attack_serial += 1
			_start_attack(w)
			return
		if dist < float(a.get("min", 0.0)):
			want = ""  # perto demais para este: escolhe outro
	_move(to, dist, delta)


## O outro esta no chao: da espaco e espera em guarda.
func _give_room(to: Vector3, dist: float, delta: float) -> void:
	want = ""
	cooldown = maxf(cooldown, 0.7)
	_face(to, delta, 4.0)
	if dist < 2.6:
		way = Way.BACK
		_step(-to.normalized(), 1.0, delta)
	else:
		_halt(delta)


func _shift_gear() -> void:
	if plan in ["veterano", "aprendiz"] and not changed and hp < max_hp * (0.5 if plan == "veterano" else 0.4):
		changed = true
		want = ""
		cooldown = maxf(cooldown, 0.8)


func _choose_way(dist: float) -> void:
	var near: float = data["near"]
	way = Way.NEAR
	way_t = randf_range(0.4, 0.9)
	match plan:
		"mensageira":
			if cooldown > 0.3 and dist < 3.4:
				way = Way.SIDE
				way_t = randf_range(0.7, 1.3)
				if randf() < 0.3:
					side = -side
		"cacadora":
			if randf() < 0.72 and dist < 3.6:
				way = Way.SIDE
				way_t = randf_range(0.5, 1.1)
				if randf() < 0.35:
					side = -side
		"pescador":
			if dist < near - 0.3 and cooldown > 0.0:
				way = Way.BACK
				way_t = randf_range(0.5, 0.9)
			elif dist < near + 0.7:
				way = Way.SIDE if randf() < 0.4 else Way.WAIT
		"guarda":
			if dist < near + 0.7:
				way = Way.WAIT
		"veterano":
			if dist < near + 0.6:
				way = Way.WAIT if randf() < 0.6 else Way.SIDE
		"campea":
			if dist < near + 1.2 and randf() < 0.45:
				way = Way.SIDE


func _choose_attack(dist: float) -> String:
	var list: Array = data["attacks"]
	match plan:
		"mensageira":
			beat += 1
			if not armed:  # capoeira: meia-lua, giro e, de longe, o furacao
				return mark if beat % 3 == 0 and dist > 1.8 else list[beat % 2]
			return list[0]
		"aprendiz":
			beat += 1
			if changed and beat % 2 == 1:
				return mark  # apertado, larga uma sequencia sem folego
		"ferreiro":
			beat += 1
			if (guards_seen > 0.4 or beat % 5 == 0) and dist < 2.3:
				guards_seen = 0.0
				return mark  # trombada: a defesa nao segura, so a esquiva
		"pescador":
			beat += 1
			if (dist < (1.75 if armed else 1.95) and last_attack != mark and randf() < 0.6) or (beat % 5 == 0 and dist < 2.4):
				return mark  # perto demais: varre o chao para abrir espaco
			return list[0] if dist > 2.0 else list[1]
		"cacadora":
			if foe_dodge:
				foe_dodge = false
				return mark if dist > 2.0 or armed else "m_chute"
			beat += 1
			if not armed and dist > 2.1:
				return mark  # de longe, voadora
			if armed and beat % 4 == 0:
				return mark
		"guarda":
			if _foe_guards() and randf() < 0.5:
				return ""  # espera ele abrir
			return list[0] if armed else list[randi() % list.size()]
		"veterano":
			if changed:
				beat += 1
				return mark if beat % 2 == 0 else ("a_seco" if armed else "m_jab")
			return list[randi() % list.size()]
		"campea":
			if dist > (2.4 if armed else 2.1):
				return list[0]
			if repeats() >= 3 and seen.back() == "forte":
				return "a_seco" if armed else "m_dois"  # corta a preparacao do golpe pesado
			if guards_seen > 0.9 or (last_seen < 0.6 and missed == false and randf() < 0.25):
				guards_seen = 0.0
				return mark if not armed else "a_resposta"
			var pick: String = list[1 + randi() % (list.size() - 1)]
			return pick if pick != last_attack or randf() < 0.3 else list[1]
	return list[randi() % list.size()]


## Depois de cada golpe: quanto espera e o que faz em seguida.
func _set_state(s: State) -> void:
	var from := state
	var landed := last_hit_result in ["hit", "down"]
	super(s)
	if from == State.ATTACK and s == State.RECOVER:
		_after_attack(landed)


func _after_attack(landed: bool) -> void:
	missed = not landed and last_hit_result != "blocked"
	match plan:
		"aprendiz":
			gap = 1.7 if attack_id != mark else 2.4
			open_t = 1.25 if attack_id != mark else 2.0  # demora a refazer a guarda
		"mensageira":
			gap = 1.5
			way = Way.BACK
			way_t = 0.95
			if (global_position - center).length() > ring - 1.8:  # sem saida
				open_t = 1.0
		"ferreiro":
			gap = 1.6
			open_t = 0.9
		"guarda":
			gap = 1.5
		"pescador":
			gap = 1.2
			way = Way.BACK
			way_t = 0.7
			open_t = 0.45
		"cacadora":
			gap = 1.0
			way = Way.SIDE
			way_t = 0.6
			if not armed and randf() < 0.4:  # toma distancia para saltar
				way = Way.BACK
				way_t = 1.0
		"veterano":
			gap = 1.35 if not changed else (0.7 if beat % 2 == 1 else 1.6)
		"campea":
			gap = 1.0
			if randf() < 0.3:  # recua para investir
				way = Way.BACK
				way_t = 0.9
			if missed and attack_id in ["a_investida", "m_voadora"]:
				open_t = 1.15  # errou a investida: a guarda abre
				gap = 1.5
	# o cooldown e escrito logo depois, no fim do golpe (Enemy): usa o deste
	data["cooldown"] = gap * float(Rivals.ALL[who]["pace"]) * (1.15 if limb_trail else 1.0)


func _move(to: Vector3, dist: float, delta: float) -> void:
	var near: float = data["near"]
	var dir := to.normalized() if dist > 0.01 else forward()
	var spd: float = data["speed"]
	if plan == "cacadora":
		if _foe_dodges():
			foe_dodge = true  # esquivou sem golpe nenhum vindo: ela entra
			cooldown = minf(cooldown, 0.25)
	if want != "":  # vai buscar a distancia do golpe
		var a: Dictionary = moves[want]
		var lo: float = a.get("min", 0.0)
		var hi: float = float(a.get("range", a["reach"])) * 0.92
		if dist > hi:
			way = Way.NEAR
		elif dist < lo:
			way = Way.BACK
		if dist > hi or dist < lo:
			_step(dir if dist > hi else -dir, spd, delta)
			return
	if open_t > 0.35 and plan not in ["mensageira", "pescador"]:
		_halt(delta)
		return
	match way:
		Way.NEAR:
			if dist > near + (0.0 if state == State.CHASE else 0.45):
				_step(dir, spd, delta)
			else:
				_halt(delta)
		Way.SIDE:
			var pull := clampf((dist - near - 0.5) * 0.6, -0.7, 0.7)
			var s := Vector3(dir.z, 0, -dir.x) * side
			if (global_position + s * 1.2 - center).length() > ring - 0.4:
				side = -side
				s = -s
			_step((s + dir * pull).normalized(), spd * 0.72, delta)
		Way.BACK:
			if plan == "mensageira" and _cut_off(dir):
				open_t = maxf(open_t, 0.7)  # a saida esta fechada: hesita
				way = Way.WAIT
				way_t = 0.7
			_step(-dir, spd * 0.85, delta)
		_:
			if dist > near + 0.9:
				way = Way.NEAR
			_halt(delta)


## A corda esta logo atras, ou o outro chegou antes.
func _cut_off(dir: Vector3) -> bool:
	return (global_position - dir * 1.3 - center).length() > ring - 0.2


func _halt(delta: float) -> void:
	_brake(delta)
	if state != State.IDLE:
		_set_state(State.IDLE)
		samurai.play(idle_anim, 0.25)


func _step(dir: Vector3, spd: float, delta: float) -> void:
	var p := global_position + dir * 0.5 - center
	p.y = 0.0
	if p.length() > ring - 0.3 and p.dot(dir) > 0.0:  # nao sai do circulo
		dir = (dir - p.normalized() * dir.dot(p.normalized())).normalized() if absf(dir.dot(p.normalized())) < 0.95 else Vector3.ZERO
	_walk(dir, spd, delta)
	if state != State.CHASE:
		_set_state(State.CHASE)
		samurai.play(data["gait"], 0.2, float(data["gait_speed"]) * (-0.8 if way == Way.BACK else 0.9))


## As respostas automaticas do Enemy (feitas para o Conselheiro) viram golpes do
## proprio rival: ninguem luta com a mao dos outros.
func _start_attack(id: String) -> void:
	sprung = false
	if not armed and id in ["dois_socos", "chapa_curta", "gancho"] or (id == "rasteira_giro" and not (state == State.ATTACK and attack_id == "rasteira")):
		id = mark if plan in ["guarda", "campea"] else String(data["attacks"][randi() % data["attacks"].size()])
	super(id)


func _start_duck() -> void:
	evade_cd = 4.0
	combo_hits = 0
	_slip(_to_player())


## Voadora: depois do aviso, sai do chao.
func _attack_step(to: Vector3, dist: float, delta: float) -> void:
	var a: Dictionary = moves[attack_id]
	super(to, dist, delta)
	if a.has("leap") and pause_done and pause_left <= 0.0 and not sprung and state == State.ATTACK:
		sprung = true
		velocity.y = float(a["leap"])


# ------------------------------------------------------------------ fora da luta

## Fica em guarda, parado, ate a luta ser liberada.
func hold(on: bool) -> void:
	set_drill("fim" if on else "")
	if not on:
		sparring = true
		dodge_chance = data["dodge"]
		cooldown = 1.1


func set_drill(kind: String) -> void:
	super(kind)
	if kind == "fim" and state == State.IDLE:
		samurai.play(rest_anim, 0.3)


func salute() -> void:
	set_drill("fim")
	samurai.play("Saudacao", 0.2)


## Acabou: cai, levanta e fica em pe.
func fall() -> void:
	drill = "fim"
	sparring = false
	_set_state(State.DOWN)
	samurai.play("Hit_Knockback", 0.06, 1.0)
	push = -forward() * 3.0


## Vida e postura novas, no lugar marcado.
func reset_to(p: Vector3, yaw: float) -> void:
	global_position = p
	facing = yaw
	velocity = Vector3.ZERO
	push = Vector3.ZERO
	hp = max_hp
	guard = 0.0
	wear = 0.0
	want = ""
	open_t = 0.0
	seen.clear()
	changed = false
	beat = 0
	guards_seen = 0.0
	_set_state(State.IDLE)
	samurai.rotation = Vector3(0, yaw, 0)
	samurai.play(idle_anim, 0.0)
