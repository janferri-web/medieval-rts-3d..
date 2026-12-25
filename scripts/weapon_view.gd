class_name WeaponView
extends Node3D
## O item em exposicao no inventario: o proprio modelo do jogo, em 3D.
## Um dedo gira para qualquer lado; dois dedos aproximam. Solto, gira devagar.

const KATANA := "katana"
const HERB := "remedio"
const SIZE := 1.85  # tamanho na tela, igual para todos
## Pose inicial (graus).
const POSE := {
	"katana": Vector3(12, 0, -52), "machado_do_leao": Vector3(6, -14, -28), "kunai_pequena": Vector3(25, 0, 52), "kunai_classica": Vector3(25, 0, 52),
	"shuriken_4": Vector3(62, 12, 0), "shuriken_8": Vector3(62, 12, 0), "shuriken_gigante": Vector3(62, 20, 0), "remedio": Vector3(22, 0, 0), "perola_deusa_aguas": Vector3(20, 35, 0),
}
const GOODS_POSE := Vector3(18, 24, 0)  # os achados da bolsa, em pe
## Achados que pedem outro angulo.
const TURNED := {
	"espada_velha": Vector3(20, 0, -48), "moeda_antiga": Vector3(52, 0, 0), "moedas": Vector3(40, -8, 0), "placa_armadura": Vector3(8, 24, 0),
	"amuleto": Vector3(4, 16, 9), "mascara": Vector3(2, 24, 0), "leque_dama": Vector3(4, 12, 10), "carpa": Vector3(8, 28, 24), "ayu": Vector3(8, 28, 24),
	"namazu": Vector3(22, 28, 24), "dourada": Vector3(8, 28, 24), "concha": Vector3(38, -24, 16), "madreperola": Vector3(38, 20, 0), "anel_rubi": Vector3(22, 34, 0),
	"idolo_jade": Vector3(12, 32, 0), "calice": Vector3(16, 10, 0), "raiz_dourada": Vector3(8, 0, -14), "flor_lua": Vector3(20, 0, 0), "lagrima": Vector3(4, 24, 0),
}

var id := ""
var zoom := 1.0
var spin := Vector2.ZERO  # rad/s, continua um pouco depois de soltar
var idle := 9.0  # segundos sem toque
var fingers := {}


## O modelo de verdade, com os materiais originais.
static func raw(item: String) -> Node3D:
	if item == KATANA:
		return load(Samurai.KATANA).instantiate()
	if item == Arms.LION_AXE:
		return Arms.axe()
	if Materials.ITEMS.has(item):
		var ball := Materials.model(item)
		var mi := ball.get_child(0) as MeshInstance3D
		var m := mi.material_override.duplicate() as StandardMaterial3D
		m.albedo_color = Color(0.66, 0.62, 0.55)  # a vitrine e bem mais clara que o mapa
		m.rim = 0.12
		m.roughness = 0.42
		m.metallic_specular = 0.45
		mi.material_override = m
		return ball
	if Goods.ITEMS.has(item) or item == Goods.COINS:
		return Goods.model(item)
	if item == HERB:
		var h := Loot.herb_mesh(14, 0.34)
		(h.material_override as StandardMaterial3D).albedo_color = Color(0.42, 0.42, 0.42)  # a vitrine e bem mais clara que o mapa
		return h
	return load(Throwables.DIR + item + ".glb").instantiate()


static func pose(item: String) -> Basis:
	var r: Vector3 = POSE.get(item, TURNED.get(item, GOODS_POSE))
	return Basis(Vector3.BACK, deg_to_rad(r.z)) * Basis(Vector3.RIGHT, deg_to_rad(r.x)) * Basis(Vector3.UP, deg_to_rad(r.y))


## Centraliza no proprio eixo e deixa todos do mesmo tamanho.
static func fitted(item: String, wide: float) -> Node3D:
	var holder := Node3D.new()
	var m := raw(item)
	holder.add_child(m)
	var box := AABB()
	var first := true
	var list := m.find_children("*", "MeshInstance3D", true, false)
	if m is MeshInstance3D:
		list.append(m)
	for mi: MeshInstance3D in list:
		mi.visibility_range_end = 0.0
		var t := Transform3D.IDENTITY
		var n: Node = mi
		while n != holder:
			t = (n as Node3D).transform * t
			n = n.get_parent()
		var b := t * mi.get_aabb()
		box = b if first else box.merge(b)
		first = false
	var k := wide / maxf(box.size.x, maxf(box.size.y, box.size.z))
	m.transform = Transform3D(Basis.IDENTITY.scaled(Vector3.ONE * k), -box.get_center() * k) * m.transform
	return holder


