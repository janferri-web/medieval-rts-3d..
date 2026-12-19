class_name ProvaCena
extends Node
## A Missão 1, «A Mata Sem Volta» (design/missao1/BRIEF.md v2), na cena: liga a simulação da prova, o HUD
## da prova, os objetos do mundo e o fluxo cartão de título → mata → cartão de resultado.
## Regra (19/12, `semPressa`): o tempo não importa; chegar vivo à Torre Final vence. Só a morte devolve à
## Pedra; o cartão de falha por vagas só aparece se a missão não for `semPressa`.
##
## Simulação: `sim/jornada/prova.gd` (ai-programmer): `Prova.criarMundo(sim, R, M, opts)` monta o mundo e o
## passo da prova roda dentro de `sim.step`. A cena só lê `w.prova` (pedras, fim, perto, classificacao,
## perigos) e os eventos (provaInicio, tocarPedra, enfeiticada, provaVaga, provaFim, provaFalha,
## provaRetorno, provaEliminado, perigo*), e manda o botão Usar como `interact`.
## Usar vai como `usar` (e `interact`) na entrada de sim.step.
##
## Sem falas e sem texto na M1 (BRIEF §1): só os dois cartões. O balão de diálogo (caixa_dialogo.gd)
## fica no projeto para a Missão 2, sem uso aqui.

const Prova = preload("res://sim/jornada/prova.gd")
const SIM_REAL := "res://sim/jornada/prova.gd"
## aplicador do visual dos rivais (cópia de execução do de tools/, que fica fora do APK)
const VISUAL_RIVAL := "res://game/prova/visual_rival/visual_rival.gd"
## raio (m) sem inimigo acordado para a bússola ficar firme
const RAIO_CALMO := 22.0
## estados de inimigo que não contam como luta (corredor correndo, rendido, ajoelhado)
const CALMOS := {"corre": true, "rendido": true, "rende": true, "ajoelhado": true, "sentado": true, "desistiu": true, "dead": true}
## materiais de pano/laca que levam a cor do clã quando só há `cor` no candidato
const PANOS := ["odoshi", "odoshiVermelho", "odoshiBranco", "panoEscuro", "panoCinza", "panoBranco", "laca", "kesa"]
## textos dos cartões (os únicos da missão); a missão pode trocar em `cartoes`
const CARTOES := {
	"titulo": "A Mata Sem Volta", "linha": "Chegue vivo à torre.",
	"chegou": "Chegou vivo", "chegouSub": "%dº na torre",
	"falha": "Seis chegaram", "falhaSub": "De volta à pedra",
}
## duração (s) do desfazer da névoa no salto da trilha enfeitiçada e na volta à Pedra
const NEVOA_DUR := 0.6

signal fluxo_mudou(estado: String)

var M: Dictionary = {}
var w = null
var api = null
var hud: HudProva
var objetos: ObjetosMata
var fx: Efeitos
var V: Dictionary = {}
var VR = null              # visual_rival.gd, se existir
## "abertura" (cartão) → "jogo" ↔ "falha" (cartão, a sim segue e devolve à Pedra) → "fim"
var estado := "abertura"
var posicao := 0
var _ocupadas := 0
var _abertura_t := 0.0
var _fim_xz := Vector2.ZERO
var _tem_fim := false
## tinta da tela do HUD do jogo (Callable(cor, alfa, dur)), para veneno e enxame
var hud_jogo_tint: Callable = func(_c, _a, _d): pass
## chamado depois de um salto (trilha, volta à Pedra): a câmera da cena se ajeita atrás do herói
var ao_saltar: Callable = func(): pass

# ------------------------------------------------------------------------------ montagem
## Lê os dados e escolhe a sim. Chame antes de criar o mundo.
func carregar() -> void:
	M = DadosProva.missao()
	V = DadosProva.visual_rivais()
	if ResourceLoader.exists(VISUAL_RIVAL) and FileAccess.file_exists(DadosProva.VISUAL):
		VR = load(VISUAL_RIVAL)
	var F = M.get("fim", M.get("sino"))
	_tem_fim = F is Dictionary
	if _tem_fim:
		_fim_xz = Vector2(float(F.x), float(F.z))
	print("prova: missão %s v%s (%s), região %s" % [M.get("id", "?"), M.get("versao", 1), M.get("_fonte", "?"), M.get("regiao", "?")])

## Texto de cartão `k` (da missão, se ela trouxer `cartoes`).
func texto(k: String) -> String:
	var c = M.get("cartoes", {})
	return str(c.get(k, CARTOES[k])) if c is Dictionary else str(CARTOES[k])

## Cria o mundo da prova na região R (já carregada pela cena).
func criar_mundo(sim, R: Dictionary, semente: int) -> Dictionary:
	return Prova.criarMundo(sim, R, M, {"seed": semente, "difficulty": "normal", "regiaoReserva": "floresta"})

