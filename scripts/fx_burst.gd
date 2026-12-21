class_name FxBurst
extends Node3D
## Efeitos curtos feitos por codigo (sem texturas):
##  spark  - clarao com raios no ponto de impacto (defesa, corte)
##  ring   - anel de choque no chao (queda do oni, inimigo surgindo)
##  glint  - brilho de aviso antes do ataque do inimigo
##  cut    - corte em X no inimigo (Kamaitachi): dois riscos que se abrem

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
			var core := MeshInstance3D.new()
			var sm := SphereMesh.new()
			sm.radius = 0.09 * size
			sm.height = 0.18 * size
			core.mesh = sm
			core.material_override = _mat()
			add_child(core)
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
		"ring":
			life = 0.45
			var mi := MeshInstance3D.new()
			var tm := TorusMesh.new()
			tm.inner_radius = 0.85
			tm.outer_radius = 1.0
			tm.rings = 48
			mi.mesh = tm
			mi.scale = Vector3(1, 0.06, 1)
			mi.material_override = _mat()
			add_child(mi)
			var disc := MeshInstance3D.new()
			var cm := CylinderMesh.new()
			cm.top_radius = 1.0
			cm.bottom_radius = 1.0
			cm.height = 0.01
			disc.mesh = cm
			var dm := _mat()
			dm.albedo_color.a = color.a * 0.12
			disc.material_override = dm
			add_child(disc)
			position.y += 0.05
			_light(1.2, 3.5 * size)
			light.position.y = 0.9  # acima do chao, para nao pintar o piso todo de vermelho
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
				q.size = (Vector2(0.6, 0.05) if k == 0 else Vector2(0.05, 0.6)) * size
				bar.mesh = q
				var m := _mat()
				m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
				m.no_depth_test = true
				bar.material_override = m
				add_child(bar)
			_light(1.5, 2.0)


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
		"ring":
			var r := lerpf(0.3, 2.6, 1.0 - pow(1.0 - k, 3.0)) * size
			scale = Vector3(r, 1, r)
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
