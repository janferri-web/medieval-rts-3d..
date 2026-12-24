class_name VillageDecor
extends Node3D
## Vida ao ar livre em Rocca Bellavalle. Etapa 1: cais, ponte de pedra e portao.
## Pecas feitas por contas (com as texturas da vila), barril e caixa do navio,
## tudo sem texto na tela, deixando o meio dos caminhos livre.

const ROPE := Color(0.56, 0.45, 0.27, 1.0)
const IRON := Color(0.13, 0.12, 0.12, 1.0)
const WOOD := Color(0.36, 0.25, 0.16, 0.6)
const STONE := Color(0.72, 0.64, 0.52, 0.5)
const CLOTH := Color(0.47, 0.37, 0.23, 1.0)
const LEAF := Color(0.2, 0.34, 0.14, 1.0)
const MOSS := Color(0.26, 0.33, 0.14, 1.0)

const NET := """
shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_disabled;
void fragment() {
	vec2 g = UV * vec2(22.0, 12.0);
	g += vec2(sin(g.y * 2.1), sin(g.x * 1.7)) * 0.07;
	vec2 f = abs(fract(g + vec2(g.y, -g.x) * 0.0) - 0.5);
	if (max(f.x, f.y) < 0.4) {
		discard;
	}
	ALBEDO = pow(vec3(0.36, 0.31, 0.23), vec3(2.2));
	ROUGHNESS = 1.0;
}
"""

var v: Abrigo
var rnd := RandomNumberGenerator.new()
var placed: Array = []  # [tipo, lugar] (os testes conferem)
var _kits := {}  # quadra de 24 m -> MeshKit
var _props := {}  # modelo -> transformacoes
var _net_mat: ShaderMaterial
var _glow: StandardMaterial3D


func setup(map: Abrigo) -> void:
	v = map
	name = "Decoracao da vila"
	rnd.seed = 411
	var sh := Shader.new()
	sh.code = NET
	_net_mat = ShaderMaterial.new()
	_net_mat.shader = sh
	_glow = StandardMaterial3D.new()
	_glow.albedo_color = Color(1.0, 0.68, 0.3)
	_glow.emission_enabled = true
	_glow.emission = Color(1.0, 0.55, 0.18)
	_glow.emission_energy_multiplier = 1.3
	_quay()
	_bridge()
	_gate()
	_flush()


## Altura do piso: no alto do cais e a laje; para dentro, a rua.
func floor_y(x: float, z: float) -> float:
	var g := v.ground(x, z)
	return maxf(g, Abrigo.QUAY + 0.22) if z > -0.75 and z < 1.2 else g


func _kit(x: float, z: float) -> MeshKit:
	var key := Vector2i(floori(x / 24.0), floori(z / 24.0))
	if not _kits.has(key):
		var k := MeshKit.new()
		k.mat = MapMaterials.village(MapMaterials.build())
		_kits[key] = k
	return _kits[key]


func _note(kind: String, p: Vector3) -> void:
	placed.append([kind, p])


func _prop(id: String, t: Transform3D) -> void:
	if not _props.has(id):
		_props[id] = []
	_props[id].append(t)
	_note(id, t.origin)


# ------------------------------------------------------------------ pecas

## Cabeco de amarracao: pedra com argola e, as vezes, corda enrolada.
func bollard(p: Vector3, coil: bool) -> void:
	var k := _kit(p.x, p.z)
	k.cone(0.2, 0.16, 0.46, p, STONE.darkened(0.12), 8)
	k.cone(0.22, 0.2, 0.1, p + Vector3.UP * 0.46, STONE.darkened(0.05), 8)
	k.cone(0.17, 0.17, 0.07, p + Vector3.UP * 0.26, ROPE, 8)
	v._solid_round(p, 0.2, 0.56)
	if coil:
		coil_at(p + Vector3(rnd.randf_range(-0.7, 0.7), 0.0, -0.45))
	_note("cabeco", p)


