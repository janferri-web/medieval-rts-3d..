class_name Armory
extends RefCounted
## Modelos das armas de mao, feitos em codigo. Todos na mesma convencao: ponta
## para +Y, fio para -X, a mao direita na origem.

const OAK := Color(0.33, 0.19, 0.085)
const STEEL := Color(0.72, 0.74, 0.78)
const DARK := Color(0.11, 0.11, 0.13)
const GOLD := Color(0.62, 0.42, 0.14)
const BLACK := Color(0.03, 0.025, 0.028)

static var _made := {}
static var _snake: ArrayMesh


static func model(id: String) -> Node3D:
	if id == Arms.LION_AXE:
		return Arms.axe()
	if id == Arms.KATANA:
		return load(Samurai.KATANA).instantiate()
	if id == Arms.SERPENT:
		# da convencao da katana (ponta em -X, fio em -Y) para a daqui
		var k: Node3D = load(Samurai.KATANA).instantiate()
		serpent(k)
		var b := Basis(Vector3.BACK, -PI / 2).scaled(Vector3.ONE * 1.08)
		k.transform = Transform3D(b, b * -Samurai.GRIP_POINT)
		var hold := Node3D.new()
		hold.add_child(k)
		return hold
	if id == Arms.LANCE:
		return MountedArms.lance()
	if Arms.is_bow(id):
		return bow(id)
	if not _made.has(id):
		var mi := SmithyProps.single(_piece(id))
		_made[id] = mi.mesh
		mi.free()
	var root := Node3D.new()
	var m := MeshInstance3D.new()
	m.mesh = _made[id]
	m.layers = 3
	root.add_child(m)
	return root


## Veste uma katana com as cores do capitao: tempera e cabo em jade.
static func serpent(k: Node3D) -> void:
	for mi: MeshInstance3D in k.find_children("*", "MeshInstance3D", true, false):
		if _snake == null:
			_snake = mi.mesh.duplicate()
			for i in _snake.get_surface_count():
				var m := (_snake.surface_get_material(i) as StandardMaterial3D).duplicate() as StandardMaterial3D
				m.albedo_texture = load("res://assets/missoes/katana_serpente_cor.jpg")
				if m.emission_texture:
					m.emission_texture = load("res://assets/missoes/katana_serpente_brilho.jpg")
				_snake.surface_set_material(i, m)
		mi.mesh = _snake


static func bow(id: String) -> MountedArms.Bow:
	var b := MountedArms.Bow.new()
	if id == Arms.BOW:  # o primeiro arco: bambu simples, menor
		b.lacquer = Color(0.36, 0.25, 0.12)
		b.band = Color(0.17, 0.1, 0.05)
		b.size = 0.86
	elif id == "arco_coruja":  # madeira escura, penas rajadas perto da mao
		b.lacquer = Color(0.075, 0.05, 0.035)
		b.band = Color(0.33, 0.27, 0.19)
		b.size = 0.95
		b.add_child(_owl_feathers())
	return b


static func _piece(id: String) -> SmithyProps.Piece:
	match id:
		"bokken":
			return _bokken()
		"katana_treino":  # aco sem fio, cabo cru: a mesma para todos
			return _blade(0.62, 0.0155, 0.03, 0.25, Color(0.33, 0.27, 0.18), STEEL.darkened(0.25), DARK.lightened(0.12))
		"voz_do_sino":
			return _bell_blade()
		"contratempo":
			return _blade(0.715, 0.0162, 0.036, 0.25, Color(0.24, 0.025, 0.055), Color(0.68, 0.69, 0.73), Color(0.085, 0.085, 0.095))
		"faca_pesca":
			return _blade(0.2, 0.012, 0.012, 0.115, Color(0.1, 0.16, 0.34), STEEL.darkened(0.12), DARK.lightened(0.08))
		"lamina_copista":
			return _blade(0.36, 0.0135, 0.012, 0.14, Color(0.09, 0.085, 0.09), Color(0.5, 0.5, 0.53), Color(0.4, 0.05, 0.05))
		"bastao_curto":
			return _short_staff()
		"porrete":
			return _club()
		"espada_curta":
			return _blade(0.42, 0.0145, 0.02, 0.17, Color(0.05, 0.08, 0.1), STEEL, GOLD.darkened(0.3))
		"adaga":
			return _blade(0.25, 0.014, 0.006, 0.12, Color(0.25, 0.17, 0.09), STEEL.darkened(0.1), DARK.lightened(0.1))
		"nodachi":
			return _blade(0.98, 0.019, 0.075, 0.36, Color(0.05, 0.09, 0.15), STEEL.lightened(0.08), DARK.lightened(0.2))
		"crepusculo":
			return _blade(0.72, 0.0165, 0.05, 0.25, Color(0.2, 0.02, 0.05), Color(0.2, 0.19, 0.25), GOLD, true)
		"ninjato":
			return _ninjato()
		"kama":
			return _kama()
		"sai":
			return _sai()
		"tanto_lua":  # aco negro, fio de lua
			return _blade(0.23, 0.0145, 0.014, 0.125, Color(0.03, 0.035, 0.06), Color(0.13, 0.135, 0.17), Color(0.36, 0.38, 0.44))
		"montante":
			return _long_sword()
		"sabre":
			return _sabre()
		"naginata":
			return _naginata()
		"machado_guerra":
			return _war_axe()
		"maca_guerra":
			return _mace()
		"tetsubo":
			return _tetsubo()
		"leme_mudo":
			return _rudder()
	push_error("arma sem modelo: " + id)
	return SmithyProps.Piece.new()


