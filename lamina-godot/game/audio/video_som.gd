extends "res://game/jogo.gd"
## Gravação do som no jogo (QA de áudio, design/audio/som-missao1.md §6): a Missão 1 de verdade,
## com o robô de combate lutando contra lobos, javali e urso, uma armadilha, a névoa enfeitiçada,
## uma morte e a volta à Pedra. Grava o registro de eventos → sons (quadro a quadro) em JSON.
##   xvfb-run -a godot --rendering-driver opengl3 --rendering-method gl_compatibility \
##     --path lamina-godot --write-movie <x.avi> --fixed-fps 30 --resolution 960x540 \
##     res://game/audio/video_som.tscn -- <registro.json>
## Os passos teleportam Haruki (Mundo.teleportar); nada mexe nas regras da sim. Durante as lutas a
## vida é reposta (o vídeo precisa chegar ao fim), menos na luta com o urso, que termina em morte.

const MundoJ = preload("res://sim/jornada/mundo.gd")
const BotLuta = preload("res://sim/bot.gd")

## Robô de luta só contra quem está perto (o Bot da arena olha o mundo todo).
class BotPerto:
	var b = BotLuta.new()
	var lutar := true
	var andar := Vector2.ZERO   # direção (mundo) quando não luta
	var usar := false
	var w_ref = null

	## jogo.gd chama passo() no modo prova (o robô da jornada); aqui é o mesmo que jogar(w).
	func passo() -> Dictionary:
		return jogar(w_ref)

	func jogar(w) -> Dictionary:
		var p = w.player
		if not lutar:
			var i: Dictionary = preload("res://sim/sim.gd").emptyInput()
			i.mx = andar.x
			i.mz = andar.y
			i.interact = usar
			usar = false
			return i
		var lista := []
		for a in w.actors:
			if a.team == "enemy" and a.alive and Vector2(a.x - p.x, a.z - p.z).length() < 18.0:
				lista.append(a)
		var inp: Dictionary = b.jogar(w, lista)
		if lista.is_empty():
			inp.mx = andar.x
			inp.mz = andar.y
		return inp

var _t := 0.0
var _passo := 0
var _saida := ""
var _q0 := 0
var _marcos: Array = []   # [{q, nome}] trechos do roteiro
var _rb: BotPerto
var _imortal := true

func _init() -> void:
	modo = "prova"
	mostrar_toque = false
	tem_arco = false

func _ready() -> void:
	_saida = ProjectSettings.globalize_path("res://").path_join("../production/qa/evidence/som-jogo-registro.json").simplify_path()
	var args := OS.get_cmdline_user_args()
	if args.size() > 0:
		_saida = args[0]
	get_window().size = Vector2i(640, 360)
	await super()
	get_viewport().scaling_3d_scale = 0.6
	_q0 = Engine.get_process_frames()
	ponte_som.gravar = true
	_rb = BotPerto.new()
	_rb.w_ref = w
	_rb.lutar = false
	bot = _rb

func _marco(nome: String) -> void:
	_marcos.append({"q": Engine.get_process_frames(), "nome": nome})
	print("SOM-VIDEO %5.1fs %s" % [float(Engine.get_process_frames() - _q0) / 30.0, nome])

func _olhar(x: float, z: float) -> void:
	var p: Dictionary = w.player
	var a := atan2(x - p.x, z - p.z)
	p.yaw = a
	cam.yaw = a
	cam.input_yaw = a

func _ir(x: float, z: float, ox: float, oz: float) -> void:
	MundoJ.teleportar(w, x + ox, z + oz, 0.0)
	cam.px = w.player.x
	cam.pz = w.player.z
	_olhar(x, z)

func _grupo(id: String) -> Dictionary:
	for c in prova.M.criaturas:
		if str(c.id) == id:
			return c
	return {}

func _perigo(id: String) -> Dictionary:
	for c in prova.M.perigos:
		if str(c.id) == id:
			return c
	return {}

