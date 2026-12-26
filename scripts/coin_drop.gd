class_name CoinDrop
extends Node3D
## Moedas que saltam do inimigo, quicam e depois voam para o samurai.

signal taken(amount: int)

const RADIUS := 0.045
static var _mesh: ArrayMesh

var amount := 0
var player: Player
var list: Array = []  # [no, velocidade, giro, atraso, pegou]
var floor_y := 0.0
var t := 0.0
var got := 0


static func spawn(parent: Node, at: Vector3, value: int, who: Player) -> CoinDrop:
	var c := CoinDrop.new()
	c.amount = value
	c.player = who
	parent.add_child(c)
	c.global_position = at
	return c


## Moeda gasta, com borda alta: um disco torneado.
static func coin() -> ArrayMesh:
	if _mesh == null:
		var k := MountedArms.Forge.new()
		var gold := Color(0.95, 0.62, 0.2)
		k.tube("aco", [Vector3(0, -0.005, 0), Vector3(0, -0.0049, 0), Vector3(0, 0.0, 0), Vector3(0, 0.0049, 0), Vector3(0, 0.005, 0), Vector3(0, 0.003, 0), Vector3(0, 0.0031, 0)],
			[0.0, RADIUS * 0.94, RADIUS, RADIUS * 0.94, RADIUS * 0.8, RADIUS * 0.76, 0.0], [gold], 14)
		_mesh = k.done().mesh
		var m := StandardMaterial3D.new()
		m.vertex_color_use_as_albedo = true
		m.metallic = 0.6
		m.roughness = 0.3
		m.emission_enabled = true
		m.emission = Color(0.5, 0.24, 0.03)  # aparece no escuro
		m.cull_mode = BaseMaterial3D.CULL_DISABLED
		_mesh.surface_set_material(0, m)
	return _mesh


func _ready() -> void:
	var n := clampi(ceili(amount / 5.0), 2, 9)
	await get_tree().physics_frame
	if not is_inside_tree():
		return
	var q := PhysicsRayQueryParameters3D.create(global_position + Vector3.UP * 0.5, global_position - Vector3.UP * 6.0, 1)
	var hit := get_world_3d().direct_space_state.intersect_ray(q)
	floor_y = (hit["position"] as Vector3).y if hit else global_position.y - 0.9
	for i in n:
		var mi := MeshInstance3D.new()
		mi.mesh = coin()
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(mi)
		var a := TAU * i / n + randf()
		list.append([mi, Vector3(sin(a) * randf_range(0.7, 1.6), randf_range(2.6, 4.0), cos(a) * randf_range(0.7, 1.6)), Vector3(randf_range(-14, 14), randf_range(-6, 6), 0), 0.8 + i * 0.06, false])


func _physics_process(delta: float) -> void:
	if list.is_empty():
		return
	t += delta
	var chest := player.global_position + Vector3.UP * (2.0 if player.state == Player.State.RIDE else 1.0)
	var near := chest.distance_to(global_position) < (12.0 if t < 3.0 else 5.0) and not player.is_dead()
	for c: Array in list:
		if c[4]:
			continue
		var n: MeshInstance3D = c[0]
		if t > c[3] and near:
			var to := chest - n.global_position
			c[1] = (c[1] as Vector3).lerp(to.normalized() * (7.0 + t * 5.0), 1.0 - exp(-delta * 12.0))
			n.global_position += c[1] * delta
			n.rotate_y(delta * 16.0)
			if to.length() < 0.4 or to.length() < (c[1] as Vector3).length() * delta * 1.5:
				c[4] = true
				n.visible = false
				got += 1
				var part := amount / list.size() + (1 if got <= amount % list.size() else 0)
				Purse.coins += part
				taken.emit(part)
			continue
		c[1].y -= 11.0 * delta
		n.global_position += c[1] * delta
		if n.global_position.y < floor_y + 0.02 and c[1].y < 0.0:
			n.global_position.y = floor_y + 0.02
			c[1] = Vector3(c[1].x * 0.5, -c[1].y * 0.42, c[1].z * 0.5)
			c[2] *= 0.5
			if c[1].y < 0.5:
				c[1] = Vector3.ZERO
				c[2] = Vector3.ZERO
				n.rotation = Vector3(0, n.rotation.y, 0)
		n.rotation += c[2] * delta
	if got == list.size() or t > 60.0:
		queue_free()
