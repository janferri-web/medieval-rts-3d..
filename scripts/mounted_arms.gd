class_name MountedArms
extends RefCounted
## Armas de quem luta a cavalo, feitas em codigo: yari (lanca), yumi (arco
## japones, que dobra de verdade), flecha e aljava.
## Eixos: +Y = para o lado do polegar (ponta da lanca, topo do arco);
## +Z = para o alvo. A origem e o centro da mao.

const ARROW := {"name": "Flecha", "kind": "kunai", "power": 1.6, "speed": 46.0, "hit_r": 0.05, "tip": 0.46, "embed": 0.14}
const LANCE_TIP := 1.72
const LANCE_TAIL := 0.88
const BOW_UP := 1.16
const BOW_DOWN := 0.60
const BRACE := 0.15  # da mao ate a corda solta
const DRAW := 0.56  # quanto a corda anda ate o fim
const ARROW_LEN := 0.88

const LACQUER := Color(0.028, 0.02, 0.02)
const RED := Color(0.30, 0.022, 0.018)
const RATTAN := Color(0.42, 0.25, 0.10)
const GOLD := Color(0.62, 0.42, 0.14)
const LEATHER := Color(0.10, 0.055, 0.032)
const BAMBOO := Color(0.40, 0.29, 0.13)

static var _mats := {}


## Junta tubos numa malha so, uma superficie por material.
class Forge:
	var parts := {}

	func _st(kind: String) -> SurfaceTool:
		if not parts.has(kind):
			var st := SurfaceTool.new()
			st.begin(Mesh.PRIMITIVE_TRIANGLES)
			parts[kind] = st
		return parts[kind]

	## Tubo por uma linha de pontos; raios (lado, frente) e cor em cada ponto.
	func tube(kind: String, pts: Array, radii: Array, cols: Array, sides := 8, flat := false, phase := 0.0) -> void:
		var st := _st(kind)
		var rings: Array = []
		var along := 0.0
		for i in pts.size():
			var a: Vector3 = pts[maxi(i - 1, 0)]
			var b: Vector3 = pts[mini(i + 1, pts.size() - 1)]
			var d := (b - a).normalized()
			var x := d.cross(Vector3.BACK if absf(d.z) < 0.9 else Vector3.UP).normalized()
			var z := x.cross(d).normalized()
			if i > 0:
				along += (pts[i] as Vector3).distance_to(pts[i - 1])
			var r: Vector2 = radii[i] if radii[i] is Vector2 else Vector2(radii[i], radii[i])
			var ring: Array = []
			for k in sides + 1:
				var an := phase + TAU * k / sides
				var off := x * cos(an) * r.x + z * sin(an) * r.y
				var n := (x * cos(an) / maxf(r.x, 0.0004) + z * sin(an) / maxf(r.y, 0.0004)).normalized()
				ring.append([(pts[i] as Vector3) + off, n, Vector2(float(k) / sides, along * 6.0), cols[i] if cols.size() > 1 else cols[0]])
			rings.append(ring)
		for i in rings.size() - 1:
			for k in sides:
				var q := [rings[i][k], rings[i + 1][k], rings[i + 1][k + 1], rings[i][k + 1]]
				for t: Array in [[0, 1, 2], [0, 2, 3]]:
					var pa: Vector3 = q[t[0]][0]
					var pb: Vector3 = q[t[1]][0]
					var pc: Vector3 = q[t[2]][0]
					var nn := (pc - pa).cross(pb - pa)
					if nn.length_squared() < 1e-16:
						continue
					nn = nn.normalized()
					var out: bool = nn.dot(q[t[0]][1] + q[t[1]][1] + q[t[2]][1]) > 0.0
					if not out:
						nn = -nn
					for j: int in (t if out else [t[0], t[2], t[1]]):
						st.set_color(q[j][3])
						st.set_uv(q[j][2])
						st.set_normal(nn if flat else q[j][1])
						st.add_vertex(q[j][0])

	func rod(kind: String, a: Vector3, b: Vector3, r0: float, r1: float, col: Color, sides := 8, flat := false) -> void:
		tube(kind, [a, a, b, b], [0.0, r0, r1, 0.0], [col], sides, flat)

	func done() -> MeshInstance3D:
		var mesh := ArrayMesh.new()
		for kind: String in parts:
			mesh = (parts[kind] as SurfaceTool).commit(mesh)
			mesh.surface_set_material(mesh.get_surface_count() - 1, MountedArms.material(kind))
		var mi := MeshInstance3D.new()
		mi.mesh = mesh
		mi.layers = 3
		return mi


