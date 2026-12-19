extends "res://game/jogo.gd"
## Desempenho por trecho (Testador e Desempenho; DES-01, QA-04). Leva o herói a cada trecho, espera a
## cena assentar, mede draw calls, primitivas, objetos e memória, e faz a **conta por categoria**:
## esconde um ramo da cena por vez (cenário, terreno, capim, atores, efeitos, HUD...) e mede quanto
## o draw call cai. Também mede a sombra do sol (desligada por alguns quadros). Só observa.
##   xvfb-run -a -s "-screen 0 1280x720x24" godot --rendering-driver opengl3 \
##     --rendering-method gl_compatibility --resolution 1280x720 --path lamina-godot \
##     res://tools/qa/medir_trechos.tscn -- modo=prova celular=1 saida=<dir> rotulo=msv \
##     trechos="largada:0,-180;nevoa:-24,64;centopeia:-22,150" quadros=40
## Para a Floresta (jornada): modo=jornada regiao=floresta trechos="...".
## Saída: <dir>/trechos-<rotulo>.json e <dir>/desempenho-<rotulo>-<trecho>.png.
## Tempos de quadro no xvfb (llvmpipe) não valem para o celular; draw calls e primitivas valem.

var _saida := ""
var _rotulo := "x"
var _trechos: Array = []    # [{nome, x, z}]
var _quadros := 40
var _aquecer := 30
var _i := -1
var _fase := ""
var _q := 0
var _dc: Array = []
var _prim: Array = []
var _obj: Array = []
var _cat_nome := ""
var _cat_lista: Array = []
var _cat_base := 0.0
var _cat_acc: Array = []
var _res: Array = []
var _atual := {}
var _hp0 := 0.0
var _t0 := 0
var _carga := 0

func _init() -> void:
	_t0 = Time.get_ticks_msec()
	modo = "prova"
	for a in OS.get_cmdline_user_args():
		var kv: PackedStringArray = a.split("=", true, 1)
		if kv.size() != 2:
			continue
		match kv[0]:
			"modo": modo = kv[1]
			"regiao": regiao = kv[1]
			"celular": celular = kv[1] == "1"
			"saida": _saida = kv[1]
			"rotulo": _rotulo = kv[1]
			"quadros": _quadros = int(kv[1])
			"aquecer": _aquecer = int(kv[1])
			"trechos":
				for t in kv[1].split(";", false):
					var p := t.split(":")
					var xz := p[1].split(",")
					_trechos.append({"nome": p[0], "x": float(xz[0]), "z": float(xz[1])})
	mostrar_toque = true
	tem_arco = false
	robo = false

func _ready() -> void:
	await super()
	_carga = Time.get_ticks_msec() - _t0
	_hp0 = float(w.player.get("hp", 100))
	print("TRECHOS: carga %d ms, %d nós na cena" % [_carga, _contar(self)])
	_proximo()

func _contar(n: Node) -> int:
	var c := 1
	for f in n.get_children():
		c += _contar(f)
	return c

func _proximo() -> void:
	_i += 1
	if _i >= _trechos.size():
		_encerrar()
		return
	var t: Dictionary = _trechos[_i]
	w.player.x = t.x
	w.player.z = t.z
	w.player.vx = 0.0
	w.player.vz = 0.0
	_atual = {"nome": t.nome, "x": t.x, "z": t.z}
	_fase = "aquecer"
	_q = 0
	_dc.clear()
	_prim.clear()
	_obj.clear()

## Categorias: [nome, [nós a esconder]]. A diferença no draw call é o custo da categoria.
func _categorias() -> Array:
	var cats := []
	var por_nome := {}
	for f in get_children():
		por_nome[str(f.name)] = f
	var ter: Array = []
	var folhas: Array = []
	var luzes_l: Array = []
	for f in get_children():
		if f.is_class("Terrain3D"):
			ter.append(f)
		elif str(f.name).begins_with("Folhas") or f is CPUParticles3D:
			folhas.append(f)
	for par in [["cenario", "Cenario"], ["capim", "CapimPerto"], ["atores", "Atores"], ["efeitos", "Efeitos"], ["marcas", "Marcas"], ["prova", "Prova"]]:
		if por_nome.has(par[1]):
			cats.append([par[0], [por_nome[par[1]]]])
	if not ter.is_empty():
		cats.append(["terreno", ter])
	if not folhas.is_empty():
		cats.append(["folhas", folhas])
	if _ui != null:
		cats.append(["hud", [_ui]])
	return cats

