class_name VistaAtor
extends RefCounted
## Visual de um ator da simulação: o GLB do personagem, o misturador de animações e o que fica
## por cima (arco/espada, brilho de recorte). Porte de `createView`, `animateView`, `animateBow`,
## `kaelGear`, `locoWeights` e `natSpeed` de coroas/src/lamina/main.js — o clipe de cada estado da
## simulação, com os golpes amostrados pela fase (`actionPhase`) para o impacto do clipe cair no
## instante do dano.

const CLIPES_JSON := "res://assets/personagens/clipes.json"
const PASTA := "res://assets/personagens/"
const BOW_ANIM := {"shoot": true, "aim": true, "loose": true, "flurryCharge": true, "flurry": true, "triad": true, "blast": true, "swap": true, "thunderCharge": true, "poison": true, "ice": true}
const DUAS_CLIP := {"dlSlashR": "klAtk1", "dlSlashL": "klAtk2", "dlCross": "blCutL3", "dlSpin": "blSpin", "dlTwin": "blHeavy"}
const AR_CLIP := {"Walk": "arWalk", "Run": "arRun", "Retreat": "swRetreat", "StrafeL": "swStrafeL", "StrafeR": "swStrafeR", "Hit": "arHit", "Death": "arDeath"}

static var _cenas := {}
static var _meta = null
static var _rim_shader: Shader = null

var ator_id: int
var raiz: Node3D          # nó na cena (posição/giro do ator)
var modelo: Node3D        # instância do GLB
var mix: Misturador
var kind := "sw"          # kael | sw | sp | ar | ... (tipoVista)
var visual := ""
var clipes := {}          # clipes.json → visuais[visual].clipes
var arma: Node3D = null   # slot_main (espada)
var arco_mao: Node3D = null
var arco_costas: Node3D = null
var aljava: Node3D = null
var _chapeu_geo: Array = []   # malhas do chapéu (somem só com a câmera a < 0,8 m)
var _chapeu_a := 0.0
var _osso_arma := -1
var _arma_rel := Transform3D.IDENTITY
## o herói ainda não tem o arco (começa só com a espada): sem arco nas costas e sem aljava
var tem_arco := true
var esqueleto: Skeleton3D = null
var corpo: Array[MeshInstance3D] = []
var comp_lamina := 0.8
var _rim: ShaderMaterial = null
var _rim_on := false

# estado da vista (mesmos nomes do JS)
var last_key := ""
var yaw := 0.0
var flash := 0.0
var flash_color := Color.BLACK
var dodge_n := 0
var hurt_n := 0
var duck_n := 0
var issen_n := 0
var jump_n := 0
var shot_n := 0
var swap_n := 0
var swing_n := 0
var evade_n := 0
var attack_serial := 0
var block_anim = null     # { name, t, dur, n }
var executed_at := -1.0
var dying_since := -1.0
var last_sky := false

static func meta() -> Dictionary:
	if _meta == null:
		var j = JSON.parse_string(FileAccess.get_file_as_string(CLIPES_JSON))
		_meta = j if j is Dictionary else {"visuais": {}}
	return _meta

static func _cena(visual_id: String) -> PackedScene:
	if _cenas.has(visual_id):
		return _cenas[visual_id]
	var v: Dictionary = meta().visuais.get(visual_id, {})
	var caminho: String = v.get("arquivo", PASTA + visual_id + ".glb")
	var ps: PackedScene = load(caminho) if ResourceLoader.exists(caminho) else null
	_cenas[visual_id] = ps
	return ps

## Visual do ator: herói → "heroi"; inimigo → o tipo (bandido, ashigaru...) se houver GLB; senão o
## herói tingido (quem ainda não foi exportado).
static func visual_de(actor: Dictionary) -> String:
	var vis: Dictionary = meta().visuais
	if actor.team == "player":
		return "heroi" if vis.has("heroi") else "kael"
	var t: String = str(actor.type)
	if vis.has(t) and ResourceLoader.exists(str(vis[t].get("arquivo", PASTA + t + ".glb"))):
		return t
	return "heroi"

