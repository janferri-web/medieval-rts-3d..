class_name Garments
extends RefCounted
## O que o samurai veste, em 3D. Os trajes trocam a malha do corpo no mesmo
## esqueleto; os acessorios sao feitos em codigo, nas medidas do modelo parado
## (pes em y = 0, frente em +Z), e presos ao osso do lugar deles.

const BONE := {"cabeca": "Head", "rosto": "Head", "costas": "UpperChest", "amuleto": "Hips"}
const BUN_HIDDEN := ["chapeu_palha", "capuz", "barbuta", "kabuto"]  # o coque nao cabe embaixo
const MASK_HIDES := ["barbuta"]  # elmo fechado: a mascara fica guardada
const BUN_Y := 1.712
const GOLD := Color(0.78, 0.55, 0.22)
const LACQUER := Color(0.055, 0.05, 0.055)
const STRAW := Color(0.62, 0.47, 0.25)

const CLOTH := """
shader_type spatial;
render_mode cull_disabled;
uniform float back = 0.0;   // vento da corrida
uniform float sway = 0.0;
uniform float fit = 0.0;    // folga para a roupa de baixo
varying float low;
float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float n(vec2 p) { vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
void vertex() {
	low = UV.y;
	float k = low * low;
	VERTEX.z -= fit * smoothstep(0.0, 0.14, low) * (1.0 + 3.0 * (UV.x - 0.5) * (UV.x - 0.5));
	VERTEX.z -= k * (back * 0.42 + (0.012 + back * 0.045) * sin(TIME * (2.0 + back * 7.0) - low * 5.0 + UV.x * 4.0));
	VERTEX.y += k * back * 0.12;
	VERTEX.x += k * (sway * 0.2 + 0.012 * sin(TIME * 1.7 + low * 3.0));
}
void fragment() {
	float weave = 0.9 + 0.1 * sin(UV.x * 900.0) * sin(UV.y * 1100.0);
	float worn = n(UV * vec2(9.0, 14.0)) * 0.6 + n(UV * vec2(60.0, 80.0)) * 0.4;
	vec3 c = COLOR.rgb * mix(0.68, 1.15, worn) * weave;
	c = mix(c, c * vec3(0.5, 0.42, 0.34), smoothstep(0.78, 1.0, low + worn * 0.18 - 0.08));  // barra suja de estrada
	ALBEDO = c;
	ROUGHNESS = 0.95;
	SPECULAR = 0.15;
}
"""

static var _mats := {}
static var _made := {}  # id -> malha pronta
static var _rooms := {}  # traje -> folga da capa
static var _belts := {}  # traje -> quanto o amuleto sai para a frente
static var _bald := {}  # traje -> malha sem o coque


# ------------------------------------------------------------------ vestir

## Poe no modelo tudo o que esta em `worn` (Wardrobe.worn).
static func dress(s: Samurai, worn: Dictionary) -> void:
	var mi := _skin(s)
	if mi == null:
		return
	if not s.has_meta("nascenca"):
		s.set_meta("nascenca", [mi.mesh, mi.skin, mi.get_active_material(0)])
	var born: Array = s.get_meta("nascenca")
	var suit: String = worn.get("traje", Wardrobe.START)
	var hat: String = worn.get("cabeca", "")
	var got := _suit(suit, born)
	mi.mesh = _without_bun(suit, got[0]) if hat in BUN_HIDDEN else got[0]
	mi.skin = got[1]
	for i in mi.mesh.get_surface_count():
		mi.set_surface_override_material(i, born[2] if i == 1 or suit == Wardrobe.START else null)
	for slot: String in BONE:
		var node_name := "Veste_" + slot
		var old := s.skeleton.get_node_or_null(node_name)
		if old:
			s.skeleton.remove_child(old)
			old.queue_free()
		var id: String = worn.get(slot, "")
		if id == "" or (slot == "rosto" and hat in MASK_HIDES):
			continue
		var at := BoneAttachment3D.new()
		at.name = node_name
		s.skeleton.add_child(at)
		at.bone_name = BONE[slot]
		var m := model(id)
		m.transform = s.skeleton.get_bone_global_rest(s.skeleton.find_bone(BONE[slot])).affine_inverse()
		at.add_child(m)
		if slot == "amuleto":
			m.transform = m.transform * Transform3D(Basis.IDENTITY, Vector3(0, 0, _belt(suit, mi.mesh)))
		if slot == "costas":
			for c: Cloak in m.find_children("*", "MeshInstance3D", false, false):
				c.room = _room(suit, mi.mesh)
		for x: VisualInstance3D in m.find_children("*", "VisualInstance3D", true, false) + [m]:
			x.layers |= 2


static func _skin(s: Samurai) -> MeshInstance3D:
	for c in s.skeleton.get_children():
		if c is MeshInstance3D and (c as MeshInstance3D).skin:
			return c
	return null


static func _suit(id: String, born: Array) -> Array:
	if id == Wardrobe.START or not Wardrobe.ready(id):
		return born
	var root: Node3D = load(Wardrobe.DIR + id + ".glb").instantiate()
	var mi: MeshInstance3D = root.find_children("*", "MeshInstance3D", true, false)[0]
	var out := [mi.mesh, mi.skin]
	root.free()
	return out


## Quanto o pano das costas precisa se afastar para nao entrar no traje.
static func _room(id: String, from: Mesh) -> float:
	if not _rooms.has(id):
		var most := 0.0
		for v: Vector3 in from.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]:
			if v.y > 0.95 and v.y < 1.42 and absf(v.x) < 0.31:
				var s := v.x / 0.31
				most = maxf(most, -0.17 + 0.09 * s * s - v.z)
		_rooms[id] = clampf(most, 0.0, 0.15)
	return _rooms[id]


