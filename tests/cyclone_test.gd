extends SceneTree
## Testa o Estilo Vento - Ciclone da Garca: botao, concentracao, corte, ciclone
## andando 8 m em 2 s, inimigos puxados/levantados/arremessados com dano,
## chefe so perdendo postura, desvio de projetil, Essencia e recarga.
## Uso: godot --headless -s res://tests/cyclone_test.gd

var game: Game
var p: Player
var fails: Array[String] = []


func check(c: bool, msg: String) -> void:
	print(("ok    " if c else "FALHA ") + msg)
	if not c:
		fails.append(msg)


func _initialize() -> void:
	game = load("res://scenes/main.tscn").instantiate()
	game.mode = "arena"
	root.add_child(game)
	run()


func wait(t: float) -> void:
	await create_timer(t, true, true).timeout


func place(pos: Vector3, face: float) -> void:
	p.global_position = pos
	p.velocity = Vector3.ZERO
	p.facing = face
	p.state = Player.State.MOVE
	p.controls.move = Vector2.ZERO
	await wait(0.3)


func calm(style: String, pos: Vector3) -> Enemy:
	var e := game.spawn_enemy(style, pos)
	e.block_chance = 0.0
	e.dodge_chance = 0.0
	e.cooldown = 999.0
	e.data = e.data.duplicate()
	e.data["attacks"] = []
	e.facing = PI
	return e


func clear_enemies() -> void:
	for e in game.enemies.duplicate():
		if is_instance_valid(e):
			e.queue_free()
	await wait(0.3)


func ready_skill() -> void:
	p.essence = Player.ESSENCE_MAX
	p.cyclone_cd = 0.0


## Espera a lamina passar na frente e o ciclone nascer.
func wait_release() -> void:
	var n := p.cyclones.size()
	for i in 200:
		if p.cyclones.size() > n:
			return
		await physics_frame


