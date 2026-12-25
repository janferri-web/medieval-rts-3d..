extends Node3D
## Campo aberto do Modo Teste, para andar a cavalo: morros suaves, uma pista de
## terra em volta, bosque na borda. Fica longe do dojo e so existe quando se vai la.

const AT := Vector3(500, 40, 0)  # bem longe do dojo, acima do chao dele
const HALF := 120.0
const CELL := 2.0
const RING := Vector2(72, 52)  # meios eixos da pista
const FORGE := Rect2(-24.5, -9.0, 11.0, 12.0)  # onde fica a forja: chao plano, sem mato
const START := Vector3(0, 0, -6)

var env: Environment
var noise := FastNoiseLite.new()
var _v: Valley


func _init() -> void:
	noise.seed = 21
	noise.frequency = 0.017
	noise.fractal_octaves = 3


## Altura do chao em coordenadas do campo.
func ground(x: float, z: float) -> float:
	var r := Vector2(x, z).length()
	var h := noise.get_noise_2d(x, z) * 5.5 * smoothstep(16.0, 55.0, r)
	var t := track(x, z)
	h = lerpf(h, noise.get_noise_2d(x, z) * 3.2, (1.0 - smoothstep(3.0, 10.0, t)) * smoothstep(16.0, 55.0, r))
	var edge := maxf(absf(x), absf(z))
	h = lerpf(h, 0.0, 1.0 - smoothstep(0.0, 8.0, _to_forge(x, z)))
	return h + pow(smoothstep(92.0, HALF, edge), 1.6) * 15.0


func _to_forge(x: float, z: float) -> float:
	var c := FORGE.get_center()
	return Vector2(maxf(absf(x - c.x) - FORGE.size.x / 2, 0.0), maxf(absf(z - c.y) - FORGE.size.y / 2, 0.0)).length()


## Distancia ate o meio da pista.
func track(x: float, z: float) -> float:
	var k := Vector2(x / RING.x, z / RING.y).length()
	return absf(k - 1.0) * lerpf(RING.x, RING.y, absf(z) / maxf(Vector2(x, z).length(), 0.01))


func at(x: float, z: float) -> Vector3:
	return global_position + Vector3(x, ground(x, z), z)


func _ready() -> void:
	position = AT
	_v = Valley.new()  # so para usar as malhas de planta do mapa
	_terrain()
	_plants()
	_fence()
	_light()
	_v.free()


func _terrain() -> void:
	var n := int(HALF * 2.0 / CELL)
	var hs := PackedFloat32Array()
	hs.resize((n + 1) * (n + 1))
	for j in n + 1:
		for i in n + 1:
			hs[j * (n + 1) + i] = ground(i * CELL - HALF, j * CELL - HALF)
	const PIECE := 30
	for cj in range(0, n, PIECE):
		for ci in range(0, n, PIECE):
			var v := PackedVector3Array()
			var nn := PackedVector3Array()
			var c := PackedColorArray()
			var ix := PackedInt32Array()
			for j in range(cj, cj + PIECE + 1):
				for i in range(ci, ci + PIECE + 1):
					var x := i * CELL - HALF
					var z := j * CELL - HALF
					v.append(Vector3(x, hs[j * (n + 1) + i], z))
					var l := hs[j * (n + 1) + maxi(i - 1, 0)]
					var r := hs[j * (n + 1) + mini(i + 1, n)]
					var u := hs[maxi(j - 1, 0) * (n + 1) + i]
					var d := hs[mini(j + 1, n) * (n + 1) + i]
					nn.append(Vector3(l - r, CELL * 2.0, u - d).normalized())
					var rough := noise.get_noise_2d(x * 6.0, z * 6.0)
					var dirt := 1.0 - smoothstep(1.6, 3.6, track(x, z) + rough * 1.6)
					dirt = maxf(dirt, 0.9 - smoothstep(0.5, 4.0, _to_forge(x, z) + rough * 2.0))
					dirt = maxf(dirt, 0.8 - smoothstep(4.0, 9.0, Vector2(x, z + 2.0).length() + rough * 4.0))
					c.append(Color(clampf(dirt, 0.0, 1.0), 0.0, clampf(noise.get_noise_2d(x * 2.3 + 90.0, z * 2.3) * 0.9 + 0.35, 0.0, 1.0)))
			for j in PIECE:
				for i in PIECE:
					var a := j * (PIECE + 1) + i
					ix.append_array([a, a + 1, a + PIECE + 1, a + 1, a + PIECE + 2, a + PIECE + 1])
			add_child(_v._surface(v, nn, c, ix))
	var body := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	var hm := HeightMapShape3D.new()
	hm.map_width = n + 1
	hm.map_depth = n + 1
	hm.map_data = hs
	cs.shape = hm
	cs.scale = Vector3(CELL, 1.0, CELL)
	body.add_child(cs)
	# muro invisivel na borda
	for i in 4:
		var w := CollisionShape3D.new()
		var b := BoxShape3D.new()
		b.size = Vector3(HALF * 2.0, 40.0, 2.0)
		w.shape = b
		w.transform = Transform3D(Basis(Vector3.UP, i * PI / 2.0), Basis(Vector3.UP, i * PI / 2.0) * Vector3(0, 15, HALF - 13.0))
		body.add_child(w)
	add_child(body)


