class_name MarcasJornada
extends Node3D
## O que a jornada desenha além dos atores (porte de jornada/vista.js → _projeteis e _marcas):
## projéteis inimigos (flecha, kunai, lâmina fantasma "onda") e o brilho dos itens no chão.

const COR_KIND := {
	"arma": Color(1.0, 0.85, 0.55), "armadura": Color(0.75, 0.85, 1.0), "tecnica": Color(0.91, 0.76, 0.48),
	"consumivel": Color(0.66, 0.85, 0.54), "moeda": Color(0.94, 0.8, 0.48),
}

var altura: Callable
var _proj := {}     # id → MeshInstance3D
var _marcas := {}   # id do item → {no, s, fase}
var _relogio := 0.0
var _tex: Texture2D
var _malhas := {}

func _ready() -> void:
	var g := Gradient.new()
	g.set_color(0, Color(1, 1, 1, 1))
	g.set_color(1, Color(1, 1, 1, 0))
	var tx := GradientTexture2D.new()
	tx.gradient = g
	tx.fill = GradientTexture2D.FILL_RADIAL
	tx.fill_from = Vector2(0.5, 0.5)
	tx.fill_to = Vector2(0.5, 0.0)
	tx.width = 64
	tx.height = 64
	_tex = tx

func _mat_brilho(c: Color) -> StandardMaterial3D:
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.depth_draw_mode = BaseMaterial3D.DEPTH_DRAW_DISABLED
	m.billboard_mode = BaseMaterial3D.BILLBOARD_ENABLED
	m.disable_fog = true
	m.albedo_texture = _tex
	m.albedo_color = c
	return m

func _malha(tipo: String, largura: float) -> Mesh:
	var chave := tipo + str(snappedf(largura, 0.01))
	if _malhas.has(chave):
		return _malhas[chave]
	if tipo == "pedra" or tipo == "bomba" or tipo == "teia":
		# prova: pedra rolando do barranco; bomba de fogo de Hotaru; bola de teia da aranha
		var sp := SphereMesh.new()
		sp.radius = maxf(0.35, largura * 0.5) if tipo == "pedra" else (0.2 if tipo == "teia" else 0.12)
		sp.height = sp.radius * 1.8
		sp.radial_segments = 8
		sp.rings = 4
		var ms := StandardMaterial3D.new()
		ms.albedo_color = Color(0.42, 0.4, 0.36) if tipo == "pedra" else (Color(0.9, 0.92, 0.9, 0.75) if tipo == "teia" else Color(0.15, 0.1, 0.08))
		if tipo == "teia":
			ms.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
		ms.roughness = 0.95
		if tipo == "bomba":
			ms.emission_enabled = true
			ms.emission = Color(1.0, 0.4, 0.1)
		sp.material = ms
		_malhas[chave] = sp
		return sp
	var b := BoxMesh.new()
	var m := StandardMaterial3D.new()
	match tipo:
		"flecha":
			b.size = Vector3(0.03, 0.03, 0.8)
			m.albedo_color = Color(0.45, 0.33, 0.22)
		"kunai":
			b.size = Vector3(0.05, 0.02, 0.32)
			m.albedo_color = Color(0.6, 0.62, 0.66)
			m.metallic = 0.8
			m.roughness = 0.3
		_:
			b.size = Vector3(maxf(0.6, largura * 2.0), 0.9, 0.12)
			m.albedo_color = Color(1.0, 0.25, 0.15, 0.8)
			m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
			m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
			m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	b.material = m
	_malhas[chave] = b
	return b

## Atualiza a partir de w.jornada (J). `item_def` = Callable(id) -> Dictionary (com "kind") ou null.
func atualizar(J, dt: float, cam_pos: Vector3, item_def: Callable) -> void:
	_relogio += dt
	var vivos := {}
	for pr in J.projeteis:
		vivos[pr.id] = true
		var m: MeshInstance3D = _proj.get(pr.id)
		if m == null:
			m = MeshInstance3D.new()
			m.mesh = _malha(str(pr.tipo), float(pr.get("largura", 0.12)))
			m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			add_child(m)
			_proj[pr.id] = m
		m.position = Vector3(pr.x, float(pr.y0) + float(pr.y), pr.z)
		m.rotation = Vector3(0, float(pr.yaw), 0)
		if pr.tipo == "pedra":
			m.rotation = Vector3(float(pr.t) * 8.0, float(pr.yaw), 0)
		if pr.tipo == "onda":
			m.scale = Vector3.ONE * (1.0 + minf(0.4, float(pr.t) * 0.6))
	for id in _proj.keys():
		if not vivos.has(id):
			_proj[id].queue_free()
			_proj.erase(id)
	for it in J.itens:
		var mk = _marcas.get(it.id)
		var longe: bool = absf(it.x - cam_pos.x) > 70.0 or absf(it.z - cam_pos.z) > 70.0
		if it.pego or longe:
			if mk != null:
				mk.no.queue_free()
				_marcas.erase(it.id)
			continue
		if mk == null:
			var def = item_def.call(it.item)
			var kind: String = str(def.get("kind", "")) if def is Dictionary else ""
			var mat := _mat_brilho(COR_KIND.get(kind, Color.WHITE))
			var no := Node3D.new()
			var s := MeshInstance3D.new()
			var q := QuadMesh.new()
			q.size = Vector2.ONE * (1.4 if it.get("recompensa", false) else 0.9)
			s.mesh = q
			s.material_override = mat
			s.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			var s2 := MeshInstance3D.new()
			var q2 := QuadMesh.new()
			q2.size = Vector2(0.18, 1.6)
			s2.mesh = q2
			s2.material_override = mat
			s2.position.y = 0.7
			s2.transparency = 0.5
			s2.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			no.add_child(s)
			no.add_child(s2)
			no.position = Vector3(it.x, float(altura.call(it.x, it.z)) + 0.35, it.z)
			add_child(no)
			mk = {"no": no, "s": s, "fase": fmod(float(it.x) * 7.0 + float(it.z), TAU)}
			_marcas[it.id] = mk
		var k := 0.75 + 0.25 * sin(_relogio * 2.4 + mk.fase)
		mk.s.transparency = 1.0 - 0.85 * k
		mk.s.position.y = 0.06 * sin(_relogio * 1.7 + mk.fase)