static func material(kind: String) -> StandardMaterial3D:
	if _mats.has(kind):
		return _mats[kind]
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.albedo_texture = _grain(kind)
	m.texture_filter = BaseMaterial3D.TEXTURE_FILTER_LINEAR_WITH_MIPMAPS_ANISOTROPIC
	match kind:
		"laca":
			m.roughness = 0.24
			m.metallic_specular = 0.6
			m.rim_enabled = true
			m.rim = 0.25
		"aco":
			m.metallic = 0.85
			m.roughness = 0.27
		"pano":
			m.roughness = 0.9
			m.cull_mode = BaseMaterial3D.CULL_DISABLED
	_mats[kind] = m
	return m


## Veio fino ao longo da peca (fibra, riscos do aco, fio).
static func _grain(kind: String) -> ImageTexture:
	var img := Image.create(64, 128, false, Image.FORMAT_RGB8)
	var n := FastNoiseLite.new()
	n.seed = kind.hash() % 1000
	n.frequency = 0.05
	for y in 128:
		for x in 64:
			# fecha em volta do tubo
			var a := TAU * x / 64.0
			var k := n.get_noise_3d(cos(a) * 26.0, sin(a) * 26.0, y * (0.35 if kind != "pano" else 3.0))
			var v := clampf((0.86 if kind != "aco" else 0.92) + k * (0.42 if kind == "pano" else 0.26), 0.0, 1.0)
			img.set_pixel(x, y, Color(v, v, v))
	img.generate_mipmaps()
	return ImageTexture.create_from_image(img)


# ------------------------------------------------------------------ yari

static func lance() -> Node3D:
	var f := Forge.new()
	var top := LANCE_TIP - 0.44  # onde a lamina entra na haste
	# haste de carvalho com laca: preta, vermelha perto da ponta
	f.tube("laca", [Vector3(0, -LANCE_TAIL + 0.07, 0), Vector3(0, -0.2, 0), Vector3(0, top - 0.52, 0), Vector3(0, top - 0.515, 0), Vector3(0, top, 0)],
		[0.0155, 0.0165, 0.0155, 0.0155, 0.0148], [LACQUER, LACQUER, LACQUER, RED, RED], 10)
	# ponteira de ferro
	f.tube("aco", [Vector3(0, -LANCE_TAIL, 0), Vector3(0, -LANCE_TAIL + 0.012, 0), Vector3(0, -LANCE_TAIL + 0.05, 0), Vector3(0, -LANCE_TAIL + 0.09, 0), Vector3(0, -LANCE_TAIL + 0.09, 0)],
		[0.0, 0.013, 0.021, 0.0185, 0.0], [Color(0.34, 0.33, 0.32)], 10)
	# pegada: couro trancado
	for i in 15:
		var y := -0.17 + i * 0.024
		f.tube("pano", [Vector3(0, y, 0), Vector3(0, y + 0.012, 0), Vector3(0, y + 0.024, 0)], [0.0168, 0.0186, 0.0168], [LEATHER.lightened(0.05 if i % 2 == 0 else 0.0)], 8)
	# aneis de cobre dourado e fio enrolado antes da ponta
	for y: float in [-0.19, 0.20, top - 0.52, top - 0.20, top - 0.03]:
		f.tube("aco", [Vector3(0, y, 0), Vector3(0, y, 0), Vector3(0, y + 0.007, 0), Vector3(0, y + 0.014, 0), Vector3(0, y + 0.014, 0)], [0.014, 0.0185, 0.0205, 0.0185, 0.014], [GOLD], 10)
	for i in 13:
		var y := top - 0.185 + i * 0.0115
		f.tube("laca", [Vector3(0, y, 0), Vector3(0, y + 0.0057, 0), Vector3(0, y + 0.0115, 0)], [0.0152, 0.0172, 0.0152], [LACQUER.lightened(0.04)], 8)
	# lamina: losango, engrossa no meio e fecha em ponta; duas asas curtas
	var steel := Color(0.70, 0.72, 0.75)
	f.tube("aco", [Vector3(0, top - 0.005, 0), Vector3(0, top + 0.0, 0), Vector3(0, top + 0.05, 0), Vector3(0, top + 0.05, 0)], [0.0, 0.0155, 0.0125, 0.0], [GOLD.darkened(0.25)], 8)
	f.tube("aco", [Vector3(0, top + 0.04, 0), Vector3(0, top + 0.10, 0), Vector3(0, top + 0.14, 0), Vector3(0, top + 0.27, 0), Vector3(0, top + 0.37, 0), Vector3(0, LANCE_TIP, 0)],
		[Vector2(0.011, 0.010), Vector2(0.012, 0.009), Vector2(0.022, 0.0085), Vector2(0.020, 0.008), Vector2(0.0155, 0.006), Vector2(0.0, 0.0)], [steel], 4, true)
	for s: float in [-1.0, 1.0]:
		f.tube("aco", [Vector3(s * 0.006, top + 0.118, 0), Vector3(s * 0.045, top + 0.121, 0), Vector3(s * 0.078, top + 0.136, 0), Vector3(s * 0.098, top + 0.172, 0)],
			[Vector2(0.007, 0.014), Vector2(0.0055, 0.0115), Vector2(0.0045, 0.009), Vector2(0.0, 0.0)], [steel], 4, true)
	# crina vermelha amarrada embaixo da lamina
	for i in 26:
		var a := TAU * i / 26.0 + (i % 3) * 0.05
		var out := Vector3(cos(a), 0, sin(a))
		var l := 0.13 + 0.05 * fposmod(i * 0.618, 1.0)
		var p0 := Vector3(0, top - 0.035, 0) + out * 0.013
		f.tube("pano", [p0, p0 + out * 0.02 - Vector3(0, l * 0.35, 0), p0 + out * 0.022 - Vector3(0, l * 0.75, 0), p0 + out * 0.012 - Vector3(0, l, 0)], [0.0035, 0.0055, 0.004, 0.0005], [RED.lightened(0.05 * (i % 3))], 4)
	var root := Node3D.new()
	root.name = "Yari"
	root.add_child(f.done())
	return root


