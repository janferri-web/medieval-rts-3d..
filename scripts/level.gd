extends Node3D
## Constroi o mapa a partir de uma grade de texto (cada celula = 4 m).
## Pisos e paredes viram MultiMesh por regiao (poucas chamadas de desenho no celular).

const FX = preload("res://scripts/fx.gd")
const Breakable = preload("res://scripts/breakable.gd")

const CELL := 4.0
const D := "res://assets/dungeon/"

# Legenda:
#  #  vazio/parede      .  piso de pedra    ,  piso de terra
#  P  inicio do jogador B  fogueira         D  portao do chefe (nevoa)
#  m  esqueleto         z  esqueleto deitado (desperta)   w  guerreiro esqueleto
#  g  mago esqueleto    r  ladino           b  barbaro     K  chefe
#  c  bau               o  coluna           t  braseiro     x  barril/caixa quebravel
#  =  barreira baixa (pule por cima)        ^  armadilha de espinhos   p  plataforma
const MAP := [
	"########################",
	"#####.............######",
	"#####..o.......o..######",
	"#####.............######",
	"#####......K......######",
	"#####.............######",
	"#####..o.......o..######",
	"#####.............######",
	"###########D############",
	"##########...###########",
	"##########tBt###########",
	"##########...###########",
	"###.................####",
	"###.o..w...,...b..o.####",
	"###.p.....,,,.....p.####",
	"###.o..r...,...w..o.####",
	"###....=.......=....####",
	"##########.,.###########",
	"##########.^.###########",
	"#.....##........##.....#",
	"#.x.r.##..z..z..##.g..x#",
	"#......................#",
	"#.b......m..w..m.....g.#",
	"#.c.r.##..z.....##m.c..#",
	"#x....##........##....x#",
	"########...,,...########",
	"###########..###########",
	"###########.^###########",
	"#######..........#######",
	"#######..t....t..#######",
	"#######.x...B....#######",
	"#######......P..x#######",
	"#######..t....t..#######",
	"#######..........#######",
	"########################",
]

var rows := 0
var cols := 0
var nav: NavigationRegion3D
var body: StaticBody3D
var _chunks := {}
var _parts_cache := {}
var _rng := RandomNumberGenerator.new()
var lights: Array = []
var traps: Array = []
var _trap_cd := 0.0

# Resultado da construcao (lido por main.gd).
var player_start := Vector3.ZERO
var bonfires: Array = []      # [{pos, lit}]
var spawns: Array = []        # [{kind, pos, yaw, dormant}]
var chests: Array = []        # [{node, pos, opened}]
var gate_pos := Vector3.ZERO
var gate_body: StaticBody3D
var gate_visual: Node3D
var boss_pos := Vector3.ZERO


func cell_pos(c: int, r: int) -> Vector3:
	return Vector3(c * CELL, 0, r * CELL)


func _ch(c: int, r: int) -> String:
	if r < 0 or r >= rows or c < 0 or c >= cols:
		return "#"
	return MAP[r][c]


func _floor(c: int, r: int) -> bool:
	return _ch(c, r) != "#"


func build() -> void:
	_rng.seed = 1337
	rows = MAP.size()
	cols = MAP[0].length()
	nav = NavigationRegion3D.new()
	var nm := NavigationMesh.new()
	nm.geometry_parsed_geometry_type = NavigationMesh.PARSED_GEOMETRY_STATIC_COLLIDERS
	nm.geometry_collision_mask = 1
	nm.agent_radius = 0.5
	nm.agent_height = 2.0
	nm.agent_max_climb = 0.25
	nm.cell_size = 0.25
	nm.cell_height = 0.25
	nav.navigation_mesh = nm
	add_child(nav)
	body = StaticBody3D.new()
	body.collision_layer = 1
	body.collision_mask = 0
	nav.add_child(body)

	_build_floors()
	_build_walls()
	_build_cells()
	# A fogueira mais proxima do inicio e a primeira (ja acesa).
	bonfires.sort_custom(func(a, b): return a.pos.distance_to(player_start) < b.pos.distance_to(player_start))
	for i in bonfires.size():
		_set_bonfire_lit(i, i == 0)
	_flush_chunks()
	_build_outside()
	nav.bake_navigation_mesh(false)
	_build_gate()


