extends "res://game/jogo.gd"
## Teste com tela da Missão 1 v2 «A Mata Sem Volta» (modo "prova"): cartão de título, Pedra de Descanso
## acesa, HUD (penas e bússola), névoa enfeitiçada, marcos altos, rival com o visual do clã, cartões de
## falha e de resultado. Salva production/qa/evidence/m1-cena-*.png.
##   xvfb-run -a godot --rendering-driver opengl3 --rendering-method gl_compatibility \
##     --path lamina-godot res://game/teste/rodar_prova.tscn [-- <pasta das capturas>]
## Os passos teleportam Haruki (Mundo.teleportar) e apertam Usar pela entrada roteirizada; nada
## mexe nas regras da prova.

const MundoJ = preload("res://sim/jornada/mundo.gd")

var _t := 0.0
var _passo := 0
var _usar := false
var _pasta := ""
var _log := []

func _init() -> void:
	modo = "prova"
	mostrar_toque = true
	tem_arco = false

func _ready() -> void:
	_pasta = ProjectSettings.globalize_path("res://").path_join("../production/qa/evidence").simplify_path()
	var args := OS.get_cmdline_user_args()
	if args.size() > 0:
		_pasta = args[0]
	roteiro = _entrada
	await super()

func _entrada(_w) -> Dictionary:
	var o := {"x": 0.0, "y": 0.0, "sprint": false, "light": false, "heavy": false, "heavyHeld": false, "lightHeld": false, "swap": false, "dodge": false, "block": false, "blockPressed": false, "kick": false, "jump": false, "heal": false, "interact": _usar, "bag": false, "lock": false, "lookX": 0.0, "lookY": 0.0}
	_usar = false
	return o

func _foto(nome: String) -> void:
	await RenderingServer.frame_post_draw
	var img := get_viewport().get_texture().get_image()
	var c := _pasta.path_join("m1-cena-%s.png" % nome)
	DirAccess.make_dir_recursive_absolute(_pasta)
	img.save_png(c)
	var p: Dictionary = w.player
	print("captura %s t=%.1f estado=%s prova=%s pos=(%.1f, %.1f) fps=%.1f -> %s" % [nome, _t, p.state, prova.estado, p.x, p.z, Engine.get_frames_per_second(), c])

func _olhar(x: float, z: float) -> void:
	var p: Dictionary = w.player
	var a := atan2(x - p.x, z - p.z)
	p.yaw = a
	cam.yaw = a
	cam.input_yaw = a

func _ir(x: float, z: float, ox := 0.0, oz := -2.5) -> void:
	MundoJ.teleportar(w, x + ox, z + oz, 0.0)
	cam.px = w.player.x
	cam.pz = w.player.z
	_olhar(x, z)

func _rival(pid: String):
	for a in w.actors:
		if str(a.get("pid", "")) == pid:
			return a
	return null

func _process(delta: float) -> void:
	super(delta)
	if not pronto:
		return
	_t += delta
	_diag += delta
	if _diag > 20.0:
		_diag = 0.0
		print("diag passo=%d prova=%s t=%.1f pos=(%.1f, %.1f) estado=%s fps=%.1f" % [_passo, prova.estado, _t, w.player.x, w.player.z, w.player.state, Engine.get_frames_per_second()])
	if _ocupado:
		return
	_ocupado = true
	await _roteiro()
	_ocupado = false

var _ocupado := false
var _tentativas := 0
var _diag := 0.0

func _pedra0() -> Dictionary:
	return prova.M.pedras[0]

