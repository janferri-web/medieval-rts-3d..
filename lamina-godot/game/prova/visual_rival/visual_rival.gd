extends RefCounted
## Aplica as variações visuais dos rivais e candidatos da Missão 1 (data/visual_rivais.json) num
## personagem instanciado de assets/personagens/<modelo>.glb, sem modelo novo:
##  - cores do clã: os materiais traje:<nome> ganham cópia com albedo_color pela regra de
##    regrasMateriais (o corpo não muda: não há máscara de roupa no albedo exportado);
##  - brasão (peito ou costas): quadro com brasao.gdshader preso ao osso chest;
##  - acessórios (jinbaori, hachimaki, mascara, chapeu, faixaOmbro, sashimono, lanterna, bolsaBombas, escudo)
##    presos a ossos por BoneAttachment3D, medidos na malha em repouso (cache por modelo).
## Cópia de execução de tools/visual_rivais/visual_rival.gd (o export Android exclui tools/*; bug B6 do QA).
## A ferramenta do editor continua lá; mudanças nas regras devem ir para as duas.
## Uso: VR.aplicar(instancia_do_glb, VR.definicao("rv.jun")) — a instância precisa estar na árvore e
## ainda em repouso (antes do AnimationPlayer tocar), por causa da medição.

const DADOS := "res://data/visual_rivais.json"
const BRASAO_SHADER := preload("res://game/prova/visual_rival/brasao.gdshader")
## os brasões vêm daqui (tools/ fica fora do APK): o caminho do JSON é trocado na leitura
const TOOLS := "res://tools/visual_rivais/"
const AQUI := "res://game/prova/visual_rival/"

static var _dados: Dictionary = {}
static var _medidas: Dictionary = {}


## O JSON inteiro (carregado uma vez).
static func dados() -> Dictionary:
	if _dados.is_empty():
		_dados = JSON.parse_string(FileAccess.get_file_as_string(DADOS))
	return _dados


## Definição resolvida de um rival (rv.*): modelo, cores {primaria, secundaria, fundo, figura}, brasao, acessorios.
static func definicao(id: String) -> Dictionary:
	var r: Dictionary = dados()["rivais"][id]
	return _resolver(r, r["cla"], r.get("cores", {}), false, 1.0)


## Definição de um candidato genérico do clã `cla`; `modelo` (opcional) é o de m1_prova.json.
## Escolhe entre as variantes do clã com esse modelo (ou todas) por hash(id).
static func definicao_candidato(id: String, cla: String, modelo := "") -> Dictionary:
	var vs: Array = dados()["candidatos"]["cd." + cla]
	var cand := vs.filter(func(v): return v["modelo"] == modelo)
	if cand.is_empty():
		cand = vs
	var v: Dictionary = cand[absi(id.hash()) % cand.size()]
	return _resolver(v, cla, {}, v.get("inverter", false), v.get("tom", 1.0))


static func _resolver(r: Dictionary, cla: String, sobre: Dictionary, inverter: bool, tom: float) -> Dictionary:
	var c: Dictionary = dados()["clas"][cla]
	var cores := {}
	for k in ["primaria", "secundaria", "fundo", "figura"]:
		cores[k] = Color.html(sobre.get(k, c[k]))
	if inverter:
		var t: Color = cores["primaria"]
		cores["primaria"] = cores["secundaria"]
		cores["secundaria"] = t
	if tom != 1.0:
		for k in ["primaria", "secundaria"]:
			var x: Color = cores[k]
			cores[k] = Color(clampf(x.r * tom, 0, 1), clampf(x.g * tom, 0, 1), clampf(x.b * tom, 0, 1))
	return {"modelo": r["modelo"], "cla": cla, "svg": c["svg"], "cores": cores, "brasao": r.get("brasao", {}), "acessorios": r.get("acessorios", [])}


static func _cor(d: Dictionary, nome) -> Color:
	var s := str(nome)
	if s.begins_with("#"):
		return Color.html(s)
	return d["cores"].get(s, Color.GRAY)


