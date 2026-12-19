extends "res://game/jogo.gd"
## QA de desempenho (tools/qa/smoke.sh): roda o jogo N quadros num modo, com o robô jogando, e grava
## métricas em JSON. Só observa: não muda regra nem conteúdo.
##   xvfb-run -a godot --rendering-driver opengl3 --rendering-method gl_compatibility \
##     --path lamina-godot res://tools/qa/medir.tscn -- modo=prova quadros=1800 saida=/caminho.json
## Argumentos (depois de --): modo=jornada|prova|arena, quadros=N, aquecer=N (quadros fora das
## estatísticas), saida=<json>, robo=1|0, celular=1|0 (simula os cortes do celular), foto=<png>.

const BotJ = preload("res://sim/jornada/bot_jornada.gd")

## No modo prova a cena chama bot.jogar(w); o robô da jornada só tem passo(). Este adaptador liga os dois
## sem mexer em game/jogo.gd.
class Adaptador:
	var b
	func _init(bb) -> void:
		b = bb
	func jogar(_w) -> Dictionary:
		return b.passo()
	func passo() -> Dictionary:
		return b.passo()

var _q_alvo := 1800
var _aquecer := 120
var _saida := ""
var _foto := ""
var _robo := true
var _ft := []        # ms por quadro (relógio de parede)
var _dc := []
var _prim := []
var _obj := []
var _vmem := []
var _smem := []
var _proc := []
var _ult_us := 0
var _q := 0
var _t_inicio := 0
var _t_pronto := -1
var _fim := false
var _extra := {}
## teto de tempo de parede (s): encerra com o que mediu (máquina lenta / carregada)
var _limite_s := 540.0
var _parcial := false

func _init() -> void:
	_t_inicio = Time.get_ticks_msec()
	for a in OS.get_cmdline_user_args():
		var kv: PackedStringArray = a.split("=", true, 1)
		if kv.size() != 2:
			continue
		match kv[0]:
			"modo": modo = kv[1]
			"quadros": _q_alvo = int(kv[1])
			"aquecer": _aquecer = int(kv[1])
			"saida": _saida = kv[1]
			"robo": _robo = kv[1] != "0"
			"celular": celular = kv[1] == "1"
			"foto": _foto = kv[1]
			"limite": _limite_s = float(kv[1])
	mostrar_toque = true
	tem_arco = false
	robo = false

func _ready() -> void:
	await super()
	_t_pronto = Time.get_ticks_msec() - _t_inicio
	_ligar_robo()
	_extra["nos_total"] = _contar(self, "")
	_extra["multimesh_nos"] = _contar(self, "MultiMeshInstance3D")
	_extra["mesh_nos"] = _contar(self, "MeshInstance3D")
	_extra["luzes_omni"] = _contar(self, "OmniLight3D")
	_extra["luzes_spot"] = _contar(self, "SpotLight3D")
	_extra["instancias_multimesh"] = _instancias(self)
	_extra["atores_sim"] = w.actors.size() if w != null else 0
	_extra["por_ramo"] = _ramos()
	_ult_us = Time.get_ticks_usec()

func novo_mundo() -> void:
	super()
	if pronto:
		_ligar_robo()

func _ligar_robo() -> void:
	if not _robo or w == null:
		return
	if modo == "arena":
		bot = Bot.new()
	elif modo == "prova" and w.get("prova") != null:
		bot = Adaptador.new(BotJ.new(w, sim, BotJ.rotaProva(w.prova)))
	else:
		bot = BotJ.new(w, sim) if modo == "jornada" else Adaptador.new(BotJ.new(w, sim))

## Raio-x por ramo da cena (filho direto da raiz): nós, malhas, superfícies, luzes (onde está o custo).
func _ramos() -> Dictionary:
	var r := {}
	for f in get_children():
		var d := {"nos": 0, "mesh": 0, "multimesh": 0, "superficies": 0, "omni": 0, "spot": 0, "omni_sombra": 0}
		_ramo(f, d)
		r[str(f.name)] = d
	return r

func _ramo(n: Node, d: Dictionary) -> void:
	d.nos += 1
	if n is MeshInstance3D and n.mesh != null:
		d.mesh += 1
		d.superficies += n.mesh.get_surface_count()
	elif n is MultiMeshInstance3D and n.multimesh != null and n.multimesh.mesh != null:
		d.multimesh += 1
		d.superficies += n.multimesh.mesh.get_surface_count()
	elif n is OmniLight3D:
		d.omni += 1
		if n.shadow_enabled:
			d.omni_sombra += 1
	elif n is SpotLight3D:
		d.spot += 1
	for f in n.get_children():
		_ramo(f, d)

