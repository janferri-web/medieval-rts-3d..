# Armaduras por peças e ferramentas (design/gdd/armaduras-ferramentas.md): equipar e desequipar, soma de
# proteção, peso e bônus, bônus de conjunto, reforço, legado, graduação das ferramentas e os JSON do jogo.
extends RefCounted

const Equip = preload("res://sim/jornada/equipamento.gd")
const EquipD = preload("res://sim/jornada/dados/equipamentos.gd")


## Tabela pequena e fixa (injeção): 2 conjuntos, limites baixos para testar os tetos.
func _tabela() -> Dictionary:
	var pecas := {}
	for p in Equip.PARTES:
		pecas["leve." + p] = {"conjunto": "leve", "parte": p, "protecao": 0.02, "peso": 0.5, "firmeza": 1.0, "folego": 1.0, "bonus": {"furtivo": 0.05}}
		pecas["pesado." + p] = {"conjunto": "pesado", "parte": p, "protecao": 0.10, "peso": 3.0, "firmeza": 0.8, "folego": 0.9, "bonus": {"postura": 0.04}}
	return {
		"partes": Equip.PARTES,
		"base": {"peso": 2.1},
		"inicial": ["leve.cabeca"],
		"limites": {"protecao": 0.35, "firmeza": [0.6, 1.05], "folego": [0.8, 1.2], "bonus": {"furtivo": 0.25, "postura": 0.25}},
		"reforco": {"niveis": 2, "protecaoPorNivel": 0.10, "pesoPorNivel": 0.05,
			"custo": [{"trapos": 3, "ferro": 2, "moedas": 20}, {"trapos": 4, "ferro": 3, "raro": 2, "moedas": 60}],
			"raroPorFase": {"1": "cogumelo", "2": "cristal"}},
		"conjuntos": {"leve": {"fase": 1, "bonus": {"furtivo": 0.10}}, "pesado": {"fase": 2, "bonus": {"postura": 0.10}}},
		"legado": {"placas": ["pesado.peito"]},
		"troca": {"raioCombate": 25},
		"pecas": pecas,
	}


func _ferramentas() -> Dictionary:
	return {
		"graus": ["semGrau", "pena", "asa", "voo", "ceu", "general"],
		"cinto": {"porGrau": {"semGrau": 2, "pena": 2, "asa": 3, "voo": 4}},
		"ferramentas": {
			"kunai": {"cinto": 1, "grau": "semGrau", "aprende": {"inicial": true}},
			"bombaFogo": {"cinto": 1, "grau": "pena", "aprende": {"item": "notaArtilheiro"}},
			"corda": {"cinto": 0, "grau": "asa", "aprende": {"item": "roloDoGancho"}},
		},
	}


func _vestir(inv: Dictionary, T: Dictionary, conj: String) -> void:
	for p in Equip.PARTES:
		Equip.ganharPeca(inv, conj + "." + p, T)
		Equip.equiparPeca(inv, conj + "." + p, T)


func _perto(a: float, b: float, eps: float = 1e-6) -> bool:
	return absf(a - b) <= eps


func test_sem_pecas_fica_igual_ao_js(A) -> bool:
	var inv := Equip.novoInventario()
	A.ok(not Equip.temPecas(inv), "inventário novo não usa peças")
	var m := Equip.mobilidade(inv)
	A.ok(not m.has("bonus"), "mobilidade sem chaves novas (paridade com o JS)")
	A.ok(_perto(m.carga.armadura, EquipD.ARMADURAS.viagem.peso), "a carga da armadura é a do encaixe antigo")
	A.ok(_perto(Equip.bonusPecas(inv, "furtivo"), 0.0), "sem peças, nenhum bônus")
	return true


