class_name Loading
extends CanvasLayer
## Tela de carregar. Nao e enfeite: entre uma etapa e outra o jogo devolve a vez
## ao aparelho, que manda as texturas para o video e solta o que ja usou. Sem isso
## tudo cai num quadro so, e o pico de memoria fecha o jogo em celular mais simples.
## Fica na raiz, por cima da troca de cena. Testes que abrem o mapa direto nao a usam.

const REST := 0.05  # s de folga entre etapas
const TIPS := [
	"Apare na hora certa e o primeiro golpe de volta sai mais forte.",
	"Os Três Sinos tocam a cada três dias. A inscrição fecha às 17h.",
	"O escrivão guarda os prêmios que não couberem na bolsa.",
	"Mestre Genzo ensina a usar cada arma no centro de treinamento.",
	"Pelas costas, o Ninjatô e o Tantô cortam muito mais fundo.",
	"No Inventário, em Ajustes, dá para escolher uma qualidade mais leve.",
]

static var on: Loading = null

var part := 0.0  # quanto ja foi, de 0 a 1
var seen := 0.0
var held: Array[Resource] = []
var fill: ColorRect
var line: Label


static func open(tree: SceneTree) -> void:
	if on:
		return
	on = Loading.new()
	tree.root.add_child(on)


func _init() -> void:
	name = "Carregando"
	layer = 100
	process_mode = Node.PROCESS_MODE_ALWAYS


func _ready() -> void:
	var all := Control.new()
	all.name = "Tudo"
	all.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	add_child(all)  # segura os toques enquanto carrega
	var bg := TextureRect.new()
	bg.texture = load("res://assets/ui/noite.jpg")
	bg.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	bg.stretch_mode = TextureRect.STRETCH_KEEP_ASPECT_COVERED
	bg.modulate = Color(0.6, 0.62, 0.72)
	bg.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
	all.add_child(bg)
	_label(all, "SAMURAI SOMBRIO", "titulo", 54, Inventory.PAPER, -190, -120)
	line = _label(all, "Preparando", "texto", 24, Inventory.ICE, -116, -82)
	_label(all, TIPS[randi() % TIPS.size()], "texto", 22, Inventory.PAPER.darkened(0.15), 34, 100)
	var back := ColorRect.new()
	back.color = Color(0.03, 0.04, 0.09, 0.85)
	back.set_anchors_preset(Control.PRESET_CENTER)
	back.offset_left = -260
	back.offset_right = 260
	back.offset_top = -4
	back.offset_bottom = 6
	all.add_child(back)
	fill = ColorRect.new()
	fill.color = TourneyBoard.GOLD
	fill.position = Vector2(2, 2)
	fill.size = Vector2(0, 6)
	back.add_child(fill)


func _label(to: Control, text: String, font: String, px: int, col: Color, y0: float, y1: float) -> Label:
	var l := Label.new()
	l.text = text
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.add_theme_font_override("font", Inventory.font(font))
	l.add_theme_font_size_override("font_size", px)
	l.add_theme_color_override("font_color", col)
	l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.8))
	l.add_theme_constant_override("shadow_offset_y", 2)
	l.set_anchors_preset(Control.PRESET_CENTER)
	l.offset_left = -560
	l.offset_right = 560
	l.offset_top = y0
	l.offset_bottom = y1
	to.add_child(l)
	return l


func _process(delta: float) -> void:
	seen = move_toward(seen, part, delta * maxf(0.25, (part - seen) * 4.0))
	fill.size.x = 516.0 * seen


## Carrega em segundo plano e anda a barra pelo progresso informado pelo motor.
## Os arquivos ficam seguros aqui ate a tela fechar: quem monta o mapa ja os acha prontos.
func fetch(paths: Array, what: String, to: float) -> void:
	line.text = what
	var from := part
	var left: Array = paths.filter(func(p: String) -> bool: return ResourceLoader.exists(p) and ResourceLoader.load_threaded_request(p) == OK)
	var all := maxi(left.size(), 1)
	while not left.is_empty():
		var ahead := 0.0
		for p: String in left.duplicate():
			var pace := []
			var is_at := ResourceLoader.load_threaded_get_status(p, pace)
			if is_at == ResourceLoader.THREAD_LOAD_IN_PROGRESS:
				ahead += pace[0]
				continue
			left.erase(p)
			if is_at == ResourceLoader.THREAD_LOAD_LOADED:
				held.append(ResourceLoader.load_threaded_get(p))
		part = maxf(part, lerpf(from, to, (all - left.size() + ahead) / all))
		await get_tree().process_frame


## Fim de uma etapa: anota, anda a barra e da folga ao aparelho.
func beat(what: String, to: float) -> void:
	part = maxf(part, to)
	line.text = what
	for i in 2:
		await get_tree().process_frame
	await get_tree().create_timer(REST, true, false, true).timeout


func close() -> void:
	if on == self:
		on = null
	part = 1.0
	held.clear()
	var tw := create_tween()
	tw.tween_property(get_node("Tudo"), "modulate:a", 0.0, 0.4)
	tw.tween_callback(queue_free)