## Tira de lamina curva: do guarda-mao (y0) ate a ponta.
static func _curved(p: SmithyProps.Piece, y0: float, size: float, wide: float, curve: float, steel: Color) -> void:
	var pts: Array = []
	var rad: Array = []
	var back: Array = []
	var br: Array = []
	const N := 9
	for i in N + 1:
		var s := float(i) / N
		var x := curve * s * s
		var w := wide * (1.0 - 0.28 * s) if s < 0.93 else wide * 0.3
		pts.append(Vector3(x - (wide * 0.35 if i == N else 0.0) * 0.0, y0 + size * s, 0))
		rad.append(Vector2(w, 0.0046 * (1.0 - 0.35 * s)) if i < N else Vector2(0.0005, 0.0005))
		if i < N:
			back.append(Vector3(x + w * 0.62, y0 + size * s, 0))
			br.append(Vector2(w * 0.42, 0.0052 * (1.0 - 0.35 * s)))
	p.tubes.tube("aco", pts, rad, [steel], 4, true)
	p.tubes.tube("aco", back, br, [steel.darkened(0.45)], 4, true)  # dorso mais escuro que o fio


## Cabo trancado: pano por cima, losangos claros por baixo.
static func _hilt(p: SmithyProps.Piece, top: float, bottom: float, wrap: Color, metal: Color) -> void:
	p.tubes.tube("couro", [Vector3(0, bottom, 0), Vector3(0, (top + bottom) / 2.0, 0), Vector3(0, top, 0)], [Vector2(0.0165, 0.0125), Vector2(0.0145, 0.011), Vector2(0.0165, 0.0125)], [Color(0.55, 0.5, 0.4)], 10)
	var n := maxi(int((top - bottom) / 0.026), 3)
	var h := (top - bottom) / n
	for i in n:
		var y := bottom + h * i
		for s: float in [-1.0, 1.0]:
			p.rod("couro", Vector3(-0.0168 * s, y + h * 0.1, 0.0075), Vector3(0.0168 * s, y + h * 0.9, 0.0075), 0.0062, 0.0062, wrap, 5)
			p.rod("couro", Vector3(-0.0168 * s, y + h * 0.1, -0.0075), Vector3(0.0168 * s, y + h * 0.9, -0.0075), 0.0062, 0.0062, wrap, 5)
	p.lathe("ferro", [Vector2(0.0, bottom - 0.02), Vector2(0.017, bottom - 0.016), Vector2(0.0195, bottom), Vector2(0.018, bottom + 0.012), Vector2(0.0, bottom + 0.013)], metal, 10, 0.78)


static func _blade(size: float, wide: float, curve: float, grip: float, wrap: Color, steel: Color, metal: Color, fancy := false) -> SmithyProps.Piece:
	var p := SmithyProps.Piece.new()
	var top := grip * 0.36  # a mao fica perto do guarda-mao
	_hilt(p, top, top - grip, wrap, metal)
	var r := 0.036 if size > 0.4 else 0.024
	p.lathe("ferro", [Vector2(0.0, top + 0.001), Vector2(r, top + 0.0015), Vector2(r + 0.002, top + 0.004), Vector2(r, top + 0.0068), Vector2(0.0, top + 0.007)], metal, 16 if not fancy else 8)
	p.tubes.tube("aco", [Vector3(0, top + 0.006, 0), Vector3(0, top + 0.007, 0), Vector3(0, top + 0.03, 0), Vector3(0, top + 0.031, 0)], [0.0, Vector2(wide + 0.002, 0.0062), Vector2(wide + 0.001, 0.0056), 0.0], [GOLD], 8)
	_curved(p, top + 0.012, size, wide, curve, steel)
	if fancy:  # fita vermelha solta no fim do cabo
		for i in 3:
			p.tubes.tube("couro", [Vector3(0.012, top - grip - 0.008, 0), Vector3(0.02 + i * 0.008, top - grip - 0.07, 0.006 * i), Vector3(0.012 + i * 0.014, top - grip - 0.16 - i * 0.02, 0)], [Vector2(0.004, 0.002), Vector2(0.0055, 0.002), Vector2(0.002, 0.001)], [Color(0.45, 0.03, 0.05)], 4)
	return p