func _contar(n: Node, cls: String) -> int:
	var c := 1 if (cls == "" or n.is_class(cls)) else 0
	for f in n.get_children():
		c += _contar(f, cls)
	return c

func _instancias(n: Node) -> int:
	var c := 0
	if n is MultiMeshInstance3D and n.multimesh != null:
		c += n.multimesh.visible_instance_count if n.multimesh.visible_instance_count >= 0 else n.multimesh.instance_count
	for f in n.get_children():
		c += _instancias(f)
	return c

func _process(delta: float) -> void:
	if pronto and prova != null and prova.estado == "abertura":
		prova.tocar_tela()
	super(delta)
	if not pronto or _fim:
		return
	var agora := Time.get_ticks_usec()
	var ms := (agora - _ult_us) / 1000.0
	_ult_us = agora
	_q += 1
	if _q > _aquecer:
		_ft.append(ms)
		_dc.append(Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME))
		_prim.append(Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME))
		_obj.append(Performance.get_monitor(Performance.RENDER_TOTAL_OBJECTS_IN_FRAME))
		_vmem.append(Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED))
		_smem.append(Performance.get_monitor(Performance.MEMORY_STATIC))
		_proc.append(Performance.get_monitor(Performance.TIME_PROCESS) * 1000.0)
	if _q % 30 == 0:
		print("QA-PROGRESSO quadro %d ms=%.0f dc=%d" % [_q, ms, Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)])
	var parede := (Time.get_ticks_msec() - _t_inicio) / 1000.0
	if parede > _limite_s and _ft.size() >= 10:
		_parcial = true
	if _q >= _q_alvo + _aquecer or _parcial:
		_fim = true
		_encerrar()

func _pct(a: Array, p: float) -> float:
	if a.is_empty():
		return 0.0
	var s := a.duplicate()
	s.sort()
	return float(s[clampi(int(ceil(p / 100.0 * s.size())) - 1, 0, s.size() - 1)])

func _resumo(a: Array) -> Dictionary:
	if a.is_empty():
		return {}
	var soma := 0.0
	for v in a:
		soma += float(v)
	return {"p50": _pct(a, 50), "p95": _pct(a, 95), "max": _pct(a, 100), "media": soma / a.size()}

func _encerrar() -> void:
	if _foto != "":
		await RenderingServer.frame_post_draw
		get_viewport().get_texture().get_image().save_png(_foto)
	var hitches := 0
	for v in _ft:
		if v > 100.0:
			hitches += 1
	var p: Dictionary = w.player
	var r := {
		"versao_kit": 1,
		"data": Time.get_datetime_string_from_system(),
		"modo": modo,
		"regiao": str(prova.M.get("regiao", regiao)) if prova != null else regiao,
		"celular_simulado": celular,
		"quadros_medidos": _ft.size(),
		"parcial_por_tempo": _parcial,
		"aquecimento": _aquecer,
		"carga_ms": _t_pronto,
		"frame_ms": _resumo(_ft),
		"process_ms": _resumo(_proc),
		"hitches_100ms": hitches,
		"draw_calls": _resumo(_dc),
		"primitivas": _resumo(_prim),
		"objetos": _resumo(_obj),
		"mem_estatica_mb": _pct(_smem, 100) / 1048576.0,
		"mem_video_mb": _pct(_vmem, 100) / 1048576.0,
		"cena": _extra,
		"sim": {"t": float(w.t), "atores": w.actors.size(), "vistas": vistas.size(), "estado_heroi": str(p.state), "hp": float(p.get("hp", 0)), "x": float(p.x), "z": float(p.z), "prova": (prova.estado if prova != null else "")},
		"fps_motor": Engine.get_frames_per_second(),
	}
	var txt := JSON.stringify(r, "  ")
	print("QA-METRICAS ", JSON.stringify(r))
	if _saida != "":
		DirAccess.make_dir_recursive_absolute(_saida.get_base_dir())
		var f := FileAccess.open(_saida, FileAccess.WRITE)
		f.store_string(txt)
		f.close()
	get_tree().quit(0)