# ------------------------------------------------------------------ MultiMesh
func _parts(path: String) -> Array:
	if _parts_cache.has(path):
		return _parts_cache[path]
	var arr := []
	var inst: Node = load(path).instantiate()
	_collect(inst, Transform3D.IDENTITY, arr)
	inst.free()
	_parts_cache[path] = arr
	return arr


func _collect(n: Node, xf: Transform3D, arr: Array) -> void:
	var x := xf
	if n is Node3D:
		x = xf * (n as Node3D).transform
	if n is MeshInstance3D and (n as MeshInstance3D).mesh:
		arr.append([(n as MeshInstance3D).mesh, x])
	for c in n.get_children():
		_collect(c, x, arr)


func _add(path: String, xf: Transform3D) -> void:
	var parts := _parts(path)
	var cx := int(floor(xf.origin.x / (CELL * 4)))
	var cz := int(floor(xf.origin.z / (CELL * 4)))
	for i in parts.size():
		var key := "%s|%d|%d|%d" % [path, i, cx, cz]
		if not _chunks.has(key):
			_chunks[key] = [parts[i][0], []]
		_chunks[key][1].append(xf * parts[i][1])


func _flush_chunks() -> void:
	for key in _chunks:
		var mesh: Mesh = _chunks[key][0]
		var xfs: Array = _chunks[key][1]
		var mm := MultiMesh.new()
		mm.transform_format = MultiMesh.TRANSFORM_3D
		mm.mesh = mesh
		mm.instance_count = xfs.size()
		for i in xfs.size():
			mm.set_instance_transform(i, xfs[i])
		var mmi := MultiMeshInstance3D.new()
		mmi.multimesh = mm
		mmi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		add_child(mmi)
	_chunks.clear()


func _box(pos: Vector3, size: Vector3, yaw := 0.0, parent: CollisionObject3D = null) -> void:
	var cs := CollisionShape3D.new()
	var b := BoxShape3D.new()
	b.size = size
	cs.shape = b
	cs.transform = Transform3D(Basis(Vector3.UP, yaw), pos)
	(parent if parent else body).add_child(cs)


func _xf(pos: Vector3, yaw := 0.0, s := 1.0) -> Transform3D:
	return Transform3D(Basis(Vector3.UP, yaw).scaled(Vector3.ONE * s), pos)


# ------------------------------------------------------------------ pisos e paredes
func _build_floors() -> void:
	for r in rows:
		var run_start := -1
		for c in cols + 1:
			var f := c < cols and _floor(c, r)
			if f:
				var p := cell_pos(c, r)
				var tile := D + ("floor_dirt_large.glb" if _ch(c, r) == "," else "floor_tile_large.glb")
				if _ch(c, r) == "^":
					continue
				_add(tile, _xf(p, _rng.randi_range(0, 3) * PI * 0.5))
			if f and run_start < 0:
				run_start = c
			elif not f and run_start >= 0:
				var n := c - run_start
				var center := (cell_pos(run_start, r) + cell_pos(c - 1, r)) * 0.5
				_box(center + Vector3(0, -0.5, 0), Vector3(n * CELL, 1.0, CELL))
				run_start = -1


