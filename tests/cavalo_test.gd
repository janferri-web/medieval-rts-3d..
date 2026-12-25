extends SceneTree
## Cavalos: tipos, montar pelos dois lados, andaduras, curva, parede, descer,
## levar golpe montado, folego e o preco do amaldicoado.
## Uso: godot --headless --fixed-fps 60 -s res://tests/cavalo_test.gd

var ok := 0
var bad := 0
var game: Game
var p: Player


func check(what: String, good: bool, more := "") -> void:
	if good:
		ok += 1
	else:
		bad += 1
	print("  %s %s %s" % ["ok  " if good else "FALHOU", what, more])


func steps(n: int) -> void:
	for i in n:
		await physics_frame


func until(f: Callable, most := 600) -> bool:
	for i in most:
		if f.call():
			return true
		await physics_frame
	return false


func stick(v: Vector2) -> void:
	game.controls.move = v


func _initialize() -> void:
	await process_frame
	game = load("res://scripts/arena/test_mode.gd").new()
	root.add_child(game)
	await steps(30)
	p = game.player
	for k: String in HorseKinds.KINDS:
		game.go_field(k)
		await steps(3)
		var h: Horse = game.herd[0]
		check("tipo " + k, h.kind == k and h.rig.skeleton != null)
	game.go_field("guerra")
	await steps(40)
	check("campo aparece e o dojo some", game.in_field() and not game.hall.visible)
	check("em pe no campo", p.is_on_floor() and p.state == Player.State.MOVE)
	var h: Horse = game.herd[0]
	check("cavalo no chao", h.is_on_floor(), str(h.global_position))
	check("longe, sem botao da mao", not game.controls.use_visible)
	for side: float in [1.0, -1.0]:
		var tag := " (esquerda)" if side > 0 else " (direita)"
		p.global_position = h.global_transform * Vector3(side * 1.1, 0.3, 0.2)
		await steps(20)
		check("mao aparece" + tag, game.controls.use_visible and game.near_horse == h)
		game._on_button("use")
		check("comeca a montar" + tag, p.state == Player.State.MOUNT)
		check("sobe" + tag, await until(func(): return p.state == Player.State.RIDE))
		await steps(5)
		check("lado certo" + tag, p.riding.side == side)
		check("espada guardada" + tag, not p.samurai.sword_in_hand)
		if side > 0:
			await riding_checks(h)
		game._on_button("use")
		check("desce" + tag, await until(func(): return p.state == Player.State.MOVE))
		check("solta o cavalo" + tag, h.rider == null and not p._shape.disabled and not p.riding.pose.active)
		await steps(90)
		check("no chao, fora do cavalo" + tag, p.is_on_floor() and Vector2(p.global_position.x - h.global_position.x, p.global_position.z - h.global_position.z).length() > 0.55)
		check("espada volta" + tag, p.samurai.sword_in_hand)
	# amaldicoado cobra vida so no galope
	game.go_field("amaldicoado")
	await steps(30)
	h = game.herd[0]
	await mount(h)
	h.place(game.field.at(0, 20), 0.0)
	game.rig.yaw = PI
	var life := p.hp
	stick(Vector2(0, -1) * 0.8)
	await steps(120)
	check("trote nao gasta vida", p.hp == life)
	p.controls.held["cross"] = true
	stick(Vector2(0, -1))
	await steps(240)
	check("galope amaldicoado gasta um pouco", p.hp < life and p.hp > life - 6.0, str(p.hp))
	p.controls.held.erase("cross")
	stick(Vector2.ZERO)
	# trocar de lugar montado
	game.go_pool()
	await steps(20)
	check("mudar de lugar solta o cavalo", p.state == Player.State.MOVE and p.global_position.x < 50.0 and game.hall.visible, str(p.global_position))
	game.go_field("baio")
	await steps(30)
	await mount(game.herd[0])
	p.take_hit(game.herd[0], 500.0, true)
	await steps(10)
	check("morre montado: cai do cavalo", p.state == Player.State.DEAD and game.herd[0].rider == null)
	check("volta no campo", await until(func(): return p.state == Player.State.MOVE and p.hp == Player.MAX_HP, 900) and game.in_field())
	print("%d ok, %d falhas" % [ok, bad])
	quit(1 if bad else 0)


