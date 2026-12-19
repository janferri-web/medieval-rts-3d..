class_name CaixaDialogo
extends Control
## Balão de diálogo de cena, para o celular na horizontal: faixa embaixo com o nome de quem fala e
## a fala (≤ 120 caracteres, revelada letra a letra). Tocar avança (ou mostra a fala inteira);
## segurar 0,8 s pula a cena (um anel enche no canto). Teclado: Espaço/Enter/G avançam, Esc pula.
## Falas `lembranca` (voz na memória, "sem balão") aparecem no centro, sem nome, desbotadas.
## Quem decide QUANDO abrir é a cena (prova_cena.gd): nunca durante o combate.

signal terminou(cena_id: String, pulou: bool)

const LETRAS_POR_S := 45.0
const SEGURAR_PULA := 0.8

var fonte: Font
var _falas: Array = []        # [{nome, texto, lembranca}]
var _i := 0
var _rev := 0.0
var _cena := ""
var _pulavel := true
var _segura := -1.0
var _alfa := 0.0
var ativo := false

func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	fonte = ThemeDB.fallback_font

## Abre a cena `id` com as falas já resolvidas ([{nome, texto, lembranca?}]).
func abrir(id: String, falas: Array, pulavel := true) -> void:
	if falas.is_empty():
		terminou.emit(id, false)
		return
	_cena = id
	_falas = falas
	_i = 0
	_rev = 0.0
	_pulavel = pulavel
	_segura = -1.0
	ativo = true

func _fala_inteira() -> bool:
	return _rev >= float(str(_falas[_i].texto).length())

func avancar() -> void:
	if not ativo:
		return
	if not _fala_inteira():
		_rev = 9999.0
		return
	_i += 1
	_rev = 0.0
	if _i >= _falas.size():
		_fechar(false)

func pular() -> void:
	if ativo and _pulavel:
		_fechar(true)

func _fechar(pulou: bool) -> void:
	ativo = false
	_segura = -1.0
	terminou.emit(_cena, pulou)

func _input(ev: InputEvent) -> void:
	if not ativo:
		return
	var aperta := false
	var solta := false
	if ev is InputEventScreenTouch:
		aperta = ev.pressed
		solta = not ev.pressed
	elif ev is InputEventMouseButton and ev.button_index == MOUSE_BUTTON_LEFT:
		aperta = ev.pressed
		solta = not ev.pressed
	elif ev is InputEventKey and ev.pressed and not ev.echo:
		if ev.keycode in [KEY_SPACE, KEY_ENTER, KEY_KP_ENTER, KEY_G]:
			avancar()
		elif ev.keycode == KEY_ESCAPE:
			pular()
		get_viewport().set_input_as_handled()
		return
	elif ev is InputEventJoypadButton and ev.pressed:
		if ev.button_index == JOY_BUTTON_A:
			avancar()
		elif ev.button_index == JOY_BUTTON_START:
			pular()
		get_viewport().set_input_as_handled()
		return
	else:
		return
	if aperta:
		_segura = 0.0
	elif solta and _segura >= 0.0:
		if _segura < SEGURAR_PULA:
			avancar()
		_segura = -1.0
	get_viewport().set_input_as_handled()

func _process(dt: float) -> void:
	_alfa = move_toward(_alfa, 1.0 if ativo else 0.0, dt * 5.0)
	if ativo:
		_rev += dt * LETRAS_POR_S
		if _segura >= 0.0:
			_segura += dt
			if _segura >= SEGURAR_PULA:
				pular()
	if ativo or _alfa > 0.0 or _alfa_desenhado > 0.0:
		queue_redraw()

func _quebrar(t: String, tam: int, largura: float) -> PackedStringArray:
	var linhas := PackedStringArray()
	var atual := ""
	for p in t.split(" "):
		var tent := p if atual == "" else atual + " " + p
		if fonte.get_string_size(tent, HORIZONTAL_ALIGNMENT_LEFT, -1, tam).x > largura and atual != "":
			linhas.append(atual)
			atual = p
		else:
			atual = tent
	if atual != "":
		linhas.append(atual)
	return linhas

