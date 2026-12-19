# Terreno das regiões da jornada (porte de coroas/src/lamina/jornada/terreno.js, sem renderização).
#
# Relevo numa grade de 1 m (H, interpolação bilinear) + superfícies construídas (escadas, pisos) que
# cobrem o chão; `bloqueado` numa grade de 0,5 m; índice espacial (8 m) dos obstáculos e paredes.
# A simulação usa `y` relativo ao chão local: o terreno só desloca o desenho e marca onde se anda.
#
# Criado por sim/regiao.gd a partir de data/<regiao>/ (o relevo vem assado; não há ruído aqui).
extends RefCounted

const SC := 16.0 # grade das superfícies
const OC := 8.0 # grade dos obstáculos

var x0: float
var z0: float
var x1: float
var z1: float
var nx: int
var nz: int
## altura em (x0 + i, z0 + j) = H[j * nx + i]
var H: PackedFloat32Array
## nível da água na mesma grade (NAN = seco); vazio se a região não tem
var agua: PackedFloat32Array
var superficies: Array = []
## {B: PackedByteArray, bx, bz, cell}; B[j * bx + i]: 0 anda, 1 declive/fora, 2 água funda
var bloqueioGrade: Dictionary = {}
## círculos {x, z, r, h?, kind, dono?}
var obstaculos: Array = []
## segmentos com raio {x1, z1, x2, z2, r, dono?}
var paredes: Array = []

var _sGrid: Dictionary = {}
var _oGrid: Dictionary = {} # chave → [PackedInt32Array obst, PackedInt32Array paredes]
var _viz: Dictionary = {}
var _ox := PackedFloat64Array()
var _oz := PackedFloat64Array()
var _or := PackedFloat64Array()
var _oh := PackedFloat64Array()
var _sx1 := PackedFloat64Array()
var _sz1 := PackedFloat64Array()
var _sx2 := PackedFloat64Array()
var _sz2 := PackedFloat64Array()
var _sr := PackedFloat64Array()
var _sh := PackedFloat64Array()
var _B: PackedByteArray
var _bx: int
var _bz: int
var _bc: float = 0.5


## Distância de um ponto a um segmento; t = posição ao longo (0..1).
static func segDist(px: float, pz: float, ax: float, az: float, bx: float, bz: float) -> Dictionary:
	var dx := bx - ax
	var dz := bz - az
	var l2 := dx * dx + dz * dz
	if l2 == 0.0:
		l2 = 1e-9
	var t := ((px - ax) * dx + (pz - az) * dz) / l2
	t = 0.0 if t < 0.0 else (1.0 if t > 1.0 else t)
	var qx := ax + dx * t - px
	var qz := az + dz * t - pz
	return {"d": sqrt(qx * qx + qz * qz), "t": t}


## Chão (relevo bilinear, sem superfícies).
func chao(x: float, z: float) -> float:
	var fx := x - x0
	var fz := z - z0
	fx = 0.0 if fx < 0.0 else (nx - 1.001 if fx > nx - 1.001 else fx)
	fz = 0.0 if fz < 0.0 else (nz - 1.001 if fz > nz - 1.001 else fz)
	var i := int(fx)
	var j := int(fz)
	var u := fx - i
	var v := fz - j
	var k := j * nx + i
	return (H[k] * (1.0 - u) + H[k + 1] * u) * (1.0 - v) + (H[k + nx] * (1.0 - u) + H[k + nx + 1] * u) * v


## Altura onde se pisa: superfície construída, se houver, senão o chão.
func alturaEm(x: float, z: float) -> float:
	var key := (int(floor((x - x0) / SC)) << 16) | int(floor((z - z0) / SC))
	var lst = _sGrid.get(key)
	if lst != null:
		var best = null
		for s in lst:
			var h = s.alturaEm(x, z)
			if h != null and (best == null or h > best):
				best = h
		if best != null:
			return best
	return chao(x, z)


## Nível da água em x, z (NAN = seco), pela grade `agua` (vizinho mais próximo; só para a cena).
func aguaEm(x: float, z: float) -> float:
	if agua.is_empty():
		return NAN
	var i := int(round(x - x0))
	var j := int(round(z - z0))
	if i < 0 or j < 0 or i >= nx or j >= nz:
		return NAN
	return agua[j * nx + i]


