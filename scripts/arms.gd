class_name Arms
extends RefCounted
## Armas de mao do samurai (golpes de □ e △) e arcos. Umas se compram na forja,
## outras se acham ou se ganham, uma unica vez por partida.
## power, pace e reach (m, da mao a ponta) valem sobre os golpes da espada.

const KATANA := "katana"
const SERPENT := "katana_serpente"  # do capitao dos assassinos
const LION_AXE := "machado_do_leao"
const BOKKEN := "bokken"
const BOW := "yumi"
const LONG_BOW := "arco_longo"
const LANCE := "yari"
const HANDS := ""  # de maos vazias
const RIVER := "res://assets/river/"
## carry: onde fica guardada. "trail": rastro do golpe, da base a ponta (espaco da katana).
const ITEMS := {
	BOKKEN: {"name": "Espada de madeira", "kind": "Espada", "power": 0.55, "pace": 1.1, "reach": 0.72, "carry": "cinto", "blunt": true, "about": "Carvalho gasto de tanto treino. Não corta, mas ensina."},
	"espada_curta": {"name": "Espada curta", "kind": "Espada", "power": 0.8, "pace": 1.25, "reach": 0.5, "carry": "cinto", "price": 140, "about": "Leve e muito rápida. Precisa chegar perto."},
	KATANA: {"name": "Katana", "kind": "Espada", "power": 1.0, "pace": 1.0, "reach": 0.715, "carry": "bainha", "price": 280, "about": "Aço dobrado, fio vermelho. Boa em tudo."},
	"katana_treino": {"name": "Katana de treino", "kind": "Espada", "power": 0.8, "pace": 1.0, "reach": 0.715, "carry": "cinto", "blunt": true, "loan": true, "about": "Aço sem fio, da arena. Todos lutam com a mesma."},
	"voz_do_sino": {"name": "Katana Voz do Sino", "kind": "Espada", "power": 0.96, "pace": 1.06, "reach": 0.73, "carry": "bainha_sino", "poise": 0.07, "heft": 0.86, "about": "Aço escovado e guarda de bronze em forma de sino. Canta baixo ao sair da bainha. A guarda volta depressa; o corte pesado perde um pouco."},
	# counter: depois de aparar, o golpe seguinte alcanca todos nesse raio (m)
	SERPENT: {"name": "Katana da Serpente", "kind": "Espada", "power": 1.18, "pace": 1.04, "reach": 0.78, "carry": "cinto", "counter": 3.0, "about": "Era do capitão. Apare um golpe e responda: o contra-ataque varre todos em volta."},
	"sabre": {"name": "Sabre do mar", "kind": "Espada", "power": 1.05, "pace": 1.12, "reach": 0.76, "carry": "cinto", "about": "Lâmina curva de quem lutava no convés. Rápida e certeira."},
	"montante": {"name": "Montante", "kind": "Espada", "power": 1.22, "pace": 0.95, "reach": 0.93, "carry": "costas", "price": 420, "about": "Dois gumes e bom alcance, no jeito da vila."},
	"nodachi": {"name": "Nodachi", "kind": "Espada", "power": 1.55, "pace": 0.84, "reach": 1.1, "carry": "costas", "price": 850, "about": "Enorme. Cada corte pega quem estiver na frente."},
	"crepusculo": {"name": "Lâmina do Crepúsculo", "kind": "Espada", "power": 1.35, "pace": 1.12, "reach": 0.81, "carry": "cinto", "about": "Aço escuro que o desafiante do cais entrega só a quem o vence."},
	"adaga": {"name": "Adaga do claustro", "kind": "Espada", "power": 0.7, "pace": 1.42, "reach": 0.3, "carry": "cinto", "about": "Curta, silenciosa, a mais veloz de todas."},
	# armas ninja: premios do torneio. back: dano a mais em quem esta de costas
	"ninjato": {"name": "Ninjatô", "kind": "Ninja", "power": 0.95, "pace": 1.2, "reach": 0.6, "carry": "cinto", "back": 1.5, "about": "Lâmina reta, guarda quadrada, pano preto. Rápida, e cruel com quem está de costas."},
	"kama": {"name": "Kama", "kind": "Ninja", "power": 1.08, "pace": 1.16, "reach": 0.42, "carry": "cinto", "crush": 1.45, "trail": [Vector3(-0.28, 0.0, 0), Vector3(-0.33, -0.2, 0)], "about": "Foice de mão. Engancha a defesa e abre a guarda depressa."},
	"sai": {"name": "Sai", "kind": "Ninja", "power": 0.76, "pace": 1.32, "reach": 0.36, "carry": "cinto", "blunt": true, "poise": 0.09, "about": "Três pontas de ferro sem corte. Prende a arma do outro: aparar fica bem mais fácil."},
	"tanto_lua": {"name": "Tantô da Lua Nova", "kind": "Ninja", "power": 0.74, "pace": 1.46, "reach": 0.28, "carry": "cinto", "back": 2.2, "about": "Aço negro que não brilha. Pelas costas, vale por três."},
	"machado_guerra": {"name": "Machado de guerra", "kind": "Machado", "power": 1.45, "pace": 0.88, "reach": 0.72, "carry": "cinto", "price": 520, "trail": [Vector3(-0.2, -0.05, 0), Vector3(-0.42, -0.17, 0)], "about": "Racha armadura e escudo com o mesmo golpe."},
	# usa os golpes da espada ate ter os seus
	LION_AXE: {"name": "Machado do Leão", "kind": "Machado", "power": 1.6, "pace": 0.95, "reach": 0.715, "carry": "cinto", "trail": [Vector3(-0.06, -0.1, 0), Vector3(-0.33, -0.27, 0)], "about": "Aço, ouro gasto e um rubi na testa do leão. Dormia no porão do navio afundado."},
	"maca_guerra": {"name": "Maça de guerra", "kind": "Impacto", "power": 1.3, "pace": 0.93, "reach": 0.62, "carry": "cinto", "blunt": true, "crush": 1.7, "price": 390, "about": "Seis aletas de aço. Quebra a defesa depressa."},
	"tetsubo": {"name": "Tetsubo", "kind": "Impacto", "power": 1.9, "pace": 0.76, "reach": 0.96, "carry": "costas", "blunt": true, "crush": 2.4, "price": 1000, "about": "Clava de ferro com cravos. Lenta, mas nada fica de pé."},
	# do primeiro duelista (Duels): so quem vence o Goro leva
	"leme_mudo": {"name": "Leme-Mudo", "kind": "Espada", "power": 2.1, "pace": 0.68, "reach": 1.22, "carry": "costas", "crush": 1.5, "trail": [Vector3(-0.42, 0.0, 0), Vector3(-1.2, -0.1, 0)], "about": "O leme da balsa do Goro. Pesado como a travessia: abre a guarda de quem tentar segurar."},
	"naginata": {"name": "Naginata", "kind": "Haste", "power": 1.25, "pace": 0.9, "reach": 1.32, "carry": "costas", "price": 720, "trail": [Vector3(-0.62, 0.0, 0), Vector3(-1.07, 0.1, 0)], "about": "Lâmina curva na ponta de uma haste: ninguém chega perto."},
	LANCE: {"name": "Lança de cavaleiro", "kind": "Montaria", "mount": true, "price": 260, "about": "Usada só a cavalo: estocada e carga com a força do galope."},
	# riposte: quanto o primeiro golpe depois de aparar pesa a mais; slip: s preso se a defesa veio tarde
	"contratempo": {"name": "Katana Contratempo", "kind": "Espada", "power": 1.06, "pace": 1.02, "reach": 0.73, "carry": "bainha_sino", "riposte": 1.35, "slip": 0.4, "about": "Era de Ren. Apare na hora certa e o primeiro contra-ataque sai mais forte. Defesa atrasada custa um instante parado."},
	BOW: {"name": "Arco de bambu", "kind": "Arco", "bow": true, "power": 0.8, "pace": 1.0, "about": "Simples e leve. Segure Quadrado para puxar e solte."},
	LONG_BOW: {"name": "Arco de laca", "kind": "Arco", "bow": true, "power": 1.2, "pace": 0.92, "price": 450, "about": "Mais alto e mais duro: a flecha chega com muito mais força."},
	# steady: parado, a mira anda mais devagar; draw: tempo a mais para puxar
	"arco_coruja": {"name": "Arco da Coruja", "kind": "Arco", "bow": true, "power": 1.12, "pace": 0.86, "draw": 1.3, "steady": 0.55, "about": "Era de Vera. Parado, a mira fica firme. A corda demora um pouco mais."},
}
## Premios de campeao do torneio, na ordem em que saem.
const NINJA := ["ninjato", "kama", "sai", "tanto_lua"]
const HEAVY := ["Machado", "Impacto"]  # seguem os golpes de machado
const ARROWS_MAX := 40
## Armas que o samurai tem nesta partida e a que esta em uso ("" = maos). Fica
## aqui (e nao no mapa) para valer em todos os mapas.
static var owned: Array[String] = [KATANA, BOW, LANCE]
static var wielded := KATANA
static var blade := KATANA  # ultima arma de mao usada (o botao de trocar volta nela)
static var bow := BOW  # arco preferido
static var arrows := ARROWS_MAX
## Torneio: unicas armas que valem na luta (null = todas). [HANDS] = so as maos.
static var only: Variant = null

