class_name Goods
extends RefCounted
## O que se recolhe pelo mundo para vender: peixes, espolios de inimigos,
## tesouros, minerios e coisas da natureza. Ficam na Bolsa (Bag). O preco e fixo
## e sai da raridade. Os modelos sao feitos por contas, um por item.

enum { COMMON, UNCOMMON, RARE, UNIQUE }
const RARITY := ["Comum", "Incomum", "Raro", "Único"]
const TINT := [Color(0.72, 0.78, 0.88), Color(0.5, 0.86, 0.6), Color(0.5, 0.72, 1.0), Color(1.0, 0.78, 0.36)]
const FISH := "Peixe"
const SPOIL := "Espólio"
const TREASURE := "Tesouro"
const ORE := "Minério"
const WILD := "Natureza"
const COINS := "moedas"  # vai direto para o saldo, nao ocupa espaco

## price: moedas por unidade; stack: quantos cabem num espaco da bolsa.
const ITEMS := {
	"carpa": {"name": "Carpa", "kind": FISH, "rare": COMMON, "price": 12, "stack": 5, "about": "Peixe gordo do fundo do rio. Come-se ou vende-se."},
	"ayu": {"name": "Ayu", "kind": FISH, "rare": COMMON, "price": 8, "stack": 5, "about": "Pequeno e arisco. Tem gosto de melão."},
	"namazu": {"name": "Namazu", "kind": FISH, "rare": UNCOMMON, "price": 45, "stack": 2, "about": "O bagre que faz a terra tremer. Só se entrega depois de brigar."},
	"dourada": {"name": "Carpa Dourada", "kind": FISH, "rare": RARE, "price": 120, "stack": 2, "about": "Dizem que dá sorte a quem a solta. E moedas a quem a vende."},
	"espada_velha": {"name": "Espada enferrujada", "kind": SPOIL, "rare": COMMON, "price": 14, "stack": 3, "about": "Já não corta. O ferro ainda serve."},
	"placa_armadura": {"name": "Placa de armadura", "kind": SPOIL, "rare": COMMON, "price": 9, "stack": 5, "about": "Lâminas de ferro presas com cordão vermelho."},
	"amuleto": {"name": "Amuleto dos mortos", "kind": SPOIL, "rare": UNCOMMON, "price": 30, "stack": 5, "about": "Papel e osso. Não protegeu o antigo dono."},
	"mascara": {"name": "Máscara rachada", "kind": SPOIL, "rare": UNCOMMON, "price": 40, "stack": 3, "about": "O rosto de um shinobi. O outro ninguém viu."},
	"lagrima": {"name": "Lágrima da Pranteadora", "kind": SPOIL, "rare": RARE, "price": 90, "stack": 3, "about": "Fria como o quarto onde ela chorava."},
	"leque_dama": {"name": "Leque da Dama", "kind": SPOIL, "rare": UNIQUE, "price": 300, "stack": 1, "about": "Varetas de aço e seda vermelha. Era a arma preferida dela."},
	"moeda_antiga": {"name": "Moeda antiga", "kind": TREASURE, "rare": UNCOMMON, "price": 20, "stack": 10, "about": "De um rei de quem ninguém lembra o nome."},
	"anel_rubi": {"name": "Anel de rubi", "kind": TREASURE, "rare": RARE, "price": 85, "stack": 3, "about": "Ouro gasto por dentro. Foi usado a vida toda."},
	"calice": {"name": "Cálice de prata", "kind": TREASURE, "rare": RARE, "price": 110, "stack": 2, "about": "Escurecido pela água, mas é prata de verdade."},
	"idolo_jade": {"name": "Ídolo de jade", "kind": TREASURE, "rare": UNIQUE, "price": 260, "stack": 1, "about": "Um elefante talhado numa pedra só. Só existe um."},
	"ferro": {"name": "Minério de ferro", "kind": ORE, "rare": COMMON, "price": 8, "stack": 10, "about": "Pedra pesada, com veios cor de ferrugem."},
	"ametista": {"name": "Ametista bruta", "kind": ORE, "rare": UNCOMMON, "price": 35, "stack": 5, "about": "Um pedaço do brilho roxo da caverna."},
	"pepita": {"name": "Pepita de ouro", "kind": ORE, "rare": RARE, "price": 75, "stack": 5, "about": "Pequena e pesada. Os mineiros deixaram passar."},
	"coracao_ametista": {"name": "Coração de ametista", "kind": ORE, "rare": UNIQUE, "price": 240, "stack": 1, "about": "Um cristal inteiro, claro por dentro. Só existe um."},
	"cogumelo": {"name": "Cogumelo do vale", "kind": WILD, "rare": COMMON, "price": 5, "stack": 10, "about": "Chapéu castanho, cheiro de terra molhada."},
	"cogumelo_lua": {"name": "Cogumelo da lua", "kind": WILD, "rare": UNCOMMON, "price": 24, "stack": 5, "about": "Brilha de leve no escuro. Ninguém o come duas vezes."},
	"flor_lua": {"name": "Flor da lua", "kind": WILD, "rare": COMMON, "price": 10, "stack": 10, "about": "Branca, abre só de noite."},
	"raiz_dourada": {"name": "Raiz dourada", "kind": WILD, "rare": RARE, "price": 60, "stack": 5, "about": "Erva rara. Os curandeiros pagam bem por ela."},
	"concha": {"name": "Concha do rio", "kind": WILD, "rare": COMMON, "price": 6, "stack": 10, "about": "Cheia de pontas por fora, lisa por dentro."},
	"madreperola": {"name": "Madrepérola", "kind": WILD, "rare": UNCOMMON, "price": 38, "stack": 5, "about": "Uma concha grande que muda de cor na luz."},
}
## O que se vende mas nao vai na bolsa: armas de arremesso, erva, machado e perola.
const GEAR := {
	"kunai_pequena": [2, COMMON], "kunai_classica": [4, COMMON], "shuriken_4": [2, COMMON], "shuriken_8": [1, COMMON],
	"shuriken_gigante": [12, UNCOMMON], "remedio": [6, COMMON], "machado_do_leao": [350, UNIQUE], "perola_deusa_aguas": [400, UNIQUE],
}

const DIR := "res://assets/market/"

static var _mats := {}
static var _made := {}  # modelo ja feito: [[malha, material, posicao], ...]
static var _props := {}


static func price(id: String) -> int:
	return int(ITEMS[id]["price"]) if ITEMS.has(id) else int(GEAR[id][0]) if GEAR.has(id) else 0


static func rare(id: String) -> int:
	return int(ITEMS[id]["rare"]) if ITEMS.has(id) else int(GEAR[id][1]) if GEAR.has(id) else COMMON


static func title(id: String) -> String:
	if ITEMS.has(id):
		return ITEMS[id]["name"]
	if Arms.ITEMS.has(id):
		return Arms.ITEMS[id]["name"]
	if Materials.ITEMS.has(id):
		return Materials.ITEMS[id]["name"]
	if Throwables.ITEMS.has(id):
		return String(Throwables.ITEMS[id]["name"]).get_slice(" (", 0)
	return "Erva medicinal" if id == "remedio" else "Moedas" if id == COINS else id


## Vida que o peixe devolve (0 = nao se come).
static func heal(id: String) -> float:
	return float(FishSchool.SPECIES[id]["heal"]) if FishSchool.SPECIES.has(id) else 0.0


# ------------------------------------------------------------------ modelos

## metal, aspereza e brilho proprio; a cor vem dos vertices.
static func skin(metal: float, rough: float, glow := Color.BLACK, grain := 0.0) -> StandardMaterial3D:
	var key := [metal, rough, glow, grain]
	if not _mats.has(key):
		var m := StandardMaterial3D.new()
		m.vertex_color_use_as_albedo = true
		m.vertex_color_is_srgb = true
		m.metallic = metal
		m.roughness = rough
		m.cull_mode = BaseMaterial3D.CULL_DISABLED
		if metal > 0.7:
			m.metallic = metal * 0.85  # ouro e prata ainda tem cor na sombra
		if metal > 0.4 or rough < 0.35:  # fio de luz na borda: nao some no escuro
			m.rim_enabled = true
			m.rim = 0.35
			m.rim_tint = 0.5
		if glow != Color.BLACK:
			m.emission_enabled = true
			m.emission = glow
		if grain > 0.0:  # irregularidade da superficie, para nao parecer plastico
			m.normal_enabled = true
			m.normal_texture = load(DIR + "grao_relevo.jpg")
			m.normal_scale = grain
			m.uv1_triplanar = true
			m.uv1_scale = Vector3.ONE * 7.0
		_mats[key] = m
	return _mats[key]