## Rolo de corda no chao.
func coil_at(p: Vector3) -> void:
	var k := _kit(p.x, p.z)
	for ring in 3:
		var r := 0.28 - ring * 0.05
		for i in 14:
			var a := TAU * i / 14.0 + ring * 0.3
			k.box(Vector3(TAU * r / 13.0, 0.055, 0.06), p + Vector3(cos(a) * r, 0.03 + ring * 0.045, sin(a) * r), ROPE.darkened(0.08 * (i % 2)), PI / 2 - a)
	_note("corda", p)


## Corda em curva de um ponto a outro (do cabeco ao barco).
func line(a: Vector3, b: Vector3, sag: float) -> void:
	var k := _kit(a.x, a.z)
	var last := a
	for i in range(1, 9):
		var f := i / 8.0
		var q := a.lerp(b, f) - Vector3.UP * sag * 4.0 * f * (1.0 - f)
		var d := q - last
		k.xf = Transform3D(Basis.looking_at(d.normalized(), Vector3.UP), (q + last) / 2.0)
		k.box(Vector3(0.035, 0.035, d.length() + 0.01), Vector3.ZERO, ROPE.darkened(0.15))
		k.xf = Transform3D.IDENTITY
		last = q


## Saco de juta amarrado.
func sack(p: Vector3, s: float, lean := 0.0) -> void:
	var k := _kit(p.x, p.z)
	k.xf = Transform3D(Basis(Vector3.UP, rnd.randf() * TAU) * Basis(Vector3.BACK, lean), p)
	var col := CLOTH.darkened(rnd.randf_range(0.0, 0.18))
	k.cone(0.24 * s, 0.29 * s, 0.16 * s, Vector3.ZERO, col.darkened(0.12), 9)
	k.cone(0.29 * s, 0.24 * s, 0.22 * s, Vector3.UP * 0.16 * s, col, 9)
	k.cone(0.24 * s, 0.07 * s, 0.14 * s, Vector3.UP * 0.38 * s, col, 9)
	k.cone(0.075 * s, 0.075 * s, 0.035 * s, Vector3.UP * 0.5 * s, ROPE.darkened(0.3), 8)
	k.cone(0.06 * s, 0.11 * s, 0.09 * s, Vector3.UP * 0.53 * s, col.lightened(0.05), 8)
	k.xf = Transform3D.IDENTITY
	_note("saco", p)


## Monte de carga: barris, caixas e sacos encostados.
func cargo(x: float, z: float, yaw: float) -> void:
	var p := Vector3(x, floor_y(x, z), z)
	var turn := Basis(Vector3.UP, yaw)
	for e: Array in [["r2_barril", Vector3(-0.75, 0, -0.1), 1.0], ["r2_barril", Vector3(-0.1, 0, -0.35), 0.92], ["r2_caixa_carga", Vector3(0.75, 0, -0.15), 1.25],
			["r2_caixa_carga", Vector3(0.7, 0.52, -0.2), 0.9]]:
		_prop(e[0], Transform3D(turn * Basis(Vector3.UP, rnd.randf_range(-0.25, 0.25) + (PI / 2 if e[0] == "r2_caixa_carga" else 0.0)) * Basis.from_scale(Vector3.ONE * e[2]), p + turn * (e[1] as Vector3)))
	sack(p + turn * Vector3(-0.35, 0, 0.45), 1.0, 0.08)
	sack(p + turn * Vector3(0.2, 0, 0.5), 0.85, -0.12)
	v._solid(Transform3D.IDENTITY, Vector3(2.0, 1.1, 0.8), p + turn * Vector3(0, 0.55, -0.2), yaw)


## Lampiao em poste, com braco de ferro.
func lamp(p: Vector3, yaw: float) -> void:
	var k := _kit(p.x, p.z)
	k.box(Vector3(0.34, 0.14, 0.34), p + Vector3.UP * 0.07, STONE.darkened(0.15))
	k.box(Vector3(0.13, 2.7, 0.13), p + Vector3.UP * 1.45, WOOD.darkened(0.2))
	var arm := Basis(Vector3.UP, yaw) * Vector3(0, 0, 0.42)
	k.box(Vector3(0.05, 0.05, 0.55), p + Vector3.UP * 2.72 + arm * 0.6, IRON, yaw)
	lantern(p + Vector3.UP * 2.66 + arm * 1.15)
	v._solid(Transform3D.IDENTITY, Vector3(0.24, 2.8, 0.24), p + Vector3.UP * 1.4)
	_note("lampiao", p)


