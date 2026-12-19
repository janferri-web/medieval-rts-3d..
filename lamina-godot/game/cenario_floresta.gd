class_name CenarioFloresta
extends RefCounted
## Monta a Floresta: chão (Terrain3D com as camadas e mapas assados do navegador), sol do fim de
## tarde com sombra, céu, neblina e luz ambiente (data/<regiao>/ambiente.json), construções e
## vegetação de cenario.json (assets/cenario/). Sem cenario.json (data/floresta-node), troncos
## provisórios nos obstáculos "tronco" (o colisor deles existe na simulação).

const TER := "res://assets/cenario/terreno/"
## camadas do Terrain3D na ordem do mapa de controle (capim, floresta, trilha, rocha, margem),
## escalas e tintas (× 1,25, que desfaz a divisão do mapa de cor) de docs/FORMATO-DADOS.md § Terreno
const CAMADAS := [
	{"nome": "capim", "arq": "capim.png", "escala": 0.24, "cor": Color(1.25, 1.25, 1.25)},
	{"nome": "floresta", "arq": "floresta.png", "escala": 0.264, "cor": Color(1.0625, 1.0, 0.9)},
	{"nome": "trilha", "arq": "trilha.png", "escala": 0.216, "cor": Color(1.25, 1.25, 1.25)},
	{"nome": "rocha", "arq": "rocha.png", "escala": 0.18, "cor": Color(1.15, 1.1875, 1.125)},
	{"nome": "margem", "arq": "trilha.png", "escala": 0.216, "cor": Color(0.5625, 0.525, 0.475)},
]

static func _textura(caminho: String, lado := 512) -> Texture2D:
	if not ResourceLoader.exists(caminho):
		return null
	var t: Texture2D = load(caminho)
	if t == null:
		return null
	var im := t.get_image()
	if im == null:
		return null
	if im.is_compressed():
		im.decompress()
	im.convert(Image.FORMAT_RGBA8)
	im.resize(lado, lado, Image.INTERPOLATE_BILINEAR)
	im.generate_mipmaps()
	return ImageTexture.create_from_image(im)

## Arquivo de mapa do Terrain3D: o da pasta da região (data/<regiao>/) se houver, senão o comum
## (assets/cenario/terreno/). A Mata Sem Volta usa o mesmo terreno da Floresta: cai no comum.
static func _mapa(pasta: String, arq: String) -> String:
	if pasta != "" and (FileAccess.file_exists(pasta.path_join(arq)) or ResourceLoader.exists(pasta.path_join(arq))):
		return pasta.path_join(arq)
	return TER + arq

static func _controle(tam: Vector2i, pasta := "") -> Image:
	var f := FileAccess.open(_mapa(pasta, "t3d_controle.u32"), FileAccess.READ)
	if f == null:
		return null
	var b := f.get_buffer(f.get_length())
	if b.size() != tam.x * tam.y * 4:
		push_warning("cenario: t3d_controle.u32 com tamanho inesperado (%d)" % b.size())
		return null
	return Image.create_from_data(tam.x, tam.y, false, Image.FORMAT_RF, b)

static func _cor(pasta := "") -> Image:
	var arq := _mapa(pasta, "t3d_cor.png")
	if not ResourceLoader.exists(arq):
		return null
	var t: Texture2D = load(arq)
	var im := t.get_image() if t != null else null
	if im == null:
		return null
	if im.is_compressed():
		im.decompress()
	im.convert(Image.FORMAT_RGBA8)
	return im

## Cria o Terrain3D (precisa estar na árvore para `importar`). Devolve o nó.
## `Q` = perfil de qualidade do celular (data/desempenho/qualidade.json; vazio no PC): sombra do chão e
## níveis de detalhe da malha.
static func terreno(pai: Node, info: Dictionary, pasta: String, Q: Dictionary = {}) -> Node3D:
	var tex := []
	for c in CAMADAS:
		var a := _textura(TER + str(c.arq))
		if a == null:
			continue
		tex.append({"nome": c.nome, "albedo": a, "escala": c.escala, "cor": c.cor})
	var ctl: Image = null
	var cor: Image = null
	if tex.size() == CAMADAS.size():
		var x0: float = info.x0
		var z0: float = info.z0
		var R := TerrenoRegiao.TAMANHO_REGIAO
		var w := ceili((x0 + int(info.nx) - 1) / R) * R - floori(x0 / R) * R
		var h := ceili((z0 + int(info.nz) - 1) / R) * R - floori(z0 / R) * R
		ctl = _controle(Vector2i(w, h), pasta)
		cor = _cor(pasta)
		if cor != null and (cor.get_width() != w or cor.get_height() != h):
			cor = null
	else:
		tex = tex.slice(0, 1)
	var t := TerrenoRegiao.criar(info, pasta, tex, ctl, cor)
	t.set("free_editor_textures", false)
	if not Q.is_empty():
		# sob as copas a sombra do próprio morro quase não aparece; ela custa ~1 passada do chão inteiro
		t.set("cast_shadows", 1 if bool(Q.get("sombraTerreno", false)) else 0)
		t.set("mesh_lods", int(Q.get("terrenoLods", 7)))
		t.set("mesh_size", int(Q.get("terrenoMalha", 48)))
	pai.add_child(t)
	TerrenoRegiao.importar(t)
	var mat = t.get("material")
	if mat != null:
		mat.set("show_checkered", false)
	return t

