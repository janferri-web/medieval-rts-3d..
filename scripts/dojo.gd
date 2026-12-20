class_name Dojo
extends Node3D
## Dojo de treino: piso de madeira, paredes de shoji, pilares, lanternas e
## luz dramatica (lua entrando pela janela + lanternas quentes).

const SIZE := 14.0
const WALL_H := 4.2

const FLOOR_SHADER := """
shader_type spatial;
render_mode specular_schlick_ggx;
uniform vec3 wood_a : source_color = vec3(0.23, 0.14, 0.08);
uniform vec3 wood_b : source_color = vec3(0.14, 0.08, 0.045);
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
	vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void fragment() {
	vec2 w = UV * 14.0;
	float plank = floor(w.x / 0.32);
	float off = hash(vec2(plank, 3.0)) * 4.0;
	float seg = floor((w.y + off) / 2.4);
	float id = hash(vec2(plank, seg));
	vec2 local = vec2(fract(w.x / 0.32), fract((w.y + off) / 2.4));
	float grain = noise(vec2(w.x * 22.0, w.y * 1.2 + id * 50.0)) * 0.6 + noise(vec2(w.x * 60.0, w.y * 4.0)) * 0.4;
	vec3 col = mix(wood_b, wood_a, grain * 0.8 + id * 0.35);
	float gap = smoothstep(0.0, 0.03, local.x) * smoothstep(1.0, 0.97, local.x) * smoothstep(0.0, 0.006, local.y) * smoothstep(1.0, 0.994, local.y);
	col *= mix(0.25, 1.0, gap);
	ALBEDO = col;
	ROUGHNESS = mix(0.38, 0.6, grain);
	SPECULAR = 0.5;
}
"""


func _ready() -> void:
	_environment()
	_floor()
	_walls()
	_lights()
	_props()


func _mat(color: Color, rough := 0.8, metal := 0.0) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = color
	m.roughness = rough
	m.metallic = metal
	return m


func _box(size: Vector3, pos: Vector3, mat: Material, collide := false) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var bm := BoxMesh.new()
	bm.size = size
	mi.mesh = bm
	mi.material_override = mat
	mi.position = pos
	add_child(mi)
	if collide:
		var body := StaticBody3D.new()
		var cs := CollisionShape3D.new()
		var sh := BoxShape3D.new()
		sh.size = size
		cs.shape = sh
		body.add_child(cs)
		mi.add_child(body)
	return mi


func _environment() -> void:
	var we := WorldEnvironment.new()
	var e := Environment.new()
	e.background_mode = Environment.BG_COLOR
	e.background_color = Color(0.015, 0.015, 0.025)
	e.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	e.ambient_light_color = Color(0.32, 0.34, 0.45)
	e.ambient_light_energy = 0.8
	e.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	e.tonemap_exposure = 1.05
	e.glow_enabled = true
	e.glow_intensity = 0.7
	e.glow_bloom = 0.08
	e.glow_hdr_threshold = 0.9
	e.fog_enabled = true
	e.fog_light_color = Color(0.09, 0.08, 0.1)
	e.fog_density = 0.012
	e.adjustment_enabled = true
	e.adjustment_contrast = 1.12
	e.adjustment_saturation = 0.9
	we.environment = e
	add_child(we)


func _floor() -> void:
	var mi := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(SIZE, SIZE)
	mi.mesh = pm
	var sm := ShaderMaterial.new()
	var sh := Shader.new()
	sh.code = FLOOR_SHADER
	sm.shader = sh
	mi.material_override = sm
	add_child(mi)
	var body := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	var ws := WorldBoundaryShape3D.new()
	cs.shape = ws
	body.add_child(cs)
	add_child(body)


func _walls() -> void:
	var dark_wood := _mat(Color(0.09, 0.055, 0.035), 0.7)
	var shoji := StandardMaterial3D.new()
	shoji.albedo_color = Color(0.55, 0.5, 0.42)
	shoji.emission_enabled = true
	shoji.emission = Color(0.6, 0.65, 0.9)
	shoji.emission_energy_multiplier = 0.05
	shoji.roughness = 0.95
	var h := SIZE / 2.0
	for side in 4:
		var rot := side * PI / 2.0
		var dir := Vector3(sin(rot), 0, cos(rot))
		var across := Vector3(dir.z, 0, -dir.x)
		var wall_center := dir * h
		# Painel de papel (shoji) + moldura de madeira
		var panel := _box(Vector3(SIZE, WALL_H - 0.6, 0.06), wall_center + Vector3(0, (WALL_H - 0.6) / 2.0 + 0.3, 0), shoji, true)
		panel.rotation.y = rot
		var base := _box(Vector3(SIZE, 0.3, 0.14), wall_center + Vector3(0, 0.15, 0), dark_wood)
		base.rotation.y = rot
		var top := _box(Vector3(SIZE, 0.3, 0.16), wall_center + Vector3(0, WALL_H - 0.15, 0), dark_wood)
		top.rotation.y = rot
		for k in 13:
			var t := -h + 0.5 + k * ((SIZE - 1.0) / 12.0)
			var post := _box(Vector3(0.07, WALL_H, 0.1), wall_center + across * t + Vector3(0, WALL_H / 2.0, 0) - dir * 0.03, dark_wood)
			post.rotation.y = rot
		for r in 3:
			var rail := _box(Vector3(SIZE, 0.05, 0.1), wall_center + Vector3(0, 1.2 + r * 0.9, 0) - dir * 0.03, dark_wood)
			rail.rotation.y = rot
	# Pilares grandes e vigas do teto
	var pillar := _mat(Color(0.12, 0.07, 0.04), 0.65)
	for x in [-h + 0.35, h - 0.35]:
		for z in [-h + 0.35, -2.0, 2.0, h - 0.35]:
			_box(Vector3(0.35, WALL_H, 0.35), Vector3(x, WALL_H / 2.0, z), pillar, true)
	for z in [-4.5, 0.0, 4.5]:
		_box(Vector3(SIZE, 0.3, 0.3), Vector3(0, WALL_H, z), pillar)
	# Teto escuro
	_box(Vector3(SIZE, 0.1, SIZE), Vector3(0, WALL_H + 0.2, 0), _mat(Color(0.04, 0.03, 0.025)))


