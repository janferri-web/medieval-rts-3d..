class_name Bairros
extends Node
## A vila carregada por pedacos, como a cidade de um jogo de mundo aberto. Cada
## pedaco tem duas malhas: a simples, que esta sempre no lugar (vista de longe e
## sombra), e a completa, que fica guardada comprimida e so e montada quando o
## heroi chega perto. A parte alta (o pasto) tem uma regra a mais: enquanto ele
## anda la embaixo, nada dela carrega. Colisao, gente e missoes nao passam por aqui.

const SHOW := 45.0  # a completa aparece a esta distancia da caixa do pedaco
const NEED := 68.0  # comeca a ser montada, em segundo plano
const DROP := 95.0  # e solta
const SHADE := 24.0  # enfeite mais longe que isto nao faz sombra
const NOW := 14.0  # tao perto que nao da para esperar (chegou por porta ou salto)
const SMALL := 900  # pontos: menos que isto nao vale a pena guardar
const THIN := 0.13  # m: a malha simples perde o que for mais fino
const HIGH := 38.0  # subindo o paredao, a partir daqui a parte alta carrega
const TOP := 52.0  # altura em que a parte alta comeca
const BACK := -98.0  # e o z

enum { AWAY, COMING, HERE }


class Piece:
	var node: MeshInstance3D  # malha completa
	var low: MeshInstance3D  # malha simples
	var trim := false  # enfeite da rua: some na distancia e so faz sombra de perto
	var mat: Material
	var raw: Array = []
	var low_raw: Array = []
	var pack: PackedByteArray = []
	var size := 0
	var box: AABB  # no mundo
	var own: AABB  # na peca
	var up := false
	var state := AWAY
	var task := -1

	## Fora da linha principal: junta pontos repetidos, faz a simples e comprime.
	func prepare() -> void:
		low_raw = Bairros.indexed(Bairros.simple(raw))
		raw = Bairros.indexed(raw)
		var b := var_to_bytes(raw)
		size = b.size()
		var c := b.compress(FileAccess.COMPRESSION_ZSTD)
		pack = c.slice(0)  # compress() reserva o pior caso; a copia ocupa so o que usa
		raw = []

	func unpack() -> void:
		raw = bytes_to_var(pack.decompress(size, FileAccess.COMPRESSION_ZSTD))


var pieces: Array[Piece] = []
var follow: Node3D
var high := false
var top: Array[GeometryInstance3D] = []  # o que se apaga la em cima
var wait := 0.0


static func indexed(a: Array) -> Array:
	var st := SurfaceTool.new()
	st.create_from_arrays(a)
	st.index()
	return st.commit_to_arrays()


## So os triangulos largos: ripa, ferragem e moldura nao se veem de longe.
static func simple(a: Array) -> Array:
	var v: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var n: PackedVector3Array = a[Mesh.ARRAY_NORMAL]
	var c: PackedColorArray = a[Mesh.ARRAY_COLOR]
	var u: PackedVector2Array = a[Mesh.ARRAY_TEX_UV]
	var t: PackedFloat32Array = a[Mesh.ARRAY_TANGENT]
	var out := []
	out.resize(Mesh.ARRAY_MAX)
	var v2 := PackedVector3Array()
	var n2 := PackedVector3Array()
	var c2 := PackedColorArray()
	var u2 := PackedVector2Array()
	var t2 := PackedFloat32Array()
	for i in range(0, v.size(), 3):
		var e := v[i + 1] - v[i]
		var f := v[i + 2] - v[i]
		var g := v[i + 2] - v[i + 1]
		# altura do triangulo = area dobrada / maior lado
		if e.cross(f).length_squared() < THIN * THIN * maxf(e.length_squared(), maxf(f.length_squared(), g.length_squared())):
			continue
		v2.append_array(v.slice(i, i + 3))
		n2.append_array(n.slice(i, i + 3))
		c2.append_array(c.slice(i, i + 3))
		u2.append_array(u.slice(i, i + 3))
		t2.append_array(t.slice(i * 4, i * 4 + 12))
	if v2.is_empty():
		return a
	out[Mesh.ARRAY_VERTEX] = v2
	out[Mesh.ARRAY_NORMAL] = n2
	out[Mesh.ARRAY_COLOR] = c2
	out[Mesh.ARRAY_TEX_UV] = u2
	out[Mesh.ARRAY_TANGENT] = t2
	return out


static func solid_of(a: Array, mat: Material) -> ArrayMesh:
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	m.surface_set_material(0, mat)
	return m


## Entrega a peca. `trim`: enfeite da rua, que some na distancia
## (visibility_range_end); predio se ve de qualquer lugar.
func put(node: MeshInstance3D, k: MeshKit, trim := false) -> void:
	if k.v.size() < SMALL:
		node.mesh = k.mesh()
		return
	var p := Piece.new()
	p.node = node
	p.mat = k.mat if k.mat else MapMaterials.build()
	p.trim = trim
	p.raw = k.arrays()
	p.own = AABB(k.v[0], Vector3.ZERO)
	for q in k.v:
		p.own = p.own.expand(q)
	node.set_meta("caixa", p.own)
	node.custom_aabb = p.own
	pieces.append(p)


