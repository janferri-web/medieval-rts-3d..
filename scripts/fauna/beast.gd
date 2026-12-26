class_name Beast
extends Node3D
## Um animal da mata: pasta, desconfia, foge ou avisa e ataca. Quem o poe no
## mundo, da o chao, os caminhos e os sons e a Fauna. Nao usa a fisica: anda pela
## malha de caminhos, para pesar pouco no celular.

signal fell(b: Beast)
signal reacted(b: Beast)

const RISE := 30.0  # suspeita: ergue a cabeca
const READY := 65.0  # para o que fazia
const ACT := 100.0  # foge ou enfrenta
const CALM := 15.0
const TIRED := {"lebre": 3, "perdiz": 2, "corco": 2}  # fugas ate ir embora de vez (os outros, uma)

var fauna: Node  # Fauna
var kind := "corco"
var pale := false
var land := ""
var entry := {}  # a ficha dele na FaunaLog (vida e lugar)
var home := Vector3.ZERO
var leader: Beast  # o par segue este
var samurai: Samurai = null  # quem procura o corpo de gente nao acha
var data := {}
var rig: BeastRig
var state := "calmo"
var state_t := 0.0
var suspicion := 0.0
var hp := 10.0
var yaw := 0.0
var speed := 0.0
var size := 1.0
var mind := true  # pensa com frequencia (so os mais perto)
var hurt_by_player := false
var fled := false
var clean := false  # flecha unica, no tronco, antes de fugir
var fallen_side := 1.0
var hits := 0
var seen_player := false
var last_seen := Vector3.ZERO  # onde estava o ultimo estimulo
var rng := RandomNumberGenerator.new()

var _act := "pasta"
var _act_t := 0.0
var _goal := Vector3.ZERO
var _way: Array[Vector3] = []
var _step := Vector3.ZERO
var _step_t := 0.0
var _think := 0.0
var _quiet := 9.0  # s sem estimulo
var _press := 0.0
var _away := 0.0
var _dir := Vector3.FORWARD
var _from := Vector3.ZERO
var _done := false  # o golpe ja se resolveu
var _bluffed := false
var _blow := ""
var _cry := 0.0
var _side := 1.0
var _look := Vector2.ZERO
var _look_t := 0.0
var _noise_t := 0.0
var _spot := {}  # por onde a flecha entrou
var _skip := 0.0
var _stuck := 0.0
var _turn := 0.0


func _ready() -> void:
	data = FaunaData.SPECIES[kind]
	rng.seed = int(entry.get("id", 1)) * 7919 + hash(kind)
	size = rng.randf_range(0.95, 1.06)
	hp = float(entry.get("hp", data["hp"]))
	rig = BeastRig.new()
	rig.species = kind
	rig.pale = pale
	rig.scale = Vector3.ONE * size
	rig.floor_at = fauna.floor_y
	rig.stepped.connect(func(at: Vector3) -> void: fauna.hoof(self, at))
	add_child(rig)
	_tint()
	yaw = rng.randf() * TAU
	_side = 1.0 if rng.randf() < 0.5 else -1.0
	_think = rng.randf() * 0.2
	home = home if home != Vector3.ZERO else global_position
	_pick_act()
	_pose(0.0)
	rig.advance(1.0)


## Cada um com um tom um pouco diferente, sempre o mesmo.
func _tint() -> void:
	var v := rng.randf_range(0.68, 0.8)  # a luz dos mapas clareia muito
	if kind == "ursa":
		v *= 0.84
	var warm := rng.randf_range(-0.02, 0.02)
	var s := BeastRig.skin(kind, pale).duplicate() as StandardMaterial3D
	s.albedo_color = Color(v + warm, v, v - warm) if not pale else Color(0.84, 0.84, 0.84)
	rig.body_mesh.material_override = s
	rig.body_mesh.layers = 1
	rig.body_mesh.visibility_range_end = 95.0


func forward() -> Vector3:
	return Vector3(sin(yaw), 0, cos(yaw))


