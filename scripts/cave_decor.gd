class_name CaveDecor
extends RefCounted
## Decoracao da Caverna de Ametista, um ambiente por vez (C1 a C13).
## C1, o tunel de entrada: fenda natural que os mineradores alargaram. A pedra
## comeca cinza e seca na boca e vira ardosia molhada depois da primeira curva.
## Tudo encosta na rocha de verdade: a altura e a parede sao medidas na malha.

const DIR := "res://assets/cave/"
## Caminho dos pes em C1, da boca para a gruta solar (x, z).
const C1_PATH := [Vector2(0, 118), Vector2(6, 108), Vector2(-4, 98), Vector2(3, 88), Vector2(1, 77)]
## Os dois riscos paralelos no piso, ate sumirem no cascalho.
const SCRATCH := [Vector2(-3.2, 96.9), Vector2(-0.9, 93.4), Vector2(0.9, 90.9), Vector2(1.9, 89.5)]
const GRAVEL := Vector2(1.7, 89.7)  # onde os riscos somem
const LANTERN_FROM := Vector2(-1.0, 101.0)  # olhando em frente na primeira curva
const PROPS := [["c1_escora_a", Vector2(4.1, 111.2)], ["c1_escora_b", Vector2(5.5, 108.9)]]  # parede da direita
const WEDGE := Vector2(4.0, 106.0)  # parede da esquerda