func lantern(top: Vector3) -> void:
	var k := _kit(top.x, top.z)
	k.box(Vector3(0.015, 0.14, 0.015), top + Vector3.DOWN * 0.07, IRON)
	k.cone(0.16, 0.02, 0.1, top + Vector3.DOWN * 0.24, IRON, 6)
	for i in 4:
		var a := TAU * i / 4.0 + PI / 4.0
		k.box(Vector3(0.022, 0.26, 0.022), top + Vector3(cos(a) * 0.11, -0.37, sin(a) * 0.11), IRON)
	k.box(Vector3(0.2, 0.035, 0.2), top + Vector3.DOWN * 0.52, IRON, PI / 4)
	var flame := MeshInstance3D.new()
	var mesh := BoxMesh.new()
	mesh.size = Vector3(0.1, 0.17, 0.1)
	mesh.material = _glow
	flame.mesh = mesh
	flame.position = top + Vector3.DOWN * 0.38
	flame.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	flame.visibility_range_end = 70.0
	add_child(flame)


## Rede estendida entre duas varas, secando.
func net_rack(x: float, z: float, yaw: float, wide: float) -> void:
	var p := Vector3(x, floor_y(x, z), z)
	var side := Basis(Vector3.UP, yaw) * Vector3(wide / 2.0, 0, 0)
	var k := _kit(x, z)
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.09, 1.9, 0.09), p + side * s + Vector3.UP * 0.95, WOOD)
	line(p - side + Vector3.UP * 1.84, p + side + Vector3.UP * 1.84, 0.12)
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	const NX := 10
	const NY := 6
	var out := Basis(Vector3.UP, yaw) * Vector3(0, 0, 1)
	var at := func(i: int, j: int) -> Vector3:
		var f := float(i) / NX
		var g := float(j) / NY
		var sag := 4.0 * f * (1.0 - f)
		return p - side * 0.96 + side * 1.92 * f + Vector3.UP * (1.82 - sag * 0.12 - g * (1.25 + 0.35 * sag)) + out * sag * g * 0.22 * sin(f * 9.0 + 1.0)
	for i in NX:
		for j in NY:
			for q: Vector2i in [Vector2i(0, 0), Vector2i(1, 0), Vector2i(1, 1), Vector2i(0, 0), Vector2i(1, 1), Vector2i(0, 1)]:
				st.set_uv(Vector2(float(i + q.x) / NX, float(j + q.y) / NY))
				st.add_vertex(at.call(i + q.x, j + q.y))
	st.generate_normals()
	var mi := MeshInstance3D.new()
	mi.mesh = st.commit()
	mi.material_override = _net_mat
	mi.visibility_range_end = 55.0
	add_child(mi)
	for i in 6:  # boias de cortica na borda de baixo
		var f := (i + 0.5) / 6.0
		var q: Vector3 = at.call(int(f * NX), NY)
		k.cone(0.05, 0.05, 0.08, q - Vector3.UP * 0.05, Color(0.5, 0.3, 0.16, 1.0), 6)
	_note("rede", p)


## Cesto de vime com a pesca.
func basket(p: Vector3, fish: bool) -> void:
	var k := _kit(p.x, p.z)
	var col := Color(0.5, 0.36, 0.18, 1.0)
	k.cone(0.22, 0.3, 0.28, p, col, 10)
	for i in 3:
		k.cone(0.235 + i * 0.03, 0.245 + i * 0.03, 0.03, p + Vector3.UP * (0.04 + i * 0.1), col.darkened(0.3), 10)
	if fish:
		var m := RiverProps.mesh("r5_truta")
		var len := maxf(m.get_aabb().size.z, 0.01)
		for i in 5:
			var mi := MeshInstance3D.new()
			mi.mesh = m
			mi.material_override = RiverProps.relic("r5_truta", {"moss": 0.0, "dirt": 0.1, "both": true})
			var a := i * 1.4
			mi.transform = Transform3D(Basis(Vector3.UP, a) * Basis(Vector3.BACK, PI / 2) * Basis.from_scale(Vector3.ONE * 0.34 / len), p + Vector3(cos(a) * 0.07, 0.31 + (i % 2) * 0.035, sin(a) * 0.07))
			mi.visibility_range_end = 30.0
			add_child(mi)
	_note("cesto", p)


