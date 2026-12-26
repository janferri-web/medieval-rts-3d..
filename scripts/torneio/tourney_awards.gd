class_name TourneyAwards
extends Control
## Premiacao: tres sinos (um aceso por vitoria), medalhao do lutador, prestigio e
## um cartao por premio, com o proprio modelo girando. Os modelos dividem uma so
## vitrine 3D, para pesar pouco no celular.

const GOLD := Color(1.0, 0.8, 0.45)
const BRONZE := Color(0.62, 0.43, 0.2)
const NIGHT := Color(0.02, 0.03, 0.07)
const WAIT := 0.16  # s entre um cartao e o seguinte
const LEFT := 300.0  # largura da coluna do medalhao
const TOP := 196.0  # onde comecam os cartoes
const TALL := 356.0
const UNIT := 100.0  # px por metro na vitrine

var who := ""
var wins := 0
var head := ""
var small := ""
var line := ""
var fame := 0  # prestigio ganho agora (-1 = nao mostra)
## Cartoes: {id, cap, name, foot, on, coins}
var cards: Array[Dictionary] = []
var note := ""  # quando nao ha cartao
var t := 0.0
var bold: Font
var body: Font
var title_f: Font
var face: Texture2D
var show_up := true  # anima a chegada (falso ao voltar para esta tela)

var _panels: Array[Control] = []
var _models: Array[Node3D] = []
var _vp: SubViewport
var _tex: TextureRect
var _cam: Camera3D
var _coin_l: Label
var _wide := 0.0
var _rank_l: Label


func _ready() -> void:
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	size_flags_vertical = Control.SIZE_EXPAND_FILL
	size_flags_horizontal = Control.SIZE_EXPAND_FILL
	bold = Inventory.font("forte")
	body = Inventory.font("texto")
	title_f = Inventory.font("titulo")
	face = Look.portrait(who)
	if not show_up:
		t = 9.0
	for c in cards:
		_panels.append(_card(c))
	if not cards.is_empty():
		_stage()
	if fame >= 0:
		_rank_l = _text(Tourney.RANKS[Tourney.rank()], 22, Inventory.PAPER, bold)
	resized.connect(_lay)
	_lay()


func _text(s: String, px: int, col: Color, f: Font, to: Control = self) -> Label:
	var l := Label.new()
	l.text = s
	l.add_theme_font_override("font", f)
	l.add_theme_font_size_override("font_size", px)
	l.add_theme_color_override("font_color", col)
	l.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	to.add_child(l)
	return l


# ------------------------------------------------------------------ cartoes

func _card(c: Dictionary) -> Control:
	var p := Control.new()
	p.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(p)
	p.draw.connect(_paint_card.bind(p, c))
	var cap := _text(String(c["cap"]).to_upper(), 15, GOLD if c["on"] else BRONZE.lightened(0.25), bold, p)
	cap.name = "Cap"
	var n := _text(c["name"], 23, Inventory.PAPER, title_f, p)
	n.name = "Nome"
	n.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	n.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	n.add_theme_constant_override("line_spacing", -6)
	var f := _text(c["foot"], 18, Inventory.DIM.lightened(0.18), body, p)
	f.name = "Pe"
	f.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
	f.vertical_alignment = VERTICAL_ALIGNMENT_CENTER
	f.add_theme_constant_override("line_spacing", -3)
	if c.has("coins"):
		_coin_l = n
	return p


