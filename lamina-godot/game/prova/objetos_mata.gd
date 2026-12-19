class_name ObjetosMata
extends ObjetosProva
## Objetos da Missão 1 v2, «A Mata Sem Volta» (design/missao1/BRIEF.md §2–§3), além dos perigos de
## ObjetosProva:
##   - Pedras de Descanso (`pedras`): pedra com musgo, corda sagrada e fita; acende (chama + luz) com Usar;
##   - Torre Final (`fim`): torre de vigia alta sobre as copas, com fogo de sinal e braseiros na base;
##   - trilhas enfeitiçadas (`enfeiticadas`): névoa mais branca e densa no círculo de entrada;
##   - marcos altos (`marcosAltos`): árvore morta gigante, torii vermelho torto, fumaça (a da torre ou solta).
## Só desenho: quem acende, quem chega e o salto da trilha são da simulação (sim/jornada/prova.gd).
## Celular: menos partículas, sem sombra nas peças grandes.

const TEX_CASCA := "res://assets/cenario/texturas/kit_bark_cor.png"

var pedras: Array = []        # [{id, no, chama, luz, acesa, t, anel}]
var portao: Node3D = null    # a Torre Final (o nome antigo fica: id `fim`)
var altura_torre := 0.0
var nevoas: Array = []        # [{id, no, part, x, z, r}]
var altos: Array = []         # [{tipo, no}]

## Monta os perigos (ObjetosProva) e as peças da v2 a partir da missão M.
func montar(M: Dictionary) -> void:
	super.montar(M)
	for q in M.get("pedras", []):
		_pedra(q)
	var F = M.get("fim", null)
	if F is Dictionary:
		_portao(F)
	for ef in M.get("enfeiticadas", []):
		_nevoa_enfeiticada(ef)
	for mk in M.get("marcosAltos", []):
		_marco_alto(mk, F)

# ---------------------------------------------------------------------------- Pedras de Descanso
func _pedra(q: Dictionary) -> void:
	var raiz := Node3D.new()
	raiz.name = "pedra_" + str(q.get("id", pedras.size()))
	var x := float(q.x)
	var z := float(q.z)
	raiz.position = _pos(x, z, -0.1)
	raiz.rotation.y = float(q.get("yaw", hash(str(q.get("id", ""))) % 628 / 100.0))
	add_child(raiz)
	var rocha := _peca(VEG + "mossRock_2.glb")
	if rocha != null:
		rocha.scale = Vector3.ONE * 1.3
		raiz.add_child(rocha)
	else:
		var r0 := _cil(0.7, 0.95, 1.3, _mat("pedra_musgo", Color(0.32, 0.36, 0.28)), 7)
		r0.position.y = 0.6
		raiz.add_child(r0)
	# corda sagrada (shimenawa) em volta e a fita vermelha pendurada
	var corda := MeshInstance3D.new()
	var tor := TorusMesh.new()
	tor.inner_radius = 0.92
	tor.outer_radius = 1.02
	tor.rings = 16
	tor.ring_segments = 6
	corda.mesh = tor
	corda.material_override = _mat("corda", Color(0.78, 0.7, 0.5))
	corda.position.y = 0.75
	corda.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	raiz.add_child(corda)
	var fita := _caixa(Vector3(0.1, 0.55, 0.015), _mat("fita", Color(0.7, 0.1, 0.08)))
	fita.position = Vector3(0.0, 0.5, 1.0)
	raiz.add_child(fita)
	var papel := _caixa(Vector3(0.12, 0.35, 0.015), _mat("shide", Color(0.92, 0.9, 0.84)))
	papel.position = Vector3(0.35, 0.55, 0.94)
	raiz.add_child(papel)
	# a chama no topo (apagada = brasa escura) e a luz curta
	var chama := MeshInstance3D.new()
	var s := SphereMesh.new()
	s.radius = 0.14
	s.height = 0.28
	s.radial_segments = 8
	s.rings = 4
	chama.mesh = s
	chama.material_override = _mat("chama_off", Color(0.15, 0.12, 0.1))
	chama.position = Vector3(0, 1.55, 0)
	chama.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	raiz.add_child(chama)
	var luz := OmniLight3D.new()
	luz.light_color = Color(1.0, 0.68, 0.36)
	luz.omni_range = 7.5
	luz.light_energy = 0.0
	luz.shadow_enabled = false
	luz.position = chama.position + Vector3(0, 0.15, 0)
	luz.visible = false
	raiz.add_child(luz)
	# anel no chão (aparece aceso): mostra o círculo de toque sem texto
	var anel := MeshInstance3D.new()
	var ta := TorusMesh.new()
	ta.inner_radius = float(q.get("r", 3.0)) - 0.08
	ta.outer_radius = float(q.get("r", 3.0))
	ta.rings = 32
	ta.ring_segments = 3
	anel.mesh = ta
	anel.material_override = _mat("anel_pedra", Color(1.0, 0.72, 0.4, 0.5), Color(1.0, 0.55, 0.2))
	anel.position.y = 0.15
	anel.scale = Vector3(1, 0.05, 1)
	anel.visible = false
	anel.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	raiz.add_child(anel)
	pedras.append({"id": str(q.get("id", "")), "no": raiz, "chama": chama, "luz": luz, "anel": anel, "acesa": false, "t": 0.0})

