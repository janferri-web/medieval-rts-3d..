class_name ObjetosProva
extends Node3D
## Objetos da Prova da Floresta no mundo, criados de data/missoes/m1_prova.json (BRIEF §2 e §4):
##   - marcos: torii com lanterna de pedra, que acende (luz e brilho) ao ser tocado;
##   - o Sino do Topo: armação de madeira com o sino, que balança ao ser tocado;
##   - obstáculos e perigos: fio com sininhos, troncos no rio, ponte de corda quebrada, paliçada caída,
##     barranco, vau, fosso de estacas, rede, tora que balança, pedras rolando (poeira antes), lamaçal,
##     vespeiro com enxame, névoa do vale, névoa venenosa, capim seco que pega fogo.
## Só desenho: dano, colisão e quando cada perigo dispara são da simulação (sim/jornada/prova.gd).
## Estado lido de w.prova.perigos (por id: tora px/pz, vespeiro ativo, capim celulas, armado) e
## dos eventos perigo*; as pedras são projéteis "pedra" da jornada (marcas_jornada.gd).
## Rotação como na sim: `rot` = direção (sin rot, cos rot) = eixo Z local.
## Celular: peças do cenário reaproveitadas, malhas simples e partículas CPUParticles3D poucas.

const CONS := "res://assets/cenario/construcoes/"
const VEG := "res://assets/cenario/vegetacao/"

var altura: Callable = func(_x: float, _z: float) -> float: return 0.0
var celular := false
var marcos: Array = []        # [{no, luz, chama, aceso, t}]
var sino: Node3D = null
var _sino_t := -1.0
var _sino_badalo: Node3D = null
var perigos: Array = []       # [{tipo, d, no, ...}]
var _mats := {}
var _rel := 0.0

func _pos(x: float, z: float, dy := 0.0) -> Vector3:
	return Vector3(x, float(altura.call(x, z)) + dy, z)

func _mat(nome: String, cor: Color, emissao := Color.BLACK, rug := 0.85) -> StandardMaterial3D:
	if _mats.has(nome):
		return _mats[nome]
	var m := StandardMaterial3D.new()
	m.albedo_color = cor
	m.roughness = rug
	if emissao != Color.BLACK:
		m.emission_enabled = true
		m.emission = emissao
	if cor.a < 1.0:
		m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_mats[nome] = m
	return m

func _peca(caminho: String) -> Node3D:
	if not ResourceLoader.exists(caminho):
		return null
	var ps: PackedScene = load(caminho)
	return ps.instantiate() if ps != null else null

