class_name RockKit
extends RefCounted
## Pedras talhadas: cada uma e um solido cortado por planos (como rocha
## quebrada de verdade), com as quinas gastas. Varias entram na mesma malha.
## O topo fica reto: da para pisar e, mais tarde, escalar.

var v := PackedVector3Array()
var n := PackedVector3Array()
var c := PackedColorArray()
var ix := PackedInt32Array()

static var _noise: FastNoiseLite


## Acrescenta uma pedra de tamanho `size` centrada em `xf`. Devolve os cantos
## (no espaco local) para a colisao.
func rock(xf: Transform3D, size: Vector3, seed_n: int, col: Color, moss := 0.6, sub := 6, block := true) -> PackedVector3Array:
	if _noise == null:
		_noise = FastNoiseLite.new()
		_noise.frequency = 0.5
	var r := RandomNumberGenerator.new()
	r.seed = seed_n
	var h := size * 0.5
	var pn: Array[Vector3] = []
	var pd := PackedFloat32Array()
	var tilt := 0.16 if block else 0.3
	for i in 6:
		var d := Vector3.ZERO
		d[i / 2] = 1.0 if i % 2 else -1.0
		var k := 0.02 if i == 3 else tilt
		pn.append((d + Vector3(r.randf_range(-k, k), r.randf_range(-k, k), r.randf_range(-k, k))).normalized())
		pd.append(h[i / 2])
	for i in (8 if block else 14):
		var d := Vector3(r.randf_range(-1, 1), r.randf_range(-0.5, 0.75) if block else r.randf_range(-0.8, 1), r.randf_range(-1, 1)).normalized()
		var reach := absf(d.x) * h.x + absf(d.y) * h.y + absf(d.z) * h.z
		pn.append(d)
		pd.append(reach * (r.randf_range(0.68, 0.86) if block else r.randf_range(0.56, 0.78)))
	var off := Vector3(seed_n % 97, seed_n % 31, seed_n % 53)
	var soft := 34.0 / minf(size.x, minf(size.y, size.z))
	# junto a cada quina a grade se aperta: o canto fica vivo, nao inchado
	var grid := PackedFloat32Array()
	for i in sub + 1:
		var g := 2.0 * i / sub - 1.0
		grid.append(signf(g) * pow(absf(g), 0.72))
	var hull := PackedVector3Array()
	for f in 6:
		var ax := f / 2
		var s := 1.0 if f % 2 else -1.0
		var o := v.size()
		for j in sub + 1:
			for i in sub + 1:
				var q := Vector3.ZERO
				q[ax] = s
				q[(ax + 1) % 3] = grid[i] * s
				q[(ax + 2) % 3] = grid[j]
				var d := (q * h).normalized()
				var best := INF
				var near := PackedFloat32Array()
				for t in pn.size():
					var g := pn[t].dot(d)
					var e := pd[t] / g if g > 0.02 else 1e6
					near.append(e)
					best = minf(best, e)
				var nn := Vector3.ZERO
				for t in pn.size():
					nn += pn[t] * exp(-(near[t] - best) * soft)
				nn = nn.normalized()
				var p := d * best
				if i % 2 == 0 and j % 2 == 0:
					hull.append(p)
				var bump := _noise.get_noise_3dv(p + off)
				if nn.y < 0.9:
					p += nn * bump * minf(0.4, size.y * 0.1)
				v.append(xf * p)
				n.append((xf.basis * nn).normalized())
				# mais escura embaixo: sombra de contato de graca
				var tone := lerpf(0.6, 1.05, smoothstep(-h.y, h.y * 0.2, p.y)) * (1.0 + bump * 0.18)
				c.append(Color(col.r * tone, col.g * tone, col.b * tone, moss))
		for j in sub:
			for i in sub:
				var a := o + j * (sub + 1) + i
				ix.append_array([a, a + sub + 1, a + 1, a + 1, a + sub + 1, a + sub + 2])
	return hull


func mesh() -> ArrayMesh:
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_NORMAL] = n
	arr[Mesh.ARRAY_COLOR] = c
	arr[Mesh.ARRAY_INDEX] = ix
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	m.surface_set_material(0, MapMaterials.rocks())
	return m