func _build_walls() -> void:
	var h_edges := {}
	var v_edges := {}
	for r in rows:
		for c in cols:
			if not _floor(c, r):
				continue
			var p := cell_pos(c, r)
			# Norte / Sul (paredes ao longo de X)
			if not _floor(c, r - 1):
				h_edges[Vector2i(c, r)] = true
				_wall(p + Vector3(0, 0, -CELL * 0.5), 0.0, c, r)
			if not _floor(c, r + 1):
				h_edges[Vector2i(c, r + 1)] = true
				_wall(p + Vector3(0, 0, CELL * 0.5), PI, c, r)
			# Oeste / Leste (paredes ao longo de Z)
			if not _floor(c - 1, r):
				v_edges[Vector2i(c, r)] = true
				_wall(p + Vector3(-CELL * 0.5, 0, 0), PI * 0.5, c, r)
			if not _floor(c + 1, r):
				v_edges[Vector2i(c + 1, r)] = true
				_wall(p + Vector3(CELL * 0.5, 0, 0), -PI * 0.5, c, r)
	# Pilares nas quinas e pontas de parede.
	for r in rows + 1:
		for c in cols + 1:
			var hl := h_edges.has(Vector2i(c - 1, r))
			var hr := h_edges.has(Vector2i(c, r))
			var vu := v_edges.has(Vector2i(c, r - 1))
			var vd := v_edges.has(Vector2i(c, r))
			var hcount := int(hl) + int(hr)
			var vcount := int(vu) + int(vd)
			if hcount + vcount == 0:
				continue
			if (hcount > 0 and vcount > 0) or hcount + vcount == 1:
				var vp := Vector3((c - 0.5) * CELL, 0, (r - 0.5) * CELL)
				_add(D + "pillar.glb", _xf(vp, 0.0, 0.75))
				_box(vp + Vector3(0, 4, 0), Vector3(1.2, 8, 1.2))


## Parede numa aresta. `yaw` vira a face interna para dentro da sala.
func _wall(pos: Vector3, yaw: float, c: int, r: int) -> void:
	var roll := _rng.randf()
	var mesh := "wall.glb"
	if roll < 0.15:
		mesh = "wall_cracked.glb"
	elif roll < 0.22:
		mesh = "wall_broken.glb"
	_add(D + mesh, _xf(pos, yaw))
	var along_x := is_equal_approx(absf(sin(yaw)), 0.0)
	_box(pos + Vector3(0, 4, 0), Vector3(CELL, 8, 1.0) if along_x else Vector3(1.0, 8, CELL))
	var inward := Vector3(sin(yaw), 0, cos(yaw))
	var hsh := (c * 7 + r * 13) % 6
	if hsh == 0:
		_torch(pos + inward * 0.5 + Vector3(0, 2.0, 0), yaw)
	elif hsh == 3 and _rng.randf() < 0.5:
		_add(D + ("banner_red.glb" if _rng.randf() < 0.5 else "banner_patternA_red.glb"), _xf(pos + inward * 0.55 + Vector3(0, 0.0, 0), yaw))


func _torch(pos: Vector3, yaw: float) -> void:
	_add(D + "torch_mounted.glb", _xf(pos, yaw))
	var fwd := Vector3(sin(yaw), 0, cos(yaw))
	var flame := pos + fwd * 0.42 + Vector3(0, 0.72, 0)
	var holder := Node3D.new()
	add_child(holder)
	holder.global_position = flame
	FX.fire(holder, Vector3.ZERO, 0.7, 12)
	var l := OmniLight3D.new()
	l.light_color = Color(1.0, 0.62, 0.3)
	l.light_energy = 2.4
	l.omni_range = 11.0
	l.omni_attenuation = 1.4
	holder.add_child(l)
	l.position = fwd * 0.4
	lights.append([l, 2.4, _rng.randf() * 10.0])


