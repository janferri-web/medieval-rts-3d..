class_name Meter
extends Node
## Medidor de desempenho para jogar no celular: guarda o tempo de cada quadro,
## por lugar do mapa. O resultado abre em Ajustes e cabe em uma foto da tela.
## Desligado, este no nem existe. Com o jogo parado (inventario) nao conta.

const BUCKET := 0.25  # ms
const BUCKETS := 800  # ate 200 ms
const SLOW := 50.0  # travada: quadro acima disto
const SKIP := 1.5  # segundos ignorados ao abrir o mapa
const TITLES := {"": "Val Cinerea", "abrigo": "Rocca Bellavalle", "caverna": "Caverna", "serpentes": "Vale das Serpentes", "pedras": "Vale antigo"}

## Resultado por mapa; continua valendo ao trocar de mapa. {mapa: {lugar: dados}}
static var log: Dictionary = {}

var game: Game
var last := -1
var wait := SKIP
var line := ""  # resumo que aparece na tela
var beat := 0.0
var recent: PackedFloat32Array = []


static func blank() -> Dictionary:
	var h := PackedInt32Array()
	h.resize(BUCKETS)
	return {"n": 0, "sum": 0.0, "worst": 0.0, "slow": 0, "hist": h, "draws": 0, "tris": 0, "gpu": 0.0, "cpu": 0.0, "gn": 0}


static func add(d: Dictionary, ms: float) -> void:
	d["n"] += 1
	d["sum"] += ms
	d["worst"] = maxf(d["worst"], ms)
	if ms > SLOW:
		d["slow"] += 1
	d["hist"][clampi(int(ms / BUCKET), 0, BUCKETS - 1)] += 1


## Tempo ate o qual terminou a parte f dos quadros (0.99 = 99 em cada 100).
static func part(d: Dictionary, f: float) -> float:
	var left := ceili(f * int(d["n"]))
	var h: PackedInt32Array = d["hist"]
	for i in h.size():
		left -= h[i]
		if left <= 0:
			return minf((i + 1) * BUCKET, d["worst"])
	return d["worst"]


func _ready() -> void:
	RenderingServer.viewport_set_measure_render_time(get_viewport().get_viewport_rid(), true)


func _exit_tree() -> void:
	RenderingServer.viewport_set_measure_render_time(get_viewport().get_viewport_rid(), false)


func _notification(what: int) -> void:
	# pausa, ou aplicativo no fundo: o intervalo nao e do jogo
	if what in [NOTIFICATION_PAUSED, NOTIFICATION_UNPAUSED, NOTIFICATION_APPLICATION_PAUSED, NOTIFICATION_APPLICATION_RESUMED]:
		last = -1
		wait = maxf(wait, 0.3)


func _process(delta: float) -> void:
	var now := Time.get_ticks_usec()
	var ms := (now - last) / 1000.0
	var first := last < 0
	last = now
	wait -= delta
	if first or wait > 0.0 or game == null or game.valley == null:
		return
	take(ms, game.valley.place_name(game.player.global_position))
	beat += ms
	recent.append(ms)
	if beat >= 500.0:
		_half_second()


func take(ms: float, place: String) -> void:
	if not log.has(Game.map):
		log[Game.map] = {}
	var places: Dictionary = log[Game.map]
	if not places.has(place):
		places[place] = blank()
	add(places[place], ms)
	_place = place


var _place := ""

func _half_second() -> void:
	var d: Dictionary = log[Game.map][_place]
	var rid := get_viewport().get_viewport_rid()
	var gpu := RenderingServer.viewport_get_measured_render_time_gpu(rid)
	var cpu := RenderingServer.viewport_get_measured_render_time_cpu(rid)
	var draws := int(Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME))
	d["draws"] = maxi(d["draws"], draws)
	d["tris"] = maxi(d["tris"], int(Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME)))
	d["gpu"] += gpu
	d["cpu"] += cpu
	d["gn"] += 1
	var top := 0.0
	for m in recent:
		top = maxf(top, m)
	line = "%d fps   pior %d ms   %s" % [roundi(recent.size() * 1000.0 / beat), ceili(top), _place]
	beat = 0.0
	recent.clear()


static func clear() -> void:
	log.clear()


