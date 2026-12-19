extends "res://game/jogo.gd"
## Teste automático da fatia jogável (com tela): roda a luta com entrada roteirizada — corrida,
## combo de espada, esquiva, golpe forte, trava no alvo, defesa — e, com `tem_arco`, troca para o
## arco e atira. Salva capturas em production/qa/evidence/slice-AAAAMMDD-*.png e imprime estatísticas
## da simulação e o FPS.
##   xvfb-run -a godot --rendering-driver opengl3 --rendering-method gl_compatibility \
##     --path lamina-godot res://game/teste/rodar_slice.tscn [-- <pasta das capturas>]

## Com `modo = "jornada"` (padrão do jogo), o robô da jornada percorre a Floresta desde o início
## (nome do lugar, ervas com o botão "Usar", o primeiro encontro e o Ronin da Ponte); com
## `modo = "arena"`, a entrada roteirizada abaixo. Rode com --fixed-fps 30 para tempos estáveis.

## [início (s), fim (s), entrada] — campos no formato de Entrada.ler(); bordas valem no 1º quadro
var passos := [
	[0.5, 2.6, {"y": 1.0, "sprint": true}],          # corre para a clareira
	[2.6, 3.2, {"y": 1.0}],
	[3.3, 3.31, {"lock": true}],                     # trava no alvo
	[3.6, 3.61, {"light": true}],                    # combo □ □ □
	[3.95, 3.96, {"light": true}],
	[4.3, 4.31, {"light": true}],
	[5.0, 5.01, {"x": -1.0, "dodge": true}],         # esquiva para o lado
	[5.6, 5.61, {"heavy": true}],                    # forte △
	[6.6, 7.6, {"block": true}],                     # defesa
	[7.8, 7.81, {"light": true}],
	[8.1, 8.11, {"light": true}],
	[8.6, 9.4, {"x": 1.0, "y": 0.4}],                # anda travado (mistura direcional)
	[9.6, 9.61, {"swap": true}],                     # arco (só se tem_arco)
	[10.6, 10.61, {"light": true}],                  # tiro rápido
	[11.2, 12.4, {"heavyHeld": true, "heavy": true}],  # tiro tenso (segura △)
	[12.6, 12.61, {"light": true}],
	[13.4, 13.41, {"swap": true}],
	[14.0, 16.0, {"auto": true}],                    # robô termina a luta
]
var capturas := [2.0, 3.75, 5.15, 5.9, 8.9, 11.0, 12.5, 15.5]
var duracao := 16.5
var _t := 0.0
var _feitas := 0
var _prev := {}
var _fps := []
var _bot_teste = null
var _data := ""

var capturas_jornada := [1.8, 4.6, 11.0, 12.6, 14.0, 22.0, 25.0]

func _init() -> void:
	mostrar_toque = true
	tem_arco = false
	if modo == "jornada":
		passos = [[0.2, 999.0, {"auto": true}]]
		capturas = capturas_jornada
		duracao = 26.0

func _ready() -> void:
	var d := Time.get_date_dict_from_system()
	_data = "%04d%02d%02d" % [d.year, d.month, d.day]
	roteiro = _entrada
	await super()

func _entrada(_w) -> Dictionary:
	var o := {"x": 0.0, "y": 0.0, "sprint": false, "light": false, "heavy": false, "heavyHeld": false, "lightHeld": false, "swap": false, "dodge": false, "block": false, "blockPressed": false, "kick": false, "jump": false, "heal": false, "interact": false, "bag": false, "lock": false, "lookX": 0.0, "lookY": 0.0}
	var auto := false
	for p in passos:
		if _t >= p[0] and _t < p[1]:
			var e: Dictionary = p[2]
			if e.get("auto", false):
				auto = true
			for k in e:
				if k in ["light", "heavy", "dodge", "swap", "lock", "jump", "kick", "heal"]:
					if not _prev.has(p):
						o[k] = true
				elif k == "block":
					o.block = true
					o.blockPressed = not _prev.has(p)
				elif k != "auto":
					o[k] = e[k]
			_prev[p] = true
	if auto and bot == null:
		bot = BotJornada.new(w, sim) if modo == "jornada" else Bot.new()
	return o

func _process(delta: float) -> void:
	super(delta)
	if not pronto:
		return
	_t += delta
	if delta > 0.0:
		_fps.append(1.0 / delta)
	if _feitas < capturas.size() and _t >= capturas[_feitas]:
		_feitas += 1
		var n := _feitas
		await RenderingServer.frame_post_draw
		var img := get_viewport().get_texture().get_image()
		var pasta := ProjectSettings.globalize_path("res://").path_join("../production/qa/evidence").simplify_path()
		var args := OS.get_cmdline_user_args()
		if args.size() > 0:
			pasta = args[0]
		var caminho := pasta.path_join("slice-%s-%s%d.png" % [_data, "jornada-" if modo == "jornada" else "", n])
		DirAccess.make_dir_recursive_absolute(caminho.get_base_dir())
		img.save_png(caminho)
		var p: Dictionary = w.player
		print("captura %d t=%.2f estado=%s arma=%s lock=%s pos=(%.1f, %.1f) y=%.2f chao=%.2f prompt=%s fps=%.1f -> %s" % [n, _t, p.state, p.weapon, str(w.lock), p.x, p.z, p.y, _chao(p.x, p.z), hud.prompt_txt, Engine.get_frames_per_second(), caminho])
	if _t >= duracao:
		var media := 0.0
		for f in _fps:
			media += f
		media /= maxf(1.0, _fps.size())
		print("FIM t=%.1f quadros=%d passos_sim=%d fps_medio=%.1f stats=%s" % [_t, stats.quadros, stats.passos, media, str(w.stats)])
		get_tree().quit()
