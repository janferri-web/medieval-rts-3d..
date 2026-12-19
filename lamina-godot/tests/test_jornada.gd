# Regras da jornada na Floresta dos Antigos (porte dos casos de coroas/test/laminaJornada.js):
# região e caminhos, armas e carga, fôlego, técnicas, encontros (acordar, desistir, assassinato),
# projéteis e mecânicas dos inimigos, recompensa, santuário, morte e retorno.
extends RefCounted

const Sim = preload("res://sim/sim.gd")
const Regiao = preload("res://sim/regiao.gd")
const Mundo = preload("res://sim/jornada/mundo.gd")
const Equip = preload("res://sim/jornada/equipamento.gd")
const ArmasD = preload("res://sim/jornada/dados/armas.gd")


func _R():
	return Regiao.carregar("res://data/floresta-node")


func _novo(A, seed: int = 7):
	return A.sim.createWorld({"seed": seed, "jornada": _R()})


## deixa vivo só o encontro pedido
func _so(w, enc: String) -> void:
	for a in w.actors:
		if a.team == "enemy" and a.get("enc") != enc:
			a.alive = false


func _enc(id: String):
	for e in _R().encontros:
		if e.id == id:
			return e
	return null


func _membros(w, enc: String) -> Array:
	var out := []
	for a in w.actors:
		if a.get("enc") == enc:
			out.append(a)
	return out


func _tem(evs: Array, tipo: String, campo: String = "", valor = null) -> bool:
	for e in evs:
		if e.type == tipo and (campo == "" or e.get(campo) == valor):
			return true
	return false


func _interagir(A, w) -> Array:
	return A.run(w, 0.3, func(_w, i): return A.press("interact") if i == 2 else Sim.emptyInput())


func test_regiao_e_caminhos(A) -> bool:
	var R = _R()
	A.ok(R.locais.size() == 12, "12 locais")
	for L in R.locais:
		A.ok(is_finite(R.terreno.alturaEm(L.x, L.z)), "altura em " + str(L.nome))
	var w = _novo(A)
	var nav = w.jornada.nav
	for E in R.encontros:
		var c = nav.caminho(R.inicio.x, R.inicio.z, E.x, E.z)
		A.ok(c != null and c.size() > 0, "caminho até " + E.id)
	var n := 0
	var total := 0
	for a in w.actors:
		if a.team == "enemy":
			n += 1
	for E in R.encontros:
		total += E.inimigos.size()
	A.ok(n == total, "um inimigo por entrada dos encontros (%d)" % n)
	return true


func test_armas_carga_folego(A) -> bool:
	var L = A.sim.TUNING.moves.L1
	var gA := Equip.golpeComArma(Equip.armaDerivada("andarilho"), "L1", L)
	var gO := Equip.golpeComArma(Equip.armaDerivada("tempestade"), "L1", L)
	var gW := Equip.golpeComArma(Equip.armaDerivada("wakizashi"), "L1", L)
	A.ok(gO.hit > gA.hit and gA.hit > gW.hit, "mais pesada = preparo mais longo")
	A.ok(gO.range > gA.range and gA.range > gW.range, "mais longa = mais alcance")
	A.ok(gO.folego > gA.folego and gA.folego > gW.folego, "mais pesada = mais fôlego")
	for id in ArmasD.ARMAS:
		var d := Equip.armaDerivada(id)
		A.ok(d.inercia > 0.0 and is_finite(d.preparo), id)
	var inv := Equip.novoInventario()
	var m0 := Equip.mobilidade(inv)
	Equip.guardar(inv, "placas")
	inv.equip.armadura = "placas"
	Equip.guardar(inv, "tempestade")
	inv.equip.arma = "tempestade"
	var m1 := Equip.mobilidade(inv)
	A.ok(Equip.carga(inv).total > 10.0 and m1.corrida < m0.corrida and m1.esquiva < m0.esquiva, "carga pesada deixa mais lento")
	A.ok(m1.corrida > 0.75, "redução moderada")
	var w = _novo(A)
	_so(w, "nenhum")
	var p = w.player
	var s0: float = p.stamina
	A.run(w, 0.1, func(_w, i): return A.press("light") if i == 0 else Sim.emptyInput())
	A.ok(p.stamina < s0, "golpe gasta fôlego")
	p.stamina = 0.0
	p.folegoT = 0.0
	var ev: Array = A.run(w, 0.2, func(_w, i):
		var inp := Sim.emptyInput()
		inp.dodge = i == 2
		inp.mx = 1.0
		return inp)
	A.ok(_tem(ev, "semFolego") and p.state != "dodge", "sem fôlego não esquiva")
	A.run(w, 3.0)
	A.ok(p.stamina > 80.0, "recupera parado")
	Equip.guardar(p.inv, "quebraElmos")
	A.ok(A.sim.equiparItem(w, "quebraElmos"), "equipa pelo mundo")
	A.ok(p.arma.arma.id == "quebraElmos", "a arma ativa mudou")
	return true


