class_name FxWarmup
extends Node3D
## Prepara os efeitos antes de jogar. Na primeira vez que um efeito aparece, o
## celular precisa montar o shader dele, e isso trava a tela. Aqui todos
## aparecem por alguns quadros atras de uma tela preta, ao abrir a cena.
## Os materiais ficam guardados: se o ultimo some, o motor descarta o shader e
## a travada voltaria no uso seguinte.

const FRAMES := 8

static var _keep: Dictionary = {}

var game: Game
var cover: ColorRect


func _ready() -> void:
	WindCyclone.WindSound.prepare()
	_spawn_all()
	for i in FRAMES:
		Diary.mark("desenhando a imagem %d" % (i + 1))
		_collect(self)
		await get_tree().process_frame
	WindCyclone.WindSound.finish()
	Diary.mark("jogando em " + SaveGame.PLACES.get(Game.map, "?"))
	for c in get_children():
		c.queue_free()
	if Loading.on:
		Loading.on.close()
	var tw := create_tween()
	tw.tween_property(cover, "color:a", 0.0, 0.35)
	tw.tween_callback(cover.queue_free)
	tw.tween_callback(queue_free)


func _spawn_all() -> void:
	var p := game.player.global_position
	var f := game.player.forward()
	var at := p + f * 1.5 + Vector3.UP
	for k in ["spark", "dust", "cut", "glint"]:
		FxBurst.spawn(self, k, at, Color(1, 0.8, 0.5, 0.5))
	var cyc := WindCyclone.spawn(self, p + f * 2.0, f, game.player, [])
	cyc.sound.stop()
	var ch := WindCyclone.Charge.new()
	ch.player = game.player
	add_child(ch)
	WindBlade.fire(self, at, f, 1.0, [])
	var w := EnergyWave.new()
	w.setup(at, f, 1.0, 1.0, [])
	add_child(w)
	Thrown.blood(self, at, f, 2)
	if not game.villagers.is_empty():  # tecnicas de agua dos duelos
		var fog := WaterArts.Mist.new()
		fog.position = p
		add_child(fog)
		var ring := WaterArts.pool(0.5)
		ring.position = at
		add_child(ring)
		var bell := WaterArts.bell()
		bell.position = p
		add_child(bell)
		WaterArts.splash(self, at, 0.5)
		for shape: String in [WaterArts.EEL_SHAPE, WaterArts.FLESH_SHAPE]:
			var wave := WaterArts.bell()
			wave.material_override = WaterArts.water(shape)
			wave.position = p
			add_child(wave)
	for id: String in Throwables.ORDER:
		var path := Throwables.DIR + id + ".glb"
		_keep[path] = load(path)
		var th := Thrown.launch(self, id, Transform3D(Basis.IDENTITY, at), f * 0.1, [])
		th.gravity = 0.0


func _collect(n: Node) -> void:
	for c in n.get_children():
		var mats: Array = []
		var mesh: Mesh = null
		if c is GeometryInstance3D:
			mats.append(c.material_override)
		if c is MeshInstance3D:
			mesh = c.mesh
		elif c is MultiMeshInstance3D:
			mesh = c.multimesh.mesh
		elif c is CPUParticles3D:
			mesh = c.mesh
		if mesh:
			for i in mesh.get_surface_count():
				mats.append(mesh.surface_get_material(i))
		for m in mats:
			if m:
				_keep[_key(m)] = m
		_collect(c)


## Um material de cada tipo basta (as cores nao mudam o shader).
func _key(m: Material) -> String:
	if m is ShaderMaterial:
		return str(m.shader.get_rid())
	var b := m as BaseMaterial3D
	return str([b.shading_mode, b.transparency, b.blend_mode, b.cull_mode, b.billboard_mode, b.no_depth_test,
		b.vertex_color_use_as_albedo, b.billboard_keep_scale, b.rim_enabled, b.emission_enabled, b.normal_enabled,
		b.albedo_texture != null])