func _init(actor: Dictionary, pai: Node3D) -> void:
	ator_id = int(actor.id)
	visual = visual_de(actor)
	var vm: Dictionary = meta().visuais.get(visual, {})
	clipes = vm.get("clipes", {})
	kind = str(vm.get("tipoVista", "kael" if actor.team == "player" else "sw"))
	if actor.team != "player" and kind == "kael":
		kind = "sw"  # inimigo com o modelo do herói (provisório)
	raiz = Node3D.new()
	raiz.name = "ator_%d" % ator_id
	pai.add_child(raiz)
	var ps := _cena(visual)
	if ps != null:
		modelo = ps.instantiate()
	else:
		modelo = _capsula()
	raiz.add_child(modelo)
	esqueleto = modelo.find_child("Skeleton3D", true, false)
	arma = modelo.find_child("slot_main", true, false)
	if arma != null and esqueleto != null:
		# osso da mão e deslocamento da arma: o ponto da lâmina sai do esqueleto já posado neste
		# quadro (o BoneAttachment3D só se atualiza depois, e o rastro ficava um quadro atrasado)
		var ba := arma.get_parent()
		while ba != null and not ba is BoneAttachment3D:
			ba = ba.get_parent()
		if ba != null:
			_osso_arma = esqueleto.find_bone((ba as BoneAttachment3D).bone_name)
			_arma_rel = _rel(ba, arma)
	arco_mao = modelo.find_child("arco_mao", true, false)
	arco_costas = modelo.find_child("arco_costas", true, false)
	var ch := modelo.find_child("slot_trajeChapeu", true, false)
	if ch != null:
		_chapeu_geo = ch.find_children("*", "GeometryInstance3D", true, false)
	aljava = modelo.find_child("slot_quiver", true, false)
	for m in modelo.find_children("*", "MeshInstance3D", true, false):
		var mi := m as MeshInstance3D
		if mi.skin != null or mi.name == "corpo":
			corpo.append(mi)
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
	# comprimento da lâmina (rastro e brilho do aço): da arma equipada em clipes.json
	var armas: Dictionary = meta().get("armas", {})
	var arma_id := "andarilho" if visual == "heroi" else ""
	if armas.has(arma_id) and armas[arma_id].get("comprimento") != null:
		comp_lamina = float(armas[arma_id].comprimento)
	# inimigo com o modelo do herói: tinta escura (até o GLB dele chegar)
	if actor.team != "player" and visual == "heroi":
		_tingir(Color(0.55, 0.25, 0.22))
	var ap: AnimationPlayer = modelo.find_child("AnimationPlayer", true, false)
	if ap != null:
		mix = Misturador.new(ap, modelo, clipes)
	yaw = float(actor.yaw)
	raiz.rotation.y = yaw
	if arco_mao != null:
		arco_mao.visible = false

func _capsula() -> Node3D:
	var n := Node3D.new()
	var mi := MeshInstance3D.new()
	var c := CapsuleMesh.new()
	c.radius = 0.35
	c.height = 1.8
	mi.mesh = c
	mi.position.y = 0.9
	n.add_child(mi)
	return n

func _tingir(cor: Color) -> void:
	for mi in corpo:
		var mat := StandardMaterial3D.new()
		mat.albedo_color = cor
		mat.roughness = 0.8
		mi.material_override = mat

func liberar() -> void:
	if is_instance_valid(raiz):
		raiz.queue_free()

# ------------------------------------------------------------------------------ helpers do JS
func _impacto(nome: String) -> float:
	var c = clipes.get(nome)
	if c is Dictionary and c.get("impacto") != null:
		return float(c.impacto)
	return 0.45

func _play(nome: String, fade := 0.12, restart := false) -> void:
	if last_key != nome or restart:
		mix.tocar(nome, fade, true)
	last_key = nome

func _sample(nome: String, u: float, fade := 0.08, key := "") -> void:
	if key == "":
		key = nome
	if last_key != key:
		mix.tocar(nome, fade, true)
	last_key = key
	mix.amostrar(clampf(u, 0.0, 0.999))

