class_name Efeitos
extends Node3D
## Efeitos da luta (versão enxuta do coroas/src/lamina/fx.js, para o celular): faíscas e brilhos
## (aditivos), sangue em nuvem e poeira (translúcidos), anéis no chão, flechas em voo e cravadas,
## e o rastro da lâmina. Tudo em MultiMesh/ImmediateMesh: poucas chamadas de desenho.

const MAX_P := 360

class Part:
	var p: Vector3
	var v: Vector3
	var vida: float
	var dur: float
	var tam: float
	var cor: Color
	var g: float
	var arrasto: float
	var cresce: float
	var risco: float = 0.0     # > 0: esticada pela velocidade (comprimento = |v|·risco)
	var gota: bool = false     # sangue: ao bater no chão vira mancha

var _aditivo: Array[Part] = []
var _alfa: Array[Part] = []
var _riscos: Array[Part] = []    # faíscas esticadas (aditivas)
var _gotas: Array[Part] = []     # gotas de sangue esticadas (alfa)
var _mm_ad: MultiMesh
var _mm_al: MultiMesh
var _mm_ri: MultiMesh
var _mm_go: MultiMesh
var _mm_ma: MultiMesh            # manchas de sangue no chão
var _manchas: Array = []         # { p, r, yaw, t }
const MANCHA_MAX := 24
const MANCHA_VIDA := 8.0
var _claroes: Array = []         # { p, tam, cor, q } clarão de contato: 1 quadro cheio + 3 decaindo
var _aneis: Array = []     # { no: MeshInstance3D, t, dur, r }
var _anel_mat: ShaderMaterial
var _flechas := {}          # id → Node3D
var _cravadas: Array = []   # { no, t }
var _pool_flecha: Array = []
var _oy := {}               # id → altura do chão no disparo (a flecha voa relativa a ele)
var _mat_haste: StandardMaterial3D
var _mat_ponta: StandardMaterial3D
var _mat_rastro: StandardMaterial3D
var _rastros := {}          # ator_id → { mesh: ImmediateMesh, no, pts: [[base, tip, idade, cor]] }
var rng := RandomNumberGenerator.new()
## Callable(x, z) -> altura do chão
var altura: Callable = func(_x: float, _z: float) -> float: return 0.0

const COR_PONTA := {"blast": Color(1.0, 0.55, 0.15), "thunder": Color(0.6, 0.85, 1.0), "poison": Color(0.4, 1.0, 0.25), "ice": Color(0.75, 0.95, 1.0), "full": Color(1.0, 0.85, 0.4)}

func _ready() -> void:
	rng.seed = 7
	_mm_ad = _multimesh(true)
	_mm_al = _multimesh(false)
	_mm_ri = _multimesh_risco(true)
	_mm_go = _multimesh_risco(false)
	_mm_ma = _multimesh_manchas()
	_anel_mat = ShaderMaterial.new()
	var sh := Shader.new()
	sh.code = """shader_type spatial;
render_mode blend_add, unshaded, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
uniform vec4 cor : source_color = vec4(1.0);
void fragment() {
	float r = length(UV - vec2(0.5)) * 2.0;
	float a = smoothstep(0.62, 0.9, r) * (1.0 - smoothstep(0.9, 1.0, r));
	ALBEDO = cor.rgb * a * cor.a;
}
"""
	_anel_mat.shader = sh
	_mat_haste = StandardMaterial3D.new()
	_mat_haste.albedo_color = Color(0.45, 0.32, 0.18)
	_mat_ponta = StandardMaterial3D.new()
	_mat_ponta.albedo_color = Color(0.25, 0.25, 0.27)
	_mat_ponta.metallic = 0.6
	_mat_rastro = StandardMaterial3D.new()
	_mat_rastro.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_mat_rastro.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_mat_rastro.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	_mat_rastro.vertex_color_use_as_albedo = true
	_mat_rastro.cull_mode = BaseMaterial3D.CULL_DISABLED
	_mat_rastro.no_depth_test = false
	_mat_rastro.disable_fog = true

func _multimesh(aditivo: bool) -> MultiMesh:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	var q := QuadMesh.new()
	q.size = Vector2.ONE
	var mat := StandardMaterial3D.new()
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	mat.billboard_keep_scale = true
	mat.vertex_color_use_as_albedo = true
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	if aditivo:
		mat.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
		mat.disable_fog = true
	mat.albedo_texture = _bolha()
	q.material = mat
	mm.mesh = q
	mm.instance_count = MAX_P
	mm.visible_instance_count = 0
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.extra_cull_margin = 1000.0
	add_child(mi)
	return mm

