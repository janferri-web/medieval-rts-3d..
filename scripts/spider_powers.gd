class_name SpiderPowers
## Poderes da Aranha Ametista: teia, veneno (tiro e poca) e cristais.

const VIOLET := Color(0.72, 0.3, 1.0)
const VENOM := Color(0.62, 0.15, 0.85)


static func disc(radius: float, code: String) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var q := PlaneMesh.new()
	q.size = Vector2.ONE * radius * 2.0
	mi.mesh = q
	var m := ShaderMaterial.new()
	m.shader = _shader(code)
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return mi


static var _shaders := {}


static func _shader(code: String) -> Shader:
	if not _shaders.has(code):
		var s := Shader.new()
		s.code = code
		_shaders[code] = s
	return _shaders[code]


const WEB_CODE := """
shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, depth_draw_never;
uniform float amount = 1.0;
void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float r = length(p);
	float a = atan(p.y, p.x) / 6.28318 * 11.0;
	float w = abs(fract(a) - 0.5);
	float spoke = smoothstep(0.075 / max(r, 0.08), 0.0, (0.5 - w) * 1.4);
	float sag = r + (0.5 - w) * (0.5 - w) * 0.32;
	float ring = smoothstep(0.17, 0.03, abs(fract(sag * 6.0) - 0.5));
	float edge = smoothstep(1.0, 0.72, r + 0.1 * sin(a * 6.28 * 2.0));
	ALBEDO = vec3(0.86, 0.84, 0.95);
	ALPHA = clamp(max(spoke, ring * 0.8), 0.0, 1.0) * edge * amount * 0.85;
}
"""

const POOL_CODE := """
shader_type spatial;
render_mode unshaded, cull_disabled, shadows_disabled, depth_draw_never;
uniform float amount = 1.0;
uniform float grow = 1.0;
void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float r = length(p) / max(grow, 0.01);
	float a = atan(p.y, p.x);
	float rim = 0.86 + 0.07 * sin(a * 5.0 + 1.0) + 0.05 * sin(a * 9.0 - TIME * 0.7);
	float body = smoothstep(rim, rim - 0.1, r);
	vec2 w = p + 0.16 * vec2(sin(p.y * 7.0 + TIME * 0.9), cos(p.x * 6.0 - TIME * 0.8));
	float b = sin(w.x * 9.0 + sin(w.y * 11.0)) + sin(w.y * 8.0 - w.x * 5.0 + TIME) * 0.6;
	float glow = smoothstep(0.75, 1.25, b) + smoothstep(rim - 0.2, rim, r) * 0.9;
	ALBEDO = mix(vec3(0.13, 0.015, 0.2), vec3(0.72, 0.2, 1.0), clamp(glow, 0.0, 1.0));
	ALPHA = body * amount * 0.88;
}
"""

