class_name Merchant
extends Node3D
## O velho do mercado, que compra de tudo, e a banca dele: encapuzado, rosto na
## sombra, debaixo de um arco de ferradura. A banca e de souk marroquino: azulejo
## zellige, lanternas de latao vazado, tapetes, especiarias, cha e balanca.
## Tudo o que nao se mexe vira uma malha por material (_show junta, _bake entrega).
## A origem e o meio do balcao, no chao; +Z e o lado do freguês.

const BODY := "res://assets/characters/enemies/ronin/ronin.glb"
const ANIMS := "res://assets/animations/mercador.res"
const CLOAK := Color(0.2, 0.12, 0.15)
const GOLD := Color(0.86, 0.62, 0.24)
const BRASS := Color(0.7, 0.5, 0.22)
const TOP := 1.0  # altura do balcao
const STAND := Vector3(0, 0.1, -1.02)  # onde ele fica
const FAR := 55.0

var player: Player
var body: Samurai
var beam: Node3D  # travessao da balanca
var lamp: OmniLight3D
var flame: StandardMaterial3D
var glass := []  # a luz que passa pelos furos das lanternas
var heap := {}  # [material, distancia] -> pecas a juntar
var talking := false
var sway := 0.0  # balanco da balanca depois de uma venda
var clock := 0.0
var luck := RandomNumberGenerator.new()


static func place(v: Abrigo) -> Merchant:
	var m := Merchant.new()
	m.name = "Mercador"
	m.transform = (v.built["mercado"] as Transform3D) * Transform3D(Basis.IDENTITY, Vector3(-2.88, 0, 4.1))
	v.add_child(m)
	# atras do balcao nao se passa: ele, a estante e o pano do fundo
	v._solid(m.global_transform, Vector3(4.0, 2.4, 1.2), Vector3(0, 1.2, -1.75))
	return m


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS  # ele continua vivo com o jogo parado na venda
	luck.seed = 1313
	_arch()
	_counter()
	_cloths()
	_lanterns()
	_table()
	_floor()
	_scales()
	_bake()
	_old_man()


## Perto do balcao, do lado do freguês.
func in_reach(p: Vector3) -> bool:
	var q := global_transform.affine_inverse() * p
	return absf(q.x) < 2.1 and q.z > 0.7 and q.z < 2.9 and absf(q.y) < 1.2


func _process(delta: float) -> void:
	clock += delta
	if player:
		var d := player.global_position.distance_to(global_position)
		visible = d < FAR
		if body.anim.active != (d < 32.0):
			body.anim.active = d < 32.0
		if d > 32.0:
			return
	var flick := 0.9 + 0.07 * sin(clock * 9.0) + 0.05 * sin(clock * 23.0 + 1.0)
	lamp.light_energy = 2.6 * flick
	flame.emission_energy_multiplier = 1.5 * flick
	for i in glass.size():
		(glass[i] as StandardMaterial3D).emission_energy_multiplier = 2.1 + 0.35 * sin(clock * (3.1 + i) + i * 2.0)
	sway = move_toward(sway, 0.0, delta * 0.12)
	beam.rotation.z = 0.05 + sway * sin(clock * 5.0)


# ------------------------------------------------------------------ gestos

func greet() -> void:
	talking = true
	_gesture("Idle_Talking")


func bye() -> void:
	talking = false
	body.play("Idle_FoldArms", 0.5)


## Fechou negocio: assente e a balanca se mexe.
func agree() -> void:
	sway = 0.2
	_gesture("Yes")


func refuse() -> void:
	_gesture("Idle_No")


func _gesture(an: String) -> void:
	body.play(an, 0.3)
	if an != "Idle_Talking":
		body.anim.queue("Idle_Talking")


# ------------------------------------------------------------------ o velho

func _old_man() -> void:
	body = Samurai.new()
	body.model_path = BODY
	body.anims_path = ANIMS
	body.weapon_path = ""
	body.with_sheath = false
	body.tint = Color(0.3, 0.26, 0.3)
	body.position = STAND
	body.scale = Vector3.ONE * 1.14
	add_child(body)
	for n in ["Idle_Talking", "Idle_FoldArms"]:
		body.anim.get_animation(n).loop_mode = Animation.LOOP_LINEAR
	body.play("Idle_FoldArms", 0.0)
	body.anim.seek(1.0, true)
	_hood()
	_mantle()


func _on_bone(bone: String) -> BoneAttachment3D:
	var a := BoneAttachment3D.new()
	body.skeleton.add_child(a)
	a.bone_name = bone
	return a


## Pecas presas ao osso, escritas no espaco do corpo em repouso (de pe, +Z frente).
func _rest_frame(bone: String) -> Transform3D:
	return body.skeleton.get_bone_global_rest(body.skeleton.find_bone(bone)).affine_inverse()


