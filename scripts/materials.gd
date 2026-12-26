class_name Materials
extends RefCounted
## Materiais raros para aprimorar armas e armaduras. Guardados como as armas:
## valem em todos os mapas; numa partida nova voltam ao zero.

const PEARL := "perola_deusa_aguas"
const MASK := "mascara_serpente"
const ITEMS := {
	PEARL: {"name": "Pérola da Deusa das Águas", "kind": "Materiais", "max": 9, "about": "Encontrada no jarro da Deusa das Águas. Serve para aprimorar armas e armaduras."},
	MASK: {"name": "Máscara da Serpente", "kind": "Troféu", "max": 1, "about": "A meia-máscara do capitão dos assassinos. A vila não esquece a noite em que ela caiu."},
}
static var have := {}  # material -> quantidade
static var found := {}  # achados unicos ja recolhidos, mesmo que o material seja gasto

static var _pearl_mat: StandardMaterial3D


static func reset() -> void:
	have = {}
	found = {}


static func count(id: String) -> int:
	return int(have.get(id, 0))


static func room(id: String) -> bool:
	return count(id) < int(ITEMS[id]["max"])


## Nacar: marfim, com azul e rosa so no reflexo.
static func model(id: String) -> Node3D:
	if id == MASK:
		return _mask()
	if _pearl_mat == null:
		var m := StandardMaterial3D.new()
		m.albedo_texture = load(RiverProps.DIR + "r3_perola_deusa_cor.jpg")
		m.albedo_color = Color(1.0, 0.96, 0.9)
		m.roughness = 0.28
		m.metallic_specular = 0.7
		m.rim_enabled = true
		m.rim = 0.35
		m.rim_tint = 0.6
		_pearl_mat = m
	var root := Node3D.new()
	var mi := MeshInstance3D.new()
	mi.mesh = RiverProps.mesh("r3_perola_deusa")
	mi.material_override = _pearl_mat
	root.add_child(mi)
	return root


## Meia-mascara de laca: casca curva com nariz e queixo, filete de ouro velho e a
## serpente de jade na face esquerda.
static func _mask() -> Node3D:
	var root := Node3D.new()
	var skin := func(a: float, v: float, out: float) -> Vector3:
		# a = -1..1 (de orelha a orelha), v = 0 (queixo) a 1 (em cima)
		var ang := a * 1.35
		var r := lerpf(0.062, 0.078, v) + out
		var nose := exp(-pow(a / 0.16, 2.0)) * smoothstep(0.25, 0.95, v) * 0.024
		var chin := exp(-pow(a / 0.3, 2.0)) * smoothstep(0.35, 0.0, v) * 0.010
		var lip := exp(-pow(a / 0.28, 2.0)) * exp(-pow((v - 0.36) / 0.05, 2.0)) * -0.006
		var top := 0.062 + 0.022 * exp(-pow(a / 0.2, 2.0)) + 0.018 * absf(a)
		var low := -0.045 + 0.05 * a * a
		return Vector3(sin(ang) * r, lerpf(low, top, v), cos(ang) * r * 1.05 + nose + chin + lip)
	const NA := 28
	const NV := 12
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for layer in 2:
		for i in NA:
			for j in NV:
				for q: Array in ([[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]] if layer == 1 else [[0, 0], [1, 1], [1, 0], [0, 0], [0, 1], [1, 1]]):
					st.set_smooth_group(layer)
					st.add_vertex(skin.call(-1.0 + 2.0 * (i + q[0]) / NA, float(j + q[1]) / NV, 0.0 if layer == 0 else -0.004))
	st.generate_normals()
	var lacquer := StandardMaterial3D.new()
	lacquer.albedo_color = Color(0.035, 0.028, 0.032)
	lacquer.roughness = 0.28
	lacquer.metallic_specular = 0.6
	lacquer.cull_mode = BaseMaterial3D.CULL_DISABLED
	var mi := MeshInstance3D.new()
	mi.mesh = st.commit()
	mi.material_override = lacquer
	root.add_child(mi)
	var p := SmithyProps.Piece.new()
	var gold := Color(0.55, 0.38, 0.14)
	var rim: Array = []
	for i in 29:
		rim.append(skin.call(-1.0 + i / 14.0, 1.0, 0.0))
	p.tubes.tube("ferro", rim, _even(29, 0.0022), [gold], 6)
	var base: Array = []
	for i in 29:
		base.append(skin.call(-1.0 + i / 14.0, 0.0, 0.0))
	p.tubes.tube("ferro", base, _even(29, 0.0022), [gold], 6)
	var snake: Array = []
	var fat: Array = []
	for i in 30:
		var s := i / 29.0
		snake.append(skin.call(0.42 + 0.44 * s + 0.09 * sin(s * 13.0), 0.10 + 0.82 * s, 0.0025))
		fat.append(0.0012 + 0.0032 * sin(PI * minf(s * 1.15 + 0.08, 1.0)) if i < 26 else 0.0042 - 0.0009 * (i - 26))
	p.tubes.tube("tinta", snake, fat, [Color(0.12, 0.42, 0.29)], 7)
	root.add_child(SmithyProps.single(p))
	return root


static func _even(n: int, r: float) -> Array:
	var out: Array = []
	for i in n:
		out.append(r)
	return out
