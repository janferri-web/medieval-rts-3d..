class_name VillageLife
extends Node
## Cavalos de montar e cardumes de pesca de Rocca Bellavalle. So trabalha (e so
## aparece) o que esta perto do samurai; cavalo morto ou perdido volta ao posto
## quando ele esta longe.

## Cavalos: [tipo, "estabulo" (lugar dentro dele) ou "chao" (x, z), giro].
const HORSES := [
	["guerra", "estabulo", Vector3(0.0, 0, -1.3), 0.05],
	["alazao", "estabulo", Vector3(4.8, 0, -1.4), -0.06],
	["estrela", "chao", Vector3(-19.5, 0, -69.0), 0.5],  # no patio, ao lado do estabulo
	["selvagem", "chao", Vector3(16.0, 0, -121.0), 2.2],
	["palomino", "chao", Vector3(3.0, 0, -122.5), -0.9],
	["malhado", "chao", Vector3(50.0, 0, -141.0), -2.3],
]
## Cardumes: [tipo, quantos, x, z, meia largura x, z]. Longe da nau, das ruinas e dos pilares.
const SCHOOLS := [
	["ayu", 10, -16.0, 20.0, 8.0, 7.0], ["carpa", 8, 21.0, 24.0, 9.0, 8.0], ["namazu", 2, 33.0, 46.0, 7.0, 6.0],
	["carpa", 7, -12.0, 44.0, 8.0, 8.0], ["ayu", 10, 97.0, 30.0, 8.0, 8.0], ["namazu", 2, -97.0, 30.0, 8.0, 9.0],
	["dourada", 2, 124.0, 34.0, 9.0, 8.0],
	["ayu", 10, 8.0, 36.0, 8.0, 7.0], ["carpa", 8, 45.0, 22.0, 8.0, 8.0], ["ayu", 10, 62.0, 46.5, 8.0, 4.5],
	["carpa", 7, 80.0, 20.0, 8.0, 8.0], ["namazu", 2, 60.0, 14.0, 7.0, 5.0], ["ayu", 10, -38.0, 22.0, 8.0, 8.0],
	["carpa", 8, -36.0, 43.0, 8.0, 7.0], ["ayu", 9, -63.0, 15.0, 7.0, 6.0], ["carpa", 7, -80.0, 40.0, 8.0, 7.0],
	["dourada", 1, -56.0, 44.0, 7.0, 6.0], ["namazu", 1, 2.0, 14.0, 7.0, 5.0],
	["tucunare", 5, 86.0, 32.0, 8.0, 7.0], ["tucunare", 4, -25.0, 34.0, 8.0, 6.0], ["tucunare", 5, 32.0, 40.0, 7.0, 6.0], ["tucunare", 4, -74.0, 30.0, 7.0, 7.0],
	["jau", 1, 113.0, 18.0, 7.0, 6.0], ["jau", 1, -106.0, 27.0, 7.0, 7.0], ["jau", 1, 25.0, 26.0, 6.0, 6.0], ["jau", 1, 84.0, 31.0, 7.0, 7.0],
]
const SEE_HORSE := 75.0
const SEE_FISH := 34.0
const LOST := 45.0  # so some e volta ao posto se ninguem esta vendo
const CELL := 0.7  # malha do fundo medido em cada cardume
const DOWN := -26.0  # abaixo do poco mais fundo
const WADE := -0.55  # ate onde o cavalo entra na agua

var game: Game
var v: Abrigo
var herd: Array[Horse] = []
var schools: Array[FishSchool] = []
var _beds := {}  # cardume -> altura do fundo, contando pedras e troncos
var _wait := 0.0
var _told_ride := false
var _told_fish := false


func _ready() -> void:
	v = game.valley as Abrigo
	var p := game.player
	game.start_fishing()
	for s: Array in SCHOOLS:
		var f := FishSchool.new()
		f.kind = s[0]
		f.count = s[1]
		f.player = p
		var bottom: bool = FishSchool.SPECIES[s[0]].get("bottom", false)
		var low := 0.5 if s[0] == "jau" else 0.35 if bottom else 0.7
		f.inside = _swim_room.bind(schools.size(), Vector2(s[2], s[3]), Vector2(s[4], s[5]), low, bottom, FishSchool.SPECIES[s[0]].get("layer", 6.0))
		f.position = Vector3(s[2], minf(-2.4, v.ground(s[2], s[3]) * (1.0 if bottom else 0.35)), s[3])
		add_child(f)
		schools.append(f)
	for i in HORSES.size():
		herd.append(_bring(i))
	_near_only()


func post(i: int) -> Transform3D:
	var h: Array = HORSES[i]
	var at: Vector3 = h[2]
	if h[1] == "estabulo":
		at = (v.built["estabulo"] as Transform3D) * at
	else:
		at.y = v.ground(at.x, at.z)
	return Transform3D(Basis(Vector3.UP, h[3]), at + Vector3.UP * 0.08)


func _bring(i: int) -> Horse:
	var h := game.spawn_horse(HORSES[i][0], post(i).origin, HORSES[i][3])
	h.barred = _barred
	h.disable_mode = CollisionObject3D.DISABLE_MODE_KEEP_ACTIVE
	return h


## Onde cavalo nenhum entra: casas, passagens e agua funda.
func _barred(p: Vector3) -> bool:
	return p.y < WADE or v.room_at(p, 0.6) != ""