func _hood() -> void:
	var slot := _on_bone("Head")
	var frame := _rest_frame("Head")
	var mid := Vector3(0, 1.655, 0.0)  # meio da cabeca em repouso
	# u: da borda esquerda, por cima e por tras, ate a direita; w: da borda da frente para a nuca
	var shape := func(u: float, w: float) -> Vector3:
		var a := lerpf(-2.35, 2.35, u)  # em volta da abertura do rosto
		var open := 0.142 + 0.028 * sin(w * PI) - 0.1 * smoothstep(0.55, 1.0, w)
		var p := Vector3(sin(a) * open * 0.98, cos(a) * open * 1.22, 0.0)
		p.z = 0.135 - 0.32 * w + 0.05 * maxf(cos(a), 0.0) * (1.0 - w)  # a aba avanca sobre a testa
		p.y += 0.035 * maxf(cos(a), 0.0) * sin(w * 2.6) - 0.05 * smoothstep(0.6, 1.0, w)
		p.x *= 1.0 + 0.02 * sin(a * 9.0) * (1.0 - w)
		if cos(a) < 0.0:  # embaixo, o pano cai sobre os ombros
			p.x *= 1.0 + 0.5 * -cos(a)
			p.y -= 0.06 * -cos(a)
		return mid + p
	var tone := func(u: float, w: float) -> Color:
		return CLOAK.lightened(0.05 + 0.04 * sin(u * 40.0)) if w < 0.06 else CLOAK.darkened(0.12 * sin(u * 26.0 + w * 5.0))
	Goods._put(slot, Goods.sheet(36, 12, shape, tone), Goods.skin(0.0, 0.95), frame)
	# a sombra do rosto: um veu escuro, e so os olhos passam
	var veil := StandardMaterial3D.new()
	veil.albedo_color = Color(0.012, 0.01, 0.016, 0.8)
	veil.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	veil.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	var egg := SphereMesh.new()
	egg.radius = 0.5
	egg.height = 1.0
	egg.radial_segments = 20
	egg.rings = 12
	Goods._put(slot, egg, veil, frame * Transform3D(Basis.from_scale(Vector3(0.225, 0.29, 0.25)), mid + Vector3(0, 0.02, 0.035)))
	var ember := StandardMaterial3D.new()
	ember.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	ember.albedo_color = Color(1.0, 0.62, 0.22)
	for s: float in [-1.0, 1.0]:
		Goods._put(slot, egg, ember, frame * Transform3D(Basis(Vector3.BACK, s * 0.22) * Basis.from_scale(Vector3(0.021, 0.0085, 0.01)), mid + Vector3(s * 0.034, 0.028, 0.158)))
	# barba comprida e grisalha, em mechas, e o bigode
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in 38:
		var row := i % 2  # duas camadas
		var a := lerpf(-1.75, 1.75, (i + 0.5) / 38.0)
		var long := (0.36 - 0.1 * row) * (1.0 - 0.55 * pow(absf(a) / 1.75, 1.6)) * luck.randf_range(0.82, 1.1)
		var from := mid + Vector3(sin(a) * 0.066, -0.05 + 0.035 * absf(sin(a)), 0.07 + cos(a) * (0.052 + 0.012 * row))
		var wave := luck.randf() * TAU
		var way := func(v: float) -> Vector3:
			return from + Vector3(-sin(a) * 0.045 * v * v + 0.008 * sin(v * 5.0 + wave), -long * v, 0.03 * sin(v * 2.6) + 0.006 * cos(v * 6.0 + wave))
		var thick := func(v: float) -> float: return 0.0125 * pow(1.0 - v * 0.97, 0.7) * minf(0.25 + v * 6.0, 1.0)
		st.append_from(_tube(way, thick, Color(0.6, 0.59, 0.57).darkened(luck.randf_range(0.0, 0.42)), 7), 0, Transform3D.IDENTITY)
	for s: float in [-1.0, 1.0]:
		for i in 3:
			var way := func(v: float) -> Vector3:
				return mid + Vector3(s * (0.006 + 0.052 * v), -0.04 - 0.012 * i - 0.075 * v * v, 0.142 - 0.03 * v * v + 0.004 * i)
			st.append_from(_tube(way, func(v: float) -> float: return 0.0095 * (1.0 - v * 0.8), Color(0.62, 0.61, 0.59).darkened(0.12 * i), 6), 0, Transform3D.IDENTITY)
	Goods._put(slot, st.commit(), Goods.skin(0.0, 0.85), frame)


## Manto sobre os ombros, aberto na frente, com um broche.
func _mantle() -> void:
	var slot := _on_bone("UpperChest")
	var frame := _rest_frame("UpperChest")
	var shape := func(u: float, w: float) -> Vector3:
		var a := lerpf(0.32, TAU - 0.32, u)
		var wide := lerpf(0.105, 0.3, pow(w, 0.55))
		var deep := lerpf(0.1, 0.205, pow(w, 0.6))
		var fold := 1.0 + 0.05 * w * sin(a * 11.0)
		return Vector3(sin(a) * wide * fold, 1.545 - 0.42 * pow(w, 1.35) + 0.012 * w * sin(a * 11.0), cos(a) * deep * fold - 0.01)
	var tone := func(u: float, w: float) -> Color:
		if w > 0.93 or u < 0.03 or u > 0.97:
			return Color(0.72, 0.48, 0.18)
		return CLOAK.darkened(0.16 + 0.16 * sin(lerpf(0.32, TAU - 0.32, u) * 11.0) * w)
	Goods._put(slot, Goods.sheet(60, 10, shape, tone), Goods.skin(0.0, 0.95), frame)
	var pin := Goods.lathe([[0.0, 0.012], [0.014, 0.01], [0.026, 0.003], [0.028, 0.0], [0.0, 0.0]], GOLD, 16)
	Goods._put(slot, pin, Goods.skin(0.9, 0.3), frame * Transform3D(Basis(Vector3.RIGHT, PI / 2), Vector3(0, 1.4, 0.165)))
	# cordao com amuletos
	var k := MeshKit.new()
	for i in 17:
		var t := i / 8.0 - 1.0
		k.cone(0.011, 0.011, 0.018, Vector3(t * 0.085, 1.2 + 0.2 * t * t, 0.21 - 0.05 * t * t), Color(0.82, 0.76, 0.6) if i % 4 else Color(0.42, 0.1, 0.08), 7)
	Goods._put(slot, k.mesh(), Goods.skin(0.0, 0.6), frame)


# ------------------------------------------------------------------ a banca

## Guarda a peca para juntar com as outras do mesmo material.
func _show(m: Mesh, mat: Material, t := Transform3D.IDENTITY, far := 55.0) -> void:
	var key := [mat, far]
	if not heap.has(key):
		heap[key] = []
	heap[key].append([m, t])


