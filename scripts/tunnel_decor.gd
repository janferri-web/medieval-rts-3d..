class_name TunnelDecor
extends RefCounted
## P3, o Tunel dos Dois Nos: do cais (R4) ate a doca escondida (P4). O verde do
## rio some aos poucos; la dentro mandam a pedra cinza e a areia fina. Duas
## duplas de alcas de corda contam a historia, todas na parede da esquerda de
## quem entra, a unica que nao se ve do rio.

const FROM := 1.03  # z da boca
const PAIRS := [14.5, 22.2]  # metro do meio de cada dupla
const TOPS := [1.44, 1.39]  # borda de cima da placa, sobre o piso
const GAP := 0.58  # entre as duas placas de uma dupla
const SAND_TO := 27.5
## [metro, lado (-1 esquerda), peca, escala, afastamento, altura, giro]
const NATURE := [
	[2.4, -1, "pedra", 0.36, 0.163, -0.029, 0.0], [3.1, -1, "capim", 0.62, 0.154, -0.012, 0.0],
	[4.1, 1, "alga", 0.43, 0.0, 1.19, 0.0], [4.9, 1, "pedra", 0.265, 0.128, -0.033, 180.0],
	[6.7, -1, "raiz", 0.88, -0.05, 1.72, 0.0], [7.2, -1, "alga", 0.32, 0.0, 0.92, 0.0],
	[9.4, -1, "pedra", 0.32, 0.15, -0.024, 0.0], [28.9, 1, "pedra", 0.28, 0.13, -0.026, 180.0],
]
## Desgaste na pedra: [metro, lado, altura, meio comprimento, meia altura].
## Os dois primeiros sao das maos; os outros, das caixas que rocavam.
const WORN := [[14.5, -1, 1.12, 0.62, 0.3], [22.2, -1, 1.06, 0.62, 0.3], [16.9, -1, 0.66, 0.34, 0.06], [18.1, -1, 0.73, 0.22, 0.05], [18.75, -1, 0.68, 0.28, 0.06]]

