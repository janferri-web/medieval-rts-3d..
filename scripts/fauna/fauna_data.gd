class_name FaunaData
extends RefCounted
## Numeros da caca, todos num lugar so: especies, territorios, sorteios, sons e
## limites de cada qualidade grafica. A logica esta em Fauna, Beast e FaunaLog.

const MADRUGADA := 0  # amanhecer
const DIA := 1
const TARDE := 2  # entardecer
const NOITE := 3
const PERIOD_NAMES := ["ao amanhecer", "de dia", "ao entardecer", "à noite"]
## Quando comeca cada periodo (o sol nasce as 6 e se poe as 18; a noite da
## historia vai das 19 as 5).
const STARTS := [5.0, 7.8, 16.2, 19.0]

## v = ate onde ve (m); h = quanto ouve; cone = campo de visao (graus); night = ve
## igual a noite; hp = vida (flecha comum cheia tira 27, no tronco 35); walk/run =
## m/s; r = raio do tronco; rest = janelas de pausa depois do abate (4 = um dia);
## warn/hit/leash = distancias de aviso, de ataque e ate onde persegue.
const SPECIES := {
	"lebre": {"name": "Lebre", "v": 22.0, "h": 1.15, "cone": 220.0, "night": false, "hp": 8.0, "walk": 0.9, "run": 9.5, "r": 0.11, "head": 0.07,
		"rest": 1, "flee": Vector2(12, 22), "loot": {"carne_pequena": 1, "pele_lebre": 1}, "meat": "carne_pequena",
		"habit": "Esconde-se na relva baixa. Dispara em ziguezague e para no capim alto."},
	"perdiz": {"name": "Perdiz", "v": 16.0, "h": 1.0, "cone": 160.0, "night": false, "hp": 5.0, "walk": 0.55, "run": 3.2, "r": 0.10, "head": 0.05,
		"rest": 1, "flee": Vector2(8, 15), "loot": {"carne_pequena": 1, "pena": 2}, "meat": "carne_pequena", "pair": 0.25,
		"habit": "Fica imóvel no capim até o último instante. O voo é curto e avisa os outros bichos."},
	"corco": {"name": "Corço", "v": 32.0, "h": 1.2, "cone": 220.0, "night": false, "hp": 32.0, "walk": 0.95, "run": 10.0, "r": 0.17, "head": 0.10,
		"rest": 2, "flee": Vector2(25, 45), "loot": {"carne_caca": 2, "couro_corco": 1}, "meat": "carne_caca",
		"habit": "Pasta e ergue a cabeça. Foge em diagonal até a mata e às vezes para atrás da cobertura para olhar."},
	"raposa": {"name": "Raposa", "v": 26.0, "h": 1.35, "cone": 160.0, "night": true, "hp": 18.0, "walk": 1.3, "run": 8.5, "r": 0.11, "head": 0.08,
		"rest": 2, "flee": Vector2(15, 30), "loot": {"pele_raposa": 1}, "meat": "",
		"habit": "Anda rente aos arbustos. Olha de lado para um barulho e some atrás das pedras."},
	"javali": {"name": "Javali", "v": 18.0, "h": 1.15, "cone": 160.0, "night": false, "hp": 80.0, "walk": 0.9, "run": 6.5, "r": 0.30, "head": 0.17,
		"rest": 5, "flee": Vector2(14, 26), "loot": {"carne_caca": 2, "couro_javali": 1, "presa_javali": 1}, "meat": "carne_caca",
		"warn": 12.0, "hit": 7.0, "leash": 20.0, "patience": 1.2, "windup": 0.7, "recover": 1.5, "damage": 24.0,
		"habit": "Bufa e raspa o chão antes de investir. A investida é reta: saia de lado."},
	"lobo": {"name": "Lobo-cinzento", "v": 30.0, "h": 1.25, "cone": 160.0, "night": true, "hp": 52.0, "walk": 1.3, "run": 7.5, "r": 0.19, "head": 0.13,
		"rest": 5, "flee": Vector2(20, 36), "loot": {"pele_lobo": 1, "dente_lobo": 1}, "meat": "", "pair": 0.25,
		"warn": 16.0, "hit": 9.0, "leash": 28.0, "patience": 2.2, "windup": 0.6, "recover": 1.4, "damage": 15.0,
		"habit": "Observa de longe e rosna. Sozinho, desiste de quem se afasta. Abaixa o corpo antes do salto."},
	"ursa": {"name": "Ursa-parda", "v": 24.0, "h": 1.3, "cone": 160.0, "night": false, "hp": 175.0, "walk": 1.0, "run": 7.0, "r": 0.42, "head": 0.24,
		"rest": 9, "flee": Vector2(10, 18), "loot": {"carne_caca": 3, "pele_urso": 1, "garra_urso": 1}, "meat": "carne_caca",
		"warn": 18.0, "hit": 10.0, "leash": 25.0, "patience": 1.6, "windup": 0.9, "recover": 1.9, "damage": 36.0,
		"habit": "Ergue o focinho e avisa. A primeira investida é só susto. Recue, que ela volta ao tronco."},
	"lince": {"name": "Lince", "v": 32.0, "h": 1.4, "cone": 160.0, "night": true, "hp": 40.0, "walk": 1.1, "run": 9.5, "r": 0.16, "head": 0.11,
		"rest": 9, "flee": Vector2(18, 34), "loot": {"pele_lince": 1}, "meat": "",
		"warn": 5.0, "hit": 5.0, "leash": 12.0, "patience": 0.4, "windup": 0.7, "recover": 0.5, "damage": 13.0,
		"habit": "Descansa em troncos e pedras. Prefere sair sem ser visto; só salta se estiver encurralado."},
	"vibora": {"name": "Víbora", "v": 5.0, "h": 0.65, "cone": 160.0, "night": false, "hp": 9.0, "walk": 0.5, "run": 1.5, "r": 0.09, "head": 0.06,
		"rest": 2, "flee": Vector2(3, 7), "loot": {"escama_vibora": 1, "presa_vibora": 1}, "meat": "",
		"warn": 3.0, "hit": 1.4, "leash": 3.0, "patience": 0.0, "windup": 0.6, "recover": 1.6, "damage": 6.0, "poison": 4.0,
		"habit": "Descansa em pedra morna. Silva a três passos; não persegue ninguém."},
}
const TERRITORIAL := ["javali", "lobo", "ursa", "lince", "vibora"]
const PAIR := 0.25
const WHITE := 0.10  # chance de o corco sorteado ser o branco (amanhecer/entardecer)
const WHITE_LOOT := {"carne_caca": 2, "pele_clara": 1}
const WHITE_REST := 20  # cinco dias
const BODY_LIFE := 5  # janelas que um corpo fica no lugar (sempre mais de um dia)

