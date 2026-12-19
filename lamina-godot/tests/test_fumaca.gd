# Fumaça: 600 quadros com entrada roteirizada (andar, combo, esquiva, defesa, arco) sem quebrar.
extends RefCounted

const Sim = preload("res://sim/sim.gd")


func _roteiro(w, i: int) -> Dictionary:
	var inp := Sim.emptyInput()
	var fase := i / 60
	match fase:
		0, 1:
			inp.mz = 1.0
			inp.sprint = fase == 1
		2, 3:
			inp.light = i % 8 == 0
		4:
			inp.dodge = i == 240
			inp.mx = 1.0 if i < 252 else 0.0
			inp.block = i > 250
			inp.blockPressed = i == 251
		5:
			inp.swap = w.player.weapon == "sword" and w.player.state != "swap" and i % 10 == 0
		6, 7:
			inp.aimYaw = 0.0
			inp.light = i % 30 == 0
			inp.heavy = i == 450
			inp.heavyHeld = i >= 450 and i < 470
		8:
			inp.swap = w.player.weapon == "bow" and w.player.state != "swap" and i % 10 == 0
			inp.kick = i == 530
		_:
			inp.mx = -1.0
			inp.heavy = i == 560
			inp.heavyHeld = i >= 560 and i < 590
	return inp


func test_600_quadros_roteiro(A) -> bool:
	var w = A.sim.createWorld({"seed": 1})
	var evs: Array = A.run(w, 600 * A.DT, _roteiro)
	var c: Dictionary = A.conta(evs)
	A.log(str(c))
	A.ok(w.t > 9.0, "o tempo avançou (%.2f s)" % w.t)
	for a in w.actors:
		A.ok(is_finite(a.x) and is_finite(a.z) and is_finite(a.get("y", 0.0)), "posição finita do ator %s" % a.id)
	A.ok(c.has("swing"), "golpes saíram")
	A.ok(c.get("swap", 0) >= 2, "trocou para o arco e voltou")
	A.ok(c.has("arrowFire"), "disparou flecha")
	A.ok(c.has("dodge"), "esquivou")
	return true


func test_robo_arena_600(A) -> bool:
	var b = preload("res://sim/bot.gd").new()
	var w = A.sim.createWorld({"seed": 2})
	var evs: Array = A.run(w, 600 * A.DT, func(w2, _i): return b.jogar(w2))
	var c: Dictionary = A.conta(evs)
	A.ok(c.get("hit", 0) > 0, "o robô acertou alguém")
	return true
