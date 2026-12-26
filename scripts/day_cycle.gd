class_name DayCycle
extends Node
## Dia e noite em Rocca Bellavalle: a hora anda sozinha e mudam o ceu, o sol
## (a lua, de noite), a claridade, a nevoa, as tochas e as janelas acesas.

const STEP := 0.4  # segundos entre uma atualizacao e outra
const RISE := 6.0  # o sol nasce
const SET := 18.0  # o sol se poe
const MOON_LIGHT := Vector3(-0.4, 0.75, 0.52)  # de onde vem o luar
const MOON_SKY := Vector3(-0.36, 0.36, 0.86)  # onde a lua aparece

## hora, alto do ceu, horizonte, cor do sol/lua, forca, cor da sombra, forca, nevoa, densidade
const KEYS := [
	[0.0, Color(0.008, 0.014, 0.036), Color(0.05, 0.072, 0.13), Color(0.55, 0.68, 1.0), 0.44, Color(0.34, 0.45, 0.74), 0.48, Color(0.045, 0.062, 0.11), 0.0018],
	[4.6, Color(0.01, 0.018, 0.045), Color(0.07, 0.085, 0.15), Color(0.55, 0.68, 1.0), 0.38, Color(0.34, 0.43, 0.72), 0.48, Color(0.07, 0.085, 0.14), 0.0022],
	[5.6, Color(0.09, 0.11, 0.25), Color(0.5, 0.33, 0.42), Color(0.55, 0.62, 0.95), 0.16, Color(0.54, 0.54, 0.78), 0.5, Color(0.3, 0.29, 0.4), 0.0022],
	[6.0, Color(0.16, 0.2, 0.4), Color(0.82, 0.48, 0.42), Color(1.0, 0.6, 0.42), 0.25, Color(0.68, 0.62, 0.76), 0.52, Color(0.52, 0.45, 0.5), 0.0022],
	[6.8, Color(0.3, 0.42, 0.68), Color(0.98, 0.68, 0.46), Color(1.0, 0.72, 0.5), 0.85, Color(0.84, 0.76, 0.78), 0.55, Color(0.7, 0.6, 0.58), 0.0017],
	[8.5, Color(0.3, 0.5, 0.8), Color(0.72, 0.8, 0.9), Color(1.0, 0.91, 0.76), 1.02, Color(0.88, 0.9, 0.98), 0.58, Color(0.65, 0.72, 0.82), 0.0004],
	[12.0, Color(0.22, 0.45, 0.8), Color(0.67, 0.78, 0.92), Color(1.0, 0.97, 0.92), 1.12, Color(0.93, 0.95, 1.0), 0.62, Color(0.62, 0.72, 0.86), 0.0],
	[15.6, Color(0.36, 0.49, 0.72), Color(0.7, 0.74, 0.8), Color(1.0, 0.92, 0.78), 1.05, Color(0.95, 0.94, 0.95), 0.6, Color(0.6, 0.66, 0.76), 0.0],
	[17.0, Color(0.3, 0.38, 0.64), Color(0.98, 0.7, 0.4), Color(1.0, 0.72, 0.44), 1.05, Color(0.88, 0.8, 0.8), 0.55, Color(0.72, 0.58, 0.5), 0.0005],
	[17.7, Color(0.2, 0.22, 0.46), Color(0.95, 0.5, 0.28), Color(1.0, 0.55, 0.3), 0.72, Color(0.74, 0.64, 0.78), 0.54, Color(0.6, 0.42, 0.4), 0.0009],
	[18.0, Color(0.16, 0.17, 0.38), Color(0.88, 0.38, 0.26), Color(1.0, 0.5, 0.3), 0.14, Color(0.68, 0.58, 0.78), 0.54, Color(0.46, 0.32, 0.36), 0.0011],
	[18.8, Color(0.06, 0.08, 0.2), Color(0.36, 0.2, 0.34), Color(0.55, 0.6, 0.95), 0.2, Color(0.48, 0.48, 0.76), 0.5, Color(0.17, 0.15, 0.27), 0.0015],
	[20.2, Color(0.008, 0.014, 0.036), Color(0.05, 0.072, 0.13), Color(0.55, 0.68, 1.0), 0.44, Color(0.34, 0.45, 0.74), 0.48, Color(0.045, 0.062, 0.11), 0.0018],
]

