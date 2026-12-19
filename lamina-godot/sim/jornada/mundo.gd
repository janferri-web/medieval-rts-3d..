# Jornada: o mundo semiaberto sobre a mesma simulação de combate da arena
# (porte de coroas/src/lamina/jornada/mundo.js).
#   - terreno da região (colisão com troncos, pedras, paredes e células bloqueadas);
#   - encontros: inimigos dormentes em casa, acordam com a aproximação (o grupo todo), voltam se o
#     jogador foge e recuperam a vida; quem for pego dormindo pelas costas é assassinado;
#   - chefes com recompensa no chão, itens, santuários (cura, retorno, repõe encontros), locais,
#     morte → volta ao último santuário; projéteis dos inimigos.
# `y` da simulação continua relativo ao chão local; o terreno dá a altura absoluta.
#
# Estado em w.jornada (mesmas chaves do JS): regiao, T, encontros [{def, vencido, acordado, anunciado, ids}],
# itens [{id, item, x, z, qtd, pego, recompensa?}], santuarios [{id, x, z, rot, aceso}], checkpoint,
# descobertos {n: true} (Set do JS), local, projeteis, prompt {tipo, texto, id, bloqueado} | null,
# morteT, mortes, chefe, proxProj, vencidos [id], nav.
extends RefCounted

const U = preload("res://sim/util.gd")
const EquipD = preload("res://sim/jornada/dados/equipamentos.gd")
const Inim = preload("res://sim/jornada/dados/inimigos.gd")
const Equip = preload("res://sim/jornada/equipamento.gd")
const Terreno = preload("res://sim/jornada/terreno.gd")
const Nav = preload("res://sim/jornada/navegacao.gd")

const PERSEGUE := {"enter": true, "approach": true, "circle": true, "idle": true}
const RAIO_ACORDA := {"arqueiro": 1.3, "shinobi": 1.1, "morto": 1.39}
const LIVRE := {"idle": true, "move": true, "block": true}

static var _golpes: Dictionary = {}
static var _perto: Dictionary = {"o": [], "s": []}


static func _wrap(a: float) -> float:
	while a > PI:
		a -= PI * 2.0
	while a < -PI:
		a += PI * 2.0
	return a


# ------------------------------------------------------------------------------- técnicas
## Golpes liberados pelas técnicas aprendidas (pergaminhos): {golpe: true}, sempre com "S".
static func golpesDe(inv) -> Dictionary:
	var ks: Array = inv.tecnicas.keys()
	ks.sort()
	var k := ",".join(PackedStringArray(ks))
	var s = _golpes.get(k)
	if s == null:
		s = {}
		for id in inv.tecnicas:
			var t = EquipD.TECNICAS.get(id)
			if t != null:
				for g in t.get("golpes", []):
					s[g] = true
		s["S"] = true
		_golpes[k] = s
	return s


# ------------------------------------------------------------------------------- montagem
## Prepara o mundo `w` (já criado por createWorld) para a jornada na região `R` (sim/regiao.gd).
static func iniciarJornada(w, R, api) -> Dictionary:
	var T = R.terreno
	w.map = {"radius": INF, "obstacles": [], "gates": [], "terreno": T}
	w.waves = []
	w.rules = {"folego": true, "tecnicas": true}
	if R.get("nav") == null:
		R.nav = Nav.new(T)
	var itens := []
	for i in R.itens:
		var c: Dictionary = i.duplicate()
		c.qtd = int(i.get("qtd", 1))
		c.pego = false
		itens.append(c)
	var sants := []
	for s in R.santuarios:
		var c: Dictionary = s.duplicate()
		c.aceso = s.id == R.inicio.santuario
		sants.append(c)
	var J := {
		"regiao": R, "T": T, "encontros": [], "itens": itens, "santuarios": sants,
		"checkpoint": R.inicio.santuario, "descobertos": {}, "local": null, "projeteis": [], "prompt": null,
		"morteT": -1.0, "mortes": 0, "chefe": null, "proxProj": 1, "vencidos": [], "nav": R.nav,
	}
	w.jornada = J
	var p = w.player
	p.x = R.inicio.x
	p.z = R.inicio.z
	p.yaw = R.inicio.yaw
	p.okx = p.x
	p.okz = p.z
	p.inv = Equip.novoInventario()
	for enc in R.encontros:
		J.encontros.append({"def": enc, "vencido": false, "acordado": false, "anunciado": false, "ids": []})
	for E in J.encontros:
		povoar(w, E, api)
	return J