func test_tecnica_por_pergaminho(A) -> bool:
	var w = _novo(A)
	_so(w, "nenhum")
	var p = w.player
	A.ok(not Mundo.golpesDe(p.inv).has("HC"), "Redemoinho ainda não aprendido")
	var giro := func(_w, i):
		var inp := Sim.emptyInput()
		inp.heavy = i == 0
		inp.heavyHeld = i < 50
		return inp
	A.run(w, 1.2, func(_w, _i):
		var inp := Sim.emptyInput()
		inp.heavyHeld = true
		return inp)
	var ev: Array = A.run(w, 1.2, giro)
	A.ok(not _tem(ev, "swing", "move", "HC"), "sem o pergaminho, segurar △ não gira")
	Equip.guardar(p.inv, "redemoinho")
	ev = A.run(w, 1.5, giro)
	A.ok(_tem(ev, "swing", "move", "HC"), "com o pergaminho, Redemoinho")
	return true


func test_encontro_acorda_desiste_volta(A) -> bool:
	var w = _novo(A)
	_so(w, "riacho")
	var E = _enc("riacho")
	Mundo.teleportar(w, E.x, E.z - E.r - 6.0, 0.0)
	A.run(w, 0.5)
	var dorm := true
	for a in _membros(w, "riacho"):
		dorm = dorm and a.dormente
	A.ok(dorm, "longe: dormem")
	Mundo.teleportar(w, E.x, E.z - E.r * 0.7, 0.0)
	var ev: Array = A.run(w, 3.0, func(w2, _i):
		var p = w2.player
		var l: float = maxf(1e-9, Vector2(E.x - p.x, E.z - p.z).length())
		var inp := Sim.emptyInput()
		inp.mx = (E.x - p.x) / l
		inp.mz = (E.z - p.z) / l
		return inp)
	A.ok(_tem(ev, "encontro", "id", "riacho"), "acordaram")
	var acordados := true
	for a in _membros(w, "riacho"):
		acordados = acordados and not a.dormente
	A.ok(acordados, "acordam juntos")
	var a0 = _membros(w, "riacho")[0]
	a0.hp = 10.0
	Mundo.teleportar(w, E.x + 70.0, E.z - 40.0, 0.0)
	var ev2: Array = A.run(w, 25.0)
	A.ok(_tem(ev2, "desistem"), "desistem")
	A.ok(a0.dormente and a0.hp == a0.maxHp, "voltou para casa curado")
	return true


func test_assassinato_pelas_costas(A) -> bool:
	var w = _novo(A)
	_so(w, "lobosCedros")
	var ms := _membros(w, "lobosCedros")
	var e = ms[0]
	for a in ms:
		if not is_same(a, e):
			a.alive = false
	e.yaw = 0.0
	Mundo.teleportar(w, e.x, e.z - 1.6, 0.0)
	w.player.yaw = 0.0
	var ev: Array = A.run(w, 0.6, func(_w, i): return A.press("light") if i == 0 else Sim.emptyInput())
	A.ok(_tem(ev, "assassinato"), "assassinato furtivo")
	A.ok(not e.alive, "morto com um golpe")
	return true


func test_arqueiro_flechas(A) -> bool:
	var w = _novo(A)
	_so(w, "aldeia")
	var ar = null
	for a in _membros(w, "aldeia"):
		if a.type != "arqueiro":
			a.alive = false
		elif ar == null:
			ar = a
	Mundo.teleportar(w, ar.x, ar.z - 11.0, 0.0)
	var ev: Array = A.run(w, 8.0)
	A.ok(_tem(ev, "projetil", "tipo", "flecha"), "arqueiro atira")
	A.ok(_tem(ev, "projetilAcerta", "defendido", false), "flecha acerta quem fica parado")
	var p = w.player
	p.hp = p.maxHp
	A.run(w, 1.5)
	p.hp = p.maxHp
	w.lock = ar.id
	ev = A.run(w, 8.0, func(_w, _i): return A.press("block"))
	var ac: Array = A.de_tipo(ev, "projetilAcerta")
	var todas := not ac.is_empty()
	for x in ac:
		todas = todas and x.defendido
	A.ok(todas, "guarda erguida (de frente) defende a flecha (%d)" % ac.size())
	return true