const TABLES := {
	"A21": [[["lebre", 36], ["perdiz", 18], ["corco", 11]], [["lebre", 18], ["perdiz", 16]], [["lebre", 36], ["perdiz", 18], ["corco", 11]], [["lebre", 9], ["raposa", 8]]],
	"F2_pinhal": [[["corco", 30], ["raposa", 13], ["lebre", 10]], [["lebre", 11], ["corco", 9], ["raposa", 4]], [["corco", 30], ["raposa", 13], ["lebre", 10]], [["raposa", 18], ["corco", 6]]],
	"F2_atalho": [[["javali", 22]], [["javali", 10]], [["javali", 22]], [["javali", 17]]],
	"A22": [[["corco", 21], ["raposa", 14], ["perdiz", 12], ["lince", 3]], [["perdiz", 11], ["vibora", 9], ["corco", 7]], [["corco", 21], ["raposa", 14], ["perdiz", 12], ["lince", 3]], [["lobo", 16], ["raposa", 10], ["lince", 6]]],
	"M1": [[["javali", 18], ["lobo", 12], ["ursa", 7], ["lince", 3]], [["javali", 10], ["ursa", 6], ["vibora", 7]], [["javali", 18], ["lobo", 12], ["ursa", 7], ["lince", 3]], [["lobo", 23], ["javali", 9], ["ursa", 5], ["lince", 5]]],
}

