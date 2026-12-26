class_name Garments
extends RefCounted
## O que o samurai veste, em 3D. Os trajes trocam a malha do corpo no mesmo
## esqueleto; os acessorios sao feitos em codigo, nas medidas do modelo parado
## (pes em y = 0, frente em +Z), e presos ao osso do lugar deles.

const BONE := {"cabeca": "Head", "rosto": "Head", "costas": "UpperChest", "amuleto": "Hips"}
const FLAT_HAIR := ["lenco_cais", "pluma_bosque", "capuz_vulto", "gorro_volga", "bambu_garca", "chapeu_palha", "capuz", "barbuta", "kabuto", "gaviao", "sol_bronze"]  # o cabelo baixa para caber embaixo
const SKULL := Vector3(0, 1.645, -0.004)  # onde os chapeus esperam a cabeca
const SKULL_R := Vector3(0.081, 0.099, 0.103)
const MASK_HIDES := ["barbuta", "capuz_vulto"]  # elmo fechado: a mascara fica guardada
const GOLD := Color(0.78, 0.55, 0.22)
const LACQUER := Color(0.055, 0.05, 0.055)
const STRAW := Color(0.62, 0.47, 0.25)

const FORE := """
// Visto por fora, o pano se desenha uns centimetros a frente: ombro e cotovelo nao o furam.
// Anda sobre a propria linha de visao, entao nada muda de lugar na tela.
vec4 fore(mat4 proj, vec3 at, vec3 out_, float gap) {
	bool flat_ = proj[3][3] > 0.5;
	vec3 to_eye = flat_ ? vec3(0.0, 0.0, 1.0) : normalize(-at);
	float much = gap * smoothstep(0.0, 0.12, dot(normalize(out_), to_eye));
	return proj * vec4(flat_ ? at + to_eye * much : at * (1.0 - much / max(length(at), 0.3)), 1.0);
}
"""

## Pano das pecas de malha propria (capas e mantos): a foto da prancha, com FORE.
const PRINT := """
shader_type spatial;
render_mode cull_disabled;
uniform sampler2D cor : source_color, repeat_enable;
uniform float rough = 0.92;
uniform float ahead = 0.05;
""" + FORE + """
void vertex() {
	if (!IN_SHADOW_PASS) POSITION = fore(PROJECTION_MATRIX, (MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).xyz, (MODELVIEW_MATRIX * vec4(NORMAL, 0.0)).xyz, ahead);
}
void fragment() {
	vec4 c = texture(cor, UV);
	ALBEDO = c.rgb;
	ALPHA = c.a;
	ALPHA_SCISSOR_THRESHOLD = 0.5;
	ROUGHNESS = rough;
}
"""