## Vaso de barro com planta.
func pot(p: Vector3, s: float, flower: Color) -> void:
	var k := _kit(p.x, p.z)
	var clay := Color(0.62, 0.32, 0.2, 0.8)
	k.cone(0.2 * s, 0.32 * s, 0.34 * s, p, clay, 10)
	k.cone(0.36 * s, 0.36 * s, 0.07 * s, p + Vector3.UP * 0.34 * s, clay.lightened(0.08), 10)
	bush(p + Vector3.UP * 0.4 * s, 0.34 * s, 26, flower)
	v._solid_round(p, 0.3 * s, 0.5 * s)
	_note("vaso", p)


## Moita de folhas (e flores, se `flower` tiver alfa).
func bush(p: Vector3, r: float, leaves: int, flower := Color(0, 0, 0, 0)) -> void:
	var k := _kit(p.x, p.z)
	for i in leaves:
		var d := Vector3(rnd.randf_range(-1, 1), rnd.randf_range(-0.5, 1), rnd.randf_range(-1, 1)).normalized()
		var at := p + d * r * rnd.randf_range(0.5, 1.0) + Vector3.UP * r * 0.3
		_leaf(k, at, d, r * 0.36, LEAF.lightened(rnd.randf_range(0.0, 0.22)))
		if flower.a > 0.0 and i % 4 == 0:
			_leaf(k, at + d * r * 0.2 + Vector3.UP * 0.03, Vector3(d.x * 0.3, 1.0, d.z * 0.3).normalized(), r * 0.17, flower)


## Uma folha: losango visto dos dois lados.
func _leaf(k: MeshKit, p: Vector3, facing: Vector3, s: float, col: Color) -> void:
	var u := facing.cross(Vector3.UP if absf(facing.y) < 0.9 else Vector3.RIGHT).normalized()
	var w := facing.cross(u).normalized()
	u = u.rotated(facing, rnd.randf() * TAU)
	w = facing.cross(u).normalized()
	for side: float in [1.0, -1.0]:
		k.quad(p - u * s, p + w * s * 0.55, p + u * s, p - w * s * 0.55, facing * side, col if side > 0.0 else col.darkened(0.25))


## Hera: ramos caindo de `top`, encostados numa parede virada para `out`.
func ivy(top: Vector3, out: Vector3, wide: float, drop: float) -> void:
	var k := _kit(top.x, top.z)
	var along := out.cross(Vector3.UP).normalized()
	for s in int(wide * 4.0):
		var x := rnd.randf_range(-wide / 2.0, wide / 2.0)
		var len := drop * rnd.randf_range(0.35, 1.0)
		var u := 0.0
		while u < len:
			x += rnd.randf_range(-0.06, 0.06)
			var at := top + along * x + Vector3.DOWN * u + out * rnd.randf_range(0.04, 0.1)
			_leaf(k, at, (out + Vector3(0, rnd.randf_range(0.0, 0.7), 0) + along * rnd.randf_range(-0.6, 0.6)).normalized(), rnd.randf_range(0.08, 0.14),
				LEAF.lightened(rnd.randf_range(-0.0, 0.25)).lerp(MOSS, rnd.randf()))
			u += 0.11
	_note("hera", top)


## Tufo de capim nas frestas.
func tuft(p: Vector3, s: float) -> void:
	var k := _kit(p.x, p.z)
	var col := Color(0.36, 0.42, 0.18, 1.0).lerp(Color(0.56, 0.5, 0.24, 1.0), rnd.randf())
	for i in 9:
		var a := rnd.randf() * TAU
		var o := Vector3(cos(a), 0, sin(a))
		var tip := p + o * s * rnd.randf_range(0.2, 0.55) + Vector3.UP * s * rnd.randf_range(0.5, 1.0)
		var w := o.cross(Vector3.UP) * s * 0.06
		for side: float in [1.0, -1.0]:
			k.tri(p + o * s * 0.1 - w, p + o * s * 0.1 + w, tip, o * side + Vector3.UP * 0.4, col)


