class_name WindBlade
extends Node3D
## Kamaitachi (corte de vacuo): lamina de VENTO que sai do corte da katana.
## Diferente do corte de energia (vermelho, solido): aqui e ar - meia-lua
## branca e translucida, distorcendo o que esta atras, com linhas de vento
## tremulando, poeira levantando do chao pelo caminho e folhas girando.
## Ao acertar: corte em X, sangue, folhas e um congelamento curto.

signal hit_target(target: Node, power: float)
signal blocked(target: Node)

const SPEED := 13.0  # devagar o bastante para ver a lamina no celular
const RANGE := 9.0
const HEIGHT := 1.0  # altura do voo (peito)
const WIDTH := 0.85  # meia largura que acerta
const FADE := 0.3
const MAX_HITS := 3  # atravessa ate 3 inimigos
const CORE_COLOR := Color(0.92, 0.97, 1.0)
const AIR_COLOR := Color(0.62, 0.84, 1.0)

static var _dust_tex: Texture2D
static var _leaf_tex: Texture2D

var dir := Vector3.FORWARD
var power := 1.2
var targets: Array = []
var travelled := 0.0
var fade := -1.0
var t := 0.0
var hits := 0
var hit_done := {}
var body: Node3D  # a meia-lua (inclinada como o corte)
var mats: Array[StandardMaterial3D] = []
var base_a: Array[float] = []
var lines: Array[MeshInstance3D] = []
var line_info: Array[Vector3] = []  # (z base, fase, velocidade)
var dust: CPUParticles3D
var leaves: CPUParticles3D
var light: OmniLight3D
var floor_y := 0.0  # altura do chao embaixo da lamina


static func fire(parent: Node, origin: Vector3, direction: Vector3, strength: float, list: Array) -> WindBlade:
	var w := WindBlade.new()
	w.dir = Vector3(direction.x, 0, direction.z).normalized()
	w.power = strength
	w.targets = list
	parent.add_child(w)
	w.global_position = origin
	w.floor_y = origin.y - HEIGHT
	return w


func _ready() -> void:
	top_level = true
	basis = Basis.looking_at(-dir, Vector3.UP)  # +Z local = para onde voa
	body = Node3D.new()
	# corte da direita para a esquerda, subindo um pouco no fim; o fundo
	# levantado deixa a meia-lua de frente para a camera (que fica atras)
	body.basis = Basis(Vector3.BACK, 0.16) * Basis(Vector3.RIGHT, 0.42)
	add_child(body)
	# 1) brilho azulado largo e fraco (o "corpo" de ar)
	body.add_child(_arc(1.05, 0.45, 72.0, _mat(AIR_COLOR, 0.32)))
	# 2) fio cortante: fino e claro, na frente
	body.add_child(_arc(1.0, 0.11, 68.0, _mat(CORE_COLOR, 1.0)))
	# 3) linhas de vento tremulando atras da lamina
	for i in 6:
		var r := randf_range(0.5, 1.05)
		var span := randf_range(22.0, 48.0)
		var ln := _arc(r, 0.028, span, _mat(CORE_COLOR, randf_range(0.35, 0.6)), randf_range(-25.0, 25.0))
		ln.position = Vector3(0, randf_range(-0.14, 0.14), -randf_range(0.12, 0.6))
		body.add_child(ln)
		lines.append(ln)
		line_info.append(Vector3(ln.position.z, randf() * TAU, randf_range(18.0, 34.0)))
	light = OmniLight3D.new()
	light.light_color = AIR_COLOR
	light.light_energy = 0.9
	light.omni_range = 3.2
	add_child(light)
	dust = _dust_emitter(false, 26)
	add_child(dust)
	leaves = _leaf_emitter(false, 8)
	add_child(leaves)


# ------------------------------------------------------------------ malhas

func _mat(c: Color, a: float) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.vertex_color_use_as_albedo = true
	m.albedo_color = Color(c, a)
	mats.append(m)
	base_a.append(a)
	return m


## Meia-lua deitada no plano XZ local, barriga para a frente (+Z) e pontas
## para tras. A borda da frente e forte e o vento some para tras (degrade).
func _arc(radius: float, thick: float, span_deg: float, m: Material, center_deg := 0.0) -> MeshInstance3D:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLE_STRIP)
	var n := 28
	for i in n + 1:
		var f := float(i) / n
		var a := deg_to_rad(center_deg + lerpf(-span_deg, span_deg, f))
		var w := pow(sin(f * PI), 0.7)  # fina nas pontas, grossa no meio
		var outer := Vector3(sin(a) * radius, 0, (cos(a) - 1.0) * radius * 0.9)
		var inner := outer + Vector3(0, 0, -thick * w) - Vector3(sin(a), 0, 0) * thick * w * 0.3
		st.set_color(Color(1, 1, 1, w))
		st.set_uv(Vector2(f, 0))
		st.add_vertex(outer)
		st.set_color(Color(1, 1, 1, 0))
		st.set_uv(Vector2(f, 1))
		st.add_vertex(inner)
	var mi := MeshInstance3D.new()
	mi.mesh = st.commit()
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return mi


