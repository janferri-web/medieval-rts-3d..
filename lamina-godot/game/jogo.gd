class_name Jogo
extends Node3D
## Cena principal da fatia jogável: o herói luta na Floresta.
##
## "A simulação manda; a cena desenha" (docs/ARQUITETURA.md): `sim.gd` avança em passos fixos de
## 1/60 s com a entrada lida (relativa à câmera), gera eventos, e aqui ficam a câmera, as vistas dos
## atores, os efeitos e a interface. Porte do laço `frame()` e de `handleEvents` de
## coroas/src/lamina/main.js (só o que a fatia usa).
##
## Chão: a simulação continua plana (y relativo ao chão local, como no navegador); o relevo entra
## pelos ganchos do sim — `w.alturaEm` (Callable) e o terreno da região (sim/jornada/terreno.gd).
## Dois modos: "jornada" (a região inteira: encontros, itens, santuários; porte de jornada/vista.js)
## e "arena" (ondas na Clareira, para testes de combate).

const Sim = preload("res://sim/sim.gd")
const Bot = preload("res://sim/bot.gd")
const RegiaoJogo = preload("res://game/mundo/regiao_jogo.gd")
const Navegacao = preload("res://sim/jornada/navegacao.gd")
const BotJornada = preload("res://sim/jornada/bot_jornada.gd")
const Equip = preload("res://sim/jornada/equipamento.gd")
const DT := 1.0 / 60.0
const EDGES := ["light", "heavy", "dodge", "blockPressed", "kick", "jump", "heal", "lock", "swap", "interact"]

## "jornada" (a região, como no navegador) ou "arena" (ondas na clareira)
@export var modo := "jornada"
## região (data/<regiao>); cai para floresta-node se a do navegador não existir
@export var regiao := "floresta"
## arena: centro da luta (x, z) — a Clareira dos Guerreiros
@export var centro := Vector2(2.0, 8.0)
## ondas de inimigos (tipos de FOES/INIMIGOS com GLB em assets/personagens)
var ondas := [
	{"name": "Saqueadores da clareira", "foes": ["bandido", "bandido", "lanceiroBandido"]},
	{"name": "Guerreiros da clareira", "foes": ["ashigaru", "bandido", "lanceiroBandido", "bandido"]},
]
## o herói começa só com a espada (o arco vem depois na jornada)
@export var tem_arco := false
## robô joga (demonstração/vídeo)
@export var robo := false
## controles de toque visíveis (no celular sempre)
@export var mostrar_toque := true
@export var semente := 1

var sim = Sim.new()
var w: Dictionary
var T          # sim/jornada/terreno.gd
var R: Dictionary          # região (sim/regiao.gd)
var celular := OS.has_feature("mobile")
## distância (m) até onde os atores ganham vista (a jornada tem dezenas de inimigos parados)
var raio_vistas := 60.0
var luzes: LuzesCenario
var marcas: MarcasJornada
var camera: Camera3D
var cam: CameraJogo
var hud: HudJogo
var toque: ToqueJogo
var fx: Efeitos
var sol: DirectionalLight3D
var atores: Node3D
var vistas := {}            # id → VistaAtor
var bot = null
var _acc := 0.0
var _vitima = null
var _lento_t := 0.0
var _lento_k := 1.0
var _pend := {}
var pronto := false
## entrada roteirizada (testes): Callable(w) -> Dictionary no formato de Entrada.ler(), ou null
var roteiro = null
var stats := {"quadros": 0, "passos": 0}

