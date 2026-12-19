extends SceneTree
## Ferramenta da direção: carrega medir_m1.gd (fora do res://) como cena principal.
##   xvfb-run -a -s "-screen 0 1280x720x24" godot --rendering-driver opengl3 \
##     --rendering-method gl_compatibility --resolution 1280x720 --path lamina-godot \
##     -s "$PWD/production/direcao/ferramentas/rodar_medicao.gd" -- <saida> <seg> <celular 0|1>
func _initialize() -> void:
	var aqui: String = get_script().resource_path.get_base_dir()
	var s = load(aqui.path_join("medir_m1.gd"))
	var n := Node3D.new()
	n.set_script(s)
	root.add_child(n)
