# Equipamento da jornada (porte de coroas/src/lamina/jornada/equipamento.js): peso, comprimento e
# equilíbrio de cada arma viram tempos de golpe, fôlego, impacto e mobilidade (curvas em BALANCO);
# carga total; inventário (guardar, comparar, equipar). Sem renderização.
#
# Inventário (Dictionary, mesmas chaves do JS):
#   {itens: [{uid, id}], proximo, equip: {arma, secundaria, armadura}, tecnicas: {id: true} (Set do JS),
#    moedas, ervas, novos: [id]}
extends RefCounted

const ArmasD = preload("res://sim/jornada/dados/armas.gd")
const EquipD = preload("res://sim/jornada/dados/equipamentos.gd")
const BalD = preload("res://sim/jornada/dados/balanco.gd")
const U = preload("res://sim/util.gd")

static var _derive_cache: Dictionary = {}


static func BALANCO() -> Dictionary:
	return BalD.BALANCO


## Fôlego: custos base por golpe e por ação.
static func FOLEGO() -> Dictionary:
	return BalD.FOLEGO


## Curva linear por partes: pts = [[x, y], ...] em ordem crescente de x.
static func curva(pts: Array, x: float) -> float:
	if x <= pts[0][0]:
		return pts[0][1]
	for i in range(1, pts.size()):
		var x1: float = pts[i][0]
		var y1: float = pts[i][1]
		if x <= x1:
			var x0: float = pts[i - 1][0]
			var y0: float = pts[i - 1][1]
			return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0)
	return pts[pts.size() - 1][1]


static func _momento(a) -> float:
	return a.peso * pow(a.comprimento * (0.5 + a.equilibrio), 2.0)


## Estatísticas derivadas de uma arma (com as curvas).
static func derivar(arma: Dictionary) -> Dictionary:
	var B: Dictionary = BalD.BALANCO
	var inercia := _momento(arma) / _momento(B.referencia)
	var preparo := curva(B.preparo, inercia)
	var recuperacao := curva(B.recuperacao, inercia)
	var folego := curva(B.folego, inercia)
	return {
		"arma": arma,
		"inercia": inercia,
		"preparo": preparo,
		"recuperacao": recuperacao,
		"folego": folego,
		"avanco": curva(B.avanco, inercia),
		"interrompe": curva(B.interrompe, inercia) * arma.impacto,
		"dano": arma.dano / 12.0,
		"postura": arma.postura / 9.0,
		"alcance": arma.alcance / 2.35,
		"arco": arma.arco / 120.0,
		"velocidade": 1.0 / (0.45 * preparo + 0.55 * recuperacao),
		"passo": curva(B.armaPasso, arma.peso),
	}


static func armaDerivada(id: String) -> Dictionary:
	var d = _derive_cache.get(id)
	if d == null:
		d = derivar(ArmasD.ARMAS[id])
		_derive_cache[id] = d
	return d


## Um golpe base adaptado à arma: tempos, dano, postura, alcance, arco, impacto, fôlego.
static func golpeComArma(d: Dictionary, key: String, base: Dictionary) -> Dictionary:
	var A: Dictionary = d.arma
	var src: Dictionary = base
	var duas: bool = A.get("golpes") == "duas" and ArmasD.GOLPES_DUAS.has(key)
	if duas:
		src = ArmasD.GOLPES_DUAS[key]
	var prep: float = d.preparo
	var rec: float = d.recuperacao
	var hit: float = src.hit * prep
	var m: Dictionary = src.duplicate()
	m.hit = hit
	m.dur = hit + (src.dur - src.hit) * rec
	m.cancel = hit + (src.cancel - src.hit) * rec
	m.dmg = src.dmg * (A.dano / 8.0 if duas else d.dano)
	m.post = src.post * (A.postura / 7.0 if duas else d.postura)
	m.range = src.range * (A.alcance / 2.15 if duas else d.alcance)
	m.arc = minf(360.0, src.arc * (1.0 if src.arc >= 360.0 else d.arco))
	m.push = src.push * d.interrompe
	m.lunge = src.lunge * d.avanco
	m.lungeT = [src.lungeT[0] * prep, src.lungeT[1] * prep]
	m.stop = src.stop * (0.7 + 0.3 * d.interrompe)
	m.folego = BalD.FOLEGO.golpes.get(key, 10.0) * d.folego
	m.arma = A.id
	if src.get("hits") != null:
		var hs := []
		for h in src.hits:
			var hh: Dictionary = h.duplicate()
			hh.t = h.t * prep
			hh.dmg = h.dmg * (m.dmg / src.dmg)
			hh.post = h.post * (m.post / src.post)
			if h.get("range"):
				hh.range = h.range * (m.range / src.range)
			hs.append(hh)
		m.hits = hs
	if src.get("leap") != null:
		var lp: Dictionary = src.leap.duplicate()
		lp.t0 = src.leap.t0 * prep
		lp.t1 = src.leap.t1 * prep
		m.leap = lp
	if src.get("trail") != null:
		m.trail = [src.trail[0] * prep, src.trail[1] * prep]
	if A.get("tipo") == "odachi" or A.get("tipo") == "katanaPesada":
		m.heavyArmor = true
	return m