# ------------------------------------------------------------------ yumi

## Arco assimetrico: a mao fica no terco de baixo. `pull` 0..1 dobra os bracos.
class Bow:
	extends Node3D
	var pull := 0.0
	var cant := 0.0
	var side := 1.0  # a flecha passa do lado do polegar
	var arrow: Node3D
	var _built := -1.0
	var _wood := MeshInstance3D.new()
	var _line := MeshInstance3D.new()
	var _im := ImmediateMesh.new()

	func _ready() -> void:
		if arrow:  # ja montado (vitrine da loja)
			return
		name = "Yumi"
		_wood.layers = 3
		add_child(_wood)
		_line.mesh = _im
		_line.layers = 3
		add_child(_line)
		arrow = MountedArms.arrow()
		arrow.visible = false
		add_child(arrow)
		set_pull(0.0)

	func nock() -> Vector3:
		return Vector3(0, 0.03, -(MountedArms.BRACE + MountedArms.DRAW * pull))

	var lacquer := MountedArms.LACQUER
	var band := MountedArms.RED.lightened(0.04)
	var size := 1.0  # so a madeira encolhe; a corda acompanha

	func set_pull(p: float) -> void:
		pull = p
		if arrow:
			arrow.position = nock() + Vector3(-side * 0.014, 0, MountedArms.ARROW_LEN * 0.5 + 0.02)
			arrow.basis = Basis(Vector3.BACK, Vector3.UP, Vector3.LEFT)
		if absf(p - _built) < 0.012 and p != 0.0:
			_string()
			return
		if p == _built:
			return
		_built = p
		var f := MountedArms.Forge.new()
		for up: bool in [true, false]:
			var pts: Array = []
			var rad: Array = []
			var col: Array = []
			var n := 26 if up else 17
			for i in n + 1:
				var s := float(i) / n
				pts.append(_limb(s, up))
				var r := lerpf(0.0155, 0.0075, pow(s, 1.4))
				rad.append(Vector2(r, r * 0.82))
				# rattan vermelho em faixas sobre laca preta
				var ring := fposmod(s * (11.0 if up else 7.0), 1.0) < 0.28 or s > 0.9
				col.append(band if ring else lacquer)
			f.tube("laca", pts, rad, col, 8)
			for b in (6 if up else 4):  # amarracoes de rattan em relevo
				var s := (b + 0.75) / (6.6 if up else 4.6)
				var q := _limb(s, up)
				var d := (_limb(s + 0.01, up) - q).normalized()
				var r := lerpf(0.0155, 0.0075, pow(s, 1.4)) + 0.002
				f.tube("pano", [q, q, q + d * 0.012, q + d * 0.024, q + d * 0.024], [r * 0.8, r, r * 1.08, r, r * 0.8], [MountedArms.RATTAN], 8)
			var t := _limb(1.0, up)  # ponta de osso onde a corda prende
			var dt := (t - _limb(0.95, up)).normalized()
			f.rod("laca", t - dt * 0.012, t + dt * 0.022, 0.0075, 0.004, Color(0.55, 0.50, 0.40), 6)
		for i in 9:  # couro na pegada
			var y := -0.055 + i * 0.0125
			var ring: Array = []
			for k in 3:
				var yy := y + k * 0.00625
				ring.append(_limb(absf(yy) / (MountedArms.BOW_UP if yy > 0.0 else MountedArms.BOW_DOWN), yy > 0.0))
			f.tube("pano", ring, [0.0165, 0.0182, 0.0165], [Color(0.16, 0.10, 0.07)], 8)
		var made := f.done()
		_wood.mesh = made.mesh
		made.free()
		_string()

	## Ponto do braco do arco: s = 0 na mao .. 1 na ponta.
	func _limb(s: float, up: bool) -> Vector3:
		var l := (MountedArms.BOW_UP if up else MountedArms.BOW_DOWN) * size
		var bend := pow(s, 1.9)
		var back := -(MountedArms.BRACE + 0.035) * bend + 0.045 * sin(PI * s) * (1.0 if up else 0.7)
		back += 0.05 * maxf(s - 0.8, 0.0) / 0.2 * (1.0 - pull * 0.5)  # ponta recurva
		back -= pull * (0.25 if up else 0.17) * bend
		var y := l * s * (1.0 - pull * 0.085 * s)
		return Vector3(0, y if up else -y, back)

	func _string() -> void:
		_im.clear_surfaces()
		_im.surface_begin(Mesh.PRIMITIVE_TRIANGLES, MountedArms.material("pano"))
		_im.surface_set_color(Color(0.62, 0.56, 0.42))
		var chain := [_limb(1.0, true), nock() + Vector3(0, 0.02, 0), nock() - Vector3(0, 0.02, 0), _limb(1.0, false)]
		for i in 3:
			var a: Vector3 = chain[i]
			var b: Vector3 = chain[i + 1]
			for w: Vector3 in [Vector3(0.0028, 0, 0), Vector3(0, 0, 0.0028)]:
				_im.surface_set_normal(Vector3.BACK if w.x > 0.0 else Vector3.RIGHT)
				for q: Vector3 in [a - w, a + w, b + w, a - w, b + w, b - w]:
					_im.surface_set_uv(Vector2(0.5, q.y))
					_im.surface_add_vertex(q)
		_im.surface_end()


