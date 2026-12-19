extends Node3D
## Folhas de conferência dos personagens da Missão 1 (monstros novos e variações dos rivais).
## Não usa game/**: carrega os GLBs, aplica data/visual_rivais.json com visual_rival.gd e fotografa.
##   xvfb-run -a godot --rendering-driver opengl3 --rendering-method gl_compatibility \
##     --resolution 1600x900 --path lamina-godot res://tools/visual_rivais/captura.tscn [-- pasta]
## Saída (pasta padrão production/qa/evidence): m1-personagens-{monstros,rivais,rivais-costas,
## candidatos,detalhe,bases,mordida,investida,urso,aranha,centopeia,cobra}.png

const VR := preload("res://tools/visual_rivais/visual_rival.gd")
const MONSTROS := "res://assets/personagens/monstros/"
const RIVAIS := ["rv.jun", "rv.akane", "rv.daigo", "rv.reiko", "rv.tetsu", "rv.mizuchi", "rv.sango", "rv.ren", "rv.gorou", "rv.hotaru"]

var _pasta := ""
var _cam: Camera3D
var _palco: Node3D
var _fila: Array = []   # [nome, Callable que monta o palco e põe a câmera]
var _espera := 0
var _atual := ""

func _ready() -> void:
	for s in OS.get_cmdline_user_args():
		if s.begins_with("/"):
			_pasta = s
	if _pasta == "":
		_pasta = ProjectSettings.globalize_path("res://").path_join("../production/qa/evidence").simplify_path()
	DirAccess.make_dir_recursive_absolute(_pasta)
	_mundo()
	_fila = [
		["bases", _bases],
		["monstros", _monstros],
		["rivais", _rivais.bind(false)],
		["rivais-costas", _rivais.bind(true)],
		["candidatos", _candidatos],
		["detalhe", _detalhe],
		["mordida", _quadros.bind("lobo", "loBite", [0.0, 0.25, 0.4, 0.5, 0.7], Vector3(4.2, 1.4, 1.2))],
		["investida", _quadros.bind("javali", "jvChargePrep", [0.1, 0.35], Vector3(5.5, 1.8, 1.6), "jvCharge", [0.0, 0.3, 0.6], "jvCrash", [0.12])],
		["urso", _quadros.bind("urso", "urSwipe", [0.3, 0.48], Vector3(6.5, 2.4, 1.8), "urRoar", [0.25, 0.5], "urDeath", [1.0])],
		["aranha", _quadros.bind("aranha", "ahDescend", [0.2, 0.6, 0.9], Vector3(9.0, 2.6, 3.0), "ahLunge", [0.3, 0.5], "ahSpit", [0.45])],
		["centopeia", _quadros.bind("centopeia", "cpSlither", [0.0], Vector3(12.0, 3.5, 1.6), "cpRear", [0.5], "cpCharge", [0.3], "cpBite", [0.45])],
		["cobra", _quadros.bind("cobra", "cbHidden", [0.0], Vector3(1.0, 3.2, 0.1), "cbStrike", [0.25, 0.4], "cbSlither", [0.25], "cbDeath", [1.0])],
	]
	_proxima()

func _mundo() -> void:
	var env := Environment.new()
	env.background_mode = Environment.BG_COLOR
	env.background_color = Color("#6f7a70")
	env.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
	env.ambient_light_color = Color("#c8d0d8")
	env.ambient_light_energy = 0.7
	env.tonemap_mode = Environment.TONE_MAPPER_FILMIC
	var we := WorldEnvironment.new()
	we.environment = env
	add_child(we)
	var sol := DirectionalLight3D.new()
	sol.rotation_degrees = Vector3(-50, 30, 0)
	sol.light_energy = 1.0
	sol.shadow_enabled = true
	add_child(sol)
	var chao := MeshInstance3D.new()
	var pm := PlaneMesh.new()
	pm.size = Vector2(60, 60)
	var mc := StandardMaterial3D.new()
	mc.albedo_color = Color("#3b4232")
	mc.roughness = 1.0
	pm.material = mc
	chao.mesh = pm
	add_child(chao)
	_cam = Camera3D.new()
	_cam.fov = 32
	add_child(_cam)
	_cam.current = true

func _proxima() -> void:
	if _palco:
		_palco.queue_free()
	if _fila.is_empty():
		get_tree().quit()
		return
	var f: Array = _fila.pop_front()
	_atual = f[0]
	_palco = Node3D.new()
	add_child(_palco)
	f[1].call()
	_espera = 12

func _process(_d: float) -> void:
	if _atual == "":
		return
	_espera -= 1
	if _espera == 0:
		var img := get_viewport().get_texture().get_image()
		var p := _pasta.path_join("m1-personagens-%s.png" % _atual)
		img.save_png(p)
		print("captura: ", p)
		_proxima()

# ------------------------------------------------------------------------------ montagem
func _instancia(glb: String, pos: Vector3, yaw := 0.0) -> Node3D:
	var n: Node3D = (load(glb) as PackedScene).instantiate()
	n.position = pos
	n.rotation.y = yaw
	_palco.add_child(n)
	return n

func _tocar(n: Node, nome: String, t: float) -> void:
	var ap: AnimationPlayer = n.find_children("*", "AnimationPlayer", true, false)[0]
	if not ap.has_animation(nome):
		push_warning("sem clipe " + nome)
		return
	ap.play(nome)
	ap.seek(t, true)
	ap.speed_scale = 0.0

func _ocioso(n: Node) -> void:
	var ap: AnimationPlayer = n.find_children("*", "AnimationPlayer", true, false)[0]
	for a in ap.get_animation_list():
		if a.ends_with("Idle") or a.ends_with("Hidden"):
			_tocar(n, a, 0.3)
			return