func _lights() -> void:
	# Luar frio entrando pela parede
	var moon := DirectionalLight3D.new()
	moon.rotation_degrees = Vector3(-38, -35, 0)
	moon.light_color = Color(0.62, 0.7, 1.0)
	moon.light_energy = 1.5
	moon.shadow_enabled = true
	moon.directional_shadow_max_distance = 25.0
	add_child(moon)
	# Lanternas quentes (andon) nos cantos
	for p in [Vector3(-5.2, 0, -5.2), Vector3(5.2, 0, -5.2), Vector3(-5.2, 0, 5.2), Vector3(5.2, 0, 5.2)]:
		_lantern(p)
	# Luz principal: feixe quente vindo de cima, no centro do dojo
	var key := SpotLight3D.new()
	key.position = Vector3(0.8, 4.1, 2.2)
	key.look_at_from_position(key.position, Vector3(0, 0.9, 0))
	key.light_color = Color(1.0, 0.86, 0.7)
	key.light_energy = 4.0
	key.spot_range = 9.0
	key.spot_angle = 32.0
	key.spot_attenuation = 0.6
	key.shadow_enabled = true
	add_child(key)
	# Luz de recorte atras do personagem
	var rim := SpotLight3D.new()
	rim.position = Vector3(0, 3.6, -3.0)
	rim.rotation_degrees = Vector3(-60, 0, 0)
	rim.light_color = Color(1.0, 0.35, 0.25)
	rim.light_energy = 2.2
	rim.spot_range = 7.0
	rim.spot_angle = 35.0
	add_child(rim)


func _lantern(p: Vector3) -> void:
	var wood := _mat(Color(0.08, 0.05, 0.03), 0.7)
	_box(Vector3(0.08, 0.9, 0.08), p + Vector3(0, 0.45, 0), wood)
	var paper := StandardMaterial3D.new()
	paper.albedo_color = Color(1.0, 0.8, 0.5)
	paper.emission_enabled = true
	paper.emission = Color(1.0, 0.55, 0.22)
	paper.emission_energy_multiplier = 2.5
	_box(Vector3(0.34, 0.45, 0.34), p + Vector3(0, 1.12, 0), paper)
	_box(Vector3(0.42, 0.05, 0.42), p + Vector3(0, 1.37, 0), wood)
	var l := OmniLight3D.new()
	l.position = p + Vector3(0, 1.15, 0)
	l.light_color = Color(1.0, 0.58, 0.28)
	l.light_energy = 1.6
	l.omni_range = 6.5
	l.omni_attenuation = 1.4
	add_child(l)


func _props() -> void:
	# Boneco de treino (makiwara) para os testes de combate
	var straw := _mat(Color(0.45, 0.36, 0.2), 0.95)
	var wood := _mat(Color(0.2, 0.12, 0.07), 0.8)
	for p in [Vector3(-2.8, 0, -3.2), Vector3(2.8, 0, -3.2)]:
		var post := MeshInstance3D.new()
		var cm := CylinderMesh.new()
		cm.top_radius = 0.09
		cm.bottom_radius = 0.11
		cm.height = 1.9
		post.mesh = cm
		post.material_override = wood
		post.position = p + Vector3(0, 0.95, 0)
		add_child(post)
		var bundle := MeshInstance3D.new()
		var bm := CylinderMesh.new()
		bm.top_radius = 0.17
		bm.bottom_radius = 0.19
		bm.height = 0.9
		bundle.mesh = bm
		bundle.material_override = straw
		bundle.position = p + Vector3(0, 1.25, 0)
		add_child(bundle)
	# Suporte de espadas (katanakake) na parede do fundo
	var rack := _mat(Color(0.1, 0.06, 0.04), 0.5)
	_box(Vector3(1.6, 0.9, 0.3), Vector3(0, 0.45, -SIZE / 2.0 + 0.4), rack, true)