## Procura um ponto livre perto de (x, z) (o terreno pode bloquear a posição pedida).
static func livre(T, x: float, z: float) -> Array:
	if not T.bloqueado(x, z):
		return [x, z]
	var r := 0.5
	while r < 6.0:
		for k in 12:
			var a := (k / 12.0) * PI * 2.0
			var px := x + sin(a) * r
			var pz := z + cos(a) * r
			if not T.bloqueado(px, pz):
				return [px, pz]
		r += 0.5
	return [x, z]


static func criarInimigo(w, tipo: String, x: float, z: float, yaw: float, api, extra: Dictionary) -> Dictionary:
	var F = api.FOES.get(tipo)
	assert(F != null, "inimigo desconhecido: " + tipo)
	var q := livre(w.jornada.T, x, z)
	x = q[0]
	z = q[1]
	var cd: float = 1.0 + w.rand.r() * 1.5
	var dir := -1.0 if w.rand.r() < 0.5 else 1.0
	var o := {
		"team": "enemy", "type": tipo, "x": x, "z": z, "yaw": yaw, "hp": F.hp, "maxHp": F.hp, "maxPosture": F.posture, "radius": F.radius * F.scale, "F": F,
		"state": "idle", "cooldown": cd, "circleDir": dir, "okx": x, "okz": z,
		"casa": {"x": x, "z": z, "yaw": yaw},
	}
	for k in extra:
		o[k] = extra[k]
	return api.addActor(w, o)


static func povoar(w, E, api) -> void:
	var d = E.def
	E.ids = []
	E.acordado = false
	var i := 0
	for ini in d.inimigos:
		var yaw: float
		if ini.size() > 3 and ini[3] != null:
			yaw = ini[3]
		else:
			yaw = (w.rand.r() - 0.5) * PI * 2.0
		var a := criarInimigo(w, ini[0], d.x + ini[1], d.z + ini[2], yaw, api, {"dormente": true, "enc": d.id, "ordem": i})
		E.ids.append(a.id)
		i += 1


static func _encontro(w, id):
	for k in w.jornada.encontros:
		if k.def.id == id:
			return k
	return null


## Reforço chamado no meio da luta (já acordado).
static func reforco(w, e, tipo: String, x: float, z: float, api) -> Dictionary:
	var a := criarInimigo(w, tipo, x, z, api.yawTo({"x": x, "z": z}, w.player), api, {"enc": e.get("enc"), "reforco": true})
	api.setState(a, "enter")
	a.enterT = 0.6
	var E = _encontro(w, e.get("enc"))
	if E != null:
		E.ids.append(a.id)
	w.events.append({"type": "reforco", "who": a.id, "x": a.x, "z": a.z})
	return a


static func membros(w, E) -> Array:
	var out := []
	var id = E.def.id
	for a in w.actors:
		if a.get("enc") == id and a.team == "enemy":
			out.append(a)
	return out


static func acordar(w, E, api) -> void:
	if E.acordado:
		return
	E.acordado = true
	var i := 0
	for a in membros(w, E):
		if not a.alive:
			continue
		a.dormente = false
		a.voltando = false
		if a.state == "idle" or a.state == "circle":
			api.setState(a, "enter")
			a.enterT = 0.45 + i * 0.3
			i += 1
		a.cooldown = maxf(a.cooldown, 0.6 + w.rand.r())
		if a.F.get("boss"):
			w.jornada.chefe = a.id
			if not E.anunciado:
				E.anunciado = true
				w.events.append({"type": "chefe", "who": a.id, "nome": Inim.TITULOS.get(a.type, a.F.name), "mini": U.truthy(a.F.get("mini")), "regiao": E.def.get("chefe") == "regiao"})
	w.events.append({"type": "encontro", "id": E.def.id, "nome": E.def.get("nome")})


static func voltar(w, E) -> void:
	if not E.acordado:
		return
	E.acordado = false
	var ms := membros(w, E)
	for a in ms:
		if not a.alive:
			continue
		a.voltando = true
		a.move = null
		a.red = false
		a.glint = false
		a.hidden = false
	if w.jornada.chefe != null:
		for a in ms:
			if a.id == w.jornada.chefe:
				w.jornada.chefe = null
				break
	w.events.append({"type": "desistem", "id": E.def.id})