## Luzes e reflexos da vitrine (o aco precisa de um ceu para refletir).
static func lights(to: Node) -> void:
	var sky := ProceduralSkyMaterial.new()
	sky.sky_top_color = Color(0.75, 0.84, 1.0)
	sky.sky_horizon_color = Color(0.2, 0.26, 0.4)
	sky.ground_horizon_color = Color(0.1, 0.13, 0.22)
	sky.ground_bottom_color = Color(0.015, 0.02, 0.04)
	var we := WorldEnvironment.new()
	we.environment = Environment.new()
	we.environment.background_mode = Environment.BG_COLOR
	we.environment.background_color = Color(0, 0, 0, 0)
	we.environment.sky = Sky.new()
	we.environment.sky.sky_material = sky
	we.environment.sky.radiance_size = Sky.RADIANCE_SIZE_128
	we.environment.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	we.environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	we.environment.ambient_light_color = Color(0.7, 0.75, 0.9)
	we.environment.ambient_light_energy = 0.75
	to.add_child(we)
	# frente clara; contraluz dos dois lados recorta a silhueta
	for d: Array in [[Vector3(-0.6, 0.6, 0), Color(1, 0.94, 0.86), 1.9], [Vector3(-0.3, 2.5, 0), Color(0.35, 0.55, 1.0), 3.4], [Vector3(-0.3, -2.4, 0), Color(0.6, 0.75, 1.0), 2.6]]:
		var l := DirectionalLight3D.new()
		l.rotation = d[0]
		l.light_color = d[1]
		l.light_energy = d[2]
		to.add_child(l)


## Estudio dos achados: caixas de luz quentes que o ouro, a prata e as pedras refletem.
static func studio(to: Node) -> void:
	var sh := Shader.new()
	sh.code = """
shader_type sky;
float window(vec3 d, vec3 c, float size, float soft) { return smoothstep(size, size + soft, dot(d, normalize(c))); }
void sky() {
	vec3 c = mix(vec3(0.05, 0.045, 0.06), vec3(0.34, 0.33, 0.38), smoothstep(-0.5, 0.9, EYEDIR.y));
	c += vec3(3.4, 2.9, 2.3) * window(EYEDIR, vec3(-0.7, 0.75, 0.6), 0.8, 0.08);
	c += vec3(0.8, 1.1, 1.8) * window(EYEDIR, vec3(1.0, 0.25, 0.1), 0.82, 0.08);
	c += vec3(1.6, 1.0, 0.5) * window(EYEDIR, vec3(0.2, -0.35, 1.0), 0.93, 0.05);
	c += vec3(1.5) * window(EYEDIR, vec3(0.1, 0.8, -0.8), 0.86, 0.08);
	COLOR = c;
}
"""
	var mat := ShaderMaterial.new()
	mat.shader = sh
	var we := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color(0, 0, 0, 0)
	e.sky = Sky.new()
	e.sky.sky_material = mat
	e.sky.radiance_size = Sky.RADIANCE_SIZE_128
	e.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color(0.86, 0.84, 0.95)
	e.ambient_light_energy = 0.42
	e.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	e.tonemap_white = 1.6
	we.environment = e
	to.add_child(we)
	for d: Array in [[Vector3(-0.75, -0.65, 0), Color(1, 0.93, 0.82), 2.3], [Vector3(-0.35, 2.5, 0), Color(0.5, 0.68, 1.0), 2.2], [Vector3(-0.5, -2.5, 0), Color(1.0, 0.8, 0.6), 1.5]]:
		var l := DirectionalLight3D.new()
		l.rotation = d[0]
		l.light_color = d[1]
		l.light_energy = d[2]
		to.add_child(l)


func show_item(item: String) -> void:
	if item == id:
		return
	id = item
	for c in get_children():
		c.queue_free()
	add_child(fitted(item, SIZE * (0.5 if Materials.ITEMS.has(item) else 0.72 if Goods.ITEMS.has(item) else 1.0)))
	reset()


func reset() -> void:
	basis = pose(id)
	zoom = 1.0
	spin = Vector2.ZERO
	idle = 9.0
	fingers.clear()


func turn_by(px: Vector2) -> void:
	basis = (Basis(Vector3.UP, px.x * 0.011) * Basis(Vector3.RIGHT, px.y * 0.011) * basis.orthonormalized()).orthonormalized()


func touch(e: InputEvent) -> void:
	if e is InputEventScreenTouch:
		if e.pressed:
			fingers[e.index] = e.position
			spin = Vector2.ZERO
		else:
			fingers.erase(e.index)
	elif e is InputEventScreenDrag:
		if fingers.size() >= 2 and fingers.has(e.index):
			var other: Vector2 = Vector2.ZERO
			for f: int in fingers:
				if f != e.index:
					other = fingers[f]
			var before := (fingers[e.index] as Vector2).distance_to(other)
			fingers[e.index] = e.position
			if before > 20.0:
				zoom = clampf(zoom * e.position.distance_to(other) / before, 0.7, 1.6)
		else:
			fingers[e.index] = e.position
			turn_by(e.relative)
			spin = (e.velocity * 0.011).limit_length(9.0)
	else:
		return
	idle = 0.0


func _process(delta: float) -> void:
	idle += delta
	if fingers.is_empty():
		if spin.length() > 0.05:
			turn_by(spin * delta / 0.011)
			spin *= exp(-3.2 * delta)
		elif idle > 2.0:
			turn_by(Vector2(0.45 * delta / 0.011, 0))
	else:
		spin *= exp(-12.0 * delta)  # dedo parado: nao sai rodando ao soltar
	scale = Vector3.ONE * zoom
