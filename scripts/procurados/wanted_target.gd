class_name WantedTarget
extends Enemy
## Um procurado em pessoa. Antes de ser abordado cuida da vida dele (e nao pode ser
## ferido); depois luta, foge ou se rende, cada um do seu jeito. Quem o poe e tira
## de cena, e quem guarda o que aconteceu, e a WantedScene.

signal lost  # escapou de vez
signal stepped(at: Vector3, yaw: float)  # pisou (so quem tem peso marca a farinha)
signal copied(at: Array)  # o Copista fez imagens nestes pontos

enum Act { CALM, SIGN, FIGHT, LOOK, RUN, ROOF, TAP, DRAW, LOOSE, PREP, INK, LEAVE, KNEEL }

const HANDS := {
	"p_nada": {"anim": "Punch_Jab", "end": 0.42, "speed": 0.95, "reach": 0.1, "range": 3.0, "damage": 0.0, "knock": false, "lunge": 0.5, "hit": [0.39, 0.4], "next": "r_corte", "always": true},
	"d_corte": {"anim": "Sword_Regular_A", "speed": 0.95, "reach": 1.6, "range": 2.3, "damage": 7.0, "knock": false, "lunge": 0.9, "lunge_t": 0.2, "next": "d_corte2", "always": true},
	"d_corte2": {"anim": "Sword_Regular_B", "speed": 0.95, "reach": 1.6, "damage": 8.0, "knock": false, "lunge": 0.6, "next": ""},
	"l_toque": {"anim": "Sword_Regular_A", "speed": 1.0, "reach": 1.9, "range": 2.8, "damage": 8.0, "knock": false, "lunge": 1.1, "lunge_t": 0.22, "next": ""},
	"l_giro": {"anim": "M_Giro_Baixo", "start": 0.4, "end": 1.65, "speed": 1.05, "reach": 2.2, "damage": 12.0, "knock": false, "lunge": 0.3, "hit": [0.9, 1.08], "pause": 0.25, "resume": 1.1, "next": ""},
	"b_golpe": {"anim": "Sword_Attack", "speed": 0.85, "reach": 1.9, "damage": 14.0, "knock": false, "lunge": 0.8, "pause": 0.35, "resume": 1.3, "next": ""},
	"b_curto": {"anim": "Sword_Regular_A", "speed": 0.85, "reach": 1.8, "damage": 10.0, "knock": false, "lunge": 0.7, "next": ""},
	"b_empurrao": {"anim": "Shield_OneShot", "speed": 0.95, "reach": 1.7, "range": 3.0, "damage": 9.0, "knock": true, "lunge": 1.5, "lunge_t": 0.12, "hit": [0.12, 0.4], "pause": 0.3, "resume": 1.1, "unblock": true, "armor": 1.6, "next": ""},
	"v_vara": {"anim": "Sword_Regular_A", "speed": 0.95, "reach": 1.8, "damage": 8.0, "knock": false, "lunge": 0.4, "next": ""},
	"r_corte": {"anim": "Sword_Regular_A", "speed": 1.0, "reach": 2.1, "range": 2.8, "damage": 13.0, "knock": false, "lunge": 1.2, "lunge_t": 0.22, "pause": 0.3, "resume": 1.25, "next": "r_corte2"},
	"r_corte2": {"anim": "Sword_Regular_B", "speed": 0.95, "reach": 2.1, "damage": 13.0, "knock": false, "lunge": 0.6, "next": ""},
	"r_atraso": {"anim": "Sword_Attack", "speed": 0.95, "reach": 2.2, "range": 2.7, "damage": 20.0, "knock": false, "lunge": 0.9, "pause": 0.75, "resume": 1.6, "next": ""},
	"r_resposta": {"anim": "Sword_Regular_B", "speed": 1.15, "reach": 2.1, "damage": 14.0, "knock": false, "lunge": 0.8, "next": ""},
	"c_cruz": {"anim": "Sword_Regular_A", "speed": 1.0, "reach": 1.7, "range": 2.5, "damage": 9.0, "knock": false, "lunge": 1.1, "lunge_t": 0.22, "next": "c_cruz2", "always": true},
	"c_cruz2": {"anim": "Sword_Regular_B", "speed": 1.05, "reach": 1.7, "damage": 11.0, "knock": false, "lunge": 0.7, "next": ""},
	"c_investida": {"anim": "Sword_Dash", "speed": 1.05, "reach": 1.9, "range": 7.0, "min": 2.0, "damage": 18.0, "knock": false, "lunge": 4.2, "lunge_t": 0.34, "end": 1.2, "pause": 0.6, "resume": 1.15, "next": ""},
}
## Vida, passo e golpes. "sign" = o gesto que o entrega.
const BODY := {
	"LP01": {"hp": 85.0, "speed": 2.3, "block": 0.1, "dodge": 0.15, "attacks": ["d_corte"], "cooldown": 1.1, "near": 1.4, "sign": "Interact"},
	"LP02": {"hp": 100.0, "speed": 2.5, "block": 0.15, "dodge": 0.3, "attacks": ["l_toque", "l_giro"], "cooldown": 1.1, "near": 1.7, "sign": "Interact", "size": 0.95},
	"LP03": {"hp": 140.0, "speed": 1.6, "block": 0.3, "dodge": 0.0, "attacks": ["b_golpe", "b_curto"], "cooldown": 1.5, "near": 1.5, "armor": 1.2, "sign": "Idle_Talking", "size": 1.04},
	"LP04": {"hp": 110.0, "speed": 2.4, "block": 0.35, "dodge": 0.35, "attacks": ["v_vara"], "cooldown": 1.4, "near": 1.5, "sign": "Recolher"},
	"LP05": {"hp": 190.0, "speed": 2.1, "block": 0.32, "dodge": 0.2, "attacks": ["p_nada", "r_corte"], "cooldown": 1.3, "near": 1.8, "sign": "Interact"},
	"LP06": {"hp": 220.0, "speed": 2.5, "block": 0.25, "dodge": 0.25, "attacks": ["c_cruz"], "cooldown": 1.2, "near": 1.6, "sign": "Recolher"},
}
## Onde cada um fica e por onde foge (x, z). "roof" = [x, z, altura do telhado].
const WAY := {
	"LP01": {"home": Vector2(-37.6, -4.6), "face": Vector2(-36.5, -3.0), "legs": [Vector2(-45.5, -6.2), Vector2(-48.5, -11.8), Vector2(-56.4, -10.5)]},
	"LP02": {"home": Vector2(61.2, -27.6), "face": Vector2(62, -30), "roof": Vector2(66.8, -24.0), "yard": Vector2(71.0, -31.0)},
	"LP03": {"home": Vector2(7.2, -14.6), "face": Vector2(4.5, -13.6)},
	"LP04": {"home": Vector2(77.0, 91.0), "face": Vector2(79.0, 93.0), "nests": [Vector2(70.0, 93.0), Vector2(83.0, 93.0)]},
	"LP05": {"home": Vector2(58.0, -183.0), "face": Vector2(48.0, -176.0)},
	"LP06": {"home": Vector2(-50.5, -5.6), "face": Vector2(-52.0, -4.6)},
}
const FAR := 36.0  # mais longe que isso, na luta, perdeu o rastro

