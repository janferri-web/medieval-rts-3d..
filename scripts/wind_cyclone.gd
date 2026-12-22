class_name WindCyclone
extends Node3D
## Estilo Vento - Ciclone da Garca.
## Ciclone vertical (4 m de altura, 2,5 m de diametro no topo, base estreita) que
## nasce do corte horizontal da katana e avanca 8 m em 2 s. Feito de correntes
## de vento em espiral (faixas translucidas branco-esverdeadas com falhas, nunca
## um cone solido), folhas, poeira e pequenos detritos girando, mais um som de
## ventania gerado por codigo (sem arquivo de audio).
## Inimigos comuns: puxados, levantados, arrastados com dano continuo e
## arremessados no fim. Chefes: dano e perda de postura, sem levantar.
## Projeteis inimigos (grupo "projetil_inimigo") sao desviados.

signal flung(target: Node, power: float)  # inimigo arremessado no fim

const HEIGHT := 4.0
const TOP_RADIUS := 1.25  # diametro 2,5 m no topo
const BASE_RADIUS := 0.28
const TRAVEL := 8.0
const LIFE := 2.0  # tempo andando
const FORM := 0.4  # tempo para se formar de baixo para cima
const FADE := 0.75  # dissipacao
const PULL_RADIUS := 3.4  # comeca a puxar
const CAPTURE_RADIUS := 0.95  # levanta
const TICK := 0.25  # dano continuo a cada
const TICK_DAMAGE := 4.0
const FLING_DAMAGE := 16.0
const BOSS_TICK_DAMAGE := 3.0
const BOSS_POSTURE := 0.4  # "guarda" do chefe: quebra em 3.0 -> tonto
const DEFLECT_RADIUS := 1.6
const GROUP_PROJECTILE := "projetil_inimigo"

const SPIRAL_SHADER := """
shader_type spatial;
render_mode unshaded, cull_disabled, depth_draw_never, BLEND_MODE;
uniform vec4 tint : source_color = vec4(0.86, 1.0, 0.93, 0.35);
uniform float time_k = 0.0;
uniform float fade = 1.0;
uniform float form = 1.0;
uniform float spread = 0.0;
uniform float height = 4.0;
uniform float wobble = 0.22;
uniform float flow = 1.6;
instance uniform float spin_speed = 8.0;
instance uniform float alpha_k = 1.0;
varying float k_h;
void vertex() {
	float k = clamp(VERTEX.y / height, 0.0, 1.0);
	k_h = k;
	// nasce de baixo para cima e abre quando se dissipa
	VERTEX.y *= mix(0.12, 1.0, form);
	VERTEX.xz *= mix(0.3, 1.0, form) * (1.0 + spread * (0.5 + k));
	// gira mais rapido embaixo (vortice de verdade)
	float a = time_k * spin_speed * (1.35 - 0.55 * k);
	float c = cos(a);
	float s = sin(a);
	VERTEX.xz = vec2(c * VERTEX.x - s * VERTEX.z, s * VERTEX.x + c * VERTEX.z);
	// eixo balanca: o topo mais que a base
	VERTEX.x += sin(time_k * 2.1 + k * 2.4) * wobble * k * k;
	VERTEX.z += cos(time_k * 1.7 + k * 3.1) * wobble * k * k;
	VERTEX.y += spread * k * 1.3;
}
void fragment() {
	float edge = pow(sin(UV.y * 3.14159), 1.6);
	// correntes com falhas: tiras que correm pela espiral, nada de superficie solida
	float s = sin(UV.x * 9.0 - time_k * flow * 6.0 + sin(UV.x * 3.7 + time_k) * 1.5);
	float streak = smoothstep(-0.4, 1.0, s);
	// filetes finos dentro de cada corrente (parece ar em movimento, nao papel)
	streak *= 0.55 + 0.45 * sin(UV.x * 23.0 - time_k * flow * 9.0 + UV.y * 4.0);
	float base = smoothstep(0.0, 0.06, k_h);
	ALBEDO = tint.rgb;
	ALPHA = clamp(tint.a * COLOR.a * edge * streak * base * fade * alpha_k, 0.0, 1.0);
}
"""

static var _shader_mix: Shader
static var _shader_add: Shader
static var _helixes: Array[ArrayMesh] = []  # malhas das correntes (montadas uma vez)

