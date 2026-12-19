class_name AquecerShaders
extends Node3D
## Aquece os shaders no começo (plano-celular.md §3): no Android o driver GLES compila cada material na
## primeira vez em que ele é desenhado, e isso dá um tranco de 100–500 ms no meio da luta. Aqui, uma
## cópia de cada modelo que existe no mundo (um por visual) é desenhada por alguns quadros na frente
## da câmera, por baixo do cartão de abertura, e depois é apagada.

const QUADROS := 4

var _q := 0
var _camera: Camera3D

## `visuais` = lista de visual_id (VistaAtor.visual_de); `camera` = câmera do jogo.
func montar(visuais: Array, camera: Camera3D) -> void:
	_camera = camera
	var i := 0
	for vid in visuais:
		var ps: PackedScene = VistaAtor._cena(str(vid))
		if ps == null:
			continue
		var n: Node3D = ps.instantiate()
		# em fila, 3–6 m à frente da câmera (dentro do frustum; o cartão cobre a tela)
		n.position = Vector3((i % 6 - 2.5) * 0.9, -1.0, -4.0 - float(i / 6) * 1.2)
		add_child(n)
		i += 1
	print("aquecer: %d modelos" % i)

func _process(_dt: float) -> void:
	if _camera != null:
		global_transform = _camera.global_transform
	_q += 1
	if _q > QUADROS:
		queue_free()