var id := ""
var act := Act.CALM
var act_t := 0.0
var contain := true  # Conter: o golpe fatal vira rendicao
var leg := 0
var cuts := 0
var shield := false  # Bras: o broquel segura o que vem de frente
var shield_n: Node3D
var breaks := 0
var taps := 0
var shots := 0
var nest := 0
var bow: MountedArms.Bow
var close := 0  # Vera: vezes seguidas em que perdeu a distancia
var phase2 := false
var shown := false  # Ren: ja viu a folha falsa
var ink_cd := 0.0
var inks := 0
var open_t := 0.0  # guarda aberta depois da sequencia
var run_goal := Vector3.ZERO
var stuck := 0.0
var stuck_from := Vector3.ZERO
var walked := 0.0
var last_at := Vector3.ZERO
var sign_wait := 2.0
var foot := 1.0
var arriving := false
var give_up := false  # larga a arma assim que tocar o chao


static func make(case_id: String) -> WantedTarget:
	var c: Dictionary = Wanted.CASES[case_id]
	var t := WantedTarget.new()
	t.id = case_id
	t.style = c["base"]  # voz e passos
	var book: Dictionary = Enemy.ATTACKS.duplicate()
	book.merge(HANDS, true)
	t.moves = book
	t.made = {"name": c["name"], "scale": 1.0, "weapon": 1.0, "gait": "Walk", "gait_speed": 1.5, "armor": 0.0, "body": c["body"], "bones": c["base"], "lib": "res://assets/animations/procurado_%s.res" % c["base"],
		"weapon_path": "", "hidden": true, "dry": true, "down_power": 2.6, "run": 4.6, "run_anim": "Jog_Fwd", "rest": "Idle"}
	t.made.merge(BODY[case_id], true)
	if case_id != "LP04":
		t.made["arm"] = c["arm"]
	return t