## Partículas esticadas pela velocidade: o quad vira um risco no espaço da tela (INSTANCE_CUSTOM =
## vetor do risco no mundo em xyz, largura em w).
func _multimesh_risco(aditivo: bool) -> MultiMesh:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	mm.use_custom_data = true
	var q := QuadMesh.new()
	q.size = Vector2.ONE
	var sm := ShaderMaterial.new()
	var sh := Shader.new()
	sh.code = """shader_type spatial;
render_mode %s, unshaded, depth_draw_never, cull_disabled, shadows_disabled, fog_disabled;
varying vec4 cor;
void vertex() {
	cor = COLOR;
	vec3 c = (MODELVIEW_MATRIX * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
	vec3 v = (VIEW_MATRIX * vec4(INSTANCE_CUSTOM.xyz, 0.0)).xyz;
	vec2 d = v.xy;
	float L = length(d);
	d = L > 1e-5 ? d / L : vec2(0.0, 1.0);
	vec2 n = vec2(-d.y, d.x);
	float w = INSTANCE_CUSTOM.w;
	vec3 pos = c + vec3(d * VERTEX.y * max(L, w) + n * VERTEX.x * w, 0.0);
	POSITION = PROJECTION_MATRIX * vec4(pos, 1.0);
}
void fragment() {
	float r = abs(UV.x - 0.5) * 2.0;
	float e = 1.0 - abs(UV.y - 0.5) * 2.0;
	float a = (1.0 - r * r) * sqrt(max(e, 0.0));
	%s
}
""" % (["blend_mix", "ALBEDO = cor.rgb; ALPHA = cor.a * a;"] if not aditivo else ["blend_add", "ALBEDO = cor.rgb * cor.a * a;"])
	sm.shader = sh
	q.material = sm
	mm.mesh = q
	mm.instance_count = MAX_P
	mm.visible_instance_count = 0
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.extra_cull_margin = 1000.0
	add_child(mi)
	return mm

## Manchas de sangue no chão (deitadas, alfa): no máximo 24, somem em 8 s.
func _multimesh_manchas() -> MultiMesh:
	var mm := MultiMesh.new()
	mm.transform_format = MultiMesh.TRANSFORM_3D
	mm.use_colors = true
	var q := QuadMesh.new()
	q.orientation = PlaneMesh.FACE_Y
	q.size = Vector2.ONE
	var mat := StandardMaterial3D.new()
	mat.vertex_color_use_as_albedo = true
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.albedo_texture = _bolha()
	mat.roughness = 0.35
	mat.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	q.material = mat
	mm.mesh = q
	mm.instance_count = MANCHA_MAX
	mm.visible_instance_count = 0
	var mi := MultiMeshInstance3D.new()
	mi.multimesh = mm
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	mi.extra_cull_margin = 1000.0
	add_child(mi)
	return mm

## Clarão de contato (sensacao-combate.md #5): billboard aditivo de 0,8 m (leve) a 1,4 m
## (pesado/aparo), 1 quadro cheio + 3 decaindo.
func clarao(p: Vector3, tam: float, cor := Color(1.0, 0.95, 0.85)) -> void:
	_claroes.append({"p": p, "tam": clampf(tam, 0.8, 1.4), "cor": cor, "q": 0})

static var _tex_bolha: ImageTexture
static func _bolha() -> ImageTexture:
	if _tex_bolha == null:
		var n := 32
		var im := Image.create_empty(n, n, false, Image.FORMAT_RGBA8)
		for j in n:
			for i in n:
				var d := Vector2(i + 0.5 - n / 2.0, j + 0.5 - n / 2.0).length() / (n / 2.0)
				var a := clampf(1.0 - d, 0.0, 1.0)
				im.set_pixel(i, j, Color(1, 1, 1, a * a))
		_tex_bolha = ImageTexture.create_from_image(im)
	return _tex_bolha

func _emit(lista: Array[Part], p: Vector3, v: Vector3, dur: float, tam: float, cor: Color, g := 9.8, arrasto := 0.0, cresce := 0.0) -> Part:
	if lista.size() >= MAX_P:
		lista.pop_front()
	var q := Part.new()
	q.p = p
	q.v = v
	q.vida = 0.0
	q.dur = dur
	q.tam = tam
	q.cor = cor
	q.g = g
	q.arrasto = arrasto
	q.cresce = cresce
	lista.append(q)
	return q