## Monta objetos e HUD (uma vez) e abre o cartão de título.
func iniciar(mundo, a, ui: CanvasLayer, raiz3d: Node3D, altura: Callable, camera: Camera3D, efeitos: Efeitos, celular: bool) -> void:
	w = mundo
	api = a
	fx = efeitos
	if objetos == null:
		objetos = ObjetosMata.new()
		objetos.name = "ObjetosMata"
		objetos.altura = altura
		objetos.celular = celular
		raiz3d.add_child(objetos)
		objetos.montar(M)
		var T = w.jornada.T
		objetos.T_agua = func(x: float, z: float): return T.aguaEm(x, z)
		hud = HudProva.new()
		hud.camera = camera
		ui.add_child(hud)
	else:
		objetos.apagar_pedras()
	hud.vagas = int(M.get("vagas", 6))
	# sem pressa (Missão 1): sem penas, o tempo não importa
	hud.mostrar_penas = not bool(M.get("semPressa", false))
	hud.marcos_acesos = []
	for m in M.get("marcos", []):
		hud.marcos_acesos.append(false)
	_ocupadas = 0
	posicao = 0
	hud.definir_ocupadas(0)
	estado = "abertura"
	_abertura_t = 0.0
	hud.cartao(texto("titulo"), texto("linha"), -1.0)

## A sim para no cartão de título e no de resultado; no cartão de falha ela segue (devolve à Pedra).
func pausado() -> bool:
	return estado == "abertura" or estado == "fim"


## O botão Usar perto de uma Pedra ou do Portão. Sem texto (só o rótulo do botão).
func prompt():
	var P = w.get("prova") if w != null else null
	if not P is Dictionary or P.get("perto") == null or estado != "jogo":
		return null
	var pt: Dictionary = P.perto
	match str(pt.get("tipo", "")):
		"pedra":
			return {"texto": "Usar", "bloqueado": false}
		"fim":
			if P.get("estado") != "correndo" or P.get("classificacao", []).has("haruki"):
				return null
			return {"texto": "Usar", "bloqueado": false}
	return null

## Um evento da sim (w.events).
func evento(e: Dictionary) -> void:
	var t := str(e.get("type", ""))
	if t.begins_with("perigo"):
		objetos.evento(e)
		if t == "perigoVeneno" or (t == "perigoEnxame" and e.get("ativo", false)):
			hud_jogo_tint.call(Color(0.25, 0.55, 0.1), 0.35, 0.3)
		return
	match t:
		"tocarPedra":
			var p := objetos.acender_pedra(str(e.get("id", "")))
			if fx != null and p != Vector3.ZERO:
				fx.clarao(p, 1.2, Color(1.0, 0.75, 0.4))
				fx.faiscas(p, Vector3.ZERO, 16, 0.5, 1.5)
				fx.anel(Vector3(p.x, p.y - 1.5, p.z), 3.0, Color("#ffb070"), 1.0)
		"preso":
			# rede ou teia: um véu claro curto (o preso é da sim)
			hud_jogo_tint.call(Color(0.92, 0.92, 0.86), 0.3, 0.35)
		"enfeiticada":
			hud.nevoa(NEVOA_DUR)
			ao_saltar.call()
		"provaVaga":
			if e.get("haruki", false):
				posicao = int(e.get("posicao", _ocupadas + 1))
			_ocupadas = int(e.get("posicao", _ocupadas + 1))
			hud.definir_ocupadas(_ocupadas)
		"provaFim":
			if e.get("sucesso", false):
				posicao = int(e.get("posicao", posicao))
				estado = "fim"
				# chegar vivo é o que vale; a ordem é só um registro pequeno (semPressa, BRIEF v2 §2)
				var sub := texto("chegouSub")
				hud.cartao(texto("chegou"), (sub % posicao) if posicao > 0 and sub.contains("%d") else "", -1.0)
				if objetos.portao != null and fx != null:
					var q: Vector3 = objetos.portao.global_position
					fx.anel(q + Vector3(0, 0.05, 0), 4.0, Color("#ffd090"), 1.4)
				fluxo_mudou.emit(estado)
		"provaFalha":
			estado = "falha"
			hud.cartao(texto("falha"), texto("falhaSub"), -1.0)
			fluxo_mudou.emit(estado)
		"provaRetorno":
			_ocupadas = 0
			hud.definir_ocupadas(0)
			hud.nevoa(NEVOA_DUR)
			ao_saltar.call()
			if estado == "falha":
				hud.fechar_cartao()
				estado = "jogo"
				fluxo_mudou.emit(estado)

## Inimigo acordado e lutando a menos de RAIO_CALMO do herói.
func em_combate() -> bool:
	if w == null:
		return false
	var p = w.player
	for e in w.actors:
		if e.team == "enemy" and e.alive and not e.get("dormente", false) and not e.get("hidden", false) and not CALMOS.has(str(e.state)) and not e.get("fora", false):
			if Vector2(e.x - p.x, e.z - p.z).length() < RAIO_CALMO:
				return true
	return false

