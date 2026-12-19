# Regras do combate (porte dos casos de coroas/test/duelo.js): combo, aparo, defesa, vermelho,
# esquiva perfeita e contragolpe, postura → execução, guarda e chute, giro carregado.
extends RefCounted

const Sim = preload("res://sim/sim.gd")


func test_combo_leve_L1_K1_L3_L4(A) -> bool:
	var w = A.sandbox(["bruto"])
	var e = A.inimigo(w)
	e.hp = 9999.0
	e.maxHp = 9999.0
	e.maxPosture = 9999.0
	var evs: Array = A.run(w, 2.2, func(_w, i): return A.press("light") if i % 6 == 0 else Sim.emptyInput())
	var hits: Array = A.de_tipo(evs, "hit")
	var moves := []
	for h in hits:
		moves.append(h.move)
	var s := ",".join(PackedStringArray(moves))
	A.ok(s.begins_with("L1,K1,L3,L4"), "□□□□ = corte, chute, revés, golpe final: " + s)
	if hits.size() >= 4:
		var t4: float = hits[3].t - hits[0].t
		A.log("combo: %s em %.2f s (1º impacto em %.2f s)" % [s, t4, hits[0].t - A.DT])
		A.ok(t4 > 0.9 and t4 < 1.6, "cadência do combo (%.2f s)" % t4)
		A.ok(hits[0].t < 0.3, "primeiro impacto rápido")
	return true


func test_avanco_nao_atravessa(A) -> bool:
	var w = A.sandbox(["soldado"], {"dist": 3.0})
	var e = A.inimigo(w)
	e.hp = 999.0
	e.F = e.F.duplicate()
	e.F.guard = 0.0
	var st := {"min": 9.0}
	A.run(w, 3.0, func(w2, i):
		st.min = minf(st.min, Vector2(w2.player.x - e.x, w2.player.z - e.z).length())
		return A.press("light") if i % 8 == 0 else Sim.emptyInput())
	A.ok(st.min >= w.player.radius + e.radius - 0.02, "jogador não atravessa o inimigo (%.2f m)" % st.min)
	return true


func _bloqueio(A, lead: float, red: bool, toque: bool = false) -> Dictionary:
	var w = A.sandbox(["soldado"], {"dist": 2.0})
	var e = A.inimigo(w)
	var atk: Dictionary = A.sim.FOES.soldado.attacks[0].duplicate()
	atk.chain = 0.0
	atk.red = red
	e.F = e.F.duplicate()
	e.F.attacks = [atk]
	e.state = "approach"
	e.cooldown = 0.0
	var st := {"impactAt": null, "pressed": false, "seen": {}}
	var evs: Array = A.run(w, 2.0, func(w2, _i):
		st.seen[e.state] = true
		if e.state == "attack" and st.impactAt == null:
			st.impactAt = w2.t + (e.move.hit - e.moveT)
		var want: bool = st.impactAt != null and w2.t >= st.impactAt - lead
		var inp := Sim.emptyInput()
		inp.block = want
		inp.blockPressed = want and not st.pressed
		inp.toque = toque
		if want:
			st.pressed = true
		return inp)
	return {"w": w, "evs": evs, "seen": st.seen}


func test_aparo_defesa_vermelho(A) -> bool:
	var ok := _bloqueio(A, 0.1, false)
	A.ok(not A.de_tipo(ok.evs, "parry").is_empty(), "aparo a 0,10 s do impacto")
	A.ok(ok.seen.has("parried") or ok.seen.has("broken"), "atacante desequilibrado")
	var late := _bloqueio(A, 0.45, false)
	A.ok(not A.de_tipo(late.evs, "block").is_empty() and A.de_tipo(late.evs, "parry").is_empty(), "defesa comum a 0,45 s")
	var red := _bloqueio(A, 0.1, true)
	var hurtRed := false
	for x in A.de_tipo(red.evs, "hurt"):
		if x.get("red"):
			hurtRed = true
	A.ok(hurtRed, "vermelho atravessa a guarda")
	A.log("defesa comum passa %.0f de dano; vermelho %.0f" % [late.w.player.maxHp - late.w.player.hp, red.w.player.maxHp - red.w.player.hp])
	return true