func _bake() -> void:
	for key: Array in heap:
		var mi := Goods._put(self, Goods.weld(heap[key]), key[0])
		mi.visibility_range_end = key[1]
		if float(key[1]) < 30.0 or key[0] == flame or key[0] in glass:
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	heap.clear()


func _paint(m: Mesh, metal: float, rough: float, t := Transform3D.IDENTITY, far := 24.0) -> void:
	# poucos acabamentos: assim quase tudo cabe nas mesmas malhas
	var kind := [0.8, 0.28] if metal >= 0.5 else [0.0, 0.2 if rough < 0.4 else 0.6 if rough < 0.72 else 0.9]
	_show(m, Goods.skin(kind[0], kind[1]), t, 24.0 if far < 40.0 else 55.0)


func _at(p: Vector3, size := 1.0, yaw := 0.0) -> Transform3D:
	return Transform3D(Basis(Vector3.UP, yaw).scaled(Vector3.ONE * size), p)


func _prop(file: String, p: Vector3, size := 1.0, yaw := 0.0) -> void:
	var e := Goods.prop(file)
	_show(e[0], e[1], _at(p, size, yaw) * (e[2] as Transform3D), 24.0)


func _item(id: String, t: Transform3D) -> void:
	var m := Goods.model(id)
	for mi: MeshInstance3D in m.get_children():
		_show(mi.mesh, mi.material_override, t * mi.transform, 24.0)
	m.free()


## Perfil girado, com foto em volta: [[raio, altura], ...].
func _turned(profile: Array, sides: int, round_uv: float, tall_uv: float) -> ArrayMesh:
	var f := func(u: float, v: float) -> Vector3:
		var q := v * (profile.size() - 1)
		var e: Array = profile[int(roundf(q))]
		return Vector3(sin(u * TAU) * float(e[0]), e[1], cos(u * TAU) * float(e[0]))
	var m := Goods.sheet(sides, profile.size() - 1, f, Callable())
	var a := m.surface_get_arrays(0)
	var uv: PackedVector2Array = a[Mesh.ARRAY_TEX_UV]
	for i in uv.size():
		uv[i] *= Vector2(round_uv, tall_uv)
	a[Mesh.ARRAY_TEX_UV] = uv
	var out := ArrayMesh.new()
	out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	return out


## Cano que segue um caminho: way(v) -> ponto, thick(v) -> raio.
func _tube(way: Callable, thick: Callable, col: Color, n := 12) -> ArrayMesh:
	var f := func(u: float, v: float) -> Vector3:
		var p: Vector3 = way.call(v)
		var d := ((way.call(v + 0.02) as Vector3) - p).normalized()
		var side := d.cross(Vector3.BACK).normalized()
		return p + (side * cos(u * TAU) + side.cross(d) * sin(u * TAU)) * float(thick.call(v))
	return Goods.sheet(8, n, f, func(_u: float, _v: float) -> Color: return col)


## Pano com foto: point(u, v) e quantas vezes a foto se repete.
func _fabric(file: String, nu: int, nv: int, rep: Vector2, point: Callable, far := 55.0) -> void:
	var m := Goods.sheet(nu, nv, point, Callable())
	var a := m.surface_get_arrays(0)
	var uv: PackedVector2Array = a[Mesh.ARRAY_TEX_UV]
	for i in uv.size():
		uv[i] *= rep
	a[Mesh.ARRAY_TEX_UV] = uv
	var out := ArrayMesh.new()
	out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	_show(out, Goods.printed(file, 0.0, 0.95, false), Transform3D.IDENTITY, far)


