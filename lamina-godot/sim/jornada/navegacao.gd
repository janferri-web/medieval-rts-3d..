# Navegação na região (porte de coroas/src/lamina/jornada/navegacao.js): grade de 0,5 m (a do bloqueio
# do terreno) com troncos, pedras e paredes carimbados (inflados pelo raio de quem anda), A* em 8
# direções sem cortar quina e o caminho "puxado" por linha de visada.
#
#   var nav = preload("res://sim/jornada/navegacao.gd").new(T)     # T = terreno (sim/jornada/terreno.gd)
#   nav.caminho(ax, az, tx, tz, maxNos)  -> [[x, z], ...] (sem o ponto de partida) ou null
#   nav.linha(ax, az, bx, bz) -> bool     nav.livre(x, z) -> bool     nav.recarimbar()
#
# Motores da busca (opts.motor):
#   "gd"    (padrão) A* em GDScript, idêntico ao JS (mesmos caminhos; testes de paridade). Leve na
#           memória, mas ~4 µs por nó: buscas longas (atravessar o rio) levam 1-2 s.
#   "astar" AStarGrid2D do motor (C++), octil, sem cortar quina: 15-45 ms nas buscas mais longas da
#           floresta, ~60 MB a mais; ignora `maxNos` e o peso 1,15 da heurística (caminhos podem
#           diferir um pouco do JS). Para o jogo: R.nav = Nav.new(R.terreno, {motor = "astar"}).
extends RefCounted

const DI := [1, -1, 0, 0, 1, 1, -1, -1]
const DJ := [0, 0, 1, -1, 1, -1, 1, -1]
const DC := [1.0, 1.0, 1.0, 1.0, 1.4142, 1.4142, 1.4142, 1.4142]

var T
var raio: float
var N: PackedByteArray
var bx: int
var bz: int
var cell: float
var x0: float
var z0: float

var _G: PackedFloat64Array
var _P: PackedInt32Array
var _V: PackedInt32Array
var _busca: int = 0
var _heap: PackedInt32Array
var _hf: PackedFloat32Array
var _hn: int = 0
var motor := "gd"
var _ag: AStarGrid2D = null


func _init(terreno, opts: Dictionary = {}) -> void:
	T = terreno
	raio = opts.get("raio", 0.42)
	motor = opts.get("motor", "gd")
	var BG: Dictionary = T.bloqueioGrade
	bx = BG.bx
	bz = BG.bz
	cell = BG.cell
	x0 = T.x0
	z0 = T.z0
	recarimbar()
	var n := N.size()
	_G = PackedFloat64Array()
	_G.resize(n)
	_P = PackedInt32Array()
	_P.resize(n)
	_V = PackedInt32Array()
	_V.resize(n)
	_heap = PackedInt32Array()
	_heap.resize(1 << 16)
	_hf = PackedFloat32Array()
	_hf.resize(1 << 16)
	if motor == "astar":
		_montarAstar()


func _montarAstar() -> void:
	_ag = AStarGrid2D.new()
	_ag.region = Rect2i(0, 0, bx, bz)
	_ag.diagonal_mode = AStarGrid2D.DIAGONAL_MODE_ONLY_IF_NO_OBSTACLES
	_ag.default_compute_heuristic = AStarGrid2D.HEURISTIC_OCTILE
	_ag.default_estimate_heuristic = AStarGrid2D.HEURISTIC_OCTILE
	_ag.update()
	for j in bz:
		var base := j * bx
		for i in bx:
			if N[base + i] != 0:
				_ag.set_point_solid(Vector2i(i, j), true)


## Refaz a grade a partir do bloqueio do terreno e carimba obstáculos e paredes.
func recarimbar() -> void:
	var B: PackedByteArray = T.bloqueioGrade.B
	N = PackedByteArray()
	N.resize(B.size())
	for i in B.size():
		N[i] = 1 if B[i] != 0 else 0
	_carimbar()
	if _ag != null:
		_montarAstar()


