class_name CobraRig
extends Node3D
## Corpo das cobras de invocacao. Nao usa animacoes prontas: a cabeca deixa um
## rastro e o corpo inteiro passa por ele, como numa cobra de verdade. Assim ela
## faz curvas, sai da terra e se enrola em alguem sem golpe nenhum "colado".
## Por cima do rastro vem as poses: pescoco erguido, chicote da cauda e aperto.

const DIR := "res://assets/characters/cobras/%s/%s"
const STEP := 0.15  # um ponto do rastro a cada tantos metros (vezes o tamanho dela)
const EXTRA := 6  # cabeca, mandibula, tres da lingua e as presas
const FLAT := 0.84  # o ventre e achatado: altura do eixo sobre o chao, em raios

static var _skins := {}

var kind := "sucuri"
var girth: Curve  # raio ao longo do corpo (0 = pescoco, 1 = ponta da cauda)
var length := 10.9
var count := 36
var tongue_k := 1.0  # tamanho da lingua perto da da sucuri
var tongue_up := 0.27  # quanto ela sobe la dentro para sair por cima do labio
var size := 1.0  # aumento da ficha: comprimento, grossura e cabeca juntos
var gap := 0.31
var skeleton: Skeleton3D
var mesh: MeshInstance3D

# rastro, do mais velho para o mais novo; o ultimo ponto e a propria cabeca
var _at := PackedVector3Array()
var _side := PackedVector3Array()  # para onde aponta o lado esquerdo do corpo
var _run := PackedFloat32Array()  # metros andados ate o ponto
var _floor := PackedFloat32Array()  # altura do chao embaixo dele
var settle := true  # o que ficou no ar vai assentando no chao
var _high := false

var body := PackedVector3Array()  # eixo do corpo agora, do pescoco para a cauda
var sides := PackedVector3Array()
var fat := PackedFloat32Array()  # grossura extra de cada osso (1 = normal)
var head := Transform3D.IDENTITY  # junta do pescoco, olhando para onde ela olha

## Pescoco erguido: quanto vale (0..1), quantos ossos participam, onde fica a
## junta da cabeca e para onde ela olha.
var neck := 0.0
var neck_bones := 11
var light := false  # filhotes: contas mais grossas, que no tamanho deles nao se notam
var neck_at := Vector3.ZERO
var look := Vector3.FORWARD
var jaw := 0.0  # 0 fechada .. 1 escancarada
var tongue := 0.0
var tilt := 0.0  # cabeca de lado
## Chicote: a parte de tras gira em volta do osso tail_pivot.
var tail_k := 0.0
var tail_angle := 0.0
var tail_lift := 0.0
var tail_pivot := 20
## Aperto: o trecho enrolado fecha em volta de um eixo.
var squeeze := 0.0
var squeeze_at := Vector3.ZERO
var coil := 0  # ossos em cada volta (0 = nao esta enrolada): as voltas se apoiam umas nas outras
var coil_floor := 0.0
var squeeze_run := 0.0  # do ponto do rastro onde comecou a se enrolar em diante
## Roda: o corpo fecha num aro em pe e gira para onde aponta hoop_dir.
var hoop := 0.0
var hoop_at := Vector3.ZERO
var hoop_dir := Vector3.FORWARD
var hoop_spin := 0.0
var hoop_r := 0.6
var pulse := 0.0  # onda de musculo correndo pelo corpo
var _t := 0.0