const CLOTH := """
shader_type spatial;
render_mode cull_disabled;
uniform float back = 0.0;   // vento da corrida
uniform float sway = 0.0;
uniform float fit = 0.0;    // folga para a roupa de baixo
varying float low;
""" + FORE + """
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
	if (!IN_SHADOW_PASS) POSITION = fore(PROJECTION_MATRIX, (MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).xyz, (MODELVIEW_MATRIX * vec4(NORMAL, 0.0)).xyz, 0.06);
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

const PIECES := "res://assets/characters/pecas/"
const WORN_OVER := ["cintura", "bracos", "pes", "cabeca", "costas"]  # vao por cima de qualquer traje, na medida dele
const CLOSED := ["bruma_cais", "folha_seca", "meia_capa", "garca_luar"]  # cobrem os ombros tambem pela frente
const COAT := "garca_luar"  # casaco de manga: a do quimono largo nao cabe embaixo
const BOOT := {"botas_trilha": 0.15, "passo_vulto": 0.16, "sapatilhas_rus": 0.145}  # ate onde o calcado esconde o pe; os baixos, 0.095
const BOOT_TOP := 0.228  # onde a bota dele entra na calca

static var _mats := {}
static var _shod := {}  # corpo sem os pes
static var _halves := {}  # corpo montado de tronco + pernas
static var _fits := {}  # peca + corpo -> malha na medida
static var _made := {}  # id -> malha pronta
static var _rooms := {}  # traje -> folga da capa
static var _belts := {}  # traje -> quanto o amuleto sai para a frente
static var _bald := {}  # traje -> malha com o cabelo baixo
static var _rests := {}  # esqueleto dos trajes: osso -> posicao parada


# ------------------------------------------------------------------ vestir

## Poe no modelo tudo o que esta em `worn` (Wardrobe.worn).
static func dress(s: Samurai, worn: Dictionary) -> void:
	var mi := _skin(s)
	if mi == null:
		return
	if not s.has_meta("nascenca"):
		s.set_meta("nascenca", [mi.mesh, mi.skin, mi.get_active_material(0)])
	var born: Array = s.get_meta("nascenca")
	var suit := suit_of(worn)
	var hat: String = worn.get("cabeca", "")
	var got := _suit(suit, born)
	mi.mesh = _flat_hair(suit, got) if hat in FLAT_HAIR or hat.ends_with(Wardrobe.HELM) else got[0]
	mi.skin = got[1]
	_stand(s, got[1])
	for i in mi.mesh.get_surface_count():
		mi.set_surface_override_material(i, born[2] if i < 2 and (i == 1 or suit == Wardrobe.START) else null)
	var cut := "%s|%s" % [suit, mi.mesh != got[0]]  # nome do corpo ja recortado
	if is_piece(worn.get("pes", "")):
		var high: float = BOOT.get(worn["pes"], 0.095)
		mi.mesh = _without_boots(cut, mi.mesh, mi.skin, high) if suit == Wardrobe.START else _without_feet(cut, mi.mesh, high)
	var under := "casaco|%s|%s" % [cut, worn.get("pes", "")]
	if is_piece(worn.get("costas", "")) and (suit == "viajante" or suit.begins_with("+")):
		mi.mesh = _bare_arms(under, mi.mesh, mi.skin)  # a manga larga do quimono furaria a capa
	elif worn.get("costas", "") == COAT and suit != Wardrobe.START:
		mi.mesh = _no_pads(under, mi.mesh)
	elif suit == Wardrobe.START and worn.get("costas", "") != "" and worn["costas"] != "estandarte":
		mi.mesh = _under_cape("%s|%s" % [cut, worn.get("pes", "")], mi.mesh, worn["costas"])
	for slot: String in WORN_OVER:
		var was := s.skeleton.get_node_or_null("Veste_" + slot)
		if was:
			s.skeleton.remove_child(was)
			was.queue_free()
		if not is_piece(worn.get(slot, "")):
			continue
		var over := MeshInstance3D.new()
		over.name = "Veste_" + slot
		over.mesh = _fitted(worn[slot], suit, got[0], got[1])
		over.skin = got[1]
		over.layers = mi.layers
		if slot == "costas" and worn[slot] != COAT:
			over.material_override = _print(over.mesh.surface_get_material(0))
		s.skeleton.add_child(over)
		over.skeleton = NodePath("..")
	for slot: String in BONE:
		if is_piece(worn.get(slot, "")):
			continue
		var node_name := "Veste_" + slot
		var old := s.skeleton.get_node_or_null(node_name)
		if old:
			s.skeleton.remove_child(old)
			old.queue_free()
		var id: String = worn.get(slot, "")
		if id == "" or (slot == "rosto" and (hat in MASK_HIDES or hat.ends_with(Wardrobe.HELM))):
			continue
		var at := BoneAttachment3D.new()
		at.name = node_name
		s.skeleton.add_child(at)
		at.bone_name = BONE[slot]
		var m := model(id)
		m.transform = rests()[BONE[slot]].affine_inverse()  # feitos nas medidas dos trajes
		at.add_child(m)
		if slot == "amuleto":
			m.transform = m.transform * Transform3D(Basis.IDENTITY, Vector3(0, 0, _belt(suit, mi.mesh)))
		if slot == "costas":
			if suit == Wardrobe.START:  # ombros mais altos e largos que os dos trajes
				m.transform = m.transform * Transform3D(Basis.IDENTITY, Vector3(0, 0.035, -0.03))
			for c: Cloak in m.find_children("*", "MeshInstance3D", false, false):
				c.room = _room(suit, mi.mesh)
		for x: VisualInstance3D in m.find_children("*", "VisualInstance3D", true, false) + [m]:
			x.layers |= 2


## O protagonista e os trajes usam os mesmos ossos com outros comprimentos: o
## esqueleto fica na medida do que ele veste. As animacoes so giram os ossos.
static func _stand(s: Samurai, skin: Skin) -> void:
	if s.has_meta("medida") and s.get_meta("medida") == skin:
		return
	s.set_meta("medida", skin)
	var sk := s.skeleton
	var at := _joints(skin)
	for b in sk.get_bone_count():
		var n := sk.get_bone_name(b)
		var up := sk.get_bone_parent(b)
		if up < 0 or not at.has(n) or not at.has(sk.get_bone_name(up)):
			continue
		var rest: Transform3D = at[sk.get_bone_name(up)].affine_inverse() * at[n]
		sk.set_bone_rest(b, rest)
		sk.set_bone_pose_position(b, rest.origin)


## O esqueleto nas medidas dos trajes, seja qual for a roupa (dress() desfaz).
static func stand_common(s: Samurai) -> void:
	_stand(s, _from(Wardrobe.DIR + "viajante.glb")[1])


static func _joints(skin: Skin) -> Dictionary:
	var out := {}
	for i in skin.get_bind_count():
		out[String(skin.get_bind_name(i))] = skin.get_bind_pose(i).affine_inverse()
	return out


## Osso -> lugar dele parado, no esqueleto em que os trajes foram feitos.
static func rests() -> Dictionary:
	if _rests.is_empty():
		_rests = _joints(_from(Wardrobe.DIR + "viajante.glb")[1])
	return _rests


## Leva pontos entre a medida do corpo dele (skin) e a dos trajes. way 1: para a dos trajes.
static func _reshape(arr: Array, skin: Skin, way: float) -> void:
	var mine := _joints(skin)
	var gap := PackedVector3Array()
	for i in skin.get_bind_count():
		var n := String(skin.get_bind_name(i))
		gap.append((rests()[n].origin - mine[n].origin) * way)
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var bn: PackedInt32Array = arr[Mesh.ARRAY_BONES]
	var w: PackedFloat32Array = arr[Mesh.ARRAY_WEIGHTS]
	var per := bn.size() / v.size()
	for i in v.size():
		for k in per:
			v[i] += gap[bn[i * per + k]] * w[i * per + k]
	arr[Mesh.ARRAY_VERTEX] = v


static func _print(from: StandardMaterial3D) -> ShaderMaterial:
	if not _mats.has(from):
		var m := ShaderMaterial.new()
		m.shader = Shaders.of(PRINT)
		m.set_shader_parameter("cor", from.albedo_texture)
		m.set_shader_parameter("rough", from.roughness)
		_mats[from] = m
	return _mats[from]


static func _skin(s: Samurai) -> MeshInstance3D:
	for c in s.skeleton.get_children():
		if c is MeshInstance3D and (c as MeshInstance3D).skin:
			return c
	return null


## Peca com malha propria (tools/trajes/pecas.py), e nao feita em codigo aqui.
static func is_piece(id: String) -> bool:
	return id != "" and ResourceLoader.exists(PIECES + id + ".glb")


## A mesma malha sem os pes, para o calcado entrar no lugar.
static func _without_feet(key: String, from: Mesh, high: float) -> ArrayMesh:
	key += "|%s" % high
	if _shod.has(key):
		return _shod[key]
	var out := ArrayMesh.new()
	for i in from.get_surface_count():
		var arr := from.surface_get_arrays(i)
		var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
		var ix: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
		if i != 1 and i != 2:  # 1 e a cabeca; 2, a calca ou o tronco solto (ver _sewn)
			var keep := PackedInt32Array()
			for t in range(0, ix.size(), 3):
				var c := (v[ix[t]] + v[ix[t + 1]] + v[ix[t + 2]]) / 3.0
				# perto do tornozelo; a barra larga da calca fica
				if c.y < high and (c.y < 0.075 or Vector2(absf(c.x) - 0.165, c.z + 0.03).length() < (0.09 if c.y < 0.115 else 0.062)):
					continue
				keep.append_array([ix[t], ix[t + 1], ix[t + 2]])
			arr[Mesh.ARRAY_INDEX] = keep
			if keep.is_empty():  # a ordem das superficies nao pode mudar
				arr[Mesh.ARRAY_INDEX] = PackedInt32Array([0, 0, 0])
		out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		out.surface_set_material(i, from.surface_get_material(i))
	_shod[key] = out
	return out


## A roupa dele sem as botas: entre a barra da calca e o calcado novo fica a canela.
static func _without_boots(key: String, from: Mesh, skin: Skin, high: float) -> ArrayMesh:
	key += "|%s" % high
	if _shod.has(key):
		return _shod[key]
	var out := ArrayMesh.new()
	var legs: Mesh = _from(PIECES + "pele_pernas.glb")[0]
	for i in from.get_surface_count() + 1:
		var shin := i == from.get_surface_count()
		var arr := legs.surface_get_arrays(0) if shin else from.surface_get_arrays(i)
		if i != 1:
			var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
			var ix: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
			var keep := PackedInt32Array()
			for t in range(0, ix.size(), 3):
				var y := (v[ix[t]].y + v[ix[t + 1]].y + v[ix[t + 2]].y) / 3.0
				if (y > high - 0.02 and y < BOOT_TOP + 0.05) if shin else y > BOOT_TOP:
					keep.append_array([ix[t], ix[t + 1], ix[t + 2]])
			arr[Mesh.ARRAY_INDEX] = keep
			if shin:
				_reshape(arr, skin, -1.0)
				_tuck(arr, from.surface_get_arrays(0)[Mesh.ARRAY_VERTEX])
		out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		out.surface_set_material(i, legs.surface_get_material(0) if shin else from.surface_get_material(i))
	_shod[key] = out
	return out


## Centra a canela na barra da calca e a afina ate caber dentro dela.
static func _tuck(arr: Array, cloth: PackedVector3Array) -> void:
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	for side: float in [-1.0, 1.0]:
		var ring := []  # [centro, raio] da canela e da barra
		for pts: PackedVector3Array in [v, cloth]:
			var near := Array(pts).filter(func(q: Vector3) -> bool: return q.x * side > 0.0 and absf(q.y - BOOT_TOP - 0.02) < 0.025)
			var mid: Vector3 = near.reduce(func(a: Vector3, b: Vector3) -> Vector3: return a + b, Vector3.ZERO) / near.size()
			ring.append([Vector2(mid.x, mid.z), near.reduce(func(a: float, q: Vector3) -> float: return a + Vector2(q.x - mid.x, q.z - mid.z).length(), 0.0) / near.size()])
		var thin := minf(1.0, ring[1][1] * 0.82 / ring[0][1])
		for i in v.size():
			if v[i].x * side > 0.0:
				var flat := Vector2(v[i].x, v[i].z)
				var to: Vector2 = ring[1][0] + (flat - ring[0][0]) * thin
				flat = flat.lerp(to, smoothstep(0.08, 0.19, v[i].y))
				v[i] = Vector3(flat.x, v[i].y, flat.y)
	arr[Mesh.ARRAY_VERTEX] = v


## O quimono do viajante sem as mangas, com o braco nu no lugar.
static func _bare_arms(key: String, from: Mesh, skin_: Skin) -> ArrayMesh:
	if _shod.has(key):
		return _shod[key]
	var arm := []
	for b in skin_.get_bind_count():
		if String(skin_.get_bind_name(b)).contains("Arm"):
			arm.append(b)
	var out := ArrayMesh.new()
	for i in from.get_surface_count():
		var arr := from.surface_get_arrays(i)
		if i == 0:
			var bn: PackedInt32Array = arr[Mesh.ARRAY_BONES]
			var w: PackedFloat32Array = arr[Mesh.ARRAY_WEIGHTS]
			var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
			var ix: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
			var keep := PackedInt32Array()
			for t in range(0, ix.size(), 3):
				var c := (v[ix[t]] + v[ix[t + 1]] + v[ix[t + 2]]) / 3.0
				var gourd := c.y < 1.1 and absf(c.x) < 0.31 and c.z > 0.05
				var held := 0.0
				var n := bn.size() / v.size()
				for k in n:
					if bn[ix[t] * n + k] in arm:
						held += w[ix[t] * n + k]
				if (held > 0.45 or absf(c.x) > 0.19 and c.y > 1.0) and not gourd:
					continue
				keep.append_array([ix[t], ix[t + 1], ix[t + 2]])
			arr[Mesh.ARRAY_INDEX] = keep
		out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		out.surface_set_material(i, from.surface_get_material(i))
	var skin: Mesh = _from(PIECES + "pele_bracos.glb")[0]
	out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, skin.surface_get_arrays(0))
	out.surface_set_material(out.get_surface_count() - 1, skin.surface_get_material(0))
	_shod[key] = out
	return out


## A armadura sem o que passa da largura da manga do casaco (as ombreiras ficam em casa).
static func _no_pads(key: String, from: Mesh) -> ArrayMesh:
	if _shod.has(key):
		return _shod[key]
	var out := ArrayMesh.new()
	for i in from.get_surface_count():
		var arr := from.surface_get_arrays(i)
		if i != 1:
			var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
			var ix: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
			var keep := PackedInt32Array()
			for t in range(0, ix.size(), 3):
				var c := (v[ix[t]] + v[ix[t + 1]] + v[ix[t + 2]]) / 3.0
				var q := Vector3(absf(c.x), c.y, c.z)
				var far := q.distance_to(Geometry3D.get_closest_point_to_segment(q, SHOULDER, ELBOW))
				if q.x > 0.14 and c.y > 1.12 and (far > 0.078 or q.y > 1.455):
					continue
				keep.append_array([ix[t], ix[t + 1], ix[t + 2]])
			arr[Mesh.ARRAY_INDEX] = keep
		out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		out.surface_set_material(i, from.surface_get_material(i))
	_shod[key] = out
	return out


## O corpo que ele esta usando: um traje, ou "tronco+pernas" quando veste pecas soltas.
static func suit_of(worn: Dictionary) -> String:
	if worn.has("tronco") or worn.has("pernas"):
		return "%s+%s" % [worn.get("tronco", ""), worn.get("pernas", "")]
	return worn.get("traje", Wardrobe.START)


static func _suit(id: String, born: Array) -> Array:
	if "+" in id:
		if not _halves.has(id):
			_halves[id] = _sewn(id.get_slice("+", 0), id.get_slice("+", 1))
		return _halves[id]
	if id == Wardrobe.START or not Wardrobe.ready(id):
		return born
	return _from(Wardrobe.DIR + id + ".glb")


static func _from(path: String) -> Array:
	var root: Node3D = load(path).instantiate()
	var mi: MeshInstance3D = root.find_children("*", "MeshInstance3D", true, false)[0]
	var out := [mi.mesh, mi.skin]
	root.free()
	return out


## Costura um corpo de pecas soltas. A metade que falta e a do quimono do viajante.
static func _sewn(top: String, low: String) -> Array:
	var base := _from(Wardrobe.DIR + "viajante.glb")
	var out := ArrayMesh.new()
	var from: Mesh = base[0]
	var add := func(m: Mesh, i: int, arr: Array) -> void:
		out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		out.surface_set_material(out.get_surface_count() - 1, m.surface_get_material(i))
	if top != "" and low != "":
		var m: Mesh = _from(PIECES + top + ".glb")[0]
		add.call(m, 0, m.surface_get_arrays(0))
	else:
		add.call(from, 0, _half(from.surface_get_arrays(0), top == ""))
	add.call(from, 1, from.surface_get_arrays(1))
	for id: String in [top if low == "" else low] + (["pele_bracos"] if top != "" else []) + (["pele_pernas"] if low != "" else []):
		var m: Mesh = _from(PIECES + id + ".glb")[0]
		add.call(m, 0, m.surface_get_arrays(0))
	return [out, base[1]]


## Metade de cima ou de baixo do viajante, cortada na faixa da cintura. O que e
## solto (cabaca, pontas da corda) fica inteiro do lado em que nasceu.
static func _half(arr: Array, upper: bool) -> Array:
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var ix: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
	var keep := PackedInt32Array()
	for t in range(0, ix.size(), 3):
		var c := (v[ix[t]] + v[ix[t + 1]] + v[ix[t + 2]]) / 3.0
		var x := absf(c.x)
		var high := c.y > (0.985 if upper else 0.94) or x > 0.222 and c.y > 0.78 or c.z > 0.155 and c.y > 0.80
		if high == upper:
			keep.append_array([ix[t], ix[t + 1], ix[t + 2]])
	arr[Mesh.ARRAY_INDEX] = keep
	return arr


## Peca da cintura ou dos bracos alargada ate passar por fora do que ele veste.
static func _fitted(id: String, suit: String, body: Mesh, _skin_: Skin) -> Mesh:
	var key := id + "|" + suit
	if _fits.has(key):
		return _fits[key]
	var from: Mesh = _from(PIECES + id + ".glb")[0]
	var arr := from.surface_get_arrays(0)
	var pts := PackedVector3Array()
	for i in body.get_surface_count():
		if i != 1:
			var a := body.surface_get_arrays(i)
			if suit == Wardrobe.START:
				_reshape(a, _skin_, 1.0)
			var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
			for k: int in a[Mesh.ARRAY_INDEX]:  # so os pontos em uso
				pts.append(v[k])
	match Wardrobe.ITEMS[id]["slot"]:
		"cintura": _fit_waist(arr, pts)
		"bracos": _fit_arms(arr, pts)
		"costas": _fit_cape(arr, pts, _skin_ if id == COAT else null)
	if suit == Wardrobe.START:
		_reshape(arr, _skin_, -1.0)
	var out := ArrayMesh.new()
	out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
	out.surface_set_material(0, from.surface_get_material(0))
	if ResourceLoader.exists(PIECES + id + "_mao.webp"):
		_glove(out, id, body, _skin_, id == "ataduras_luta")
	_fits[key] = out
	return out


## Luva: a propria mao de quem veste, um pouco mais grossa e de outro pano.
static func _glove(out: ArrayMesh, id: String, body: Mesh, skin: Skin, bare_tips: bool) -> void:
	var hand := {}  # osso -> ponta de dedo?
	for b in skin.get_bind_count():
		var n := String(skin.get_bind_name(b))
		if ("Hand" in n or "Thumb" in n or "Index" in n or "Middle" in n or "Ring" in n or "Little" in n) and not "Fore" in n:
			hand[b] = "Intermediate" in n or "Distal" in n
	for i in body.get_surface_count():
		if i == 1:
			continue
		var arr := body.surface_get_arrays(i)
		var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
		var nn: PackedVector3Array = arr[Mesh.ARRAY_NORMAL]
		var bn: PackedInt32Array = arr[Mesh.ARRAY_BONES]
		var w: PackedFloat32Array = arr[Mesh.ARRAY_WEIGHTS]
		var ix: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
		var per := bn.size() / v.size()
		var mark := PackedByteArray()
		mark.resize(v.size())
		for k in v.size():
			if absf(v[k].x) < 0.4 or v[k].y > 1.06:
				continue
			var on := 0.0
			var tip := 0.0
			for j in per:
				if hand.has(bn[k * per + j]):
					on += w[k * per + j]
					if hand[bn[k * per + j]]:
						tip += w[k * per + j]
			mark[k] = 1 if on > 0.45 and (tip < 0.5 or not bare_tips) else 0
		var keep := PackedInt32Array()
		for t in range(0, ix.size(), 3):
			if mark[ix[t]] + mark[ix[t + 1]] + mark[ix[t + 2]] == 3:
				keep.append_array([ix[t], ix[t + 1], ix[t + 2]])
		if keep.is_empty():
			continue
		var uv: PackedVector2Array = arr[Mesh.ARRAY_TEX_UV]
		for k in v.size():
			if mark[k]:
				uv[k] = Vector2(v[k].z * 14.0 + absf(v[k].x) * 5.0, v[k].y * 14.0)
				v[k] += nn[k] * 0.0028
		var a2 := []
		a2.resize(Mesh.ARRAY_MAX)
		a2[Mesh.ARRAY_VERTEX] = v
		a2[Mesh.ARRAY_NORMAL] = nn
		a2[Mesh.ARRAY_TEX_UV] = uv
		a2[Mesh.ARRAY_BONES] = bn
		a2[Mesh.ARRAY_WEIGHTS] = w
		a2[Mesh.ARRAY_INDEX] = keep
		out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a2)
		var m := StandardMaterial3D.new()
		m.albedo_texture = load(PIECES + id + "_mao.webp")
		m.roughness = 0.92
		out.surface_set_material(out.get_surface_count() - 1, m)


const ROUND := 36

static func _fit_waist(arr: Array, pts: PackedVector3Array) -> void:
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var far := PackedFloat32Array()  # quanto o corpo sai, em cada angulo, da elipse da peca
	far.resize(ROUND)
	far.fill(1.0)
	for p in pts:
		if p.y < 0.985 or p.y > 1.065 or absf(p.x) > 0.215:
			continue
		var e := Vector2(p.x / 0.165, p.z / 0.125)
		var i := posmod(roundi(e.angle() / TAU * ROUND), ROUND)
		far[i] = maxf(far[i], minf(e.length(), 1.35))
	# liso em volta: um cinto nao entra nos vaos
	var soft := far.duplicate()
	for i in ROUND:
		for k in range(-3, 4):
			soft[i] = maxf(soft[i], far[posmod(i + k, ROUND)] - 0.035 * absi(k))
	for turn in 2:
		var was := soft.duplicate()
		for i in ROUND:
			soft[i] = maxf((was[posmod(i - 1, ROUND)] + was[i] * 2.0 + was[posmod(i + 1, ROUND)]) / 4.0, 1.0)
	for i in v.size():
		var a := Vector2(v[i].x / 0.165, v[i].z / 0.125).angle() / TAU * ROUND
		var lo := floori(a)
		var k := lerpf(soft[posmod(lo, ROUND)], soft[posmod(lo + 1, ROUND)], a - lo)
		var away := Vector2(cos(a / ROUND * TAU) * 0.165, sin(a / ROUND * TAU) * 0.125) * (k - 1.0)
		v[i] += Vector3(away.x, 0, away.y)
	arr[Mesh.ARRAY_VERTEX] = v


## Manto: em cada angulo e altura, passa por fora da ombreira ou da saia da armadura.
static func _fit_cape(arr: Array, pts: PackedVector3Array, sleeved: Skin) -> void:
	const HIGH := 26
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var far := PackedFloat32Array()
	far.resize(ROUND * HIGH)
	var arm := []  # casaco: a manga acompanha o braco, so o corpo dele se ajusta
	if sleeved:
		for b in sleeved.get_bind_count():
			if String(sleeved.get_bind_name(b)).contains("Arm"):
				arm.append(b)
	var bn: PackedInt32Array = arr[Mesh.ARRAY_BONES]
	var w: PackedFloat32Array = arr[Mesh.ARRAY_WEIGHTS]
	var n := bn.size() / v.size()
	for p in pts:
		if sleeved and absf(p.x) > 0.2 or p.y < 0.55 or p.y > 1.52 or absf(p.x) > (0.31 if p.y > 1.2 else 0.23):
			continue
		var c := roundi((Vector2(p.x, p.z + 0.02).angle() / TAU + 1.0) * ROUND) % ROUND
		var r := clampi(floori((p.y - 0.5) / 0.04), 0, HIGH - 1)
		far[r * ROUND + c] = maxf(far[r * ROUND + c], Vector2(p.x, p.z + 0.02).length())
	var soft := far.duplicate()
	for r in HIGH:
		for c in ROUND:
			for dr in range(-1, 2):
				for dc in range(-1, 2):
					if r + dr >= 0 and r + dr < HIGH:
						soft[r * ROUND + c] = maxf(soft[r * ROUND + c], far[(r + dr) * ROUND + posmod(c + dc, ROUND)] - 0.012 * (absi(dr) + absi(dc)))
	for i in v.size():
		var flat := Vector2(v[i].x, v[i].z + 0.02)
		var a := flat.angle() / TAU * ROUND
		var h := clampf((v[i].y - 0.52) / 0.04, 0.0, HIGH - 1.001)
		var r := floori(h)
		var lo := floori(a)
		var near := func(q: int) -> float: return lerpf(soft[q * ROUND + posmod(lo, ROUND)], soft[q * ROUND + posmod(lo + 1, ROUND)], a - lo)
		var need: float = lerpf(near.call(r), near.call(r + 1), h - r) + 0.028
		var more := clampf(need - flat.length(), 0.0, 0.2)
		if sleeved:
			for k in n:
				if bn[i * n + k] in arm and w[i * n + k] > 0.02:
					more = 0.0
		if more > 0.0 and v[i].y < 1.52:
			flat += flat.normalized() * more
			v[i] = Vector3(flat.x, v[i].y, flat.y - 0.02)
	arr[Mesh.ARRAY_VERTEX] = v


const SHOULDER := Vector3(0.183, 1.378, -0.042)
const ELBOW := Vector3(0.323, 1.174, -0.042)
const WRIST := Vector3(0.45, 1.013, 0.028)

static func _fit_arms(arr: Array, pts: PackedVector3Array) -> void:
	var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
	var d := (WRIST - ELBOW).normalized()
	var far := PackedFloat32Array()  # raio do braco vestido, do cotovelo ao punho
	var mine := PackedFloat32Array()
	far.resize(16)
	mine.resize(16)
	for turn in 2:
		for p in (pts if turn == 0 else v):
			var q := Vector3(absf(p.x), p.y, p.z) - ELBOW
			var s := q.dot(d)
			if absf(p.x) < 0.27 or s < -0.05 or s > 0.19:
				continue
			var r := (q - d * s).length()
			var i := clampi(floori((s + 0.05) / 0.24 * 16.0), 0, 15)
			if turn == 0 and r < 0.066:  # manga larga nao conta: a peca fica por baixo dela
				far[i] = maxf(far[i], r)
			elif turn == 1:
				mine[i] = maxf(mine[i], r)
	var grow := 0.0
	for i in 16:
		if mine[i] > 0.0:
			grow = maxf(grow, far[i] + 0.004 - mine[i])
	for i in v.size():
		var m := Vector3(signf(v[i].x), 1, 1)
		var q := v[i] * m - ELBOW
		var off := q - d * q.dot(d)
		v[i] += off.normalized() * minf(grow, 0.035) * m
	arr[Mesh.ARRAY_VERTEX] = v


## Os ombros nus dele sao largos: a pele que a capa esconde recua para nao furar o
## pano. Manto fechado cobre o ombro todo; capa aberta, so as costas.
static func _under_cape(key: String, from: Mesh, id: String) -> ArrayMesh:
	var closed := id in CLOSED
	key += "|manto %s %s" % [closed, id == COAT]
	if _shod.has(key):
		return _shod[key]
	var out := ArrayMesh.new()
	for i in from.get_surface_count():
		var arr := from.surface_get_arrays(i)
		if i == 0:
			var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
			var nn: PackedVector3Array = arr[Mesh.ARRAY_NORMAL]
			for k in v.size():
				var arm := id == COAT and absf(v[k].x) > 0.21  # o antebraco aparece: fica inteiro
				var much := smoothstep(1.2 if arm else 1.13, 1.32 if arm else 1.24, v[k].y) * (1.0 - smoothstep(1.5, 1.56, v[k].y))
				much *= smoothstep(0.075, 0.115, absf(v[k].x)) * 0.024 if closed else smoothstep(0.0, 0.45, -nn[k].z) * 0.024
				if id == COAT and not arm:  # o peito fica inteiro ate a lapela
					much = 0.045 * smoothstep(0.135, 0.185, absf(v[k].x)) * smoothstep(1.13, 1.2, v[k].y) * (1.0 - smoothstep(1.5, 1.56, v[k].y))
				v[k] -= nn[k] * much
			if id == COAT:  # costas, ombros e braco dentro da manga: o casaco cobre por inteiro
				var ix: PackedInt32Array = arr[Mesh.ARRAY_INDEX]
				var keep := PackedInt32Array()
				for t in range(0, ix.size(), 3):
					var c := (v[ix[t]] + v[ix[t + 1]] + v[ix[t + 2]]) / 3.0
					var n := nn[ix[t]] + nn[ix[t + 1]] + nn[ix[t + 2]]
					var x := absf(c.x)
					if x > 0.2 and c.y > 1.32 or x <= 0.2 and c.y > 1.16 and c.y < 1.5 and n.z < -0.6 or x > 0.15 and c.y > 1.36 and n.y > 0.9:
						continue
					keep.append_array([ix[t], ix[t + 1], ix[t + 2]])
				arr[Mesh.ARRAY_INDEX] = keep
			arr[Mesh.ARRAY_VERTEX] = v
		out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		out.surface_set_material(i, from.surface_get_material(i))
	_shod[key] = out
	return out


## Os pontos de tudo o que ele veste, menos a cabeca.
static func _body(from: Mesh) -> PackedVector3Array:
	var out := PackedVector3Array()
	for i in from.get_surface_count():
		if i != 1:
			var a := from.surface_get_arrays(i)
			var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
			for k: int in a[Mesh.ARRAY_INDEX]:
				out.append(v[k])
	return out


## Quanto o pano das costas precisa se afastar para nao entrar no traje.
static func _room(id: String, from: Mesh) -> float:
	if not _rooms.has(id):
		var most := 0.0
		for v: Vector3 in _body(from):
			if v.y > 0.95 and v.y < (1.47 if id == Wardrobe.START else 1.42) and absf(v.x) < 0.31:
				var s := v.x / 0.31
				most = maxf(most, -0.17 + 0.09 * s * s - v.z)
		# de costas nuas, a omoplata sai mais quando o braco vai para a frente
		_rooms[id] = clampf(most + (0.01 if id == Wardrobe.START else 0.0), 0.0, 0.15)
	return _rooms[id]


## O amuleto pende por fora da saia do traje.
static func _belt(id: String, from: Mesh) -> float:
	if not _belts.has(id):
		var most := 0.1
		for v: Vector3 in _body(from):
			if v.y > 0.86 and v.y < 1.0 and absf(v.x - BELT.x) < 0.03:
				most = maxf(most, v.z)
		_belts[id] = most + 0.012 - BELT.z
	return _belts[id]


## A mesma malha com os cachos rentes a cabeca, para o que se poe por cima.
static func _flat_hair(id: String, got: Array) -> ArrayMesh:
	if _bald.has(id):
		return _bald[id]
	var from: Mesh = got[0]
	var out := ArrayMesh.new()
	for i in from.get_surface_count():
		var arr := from.surface_get_arrays(i)
		if i == 1:
			if id == Wardrobe.START:
				_reshape(arr, got[1], 1.0)
			var v: PackedVector3Array = arr[Mesh.ARRAY_VERTEX]
			for k in v.size():
				var q := (v[k] - SKULL) / SKULL_R
				var far := q.length()
				var much := smoothstep(-0.55, -0.2, q.y)
				if far > 0.94 and much > 0.0:
					# o que sobra se acomoda por dentro, sem virar uma casca lisa
					v[k] = v[k].lerp(SKULL + q / far * (0.94 + 0.06 * (1.0 - exp((0.94 - far) * 3.0))) * SKULL_R, much)
			arr[Mesh.ARRAY_VERTEX] = v
			if id == Wardrobe.START:
				_reshape(arr, got[1], -1.0)
		out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		out.surface_set_material(i, from.surface_get_material(i))
	_bald[id] = out
	return out


## Traje num manequim (vitrine e icone): a cabeca vira madeira.
static func mannequin(id: String) -> Node3D:
	var laca := id == Wardrobe.START
	var loose := is_piece(id)
	var root: Node3D = load(Samurai.MODEL if laca else (PIECES if loose else Wardrobe.DIR) + id + ".glb").instantiate()
	if not laca and not loose:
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
	if not kind in ["pano", "chapa", "laca", "porcelana", "palha", "papel"]:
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
		"papel":
			m.albedo_texture = null
			m.roughness = 0.92
			m.metallic_specular = 0.2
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


## Na troca de mapa: solta malhas e materiais guardados.
static func forget() -> void:
	for d: Dictionary in [_mats, _shod, _halves, _fits, _made, _bald]:
		d.clear()


## O acessorio pronto, nas medidas do corpo parado.
static func model(id: String) -> MeshInstance3D:
	if id.ends_with(Wardrobe.HELM) or is_piece(id):  # veio do Meshy junto com a armadura, ou das pranchas
		var root: Node3D = load((PIECES if is_piece(id) else Wardrobe.DIR) + id + ".glb").instantiate()
		var made := (root.find_children("*", "MeshInstance3D", true, false)[0] as MeshInstance3D).duplicate() as MeshInstance3D
		root.free()
		return made
	if not _made.has(id):
		var p := SmithyProps.Piece.new()
		var cloak := SmithyProps.Piece.new()
		match id:
			"chapeu_palha": _straw(p)
			"capuz": _hood(p)
			"barbuta": _barbuta(p)
			"kabuto": _kabuto(p, LACQUER, GOLD, Color(0.42, 0.045, 0.05), "lua")
			"gaviao": _kabuto(p, Color(0.03, 0.05, 0.1), Color(0.24, 0.25, 0.27), Color(0.05, 0.11, 0.3), "asas")
			"sol_bronze": _kabuto(p, Color(0.13, 0.012, 0.018), Color(0.26, 0.12, 0.08), Color(0.02, 0.022, 0.035), "sol")
			"raposa": _fox(p)
			"dentes_ferro": _menpo(p)
			"corvo": _crow(p)
			"faixa": _band(p)
			"mascara_veneza": _venice(p)
			"mascara_oni": _oni(p)
			"mascara_copista": _copyist(p)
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
		wide.append(0.0085)
	p.tube("palha", ring, wide, Color(0.2, 0.12, 0.07), 7)
	for i in 30:  # amarras do aro
		var a := TAU * i / 30.0
		var d := tilt * Vector3(sin(a), 0, cos(a))
		p.tube("palha", [o + d * 0.288 + Vector3(0, 0.012, 0), o + d * 0.311, o + d * 0.288 - Vector3(0, 0.011, 0)], [0.0028, 0.0034, 0.0028], STRAW.darkened(0.25), 5)
	p.tube("palha", [o + tilt * Vector3(0, 0.128, 0), o + tilt * Vector3(0, 0.15, 0), o + tilt * Vector3(0, 0.166, 0), o + tilt * Vector3(0, 0.172, 0)], [0.036, 0.02, 0.011, 0.0], Color(0.26, 0.17, 0.09), 14)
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
static func _kabuto(p: SmithyProps.Piece, coat: Color, trim: Color, lace: Color, crest: String) -> void:
	var dome := func(u: float, v: float) -> Vector3:
		var a := u * TAU
		var t := v * PI / 2.0
		var rib := 1.0 + 0.014 * pow(absf(cos(a * 8.0)), 8.0)
		return Vector3(sin(a) * 0.108 * cos(t) * rib, 1.672 + 0.152 * sin(t), cos(a) * 0.131 * cos(t) * rib - 0.004)
	sheet(p, "laca", 96, 16, dome, func(u: float, _v: float) -> Color: return coat.lerp(trim, 0.35 * pow(absf(cos(u * TAU * 8.0)), 40.0)), MID)
	p.lathe("aco", [Vector2(0.0, 1.818), Vector2(0.02, 1.82), Vector2(0.022, 1.826), Vector2(0.012, 1.835), Vector2(0.0, 1.838)], trim, 14)
	# laminas presas com cordao vermelho
	for row in 4:
		var y1 := 1.682 - row * 0.034
		var r0 := 0.0 + row * 0.022
		var plate := func(u: float, v: float) -> Vector3:
			var a := lerpf(0.95, TAU - 0.95, u)
			var r := r0 + 0.03 * v
			return Vector3(sin(a) * (0.11 + r), y1 - 0.042 * v, cos(a) * (0.13 + r) - 0.004)
		sheet(p, "laca", 48, 3, plate, func(_u: float, v: float) -> Color: return trim.darkened(0.3) if v > 0.9 else coat.lightened(0.03), MID)
		for i in 15:
			var u := (i + 0.5) / 15.0
			var a: Vector3 = plate.call(u, 0.1)
			var b: Vector3 = plate.call(u, 0.85)
			var out := Vector3(a.x, 0.02, a.z).normalized() * 0.003
			p.rod("pano", a + out, b + out, 0.0035, 0.0035, lace, 5)
	var brim := func(u: float, v: float) -> Vector3:
		var a := lerpf(-1.0, 1.0, u)
		return Vector3(sin(a) * (0.108 + 0.02 * v), 1.682 - 0.016 * v, cos(a) * (0.13 + 0.045 * v) - 0.004)
	sheet(p, "laca", 24, 4, brim, func(_u: float, v: float) -> Color: return trim.darkened(0.2) if v > 0.8 else coat, MID)
	for s: float in [-1.0, 1.0]:  # abas viradas ao lado do rosto
		var wing := func(u: float, v: float) -> Vector3: return Vector3(s * (0.118 + 0.045 * u), 1.69 - 0.07 * v, 0.075 + 0.028 * u - 0.01 * v)
		sheet(p, "laca", 4, 6, wing, func(u: float, v: float) -> Color: return trim.darkened(0.2) if u > 0.8 or v < 0.1 or v > 0.9 else (Color(0.3, 0.03, 0.035) if crest == "lua" else coat.lightened(0.06)), Vector3(s * 0.1, 1.6, 0.0))
	match crest:
		"lua": _moon(p)
		"asas": _wings(p)
		"sol": _sun(p)
	for s: float in [-1.0, 1.0]:  # cordao do queixo
		p.tube("pano", [Vector3(s * 0.1, 1.68, 0.02), Vector3(s * 0.093, 1.6, 0.035), Vector3(s * 0.07, 1.54, 0.06), Vector3(0, 1.507, 0.092)], [0.005, 0.005, 0.005, 0.006], lace, 6)


static func _moon(p: SmithyProps.Piece) -> void:
	var moon := func(u: float, v: float) -> Vector3:
		var a := lerpf(-0.42, PI + 0.42, u)
		var fat := 0.034 * pow(sin(u * PI), 0.8) + 0.001
		var r := 0.118 - fat * v
		return Vector3(-cos(a) * r, 1.858 - sin(a) * r * 0.95, 0.143 + 0.012 * absf(cos(a)) + 0.004 * sin(v * PI))
	sheet(p, "chapa", 40, 4, moon, func(_u: float, v: float) -> Color: return GOLD * (1.25 if v < 0.2 or v > 0.8 else 1.05), Vector3(0, 1.85, -0.5))
	p.rod("aco", Vector3(0, 1.705, 0.125), Vector3(0, 1.735, 0.14), 0.012, 0.009, GOLD.darkened(0.2), 8)


## Pena chata, da raiz `a` ate a ponta `b`; `up` da o lado largo.
static func _quill(p: SmithyProps.Piece, kind: String, a: Vector3, b: Vector3, side: Vector3, wide: float, col: Color, edge: Color) -> void:
	var out := (b - a).cross(side).normalized()
	var blade := func(u: float, v: float) -> Vector3:
		var s := (u - 0.5) * 2.0
		var w := wide * pow(sin(clampf(v * 0.86 + 0.14, 0.0, 1.0) * PI), 0.7)
		return a.lerp(b, v) + side * s * w + out * (0.004 * (1.0 - s * s) + 0.003 * sin(v * PI))
	sheet(p, kind, 4, 7, blade, func(u: float, v: float) -> Color: return edge if absf(u - 0.5) < 0.1 or v > 0.95 else col * (0.85 + 0.25 * absf(sin(v * 24.0 + absf(u - 0.5) * 8.0))), a - out)


## Asas de prata abertas na testa, com a cabeca do gaviao no meio.
static func _wings(p: SmithyProps.Piece) -> void:
	var silver := Color(0.62, 0.62, 0.62)
	for s: float in [-1.0, 1.0]:
		for row in 2:
			for i in 9:
				var t := i / 8.0
				var root := Vector3(s * lerpf(0.016, 0.105, t), lerpf(1.7, 1.775, t * t) + 0.006 * row, lerpf(0.15, 0.092, t * t) + 0.005 * row)
				var long := lerpf(0.035, 0.125, pow(t, 0.8)) * (1.0 if row == 0 else 0.55)
				var way := Vector3(s * lerpf(0.85, 0.42, t), lerpf(0.5, 1.0, t), lerpf(0.0, -0.22, t)).normalized()
				var side := way.cross(Vector3(s * 0.25 * t, 0, 1)).normalized()
				_quill(p, "chapa", root, root + way * long, side, 0.0105, silver.darkened(0.12 * row), silver.lightened(0.25))
		p.tube("chapa", [Vector3(s * 0.006, 1.694, 0.155), Vector3(s * 0.05, 1.712, 0.146), Vector3(s * 0.092, 1.752, 0.112), Vector3(s * 0.112, 1.79, 0.086)], [0.0085, 0.0075, 0.006, 0.002], silver, 8)
	p.tube("chapa", [Vector3(0, 1.735, 0.139), Vector3(0, 1.715, 0.156), Vector3(0, 1.695, 0.164), Vector3(0, 1.67, 0.16)], [0.004, 0.0125, 0.0095, 0.001], silver.lightened(0.1), 10)


## Sol de bronze preso na testa.
static func _sun(p: SmithyProps.Piece) -> void:
	var bronze := Color(0.62, 0.42, 0.2)
	var o := Vector3(0, 1.742, 0.142)
	_disc(p, o, 0.04, bronze.darkened(0.15), "chapa")
	for i in 16:
		var a := TAU * i / 16.0
		var d := Vector3(cos(a), sin(a), 0)
		p.tube("chapa", [o + d * 0.012 + Vector3(0, 0, 0.004), o + d * 0.02 + Vector3(0, 0, 0.0055), o + d * (0.035 if i % 2 == 0 else 0.028) + Vector3(0, 0, 0.0035)], [0.003, 0.0032, 0.0004], bronze.lightened(0.12), 6)
	p.tube("chapa", [o + Vector3(0, 0, 0.002), o + Vector3(0, 0, 0.006), o + Vector3(0, 0, 0.0085)], [0.012, 0.0095, 0.0], bronze.lightened(0.2), 14)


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


## Mascara do Copista: rosto liso inteiro, um risco vermelho de cima a baixo.
static func _copyist(p: SmithyProps.Piece) -> void:
	var bone := Color(0.72, 0.67, 0.55)
	const LOW := 1.512
	const TOP := 1.706
	var shape := func(u: float, v: float) -> Vector3:
		var y := lerpf(LOW, TOP, v)
		var half := 0.083 * sqrt(clampf(1.0 - pow(absf((y - 1.62) / 0.116), 2.6), 0.0, 1.0)) + 0.004
		var x := (u - 0.5) * 2.0 * half
		if _eye(x, y, 0.0165, 0.0062) < 1.0:
			return Vector3.INF
		return _on_face(x, y, 0.012 + 0.013 * _bump(x, y, 0, 1.602, 0.013, 0.024) + 0.004 * _bump(absf(x), y, 0.035, 1.655, 0.03, 0.01))
	var tone := func(u: float, v: float) -> Color:
		var y := lerpf(LOW, TOP, v)
		var x := (u - 0.5) * 2.0 * (0.083 * sqrt(clampf(1.0 - pow(absf((y - 1.62) / 0.116), 2.6), 0.0, 1.0)) + 0.004)
		if absf(x - 0.0015 * sin(y * 90.0)) < 0.0048:
			return Color(0.42, 0.02, 0.022)
		if v < 0.03 or v > 0.97 or u < 0.025 or u > 0.975 or _eye(x, y, 0.0165, 0.0062) < 1.35:
			return bone.darkened(0.55)
		return bone * (0.95 + 0.05 * sin(x * 160.0) * sin(y * 130.0))
	sheet(p, "papel", 96, 90, shape, tone, MID)
	for s: float in [-1.0, 1.0]:  # laco preto atras
		p.tube("pano", [Vector3(s * 0.082, 1.65, 0.03), Vector3(s * 0.09, 1.66, -0.02), Vector3(s * 0.06, 1.665, -0.09), Vector3(0, 1.665, -0.114)], [0.0035, 0.0035, 0.0035, 0.0035], Color(0.02, 0.02, 0.022), 5)
		p.tube("pano", [Vector3(0, 1.665, -0.116), Vector3(s * 0.03, 1.682, -0.125), Vector3(s * 0.034, 1.655, -0.128), Vector3(0, 1.663, -0.118)], [0.0035, 0.005, 0.005, 0.0035], Color(0.02, 0.02, 0.022), 5)
		p.tube("pano", [Vector3(0, 1.662, -0.118), Vector3(s * 0.014, 1.61, -0.13), Vector3(s * 0.022, 1.56, -0.127)], [0.0035, 0.004, 0.002], Color(0.02, 0.02, 0.022), 5)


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


## Raposa branca de olhos rasgados, listras vermelhas e a borla de lado.
static func _fox(p: SmithyProps.Piece) -> void:
	var white := Color(0.8, 0.74, 0.64)
	var red := Color(0.38, 0.03, 0.04)
	const TOP := 1.72
	const LOW := 1.508
	var place := func(u: float, v: float) -> Vector2:
		var k := absf(u - 0.5) * 2.0
		return Vector2((u - 0.5) * 0.182, lerpf(LOW + 0.085 * pow(k, 1.7), TOP - 0.016 * pow(k, 3.0), v))
	var slit := func(x: float, y: float) -> float:
		var q := Vector2(absf(x) - 0.035, y - 1.631)
		q = q.rotated(-0.42)
		return Vector2(q.x / 0.02, q.y / (0.0068 * (1.15 - 0.35 * q.x / 0.02))).length()
	var deep := func(x: float, y: float) -> float:
		var ax := absf(x)
		return 0.012 + 0.052 * _bump(x, y, 0, 1.553, 0.021, 0.026) + 0.024 * _bump(x, y, 0, 1.59, 0.017, 0.03) + 0.012 * _bump(ax, y, 0.05, 1.594, 0.022, 0.02) + 0.01 * _bump(ax, y, 0.036, 1.658, 0.028, 0.01) - 0.006 * _bump(x, y, 0, 1.66, 0.012, 0.03)
	var shape := func(u: float, v: float) -> Vector3:
		var q: Vector2 = place.call(u, v)
		if slit.call(q.x, q.y) < 1.0:
			return Vector3.INF
		return _on_face(q.x, q.y, deep.call(q.x, q.y))
	var tone := func(u: float, v: float) -> Color:
		var q: Vector2 = place.call(u, v)
		var ax := absf(q.x)
		if slit.call(q.x, q.y) < 1.5:
			return Color(0.09, 0.03, 0.03)
		if _bump(q.x, q.y, 0, 1.556, 0.0095, 0.0075) > 0.5:
			return Color(0.13, 0.03, 0.03)
		if absf(q.y - 1.532 - 0.35 * ax) < 0.0016 and ax < 0.032:  # boca
			return Color(0.2, 0.04, 0.04)
		for f: Array in [[0.018, 1.697, 1.15, 0.022, 0.0055], [0.05, 1.688, 0.85, 0.024, 0.006], [0.063, 1.585, 0.35, 0.02, 0.005], [0.06, 1.565, 0.45, 0.016, 0.0038]]:
			var d := Vector2(ax - f[0], q.y - f[1]).rotated(-f[2])
			if absf(d.x) < f[3] and absf(d.y) < f[4] * (1.0 - pow(absf(d.x) / f[3], 2.0)):
				return red
		return white * (0.9 + 0.1 * sin(q.x * 300.0) * sin(q.y * 270.0))
	sheet(p, "porcelana", 110, 120, shape, tone, MID)
	for s: float in [-1.0, 1.0]:
		var ear := func(u: float, v: float) -> Vector3:
			var a := (u - 0.5) * 2.4
			var w := 0.026 * (1.0 - pow(v, 1.4))
			return Vector3(s * (0.054 + 0.012 * v) + sin(a) * w, 1.7 + 0.082 * v - 0.008 * absf(a) * (1.0 - v), 0.086 - 0.02 * v + cos(a) * w * 0.55)
		sheet(p, "porcelana", 12, 8, ear, func(u: float, v: float) -> Color: return white if absf(u - 0.5) > 0.28 or v > 0.75 else Color(0.32, 0.1, 0.09), Vector3(s * 0.054, 1.73, 0.0))
		p.tube("pano", [Vector3(s * 0.088, 1.64, 0.03), Vector3(s * 0.09, 1.655, -0.02), Vector3(s * 0.06, 1.66, -0.09), Vector3(0, 1.66, -0.112)], [0.003, 0.003, 0.003, 0.003], Color(0.35, 0.04, 0.05), 5)
	# borla
	var o := Vector3(-0.094, 1.628, 0.03)
	p.rod("aco", o + Vector3(0, 0.006, 0), o - Vector3(0, 0.008, 0), 0.005, 0.005, GOLD, 8)
	p.tube("pano", [o, o - Vector3(0.002, 0.022, 0), o - Vector3(0.002, 0.034, 0), o - Vector3(0.002, 0.04, 0), o - Vector3(0.002, 0.095, 0)], [0.002, 0.004, 0.0085, 0.006, 0.0095], red, 10)


## Meia mascara de ferro: nariz largo, boca aberta e quatro presas.
static func _menpo(p: SmithyProps.Piece) -> void:
	var iron := Color(0.2, 0.195, 0.195)
	var place := func(u: float, v: float) -> Vector2:
		var x := (u - 0.5) * 0.182
		var k := absf(u - 0.5) * 2.0
		return Vector2(x, lerpf(1.498 + 0.06 * pow(k, 2.2), 1.617 + 0.02 * _bump(x, 0, 0, 0, 0.018, 1.0) + 0.012 * smoothstep(0.6, 1.0, k), v))
	var mouth := func(x: float, y: float) -> float: return Vector2(x / 0.042, (y - 1.549 + 7.0 * x * x) / 0.0165).length()
	var deep := func(x: float, y: float) -> float:
		var ax := absf(x)
		var m: float = mouth.call(x, y)
		return 0.014 + 0.028 * _bump(x, y, 0, 1.592, 0.015, 0.016) + 0.012 * _bump(ax, y, 0.017, 1.584, 0.009, 0.009) + 0.013 * _bump(x, y, 0, 1.51, 0.028, 0.012) + 0.009 * _bump(ax, y, 0.052, 1.592, 0.018, 0.016) + 0.007 * exp(-pow((m - 1.2) / 0.22, 2.0)) - 0.02 * smoothstep(1.0, 0.75, m) - 0.004 * _bump(ax, y, 0.05, 1.565, 0.006, 0.02)
	var shape := func(u: float, v: float) -> Vector3:
		var q: Vector2 = place.call(u, v)
		return _on_face(q.x, q.y, deep.call(q.x, q.y))
	var tone := func(u: float, v: float) -> Color:
		var q: Vector2 = place.call(u, v)
		if mouth.call(q.x, q.y) < 0.9:
			return Color(0.012, 0.008, 0.008)
		if v > 0.965 or v < 0.03:
			return iron.lightened(0.2)
		return iron * (0.62 + 14.0 * float(deep.call(q.x, q.y)) + 0.12 * sin(q.x * 410.0) * sin(q.y * 370.0))
	sheet(p, "chapa", 100, 76, shape, tone, MID)
	for s: float in [-1.0, 1.0]:
		var a := _on_face(s * 0.026, 1.557, 0.016)
		p.tube("porcelana", [a, a + Vector3(0, -0.012, 0.004), a + Vector3(-s * 0.001, -0.026, 0.003)], [0.005, 0.0042, 0.0004], Color(0.62, 0.58, 0.5), 8)
		var b := _on_face(s * 0.017, 1.534, 0.014)
		p.tube("porcelana", [b, b + Vector3(0, 0.014, 0.003)], [0.0038, 0.0004], Color(0.62, 0.58, 0.5), 8)
		p.rod("aco", Vector3(s * 0.089, 1.6, 0.045), Vector3(s * 0.096, 1.6, 0.046), 0.007, 0.006, SmithyProps.BRASS.darkened(0.3), 8)
		p.tube("couro", [Vector3(s * 0.092, 1.6, 0.04), Vector3(s * 0.092, 1.625, -0.01), Vector3(s * 0.064, 1.64, -0.085), Vector3(0, 1.645, -0.112)], [0.0038, 0.0038, 0.0038, 0.0038], SmithyProps.LEATHER.darkened(0.3), 6)
		p.tube("couro", [Vector3(s * 0.095, 1.6, 0.046), Vector3(s * 0.1, 1.57, 0.045), Vector3(s * 0.097, 1.53, 0.05)], [0.003, 0.003, 0.0035], SmithyProps.LEATHER.darkened(0.3), 6)


## Penas de corvo em volta dos olhos e o bico comprido.
static func _crow(p: SmithyProps.Piece) -> void:
	var ink := Color(0.012, 0.016, 0.028)
	var blue := Color(0.03, 0.05, 0.1)
	var shape := func(u: float, v: float) -> Vector3:
		var x := (u - 0.5) * 0.168
		var y := lerpf(1.594 + 0.008 * smoothstep(0.0, 0.04, absf(x)), 1.675, v)
		if _eye(x, y, 0.0175, 0.009) < 1.0:
			return Vector3.INF
		return _on_face(x, y, 0.009 + 0.018 * _bump(x, y, 0, 1.612, 0.013, 0.028))
	sheet(p, "laca", 90, 46, shape, func(u: float, v: float) -> Color:
		var x := (u - 0.5) * 0.168
		return GOLD.darkened(0.25) if _eye(x, lerpf(1.594 + 0.008 * smoothstep(0.0, 0.04, absf(x)), 1.675, v), 0.0175, 0.009) < 1.34 else ink, MID)
	for s: float in [-1.0, 1.0]:
		for row in 3:
			var n := 10 - row
			for i in n:
				var t := (i + 0.5 * (row % 2)) / (n - 1.0)
				var a := lerpf(-0.75, 1.75, t)  # de baixo da maca ate o meio da testa
				var d := Vector2(cos(a), sin(a))
				var q := Vector2(0.036, 1.632) + Vector2(d.x * 0.03, d.y * 0.024) * (1.0 + 0.32 * (2 - row))
				q.x = clampf(q.x, 0.004, 0.087)
				var root := _on_face(s * q.x, q.y, 0.013 + 0.003 * row)
				var way := Vector3(s * d.x, d.y + 0.22, -0.42 * absf(d.x) + 0.05).normalized()
				var side := way.cross(Vector3(s * 0.4, 0, 1)).normalized()
				_quill(p, "laca", root, root + way * lerpf(0.046, 0.026, row / 2.0), side, 0.0085, ink.lerp(blue, 0.25 + 0.35 * ((i + row) % 3) / 2.0), blue.lightened(0.12))
		p.tube("couro", [Vector3(s * 0.086, 1.64, 0.035), Vector3(s * 0.09, 1.655, -0.02), Vector3(s * 0.06, 1.66, -0.09), Vector3(0, 1.66, -0.112)], [0.004, 0.004, 0.004, 0.004], SmithyProps.LEATHER.darkened(0.2), 6)
	p.tubes.tube("laca", [Vector3(0, 1.645, 0.112), Vector3(0, 1.622, 0.142), Vector3(0, 1.596, 0.166), Vector3(0, 1.566, 0.18), Vector3(0, 1.536, 0.182)], [Vector2(0.008, 0.006), Vector2(0.0165, 0.014), Vector2(0.0135, 0.0125), Vector2(0.0075, 0.0075), Vector2(0.0006, 0.0006)], [ink, blue, ink.lightened(0.08), ink, ink], 12)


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
