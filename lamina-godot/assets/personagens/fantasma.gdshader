// Material fantasma do Mestre Ancestral (porte de materialFantasma em coroas/src/lamina/jornada/kit/trajes.js):
// azul pálido translúcido, emissivo, com brilho de recorte (fresnel) e ondulação lenta. Sem sombra.
// O script de pós-importação (importar_personagem.gd) aplica este shader ao visual "mestre".
shader_type spatial;
render_mode blend_mix, depth_draw_opaque, cull_disabled, shadows_disabled;

uniform vec4 cor : source_color = vec4(0.612, 0.776, 0.918, 0.62); // 0x9cc6ea, opacidade 0,62
uniform vec3 emissao : source_color = vec3(0.247, 0.471, 0.722); // 0x3f78b8
uniform float intensidade = 0.75;
uniform vec3 recorte : source_color = vec3(0.0); // uRim (golpe vermelho, atingido…)

void fragment() {
	float fac = clamp(abs(dot(normalize(NORMAL), normalize(VIEW))), 0.0, 1.0);
	float edge = pow(1.0 - fac, 2.2);
	// three: vViewPosition = −posição na vista → y = −VERTEX.y
	float wv = 0.5 + 0.5 * sin(-VERTEX.y * 9.0 + TIME * 2.1);
	ALBEDO = cor.rgb;
	ROUGHNESS = 0.55;
	METALLIC = 0.0;
	EMISSION = emissao * intensidade + vec3(0.55, 0.8, 1.0) * edge * (1.1 + 0.5 * wv) + recorte * edge;
	ALPHA = clamp(cor.a * (0.55 + 0.45 * edge + 0.1 * wv), 0.0, 1.0);
}