# ------------------------------------------------------------------ conteudo das celulas
func _build_cells() -> void:
	for r in rows:
		for c in cols:
			var ch := _ch(c, r)
			var p := cell_pos(c, r)
			match ch:
				"P":
					player_start = p
				"B":
					_bonfire(p)
				"m", "w", "g", "r", "b":
					var kinds := {"m": "minion", "w": "warrior", "g": "mage", "r": "rogue", "b": "barbarian"}
					spawns.append({"kind": kinds[ch], "pos": p, "yaw": _rng.randf() * TAU, "dormant": false})
				"z":
					spawns.append({"kind": "minion", "pos": p, "yaw": _rng.randf() * TAU, "dormant": true})
				"K":
					boss_pos = p
					spawns.append({"kind": "boss", "pos": p, "yaw": 0.0, "dormant": false})
				"c":
					_chest(p, c, r)
				"o":
					_add(D + "pillar_decorated.glb", _xf(p))
					_box(p + Vector3(0, 4, 0), Vector3(1.5, 8, 1.5))
				"t":
					_brazier(p)
				"x":
					_clutter(p)
				"=":
					_add(D + "barrier.glb", _xf(p))
					_box(p + Vector3(0, 0.55, 0), Vector3(4.0, 1.1, 0.5))
				"^":
					_trap(p)
				"p":
					_add(D + "floor_foundation_allsides.glb", _xf(p + Vector3(0, -0.9, 0), 0.0, 1.0))
					_box(p + Vector3(0, 0.55, 0), Vector3(2.2, 1.1, 2.2))
					_add(D + "candle_triple.glb", _xf(p + Vector3(0.4, 1.1, 0.3)))
				"D":
					gate_pos = p
	# Decoracao extra espalhada nos cantos das salas.
	for r in rows:
		for c in cols:
			if _ch(c, r) != "." or _rng.randf() > 0.06:
				continue
			var walls := int(not _floor(c - 1, r)) + int(not _floor(c + 1, r)) + int(not _floor(c, r - 1)) + int(not _floor(c, r + 1))
			if walls == 0:
				continue
			var p := cell_pos(c, r) + Vector3(_rng.randf_range(-0.8, 0.8), 0, _rng.randf_range(-0.8, 0.8))
			var deco: String = ["column.glb", "box_stacked.glb", "barrel_small_stack.glb", "keg.glb"][_rng.randi() % 4]
			_add(D + deco, _xf(p, _rng.randf() * TAU))
			_box(p + Vector3(0, 1.0, 0), Vector3(1.4, 2.0, 1.4))


func _brazier(p: Vector3) -> void:
	_add(D + "column.glb", _xf(p))
	_add(D + "torch_lit.glb", _xf(p + Vector3(0, 1.75, 0), 0.0, 1.3))
	_box(p + Vector3(0, 1.0, 0), Vector3(0.8, 2.0, 0.8))
	var holder := Node3D.new()
	add_child(holder)
	holder.global_position = p + Vector3(0, 2.75, 0)
	FX.fire(holder, Vector3.ZERO, 1.0, 16)
	var l := OmniLight3D.new()
	l.light_color = Color(1.0, 0.6, 0.28)
	l.light_energy = 2.6
	l.omni_range = 12.0
	l.omni_attenuation = 1.4
	holder.add_child(l)
	lights.append([l, 2.6, _rng.randf() * 10.0])


func _clutter(p: Vector3) -> void:
	var opts := [["barrel_large.glb", Vector3(1.6, 2.0, 1.6)], ["crates_stacked.glb", Vector3(2.0, 2.1, 2.0)], ["barrel_small_stack.glb", Vector3(1.6, 1.4, 1.6)], ["box_stacked.glb", Vector3(1.6, 1.6, 1.6)]]
	var o: Array = opts[_rng.randi() % opts.size()]
	var b := Breakable.new()
	b.souls = _rng.randi_range(5, 25)
	nav.add_child(b)
	b.global_position = p + Vector3(_rng.randf_range(-0.6, 0.6), 0, _rng.randf_range(-0.6, 0.6))
	var vis: Node3D = load(D + o[0]).instantiate()
	vis.rotation.y = _rng.randf() * TAU
	b.add_child(vis)
	_box(Vector3(0, o[1].y * 0.5, 0), o[1], 0.0, b)


