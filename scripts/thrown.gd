class_name Thrown
extends Node3D
## Kunai ou shuriken em voo. Crava no inimigo (com sangue e numero de dano),
## ricocheteia na defesa e fica presa na parede ou no chao (so faisca cinza).

signal landed(target: Node, power: float)
signal blocked(target: Node)
signal stuck(where: String)  # "inimigo", "parede", "chao"

const LIFE_FLY := 1.6  # segundos voando antes de cair
const STUCK_TIME := {"inimigo": 1.4, "parede": 4.0, "chao": 4.0}

var id := ""
var data: Dictionary = {}
var vel := Vector3.ZERO
var targets: Array = []
var hit_set := {}
var state := "voo"  # voo, cai, preso
var where := ""
var t := 0.0
var spin := 0.0
var gravity := 2.0
var model: Node3D
var roll := 0.0
var prey: Player  # atirada por um inimigo: e o samurai que ela acerta
var thrower: Node3D
var damage := 0.0
var streak: MeshInstance3D  # rastro de luz atras da arma em voo


static func launch(parent: Node, item_id: String, from: Transform3D, velocity: Vector3, target_list: Array) -> Thrown:
	var th := Thrown.new()
	th.id = item_id
	th.data = Throwables.ITEMS.get(item_id, MountedArms.ARROW)
	th.vel = velocity
	th.targets = target_list
	parent.add_child(th)
	th.global_position = from.origin
	th._orient()
	return th


## Atirada por um inimigo no samurai. Aparada na hora certa, volta para quem atirou.
static func at_player(parent: Node, item_id: String, from: Vector3, who: Player, by: Node3D, speed: float, hurts: float) -> Thrown:
	var goal := who.near_point(from) + Vector3.UP * 1.1
	var t := from.distance_to(goal) / speed
	goal += Vector3(who.velocity.x, 0, who.velocity.z) * t * 0.35  # mira um pouco a frente de quem corre
	var v := (goal - from) / t + Vector3.UP * 1.5 * t
	var th := launch(parent, item_id, Transform3D(Basis.IDENTITY, from), v, [])
	th.prey = who
	th.thrower = by
	th.damage = hurts
	th.add_to_group("projetil_inimigo")
	return th


func _ready() -> void:
	model = MountedArms.arrow() if id == "flecha" else Throwables.model(id)
	add_child(model)
	gravity = 3.0 if data["kind"] == "kunai" else 1.2
	# rastro: risco fino que some para tras (degrade), so para dar para ver
	# a arma voando no celular sem esconder a forma dela
	streak = MeshInstance3D.new()
	var qm := QuadMesh.new()
	var big := float(data["tip"]) > 0.2
	qm.size = Vector2(0.4 if not big else 0.6, 0.015 if not big else 0.1)
	streak.mesh = qm
	var g := Gradient.new()
	g.set_color(0, Color(1, 1, 1, 1))
	g.set_color(1, Color(1, 1, 1, 0))
	var gt := GradientTexture2D.new()
	gt.gradient = g
	gt.width = 64
	gt.height = 4
	var m := StandardMaterial3D.new()
	m.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	m.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	m.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	m.cull_mode = BaseMaterial3D.CULL_DISABLED
	m.albedo_texture = gt
	m.albedo_color = Color(0.8, 0.85, 1.0, 0.18)
	streak.material_override = m
	streak.top_level = true
	add_child(streak)


func _orient() -> void:
	var d := vel.normalized()
	if data["kind"] == "kunai":
		# ponta (+X do modelo) na direcao do voo, girando um pouco no proprio eixo
		var up := Vector3.UP if absf(d.y) < 0.95 else Vector3.FORWARD
		var z := d.cross(up).normalized()
		var y := z.cross(d).normalized()
		basis = Basis(d, y, z) * Basis(Vector3.RIGHT, roll)
	else:
		# deitada, levemente inclinada para a frente, girando no proprio eixo
		var flat := Vector3(d.x, 0, d.z).normalized()
		if flat.length() < 0.1:
			flat = Vector3.FORWARD
		var tilt := Basis(flat.cross(Vector3.UP).normalized(), -0.6)
		basis = tilt * Basis(Vector3.UP, spin)


func _physics_process(delta: float) -> void:
	t += delta
	match state:
		"voo", "cai":
			_fly(delta)
		"preso":
			var life: float = STUCK_TIME[where]
			if t > life:
				var k := clampf(1.0 - (t - life) / 0.3, 0.0, 1.0)
				scale = Vector3.ONE * maxf(k, 0.01)
				if k <= 0.0:
					var par := get_parent()
					if par is BoneAttachment3D and par.has_meta("arremesso"):
						par.queue_free()  # leva a arma junto
					else:
						queue_free()