## Sol, céu, neblina e ambiente. Devolve o sol (para seguir o herói com a sombra).
## `Q` = perfil de qualidade do celular (vazio no PC): distância da sombra e fim da neblina.
static func luz(pai: Node, amb: Dictionary, celular := false, Q: Dictionary = {}) -> DirectionalLight3D:
	var sol := DirectionalLight3D.new()
	sol.name = "Sol"
	var S: Dictionary = amb.get("sol", {})
	var d: Array = S.get("direcao_da_luz", [-0.45, -0.5, 0.74])
	var dir := Vector3(d[0], d[1], d[2]).normalized()
	var SG: Dictionary = S.get("sombra", {}).get("godot", {})
	sol.light_color = Color(str(S.get("cor", "#ffe2b8")))
	sol.light_energy = float(S.get("energiaGodot", 0.7639))
	sol.shadow_enabled = true
	# 2 cascatas perto do herói (a sombra longe some na neblina); no celular, 1 cascata curta
	sol.directional_shadow_mode = DirectionalLight3D.SHADOW_ORTHOGONAL if celular else DirectionalLight3D.SHADOW_PARALLEL_2_SPLITS
	sol.directional_shadow_max_distance = 32.0 if celular else 45.0
	if Q.has("sombraDist"):
		sol.directional_shadow_max_distance = float(Q.sombraDist)
	sol.shadow_bias = float(SG.get("shadow_bias", 0.03))
	sol.shadow_normal_bias = float(SG.get("shadow_normal_bias", 0.3)) * 2.0
	sol.shadow_blur = 1.5
	pai.add_child(sol)
	sol.look_at_from_position(Vector3.ZERO, dir, Vector3.UP if absf(dir.y) < 0.99 else Vector3.RIGHT)
	var env := Environment.new()
	var ceu := Sky.new()
	var mat := ShaderMaterial.new()
	mat.shader = load("res://game/mundo/ceu_web.gdshader")
	var C: Dictionary = amb.get("ceu", {})
	var cs: Array = C.get("sol", [0.45, 0.5, -0.74])
	mat.set_shader_parameter("sol", Vector3(cs[0], cs[1], cs[2]).normalized())
	for par in [["baixo", "baixo_lin"], ["meio", "meio_lin"], ["topo", "topo_lin"], ["nuvem", "nuvem_lin"]]:
		var v = C.get(par[1])
		if v is Array and v.size() >= 3:
			mat.set_shader_parameter(par[0], Vector3(float(v[0]), float(v[1]), float(v[2])))
	ceu.sky_material = mat
	ceu.process_mode = Sky.PROCESS_MODE_QUALITY
	ceu.radiance_size = Sky.RADIANCE_SIZE_32
	env.background_mode = Environment.BG_SKY
	env.sky = ceu
	# hemisfério do navegador → cor ambiente única (mistura céu/chão) com a energia convertida
	var H: Dictionary = amb.get("hemisferio", {})
	var hc := Color(str(H.get("ceu", "#b8c8d8")))
	var hg := Color(str(H.get("chao", "#7a7658")))
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = hc.lerp(hg, 0.35)
	env.ambient_light_energy = float(H.get("energiaGodot", 0.382))
	env.tonemap_mode = Environment.TONE_MAPPER_ACES
	env.tonemap_exposure = float(amb.get("render", {}).get("exposicao", 1.05))
	# neblina: profundidade com curva (ajuste da exp2 do navegador, ambiente.json → neblina.godot)
	var N: Dictionary = amb.get("neblina", {})
	var NG: Dictionary = N.get("godot", {})
	env.fog_enabled = true
	env.fog_light_color = Color(str(N.get("cor", "#aab8b4")))
	env.fog_mode = Environment.FOG_MODE_DEPTH
	env.fog_density = float(NG.get("densidade", 1.0))
	env.fog_depth_begin = float(NG.get("inicio", 0.0))
	env.fog_depth_end = float(NG.get("fimCelular", 175.0)) if celular else float(NG.get("fim", 225.0))
	if Q.has("neblinaFim"):
		# nada é desenhado além da neblina (vegLonge ≤ neblinaFim): a névoa esconde o corte
		env.fog_depth_end = float(Q.neblinaFim) if str(Q.get("_nome", "")) == "alto" else minf(env.fog_depth_end, float(Q.neblinaFim))
	env.fog_depth_curve = float(NG.get("curva", 0.8))
	env.fog_sky_affect = 0.0
	var we := WorldEnvironment.new()
	we.environment = env
	pai.add_child(we)
	return sol

