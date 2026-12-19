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
	if temPecas(inv):
		# peças vestidas (cabeça, peito, braços, pernas) + roupa de baixo; o encaixe antigo `armadura` não pesa
		armadura = somaPecas(inv).peso
	var total := ativa + secundaria + armadura + bolsa
	return {"ativa": ativa, "secundaria": secundaria, "armadura": armadura, "bolsa": bolsa, "total": total, "fracao": total / BalD.BALANCO.capacidade}


## Efeitos da carga e da arma ativa no corpo (multiplicadores).
static func mobilidade(inv: Dictionary) -> Dictionary:
	var c := carga(inv)
	var C = BalD.BALANCO.carga
	var d := armaDerivada(inv.equip.arma)
	var R = EquipD.ARMADURAS.get(inv.equip.armadura)
	if temPecas(inv):
		return _mobilidadeComPecas(inv, c, C, d)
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


# ------------------------------------------------------------------------------- armaduras por peças
# design/gdd/armaduras-ferramentas.md. Dados: res://data/balanco/equipamento_armaduras.json (T) e
# equipamento_ferramentas.json (F). Todas as funções abaixo recebem a tabela como parâmetro opcional
# (injeção para os testes); sem ela, usam o JSON do jogo (lido uma vez).
#
# Estado no inventário (só existe depois de `iniciarPecas`; sem ele, carga e mobilidade são as do JS):
#   inv.pecas = {possui: {id: true}, equip: {cabeca, peito, bracos, pernas: id ou null}, reforco: {id: nível}}

const ARMADURAS_JSON := "res://data/balanco/equipamento_armaduras.json"
const FERRAMENTAS_JSON := "res://data/balanco/equipamento_ferramentas.json"
const PARTES := ["cabeca", "peito", "bracos", "pernas"]

static var _json_cache: Dictionary = {}


## Lê um JSON de dados (com cache). Devolve {} se o arquivo falta ou não é um objeto.
static func lerJson(caminho: String) -> Dictionary:
	if _json_cache.has(caminho):
		return _json_cache[caminho]
	var out := {}
	var f := FileAccess.open(caminho, FileAccess.READ)
	if f != null:
		var v = JSON.parse_string(f.get_as_text())
		if v is Dictionary:
			out = v
	_json_cache[caminho] = out
	return out


## Tabela das armaduras por peças (equipamento_armaduras.json).
static func tabelaArmaduras() -> Dictionary:
	return lerJson(ARMADURAS_JSON)


## Tabela das ferramentas (equipamento_ferramentas.json).
static func tabelaFerramentas() -> Dictionary:
	return lerJson(FERRAMENTAS_JSON)


static func _T(T) -> Dictionary:
	return T if T != null else tabelaArmaduras()


static func _F(F) -> Dictionary:
	return F if F != null else tabelaFerramentas()


## true se o inventário usa o sistema de peças (jornada nova). Sem isso, vale a armadura única do JS.
static func temPecas(inv: Dictionary) -> bool:
	return inv.get("pecas") is Dictionary


## Liga o sistema de peças no inventário e veste as peças iniciais da tabela. Não faz nada se já ligado.
static func iniciarPecas(inv: Dictionary, T = null) -> void:
	if temPecas(inv):
		return
	var t := _T(T)
	var eq := {}
	for p in PARTES:
		eq[p] = null
	inv.pecas = {"possui": {}, "equip": eq, "reforco": {}}
	for id in t.get("inicial", []):
		ganharPeca(inv, id, t)
		equiparPeca(inv, id, t)


## Definição de uma peça, ou null.
static func pecaDef(id, T = null):
	if id == null:
		return null
	return _T(T).get("pecas", {}).get(id)


static func possuiPeca(inv: Dictionary, id: String) -> bool:
	return temPecas(inv) and inv.pecas.possui.has(id)


## Guarda uma peça ganha (loja, missão, chefe, mestre, mapa). false se a peça não existe ou já é dele.
static func ganharPeca(inv: Dictionary, id: String, T = null) -> bool:
	if pecaDef(id, T) == null:
		return false
	iniciarPecas(inv, T)
	if inv.pecas.possui.has(id):
		return false
	inv.pecas.possui[id] = true
	return true


## Veste uma peça que ele possui, na parte dela (troca a que estava). false se não pode.
## A regra «só fora de combate» (`troca.raioCombate`) é do chamador: ver `podeTrocarPecas`.
static func equiparPeca(inv: Dictionary, id: String, T = null) -> bool:
	var def = pecaDef(id, T)
	if def == null or not possuiPeca(inv, id):
		return false
	inv.pecas.equip[def.parte] = id
	return true