## Golpe especial da arma (segurar defesa + △). null se a arma não tem.
static func especialDaArma(d: Dictionary):
	var esp = d.arma.get("especial")
	if esp == null:
		return null
	var e = ArmasD.ESPECIAIS.get(esp.id)
	if e == null:
		return null
	var arma2: Dictionary = d.arma.duplicate()
	arma2.golpes = "katana"
	var d2: Dictionary = d.duplicate()
	d2.arma = arma2
	var m := golpeComArma(d2, "especial", e)
	m.folego = e.fol * sqrt(d.folego)
	m.especial = esp.id
	return m


# ------------------------------------------------------------------------------- inventário
## Definição de um item ({kind, ...}) ou null.
static func itemDef(id: String):
	if ArmasD.ARMAS.has(id):
		return U.spread({"kind": "arma"}, ArmasD.ARMAS[id])
	if EquipD.ARMADURAS.has(id):
		return U.spread({"kind": "armadura"}, EquipD.ARMADURAS[id])
	if EquipD.TECNICAS.has(id):
		return U.spread({"kind": "tecnica"}, EquipD.TECNICAS[id])
	if EquipD.OUTROS.has(id):
		return U.spread({"kind": "outro"}, EquipD.OUTROS[id])
	return null


static func novoInventario() -> Dictionary:
	var tec := {}
	for k in EquipD.TECNICAS:
		var t = EquipD.TECNICAS[k]
		if t.get("inicial"):
			tec[t.id] = true
	return {
		"itens": [{"uid": 1, "id": "andarilho"}, {"uid": 2, "id": "viagem"}],
		"proximo": 3,
		"equip": {"arma": "andarilho", "secundaria": null, "armadura": "viagem"},
		"tecnicas": tec,
		"moedas": 0,
		"ervas": 0,
		"novos": [],
	}


## Guarda um item encontrado. Técnicas viram aprendizado; moedas e ervas somam. Devolve a definição ou null.
static func guardar(inv: Dictionary, id: String, qtd: int = 1):
	var def = itemDef(id)
	if def == null:
		return null
	if def.kind == "tecnica":
		inv.tecnicas[id] = true
		return def
	if def.get("moeda"):
		inv.moedas += qtd
		return def
	if id == "ervas":
		inv.ervas += qtd
		return def
	inv.itens.append({"uid": inv.proximo, "id": id})
	inv.proximo += 1
	inv.novos.append(id)
	return def


static func tem(inv: Dictionary, id: String) -> bool:
	for i in inv.itens:
		if i.id == id:
			return true
	return false


## Equipa: arma principal, secundária (slot "secundaria") ou armadura. false se não pode.
static func equipar(inv: Dictionary, id: String, slot = null) -> bool:
	var def = itemDef(id)
	if def == null or not tem(inv, id):
		return false
	if def.kind == "armadura":
		inv.equip.armadura = id
	elif def.kind == "arma":
		if slot == "secundaria":
			if inv.equip.arma == id:
				inv.equip.arma = U.nz(inv.equip.secundaria, inv.equip.arma)
			inv.equip.secundaria = null if id == inv.equip.arma else id
		else:
			if inv.equip.secundaria == id:
				inv.equip.secundaria = inv.equip.arma
			inv.equip.arma = id
	else:
		return false
	return true


