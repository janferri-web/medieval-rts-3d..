class_name LuzPintada
extends RefCounted
## Luz pintada da vila, uma para a noite e outra para o dia: em vez de lampadas de
## verdade, o clarao de cada lampiao e janela fica gravado num mapa visto de cima,
## e os predios e o chao so leem esse mapa. O relogio (DayCycle) mistura os dois.
## Noite: r = forca, g = altura da chama, b e a = para que lado ela esta.
## Dia: r = canto escuro ao pe das paredes, g = altura do chao.

const PX := 1.0  # metros por ponto
const X0 := -140.0
const Z0 := -200.0
const W := 300
const H := 330
const LOW := -6.0  # alturas guardadas: de LOW ate LOW + TALL
const TALL := 80.0
const REACH := 10.0  # ate onde vai o clarao

const CODE := """
global uniform sampler2D vila_noite_mapa;
global uniform sampler2D vila_dia_mapa;
global uniform vec2 vila_luz;  // x = luzes acesas, y = pintura ligada (so na vila)
vec2 vila_uv(vec3 p, vec3 n) {
	return (p.xz + n.xz * 0.8 - vec2(%s, %s)) / vec2(%s, %s);
}
// quanto do dia sobra num canto, de 0.5 a 1
float vila_canto(vec3 p, vec3 n) {
	if (vila_luz.y < 0.5) {
		return 1.0;
	}
	vec2 d = textureLod(vila_dia_mapa, vila_uv(p, n), 0.0).rg;
	float up = abs(p.y - (d.g * %s + %s));
	return 1.0 - d.r * 0.5 * (1.0 - smoothstep(0.0, 2.6, up));
}
vec3 vila_clarao(vec3 p, vec3 n) {
	if (vila_luz.x < 0.01) {
		return vec3(0.0);
	}
	vec4 t = textureLod(vila_noite_mapa, vila_uv(p, n), 0.0);
	vec3 to = vec3((t.b - 0.5) * 20.0, t.g * %s + %s - p.y, (t.a - 0.5) * 20.0);
	float up = to.y / 5.0;
	to.xz += n.xz * 0.8;  // o mapa foi lido um passo fora da parede: volta para ela
	// luz que contorna: a parede que segura a tocha tambem se acende
	float face = max((dot(n, normalize(to + vec3(0.0, 0.001, 0.0))) + 0.45) / 1.45, 0.1);
	return vec3(1.0, 0.62, 0.3) * t.r * t.r * face * vila_luz.x * 1.5 / (1.0 + up * up);
}
""" % [X0, Z0, W * PX, H * PX, TALL, LOW, TALL, LOW]

static var _known := false


## Os shaders que usam a pintura precisam que estes nomes existam antes deles.
static func names() -> void:
	if _known:
		return
	_known = true
	RenderingServer.global_shader_parameter_add("vila_noite_mapa", RenderingServer.GLOBAL_VAR_TYPE_SAMPLER2D, null)
	RenderingServer.global_shader_parameter_add("vila_dia_mapa", RenderingServer.GLOBAL_VAR_TYPE_SAMPLER2D, null)
	RenderingServer.global_shader_parameter_add("vila_luz", RenderingServer.GLOBAL_VAR_TYPE_VEC2, Vector2.ZERO)


var v: Abrigo
var lights: Array = []  # [ponto, forca]
var near: Array = []  # luz -> predios em volta
var stains: Array = []  # luz -> [x0, z0, lado, forca de cada ponto]
var rows: Array = []  # linha -> bytes do dia
var night: ImageTexture
var day: ImageTexture


func setup(map: Abrigo) -> void:
	v = map
	for l: Array in v.lamps:
		lights.append([l[0], l[1]])
	for p: Array in v.night_panes:
		var t: Transform3D = p[0]
		if v.pane_lit(t.origin):
			lights.append([t.origin + t.basis.z.normalized() * 0.5, 0.42])
	stains.resize(lights.size())
	rows.resize(H)
	for l: Array in lights:
		var list: Array = []
		for q: Array in v.pads:
			if Vector2(l[0].x - q[0], l[0].z - q[1]).length() < REACH + Vector2(q[2], q[3]).length():
				list.append(q)
		near.append(list)
	# _near guarda o que ja procurou: preenche antes de repartir entre as linhas
	for z in H:
		for x in range(0, W, 4):
			v._near(X0 + x * PX, Z0 + z * PX)
	WorkerThreadPool.wait_for_group_task_completion(WorkerThreadPool.add_group_task(_stain, lights.size(), -1, true))
	WorkerThreadPool.wait_for_group_task_completion(WorkerThreadPool.add_group_task(_day_row, H, -1, true))
	night = ImageTexture.create_from_image(_gather())
	var bytes := PackedByteArray()
	for r: PackedByteArray in rows:
		bytes.append_array(r)
	day = ImageTexture.create_from_image(Image.create_from_data(W, H, false, Image.FORMAT_RG8, bytes))
	rows.clear()
	stains.clear()
	near.clear()
	RenderingServer.global_shader_parameter_set("vila_noite_mapa", night)
	RenderingServer.global_shader_parameter_set("vila_dia_mapa", day)