static func skin(id: String) -> Array:
	id = Cobras.DATA[id].get("skin", id)  # o filhote divide a pintura com a mae
	if not _skins.has(id):
		var f := func(n: String) -> Texture2D: return load(Cobras.file(id, "_" + n + ".png"))
		var m := StandardMaterial3D.new()
		m.albedo_texture = f.call("cor")
		m.normal_enabled = true
		m.normal_texture = f.call("relevo")
		m.roughness = 0.40
		m.metallic_specular = 0.55
		m.detail_enabled = true
		m.detail_blend_mode = BaseMaterial3D.BLEND_MODE_MUL
		m.detail_uv_layer = BaseMaterial3D.DETAIL_UV_2
		m.detail_albedo = f.call("escamas")
		m.detail_normal = f.call("escamas_relevo")
		m.rim_enabled = true
		m.rim = 0.28
		m.rim_tint = 0.6
		m.emission_enabled = true  # um pouco da propria cor: de noite ela nao vira um vulto
		m.emission_operator = BaseMaterial3D.EMISSION_OP_MULTIPLY
		m.emission = Color.WHITE
		m.emission_texture = m.albedo_texture
		m.emission_energy_multiplier = Cobras.DATA[id].get("glow", 0.16)
		var e := StandardMaterial3D.new()
		e.albedo_texture = f.call("olho")
		e.roughness = 0.12
		e.emission_enabled = true
		e.emission_texture = e.albedo_texture
		e.emission_energy_multiplier = Cobras.DATA[id].get("eye", 0.9)
		_skins[id] = [m, e]
	return _skins[id]


func _ready() -> void:
	top_level = true
	global_transform = Transform3D.IDENTITY
	var m: Node3D = load(DIR % [kind, kind + ".glb"]).instantiate()
	add_child(m)
	skeleton = m.find_children("*", "Skeleton3D", true, false)[0]
	mesh = m.find_children("*", "MeshInstance3D", true, false)[0]
	mesh.layers |= 2  # luz dos personagens
	mesh.custom_aabb = AABB(Vector3.ONE * -8.0, Vector3.ONE * 16.0)
	mesh.lod_bias = 1.6
	for i in 2:
		mesh.set_surface_override_material(i, skin(kind)[i])
	length *= size
	gap = length / (count - 1)
	tongue_k = Cobras.DATA[kind].get("tongue", 1.0)
	tongue_up = Cobras.DATA[kind].get("tongue_up", 0.27)
	hoop_r = (length + 0.7 * size) / TAU
	fat.resize(count)
	fat.fill(1.0)
	body.resize(count)
	sides.resize(count)


func radius(i: int) -> float:
	return girth.sample_baked(float(i) / (count - 1)) * fat[i] * size


# ------------------------------------------------------------------ rastro

func clear() -> void:
	_at.clear()
	_side.clear()
	_run.clear()
	_floor.clear()


## A cabeca esta aqui agora (ponto no chao, ou no ar quando ela se ergue).
func lead(p: Vector3, side: Vector3, floor_y := INF) -> void:
	var fl := p.y if floor_y == INF else floor_y
	if p.y > fl + 0.02:
		_high = true
	var n := _at.size()
	if n == 0:
		_at.append(p)
		_side.append(side)
		_run.append(0.0)
		_at.append(p)
		_side.append(side)
		_run.append(0.0)
		_floor.append(fl)
		_floor.append(fl)
		return
	# o ultimo ponto anda com ela; de tanto em tanto ele fica no chao
	var d := _at[n - 2].distance_to(p)
	_at[n - 1] = p
	_side[n - 1] = side
	_floor[n - 1] = fl
	_run[n - 1] = _run[n - 2] + d
	if d >= STEP * size:
		_at.append(p)
		_side.append(side)
		_run.append(_run[n - 1])
		_floor.append(fl)
	if _at.size() > 420:  # sobra muito alem da cauda
		var keep := _run[_run.size() - 1] - length - 4.0
		var i := 0
		while _run[i + 1] < keep:
			i += 1
		_at = _at.slice(i)
		_side = _side.slice(i)
		_run = _run.slice(i)
		_floor = _floor.slice(i)


func travelled() -> float:
	return _run[_run.size() - 1] if _run.size() > 0 else 0.0