func _vivos_perto(r: float) -> int:
	var n := 0
	var p = w.player
	for a in w.actors:
		if a.team == "enemy" and a.alive and Vector2(a.x - p.x, a.z - p.z).length() < r:
			n += 1
	return n

func _process(delta: float) -> void:
	super(delta)
	if not pronto or _rb == null:
		return
	_t += 1.0 / 30.0
	var p = w.player
	if _imortal and p.alive:
		p.hp = maxf(float(p.hp), float(p.maxHp) * 0.6)
	_roteiro()

func _proximo() -> void:
	_passo += 1
	_t = 0.0

func _roteiro() -> void:
	match _passo:
		0:
			if _t < 0.05:
				_marco("cartao de titulo")
			if _t > 3.5:
				prova.tocar_tela()
				_proximo()
		1:
			# anda pela trilha (passos em terra) e sai dela (folhas)
			if _t < 0.05:
				_marco("andando: trilha e mato")
				_rb.andar = Vector2(sin(w.player.yaw), cos(w.player.yaw))
			if _t > 2.5:
				_rb.andar = Vector2(1, 0.3).normalized()
			if _t > 5.0:
				_proximo()
		2:
			var g := _grupo("cr.lobos2")
			_ir(float(g.x), float(g.z), 0.0, -9.0)
			_rb.andar = Vector2(0, 1)
			_rb.lutar = true
			_marco("lobos")
			_proximo()
		3:
			if _t > 26.0 or (_t > 6.0 and _vivos_perto(20.0) == 0):
				_proximo()
		4:
			# armadilha: a rede
			_rb.lutar = false
			var h := _perigo("pg.rede1")
			_ir(float(h.x), float(h.z), 0.0, -5.0)
			_rb.andar = Vector2(0, 1)
			_marco("rede")
			_proximo()
		5:
			if _t > 6.0:
				_proximo()
		6:
			var g := _grupo("cr.javali")
			_ir(float(g.x), float(g.z), 0.0, -10.0)
			_rb.andar = Vector2(0, 1)
			_rb.lutar = true
			_marco("javali")
			_proximo()
		7:
			if _t > 22.0 or (_t > 6.0 and _vivos_perto(25.0) == 0):
				_proximo()
		8:
			# névoa enfeitiçada: o leito vira «nevoa» (pássaros calam), depois sai
			_rb.lutar = false
			var z: Dictionary = prova.M.zonas[0]
			_ir(float(z.x), float(z.z), 0.0, -3.0)
			_rb.andar = Vector2.ZERO
			_marco("nevoa enfeiticada")
			_proximo()
		9:
			if _t > 6.0:
				_proximo()
		10:
			var g := _grupo("cr.urso")
			_ir(float(g.x), float(g.z), 0.0, -10.0)
			_rb.andar = Vector2(0, 1)
			_rb.lutar = true
			_marco("urso")
			_proximo()
		11:
			if _t > 14.0:
				# deixa o urso vencer: sem reposição de vida e sem defesa
				_imortal = false
				_rb.lutar = false
				_rb.andar = Vector2.ZERO
				w.player.hp = minf(float(w.player.hp), 12.0)
				_marco("urso vence (morte)")
				_proximo()
		12:
			if not w.player.alive or prova.estado != "jogo" or _t > 20.0:
				_marco("morte")
				_proximo()
		13:
			# espera a volta à Pedra (provaRetorno)
			if _t > 12.0 or (w.player.alive and _t > 3.0):
				_imortal = true
				_marco("de volta a pedra")
				_proximo()
		14:
			if _t > 5.0:
				_terminar()
				_proximo()

func _terminar() -> void:
	var out := {"fps": 30, "q0": _q0, "marcos": _marcos, "registro": ponte_som.registro}
	var f := FileAccess.open(_saida, FileAccess.WRITE)
	if f != null:
		f.store_string(JSON.stringify(out, " "))
		f.close()
	print("SOM-VIDEO fim: %d sons registrados -> %s" % [ponte_som.registro.size(), _saida])
	get_tree().quit()