func _fly(delta: float) -> void:
	if state == "voo" and t > LIFE_FLY:
		state = "cai"
	vel.y -= (gravity if state == "voo" else 14.0) * delta
	spin += float(data.get("spin", 26.0)) * delta
	roll += 3.0 * delta
	var from := global_position
	var to := from + vel * delta
	# parede / chao
	var space := get_world_3d().direct_space_state
	var q := PhysicsRayQueryParameters3D.create(from, to + vel.normalized() * 0.05, 1)
	if state == "voo" and is_instance_valid(prey):
		q.exclude = [prey.get_rid()]  # o corpo dele nao e parede: quem decide e o _strike
	var hit := space.intersect_ray(q)
	if not hit.is_empty() or to.y < 0.02:
		var p: Vector3 = hit["position"] if not hit.is_empty() else Vector3(to.x, 0.0, to.z)
		var on_floor := hit.is_empty() or (hit["normal"] as Vector3).y > 0.7
		_stick_world(p, "chao" if on_floor else "parede")
		return
	if state == "voo" and is_instance_valid(prey) and _reaches(from, to):
		if _strike():
			return
	if state == "voo":
		# inimigos e bonecos: varios pontos no caminho deste quadro
		var r: float = data["hit_r"]
		var n := int(ceil(from.distance_to(to) / maxf(r, 0.05))) + 1
		var side := vel.cross(Vector3.UP).normalized()
		for i in n:
			var p := from.lerp(to, float(i + 1) / n)
			var pts: Array[Vector3] = [p]
			if r > 0.15:
				pts.append_array([p + side * r * 0.7, p - side * r * 0.7])
			for tg in targets:
				if not is_instance_valid(tg) or hit_set.has(tg):
					continue
				for pp in pts:
					if tg.contains(pp, minf(r, 0.12)):
						_impact(tg, pp)
						break
				if state != "voo":
					return
	global_position = to
	_orient()
	_update_streak()


func _reaches(a: Vector3, b: Vector3) -> bool:
	var body := prey.near_point(a)
	var p := Geometry3D.get_closest_point_to_segment(body + Vector3.UP * 1.05, a, b)
	return Vector2(p.x - body.x, p.z - body.z).length() < 0.42 and p.y > body.y + 0.05 and p.y < body.y + (1.9 if prey.state != Player.State.RIDE else 2.6)


## Chegou no samurai: true se o voo acabou aqui.
func _strike() -> bool:
	var who := prey
	prey = null
	var by: Node3D = thrower if is_instance_valid(thrower) else self
	match who.take_hit(by, damage, false):
		"dodged":
			return false
		"parried":
			if by != self:
				targets = [by]
				t = 0.0
				vel = (by.global_position + Vector3.UP * 1.2 - global_position).normalized() * vel.length() * 1.25 + Vector3.UP * 0.6
				_orient()
				return true
			vel = -vel * 0.2 + Vector3.UP * 3.0
			state = "cai"
		"blocked":
			vel = -vel * 0.15 + Vector3.UP * 3.0
			state = "cai"
		_:
			Thrown.blood(get_parent(), global_position, vel.normalized(), 5)
			queue_free()
	return true


func _update_streak() -> void:
	if streak == null:
		return
	streak.visible = state == "voo"
	if not streak.visible:
		return
	var d := vel.normalized()
	var cam := get_viewport().get_camera_3d()
	var to_cam := (cam.global_position - global_position).normalized() if cam else Vector3.UP
	var side := d.cross(to_cam).normalized()
	if side.length() < 0.1:
		side = d.cross(Vector3.UP).normalized()
	var n := d.cross(side).normalized()
	# faixa de frente para a camera, comecando na arma e indo para tras
	var len_half: float = (streak.mesh as QuadMesh).size.x * 0.5
	# comeca um pouco atras da arma para nao cobrir a forma dela
	streak.global_transform = Transform3D(Basis(-d, side, n), global_position - d * (len_half + 0.08))


func _impact(tg: Node, p: Vector3) -> void:
	hit_set[tg] = true
	var dir := vel.normalized()
	var power: float = data["power"]
	if tg.has_method("struck_at"):
		tg.struck_at(p, self)
	if not tg.hit(dir, power):
		# defendeu: ricocheteia com faisca
		FxBurst.spawn(get_parent(), "spark", p, Color(1.0, 0.75, 0.4), 0.8)
		vel = -dir * 3.5 + Vector3.UP * 3.0
		state = "cai"
		blocked.emit(tg)
		return
	Thrown.blood(get_parent(), p, dir)
	landed.emit(tg, power)
	if data.get("pierce", false):
		return
	# crava no corpo e vai junto com ele
	state = "preso"
	streak.visible = false
	where = "inimigo"
	t = 0.0
	var keep := global_transform
	if data["kind"] == "shuriken":
		keep.basis = _stuck_basis(dir)
	keep.origin = p - dir * _embed()
	get_parent().remove_child(self)
	_holder_for(tg, keep.origin).add_child(self)
	global_transform = keep
	stuck.emit(where)