var dir := Vector3.FORWARD
var targets: Array = []
var source: Node3D  # quem lancou (o jogador)
var t := 0.0
var fade := -1.0
var blocked := false
var travelled := 0.0
var tick_t := 0.0
var captured: Array = []
var deflected := 0  # projeteis desviados (para testes)
var mat_mix: ShaderMaterial
var mat_add: ShaderMaterial
var leaves: MultiMeshInstance3D
var chips: MultiMeshInstance3D
var motes: MultiMeshInstance3D
var orbit: Array = []  # [mm, indice, angulo, altura, raio_k, vel_ang, subida, giro, tamanho]
var base_dust: CPUParticles3D
var light: OmniLight3D
var sound: WindSound


static func spawn(parent: Node, origin: Vector3, direction: Vector3, from: Node3D, list: Array) -> WindCyclone:
	var c := WindCyclone.new()
	c.dir = Vector3(direction.x, 0, direction.z).normalized()
	c.targets = list
	c.source = from
	parent.add_child(c)
	c.global_position = Vector3(origin.x, origin.y, origin.z)
	return c


## Raio do ciclone na altura k (0 = chao, 1 = topo): base estreita, topo largo.
static func radius_at(k: float) -> float:
	return lerpf(BASE_RADIUS, TOP_RADIUS, pow(clampf(k, 0.0, 1.0), 1.35))


func _ready() -> void:
	top_level = true
	_build_spirals()
	_build_debris()
	base_dust = WindBlade._dust_emitter(false, 14)
	var dg := Gradient.new()
	dg.set_color(0, Color(0.6, 0.53, 0.45, 0.0))
	dg.add_point(0.15, Color(0.6, 0.53, 0.45, 0.15))
	dg.set_color(dg.get_point_count() - 1, Color(0.6, 0.53, 0.45, 0.0))
	base_dust.color_ramp = dg
	base_dust.emission_shape = CPUParticles3D.EMISSION_SHAPE_RING
	base_dust.emission_ring_axis = Vector3.UP
	base_dust.emission_ring_radius = 0.7
	base_dust.emission_ring_inner_radius = 0.2
	base_dust.emission_ring_height = 0.05
	base_dust.spread = 75.0
	base_dust.initial_velocity_max = 2.0
	base_dust.position.y = 0.05
	add_child(base_dust)
	light = OmniLight3D.new()
	light.light_color = Color(0.75, 1.0, 0.85)
	light.light_energy = 0.0
	light.omni_range = 4.5
	light.position.y = 1.6
	add_child(light)
	sound = WindSound.new()
	sound.position.y = 1.5
	add_child(sound)
	# rajada no ponto onde o ciclone nasce
	WindBlade.dust_puff(get_parent(), global_position, 6)


# ------------------------------------------------------------------ visual

func _spiral_mat(add: bool) -> ShaderMaterial:
	if _shader_mix == null:
		_shader_mix = Shader.new()
		_shader_mix.code = SPIRAL_SHADER.replace("BLEND_MODE", "blend_mix")
		_shader_add = Shader.new()
		_shader_add.code = SPIRAL_SHADER.replace("BLEND_MODE", "blend_add")
	var m := ShaderMaterial.new()
	m.shader = _shader_add if add else _shader_mix
	m.set_shader_parameter("height", HEIGHT)
	if add:
		m.set_shader_parameter("tint", Color(0.8, 1.0, 0.9, 0.5))
		m.set_shader_parameter("flow", 2.2)
	else:
		m.set_shader_parameter("tint", Color(0.82, 1.0, 0.9, 0.2))
	return m


## Faixa em espiral subindo de y0 a y1, colada no perfil do ciclone.
static func _helix(y0: float, y1: float, turns: float, phase: float, w0: float, w1: float, r_off: float) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLE_STRIP)
	var n := 44
	for i in n + 1:
		var s := float(i) / n
		var y := lerpf(y0, y1, s)
		var r := radius_at(y / HEIGHT) + r_off
		var a := phase + s * turns * TAU
		var p := Vector3(cos(a) * r, y, sin(a) * r)
		var w := lerpf(w0, w1, s)
		var alpha := pow(sin(PI * s), 0.6)
		var u := s * turns * 2.0
		st.set_color(Color(1, 1, 1, alpha))
		st.set_uv(Vector2(u, 0))
		st.add_vertex(p - Vector3(0, w * 0.5, 0))
		st.set_color(Color(1, 1, 1, alpha))
		st.set_uv(Vector2(u, 1))
		st.add_vertex(p + Vector3(0, w * 0.5, 0))
	return st.commit()