## Tira a peça de uma parte (fica a roupa de baixo). false se a parte é inválida ou já está vazia.
static func desequiparPeca(inv: Dictionary, parte: String) -> bool:
	if not temPecas(inv) or not inv.pecas.equip.has(parte) or inv.pecas.equip[parte] == null:
		return false
	inv.pecas.equip[parte] = null
	return true


## Pode trocar peças? `distAcordado` = distância do inimigo acordado mais perto (INF se nenhum).
static func podeTrocarPecas(distAcordado: float, T = null) -> bool:
	return distAcordado > float(_T(T).get("troca", {}).get("raioCombate", 25.0))


## Ids dos conjuntos com as 4 partes vestidas, em ordem alfabética.
static func conjuntosCompletos(inv: Dictionary, T = null) -> Array:
	var t := _T(T)
	var out := []
	if not temPecas(inv):
		return out
	for cid in t.get("conjuntos", {}):
		var completo := true
		for p in PARTES:
			var def = pecaDef(inv.pecas.equip.get(p), t)
			if def == null or def.conjunto != cid:
				completo = false
				break
		if completo:
			out.append(cid)
	out.sort()
	return out


## Soma das peças vestidas (função pura):
## {protecao, peso (inclui a roupa de baixo), firmeza, folego, bonus: {chave: valor}, conjuntos: [ids]}.
## Proteção e bônus somam e param nos `limites`; firmeza e fôlego multiplicam e ficam na faixa dos limites.
static func somaPecas(inv: Dictionary, T = null) -> Dictionary:
	var t := _T(T)
	var L: Dictionary = t.get("limites", {})
	var Rf: Dictionary = t.get("reforco", {})
	var rP := float(Rf.get("protecaoPorNivel", 0.0))
	var rW := float(Rf.get("pesoPorNivel", 0.0))
	var prot := 0.0
	var peso := float(t.get("base", {}).get("peso", 0.0))
	var firm := 1.0
	var fol := 1.0
	var bon := {}
	if temPecas(inv):
		for p in PARTES:
			var id = inv.pecas.equip.get(p)
			var def = pecaDef(id, t)
			if def == null:
				continue
			var n := float(inv.pecas.reforco.get(id, 0))
			prot += float(def.protecao) * (1.0 + rP * n)
			peso += float(def.peso) * (1.0 + rW * n)
			firm *= float(def.get("firmeza", 1.0))
			fol *= float(def.get("folego", 1.0))
			for k in def.get("bonus", {}):
				bon[k] = float(bon.get(k, 0.0)) + float(def.bonus[k])
	var conj := conjuntosCompletos(inv, t)
	for cid in conj:
		var cb: Dictionary = t.conjuntos[cid].get("bonus", {})
		for k in cb:
			bon[k] = float(bon.get(k, 0.0)) + float(cb[k])
	var LB: Dictionary = L.get("bonus", {})
	for k in bon:
		if LB.has(k):
			bon[k] = minf(bon[k], float(LB[k]))
	var lf: Array = L.get("firmeza", [0.0, 99.0])
	var lo: Array = L.get("folego", [0.0, 99.0])
	return {
		"protecao": minf(prot, float(L.get("protecao", 1.0))),
		"peso": peso,
		"firmeza": clampf(firm, float(lf[0]), float(lf[1])),
		"folego": clampf(fol, float(lo[0]), float(lo[1])),
		"bonus": bon,
		"conjuntos": conj,
	}


## Valor de um bônus das peças vestidas (0 se nenhum). Chaves: aparoJanela, desgaste, resVeneno,
## resFrio, resFogo, areia, agua, furtivo, esquiva, postura, essenciaGanho.
static func bonusPecas(inv: Dictionary, chave: String, T = null) -> float:
	if not temPecas(inv):
		return 0.0
	return float(somaPecas(inv, T).bonus.get(chave, 0.0))


## Mobilidade com peças: as mesmas chaves da `mobilidade` do JS, com proteção, firmeza e fôlego das peças,
## a esquiva multiplicada por (1 + bônus esquiva), e mais `bonus` e `conjuntos` para o resto do jogo ler.
static func _mobilidadeComPecas(inv: Dictionary, c: Dictionary, C, d: Dictionary) -> Dictionary:
	var s := somaPecas(inv)
	return {
		"carga": c,
		"corrida": curva(C.corrida, c.fracao),
		"aceleracao": curva(C.aceleracao, c.fracao),
		"esquiva": curva(C.esquiva, c.fracao) * (1.0 + float(s.bonus.get("esquiva", 0.0))),
		"esquivaTempo": curva(C.esquivaTempo, c.fracao),
		"folego": curva(C.folego, c.fracao) * s.folego,
		"giro": curva(C.giro, c.fracao),
		"passoCombate": d.passo,
		"protecao": s.protecao,
		"firmeza": s.firmeza,
		"defesa": d.arma.defesa,
		"bonus": s.bonus,
		"conjuntos": s.conjuntos,
	}


