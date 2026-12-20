extends Node3D
## Projetil: faca (jogador), bomba (jogador, explode em area) e bola de fogo (inimigos).

const FX = preload("res://scripts/fx.gd")

var kind := "knife"
var velocity := Vector3.ZERO
var gravity := 0.0
var damage := 20.0
var radius := 0.6
var from_player := true
var life := 3.0
var homing := 0.0
var shooter: Node = null
var _visual: Node3D
var _spin := 0.0


static func spawn(k: String, pos: Vector3, vel: Vector3, dmg: float, by_player: bool, who: Node = null) -> Node3D:
	var p = load("res://scripts/projectile.gd").new()
	p.kind = k
	p.velocity = vel
	p.damage = dmg
	p.from_player = by_player
	p.shooter = who
	Game.main.add_child(p)
	p.global_position = pos
	return p


func _ready() -> void:
	match kind:
		"knife":
			_visual = load("res://assets/weapons/dagger.gltf").instantiate()
			_visual.scale = Vector3.ONE * 0.9
			add_child(_visual)
			radius = 0.7
		"bomb":
			_visual = load("res://assets/weapons/smokebomb.gltf").instantiate()
			_visual.scale = Vector3.ONE * 1.3
			add_child(_visual)
			gravity = 22.0
			radius = 0.5
			FX.fire(self, Vector3(0, 0.35, 0), 0.35, 8)
		"fireball":
			var mi := MeshInstance3D.new()
			var s := SphereMesh.new()
			s.radius = 0.32
			s.height = 0.64
			mi.mesh = s
			var m := StandardMaterial3D.new()
			m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
			m.albedo_color = Color(0.6, 0.9, 1.0)
			m.emission_enabled = true
			m.emission = Color(0.3, 0.7, 1.0)
			m.emission_energy_multiplier = 5.0
			mi.material_override = m
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			add_child(mi)
			_visual = mi
			var l := OmniLight3D.new()
			l.light_color = Color(0.4, 0.75, 1.0)
			l.light_energy = 2.0
			l.omni_range = 6.0
			add_child(l)
			var trail := FX.fire(self, Vector3.ZERO, 0.8, 14)
			var g := Gradient.new()
			g.set_color(0, Color(0.7, 0.9, 1.0, 1.0))
			g.set_color(1, Color(0.1, 0.3, 1.0, 0.0))
			trail.color_ramp = g
			trail.local_coords = false
			radius = 0.75
			homing = 1.6


func _physics_process(delta: float) -> void:
	life -= delta
	if life <= 0.0:
		_finish(false)
		return
	if homing > 0.0 and not from_player and Game.player and not Game.player.dead:
		var to: Vector3 = (Game.player.global_position + Vector3.UP * 1.2 - global_position)
		var speed := velocity.length()
		velocity = velocity.lerp(to.normalized() * speed, clampf(homing * delta, 0.0, 1.0))
		homing = max(0.0, homing - delta * 0.5)
	velocity.y -= gravity * delta
	var from := global_position
	var to_pos := from + velocity * delta
	# Colisao com o cenario.
	var q := PhysicsRayQueryParameters3D.create(from, to_pos, 1)
	var hit := get_world_3d().direct_space_state.intersect_ray(q)
	if hit:
		global_position = hit.position
		_finish(true)
		return
	global_position = to_pos
	if _visual and velocity.length() > 0.1:
		_spin += delta * 18.0
		if kind == "knife":
			look_at(global_position + velocity, Vector3.UP)
			_visual.rotation = Vector3(-PI / 2, 0, 0)
		else:
			_visual.rotation = Vector3(_spin, _spin * 0.6, 0)
	# Colisao com alvos.
	if from_player:
		for e in get_tree().get_nodes_in_group("enemies"):
			if e.dead:
				continue
			var c: Vector3 = e.global_position + Vector3.UP * e.body_height * 0.5
			if c.distance_to(global_position) < radius + e.body_radius:
				_hit_target(e)
				return
	else:
		var p = Game.player
		if p and not p.dead:
			if (p.global_position + Vector3.UP * 1.1).distance_to(global_position) < radius + 0.45:
				_hit_target(p)
				return


func _hit_target(t: Node) -> void:
	if kind == "bomb":
		_finish(true)
		return
	var poise := 15.0 if kind == "knife" else 30.0
	t.take_hit(damage, global_position - velocity.normalized(), poise, shooter, kind)
	_finish(false)


func _finish(impact: bool) -> void:
	if kind == "bomb":
		_explode()
	elif kind == "fireball":
		FX.burst(global_position, Color(0.4, 0.75, 1.0, 1.0), 24, 6.0, 0.35, 0.5, 0.0)
		FX.flash_light(global_position, Color(0.4, 0.7, 1.0), 4.0, 0.3, 6.0)
		Game.sfx("explosion", global_position, -10.0)
	elif impact:
		FX.sparks(global_position, Color(1, 0.9, 0.6, 1), 6)
	queue_free()


func _explode() -> void:
	var r := 4.5
	FX.explosion(global_position, r)
	Game.sfx("explosion", global_position, 2.0)
	if Game.camera_rig:
		Game.camera_rig.shake(0.5)
	for e in get_tree().get_nodes_in_group("enemies"):
		if e.dead:
			continue
		var d: float = e.global_position.distance_to(global_position)
		if d < r + e.body_radius:
			e.take_hit(damage * (1.0 - 0.4 * d / r), global_position, 70.0, shooter, "bomb")
	var p = Game.player
	if p and not p.dead and p.global_position.distance_to(global_position) < r * 0.6:
		p.take_hit(damage * 0.35, global_position, 20.0, null, "bomb")
