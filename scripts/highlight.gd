class_name Highlight
extends Node3D
## Contorno fino em volta do achado quando o samurai chega perto; mais forte
## quando ja da para pegar. Sem luz e sem particulas.
## O objeto marca o estencil; o contorno e o mesmo objeto um pouco maior,
## desenhado so fora da marca.

const COLOR := Color(0.72, 0.84, 1.0)
const FAR := 13.0  # comeca a aparecer (m)

const MARK := "shader_type spatial;
render_mode unshaded, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
stencil_mode write, compare_always, 1;
void vertex() {  // um fio mais perto da camera, no mesmo lugar da tela: cobre o objeto todo
	vec4 v = vec4((MODELVIEW_MATRIX * vec4(VERTEX, 1.0)).xyz * 0.985, 1.0);
	POSITION = PROJECTION_MATRIX * v;
}
void fragment() { ALBEDO = vec3(0.0); ALPHA = 0.0; }"

const EDGE := "shader_type spatial;
render_mode unshaded, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
stencil_mode read, compare_not_equal, 1;
uniform vec3 color : source_color;
uniform float reach = 13.0;
instance uniform float near = 0.0;
varying float show;
void vertex() {
	float d = distance(CAMERA_POSITION_WORLD, MODEL_MATRIX[3].xyz);
	show = 1.0 - smoothstep(reach * 0.65, reach, d);
	vec4 c = PROJECTION_MATRIX * (MODELVIEW_MATRIX * vec4(VERTEX, 1.0));
	vec2 n = (PROJECTION_MATRIX * vec4(mat3(MODELVIEW_MATRIX) * NORMAL, 0.0)).xy;
	n.x *= VIEWPORT_SIZE.x / VIEWPORT_SIZE.y;
	n = normalize(n + vec2(1e-5));
	n.x *= VIEWPORT_SIZE.y / VIEWPORT_SIZE.x;
	c.xy += n * c.w * mix(0.0036, 0.0052, near);  // largura fixa na tela
	POSITION = c;
}
void fragment() { ALBEDO = color; ALPHA = show * mix(0.45, 0.85, near); }"

static var _mark: ShaderMaterial
static var _edge: ShaderMaterial
static var _hulls := {}  # malha -> malha com normais suaves

var parts: Array[MeshInstance3D] = []


static func _mat(code: String, order: int) -> ShaderMaterial:
	var m := ShaderMaterial.new()
	m.shader = Shader.new()
	m.shader.code = code
	m.render_priority = order
	return m


## key identifica a forma: achados iguais dividem a mesma malha.
static func attach(l: Node3D, key: String) -> Highlight:
	if _mark == null:
		_mark = _mat(MARK, 1)
		_edge = _mat(EDGE, 2)
		_edge.set_shader_parameter("color", COLOR)
		_edge.set_shader_parameter("reach", FAR)
		_mark.next_pass = _edge
	var h := Highlight.new()
	var i := 0
	for mi: MeshInstance3D in l.find_children("*", "MeshInstance3D", true, false):
		var k := "%s %d" % [key, i]
		i += 1
		if not _hulls.has(k):
			_hulls[k] = hull(mi.mesh)
		var o := MeshInstance3D.new()
		o.mesh = _hulls[k]
		o.material_override = _mark
		o.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		o.visibility_range_end = FAR + 4.0
		mi.add_child(o)  # acompanha a tampa do bau
		h.parts.append(o)
	l.add_child(h)
	return h


## Junta os vertices do mesmo lugar e tira a media das normais, para o
## contorno nao abrir nas quinas. Folha fina (normais opostas): aponta para fora.
static func hull(m: Mesh) -> ArrayMesh:
	var spots := {}
	var where: PackedVector3Array = []
	var sums: PackedVector3Array = []
	var idx: PackedInt32Array = []
	for f in m.get_surface_count():
		var src := m.surface_get_arrays(f)
		var vs: PackedVector3Array = src[Mesh.ARRAY_VERTEX]
		var ns: PackedVector3Array = src[Mesh.ARRAY_NORMAL]
		var order: PackedInt32Array = src[Mesh.ARRAY_INDEX] if src[Mesh.ARRAY_INDEX] else PackedInt32Array(range(vs.size()))
		for q in order:
			var p := vs[q].snappedf(0.0001)
			if not spots.has(p):
				spots[p] = where.size()
				where.append(vs[q])
				sums.append(Vector3.ZERO)
			sums[spots[p]] += ns[q]
			idx.append(spots[p])
	var mid := m.get_aabb().get_center()
	for i in where.size():
		sums[i] = sums[i].normalized() if sums[i].length() > 0.3 else (where[i] - mid).normalized()
	var a := []
	a.resize(Mesh.ARRAY_MAX)
	a[Mesh.ARRAY_VERTEX] = where
	a[Mesh.ARRAY_NORMAL] = sums
	a[Mesh.ARRAY_INDEX] = idx
	var out := ArrayMesh.new()
	out.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
	return out


func set_near(on: bool) -> void:
	for o in parts:
		o.set_instance_shader_parameter("near", 1.0 if on else 0.0)


func light(on: bool) -> void:
	visible = on
	for o in parts:
		o.visible = on