## Acrescenta uma superfície (objeto com `caixa` [xa, za, xb, zb] e alturaEm(x, z) -> float | null).
func addSuperficie(s) -> void:
	superficies.append(s)
	var c: Array = s.caixa
	for gx in range(int(floor((c[0] - x0) / SC)), int(floor((c[2] - x0) / SC)) + 1):
		for gz in range(int(floor((c[1] - z0) / SC)), int(floor((c[3] - z0) / SC)) + 1):
			var k := (gx << 16) | gz
			if not _sGrid.has(k):
				_sGrid[k] = []
			_sGrid[k].append(s)


func definirBloqueio(B: PackedByteArray, bx: int, bz: int, cell: float) -> void:
	_B = B
	_bx = bx
	_bz = bz
	_bc = cell
	bloqueioGrade = {"B": B, "bx": bx, "bz": bz, "cell": cell}


## Onde não se anda (declive forte, água funda, fora do mapa).
func bloqueado(x: float, z: float) -> bool:
	var i := int(floor((x - x0) / _bc))
	var j := int(floor((z - z0) / _bc))
	if i < 0 or j < 0 or i >= _bx or j >= _bz:
		return true
	return _B[j * _bx + i] != 0


## Refaz o índice espacial de `obstaculos` e `paredes` (e os vetores numéricos usados na colisão).
func indexar() -> void:
	_oGrid.clear()
	_viz.clear()
	var n := obstaculos.size()
	_ox.resize(n); _oz.resize(n); _or.resize(n); _oh.resize(n)
	for idx in n:
		var o = obstaculos[idx]
		_ox[idx] = o.x
		_oz[idx] = o.z
		_or[idx] = o.r
		_oh[idx] = o.h if o.get("h") != null else NAN
		_put(idx, false, o.x - o.r, o.z - o.r, o.x + o.r, o.z + o.r)
	var m := paredes.size()
	_sx1.resize(m); _sz1.resize(m); _sx2.resize(m); _sz2.resize(m); _sr.resize(m); _sh.resize(m)
	for idx in m:
		var s = paredes[idx]
		_sx1[idx] = s.x1
		_sz1[idx] = s.z1
		_sx2[idx] = s.x2
		_sz2[idx] = s.z2
		_sr[idx] = s.r
		_sh[idx] = s.h if s.get("h") != null else NAN
		_put(idx, true, minf(s.x1, s.x2) - s.r, minf(s.z1, s.z2) - s.r, maxf(s.x1, s.x2) + s.r, maxf(s.z1, s.z2) + s.r)


func _put(idx: int, parede: bool, xa: float, za: float, xb: float, zb: float) -> void:
	for gx in range(int(floor((xa - x0) / OC)), int(floor((xb - x0) / OC)) + 1):
		for gz in range(int(floor((za - z0) / OC)), int(floor((zb - z0) / OC)) + 1):
			var k := (gx << 16) | gz
			var c = _oGrid.get(k)
			if c == null:
				c = [PackedInt32Array(), PackedInt32Array()]
				_oGrid[k] = c
			if parede:
				c[1].append(idx)
			else:
				c[0].append(idx)


## Índices dos obstáculos e das paredes perto de (x, z) (a célula de 8 m e as vizinhas, sem repetir,
## na mesma ordem do JS): [PackedInt32Array obstáculos, PackedInt32Array paredes]. Guardado por célula.
func vizinhos(x: float, z: float) -> Array:
	var gx := int(floor((x - x0) / OC))
	var gz := int(floor((z - z0) / OC))
	var key := (gx << 16) | gz
	var v = _viz.get(key)
	if v != null:
		return v
	var po := PackedInt32Array()
	var ps := PackedInt32Array()
	var visto := {}
	for a in range(-1, 2):
		for b in range(-1, 2):
			var c = _oGrid.get(((gx + a) << 16) | (gz + b))
			if c == null:
				continue
			for idx in c[0]:
				if not visto.has(idx):
					visto[idx] = true
					po.append(idx)
			for idx in c[1]:
				if not visto.has(-1 - idx):
					visto[-1 - idx] = true
					ps.append(idx)
	v = [po, ps]
	_viz[key] = v
	return v


