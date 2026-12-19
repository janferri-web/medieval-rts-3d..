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
var _scr: Array = []       # µs de script por quadro (jogo._process: sim + vistas + HUD)
var _cat_prim := 0.0
var _sim_ms: Array = []
var _vis_ms: Array = []
var _parts: Array = []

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
	_scr.clear()
	_sim_ms.clear()
	_vis_ms.clear()
	_parts.clear()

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
	for par in [["cenario", "Cenario"], ["capim", "CapimPerto"], ["atores", "Atores"], ["efeitos", "Efeitos"], ["marcas", "Marcas"], ["luzes_cenario", "Luzes"], ["objetos_mata", "ObjetosMata"]]:
		if por_nome.has(par[1]):
			cats.append([par[0], [por_nome[par[1]]]])
	if por_nome.has("Prova"):
		# a Prova é um Node: escondem-se os filhos com `visible` (ObjetosMata em 3D, HUD da prova em 2D)
		var p3: Array = []
		var p2: Array = []
		for f in por_nome["Prova"].get_children():
			if f is Node3D:
				p3.append(f)
			elif f is CanvasLayer or f is CanvasItem:
				p2.append(f)
		if not p3.is_empty():
			cats.append(["prova_objetos_mata", p3])
		if not p2.is_empty():
			cats.append(["prova_hud", p2])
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
	var us0 := Time.get_ticks_usec()
	# na conta por categoria a cena fica congelada (sem sim, sem câmera, sem efeitos): a diferença de
	# draw calls entre dois quadros é só o ramo escondido
	if _fase != "cat" and _fase != "cat_base":
		super(delta)
	var us := Time.get_ticks_usec() - us0
	if not pronto or _fase == "" or _fase == "fim":
		return
	# o herói não morre durante a medição (a medição é do quadro, não da luta)
	w.player.hp = maxf(float(w.player.get("hp", 0)), _hp0)
	_q += 1
	var dc := Performance.get_monitor(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)
	match _fase:
		"aquecer":
			if _q < _aquecer - 3 and Vector2(float(w.player.x) - _atual.x, float(w.player.z) - _atual.z).length() > 6.0:
				w.player.x = _atual.x
				w.player.z = _atual.z
			if _q >= _aquecer:
				_fase = "medir"
				_q = 0
		"medir":
			_dc.append(dc)
			_prim.append(Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME))
			_obj.append(Performance.get_monitor(Performance.RENDER_TOTAL_OBJECTS_IN_FRAME))
			_scr.append(us / 1000.0)
			_sim_ms.append(float(stats.get("us_sim", 0)) / 1000.0)
			_vis_ms.append(float(stats.get("us_vistas", 0)) / 1000.0)
			_parts.append(_particulas())
			if _q == _quadros / 2:
				_foto("desempenho-%s-%s.png" % [_rotulo, _atual.nome])
			if _q >= _quadros:
				_atual["draw_calls"] = _resumo(_dc)
				_atual["primitivas"] = _resumo(_prim)
				_atual["objetos"] = _resumo(_obj)
				_atual["script_ms"] = _resumo(_scr)
				_atual["sim_ms"] = _resumo(_sim_ms)
				_atual["vistas_ms"] = _resumo(_vis_ms)
				_atual["particulas"] = _resumo(_parts)
				var orc = get_node_or_null("Orcamento")
				if orc != null:
					_atual["orcamento"] = orc.stats.duplicate()
				_atual["fisica_ms"] = Performance.get_monitor(Performance.TIME_PHYSICS_PROCESS) * 1000.0
				_atual["ranking"] = _ranking()
				_atual["categorias_prim"] = {}
				_atual["vistas"] = vistas.size()
				_atual["heroi_real"] = [snappedf(float(w.player.x), 0.1), snappedf(float(w.player.z), 0.1), str(w.player.state)]
				_atual["camera"] = [snappedf(camera.global_position.x, 0.1), snappedf(camera.global_position.z, 0.1)]
				_atual["vistas_visiveis"] = _vistas_visiveis()
				_atual["atores_sim"] = w.actors.size()
				_atual["luzes_omni_visiveis"] = _omni_visiveis(self)
				_atual["categorias"] = {}
				_cat_lista = _categorias()
				_cat_lista.append(["sombra_sol", []])
				_fase = "cat_base"
				_q = 0
		"cat_base":
			if _q == 3:
				_cat_base = dc
				_cat_prim = Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME)
				_atual["congelado"] = {"draw_calls": _cat_base, "primitivas": _cat_prim}
				_fase = "cat"
				_q = 0
				_cat_inicio()
		"cat":
			# 3 quadros escondido (o primeiro ainda é o anterior); mede no 3º
			if _q == 3:
				var custo := _cat_base - dc
				_atual.categorias[_cat_nome] = custo
				_atual.categorias_prim[_cat_nome] = _cat_prim - Performance.get_monitor(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME)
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
		_atual.categorias["resto_ceu_sol_etc"] = _cat_base - soma
		_res.append(_atual)
		print("TRECHOS: ", JSON.stringify(_atual))
		_proximo()
		return
	var c: Array = _cat_lista.pop_front()
	_cat_nome = c[0]
	_cat_acc = c[1]
	for n in _cat_acc:
		n.visible = false
	if _cat_nome == "sombra_sol" and sol != null:
		sol.shadow_enabled = false