# ------------------------------------------------------------------ flecha e aljava

## Solta uma flecha de verdade (a pe ou a cavalo); com fogo, se houver.
static func shoot(p: Player, from: Vector3, dir: Vector3, pull: float) -> Thrown:
	var th := Thrown.launch(p.get_parent(), "flecha", Transform3D(Basis.IDENTITY, from), dir * float(ARROW["speed"]), p.targets)
	th.data = th.data.duplicate()
	th.data["power"] = lerpf(0.7, 1.7, smoothstep(0.55, 1.0, pull)) * Arms.stat(Arms.bow, "power") * (Purse.BOW if Purse.bow else 1.0)
	if Purse.fire > 0:
		Purse.fire -= 1
		var f := Burn.flame(0.3)
		f.position.x = 0.36
		th.model.add_child(f)
		th.landed.connect(func(t: Node, _p: float):
			if t is Enemy and not (t as Enemy).is_dead():
				Burn.start(t))
	th.landed.connect(func(t: Node, k: float): p.attack_landed.emit(t, k))
	th.blocked.connect(func(t: Node): p.attack_blocked.emit(t))
	return th


## Flecha com a ponta em +X (como as kunais), centro no meio.
static func arrow() -> Node3D:
	var root := Node3D.new()
	root.name = "Flecha"
	var f := Forge.new()
	var h := ARROW_LEN * 0.5
	f.rod("laca", Vector3(-h, 0, 0), Vector3(h, 0, 0), 0.0048, 0.0045, BAMBOO, 6)
	for x: float in [-0.12, 0.08, 0.27]:  # nos do bambu
		f.rod("laca", Vector3(x, 0, 0), Vector3(x + 0.006, 0, 0), 0.0057, 0.0057, BAMBOO.darkened(0.45), 6)
	f.rod("pano", Vector3(h - 0.05, 0, 0), Vector3(h, 0, 0), 0.0058, 0.0058, RED, 6)
	f.tube("aco", [Vector3(h - 0.005, 0, 0), Vector3(h + 0.012, 0, 0), Vector3(h + 0.03, 0, 0), Vector3(h + 0.075, 0, 0)], [Vector2(0.004, 0.004), Vector2(0.0045, 0.0045), Vector2(0.011, 0.004), Vector2(0, 0)], [Color(0.62, 0.63, 0.66)], 4, true)
	f.rod("pano", Vector3(-h - 0.012, 0, 0), Vector3(-h + 0.01, 0, 0), 0.0055, 0.0055, Color(0.5, 0.45, 0.35), 6)
	var st := f._st("pano")
	for i in 3:  # penas de falcao, com barras escuras
		var a := TAU * i / 3.0
		var out := Vector3(0, cos(a), sin(a))
		var n := Vector3.RIGHT.cross(out)
		for j in 8:
			var x0 := -h + 0.025 + j * 0.0175
			var x1 := x0 + 0.0175
			var w0 := 0.021 * minf(1.0, (8 - j) / 3.0) if j > 0 else 0.017
			var w1 := 0.021 * minf(1.0, (7 - j) / 3.0)
			st.set_color(Color(0.50, 0.44, 0.35) if j % 3 != 1 else Color(0.09, 0.06, 0.045))
			st.set_normal(n)
			for q: Vector3 in [Vector3(x0, 0, 0), Vector3(x0, 0, 0) + out * w0, Vector3(x1, 0, 0) + out * w1, Vector3(x0, 0, 0), Vector3(x1, 0, 0) + out * w1, Vector3(x1, 0, 0)]:
				st.set_uv(Vector2(q.x * 8.0, 0.3))
				st.add_vertex(q)
	root.add_child(f.done())
	return root