## O amuleto pende por fora da saia do traje.
static func _belt(id: String, from: Mesh) -> float:
	if not _belts.has(id):
		var most := 0.1
		for v: Vector3 in from.surface_get_arrays(0)[Mesh.ARRAY_VERTEX]:
			if v.y > 0.86 and v.y < 1.0 and absf(v.x - BELT.x) < 0.03:
				most = maxf(most, v.z)
		_belts[id] = most + 0.012 - BELT.z
	return _belts[id]


## A mesma malha sem o coque, para o que se poe na cabeca.
static func _without_bun(id: String, from: Mesh) -> ArrayMesh:
	if _bald.has(id):
		return _bald[id]
	var out := ArrayMesh.new()
	for i in from.get_surface_count():
		var arr := from.surface_get_arrays(i)
		var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
		var ix: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
		var keep := PackedInt32Array()
		for t in range(0, ix.size(), 3):
			var c := (v[ix[t]] + v[ix[t + 1]] + v[ix[t + 2]]) / 3.0
			if c.y > BUN_Y + maxf(c.z + 0.08, 0.0) * 0.35 and absf(c.x) < 0.06 and c.z < 0.03:
				continue
			keep.append_array([ix[t], ix[t + 1], ix[t + 2]])
		arr[Mesh.ARRAY_INDEX] = keep
		var flags := Mesh.ARRAY_FLAG_USE_8_BONE_WEIGHTS if (arr[Mesh.ARRAY_BONES] as PackedInt32Array).size() == v.size() * 8 else 0
		out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr, [], {}, flags)
		out.surface_set_material(i, from.surface_get_material(i))
	_bald[id] = out
	return out


## Traje num manequim (vitrine e icone): a cabeca vira madeira.
static func mannequin(id: String) -> Node3D:
	var laca := id == Wardrobe.START
	var root: Node3D = load(Samurai.MODEL if laca else Wardrobe.DIR + id + ".glb").instantiate()
	if not laca:
		var mi: MeshInstance3D = root.find_children("*", "MeshInstance3D", true, false)[0]
		var wood := StandardMaterial3D.new()
		wood.albedo_color = Color(0.36, 0.25, 0.16)
		wood.roughness = 0.7
		mi.set_surface_override_material(1, wood)
	return root


# ------------------------------------------------------------------ pecas

static func material(kind: String) -> Material:
	if _mats.has(kind):
		return _mats[kind]
	if not kind in ["pano", "chapa", "laca", "porcelana", "palha"]:
		return SmithyProps.material(kind)
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.albedo_texture = MountedArms._grain("aco" if kind == "chapa" else "laca")
	match kind:
		"pano":
			m.roughness = 0.95
			m.metallic_specular = 0.15
		"palha":
			m.roughness = 0.85
			m.metallic_specular = 0.25
		"chapa":
			m.metallic = 0.7
			m.roughness = 0.36
		"laca":
			m.roughness = 0.28
			m.metallic_specular = 0.6
		"porcelana":
			m.albedo_texture = null
			m.roughness = 0.3
	_mats[kind] = m
	return m


## Malha de uma grade: `pt(u, v)` da o ponto (Vector3.INF = buraco) e `col(u, v)` a
## cor; `mid` fica do lado de dentro. Entra na peca `p`, no material `kind`.
static func sheet(p: SmithyProps.Piece, kind: String, nu: int, nv: int, pt: Callable, col: Callable, mid: Vector3) -> void:
	var at: Array[Vector3] = []
	var nn: Array[Vector3] = []
	for j in nv + 1:
		for i in nu + 1:
			at.append(pt.call(float(i) / nu, float(j) / nv))
			nn.append(Vector3.ZERO)
	var tris: Array = []
	for j in nv:
		for i in nu:
			var a := j * (nu + 1) + i
			for t: Array in [[a, a + 1, a + nu + 2], [a, a + nu + 2, a + nu + 1]]:
				if at[t[0]] == Vector3.INF or at[t[1]] == Vector3.INF or at[t[2]] == Vector3.INF:
					continue
				var n := (at[t[2]] - at[t[0]]).cross(at[t[1]] - at[t[0]])
				if n.length_squared() < 1e-16:
					continue
				if n.dot((at[t[0]] + at[t[1]] + at[t[2]]) / 3.0 - mid) < 0.0:
					n = -n
					t = [t[0], t[2], t[1]]
				for k: int in t:
					nn[k] += n
				tris.append(t)
	if at[0] != Vector3.INF and at[0].distance_to(at[nu]) < 0.0005:  # volta fechada: sem emenda
		for j in nv + 1:
			var a := j * (nu + 1)
			var both := nn[a] + nn[a + nu]
			nn[a] = both
			nn[a + nu] = both
	var st: SurfaceTool = p.tubes._st(kind)
	for t: Array in tris:
		for k: int in t:
			var uv := Vector2(float(k % (nu + 1)) / nu, float(k / (nu + 1)) / nv)
			st.set_color(col.call(uv.x, uv.y))
			st.set_uv(uv)
			st.set_normal(nn[k].normalized())
			st.add_vertex(at[k])


static func _finish(p: SmithyProps.Piece) -> ArrayMesh:
	var out := ArrayMesh.new()
	for kind: String in p.st:
		out = (p.st[kind] as SurfaceTool).commit(out)
		out.surface_set_material(out.get_surface_count() - 1, material(kind))
	return out