## Voz do Sino: aco escovado, cabo indigo e a guarda como a boca de um sino.
static func _bell_blade() -> SmithyProps.Piece:
	var bronze := Color(0.5, 0.33, 0.13)
	var p := SmithyProps.Piece.new()
	_hilt(p, 0.09, -0.16, Color(0.055, 0.08, 0.26), bronze)
	# boca virada para a mao: por isso protege tanto e volta depressa
	p.lathe("ferro", [Vector2(0.043, 0.079), Vector2(0.0445, 0.082), Vector2(0.039, 0.09), Vector2(0.034, 0.099), Vector2(0.026, 0.105), Vector2(0.012, 0.108), Vector2(0.0, 0.1085)], bronze, 20)
	p.lathe("ferro", [Vector2(0.0, 0.1), Vector2(0.03, 0.097), Vector2(0.037, 0.088), Vector2(0.0425, 0.0795)], bronze.darkened(0.35), 20)
	p.rod("ferro", Vector3(0, 0.0785, 0), Vector3(0, 0.0815, 0), 0.0462, 0.0462, bronze.lightened(0.18), 20)
	p.tubes.tube("aco", [Vector3(0, 0.107, 0), Vector3(0, 0.108, 0), Vector3(0, 0.128, 0), Vector3(0, 0.129, 0)], [0.0, Vector2(0.018, 0.0062), Vector2(0.017, 0.0056), 0.0], [bronze.lightened(0.2)], 8)
	_curved(p, 0.11, 0.62, 0.0158, 0.036, Color(0.6, 0.62, 0.65))
	return p


## Bastao de Lena: a mao no meio, ponteiras de couro vermelho.
static func _short_staff() -> SmithyProps.Piece:
	var p := SmithyProps.Piece.new()
	p.rod("couro", Vector3(0, -0.42, 0), Vector3(0, 0.62, 0), 0.0165, 0.0145, Color(0.36, 0.23, 0.12), 10)
	for y: float in [-0.42, 0.55]:
		p.rod("couro", Vector3(0, y, 0), Vector3(0, y + 0.07, 0), 0.0195, 0.0195, Color(0.42, 0.05, 0.045), 10)
	for i in 5:
		p.rod("couro", Vector3(0, -0.06 + i * 0.028, 0), Vector3(0, -0.044 + i * 0.028, 0), 0.0185, 0.0185, Color(0.08, 0.05, 0.035), 10)
	return p


## Porrete de Bras: curto, grosso na ponta, com dois aros de ferro.
static func _club() -> SmithyProps.Piece:
	var p := SmithyProps.Piece.new()
	p.lathe("couro", [Vector2(0.0, -0.11), Vector2(0.021, -0.105), Vector2(0.018, -0.02), Vector2(0.021, 0.14), Vector2(0.034, 0.34), Vector2(0.038, 0.44), Vector2(0.028, 0.475), Vector2(0.0, 0.48)], Color(0.2, 0.115, 0.06), 12)
	for y: float in [0.3, 0.41]:
		p.rod("ferro", Vector3(0, y, 0), Vector3(0, y + 0.026, 0), 0.0375 if y < 0.35 else 0.0415, 0.0385 if y < 0.35 else 0.042, DARK, 12)
	return p


## Broquel: escudo pequeno, redondo, virado para +Z; a pega na origem.
static func buckler() -> MeshInstance3D:
	var p := SmithyProps.Piece.new()
	p.lathe("ferro", [Vector2(0.0, 0.0), Vector2(0.165, 0.001), Vector2(0.168, 0.008), Vector2(0.15, 0.018), Vector2(0.065, 0.028), Vector2(0.058, 0.04), Vector2(0.036, 0.066), Vector2(0.0, 0.075)], Color(0.3, 0.31, 0.33), 22)
	for i in 8:
		var a := TAU * i / 8.0
		p.rod("ferro", Vector3(cos(a) * 0.15, 0.012, sin(a) * 0.15), Vector3(cos(a) * 0.15, 0.03, sin(a) * 0.15), 0.008, 0.005, Color(0.5, 0.33, 0.13), 6)
	return SmithyProps.single(p)