## Estimativa dos maiores culpados: cada GeometryInstance3D visível, dentro do frustum e da faixa de
## visibilidade, conta 1 draw call por superfície (+1 se faz sombra e está a < distância da sombra).
## Agrupa pelo nome da malha/cena. Devolve os 15 maiores por draw calls.
func _ranking() -> Array:
	var grupos := {}
	var planos := camera.get_frustum()
	var cp := camera.global_position
	var dsombra := sol.directional_shadow_max_distance if sol != null and sol.shadow_enabled else 0.0
	var lista := []
	_geos(self, lista)
	for g in lista:
		var gi := g as GeometryInstance3D
		var aabb: AABB = gi.global_transform * gi.get_aabb()
		var dentro := true
		for pl in planos:
			var pv := aabb.get_support(-pl.normal)
			if pl.is_point_over(pv):
				dentro = false
				break
		var d := aabb.get_center().distance_to(cp)
		if gi.visibility_range_end > 0.0 and d > gi.visibility_range_end + gi.visibility_range_end_margin:
			continue
		if gi.visibility_range_begin > 0.0 and d < gi.visibility_range_begin:
			continue
		var mesh: Mesh = null
		var n_inst := 1
		if gi is MeshInstance3D:
			mesh = gi.mesh
		elif gi is MultiMeshInstance3D and gi.multimesh != null:
			mesh = gi.multimesh.mesh
			n_inst = gi.multimesh.instance_count
		if mesh == null:
			continue
		var surf := mesh.get_surface_count()
		var tri := 0
		for s in surf:
			var ix = mesh.surface_get_arrays(s)[Mesh.ARRAY_INDEX] if mesh is ArrayMesh else null
			tri += (ix.size() / 3) if ix != null and ix.size() > 0 else 0
		var sombra := gi.cast_shadow != GeometryInstance3D.SHADOW_CASTING_SETTING_OFF and d < dsombra + aabb.get_longest_axis_size()
		var dcs := (surf if dentro else 0) + (surf if sombra else 0)
		if dcs == 0:
			continue
		var chave := _nome_grupo(gi, mesh)
		if not grupos.has(chave):
			grupos[chave] = {"nome": chave, "draw_calls": 0, "nos": 0, "tri_est": 0, "sombra_dc": 0}
		var e: Dictionary = grupos[chave]
		e.draw_calls += dcs
		e.nos += 1
		e.sombra_dc += surf if sombra else 0
		e.tri_est += tri * n_inst if dentro else 0
	var arr := grupos.values()
	arr.sort_custom(func(a, b): return a.draw_calls > b.draw_calls)
	return arr.slice(0, 15)

func _nome_grupo(gi: Node, mesh: Mesh) -> String:
	# o primeiro ancestral que é filho direto da cena diz o ramo; o nome da malha diz a peça
	var ramo := gi
	while ramo.get_parent() != null and ramo.get_parent() != self:
		ramo = ramo.get_parent()
	var peca := str(mesh.resource_name)
	if peca == "":
		var o := gi.owner
		peca = o.scene_file_path.get_file() if o != null and o.scene_file_path != "" else str(gi.name)
	if str(ramo.name) == "Atores":
		var a := gi.get_parent()
		while a != null and a.get_parent() != null and str(a.get_parent().name) != "Atores":
			a = a.get_parent()
		var arq := ""
		if a != null:
			for f in a.get_children():
				if f.scene_file_path != "":
					arq = f.scene_file_path.get_file()
		peca = "ator:" + (arq if arq != "" else peca)
	elif gi is MultiMeshInstance3D or peca == "AuxScene_mesh" or peca.begins_with("@"):
		var mats := []
		for k in mesh.get_surface_count():
			var m := mesh.surface_get_material(k)
			if m != null:
				mats.append(str(m.resource_name))
		peca = "+".join(mats) if not mats.is_empty() else str(gi.name)
	return "%s/%s" % [ramo.name, peca]

func _geos(n: Node, out: Array) -> void:
	if n is CanvasItem:
		return
	if n is Node3D and not (n as Node3D).visible:
		return
	if n is MeshInstance3D or n is MultiMeshInstance3D:
		out.append(n)
	for f in n.get_children():
		_geos(f, out)

## Partículas na tela: instâncias visíveis das MultiMesh de efeitos + CPUParticles emitindo.
func _particulas() -> int:
	var n := 0
	var ef = get_node_or_null("Efeitos")
	if ef != null:
		for m in ef.find_children("*", "MultiMeshInstance3D", true, false):
			var mm: MultiMesh = m.multimesh
			if mm != null:
				n += mm.visible_instance_count if mm.visible_instance_count >= 0 else mm.instance_count
	for p in find_children("*", "CPUParticles3D", true, false):
		if p.emitting and p.is_visible_in_tree():
			n += p.amount
	return n

func _vistas_visiveis() -> int:
	var n := 0
	for id in vistas:
		var v = vistas[id]
		if is_instance_valid(v.raiz) and v.raiz.is_visible_in_tree():
			n += 1
	return n

func _omni_visiveis(n: Node) -> int:
	# acesa = visível e não cortada pelo distance_fade (OrcamentoCena corta assim as fora do orçamento)
	var c := 0
	if n is OmniLight3D and n.is_visible_in_tree():
		var o := n as OmniLight3D
		var d := o.global_position.distance_to(camera.global_position)
		c = 0 if (o.distance_fade_enabled and d > o.distance_fade_begin + o.distance_fade_length) else 1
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