## Aplica a definição `d` na instância `raiz` do GLB do modelo d.modelo.
static func aplicar(raiz: Node3D, d: Dictionary) -> void:
	var skel: Skeleton3D = raiz.find_children("*", "Skeleton3D", true, false)[0]
	var base: Dictionary = dados()["modelos"][d["modelo"]]
	var m := _medir(d["modelo"], raiz, skel)
	_cores(raiz, d)
	var colete: bool = d["acessorios"].any(func(a): return a["tipo"] == "jinbaori")
	if not d["brasao"].is_empty():
		_brasao(skel, m, d, 0.025 if colete else 0.0)
	for a in d["acessorios"]:
		var tipo: String = a["tipo"]
		if tipo == "hachimaki" and base.get("capacete", false):
			tipo = "faixaOmbro"
		match tipo:
			"jinbaori": _jinbaori(skel, m, _cor(d, a.get("cor", "primaria")), _cor(d, a.get("borda", "secundaria")))
			"hachimaki": _hachimaki(skel, m, _cor(d, a.get("cor", "secundaria")))
			"mascara": _mascara(skel, m, _cor(d, a.get("cor", "secundaria")))
			"chapeu": _chapeu(raiz, skel, m, _cor(d, a.get("cor", "primaria")), base)
			"faixaOmbro": _faixa(skel, m, _cor(d, a.get("cor", "secundaria")))
			"sashimono": _sashimono(skel, m, d, _cor(d, a.get("cor", "secundaria")))
			"lanterna": _lanterna(skel, m, _cor(d, a.get("cor", "secundaria")))
			"bolsaBombas": _bombas(skel, m, _cor(d, a.get("cor", "#1c1a18")))
			"escudo": _escudo(skel, m, d, a)


# ------------------------------------------------------------------------------ cores
static func _cores(raiz: Node, d: Dictionary) -> void:
	# o corpo (corpo_*) fica como está: o albedo exportado não tem máscara de roupa (o ORM das
	# variantes não guarda classes: canal R todo branco). A cor do clã vai nos panos do traje,
	# no jinbaori e nos acessórios.
	var regras: Dictionary = dados()["regrasMateriais"]
	for mi: MeshInstance3D in raiz.find_children("*", "MeshInstance3D", true, false):
		if mi.mesh == null:
			continue
		for s in mi.mesh.get_surface_count():
			var mat := mi.get_active_material(s)
			if not (mat is StandardMaterial3D) or not mat.resource_name.begins_with("traje:"):
				continue
			var chave := mat.resource_name.split(":")[1]
			for slot in regras:
				if chave in regras[slot]:
					var nm := (mat as StandardMaterial3D).duplicate() as StandardMaterial3D
					nm.albedo_color = d["cores"][slot]
					mi.set_surface_override_material(s, nm)


# ------------------------------------------------------------------------------ medição (repouso)
static func _xf(n: Node, skel: Skeleton3D) -> Transform3D:
	var t := Transform3D.IDENTITY
	var x := n
	while x != null and x != skel:
		if x is BoneAttachment3D:
			return skel.get_bone_global_rest((x as BoneAttachment3D).bone_idx) * t
		if x is Node3D:
			t = (x as Node3D).transform * t
		x = x.get_parent()
	if x == skel:
		return t
	return skel.global_transform.affine_inverse() * (n as Node3D).global_transform


static func _osso(skel: Skeleton3D, nome: String) -> Vector3:
	var i := skel.find_bone(nome)
	return skel.get_bone_global_rest(i).origin if i >= 0 else Vector3.ZERO


