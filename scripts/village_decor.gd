class_name VillageDecor
extends Node3D
## Vida ao ar livre em Rocca Bellavalle. Cais, ponte, portao, praca, mercado e ruas.
## Pecas feitas por contas (com as texturas da vila), barril e caixa do navio,
## tudo sem texto na tela, deixando o meio dos caminhos livre.

const ROPE := Color(0.56, 0.45, 0.27, 1.0)
const IRON := Color(0.13, 0.12, 0.12, 1.0)
const WOOD := Color(0.36, 0.25, 0.16, 0.6)
const STONE := Color(0.72, 0.64, 0.52, 0.5)
const CLOTH := Color(0.47, 0.37, 0.23, 1.0)
const LEAF := Color(0.2, 0.34, 0.14, 1.0)
const MOSS := Color(0.26, 0.33, 0.14, 1.0)
const BEAM_DARK := Color(0.16, 0.1, 0.06, 1.0)
const WARM := Color(0.66, 0.55, 0.4, 0.5)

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

const JET := """
shader_type spatial;
render_mode cull_disabled, unshaded, depth_draw_never;
void fragment() {
	float run = fract(UV.y * 4.0 - TIME * 1.7 + sin(UV.x * 21.0) * 0.25);
	ALBEDO = vec3(0.38, 0.52, 0.55);
	ALPHA = (0.3 + 0.35 * smoothstep(0.5, 0.9, run)) * (1.0 - smoothstep(0.3, 0.5, abs(UV.x - 0.5)));
}
"""

var v: Abrigo
var rnd := RandomNumberGenerator.new()
var placed: Array = []  # [tipo, lugar] (os testes conferem)
var _kits := {}  # quadra de 24 m -> MeshKit
var _steps_at := {}
var _props := {}  # modelo -> transformacoes
var _net_mat: ShaderMaterial
var _glow: StandardMaterial3D
var _warm: StandardMaterial3D  # luz de dentro, nas janelas
var _fires := {}  # quadra -> MeshKit das chamas e brasas
var _lit := MeshKit.new()


## O que as duas decoracoes usam: o mapa, o sorteio e os materiais de luz.
func _begin(map: Abrigo, title: String, luck: int) -> void:
	v = map
	name = title
	rnd.seed = luck
	var sh := Shaders.of(NET)
	_net_mat = ShaderMaterial.new()
	_net_mat.shader = sh
	_glow = StandardMaterial3D.new()
	_glow.albedo_color = Color(1.0, 0.68, 0.3)
	_glow.emission_enabled = true
	_glow.emission = Color(1.0, 0.55, 0.18)
	_glow.emission_energy_multiplier = 1.3
	_warm = _glow.duplicate()
	_warm.albedo_color = Color(0.62, 0.4, 0.17)
	_warm.emission = Color(0.55, 0.27, 0.07)
	_warm.emission_energy_multiplier = 0.8
	_lit.mat = _warm


func setup(map: Abrigo) -> void:
	_begin(map, "Decoracao da vila", 411)
	_quay()
	_bridge()
	_gate()
	_square()
	_market()
	_streets()
	_mill()
	_shipyard()
	_smithy()
	_tavern()
	_warehouse()
	_stable()
	_stair_way()
	_townhall()
	_manor()
	_training_yard()
	_keep()
	_abbey()
	_cloister()
	_merchant()
	_lost_things()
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


func _fire(p: Vector3) -> MeshKit:
	var key := Vector2i(floori(p.x / 32.0), floori(p.z / 32.0))
	if not _fires.has(key):
		var k := MeshKit.new()
		k.mat = _glow
		_fires[key] = k
	return _fires[key]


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
	_fire(top).box(Vector3(0.1, 0.17, 0.1), top + Vector3.DOWN * 0.38, Color.WHITE)
	v.lamps.append([top + Vector3.DOWN * 0.38, 0.55])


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


## Tocha presa na parede (a frente e +z de `t`).
func wall_torch(t: Transform3D) -> void:
	var k := _kit(t.origin.x, t.origin.z)
	k.xf = t
	k.box(Vector3(0.14, 0.3, 0.04), Vector3(0, 0, 0.0), IRON)
	k.box(Vector3(0.05, 0.05, 0.24), Vector3(0, -0.02, 0.12), IRON)
	k.cone(0.035, 0.06, 0.5, Vector3(0, -0.22, 0.24), WOOD, 7)
	k.cone(0.09, 0.09, 0.1, Vector3(0, 0.24, 0.24), IRON, 7)
	k.xf = Transform3D.IDENTITY
	var tip := t * Vector3(0, 0.33, 0.24)
	_fire(tip).cone(0.09, 0.0, 0.28, tip, Color.WHITE, 6)
	v.lamps.append([tip + Vector3.UP * 0.12, 1.0])
	_note("tocha", t.origin)


## Placa de oficio pendurada, sem letras: so o desenho.
func sign_board(t: Transform3D, kind: int) -> void:
	var k := _kit(t.origin.x, t.origin.z)
	k.xf = t
	k.box(Vector3(0.06, 0.06, 0.9), Vector3(0, 0.3, 0.45), IRON)
	k.box(Vector3(0.04, 0.04, 0.6), Vector3(0, 0.08, 0.24), IRON, PI / 2, 0.0)
	for z: float in [0.34, 0.76]:
		k.box(Vector3(0.02, 0.2, 0.02), Vector3(0, 0.2, z), IRON)
	k.box(Vector3(0.07, 0.56, 0.62), Vector3(0, -0.18, 0.55), WOOD.darkened(0.15))
	k.box(Vector3(0.085, 0.46, 0.52), Vector3(0, -0.18, 0.55), Color(0.62, 0.5, 0.3, 0.6))
	var mark := Color(0.16, 0.09, 0.06, 1.0)
	for s: float in [-0.047, 0.047]:
		var p := Vector3(s, -0.18, 0.55)
		match kind % 4:
			0:  # caneca da taverna
				k.box(Vector3(0.012, 0.24, 0.2), p, mark)
				k.box(Vector3(0.012, 0.14, 0.09), p + Vector3(0, 0.0, 0.15), mark)
				k.box(Vector3(0.013, 0.07, 0.24), p + Vector3(0, 0.15, 0), Color(0.85, 0.8, 0.66, 1.0))
			1:  # pao
				k.box(Vector3(0.012, 0.16, 0.34), p, Color(0.5, 0.26, 0.08, 1.0))
				for j in 3:
					k.box(Vector3(0.013, 0.13, 0.035), p + Vector3(0, 0.01, (j - 1) * 0.09), mark)
			2:  # chave
				k.box(Vector3(0.012, 0.06, 0.3), p, mark)
				k.box(Vector3(0.012, 0.18, 0.14), p + Vector3(0, 0, -0.17), mark)
				for j in 2:
					k.box(Vector3(0.012, 0.11, 0.045), p + Vector3(0, -0.07, 0.07 + j * 0.08), mark)
			_:  # ferradura
				for j in 9:
					var a := PI * (j / 8.0) * 1.4 - PI * 0.2
					k.box(Vector3(0.012, 0.07, 0.07), p + Vector3(0, sin(a) * 0.15 - 0.03, cos(a) * 0.15), mark)
	k.xf = Transform3D.IDENTITY
	_note("placa", t.origin)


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
		ball(_fire(base), base + Vector3.UP * 1.22, 0.16, Color.WHITE, 0.6)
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


const SHADE := 24.0  # miudezas mais longe que isto nao fazem sombra
var _shades: Array = []  # [peca, caixa no mundo]
var _wait := 0.0

func _process(delta: float) -> void:
	_wait -= delta
	var cam := get_viewport().get_camera_3d()
	if _wait > 0.0 or cam == null:
		return
	_wait = 0.4
	if _shades.is_empty():
		for n: Node in get_children():
			if n is GeometryInstance3D and n.cast_shadow == GeometryInstance3D.SHADOW_CASTING_SETTING_ON and n.visibility_range_end > 0.0:
				_shades.append([n, n.global_transform * Bairros.box_of(n)])
	var p := cam.global_position
	for e: Array in _shades:
		var b: AABB = e[1]
		var near := p.distance_to(p.clamp(b.position, b.end)) < SHADE
		e[0].cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if near else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF


func _flush() -> void:
	for key: Vector2i in _kits:
		var mi := MeshInstance3D.new()
		if v.bairros:
			v.bairros.put(mi, _kits[key], true)
		else:
			mi.mesh = (_kits[key] as MeshKit).mesh()
		mi.visibility_range_end = 95.0
		add_child(mi)
	_kits.clear()
	for key: Vector2i in _fires:
		_lights(_fires[key], 75.0)
	_fires.clear()
	if _lit.v.size() > 0:
		_lights(_lit, 75.0)
	for id: String in _props:
		# um grupo por quarteirao: so se desenha o que esta perto e na tela
		var blocks := {}
		for t: Transform3D in _props[id]:
			var key := Vector2i(floori(t.origin.x / 28.0), floori(t.origin.z / 28.0))
			if not blocks.has(key):
				blocks[key] = []
			blocks[key].append(t)
		for key: Vector2i in blocks:
			var list: Array = blocks[key]
			var mid := Vector3.ZERO
			for t: Transform3D in list:
				mid += t.origin / list.size()
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.mesh = RiverProps.mesh(id)
			mm.instance_count = list.size()
			for i in list.size():
				mm.set_instance_transform(i, Transform3D(list[i].basis, list[i].origin - mid))
			var mi := MultiMeshInstance3D.new()
			mi.multimesh = mm
			mi.position = mid
			mi.visibility_range_end = 80.0
			mi.material_override = RiverProps.relic(id, {"moss": 0.12, "dirt": 0.35})
			add_child(mi)
	_props.clear()


# ------------------------------------------------------------------ ajudas

## Dentro de alguma construcao (fora a `own`), de um buraco ou de uma subida?
func blocked(p: Vector3, margin: float, own := -1) -> bool:
	for q: Array in v._near(p.x, p.z)[1]:  # so as construcoes por perto
		if own >= 0 and is_same(q, v.pads[own]):
			continue
		var dx: float = p.x - q[0]
		var dz: float = p.z - q[1]
		if maxf(absf(dx * q[4] - dz * q[5]) - (q[2] - 0.7), absf(dx * q[5] + dz * q[4]) - (q[3] - 0.7)) < margin:
			return true
	for h: Array in v.holes:
		if Vector2(p.x, p.z).distance_to(h[0]) < h[1] + margin:
			return true
	if _steps_at.is_empty():  # pontos das subidas, por quadra de 4 m
		for way: Array in v.climbs:
			for q: Vector3 in way:
				var key := Vector2i(floori(q.x / 4.0), floori(q.z / 4.0))
				if not _steps_at.has(key):
					_steps_at[key] = []
				_steps_at[key].append(Vector2(q.x, q.z))
	var at := Vector2(p.x, p.z)
	var cell := Vector2i(floori(p.x / 4.0), floori(p.z / 4.0))
	for i in range(-1, 2):
		for j in range(-1, 2):
			for q: Vector2 in _steps_at.get(cell + Vector2i(i, j), []):
				if at.distance_to(q) < 2.0 + margin:
					return true
	return false


func _on_ground(x: float, z: float) -> Vector3:
	return Vector3(x, v.ground(x, z), z)


## Bola de poucos lados (fruta, queijo, repolho, louca).
func ball(k: MeshKit, p: Vector3, r: float, col: Color, flat := 1.0, sides := 7) -> void:
	k.cone(r * 0.55, r, r * 0.6 * flat, p - Vector3.UP * r * 0.65 * flat, col.darkened(0.12), sides)
	k.cone(r, r * 0.5, r * 0.65 * flat, p - Vector3.UP * r * 0.05 * flat, col, sides)


## Tabuleiro de madeira com um monte de coisas redondas.
func tray(k: MeshKit, p: Vector3, r: float, col: Color, flat := 1.0) -> void:
	k.box(Vector3(0.66, 0.05, 0.56), p + Vector3.UP * 0.025, WOOD)
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.68, 0.13, 0.04), p + Vector3(0, 0.08, s * 0.28), WOOD.lightened(0.1))
		k.box(Vector3(0.04, 0.13, 0.56), p + Vector3(s * 0.32, 0.08, 0), WOOD.lightened(0.1))
	var nx := maxi(1, int(0.6 / (r * 2.0)))
	var nz := maxi(1, int(0.5 / (r * 2.0)))
	for lay in 2:
		for i in nx - lay:
			for j in nz - lay:
				var o := Vector3((i - (nx - lay - 1) / 2.0) * r * 1.95, 0.05 + r * flat * 0.6 + lay * r * flat * 1.1, (j - (nz - lay - 1) / 2.0) * r * 1.95)
				ball(k, p + o + Vector3(rnd.randf_range(-0.015, 0.015), 0, rnd.randf_range(-0.015, 0.015)), r, col.darkened(rnd.randf_range(-0.0, 0.2)), flat, 6)