func _loco(nos: Array, speed: float, ref: String, teto := 99.0) -> void:
	var nat := mix.vel_natural(ref)
	var dur := mix.duracao(ref)
	if dur <= 0.0:
		dur = 1.0
	mix.locomover(nos, minf(speed / nat, teto) / dur, 0.2)
	last_key = "~loco"

## mistura direcional: velocidade relativa à frente do personagem
static func loco_weights(actor: Dictionary, names: Dictionary) -> Array:
	var s: float = actor.speed
	var yw: float = actor.yaw
	var f: float = sin(yw) * actor.vx + cos(yw) * actor.vz
	var l: float = cos(yw) * actor.vx - sin(yw) * actor.vz
	var nf := f / (s if s != 0.0 else 1.0)
	var nl := l / (s if s != 0.0 else 1.0)
	var out := []
	if nf > 0.3:
		out.append([names.f, nf])
	if nf < -0.3:
		out.append([names.b, -nf])
	if nl > 0.3:
		out.append([names.l, nl])
	if nl < -0.3:
		out.append([names.r, -nl])
	if out.is_empty():
		out.append([names.f, 1.0])
	return out

static func step_dir(actor: Dictionary) -> String:
	var yw: float = actor.yaw
	var f: float = sin(yw) * actor.vx + cos(yw) * actor.vz
	var l: float = cos(yw) * actor.vx - sin(yw) * actor.vz
	if absf(f) >= absf(l):
		return "F" if f >= 0.0 else "B"
	return "L" if l > 0.0 else "R"

## Sim.actionPhase (sim.js): alinha o impacto do clipe ao instante do dano.
static func fase_acao(t: float, dur: float, hit: float, imp: float) -> float:
	if t <= hit:
		return (t / hit) * imp if hit > 0.0 else imp
	return imp + ((t - hit) / maxf(1e-3, dur - hit)) * (1.0 - imp)

