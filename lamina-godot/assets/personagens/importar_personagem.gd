@tool
extends EditorScenePostImport
## Pós-importação dos personagens exportados do navegador (tools/exportar-personagens.cjs):
## - o glTF não diz quais clipes são laços: vem de clipes.json (`loop`);
## - as animações são comprimidas (Animation.compress) para caber no APK;
## - o visual com `fantasma: true` (mestre) recebe o shader fantasma.gdshader;
## - níveis de detalhe (B1, coroas/src/lamina/exportar/fundir.js): `corpo` até lod.distancias[0] m,
##   `corpo_lod1` até lod.distancias[1] m, `corpo_lod2` além — visibility_range (sem esmaecer; a margem
##   de 1 m é a histerese). Só a malha à vista é desenhada e deformada pelo esqueleto.

func _post_import(scene: Node) -> Object:
	var txt := FileAccess.get_file_as_string("res://assets/personagens/clipes.json")
	var meta = JSON.parse_string(txt) if txt != "" else null
	var id := get_source_file().get_file().get_basename()
	var clips: Dictionary = {}
	var fantasma := false
	var lod: Dictionary = {}
	if meta is Dictionary and meta.get("visuais", {}).has(id):
		clips = meta["visuais"][id].get("clipes", {})
		fantasma = meta["visuais"][id].get("fantasma", false)
		lod = meta["visuais"][id].get("lod", {})
	_niveis(scene, lod.get("distancias", []))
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

## corpo / corpo_lod1 / corpo_lod2 por distância (sem níveis no GLB, nada muda)
const MARGEM_LOD := 1.0

func _niveis(scene: Node, d: Array) -> void:
	if d.size() < 2:
		return
	var a := float(d[0])
	var b := float(d[1])
	for mi in scene.find_children("corpo*", "MeshInstance3D", true, false):
		var g := mi as GeometryInstance3D
		match String(mi.name):
			"corpo":
				g.visibility_range_end = a
				g.visibility_range_end_margin = MARGEM_LOD
			"corpo_lod1":
				g.visibility_range_begin = a
				g.visibility_range_begin_margin = MARGEM_LOD
				g.visibility_range_end = b
				g.visibility_range_end_margin = MARGEM_LOD
			"corpo_lod2":
				g.visibility_range_begin = b
				g.visibility_range_begin_margin = MARGEM_LOD