func _strand(mesh: ArrayMesh, m: ShaderMaterial, spin: float, alpha: float) -> void:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.extra_cull_margin = 2.0  # o shader mexe nos vertices
	add_child(mi)
	mi.set_instance_shader_parameter("spin_speed", spin)
	mi.set_instance_shader_parameter("alpha_k", alpha)


static func _build_helixes() -> void:
	for i in 8:
		_helixes.append(_helix(randf_range(0.0, 0.7), randf_range(2.9, HEIGHT), randf_range(1.5, 2.5), TAU * i / 8.0, randf_range(0.08, 0.14), randf_range(0.25, 0.42), randf_range(-0.1, 0.06)))
	for i in 7:
		_helixes.append(_helix(randf_range(0.0, 0.5), randf_range(3.2, HEIGHT), randf_range(2.0, 3.0), randf() * TAU, 0.025, 0.07, randf_range(-0.05, 0.08)))
	for i in 6:
		var y := randf_range(0.4, HEIGHT - 0.4)
		_helixes.append(_helix(y, y + randf_range(0.12, 0.3), randf_range(0.3, 0.55), randf() * TAU, 0.05, 0.1, randf_range(0.05, 0.25)))


func _build_spirals() -> void:
	if _helixes.is_empty():
		_build_helixes()
	mat_mix = _spiral_mat(false)
	mat_add = _spiral_mat(true)
	# correntes largas e suaves (o corpo do ciclone)
	for i in 8:
		_strand(_helixes[i], mat_mix, randf_range(6.5, 10.5), randf_range(0.65, 1.0))
	# filetes finos e claros (pressao, velocidade)
	for i in 7:
		_strand(_helixes[8 + i], mat_add, randf_range(9.5, 13.5), randf_range(0.7, 1.0))
	# rajadas curtas soltas em volta
	for i in 6:
		_strand(_helixes[15 + i], mat_add, randf_range(12.0, 16.0), randf_range(0.6, 0.95))


func _multimesh(mesh: Mesh, count: int) -> MultiMeshInstance3D:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.mesh = mesh
	mm.instance_count = count
	var mmi := MultiMeshInstance3D.new()
	mmi.multimesh = mm
	mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mmi.extra_cull_margin = 4.0
	add_child(mmi)
	return mmi


func _build_debris() -> void:
	# folhas
	var lq := QuadMesh.new()
	lq.size = Vector2(0.09, 0.09)
	var lm := StandardMaterial3D.new()
	lm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	lm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA_SCISSOR
	lm.alpha_scissor_threshold = 0.5
	lm.cull_mode = BaseMaterial3D.CULL_DISABLED
	lm.vertex_color_use_as_albedo = true
	lm.albedo_texture = WindBlade._leaf()
	lq.material = lm
	leaves = _multimesh(lq, 18)
	var leaf_cols := [Color(0.3, 0.46, 0.1), Color(0.55, 0.55, 0.15), Color(0.8, 0.5, 0.1), Color(0.5, 0.2, 0.06)]
	for i in 18:
		leaves.multimesh.set_instance_color(i, leaf_cols[i % leaf_cols.size()])
		_add_orbit(leaves.multimesh, i, 1.0)
	# lascas de madeira e pedrinhas
	var bm := BoxMesh.new()
	bm.size = Vector3(0.05, 0.016, 0.03)
	var cm := StandardMaterial3D.new()
	cm.vertex_color_use_as_albedo = true
	cm.roughness = 0.9
	bm.material = cm
	chips = _multimesh(bm, 10)
	for i in 10:
		chips.multimesh.set_instance_color(i, Color(0.32, 0.22, 0.14) if i % 2 == 0 else Color(0.36, 0.35, 0.33))
		_add_orbit(chips.multimesh, i, 0.8)
	# poeira sugada (mais na metade de baixo)
	var dq := QuadMesh.new()
	dq.size = Vector2(0.5, 0.5)
	var dm := StandardMaterial3D.new()
	dm.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	dm.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	dm.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	dm.billboard_keep_scale = true
	dm.vertex_color_use_as_albedo = true
	dm.albedo_texture = WindBlade._soft_tex()
	dq.material = dm
	motes = _multimesh(dq, 14)
	for i in 14:
		motes.multimesh.set_instance_color(i, Color(0.62, 0.56, 0.48, 0.13))
		_add_orbit(motes.multimesh, i, 0.55)


func _add_orbit(mm: MultiMesh, i: int, top: float) -> void:
	orbit.append([mm, i, randf() * TAU, randf() * HEIGHT * top, randf_range(0.65, 1.05), randf_range(0.8, 1.2), randf_range(0.9, 2.2), randf() * TAU, randf_range(0.7, 1.3), top])


