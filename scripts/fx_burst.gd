class_name FxBurst
extends Node3D
## Efeitos curtos feitos por codigo (sem texturas):
##  spark  - clarao com raios no ponto de impacto (defesa, corte)
##  dust   - poeira que levanta do chao (queda do oni, pancada de chefe)
##  glint  - brilho de aviso antes do ataque do inimigo
##  cut    - corte em X no inimigo (Kamaitachi): dois riscos que se abrem

static var _dot: GradientTexture2D

var kind := "spark"
var color := Color(1.0, 0.8, 0.5)
var size := 1.0
var life := 0.18
var t := 0.0
var mats: Array[StandardMaterial3D] = []
var base_alpha: Array[float] = []
var light: OmniLight3D
var bars: Array[MeshInstance3D] = []


static func spawn(parent: Node, kind_name: String, pos: Vector3, col: Color, scale_k := 1.0) -> FxBurst:
	var f := FxBurst.new()
	f.kind = kind_name
	f.color = col
	f.size = scale_k
	f.position = pos
	parent.add_child(f)
	return f


func _mat() -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.albedo_color = color
	mats.append(m)
	return m


func _ready() -> void:
	top_level = true
	match kind:
		"spark":
			life = 0.16
			_mat()
			# raios em direcoes aleatorias
			for i in 7:
				var ray := MeshInstance3D.new()
				var bm := BoxMesh.new()
				bm.size = Vector3(0.015, 0.015, randf_range(0.25, 0.5)) * size
				ray.mesh = bm
				ray.material_override = mats[0]
				var d := Vector3(randf_range(-1, 1), randf_range(-0.3, 1), randf_range(-1, 1)).normalized()
				ray.basis = Basis.looking_at(d, Vector3.UP if absf(d.y) < 0.95 else Vector3.RIGHT)
				ray.position = d * bm.size.z * 0.5
				add_child(ray)
			_light(2.5, 3.0)
		"dust":
			# poeira que sobe do chao onde a pancada caiu (sem anel)
			life = 0.7
			var mesh := QuadMesh.new()
			mesh.size = Vector2.ONE * 0.8
			var m := _mat()
			m.blend_mode = BaseMaterial3D.BLEND_MODE_MIX
			m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
			m.billboard_keep_scale = true
			m.albedo_texture = _soft_dot()
			for i in 12:
				var puff := MeshInstance3D.new()
				puff.mesh = mesh
				puff.material_override = m
				puff.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
				var a := TAU * (i + randf()) / 12.0
				puff.set_meta("v", Vector3(cos(a) * randf_range(0.8, 2.4), randf_range(0.3, 1.3), sin(a) * randf_range(0.8, 2.4)) * size)
				puff.scale = Vector3.ONE * randf_range(0.5, 1.1)
				add_child(puff)
				bars.append(puff)
		"cut":
			life = 0.32
			# de frente para a camera; riscos finos e claros com brilho azulado
			var cam := get_viewport().get_camera_3d()
			if cam:
				var to := cam.global_position - position
				if to.length() > 0.01:
					basis = Basis.looking_at(-to.normalized(), Vector3.UP)
			for k in 4:
				var bar := MeshInstance3D.new()
				var q := QuadMesh.new()
				var glow := k >= 2
				q.size = Vector2(1.05, 0.16 if glow else 0.035) * size
				bar.mesh = q
				var m := _mat()
				m.no_depth_test = true
				m.render_priority = 1
				if glow:
					m.albedo_color = Color(0.55, 0.8, 1.0, 0.3)
					m.albedo_texture = _soft_line()
				bar.material_override = m
				bar.rotation.z = 0.62 if k % 2 == 0 else -0.62
				bar.position.z = 0.01 * k
				add_child(bar)
				bars.append(bar)
			_light(1.6, 2.5)
		"glint":
			life = 0.3
			for k in 2:
				var bar := MeshInstance3D.new()
				var q := QuadMesh.new()
				q.size = (Vector2(0.42, 0.018) if k == 0 else Vector2(0.018, 0.42)) * size
				bar.mesh = q
				var m := _mat()
				m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
				m.no_depth_test = true
				bar.material_override = m
				add_child(bar)


## Mancha redonda e macia (poeira).
static func _soft_dot() -> Texture2D:
	if _dot == null:
		var g := Gradient.new()
		g.set_color(0, Color(1, 1, 1, 0.55))
		g.set_color(1, Color(1, 1, 1, 0))
		var gt := GradientTexture2D.new()
		gt.gradient = g
		gt.fill = GradientTexture2D.FILL_RADIAL
		gt.fill_from = Vector2(0.5, 0.5)
		gt.fill_to = Vector2(0.5, 0.0)
		gt.width = 64
		gt.height = 64
		_dot = gt
	return _dot


## Faixa que some nas bordas (brilho dos riscos do corte).
static func _soft_line() -> Texture2D:
	var g := Gradient.new()
	g.set_color(0, Color(1, 1, 1, 0))
	g.add_point(0.5, Color(1, 1, 1, 1))
	g.set_color(g.get_point_count() - 1, Color(1, 1, 1, 0))
	var gt := GradientTexture2D.new()
	gt.gradient = g
	gt.fill_from = Vector2(0, 0)
	gt.fill_to = Vector2(0, 1)
	gt.width = 4
	gt.height = 32
	return gt


func _light(energy: float, rng: float) -> void:
	light = OmniLight3D.new()
	light.light_color = Color(color.r, color.g, color.b)
	light.light_energy = energy
	light.omni_range = rng
	add_child(light)


func _process(delta: float) -> void:
	t += delta
	var k := clampf(t / life, 0.0, 1.0)
	var a := 1.0 - k
	match kind:
		"spark":
			scale = Vector3.ONE * (0.6 + 0.8 * k)
		"dust":
			for b in bars:
				b.position = (b.get_meta("v") as Vector3) * (1.0 - pow(1.0 - k, 3.0))
		"glint":
			scale = Vector3.ONE * (0.4 + 1.2 * sin(k * PI))
		"cut":
			# os riscos "rasgam" rapido e afinam enquanto somem
			var open := minf(k * 6.0, 1.0)
			for i in bars.size():
				var delay := 0.0 if i % 2 == 0 else 0.25  # o segundo risco vem logo depois
				var o := clampf((open - delay) / (1.0 - delay), 0.0, 1.0)
				bars[i].scale = Vector3(maxf(o, 0.01), 1.0 - 0.6 * k, 1.0)
	if base_alpha.is_empty():
		for m in mats:
			base_alpha.append(m.albedo_color.a)
	for i in mats.size():
		mats[i].albedo_color.a = base_alpha[i] * a
	if light:
		light.light_energy *= 0.86
	if t >= life:
		queue_free()
