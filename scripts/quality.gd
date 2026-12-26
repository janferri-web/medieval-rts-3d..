class_name Quality
extends RefCounted
## Qualidade grafica escolhida pelo jogador (guardada no celular). Muda so o
## desenho: a interface fica sempre na resolucao cheia e o jogo nao muda.
## Alta e a imagem de sempre.

enum { ALTA, MEDIA, ECONOMICA, AUTOMATICA }
const NAMES := ["Alta", "Média", "Econômica", "Automática"]
## escala 3D, serrilhado, limite de quadros (0 = livre), mapa de sombra, alcance da
## sombra e da vegetacao, simplificacao das malhas (pontos de tela de erro)
const SETUP := [
	[1.0, Viewport.MSAA_2X, 0, 2048, 1.0, 1.0, 1.5],
	[0.85, Viewport.MSAA_2X, 60, 1536, 0.8, 0.8, 2.5],
	[0.7, Viewport.MSAA_DISABLED, 60, 1024, 0.5, 0.6, 4.0],
	[0.9, Viewport.MSAA_2X, 0, 1536, 0.8, 0.9, 2.5],
]
const CFG := "user://video.cfg"

static var level := AUTOMATICA
static var meter := false  # medidor ligado
static var day := 24  # minutos reais que dura um dia inteiro (0 = hora parada)
static var _loaded := false


static func read() -> void:
	if _loaded:
		return
	_loaded = true
	var c := ConfigFile.new()
	if c.load(CFG) == OK:
		level = clampi(int(c.get_value("video", "qualidade", AUTOMATICA)), ALTA, AUTOMATICA)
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
	view.mesh_lod_threshold = q[6]
	_top = q[0]
	_time = 0.0
	_count = 0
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
		reach(n as MultiMeshInstance3D)


## Ate onde a peca aparece, com a qualidade de agora. "corte" encurta mais ainda
## (o fundo do rio visto de fora da agua).
static func reach(m: GeometryInstance3D) -> void:
	var k: float = SETUP[level][5] if m is MultiMeshInstance3D else 1.0
	# inicio e fim andam juntos: a arvore simples entra onde a completa sai
	m.visibility_range_end = _base(m, "ate", m.visibility_range_end) * k * float(m.get_meta("corte", 1.0))
	var from := _base(m, "desde", m.visibility_range_begin) * k  # guardado antes de mexer
	m.visibility_range_begin = 0.0 if m.get_meta("so_longe", false) else from


static func _base(n: Node, key: String, now: float) -> float:
	if not n.has_meta(key):
		n.set_meta(key, now)
	return n.get_meta(key)


# ------------------------------------------------------------------ automatica

const LOW := 0.55  # menor escala 3D
const SLOW := 1.0 / 54.0  # mais demorado que isto: diminui
const EASY := 1.0 / 58.5
static var _time := 0.0
static var _count := 0
static var _calm := 0.0  # ha quanto tempo esta folgado
static var _top := 1.0  # acima desta escala ja se viu que nao aguenta


## No modo Automatico, a imagem 3D diminui quando o aparelho nao acompanha e volta
## a crescer quando sobra folga. Chamada a cada quadro do jogo.
static func tune(view: Viewport, delta: float) -> void:
	if level != AUTOMATICA or delta > 0.25:  # travada isolada nao conta
		return
	_time += delta
	_count += 1
	if _time < 1.0:
		return
	var each := _time / _count
	_calm = _calm + _time if each < EASY else 0.0
	_time = 0.0
	_count = 0
	var now := view.scaling_3d_scale
	if each > SLOW:
		_top = maxf(now - 0.05, LOW)
		view.scaling_3d_scale = maxf(now - (0.12 if each > 1.0 / 42.0 else 0.06), LOW)
	elif _calm > 6.0 and now < _top - 0.01:
		_calm = 0.0
		view.scaling_3d_scale = minf(now + 0.05, _top)
	elif _calm > 40.0:  # muito tempo folgado: tenta de novo um pouco mais
		_calm = 0.0
		_top = minf(_top + 0.05, SETUP[AUTOMATICA][0])