func is_dead() -> bool:
	return state == "morto"


## Ja esta atacando o samurai (so entao a mira trava nele).
func hostile() -> bool:
	return state in ["persegue", "arma", "golpe", "recupera"] and not is_dead()


func striking() -> bool:
	return state in ["arma", "golpe"]


# ------------------------------------------------------------------ alvo

func bullseye() -> Vector3:
	if kind == "vibora":
		return rig.at("S5")
	if kind == "perdiz":
		return rig.at("Root").lerp(rig.at("Neck"), 0.3)
	return rig.at("Chest").lerp(rig.at("Root"), 0.35)


func _belly() -> Array[Vector3]:
	if kind == "perdiz":
		return [rig.at("Root"), rig.at("Root").lerp(rig.at("Neck"), 0.6)]
	var a := rig.at("Chest")
	var hind := rig.at("HL_U").lerp(rig.at("HR_U"), 0.5)
	return [a, hind]


## "tronco", "cabeca", "pata" (raspao) ou "" (passou).
func zone(p: Vector3, margin := 0.0) -> String:
	if kind == "vibora":  # qualquer volta do corpo
		for i in range(1, 15):
			if p.distance_to(Geometry3D.get_closest_point_to_segment(p, rig.at("S%d" % i), rig.at("S%d" % (i + 1)))) < float(data["r"]) + margin:
				return "tronco" if i > 2 else "cabeca"
		return ""
	var q: Array[Vector3] = _belly()
	var r: float = data["r"] * size
	if p.distance_to(Geometry3D.get_closest_point_to_segment(p, q[0], q[1])) < r + margin:
		return "tronco"
	if p.distance_to(Geometry3D.get_closest_point_to_segment(p, rig.at("Neck"), rig.at("Head"))) < float(data["head"]) * size + margin:
		return "cabeca"
	if kind == "perdiz":
		return ""
	for e: Vector3 in q:  # pernas
		var foot := Vector3(e.x, global_position.y, e.z)
		if p.distance_to(Geometry3D.get_closest_point_to_segment(p, e, foot)) < r * 0.55 + margin:
			return "pata"
	return ""


func contains(p: Vector3, margin := 0.3) -> bool:
	if is_dead() or p.distance_squared_to(global_position) > 9.0:
		return false
	return zone(p, margin) != ""


## A flecha diz por onde entrou, antes do golpe.
func struck_at(p: Vector3, th: Node) -> void:
	_spot = {"zone": zone(p, 0.12), "arrow": String(th.get("data").get("name", "")) == "Flecha"}


## Onde a flecha fica presa: vai junto com o corpo.
func holder(_p: Vector3) -> Node3D:
	var ba := BoneAttachment3D.new()
	ba.bone_name = {"vibora": "S4", "perdiz": "Root"}.get(kind, "Chest")
	rig.skeleton.add_child(ba)
	ba.set_meta("arremesso", true)
	return ba


func hit(dir: Vector3, power: float) -> bool:
	if is_dead():
		return true
	var where: String = _spot.get("zone", "tronco")
	var k: float = {"tronco": 1.3, "cabeca": 1.7, "pata": 0.45, "": 0.45}[where]
	var was_calm := not fled and not hostile() and state != "foge"
	hits += 1
	hp -= power * 20.0 * k
	entry["hp"] = hp
	rig.flinch = 1.0
	clean = hits == 1 and was_calm and where == "tronco" and bool(_spot.get("arrow", false))
	_spot = {}
	if hp <= 0.0:
		_die(dir)
		return true
	hurt_by_player = true
	suspicion = ACT
	_quiet = 0.0
	last_seen = fauna.player.global_position
	cry(true)
	if state in ["arma", "golpe"]:
		return true  # o golpe ja comecou
	_react()
	return true