## Obstáculos (out.o) e paredes (out.s) perto de (x, z): a célula e as vizinhas, sem repetir.
func perto(x: float, z: float, out: Dictionary = {"o": [], "s": []}) -> Dictionary:
	var oo: Array = out.o
	var ss: Array = out.s
	oo.clear()
	ss.clear()
	var v := vizinhos(x, z)
	for idx in v[0]:
		oo.append(obstaculos[idx])
	for idx in v[1]:
		ss.append(paredes[idx])
	return out


## Topo mais alto dos obstáculos que cobrem (x, z) (0 se nenhum): o `groundAt` da simulação na jornada.
func topoObstaculo(x: float, z: float) -> float:
	var g := 0.0
	for idx in vizinhos(x, z)[0]:
		var h := _oh[idx]
		if is_nan(h) or h <= g:
			continue
		var dx := x - _ox[idx]
		var dz := z - _oz[idx]
		if dx * dx + dz * dz < _or[idx] * _or[idx]:
			g = h
	return g


## Empurra o ator `a` para fora de troncos, pedras e paredes (a parte do terreno de collideStatic).
## Devolve o obstáculo de borda agarrável (ou null) segundo `catch` (TUNING.vault.catch), se `agarra`.
func empurrar(a, agarra: bool, catch: float):
	var v := vizinhos(a.x, a.z)
	var ay: float = a.y
	var ar: float = a.radius
	var x: float = a.x
	var z: float = a.z
	var ledge = null
	for idx in v[0]:
		var oh := _oh[idx]
		var hasH := not is_nan(oh)
		if hasH and ay >= oh - 0.3:
			continue
		var ox := x - _ox[idx]
		var oz := z - _oz[idx]
		var r := _or[idx] + ar
		var l2 := ox * ox + oz * oz
		if l2 < r * r:
			var l := sqrt(l2)
			if l == 0.0:
				l = 1e-3
			x = _ox[idx] + (ox / l) * r
			z = _oz[idx] + (oz / l) * r
			if agarra and hasH and oh - ay < catch and oh - ay > 0.0:
				ledge = obstaculos[idx]
	for idx in v[1]:
		var sh := _sh[idx]
		if not is_nan(sh) and ay >= sh - 0.3:
			continue
		var x1 := _sx1[idx]
		var z1 := _sz1[idx]
		var dx := _sx2[idx] - x1
		var dz := _sz2[idx] - z1
		var l2 := dx * dx + dz * dz
		if l2 == 0.0:
			l2 = 1e-6
		var u := ((x - x1) * dx + (z - z1) * dz) / l2
		u = 0.0 if u < 0.0 else (1.0 if u > 1.0 else u)
		var cx := x1 + dx * u
		var cz := z1 + dz * u
		var ox := x - cx
		var oz := z - cz
		var r := _sr[idx] + ar
		var q := ox * ox + oz * oz
		if q < r * r:
			var l := sqrt(q)
			if l == 0.0:
				l = 1e-3
			x = cx + (ox / l) * r
			z = cz + (oz / l) * r
	a.x = x
	a.z = z
	return ledge


# ------------------------------------------------------------------------------- superfícies
## Escada reta: degraus ao longo de a→b, de y0 a y1, meia-largura hw (parâmetros já calculados no JS).
class Escada:
	extends RefCounted
	var tipo := "escada"
	var ax: float
	var az: float
	var bx: float
	var bz: float
	var y0: float
	var y1: float
	var hw: float
	var patamar: float
	var patamarFim: float
	var n: int
	var run: float
	var rise: float
	var len: float
	var ux: float
	var uz: float
	var caixa: Array

	func _init(d: Dictionary) -> void:
		ax = d.ax; az = d.az; bx = d.bx; bz = d.bz; y0 = d.y0; y1 = d.y1
		hw = d.get("hw", 1.6); patamar = d.get("patamar", 0.0); patamarFim = d.get("patamarFim", 0.0)
		len = d.get("len", sqrt((bx - ax) * (bx - ax) + (bz - az) * (bz - az)))
		ux = d.get("ux", (bx - ax) / len)
		uz = d.get("uz", (bz - az) / len)
		n = int(d.get("n", maxf(1.0, roundf((y1 - y0) / 0.18))))
		run = d.get("run", (len - patamar - patamarFim) / n)
		rise = d.get("rise", (y1 - y0) / n)
		caixa = d.get("caixa", [minf(ax, bx) - hw - 1.0, minf(az, bz) - hw - 1.0, maxf(ax, bx) + hw + 1.0, maxf(az, bz) + hw + 1.0])

	func alturaEm(x: float, z: float):
		var rx := x - ax
		var rz := z - az
		var s := rx * ux + rz * uz
		var l := -rx * uz + rz * ux
		if s < 0.0 or s > len or absf(l) > hw:
			return null
		if s < patamar:
			return y0
		if s > len - patamarFim:
			return y1
		var k := mini(n, int(floor((s - patamar) / run)) + 1)
		return y0 + k * rise