## Tiro de teia ou de veneno. A espada corta, a defesa segura e o vento desvia.
class Shot extends Node3D:
	signal burst(kind: String, at: Vector3)
	var kind := "teia"
	var vel := Vector3.ZERO
	var player: Player
	var spider: Node3D
	var t := 0.0
	var harmless := false
	var ball: MeshInstance3D

	func _ready() -> void:
		add_to_group("projetil_inimigo")
		top_level = true
		ball = MeshInstance3D.new()
		var s := SphereMesh.new()
		s.radius = 0.2 if kind == "teia" else 0.17
		s.height = s.radius * 2.0
		s.radial_segments = 10
		s.rings = 6
		ball.mesh = s
		var m := StandardMaterial3D.new()
		m.albedo_color = Color(0.9, 0.88, 0.97) if kind == "teia" else VENOM
		m.emission_enabled = true
		m.emission = Color(0.35, 0.33, 0.42) if kind == "teia" else VENOM
		m.emission_energy_multiplier = 0.8 if kind == "teia" else 1.8
		ball.material_override = m
		add_child(ball)
		if kind == "teia":  # a teia ja vem se abrindo
			var w := SpiderPowers.disc(0.55, SpiderPowers.WEB_CODE)
			w.rotation.x = PI / 2.0
			add_child(w)
		_aim()

	func _aim() -> void:
		if vel.length() > 0.1 and absf(vel.normalized().y) < 0.98:
			look_at(global_position + vel)

	func deflect(v: Vector3) -> void:
		vel = v
		harmless = true

	func _physics_process(delta: float) -> void:
		t += delta
		if kind == "veneno" or harmless:
			vel.y -= 14.0 * delta
		var to := global_position + vel * delta
		var hit := get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(global_position, to + vel.normalized() * 0.1, 1))
		if not hit.is_empty():
			_land(hit["position"], hit["normal"])
			return
		if t > 4.0:
			queue_free()
			return
		global_position = to
		if kind == "teia":
			_aim()
			rotate_object_local(Vector3.FORWARD, t * 5.0)
			scale = Vector3.ONE * minf(0.5 + t * 1.6, 1.3)
		if not harmless and is_instance_valid(player) and not player.is_dead():
			_touch()

	func _touch() -> void:
		var c := player.global_position + Vector3(0, 0.95, 0)
		var d := global_position - c
		var flat := Vector3(d.x, 0, d.z)
		var front := player.forward().dot(flat.normalized()) > 0.25
		if player.state == Player.State.ATTACK and front and flat.length() < 1.7 and absf(d.y) < 1.2:
			_cut("corte")
			return
		if flat.length() > 0.5 or absf(d.y) > 0.95 or player.is_invulnerable():
			return
		if player.state == Player.State.BLOCK and front:
			_cut("defesa")
			return
		if kind == "teia":
			player.web(spider)
		else:
			player.poison(3.0)
			var at := player.global_position
			SpiderPowers.pool(get_parent(), at, player)
		burst.emit(kind, global_position)
		queue_free()

	func _cut(how: String) -> void:
		FxBurst.spawn(get_parent(), "cut" if how == "corte" else "spark", global_position, Color(0.9, 0.85, 1.0), 0.9)
		burst.emit("cortada", global_position)
		queue_free()

	func _land(at: Vector3, n: Vector3) -> void:
		burst.emit(kind, at)
		if kind == "veneno" and n.y > 0.7 and not harmless:
			SpiderPowers.pool(get_parent(), at, player)
		elif kind == "teia":
			var w := SpiderPowers.disc(0.9, SpiderPowers.WEB_CODE)
			get_parent().add_child(w)
			var side := n.cross(Vector3.RIGHT if absf(n.x) < 0.9 else Vector3.UP).normalized()
			w.global_transform = Transform3D(Basis(side, n, side.cross(n)), at + n * 0.03)
			var tw := w.create_tween()
			tw.tween_interval(3.0)
			tw.tween_method(func(v: float): w.material_override.set_shader_parameter("amount", v), 1.0, 0.0, 1.0)
			tw.tween_callback(w.queue_free)
		queue_free()


## Poca de veneno: quem pisa fica envenenado.
class Pool extends Node3D:
	const RADIUS := 1.25
	const LIFE := 6.0
	var player: Player
	var t := 0.0
	var skin: MeshInstance3D

	func _ready() -> void:
		add_to_group("poder_aranha")
		skin = SpiderPowers.disc(RADIUS, SpiderPowers.POOL_CODE)
		skin.position.y = 0.025
		add_child(skin)

	func _physics_process(delta: float) -> void:
		t += delta
		var m: ShaderMaterial = skin.material_override
		m.set_shader_parameter("grow", clampf(t / 0.35, 0.05, 1.0))
		m.set_shader_parameter("amount", clampf(LIFE - t, 0.0, 1.0))
		if t > LIFE:
			queue_free()
		elif t > 0.25 and t < LIFE - 0.4 and is_instance_valid(player):
			var d := player.global_position - global_position
			if Vector2(d.x, d.z).length() < RADIUS * 0.85 and absf(d.y) < 0.35 and not player.is_invulnerable():
				player.poison(1.5)


static func pool(parent: Node, at: Vector3, player: Player) -> Pool:
	# nao empilha pocas no mesmo lugar: renova a que ja existe
	for o in parent.get_tree().get_nodes_in_group("poder_aranha"):
		if o is Pool and (o as Pool).global_position.distance_to(at) < 0.9:
			(o as Pool).t = minf((o as Pool).t, 0.4)
			return o
	var p := Pool.new()
	p.player = player
	p.position = at
	parent.add_child(p)
	return p