func _bonfire(p: Vector3) -> void:
	var root := Node3D.new()
	add_child(root)
	root.global_position = p
	# Pedras em circulo.
	var stone := StandardMaterial3D.new()
	stone.albedo_color = Color(0.32, 0.3, 0.3)
	stone.roughness = 0.95
	for i in 9:
		var a := TAU * i / 9.0
		var mi := MeshInstance3D.new()
		var s := SphereMesh.new()
		s.radius = 0.28
		s.height = 0.4
		s.radial_segments = 8
		s.rings = 4
		mi.mesh = s
		mi.material_override = stone
		root.add_child(mi)
		mi.position = Vector3(cos(a) * 0.85, 0.1, sin(a) * 0.85)
		mi.rotation = Vector3(_rng.randf(), _rng.randf(), 0)
	# Lenha cruzada.
	var wood := StandardMaterial3D.new()
	wood.albedo_color = Color(0.22, 0.13, 0.07)
	for i in 4:
		var mi := MeshInstance3D.new()
		var cy := CylinderMesh.new()
		cy.top_radius = 0.09
		cy.bottom_radius = 0.11
		cy.height = 1.3
		cy.radial_segments = 6
		mi.mesh = cy
		mi.material_override = wood
		root.add_child(mi)
		mi.position = Vector3(0, 0.25, 0)
		mi.rotation = Vector3(deg_to_rad(65), TAU * i / 4.0, 0)
	# Espada fincada (a espada enrolada da fogueira).
	var sword: Node3D = load("res://assets/weapons/Skeleton_Blade.gltf").instantiate()
	root.add_child(sword)
	sword.position = Vector3(0, 1.55, 0)
	sword.rotation = Vector3(PI, 0.3, 0.12)
	sword.scale = Vector3.ONE * 1.1
	var fire := FX.fire(root, Vector3(0, 0.35, 0), 1.6, 26)
	var light := OmniLight3D.new()
	light.light_color = Color(1.0, 0.55, 0.25)
	light.light_energy = 2.6
	light.omni_range = 13.0
	light.shadow_enabled = true
	root.add_child(light)
	light.position = Vector3(0, 1.4, 0)
	lights.append([light, 2.6, _rng.randf() * 10.0])
	bonfires.append({"pos": p, "lit": false, "fire": fire, "light": light, "root": root})
	_box(p + Vector3(0, 0.3, 0), Vector3(1.4, 0.6, 1.4))


func _set_bonfire_lit(idx: int, lit: bool) -> void:
	var b: Dictionary = bonfires[idx]
	b.lit = lit
	b.fire.emitting = lit
	b.light.visible = lit


func light_bonfire(idx: int) -> void:
	_set_bonfire_lit(idx, true)
	FX.burst(bonfires[idx].pos + Vector3.UP, Color(1.0, 0.6, 0.2, 1.0), 40, 7.0, 0.4, 0.8, 2.0)
	FX.flash_light(bonfires[idx].pos + Vector3.UP * 1.5, Color(1, 0.6, 0.3), 6.0, 1.0, 15.0)


func _chest(p: Vector3, c: int, r: int) -> void:
	var inst: Node3D = load(D + "chest.glb").instantiate()
	add_child(inst)
	# Encosta o bau virado para o centro da sala.
	var yaw := 0.0
	if not _floor(c - 1, r):
		yaw = PI * 0.5
	elif not _floor(c + 1, r):
		yaw = -PI * 0.5
	elif not _floor(c, r + 1):
		yaw = PI
	inst.global_position = p
	inst.rotation.y = yaw
	_box(p + Vector3(0, 0.45, 0), Vector3(1.7, 0.9, 1.4), yaw)
	var lid: Node3D = inst.find_child("chest_lid", true, false)
	chests.append({"node": inst, "lid": lid, "pos": p, "opened": false, "index": chests.size()})


func _trap(p: Vector3) -> void:
	var inst: Node3D = load(D + "floor_tile_big_spikes.glb").instantiate()
	add_child(inst)
	inst.global_position = p
	var spikes: Node3D = inst.find_child("spikes", true, false)
	traps.append({"pos": p, "spikes": spikes, "phase": traps.size() * 1.3, "up": false})


