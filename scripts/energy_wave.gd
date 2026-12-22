class_name EnergyWave
extends Node3D
## Corte de energia da katana amaldicoada: meia-lua vermelha que voa para a
## frente e acerta os bonecos no caminho.

signal hit_target(target: Node, strength: float)

const SPEED := 15.0
const RANGE := 11.0

var dir := Vector3.FORWARD
var power := 2.0
var size := 1.0
var targets: Array = []
var travelled := 0.0
var fade := -1.0
var hit_done := {}
var mat_outer: StandardMaterial3D
var mat_core: StandardMaterial3D
var light: OmniLight3D


func setup(origin: Vector3, direction: Vector3, strength: float, scale_k: float, list: Array) -> void:
	position = origin
	dir = Vector3(direction.x, 0, direction.z).normalized()
	power = strength
	size = scale_k
	targets = list


func _ready() -> void:
	top_level = true
	basis = Basis.looking_at(-dir, Vector3.UP)  # +Z local aponta para onde voa
	rotate_object_local(Vector3.BACK, deg_to_rad(-35.0))  # diagonal, como um corte
	mat_outer = _mat(Color(1.0, 0.12, 0.06, 0.9))
	mat_core = _mat(Color(1.0, 0.75, 0.6, 1.0))
	add_child(_arc(0.95 * size, 0.30 * size, mat_outer))
	add_child(_arc(1.02 * size, 0.11 * size, mat_core))
	light = OmniLight3D.new()
	light.light_color = Color(1.0, 0.2, 0.1)
	light.light_energy = 2.5
	light.omni_range = 4.0
	add_child(light)


func _mat(c: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.vertex_color_use_as_albedo = true
	m.albedo_color = c
	return m


## Meia-lua em pe, de frente para quem olha de tras (plano XY local),
## com as pontas puxadas para tras (-Z) para ter volume.
func _arc(radius: float, thick: float, m: Material) -> MeshInstance3D:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLE_STRIP)
	var n := 24
	for i in n + 1:
		var f := float(i) / n
		var a := deg_to_rad(lerpf(-80.0, 80.0, f))
		var w := sin(f * PI)  # fina nas pontas, grossa no meio
		var c := Color(1, 1, 1, w)
		var back := (cos(a) - 1.0) * radius * 0.8
		var out := Vector3(sin(a) * radius, (cos(a) - 0.7) * radius, back)
		var r2 := radius - thick * w
		var inn := Vector3(sin(a) * r2, (cos(a) - 0.7) * r2 - thick * 0.15 * w, back)
		st.set_color(c)
		st.add_vertex(out)
		st.set_color(Color(1, 1, 1, 0))
		st.add_vertex(inn)
	var mi := MeshInstance3D.new()
	mi.mesh = st.commit()
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	return mi


func _physics_process(delta: float) -> void:
	if fade >= 0.0:
		fade += delta
		var a := clampf(1.0 - fade / 0.18, 0.0, 1.0)
		scale = Vector3.ONE * (1.0 + fade * 2.0)
		light.light_energy = 2.5 * a
		mat_outer.albedo_color.a = 0.9 * a
		mat_core.albedo_color.a = a
		if fade > 0.18:
			queue_free()
		return
	var prev := position
	var step := dir * SPEED * delta
	# parede ou barranco: o corte se desfaz
	var q := PhysicsRayQueryParameters3D.create(position, position + step + dir * 0.35, 1)
	var wall := not get_world_3d().direct_space_state.intersect_ray(q).is_empty()
	position += step
	position.y = lerpf(position.y, Ground.y(self, position, position.y - 1.05) + 1.05, 0.5)
	travelled += step.length()
	_check(prev, position)
	if travelled > RANGE or wall:
		fade = 0.0


func _check(a: Vector3, b: Vector3) -> void:
	var reach := 0.25 + 0.85 * size  # meia largura da meia-lua
	for t in targets:
		if hit_done.has(t) or not is_instance_valid(t):
			continue
		var p: Vector3 = (t as Node3D).global_position
		var q := Geometry3D.get_closest_point_to_segment(Vector3(p.x, 0, p.z), Vector3(a.x, 0, a.z), Vector3(b.x, 0, b.z))
		if q.distance_to(Vector3(p.x, 0, p.z)) < reach:
			hit_done[t] = true
			if t.hit(dir, power):
				hit_target.emit(t, power)