## Perfil girado em volta do eixo Y, com normais suaves: [[raio, altura], ...].
static func lathe(profile: Array, col: Color, sides := 18, tone := Callable()) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in profile.size():
		for j in sides + 1:
			var a := TAU * j / sides
			st.set_color(tone.call(i, a) if tone.is_valid() else col)
			st.set_smooth_group(0)
			st.add_vertex(Vector3(sin(a) * float(profile[i][0]), profile[i][1], cos(a) * float(profile[i][0])))
	for i in profile.size() - 1:
		for j in sides:
			var p := i * (sides + 1) + j
			for q: int in [p, p + sides + 1, p + 1, p + 1, p + sides + 1, p + sides + 2]:
				st.add_index(q)
	st.generate_normals()
	return st.commit()


static func _put(to: Node3D, mesh: Mesh, mat: Material, t := Transform3D.IDENTITY) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = mesh
	mi.material_override = mat
	mi.transform = t
	mi.visibility_range_end = 30.0
	to.add_child(mi)
	return mi


## Grade virada em malha lisa dos dois lados: point(u, v) com u e v de 0 a 1.
static func sheet(nu: int, nv: int, point: Callable, tone: Callable) -> ArrayMesh:
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	st.set_smooth_group(0)
	for j in nv + 1:
		for i in nu + 1:
			var u := float(i) / nu
			var v := float(j) / nv
			st.set_color(tone.call(u, v) if tone.is_valid() else Color.WHITE)
			st.set_uv(Vector2(u, v))
			st.add_vertex(point.call(u, v))
	for j in nv:
		for i in nu:
			var q := j * (nu + 1) + i
			for k: int in [q, q + 1, q + nu + 1, q + 1, q + nu + 2, q + nu + 1]:
				st.add_index(k)
	st.generate_normals()
	st.generate_tangents()
	return st.commit()


## Objeto de assets/market: [malha, material, posicao].
static func prop(file: String) -> Array:
	if not _props.has(file):
		var s: Node = load(DIR + file + ".glb").instantiate()
		var mi: MeshInstance3D = s if s is MeshInstance3D else s.find_children("*", "MeshInstance3D", true, false)[0]
		var t := Transform3D.IDENTITY
		var n: Node = mi
		while n is Node3D:
			t = (n as Node3D).transform * t
			n = n.get_parent()
		var m := mi.get_active_material(0) as BaseMaterial3D
		if "latao" in file or file == "lampiao_diya" or file == "vaso_alto":  # latao polido: debaixo do telhado o original some
			m = m.duplicate()
			m.albedo_color = Color(1.0, 0.86, 0.6)
			m.metallic = 0.75
			m.emission_enabled = true
			m.emission_texture = m.albedo_texture
			m.emission_operator = BaseMaterial3D.EMISSION_OP_MULTIPLY
			m.emission = Color(0.42, 0.3, 0.14)
		_props[file] = [mi.mesh, m, t]
		s.free()
	return _props[file]


static func _prop(to: Node3D, file: String, t := Transform3D.IDENTITY, mat: Material = null) -> MeshInstance3D:
	var p := prop(file)
	return _put(to, p[0], mat if mat else p[1], t * (p[2] as Transform3D))


static func _shader(key: String, code: String, params := {}) -> ShaderMaterial:
	var full := [key, params]
	if not _mats.has(full):
		if not _mats.has(key):
			var sh := Shader.new()
			sh.code = code
			_mats[key] = sh
		var m := ShaderMaterial.new()
		m.shader = _mats[key]
		for p: String in params:
			m.set_shader_parameter(p, params[p])
		_mats[full] = m
	return _mats[full]


