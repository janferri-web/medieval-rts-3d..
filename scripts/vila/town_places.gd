class_name TownPlaces
extends RefCounted
## Os lugares da vila e o que se faz em cada um. O lugar e que sabe o gesto, a
## altura do assento e o que a pessoa segura; cada lugar tem vagas, e cada vaga
## so cabe uma pessoa.

## clip = gesto; seat = altura do assento (m); prop = o que aparece na mao ou a
## frente; pair = conversa so se houver alguem na vaga ao lado; sound = [som, s].
const ACTS := {
	"para": {"clip": "Idle"},
	"bracos": {"clip": "Idle_FoldArms"},
	"prosa": {"clip": "Idle_FoldArms", "pair": "Idle_Talking"},
	"senta": {"clip": "Sitting_Idle", "seat": 0.5},
	"mesa": {"clip": "Sitting_Idle", "seat": 0.49, "pair": "Sitting_Talking"},
	"pesca": {"clip": "Sitting_Idle", "seat": 0.02, "prop": "vara"},
	"mexe": {"clip": "Interact"},
	"colhe": {"clip": "Fixing_Kneeling"},
	"reza": {"clip": "Fixing_Kneeling"},
	"racha": {"clip": "M_Cima", "prop": "machado", "sound": ["madeira", 0.0]},
	"espreita": {"clip": "Crouch_Idle"},
	"corre": {"clip": "Jog_Fwd", "ring": 2.1},
	"vigia": {"clip": "Idle"},
	"sela": {"clip": "Idle"},
}
## Lugares marcados a mao: nome -> [gesto, [[x, z, para onde olha em graus], ...]].
const FIXED := {
	"cais_pesca": ["pesca", [[-14.0, 0.85, 0], [45.0, 0.85, 0]]],
	"banca": ["mexe", [[38.1, -9.9, 0]]],
	"fregues": ["bracos", [[20.9, -6.8, 180], [32.4, -6.8, 180], [38.1, -6.8, 180], [43.9, -6.8, 180], [15.1, -6.8, 180], [26.0, -6.6, 180]]],
	"fonte": ["bracos", [[-5.6, -35.2, 90], [-2.6, -30.4, 155], [2.6, -30.3, 205], [-5.0, -38.6, 60]]],
	"taverna_porta": ["bracos", [[-20.2, -6.6, 0]]],
	"oratorio": ["reza", [[56.5, -73.2, 180], [59.5, -73.2, 180]]],
	"adro": ["bracos", [[50.0, -72.0, 0]]],
	"moinho": ["mexe", [[-56.6, -8.2, -90]]],
	"cestos": ["mexe", [[26.9, -17.3, 0], [43.9, -17.3, 0]]],
	"horta": ["colhe", [[95.0, -61.0, 40], [95.0, -64.0, 140]]],
	"cemiterio": ["reza", [[71.0, -91.6, 90], [71.0, -89.0, 90]]],
	"estabulo": ["sela", [[-18.6, -66.6, 90]]],
	"armazem": ["mexe", [[55.0, -8.0, 90], [55.0, -11.0, 90]]],
	"navio": ["mexe", [[66.0, -2.6, 0], [70.0, -2.6, 0]]],
	"estaleiro": ["mexe", [[-50.0, -3.4, 180], [-43.0, -3.4, 180]]],
	"portao": ["vigia", [[-3.4, -6.6, 0], [3.4, -17.6, 180]]],
	"mata_caca": ["espreita", [[-12.0, 84.0, 0], [16.0, 98.0, 60]]],
	"passeio_mata": ["sela", [[-8.0, 78.0, 180]]],
	"passeio_cais": ["sela", [[74.0, -4.0, -90]]],
	"ronda_poente": ["vigia", [[-52.0, -26.5, 0]]],
	"ronda_praca": ["vigia", [[-8.0, -29.0, 90]]],
	"ronda_cais": ["vigia", [[-30.0, -3.4, 0]]],
	"ronda_nascente": ["vigia", [[80.0, -38.0, 90]]],
	"ronda_abadia": ["vigia", [[7.0, -76.0, 0]]],
}
## Onde se para para conversar: dois de frente um para o outro.
const PAIRS := [[-9.5, -29.0], [9.0, -28.6], [14.0, -24.6], [-37.0, -27.4], [56.0, -26.0], [-20.0, -3.4], [60.0, -3.6], [81.5, -42.0]]
const PLAY := Vector2(0, -24.5)

var all := {}  # nome -> [[gesto, Transform3D, ocupante], ...]
var nav: ValleyNav
var v: Abrigo
var _hubs: Array[Vector2i] = []  # a praca e a mata: tem de dar para chegar la