## Mercadoria de uma banca, em cima de `p`, sobre um tampo de `wide` metros.
func goods(k: MeshKit, p: Vector3, wide: float, kind: int) -> void:
	var n := int(wide / 0.78)
	for i in n:
		var q := p + Vector3((i - (n - 1) / 2.0) * 0.78, 0, rnd.randf_range(-0.12, 0.12))
		match kind:
			0:  # verduras e frutas
				var cols := [Color(0.24, 0.42, 0.14, 1.0), Color(0.62, 0.1, 0.07, 1.0), Color(0.82, 0.42, 0.06, 1.0), Color(0.5, 0.36, 0.16, 1.0), Color(0.36, 0.1, 0.26, 1.0)]
				tray(k, q, 0.085 if i % 2 == 0 else 0.066, cols[(i + 2 * int(absf(p.x))) % 5])
			1:  # paes
				k.box(Vector3(0.62, 0.04, 0.5), q + Vector3.UP * 0.02, CLOTH.lightened(0.35))
				for j in 5:
					var o := Vector3((j % 3 - 1) * 0.19, 0.1 + (j / 3) * 0.09, (j / 3) * 0.12 - 0.08)
					ball(k, q + o, 0.11, Color(0.66, 0.4, 0.14, 1.0).darkened(rnd.randf_range(0.0, 0.25)), 0.62, 8)
			2:  # queijos em rodas
				for j in 3 - i % 2:
					k.cone(0.2, 0.2, 0.1, q + Vector3.UP * j * 0.105, Color(0.86, 0.66, 0.22, 1.0).darkened(0.08 * j), 12, j * 0.3)
				k.box(Vector3(0.14, 0.07, 0.1), q + Vector3(0.26, 0.035, 0.18), Color(0.9, 0.76, 0.34, 1.0), 0.6)
			3:  # peixes em fileira
				k.box(Vector3(0.66, 0.05, 0.54), q + Vector3.UP * 0.025, STONE.darkened(0.2))
				for j in 4:
					var fish := MeshInstance3D.new()
					fish.mesh = RiverProps.mesh("r5_truta")
					fish.material_override = RiverProps.relic("r5_truta", {"moss": 0.0, "dirt": 0.1, "both": true})
					fish.transform = k.xf * Transform3D(Basis(Vector3.UP, rnd.randf_range(-0.15, 0.15)) * Basis(Vector3.BACK, PI / 2) * Basis.from_scale(Vector3.ONE * 0.42 / maxf(fish.mesh.get_aabb().size.z, 0.01)), q + Vector3((j - 1.5) * 0.14, 0.085, 0))
					fish.visibility_range_end = 32.0
					add_child(fish)
			4:  # louca de barro
				for j in 3:
					var o := Vector3((j - 1) * 0.22, 0, (j % 2) * 0.16 - 0.08)
					var h := rnd.randf_range(0.18, 0.34)
					var clay := Color(0.6, 0.3, 0.18, 0.8).darkened(rnd.randf_range(0.0, 0.25))
					k.cone(0.06, 0.11, h * 0.5, q + o, clay, 9)
					k.cone(0.11, 0.045, h * 0.4, q + o + Vector3.UP * h * 0.5, clay, 9)
					k.cone(0.045, 0.06, h * 0.18, q + o + Vector3.UP * h * 0.9, clay.lightened(0.1), 9)
			_:  # rolos de pano
				var dyes := [Color(0.42, 0.08, 0.07, 1.0), Color(0.1, 0.16, 0.3, 1.0), Color(0.62, 0.48, 0.14, 1.0), Color(0.18, 0.28, 0.14, 1.0)]
				for j in 4:
					var keep := k.xf
					k.xf = keep * Transform3D(Basis(Vector3.RIGHT, PI / 2), q + Vector3((j % 2) * 0.24 - 0.12 + (j / 2) * 0.05, 0.1 + (j / 2) * 0.17, -0.3))
					k.cone(0.1, 0.1, 0.6, Vector3.ZERO, dyes[(i + j) % 4], 9)
					k.cone(0.035, 0.035, 0.04, Vector3.UP * 0.6, WOOD.lightened(0.2), 7)
					k.xf = keep
	_note("mercadoria", k.xf * p)


## Reste de alho ou cebola, linguica e ervas penduradas em `p`.
func hanging(k: MeshKit, p: Vector3, kind: int) -> void:
	k.box(Vector3(0.012, 0.25, 0.012), p + Vector3.DOWN * 0.12, ROPE)
	match kind:
		0:
			for i in 8:
				ball(k, p + Vector3(0.05 * (i % 2) - 0.025, -0.3 - i * 0.075, 0.03 * (i % 3 - 1)), 0.055, Color(0.82, 0.76, 0.62, 1.0) if int(p.x) % 2 else Color(0.62, 0.3, 0.14, 1.0), 1.0, 6)
		1:
			for i in 3:
				k.box(Vector3(0.07, 0.42, 0.07), p + Vector3((i - 1) * 0.11, -0.46, 0), Color(0.36, 0.09, 0.06, 1.0), i * 0.4, (i - 1) * 0.12)
		_:
			for i in 26:
				var d := Vector3(rnd.randf_range(-1, 1), rnd.randf_range(-1.6, -0.4), rnd.randf_range(-1, 1)).normalized()
				_leaf(k, p + Vector3.DOWN * 0.28 + d * rnd.randf_range(0.04, 0.24), d, 0.06, Color(0.36, 0.4, 0.2, 1.0).darkened(rnd.randf_range(0.0, 0.3)))


func bench(p: Vector3, yaw: float) -> void:
	var k := _kit(p.x, p.z)
	k.xf = Transform3D(Basis(Vector3.UP, yaw), p)
	k.box(Vector3(1.7, 0.1, 0.46), Vector3(0, 0.46, 0), WOOD)
	for s: float in [-0.66, 0.66]:
		k.box(Vector3(0.22, 0.45, 0.4), Vector3(s, 0.2, 0), STONE.darkened(0.1))
	k.xf = Transform3D.IDENTITY
	v._solid(Transform3D.IDENTITY, Vector3(1.7, 0.5, 0.46), p + Vector3.UP * 0.25, yaw)
	v.spots.append(["banco", Transform3D(Basis(Vector3.UP, yaw), p)])
	_note("banco", p)


## Pilha de lenha, encostada em parede.
func woodpile(p: Vector3, yaw: float) -> void:
	var k := _kit(p.x, p.z)
	var base := Transform3D(Basis(Vector3.UP, yaw), p)
	for row in 4:
		for i in 7 - row:
			k.xf = base * Transform3D(Basis(Vector3.RIGHT, PI / 2), Vector3((i - (6 - row) / 2.0) * 0.2, 0.1 + row * 0.165, -0.24))
			var r := rnd.randf_range(0.08, 0.105)
			k.cone(r, r, 0.46 + rnd.randf_range(-0.05, 0.05), Vector3.ZERO, Color(0.3, 0.2, 0.12, 0.6).darkened(rnd.randf_range(0.0, 0.2)), 7)
			k.cone(r * 0.78, r * 0.78, 0.012, Vector3.UP * 0.5, Color(0.66, 0.5, 0.3, 1.0), 7)
	k.xf = Transform3D.IDENTITY
	v._solid(Transform3D.IDENTITY, Vector3(1.4, 0.7, 0.5), p + Vector3.UP * 0.35, yaw)
	v.spots.append(["lenha", Transform3D(Basis(Vector3.UP, yaw), p)])
	_note("lenha", p)


## Carrinho de mao de duas rodas, parado.
func handcart(p: Vector3, yaw: float) -> void:
	var k := _kit(p.x, p.z)
	var base := Transform3D(Basis(Vector3.UP, yaw), p)
	k.xf = base
	k.box(Vector3(0.82, 0.07, 1.25), Vector3(0, 0.5, 0), WOOD)
	for s: float in [-0.4, 0.4]:
		k.box(Vector3(0.05, 0.24, 1.25), Vector3(s, 0.64, 0), WOOD.lightened(0.08))
		k.box(Vector3(0.05, 0.05, 0.9), Vector3(s * 0.75, 0.46, 1.0), WOOD)
	k.box(Vector3(0.82, 0.24, 0.05), Vector3(0, 0.64, -0.62), WOOD.lightened(0.08))
	k.box(Vector3(0.06, 0.45, 0.06), Vector3(0, 0.24, 0.55), WOOD)
	for s: float in [-0.5, 0.5]:
		for i in 12:
			var a := TAU * i / 12.0
			k.xf = base * Transform3D(Basis(Vector3.RIGHT, -a), Vector3(s, 0.4, -0.15))
			k.box(Vector3(0.07, 0.07, 0.2), Vector3(0, 0.37, 0), WOOD.darkened(0.2))
			if i % 2 == 0:
				k.box(Vector3(0.035, 0.36, 0.04), Vector3(0, 0.18, 0), WOOD)
	k.xf = base
	for i in 4:
		ball(k, Vector3((i % 2) * 0.3 - 0.15, 0.66, (i / 2) * 0.4 - 0.25), 0.16, Color(0.56, 0.44, 0.2, 1.0).darkened(rnd.randf_range(0.0, 0.2)), 0.8, 8)
	k.xf = Transform3D.IDENTITY
	v._solid(Transform3D.IDENTITY, Vector3(1.05, 0.8, 1.3), p + Vector3.UP * 0.4, yaw)
	_note("carrinho", p)


## Caixa de flores na janela (sem colisao).
func flower_box(k: MeshKit, p: Vector3, flower: Color) -> void:
	k.box(Vector3(1.0, 0.18, 0.24), p, WOOD.darkened(0.1))
	var keep := k.xf
	for i in 4:
		var at := keep * (p + Vector3((i - 1.5) * 0.23, 0.14, 0.02))
		k.xf = Transform3D.IDENTITY
		bush(at, 0.13, 12, flower)
		k.xf = keep
	_note("floreira", keep * p)


## Corvo pousado (so enfeite).
func crow(p: Vector3, yaw: float) -> void:
	var k := _kit(p.x, p.z)
	var black := Color(0.035, 0.035, 0.045, 1.0)
	k.xf = Transform3D(Basis(Vector3.UP, yaw), p)
	ball(k, Vector3(0, 0.15, 0.01), 0.085, black, 1.15)
	ball(k, Vector3(0, 0.12, -0.08), 0.06, black)
	ball(k, Vector3(0, 0.27, 0.06), 0.052, black)
	k.box(Vector3(0.022, 0.026, 0.065), Vector3(0, 0.265, 0.125), Color(0.07, 0.065, 0.06, 1.0))
	k.box(Vector3(0.06, 0.022, 0.17), Vector3(0, 0.085, -0.17), black)
	for s: float in [-0.03, 0.03]:
		k.box(Vector3(0.012, 0.09, 0.012), Vector3(s, 0.035, 0.01), IRON)
	k.xf = Transform3D.IDENTITY


## Jardineira de pedra com moita e flores.
func planter(p: Vector3, yaw: float, flower: Color) -> void:
	var k := _kit(p.x, p.z)
	k.box(Vector3(1.3, 0.42, 0.55), p + Vector3.UP * 0.19, STONE.darkened(0.08), yaw)
	k.box(Vector3(1.42, 0.09, 0.67), p + Vector3.UP * 0.43, STONE.lightened(0.06), yaw)
	var side := Basis(Vector3.UP, yaw) * Vector3(0.38, 0, 0)
	for s: float in [-1.0, 0.0, 1.0]:
		bush(p + side * s + Vector3.UP * 0.52, 0.27, 24, flower)
	v._solid(Transform3D.IDENTITY, Vector3(1.4, 0.7, 0.65), p + Vector3.UP * 0.35, yaw)
	v.spots.append(["floreira", Transform3D(Basis(Vector3.UP, yaw), p)])
	_note("jardineira", p)


# ------------------------------------------------------------------ A4 praca

func _square() -> void:
	var c := _on_ground(0, -36)
	var k := _kit(c.x, c.z)
	# degrau redondo, musgo no pe e agua caindo da taca
	k.cone(4.25, 4.15, 0.16, c, STONE.darkened(0.16), 24)
	for i in 70:
		var a := rnd.randf() * TAU
		tuft(c + Vector3(cos(a), 0, sin(a)) * rnd.randf_range(3.62, 3.75) + Vector3.UP * 0.14, rnd.randf_range(0.1, 0.2))
	var sh := Shaders.of(JET)
	var water := ShaderMaterial.new()
	water.shader = sh
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for j in 8:
		var a := TAU * j / 8.0 + 0.2
		var out := Vector3(cos(a), 0, sin(a))
		var side := out.cross(Vector3.UP) * 0.07
		var at := func(f: float) -> Vector3: return c + out * (1.46 + 0.85 * f) + Vector3.UP * (2.9 + 0.45 * f - 2.32 * f * f)
		for i in 9:
			var f0 := i / 9.0
			var f1 := (i + 1) / 9.0
			for e: Array in [[f0, -1.0], [f0, 1.0], [f1, 1.0], [f0, -1.0], [f1, 1.0], [f1, -1.0]]:
				st.set_uv(Vector2(e[1] * 0.5 + 0.5, e[0]))
				st.add_vertex((at.call(e[0]) as Vector3) + side * e[1] * (1.0 + e[0]))
		for i in 7:  # respingo onde cai
			var b := TAU * i / 7.0
			k.box(Vector3(0.09, 0.02, 0.05), (at.call(1.0) as Vector3) + Vector3(cos(b), 0, sin(b)) * rnd.randf_range(0.1, 0.24), Color(0.6, 0.72, 0.74, 1.0), b)
	var jets := MeshInstance3D.new()
	jets.mesh = st.commit()
	jets.material_override = water
	jets.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	jets.visibility_range_end = 60.0
	add_child(jets)
	_note("fonte", c)
	for i in 3:
		var a := 0.9 + i * 2.2
		crow(c + Vector3(cos(a) * 3.4, 1.0, sin(a) * 3.4), rnd.randf() * TAU)
	crow(c + Vector3(0, 4.12, 0), 0.6)
	# bancos em volta, de frente para a agua
	for a: float in [0.62, 2.45, 3.95, 5.6]:
		var p := _on_ground(c.x + cos(a) * 6.2, c.z + sin(a) * 6.2)
		if not blocked(p, 0.9):
			bench(p, PI / 2 - a)
	# arvore velha com banco de pedra em roda
	old_tree(_on_ground(-7.2, -44.2))
	# lampioes e jardineiras nas bordas
	for e: Array in [[-8.6, -29.6], [9.8, -32.4], [8.4, -42.6], [-10.6, -38.6], [0.0, -46.0]]:
		var p := _on_ground(e[0], e[1])
		if not blocked(p, 0.4):
			lamp(p, atan2(c.x - p.x, c.z - p.z))
	var i := 0
	for e: Array in [[-6.0, -27.6, 0.3], [6.4, -27.2, -0.3], [9.6, -36.8, PI / 2], [-9.4, -33.0, PI / 2]]:
		var p := _on_ground(e[0], e[1])
		if not blocked(p, 0.5):
			planter(p, e[2], [Color(0.72, 0.16, 0.12, 1.0), Color(0.62, 0.3, 0.6, 1.0)][i % 2])
			i += 1
	# gaiola de ferro vazia num poste (um arrepio)
	gibbet(_on_ground(7.6, -46.4), -0.7)


func stone_bit(p: Vector3, r: float) -> void:
	var k := _kit(p.x, p.z)
	k.cone(r, r * rnd.randf_range(0.45, 0.7), r * rnd.randf_range(0.5, 0.9), p - Vector3.UP * r * 0.2, Color(0.66, 0.6, 0.5, 0.2).darkened(rnd.randf_range(0.0, 0.25)), rnd.randi_range(5, 7), rnd.randf() * TAU)