## Construções, água e vegetação de cenario.json (docs/FORMATO-DADOS.md § cenario.json).
## Vegetação: uma MultiMesh por (célula, nível de detalhe, superfície), com faixas de visibilidade
## (lodDist / longe). No celular: distâncias menores, só o sub-bosque marcado `baixa`, sem sombra no
## sub-bosque. Devolve {nos, instancias, luzes}.
## `limpar` = [x, z, raio]: sem sub-bosque nesse círculo (a arena de testes na Clareira).
## `Q` = perfil de qualidade do celular (vazio no PC): manda em longeCelular/lodCelular/celulaCelular.
static func cenario(pai: Node, pasta: String, celular := false, limpar: Array = [], Q: Dictionary = {}) -> Dictionary:
	var c: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(pasta.path_join("cenario.json")))
	var amb: Dictionary = {}
	if FileAccess.file_exists(pasta.path_join("ambiente.json")):
		amb = JSON.parse_string(FileAccess.get_file_as_string(pasta.path_join("ambiente.json")))
	var V: Dictionary = amb.get("vegetacao", {})
	var raiz := Node3D.new()
	raiz.name = "Cenario"
	pai.add_child(raiz)
	var k_longe := 0.75 if celular else 1.0
	var longe_cons := float(V.get("construcoesLonge", 230.0)) * k_longe
	# celular (auditoria-1 item 3: ≤ 200 draw calls): teto de distância da vegetação e das construções,
	# células maiores (menos nós) e LOD mais perto
	# o perfil só aperta: nunca desenha mais longe que o dado da região (ambiente.json do Mapa)
	var teto := minf(float(Q.get("vegLonge", 1.0e9)), float(V.get("longeCelular", 90.0))) if celular else 1.0e9
	var teto_lod := minf(float(Q.get("vegLod", 1.0e9)), float(V.get("lodCelular", 35.0))) if celular else 1.0e9
	if celular and str(Q.get("_nome", "")) == "alto":
		teto = float(Q.get("vegLonge", teto))
		teto_lod = float(Q.get("vegLod", teto_lod))
	longe_cons = minf(longe_cons, float(Q.get("construcoesLonge", V.get("construcoesLongeCelular", 120.0))) if celular else longe_cons)
	var sombra_arvores := bool(Q.get("sombraArvores", true))
	var sub_celular: Array = V.get("subBosqueCelular", [])
	var nos := 0
	# --- construções e água
	for u in c.unicas:
		var ps: PackedScene = load(c.pecas[u.peca])
		if ps == null:
			continue
		var n: Node3D = ps.instantiate()
		n.position = Vector3(u.x, u.y, u.z)
		n.rotation.y = float(u.yaw)
		var e := float(u.get("escala", 1.0))
		if e != 1.0:
			n.scale = Vector3.ONE * e
		raiz.add_child(n)
		for g in n.find_children("*", "GeometryInstance3D", true, false):
			_material_cenario(g)
			if u.peca != "agua":
				g.visibility_range_end = longe_cons
		nos += 1
	# --- vegetação
	var ninst := 0
	for pk in c.instancias:
		var g: Dictionary = c.instancias[pk]
		var especie: String = g.get("especie", "")
		var campos: Array = g.campos
		var iS := campos.find("s")
		var iSX := campos.find("sx")
		var iR0 := campos.find("r0")
		var iB := campos.find("baixa")
		var sub := iB >= 0
		var malha := _malha_de(c.pecas[pk])
		if malha == null:
			continue
		var lodm: Mesh = null
		if g.get("lod") != null:
			lodm = _malha_de(c.pecas[g.lod])
		var longe := minf(float(g.longe) * k_longe, teto)
		var lod_d := minf(float(g.lodDist) * k_longe, teto_lod) if g.get("lodDist") != null else 0.0
		# células pequenas onde há troca de malha (a troca é por célula, não por árvore)
		var cel := 32.0 if lodm != null else float(g.get("celula", 40.0))
		if celular:
			if lodm != null:
				# MAP-06: a troca de LOD é por célula; com célula de 64 m toda árvore da célula do herói
				# fica cheia (cedro: 3,2 mil tri). Grupos com LOD usam célula menor (vegCelulaLod / celulaLodCelular).
				cel = maxf(cel, float(Q.get("vegCelulaLod", V.get("celulaLodCelular", 48.0))))
			else:
				cel = maxf(cel, float(Q.get("vegCelula", V.get("celulaCelular", 48.0))))
		var porCel := {}
		for row in g.dados:
			if celular and sub and (not sub_celular.has(especie) or float(row[iB]) < 0.5):
				continue
			if sub and limpar.size() == 3 and Vector2(row[0] - limpar[0], row[2] - limpar[1]).length() < limpar[2]:
				continue
			var key := Vector2i(floori(row[0] / cel), floori(row[2] / cel))
			if not porCel.has(key):
				porCel[key] = []
			porCel[key].append(row)
		var niveis := [0, 1] if lodm != null else [0]
		for key in porCel:
			var rows: Array = porCel[key]
			for nivel in niveis:
				var mesh: Mesh = malha if nivel == 0 else lodm
				for s in mesh.get_surface_count():
					var am := ArrayMesh.new()
					am.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, mesh.surface_get_arrays(s))
					var mat: Material = mesh.surface_get_material(s)
					if mat is BaseMaterial3D and str(mat.resource_name).begins_with("veg_rock"):
						mat = mat.duplicate()
						mat.uv1_triplanar = true
						mat.uv1_world_triplanar = true
						mat.uv1_scale = Vector3.ONE * 0.42
					am.surface_set_material(0, mat)
					var mm := MultiMesh.new()
					mm.transform_format = MultiMesh.TRANSFORM_3D
					mm.use_colors = true
					mm.mesh = am
					mm.instance_count = rows.size()
					for i in rows.size():
						var r: Array = rows[i]
						var b := Basis(Vector3.UP, float(r[3]))
						if iSX >= 0:
							b = b.scaled_local(Vector3(r[iSX], r[iSX + 1], r[iSX + 2]))
						else:
							b = b.scaled_local(Vector3.ONE * float(r[iS]))
						mm.set_instance_transform(i, Transform3D(b, Vector3(r[0], r[1], r[2])))
						var k := iR0 + s * 3
						mm.set_instance_color(i, Color(r[k], r[k + 1], r[k + 2]) if iR0 >= 0 and k + 2 < r.size() and not (iB >= 0 and k + 2 >= iB) else Color.WHITE)
					var mmi := MultiMeshInstance3D.new()
					mmi.multimesh = mm
					if nivel == 0 and lodm != null:
						mmi.visibility_range_end = lod_d
					elif nivel == 1:
						mmi.visibility_range_begin = lod_d
						mmi.visibility_range_end = longe
						mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
					else:
						mmi.visibility_range_end = longe
					if sub or especie == "flowers" or (celular and nivel == 0 and lodm == null) or not sombra_arvores:
						mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
					# nome legível para o raio-x (tools/qa/medir_trechos.gd)
					mmi.name = "%s_n%d_s%d_%d_%d" % [pk, nivel, s, key.x, key.y]
					raiz.add_child(mmi)
					nos += 1
			ninst += rows.size()
	return {"nos": nos, "instancias": ninst, "luzes": c.get("luzes", []), "raiz": raiz}