## Desviado pelo vento (Ciclone da Garca): perde a forca e cai longe.
## So vale para projeteis inimigos (grupo "projetil_inimigo").
func deflect(new_vel: Vector3) -> void:
	if state != "voo":
		return
	prey = null
	vel = new_vel
	state = "cai"
	t = 0.0
	if streak:
		streak.visible = false


## Onde a arma fica presa: no osso do tronco mais perto (acompanha o corpo
## na animacao de dano). Bonecos de treino: no proprio boneco.
func _holder_for(tg: Node, p: Vector3) -> Node3D:
	var sam: Samurai = tg.get("samurai") as Samurai
	if tg.has_method("holder"):
		return tg.holder(p)
	if sam == null or sam.skeleton == null:
		return tg as Node3D
	var sk := sam.skeleton
	var best := ""
	var best_d := INF
	for b in ["Hips", "Spine", "Chest", "UpperChest", "Neck", "Head", "LeftUpperArm", "RightUpperArm", "LeftUpperLeg", "RightUpperLeg"]:
		var i := sk.find_bone(b)
		if i < 0:
			continue
		var d := (sk.global_transform * sk.get_bone_global_pose(i).origin).distance_to(p)
		if d < best_d:
			best_d = d
			best = b
	var ba := BoneAttachment3D.new()
	ba.bone_name = best
	sk.add_child(ba)
	ba.set_meta("arremesso", true)
	return ba


func _stick_world(p: Vector3, w: String) -> void:
	state = "preso"
	if streak:
		streak.visible = false
	where = w
	t = 0.0
	var dir := vel.normalized()
	global_position = p - dir * _embed()
	if w == "chao" and data["kind"] == "shuriken":
		basis = Basis(Vector3.RIGHT, 1.1) * Basis(Vector3.UP, spin)  # fica de pe, meio enterrada
	FxBurst.spawn(get_parent(), "spark", p, Color(0.75, 0.75, 0.8), 0.45)
	stuck.emit(w)


## Shuriken cravada: de pe (plano vertical na direcao do voo), com uma
## ponta para dentro, assim a estrela continua aparecendo de lado.
func _stuck_basis(dir: Vector3) -> Basis:
	var flat := Vector3(dir.x, 0, dir.z).normalized()
	if flat.length() < 0.1:
		flat = Vector3.FORWARD
	var side := flat.cross(Vector3.UP).normalized()
	# modelo deitado no plano XZ: X -> direcao do voo, normal (Y) -> lado
	return Basis(flat, side, flat.cross(side)) * Basis(Vector3.UP, 0.4)


## Quanto do centro ate o ponto de impacto: so a ponta entra.
func _embed() -> float:
	var tip: float = data["tip"]
	if data.has("embed"):
		return tip - float(data["embed"])
	return tip - 0.04 if data["kind"] == "kunai" else tip * 0.45


## Sangue estilizado: gotas que espirram para tras do golpe.
static func blood(parent: Node, p: Vector3, dir: Vector3, drops := 8) -> void:
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.55, 0.02, 0.02)
	mat.roughness = 0.35
	for i in drops:
		var drop := Blood.new()
		drop.position = p
		drop.vel = (dir * randf_range(1.0, 2.5) + Vector3(randf_range(-1.2, 1.2), randf_range(0.5, 2.2), randf_range(-1.2, 1.2)))
		drop.mat = mat
		parent.add_child(drop)


## Gota de sangue: cai e some.
class Blood extends MeshInstance3D:
	var vel := Vector3.ZERO
	var mat: Material
	var life := 0.0

	func _ready() -> void:
		var sm := SphereMesh.new()
		sm.radius = randf_range(0.012, 0.025)
		sm.height = sm.radius * 2.0
		sm.radial_segments = 6
		sm.rings = 3
		mesh = sm
		material_override = mat
		top_level = true

	func _physics_process(delta: float) -> void:
		life += delta
		vel.y -= 9.0 * delta
		position += vel * delta
		if position.y < 0.01:
			position.y = 0.01
			vel = Vector3.ZERO
			scale = Vector3(1.3, 0.08, 1.3)
		if life > 1.2:
			queue_free()
