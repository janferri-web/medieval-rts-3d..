class_name Goro
extends Enemy
## Goro, o Barqueiro da Bruma: primeiro duelista. Luta como quem rema, com o corpo
## inteiro atras do Leme-Mudo: golpes largos, um passo que desliza de lado em volta
## do adversario e quatro tecnicas de agua. Cada uma avisa antes e tem saida.

signal sounded(id: String, at: Vector3, db: float, pitch: float)
signal art_used(id: String)

const BODY := "procurado_bras"
const BONES := "torneio_raul"
const MOVES_LIB := "res://assets/animations/machado.res"
const STYLE := {"name": "Goro, o Barqueiro da Bruma", "body": BODY, "bones": BONES, "lib": MOVES_LIB, "arm": "leme_mudo", "weapon_path": "",
	"hp": 330.0, "speed": 1.9, "block": 0.22, "dodge": 0.3, "attacks": ["remada", "contra", "ancora", "roda", "travessia", "cheia"],
	"cooldown": 1.35, "scale": 1.05, "weapon": 1.0, "gait": "M_Andar", "gait_speed": 1.0, "armor": 1.2, "down_power": 3.0, "near": 2.0,
	"idle": "M_Parado", "block_anim": "M_Defesa", "boss": true, "enrage": true, "dry": true, "duelist": true, "hidden": true}
## As animacoes sao as do machado de duas maos do jogo, no ritmo de uma arma pesada
## demais (_beat): ergue devagar, desce com tudo e demora a recolher. Da para ver o
## golpe vindo e punir depois, mas o que acerta tira muito mais vida.
const BLOWS := {
	# a remada vai e a contra-remada volta: quem recua cedo demais leva a segunda
	"remada": {"anim": "M_Lado", "hit": [0.87, 1.02], "start": 0.3, "end": 1.75, "speed": 1.0, "reach": 2.35, "range": 2.7, "damage": 23.0, "knock": false, "lunge": 1.0, "lunge_t": 0.3, "next": "volta", "always": true},
	"volta": {"anim": "M_Reves", "hit": [0.94, 1.08], "start": 0.5, "end": 1.8, "speed": 1.0, "reach": 2.35, "damage": 23.0, "knock": false, "lunge": 0.8, "next": "", "quiet": true},
	"contra": {"anim": "M_Reves", "hit": [0.94, 1.08], "start": 0.35, "end": 1.8, "speed": 1.0, "reach": 2.35, "range": 2.6, "damage": 25.0, "knock": false, "lunge": 0.9, "next": ""},
	# para no alto e desce de uma vez; onde bate, a agua espirra em volta
	"ancora": {"anim": "M_Cima", "hit": [0.79, 0.92], "start": 0.1, "end": 1.75, "speed": 1.0, "reach": 2.4, "damage": 40.0, "knock": true, "lunge": 0.9, "pause": 0.3, "resume": 1.2, "shock": 2.0, "shock_damage": 14.0, "armor": 2.0, "next": ""},
	"roda": {"anim": "M_Giro_Baixo", "hit": [0.9, 1.06], "start": 0.25, "end": 1.85, "speed": 1.0, "reach": 2.3, "damage": 29.0, "knock": true, "lunge": 0.7, "next": ""},
	"travessia": {"anim": "M_Salto", "lift": 0.95, "start": 0.75, "end": 2.9, "speed": 1.0, "reach": 2.3, "range": 5.4, "min": 3.0, "damage": 34.0, "knock": true, "lunge": 2.9, "lunge_t": 0.55, "shock": 1.9, "shock_damage": 14.0, "armor": 2.0, "next": ""},
	# tres cortes que se emendam e acabam cravando o leme no chao
	"cheia": {"anim": "M_Combo_B", "hits": [[0.94, 1.12], [1.6, 1.74], [2.6, 2.72]], "start": 0.3, "end": 3.75, "speed": 1.0, "reach": 2.35, "range": 2.6, "damage": 20.0, "knock": false, "multi": true, "lunge": 0.9, "shock": 2.0, "shock_damage": 14.0, "armor": 1.6, "next": ""},
}
const LIFT := 0.7  # velocidade ao erguer a arma
const CUT := 1.1  # no corte
const HAUL := 0.6  # ao recolher