func mount(h: Horse) -> void:
	p.global_position = h.global_transform * Vector3(1.1, 0.3, 0.2)
	await steps(15)
	p.riding.mount(h)
	await until(func(): return p.state == Player.State.RIDE)


## Anda reto na direcao que o cavalo olha (o joystick e relativo a camera).
func ahead(h: Horse, mag: float, turn := 0.0) -> void:
	game.rig.yaw = h.facing + PI + turn
	stick(Vector2(0, -mag))


func riding_checks(h: Horse) -> void:
	h.place(game.field.at(-10, -20), 0.0)
	for g: Array in [["passo", 0.5, false, 120, 1.0, 1.7], ["trote", 0.8, false, 120, 3.4, 4.0], ["galope curto", 1.0, false, 260, 6.0, 6.8]]:
		var worst := 0.0
		var t := 0
		_last.clear()
		for i in g[3]:
			ahead(h, g[1])
			await physics_frame
			t += 1
			if t > 60:
				worst = maxf(worst, slip(h))
		check(g[0], h.speed >= g[4] and h.speed <= g[5], "%.2f m/s" % h.speed)
		check("cascos nao escorregam no " + g[0], worst < 0.05, "%.3f m" % worst)
		h.place(game.field.at(-10, -20), 0.0)
	p.controls.held["cross"] = true
	for i in 300:
		ahead(h, 1.0, 0.25)
		await physics_frame
	check("galope com o X", h.speed > 9.0 and h.galloping, "%.2f m/s" % h.speed)
	check("sentado na sela", p.riding.pose.active and p.riding.pose.hips.origin.distance_to(h.rig.on_body(h.body["seat"])) < 0.4)
	for i in 1000:
		ahead(h, 1.0, 0.5)
		await physics_frame
		if h.tired:
			break
	check("cansa depois de muito galope", h.tired)
	p.controls.held.erase("cross")
	stick(Vector2.ZERO)
	var from := h.global_position
	check("para", await until(func(): return h.speed == 0.0, 240), "%.1f m" % h.global_position.distance_to(from))
	var yaw := h.facing
	game.rig.yaw = yaw
	stick(Vector2(0, -0.5))
	await steps(150)
	check("da meia-volta", absf(wrapf(h.facing - yaw - PI, -PI, PI)) < 0.4, "%.2f" % wrapf(h.facing - yaw, -PI, PI))
	# parede invisivel da borda
	h.place(game.field.at(0, 88), 0.0)
	for i in 400:
		ahead(h, 0.8)
		await physics_frame
	check("para na borda do campo", h.speed < 0.6 and h.global_position.z < 110.0, "%.2f m/s z=%.1f" % [h.speed, h.global_position.z])
	stick(Vector2.ZERO)
	h.place(game.field.at(0, -10), 0.0)
	await steps(30)
	var life := p.hp
	check("golpe montado so tira vida", p.take_hit(h, 10.0, true) == "hit" and p.state == Player.State.RIDE and absf(p.hp - life + 3.5) < 0.01 and h.hp < h.max_hp)


var _last := {}
## Quanto um casco apoiado andou desde o quadro anterior.
func slip(h: Horse) -> float:
	var worst := 0.0
	for i in 4:
		var l: Dictionary = h.rig._legs[i]
		var now := h.rig.bone_at(l["bones"][3])
		if l["mode"] == 0 and _last.has(i) and _last[i][0] == 0 and float(l["a"]) < 0.02:
			var d: Vector3 = now - _last[i][1]
			worst = maxf(worst, Vector2(d.x, d.z).length())
		_last[i] = [l["mode"], now]
	return worst
