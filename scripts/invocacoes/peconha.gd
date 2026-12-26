class_name Peconha
extends Node3D
## O veneno da Mamba-negra: cada mordida poe uma dose, as doses se somam e vao
## tirando vida; na quinta a vitima trava e leva o choque de uma vez.
## Tambem as gotas cuspidas (Gota) e as pocas que elas deixam no chao (Poca).

const LAST := 5.0  # segundos que o veneno dura sem dose nova
const TICK := 0.5
const PER_DOSE := 2.0  # dano de cada dose por batida
const FULL := 5
const SHOCK := 36.0  # dano do choque da quinta dose
const GREEN := Color(0.55, 0.95, 0.22)
const POOLS := 6  # pocas ao mesmo tempo

const POOL := """
shader_type spatial;
render_mode cull_disabled, depth_draw_never, shadows_disabled;
uniform float fade = 1.0;
uniform float seed = 0.0;
float h(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1)) + seed) * 4375.5); }
void fragment() {
	vec2 p = (UV - 0.5) * 2.0;
	float a = atan(p.y, p.x);
	float edge = 0.78 + 0.10 * sin(a * 3.0 + seed) + 0.07 * sin(a * 7.0 - seed * 2.0);
	float r = length(p) / edge;
	float body = 1.0 - smoothstep(0.90, 1.0, r);
	// bolhas que incham e estouram
	vec2 g = p * 4.0;
	vec2 c = floor(g);
	float k = h(c);
	float grow = fract(TIME * (0.5 + k * 0.7) + k * 7.0);
	float d = length(fract(g) - 0.5 - (vec2(h(c + 3.0), h(c + 9.0)) - 0.5) * 0.4);
	float ring = smoothstep(0.09, 0.0, abs(d - grow * 0.32)) * (1.0 - grow) * step(r, 0.85);
	float rim = smoothstep(0.55, 0.95, r) * body;
	ALBEDO = mix(vec3(0.022, 0.045, 0.010), vec3(0.075, 0.150, 0.020), rim);
	EMISSION = vec3(0.16, 0.38, 0.04) * (ring * 0.55 + rim * 0.10);
	ROUGHNESS = 0.08;
	SPECULAR = 0.7;
	ALPHA = body * 0.82 * fade;
}
"""

static var _drop: Mesh
static var _soft: StandardMaterial3D
static var _streak: Mesh

var foe: Node3D
var by: Cobra
var dose := 0
var left := LAST
var tick := TICK
var fumes: CPUParticles3D


## Mais uma dose na vitima.
static func bite(e: Node3D, who: Cobra, amount := 1) -> void:
	if not Cobra.fair(e):
		return
	var v: Peconha = of(e)
	if v == null:
		v = Peconha.new()
		v.foe = e
		v.name = "Peconha"
		e.add_child(v)
	v.by = who
	v.dose += amount
	v.left = LAST
	if v.dose >= FULL:
		v._shock()


static func of(e: Node3D) -> Peconha:
	return e.get_node_or_null("Peconha") as Peconha


func _ready() -> void:
	position.y = 0.95
	if by and by.hush:
		return
	fumes = drops(self, 9, 0.75)
	fumes.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	fumes.emission_sphere_radius = 0.42
	fumes.gravity = Vector3(0, 0.9, 0)
	fumes.scale_amount_min = 0.35
	fumes.scale_amount_max = 0.9


func _physics_process(delta: float) -> void:
	left -= delta
	if left <= 0.0 or not Cobra.fair(foe):
		queue_free()
		return
	tick -= delta
	if tick <= 0.0:
		tick += TICK
		_hurt(PER_DOSE * mini(dose, FULL))


func _hurt(amount: float) -> void:
	var before: float = foe.hp
	if foe is Enemy:
		if foe.state in [Enemy.State.BLINK, Enemy.State.LEAP]:
			return
		foe.cyclone_damage(amount)
	else:
		foe.hit(Vector3.ZERO, amount / Enemy.DAMAGE_PER_POWER)
	if is_instance_valid(by):
		by.dealt += maxf(before - foe.hp, 0.0)
		by.venom += maxf(before - foe.hp, 0.0)


## A dose cheia: choque, e ele fica travado por um instante.
func _shock() -> void:
	dose = 1
	_hurt(SHOCK)
	if is_instance_valid(by):
		by.shocks += 1
		by.sounded.emit("peconha_choque", foe.global_position + Vector3.UP, 0.0, 1.0)
		if not by.hush:
			burst(by.get_parent(), foe.global_position + Vector3.UP * 1.1, 22, 4.2)
			FxBurst.spawn(by.get_parent(), "spark", foe.global_position + Vector3.UP * 1.1, GREEN, 3.0)
	if foe is Enemy and not foe.is_dead():
		foe.stagger(1.5)