const SKY := """
shader_type sky;
uniform vec3 top : source_color;
uniform vec3 low : source_color;
uniform vec3 sun_dir;
uniform vec3 sun_col : source_color;
uniform float sun_up = 1.0;
uniform vec3 moon_dir;
uniform float night = 0.0;
uniform float drift = 0.0;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
	vec2 i = floor(p); vec2 f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void sky() {
	vec3 d = EYEDIR;
	float up = max(d.y, 0.0);
	vec3 col = mix(low, top, pow(up, 0.5));
	float s = max(dot(d, sun_dir), 0.0);
	// clarao em volta do sol, mais largo perto do horizonte
	col += sun_col * (pow(s, 6.0) * 0.22 * (1.0 - up) + pow(s, 90.0) * 0.35) * sun_up;
	col = mix(col, sun_col * 1.5, smoothstep(0.99920, 0.99955, s) * sun_up * step(0.0, d.y));
	// estrelas
	vec2 q = d.xz / (up + 0.18);
	float c = noise(q * 1.6 + drift) * 0.55 + noise(q * 3.7 + 4.0 + drift * 1.7) * 0.3 + noise(q * 8.0 + drift * 2.3) * 0.15;
	c = smoothstep(0.46, 0.8, c) * smoothstep(0.0, 0.14, up);
	vec2 sp = d.xz / (up + 0.35) * 70.0;
	float h = hash(floor(sp));
	float star = step(0.988, h) * smoothstep(0.35, 0.0, length(fract(sp) - 0.5)) * smoothstep(0.04, 0.3, up);
	col += vec3(0.7, 0.8, 1.0) * star * (h - 0.985) * 40.0 * night;
	// lua cheia com manchas
	float m = dot(d, moon_dir);
	vec3 right = normalize(cross(vec3(0.0, 1.0, 0.0), moon_dir));
	vec2 mp = vec2(dot(d, right), dot(d, cross(moon_dir, right))) / 0.042;
	float disc = smoothstep(1.0, 0.94, length(mp)) * step(0.0, m);
	vec3 face = vec3(0.6, 0.64, 0.7) * (0.55 + 0.6 * noise(mp * 2.3 + 7.0));
	col = mix(col, face, disc * night);
	col += vec3(0.1, 0.14, 0.23) * pow(max(m, 0.0), 24.0) * 0.5 * night;
	// nuvens: pegam a cor do horizonte e do sol
	vec3 cloud = mix(low * 1.12 + sun_col * 0.12 * sun_up + 0.03, low * 0.75 + 0.008, night);
	col = mix(col, cloud, c * 0.7);
	// abaixo do horizonte (so aparece em reflexos)
	col = mix(col, low * 0.42, smoothstep(0.0, -0.2, d.y));
	COLOR = col;
}
"""

var v: Abrigo
var env: Environment
var sun: DirectionalLight3D
var mat := ShaderMaterial.new()
var night := 0.0  # 0 = dia claro, 1 = noite fechada
var lit := 0.0  # 0 = apagado, 1 = luzes todas acesas
var panes: StandardMaterial3D  # janelas acesas
var panes_mesh: MeshInstance3D
var smokes: Array = []  # [material, cor de dia]
var wait := 0.0
var painted := -99.0  # hora em que o ceu foi pintado
var sun_sky := false
var hush := 1.0  # abaixo de 1 as luzes da rua baixam (emboscada)


func setup(map: Abrigo) -> void:
	v = map
	name = "DiaENoite"
	for c in v.get_children():
		if c is WorldEnvironment:
			env = c.environment
		elif c is DirectionalLight3D:
			sun = c
	var sh := Shaders.of(SKY)
	mat.shader = sh
	mat.set_shader_parameter("moon_dir", MOON_SKY.normalized())
	var sky := Sky.new()
	sky.sky_material = mat
	sky.radiance_size = Sky.RADIANCE_SIZE_64  # refeito de tempos em tempos: tem de ser leve
	env.sky = sky
	env.background_mode = Environment.BG_SKY
	env.reflected_light_source = Environment.REFLECTION_SOURCE_SKY
	env.fog_sky_affect = 0.0
	apply()


func _process(delta: float) -> void:
	if Quality.day > 0 and not Game.hold_clock:
		Game.pass_time(Game.hour + delta * 24.0 / (Quality.day * 60.0))
	Story.tick(Game.hour)
	wait -= delta
	if wait <= 0.0:
		apply()