## Clarao de uma luz, com a sombra dos predios no caminho.
func _stain(i: int) -> void:
	var at: Vector3 = lights[i][0]
	var power: float = lights[i][1]
	var reach := REACH * lerpf(0.5, 1.0, power)
	var n := ceili(reach / PX) * 2 + 1
	var cx := floori((at.x - X0) / PX) - n / 2
	var cz := floori((at.z - Z0) / PX) - n / 2
	var out := PackedFloat32Array()
	out.resize(n * n)
	var from := Vector2(at.x, at.z)
	for j in n:
		for k in n:
			var p := Vector2(X0 + (cx + k + 0.5) * PX, Z0 + (cz + j + 0.5) * PX)
			var d := p.distance_to(from)
			if d >= reach:
				continue
			var f := pow(1.0 - d / reach, 1.4) * power
			for q: Array in near[i]:
				if _crosses(from, p, q):
					f *= 0.12
					break
			out[j * n + k] = f
	stains[i] = [cx, cz, n, out]


## O caminho em linha reta atravessa o predio? (quem esta dentro dele nao conta)
static func _crosses(a: Vector2, b: Vector2, q: Array) -> bool:
	var mid := Vector2(q[0], q[1])
	var ra := a - mid
	var rb := b - mid
	# mesma conta de Abrigo._pad_dist, sem a folga de 0.7 da calcada
	var la := Vector2(ra.x * q[4] - ra.y * q[5], ra.x * q[5] + ra.y * q[4])
	var lb := Vector2(rb.x * q[4] - rb.y * q[5], rb.x * q[5] + rb.y * q[4])
	var h := Vector2(q[2] - 1.0, q[3] - 1.0)
	if absf(la.x) < h.x and absf(la.y) < h.y:
		return false
	var t0 := 0.0
	var t1 := 1.0
	for ax in 2:
		var d := lb[ax] - la[ax]
		if absf(d) < 0.0001:
			if absf(la[ax]) > h[ax]:
				return false
			continue
		var u := (-h[ax] - la[ax]) / d
		var w := (h[ax] - la[ax]) / d
		t0 = maxf(t0, minf(u, w))
		t1 = minf(t1, maxf(u, w))
	return t0 < t1


func _gather() -> Image:
	var force := PackedFloat32Array()
	force.resize(W * H)
	var tall := force.duplicate()
	var dx := force.duplicate()
	var dz := force.duplicate()
	for i in lights.size():
		var at: Vector3 = lights[i][0]
		var s: Array = stains[i]
		var n: int = s[2]
		var f: PackedFloat32Array = s[3]
		for j in n:
			var z: int = s[1] + j
			if z < 0 or z >= H:
				continue
			for k in n:
				var x: int = s[0] + k
				var a := f[j * n + k]
				if a <= 0.0 or x < 0 or x >= W:
					continue
				var o := z * W + x
				force[o] += a
				tall[o] += a * at.y
				dx[o] += a * (at.x - X0 - (x + 0.5) * PX)
				dz[o] += a * (at.z - Z0 - (z + 0.5) * PX)
	var b := PackedByteArray()
	b.resize(W * H * 4)
	for o in W * H:
		var a := force[o]
		if a <= 0.0:
			continue
		b[o * 4] = clampi(roundi(minf(a, 1.0) * 255.0), 0, 255)
		b[o * 4 + 1] = clampi(roundi((tall[o] / a - LOW) / TALL * 255.0), 0, 255)
		b[o * 4 + 2] = clampi(roundi((dx[o] / a / 20.0 + 0.5) * 255.0), 0, 255)
		b[o * 4 + 3] = clampi(roundi((dz[o] / a / 20.0 + 0.5) * 255.0), 0, 255)
	return Image.create_from_data(W, H, false, Image.FORMAT_RGBA8, b)


func _day_row(j: int) -> void:
	var r := PackedByteArray()
	r.resize(W * 2)
	var z := Z0 + (j + 0.5) * PX
	for i in W:
		var x := X0 + (i + 0.5) * PX
		var q := v._pad_dist(x, z).x + 0.7  # metros ate a parede
		var dark := exp(-maxf(q, 0.0) / 1.1) if q > -1.5 else 0.0
		r[i * 2] = roundi(clampf(dark, 0.0, 1.0) * 255.0)
		r[i * 2 + 1] = clampi(roundi((v.ground(x, z) - LOW) / TALL * 255.0), 0, 255)
	rows[j] = r


## Hora do relogio: quanto das luzes esta aceso.
static func hour(lit: float, on := true) -> void:
	RenderingServer.global_shader_parameter_set("vila_luz", Vector2(lit, 1.0) if on else Vector2.ZERO)