## Converte as armaduras antigas guardadas (acolchoado, manto, couro, placas) nas peças do mapa `legado`.
## Devolve os ids das peças novas ganhas. As armaduras antigas saem da bolsa (a equipada fica como está).
static func converterLegado(inv: Dictionary, T = null) -> Array:
	var t := _T(T)
	var mapa: Dictionary = t.get("legado", {})
	iniciarPecas(inv, t)
	var ganhas := []
	var resto := []
	for i in inv.itens:
		if mapa.has(i.id) and i.id != inv.equip.armadura:
			for pid in mapa[i.id]:
				if ganharPeca(inv, pid, t):
					ganhas.append(pid)
		else:
			resto.append(i)
	inv.itens = resto
	return ganhas


# ---- reforço (proposta — confirmar com o usuário)

## Custo do próximo nível de reforço de uma peça: {material: qtd, moedas: n}, ou {} se já está no máximo
## ou a peça não existe. `raro` vira o material raro da fase da peça; moedas × `precoK` da fase.
static func custoReforco(inv: Dictionary, id: String, precoK: float = 1.0, T = null) -> Dictionary:
	var t := _T(T)
	var def = pecaDef(id, t)
	var R: Dictionary = t.get("reforco", {})
	if def == null:
		return {}
	var n := int(inv.pecas.reforco.get(id, 0)) if temPecas(inv) else 0
	var custos: Array = R.get("custo", [])
	if n >= int(R.get("niveis", 0)) or n >= custos.size():
		return {}
	var fase := str(int(t.conjuntos[def.conjunto].get("fase", 1)))
	var out := {}
	var base: Dictionary = custos[n]
	for k in base:
		if k == "moedas":
			out.moedas = int(ceil(float(base[k]) * precoK))
		elif k == "raro":
			var mat: String = R.get("raroPorFase", {}).get(fase, "ferro")
			out[mat] = int(out.get(mat, 0)) + int(base[k])
		else:
			out[k] = int(out.get(k, 0)) + int(base[k])
	return out


## Reforça uma peça que ele possui: gasta `inv.materiais` e `inv.moedas` e sobe 1 nível. false se não pode
## (peça que não é dele, nível máximo, falta de material ou de moedas): nesse caso nada é gasto.
static func reforcarPeca(inv: Dictionary, id: String, precoK: float = 1.0, T = null) -> bool:
	if not possuiPeca(inv, id):
		return false
	var custo := custoReforco(inv, id, precoK, T)
	if custo.is_empty():
		return false
	var mats: Dictionary = inv.get("materiais", {})
	for k in custo:
		var tem_: int = int(inv.get("moedas", 0)) if k == "moedas" else int(mats.get(k, 0))
		if tem_ < int(custo[k]):
			return false
	for k in custo:
		if k == "moedas":
			inv.moedas = int(inv.moedas) - int(custo[k])
		else:
			mats[k] = int(mats[k]) - int(custo[k])
	inv.materiais = mats
	inv.pecas.reforco[id] = int(inv.pecas.reforco.get(id, 0)) + 1
	return true


# ---- ferramentas de combate (graduação e cinto)

## Posição do grau na escada (semGrau 0 … general 5); -1 se desconhecido.
static func indiceGrau(grau: String, F = null) -> int:
	return (_F(F).get("graus", []) as Array).find(grau)


## A ferramenta está liberada para quem tem `grau` e conhece `aprendidos` ({id do item/nota: true})?
static func ferramentaLiberada(id: String, grau: String, aprendidos: Dictionary = {}, F = null) -> bool:
	var f := _F(F)
	var def = f.get("ferramentas", {}).get(id)
	if def == null:
		return false
	var g := indiceGrau(grau, f)
	if g < 0 or g < indiceGrau(def.get("grau", "semGrau"), f):
		return false
	var ap: Dictionary = def.get("aprende", {})
	if ap.get("inicial", false):
		return true
	return ap.has("item") and aprendidos.has(ap.item)


## Espaços do cinto liberados no grau (2 / 2 / 3 / 4 …).
static func espacosCinto(grau: String, F = null) -> int:
	var c: Dictionary = _F(F).get("cinto", {})
	return int(c.get("porGrau", {}).get(grau, 2))


## A ferramenta pode ir para o cinto? (ocupa espaço > 0; corda e Chá da Calma não vão)
static func vaiNoCinto(id: String, F = null) -> bool:
	var def = _F(F).get("ferramentas", {}).get(id)
	return def != null and int(def.get("cinto", 0)) > 0