func _caixa(tam: Vector3, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var b := BoxMesh.new()
	b.size = tam
	b.material = mat
	mi.mesh = b
	return mi

func _cil(r0: float, r1: float, h: float, mat: Material, seg := 8) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	var c := CylinderMesh.new()
	c.top_radius = r0
	c.bottom_radius = r1
	c.height = h
	c.radial_segments = seg
	c.rings = 1
	c.material = mat
	mi.mesh = c
	return mi

## Monta tudo a partir da missão M.
func montar(M: Dictionary) -> void:
	for m in M.get("marcos", []):
		_marco(m)
	if M.get("sino") is Dictionary:
		_sino(M.sino)
	var i := 0
	for o in M.get("obstaculos", []) + M.get("perigos", []) + M.get("zonas", []):
		_perigo(o, i)
		i += 1

# ---------------------------------------------------------------------------------- marcos
func _marco(m: Dictionary) -> void:
	var raiz := Node3D.new()
	raiz.name = "marco_" + str(m.get("id", marcos.size()))
	var x := float(m.x)
	var z := float(m.z)
	raiz.position = _pos(x, z, -0.05)
	raiz.rotation.y = float(m.get("yaw", 0.0))
	add_child(raiz)
	var tor := _peca(CONS + "toriiGate_03.glb")
	if tor != null:
		tor.scale = Vector3.ONE * 0.62
		raiz.add_child(tor)
	var lan := _peca(CONS + "stoneLantern_02.glb")
	if lan != null:
		lan.position = Vector3(2.6, 0, 0.6)
		raiz.add_child(lan)
	# a chama: esfera pequena (apagada = escura) e uma luz curta
	var chama := MeshInstance3D.new()
	var s := SphereMesh.new()
	s.radius = 0.13
	s.height = 0.26
	s.radial_segments = 8
	s.rings = 4
	chama.mesh = s
	chama.material_override = _mat("chama_off", Color(0.15, 0.12, 0.1))
	chama.position = Vector3(2.6, 1.5, 0.6)
	chama.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	raiz.add_child(chama)
	var luz := OmniLight3D.new()
	luz.light_color = Color(1.0, 0.66, 0.34)
	luz.omni_range = 7.0
	luz.light_energy = 0.0
	luz.shadow_enabled = false
	luz.position = chama.position + Vector3(0, 0.1, 0)
	luz.visible = false
	raiz.add_child(luz)
	# papel pendurado no torii (shide): faixa branca, fica mais clara quando aceso
	var papel := _caixa(Vector3(0.12, 0.5, 0.02), _mat("shide", Color(0.92, 0.9, 0.84)))
	papel.position = Vector3(0, 2.4, 0.15)
	raiz.add_child(papel)
	marcos.append({"no": raiz, "luz": luz, "chama": chama, "aceso": false, "t": 0.0, "id": str(m.get("id", ""))})

## Acende o marco i (lanterna e luz). Devolve a posição da chama (para os efeitos).
func acender(i: int) -> Vector3:
	if i < 0 or i >= marcos.size():
		return Vector3.ZERO
	var mk: Dictionary = marcos[i]
	if not mk.aceso:
		mk.aceso = true
		mk.t = 0.0
		mk.chama.material_override = _mat("chama_on", Color(1.0, 0.75, 0.4), Color(1.0, 0.55, 0.2) * 2.5)
		mk.luz.visible = true
	return mk.chama.global_position

func indice_marco(id: String) -> int:
	for i in marcos.size():
		if marcos[i].id == id:
			return i
	return -1

# ---------------------------------------------------------------------------------- sino
func _sino(S: Dictionary) -> void:
	var raiz := Node3D.new()
	raiz.name = "SinoDoTopo"
	raiz.position = _pos(float(S.x), float(S.z), -0.05)
	raiz.rotation.y = float(S.get("yaw", 0.0))
	add_child(raiz)
	var madeira := _mat("madeira_sino", Color(0.36, 0.2, 0.12))
	for lado in [-1.0, 1.0]:
		var poste := _caixa(Vector3(0.24, 3.4, 0.24), madeira)
		poste.position = Vector3(1.2 * lado, 1.7, 0)
		raiz.add_child(poste)
	var viga := _caixa(Vector3(3.2, 0.26, 0.34), madeira)
	viga.position = Vector3(0, 3.35, 0)
	raiz.add_child(viga)
	var teto := _caixa(Vector3(3.8, 0.12, 1.2), _mat("telha_sino", Color(0.18, 0.16, 0.15)))
	teto.position = Vector3(0, 3.6, 0)
	raiz.add_child(teto)
	var piv := Node3D.new()
	piv.position = Vector3(0, 3.2, 0)
	raiz.add_child(piv)
	var bronze := _mat("bronze", Color(0.55, 0.42, 0.22), Color.BLACK, 0.35)
	bronze.metallic = 0.85
	var corpo := _cil(0.32, 0.5, 1.0, bronze, 12)
	corpo.position = Vector3(0, -0.65, 0)
	piv.add_child(corpo)
	var aro := _cil(0.53, 0.53, 0.06, bronze, 12)
	aro.position = Vector3(0, -1.12, 0)
	piv.add_child(aro)
	# tronco que bate no sino (shumoku), pendurado ao lado
	var bat := _cil(0.11, 0.11, 1.4, madeira)
	bat.rotation.z = PI / 2.0
	bat.position = Vector3(1.4, 2.5, 0)
	raiz.add_child(bat)
	_sino_badalo = piv
	sino = raiz
	var lan := _peca(CONS + "stoneLantern_01.glb")
	if lan != null:
		lan.position = Vector3(-2.2, 0, 1.0)
		raiz.add_child(lan)

func tocar_sino() -> void:
	_sino_t = 0.0

# ---------------------------------------------------------------------------------- perigos
const ALIAS := {"troncosRio": "troncos", "ponteQuebrada": "ponteCorda", "fossoEstacas": "estacas", "toraBalanco": "tora",
	"pedrasRolando": "pedras", "nevoaVeneno": "nevoaVenenosa", "capim": "capimSeco", "capimFogo": "capimSeco", "fosso": "estacas"}
var _por_id := {}
var _fogos: Array = []       # [{p: CPUParticles3D, t, dura}]

func _perigo(o: Dictionary, i: int) -> void:
	var tipo := str(o.get("tipo", ""))
	tipo = ALIAS.get(tipo, tipo)
	var raiz := Node3D.new()
	raiz.name = "perigo_%d_%s" % [i, tipo]
	var x := float(o.get("x", 0.0))
	var z := float(o.get("z", 0.0))
	if o.get("pontos") is Array and not o.has("x"):
		var q: Array = o.pontos[o.pontos.size() / 2]
		x = float(q[0])
		z = float(q[1])
	if o.get("de") is Array and not o.has("x"):
		x = float(o.de[0])
		z = float(o.de[1])
	raiz.position = _pos(x, z)
	raiz.rotation.y = float(o.get("rot", 0.0))
	add_child(raiz)
	var P := {"tipo": tipo, "d": o, "no": raiz, "ativo": false, "t": -1.0, "i": i, "x": x, "z": z}
	var r := float(o.get("r", 3.0))
	var comp := float(o.get("comp", o.get("len", 6.0)))
	var madeira := _mat("estaca", Color(0.4, 0.28, 0.18))
	var corda := _mat("corda", Color(0.55, 0.45, 0.3))
	match tipo:
		"fioSino":
			for lado in [-0.5, 0.5]:
				var e := _cil(0.05, 0.06, 0.7, madeira, 6)
				e.position = Vector3(0, 0.3, comp * lado)
				raiz.add_child(e)
			var fio := _caixa(Vector3(0.012, 0.012, comp), _mat("fio", Color(0.8, 0.75, 0.62)))
			fio.position = Vector3(0, 0.28, 0)
			raiz.add_child(fio)
			var sinos := []
			for k in 3:
				var sn := _cil(0.035, 0.055, 0.08, _mat("latao", Color(0.85, 0.68, 0.3), Color.BLACK, 0.4), 6)
				sn.position = Vector3(0, 0.22, (k - 1) * comp * 0.28)
				raiz.add_child(sn)
				sinos.append(sn)
			P.sinos = sinos
		"troncos":
			var pts: Array = o.get("pontos", [[x, z]])
			var troncos := []
			raiz.rotation.y = 0.0
			for q in pts:
				var t := _peca(VEG + "log_0.glb")
				if t == null:
					t = _cil(0.4, 0.4, 4.0, _mat("tronco", Color(0.35, 0.25, 0.17)))
					t.rotation.z = PI / 2.0
				t.scale = Vector3(0.8, 0.8, 0.8)
				var h := Node3D.new()
				h.add_child(t)
				add_child(h)
				troncos.append({"no": h, "x": float(q[0]), "z": float(q[1])})
			P.troncos = troncos
		"ponteCorda":
			var tabua := _mat("tabua", Color(0.42, 0.3, 0.2))
			var quebrada: bool = o.get("quebrada", true)
			for k in int(comp / 0.6):
				var u := k * 0.6 - comp * 0.5
				if quebrada and absf(u) < comp * 0.16:
					continue  # o vão quebrado no meio
				var tb := _caixa(Vector3(1.5, 0.06, 0.4), tabua)
				var caida := quebrada and absf(u) < comp * 0.3
				var y := 0.6 - 0.25 * (1.0 - pow(2.0 * u / comp, 2.0))
				tb.position = Vector3(0, y - (0.8 * (1.0 - absf(u) / (comp * 0.3)) if caida else 0.0), u)
				if caida:
					tb.rotation.x = signf(u) * 0.7
				raiz.add_child(tb)
			for lado in [-0.8, 0.8]:
				for seg in [-1.0, 1.0]:
					var c := _caixa(Vector3(0.03, 0.03, comp * 0.34), corda)
					c.position = Vector3(lado, 1.3, seg * comp * 0.33)
					raiz.add_child(c)
				for ponta in [-0.5, 0.5]:
					var poste := _cil(0.08, 0.1, 1.6, madeira, 6)
					poste.position = Vector3(lado, 0.8, comp * ponta)
					raiz.add_child(poste)
				var pend := _caixa(Vector3(0.03, 1.4, 0.03), corda)
				pend.position = Vector3(lado, 0.6, comp * 0.16)
				pend.rotation.x = 0.35
				raiz.add_child(pend)
		"vau":
			for k in 7:
				var pd := _peca(VEG + "mossRock_1.glb")
				if pd == null:
					continue
				var a := k * 2.1
				pd.position = Vector3(sin(a) * r * 0.5, -0.25, cos(a) * r * 0.5 * (k / 7.0))
				pd.scale = Vector3.ONE * 0.35
				raiz.add_child(pd)
		"palicada":
			var n := maxi(1, int(ceil(comp / 6.8)))
			for k in n:
				var f := _peca(CONS + "woodenFence_01.glb")
				if f != null:
					f.position = Vector3(0, 0, (k - (n - 1) * 0.5) * 6.8)
					f.rotation = Vector3(-1.0 if k % 2 == 1 else -0.15, PI / 2.0 + sin(k * 2.3) * 0.2, 0.1)
					f.scale = Vector3(1.0, float(o.get("h", 1.5)) / 1.2, 1.0)
					raiz.add_child(f)
		"barranco":
			var w := _peca(CONS + "stoneWall_01.glb")
			if w != null:
				w.rotation.y = PI / 2.0
				w.scale = Vector3(comp / 26.0, float(o.get("h", 1.2)) / 3.1, 0.5)
				raiz.add_child(w)
		"estacas":
			var buraco := _cil(r, r * 0.9, 0.05, _mat("fosso", Color(0.08, 0.06, 0.05)), 16)
			buraco.position.y = 0.01
			raiz.add_child(buraco)
			var folhas := _cil(r * 1.04, r * 1.04, 0.05, _mat("folhas_fosso", Color(0.45, 0.32, 0.15)), 16)
			folhas.position.y = 0.05
			raiz.add_child(folhas)
			var estacas := Node3D.new()
			estacas.visible = false
			raiz.add_child(estacas)
			for k in 9:
				var a := k * 2.4
				var rr := r * 0.7 * fmod(0.2 + k * 0.37, 1.0)
				var e := _cil(0.0, 0.06, 0.8, madeira, 5)
				e.position = Vector3(sin(a) * rr, 0.25, cos(a) * rr)
				estacas.add_child(e)
			P.folhas = folhas
			P.estacas = estacas
		"rede":
			var rede := Node3D.new()
			for k in 7:
				var u := (k - 3) * r / 3.5
				var a := _caixa(Vector3(r * 2.0, 0.02, 0.02), corda)
				a.position = Vector3(0, 0.03, u)
				rede.add_child(a)
				var b := _caixa(Vector3(0.02, 0.02, r * 2.0), corda)
				b.position = Vector3(u, 0.03, 0)
				rede.add_child(b)
			raiz.add_child(rede)
			P.rede = rede
		"tora":
			var alto := float(o.get("altura", 5.0))
			var mad := _mat("madeira_sino", Color(0.36, 0.2, 0.12))
			for lado in [-1.0, 1.0]:
				var poste := _cil(0.18, 0.22, alto, mad, 6)
				poste.position = Vector3(2.6 * lado, alto * 0.5, 0)
				raiz.add_child(poste)
			var viga := _cil(0.14, 0.14, 5.4, mad, 6)
			viga.rotation.z = PI / 2.0
			viga.position = Vector3(0, alto, 0)
			raiz.add_child(viga)
			var piv := Node3D.new()
			piv.position = Vector3(0, alto, 0)
			raiz.add_child(piv)
			var cd := _caixa(Vector3(0.04, alto - 1.3, 0.04), corda)
			cd.position = Vector3(0, -(alto - 1.3) * 0.5, 0)
			piv.add_child(cd)
			var tora := _cil(0.35, 0.35, 2.4, _mat("tronco", Color(0.35, 0.25, 0.17)))
			tora.rotation.z = PI / 2.0
			tora.position = Vector3(0, -(alto - 1.1), 0)
			piv.add_child(tora)
			P.piv = piv
			P.tora = tora
			P.braco = alto - 1.1
		"pedras":
			var de: Array = o.get("de", [x, z])
			P.poeira = _particulas(self, 0, Color(0.72, 0.64, 0.52, 0.55), 1.0, 1.6, Vector3(1.5, 0.4, 1.5), 1.0)
			P.poeira.position = _pos(float(de[0]), float(de[1]), 0.5)
			P.poeira.amount = 16 if celular else 28
			P.poeira.emitting = false
		"lamacal":
			var lama := _cil(r, r, 0.04, _mat("lama", Color(0.2, 0.15, 0.1), Color.BLACK, 0.15), 20)
			lama.position.y = 0.04
			raiz.add_child(lama)
			for k in 5:
				var poca := _cil(r * 0.18, r * 0.18, 0.02, _mat("lama_agua", Color(0.28, 0.24, 0.18), Color.BLACK, 0.05), 10)
				poca.position = Vector3(sin(k * 2.2) * r * 0.55, 0.07, cos(k * 2.2) * r * 0.5)
				raiz.add_child(poca)
		"vespeiro":
			var ninho := MeshInstance3D.new()
			var sm := SphereMesh.new()
			sm.radius = 0.35
			sm.height = 0.9
			sm.radial_segments = 10
			sm.rings = 6
			ninho.mesh = sm
			ninho.material_override = _mat("ninho", Color(0.58, 0.47, 0.32))
			ninho.position = Vector3(0, float(o.get("altura", 2.4)), 0)
			raiz.add_child(ninho)
			var galho := _caixa(Vector3(1.4, 0.06, 0.06), _mat("tronco", Color(0.35, 0.25, 0.17)))
			galho.position = ninho.position + Vector3(0, 0.45, 0)
			raiz.add_child(galho)
			var poste := _cil(0.08, 0.12, ninho.position.y + 0.5, madeira, 6)
			poste.position = Vector3(0.7, (ninho.position.y + 0.5) * 0.5, 0)
			raiz.add_child(poste)
			var en := _particulas(raiz, 0, Color(0.1, 0.08, 0.03), 0.07, 1.0, Vector3(0.5, 0.5, 0.5), 0.0)
			en.position = ninho.position
			en.amount = 40 if celular else 80
			en.initial_velocity_min = 1.5
			en.initial_velocity_max = 3.0
			en.spread = 180.0
			en.damping_min = 2.0
			en.damping_max = 3.0
			en.emitting = false
			P.enxame = en
			P.ninho_y = ninho.position.y
		"nevoa", "nevoaVenenosa":
			var verde := tipo == "nevoaVenenosa"
			var n := _particulas(raiz, 0, Color(0.42, 0.6, 0.22, 0.14) if verde else Color(0.85, 0.88, 0.86, 0.1), 5.0 * clampf(r / 10.0, 1.0, 2.0), 7.0, Vector3(r * 0.8, 0.8, r * 0.8), 0.05)
			n.amount = (12 if celular else 24) if verde else (10 if celular else 20)
			n.preprocess = 7.0
			n.initial_velocity_max = 0.25
			n.position.y = 1.0
			P.nevoa = n
		"capimSeco":
			var seco := _cil(r, r, 0.02, _mat("capim_seco", Color(0.62, 0.52, 0.28, 0.55), Color.BLACK, 0.95), 24)
			seco.position.y = 0.03
			seco.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			raiz.add_child(seco)
		_:
			pass
	perigos.append(P)
	_por_id[str(o.get("id", tipo + "@%d,%d" % [int(x), int(z)]))] = P

## CPUParticles3D barato: billboard, sem sombra. `n` 0 = o chamador define amount.
func _particulas(pai: Node3D, n: int, cor: Color, tam: float, vida: float, caixa: Vector3, sobe: float) -> CPUParticles3D:
	var p := CPUParticles3D.new()
	p.amount = maxi(1, n if n > 0 else 16)
	p.lifetime = vida
	p.emission_shape = CPUParticles3D.EMISSION_SHAPE_BOX
	p.emission_box_extents = caixa
	p.direction = Vector3.UP
	p.spread = 60.0
	p.gravity = Vector3(0, sobe, 0)
	p.initial_velocity_min = 0.1
	p.initial_velocity_max = 0.6
	p.scale_amount_min = 0.6
	p.scale_amount_max = 1.2
	var q := QuadMesh.new()
	q.size = Vector2(tam, tam)
	var m := StandardMaterial3D.new()
	m.albedo_color = cor
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.billboard_mode = BaseMaterial3D.BILLBOARD_PARTICLES
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	m.vertex_color_use_as_albedo = true
	if cor.r > 0.9 and cor.g < 0.7:
		m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	var g := Gradient.new()
	g.set_color(0, Color(1, 1, 1, 1))
	g.set_color(1, Color(1, 1, 1, 0))
	var tx := GradientTexture2D.new()
	tx.gradient = g
	tx.fill = GradientTexture2D.FILL_RADIAL
	tx.fill_from = Vector2(0.5, 0.5)
	tx.fill_to = Vector2(0.5, 0.0)
	tx.width = 32
	tx.height = 32
	m.albedo_texture = tx
	q.material = m
	p.mesh = q
	p.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	pai.add_child(p)
	return p

func _por(id) -> Variant:
	return _por_id.get(str(id))

## Evento perigo* da sim (sim/jornada/prova.gd): reage o desenho do perigo `e.id`.
func evento(e: Dictionary) -> void:
	var P = _por(e.get("id", ""))
	match str(e.type):
		"perigoFio":
			if P != null:
				P.t = 0.0
		"perigoEstacas":
			if P != null:
				P.folhas.visible = false
				P.estacas.visible = true
		"perigoRede":
			if P != null:
				P.ativo = true
				P.t = 0.0
				P.prende = float(e.get("dur", 2.0))
				P.no.position = _pos(float(e.get("x", P.x)), float(e.get("z", P.z)))
		"perigoAviso":
			if P != null and P.has("poeira"):
				P.poeira.position = _pos(float(e.x), float(e.z), 0.4)
				P.poeira.emitting = true
				P.t = 0.0
				P.aviso = float(e.get("dur", 1.2))
		"perigoEnxame":
			if P != null:
				P.ativo = bool(e.get("ativo", true))
				P.enxame.emitting = P.ativo
		"perigoFogo":
			_fogo_em(float(e.x), float(e.z), float(P.d.get("dura", P.d.get("fogo", {}).get("queima", 7.0))) if P != null else 7.0)

## Uma célula de fogo (2 m): chama aditiva + fumaça, apaga sozinha depois de `dura` s.
func _fogo_em(x: float, z: float, dura: float) -> void:
	if _fogos.size() >= (8 if celular else 18):
		var velho = _fogos.pop_front()
		velho.p.queue_free()
	var p := _particulas(self, 0, Color(1.0, 0.5, 0.15, 0.85), 0.7, 0.8, Vector3(0.9, 0.1, 0.9), 2.0)
	p.amount = 10 if celular else 16
	p.position = _pos(x, z, 0.1)
	var f := _particulas(p, 0, Color(0.18, 0.16, 0.14, 0.3), 1.8, 2.6, Vector3(0.8, 0.2, 0.8), 1.2)
	f.amount = 4 if celular else 7
	f.position.y = 0.9
	_fogos.append({"p": p, "t": 0.0, "dura": dura})

## Um quadro: lanternas, sino, e os perigos pelo relógio da sim `t` e pelo estado `estado`
## (w.prova.perigos: [{id, tipo, ativo, armado, px, pz, celulas...}]).
func atualizar(dt: float, t: float, estado = null) -> void:
	_rel += dt
	for mk in marcos:
		if mk.aceso:
			mk.t += dt
			var k := minf(1.0, mk.t / 0.6)
			mk.luz.light_energy = (1.4 + 0.25 * sin(_rel * 13.0 + mk.no.position.x) * sin(_rel * 5.3)) * k
	if _sino_t >= 0.0 and _sino_badalo != null:
		_sino_t += dt
		_sino_badalo.rotation.x = 0.35 * exp(-_sino_t * 1.2) * sin(_sino_t * 6.0)
		if _sino_t > 5.0:
			_sino_t = -1.0
	var est := {}
	if estado is Array:
		for h in estado:
			if h is Dictionary:
				est[str(h.get("id", ""))] = h
	for f in _fogos.duplicate():
		f.t += dt
		if f.t > f.dura:
			f.p.emitting = false
			if f.t > f.dura + 2.5:
				f.p.queue_free()
				_fogos.erase(f)
	for P in perigos:
		var o: Dictionary = P.d
		var E = est.get(str(o.get("id", "")))
		if P.t >= 0.0:
			P.t += dt
		match P.tipo:
			"fioSino":
				var amp := 0.6 * exp(-P.t * 2.0) if P.t >= 0.0 else 0.0
				for k in P.sinos.size():
					P.sinos[k].rotation.z = amp * sin(_rel * 22.0 + k)
			"troncos":
				var per := float(o.get("periodo", 5.0))
				var amp := float(o.get("amp", 1.5))
				for k in P.troncos.size():
					var tr: Dictionary = P.troncos[k]
					var u := sin(TAU * (t / per + k * 0.31))
					var px: float = tr.x + u * amp * 0.3
					var pz: float = tr.z + u * amp
					var ag: float = 0.0
					if T_agua.is_valid():
						var a = T_agua.call(px, pz)
						ag = float(a) if a != null and not is_nan(float(a)) else float(altura.call(px, pz))
					else:
						ag = float(altura.call(px, pz))
					tr.no.position = Vector3(px, ag - 0.15 + 0.06 * sin(_rel * 2.0 + k), pz)
					tr.no.rotation.y = PI / 2.0 + 0.25 * sin(_rel * 0.7 + k)
			"tora":
				var u := 0.0
				if E is Dictionary and E.has("fase"):
					u = float(E.fase)
				else:
					u = sin(TAU * t / float(o.get("periodo", 2.6)))
				var amp := float(o.get("amp", 3.0))
				P.piv.rotation.x = -asin(clampf(u * amp / P.braco, -0.95, 0.95))
				# perto do meio do arco (onde a tora corre mais), brilho vermelho: esquivar
				var forte := absf(u) < 0.35
				P.tora.material_override = _mat("tora_vermelha", Color(0.45, 0.18, 0.12), Color(1.0, 0.1, 0.04) * 1.1) if forte else null
			"pedras":
				if P.t >= 0.0 and P.t > float(P.get("aviso", 1.2)) + 0.4:
					P.poeira.emitting = false
					P.t = -1.0
			"rede":
				if P.ativo and P.t >= 0.0:
					var u := minf(1.0, P.t / 0.25)
					P.rede.position.y = 0.9 * u
					P.rede.scale = Vector3(1.0 - 0.6 * u, 1.0, 1.0 - 0.6 * u)
					if P.t > float(P.get("prende", 2.0)) + 0.5:
						P.ativo = false
						P.rede.visible = false
			"vespeiro":
				if E is Dictionary and E.has("ativo") and bool(E.ativo) != P.ativo:
					P.ativo = bool(E.ativo)
					P.enxame.emitting = P.ativo
				if P.ativo and heroi_pos is Vector3:
					# o enxame segue o herói (fica entre o ninho e ele)
					var alvo: Vector3 = heroi_pos + Vector3(0, 1.4, 0)
					P.enxame.global_position = P.enxame.global_position.lerp(alvo, 1.0 - exp(-3.0 * dt))
				elif not P.ativo:
					P.enxame.position = Vector3(0, P.ninho_y, 0)
		if E is Dictionary and E.get("armado") == true and P.tipo == "estacas" and not P.folhas.visible:
			# a sim rearmou (falha da prova): o fosso volta a ficar coberto
			P.folhas.visible = true
			P.estacas.visible = false
		if E is Dictionary and E.get("armado") == true and P.tipo == "rede" and not P.ativo:
			P.rede.visible = true
			P.no.position = _pos(P.x, P.z)
			P.rede.position.y = 0.0
			P.rede.scale = Vector3.ONE

## posição do herói (o enxame persegue) e nível da água (troncos boiam), da cena
var heroi_pos = null
var T_agua: Callable