## medidas no espaço do esqueleto (cache por modelo)
static func _medir(modelo: String, raiz: Node, skel: Skeleton3D) -> Dictionary:
	if _medidas.has(modelo):
		return _medidas[modelo]
	var pts := PackedVector3Array()
	var corpo := PackedVector3Array()  # só a malha com pele (corpo e cabelo, sem capacete nem chapéu)
	for mi: MeshInstance3D in raiz.find_children("*", "MeshInstance3D", true, false):
		if mi.mesh == null:
			continue
		var xf := _xf(mi, skel)
		var pele := mi.skin != null or mi.name == "corpo"
		for s in mi.mesh.get_surface_count():
			var v: PackedVector3Array = mi.mesh.surface_get_arrays(s)[Mesh.ARRAY_VERTEX]
			for i in range(0, v.size(), 2):
				pts.append(xf * v[i])
				if pele:
					corpo.append(xf * v[i])
	var C := _osso(skel, "chest")
	var H := _osso(skel, "head")
	var Ht := _osso(skel, "headTop")
	var hh := maxf(Ht.y - H.y, 0.12)
	# tronco na altura do peito: frente e costas (faixa central) e meia largura
	var zf := -INF
	var zb := INF
	for p in pts:
		if absf(p.x - C.x) < 0.05 and absf(p.y - C.y) < 0.05:
			zf = maxf(zf, p.z)
			zb = minf(zb, p.z)
	var zc := (zf + zb) * 0.5
	var rz := (zf - zb) * 0.5
	var xs := []
	for p in pts:
		if absf(p.y - (C.y - 0.06)) < 0.04 and absf(p.z - zc) < rz:
			xs.append(absf(p.x - C.x))
	xs.sort()
	var rx: float = xs[int(xs.size() * 0.8)] if xs.size() > 4 else rz * 1.3
	rx = clampf(rx, rz * 1.05, rz * 1.7)
	# cabeça: raio horizontal em duas alturas (testa e boca)
	var raio := func(y: float) -> float:
		var ds := []
		for p in corpo:
			if absf(p.y - y) < 0.015:
				var dd := Vector2(p.x - H.x, p.z - H.z).length()
				if dd < 0.2:
					ds.append(dd)
		ds.sort()
		return ds[int(ds.size() * 0.92)] if ds.size() > 4 else 0.1
	var topo := -INF
	for p in pts:
		if Vector2(p.x - H.x, p.z - H.z).length() < 0.12:
			topo = maxf(topo, p.y)
	# alto do crânio pela malha do corpo: testa ≈ 5,5 cm abaixo, boca ≈ 15,5 cm abaixo
	var cranio := -INF
	for p in corpo:
		if Vector2(p.x - H.x, p.z - H.z).length() < 0.12 and p.y < H.y + 0.4:
			cranio = maxf(cranio, p.y)
	if cranio == -INF:
		cranio = H.y + hh
	var yt := cranio - 0.055
	var yb := cranio - 0.155
	var m := {
		"C": C, "H": H, "Ht": Ht, "hh": hh, "zf": zf, "zb": zb, "zc": zc, "rz": rz, "rx": rx,
		"yTesta": yt, "rTesta": raio.call(yt), "yBoca": yb, "rBoca": raio.call(yb), "topo": topo, "cranio": cranio,
		"hips": _osso(skel, "hips"), "maoE": _osso(skel, "hand_L"),
	}
	_medidas[modelo] = m
	return m


# ------------------------------------------------------------------------------ encaixe
## prende `no` ao osso com a transformação `t` dada no espaço do esqueleto (repouso)
static func _prender(skel: Skeleton3D, osso: String, no: Node3D, t: Transform3D) -> void:
	var i := skel.find_bone(osso)
	var ba := BoneAttachment3D.new()
	ba.name = "vis_" + no.name
	skel.add_child(ba)
	ba.bone_name = osso
	no.transform = skel.get_bone_global_rest(i).affine_inverse() * t
	ba.add_child(no)


static func _mat(c: Color, rug := 0.85) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.albedo_color = c
	m.roughness = rug
	return m


static func _malha(nome: String, mesh: Mesh, mat: Material) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.name = nome
	mi.mesh = mesh
	mi.material_override = mat
	return mi


static func _faixa_cilindro(r: float, h: float, c: Color) -> CylinderMesh:
	var cm := CylinderMesh.new()
	cm.top_radius = r
	cm.bottom_radius = r
	cm.height = h
	cm.radial_segments = 10
	cm.rings = 1
	cm.cap_top = false
	cm.cap_bottom = false
	var m := _mat(c)
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	cm.material = m
	return cm


