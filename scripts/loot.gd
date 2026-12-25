class_name Loot
extends Node3D
## Achado: bau (abre a tampa), pote (quebra), erva medicinal, arma caida no chao,
## coisa de vender ("bem", ver Goods) ou a trouxa de um inimigo ("trouxa").
## Quem abre e o jogo, pelo botao da mao que aparece quando se chega perto.

const REACH := 1.9

var gifts := {}  # item -> quantidade
var look := "bau"
var opened := false
var taken := false:  # pego: o contorno some
	set(v):
		taken = v
		if mark:
			mark.light(not v)
var mark: Highlight
var id := ""  # o que aparece na mao
var lid: Node3D
var once := ""  # achado unico: o nome fica em Materials.found e ele nao volta
var secret := false  # arma unica escondida: o contorno so aparece ao alcance da mao


static func place(parent: Node3D, spot: Dictionary) -> Loot:
	var l := Loot.new()
	l.gifts = spot["gifts"]
	l.look = spot["look"]
	l.transform = spot["xf"]
	parent.add_child(l)
	return l


func _ready() -> void:
	id = gifts.keys()[0]
	_build()
	if look == "perola":
		return  # nada denuncia a perola no jarro
	mark = Highlight.attach(self, look if look not in ["arma", "unica", "bem"] else id)
	if secret:
		mark.light(false)


func _build() -> void:
	if look == "bem" or look == "trouxa":
		lid = Goods.model(id) if look == "bem" else Goods.pouch()
		lid.scale = Vector3.ONE * (1.55 if look == "bem" else 1.2)  # do tamanho real some na tela do celular
		add_child(lid)
		return
	if look == "erva":
		lid = _herb()
		return
	if look == "unica":
		secret = true
		lid = Arms.axe()
		add_child(lid)
		return
	if look == "perola":
		secret = true
		lid = Materials.model(id)
		var ball := lid.get_child(0) as MeshInstance3D
		ball.visibility_range_end = 25.0  # some antes da deusa
		var m := ball.material_override.duplicate() as StandardMaterial3D
		m.albedo_color = Color(0.5, 0.48, 0.44)  # na sombra do jarro
		m.rim_enabled = false
		ball.material_override = m
		add_child(lid)
		return
	if look == "arma":
		# um punhado: uma so some na tela do celular
		lid = Node3D.new()
		var tip := float(Throwables.ITEMS[id]["tip"])
		for i in 3:
			var one := Throwables.model(id)
			var b := Basis(Vector3.UP, 0.5 + i * 2.2)
			var at := b * Vector3(0.13, 0, 0)
			if Throwables.ITEMS[id]["kind"] == "kunai":
				# fincada: a ponta (+X) entra na terra
				one.transform = Transform3D(b * Basis(Vector3.BACK, -1.2 + i * 0.14) * 1.6, at + Vector3(0, tip * 1.15, 0))
			else:
				one.transform = Transform3D(b * Basis(Vector3.RIGHT, 1.15 + i * 0.2) * 2.0, at + Vector3(0, tip * 1.25, 0))
			lid.add_child(one)
		for mi in lid.find_children("*", "MeshInstance3D", true, false):
			for i in mi.mesh.get_surface_count():
				var m := mi.get_active_material(i) as StandardMaterial3D
				if m:
					m.emission = Color(0.1, 0.11, 0.14)
		add_child(lid)
		return
	if look == "pote":
		var k := MeshKit.new()
		var clay := Color(0.46, 0.25, 0.15)
		k.cone(0.13, 0.24, 0.24, Vector3.ZERO, clay, 9)
		k.cone(0.24, 0.13, 0.2, Vector3.UP * 0.24, clay, 9)
		k.cone(0.16, 0.17, 0.06, Vector3.UP * 0.43, clay.lightened(0.15), 9)
		lid = _mesh(k, Vector3.ZERO)
		return
	var iron := Color(0.3, 0.26, 0.18)
	var b := MeshKit.new()
	b.box(Vector3(0.95, 0.42, 0.55), Vector3(0, 0.21, 0), Valley.WOOD.lightened(0.1))
	b.box(Vector3(0.83, 0.02, 0.43), Vector3(0, 0.425, 0), Color(0.03, 0.03, 0.03))
	for x in [-0.4, 0.0, 0.4]:
		b.box(Vector3(0.07, 0.44, 0.58), Vector3(x, 0.21, 0), iron)
	_mesh(b, Vector3.ZERO)
	var t := MeshKit.new()
	t.box(Vector3(0.97, 0.16, 0.57), Vector3(0, 0.08, 0.285), Valley.WOOD.lightened(0.16))
	for x in [-0.4, 0.0, 0.4]:
		t.box(Vector3(0.07, 0.18, 0.6), Vector3(x, 0.08, 0.285), iron)
	t.box(Vector3(0.14, 0.16, 0.05), Vector3(0, 0.03, 0.59), Color(0.6, 0.45, 0.18))
	lid = _mesh(t, Vector3(0, 0.42, -0.285))


func _mesh(k: MeshKit, p: Vector3) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = k.mesh()
	mi.position = p
	mi.visibility_range_end = 30.0
	add_child(mi)
	return mi


## Moita de folhas compridas com flores palidas, que aparecem no escuro.
func _herb() -> Node3D:
	var n := Node3D.new()
	add_child(n)
	n.add_child(herb_mesh(9, 0.34))
	return n