## Pedra preciosa: luz que entra, quebra em facetas e sai do outro lado.
const GEM := """
shader_type spatial;
render_mode cull_disabled;
uniform vec3 deep : source_color = vec3(0.1, 0.0, 0.3);
uniform vec3 lit : source_color = vec3(0.7, 0.4, 1.0);
uniform float glow = 0.6;
uniform float milky = 0.0; // brancura junto da base
uniform float cut = 1.0;
varying vec3 at;
varying vec3 look;
void vertex() {
	at = VERTEX;
	look = (inverse(MODEL_MATRIX) * vec4(CAMERA_POSITION_WORLD, 1.0)).xyz - VERTEX;
}
void fragment() {
	vec3 n = normalize(NORMAL);
	float face = clamp(dot(n, VIEW), 0.0, 1.0);
	vec3 r = refract(-VIEW, n, 0.66);
	vec3 q = at * 26.0 + r * 2.2;
	float a = abs(fract(dot(q, vec3(0.37, 0.21, 0.45))) - 0.5) * 2.0;
	float b = abs(fract(dot(q, vec3(-0.41, 0.33, 0.27)) + 0.3) - 0.5) * 2.0;
	float inner = mix(0.45, smoothstep(0.15, 0.95, a * 0.6 + b * 0.4), cut);
	float edge = pow(1.0 - face, 2.5);
	float sun = clamp(dot(normalize(r), normalize(vec3(0.45, -0.7, -0.35))) * 0.5 + 0.5, 0.0, 1.0);
	float k = clamp(inner * 0.62 + sun * sun * 0.5, 0.0, 1.0);
	vec3 c = mix(deep, lit, k * k);
	c = mix(c, vec3(0.9, 0.86, 0.98), milky * COLOR.a);
	ALBEDO = c * COLOR.rgb * 0.5;
	EMISSION = c * COLOR.rgb * glow * (0.35 + 0.65 * sun + 0.5 * inner * inner) + lit * edge * glow * 0.3;
	ROUGHNESS = 0.06;
	METALLIC = 0.0;
	SPECULAR = 0.8;
}
"""
## Madreperola: a cor anda com o angulo.
const NACRE := """
shader_type spatial;
render_mode cull_disabled;
uniform float bands = 1.0;
void fragment() {
	float f = clamp(dot(normalize(NORMAL), VIEW), 0.0, 1.0);
	float w = f * 2.1 + (UV.y * 1.3 + sin(UV.x * 9.0) * 0.16 + sin(UV.y * 21.0 + UV.x * 5.0) * 0.06) * bands;
	vec3 hue = 0.5 + 0.5 * cos(6.2831 * (w + vec3(0.0, 0.36, 0.67)));
	vec3 c = mix(vec3(0.9, 0.88, 0.86), hue, 0.34) * COLOR.rgb;
	ALBEDO = c * 0.86;
	EMISSION = hue * COLOR.rgb * pow(1.0 - f, 2.0) * 0.28;
	ROUGHNESS = 0.2;
	METALLIC = 0.22;
	SPECULAR = 0.7;
}
"""
## Pedra fotografada, com veios de outra cor.
const STONE := """
shader_type spatial;
uniform sampler2D photo : source_color, filter_linear_mipmap;
uniform sampler2D bump : hint_normal, filter_linear_mipmap;
uniform vec3 tint : source_color = vec3(1.0);
uniform vec3 vein : source_color = vec3(1.0);
uniform float veins = 0.0;
uniform float metal = 0.0;
uniform float rough = 0.8;
varying vec3 at;
void vertex() { at = VERTEX; }
float wave(vec3 p) {
	p += sin(p.yzx * 1.7) * 0.9;
	return sin(p.x) * sin(p.y + 1.3) + sin(p.z * 1.4 + p.x * 0.6) * 0.6;
}
void fragment() {
	float g = dot(texture(photo, UV).rgb, vec3(0.333));
	float light = smoothstep(0.05, 0.62, g);
	float v = veins * smoothstep(0.34, 0.05, abs(wave(at * 95.0) + (light - 0.5) * 0.5));
	ALBEDO = mix(tint, vein, v) * (0.35 + light * 1.0);
	NORMAL_MAP = texture(bump, UV).rgb;
	NORMAL_MAP_DEPTH = 1.6;
	METALLIC = max(metal, v * 0.35);
	ROUGHNESS = rough - v * 0.12 + (0.5 - light) * 0.2;
}
"""
## Laca da mascara: olhos, boca, sobrancelhas e a rachadura saem da conta.
const LACQUER := """
shader_type spatial;
render_mode cull_disabled;
void fragment() {
	float u = UV.x * 2.0 - 1.0, v = UV.y, a = abs(u);
	float eye = pow((a - 0.42) / 0.21, 2.0) + pow((v - 0.595 - (a - 0.42) * 0.26) / 0.04, 2.0);
	float mouth = pow(u / 0.52, 2.0) + pow((v - 0.21 - u * u * 0.2) / 0.05, 2.0);
	if (min(eye, mouth) < 1.0) discard;
	vec3 c = vec3(0.42, 0.018, 0.012);
	c *= 0.72 + 0.4 * smoothstep(0.0, 0.7, v) + 0.05 * sin(v * 37.0 + sin(u * 11.0) * 2.0);
	c = mix(c, vec3(0.012, 0.008, 0.01), smoothstep(1.75, 1.25, eye) * 0.85);
	float lip = smoothstep(1.7, 1.45, mouth);
	c = mix(c, vec3(0.62, 0.36, 0.09), lip);
	float brow = smoothstep(0.034, 0.02, abs(v - 0.725 - (a - 0.12) * 0.2 + 0.05 * a * a)) * smoothstep(0.1, 0.16, a) * smoothstep(0.86, 0.72, a);
	c = mix(c, vec3(0.56, 0.31, 0.07), brow);
	float line = abs(u - 0.3 - sin(v * 17.0) * 0.06 - sin(v * 43.0) * 0.022);
	float crack = smoothstep(0.03, 0.012, line * (1.0 + 2.0 * step(v, 0.45))) * smoothstep(0.36, 0.44, v);
	c = mix(c, vec3(0.25, 0.13, 0.07), smoothstep(0.075, 0.03, line) * step(0.42, v) * 0.7);
	c = mix(c, vec3(0.006), crack);
	float worn = smoothstep(0.55, 0.9, sin(u * 23.0 + v * 7.0) * sin(v * 29.0 - u * 9.0) * 0.6 + sin(u * 61.0) * sin(v * 53.0) * 0.45);
	c = mix(c, vec3(0.2, 0.09, 0.05), worn * 0.55);
	ALBEDO = FRONT_FACING ? vec3(0.07, 0.04, 0.03) : c;  // a grade nasce com as costas para a frente
	METALLIC = max(lip, brow) * 0.7;
	ROUGHNESS = 0.2 + worn * 0.45 + crack * 0.6;
	SPECULAR = 0.6;
}
"""
## Seda do leque: noite vermelha, lua de ouro e um galho florido.
const SILK := """
shader_type spatial;
render_mode cull_disabled;
float ball(vec2 p, vec2 c, float r) { return smoothstep(r, r - 0.012, length(p - c)); }
void fragment() {
	float an = (UV.x - 0.5) * 2.2, rr = mix(0.35, 1.0, UV.y);
	vec2 p = vec2(sin(an), cos(an)) * rr;
	vec3 gold = vec3(0.86, 0.52, 0.13);
	vec3 c = mix(vec3(0.16, 0.004, 0.012), vec3(0.58, 0.014, 0.02), smoothstep(0.35, 0.95, rr));
	float m = ball(p, vec2(0.34, 0.66), 0.15);
	float way = p.y - 0.55 - 0.18 * sin(p.x * 3.6 + 0.5) + 0.25 * p.x;
	float twig = smoothstep(0.016, 0.006, abs(way)) * smoothstep(0.42, 0.3, p.x);
	twig = max(twig, smoothstep(0.012, 0.004, abs(p.y - 0.78 - (p.x + 0.3) * 0.9)) * smoothstep(0.16, 0.12, abs(p.x + 0.26)));
	float fl = 0.0, heart = 0.0;
	for (int i = 0; i < 6; i++) {
		float x = -0.62 + float(i) * 0.17;
		vec2 c0 = vec2(x, 0.55 + 0.18 * sin(x * 3.6 + 0.5) - 0.25 * x + (i % 2 == 0 ? 0.045 : -0.04));
		vec2 d = p - c0;
		float t = atan(d.y, d.x) * 2.5 + float(i);
		fl = max(fl, smoothstep(0.06, 0.05, length(d) / (0.62 + 0.38 * abs(cos(t)))));
		heart = max(heart, ball(p, c0, 0.018));
	}
	float metal = max(m, twig);
	c = mix(c, gold, metal);
	c = mix(c, vec3(0.95, 0.72, 0.72), fl);
	c = mix(c, gold, heart);
	float rim = max(smoothstep(0.945, 0.955, UV.y), smoothstep(0.012, 0.006, abs(UV.y - 0.915)));
	c = mix(c, gold, rim);
	ALBEDO = c;
	METALLIC = max(max(metal, heart), rim) * 0.75;
	ROUGHNESS = 0.42;
	SPECULAR = 0.5;
}
"""


static func gem(deep: Color, lit: Color, glow := 0.6, milky := 0.0, cut := 1.0) -> ShaderMaterial:
	return _shader("gem", GEM, {"deep": deep, "lit": lit, "glow": glow, "milky": milky, "cut": cut})


static func _stone(file: String, tint: Color, vein: Color, veins: float, metal: float, rough: float) -> ShaderMaterial:
	var m: BaseMaterial3D = prop(file)[1]
	return _shader("stone", STONE, {"photo": m.albedo_texture, "bump": m.normal_texture, "tint": tint, "vein": vein, "veins": veins, "metal": metal, "rough": rough})


## Material com foto propria (moedas, papel).
static func printed(file: String, metal: float, rough: float, relief := true) -> StandardMaterial3D:
	var key := [file, metal, rough]
	if not _mats.has(key):
		var m := StandardMaterial3D.new()
		m.albedo_texture = load(DIR + file + "_cor.jpg")
		if relief:
			m.normal_enabled = true
			m.normal_texture = load(DIR + file + "_relevo.jpg")
			m.normal_scale = 0.6
		if metal > 0.4:  # na sombra, onde nao ha o que refletir, o ouro nao fica preto
			m.emission_enabled = true
			m.emission_texture = m.albedo_texture
			m.emission_operator = BaseMaterial3D.EMISSION_OP_MULTIPLY
			m.emission = Color(0.3, 0.24, 0.16)
		m.metallic = metal
		m.roughness = rough
		m.cull_mode = BaseMaterial3D.CULL_DISABLED
		_mats[key] = m
	return _mats[key]


## Moeda deitada, com a gravura dos dois lados; hole abre o furo quadrado.
static func coin(r: float, thick: float, hole := 0.0) -> ArrayMesh:
	const N := 32
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	for i in N:
		var ring := []
		for a: float in [TAU * i / N, TAU * (i + 1) / N]:
			var d := Vector3(sin(a), 0, cos(a))
			ring.append([d * r * hole / maxf(absf(d.x), absf(d.z)), d * r * 0.93, d * r])
		for s: float in [1.0, -1.0]:
			var up := Vector3.UP * thick * 0.5
			var pts := [[ring[0][0], 1.0], [ring[1][0], 1.0], [ring[0][1], 1.0], [ring[1][1], 1.0], [ring[0][2], 0.55], [ring[1][2], 0.55]]
			for f: Array in [[0, 2, 1], [1, 2, 3], [2, 4, 3], [3, 4, 5]] + ([] if s < 0.0 else [[4, -4, 5], [5, -4, -5]]):
				if s > 0.0:
					f.reverse()  # a frente do triangulo e no sentido do relogio
				for q: int in f:
					var p: Vector3 = pts[absi(q)][0]
					var high: float = float(pts[absi(q)][1]) * (-1.0 if q < 0 else 1.0)
					st.set_uv(Vector2(p.x, p.z) / (2.0 * r) + Vector2(0.5, 0.5))
					st.set_normal((p.normalized() if 4 in f and 5 in f else Vector3.UP * s + (p.normalized() * 0.7 if absi(q) >= 4 else Vector3.ZERO)).normalized())
					st.add_vertex(p + up * high * s)
			if hole > 0.0 and s > 0.0:
				for q: Array in [[0, 1.0], [0, -1.0], [1, 1.0], [1, 1.0], [0, -1.0], [1, -1.0]]:
					st.set_uv(Vector2(0.5, 0.06))
					st.set_normal(-(pts[q[0]][0] as Vector3).normalized())
					st.add_vertex((pts[q[0]][0] as Vector3) + up * float(q[1]))
	st.generate_tangents()
	return st.commit()