func _update_debris(delta: float, spread: float, alpha: float) -> void:
	var grow := _form_k()
	for o in orbit:
		var mm: MultiMesh = o[0]
		var k: float = o[3] / HEIGHT
		# gira mais rapido embaixo, sobe e volta para a base
		o[2] += 9.0 * (1.35 - 0.55 * k) * float(o[5]) * delta
		o[3] += float(o[6]) * delta
		var top: float = o[9]
		if o[3] > HEIGHT * top and fade < 0.0:
			o[3] = randf_range(0.0, 0.3)
		o[7] += 7.0 * delta
		k = clampf(float(o[3]) / HEIGHT, 0.0, 1.2)
		var r := radius_at(k) * float(o[4]) * lerpf(0.3, 1.0, grow) * (1.0 + spread * 1.5)
		var a: float = o[2]
		var p := Vector3(cos(a) * r, float(o[3]) * lerpf(0.12, 1.0, grow) + spread * 1.5 * k, sin(a) * r)
		p.x += sin(t * 2.1 + k * 2.4) * 0.22 * k * k
		p.z += cos(t * 1.7 + k * 3.1) * 0.22 * k * k
		var b := Basis(Vector3(0.3, 1, 0.5).normalized(), float(o[7])).scaled(Vector3.ONE * float(o[8]) * maxf(alpha, 0.01))
		mm.set_instance_transform(o[1], Transform3D(b, p))


func _form_k() -> float:
	return ease(clampf(t / FORM, 0.0, 1.0), 0.4)


# ------------------------------------------------------------------ vida

func _physics_process(delta: float) -> void:
	t += delta
	for m in [mat_mix, mat_add]:
		m.set_shader_parameter("time_k", t)
	if fade >= 0.0:
		_fade_step(delta)
		return
	var form := _form_k()
	for m in [mat_mix, mat_add]:
		m.set_shader_parameter("form", form)
	light.light_energy = 0.55 * form
	sound.intensity = lerpf(0.3, 1.0, form)
	_advance(delta)
	_affect(delta)
	_update_debris(delta, 0.0, 1.0)
	if t >= LIFE:
		dissipate()


func _advance(delta: float) -> void:
	if blocked:
		return
	var step := dir * (TRAVEL / LIFE) * delta
	var from := global_position + Vector3(0, 1.0, 0)
	var q := PhysicsRayQueryParameters3D.create(from, from + dir * (TOP_RADIUS * 0.6) + step, 1)
	if not get_world_3d().direct_space_state.intersect_ray(q).is_empty():
		blocked = true  # parede: para de andar e continua girando
		return
	global_position += step
	global_position.y = lerpf(global_position.y, Ground.y(self, global_position, global_position.y), 0.35)
	travelled += step.length()


## Puxa, levanta, arrasta e machuca; chefes so perdem postura; desvia projeteis.
func _affect(delta: float) -> void:
	tick_t += delta
	var do_tick := tick_t >= TICK
	if do_tick:
		tick_t -= TICK
	var c := global_position
	for tg in targets:
		if not is_instance_valid(tg):
			continue
		var rel: Vector3 = (tg as Node3D).global_position - c
		rel.y = 0.0
		var d := rel.length()
		if tg is Enemy:
			var e: Enemy = tg
			if e.is_dead() or e.state == Enemy.State.SPAWN:
				continue
			if captured.has(e):
				if do_tick and e.state == Enemy.State.CYCLONE:
					e.cyclone_damage(TICK_DAMAGE)
				continue
			if e.data.get("boss", false):
				if d < TOP_RADIUS + 0.45:
					e.push = dir * 1.3  # aguenta, mas e arrastado um pouco
					if do_tick:
						e.cyclone_pressure(BOSS_TICK_DAMAGE, BOSS_POSTURE, -dir)
				continue
			if d < CAPTURE_RADIUS:
				if e.cyclone_capture(self, atan2(rel.z, rel.x), d):
					captured.append(e)
			elif d < PULL_RADIUS:
				var k := 1.0 - d / PULL_RADIUS
				var to_axis := -rel / maxf(d, 0.01)
				e.push = to_axis * (2.2 + 6.0 * k) + dir * (TRAVEL / LIFE) * k
		elif d < TOP_RADIUS and do_tick and tg.has_method("hit"):
			tg.hit(rel.normalized() if d > 0.05 else dir, 0.25)  # boneco de treino balanca
	for pr in get_tree().get_nodes_in_group(GROUP_PROJECTILE):
		var n := pr as Node3D
		if n == null or n.get_meta("desviado", false):
			continue
		var pp := n.global_position - c
		var hd := Vector2(pp.x, pp.z).length()
		if hd < DEFLECT_RADIUS and pp.y > -0.2 and pp.y < HEIGHT and n.has_method("deflect"):
			var out := Vector3(pp.x, 0, pp.z).normalized() if hd > 0.05 else dir
			# o vento joga o projetil de lado e para cima, girando junto
			n.deflect(out.cross(Vector3.UP) * 7.0 + out * 4.0 + Vector3.UP * 4.0)
			n.set_meta("desviado", true)
			deflected += 1
			FxBurst.spawn(get_parent(), "spark", n.global_position, Color(0.85, 1.0, 0.9), 0.5)