# ------------------------------------------------------------------------------ animateView
## Escolhe e posiciona a animação do quadro. `T` = sim.TUNING; `chao_y` = altura do chão sob o
## ator (a simulação guarda `y` relativo a ele); `lock_on` = há alvo travado.
func animar(actor: Dictionary, w: Dictionary, T: Dictionary, sim_dt: float, chao_y: float, lock_on: bool) -> void:
	if mix == null:
		raiz.position = Vector3(actor.x, float(actor.get("y", 0.0)) + chao_y, actor.z)
		raiz.rotation.y = float(actor.yaw)
		return
	var D: Dictionary = T.dodge
	var root_yaw_offset := 0.0
	var st: float = actor.st
	var state: String = actor.state
	if actor.team == "player" and _animar_arco(actor, T, lock_on):
		pass
	elif actor.team == "player":
		var m = actor.get("move")
		match state:
			"idle":
				if block_anim != null and block_anim.name == "blParry" and block_anim.t < block_anim.dur:
					# o aparo termina mesmo se a sim já saiu da guarda (sem vácuo de idle)
					block_anim.t += sim_dt
					_sample(block_anim.name, block_anim.t / block_anim.dur, 0.05, block_anim.name + str(block_anim.n))
				else:
					_play("klIdle", 0.1 if last_key.begins_with("blParry") else 0.18)
			"move":
				var sp: float = actor.speed
				var fr: float = (sin(float(actor.yaw)) * float(actor.vx) + cos(float(actor.yaw)) * float(actor.vz)) / maxf(sp, 1e-3)
				if w.get("lock") != null and not actor.get("sprinting", false) and fr > 0.6 and sp > 2.4:
					_loco([["klRun", 1.0]], sp, "klRun")
				elif w.get("lock") != null and not actor.get("sprinting", false):
					# travado: o ritmo dos clipes de andar tem teto de 1,6× (os pés não deslizam acelerados)
					_loco(loco_weights(actor, {"f": "klWalk", "b": "klWalkB", "l": "klWalkL", "r": "klWalkR"}), sp, "klWalk", 1.6)
				elif sp > 4.6:
					_loco([["blSprint", 1.0]], sp, "blSprint")
				elif sp > 2.4:
					_loco([["klRun", 1.0]], sp, "klRun")
				else:
					_loco([["klWalk", 1.0]], maxf(0.8, sp), "klWalk")
			"block":
				if block_anim != null and block_anim.t < block_anim.dur:
					block_anim.t += sim_dt
					_sample(block_anim.name, block_anim.t / block_anim.dur, 0.05, block_anim.name + str(block_anim.n))
				elif st < 0.12:
					_sample("klBlockIn", st / 0.12, 0.06)
				else:
					_play("klBlock", 0.08)
			"charge":
				if st < 0.4:
					_sample("blChargeIn", st / 0.4, 0.06)
				else:
					_play("blCharge", 0.05)
			"attack":
				if m != null:
					var key := "%s:%d:%d" % [m.key, ator_id, attack_serial]
					var clip: String = str(m.get("clip", ""))
					if not mix.tem(clip):
						clip = DUAS_CLIP.get(clip, "blHeavy")
					var fade := 0.08 if (m.key == "L1" or m.key == "K" or m.key == "H") else 0.05
					_sample(clip, fase_acao(actor.moveT, m.dur, m.hit, _impacto(clip)), fade, key)
					if m.key == "HC":
						var u := clampf((actor.moveT - 0.05) / 0.4, 0.0, 1.0)
						root_yaw_offset = -PI * 2.0 * (1.0 - pow(1.0 - u, 2.2))
					elif m.key == "JG":
						var u := clampf((actor.moveT - 0.02) / 0.4, 0.0, 1.0)
						root_yaw_offset = -PI * 2.0 * (u * u * (3.0 - 2.0 * u))
			"dodge":
				var u: float = st / float(actor.get("dodgeDur", D.dur))
				var r: float = actor.get("dodgeRel", 0.0)
				if absf(r) > 2.3:
					_sample("klDodgeB", u, 0.05, "dB%d" % dodge_n)
				elif absf(r) < 0.8:
					# para frente: passo lateral girado 90° (o corpo de lado, deslizando para frente),
					# lado alternado; o giro entra e sai nas pontas da esquiva
					var lado := 1.0 if dodge_n % 2 == 0 else -1.0
					_sample("klDodgeL" if lado > 0.0 else "klDodgeR", u, 0.05, "dF%d" % dodge_n)
					var k := smoothstep(0.0, 0.15, u) * (1.0 - smoothstep(0.8, 1.0, u))
					root_yaw_offset = -lado * PI * 0.5 * k
				else:
					_sample("klDodgeL" if r > 0.0 else "klDodgeR", u, 0.05, "dS%d" % dodge_n)
			"duck":
				_sample("blDuck", st / float(T.duck.dur), 0.04, "dk%d" % duck_n)
			"issen":
				var I: Dictionary = T.issen
				var iss = actor.get("issen")
				var k: int = int(iss.i) if iss is Dictionary else 0
				var u := (st / float(I.first)) * 0.3 if k == 0 else 0.3 + ((st - float(I.first) - (k - 1) * float(I.step)) / 0.5) * 0.7
				_sample("blIssen", clampf(u, 0.0, 1.0), 0.04 if k <= 1 else 0.02, "is%d:%d" % [issen_n, k])
			"heal":
				_sample("blHeal", st / float(T.heal.dur), 0.12)
			"hit":
				_sample("klHit", st / float(actor.get("hitDur", 0.5)), 0.04, "hit%d" % hurt_n)
			"guardBroken":
				_sample("klBlockBreak", st / 1.1, 0.05)
			"down":
				_sample("klDown", clampf(st / 1.05, 0.0, 1.0) * 0.78, 0.05)
			"getup":
				_sample("klRise", 0.45 + (st / 0.7) * 0.55, 0.15)
			"finisher":
				_sample("blFinisher", st / float(T.finisher.dur), 0.06)
			"air":
				if float(actor.vy) > 1.5:
					_sample("klJumpUp", 0.55 + 0.45 * clampf(st / 0.12, 0.0, 1.0), 0.06, "jU%d" % jump_n)
				else:
					_sample("klJumpAir", clampf((1.5 - float(actor.vy)) / 9.0, 0.0, 1.0), 0.1, "jA%d" % jump_n)
			"land":
				var ld: float = T.jump.landHard if actor.get("hardLand", false) else T.jump.land
				_sample("klJumpLand", st / ld * 0.8, 0.05, "jL%d" % jump_n)
			"vault":
				_sample("blVault", st / float(actor.get("vaultDur", 0.5)), 0.05, "vt%d" % jump_n)
			"plunge":
				var imp := _impacto("blPlunge")
				var pl: float = actor.get("plungeLand", -1.0)
				var u := imp + ((st - pl) / float(T.moves.P.dur)) * (1.0 - imp) if pl >= 0.0 else minf(imp * 0.97, (st / 0.3) * imp)
				_sample("blPlunge", u, 0.05, "pl%d" % jump_n)
			"dead":
				_sample("klDown", minf(1.0, st / 1.4), 0.08)
	else:
		_animar_inimigo(actor, w, T)
	# posição e giro (suavizados: o giro instantâneo do ímã de alvo vira um giro rápido)
	raiz.position = Vector3(actor.x, float(actor.get("y", 0.0)) + chao_y, actor.z)
	var want: float = actor.yaw
	yaw = yaw + wrapf(want - yaw, -PI, PI) * (1.0 - exp(-28.0 * maxf(sim_dt, 1.0 / 240.0)))
	raiz.rotation.y = yaw + root_yaw_offset
	mix.atualizar(0.0 if state == "frozen" else sim_dt)
	_brilho(actor, w, sim_dt)

