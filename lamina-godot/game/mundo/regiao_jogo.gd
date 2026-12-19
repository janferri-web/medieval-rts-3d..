# Carrega a região para o jogo. Igual a sim/regiao.gd, mais as superfícies "grade" de
# docs/FORMATO-DADOS.md § Extensões. Contorno no adaptador: o Piso da sim falha no tipo "grade"
# (sim/jornada/terreno.gd:352). Quando a sim aceitar "grade", troque por Regiao.carregar.
extends RefCounted

const Regiao = preload("res://sim/regiao.gd")
const Terreno = preload("res://sim/jornada/terreno.gd")

static var _cache: Dictionary = {}


## Superfície "grade": alturas relativas a y0 a cada `cell` metros, num quadro girado por `rot`.
class Grade:
	var x: float
	var z: float
	var y0: float
	var lx0: float
	var lz0: float
	var cell: float
	var nx: int
	var nz: int
	var h: Array
	var caixa: Array
	var _c: float
	var _s: float

	func _init(o: Dictionary) -> void:
		x = o.x; z = o.z; y0 = o.get("y0", 0.0)
		lx0 = o.lx0; lz0 = o.lz0; cell = o.cell
		nx = int(o.nx); nz = int(o.nz)
		h = o.h
		var rot: float = o.get("rot", 0.0)
		_c = cos(rot)
		_s = sin(rot)
		caixa = o.caixa

	## Altura da superfície em (px, pz), ou null fora dela.
	func alturaEm(px: float, pz: float):
		var dx := px - x
		var dz := pz - z
		var lx := dx * _c - dz * _s
		var lz := dx * _s + dz * _c
		var i := int(floor((lx - lx0) / cell))
		var j := int(floor((lz - lz0) / cell))
		if i < 0 or j < 0 or i >= nx or j >= nz:
			return null
		var v = h[j * nx + i]
		if v == null:
			return null
		return y0 + float(v)


## Lê `dir` (ex.: "res://data/floresta") e devolve o mesmo R de sim/regiao.gd.
static func carregar(dir: String) -> Dictionary:
	if _cache.has(dir):
		return _cache[dir]
	var J: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(dir.path_join("regiao.json")))
	var sup: Array = J.terreno.get("superficies", [])
	var grades: Array = sup.filter(func(s): return s.get("tipo", "") == "grade")
	if grades.is_empty():
		_cache[dir] = Regiao.carregar(dir)
		return _cache[dir]
	var TJ: Dictionary = J.terreno
	var T = Terreno.new()
	T.x0 = TJ.x0; T.z0 = TJ.z0; T.x1 = TJ.x1; T.z1 = TJ.z1
	T.nx = int(TJ.nx); T.nz = int(TJ.nz)
	T.H = FileAccess.get_file_as_bytes(dir.path_join(TJ.get("altura", "altura.f32"))).to_float32_array()
	if TJ.get("agua") != null and FileAccess.file_exists(dir.path_join(TJ.agua)):
		T.agua = FileAccess.get_file_as_bytes(dir.path_join(TJ.agua)).to_float32_array()
	var BJ: Dictionary = TJ.bloqueio
	var B := FileAccess.get_file_as_bytes(dir.path_join(BJ.get("arquivo", "bloqueio.u8")))
	T.definirBloqueio(B, int(BJ.bx), int(BJ.bz), BJ.cell)
	for s in sup:
		match s.get("tipo", "piso"):
			"escada":
				T.addSuperficie(Terreno.Escada.new(s))
			"grade":
				T.addSuperficie(Grade.new(s))
			_:
				T.addSuperficie(Terreno.Piso.new(s))
	T.obstaculos = TJ.get("obstaculos", [])
	T.paredes = TJ.get("paredes", [])
	T.indexar()
	var R := {
		"nome": J.get("nome", ""), "terreno": T, "locais": J.get("locais", []),
		"encontros": J.get("encontros", []), "itens": J.get("itens", []),
		"santuarios": J.get("santuarios", []), "inicio": J.inicio, "nav": null, "json": J,
	}
	_cache[dir] = R
	return R