func _ready() -> void:
	for k in EDGES:
		_pend[k] = false
	var pasta := "res://data/" + regiao
	if not FileAccess.file_exists(pasta + "/regiao.json"):
		pasta = "res://data/floresta-node"
	R = RegiaoJogo.carregar(pasta)
	T = R.terreno
	if modo == "jornada" and R.get("nav") == null:
		# motor do Godot (AStarGrid2D): o "gd" do porte trava quadros nas buscas longas
		R.nav = Navegacao.new(T, {"motor": "astar"})
	var info: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(pasta + "/regiao.json")).terreno
	var amb := {}
	if FileAccess.file_exists(pasta + "/ambiente.json"):
		amb = JSON.parse_string(FileAccess.get_file_as_string(pasta + "/ambiente.json"))
	# o Terrain3D cria os dados no _ready: espera um quadro dentro da árvore
	await get_tree().process_frame
	CenarioFloresta.terreno(self, info, pasta)
	sol = CenarioFloresta.luz(self, amb, celular)
	if FileAccess.file_exists(pasta + "/cenario.json"):
		var t0 := Time.get_ticks_msec()
		var c := CenarioFloresta.cenario(self, pasta, celular, [centro.x, centro.y, 16.0] if modo == "arena" else [])
		print("cenário: %d nós, %d plantas, %d ms" % [c.nos, c.instancias, Time.get_ticks_msec() - t0])
		luzes = LuzesCenario.new()
		luzes.name = "Luzes"
		add_child(luzes)
		luzes.configurar(c.luzes, amb.get("luzesPontuais", {}), celular)
	else:
		CenarioFloresta.troncos(self, T, centro, 70.0)
	atores = Node3D.new()
	atores.name = "Atores"
	add_child(atores)
	fx = Efeitos.new()
	fx.name = "Efeitos"
	fx.altura = T.alturaEm
	add_child(fx)
	marcas = MarcasJornada.new()
	marcas.name = "Marcas"
	marcas.altura = T.alturaEm
	add_child(marcas)
	camera = Camera3D.new()
	camera.near = 0.1
	camera.far = 600.0
	add_child(camera)
	camera.current = true
	camera.fov = float(amb.get("render", {}).get("fov", camera.fov))
	if luzes != null:
		luzes.camera = camera
	cam = CameraJogo.new(camera, T)
	var ui := CanvasLayer.new()
	add_child(ui)
	hud = HudJogo.new()
	hud.camera = camera
	hud.altura = T.alturaEm
	ui.add_child(hud)
	toque = ToqueJogo.new()
	toque.visible = mostrar_toque or OS.has_feature("mobile")
	if not tem_arco:
		for b in toque.botoes.duplicate():
			if b.act == "swap":
				toque.botoes.erase(b)
	ui.add_child(toque)
	hud.mostrar_prompt = not toque.visible
	novo_mundo()
	pronto = true

## Começa (ou recomeça) a luta.
func novo_mundo() -> void:
	for id in vistas:
		vistas[id].liberar()
		fx.esquecer_rastro(id)
	vistas.clear()
	bot = null
	if modo == "jornada":
		w = sim.createWorld({"seed": semente, "difficulty": "normal", "jornada": R})
		w.alturaEm = T.alturaEm
		var p0: Dictionary = w.player
		if not p0.has("maxStamina") or float(p0.get("maxStamina", 0.0)) <= 0.0:
			p0.maxStamina = sim.FOLEGO.max
			p0.stamina = p0.maxStamina
		if robo:
			bot = BotJornada.new(w, sim)
	else:
		w = sim.createWorld({"seed": semente, "difficulty": "normal", "waves": ondas})
		# a arena vira a clareira: sem muro (raio enorme), obstáculos/paredes/bloqueio da região
		w.map.obstacles = []
		w.map.radius = 1.0e5
		w.map.terreno = T
		w.alturaEm = T.alturaEm
		var gates := []
		for i in 4:
			var a := (float(i) / 4.0) * TAU + PI / 4.0
			var g := Vector2(centro.x + sin(a) * 14.0, centro.y + cos(a) * 14.0)
			# portão fora do bloqueio: aproxima do centro até achar chão livre
			var k := 1.0
			while T.bloqueado(g.x, g.y) and k > 0.3:
				k -= 0.1
				g = centro + (g - centro) * k
			gates.append({"x": g.x, "z": g.y, "yaw": wrapf(a + PI, -PI, PI)})
		w.map.gates = gates
		var pa: Dictionary = w.player
		pa.x = centro.x
		pa.z = centro.y - 8.0
		pa.yaw = 0.0
		# fôlego (regras da jornada): a barra verde
		w.rules = {"folego": true}
		pa.maxStamina = sim.FOLEGO.max
		pa.stamina = pa.maxStamina
		if robo:
			bot = Bot.new()
	var p: Dictionary = w.player
	cam.yaw = p.yaw
	cam.input_yaw = p.yaw
	cam.px = p.x
	cam.pz = p.z
	hud.w = w
	hud.finisher_range = float(sim.TUNING.finisher.range)
	hud.vistas = vistas