var _alfa_desenhado := 0.0

func _draw() -> void:
	_alfa_desenhado = _alfa
	if _alfa <= 0.01 or _falas.is_empty():
		return
	var tam := get_viewport_rect().size
	var f: Dictionary = _falas[mini(_i, _falas.size() - 1)]
	var texto := str(f.texto)
	var vis := texto.substr(0, int(_rev)) if ativo else texto
	var a := _alfa
	var ts := 24
	if f.get("lembranca", false):
		var linhas := _quebrar(vis, ts, tam.x * 0.6)
		var y := tam.y * 0.42
		for l in linhas:
			var w := fonte.get_string_size(l, HORIZONTAL_ALIGNMENT_LEFT, -1, ts).x
			draw_string_outline(fonte, Vector2((tam.x - w) / 2.0, y), l, HORIZONTAL_ALIGNMENT_LEFT, -1, ts, 4, Color(0, 0, 0, 0.6 * a))
			draw_string(fonte, Vector2((tam.x - w) / 2.0, y), l, HORIZONTAL_ALIGNMENT_LEFT, -1, ts, Color(0.86, 0.88, 0.92, 0.8 * a))
			y += ts * 1.35
	else:
		var bw := minf(tam.x * 0.78, 980.0)
		var bh := 128.0
		var r := Rect2((tam.x - bw) / 2.0, tam.y - bh - 22.0, bw, bh)
		draw_rect(r, Color(0.05, 0.035, 0.025, 0.82 * a))
		draw_rect(r, Color(1, 0.86, 0.62, 0.45 * a), false, 2.0)
		var nome := str(f.get("nome", ""))
		if nome != "":
			var nw := fonte.get_string_size(nome, HORIZONTAL_ALIGNMENT_LEFT, -1, 18).x + 28.0
			var nr := Rect2(r.position.x + 22.0, r.position.y - 17.0, nw, 30.0)
			draw_rect(nr, Color(0.42, 0.16, 0.1, 0.95 * a))
			draw_rect(nr, Color(1, 0.86, 0.62, 0.6 * a), false, 1.5)
			draw_string(fonte, nr.position + Vector2(14, 21), nome, HORIZONTAL_ALIGNMENT_LEFT, -1, 18, Color(1, 0.93, 0.8, a))
		var y := r.position.y + 50.0
		for l in _quebrar(vis, ts, bw - 60.0):
			draw_string(fonte, Vector2(r.position.x + 30.0, y), l, HORIZONTAL_ALIGNMENT_LEFT, -1, ts, Color(0.97, 0.93, 0.86, a))
			y += ts * 1.35
		# fala inteira: triângulo que pisca no canto (toque para seguir)
		if ativo and _fala_inteira():
			var k := 0.5 + 0.5 * sin(Time.get_ticks_msec() / 160.0)
			var c := r.end - Vector2(26, 20)
			draw_colored_polygon(PackedVector2Array([c + Vector2(-8, -5), c + Vector2(8, -5), c + Vector2(0, 5)]), Color(1, 0.86, 0.62, a * k))
	# segurando: anel que enche (pular a cena)
	if ativo and _segura > 0.12 and _pulavel:
		var u := clampf(_segura / SEGURAR_PULA, 0.0, 1.0)
		var c := Vector2(tam.x - 52.0, 52.0)
		draw_arc(c, 20.0, 0, TAU, 32, Color(0, 0, 0, 0.4), 5.0)
		draw_arc(c, 20.0, -PI / 2.0, -PI / 2.0 + TAU * u, 32, Color(1, 0.86, 0.62, 0.95), 4.0)
		draw_colored_polygon(PackedVector2Array([c + Vector2(-7, -8), c + Vector2(3, 0), c + Vector2(-7, 8)]), Color(1, 0.86, 0.62, 0.9))
		draw_colored_polygon(PackedVector2Array([c + Vector2(1, -8), c + Vector2(11, 0), c + Vector2(1, 8)]), Color(1, 0.86, 0.62, 0.9))
