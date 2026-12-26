class_name Town
extends Node
## A vida de Rocca Bellavalle. Todos os moradores existem o tempo todo como conta
## (Dweller); so os mais perto da camera ganham corpo (TownBody). As contas andam
## em fatias, poucas pessoas por quadro; dormindo ou longe, ninguem e desenhado.

## Por qualidade grafica: [corpos ao mesmo tempo, ate quantos metros aparecem]
const LIMIT := [[14, 52.0], [10, 42.0], [6, 32.0], [12, 46.0]]
const TICK := 0.25  # cada conta e refeita a cada tanto
const KEEP := 6.0  # folga antes de tirar um corpo (nao pisca na beirada)
const NEAR_POP := 14.0  # mais perto que isto ninguem surge na frente dele
const HELLO := 4.2
const HELLO_REST := 45.0
const STEED := "estrela"

var game: Game
var v: Abrigo
var nav: ValleyNav
var places: TownPlaces
var people: Array[Dweller] = []
var dark := false
var steed: Horse  # o cavalo do Duarte
var near: TownBody  # com quem da para falar
var _turn := 0  # de quem e a vez
var _hour := -1.0
var _routes := {}
var _planned := 0  # rotas calculadas neste quadro
var _cull := 0.0
var _hush := 0.0
var _clock := 0.0
var _polite := 0.0  # um cumprimento de cada vez
var _saddle: Node3D
var _murmur: AudioStreamPlayer3D
var _lute: AudioStreamPlayer3D
var clock := 0.0  # tempo corrido, para revezar os gestos
var cost := 0.0  # ms por quadro, media (medidor e testes)


func _ready() -> void:
	name = "Moradores"
	v = game.valley as Abrigo
	places = TownPlaces.new(v, game.encounters.nav)
	nav = places.nav
	for id: String in Neighbors.FOLK:
		var d: Dictionary = Neighbors.FOLK[id]
		var w := _join(d["look"], d["home"], d["day"])
		w.id = id
		w.size = d.get("size", 1.0)
		w.bow = d.get("bow", false)
		w.rides = d.get("horse", false)
		w.hat = d.get("hat", "")
		w.cart = d.get("cart", false)
		w.dye = d.get("dye", Vector3.ZERO)
	for e: Array in Neighbors.EXTRAS:
		var w := _join(e[0], e[1], Neighbors.DAYS[e[2]])
		w.dye = e[3]
		w.hat = e[4] if e.size() > 4 else ""
		w.size = 0.8 if e[0] == "menina" else 0.94 + 0.11 * fposmod(people.size() * 0.37, 1.0)
		w.guard = (e[2] as String).begins_with("guarda")
		w.carries = e[2] == "carga"
	_saddle = Node3D.new()
	add_child(_saddle)
	_murmur = _loop("torcida", 3.0, 22.0)
	_murmur.pitch_scale = 0.92
	_lute = _loop("alaude", 5.0, 34.0)
	settle()


func _loop(id: String, size: float, reach: float) -> AudioStreamPlayer3D:
	var out := AudioStreamPlayer3D.new()
	var s := (load("res://assets/audio/loops/%s.ogg" % id) as AudioStream).duplicate() as AudioStreamOggVorbis
	s.loop = true
	out.stream = s
	out.bus = "Ambiente"
	out.unit_size = size
	out.max_distance = reach
	out.volume_db = -60.0
	add_child(out)
	return out


func _join(look: String, house: int, day: Array) -> Dweller:
	var w := Dweller.new()
	w.look = look
	w.day = day
	w.late = fposmod(people.size() * 0.618, 1.0) * 0.4 - 0.1
	w.lane = (0.35 if people.size() % 2 else -0.35) + fposmod(people.size() * 0.29, 0.3)
	var h: Array = Abrigo.HOUSES[house]
	w.home = v.house_at(house) * Transform3D(Basis.IDENTITY, Vector3(-h[2] * 0.2, 0, h[3] / 2.0 + 0.1))
	people.append(w)
	return w


# ------------------------------------------------------------------ as contas

