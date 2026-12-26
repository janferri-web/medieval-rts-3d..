class_name Rivals
extends RefCounted
## Os oito inscritos fixos do torneio. So dados: ids, textos, numeros e caminhos
## (nenhum modelo fica carregado por causa desta tabela).

const HERO := "heroi"
const ORDER := ["bento", "lia", "martim", "rosa", "nilo", "ina", "raul", "mara"]
## body = corpo que ja existe no jogo; size = tamanho dele; skill = habilidade
## (0 a 1); best = quanto rende em cada modalidade; arm = arma nas armas livres.
## arm: qualquer uma de Arms.ITEMS menos "katana" (essa e so do heroi). Vazio = luta so com o corpo ate nas armas livres. life = vida nas armas livres
## (nas outras modalidades e igual para todos); pace = espera entre os golpes.
## plan = como luta (Duelist).
const ALL := {
	"bento": {"name": "Bento", "body": "torneio_bento", "skill": 0.36, "best": {"kenjutsu": 0.10, "corporal": 0.0, "livre": 0.04},
		"arm": "bokken",
		"plan": "aprendiz", "speed": 2.2, "block": 0.14, "dodge": 0.08, "life": 0.92, "pace": 1.0, "near": 1.55,
		"greet": "Mãos firmes... mãos firmes. Ah! Boa luta!", "again_won": "Aprendi com você da outra vez. Mostra de novo?", "again_lost": "Ganhei uma vez. Todo mundo disse que foi sorte.",
		"yield": "Já deu, já deu! Você é bom nisso."},
	"lia": {"name": "Lia", "body": "torneio_lia", "skill": 0.5, "best": {"kenjutsu": 0.02, "corporal": 0.10, "livre": 0.06},
		"arm": "",
		"plan": "mensageira", "speed": 3.6, "block": 0.05, "dodge": 0.42, "life": 0.88, "pace": 0.85, "near": 1.6,
		"greet": "Tenho duas cartas para entregar ainda hoje. Vamos logo?", "again_won": "Da outra vez você fechou o meu caminho. Hoje deixei dois abertos.", "again_lost": "Ainda está me procurando daquele lado?",
		"yield": "Certo, certo. Você corre mais do que parece."},
	"martim": {"name": "Martim", "body": "torneio_martim", "skill": 0.54, "best": {"kenjutsu": -0.04, "corporal": 0.08, "livre": 0.12},
		"arm": "tetsubo",
		"plan": "ferreiro", "speed": 1.25, "block": 0.14, "dodge": 0.0, "life": 1.22, "pace": 1.15, "near": 1.75, "armor": 1.4,
		"greet": "Hm. Aguenta calor? Então aguenta isto.", "again_won": "Ainda sinto aquela. Hoje eu devolvo.", "again_lost": "Voltou. Bom. Ferro se bate duas vezes.",
		"yield": "Chega. Bom braço. Bom braço mesmo."},
	"rosa": {"name": "Rosa", "body": "torneio_rosa", "skill": 0.6, "best": {"kenjutsu": 0.10, "corporal": 0.02, "livre": 0.06},
		"arm": "montante",
		"plan": "guarda", "speed": 1.7, "block": 0.46, "dodge": 0.03, "life": 1.1, "pace": 1.05, "near": 1.65,
		"greet": "Sem pressa. Eu espero você errar.", "again_won": "Você variou o golpe da última vez. Eu anotei.", "again_lost": "Da outra vez, você me deu o mesmo golpe três vezes. Vai tentar de novo?",
		"yield": "Guarda aberta. A falha foi minha."},
	"nilo": {"name": "Nilo", "body": "torneio_nilo", "skill": 0.52, "best": {"kenjutsu": 0.02, "corporal": 0.0, "livre": 0.12},
		"arm": "naginata",
		"plan": "pescador", "speed": 2.0, "block": 0.14, "dodge": 0.12, "life": 1.0, "pace": 1.0, "near": 2.3,
		"greet": "Peixe grande não se puxa de uma vez.", "again_won": "Escapou do anzol. Acontece.", "again_lost": "A maré trouxe você de volta.",
		"yield": "Linha partida. Essa é sua."},
	"ina": {"name": "Ina", "body": "torneio_ina", "skill": 0.6, "best": {"kenjutsu": 0.04, "corporal": 0.10, "livre": 0.08},
		"arm": "adaga",
		"plan": "cacadora", "speed": 3.2, "block": 0.08, "dodge": 0.32, "life": 0.9, "pace": 0.8, "near": 1.6,
		"greet": "Anda. Quero ver para que lado você foge.", "again_won": "Desta vez fico contra o vento.", "again_lost": "Você sempre rola para o mesmo lado.",
		"yield": "Parou. Você me achou primeiro."},
	"raul": {"name": "Raul", "body": "torneio_raul", "skill": 0.64, "best": {"kenjutsu": 0.08, "corporal": 0.04, "livre": 0.04},
		"arm": "machado_guerra",
		"plan": "veterano", "speed": 1.5, "block": 0.34, "dodge": 0.05, "life": 1.08, "pace": 1.1, "near": 1.6,
		"greet": "Já lutei com o seu tipo. E com o tipo que veio antes.", "again_won": "Perdi para gente pior. Vamos de novo.", "again_lost": "Você ainda está com pressa.",
		"yield": "O joelho pediu. Eu concordei."},
	"mara": {"name": "Mara", "body": "torneio_mara", "skill": 0.72, "best": {"kenjutsu": 0.10, "corporal": 0.06, "livre": 0.06},
		"arm": "sabre",
		"plan": "campea", "speed": 2.6, "block": 0.3, "dodge": 0.2, "life": 1.0, "pace": 0.95, "near": 1.6,
		"greet": "Mostre alguma coisa que eu ainda não vi.", "again_won": "Refiz aquela luta na cabeça a semana inteira.", "again_lost": "Trouxe algo novo ou só coragem?",
		"yield": "Limpo. Não tenho do que reclamar."},
}


static func title(id: String) -> String:
	return "Você" if id == HERO else String(ALL[id]["name"])


## Forca para simular um confronto que ninguem ve.
static func strength(id: String, mode: String, form: float) -> float:
	var r: Dictionary = ALL[id]
	return float(r["skill"]) + float((r["best"] as Dictionary)[mode]) + clampf(form, -0.1, 0.1)


static func weapon(id: String) -> String:
	var arm: String = ALL[id]["arm"]
	return "%s usa %s" % [title(id), String(Arms.ITEMS[arm]["name"]).to_lower()] if arm != "" else "%s de mãos vazias" % title(id)


## Luta sem arma nesta modalidade?
static func bare(id: String, mode: String) -> bool:
	return mode == "corporal" or (mode == "livre" and ALL[id]["arm"] == "")