## Parede do fundo: arco de ferradura com aduelas de duas cores e azulejo em volta.
func _arch() -> void:
	const R := 0.9  # raio do arco
	const HUB := Vector3(0, 1.88, -1.98)
	const LOW := 2.18  # ate onde a ferradura fecha (radianos a partir do topo)
	const WIDE := 2.12
	const HIGH := 3.36
	var leg := R * sin(LOW)
	var foot := HUB.y + R * cos(LOW)
	# w de 0 a 1: perna esquerda, volta do arco, perna direita -> [ponto, para fora]
	var line := func(w: float) -> Array:
		if w < 0.1:
			return [Vector3(-leg, lerpf(0.0, foot, w / 0.1), HUB.z), Vector3.LEFT]
		if w > 0.9:
			return [Vector3(leg, lerpf(foot, 0.0, (w - 0.9) / 0.1), HUB.z), Vector3.RIGHT]
		var a := lerpf(-LOW, LOW, (w - 0.1) / 0.8)
		var d := Vector3(sin(a), cos(a), 0)
		return [HUB + d * R, d]
	var edge := func(e: Array) -> Vector3:  # da curva ate a borda do retangulo
		var p: Vector3 = e[0]
		var d: Vector3 = e[1]
		var t := 9.0
		if absf(d.x) > 0.001:
			t = minf(t, (WIDE * signf(d.x) - p.x) / d.x)
		if d.y > 0.001:
			t = minf(t, (HIGH - p.y) / d.y)
		if d.y < -0.001:
			t = minf(t, p.y / -d.y)
		return p + d * t
	var wall := SurfaceTool.new()
	wall.begin(Mesh.PRIMITIVE_TRIANGLES)
	var band := MeshKit.new()
	const N := 80
	for i in N:
		var a: Array = line.call(float(i) / N)
		var b: Array = line.call(float(i + 1) / N)
		var q := [a[0], b[0], edge.call(b), edge.call(a)]
		for j: int in [0, 2, 1, 0, 3, 2]:
			var p: Vector3 = q[j]
			wall.set_uv(Vector2(p.x, -p.y) / 0.92 + Vector2(0.25, 0.02))
			wall.set_normal(Vector3.BACK)
			wall.set_tangent(Plane(1, 0, 0, 1))
			wall.set_color(Color.WHITE)
			wall.add_vertex(p)
		# aduelas: creme e barro, com filete azul e dourado por fora
		var lift := Vector3(0, 0, 0.07)
		var o0: Vector3 = a[1]
		var o1: Vector3 = b[1]
		var tone := Color(0.8, 0.7, 0.52) if (i / 4) % 2 else Color(0.5, 0.15, 0.08)
		var p0: Vector3 = a[0]
		var p1: Vector3 = b[0]
		band.quad(p0 + lift, p1 + lift, p1 + o1 * 0.2 + lift, p0 + o0 * 0.2 + lift, Vector3.BACK, tone.darkened(0.06 * float(i % 4 == 0)))
		band.quad(p0 + lift, p1 + lift, p1 - lift * 6.0, p0 - lift * 6.0, -o0, Color(0.62, 0.5, 0.36))
		for e: Array in [[0.2, 0.235, 0.09, Color(0.8, 0.54, 0.18)], [0.235, 0.29, 0.075, Color(0.05, 0.16, 0.36)], [0.29, 0.31, 0.085, Color(0.8, 0.54, 0.18)], [-0.012, 0.012, 0.085, Color(0.8, 0.54, 0.18)]]:
			var z := Vector3(0, 0, e[2])
			band.quad(p0 + o0 * float(e[0]) + z, p1 + o1 * float(e[0]) + z, p1 + o1 * float(e[1]) + z, p0 + o0 * float(e[1]) + z, Vector3.BACK, e[3])
			band.quad(p0 + o0 * float(e[1]) + z, p1 + o1 * float(e[1]) + z, p1 + o1 * float(e[1]), p0 + o0 * float(e[1]), o0, (e[3] as Color).darkened(0.35))
	_show(wall.commit(), Goods.printed("zellige", 0.0, 0.2))
	_paint(band.mesh(), 0.1, 0.55, Transform3D.IDENTITY, 55.0)
	# moldura dourada e o recuo escuro atras do velho, com pano azul-noite
	var k := MeshKit.new()
	for x: float in [-WIDE, WIDE]:
		k.box(Vector3(0.09, HIGH, 0.16), Vector3(x, HIGH / 2, HUB.z + 0.04), Color(0.3, 0.12, 0.07))
	k.box(Vector3(WIDE * 2.0 + 0.1, 0.12, 0.16), Vector3(0, HIGH, HUB.z + 0.04), Color(0.3, 0.12, 0.07))
	_paint(k.mesh(), 0.0, 0.6, Transform3D.IDENTITY, 55.0)
	var night := func(u: float, v: float) -> Vector3:
		return Vector3(lerpf(-1.1, 1.1, u), 2.95 - 2.95 * v, -2.4 + 0.045 * sin(u * 44.0))
	var blue := func(u: float, v: float) -> Color:
		return Color(0.05, 0.08, 0.2).darkened(0.35 * (0.5 + 0.5 * sin(u * 44.0)) + 0.25 * v)
	_paint(Goods.sheet(84, 6, night, blue), 0.0, 0.85, Transform3D.IDENTITY, 55.0)


## Balcao: frente de azulejo entre frisos dourados, tampo de madeira e uma passadeira.
func _counter() -> void:
	var tile := SurfaceTool.new()
	tile.begin(Mesh.PRIMITIVE_TRIANGLES)
	for face: Array in [[Vector3(-2.0, 0, 0.815), Vector3(4.0, 0, 0)], [Vector3(2.015, 0, 0.8), Vector3(0, 0, -1.6)], [Vector3(-2.015, 0, -0.8), Vector3(0, 0, 1.6)]]:
		var o: Vector3 = face[0]
		var along: Vector3 = face[1]
		var out := along.cross(Vector3.UP).normalized()
		for c: Vector2 in [Vector2(0, 0), Vector2(0, 1), Vector2(1, 1), Vector2(0, 0), Vector2(1, 1), Vector2(1, 0)]:
			tile.set_uv(Vector2(c.x * along.length(), -c.y * 0.96) / 0.64)
			tile.set_normal(out)
			tile.set_tangent(Plane(along.normalized(), 1))
			tile.set_color(Color.WHITE)
			tile.add_vertex(o + along * c.x + Vector3.UP * 0.96 * c.y)
	_show(tile.commit(), Goods.printed("zellige", 0.0, 0.2))
	var w := MeshKit.new()
	w.mat = MapMaterials.village(MapMaterials.build())
	w.box(Vector3(4.16, 0.06, 1.74), Vector3(0, TOP - 0.02, 0.01), Color(0.3, 0.17, 0.1, 0.6))
	for x: float in [-2.05, 2.05]:
		w.box(Vector3(0.12, 3.2, 0.12), Vector3(x, 1.6, 0.68), Color(0.27, 0.14, 0.08, 0.6))
	w.box(Vector3(4.3, 0.12, 0.12), Vector3(0, 3.16, 0.68), Color(0.27, 0.14, 0.08, 0.6))
	_show(w.mesh(), w.mat)
	var k := MeshKit.new()
	for y: float in [0.05, 0.9]:
		k.box(Vector3(4.08, 0.05, 0.05), Vector3(0, y, 0.825), GOLD.darkened(0.12))
	k.box(Vector3(4.2, 0.022, 0.03), Vector3(0, TOP - 0.02, 0.885), GOLD)
	for x: float in [-2.05, 2.05]:
		for y: float in [1.1, 1.18, 2.7, 2.78]:
			k.box(Vector3(0.15, 0.03, 0.15), Vector3(x, y, 0.68), GOLD)
	_paint(k.mesh(), 0.6, 0.35, Transform3D.IDENTITY, 55.0)
	# passadeira: do lado do velho ate cair na frente
	_fabric("kilim_indigo", 10, 24, Vector2.ONE, func(u: float, v: float) -> Vector3:
		var x := 0.08 + (u - 0.5) * 1.0
		var run := v * 2.12
		if run < 1.6:
			return Vector3(x, TOP + 0.018 + 0.003 * sin(run * 11.0 + u * 5.0), run - 0.72)
		return Vector3(x, TOP + 0.016 - (run - 1.6), 0.915 + 0.012 * sin(u * 14.0) * (run - 1.6) * 2.0))
	_fringe(Vector3(-0.42, TOP - 0.5, 0.92), Vector3(1.0, 0, 0), Vector3(0, -0.075, 0), 36)