## Poe cada um onde deveria estar a esta hora: no comeco, e quando a hora pula.
func settle() -> void:
	_hour = Game.hour
	dark = Story.is_night(_hour)
	for w in people:
		_drop(w)
	for w in people:
		_go(w, "casa" if Story.fighting() else w.due(_hour), true)
	_clock = 0.0  # no primeiro segundo podem surgir a vista: a cena acabou de mudar
	for i in LIMIT[Quality.level][0]:
		_bodies(true)


func _process(delta: float) -> void:
	var t0 := Time.get_ticks_usec()
	_clock += delta
	clock += delta
	_planned = 0
	dark = Story.is_night(Game.hour)
	if absf(angle_difference(_hour * TAU / 24.0, Game.hour * TAU / 24.0)) > 0.12:  # dormiu, ou mudou a hora
		settle()
	_hour = Game.hour
	# algumas contas por quadro: a vila toda da uma volta em TICK segundos
	_hush += delta * people.size() / TICK
	while _hush >= 1.0:
		_hush -= 1.0
		_turn = (_turn + 1) % people.size()
		_live(people[_turn])
	for w in people:
		if w.state == Dweller.WALK and not waiting(w) and w.step(w.pace() * delta):
			_arrive(w)
	_cull -= delta
	if _cull <= 0.0:
		_cull = 0.12
		_bodies(_clock < 1.0)
	_draw_near(delta)
	_ride(delta)
	_talk_noise(delta)
	cost = lerpf(cost, (Time.get_ticks_usec() - t0) / 1000.0, 0.02)


func _live(w: Dweller) -> void:
	w.quiet -= TICK
	_polite -= TICK / people.size()
	var fight := Story.fighting()
	w.hurry = fight and w.state == Dweller.WALK
	var goal := "casa" if fight else w.due(Game.hour)
	if goal == "treino" and _arena_busy():
		goal = "banco"
	if goal != w.place:
		_go(w, goal, false)
	if w.body:
		_hello(w)


## Torneio ou aula na arena: o patio e dos lutadores.
func _arena_busy() -> bool:
	return game.training.running() or (game.show and game.show.running())


func _drop(w: Dweller) -> void:
	places.leave(w.spot, w.slot)
	w.slot = -1
	w.spot = "casa"
	_strip(w)


func _strip(w: Dweller) -> void:
	if w.body:
		if near == w.body:
			near = null
		w.body.queue_free()
		w.body = null


## Segue para outro lugar; `now` = ja aparece la.
func _go(w: Dweller, id: String, now: bool) -> void:
	if not now and _planned > 0:  # uma rota por quadro
		return
	var spot := id
	var pick := places.claim(id, w, w.pos)
	if pick < 0 and id != "casa":  # tudo ocupado: um banco, ou volta para casa
		spot = "banco"
		pick = places.claim(spot, w, w.pos)
	if pick < 0:
		spot = "casa"
	var key := "%s%d>%s%d" % [w.spot, w.slot, spot, pick] if w.state != Dweller.WALK and w.spot != "casa" and spot != "casa" else ""
	var from_home := w.state == Dweller.HOME
	places.leave(w.spot, w.slot)
	w.place = id
	w.spot = spot
	w.slot = pick
	var goal: Transform3D = w.home if pick < 0 else places.all[spot][pick][1]
	w.at = 0
	if w.rides and id.begins_with("passeio"):
		w.mounted = true
	if now:
		w.pos = goal.origin
		w.path = PackedVector3Array()
		_arrive(w)
		return
	_planned += 1
	if key != "" and _routes.has(key):
		w.path = _routes[key]
	else:
		w.path = route(w.pos, goal.origin)
		if key != "":
			_routes[key] = w.path
	w.state = Dweller.WALK
	w.hurry = Story.fighting()
	if from_home:
		sound("door", w.pos + Vector3.UP, -6.0)