## Pedra de C1. wet cresce para dentro; perto da gruta solar ela volta a cor
## antiga para nao abrir emenda com o ambiente C2, ainda sem decoracao.
const ROCK := """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx;
uniform sampler2DArray tex_color : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
uniform sampler2DArray tex_normal : hint_normal, repeat_enable, filter_linear_mipmap_anisotropic;
uniform vec2 scratch[4];
uniform float lift = 1.0;  // pedra solta: um tom acima do chao
varying vec3 wpos;
varying vec3 wnrm;
void vertex() {
	COLOR.rgb = pow(COLOR.rgb, vec3(2.2));
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
	wnrm = MODEL_NORMAL_MATRIX * NORMAL;
}
float lum(vec3 c) { return dot(c, vec3(0.3, 0.59, 0.11)); }
void fragment() {
	vec3 flat_n = normalize(cross(dFdx(VERTEX), dFdy(VERTEX)));
	flat_n *= sign(dot(flat_n, VIEW));
	vec3 p = wpos;
	float old = 1.0 - smoothstep(79.0, 89.0, p.z);
	vec3 n = normalize((INV_VIEW_MATRIX * vec4(normalize(mix(NORMAL, flat_n, mix(0.45, 0.7, old))), 0.0)).xyz);
	vec3 w = pow(abs(n), vec3(5.0));
	w /= w.x + w.y + w.z;
	// pedra: a mesma foto em duas escalas, projetada pelos tres lados
	vec3 big = w.x * texture(tex_color, vec3(p.z * 0.21, -p.y * 0.21, 9.0)).rgb + w.y * texture(tex_color, vec3(p.xz * 0.21, 9.0)).rgb + w.z * texture(tex_color, vec3(p.x * 0.21, -p.y * 0.21, 9.0)).rgb;
	vec3 fine = w.x * texture(tex_color, vec3(p.z * 0.83, -p.y * 0.83, 9.0)).rgb + w.y * texture(tex_color, vec3(p.xz * 0.83, 9.0)).rgb + w.z * texture(tex_color, vec3(p.x * 0.83, -p.y * 0.83, 9.0)).rgb;
	vec3 tx = texture(tex_normal, vec3(p.z * 0.21, -p.y * 0.21, 9.0)).rgb;
	vec3 ty = texture(tex_normal, vec3(p.xz * 0.21, 9.0)).rgb;
	vec3 tz = texture(tex_normal, vec3(p.x * 0.21, -p.y * 0.21, 9.0)).rgb;
	vec3 relief = w.x * vec3(0.0, tx.g - 0.5, tx.r - 0.5) + w.y * vec3(ty.r - 0.5, 0.0, 0.5 - ty.g) + w.z * vec3(tz.r - 0.5, tz.g - 0.5, 0.0);
	float t = mix(lum(big), lum(fine), 0.4) / 0.221;
	t = clamp(mix(1.0, t, 1.25), 0.25, 1.9);
	float blot = texture(tex_color, vec3((p.xz + vec2(p.y * 0.73, p.y * 1.19)) * 0.047, 0.0)).a;
	float streak = (w.x * texture(tex_color, vec3(p.z * 0.36, p.y * 0.045, 3.0)).a + w.z * texture(tex_color, vec3(p.x * 0.36, p.y * 0.045, 3.0)).a) / max(w.x + w.z, 0.001);
	float ground_k = smoothstep(0.74, 0.9, n.y);
	float wet = smoothstep(104.0, 92.0, p.z + (blot - 0.5) * 13.0);
	float drip = clamp(smoothstep(0.52, 0.7, streak) * (1.0 - ground_k) * smoothstep(109.0, 99.0, p.z) + wet, 0.0, 1.0);
	vec3 rock = mix(vec3(0.160, 0.142, 0.120), vec3(0.070, 0.090, 0.114), wet) * t;
	rock *= mix(1.0, 0.55, clamp(drip - wet, 0.0, 1.0));  // escorridos antes da ardosia
	// piso: a terra socada dos mineradores, com po claro na parte seca
	float dirt = lum(texture(tex_color, vec3(p.xz * 0.37, 1.0)).rgb) / 0.172;
	float grit = lum(texture(tex_color, vec3(p.xz * 0.6, 3.0)).rgb) / 0.176;
	vec3 soil = mix(vec3(0.180, 0.150, 0.110), vec3(0.072, 0.080, 0.088), wet) * mix(dirt, grit, smoothstep(0.45, 0.7, blot) * 0.6);
	vec3 c = mix(rock, soil, ground_k);
	// dois riscos paralelos, de algo pesado arrastado
	float far = 99.0;
	float along = 0.0;
	float walked = 0.0;
	for (int i = 0; i < 3; i++) {
		vec2 a = scratch[i];
		vec2 d = scratch[i + 1] - a;
		float len = length(d);
		float h = clamp(dot(p.xz - a, d) / (len * len), 0.0, 1.0);
		vec2 off = p.xz - a - d * h;
		float dist = length(off);
		if (dist < far) {
			far = dist;
			along = walked + h * len;
		}
		walked += len;
	}
	float shake = (lum(fine) - 0.22) * 0.09 + sin(along * 4.3) * 0.012;
	float line = abs(far - 0.34 + shake);
	float on = ground_k * smoothstep(0.0, 1.2, along) * (1.0 - smoothstep(walked - 0.9, walked - 0.1, along));
	float gaps = smoothstep(0.1, 0.19, lum(fine));
	float groove = (1.0 - smoothstep(0.012, 0.038, line)) * on * gaps;
	float lip = (1.0 - smoothstep(0.008, 0.028, abs(far - 0.39 + shake))) * on * gaps;
	c = mix(c, c * 0.34, groove);
	c = mix(c, c * 1.4 + 0.012, lip);
	c *= mix(1.0, 0.72, smoothstep(0.3, -0.6, n.y));  // teto
	ALBEDO = mix(c * lift, COLOR.rgb, old);
	vec3 bumped = normalize(n + relief * mix(1.9, 0.3, ground_k) * (1.0 - old));
	NORMAL = normalize((VIEW_MATRIX * vec4(bumped, 0.0)).xyz);
	float shine = drip * (1.0 - old);
	ROUGHNESS = mix(mix(0.96, mix(0.46, 0.76, ground_k) + 0.2 * (1.0 - blot), shine), 1.0, old);
	SPECULAR = mix(0.08, mix(0.34, 0.18, ground_k), shine) * (1.0 - old);
	RADIANCE = vec4(0.012, 0.015, 0.018, 1.0);  // debaixo da pedra nao ha ceu
}
"""

