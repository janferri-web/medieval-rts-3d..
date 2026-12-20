extends SceneTree
## Renderiza o icone do app (cavaleiro de frente com luz de fogueira).
## Rodar com tela: godot -s res://tests/make_icon.gd --resolution 720x720

func _init() -> void:
	_run.call_deferred()


func _run() -> void:
	var main = load("res://scenes/main.tscn").instantiate()
	root.add_child(main)
	for i in 20:
		await process_frame
	main.hud.visible = false
	main.touch.get_parent().visible = false
	var p = main.player
	p.global_position = main.level.player_start
	p.facing = 0.0
	var cam := Camera3D.new()
	main.add_child(cam)
	cam.fov = 38.0
	var head: Vector3 = p.global_position + Vector3(0, 1.55, 0)
	cam.global_position = head + Vector3(0.9, 0.25, 4.2)
	cam.look_at(head, Vector3.UP)
	cam.current = true
	var l := OmniLight3D.new()
	l.light_color = Color(1.0, 0.6, 0.3)
	l.light_energy = 4.0
	l.omni_range = 7.0
	main.add_child(l)
	l.global_position = head + Vector3(-1.6, 0.6, 2.2)
	var rim := OmniLight3D.new()
	rim.light_color = Color(0.5, 0.6, 1.0)
	rim.light_energy = 3.0
	rim.omni_range = 6.0
	main.add_child(rim)
	rim.global_position = head + Vector3(1.5, 1.2, -1.5)
	p.model.play("Idle_Combat" if p.model.has("Idle_Combat") else "2H_Melee_Idle", 0.0)
	for i in 40:
		await process_frame
	var img := root.get_viewport().get_texture().get_image()
	var s: int = min(img.get_width(), img.get_height())
	img = img.get_region(Rect2i((img.get_width() - s) / 2, (img.get_height() - s) / 2, s, s))
	img.convert(Image.FORMAT_RGBA8)
	var big := img.duplicate()
	big.resize(512, 512, Image.INTERPOLATE_LANCZOS)
	big.save_png("res://icon.png")
	var m := img.duplicate()
	m.resize(192, 192, Image.INTERPOLATE_LANCZOS)
	m.save_png("res://android/icon_192.png")
	var fg := img.duplicate()
	fg.resize(432, 432, Image.INTERPOLATE_LANCZOS)
	fg.save_png("res://android/icon_foreground_432.png")
	var bg := Image.create(432, 432, false, Image.FORMAT_RGBA8)
	bg.fill(Color(0.05, 0.03, 0.03))
	bg.save_png("res://android/icon_background_432.png")
	print("icone gerado")
	quit()
