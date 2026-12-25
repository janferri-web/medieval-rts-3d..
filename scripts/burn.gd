class_name Burn
extends Node3D
## Fogo no corpo do inimigo: queima por alguns segundos depois da flecha.

const TIME := 4.0
const DAMAGE := 6.0  # por segundo

var foe: Enemy
var t := 0.0
var tick := 0.0
var light: OmniLight3D
static var _mesh: ArrayMesh


static func start(e: Enemy) -> void:
	var b := e.get_node_or_null("Fogo") as Burn
	if b:
		b.t = 0.0  # mais lenha
		return
	b = Burn.new()
	b.name = "Fogo"
	b.foe = e
	e.add_child(b)


## Uma chama das tochas (a mesma forma e o mesmo shader).
static func flame(size: float) -> MeshInstance3D:
	if _mesh == null:
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		for h: Array in [[1.5, 1.5, -0.4, 1.0], [0.62, 1.05, -0.08, 0.0]]:
			var c := [Vector3(-h[0] / 2, h[2], 0), Vector3(h[0] / 2, h[2], 0), Vector3(h[0] / 2, h[2] + h[1], 0), Vector3(-h[0] / 2, h[2] + h[1], 0)]
			var u := [Vector2(0, 1), Vector2(1, 1), Vector2(1, 0), Vector2(0, 0)]
			for i: int in [0, 1, 2, 0, 2, 3]:
				st.set_uv(u[i])
				st.set_uv2(Vector2(h[3], 0))
				st.add_vertex(c[i])
		_mesh = st.commit()
		var m := ShaderMaterial.new()
		m.shader = Shader.new()
		m.shader.code = Torches.FLAME
		m.render_priority = 5
		_mesh.surface_set_material(0, m)
	var mi := MeshInstance3D.new()
	mi.mesh = _mesh
	mi.scale = Vector3.ONE * size
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.custom_aabb = AABB(Vector3(-1, -1, -1), Vector3(2, 3, 2))
	return mi


func _ready() -> void:
	for q: Array in [[Vector3(0.05, 1.15, 0.1), 0.6], [Vector3(-0.14, 0.9, -0.05), 0.45], [Vector3(0.12, 1.35, -0.1), 0.42]]:
		var f := Burn.flame(q[1])
		f.position = q[0]
		add_child(f)
	light = OmniLight3D.new()
	light.light_color = Color(1.0, 0.5, 0.18)
	light.omni_range = 4.0
	light.position.y = 1.3
	add_child(light)


func _physics_process(delta: float) -> void:
	t += delta
	tick += delta
	light.light_energy = 1.6 * (0.85 + 0.15 * sin(t * 31.0)) * clampf((TIME - t) * 2.0, 0.0, 1.0)
	if tick >= 0.5 and not foe.is_dead():
		tick -= 0.5
		foe._damage(DAMAGE * 0.5)
	if t > TIME:
		queue_free()