func _ready() -> void:
	super()
	keep_fighting = true
	samurai.scale = Vector3.ONE * float(data.get("size", 1.0))
	if id == "LP05":
		samurai.model.scale.x = -1.0  # canhoto: o corpo inteiro no espelho, com a bainha
	if id in ["LP03", "LP06"]:
		var slot := BoneAttachment3D.new()
		samurai.skeleton.add_child(slot)
		slot.bone_name = "LeftHand"
		if id == "LP03":
			shield_n = Armory.buckler()
			shield_n.transform = Transform3D(Basis(Vector3.RIGHT, PI / 2) * Basis(Vector3.BACK, PI), Vector3(0, 0.07, 0.05))
			shield = true
		else:
			shield_n = Armory.model("lamina_copista")
			shield_n.transform = Transform3D(Basis(Vector3.BACK, -PI / 2) , Samurai.GRIP_IN_HAND * Vector3(-1, 1, 1))
		slot.add_child(shield_n)
	if id == "LP04":
		var hand := BoneAttachment3D.new()
		samurai.skeleton.add_child(hand)
		hand.bone_name = "LeftHand"
		bow = Armory.bow("arco_coruja")
		hand.add_child(bow)
		var y := Vector3(-1, 0, 0)
		var z := Vector3(0, 1, 0)
		bow.transform = Transform3D(Basis(y.cross(z), y, z), Vector3(0, 0.085, 0.03))
	for n: Node in samurai.find_children("*", "VisualInstance3D", true, false):
		(n as VisualInstance3D).layers |= 2
	mind = Mind.GUARD
	_armed(false)
	samurai.play("Idle", 0.0)
	idle_anim = "Sword_Idle"
	last_at = position


func _armed(on: bool) -> void:
	if id == "LP05":
		samurai.set_sword_in_hand(on)
	else:
		samurai.katana.visible = on
	if shield_n:
		shield_n.visible = on
	if bow:
		bow.visible = true


## O lugar dele, em cima do chao.
func spot(p: Vector2) -> Vector3:
	return Vector3(p.x, nav.valley.ground(p.x, p.y) + 0.05, p.y)


func fighting() -> bool:
	return mind == Mind.FIGHT and act != Act.KNEEL and state != State.DEAD


## A pessoa em cena esta fazendo o gesto que a entrega?
func signing() -> bool:
	return act == Act.SIGN and act_t > 0.25


func _to_act(a: Act) -> void:
	act = a
	act_t = 0.0


# ------------------------------------------------------------------ o encontro

## Comeca a briga. contido = quer prender.
func confront(hold: bool) -> void:
	contain = hold
	mind = Mind.FIGHT
	if state == State.YIELD:
		return
	woke.emit(self)
	_armed(true)
	_set_state(State.IDLE)
	cooldown = 0.7
	samurai.play(idle_anim, 0.2)
	if id == "LP02":
		_chalk()
	elif id == "LP04":
		_to_act(Act.RUN)
		nest = 0 if spot(WAY[id]["nests"][0]).distance_to(player.global_position) > spot(WAY[id]["nests"][1]).distance_to(player.global_position) else 1
		run_goal = spot(WAY[id]["nests"][nest])
	else:
		_to_act(Act.FIGHT)