func test_iniciar_mantem_carga_inicial(A) -> bool:
	var T := _tabela()
	var inv := Equip.novoInventario()
	var c0: float = Equip.carga(inv).total
	Equip.iniciarPecas(inv, T)
	A.ok(Equip.temPecas(inv), "peças ligadas")
	A.ok(inv.pecas.equip.cabeca == "leve.cabeca", "veste a peça inicial")
	var s := Equip.somaPecas(inv, T)
	A.ok(_perto(s.peso, 2.6), "base 2,1 + chapéu 0,5 = 2,6 (%.3f)" % s.peso)
	Equip.iniciarPecas(inv, T)
	A.ok(inv.pecas.possui.size() == 1, "iniciar de novo não duplica")
	# com a tabela do jogo, base 2,1 + chapéu de palha 0,4 = 2,5 = Roupas de Viagem: carga inicial igual
	var inv2 := Equip.novoInventario()
	Equip.iniciarPecas(inv2)
	A.ok(_perto(Equip.carga(inv2).total, c0), "carga inicial igual à do JS (%.3f × %.3f)" % [Equip.carga(inv2).total, c0])
	return true


func test_equipar_e_desequipar(A) -> bool:
	var T := _tabela()
	var inv := Equip.novoInventario()
	Equip.iniciarPecas(inv, T)
	A.ok(not Equip.equiparPeca(inv, "pesado.peito", T), "não veste peça que não tem")
	A.ok(not Equip.ganharPeca(inv, "naoExiste", T), "peça inexistente não entra")
	A.ok(Equip.ganharPeca(inv, "pesado.peito", T), "ganha a peça")
	A.ok(not Equip.ganharPeca(inv, "pesado.peito", T), "a mesma peça não entra duas vezes")
	A.ok(Equip.equiparPeca(inv, "pesado.peito", T), "veste")
	A.ok(inv.pecas.equip.peito == "pesado.peito", "foi para a parte certa (peito)")
	Equip.ganharPeca(inv, "leve.peito", T)
	Equip.equiparPeca(inv, "leve.peito", T)
	A.ok(inv.pecas.equip.peito == "leve.peito", "outra peça da mesma parte troca a anterior")
	A.ok(Equip.desequiparPeca(inv, "peito"), "tira a peça")
	A.ok(inv.pecas.equip.peito == null, "parte vazia")
	A.ok(not Equip.desequiparPeca(inv, "peito"), "tirar de parte vazia devolve false")
	A.ok(not Equip.desequiparPeca(inv, "cauda"), "parte inválida devolve false")
	A.ok(Equip.possuiPeca(inv, "leve.peito"), "a peça tirada continua dele")
	A.ok(Equip.podeTrocarPecas(INF, T) and not Equip.podeTrocarPecas(20.0, T), "troca só sem inimigo acordado a 25 m")
	return true


func test_soma_protecao_peso_firmeza_folego(A) -> bool:
	var T := _tabela()
	var inv := Equip.novoInventario()
	Equip.iniciarPecas(inv, T)
	Equip.desequiparPeca(inv, "cabeca")
	for p in ["cabeca", "peito"]:
		Equip.ganharPeca(inv, "pesado." + p, T)
		Equip.equiparPeca(inv, "pesado." + p, T)
	var s := Equip.somaPecas(inv, T)
	A.ok(_perto(s.protecao, 0.20), "proteção soma: 0,10 + 0,10 (%.3f)" % s.protecao)
	A.ok(_perto(s.peso, 2.1 + 6.0), "peso: base + 2 × 3,0 (%.3f)" % s.peso)
	A.ok(_perto(s.firmeza, 0.64), "firmeza multiplica: 0,8 × 0,8 (%.3f)" % s.firmeza)
	A.ok(_perto(s.folego, 0.81), "fôlego multiplica: 0,9 × 0,9 (%.3f)" % s.folego)
	A.ok(_perto(s.bonus.postura, 0.08), "bônus somam por chave (%.3f)" % s.bonus.postura)
	A.ok(s.conjuntos.is_empty(), "2 de 4 peças: nenhum conjunto")
	return true