## Parede: a mesma pedra do resto do mapa; dentro d'agua ela perde o verde e o
## reflexo do sol conforme se afasta da boca.
const WALL := MapMaterials.FLAT_HEAD + RiverProps.CAUSTIC + """
uniform sampler2DArray tex_color : source_color, repeat_enable, filter_linear_mipmap;
uniform vec4 worn[5];
uniform vec4 worn_dir[5];
varying vec3 wpos;
void vertex() {
	wn = MODEL_NORMAL_MATRIX * NORMAL;
	wpos = (MODEL_MATRIX * vec4(VERTEX, 1.0)).xyz;
}
void fragment() {
	vec3 n = normalize(wn);
	vec3 dry = srgb(COLOR.rgb) * side(n);
	float deep = smoothstep(0.5, -11.0, wpos.z);
	vec2 up_uv = wpos.xz;
	vec2 wall_uv = vec2(abs(n.x) > abs(n.z) ? wpos.z : wpos.x, wpos.y);
	float flat_k = smoothstep(0.62, 0.8, abs(n.y));
	vec4 g = mix(texture(tex_color, vec3(wall_uv * 0.5, 5.0)), texture(tex_color, vec3(up_uv * 0.5, 5.0)), flat_k);
	float a = mix(texture(tex_color, vec3(wall_uv * 0.21 + 0.3, 0.0)).a, texture(tex_color, vec3(up_uv * 0.21 + 0.3, 0.0)).a, flat_k);
	float big = texture(tex_color, vec3(wall_uv * 0.083 + 0.1, 3.0)).a;
	float slime = smoothstep(0.35, 0.75, a + 0.35 * smoothstep(-1.6, 0.0, wpos.y) * (1.0 - deep) + 0.2 * n.y - deep * 0.24);
	vec3 wet = dry * mix(0.45 + g.a * 0.75, 0.2 + g.a * 1.25, deep * 0.7) * mix(1.0, 0.72 + big * 0.6, deep);
	float grey = dot(wet, vec3(0.3, 0.59, 0.11));
	wet = mix(wet, grey * vec3(0.8, 1.06, 1.0), deep * 0.85);  // ardosia
	vec3 moss = mix(vec3(0.035, 0.055, 0.018), vec3(0.022, 0.032, 0.024), deep) * (0.6 + a);
	vec3 c = mix(wet, moss, slime * mix(0.8, 0.5, deep));
	// veios de sal mineral no teto, curtos e interrompidos
	float run = up_uv.x * 2.3 + up_uv.y * 1.1 + 1.6 * sin(up_uv.y * 1.7 + big * 3.0) + 0.35 * sin(up_uv.x * 7.0 + up_uv.y * 4.0);
	float vein = 1.0 - smoothstep(0.0, 0.03 + 0.1 * a, abs(sin(run)));
	c += vec3(0.05, 0.056, 0.05) * vein * smoothstep(0.5, 0.62, big + (a - 0.5) * 0.5) * smoothstep(-0.35, -0.7, n.y) * deep;
	// pedra lisa e clara onde a mao ou a carga passava; a junta funda fica
	for (int i = 0; i < 5; i++) {
		vec3 q = wpos - worn[i].xyz;
		float r = length(vec2(dot(q, worn_dir[i].xyz) / worn[i].w, q.y / worn_dir[i].w));
		float k = smoothstep(1.0, 0.35, r + (a - 0.5) * 0.7) * smoothstep(1.4, 1.0, length(q)) * smoothstep(0.3, 0.6, g.a);
		c = mix(c, vec3(0.105, 0.108, 0.098) * (0.7 + 0.4 * g.a), k * 0.55);
	}
	c *= 1.0 + caustic(wpos.xz + wpos.y * 0.4) * 0.8 * clamp(n.y + 0.5, 0.0, 1.0) * (1.0 - smoothstep(0.0, -6.0, wpos.z));
	ALBEDO = wpos.y < 0.06 ? c : dry;
	ROUGHNESS = 1.0;
}
"""
## Areia fina sobre o piso: a mesma do leito, com seixo junto das paredes.
## COLOR.r = quanto e beira; COLOR.g = onde a areia afina ate a pedra.
const SAND := MapMaterials.FLAT_HEAD + RiverProps.CAUSTIC + """
uniform sampler2DArray tex_color : source_color, repeat_enable, filter_linear_mipmap_anisotropic;
varying vec3 wpos;
void vertex() {
	wn = NORMAL;
	wpos = VERTEX;
}
void fragment() {
	vec3 n = normalize(wn);
	vec2 p = wpos.xz;
	float deep = smoothstep(0.5, -11.0, wpos.z);
	vec4 peb = texture(tex_color, vec3(p * 0.42, 11.0));
	vec4 dirt = texture(tex_color, vec3(p * 0.3, 1.0));
	float big = texture(tex_color, vec3(p * 0.045, 0.0)).a * 0.6 + texture(tex_color, vec3(p * 0.017 + 0.4, 3.0)).a * 0.4;
	float wave = sin(p.x * 5.5 + 2.2 * sin(p.y * 0.8) + big * 9.0);
	vec3 sand = vec3(0.30, 0.255, 0.165) * (0.62 + dirt.a * 0.6) * (1.0 + 0.09 * wave);
	sand = mix(sand, vec3(0.105, 0.112, 0.096) * (0.55 + dirt.a * 0.8), deep);
	float ps = smoothstep(0.5, 0.62, mix(big, 0.36, deep) + COLOR.r * 0.3 + (peb.a - 0.5) * 0.4);
	vec3 stone = mix(vec3(dot(peb.rgb, vec3(0.33))), peb.rgb, 0.5) * mix(vec3(0.72, 0.74, 0.64), vec3(0.27, 0.32, 0.3), deep);
	vec3 b = mix(sand, stone, ps);
	// onde a camada afina, aparece o piso escuro
	vec4 g = texture(tex_color, vec3(p * 0.5, 5.0));
	float bare = smoothstep(0.5, 0.66, COLOR.g + (dirt.a - 0.5) * 0.7 + (g.a - 0.5) * 0.35);
	b = mix(b, vec3(0.036, 0.047, 0.044) * (0.35 + g.a * 1.1), bare * 0.85);
	b *= 1.0 + caustic(p + wpos.y * 0.4) * 0.75 * (1.0 - smoothstep(0.0, -6.0, wpos.z));
	ALBEDO = b * mix(1.0, 0.8 + 0.2 * n.y, deep);
	ROUGHNESS = 1.0;
}
"""

