class_name FishSchool
extends Node3D
## Cardume: os peixes nadam juntos pela parte funda, com calma. Fogem de quem
## chega rapido ou erra a estocada, e depois se juntam de novo.

## heal: vida; wary: quao depressa desconfia; fight: segundos de briga na lanca;
## shape: proporcoes do corpo; roam: quanto o cardume passeia; mesh: modelo proprio
## (assets/river/<mesh>.glb, 1 de comprimento) no lugar do corpo desenhado aqui;
## bottom: vive rente ao fundo; layer: ate quantos metros da tona costuma descer.
const SPECIES := {
	"carpa": {"name": "Carpa", "heal": 20.0, "size": 0.52, "speed": 0.55, "flee": 2.4, "wary": 0.6, "fight": 0.0, "layer": 8.0, "shape": Vector3(1, 1, 1), "roam": 6.0,
		"back": Color(0.09, 0.085, 0.06), "side": Color(0.42, 0.29, 0.12), "belly": Color(0.68, 0.6, 0.42), "mark": Color(0.55, 0.13, 0.05)},
	"ayu": {"name": "Ayu", "heal": 10.0, "size": 0.3, "speed": 0.95, "flee": 2.9, "wary": 0.75, "fight": 0.0, "layer": 4.5, "shape": Vector3(0.75, 0.68, 1), "roam": 6.0,
		"back": Color(0.1, 0.17, 0.13), "side": Color(0.5, 0.56, 0.5), "belly": Color(0.8, 0.82, 0.78), "mark": Color(0.62, 0.55, 0.16)},
	"namazu": {"name": "Namazu", "heal": 50.0, "size": 1.25, "speed": 0.3, "flee": 2.0, "wary": 0.4, "fight": 1.0, "shape": Vector3(1.35, 0.72, 1), "roam": 4.0,
		"bottom": true, "back": Color(0.045, 0.045, 0.05), "side": Color(0.11, 0.1, 0.09), "belly": Color(0.45, 0.42, 0.36), "mark": Color(0.03, 0.03, 0.03)},
	"dourada": {"name": "Carpa Dourada", "heal": 100.0, "size": 0.62, "speed": 0.7, "flee": 3.6, "wary": 1.2, "fight": 0.0, "layer": 9.0, "shape": Vector3(1, 1, 1), "roam": 6.0,
		"back": Color(0.75, 0.36, 0.05), "side": Color(1.0, 0.62, 0.12), "belly": Color(1.0, 0.86, 0.5), "mark": Color(0.95, 0.9, 0.8)},
	"tucunare": {"name": "Tucunaré", "heal": 35.0, "size": 0.72, "speed": 0.7, "flee": 3.8, "wary": 0.9, "fight": 0.75, "shape": Vector3(1, 1, 1), "roam": 5.0,
		"mesh": "r6_tucunare", "gloss": 0.62, "layer": 7.5},
	"jau": {"name": "Jaú", "heal": 90.0, "size": 1.85, "speed": 0.26, "flee": 1.9, "wary": 0.3, "fight": 1.45, "shape": Vector3(1, 1, 1), "roam": 4.0,
		"mesh": "r6_jau", "gloss": 0.38, "bottom": true},
}
const CALM := 0.6  # ate aqui ele sente mesmo quem esta parado
const NOISE := 0.55  # metros a mais por m/s de quem chega


class Fish extends Node3D:
	var kind := "carpa"
	var vel := Vector3.ZERO
	var slot := Vector3.ZERO  # lugar dele no cardume
	var fear := 0.0
	var alarm := 0.0  # 0 calmo .. 1 foge
	var caught := false
	var beat := 0.0  # fase da cauda
	var size := 1.0
	var marked := false  # na mira da lanca
	var skin: MeshInstance3D
	var mat: ShaderMaterial

	func mark(on: bool) -> void:
		marked = on
		mat.set_shader_parameter("glow", 0.75 if on else (0.45 if kind == "dourada" else 0.1))

	func swim(delta: float, hard: float) -> void:
		beat += delta * (5.0 + hard * 7.0)
		mat.set_shader_parameter("beat", beat)
		mat.set_shader_parameter("bend", clampf(0.35 + hard * 0.3, 0.35, 1.25))


signal took(fish: Fish)

var kind := "carpa"
var count := 7
var inside: Callable  # (Vector3) -> Vector3: o ponto permitido mais perto
var player: Player
var fishes: Array[Fish] = []
var center := Vector3.ZERO
var goal := Vector3.ZERO
var goal_t := 0.0
var back := []  # segundos ate voltar outro peixe

static var _meshes := {}