# ------------------------------------------------------------------ particulas

static func _soft_tex() -> Texture2D:
	if _dust_tex == null:
		var g := Gradient.new()
		g.set_color(0, Color(1, 1, 1, 1))
		g.add_point(0.4, Color(1, 1, 1, 0.45))
		g.set_color(g.get_point_count() - 1, Color(1, 1, 1, 0))
		var gt := GradientTexture2D.new()
		gt.gradient = g
		gt.fill = GradientTexture2D.FILL_RADIAL
		gt.fill_from = Vector2(0.5, 0.5)
		gt.fill_to = Vector2(1.0, 0.5)
		gt.width = 64
		gt.height = 64
		_dust_tex = gt
	return _dust_tex


## Folha desenhada por codigo: oval com ponta e nervura no meio.
static func _leaf() -> Texture2D:
	if _leaf_tex == null:
		var img := Image.create(32, 32, false, Image.FORMAT_RGBA8)
		for y in 32:
			for x in 32:
				var u := x / 31.0
				var v := (y - 15.5) / 15.5
				var hw := pow(sin(PI * u), 0.75) * (1.0 - 0.35 * u) * 0.55
				if absf(v) < hw:
					var shade := 0.82 if absf(v) < 0.07 else 1.0 - 0.25 * absf(v) / maxf(hw, 0.01)
					img.set_pixel(x, y, Color(shade, shade, shade, 1.0))
				else:
					img.set_pixel(x, y, Color(0, 0, 0, 0))
		_leaf_tex = ImageTexture.create_from_image(img)
	return _leaf_tex


static func _dust_emitter(burst: bool, amount := 34) -> CPUParticles3D:
	var p := CPUParticles3D.new()
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	p.local_coords = false
	p.amount = amount
	p.lifetime = 0.85
	p.one_shot = burst
	p.explosiveness = 0.9 if burst else 0.0
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
	p.emission_box_extents = Vector3(0.55, 0.02, 0.25) if not burst else Vector3(0.35, 0.02, 0.35)
	p.direction = Vector3.UP
	p.spread = 55.0 if not burst else 80.0
	p.initial_velocity_min = 0.4
	p.initial_velocity_max = 1.4 if not burst else 2.2
	p.gravity = Vector3(0, -0.6, 0)
	p.damping_min = 1.2
	p.damping_max = 2.4
	p.scale_amount_min = 0.6
	p.scale_amount_max = 1.5
	var sc := Curve.new()
	sc.add_point(Vector2(0, 0.35))
	sc.add_point(Vector2(0.3, 1.0))
	sc.add_point(Vector2(1, 1.35))
	p.scale_amount_curve = sc
	var g := Gradient.new()
	g.set_color(0, Color(0.6, 0.53, 0.45, 0.0))
	g.add_point(0.15, Color(0.6, 0.53, 0.45, 0.26))
	g.set_color(g.get_point_count() - 1, Color(0.6, 0.53, 0.45, 0.0))
	p.color_ramp = g
	var q := QuadMesh.new()
	q.size = Vector2(0.38, 0.38)
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	m.vertex_color_use_as_albedo = true
	m.albedo_texture = _soft_tex()
	q.material = m
	p.mesh = q
	return p


static func _leaf_emitter(burst: bool, amount: int) -> CPUParticles3D:
	var p := CPUParticles3D.new()
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	p.local_coords = false
	p.amount = amount
	p.lifetime = 1.2
	p.one_shot = burst
	p.explosiveness = 0.95 if burst else 0.0
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	p.emission_sphere_radius = 0.5 if not burst else 0.2
	p.direction = Vector3.UP
	p.spread = 180.0
	p.initial_velocity_min = 0.8
	p.initial_velocity_max = 2.6
	p.gravity = Vector3(0, -1.6, 0)
	p.damping_min = 1.0
	p.damping_max = 2.0
	p.angle_min = 0.0
	p.angle_max = 360.0
	p.angular_velocity_min = -540.0
	p.angular_velocity_max = 540.0
	p.scale_amount_min = 0.7
	p.scale_amount_max = 1.3
	var g := Gradient.new()
	g.set_color(0, Color(0.3, 0.46, 0.1))
	g.add_point(0.5, Color(0.8, 0.5, 0.1))
	g.set_color(g.get_point_count() - 1, Color(0.5, 0.2, 0.06))
	p.color_initial_ramp = g
	var q := QuadMesh.new()
	q.size = Vector2(0.075, 0.075)
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
	m.alpha_scissor_threshold = 0.5
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	m.vertex_color_use_as_albedo = true
	m.albedo_texture = _leaf()
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	q.material = m
	p.mesh = q
	return p