## Linha de cristais: o chao racha e brilha por dentro; depois as pedras rompem
## o piso uma atras da outra, ficam um instante e se quebram em lascas.
class Crystals extends Node3D:
	signal rose(at: Vector3)
	signal broke(at: Vector3)
	const GAP := 1.05
	const WARN := 0.55  # rachadura antes de cada cristal
	const EACH := 0.1
	const STAY := 1.15
	const RADIUS := 0.78
	var dir := Vector3.FORWARD
	var count := 8
	var damage := 22.0
	var player: Player
	var spider: Node3D
	var t := 0.0
	var hit := false
	var spots: Array[Dictionary] = []
	var lamp: OmniLight3D
	var lamp_e := 0.0

	func _ready() -> void:
		add_to_group("poder_aranha")
		lamp = OmniLight3D.new()  # uma luz so, que corre com a fila
		lamp.light_color = Color(0.68, 0.3, 1.0)
		lamp.omni_range = 4.0
		lamp.light_energy = 0.0
		add_child(lamp)
		for i in count:
			var at := global_position + dir * GAP * i
			at.y = Ground.y(self, at, global_position.y)
			if i > 0 and not get_world_3d().direct_space_state.intersect_ray(PhysicsRayQueryParameters3D.create(global_position + Vector3.UP * 0.6, at + Vector3.UP * 0.6, 1)).is_empty():
				break  # parede
			var mark := SpiderPowers.disc(1.05, SpiderPowers.CRACK_CODE)
			mark.rotation.y = randf() * TAU
			mark.material_override.set_shader_parameter("seed", randf() * 40.0)
			mark.material_override.set_shader_parameter("open", 0.0)
			add_child(mark)
			mark.global_position = at + Vector3.UP * (0.02 + 0.002 * i)
			var gems := MeshInstance3D.new()
			gems.mesh = SpiderPowers.cluster(randi() % 3)
			var m := ShaderMaterial.new()
			m.shader = SpiderPowers._shader(SpiderPowers.GEM_CODE)
			gems.material_override = m
			gems.layers |= 2
			add_child(gems)
			gems.global_position = at
			# a pedra maior sai inclinada para a frente, no sentido do golpe
			gems.rotation.y = atan2(dir.x, dir.z) + randf_range(-0.35, 0.35)
			var k := randf_range(0.85, 1.12) * (1.0 + 0.03 * i)
			gems.scale = Vector3(k, k * randf_range(0.92, 1.12), k)
			gems.visible = false
			spots.append({"at": at, "mark": mark, "gems": gems, "up": false, "gone": false, "stay": STAY + randf_range(0.0, 0.25)})

	func _physics_process(delta: float) -> void:
		t += delta
		lamp_e = move_toward(lamp_e, 0.0, delta * 5.0)
		lamp.light_energy = lamp_e
		var busy := false
		for i in spots.size():
			var s := spots[i]
			var k := t - i * EACH
			var mark: MeshInstance3D = s["mark"]
			var gems: MeshInstance3D = s["gems"]
			var rise := k - WARN
			var crack: ShaderMaterial = mark.material_override
			crack.set_shader_parameter("open", clampf(k / WARN, 0.0, 1.0))
			crack.set_shader_parameter("heat", clampf(k / WARN, 0.0, 1.0) if rise < 0.0 else maxf(1.0 - rise * 0.8, 0.0))
			crack.set_shader_parameter("amount", clampf((float(s["stay"]) + 1.3 - rise) / 0.8, 0.0, 1.0))
			if rise < 0.0:
				busy = true
				continue
			if not s["up"]:
				s["up"] = true
				gems.visible = true
				rose.emit(s["at"])
				lamp.global_position = s["at"] + Vector3.UP * 0.9
				lamp_e = 2.6
				FxBurst.spawn(get_parent(), "dust", s["at"], Color(0.36, 0.32, 0.36, 0.45), 0.55)
				SpiderPowers.chips(get_parent(), s["at"] + Vector3.UP * 0.15, 9, 4.2, 0.55, dir)
			if rise < 0.2:
				_hurt(s["at"])
			if rise < s["stay"]:
				busy = true
				var g: ShaderMaterial = gems.material_override
				g.set_shader_parameter("rise", rise / 0.13)
				g.set_shader_parameter("heat", maxf(1.0 - rise * 1.3, 0.0))
			elif not s["gone"]:
				s["gone"] = true
				gems.visible = false
				broke.emit(s["at"])
				SpiderPowers.chips(get_parent(), s["at"] + Vector3.UP * 0.55, 16, 2.6, 1.0, Vector3.ZERO)
			busy = busy or rise < float(s["stay"]) + 1.3
		if not busy:
			queue_free()

	func _hurt(at: Vector3) -> void:
		if hit or not is_instance_valid(player) or player.is_dead():
			return
		var d := player.global_position - at
		if Vector2(d.x, d.z).length() > RADIUS or d.y > 0.9 or d.y < -0.6:
			return
		if is_instance_valid(spider):
			hit = player.take_hit(spider, damage, true, true) != "dodged"