## faíscas do aço (aparo, defesa, corte)
func faiscas(p: Vector3, dir: Vector3, n := 18, quente := 1.0, estica := 1.0) -> void:
	for i in n:
		var a := rng.randf() * TAU
		var b := (rng.randf() - 0.3) * 1.4
		var sp := 3.0 + rng.randf() * 7.0 * quente
		var v := Vector3(cos(a) * cos(b) * sp + dir.x * 3.0, sin(b) * sp + 2.0, sin(a) * cos(b) * sp + dir.z * 3.0)
		var k := rng.randf()
		var q := _emit(_riscos, p, v, 0.14 + rng.randf() * 0.3, 0.018 + rng.randf() * 0.018, Color(1.0, 0.75 + 0.25 * k, 0.35 + 0.5 * k), 9.8, 2.5)
		q.risco = 0.012 * estica

## sangue (sensacao-combate.md #6): spray fino de 30–50 gotas de 0,04–0,12 m esticadas pela
## velocidade, gravidade 9,8; as que chegam ao chão viram manchas (8 s, no máximo 24). Um véu
## pequeno no corte e o clarão no ponto de contato.
func sangue(p: Vector3, dir: Vector3, n := 26, forca := 1.0) -> void:
	var lado := Vector3(-dir.z, 0, dir.x)
	var m := clampi(int(round(n * 0.9)), 30, 50)
	for i in m:
		var sp := (1.6 + rng.randf() * 3.2) * forca
		var v := dir * sp + lado * (rng.randf() - 0.5) * 2.4 + Vector3(0, 0.6 + rng.randf() * 2.4, 0)
		var r := 0.32 + rng.randf() * 0.22
		var q := _emit(_gotas, p + lado * (rng.randf() - 0.5) * 0.3, v, 0.5 + rng.randf() * 0.5, (0.04 + rng.randf() * 0.08) * 0.5, Color(r, 0.015, 0.02, 0.95), 9.8, 0.6)
		q.risco = 0.03
		q.gota = i % 3 == 0
	for i in 4:
		_emit(_alfa, p + lado * (rng.randf() - 0.5) * 0.3, dir * 0.4 + Vector3(0, 0.1, 0), 0.35, 0.18 + rng.randf() * 0.12, Color(0.4, 0.02, 0.03, 0.55), 0.3, 2.0, 0.8)

func _mancha(p: Vector3) -> void:
	if _manchas.size() >= MANCHA_MAX:
		_manchas.pop_front()
	_manchas.append({"p": p, "r": 0.18 + rng.randf() * 0.3, "yaw": rng.randf() * TAU, "t": 0.0, "e": 1.0 + rng.randf() * 0.8})

## poeira no chão (esquiva, abaixar, pouso)
func poeira(p: Vector3, n := 6) -> void:
	for i in n:
		var a := rng.randf() * TAU
		var sp := 0.6 + rng.randf() * 1.2
		_emit(_alfa, p + Vector3(0, 0.1, 0), Vector3(cos(a) * sp, 0.3 + rng.randf() * 0.4, sin(a) * sp), 0.6 + rng.randf() * 0.4, 0.35 + rng.randf() * 0.25, Color(0.62, 0.55, 0.44, 0.45), -0.2, 1.6, 1.2)

## explosão (flecha explosiva)
func explosao(p: Vector3, r: float) -> void:
	for i in 40:
		var d := Vector3(rng.randf() - 0.5, rng.randf() * 0.8, rng.randf() - 0.5).normalized()
		_emit(_aditivo, p, d * (3.0 + rng.randf() * 5.0) * r * 0.4, 0.3 + rng.randf() * 0.3, 0.4 + rng.randf() * 0.5, Color(1.0, 0.55 + rng.randf() * 0.3, 0.15), 1.0, 3.0, 1.5)
	for i in 14:
		var d := Vector3(rng.randf() - 0.5, rng.randf() * 0.6, rng.randf() - 0.5).normalized()
		_emit(_alfa, p, d * 2.0, 1.2 + rng.randf() * 0.6, 0.7 + rng.randf() * 0.5, Color(0.25, 0.22, 0.2, 0.6), -0.5, 1.5, 1.3)
	anel(p, r, Color(1.0, 0.6, 0.2), 0.4)

