extends Node3D
## Tiras de conferência dos clipes novos (6 quadros por clipe, vista de lado e de 3/4).
## Não usa game/**: carrega o GLB, posa o AnimationPlayer em cada instante e fotografa.
##   xvfb-run -a godot --rendering-driver opengl3 --rendering-method gl_compatibility \
##     --resolution 400x450 --path lamina-godot res://tools/animacao/tiras.tscn [-- /pasta] [-- clipe1,clipe2]
## Saída (padrão production/qa/evidence): anim-<clipe>.png (2 linhas × 6 colunas; o quadro de impacto
## tem a moldura vermelha). Os instantes saem de assets/personagens/clipes.json (campo `impacto`).

const CLIPES := "res://assets/personagens/clipes.json"
## clipe → visual que o toca (o resto é do herói)
const VISUAL := {
	"blExecutedBack": "samurai", "xxEnrage": "samurai", "xxLaunchLand": "bandido", "xxGetUp": "bandido",
	"xxKneelYield": "ronin", "xxKneelYieldIdle": "ronin", "xxStuckBlade": "brutamontes", "xxKneelParried": "brutamontes",
	"mzLeafVanish": "shinobi", "junGullDive": "shinobi", "dgLowSweep": "brutamontes", "ttLowSweep": "lanceiro",
	"grShieldBash": "samurai",
}
const NOVOS := [
	"blDodgeFwd", "blTigerTurn", "blMountain", "blHammer", "blExecutedBack", "blPlungeStab", "blGroundStab",
	"blShieldKick", "blAirSlash", "blDiveThrust", "hrIaiDraw", "hrIaiHold", "hrIaiRelease", "hrReverseStab",
	"hrFinWolf", "hrFinSpider", "hrFinBoar", "hrFinBear", "hrFinCentipede",
	"nvDashCut", "nvSpinLow", "nvSweepR", "nvDash", "gnIaiDash", "gnFlash",
	"hrGroundStab", "hrShoulderCharge", "xxEnrage", "xxLaunchLand", "xxGetUp", "xxKneelYield", "xxKneelYieldIdle",
	"xxStuckBlade", "xxKneelParried", "mzLeafVanish",
	"dgLowSweep", "ttLowSweep", "grShieldBash", "junGullDive", "swStrafeL", "swGuard",
]
const W := 400
const H := 450
const VISTAS := [Vector3(-3.6, 1.25, 0.35), Vector3(-2.3, 1.45, 2.9)]   # lado direito do ator; 3/4 de frente

var _pasta := ""
var _meta: Dictionary
var _cam: Camera3D
var _rotulo: Label
var _fila: Array = []   # [clipe, u, vista, coluna, linha, impacto?]
var _ator: Node3D
var _ap: AnimationPlayer
var _visual := ""
var _clipe := ""
var _tira: Image
var _espera := 0
var _passo: Array = []

func _ready() -> void:
	var so: Array = []
	for s in OS.get_cmdline_user_args():
		if s.begins_with("/"):
			_pasta = s
		else:
			so = s.split(",")
	if _pasta == "":
		_pasta = ProjectSettings.globalize_path("res://").path_join("../production/qa/evidence").simplify_path()
	DirAccess.make_dir_recursive_absolute(_pasta)
	_meta = JSON.parse_string(FileAccess.get_file_as_string(CLIPES))
	_mundo()
	for c in (so if not so.is_empty() else NOVOS):
		_enfileirar(c)
	set_process(true)

func _mundo() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("#707b72")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#c8d0d8")
	env.ambient_light_energy = 0.75
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	var sol := DirectionalLight3D.new()
	sol.rotation_degrees = Vector3(-55, -60, 0)
	sol.shadow_enabled = true
	add_child(sol)
	var chao := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(30, 30)
	var mc := StandardMaterial3D.new()
	mc.albedo_color = Color("#3b4232")
	pm.material = mc
	chao.mesh = pm
	add_child(chao)
	# marca da origem (o clipe é no lugar: os pés não devem fugir dela) e uma linha a cada 0,5 m para a frente
	for i in range(-2, 5):
		var m := MeshInstance3D.new()
		var bm := BoxMesh.new()
		bm.size = Vector3(0.6 if i == 0 else 0.3, 0.004, 0.012)
		var mm := StandardMaterial3D.new()
		mm.albedo_color = Color("#e8d27a") if i == 0 else Color("#5a6350")
		bm.material = mm
		m.mesh = bm
		m.position = Vector3(0, 0.002, i * 0.5)
		add_child(m)
	_cam = Camera3D.new()
	_cam.fov = 34
	add_child(_cam)
	_cam.current = true
	var cl := CanvasLayer.new()
	add_child(cl)
	_rotulo = Label.new()
	_rotulo.position = Vector2(8, 6)
	_rotulo.add_theme_font_size_override("font_size", 18)
	_rotulo.add_theme_color_override("font_color", Color.WHITE)
	_rotulo.add_theme_color_override("font_outline_color", Color.BLACK)
	_rotulo.add_theme_constant_override("outline_size", 4)
	cl.add_child(_rotulo)