## Rajada no chao (na saida do golpe e quando a lamina se desfaz).
static func dust_puff(parent: Node, pos: Vector3, leaf_count := 5) -> void:
	var holder := Node3D.new()
	parent.add_child(holder)
	holder.global_position = Vector3(pos.x, Ground.y(holder, pos) + 0.05, pos.z)
	var d := _dust_emitter(true, 18)
	holder.add_child(d)
	d.emitting = true
	if leaf_count > 0:
		var l := _leaf_emitter(true, leaf_count)
		l.position.y = 0.6
		holder.add_child(l)
		l.emitting = true
	holder.get_tree().create_timer(1.6).timeout.connect(holder.queue_free)


# ------------------------------------------------------------------ voo

func _physics_process(delta: float) -> void:
	t += delta
	if fade >= 0.0:
		_fade_step(delta)
		return
	var step := dir * SPEED * delta
	# parede: a lamina se desfaz em poeira contra ela
	var from := global_position
	var q := PhysicsRayQueryParameters3D.create(from, from + step + dir * 0.35, 1)
	var hit := get_world_3d().direct_space_state.intersect_ray(q)
	if not hit.is_empty():
		var hp: Vector3 = hit["position"]
		global_position = hp - dir * 0.35
		WindBlade.dust_puff(get_parent(), hp - dir * 0.2, 4)
		FxBurst.spawn(get_parent(), "spark", hp - dir * 0.05, Color(0.8, 0.88, 1.0), 0.6)
		dissipate()
		return
	global_position = from + step
	# acompanha a ladeira
	floor_y = Ground.y(self, global_position, floor_y)
	global_position.y = lerpf(global_position.y, floor_y + HEIGHT, 0.5)
	travelled += step.length()
	_check(from, global_position)
	if travelled > RANGE and fade < 0.0:
		dissipate()
	_animate()


func _animate() -> void:
	# linhas de vento tremulam e deslizam para tras, sem parar
	for i in lines.size():
		var info := line_info[i]
		var ln := lines[i]
		ln.position.z = info.x - 0.12 * (0.5 + 0.5 * sin(t * info.z + info.y))
		var m := ln.material_override as StandardMaterial3D
		m.albedo_color.a = base_a[i + 2] * (0.55 + 0.45 * sin(t * info.z * 1.3 + info.y))
	# a lamina "respira" (vento nao e solido)
	var pulse := 1.0 + 0.05 * sin(t * 40.0)
	body.scale = Vector3(pulse, 1.0, 1.0 + 0.08 * sin(t * 33.0))
	# poeira sempre no chao, embaixo da lamina
	dust.global_position = Vector3(global_position.x, floor_y + 0.05, global_position.z)


func dissipate() -> void:
	if fade >= 0.0:
		return
	fade = 0.0
	dust.emitting = false
	leaves.emitting = false


func _fade_step(delta: float) -> void:
	fade += delta
	var k := clampf(1.0 - fade / FADE, 0.0, 1.0)
	# abre e se espalha como uma rajada que perde a forca
	body.scale = Vector3(1.0 + fade * 2.2, 1.0, 1.0 + fade * 1.2)
	global_position += dir * SPEED * 0.25 * delta * k
	for i in mats.size():
		mats[i].albedo_color.a = base_a[i] * k
	light.light_energy = 0.9 * k
	body.visible = k > 0.0
	# espera a poeira e as folhas assentarem antes de sumir
	if fade > FADE + 1.2:
		queue_free()


func _check(a: Vector3, b: Vector3) -> void:
	for tg in targets:
		if hits >= MAX_HITS:
			return
		if hit_done.has(tg) or not is_instance_valid(tg):
			continue
		var p: Vector3 = (tg as Node3D).global_position
		var flat_p := Vector3(p.x, 0, p.z)
		var q := Geometry3D.get_closest_point_to_segment(flat_p, Vector3(a.x, 0, a.z), Vector3(b.x, 0, b.z))
		if q.distance_to(flat_p) > WIDTH:
			continue
		# precisa estar "de pe" na altura da lamina (caido no chao, passa por cima)
		if not tg.contains(Vector3(p.x, floor_y + HEIGHT + 0.1, p.z), 0.4):
			continue
		hit_done[tg] = true
		_impact(tg)


func _impact(tg: Node) -> void:
	var tp: Vector3 = (tg as Node3D).global_position
	var p := Vector3(tp.x, floor_y + HEIGHT + 0.15, tp.z) - dir * 0.28
	var parent := get_parent()
	if not tg.hit(dir, power):
		# defendeu: a lamina se quebra em faiscas e vento
		FxBurst.spawn(parent, "spark", p, Color(0.85, 0.92, 1.0), 1.1)
		WindBlade.dust_puff(parent, p, 6)
		blocked.emit(tg)
		dissipate()
		return
	hits += 1
	FxBurst.spawn(parent, "cut", p, CORE_COLOR, 1.0)
	Thrown.blood(parent, p, dir, 7, 0.35)
	Thrown.damage_number(parent, tg, power)
	var burst := _leaf_emitter(true, 6)
	parent.add_child(burst)
	burst.global_position = p
	burst.emitting = true
	burst.get_tree().create_timer(1.4).timeout.connect(burst.queue_free)
	hit_target.emit(tg, power)