## O acessorio pronto, nas medidas do corpo parado.
static func model(id: String) -> MeshInstance3D:
	if not _made.has(id):
		var p := SmithyProps.Piece.new()
		var cloak := SmithyProps.Piece.new()
		match id:
			"chapeu_palha": _straw(p)
			"capuz": _hood(p)
			"barbuta": _barbuta(p)
			"kabuto": _kabuto(p)
			"faixa": _band(p)
			"mascara_veneza": _venice(p)
			"mascara_oni": _oni(p)
			"estandarte": _banner(p, cloak)
			"capa": _cape(p, cloak, 0.98, Color(0.2, 0.235, 0.13), 1.0)
			"manto_lobo": _wolf(p, cloak)
			"pluma": _feather(p)
			"dente": _fang(p)
			"medalhao": _medal(p)
			"moeda": _coin(p)
		_made[id] = [_finish(p), _finish(cloak) if not cloak.st.is_empty() else null]
	var mi := MeshInstance3D.new()
	mi.mesh = _made[id][0]
	if _made[id][1]:
		var c := Cloak.new()
		c.mesh = _made[id][1]
		mi.add_child(c)
	return mi


## Pano solto: o vento da corrida empurra a barra para tras.
class Cloak extends MeshInstance3D:
	var was := Vector3.INF
	var push := 0.0
	var side := 0.0
	var room := 0.0
	var mat: ShaderMaterial

	func _ready() -> void:
		mat = ShaderMaterial.new()
		mat.shader = Shaders.of(Garments.CLOTH)
		mat.set_shader_parameter("fit", room)
		material_override = mat
		extra_cull_margin = 0.6

	func _process(delta: float) -> void:
		var now := global_position
		if was != Vector3.INF and delta > 0.0:
			var v := global_basis.orthonormalized().inverse() * ((now - was) / delta)
			push = lerpf(push, clampf(v.z / 6.0, 0.0, 1.0), 1.0 - exp(-delta * 5.0))
			side = lerpf(side, clampf(-v.x / 6.0, -1.0, 1.0), 1.0 - exp(-delta * 5.0))
			mat.set_shader_parameter("back", push)
			mat.set_shader_parameter("sway", side)
		was = now


# ------------------------------------------------------------------ cabeca

const MID := Vector3(0, 1.62, 0.0)


static func _flat(c: Color) -> Callable:
	return func(_u: float, _v: float) -> Color: return c


## Chapeu conico: tiras de palha em aneis, forro escuro e a fita do queixo.
static func _straw(p: SmithyProps.Piece) -> void:
	var tilt := Basis(Vector3.RIGHT, 0.1)
	var o := Vector3(0, 1.685, 0.0)
	var shape := func(u: float, v: float) -> Vector3:
		var a := u * TAU
		var r := 0.30 * v + 0.0015 * sin(v * 110.0)
		return o + tilt * Vector3(sin(a) * r, 0.155 * pow(1.0 - v, 1.12) + 0.0012 * sin(a * 46.0) * v, cos(a) * r)
	var tone := func(u: float, v: float) -> Color:
		return STRAW * (0.72 + 0.28 * absf(sin(v * 55.0)) + 0.14 * sin(u * TAU * 23.0)) * (0.8 if v > 0.95 else 1.0)
	sheet(p, "palha", 72, 26, shape, tone, MID - Vector3.UP * 0.4)
	var ring: Array = []
	var wide: Array = []
	for i in 37:
		var a := TAU * i / 36.0
		ring.append(o + tilt * Vector3(sin(a) * 0.3, 0.0, cos(a) * 0.3))
		wide.append(0.0045)
	p.tube("palha", ring, wide, STRAW.darkened(0.35), 6)
	for s: float in [-1.0, 1.0]:
		p.tube("pano", [Vector3(s * 0.098, 1.7, 0.0), Vector3(s * 0.09, 1.62, 0.02), Vector3(s * 0.075, 1.55, 0.05), Vector3(0.0, 1.508, 0.088)], [0.004, 0.004, 0.004, 0.004], Color(0.32, 0.05, 0.05), 6)


static func _hood(p: SmithyProps.Piece) -> void:
	var tone := func(u: float, v: float) -> Color: return Color(0.105, 0.1, 0.1) * (0.8 + 0.35 * absf(sin(u * 19.0 + v * 5.0)))
	var shape := func(u: float, v: float) -> Vector3:
		var a := (u - 0.5) * TAU  # u = 0,5: nuca
		var y := lerpf(1.395, 1.815, v)
		var front := PI - absf(a)  # 0 = bem na frente
		var up := sin(clampf((y - 1.46) / 0.31, 0.0, 1.0) * PI)
		var r := 1.0 if v < 0.72 else sqrt(maxf(0.0, 1.0 - pow((v - 0.72) / 0.28, 2.0)))
		var neck := 1.0 + 0.8 * pow(maxf(0.0, 1.0 - v / 0.24), 1.1) * (0.8 + 0.25 * sin(a) * sin(a)) - 0.13 * exp(-pow((v - 0.24) / 0.1, 2.0))
		var fold := 1.0 + 0.025 * sin(a * 9.0) * (1.0 - v)
		# a boca do capuz: as pontas da grade correm ate a borda, sem serrilhado
		var gap := 0.92 * sqrt(maxf(up, 0.0)) if y > 1.46 and y < 1.77 else 0.0
		var b := PI - maxf(front, 0.0) * (PI - gap) / PI - gap
		b = b * signf(a)
		var z := -cos(b) * 0.137 * r * neck * fold - 0.01 - 0.03 * smoothstep(0.7, 1.0, v)
		y += 0.07 * sin(a) * sin(a) * pow(maxf(0.0, 1.0 - v / 0.24), 0.8)  # sobe em cima dos ombros
		return Vector3(-sin(b) * 0.112 * r * neck * fold, y + 0.02 * smoothstep(0.75, 1.0, v) * maxf(cos(b), 0.0), z)
	sheet(p, "pano", 56, 30, shape, tone, MID)
	# bainha em volta do rosto
	for s: float in [0.0, 1.0]:
		var line: Array = []
		var wide: Array = []
		for i in 23:
			var q: Vector3 = shape.call(s, lerpf(0.06, 0.87, i / 22.0))
			line.append(q)
			wide.append(0.006)
		p.tube("pano", line, wide, Color(0.075, 0.07, 0.07), 6)