static func herb_mesh(leaves: int, tall: float) -> MeshInstance3D:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var r := RandomNumberGenerator.new()
	r.seed = 7
	for i in leaves:
		var b := Basis(Vector3.UP, TAU * i / leaves + r.randf_range(-0.2, 0.2)) * Basis(Vector3.RIGHT, r.randf_range(0.25, 0.75))
		var h := tall * r.randf_range(0.75, 1.1)
		var w := h * 0.13
		var mid := b * Vector3(0, h * 0.55, 0)
		var tip := b * Vector3(0, h * 0.95, h * 0.16)
		st.set_color(Color(0.16, 0.3, 0.13))
		st.add_vertex(Vector3.ZERO)
		st.set_color(Color(0.26, 0.46, 0.2))
		st.add_vertex(mid - b.x * w)
		st.add_vertex(mid + b.x * w)
		st.add_vertex(mid + b.x * w)
		st.add_vertex(mid - b.x * w)
		st.set_color(Color(0.45, 0.62, 0.34))
		st.add_vertex(tip)
		if i % 2 == 0:  # flor
			var c := tip + Vector3.UP * tall * 0.1
			var s := tall * 0.1
			st.set_color(Color(0.86, 0.95, 0.9))
			for q in 4:
				var a := Vector3(cos(q * PI / 2), 0.35, sin(q * PI / 2)) * s
				var d := Vector3(cos((q + 1) * PI / 2), 0.35, sin((q + 1) * PI / 2)) * s
				for p: Vector3 in [c, c + a, c + d]:
					st.add_vertex(p)
	st.generate_normals()
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.roughness = 0.8
	m.emission_enabled = true
	m.emission = Color(0.05, 0.075, 0.06)
	var mi := MeshInstance3D.new()
	mi.mesh = st.commit()
	mi.material_override = m
	mi.visibility_range_end = 34.0
	return mi


## O que fica na mao do samurai logo depois de pegar.
func in_hand() -> Node3D:
	if id == "remedio":
		return herb_mesh(5, 0.2)
	if id == Arms.LION_AXE:
		return Arms.axe()
	if Goods.ITEMS.has(id) or id == Goods.COINS:
		return Goods.model(id)
	if Materials.ITEMS.has(id):
		return Materials.model(id)
	return Throwables.model(id)


## Sobrou alguma coisa que nao coube: continua no chao, so com o resto.
func keep_rest(left: Dictionary) -> void:
	gifts = left
	id = left.keys()[0]
	opened = false
	taken = false
	visible = true


## Cresce de novo (ervas, quando o samurai volta a um ponto de retorno).
func regrow() -> void:
	opened = false
	taken = false
	visible = true


## Ja recolhido antes (jogo carregado ou volta ao mapa): aberto, sem som nem efeito.
func emptied() -> void:
	opened = true
	taken = true
	if look == "bau":
		lid.rotation.x = -1.75
	elif look == "pote":
		lid.visible = false
	else:
		visible = false


## Ervas, flores, cogumelos e conchas voltam a crescer; a trouxa e do inimigo, que
## tambem volta. O resto, uma vez recolhido, acabou nesta partida.
func grows() -> bool:
	return look in ["erva", "trouxa"] or (Goods.ITEMS.has(id) and Goods.ITEMS[id]["kind"] == Goods.WILD)


## Nome dele no jogo salvo: o lugar onde esta.
func key() -> String:
	var p := position
	return "%d_%d_%d" % [roundi(p.x * 10.0), roundi(p.y * 10.0), roundi(p.z * 10.0)]


func set_near(on: bool) -> void:
	if mark == null:
		return
	mark.set_near(on)
	if secret and not taken:
		mark.light(on)


## Ao alcance: perto e, no que esta escondido, sem parede nem caixa no meio.
func reachable(p: Node3D) -> bool:
	var from := p.global_position
	if secret:  # mergulhando, vale o ponto mais perto do corpo
		from.y += clampf(global_position.y - from.y, 0.0, 1.5)
	if taken or global_position.distance_to(from) > REACH:
		return false
	if not secret:
		return true
	if look == "perola":
		return _through_mouth(p)
	var q := PhysicsRayQueryParameters3D.create(p.global_position + Vector3.UP * 0.9, global_position + Vector3.UP * 0.12, 1, [(p as CollisionObject3D).get_rid()])
	return get_world_3d().direct_space_state.intersect_ray(q).is_empty()


## A perola so se alcanca de frente para ela e pela boca do jarro: algum ponto
## do peito para cima (parado ou deitado, nadando) tem de ve-la.
func _through_mouth(p: Node3D) -> bool:
	var face := Vector3(sin(p.get("facing")), 0, cos(p.get("facing")))
	var way := global_position - p.global_position
	way.y = 0.0
	if face.dot(way.normalized()) < 0.2:
		return false
	for e: Array in [[0.9, 0.0], [1.35, 0.0], [1.7, 0.0], [0.9, 0.45], [1.3, 0.35]]:
		var q := PhysicsRayQueryParameters3D.create(p.global_position + Vector3.UP * float(e[0]) + face * float(e[1]), global_position, 1, [(p as CollisionObject3D).get_rid()])
		if get_world_3d().direct_space_state.intersect_ray(q).is_empty():
			return true
	return false


func open() -> void:
	if opened:
		return
	opened = true
	if look in ["erva", "arma", "unica", "perola", "bem", "trouxa"]:
		visible = false
		return
	if look == "pote":
		lid.visible = false
		FxBurst.spawn(get_parent(), "dust", global_position + Vector3.UP * 0.2, Color(0.4, 0.25, 0.17, 0.6), 0.6)
	else:
		create_tween().tween_property(lid, "rotation:x", -1.75, 0.5).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