func _arrive(w: Dweller) -> void:
	w.hurry = false
	if w.slot < 0:
		w.state = Dweller.HOME
		w.mounted = false
		w.yaw = w.home.basis.get_euler().y
		if w.body:
			sound("door", w.pos + Vector3.UP, -6.0)
			_strip(w)
		return
	w.state = Dweller.THERE
	w.yaw = (places.all[w.spot][w.slot][1] as Transform3D).basis.get_euler().y
	if w.mounted and not w.place.begins_with("passeio"):
		w.mounted = false


## Caminho a pe entre dois pontos; quem atravessa o rio passa pelo meio da ponte.
func route(a: Vector3, b: Vector3) -> PackedVector3Array:
	if (a.z > 1.0) != (b.z > 1.0):
		var town := Vector3(0, 0, -4)
		var woods := Vector3(0, 0, Abrigo.WIDE + 8.0)
		var out := _walk(a, town if a.z <= 1.0 else woods)
		out.append_array(_walk(woods if a.z <= 1.0 else town, b))
		return out
	return _walk(a, b)


func _walk(a: Vector3, b: Vector3) -> PackedVector3Array:
	var out := PackedVector3Array([a])
	var cells := nav.grid.get_id_path(nav.nearest(a), nav.nearest(b), true)
	var i := 0
	while i < cells.size():  # corta as quinas da grade
		var here := Vector3(cells[i].x, 0, cells[i].y)
		out.append(here)
		var next := i + 1
		for j in range(i + 3, mini(i + 13, cells.size()), 3):
			if not nav.clear(here, Vector3(cells[j].x, 0, cells[j].y)):
				break
			next = j
		i = next
	out.append(b)
	return out


# ------------------------------------------------------------------ perguntas dos corpos

func act_of(w: Dweller) -> Dictionary:
	return TownPlaces.ACTS["para" if w.slot < 0 else places.all[w.spot][w.slot][0]]


func has_partner(w: Dweller) -> bool:
	var o := places.partner(w.spot, w.slot) as Dweller if w.slot >= 0 else null
	return o != null and o.state == Dweller.THERE


## Parado no meio do caminho: cumprimentando, ou o cavalo com alguem na frente.
func waiting(w: Dweller) -> bool:
	if w.body == null:
		return false
	return w.body.greet > 0.0 or (w.mounted and _ahead(w, 3.0, 1.0) != 0.0)


## 0 = caminho livre; senao, de que lado (-1 ou 1) o samurai esta na frente dele.
func _ahead(w: Dweller, far: float, wide: float) -> float:
	var d := game.player.global_position - w.pos
	var front := d.x * sin(w.yaw) + d.z * cos(w.yaw)
	var side := d.x * cos(w.yaw) - d.z * sin(w.yaw) - w.lane
	if absf(d.y) > 2.5 or front < -0.4 or front > far or absf(side) > wide:
		return 0.0
	return 1.0 if side >= 0.0 else -1.0


## Quanto se afasta para o lado para nao trombar com o samurai.
func dodge(w: Dweller, now: float) -> float:
	if w.mounted:
		return 0.0
	var s := _ahead(w, 2.6, 0.75)
	if s == 0.0:
		return 0.0
	var side := Vector3(cos(w.yaw), 0, -sin(w.yaw))
	for k: float in ([signf(now), -signf(now)] if absf(now) > 0.3 else [-s, s]):
		if nav.is_open(w.pos + side * (w.lane + k)):
			return k
	return now


## Altura de quem pisa em `p`.
func foot(p: Vector3, ray := true) -> float:
	var y := places.floor_at(p)
	if not ray:
		return y
	var q := PhysicsRayQueryParameters3D.create(Vector3(p.x, y + 0.7, p.z), Vector3(p.x, y - 0.9, p.z), 1)
	var hit := v.get_world_3d().direct_space_state.intersect_ray(q)
	return y if hit.is_empty() else (hit["position"] as Vector3).y


func stony(p: Vector3) -> bool:
	return v.surface_at(p) == "pedra"


func sound(id: String, p: Vector3, db := 0.0) -> void:
	if game.sound:
		game.sound.sfx.at(id, p, db)


# ------------------------------------------------------------------ os corpos

