class_name Sombras
extends MultiMeshInstance3D
## Personagem nao faz sombra de verdade (predio e arvore fazem): cada um leva uma
## mancha macia nos pes, puxada para o lado oposto ao sol. Todas sao UM desenho so.

const GROUP := "corpos"  # Samurai, TownBody (moradores), HorseRig, BeastRig e Filhote entram aqui ao nascer
const FAR := 48.0
const MOST := 64
const DARK := 0.82
const FALL := 5.0  # m: no ar, a mancha fica no chao e some a esta altura

const CODE := """
shader_type spatial;
render_mode unshaded, blend_mix, depth_draw_never, shadows_disabled, cull_disabled, fog_disabled;
void fragment() {
	vec2 p = UV * 2.0 - 1.0;
	float r = clamp(1.0 - dot(p, p), 0.0, 1.0);
	ALBEDO = vec3(0.0);
	ALPHA = r * r * COLOR.a;
}
"""

var game: Game
var bodies := {}  # corpo -> proxima vez que se procura peca nova nele
var clock := 0.0
var wait := 0.0


func _ready() -> void:
	name = "Sombras"
	process_priority = 50  # depois de todo mundo andar
	cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	custom_aabb = AABB(Vector3.ONE * -2000.0, Vector3.ONE * 4000.0)
	var q := PlaneMesh.new()
	q.size = Vector2.ONE
	var m := ShaderMaterial.new()
	m.shader = Shaders.of(CODE)
	m.render_priority = -4  # antes da agua e das chamas
	material_override = m
	multimesh = MultiMesh.new()
	multimesh.transform_format = MultiMesh.TRANSFORM_3D
	multimesh.use_colors = true
	multimesh.mesh = q
	multimesh.instance_count = MOST
	multimesh.visible_instance_count = 0


## Quem esta em cena. Roupa e arma postas depois tambem perdem a sombra.
func sort() -> void:
	for b: Variant in bodies.keys():
		if not is_instance_valid(b) or not (b as Node).is_inside_tree():
			bodies.erase(b)
	for n: Node in get_tree().get_nodes_in_group(GROUP):
		var b := n as Node3D
		if not b.is_visible_in_tree() or clock < bodies.get(b, 0.0) or b.get_world_3d() != get_world_3d():
			continue
		bodies[b] = clock + 1.0
		for m: GeometryInstance3D in b.find_children("*", "GeometryInstance3D", true, false):
			m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF


func _process(delta: float) -> void:
	clock += delta
	wait -= delta
	if wait <= 0.0:
		wait = 0.2
		sort()
	var cam := get_viewport().get_camera_3d()
	var eye := cam.global_position if cam else game.player.global_position
	var away := _from_sun()
	var i := 0
	for b: Variant in bodies:
		if i >= MOST:
			break
		if not is_instance_valid(b) or not (b as Node3D).is_visible_in_tree():
			continue
		var n := b as Node3D
		var p := n.global_position
		if n is Filhote:
			if n.under():
				continue
			p = n.middle()
		var a := DARK * (1.0 - smoothstep(FAR - 14.0, FAR, p.distance_to(eye)))
		if a < 0.01:
			continue
		var y := n.global_position.y if n is Filhote else _floor(n, p)
		var up := clampf((p.y - y) / FALL, 0.0, 1.0)
		if up >= 1.0:
			continue
		a *= 1.0 - up
		p.y = y
		var turn: Basis
		var s: Vector3
		if n is HorseRig:
			turn = Basis(Vector3.UP, n.global_rotation.y)
			s = Vector3(1.05, 1.0, 2.6)
		elif n is Filhote:
			turn = Basis(Vector3.UP, n.along())
			s = Vector3(0.5, 1.0, 1.5)
		elif n is BeastRig:
			var d: Dictionary = BeastRig.SHAPE[n.species]
			turn = Basis(Vector3.UP, n.global_rotation.y)
			s = Vector3(d["wide"] * 3.4, 1.0, (d["nose"] as Vector2).x * 2.7 if d.has("nose") else 0.4)
		else:
			turn = Basis(Vector3.UP, atan2(away.x, away.z)) if away.length_squared() > 0.001 else Basis.IDENTITY
			s = Vector3(1.1, 1.0, 1.15 + away.length() * 1.6)
		s *= 1.0 - up * 0.4
		multimesh.set_instance_transform(i, Transform3D(_lean(p) * turn * Basis.from_scale(s), p + away * (0.15 if n is Filhote else 0.55) + Vector3.UP * 0.05))
		multimesh.set_instance_color(i, Color(0, 0, 0, a))
		i += 1
	multimesh.visible_instance_count = i


## Para onde a mancha se estica: o lado oposto ao sol (ou a lua), ate 0.45.
func _from_sun() -> Vector3:
	var v := game.valley as Abrigo
	if v == null or v.cycle == null or v.cycle.sun == null or game.room != "":
		return Vector3.ZERO
	var d := -v.cycle.sun.global_basis.z
	return Vector3(d.x, 0.0, d.z).limit_length(1.0) * 0.45


## Altura do piso. So quem esta no ar precisa procurar.
func _floor(n: Node3D, p: Vector3) -> float:
	if n is BeastRig and n.fly > 0.0 and n.floor_at.is_valid():
		return n.floor_at.call(p.x, p.z)
	var c := n.get_parent() as CharacterBody3D
	if c == null or c.is_on_floor():
		return p.y
	var q := PhysicsRayQueryParameters3D.create(p + Vector3.UP * 0.4, p - Vector3.UP * FALL, 1)
	var hit := get_world_3d().direct_space_state.intersect_ray(q)
	return hit["position"].y if hit else p.y - FALL


## Deita a mancha na ladeira; em piso de predio fica reta.
func _lean(p: Vector3) -> Basis:
	var v := game.valley
	if v == null or absf(v.ground(p.x, p.z) - p.y) > 0.3:
		return Basis.IDENTITY
	var up := Vector3(v.ground(p.x - 0.5, p.z) - v.ground(p.x + 0.5, p.z), 1.0, v.ground(p.x, p.z - 0.5) - v.ground(p.x, p.z + 0.5)).normalized()
	return Basis(Quaternion(Vector3.UP, up))
