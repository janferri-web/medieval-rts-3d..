extends SceneTree
## Testa a Kamaitachi (lamina de vento): botao, corte, lamina saindo no meio
## do golpe, atravessando ate 3 inimigos, parede, sumindo e o congelamento.
## Uso: godot --headless -s res://tests/wind_test.gd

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


func run() -> void:
	await wait(0.5)
	p = game.player
	var c := game.controls
	check(c.BUTTONS.has("wind") and c.button_at(c.button_pos("wind")) == "wind", "botao de vento existe e responde ao toque")

	# --- corte e lamina
	await place(Vector3(0, 0, -3), 0.0)
	var e1 := calm("ronin", Vector3(0, 0, 2.0))
	await wait(0.6)
	var hp0 := e1.hp
	var landed := []
	p.attack_landed.connect(func(t, _pw): landed.append(t))
	p.press("wind")
	await wait(0.05)
	check(p.state == Player.State.ATTACK and p.attack_id == "kamaitachi", "botao de vento faz o corte da Kamaitachi")
	check(p.trail.color_tip.b > p.trail.color_tip.r, "rastro da espada fica azulado no corte de vento")
	check(p.winds.is_empty(), "lamina ainda nao saiu no inicio do corte")
	await wait(0.35)
	check(p.winds.size() == 1, "lamina de vento sai no meio do corte")
	var w: WindBlade = p.winds[0] if p.winds.size() > 0 else null
	check(w != null and w.global_position.y > 0.8 and w.global_position.y < 1.2, "lamina voa na altura do peito")
	await wait(0.6)
	check(e1.hp < hp0, "lamina acerta o inimigo a 5 m (vida %.0f -> %.0f)" % [hp0, e1.hp])
	check(landed.has(e1), "acerto conta como golpe (tremor, contador)")
	check(is_equal_approx(Engine.time_scale, 1.0), "congelamento do impacto termina")
	await wait(1.6)
	check(not is_instance_valid(w), "lamina some depois de se desfazer")
	await clear_enemies()

	# --- atravessa ate 3 em fila
	await place(Vector3(0, 0, -4), 0.0)
	var line: Array[Enemy] = [calm("ashigaru", Vector3(0, 0, -1)), calm("ashigaru", Vector3(0.3, 0, 0.6)), calm("ashigaru", Vector3(-0.3, 0, 2.2)), calm("ashigaru", Vector3(0, 0, 3.8))]
	await wait(0.6)
	var before: Array[float] = []
	for e in line:
		before.append(e.hp)
	p.press("wind")
	await wait(1.6)
	var n := 0
	for i in line.size():
		if line[i].hp < before[i]:
			n += 1
	check(n == WindBlade.MAX_HITS, "atravessa e acerta %d inimigos em fila (acertou %d)" % [WindBlade.MAX_HITS, n])
	await clear_enemies()

	# --- sem alvo: vai ate a parede/alcance e se desfaz
	await place(Vector3(0, 0, 0), 0.0)
	var k0 := p.winds.size()
	p.press("wind")
	await wait(0.5)
	check(p.winds.size() == k0 + 1, "solta a lamina mesmo sem alvo")
	var w2: WindBlade = p.winds[-1]
	await wait(0.8)
	check(is_instance_valid(w2) and w2.fade >= 0.0, "lamina se desfaz na parede ou no fim do alcance")
	await wait(1.8)
	check(not is_instance_valid(w2), "lamina some depois")

	# --- outros golpes continuam vermelhos
	await place(Vector3(0, 0, 0), 0.0)
	p.press("square")
	await wait(0.05)
	check(p.trail.color_tip.r > p.trail.color_tip.b, "corte normal volta com o rastro vermelho")

	print("wind_test: %d falhas" % fails.size())
	for f in fails:
		print("  - " + f)
	quit(1 if fails.size() > 0 else 0)