## Acende a Pedra `id`. Devolve a posição da chama (para os efeitos), ou Vector3.ZERO.
func acender_pedra(id: String) -> Vector3:
	for pd in pedras:
		if pd.id == id:
			if not pd.acesa:
				pd.acesa = true
				pd.t = 0.0
				pd.chama.material_override = _mat("chama_on", Color(1.0, 0.75, 0.4), Color(1.0, 0.55, 0.2) * 2.5)
				pd.luz.visible = true
				pd.anel.visible = true
			return pd.chama.global_position
	return Vector3.ZERO

## Apaga todas (missão recomeçada).
func apagar_pedras() -> void:
	for pd in pedras:
		pd.acesa = false
		pd.chama.material_override = _mat("chama_off", Color(0.15, 0.12, 0.1))
		pd.luz.visible = false
		pd.anel.visible = false

# ---------------------------------------------------------------------------- Torre Final
## Torre Final (BRIEF v2 §2, id `fim`): torre de vigia de madeira sobre pernas de tronco, alta o bastante
## para aparecer por cima das copas (≈ TORRE.altura m), com fogo de sinal no topo e dois braseiros na base.
const TORRE := {"pernas": 20.0, "vao": 3.2, "escalaCasa": 1.3, "braseiro": 3.8}

func _portao(F: Dictionary) -> void:
	var raiz := Node3D.new()
	raiz.name = "TorreFinal"
	var x := float(F.x)
	var z := float(F.z)
	raiz.position = _pos(x, z, -0.2)
	raiz.rotation.y = float(F.get("yaw", 0.0))
	add_child(raiz)
	var casca := StandardMaterial3D.new()
	if ResourceLoader.exists(TEX_CASCA):
		casca.albedo_texture = load(TEX_CASCA)
		casca.uv1_scale = Vector3(2, 8, 1)
	casca.albedo_color = Color(0.48, 0.38, 0.29)
	casca.roughness = 0.95
	var H: float = TORRE.pernas
	var v: float = TORRE.vao
	# quatro pernas levemente abertas e travas em X a cada terço
	for sx in [-1.0, 1.0]:
		for sz in [-1.0, 1.0]:
			var perna := _cil(0.22, 0.32, H, casca, 6)
			perna.position = Vector3(sx * v * 0.55, H / 2.0, sz * v * 0.55)
			perna.rotation = Vector3(-sz * 0.05, 0, sx * 0.05)
			raiz.add_child(perna)
	for nivel in 3:
		var y0 := H * (0.12 + 0.3 * nivel)
		var y1 := y0 + H * 0.28
		for lado in 4:
			var a := TAU * lado / 4.0
			var c := Vector3(sin(a), 0, cos(a)) * v * 0.62
			var trava := _cil(0.08, 0.08, sqrt(pow(v * 1.1, 2) + pow(y1 - y0, 2)), casca, 4)
			trava.position = c + Vector3(0, (y0 + y1) / 2.0, 0)
			trava.rotation = Vector3(0, a, atan2(v * 1.1, y1 - y0) * (1.0 if nivel % 2 == 0 else -1.0))
			raiz.add_child(trava)
	var piso := _caixa(Vector3(v * 1.5, 0.3, v * 1.5), casca)
	piso.position.y = H
	raiz.add_child(piso)
	var casa := _peca(CONS + "watchTower_01.glb")
	if casa != null:
		casa.scale = Vector3.ONE * float(TORRE.escalaCasa)
		casa.position.y = H
		raiz.add_child(casa)
	var topo := H + 9.2 * float(TORRE.escalaCasa)
	# fogo de sinal no topo: o farol que se vê de longe
	var sinal := _particulas(raiz, 0, Color(1.0, 0.55, 0.18, 0.9), 0.9, 0.8, Vector3(0.4, 0.1, 0.4), 2.5)
	sinal.amount = 10 if celular else 18
	sinal.position = Vector3(0, topo - 1.0, 0)
	sinal.visibility_aabb = AABB(Vector3(-4, -2, -4), Vector3(8, 8, 8))
	var farol := OmniLight3D.new()
	farol.light_color = Color(1.0, 0.62, 0.3)
	farol.light_energy = 2.0
	farol.omni_range = 14.0
	farol.shadow_enabled = false
	farol.position = Vector3(0, topo - 0.5, 0)
	raiz.add_child(farol)
	var fum := _fumaca_alta(raiz, Vector3(0, topo, 0))
	fum.amount = 8 if celular else 14
	var b: float = TORRE.braseiro
	for lado in [-1.0, 1.0]:
		var br := _peca(CONS + "campfire_01.glb")
		if br != null:
			br.position = Vector3(b * lado, 0, b)
			raiz.add_child(br)
		var fogo := _particulas(raiz, 0, Color(1.0, 0.55, 0.18, 0.9), 0.5, 0.7, Vector3(0.25, 0.05, 0.25), 2.2)
		fogo.amount = 8 if celular else 14
		fogo.position = Vector3(b * lado, 0.3, b)
		var lz := OmniLight3D.new()
		lz.light_color = Color(1.0, 0.6, 0.3)
		lz.light_energy = 1.3
		lz.omni_range = 8.0
		lz.shadow_enabled = false
		lz.position = Vector3(b * lado, 1.2, b)
		raiz.add_child(lz)
	for g in raiz.find_children("*", "GeometryInstance3D", true, false):
		if celular:
			(g as GeometryInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	portao = raiz
	altura_torre = topo

## Coluna de fumaça que passa das copas (≈ 40 m): partículas grandes e lentas.
func _fumaca_alta(pai: Node3D, pos: Vector3) -> CPUParticles3D:
	var f := _particulas(pai, 0, Color(0.55, 0.53, 0.5, 0.32), 5.0, 14.0 if not celular else 11.0, Vector3(0.8, 0.3, 0.8), 0.0)
	f.amount = 14 if celular else 26
	f.position = pos
	f.direction = Vector3(0.08, 1, 0)
	f.spread = 6.0
	f.initial_velocity_min = 2.6
	f.initial_velocity_max = 3.4
	f.scale_amount_min = 0.8
	f.scale_amount_max = 2.2
	var c := Curve.new()
	c.add_point(Vector2(0.0, 0.5))
	c.add_point(Vector2(1.0, 2.6))
	f.scale_amount_curve = c
	f.visibility_aabb = AABB(Vector3(-20, -2, -20), Vector3(40, 60, 40))
	return f

# ---------------------------------------------------------------------------- trilhas enfeitiçadas
## A névoa «errada»: mais branca e densa que a do vale, presa ao círculo de entrada.
func _nevoa_enfeiticada(ef: Dictionary) -> void:
	var E: Dictionary = ef.get("entrada", {})
	if not E.has("x"):
		return
	var r := float(E.get("r", 4.0))
	var raiz := Node3D.new()
	raiz.name = "enfeiticada_" + str(ef.get("id", nevoas.size()))
	raiz.position = _pos(float(E.x), float(E.z))
	add_child(raiz)
	var p := _particulas(raiz, 0, Color(0.95, 0.96, 0.98, 0.6), 5.5, 7.0, Vector3(r * 1.1, 1.0, r * 1.1), 0.05)
	p.visibility_aabb = AABB(Vector3(-r - 6, -2, -r - 6), Vector3(2 * r + 12, 10, 2 * r + 12))
	p.amount = 18 if celular else 34
	p.position.y = 1.4
	p.initial_velocity_min = 0.05
	p.initial_velocity_max = 0.25
	p.spread = 180.0
	p.preprocess = 7.0
	# uma camada baixa, mais opaca, rente ao chão
	var b := _particulas(raiz, 0, Color(0.97, 0.98, 1.0, 0.65), 3.6, 6.0, Vector3(r, 0.2, r), 0.0)
	b.visibility_aabb = p.visibility_aabb
	b.amount = 10 if celular else 18
	b.position.y = 0.4
	b.initial_velocity_max = 0.15
	b.preprocess = 6.0
	nevoas.append({"id": str(ef.get("id", "")), "no": raiz, "x": float(E.x), "z": float(E.z), "r": r})

# ---------------------------------------------------------------------------- marcos altos
func _marco_alto(mk: Dictionary, F) -> void:
	var tipo := str(mk.get("tipo", ""))
	var x := float(mk.get("x", 0.0))
	var z := float(mk.get("z", 0.0))
	var raiz := Node3D.new()
	raiz.name = "alto_" + tipo
	raiz.position = _pos(x, z, -0.3)
	raiz.rotation.y = float(mk.get("yaw", 0.0))
	add_child(raiz)
	match tipo:
		"arvoreMorta":
			_arvore_morta(raiz, float(mk.get("altura", 42.0)))
		"toriiTorto":
			var t := _peca(CONS + "toriiGate_03.glb")
			if t != null:
				t.scale = Vector3.ONE * float(mk.get("escala", 3.4))
				t.rotation.z = 0.14
				t.rotation.x = -0.05
				raiz.add_child(t)
				for g in t.find_children("*", "GeometryInstance3D", true, false):
					(g as GeometryInstance3D).visibility_range_end = 0.0
		"fumacaPortao", "fumaca":
			# a do portão já sobe dele; um marco solto ganha a sua
			if F is Dictionary and Vector2(x - float(F.x), z - float(F.z)).length() < 12.0 and portao != null:
				raiz.queue_free()
				return
			_fumaca_alta(raiz, Vector3(0, 0.5, 0))
		_:
			raiz.queue_free()
			return
	altos.append({"tipo": tipo, "no": raiz})

## Árvore morta gigante: tronco cinza e galhos nus, alta o bastante para passar das copas.
func _arvore_morta(raiz: Node3D, h: float) -> void:
	var casca := StandardMaterial3D.new()
	if ResourceLoader.exists(TEX_CASCA):
		casca.albedo_texture = load(TEX_CASCA)
		casca.uv1_scale = Vector3(3, 10, 1)
	casca.albedo_color = Color(0.5, 0.47, 0.44)
	casca.roughness = 1.0
	var tronco := _cil(0.9, 2.2, h, casca, 9)
	tronco.position.y = h / 2.0
	raiz.add_child(tronco)
	# raízes abertas na base
	for i in 5:
		var a := TAU * i / 5.0 + 0.3
		var rz := _cil(0.25, 0.7, 5.0, casca, 6)
		rz.position = Vector3(sin(a) * 2.0, 0.8, cos(a) * 2.0)
		rz.rotation = Vector3(cos(a) * 1.1, 0, -sin(a) * 1.1)
		raiz.add_child(rz)
	# galhos nus no terço de cima, tortos e para cima
	var n := 7
	for i in n:
		var a := TAU * i / float(n) + 0.7 * i
		var y := h * (0.55 + 0.4 * i / float(n))
		var comp := h * (0.32 - 0.18 * i / float(n))
		var g := Node3D.new()
		g.position = Vector3(0, y, 0)
		g.rotation = Vector3(0, a, 0)
		raiz.add_child(g)
		var gl := _cil(0.12, 0.45, comp, casca, 5)
		gl.position = Vector3(0, comp * 0.45, comp * 0.25)
		gl.rotation.x = 0.9
		g.add_child(gl)
		var ponta := _cil(0.04, 0.14, comp * 0.5, casca, 4)
		ponta.position = Vector3(0, comp * 0.95, comp * 0.45)
		ponta.rotation = Vector3(0.3, 0, 0.5)
		g.add_child(ponta)
	for g in raiz.find_children("*", "GeometryInstance3D", true, false):
		(g as GeometryInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF if celular else GeometryInstance3D.SHADOW_CASTING_SETTING_ON

## Um quadro: pedras acesas tremulam; o resto é de ObjetosProva.
func atualizar(dt: float, t: float, estado = null) -> void:
	super.atualizar(dt, t, estado)
	for pd in pedras:
		if pd.acesa:
			pd.t += dt
			var k := minf(1.0, pd.t / 0.6)
			pd.luz.light_energy = (1.4 + 0.25 * sin(_rel * 13.0 + pd.no.position.x) * sin(_rel * 5.3)) * k
