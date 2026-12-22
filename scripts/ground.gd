class_name Ground
extends RefCounted
## Altura do chao embaixo de um ponto (o mapa tem ladeiras; o dojo e plano).

static func y(node: Node3D, p: Vector3, fallback := 0.0) -> float:
	if not node.is_inside_tree():
		return fallback
	var q := PhysicsRayQueryParameters3D.create(p + Vector3.UP * 1.2, p + Vector3.DOWN * 8.0, 1)
	var hit := node.get_world_3d().direct_space_state.intersect_ray(q)
	return fallback if hit.is_empty() else (hit["position"] as Vector3).y
