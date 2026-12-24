extends "res://scripts/arena/dojo.gd"
## Dojo grande do Modo Teste: a mesma madeira e papel, com uma area de luta
## (em volta da origem), uma pista de parkour adiante (+Z) e, no fim, a piscina.

const HALF_W := 9.0
const Z0 := -9.0  # parede do fundo da luta
const Z1 := 57.0  # parede do fim, depois da piscina
const WOOD_END := 39.0  # ate aqui madeira; depois a pedra em volta da piscina
const HIGH := 10.5
## Piscina: x, z do canto e tamanho; rampa na entrada, depois a parte funda.
const POOL := Rect2(-6.5, 42.0, 13.0, 13.0)
const RAMP := 5.0  # comprimento da rampa
const RAMP_DEEP := 2.3
const DEEP := 4.5
const LEVEL := -0.12  # linha da agua
const WATER := """
shader_type spatial;
render_mode cull_disabled, shadows_disabled;
varying vec3 w;
void vertex() { w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz; }
void fragment() {
	float a = sin(w.x * 3.1 + TIME * 1.1 + sin(w.z * 1.7 + TIME * 0.7) * 1.3);
	float b = sin(w.z * 3.7 - TIME * 0.9 + sin(w.x * 2.3 - TIME * 0.6) * 1.5);
	float k = smoothstep(0.55, 1.0, (a * b) * 0.5 + 0.5);
	ALBEDO = mix(vec3(0.03, 0.16, 0.22), vec3(0.3, 0.55, 0.62), k * 0.35);
	ALPHA = 0.5 + k * 0.12;
	ROUGHNESS = 0.12;
	SPECULAR = 0.6;
}
"""
## Fundo: ladrilho gasto com lodo e a luz da superficie ondulando.
const BED := """
shader_type spatial;
render_mode cull_disabled;
varying vec3 w;
varying vec2 at;
void vertex() {
	w = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	at = abs(NORMAL.y) > 0.5 ? w.xz : (abs(NORMAL.z) > 0.5 ? w.xy : w.zy);
}
float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 45758.5); }
float n(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y);
}
void fragment() {
	vec2 g = at / 0.65;
	vec2 q = abs(fract(g) - 0.5);
	float line = smoothstep(0.46, 0.49, max(q.x, q.y));
	float moss = smoothstep(0.35, 0.8, n(at * 0.9) * 0.65 + n(at * 3.7) * 0.35);
	vec3 c = vec3(0.13, 0.27, 0.29) * (0.8 + 0.35 * h(floor(g)));
	c = mix(c, vec3(0.05, 0.1, 0.09), line * 0.8);
	c = mix(c, vec3(0.09, 0.15, 0.08), moss * 0.7);
	vec2 a = at * 1.5 + vec2(sin(at.y * 1.3 + TIME * 0.7), cos(at.x * 1.1 - TIME * 0.6)) * 0.7;
	float r = abs(sin(a.x + TIME * 0.5 + sin(a.y * 1.4))) + abs(sin(a.y - TIME * 0.4 + sin(a.x * 1.2)));
	float light = pow(clamp(1.0 - r * 0.62, 0.0, 1.0), 3.0);
	ALBEDO = c;
	ROUGHNESS = 0.75;
	EMISSION = vec3(0.35, 0.75, 0.8) * light * 0.55 * smoothstep(-0.3, -1.2, w.y);
}
"""
## Raios de luz que descem da superficie.
const SHAFT := """
shader_type spatial;
render_mode unshaded, blend_add, cull_disabled, depth_draw_never, shadows_disabled;
uniform float seed = 0.0;
void fragment() {
	float edge = smoothstep(0.0, 0.45, UV.x) * smoothstep(1.0, 0.55, UV.x);
	float fade = smoothstep(1.0, 0.1, UV.y) * smoothstep(0.0, 0.06, UV.y);
	float s = 0.6 + 0.4 * sin(TIME * 0.6 + seed) * sin(UV.x * 14.0 + TIME * 0.4 + seed * 2.0);
	ALBEDO = vec3(0.35, 0.7, 0.78) * edge * fade * s * 0.16;
}
"""
const TILE := 12.0  # piso e paredes em pedacos: o celular limita as luzes por malha


func _environment() -> void:
	super()
	var e: Environment = (get_child(get_child_count() - 1) as WorldEnvironment).environment
	e.ambient_light_energy = 1.5
	e.fog_density = 0.004


func _floor() -> void:
	var sm := ShaderMaterial.new()
	var sh := Shader.new()
	sh.code = FLOOR_SHADER
	sm.shader = sh
	var z := Z0
	while z < WOOD_END:
		var mi := MeshInstance3D.new()
		var pm := PlaneMesh.new()
		pm.size = Vector2(HALF_W * 2.0, TILE)
		mi.mesh = pm
		mi.material_override = sm
		mi.position = Vector3(0, 0, z + TILE / 2.0)
		add_child(mi)
		z += TILE
	_solid(Vector3(HALF_W * 2.0 + 2.0, 2.0, WOOD_END - Z0 + 1.0), Vector3(0, -1.0, (WOOD_END + Z0 - 1.0) / 2.0))
	_pool()
	# faixa no chao: aqui acaba a luta e comeca a pista
	_box(Vector3(HALF_W * 2.0, 0.02, 0.12), Vector3(0, 0.01, 9.0), _mat(Color(0.5, 0.08, 0.05), 0.7))