func _die(dir: Vector3) -> void:
	hp = 0.0
	entry["hp"] = 0.0
	var side := Vector3(cos(yaw), 0, -sin(yaw)).dot(dir)
	fallen_side = 1.0 if side >= 0.0 else -1.0
	rig.fall_side = fallen_side
	_enter("morto")
	speed = 0.0
	_ease_rig()
	fell.emit(self)


## Corpo que ja estava no chao (jogo carregado).
func lay(side: float) -> void:
	state = "morto"
	fallen_side = side
	rig.fall_side = side
	_ease_rig()
	rig.down = 1.0
	rig.speed = 0.0
	_pose(0.0)
	rig.advance(1.0)
	set_process(false)


func _ease_rig() -> void:
	rig.graze = 0.0
	rig.alert = 0.0
	rig.threat = 0.0
	rig.crouch = 0.0
	rig.strike = 0.0
	rig.paw = 0.0
	rig.rear = 0.0
	rig.fly = 0.0
	rig.turning = 0.0
	rig.look = Vector2.ZERO


# ------------------------------------------------------------------ sentidos

## Um barulho em p, com o raio ja acertado pelo chao.
func hear(p: Vector3, radius: float, force: int) -> void:
	if is_dead() or _noise_t > 0.0 or global_position.distance_to(p) > radius * float(data["h"]):
		return
	_noise_t = 0.5
	suspicion = minf(suspicion + FaunaData.STIR[force], ACT)
	_quiet = 0.0
	last_seen = p


## Outro bicho deu o alarme (a perdiz levantando voo).
func startle(p: Vector3) -> void:
	if is_dead() or state in ["foge", "voa"]:
		return
	suspicion = maxf(suspicion, READY + 10.0)
	_quiet = 0.0
	last_seen = p


func _sense(dt: float) -> void:
	var p: Player = fauna.player
	seen_player = false
	if p.is_dead():
		_quiet += dt
		return
	var to := p.global_position - global_position
	var dist := to.length()
	var v: float = data["v"]
	if fauna.dark() and not data["night"]:
		v *= 0.65
	if dist < v and dist > 0.01:
		var head := rig.at("Head")
		var flat := Vector3(to.x, 0, to.z).normalized()
		var gaze := forward().rotated(Vector3.UP, _look.x)
		if flat.dot(gaze) > cos(deg_to_rad(float(data["cone"]) * 0.5)) or dist < 2.0:
			seen_player = fauna.sees(head, p.global_position + Vector3.UP * 1.25)
	if seen_player:
		var k: float = FaunaData.SEEN[fauna.gait]
		if dist < v * 0.5:
			k *= 1.5
		if fauna.covered:
			k *= 0.5
		if dist < 2.0:
			k = maxf(k, 260.0)
		suspicion = minf(suspicion + k * dt, ACT)
		_quiet = 0.0
		last_seen = p.global_position
	else:
		_quiet += dt
		if _quiet > 1.5:
			suspicion = maxf(suspicion - 25.0 * dt, 0.0)


# ------------------------------------------------------------------ decisoes

func _enter(s: String) -> void:
	state = s
	state_t = 0.0


func _process(delta: float) -> void:
	state_t += delta
	_noise_t = maxf(_noise_t - delta, 0.0)
	_cry = maxf(_cry - delta, 0.0)
	var dist := global_position.distance_to(fauna.player.global_position)
	if is_dead():
		rig.down = minf(state_t / 0.8, 1.0)
		rig.advance(delta)
		if state_t > 1.4:
			set_process(false)
		return
	_think -= delta
	if _think <= 0.0:
		var every := 0.2 if mind and dist < FaunaData.NEAR else 0.7
		_think += every
		_sense(every)
	match state:
		"calmo", "atento":
			_live(delta)
		"foge", "sai", "volta":
			_run(delta)
		"voa":
			_glide()
		"congela":
			_freeze(delta)
		"avisa":
			_warn(delta, dist)
		"persegue":
			_chase(delta, dist)
		"arma":
			_windup(delta)
		"golpe":
			_strike(delta)
		"recupera":
			_recover(delta)
	if state != "voa":
		var y: float = fauna.floor_y(global_position.x, global_position.z)
		global_position.y = y
	entry["x"] = global_position.x
	entry["z"] = global_position.z
	_pose(delta)
	# longe, o corpo se mexe em menos quadros
	_skip += delta
	if dist < FaunaData.NEAR or _skip > (0.05 if dist < 60.0 else 0.12):
		rig.advance(_skip)
		_skip = 0.0