## Bras sem broquel: os recibos calaram a cobranca.
func drop_shield() -> void:
	shield = false
	block_chance = 0.1
	if shield_n:
		shield_n.queue_free()
		shield_n = null


## Ren ve o verso liso da folha: hesita, uma vez so.
func show_sheet() -> void:
	if shown:
		return
	shown = true
	_to_act(Act.FIGHT)
	_second()
	stagger(2.8)


## O que o heroi pode mostrar agora ("" = nada).
func offer() -> String:
	if act == Act.KNEEL or state in [State.DEAD, State.YIELD]:
		return ""
	var social: Array = Wanted.CASES[id]["social"]
	var p := player.global_position
	match id:
		"LP01":
			var out := spot(WAY[id]["legs"].back())
			var mine := p.distance_to(out)
			return social[0] if fighting() and mine < 5.0 and global_position.distance_to(out) > mine + 2.0 else ""
		"LP02":
			var yard := spot(WAY[id]["yard"])
			return social[0] if fighting() and act == Act.ROOF and p.distance_to(yard) < 5.0 else ""
		"LP03":
			return social[0] if not fighting() and shield else ""
		"LP04":
			return social[0] if not fighting() and shots == 0 and player.sneaking and p.distance_to(global_position) < 3.6 else ""
		"LP05":
			return social[0] if act == Act.PREP and not shown and p.distance_to(global_position) < 9.0 else ""
	return ""


## Mostrou-se a prova na hora certa.
func accept() -> void:
	match id:
		"LP02":
			give_up = true
			leap(spot(WAY[id]["yard"]), 0.7)
		"LP03":
			drop_shield()
		"LP05":
			show_sheet()
		_:
			confront(true)
			surrender()


## Vai para o lugar dele, vindo de fora da vista.
func arrive() -> void:
	arriving = true
	run_goal = spot(WAY[id]["home"])
	_to_act(Act.LEAVE)


func leave(to: Vector3) -> void:
	arriving = false
	run_goal = to
	mind = Mind.GUARD
	bar.visible = false
	if state == State.ATTACK:
		_set_state(State.IDLE)
	_to_act(Act.LEAVE)


# ------------------------------------------------------------------ rendicao

func _damage(amount: float) -> void:
	if mind != Mind.FIGHT or act == Act.KNEEL or state in [State.YIELD, State.LEAP, State.DEAD]:
		return
	if contain and hp - amount <= 0.0:
		damaged.emit(self, hp - 1.0)
		hp = 1.0
		surrender()
		return
	super(amount)
	if id == "LP05" and not phase2 and hp > 0.0 and hp < max_hp * 0.5 and act == Act.FIGHT:
		_to_act(Act.PREP)


func surrender() -> void:
	if act == Act.KNEEL or state == State.DEAD:
		return
	if state == State.LEAP or act == Act.ROOF:  # nunca ajoelha no ar nem no telhado
		global_position = spot(WAY[id].get("yard", WAY[id]["home"]))
	_to_act(Act.KNEEL)
	if bow:
		bow.visible = false
	if shield_n:
		shield_n.visible = false
	if id == "LP05":
		samurai.set_sword_in_hand(false)
	samurai.anim.speed_scale = 1.0
	velocity = Vector3.ZERO
	if counted_attacker:
		counted_attacker = false
		attackers = maxi(attackers - 1, 0)
	super()
	if id == "LP05":
		samurai.katana.visible = true  # a espada esta na bainha


## Volta de um jogo salvo ja rendido.
func kneel_now() -> void:
	surrender()
	samurai.play("Fixing_Kneeling", 0.0, 0.0)
	samurai.anim.seek(0.4, true)