func _ready() -> void:
	add_to_group("cardume")
	center = inside.call(global_position)
	goal = center
	for i in count:
		_add(center + Vector3(randf_range(-1, 1), randf_range(-0.4, 0.4), randf_range(-1, 1)))


func _add(at: Vector3) -> Fish:
	var d: Dictionary = SPECIES[kind]
	var f := Fish.new()
	f.kind = kind
	f.size = float(d["size"]) * randf_range(0.8, 1.2)
	var wide := clampf(count * 0.17, 0.0, 1.7)
	f.slot = Vector3(randf_range(-wide, wide), randf_range(-wide, wide) * 0.5, randf_range(-wide, wide))
	f.beat = randf() * TAU
	_dress(f)
	add_child(f)
	f.global_position = inside.call(at)
	fishes.append(f)
	return f


## Corpo e cores da especie.
static func _dress(f: Fish) -> void:
	var d: Dictionary = SPECIES[f.kind]
	f.skin = MeshInstance3D.new()
	f.skin.mesh = RiverProps.mesh(d["mesh"]) if d.has("mesh") else body_mesh(f.kind == "namazu")
	f.skin.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if f.size > 0.4 else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	f.mat = ShaderMaterial.new()
	if d.has("mesh"):
		f.mat.shader = SpiderPowers._shader(MODEL_CODE)
		f.mat.set_shader_parameter("tex", load(RiverProps.DIR + d["mesh"] + "_cor.jpg"))
		f.mat.set_shader_parameter("nor", load(RiverProps.DIR + d["mesh"] + "_relevo.jpg"))
		f.mat.set_shader_parameter("gloss", d["gloss"])
	else:
		f.mat.shader = SpiderPowers._shader(FISH_CODE)
		for c: String in ["back", "side", "belly", "mark"]:
			f.mat.set_shader_parameter(c + "_col", d[c])
	f.mat.set_shader_parameter("smooth_skin", 1.0 if f.kind == "namazu" else 0.0)
	f.mat.set_shader_parameter("glow", 0.45 if f.kind == "dourada" else 0.1)
	f.mat.set_shader_parameter("seed", randf() * 30.0)
	f.skin.material_override = f.mat
	f.skin.scale = (d["shape"] as Vector3) * f.size
	f.skin.layers |= 2
	f.add_child(f.skin)


## Um peixe solto, para mostrar na loja.
static func model(id: String) -> Fish:
	var f := Fish.new()
	f.kind = id
	f.size = SPECIES[id]["size"]
	_dress(f)
	return f


func _physics_process(delta: float) -> void:
	for i in range(back.size() - 1, -1, -1):
		back[i] -= delta
		if back[i] <= 0.0:
			back.remove_at(i)
			# volta longe de quem esta olhando
			var at := center + Vector3(randf_range(-6, 6), 0, randf_range(-6, 6))
			_add(at)
	goal_t -= delta
	if goal_t <= 0.0 or center.distance_to(goal) < 0.4:
		goal_t = randf_range(4.0, 8.0)
		goal = inside.call(center + Vector3(randf_range(-1, 1), randf_range(-0.2, 0.2), randf_range(-1, 1)) * float(SPECIES[kind]["roam"]))
	var d: Dictionary = SPECIES[kind]
	center = center.move_toward(goal, float(d["speed"]) * delta)
	var near := is_instance_valid(player) and player.state == Player.State.SWIM
	var chest := player.global_position + Vector3(0, 0.8, 0) if near else Vector3.INF
	var loud := player.velocity.length() if near else 0.0
	for f in fishes:
		if f.caught:
			continue
		f.fear = maxf(f.fear - delta, 0.0)
		var away := f.global_position - chest if near else f.global_position - center
		# desconfia aos poucos: quanto mais perto e mais barulho, mais depressa
		var danger := clampf((CALM + NOISE * loud - away.length()) / 1.2, 0.0, 1.0) if near else 0.0
		if f.marked:
			f.alarm = 0.0
		elif danger > 0.0:
			f.alarm += danger * float(d["wary"]) * (0.7 + 2.0 * loud) * delta
		else:
			f.alarm = maxf(f.alarm - delta * 0.35, 0.0)
		if f.alarm >= 1.0:
			_scare(f, away)
			for o in fishes:  # um foge, os vizinhos se assustam
				if o != f and o.global_position.distance_to(f.global_position) < 1.1:
					o.alarm += 0.2
		var want: Vector3
		if f.fear > 0.0:
			want = f.vel.normalized() * float(d["flee"]) * clampf(f.fear / 0.8, 0.25, 1.0)
			if near:
				want += away.normalized() * 0.8
		else:
			want = (center + f.slot - f.global_position) * 0.9
			want = want.limit_length(float(d["speed"]) * (0.5 if f.marked else 1.8))
			if f.alarm > 0.4 and near:  # vai se afastando de leve
				want += away.normalized() * 0.5 * f.alarm
			if want.length() < 0.12:
				want = f.vel.normalized() * 0.12
		var apart := maxf(0.42, float(d["size"]) * 0.8)
		for o in fishes:  # nao se atravessam
			var gap := f.global_position - o.global_position
			if o != f and gap.length() < apart and gap.length() > 0.001:
				want += gap.normalized() * (apart - gap.length()) * 3.0
		f.vel = f.vel.lerp(want, clampf(delta * (7.0 if f.fear > 0.0 else 1.8), 0.0, 1.0))
		var to: Vector3 = inside.call(f.global_position + f.vel * delta)
		if to.distance_to(f.global_position + f.vel * delta) > 0.002:  # beirou a parede: vira
			f.vel = f.vel.lerp((center - f.global_position).normalized() * f.vel.length(), 0.12)
		var climb := (to.y - f.global_position.y) / delta
		f.global_position = to
		_turn(f, climb, delta)
		f.swim(delta, f.vel.length() / 1.2)