## Elmo italiano: casco inteiro com a abertura em T.
static func _barbuta(p: SmithyProps.Piece) -> void:
	var steel := SmithyProps.STEEL.darkened(0.28)
	var tone := func(u: float, v: float) -> Color: return steel * (0.86 + 0.2 * sin(u * 31.0) * sin(v * 17.0))
	var at := func(a: float, y: float) -> Vector3:
		var t := clampf((y - 1.66) / 0.165, 0.0, 1.0)
		var r := sqrt(maxf(0.0, 1.0 - t * t))
		var flare := 1.0 + 0.12 * pow(clampf((1.56 - y) / 0.1, 0.0, 1.0), 2.0)
		return Vector3(sin(a) * 0.1 * r * flare, y, cos(a) * (0.131 if absf(a) < PI / 2 else 0.124) * r * flare + 0.004)
	var shape := func(u: float, v: float) -> Vector3:
		var s := u * 2.0 - 1.0
		var y := lerpf(1.475, 1.825, v)
		var g: float = 0.0
		if y < 1.592:
			g = 0.2
		elif y < 1.606:
			g = lerpf(0.2, 0.92, (y - 1.592) / 0.014)
		elif y < 1.648:
			g = 0.92
		elif y < 1.662:
			g = lerpf(0.92, 0.0, (y - 1.648) / 0.014)
		return at.call(signf(s + 1e-6) * lerpf(PI, g, absf(s)) if absf(s) > 0.0 else PI, y)
	# grade so na metade de cada lado, da nuca ate a borda
	for sd: float in [-1.0, 1.0]:
		var half := func(u: float, v: float) -> Vector3: return shape.call(0.5 + sd * u * 0.5, v)
		sheet(p, "chapa", 30, 75, half, tone, MID)
		var rim: Array = []
		var wide: Array = []
		for i in 27:
			var v := lerpf(0.0, 0.534, i / 26.0)
			rim.append(shape.call(1.0 if sd > 0.0 else 0.0, v))
			wide.append(0.0042)
		p.tube("aco", rim, wide, GOLD.darkened(0.25), 6)
	var crest: Array = []
	var fat: Array = []
	for i in 15:
		var a := lerpf(0.25, PI - 0.1, i / 14.0)
		crest.append(Vector3(0, 1.66 + 0.166 * sin(a), cos(a) * 0.128 + 0.004))
		fat.append(0.0055)
	p.tube("chapa", crest, fat, steel.lightened(0.12), 6)
	for i in 14:  # rebites
		var a := lerpf(0.35, TAU - 0.35, i / 13.0)
		var q: Vector3 = at.call(a if a < PI else a - TAU, 1.675)
		p.rod("aco", q, q + Vector3(q.x, 0, q.z).normalized() * 0.005, 0.0055, 0.003, GOLD.darkened(0.15), 6)


## Kabuto: casco de gomos, aba, saia de laminas e a lua dourada.
static func _kabuto(p: SmithyProps.Piece) -> void:
	var dome := func(u: float, v: float) -> Vector3:
		var a := u * TAU
		var t := v * PI / 2.0
		var rib := 1.0 + 0.014 * pow(absf(cos(a * 8.0)), 8.0)
		return Vector3(sin(a) * 0.108 * cos(t) * rib, 1.672 + 0.152 * sin(t), cos(a) * 0.131 * cos(t) * rib - 0.004)
	sheet(p, "laca", 96, 16, dome, func(u: float, _v: float) -> Color: return LACQUER.lerp(GOLD, 0.35 * pow(absf(cos(u * TAU * 8.0)), 40.0)), MID)
	p.lathe("aco", [Vector2(0.0, 1.818), Vector2(0.02, 1.82), Vector2(0.022, 1.826), Vector2(0.012, 1.835), Vector2(0.0, 1.838)], GOLD, 14)
	# laminas presas com cordao vermelho
	for row in 4:
		var y1 := 1.682 - row * 0.034
		var r0 := 0.0 + row * 0.022
		var plate := func(u: float, v: float) -> Vector3:
			var a := lerpf(0.95, TAU - 0.95, u)
			var r := r0 + 0.03 * v
			return Vector3(sin(a) * (0.11 + r), y1 - 0.042 * v, cos(a) * (0.13 + r) - 0.004)
		sheet(p, "laca", 48, 3, plate, func(_u: float, v: float) -> Color: return GOLD.darkened(0.3) if v > 0.9 else LACQUER.lightened(0.03), MID)
		for i in 15:
			var u := (i + 0.5) / 15.0
			var a: Vector3 = plate.call(u, 0.1)
			var b: Vector3 = plate.call(u, 0.85)
			var out := Vector3(a.x, 0.02, a.z).normalized() * 0.003
			p.rod("pano", a + out, b + out, 0.0035, 0.0035, Color(0.42, 0.045, 0.05), 5)
	var brim := func(u: float, v: float) -> Vector3:
		var a := lerpf(-1.0, 1.0, u)
		return Vector3(sin(a) * (0.108 + 0.02 * v), 1.682 - 0.016 * v, cos(a) * (0.13 + 0.045 * v) - 0.004)
	sheet(p, "laca", 24, 4, brim, func(_u: float, v: float) -> Color: return GOLD.darkened(0.2) if v > 0.8 else LACQUER, MID)
	for s: float in [-1.0, 1.0]:  # abas viradas ao lado do rosto
		var wing := func(u: float, v: float) -> Vector3: return Vector3(s * (0.118 + 0.045 * u), 1.69 - 0.07 * v, 0.075 + 0.028 * u - 0.01 * v)
		sheet(p, "laca", 4, 6, wing, func(u: float, v: float) -> Color: return GOLD.darkened(0.2) if u > 0.8 or v < 0.1 or v > 0.9 else Color(0.3, 0.03, 0.035), Vector3(s * 0.1, 1.6, 0.0))
	# meia-lua
	var moon := func(u: float, v: float) -> Vector3:
		var a := lerpf(-0.42, PI + 0.42, u)
		var fat := 0.034 * pow(sin(u * PI), 0.8) + 0.001
		var r := 0.118 - fat * v
		return Vector3(-cos(a) * r, 1.858 - sin(a) * r * 0.95, 0.143 + 0.012 * absf(cos(a)) + 0.004 * sin(v * PI))
	sheet(p, "chapa", 40, 4, moon, func(_u: float, v: float) -> Color: return GOLD * (1.25 if v < 0.2 or v > 0.8 else 1.05), Vector3(0, 1.85, -0.5))
	p.rod("aco", Vector3(0, 1.705, 0.125), Vector3(0, 1.735, 0.14), 0.012, 0.009, GOLD.darkened(0.2), 8)
	for s: float in [-1.0, 1.0]:  # cordao do queixo
		p.tube("pano", [Vector3(s * 0.1, 1.68, 0.02), Vector3(s * 0.093, 1.6, 0.035), Vector3(s * 0.07, 1.54, 0.06), Vector3(0, 1.507, 0.092)], [0.005, 0.005, 0.005, 0.006], Color(0.42, 0.045, 0.05), 6)