func _pose(delta: float) -> void:
	rotation.y = yaw
	rig.speed = speed
	rig.turning = _turn
	_look = _look.lerp(_gaze(), clampf(delta * 5.0, 0.0, 1.0))
	rig.look = _look


## Para onde a cabeca vira: o estimulo, ou um lado qualquer de vez em quando.
func _gaze() -> Vector2:
	if state in ["foge", "sai", "voa", "golpe"]:
		return Vector2.ZERO
	if suspicion > RISE or state in ["avisa", "persegue", "arma", "recupera"]:
		var d := last_seen - global_position
		return Vector2(clampf(angle_difference(yaw, atan2(d.x, d.z)), -1.15, 1.15), clampf((d.y + 1.1 - 0.7) / maxf(d.length(), 2.0), -0.3, 0.3))
	return Vector2(sin(_look_t) * 0.8, 0.0) if _act == "olha" else Vector2.ZERO


## Vida de todo dia, e a desconfianca crescendo.
func _live(delta: float) -> void:
	if suspicion >= ACT:
		_react()
		return
	var near: float = global_position.distance_to(fauna.player.global_position)
	if data.has("warn") and near < float(data["warn"]) and suspicion >= READY and kind != "lince":
		_react()
		return
	if suspicion >= RISE:
		state = "atento"
		_slow(delta)
		rig.graze = 0.0
		rig.alert = 1.0 if suspicion < READY or kind in ["corco", "lebre", "lince"] else 0.7
		rig.crouch = 0.35 if suspicion >= READY and kind in ["lebre", "perdiz", "raposa", "lince"] else 0.0
		if kind == "raposa" and suspicion < READY:  # espia de lado
			_face(last_seen, delta, 1.2, 0.9 * _side)
		elif suspicion >= READY:
			_face(last_seen, delta, 2.0)
		return
	if state == "atento":
		if suspicion > CALM:
			_slow(delta)
			return
		state = "calmo"
		_pick_act()
	_act_t -= delta
	_look_t += delta * 0.9
	rig.alert = 0.35 if _act == "olha" else 0.0
	rig.graze = 1.0 if _act == "pasta" else 0.0
	rig.crouch = 1.0 if _act == "deita" else 0.0
	if kind == "vibora":
		rig.coil = move_toward(rig.coil, 0.0 if _act == "anda" else 1.0, delta)
	if _act == "anda":
		if _travel(_goal, float(data["walk"]), delta, 2.4) or _act_t <= 0.0:
			_pick_act()
	else:
		_slow(delta)
		if _act_t <= 0.0:
			_pick_act()


func _pick_act() -> void:
	var dice := rng.randf()
	var move: float = {"raposa": 0.6, "lobo": 0.5, "lince": 0.15, "vibora": 0.12, "corco": 0.3}.get(kind, 0.34)
	_look_t = rng.randf() * TAU
	if dice < move and is_inside_tree():
		var mid := leader.global_position if is_instance_valid(leader) and not leader.is_dead() else home
		for i in 8:
			var q := mid + Vector3(rng.randf_range(-8, 8), 0, rng.randf_range(-8, 8))
			if fauna.open_at(q, global_position) and fauna.clear(global_position, q):
				_goal = q
				_act = "anda"
				_act_t = 9.0
				return
	if kind in ["lince", "vibora"]:
		_act = "deita" if kind == "lince" and dice < 0.7 else "olha"
	elif kind in ["raposa", "lobo"]:
		_act = "olha" if dice < 0.85 else "deita"
	else:
		_act = "pasta" if _act != "pasta" or dice > 0.8 else "olha"
	_act_t = rng.randf_range(3.0, 7.5) if _act != "olha" else rng.randf_range(1.6, 3.4)


