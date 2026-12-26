class_name Hunt
extends Node3D
## Os bandidos da cacada: aparecem quando o samurai chega perto do acampamento e
## somem se ele vai embora. Quem ja caiu nao volta.

const NEAR := 24.0
const FAR := 46.0

var game: Game
var band: Array[Enemy] = []


func _ready() -> void:
	name = "Acampamento"


func active() -> bool:
	return Quests.hunting and not Quests.hunt_done()


func _process(_delta: float) -> void:
	if not active():
		band.clear()  # os que cairam somem sozinhos
		return
	var h: Dictionary = Quests.HUNTS[Quests.hunt]
	var c: Vector2 = h["camp"]
	if global_position.x != c.x:
		global_position = Vector3(c.x, game.valley.ground(c.x, c.y), c.y)
	var d := game.player.global_position.distance_to(global_position)
	band = band.filter(func(e: Variant) -> bool: return is_instance_valid(e) and not e.is_dead())
	if band.is_empty():
		if d < NEAR and not game.player.is_dead() and not game.training.running():
			_come(h)
	elif d > FAR or game.player.is_swimming():
		clear()


func _come(h: Dictionary) -> void:
	var who: Array = h["band"]
	for i in range(Quests.kills, who.size()):
		var a := TAU * i / who.size() + 0.5
		var q := global_position + Vector3(sin(a), 0, cos(a)) * 2.6
		q.y = game.valley.ground(q.x, q.z) + 0.05
		var e := game.spawn_enemy(who[i], q)
		e.set_meta("cacada", true)
		e.home = q
		band.append(e)


func clear() -> void:
	for e in band:
		if is_instance_valid(e) and not e.is_dead():
			game.enemies.erase(e)
			game.targets.erase(e)
			e.queue_free()
	band.clear()


func fell(e: Enemy) -> void:
	if not Quests.hunting or not e.has_meta("cacada"):
		return
	Quests.kills += 1
	if Quests.hunt_done():
		Quests.guide = "guarda"
		game._center("Estrada livre. Volte ao guarda", 2.6)