## Caixa de uma peca, esteja ela montada ou nao.
static func box_of(m: GeometryInstance3D) -> AABB:
	return m.get_meta("caixa") if m.has_meta("caixa") else m.get_aabb()


## Fim da montagem do mapa: prepara tudo em paralelo e poe as malhas simples.
func start(map: Node3D) -> void:
	if pieces.is_empty():
		return
	WorkerThreadPool.wait_for_group_task_completion(WorkerThreadPool.add_group_task(func(i: int) -> void: pieces[i].prepare(), pieces.size(), -1, true))
	for p in pieces:
		p.box = p.node.global_transform * p.own
		p.up = p.box.get_center().z < BACK and p.box.end.y > TOP
		p.low = MeshInstance3D.new()
		p.low.mesh = solid_of(p.low_raw, p.mat)
		p.low.custom_aabb = p.own
		p.low.visibility_range_end = p.node.visibility_range_end
		p.low.set_meta("caixa", p.own)
		p.low_raw = []
		p.node.add_sibling(p.low)
		p.low.global_transform = p.node.global_transform
		p.node.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF  # a sombra e da simples
	for n: Node in map.find_children("*", "GeometryInstance3D", true, false):
		var m := n as GeometryInstance3D
		if m.has_meta("caixa"):
			continue  # peca: quem cuida e _look
		if not m.is_visible_in_tree() or (m.visibility_range_end <= 0.0 and m.visibility_range_begin <= 0.0):
			continue
		var b := m.global_transform * box_of(m)
		if b.position.y > TOP and b.get_center().z < BACK and b.get_center().z > -262.0 and absf(b.get_center().x) < 170.0:
			top.append(m)
	_set_high(false)


func _set_high(on: bool) -> void:
	high = on
	for m in top:
		if not is_instance_valid(m):
			continue
		if m.visibility_range_begin > 0.0 or m.has_meta("so_longe"):
			# arvore simples: enquanto a completa nao vem, vale tambem de perto
			m.set_meta("so_longe", not on)
			Quality.reach(m)
		else:
			m.visible = on


func _process(delta: float) -> void:
	wait -= delta
	if wait <= 0.0:
		wait = 0.15
		_look()


func _eyes() -> PackedVector3Array:
	var out := PackedVector3Array()
	if is_instance_valid(follow):
		out.append(follow.global_position)
	var cam := get_viewport().get_camera_3d()
	if cam:
		out.append(cam.global_position)
	return out


func _look() -> void:
	var eyes := _eyes()
	if eyes.is_empty():
		return
	var up := false
	for e in eyes:
		up = up or e.y > HIGH - (4.0 if high else 0.0)
	if up != high:
		_set_high(up)
	var built := false  # uma malha por vez: sem engasgo
	for p in pieces:
		if not is_instance_valid(p.node):
			continue
		var d := INF
		for e in eyes:
			d = minf(d, e.distance_to(e.clamp(p.box.position, p.box.end)))
		if p.up and not high:
			d = INF
		match p.state:
			AWAY:
				if d < NOW:
					p.unpack()
					_mount(p)
				elif d < NEED:
					p.state = COMING
					p.task = WorkerThreadPool.add_task(p.unpack, false, "bairro")
			COMING:
				if d < NOW or (not built and WorkerThreadPool.is_task_completed(p.task)):
					WorkerThreadPool.wait_for_task_completion(p.task)
					p.task = -1
					_mount(p)
					built = true
			HERE:
				if d > DROP:
					p.node.mesh = null
					p.state = AWAY
		_swap(p, p.state == HERE and d < SHOW + (6.0 if p.node.visible else 0.0), d)


func _mount(p: Piece) -> void:
	p.node.mesh = solid_of(p.raw, p.mat)
	p.raw = []
	p.state = HERE


func _swap(p: Piece, full: bool, d: float) -> void:
	var casts := not p.trim or d < SHADE
	p.node.visible = full
	p.low.visible = (casts or not full) and (not p.up or not p.trim or high)
	if not casts:
		p.low.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	else:
		p.low.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_SHADOWS_ONLY if full else GeometryInstance3D.SHADOW_CASTING_SETTING_ON


## Monta ja tudo o que esta perto (tela de carregar, porta, salto no mapa).
func settle() -> void:
	for i in 2:
		_look()
		for p in pieces:
			if p.state == COMING:
				WorkerThreadPool.wait_for_task_completion(p.task)
				p.task = -1
				_mount(p)


## Nada mais a caminho?
func quiet() -> bool:
	return pieces.all(func(p: Piece) -> bool: return p.state != COMING)


func count(state: int) -> int:
	return pieces.filter(func(p: Piece) -> bool: return p.state == state).size()


func _exit_tree() -> void:
	for p in pieces:
		if p.task >= 0:
			WorkerThreadPool.wait_for_task_completion(p.task)
			p.task = -1