## A suspeita chegou ao fim: cada especie responde do seu jeito.
func _react() -> void:
	var d: float = global_position.distance_to(fauna.player.global_position)
	match kind:
		"lebre", "perdiz":
			if state != "congela" and not hurt_by_player and d > 2.5:
				_enter("congela")
				return
			flee()
		"corco", "raposa":
			flee()
		"lince":
			if hurt_by_player and d < 5.0 and not _bluffed:
				_bluffed = true
				_arm("bote")
			else:
				flee()
		"vibora":
			_enter("avisa")
		_:
			if d < float(data["warn"]) or hurt_by_player:
				if hurt_by_player and d > float(data["leash"]):
					flee()
				else:
					_enter("avisa")
					_press = 99.0 if hurt_by_player else 0.0
					_away = 0.0
			else:  # longe: encara e segue a vida, sem chegar perto
				suspicion = READY - 5.0
				state = "atento"
	reacted.emit(self)


## Encolhe-se um instante antes de disparar.
func _freeze(delta: float) -> void:
	_slow(delta)
	rig.graze = 0.0
	rig.alert = 0.0
	rig.crouch = 1.0
	var d: float = global_position.distance_to(fauna.player.global_position)
	var hold := 0.45 if kind == "lebre" else 4.0
	if state_t > hold or (kind == "perdiz" and d < 6.0 and state_t > 0.35) or hurt_by_player:
		flee()
	elif suspicion < RISE:
		state = "atento"


# ------------------------------------------------------------------ fuga

func flee() -> void:
	fled = true
	cry(kind in ["corco", "raposa"])
	entry["runs"] = int(entry.get("runs", 0)) + 1
	rig.graze = 0.0
	rig.crouch = 0.0
	rig.alert = 0.0
	rig.threat = 0.0
	rig.coil = 0.0
	_from = global_position
	var last := int(entry["runs"]) >= int(TIRED.get(kind, 1))
	var band: Vector2 = data["flee"]
	var to: Vector3 = fauna.way_out(self) if last else fauna.refuge(self, band)
	fauna.fled(self)
	if kind == "perdiz" and fauna.sky_over(global_position):
		var land_at: Vector3 = fauna.refuge(self, band)
		if land_at != Vector3.INF:
			_goal = land_at
			_enter("voa")
			fauna.sound(self, "asas")
			fauna.alarm(self, 30.0)
			return
	_way.clear()
	if to == Vector3.INF:  # encurralado
		if kind == "lince" and not _bluffed:
			_bluffed = true
			_arm("bote")
			return
		to = global_position - (fauna.player.global_position - global_position).normalized() * 6.0
	var run := to - global_position
	run.y = 0.0
	if kind in ["lebre", "raposa"] and run.length() > 8.0:  # muda de rumo no caminho
		var across := run.normalized().cross(Vector3.UP) * _side
		for f: Array in ([[0.3, 3.4], [0.65, -3.0]] if kind == "lebre" else [[0.45, 4.0]]):
			var q: Vector3 = global_position + run * float(f[0]) + across * float(f[1])
			if fauna.open_at(q, global_position):
				_way.append(q)
		_side = -_side
	_way.append(to)
	_enter("sai" if last else "foge")


func _run(delta: float) -> void:
	if state == "volta":
		if hurt_by_player and global_position.distance_to(fauna.player.global_position) < float(data["hit"]):
			_enter("avisa")
			return
		rig.threat = 0.0
		if _travel(home, float(data["walk"]) * 1.6, delta, 3.0) or state_t > 25.0:
			suspicion = 0.0
			hurt_by_player = false
			_enter("calmo")
			_pick_act()
		return
	var pace: float = data["run"]
	if hp < float(data["hp"]) * 0.5:
		pace *= 0.8
	if _way.is_empty():
		_arrived()
		return
	if _travel(_way[0], pace, delta, 7.5) or _stuck > 1.2:
		_stuck = 0.0
		_way.pop_front()
	if state_t > 14.0:
		_way.clear()


