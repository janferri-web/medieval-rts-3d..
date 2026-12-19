// Céu de cena.js (criarCeu). O three não aplica tonemapping nesse ShaderMaterial: a cor sai direto.
shader_type sky;
uniform vec3 sol = vec3(0.4452, 0.4947, -0.7321);
// cores do céu em valor de tela (ambiente.json → ceu.baixo_lin / meio_lin / topo_lin / nuvem_lin)
uniform vec3 baixo = vec3(0.74, 0.79, 0.76);
uniform vec3 meio = vec3(0.60, 0.70, 0.78);
uniform vec3 topo = vec3(0.36, 0.50, 0.68);
uniform vec3 nuvem = vec3(0.92, 0.93, 0.92);
float h1(vec2 p) { return fract(sin(dot(p, vec2(41.3, 289.1))) * 43758.5); }
float vn(vec2 p) { vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
	return mix(mix(h1(i), h1(i + vec2(1.0, 0.0)), f.x), mix(h1(i + vec2(0.0, 1.0)), h1(i + vec2(1.0, 1.0)), f.x), f.y); }
void sky() {
	vec3 d = EYEDIR;
	float h = clamp(d.y, -0.2, 1.0);
	vec3 c = mix(baixo, meio, smoothstep(0.0, 0.25, h));
	c = mix(c, topo, smoothstep(0.2, 0.8, h));
	float s = max(dot(d, normalize(sol)), 0.0);
	c += vec3(1.0, 0.88, 0.66) * pow(s, 12.0) * 0.35 + vec3(1.0, 0.95, 0.85) * pow(s, 600.0) * 3.0;
	vec2 q = d.xz / (d.y + 0.25) * 1.4;
	float cl = vn(q * 2.0) * 0.6 + vn(q * 5.0) * 0.3 + vn(q * 11.0) * 0.1;
	c = mix(c, nuvem, smoothstep(0.48, 0.8, cl) * smoothstep(0.02, 0.25, h) * 0.7);
	// valor de tela (sRGB) → linear, para o Godot reconverter na saída
	COLOR = pow(c, vec3(2.2));
}
