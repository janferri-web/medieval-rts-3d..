extends SceneTree
## Transforma a rocha esculpida (tools/cave/sculpt.py) em uma cena por regiao.
## Uso: godot --headless -s res://tools/cave/pack.gd -- <pasta do sculpt>
const SCENES := {"entrada": "Entrance", "gruta_solar": "SunlitGrotto", "mina": "AbandonedMine", "ametistas": "AmethystChamber", "prisao": "UndergroundPrison",
	"estalactitas": "StalactiteGallery", "ninho": "CreatureNest", "lago": "UndergroundLake", "santuario": "BossSanctuary"}
const TO := "res://scenes/cave/"


func _initialize() -> void:
	var dir: String = OS.get_cmdline_user_args()[0] + "/"
	DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(TO))
	var info: Dictionary = JSON.parse_string(FileAccess.get_file_as_string(dir + "info.json"))
	var sh := Shader.new()  # facetada: a forma da pedra se le sem textura
	sh.code = """shader_type spatial;
render_mode diffuse_burley, specular_disabled;
void vertex() { COLOR.rgb = pow(COLOR.rgb, vec3(2.2)); }
void fragment() {
	vec3 f = normalize(cross(dFdx(VERTEX), dFdy(VERTEX)));
	f *= sign(dot(f, VIEW));
	NORMAL = normalize(mix(NORMAL, f, 0.7));
	ALBEDO = COLOR.rgb;
	ROUGHNESS = 1.0;
}
"""
	var made := ShaderMaterial.new()
	made.shader = sh
	ResourceSaver.save(made, TO + "rock.tres")
	var mat: Material = load(TO + "rock.tres")
	var main := Node3D.new()
	main.name = "CaveMain"
	for id: String in SCENES:
		var raw := func(ext: String) -> PackedByteArray: return FileAccess.get_file_as_bytes(dir + id + "." + ext)
		var c := PackedColorArray()
		var cf: PackedFloat32Array = raw.call("c").to_float32_array()
		for i in range(0, cf.size(), 3):
			c.append(Color(cf[i], cf[i + 1], cf[i + 2]))
		var arr := []
		arr.resize(Mesh.ARRAY_MAX)
		arr[Mesh.ARRAY_VERTEX] = raw.call("v").to_vector3_array()
		arr[Mesh.ARRAY_NORMAL] = raw.call("n").to_vector3_array()
		arr[Mesh.ARRAY_COLOR] = c
		arr[Mesh.ARRAY_INDEX] = raw.call("i").to_int32_array()
		var mesh := ArrayMesh.new()
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr)
		mesh.surface_set_material(0, mat)
		var file: String = TO + SCENES[id]
		var shape := mesh.create_trimesh_shape()
		shape.backface_collision = true
		ResourceSaver.save(mesh, file + "_rock.res", ResourceSaver.FLAG_COMPRESS)
		ResourceSaver.save(shape, file + "_col.res", ResourceSaver.FLAG_COMPRESS)
		var node := Node3D.new()
		node.name = SCENES[id]
		var mi := MeshInstance3D.new()
		mi.name = "Rocha"
		mi.mesh = load(file + "_rock.res")
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_DOUBLE_SIDED
		var body := StaticBody3D.new()
		body.name = "Colisao"
		var cs := CollisionShape3D.new()
		cs.name = "Forma"
		cs.shape = load(file + "_col.res")
		node.add_child(mi)
		node.add_child(body)
		body.add_child(cs)
		for n: Node in [mi, body, cs]:
			n.owner = node
		var ps := PackedScene.new()
		ps.pack(node)
		ResourceSaver.save(ps, file + ".tscn")
		var inst: Node = (load(file + ".tscn") as PackedScene).instantiate(PackedScene.GEN_EDIT_STATE_INSTANCE)
		main.add_child(inst)
		inst.owner = main
		node.free()
	var all := PackedScene.new()
	all.pack(main)
	ResourceSaver.save(all, TO + "CaveMain.tscn")
	main.free()
	for n: String in ["floor", "air"]:
		var im := Image.create_from_data(int(info["_grid"][2]), int(info["_grid"][3]), false, Image.FORMAT_RF, FileAccess.get_file_as_bytes(dir + n + ".f"))
		ResourceSaver.save(im, TO + n + ".res", ResourceSaver.FLAG_COMPRESS)
	var who := Image.create_from_data(int(info["_grid"][2]), int(info["_grid"][3]), false, Image.FORMAT_R8, FileAccess.get_file_as_bytes(dir + "region.b"))
	ResourceSaver.save(who, TO + "region.res", ResourceSaver.FLAG_COMPRESS)
	print("pronto")
	quit()