func _arrived() -> void:
	if state == "sai":
		speed = 0.0
		if state_t > 1.0:
			fauna.gone(self)
		return
	# para atras da cobertura, vira e olha
	home = global_position
	hurt_by_player = false
	suspicion = RISE + 12.0
	last_seen = fauna.player.global_position
	_quiet = 0.0
	_enter("atento")


func _glide() -> void:
	var span := maxf(_from.distance_to(_goal), 1.0)
	var k := clampf(state_t * 9.0 / span, 0.0, 1.0)
	var d := _goal - _from
	yaw = lerp_angle(yaw, atan2(d.x, d.z), 0.2)
	speed = 0.0
	rig.fly = 1.0 if k < 0.94 else 0.3
	var y: float = lerpf(_from.y, _goal.y, k) + sin(PI * pow(k, 0.7)) * 2.3
	global_position = Vector3(lerpf(_from.x, _goal.x, k), maxf(y, fauna.floor_y(lerpf(_from.x, _goal.x, k), lerpf(_from.z, _goal.z, k))), lerpf(_from.z, _goal.z, k))
	if k >= 1.0:
		rig.fly = 0.0
		_way.clear()
		if int(entry["runs"]) >= int(TIRED[kind]):
			_way.append(fauna.way_out(self))
			if _way[0] == Vector3.INF:
				_way.clear()
			_enter("sai")
		else:
			_arrived()


# ------------------------------------------------------------------ aviso e ataque

func _warn(delta: float, dist: float) -> void:
	last_seen = fauna.player.global_position if seen_player or dist < 6.0 else last_seen
	var warn: float = data["warn"]
	var hit_at: float = data["hit"]
	rig.graze = 0.0
	rig.alert = 0.0
	rig.threat = 1.0
	if state_t < delta * 1.5 or _cry <= 0.0:
		cry(true)
	if kind == "vibora":
		_coil_up(delta, dist)
		return
	# recuou: a raiva passa em tres segundos
	if dist > warn + 1.0 and not (hurt_by_player and dist < float(data["leash"]) and _away < 1.0) or fauna.player.is_dead():
		_away += delta
		if _away > 3.0:
			hurt_by_player = false
			_enter("volta")
			return
	else:
		_away = maxf(_away - delta * 2.0, 0.0)
	if kind == "lobo" and hurt_by_player and hp < float(data["hp"]) * 0.4 and not fauna.pack_near(self):
		flee()
		return
	if dist < hit_at:
		_press += delta
	elif not hurt_by_player:
		_press = maxf(_press - delta, 0.0)
	if kind == "ursa":
		rig.rear = move_toward(rig.rear, 1.0 if state_t < 2.2 and dist > hit_at else 0.0, delta * 1.4)
	elif kind == "javali":  # raspa o chao
		rig.paw = maxf(0.0, sin(state_t * 5.0)) * (1.0 if fmod(state_t, 2.6) < 1.3 else 0.0)
	if _press > float(data["patience"]) and state_t > 0.6:
		if fauna.take_turn(self):
			rig.rear = 0.0
			_enter("persegue")
			return
	if kind == "lobo" and dist < warn + 2.0:  # acompanha de lado, a distancia
		var out := global_position - last_seen
		out.y = 0.0
		var ring := clampf(out.length(), 7.5, 12.5)
		var flank := out.normalized().rotated(Vector3.UP, _side * 0.55) * ring
		if not _travel(last_seen + flank, 1.5, delta, 3.0) and _stuck > 0.6:
			_side = -_side
			_stuck = 0.0
		return
	_slow(delta)
	_face(last_seen, delta, 3.2)