func _fringe(from: Vector3, along: Vector3, fall: Vector3, n: int) -> void:
	var k := MeshKit.new()
	var side := along.normalized() * 0.008
	for i in n:
		var p := from + along * ((i + 0.5) / n)
		var sway_i := side * 0.7 * sin(i * 2.3)
		k.quad(p - side, p + side, p + side * 0.6 + fall + sway_i, p - side * 0.6 + fall + sway_i, Vector3(0, 1, 1), Color(0.86, 0.76, 0.56).darkened(0.18 * float(i % 3) / 2.0))
	_paint(k.mesh(), 0.0, 0.95)


## Teto listrado em ondas, sanefa recortada com borlas, cortinas presas e tapetes nos lados.
func _cloths() -> void:
	_fabric("listras", 24, 24, Vector2(4, 1), func(u: float, v: float) -> Vector3:
		return Vector3(lerpf(-2.1, 2.1, u), 3.36 - 0.3 * pow(absf(sin(v * PI * 2.0)), 0.8) - 0.05 * sin(u * PI), lerpf(-1.98, 0.66, v)))
	const WAVES := 9.0
	var dip := func(u: float) -> float: return 0.24 + 0.19 * pow(absf(sin(u * PI * WAVES)), 0.6)
	var front := func(u: float, v: float) -> Vector3:
		return Vector3(lerpf(-2.14, 2.14, u), 3.34 - float(dip.call(u)) * v, 0.86 + 0.02 * sin(u * PI * WAVES * 2.0) * v)
	var tone := func(u: float, v: float) -> Color:
		if v > 0.86 or (v > 0.7 and v < 0.76):
			return GOLD.darkened(0.12)
		return Color(0.42, 0.05, 0.06).darkened(0.12 * sin(u * PI * WAVES * 2.0)) if v < 0.7 else Color(0.03, 0.2, 0.24)
	_paint(Goods.sheet(108, 14, front, tone), 0.0, 0.8, Transform3D.IDENTITY, 55.0)
	for i in 9:
		_tassel(Vector3(lerpf(-2.14, 2.14, (i + 0.5) / WAVES), 2.915, 0.87), 0.9, [Color(0.66, 0.42, 0.14), Color(0.03, 0.26, 0.3)][i % 2])
	for s: float in [-1.0, 1.0]:  # cortinas da frente, amarradas
		var fold := func(u: float, v: float) -> Vector3:
			var tie := 1.0 - 0.7 * exp(-pow((v - 0.55) * 3.6, 2.0))
			return Vector3(s * (2.12 - lerpf(0.6, 0.36, v) * u * tie), 3.2 - 2.1 * v, 0.74 + 0.045 * sin(u * 30.0) * tie)
		var teal := func(u: float, v: float) -> Color:
			if u > 0.93 or v > 0.97:
				return GOLD.darkened(0.15)
			return Color(0.02, 0.17, 0.2).darkened(0.3 * (0.5 + 0.5 * sin(u * 30.0)))
		_paint(Goods.sheet(30, 24, fold, teal), 0.0, 0.8, Transform3D.IDENTITY, 55.0)
		_tassel(Vector3(s * 1.93, 2.06, 0.82), 1.5, Color(0.66, 0.42, 0.14))
		var k := MeshKit.new()
		k.box(Vector3(0.24, 0.05, 0.13), Vector3(s * 2.02, 2.05, 0.75), GOLD, 0.0, -s * 0.25)
		_paint(k.mesh(), 0.2, 0.5)
		# tapete estendido na lateral, do teto quase ao chao
		_fabric("kilim_vermelho" if s < 0.0 else "kilim_indigo", 8, 16, Vector2.ONE, func(u: float, v: float) -> Vector3:
			return Vector3(s * (2.1 + 0.02 * sin(v * 7.0 + u * 4.0)), 2.95 - 2.5 * v, lerpf(-1.78, -0.52, u)))
		_fringe(Vector3(s * 2.1, 0.45, -1.78), Vector3(0, 0, 1.26), Vector3(0, -0.09, 0), 36)


func _tassel(p: Vector3, size: float, col: Color) -> void:
	var tone := func(i: int, a: float) -> Color: return GOLD if i in [2, 3, 4] else col.darkened(0.3 * (0.5 + 0.5 * sin(a * 6.0)) if i > 4 else 0.0)
	_paint(Goods.lathe([[0.003, 0.02], [0.003, 0.0], [0.012, -0.005], [0.015, -0.014], [0.009, -0.024], [0.014, -0.03], [0.02, -0.1], [0.0, -0.096]], col, 10, tone), 0.0, 0.7, _at(p, size))


# ------------------------------------------------------------------ lanternas