# ------------------------------------------------------------------ A1 cais

func _quay_free(x: float) -> bool:
	if absf(x) < 5.6:
		return false  # ponte e portao
	for s: Array in Abrigo.STAIRS:
		var near: float = s[0]
		if (x - near) * float(s[1]) > -2.5 and (x - near) * float(s[1]) < 4.0:
			return false  # alto da escada
	return true


func _quay() -> void:
	var y := Abrigo.QUAY + 0.22
	var x := -77.0
	var i := 0
	while x < 79.0:
		if _quay_free(x) and not (x > -52.5 and x < -43.5):
			bollard(Vector3(x, y, 0.8), i % 3 == 1)
		x += 6.0
		i += 1
	# cordas dos barcos aos cabecos
	for q: Array in [[-35.0, 4.0, 9.0], [-16.0, 3.6, 7.5], [14.0, 3.4, 6.5], [40.0, 3.6, 7.0], [57.0, 3.6, 7.5]]:
		for s: float in [-1.0, 1.0]:
			var post := -77.0 + roundf((q[0] + s * q[2] * 0.5 + 77.0) / 6.0) * 6.0
			if _quay_free(post):
				line(Vector3(post, y + 0.32, 0.9), Vector3(q[0] + s * q[2] * 0.46, 0.9, q[1]), 0.5)
	# cargas perto das casas e da beira
	for e: Array in [[-70.0, -1.2, 0.1], [-39.0, -4.6, -0.15], [-12.5, -5.2, 0.08], [12.0, -5.0, 3.2], [34.0, -0.35, PI], [54.5, -5.4, 0.05], [68.5, -5.6, -0.1]]:
		cargo(e[0], e[1], e[2])
	# anforas e sacos soltos
	for e: Array in [[-28.0, -5.2], [-27.3, -5.45], [21.0, -5.4], [47.0, -5.6], [47.8, -5.3], [-58.0, -0.2]]:
		var p := Vector3(e[0], floor_y(e[0], e[1]), e[1])
		_prop("r2_anfora", Transform3D(Basis(Vector3.UP, rnd.randf() * TAU) * Basis.from_scale(Vector3.ONE * rnd.randf_range(1.1, 1.5)), p))
	for e: Array in [[-55.0, -5.4], [-8.2, -5.6], [30.0, -5.5], [60.0, -0.3]]:
		var p := Vector3(e[0], floor_y(e[0], e[1]), e[1])
		for j in 3:
			sack(p + Vector3((j - 1) * 0.5, 0, 0.12 * (j % 2)), rnd.randf_range(0.95, 1.2), rnd.randf_range(-0.12, 0.12))
		v._solid(Transform3D.IDENTITY, Vector3(1.5, 0.6, 0.6), p + Vector3.UP * 0.3)
	# redes secando
	for e: Array in [[-55.0, -0.6, 0.1, 3.0], [-27.6, -0.3, -0.06, 2.6], [47.5, -0.35, 0.05, 3.2], [72.5, -0.6, -0.12, 2.8]]:
		net_rack(e[0], e[1], e[2], e[3])
		basket(Vector3(e[0] + e[3] / 2.0 + 0.5, floor_y(e[0], e[1]), e[1] - 0.2), true)
	# trapiche: cestos com a pesca, rolos de corda e caixa
	var deck := 1.7
	basket(Vector3(-50.6, deck, 6.4), true)
	basket(Vector3(-49.9, deck, 7.0), false)
	coil_at(Vector3(-45.3, deck, 6.8))
	coil_at(Vector3(-51.0, deck, 2.6))
	_prop("r2_caixa_carga", Transform3D(Basis(Vector3.UP, 0.5), Vector3(-45.2, deck, 2.4)))
	_prop("r2_barril", Transform3D(Basis.from_scale(Vector3.ONE * 0.85), Vector3(-44.9, deck, 3.5)))
	# lampioes
	for x2: float in [-62.0, -33.0, -9.0, 8.5, 31.0, 52.0, 74.0]:
		lamp(Vector3(x2, floor_y(x2, 0.55), 0.55), PI)
	# vasos nas portas
	for e: Array in [[-24.6, -6.7], [-15.4, -6.7], [8.0, -5.7], [50.5, -5.7], [-27.0, -5.4]]:
		var col: Color = [Color(0.72, 0.16, 0.12, 1.0), Color(0.86, 0.74, 0.3, 1.0), Color(0.62, 0.3, 0.6, 1.0)][rnd.randi() % 3]
		pot(Vector3(e[0], floor_y(e[0], e[1]), e[1]), rnd.randf_range(0.9, 1.2), col)
	# capim nas frestas e hera caindo no muro do cais
	for n in 220:
		var tx := rnd.randf_range(-78.0, 79.0)
		var tz: float = rnd.randf_range(-6.4, -5.4) if n % 3 else rnd.randf_range(0.95, 1.1)
		if absf(tx) < 3.6 or not _quay_free(tx) and tz > 0.0:
			continue
		tuft(Vector3(tx, floor_y(tx, tz), tz), rnd.randf_range(0.14, 0.3))
	x = -76.0
	while x < 79.0:
		if _quay_free(x) and absf(x - Abrigo.GATE_X) > 3.0:
			ivy(Vector3(x, Abrigo.QUAY - 0.12, 1.06 if rnd.randf() < 0.5 else 1.16), Vector3.BACK, rnd.randf_range(0.8, 2.2), rnd.randf_range(0.9, 2.2))
		x += rnd.randf_range(3.5, 7.5)