## Toque: janela de aparo 0,18 s (TUNING.parryWindowToque) em vez de 0,16 s.
func test_aparo_assistido_no_toque(A) -> bool:
	var achou := false
	var lead := 0.155
	while lead <= 0.2:
		var semToque: bool = not A.de_tipo(_bloqueio(A, lead, false).evs, "parry").is_empty()
		var comToque: bool = not A.de_tipo(_bloqueio(A, lead, false, true).evs, "parry").is_empty()
		A.ok(comToque or not semToque, "o toque nunca perde um aparo (%.3f s)" % lead)
		if comToque and not semToque:
			achou = true
		lead += 0.005
	A.ok(achou, "há um atraso em que só o toque apara")
	return true


## A esquiva pedida durante um golpe só fica guardada 0,2 s (TUNING.dodge.buffer).
func test_buffer_da_esquiva(A) -> bool:
	var T: Dictionary = A.sim.TUNING
	var cedo := _esquiva_no_golpe(A, 1)
	# um quadro só de direção vira "duck" (abaixar); os dois contam como esquiva
	A.ok(A.de_tipo(cedo, "dodge").is_empty() and A.de_tipo(cedo, "duck").is_empty(), "esquiva pedida %.2f s antes do cancelamento expira" % (T.moves.L1.cancel - A.DT))
	var tarde := _esquiva_no_golpe(A, int(round(T.moves.L1.cancel / A.DT)) - 6)
	A.ok(not (A.de_tipo(tarde, "dodge").is_empty() and A.de_tipo(tarde, "duck").is_empty()), "esquiva pedida perto do cancelamento sai")
	return true


func _esquiva_no_golpe(A, quadro: int) -> Array:
	var w = A.sandbox(["soldado"], {"dist": 6.0})
	A.inimigo(w).hp = 999.0
	return A.run(w, 0.8, func(_w2, i):
		if i == 0:
			return A.press("light")
		if i == quadro:
			return A.press("dodge", {"mx": 1.0, "mz": 0.0})
		return Sim.emptyInput())


func test_esquiva_perfeita_e_contragolpe(A) -> bool:
	var w = A.sandbox(["soldado"], {"dist": 2.0})
	var e = A.inimigo(w)
	e.state = "approach"
	e.cooldown = 0.0
	var st := {"impactAt": null, "dodged": false, "after": false}
	var evs: Array = A.run(w, 2.2, func(w2, _i):
		if e.state == "attack" and st.impactAt == null:
			st.impactAt = w2.t + (e.move.hit - e.moveT)
		if st.impactAt != null and not st.dodged and w2.t >= st.impactAt - 0.08:
			st.dodged = true
			return A.press("dodge", {"mx": 1.0, "mz": 0.0})
		if st.dodged and not st.after and w2.player.state == "idle":
			st.after = true
			return A.press("light")
		return Sim.emptyInput())
	A.ok(not A.de_tipo(evs, "perfectDodge").is_empty(), "esquiva perfeita")
	A.ok(w.player.hp == w.player.maxHp, "sem dano na esquiva")
	var counter := false
	for x in A.de_tipo(evs, "hit"):
		if x.move == "C":
			counter = true
	A.ok(counter, "contragolpe depois da esquiva perfeita")
	return true


func test_postura_e_execucao(A) -> bool:
	var w = A.sandbox(["soldado"])
	var e = A.inimigo(w)
	e.hp = 9999.0
	e.maxHp = 9999.0
	e.F = e.F.duplicate()
	e.F.guard = 0.0
	var evs: Array = A.run(w, 6.0, func(_w, i):
		if i % 9 == 0:
			return A.press("kick" if (i + 1) % 27 == 1 else "light")
		return Sim.emptyInput())
	var br: Array = A.de_tipo(evs, "postureBreak")
	var fin: Array = A.de_tipo(evs, "finisher")
	A.ok(not br.is_empty(), "postura quebrada")
	A.ok(not fin.is_empty(), "execução")
	A.ok(not e.alive, "executado morre")
	if not br.is_empty() and not fin.is_empty():
		A.log("postura quebrada em %.2f s; execução em %.2f s" % [br[0].t, fin[0].t])
	return true


