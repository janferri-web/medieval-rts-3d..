extends SceneTree
## Fotos das telas de salvar: godot -s res://tests/salvar_shots.gd -- <pasta>
var out := ""


func snap(n: String) -> void:
	for i in 45:
		await process_frame
	root.get_texture().get_image().save_png("%s/%s.png" % [out, n])


func _initialize() -> void:
	out = OS.get_cmdline_user_args()[0]
	SaveGame.path = "user://foto_jogo.json"
	root.disable_3d = true
	Game.fresh()
	Game.map = "abrigo"
	Game.played = 4830.0
	change_scene_to_file("res://scenes/main.tscn")
	await process_frame
	for i in 45:
		await process_frame
	var g := current_scene as Game
	g._toggle_inventory()
	g.inv_panel.show_tab("salvar")
	await snap("1_antes")
	(g.inv_panel.find_child("Salvar", true, false) as Button).pressed.emit()
	await snap("2_salvo")
	paused = false
	change_scene_to_file("res://scenes/inicio.tscn")
	await snap("3_inicio")
	print("fundo ", (current_scene.find_child("ModoTeste", true, false) as Button).get_global_rect().end.y, " de ", root.get_visible_rect().size.y)
	DirAccess.remove_absolute(SaveGame.path)
	change_scene_to_file("res://scenes/inicio.tscn")
	await snap("4_inicio_sem_salvo")
	for e in ["", ".antes"]:
		if FileAccess.file_exists(SaveGame.path + e):
			DirAccess.remove_absolute(SaveGame.path + e)
	quit()
