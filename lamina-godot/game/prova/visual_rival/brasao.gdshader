// Brasão do clã: textura SVG com G = disco e R = figura (e o anel); cores por instância.
shader_type spatial;
render_mode cull_disabled, depth_prepass_alpha;

uniform sampler2D mascara : filter_linear_mipmap;
uniform vec3 fundo : source_color = vec3(0.2);
uniform vec3 figura : source_color = vec3(0.9);

void fragment() {
	vec4 m = texture(mascara, UV);
	ALBEDO = mix(fundo, figura, smoothstep(0.35, 0.65, m.r));
	ALPHA = smoothstep(0.3, 0.6, m.g) * m.a;
	ALPHA_SCISSOR_THRESHOLD = 0.5;
	ROUGHNESS = 0.8;
}