func _process(delta: float) -> void:
	if pronto and prova != null and prova.estado == "abertura":
		prova.tocar_tela()
	if pronto and prova != null:
		var cx = prova.get("caixa")
		if cx != null and cx.ativo:
			cx.pular()
	super(delta)
	if not pronto or _fase == "" or _fase == "fim":
		return
	# o herói não morre durante a medição (a medição é do quadro, não da luta)
	w.player.hp = maxf(float(w.player.get("hp", 0)), _hp0)
	_q += 1
	var dc := Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)
	match _fase:
		"aquecer":
			if _q >= _aquecer:
				_fase = "medir"
				_q = 0
		"medir":
			_dc.append(dc)
			_prim.append(Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME))
			_obj.append(Performance.get_monitor(Performance.RENDER_TOTAL_OBJECTS_IN_FRAME))
			if _q == _quadros / 2:
				_foto("desempenho-%s-%s.png" % [_rotulo, _atual.nome])
			if _q >= _quadros:
				_atual["draw_calls"] = _resumo(_dc)
				_atual["primitivas"] = _resumo(_prim)
				_atual["objetos"] = _resumo(_obj)
				_atual["vistas"] = vistas.size()
				_atual["vistas_visiveis"] = _vistas_visiveis()
				_atual["atores_sim"] = w.actors.size()
				_atual["luzes_omni_visiveis"] = _omni_visiveis(self)
				_atual["categorias"] = {}
				_cat_lista = _categorias()
				_cat_lista.append(["sombra_sol", []])
				_fase = "cat"
				_q = 0
				_cat_inicio()
		"cat":
			# 3 quadros escondido (o primeiro ainda é o anterior); mede no 3º
			if _q == 3:
				var custo := _cat_base - dc
				_atual.categorias[_cat_nome] = custo
				for n in _cat_acc:
					n.visible = true
				if _cat_nome == "sombra_sol" and sol != null:
					sol.shadow_enabled = true
				_q = 0
				_cat_inicio()

func _cat_inicio() -> void:
	if _cat_lista.is_empty():
		var soma := 0.0
		for k in _atual.categorias:
			if k != "sombra_sol":
				soma += float(_atual.categorias[k])
		_atual.categorias["resto_ceu_sol_etc"] = float(_atual.draw_calls.p50) - soma
		_res.append(_atual)
		print("TRECHOS: ", JSON.stringify(_atual))
		_proximo()
		return
	var c: Array = _cat_lista.pop_front()
	_cat_nome = c[0]
	_cat_acc = c[1]
	_cat_base = Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)
	for n in _cat_acc:
		n.visible = false
	if _cat_nome == "sombra_sol" and sol != null:
		sol.shadow_enabled = false

func _vistas_visiveis() -> int:
	var n := 0
	for id in vistas:
		var v = vistas[id]
		if is_instance_valid(v.raiz) and v.raiz.is_visible_in_tree():
			n += 1
	return n

func _omni_visiveis(n: Node) -> int:
	var c := 1 if (n is OmniLight3D and n.is_visible_in_tree()) else 0
	for f in n.get_children():
		c += _omni_visiveis(f)
	return c

func _foto(arq: String) -> void:
	if _saida == "":
		return
	await RenderingServer.frame_post_draw
	get_viewport().get_texture().get_image().save_png(_saida.path_join(arq))

func _pct(a: Array, p: float) -> float:
	if a.is_empty():
		return 0.0
	var s := a.duplicate()
	s.sort()
	return float(s[clampi(int(ceil(p / 100.0 * s.size())) - 1, 0, s.size() - 1)])

func _resumo(a: Array) -> Dictionary:
	return {"p50": _pct(a, 50), "p95": _pct(a, 95), "max": _pct(a, 100)}

func _encerrar() -> void:
	_fase = "fim"
	var r := {
		"rotulo": _rotulo, "modo": modo, "celular": celular, "carga_ms": _carga,
		"mem_estatica_mb": Performance.get_monitor(Performance.MEMORY_STATIC) / 1048576.0,
		"mem_video_mb": Performance.get_monitor(Performance.RENDER_VIDEO_MEM_USED) / 1048576.0,
		"mem_texturas_mb": Performance.get_monitor(Performance.RENDER_TEXTURE_MEM_USED) / 1048576.0,
		"mem_buffers_mb": Performance.get_monitor(Performance.RENDER_BUFFER_MEM_USED) / 1048576.0,
		"nos_cena": _contar(self),
		"trechos": _res,
	}
	print("TRECHOS-FIM ", JSON.stringify(r))
	if _saida != "":
		DirAccess.make_dir_recursive_absolute(_saida)
		var f := FileAccess.open(_saida.path_join("trechos-%s.json" % _rotulo), FileAccess.WRITE)
		f.store_string(JSON.stringify(r, "  "))
		f.close()
	get_tree().quit(0)