## Repõe os encontros não vencidos (descanso no santuário ou morte); some com os corpos.
static func reporEncontros(w, api) -> void:
	var J = w.jornada
	var fora := {}
	for E in J.encontros:
		if E.vencido:
			continue
		for a in membros(w, E):
			fora[a.id] = true
	for a in w.actors:
		if a.team == "enemy" and not a.alive:
			fora[a.id] = true
	if not fora.is_empty():
		var keep := []
		for a in w.actors:
			if not fora.has(a.id):
				keep.append(a)
		w.actors = keep
		w.events.append({"type": "removidos", "ids": fora.keys()})
	for E in J.encontros:
		if not E.vencido:
			povoar(w, E, api)
	J.chefe = null
	J.projeteis.clear()
	w.lock = null


# ------------------------------------------------------------------------------- por inimigo
## Segue o caminho da grade até (tx, tz) quando a linha reta está fechada. true = contornando.
static func contornar(w, e, tx: float, tz: float, vel: float, dt: float, api) -> bool:
	var nav = w.jornada.nav
	if nav.linha(e.x, e.z, tx, tz):
		e.rota = null
		return false
	var r = e.get("rota")
	if r == null or w.t - r.t > 0.8 or U.hypot(r.tx - tx, r.tz - tz) > 2.5:
		var pts = nav.caminho(e.x, e.z, tx, tz, 60000)
		r = {"pts": pts, "i": 0, "t": w.t, "tx": tx, "tz": tz} if pts != null else null
		e.rota = r
		if r == null:
			return false
	var x: float = r.pts[r.i][0]
	var z: float = r.pts[r.i][1]
	while r.i < r.pts.size() - 1 and (U.hypot(x - e.x, z - e.z) < 0.6 or nav.linha(e.x, e.z, r.pts[r.i + 1][0], r.pts[r.i + 1][1])):
		r.i += 1
		x = r.pts[r.i][0]
		z = r.pts[r.i][1]
	var yaw := atan2(x - e.x, z - e.z)
	api.accelerate(e, sin(yaw) * vel, cos(yaw) * vel, 20.0, dt)
	e.yaw = api.turnTo(e.yaw, yaw, 8.0 * dt)
	return true


## Até onde quem dorme percebe o jogador: à frente vê de longe; pelas costas só ouve quem corre ou
## chega muito perto (andando devagar dá para chegar e assassinar).
static func raioPercepcao(a, p, rEnc: float) -> float:
	var r: float = rEnc * 0.72 * RAIO_ACORDA.get(a.type, 1.0)
	if a.F.get("guardiao"):
		return r  # guardião de posto vigia em volta: quem chega perto é atacado, de frente ou de costas
	var ang := absf(_wrap(atan2(p.x - a.x, p.z - a.z) - a.yaw))
	var spr: bool = U.truthy(p.get("sprinting"))
	if ang < 1.2:
		return r * (1.25 if spr else 1.0)
	var v := U.hypot(p.vx, p.vz)
	if spr:
		return r * 0.6
	return minf(r * 0.35, 4.0) if v > 2.6 else 1.1


## Chamado antes do cérebro/estado comum. true = este quadro já foi resolvido aqui.
static func jornadaInimigo(w, e, dt: float, api) -> bool:
	var p = w.player
	var T = w.jornada.T
	e.separado = separados(T, e, p)
	if e.get("dormente"):
		api.damp(e, dt, 10.0)
		e.yaw = api.turnTo(e.yaw, e.casa.yaw + sin(w.t * 0.28 + e.id * 1.7) * 1.3, 0.5 * dt)
		if e.state != "idle" and e.state != "circle":
			return false
		return true
	if e.get("voltando"):
		var dx: float = e.casa.x - e.x
		var dz: float = e.casa.z - e.z
		var d := U.hypot(dx, dz)
		var guardiao := U.truthy(e.F.get("guardiao"))
		if not guardiao:
			e.hp = minf(e.maxHp, e.hp + e.maxHp * 0.3 * dt)
		e.posture = maxf(0.0, e.posture - e.maxPosture * 0.5 * dt)
		if d < 0.8:
			e.voltando = false
			e.dormente = true
			if not guardiao:
				e.hp = e.maxHp
			else:
				e.yaw = e.casa.yaw  # guardião retoma a vigia na direção do posto
			e.posture = 0.0
			e.vx = 0.0
			e.vz = 0.0
			if e.state != "idle":
				api.setState(e, "idle")
			return true
		var yaw := atan2(dx, dz)
		var s := minf(e.F.run * 0.75, d * 2.0)
		if not contornar(w, e, e.casa.x, e.casa.z, s, dt, api):
			api.accelerate(e, sin(yaw) * s, cos(yaw) * s, 18.0, dt)
			e.yaw = api.turnTo(e.yaw, yaw, 6.0 * dt)
		if e.state != "enter":
			api.setState(e, "enter")
		e.st = 0.0
		return true
	var lim := 7.0 if (e.state == "circle" or e.state == "idle") else 2.2
	var ddx: float = e.x - p.x
	var ddz: float = e.z - p.z
	if p.alive and PERSEGUE.has(e.state) and not e.get("hidden") and ddx * ddx + ddz * ddz > lim * lim and not e.F.get("tiro"):
		if contornar(w, e, p.x, p.z, e.F.run * 0.85, dt, api):
			if e.state == "idle":
				api.setState(e, "enter")
			return true
	return false


