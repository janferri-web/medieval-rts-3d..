class_name SwordTrail
extends MeshInstance3D
## Rastro da lamina: fita que segue a base e a ponta da katana e some aos poucos.

const MAX_POINTS := 14
const LIFE := 0.16

var points: Array = []  # [base, ponta, idade]
var emitting := false
var color_base := Color(1.0, 0.15, 0.08)  # vermelho da katana; muda na Kamaitachi
var color_tip := Color(1.0, 0.35, 0.2)
var imesh := ImmediateMesh.new()


func _ready() -> void:
	mesh = imesh
	top_level = true
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.vertex_color_use_as_albedo = true
	m.no_depth_test = false
	material_override = m


func add_sample(base: Vector3, tip: Vector3) -> void:
	if emitting:
		points.push_front([base, tip, 0.0])
		if points.size() > MAX_POINTS:
			points.pop_back()


func _process(delta: float) -> void:
	for p in points:
		p[2] += delta
	while points.size() > 0 and points.back()[2] > LIFE:
		points.pop_back()
	imesh.clear_surfaces()
	if points.size() < 2:
		return
	global_transform = Transform3D.IDENTITY
	imesh.surface_begin(Mesh.PRIMITIVE_TRIANGLE_STRIP)
	for i in points.size():
		var p: Array = points[i]
		var a := clampf(1.0 - p[2] / LIFE, 0.0, 1.0) * (1.0 - float(i) / points.size())
		imesh.surface_set_color(Color(color_base, 0.0))
		imesh.surface_add_vertex(p[0])
		imesh.surface_set_color(Color(color_tip, a * 0.9))
		imesh.surface_add_vertex(p[1])
	imesh.surface_end()