## climb: quanto subiu de verdade, m/s (rente ao fundo a vontade de descer nao inclina o corpo).
func _turn(f: Fish, climb: float, delta: float) -> void:
	var v := f.vel
	if v.length() < 0.03:
		return
	var yaw := atan2(v.x, v.z)
	var tilt := 0.25 if SPECIES[f.kind].get("bottom", false) and f.fear <= 0.0 else 0.6
	var pitch := clampf(-atan2(climb, maxf(Vector2(v.x, v.z).length(), 0.05)), -tilt, tilt)
	var k := clampf(delta * (12.0 if f.fear > 0.0 else 3.5), 0.0, 1.0)
	f.rotation.y = lerp_angle(f.rotation.y, yaw, k)
	f.rotation.x = lerp_angle(f.rotation.x, pitch, k)


func _scare(f: Fish, away: Vector3) -> void:
	f.fear = randf_range(0.8, 1.3)
	f.alarm = 0.35
	var dir := (away.normalized() + Vector3(randf_range(-0.6, 0.6), randf_range(-0.3, 0.3), randf_range(-0.6, 0.6))).normalized()
	f.vel = dir * float(SPECIES[kind]["flee"])


## Barulho na agua (estocada no vazio): todos perto fogem.
func startle(at: Vector3, radius: float) -> void:
	for f in fishes:
		var away := f.global_position - at
		if not f.caught and not f.marked and away.length() < radius:
			_scare(f, away)


func nearest(from: Vector3, dir: Vector3, reach: float, cone: float) -> Fish:
	var best: Fish = null
	var score := INF
	for f in fishes:
		var d := f.global_position - from
		if f.caught or f.fear > 0.0 or d.length() > reach or dir.dot(d.normalized()) < cone:
			continue
		var s := d.length() * (1.6 - dir.dot(d.normalized()))
		if s < score:
			score = s
			best = f
	return best


func take(f: Fish) -> void:
	f.caught = true
	fishes.erase(f)
	back.append(randf_range(6.0, 10.0))
	took.emit(f)