static func _owl_feathers() -> MeshInstance3D:
	var p := SmithyProps.Piece.new()
	for i in 5:
		var y := 0.1 + (i % 3) * 0.02
		var s := -1.0 if i % 2 else 1.0
		var a := Vector3(0.012 * s, y, 0.004)
		var way := Vector3(0.35 * s, -1.0, 0.18 * (i - 2)).normalized()
		for k in 5:  # barras claras e escuras
			var b := a + way * (0.02 + 0.021 * k)
			p.tubes.tube("couro", [b, b + way * 0.0215], [Vector2(0.0085 - 0.001 * k, 0.0016), Vector2(0.008 - 0.0013 * k, 0.0014)], [Color(0.42, 0.35, 0.25) if k % 2 else Color(0.11, 0.075, 0.05)], 6)
	p.rod("couro", Vector3(0, 0.095, 0), Vector3(0, 0.125, 0), 0.0195, 0.0195, Color(0.12, 0.08, 0.05), 10)
	return SmithyProps.single(p)


## Bainha preta da Voz do Sino, com a boca de bronze (boca na origem, para -X).
static func bell_sheath(id := "voz_do_sino") -> MeshInstance3D:
	var ren := id == "contratempo"
	var trim := Color(0.13, 0.13, 0.14) if ren else Color(0.5, 0.33, 0.13)
	var p := SmithyProps.Piece.new()
	var pts: Array = []
	var rad: Array = []
	for i in 9:
		var s := i / 8.0
		pts.append(Vector3(0.036 * s * s, 0.64 * s, 0))
		rad.append(Vector2(lerpf(0.0215, 0.017, s), lerpf(0.0125, 0.0095, s)))
	p.tubes.tube("tinta", pts, rad, [Color(0.05, 0.05, 0.055) if ren else Color(0.018, 0.017, 0.02)], 10)
	p.rod("ferro", Vector3(0, -0.004, 0), Vector3(0, 0.03, 0), 0.0232, 0.0228, trim, 10)
	p.rod("ferro", Vector3(0.035, 0.62, 0), Vector3(0.037, 0.652, 0), 0.0185, 0.014, trim, 10)
	p.rod("couro", Vector3(0.002, 0.1, 0), Vector3(0.002, 0.13, 0), 0.0245, 0.0245, Color(0.24, 0.025, 0.055) if ren else Color(0.055, 0.08, 0.26), 8)
	return SmithyProps.single(p)


## Uma peca so de carvalho, gasta na ponta de tanto treino.
static func _bokken() -> SmithyProps.Piece:
	var p := SmithyProps.Piece.new()
	var pts: Array = [Vector3(0, -0.165, 0)]
	var rad: Array = [Vector2(0.004, 0.004)]
	for i in 12:
		var s := i / 11.0
		pts.append(Vector3(0.045 * s * s, -0.16 + 0.86 * s, 0))
		rad.append(Vector2(lerpf(0.0165, 0.0135, s), lerpf(0.013, 0.0095, s)))
	pts.append(Vector3(0.036, 0.725, 0))
	rad.append(Vector2(0.002, 0.002))
	p.tubes.tube("madeira", pts, rad, [OAK], 8)
	p.tubes.tube("madeira", [Vector3(0.0, 0.082, 0), Vector3(0.0, 0.083, 0), Vector3(0.001, 0.098, 0), Vector3(0.001, 0.099, 0)], [0.0, Vector2(0.026, 0.022), Vector2(0.026, 0.022), 0.0], [OAK.darkened(0.35)], 12)
	for i in 4:  # pano velho na pegada
		p.rod("couro", Vector3(0, -0.06 + i * 0.032, 0), Vector3(0, -0.032 + i * 0.032, 0), 0.0182, 0.0176, Color(0.42, 0.37, 0.28).darkened(0.12 * (i % 2)), 8)
	return p


static func _shift(p: SmithyProps.Piece, y: float, turn := false) -> SmithyProps.Piece:
	var xf := Transform3D(Basis(Vector3.UP, PI) if turn else Basis.IDENTITY, Vector3(0, y, 0))
	var out := SmithyProps.Piece.new()
	for kind: String in p.st.keys():
		var st := SurfaceTool.new()
		st.begin(Mesh.PRIMITIVE_TRIANGLES)
		st.append_from(p.mesh(kind), 0, xf)
		out.tubes.parts[kind] = st
	return out