func test_shinobi_mestre_comandante(A) -> bool:
	var w = _novo(A, 11)
	_so(w, "bambu")
	var E = _enc("bambu")
	Mundo.teleportar(w, E.x, E.z - 12.0, 0.0)
	var ev: Array = A.run(w, 30.0, func(_w, _i): return A.press("block"))
	A.ok(_tem(ev, "projetil", "tipo", "kunai"), "kunai")
	A.ok(_tem(ev, "fumaca") and _tem(ev, "reaparece"), "some na fumaça e reaparece")

	w = _novo(A, 5)
	_so(w, "gruta")
	var m = null
	for a in w.actors:
		if a.type == "mestre":
			m = a
	Mundo.teleportar(w, m.x + 7.0, m.z, -PI / 2.0)
	ev = A.run(w, 20.0, func(_w, _i): return A.press("block"))
	A.ok(_tem(ev, "projetil", "tipo", "onda"), "lâmina fantasma")
	A.ok(_tem(ev, "chefe", "mini", true), "anúncio do mini chefe")

	w = _novo(A, 3)
	_so(w, "acampamento")
	var c = null
	for a in _membros(w, "acampamento"):
		if a.type != "comandante":
			a.alive = false
		else:
			c = a
	Mundo.teleportar(w, c.x, c.z - 3.2, 0.0)
	ev = A.run(w, 14.0)
	A.ok(_tem(ev, "golpeChao"), "golpe no chão")
	c.hp = c.maxHp * 0.4
	ev = A.run(w, 3.0)
	A.ok(_tem(ev, "grito") and A.de_tipo(ev, "reforco").size() == 2, "chama 2 reforços")
	return true


func test_recompensa_e_santuario(A) -> bool:
	var w = _novo(A, 9)
	_so(w, "ronin")
	var p = w.player
	var r = null
	for a in w.actors:
		if a.type == "ronin":
			r = a
	Mundo.teleportar(w, r.x, r.z - 4.0, 0.0)
	A.run(w, 0.3)
	r.hp = 1.0
	r.posture = 0.0
	var ev := []
	for k in 40:
		if not r.alive:
			break
		ev.append_array(A.run(w, 0.5, func(_w, i): return A.press("light") if i == 0 else Sim.emptyInput()))
	A.ok(not r.alive, "ronin vencido")
	ev.append_array(A.run(w, 0.5))
	var rec = null
	for e in ev:
		if e.type == "recompensa":
			rec = e
	A.ok(rec != null and rec.item == "salgueiro", "recompensa no chão")
	A.ok(not Equip.tem(p.inv, "salgueiro"), "não vai sozinha para o inventário")
	if rec != null:
		Mundo.teleportar(w, rec.x, rec.z, 0.0)
		ev = _interagir(A, w)
		A.ok(_tem(ev, "pegou", "item", "salgueiro"), "pega à mão")
		A.ok(Equip.tem(p.inv, "salgueiro"), "no inventário")
	var s = null
	for k in w.jornada.santuarios:
		if k.id == "santuarioPonte":
			s = k
	A.run(w, 1.0)
	Mundo.teleportar(w, s.x + 1.2, s.z, 0.0)
	p.hp = 40.0
	ev = _interagir(A, w)
	A.ok(_tem(ev, "descanso", "novo", true), "acende o santuário")
	A.ok(p.hp == p.maxHp, "cura")
	A.ok(w.jornada.checkpoint == "santuarioPonte", "vira ponto de retorno")
	return true


func test_morte_e_retorno(A) -> bool:
	var w = _novo(A, 9)
	var p = w.player
	for a in _membros(w, "ronin"):
		a.alive = false
	A.run(w, 0.2)
	var s = null
	for k in w.jornada.santuarios:
		if k.id == "santuarioPonte":
			s = k
	Mundo.teleportar(w, s.x + 1.2, s.z, 0.0)
	_interagir(A, w)
	A.ok(w.jornada.checkpoint == "santuarioPonte", "descansou na ponte")
	var E = _enc("clareira")
	Mundo.teleportar(w, E.x, E.z, 0.0)
	_membros(w, "clareira")[0].hp -= 1.0
	A.run(w, 1.0)
	p.hp = 1.0
	var ev: Array = A.run(w, 12.0)
	A.ok(_tem(ev, "morte") and _tem(ev, "renascer"), "morre e renasce")
	A.ok(p.alive and p.hp == p.maxHp, "volta inteiro")
	A.ok(Vector2(p.x - s.x, p.z - s.z).length() < 4.0, "no santuário da ponte")
	var ronin = null
	for k in w.jornada.encontros:
		if k.def.id == "ronin":
			ronin = k
	A.ok(ronin.vencido, "o vencido continua vencido")
	var repostos := 0
	for a in _membros(w, "clareira"):
		if a.alive and a.dormente:
			repostos += 1
	A.ok(repostos == E.inimigos.size(), "a clareira volta inteira, dormindo (%d)" % repostos)
	return true