# ------------------------------------------------------------------ desenho

static func soft() -> StandardMaterial3D:
	if _soft == null:
		_soft = StandardMaterial3D.new()
		_soft.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		_soft.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		_soft.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
		_soft.billboard_keep_scale = true
		_soft.vertex_color_use_as_albedo = true
		_soft.vertex_color_is_srgb = true
		_soft.albedo_texture = WindBlade._soft_tex()
	return _soft


static func forget() -> void:
	_drop = null
	_soft = null
	_streak = null


## Gotinhas verdes saindo de um ponto (ate alguem mandar parar).
static func drops(parent: Node, amount: int, secs: float) -> CPUParticles3D:
	var p := CPUParticles3D.new()
	var q := QuadMesh.new()
	q.size = Vector2.ONE * 0.26
	q.material = soft()
	p.mesh = q
	p.amount = amount
	p.lifetime = secs
	p.direction = Vector3.UP
	p.spread = 60.0
	p.initial_velocity_min = 0.2
	p.initial_velocity_max = 0.7
	p.gravity = Vector3(0, -5.0, 0)
	var g := Gradient.new()
	g.set_color(0, Color(0.58, 0.86, 0.26, 0.8))
	g.set_color(1, Color(0.18, 0.42, 0.05, 0.0))
	p.color_ramp = g
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(p)
	return p


## Respingo de uma vez so.
static func burst(parent: Node, at: Vector3, amount: int, force: float) -> void:
	var p := drops(parent, amount, 0.6)
	p.one_shot = true
	p.explosiveness = 0.95
	p.spread = 75.0
	p.initial_velocity_min = force * 0.4
	p.initial_velocity_max = force
	p.gravity = Vector3(0, -11.0, 0)
	p.scale_amount_min = 0.6
	p.scale_amount_max = 1.7
	p.global_position = at
	p.emitting = true
	p.finished.connect(p.queue_free)


## Risco de velocidade entre dois pontos; some num instante.
static func streak(parent: Node, a: Vector3, b: Vector3, wide := 0.9, col := GREEN) -> void:
	var d := b - a
	if d.length() < 0.6:
		return
	if _streak == null:
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		# tres fitas finas, em alturas e lados diferentes, afinando para tras
		for k: Vector3 in [Vector3(0, 0, 0.5), Vector3(-0.42, 0.18, 0.28), Vector3(0.38, 0.30, 0.22)]:
			for u: Vector3 in [Vector3.UP, Vector3.RIGHT]:
				var h := u * k.z * 0.5
				var o := Vector3(k.x, k.y, 0)
				for v: Array in [[o, 0.0], [o + h + Vector3(0, 0, 0.8), 1.0], [o - h + Vector3(0, 0, 0.8), 1.0], [o + h + Vector3(0, 0, 0.8), 1.0], [o + Vector3(0, 0, 1), 0.6], [o - h + Vector3(0, 0, 0.8), 1.0]]:
					st.set_color(Color(1, 1, 1, v[1]))
					st.add_vertex(v[0])
		_streak = st.commit()
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.vertex_color_use_as_albedo = true
	m.albedo_color = Color(col, 0.55)
	var mi := MeshInstance3D.new()
	mi.mesh = _streak
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	parent.add_child(mi)
	mi.global_transform = Transform3D(Basis.looking_at(d.normalized(), Vector3.UP, true) * Basis.from_scale(Vector3(wide, wide, d.length())), a)
	var tw := mi.create_tween()
	tw.tween_property(m, "albedo_color:a", 0.0, 0.32)
	tw.tween_callback(mi.queue_free)


# ------------------------------------------------------------------ gota e poca

