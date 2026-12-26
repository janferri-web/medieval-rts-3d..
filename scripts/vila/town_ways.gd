class_name TownWays
extends ValleyNav
## Caminhos dos moradores: a mesma grade dos inimigos, mas sem barranco. Quem mora
## na vila usa a rua e a escada; ladeira forte so quando nao ha outro jeito.

const STEEP := 1.05  # sobe mais que isto por metro: nao passa
const HILL := 0.55


func _init(from: ValleyNav, floor_at: Callable) -> void:
	super()
	valley = from.valley
	var r := from.grid.region
	grid.region = r
	grid.diagonal_mode = from.grid.diagonal_mode
	grid.default_compute_heuristic = from.grid.default_compute_heuristic
	grid.default_estimate_heuristic = from.grid.default_estimate_heuristic
	grid.update()
	var tall := {}
	for z in range(r.position.y, r.end.y):
		for x in range(r.position.x, r.end.x):
			var c := Vector2i(x, z)
			if from.grid.is_point_solid(c):
				grid.set_point_solid(c)
			else:
				tall[c] = floor_at.call(Vector3(x, 0, z))
	for c: Vector2i in tall:
		var h: float = tall[c]
		var up := maxf(absf(h - tall.get(c + Vector2i.LEFT, h)), absf(h - tall.get(c + Vector2i.RIGHT, h)))
		up = maxf(up, maxf(absf(h - tall.get(c + Vector2i.UP, h)), absf(h - tall.get(c + Vector2i.DOWN, h))))
		if up > STEEP:
			grid.set_point_solid(c)
		elif up > HILL:
			grid.set_point_weight_scale(c, 3.0)
