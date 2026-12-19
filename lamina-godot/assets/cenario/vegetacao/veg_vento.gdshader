// Folhagem com vento suave, variação de cor e translucência barata (Frente 3, design/art-bible.md § 7).
// Compatibility/GLES3: sem light() customizado; vento = 2 senos no vértice; 1 amostra de textura.
// Substitui os materiais veg_foliage/veg_ground dos GLB (via _subresources do .import).
shader_type spatial;
render_mode cull_disabled, depth_draw_opaque;

uniform sampler2D albedo_tex : source_color, filter_linear_mipmap, repeat_enable;
uniform float alpha_corte = 0.5;
uniform float rugosidade = 0.82;
/// direção e força do vento (ambiente.json → vento)
uniform vec2 vento_dir = vec2(0.8, 0.6);
uniform float vento_forca = 1.0;
/// deslocamento máximo, em fração da altura de referência
uniform float amplitude = 0.04;
/// altura (m, espaço local) em que o balanço satura: árvore ≈ 12, capim ≈ 1
uniform float altura_ref = 12.0;
uniform float frequencia = 1.1;
/// variação de brilho/matiz por posição no mundo (0 = desliga)
uniform float variacao_cor = 0.14;
/// luz que atravessa a folha vista contra o sol (multiplica o albedo)
uniform vec3 translucencia = vec3(0.45, 0.5, 0.2);
/// folha a menos disto (m) da câmera some: a câmera colada no bambu ou na copa não cobre a tela
/// (legibilidade e overdraw no celular; production/qa/plano-celular.md §3)
uniform float corte_perto = 1.5;

varying float v_var;

void vertex() {
	vec3 base = MODEL_MATRIX[3].xyz;
	float h = clamp(VERTEX.y / altura_ref, 0.0, 1.0);
	h *= h;
	float fase = dot(base.xz, vec2(0.13, 0.17));
	float t = TIME * frequencia + fase;
	float s = 0.7 * sin(t) + 0.3 * sin(t * 2.3 + VERTEX.x * 0.9 + VERTEX.z * 0.7);
	vec2 d = normalize(vento_dir) * (vento_forca * amplitude * altura_ref * h * (0.55 + 0.45 * s));
	// mundo → local sem inverse(): M = s·R  ⇒  M⁻¹ = Mᵀ / s²
	mat3 m = mat3(MODEL_MATRIX);
	VERTEX += (vec3(d.x, 0.0, d.y) * m) / max(dot(m[0], m[0]), 1e-4);
	v_var = sin(base.x * 0.071) * sin(base.z * 0.093) * 0.6 + sin((base.x - base.z) * 0.31) * 0.4;
}

void fragment() {
	if (length(VERTEX) < corte_perto) {
		discard;
	}
	vec4 tx = texture(albedo_tex, UV);
	vec3 c = tx.rgb * COLOR.rgb;
	// variação: mais clara/amarelada num sentido, mais escura/azulada no outro
	c *= 1.0 + v_var * variacao_cor * vec3(1.0, 0.8, 0.35);
	ALBEDO = c;
	ALPHA = tx.a;
	ALPHA_SCISSOR_THRESHOLD = alpha_corte;
	ROUGHNESS = rugosidade;
	SPECULAR = 0.2;
	BACKLIGHT = translucencia * c;
}
