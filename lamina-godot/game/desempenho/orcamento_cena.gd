class_name OrcamentoCena
extends Node
## Orçamento da cena por quadro (production/qa/plano-celular.md §3, DES-02 e DES-04). A cada
## `INTERVALO` s, pelo perfil de qualidade:
##   - atores: ordena as vistas pela distância à câmera; só os `atoresCheios` mais perto (e a menos de
##     `atorAnimMeioM`) animam a toda taxa; os outros até `atorAnimLongeM` a ½ (ou ¼ fora dos mais perto)
##     e, além disso, ficam com a animação pausada. Sombra só a menos
##     de `sombraAtoresM` e só nos `sombraAtoresMax` mais perto (o herói sempre). Além de `atorSomeM` a vista fica escondida;
##   - luzes omni: só as `omniMax` mais perto da câmera ficam ligadas (as outras são cortadas pelo
##     `distance_fade` da luz, sem mexer no `visible` de quem as criou). A luz de preenchimento do
##     herói (camada 2, alcance 3 m) não conta;
##   - peças soltas e pequenas (< GRANDE m; construções, objetos da prova) sem faixa de visibilidade
##     ganham `propsLonge`.
## Só mexe em propriedades de desenho: a simulação e quem cria os nós não percebem.

const INTERVALO := 0.2
const REVARRER_S := 2.0
## peças com o maior lado ≥ GRANDE m não ganham faixa (marcos altos, torre, água)
const GRANDE := 12.0

var jogo: Node              # game/jogo.gd (vistas, camera, w)
var perfil: PerfilQualidade
## contadores do último passo (para o painel e os testes)
var stats := {"vistas": 0, "cheias": 0, "meia": 0, "quarto": 0, "pausadas": 0, "escondidas": 0, "com_sombra": 0, "omni_ligadas": 0, "omni_total": 0}
var _t := 0.0
var _t_varrer := 0.0
var _omnis: Array = []
var _geo_vista := {}        # id → [GeometryInstance3D]
## mancha de sombra (disco escuro no chão) sob quem não projeta sombra: 1 draw call para todos
var manchas: MultiMeshInstance3D = null
var _com_mancha: Array = []  # ids

func _process(dt: float) -> void:
	if jogo == null or perfil == null or not jogo.get("pronto"):
		return
	if manchas == null:
		_criar_manchas()
	_t -= dt
	_t_varrer -= dt
	_mover_manchas()
	if _t_varrer <= 0.0:
		_t_varrer = REVARRER_S
		_varrer()
	if _t > 0.0:
		return
	_t = INTERVALO
	var cam: Camera3D = jogo.camera
	if cam == null:
		return
	_atores(cam.global_position)
	_luzes(cam.global_position)

## Divisor de animação e sombra/visibilidade de cada vista (pura: testável sem cena).
## `dists` = [[id, distância]] já ordenada; `heroi` = id do herói. Devolve {id: {div, sombra, visivel}}.
static func plano_atores(dists: Array, heroi, P: Dictionary) -> Dictionary:
	var out := {}
	var cheios := int(P.get("atoresCheios", 8))
	var meio := float(P.get("atorAnimMeioM", 18.0))
	var longe := float(P.get("atorAnimLongeM", 32.0))
	var some := float(P.get("atorSomeM", 45.0))
	var sombra := float(P.get("sombraAtoresM", 14.0))
	var sombra_max := int(P.get("sombraAtoresMax", 3))
	var n_sombra := 0
	var rank := 0
	for par in dists:
		var id = par[0]
		var d: float = par[1]
		if id == heroi:
			out[id] = {"div": 1, "sombra": true, "visivel": true}
			continue
		var div := 1
		if d > longe:
			div = 0          # pausada: longe, a pose fica parada (o AnimationTree não roda)
		elif rank >= cheios:
			div = 4
		elif d > meio:
			div = 2
		var tem_sombra := d < sombra and n_sombra < sombra_max
		n_sombra += 1 if tem_sombra else 0
		out[id] = {"div": div, "sombra": tem_sombra, "visivel": d < some}
		rank += 1
	return out

func _atores(cp: Vector3) -> void:
	var vistas: Dictionary = jogo.vistas
	var heroi = jogo.w.player.id if jogo.get("w") != null else -1
	var dists := []
	for id in vistas:
		var v = vistas[id]
		if not is_instance_valid(v.raiz):
			continue
		var p: Vector3 = v.raiz.global_position
		dists.append([id, Vector2(p.x - cp.x, p.z - cp.z).length()])
	dists.sort_custom(func(a, b): return a[1] < b[1])
	var plano := plano_atores(dists, heroi, perfil.v)
	var s := {"vistas": dists.size(), "cheias": 0, "meia": 0, "quarto": 0, "pausadas": 0, "escondidas": 0, "com_sombra": 0}
	_com_mancha.clear()
	for id in plano:
		var v = vistas[id]
		var e: Dictionary = plano[id]
		if "anim_div" in v:
			v.anim_div = e.div
		v.raiz.visible = e.visivel
		var geos: Array = _geos(id, v)
		var cs := GeometryInstance3D.SHADOW_CASTING_SETTING_ON if e.sombra else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		for g in geos:
			if is_instance_valid(g) and g.cast_shadow != cs:
				g.cast_shadow = cs
		if e.visivel and not e.sombra:
			_com_mancha.append(id)
		s.cheias += 1 if e.div == 1 else 0
		s.meia += 1 if e.div == 2 else 0
		s.quarto += 1 if e.div == 4 else 0
		s.pausadas += 1 if e.div == 0 else 0
		s.escondidas += 0 if e.visivel else 1
		s.com_sombra += 1 if e.sombra else 0
	for k in s:
		stats[k] = s[k]

