class_name Terra
extends Node3D
## Efeitos das cobras de invocacao: o chao que arrebenta quando elas saem ou
## voltam (terra rachada, pedras e poeira) e o vento do Rolo Compressor.
## Tudo some sozinho.

const GRID := 12
const TEX := "res://assets/characters/cobras/terra.png"
const WHIRL := """
shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never, shadows_disabled;
uniform vec4 tint : source_color = vec4(0.75, 1.0, 0.7, 0.5);
uniform float time_k = 0.0;
uniform float fade = 0.0;
void fragment() {
	// riscos finos e compridos correndo em volta, cada altura no seu passo
	float a = 0.0;
	for (int i = 0; i < 4; i++) {
		float k = float(i);
		float y = 0.16 + k * 0.22 + 0.05 * sin(UV.x * 12.566 + k * 2.0 - time_k * 3.0);
		float line = exp(-pow((UV.y - y) * (22.0 - k * 3.0), 2.0));
		float run = 0.5 + 0.5 * sin(UV.x * 6.2832 * (2.0 + mod(k, 2.0)) - time_k * (9.0 + k * 2.0) + k * 1.7);
		a += line * smoothstep(0.15, 1.0, run);
	}
	ALBEDO = tint.rgb;
	ALPHA = clamp(a * tint.a * fade, 0.0, 1.0);
}
"""

const BURST := 0.30  # o chao estufa por este tempo antes de arrebentar

static var _rock: ArrayMesh

var mat: StandardMaterial3D
var t := 0.0
var hold := 1.6  # segundos aberto
var size := 6.4  # metros de lado a lado
var cloth: MeshInstance3D


static func open(parent: Node, at: Vector3, secs := 1.6, across := 6.4) -> Terra:
	var s := Terra.new()
	s.hold = secs
	s.size = across
	s.position = at
	parent.add_child(s)
	return s


func _ready() -> void:
	top_level = true
	mat = StandardMaterial3D.new()
	mat.albedo_texture = load(TEX)
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.roughness = 1.0
	mat.metallic_specular = 0.1
	mat.albedo_color.a = 0.0
	# uma toalha que cobre a ladeira, com a borda do buraco levantada
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for j in GRID + 1:
		for i in GRID + 1:
			var uv := Vector2(i, j) / GRID
			var p := Vector3((uv.x - 0.5) * size, 0, (uv.y - 0.5) * size)
			var r := (uv - Vector2(0.5, 0.5)).length() * 2.0
			p.y = clampf(Ground.y(self, position + p, position.y) - position.y, -1.4, 1.4) + 0.06 + 0.055 * size * exp(-pow((r - 0.42) / 0.17, 2.0))
			st.set_uv(uv)
			st.add_vertex(p)
	for j in GRID:
		for i in GRID:
			var k := j * (GRID + 1) + i
			for q: int in [k, k + 1, k + GRID + 1, k + 1, k + GRID + 2, k + GRID + 1]:
				st.add_index(q)
	st.generate_normals()
	cloth = MeshInstance3D.new()
	cloth.mesh = st.commit()
	cloth.material_override = mat
	cloth.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(cloth)


func _process(delta: float) -> void:
	t += delta
	var o := ease(clampf(t / BURST, 0.0, 1.0), 0.45)
	var f := 1.0 - smoothstep(hold, hold + 0.8, t)
	# treme enquanto estufa
	var shiver := sin(t * 70.0) * 0.012 * float(t < BURST + 0.2)
	cloth.scale = Vector3(lerpf(0.35, 1.0, o), lerpf(0.4, 1.0, o) * maxf(f, 0.05) + shiver, lerpf(0.35, 1.0, o))
	mat.albedo_color.a = o * f
	if t > hold + 0.85:
		queue_free()