static func _ball(to: Node3D, p: Vector3, r: float, mat: Material, seg := 14) -> void:
	var b := SphereMesh.new()
	b.radius = r
	b.height = r * 2.0
	b.radial_segments = seg
	b.rings = seg / 2
	_put(to, b, mat, Transform3D(Basis.IDENTITY, p))


## Cristal de seis lados, um pouco torto, com ponta e brancura na base (alfa).
static func _crystal(k: MeshKit, p: Vector3, tilt: Basis, r: float, h: float, luck := 0.0) -> void:
	k.xf = Transform3D(tilt, p)
	var ring := func(i: int, y: float, s: float) -> Vector3:
		var a := TAU * i / 6.0 + luck
		var f := s * r * (1.0 + 0.16 * sin(i * 2.4 + luck * 5.0))
		return Vector3(sin(a) * f, y * h, cos(a) * f)
	var tip := Vector3(0.12 * r * sin(luck * 3.0), h, 0.12 * r * cos(luck * 3.0))
	for i in 6:
		var a := TAU * (i + 0.5) / 6.0 + luck
		var out := Vector3(sin(a), 0, cos(a))
		var neck := 0.68 + 0.05 * sin(i * 1.9 + luck)
		var neck1 := 0.68 + 0.05 * sin(((i + 1) % 6) * 1.9 + luck)
		k.quad(ring.call(i, 0.0, 0.86), ring.call((i + 1) % 6, 0.0, 0.86), ring.call((i + 1) % 6, neck1, 1.0), ring.call(i, neck, 1.0), out, Color(0.94, 0.94, 0.94, 0.12))
		k.tri(ring.call(i, neck, 1.0), ring.call((i + 1) % 6, neck1, 1.0), tip, out + Vector3.UP * 0.5, Color(1, 1, 1, 0.0))
	k.xf = Transform3D.IDENTITY


static func _gems(to: Node3D, k: MeshKit, mat: Material) -> void:
	_put(to, k.mesh(), mat)


## Folha ou petala: comprida, em ponta, dobrada no meio e caida para fora.
static func _leaf(to: Node3D, t: Transform3D, long: float, wide: float, droop: float, tone: Callable, mat: Material) -> void:
	var f := func(u: float, v: float) -> Vector3:
		var s := (u * 2.0 - 1.0)
		var w := wide * pow(sin(PI * clampf(pow(v, 0.8) * 0.97 + 0.03, 0.0, 1.0)), 0.75)
		var bow := droop * v
		return Vector3(s * w, sin(1.15 - bow) * long * v + s * s * w * 0.35, cos(1.15 - bow) * long * v)
	_put(to, sheet(4, 8, f, tone), mat, t)


## Junta pecas [malha, posicao] do mesmo material numa malha so.
static func weld(parts: Array) -> ArrayMesh:
	var st := SurfaceTool.new()
	for part: Array in parts:
		var m: Mesh = part[0]
		for s in m.get_surface_count():
			var a := m.surface_get_arrays(s)
			if a[Mesh.ARRAY_COLOR] == null:  # sem cor vira branco, e nao preto, ao juntar
				var white := PackedColorArray()
				white.resize((a[Mesh.ARRAY_VERTEX] as PackedVector3Array).size())
				white.fill(Color.WHITE)
				a[Mesh.ARRAY_COLOR] = white
				var plain := ArrayMesh.new()
				plain.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, a)
				st.append_from(plain, 0, part[1])
			else:
				st.append_from(m, s, part[1])
	return st.commit()


static func model(id: String) -> Node3D:
	if not _made.has(id):
		var raw := Node3D.new()
		_build(raw, id)
		var by := {}
		for mi: MeshInstance3D in raw.get_children():
			if not by.has(mi.material_override):
				by[mi.material_override] = []
			by[mi.material_override].append([mi.mesh, mi.transform])
		raw.free()
		var parts := []
		for m: Material in by:
			var list: Array = by[m]
			parts.append([list[0][0], m, list[0][1]] if list.size() == 1 else [weld(list), m, Transform3D.IDENTITY])
		_made[id] = parts
	var n := Node3D.new()
	for p: Array in _made[id]:
		_put(n, p[0], p[1], p[2])
	return n