## Chao rachado: fendas irregulares, escuras na borda e em brasa roxa no fundo.
const CRACK_CODE := """
shader_type spatial;
render_mode cull_disabled, shadows_disabled, depth_draw_never;
uniform float open = 0.0;
uniform float heat = 0.0;
uniform float amount = 1.0;
uniform float seed = 0.0;
vec2 h2(vec2 p) {
	p += seed;
	return fract(sin(vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)))) * 43758.5453);
}
float edges(vec2 x) {
	vec2 n = floor(x);
	vec2 f = fract(x);
	vec2 mr = vec2(0.0);
	float md = 8.0;
	for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
		vec2 g = vec2(float(i), float(j));
		vec2 r = g + h2(n + g) - f;
		float d = dot(r, r);
		if (d < md) { md = d; mr = r; }
	}
	md = 8.0;
	for (int j = -1; j <= 1; j++) for (int i = -1; i <= 1; i++) {
		vec2 g = vec2(float(i), float(j));
		vec2 r = g + h2(n + g) - f;
		if (dot(mr - r, mr - r) > 0.0001) md = min(md, dot(0.5 * (mr + r), normalize(r - mr)));
	}
	return md;
}
void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float r = length(p);
	float e = edges(p * 3.1 + seed);
	float reach = open * (0.8 + 0.2 * sin(atan(p.y, p.x) * 5.0 + seed));
	float wide = 0.11 * smoothstep(reach, reach * 0.15, r) * open;
	float fenda = smoothstep(wide, wide * 0.55, e) * step(0.004, wide);
	float fundo = smoothstep(wide * 0.6, 0.0, e) * step(0.004, wide);
	float cova = smoothstep(0.4, 0.1, r) * open;
	ALBEDO = vec3(0.02, 0.012, 0.03);
	ROUGHNESS = 1.0;
	EMISSION = vec3(0.62, 0.16, 1.0) * (fundo * 3.0 + cova * 0.8 + 0.12 * smoothstep(reach, 0.0, r)) * heat;
	ALPHA = clamp(max(max(fenda, cova * 0.9), 0.3 * heat * smoothstep(reach, 0.0, r)), 0.0, 1.0) * amount;
}
"""

## Ametista: facetas planas, ponta escura, veios leitosos e brilho por dentro.
## Cada pedra sai do chao no proprio eixo (CUSTOM0 = eixo x comprimento), com o
## seu atraso (UV2.x). COLOR.a = 0: lasca do piso levantada em volta.
const GEM_CODE := """
shader_type spatial;
uniform float rise = 0.0;
uniform float heat = 1.0;
varying vec3 at;
varying float up;
varying flat vec4 face;
float h3(vec3 p) { return fract(sin(dot(p, vec3(12.99, 78.23, 37.72))) * 43758.5453); }
float n3(vec3 p) {
	vec3 i = floor(p);
	vec3 f = fract(p);
	f = f * f * (3.0 - 2.0 * f);
	return mix(mix(mix(h3(i), h3(i + vec3(1,0,0)), f.x), mix(h3(i + vec3(0,1,0)), h3(i + vec3(1,1,0)), f.x), f.y),
		mix(mix(h3(i + vec3(0,0,1)), h3(i + vec3(1,0,1)), f.x), mix(h3(i + vec3(0,1,1)), h3(i + vec3(1,1,1)), f.x), f.y), f.z);
}
void vertex() {
	float k = clamp(rise - UV2.x, 0.0, 1.6);
	// sobe com forca, passa um pouco do ponto e assenta
	float s = k < 1.0 ? 1.0 - pow(1.0 - k, 3.0) * (1.0 - k * 0.4) : 1.0 + 0.05 * sin((k - 1.0) / 0.6 * 3.1416);
	at = VERTEX;
	up = UV.y;
	face = COLOR;
	VERTEX -= CUSTOM0.xyz * (1.0 - s);
}
void fragment() {
	if (face.a < 0.5) {
		float g = n3(at * 14.0);
		ALBEDO = mix(vec3(0.07, 0.055, 0.05), vec3(0.2, 0.16, 0.14), g) * (0.7 + 0.5 * face.r);
		ROUGHNESS = 0.95;
		EMISSION = vec3(0.4, 0.1, 0.7) * heat * 0.12;
	} else {
		float cloud = n3(at * vec3(6.0, 2.6, 6.0)) * 0.65 + n3(at * vec3(17.0, 7.0, 17.0)) * 0.35;
		float veio = smoothstep(0.6, 0.78, n3(at * vec3(10.0, 3.0, 10.0) + 7.0));
		float estria = 0.5 + 0.5 * sin(at.y * 95.0 + cloud * 9.0);
		vec3 deep = vec3(0.075, 0.014, 0.085);
		vec3 mid = vec3(0.38, 0.085, 0.46);
		vec3 pale = vec3(0.78, 0.5, 0.84);
		vec3 c = mix(deep, mid, clamp(cloud * 1.5 - 0.15, 0.0, 1.0));
		c = mix(c, pale, veio * 0.4 * (1.0 - up));
		c *= mix(1.15, 0.38, smoothstep(0.3, 1.0, up)) * (0.72 + 0.56 * face.r);
		ALBEDO = c;
		SPECULAR = 0.85;
		ROUGHNESS = 0.1 + 0.2 * cloud + 0.06 * estria;
		float fres = pow(1.0 - clamp(dot(NORMAL, VIEW), 0.0, 1.0), 3.0);
		float base = exp(-max(at.y, 0.0) * 2.6);
		EMISSION = vec3(0.58, 0.13, 0.68) * (base * (0.3 + 1.3 * heat) + cloud * cloud * (0.12 + 0.35 * heat) * (1.0 - up * 0.7)) + vec3(0.6, 0.4, 0.9) * fres * 0.22;
	}
}
"""