func _paint_card(p: Control, c: Dictionary) -> void:
	var r := Rect2(Vector2.ZERO, p.size)
	var on: bool = c["on"]
	var up := Color(0.13, 0.16, 0.3, 0.96) if on else Color(0.07, 0.09, 0.17, 0.92)
	var down := Color(0.03, 0.04, 0.085, 0.96)
	p.draw_polygon([r.position, Vector2(r.end.x, 0), r.end, Vector2(0, r.end.y)], [up, up, down, down])
	var glow := Vector2(r.size.x / 2.0, 146)
	_disc(p, glow, 104.0, Color(GOLD if on else Inventory.ICE, 0.26 if on else 0.12))
	if on:  # raios lentos atras do premio que esta sendo entregue
		for i in 12:
			var a := TAU * i / 12.0 + t * 0.12
			var k := 92.0 if i % 2 else 78.0
			p.draw_polygon([glow, glow + Vector2.from_angle(a - 0.09) * k, glow + Vector2.from_angle(a + 0.09) * k], [Color(GOLD, 0.2), Color(GOLD, 0.0), Color(GOLD, 0.0)])
	var edge := Color(GOLD, 0.9) if on else Color(BRONZE, 0.6)
	p.draw_rect(r, edge, false, 2.0 if on else 1.2)
	p.draw_rect(r.grow(-6), Color(edge, 0.28), false, 1.0)
	for k: Vector2 in [Vector2(0, 0), Vector2(r.size.x, 0), r.size, Vector2(0, r.size.y)]:  # cravos nos cantos
		p.draw_colored_polygon([k + Vector2(-6, 0), k + Vector2(0, -6), k + Vector2(6, 0), k + Vector2(0, 6)], edge)
	var y := r.size.y - 124.0
	_rule(p, Vector2(r.size.x / 2.0, y), r.size.x * 0.36, Color(edge, 0.75))


## Disco de luz que some na borda.
static func _disc(p: CanvasItem, at: Vector2, r: float, col: Color) -> void:
	var n := 28
	for i in n:
		var a := TAU * i / n
		var b := TAU * (i + 1) / n
		p.draw_polygon([at, at + Vector2.from_angle(a) * r, at + Vector2.from_angle(b) * r], [col, Color(col, 0.0), Color(col, 0.0)])


## Fio que afina para os lados, com um losango no meio.
static func _rule(p: CanvasItem, at: Vector2, half: float, col: Color) -> void:
	for s: float in [-1.0, 1.0]:
		p.draw_polygon([at + Vector2(9 * s, -1), at + Vector2(half * s, -0.4), at + Vector2(half * s, 0.4), at + Vector2(9 * s, 1)], [col, Color(col, 0.0), Color(col, 0.0), col])
	p.draw_colored_polygon([at + Vector2(-5, 0), at + Vector2(0, -5), at + Vector2(5, 0), at + Vector2(0, 5)], col)


# ------------------------------------------------------------------ vitrine

func _stage() -> void:
	_vp = SubViewport.new()
	_vp.own_world_3d = true
	_vp.transparent_bg = true
	_vp.msaa_3d = Viewport.MSAA_2X
	_vp.render_target_update_mode = SubViewport.UPDATE_ALWAYS
	add_child(_vp)
	WeaponView.lights(_vp)
	_cam = Camera3D.new()
	_cam.projection = Camera3D.PROJECTION_ORTHOGONAL
	_cam.position = Vector3(0, 0, 5)
	_vp.add_child(_cam)
	_cam.current = true
	for c in cards:
		var turn := Node3D.new()
		_vp.add_child(turn)
		turn.add_child(_model(c))
		_models.append(turn)
	_tex = TextureRect.new()
	_tex.texture = _vp.get_texture()
	_tex.expand_mode = TextureRect.EXPAND_IGNORE_SIZE
	_tex.mouse_filter = Control.MOUSE_FILTER_IGNORE
	add_child(_tex)


func _model(c: Dictionary) -> Node3D:
	var id: String = c["id"]
	if id == "moedas":
		return _coins()
	if id in ["faixas", "mascara"]:
		return _worn(id)
	var n := Node3D.new()
	n.basis = WeaponView.pose(id)
	n.add_child(WeaponView.fitted(id, 1.75 if Arms.ITEMS.has(id) else 1.25))
	return n