var d: RiverDecor
var v: Abrigo
var line: PackedVector3Array
var tube: Dictionary


func _init(decor: RiverDecor) -> void:
	d = decor
	v = d.v
	for t: Dictionary in v.under.tubes:
		if t["pts"] == v.doca_line():
			tube = t
	line = tube["pts"]
	_walls()
	_sand()
	_nature()
	_loops()


## Ponto da parede: a `far` metros da boca, `h` acima do piso, lado -1 ou 1.
## Base: z sai da pedra para a agua, y para cima.
static func wall(tb: Dictionary, far: float, h: float, side: float, lean := 0.0) -> Transform3D:
	var pts: PackedVector3Array = tb["pts"]
	var at := Abrigo.on_line(pts, far)
	var i := 0
	var rest := far
	while i < pts.size() - 2 and rest > pts[i].distance_to(pts[i + 1]):
		rest -= pts[i].distance_to(pts[i + 1])
		i += 1
	var u := clampf(rest / pts[i].distance_to(pts[i + 1]), 0.0, 1.0)
	var w := lerpf(tb["w"][i], tb["w"][i + 1], u)
	var tall := lerpf(tb["h"][i], tb["h"][i + 1], u)
	var last := Vector2(w, 0.0)
	var x := w
	var tilt := 0.0
	for s in range(1, Underground.SIDES):  # os mesmos lados retos da malha
		var a := PI * s / (Underground.SIDES - 1)
		var q := Vector2(signf(cos(a)) * pow(absf(cos(a)), 0.62) * w, pow(maxf(sin(a), 0.0), 0.62) * tall)
		if q.y >= h:
			x = lerpf(last.x, q.x, (h - last.y) / (q.y - last.y))
			tilt = atan2(last.x - q.x, q.y - last.y)
			break
		last = q
	var out := at.basis.x * -side
	var b := Basis(Vector3.UP.cross(out), Vector3.UP, out)
	b = Basis(b.x, tilt * lean) * b
	return Transform3D(b, at.origin + at.basis.x * side * x + Vector3.UP * h)


func _walls() -> void:
	var m := RiverProps.material("p3_parede", WALL, "")
	var pos := PackedVector4Array()
	var way := PackedVector4Array()
	for e: Array in WORN:
		var t := wall(tube, e[0], e[2], e[1])
		pos.append(Vector4(t.origin.x, t.origin.y, t.origin.z, e[3]))
		way.append(Vector4(t.basis.x.x, t.basis.x.y, t.basis.x.z, e[4]))
	m.set_shader_parameter("worn", pos)
	m.set_shader_parameter("worn_dir", way)
	(tube["node"] as MeshInstance3D).material_override = m


func _sand() -> void:
	var ns := FastNoiseLite.new()
	ns.frequency = 0.45
	ns.seed = 33
	const ACROSS := 8
	const STEP := 0.5
	var kit := RockKit.new()
	var rows := int(SAND_TO / STEP) + 1
	for j in rows:
		var far := j * STEP
		var at := Abrigo.on_line(line, maxf(far, 0.001))
		var w := absf((at.affine_inverse() * wall(tube, far, 0.0, 1.0).origin).x)
		var end := smoothstep(SAND_TO, SAND_TO - 4.0, far)
		for i in ACROSS + 1:
			var u := float(i) / ACROSS * 2.0 - 1.0
			var p := at * Vector3(u * w, 0, 0)
			var edge := smoothstep(0.55, 1.0, absf(u))
			var bump := ns.get_noise_2d(p.x, p.z)
			# na beira a areia se acumula
			var h := 0.02 + bump * 0.012 + edge * (0.045 + 0.03 * bump)
			h = lerpf(0.006, h, smoothstep(0.0, 2.5, far)) * end + 0.004
			kit.v.append(p + Vector3.UP * h)
			kit.c.append(Color(edge, clampf(0.42 + bump * 0.7 - edge * 0.4, 0.0, 1.0) * smoothstep(1.0, 6.0, far) + (1.0 - end), 0))
			kit.n.append(Vector3.UP)
	for j in rows - 1:
		for i in ACROSS:
			var a := j * (ACROSS + 1) + i
			var b := a + ACROSS + 1
			kit.ix.append_array([a, b, a + 1, a + 1, b, b + 1])
	for j in rows:  # normais pela malha
		for i in ACROSS + 1:
			var a := j * (ACROSS + 1) + i
			var dx := kit.v[mini(i + 1, ACROSS) + j * (ACROSS + 1)] - kit.v[maxi(i - 1, 0) + j * (ACROSS + 1)]
			var dz := kit.v[mini(j + 1, rows - 1) * (ACROSS + 1) + i] - kit.v[maxi(j - 1, 0) * (ACROSS + 1) + i]
			var q := dx.cross(dz).normalized()
			kit.n[a] = q if q.y > 0.0 else -q
	var mi := MeshInstance3D.new()
	mi.name = "Areia do tunel"
	mi.mesh = kit.mesh()
	mi.material_override = RiverProps.material("p3_areia", SAND, "")
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	d.add_child(mi)