func old_tree(p: Vector3) -> void:
	var k := _kit(p.x, p.z)
	var bark := Color(0.24, 0.18, 0.12, 0.6)
	k.cone(1.25, 1.2, 0.45, p, STONE.darkened(0.1), 16)
	k.cone(1.36, 1.36, 0.08, p + Vector3.UP * 0.45, STONE.lightened(0.04), 16)
	k.cone(0.52, 0.34, 2.6, p, bark, 9)
	var heads: Array = []
	for i in 5:
		var a := TAU * i / 5.0 + 0.4
		var lean := 0.55 + 0.2 * (i % 2)
		var dir := Vector3(sin(lean) * cos(a), cos(lean), sin(lean) * sin(a))
		var from := p + Vector3.UP * 2.35
		var long := rnd.randf_range(1.8, 2.5)
		k.xf = Transform3D(Basis(Quaternion(Vector3.UP, dir)), from)
		k.cone(0.2, 0.07, long, Vector3.ZERO, bark, 6)
		k.xf = Transform3D.IDENTITY
		heads.append(from + dir * long)
	heads.append(p + Vector3.UP * 5.3)
	for h: Vector3 in heads:
		for i in 260:
			var d := Vector3(rnd.randf_range(-1, 1), rnd.randf_range(-0.7, 1), rnd.randf_range(-1, 1)).normalized()
			_leaf(k, h + d * Vector3(1.5, 1.0, 1.5) * rnd.randf_range(0.55, 1.0), (d + Vector3.UP * 0.5).normalized(), rnd.randf_range(0.14, 0.24),
				LEAF.lightened(rnd.randf_range(0.0, 0.2)).lerp(Color(0.36, 0.34, 0.12, 1.0), rnd.randf() * 0.5))
	for i in 40:
		var a := rnd.randf() * TAU
		_leaf(k, p + Vector3(cos(a), 0, sin(a)) * rnd.randf_range(1.4, 3.0) + Vector3.UP * 0.03, Vector3(rnd.randf_range(-0.2, 0.2), 1, rnd.randf_range(-0.2, 0.2)).normalized(), 0.09, Color(0.55, 0.42, 0.14, 1.0).darkened(rnd.randf() * 0.3))
	v._solid_round(p, 1.3, 0.55)
	v._solid_round(p, 0.45, 3.0)
	crow(p + Vector3(1.0, 0.53, 0.6), 2.2)
	_note("arvore", p)


func gibbet(p: Vector3, yaw: float) -> void:
	if blocked(p, 0.4):
		return
	var k := _kit(p.x, p.z)
	k.cone(0.5, 0.36, 0.4, p, STONE.darkened(0.2), 9)
	k.box(Vector3(0.2, 4.2, 0.2), p + Vector3.UP * 2.3, WOOD.darkened(0.3))
	var arm := Basis(Vector3.UP, yaw) * Vector3(0, 0, 1)
	k.box(Vector3(0.14, 0.14, 1.4), p + Vector3.UP * 4.3 + arm * 0.6, WOOD.darkened(0.3), yaw)
	var t := p + Vector3.UP * 4.22 + arm * 1.2
	k.box(Vector3(0.025, 0.6, 0.025), t + Vector3.DOWN * 0.3, IRON)
	var cage := t + Vector3.DOWN * 1.75
	for i in 9:
		var a := TAU * i / 9.0
		var o := Vector3(cos(a) * 0.34, 0, sin(a) * 0.34)
		k.box(Vector3(0.025, 0.85, 0.025), cage + o + Vector3.UP * 0.42, IRON)
		k.tri(cage + o + Vector3.UP * 0.85, cage + Vector3(cos(a + TAU / 9.0) * 0.34, 0.85, sin(a + TAU / 9.0) * 0.34), cage + Vector3.UP * 1.18, o + Vector3.UP, IRON)
	for y: float in [0.0, 0.42, 0.85]:
		for i in 9:
			var a := TAU * (i + 0.5) / 9.0
			k.box(Vector3(0.24, 0.035, 0.025), cage + Vector3(cos(a) * 0.33, y, sin(a) * 0.33), IRON, PI / 2 - a)
	v._solid_round(p, 0.45, 2.6)
	crow(p + Vector3.UP * 4.37 + arm * 0.3, yaw + 1.2)
	_note("gaiola", p)


# ------------------------------------------------------------------ A7 mercado

func _market() -> void:
	var at: Transform3D = v.built["mercado"]
	var k := _kit(at.origin.x, at.origin.z)
	var w := 36.0
	var l := 13.0
	for i in 6:  # as seis bancas de baixo do telhado
		var x := lerpf(-w / 2 + 3.6, w / 2 - 3.6, i / 5.0)
		k.xf = at
		goods(k, Vector3(x, 1.0, l / 2 - 2.4), 4.0, i)
		for j in 7:  # penduricalhos na viga da frente
			hanging(k, Vector3(x - 1.9 + j * 0.62, 4.15, l / 2 - 0.8), (i + j / 3) % 3)
		k.xf = Transform3D.IDENTITY
		# atras de cada banca: sacos, barris e caixas, um jeito em cada
		var back: Vector3 = at * Vector3(x + rnd.randf_range(-0.8, 0.8), 0, -l / 2 + 3.0)
		match i % 3:
			0:
				cargo(back.x, back.z, rnd.randf_range(-0.2, 0.2))
			1:
				for j in 4:
					sack(back + Vector3((j - 1.5) * 0.52, 0, (j % 2) * 0.2), rnd.randf_range(1.0, 1.3), rnd.randf_range(-0.12, 0.12))
				v._solid(Transform3D.IDENTITY, Vector3(2.1, 0.6, 0.7), back + Vector3.UP * 0.3)
			2:
				for j in 3:
					basket(back + Vector3((j - 1) * 0.7, 0, (j % 2) * 0.25), false)
				_prop("r2_barril", Transform3D(Basis.IDENTITY, back + Vector3(1.4, 0, -0.2)))
				v._solid(Transform3D.IDENTITY, Vector3(2.6, 0.7, 0.7), back + Vector3(0.3, 0.35, 0))
	# barracas soltas
	var n := 0
	for e: Vector3 in Abrigo.STALLS:
		var p: Vector3 = at * e
		p.y = maxf(p.y, v.ground(p.x, p.z))
		v._solid(Transform3D.IDENTITY, Vector3(3.6, 1.2, 1.6), p + Vector3.UP * 0.7, at.basis.get_euler().y)
		var sk := _kit(p.x, p.z)
		sk.xf = Transform3D(at.basis, p)
		goods(sk, Vector3(0, 1.3, 0), 3.6, [0, 1, 4, 5][n])
		for j in 6:  # franja do toldo
			hanging(sk, Vector3(-1.7 + j * 0.68, 3.35, 1.35), 2 if n % 2 else 0)
		sk.xf = Transform3D.IDENTITY
		basket(p + at.basis * Vector3(2.3, 0, 0.3), false)
		n += 1
	for x: float in [-17.0, -5.8, 5.8, 17.0]:  # lampioes nas vigas
		lantern(at * Vector3(x, 4.15, l / 2 - 0.8))


# ------------------------------------------------------------------ A5 ruas

## Encostado na casa `i`, no ponto local (x, z): devolve o chao, ou nada.
func _spot(i: int, x: float, z: float, r: float) -> Variant:
	var at := v.house_at(i)
	var p: Vector3 = at * Vector3(x, 0, z)
	var g := v.ground(p.x, p.z)
	if absf(g - at.origin.y) > 0.4 or blocked(p, r, i) or v._road_dist(p.x, p.z).x < -0.75:
		return null
	if p.z > -7.5 and p.z < 1.2:
		return null  # a orla ja tem as suas coisas
	return Vector3(p.x, g, p.z)


func _streets() -> void:
	var reds := [Color(0.72, 0.16, 0.12, 1.0), Color(0.86, 0.74, 0.3, 1.0), Color(0.62, 0.3, 0.6, 1.0), Color(0.82, 0.78, 0.72, 1.0)]
	var turn := 0
	for i in Abrigo.HOUSES.size():
		if Abrigo.OPENED.has(i):
			continue
		var h: Array = Abrigo.HOUSES[i]
		var w: float = h[2]
		var l: float = h[3]
		var yaw: float = h[5]
		var at := v.house_at(i)
		var fk := _kit(at.origin.x, at.origin.z)
		# janelas com flores e lampiao junto da porta
		if i % 3 != 2:
			fk.xf = at
			for s: float in ([-0.2, 0.2] if i % 3 == 0 else [0.2]):
				flower_box(fk, Vector3(s * w, h[4] * 0.72 - 0.84, l / 2 + Abrigo.jetty_of(i) + 0.2), reds[(i + (1 if s > 0.0 else 0)) % 4])
			fk.xf = Transform3D.IDENTITY
		# luz junto da porta: lampiao ou tocha; em algumas casas, uma placa
		if i % 2 == 0:
			if Abrigo.look_of(i)[2] == "stone" or i % 4 == 0:
				wall_torch(at * Transform3D(Basis.IDENTITY, Vector3(-w * 0.2 + 1.15, 2.0, l / 2 + 0.07)))
			else:
				var hook: Vector3 = at * Vector3(-w * 0.2 + 1.15, 2.55, l / 2 + 0.3)
				fk.box(Vector3(0.05, 0.05, 0.4), at * Vector3(-w * 0.2 + 1.15, 2.55, l / 2 + 0.14), IRON, yaw)
				lantern(hook)
		if i % 5 == 1:
			sign_board(at * Transform3D(Basis.IDENTITY, Vector3(w * 0.36, 2.55, l / 2 + 0.07)), i / 5)
		# ao lado da porta: uma coisa diferente em cada casa
		var p: Variant = _spot(i, w * 0.24, l / 2 + 0.42, 0.3)
		if p != null:
			match turn % 4:
				0:
					bench(p, yaw)
				1:
					_prop("r2_barril", Transform3D(at.basis, p))
					_prop("r2_barril", Transform3D(at.basis.scaled(Vector3.ONE * 0.8), (p as Vector3) + at.basis.x * 0.66))
					v._solid(Transform3D.IDENTITY, Vector3(1.3, 0.8, 0.6), (p as Vector3) + at.basis.x * 0.32 + Vector3.UP * 0.4, yaw)
				2:
					pot(p, rnd.randf_range(1.0, 1.3), reds[i % 4])
					pot((p as Vector3) + at.basis.x * 0.7, 0.8, reds[(i + 1) % 4])
				3:
					for j in 3:
						sack((p as Vector3) + at.basis.x * (j * 0.46 - 0.3), rnd.randf_range(0.9, 1.15), rnd.randf_range(-0.12, 0.12))
					v._solid(Transform3D.IDENTITY, Vector3(1.4, 0.55, 0.55), (p as Vector3) + at.basis.x * 0.16 + Vector3.UP * 0.28, yaw)
			turn += 1
		# nas paredes do lado: lenha, carrinho ou hera
		for s: float in [-1.0, 1.0]:
			var z := rnd.randf_range(-l * 0.22, l * 0.22)
			var pick := (i * 3 + (1 if s > 0.0 else 0)) % 5
			if pick == 0 or pick == 3:
				var q: Variant = _spot(i, s * (w / 2 + 0.32), z, 0.3)
				if q != null:
					woodpile(q, yaw + s * PI / 2)
			elif pick == 1:
				var q: Variant = _spot(i, s * (w / 2 + 0.75), z, 0.7)
				if q != null:
					handcart(q, yaw + rnd.randf_range(-0.2, 0.2))
			else:
				var top: Vector3 = at * Vector3(s * (w / 2 + 0.02), h[4] * rnd.randf_range(0.6, 0.95), z)
				ivy(top, at.basis.x * s, rnd.randf_range(1.2, 2.6), rnd.randf_range(2.0, 4.0))
		# capim no pe das paredes
		for n in 26:
			var side := rnd.randi() % 4
			var u := rnd.randf_range(-0.5, 0.5)
			var e := Vector3(u * w, 0, (l / 2 + 0.1) * (1 if side == 0 else -1)) if side < 2 else Vector3((w / 2 + 0.1) * (1 if side == 2 else -1), 0, u * l)
			var q: Vector3 = at * e
			q.y = v.ground(q.x, q.z)
			if absf(q.y - at.origin.y) < 0.6 and not blocked(q, 0.05, i):
				tuft(q, rnd.randf_range(0.12, 0.3))
	_yards()
	_edges()
	_laundry()


## Nos canteiros de terra entre as casas: capim, moitas, pedras e flores.
func _yards() -> void:
	for n in 5200:
		var p := _on_ground(rnd.randf_range(-82.0, 82.0), rnd.randf_range(-92.0, -8.0))
		if v._road_dist(p.x, p.z).x < 0.45 or Vector2(p.x, p.z + 36.0).length() < 13.6 or blocked(p, 0.4):
			continue
		# so em chao quase plano (nao na parede de pedra)
		if absf(v.ground(p.x + 0.6, p.z) - p.y) > 0.45 or absf(v.ground(p.x, p.z + 0.6) - p.y) > 0.45:
			continue
		if n % 13 == 0:
			bush(p + Vector3.UP * 0.18, rnd.randf_range(0.28, 0.55), 30, Color(0.86, 0.74, 0.3, 1.0) if n % 39 == 0 else (Color(0.72, 0.16, 0.12, 1.0) if n % 65 == 0 else Color(0, 0, 0, 0)))
		elif n % 17 == 0:
			stone_bit(p, rnd.randf_range(0.18, 0.5))
		else:
			tuft(p, rnd.randf_range(0.2, 0.45))


## Capim e pedrinhas nas beiras das ruas.
func _edges() -> void:
	for r: Array in v.roads:
		var a: Vector2 = r[0]
		var ab: Vector2 = r[1]
		var len := ab.length()
		var side := Vector2(ab.y, -ab.x) / len
		var u := rnd.randf_range(0.0, 1.0)
		while u < len:
			var q := a + ab * (u / len) + side * (float(r[5]) + rnd.randf_range(-0.25, 0.2)) * (1.0 if rnd.randf() < 0.5 else -1.0)
			u += rnd.randf_range(0.5, 1.6)
			if q.y > -7.5 or v._road_dist(q.x, q.y).x < -0.45:
				continue
			var p := _on_ground(q.x, q.y)
			if blocked(p, 0.15):
				continue
			if rnd.randf() < 0.16:
				stone_bit(p, rnd.randf_range(0.08, 0.2))
			else:
				tuft(p, rnd.randf_range(0.12, 0.3))