func _bodies(first: bool) -> void:
	var cam := get_viewport().get_camera_3d()
	if cam == null:
		return
	var most: int = LIMIT[Quality.level][0]
	var busy := _arena_busy()
	var yard: Vector3 = v.built["arena"].origin
	if busy:
		most = 3  # a luta fica com o aparelho
	var reach: float = LIMIT[Quality.level][1]
	var eye := cam.global_position
	var list: Array = []
	for w in people:
		if w.state == Dweller.HOME or (busy and w.pos.distance_to(yard) < 16.0):
			_strip(w)
			continue
		var d := eye.distance_to(w.pos)
		if w.body:
			d -= KEEP
		if d < reach:
			list.append([d, w])
		else:
			_strip(w)
	list.sort_custom(func(a: Array, b: Array) -> bool: return a[0] < b[0])
	for i in range(most, list.size()):
		_strip(list[i][1])
	for i in mini(most, list.size()):
		var w: Dweller = list[i][1]
		if w.body:
			continue
		var at_door := w.state == Dweller.WALK and w.at == 0 and w.pos.distance_to(w.home.origin) < 1.5
		if not first and list[i][0] < NEAR_POP and not at_door and cam.is_position_in_frustum(w.pos + Vector3.UP):
			continue  # ninguem surge do nada na frente dele
		var b := TownBody.new()
		b.who = w
		b.town = self
		w.body = b
		v.add_child(b)
		return  # um por vez


func _draw_near(delta: float) -> void:
	var cam := get_viewport().get_camera_3d()
	near = null
	if cam == null:
		return
	var best := INF
	var me := game.player.global_position
	for w in people:
		var b := w.body
		if b == null:
			continue
		var p := b.global_position
		var far := cam.global_position.distance_to(p)
		b.update(delta, far < 3.0 or cam.is_position_in_frustum(p + Vector3.UP * 1.6) or cam.is_position_in_frustum(p), far)
		if w.id != "" and not w.hurry and not w.mounted and b.in_reach(me) and me.distance_to(p) < best:
			best = me.distance_to(p)
			near = b


func _hello(w: Dweller) -> void:
	if w.quiet > 0.0 or _polite > 0.0 or w.hurry or w.mounted or not Neighbors.friend(w.id):
		return
	if w.body.global_position.distance_to(game.player.global_position) > HELLO or act_of(w).has("seat") and w.state == Dweller.THERE:
		return
	w.quiet = HELLO_REST
	_polite = 2.0
	w.body.greet = 1.5
	sound("cloth", w.body.global_position + Vector3.UP, 0.0)


## Conversa baixa onde ha gente de prosa perto dele, e a musica do alaude.
func _talk_noise(delta: float) -> void:
	var mid := Vector3.ZERO
	var n := 0
	for w in people:
		if w.body and w.state == Dweller.THERE and act_of(w).has("pair") and has_partner(w):
			mid += w.body.global_position
			n += 1
	if n > 0:
		_murmur.global_position = mid / n + Vector3.UP * 1.4
		if not _murmur.playing:
			_murmur.play(randf() * 8.0)
	_murmur.volume_db = move_toward(_murmur.volume_db, -26.0 + 2.0 * minf(n, 5) if n > 0 else -60.0, delta * 20.0)
	if n == 0 and _murmur.volume_db <= -59.0:
		_murmur.stop()
	var song := false
	for w in people:
		if w.body and w.body.clip == "Alaude":
			song = true
			_lute.global_position = w.body.global_position + Vector3.UP * 1.1
	if song and not _lute.playing:
		_lute.play()
	_lute.volume_db = move_toward(_lute.volume_db, -4.0 if song else -60.0, delta * (30.0 if song else 45.0))
	if not song and _lute.volume_db <= -59.0:
		_lute.stop()


# ------------------------------------------------------------------ o cavaleiro