func _coil_up(delta: float, dist: float) -> void:
	_slow(delta)
	rig.coil = move_toward(rig.coil, 1.0, delta * 2.0)
	if dist < 3.0:
		_face(last_seen, delta, 5.0)
		if dist < float(data["hit"]) and state_t > 0.4 and not _bluffed:
			_bluffed = true  # um bote so
			_arm("picada")
	elif state_t > 1.0:  # tem por onde ir embora
		flee()


## Chega ao ponto de onde o golpe sai; nao passa do limite do territorio.
func _chase(delta: float, dist: float) -> void:
	var p: Vector3 = fauna.player.global_position
	last_seen = p
	rig.threat = 1.0
	if global_position.distance_to(home) > float(data["leash"]) or fauna.player.is_dead() or state_t > 7.0:
		fauna.free_turn(self)
		hurt_by_player = false
		_press = 0.0
		_enter("volta")
		return
	var from: float = {"javali": 7.0, "lobo": 4.4, "ursa": 6.5}.get(kind, 4.0)
	if dist < from and (fauna.clear(global_position, p) or dist < 2.0):
		if kind == "ursa":
			_arm("patada" if dist < 3.0 and (_bluffed or hurt_by_player) else "carga")
		else:
			_arm("carga" if kind == "javali" else "bote")
		return
	_travel(p, float(data["run"]) * 0.75, delta, 5.0)


func _arm(blow: String) -> void:
	_blow = blow
	_done = false
	_enter("arma")
	rig.rear = 0.0
	cry(true)


## O aviso do golpe: vira para o samurai ate o fim; ai a direcao nao muda mais.
func _windup(delta: float) -> void:
	_slow(delta)
	last_seen = fauna.player.global_position
	_face(last_seen, delta, 6.0)
	var k := clampf(state_t / float(data["windup"]), 0.0, 1.0)
	rig.threat = 1.0
	rig.graze = 0.0
	match _blow:
		"carga":
			rig.crouch = 0.4 * k
			rig.paw = maxf(0.0, sin(state_t * 13.0))
		"patada":
			rig.rear = k * 0.7
			rig.paw = k
		_:
			rig.crouch = k
	if k >= 1.0:
		_dir = last_seen - global_position
		_dir.y = 0.0
		_dir = _dir.normalized() if _dir.length() > 0.05 else forward()
		_from = global_position
		rig.paw = 0.0
		rig.crouch = 0.0
		_enter("golpe")
		fauna.sound(self, "investida")


func _strike(delta: float) -> void:
	var p: Player = fauna.player
	var over := false
	var reach: float = float(data["r"]) + 0.62
	match _blow:
		"carga":
			var most := 8.0 if kind == "javali" else 9.0
			speed = move_toward(speed, 9.0 if kind == "javali" else 7.5, delta * 34.0)
			var gone := _from.distance_to(global_position)
			if kind == "ursa" and not _bluffed and not hurt_by_player:  # susto: para antes dele
				if global_position.distance_to(p.global_position) < 3.0 or gone > most - 1.0:
					_bluffed = true
					over = true
			elif gone > most or state_t > 1.6:
				over = true
			if not over and not _slide(_dir * speed * delta):
				over = true
		"bote":
			var t := state_t / 0.42
			speed = 0.0
			_slide(_dir * 5.4 / 0.42 * delta)
			rig.position.y = sin(clampf(t, 0.0, 1.0) * PI) * 0.55
			rig.strike = sin(clampf(t, 0.0, 1.0) * PI)
			over = t >= 1.0
		"patada":
			var t := state_t / 0.4
			rig.rear = 0.7 * (1.0 - clampf(t, 0.0, 1.0))
			rig.strike = sin(clampf(t, 0.0, 1.0) * PI)
			reach = 2.7
			over = t >= 1.0
		"picada":
			var t := state_t / 0.28
			rig.strike = sin(clampf(t, 0.0, 1.0) * PI)
			reach = 1.55
			over = t >= 1.0
	if not _done and not (kind == "ursa" and _blow == "carga" and not _bluffed and not hurt_by_player):
		_try_bite(p, reach)
	if over:
		rig.position.y = 0.0
		rig.strike = 0.0
		rig.rear = 0.0
		_enter("recupera")