func _olhar(pos: Vector3, alvo: Vector3) -> void:
	_cam.global_position = pos
	_cam.look_at(alvo, Vector3.UP)

func _rotulo(txt: String, pos: Vector3, tam := 64) -> void:
	var l := Label3D.new()
	l.text = txt
	l.font_size = tam
	l.pixel_size = 0.004
	l.billboard = BaseMaterial3D.BILLBOARD_ENABLED
	l.outline_size = 10
	l.position = pos
	_palco.add_child(l)

func _monstros() -> void:
	var xs := {"lobo": -5.6, "javali": -3.3, "urso": -0.6, "aranha": 2.4, "centopeia": 5.2, "cobra": 7.2}
	for id in xs:
		var n := _instancia(MONSTROS + id + ".glb", Vector3(xs[id], 0, 0), deg_to_rad(35.0))
		_ocioso(n)
		_rotulo(id, Vector3(xs[id], 2.0 if id != "cobra" else 0.7, 0))
	_olhar(Vector3(0.8, 3.4, 13.5), Vector3(0.8, 0.7, 0))

## modelos base sem variação (referência do antes)
func _bases() -> void:
	var ms: Array = VR.dados()["modelos"].keys()
	for i in ms.size():
		var x := -6.75 + i * 1.5
		var n := _instancia("res://assets/personagens/%s.glb" % ms[i], Vector3(x, 0, 0))
		_ocioso(n)
		_rotulo(ms[i], Vector3(x, 2.25, 0), 48)
	_olhar(Vector3(0, 1.8, 14.5), Vector3(0, 1.05, 0))

func _rivais(costas: bool) -> void:
	for i in RIVAIS.size():
		var id: String = RIVAIS[i]
		var d := VR.definicao(id)
		var x := -6.75 + i * 1.5
		var n := _instancia("res://assets/personagens/%s.glb" % d["modelo"], Vector3(x, 0, 0), PI if costas else 0.0)
		VR.aplicar(n, d)
		_ocioso(n)
		_rotulo(id.trim_prefix("rv."), Vector3(x, 2.25, 0), 56)
	_olhar(Vector3(0, 1.8, 14.5), Vector3(0, 1.05, 0))

## de perto: Gorou (escudo), Ren (lanterna), Tetsu (jinbaori e chapéu), Akane (máscara), três-quartos
func _detalhe() -> void:
	var ids := ["rv.gorou", "rv.ren", "rv.tetsu", "rv.akane", "rv.hotaru"]
	for i in ids.size():
		var d := VR.definicao(ids[i])
		var x := -3.2 + i * 1.6
		var n := _instancia("res://assets/personagens/%s.glb" % d["modelo"], Vector3(x, 0, 0), deg_to_rad(25.0 if i % 2 == 0 else 155.0))
		VR.aplicar(n, d)
		_ocioso(n)
		_rotulo(ids[i].trim_prefix("rv."), Vector3(x, 2.2, 0), 48)
	_olhar(Vector3(0, 1.6, 7.6), Vector3(0, 1.1, 0))

func _candidatos() -> void:
	var clas: Array = VR.dados()["candidatos"].keys()
	var k := 0
	for c in clas:
		var cla: String = c.trim_prefix("cd.")
		var vs: Array = VR.dados()["candidatos"][c]
		for j in vs.size():
			var v: Dictionary = vs[j]
			var d := VR._resolver(v, cla, {}, v.get("inverter", false), v.get("tom", 1.0))
			var col := k % 10
			var lin := k / 10
			var pos := Vector3(-6.75 + col * 1.5, 0, -lin * 2.6)
			# fileiras alternam frente/costas para mostrar os dois lados do brasão
			var n := _instancia("res://assets/personagens/%s.glb" % d["modelo"], pos, 0.0 if (k % 2 == 0) else PI)
			VR.aplicar(n, d)
			_ocioso(n)
			_rotulo(cla, pos + Vector3(0, 2.2, 0), 48)
			k += 1
	_olhar(Vector3(0, 6.5, 14.0), Vector3(0, 0.2, -2.8))

## tira de quadros: pares (clipe, [u…]) depois do id; dist = afastamento da câmera
func _quadros(id: String, c1: String, u1: Array, cam: Vector3, c2 := "", u2 := [], c3 := "", u3 := [], c4 := "", u4 := []) -> void:
	var lista := []
	for par in [[c1, u1], [c2, u2], [c3, u3], [c4, u4]]:
		for u in par[1]:
			lista.append([par[0], u])
	var meta: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(MONSTROS + "clipes.json"))["visuais"][id]
	var passo: float = maxf(meta["comprimento"], meta["largura"]) * (1.05 if meta["comprimento"] > 3.0 else 0.75) + 0.3
	var w := passo * (lista.size() - 1)
	for i in lista.size():
		var x := -w * 0.5 + i * passo
		var n := _instancia(MONSTROS + id + ".glb", Vector3(x, 0, 0), deg_to_rad(90.0))
		var dur: float = meta["clipes"][lista[i][0]]["duracao"]
		_tocar(n, lista[i][0], dur * float(lista[i][1]) * 0.999)
		_rotulo("%s %d%%" % [lista[i][0], int(lista[i][1] * 100)], Vector3(x, meta["altura"] + 0.35 * cam.y / 1.4, 0), 40)
	var dist := maxf(cam.x, w * 1.05 + 1.0)
	if cam.y > 2.0 * cam.x:  # vista de cima (cobra)
		dist = w * 0.55 + 0.8
	_olhar(Vector3(0, cam.y, dist), Vector3(0, cam.z * 0.5, 0))
