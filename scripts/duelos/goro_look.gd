class_name GoroLook
extends RefCounted
## O que o Goro veste por cima do corpo: chapeu de palha largo, capa de junco em
## tres camadas e a lanterna da balsa na cintura.

const STRAW := Color(0.5, 0.36, 0.16)
const REED := Color(0.235, 0.215, 0.09)
const MOSS := Color(0.11, 0.155, 0.07)
const LAMP := Color(1.0, 0.62, 0.24)

static var _hat: Mesh
static var _cloak: Mesh
static var _lamp: Mesh


## lit = com a lanterna acesa (o reflexo de agua nao tem luz).
static func wear(b: Samurai, lit := true) -> void:
	if _hat == null:
		_hat = _take(_make_hat())
		for i in _hat.get_surface_count():  # a aba se ve por baixo tambem
			var both := _hat.surface_get_material(i).duplicate() as BaseMaterial3D
			both.cull_mode = BaseMaterial3D.CULL_DISABLED
			_hat.surface_set_material(i, both)
		_cloak = _take(_make_cloak())
		_lamp = _take(_make_lamp())
	_hang(b, "Head", _hat, Vector3(0, 0.17, 0.0), Vector3(-0.1, 0, 0))
	_hang(b, "UpperChest" if b.skeleton.find_bone("UpperChest") >= 0 else "Chest", _cloak, Vector3(0, 0.12, -0.01))
	var slot := _hang(b, "Hips", _lamp, Vector3(0.24, -0.07, 0.08))
	if lit:
		var glow := MeshInstance3D.new()
		glow.name = "Chama"
		var s := SphereMesh.new()
		s.radius = 0.034
		s.height = 0.085
		s.radial_segments = 8
		s.rings = 4
		glow.mesh = s
		var m := StandardMaterial3D.new()
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		m.albedo_color = LAMP
		glow.material_override = m
		glow.position = Vector3(0.24, -0.15, 0.08)
		glow.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		slot.add_child(glow)
		var l := OmniLight3D.new()
		l.name = "Lanterna"
		l.light_color = LAMP
		l.light_energy = 0.9
		l.omni_range = 3.2
		l.shadow_enabled = false
		l.position = glow.position + Vector3(0.05, 0, 0.1)
		slot.add_child(l)


static func _hang(b: Samurai, bone: String, mesh: Mesh, at: Vector3, turn := Vector3.ZERO) -> BoneAttachment3D:
	var slot := BoneAttachment3D.new()
	b.skeleton.add_child(slot)
	slot.bone_name = bone
	slot.set_meta("goro", bone)
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.layers = 3
	mi.position = at
	mi.rotation = turn
	slot.add_child(mi)
	return slot


static func _take(p: SmithyProps.Piece) -> Mesh:
	var mi := SmithyProps.single(p)
	var m := mi.mesh
	mi.free()
	return m


## Aba larga e caida, gomos de palha costurados e a fita verde-musgo.
static func _make_hat() -> SmithyProps.Piece:
	var p := SmithyProps.Piece.new()
	p.lathe("couro", [Vector2(0.4, -0.085), Vector2(0.405, -0.075), Vector2(0.27, -0.005), Vector2(0.15, 0.062), Vector2(0.075, 0.115), Vector2(0.0, 0.14)], STRAW, 22)
	p.lathe("couro", [Vector2(0.0, 0.095), Vector2(0.07, 0.096)], STRAW.darkened(0.5), 22)
	p.lathe("couro", [Vector2(0.395, -0.09), Vector2(0.25, -0.022), Vector2(0.1, 0.05)], STRAW.darkened(0.55), 22)
	for i in 22:  # varetas de cima ate a aba
		var a := TAU * i / 22.0
		var d := Vector3(cos(a), 0, sin(a))
		p.tubes.tube("couro", [d * 0.05 + Vector3(0, 0.127, 0), d * 0.15 + Vector3(0, 0.066, 0), d * 0.27 + Vector3(0, -0.001, 0), d * 0.415 + Vector3(0, -0.082 - 0.012 * (i % 3), 0)],
			[0.004, 0.0052, 0.0058, 0.003], [STRAW.lightened(0.12) if i % 2 else STRAW.darkened(0.16)], 5)
	for r: Array in [[0.165, 0.057, 0.0075, MOSS], [0.29, -0.01, 0.0045, STRAW.darkened(0.35)], [0.4, -0.08, 0.007, STRAW.darkened(0.25)]]:
		_hoop(p, r[0], r[1], r[2], r[3])
	return p