func _ride(delta: float) -> void:
	var w: Dweller = null
	for o in people:
		if o.rides:
			w = o
	var cam := get_viewport().get_camera_3d()
	if w == null or cam == null:
		return
	var hitch: Transform3D = (places.all["estabulo"][0][1] as Transform3D) * Transform3D(Basis(Vector3.UP, PI / 2), Vector3(0, 0, 1.7)) if places.all.has("estabulo") else w.home
	var at := w.pos if w.mounted else hitch.origin
	var far := cam.global_position.distance_to(at)
	if far > LIMIT[Quality.level][1] or (w.mounted and w.body == null):
		if steed:
			steed.queue_free()
			steed = null
		return
	if steed == null:
		if far < NEAR_POP and w.mounted == false and cam.is_position_in_frustum(at + Vector3.UP) and _clock > 1.0:
			return
		steed = game.spawn_horse(STEED, Vector3(at.x, foot(at), at.z), w.yaw if w.mounted else hitch.basis.get_euler().y)
		steed.rider = _saddle  # e dele: ninguem monta, e a fisica do cavalo descansa
		steed.remove_from_group("cavalos")
	if not w.mounted:
		if w.body and w.body.pose:
			w.body.pose.queue_free()
			w.body.pose = null
		if steed.global_position.distance_to(hitch.origin) > 0.1:
			steed.place(Vector3(hitch.origin.x, foot(hitch.origin), hitch.origin.z), hitch.basis.get_euler().y)
		steed.rig.speed = 0.0
		steed.rig.ride = false
		if far < 30.0:
			steed.rig.advance(delta)
		return
	var to := Vector3(at.x, 0, at.z)
	var now := steed.global_position
	var flat := Vector3(now.x, 0, now.z)
	if flat.distance_to(to) > 4.0:
		steed.place(Vector3(at.x, foot(at), at.z), w.yaw)
		now = steed.global_position
		flat = Vector3(now.x, 0, now.z)
	flat = flat.lerp(to, 1.0 - exp(-delta * 4.0))
	var went := Vector2(flat.x - now.x, flat.z - now.z).length() / maxf(delta, 0.001)
	var was := steed.facing
	steed.facing = lerp_angle(steed.facing, w.yaw, 1.0 - exp(-delta * 3.0))
	steed.rotation.y = steed.facing
	steed.global_position = Vector3(flat.x, lerpf(now.y, foot(flat), 1.0 - exp(-delta * 10.0)), flat.z)
	steed.speed = lerpf(steed.speed, went, 1.0 - exp(-delta * 6.0))
	steed.turning = angle_difference(was, steed.facing) / maxf(delta, 0.001)
	steed.rig.speed = steed.speed
	steed.rig.turning = steed.turning
	steed.rig.ride = true
	steed.rig.advance(delta)
	_sit(w.body)


func _sit(b: TownBody) -> void:
	b.global_position = steed.global_position
	b.rotation.y = steed.facing
	if b.pose == null:
		b.pose = RiderPose.new()
		b.skeleton.add_child(b.pose)
	var rig := steed.rig
	var seat: Vector3 = steed.body["seat"]
	var st: Vector3 = steed.body["stirrup"]
	var hb := steed.global_transform.basis * rig.body.basis
	var trot := smoothstep(2.2, 3.2, steed.speed)
	var post := maxf(sin(TAU * rig.clock), 0.0) * 0.06 * trot
	b.pose.hips = Transform3D(Basis(Vector3.UP, steed.facing), rig.on_body(seat + Vector3(0, Riding.HIP + post, 0)))
	b.pose.lean = 0.03 + trot * 0.1
	for i in 2:
		var s := 1.0 if i == 0 else -1.0
		b.pose.feet[i] = rig.on_body(Vector3(seat.x + s * st.x, st.y + Riding.ANKLE, st.z - 0.05))
		b.pose.foot_dir[i] = (hb * Vector3(s * 0.28, 0.12, 1.0)).normalized()
		b.pose.knee_dir[i] = (hb * Vector3(s * 0.62, 0.25, 1.0)).normalized()
		b.pose.hands[i] = rig.on_body(seat + Vector3(s * 0.09, 0.27, 0.36))
	steed.draw_reins([b.pose.hands[0], b.pose.hands[1]])