## Agua livre mais perto: dentro da area do cardume, fora do leito e das pedras.
func _swim_room(p: Vector3, id: int, mid: Vector2, half: Vector2, low: float, bottom: bool, layer: float) -> Vector3:
	p.x = clampf(p.x, mid.x - half.x, mid.x + half.x)
	p.z = clampf(p.z, mid.y - half.y, mid.y + half.y)
	for b: Array in v.boulders:
		var c: Vector3 = b[0]
		var r: float = b[1] * 1.15 + 0.3
		var d := Vector2(p.x - c.x, p.z - c.z)
		if d.length_squared() < r * r:
			d = d.normalized() * r if d.length() > 0.01 else Vector2(r, 0)
			p.x = c.x + d.x
			p.z = c.z + d.y
	var bed := maxf(v.ground(p.x, p.z), _bed(id, Vector2(p.x, p.z) - mid + half, half))
	# os do fundo ficam no fundo; os outros, na camada de agua de que gostam
	p.y = clampf(p.y, bed + low, bed + low + 0.5) if bottom else clampf(p.y, maxf(bed + low, -layer), maxf(-0.9, bed + low))
	p.y = minf(p.y, -0.7)
	return p


## Mede o fundo com tudo o que ha nele. So na primeira vez que se chega perto:
## no comeco do jogo a fisica ainda nao esta pronta.
func _sound_out(id: int) -> void:
	var s: Array = SCHOOLS[id]
	var nx := ceili(s[4] * 2.0 / CELL) + 1
	var nz := ceili(s[5] * 2.0 / CELL) + 1
	var raw := PackedFloat32Array()
	raw.resize(nx * nz)
	var space := v.get_world_3d().direct_space_state
	for j in nz:
		for i in nx:
			var x: float = s[2] - s[4] + i * CELL
			var z: float = s[3] - s[5] + j * CELL
			var hit := space.intersect_ray(PhysicsRayQueryParameters3D.create(Vector3(x, -0.3, z), Vector3(x, DOWN, z), 1))
			raw[j * nx + i] = hit["position"].y if hit else DOWN
	# cada ponto fica com o mais alto da volta: o peixe comeca a subir antes da pedra
	var top := raw.duplicate()
	for j in nz:
		for i in nx:
			for b in range(maxi(j - 1, 0), mini(j + 2, nz)):
				for a in range(maxi(i - 1, 0), mini(i + 2, nx)):
					top[j * nx + i] = maxf(top[j * nx + i], raw[b * nx + a])
	_beds[id] = top


func _bed(id: int, q: Vector2, half: Vector2) -> float:
	if not _beds.has(id):
		return DOWN
	var top: PackedFloat32Array = _beds[id]
	var nx := ceili(half.x * 2.0 / CELL) + 1
	var nz := top.size() / nx
	var i := clampi(int(q.x / CELL), 0, nx - 2)
	var j := clampi(int(q.y / CELL), 0, nz - 2)
	var u := clampf(q.x / CELL - i, 0.0, 1.0)
	var w := clampf(q.y / CELL - j, 0.0, 1.0)
	return lerpf(lerpf(top[j * nx + i], top[j * nx + i + 1], u), lerpf(top[j * nx + nx + i], top[j * nx + nx + i + 1], u), w)


func _process(delta: float) -> void:
	var p := game.player
	if p.state == Player.State.RIDE and not _told_ride:
		_told_ride = true
		game.help.text = "Montado:   Setas: trocar espada, lança e arco   Quadrado: atacar\nX: galope   Botão da mão: descer"
		game.help_time = 11.0
	_wait -= delta
	if _wait > 0.0:
		return
	_wait = 0.4
	_near_only()
	if p.is_swimming() and not _told_fish:
		for s in schools:
			if s.visible and s.center.distance_to(p.global_position) < 12.0:
				_told_fish = true
				tell_fishing(game)


static func tell_fishing(g: Game) -> void:
	g.help.text = "Segure Quadrado para mirar: o peixe brilha. Solte e o samurai avança e crava.\nDepois suba com X: o peixe só conta quando você volta à tona"
	g.help_time = 11.0


func _near_only() -> void:
	var at := game.player.global_position
	var cam := get_viewport().get_camera_3d()
	var eye := cam.global_position if cam else at
	for i in herd.size():
		var h := herd[i]
		var d := h.global_position.distance_to(at)
		var home := post(i).origin
		var away := h.global_position.distance_to(home)
		if h.rider == null and d > LOST and home.distance_to(at) > LOST and (h.dead or away > 3.0):
			if h.dead:
				h.queue_free()
				h = _bring(i)
				herd[i] = h
			else:
				h.place(home, HORSES[i][3])
			d = home.distance_to(at)
		awake(h, minf(d, h.global_position.distance_to(eye)) < SEE_HORSE or h.rider != null)
	for i in schools.size():
		var s := schools[i]
		var near := minf(s.center.distance_to(at), s.center.distance_to(eye)) < SEE_FISH
		if near and not _beds.has(i) and Engine.get_physics_frames() > 3:
			_sound_out(i)
		awake(s, near)


static func awake(n: Node3D, on: bool) -> void:
	if n.visible == on:
		return
	n.visible = on
	n.process_mode = Node.PROCESS_MODE_INHERIT if on else Node.PROCESS_MODE_DISABLED
