@tool
extends EditorScenePostImport
## Pós-importação dos personagens exportados do navegador (tools/exportar-personagens.cjs):
## - o glTF não diz quais clipes são laços: vem de clipes.json (`loop`);
## - as animações são comprimidas (Animation.compress) para caber no APK;
## - o visual com `fantasma: true` (mestre) recebe o shader fantasma.gdshader.

func _post_import(scene: Node) -> Object:
	var txt := FileAccess.get_file_as_string("res://assets/personagens/clipes.json")
	var meta = JSON.parse_string(txt) if txt != "" else null
	var id := get_source_file().get_file().get_basename()
	var clips: Dictionary = {}
	var fantasma := false
	if meta is Dictionary and meta.get("visuais", {}).has(id):
		clips = meta["visuais"][id].get("clipes", {})
		fantasma = meta["visuais"][id].get("fantasma", false)
	if fantasma:
		# mestre: corpo, peças e arma com o shader fantasma (o glTF só leva uma aproximação PBR)
		var mat := ShaderMaterial.new()
		mat.shader = load("res://assets/personagens/fantasma.gdshader")
		for mi in scene.find_children("*", "MeshInstance3D", true, false):
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			for i in mi.mesh.get_surface_count():
				mi.mesh.surface_set_material(i, mat)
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