func hit(from_dir: Vector3, power: float) -> bool:
	if mind != Mind.FIGHT or act == Act.KNEEL:
		return false
	var was := guard
	var ok := super(from_dir, power)
	if contain and state == State.STAGGER and act != Act.KNEEL and (was > 0.0 or power >= 2.2) and guard == 0.0 and state_time < 0.05:
		breaks += 1
		if breaks >= (2 if id == "LP03" else 1) and hp < max_hp * (0.65 if id == "LP03" else 0.4):
			surrender()  # guarda quebrada de vez
	if act in [Act.TAP, Act.DRAW, Act.LOOSE] and state in [State.HIT, State.STAGGER, State.DOWN]:
		_to_act(Act.FIGHT)
	return ok


func contains(p: Vector3, margin := 0.06) -> bool:
	return mind == Mind.FIGHT and act != Act.KNEEL and super(p, margin)


## O broquel cobre a frente mesmo sem pose de defesa; pelo flanco nao cobre nada.
func blocking_from(dir: Vector3) -> bool:
	if shield and state in [State.IDLE, State.CHASE, State.BLOCK] and open_t <= 0.0:
		return forward().dot(-dir.normalized()) > 0.5
	return super(dir)


func _react_to_player() -> void:
	if act in [Act.FIGHT, Act.TAP] and open_t <= 0.0:
		super()


# ------------------------------------------------------------------ cabeca

func _physics_process(delta: float) -> void:
	act_t += delta
	open_t -= delta
	ink_cd -= delta
	if act == Act.ROOF and state != State.LEAP:
		_roof_step(delta)
		_update_bar()
		return
	super(delta)
	if state == State.DEAD:
		return
	if id == "LP04" and bow and act not in [Act.DRAW]:
		bow.set_pull(0.0)
		bow.arrow.visible = false
	var d := global_position - last_at
	d.y = 0.0
	if d.length() > 2.0:
		last_at = global_position
	elif d.length() > 0.55:
		last_at = global_position
		foot = -foot
		stepped.emit(global_position + samurai.global_basis.x * 0.09 * foot, facing)
	if fighting() and _player_alive() and global_position.distance_to(player.global_position) > FAR and act not in [Act.DRAW]:
		lost.emit()


func _think(to: Vector3, dist: float, delta: float) -> void:
	match act:
		Act.CALM:
			_brake(delta)
			_look_home(delta)
			if act_t > sign_wait:
				_to_act(Act.SIGN)
				samurai.play(data["sign"], 0.25, 0.9)
		Act.SIGN:
			_brake(delta)
			_look_home(delta)
			var long := samurai.anim.get_animation(data["sign"]).length / 0.9
			if act_t > maxf(long, 3.2):
				_to_act(Act.CALM)
				sign_wait = randf_range(2.2, 3.6)
				samurai.play("Idle", 0.3)
			elif act_t > long - 0.05 and not samurai.anim.is_playing():
				samurai.play(data["sign"], 0.2, 0.9)
		Act.LEAVE:  # chegando ao lugar dele, ou indo embora
			if _run(run_goal, 1.7 if arriving else 4.2, delta) and arriving:
				arriving = false
				_to_act(Act.CALM)
				_set_state(State.IDLE)
				samurai.play("Idle", 0.25)
		Act.LOOK:  # olha para a saida antes de correr
			_brake(delta)
			_face(run_goal - global_position, delta, 9.0)
			if state != State.IDLE:
				_set_state(State.IDLE)
				samurai.play(idle_anim, 0.2)
			if act_t > 0.75:
				_to_act(Act.RUN)
				stuck = 0.0
				Wanted.saw(id, "fuga")
		Act.RUN:
			var there := _run(run_goal, 4.4 if id == "LP04" else lerpf(5.5, 4.5, smoothstep(5.0, 14.0, dist)), delta)
			if there:
				cuts = 0
				_to_act(Act.DRAW if id == "LP04" else Act.FIGHT)
				_set_state(State.IDLE)
				samurai.play(idle_anim, 0.15)
			elif id != "LP04" and dist < 1.7 and act_t > 0.8:  # alcancado pelo lado: luta ali mesmo
				cuts = 0
				_to_act(Act.FIGHT)
				samurai.play(idle_anim, 0.15)
		Act.TAP:
			_tap_step(to, dist, delta)
		Act.DRAW:
			_draw_step(to, dist, delta)
		Act.LOOSE:
			_brake(delta)
			_face(to, delta)
			if act_t > 0.55:
				if shots % 2 == 1:
					_to_act(Act.DRAW)
				else:
					nest = 1 - nest
					run_goal = spot(WAY[id]["nests"][nest])
					_to_act(Act.RUN)
		Act.PREP:
			_brake(delta)
			_face(to, delta, 5.0)
			if samurai.anim.current_animation != "Idle_FoldArms":
				samurai.set_sword_in_hand(false)
				samurai.play("Interact", 0.3, 0.5)
			if act_t > 3.6:
				_to_act(Act.FIGHT)
				_second()
		Act.INK:
			_ink_step(to, dist, delta)
		Act.KNEEL:
			_brake(delta)
		_:
			if not _own_plan(to, dist, delta):
				super(to, dist, delta)