## Lamina reta e guarda quadrada; cabo longo de pano preto, cordao vermelho.
static func _ninjato() -> SmithyProps.Piece:
	var p := SmithyProps.Piece.new()
	var iron := DARK.lightened(0.05)
	_hilt(p, 0.08, -0.16, Color(0.035, 0.035, 0.045), iron)
	p.plate("ferro", [Vector2(-0.036, -0.036), Vector2(0.036, -0.036), Vector2(0.036, 0.036), Vector2(-0.036, 0.036)], 0.007, iron.lightened(0.08), 0.35, 0.004, Transform3D(Basis(Vector3.RIGHT, PI / 2), Vector3(0, 0.084, 0)))
	p.tubes.tube("aco", [Vector3(0, 0.088, 0), Vector3(0, 0.089, 0), Vector3(0, 0.112, 0), Vector3(0, 0.113, 0)], [0.0, Vector2(0.0175, 0.0062), Vector2(0.0168, 0.0056), 0.0], [Color(0.45, 0.46, 0.5)], 8)
	_curved(p, 0.094, 0.5, 0.0155, 0.0, Color(0.52, 0.54, 0.6))
	for i in 2:
		p.tubes.tube("couro", [Vector3(0.0, -0.17, 0), Vector3(0.016 + i * 0.01, -0.21, 0.006), Vector3(0.008 + i * 0.016, -0.27 - i * 0.02, 0)], [0.003, 0.0032, 0.0022], [Color(0.42, 0.03, 0.04)], 5)
	return p


## Foice de mao: cabo de carvalho escuro e a lamina saindo de lado, para -X.
static func _kama() -> SmithyProps.Piece:
	var p := SmithyProps.Piece.new()
	p.tubes.tube("madeira", [Vector3(0, -0.13, 0), Vector3(0, -0.12, 0), Vector3(0, 0.1, 0), Vector3(0, 0.36, 0), Vector3(0, 0.37, 0)], [0.004, Vector2(0.0165, 0.013), Vector2(0.015, 0.012), Vector2(0.0165, 0.0135), 0.004], [Color(0.13, 0.065, 0.035)], 8)
	for i in 6:
		p.rod("couro", Vector3(0, -0.075 + i * 0.026, 0), Vector3(0, -0.053 + i * 0.026, 0), 0.0178, 0.0178, Color(0.3, 0.03, 0.035) if i % 2 else Color(0.05, 0.045, 0.05), 8)
	for y: float in [0.29, 0.335]:
		p.rod("ferro", Vector3(0, y, 0), Vector3(0, y + 0.014, 0), 0.0195, 0.0195, DARK.lightened(0.15), 10)
	var edge: Array = []
	var spine: Array = []
	for i in 10:  # meia lua: dorso por cima, fio por baixo
		var s := i / 9.0
		spine.append(Vector2(0.012 - 0.225 * s, 0.35 - 0.012 * sin(s * PI * 0.5) - 0.085 * s * s))
		edge.append(Vector2(0.012 - 0.225 * s, 0.305 + 0.03 * sin(s * PI) * 0.4 - 0.052 * s * s))
	edge.reverse()
	p.plate("aco", spine + edge.slice(1), 0.007, STEEL.darkened(0.2), 0.8, 0.009)
	return p


## Sai: haste no meio e as duas presas curvas; ferro sem corte.
static func _sai() -> SmithyProps.Piece:
	var p := SmithyProps.Piece.new()
	var iron := Color(0.4, 0.41, 0.45)
	p.lathe("ferro", [Vector2(0.0, -0.105), Vector2(0.012, -0.1), Vector2(0.015, -0.088), Vector2(0.008, -0.078), Vector2(0.0, -0.077)], iron, 10)
	p.rod("ferro", Vector3(0, -0.08, 0), Vector3(0, 0.055, 0), 0.0085, 0.0095, iron.darkened(0.3), 8)
	for i in 6:
		p.rod("couro", Vector3(0, -0.07 + i * 0.019, 0), Vector3(0, -0.053 + i * 0.019, 0), 0.0128, 0.0128, Color(0.05, 0.075, 0.16).lightened(0.05 * (i % 2)), 8)
	p.tubes.tube("ferro", [Vector3(0, 0.045, 0), Vector3(0, 0.06, 0), Vector3(0, 0.2, 0), Vector3(0, 0.38, 0), Vector3(0, 0.405, 0)], [0.009, 0.0125, 0.0092, 0.0058, 0.0008], [iron], 8, true)
	for s: float in [-1.0, 1.0]:
		p.tubes.tube("ferro", [Vector3(0, 0.055, 0), Vector3(0.03 * s, 0.058, 0), Vector3(0.055 * s, 0.082, 0), Vector3(0.056 * s, 0.125, 0), Vector3(0.066 * s, 0.165, 0)], [0.0085, 0.008, 0.0068, 0.0052, 0.001], [iron], 8)
	return p