## O peso puxa para o chao o que ficou no ar (o arco da saida, as voltas do abraco).
func _sink(delta: float) -> void:
	_high = false
	for i in _at.size() - 1:
		if _at[i].y > _floor[i]:
			var p := _at[i]
			p.y = maxf(_floor[i], p.y - 4.2 * size * delta)
			_at[i] = p
			_high = true
	# o que assentou encurtou o caminho: o corpo de tras vem junto, sem embolar
	for i in range(_at.size() - 2, -1, -1):
		_run[i] = _run[i + 1] - _at[i].distance_to(_at[i + 1])


## Poe o corpo todo no rastro.
func _follow() -> void:
	var n := _at.size()
	var end := _run[n - 1]
	var j := n - 1
	for i in count:
		var want := end - i * gap
		while j > 1 and _run[j - 1] > want:
			j -= 1
		var a := _run[j - 1]
		var b := _run[j]
		var k := clampf((want - a) / (b - a), 0.0, 1.0) if b > a else 0.0
		body[i] = _at[j - 1].lerp(_at[j], k)
		sides[i] = _side[j - 1].lerp(_side[j], k)
		body[i].y += radius(i) * FLAT  # o rastro e no chao; o eixo fica acima dele
		if squeeze > 0.0 and want > squeeze_run:
			var out := body[i] - squeeze_at
			out.y = 0.0
			body[i] -= out * squeeze * smoothstep(0.0, 1.0, want - squeeze_run)
	if coil > 0:
		# de baixo para cima: cada volta deita sobre a de baixo
		for i in range(count - 1, -1, -1):
			var into := smoothstep(0.0, 1.6, end - i * gap - squeeze_run)
			if into <= 0.0:
				continue
			var y := coil_floor + radius(i) * FLAT
			if i + coil < count and end - (i + coil) * gap > squeeze_run:
				y = maxf(y, body[i + coil].y + (radius(i) + radius(i + coil)) * 0.86)
			body[i].y = lerpf(body[i].y, y, into)
		for pass_i in 3:  # alisa os degraus
			for i in range(1, count - 1):
				if end - i * gap > squeeze_run + 0.6:
					body[i].y = body[i].y * 0.5 + (body[i - 1].y + body[i + 1].y) * 0.25


# ------------------------------------------------------------------ poses

static func _bez(a: Vector3, b: Vector3, c: Vector3, d: Vector3, t: float) -> Vector3:
	var u := 1.0 - t
	return a * (u * u * u) + b * (3.0 * u * u * t) + c * (3.0 * u * t * t) + d * (t * t * t)


## Pescoco em S: sai do corpo no chao e chega na cabeca com o comprimento certo
## (quanto mais perto a cabeca, mais o S dobra).
func _raise() -> void:
	var b := neck_bones
	var from := body[b]
	var t0 := (body[b - 1] - body[b + 1]).normalized()
	var need := b * gap
	var to := neck_at
	if from.distance_to(to) > need * 0.985:
		to = from + (to - from).normalized() * need * 0.985
	var lo := 0.05
	var hi := need * 1.6
	var cuts := 5 if light else 10
	for pass_i in (4 if light else 7):
		var k := (lo + hi) * 0.5
		var c1 := from + t0 * k
		var c2 := to - look * k * 0.75
		var sum := 0.0
		var last := from
		for s in range(1, cuts + 1):
			var p := _bez(from, c1, c2, to, float(s) / cuts)
			sum += last.distance_to(p)
			last = p
		if sum < need:
			lo = k
		else:
			hi = k
	var k := (lo + hi) * 0.5
	# pontos a distancias iguais ao longo da curva
	var pts := PackedVector3Array()
	var acc := PackedFloat32Array()
	var total := 0.0
	var dots := 10 if light else 24
	for s in dots + 1:
		var p := _bez(from, from + t0 * k, to - look * k * 0.75, to, float(s) / dots)
		if s > 0:
			total += pts[s - 1].distance_to(p)
		pts.append(p)
		acc.append(total)
	var side1 := Vector3.UP.cross(look)
	side1 = side1.normalized() if side1.length() > 0.05 else sides[0]
	var j := 1
	var s0 := sides[b]
	var flat0 := Vector3(s0.x, 0, s0.z)
	var flat1 := Vector3(side1.x, 0, side1.z)
	var twist := flat0.signed_angle_to(flat1, Vector3.UP) if flat0.length() > 0.05 and flat1.length() > 0.05 else 0.0
	for i in range(b - 1, -1, -1):
		var want := total * float(b - i) / b
		while j < dots and acc[j] < want:
			j += 1
		var p := pts[j - 1].lerp(pts[j], clampf((want - acc[j - 1]) / maxf(acc[j] - acc[j - 1], 0.0001), 0.0, 1.0))
		p.y = maxf(p.y, from.y - 0.12 * size)  # nunca entra no chao
		body[i] = body[i].lerp(p, neck)
		sides[i] = sides[i].lerp(s0.rotated(Vector3.UP, twist * (1.0 - float(i) / b)), neck)