## O que cada um faz antes de atacar como qualquer um. true = ja decidiu.
func _own_plan(to: Vector3, dist: float, delta: float) -> bool:
	if open_t > 0.0:  # aberto depois da sequencia: firma o pe
		_brake(delta)
		if state != State.IDLE:
			_set_state(State.IDLE)
			samurai.play(idle_anim, 0.2)
		return true
	match id:
		"LP01":
			var legs: Array = WAY[id]["legs"]
			if cuts >= 1 and leg < legs.size():
				run_goal = spot(legs[leg])
				leg += 1
				_to_act(Act.LOOK)
				return true
		"LP03":
			if shield and cooldown <= 0.0 and cuts >= 2 and dist < 3.0:
				cuts = 0
				taps = 0
				_to_act(Act.TAP)
				return true
		"LP04":
			if dist > 6.5 or (act_t > 5.0 and dist > 3.0):
				nest = 0 if spot(WAY[id]["nests"][0]).distance_to(player.global_position) > spot(WAY[id]["nests"][1]).distance_to(player.global_position) else 1
				run_goal = spot(WAY[id]["nests"][nest])
				_to_act(Act.RUN)
				return true
		"LP06":
			if hp < max_hp * 0.5 and ink_cd <= 0.0:
				_to_act(Act.INK)
				_brake(delta, 60.0)
				_set_state(State.IDLE)
				samurai.play("Interact", 0.12, 1.6)
				FxBurst.spawn(get_parent(), "dust", global_position + Vector3.UP * 0.8, Color(0.02, 0.02, 0.03, 0.8), 1.3)
				Wanted.saw(id, "copias")
				return true
			if cuts >= 3 and dist > 2.6 and dist < 7.0 and cooldown <= 0.0:
				cuts = 0
				_start_attack("c_investida")
				return true
	return false


## Encostar numa mureta nao pode desligar a luta: de perto, basta nao haver parede.
func _free_way(dist: float) -> bool:
	if super(dist):
		return true
	if dist > 3.5 or absf(player.global_position.y - global_position.y) > 1.0:
		return false
	var q := PhysicsRayQueryParameters3D.create(global_position + Vector3.UP * 1.2, player.global_position + Vector3.UP * 1.2, 1, [player.get_rid(), get_rid()])
	return get_world_3d().direct_space_state.intersect_ray(q).is_empty()


func _look_home(delta: float) -> void:
	var f: Vector2 = WAY[id]["face"]
	_face(Vector3(f.x, 0, f.y) - Vector3(global_position.x, 0, global_position.z), delta, 4.0)


## Corre ate o ponto. Preso na quina: outro caminho, e por fim um salto.
func _run(goal: Vector3, spd: float, delta: float) -> bool:
	var left := Vector2(goal.x - global_position.x, goal.z - global_position.z).length()
	if left < 0.9:
		return true
	var dir := _steer(goal, delta)
	_face(dir, delta, 10.0)
	velocity.x = move_toward(velocity.x, dir.x * spd, 28.0 * delta)
	velocity.z = move_toward(velocity.z, dir.z * spd, 28.0 * delta)
	var an := "Sprint" if spd > 4.0 else ("Jog_Fwd" if spd > 2.0 else "Walk")
	if state != State.CHASE or samurai.anim.current_animation != an:
		_set_state(State.CHASE)
		samurai.play(an, 0.15, spd / {"Sprint": 5.2, "Jog_Fwd": 2.8, "Walk": 1.35}[an])
	stuck += delta
	if stuck > 1.3:
		if global_position.distance_to(stuck_from) < 0.8:
			leap(goal, 0.9)
		stuck = 0.0
		stuck_from = global_position
	return false


