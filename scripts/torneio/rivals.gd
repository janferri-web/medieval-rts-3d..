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
## plan = como luta (Duelist). school e tip_fist = escola e dica no combate corporal.
const ALL := {
	"bento": {"name": "Bento", "job": "aprendiz", "body": "torneio_bento", "skill": 0.36, "best": {"kenjutsu": 0.10, "corporal": 0.0, "livre": 0.04},
		"arm": "bokken", "style": "Dois golpes e fôlego curto",
		"tip": "Ele bate duas vezes seguidas e demora a refazer a guarda. Deixe passar e responda.",
		"school": "Briga de rua", "tip_fist": "Soco, soco e chute, sempre nessa pressa. Apertado, ele larga uma sequência sem fôlego: defenda até o fim e cobre.",
		"plan": "aprendiz", "speed": 2.2, "block": 0.14, "dodge": 0.08, "life": 0.92, "pace": 1.0, "near": 1.55,
		"greet": "Mãos firmes... mãos firmes. Ah! Boa luta!", "again_won": "Aprendi com você da outra vez. Mostra de novo?", "again_lost": "Ganhei uma vez. Todo mundo disse que foi sorte.",
		"yield": "Já deu, já deu! Você é bom nisso."},
	"lia": {"name": "Lia", "job": "mensageira", "body": "torneio_lia", "skill": 0.5, "best": {"kenjutsu": 0.02, "corporal": 0.10, "livre": 0.06},
		"arm": "", "style": "Entra, toca e sai",
		"tip": "Ela roda em volta, dá um golpe só e recua. Corte a saída dela e a vantagem é sua.",
		"school": "Capoeira", "tip_fist": "A ginga esconde o chute. Quando ela tomar distância, vem o furacão: saia de lado.",
		"plan": "mensageira", "speed": 3.6, "block": 0.05, "dodge": 0.42, "life": 0.88, "pace": 0.85, "near": 1.6,
		"greet": "Tenho duas cartas para entregar ainda hoje. Vamos logo?", "again_won": "Da outra vez você fechou o meu caminho. Hoje deixei dois abertos.", "again_lost": "Ainda está me procurando daquele lado?",
		"yield": "Certo, certo. Você corre mais do que parece."},
	"martim": {"name": "Martim", "job": "ferreiro", "body": "torneio_martim", "skill": 0.54, "best": {"kenjutsu": -0.04, "corporal": 0.08, "livre": 0.12},
		"arm": "tetsubo", "style": "Peso e paciência",
		"tip": "O ombro dele sobe antes do golpe forte. Saia da frente e bata enquanto ele se recompõe.",
		"school": "Força bruta", "tip_fist": "Defender muito tempo chama a trombada de ombro, que passa pela guarda. Esquive e bata.",
		"plan": "ferreiro", "speed": 1.25, "block": 0.14, "dodge": 0.0, "life": 1.22, "pace": 1.15, "near": 1.75, "armor": 1.4,
		"greet": "Hm. Aguenta calor? Então aguenta isto.", "again_won": "Ainda sinto aquela. Hoje eu devolvo.", "again_lost": "Voltou. Bom. Ferro se bate duas vezes.",
		"yield": "Chega. Bom braço. Bom braço mesmo."},
	"rosa": {"name": "Rosa", "job": "guarda", "body": "torneio_rosa", "skill": 0.6, "best": {"kenjutsu": 0.10, "corporal": 0.02, "livre": 0.06},
		"arm": "montante", "style": "Guarda alta e resposta",
		"tip": "Ela segura a sequência que já viu e pune. Pare no meio, espere, e bata fora do ritmo.",
		"school": "Boxe", "tip_fist": "Ela fecha a guarda e devolve um gancho de baixo para cima. Não repita a mesma sequência.",
		"plan": "guarda", "speed": 1.7, "block": 0.46, "dodge": 0.03, "life": 1.1, "pace": 1.05, "near": 1.65,
		"greet": "Sem pressa. Eu espero você errar.", "again_won": "Você variou o golpe da última vez. Eu anotei.", "again_lost": "Da outra vez, você me deu o mesmo golpe três vezes. Vai tentar de novo?",
		"yield": "Guarda aberta. A falha foi minha."},
	"nilo": {"name": "Nilo", "job": "pescador", "body": "torneio_nilo", "skill": 0.52, "best": {"kenjutsu": 0.02, "corporal": 0.0, "livre": 0.12},
		"arm": "naginata", "style": "Na ponta do alcance",
		"tip": "Ele mede a distância com o pé e puxa você para a ponta do golpe. Entre de uma vez.",
		"school": "Chutes longos", "tip_fist": "Colou nele? Vem a rasteira. Ela passa pela defesa, mas não pega quem pula.",
		"plan": "pescador", "speed": 2.0, "block": 0.14, "dodge": 0.12, "life": 1.0, "pace": 1.0, "near": 2.3,
		"greet": "Peixe grande não se puxa de uma vez.", "again_won": "Escapou do anzol. Acontece.", "again_lost": "A maré trouxe você de volta.",
		"yield": "Linha partida. Essa é sua."},
	"ina": {"name": "Ina", "job": "caçadora", "body": "torneio_ina", "skill": 0.6, "best": {"kenjutsu": 0.04, "corporal": 0.10, "livre": 0.08},
		"arm": "adaga", "style": "Sempre pelo flanco",
		"tip": "Ela anda de lado e ataca quando você esquiva cedo demais. Guarde a esquiva para o golpe de verdade.",
		"school": "Ninja", "tip_fist": "Mão de faca pelo lado e voadora de longe. O salto avisa: espere e saia da linha.",
		"plan": "cacadora", "speed": 3.2, "block": 0.08, "dodge": 0.32, "life": 0.9, "pace": 0.8, "near": 1.6,
		"greet": "Anda. Quero ver para que lado você foge.", "again_won": "Desta vez fico contra o vento.", "again_lost": "Você sempre rola para o mesmo lado.",
		"yield": "Parou. Você me achou primeiro."},
	"raul": {"name": "Raul", "job": "veterano", "body": "torneio_raul", "skill": 0.64, "best": {"kenjutsu": 0.08, "corporal": 0.04, "livre": 0.04},
		"arm": "machado_guerra", "style": "Muda o passo no meio da luta",
		"tip": "Quando perder metade da vida, ele muda o ritmo. Espere o golpe atrasado antes de responder.",
		"school": "Boxe antigo", "tip_fist": "Depois da metade da luta, ele atrasa o soco de propósito. Espere o braço sair.",
		"plan": "veterano", "speed": 1.5, "block": 0.34, "dodge": 0.05, "life": 1.08, "pace": 1.1, "near": 1.6,
		"greet": "Já lutei com o seu tipo. E com o tipo que veio antes.", "again_won": "Perdi para gente pior. Vamos de novo.", "again_lost": "Você ainda está com pressa.",
		"yield": "O joelho pediu. Eu concordei."},
	"mara": {"name": "Mara", "job": "campeã local", "body": "torneio_mara", "skill": 0.72, "best": {"kenjutsu": 0.10, "corporal": 0.06, "livre": 0.06},
		"arm": "sabre", "style": "Aprende o que você repete",
		"tip": "Ela responde ao golpe que você já repetiu. Varie. Se a investida dela errar, a guarda abre.",
		"school": "Um pouco de cada", "tip_fist": "Ela mistura voadora, soco e meia-lua, e aprende o que você repete. Voadora no vazio abre a guarda.",
		"plan": "campea", "speed": 2.6, "block": 0.3, "dodge": 0.2, "life": 1.0, "pace": 0.95, "near": 1.6,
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


static func tip(id: String, mode: String) -> String:
	return ALL[id]["tip_fist" if bare(id, mode) else "tip"]


static func manner(id: String, mode: String) -> String:
	return ALL[id]["school" if bare(id, mode) else "style"]


static func weapon(id: String) -> String:
	var arm: String = ALL[id]["arm"]
	return "%s usa %s" % [title(id), String(Arms.ITEMS[arm]["name"]).to_lower()] if arm != "" else "%s luta só com o corpo" % title(id)


## Luta sem arma nesta modalidade?
static func bare(id: String, mode: String) -> bool:
	return mode == "corporal" or (mode == "livre" and ALL[id]["arm"] == "")
