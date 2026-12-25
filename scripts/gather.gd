class_name Gather
extends Node3D
## O que ha para recolher em cada mapa: achados da natureza, minerios e tesouros,
## os peixes dos rios e o que os inimigos deixam cair. Tudo vai para a Bolsa.

## [item, x, z, quantos, nome se for achado unico]. A altura vem do chao.
const VALE := [
	["cogumelo", 6.0, 36.0, 2], ["cogumelo", 27.0, 55.0, 1], ["cogumelo", 24.0, 131.0, 2], ["cogumelo", 33.0, 152.0, 1], ["cogumelo", 26.0, 178.0, 2], ["cogumelo", 9.0, 196.0, 1],
	["cogumelo_lua", 41.0, 156.0, 1], ["cogumelo_lua", 64.0, 166.0, 1], ["cogumelo_lua", -70.0, 98.0, 1],
	["flor_lua", 38.0, 34.0, 1], ["flor_lua", 46.0, 47.0, 2], ["flor_lua", -52.0, 94.0, 1], ["flor_lua", -58.0, 117.0, 2], ["flor_lua", 80.0, 178.0, 1], ["flor_lua", -5.0, 236.0, 1],
	["raiz_dourada", 50.0, 34.0, 1], ["raiz_dourada", -18.0, 268.0, 1],
	["moeda_antiga", -14.0, 113.0, 1], ["moeda_antiga", 77.0, 164.0, 2], ["moeda_antiga", -14.0, 336.0, 2],
	["anel_rubi", 16.0, 338.0, 1, "anel_castelo"],
]
const VILA := [
	["flor_lua", 5.5, -63.0, 2], ["flor_lua", 21.0, -66.0, 1], ["flor_lua", -36.0, -52.0, 1], ["flor_lua", 95.0, -53.0, 1],
	["cogumelo", 26.0, 84.0, 2], ["cogumelo", 44.0, 93.0, 2], ["cogumelo", 66.0, 90.0, 1], ["cogumelo", -20.0, 88.0, 1], ["cogumelo_lua", 88.0, 94.0, 1], ["cogumelo_lua", 104.0, 88.0, 1],
	["raiz_dourada", -34.0, 92.0, 1], ["raiz_dourada", 58.0, -112.0, 1], ["moeda_antiga", 12.0, -57.0, 1],
]
## No fundo do rio: z conta da margem da vila.
const RIO := [
	["concha", 12.0, 7.0, 2], ["concha", 27.0, 9.0, 1], ["concha", 39.0, 13.0, 2], ["concha", -14.0, 8.0, 1], ["concha", -33.0, 12.0, 2], ["concha", 82.0, 16.0, 1], ["concha", 20.0, 27.0, 1],
	["madreperola", 31.0, 26.0, 1], ["madreperola", -26.0, 26.0, 1], ["madreperola", -74.0, 20.0, 1],
	["moeda_antiga", 53.0, 26.0, 3], ["moeda_antiga", 74.0, 44.0, 2], ["moeda_antiga", -40.0, 25.0, 2],
	["calice", 49.0, 43.0, 1, "calice_navio"], ["anel_rubi", 76.0, 30.0, 1, "anel_navio"], ["idolo_jade", -38.0, 40.0, 1, "idolo_templo"],
]
const CAVERNA := [
	["cogumelo", -3.0, 104.0, 2], ["cogumelo_lua", 5.0, 93.0, 1], ["cogumelo_lua", 67.0, 12.0, 1], ["cogumelo_lua", -58.0, 8.0, 1], ["cogumelo_lua", 47.0, -23.0, 1],
	["ferro", -22.0, 63.0, 2], ["ferro", -36.0, 59.0, 2], ["ferro", -49.0, 43.0, 3], ["ferro", -57.0, 37.0, 2], ["ferro", 33.0, 55.0, 1],
	["pepita", -56.0, 49.0, 1], ["pepita", -66.0, 29.0, 1],
	["ametista", 1.0, 34.0, 1], ["ametista", 6.0, 21.0, 1], ["ametista", -1.0, 13.0, 1], ["ametista", 6.0, 5.0, 2], ["ametista", -20.0, 19.0, 1],
	["moeda_antiga", 51.0, 48.5, 1], ["moeda_antiga", 7.0, -110.0, 2], ["anel_rubi", 58.0, 55.0, 1, "anel_prisao"],
	["coracao_ametista", -45.5, -53.0, 1, "coracao_camara"],
]
const PEDRAS := [
	["cogumelo", -30.0, 176.0, 1], ["cogumelo", -100.0, 246.0, 2], ["cogumelo", -92.0, 232.0, 1], ["flor_lua", -36.0, 192.0, 1], ["flor_lua", -62.0, 214.0, 2],
	["flor_lua", -104.0, 262.0, 1], ["raiz_dourada", -112.0, 270.0, 1], ["moeda_antiga", -32.0, 184.0, 1], ["calice", -56.0, 294.0, 1, "calice_vigia"],
]
## Cardumes: [especie, quantos, x, z, raio do passeio].
const RIVER_FISH := [["carpa", 5, 22.0, 15.0, 8.0], ["ayu", 7, 8.5, 21.0, 9.0], ["ayu", 6, -26.0, 14.0, 8.0], ["carpa", 4, 86.0, 0.0, 8.0], ["namazu", 1, 40.0, 26.0, 7.0], ["namazu", 1, -76.0, 18.0, 7.0], ["dourada", 1, -34.0, 34.0, 8.0]]
const LAKE_FISH := [["carpa", 4, -90.0, 108.0, 9.0], ["namazu", 1, -100.0, 114.0, 8.0]]