## Territorios. area = retangulo (x, z, largura, fundura); feed = onde comem;
## hide = refugio; exits = por onde vao embora; keep = circulos proibidos
## [x, z, raio]; way = o que se ve de longe, para as pistas; path = trilha onde
## cai a primeira pista. So "ready" entra no jogo: F2 e M1 esperam o mapa delas.
const LANDS := {
	"A21": {"ready": true, "map": "abrigo", "name": "Pasto no alto", "white": false,
		"area": Rect2(-112, -230, 254, 112),
		"feed": [Vector2(-46, -138), Vector2(-62, -152), Vector2(-78, -136), Vector2(-28, -168), Vector2(4, -172), Vector2(58, -160), Vector2(76, -146), Vector2(92, -164), Vector2(34, -178), Vector2(112, -150), Vector2(-90, -166), Vector2(72, -182)],
		"hide": [Vector2(-60, -196), Vector2(-22, -204), Vector2(18, -206), Vector2(52, -204), Vector2(88, -202), Vector2(118, -182), Vector2(-98, -186)],
		"exits": [Vector2(-106, -204), Vector2(-40, -226), Vector2(44, -226), Vector2(122, -212)],
		"keep": [[16.0, -133.0, 20.0], [36.0, -135.0, 15.0], [-24.0, -130.0, 12.0], [-4.0, -139.0, 10.0], [3.0, -126.0, 9.0], [50.0, -141.0, 8.0], [47.0, -124.0, 7.0]],
		"path": [Vector2(-66, -114), Vector2(-62, -128), Vector2(-40, -150), Vector2(20, -152), Vector2(60, -190), Vector2(90, -240)],
		"way": [["os pinheiros", Vector2(20, -225)], ["os pinheiros do poente", Vector2(-110, -190)], ["o carvalho gigante", Vector2(-24, -130)], ["o monte do nascente", Vector2(130, -170)], ["a beira do paredão", Vector2(30, -112)]]},
	"A22": {"ready": true, "map": "abrigo", "name": "Mata da outra margem", "white": true,
		"area": Rect2(-118, 68, 262, 36),
		"feed": [Vector2(-22, 82), Vector2(-78, 96), Vector2(-66, 84), Vector2(-92, 88), Vector2(34, 98), Vector2(52, 99), Vector2(76, 84), Vector2(98, 95), Vector2(124, 88)],
		"hide": [Vector2(-34, 100), Vector2(-60, 101), Vector2(-84, 100), Vector2(-108, 96), Vector2(20, 101), Vector2(46, 102), Vector2(70, 102), Vector2(92, 102), Vector2(118, 100)],
		"exits": [Vector2(-114, 92), Vector2(138, 92), Vector2(-76, 103), Vector2(104, 103)],
		"keep": [[0.0, 66.0, 17.0], [12.0, 89.0, 6.0], [-50.0, 83.0, 8.0]],
		"only": {"lobo": [Vector2(-92, 88), Vector2(-104, 94), Vector2(98, 95), Vector2(124, 88)]},  # longe da ponte
		"path": [Vector2(0, 66), Vector2(2, 78), Vector2(22, 88), Vector2(60, 92), Vector2(110, 86)],
		"way": [["a capela em ruínas", Vector2(-30, 90)], ["a encosta", Vector2(10, 130)], ["a mata do poente", Vector2(-125, 92)], ["a mata do nascente", Vector2(150, 92)], ["a clareira dos lenhadores", Vector2(34, 104)]]},
	"F2_pinhal": {"ready": false, "map": "", "name": "Pinhal dos cortes", "white": true},
	"F2_atalho": {"ready": false, "map": "", "name": "Atalho dos lenhadores", "white": false},
	"M1": {"ready": false, "map": "", "name": "Mata de Caça", "white": false},
}
## Moitas de capim alto, para se esconder: [x, z, raio]. Plantadas por WildDecor.
const TALL := [[-56.0, -140.0, 5.5], [-40.0, -160.0, 6.0], [-70.0, -160.0, 5.0], [-12.0, -180.0, 6.0], [22.0, -168.0, 4.5], [48.0, -170.0, 6.0], [66.0, -154.0, 5.0],
	[84.0, -154.0, 5.0], [100.0, -160.0, 6.0], [-86.0, -150.0, 5.5], [82.0, -176.0, 5.0], [10.0, -190.0, 5.0],
	[-34.0, 78.0, 4.0], [-56.0, 94.0, 4.5], [-80.0, 92.0, 4.5], [42.0, 96.5, 4.0], [64.0, 100.0, 4.0], [88.0, 92.0, 4.5], [112.0, 96.0, 4.0]]