var v: Caverna
var tris := PackedVector3Array()  # malha da rocha do ambiente
var cells := {}  # quadrado de 2 m -> triangulos


func _init(cave: Caverna) -> void:
	v = cave
	_c1()


## Guarda os triangulos de um pedaco de rocha para medir chao e parede.
func _survey(rock: MeshInstance3D) -> void:
	tris = rock.mesh.get_faces()
	cells.clear()
	for i in range(0, tris.size(), 3):
		var lo := tris[i].min(tris[i + 1]).min(tris[i + 2])
		var hi := tris[i].max(tris[i + 1]).max(tris[i + 2])
		for x in range(floori(lo.x / 2.0), floori(hi.x / 2.0) + 1):
			for z in range(floori(lo.z / 2.0), floori(hi.z / 2.0) + 1):
				var key := Vector2i(x, z)
				if not cells.has(key):
					cells[key] = PackedInt32Array()
				cells[key].append(i)


## Primeiro ponto da rocha na direcao pedida (ou o fim do alcance).
func hit(from: Vector3, dir: Vector3, reach := 9.0) -> Vector3:
	var best := reach
	var seen := {}
	var steps := ceili(Vector2(dir.x, dir.z).length() * reach)
	for k in steps + 1:
		var q := from + dir * reach * (float(k) / maxi(steps, 1))
		var key := Vector2i(floori(q.x / 2.0), floori(q.z / 2.0))
		if seen.has(key):
			continue
		seen[key] = true
		for i: int in cells.get(key, PackedInt32Array()):
			var at: Variant = Geometry3D.ray_intersects_triangle(from, dir, tris[i], tris[i + 1], tris[i + 2])
			if at != null:
				best = minf(best, from.distance_to(at))
	return from + dir * best


func floor_at(x: float, z: float) -> float:
	var y := v.ground(x, z) + 1.6
	return hit(Vector3(x, y, z), Vector3.DOWN, 4.0).y


## Lado do caminho em que o ponto esta: direcao horizontal para a parede.
func _side(p: Vector2, right: bool) -> Vector3:
	var best := 1e9
	var d := Vector2.DOWN
	for i in C1_PATH.size() - 1:
		var near := Geometry2D.get_closest_point_to_segment(p, C1_PATH[i], C1_PATH[i + 1])
		if p.distance_to(near) < best:
			best = p.distance_to(near)
			d = (C1_PATH[i + 1] - C1_PATH[i]).normalized()
	var r := Vector3(-d.y, 0.0, d.x)
	return r if right else -r


## Pe da parede: onde ela esta a "h" metros do chao, saindo do caminho.
func wall(p: Vector2, out: Vector3, h: float) -> Vector3:
	return hit(Vector3(p.x, floor_at(p.x, p.y) + h, p.y), out)


func _put(name: String, at: Transform3D, bit: int) -> Node3D:
	var o := (load(DIR + name + ".glb") as PackedScene).instantiate() as Node3D
	o.name = name
	o.transform = at
	v.add_child(o)
	v.pieces.append([o, bit])
	for m: GeometryInstance3D in K1Decor._meshes(o):
		m.material_override = K1Decor._dress((m as MeshInstance3D).mesh.surface_get_material(0))
	return o


func _light(at: Vector3, color: Color, energy: float, reach: float, bit: int) -> void:
	var o := OmniLight3D.new()
	o.position = at
	o.light_color = color
	o.light_energy = energy
	o.omni_range = reach
	o.omni_attenuation = 0.9
	o.shadow_enabled = false
	v.add_child(o)
	v.pieces.append([o, bit])


# ------------------------------------------------------------------ C1

