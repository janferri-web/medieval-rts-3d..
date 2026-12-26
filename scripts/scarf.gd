extends MeshInstance3D
## Lenco do fugitivo: preso no pescoco, mas sempre voando para tras do corpo,
## esteja ele agachado, saltando ou correndo.


func _ready() -> void:
	top_level = true
	process_priority = 10  # depois da animacao


func _process(_delta: float) -> void:
	var at := get_parent() as Node3D
	var who := at.get_parent() as Node3D
	while who and not who is Samurai:
		who = who.get_parent() as Node3D
	if who:
		global_transform = Transform3D(Basis(Vector3.UP, who.global_rotation.y), at.global_position + Vector3.UP * 0.05)