static func _malha_de(caminho: String) -> Mesh:
	var ps: PackedScene = load(caminho)
	if ps == null:
		return null
	var n := ps.instantiate()
	var ms := n.find_children("*", "MeshInstance3D", true, false)
	var m: Mesh = ms[0].mesh if ms.size() > 0 else null
	n.free()
	return m

static var _mats := {}

## Materiais especiais do GLB: aditivos (halo, fogo) e substitutos da água (SHADERS-WEB.md tem os
## shaders do navegador; aqui, versões baratas).
static func _material_cenario(g: GeometryInstance3D) -> void:
	if not g is MeshInstance3D:
		return
	var mi := g as MeshInstance3D
	if mi.mesh == null:
		return
	for s in mi.mesh.get_surface_count():
		var m: Material = mi.mesh.surface_get_material(s)
		if m == null:
			continue
		var nome := str(m.resource_name)
		if not nome in ["kit_halo", "kit_fire", "agua_rio", "agua_cachoeira", "agua_espuma"]:
			continue
		if not _mats.has(nome):
			var b: StandardMaterial3D = (m as BaseMaterial3D).duplicate() if m is BaseMaterial3D else StandardMaterial3D.new()
			match nome:
				"kit_halo", "kit_fire":
					b.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
					b.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
					b.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
					b.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
					b.cull_mode = BaseMaterial3D.CULL_DISABLED
				"agua_rio":
					b = StandardMaterial3D.new()
					b.albedo_color = Color(0.16, 0.36, 0.32, 0.82)
					b.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
					b.roughness = 0.08
					b.metallic_specular = 0.9
					var nt = load("res://assets/cenario/agua/normal.png")
					if nt != null:
						b.normal_enabled = true
						b.normal_texture = nt
						b.normal_scale = 0.6
						b.uv1_scale = Vector3(0.3, 0.3, 1)
					b.cull_mode = BaseMaterial3D.CULL_DISABLED
				"agua_cachoeira", "agua_espuma":
					b = StandardMaterial3D.new()
					b.albedo_color = Color(0.92, 0.96, 0.95, 0.55 if nome == "agua_espuma" else 0.7)
					b.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
					b.roughness = 0.3
					b.cull_mode = BaseMaterial3D.CULL_DISABLED
			_mats[nome] = b
		mi.set_surface_override_material(s, _mats[nome])
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF

## Troncos provisórios (cedro: tronco + copa) nos obstáculos "tronco" num raio da luta.
static func troncos(pai: Node, T, centro: Vector2, raio: float) -> void:
	var lista := []
	for o in T.obstaculos:
		if o.kind == "tronco" and Vector2(o.x - centro.x, o.z - centro.y).length() < raio:
			lista.append(o)
	if lista.is_empty():
		return
	var casca := StandardMaterial3D.new()
	var tb := _textura("res://assets/cenario/texturas/kit_bark_cor.png", 256)
	if tb != null:
		casca.albedo_texture = tb
		casca.uv1_scale = Vector3(2, 6, 1)
	casca.albedo_color = Color(0.55, 0.42, 0.33)
	casca.roughness = 0.95
	var folha := StandardMaterial3D.new()
	folha.albedo_color = Color(0.2, 0.3, 0.17)
	folha.roughness = 0.9
	var cil := CylinderMesh.new()
	cil.top_radius = 0.7
	cil.bottom_radius = 1.0
	cil.height = 1.0
	cil.radial_segments = 8
	cil.rings = 1
	cil.material = casca
	var cone := CylinderMesh.new()
	cone.top_radius = 0.0
	cone.bottom_radius = 1.0
	cone.height = 1.0
	cone.radial_segments = 8
	cone.rings = 1
	cone.material = folha
	var mt := _mm(cil, lista.size())
	var mc := _mm(cone, lista.size() * 2)
	var rng := RandomNumberGenerator.new()
	rng.seed = 11
	for i in lista.size():
		var o = lista[i]
		var y: float = T.alturaEm(o.x, o.z)
		var alt := 16.0 + rng.randf() * 8.0
		var r: float = o.r
		mt.set_instance_transform(i, Transform3D(Basis.from_scale(Vector3(r, alt, r)), Vector3(o.x, y + alt / 2.0 - 0.3, o.z)))
		for k in 2:
			var cr := r * (5.5 - k * 1.8) * (0.9 + rng.randf() * 0.3)
			var ch := alt * (0.55 - k * 0.15)
			mc.set_instance_transform(i * 2 + k, Transform3D(Basis.from_scale(Vector3(cr, ch, cr)), Vector3(o.x, y + alt * (0.52 + k * 0.28) + ch / 2.0, o.z)))
	for mm in [mt, mc]:
		var mi := MultiMeshInstance3D.new()
		mi.multimesh = mm
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		pai.add_child(mi)

static func _mm(mesh: Mesh, n: int) -> MultiMesh:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.mesh = mesh
	mm.instance_count = n
	return mm