func _init(map: Abrigo, n: ValleyNav) -> void:
	v = map
	nav = TownWays.new(n, floor_at)
	_hubs = [nav.nearest(Vector3(0, 0, -24)), nav.nearest(Vector3(0, 0, Abrigo.WIDE + 8.0))]
	for id: String in FIXED:
		for s: Array in FIXED[id][1]:
			_slot(id, FIXED[id][0], Vector3(s[0], 0, s[1]), deg_to_rad(s[2]))
	for p: Array in PAIRS:
		for s: float in [-1.0, 1.0]:
			_slot("prosa", "prosa", Vector3(p[0] + s * 0.62, 0, p[1]), -s * PI / 2)
	for i in 2:
		_slot("brincar", "corre", Vector3(PLAY.x, 0, PLAY.y), PI * i)
	for e: Array in v.spots:
		var at: Transform3D = e[1]
		match e[0]:
			"banco":
				var yaw := _open_side(at)
				for s: float in [-0.42, 0.42]:
					_slot("banco", "senta", at * Vector3(s, 0, 0), yaw)
			"mesa":
				for s: float in [-1.02, 1.02]:
					_slot("taverna", "mesa", at * Vector3(s, 0, 0), at.basis.get_euler().y - signf(s) * PI / 2)
			"lenha":
				_facing("lenha", "racha", at, 1.9)
			"poco":
				for q: Vector3 in [Vector3(0, 0, 1.6), Vector3(1.6, 0, 0), Vector3(-1.6, 0, 0), Vector3(0, 0, -1.6)]:
					var w := at * q
					if nav.is_open(w):
						_slot("poco", "mexe", w, atan2(at.origin.x - w.x, at.origin.z - w.z))
			"varal":
				_slot("varal", "mexe", at.origin, at.basis.get_euler().y)


func _slot(id: String, act: String, p: Vector3, yaw: float) -> void:
	p.y = floor_at(p)
	if not ACTS[act].has("seat") and not nav.is_open(p) and act != "corre":
		var c := nav.nearest(p)
		if Vector2(c.x - p.x, c.y - p.z).length() < 1.6 or id == "banca":
			if id != "banca":
				p = Vector3(c.x, 0, c.y)
				p.y = floor_at(p)
		else:
			return
	if nav.grid.get_id_path(_hubs[0 if p.z < 1.0 else 1], nav.nearest(p)).is_empty():
		return  # patio fechado (o claustro): ninguem chega
	if not all.has(id):
		all[id] = []
	all[id].append([act, Transform3D(Basis(Vector3.UP, yaw), p), null])


## De frente para uma coisa encostada na parede (so se der para chegar ali).
func _facing(id: String, act: String, at: Transform3D, away: float) -> void:
	for s: float in [1.0, -1.0]:
		var w := at * Vector3(0, 0, away * s)
		if nav.is_open(w):
			var h := floor_at(w)
			for q: Vector3 in [Vector3(0, 0, -1.2 * s), Vector3(0.5, 0, 0), Vector3(-0.5, 0, 0)]:
				if absf(floor_at(w + at.basis * q) - h) > 0.14:
					return  # ladeira: o toco afunda
			_slot(id, act, w, at.basis.get_euler().y + (PI if s > 0.0 else 0.0))
			return


## Banco: vira para a fonte, ou para o lado que tem rua.
func _open_side(at: Transform3D) -> float:
	var yaw := at.basis.get_euler().y
	var water := Vector3(0, at.origin.y, -36) - at.origin
	if water.length() < 9.0:
		return yaw if water.dot(at.basis.z) > 0.0 else yaw + PI
	return yaw if nav.is_open(at * Vector3(0, 0, 1.3)) else yaw + PI


## Altura do chao em que se pisa (a ponte e o cais passam por cima do rio).
func floor_at(p: Vector3) -> float:
	if absf(p.x) < 3.7 and p.z > -1.0 and p.z < Abrigo.WIDE + 6.0:
		return Abrigo.bridge_top(p.z)
	if p.z > -2.5 and p.z < 1.1 and absf(p.x) < 81.0:
		return Abrigo.QUAY + 0.2  # a pedra do cais avanca sobre o barranco
	return v.ground(p.x, p.z)


## Vaga livre mais perto. Devolve -1 se esta tudo ocupado.
func claim(id: String, who: Object, from: Vector3) -> int:
	var best := -1
	var near := INF
	var list: Array = all.get(id, [])
	for i in list.size():
		if list[i][2] == null:
			var d := from.distance_squared_to((list[i][1] as Transform3D).origin)
			if d < near:
				near = d
				best = i
	if best >= 0:
		list[best][2] = who
	return best


func leave(id: String, i: int) -> void:
	if i >= 0:
		all[id][i][2] = null


## Quem esta na vaga ao lado (conversa e mesa vao de duas em duas).
func partner(id: String, i: int) -> Object:
	var j := i ^ 1
	return all[id][j][2] if j < all[id].size() else null