func _whip() -> void:
	var p := body[tail_pivot]
	var dir := body[tail_pivot + 1] - body[tail_pivot - 1]
	dir.y = 0.0
	dir = dir.normalized()
	var at := p
	for i in range(tail_pivot + 1, count):
		var k := float(i - tail_pivot) / (count - 1 - tail_pivot)
		var d := dir.rotated(Vector3.UP, tail_angle * (0.35 + 0.65 * k))
		at += d * gap
		var q := at
		q.y += tail_lift * sin(minf(k * 1.4, 1.0) * PI * 0.5) - (p.y - body[i].y) * 0.7
		body[i] = body[i].lerp(q, tail_k)
		sides[i] = sides[i].lerp(Vector3.UP.cross(-d), tail_k)


func _rim(a: float) -> Vector3:
	return hoop_at + (hoop_dir * sin(a) + Vector3.UP * cos(a)) * hoop_r


func _wheel() -> void:
	var s := Vector3.UP.cross(hoop_dir)
	for i in count:
		body[i] = body[i].lerp(_rim(hoop_spin - i * gap / hoop_r), hoop)
		sides[i] = sides[i].lerp(s, hoop)


## Um quadro: corpo no rastro, poses por cima e os ossos no lugar.
func advance(delta: float) -> void:
	_t += delta
	if _at.is_empty():
		return
	if settle and _high:
		_sink(delta)
	_follow()
	if tail_k > 0.001:
		_whip()
	if neck > 0.001:
		_raise()
	if hoop > 0.001:
		_wheel()
	var fwd := (body[0] - body[1]).normalized().lerp(look, neck).normalized()
	if hoop > 0.001:  # a cabeca acompanha a curva e alcanca a cauda
		var a := hoop_spin + 0.42 * size / hoop_r
		fwd = fwd.lerp(hoop_dir * cos(a) - Vector3.UP * sin(a), hoop).normalized()
	var x := sides[0].slide(fwd).normalized()
	head = Transform3D(Basis(x, fwd.cross(x), fwd).orthonormalized(), body[0])
	if tilt != 0.0:
		head.basis = head.basis.rotated(fwd, tilt)
	var lo := body[0]
	var hi := body[0]
	for i in count:
		var z := (body[maxi(i - 1, 0)] - body[mini(i + 1, count - 1)])
		z = z.normalized() if z.length() > 0.001 else fwd
		if i == 0:
			z = z.lerp(fwd, 0.6).normalized()
		x = sides[i].slide(z)
		x = x.normalized() if x.length() > 0.05 else head.basis.x
		# respiracao, e a onda de musculo quando ela faz forca
		var s := fat[i] * (1.0 + 0.012 * sin(_t * 1.7 - i * 0.25) + pulse * 0.06 * sin(i * 0.85 - _t * 11.0))
		var b := skeleton.get_bone_count() - count - EXTRA + i  # a raiz vem antes
		skeleton.set_bone_pose_position(b, body[i])
		skeleton.set_bone_pose_rotation(b, Basis(x, z.cross(x), z).orthonormalized().get_rotation_quaternion())
		skeleton.set_bone_pose_scale(b, Vector3(s, s, 1.0) * size)
		lo = lo.min(body[i])
		hi = hi.max(body[i])
	mesh.custom_aabb = AABB(lo - Vector3.ONE * 1.8 * size, hi - lo + Vector3.ONE * 3.6 * size)
	_face()


