class_name DadosProva
extends RefCounted
## Dados da Missão 1 que a cena lê: a missão (data/missoes/m1_prova.json), as cores dos clãs
## (data/visual_rivais.json) e as falas (data/dialogos/*.json). Enquanto um arquivo real não existe,
## vale a parte correspondente de game/teste/dados_m1_provisorio.json — a troca é sozinha, por arquivo.

const MISSAO := "res://data/missoes/m1_prova.json"
## Fatia Jogável do celular (plano-fatia-jogavel.md): missão e região próprias, geradas por
## tools/mata_sem_volta/gerar.py --fatia. Liga com `-- fatia=1` ou a configuração `lamina/fatia`.
const MISSAO_FATIA := "res://data/missoes/m1_fatia.json"
const VISUAL := "res://data/visual_rivais.json"
const DIALOGOS := "res://data/dialogos/"
const PROVISORIO := "res://game/teste/dados_m1_provisorio.json"
const FIXTURE := "res://tests/dados/m1_fixture.json"

static var _prov = null

static func _json(caminho: String):
	if not FileAccess.file_exists(caminho):
		return null
	var j = JSON.parse_string(FileAccess.get_file_as_string(caminho))
	if j == null:
		push_warning("prova: JSON inválido em %s" % caminho)
	return j

static func provisorio() -> Dictionary:
	if _prov == null:
		var j = _json(PROVISORIO)
		_prov = j if j is Dictionary else {}
	return _prov

## A missão: a real se já estiver na v2 (BRIEF §7: `versao` ≥ 2, `fim`), senão o fixture da sim.
## `_fonte` diz qual ("real" | "provisoria").
static func fatia_ligada() -> bool:
	return OS.get_cmdline_user_args().has("fatia=1") or bool(ProjectSettings.get_setting("lamina/fatia", false))

static func missao() -> Dictionary:
	var j = _json(MISSAO_FATIA if fatia_ligada() and FileAccess.file_exists(MISSAO_FATIA) else MISSAO)
	if j is Dictionary and int(j.get("versao", 1)) >= 2 and j.has("fim"):
		j["_fonte"] = "real"
		return j
	# sem o JSON v2 real: o mesmo fixture que a sim testa (auditoria-1 item 11)
	var f = _json(FIXTURE)
	if f is Dictionary:
		f["_fonte"] = "fixture"
		return f
	return {"_fonte": "vazia"}

## Modelo provisório de um monstro sem GLB/sim próprios (lobo → bandido...).
## Pasta da região da missão (data/<regiao>/), ou `reserva` enquanto ela não existir.
static func pasta_regiao(M: Dictionary, reserva := "floresta") -> String:
	var nome := str(M.get("regiao", reserva))
	for n in [nome, reserva, "floresta-node"]:
		if FileAccess.file_exists("res://data/%s/regiao.json" % n):
			return "res://data/" + n
	return "res://data/floresta-node"

static func modelo_provisorio(tipo: String) -> String:
	return str(provisorio().get("provisorioModelos", {}).get(tipo, "bandido"))

## Cores do visual dos rivais/clãs: {clas: {clan: {material: "#hex"}}, rivais: {id: {material: "#hex"}}}.
static func visual_rivais() -> Dictionary:
	var j = _json(VISUAL)
	if j is Dictionary:
		return j
	return provisorio().get("visual_rivais", {})

static func _cores_de(d) -> Dictionary:
	# aceita {mat: "#hex"} ou {cores: {mat: "#hex"}} ou {materiais: {...}}
	if not d is Dictionary:
		return {}
	for k in ["cores", "materiais"]:
		if d.get(k) is Dictionary:
			return d[k]
	var out := {}
	for k in d:
		if d[k] is String and str(d[k]).begins_with("#"):
			out[k] = d[k]
		elif d[k] is Array and d[k].size() >= 3 and (d[k][0] is float or d[k][0] is int):
			out[k] = d[k]
	return out

## Material (nome depois de "traje:") → Color, para um candidato `id` do clã `clan`.
## A cor do rival por cima da do clã.
static func cores_para(V: Dictionary, id: String, clan: String) -> Dictionary:
	var out := {}
	var clas = V.get("clas", V.get("clans", {}))
	var rivais = V.get("rivais", {})
	var fontes := []
	if clas is Dictionary and clan != "":
		fontes.append(clas.get(clan))
	if rivais is Dictionary and id != "":
		fontes.append(rivais.get(id))
	for f in fontes:
		var c := _cores_de(f)
		for k in c:
			var v = c[k]
			out[k] = Color(str(v)) if v is String else Color(float(v[0]), float(v[1]), float(v[2]))
	return out

## Falas: une todos os data/dialogos/*.json (falantes e cenas por id). Cenas que só existem no
## provisório entram por último (as reais ganham).
static func dialogos() -> Dictionary:
	var out := {"falantes": {}, "cenas": {}}
	var arqs := []
	var d := DirAccess.open(DIALOGOS)
	if d != null:
		for f in d.get_files():
			if f.ends_with(".json"):
				arqs.append(DIALOGOS + f)
	for a in arqs:
		var j = _json(a)
		if j is Dictionary:
			_juntar(out, j)
	var p = provisorio().get("dialogos")
	if p is Dictionary:
		_juntar(out, p, false)
	return out

static func _juntar(out: Dictionary, j: Dictionary, sobrescrever := true) -> void:
	var fal = j.get("falantes", {})
	if fal is Dictionary:
		for k in fal:
			if sobrescrever or not out.falantes.has(k):
				out.falantes[k] = fal[k]
	var cenas = j.get("cenas", [])
	if cenas is Array:
		for c in cenas:
			if c is Dictionary and c.has("id") and (sobrescrever or not out.cenas.has(c.id)):
				out.cenas[c.id] = c
	elif cenas is Dictionary:
		for k in cenas:
			if sobrescrever or not out.cenas.has(k):
				out.cenas[k] = cenas[k]