static func _peso(id) -> float:
	if id == null:
		return 0.0
	if ArmasD.ARMAS.has(id):
		return ArmasD.ARMAS[id].peso
	if EquipD.ARMADURAS.has(id):
		return EquipD.ARMADURAS[id].peso
	return 0.0


## Carga: arma ativa, secundária, armadura e o que leva na bolsa (as outras armas guardadas pesam 35%).
static func carga(inv: Dictionary) -> Dictionary:
	var e = inv.equip
	var bolsa := 0.0
	for i in inv.itens:
		if i.id != e.arma and i.id != e.secundaria and i.id != e.armadura:
			bolsa += _peso(i.id) * 0.35
	var ativa: float = ArmasD.ARMAS[e.arma].peso if ArmasD.ARMAS.has(e.arma) else 0.0
	var secundaria: float = ArmasD.ARMAS[e.secundaria].peso if e.secundaria != null and ArmasD.ARMAS.has(e.secundaria) else 0.0
	var armadura: float = EquipD.ARMADURAS[e.armadura].peso if EquipD.ARMADURAS.has(e.armadura) else 0.0
	var total := ativa + secundaria + armadura + bolsa
	return {"ativa": ativa, "secundaria": secundaria, "armadura": armadura, "bolsa": bolsa, "total": total, "fracao": total / BalD.BALANCO.capacidade}


## Efeitos da carga e da arma ativa no corpo (multiplicadores).
static func mobilidade(inv: Dictionary) -> Dictionary:
	var c := carga(inv)
	var C = BalD.BALANCO.carga
	var d := armaDerivada(inv.equip.arma)
	var R = EquipD.ARMADURAS.get(inv.equip.armadura)
	return {
		"carga": c,
		"corrida": curva(C.corrida, c.fracao),
		"aceleracao": curva(C.aceleracao, c.fracao),
		"esquiva": curva(C.esquiva, c.fracao),
		"esquivaTempo": curva(C.esquivaTempo, c.fracao),
		"folego": curva(C.folego, c.fracao) * (R.get("folego", 1.0) if R != null else 1.0),
		"giro": curva(C.giro, c.fracao),
		"passoCombate": d.passo,
		"protecao": R.get("protecao", 0.0) if R != null else 0.0,
		"firmeza": R.get("firmeza", 1.0) if R != null else 1.0,
		"defesa": d.arma.defesa,
	}


## Linhas para comparar duas armas no inventário: [{nome, a, b, menor, casas}] (valor maior é melhor, exceto `menor`).
static func comparar(idA: String, idB = null) -> Array:
	var a := armaDerivada(idA)
	var b = armaDerivada(idB) if idB != null else null
	var F: Dictionary = BalD.FOLEGO
	var linhas := [
		["Dano", func(d): return d.arma.dano, false, 0],
		["Postura", func(d): return d.arma.postura, false, 0],
		["Alcance (m)", func(d): return d.arma.alcance, false, 2],
		["Velocidade", func(d): return d.velocidade * 100.0, false, 0],
		["Preparo (s)", func(d): return 0.15 * d.preparo, true, 2],
		["Recuperação (s)", func(d): return 0.27 * d.recuperacao, true, 2],
		["Fôlego por golpe", func(d): return F.golpes.L1 * d.folego, true, 0],
		["Defesa", func(d): return d.arma.defesa * 100.0, false, 0],
		["Impacto", func(d): return d.interrompe * 100.0, false, 0],
		["Peso (kg)", func(d): return d.arma.peso, true, 2],
		["Comprimento (m)", func(d): return d.arma.comprimento, false, 2],
	]
	var out := []
	for L in linhas:
		var f: Callable = L[1]
		out.append({"nome": L[0], "a": f.call(a), "b": f.call(b) if b != null else null, "menor": L[2], "casas": L[3]})
	return out