## Corpo de peixe virado para +Z, 1 de comprimento: aneis ovais e nadadeiras.
## whiskers: bigodes e cauda redonda do bagre.
static func body_mesh(whiskers := false) -> Mesh:
	if _meshes.has(whiskers):
		return _meshes[whiskers]
	# [z, meia altura, meia largura, centro y]
	var rings := [[0.5, 0.012, 0.012, -0.012], [0.475, 0.04, 0.032, -0.008], [0.42, 0.075, 0.055, -0.002], [0.34, 0.108, 0.072, 0.004], [0.22, 0.137, 0.08, 0.008],
		[0.08, 0.145, 0.078, 0.008], [-0.06, 0.128, 0.066, 0.006], [-0.18, 0.095, 0.047, 0.004], [-0.28, 0.06, 0.028, 0.004], [-0.35, 0.042, 0.017, 0.004], [-0.385, 0.045, 0.008, 0.004]]
	const N := 12
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_smooth_group(0)
	for i in rings.size():
		var r: Array = rings[i]
		for j in N + 1:
			var a := TAU * j / N
			st.set_uv(Vector2(float(j) / N, 0.5 - float(r[0])))
			st.set_color(Color(0, 0, 0, 1))
			# de perfil o corpo e um pouco mais fino em cima e em baixo
			st.add_vertex(Vector3(sin(a) * float(r[2]) * (1.0 - 0.18 * absf(cos(a))), cos(a) * float(r[1]) + float(r[3]), r[0]))
	for i in rings.size() - 1:
		for j in N:
			var p := i * (N + 1) + j
			for k: int in [p, p + N + 1, p + 1, p + 1, p + N + 1, p + N + 2]:
				st.add_index(k)
	st.generate_normals()
	var body := st.commit()
	var fin := SurfaceTool.new()
	fin.begin(Mesh.PRIMITIVE_TRIANGLES)
	var sheet := func(pts: Array) -> void:  # leque a partir do primeiro ponto
		for i in range(1, pts.size() - 1):
			for k: int in [0, i, i + 1]:
				fin.set_color(Color(1, 0.0 if k == 0 else 1.0, 0, 1))
				fin.set_uv(Vector2(float(i) / pts.size(), 0.5 - pts[k].z))
				fin.add_vertex(pts[k])
	sheet.call([Vector3(0, 0.004, -0.36), Vector3(0, 0.05, -0.385), Vector3(0, 0.15, -0.53), Vector3(0, 0.1, -0.52), Vector3(0, 0.02, -0.455), Vector3(0, -0.02, -0.455), Vector3(0, -0.1, -0.52), Vector3(0, -0.145, -0.525), Vector3(0, -0.042, -0.385)])
	if whiskers:
		for s: float in [-1.0, 1.0]:
			for w: Array in [[Vector3(s * 0.045, 0.01, 0.45), Vector3(s * 0.15, 0.03, 0.55), Vector3(s * 0.23, -0.02, 0.43)], [Vector3(s * 0.03, -0.04, 0.45), Vector3(s * 0.08, -0.1, 0.5), Vector3(s * 0.11, -0.16, 0.43)]]:
				for k in 2:
					var up := Vector3(0, 0.006, 0)
					var thin := up * (0.5 if k == 0 else 0.1)
					sheet.call([w[k] - up * (1.0 - 0.5 * k), w[k] + up * (1.0 - 0.5 * k), w[k + 1] + thin, w[k + 1] - thin])
	sheet.call([Vector3(0, 0.13, 0.08), Vector3(0, 0.145, 0.15), Vector3(0, 0.235, 0.09), Vector3(0, 0.2, 0.0), Vector3(0, 0.17, -0.12), Vector3(0, 0.11, -0.13)])
	sheet.call([Vector3(0, -0.085, -0.17), Vector3(0, -0.1, -0.13), Vector3(0, -0.17, -0.22), Vector3(0, -0.13, -0.25), Vector3(0, -0.06, -0.26)])
	for s: float in [-1.0, 1.0]:
		sheet.call([Vector3(s * 0.062, -0.055, 0.3), Vector3(s * 0.068, -0.04, 0.285), Vector3(s * 0.16, -0.08, 0.16), Vector3(s * 0.14, -0.11, 0.15), Vector3(s * 0.06, -0.075, 0.27)])
		sheet.call([Vector3(s * 0.03, -0.12, 0.05), Vector3(s * 0.034, -0.12, 0.02), Vector3(s * 0.08, -0.18, -0.06), Vector3(s * 0.05, -0.18, -0.07), Vector3(s * 0.02, -0.12, 0.0)])
	fin.generate_normals()
	fin.index()  # juntar malhas exige indice em todas
	var fins := fin.commit()
	# olhos
	var eye := SurfaceTool.new()
	for s: float in [-1.0, 1.0]:
		var ball := SphereMesh.new()
		ball.radius = 0.015
		ball.height = 0.03
		ball.radial_segments = 8
		ball.rings = 4
		var arr := ball.get_mesh_arrays()
		var cols := PackedColorArray()
		cols.resize(arr[Mesh.ARRAY_VERTEX].size())
		cols.fill(Color(0, 0, 1, 1))
		arr[Mesh.ARRAY_COLOR] = cols
		var one := ArrayMesh.new()
		one.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		eye.append_from(one, 0, Transform3D(Basis.IDENTITY, Vector3(s * 0.05, 0.022, 0.415)))
	# tudo numa malha so: um desenho por peixe
	var all := SurfaceTool.new()
	for m: Mesh in [body, fins, eye.commit()]:
		all.append_from(m, 0, Transform3D.IDENTITY)
	var mesh := all.commit()
	_meshes[whiskers] = mesh
	return mesh