func _roteiro() -> void:
	match _passo:
		0:
			if _t > 1.5:
				await _foto("abertura")
				prova._abertura_t = 9.0
				prova.tocar_tela()
				_passo = 1
				_t = 0.0
		1:
			if prova.estado == "jogo" and _t > 0.5:
				var q := _pedra0()
				_ir(float(q.x), float(q.z), 0.8, -0.8)
				_passo = 2
				_t = 0.0
		2:
			# aperta Usar até a Pedra acender (pela sim)
			var q := _pedra0()
			var acesa := false
			for k in w.prova.pedras:
				if k.id == q.id and k.acesa:
					acesa = true
			if acesa:
				_passo = 3
				_t = 0.0
			elif _tentativas > 20:
				print("AVISO: a pedra %s não acendeu (perto=%s estado=%s)" % [q.id, str(w.prova.perto), w.player.state])
				_passo = 3
				_t = 0.0
			elif _t > 0.4:
				# a foto é da pedra, não da luta: quem estiver a < 20 m vai para longe (Usar pede herói livre)
				for a in w.actors:
					if a.team == "enemy" and Vector2(a.x - float(q.x), a.z - float(q.z)).length() < 20.0:
						a.x += 90.0
						a.okx = a.x
				if Vector2(w.player.x - float(q.x), w.player.z - float(q.z)).length() > 2.0:
					_ir(float(q.x), float(q.z), 0.8, -0.8)
				_usar = true
				_tentativas += 1
				_t = 0.0
		3:
			if _t > 0.8:
				var q := _pedra0()
				_ir(float(q.x), float(q.z), -2.0, -4.5)
				_olhar(float(q.x), float(q.z))
				_passo = 4
				_t = 0.0
		4:
			if _t > 1.2:
				var q := _pedra0()
				_olhar(float(q.x), float(q.z))
				await _foto("pedra-acesa")
				prova.evento({"type": "provaVaga", "id": "teste", "posicao": 2, "haruki": false})
				_passo = 5
				_t = 0.0
		5:
			if _t > 0.2:
				await _foto("hud")
				_passo = 6
				_t = 0.0
		6:
			# a névoa «errada» vista de fora, a 9 m da entrada
			var E: Dictionary = prova.M.enfeiticadas[0].entrada
			_ir(float(E.x), float(E.z), 0.0, -9.0)
			_passo = 7
			_t = 0.0
		7:
			if _t > 1.0:
				var E: Dictionary = prova.M.enfeiticadas[0].entrada
				_olhar(float(E.x), float(E.z))
				await _foto("nevoa")
				_passo = 8
				_t = 0.0
		8:
			# entra: a sim salta e a tela de névoa se desfaz
			var E: Dictionary = prova.M.enfeiticadas[0].entrada
			MundoJ.teleportar(w, float(E.x), float(E.z), 0.0)
			_passo = 9
			_t = 0.0
		9:
			if prova.hud._nev_t >= 0.0 and prova.hud._nev_t > 0.15:
				await _foto("enfeiticada")
				_passo = 10
				_t = 0.0
			elif _t > 3.0:
				print("AVISO: a trilha enfeitiçada não saltou")
				_passo = 10
				_t = 0.0
		10:
			# marcos altos: do início, olhando para a árvore morta
			var ini: Dictionary = prova.M.inicio
			var A: Dictionary = prova.M.marcosAltos[0]
			MundoJ.teleportar(w, float(ini.x), float(ini.z) + 20.0, 0.0)
			cam.px = w.player.x
			cam.pz = w.player.z
			_olhar(float(A.x), float(A.z))
			cam.pitch = 0.05
			_passo = 11
			_t = 0.0
		11:
			if _t > 1.2:
				var A: Dictionary = prova.M.marcosAltos[0]
				_olhar(float(A.x), float(A.z))
				cam.pitch = 0.05
				await _foto("marcos-altos")
				_passo = 12
				_t = 0.0
		12:
			var a = _rival("rv.reiko")
			if a != null:
				_ir(float(a.x), float(a.z), 1.0, -3.0)
				print("rival %s clan=%s em (%.1f, %.1f)" % [a.get("pid"), a.get("clan"), a.x, a.z])
			_passo = 13
			_t = 0.0
		13:
			if _t > 0.6:
				var a = _rival("rv.reiko")
				if a != null:
					_ir(float(a.x), float(a.z), 1.0, -3.0)
					a.yaw = atan2(w.player.x - a.x, w.player.z - a.z)
					cam.dist = 2.8
				await get_tree().create_timer(0.4).timeout
				await _foto("rival")
				_passo = 14
				_t = 0.0
		14:
			# a Torre Final de longe (35 m ao sul), acima das copas
			var F: Dictionary = prova.M.fim
			_ir(float(F.x), float(F.z), 0.0, -35.0)
			cam.pitch = 0.0
			_passo = 15
			_t = 0.0
		15:
			if _t > 1.2:
				var F: Dictionary = prova.M.fim
				_olhar(float(F.x), float(F.z))
				cam.pitch = 0.0
				await _foto("torre")
				_passo = 16
				_t = 0.0
		16:
			if _t > 0.3:
				# chega vivo à torre: Usar no círculo do fim (a sim classifica)
				var F: Dictionary = prova.M.fim
				_ir(float(F.x), float(F.z), 0.0, -2.0)
				_usar = true
				_passo = 17
				_t = 0.0
		17:
			if prova.estado != "fim" and _t > 0.5 and _t < 6.0:
				_usar = true
			if _t > 1.0 and (prova.estado == "fim" or _t > 6.0):
				var F: Dictionary = prova.M.fim
				_olhar(float(F.x), float(F.z))
				await _foto("resultado")
				_passo = 18
				_t = 0.0
		18:
			print("FIM quadros=%d passos=%d prova=%s classificacao=%s pedras=%s" % [stats.quadros, stats.passos, prova.estado, str(w.prova.get("classificacao", [])), str(w.prova.pedras.map(func(m): return m.acesa))])
			get_tree().quit()