## Tecnicas: duracao do gesto, quando a agua sai, espera ate usar de novo e distancia.
const ARTS := {
	"bruma": {"len": 1.5, "at": 0.9, "cd": 30.0, "min": 0.0, "max": 20.0, "below": 0.8},
	"reflexo": {"len": 1.2, "at": 0.65, "cd": 13.0, "min": 0.0, "max": 9.0, "below": 1.0},
	"enguia": {"len": 1.25, "at": 0.75, "cd": 9.0, "min": 3.0, "max": 10.0, "below": 1.0},
	"sino": {"len": 1.2, "at": 0.6, "cd": 15.0, "min": 2.2, "max": 9.0, "below": 0.65},
}
const REST := 4.5  # s entre uma tecnica e outra (3 na furia)

var beat := LIFT
var ready_in := {"bruma": 0.0, "reflexo": 3.0, "enguia": 1.5, "sino": 2.0}
var rest_left := 3.0
var art := ""
var art_done := false
var mist: WaterArts.Mist
var veil := 0.0  # 1 = sumido na bruma, so a lanterna aparece
var strikes := 0  # golpes dados de dentro da bruma
var glide_way := 1.0
var works: Array[Node] = []  # o que ele soltou e ainda esta no ar
var puddle_t := 0.0
var shown: Array[GeometryInstance3D] = []


func _init() -> void:
	moves = ATTACKS.duplicate()
	moves.merge(BLOWS)


func _ready() -> void:
	super()
	Villager.dress(samurai, "goro")
	GoroLook.wear(samurai)
	for g: GeometryInstance3D in samurai.find_children("*", "GeometryInstance3D", true, false):
		g.layers |= 2
		if g.name != "Chama":
			shown.append(g)
	slammed.connect(func(at: Vector3): WaterArts.splash(get_parent(), at + Vector3.UP * 0.1, 1.7))


func _exit_tree() -> void:
	super()
	for w in works:
		if is_instance_valid(w):
			w.queue_free()
	works.clear()


func _physics_process(delta: float) -> void:
	for k: String in ready_in:
		ready_in[k] -= delta
	rest_left -= delta
	super(delta)
	_veil_step(delta)
	_wet_steps(delta)


# ------------------------------------------------------------------ o peso da arma

func _attack_step(to: Vector3, dist: float, delta: float) -> void:
	if pause_left <= 0.0 and not windows.is_empty():
		var t := samurai.anim.current_animation_position
		var k := HAUL
		for w: Array in windows:
			if t < w[1] + 0.03:
				k = CUT if t > w[0] - 0.12 else float(moves[attack_id].get("lift", LIFT))  # no ar nao da para ir devagar
				break
		beat = move_toward(beat, k * (1.12 if enrage else 1.0), delta * (7.0 if k == CUT else 3.5))
		samurai.anim.speed_scale = beat * (float(moves[attack_id].get("resume", 1.0)) if pause_done and k == CUT else 1.0)
		attack_len = 99.0  # quem encerra e o fim do trecho da animacao, nao o relogio
	var was := attack_id
	super(to, dist, delta)
	if state == State.ATTACK and attack_id == was:
		velocity.x *= beat  # anima mais devagar = avanca mais devagar
		velocity.z *= beat


# ------------------------------------------------------------------ a escolha

func _think(to: Vector3, dist: float, delta: float) -> void:
	if drill == "" and _player_alive() and rest_left <= 0.0 and cooldown <= 0.4 and player.state != Player.State.DOWN:
		if player.state == Player.State.WEBBED:
			pass  # preso no sino: vai ate ele
		else:
			var id := _pick_art(dist)
			if id != "":
				_start_art(id)
				return
	super(to, dist, delta)


