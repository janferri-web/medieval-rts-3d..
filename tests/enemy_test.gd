extends SceneTree
## Testa os inimigos zumbis e o combate (defesa, parry, Queda do Oni, morte e ondas).
## Uso: godot --headless -s res://tests/enemy_test.gd

var game: Game
var p: Player
var fails: Array[String] = []


func check(c: bool, msg: String) -> void:
	print(("ok    " if c else "FALHA ") + msg)
	if not c:
		fails.append(msg)


func _initialize() -> void:
	_open("arena")  # sem ondas: os inimigos sao criados pelo teste
	run()


func _open(mode: String) -> void:
	if game:
		game.queue_free()
		await process_frame
	game = load("res://tests/arena/arena.gd").new()
	game.mode = mode
	root.add_child(game)
	p = game.player


func wait(t: float) -> void:
	await create_timer(t, true, true).timeout


func place(pos: Vector3, face: float) -> void:
	p.global_position = pos
	p.velocity = Vector3.ZERO
	p.facing = face
	p.state = Player.State.MOVE
	p.controls.move = Vector2.ZERO
	await wait(0.3)


## Inimigo calmo (nao ataca, nao defende) a menos que o teste mude.
func calm(style: String, pos: Vector3) -> Enemy:
	var e := game.spawn_enemy(style, pos)
	e.block_chance = 0.0
	e.dodge_chance = 0.0
	e.cooldown = 999.0
	e.data = e.data.duplicate()
	e.data["attacks"] = []  # so ataca quando o teste mandar
	return e


func clear_enemies() -> void:
	for e in game.enemies:
		if is_instance_valid(e):
			e.queue_free()
	await wait(0.1)