## O mesmo nado para os peixes com modelo proprio, com pintura e relevo.
const MODEL_CODE := """
shader_type spatial;
render_mode cull_disabled, diffuse_burley, specular_schlick_ggx;
uniform sampler2D tex : source_color, filter_linear_mipmap_anisotropic;
uniform sampler2D nor : hint_normal, filter_linear_mipmap;
uniform float beat = 0.0;
uniform float bend = 0.4;
uniform float gloss = 0.5;
uniform float glow = 0.1;
void vertex() {
	float tail = clamp(0.40 - VERTEX.z, 0.0, 1.0);
	float amp = 0.15 * tail * tail * bend + 0.006;
	float ph = beat + VERTEX.z * 5.0;
	VERTEX.x += sin(ph) * amp;
	NORMAL = normalize(NORMAL + vec3(0.0, 0.0, -cos(ph) * amp * 5.0 * NORMAL.x));
}
void fragment() {
	vec3 c = texture(tex, UV).rgb;
	float fin = step(0.752, UV.y) * step(UV.x, 0.84);
	float eye = step(0.752, UV.y) * step(0.84, UV.x) * step(UV.x, 0.97);
	ALBEDO = c;
	NORMAL_MAP = texture(nor, UV).rgb;
	ROUGHNESS = mix(1.0 - gloss, 0.06, eye);
	SPECULAR = 0.55;
	BACKLIGHT = c * 0.45 * fin;
	EMISSION = c * glow;
	if (!FRONT_FACING) {
		NORMAL = -NORMAL;
	}
}
"""


## O corpo ondula da cabeca para a cauda; escamas, lombo escuro e barriga clara.
const FISH_CODE := """
shader_type spatial;
render_mode cull_disabled;
uniform float beat = 0.0;
uniform float bend = 0.4;
uniform float seed = 0.0;
uniform float smooth_skin = 0.0;
uniform float glow = 0.1;
uniform vec3 back_col : source_color;
uniform vec3 side_col : source_color;
uniform vec3 belly_col : source_color;
uniform vec3 mark_col : source_color;
varying vec3 at;
varying vec4 part;
float h2(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1)) + seed) * 45758.5); }
float n2(vec2 p) {
	vec2 i = floor(p);
	vec2 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h2(i), h2(i + vec2(1, 0)), f.x), mix(h2(i + vec2(0, 1)), h2(i + vec2(1, 1)), f.x), f.y);
}
void vertex() {
	at = VERTEX;
	part = COLOR;
	float tail = clamp(0.42 - VERTEX.z, 0.0, 1.0);
	float amp = 0.17 * tail * tail * bend + 0.008;
	float ph = beat + VERTEX.z * 5.5;
	VERTEX.x += sin(ph) * amp;
	NORMAL = normalize(NORMAL + vec3(0.0, 0.0, -cos(ph) * amp * 5.5) * sign(NORMAL.x) * 0.4);
}
void fragment() {
	if (part.b > 0.5) {
		ALBEDO = vec3(0.012);
		ROUGHNESS = 0.08;
	} else if (part.r > 0.5) {
		float ray = 0.5 + 0.5 * sin((at.y * 0.8 + at.z * 0.5) * 210.0);
		ALBEDO = mix(side_col, back_col, 0.45 + 0.3 * ray) * (0.75 + 0.35 * part.g);
		ROUGHNESS = 0.55;
		BACKLIGHT = side_col * 0.4;
	} else {
		float h = at.y / 0.145;
		vec3 c = mix(side_col, back_col, smoothstep(0.1, 0.75, h + 0.25 * (n2(at.zy * 16.0) - 0.5)));
		c = mix(c, belly_col, smoothstep(-0.25, -0.8, h));
		c = mix(c, mark_col, smoothstep(0.58, 0.7, n2(at.zy * vec2(5.0, 6.0) + 3.0)) * smoothstep(-0.5, 0.1, h) * 0.8);
		// escamas em fileiras alternadas (so no corpo, nao na cabeca)
		vec2 g = vec2(at.z * 34.0, at.y * 30.0);
		g.y += step(1.0, mod(g.x, 2.0)) * 0.5;
		vec2 q = fract(g) - vec2(0.35, 0.5);
		float edge = smoothstep(0.32, 0.55, length(q * vec2(0.8, 1.0)));
		float body = smoothstep(0.31, 0.27, at.z) * (1.0 - smooth_skin);
		c *= 1.0 - 0.5 * edge * body;
		c *= 1.0 - 0.5 * smoothstep(0.012, 0.004, abs(at.z - 0.305 + at.y * at.y * 3.0)) * step(-0.09, at.y);  // guelra
		ALBEDO = c;
		ROUGHNESS = 0.3 + 0.25 * edge;
		SPECULAR = 0.7;
		METALLIC = 0.25 * (1.0 - edge) * body;
	}
	EMISSION = ALBEDO * glow;
}
"""