func test_bonus_de_conjunto_e_tetos(A) -> bool:
	var T := _tabela()
	var inv := Equip.novoInventario()
	Equip.iniciarPecas(inv, T)
	_vestir(inv, T, "pesado")
	var s := Equip.somaPecas(inv, T)
	A.ok(s.conjuntos == ["pesado"], "conjunto completo reconhecido")
	A.ok(_perto(s.protecao, 0.35), "proteção para no teto 0,35 (soma 0,40)")
	A.ok(_perto(s.firmeza, 0.6), "firmeza para no piso 0,6 (0,8⁴ = 0,41)")
	A.ok(_perto(s.folego, 0.8), "fôlego para no piso 0,8 (0,9⁴ = 0,66)")
	A.ok(_perto(s.bonus.postura, 0.25), "postura: 4 × 0,04 + 0,10 = 0,26 → teto 0,25 (%.3f)" % s.bonus.postura)
	_vestir(inv, T, "leve")
	s = Equip.somaPecas(inv, T)
	A.ok(_perto(s.bonus.furtivo, 0.25), "furtivo: 4 × 0,05 + 0,10 = 0,30 → teto 0,25")
	A.ok(not s.bonus.has("postura"), "trocar todas as peças tira o bônus do outro conjunto")
	Equip.desequiparPeca(inv, "pernas")
	s = Equip.somaPecas(inv, T)
	A.ok(s.conjuntos.is_empty(), "sem uma parte, o conjunto se desfaz")
	A.ok(_perto(s.bonus.furtivo, 0.15), "fica só o bônus das 3 peças (%.3f)" % s.bonus.furtivo)
	return true


func test_mobilidade_com_pecas(A) -> bool:
	var inv := Equip.novoInventario()
	Equip.iniciarPecas(inv)
	var m0 := Equip.mobilidade(inv)
	A.ok(m0.has("bonus") and m0.has("conjuntos"), "mobilidade com peças traz bonus e conjuntos")
	for p in Equip.PARTES:
		Equip.ganharPeca(inv, "shirahane." + p)
		Equip.equiparPeca(inv, "shirahane." + p)
	var m1 := Equip.mobilidade(inv)
	A.ok(_perto(m1.protecao, 0.32), "Ō-yoroi completa: proteção 0,32 (%.3f)" % m1.protecao)
	A.ok(_perto(m1.carga.armadura, 14.6), "peso vestido 2,1 + 12,5 (%.3f)" % m1.carga.armadura)
	A.ok(m1.esquiva < m0.esquiva and m1.corrida < m0.corrida and m1.folego < m0.folego, "armadura pesada: esquiva, corrida e fôlego caem")
	A.ok(m1.conjuntos == ["shirahane"], "conjunto do clã completo")
	A.ok(_perto(m1.firmeza, 0.7, 0.002), "firmeza ≈ 0,70 como as Placas antigas (%.3f)" % m1.firmeza)
	var inv2 := Equip.novoInventario()
	Equip.iniciarPecas(inv2)
	for p in Equip.PARTES:
		Equip.ganharPeca(inv2, "palha." + p)
		Equip.equiparPeca(inv2, "palha." + p)
	var m2 := Equip.mobilidade(inv2)
	var esq := Equip.curva(Equip.BALANCO().carga.esquiva, m2.carga.fracao)
	A.ok(_perto(m2.esquiva, esq * 1.07), "Traje do Andarilho: esquiva × (1 + 0,02 + 0,02 + 0,03)")
	return true