func dissipate() -> void:
	if fade >= 0.0:
		return
	fade = 0.0
	base_dust.emitting = false
	# arremessa quem estava preso, para fora e para a frente
	for e in captured:
		if is_instance_valid(e) and e.state == Enemy.State.CYCLONE:
			var out: Vector3 = e.global_position - global_position
			out.y = 0.0
			out = out.normalized() if out.length() > 0.05 else dir
			e.cyclone_release(out * 5.0 + dir * 2.5 + Vector3.UP * 3.8)
			e.cyclone_damage(FLING_DAMAGE)
			flung.emit(e, FLING_DAMAGE / Enemy.DAMAGE_PER_POWER)
	captured.clear()
	WindBlade.dust_puff(get_parent(), global_position, 5)


func _fade_step(delta: float) -> void:
	fade += delta
	var k := clampf(1.0 - fade / FADE, 0.0, 1.0)
	var spread := 1.0 - k
	for m in [mat_mix, mat_add]:
		m.set_shader_parameter("fade", k * k)
		m.set_shader_parameter("spread", spread)
	light.light_energy = 0.55 * k
	sound.intensity = k
	_update_debris(delta, spread, k)
	if fade > FADE + 0.9:  # espera a poeira assentar
		queue_free()


func _exit_tree() -> void:
	# seguranca: ninguem fica preso no ar se o ciclone sumir
	for e in captured:
		if is_instance_valid(e) and e.state == Enemy.State.CYCLONE:
			e.cyclone_release(Vector3.UP)
	captured.clear()


# ------------------------------------------------------------------ concentracao

## Vento se juntando na katana antes do corte: pontos de ar espiralando para
## a lamina e um brilho fino ao longo dela.
class Charge extends Node3D:
	var player: Player
	var t := 0.0
	var out := -1.0
	var dots: MultiMeshInstance3D
	var info: Array = []  # [u, raio, angulo, velocidade, deslocamento]
	var aura: MeshInstance3D
	var aura_mat: StandardMaterial3D

	func _ready() -> void:
		top_level = true
		var q := QuadMesh.new()
		q.size = Vector2(0.08, 0.08)
		var m := StandardMaterial3D.new()
		m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
		m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
		m.billboard_keep_scale = true
		m.vertex_color_use_as_albedo = true
		m.albedo_texture = WindBlade._soft_tex()
		q.material = m
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.use_colors = true
		mm.mesh = q
		mm.instance_count = 24
		dots = MultiMeshInstance3D.new()
		dots.multimesh = mm
		dots.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		dots.extra_cull_margin = 3.0
		add_child(dots)
		for i in 24:
			info.append([randf(), randf_range(0.35, 0.8), randf() * TAU, randf_range(1.4, 2.6), randf()])
		var cyl := CylinderMesh.new()
		cyl.top_radius = 0.035
		cyl.bottom_radius = 0.035
		cyl.height = 1.0
		cyl.radial_segments = 8
		cyl.rings = 1
		aura_mat = StandardMaterial3D.new()
		aura_mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
		aura_mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		aura_mat.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
		aura_mat.albedo_color = Color(0.75, 1.0, 0.85, 0.0)
		cyl.material = aura_mat
		aura = MeshInstance3D.new()
		aura.mesh = cyl
		aura.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(aura)

	func _process(delta: float) -> void:
		t += delta
		if not is_instance_valid(player):
			queue_free()
			return
		if out < 0.0 and (player.state != Player.State.CYCLONE or player.cyclone_fired):
			out = 0.0
		var a := 1.0
		if out >= 0.0:
			out += delta
			a = clampf(1.0 - out / 0.15, 0.0, 1.0)
			if out > 0.15:
				queue_free()
				return
		var base := player.samurai.blade_base()
		var tip := player.samurai.blade_tip()
		var axis := (tip - base)
		var blen := maxf(axis.length(), 0.01)
		var ay := axis / blen
		var ax := ay.cross(Vector3.UP).normalized() if absf(ay.y) < 0.95 else Vector3.RIGHT
		var az := ax.cross(ay).normalized()
		var grow := clampf(t / 0.3, 0.0, 1.0)
		for i in info.size():
			var d: Array = info[i]
			var k := fmod(t * float(d[3]) + float(d[4]), 1.0)  # 0 = longe, 1 = chegou na lamina
			var r := float(d[1]) * (1.0 - k)
			var ang := float(d[2]) + k * 5.0
			var p := base.lerp(tip, float(d[0])) + (ax * cos(ang) + az * sin(ang)) * r
			var s := (0.5 + 0.8 * k) * grow
			dots.multimesh.set_instance_transform(i, Transform3D(Basis().scaled(Vector3.ONE * maxf(s, 0.01)), p))
			dots.multimesh.set_instance_color(i, Color(0.8, 1.0, 0.88, 0.55 * a * sin(k * PI)))
		# brilho ao longo da lamina
		var pulse := 1.0 + 0.35 * sin(t * 26.0)
		aura.global_transform = Transform3D(Basis(ax * pulse, ay * blen, az * pulse), (base + tip) * 0.5)
		aura_mat.albedo_color.a = 0.45 * a * grow