static var _clusters := {}
static var _chip: Mesh
static var _chip_mat: StandardMaterial3D


## Uma pedra: prisma de seis lados desiguais com a ponta torta, em faces planas.
static func _shard(st: SurfaceTool, rng: RandomNumberGenerator, from: Vector3, axis: Vector3, length: float, wide: float, late: float) -> void:
	var side := axis.cross(Vector3.RIGHT if absf(axis.x) < 0.8 else Vector3.FORWARD).normalized()
	var other := axis.cross(side).normalized()
	var turn := rng.randf() * TAU
	var low: Array[Vector3] = []
	var mid: Array[Vector3] = []
	var top := from + axis * length + (side * rng.randf_range(-0.35, 0.35) + other * rng.randf_range(-0.35, 0.35)) * wide
	for i in 6:
		var a := turn + TAU * (i + rng.randf_range(-0.2, 0.2)) / 6.0
		var r := wide * rng.randf_range(0.75, 1.15)
		var out := side * cos(a) + other * sin(a)
		low.append(from + out * r * 0.8 - axis * 0.12)
		mid.append(from + out * r + axis * length * rng.randf_range(0.58, 0.8))
	var push := axis * (length + 0.25)
	for i in 6:
		var j := (i + 1) % 6
		var tone := Color(rng.randf(), 0, 0, 1)
		_face(st, [low[i], mid[i], mid[j], low[j]], [0.0, 0.65, 0.65, 0.0], tone, push, late, from)
		_face(st, [mid[i], top, mid[j]], [0.65, 1.0, 0.65], Color(rng.randf(), 0, 0, 1), push, late, from)


static func _face(st: SurfaceTool, pts: Array, ups: Array, tone: Color, push: Vector3, late: float, inside: Vector3) -> void:
	var n: Vector3 = (pts[2] - pts[0]).cross(pts[1] - pts[0]).normalized()
	var flip := n.dot((pts[0] + pts[1] + pts[2]) / 3.0 - inside) < 0.0
	for tri: Array in ([[0, 1, 2], [0, 2, 3]] if pts.size() == 4 else [[0, 1, 2]]):
		for k: int in ([tri[0], tri[2], tri[1]] if flip else tri):
			st.set_normal(-n if flip else n)
			st.set_color(tone)
			st.set_uv(Vector2(0, ups[k]))
			st.set_uv2(Vector2(late, 0))
			st.set_custom(0, Color(push.x, push.y, push.z, 0))
			st.add_vertex(pts[k])