func test_protecao_reduz_dano_no_mundo(A) -> bool:
	var golpe := {"dmg": 20.0}
	var dano := []
	for vestir in [false, true]:
		var w = A.sandbox(["soldado"])
		var p = w.player
		p.inv = Equip.novoInventario()
		Equip.iniciarPecas(p.inv)
		if vestir:
			for parte in Equip.PARTES:
				Equip.ganharPeca(p.inv, "shirahane." + parte)
				Equip.equiparPeca(p.inv, "shirahane." + parte)
		A.sim.aplicarEquipamento(w)
		p.iframes = 0.0
		p.state = "idle"
		A.ok(A.inimigo(w) != null, "sandbox tem o inimigo")
		var hp0: float = p.hp
		A.sim.enemyHitsPlayer(w, A.inimigo(w), golpe)
		dano.append(hp0 - p.hp)
	A.log("dano sem e com a Ō-yoroi: %s" % str(dano))
	A.ok(dano[0] > 0.0 and dano[1] < dano[0], "a proteção das peças entra no dano recebido (sim.gd lê mob.protecao)")
	A.ok(absf(dano[1] - round(dano[0] * 0.68)) <= 1.0, "≈ 32% a menos que sem armadura")
	return true


func test_reforco(A) -> bool:
	var T := _tabela()
	var inv := Equip.novoInventario()
	Equip.iniciarPecas(inv, T)
	Equip.ganharPeca(inv, "pesado.peito", T)
	Equip.equiparPeca(inv, "pesado.peito", T)
	inv.moedas = 100
	inv.materiais = {"trapos": 10, "ferro": 10, "cristal": 1}
	var c1 := Equip.custoReforco(inv, "pesado.peito", 1.3, T)
	A.ok(c1 == {"trapos": 3, "ferro": 2, "moedas": 26}, "custo do nível 1 × precoK 1,3: %s" % str(c1))
	A.ok(not Equip.reforcarPeca(inv, "leve.peito", 1.0, T), "não reforça peça que não tem")
	A.ok(Equip.reforcarPeca(inv, "pesado.peito", 1.0, T), "reforça o nível 1")
	A.ok(inv.moedas == 80 and inv.materiais.trapos == 7 and inv.materiais.ferro == 8, "gastou 20 moedas, 3 trapos, 2 ferros")
	var s := Equip.somaPecas(inv, T)
	A.ok(_perto(s.protecao, 0.02 + 0.10 * 1.1), "proteção do peito +10%% (%.4f)" % s.protecao)
	A.ok(_perto(s.peso, 2.1 + 0.5 + 3.0 * 1.05), "peso do peito +5%% (%.4f)" % s.peso)
	var c2 := Equip.custoReforco(inv, "pesado.peito", 1.0, T)
	A.ok(c2.get("cristal") == 2, "nível 2 pede 2 do raro da fase 2 (cristal): %s" % str(c2))
	A.ok(not Equip.reforcarPeca(inv, "pesado.peito", 1.0, T), "falta cristal: recusa")
	A.ok(inv.moedas == 80 and inv.materiais.trapos == 7 and inv.materiais.cristal == 1, "recusado não gasta nada")
	inv.materiais.cristal = 2
	A.ok(Equip.reforcarPeca(inv, "pesado.peito", 1.0, T), "reforça o nível 2")
	A.ok(Equip.custoReforco(inv, "pesado.peito", 1.0, T).is_empty() and not Equip.reforcarPeca(inv, "pesado.peito", 1.0, T), "nível máximo: sem custo, recusa")
	return true


func test_legado_vira_pecas(A) -> bool:
	var T := _tabela()
	var inv := Equip.novoInventario()
	Equip.guardar(inv, "placas")
	var ganhas := Equip.converterLegado(inv, T)
	A.ok(ganhas == ["pesado.peito"], "Placas viram o peito pesado: %s" % str(ganhas))
	A.ok(not Equip.tem(inv, "placas"), "a armadura antiga sai da bolsa")
	A.ok(Equip.tem(inv, "andarilho") and Equip.tem(inv, "viagem"), "o resto da bolsa fica")
	A.ok(Equip.converterLegado(inv, T).is_empty(), "converter de novo não faz nada")
	return true