## Toque ou tecla no cartão de título: começa.
func tocar_tela() -> void:
	if estado == "abertura" and _abertura_t > 0.6:
		hud.fechar_cartao()
		estado = "jogo"
		fluxo_mudou.emit(estado)

## Um quadro da cena (dt = tempo real).
func atualizar(dt: float) -> void:
	if w == null:
		return
	if estado == "abertura":
		_abertura_t += dt
		if _abertura_t > 4.0:
			tocar_tela()
	var p = w.player
	var P = w.get("prova")
	# bússola: só a direção geral do Portão (nunca o caminho)
	if _tem_fim and estado == "jogo":
		hud.alvo = Vector3(_fim_xz.x, float(objetos.altura.call(_fim_xz.x, _fim_xz.y)) + maxf(6.0, objetos.altura_torre * 0.5), _fim_xz.y)
	else:
		hud.alvo = null
	hud.calma = move_toward(hud.calma, 0.0 if em_combate() else 1.0, dt * 2.0)
	var perigos = null
	if P is Dictionary:
		var oc = P.get("classificacao")
		if oc is Array and oc.size() != _ocupadas and estado != "fim":
			_ocupadas = oc.size()
			hud.definir_ocupadas(_ocupadas)
		perigos = P.get("perigos")
		for q in P.get("pedras", []):
			if q.get("acesa", false):
				objetos.acender_pedra(str(q.id))
	objetos.heroi_pos = Vector3(p.x, float(objetos.altura.call(p.x, p.z)), p.z)
	objetos.atualizar(dt, float(P.get("t", w.t)) if P is Dictionary else float(w.t), perigos)
	hud.atualizar(dt)

# ------------------------------------------------------------------------------ visual dos participantes
## Veste a vista de um participante: cores do clã, brasão e acessórios (visual_rival.gd), ou só as cores
## dos panos (sem o aplicador). Monstros sem modelo próprio ganham tinta escura. Chame logo depois de
## criar a vista (o modelo ainda em repouso, antes de animar).
func vestir(v: VistaAtor, actor: Dictionary) -> void:
	if v.modelo == null:
		return
	var pid := str(actor.get("pid", actor.get("prova_id", "")))
	var clan := str(actor.get("clan", actor.get("cla", "")))
	if actor.get("monstro") != null and v.visual != str(actor.monstro) and not VistaAtor.meta().visuais.has(str(actor.type)):
		v._tingir(Color(0.32, 0.33, 0.28))
		return
	if pid == "" and clan == "":
		return
	if VR != null and v.modelo is Node3D and _vestir_vr(v, pid, clan):
		return
	var cores := DadosProva.cores_para(V, pid, clan)
	if cores.is_empty():
		var cor = _cor_missao(pid)
		if cor == null:
			return
		for k in PANOS:
			cores[k] = cor
	aplicar_cores(v.modelo, cores)

func _vestir_vr(v: VistaAtor, pid: String, clan: String) -> bool:
	var D: Dictionary = VR.dados()
	if not D.get("modelos", {}).has(v.visual):
		return false
	var d = null
	if D.get("rivais", {}).has(pid):
		d = VR.definicao(pid)
	elif clan != "" and D.get("candidatos", {}).has("cd." + clan) and D.get("clas", {}).has(clan):
		d = VR.definicao_candidato(pid, clan, v.visual)
	if not d is Dictionary:
		return false
	if v.modelo.find_children("*", "Skeleton3D", true, false).is_empty():
		return false
	# o modelo da vista é o que vale (a medição dos ossos é por modelo)
	d.modelo = v.visual
	VR.aplicar(v.modelo, d)
	return true

func _cor_missao(pid: String):
	for lista in [M.get("rivais", []), M.get("candidatos", [])]:
		for r in lista:
			if str(r.get("id", "")) == pid and r.get("cor") is String:
				return Color(str(r.cor))
	return null

## Troca o albedo dos materiais `traje:<chave>` (e `corpo*`) do modelo pelas cores {chave: Color}.
static func aplicar_cores(modelo: Node, cores: Dictionary) -> void:
	for mi in modelo.find_children("*", "MeshInstance3D", true, false):
		var m := mi as MeshInstance3D
		if m.mesh == null:
			continue
		for s in m.mesh.get_surface_count():
			var mat: Material = m.get_active_material(s)
			if not mat is BaseMaterial3D:
				continue
			var nome := str(mat.resource_name)
			var chave := nome
			if nome.begins_with("traje:"):
				chave = nome.split(":")[1]
			elif nome.begins_with("corpo"):
				chave = "corpo"
			if not cores.has(chave):
				continue
			var nm: BaseMaterial3D = mat.duplicate()
			nm.albedo_color = cores[chave]
			m.set_surface_override_material(s, nm)