# ------------------------------------------------------------------ A2 ponte

func _bridge() -> void:
	const HW := 3.6
	var span := Abrigo.WIDE / 5.0
	for i in range(1, 5):
		var z := i * span
		for s: float in [-1.0, 1.0]:
			# pilastra no parapeito com lampiao
			var y := Abrigo.bridge_top(z)
			var k := _kit(s * HW, z)
			k.box(Vector3(0.74, 1.35, 0.74), Vector3(s * (HW - 0.3), y + 0.62, z), STONE)
			k.box(Vector3(0.9, 0.14, 0.9), Vector3(s * (HW - 0.3), y + 1.36, z), STONE.lightened(0.12))
			k.box(Vector3(0.09, 0.7, 0.09), Vector3(s * (HW - 0.3), y + 1.77, z), IRON)
			k.box(Vector3(0.36, 0.06, 0.06), Vector3(s * (HW - 0.45), y + 2.1, z), IRON)
			lantern(Vector3(s * (HW - 0.58), y + 2.1, z))
			# musgo e hera no talha-mar e no pano de fora
			ivy(Vector3(s * (HW + 0.02), y - 0.05, z + rnd.randf_range(-1.6, 1.6)), Vector3(s, 0, 0), rnd.randf_range(1.6, 3.0), rnd.randf_range(1.2, 2.6))
			for j in 5:
				bush(Vector3(s * (HW + rnd.randf_range(0.5, 1.2)), rnd.randf_range(0.1, 0.5), z + rnd.randf_range(-0.7, 0.7)), rnd.randf_range(0.18, 0.34), 14)
	# hera sobre os arcos e capim junto aos parapeitos
	for i in 16:
		var z := rnd.randf_range(2.0, Abrigo.WIDE - 2.0)
		var s: float = 1.0 if i % 2 else -1.0
		ivy(Vector3(s * (HW + 0.02), Abrigo.bridge_top(z) + 0.9, z), Vector3(s, 0, 0), rnd.randf_range(0.5, 1.4), rnd.randf_range(0.6, 1.3))
	for i in 90:
		var z := rnd.randf_range(0.5, Abrigo.WIDE + 4.0)
		var s: float = 1.0 if i % 2 else -1.0
		tuft(Vector3(s * rnd.randf_range(2.9, 3.0), Abrigo.bridge_top(z), z), rnd.randf_range(0.1, 0.24))


# ------------------------------------------------------------------ A3 portao