func _unhandled_input(ev: InputEvent) -> void:
	if ev is InputEventKey and ev.pressed and not ev.echo and ev.keycode == KEY_F5:
		novo_mundo()

func _process(delta: float) -> void:
	if not pronto:
		return
	stats.quadros += 1
	var rdt := minf(0.1, delta)
	var raw: Dictionary = Entrada.ler()
	if roteiro != null:
		raw = roteiro.call(w)
	if not tem_arco:
		raw.swap = false
	for k in EDGES:
		_pend[k] = _pend[k] or bool(raw.get(k, false))
	var sim_dt := 0.0
	cam.stick_held = Vector2(raw.x, raw.y).length() > 0.2
	var ei: Array = cam.eixos()
	var fwd: Vector2 = ei[0]
	var right: Vector2 = ei[1]
	var inp := Sim.emptyInput()
	inp.mx = fwd.x * raw.y + right.x * raw.x
	inp.mz = fwd.y * raw.y + right.y * raw.x
	inp.sprint = raw.sprint
	inp.heavyHeld = raw.heavyHeld
	inp.lightHeld = raw.lightHeld
	inp.block = raw.block
	inp.aimYaw = cam.yaw
	# toque: a sim dá 0,18 s de janela de aparo (assistência pela latência da tela)
	inp["toque"] = Entrada.modo_toque
	for k in EDGES:
		inp[k] = _pend[k]
	var k_t := 1.0
	if _lento_t > 0.0:
		_lento_t -= rdt
		# entra e sai suave (o último terço volta à velocidade normal)
		k_t = lerpf(1.0, _lento_k, clampf(_lento_t / 0.12, 0.0, 1.0))
	_acc += rdt * k_t
	var first := true
	var t0: float = w.t
	var had_lock = w.lock
	while _acc >= DT:
		var i: Dictionary
		if bot != null:
			i = bot.passo() if modo == "jornada" else bot.jogar(w)
			if not tem_arco:
				i.swap = false
		elif first:
			i = inp
		else:
			i = inp.duplicate()
			for k in EDGES:
				i[k] = false
		sim.step(w, DT, i)
		stats.passos += 1
		if first:
			for k in EDGES:
				_pend[k] = false
			if i.get("lock", false) and w.lock == null and had_lock == null:
				cam.recenter = 0.6
		_eventos()
		first = false
		_acc -= DT
	sim_dt = w.t - t0
	_desenhar_atores(sim_dt)
	cam.atualizar(rdt, w, raw, sim.TUNING)
	fx.sincronizar_flechas(w.arrows, sim_dt)
	# no hit-stop as partículas andam a 25 % do tempo real; a vítima treme ±3 cm
	fx.atualizar(sim_dt if sim_dt > 0.0 else rdt * 0.25)
	if w.hitstop > 0.0 and _vitima != null and vistas.has(_vitima):
		vistas[_vitima].raiz.position += Vector3(randf_range(-0.03, 0.03), 0.0, randf_range(-0.03, 0.03))
	_brilho_vermelho()
	var pv0: VistaAtor = vistas.get(w.player.id)
	if pv0 != null:
		pv0.desbotar_perto(camera.global_position)
	if sol != null:
		# a sombra acompanha o herói (o sol só gira; a cascata segue a câmera)
		pass
	toque.definir_arma(str(w.player.get("weapon", "sword")))
	var J = w.get("jornada")
	if J != null:
		marcas.atualizar(J, rdt, camera.global_position, func(id): return Equip.itemDef(str(id)))
	var pr = J.prompt if J != null else null
	hud.prompt_txt = str(pr.texto) if pr != null else ""
	hud.prompt_bloqueado = pr != null and bool(pr.get("bloqueado", false))
	toque.definir_usar(hud.prompt_txt, hud.prompt_bloqueado)
	hud.atualizar(rdt)

func _chao(x: float, z: float) -> float:
	return sim.alturaChao(w, x, z)