func run() -> void:
	await wait(0.5)
	p = game.player
	var results: Array = []
	p.hurt.connect(func(r): results.append(r))

	# --- 5 estilos existem e surgem do chao
	var styles := Enemy.STYLES.keys().filter(func(k): return k not in ["pranteadora", "conselheiro", "aranha"] and not Enemy.STYLES[k].get("hidden", false))  # deles cuidam weeper_test e conselheiro_test
	check(styles.size() >= 6, "%d estilos de inimigo: %s" % [styles.size(), str(styles)])
	await place(Vector3(0, 0, -4), 0.0)
	var list: Array = []
	for i in styles.size():
		list.append(calm(styles[i], Vector3(lerpf(-4.9, 4.9, float(i % 8) / 7.0), 0, 2.0 + 1.6 * (i / 8))))
	await wait(0.6)
	var up := true
	for e in list:
		up = up and absf(e.global_position.y) < 0.1 and e.state in [Enemy.State.IDLE, Enemy.State.CHASE]
	check(up, "todos aparecem de pe, prontos para lutar: %s" % str(list.map(func(e): return "%s %.2f %s" % [e.style, e.global_position.y, Enemy.State.keys()[e.state]])))
	var models := {}
	for e in list:
		models[e.samurai.model_path] = true
		check(e.samurai.anim.has_animation("Sword_Block") and e.samurai.skeleton.find_bone("RightHand") >= 0, "%s: modelo proprio com animacoes" % e.style)
	# os do Arco 01 usam o corpo de outro estilo, com roupa propria
	check(models.size() == styles.filter(func(k): return not Enemy.STYLES[k].has("body")).size(), "%d modelos diferentes" % models.size())
	var boss: Enemy = list[styles.find("general")]
	check(boss.data["scale"] > 1.1, "general e maior")
	check(game.targets.size() == list.size(), "inimigos entram na lista de alvos do jogador")
	await clear_enemies()

	# --- combo leve machuca e mata
	var e: Enemy = calm("ashigaru", Vector3(0, 0, 1.3))
	await wait(0.3)
	await place(Vector3(0, 0, 0), 0.0)
	var died := []
	e.died.connect(func(x): died.append(x))
	var hp0 := e.hp
	p.press("square")
	await wait(0.35)
	check(e.hp < hp0, "□ machuca o zumbi (%.0f -> %.0f)" % [hp0, e.hp])
	check(e.state == Enemy.State.HIT and e.samurai.anim.current_animation in ["Hit_Head", "Hit_Chest"], "zumbi faz animacao de dano (%s)" % e.samurai.anim.current_animation)
	for i in 8:
		if e.is_dead():
			break
		p.press("square")
		await wait(0.35)
	check(e.is_dead() and died.size() == 1, "zumbi morre (hp %.0f)" % e.hp)
	check(e.samurai.anim.current_animation == "Death01", "animacao de morte")
	check(not game.targets.has(e), "morto sai da lista de alvos")
	await wait(4.6)
	check(not is_instance_valid(e), "corpo some depois de afundar")

	# --- inimigo ataca e machuca o jogador
	await place(Vector3(0, 0, 0), 0.0)
	e = calm("ronin", Vector3(0, 0, 1.5))
	e.facing = PI
	await wait(0.4)
	results.clear()
	e.data["attacks"] = ["slash"]
	e.cooldown = 0.0
	var t := 0.0
	while p.hp >= Player.MAX_HP and t < 3.0:
		await physics_frame
		t += 1.0 / 60.0
	check(p.hp < Player.MAX_HP, "zumbi acerta o jogador (vida %.0f)" % p.hp)
	check(p.state in [Player.State.HURT, Player.State.DOWN], "jogador faz animacao de dano (%s)" % Player.State.keys()[p.state])
	check(Enemy.attackers <= Enemy.MAX_ATTACKERS, "limite de atacantes ao mesmo tempo")
	e.data["attacks"] = []
	await wait(1.2)
	p.revive()

	# --- defesa: parado + ○ segurado
	await place(Vector3(0, 0, 0), 0.0)
	e.global_position = Vector3(0, 0, 1.4)
	e.facing = PI
	e.state = Enemy.State.IDLE
	p.controls.held["circle"] = true
	p.press("circle")
	await wait(0.5)
	check(p.state == Player.State.BLOCK and p.samurai.anim.current_animation == "Sword_Block", "parado + bola = defesa com a espada")
	var hpb := p.hp
	results.clear()
	e._try_hit_player(Enemy.ATTACKS["slash"])
	check(results == ["blocked"] and p.hp == hpb, "defesa segura o golpe: %s" % str(results))
	await wait(0.8)
	check(p.state == Player.State.BLOCK, "continua defendendo enquanto segura (t=%.1f)" % p.state_time)
	p.controls.held.erase("circle")
	await wait(0.5)
	check(p.state == Player.State.MOVE, "solta a bola = sai da defesa")

	# --- parry: defender bem na hora atordoa o zumbi; contra-ataque dobra o dano
	p.controls.held["circle"] = true
	p.press("circle")
	await wait(0.08)
	results.clear()
	e.state = Enemy.State.ATTACK
	e._try_hit_player(Enemy.ATTACKS["slash"])
	check(results == ["parried"], "defesa na hora certa = Parry (%s)" % str(results))
	check(e.state == Enemy.State.STAGGER and e.samurai.anim.current_animation == "Idle_Shield_Break", "parry deixa o zumbi tonto")
	p.controls.held.erase("circle")
	await wait(0.1)
	var hpe := e.hp
	p.press("square")
	await wait(0.4)
	check(p.crit_attack, "□ depois do parry = contra-ataque")
	check(hpe - e.hp >= 1.5 * 0.9 * Enemy.DAMAGE_PER_POWER, "contra-ataque tira dano dobrado (%.0f)" % (hpe - e.hp))
	await wait(0.8)

	# --- Contragolpe Giratorio: golpe pelas costas na hora certa
	await place(Vector3(0, 0, 0), 0.0)
	e.global_position = Vector3(0, 0, -1.4)  # atras do jogador
	e.facing = 0.0
	e.state = Enemy.State.IDLE
	p.controls.held["circle"] = true
	p.press("circle")
	await wait(0.08)
	results.clear()
	e.state = Enemy.State.ATTACK
	e._try_hit_player(Enemy.ATTACKS["slash"])
	check(results == ["parried"], "parry por tras = Contragolpe Giratorio (%s)" % str(results))
	check(p.forward().dot(Vector3(0, 0, -1)) > 0.9, "samurai gira para quem atacou pelas costas")
	check(e.state == Enemy.State.STAGGER, "inimigo de tras fica tonto")
	check(p.counter_time > 0.0, "contragolpe deixa o contra-ataque pronto")
	p.controls.held.erase("circle")
	await wait(0.5)
	# fora da hora certa, pelas costas ainda machuca
	await place(Vector3(0, 0, 0), 0.0)
	e.global_position = Vector3(0, 0, -1.4)
	e.state = Enemy.State.IDLE
	p.controls.held["circle"] = true
	p.press("circle")
	await wait(0.5)
	results.clear()
	e.state = Enemy.State.ATTACK
	e._try_hit_player(Enemy.ATTACKS["slash"])
	check(results == ["hit"], "defesa atrasada nao segura golpe pelas costas (%s)" % str(results))
	p.controls.held.erase("circle")
	await wait(1.2)
	p.revive()

	# --- Corte Circular: segurar □ acerta todo mundo em volta
	e.global_position = Vector3(4, 0, 4)
	var around: Array[Enemy] = [calm("ashigaru", Vector3(0, 0, 1.3)), calm("ashigaru", Vector3(-1.4, 0, 0)), calm("ashigaru", Vector3(0.2, 0, -1.4)), calm("ashigaru", Vector3(1.3, 0, 0.3))]
	for x in around:
		x.state = Enemy.State.IDLE
		x.block_chance = 0.0
	await place(Vector3(0, 0, 0), 0.0)
	var hps := around.map(func(x): return x.hp)
	p.controls.held["square"] = true
	p.press("square")
	var saw_spin := false
	for i in 30:
		await wait(0.05)
		if p.attack_id == "spin":
			saw_spin = true
	p.controls.held.erase("square")
	check(saw_spin, "segurar □ = Corte Circular")
	var n_hit := 0
	for i in around.size():
		if around[i].hp < hps[i]:
			n_hit += 1
	check(n_hit == around.size(), "Corte Circular acerta todos em volta (%d de %d)" % [n_hit, around.size()])
	await wait(0.8)
	# toque rapido em □ continua sendo o combo normal
	await place(Vector3(0, 0, 0), 0.0)
	p.press("square")
	var spun := false
	for i in 16:
		await wait(0.05)
		spun = spun or p.attack_id == "spin"
	check(not spun, "toque rapido em □ nao gira")
	for x in around:
		if is_instance_valid(x):
			x.queue_free()
	e.global_position = Vector3(0, 0, 1.4)
	await wait(0.6)
	print("  (inimigo: hp %.0f estado %d)" % [e.hp, e.state])
	e.hp = e.max_hp
	e.guard = 0.0
	e.state = Enemy.State.IDLE

	# --- esquiva tem invencibilidade
	e.cooldown = 999.0
	await place(Vector3(0, 0, 0), 0.0)
	p.controls.move = Vector2(1, 0)
	p.press("circle")
	await wait(0.08)
	p.controls.move = Vector2.ZERO
	results.clear()
	hpb = p.hp
	var r: String = p.take_hit(e, 20.0, false)
	check(p.state == Player.State.DODGE and r == "dodged" and p.hp == hpb, "rolamento desvia do golpe (%s)" % r)
	await wait(1.0)

	# --- zumbi defende e o golpe forte quebra a guarda
	e.state = Enemy.State.BLOCK
	e.state_time = 0.0
	e.global_position = Vector3(0, 0, 1.4)
	e.facing = PI
	var dir := Vector3(0, 0, 1)
	hpe = e.hp
	check(not e.hit(dir, 1.0) and e.hp == hpe, "zumbi defende golpe leve de frente")
	check(e.hit(dir, 2.4) and e.state == Enemy.State.STAGGER and e.hp < hpe, "golpe forte quebra a defesa")
	# defesa de verdade: reage ao golpe do jogador
	e.state = Enemy.State.IDLE
	e.block_chance = 1.0
	await place(Vector3(0, 0, 0), 0.0)
	p.press("square")
	await wait(0.15)
	check(e.state == Enemy.State.BLOCK and e.samurai.anim.current_animation == "Sword_Block", "zumbi levanta a espada para defender")
	var blocked := []
	p.attack_blocked.connect(func(x): blocked.append(x))
	await wait(0.4)
	check(blocked.size() >= 1, "golpe do jogador bate na defesa e volta")
	e.block_chance = 0.0
	await wait(1.0)

	# --- golpe muito forte derruba e o zumbi levanta
	e.state = Enemy.State.IDLE
	e.hp = e.max_hp
	e.hit(dir, 2.4)
	check(e.state == Enemy.State.DOWN and e.samurai.anim.current_animation == "Hit_Knockback", "golpe forte derruba o zumbi")
	await wait(1.3)
	check(e.state == Enemy.State.GETUP and e.samurai.anim.current_animation == "LayToIdle", "zumbi levanta do chao")
	await wait(1.3)
	check(e.state in [Enemy.State.IDLE, Enemy.State.CHASE], "volta a lutar")
	await clear_enemies()

	# --- Queda do Oni: pulo + □ acerta varios
	await place(Vector3(0, 0, 0), 0.0)
	var group := [calm("ashigaru", Vector3(-0.9, 0, 1.6)), calm("ashigaru", Vector3(0.9, 0, 1.6)), calm("ashigaru", Vector3(0, 0, 2.4))]
	await wait(1.4)
	await place(Vector3(0, 0, 0), 0.0)
	var labels := []
	p.move_started.connect(func(l): labels.append(l))
	p.press("cross")
	await wait(0.2)
	p.press("square")
	await wait(0.1)
	check(p.state == Player.State.PLUNGE, "pulo + □ = Queda do Oni")
	var top := p.global_position.y
	var slams := []
	p.slam.connect(func(pos): slams.append(pos))
	t = 0.0
	while p.state == Player.State.PLUNGE and p.plunge_phase < 2 and t < 2.0:
		await physics_frame
		top = maxf(top, p.global_position.y)
		t += 1.0 / 60.0
	check(slams.size() == 1, "espada bate no chao com onda de choque")
	await wait(0.1)
	var hit_n := 0
	for g in group:
		if g.hp < g.max_hp:
			hit_n += 1
	check(hit_n == 3, "onda de choque acerta os 3 zumbis (%d)" % hit_n)
	check(labels.has("Queda do Oni"), "nome do golpe aparece")
	await wait(1.0)
	await clear_enemies()

	# ================= chefe: Monge Guerreiro (golpes lentos e pesados)
	p.revive()
	await place(Vector3(0, 0, -0.9), 0.0)
	var m := calm("monge", Vector3(0, 0, 1.6))
	m.facing = PI
	await wait(0.5)
	check(m.samurai.katana.get_child_count() == 1 and m.samurai.tip_x < -0.9, "monge segura o kanabo")
	# esmagar: onda de choque derruba mesmo defendendo
	results.clear()
	p.controls.held["circle"] = true
	p.press("circle")
	await wait(0.3)
	var shocks := []
	m.slammed.connect(func(x): shocks.append(x))
	m.data["attacks"] = ["smash"]
	m.cooldown = 0.0
	t = 0.0
	while shocks.is_empty() and t < 5.0:
		await physics_frame
		t += 1.0 / 60.0
	m.data["attacks"] = []
	p.controls.held.erase("circle")
	check(shocks.size() == 1, "esmagar bate no chao com onda de choque")
	check(t > 1.0, "golpe lento: %.1f s ate bater no chao" % t)
	await wait(0.1)
	check(p.state == Player.State.DOWN or p.is_dead(), "onda de choque derruba o jogador mesmo defendendo (%s, %s)" % [Player.State.keys()[p.state], str(results)])
	await wait(2.8)
	# pulando, a onda de choque passa por baixo
	p.revive()
	m.global_position = Vector3(0, 0, 1.6)
	m.facing = PI
	m.state = Enemy.State.IDLE
	await place(Vector3(0, 0, -1.6), 0.0)
	shocks.clear()
	m.data["attacks"] = ["smash"]
	m.cooldown = 0.0
	var hp1 := p.hp
	t = 0.0
	while m.state != Enemy.State.ATTACK and t < 3.0:
		await physics_frame
		t += 1.0 / 60.0
	m.data["attacks"] = []
	# fora do alcance do porrete, mas dentro da onda de choque
	p.global_position = m.global_position + m.forward() * 3.4
	p.velocity = Vector3.ZERO
	var jumped := false
	t = 0.0
	while shocks.is_empty() and t < 5.0:
		await physics_frame
		t += 1.0 / 60.0
		var w1: float = m.windows.back()[1]
		if not jumped and m.samurai.anim.current_animation_position > w1 - 0.25:
			p.press("cross")
			jumped = true
	check(shocks.size() == 1 and p.hp == hp1, "pulando na hora, a onda de choque nao acerta (vida %.0f)" % p.hp)
	await wait(1.6)
	# sem pular, a mesma distancia leva a onda de choque
	p.revive()
	m.state = Enemy.State.IDLE
	await place(Vector3(0, 0, -1.6), 0.0)
	shocks.clear()
	m.data["attacks"] = ["smash"]
	m.cooldown = 0.0
	t = 0.0
	while m.state != Enemy.State.ATTACK and t < 3.0:
		await physics_frame
		t += 1.0 / 60.0
	m.data["attacks"] = []
	p.global_position = m.global_position + m.forward() * 3.4
	p.velocity = Vector3.ZERO
	hp1 = p.hp
	t = 0.0
	while shocks.is_empty() and t < 5.0:
		await physics_frame
		t += 1.0 / 60.0
	await physics_frame
	check(p.hp < hp1 and p.state == Player.State.DOWN, "parado no chao, a onda de choque derruba (vida %.0f)" % p.hp)
	await wait(1.5)
	# super armadura: golpe leve nao interrompe o ataque dele, mas machuca
	p.revive()
	await place(Vector3(0, 0, -0.9), 0.0)
	m.global_position = Vector3(0, 0, 1.6)
	m.state = Enemy.State.IDLE
	m.facing = PI
	m.data["attacks"] = ["sweep"]
	m.cooldown = 0.0
	t = 0.0
	while m.state != Enemy.State.ATTACK and t < 3.0:
		await physics_frame
		t += 1.0 / 60.0
	m.data["attacks"] = []
	var hpm := m.hp
	m.hit(Vector3(0, 0, 1), 1.0)
	check(m.state == Enemy.State.ATTACK and m.hp < hpm, "golpe leve nao interrompe o golpe do monge, mas tira vida")
	await wait(3.0)
	# parado: animacao de dano, lenta
	m.state = Enemy.State.IDLE
	m.hit(Vector3(0, 0, 1), 1.0)
	check(m.state == Enemy.State.HIT and m.samurai.anim.speed_scale < 1.01 and m.samurai.anim.current_animation in ["Hit_Head", "Hit_Chest"], "monge parado faz animacao de dano")
	check(absf(m.push.length()) < 1.0, "monge pesado quase nao e empurrado")
	m.hit(Vector3(0, 0, 1), 2.4)
	check(m.state != Enemy.State.DOWN, "golpe forte normal nao derruba o monge")
	await wait(0.8)
	m.hit(Vector3(0, 0, 1), 3.6)
	check(m.state == Enemy.State.DOWN, "golpe fortissimo (contra-ataque) derruba o monge")
	# furia com metade da vida
	var rage := []
	m.enraged.connect(func(x): rage.append(x))
	m._damage(m.hp - m.max_hp * 0.45)
	check(rage.size() == 1 and m.speed_k > 1.0, "com metade da vida o monge fica furioso")
	await clear_enemies()
	await wait(2.0)

	# ================= chefe: Dama da Lamina Fantasma (rapida, some e reaparece)
	p.revive()
	await place(Vector3(0, 0, -0.6), 0.0)
	var dm := calm("dama", Vector3(0, 0, 1.2))
	dm.facing = PI
	await wait(0.5)
	check(dm.samurai.weapon_path.ends_with("katana_espectral.glb") and dm.samurai.katana.visible, "dama segura a katana espectral")
	# combo de varios cortes: cada corte acerta
	var hits_taken := []
	p.hurt.connect(func(r): hits_taken.append(r))
	dm.data["attacks"] = ["flurry"]
	dm.cooldown = 0.0
	t = 0.0
	while dm.state != Enemy.State.ATTACK and t < 3.0:
		await physics_frame
		t += 1.0 / 60.0
	dm.data["attacks"] = []
	while dm.state == Enemy.State.ATTACK:
		await physics_frame
	check(hits_taken.count("hit") >= 2, "combo da dama acerta varios cortes (%s)" % str(hits_taken))
	await wait(1.0)
	# dois golpes seguidos: ela some e reaparece atras
	p.revive()
	await place(Vector3(0, 0, -0.6), 0.0)
	dm.global_position = Vector3(0, 0, 1.0)
	dm.state = Enemy.State.IDLE
	dm.blink_cd = 0.0
	dm.hit(Vector3(0, 0, 1), 1.0)
	check(dm.state == Enemy.State.HIT, "primeiro golpe: animacao de dano")
	dm.hit(Vector3(0, 0, 1), 1.0)
	check(dm.state == Enemy.State.BLINK, "segundo golpe seguido: a dama some")
	await wait(0.12)
	check(not dm.contains(dm.global_position + Vector3(0, 1, 0)) and not dm.hit(Vector3(0, 0, 1), 1.0), "sumida, nao leva golpe")
	t = 0.0
	while dm.state == Enemy.State.BLINK and t < 2.0:
		await physics_frame
		t += 1.0 / 60.0
	var rel := dm.global_position - p.global_position
	rel.y = 0.0
	check(p.forward().dot(rel.normalized()) < -0.7 and rel.length() < 2.2, "reaparece atras do jogador (%.2f m)" % rel.length())
	check(dm.state == Enemy.State.ATTACK and dm.samurai.ghost_mats[0].albedo_color.a > 0.99, "e ataca logo em seguida")
	await wait(1.5)
	# longe: se teleporta para perto
	p.revive()
	await place(Vector3(0, 0, -4.5), 0.0)
	dm.global_position = Vector3(0, 0, 4.0)
	dm.state = Enemy.State.IDLE
	dm.blink_cd = 0.0
	dm.cooldown = 0.0
	t = 0.0
	while dm.state != Enemy.State.BLINK and t < 2.0:
		await physics_frame
		t += 1.0 / 60.0
	check(dm.state == Enemy.State.BLINK, "longe do jogador, a dama se teleporta")
	await wait(1.0)
	dm.cooldown = 999.0
	await clear_enemies()
	await wait(1.0)

	# ================= chefe: Espadachim Bebado (cambaleia, finge, bebe)
	p.revive()
	await place(Vector3(0, 0, -0.6), 0.0)
	var bb := calm("bebado", Vector3(0, 0, 1.0))
	bb.facing = PI
	bb.drink_cd = 999.0
	await wait(0.6)
	check(bb.samurai.weapon_path.ends_with("katana_gasta.glb"), "bebado segura a katana gasta")
	var tilt := 0.0
	for i in 60:
		await physics_frame
		tilt = maxf(tilt, absf(bb.samurai.rotation.z))
	check(tilt > 0.04, "bebado cambaleia (%.2f rad)" % tilt)
	# finta: congela antes do corte e ainda acerta
	hits_taken.clear()
	bb.data["attacks"] = ["feint"]
	bb.cooldown = 0.0
	t = 0.0
	while bb.state != Enemy.State.ATTACK and t < 3.0:
		await physics_frame
		t += 1.0 / 60.0
	bb.data["attacks"] = []
	var froze := false
	while bb.state == Enemy.State.ATTACK:
		await physics_frame
		if bb.samurai.anim.speed_scale == 0.0:
			froze = true
	check(froze, "finta: o golpe congela antes do corte")
	check(hits_taken.has("hit"), "depois da pausa o corte acerta (%s)" % str(hits_taken))
	await wait(1.2)
	# bebe e recupera vida
	p.revive()
	await place(Vector3(0, 0, -2.5), 0.0)
	bb.global_position = Vector3(0, 0, 1.5)
	bb.state = Enemy.State.IDLE
	bb.hp = bb.max_hp * 0.5
	var hpd := bb.hp
	var heals := []
	bb.healed.connect(func(x, amount): heals.append(amount))
	bb.drink_cd = 0.0
	t = 0.0
	while bb.state != Enemy.State.DRINK and t < 2.0:
		await physics_frame
		t += 1.0 / 60.0
	check(bb.state == Enemy.State.DRINK and bb.samurai.anim.current_animation == "Consume", "longe e machucado, o bebado bebe saque")
	while bb.state == Enemy.State.DRINK:
		await physics_frame
	check(heals.size() == 1 and bb.hp > hpd, "o gole recupera vida (%.0f -> %.0f)" % [hpd, bb.hp])
	# golpe interrompe o gole
	bb.state = Enemy.State.IDLE
	bb.drink_cd = 0.0
	bb.cooldown = 999.0
	hpd = bb.hp
	bb._start_drink()
	await wait(0.3)
	bb.hit(Vector3(0, 0, 1), 1.0)
	await wait(1.5)
	check(heals.size() == 1 and bb.hp < hpd, "golpe interrompe o gole: sem cura")
	# segundo gole: fica furioso
	bb.state = Enemy.State.IDLE
	bb._start_drink()
	while bb.state == Enemy.State.DRINK:
		await physics_frame
	check(bb.drinks == 2 and bb.enrage and bb.speed_k > 1.0, "depois de 2 goles fica furioso")
	bb.drink_cd = 999.0
	await clear_enemies()
	await wait(1.0)

	# --- jogador morre e volta (modo combate com ondas)
	await _open("combate")
	await wait(0.4)
	p = game.player
	await wait(2.5)
	check(game.wave == 1 and game.enemies.size() == 2, "onda 1 comeca com 2 zumbis (onda %d, %d)" % [game.wave, game.enemies.size()])
	for x in game.enemies:
		x._damage(9999.0)
	await wait(0.3)
	check(game.kills == 2, "abates contados (%d)" % game.kills)
	await wait(3.5)
	check(game.wave == 2 and game.enemies.size() >= 3, "proxima onda chega (onda %d)" % game.wave)
	p.hp = 5.0
	p.take_hit(game.enemies[0], 20.0, false)
	check(p.is_dead() and p.samurai.anim.current_animation == "Death01", "jogador morre")
	await wait(3.4)
	check(not p.is_dead() and p.hp == Player.MAX_HP, "jogador volta com vida cheia")
	await wait(1.6)
	check(game.wave == 2, "recomeca a mesma onda (onda %d)" % game.wave)
	check(game.hp_fill.size.x > 290.0, "barra de vida cheia")

	# --- modo Chefe: so o monge, com barra do chefe
	await _open("chefe")
	await wait(0.4)
	p = game.player
	await wait(2.0)
	check(game.enemies.size() == 1 and game.enemies[0].style == "monge", "modo Chefe traz o Monge Guerreiro")
	await wait(0.2)
	check(game.boss_box.visible and game.boss_box.find_children("*", "Label", true, false).is_empty(), "barra do chefe aparece, sem nome")

	print("enemy_test: %d falhas" % fails.size())
	for f in fails:
		print("  - " + f)
	quit(1 if fails.size() > 0 else 0)