func _plants() -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 9
	var kinds := {"capim": [], "seco": [], "abeto": [], "larico": [], "pedra": []}
	for i in 5200:
		var x := rng.randf_range(-98, 98)
		var z := rng.randf_range(-98, 98)
		if track(x, z) < 3.0 or _to_forge(x, z) < 1.5 or Vector2(x, z).length() < 7.0 or noise.get_noise_2d(x * 3.0, z * 3.0) < -0.15:
			continue
		_put(kinds["capim" if rng.randf() < 0.7 else "seco"], x, z, rng, rng.randf_range(0.8, 1.5), 0.02)
	var trunks: Array[Vector3] = []
	for i in 700:
		var x := rng.randf_range(-118, 118)
		var z := rng.randf_range(-118, 118)
		var edge := maxf(absf(x), absf(z))
		if track(x, z) < 6.0 or _to_forge(x, z) < 9.0 or Vector2(x, z).length() < 22.0 or (edge < 84.0 and rng.randf() > 0.07):
			continue
		var s := rng.randf_range(0.8, 1.45)
		_put(kinds["larico" if rng.randf() < 0.3 else "abeto"], x, z, rng, s, 0.15)
		if edge < 106.0:
			trunks.append(Vector3(x, ground(x, z), z))
	for i in 46:
		var x := rng.randf_range(-90, 90)
		var z := rng.randf_range(-90, 90)
		if track(x, z) > 5.0 and _to_forge(x, z) > 3.0 and Vector2(x, z).length() > 14.0:
			var s := rng.randf_range(0.35, 1.0)
			_put(kinds["pedra"], x, z, rng, s, s * 0.15)
			if s > 0.6:
				trunks.append(Vector3(x, ground(x, z), z))
	var meshes := {"capim": _v._tuft(2), "seco": _v._tuft(3), "abeto": _v._fir(), "larico": _v._larch(), "pedra": _v._boulder()}
	for k: String in kinds:
		# em quadros, para a camera desenhar so o que ve
		var cells := {}
		for t: Transform3D in kinds[k]:
			var key := Vector2i(floori(t.origin.x / 40.0), floori(t.origin.z / 40.0))
			if not cells.has(key):
				cells[key] = []
			cells[key].append(t)
		for key: Vector2i in cells:
			var list: Array = cells[key]
			var mm := MultiMesh.new()
			mm.transform_format = MultiMesh.TRANSFORM_3D
			mm.mesh = meshes[k]
			mm.instance_count = list.size()
			var mid := Vector3(key.x * 40.0 + 20.0, 0, key.y * 40.0 + 20.0)
			for i in list.size():
				mm.set_instance_transform(i, (list[i] as Transform3D).translated(-mid))
			var mi := MultiMeshInstance3D.new()
			mi.multimesh = mm
			mi.position = mid
			if k in ["capim", "seco"]:
				mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
				mi.visibility_range_end = 62.0
			add_child(mi)
	var solids := StaticBody3D.new()
	for p in trunks:
		var cs := CollisionShape3D.new()
		var cy := CylinderShape3D.new()
		cy.radius = 0.32
		cy.height = 4.0
		cs.shape = cy
		cs.position = p + Vector3.UP * 1.5
		solids.add_child(cs)
	add_child(solids)


func _put(list: Array, x: float, z: float, rng: RandomNumberGenerator, s: float, sink: float) -> void:
	list.append(Transform3D(Basis(Vector3.UP, rng.randf() * TAU).scaled(Vector3.ONE * s), Vector3(x, ground(x, z) - sink, z)))


## Cerca com palanque onde os cavalos esperam.
func _fence() -> void:
	var k := MeshKit.new()
	var body := StaticBody3D.new()
	for i in 8:
		var x := -8.0 + i * 2.0
		k.box(Vector3(0.14, 1.5, 0.14), Vector3(x + 1.0, ground(x + 1.0, 10.0) + 0.5, 10.0), Valley.WOOD_OLD)
		if i < 7:
			for y: float in [0.6, 1.08]:
				k.box(Vector3(2.1, 0.13, 0.07), Vector3(x + 2.0, ground(x + 2.0, 10.0) + y, 10.0), Valley.WOOD_OLD.lightened(0.05))
	var cs := CollisionShape3D.new()
	var b := BoxShape3D.new()
	b.size = Vector3(14.4, 2.4, 0.2)
	cs.shape = b
	cs.position = Vector3(0, ground(0, 10) + 0.6, 10)
	body.add_child(cs)
	add_child(body)
	var mi := MeshInstance3D.new()
	mi.mesh = k.mesh()
	add_child(mi)


## Fim de tarde nublado: da para ver bem as pelagens, sem perder o clima.
func _light() -> void:
	var sm := ShaderMaterial.new()
	sm.shader = Shader.new()
	sm.shader.code = Valley.SKY
	sm.set_shader_parameter("moon_dir", Valley.MOON.normalized())
	var sky := Sky.new()
	sky.sky_material = sm
	sky.radiance_size = Sky.RADIANCE_SIZE_128
	env = Environment.new()
	env.background_mode = Environment.BG_SKY
	env.sky = sky
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color(0.42, 0.48, 0.62)
	env.ambient_light_energy = 0.55
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	env.fog_enabled = true
	env.fog_light_color = Color(0.085, 0.105, 0.15)
	env.fog_density = 0.009
	env.fog_sky_affect = 0.0
	env.adjustment_enabled = true
	env.adjustment_contrast = 1.05
	env.adjustment_saturation = 0.92
	var sun := DirectionalLight3D.new()
	sun.basis = Basis.looking_at(Vector3(0.62, -0.7, 0.42), Vector3.UP)
	sun.light_color = Color(0.8, 0.86, 1.0)
	sun.light_energy = 0.95
	sun.shadow_enabled = true
	sun.directional_shadow_mode = DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sun.directional_shadow_max_distance = 60.0
	add_child(sun)
