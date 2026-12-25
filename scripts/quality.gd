class_name Quality
extends RefCounted
## Qualidade grafica escolhida pelo jogador (guardada no celular). Muda so o
## desenho: a interface fica sempre na resolucao cheia e o jogo nao muda.
## Alta e a imagem de sempre.

enum { ALTA, MEDIA, ECONOMICA }
const NAMES := ["Alta", "Média", "Econômica"]
## escala 3D, serrilhado, limite de quadros (0 = livre), mapa de sombra, alcance da sombra e da vegetacao
const SETUP := [
	[1.0, Viewport.MSAA_2X, 0, 2048, 1.0, 1.0],
	[0.85, Viewport.MSAA_2X, 60, 1536, 0.8, 0.8],
	[0.7, Viewport.MSAA_DISABLED, 60, 1024, 0.5, 0.6],
]
const CFG := "user://video.cfg"

static var level := ALTA
static var meter := false  # medidor ligado
static var day := 24  # minutos reais que dura um dia inteiro (0 = hora parada)
static var _loaded := false


static func read() -> void:
	if _loaded:
		return
	_loaded = true
	var c := ConfigFile.new()
	if c.load(CFG) == OK:
		level = clampi(int(c.get_value("video", "qualidade", ALTA)), ALTA, ECONOMICA)
		meter = bool(c.get_value("video", "medidor", false))
		day = int(c.get_value("video", "dia", 24))


static func save() -> void:
	var c := ConfigFile.new()
	c.set_value("video", "qualidade", level)
	c.set_value("video", "medidor", meter)
	c.set_value("video", "dia", day)
	c.save(CFG)


## Aplica na tela e no mapa. Pode ser chamada quantas vezes quiser: os valores
## originais ficam guardados em cada peca.
static func apply(view: Viewport, world: Node) -> void:
	var q: Array = SETUP[level]
	view.scaling_3d_scale = q[0]
	view.msaa_3d = q[1]
	Engine.max_fps = q[2]
	# nunca acima do que o projeto ja usa no aparelho
	const KEY := "rendering/lights_and_shadows/directional_shadow/"
	var size := mini(q[3], int(ProjectSettings.get_setting_with_override(KEY + "size")))
	var soft := mini(2 - level, int(ProjectSettings.get_setting_with_override(KEY + "soft_shadow_filter_quality")))
	RenderingServer.directional_shadow_atlas_set_size(size, true)
	RenderingServer.directional_soft_shadow_filter_set_quality(soft as RenderingServer.ShadowQuality)
	if world == null:
		return
	for n: Node in world.find_children("*", "DirectionalLight3D", true, false):
		var l := n as DirectionalLight3D
		l.directional_shadow_max_distance = _base(l, "sombra", l.directional_shadow_max_distance) * float(q[4])
	for n: Node in world.find_children("*", "MultiMeshInstance3D", true, false):
		var m := n as MultiMeshInstance3D
		# inicio e fim andam juntos: a arvore simples entra onde a completa sai
		m.visibility_range_end = _base(m, "ate", m.visibility_range_end) * float(q[5])
		m.visibility_range_begin = _base(m, "desde", m.visibility_range_begin) * float(q[5])


static func _base(n: Node, key: String, now: float) -> float:
	if not n.has_meta(key):
		n.set_meta(key, now)
	return n.get_meta(key)