static func _hoop(p: SmithyProps.Piece, r: float, y: float, w: float, col: Color) -> void:
	var pts: Array = []
	var rad: Array = []
	for i in 25:
		var a := TAU * i / 23.0
		pts.append(Vector3(cos(a) * r, y, sin(a) * r))
		rad.append(w)
	p.tubes.tube("couro", pts, rad, [col], 5)


## Feixes de junco em tres andares, abertos na frente para os bracos trabalharem.
static func _make_cloak() -> SmithyProps.Piece:
	var p := SmithyProps.Piece.new()
	for tier in 3:
		var y0: float = [0.1, 0.035, -0.06][tier]
		var long: float = [0.24, 0.31, 0.4][tier]
		var n: int = [20, 24, 26][tier]
		var wide: float = [0.17, 0.215, 0.235][tier]
		for i in n:
			var s := (i + 0.5) / n
			var a := lerpf(-0.62, PI + 0.62, s)  # do ombro esquerdo ao direito, por tras
			var d := Vector3(cos(a), 0, -sin(a))
			var j := sin(i * 12.9 + tier * 4.1)
			var top := Vector3(d.x * wide * 0.8, y0 - 0.035 * absf(d.x), d.z * wide * 0.62)
			var mid := Vector3(d.x * (wide + 0.055), y0 - long * 0.42, d.z * (wide * 0.72 + 0.045))
			var low := Vector3(d.x * (wide + 0.075 + 0.02 * j), y0 - long * (1.0 + 0.14 * j), d.z * (wide * 0.76 + 0.07))
			var col := REED.lerp(MOSS, clampf(0.35 + 0.5 * j + 0.15 * tier, 0.0, 1.0))
			p.tubes.tube("couro", [top, mid, low], [Vector2(0.013, 0.007), Vector2(0.021, 0.0075), Vector2(0.006, 0.003)], [col.lightened(0.05 * (i % 3))], 5)
	var rope: Array = []
	var rad: Array = []
	for i in 19:  # gola de corda, com o no na frente
		var a := lerpf(-PI * 0.45, PI * 1.45, i / 18.0)
		rope.append(Vector3(cos(a) * 0.145, 0.112 - 0.05 * maxf(-sin(a), 0.0), -sin(a) * 0.115))
		rad.append(0.0125 + 0.002 * (i % 2))
	p.tubes.tube("couro", rope, rad, [Color(0.4, 0.31, 0.17)], 7)
	return p


static func _make_lamp() -> SmithyProps.Piece:
	var p := SmithyProps.Piece.new()
	var bronze := Color(0.12, 0.2, 0.16)
	p.lathe("ferro", [Vector2(0.0, -0.135), Vector2(0.048, -0.133), Vector2(0.05, -0.12), Vector2(0.0, -0.119)], bronze, 10)
	p.lathe("ferro", [Vector2(0.052, -0.042), Vector2(0.05, -0.036), Vector2(0.022, -0.012), Vector2(0.0, -0.006)], bronze, 10)
	for i in 5:
		var d := Vector3(cos(TAU * i / 5.0), 0, sin(TAU * i / 5.0)) * 0.044
		p.rod("ferro", d + Vector3(0, -0.124, 0), d + Vector3(0, -0.038, 0), 0.0042, 0.0042, bronze.lightened(0.08), 5)
	p.tubes.tube("couro", [Vector3(0, -0.01, 0), Vector3(-0.02, 0.03, -0.01), Vector3(-0.06, 0.06, -0.03)], [0.005, 0.005, 0.005], [Color(0.3, 0.22, 0.12)], 5)
	return p
