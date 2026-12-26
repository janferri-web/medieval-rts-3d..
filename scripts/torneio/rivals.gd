class_name Rivals
extends RefCounted
## Os oito inscritos fixos do torneio. So dados: ids, textos, numeros e caminhos
## (nenhum modelo fica carregado por causa desta tabela).

const HERO := "heroi"
const ORDER := ["bento", "lia", "martim", "rosa", "nilo", "ina", "raul", "mara"]
## body = corpo que ja existe no jogo; size = tamanho dele; skill = habilidade
## (0 a 1); best = quanto rende em cada modalidade; arms = arma nas armas livres.
## Golpes: sword/fist/free, cada um [golpes, espera entre eles].
## plan = como luta (Duelist).
const ALL := {
	"bento": {"name": "Bento", "job": "aprendiz", "body": "bebado", "skill": 0.36, "best": {"kenjutsu": 0.10, "corporal": 0.0, "livre": 0.04},
		"arm": "espada_curta", "style": "Dois golpes e fôlego curto",
		"tip": "Ele bate duas vezes seguidas e demora a refazer a guarda. Deixe passar e responda.",
		"plan": "aprendiz", "speed": 2.0, "block": 0.18, "dodge": 0.05, "near": 1.55,
		"greet": "Mãos firmes... mãos firmes. Ah! Boa luta!", "again_won": "Aprendi com você da outra vez. Mostra de novo?", "again_lost": "Ganhei uma vez. Todo mundo disse que foi sorte.",
		"yield": "Já deu, já deu! Você é bom nisso."},
	"lia": {"name": "Lia", "job": "mensageira", "body": "dama", "skill": 0.5, "best": {"kenjutsu": 0.02, "corporal": 0.10, "livre": 0.06},
		"arm": "espada_curta", "style": "Entra, toca e sai",
		"tip": "Ela roda em volta, dá um golpe só e recua. Corte a saída dela e a vantagem é sua.",
		"plan": "mensageira", "speed": 3.0, "block": 0.08, "dodge": 0.3, "near": 1.6,
		"greet": "Tenho duas cartas para entregar ainda hoje. Vamos logo?", "again_won": "Da outra vez você fechou o meu caminho. Hoje deixei dois abertos.", "again_lost": "Ainda está me procurando daquele lado?",
		"yield": "Certo, certo. Você corre mais do que parece."},
	"martim": {"name": "Martim", "job": "ferreiro", "body": "monge", "size": 0.86, "skill": 0.54, "best": {"kenjutsu": -0.04, "corporal": 0.08, "livre": 0.12},
		"arm": "maca_guerra", "style": "Peso e paciência",
		"tip": "O ombro dele sobe antes do golpe forte. Saia da frente e bata enquanto ele se recompõe.",
		"plan": "ferreiro", "speed": 1.35, "block": 0.16, "dodge": 0.0, "near": 1.75, "armor": 1.4,
		"greet": "Hm. Aguenta calor? Então aguenta isto.", "again_won": "Ainda sinto aquela. Hoje eu devolvo.", "again_lost": "Voltou. Bom. Ferro se bate duas vezes.",
		"yield": "Chega. Bom braço. Bom braço mesmo."},
	"rosa": {"name": "Rosa", "job": "guarda", "body": "dama", "skill": 0.6, "best": {"kenjutsu": 0.10, "corporal": 0.02, "livre": 0.06},
		"arm": "montante", "style": "Guarda alta e resposta",
		"tip": "Ela segura a sequência que já viu e pune. Pare no meio, espere, e bata fora do ritmo.",
		"plan": "guarda", "speed": 1.9, "block": 0.42, "dodge": 0.05, "near": 1.65,
		"greet": "Sem pressa. Eu espero você errar.", "again_won": "Você variou o golpe da última vez. Eu anotei.", "again_lost": "Da outra vez, você me deu o mesmo golpe três vezes. Vai tentar de novo?",
		"yield": "Guarda aberta. A falha foi minha."},
	"nilo": {"name": "Nilo", "job": "pescador", "body": "bebado", "skill": 0.52, "best": {"kenjutsu": 0.02, "corporal": 0.0, "livre": 0.12},
		"arm": "naginata", "style": "Na ponta do alcance",
		"tip": "Ele mede a distância com o pé e puxa você para a ponta do golpe. Entre de uma vez.",
		"plan": "pescador", "speed": 2.1, "block": 0.16, "dodge": 0.12, "near": 2.3,
		"greet": "Peixe grande não se puxa de uma vez.", "again_won": "Escapou do anzol. Acontece.", "again_lost": "A maré trouxe você de volta.",
		"yield": "Linha partida. Essa é sua."},
	"ina": {"name": "Ina", "job": "caçadora", "body": "dama", "skill": 0.6, "best": {"kenjutsu": 0.04, "corporal": 0.10, "livre": 0.08},
		"arm": "sabre", "style": "Sempre pelo flanco",
		"tip": "Ela anda de lado e ataca quando você esquiva cedo demais. Guarde a esquiva para o golpe de verdade.",
		"plan": "cacadora", "speed": 2.6, "block": 0.12, "dodge": 0.22, "near": 1.6,
		"greet": "Anda. Quero ver para que lado você foge.", "again_won": "Desta vez fico contra o vento.", "again_lost": "Você sempre rola para o mesmo lado.",
		"yield": "Parou. Você me achou primeiro."},
	"raul": {"name": "Raul", "job": "veterano", "body": "bebado", "skill": 0.64, "best": {"kenjutsu": 0.08, "corporal": 0.04, "livre": 0.04},
		"arm": "katana", "style": "Muda o passo no meio da luta",
		"tip": "Quando perder metade da vida, ele muda o ritmo. Espere o golpe atrasado antes de responder.",
		"plan": "veterano", "speed": 1.7, "block": 0.34, "dodge": 0.05, "near": 1.6,
		"greet": "Já lutei com o seu tipo. E com o tipo que veio antes.", "again_won": "Perdi para gente pior. Vamos de novo.", "again_lost": "Você ainda está com pressa.",
		"yield": "O joelho pediu. Eu concordei."},
	"mara": {"name": "Mara", "job": "campeã local", "body": "dama", "skill": 0.72, "best": {"kenjutsu": 0.10, "corporal": 0.06, "livre": 0.06},
		"arm": "katana", "style": "Aprende o que você repete",
		"tip": "Ela responde ao golpe que você já repetiu. Varie. Se a investida dela errar, a guarda abre.",
		"plan": "campea", "speed": 2.3, "block": 0.3, "dodge": 0.16, "near": 1.6,
		"greet": "Mostre alguma coisa que eu ainda não vi.", "again_won": "Refiz aquela luta na cabeça a semana inteira.", "again_lost": "Trouxe algo novo ou só coragem?",
		"yield": "Limpo. Não tenho do que reclamar."},
}


static func title(id: String) -> String:
	return "Você" if id == HERO else String(ALL[id]["name"])


static func about(id: String) -> String:
	return "visitante" if id == HERO else String(ALL[id]["job"])


## Forca para simular um confronto que ninguem ve.
static func strength(id: String, mode: String, form: float) -> float:
	var r: Dictionary = ALL[id]
	return float(r["skill"]) + float((r["best"] as Dictionary)[mode]) + clampf(form, -0.1, 0.1)
