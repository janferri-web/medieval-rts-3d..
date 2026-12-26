class_name TourneyPrizes
extends RefCounted
## Modelos das faixas e da mascara, presos ao corpo do samurai.

const WINE := Color(0.27, 0.035, 0.065)
const GOLD := Color(0.78, 0.55, 0.2)
const DARK_STEEL := Color(0.16, 0.16, 0.175)
const LACQUER := Color(0.06, 0.012, 0.012)
const CORD := Color(0.5, 0.04, 0.05)

## Medidas do antebraco (espaco do osso) : [comeco, fim, raio, raio no punho].
const ARM := [0.05, 0.215, 0.05, 0.039]


## Voltas de pano com um fio dourado so.
static func wraps(b: Samurai, side: String) -> Node3D:
	var p := SmithyProps.Piece.new()
	var i0 := b.skeleton.find_bone(side + "LowerArm")
	var i1 := b.skeleton.find_bone(side + "Hand")
	var axis := b.skeleton.get_bone_rest(i1).origin
	var n := 7
	for i in n:
		var u := (i + 0.5) / n
		var r: float = lerpf(ARM[2], ARM[3], u)
		var y: float = lerpf(ARM[0], ARM[1], u)
		var tilt := 0.007 * (1.0 if i % 2 else -1.0)
		p.tubes.tube("couro", [Vector3(-tilt * 0.4, y - 0.016, 0), Vector3(-tilt * 0.4, y - 0.013, 0), Vector3(0, y, tilt), Vector3(tilt * 0.4, y + 0.013, 0), Vector3(tilt * 0.4, y + 0.016, 0)],
			[r - 0.006, r - 0.001, r + 0.0022, r - 0.001, r - 0.006], [WINE.lightened(0.05 * (i % 3))], 12)
	var pts: Array = []
	var rr: Array = []
	for i in 40:  # o fio, em espiral
		var u := i / 39.0
		var a := u * TAU * 2.5
		var r: float = lerpf(ARM[2], ARM[3], u) + 0.0032
		pts.append(Vector3(cos(a) * r, lerpf(ARM[0], ARM[1], u), sin(a) * r))
		rr.append(0.0016)
	p.tubes.tube("ferro", pts, rr, [GOLD], 5)
	var m := SmithyProps.single(p)
	m.basis = Basis(Quaternion(Vector3.UP, axis.normalized()))
	if i0 < 0:
		m.visible = false
	return m


## Meia mascara: do nariz ao queixo, aberta em cima; o elmo e os olhos ficam livres.
static func mask(b: Samurai) -> Node3D:
	var hb := b.skeleton.find_bone("Head")
	var rest := b.skeleton.get_bone_global_rest(hb)
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	var rows := MASK_ROWS
	for lay in 2:  # aco por fora, laca por dentro
		var grid: Array = []
		for row: Array in rows:
			var line: Array = []
			for i in 13:
				var a := lerpf(-1.18, 1.18, i / 12.0)
				var ridge := exp(-pow(a / 0.2, 2.0)) * float(row[3])
				var k := 1.0 if lay == 0 else 0.955
				line.append(Vector3(sin(a) * float(row[1]) * k, row[0], cos(a) * (float(row[2]) + ridge) * k + float(row[4])))
			grid.append(line)
		for j in grid.size() - 1:
			for i in 12:
				var q := [grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i]]
				var ord := [0, 1, 2, 0, 2, 3] if lay == 0 else [0, 2, 1, 0, 3, 2]
				for o: int in ord:
					var v: Vector3 = q[o]
					st.set_color(DARK_STEEL.darkened(0.35) if lay == 0 else LACQUER)
					st.set_uv(Vector2(v.x, v.y) * 6.0)
					st.set_smooth_group(lay)
					st.add_vertex(v)
	st.generate_normals()
	var out := MeshInstance3D.new()
	out.mesh = st.commit()
	var m := StandardMaterial3D.new()
	m.vertex_color_use_as_albedo = true
	m.metallic = 0.55
	m.roughness = 0.42
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	out.mesh.surface_set_material(0, m)
	var p := SmithyProps.Piece.new()  # cordao vermelho ate a nuca
	_seam(p, 0, 0.0, 1.18, 0.0024, GOLD)  # bordas de ouro velho
	_seam(p, MASK_ROWS.size() - 1, 0.0, 1.18, 0.0022, GOLD)
	_seam(p, 3, 0.35, 0.62, 0.0052, Color(0.012, 0.008, 0.01))  # boca, com os cantos caidos
	_seam(p, 3, -0.15, 0.74, 0.0016, GOLD.darkened(0.25))
	for s: float in [-1.0, 1.0]:
		for i in 3:  # frestas de respiro
			var a := s * (0.62 + i * 0.15)
			p.tubes.tube("couro", [_on_mask(2, a, 0.0) + Vector3(0, 0.008, 0), _on_mask(2, a, 0.0) - Vector3(0, 0.01, 0)], [0.0022, 0.0022], [Color(0.012, 0.008, 0.01)], 5)
	for s: float in [-1.0, 1.0]:
		p.tubes.tube("couro", [Vector3(s * 0.07, 0.03, 0.034), Vector3(s * 0.069, 0.044, -0.008), Vector3(s * 0.054, 0.054, -0.05), Vector3(0, 0.056, -0.075)], [0.0035, 0.0035, 0.0035, 0.0035], [CORD], 5)
	out.add_child(SmithyProps.single(p))
	var holder := Node3D.new()
	out.transform = Transform3D(rest.basis.inverse(), Vector3.ZERO)
	holder.add_child(out)
	return holder


## Ponto na face da mascara: linha, angulo e um desvio para baixo (0 a 1).
static func _on_mask(row: int, a: float, down: float) -> Vector3:
	var r: Array = MASK_ROWS[row]
	var q: Array = MASK_ROWS[clampi(row + (1 if down >= 0.0 else -1), 0, MASK_ROWS.size() - 1)]
	var k := absf(down)
	var ridge := exp(-pow(a / 0.2, 2.0)) * lerpf(r[3], q[3], k)
	return Vector3(sin(a) * lerpf(r[1], q[1], k), lerpf(r[0], q[0], k), cos(a) * (lerpf(r[2], q[2], k) + ridge) + float(r[4]))


## Friso de um lado ao outro; `sag` = quanto as pontas descem.
static func _seam(p: SmithyProps.Piece, row: int, sag: float, half: float, thick: float, col: Color) -> void:
	var pts: Array = []
	var rad: Array = []
	for i in 15:
		var u := i / 7.0 - 1.0
		pts.append(_on_mask(row, u * half, sag * u * u))
		rad.append(thick if absf(u) < 0.95 else thick * 0.4)
	p.tubes.tube("ferro" if col.r > 0.1 else "couro", pts, rad, [col], 5)


## [altura no osso da cabeca, meia largura, profundidade, nariz, centro z]
const MASK_ROWS := [[0.075, 0.07, 0.098, 0.012, 0.012], [0.055, 0.075, 0.1, 0.024, 0.012], [0.032, 0.076, 0.101, 0.026, 0.012], [0.012, 0.074, 0.103, 0.008, 0.012], [-0.01, 0.068, 0.103, 0.004, 0.012], [-0.032, 0.056, 0.1, 0.006, 0.012], [-0.046, 0.036, 0.09, 0.0, 0.012]]
