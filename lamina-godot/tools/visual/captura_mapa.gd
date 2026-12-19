extends "res://game/jogo.gd"
## Captura o mapa com ângulos fixos, para comparar antes/depois do trabalho de visual (Frente 3).
## Não muda o jogo: herda game/jogo.gd, esconde a interface e, depois de cada quadro, põe a câmera
## numa pose fixa em relação ao herói parado no início da jornada.
##   xvfb-run -a godot --rendering-driver opengl3 --rendering-method gl_compatibility \
##     --resolution 1280x720 --fixed-fps 30 --path lamina-godot res://tools/visual/captura_mapa.tscn \
##     -- <prefixo: antes|depois> [celular] [pasta]
## Saída: <pasta>/mapa-<prefixo>[-celular]-<pose>.png (pasta padrão: production/qa/evidence).

## [nome, deslocamento da câmera (x, y, z) em relação ao herói, alvo (x, y, z) em relação ao herói]
const POSES := [
	["heroi", Vector3(-3.2, 2.4, -5.2), Vector3(0.0, 1.4, 0.0)],
	["trilha", Vector3(2.5, 1.6, -4.0), Vector3(-4.0, 1.2, 14.0)],
	["paisagem", Vector3(-10.0, 14.0, -16.0), Vector3(10.0, 0.0, 30.0)],
	["contraluz", Vector3(2.0, 2.2, 5.5), Vector3(-1.0, 2.0, -12.0)],
]
const T_INICIO := 2.5   # s: espera o cenário e as sombras assentarem
const T_POSE := 0.6

var _prefixo := "antes"
var _pasta := ""
var _t := 0.0
var _i := 0
var _base := Vector3.ZERO
var _fps := []

func _init() -> void:
	mostrar_toque = false
	var a := OS.get_cmdline_user_args()
	if a.size() > 0:
		_prefixo = a[0]
	if a.has("celular"):
		celular = true
		_prefixo += "-celular"
	for s in a:
		if s.begins_with("/"):
			_pasta = s
	if _pasta == "":
		_pasta = ProjectSettings.globalize_path("res://").path_join("../production/qa/evidence").simplify_path()

func _process(delta: float) -> void:
	super(delta)
	if not pronto:
		return
	hud.visible = false
	toque.visible = false
	if _t == 0.0:
		var p: Dictionary = w.player
		_base = Vector3(p.x, _chao(p.x, p.z), p.z)
	_t += delta
	if delta > 0.0 and _t > 1.0:
		_fps.append(1.0 / delta)
	var k := clampi(int(floor((_t - T_INICIO) / T_POSE)), 0, POSES.size() - 1)
	var pose: Array = POSES[k]
	var olho: Vector3 = _base + pose[1]
	olho.y = maxf(olho.y, _chao(olho.x, olho.z) + 1.0)
	camera.global_position = olho
	camera.look_at(_base + pose[2], Vector3.UP)
	# captura no fim de cada janela de pose (sombras e LOD já trocados)
	var alvo_t := T_INICIO + (_i + 1) * T_POSE - 0.05
	if _i < POSES.size() and _t >= alvo_t and k == _i:
		var nome: String = POSES[_i][0]
		_i += 1
		await RenderingServer.frame_post_draw
		var img := get_viewport().get_texture().get_image()
		DirAccess.make_dir_recursive_absolute(_pasta)
		var cam_ := _pasta.path_join("mapa-%s-%s.png" % [_prefixo, nome])
		img.save_png(cam_)
		print("captura %s -> %s" % [nome, cam_])
		if _i >= POSES.size():
			var m := 0.0
			for f in _fps:
				m += f
			print("FIM fps_medio=%.1f (xvfb/llvmpipe, só comparativo) info=%s" % [m / maxf(1.0, _fps.size()), _info_render()])
			get_tree().quit()

func _info_render() -> String:
	var rs := RenderingServer
	return "draw_calls=%d objetos=%d primitivas=%d vram_tex=%.1fMB" % [
		rs.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_DRAW_CALLS_IN_FRAME),
		rs.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_OBJECTS_IN_FRAME),
		rs.get_rendering_info(RenderingServer.RENDERING_INFO_TOTAL_PRIMITIVES_IN_FRAME),
		rs.get_rendering_info(RenderingServer.RENDERING_INFO_TEXTURE_MEM_USED) / 1048576.0]