## Ruidos: [raio em metros, forca (0 fraco, 1 normal, 2 forte)].
const NOISE := {"leve": [4.0, 0], "passo": [11.0, 1], "corrida": [24.0, 2], "cavalo": [17.0, 1], "galope": [38.0, 2], "queda": [20.0, 2],
	"disparo": [8.0, 0], "impacto": [13.0, 1], "combate": [36.0, 2]}
const GROUND := {"grama": 0.7, "terra": 1.0, "pedra": 1.35, "galho": 1.35}  # so para passos e pousos
const STIR := [12.0, 25.0, 50.0]  # suspeita por ruido fraco, normal e forte
const SEEN := {"parado": 15.0, "leve": 25.0, "passo": 50.0, "corrida": 90.0}  # suspeita por segundo a vista
const SNEAK := 1.29  # m/s do passo leve: 30% da corrida
const LEVE := 1.4  # abaixo disto o passo faz pouco barulho

## Animais em cena, com pensamento completo, corpos e pistas, por Quality.level
## (Alta, Media, Economica, Automatica). Um so grupo ataca por vez.
const LIMITS := [
	{"beasts": 5, "minds": 3, "bodies": 4, "signs": 3},
	{"beasts": 4, "minds": 3, "bodies": 3, "signs": 3},
	{"beasts": 3, "minds": 2, "bodies": 2, "signs": 2},
	{"beasts": 4, "minds": 3, "bodies": 3, "signs": 3},
]
const COME := Vector2(35, 60)  # distancia em que um animal pode surgir
const GONE := 82.0  # mais longe que isto, sem ninguem ver, sai de cena
const NEAR := 32.0  # ate aqui, animacao em todos os quadros
const STACK := 20  # quantos de cada material cabem na bolsa

## O que cada especie deixa no caminho: [textura, texto].
const SIGNS := {
	"lebre": ["pegada_lebre", "dois pares de marcas miúdas"], "perdiz": ["penas", "penas curtas no capim"],
	"corco": ["pegada_casco", "cascos fendidos e brotos mordidos"], "raposa": ["pegada_linha", "pegadas estreitas, em linha"],
	"javali": ["terra_revolvida", "terra revolvida e raízes à mostra"], "lobo": ["pegada_pata", "pegadas largas, de garras fincadas"],
	"ursa": ["arranhao", "casca riscada acima da cintura"], "lince": ["pegada_lince", "marcas arredondadas e pelos"], "vibora": ["rastro", "um rastro sinuoso nas folhas"],
}
## So o som, sem dizer que bicho e: quem descobre e o jogador.
const CAPTIONS := {"lebre": "Batida seca no chão", "perdiz": "Bater de asas", "corco": "Latido rouco", "raposa": "Ganido", "javali": "Bufo grave",
	"lobo": "Rosnado", "ursa": "Rugido", "lince": "Chiado de aviso", "vibora": "Silvo", "uivo": "Uivo ao longe"}


static func period(h: float) -> int:
	h = fposmod(h, 24.0)
	if h < STARTS[0] or h >= STARTS[3]:
		return NOITE
	return DIA if h >= STARTS[1] and h < STARTS[2] else (MADRUGADA if h < STARTS[1] else TARDE)


## Territorio onde o ponto esta ("" = nenhum).
static func land_at(map: String, x: float, z: float) -> String:
	for id: String in LANDS:
		var l: Dictionary = LANDS[id]
		if l["ready"] and l["map"] == map and (l["area"] as Rect2).has_point(Vector2(x, z)):
			return id
	return ""


static func kept_out(l: Dictionary, x: float, z: float) -> bool:
	for k: Array in l.get("keep", []):
		if Vector2(x - k[0], z - k[1]).length() < k[2]:
			return true
	return false


static func limits() -> Dictionary:
	return LIMITS[Quality.level]