## Varais de roupa entre duas paredes que se olham por cima da rua.
func _laundry() -> void:
	var done: Array[Vector2] = []
	for r: Array in v.roads:
		var a: Vector2 = r[0]
		var ab: Vector2 = r[1]
		var len := ab.length()
		var side := Vector2(ab.y, -ab.x) / len
		var u := 1.0
		while u < len and done.size() < 7:
			var q := a + ab * (u / len)
			u += 1.5
			if done.any(func(d: Vector2) -> bool: return d.distance_to(q) < 14.0):
				continue
			var ends: Array = []
			for s: float in [-1.0, 1.0]:
				var t := float(r[5]) - 0.2
				while t < float(r[5]) + 3.0:
					var w := q + side * s * t
					if blocked(Vector3(w.x, 0, w.y), 0.0):
						ends.append(w)
						break
					t += 0.2
			if ends.size() < 2 or (ends[0] as Vector2).distance_to(ends[1]) > 9.0:
				continue
			var y := v.ground(q.x, q.y) + 4.3
			var from := Vector3(ends[0].x, y, ends[0].y)
			var to := Vector3(ends[1].x, y, ends[1].y)
			if absf(v.ground(from.x, from.z) - y + 4.3) > 1.2 or absf(v.ground(to.x, to.z) - y + 4.3) > 1.2:
				continue
			done.append(q)
			_washing(from, to)


func _washing(from: Vector3, to: Vector3) -> void:
	line(from, to, 0.18)
	var k := _kit(from.x, from.z)
	var d := to - from
	var yaw := atan2(d.x, d.z) + PI / 2
	var cloths := [Color(0.72, 0.68, 0.58, 1.0), Color(0.46, 0.1, 0.08, 1.0), Color(0.2, 0.24, 0.36, 1.0), Color(0.66, 0.52, 0.28, 1.0), Color(0.82, 0.8, 0.74, 1.0)]
	var n := int(d.length() / 0.85)
	for i in n:
		var f := (i + 0.6) / (n + 0.2)
		var p := from.lerp(to, f) - Vector3.UP * 0.72 * f * (1.0 - f)
		var wide := rnd.randf_range(0.4, 0.7)
		var tall := rnd.randf_range(0.45, 0.95)
		var col: Color = cloths[rnd.randi() % cloths.size()]
		k.box(Vector3(wide, tall * 0.62, 0.025), p + Vector3.DOWN * tall * 0.31, col, yaw)
		k.box(Vector3(wide * 0.92, tall * 0.38, 0.025), p + Vector3.DOWN * tall * 0.81, col.darkened(0.08), yaw + rnd.randf_range(-0.18, 0.18))
	v.spots.append(["varal", Transform3D(Basis(Vector3.UP, yaw + PI), (from + to) / 2.0 - Basis(Vector3.UP, yaw + PI).z * 0.7)])
	_note("varal", from)


func _lights(k: MeshKit, reach: float) -> void:
	var mi := MeshInstance3D.new()
	mi.mesh = k.mesh()
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.visibility_range_end = reach
	add_child(mi)


## Fumaca subindo de uma chamine ou caldeirao.
func smoke(p: Vector3, size: float) -> void:
	var puff := CPUParticles3D.new()
	puff.amount = 14
	puff.lifetime = 6.0
	puff.preprocess = 6.0
	puff.direction = Vector3(0.25, 1, 0.1)
	puff.spread = 12.0
	puff.gravity = Vector3(0.12, 0.05, 0.02)
	puff.initial_velocity_min = 0.55 * size
	puff.initial_velocity_max = 0.85 * size
	puff.scale_amount_min = 0.8 * size
	puff.scale_amount_max = 1.2 * size
	var grow := Curve.new()
	grow.max_value = 3.0
	grow.add_point(Vector2(0, 0.4))
	grow.add_point(Vector2(1, 2.4))
	puff.scale_amount_curve = grow
	var fade := Gradient.new()
	fade.set_color(0, Color(0.3, 0.29, 0.28, 0.45))
	fade.set_color(1, Color(0.55, 0.55, 0.55, 0.0))
	puff.color_ramp = fade
	var round := GradientTexture2D.new()
	round.width = 64
	round.height = 64
	round.fill = GradientTexture2D.FILL_RADIAL
	round.fill_from = Vector2(0.5, 0.5)
	round.fill_to = Vector2(0.5, 0.0)
	var soft := Gradient.new()
	soft.set_color(0, Color(1, 1, 1, 1))
	soft.set_color(1, Color(1, 1, 1, 0))
	round.gradient = soft
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	mat.vertex_color_use_as_albedo = true
	mat.albedo_texture = round
	var quad := QuadMesh.new()
	quad.material = mat
	v.smoke_mats.append([mat, Color.WHITE])
	puff.mesh = quad
	puff.position = p
	puff.visibility_range_end = 90.0
	add_child(puff)
	_note("fumaca", p)


func spray(p: Vector3) -> void:
	var drops := CPUParticles3D.new()
	drops.amount = 26
	drops.lifetime = 0.7
	drops.preprocess = 0.7
	drops.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
	drops.emission_box_extents = Vector3(0.5, 0.02, 0.75)
	drops.direction = Vector3.UP
	drops.spread = 40.0
	drops.gravity = Vector3(0, -6.0, 0)
	drops.initial_velocity_min = 0.6
	drops.initial_velocity_max = 2.0
	drops.scale_amount_min = 0.4
	drops.scale_amount_max = 1.0
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.72, 0.82, 0.82)
	mat.roughness = 0.4
	var drop := BoxMesh.new()
	drop.size = Vector3(0.09, 0.06, 0.09)
	drop.material = mat
	drops.mesh = drop
	drops.position = p
	drops.visibility_range_end = 60.0
	add_child(drops)


# ------------------------------------------------------------------ oficios
# Daqui para baixo, `at` e o predio: x para os lados, +z para o rio.

const STEEL := Color(0.46, 0.47, 0.5, 1.0)
const STRAW := Color(0.74, 0.58, 0.24, 1.0)
const LEATHER := Color(0.3, 0.16, 0.08, 1.0)
const FLOUR := Color(0.82, 0.77, 0.64, 1.0)


func _shop(name_: String) -> Array:
	var at: Transform3D = v.built[name_]
	var k := _kit(at.origin.x, at.origin.z)
	return [at, k]


## Uma viga fina de `a` ate `b` (no espaco da malha).
func rod(k: MeshKit, a: Vector3, b: Vector3, thick: float, col: Color) -> void:
	var keep := k.xf
	var d := b - a
	var up := Vector3.UP if absf(d.normalized().y) < 0.98 else Vector3.RIGHT
	k.xf = keep * Transform3D(Basis.looking_at(d.normalized(), up), (a + b) / 2.0)
	k.box(Vector3(thick, thick, d.length()), Vector3.ZERO, col)
	k.xf = keep


## Disco em pe (mo, roda), virado para +z.
func disc(k: MeshKit, p: Vector3, r: float, thick: float, col: Color, tilt := -0.18) -> void:
	var keep := k.xf
	k.xf = keep * Transform3D(Basis(Vector3.RIGHT, PI / 2 + tilt), p)
	k.cone(r, r, thick, Vector3.DOWN * thick / 2.0, col, 18)
	k.cone(r * 0.16, r * 0.16, thick * 1.12, Vector3.DOWN * thick * 0.56, col.darkened(0.6), 8)
	k.xf = keep


func cart_wheel(k: MeshKit, p: Vector3, r: float) -> void:
	for i in 14:
		var a := TAU * i / 14.0
		var b := TAU * (i + 1) / 14.0
		rod(k, p + Vector3(cos(a), sin(a), 0) * r, p + Vector3(cos(b), sin(b), 0) * r, 0.08, WOOD.darkened(0.2))
		if i % 2 == 0:
			rod(k, p, p + Vector3(cos(a), sin(a), 0) * r, 0.05, WOOD)
	disc(k, p, r * 0.16, 0.12, IRON, 0.0)


func _mill() -> void:
	var s := _shop("moinho")
	var at: Transform3D = s[0]
	var k: MeshKit = s[1]
	var front := 4.75
	k.xf = at
	# mos encostadas, viga de carga com roldana e saco no ar
	disc(k, Vector3(-4.4, 0.72, front + 0.22), 0.72, 0.26, STONE.darkened(0.15))
	disc(k, Vector3(-3.0, 0.55, front + 0.24), 0.55, 0.22, STONE.darkened(0.25))
	disc(k, Vector3(0.6, 0.44, front + 0.2), 0.44, 0.18, STONE.darkened(0.1))
	k.box(Vector3(0.24, 0.24, 1.7), Vector3(-0.6, 5.55, front + 0.75), WOOD.darkened(0.25))
	rod(k, Vector3(-0.6, 4.4, front + 0.06), Vector3(-0.6, 5.5, front + 1.3), 0.14, WOOD)
	disc(k, Vector3(-0.6, 5.3, front + 1.5), 0.16, 0.08, IRON, 0.0)
	rod(k, Vector3(-0.6, 5.3, front + 1.5), Vector3(-0.6, 3.5, front + 1.5), 0.03, ROPE)
	k.xf = Transform3D.IDENTITY
	sack(at * Vector3(-0.6, 2.95, front + 1.5), 1.0)
	for e: Array in [[1.0, 0.5], [1.5, 0.45], [1.25, 0.95], [4.3, 0.5]]:
		var p: Vector3 = at * Vector3(e[0], 0, front + e[1])
		sack(Vector3(p.x, floor_y(p.x, p.z), p.z), rnd.randf_range(1.05, 1.3), rnd.randf_range(-0.1, 0.1))
	v._solid(at, Vector3(1.3, 0.7, 0.9), Vector3(1.25, 0.35, front + 0.7))
	v._solid(at, Vector3(2.6, 1.2, 0.5), Vector3(-3.7, 0.6, front + 0.25))
	# farinha derramada e corvos
	for i in 60:
		var p: Vector3 = at * Vector3(1.2 + rnd.randf_range(-1.1, 1.1), 0, front + 0.6 + rnd.randf_range(-0.5, 0.7))
		_leaf(_kit(p.x, p.z), Vector3(p.x, floor_y(p.x, p.z) + 0.025, p.z), Vector3.UP, rnd.randf_range(0.03, 0.09), FLOUR)
	crow(at * Vector3(0.6, 0.9, front + 0.2), 1.0)
	wall_torch(at * Transform3D(Basis.IDENTITY, Vector3(3.75, 2.1, front + 0.07)))
	sign_board(at * Transform3D(Basis.IDENTITY, Vector3(4.9, 3.3, front + 0.07)), 1)
	# espuma onde as pas entram e saem da agua
	for e: float in [-3.2, 3.2]:
		spray(Vector3(at.origin.x - 8.9 + e, 0.05, Abrigo.MILL_HUB.z))
	_note("moinho", at.origin)


func _shipyard() -> void:
	var s := _shop("estaleiro")
	var at: Transform3D = s[0]
	var k: MeshKit = s[1]
	var back := -5.1
	k.xf = at
	# pilha de tabuas com calcos
	for row in 6:
		for i in 4:
			k.box(Vector3(0.22, 0.07, 3.4 + rnd.randf_range(-0.3, 0.3)), Vector3(-6.6 + i * 0.26, 0.08 + row * 0.13, 1.2 + rnd.randf_range(-0.15, 0.15)), WOOD.lightened(rnd.randf_range(0.1, 0.3)))
		for z: float in [0.0, 2.4]:
			k.box(Vector3(1.15, 0.05, 0.1), Vector3(-6.21, 0.14 + row * 0.13, z), WOOD.darkened(0.2))
	v._solid(at, Vector3(1.2, 0.9, 3.4), Vector3(-6.2, 0.45, 1.2))
	# cavaletes com tronco sendo serrado
	for z: float in [1.0, 2.9]:
		for x: float in [4.6, 6.2]:
			rod(k, Vector3(x, 0, z - 0.3), Vector3(x, 0.75, z), 0.1, WOOD)
			rod(k, Vector3(x, 0, z + 0.3), Vector3(x, 0.75, z), 0.1, WOOD)
		k.box(Vector3(1.9, 0.12, 0.14), Vector3(5.4, 0.78, z), WOOD)
	var keep := k.xf
	k.xf = keep * Transform3D(Basis(Vector3.RIGHT, PI / 2), Vector3(5.4, 1.08, 0.4))
	k.cone(0.24, 0.22, 3.1, Vector3.ZERO, Color(0.3, 0.2, 0.12, 0.6), 9)
	k.cone(0.19, 0.19, 0.012, Vector3.UP * 3.1, Color(0.66, 0.5, 0.3, 1.0), 9)
	k.xf = keep
	k.box(Vector3(1.1, 0.26, 0.012), Vector3(5.4, 1.36, 1.9), STEEL)
	for e: float in [-1.0, 1.0]:
		rod(k, Vector3(5.4 + e * 0.58, 1.2, 1.9), Vector3(5.4 + e * 0.58, 1.66, 1.9), 0.05, WOOD)
	v._solid(at, Vector3(1.9, 1.3, 3.2), Vector3(5.4, 0.65, 1.95))
	# ferramentas na parede do fundo: serras, machados, enxo e martelos
	k.box(Vector3(9.0, 0.12, 0.1), Vector3(0, 3.55, back + 0.05), WOOD.darkened(0.2))
	for i in 9:
		var x := -4.0 + i
		rod(k, Vector3(x, 3.5, back + 0.1), Vector3(x + 0.05, 2.75, back + 0.1), 0.06, WOOD.lightened(0.15))
		match i % 3:
			0:
				k.box(Vector3(0.26, 0.2, 0.04), Vector3(x + 0.12, 2.82, back + 0.1), STEEL)
			1:
				k.box(Vector3(0.16, 0.6, 0.015), Vector3(x + 0.1, 2.7, back + 0.1), STEEL, 0.0, 0.12)
			_:
				k.box(Vector3(0.34, 0.13, 0.11), Vector3(x + 0.05, 2.75, back + 0.1), IRON)
	# ancora encostada no esteio
	var a := Vector3(2.9, 0.25, 4.7)
	rod(k, a, a + Vector3(0, 1.55, -0.3), 0.12, IRON)
	rod(k, a + Vector3(-0.42, 1.2, -0.23), a + Vector3(0.42, 1.2, -0.23), 0.08, IRON)
	for e: float in [-1.0, 1.0]:
		rod(k, a, a + Vector3(e * 0.42, 0.12, 0.02), 0.12, IRON)
		rod(k, a + Vector3(e * 0.42, 0.12, 0.02), a + Vector3(e * 0.62, 0.48, -0.04), 0.1, IRON)
	disc(k, a + Vector3(0, 1.68, -0.32), 0.14, 0.05, IRON, 0.0)
	# remos num suporte
	for i in 5:
		var x := -4.3 + i * 0.3
		rod(k, Vector3(x, 0.1, back + 0.55), Vector3(x + 0.12, 2.3, back + 0.12), 0.06, WOOD.lightened(0.1))
		k.box(Vector3(0.16, 0.55, 0.035), Vector3(x + 0.02, 0.42, back + 0.5), WOOD.lightened(0.1), 0.0, -0.05)
	k.xf = Transform3D.IDENTITY
	# cavacos pelo chao
	for i in 260:
		var p: Vector3 = at * Vector3(rnd.randf_range(-5.0, 7.0), 0.02, rnd.randf_range(-2.0, 4.8))
		_leaf(_kit(p.x, p.z), p, Vector3(rnd.randf_range(-0.3, 0.3), 1, rnd.randf_range(-0.3, 0.3)).normalized(), rnd.randf_range(0.03, 0.08), Color(0.72, 0.54, 0.3, 1.0).darkened(rnd.randf_range(0.0, 0.35)))
	# caldeirao de piche no fogo
	var c: Vector3 = at * Vector3(-4.2, 0, 4.4)
	var ck := _kit(c.x, c.z)
	for i in 6:
		var b := TAU * i / 6.0
		stone_bit(c + Vector3(cos(b), 0, sin(b)) * 0.42, 0.16)
		ball(_fire(c), c + Vector3(cos(b * 1.7), 0.08 / 0.22, sin(b * 1.7)) * 0.22, 0.09, Color.WHITE, 0.5)
	ck.cone(0.24, 0.38, 0.28, c + Vector3.UP * 0.22, IRON, 12)
	ck.cone(0.38, 0.3, 0.22, c + Vector3.UP * 0.5, IRON, 12)
	ck.cone(0.29, 0.29, 0.02, c + Vector3.UP * 0.7, Color(0.04, 0.03, 0.02, 1.0), 12)
	v._solid_round(c, 0.5, 0.8)
	smoke(c + Vector3.UP * 0.9, 0.45)
	coil_at(at * Vector3(1.6, 0, 4.3))
	coil_at(at * Vector3(-2.4, 0, -3.6))
	wall_torch(at * Transform3D(Basis.IDENTITY, Vector3(-7.45, 2.4, 5.5)))
	_note("estaleiro", at.origin)