func _gate() -> void:
	var at: Transform3D = v.built["portao"]
	var face := at.origin.z + 3.3  # lado do rio
	for s: float in [-1.0, 1.0]:
		var x := s * 3.55
		var base := Vector3(x, floor_y(x, face + 0.4), face + 0.4)
		# braseiro em tripe de ferro
		var k := _kit(x, face)
		for i in 3:
			var a := TAU * i / 3.0
			k.xf = Transform3D(Basis(Vector3.UP, a) * Basis(Vector3.RIGHT, -0.22), base)
			k.box(Vector3(0.05, 1.1, 0.05), Vector3(0, 0.53, 0.26), IRON)
			k.xf = Transform3D.IDENTITY
		k.cone(0.14, 0.34, 0.22, base + Vector3.UP * 0.98, IRON, 9)
		for i in 7:
			var a := i * 2.4
			k.box(Vector3(0.12, 0.1, 0.12), base + Vector3(cos(a) * 0.15, 1.22 + 0.02 * (i % 3), sin(a) * 0.15), Color(0.95, 0.38, 0.08, 0.9), a)
		var coal := MeshInstance3D.new()
		var mesh := SphereMesh.new()
		mesh.radius = 0.17
		mesh.height = 0.2
		mesh.radial_segments = 8
		mesh.rings = 4
		mesh.material = _glow
		coal.mesh = mesh
		coal.position = base + Vector3.UP * 1.22
		coal.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(coal)
		v._solid_round(base, 0.35, 1.3)
		# pendao vermelho e hera na torre
		var wx := s * 3.5
		k.box(Vector3(0.06, 0.06, 0.5), Vector3(wx, at.origin.y + 7.4, face + 0.22), IRON)
		k.box(Vector3(0.9, 2.2, 0.04), Vector3(wx, at.origin.y + 6.25, face + 0.42), Color(0.45, 0.09, 0.08, 1.0))
		k.tri(Vector3(wx - 0.45, at.origin.y + 5.15, face + 0.43), Vector3(wx + 0.45, at.origin.y + 5.15, face + 0.43), Vector3(wx, at.origin.y + 4.6, face + 0.43), Vector3.BACK, Color(0.45, 0.09, 0.08, 1.0))
		k.box(Vector3(0.5, 0.5, 0.045), Vector3(wx, at.origin.y + 6.6, face + 0.435), Color(0.72, 0.56, 0.2, 1.0), 0.0, PI / 4)
		ivy(Vector3(s * 4.45, at.origin.y + rnd.randf_range(9.0, 11.5), face + 0.01), Vector3.BACK, 1.5, 7.5)
		ivy(Vector3(s * 4.71, at.origin.y + 8.0, at.origin.z + rnd.randf_range(-1.0, 1.0)), Vector3(s, 0, 0), 2.6, 5.0)
		pot(Vector3(s * 5.45, floor_y(s * 5.45, face + 0.5), face + 0.5), 1.5, Color(0.72, 0.16, 0.12, 1.0))
		# portao de madeira aberto, encostado por dentro da passagem
		var dz := at.origin.z - 1.2
		var dx := s * 2.18
		var gy := v.ground(dx, dz)
		k.box(Vector3(0.14, 3.6, 2.3), Vector3(dx, gy + 1.8, dz), WOOD.darkened(0.1))
		for h: float in [0.5, 1.8, 3.1]:
			k.box(Vector3(0.18, 0.12, 2.34), Vector3(dx, gy + h, dz), IRON)
		_note("porta", Vector3(dx, gy, dz))
	for n in 26:
		var x: float = rnd.randf_range(2.6, 5.2) * (1.0 if n % 2 else -1.0)
		var z := face + rnd.randf_range(0.02, 0.25)
		tuft(Vector3(x, floor_y(x, z), z), rnd.randf_range(0.14, 0.28))


func _flush() -> void:
	for key: Vector2i in _kits:
		var mi := MeshInstance3D.new()
		mi.mesh = (_kits[key] as MeshKit).mesh()
		mi.visibility_range_end = 95.0
		add_child(mi)
	_kits.clear()
	for id: String in _props:
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = RiverProps.mesh(id)
		var list: Array = _props[id]
		mm.instance_count = list.size()
		for i in list.size():
			mm.set_instance_transform(i, list[i])
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = mm
		mi.material_override = RiverProps.relic(id, {"moss": 0.12, "dirt": 0.35})
		add_child(mi)
	_props.clear()