## Pilhas de moedas de ouro velho.
func _coins() -> Node3D:
	var p := SmithyProps.Piece.new()
	var rng := RandomNumberGenerator.new()
	rng.seed = 4
	for s: Array in [[Vector2(-0.3, 0.05), 7], [Vector2(0.27, 0.12), 5], [Vector2(0.02, -0.28), 10], [Vector2(0.02, 0.36), 3]]:
		for i in int(s[1]):
			var at := Vector3(s[0].x + rng.randf_range(-0.03, 0.03), -0.42 + i * 0.075, s[0].y + rng.randf_range(-0.03, 0.03))
			var col := Color(0.8, 0.47, 0.1).darkened(rng.randf_range(0.0, 0.25))
			p.rod("tinta", at, at + Vector3(0, 0.05, 0), 0.25, 0.25, col, 20)
			p.rod("tinta", at + Vector3(0, 0.045, 0), at + Vector3(0, 0.066, 0), 0.2, 0.18, col.lightened(0.15), 20)
	var n := Node3D.new()
	n.basis = Basis(Vector3.RIGHT, 0.5)
	n.add_child(SmithyProps.single(p))
	return n


## Faixas e mascara, sem corpo: so ele sabe as medidas, entao entra e sai.
func _worn(id: String) -> Node3D:
	var b := Samurai.new()
	b.with_sheath = false
	b.weapon_path = ""
	_vp.add_child(b)
	var n := Node3D.new()
	if id == "mascara":
		var m := TourneyPrizes.mask(b)
		m.basis = b.skeleton.get_bone_global_rest(b.skeleton.find_bone("Head")).basis  # de pe, de frente
		m.position = Vector3(0, -0.015, -0.03)
		n.add_child(m)
		n.scale = Vector3.ONE * 7.6
		n.rotation = Vector3(0.1, -0.5, 0)
	else:
		for i in 2:
			var w := TourneyPrizes.wraps(b, ["Left", "Right"][i])
			w.basis = Basis(Vector3.BACK, 0.16 - 0.32 * i)
			w.position = Vector3(0.062 * (2 * i - 1), -0.13, 0.02 * i)
			n.add_child(w)
		n.scale = Vector3.ONE * 5.8
		n.rotation.x = 0.35
	_vp.remove_child(b)
	b.free()
	return n


# ------------------------------------------------------------------ arrumacao

func _lay() -> void:
	var n := cards.size()
	var x0 := LEFT + 26.0
	var gap := 16.0
	_wide = clampf((size.x - x0 - gap * (n - 1)) / maxf(n, 1.0), 120.0, 236.0)
	var all := _wide * n + gap * (n - 1)
	x0 += maxf((size.x - x0 - all) / 2.0, 0.0)
	for i in n:
		var p := _panels[i]
		p.position = Vector2(x0 + i * (_wide + gap), TOP)
		p.size = Vector2(_wide, TALL)
		p.pivot_offset = p.size / 2.0
		_place(p.get_node("Cap"), Rect2(6, 14, _wide - 12, 24))
		_place(p.get_node("Nome"), Rect2(8, TALL - 116, _wide - 16, 56))
		_place(p.get_node("Pe"), Rect2(12, TALL - 56, _wide - 24, 46))
	if _vp:
		var box := Rect2(x0, TOP + 36, all, 214)
		_tex.position = box.position
		_tex.size = box.size
		_vp.size = Vector2i(box.size * (1.0 if Quality.level == 0 else 1.5))
		_cam.size = box.size.y / UNIT
		for i in n:
			_models[i].position = Vector3((_wide / 2.0 + i * (_wide + gap) - all / 2.0) / UNIT, 0, 0)
	if _rank_l:
		_place(_rank_l, Rect2(_mid().x - 150, TOP + 238, 300, 28))


func _place(l: Label, r: Rect2) -> void:
	l.position = r.position
	l.size = r.size


## Centro do medalhao.
func _mid() -> Vector2:
	return Vector2(LEFT / 2.0 if not cards.is_empty() else size.x / 2.0, TOP + 100.0)


