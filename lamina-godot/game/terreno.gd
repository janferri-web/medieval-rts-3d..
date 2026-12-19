class_name TerrenoRegiao
extends RefCounted
## Monta o chão da região no Terrain3D a partir dos dados exportados (`data/<regiao>/altura.f32`).
##
## O relevo é a mesma grade de 1 m que a simulação usa. O Terrain3D só aceita importar em posições
## alinhadas às regiões dele (256 m), então a grade é colocada dentro de uma imagem maior, alinhada,
## com as bordas estendidas (o que sobra fica fora da área jogável).

const TAMANHO_REGIAO := 256

## Lê um arquivo binário de floats (Float32 LE).
static func ler_f32(caminho: String) -> PackedFloat32Array:
	var f := FileAccess.open(caminho, FileAccess.READ)
	if f == null:
		push_error("terreno: não abriu %s" % caminho)
		return PackedFloat32Array()
	return f.get_buffer(f.get_length()).to_float32_array()

## Cria o nó Terrain3D com o relevo. `info` = regiao.json["terreno"]; `pasta` = res://data/<regiao>.
## `texturas` = Array de Dictionary { albedo: Texture2D, normal: Texture2D (ou null), escala: float,
## cor: Color (tinta da camada, opcional) }. `controle`/`cor` = mapas do Terrain3D já alinhados à grade
## das regiões (assets/cenario/terreno/t3d_controle.u32 e t3d_cor.png), ou null.
static func criar(info: Dictionary, pasta: String, texturas: Array = [], controle: Image = null, cor: Image = null) -> Node3D:
	var nx: int = int(info.nx)
	var nz: int = int(info.nz)
	var x0: float = float(info.x0)
	var z0: float = float(info.z0)
	var H := ler_f32(pasta.path_join(str(info.get("altura", "altura.f32"))))
	var t: Node3D = ClassDB.instantiate("Terrain3D")
	t.name = "Terreno"
	t.set("region_size", TAMANHO_REGIAO)
	t.set("vertex_spacing", 1.0)
	# canto alinhado às regiões do Terrain3D
	var ax := floori(x0 / TAMANHO_REGIAO) * TAMANHO_REGIAO
	var az := floori(z0 / TAMANHO_REGIAO) * TAMANHO_REGIAO
	var bx := ceili((x0 + nx - 1) / TAMANHO_REGIAO) * TAMANHO_REGIAO
	var bz := ceili((z0 + nz - 1) / TAMANHO_REGIAO) * TAMANHO_REGIAO
	var w := bx - ax
	var h := bz - az
	var img := Image.create_empty(w, h, false, Image.FORMAT_RF)
	var ox := int(x0) - ax
	var oz := int(z0) - az
	for j in h:
		var jj := clampi(j - oz, 0, nz - 1)
		for i in w:
			var ii := clampi(i - ox, 0, nx - 1)
			img.set_pixel(i, j, Color(H[jj * nx + ii], 0, 0))
	var imgs: Array[Image] = [img, controle, cor]
	if controle != null and (controle.get_width() != w or controle.get_height() != h):
		push_warning("terreno: mapa de controle com tamanho diferente (%dx%d, esperado %dx%d)" % [controle.get_width(), controle.get_height(), w, h])
	# material e texturas
	var mat: Resource = ClassDB.instantiate("Terrain3DMaterial")
	t.set("material", mat)
	var assets: Resource = ClassDB.instantiate("Terrain3DAssets")
	var lista: Array = []
	for k in texturas.size():
		var d: Dictionary = texturas[k]
		var ta: Resource = ClassDB.instantiate("Terrain3DTextureAsset")
		ta.set("name", d.get("nome", "t%d" % k))
		ta.set("id", k)
		ta.set("albedo_texture", d.albedo)
		if d.get("normal") != null:
			ta.set("normal_texture", d.normal)
		ta.set("uv_scale", d.get("escala", 0.1))
		# quebra a repetição da textura (Terrain3D 1.1: rotação e deslocamento por célula)
		ta.set("detiling_rotation", float(d.get("detiling_rotacao", 0.25)))
		ta.set("detiling_shift", float(d.get("detiling_desloc", 0.15)))
		if d.has("cor"):
			ta.set("albedo_color", d.cor)
		lista.append(ta)
	assets.set("texture_list", lista)
	t.set("assets", assets)
	t.set_meta("importar", {"imagens": imgs, "posicao": Vector3(ax, 0, az)})
	return t

## Depois de entrar na árvore (o Terrain3D cria os dados no `_ready`), importa o relevo.
static func importar(t: Node3D) -> void:
	var m: Dictionary = t.get_meta("importar")
	var data: Object = t.get("data")
	data.call("import_images", m.imagens, m.posicao, 0.0, 1.0)
	var col: Object = t.get("collision")
	if col != null:
		col.set("mode", 3)  # FULL_GAME: colisão do chão inteiro (câmera, objetos, navegação)