## Cusparada: voa em arco ate o ponto e vira poca.
class Gota extends Node3D:
	var by: Cobra
	var from := Vector3.ZERO
	var to := Vector3.ZERO
	var time := 0.5
	var t := 0.0
	var tail: CPUParticles3D

	static func spit(who: Cobra, a: Vector3, b: Vector3) -> Gota:
		var g := Gota.new()
		g.by = who
		g.from = a
		g.to = b
		g.time = 0.34 + a.distance_to(b) * 0.035
		who.get_parent().add_child(g)
		return g

	func _ready() -> void:
		top_level = true
		global_position = from
		if is_instance_valid(by) and by.hush:
			return
		if Peconha._drop == null:
			var s := SphereMesh.new()
			s.radius = 0.15
			s.height = 0.38
			s.radial_segments = 8
			s.rings = 5
			var m := StandardMaterial3D.new()
			m.albedo_color = Color(0.24, 0.46, 0.06)
			m.emission_enabled = true
			m.emission = Color(0.30, 0.62, 0.08)
			m.emission_energy_multiplier = 0.5
			m.roughness = 0.1
			s.material = m
			Peconha._drop = s
		var mi := MeshInstance3D.new()
		mi.mesh = Peconha._drop
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		mi.rotation.x = PI / 2.0
		add_child(mi)
		tail = Peconha.drops(self, 8, 0.35)
		tail.local_coords = false

	func _physics_process(delta: float) -> void:
		t += delta
		var k := clampf(t / time, 0.0, 1.0)
		var p := from.lerp(to, k) + Vector3.UP * sin(k * PI) * (0.5 + from.distance_to(to) * 0.09)
		if p.distance_to(global_position) > 0.01:
			look_at_from_position(p, p + (p - global_position), Vector3.UP if absf((p - global_position).normalized().y) < 0.98 else Vector3.RIGHT)
		if k >= 1.0:
			if is_instance_valid(by):
				Poca.open(by, to)
			queue_free()


## Poca de veneno: quem pisa vai levando doses.
class Poca extends Node3D:
	const LIFE := 4.5
	const WIDE := 1.45
	const EVERY := 0.8
	static var all: Array[Poca] = []

	var by: Cobra
	var t := 0.0
	var beat := 0.0
	var mat: ShaderMaterial
	var mi: MeshInstance3D

	static func open(who: Cobra, at: Vector3) -> Poca:
		var p := Poca.new()
		p.by = who
		p.position = at
		who.get_parent().add_child(p)
		return p

	func _ready() -> void:
		all.append(self)
		if all.size() > Peconha.POOLS:
			all[0].t = maxf(all[0].t, LIFE - 0.5)
		if by.hush:
			_splash()
			return
		# acompanha a ladeira
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		var n := 4
		for j in n + 1:
			for i in n + 1:
				var uv := Vector2(i, j) / n
				var p := Vector3((uv.x - 0.5) * 2.0 * WIDE, 0, (uv.y - 0.5) * 2.0 * WIDE)
				p.y = clampf(Ground.y(self, position + p, position.y) - position.y, -0.8, 0.8) + 0.05
				st.set_uv(uv)
				st.set_normal(Vector3.UP)
				st.add_vertex(p)
		for j in n:
			for i in n:
				var k := j * (n + 1) + i
				for q: int in [k, k + 1, k + n + 1, k + 1, k + n + 2, k + n + 1]:
					st.add_index(q)
		mi = MeshInstance3D.new()
		mi.mesh = st.commit()
		mat = ShaderMaterial.new()
		mat.shader = Shaders.of(Peconha.POOL)
		mat.set_shader_parameter("seed", randf() * 20.0)
		mi.material_override = mat
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(mi)
		Peconha.burst(get_parent(), global_position + Vector3.UP * 0.15, 16, 4.5)
		by.sounded.emit("peconha_ferve", global_position, -2.0, randf_range(0.92, 1.1))
		_splash()

	func _exit_tree() -> void:
		all.erase(self)

	func _splash() -> void:
		for e: Node3D in inside(1.0):
			by._hurt(e, (e.global_position - global_position).normalized(), 0.7)
			Peconha.bite(e, by, 1)

	func inside(more := 0.0) -> Array:
		if not is_instance_valid(by) or not is_instance_valid(by.player):
			return []
		return by.player.targets.filter(func(e: Variant) -> bool:
			return Cobra.fair(e) and Cobra._flat(e.global_position - global_position) < WIDE + more * 0.4 and absf(e.global_position.y - global_position.y) < 1.4)

	func _physics_process(delta: float) -> void:
		t += delta
		beat += delta
		if beat >= EVERY:
			beat = 0.0
			for e: Node3D in inside():
				Peconha.bite(e, by, 1)
		if mi:
			var k := ease(clampf(t / 0.22, 0.0, 1.0), 0.4)
			mi.scale = Vector3(lerpf(0.25, 1.0, k), 1.0, lerpf(0.25, 1.0, k))
			mat.set_shader_parameter("fade", 1.0 - smoothstep(LIFE - 0.7, LIFE, t))
		if t >= LIFE:
			queue_free()