func _on_landed() -> void:
	super()
	if give_up:
		surrender()
		return
	if id == "LP02" and act == Act.ROOF:
		var yard := spot(WAY[id]["yard"])
		if global_position.distance_to(yard) < 1.5:
			_to_act(Act.FIGHT)
		else:
			act_t = 0.0
			_set_state(State.IDLE)
			samurai.play("Crouch_Idle", 0.15)


func _set_state(s: State) -> void:
	var was := state
	super(s)
	if was != State.ATTACK or s != State.RECOVER:
		return
	# acabou uma sequencia: cada um paga por ela
	cuts += 1
	match attack_id:
		"l_giro":
			open_t = 1.5
		"b_empurrao":
			open_t = 1.4
		"r_corte2", "r_corte", "r_atraso":
			open_t = 1.25
		"c_cruz2":
			_back_off()
		"c_investida":
			open_t = 1.6


func _start_attack(what: String) -> void:
	super(what)
	match what:
		"d_corte":
			Wanted.saw(id, "cortes")
		"l_giro":
			Wanted.saw(id, "giro")
		"b_empurrao":
			Wanted.saw(id, "empurrao")
		"p_nada":
			Wanted.saw(id, "finta")
		"r_atraso":
			Wanted.saw(id, "atraso")
		"r_resposta":
			Wanted.saw(id, "resposta")
		"c_cruz":
			Wanted.saw(id, "cruzado")
		"c_investida":
			Wanted.saw(id, "investida")


## Recuo rapido, de costas para o vazio.
func _back_off() -> void:
	push = -forward() * 7.5
	open_t = 0.35


# --- Lena: giz e telhado

func _chalk() -> void:
	Wanted.saw(id, "giz")
	for i in 3:
		FxBurst.spawn(get_parent(), "dust", global_position + Vector3(randf_range(-0.6, 0.6), 0.6 + 0.4 * i, randf_range(-0.6, 0.6)), Color(0.92, 0.91, 0.88, 0.85), 1.6)
	var r: Vector2 = WAY[id]["roof"]
	_to_act(Act.ROOF)
	leap(Vector3(r.x, roof_y(r), r.y), 1.2)


## Altura do telhado, medida no proprio cenario.
func roof_y(p: Vector2) -> float:
	var y := nav.valley.ground(p.x, p.y)
	var q := PhysicsRayQueryParameters3D.create(Vector3(p.x, y + 14.0, p.y), Vector3(p.x, y, p.y), 1)
	var h := get_world_3d().direct_space_state.intersect_ray(q)
	return float(h["position"].y) + 0.05 if h else y + 0.05


## Em cima ela espera um pouco: da tempo de chegar ao patio pela rua.
func _roof_step(delta: float) -> void:
	state_time += delta
	velocity = Vector3.ZERO
	_face(_to_player(), delta, 6.0)
	samurai.rotation.y = facing
	if act_t > 4.5:
		leap(spot(WAY[id]["yard"]), 0.7)
	elif global_position.distance_to(player.global_position) > FAR:
		lost.emit()


# --- Bras: dois toques e o empurrao

func _tap_step(to: Vector3, dist: float, delta: float) -> void:
	_brake(delta)
	_face(to, delta, 2.2 if taps >= 2 else 6.0)  # depois do segundo toque quase nao vira mais
	if act_t > 0.5 and taps < 2:
		act_t = 0.0
		taps += 1
		samurai.play("Shield_OneShot", 0.08, 1.3)
		var at := global_position + forward() * 0.5
		FxBurst.spawn(get_parent(), "spark", at + Vector3.UP * 0.1, Color(1.0, 0.8, 0.45), 0.9)
		FxBurst.spawn(get_parent(), "dust", at, Color(0.45, 0.4, 0.33, 0.5), 0.3)
		slammed.emit(at)
		Wanted.saw(id, "broquel")
	elif taps >= 2 and act_t > 0.45:
		_to_act(Act.FIGHT)
		if dist < 3.6 and _player_alive():
			_start_attack("b_empurrao")
		else:
			open_t = 1.0


