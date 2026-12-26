class_name Look
extends RefCounted
## Aparencia do elenco do torneio. Cada pessoa e uma malha propria (feita por
## tools/torneio/) presa ao esqueleto do corpo de base: um so material e uma so
## chamada de desenho. O corpo que anda na rua nunca e tocado.

const DIR := "res://assets/torneio/"
const PORTRAITS := DIR + "retratos.png"
const FACES := ["bento", "lia", "martim", "rosa", "nilo", "ina", "raul", "mara", "heroi", "escrivao", "arbitro"]
## Textura do corpo de base, limpa (sem sangue, rachadura ou rubor de bebida).
const SKINS := {"bebado": "pele_bebado.png", "dama": "pele_dama.png", "monge": "pele_monge.png"}
const BODY := {"escrivao": "bebado", "arbitro": "bebado"}
## COLOR.a: 1 = textura como esta; 0 = cor lisa; UV2.x = ganho da textura em
## cinza quando a regiao e retingida.
const SHADER := """
shader_type spatial;
render_mode diffuse_burley, specular_schlick_ggx, cull_disabled;
uniform sampler2D albedo : source_color, filter_linear_mipmap, repeat_enable;
uniform sampler2D bump : hint_normal, filter_linear_mipmap, repeat_enable;
varying vec3 tint;
varying float gain;
void vertex() {
	tint = pow(COLOR.rgb, vec3(2.2));
	gain = UV2.x;
}
void fragment() {
	vec3 t = texture(albedo, UV).rgb;
	float g = dot(t, vec3(0.3, 0.59, 0.11));
	ALBEDO = COLOR.a > 0.75 ? t * tint * 2.0 : (COLOR.a > 0.25 ? tint * clamp(g * gain, 0.0, 2.2) : tint);
	if (COLOR.a > 0.25) { NORMAL_MAP = texture(bump, UV).rgb; }
	ROUGHNESS = UV2.y;
	SPECULAR = 0.35;
	if (!FRONT_FACING) { NORMAL = -NORMAL; }
}
"""

static var _held := {}  # caminho -> recurso em uso na sessao


static func path(id: String) -> String:
	return DIR + "elenco/" + id + ".res"


static func body_of(id: String) -> String:
	return BODY.get(id, "") if BODY.has(id) else String(Rivals.ALL[id]["body"])


static func ready_for(_mode: String) -> bool:
	for id: String in Rivals.ORDER:
		if not ResourceLoader.exists("res://assets/animations/arena_%s.res" % body_of(id)):
			return false
	return true


## Carrega em segundo plano a malha do proximo rival (so a dele).
static func preload_look(id: String) -> void:
	if id != "" and not _held.has(path(id)) and ResourceLoader.exists(path(id)):
		ResourceLoader.load_threaded_request(path(id))
		_held[path(id)] = null


static func _get_res(p: String) -> Resource:
	if _held.get(p) == null:
		var st := ResourceLoader.load_threaded_get_status(p)
		_held[p] = ResourceLoader.load_threaded_get(p) if st in [ResourceLoader.THREAD_LOAD_IN_PROGRESS, ResourceLoader.THREAD_LOAD_LOADED] else load(p)
	return _held[p]


## Fim da sessao: solta tudo que so o torneio usava.
static func release() -> void:
	for p: String in _held:
		if _held[p] == null and ResourceLoader.load_threaded_get_status(p) in [ResourceLoader.THREAD_LOAD_IN_PROGRESS, ResourceLoader.THREAD_LOAD_LOADED]:
			ResourceLoader.load_threaded_get(p)
	_held.clear()


static func wear(b: Samurai, id: String) -> void:
	if not ResourceLoader.exists(path(id)):
		return
	var mi: MeshInstance3D = b.model.find_children("*", "MeshInstance3D", true, false)[0]
	var base := mi.get_active_material(0) as BaseMaterial3D
	var m := ShaderMaterial.new()
	m.shader = Shaders.of(SHADER)
	var skin: String = DIR + SKINS[body_of(id)]
	m.set_shader_parameter("albedo", load(skin) if ResourceLoader.exists(skin) else (base.albedo_texture if base else null))
	if base:
		m.set_shader_parameter("bump", base.normal_texture)
	mi.mesh = _get_res(path(id))
	mi.set_surface_override_material(0, m)


## Retrato pequeno (recorte do atlas unico).
static func portrait(id: String) -> Texture2D:
	if not ResourceLoader.exists(PORTRAITS):
		return null
	var t: Texture2D = load(PORTRAITS)
	var a := AtlasTexture.new()
	a.atlas = t
	var cell := t.get_width() / 4.0
	var i := maxi(FACES.find(id), 0)
	a.region = Rect2((i % 4) * cell, (i / 4) * cell, cell, cell)
	return a


# ------------------------------------------------------------------ premios no heroi

## Faixas e mascara que o jogador escolheu usar, na cena e no inventario.
static func dress_hero(p: Node) -> void:
	for b: Samurai in _heroes(p):
		dress(b)


static func _heroes(p: Node) -> Array:
	return [(p as Player).samurai]


static func dress(b: Samurai) -> void:
	for n: Node in b.skeleton.get_children():
		if n.has_meta("premio"):
			b.skeleton.remove_child(n)
			n.queue_free()
	if "faixas" in Tourney.worn:
		for s: String in ["Left", "Right"]:
			_hang(b, s + "LowerArm", TourneyPrizes.wraps(b, s))
	if "mascara" in Tourney.worn:
		_hang(b, "Head", TourneyPrizes.mask(b))


static func _hang(b: Samurai, bone: String, what: Node3D) -> void:
	var a := BoneAttachment3D.new()
	a.set_meta("premio", true)
	b.skeleton.add_child(a)
	a.bone_name = bone
	a.add_child(what)
	for m in what.find_children("*", "VisualInstance3D", true, false) + ([what] if what is VisualInstance3D else []):
		(m as VisualInstance3D).layers |= 2