## Existe um desnível intransponível (penhasco) entre os dois?
static func separados(T, a, b) -> bool:
	if T == null:
		return false
	var d := U.hypot(a.x - b.x, a.z - b.z)
	return absf(T.alturaEm(a.x, a.z) - T.alturaEm(b.x, b.z)) > 0.95 * d + 0.9


## Antes de um golpe do jogador acertar: assassinato furtivo, e o grupo acorda.
static func antesDoGolpe(w, p, e, m, api):
	if not e.get("dormente") and not e.get("voltando"):
		return m
	var E = _encontro(w, e.get("enc"))
	var costas := absf(_wrap(e.yaw - api.yawTo(p, e))) < 1.25
	var dormia: bool = U.truthy(e.get("dormente"))
	if E != null:
		acordar(w, E, api)
	if dormia and costas and not e.F.get("boss"):
		w.events.append({"type": "assassinato", "who": e.id, "by": p.id, "x": e.x, "z": e.z})
		w.stats.assassinatos = w.stats.get("assassinatos", 0) + 1
		return U.spread(m, {"dmg": 9999.0, "post": 9999.0})
	return U.spread(m, {"dmg": m.dmg * 1.5})


# ------------------------------------------------------------------------------- projéteis
## Lança um projétil inimigo (flecha, kunai, lâmina fantasma): o = {tipo, yaw, vel, dmg, y?, red?, knock?, largura?, alcance?}.
static func lancar(w, e, o: Dictionary):
	var J = w.jornada
	if J == null:
		return null
	var pr := {
		"id": J.proxProj, "dono": e.id, "tipo": o.tipo, "x": e.x + sin(o.yaw) * 0.6, "z": e.z + cos(o.yaw) * 0.6, "y": o.get("y", 1.3),
		"yaw": o.yaw, "vel": o.vel, "dmg": o.dmg, "red": U.truthy(o.get("red")), "knock": U.truthy(o.get("knock")), "largura": o.get("largura", 0.12),
		"alcance": o.get("alcance", 30.0), "dist": 0.0, "t": 0.0, "passou": false,
		"y0": e.get("y", 0.0) + J.T.alturaEm(e.x, e.z),
	}
	J.proxProj += 1
	J.projeteis.append(pr)
	w.events.append({"type": "projetil", "id": pr.id, "tipo": pr.tipo, "who": e.id, "x": pr.x, "z": pr.z, "yaw": pr.yaw})
	return pr


static func atualizarProjeteis(w, dt: float, api) -> void:
	var J = w.jornada
	var T = J.T
	var p = w.player
	if J.projeteis.is_empty():
		return
	var keep := []
	for pr in J.projeteis:
		var px: float = pr.x
		var pz: float = pr.z
		var step: float = pr.vel * dt
		pr.x += sin(pr.yaw) * step
		pr.z += cos(pr.yaw) * step
		pr.dist += step
		pr.t += dt
		var fim: bool = pr.dist > pr.alcance
		if not fim and pr.tipo != "onda":
			T.perto(pr.x, pr.z, _perto)
			for o in _perto.o:
				if (o.get("h") == null or o.h > 1.2) and (pr.x - o.x) * (pr.x - o.x) + (pr.z - o.z) * (pr.z - o.z) < o.r * o.r:
					fim = true
			for s in _perto.s:
				if Terreno.segDist(pr.x, pr.z, s.x1, s.z1, s.x2, s.z2).d < s.r:
					fim = true
			if T.alturaEm(pr.x, pr.z) > pr.y0 + pr.y + 0.2:
				fim = true
			if fim:
				w.events.append({"type": "projetilBate", "id": pr.id, "tipo": pr.tipo, "x": pr.x, "z": pr.z})
		if not fim and p.alive and not pr.passou:
			var dd: float = Terreno.segDist(p.x, p.z, px, pz, pr.x, pr.z).d
			var alto: bool = p.y > 1.1 if pr.tipo == "onda" else p.y > 0.9
			if dd < p.radius + pr.largura and not alto and not separados(T, p, pr):
				var from := {"id": pr.dono, "x": p.x - sin(pr.yaw) * 2.0, "z": p.z - cos(pr.yaw) * 2.0, "F": {"boss": false}, "posture": 0.0}
				var hp0: float = p.hp
				var st0: String = p.state
				api.enemyHitsPlayer(w, from, {"dmg": pr.dmg, "proj": true, "red": pr.red, "knock": pr.knock})
				if p.hp == hp0 and p.state == st0 and p.iframes > 0.0:
					pr.passou = true
				else:
					fim = true
				w.events.append({"type": "projetilAcerta", "id": pr.id, "tipo": pr.tipo, "x": pr.x, "z": pr.z, "defendido": st0 == "block" and (p.state == "block" or p.state == "guardBroken")})
		if not fim:
			keep.append(pr)
	if keep.size() != J.projeteis.size():
		J.projeteis = keep