static var _axe_mat: StandardMaterial3D


## Tudo liberado (Modo Teste, mapas avulsos e jogos salvos antigos).
static func reset() -> void:
	owned = [KATANA, BOW, LANCE]
	wielded = KATANA
	blade = KATANA
	bow = BOW
	arrows = ARROWS_MAX


## Comeco da aventura: a espada de madeira e o arco ficam guardados.
static func start() -> void:
	owned = [BOKKEN, BOW]
	wielded = HANDS
	blade = BOKKEN
	bow = BOW
	arrows = 20


static func has(id: String) -> bool:
	return id in (only as Array) if only != null and id != HANDS else id in owned


static func give(id: String) -> void:
	if not has(id):
		owned.append(id)


static func is_bow(id: String) -> bool:
	return ITEMS.has(id) and ITEMS[id].get("bow", false)


## Serve para lutar a pe com as maos?
static func is_blade(id: String) -> bool:
	return ITEMS.has(id) and not ITEMS[id].has("bow") and not ITEMS[id].has("mount")


static func stat(id: String, what: String, or_else := 1.0) -> float:
	return float((ITEMS[id] as Dictionary).get(what, or_else)) if ITEMS.has(id) else or_else


## Ja da para usar? ("" = sim; senao, o motivo)
static func barred(id: String) -> String:
	if id == HANDS or not ITEMS.has(id):
		return ""
	if ITEMS[id].has("mount"):
		return "Use montado: suba num cavalo."
	if is_bow(id):
		return "" if Styles.knows("arco") else "Aprenda a usar o arco com o Mestre Genzo, no centro de treinamento."
	if ITEMS[id]["kind"] in HEAVY:
		return "" if Styles.knows("machado") else "Aprenda a usar o machado com o Mestre Genzo, no centro de treinamento."
	return "" if Styles.knows("espada") else "Aprenda a usar a espada com o Mestre Genzo, no centro de treinamento."


## Machado do Leao: a cabeca para +Y, o fio para -X, a mao no couro (origem).
static func axe() -> Node3D:
	if _axe_mat == null:
		var m := StandardMaterial3D.new()
		m.albedo_texture = load(RIVER + "r2_machado_leao_cor.jpg")
		m.normal_enabled = true
		m.normal_texture = load(RIVER + "r2_machado_leao_relevo.jpg")
		m.metallic = 0.75
		m.metallic_texture = load(RIVER + "r2_machado_leao_metal.jpg")
		m.metallic_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_BLUE
		m.roughness_texture = m.metallic_texture
		m.roughness_texture_channel = BaseMaterial3D.TEXTURE_CHANNEL_GREEN
		_axe_mat = m
	var root := Node3D.new()
	var mi := MeshInstance3D.new()
	mi.mesh = RiverProps.mesh("r2_machado_leao")
	mi.material_override = _axe_mat
	mi.position.y = -0.024  # meio do couro
	root.add_child(mi)
	return root