func _animar_inimigo(actor: Dictionary, w: Dictionary, T: Dictionary) -> void:
	var sw := kind != "sp"
	var ar := kind == "ar"
	var P := func(s: String) -> String:
		if ar:
			return AR_CLIP.get(s, "sw" + s)
		return ("sw" if sw else "sp") + s
	var st: float = actor.st
	match str(actor.state):
		"enter", "approach":
			if float(actor.speed) > 2.4:
				_loco([[P.call("Run"), 1.0]], actor.speed, P.call("Run"))
			else:
				_loco([[P.call("Walk"), 1.0]], maxf(0.6, actor.speed), P.call("Walk"))
		"idle", "circle", "feared", "recover":
			if float(actor.speed) < 0.35:
				_play("arReady" if ar else ("swGuard" if sw else "spCombat"), 0.2)
			else:
				_loco(loco_weights(actor, {"f": P.call("Walk"), "b": P.call("Retreat"), "l": P.call("StrafeL"), "r": P.call("StrafeR")}), actor.speed, P.call("Walk"))
		"attack":
			var m = actor.get("move")
			if m != null:
				var clip: String = str(m.get("clip", ""))
				if not mix.tem(clip):
					clip = "swAttackH" if sw else "spThrust"
				_sample(clip, fase_acao(actor.moveT, m.dur, m.hit, _impacto(clip)), 0.1, "atk%d" % swing_n)
		"guard":
			_play("swBlock" if sw else "spBlock", 0.06)
		"evade":
			_sample(P.call("Retreat"), (st / float(T.foeEvade.dur)) * 0.9, 0.05, "ev%d:%d" % [hurt_n, evade_n])
		"hit":
			_sample(P.call("Hit"), minf(1.0, st / 0.6), 0.04, "hit%d" % hurt_n)
		"stagger":
			_sample("blStagger", st / 0.95, 0.05, "stg%d" % hurt_n)
		"parried":
			_sample("blRecoil", st / 0.95, 0.04)
		"shocked":
			_sample("blStagger", 0.22 + 0.06 * sin(float(w.t) * 55.0), 0.04, "shk%d" % hurt_n)
		"frozen":
			pass  # a pose fica onde estava (o gelo pega no meio do movimento)
		"broken":
			if st < 0.5:
				_sample("blBreak", st / 0.5, 0.06)
			else:
				_play("blBroken", 0.1)
		"executed":
			_sample("blExecuted", (float(w.t) - executed_at) / (2.0 * float(T.finisher.dur) / 1.3), 0.05)
		"dead":
			if executed_at >= 0.0:
				_sample("blExecuted", (float(w.t) - executed_at) / (2.0 * float(T.finisher.dur) / 1.3), 0.05)
			else:
				_sample(P.call("Death"), minf(1.0, st / 1.5), 0.06)

