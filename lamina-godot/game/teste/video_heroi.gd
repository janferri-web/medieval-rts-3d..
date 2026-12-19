extends "res://game/jogo.gd"
## Demonstração gravável: o robô da simulação luta sozinho (só a espada), HUD visível, toque
## escondido. Sai depois de `duracao` s. Grave com o Movie Maker:
##   xvfb-run -a godot --rendering-driver opengl3 --rendering-method gl_compatibility \
##     --path lamina-godot --write-movie /tmp/f.png --fixed-fps 30 res://game/teste/video_heroi.tscn

@export var duracao := 16.0
var _t := 0.0

func _init() -> void:
	robo = true
	mostrar_toque = false
	# luta de ondas na Clareira, com o cenário completo da Floresta
	modo = "arena"
	regiao = "floresta"

func _process(delta: float) -> void:
	super(delta)
	if not pronto:
		return
	_t += delta
	if int(_t * 30.0) % 60 == 0:
		var p: Dictionary = w.player
		print("t=%.1f estado=%s hp=%.0f inimigos=%d onda=%d mortes=%d fps=%.0f" % [_t, p.state, p.hp, w.actors.filter(func(a): return a.team == "enemy" and a.alive).size(), w.wave, w.stats.kills, Engine.get_frames_per_second()])
		if OS.get_cmdline_user_args().has("--foto"):
			get_viewport().get_texture().get_image().save_png("/tmp/claude-0/s/871126873025/scratchpad/gG/foto_%02d.png" % int(_t))
	if _t >= duracao:
		print("FIM stats=", w.stats)
		get_tree().quit()