func _light(col: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_texture = load(Goods.DIR + "lanterna_cor.jpg")
	m.normal_enabled = true
	m.normal_texture = load(Goods.DIR + "lanterna_relevo.jpg")
	m.metallic = 0.65
	m.roughness = 0.35
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.emission_enabled = true
	m.emission_operator = BaseMaterial3D.EMISSION_OP_MULTIPLY
	m.emission_texture = load(Goods.DIR + "lanterna_luz.jpg")
	m.emission = col
	glass.append(m)
	return m


## Lanternas de latao vazado, de tres formas e tres luzes, em alturas diferentes.
func _lanterns() -> void:
	flame = StandardMaterial3D.new()
	flame.albedo_color = Color(1.0, 0.72, 0.34)
	flame.emission_enabled = true
	flame.emission = Color(1.0, 0.56, 0.18)
	var lit := [_light(Color(1.0, 0.6, 0.2)), _light(Color(1.0, 0.16, 0.08)), _light(Color(0.1, 0.62, 0.75))]
	var forms := [
		# cebola
		[_turned([[0.012, -0.2], [0.05, -0.185], [0.105, -0.13], [0.135, -0.06], [0.132, 0.0], [0.1, 0.06], [0.06, 0.105], [0.035, 0.14]], 18, 3.0, 1.2), 0.14],
		# estrela de oito faces
		[_turned([[0.045, -0.19], [0.06, -0.185], [0.125, -0.06], [0.125, 0.05], [0.06, 0.13], [0.04, 0.14]], 8, 2.0, 1.1), 0.14],
		# gota comprida
		[_turned([[0.008, -0.27], [0.03, -0.24], [0.075, -0.16], [0.1, -0.07], [0.098, 0.0], [0.07, 0.07], [0.04, 0.12], [0.028, 0.15]], 14, 2.0, 1.4), 0.15],
	]
	var k := MeshKit.new()
	var hung := [[-1.62, 2.42, 0.3, 0, 0, 1.15], [-1.24, 2.7, -0.15, 2, 1, 0.95], [-0.86, 2.5, 0.42, 1, 2, 1.0], [-1.5, 2.6, -1.0, 1, 0, 1.0], [0.92, 2.62, 0.4, 2, 0, 1.0], [1.3, 2.4, 0.18, 0, 1, 1.05],
		[1.68, 2.66, 0.36, 1, 0, 1.0], [1.46, 2.55, -1.0, 0, 2, 1.0], [-0.42, 2.84, 0.1, 0, 0, 0.7], [0.5, 2.82, -0.1, 1, 1, 0.75]]
	for e: Array in hung:
		var p := Vector3(e[0], e[1], e[2])
		var s: float = e[5]
		_show(forms[e[3]][0], lit[e[4]], _at(p, s, p.x * 3.0), 55.0)
		var top: float = p.y + float(forms[e[3]][1]) * s
		k.cone(0.052 * s, 0.018 * s, 0.05 * s, Vector3(p.x, top - 0.01, p.z), BRASS, 10)
		k.cone(0.012 * s, 0.012 * s, 0.02 * s, Vector3(p.x, top + 0.04 * s, p.z), GOLD, 8)
		k.box(Vector3(0.007, maxf(3.22 - top, 0.02), 0.007), Vector3(p.x, (top + 3.22) / 2.0, p.z), BRASS.darkened(0.3))
		_tassel(p + Vector3(0, float([-0.2, -0.19, -0.27][e[3]]) * s, 0), 0.55 * s, Color(0.5, 0.05, 0.05))
	_paint(k.mesh(), 0.7, 0.35)
	lamp = OmniLight3D.new()  # uma luz so, curta e sem sombra, na frente do rosto
	lamp.position = Vector3(-0.3, 2.25, 0.35)
	lamp.light_color = Color(1.0, 0.72, 0.42)
	lamp.omni_range = 4.6
	lamp.omni_attenuation = 1.1
	lamp.distance_fade_enabled = true
	lamp.distance_fade_begin = 26.0
	lamp.distance_fade_length = 8.0
	add_child(lamp)


# ------------------------------------------------------------------ o que esta a mostra

const SPICES := [Color(0.92, 0.55, 0.05), Color(0.66, 0.12, 0.04), Color(0.42, 0.24, 0.1), Color(0.36, 0.42, 0.1), Color(0.1, 0.16, 0.55), Color(0.78, 0.32, 0.36)]


## Monte de especiaria em cone, um pouco irregular.
func _spice(p: Vector3, r: float, h: float, col: Color) -> void:
	var f := func(u: float, v: float) -> Vector3:
		var a := u * TAU
		var g := r * (1.0 - pow(v, 0.9)) * (1.0 + 0.03 * sin(a * 5.0 + v * 9.0 + r * 40.0))
		return Vector3(sin(a) * g, h * (v - 0.12 * exp(-pow((v - 1.0) * 7.0, 2.0))), cos(a) * g)
	var tone := func(u: float, v: float) -> Color: return col.lightened(0.1 * v).darkened(0.1 * (0.5 + 0.5 * sin(u * 61.0 + v * 37.0)))
	_show(Goods.sheet(20, 9, f, tone), Goods.skin(0.0, 1.0, Color.BLACK, 0.7), _at(p), 24.0)


func _table() -> void:
	var y := TOP + 0.01
	for i in 5:  # tigelas de especiarias em duas fileiras
		var p: Vector3 = [Vector3(-1.72, y, 0.52), Vector3(-1.36, y, 0.56), Vector3(-1.0, y, 0.52), Vector3(-1.54, y, 0.16), Vector3(-1.18, y, 0.18)][i]
		_prop("tigela", p, 2.3, i * 1.3)
		_spice(p + Vector3(0, 0.1, 0), 0.128, 0.19, SPICES[i])
	_prop("vaso_azul", Vector3(-1.72, y, -0.42), 1.1, 0.6)
	_prop("anfora_latao", Vector3(-1.32, y, -0.4), 1.5, 0.4)
	_prop("vaso_latao", Vector3(1.74, y, -0.4), 1.0, -0.6)
	_prop("vaso_alto", Vector3(-0.92, y, -0.5), 0.72, 0.0)
	_prop("lampiao_diya", Vector3(1.32, y, -0.38), 2.0, 0.4)
	_tea(Vector3(1.5, y, 0.36))
	# prato pintado em pe, dourados e o ouro da casa
	for e: Array in [["moedas", 0.4, 0.62, 1.0, 0.3], ["moedas", 0.26, 0.5, 0.9, 1.4], ["moeda_antiga", 0.5, 0.42, 0.9, 2.0], ["anel_rubi", -0.34, 0.6, 0.9, 0.5], ["concha", -0.62, 0.62, 1.3, 0.7]]:
		_item(e[0], _at(Vector3(e[1], y + 0.012, e[2]), e[3], e[4]))
	# livro de contas aberto, com pena e tinteiro
	var k := MeshKit.new()
	for s: float in [-1.0, 1.0]:
		k.box(Vector3(0.17, 0.02, 0.24), Vector3(s * 0.086, y + 0.028, 0.22), Color(0.82, 0.74, 0.56), 0.0, s * 0.07)
		for i in 7:
			k.box(Vector3(0.12 - 0.03 * float(i == 6), 0.002, 0.004), Vector3(s * 0.086, y + 0.0405, 0.14 + i * 0.026), Color(0.16, 0.11, 0.08), 0.0, s * 0.07)
	k.cone(0.03, 0.022, 0.05, Vector3(0.27, y, 0.14), Color(0.03, 0.12, 0.2), 9)
	k.xf = Transform3D(Basis(Vector3.BACK, -0.45), Vector3(0.27, y + 0.03, 0.14))
	k.box(Vector3(0.022, 0.2, 0.003), Vector3(0, 0.14, 0), Color(0.86, 0.84, 0.78))
	k.xf = Transform3D.IDENTITY
	_paint(k.mesh(), 0.0, 0.7)
	# velas
	var wax := MeshKit.new()
	var fire := MeshKit.new()
	for c: Array in [[-0.68, 0.02, 0.15], [-0.6, -0.08, 0.1], [0.52, -0.3, 0.14]]:
		var p := Vector3(c[0], y, c[1])
		wax.cone(0.045, 0.034, 0.012, p, Color(0.76, 0.68, 0.5), 10)
		wax.cone(0.026, 0.023, c[2], p, Color(0.86, 0.79, 0.62), 10)
		fire.cone(0.004, 0.011, 0.014, p + Vector3.UP * (float(c[2]) + 0.006), Color.WHITE, 6)
		fire.cone(0.011, 0.0, 0.034, p + Vector3.UP * (float(c[2]) + 0.02), Color.WHITE, 6)
	_paint(wax.mesh(), 0.0, 0.5)
	_show(fire.mesh(), flame, Transform3D.IDENTITY, 40.0)


## Bandeja de latao com o bule de prata e os copos de cha coloridos.
func _tea(p: Vector3) -> void:
	var t := _at(p, 1.0, -0.35)
	var ridges := func(i: int, a: float) -> Color: return GOLD.darkened(0.16 * float(i % 2) + 0.12 * (0.5 + 0.5 * sin(a * 16.0)))
	_paint(Goods.lathe([[0.0, 0.006], [0.1, 0.006], [0.13, 0.008], [0.2, 0.01], [0.225, 0.022], [0.235, 0.024], [0.225, 0.012], [0.0, 0.0]], GOLD, 32, ridges), 0.75, 0.32, t)
	var silver := Color(0.86, 0.87, 0.9)
	var chased := func(i: int, a: float) -> Color: return silver.darkened(0.14 * (0.5 + 0.5 * sin(a * 12.0)) if i > 1 and i < 7 else 0.05)
	var pot := t * _at(Vector3(-0.05, 0.012, -0.03), 1.25)
	_paint(Goods.lathe([[0.0, 0.0], [0.045, 0.0], [0.042, 0.012], [0.062, 0.03], [0.074, 0.06], [0.07, 0.09], [0.05, 0.115], [0.04, 0.128], [0.044, 0.133], [0.038, 0.142], [0.022, 0.17], [0.008, 0.19], [0.006, 0.198], [0.012, 0.206], [0.007, 0.216], [0.0, 0.222]], silver, 20, chased), 0.8, 0.22, pot)
	_paint(_tube(func(v: float) -> Vector3: return Vector3(0.062 + 0.085 * v, 0.045 + 0.1 * v * v + 0.012 * sin(v * 5.0), 0), func(v: float) -> float: return lerpf(0.017, 0.006, v), silver), 0.8, 0.22, pot)
	_paint(_tube(func(v: float) -> Vector3: return Vector3(-0.045 - 0.06 * sin(v * PI), 0.125 - 0.085 * v, 0), func(_v: float) -> float: return 0.0052, silver), 0.8, 0.22, pot)
	for i in 4:
		var a := 0.5 + i * 0.75
		var col: Color = [Color(0.5, 0.02, 0.05), Color(0.02, 0.2, 0.5), Color(0.02, 0.36, 0.2), Color(0.5, 0.26, 0.02)][i]
		var paint := func(j: int, r: float) -> Color: return GOLD if j in [1, 4, 5] else col.lightened(0.25 if sin(r * 8.0) > 0.6 else 0.0)
		_paint(Goods.lathe([[0.0, 0.0], [0.019, 0.0], [0.018, 0.012], [0.02, 0.03], [0.026, 0.052], [0.0265, 0.057], [0.023, 0.053], [0.0, 0.046]], col, 14, paint), 0.1, 0.12, t * _at(Vector3(sin(a) * 0.155, 0.012, cos(a) * 0.155), 1.25))


# ------------------------------------------------------------------ no chao

## Tapete na frente, almofadas, pufe, mesinha, rolos de tapete e cestos nos cantos.
func _floor() -> void:
	_fabric("kilim_vermelho", 12, 8, Vector2.ONE, func(u: float, v: float) -> Vector3:
		return Vector3(1.35 - 2.7 * v, 0.022 + 0.004 * sin(v * 17.0 + u * 5.0), 1.02 + 1.35 * u), 35.0)
	for s: float in [-1.0, 1.0]:
		_fringe(Vector3(s * 1.35, 0.02, 1.02), Vector3(0, 0, 1.35), Vector3(s * 0.1, 0, 0), 40)
	# canto esquerdo: rolos de tapete encostados e um cesto de especiaria
	for i in 4:
		var h := 1.25 - 0.12 * (i % 3)
		var t := Transform3D(Basis(Vector3.BACK, 0.1 - 0.03 * i) * Basis(Vector3.RIGHT, -0.12) * Basis(Vector3.UP, i * 1.9), Vector3(-2.3 + 0.17 * (i % 2) - 0.02 * i, 0.0, 1.0 + 0.16 * i))
		var roll := Goods.printed("kilim_vermelho" if i % 2 else "kilim_indigo", 0.0, 0.95, false)
		_show(_turned([[0.083, 0.0], [0.09, h * 0.3], [0.087, h * 0.6], [0.083, h]], 14, 1.0, 1.0), roll, t, 24.0)
		var spiral := func(j: int, a: float) -> Color: return Color(0.66, 0.5, 0.32).darkened(0.45 * float((j + int(a > PI)) % 2))
		_paint(Goods.lathe([[0.083, h - 0.004], [0.068, h - 0.003], [0.053, h - 0.004], [0.038, h - 0.003], [0.023, h - 0.004], [0.0, h - 0.003]], Color.WHITE, 14, spiral), 0.0, 0.95, t)
	_prop("cesto", Vector3(-1.78, 0, 1.1), 1.9, 0.3)
	_spice(Vector3(-1.78, 0.33, 1.1), 0.17, 0.2, SPICES[5])
	# canto direito: tapetes dobrados com almofadas, pufe e mesinha
	for i in 4:
		var file: String = ["kilim_vermelho", "kilim_indigo"][i % 2]
		var half := Vector2(0.4 - 0.015 * i, 0.045)
		var c := Vector3(1.95 + 0.012 * (i % 2), 0.05 + i * 0.092, 1.22)
		_fabric(file, 28, 6, Vector2(1, 0.8), func(u: float, v: float) -> Vector3:  # volta arredondada
			var a := u * TAU
			var ca := cos(a)
			return c + Vector3(signf(ca) * pow(absf(ca), 0.35) * half.x, sin(a) * half.y, (v - 0.5) * 0.62), 30.0)
	_prop("almofadas", Vector3(1.95, 0.38, 1.18), 0.78, -0.15)
	var hide := func(i: int, a: float) -> Color:
		var leather := Color(0.46, 0.2, 0.08) if int(a / (TAU / 12.0) + 0.01) % 2 else Color(0.6, 0.3, 0.12)
		return Color(0.86, 0.72, 0.46) if i in [3, 6] else leather
	_paint(Goods.lathe([[0.0, 0.0], [0.22, 0.0], [0.27, 0.05], [0.29, 0.12], [0.29, 0.135], [0.285, 0.2], [0.24, 0.285], [0.225, 0.295], [0.12, 0.325], [0.0, 0.33]], Color.WHITE, 48, hide), 0.0, 0.45, _at(Vector3(1.3, 0, 1.18), 0.92), 30.0)


## Balanca de dois pratos, com moedas num deles.
func _scales() -> void:
	var at := Vector3(0.9, TOP + 0.01, 0.2)
	var brass := Goods.skin(0.9, 0.32)
	_show(Goods.lathe([[0.0, 0.0], [0.13, 0.0], [0.135, 0.018], [0.09, 0.035], [0.03, 0.05], [0.016, 0.09], [0.013, 0.36], [0.024, 0.385], [0.013, 0.41], [0.012, 0.47], [0.022, 0.485], [0.0, 0.515]], BRASS, 20), brass, _at(at), 24.0)
	beam = Node3D.new()
	beam.position = at + Vector3(0, 0.45, 0)
	add_child(beam)
	var k := MeshKit.new()
	k.box(Vector3(0.52, 0.014, 0.012), Vector3.ZERO, BRASS)
	k.box(Vector3(0.05, 0.036, 0.016), Vector3.ZERO, BRASS.lightened(0.15), 0.0, PI / 4)
	Goods._put(beam, k.mesh(), brass)
	var dish := Goods.lathe([[0.0, -0.022], [0.05, -0.017], [0.082, 0.0], [0.088, 0.003], [0.08, 0.002], [0.048, -0.013], [0.0, -0.017]], BRASS.lightened(0.08), 20)
	for s: float in [-1.0, 1.0]:
		var pan := Node3D.new()
		pan.position = Vector3(s * 0.25, 0, 0)
		beam.add_child(pan)
		Goods._put(pan, dish, brass, Transform3D(Basis.IDENTITY, Vector3(0, -0.26, 0)))
		var c := MeshKit.new()
		for i in 3:
			var a := TAU * i / 3.0
			var foot := Vector3(sin(a) * 0.082, -0.258, cos(a) * 0.082)
			c.xf = Transform3D(Basis(Quaternion(Vector3.UP, -foot.normalized())), foot)
			c.cone(0.0022, 0.0022, foot.length(), Vector3.ZERO, BRASS, 4)
		c.xf = Transform3D.IDENTITY
		Goods._put(pan, c.mesh(), brass)
		if s < 0.0:
			var few := Goods.model(Goods.COINS)
			few.position = Vector3(0, -0.275, 0)
			few.scale = Vector3.ONE * 0.62
			pan.add_child(few)
		else:
			var gem := Goods.model("ametista")
			gem.position = Vector3(0, -0.275, 0)
			gem.scale = Vector3.ONE * 0.55
			pan.add_child(gem)