func _smithy() -> void:  # o predio e o ferreiro sao do Smithy; aqui so a fumaca
	var at: Transform3D = v.built["forja"]
	smoke(at * (Smithy.HEARTH + Vector3(0, 8.1, -0.2)), 1.15)
	_note("forja", at.origin)


## O mercador atras da banca do meio, com o que ele comprou na mesa.
func _merchant() -> void:
	var at: Transform3D = v.built["mercado"]
	var m := Merchant.new()
	m.transform = at * Transform3D(Basis.IDENTITY, Vector3(-2.88, 0.0, 2.62))
	add_child(m)
	v.keepers.append(m)


## Ferragens perdidas pelas ruas: so servem para vender.
const LOST := ["ferradura", "espada_longa", "ferradura", "escudo", "maca", "ferradura", "elmo", "machado", "ferradura", "espada_longa", "ferradura", "maca", "escudo", "ferradura", "elmo", "machado", "flechas", "adaga", "flechas"]

func _lost_things() -> void:
	var r := RandomNumberGenerator.new()
	r.seed = 77  # sorteio a parte: nao muda o resto da decoracao
	var done: Array[Vector2] = []
	for t in 900:
		if done.size() == LOST.size():
			break
		var way: Array = v.roads[r.randi() % v.roads.size()]
		var d: Vector2 = way[1]
		var p: Vector2 = way[0] + d * r.randf() + Vector2(-d.y, d.x).normalized() * (way[5] + 0.35) * (1.0 if r.randf() < 0.5 else -1.0)
		if p.y > -8.0 or p.y < -92.0 or absf(p.x) > 100.0:
			continue
		var g := v.ground(p.x, p.y)
		if done.any(func(q: Vector2): return q.distance_to(p) < 13.0) or blocked(Vector3(p.x, g, p.y), 0.7):
			continue
		var slope := 0.0
		for o: Vector2 in [Vector2(0.5, 0), Vector2(-0.5, 0), Vector2(0, 0.5), Vector2(0, -0.5)]:
			slope = maxf(slope, absf(v.ground(p.x + o.x, p.y + o.y) - g))
		if slope > 0.14:
			continue
		var i := done.size()
		v.loot_spots.append({"xf": Transform3D(Basis(Vector3.UP, r.randf() * TAU), Vector3(p.x, g, p.y)), "look": "venda" if Goods.ITEMS.has(LOST[i]) else "arma", "gifts": {LOST[i]: 12 if LOST[i] == "flechas" else 1}})
		done.append(p)


func _table(at: Transform3D, p: Vector3) -> void:
	var w: Vector3 = at * p
	var k := _kit(w.x, w.z)
	k.xf = at
	k.box(Vector3(1.3, 0.08, 0.62), p + Vector3(0, 0.76, 0), WOOD)
	for e: float in [-0.5, 0.5]:
		k.box(Vector3(0.1, 0.74, 0.46), p + Vector3(e, 0.37, 0), WOOD.darkened(0.25))
		k.box(Vector3(0.62, 0.06, 0.24), p + Vector3(e * 2.05, 0.46, 0), WOOD.darkened(0.1), PI / 2)
		k.box(Vector3(0.08, 0.44, 0.18), p + Vector3(e * 2.05, 0.22, 0), WOOD.darkened(0.25), PI / 2)
	for i in 4:
		var q := p + Vector3(rnd.randf_range(-0.5, 0.5), 0.8, rnd.randf_range(-0.2, 0.2))
		k.cone(0.055, 0.06, 0.14, q, WOOD.lightened(0.2), 8)
		k.cone(0.058, 0.058, 0.02, q + Vector3.UP * 0.14, Color(0.86, 0.8, 0.66, 1.0), 8)
		k.box(Vector3(0.02, 0.09, 0.06), q + Vector3(0.08, 0.07, 0), WOOD)
	ball(k, p + Vector3(0.05, 0.86, -0.08), 0.1, Color(0.62, 0.38, 0.14, 1.0), 0.6)
	k.cone(0.02, 0.02, 0.12, p + Vector3(-0.2, 0.8, 0.12), Color(0.8, 0.74, 0.6, 1.0), 6)
	_fire(w).cone(0.022, 0.0, 0.07, at * (p + Vector3(-0.2, 0.92, 0.12)), Color.WHITE, 5)
	k.xf = Transform3D.IDENTITY
	v._solid(at, Vector3(1.9, 0.85, 0.7), p + Vector3(0, 0.42, 0))
	v.spots.append(["mesa", at * Transform3D(Basis.IDENTITY, p)])
	_note("mesa", w)


func _tavern() -> void:
	var s := _shop("taverna")
	var at: Transform3D = s[0]
	var k: MeshKit = s[1]
	var wall := 5.25  # parede do terreo
	var high := 5.8  # fachada de cima
	k.xf = at
	# janelas do terreo acesas, com grade
	_lit.xf = at
	for x: float in [-4.6, 1.5, 4.3]:
		_lit.box(Vector3(1.3, 1.2, 0.08), Vector3(x, 2.1, wall + 0.02), Color.WHITE)
		for e: float in [-0.33, 0.0, 0.33]:
			k.box(Vector3(0.05, 1.2, 0.04), Vector3(x + e, 2.1, wall + 0.08), WOOD.darkened(0.3))
		for y: float in [1.8, 2.4]:
			k.box(Vector3(1.3, 0.05, 0.04), Vector3(x, y, wall + 0.08), WOOD.darkened(0.3))
		for e: float in [-1.0, 1.0]:
			k.box(Vector3(0.16, 1.4, 0.16), Vector3(x + e * 0.73, 2.1, wall + 0.06), WOOD)
		k.box(Vector3(1.72, 0.18, 0.2), Vector3(x, 2.8, wall + 0.08), WOOD)
		k.box(Vector3(1.66, 0.14, 0.26), Vector3(x, 1.42, wall + 0.1), STONE)
	_lit.xf = Transform3D.IDENTITY
	for x: float in [-4.0, -1.35, 1.35, 4.0]:
		flower_box(k, Vector3(x, 8.45, high + 1.5), Color(0.72, 0.16, 0.12, 1.0))
	# poste de cerveja com o ramo de folhas (o "aberto" medieval)
	rod(k, Vector3(-5.6, 5.0, high), Vector3(-5.6, 5.6, high + 1.9), 0.13, WOOD)
	rod(k, Vector3(-5.6, 5.6, high + 1.9), Vector3(-5.6, 5.0, high + 1.9), 0.02, ROPE)
	k.xf = Transform3D.IDENTITY
	bush(at * Vector3(-5.6, 5.45, high + 2.0), 0.42, 90)
	sign_board(at * Transform3D(Basis.IDENTITY, Vector3(0.1, 3.7, wall + 0.07)), 0)
	for x: float in [-2.75, -0.25]:
		wall_torch(at * Transform3D(Basis.IDENTITY, Vector3(x, 2.1, wall + 0.07)))
	for x: float in [-4.4, 1.9, 4.6]:
		_table(at, Vector3(x, 0, wall + 0.85))
	# toneis deitados, em pilha
	var cask := Basis(Vector3.RIGHT, PI / 2)
	for e: Array in [[6.7, 0.36], [7.45, 0.36], [7.08, 0.98]]:
		_prop("r2_barril", Transform3D(at.basis * cask, at * Vector3(e[0], e[1], wall - 0.25)))
	v._solid(at, Vector3(1.6, 1.3, 0.9), Vector3(7.08, 0.65, wall + 0.2))
	k.xf = at
	for x: float in [6.35, 7.8]:
		k.box(Vector3(0.14, 0.3, 0.8), Vector3(x, 0.12, wall + 0.15), WOOD.darkened(0.3))
	k.xf = Transform3D.IDENTITY
	smoke(at * Vector3(13.5 * 0.3, 19.2, -11.5 * 0.2), 1.0)
	_note("taverna", at.origin)


func _warehouse() -> void:
	var s := _shop("armazem")
	var at: Transform3D = s[0]
	var k: MeshKit = s[1]
	var front := 6.5
	k.xf = at
	# viga de carga com roldana no postigo, fardo no ar
	k.box(Vector3(0.24, 0.24, 1.8), Vector3(0, 9.4, front + 1.2), WOOD.darkened(0.25))
	disc(k, Vector3(0, 9.1, front + 1.9), 0.18, 0.08, IRON, 0.0)
	rod(k, Vector3(0, 9.1, front + 1.9), Vector3(0, 5.6, front + 1.9), 0.035, ROPE)
	for e: float in [-0.4, 0.4]:
		rod(k, Vector3(0, 5.6, front + 1.9), Vector3(e, 5.0, front + 1.9), 0.03, ROPE)
	k.box(Vector3(0.9, 0.62, 0.7), Vector3(0, 4.72, front + 1.9), CLOTH, 0.2)
	for e: float in [-0.25, 0.25]:
		k.box(Vector3(0.05, 0.66, 0.74), Vector3(e, 4.72, front + 1.9), ROPE, 0.2)
	# caixas empilhadas e roda de carroca encostada
	cart_wheel(k, Vector3(5.0, 0.62, front + 0.2), 0.6)
	k.xf = Transform3D.IDENTITY
	for e: Array in [[-5.3, 0.0, 0.0], [-5.3, 0.52, 0.1], [-4.6, 0.0, -0.1], [-0.55, 0.0, 0.0], [0.05, 0.0, 0.15], [-0.25, 0.52, 0.05]]:
		_prop("r2_caixa_carga", Transform3D(at.basis * Basis(Vector3.UP, PI / 2 + e[2]) * Basis.from_scale(Vector3.ONE * 1.25), at * Vector3(e[0], e[1], front + 0.45)))
	v._solid(at, Vector3(1.8, 1.0, 0.7), Vector3(-4.95, 0.5, front + 0.45))
	v._solid(at, Vector3(1.5, 1.0, 0.7), Vector3(-0.25, 0.5, front + 0.45))
	for e: Array in [[0.8, 0.45], [1.25, 0.5], [1.0, 0.9]]:
		var p: Vector3 = at * Vector3(e[0], 0, front + e[1])
		sack(p, rnd.randf_range(1.0, 1.2), rnd.randf_range(-0.1, 0.1))
	for e: float in [-6.2, 6.2]:
		_prop("r2_barril", Transform3D(at.basis, at * Vector3(e, 0, front + 0.3)))
		v._solid_round(at * Vector3(e, 0, front + 0.3), 0.36, 0.85)
	coil_at(at * Vector3(-3.0, 0, front + 0.7))
	for x: float in [-5.1, 5.45]:
		wall_torch(at * Transform3D(Basis.IDENTITY, Vector3(x, 2.5, front + 0.07)))
	sign_board(at * Transform3D(Basis.IDENTITY, Vector3(0, 4.3, front + 0.07)), 2)
	_note("armazem", at.origin)


func chicken(p: Vector3, yaw: float, col: Color) -> void:
	var k := _kit(p.x, p.z)
	k.xf = Transform3D(Basis(Vector3.UP, yaw), p)
	ball(k, Vector3(0, 0.18, 0), 0.12, col, 0.95)
	ball(k, Vector3(0, 0.22, -0.11), 0.07, col.darkened(0.15))
	ball(k, Vector3(0, 0.32, 0.1), 0.055, col)
	k.box(Vector3(0.022, 0.022, 0.05), Vector3(0, 0.31, 0.165), Color(0.8, 0.56, 0.12, 1.0))
	k.box(Vector3(0.018, 0.045, 0.06), Vector3(0, 0.385, 0.1), Color(0.66, 0.1, 0.07, 1.0))
	for s: float in [-0.035, 0.035]:
		k.box(Vector3(0.012, 0.1, 0.012), Vector3(s, 0.05, 0.01), Color(0.8, 0.56, 0.12, 1.0))
	k.xf = Transform3D.IDENTITY