static func _build(n: Node3D, id: String) -> void:
	var k := MeshKit.new()
	match id:
		"carpa", "ayu", "namazu", "dourada":
			_fish(n, id)
		COINS:
			var c := coin(0.05, 0.009)
			var gold := printed("moeda", 1.0, 0.32)
			for s: Array in [[0.0, 0.0045, 0.0, 0.0, 0.3], [0.004, 0.0135, 0.003, 0.02, 1.2], [-0.004, 0.0225, 0.0, -0.02, 2.0], [0.003, 0.0315, -0.002, 0.03, 0.4],
					[0.098, 0.0045, 0.02, 0.0, 1.0], [0.094, 0.0135, 0.024, -0.03, 2.2], [-0.085, 0.0045, 0.045, 0.0, 0.2]]:
				_put(n, c, gold, Transform3D(Basis(Vector3.BACK, s[3]) * Basis(Vector3.UP, s[4]), Vector3(s[0], s[1], s[2])))
			_put(n, c, gold, Transform3D(Basis(Vector3.UP, 0.35) * Basis(Vector3.RIGHT, 1.12), Vector3(0.03, 0.05, 0.076)))
		"moeda_antiga":
			var c := coin(0.055, 0.008, 0.14)
			var old := printed("moeda_velha", 0.75, 0.42)
			_put(n, c, old, Transform3D(Basis(Vector3.UP, 0.3), Vector3(-0.03, 0.004, -0.01)))
			_put(n, c, old, Transform3D(Basis(Vector3.BACK, 0.13) * Basis(Vector3.UP, 0.75), Vector3(0.036, 0.016, 0.022)))
		"espada_velha":
			_prop(n, "katana_velha", Transform3D(Basis(Vector3.BACK, PI / 2).scaled_local(Vector3(1.75, 0.8, 1.75)), Vector3.ZERO))
		"placa_armadura":
			_plate(n)
		"amuleto":
			_charm(n)
		"mascara":
			_mask(n)
		"lagrima":
			var drop := lathe([[0.0, 0.0], [0.016, 0.002], [0.03, 0.009], [0.042, 0.022], [0.048, 0.04], [0.048, 0.056], [0.043, 0.075], [0.034, 0.096], [0.024, 0.117], [0.015, 0.136], [0.008, 0.152], [0.0, 0.165]], Color(1, 1, 1, 0), 28)
			_put(n, drop, gem(Color(0.01, 0.08, 0.3), Color(0.32, 0.74, 1.0), 0.5, 0.0, 0.7))
			var silver := Color(0.8, 0.83, 0.9)
			_put(n, lathe([[0.0165, 0.128], [0.018, 0.133], [0.0145, 0.14], [0.011, 0.152], [0.007, 0.162], [0.008, 0.168], [0.0, 0.171]], silver, 16), skin(0.85, 0.25))
			for i in 4:  # garras de prata que seguram a gota
				var a := TAU * i / 4.0 + 0.4
				k.xf = Transform3D(Basis(Vector3.UP, a) * Basis(Vector3.RIGHT, 0.36), Vector3(sin(a) * 0.0185, 0.128, cos(a) * 0.0185))
				k.cone(0.0035, 0.0028, 0.01, Vector3(0, -0.004, 0), silver, 6)
				k.cone(0.0006, 0.0034, 0.026, Vector3(0, -0.03, 0), silver, 6)
			k.xf = Transform3D.IDENTITY
			_kit(n, k, 0.85, 0.25)
			_ring(n, Vector3(0, 0.183, 0), 0.0125, 0.0035, silver, Basis(Vector3.RIGHT, PI / 2))
			_ring(n, Vector3(0, 0.2, 0), 0.0105, 0.0028, silver, Basis(Vector3.UP, 1.1) * Basis(Vector3.RIGHT, PI / 2))
		"leque_dama":
			_fan(n)
		"anel_rubi":
			_jewel(n)
		"calice":
			_prop(n, "calice")
		"idolo_jade":
			_prop(n, "elefante_jade")
		"ferro":
			var rust := func(f: String) -> ShaderMaterial: return _stone(f, Color(0.21, 0.185, 0.185), Color(0.42, 0.19, 0.08), 0.85, 0.3, 0.55)
			_prop(n, "rocha_b", Transform3D(Basis(Vector3.UP, 0.3) * Basis.from_scale(Vector3(1.5, 1.7, 1.4)), Vector3.ZERO), rust.call("rocha_b"))
			_prop(n, "rocha_c", Transform3D(Basis(Vector3.UP, 1.2).scaled(Vector3.ONE * 0.75), Vector3(0.075, 0, 0.06)), rust.call("rocha_c"))
		"pepita":
			var gold := func(f: String) -> ShaderMaterial: return _stone(f, Color(1.0, 0.56, 0.1), Color(1.0, 0.76, 0.32), 0.5, 0.95, 0.3)
			_prop(n, "rocha_a", Transform3D(Basis(Vector3.BACK, 0.25) * Basis(Vector3.UP, 0.6) * Basis.from_scale(Vector3(0.42, 0.31, 0.34)), Vector3.ZERO), gold.call("rocha_a"))
			_prop(n, "rocha_b", Transform3D(Basis(Vector3.UP, 2.6).scaled(Vector3.ONE * 0.4), Vector3(0.062, 0, 0.038)), gold.call("rocha_b"))
		"ametista":
			_prop(n, "rocha_b", Transform3D(Basis.from_scale(Vector3(1.75, 0.95, 1.7)), Vector3(0, -0.006, 0)), _stone("rocha_b", Color(0.27, 0.23, 0.29), Color(0.4, 0.24, 0.6), 0.8, 0.0, 0.75))
			var r := RandomNumberGenerator.new()
			r.seed = 11
			for i in 15:
				var a := i * 2.4
				var d := sqrt(i / 15.0)
				_crystal(k, Vector3(sin(a) * d * 0.058, 0.036 - d * 0.016, cos(a) * d * 0.052), Basis(Vector3(cos(a), 0, -sin(a)), d * 0.75), lerpf(0.023, 0.0115, d) * r.randf_range(0.85, 1.15), lerpf(0.13, 0.055, d) * r.randf_range(0.85, 1.2), r.randf() * 6.0)
			_gems(n, k, gem(Color(0.09, 0.01, 0.26), Color(0.62, 0.3, 0.95), 0.42))
		"coracao_ametista":
			var c := gem(Color(0.13, 0.0, 0.4), Color(0.78, 0.36, 1.0), 0.75)
			_crystal(k, Vector3(0, 0.09, 0), Basis.IDENTITY, 0.052, 0.17, 0.4)
			_crystal(k, Vector3(0, 0.09, 0), Basis(Vector3.RIGHT, PI) * Basis(Vector3.UP, 0.0), 0.05, 0.1, 0.4)
			for i in 7:
				var a := TAU * i / 7.0
				_crystal(k, Vector3(sin(a) * 0.026, 0.065 + 0.012 * (i % 3), cos(a) * 0.026), Basis(Vector3(cos(a), 0, -sin(a)), 0.62 + 0.13 * (i % 2)), 0.016 + 0.003 * (i % 3), 0.085 + 0.02 * (i % 2), i * 1.3)
			_gems(n, k, c)
		"cogumelo", "cogumelo_lua":
			_mushrooms(n, id == "cogumelo_lua")
		"flor_lua":
			_bloom(n)
		"raiz_dourada":
			_prop(n, "raiz", Transform3D(Basis(Vector3.UP, 0.4).scaled(Vector3.ONE * 0.4), Vector3.ZERO))
			var green := func(u: float, v: float) -> Color: return Color(0.24, 0.42, 0.1).lerp(Color(0.5, 0.66, 0.2), v).darkened(0.35 if absf(u - 0.5) < 0.1 else 0.0)
			for i in 6:
				var a := i * 2.4
				_leaf(n, Transform3D(Basis(Vector3.UP, a), Vector3(0.02, 0.215, -0.002)), 0.1 - 0.008 * (i % 3), 0.017, 0.5 + 0.13 * i, green, skin(0.0, 0.5))
		"concha":
			_prop(n, "buzio", Transform3D(Basis(Vector3.UP, 0.2), Vector3.ZERO))
		"madreperola":
			_oyster(n)


static func _ring(n: Node3D, p: Vector3, r: float, wire: float, col: Color, b: Basis) -> void:
	var t := func(u: float, v: float) -> Vector3:
		var a := u * TAU
		return Vector3(sin(a), 0, cos(a)) * (r + wire * cos(v * TAU)) + Vector3.UP * wire * sin(v * TAU)
	_put(n, sheet(24, 8, t, func(_u: float, _v: float) -> Color: return col), skin(0.85, 0.25), Transform3D(b, p))


static func _kit(to: Node3D, k: MeshKit, metal: float, rough: float, glow := Color.BLACK) -> void:
	k.mat = skin(metal, rough, glow)
	_put(to, k.mesh(), k.mat)


static func _fish(n: Node3D, id: String) -> void:
	var d: Dictionary = FishSchool.SPECIES[id]
	var m := ShaderMaterial.new()
	m.shader = SpiderPowers._shader(FishSchool.FISH_CODE)
	for c: String in ["back", "side", "belly", "mark"]:
		m.set_shader_parameter(c + "_col", d[c])
	m.set_shader_parameter("smooth_skin", 1.0 if id == "namazu" else 0.0)
	m.set_shader_parameter("glow", 0.45 if id == "dourada" else 0.1)
	m.set_shader_parameter("seed", 7.0)
	m.set_shader_parameter("bend", 0.0)
	var b := Basis(Vector3.UP, PI / 2).scaled_local((d["shape"] as Vector3) * float(d["size"]) * 0.6)
	_put(n, FishSchool.body_mesh(id == "namazu"), m, Transform3D(b, Vector3(0, 0.05, 0)))


## Ombreira de samurai: fileiras de laminas laqueadas, presas com cordao vermelho.
static func _plate(n: Node3D) -> void:
	const ROWS := 5
	const LAMES := 13
	var lace := MeshKit.new()
	for r in ROWS:
		var top := 0.235 - r * 0.043
		var out := 0.004 * r
		var place := func(u: float, y: float, lift: float) -> Vector3:
			var a := (u - 0.5) * 1.15
			var rad := 0.15 + out + lift
			return Vector3(sin(a) * rad, y, cos(a) * rad - 0.12)
		var strip := func(u: float, v: float) -> Vector3:
			var bump := 0.0022 * absf(sin(u * PI * LAMES))
			return place.call(u, top - v * 0.056, bump + 0.004 * v + (0.003 if v > 0.88 else 0.0))
		var tone := func(u: float, v: float) -> Color:
			if v > 0.9 or u < 0.012 or u > 0.988:
				return Color(0.72, 0.47, 0.16)
			return Color(0.075, 0.07, 0.085).lightened(0.05 * sin(u * 40.0 + r * 2.0))
		_put(n, sheet(LAMES * 3, 6, strip, tone), skin(0.45, 0.24))
		for i in LAMES:
			var u := (i + 0.5) / LAMES
			var turn := (u - 0.5) * 1.15
			for s: float in [-1.0, 1.0]:  # pontos em V
				var red := Color(0.62, 0.05, 0.045).darkened(0.18 * float((i + r) % 2))
				lace.box(Vector3(0.0036, 0.017, 0.0036), (place.call(u + s * 0.017, top - 0.016, 0.0046) as Vector3), red, turn, s * 0.5)
				if r < ROWS - 1:
					lace.box(Vector3(0.0034, 0.016, 0.003), (place.call(u + s * 0.014, top - 0.036, 0.006) as Vector3), red.darkened(0.12), turn)
	_kit(n, lace, 0.0, 0.7)
	var bar := func(u: float, v: float) -> Vector3:
		var a := (u - 0.5) * 1.19
		var w := v * TAU
		return Vector3(sin(a) * (0.15 + 0.0065 * cos(w)), 0.243 + 0.011 * sin(w), cos(a) * (0.15 + 0.0065 * cos(w)) - 0.12)
	_put(n, sheet(24, 8, bar, func(_u: float, _v: float) -> Color: return Color(0.8, 0.54, 0.2)), skin(0.8, 0.32))
	_put(n, lathe([[0.0, 0.007], [0.006, 0.0065], [0.012, 0.003], [0.0175, 0.0015], [0.018, 0.0]], Color(0.9, 0.63, 0.25), 16), skin(0.8, 0.28), Transform3D(Basis(Vector3.RIGHT, PI / 2), Vector3(0, 0.243, 0.036)))