func _build_outside() -> void:
	# Chao escuro alem das muralhas, para o horizonte nao ficar vazio.
	var mi := MeshInstance3D.new()
	var pl := PlaneMesh.new()
	pl.size = Vector2(400, 400)
	mi.mesh = pl
	var m := StandardMaterial3D.new()
	m.albedo_color = Color(0.035, 0.03, 0.035)
	m.roughness = 1.0
	mi.material_override = m
	add_child(mi)
	mi.position = Vector3(cols * CELL * 0.5, -0.25, rows * CELL * 0.5)


func _build_gate() -> void:
	gate_body = StaticBody3D.new()
	gate_body.collision_layer = 0
	gate_body.collision_mask = 0
	add_child(gate_body)
	_box(gate_pos + Vector3(0, 4, 0), Vector3(CELL, 8, 0.6), 0.0, gate_body)
	gate_visual = MeshInstance3D.new()
	var q := QuadMesh.new()
	q.size = Vector2(CELL, 4.2)
	gate_visual.mesh = q
	var sh := Shader.new()
	sh.code = """
shader_type spatial;
render_mode unshaded, cull_disabled, blend_add, depth_draw_never, shadows_disabled;
uniform vec4 tint : source_color = vec4(0.9, 0.8, 0.6, 0.3);
void fragment() {
	float n = sin(UV.y * 9.0 - TIME * 1.7 + sin(UV.x * 7.0 + TIME * 0.9) * 1.5) * 0.5 + 0.5;
	float n2 = sin(UV.x * 13.0 + TIME * 1.1) * 0.5 + 0.5;
	float edge = smoothstep(0.0, 0.12, UV.x) * smoothstep(1.0, 0.88, UV.x) * smoothstep(0.0, 0.35, 1.0 - UV.y);
	ALBEDO = tint.rgb * (0.5 + 0.5 * n2);
	ALPHA = tint.a * (0.35 + 0.65 * n) * edge;
}
"""
	var mat := ShaderMaterial.new()
	mat.shader = sh
	gate_visual.material_override = mat
	add_child(gate_visual)
	gate_visual.global_position = gate_pos + Vector3(0, 2.1, 0)


func set_gate_closed(closed: bool) -> void:
	gate_body.collision_layer = 1 if closed else 0


func remove_gate() -> void:
	set_gate_closed(false)
	var tw := gate_visual.create_tween()
	tw.tween_property(gate_visual, "scale", Vector3(1, 0.01, 1), 1.5)
	tw.tween_callback(gate_visual.hide)


# ------------------------------------------------------------------ animacao do cenario
func _process(delta: float) -> void:
	var tm := Time.get_ticks_msec() / 1000.0
	for l in lights:
		var ph: float = l[2]
		l[0].light_energy = l[1] * (0.82 + 0.1 * sin(tm * 9.0 + ph) + 0.08 * sin(tm * 23.0 + ph * 2.0))
	_trap_cd -= delta
	for tr in traps:
		var cyc := fmod(tm + tr.phase, 3.2)
		var up := cyc > 2.0 and cyc < 2.9
		var target_y := 0.0 if up else -1.9
		var sp: Node3D = tr.spikes
		if sp:
			sp.position.y = move_toward(sp.position.y, target_y, delta * (18.0 if up else 4.0))
		if up and not tr.up:
			Game.sfx("spikes", tr.pos, -2.0)
		tr.up = up
		if up and sp and sp.position.y > -0.8:
			var p = Game.player
			if p and not p.dead and _trap_cd <= 0.0:
				var d: Vector3 = p.global_position - tr.pos
				if absf(d.x) < CELL * 0.5 and absf(d.z) < CELL * 0.5 and p.global_position.y < 1.6:
					_trap_cd = 0.8
					p.take_hit(28.0, tr.pos, 50.0, null, "trap")
			for e in get_tree().get_nodes_in_group("enemies"):
				var d2: Vector3 = e.global_position - tr.pos
				if absf(d2.x) < CELL * 0.5 and absf(d2.z) < CELL * 0.5 and e.get_meta("trap_t", 0.0) < tm:
					e.set_meta("trap_t", tm + 0.8)
					e.take_hit(28.0, tr.pos, 50.0, null, "trap")