# ------------------------------------------------------------------ rosto

## Quanto o rosto avanca em cada altura.
static func _face_z(y: float) -> float:
	const Z := [[1.50, 0.097], [1.525, 0.102], [1.55, 0.11], [1.575, 0.126], [1.6, 0.121], [1.625, 0.108], [1.65, 0.103], [1.675, 0.097], [1.7, 0.086], [1.73, 0.07]]
	for i in Z.size() - 1:
		if y <= Z[i + 1][0]:
			return lerpf(Z[i][1], Z[i + 1][1], clampf((y - Z[i][0]) / (Z[i + 1][0] - Z[i][0]), 0.0, 1.0))
	return 0.07


static func _on_face(x: float, y: float, gap: float) -> Vector3:
	var a := clampf(x / 0.092, -1.0, 1.0)
	return Vector3(x, y, _face_z(y) * pow(maxf(0.0, 1.0 - pow(absf(a), 2.6)), 0.5) + gap)


static func _bump(x: float, y: float, cx: float, cy: float, rx: float, ry: float) -> float:
	return exp(-pow((x - cx) / rx, 2.0) - pow((y - cy) / ry, 2.0))


static func _eye(x: float, y: float, rx: float, ry: float) -> float:
	var q := Vector2((absf(x) - 0.033) / rx, (y - 1.631 - (absf(x) - 0.033) * 0.25) / ry)
	return q.length()


static func _band(p: SmithyProps.Piece) -> void:
	var red := Color(0.5, 0.035, 0.035)
	var ring := func(u: float, v: float) -> Vector3:
		var a := u * TAU
		var y := 1.672 + 0.028 * (v - 0.5) - 0.008 * cos(a)
		return Vector3(sin(a) * 0.0835, y, cos(a) * (0.103 if cos(a) > 0.0 else 0.106))
	sheet(p, "pano", 48, 4, ring, func(u: float, v: float) -> Color: return red * (0.75 + 0.35 * absf(sin(v * 9.0 + u * 5.0))), MID)
	p.tube("pano", [Vector3(-0.014, 1.672, -0.108), Vector3(0, 1.674, -0.119), Vector3(0.014, 1.672, -0.108)], [0.008, 0.013, 0.008], red.darkened(0.1), 8)
	for s: float in [-1.0, 1.0]:
		var tail := func(u: float, v: float) -> Vector3:
			return Vector3(s * (0.006 + 0.035 * v) + (u - 0.5) * 0.026, 1.67 - 0.2 * v - 0.02 * s * v, -0.112 - 0.035 * sin(v * 2.6) + 0.006 * sin(v * 14.0))
		sheet(p, "pano", 3, 12, tail, _flat(red.darkened(0.08)), Vector3(0, 1.6, 0.0))


## Meia mascara branca com fio de ouro.
static func _venice(p: SmithyProps.Piece) -> void:
	var white := Color(0.86, 0.82, 0.74)
	var low := func(x: float) -> float: return 1.588 + 0.012 * smoothstep(0.0, 0.03, absf(x)) - 0.014 * _bump(x, 0, signf(x) * 0.055, 0, 0.025, 1.0)
	var top := func(x: float) -> float: return 1.672 + 0.012 * _bump(x, 0, signf(x) * 0.05, 0, 0.03, 1.0) - 0.006 * _bump(x, 0, 0, 0, 0.012, 1.0) + 0.012 * smoothstep(0.06, 0.09, absf(x))
	var shape := func(u: float, v: float) -> Vector3:
		var x := (u - 0.5) * 0.172
		var y := lerpf(low.call(x), top.call(x), v)
		var g := 0.009 + 0.014 * _bump(x, y, 0, 1.6, 0.013, 0.022) + 0.005 * _bump(absf(x), y, 0.035, 1.655, 0.028, 0.009)
		if _eye(x, y, 0.0165, 0.0085) < 1.0:
			return Vector3.INF
		return _on_face(x, y, g)
	var tone := func(u: float, v: float) -> Color:
		var x := (u - 0.5) * 0.172
		var y := lerpf(low.call(x), top.call(x), v)
		var e := _eye(x, y, 0.0165, 0.0085)
		if v < 0.05 or v > 0.95 or u < 0.02 or u > 0.98 or e < 1.32:
			return GOLD
		var curl := sin(e * 9.0 + absf(x) * 60.0)
		return GOLD.lerp(white, 0.25) if curl > 0.93 and e > 1.7 and absf(x) > 0.03 else white * (1.0 if absf(x) > 0.012 else 0.96)
	sheet(p, "porcelana", 110, 56, shape, tone, MID)
	for s: float in [-1.0, 1.0]:
		p.tube("pano", [Vector3(s * 0.085, 1.65, 0.03), Vector3(s * 0.09, 1.66, -0.02), Vector3(s * 0.06, 1.665, -0.09), Vector3(0, 1.665, -0.112)], [0.003, 0.003, 0.003, 0.003], Color(0.3, 0.04, 0.05), 5)


