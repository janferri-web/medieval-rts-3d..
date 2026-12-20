extends StaticBody3D
## Barril/caixa quebravel: some ao ser atingido e pode soltar almas.

const FX = preload("res://scripts/fx.gd")

var souls := 0
var visual: Node3D


func _ready() -> void:
	add_to_group("breakable")
	collision_layer = 1
	collision_mask = 0


func smash() -> void:
	if not is_in_group("breakable"):
		return
	remove_from_group("breakable")
	FX.burst(global_position + Vector3.UP * 0.8, Color(0.55, 0.38, 0.22, 1.0), 22, 6.0, 0.35, 0.8, -14.0, false)
	FX.burst(global_position + Vector3.UP * 0.8, Color(0.6, 0.55, 0.5, 0.6), 10, 2.0, 1.0, 1.0, 1.0, false)
	Game.sfx("hit_heavy", global_position, -4.0)
	if souls > 0:
		Game.add_souls(souls)
		FX.soul_orbs(global_position, 3)
	queue_free()