func test_guarda_do_soldado_e_chute(A) -> bool:
	var w = A.sandbox(["soldado"])
	var e = A.inimigo(w)
	e.F = e.F.duplicate()
	e.F.guard = 1.0
	e.hp = 999.0
	var evs: Array = A.run(w, 0.5, func(_w, i): return A.press("light") if i == 0 else Sim.emptyInput())
	A.ok(not A.de_tipo(evs, "deflect").is_empty(), "soldado defende o corte de frente")
	var w2 = A.sandbox(["soldado"])
	var e2 = A.inimigo(w2)
	e2.F = e2.F.duplicate()
	e2.F.guard = 1.0
	e2.hp = 999.0
	var evs2: Array = A.run(w2, 0.7, func(_w, i): return A.press("kick") if i == 0 else Sim.emptyInput())
	var chute := false
	for x in A.de_tipo(evs2, "hit"):
		if x.get("kick"):
			chute = true
	A.ok(chute, "chute atravessa a guarda")
	return true


func test_giro_carregado(A) -> bool:
	var w = A.sandbox(["soldado", "soldado", "soldado"], {"dist": 1.8})
	for e in w.actors:
		if e.team == "enemy":
			e.hp = 999.0
	var evs: Array = A.run(w, 1.8, func(_w, i):
		var inp := Sim.emptyInput()
		inp.heavy = i == 0
		inp.heavyHeld = i < 39
		return inp)
	var hc := 0
	for x in A.de_tipo(evs, "hit"):
		if x.move == "HC":
			hc += 1
	A.ok(hc >= 2, "giro carregado acerta vários: %d" % hc)
	return true


func test_inventario_e_equipar(A) -> bool:
	var Equip = preload("res://sim/jornada/equipamento.gd")
	var inv: Dictionary = Equip.novoInventario()
	A.ok(Equip.tem(inv, "andarilho"), "começa com a katana do andarilho")
	A.ok(not Equip.equipar(inv, "salgueiro"), "não equipa o que não tem")
	var def = Equip.guardar(inv, "salgueiro")
	A.ok(def != null and def.kind == "arma", "guarda uma arma")
	A.ok(Equip.equipar(inv, "salgueiro"), "equipa a arma nova")
	A.ok(inv.equip.arma == "salgueiro", "arma principal trocada")
	A.ok(Equip.equipar(inv, "andarilho", "secundaria"), "a antiga vira secundária")
	A.ok(inv.equip.secundaria == "andarilho", "secundária = andarilho")
	Equip.guardar(inv, "ervas", 2)
	A.ok(inv.ervas == 2, "ervas somam")
	var mob: Dictionary = Equip.mobilidade(inv)
	A.ok(mob.carga.total > 0.0 and mob.corrida > 0.5, "mobilidade calculada")
	A.ok(Equip.comparar("andarilho", "salgueiro").size() == 11, "comparação de armas")
	# golpe adaptado à arma: tempos multiplicados pelo preparo
	var d: Dictionary = Equip.armaDerivada("andarilho")
	A.ok(absf(d.inercia - 1.0) < 1e-6, "a katana do andarilho é a referência (inércia 1)")
	return true


# ---- cadeias novas e finalizações por direção (design/gdd/golpes-combos.md; espelha coroas/test/duelo.js)
func _sem_tecnicas(w) -> void:
	w.rules = {"tecnicas": true, "golpesDe": null}
	w.player.inv = {"tecnicas": {}, "ervas": 0}


func _swings(evs: Array) -> Array:
	var out := []
	for e in evs:
		if e.type == "swing":
			out.append(e.move)
	return out


func _tank(w) -> void:
	for e in w.actors:
		if e.team == "enemy":
			e.hp = 9999.0
			e.maxHp = 9999.0
			e.maxPosture = 9999.0
			e.F = e.F.duplicate()
			e.F.guard = 0.0
			e.F.evade = 0.0