## Valores da hora h, misturando as duas chaves vizinhas.
static func at(h: float) -> Array:
	var i := KEYS.size() - 1
	while i > 0 and KEYS[i][0] > h:
		i -= 1
	var a: Array = KEYS[i]
	var b: Array = KEYS[(i + 1) % KEYS.size()]
	var span: float = fposmod(b[0] - a[0], 24.0)
	var f := clampf((h - a[0]) / span, 0.0, 1.0)
	var out := [h]
	for j in range(1, a.size()):
		out.append((a[j] as Color).lerp(b[j], f) if a[j] is Color else lerpf(a[j], b[j], f))
	return out


## Para onde fica o sol na hora h (so entre o nascer e o por).
static func sun_at(h: float) -> Vector3:
	var t := clampf((h - RISE) / (SET - RISE), 0.0, 1.0)
	var az := deg_to_rad(lerpf(80.0, -80.0, t))
	var el := deg_to_rad(sin(PI * t) * 58.0)
	return Vector3(sin(az) * cos(el), sin(el), cos(az) * cos(el))


## 0 de dia, 1 de noite, com passagem suave.
static func night_at(h: float) -> float:
	return maxf(1.0 - smoothstep(5.0, 6.8, h), smoothstep(17.6, 19.6, h))


## Luzes acesas: acendem um pouco antes de escurecer.
static func lit_at(h: float) -> float:
	return maxf(1.0 - smoothstep(5.8, 7.0, h), smoothstep(16.9, 18.3, h))


func apply() -> void:
	wait = STEP
	var h := Game.hour
	var k := at(h)
	night = night_at(h)
	lit = lit_at(h)
	var toward := sun_at(h)
	var day := h > RISE and h < SET
	# de dia a luz e o sol; de noite, a lua (a troca e com a luz fraca)
	var from := toward if day else MOON_LIGHT.normalized()
	from.y = maxf(from.y, 0.17)  # sombra comprida demais fica feia
	sun.basis = Basis.looking_at(-from.normalized(), Vector3.UP)
	sun.light_color = k[3]
	sun.light_energy = k[4]
	# dentro de casa e debaixo da terra a hora quase nao muda a claridade
	var inside := 0.0
	var game := v.get_parent() as Game
	if game and game.room != "":
		inside = 1.0
	env.ambient_light_color = (k[5] as Color).lerp(Color(0.9, 0.84, 0.78), inside * night)
	env.ambient_light_energy = lerpf(k[6], maxf(k[6], 0.5), inside)
	# mexer no ceu refaz os reflexos dele: de 2 em 2 segundos basta
	if absf(h - painted) > 0.034 * 24.0 / maxf(Quality.day, 1.0) or sun_sky != day:
		painted = h
		sun_sky = day
		mat.set_shader_parameter("top", k[1])
		mat.set_shader_parameter("low", k[2])
		mat.set_shader_parameter("sun_dir", toward)
		mat.set_shader_parameter("sun_col", k[3] if day else Color(1.0, 0.45, 0.25))
		mat.set_shader_parameter("sun_up", smoothstep(RISE - 0.3, RISE + 0.3, h) * (1.0 - smoothstep(SET - 0.2, SET + 0.4, h)))
		mat.set_shader_parameter("night", night)
		mat.set_shader_parameter("drift", h * 0.35)
	var haze: Color = k[7]
	var den: float = k[8]
	v.daylight = lerpf(1.0, 0.3, night)
	if not v._air.is_empty():  # o ar de fora, para quando sair da agua
		v._air["fog"] = den > 0.0001
		v._air["col"] = haze
		v._air["den"] = den
		v._air["en"] = 1.0
	if v._air.is_empty() or v._air["k"] == 0.0:
		env.fog_enabled = den > 0.0001
		env.fog_light_color = haze
		env.fog_density = den
	if v.torches:
		v.torches.power = lit * hush
		v.torches.visible = lit * hush > 0.01
	LuzPintada.hour(lit * hush)
	if panes:
		panes.albedo_color.a = lit * hush
		panes_mesh.visible = lit > 0.01
	for s: Array in smokes:
		(s[0] as StandardMaterial3D).albedo_color = (s[1] as Color) * Color(Color.WHITE.lerp(Color(0.22, 0.27, 0.4), night), 1.0)
