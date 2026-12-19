class_name PainelDesempenho
extends CanvasLayer
## Painel de medição para o aparelho (production/qa/plano-celular.md §4): q/s, tempo de quadro (média
## e p95 dos últimos 2 s), draw calls, primitivas, memória de vídeo e estática, nós, perfil e
## temperatura (se o Android deixar ler /sys/class/thermal), e os botões de perfil (baixo, médio,
## alto: salva e recomeça a cena). Abre e fecha com um gesto escondido:
## 5 toques seguidos no canto de cima à direita (em 2 s), ou F3 no teclado.
## Com o painel aberto ou não, grava um resumo a cada 30 s em user://desempenho.csv (para o usuário
## mandar os números reais; o arquivo fica em Android/data/<pacote>/files/).

const CANTO := 0.12        # fração da tela (canto de cima à direita)
const TOQUES := 5
const JANELA_TOQUES := 2.0
const RESUMO_S := 30.0

var perfil := ""
var _lbl: Label
var _toques: Array = []
var _ms: PackedFloat32Array = PackedFloat32Array()
var _t := 0.0
var _t_resumo := 0.0
var _acc_ms: Array = []
var _csv: FileAccess = null
var _zona_termica := ""
var _inicio := 0
var _botoes: HBoxContainer

func _ready() -> void:
	layer = 120
	process_mode = Node.PROCESS_MODE_ALWAYS
	_inicio = Time.get_ticks_msec()
	_lbl = Label.new()
	_lbl.position = Vector2(12, 90)
	_lbl.add_theme_font_size_override("font_size", 18)
	_lbl.add_theme_color_override("font_color", Color(1, 1, 0.6))
	_lbl.add_theme_color_override("font_outline_color", Color.BLACK)
	_lbl.add_theme_constant_override("outline_size", 6)
	_lbl.visible = false
	_lbl.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_lbl)
	# troca de perfil (o jogo recomeça a cena com o perfil novo; a escolha fica salva)
	_botoes = HBoxContainer.new()
	_botoes.position = Vector2(12, 40)
	_botoes.visible = false
	_botoes.add_theme_constant_override("separation", 12)
	for n in PerfilQualidade.NOMES:
		var b := Button.new()
		b.text = "Qualidade: " + n
		b.add_theme_font_size_override("font_size", 22)
		b.custom_minimum_size = Vector2(190, 48)
		b.pressed.connect(_trocar_perfil.bind(n))
		_botoes.add_child(b)
	add_child(_botoes)
	_zona_termica = _achar_zona_termica()
	var novo := not FileAccess.file_exists("user://desempenho.csv")
	_csv = FileAccess.open("user://desempenho.csv", FileAccess.READ_WRITE if not novo else FileAccess.WRITE)
	if _csv != null:
		_csv.seek_end()
		if novo:
			_csv.store_line("data,seg,perfil,fps_medio,ms_p95,ms_max,draw_calls,primitivas,video_mb,estatica_mb,temp_c")

func _input(ev: InputEvent) -> void:
	if ev is InputEventKey and ev.pressed and not ev.echo and ev.keycode == KEY_F3:
		alternar()
	elif ev is InputEventScreenTouch and ev.pressed:
		var tam := get_viewport().get_visible_rect().size
		if ev.position.x > tam.x * (1.0 - CANTO) and ev.position.y < tam.y * CANTO:
			var agora := Time.get_ticks_msec() / 1000.0
			_toques.append(agora)
			while not _toques.is_empty() and agora - float(_toques[0]) > JANELA_TOQUES:
				_toques.pop_front()
			if _toques.size() >= TOQUES:
				_toques.clear()
				alternar()

func alternar() -> void:
	_lbl.visible = not _lbl.visible
	_botoes.visible = _lbl.visible

func _trocar_perfil(n: String) -> void:
	var p := PerfilQualidade.new()
	p.usar(n)
	p.salvar()
	get_tree().reload_current_scene()

func _process(delta: float) -> void:
	var ms := delta * 1000.0
	_ms.append(ms)
	_acc_ms.append(ms)
	if _ms.size() > 120:
		_ms = _ms.slice(_ms.size() - 120)
	_t += delta
	_t_resumo += delta
	if _t_resumo >= RESUMO_S:
		_t_resumo = 0.0
		_gravar_resumo()
	if _lbl.visible and _t >= 0.25:
		_t = 0.0
		_lbl.text = _texto()

func _p95(a) -> float:
	if a.is_empty():
		return 0.0
	var s: Array = Array(a)
	s.sort()
	return float(s[clampi(int(ceil(0.95 * s.size())) - 1, 0, s.size() - 1)])

func _texto() -> String:
	var soma := 0.0
	for x in _ms:
		soma += x
	var med := soma / maxf(1.0, _ms.size())
	var temp := _temperatura()
	return "%s  %d q/s  %.1f ms (p95 %.1f)\ndraw %d  prim %dk  obj %d\nvídeo %.0f MB  estática %.0f MB  nós %d\n%s" % [
		perfil, Engine.get_frames_per_second(), med, _p95(_ms),
		Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME),
		int(Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME) / 1000.0),
		Performance.get_monitor(Performance.RENDER_TOTAL_OBJECTS_IN_FRAME),
		Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED) / 1048576.0,
		Performance.get_monitor(Performance.MEMORY_STATIC) / 1048576.0,
		Performance.get_monitor(Performance.OBJECT_NODE_COUNT),
		("temp %.0f °C" % temp) if temp > 0.0 else "temp n/d"]

func _gravar_resumo() -> void:
	if _csv == null or _acc_ms.is_empty():
		return
	var soma := 0.0
	var mx := 0.0
	for x in _acc_ms:
		soma += x
		mx = maxf(mx, x)
	var fps := 1000.0 * _acc_ms.size() / maxf(soma, 0.001)
	_csv.store_line("%s,%d,%s,%.1f,%.1f,%.1f,%d,%d,%.0f,%.0f,%.1f" % [
		Time.get_datetime_string_from_system(), (Time.get_ticks_msec() - _inicio) / 1000, perfil, fps,
		_p95(_acc_ms), mx,
		Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME),
		Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME),
		Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED) / 1048576.0,
		Performance.get_monitor(Performance.MEMORY_STATIC) / 1048576.0, _temperatura()])
	_csv.flush()
	_acc_ms.clear()

## Zona térmica legível (Android costuma bloquear; aí a temperatura fica "n/d").
func _achar_zona_termica() -> String:
	if not OS.has_feature("android") and not OS.has_feature("linux"):
		return ""
	for i in 12:
		var tipo := "/sys/class/thermal/thermal_zone%d/type" % i
		if not FileAccess.file_exists(tipo):
			continue
		var t := FileAccess.get_file_as_string(tipo).strip_edges().to_lower()
		if t.contains("cpu") or t.contains("soc") or t.contains("gpu") or t.contains("battery"):
			return "/sys/class/thermal/thermal_zone%d/temp" % i
	return ""

func _temperatura() -> float:
	if _zona_termica == "" or not FileAccess.file_exists(_zona_termica):
		return 0.0
	var v := FileAccess.get_file_as_string(_zona_termica).strip_edges().to_float()
	return v / 1000.0 if v > 1000.0 else v