func _process(delta: float) -> void:
	t += delta
	for i in cards.size():
		var k := clampf((t - 0.45 - i * WAIT) / 0.34, 0.0, 1.0)
		k = 1.0 - pow(1.0 - k, 3.0)
		_panels[i].modulate.a = k
		_panels[i].scale = Vector2.ONE * lerpf(0.9, 1.0, k)
		if cards[i]["on"]:
			_panels[i].queue_redraw()
		_models[i].scale = Vector3.ONE * maxf(k, 0.001)
		_models[i].rotation.y = sin(t * 0.7 + i) * 0.55
		if cards[i].has("coins"):
			var c: int = cards[i]["coins"]
			_coin_l.text = "%d moedas" % roundi(c * clampf((t - 0.6 - i * WAIT) / 0.8, 0.0, 1.0))
	queue_redraw()


# ------------------------------------------------------------------ desenho

func _draw() -> void:
	var full := get_viewport_rect().size
	var o := -global_position
	var up := Color(0.05, 0.06, 0.14, 0.95)
	var mid_c := Color(NIGHT, 0.93)
	var down := Color(0.01, 0.012, 0.03, 0.97)
	var h := full.y * 0.45
	draw_polygon([o, o + Vector2(full.x, 0), o + Vector2(full.x, h), o + Vector2(0, h)], [up, up, mid_c, mid_c])
	draw_polygon([o + Vector2(0, h), o + Vector2(full.x, h), o + full, o + Vector2(0, full.y)], [mid_c, mid_c, down, down])
	var cx := size.x / 2.0
	_disc(self, Vector2(cx, 60), 420.0, Color(GOLD, 0.1 if wins == 3 else 0.04))
	for i in 3:
		var lit := i < wins and t > 0.12 + i * 0.13
		_bell(Vector2(cx + (i - 1) * 46.0, 22 + (0 if i == 1 else 4)), 1.0 if i != 1 else 1.15, lit, sin(t * 9.0 - i) * 0.22 * exp(-maxf(t - 0.12 - i * 0.13, 0.0) * 2.2) if lit else 0.0)
	_centered(small.to_upper(), bold, 17, 66.0, BRONZE.lightened(0.35), cx)
	_centered(head, title_f, 54, 118.0, GOLD.lightened(0.35) if wins == 3 else Inventory.PAPER, cx)
	var w := title_f.get_string_size(head, HORIZONTAL_ALIGNMENT_LEFT, -1, 54).x / 2.0 + 34.0
	for s: float in [-1.0, 1.0]:
		var a := Vector2(cx + w * s, 101)
		draw_polygon([a + Vector2(0, -1), a + Vector2(190 * s, -0.4), a + Vector2(190 * s, 0.4), a + Vector2(0, 1)], [Color(GOLD, 0.8), Color(GOLD, 0), Color(GOLD, 0), Color(GOLD, 0.8)])
		draw_colored_polygon([a + Vector2(-5, 0), a + Vector2(0, -5), a + Vector2(5, 0), a + Vector2(0, 5)], GOLD)
	_centered(line, body, 22, 154.0, Inventory.DIM.lightened(0.35), cx)
	_medal()
	if cards.is_empty() and note != "":
		_centered(note, body, 24, TOP + (352.0 if fame >= 0 else 270.0), Inventory.PAPER, cx)


func _centered(s: String, f: Font, px: int, y: float, col: Color, cx: float) -> void:
	var w := f.get_string_size(s, HORIZONTAL_ALIGNMENT_LEFT, -1, px).x
	draw_string(f, Vector2(cx - w / 2.0, y + 2), s, HORIZONTAL_ALIGNMENT_LEFT, -1, px, Color(0, 0, 0, 0.6))
	draw_string(f, Vector2(cx - w / 2.0, y), s, HORIZONTAL_ALIGNMENT_LEFT, -1, px, col)