## Demonio vermelho: testa franzida, chifres, dentes e presas.
static func _oni(p: SmithyProps.Piece) -> void:
	var red := Color(0.42, 0.03, 0.025)
	const TOP := 1.708
	const LOW := 1.503
	var deep := func(x: float, y: float) -> float:
		var ax := absf(x)
		var g := 0.013
		g += 0.03 * _bump(x, y, 0, 1.596, 0.017, 0.019)  # nariz largo
		g += 0.012 * _bump(ax, y, 0.017, 1.589, 0.009, 0.009)
		g += 0.02 * _bump(ax, y, 0.032, 1.657 + (ax - 0.032) * 0.45, 0.028, 0.009)  # sobrancelhas
		g -= 0.008 * _bump(x, y, 0, 1.665, 0.006, 0.02)
		g += 0.014 * _bump(ax, y, 0.055, 1.592, 0.018, 0.019)  # macas do rosto
		g += 0.012 * _bump(x, y, 0, 1.516, 0.03, 0.013)  # queixo
		g += 0.004 * sin((y - 1.67) * 420.0) * _bump(x, y, 0, 1.685, 0.05, 0.016)  # rugas
		return g
	var mouth := func(x: float, y: float) -> float: return Vector2(x / 0.044, (y - 1.553 - 6.0 * x * x) / 0.0145).length()
	var shape := func(u: float, v: float) -> Vector3:
		var x := (u - 0.5) * 0.18
		var y := lerpf(LOW + 0.055 * pow(absf(u - 0.5) * 2.0, 2.4), TOP - 0.02 * pow(absf(u - 0.5) * 2.0, 3.0), v)
		if _eye(x, y, 0.0155, 0.0065) < 1.0:
			return Vector3.INF
		return _on_face(x, y, float(deep.call(x, y)) - 0.014 * smoothstep(1.0, 0.7, mouth.call(x, y)))
	var tone := func(u: float, v: float) -> Color:
		var x := (u - 0.5) * 0.18
		var y := lerpf(LOW + 0.055 * pow(absf(u - 0.5) * 2.0, 2.4), TOP - 0.02 * pow(absf(u - 0.5) * 2.0, 3.0), v)
		var m: float = mouth.call(x, y)
		if m < 0.92:
			return Color(0.02, 0.005, 0.005)
		if m < 1.18:
			return GOLD.darkened(0.35)
		if _eye(x, y, 0.0155, 0.0065) < 1.45:
			return GOLD.darkened(0.1)
		var hair := _bump(absf(x), y, 0.034, 1.664 + (absf(x) - 0.032) * 0.45, 0.026, 0.0055)
		return red.lerp(Color(0.02, 0.015, 0.015), clampf(hair * 1.5, 0.0, 1.0)) * (0.72 + 13.0 * float(deep.call(x, y)))
	sheet(p, "laca", 100, 110, shape, tone, MID)
	var bone := Color(0.78, 0.7, 0.52)
	for i in 8:  # dentes
		var x := lerpf(-0.03, 0.03, i / 7.0)
		for s: float in [-1.0, 1.0]:
			var q := _on_face(x, 1.553 + 6.0 * x * x + s * 0.0085, 0.009)
			p.rod("porcelana", q, q - Vector3(0, s * 0.007, -0.001), 0.0042, 0.003, bone, 6)
	for s: float in [-1.0, 1.0]:
		var a := _on_face(s * 0.036, 1.55, 0.012)
		p.tube("porcelana", [a, a + Vector3(s * 0.003, 0.016, 0.01), a + Vector3(s * 0.001, 0.034, 0.01)], [0.0055, 0.0045, 0.0005], bone, 8)
		var h := _on_face(s * 0.045, 1.69, 0.008)
		p.tube("porcelana", [h - Vector3(0, 0.008, 0.01), h + Vector3(s * 0.008, 0.02, 0.012), h + Vector3(s * 0.022, 0.05, 0.012), h + Vector3(s * 0.022, 0.085, -0.004)], [0.0125, 0.0105, 0.0068, 0.0005], bone.darkened(0.3), 10)
		p.tube("pano", [Vector3(s * 0.088, 1.63, 0.03), Vector3(s * 0.09, 1.65, -0.02), Vector3(s * 0.06, 1.66, -0.09), Vector3(0, 1.66, -0.112)], [0.004, 0.004, 0.004, 0.004], Color(0.35, 0.04, 0.04), 5)


# ------------------------------------------------------------------ costas