func _desenhar_atores(sim_dt: float) -> void:
	var lock_on: bool = w.lock != null
	var vivos := {}
	var cx := camera.global_position.x
	var cz := camera.global_position.z
	for actor in w.actors:
		var id: int = actor.id
		# só ganham vista os atores perto (folga de 15 m para não piscar na borda)
		var lim := raio_vistas + (15.0 if vistas.has(id) else 0.0)
		if actor.team != "player" and (absf(actor.x - cx) > lim or absf(actor.z - cz) > lim):
			continue
		vivos[id] = true
		var v: VistaAtor = vistas.get(id)
		if v == null:
			v = VistaAtor.new(actor, atores)
			v.tem_arco = tem_arco
			vistas[id] = v
		if actor.team == "player":
			v.equipamento(actor)
		v.animar(actor, w, sim.TUNING, sim_dt, _chao(actor.x, actor.z), lock_on)
		if sim_dt > 0.0:
			_rastro(v, actor, sim_dt)
	for id in vistas.keys():
		if not vivos.has(id):
			vistas[id].liberar()
			fx.esquecer_rastro(id)
			vistas.erase(id)

## updateTrail: rastro da lâmina durante o corte
func _rastro(v: VistaAtor, actor: Dictionary, dt: float) -> void:
	if v.arma == null or v.kind == "sp" or v.kind == "ar":
		return
	var on := false
	var cor := Color(1, 0.86, 0.7)
	var forca := 1.0
	var m = actor.get("move")
	if actor.state == "attack" and m != null:
		var t: float = actor.moveT
		var mk: String = str(m.get("key", ""))
		var pre := 0.06 if mk == "HC" else (0.09 if actor.team == "player" else 0.16)
		var tr = m.get("trail")
		if tr is Array and tr.size() >= 2:
			on = t > float(tr[0]) and t < float(tr[1])
		else:
			on = t > float(m.hit) - pre and t < float(m.get("hitEnd", m.hit)) + (0.3 if mk == "HC" else 0.1)
		if actor.team == "player":
			forca = 1.7 if m.get("leap") else (1.4 if m.get("heavy") else 1.0)
			cor = Color(1, 0.96, 0.9) if m.get("leap") else (Color(0.6, 0.85, 1) if mk == "C" else (Color(1, 0.62, 0.35) if m.get("heavy") else Color(1, 0.86, 0.7)))
		else:
			cor = Color(1, 0.12, 0.05) if m.get("red") else Color(0.9, 0.85, 0.8)
	elif actor.state == "finisher":
		var st: float = actor.st
		on = (st > 0.16 and st < 0.34) or (st > 0.78 and st < 0.95)
		cor = Color(1, 0.2, 0.12)
		forca = 1.5
	if not v.arma.visible:
		on = false
	fx.rastro(v.ator_id, v.ponto_lamina(0.0), v.ponto_lamina(1.0), on, cor, forca, dt)

func _ator(id):
	for a in w.actors:
		if a.id == id:
			return a
	return null

## Golpe vermelho (não dá para aparar): brilho vermelho na lâmina, em 3D, no lugar do "!".
func _brilho_vermelho() -> void:
	for a in w.actors:
		if a.team != "enemy" or not a.alive or not a.get("red", false) or a.state != "attack":
			continue
		var v: VistaAtor = vistas.get(a.id)
		if v == null or v.arma == null:
			continue
		var k := 0.75 + 0.25 * sin(w.t * 26.0)
		fx.burst(v.ponto_lamina(0.8), Color(1.0, 0.1, 0.04) * k, 2, 0.09, 0.15, 0.0)

## Ganchos de som (vazios até o áudio chegar): nome do evento, volume relativo.
func _som(_nome: String, _vol := 1.0) -> void:
	pass

## Câmera lenta da cena (não mexe no tempo da simulação: só no quanto ela anda por quadro).
func _lento(dur: float, escala: float) -> void:
	if _lento_t > 0.0 and _lento_k <= escala:
		_lento_t = maxf(_lento_t, dur)
		return
	_lento_t = dur
	_lento_k = escala

func _tipo_item(e: Dictionary) -> String:
	var k := str(e.get("kind", ""))
	match k:
		"arma":
			return "Arma"
		"armadura":
			return "Veste"
		"moeda", "moedas":
			return "Moedas"
	return "Item"