## Um sino de bronze; apagado, so a silhueta.
func _bell(at: Vector2, k: float, lit: bool, swing: float) -> void:
	var col := GOLD if lit else Color(0.2, 0.22, 0.32)
	if lit:
		_disc(self, at, 34.0 * k, Color(GOLD, 0.3))
	draw_set_transform(at + Vector2(0, -15 * k), swing, Vector2.ONE * k)
	draw_arc(Vector2(0, 0), 3.5, 0, TAU, 12, col, 2.0, true)
	draw_circle(Vector2(0, 31), 3.4, col.darkened(0.25))
	draw_colored_polygon([Vector2(-5, 4), Vector2(5, 4), Vector2(8.5, 9), Vector2(9.5, 20), Vector2(14, 28), Vector2(-14, 28), Vector2(-9.5, 20), Vector2(-8.5, 9)], col)
	draw_colored_polygon([Vector2(-4, 6), Vector2(-1, 6), Vector2(-3, 24), Vector2(-7, 24)], col.lightened(0.4) if lit else col.lightened(0.08))
	draw_line(Vector2(-11, 23.5), Vector2(11, 23.5), col.darkened(0.35), 1.5)
	draw_set_transform(Vector2.ZERO)


## Medalhao com louros, e o prestigio embaixo.
func _medal() -> void:
	var at := _mid()
	var r := 80.0
	var won := wins == 3
	_disc(self, at, 150.0, Color(GOLD if won else Inventory.ICE, 0.16))
	var leaf := Color(0.72, 0.56, 0.25) if won else Color(0.33, 0.38, 0.52)
	for s: float in [-1.0, 1.0]:
		draw_arc(at, r + 15, PI / 2 - s * 0.25, PI / 2 - s * 2.35, 32, Color(leaf, 0.8), 2.0, true)
		for i in 9:
			var k := clampf((t - 0.25 - i * 0.045) / 0.25, 0.0, 1.0)
			if k < 0.1:
				continue
			var a := PI / 2 - s * (0.4 + i * 0.235)
			var p := at + Vector2.from_angle(a) * (r + 15)
			var ahead := Vector2.from_angle(a - s * PI / 2)
			for side: float in [-1.0, 1.0]:
				var way := (ahead + Vector2.from_angle(a) * side * 0.75).normalized()
				var n := way.orthogonal()
				var long := (23.0 - i * 0.9) * k
				draw_colored_polygon([p, p + way * long * 0.45 + n * 4.6 * k, p + way * long, p + way * long * 0.45 - n * 4.6 * k], leaf.lightened(0.12 if side > 0 else 0.0))
	var pts := PackedVector2Array()
	var uv := PackedVector2Array()
	var reg := (face as AtlasTexture).region if face is AtlasTexture else Rect2()
	var whole := (face as AtlasTexture).atlas if face is AtlasTexture else face
	for i in 48:
		var d := Vector2.from_angle(TAU * i / 48.0)
		pts.append(at + d * r)
		if whole:
			uv.append((reg.position + reg.size * (Vector2(0.5, 0.46) + d * 0.44)) / whole.get_size())
	if whole:
		draw_colored_polygon(pts, Color.WHITE, uv, whole)
	draw_arc(at, r + 2, 0, TAU, 64, GOLD if won else Color(0.5, 0.58, 0.75), 4.0, true)
	draw_arc(at, r + 6, 0, TAU, 64, Color(0, 0, 0, 0.5), 2.0, true)
	if fame < 0:
		return
	# prestigio: do que tinha ao que tem agora
	var steps := Tourney.rules.fame_steps
	var rank := Tourney.rank()
	var high: int = steps[rank + 1] if rank + 1 < steps.size() else maxi(Tourney.fame, 1)
	var now := lerpf(Tourney.fame - fame, Tourney.fame, clampf((t - 0.9) / 0.9, 0.0, 1.0))
	var bar := Rect2(at.x - 118, TOP + 274, 236, 10)
	draw_rect(bar.grow(3), Color(0, 0, 0, 0.5))
	draw_rect(bar.grow(3), Color(BRONZE, 0.7), false, 1.0)
	var fill := bar
	fill.size.x *= clampf(now / float(high), 0.0, 1.0)
	if fill.size.x > 1.0:
		draw_polygon([fill.position, Vector2(fill.end.x, fill.position.y), fill.end, Vector2(fill.position.x, fill.end.y)], [BRONZE, GOLD, GOLD, BRONZE])
	_centered("Prestígio +%d     %s" % [fame, "%d de %d" % [Tourney.fame, high] if rank + 1 < steps.size() else str(Tourney.fame)], body, 20, TOP + 312, GOLD, at.x)