static func _cape(p: SmithyProps.Piece, c: SmithyProps.Piece, long: float, dye: Color, wide: float) -> void:
	var shape := func(u: float, v: float) -> Vector3:
		var s := (u - 0.5) * 2.0
		var fold := sin(s * 15.0) * 0.02 * smoothstep(0.02, 0.5, v)
		var x := s * (0.17 + 0.16 * sqrt(v) + 0.05 * v) * wide
		var drop := 0.06 * s * s * (1.0 - v)  # assenta nos ombros
		return Vector3(x, 1.505 - drop - long * v, -0.125 - 0.075 * smoothstep(0.0, 0.25, v) - 0.05 * v + 0.1 * s * s * (1.0 - 0.45 * v) + fold)
	sheet(c, "pano", 44, 30, shape, func(u: float, _v: float) -> Color: return dye * (0.82 + 0.22 * sin((u - 0.5) * 30.0)), Vector3(0, 1.1, 0.6))
	# gola torcida e o broche
	var ring: Array = []
	var fat: Array = []
	for i in 25:
		var a := lerpf(0.35, TAU - 0.35, i / 24.0)
		ring.append(Vector3(sin(a) * 0.118, 1.492 - 0.03 * cos(a), cos(a) * 0.125 - 0.02))
		fat.append(Vector2(0.017 + 0.003 * sin(i * 2.1), 0.015))
	p.tube("pano", ring, fat, dye.darkened(0.12), 8)
	p.tube("aco", [Vector3(-0.045, 1.462, 0.1), Vector3(0, 1.455, 0.112), Vector3(0.045, 1.462, 0.1)], [0.004, 0.004, 0.004], GOLD.darkened(0.2), 6)
	for s: float in [-1.0, 1.0]:
		p.rod("aco", Vector3(s * 0.045, 1.462, 0.096), Vector3(s * 0.045, 1.462, 0.108), 0.016, 0.012, GOLD, 12)


## Pele de lobo: tufos em volta dos ombros sobre um manto curto.
static func _wolf(p: SmithyProps.Piece, c: SmithyProps.Piece) -> void:
	_cape(p, c, 0.62, Color(0.17, 0.13, 0.1), 1.05)
	var rng := RandomNumberGenerator.new()
	rng.seed = 11
	for i in 620:
		var a := lerpf(0.42, TAU - 0.42, rng.randf())
		var t := rng.randf()
		var side := absf(sin(a))
		var r := lerpf(0.105, 0.2 + 0.055 * side, t)
		var q := Vector3(sin(a) * r, 1.515 - 0.085 * t * t - 0.02 * cos(a), cos(a) * r * 0.82 - 0.03)
		var out := Vector3(sin(a), -0.55 - 0.7 * t, cos(a)).normalized()
		out = (out + Vector3(rng.randf_range(-0.35, 0.35), rng.randf_range(-0.2, 0.2), rng.randf_range(-0.35, 0.35))).normalized()
		var tip := rng.randf_range(0.04, 0.075)
		var shade := lerpf(0.13, 0.5, pow(rng.randf(), 1.6))
		var col := Color(shade, shade * 0.93, shade * 0.84)
		p.tubes.tube("pano", [q, q + out * tip * 0.5 + Vector3.UP * 0.006, q + out * tip], [0.0085, 0.0065, 0.0005], [col.darkened(0.45), col, col.lightened(0.15)], 4)


## Mastro nas costas com o pano comprido e a flor de cinco petalas.
static func _banner(p: SmithyProps.Piece, _c: SmithyProps.Piece) -> void:
	var z := -0.2
	p.rod("madeira", Vector3(0.0, 1.05, z), Vector3(0.0, 2.42, z), 0.012, 0.009, Color(0.07, 0.03, 0.03), 8)
	p.rod("madeira", Vector3(-0.02, 2.38, z), Vector3(0.36, 2.38, z), 0.007, 0.006, Color(0.07, 0.03, 0.03), 8)
	p.rod("aco", Vector3(0, 2.41, z), Vector3(0, 2.46, z), 0.013, 0.004, GOLD, 8)
	for y: float in [1.12, 1.38]:
		p.rod("couro", Vector3(-0.05, y, z + 0.025), Vector3(0.05, y, z + 0.025), 0.018, 0.018, SmithyProps.LEATHER, 8)
	var flag := func(u: float, v: float) -> Vector3: return Vector3(0.012 + 0.33 * u, 2.375 - 0.86 * v, z + 0.02 * sin(v * 7.0 + u * 2.0) * v)
	var tone := func(u: float, v: float) -> Color:
		var red := Color(0.4, 0.03, 0.035)
		var q := Vector2((u - 0.5) * 0.33, (v - 0.3) * 0.86)
		var a := atan2(q.y, q.x)
		var petal := 0.085 + 0.028 * cos(a * 5.0 + PI / 2.0)
		if q.length() < petal and q.length() > 0.022:
			return Color(0.8, 0.74, 0.6)
		if v > 0.68 and v < 0.73 or v > 0.76 and v < 0.78:
			return Color(0.8, 0.74, 0.6)
		return red * (0.85 + 0.15 * sin(u * 40.0) * sin(v * 60.0))
	sheet(p, "pano", 40, 96, flag, tone, Vector3(0.16, 1.9, 0.6))


# ------------------------------------------------------------------ amuletos (no cinto, lado direito)

const BELT := Vector3(-0.135, 0.985, 0.158)


static func _cord(p: SmithyProps.Piece, col: Color, drop := 0.075) -> Vector3:
	var end := BELT + Vector3(-0.004, -drop, 0.012)
	for s: float in [-1.0, 1.0]:
		p.tube("couro", [BELT + Vector3(s * 0.012, 0.018, -0.01), BELT + Vector3(s * 0.01, 0.0, 0.006), end + Vector3(s * 0.003, 0.012, 0)], [0.0022, 0.0022, 0.0022], col, 5)
	p.rod("couro", end + Vector3(0, 0.0, 0), end + Vector3(0, 0.016, 0), 0.005, 0.004, col.darkened(0.2), 7)
	return end


