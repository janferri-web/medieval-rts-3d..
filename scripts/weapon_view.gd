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
	"shuriken_4": Vector3(62, 12, 0), "shuriken_8": Vector3(62, 12, 0), "shuriken_gigante": Vector3(62, 20, 0), "remedio": Vector3(22, 0, 0), "perola_deusa_aguas": Vector3(20, 35, 0), "mascara_serpente": Vector3(6, -28, 0), "katana_serpente": Vector3(8, 0, -52), "guarda_vila": Vector3(62, 18, 0),
	"lanca": Vector3(10, 30, -48), "arco": Vector3(8, 72, -28), "flechas_fogo": Vector3(10, 20, 48), "peixe": Vector3(8, 68, 0),
	"katana_treino": Vector3(8, 0, -52), "voz_do_sino": Vector3(8, 0, -52), "contratempo": Vector3(8, 0, -52),
	"bokken": Vector3(8, 0, -52), "espada_curta": Vector3(8, 0, -48), "adaga": Vector3(8, 0, -46), "sabre": Vector3(8, 0, -50), "nodachi": Vector3(8, 0, -52), "crepusculo": Vector3(8, 0, -50),
	"machado_guerra": Vector3(6, -14, -28), "tetsubo": Vector3(8, 0, -42), "leme_mudo": Vector3(8, 0, -48), "naginata": Vector3(8, 0, -48), "yari": Vector3(10, 30, -48), "yumi": Vector3(8, 72, -28), "arco_longo": Vector3(8, 72, -28), "arco_coruja": Vector3(8, 72, -28),
	"ninjato": Vector3(8, 0, -52), "kama": Vector3(6, -12, -30), "sai": Vector3(8, 0, -46), "tanto_lua": Vector3(8, 0, -46),
	"caca": Vector3(4, -16, -9), "montante": Vector3(10, 25, -48), "maca_guerra": Vector3(8, 20, -35), "flechas": Vector3(10, 20, 48),
	"espada_longa": Vector3(10, 25, -42), "machado": Vector3(8, 20, -30), "maca": Vector3(8, 20, -35), "elmo": Vector3(12, 32, 0), "escudo": Vector3(6, -28, 0), "ferradura": Vector3(10, 20, 180),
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
	if item == "guarda_vila":
		return Armory.vila_guard()
	if item == Materials.MASK:
		return Materials.model(item)
	if item.begins_with("katana_") and not Arms.ITEMS.has(item):  # como fica depois da forja
		var k: Node3D = load(Samurai.KATANA).instantiate()
		Purse.dress(k, int(item.get_slice("_", 1)))
		return k
	if item == "lanca":
		return MountedArms.lance()
	if item == "arco":
		var b := MountedArms.Bow.new()
		b._ready()  # a medida precisa dele pronto antes de entrar na cena
		b.arrow.free()
		b.arrow = Node3D.new()
		b.add_child(b.arrow)
		return b
	if item == "flechas" or item == "flechas_fogo":
		var bunch := Node3D.new()
		for i in 3:
			var a := MountedArms.arrow()
			a.position = Vector3(0.03 * i, 0.05 * (i - 1), 0.02 * (i % 2))
			if item == "flechas_fogo":  # pano com oleo, ja aceso
				var ball := MeshInstance3D.new()
				var sm := SphereMesh.new()
				sm.radius = 0.02
				sm.height = 0.05
				sm.radial_segments = 8
				sm.rings = 4
				var fm := StandardMaterial3D.new()
				fm.albedo_color = Color(0.3, 0.12, 0.04)
				fm.emission_enabled = true
				fm.emission = Color(1.0, 0.36, 0.06)
				fm.emission_energy_multiplier = 1.6
				sm.material = fm
				ball.mesh = sm
				ball.rotation.z = PI / 2
				ball.position.x = MountedArms.ARROW_LEN * 0.5 - 0.01
				a.add_child(ball)
			bunch.add_child(a)
		return bunch
	if FishSchool.SPECIES.has(item):
		return FishSchool.model(item)
	if Wardrobe.ITEMS.has(item):
		return Garments.mannequin(item) if Wardrobe.ITEMS[item]["slot"] == "traje" or Garments.is_piece(item) else Garments.model(item)
	if Goods.ITEMS.has(item):
		return Goods.model(item)
	if Arms.is_bow(item):
		var y := Armory.bow(item)
		y._ready()
		y.arrow.free()
		y.arrow = Node3D.new()
		y.add_child(y.arrow)
		return y
	if Arms.ITEMS.has(item):
		return Armory.model(item)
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
	if item == HERB:
		var h := Loot.herb_mesh(14, 0.34)
		(h.material_override as StandardMaterial3D).albedo_color = Color(0.42, 0.42, 0.42)  # a vitrine e bem mais clara que o mapa
		return h
	return load(Throwables.DIR + item + ".glb").instantiate()


static func pose(item: String) -> Basis:
	if Wardrobe.ITEMS.has(item):
		var at: Vector3 = {"costas": Vector3(6, 155, 0), "amuleto": Vector3(4, 12, 0), "traje": Vector3(3, 24, 0)}.get(Wardrobe.ITEMS[item]["slot"], Vector3(8, 28, 0))
		if item == "estandarte":
			at.y = 20.0
		return Basis(Vector3.RIGHT, deg_to_rad(at.x)) * Basis(Vector3.UP, deg_to_rad(at.y))
	var r: Vector3 = POSE["caca" if Goods.ITEMS.get(item, {}).has("hunt") else "peixe" if FishSchool.SPECIES.has(item) else item if POSE.has(item) else KATANA]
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


func show_item(item: String) -> void:
	if item == id:
		return
	id = item
	for c in get_children():
		c.queue_free()
	add_child(fitted(item, SIZE * (0.5 if item == Materials.PEARL else 0.7 if item in [Materials.MASK, "guarda_vila"] else 1.0)))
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