static func _long_sword() -> SmithyProps.Piece:
	return _shift(SmithyProps.sword(0.86, 0.026, 0.125, 0.21, STEEL, Color(0.12, 0.06, 0.035)), 0.075)


## Lamina larga e curva, com guarda de latao fechando a mao.
static func _sabre() -> SmithyProps.Piece:
	var p := SmithyProps.Piece.new()
	_hilt(p, 0.055, -0.075, Color(0.1, 0.05, 0.03), GOLD)
	p.tubes.tube("ferro", [Vector3(0.05, 0.062, 0), Vector3(0.0, 0.06, 0), Vector3(-0.055, 0.052, 0), Vector3(-0.062, -0.01, 0), Vector3(-0.045, -0.07, 0), Vector3(-0.004, -0.085, 0)], [Vector2(0.008, 0.012), Vector2(0.006, 0.022), Vector2(0.006, 0.02), Vector2(0.0045, 0.012), Vector2(0.0045, 0.009), Vector2(0.005, 0.007)], [GOLD], 6)
	_curved(p, 0.062, 0.7, 0.024, 0.13, STEEL.darkened(0.08))
	return p


static func _naginata() -> SmithyProps.Piece:
	var p := SmithyProps.Piece.new()
	p.tubes.tube("madeira", [Vector3(0, -0.72, 0), Vector3(0, -0.1, 0), Vector3(0, 0.84, 0)], [Vector2(0.0155, 0.013), Vector2(0.0165, 0.0135), Vector2(0.0165, 0.0135)], [Color(0.12, 0.03, 0.022)], 8)
	p.lathe("ferro", [Vector2(0.0, -0.77), Vector2(0.014, -0.75), Vector2(0.018, -0.72), Vector2(0.0175, -0.69), Vector2(0.0, -0.689)], DARK.lightened(0.25), 10)
	for y: float in [0.6, 0.66, 0.72, 0.78]:
		p.rod("ferro", Vector3(0, y, 0), Vector3(0, y + 0.012, 0), 0.0195, 0.0195, GOLD, 10)
	for i in 5:
		p.rod("couro", Vector3(0, -0.1 + i * 0.045, 0), Vector3(0, -0.06 + i * 0.045, 0), 0.0185, 0.0185, BLACK.lightened(0.05), 8)
	p.lathe("ferro", [Vector2(0.0, 0.84), Vector2(0.034, 0.842), Vector2(0.034, 0.85), Vector2(0.0, 0.852)], GOLD, 12, 0.7)
	_curved(p, 0.85, 0.46, 0.0215, 0.11, STEEL)
	return p


static func _war_axe() -> SmithyProps.Piece:
	return _shift(SmithyProps.axe(0.72, 0.18), 0.0, true)


static func _mace() -> SmithyProps.Piece:
	return _shift(SmithyProps.mace(), 0.02)


## Clava oitavada de ferro, com cravos.
static func _tetsubo() -> SmithyProps.Piece:
	var p := SmithyProps.Piece.new()
	p.tubes.tube("ferro", [Vector3(0, 0.13, 0), Vector3(0, 0.131, 0), Vector3(0, 0.6, 0), Vector3(0, 0.93, 0), Vector3(0, 0.955, 0), Vector3(0, 0.956, 0)], [0.0, 0.021, 0.034, 0.043, 0.036, 0.0], [DARK.lightened(0.12)], 8, true)
	p.tube("couro", [Vector3(0, -0.2, 0), Vector3(0, 0.0, 0), Vector3(0, 0.13, 0)], [0.0165, 0.0165, 0.019], BLACK.lightened(0.05), 8)
	for i in 9:
		p.rod("couro", Vector3(0, -0.19 + i * 0.035, 0), Vector3(0, -0.165 + i * 0.035, 0), 0.0185, 0.0185, Color(0.18, 0.06, 0.04), 8)
	p.lathe("ferro", [Vector2(0.0, -0.245), Vector2(0.022, -0.235), Vector2(0.026, -0.215), Vector2(0.018, -0.2), Vector2(0.0, -0.199)], DARK.lightened(0.2), 10)
	for j in 6:
		var y := 0.42 + j * 0.092
		var r := lerpf(0.029, 0.042, clampf((y - 0.4) / 0.53, 0.0, 1.0))
		for i in 8:
			var a := TAU * (i + 0.5 * (j % 2)) / 8.0
			var out := Vector3(cos(a), 0, sin(a))
			p.rod("aco", out * (r - 0.004) + Vector3(0, y, 0), out * (r + 0.017) + Vector3(0, y, 0), 0.0085, 0.001, STEEL.darkened(0.35), 5)
	return p


