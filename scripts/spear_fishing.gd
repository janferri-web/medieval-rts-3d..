class_name SpearFishing
extends Node3D
## Pesca com lanca, mergulhado. Segurar □ mira no peixe mais perto (e nada
## devagar, sem assustar); soltar da a estocada. O peixe so conta quando o
## samurai volta a tona; se o folego acabar antes, ele escapa.

signal sounded(id: String, at: Vector3, db: float, pitch: float)
signal speared(fish: FishSchool.Fish)
signal missed
signal landed(what: String, amount: int, heal: float)
signal fighting
signal broke_free
signal lost

enum Phase { CARRY, AIM, STRIKE, BACK, FIGHT }

const LOOK := 5.0  # ate onde mira
const REACH := 1.95  # do peito a ponta, ja contando o impulso
const WIND := 0.26  # tempo de armar
const STAB := 0.09
const HOLD := 0.12
const RETURN := 0.42
const LUNGE := 3.4  # impulso do corpo (m/s)
const MAX_BAG := 3
const GRIP_TAP := 0.115  # cada toque no □
const GRIP_LOSS := 0.34  # por segundo

var player: Player
var spear: FishingSpear
var phase := Phase.CARRY
var t := 0.0
var on := false  # mergulhado, com a lanca na mao
var target: FishSchool.Fish
var aim := Vector3.FORWARD
var stuck: FishSchool.Fish  # na ponta da lanca
var stuck_t := 0.0
var bleed := false  # falta soltar a nuvem
var bag: Array[String] = []
var armed := false
var point := Vector3.ZERO  # onde a ponta tem de chegar
var done := false
var mark: MeshInstance3D
var grip := 0.0  # briga: 1 segurou, 0 escapou
var drag := Vector3.ZERO  # para onde o peixe forte puxa
var breath_fx: CPUParticles3D
var puff := 0.6


static func start(p: Player) -> SpearFishing:
	var s := SpearFishing.new()
	s.player = p
	p.add_child(s)
	s.spear = FishingSpear.wear(p.samurai)
	return s


func _ready() -> void:
	mark = MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2.ONE * 0.62
	mark.mesh = q
	var m := ShaderMaterial.new()
	m.shader = SpiderPowers._shader("""
shader_type spatial;
render_mode unshaded, depth_test_disabled, shadows_disabled, cull_disabled;
uniform float near = 0.0;
uniform float alarm = 0.0;
uniform float grip = -1.0;
void vertex() {
	MODELVIEW_MATRIX = VIEW_MATRIX * mat4(INV_VIEW_MATRIX[0], INV_VIEW_MATRIX[1], INV_VIEW_MATRIX[2], MODEL_MATRIX[3]);
}
void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float r = length(p);
	float gap = smoothstep(0.15, 0.3, abs(sin(atan(p.y, p.x) * 2.0 + 0.785)));
	ALBEDO = mix(vec3(0.75, 0.85, 0.9), vec3(1.0, 0.72, 0.25), near);
	ALPHA = smoothstep(0.09, 0.03, abs(r - mix(0.86, 0.66, near))) * mix(gap, 1.0, near) * mix(0.45, 0.95, near);
	// arco de fora: vermelho = desconfianca do peixe; verde = forca na briga
	float turn = fract(atan(p.x, p.y) / 6.28318 + 1.0);
	float level = grip >= 0.0 ? grip : alarm;
	float band = smoothstep(0.1, 0.04, abs(r - 0.88)) * step(turn, level);
	if (grip >= 0.0) { ALPHA = max(0.25 * smoothstep(0.1, 0.04, abs(r - 0.88)), 0.0); ALBEDO = vec3(0.8); }
	ALBEDO = mix(ALBEDO, grip >= 0.0 ? mix(vec3(1.0, 0.25, 0.1), vec3(0.45, 1.0, 0.4), grip) : vec3(1.0, 0.2, 0.08), band);
	ALPHA = max(ALPHA, band * 0.95);
}
""")
	mark.material_override = m
	mark.top_level = true
	mark.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mark.visible = false
	add_child(mark)
	breath_fx = _bubbles()
	add_child(breath_fx)