## Um golpe so, resolvido pelas regras de esquiva e defesa do samurai.
func _try_bite(p: Player, reach: float) -> void:
	var d := p.global_position - global_position
	if absf(d.y) > 1.6 or Vector2(d.x, d.z).length() > reach:
		return
	d.y = 0.0
	if d.length() > 0.5 and d.normalized().dot(_dir) < (0.0 if _blow == "patada" else 0.25):
		return
	if (_blow == "patada" and state_t < 0.12) or (_blow == "picada" and state_t < 0.08):
		return
	_done = true
	var res := p.take_hit(self, float(data["damage"]), kind in ["javali", "ursa"])
	if res in ["hit", "down"]:
		if data.has("poison"):
			p.poison(float(data["poison"]))
	elif res == "parried":
		state_t = 9.0  # perde o embalo
		rig.flinch = 1.0


func _recover(delta: float) -> void:
	_slow(delta, 14.0)
	rig.threat = 0.5
	rig.crouch = 0.0
	if state_t < float(data["recover"]):
		return
	fauna.free_turn(self)
	match kind:
		"lince", "vibora":
			flee()
		"ursa":
			_press = 0.0 if not hurt_by_player else 99.0
			_away = 0.0
			_enter("avisa")
			state_t = 2.3  # sem ficar de pe outra vez
		_:
			_press = 0.0 if not hurt_by_player else float(data["patience"]) * 0.5
			_enter("avisa")


## O grito de cada um, sem repetir a toda hora.
func cry(now := false) -> void:
	if _cry > 0.0 and not (now and _cry < 5.0):
		return
	_cry = rng.randf_range(7.0, 10.0)
	fauna.voice(self)


# ------------------------------------------------------------------ andar

func _slow(delta: float, k := 9.0) -> void:
	speed = move_toward(speed, 0.0, k * delta)
	_turn = 0.0
	if speed > 0.02:
		_slide(forward() * speed * delta)


func _face(at: Vector3, delta: float, rate: float, off := 0.0) -> void:
	var d := at - global_position
	if Vector2(d.x, d.z).length() < 0.05:
		return
	var a := angle_difference(yaw, atan2(d.x, d.z) + off)
	if absf(a) < 0.12:
		_turn = 0.0
		return
	var s := clampf(a, -rate * delta, rate * delta)
	yaw += s
	_turn = s / maxf(delta, 0.001)


## Um passo se o chao deixar.
func _slide(m: Vector3) -> bool:
	var q := global_position + m
	if fauna.walkable(q, global_position):
		global_position = q
		return true
	for a: float in [0.7, -0.7]:
		var r: Vector3 = m.rotated(Vector3.UP, a)
		if state != "golpe" and fauna.walkable(global_position + r, global_position):
			global_position += r * 0.7
			return true
	return false


## Anda ate o ponto, desviando do que houver. true = chegou.
func _travel(to: Vector3, pace: float, delta: float, rate: float) -> bool:
	var d := to - global_position
	d.y = 0.0
	if d.length() < maxf(0.45, pace * 0.09):
		return true
	_step_t -= delta
	if _step_t <= 0.0 or _step.distance_squared_to(global_position) < 0.4:
		_step_t = 0.35
		_step = fauna.route(global_position, to)
	var s := _step - global_position
	var a := angle_difference(yaw, atan2(s.x, s.z))
	var turn := clampf(a, -rate * delta, rate * delta)
	yaw += turn
	_turn = turn / maxf(delta, 0.001)
	speed = move_toward(speed, pace * (0.45 if absf(a) > 1.2 else 1.0), (18.0 if pace > 3.0 else 3.0) * delta)
	var before := global_position
	_slide(forward() * speed * delta)
	_stuck = _stuck + delta if before.distance_to(global_position) < speed * delta * 0.3 else 0.0
	return false
