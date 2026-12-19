extends Node3D
## Mede o custo de desenho de um ator por distância (orçamento do celular, plano da fatia B1):
## triângulos e chamadas de desenho por quadro com só o ator na cena, a 3, 8, 15, 25 e 40 m.
##   xvfb-run -a godot --rendering-driver opengl3 --rendering-method gl_compatibility \
##     --resolution 1600x720 --path lamina-godot res://tools/animacao/lod_medir.tscn [-- heroi,morto]
## Saída: uma linha por ator e distância no console (e production/qa/evidence/lod-medidas.txt).
## Com `fotos`: também production/qa/evidence/lod-<ator>.png — o ator a 3 m com cada nível forçado
## (corpo, corpo_lod1, corpo_lod2), para comparar a forma.

const DIST := [3.0, 8.0, 15.0, 25.0, 40.0]
var _fila: Array = []
var _ator: Node3D
var _cam: Camera3D
var _espera := 0
var _linhas: PackedStringArray = []
var _atual: Array = []
var _fotos := false
var _quadros: Array[Image] = []

func _ready() -> void:
	var ids: Array = ["heroi", "morto", "mortoSemElmo", "mortoLanca", "samurai", "soldado", "bandido", "ashigaru", "brutamontes"]
	for s in OS.get_cmdline_user_args():
		if s == "fotos":
			_fotos = true
		elif s.begins_with("limiar="):
			get_viewport().mesh_lod_threshold = float(s.trim_prefix("limiar="))
		else:
			ids = s.split(",")
	_cam = Camera3D.new()
	_cam.fov = 60.0
	add_child(_cam)
	var sol := DirectionalLight3D.new()
	sol.rotation_degrees = Vector3(-50, 30, 0)
	add_child(sol)
	for id in ids:
		for d in DIST:
			_fila.append([id, d, -1])
		if _fotos:
			for n in 3:
				_fila.append([id, 3.0, n])
	_linhas.append("ator\tdist_m\ttriangulos\tchamadas\t(limiar de LOD %.1f px)" % get_viewport().mesh_lod_threshold)

func _process(_d: float) -> void:
	if _espera > 0:
		_espera -= 1
		if _espera == 0:
			var tri := RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME)
			var dc := RenderingServer.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME)
			if _atual[2] >= 0:
				_quadros.append(get_viewport().get_texture().get_image())
				if _quadros.size() == 3:
					_salvar_fotos(_atual[0])
				return
			var l := "%s\t%.0f\t%d\t%d" % [_atual[0], _atual[1], tri, dc]
			print(l)
			_linhas.append(l)
		return
	if _fila.is_empty():
		var f := FileAccess.open(ProjectSettings.globalize_path("res://").path_join("../production/qa/evidence/lod-medidas.txt").simplify_path(), FileAccess.WRITE)
		f.store_string("\n".join(_linhas) + "\n")
		get_tree().quit()
		return
	_atual = _fila.pop_front()
	var id: String = _atual[0]
	if _ator == null or _ator.name != id:
		if _ator != null:
			_ator.queue_free()
		var ps: PackedScene = load("res://assets/personagens/%s.glb" % id)
		_ator = ps.instantiate()
		_ator.name = id
		add_child(_ator)
		var ap: AnimationPlayer = _ator.find_child("AnimationPlayer", true, false)
		if ap != null and ap.has_animation("swIdle"):
			ap.play("swIdle")
	var d: float = _atual[1]
	_forcar(_atual[2])
	_cam.position = Vector3(0, 1.6, d) if _atual[2] < 0 else Vector3(1.2, 1.3, 2.6)
	_cam.look_at(Vector3(0, 1.0, 0))
	_espera = 4

## nivel −1: as faixas de distância do GLB; 0/1/2: só corpo / corpo_lod1 / corpo_lod2 à vista
func _forcar(nivel: int) -> void:
	for mi in _ator.find_children("corpo*", "MeshInstance3D", true, false):
		var g := mi as GeometryInstance3D
		if not g.has_meta("faixa"):
			g.set_meta("faixa", Vector2(g.visibility_range_begin, g.visibility_range_end))
		var f: Vector2 = g.get_meta("faixa")
		var nome := String(mi.name)
		var meu := (nome == "corpo" and nivel == 0) or nome == "corpo_lod%d" % nivel
		g.visibility_range_begin = f.x if nivel < 0 else 0.0
		g.visibility_range_end = f.y if nivel < 0 else 0.0
		g.visible = nivel < 0 or meu

func _salvar_fotos(id: String) -> void:
	var w := _quadros[0].get_width()
	var h := _quadros[0].get_height()
	var img := Image.create(w * 3, h, false, _quadros[0].get_format())
	for i in 3:
		img.blit_rect(_quadros[i], Rect2i(0, 0, w, h), Vector2i(w * i, 0))
	img.save_png(ProjectSettings.globalize_path("res://").path_join("../production/qa/evidence/lod-%s.png" % id).simplify_path())
	_quadros.clear()
