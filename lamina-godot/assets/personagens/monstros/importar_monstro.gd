@tool
extends EditorScenePostImport
## Pós-importação dos monstros da Missão 1 (tools/exportar-personagens.cjs --monstros):
## o glTF não diz quais clipes são laços — vem de monstros/clipes.json (`loop`); as animações
## são comprimidas (Animation.compress) para caber no APK.

func _post_import(scene: Node) -> Object:
	var txt := FileAccess.get_file_as_string("res://assets/personagens/monstros/clipes.json")
	var meta = JSON.parse_string(txt) if txt != "" else null
	var id := get_source_file().get_file().get_basename()
	var clips: Dictionary = {}
	if meta is Dictionary and meta.get("visuais", {}).has(id):
		clips = meta["visuais"][id].get("clipes", {})
	for ap in scene.find_children("*", "AnimationPlayer", true, false):
		for lib_name in ap.get_animation_library_list():
			var lib: AnimationLibrary = ap.get_animation_library(lib_name)
			for n in lib.get_animation_list():
				var a: Animation = lib.get_animation(n)
				if clips.has(n):
					a.loop_mode = Animation.LOOP_LINEAR if clips[n].get("loop", false) else Animation.LOOP_NONE
				if n != "RESET":
					a.compress()
	return scene
