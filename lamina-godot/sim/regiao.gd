# Carrega uma região da jornada exportada (data/<regiao>/, formato em docs/FORMATO-DADOS.md) e monta
# o objeto R que a simulação usa (o mesmo papel de criarFloresta() no JS):
#
#   const Regiao = preload("res://sim/regiao.gd")
#   var R = Regiao.carregar("res://data/floresta-node")      # Dictionary
#   var w = sim.createWorld({seed = 2, jornada = R})
#
# R = {nome, terreno (sim/jornada/terreno.gd), locais, encontros, itens, santuarios, inicio, nav (criada
# na primeira jornada; compartilhada entre mundos da mesma R), json (o regiao.json inteiro, para a cena:
# construcoes, rio, trilhas, escadaria, cachoeira, pedrasRio...)}.
# R.terreno.aguaEm(x, z) dá o nível da água (NAN = seco) pela grade agua.f32, só para o desenho.
extends RefCounted

const Terreno = preload("res://sim/jornada/terreno.gd")

static var _cache: Dictionary = {}
static var _avisou: Dictionary = {}


## A região pelo nome (a pasta em res://data/<nome>, ex. "floresta", "mata_sem_volta"). Se ela não existir
## e `reserva` não for vazio, carrega a reserva (com aviso): útil enquanto a região nova é gerada.
static func porNome(nome: String, reserva: String = "", cache: bool = true) -> Dictionary:
	var dir := "res://data/" + nome
	if not FileAccess.file_exists(dir.path_join("regiao.json")) and reserva != "":
		if not _avisou.has(nome):
			_avisou[nome] = true
			push_warning("região %s ainda não existe: usando %s" % [nome, reserva])
		dir = "res://data/" + reserva
	return carregar(dir, cache)


## Lê `dir` (ex.: "res://data/floresta-node"). Com `cache` (padrão), a mesma R volta nas próximas
## chamadas (terreno e navegação são só leitura durante o jogo).
static func carregar(dir: String, cache: bool = true) -> Dictionary:
	if cache and _cache.has(dir):
		return _cache[dir]
	var txt := FileAccess.get_file_as_string(dir.path_join("regiao.json"))
	assert(txt != "", "região não encontrada: " + dir)
	var J: Dictionary = JSON.parse_string(txt)
	var TJ: Dictionary = J.terreno
	var T = Terreno.new()
	T.x0 = TJ.x0
	T.z0 = TJ.z0
	T.x1 = TJ.x1
	T.z1 = TJ.z1
	T.nx = int(TJ.nx)
	T.nz = int(TJ.nz)
	T.H = FileAccess.get_file_as_bytes(dir.path_join(TJ.get("altura", "altura.f32"))).to_float32_array()
	assert(T.H.size() == T.nx * T.nz, "altura.f32 com tamanho errado")
	if TJ.get("agua") != null and FileAccess.file_exists(dir.path_join(TJ.agua)):
		T.agua = FileAccess.get_file_as_bytes(dir.path_join(TJ.agua)).to_float32_array()
	var BJ: Dictionary = TJ.bloqueio
	var B := FileAccess.get_file_as_bytes(dir.path_join(BJ.get("arquivo", "bloqueio.u8")))
	assert(B.size() == int(BJ.bx) * int(BJ.bz), "bloqueio.u8 com tamanho errado")
	T.definirBloqueio(B, int(BJ.bx), int(BJ.bz), BJ.cell)
	for s in TJ.get("superficies", []):
		match s.get("tipo", "piso"):
			"escada":
				T.addSuperficie(Terreno.Escada.new(s))
			"grade":
				T.addSuperficie(Terreno.Grade.new(s))
			_:
				T.addSuperficie(Terreno.Piso.new(s))
	T.obstaculos = TJ.get("obstaculos", [])
	T.paredes = TJ.get("paredes", [])
	T.indexar()
	var R := {
		"nome": J.get("nome", ""),
		"terreno": T,
		"locais": J.get("locais", []),
		"encontros": J.get("encontros", []),
		"itens": J.get("itens", []),
		"santuarios": J.get("santuarios", []),
		"inicio": J.inicio,
		"nav": null,
		"json": J,
	}
	if cache:
		_cache[dir] = R
	return R