## O que cada inimigo deixa: moedas (de, ate) e [item, chance].
const DROPS := {
	"ashigaru": [3, 7, [["espada_velha", 0.3], ["placa_armadura", 0.35]]],
	"ronin": [6, 14, [["espada_velha", 0.5], ["amuleto", 0.35]]],
	"shinobi": [8, 16, [["mascara", 0.4], ["amuleto", 0.25]]],
	"carnical": [10, 20, [["placa_armadura", 0.9], ["amuleto", 0.4]]],
	"pranteadora": [15, 25, [["lagrima", 1.0]]],
	"dama": [120, 160, [["leque_dama", 1.0]]],
}
const MAX_DROPS := 24
const AWAKE := 34.0  # os cardumes so nadam com o jogador por perto

var game: Game
var schools: Array[FishSchool] = []
var spots: Array[Loot] = []  # achados do mapa
var drops: Array[Loot] = []
var tick := 0.0


func setup(g: Game) -> void:
	game = g
	name = "Achados"
	var v := g.valley
	match Game.map:
		"abrigo":
			_place(VILA)
			for r: Array in RIO:
				_spot(r[0], float(r[1]), float(r[2]) - Abrigo.shore(r[1]), r[3], r[4] if r.size() > 4 else "", false)
			_fish(RIVER_FISH, 0.0)
		"caverna":
			_place(CAVERNA)
		"pedras":
			_place(PEDRAS)
		_:
			_place(VALE)
			_fish(LAKE_FISH, Valley.LAKE.y)
	if not schools.is_empty():
		var f := SpearFishing.start(g.player)
		g.player.fishing = f
		f.keep = _keep_fish
		f.sounded.connect(func(id: String, at: Vector3, db: float, pitch: float): g.sound.sfx.at(id, at, db, pitch))
		f.landed.connect(func(_what: String, _n: int, _heal: float): SaveGame.write(g))
	set_process(v != null)
	if not v.peaceful:  # deixa prontos os espolios: montar no meio da luta daria um tranco
		for style: String in DROPS:
			for e: Array in DROPS[style][2]:
				Goods.model(e[0]).free()
		Goods.model(Goods.COINS).free()


## O peixe trazido a tona vai para a bolsa. Bolsa cheia: come na hora.
func _keep_fish(kind: String) -> bool:
	return Bag.add(kind, 1) == 0


func _place(list: Array) -> void:
	for r: Array in list:
		_spot(r[0], r[1], r[2], r[3], r[4] if r.size() > 4 else "")