func bale(k: MeshKit, p: Vector3, yaw: float) -> void:
	k.box(Vector3(1.0, 0.55, 0.62), p + Vector3.UP * 0.27, Color(0.86, 0.69, 0.3, 0.6).darkened(rnd.randf_range(0.0, 0.15)), yaw)
	for e: float in [-0.25, 0.25]:
		k.box(Vector3(0.04, 0.57, 0.64), p + Basis(Vector3.UP, yaw) * Vector3(e, 0, 0) + Vector3.UP * 0.27, ROPE.darkened(0.2), yaw)


## Palha solta: fios finos.
func straw(k: MeshKit, p: Vector3, spread: float, count: int, lift := 0.0) -> void:
	for i in count:
		var q := p + Vector3(rnd.randf_range(-spread, spread), rnd.randf_range(0.01, 0.04 + lift), rnd.randf_range(-spread, spread))
		k.box(Vector3(0.015, 0.012, rnd.randf_range(0.16, 0.36)), q, STRAW.darkened(rnd.randf_range(-0.0, 0.3)), rnd.randf() * TAU, rnd.randf_range(-0.2, 0.2))


func _stable() -> void:
	var s := _shop("estabulo")
	var at: Transform3D = s[0]
	var k: MeshKit = s[1]
	k.xf = at
	k.box(Vector3(14.4, 0.02, 8.0), Vector3(0, 0.012, -0.2), Color(0.45, 0.34, 0.2, 0.1))  # chao de terra batida
	straw(k, Vector3(0, 0.02, 2.6), 2.2, 120)
	for i in 3:  # tres baias: manjedoura, feno e balde
		var x := -4.8 + i * 4.8
		k.box(Vector3(3.2, 0.34, 0.55), Vector3(x, 0.72, -3.65), WOOD)
		for e: float in [-1.4, 1.4]:
			k.box(Vector3(0.1, 0.6, 0.4), Vector3(x + e, 0.3, -3.65), WOOD.darkened(0.2))
		straw(k, Vector3(x, 0.92, -3.65), 0.16, 26, 0.14)
		for j in 5:
			straw(k, Vector3(x - 1.3 + j * 0.65, 0.92, -3.65), 0.2, 14, 0.12)
		straw(k, Vector3(x + rnd.randf_range(-0.6, 0.6), 0, -1.6), 1.2, 110)
		k.cone(0.14, 0.19, 0.3, Vector3(x + 1.5, 0, -2.6), WOOD.lightened(0.1), 10)
		k.cone(0.2, 0.2, 0.04, Vector3(x + 1.5, 0.2, -2.6), IRON, 10)
	# selas no travessao da frente e arreios no fundo
	for x: float in [-2.4, 2.6]:
		var p := Vector3(x, 1.47, 4.2)
		var seat := k.xf
		k.xf = seat * Transform3D(Basis(Vector3.BACK, PI / 2), p + Vector3(0.31, -0.06, 0))
		k.cone(0.2, 0.2, 0.62, Vector3.ZERO, LEATHER, 9)
		k.xf = seat
		ball(k, p + Vector3(-0.3, 0.14, 0), 0.11, LEATHER.darkened(0.15), 1.2)
		ball(k, p + Vector3(0.3, 0.17, 0), 0.14, LEATHER.darkened(0.15), 1.1)
		for e: float in [-1.0, 1.0]:
			k.box(Vector3(0.5, 0.32, 0.06), p + Vector3(0, -0.16, e * 0.27), LEATHER.lightened(0.08))
			rod(k, p + Vector3(0.1 * e, -0.3, 0.3), p + Vector3(0.1 * e, -0.66, 0.3), 0.02, LEATHER)
	for x: float in [-3.0, 1.8, 4.0]:
		disc(k, Vector3(x, 2.5, -4.0), 0.28, 0.06, LEATHER, 0.0)
		disc(k, Vector3(x, 2.5, -3.95), 0.19, 0.05, BEAM_DARK, 0.0)
	# fardos, cocho de agua, forcado e roda
	for e: Array in [[-6.7, 0.0, 4.65, 0.1], [-5.6, 0.0, 4.75, -0.15], [-6.2, 0.55, 4.7, 0.05], [-8.2, 0.0, -2.9, PI / 2], [-8.2, 0.0, -1.6, PI / 2 + 0.1], [-8.2, 0.55, -2.3, PI / 2]]:
		bale(k, Vector3(e[0], e[1], e[2]), e[3])
		straw(k, Vector3(e[0], e[1] + 0.55, e[2]), 0.3, 22, 0.03)
	v._solid(at, Vector3(2.2, 1.0, 0.8), Vector3(-6.15, 0.5, 4.7))
	v._solid(at, Vector3(0.8, 1.0, 2.6), Vector3(-8.2, 0.5, -2.25))
	k.box(Vector3(2.0, 0.42, 0.7), Vector3(5.6, 0.24, 4.8), STONE.darkened(0.15))
	k.box(Vector3(1.8, 0.03, 0.52), Vector3(5.6, 0.455, 4.8), Color(0.1, 0.18, 0.2, 1.0))
	v._solid(at, Vector3(2.0, 0.5, 0.7), Vector3(5.6, 0.25, 4.8))
	rod(k, Vector3(-4.5, 0, 4.75), Vector3(-4.75, 1.7, 4.3), 0.05, WOOD)
	for e: float in [-0.09, 0.0, 0.09]:
		rod(k, Vector3(-4.5 + e, 0.04, 4.75), Vector3(-4.46 + e * 1.6, -0.02, 5.05), 0.025, IRON)
	cart_wheel(k, Vector3(7.85, 0.62, 2.0), 0.6)
	straw(k, Vector3(-6.0, 0, 4.4), 1.0, 80)
	k.xf = Transform3D.IDENTITY
	lantern(at * Vector3(0.0, 4.2, 4.5))
	for i in 6:
		var p: Vector3 = at * Vector3(rnd.randf_range(-6.0, 5.0), 0, rnd.randf_range(2.4, 4.0))
		chicken(Vector3(p.x, maxf(v.ground(p.x, p.z), at.origin.y), p.z), rnd.randf() * TAU, [Color(0.78, 0.72, 0.6, 1.0), Color(0.45, 0.24, 0.1, 1.0), Color(0.12, 0.1, 0.09, 1.0)][i % 3])
	_note("estabulo", at.origin)


# ------------------------------------------------------------------ o alto da vila

const BRONZE := Color(0.45, 0.31, 0.13, 1.0)
const CRIMSON := Color(0.42, 0.07, 0.07, 1.0)
const OCHRE_CLOTH := Color(0.66, 0.45, 0.12, 1.0)
const GREY := Color(0.55, 0.52, 0.47, 0.5)
## O caminho da escadaria: [x, d], como nas ruas do Abrigo.
const STAIR := [[2.0, 42.0], [4.0, 51.0], [14.0, 57.0], [18.0, 62.0], [9.0, 71.0], [6.5, 80.0], [7.5, 88.0]]


## Estandarte pendurado numa vara, com o brasao da ponte (sem letras).
func banner(t: Transform3D, high: float, col: Color) -> void:
	var k := _kit(t.origin.x, t.origin.z)
	k.xf = t
	k.box(Vector3(1.05, 0.07, 0.07), Vector3(0, 0, 0.1), IRON)
	k.box(Vector3(0.86, high, 0.04), Vector3(0, -high / 2.0, 0.1), col)
	for s: float in [-1.0, 1.0]:  # as duas pontas
		k.tri(Vector3(s * 0.43, -high, 0.12), Vector3(0, -high, 0.12), Vector3(s * 0.34, -high - 0.45, 0.12), Vector3.BACK, col)
		k.tri(Vector3(s * 0.43, -high, 0.08), Vector3(0, -high, 0.08), Vector3(s * 0.34, -high - 0.45, 0.08), Vector3.FORWARD, col)
	_crest(k, Vector3(0, -high * 0.42, 0.135), 0.62, OCHRE_CLOTH if col != OCHRE_CLOTH else CRIMSON)
	k.xf = Transform3D.IDENTITY


## O brasao: uma ponte de tres arcos e uma torre.
func _crest(k: MeshKit, p: Vector3, size: float, col: Color) -> void:
	k.box(Vector3(size, size * 0.14, 0.02), p, col)
	for i in 4:
		k.box(Vector3(size * 0.09, size * 0.24, 0.02), p + Vector3((i - 1.5) * size * 0.303, -size * 0.18, 0), col)
	k.box(Vector3(size * 0.22, size * 0.46, 0.02), p + Vector3(0, size * 0.3, 0), col)
	for i in 3:
		k.box(Vector3(size * 0.07, size * 0.09, 0.02), p + Vector3((i - 1) * size * 0.09, size * 0.57, 0), col)


## Escudo redondo de madeira, pendurado (a frente e +z).
func shield(k: MeshKit, p: Vector3, r: float, col: Color) -> void:
	disc(k, p, r, 0.07, col, 0.0)
	disc(k, p + Vector3(0, 0, 0.04), r * 0.3, 0.05, STEEL, 0.0)
	for i in 10:
		var a := TAU * i / 10.0
		var b := TAU * (i + 1) / 10.0
		rod(k, p + Vector3(cos(a) * r, sin(a) * r, 0.04), p + Vector3(cos(b) * r, sin(b) * r, 0.04), 0.06, IRON)


## Braseiro de ferro em tripe, aceso.
func brazier(p: Vector3) -> void:
	var k := _kit(p.x, p.z)
	for i in 3:
		var a := TAU * i / 3.0
		rod(k, p + Vector3(cos(a), 0, sin(a)) * 0.34, p + Vector3(cos(a) * 0.14, 0.92, sin(a) * 0.14), 0.05, IRON)
	k.cone(0.16, 0.34, 0.24, p + Vector3.UP * 0.9, IRON, 10)
	v.lamps.append([p + Vector3.UP * 1.3, 1.0])
	var hot := _fire(p)
	for i in 7:
		var a := i * 2.4
		ball(hot, p + Vector3(cos(a) * 0.16, 1.14, sin(a) * 0.16), 0.08, Color.WHITE, 0.6, 5)
		hot.cone(0.08, 0.0, rnd.randf_range(0.2, 0.5), p + Vector3(cos(a) * 0.11, 1.14, sin(a) * 0.11), Color.WHITE, 5)
	v._solid_round(p, 0.3, 1.1)
	_note("braseiro", p)


## Cavalete com espadas e lancas, na origem da malha.
func rack(k: MeshKit, r: Vector3) -> void:
	for e: float in [-1.0, 1.0]:
		k.box(Vector3(0.1, 1.15, 0.45), r + Vector3(e * 0.85, 0.57, 0), WOOD)
	for y: float in [0.3, 0.95]:
		k.box(Vector3(1.8, 0.08, 0.08), r + Vector3(0, y, 0.18), WOOD.darkened(0.2))
	for i in 6:
		var q := r + Vector3(-0.66 + i * 0.26, 0, 0.26)
		k.box(Vector3(0.06, 0.78, 0.015), q + Vector3(0, 0.55, 0), STEEL)
		k.box(Vector3(0.2, 0.035, 0.035), q + Vector3(0, 0.96, 0), IRON)
		k.box(Vector3(0.035, 0.18, 0.035), q + Vector3(0, 1.07, 0), LEATHER)
		k.box(Vector3(0.06, 0.06, 0.06), q + Vector3(0, 1.19, 0), IRON)
	for i in 3:
		var q := r + Vector3(1.05 + i * 0.12, 0, -0.2)
		rod(k, q, q + Vector3(0.05, 2.0, -0.2), 0.045, WOOD)
		k.cone(0.06, 0.0, 0.26, q + Vector3(0.05, 1.98, -0.2), STEEL, 5)


## Boneco de treino: poste, bracos, corpo de palha e um elmo velho.
func dummy(p: Vector3, yaw: float, into: MeshKit = null) -> void:
	var k := into if into else _kit(p.x, p.z)
	k.xf = Transform3D(Basis(Vector3.UP, yaw), p)
	k.box(Vector3(0.9, 0.12, 0.14), Vector3(0, 0.06, 0), WOOD.darkened(0.3))
	k.box(Vector3(0.14, 0.12, 0.9), Vector3(0, 0.06, 0), WOOD.darkened(0.3))
	k.box(Vector3(0.13, 1.7, 0.13), Vector3(0, 0.85, 0), WOOD)
	k.box(Vector3(1.1, 0.09, 0.09), Vector3(0, 1.38, 0), WOOD)
	var hay := Color(0.86, 0.69, 0.3, 0.6)
	k.cone(0.24, 0.3, 0.45, Vector3(0, 0.82, 0), hay.darkened(0.1), 9)
	k.cone(0.3, 0.19, 0.3, Vector3(0, 1.27, 0), hay, 9)
	for y: float in [0.92, 1.22]:
		k.cone(0.31, 0.31, 0.05, Vector3(0, y, 0), ROPE.darkened(0.2), 9)
	ball(k, Vector3(0, 1.74, 0), 0.16, CLOTH, 1.1)
	k.cone(0.19, 0.17, 0.09, Vector3(0, 1.8, 0), IRON, 10)
	k.cone(0.17, 0.04, 0.14, Vector3(0, 1.89, 0), STEEL.darkened(0.4), 10)
	shield(k, Vector3(-0.56, 1.26, 0.1), 0.24, CRIMSON.darkened(0.2))
	for i in 3:  # golpes e uma flecha cravada
		k.box(Vector3(0.3, 0.025, 0.02), Vector3(rnd.randf_range(-0.08, 0.08), rnd.randf_range(1.0, 1.4), 0.29), BEAM_DARK, 0.0, rnd.randf_range(-0.8, 0.8))
	rod(k, Vector3(0.08, 1.12, 0.24), Vector3(0.2, 1.2, 0.85), 0.022, WOOD)
	straw(k, Vector3(0, 0, 0), 0.6, 26)
	k.xf = Transform3D.IDENTITY
	v._solid_round(p, 0.32, 1.8)
	_note("boneco", p)