## Piso retangular girado (assoalho, deque da ponte com arco ao longo de `eixo`).
class Piso:
	extends RefCounted
	var tipo := "piso"
	var x: float
	var z: float
	var w: float
	var d: float
	var rot: float
	var h: float
	var arco: float
	var eixo: String
	var caixa: Array
	var _c: float
	var _s: float

	func _init(o: Dictionary) -> void:
		x = o.x; z = o.z; w = o.w; d = o.d; rot = o.get("rot", 0.0); h = o.h
		arco = o.get("arco", 0.0); eixo = o.get("eixo", "z")
		_c = cos(rot)
		_s = sin(rot)
		var R := sqrt(w * w + d * d) / 2.0 + 1.0
		caixa = o.get("caixa", [x - R, z - R, x + R, z + R])

	func alturaEm(px: float, pz: float):
		var dx := px - x
		var dz := pz - z
		var lx := dx * _c - dz * _s
		var lz := dx * _s + dz * _c
		if absf(lx) > w / 2.0 or absf(lz) > d / 2.0:
			return null
		if arco == 0.0:
			return h
		var u := lz / (d / 2.0) if eixo == "z" else lx / (w / 2.0)
		return h + arco * (1.0 - u * u)


## Superfície amostrada em grade (degraus, rampas e tablados das peças do kit; docs/FORMATO-DADOS.md
## § Extensões): `h[j * nx + i]` = altura relativa a `y0` a cada `cell` metros, num quadro girado por
## `rot` (a mesma rotação do Piso); null = sem superfície. Antes, os dados com "grade" caíam no Piso e
## o carregamento falhava (faltam w, d, h); a cena tinha uma cópia desta classe como contorno.
class Grade:
	extends RefCounted
	var tipo := "grade"
	var x: float
	var z: float
	var y0: float
	var lx0: float
	var lz0: float
	var cell: float
	var nx: int
	var nz: int
	## alturas relativas a y0; NAN = sem superfície
	var h: PackedFloat32Array
	var caixa: Array
	var _c: float
	var _s: float

	func _init(o: Dictionary) -> void:
		x = o.x; z = o.z; y0 = o.get("y0", 0.0)
		lx0 = o.lx0; lz0 = o.lz0; cell = o.cell
		nx = int(o.nx); nz = int(o.nz)
		var rot: float = o.get("rot", 0.0)
		_c = cos(rot)
		_s = sin(rot)
		var src: Array = o.h
		h = PackedFloat32Array()
		h.resize(nx * nz)
		for k in nx * nz:
			var v = src[k] if k < src.size() else null
			h[k] = NAN if v == null else float(v)
		caixa = o.get("caixa", _caixa())

	## Caixa no mundo (se os dados não trouxerem): os 4 cantos do quadro local girados de volta.
	func _caixa() -> Array:
		var xa := INF
		var za := INF
		var xb := -INF
		var zb := -INF
		for c in [[lx0, lz0], [lx0 + nx * cell, lz0], [lx0, lz0 + nz * cell], [lx0 + nx * cell, lz0 + nz * cell]]:
			var wx: float = x + c[0] * _c + c[1] * _s
			var wz: float = z - c[0] * _s + c[1] * _c
			xa = minf(xa, wx); za = minf(za, wz); xb = maxf(xb, wx); zb = maxf(zb, wz)
		return [xa, za, xb, zb]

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
		var v := h[j * nx + i]
		if is_nan(v):
			return null
		return y0 + v