## Torrao de terra irregular, com faces quebradas.
static func _stone() -> ArrayMesh:
	var ball := SphereMesh.new()
	ball.radius = 0.15
	ball.height = 0.24
	ball.radial_segments = 6
	ball.rings = 3
	var a := ball.get_mesh_arrays()
	var pts: PackedVector3Array = a[Mesh.ARRAY_VERTEX]
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_smooth_group(-1)
	for i: int in a[Mesh.ARRAY_INDEX]:
		var v := pts[i]
		var h: Vector3 = v.snapped(Vector3.ONE * 0.001)
		var k := absf(fposmod(sin(h.x * 311.7 + h.y * 127.1 + h.z * 269.5) * 43.7, 1.0))
		st.add_vertex(v * Vector3(1.25, 1.0, 0.85) * (0.68 + 0.6 * k))
	st.generate_normals()
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.30, 0.225, 0.155)
	m.roughness = 1.0
	st.set_material(m)
	return st.commit()


## Pedras e torroes jogados para cima.
static func rocks(parent: Node, at: Vector3, amount := 26, force := 8.0, big := 1.0) -> void:
	var p := CPUParticles3D.new()
	if _rock == null:
		_rock = _stone()
	p.mesh = _rock
	p.amount = amount
	p.one_shot = true
	p.explosiveness = 0.94
	p.lifetime = 1.5
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	p.emission_sphere_radius = 0.9 * big
	p.direction = Vector3.UP
	p.spread = 38.0
	p.initial_velocity_min = force * 0.45
	p.initial_velocity_max = force
	p.gravity = Vector3(0, -15.0, 0)
	p.angle_min = -180.0
	p.angle_max = 180.0
	p.angular_velocity_min = -400.0
	p.angular_velocity_max = 400.0
	p.particle_flag_rotate_y = true
	p.scale_amount_min = 0.35 * big
	p.scale_amount_max = 1.7 * big
	parent.add_child(p)
	p.global_position = at
	p.emitting = true
	p.finished.connect(p.queue_free)


## Nuvem de poeira grossa.
static func smoke(parent: Node, at: Vector3, col: Color, amount := 26, reach := 2.2) -> void:
	var p := CPUParticles3D.new()
	var q := QuadMesh.new()
	q.size = Vector2.ONE * 1.5
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_PER_VERTEX  # de noite a poeira tambem escurece
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	m.billboard_keep_scale = true
	m.vertex_color_use_as_albedo = true
	m.vertex_color_is_srgb = true
	m.albedo_texture = WindBlade._soft_tex()
	q.material = m
	p.mesh = q
	p.amount = amount
	p.one_shot = true
	p.explosiveness = 0.92
	p.lifetime = 1.15
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	p.emission_sphere_radius = reach * 0.35
	p.direction = Vector3.UP
	p.spread = 95.0
	p.initial_velocity_min = reach * 0.9
	p.initial_velocity_max = reach * 2.1
	p.damping_min = 2.0
	p.damping_max = 3.5
	p.gravity = Vector3(0, 0.6, 0)
	p.scale_amount_min = 0.7
	p.scale_amount_max = 1.6
	var g := Gradient.new()
	g.set_color(0, Color(col, 0.0))
	g.add_point(0.08, Color(col, 0.5))
	g.add_point(0.45, Color(col, 0.28))
	g.set_color(g.get_point_count() - 1, Color(col, 0.0))
	p.color_ramp = g
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(p)
	p.global_position = at
	p.emitting = true
	p.finished.connect(p.queue_free)


## Anel de vento em volta do corpo que gira (raio 1; quem usa aumenta).
static func whirl(parent: Node) -> MeshInstance3D:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLE_STRIP)
	for i in 49:
		var a := TAU * i / 48.0
		var d := Vector3(cos(a), 0, sin(a))
		st.set_uv(Vector2(i / 48.0, 0))
		st.add_vertex(d * 1.18 + Vector3(0, 0.05, 0))
		st.set_uv(Vector2(i / 48.0, 1))
		st.add_vertex(d * 1.42 + Vector3(0, 1.35, 0))
	var mi := MeshInstance3D.new()
	mi.mesh = st.commit()
	var m := ShaderMaterial.new()
	m.shader = Shaders.of(WHIRL)
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	mi.top_level = true
	return mi