## Oratorio de beira de caminho: nicho de pedra, cruz e uma vela.
func shrine(p: Vector3, yaw: float) -> void:
	var k := _kit(p.x, p.z)
	var t := Transform3D(Basis(Vector3.UP, yaw), p)
	k.xf = t
	k.box(Vector3(1.1, 0.25, 0.8), Vector3(0, 0.05, 0), GREY.darkened(0.15))
	k.box(Vector3(0.7, 0.9, 0.5), Vector3(0, 0.55, 0), GREY)
	k.box(Vector3(0.84, 0.12, 0.64), Vector3(0, 1.04, 0), GREY.lightened(0.1))
	for s: float in [-0.3, 0.3]:
		k.box(Vector3(0.14, 0.72, 0.5), Vector3(s, 1.46, 0), GREY)
	k.box(Vector3(0.5, 0.72, 0.1), Vector3(0, 1.46, -0.2), BEAM_DARK)
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.56, 0.1, 0.66), Vector3(s * 0.21, 1.98, 0), Color(0.5, 0.28, 0.2, 0.8), 0.0, -s * 0.6)
	k.box(Vector3(0.08, 0.42, 0.08), Vector3(0, 2.38, 0), GREY.lightened(0.1))
	k.box(Vector3(0.28, 0.08, 0.08), Vector3(0, 2.46, 0), GREY.lightened(0.1))
	k.cone(0.045, 0.045, 0.16, Vector3(0, 1.1, 0.05), Color(0.85, 0.8, 0.66, 1.0), 6)
	k.xf = Transform3D.IDENTITY
	_fire(p).cone(0.035, 0.0, 0.1, t * Vector3(0, 1.26, 0.05), Color.WHITE, 5)
	for i in 6:
		tuft(t * Vector3(rnd.randf_range(-0.7, 0.7), 0, rnd.randf_range(0.2, 0.6)), rnd.randf_range(0.7, 1.2))
	v._solid(t, Vector3(0.9, 1.9, 0.7), Vector3(0, 0.95, 0))
	_note("oratorio", p)


## Poco com telhadinho, corda e balde.
func well(p: Vector3, yaw: float) -> void:
	var k := _kit(p.x, p.z)
	var t := Transform3D(Basis(Vector3.UP, yaw), p)
	k.xf = t
	for i in 10:
		var a := TAU * i / 10.0
		k.box(Vector3(0.55, 0.8, 0.26), Vector3(cos(a) * 0.75, 0.4, sin(a) * 0.75), GREY.darkened(0.08 * (i % 2)), PI / 2 - a)
		k.box(Vector3(0.58, 0.1, 0.34), Vector3(cos(a) * 0.76, 0.84, sin(a) * 0.76), GREY.lightened(0.12), PI / 2 - a)
	k.cone(0.66, 0.66, 0.04, Vector3(0, 0.5, 0), Color(0.06, 0.12, 0.14, 1.0), 12)
	for s: float in [-0.95, 0.95]:
		k.box(Vector3(0.14, 2.2, 0.14), Vector3(s, 1.1, 0), WOOD.darkened(0.2))
	k.box(Vector3(2.0, 0.14, 0.14), Vector3(0, 1.85, 0), WOOD)
	for s: float in [-1.0, 1.0]:
		var keep := k.xf
		k.xf = keep * Transform3D(Basis(Vector3.RIGHT, s * 0.6), Vector3(0, 2.3, s * 0.32))
		k.box(Vector3(2.4, 0.08, 0.85), Vector3.ZERO, Color(0.5, 0.28, 0.2, 0.8))
		k.xf = keep
	rod(k, Vector3(0.1, 1.8, 0), Vector3(0.1, 1.2, 0), 0.025, ROPE)
	k.cone(0.13, 0.17, 0.26, Vector3(0.1, 0.94, 0), WOOD.lightened(0.15), 9)
	k.xf = Transform3D.IDENTITY
	v._solid_round(p, 0.95, 0.95)
	v.spots.append(["poco", Transform3D(Basis(Vector3.UP, yaw), p)])
	_note("poco", p)


func _stair_way() -> void:
	var pts: Array[Vector2] = []
	for e: Array in STAIR:
		pts.append(Vector2(e[0], -e[1]))
	var gone := 0.0
	var last := [null, null]
	var step := 0
	for i in pts.size() - 1:
		var a := pts[i]
		var b := pts[i + 1]
		var along := (b - a).normalized()
		var side := Vector2(-along.y, along.x)
		while gone < a.distance_to(b):
			var q := a + along * gone
			var mid := v.ground(q.x, q.y)
			for s in 2:
				var o := q + side * (2.85 if s == 0 else -2.85)
				var p := _on_ground(o.x, o.y)
				if absf(p.y - mid) > 1.3 or blocked(p, 0.3):
					last[s] = null
					continue
				if step % 5 == 2 and s == (step / 5) % 2:
					lamp(p, atan2(q.x - o.x, q.y - o.y))
					last[s] = null
					continue
				var k := _kit(p.x, p.z)
				k.box(Vector3(0.26, 1.0, 0.26), p + Vector3.UP * 0.4, GREY.darkened(0.1), atan2(along.x, along.y))
				k.cone(0.2, 0.0, 0.22, p + Vector3.UP * 0.9, GREY, 4)
				v._solid(Transform3D.IDENTITY, Vector3(0.26, 1.1, 0.26), p + Vector3.UP * 0.45)
				if last[s] != null and (last[s] as Vector3).distance_to(p) < 3.6:
					line((last[s] as Vector3) + Vector3.UP * 0.82, p + Vector3.UP * 0.82, 0.14)
				last[s] = p
				_note("marco", p)
				for n in 4:  # mato e pedras no pe
					var r := o + Vector2(rnd.randf_range(-0.6, 0.6), rnd.randf_range(-0.6, 0.6)) - (q - o).normalized() * 0.5
					tuft(_on_ground(r.x, r.y), rnd.randf_range(0.6, 1.3))
				if rnd.randf() < 0.35:
					var r := o - (q - o).normalized() * 0.8
					stone_bit(_on_ground(r.x, r.y), rnd.randf_range(0.15, 0.32))
			step += 1
			gone += 2.8
		gone -= a.distance_to(b)
	# oratorios no caminho, onde couber ao lado
	for e: Array in [[1, 0.35], [2, 0.6], [4, 0.45], [5, 0.3]]:
		var a := pts[e[0]]
		var b := pts[e[0] + 1]
		var q := a.lerp(b, e[1])
		var along := (b - a).normalized()
		for s: float in [1.0, -1.0]:
			var o := q + Vector2(-along.y, along.x) * s * 3.9
			var p := _on_ground(o.x, o.y)
			if absf(p.y - v.ground(q.x, q.y)) < 1.5 and not blocked(p, 0.6):
				shrine(p, atan2(q.x - o.x, q.y - o.y))
				break
	# o arco do comeco da subida, com os estandartes
	var a := pts[0]
	var b := pts[1]
	var along := (b - a).normalized()
	var side := Vector2(-along.y, along.x)
	var q := a.lerp(b, 0.45)
	var y := v.ground(q.x, q.y)
	var turn := Transform3D(Basis(Vector3.UP, atan2(-along.x, -along.y)), Vector3(q.x, y, q.y))
	var k := _kit(q.x, q.y)
	k.xf = turn
	for s: float in [-3.25, 3.25]:
		k.box(Vector3(0.9, 5.4, 0.9), Vector3(s, 2.2, 0), GREY)
		k.box(Vector3(1.15, 0.3, 1.15), Vector3(s, 4.3, 0), GREY.lightened(0.12))
		v._solid(turn, Vector3(0.9, 5.4, 0.9), Vector3(s, 2.2, 0))
	for i in 17:
		var t := PI * i / 16.0
		k.box(Vector3(0.72, 0.62, 0.86), Vector3(-cos(t) * 3.25, 4.55 + sin(t) * 1.35, 0), GREY.darkened(0.1 * (i % 2)), 0.0, atan2(cos(t) * 1.35, sin(t) * 3.25))
	k.box(Vector3(0.2, 0.9, 0.2), Vector3(0, 6.6, 0), GREY.lightened(0.1))
	k.box(Vector3(0.6, 0.18, 0.18), Vector3(0, 6.75, 0), GREY.lightened(0.1))
	k.xf = Transform3D.IDENTITY
	for s: float in [-3.25, 3.25]:
		banner(turn * Transform3D(Basis.IDENTITY, Vector3(s, 3.9, 0.45)), 2.0, CRIMSON)
		wall_torch(turn * Transform3D(Basis(Vector3.UP, -PI / 2 if s > 0.0 else PI / 2), Vector3(s - signf(s) * 0.47, 2.2, 0)))
	ivy(turn * Vector3(-3.3, 4.9, 0.55), turn.basis.z, 1.2, 2.2)


## Piso de lajes: fileiras de pedras com tamanhos e tons variados.
func paving(k: MeshKit, w: float, l: float, p: Vector3) -> void:
	var rows := maxi(2, roundi(l / 0.65))
	for j in rows:
		var x := -w / 2.0
		while x < w / 2.0 - 0.05:
			var long := minf(rnd.randf_range(0.6, 1.2), w / 2.0 - x)
			k.box(Vector3(long - 0.05, 0.08, l / rows - 0.05), p + Vector3(x + long / 2.0, rnd.randf_range(-0.008, 0.008), (j + 0.5) * l / rows - l / 2.0), STONE.darkened(rnd.randf_range(0.02, 0.22)))
			x += long


func _townhall() -> void:
	var s := _shop("prefeitura")
	var at: Transform3D = s[0]
	var k: MeshKit = s[1]
	var front := 5.5
	for x: float in [-6.0, -3.0, 3.0, 6.0]:
		banner(at * Transform3D(Basis.IDENTITY, Vector3(x, 10.3, front + 0.22)), 2.9 if absf(x) > 4.0 else 2.4, CRIMSON if absf(x) > 4.0 else OCHRE_CLOTH)
	k.xf = at
	paving(k, 20.4, 3.9, Vector3(0, 0.02, front - 1.7))
	# brasao grande entre as janelas do meio
	k.box(Vector3(1.5, 1.7, 0.14), Vector3(0, 8.0, front + 0.08), WARM)
	k.tri(Vector3(-0.75, 7.15, front + 0.15), Vector3(0.75, 7.15, front + 0.15), Vector3(0, 6.55, front + 0.15), Vector3.BACK, WARM)
	k.box(Vector3(1.24, 1.44, 0.04), Vector3(0, 8.02, front + 0.17), CRIMSON)
	_crest(k, Vector3(0, 7.85, front + 0.2), 1.0, OCHRE_CLOTH)
	# quadro de avisos, balanca de pesar e bancos, debaixo da arcada
	var back := 2.12
	k.box(Vector3(1.7, 1.2, 0.1), Vector3(3.2, 1.75, back + 0.06), WOOD)
	for i in 6:
		k.box(Vector3(0.38, 0.46, 0.02), Vector3(2.62 + (i % 3) * 0.55 + rnd.randf_range(-0.06, 0.06), 2.0 - (i / 3) * 0.54, back + 0.13), Color(0.78, 0.68, 0.46, 0.6).darkened(rnd.randf_range(0.0, 0.2)), 0.0, rnd.randf_range(-0.12, 0.12))
	var scale_at := Vector3(-3.4, 0, 3.0)
	k.box(Vector3(0.14, 2.0, 0.14), scale_at + Vector3.UP * 1.0, IRON)
	rod(k, scale_at + Vector3(-0.75, 1.95, 0), scale_at + Vector3(0.75, 2.05, 0), 0.07, IRON)
	for e: float in [-0.75, 0.75]:
		var y := 1.95 if e < 0.0 else 2.05
		for f: float in [-0.25, 0.25]:
			rod(k, scale_at + Vector3(e, y, 0), scale_at + Vector3(e + f, y - 0.8, 0), 0.015, IRON)
		k.cone(0.2, 0.32, 0.08, scale_at + Vector3(e, y - 0.88, 0), BRONZE, 10)
	v._solid(at, Vector3(1.9, 2.0, 0.6), scale_at + Vector3.UP)
	# cepo de castigo, do lado da torre de ca
	var st := Vector3(-11.6, 0, 3.4)
	k.box(Vector3(2.0, 0.3, 1.2), st + Vector3.UP * 0.05, WOOD.darkened(0.3))
	for e: float in [-0.75, 0.75]:
		k.box(Vector3(0.18, 1.4, 0.18), st + Vector3(e, 0.8, 0), WOOD.darkened(0.15))
	for y: float in [1.06, 1.36]:
		k.box(Vector3(1.6, 0.28, 0.1), st + Vector3(0, y, 0), WOOD)
	for e: float in [-0.42, 0.0, 0.42]:
		disc(k, st + Vector3(e, 1.21, 0.055), 0.14 if e == 0.0 else 0.08, 0.012, BEAM_DARK, 0.0)
	v._solid(at, Vector3(1.8, 1.5, 0.6), st + Vector3.UP * 0.75)
	k.xf = Transform3D.IDENTITY
	for x: float in [-7.0, -2.3, 2.3, 7.0]:
		lantern(at * Vector3(x, 4.3, 4.1))
	for x: float in [1.9, -1.9]:
		wall_torch(at * Transform3D(Basis.IDENTITY, Vector3(x, 2.4, back + 0.07)))
	for x: float in [5.6, 7.8]:
		var p: Vector3 = at * Vector3(x, 0, back + 0.7)
		bench(Vector3(p.x, floor_y(p.x, p.z), p.z), 0.0)
	for x: float in [-7.9, -7.15]:
		_prop("r2_barril", Transform3D(at.basis, at * Vector3(x, 0, back + 0.6)))
	v._solid(at, Vector3(1.5, 0.85, 0.7), Vector3(-7.5, 0.42, back + 0.6))
	sign_board(at * Transform3D(Basis.IDENTITY, Vector3(-9.6, 3.6, front + 0.07)), 2)
	_note("prefeitura", at.origin)