## Aljava aberta (ebira): flechas em leque. +Y = para as penas.
static func quiver() -> Node3D:
	var f := Forge.new()
	f.tube("laca", [Vector3(0, -0.30, 0), Vector3(0, -0.30, 0), Vector3(0, -0.27, 0), Vector3(0, -0.08, 0), Vector3(0, -0.06, 0), Vector3(0, -0.06, 0)],
		[Vector2(0, 0), Vector2(0.066, 0.04), Vector2(0.072, 0.045), Vector2(0.070, 0.044), Vector2(0.076, 0.05), Vector2(0.0, 0.0)], [LACQUER.lightened(0.015)], 14)
	for y: float in [-0.255, -0.105]:
		f.tube("pano", [Vector3(0, y, 0), Vector3(0, y + 0.01, 0), Vector3(0, y + 0.02, 0)], [Vector2(0.0725, 0.0465), Vector2(0.0755, 0.0495), Vector2(0.0725, 0.0465)], [RED.lightened(0.03)], 14)
	f.rod("pano", Vector3(-0.055, 0.03, 0.03), Vector3(0.055, 0.03, 0.03), 0.007, 0.007, RED.lightened(0.05), 6)
	var root := Node3D.new()
	root.name = "Aljava"
	root.add_child(f.done())
	for i in 11:
		var a := arrow()
		var x := lerpf(-0.045, 0.045, i / 10.0)
		var tilt := Basis(Vector3.BACK, -x * 2.6) * Basis(Vector3.RIGHT, (i % 3 - 1) * 0.05)
		# penas para cima, ponta para baixo
		a.transform = Transform3D(tilt * Basis(Vector3.DOWN, Vector3.RIGHT, Vector3.BACK), Vector3(x, -0.22, (i % 3 - 1) * 0.014) + tilt * Vector3(0, ARROW_LEN * 0.5, 0))
		root.add_child(a)
	return root