func _c1() -> void:
	var rock := v.pieces[0][0] as MeshInstance3D
	_survey(rock)
	var sh := Shader.new()
	sh.code = ROCK
	var m := ShaderMaterial.new()
	m.shader = sh
	m.set_shader_parameter("tex_color", load(MapMaterials.DIR + "map_color.webp"))
	m.set_shader_parameter("tex_normal", load(MapMaterials.DIR + "map_normal.webp"))
	m.set_shader_parameter("scratch", PackedVector2Array(SCRATCH))
	rock.material_override = m
	var loose := m.duplicate() as ShaderMaterial
	loose.set_shader_parameter("lift", 1.6)
	(v.pieces[1][0] as MeshInstance3D).material_override = m  # a emenda com a gruta solar some
	# duas escoras tortas, do chao ate encostar na parede
	for e: Array in PROPS:
		var p: Vector2 = e[1]
		var out := _side(p, true)
		var foot := wall(p, out, 0.35) - out * 0.8
		foot.y = floor_at(foot.x, foot.z) - 0.02
		var head := wall(p, out, 3.5) - out * 0.03
		var up := (head - foot).normalized()
		var x := (out - up * out.dot(up)).normalized()  # a mao-francesa vai para a parede
		var size := clampf(foot.distance_to(head) / 3.3, 0.85, 1.2)
		_put(e[0], Transform3D(Basis(x, up * size, x.cross(up)), foot), 1)
		v._solid_round(foot + out * 0.15, 0.24, 2.6)
	# cunha largada ao pe da outra parede
	var out := _side(WEDGE, false)
	var at := wall(WEDGE, out, 0.3) - out * 0.42
	at.y = floor_at(at.x, at.z) + 0.005
	var lay := Basis(Vector3.UP, atan2(out.x, out.z) + 0.55) * Basis(Vector3.RIGHT, 0.08)
	_put("c1_cunha", Transform3D(lay.scaled_local(Vector3.ONE * 1.45), at), 1)
	_lantern()
	_stones(at, loose)
	# claridade da abertura
	_light(Vector3(0.2, 17.0, 119.6), Color(0.80, 0.88, 1.0), 1.35, 19.0, 1)


func _lantern() -> void:
	var dir := Vector3(-0.7, 0.0, -0.714).normalized()
	var spot := wall(LANTERN_FROM, dir, 1.95)
	var at := spot - dir * 0.02
	var turn := Basis(Vector3.UP, atan2(-dir.x, -dir.z))  # +Z sai da parede
	var o := _put("c1_lanterna", Transform3D(turn, at), 1)
	var glass := MeshInstance3D.new()
	var c := CylinderMesh.new()
	c.top_radius = 0.104
	c.bottom_radius = 0.104
	c.height = 0.228
	c.radial_segments = 4
	c.rings = 1
	c.cap_top = false
	c.cap_bottom = false
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.albedo_color = Color(1.0, 0.64, 0.24)
	c.material = mat
	glass.mesh = c
	glass.position = Vector3(0, -0.019, 0.235)
	glass.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	o.add_child(glass)
	_light(at + turn * Vector3(0, -0.02, 0.45), Color(1.0, 0.62, 0.28), 1.15, 7.5, 1)