func _manor() -> void:
	var s := _shop("sobrado")
	var at: Transform3D = s[0]
	var k: MeshKit = s[1]
	var front := 4.5
	for x: float in [-2.8, -0.9, 1.0, 2.9, 4.2]:
		flower_box(k, at * Vector3(x + 0.3, 6.6, front + 1.92), [Color(0.72, 0.16, 0.12, 1.0), Color(0.86, 0.62, 0.14, 1.0)][absi(int(x)) % 2])
	k.xf = at
	# o calcamento deu lugar a escada da alfaiataria; continua gastando os mesmos sorteios,
	# senao toda a decoracao que vem depois muda de lugar
	paving(MeshKit.new(), 2.4, 1.8, Vector3.ZERO)
	banner(at * Transform3D(Basis.IDENTITY, Vector3(-5.0, 5.3, front + 0.14)), 2.0, OCHRE_CLOTH)
	for x: float in [-1.45, 1.45]:
		wall_torch(at * Transform3D(Basis.IDENTITY, Vector3(x, 2.2, front + 0.07)))
	ivy(at * Vector3(-8.6, 6.0, 4.42), at.basis.z, 3.4, 3.6)
	ivy(at * Vector3(4.9, 4.4, front + 0.1), at.basis.z, 1.2, 4.0)
	for x: float in [-1.6, 1.7, -4.7]:
		var p: Vector3 = at * Vector3(x, 0, front + 0.55)
		pot(Vector3(p.x, v.ground(p.x, p.z), p.z), rnd.randf_range(1.0, 1.3), Color(0.7, 0.14, 0.2, 1.0))
	var w: Vector3 = at * Vector3(7.4, 0, 3.2)
	w.y = v.ground(w.x, w.z)
	well(w, -0.3)
	var p: Vector3 = at * Vector3(-7.6, 0, 5.4)
	woodpile(Vector3(p.x, v.ground(p.x, p.z), p.z), -0.3)
	_note("sobrado", at.origin)


func _training_yard() -> void:
	var at: Transform3D = v.built["arena"]
	var c := at.origin
	var on := func(a: float, r: float) -> Vector3:
		var p := c + Vector3(sin(a) * r, 0, cos(a) * r)
		return Vector3(p.x, v.ground(p.x, p.z), p.z)
	var yard := Node3D.new()  # os bonecos ficam a parte: no torneio dao lugar aos bancos
	yard.name = "BonecosArena"
	var yk := MeshKit.new()
	yk.mat = MapMaterials.village(MapMaterials.build())
	var before := v.solids.get_child_count()
	for e: Array in [[0.2, 8.0], [0.75, 9.5], [-0.45, 8.6], [-1.1, 10.0]]:
		var p: Vector3 = on.call(e[0], e[1])
		dummy(p, atan2(c.x - p.x, c.z - p.z) + rnd.randf_range(-0.3, 0.3), yk)
	var posts := StaticBody3D.new()
	posts.collision_layer = 1
	posts.collision_mask = 0
	yard.add_child(posts)
	for cs: Node in v.solids.get_children().slice(before):
		var at_ := (cs as Node3D).transform
		v.solids.remove_child(cs)
		posts.add_child(cs)
		(cs as Node3D).transform = at_
	var ymi := MeshInstance3D.new()
	ymi.mesh = yk.mesh()
	ymi.visibility_range_end = 90.0
	yard.add_child(ymi)
	v.add_child(yard)
	v.set_meta("bonecos_arena", yard)
	for a: float in [0.05, -1.6, -0.8]:  # cavaletes de armas junto ao muro
		var p: Vector3 = on.call(a, 12.6)
		var k := _kit(p.x, p.z)
		k.xf = Transform3D(Basis(Vector3.UP, a + PI), p)
		rack(k, Vector3.ZERO)
		k.xf = Transform3D.IDENTITY
		v._solid(Transform3D(Basis(Vector3.UP, a + PI), p), Vector3(2.2, 1.2, 0.6), Vector3(0.1, 0.6, 0.1))
		_note("armas", p)
	for a: float in [1.2, -0.2, -1.95, 2.3]:
		brazier(on.call(a, 12.0))
	# escudos e estandartes na face de dentro do muro
	for i in 9:
		var a := -2.0 + i * 0.36
		var p: Vector3 = c + Vector3(sin(a), 0, cos(a)) * 13.45
		var t := Transform3D(Basis(Vector3.UP, a + PI), p)
		if i % 2 == 0:
			banner(t * Transform3D(Basis.IDENTITY, Vector3(0, 1.45, -0.02)), 0.95, CRIMSON)
		else:
			var k := _kit(p.x, p.z)
			k.xf = t
			shield(k, Vector3(0, 0.9, 0.06), 0.42, [CRIMSON, OCHRE_CLOTH, BEAM_DARK][(i / 2) % 3])
			rod(k, Vector3(-0.5, 0.35, 0.03), Vector3(0.5, 1.45, 0.03), 0.05, STEEL)
			rod(k, Vector3(0.5, 0.35, 0.03), Vector3(-0.5, 1.45, 0.03), 0.05, STEEL)
			k.xf = Transform3D.IDENTITY
	# estandartes nos pilares da entrada, do lado de fora
	for s: float in [-0.27, 0.27]:
		var a := 1.75 + s
		var p: Vector3 = c + Vector3(sin(a), 0, cos(a)) * 14.7
		banner(Transform3D(Basis(Vector3.UP, a), p + Vector3.UP * 4.6), 2.2, CRIMSON)
		wall_torch(Transform3D(Basis(Vector3.UP, a), p + Vector3(0, 2.0, 0)))
	# fardos, barris e flechas perdidas no chao
	for e: Array in [[-2.25, 11.8], [-2.33, 10.6], [0.95, 12.4]]:
		var p: Vector3 = on.call(e[0], e[1])
		var k := _kit(p.x, p.z)
		bale(k, p, e[0] + 0.3)
		straw(k, p + Vector3.UP * 0.55, 0.3, 20, 0.03)
		v._solid(Transform3D.IDENTITY, Vector3(1.0, 0.6, 0.7), p + Vector3.UP * 0.3, e[0] + 0.3)
	for i in 14:
		var p: Vector3 = on.call(PI + rnd.randf_range(-0.7, 0.7), rnd.randf_range(6.6, 9.4))
		var k := _kit(p.x, p.z)
		var lean := Vector3(rnd.randf_range(-0.2, 0.2), rnd.randf_range(0.35, 0.6), rnd.randf_range(0.15, 0.4))
		rod(k, p, p + lean, 0.022, WOOD)
		k.box(Vector3(0.09, 0.1, 0.012), p + lean, CRIMSON if i % 2 == 0 else FLOUR, atan2(lean.x, lean.z))
	for i in 420:  # areia pisada, pedrisco
		var p: Vector3 = on.call(rnd.randf() * TAU, sqrt(rnd.randf()) * 12.5)
		var k := _kit(p.x, p.z)
		k.box(Vector3(0.09, 0.035, 0.11) * rnd.randf_range(0.5, 1.4), p + Vector3.UP * 0.012, STONE.darkened(rnd.randf_range(0.2, 0.5)), rnd.randf() * TAU)
	_note("arena", c)


func _keep() -> void:
	var at: Transform3D = v.built["torreao"]
	banner(at * Transform3D(Basis(Vector3.UP, 0.42), Vector3(sin(0.42), 0, cos(0.42)) * 5.08 + Vector3.UP * 15.6), 3.6, CRIMSON)
	banner(at * Transform3D(Basis(Vector3.UP, -0.42), Vector3(sin(-0.42), 0, cos(-0.42)) * 5.08 + Vector3.UP * 15.6), 3.6, CRIMSON)
	wall_torch(at * Transform3D(Basis.IDENTITY, Vector3(1.15, 1.9, 4.95)))
	for a: float in [-1.35, 2.2]:
		ivy(at * (Vector3(sin(a), 0, cos(a)) * 5.05 + Vector3.UP * 8.0), at.basis * Vector3(sin(a), 0, cos(a)), 2.4, 9.0)
	for a: float in [0.9, 1.35, 1.8]:
		var p: Vector3 = at * (Vector3(sin(a), 0, cos(a)) * 5.7)
		p.y = v.ground(p.x, p.z)
		if absf(p.y - at.origin.y) < 2.0:
			_prop("r2_barril" if a < 1.5 else "r2_caixa_carga", Transform3D(at.basis * Basis(Vector3.UP, a), p))
			v._solid_round(p, 0.36, 0.85)
	_note("torreao", at.origin)


func _abbey() -> void:
	var at: Transform3D = v.built["abadia"]
	var front := 8.5
	for x: float in [-1.62, 1.62]:
		wall_torch(at * Transform3D(Basis.IDENTITY, Vector3(x, 2.4, front + 0.62)))
	for x: float in [-5.06, 5.06]:
		banner(at * Transform3D(Basis.IDENTITY, Vector3(x, 8.2, front + 0.14)), 3.0, OCHRE_CLOTH)
	ivy(at * Vector3(-9.8, 8.0, front + 0.08), at.basis.z, 2.6, 7.0)
	ivy(at * Vector3(8.6, 5.0, front + 0.08), at.basis.z, 2.0, 4.0)
	# adro dos fundos: cemiterio pequeno e velas
	var side := at * Transform3D(Basis(Vector3.UP, PI / 2), Vector3(12.5, 0, 0))
	for x: float in [-1.7, 1.7]:
		wall_torch(side * Transform3D(Basis.IDENTITY, Vector3(x, 2.3, 0.07)))
	for i in 10:
		var p: Vector3 = at * Vector3(14.2 + (i % 2) * 1.6, 0, -6.0 + (i / 2) * 1.5 + rnd.randf_range(-0.2, 0.2))
		p.y = v.ground(p.x, p.z)
		if absf(p.y - at.origin.y) < 2.2 and not blocked(p, 0.1):
			grave(p, PI / 2 + rnd.randf_range(-0.15, 0.15), i)
	for i in 30:
		var p: Vector3 = at * Vector3(rnd.randf_range(13.0, 17.5), 0, rnd.randf_range(-7.0, 3.0))
		p.y = v.ground(p.x, p.z)
		if not blocked(p, 0.1):
			tuft(p, rnd.randf_range(0.7, 1.5))
	_note("abadia", at.origin)


## Lapide antiga: tres formas, todas tortas.
func grave(p: Vector3, yaw: float, kind: int) -> void:
	var k := _kit(p.x, p.z)
	k.xf = Transform3D(Basis(Vector3.UP, yaw) * Basis(Vector3.BACK, rnd.randf_range(-0.12, 0.12)), p)
	var col := GREY.darkened(rnd.randf_range(0.05, 0.3))
	match kind % 3:
		0:  # cruz
			k.box(Vector3(0.16, 1.1, 0.14), Vector3(0, 0.5, 0), col)
			k.box(Vector3(0.6, 0.15, 0.14), Vector3(0, 0.78, 0), col)
		1:  # arredondada
			k.box(Vector3(0.6, 0.62, 0.14), Vector3(0, 0.3, 0), col)
			disc(k, Vector3(0, 0.61, 0), 0.3, 0.14, col, 0.0)
		_:  # laje inclinada
			k.box(Vector3(0.7, 0.16, 1.2), Vector3(0, 0.1, 0), col)
			k.box(Vector3(0.5, 0.5, 0.14), Vector3(0, 0.3, -0.6), col)
	for i in 3:  # monte de terra
		ball(k, Vector3(0, 0.0, 0.35 + i * 0.3), 0.27, Color(0.3, 0.22, 0.13, 0.1), 0.45, 8)
	k.xf = Transform3D.IDENTITY
	_note("lapide", p)


func _cloister() -> void:
	var at: Transform3D = v.built["claustro"]
	var mid := at * Vector3(2.5, 0, -0.4)
	well(Vector3(mid.x, v.ground(mid.x, mid.z), mid.z), 0.0)
	const BLOOMS := [Color(0.82, 0.8, 0.74, 1.0), Color(0.7, 0.14, 0.16, 1.0), Color(0.86, 0.62, 0.14, 1.0), Color(0.45, 0.2, 0.5, 1.0)]
	var n := 0
	for sx: float in [-1.0, 1.0]:
		for sz: float in [-1.0, 1.0]:
			var bed := Vector3(2.5 + sx * 4.4, 0.28, -0.4 + sz * 3.2)
			for i in 6:  # ervas nas beiradas e uma fileira de flores no meio
				for j in 3:
					var p: Vector3 = at * (bed + Vector3(-2.5 + i * 1.0 + rnd.randf_range(-0.2, 0.2), 0, -1.35 + j * 1.35 + rnd.randf_range(-0.2, 0.2)))
					bush(p + Vector3.UP * 0.2, rnd.randf_range(0.42, 0.6), 34, BLOOMS[n] if j == 1 else Color(0, 0, 0, 0))
					if j == 1:  # corolas por cima
						var k := _kit(p.x, p.z)
						for f in 5:
							ball(k, p + Vector3(rnd.randf_range(-0.3, 0.3), rnd.randf_range(0.55, 0.72), rnd.randf_range(-0.3, 0.3)), 0.075, BLOOMS[n], 0.7, 5)
			var corner: Vector3 = at * (bed + Vector3(sx * 2.4, 0, sz * 1.4))
			var k := _kit(corner.x, corner.z)
			k.box(Vector3(0.16, 0.7, 0.16), corner + Vector3.UP * 0.35, WOOD.darkened(0.2))
			for s in 4:  # cipreste podado
				k.cone(0.55 - s * 0.1, 0.12, 0.85, corner + Vector3.UP * (0.55 + s * 0.52), Color(0.13, 0.24, 0.13, 1.0), 9)
			n += 1
	for e: Array in [[Vector3(2.5, 0, -5.6), 0.0], [Vector3(2.5, 0, 4.8), PI], [Vector3(-5.6, 0, -0.4), PI / 2], [Vector3(10.6, 0, -0.4), -PI / 2]]:
		var p: Vector3 = at * (e[0] as Vector3)
		bench(Vector3(p.x, v.ground(p.x, p.z), p.z), e[1])
	for x: float in [-7.0, 0.0, 7.0]:  # lanternas na ala da frente e do fundo
		lantern(at * Vector3(x, 4.1, 9.0))
		lantern(at * Vector3(x, 4.1, -8.6))
	for x: float in [-9.0, -4.5, 4.5, 9.0]:
		banner(at * Transform3D(Basis.IDENTITY, Vector3(x, 5.55, 12.08)), 1.5, CRIMSON if absf(x) > 6.0 else OCHRE_CLOTH)
	for x: float in [-13.0, 11.0]:
		ivy(at * Vector3(x, 3.2, 12.05), at.basis.z, 2.4, 6.0)
	_note("claustro", at.origin)