## Colisao sem desenho.
func _solid(size: Vector3, at: Vector3) -> StaticBody3D:
	var body := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	var sh := BoxShape3D.new()
	sh.size = size
	cs.shape = sh
	body.add_child(cs)
	body.position = at
	add_child(body)
	return body


func _pool() -> void:
	var stone := _mat(Color(0.3, 0.32, 0.35), 0.85)
	var tile := ShaderMaterial.new()
	tile.shader = Shader.new()
	tile.shader.code = BED
	var x0 := POOL.position.x
	var x1 := POOL.end.x
	var z0 := POOL.position.y
	var z1 := POOL.end.y
	var tall := DEEP + 0.5
	# beira de pedra em volta (o bloco desce ate o fundo: a face dele e a parede da piscina)
	var side := HALF_W + 1.0 - x1
	for d: Array in [[Vector3(HALF_W * 2.0 + 2.0, tall, z0 - WOOD_END), Vector3(0, 0, (z0 + WOOD_END) / 2.0)],
			[Vector3(HALF_W * 2.0 + 2.0, tall, Z1 + 1.0 - z1), Vector3(0, 0, (Z1 + 1.0 + z1) / 2.0)],
			[Vector3(side, tall, z1 - z0), Vector3(x1 + side / 2.0, 0, (z0 + z1) / 2.0)],
			[Vector3(side, tall, z1 - z0), Vector3(x0 - side / 2.0, 0, (z0 + z1) / 2.0)]]:
		_box(d[0], d[1] + Vector3(0, -tall / 2.0, 0), stone, true)
	_box(Vector3(POOL.size.x, 0.5, POOL.size.y), Vector3(0, -DEEP - 0.25, (z0 + z1) / 2.0), tile, true)
	# rampa: cunha macica, da borda ate RAMP_DEEP
	var pts := PackedVector3Array()
	for x: float in [x0, x1]:
		for q: Vector2 in [Vector2(z0, 0.0), Vector2(z0 + RAMP, -RAMP_DEEP), Vector2(z0 + RAMP, -DEEP), Vector2(z0, -DEEP)]:
			pts.append(Vector3(x, q.y, q.x))
	var hull := ConvexPolygonShape3D.new()
	hull.points = pts
	var body := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	cs.shape = hull
	body.add_child(cs)
	add_child(body)
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_smooth_group(-1)  # quinas vivas
	for f: Array in [[0, 4, 5, 1], [1, 5, 6, 2]]:  # o piso inclinado e o degrau para o fundo
		for i: int in [f[0], f[1], f[2], f[0], f[2], f[3]]:
			st.add_vertex(pts[i])
	st.generate_normals()
	var mi := MeshInstance3D.new()
	mi.mesh = st.commit()
	mi.material_override = tile
	add_child(mi)
	var top := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = POOL.size
	top.mesh = pm
	var sm := ShaderMaterial.new()
	var sh := Shader.new()
	sh.code = WATER
	sm.shader = sh
	top.material_override = sm
	top.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	top.position = Vector3(0, LEVEL, (z0 + z1) / 2.0)
	add_child(top)
	for i in 6:
		var ray := MeshInstance3D.new()
		var qm := QuadMesh.new()
		qm.size = Vector2(0.9 + 0.35 * (i % 3), 4.4)
		ray.mesh = qm
		var rm := ShaderMaterial.new()
		rm.shader = Shader.new()
		rm.shader.code = SHAFT
		rm.set_shader_parameter("seed", i * 1.7)
		ray.material_override = rm
		ray.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		ray.position = Vector3(-5.0 + i * 2.0, LEVEL - 2.15, z0 + 7.0 + fmod(i * 2.7, 5.0))
		ray.rotation = Vector3(0, 0.5 * sin(i * 2.0), 0.22)
		add_child(ray)
	for x: float in [-3.5, 3.5]:
		var l := OmniLight3D.new()
		l.position = Vector3(x, -1.8, z0 + 9.0)
		l.light_color = Color(0.45, 0.85, 1.0)
		l.light_energy = 1.4
		l.omni_range = 7.0
		add_child(l)


## Altura do fundo da piscina; 0 fora dela.
static func bed(x: float, z: float) -> float:
	if not POOL.has_point(Vector2(x, z)):
		return 0.0
	var into := z - POOL.position.y
	return -RAMP_DEEP * into / RAMP if into < RAMP else -DEEP