## burst genérico (gelo, veneno, choque)
func burst(p: Vector3, cor: Color, n := 6, tam := 0.06, sp := 1.0, g := 0.0) -> void:
	for i in n:
		var d := Vector3(rng.randf() - 0.5, rng.randf() - 0.3, rng.randf() - 0.5).normalized()
		_emit(_aditivo, p, d * sp * (0.5 + rng.randf()), 0.3 + rng.randf() * 0.3, tam * (1.0 + rng.randf()), cor, g, 1.5)

## anel que se abre no chão
func anel(p: Vector3, r: float, cor: Color, dur := 0.4) -> void:
	var mi := MeshInstance3D.new()
	var q := QuadMesh.new()
	q.orientation = PlaneMesh.FACE_Y
	q.size = Vector2(2, 2)
	mi.mesh = q
	var m := _anel_mat.duplicate() as ShaderMaterial
	m.set_shader_parameter("cor", Color(cor.r, cor.g, cor.b, 0.9))
	mi.material_override = m
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)
	mi.global_position = p + Vector3(0, 0.06, 0)
	mi.scale = Vector3.ONE * 0.2
	_aneis.append({"no": mi, "t": 0.0, "dur": dur, "r": r, "mat": m, "cor": cor})

# ------------------------------------------------------------------------------ flechas
func _fazer_flecha(kind: String) -> Node3D:
	var g := Node3D.new()
	var haste := MeshInstance3D.new()
	var c := CylinderMesh.new()
	c.top_radius = 0.012
	c.bottom_radius = 0.012
	c.height = 0.82
	c.radial_segments = 5
	c.rings = 1
	haste.mesh = c
	haste.material_override = _mat_haste
	haste.rotation.x = PI / 2.0
	haste.position.z = -0.41 + 0.41
	g.add_child(haste)
	var ponta := MeshInstance3D.new()
	var pc := CylinderMesh.new()
	pc.top_radius = 0.0
	pc.bottom_radius = 0.025
	pc.height = 0.07
	pc.radial_segments = 5
	pc.rings = 1
	ponta.mesh = pc
	ponta.material_override = _mat_ponta
	ponta.rotation.x = PI / 2.0
	ponta.position.z = 0.44
	g.add_child(ponta)
	var cor: Color = COR_PONTA.get(kind, Color(1.0, 0.92, 0.75))
	var risco := MeshInstance3D.new()
	var rm := BoxMesh.new()
	rm.size = Vector3(0.03, 0.03, 1.0)
	risco.mesh = rm
	var mr := StandardMaterial3D.new()
	mr.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mr.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mr.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	mr.albedo_color = Color(cor.r, cor.g, cor.b, 0.5)
	mr.disable_fog = true
	risco.material_override = mr
	risco.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	risco.name = "risco"
	g.add_child(risco)
	add_child(g)
	return g

func sincronizar_flechas(arrows: Array, dt: float) -> void:
	var vistas := {}
	for a in arrows:
		var id: int = a.id
		vistas[id] = true
		var g: Node3D = _flechas.get(id)
		if g == null:
			g = _fazer_flecha(str(a.get("kind", "quick")))
			_flechas[id] = g
			_oy[id] = altura.call(a.x, a.z)
		var pos := Vector3(a.x, float(a.y) + _oy[id], a.z)
		var v := Vector3(a.vx, a.vy, a.vz)
		var sp := v.length()
		g.global_position = pos
		if sp > 1e-3:
			g.look_at(pos - v / sp, Vector3.UP if absf(v.normalized().y) < 0.99 else Vector3.RIGHT)
		var risco: Node3D = g.get_node("risco")
		var len := minf(3.2 if a.get("kind") == "full" else 2.2, sp * 0.045) * minf(1.0, float(a.get("t", 0.0)) / 0.04 + 0.2)
		risco.scale = Vector3(1, 1, maxf(0.01, len))
		risco.position.z = -len / 2.0
	for id in _flechas.keys():
		if not vistas.has(id):
			_flechas[id].queue_free()
			_flechas.erase(id)
			_oy.erase(id)
	for i in range(_cravadas.size() - 1, -1, -1):
		var s = _cravadas[i]
		s.t += dt
		if s.t > 7.0:
			var k: float = 1.0 - (s.t - 7.0) / 0.6
			if k <= 0.0 or not is_instance_valid(s.no):
				if is_instance_valid(s.no):
					s.no.queue_free()
				_cravadas.remove_at(i)
			else:
				s.no.scale = Vector3.ONE * k