## handleEvents: eventos da simulação → efeitos, som (a fazer), câmera e interface
func _eventos() -> void:
	for e in w.events:
		var who = e.get("who")
		var v: VistaAtor = vistas.get(who) if who != null else null
		var actor = _ator(who) if who != null else null
		var dir := Vector3.ZERO
		if e.get("dir") != null:
			dir = Vector3(sin(float(e.dir)), 0, cos(float(e.dir)))
		var hy := 0.0
		if e.get("x") != null:
			hy = _chao(e.x, e.z)
		elif actor != null:
			hy = _chao(actor.x, actor.z)
		var sc := 1.0
		if actor != null and actor.get("F") is Dictionary:
			sc = float(actor.F.get("scale", 1.0))
		match str(e.type):
			"swing":
				if v != null:
					v.attack_serial += 1
			"enemySwing":
				if v != null:
					v.swing_n += 1
					if e.get("red", false):
						v.flash = 1.0
						v.flash_color = Color(2, 0.1, 0.05)
			"glint":
				# brilho no aço (hora de aparar): clarão branco e risquinhos na lâmina, em 3D
				if v != null:
					var gp := v.ponto_lamina(0.7)
					fx.clarao(gp, 0.8, Color(1, 0.96, 0.86))
					fx.faiscas(gp, Vector3.ZERO, 4, 0.3, 2.0)
				_som("glint")
			"hit":
				var hp := Vector3(e.x, 1.15 * sc + hy, e.z)
				var pesado: bool = e.get("heavy", false)
				fx.sangue(hp, dir, 50 if pesado else 34, 1.3 if pesado else 1.0)
				fx.faiscas(hp, dir, 10 if pesado else 5, 0.6, 2.0)
				fx.clarao(hp, 1.4 if pesado else 0.8)
				cam.shake(0.42 if pesado else 0.22)
				cam.empurrao += dir * (0.12 if pesado else 0.06)
				_vitima = who
				_som("hit")
				cam.fov_kick -= 3.0 if e.get("heavy", false) else 1.2
				if v != null:
					v.flash = 1.0
					v.flash_color = Color(1.4, 1.2, 1.1)
					v.hurt_n += 1
			"deflect":
				fx.faiscas(Vector3(e.x, 1.25 + hy, e.z), dir, 26, 1.2, 3.0)
				fx.clarao(Vector3(e.x, 1.25 + hy, e.z), 0.9)
				cam.shake(0.2)
			"postureBreak":
				fx.clarao(Vector3(e.x, 1.4 + hy, e.z), 1.2, Color(1, 0.8, 0.4))
				fx.faiscas(Vector3(e.x, 1.4 + hy, e.z), dir, 30, 1.0, 3.0)
				hud.pulso_postura(who)
				_lento(0.4, 0.35)
				_som("postureBreak")
			"death":
				fx.sangue(Vector3(e.x, 1.1 + hy, e.z), dir, 60, 1.2)
				if v != null:
					v.dying_since = w.t
			"finisherStart":
				cam.cine_side = -cam.cine_side
				if v != null:
					v.executed_at = w.t
			"finisher":
				var hp := Vector3(e.x, 1.25 + hy, e.z)
				fx.sangue(hp, dir, 120, 1.6)
				fx.sangue(hp, -dir, 40, 0.8)
				cam.shake(0.7)
				hud.tint(Color(0.55, 0, 0), 0.35, 0.18)
				if e.get("survived", false) and v != null:
					v.executed_at = -1.0
			"parry":
				var hp := Vector3(e.x, 1.35 + hy, e.z)
				fx.faiscas(hp, dir, 60, 1.8, 4.0)
				fx.clarao(hp, 1.4, Color(1, 0.94, 0.75))
				cam.empurrao -= dir * 0.08
				cam.shake(0.35)
				hud.tint(Color.WHITE, 0.28, 0.08)
				_som("parry")
				cam.punch = 1.0
				var pv: VistaAtor = vistas.get(w.player.id)
				if pv != null:
					var n: int = pv.block_anim.n + 1 if pv.block_anim != null else 1
					pv.block_anim = {"name": "blParry", "t": 0.0, "dur": 0.32, "n": n}
					pv.flash = 1.0
					pv.flash_color = Color(0.8, 1.4, 2.0)
				if v != null:
					v.flash = 1.0
					v.flash_color = Color(0.8, 1.2, 2.0)
			"block":
				fx.faiscas(Vector3(e.x, 1.3 + hy, e.z), dir, 18, 1.0, 3.0)
				fx.clarao(Vector3(e.x, 1.3 + hy, e.z), 0.8)
				cam.shake(0.18)
				var pv: VistaAtor = vistas.get(w.player.id)
				if pv != null:
					var n: int = pv.block_anim.n + 1 if pv.block_anim != null else 1
					pv.block_anim = {"name": "klBlockHit", "t": 0.0, "dur": 0.3, "n": n}
			"guardBreak":
				_som("guardBreak")
				cam.shake(0.4)
			"dodge":
				if v != null:
					v.dodge_n += 1
			"foeEvade":
				if v != null:
					v.evade_n += 1
				fx.anel(Vector3(e.x, hy, e.z), 0.8, Color(0.78, 0.69, 0.56), 0.25)
			"duck":
				if v != null:
					v.duck_n += 1
				fx.poeira(Vector3(e.x, hy, e.z), 8)
			"issen":
				if v != null:
					v.issen_n += 1
				_som("issen")
				hud.tint(Color.WHITE, 0.55, 0.1)
				cam.punch = 1.0
			"issenHit":
				var hp := Vector3(e.x, 1.15 * sc + hy, e.z)
				fx.sangue(hp, dir, 90 if e.get("kill", false) else 60, 1.4)
				cam.shake(0.45)
				_som("issenHit")
				if v != null:
					v.flash = 1.0
					v.flash_color = Color(2, 1.7, 1.2)
					v.hurt_n += 1
			"perfectDodge":
				_lento(0.3, 0.5)
				_som("perfectDodge")
				cam.punch = 1.0
				hud.tint(Color(0.31, 0.47, 0.78), 0.22, 0.5)
			"hurt":
				fx.sangue(Vector3(e.x, 1.2 + hy, e.z), dir, 34 if e.get("heavy", false) else 18, 1.0)
				cam.shake(0.65 if e.get("heavy", false) else 0.4)
				hud.tint(Color(0.63, 0, 0), 0.9, 0.22)
				if v != null:
					v.hurt_n += 1
					v.flash = 1.0
					v.flash_color = Color(1.6, 0.2, 0.1)
			"swapStart":
				if v != null:
					v.swap_n += 1
			"swap":
				_som("swap")
			"draw":
				if v != null:
					v.shot_n += 1
					v.last_sky = false
			"arrowFire":
				if e.get("kind") == "full":
					cam.fov_kick -= 2.5
					cam.shake(0.14)
			"arrowHit":
				var hp := Vector3(e.x, float(e.y) + hy, e.z)
				var k: String = str(e.get("kind", ""))
				if k != "blast" and not e.get("noStick", false):
					fx.sangue(hp, dir, 18 if e.get("crit", false) else (22 if k == "full" else 7), 1.1 if k == "full" else 0.6)
					if v != null:
						fx.cravar(hp, Vector3(e.vx, e.vy, e.vz), k, v.raiz, 0.18 + randf() * 0.1)
				var cor := Color("#ffd040") if e.get("crit", false) else (Color("#ffb070") if k == "full" or k == "blast" else Color.WHITE)
				_som("arrowHit")
				var _c := cor
				if v != null:
					v.flash = 1.0
					v.flash_color = Color(1.4, 1.2, 1.1)
					v.hurt_n += 1
			"arrowBlock":
				fx.faiscas(Vector3(e.x, float(e.y) + hy, e.z), Vector3.ZERO, 22 if e.get("strong", false) else 10, 1.0)
			"arrowStick":
				if not e.get("wall", false):
					fx.cravar(Vector3(e.x, float(e.y) + hy, e.z), Vector3(e.vx, e.vy, e.vz), str(e.get("kind", "")))
					fx.poeira(Vector3(e.x, float(e.y) + hy, e.z), 3)
			"blast":
				fx.explosao(Vector3(e.x, float(e.get("y", 0.5)) + hy, e.z), float(e.get("r", 3.0)))
				hud.tint(Color(1, 0.47, 0.12), 0.18, 0.15)
			"jump", "vault":
				if v != null:
					v.jump_n += 1
			"land":
				if v != null:
					v.jump_n += 1
				if e.get("hard", false):
					cam.shake(0.15)
				fx.anel(Vector3(e.x, hy, e.z), 0.9, Color(0.78, 0.69, 0.56), 0.3)
			"leap":
				fx.anel(Vector3(e.x, hy + float(e.get("y", 0.0)), e.z), 0.8, Color(0.78, 0.69, 0.56), 0.3)
				if v != null:
					v.jump_n += 1
			"leapLand":
				cam.shake(0.45 if e.get("move") == "JF" else 0.25)
				fx.anel(Vector3(e.x, hy, e.z), 2.2 if e.get("move") == "JF" else 1.6, Color(0.85, 0.75, 0.63), 0.35)
				fx.faiscas(Vector3(e.x, hy + 0.1, e.z), Vector3.ZERO, 26 if e.get("move") == "JF" else 14, 1.0)
			"plunge":
				cam.shake(0.6)
				fx.anel(Vector3(e.x, hy, e.z), 3.0, Color(1, 0.85, 0.63), 0.4)
				fx.faiscas(Vector3(e.x, hy + 0.1, e.z), Vector3.ZERO, 40, 1.2)
			"heal":
				fx.anel(Vector3(w.player.x, hy, w.player.z), 2.0, Color(1, 0.69, 0.44), 0.6)
				_som("heal")
			"wave":
				_som("wave")
			# ---- jornada (jornada/vista.js → event)
			"local":
				hud.local_(str(e.get("nome", "")))
			"chefe":
				hud.banner(str(e.get("nome", "")))
			"desistem":
				_som("desistem")
			"encontroVencido":
				if e.get("chefe", false):
					_som("vitoria")
			"recompensa":
				_som("recompensa")
				fx.anel(Vector3(e.x, hy + 0.05, e.z), 2.2, Color("#ffd98f"), 0.9)
			"regiaoVencida":
				hud.banner("%s — libertada" % str(e.get("nome", "")))
			"pegou":
				if e.get("kind") != "tecnica":
					var q: int = int(e.get("qtd", 1))
					hud.toast(str(e.get("nome", e.get("item", ""))) + (" ×%d" % q if q > 1 else ""), _tipo_item(e), Color("#a8d88a"))
			"aprendeu":
				hud.toast("Técnica aprendida: " + str(e.get("nome", "")), str(e.get("descricao", "")), Color("#e7c37a"))
				_som("aprendeu")
			"descanso":
				fx.anel(Vector3(e.x, hy + 0.05, e.z), 3.2, Color("#ffb070"), 1.2)
				hud.banner("Santuário aceso" if e.get("novo", false) else "Descanso")
				hud.toast("Os grupos não vencidos voltaram ao posto", "", Color("#d8c0a0"))
			"morte":
				hud.mostrar_morte(true)
			"renascer":
				hud.mostrar_morte(false)
			"assassinato":
				_som("assassinato")
			"projetil":
				if e.get("tipo") == "onda" and e.get("x") != null:
					fx.burst(Vector3(e.x, hy + 1.2, e.z), Color(1, 0.2, 0.15), 18, 0.08, 3.0, 0.0)
			"projetilBate":
				if e.get("tipo") != "onda" and e.get("x") != null:
					fx.poeira(Vector3(e.x, hy + 1.1, e.z), 4)
			"projetilAcerta":
				if e.get("defendido", false) and e.get("x") != null:
					fx.faiscas(Vector3(e.x, hy + 1.25, e.z), Vector3.ZERO, 8, 0.6)
			"fumaca", "reaparece":
				var mx: float = float(e.x) if e.get("x") != null else (float(actor.x) if actor != null else w.player.x)
				var mz: float = float(e.z) if e.get("z") != null else (float(actor.z) if actor != null else w.player.z)
				fx.poeira(Vector3(mx, _chao(mx, mz) + 0.2, mz), 24)
			"grito":
				_som("grito")
				cam.shake(0.3)
			"reforco":
				if e.get("x") != null:
					fx.poeira(Vector3(e.x, hy + 0.1, e.z), 10)
			"golpeChao":
				cam.shake(0.7)
				fx.anel(Vector3(e.x, hy + 0.06, e.z), float(e.get("r", 3.0)), Color("#ff6a40"), 0.55)
				fx.poeira(Vector3(e.x, hy, e.z), 24)
			"removidos":
				for rid in e.get("ids", []):
					if vistas.has(rid):
						vistas[rid].liberar()
						fx.esquecer_rastro(rid)
						vistas.erase(rid)
			"win":
				hud.banner("Vitória")
			"lose":
				hud.banner("Derrota")