static func _brasao_malha(d: Dictionary, tam: float, nome := "brasao") -> MeshInstance3D:
	var q := QuadMesh.new()
	q.size = Vector2(tam, tam)
	var sm := ShaderMaterial.new()
	sm.shader = BRASAO_SHADER
	sm.set_shader_parameter("mascara", load(str(d["svg"]).replace(TOOLS, AQUI)))
	sm.set_shader_parameter("fundo", d["cores"]["fundo"])
	sm.set_shader_parameter("figura", d["cores"]["figura"])
	return _malha(nome, q, sm)


static func _brasao(skel: Skeleton3D, m: Dictionary, d: Dictionary, folga := 0.0) -> void:
	var b: Dictionary = d["brasao"]
	var costas: bool = b.get("onde", "costas") == "costas"
	# costas: grande (lido de trás, a câmera segue o herói); peito: menor
	var tam: float = (0.26 if costas else 0.17) * float(b.get("escala", 1.0))
	var C: Vector3 = m["C"]
	var y := C.y - (0.04 if costas else 0.06)
	var z: float = (m["zb"] - 0.014 - folga) if costas else (m["zf"] + 0.014 + folga)
	# quadro olha para −Z nas costas (QuadMesh olha para +Z)
	var basis := Basis(Vector3.UP, PI) if costas else Basis.IDENTITY
	_prender(skel, "chest", _brasao_malha(d, tam), Transform3D(basis, Vector3(C.x, y, z)))


## colete sem mangas (jinbaori): painéis da frente e de trás do ombro ao quadril, cor do clã e barra
static func _jinbaori(skel: Skeleton3D, m: Dictionary, c: Color, borda: Color) -> void:
	var C: Vector3 = m["C"]
	var y0: float = m["hips"].y - 0.06
	var y1: float = C.y + 0.14
	var w: float = m["rx"] * 1.7
	for frente in [true, false]:
		var bx := BoxMesh.new()
		bx.size = Vector3(w if not frente else w * 0.3, y1 - y0, 0.01)
		bx.material = _mat(c)
		var z: float = (m["zf"] + 0.02) if frente else (m["zb"] - 0.02)
		if frente:
			# frente aberta: duas abas
			for s in [-1.0, 1.0]:
				_prender(skel, "chest", _malha("jinbaori", bx, null), Transform3D(Basis.IDENTITY, Vector3(C.x + s * w * 0.35, (y0 + y1) * 0.5, z)))
		else:
			_prender(skel, "chest", _malha("jinbaori", bx, null), Transform3D(Basis.IDENTITY, Vector3(C.x, (y0 + y1) * 0.5, z)))
		var barra := BoxMesh.new()
		barra.size = Vector3(w, 0.035, 0.016)
		barra.material = _mat(borda)
		_prender(skel, "chest", _malha("jinbaoriBarra", barra, null), Transform3D(Basis.IDENTITY, Vector3(C.x, y0 + 0.02, z)))
	# ombreiras que ligam os painéis
	var om := BoxMesh.new()
	om.size = Vector3(w * 0.3, 0.014, m["zf"] - m["zb"] + 0.05)
	om.material = _mat(c)
	for s in [-1.0, 1.0]:
		_prender(skel, "chest", _malha("jinbaoriOmbro", om, null), Transform3D(Basis.IDENTITY, Vector3(C.x + s * w * 0.32, y1, m["zc"])))


static func _hachimaki(skel: Skeleton3D, m: Dictionary, c: Color) -> void:
	var H: Vector3 = m["H"]
	var r: float = m["rTesta"] + 0.008
	var no := _malha("hachimaki", _faixa_cilindro(r, 0.035, c), null)
	_prender(skel, "head", no, Transform3D(Basis.IDENTITY, Vector3(H.x, m["yTesta"], H.z)))
	# pontas soltas atrás
	var bx := BoxMesh.new()
	bx.size = Vector3(0.03, 0.12, 0.006)
	bx.material = _mat(c)
	for s in [-1.0, 1.0]:
		var p := _malha("hachimakiPonta", bx, null)
		_prender(skel, "head", p, Transform3D(Basis(Vector3.FORWARD, s * 0.35), Vector3(H.x + s * 0.025, m["yTesta"] - 0.06, H.z - r - 0.005)))