## flecha cravada: no chão (pai = efeitos) ou presa a um inimigo (pai = raiz dele)
func cravar(p: Vector3, v: Vector3, kind: String, pai: Node3D = null, fundo := 0.24) -> void:
	var g := _fazer_flecha(kind)
	g.get_node("risco").visible = false
	var d := v.normalized() if v.length() > 1e-4 else Vector3.FORWARD
	var pos := p + d * (fundo - 0.41)
	g.global_position = pos
	g.look_at(pos - d, Vector3.UP if absf(d.y) < 0.99 else Vector3.RIGHT)
	if pai != null and is_instance_valid(pai):
		g.reparent(pai, true)
	_cravadas.append({"no": g, "t": 2.0 if pai != null else 0.0})
	if _cravadas.size() > 50:
		var s = _cravadas.pop_front()
		if is_instance_valid(s.no):
			s.no.queue_free()

# ------------------------------------------------------------------------------ rastro da lâmina
## Um ponto do rastro por quadro (`on` = cortando). Ribbon aditivo dos últimos ~0,14 s.
func rastro(id: int, base: Vector3, ponta: Vector3, on: bool, cor: Color, forca: float, dt: float) -> void:
	var r = _rastros.get(id)
	if r == null:
		var im := ImmediateMesh.new()
		var mi := MeshInstance3D.new()
		mi.mesh = im
		mi.material_override = _mat_rastro
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(mi)
		r = {"mesh": im, "no": mi, "pts": []}
		_rastros[id] = r
	var pts: Array = r.pts
	# vida: 0,10 s leve, 0,18 s pesado (forca > 1,2)
	var vida := 0.18 if forca > 1.2 else 0.10
	r["vida"] = vida
	for q in pts:
		q[2] += dt
	while pts.size() > 0 and pts[0][2] > vida:
		pts.pop_front()
	if on:
		# subamostra: no máximo 0,08 m entre pontos da ponta (o arco do corte fica liso)
		if pts.size() > 0 and pts[-1][2] <= dt + 1e-4:
			# só entre pontos do mesmo corte (o anterior é do quadro passado)
			var ult: Array = pts[-1]
			var dist: float = (ult[1] as Vector3).distance_to(ponta)
			var n := mini(int(dist / 0.08), 12) if dist < 1.6 else 0
			for k in range(1, n + 1):
				var f := float(k) / float(n + 1)
				# em arco: gira a lâmina em volta da mão (a corda reta cortaria o círculo do golpe)
				var b0: Vector3 = ult[0]
				var da: Vector3 = (ult[1] as Vector3) - b0
				var db: Vector3 = ponta - base
				var bb := b0.lerp(base, f)
				var dd := da.normalized().slerp(db.normalized(), f) * lerpf(da.length(), db.length(), f) if da.length() > 1e-3 and db.length() > 1e-3 else da.lerp(db, f)
				pts.append([bb, bb + dd, lerpf(ult[2], 0.0, f), cor, forca])
		pts.append([base, ponta, 0.0, cor, forca])
	var im: ImmediateMesh = r.mesh
	im.clear_surfaces()
	if pts.size() < 2:
		return
	im.surface_begin(Mesh.PRIMITIVE_TRIANGLE_STRIP, _mat_rastro)
	for q in pts:
		var k: float = 1.0 - q[2] / float(r.get("vida", 0.14))
		var c: Color = q[3]
		# borrão: transparente na borda de dentro, mais forte só perto da ponta
		var a: float = clampf(k * k * 0.5 * q[4], 0.0, 0.6)
		im.surface_set_color(Color(0, 0, 0, 0))
		im.surface_add_vertex(q[0].lerp(q[1], 0.45))
		im.surface_set_color(Color(c.r * a, c.g * a, c.b * a, a))
		im.surface_add_vertex(q[1])
	im.surface_end()

func esquecer_rastro(id: int) -> void:
	var r = _rastros.get(id)
	if r != null:
		r.no.queue_free()
		_rastros.erase(id)

# ------------------------------------------------------------------------------ quadro
func atualizar(dt: float) -> void:
	_passo(_aditivo, _mm_ad, dt)
	_passo(_alfa, _mm_al, dt)
	_passo_risco(_riscos, _mm_ri, dt)
	_passo_risco(_gotas, _mm_go, dt)
	_passo_manchas(dt)
	_passo_claroes()
	for i in range(_aneis.size() - 1, -1, -1):
		var a = _aneis[i]
		a.t += dt
		var k: float = a.t / a.dur
		if k >= 1.0:
			a.no.queue_free()
			_aneis.remove_at(i)
			continue
		var e := 1.0 - pow(1.0 - k, 3.0)
		a.no.scale = Vector3.ONE * maxf(0.05, a.r * e)
		var c: Color = a.cor
		a.mat.set_shader_parameter("cor", Color(c.r, c.g, c.b, 0.9 * (1.0 - k)))

