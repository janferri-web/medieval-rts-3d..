extends SceneTree
## Refaz assets/duelos/agua_ruido.res (o ruido de toda a agua dos duelos).
## Uso: godot --headless -s res://tests/duelos/ruido_bake.gd


## Em 8 bits o relevo sai em degraus: nasce maior e encolhe ja com casas decimais.
func smooth(f: FastNoiseLite) -> Image:
	f.frequency *= 0.25
	var img := f.get_seamless_image(512, 512)
	img.convert(Image.FORMAT_RF)
	img.shrink_x2()
	img.shrink_x2()
	return img


func _initialize() -> void:
	var f := FastNoiseLite.new()
	f.noise_type = FastNoiseLite.TYPE_SIMPLEX_SMOOTH
	f.fractal_octaves = 4
	f.seed = 0
	f.frequency = 0.022
	var a := smooth(f)
	f.seed = 7
	f.frequency = 0.045
	var b := smooth(f)
	var img := Image.create(128, 128, false, Image.FORMAT_RGH)
	for y in 128:
		for x in 128:
			img.set_pixel(x, y, Color(a.get_pixel(x, y).r, b.get_pixel(x, y).r, 0.0))
	img.generate_mipmaps()
	print("gravado ", ResourceSaver.save(ImageTexture.create_from_image(img), "res://assets/duelos/agua_ruido.res", ResourceSaver.FLAG_COMPRESS))
	quit()
