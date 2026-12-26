class_name LakeFish
extends Node
## Cardumes do lago de Val Cinerea. Dormem quando o samurai esta longe.

## [tipo, quantos, x, z] a partir do meio do lago.
const SCHOOLS := [["carpa", 8, -8.0, -10.0], ["ayu", 10, 10.0, 6.0], ["namazu", 2, -4.0, 12.0], ["carpa", 7, 9.0, -9.0], ["dourada", 1, -12.0, 3.0]]
const ROOM := 6.5  # raio de cada cardume
const SEE := 42.0

var game: Game
var schools: Array[FishSchool] = []
var _wait := 0.0
var _told := false


func _ready() -> void:
	game.start_fishing()
	for s: Array in SCHOOLS:
		var f := FishSchool.new()
		f.kind = s[0]
		f.count = s[1]
		f.player = game.player
		f.inside = _room.bind(Valley.LAKE + Vector3(s[2], 0, s[3]), s[0] == "namazu")
		f.position = Valley.LAKE + Vector3(s[2], -1.8, s[3])
		add_child(f)
		schools.append(f)
	_near_only()


func _room(p: Vector3, mid: Vector3, bottom: bool) -> Vector3:
	var off := Vector2(p.x - mid.x, p.z - mid.z).limit_length(ROOM)
	p.x = mid.x + off.x
	p.z = mid.z + off.y
	var bed := game.valley.ground(p.x, p.z) + (0.35 if bottom else 0.6)
	p.y = clampf(p.y, bed, bed + 0.5 if bottom else Valley.LAKE.y - 0.7)
	return p


func _process(delta: float) -> void:
	_wait -= delta
	if _wait > 0.0:
		return
	_wait = 0.4
	_near_only()
	if game.player.is_swimming() and not _told:
		_told = true
		VillageLife.tell_fishing(game)


func _near_only() -> void:
	var on := game.player.global_position.distance_to(Valley.LAKE) < SEE
	for s in schools:
		VillageLife.awake(s, on)