# --- Vera: duas flechas, outro lugar

func _draw_step(to: Vector3, dist: float, delta: float) -> void:
	_brake(delta)
	_face(to, delta, 8.0)
	if dist < 3.4:  # perdeu a distancia
		close += 1
		Wanted.saw(id, "recuo")
		bow.set_pull(0.0)
		bow.arrow.visible = false
		_to_act(Act.FIGHT)
		if close % 3 == 0:
			open_t = 1.4
		else:
			_back_off()
		return
	if samurai.anim.current_animation != "A_Puxa":
		samurai.play("A_Puxa", 0.2)
		samurai.anim.seek(0.3, true)
		var head := global_position + Vector3.UP * 1.5 + forward() * 0.2
		FxBurst.spawn(get_parent(), "glint", head, Color(1.0, 0.97, 0.85, 0.9), 1.4)  # a pena clara
	bow.arrow.visible = true
	bow.set_pull(smoothstep(0.2, 1.05, act_t))
	if act_t < (1.35 if shots % 2 == 0 else 1.1):
		return
	if not _player_alive():
		act_t = 0.0
		return
	var from := global_position + Vector3.UP * 1.45 + forward() * 0.5
	var q := PhysicsRayQueryParameters3D.create(from, player.global_position + Vector3.UP * 1.1, 1, [player.get_rid()])
	bow.arrow.visible = false
	bow.set_pull(0.0)
	shots += 1
	Wanted.saw(id, "flechas")
	if get_world_3d().direct_space_state.intersect_ray(q).is_empty() or shots % 2 == 0:
		Thrown.at_player(get_parent(), "flecha", from, player, self, 27.0, 13.0)
	samurai.play("A_Solta", 0.05)
	_to_act(Act.LOOSE)


# --- Ren: segunda metade

func _second() -> void:
	phase2 = true
	data["riposte"] = "r_resposta"
	data["attacks"] = ["p_nada", "r_atraso", "r_atraso"]
	samurai.set_sword_in_hand(true)
	cooldown = 0.6


# --- O Copista: duas imagens de tinta

func _ink_step(to: Vector3, dist: float, delta: float) -> void:
	_brake(delta)
	_face(to, delta, 8.0)
	if act_t < 0.8:
		return
	if inks == 0 or ink_cd <= 0.0:
		inks += 1
		ink_cd = 13.0
		# os tres em volta do samurai; so um deles tem peso
		var out: Array = []
		var turn := atan2(-to.x, -to.z) + (0.0 if randf() < 0.34 else TAU / 3.0 * (1 + randi() % 2))
		for i in 3:
			var a := turn + TAU / 3.0 * i
			var p := player.global_position + Vector3(sin(a), 0, cos(a)) * 4.6
			var c := nav.nearest(p)
			out.append(spot(Vector2(c.x, c.y)))
		FxBurst.spawn(get_parent(), "dust", global_position + Vector3.UP * 0.8, Color(0.02, 0.02, 0.03, 0.9), 1.4)
		global_position = out[0]
		last_at = out[0]
		_face(_to_player(), 1.0, 60.0)
		samurai.rotation.y = facing
		copied.emit([out[1], out[2]])
		samurai.play("Walk", 0.0, 1.3)
	# anda em volta: e aqui que as pegadas o entregam
	if act_t < 3.4:
		var side := Vector3(-to.z, 0, to.x).normalized()
		_walk(side + to.normalized() * clampf(dist - 4.2, -1.0, 1.0), 1.5, delta)
		if samurai.anim.current_animation != "Walk":
			samurai.play("Walk", 0.1, 1.3)
	else:
		_to_act(Act.FIGHT)
		_start_attack("c_investida")
