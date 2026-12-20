extends RefCounted
## Efeitos visuais simples e baratos para celular (CPUParticles3D + tweens).

static var _mat_cache := {}
static var _tex: GradientTexture2D


static func _soft_tex() -> GradientTexture2D:
	if _tex == null:
		var g := Gradient.new()
		g.set_color(0, Color(1, 1, 1, 1))
		g.set_color(1, Color(1, 1, 1, 0))
		g.add_point(0.35, Color(1, 1, 1, 0.75))
		_tex = GradientTexture2D.new()
		_tex.gradient = g
		_tex.fill = GradientTexture2D.FILL_RADIAL
		_tex.fill_from = Vector2(0.5, 0.5)
		_tex.fill_to = Vector2(0.5, 0.0)
		_tex.width = 64
		_tex.height = 64
	return _tex


static func particle_material(additive := true) -> StandardMaterial3D:
	var key := "add" if additive else "mix"
	if _mat_cache.has(key):
		return _mat_cache[key]
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD if additive else BaseMaterial3D.BLEND_MODE_MIX
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	m.billboard_keep_scale = true
	m.vertex_color_use_as_albedo = true
	m.albedo_texture = _soft_tex()
	m.no_depth_test = false
	m.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	_mat_cache[key] = m
	return m


static func _ramp(c1: Color, c2: Color) -> Gradient:
	var g := Gradient.new()
	g.set_color(0, c1)
	g.set_color(1, c2)
	return g


static func _root() -> Node:
	return Game.main if Game.main else Engine.get_main_loop().root


## Explosao de particulas generica (one-shot).
static func burst(pos: Vector3, color: Color, amount := 16, speed := 6.0, size := 0.18,
		life := 0.5, gravity := -9.0, additive := true, spread := 180.0, dir := Vector3.UP) -> CPUParticles3D:
	var p := CPUParticles3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(size, size)
	p.mesh = q
	p.material_override = particle_material(additive)
	p.amount = amount
	p.lifetime = life
	p.one_shot = true
	p.explosiveness = 0.95
	p.direction = dir
	p.spread = spread
	p.initial_velocity_min = speed * 0.4
	p.initial_velocity_max = speed
	p.gravity = Vector3(0, gravity, 0)
	p.damping_min = 1.0
	p.damping_max = 3.0
	p.scale_amount_min = 0.6
	p.scale_amount_max = 1.4
	p.color_ramp = _ramp(color, Color(color.r, color.g, color.b, 0.0))
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_root().add_child(p)
	p.global_position = pos
	p.emitting = true
	p.get_tree().create_timer(life + 0.3).timeout.connect(p.queue_free)
	return p


static func sparks(pos: Vector3, color := Color(1.0, 0.75, 0.3, 1.0), amount := 14) -> void:
	burst(pos, color, amount, 8.0, 0.12, 0.35, -14.0)
	flash_light(pos, color, 2.5, 0.12, 5.0)


static func bone_dust(pos: Vector3) -> void:
	burst(pos, Color(0.85, 0.82, 0.72, 0.9), 26, 4.0, 0.45, 0.9, 2.0, false)


static func hit_player(pos: Vector3) -> void:
	burst(pos, Color(1.0, 0.25, 0.15, 1.0), 18, 6.0, 0.16, 0.45, -12.0)


static func flash_light(pos: Vector3, color: Color, energy := 3.0, time := 0.2, rng := 7.0) -> void:
	var l := OmniLight3D.new()
	l.light_color = color
	l.light_energy = energy
	l.omni_range = rng
	_root().add_child(l)
	l.global_position = pos
	var tw := l.create_tween()
	tw.tween_property(l, "light_energy", 0.0, time)
	tw.tween_callback(l.queue_free)


## Anel de onda de choque expandindo no chao.
static func ring(pos: Vector3, radius: float, color := Color(1.0, 0.6, 0.25, 0.9), time := 0.45) -> void:
	var mi := MeshInstance3D.new()
	var t := TorusMesh.new()
	t.inner_radius = 0.82
	t.outer_radius = 1.0
	t.rings = 32
	t.ring_segments = 6
	mi.mesh = t
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.albedo_color = color
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_root().add_child(mi)
	mi.global_position = pos + Vector3.UP * 0.15
	mi.scale = Vector3(0.3, 0.25, 0.3)
	var tw := mi.create_tween().set_parallel(true)
	tw.tween_property(mi, "scale", Vector3(radius, 0.4, radius), time).set_ease(Tween.EASE_OUT).set_trans(Tween.TRANS_CUBIC)
	tw.tween_property(m, "albedo_color:a", 0.0, time)
	tw.chain().tween_callback(mi.queue_free)