## Leme-Mudo: o leme de uma balsa que virou arma. Tabuas escuras presas por cintas
## de bronze esverdeado, fio de aco na frente e, no dorso, os olhais em que ele
## girava preso ao casco. Alarga para a ponta, como todo leme.
static func _rudder() -> SmithyProps.Piece:
	var p := SmithyProps.Piece.new()
	var plank := Color(0.105, 0.06, 0.034)
	var bronze := Color(0.1, 0.185, 0.145)
	var worn := Color(0.46, 0.32, 0.13)
	var rope := Color(0.47, 0.37, 0.215)
	# haste: a madeira do cabo entra na lamina ate o meio
	p.tubes.tube("madeira", [Vector3(0, -0.4, 0), Vector3(0, -0.39, 0), Vector3(0, 0.0, 0), Vector3(0.012, 0.3, 0), Vector3(0.018, 0.74, 0), Vector3(0.018, 0.78, 0)],
		[0.004, Vector2(0.021, 0.019), Vector2(0.0185, 0.017), Vector2(0.026, 0.0235), Vector2(0.021, 0.0225), Vector2(0.004, 0.012)], [plank.lightened(0.06)], 10)
	for i in 15:  # corda enrolada, um pouco torta
		var y := -0.3 + i * 0.0265
		p.rod("couro", Vector3(-0.002, y, 0), Vector3(0.002, y + 0.023, 0), 0.0232, 0.0232, rope.darkened(0.1 * (i % 2)), 9)
	# pomo: argola de amarrar barco
	var ring: Array = []
	for i in 14:
		var a := TAU * i / 12.0
		ring.append(Vector3(cos(a) * 0.036, -0.445 + sin(a) * 0.036, 0))
	var thin: Array = []
	thin.resize(14)
	thin.fill(0.0085)
	p.tubes.tube("ferro", ring, thin, [bronze.lightened(0.05)], 7)
	p.rod("ferro", Vector3(0, -0.412, 0), Vector3(0, -0.365, 0), 0.0245, 0.0235, bronze, 10)
	# ponta de corda solta
	p.tubes.tube("couro", [Vector3(0.0, -0.478, 0), Vector3(0.018, -0.54, 0.01), Vector3(0.006, -0.62, 0.016), Vector3(0.024, -0.69, 0.01)], [0.0075, 0.0072, 0.0076, 0.012], [rope.darkened(0.16)], 6)
	# o corpo: tres tabuas de comprimentos diferentes, com vao entre elas
	var front := func(y: float) -> float:  # contorno da frente (x negativo), do cabo a ponta
		var s := clampf((y - 0.3) / 0.92, 0.0, 1.0)
		return -lerpf(0.012, 0.29, smoothstep(-0.12, 0.84, s)) + 0.1 * smoothstep(0.84, 1.0, s)
	const N := 14
	var back: Array = [Vector2(0.056, 0.31), Vector2(0.056, 1.22)]  # miolo preto, que aparece nos vaos
	for i in range(N, -1, -1):
		var y := lerpf(0.31, 1.22, float(i) / N)
		back.append(Vector2(front.call(y) + 0.02, y))
	p.plate("couro", back, 0.019, BLACK)
	for t in 3:
		var a0 := t / 3.0 + (0.008 if t > 0 else 0.0)
		var a1 := (t + 1) / 3.0 - (0.008 if t < 2 else 0.0)
		var top: float = [1.235, 1.262, 1.226][t]
		var low: float = [0.285, 0.3, 0.33][t]
		var poly: Array = []
		for i in N + 1:
			var y := lerpf(low, top, float(i) / N)
			poly.append(Vector2(lerpf(0.062, front.call(y) + 0.012, a0), y))
		for i in range(N, -1, -1):
			var y := lerpf(low, top, float(i) / N)
			poly.append(Vector2(lerpf(0.062, front.call(y) + 0.012, a1), y))
		p.plate("madeira", poly, 0.027, [plank, plank.lightened(0.04), plank.darkened(0.2)][t])
	# fio: tira de aco que segue a frente e dobra na ponta
	for i in 17:
		var y0 := 0.36 + 0.9 * i / 17.0
		var y1 := 0.36 + 0.9 * (i + 1) / 17.0
		var x0: float = front.call(y0)
		var x1: float = front.call(y1)
		p.plate("aco", [Vector2(x0 + 0.03, y0), Vector2(x1 + 0.03, y1), Vector2(x1 - 0.026, y1), Vector2(x0 - 0.026, y0)], 0.031, Color(0.17, 0.185, 0.195), 0.0)
		for sg: float in [-1.0, 1.0]:  # o gume, afinando
			var h := Vector3(0, 0, 0.0155 * sg)
			var g0 := 0.03 * clampf(i / 3.0, 0.0, 1.0)  # comeca sem gume e vai afiando
			var g1 := 0.03 * clampf((i + 1) / 3.0, 0.0, 1.0)
			var a := Vector3(x0 - 0.026, y0, 0) + h
			var b := Vector3(x1 - 0.026, y1, 0) + h
			var c := Vector3(x1 - 0.026 - g1, y1, 0)
			var d := Vector3(x0 - 0.026 - g0, y0, 0)
			var out := Vector3(-0.4, 0, sg)
			p._face(p.tubes._st("aco"), a, b, c, out, Color(0.44, 0.47, 0.49))
			p._face(p.tubes._st("aco"), a, c, d, out, Color(0.44, 0.47, 0.49))
	# ponta: calco de aco em bico, por onde ele arrasta no chao
	p.plate("aco", [Vector2(0.066, 1.2), Vector2(0.066, 1.268), Vector2(-0.03, 1.318), Vector2(-0.17, 1.312), Vector2(-0.245, 1.268), Vector2(-0.21, 1.215)], 0.033, Color(0.2, 0.215, 0.225), 0.85, 0.022)
	# cintas de bronze com rebites, e os olhais do dorso
	for y: float in [0.45, 0.76, 1.07]:
		var x: float = front.call(y) + 0.022
		p.plate("ferro", [Vector2(x, y - 0.026), Vector2(0.074, y - 0.022), Vector2(0.074, y + 0.022), Vector2(x, y + 0.026)], 0.041, bronze, 0.4, 0.007)
		for j in 3:
			var q := Vector3(lerpf(x + 0.022, 0.05, j / 2.0), y, 0)
			for sg: float in [-1.0, 1.0]:
				p.rod("ferro", q + Vector3(0, 0, 0.019 * sg), q + Vector3(0, 0, 0.0275 * sg), 0.0085, 0.0045, worn, 7)
	for y: float in [0.45, 1.07]:
		var eye: Array = []
		for i in 12:
			var a := TAU * i / 10.0
			eye.append(Vector3(0.094 + cos(a) * 0.022, y, sin(a) * 0.022))
		var wide: Array = []
		wide.resize(12)
		wide.fill(Vector2(0.0085, 0.0165))
		p.tubes.tube("ferro", eye, wide, [bronze.lightened(0.08)], 7)
	# boca do cabo: colar de bronze e tres voltas de corda molhada
	p.lathe("ferro", [Vector2(0.0, 0.252), Vector2(0.03, 0.254), Vector2(0.036, 0.27), Vector2(0.034, 0.31), Vector2(0.0, 0.312)], bronze, 12)
	for i in 3:
		p.rod("couro", Vector3(-0.006, 0.322 + i * 0.019, 0), Vector3(0.012, 0.328 + i * 0.019, 0), 0.0385, 0.0385, rope.darkened(0.3 + 0.06 * i), 10)
	return p