func test_ferramentas_graduacao_e_cinto(A) -> bool:
	var F := _ferramentas()
	A.ok(Equip.ferramentaLiberada("kunai", "semGrau", {}, F), "kunai desde o início")
	A.ok(not Equip.ferramentaLiberada("bombaFogo", "semGrau", {"notaArtilheiro": true}, F), "Bomba de Fogo pede o grau Pena")
	A.ok(not Equip.ferramentaLiberada("bombaFogo", "pena", {}, F), "e a Nota do Artilheiro")
	A.ok(Equip.ferramentaLiberada("bombaFogo", "asa", {"notaArtilheiro": true}, F), "grau acima também libera")
	A.ok(not Equip.ferramentaLiberada("naoExiste", "general", {}, F), "ferramenta desconhecida: não")
	A.ok(not Equip.ferramentaLiberada("kunai", "grauInventado", {}, F), "grau desconhecido: não")
	A.ok(Equip.espacosCinto("semGrau", F) == 2 and Equip.espacosCinto("asa", F) == 3 and Equip.espacosCinto("voo", F) == 4, "cinto 2 → 3 → 4")
	A.ok(Equip.vaiNoCinto("kunai", F) and not Equip.vaiNoCinto("corda", F), "a corda não ocupa o cinto")
	return true


func test_json_do_jogo_consistente(A) -> bool:
	var T := Equip.tabelaArmaduras()
	var F := Equip.tabelaFerramentas()
	A.ok(not T.is_empty() and not F.is_empty(), "os dois JSON carregam")
	var por_conj := {}
	for id in T.pecas:
		var d: Dictionary = T.pecas[id]
		for k in ["nome", "conjunto", "parte", "protecao", "peso", "firmeza", "folego", "bonus", "origem", "visual"]:
			A.ok(d.has(k), "%s tem %s" % [id, k])
		A.ok(Equip.PARTES.has(d.parte), "%s: parte válida" % id)
		A.ok(T.conjuntos.has(d.conjunto), "%s: conjunto existe" % id)
		A.ok(id == d.conjunto + "." + d.parte, "%s: id = conjunto.parte" % id)
		for k in d.bonus:
			A.ok(T.limites.bonus.has(k), "%s: bônus %s tem teto" % [id, k])
		por_conj[d.conjunto] = int(por_conj.get(d.conjunto, 0)) + 1
	var fases := {}
	for cid in T.conjuntos:
		A.ok(por_conj.get(cid, 0) == 4, "conjunto %s tem as 4 partes" % cid)
		fases[int(T.conjuntos[cid].fase)] = true
		for k in T.conjuntos[cid].bonus:
			A.ok(T.limites.bonus.has(k), "conjunto %s: bônus %s tem teto" % [cid, k])
	A.ok(T.conjuntos.size() >= 5 and T.conjuntos.size() <= 7, "5 a 7 conjuntos (%d)" % T.conjuntos.size())
	for f in [1, 2, 3, 4, 5]:
		A.ok(fases.has(f), "fase %d tem conjunto" % f)
	for old in T.legado:
		A.ok(EquipD.ARMADURAS.has(old), "legado %s é uma armadura antiga" % old)
		for pid in T.legado[old]:
			A.ok(T.pecas.has(pid), "legado %s → %s existe" % [old, pid])
	for tid in F.ferramentas:
		var d: Dictionary = F.ferramentas[tid]
		A.ok(Equip.indiceGrau(d.grau, F) >= 0, "%s: grau válido" % tid)
		A.ok(d.has("receita") and d.has("cinto") and d.has("pilha"), "%s: receita, cinto e pilha" % tid)
	for t in ["kunai", "shuriken", "bombaFumaca", "bombaFogo", "bombaGelo", "corda", "sino", "remedioCura", "antidoto", "tonicoFolego"]:
		A.ok(F.ferramentas.has(t), "ferramenta %s existe" % t)
	return true