func _instantes(info: Dictionary) -> Array:
	var imp = info.get("impacto")
	if imp == null:
		return [0.0, 0.2, 0.4, 0.6, 0.8, 1.0]
	var i := float(imp)
	return [0.0, i * 0.55, i * 0.85, i, i + (1.0 - i) * 0.3, 1.0]

## `clipe@visual` escolhe o visual (a tira sai como anim-<visual>-<clipe>.png); mt* = morto, xx* = soldado
func _enfileirar(c: String) -> void:
	var vis: String = VISUAL.get(c, "soldado" if c.begins_with("xx") else ("morto" if c.begins_with("mt") else "heroi"))
	if "@" in c:
		vis = c.get_slice("@", 1)
		c = c.get_slice("@", 0)
	var info: Dictionary = _meta["visuais"][vis]["clipes"].get(c, {})
	if info.is_empty():
		push_error("clipe ausente em %s: %s" % [vis, c])
		return
	var us := _instantes(info)
	for v in VISTAS.size():
		for k in 6:
			_fila.append([vis, c, us[k], v, k, info.get("impacto") != null and k == 3, float(info["duracao"])])
	_fila.append([vis, c, -1.0, 0, 0, false, 0.0])   # grava a tira

func _process(_d: float) -> void:
	if _espera > 0:
		_espera -= 1
		if _espera == 0:
			_foto()
		return
	if _fila.is_empty():
		get_tree().quit()
		return
	_passo = _fila.pop_front()
	var vis: String = _passo[0]
	var c: String = _passo[1]
	if float(_passo[2]) < 0.0:
		var p := _pasta.path_join(("anim-%s.png" % c) if not vis.begins_with("morto") and (VISUAL.get(c, "") == vis or vis in ["heroi", "soldado"]) else ("anim-%s-%s.png" % [vis, c]))
		_tira.save_png(p)
		print("tira: ", p)
		_tira = null
		return
	if vis != _visual:
		if _ator:
			_ator.queue_free()
		_ator = (load("res://assets/personagens/%s.glb" % vis) as PackedScene).instantiate()
		add_child(_ator)
		_ap = _ator.find_children("*", "AnimationPlayer", true, false)[0]
		_visual = vis
	if c != _clipe or _tira == null:
		_clipe = c
		_tira = Image.create(W * 6, H * 2, false, Image.FORMAT_RGBA8)
	var u := float(_passo[2])
	var dur := float(_passo[6])
	_ap.play(c)
	_ap.seek(u * dur, true)
	_ap.speed_scale = 0.0
	var olho: Vector3 = VISTAS[int(_passo[3])]
	_cam.position = olho
	_cam.look_at(Vector3(0, 0.85, 0.35))
	_rotulo.text = "%s  u=%.2f  t=%.2fs%s" % [c, u, u * dur, "  IMPACTO" if _passo[5] else ""]
	_espera = 3

func _foto() -> void:
	var img := get_viewport().get_texture().get_image()
	img.convert(Image.FORMAT_RGBA8)
	if img.get_width() != W or img.get_height() != H:
		img.resize(W, H)
	if _passo[5]:
		for x in W:
			for y in [0, 1, 2, 3, H - 4, H - 3, H - 2, H - 1]:
				img.set_pixel(x, y, Color(0.85, 0.1, 0.1))
		for y in H:
			for x in [0, 1, 2, 3, W - 4, W - 3, W - 2, W - 1]:
				img.set_pixel(x, y, Color(0.85, 0.1, 0.1))
	_tira.blit_rect(img, Rect2i(0, 0, W, H), Vector2i(int(_passo[4]) * W, int(_passo[3]) * H))