## Linhas da tabela: [lugar, segundos, fps medio, 99%, pior, travadas, video ms, desenhos, mil triangulos].
static func rows(map: String) -> Array:
	var out: Array = []
	var places: Dictionary = log.get(map, {})
	for p: String in places:
		var d: Dictionary = places[p]
		var gpu: float = d["gpu"] / maxi(1, d["gn"])
		out.append([p, d["sum"] / 1000.0, d["n"] * 1000.0 / d["sum"], part(d, 0.99), d["worst"], d["slow"], gpu, d["draws"], d["tris"] / 1000.0])
	out.sort_custom(func(a, b): return a[3] > b[3])  # o mais pesado primeiro
	return out


## Tela cheia com o resultado, feita para um print.
static func sheet() -> Control:
	var back := ColorRect.new()
	back.name = "Medicao"
	back.color = Color(0.02, 0.03, 0.07)
	back.set_anchors_preset(Control.PRESET_FULL_RECT)
	var box := VBoxContainer.new()
	box.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 28)
	box.add_theme_constant_override("separation", 10)
	back.add_child(box)
	var top := HBoxContainer.new()
	top.add_theme_constant_override("separation", 16)
	box.add_child(top)
	var bold := Inventory.font("forte")
	var head := _text("Medição:  %s" % TITLES[Game.map], 30, Inventory.PAPER, bold)
	head.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	top.add_child(head)
	for b: Array in [["Zerar", "Zerar"], ["Fechar", "Fechar"]]:
		var btn := Button.new()
		btn.name = b[0]
		btn.text = b[1]
		btn.custom_minimum_size = Vector2(150, 58)
		Inventory.dress(btn, bold, 22)
		btn.pressed.connect(func():
			if b[0] == "Zerar":
				clear()
			back.queue_free())
		top.add_child(btn)
	var size := DisplayServer.window_get_size()
	var hz := DisplayServer.screen_get_refresh_rate()
	var q: Array = Quality.SETUP[Quality.level]
	box.add_child(_text("%s  |  Qualidade %s (3D a %d%%%s)  |  Tela %dx%d%s  |  Memória de vídeo %d MB  |  Mapa montado em %.1f s" % [OS.get_model_name(), Quality.NAMES[Quality.level],
		roundi(q[0] * 100), ", limite %d fps" % q[2] if q[2] else "", size.x, size.y, ", %d Hz" % roundi(hz) if is_finite(hz) and hz > 0.0 else "",
		roundi(Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED) / 1048576.0), build_s], 18, Inventory.DIM))
	var list := rows(Game.map)
	if list.is_empty():
		box.add_child(_text("Ainda não há medição. Ligue o medidor, feche o inventário e jogue um pouco.", 24))
		return back
	var grid := GridContainer.new()
	grid.columns = 9
	grid.add_theme_constant_override("h_separation", 22)
	grid.add_theme_constant_override("v_separation", 6)
	grid.size_flags_horizontal = Control.SIZE_EXPAND_FILL
	for t: String in ["Lugar", "Tempo", "FPS médio", "99% até", "Pior", "Travadas", "Vídeo", "Desenhos", "Triângulos"]:
		grid.add_child(_text(t, 19, Inventory.ICE, bold))
	for r: Array in list:
		var c: Color = Inventory.PAPER if r[3] <= 1000.0 / 60.0 + 0.5 else Color(1.0, 0.8, 0.45) if r[3] <= 1000.0 / 30.0 + 0.5 else Color(1.0, 0.5, 0.42)
		for t: String in [r[0], "%d s" % roundi(r[1]), "%d" % roundi(r[2]), "%.1f ms" % r[3], "%d ms" % ceili(r[4]), str(r[5]), "%.1f ms" % r[6] if r[6] > 0.0 else "-", str(r[7]), "%d mil" % roundi(r[8])]:
			grid.add_child(_text(t, 20, c))
	var s := ScrollContainer.new()
	s.horizontal_scroll_mode = ScrollContainer.SCROLL_MODE_DISABLED
	s.size_flags_vertical = Control.SIZE_EXPAND_FILL
	s.add_child(grid)
	box.add_child(s)
	box.add_child(_text("Branco: 60 fps firmes.  Amarelo: entre 30 e 60.  Vermelho: abaixo de 30.  Travada: quadro acima de 50 ms.", 17, Inventory.DIM))
	return back


static func _text(t: String, px: int, color := Inventory.PAPER, f: Font = null) -> Label:
	var l := Label.new()
	l.text = t
	l.add_theme_font_override("font", f if f else Inventory.font("texto"))
	l.add_theme_font_size_override("font_size", px)
	l.add_theme_color_override("font_color", color)
	return l


static var build_s := 0.0