func _carimbar() -> void:
	for o in T.obstaculos:
		if o.get("h") != null and o.h < 0.6:
			continue
		var r: float = o.r + raio
		var ox: float = o.x
		var oz: float = o.z
		var ia := maxi(0, int(floor((ox - r - x0) / cell)))
		var ib := mini(bx - 1, int(floor((ox + r - x0) / cell)))
		var ja := maxi(0, int(floor((oz - r - z0) / cell)))
		var jb := mini(bz - 1, int(floor((oz + r - z0) / cell)))
		var r2 := r * r
		for j in range(ja, jb + 1):
			var cz := z0 + (j + 0.5) * cell - oz
			for i in range(ia, ib + 1):
				var cx := x0 + (i + 0.5) * cell - ox
				if cx * cx + cz * cz < r2:
					N[j * bx + i] = 1
	for s in T.paredes:
		var r: float = s.r + raio
		var sx1: float = s.x1
		var sz1: float = s.z1
		var dx: float = s.x2 - sx1
		var dz: float = s.z2 - sz1
		var l2 := dx * dx + dz * dz
		if l2 == 0.0:
			l2 = 1e-6
		var ia := maxi(0, int(floor((minf(s.x1, s.x2) - r - x0) / cell)))
		var ib := mini(bx - 1, int(floor((maxf(s.x1, s.x2) + r - x0) / cell)))
		var ja := maxi(0, int(floor((minf(s.z1, s.z2) - r - z0) / cell)))
		var jb := mini(bz - 1, int(floor((maxf(s.z1, s.z2) + r - z0) / cell)))
		var r2 := r * r
		for j in range(ja, jb + 1):
			var z := z0 + (j + 0.5) * cell
			for i in range(ia, ib + 1):
				var x := x0 + (i + 0.5) * cell
				var u := clampf(((x - sx1) * dx + (z - sz1) * dz) / l2, 0.0, 1.0)
				var qx := x - sx1 - dx * u
				var qz := z - sz1 - dz * u
				if qx * qx + qz * qz < r2:
					N[j * bx + i] = 1


func idx(x: float, z: float) -> int:
	var i := int(floor((x - x0) / cell))
	var j := int(floor((z - z0) / cell))
	return -1 if i < 0 or j < 0 or i >= bx or j >= bz else j * bx + i


func livre(x: float, z: float) -> bool:
	var k := idx(x, z)
	return k >= 0 and N[k] == 0


## A célula livre mais perto de (x, z) (até ~4 m), ou -1.
func soltar(x: float, z: float) -> int:
	var k := idx(x, z)
	if k >= 0 and N[k] == 0:
		return k
	var i0 := int(floor((x - x0) / cell))
	var j0 := int(floor((z - z0) / cell))
	for r in range(1, 9):
		for a in range(-r, r + 1):
			for q in 4:
				var i: int
				var j: int
				match q:
					0: i = i0 + a; j = j0 - r
					1: i = i0 + a; j = j0 + r
					2: i = i0 - r; j = j0 + a
					_: i = i0 + r; j = j0 + a
				if i < 0 or j < 0 or i >= bx or j >= bz:
					continue
				k = j * bx + i
				if N[k] == 0:
					return k
	return -1


## Linha reta livre entre dois pontos (amostrada a cada meia célula).
func linha(ax: float, az: float, tx: float, tz: float) -> bool:
	var d := sqrt((tx - ax) * (tx - ax) + (tz - az) * (tz - az))
	var n := int(ceil(d / (cell * 0.5)))
	for s in range(1, n + 1):
		var u := float(s) / n
		var k := idx(ax + (tx - ax) * u, az + (tz - az) * u)
		if k < 0 or N[k] != 0:
			return false
	return true


func _push(k: int, f: float) -> void:
	if _hn >= _heap.size():
		_heap.resize(_heap.size() * 2)
		_hf.resize(_hf.size() * 2)
	var i := _hn
	_hn += 1
	while i > 0:
		var pa := (i - 1) >> 1
		if _hf[pa] <= f:
			break
		_heap[i] = _heap[pa]
		_hf[i] = _hf[pa]
		i = pa
	_heap[i] = k
	_hf[i] = f


func _pop() -> int:
	var top := _heap[0]
	_hn -= 1
	var k := _heap[_hn]
	var f := _hf[_hn]
	var i := 0
	while true:
		var c := 2 * i + 1
		if c >= _hn:
			break
		if c + 1 < _hn and _hf[c + 1] < _hf[c]:
			c += 1
		if _hf[c] >= f:
			break
		_heap[i] = _heap[c]
		_hf[i] = _hf[c]
		i = c
	_heap[i] = k
	_hf[i] = f
	return top