## animateBow: true se o arco cuidou da animação neste quadro.
func _animar_arco(actor: Dictionary, T: Dictionary, lock_on: bool) -> bool:
	var B: Dictionary = T.bow
	var bow: bool = actor.get("weapon") == "bow"
	var st: float = actor.st
	var state: String = actor.state
	var moving: bool = float(actor.speed) > 0.45
	var n := shot_n
	if not BOW_ANIM.has(state) and not (bow and (state == "idle" or state == "move" or (state == "air" and float(actor.get("airShotT", -1.0)) >= 0.0))):
		return false
	var walk := func(s: String) -> void:
		_loco(loco_weights(actor, {"f": s + "F", "b": s + "B", "l": s + "L", "r": s + "R"}), actor.speed, s + "F")
	match state:
		"idle":
			_play("arReady" if lock_on else "arIdle", 0.2)
		"move":
			var sp: float = actor.speed
			if lock_on and not actor.get("sprinting", false):
				walk.call("bwRdyW")
			elif sp > 3.4:
				_loco([["arRun", 1.0]], sp, "arRun")
			elif sp > 2.2:
				_loco([["arJog", 1.0]], sp, "arJog")
			else:
				_loco([["arWalk", 1.0]], maxf(0.8, sp), "arWalk")
		"shoot":
			var u: float = st / float(B.quick.dur)
			if moving:
				var d := step_dir(actor)
				_sample("bwShotW" + d, u, 0.08, "bs%d%s" % [n, d])
			else:
				_sample("bwShot", u, 0.06, "bs%d" % n)
		"aim":
			if st < float(B.aim.min):
				_sample("bwDraw", st / float(B.aim.min), 0.06, "bd%d" % n)
			elif moving:
				walk.call("bwAimW")
			else:
				_play("bwHold", 0.08)
		"flurryCharge", "thunderCharge":
			if moving:
				walk.call("bwAimW")
			else:
				_play("bwHold", 0.08)
		"poison":
			_sample("bwShot", fase_acao(st, B.poison.dur, B.poison.release, 0.68), 0.06, "bp%d" % n)
		"ice":
			_sample("bwShot", fase_acao(st, B.ice.dur, B.ice.release, 0.68), 0.06, "bi%d" % n)
		"loose":
			_sample("bwLoose", st / float(B.loose.dur), 0.03, "bl%d" % n)
		"flurry":
			_sample("bwFlurry", fmod(st / float(B.flurry.every), 1.0), 0.03, "bf%d" % n)
		"triad":
			_sample("bwShot", fase_acao(st, B.triad.dur, B.triad.release, 0.68), 0.06, "bt%d" % n)
		"blast":
			_sample("bwShot", fase_acao(st, B.blast.dur, B.blast.release, 0.68), 0.06, "bx%d" % n)
		"swap":
			_sample("bwSwap", st / float(B.swap.dur), 0.06, "sw%d" % swap_n)
		"air":
			var ast: float = actor.get("airShotT", 0.0)
			if actor.get("airFired", false) and ast >= 0.0 and last_sky:
				_sample("bwSky", 0.3 + 0.7 * (ast / float(B.air.dur)), 0.05, "sky%d" % n)
			else:
				_sample("bwAir", ast / float(B.air.dur), 0.05, "ba%d" % n)
	return true