func _pick_art(dist: float) -> String:
	var list: Array = []
	for id: String in ARTS:
		var a: Dictionary = ARTS[id]
		if ready_in[id] <= 0.0 and dist >= a["min"] and dist <= a["max"] and hp <= max_hp * float(a["below"]):
			if id != "bruma" or not is_instance_valid(mist):
				list.append(id)
	if list.is_empty():
		return ""
	return "bruma" if "bruma" in list else list[randi() % list.size()]


# ------------------------------------------------------------------ tecnicas

## Usa o estado DRINK (parado, concentrado): um golpe firme interrompe o gesto.
func _start_art(id: String) -> void:
	art = id
	art_done = false
	_set_state(State.DRINK)
	velocity = Vector3.ZERO
	samurai.play("M_Grito" if id == "bruma" else ("M_Lado" if id == "enguia" else "M_Cima"), 0.15, 1.0 if id != "bruma" else 1.4)
	sounded.emit("sopro" if id == "bruma" else "fole", global_position + Vector3.UP, -2.0, 0.8)
	var at := samurai.skeleton.to_global(samurai.skeleton.get_bone_global_pose(samurai.skeleton.find_bone("RightHand")).origin)
	FxBurst.spawn(get_parent(), "glint", at, Color(0.55, 0.95, 0.88, 0.9), 1.5)


func _drink_step(delta: float) -> void:
	_brake(delta)
	_face(_to_player(), delta, 6.0 if not art_done else 1.5)
	var a: Dictionary = ARTS[art]
	if not art_done and state_time >= float(a["at"]):
		art_done = true
		ready_in[art] = float(a["cd"]) * (0.75 if enrage else 1.0)
		rest_left = 3.0 if enrage else REST
		_cast(art)
	if state_time >= float(a["len"]):
		_set_state(State.IDLE)
		samurai.play(idle_anim, 0.3)
		cooldown = maxf(cooldown, 1.6 if art == "bruma" else 0.5)  # na bruma, primeiro some e so depois ataca


func _cast(id: String) -> void:
	art_used.emit(id)
	var here := global_position
	match id:
		"bruma":
			mist = WaterArts.Mist.new()
			get_parent().add_child(mist)
			mist.global_position = here.lerp(player.global_position, 0.5)
			works.append(mist)
			strikes = 0
			sounded.emit("sopro", here + Vector3.UP, 2.0, 0.6)
		"reflexo":
			var side := _to_player().normalized().rotated(Vector3.UP, PI / 2 * (1.0 if randf() < 0.5 else -1.0))
			_reflect(player.global_position + side * 1.9)
			if enrage:
				_reflect(player.global_position - side * 1.9, 0.6)
		"enguia":
			var e := WaterArts.Eel.new()
			e.player = player
			e.from = self
			e.way = forward()
			e.damage = 16.0 * soft
			get_parent().add_child(e)
			e.global_position = here + forward() * 1.0
			e.trail = [e.global_position]
			_keep(e)
			e.burst.connect(func(at: Vector3): sounded.emit("splash", at, 1.0, 0.9))
			WaterArts.splash(get_parent(), e.global_position, 1.2)
			sounded.emit("splash", e.global_position, 2.0, 0.75)
		"sino":
			var b := WaterArts.BellTrap.new()
			b.player = player
			b.from = self
			get_parent().add_child(b)
			b.global_position = _floor(player.global_position)
			_keep(b)
			sounded.emit("sino_bainha", b.global_position + Vector3.UP, 0.0, 0.6)
			b.rang.connect(func(caught: bool, at: Vector3):
				sounded.emit("splash", at, 2.0, 0.7)
				if caught:
					sounded.emit("sino_arena", at + Vector3.UP, -4.0, 0.8)
					cooldown = minf(cooldown, 0.3)
					rest_left = maxf(rest_left, 3.0))