func test_cadeias_novas(A) -> bool:
	var w = A.sandbox(["bruto"])
	_tank(w)
	var st := {"durante": null}
	var evs: Array = A.run(w, 2.0, func(w2, i):
		if w2.player.state == "attack" and w2.player.move != null and w2.player.move.key == "HH":
			st.durante = w2.player.golpe
		return A.press("heavy") if i == 0 or i == 40 else Sim.emptyInput())
	var sw := _swings(evs)
	A.ok(sw.size() >= 2 and sw[0] == "H" and sw[1] == "HH", "△△ = forte + Lua Partida: %s" % [sw])
	A.ok(st.durante == "HH", "p.golpe = HH durante o golpe")
	A.ok(w.player.golpe == null, "p.golpe volta a null")
	var w2 = A.sandbox(["soldado"], {"dist": 12.0})
	_tank(w2)
	var evs2: Array = A.run(w2, 2.0, func(_w, i):
		if i < 40:
			return Sim.entrada({"mz": 1.0, "sprint": true, "light": i == 39})
		return A.press("heavy") if i == 68 else Sim.emptyInput())
	var sw2 := _swings(evs2)
	A.ok(sw2.size() >= 2 and sw2[0] == "R" and sw2[1] == "RH", "correndo □△ = Investida + Presa do Tigre: %s" % [sw2])
	for c in [[1.0, "DL"], [0.0, "U"]]:
		var w3 = A.sandbox(["soldado"], {"dist": 3.0})
		_tank(w3)
		var evs3: Array = A.run(w3, 1.2, func(_w, i):
			if i == 0:
				return A.press("dodge", {"mx": c[0]})
			return A.press("light") if i == 22 else Sim.emptyInput())
		var sw3 := _swings(evs3)
		A.ok(not sw3.is_empty() and sw3[0] == c[1], "esquiva (mx=%s) + □ = %s: %s" % [c[0], c[1], sw3])
	return true


func _fim(A, foe: String, px: float, pz: float) -> Dictionary:
	var w = A.sandbox([foe])
	var e = A.inimigo(w)
	e.state = "broken"
	e.st = 0.0
	w.player.x = px
	w.player.z = pz
	var evs: Array = A.run(w, 1.4, func(_w, i): return A.press("light") if i == 0 else Sim.emptyInput())
	var s = A.de_tipo(evs, "finisherStart")
	var f = A.de_tipo(evs, "finisher")
	if s.is_empty() or f.is_empty():
		return {"kind": null}
	return {"kind": s[0].kind, "fk": f[0].kind, "dt": f[0].t - s[0].t, "alive": e.alive}


func test_finalizacoes_por_direcao(A) -> bool:
	var frente := _fim(A, "soldado", 0.0, 0.6)
	var costas := _fim(A, "soldado", 0.0, 3.9)
	var lado := _fim(A, "soldado", 1.9, 2.4)
	var lanca := _fim(A, "lanceiro", 0.0, 0.6)
	A.ok(frente.kind == "FF", "de frente: Fim do Duelo (%s)" % frente.kind)
	A.ok(costas.kind == "FC", "pelas costas: Sombra Atrás (%s)" % costas.kind)
	A.ok(lado.kind == "FL", "pelo lado: Corte do Vau (%s)" % lado.kind)
	A.ok(lanca.kind == "FN", "lanceiro de frente: Quebra-Haste (%s)" % lanca.kind)
	for r in [frente, costas, lado, lanca]:
		A.ok(r.kind != null and r.fk == r.kind and not r.alive, "a finalização mata: %s" % r.kind)
	if costas.kind != null and frente.kind != null:
		A.ok(costas.dt < 0.4 and costas.dt < frente.dt, "pelas costas é mais rápida (%.2f s)" % costas.dt)
		A.log("finalizações: FF %.2f s, FC %.2f s, FL %.2f s, FN %.2f s" % [frente.dt, costas.dt, lado.dt, lanca.dt])
	return true