func _passo(lista: Array[Part], mm: MultiMesh, dt: float) -> void:
	var i := 0
	while i < lista.size():
		var q := lista[i]
		q.vida += dt
		if q.vida >= q.dur:
			lista.remove_at(i)
			continue
		q.v.y -= q.g * dt
		if q.arrasto > 0.0:
			q.v *= exp(-q.arrasto * dt)
		q.p += q.v * dt
		i += 1
	var n := mini(lista.size(), MAX_P)
	mm.visible_instance_count = n
	for j in n:
		var q := lista[j]
		var k := q.vida / q.dur
		var s := q.tam * (1.0 + q.cresce * k)
		mm.set_instance_transform(j, Transform3D(Basis.IDENTITY.scaled(Vector3(s, s, s)), q.p))
		var c := q.cor
		mm.set_instance_color(j, Color(c.r, c.g, c.b, c.a * (1.0 - k)))

func _passo_risco(lista: Array[Part], mm: MultiMesh, dt: float) -> void:
	var i := 0
	while i < lista.size():
		var q := lista[i]
		q.vida += dt
		var morre := q.vida >= q.dur
		q.v.y -= q.g * dt
		if q.arrasto > 0.0:
			q.v *= exp(-q.arrasto * dt)
		q.p += q.v * dt
		if q.gota and q.v.y < 0.0:
			var chao: float = altura.call(q.p.x, q.p.z)
			if q.p.y <= chao + 0.02:
				_mancha(Vector3(q.p.x, chao + 0.025, q.p.z))
				morre = true
		if morre:
			lista.remove_at(i)
			continue
		i += 1
	var n := mini(lista.size(), MAX_P)
	mm.visible_instance_count = n
	for j in n:
		var q := lista[j]
		var k := q.vida / q.dur
		mm.set_instance_transform(j, Transform3D(Basis.IDENTITY, q.p))
		var c := q.cor
		mm.set_instance_color(j, Color(c.r, c.g, c.b, c.a * (1.0 - k * k)))
		var rv := (q.v * q.risco).limit_length(0.32)
		mm.set_instance_custom_data(j, Color(rv.x, rv.y, rv.z, q.tam))

func _passo_manchas(dt: float) -> void:
	var i := 0
	while i < _manchas.size():
		_manchas[i].t += dt
		if _manchas[i].t > MANCHA_VIDA:
			_manchas.remove_at(i)
			continue
		i += 1
	_mm_ma.visible_instance_count = _manchas.size()
	for j in _manchas.size():
		var m: Dictionary = _manchas[j]
		var cresce: float = minf(1.0, m.t / 0.25)
		var b := Basis(Vector3.UP, m.yaw).scaled(Vector3(m.r * m.e, 1.0, m.r) * (0.5 + 0.5 * cresce) * 2.0)
		_mm_ma.set_instance_transform(j, Transform3D(b, m.p))
		var a: float = 0.85 * clampf((MANCHA_VIDA - m.t) / 1.5, 0.0, 1.0)
		_mm_ma.set_instance_color(j, Color(0.22, 0.01, 0.015, a))

## Os clarões entram no fim do MultiMesh aditivo (contados em quadros, não em tempo).
func _passo_claroes() -> void:
	if _claroes.is_empty():
		return
	var base := _mm_ad.visible_instance_count
	var n := 0
	var i := 0
	while i < _claroes.size():
		var c: Dictionary = _claroes[i]
		if c.q > 3 or base + n >= MAX_P:
			_claroes.remove_at(i)
			continue
		var a: float = 1.0 if c.q == 0 else (1.0 - float(c.q) / 4.0)
		var s: float = c.tam * (1.0 + 0.15 * c.q)
		_mm_ad.set_instance_transform(base + n, Transform3D(Basis.IDENTITY.scaled(Vector3(s, s, s)), c.p))
		var cc: Color = c.cor
		_mm_ad.set_instance_color(base + n, Color(cc.r, cc.g, cc.b, a))
		c.q += 1
		n += 1
		i += 1
	_mm_ad.visible_instance_count = base + n