## Caminho de (ax, az) a (tx, tz): lista de pontos [x, z] (sem o de partida), ou null.
func caminho(ax: float, az: float, tx: float, tz: float, maxNos: int = 900000):
	var s := soltar(ax, az)
	var g := soltar(tx, tz)
	if s < 0 or g < 0:
		return null
	if linha(ax, az, tx, tz):
		return [[tx, tz]]
	if _ag != null:
		var ids := _ag.get_id_path(Vector2i(s % bx, s / bx), Vector2i(g % bx, g / bx))
		if ids.is_empty():
			return null
		var cs := PackedInt32Array()
		cs.resize(ids.size())
		for q in ids.size():
			cs[q] = ids[q].y * bx + ids[q].x
		return _puxar(cs, ax, az, tx, tz)
	_busca += 1
	if _busca >= 0x7fffffff:
		_V.fill(0)
		_busca = 1
	var busca := _busca
	_hn = 0
	var gi := g % bx
	var gj := g / bx
	var di0 := absi((s % bx) - gi)
	var dj0 := absi((s / bx) - gj)
	_G[s] = 0.0
	_P[s] = -1
	_V[s] = busca
	_push(s, (di0 + dj0 + (1.4142 - 2.0) * mini(di0, dj0)) * 1.15)
	var nos := 0
	var achou := false
	while _hn > 0:
		var k := _pop()
		if k == g:
			achou = true
			break
		nos += 1
		if nos > maxNos:
			break
		var i := k % bx
		var j := k / bx
		var gk := _G[k]
		if i > 0 and j > 0 and i < bx - 1 and j < bz - 1:
			# interior (quase sempre): vizinhos sem testar a borda; mesma ordem de DIRS do JS
			var nE := N[k + 1] != 0
			var nW := N[k - 1] != 0
			var nS := N[k + bx] != 0
			var nNo := N[k - bx] != 0
			for q in 8:
				var nk: int
				var c: float
				match q:
					0:
						if nE: continue
						nk = k + 1; c = 1.0
					1:
						if nW: continue
						nk = k - 1; c = 1.0
					2:
						if nS: continue
						nk = k + bx; c = 1.0
					3:
						if nNo: continue
						nk = k - bx; c = 1.0
					4:
						nk = k + bx + 1
						if N[nk] != 0 or nE or nS: continue
						c = 1.4142
					5:
						nk = k - bx + 1
						if N[nk] != 0 or nE or nNo: continue
						c = 1.4142
					6:
						nk = k + bx - 1
						if N[nk] != 0 or nW or nS: continue
						c = 1.4142
					_:
						nk = k - bx - 1
						if N[nk] != 0 or nW or nNo: continue
						c = 1.4142
				var ng := gk + c
				if _V[nk] == busca and _G[nk] <= ng + 1e-6:
					continue
				_V[nk] = busca
				_G[nk] = ng
				_P[nk] = k
				var hi := absi(nk % bx - gi)
				var hj := absi(nk / bx - gj)
				_push(nk, ng + (hi + hj + (1.4142 - 2.0) * mini(hi, hj)) * 1.15)
			continue
		for q in 8:
			var di: int = DI[q]
			var dj: int = DJ[q]
			var ni := i + di
			var nj := j + dj
			if ni < 0 or nj < 0 or ni >= bx or nj >= bz:
				continue
			var nk := nj * bx + ni
			if N[nk] != 0:
				continue
			if di != 0 and dj != 0 and (N[j * bx + ni] != 0 or N[nj * bx + i] != 0):
				continue
			var ng: float = gk + DC[q]
			if _V[nk] == busca and _G[nk] <= ng + 1e-6:
				continue
			_V[nk] = busca
			_G[nk] = ng
			_P[nk] = k
			var hi := absi(ni - gi)
			var hj := absi(nj - gj)
			_push(nk, ng + (hi + hj + (1.4142 - 2.0) * mini(hi, hj)) * 1.15)
	if not achou:
		return null
	var cel := PackedInt32Array()
	var kk := g
	while kk != -1:
		cel.append(kk)
		kk = _P[kk]
	cel.reverse()
	return _puxar(cel, ax, az, tx, tz)


## Puxa o fio: do ponto atual, o mais longe que se enxerga (até 160 células à frente).
func _puxar(cel: PackedInt32Array, ax: float, az: float, tx: float, tz: float) -> Array:
	var out := []
	var cx := ax
	var cz := az
	var ii := 0
	var nc := cel.size()
	while ii < nc - 1:
		var jj := mini(nc - 1, ii + 160)
		while jj > ii + 1:
			var px := x0 + ((cel[jj] % bx) + 0.5) * cell
			var pz := z0 + ((cel[jj] / bx) + 0.5) * cell
			if linha(cx, cz, px, pz):
				break
			jj -= 1
		var x := x0 + ((cel[jj] % bx) + 0.5) * cell
		var z := z0 + ((cel[jj] / bx) + 0.5) * cell
		out.append([x, z])
		cx = x
		cz = z
		ii = jj
	out.append([tx, tz])
	return out