func _face() -> void:
	var n := skeleton.get_bone_count() - 1  # o ultimo sao as presas
	var q := head.basis.get_rotation_quaternion()
	# de boca aberta a cabeca de cima tambem levanta
	var up := q * Quaternion(Vector3.RIGHT, -jaw * 0.36)
	skeleton.set_bone_pose_position(n - 5, head.origin)
	skeleton.set_bone_pose_rotation(n - 5, up)
	skeleton.set_bone_pose_scale(n - 5, Vector3.ONE * size)
	skeleton.set_bone_pose_scale(n - 4, Vector3.ONE * size)
	var h := _rest_at(n - 4)
	skeleton.set_bone_pose_position(n - 4, head.origin + up * h)
	skeleton.set_bone_pose_rotation(n - 4, q * Quaternion(Vector3.RIGHT, jaw * 0.80))
	# as presas crescem com a boca aberta (fechada, somem la dentro)
	skeleton.set_bone_pose_position(n, head.origin + up * _rest_at(n))
	skeleton.set_bone_pose_rotation(n, up)
	skeleton.set_bone_pose_scale(n, Vector3(1.0, lerpf(0.35, 1.25, clampf(jaw * 1.6, 0.0, 1.0)), 1.0) * size)
	# lingua: sai, tremula e volta para dentro
	var mouth := q * Quaternion(Vector3.RIGHT, jaw * 0.45)
	var out := lerpf(-0.62, 0.0, tongue) * tongue_k
	var bend := sin(_t * 26.0) * 0.30 * tongue
	var at := head.origin + up * h + mouth * (_rest_at(n - 3) - h + Vector3(0, 0, out) * size)
	var turn := mouth * Quaternion(Vector3.RIGHT, -tongue_up * tongue)  # sobe um pouco ate passar do labio
	for i in 3:
		skeleton.set_bone_pose_position(n - 3 + i, at)
		skeleton.set_bone_pose_rotation(n - 3 + i, turn)
		skeleton.set_bone_pose_scale(n - 3 + i, Vector3.ONE * size * (1.0 if tongue > 0.02 or jaw > 0.1 else 0.01))
		turn = turn * Quaternion(Vector3.RIGHT, bend * (0.45 if i == 0 else 1.3) + 0.12 * tongue)
		at += turn * Vector3(0, 0, 0.58) * tongue_k * size


func _rest_at(b: int) -> Vector3:
	return skeleton.get_bone_global_rest(b).origin * size


## Ponto no meio da boca, no mundo.
func mouth_at() -> Vector3:
	return head * (_rest_at(skeleton.get_bone_count() - 1) + Vector3(0, 0, 0.03))


## Distancia (no chao) de um ponto ate a pele do corpo, e para que lado sair.
## Devolve [distancia, direcao, indice do osso].
func near(p: Vector3, from := 0, to := -1) -> Array:
	var best := 1e9
	var bi := 0
	var last := count - 1 if to < 0 else to
	for i in range(from, last + 1):
		var c := body[i]
		if absf(c.y - p.y) > 1.7 * size:
			continue
		var d := Vector2(p.x - c.x, p.z - c.z).length() - radius(i)
		if d < best:
			best = d
			bi = i
	var out := p - body[bi]
	out.y = 0.0
	return [best, out.normalized() if out.length() > 0.01 else sides[bi], bi]
