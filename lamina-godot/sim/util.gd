# Utilidades comuns do porte (equivalentes das funções pequenas do JS: clamp, wrap, smooth,
# Math.round, Math.hypot, sort estável, `??`), e o gerador de números da simulação.
extends RefCounted

const PI2 := PI * 2.0
const D2R := PI / 180.0


## Gerador determinístico da simulação (sim.js `rng`): xorshift32, bit a bit igual ao JS.
class Rng:
	var s: int = 1

	func _init(seed: Variant = 1) -> void:
		s = int(seed) & 0xFFFFFFFF
		if s == 0:
			s = 1

	## próximo número em [0, 1) — `w.rand()` no JS
	func r() -> float:
		s = (s ^ (s << 13)) & 0xFFFFFFFF
		s = s ^ (s >> 17)
		s = (s ^ (s << 5)) & 0xFFFFFFFF
		return float(s % 100000) / 100000.0


static func clamp(v: float, a: float, b: float) -> float:
	return a if v < a else (b if v > b else v)


static func wrap(a: float) -> float:
	while a > PI:
		a -= PI2
	while a < -PI:
		a += PI2
	return a


static func smooth(u: float) -> float:
	return u * u * (3.0 - 2.0 * u)


## Math.round do JS: o meio vai para +infinito (o `round` do Godot afasta do zero)
static func jsround(x: float) -> float:
	var r := ceilf(x)
	if r - 0.5 > x:
		r -= 1.0
	return r


static func hypot(x: float, z: float) -> float:
	return sqrt(x * x + z * z)


static func hypot3(x: float, y: float, z: float) -> float:
	return sqrt(x * x + y * y + z * z)


## `a ?? b`
static func nz(v: Variant, def: Variant) -> Variant:
	return def if v == null else v


## `!!v` do JS
static func truthy(v: Variant) -> bool:
	return true if v else false


## Array.prototype.sort estável (o sort_custom do Godot não é estável). key(a) -> float, ordem crescente.
static func sort_by(arr: Array, key: Callable) -> Array:
	var ks: Array[float] = []
	for a in arr:
		ks.append(float(key.call(a)))
	var n := arr.size()
	for i in range(1, n):
		var v = arr[i]
		var k := ks[i]
		var j := i - 1
		while j >= 0 and ks[j] > k:
			arr[j + 1] = arr[j]
			ks[j + 1] = ks[j]
			j -= 1
		arr[j + 1] = v
		ks[j + 1] = k
	return arr


## Array.indexOf por identidade (o `find` do Godot compara dicionários por valor)
static func index_of(arr: Array, v: Variant) -> int:
	for i in arr.size():
		if is_same(arr[i], v):
			return i
	return -1


static func includes(arr: Array, v: Variant) -> bool:
	return index_of(arr, v) >= 0


## sorteio ponderado comum: opts = [[nome, peso], ...] → nome (`opts.find((o) => (r -= o[1]) <= 0) ?? opts[0]`)
static func sortear(opts: Array, r: float) -> Variant:
	var tot := 0.0
	for o in opts:
		tot += float(o[1])
	var x := r * tot
	for o in opts:
		x -= float(o[1])
		if x <= 0.0:
			return o[0]
	return opts[0][0]


## cópia rasa com campos trocados (`{ ...a, ...b }`)
static func spread(a: Dictionary, b: Dictionary = {}) -> Dictionary:
	var o := a.duplicate()
	for k in b:
		o[k] = b[k]
	return o