## kaelGear: arco na mão ou às costas; espada guardada com o arco.
## Chapéu e cabeça com a câmera encostada: some só abaixo de 0,8 m (sensacao-combate.md #11).
func desbotar_perto(cam_pos: Vector3) -> void:
	if _chapeu_geo.is_empty():
		return
	var cabeca := raiz.global_position + Vector3(0, 1.75, 0)
	var d := cam_pos.distance_to(cabeca)
	var a := clampf((0.8 - d) / 0.3, 0.0, 1.0)
	if absf(a - _chapeu_a) < 0.01:
		return
	_chapeu_a = a
	for g in _chapeu_geo:
		g.transparency = a

func equipamento(actor: Dictionary) -> void:
	var bow: bool = actor.get("weapon") == "bow"
	if arco_mao != null:
		arco_mao.visible = bow
	if arco_costas != null:
		arco_costas.visible = not bow and tem_arco
	if aljava != null:
		aljava.visible = tem_arco
	if arma != null:
		arma.visible = not bow

## Ponto da lâmina (frac 0 = empunhadura, 1 = ponta), no mundo.
func ponto_lamina(frac: float = 1.0) -> Vector3:
	if arma == null:
		return raiz.global_position + Vector3(0, 1.2, 0)
	if _osso_arma >= 0:
		return esqueleto.global_transform * esqueleto.get_bone_global_pose(_osso_arma) * _arma_rel * Vector3(0, comp_lamina * frac, 0)
	return arma.global_transform * Vector3(0, comp_lamina * frac, 0)

## Transformação de `no` relativa ao ancestral `a` (pelas transformações locais).
static func _rel(a: Node, no: Node) -> Transform3D:
	var t := Transform3D.IDENTITY
	var n := no
	while n != null and n != a:
		if n is Node3D:
			t = (n as Node3D).transform * t
		n = n.get_parent()
	return t

# ------------------------------------------------------------------------------ brilho de recorte
## Vermelho no ataque imbloqueável, dourado com a postura quebrada, gelo, choque, veneno; branco ao
## ser atingido (flash). No navegador é o uRim do material: rim = (1−N·V)² × 1,6 × cor; aqui um
## material por cima (overlay aditivo) só enquanto há brilho.
func _brilho(actor: Dictionary, w: Dictionary, sim_dt: float) -> void:
	flash = maxf(0.0, flash - sim_dt * 6.0)
	var c := Color(0, 0, 0)
	var t: float = w.t
	var st: String = actor.state
	if actor.get("red", false) and (st == "attack" or st == "onda" or st == "golpeChao"):
		var p := 0.6 + 0.4 * sin(t * 30.0)
		c = Color(1.6 * p, 0.05, 0.02)
	elif st == "broken":
		var p := 0.5 + 0.5 * sin(t * 9.0)
		c = Color(0.9 * p, 0.6 * p, 0.1 * p)
	elif st == "frozen":
		c = Color(0.55, 0.9, 1.3)
	elif st == "shocked":
		var p := 1.0 if sin(t * 70.0) > 0.0 else 0.25
		c = Color(0.8 * p, 1.1 * p, 1.6 * p)
	elif actor.get("poison") != null:
		var p := 0.55 + 0.45 * sin(t * 6.0)
		c = Color(0.15 * p, 0.85 * p, 0.1 * p)
	if flash > 0.0:
		c = c.lerp(flash_color, flash)
	var on := c.r + c.g + c.b > 0.02
	if on:
		if _rim == null:
			if _rim_shader == null:
				_rim_shader = Shader.new()
				_rim_shader.code = """shader_type spatial;
render_mode blend_add, unshaded, depth_draw_never, cull_back;
uniform vec3 rim = vec3(0.0);
void fragment() {
	float f = 1.0 - clamp(dot(normalize(NORMAL), normalize(VIEW)), 0.0, 1.0);
	ALBEDO = rim * f * f * 1.6;
}
"""
			_rim = ShaderMaterial.new()
			_rim.shader = _rim_shader
		_rim.set_shader_parameter("rim", Vector3(c.r, c.g, c.b))
	if on != _rim_on:
		_rim_on = on
		for mi in corpo:
			mi.material_overlay = _rim if on else null
