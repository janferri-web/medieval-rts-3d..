class_name Villager
extends Node3D
## Gente da vila com quem se fala: o mestre, o desafiante, o pescador e o guarda.
## Fica no lugar, vira para quem chega e some da conta quando esta longe.

const FAR := 34.0
## body = modelo; tint = cor do pano; at = [x, z, para onde olha].
const CAST := {
	"mestre": {"body": "conselheiro", "idle": "Idle_FoldArms", "tint": Vector3(0.62, 0.8, 1.35), "trim": Vector3(1.0, 0.85, 0.6), "at": [-65.0, -62.5, PI / 2]},
	"desafiante": {"body": "general", "idle": "Idle", "arm": "crepusculo", "at": [77.0, -10.0, -PI / 2]},
	"pescador": {"body": "bebado", "idle": "Idle", "at": [-9.0, -4.6, 0.6]},
	"escrivao": {"body": "torneio_escrivao", "moves": "torneio_nilo", "idle": "Idle", "at": [-49.4, -60.2, -PI / 2]},
	"goro": {"body": "procurado_bras", "moves": "torneio_raul", "lib": "res://assets/animations/machado.res", "idle": "M_Parado", "arm": "leme_mudo",
		"tint": Vector3(1.05, 0.74, 0.36), "trim": Vector3(0.5, 0.56, 0.3), "at": [-8.0, 73.0, 0.0]},
	"guarda": {"body": "carnical", "idle": "Idle", "arm": "naginata", "at": [6.4, -5.4, -0.3]},
}
## Pano tingido; pele, cabelo e metal ficam como sao.
const CLOTH := """
shader_type spatial;
render_mode cull_disabled;
uniform sampler2D albedo : source_color, filter_linear_mipmap_anisotropic;
uniform sampler2D orm : filter_linear_mipmap;
uniform sampler2D bump : hint_normal, filter_linear_mipmap;
uniform vec3 tint = vec3(1.0);
uniform vec3 trim = vec3(1.0);
uniform float hair = 1.5;
varying float up;
void vertex() { up = VERTEX.y; }
void fragment() {
	vec3 c = texture(albedo, UV).rgb;
	float g = dot(c, vec3(0.3, 0.55, 0.15));
	float warm = c.r / max(c.b, 0.004);
	float skin = smoothstep(1.25, 1.5, warm) * smoothstep(0.08, 0.16, g);
	float red = smoothstep(1.7, 2.4, c.r / max(c.g, 0.004)) * (1.0 - smoothstep(0.1, 0.2, g));
	vec3 wool = (min(g, 0.3) * 1.7 + 0.008) * tint;
	wool = mix(wool, (g * 2.0 + 0.05) * trim, red);
	ALBEDO = mix(wool, c, max(skin * (1.0 - red), smoothstep(hair, hair + 0.04, up)));
	ROUGHNESS = clamp(texture(orm, UV).g + 0.05, 0.0, 1.0);
	METALLIC = 0.0;
	NORMAL_MAP = texture(bump, UV).rgb;
}
"""

var role := "mestre"
var player: Player
var body: Samurai
var cam: Camera3D
var solid: StaticBody3D
var yaw := 0.0
var home_yaw := 0.0
var on := true
var away := false  # esta lutando: quem aparece e o lutador
var talking := false:
	set(v):
		talking = v
		if v and is_instance_valid(player):
			var d := player.global_position - global_position
			yaw = atan2(d.x, d.z)
			_aim_cam()


static func place(who: String, v: Valley) -> Villager:
	var n := Villager.new()
	n.role = who
	n.name = "Gente_" + who
	var at: Array = CAST[who]["at"]
	n.position = Vector3(at[0], v.ground(at[0], at[1]), at[1])
	n.home_yaw = at[2]
	return n


## O corpo com a roupa de cada um (serve tambem para quem luta por ele).
static func dress(b: Samurai, who: String) -> void:
	var d: Dictionary = CAST[who]
	if not d.has("tint"):
		return
	for mi: MeshInstance3D in b.model.find_children("*", "MeshInstance3D", true, false):
		var base := mi.get_active_material(0) as BaseMaterial3D
		if base == null or base.albedo_texture == null:
			continue
		var m := ShaderMaterial.new()
		m.shader = Shaders.of(CLOTH)
		m.set_shader_parameter("albedo", base.albedo_texture)
		m.set_shader_parameter("orm", base.roughness_texture if base.roughness_texture else base.metallic_texture)
		m.set_shader_parameter("bump", base.normal_texture)
		m.set_shader_parameter("tint", d["tint"])
		m.set_shader_parameter("trim", d["trim"])
		mi.set_surface_override_material(0, m)
		return


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	var d: Dictionary = CAST[role]
	body = Samurai.new()
	body.model_path = "res://assets/characters/enemies/%s/%s.glb" % [d["body"], d["body"]]
	body.anims_path = "res://assets/animations/enemy_%s.res" % d.get("moves", d["body"])
	body.more_anims = d.get("lib", "")
	body.with_sheath = false
	body.weapon_path = ""
	add_child(body)
	dress(body, role)
	if d.has("arm"):
		body.set_arm(d["arm"])
		body.set_sword_in_hand(true)
	if role == "goro":
		GoroLook.wear(body)
	body.play(d["idle"], 0.0, 0.85)
	yaw = home_yaw
	body.rotation.y = yaw
	solid = StaticBody3D.new()
	solid.collision_layer = 2
	solid.collision_mask = 0
	var cs := CollisionShape3D.new()
	var c := CapsuleShape3D.new()
	c.radius = 0.34
	c.height = 1.75
	cs.shape = c
	cs.position.y = 0.88
	solid.add_child(cs)
	add_child(solid)
	cam = Camera3D.new()
	cam.fov = 38.0
	add_child(cam)
	_aim_cam()


## A camera fica por cima do ombro de quem ouve; ele aparece a esquerda.
func _aim_cam() -> void:
	var b := Basis(Vector3.UP, yaw)
	cam.look_at_from_position(global_position + b * Vector3(0.35, 1.62, 2.35), global_position + b * Vector3(0.62, 1.3, 0.0))


func in_reach(p: Vector3) -> bool:
	var d := p - global_position
	return not away and absf(d.y) < 1.5 and Vector2(d.x, d.z).length() < 2.3


## Sai de cena enquanto o lutador dele esta na arena.
func set_away(v: bool) -> void:
	away = v
	visible = on and not v
	solid.process_mode = Node.PROCESS_MODE_DISABLED if v else Node.PROCESS_MODE_INHERIT


func _process(delta: float) -> void:
	var eye := get_viewport().get_camera_3d()
	var near := eye == null or eye.global_position.distance_to(global_position) < FAR
	if near != on:
		on = near
		visible = near and not away
		body.anim.active = near
	if not on or away:
		return
	var want := home_yaw
	if is_instance_valid(player):
		var d := player.global_position - global_position
		if talking or d.length() < 5.0:
			want = atan2(d.x, d.z)
	yaw = lerp_angle(yaw, want, 1.0 - exp(-delta * (9.0 if talking else 2.5)))
	body.rotation.y = yaw