func run() -> void:
	await wait(0.5)
	p = game.player
	var c := game.controls
	check(c.BUTTONS.has("cyclone") and c.button_at(c.button_pos("cyclone")) == "cyclone", "botao do ciclone existe e responde ao toque")

	# --- concentracao, corte e ciclone
	await place(Vector3(0, 0, -5), 0.0)
	var e1 := calm("ashigaru", Vector3(0.2, 0, -1.6))  # no caminho
	var e2 := calm("ronin", Vector3(2.3, 0, 0.0))  # de lado: deve ser puxado
	var boss := calm("monge", Vector3(-0.3, 0, 2.6))  # chefe no caminho
	await wait(0.6)
	ready_skill()
	var hp1 := e1.hp
	var hp2 := e2.hp
	var hpb := boss.hp
	p.press("cyclone")
	await wait(0.1)
	check(p.state == Player.State.CYCLONE, "botao inicia o Ciclone da Garca")
	check(p.samurai.anim.current_animation == Player.CYCLONE_ANIM, "usa o corte giratorio da katana")
	check(not p.cyclone_fired and p.cyclones.is_empty(), "comeca concentrando (ciclone ainda nao saiu)")
	check(p.essence > 99.0, "Essencia so e gasta quando o ciclone sai")
	var t0 := Time.get_ticks_msec()
	await wait_release()
	var t_anim := p.samurai.anim.current_animation_position
	check(p.cyclone_fired and p.cyclones.size() == 1, "ciclone nasce no corte")
	check(t_anim >= Player.CYCLONE_RELEASE - 0.02 and t_anim < Player.CYCLONE_RELEASE + 0.08, "sincronizado com a lamina passando na frente (anim %.2f s)" % t_anim)
	check(absf(p.essence - (Player.ESSENCE_MAX - Player.CYCLONE_COST)) < 3.0, "gasta 40%% de Essencia (%.0f)" % p.essence)
	check(absf(p.cyclone_cd - Player.CYCLONE_COOLDOWN) < 0.2, "recarga de 12 s comeca")
	var cy: WindCyclone = p.cyclones[0]
	var start := cy.global_position
	# --- durante: puxa, levanta, arrasta, chefe so perde postura
	var e1_lifted := false
	var e2_caught := false
	var boss_lifted := false
	var boss_guard := 0.0
	var boss_staggered := false
	var max_y := 0.0
	var hp_mid := hp1
	var deflect_done := false
	var proj: Thrown = null
	for i in 125:
		await physics_frame
		if not is_instance_valid(cy) or cy.fade >= 0.0:
			break
		if is_instance_valid(e1) and e1.state == Enemy.State.CYCLONE:
			e1_lifted = e1_lifted or e1.global_position.y > 0.8
			max_y = maxf(max_y, e1.global_position.y)
			if i == 70:
				hp_mid = e1.hp
		if is_instance_valid(e2) and e2.state == Enemy.State.CYCLONE:
			e2_caught = true
		if is_instance_valid(boss):
			boss_lifted = boss_lifted or boss.state == Enemy.State.CYCLONE or boss.global_position.y > 0.3
			boss_guard = maxf(boss_guard, boss.guard)
			boss_staggered = boss_staggered or boss.state == Enemy.State.STAGGER
		# projetil inimigo vindo na direcao do ciclone
		if i == 30:
			var from := cy.global_position + Vector3(3.5, 1.4, 0.8)
			proj = Thrown.launch(game, "shuriken_4", Transform3D(Basis(), from), Vector3(-16, 0, 0), [])
			proj.add_to_group(WindCyclone.GROUP_PROJECTILE)
		if proj and is_instance_valid(proj) and proj.state == "cai" and proj.get_meta("desviado", false):
			deflect_done = true
	var dt := (Time.get_ticks_msec() - t0) / 1000.0
	check(cy.fade >= 0.0, "ciclone termina e se dissipa")
	var moved := Vector2(cy.global_position.x - start.x, cy.global_position.z - start.z).length()
	check(moved > 7.4 and moved < 8.3, "percorre ~8 m em 2 s (%.1f m)" % moved)
	check(e1_lifted and max_y > 1.2, "inimigo comum e levantado (%.1f m)" % max_y)
	check(e2_caught, "inimigo de lado e puxado e preso")
	check(hp_mid < hp1, "dano continuo dentro do ciclone (%.0f -> %.0f)" % [hp1, hp_mid])
	check(not boss_lifted, "chefe nao e levantado")
	check(boss.hp < hpb, "chefe recebe dano (%.0f -> %.0f)" % [hpb, boss.hp])
	check(boss_guard > 0.5 or boss_staggered, "chefe perde postura")
	check(deflect_done and cy.deflected >= 1, "desvia shuriken inimiga")
	# --- fim: arremessados e caidos
	await wait(0.15)
	var flying := is_instance_valid(e1) and e1.state == Enemy.State.CYCLONE and e1.cyc_flying
	check(flying or (is_instance_valid(e1) and e1.state in [Enemy.State.DOWN, Enemy.State.DEAD]), "arremessado no fim")
	await wait(1.4)
	check(is_instance_valid(e1) and e1.state in [Enemy.State.DOWN, Enemy.State.GETUP, Enemy.State.IDLE, Enemy.State.DEAD], "cai no chao derrubado")
	check(is_instance_valid(e1) and e1.global_position.y < 0.3, "ninguem fica flutuando")
	check(is_instance_valid(e1) and e1.hp <= hp1 - WindCyclone.FLING_DAMAGE, "arremesso tambem tira vida (%.0f -> %.0f)" % [hp1, e1.hp])
	check(is_instance_valid(e2) and e2.hp < hp2, "o puxado tambem leva dano")
	await wait(1.0)
	check(not is_instance_valid(cy), "ciclone some depois de dissipar")
	check(is_equal_approx(p.samurai.anim.speed_scale, 1.0), "velocidade das animacoes volta ao normal")
	await clear_enemies()

	# --- recarga e Essencia
	await place(Vector3(0, 0, 0), 0.0)
	var n := p.cyclones.size()
	p.essence = Player.ESSENCE_MAX
	p.cyclone_cd = 5.0
	p.press("cyclone")
	await wait(0.3)
	check(p.state != Player.State.CYCLONE and p.cyclones.size() == n, "em recarga nao lanca")
	p.cyclone_cd = 0.0
	p.essence = 30.0
	p.press("cyclone")
	await wait(0.3)
	check(p.state != Player.State.CYCLONE, "sem 40% de Essencia nao lanca")
	check(not c.cyclone_ready, "botao fica cinza sem Essencia")
	ready_skill()
	await wait(0.1)
	check(c.cyclone_ready and c.cyclone_cd == 0.0, "botao volta a ficar pronto")
	p.press("cyclone")
	await wait_release()
	await wait(0.1)
	check(c.cyclone_cd > 11.0, "botao mostra a recarga")
	await wait(3.5)

	# --- interrompido na concentracao: nao gasta nada
	await place(Vector3(0, 0, 0), 0.0)
	ready_skill()
	p.press("cyclone")
	await wait(0.15)
	var ronin := calm("ronin", Vector3(0, 0, 1.0))
	p.take_hit(ronin, 5.0, false)
	await wait(0.2)
	check(p.state != Player.State.CYCLONE and p.essence > 99.0 and p.cyclone_cd == 0.0, "levar golpe na concentracao cancela sem gastar")
	check(is_equal_approx(p.samurai.anim.speed_scale, 1.0), "animacao volta a velocidade normal depois de cancelar")
	await clear_enemies()

	# --- o resto continua igual
	await place(Vector3(0, 0, 0), 0.0)
	var w0 := p.winds.size()
	p.press("wind")
	await wait(0.5)
	check(p.winds.size() == w0 + 1, "Kamaitachi continua funcionando")

	print("cyclone_test: %d falhas" % fails.size())
	for f in fails:
		print("  - " + f)
	quit(1 if fails.size() > 0 else 0)