func _nature() -> void:
	var lots := {}
	for e: Array in NATURE:
		var kind: String = e[2]
		var s: float = e[3]
		var on_floor := kind in ["pedra", "capim"]
		var t := wall(tube, e[0], 0.0 if on_floor else e[5], e[1])
		t.origin += t.basis.z * float(e[4]) + (Vector3.UP * float(e[5]) if on_floor else Vector3.ZERO)
		var b := t.basis * Basis(Vector3.UP, deg_to_rad(e[6]))
		match kind:
			"pedra":
				b = b * Basis.from_scale(Vector3.ONE * s * 1.2 / RiverProps.mesh("r1_pedra_rio").get_aabb().size.x)
			"capim":
				b = b * Basis.from_scale(Vector3(0.6, 1.0, 0.45) * s * 0.757)
			"alga":
				b = b * Basis(Vector3.RIGHT, deg_to_rad(-14.0)).scaled(Vector3.ONE * s)
			"raiz":
				b = b * Basis(Vector3.RIGHT, deg_to_rad(-12.0)).scaled(Vector3.ONE * s)
		if not lots.has(kind):
			lots[kind] = []
		lots[kind].append(Transform3D(b, t.origin))
	d.tunnel = lots
	d._multi(RiverProps.mesh("r1_pedra_rio"), lots["pedra"], RiverProps.relic("r1_pedra_rio", {"tint": Vector3(0.62, 0.68, 0.67), "keep": 0.3, "moss": 0.22, "dirt": 0.5}), 30.0, false)
	d._multi(RiverProps.ribbon_grass(9, 3, 1), lots["capim"], RiverProps.low_weed(), 30.0, false)
	d._multi(RiverProps.hanging_weed(), lots["alga"], RiverProps.weed(), 30.0, false)
	d._multi(RiverProps.mesh("r3_raizes_arco"), lots["raiz"], RiverProps.relic("r3_raizes_arco", {"tint": Vector3(0.95, 0.8, 0.68), "keep": 0.8, "moss": 0.1, "dirt": 0.4}), 30.0, false)


## Duas duplas iguais na altura e no no; so a ultima corda esta cortada.
func _loops() -> void:
	var mat := RiverProps.relic("p3_alca", {"both": true, "tint": Vector3(1.0, 1.0, 1.0), "keep": 0.72, "moss": 0.0, "dirt": 0.35})
	for k in 2:
		for s: int in [-1, 1]:
			var id := "p3_alca_inteira"
			if k == 0 and s > 0:
				id = "p3_alca_inteira_b"
			elif k == 1 and s > 0:
				id = "p3_alca_cortada"
			var mi := MeshInstance3D.new()
			mi.name = "Alca %d%s" % [k + 1, "a" if s < 0 else "b"]
			mi.mesh = RiverProps.mesh(id)
			mi.material_override = mat
			mi.transform = wall(tube, PAIRS[k] + s * GAP / 2.0, TOPS[k], -1.0, 1.0)
			mi.visibility_range_end = 26.0
			mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
			d.add_child(mi)
			d.loops.append(mi)