## Moita de cristais (tres modelos, feitos uma vez): uma pedra grande inclinada
## para +Z, outras menores abrindo para os lados e o piso levantado em volta.
static func cluster(which: int) -> Mesh:
	if _clusters.has(which):
		return _clusters[which]
	var rng := RandomNumberGenerator.new()
	rng.seed = 31 + which * 17
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_custom_format(0, SurfaceTool.CUSTOM_RGB_FLOAT)
	_shard(st, rng, Vector3(0, 0, -0.08), Vector3(rng.randf_range(-0.14, 0.14), 1, 0.3).normalized(), rng.randf_range(1.55, 1.9), 0.19, 0.0)
	_shard(st, rng, Vector3(0.17, 0, 0.06), Vector3(0.42, 1, 0.34).normalized(), rng.randf_range(0.95, 1.25), 0.135, 0.12)
	_shard(st, rng, Vector3(-0.18, 0, 0.02), Vector3(-0.5, 1, 0.12).normalized(), rng.randf_range(0.85, 1.15), 0.125, 0.2)
	for i in 7:
		var a := TAU * (i + rng.randf()) / 7.0
		var out := Vector3(cos(a), 0, sin(a))
		_shard(st, rng, out * rng.randf_range(0.2, 0.36), (out * rng.randf_range(0.5, 1.1) + Vector3.UP).normalized(), rng.randf_range(0.22, 0.62), rng.randf_range(0.045, 0.085), rng.randf_range(0.1, 0.5))
	# lascas do piso, empurradas para fora
	for i in 9:
		var a := TAU * (i + rng.randf_range(-0.3, 0.3)) / 9.0
		var out := Vector3(cos(a), 0, sin(a))
		var tan := Vector3(-out.z, 0, out.x)
		var tilt := rng.randf_range(0.35, 0.95)
		var along := out * cos(tilt) - Vector3.UP * sin(tilt)
		var c := out * rng.randf_range(0.36, 0.5) + Vector3.UP * rng.randf_range(0.06, 0.15)
		var l := rng.randf_range(0.1, 0.19)
		var w := rng.randf_range(0.09, 0.17)
		var up := along.cross(tan).normalized()
		up = up if up.y > 0.0 else -up
		var p: Array[Vector3] = [c - along * l - tan * w * 0.6, c - along * l * 0.8 + tan * w, c + along * l + tan * w * 0.7, c + along * l * 1.1 - tan * w]
		var q: Array[Vector3] = []
		for v in p:
			q.append(v - up * 0.055)
		var tone := Color(rng.randf(), 0, 0, 0)
		var push := Vector3(0, 0.3, 0) - out * 0.12
		_face(st, [p[0], p[1], p[2], p[3]], [0, 0, 0, 0], tone, push, 0.0, c - up * 0.03)
		for k in 4:
			_face(st, [p[k], p[(k + 1) % 4], q[(k + 1) % 4], q[k]], [0, 0, 0, 0], tone, push, 0.0, c - up * 0.03)
	var m := st.commit()
	_clusters[which] = m
	return m


## Lascas que voam (ao romper o chao e ao se quebrar).
static func chips(parent: Node, at: Vector3, n: int, force: float, big: float, lean: Vector3) -> void:
	if _chip == null:
		var rng := RandomNumberGenerator.new()
		rng.seed = 5
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		st.set_custom_format(0, SurfaceTool.CUSTOM_RGB_FLOAT)
		_shard(st, rng, Vector3(0, -0.1, 0), Vector3.UP, 0.26, 0.05, 0.0)
		_chip = st.commit()
		_chip_mat = StandardMaterial3D.new()
		_chip_mat.albedo_color = Color(0.42, 0.13, 0.52)
		_chip_mat.roughness = 0.15
		_chip_mat.metallic_specular = 0.85
		_chip_mat.emission_enabled = true
		_chip_mat.emission = Color(0.35, 0.08, 0.6)
		_chip_mat.emission_energy_multiplier = 0.12
	var c := CPUParticles3D.new()
	c.mesh = _chip
	c.material_override = _chip_mat
	c.one_shot = true
	c.explosiveness = 0.95
	c.amount = n
	c.lifetime = 0.85
	c.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	c.emission_sphere_radius = 0.28
	c.direction = (Vector3.UP + lean * 0.45).normalized()
	c.spread = 62.0
	c.initial_velocity_min = force * 0.5
	c.initial_velocity_max = force
	c.gravity = Vector3(0, -13, 0)
	c.angle_min = -180.0
	c.angle_max = 180.0
	c.angular_velocity_min = -500.0
	c.angular_velocity_max = 500.0
	c.particle_flag_align_y = true  # cada lasca aponta para onde voa
	c.scale_amount_min = 0.35 * big
	c.scale_amount_max = 1.25 * big
	var fade := Curve.new()
	fade.add_point(Vector2(0, 1))
	fade.add_point(Vector2(0.7, 1))
	fade.add_point(Vector2(1, 0))
	c.scale_amount_curve = fade
	c.position = at
	c.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(c)
	c.emitting = true
	c.get_tree().create_timer(1.3, false).timeout.connect(c.queue_free)