## Encomenda especial: guarda de espada (tsuba) com a fonte da praca vazada e
## borda de ouro velho.
static func vila_guard() -> Node3D:
	var p := SmithyProps.Piece.new()
	var iron := Color(0.2, 0.19, 0.2)
	var outer: Array = []
	for i in 40:  # contorno de quatro lobulos
		var a := TAU * i / 40.0
		var r := 0.040 + 0.0035 * cos(a * 4.0)
		outer.append(Vector3(cos(a) * r, 0, sin(a) * r))
	outer.append(outer[0])
	outer.append(outer[1])
	var thin: Array = []
	for i in outer.size():
		thin.append(0.0028)
	p.tubes.tube("ferro", outer, thin, [GOLD.lightened(0.1)], 8)
	for i in 8:  # raios: a agua da fonte caindo
		var a := TAU * (i + 0.5) / 8.0
		var d := Vector3(cos(a), 0, sin(a))
		var s := Vector3(-d.z, 0, d.x)
		p.tubes.tube("ferro", [d * 0.012, d * 0.023 + s * 0.004, d * 0.032 + s * 0.001, d * 0.040], [0.0042, 0.0034, 0.0036, 0.0046], [iron], 7)
	p.lathe("ferro", [Vector2(0.0, -0.0032), Vector2(0.015, -0.003), Vector2(0.0165, 0.0), Vector2(0.015, 0.003), Vector2(0.0, 0.0032)], iron.lightened(0.12), 20)
	p.lathe("ferro", [Vector2(0.0, 0.0033), Vector2(0.0065, 0.0034), Vector2(0.006, 0.0052), Vector2(0.0, 0.0054)], GOLD.lightened(0.15), 14)
	var root := Node3D.new()
	root.add_child(SmithyProps.single(p))
	return root