## Tira de papel escrita, num cordao de contas de osso, com borlas.
static func _charm(n: Node3D) -> void:
	var paper := func(u: float, v: float) -> Vector3:
		return Vector3((u - 0.5) * 0.088, 0.188 - v * 0.17, 0.006 * sin(v * 4.4 + 0.4) + 0.005 * sin(u * PI) - 0.008 * maxf(v - 0.8, 0.0) * (u - 0.2) * 20.0 * 0.4)
	_put(n, sheet(8, 16, paper, Callable()), printed("amuleto", 0.0, 0.85, false))
	var red := Color(0.6, 0.055, 0.045)
	var k := MeshKit.new()
	k.cone(0.0055, 0.0055, 0.1, Vector3(-0.05, 0.189, 0.003), Color(0.3, 0.17, 0.1), 8)
	k.xf = Transform3D(Basis(Vector3.BACK, -PI / 2), Vector3(-0.055, 0.19, 0.003))
	var rod := MeshKit.new()
	rod.xf = k.xf
	rod.cone(0.006, 0.006, 0.11, Vector3.ZERO, Color(0.34, 0.19, 0.1), 10)
	_kit(n, rod, 0.0, 0.5)
	var bone := skin(0.0, 0.35)
	for i in 13:
		var a := PI * (i / 12.0)
		var p := Vector3(cos(a) * 0.05, 0.196 + sin(a) * 0.075, 0.003)
		_put(n, lathe([[0.0, -0.0075], [0.005, -0.0065], [0.0085, -0.002], [0.0085, 0.002], [0.005, 0.0065], [0.0, 0.0075]], Color(0.87, 0.81, 0.66).darkened(0.1 * float(i % 2)) if i % 6 else red, 12), bone, Transform3D(Basis(Vector3.BACK, a), p))
	for s: float in [-1.0, 1.0]:  # borlas
		var t := Transform3D(Basis(Vector3.BACK, s * 0.1), Vector3(s * 0.022, 0.016, 0.004))
		_put(n, lathe([[0.0, 0.004], [0.0025, 0.002], [0.0025, -0.012], [0.0065, -0.015], [0.0075, -0.021], [0.005, -0.027], [0.0075, -0.033], [0.0105, -0.072], [0.0, -0.07]], red, 14, func(i: int, a: float) -> Color: return Color(0.85, 0.6, 0.24) if i == 5 else red.darkened(0.25 * (0.5 + 0.5 * sin(a * 7.0)) if i > 5 else 0.0)), skin(0.0, 0.7), t)


## Mascara de demonio: forma lisa; o desenho esta na laca.
static func _mask(n: Node3D) -> void:
	var at := func(u01: float, v: float) -> Vector3:
		var u := u01 * 2.0 - 1.0
		var wide := 0.03 + 0.054 * pow(sin(PI * clampf(0.1 + v * 0.74, 0.0, 1.0)), 0.7)
		var z := 0.066 * sqrt(maxf(1.0 - u * u * 0.96, 0.0))
		z += 0.036 * exp(-u * u * 60.0) * smoothstep(0.66, 0.38, v) * smoothstep(0.29, 0.36, v)  # nariz
		z += 0.008 * exp(-pow((absf(u) - 0.13) * 11.0, 2.0) - pow((v - 0.37) * 18.0, 2.0))  # narinas
		z += 0.019 * exp(-pow((v - 0.7 - absf(u) * 0.12) * 15.0, 2.0)) * (1.0 - u * u)  # sobrancelha
		z += 0.015 * exp(-pow((absf(u) - 0.52) * 5.0, 2.0) - pow((v - 0.45) * 8.0, 2.0))  # maca do rosto
		z -= 0.01 * exp(-pow((absf(u) - 0.42) * 6.0, 2.0) - pow((v - 0.6) * 14.0, 2.0))  # fundo dos olhos
		z += 0.015 * exp(-u * u * 8.0 - pow((v - 0.06) * 9.0, 2.0))  # queixo
		z += 0.007 * exp(-pow((pow(u / 0.52, 2.0) + pow((v - 0.21 - u * u * 0.2) / 0.05, 2.0) - 1.5) * 1.6, 2.0))  # beicos
		return Vector3(u * wide, v * 0.19 + 0.01 * (1.0 - u * u) * smoothstep(0.85, 1.0, v), z)
	_put(n, sheet(28, 34, at, Callable()), _shader("lacquer", LACQUER))
	var dark := MeshKit.new()  # o fundo escuro atras dos olhos e da boca
	dark.box(Vector3(0.11, 0.125, 0.002), Vector3(0, 0.09, 0.02), Color(0.01, 0.008, 0.01))
	_kit(n, dark, 0.0, 1.0)
	var ivory := Color(0.93, 0.87, 0.7)
	for i in 6:  # dentes
		var x := (i - 2.5) * 0.0105
		_put(n, lathe([[0.0055, 0.0], [0.0055, 0.008], [0.003, 0.0115], [0.0, 0.012]], ivory.darkened(0.08), 8), skin(0.0, 0.3), Transform3D(Basis(Vector3.BACK, PI).scaled(Vector3(0.95, 1, 0.7)), Vector3(x, 0.05 + x * x * 5.0, 0.0555 - x * x * 14.0)))
	for s: float in [-1.0, 1.0]:  # presas e chifres; o da direita quebrou
		_put(n, _horn(0.0062, 0.036, 0.3, ivory, false), skin(0.0, 0.3), Transform3D(Basis(Vector3.UP, 0.0 if s > 0.0 else PI) * Basis(Vector3.BACK, -0.1), Vector3(s * 0.03, 0.036, 0.057)))
		_put(n, _horn(0.0165, 0.105, 0.75, ivory, s > 0.0), skin(0.0, 0.32), Transform3D(Basis(Vector3.UP, 0.0 if s > 0.0 else PI) * Basis(Vector3.BACK, -0.62), Vector3(s * 0.04, 0.165, 0.044)))


## Chifre curvo com aneis; quebrado, para na metade.
static func _horn(r: float, long: float, bend: float, col: Color, broken: bool) -> ArrayMesh:
	var f := func(u: float, v: float) -> Vector3:
		var w := v * (0.42 if broken else 1.0)
		var a := u * TAU
		var g := r * (1.0 - pow(w, 1.5)) * (1.0 + 0.05 * sin(w * 46.0) * (1.0 - w))
		if broken and v > 0.94:
			g *= 0.2
		var c := Vector3(sin(w * bend) * long * 0.5 * w, long * w - (0.012 * sin(a * 2.0) if broken and v > 0.8 else 0.0), 0)
		return c + Vector3(cos(a) * g, 0, sin(a) * g)
	return sheet(12, 18, f, func(_u: float, v: float) -> Color: return Color(0.34, 0.2, 0.12).lerp(col, smoothstep(0.0, 0.4, v)))