# ------------------------------------------------------------------ som

## Ventania gerada por codigo: ruido grave (rugido), assobio que muda de tom
## e rajadas. Montada uma vez so, fora da linha principal, e tocada em loop;
## intensity (0..1) controla o volume.
class WindSound extends AudioStreamPlayer3D:
	const RATE := 22050
	const SECONDS := 3.0
	const VOLUME := -5.0
	static var _wav: AudioStreamWAV
	static var _task := -1

	var intensity := 0.0
	var env := 0.0

	static func prepare() -> void:
		if _wav == null and _task < 0:
			_task = WorkerThreadPool.add_task(_render)

	static func finish() -> void:
		prepare()
		if _task >= 0:
			WorkerThreadPool.wait_for_task_completion(_task)
			_task = -1

	static func _render() -> void:
		var n := int(RATE * SECONDS)
		var tail := int(RATE * 0.3)  # sobra que emenda o fim no comeco
		var buf := PackedFloat32Array()
		buf.resize(n + tail)
		var rng := RandomNumberGenerator.new()
		rng.seed = 11
		var lp1 := 0.0
		var lp2 := 0.0
		var low := 0.0
		var band := 0.0
		for i in n + tail:
			var st := float(i) / RATE
			var noise := rng.randf() * 2.0 - 1.0
			lp1 += (noise - lp1) * 0.09
			lp2 += (lp1 - lp2) * 0.025
			# filtro ressonante com frequencia variando: o "uivo" do vento
			var fc := 420.0 + 260.0 * sin(st * 2.9) + 180.0 * sin(st * 7.7)
			var f := 2.0 * sin(PI * fc / RATE)
			var high := noise - low - 0.12 * band
			band += f * high
			low += f * band
			var gust := 0.7 + 0.3 * sin(st * 5.3) * sin(st * 1.9)
			buf[i] = clampf((lp1 * 1.4 + lp2 * 3.0 + band * 0.22) * gust, -1.0, 1.0)
		var data := PackedByteArray()
		data.resize(n * 2)
		for i in n:
			var v := buf[i]
			if i < tail:
				var k := float(i) / tail
				v = v * sqrt(k) + buf[n + i] * sqrt(1.0 - k)
			data.encode_s16(i * 2, int(clampf(v, -1.0, 1.0) * 32767.0))
		var w := AudioStreamWAV.new()
		w.format = AudioStreamWAV.FORMAT_16_BITS
		w.mix_rate = RATE
		w.loop_mode = AudioStreamWAV.LOOP_FORWARD
		w.loop_end = n
		w.data = data
		_wav = w

	func _ready() -> void:
		finish()
		stream = _wav
		unit_size = 6.0
		max_db = 0.0
		volume_db = -60.0
		play(randf() * SECONDS)

	func _process(delta: float) -> void:
		env = lerpf(env, intensity, 1.0 - exp(-delta * 17.6))
		volume_db = VOLUME + linear_to_db(maxf(env, 0.001))