# ------------------------------------------------------------------------------- por quadro
static func jornadaMundo(w, dt: float, api, input) -> void:
	var J = w.jornada
	var p = w.player
	atualizarProjeteis(w, dt, api)

	for E in J.encontros:
		if E.vencido:
			continue
		var d = E.def
		var ms := membros(w, E)
		var vivos := []
		for a in ms:
			if a.alive:
				vivos.append(a)
		if vivos.is_empty() and not ms.is_empty():
			E.vencido = true
			E.acordado = false
			J.vencidos.append(d.id)
			for a in ms:
				if a.id == J.chefe:
					J.chefe = null
					break
			w.events.append({"type": "encontroVencido", "id": d.id, "nome": d.get("nome"), "chefe": d.get("chefe")})
			if d.get("recompensa") != null:
				var b = ms[ms.size() - 1]
				for a in ms:
					if a.F.get("boss"):
						b = a
						break
				var it := {"id": "rec_" + d.id, "item": d.recompensa, "qtd": 1, "x": b.x, "z": b.z, "pego": false, "recompensa": true}
				J.itens.append(it)
				var def = Equip.itemDef(d.recompensa)
				w.events.append({"type": "recompensa", "item": d.recompensa, "nome": def.nome if def != null else null, "x": b.x, "z": b.z})
			if d.get("chefe") == "regiao":
				w.events.append({"type": "regiaoVencida", "nome": J.regiao.nome})
			continue
		if not p.alive:
			voltar(w, E)
			continue
		var dc := U.hypot(p.x - d.x, p.z - d.z)
		if not E.acordado:
			for a in vivos:
				if not a.get("dormente"):
					continue
				var da := U.hypot(p.x - a.x, p.z - a.z)
				if a.hp < a.maxHp or (da < raioPercepcao(a, p, d.r) and not separados(J.T, a, p)):
					acordar(w, E, api)
					break
		elif d.has("raioCaca"):
			# guardião de posto: desiste quando o herói ou algum deles passa de raioCaca do posto
			var longe := dc > float(d.raioCaca)
			for a in vivos:
				if U.hypot(a.x - d.x, a.z - d.z) > float(d.raioCaca):
					longe = true
			if longe:
				voltar(w, E)
		elif dc > d.r + (30.0 if d.get("chefe") else 38.0):
			voltar(w, E)

	if not p.alive:
		if J.morteT < 0.0:
			J.morteT = 0.0
			J.mortes += 1
			w.events.append({"type": "morte"})
		J.morteT += dt
		if J.morteT > 4.0:
			renascer(w, api)
		return

	var local = null
	for L in J.regiao.locais:
		if (p.x - L.x) * (p.x - L.x) + (p.z - L.z) * (p.z - L.z) < L.r * L.r:
			local = L
			if not J.descobertos.has(L.n):
				J.descobertos[L.n] = true
				w.events.append({"type": "local", "n": L.n, "nome": L.nome})
	J.local = local.nome if local != null else null

	var alvo = null
	var bd := INF
	for it in J.itens:
		if it.pego:
			continue
		var dd := U.hypot(p.x - it.x, p.z - it.z)
		if dd < 1.8 and dd < bd:
			bd = dd
			var def = Equip.itemDef(it.item)
			var nome = def.get("nome", it.item) if def != null else it.item
			alvo = {"tipo": "item", "ref": it, "texto": ("Ler pergaminho: " if def != null and def.kind == "tecnica" else "Pegar ") + str(nome)}
	for s in J.santuarios:
		var dd := U.hypot(p.x - s.x, p.z - s.z)
		if dd < 2.6 and dd < bd:
			bd = dd
			alvo = {"tipo": "santuario", "ref": s, "texto": "Descansar no santuário" if s.aceso else "Acender o santuário"}
	var emCombate := false
	for E in J.encontros:
		if E.acordado:
			emCombate = true
			break
	if alvo != null and alvo.tipo == "santuario" and emCombate:
		alvo = U.spread(alvo, {"bloqueado": true, "texto": "Inimigos por perto"})
	J.prompt = {"tipo": alvo.tipo, "texto": alvo.texto, "id": alvo.ref.id, "bloqueado": U.truthy(alvo.get("bloqueado"))} if alvo != null else null
	if input != null and input.get("interact") and alvo != null and not alvo.get("bloqueado") and LIVRE.has(p.state):
		if alvo.tipo == "item":
			pegar(w, alvo.ref, api)
		else:
			descansar(w, alvo.ref, api)