static func _fan(n: Node3D) -> void:
	const N := 14
	var steel := MeshKit.new()
	var silk := func(u: float, v: float) -> Vector3:
		var i := u * N * 2.0
		var a := (u - 0.5) * 2.2
		var r := lerpf(0.1, 0.285, v)
		return Vector3(sin(a) * r, cos(a) * r, (0.0055 if int(roundf(i)) % 2 else -0.0055) * (0.4 + 0.6 * v))
	_put(n, sheet(N * 2, 6, silk, Callable()), _shader("silk", SILK))
	for i in N + 1:
		var a := (float(i) / N - 0.5) * 2.2
		steel.xf = Transform3D(Basis(Vector3.BACK, -a), Vector3(0, 0, 0.0002 * i))
		var edge := i == 0 or i == N
		var w := 0.0085 if edge else 0.0042
		steel.box(Vector3(w * 1.3, 0.125, 0.003), Vector3(0, 0.055, 0), Color(0.62, 0.65, 0.72))
		steel.box(Vector3(w, 0.18, 0.0035), Vector3(0, 0.195, -0.002 if not edge else 0.002), Color(0.72, 0.75, 0.82))
		steel.cone(w * 0.55, 0.0, 0.022, Vector3(0, 0.284, 0), Color(0.9, 0.92, 0.98), 4)
	steel.xf = Transform3D.IDENTITY
	_kit(n, steel, 0.8, 0.25)
	var gold := Color(0.92, 0.64, 0.25)
	_put(n, lathe([[0.0, 0.008], [0.006, 0.007], [0.011, 0.003], [0.012, 0.0], [0.0, 0.0]], gold, 14), skin(0.85, 0.28), Transform3D(Basis(Vector3.RIGHT, PI / 2), Vector3(0, 0, 0.004)))
	var red := Color(0.6, 0.04, 0.05)
	_put(n, lathe([[0.002, 0.0], [0.002, -0.05], [0.007, -0.053], [0.009, -0.06], [0.005, -0.068], [0.009, -0.074], [0.0145, -0.135], [0.0, -0.132]], red, 18, func(i: int, a: float) -> Color: return gold if i in [3, 4] else red.darkened(0.35 * (0.5 + 0.5 * sin(a * 9.0)) if i > 4 else 0.0)), skin(0.0, 0.6), Transform3D(Basis(Vector3.BACK, 0.1), Vector3(0, -0.006, 0.003)))


## Anel de ouro com um rubi lapidado e pedrinhas dos lados.
static func _jewel(n: Node3D) -> void:
	var gold := Color(0.98, 0.68, 0.26)
	var band := func(u: float, v: float) -> Vector3:
		var a := u * TAU
		var top := pow(maxf(cos(a), 0.0), 3.0)  # engrossa perto da pedra
		var r := 0.05 + 0.006 * cos(v * TAU) * (1.0 + top * 0.6)
		return Vector3(sin(a) * r, 0.056 + cos(a) * r, sin(v * TAU) * (0.0075 + 0.006 * top))
	_put(n, sheet(48, 12, band, func(_u: float, v: float) -> Color: return gold.darkened(0.2 * float(int(v * 12) % 3 == 0))), skin(0.85, 0.2))
	_put(n, lathe([[0.012, 0.103], [0.018, 0.108], [0.024, 0.117], [0.0275, 0.122], [0.0265, 0.126], [0.022, 0.126]], gold, 24), skin(0.85, 0.22))
	var claws := MeshKit.new()
	for i in 8:
		var a := TAU * i / 8.0 + PI / 8
		claws.xf = Transform3D(Basis(Vector3.UP, a) * Basis(Vector3.RIGHT, -0.28), Vector3(sin(a) * 0.0262, 0.119, cos(a) * 0.0262))
		claws.cone(0.0028, 0.002, 0.015, Vector3.ZERO, gold, 6)
	claws.xf = Transform3D.IDENTITY
	_kit(n, claws, 0.85, 0.22)
	# lapidacao: mesa, coroa em dois andares e pavilhao
	var g := MeshKit.new()
	var ring := func(i: float, r: float, y: float) -> Vector3: return Vector3(sin(TAU * i / 8.0) * r, y, cos(TAU * i / 8.0) * r)
	var c := Color(1, 1, 1, 0)
	for i in 8:
		var o: Vector3 = ring.call(i + 0.5, 1.0, 0.4)
		g.tri(ring.call(i, 0.0145, 0.1425), ring.call(i + 1, 0.0145, 0.1425), Vector3(0, 0.1428, 0), Vector3.UP, c)
		g.tri(ring.call(i, 0.0145, 0.1425), ring.call(i + 1, 0.0145, 0.1425), ring.call(i + 0.5, 0.0215, 0.136), o, c)
		g.tri(ring.call(i, 0.0145, 0.1425), ring.call(i + 0.5, 0.0215, 0.136), ring.call(i, 0.0255, 0.1265), o, c)
		g.tri(ring.call(i + 1, 0.0145, 0.1425), ring.call(i + 0.5, 0.0215, 0.136), ring.call(i + 1, 0.0255, 0.1265), o, c)
		g.tri(ring.call(i, 0.0255, 0.1265), ring.call(i + 0.5, 0.0215, 0.136), ring.call(i + 0.5, 0.0255, 0.1265), o, c)
		g.tri(ring.call(i + 1, 0.0255, 0.1265), ring.call(i + 0.5, 0.0215, 0.136), ring.call(i + 0.5, 0.0255, 0.1265), o, c)
		g.quad(ring.call(i, 0.0255, 0.1265), ring.call(i + 1, 0.0255, 0.1265), ring.call(i + 1, 0.018, 0.112), ring.call(i, 0.018, 0.112), o - Vector3.UP * 0.8, c)
	_gems(n, g, gem(Color(0.2, 0.0, 0.01), Color(1.0, 0.03, 0.07), 0.7))
	for s: float in [-1.0, 1.0]:
		for i in 2:
			var a := s * (0.56 + i * 0.2)
			_ball(n, Vector3(sin(a) * 0.058, 0.056 + cos(a) * 0.058, 0), 0.0052 - i * 0.001, gem(Color(0.4, 0.5, 0.6), Color(1, 1, 1), 0.35), 10)


static func _mushrooms(n: Node3D, moon: bool) -> void:
	var spots := [[0.0, 0.0, 1.0, 0.06, 0.0], [0.07, 0.022, 0.7, -0.26, 1.0], [-0.058, 0.036, 0.56, 0.3, 2.0], [0.024, 0.062, 0.34, -0.1, 3.0]]
	if moon:
		spots.append([-0.036, -0.045, 0.74, 0.14, 4.0])
	for m: Array in spots:
		var t := Transform3D(Basis(Vector3.BACK, m[3]).scaled(Vector3.ONE * float(m[2])), Vector3(m[0], 0, m[1]))
		var odd: float = m[4]
		var stem := Color(0.86, 0.8, 0.68) if not moon else Color(0.7, 0.84, 0.95)
		var trunk := func(u: float, v: float) -> Vector3:
			var a := u * TAU
			var r := lerpf(0.0215, 0.0125, pow(v, 0.5)) * (1.0 + 0.04 * sin(a * 5.0 + odd))
			return Vector3(sin(a) * r + 0.006 * sin(v * 2.6 + odd), v * 0.112, cos(a) * r)
		_put(n, sheet(12, 5, trunk, func(u: float, v: float) -> Color: return stem.darkened(0.3 * (1.0 - v) + 0.09 * sin(u * 60.0))), skin(0.0, 0.75, Color.BLACK if not moon else Color(0.04, 0.1, 0.15), 0.5), t)
		var bell := 0.034 if moon else 0.0
		var wide := 0.052 if moon else 0.064
		# v: do meio de baixo (laminas), pela aba, ate o topo
		var cap := func(u: float, v: float) -> Vector3:
			var a := u * TAU
			var wob := 1.0 + 0.035 * sin(a * 3.0 + odd * 2.0) + 0.02 * sin(a * 7.0 + odd)
			var b := v * 2.0
			if b < 1.0:
				var r := lerpf(0.011, wide * 0.985, b)
				return Vector3(sin(a) * r * wob, 0.104 - (0.016 + bell) * pow(b, 1.4) + 0.0016 * sin(a * 14.0) * sin(b * PI), cos(a) * r * wob)
			var q := (b - 1.0) * PI / 2.0
			var tall := 0.052 + bell * 1.9
			return Vector3(sin(a) * wide * cos(q) * wob, 0.086 - bell + tall * sin(q) + 0.004 * bell * 30.0 * pow(sin(q), 8.0), cos(a) * wide * cos(q) * wob)
		var tone := func(u: float, v: float) -> Color:
			var speck := sin(u * 71.0 + odd * 3.0) * sin(v * 57.0 + u * 23.0)
			if moon:
				return Color(0.16, 0.4, 0.62) if v < 0.5 else Color(0.5, 0.84, 1.0).lerp(Color(0.1, 0.3, 0.72), smoothstep(0.55, 1.0, v)).lightened(0.4 if speck > 0.72 else 0.0)
			if v < 0.5:
				return Color(0.8, 0.69, 0.5).darkened(0.3 * (0.5 + 0.5 * sin(u * 250.0)))
			return Color(0.6, 0.36, 0.18).lerp(Color(0.3, 0.13, 0.055), smoothstep(0.5, 0.85, v)).lightened(0.07 * speck)
		_put(n, sheet(28, 14, cap, tone), skin(0.0, 0.34 if not moon else 0.3, Color.BLACK if not moon else Color(0.03, 0.13, 0.24), 0.18 if moon else 0.5), t)
	if not moon:  # musgo no pe
		var green := func(_u: float, v: float) -> Color: return Color(0.16, 0.27, 0.07).lerp(Color(0.42, 0.55, 0.18), v)
		for i in 16:
			var a := i * 2.4
			_leaf(n, Transform3D(Basis(Vector3.UP, a), Vector3(sin(a) * 0.03 + 0.005, 0, cos(a) * 0.026 + 0.02)), 0.04 + 0.012 * (i % 3), 0.0045, 0.7 + 0.1 * (i % 4), green, skin(0.0, 0.8))