func _criar_manchas() -> void:
	var g := Gradient.new()
	g.set_color(0, Color(0, 0, 0, 0.55))
	g.set_color(1, Color(0, 0, 0, 0.0))
	var tex := GradientTexture2D.new()
	tex.gradient = g
	tex.fill = GradientTexture2D.FILL_RADIAL
	tex.fill_from = Vector2(0.5, 0.5)
	tex.fill_to = Vector2(1.0, 0.5)
	tex.width = 64
	tex.height = 64
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	mat.albedo_texture = tex
	mat.disable_receive_shadows = true
	var pl := PlaneMesh.new()
	pl.size = Vector2(1.3, 1.3)
	pl.material = mat
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = pl
	mm.instance_count = 32
	mm.visible_instance_count = 0
	manchas = MultiMeshInstance3D.new()
	manchas.name = "ManchasSombra"
	manchas.multimesh = mm
	manchas.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	# a MultiMesh fica na origem e cobre o mapa todo (a AABB automática é a das instâncias)
	manchas.custom_aabb = AABB(Vector3(-2000, -200, -2000), Vector3(4000, 600, 4000))
	jogo.add_child(manchas)

func _mover_manchas() -> void:
	if manchas == null:
		return
	var mm := manchas.multimesh
	var n := 0
	for id in _com_mancha:
		if n >= mm.instance_count:
			break
		var v = jogo.vistas.get(id)
		if v == null or not is_instance_valid(v.raiz) or not v.raiz.visible:
			continue
		var p: Vector3 = v.raiz.global_position
		var y: float = float(jogo.T.alturaEm(p.x, p.z)) if jogo.get("T") != null else p.y
		mm.set_instance_transform(n, Transform3D(Basis.IDENTITY, Vector3(p.x, y + 0.05, p.z)))
		n += 1
	mm.visible_instance_count = n

func _geos(id, v) -> Array:
	var g = _geo_vista.get(id)
	if g == null or (g.size() > 0 and not is_instance_valid(g[0])):
		g = v.raiz.find_children("*", "GeometryInstance3D", true, false)
		_geo_vista[id] = g
	return g

## Escolhe as `omniMax` luzes omni mais perto (as já visíveis) e corta as outras pelo distance_fade.
func _luzes(cp: Vector3) -> void:
	var n := int(perfil.val("omniMax", 2))
	var cand := []
	for o in _omnis:
		if not is_instance_valid(o) or not o.is_visible_in_tree():
			continue
		cand.append([o.global_position.distance_to(cp), o])
	cand.sort_custom(func(a, b): return a[0] < b[0])
	var lig := 0
	for i in cand.size():
		var o: OmniLight3D = cand[i][1]
		o.distance_fade_enabled = true
		if i < n:
			o.distance_fade_begin = 60.0
			o.distance_fade_length = 10.0
			lig += 1
		else:
			# fora do orçamento: o fade começa e acaba antes da câmera — a luz é cortada
			o.distance_fade_begin = 0.0
			o.distance_fade_length = 0.01
	stats.omni_ligadas = lig
	stats.omni_total = _omnis.size()

## Revarre a cena: luzes omni (menos a do herói) e peças sem faixa de visibilidade.
func _varrer() -> void:
	_omnis.clear()
	var props := float(perfil.val("propsLonge", 70.0))
	var excl: Array = []
	for nome in ["Atores", "CapimPerto", "Efeitos"]:
		var n = jogo.get_node_or_null(nome)
		if n != null:
			excl.append(n)
	for f in jogo.get_children():
		if f in excl or f is CanvasLayer:
			continue
		_varrer_no(f, props)
	for id in _geo_vista.keys():
		if not jogo.vistas.has(id):
			_geo_vista.erase(id)

func _varrer_no(n: Node, props: float) -> void:
	if n is OmniLight3D:
		if (n as OmniLight3D).light_cull_mask != 2:   # LuzHeroi: só a camada do herói
			_omnis.append(n)
	elif n is GeometryInstance3D and not n is CPUParticles3D and not n is GPUParticles3D:
		var g := n as GeometryInstance3D
		# só peças pequenas: marcos altos, a Torre Final e a água (grandes) continuam vistos de longe
		if g.visibility_range_end <= 0.0 and not n.is_class("Terrain3D") and (g.global_transform.basis.get_scale().length() / 1.732) * g.get_aabb().get_longest_axis_size() < GRANDE:
			g.visibility_range_end = props
			g.visibility_range_end_margin = 5.0
	for f in n.get_children():
		_varrer_no(f, props)