static func pegar(w, it, api) -> void:
	var p = w.player
	it.pego = true
	var def = Equip.guardar(p.inv, it.item, int(it.qtd))
	api.setState(p, "pegar")
	p.vx = 0.0
	p.vz = 0.0
	w.events.append({"type": "pegou", "item": it.item, "qtd": it.qtd, "nome": def.get("nome") if def != null else null, "kind": def.kind if def != null else null, "raridade": def.get("raridade") if def != null else null, "recompensa": U.truthy(it.get("recompensa")), "x": it.x, "z": it.z})
	if def != null and def.kind == "tecnica":
		w.events.append({"type": "aprendeu", "id": it.item, "nome": def.get("nome"), "descricao": def.get("descricao")})


static func descansar(w, s, api) -> void:
	var J = w.jornada
	var p = w.player
	var novo: bool = not s.aceso
	s.aceso = true
	J.checkpoint = s.id
	p.hp = p.maxHp
	p.posture = 0.0
	p.stamina = p.get("maxStamina", p.get("stamina"))
	p.focus = maxf(p.focus, 1.0)
	p.poison = null
	api.setState(p, "descanso")
	p.vx = 0.0
	p.vz = 0.0
	reporEncontros(w, api)
	w.events.append({"type": "descanso", "id": s.id, "novo": novo, "x": s.x, "z": s.z})


static func renascer(w, api) -> void:
	var J = w.jornada
	var p = w.player
	# sem santuário (ex.: a Mata Sem Volta, que só tem Pedras de Descanso): renasce no início da região
	var s = J.santuarios[0] if J.santuarios.size() > 0 else {"id": "inicio", "x": J.regiao.inicio.x, "z": J.regiao.inicio.z, "rot": J.regiao.inicio.get("yaw", 0.0)}
	for k in J.santuarios:
		if k.id == J.checkpoint:
			s = k
			break
	var a: float = s.get("rot", 0.0)
	var q := livre(J.T, s.x + sin(a) * 2.2, s.z + cos(a) * 2.2)
	var x: float = q[0]
	var z: float = q[1]
	var o := {
		"x": x, "z": z, "y": 0.0, "vx": 0.0, "vy": 0.0, "vz": 0.0, "kx": 0.0, "kz": 0.0, "okx": x, "okz": z, "yaw": a,
		"hp": p.maxHp, "alive": true, "posture": 0.0, "stamina": p.get("maxStamina", p.get("stamina")), "focus": maxf(p.focus, 1.0), "iframes": 1.2,
		"move": null, "buffer": null, "poison": null, "ghost": false,
	}
	for k in o:
		p[k] = o[k]
	api.setState(p, "idle")
	J.morteT = -1.0
	reporEncontros(w, api)
	w.events.append({"type": "renascer", "id": s.id, "x": x, "z": z})


## Testes/depuração: pula para um ponto (ajustado para o mais perto livre).
static func teleportar(w, x: float, z: float, yaw: float = 0.0) -> void:
	var p = w.player
	var q := livre(w.jornada.T, x, z)
	var o := {"x": q[0], "z": q[1], "okx": q[0], "okz": q[1], "yaw": yaw, "vx": 0.0, "vz": 0.0, "kx": 0.0, "kz": 0.0, "y": 0.0, "vy": 0.0}
	for k in o:
		p[k] = o[k]