## Em terra vai para o ponto de andar mais perto; no rio fica onde foi posto.
func _spot(id: String, x: float, z: float, n: int, once: String, walk := true) -> void:
	if once != "" and Materials.found.has(once):
		return  # um so por partida
	if walk:
		var c := game.encounters.nav.nearest(Vector3(x, 0, z))
		x = c.x
		z = c.y
	var l := Loot.place(game, {"xf": Transform3D(Basis(Vector3.UP, x * 1.7 + z), Vector3(x, game.valley.ground(x, z), z)), "look": "bem", "gifts": {id: n}})
	l.once = once
	game.loots.append(l)
	spots.append(l)


# ------------------------------------------------------------------ peixes

func _fish(list: Array, top: float) -> void:
	for f: Array in list:
		var s := FishSchool.new()
		s.kind = f[0]
		s.count = f[1]
		s.player = game.player
		var c := Vector2(f[2], f[3])
		var low := 0.25 if f[0] == "namazu" else 0.7  # o bagre vive rente ao fundo
		s.inside = _room.bind(c, float(f[4]), top, low)
		s.position = Vector3(c.x, top - 1.9, c.y)
		add_child(s)
		schools.append(s)


## O ponto permitido mais perto: dentro do raio, entre o fundo e a superficie,
## e fora das pedras grandes.
func _room(p: Vector3, c: Vector2, r: float, top: float, low: float) -> Vector3:
	var q := Vector2(p.x, p.z) - c
	if q.length() > r:
		q = q.normalized() * r
	q += c
	if game.valley is Abrigo:
		for b: Array in (game.valley as Abrigo).boulders:
			var o := Vector2(b[0].x, b[0].z)
			var wide := float(b[1]) + 0.35
			if q.distance_to(o) < wide:
				q = o + (q - o).normalized() * wide if q != o else o + Vector2(wide, 0)
	var bed := game.valley.ground(q.x, q.y)
	var y := minf(top - 0.75, bed + 1.0) if low < 0.5 else top - 0.75
	return Vector3(q.x, clampf(p.y, minf(bed + low, y), y), q.y)


func _process(delta: float) -> void:
	tick -= delta
	if tick > 0.0:
		return
	tick = 0.4
	var p := game.player.global_position
	for s in schools:
		var near := s.center.distance_to(p) < AWAKE
		if near != s.visible:
			s.visible = near
			s.set_physics_process(near)


# ------------------------------------------------------------------ inimigos

func spoils(style: String) -> Dictionary:
	var got := {}
	if not DROPS.has(style):
		return got
	var d: Array = DROPS[style]
	for e: Array in d[2]:
		if randf() < float(e[1]) and not (Goods.rare(e[0]) == Goods.UNIQUE and Materials.found.has(e[0])):
			got[e[0]] = 1
	got[Goods.COINS] = randi_range(d[0], d[1])
	return got


## A trouxa aparece ao lado do corpo depois que ele cai.
func drop(e: Enemy) -> void:
	var got := spoils(e.style)
	if got.is_empty():
		return
	var at := e.global_position + Vector3(cos(e.facing), 0, -sin(e.facing)) * 0.45
	await get_tree().create_timer(1.3, false).timeout
	if not is_inside_tree() or game.leaving:
		return
	var q := PhysicsRayQueryParameters3D.create(at + Vector3.UP * 1.2, at + Vector3.DOWN * 3.0, 1)
	var hit := get_world_3d().direct_space_state.intersect_ray(q)
	if hit:
		at = hit["position"]
	var l := Loot.place(game, {"xf": Transform3D(Basis(Vector3.UP, e.facing if is_instance_valid(e) else 0.0), at), "look": "trouxa", "gifts": got})
	for id: String in got:
		if id != Goods.COINS and Goods.rare(id) == Goods.UNIQUE:
			l.once = id
	game.loots.append(l)
	drops.append(l)
	while drops.size() > MAX_DROPS:  # as mais antigas somem
		var old: Loot = drops.pop_front()
		if is_instance_valid(old):
			game.loots.erase(old)
			old.queue_free()