func _reflect(at: Vector3, later := 0.0) -> void:
	var r := WaterArts.Reflection.new()
	r.player = player
	r.from = self
	r.targets = player.targets
	r.damage = 11.0 * soft
	r.t = -later
	var to := player.global_position - at
	r.facing = atan2(to.x, to.z)
	r.position = _floor(at)
	get_parent().add_child(r)
	_keep(r)
	r.burst.connect(func(p: Vector3): sounded.emit("splash", p + Vector3.UP, 0.0, 1.15))
	sounded.emit("splash", at, -3.0, 1.3)


func _keep(n: Node) -> void:
	works = works.filter(func(w): return is_instance_valid(w))
	works.append(n)


func _floor(p: Vector3) -> Vector3:
	return Vector3(p.x, Ground.y(self, p, global_position.y), p.z)


## Acabou o duelo: a agua volta para o rio.
func calm_waters() -> void:
	for w in works:
		if is_instance_valid(w):
			if w is WaterArts.Mist:
				w.clear()
			else:
				w.queue_free()
	works.clear()
	mist = null


# ------------------------------------------------------------------ a bruma

func _veil_step(delta: float) -> void:
	var hide := is_instance_valid(mist) and mist.left > 0.0 and mist.amount > 0.6 and state in [State.IDLE, State.CHASE, State.DODGE] and drill == ""
	var was := veil
	veil = move_toward(veil, 1.0 if hide else 0.0, delta * (1.8 if hide else 4.5))
	if veil != was:
		for g in shown:
			if is_instance_valid(g):
				g.transparency = veil * 0.97
				g.visible = veil < 0.99
	bar.visible = bar.visible and veil < 0.5


func _start_attack(id: String) -> void:
	if veil > 0.5:
		strikes += 1
		WaterArts.splash(get_parent(), global_position + Vector3.UP * 0.4, 0.9)
		sounded.emit("splash", global_position, -4.0, 1.25)
		if strikes >= 3:
			mist.clear()
	super(id)
	beat = float(moves[id].get("lift", LIFT))


## Achado dentro da bruma: ela se desfaz e ele perde o equilibrio.
func hit(from_dir: Vector3, power: float) -> bool:
	var found := veil > 0.4 or (state == State.ATTACK and is_instance_valid(mist) and mist.left > 0.0)
	var ok := super(from_dir, power)
	if ok and found and is_instance_valid(mist):
		mist.clear()
		stagger(1.4)
	return ok


# ------------------------------------------------------------------ o passo da mare

## Em vez de rolar, desliza de lado sobre um fio de agua, sempre de frente.
func _react_to_player() -> void:
	var before := state
	super()
	if state == State.DODGE and before != State.DODGE:
		glide_way = 1.0 if randf() < 0.5 else -1.0
		ducking = true  # o proprio passo (_duck_step), em vez do rolamento
		samurai.play("M_Defesa", 0.1, 1.2)
		WaterArts.splash(get_parent(), global_position + Vector3.UP * 0.05, 0.7)
		sounded.emit("splash", global_position, -7.0, 1.5)


func _duck_step(to: Vector3, dist: float, delta: float) -> void:
	_face(to, delta, 12.0)
	var k := clampf(state_time / 0.6, 0.0, 1.0)
	var dir := to.normalized()
	var v := dir.rotated(Vector3.UP, PI / 2 * glide_way) * 6.2 * (1.0 - k * k)
	if dist < 2.0:
		v -= dir * 1.6 * (1.0 - k)
	velocity.x = v.x
	velocity.z = v.z
	if state_time < 0.65:
		return
	ducking = false
	if dist < 3.0 and _player_alive() and drill == "" and randf() < 0.55:
		_start_attack("contra")
		return
	_set_state(State.IDLE)
	samurai.play(idle_anim, 0.2)
	cooldown = minf(cooldown, 0.5)


## Deixa um rastro molhado por onde anda.
func _wet_steps(delta: float) -> void:
	puddle_t -= delta
	if puddle_t > 0.0 or Vector2(velocity.x, velocity.z).length() < 0.8 or not is_on_floor():
		return
	puddle_t = 0.14 if state == State.DODGE else 0.42
	WaterArts.damp(get_parent(), global_position, 0.34)
