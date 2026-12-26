class_name FerryLanding
extends Node3D
## O ancoradouro do Goro na outra margem: a balsa velha puxada para a terra, dois
## mouroes com lanterna e as pedras que marcam a roda da luta.

const WOOD := Color(0.16, 0.105, 0.065)
const ROPE := Color(0.42, 0.33, 0.19)


static func place(v: Valley) -> FerryLanding:
	var n := FerryLanding.new()
	n.name = "Ancoradouro"
	v.add_child(n)
	n._build(v)
	return n


func _build(v: Valley) -> void:
	var mid: Vector2 = Duels.ROSTER["goro"]["ring"]
	var ground := func(x: float, z: float) -> Vector3: return Vector3(x, v.ground(x, z), z)
	var p := SmithyProps.Piece.new()
	for i in 14:  # pedras chatas em roda, com falhas
		if i in [3, 9]:
			continue
		var a := TAU * i / 14.0
		var at: Vector3 = ground.call(mid.x + cos(a) * 8.3, mid.y + sin(a) * 8.3)
		var r := 0.2 + 0.07 * sin(i * 5.3)
		p.tubes.tube("ferro", [at + Vector3(0, -0.12, 0), at + Vector3(0, -0.1, 0), at + Vector3(0.02, 0.07, 0), at + Vector3(0.03, 0.1, 0.01)], [Vector2(r * 0.7, r * 0.6), Vector2(r, r * 0.8), Vector2(r * 0.85, r * 0.7), 0.0], [Color(0.24, 0.25, 0.23).lightened(0.05 * (i % 3))], 7, true)
	for s: float in [-1.0, 1.0]:
		var foot: Vector3 = ground.call(mid.x + s * 4.2, mid.y - 9.0)
		p.tubes.tube("madeira", [foot + Vector3(0, -0.5, 0), foot + Vector3(0.03 * s, 1.0, 0), foot + Vector3(0.0, 2.25, 0)], [0.1, 0.09, 0.075], [WOOD], 8)
		p.rod("madeira", foot + Vector3(0, 2.05, 0), foot + Vector3(-0.42 * s, 2.12, 0), 0.035, 0.03, WOOD.lightened(0.05), 6)
		for k in 4:
			p.rod("couro", foot + Vector3(0, 0.8 + k * 0.045, 0), foot + Vector3(0, 0.84 + k * 0.045, 0), 0.108, 0.108, ROPE.darkened(0.08 * (k % 2)), 9)
		_lamp(foot + Vector3(-0.4 * s, 1.98, 0))
		_solid(foot + Vector3(0, 1.0, 0), Vector3(0.22, 2.3, 0.22), 0.0)
	# a balsa: troncos lado a lado, tabuas por cima, encalhada de proa para o rio
	var c: Vector3 = ground.call(mid.x, mid.y - 11.6)
	var fore: Vector3 = ground.call(mid.x, mid.y - 13.6)
	var tilt := atan2(fore.y - c.y, -2.0)
	var b := Basis(Vector3.UP, 0.12) * Basis(Vector3.RIGHT, clampf(PI - absf(tilt), 0.0, 0.5) * -signf(c.y - fore.y))
	c.y += 0.16
	for i in 7:
		var x := (i - 3) * 0.36
		p.tubes.tube("madeira", [c + b * Vector3(x, 0, -2.3 - 0.1 * (i % 2)), c + b * Vector3(x, 0, -2.25), c + b * Vector3(x, 0, 2.2), c + b * Vector3(x, 0, 2.25 + 0.08 * (i % 3))], [0.0, 0.165, 0.18, 0.0], [WOOD.darkened(0.1 * (i % 2))], 8)
	for i in 5:
		var z := -1.8 + i * 0.9
		p.rod("madeira", c + b * Vector3(-1.32, 0.2, z), c + b * Vector3(1.32, 0.2, z), 0.055, 0.055, WOOD.lightened(0.06), 6)
	for x: float in [-1.0, 1.0]:  # corda dos mouroes ate a balsa, frouxa
		var a0: Vector3 = ground.call(mid.x + x * 4.2, mid.y - 9.0) + Vector3(0, 0.9, 0)
		var a1 := c + b * Vector3(x * 1.2, 0.25, 1.9)
		p.tubes.tube("couro", [a0, a0.lerp(a1, 0.35) + Vector3(0, -0.45, 0), a0.lerp(a1, 0.7) + Vector3(0, -0.42, 0), a1], [0.022, 0.022, 0.022, 0.022], [ROPE], 5)
	var mi := SmithyProps.single(p)
	mi.layers = 1
	mi.visibility_range_end = 70.0
	add_child(mi)
	_solid(c, Vector3(2.7, 0.55, 4.5), 0.12)


func _solid(at: Vector3, size: Vector3, yaw: float) -> void:
	var body := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	var box := BoxShape3D.new()
	box.size = size
	cs.shape = box
	body.position = at
	body.rotation.y = yaw
	body.add_child(cs)
	add_child(body)


func _lamp(at: Vector3) -> void:
	var slot := Node3D.new()
	slot.position = at
	add_child(slot)
	var body := SmithyProps.single(GoroLook._make_lamp())
	body.scale = Vector3.ONE * 1.6
	body.visibility_range_end = 45.0
	slot.add_child(body)
	var glow := MeshInstance3D.new()
	var s := SphereMesh.new()
	s.radius = 0.055
	s.height = 0.13
	s.radial_segments = 8
	s.rings = 4
	glow.mesh = s
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.albedo_color = GoroLook.LAMP
	glow.material_override = m
	glow.position.y = -0.13
	glow.visibility_range_end = 90.0
	slot.add_child(glow)