static func explosion(pos: Vector3, radius := 4.0) -> void:
	burst(pos, Color(1.0, 0.55, 0.15, 1.0), 40, 10.0, 0.6, 0.6, 1.0)
	burst(pos, Color(0.25, 0.22, 0.2, 0.8), 24, 4.0, 1.2, 1.4, 1.5, false)
	ring(pos, radius, Color(1.0, 0.45, 0.1, 0.9), 0.4)
	flash_light(pos + Vector3.UP, Color(1.0, 0.5, 0.2), 6.0, 0.5, radius * 3.0)


## Fogo continuo (tochas, fogueira).
static func fire(parent: Node, local_pos: Vector3, scale := 1.0, amount := 18) -> CPUParticles3D:
	var p := CPUParticles3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(0.45, 0.45) * scale
	p.mesh = q
	p.material_override = particle_material(true)
	p.amount = amount
	p.lifetime = 0.7
	p.direction = Vector3.UP
	p.spread = 12.0
	p.initial_velocity_min = 0.6 * scale
	p.initial_velocity_max = 1.4 * scale
	p.gravity = Vector3(0, 1.5 * scale, 0)
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	p.emission_sphere_radius = 0.12 * scale
	p.scale_amount_min = 0.6
	p.scale_amount_max = 1.2
	var g := Gradient.new()
	g.set_color(0, Color(1.0, 0.85, 0.4, 1.0))
	g.add_point(0.4, Color(1.0, 0.4, 0.08, 0.85))
	g.set_color(g.get_point_count() - 1, Color(0.5, 0.08, 0.02, 0.0))
	p.color_ramp = g
	var c := Curve.new()
	c.add_point(Vector2(0, 0.6))
	c.add_point(Vector2(0.3, 1.0))
	c.add_point(Vector2(1, 0.1))
	p.scale_amount_curve = c
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(p)
	p.position = local_pos
	p.emitting = true
	return p


## Orbes de almas voando ate o jogador.
static func soul_orbs(from: Vector3, count := 6) -> void:
	var player = Game.player
	if player == null:
		return
	for i in count:
		var mi := MeshInstance3D.new()
		var s := SphereMesh.new()
		s.radius = 0.09
		s.height = 0.18
		s.radial_segments = 8
		s.rings = 4
		mi.mesh = s
		var m := StandardMaterial3D.new()
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		m.albedo_color = Color(0.75, 0.9, 1.0)
		m.emission_enabled = true
		m.emission = Color(0.5, 0.8, 1.0)
		m.emission_energy_multiplier = 4.0
		mi.material_override = m
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		_root().add_child(mi)
		var start := from + Vector3(randf_range(-0.6, 0.6), randf_range(0.8, 1.8), randf_range(-0.6, 0.6))
		mi.global_position = start
		var arc := Vector3(randf_range(-2, 2), randf_range(2, 4), randf_range(-2, 2))
		var tw := mi.create_tween()
		tw.tween_interval(0.08 * i)
		tw.tween_method(func(t: float):
			if not is_instance_valid(player):
				return
			var target: Vector3 = player.global_position + Vector3.UP * 1.2
			var a := start.lerp(start + arc, t)
			var b := (start + arc).lerp(target, t)
			mi.global_position = a.lerp(b, t), 0.0, 1.0, 0.8).set_ease(Tween.EASE_IN)
		tw.tween_callback(mi.queue_free)


## Particulas subindo em volta de um no (cura, nivel).
static func rise(parent: Node3D, color: Color, amount := 24) -> void:
	var p := CPUParticles3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(0.2, 0.2)
	p.mesh = q
	p.material_override = particle_material(true)
	p.amount = amount
	p.lifetime = 0.9
	p.one_shot = true
	p.explosiveness = 0.3
	p.direction = Vector3.UP
	p.spread = 15.0
	p.initial_velocity_min = 1.5
	p.initial_velocity_max = 3.0
	p.gravity = Vector3.ZERO
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_RING
	p.emission_ring_axis = Vector3.UP
	p.emission_ring_radius = 0.7
	p.emission_ring_inner_radius = 0.5
	p.emission_ring_height = 0.1
	p.color_ramp = _ramp(color, Color(color.r, color.g, color.b, 0.0))
	parent.add_child(p)
	p.position = Vector3(0, 0.2, 0)
	p.emitting = true
	p.get_tree().create_timer(1.4).timeout.connect(p.queue_free)
