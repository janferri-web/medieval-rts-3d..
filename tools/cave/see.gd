extends SceneTree
## Calcula, para cada quadrado de 4 m da caverna, quais regioes a camera pode
## ver dali (raios em todas as direcoes contra a rocha). O jogo usa a tabela
## para nao desenhar os saloes escondidos. Rodar depois de pack.gd:
## 4 partes juntas: godot --headless -s res://tools/cave/see.gd -- <pasta> 0  (e 1, 2, 3)
## e no fim:        godot --headless -s res://tools/cave/see.gd -- <pasta> junta
const PARTS := 4
const TO := "res://scenes/cave/"
const RAYS := 700
const AIMED := 160  # raios mirados em cada regiao ainda nao vista (acha frestas distantes)
var masks: Dictionary = {}


func _initialize() -> void:
	run()


func run() -> void:
	var dir := OS.get_cmdline_user_args()[0]
	var job := OS.get_cmdline_user_args()[1]
	if job == "junta":
		for k in PARTS:
			var part: Dictionary = str_to_var(FileAccess.get_file_as_string("%s/see_%d.txt" % [dir, k]))
			masks.merge(part)
		join()
		return
	var main: Node3D = load(TO + "CaveMain.tscn").instantiate()
	root.add_child(main)
	for i in main.get_child_count():
		main.get_child(i).get_node("Colisao").set_meta("r", i)
	var points: Array[PackedVector3Array] = []
	for i in main.get_child_count():
		points.append((main.get_child(i).get_node("Rocha") as MeshInstance3D).mesh.surface_get_arrays(0)[Mesh.ARRAY_VERTEX])
	await physics_frame
	await physics_frame
	var space := main.get_world_3d().direct_space_state
	var floor_h := (load(TO + "floor.res") as Image)
	var air := (load(TO + "air.res") as Image)
	var gx := ceili(floor_h.get_width() / 2.0)
	var gz := ceili(floor_h.get_height() / 2.0)
	var rng := RandomNumberGenerator.new()
	rng.seed = 5
	var q := PhysicsRayQueryParameters3D.new()
	for j in range(int(job), gz, PARTS):
		for i in gx:
			var m := 0
			for a: Vector2i in [Vector2i(0, 0), Vector2i(1, 0), Vector2i(0, 1), Vector2i(1, 1)]:
				var px := i * 2 + a.x
				var pz := j * 2 + a.y
				if px >= floor_h.get_width() or pz >= floor_h.get_height() or air.get_pixel(px, pz).r > -0.3:
					continue
				var fy := maxf(floor_h.get_pixel(px, pz).r, 0.0)
				for h: float in [0.6, 2.2, 4.2, 7.0]:
					q.from = Vector3(Caverna.OX + px * 2.0, fy + h, Caverna.OZ + pz * 2.0)
					q.to = q.from - Vector3.UP * 60.0
					var down := space.intersect_ray(q)
					if down.is_empty() or absf(down["position"].y - floor_h.get_pixel(px, pz).r) > 1.5:
						continue  # dentro da pedra, ou acima do teto
					var under := PhysicsRayQueryParameters3D.create(down["position"] - Vector3.UP * 0.05, down["position"] - Vector3.UP * 60.0)
					if space.intersect_ray(under):
						continue  # aquilo era o teto: abaixo dele ainda ha ar
					var spin := Basis(Vector3(rng.randfn(), rng.randfn(), rng.randfn()).normalized(), rng.randf() * TAU)
					for k in RAYS:
						var y := 1.0 - 2.0 * (k + 0.5) / RAYS
						var t := k * 2.399963
						q.to = q.from + spin * Vector3(cos(t) * sqrt(1.0 - y * y), y, sin(t) * sqrt(1.0 - y * y)) * 300.0
						var hit := space.intersect_ray(q)
						if hit:
							m |= 1 << int(hit["collider"].get_meta("r"))
					for r in 9:
						var list := points[r]
						for k in AIMED:
							if (m >> r) & 1:
								break
							q.to = list[rng.randi() % list.size()]
							q.to += (q.to - q.from).normalized() * 0.5
							var hit := space.intersect_ray(q)
							if hit:
								m |= 1 << int(hit["collider"].get_meta("r"))
			masks[Vector2i(i, j)] = m
	FileAccess.open("%s/see_%s.txt" % [dir, job], FileAccess.WRITE).store_string(var_to_str(masks))
	print("parte ", job)
	quit()


func join() -> void:
	var floor_h := load(TO + "floor.res") as Image
	var gx := ceili(floor_h.get_width() / 2.0)
	var gz := ceili(floor_h.get_height() / 2.0)
	# folga: vale tambem o que se ve dos quadrados vizinhos
	var im := Image.create(gx, gz, false, Image.FORMAT_RF)
	var seen := 0
	var cells := 0
	for j in gz:
		for i in gx:
			var m := 0
			for a in range(-1, 2):
				for b in range(-1, 2):
					m |= int(masks.get(Vector2i(i + a, j + b), 0))
			im.set_pixel(i, j, Color(m, 0, 0))
			if masks[Vector2i(i, j)]:
				cells += 1
				for r in 9:
					seen += (m >> r) & 1
	ResourceSaver.save(im, TO + "see.res", ResourceSaver.FLAG_COMPRESS)
	print("quadrados: %d, regioes visiveis em media: %.1f de 9" % [cells, float(seen) / cells])
	quit()