static func _mascara(skel: Skeleton3D, m: Dictionary, c: Color) -> void:
	var H: Vector3 = m["H"]
	var r: float = m["rBoca"] + 0.012
	var cm := _faixa_cilindro(r, 0.075, c)
	cm.bottom_radius = r * 0.92
	var no := _malha("mascara", cm, null)
	_prender(skel, "head", no, Transform3D(Basis.IDENTITY, Vector3(H.x, m["yBoca"], H.z + 0.01)))


static func _chapeu(raiz: Node, skel: Skeleton3D, m: Dictionary, c: Color, base: Dictionary) -> void:
	if base.get("chapeu") != null:
		var velho := raiz.find_child(base["chapeu"], true, false)
		if velho:
			velho.visible = false
	var H: Vector3 = m["H"]
	var cm := CylinderMesh.new()
	cm.top_radius = 0.012
	cm.bottom_radius = maxf(m["rTesta"] * 2.6, 0.22)
	cm.height = 0.11
	cm.radial_segments = 12
	cm.rings = 1
	var mat := _mat(c, 0.7)
	mat.cull_mode = BaseMaterial3D.CULL_DISABLED
	cm.material = mat
	var no := _malha("chapeu", cm, null)
	var yc: float = (m["topo"] if base.get("capacete", false) else m["cranio"]) + 0.01
	_prender(skel, "head", no, Transform3D(Basis.IDENTITY, Vector3(H.x, yc, H.z)))
	# aba de baixo escura (lê como chapéu de longe)
	var cm2 := _faixa_cilindro(m["rTesta"] + 0.01, 0.03, c.darkened(0.5))
	_prender(skel, "head", _malha("chapeuFita", cm2, null), Transform3D(Basis.IDENTITY, Vector3(H.x, yc - 0.045, H.z)))


static func _faixa(skel: Skeleton3D, m: Dictionary, c: Color) -> void:
	var C: Vector3 = m["C"]
	var t := TorusMesh.new()
	t.inner_radius = 0.93
	t.outer_radius = 1.0
	t.rings = 16
	t.ring_segments = 4
	t.material = _mat(c)
	var rx: float = m["rx"] + 0.015
	var rz: float = m["rz"] + 0.015
	var b := Basis(Vector3.BACK, deg_to_rad(38.0)) * Basis.from_scale(Vector3(rx, 0.75, rz))
	_prender(skel, "chest", _malha("faixaOmbro", t, null), Transform3D(b, Vector3(C.x, C.y - 0.07, m["zc"])))


static func _sashimono(skel: Skeleton3D, m: Dictionary, d: Dictionary, c: Color) -> void:
	var C: Vector3 = m["C"]
	var z: float = m["zb"] - 0.035
	var y0 := C.y - 0.15
	var y1: float = m["topo"] + 0.38
	var haste := CylinderMesh.new()
	haste.top_radius = 0.008
	haste.bottom_radius = 0.008
	haste.height = y1 - y0
	haste.radial_segments = 5
	haste.rings = 1
	haste.material = _mat(Color("#2a1e16"))
	_prender(skel, "chest", _malha("sashimonoHaste", haste, null), Transform3D(Basis.IDENTITY, Vector3(C.x, (y0 + y1) * 0.5, z)))
	var q := QuadMesh.new()
	q.size = Vector2(0.2, 0.34)
	var mq := _mat(c)
	mq.cull_mode = BaseMaterial3D.CULL_DISABLED
	q.material = mq
	var flag_y := y1 - 0.19
	_prender(skel, "chest", _malha("sashimono", q, null), Transform3D(Basis(Vector3.UP, PI), Vector3(C.x + 0.1, flag_y, z - 0.004)))
	var br := _brasao_malha(d, 0.15, "sashimonoBrasao")
	_prender(skel, "chest", br, Transform3D(Basis(Vector3.UP, PI), Vector3(C.x + 0.1, flag_y, z - 0.009)))
	var br2 := _brasao_malha(d, 0.15, "sashimonoBrasao2")
	_prender(skel, "chest", br2, Transform3D(Basis.IDENTITY, Vector3(C.x + 0.1, flag_y, z + 0.001)))