## Ar que sai da boca enquanto mergulha.
func _bubbles() -> CPUParticles3D:
	var c := CPUParticles3D.new()
	var q := QuadMesh.new()
	q.size = Vector2.ONE * 0.045
	c.mesh = q
	c.material_override = _soft(Color(0.8, 0.93, 1.0, 0.38))
	c.amount = 14
	c.lifetime = 2.2
	c.local_coords = false
	c.emitting = false
	c.one_shot = true
	c.explosiveness = 1.0
	c.lifetime_randomness = 0.5
	c.direction = Vector3.UP
	c.spread = 35.0
	c.gravity = Vector3(0, 0.9, 0)
	c.initial_velocity_min = 0.05
	c.initial_velocity_max = 0.9
	c.scale_amount_min = 0.35
	c.scale_amount_max = 1.0
	c.emission_shape = CPUParticles3D.EMISSION_SHAPE_SPHERE
	c.emission_sphere_radius = 0.09
	c.top_level = true
	return c


static func _soft(col: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.vertex_color_use_as_albedo = true
	m.albedo_texture = FxBurst._soft_dot()
	m.albedo_color = col
	return m


func chest() -> Vector3:
	return player.global_position + Vector3(0, 0.8, 0)


func busy() -> bool:
	return on and phase != Phase.CARRY


func in_reach() -> bool:
	return is_instance_valid(target) and target.global_position.distance_to(chest()) < REACH


func _school_of(f: FishSchool.Fish) -> FishSchool:
	return f.get_parent() as FishSchool


## Chamado a cada quadro de nado. held = □ apertado; tap = apertou agora.
func step(delta: float, deep: bool, held: bool, tap: bool) -> void:
	if deep != on:
		on = deep
		spear.show_spear(on)
		phase = Phase.CARRY
		t = 0.0
		aim = player.forward()
	_tend(delta)
	# solta o ar em golfadas
	puff -= delta
	if on:
		var sk := player.samurai.skeleton
		breath_fx.global_position = sk.global_transform * sk.get_bone_global_pose(sk.find_bone("Head")) * Vector3(0, 0.06, 0.13)
		if puff <= 0.0:
			puff = randf_range(2.4, 3.6)
			breath_fx.restart()
	if not on:
		mark.visible = false
		return
	t += delta
	spear.brace = move_toward(spear.brace, 1.0 if phase == Phase.FIGHT else 0.0, delta * 5.0)
	var ahead := player.forward()
	match phase:
		Phase.CARRY:
			target = null
			armed = armed or tap
			spear.wind = move_toward(spear.wind, 0.0, delta * 4.0)
			spear.thrust = move_toward(spear.thrust, 0.0, delta * 4.0)
			aim = aim.lerp(_level(ahead), clampf(delta * 6.0, 0.0, 1.0)).normalized()
			if (held or armed) and stuck == null:
				armed = false
				if bag.size() >= MAX_BAG:
					return
				phase = Phase.AIM
				t = 0.0
		Phase.AIM:
			_seek(ahead)
			var to := (target.global_position - chest()).normalized() if target else _level(ahead)
			aim = aim.lerp(to, clampf(delta * 9.0, 0.0, 1.0)).normalized()
			spear.wind = smoothstep(0.0, 1.0, minf(t / WIND, 1.0))
			if not held and t >= WIND:
				phase = Phase.STRIKE
				t = 0.0
				done = false
				if target:
					aim = to
				point = target.global_position if target else chest() + aim * REACH
				sounded.emit("estocada", chest() + aim, 0.0, 1.0)
		Phase.STRIKE:
			var k := clampf(t / STAB, 0.0, 1.0)
			spear.thrust = 1.0 - pow(1.0 - k, 2.0)
			if not done and k > 0.35:
				_pierce()
			if bleed and t > STAB:  # a ponta chegou ao fim
				bleed = false
				_cloud(spear.tip.global_position)
			if t > STAB + HOLD:
				if not done:
					_miss()
				phase = Phase.BACK
				t = 0.0
				if stuck and float(FishSchool.SPECIES[stuck.kind]["fight"]) > 0.0:
					phase = Phase.FIGHT
					grip = 0.45
					drag = aim
					fighting.emit()
		Phase.FIGHT:
			_struggle(delta, tap)
		Phase.BACK:
			var k := smoothstep(0.0, 1.0, minf(t / RETURN, 1.0))
			spear.thrust = 1.0 - k
			spear.wind = 1.0 - k
			if t >= RETURN:
				phase = Phase.CARRY
				armed = false
	# a mao fica abaixo do peito: na estocada a haste converge para o peixe
	var line := aim
	if phase == Phase.STRIKE and done and t > STAB:
		line = spear.aim  # cravou: a haste fica firme
	elif phase == Phase.STRIKE:
		line = (point - spear.hold.global_position).normalized()
		if line.dot(aim) < 0.7:  # ja passou do ponto
			line = spear.aim
	spear.aim = spear.aim.lerp(line, clampf(delta * 30.0, 0.0, 1.0)).normalized()
	mark.visible = phase == Phase.AIM and target != null
	if phase == Phase.FIGHT and stuck:
		mark.visible = true
		mark.global_position = stuck.global_position
		mark.scale = Vector3.ONE * 2.0
		mark.material_override.set_shader_parameter("grip", grip)
	elif mark.visible:
		mark.scale = Vector3.ONE * clampf(target.size * 1.9, 0.75, 2.0)
		mark.material_override.set_shader_parameter("grip", -1.0)
		mark.material_override.set_shader_parameter("alarm", target.alarm)
		mark.global_position = target.global_position
		mark.material_override.set_shader_parameter("near", 1.0 if in_reach() else 0.0)


## Direcao de quem nada, com a inclinacao do corpo.
func _level(ahead: Vector3) -> Vector3:
	var pitch: float = player._swim_pitch if player.loco_anim == "Mergulho" else 0.0
	return (ahead * cos(pitch) - Vector3.UP * sin(pitch)).normalized()


func _seek(ahead: Vector3) -> void:
	if is_instance_valid(target) and not target.caught and target.fear <= 0.0 and target.global_position.distance_to(chest()) < LOOK + 0.6:
		return
	target = null
	for s: FishSchool in get_tree().get_nodes_in_group("cardume"):
		var f := s.nearest(chest(), ahead, LOOK, 0.25)
		if f and (target == null or f.global_position.distance_to(chest()) < target.global_position.distance_to(chest())):
			target = f


func _pierce() -> void:
	var from := chest()
	var best: FishSchool.Fish = null
	var near := INF
	for s: FishSchool in get_tree().get_nodes_in_group("cardume"):
		for f in s.fishes:
			var p := Geometry3D.get_closest_point_to_segment(f.global_position, from, from + aim * REACH)
			var d := f.global_position.distance_to(p)
			if d < (0.13 + 0.3 * f.size) * (0.35 if f.fear > 0.0 else 1.0) and from.distance_to(p) < near and from.distance_to(p) > 0.35:
				near = from.distance_to(p)
				best = f
	if best == null:
		return
	done = true
	var school := _school_of(best)
	var at := best.global_position
	school.take(best)
	best.reparent(spear.tip)
	# atravessado de lado na lanca, a cabeca para um lado
	best.transform = Transform3D(Basis(Vector3.UP, PI / 2.0) * Basis(Vector3.BACK, PI / 2.0), Vector3(0, -0.02, 0))
	stuck = best
	stuck_t = 0.0
	target = null
	school.startle(at, 5.0)
	sounded.emit("fisgou", at, 0.0, 1.0)
	bleed = true
	if float(FishSchool.SPECIES[best.kind]["fight"]) <= 0.0:
		speared.emit(best)
	if OS.has_feature("mobile"):
		Input.vibrate_handheld(70)


## Peixe forte: ele arrasta o samurai; toques seguidos no □ seguram.
func _struggle(delta: float, tap: bool) -> void:
	if stuck == null:
		phase = Phase.BACK
		t = 0.0
		return
	if tap:
		grip += GRIP_TAP
		if OS.has_feature("mobile"):
			Input.vibrate_handheld(20)
	grip -= GRIP_LOSS * delta
	# puxa de um lado para o outro, em trancos
	var side := Vector3.UP.cross(aim).normalized()
	drag = (aim * 0.5 + side * sin(t * 3.1) * 1.3 + Vector3.UP * sin(t * 2.3) * 0.5) * (1.1 + 0.6 * sin(t * 9.0))
	aim = (aim + side * sin(t * 3.1) * delta * 1.1).normalized()
	spear.thrust = 0.0
	spear.brace = minf(spear.brace, 0.93 + 0.07 * sin(t * 13.0))  # trancos nos bracos
	spear.wind = 0.0
	stuck_t = 0.0
	if grip >= 1.0:
		phase = Phase.BACK
		t = RETURN * 0.4
		sounded.emit("fisgou", stuck.global_position, 0.0, 0.8)
		speared.emit(stuck)
	elif grip <= 0.0:
		_cloud(stuck.global_position)
		stuck.queue_free()
		stuck = null
		phase = Phase.BACK
		t = RETURN * 0.4
		sounded.emit("splash", chest(), -8.0, 0.7)
		broke_free.emit()


func _miss() -> void:
	done = true
	for s: FishSchool in get_tree().get_nodes_in_group("cardume"):
		s.startle(chest() + aim * 1.4, 3.6)
	missed.emit()


## O peixe se debate na ponta e vai para a cinta; na tona, conta.
func _tend(delta: float) -> void:
	if stuck:
		stuck_t += delta
		if phase == Phase.FIGHT and not on:
			stuck.queue_free()
			stuck = null
			return
		stuck.swim(delta, clampf(3.2 - stuck_t * 1.6, 0.3, 3.2))
		if stuck_t > 1.6 or not on:
			bag.append(stuck.kind)
			stuck.queue_free()
			stuck = null
			sounded.emit("cloth", chest(), 0.0, 0.7)
	if bag.is_empty() and stuck == null:
		return
	if player.breath <= 0.0:
		drop()
		lost.emit()
	elif not player.diving and not bag.is_empty():
		var heal := 0.0
		var many := {}
		for k in bag:
			heal += float(FishSchool.SPECIES[k]["heal"])
			many[k] = int(many.get(k, 0)) + 1
		var n := bag.size()
		bag.clear()
		player._set_hp(player.hp + heal)
		sounded.emit("splash", chest(), -6.0, 1.3)
		var what := PackedStringArray()
		for k: String in many:
			what.append(String(FishSchool.SPECIES[k]["name"]) + (" x%d" % many[k] if many[k] > 1 else ""))
		landed.emit(" + ".join(what), n, heal)


func drop() -> void:
	bag.clear()
	if is_instance_valid(stuck):
		stuck.queue_free()
	stuck = null


## Saiu da agua (ou morreu): guarda a lanca.
func leave() -> void:
	if player.is_dead():
		drop()
	on = false
	breath_fx.emitting = false
	phase = Phase.CARRY
	target = null
	armed = false
	spear.show_spear(false)
	mark.visible = false


## Nuvem escura que se espalha e some, com bolhas.
func _cloud(at: Vector3) -> void:
	for kind in 2:
		var c := CPUParticles3D.new()
		var q := QuadMesh.new()
		q.size = Vector2.ONE * (0.26 if kind == 0 else 0.035)
		c.mesh = q
		var m := _soft(Color(0.36, 0.04, 0.04, 0.2) if kind == 0 else Color(0.75, 0.9, 0.95, 0.7))
		c.material_override = m
		c.one_shot = true
		c.explosiveness = 1.0  # as que ainda nao sairam apareceriam pretas
		c.amount = 8 if kind == 0 else 16
		c.lifetime = 1.8 if kind == 0 else 1.2
		c.spread = 180.0
		c.initial_velocity_min = 0.1
		c.initial_velocity_max = 0.35 if kind == 0 else 0.7
		c.gravity = Vector3(0, 0.05 if kind == 0 else 1.6, 0)
		c.damping_min = 0.3
		c.damping_max = 0.5
		var g := Gradient.new()
		g.colors = PackedColorArray([Color(1, 1, 1, 1), Color(1, 1, 1, 0)])
		c.color_ramp = g
		player.get_parent().add_child(c)
		c.global_position = at
		c.restart()
		get_tree().create_timer(2.4, false).timeout.connect(c.queue_free)