## Ponto mais perto onde um peixe pode nadar (a parte funda, longe das paredes).
static func fish_room(p: Vector3) -> Vector3:
	var r := POOL.grow(-0.7)
	return Vector3(clampf(p.x, r.position.x, r.end.x), clampf(p.y, -DEEP + 0.45, LEVEL - 0.9), clampf(p.z, POOL.position.y + RAMP + 0.8, r.end.y))


## O bagre fica rente ao fundo.
static func fish_floor(p: Vector3) -> Vector3:
	var q := fish_room(p)
	return Vector3(q.x, clampf(p.y, -DEEP + 0.3, -DEEP + 0.7), q.z)


## Linha d'agua onde nao da pe (igual ao lago do mapa); NAN no resto.
static func water_at(p: Vector3, swimming: bool) -> float:
	var need := Player.SWIM_SURFACE + (-0.03 if swimming else 0.05)
	return LEVEL if p.y < LEVEL and bed(p.x, p.z) < LEVEL - need else NAN


func _walls() -> void:
	var wood := _mat(Color(0.09, 0.055, 0.035), 0.7)
	var paper := StandardMaterial3D.new()
	paper.albedo_color = Color(0.55, 0.5, 0.42)
	paper.emission_enabled = true
	paper.emission = Color(0.6, 0.65, 0.9)
	paper.emission_energy_multiplier = 0.06
	paper.roughness = 0.95
	var mid := (Z0 + Z1) / 2.0
	var posts: Array[Transform3D] = []
	# [centro, comprimento, giro]
	for w: Array in [[Vector3(-HALF_W, 0, mid), Z1 - Z0, PI / 2.0], [Vector3(HALF_W, 0, mid), Z1 - Z0, PI / 2.0],
			[Vector3(0, 0, Z0), HALF_W * 2.0, 0.0], [Vector3(0, 0, Z1), HALF_W * 2.0, 0.0]]:
		var at: Vector3 = w[0]
		var span: float = w[1]
		var turn := Basis(Vector3.UP, w[2])
		var n := ceili(span / TILE)
		for i in n:
			var p := _box(Vector3(span / n, HIGH, 0.06), at + turn * Vector3((i + 0.5) * span / n - span / 2.0, HIGH / 2.0, 0), paper)
			p.rotation.y = w[2]
			p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		for y: float in [0.15, 3.6, 7.0, HIGH - 0.15]:
			var rail := _box(Vector3(span, 0.3 if y < 1.0 or y > 9.0 else 0.1, 0.16), at + Vector3(0, y, 0), wood)
			rail.rotation.y = w[2]
			rail.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		for i in int(span / 1.5) + 1:
			posts.append(Transform3D(turn, at + turn * Vector3(i * 1.5 - span / 2.0, HIGH / 2.0, 0)))
		# colisao grossa: ninguem atravessa num golpe rapido
		var body := StaticBody3D.new()
		var cs := CollisionShape3D.new()
		var sh := BoxShape3D.new()
		sh.size = Vector3(span + 2.0, HIGH + 4.0, 1.0)
		cs.shape = sh
		body.add_child(cs)
		var out := Vector3(signf(at.x), 0, 0) if absf(at.x) > 0.1 else Vector3(0, 0, signf(at.z - mid))
		body.transform = Transform3D(turn, at + out * 0.47 + Vector3(0, HIGH / 2.0, 0))
		add_child(body)
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	var bm := BoxMesh.new()
	bm.size = Vector3(0.09, HIGH, 0.14)
	mm.mesh = bm
	mm.instance_count = posts.size()
	for i in posts.size():
		mm.set_instance_transform(i, posts[i])
	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = mm
	mmi.material_override = wood
	mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mmi)
	for z: float in [-6.0, 0.0, 6.0, 12.0, 18.0, 24.0, 30.0, 36.0, 42.0, 48.0, 54.0]:
		var beam := _box(Vector3(HALF_W * 2.0, 0.35, 0.35), Vector3(0, HIGH - 0.2, z), wood)
		beam.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF


func _lights() -> void:
	var moon := DirectionalLight3D.new()
	moon.rotation_degrees = Vector3(-58, -35, 0)
	moon.light_color = Color(0.8, 0.84, 1.0)
	moon.light_energy = 1.3
	moon.shadow_enabled = true
	moon.directional_shadow_max_distance = 30.0
	add_child(moon)
	for p: Vector3 in [Vector3(-8, 0, -8), Vector3(8, 0, -8), Vector3(-8, 0, 8), Vector3(8, 0, 8),
			Vector3(-8, 0, 20), Vector3(8, 0, 20), Vector3(-8, 0, 32), Vector3(8, 0, 32),
			Vector3(-8, 0, 41), Vector3(8, 0, 41), Vector3(-8, 0, 56), Vector3(8, 0, 56)]:
		_lantern(p)


func _props() -> void:
	_box(Vector3(1.6, 0.9, 0.3), Vector3(0, 0.45, Z0 + 0.4), _mat(Color(0.1, 0.06, 0.04), 0.5), true)