static func _lanterna(skel: Skeleton3D, m: Dictionary, c: Color) -> void:
	var P: Vector3 = m["hips"]
	var cm := CylinderMesh.new()
	cm.top_radius = 0.065
	cm.bottom_radius = 0.065
	cm.height = 0.18
	cm.radial_segments = 8
	cm.rings = 2
	var mat := _mat(c, 0.6)
	mat.emission_enabled = true
	mat.emission = c
	mat.emission_energy_multiplier = 1.2
	cm.material = mat
	var x: float = P.x + m["rx"] * 0.95
	_prender(skel, "hips", _malha("lanterna", cm, null), Transform3D(Basis.IDENTITY, Vector3(x, P.y - 0.14, P.z + 0.03)))
	for dy in [0.095, -0.095]:
		var tampa := CylinderMesh.new()
		tampa.top_radius = 0.05
		tampa.bottom_radius = 0.05
		tampa.height = 0.015
		tampa.radial_segments = 8
		tampa.material = _mat(Color("#1e1a16"))
		_prender(skel, "hips", _malha("lanternaTampa", tampa, null), Transform3D(Basis.IDENTITY, Vector3(x, P.y - 0.14 + dy, P.z + 0.03)))


static func _bombas(skel: Skeleton3D, m: Dictionary, c: Color) -> void:
	var P: Vector3 = m["hips"]
	var sm := SphereMesh.new()
	sm.radius = 0.034
	sm.height = 0.068
	sm.radial_segments = 8
	sm.rings = 4
	sm.material = _mat(c, 0.5)
	var pavio := BoxMesh.new()
	pavio.size = Vector3(0.008, 0.03, 0.008)
	pavio.material = _mat(Color("#e0a040"))
	for k in 3:
		var a := -0.6 + k * 0.6
		var p := Vector3(P.x - sin(a) * (m["rx"] + 0.02), P.y - 0.08, P.z + cos(a) * (m["rz"] + 0.02))
		_prender(skel, "hips", _malha("bomba", sm, null), Transform3D(Basis.IDENTITY, p))
		_prender(skel, "hips", _malha("pavio", pavio, null), Transform3D(Basis.IDENTITY, p + Vector3(0, 0.04, 0)))


static func _escudo(skel: Skeleton3D, m: Dictionary, d: Dictionary, a: Dictionary) -> void:
	var cena: PackedScene = load(a["glb"])
	var e: Node3D = cena.instantiate()
	e.name = "escudo"
	var esc: float = a.get("escala", 1.4)
	# encaixe leftArm do soldado (clipes.json: anexos.shield, osso hand_L): local do osso
	var q := Quaternion(0.371986, 0.554454, 0.486545, 0.563455)
	var local := Transform3D(Basis(q).scaled(Vector3.ONE * esc), Vector3(0.057531, 0.109499, 0.000479))

	var ba := BoneAttachment3D.new()
	ba.name = "vis_escudo"
	skel.add_child(ba)
	ba.bone_name = "hand_L"
	e.transform = local
	ba.add_child(e)
	for mi: MeshInstance3D in e.find_children("*", "MeshInstance3D", true, false):
		for s in mi.mesh.get_surface_count():
			var mat := mi.get_active_material(s)
			if mat is StandardMaterial3D:
				var nm := (mat as StandardMaterial3D).duplicate() as StandardMaterial3D
				nm.albedo_color = nm.albedo_color * _cor(d, a.get("cor", "primaria")) * 2.0
				mi.set_surface_override_material(s, nm)