## Flor da lua: aberta, em botao, e as folhas em coracao.
static func _bloom(n: Node3D) -> void:
	var petal := func(u: float, v: float) -> Color:
		return Color(0.98, 0.88, 0.5).lerp(Color(0.8, 0.86, 1.0), smoothstep(0.02, 0.3, v)).lerp(Color(0.97, 0.98, 1.0), smoothstep(0.4, 1.0, v)).darkened(0.16 * exp(-pow((u - 0.5) * 9.0, 2.0)))
	var glow := skin(0.0, 0.45, Color(0.1, 0.12, 0.17))
	var green := skin(0.0, 0.5)
	var leafy := func(u: float, v: float) -> Color: return Color(0.1, 0.24, 0.1).lerp(Color(0.28, 0.46, 0.2), absf(u - 0.5) * 2.0).lightened(0.12 * v)
	for b: Array in [[Vector3(0, 0, 0), 0.17, 1.0, 0.04, 0.95], [Vector3(0.018, 0, 0.012), 0.115, 0.68, -0.62, 1.1], [Vector3(-0.014, 0, 0.012), 0.1, 0.5, 0.68, 0.2]]:
		var lean := Basis(Vector3.BACK, b[3])
		var h: float = b[1]
		var stalk := func(u: float, v: float) -> Vector3:
			return Vector3(sin(u * TAU) * 0.0036, v * h, cos(u * TAU) * 0.0036)
		_put(n, sheet(6, 3, stalk, func(_u: float, v: float) -> Color: return Color(0.14, 0.27, 0.1).lightened(0.15 * v)), green, Transform3D(lean, b[0]))
		var top: Vector3 = (b[0] as Vector3) + lean * Vector3.UP * h
		var s: float = b[2]
		var open: float = b[4]
		# a flor olha para a frente
		var face := lean * Basis(Vector3.RIGHT, 0.75 if open > 0.5 else 0.1)
		for lay in 2 if open > 0.5 else 1:
			for i in 8:
				_leaf(n, Transform3D(face * Basis(Vector3.UP, TAU * (i + lay * 0.5) / 8.0) * Basis(Vector3.RIGHT, -0.75 + open * (0.95 - 0.42 * lay)) * Basis.from_scale(Vector3.ONE * s), top), 0.082 - 0.02 * lay, 0.019, 0.5, petal, glow)
		if open > 0.5:
			for i in 11:
				var a := i * 2.4
				var r := 0.0026 * sqrt(i) * s
				_ball(n, top + face * Vector3(sin(a) * r * 1.6, 0.012 * s + 0.004 - r * 0.5, cos(a) * r * 1.6), 0.0032 * s, skin(0.0, 0.5, Color(0.3, 0.18, 0.02)), 6)
		for i in 5:  # calice verde
			_leaf(n, Transform3D(lean * Basis(Vector3.UP, TAU * i / 5.0), top - lean * Vector3.UP * 0.004), 0.02 * s, 0.006, 0.6, leafy, green)
	for i in 5:
		_leaf(n, Transform3D(Basis(Vector3.UP, i * 1.35 + 0.5), Vector3.ZERO), 0.1 - 0.01 * (i % 2), 0.028, 0.8 + 0.12 * (i % 3), leafy, green)


## Concha aberta, com o brilho que muda de cor e uma perola pequena dentro.
static func _oyster(n: Node3D) -> void:
	for half in 2:
		var f := func(u: float, v: float) -> Vector3:
			var a := (u - 0.5) * PI
			var ribs := 1.0 + 0.022 * cos(a * 26.0) * v
			var r := 0.105 * v * (0.8 + 0.2 * cos(a)) * ribs
			var deep := -0.034 * sin(PI * pow(v, 0.7)) * sqrt(maxf(cos(a), 0.0)) + 0.0032 * cos(a * 26.0) * v * maxf(cos(a), 0.0)
			return Vector3(sin(a) * r, deep + 0.012 * v * v * maxf(cos(a), 0.0), cos(a) * r)
		var rim := func(u: float, v: float) -> Color:
			return Color(0.5, 0.36, 0.28) if v > 0.965 else Color(0.8, 0.72, 0.62) if v > 0.93 else Color(1, 1, 1).darkened(0.12 * float(v < 0.12))
		var t := Transform3D(Basis.IDENTITY if half == 0 else Basis(Vector3.RIGHT, -1.3) * Basis.from_scale(Vector3(1, -1, 1)), Vector3(0, 0.034, -0.05))
		var inside := sheet(64, 14, f, rim)
		_put(n, inside, _shader("nacre", NACRE), t)
		# por fora, casca escura em camadas
		var shell := func(u: float, v: float) -> Vector3: return (f.call(u, v) as Vector3) * 1.012 + Vector3(0, -0.0045 if half == 0 else -0.0045, 0)
		_put(n, sheet(64, 10, shell, func(u: float, v: float) -> Color: return Color(0.2, 0.17, 0.2).lerp(Color(0.52, 0.42, 0.36), 0.5 + 0.5 * sin(v * 40.0 + sin(u * 20.0)))), skin(0.0, 0.7, Color.BLACK, 0.6), t)
	var pearl := SphereMesh.new()
	pearl.radius = 0.019
	pearl.height = 0.038
	pearl.radial_segments = 24
	pearl.rings = 14
	_put(n, pearl, _shader("nacre", NACRE, {"bands": 0.25}), Transform3D(Basis.IDENTITY, Vector3(0.012, 0.026, 0.014)))


## Trouxa de pano que o inimigo deixa cair.
static func pouch() -> Node3D:
	var n := Node3D.new()
	var folds := func(i: int, a: float) -> Color:
		return Color(0.5, 0.36, 0.2).darkened(0.12 + 0.12 * sin(a * 7.0) + (0.2 if i == 4 else 0.0))
	_put(n, lathe([[0.0, 0.0], [0.1, 0.004], [0.135, 0.05], [0.12, 0.11], [0.045, 0.16], [0.05, 0.178], [0.082, 0.215], [0.0, 0.19]], Color.WHITE, 16, folds), skin(0.0, 0.95))
	var k := MeshKit.new()
	k.cone(0.052, 0.052, 0.018, Vector3(0, 0.155, 0), Color(0.62, 0.12, 0.09), 12)
	k.box(Vector3(0.014, 0.07, 0.008), Vector3(0.03, 0.13, 0.052), Color(0.62, 0.12, 0.09), 0.0, 0.25)
	for i in 3:
		k.cone(0.024, 0.024, 0.006, Vector3(0.13 + 0.03 * (i % 2), 0.002 + i * 0.004, 0.05 - i * 0.05), Color(0.95, 0.68, 0.22), 12)
	_kit(n, k, 0.3, 0.5)
	return n