static func _feather(p: SmithyProps.Piece) -> void:
	for k in 2:
		var o := _cord(p, SmithyProps.LEATHER) if k == 0 else BELT + Vector3(-0.004, -0.075, 0.012)
		var turn := Basis(Vector3.BACK, 0.18 - 0.42 * k) * Basis(Vector3.UP, 0.25 * k)
		var long := 0.15 - 0.035 * k
		var blade := func(u: float, v: float) -> Vector3:
			var s := (u - 0.5) * 2.0
			var w := 0.017 * pow(sin(clampf(v * 0.92 + 0.08, 0.0, 1.0) * PI), 0.6) * (1.0 - 0.12 * absf(sin(v * 30.0)) * absf(s))
			return o + turn * Vector3(s * w + 0.012 * v * v, -long * v - absf(s) * 0.008, 0.004 + 0.004 * k - 0.004 * s * s)
		sheet(p, "laca", 8, 30, blade, func(u: float, v: float) -> Color: return Color(0.02, 0.022, 0.035).lerp(Color(0.05, 0.09, 0.16), absf(sin(v * 60.0 + absf(u - 0.5) * 16.0)) * 0.6), o + Vector3(0, -0.06, -0.3))
		p.rod("couro", o, o + turn * Vector3(0.012, -long, 0.006), 0.0018, 0.0006, Color(0.12, 0.11, 0.1), 5)


static func _fang(p: SmithyProps.Piece) -> void:
	var o := _cord(p, SmithyProps.LEATHER)
	p.rod("aco", o + Vector3(0, -0.012, 0), o + Vector3(0, 0.006, 0), 0.0105, 0.0085, SmithyProps.BRASS, 10)
	p.tubes.tube("porcelana", [o + Vector3(0, -0.01, 0), o + Vector3(0.002, -0.03, 0.002), o + Vector3(0.009, -0.055, 0.003), o + Vector3(0.022, -0.078, 0.002)], [Vector2(0.0095, 0.008), Vector2(0.0092, 0.0078), Vector2(0.0062, 0.0055), Vector2(0.0006, 0.0006)],
		[Color(0.5, 0.4, 0.26), Color(0.78, 0.7, 0.54), Color(0.86, 0.8, 0.66), Color(0.9, 0.86, 0.74)], 12)


static func _disc(p: SmithyProps.Piece, o: Vector3, r: float, col: Color, kind := "aco") -> void:
	p.tube(kind, [o + Vector3(0, 0, -0.003), o + Vector3(0, 0, -0.0029), o + Vector3(0, 0, 0.0029), o + Vector3(0, 0, 0.003)], [0.0, r, r, 0.0], col, 28)
	var ring: Array = []
	var fat: Array = []
	for i in 29:
		var a := TAU * i / 28.0
		ring.append(o + Vector3(cos(a) * r, sin(a) * r, 0))
		fat.append(0.0032)
	p.tube(kind, ring, fat, col.lightened(0.12), 6)


static func _medal(p: SmithyProps.Piece) -> void:
	var o := _cord(p, Color(0.12, 0.12, 0.13)) + Vector3(0, -0.03, 0)
	var silver := Color(0.6, 0.61, 0.63)
	_disc(p, o, 0.029, silver.darkened(0.35))
	# cabeca de leao: juba em pontas, focinho e olhos
	for i in 16:
		var a := TAU * i / 16.0
		var d := Vector3(cos(a), sin(a), 0)
		p.tube("aco", [o + d * 0.011 + Vector3(0, 0, 0.004), o + d * 0.018 + Vector3(0, 0, 0.0065), o + d * (0.025 if i % 2 else 0.0225) + Vector3(0, 0, 0.0035)], [0.0045, 0.0036, 0.0004], silver.darkened(0.12 * (i % 2)), 6)
	p.tube("aco", [o + Vector3(0, 0.002, 0.002), o + Vector3(0, 0.002, 0.008), o + Vector3(0, 0.0, 0.0115)], [0.0135, 0.0115, 0.0], silver, 14)
	p.tube("aco", [o + Vector3(0, -0.005, 0.006), o + Vector3(0, -0.005, 0.0125), o + Vector3(0, -0.005, 0.0145)], [0.0065, 0.0055, 0.0], silver.lightened(0.15), 10)
	for s: float in [-1.0, 1.0]:
		p.rod("ferro", o + Vector3(s * 0.0048, 0.0045, 0.0085), o + Vector3(s * 0.0048, 0.0045, 0.0112), 0.0016, 0.0012, Color(0.02, 0.02, 0.02), 6)


static func _coin(p: SmithyProps.Piece) -> void:
	var o := _cord(p, Color(0.35, 0.05, 0.05)) + Vector3(0, -0.026, 0)
	for k in 3:  # tres moedas furadas, uma sobre a outra
		var q := o + Vector3(0.007 * (k - 1), -0.02 * k, 0.004 * k)
		_disc(p, q, 0.022, GOLD.darkened(0.12 * (2 - k)), "chapa")
		p.rod("ferro", q + Vector3(0, 0, 0.002), q + Vector3(0, 0, 0.0036), 0.0058, 0.0058, Color(0.03, 0.02, 0.015), 4)
		for i in 4:
			var a := TAU * i / 4.0 + PI / 4.0
			p.rod("chapa", q + Vector3(cos(a) * 0.013, sin(a) * 0.013, 0.002), q + Vector3(cos(a) * 0.013, sin(a) * 0.013, 0.0042), 0.0028, 0.0022, GOLD.lightened(0.1), 6)
	p.tube("pano", [o + Vector3(0, -0.06, 0.006), o + Vector3(0.003, -0.09, 0.006), o + Vector3(-0.002, -0.12, 0.004)], [0.003, 0.0055, 0.004], Color(0.4, 0.04, 0.04), 6)