## Pedra solta: cascalho onde os riscos somem, lascas na cunha e entulho no pe
## das paredes (menos nos primeiros metros). Tudo em um desenho so.
func _stones(wedge_at: Vector3, stone: ShaderMaterial) -> void:
	var rng := RandomNumberGenerator.new()
	rng.seed = 1201
	var list: Array = []  # [posicao, raio]
	var along := (SCRATCH[3] - SCRATCH[1]).normalized() as Vector2
	for i in 340:
		var u := rng.randfn(0.0, 0.5)
		var w := rng.randfn(0.0, 0.27)
		var p := GRAVEL + along * u + Vector2(-along.y, along.x) * w
		var r := rng.randf_range(0.03, 0.07) * (1.0 if i % 9 else 1.7) * clampf(1.3 - absf(u) * 0.45, 0.45, 1.0)
		list.append([Vector3(p.x, floor_at(p.x, p.y) + r * 0.22, p.y), r])
	for i in 9:
		var p := Vector2(wedge_at.x, wedge_at.z) + Vector2.from_angle(rng.randf() * TAU) * rng.randf_range(0.38, 0.75)
		var r := rng.randf_range(0.02, 0.05)
		list.append([Vector3(p.x, floor_at(p.x, p.y) + r * 0.25, p.y), r])
	for i in C1_PATH.size() - 1:
		var a: Vector2 = C1_PATH[i]
		var b: Vector2 = C1_PATH[i + 1]
		var n := int(a.distance_to(b) / 0.85)
		for k in n:
			var p := a.lerp(b, (k + rng.randf()) / n)
			for right: bool in [false, true]:
				if p.y > 112.0 or p.y < 80.0 or rng.randf() < 0.35:
					continue
				var out := _side(p, right)
				var foot := wall(p, out, 0.25) - out * rng.randf_range(0.05, 0.35)
				var r := rng.randf_range(0.06, 0.17)
				list.append([Vector3(foot.x, floor_at(foot.x, foot.z) + r * 0.2, foot.z), r])
				for j in 3:
					var q := foot - out * rng.randf_range(0.1, 0.5) + out.cross(Vector3.UP) * rng.randf_range(-0.45, 0.45)
					var s := rng.randf_range(0.025, 0.06)
					list.append([Vector3(q.x, floor_at(q.x, q.z) + s * 0.25, q.z), s])
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = _pebble()
	mm.instance_count = list.size()
	for i in list.size():
		var p: Vector3 = list[i][0]
		var r: float = list[i][1]
		var turn := Basis.from_euler(Vector3(rng.randf_range(-0.4, 0.4), rng.randf() * TAU, rng.randf_range(-0.4, 0.4)))
		mm.set_instance_transform(i, Transform3D(turn.scaled_local(Vector3(r, r * rng.randf_range(0.45, 0.75), r * rng.randf_range(0.7, 1.15))), p))
	var mi := MultiMeshInstance3D.new()
	mi.name = "c1_pedras"
	mi.multimesh = mm
	mi.material_override = stone  # a mesma pedra das paredes e do piso
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.visibility_range_end = 45.0
	v.add_child(mi)
	v.pieces.append([mi, 1])


## Pedrinha de 20 faces e raio 1, com as quinas amaciadas.
func _pebble() -> ArrayMesh:
	var f := (1.0 + sqrt(5.0)) / 2.0
	var pts: Array[Vector3] = []
	for q: Array in [[-1, f, 0], [1, f, 0], [-1, -f, 0], [1, -f, 0], [0, -1, f], [0, 1, f], [0, -1, -f], [0, 1, -f], [f, 0, -1], [f, 0, 1], [-f, 0, -1], [-f, 0, 1]]:
		var k := 1.0 + 0.28 * sin(pts.size() * 2.4)
		pts.append(Vector3(q[0], q[1], q[2]).normalized() * k)
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for t: Array in [[0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11], [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8], [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9], [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]]:
		var n := (pts[t[1]] - pts[t[0]]).cross(pts[t[2]] - pts[t[0]]).normalized()
		for i: int in [0, 2, 1]:
			st.set_normal(n.lerp(pts[t[i]].normalized(), 0.6).normalized())
			st.set_color(Color(0.5, 0.47, 0.42))
			st.add_vertex(pts[t[i]])
	return st.commit()


## Claridade do ar: cai dentro dos ambientes ja decorados (chamado a cada quadro).
static func ambient(cam: Vector3) -> float:
	var c1 := smoothstep(82.0, 93.0, cam.z) * (1.0 - 0.6 * smoothstep(112.0, 123.0, cam.z)) * (1.0 - smoothstep(12.0, 18.0, absf(cam.x)))
	return lerpf(0.55, 0.40, c1)
