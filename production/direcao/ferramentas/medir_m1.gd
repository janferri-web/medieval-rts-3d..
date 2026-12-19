extends "res://game/jogo.gd"
## Ferramenta da direção (não é do jogo): roda a Missão 1 com o robô da jornada dirigindo Haruki,
## fecha cartão e falas, mede o tempo de quadro e as chamadas de desenho por quadro e salva capturas.
##   xvfb-run -a godot --rendering-driver opengl3 --rendering-method gl_compatibility \
##     --path lamina-godot res://../production/direcao/ferramentas/medir_m1.tscn -- <saida> <seg> <celular 0|1>
## Saída: <saida>/direcao-<rotulo>-NN.png e <saida>/direcao-metricas-<rotulo>.json.
## Os números de tempo no xvfb são de CPU com renderização por software: servem para comparar
## versões, nunca para aprovar o desempenho no celular. As chamadas de desenho valem.

var _saida := ""
var _dur := 40.0
var _rot := "pc"
var _t := 0.0
var _amostras: Array = []
var _dc: Array = []
var _prim: Array = []
var _fotos := 0
var _prox_foto := 3.0
var _robo_j = null
var _acabou := false
var _mem0 := 0.0

func _init() -> void:
	modo = "prova"
	mostrar_toque = true
	tem_arco = false
	var a := OS.get_cmdline_user_args()
	if a.size() > 2 and a[2] == "1":
		celular = true
		_rot = "celular"

func _ready() -> void:
	var a := OS.get_cmdline_user_args()
	_saida = a[0] if a.size() > 0 else ProjectSettings.globalize_path("res://").path_join("../production/qa/evidence").simplify_path()
	if a.size() > 1:
		_dur = float(a[1])
	roteiro = _entrada
	var t0 := Time.get_ticks_msec()
	await super()
	print("direcao: carga da cena em %d ms" % (Time.get_ticks_msec() - t0))
	_mem0 = Performance.get_monitor(Performance.MEMORY_STATIC) / 1048576.0

func _entrada(_w) -> Dictionary:
	if _robo_j == null and w != null:
		_robo_j = BotJornada.new(w, sim)
	if _robo_j != null and prova != null and prova.estado == "jogo":
		var i: Dictionary = _robo_j.passo()
		# o robô fala no formato da sim (mx/mz); converte para o formato de Entrada.ler()
		var o := {"x": 0.0, "y": 0.0, "sprint": bool(i.get("sprint", false)), "light": bool(i.get("light", false)), "heavy": bool(i.get("heavy", false)), "heavyHeld": bool(i.get("heavyHeld", false)), "lightHeld": bool(i.get("lightHeld", false)), "swap": false, "dodge": bool(i.get("dodge", false)), "block": bool(i.get("block", false)), "blockPressed": bool(i.get("blockPressed", false)), "kick": bool(i.get("kick", false)), "jump": bool(i.get("jump", false)), "heal": bool(i.get("heal", false)), "interact": bool(i.get("interact", false)), "bag": false, "lock": false, "lookX": 0.0, "lookY": 0.0}
		# mx/mz são do mundo: projeta no eixo da câmera (frente = yaw da câmera)
		var mx := float(i.get("mx", 0.0))
		var mz := float(i.get("mz", 0.0))
		var f := Vector2(sin(cam.yaw), cos(cam.yaw))
		var r := Vector2(-f.y, f.x)
		o.y = mx * f.x + mz * f.y
		o.x = mx * r.x + mz * r.y
		return o
	return {"x": 0.0, "y": 0.0, "sprint": false, "light": false, "heavy": false, "heavyHeld": false, "lightHeld": false, "swap": false, "dodge": false, "block": false, "blockPressed": false, "kick": false, "jump": false, "heal": false, "interact": false, "bag": false, "lock": false, "lookX": 0.0, "lookY": 0.0}

func _process(delta: float) -> void:
	super(delta)
	if not pronto or _acabou:
		return
	if prova != null:
		if prova.estado == "abertura" and _t > 1.0:
			prova.tocar_tela()
		# a M1 v2 não tem falas; se uma versão antiga ainda tiver a caixa, fecha
		var cx = prova.get("caixa")
		if cx != null and cx.ativo:
			cx.pular()
	_t += delta
	if _t > 2.0:
		_amostras.append(delta * 1000.0)
		_dc.append(Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME))
		_prim.append(Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME))
	if _t >= _prox_foto and _fotos < 6:
		_prox_foto += _dur / 6.0
		_fotos += 1
		_foto()
	if _t >= _dur:
		_acabou = true
		_fim()

func _foto() -> void:
	await RenderingServer.frame_post_draw
	var img := get_viewport().get_texture().get_image()
	var c := _saida.path_join("direcao-%s-%02d.png" % [_rot, _fotos])
	img.save_png(c)
	var p: Dictionary = w.player
	print("direcao: foto %s t=%.1f pos=(%.1f,%.1f) hp=%.0f estado=%s prova=%s" % [c, _t, p.x, p.z, float(p.get("hp", 0)), p.state, prova.estado if prova else "-"])

func _pct(a: Array, q: float) -> float:
	if a.is_empty():
		return 0.0
	var s := a.duplicate()
	s.sort()
	return float(s[clampi(int(q * (s.size() - 1)), 0, s.size() - 1)])

func _fim() -> void:
	var soma := 0.0
	for x in _amostras:
		soma += x
	var n := maxi(1, _amostras.size())
	var hitches := 0
	for x in _amostras:
		if x > 100.0:
			hitches += 1
	var p: Dictionary = w.player
	var m := {
		"rotulo": _rot, "segundos": _t, "quadros": _amostras.size(),
		"fps_medio": 1000.0 * n / maxf(soma, 0.001),
		"ms_medio": soma / n, "ms_p50": _pct(_amostras, 0.5), "ms_p95": _pct(_amostras, 0.95), "ms_p99": _pct(_amostras, 0.99), "ms_max": _pct(_amostras, 1.0),
		"quadros_acima_100ms": hitches,
		"draw_calls_p50": _pct(_dc, 0.5), "draw_calls_p95": _pct(_dc, 0.95), "draw_calls_max": _pct(_dc, 1.0),
		"primitivas_p50": _pct(_prim, 0.5), "primitivas_p95": _pct(_prim, 0.95), "primitivas_max": _pct(_prim, 1.0),
		"memoria_estatica_mb": Performance.get_monitor(Performance.MEMORY_STATIC) / 1048576.0,
		"memoria_video_mb": Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED) / 1048576.0,
		"objetos": Performance.get_monitor(Performance.OBJECT_COUNT),
		"nos": Performance.get_monitor(Performance.OBJECT_NODE_COUNT),
		"heroi": {"x": p.x, "z": p.z, "hp": p.get("hp", 0), "estado": p.state},
		"prova_estado": prova.estado if prova else "-",
		"atores": w.actors.size(),
	}
	var c := _saida.path_join("direcao-metricas-%s.json" % _rot)
	var f := FileAccess.open(c, FileAccess.WRITE)
	f.store_string(JSON.stringify(m, "  "))
	f.close()
	print("direcao: METRICAS ", JSON.stringify(m))
	get_tree().quit()
