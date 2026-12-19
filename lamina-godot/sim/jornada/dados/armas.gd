# GERADO por lamina-godot/tools/trace-gerar-dados.mjs a partir de coroas/src/lamina/jornada/dados/armas.js. Não edite à mão:
# mude o JS e rode o gerador de novo.
extends RefCounted

static var RARIDADE = {
	"comum": {"nome": "Comum", "cor": "#c9c4b8"},
	"incomum": {"nome": "Incomum", "cor": "#8fc28a"},
	"rara": {"nome": "Rara", "cor": "#7fa8e0"},
	"lendaria": {"nome": "Lendária", "cor": "#e0b45a"}
}

static var TIPOS = {
	"katana": {"nome": "Katana equilibrada"},
	"wakizashi": {"nome": "Wakizashi"},
	"katanaLeve": {"nome": "Katana leve"},
	"katanaPesada": {"nome": "Katana pesada"},
	"odachi": {"nome": "Nodachi / Odachi"},
	"duas": {"nome": "Duas espadas"}
}

static var ARMAS = {
	"andarilho": {
		"id": "andarilho",
		"nome": "Katana do Andarilho",
		"tipo": "katana",
		"raridade": "comum",
		"valor": 60.0,
		"descricao": "Lâmina simples, bem afiada e bem equilibrada. Serve a quem ainda está aprendendo o próprio caminho.",
		"peso": 1.15,
		"comprimento": 1.0,
		"equilibrio": 0.38,
		"dano": 12.0,
		"postura": 9.0,
		"alcance": 2.35,
		"arco": 120.0,
		"defesa": 0.62,
		"impacto": 1.0,
		"golpes": "katana",
		"especial": null,
		"modelo": {"lamina": 0.72, "curva": 0.022, "largura": 0.032, "cabo": 0.25, "tsuba": "redonda", "fio": "#d8dde2", "tsukaCor": "#2a2420", "sayaCor": "#3a2a20"},
		"icone": "#b9c0c6"
	},
	"wakizashi": {
		"id": "wakizashi",
		"nome": "Wakizashi de Ferro Velho",
		"tipo": "wakizashi",
		"raridade": "comum",
		"valor": 45.0,
		"descricao": "Espada curta de aldeia. Pouco alcance, mas corta rápido e quase não cansa o braço.",
		"peso": 0.62,
		"comprimento": 0.68,
		"equilibrio": 0.34,
		"dano": 8.5,
		"postura": 6.0,
		"alcance": 1.95,
		"arco": 110.0,
		"defesa": 0.48,
		"impacto": 0.7,
		"golpes": "katana",
		"especial": {"id": "passoCurto", "nome": "Passo Curto", "descricao": "Corte rápido avançando por dentro da guarda do inimigo; atravessa a defesa leve."},
		"modelo": {"lamina": 0.44, "curva": 0.016, "largura": 0.03, "cabo": 0.17, "tsuba": "quadrada", "fio": "#cfd2d0", "tsukaCor": "#3b2b22", "sayaCor": "#2b2b2b"},
		"icone": "#a7a9a5"
	},
	"salgueiro": {
		"id": "salgueiro",
		"nome": "Folha de Salgueiro",
		"tipo": "katanaLeve",
		"raridade": "incomum",
		"valor": 180.0,
		"descricao": "Fina e flexível como a folha que lhe dá o nome. Encadeia cortes com leveza, mas quase não abala guerreiros firmes.",
		"peso": 0.88,
		"comprimento": 0.98,
		"equilibrio": 0.32,
		"dano": 11.0,
		"postura": 6.0,
		"alcance": 2.35,
		"arco": 125.0,
		"defesa": 0.5,
		"impacto": 0.75,
		"golpes": "katana",
		"especial": {"id": "ventoCortante", "nome": "Vento Cortante", "descricao": "Três cortes em sequência num único avanço. Depois de uma esquiva perfeita, sai mais rápido."},
		"modelo": {"lamina": 0.73, "curva": 0.03, "largura": 0.026, "cabo": 0.24, "tsuba": "flor", "fio": "#e6ecf0", "tsukaCor": "#e8e2d2", "sayaCor": "#5b7a5a"},
		"icone": "#a7d0a2"
	},
	"quebraElmos": {
		"id": "quebraElmos",
		"nome": "Quebra-Elmos",
		"tipo": "katanaPesada",
		"raridade": "incomum",
		"valor": 220.0,
		"descricao": "Katana de lâmina grossa, forjada para atravessar armaduras. Cada golpe é um compromisso.",
		"peso": 1.75,
		"comprimento": 1.06,
		"equilibrio": 0.46,
		"dano": 16.0,
		"postura": 15.0,
		"alcance": 2.45,
		"arco": 120.0,
		"defesa": 0.72,
		"impacto": 1.4,
		"golpes": "katana",
		"especial": {"id": "esmagar", "nome": "Golpe Esmagador", "descricao": "Golpe descendente de duas mãos que esmaga a guarda: sempre quebra a defesa e pesa na postura."},
		"modelo": {"lamina": 0.76, "curva": 0.018, "largura": 0.042, "cabo": 0.29, "tsuba": "quadrada", "fio": "#c9ced3", "tsukaCor": "#1d1d22", "sayaCor": "#202020"},
		"icone": "#8e959c"
	},
	"tempestade": {
		"id": "tempestade",
		"nome": "Odachi Tempestade de Cedros",
		"tipo": "odachi",
		"raridade": "rara",
		"valor": 420.0,
		"descricao": "Lâmina enorme de campo de batalha. Varre grupos e quebra posturas, mas deixa quem a empunha exposto depois de cada golpe.",
		"peso": 2.7,
		"comprimento": 1.55,
		"equilibrio": 0.5,
		"dano": 18.0,
		"postura": 19.0,
		"alcance": 3.05,
		"arco": 150.0,
		"defesa": 0.7,
		"impacto": 1.7,
		"golpes": "odachi",
		"especial": {"id": "arcoLargo", "nome": "Arco Largo", "descricao": "Giro completo com a lâmina estendida; derruba quem estiver em volta."},
		"modelo": {"lamina": 1.12, "curva": 0.035, "largura": 0.038, "cabo": 0.4, "tsuba": "redonda", "fio": "#dde3e8", "tsukaCor": "#3a1f1a", "sayaCor": "#4a2a1f"},
		"icone": "#c7b08c",
		"requisitos": {"tecnica": null, "nota": "Lenta: prefira-a contra grupos e guerreiros pesados."}
	},
	"garras": {
		"id": "garras",
		"nome": "Garras Gêmeas",
		"tipo": "duas",
		"raridade": "rara",
		"valor": 460.0,
		"descricao": "Par de lâminas antigas deixado no altar dos ancestrais. Pressão constante: cortes alternados que não dão tempo de respirar, mas guarda frágil.",
		"peso": 1.55,
		"comprimento": 0.82,
		"equilibrio": 0.34,
		"dano": 8.0,
		"postura": 7.0,
		"alcance": 2.15,
		"arco": 115.0,
		"defesa": 0.4,
		"impacto": 0.8,
		"golpes": "duas",
		"especial": {"id": "dancaCruzada", "nome": "Dança Cruzada", "descricao": "Avança girando com as duas lâminas: quatro cortes seguidos."},
		"modelo": {"lamina": 0.6, "curva": 0.024, "largura": 0.029, "cabo": 0.2, "tsuba": "flor", "fio": "#e4e6ea", "tsukaCor": "#5a1b1b", "sayaCor": "#3d1a1a", "par": true},
		"icone": "#d08a8a"
	},
	"silencio": {
		"id": "silencio",
		"nome": "Lâmina do Silêncio",
		"tipo": "katana",
		"raridade": "lendaria",
		"valor": 900.0,
		"descricao": "A espada do General Silencioso. Quase não faz som ao sair da bainha. Equilibrada como poucas: rápida, firme e precisa.",
		"peso": 1.1,
		"comprimento": 1.02,
		"equilibrio": 0.34,
		"dano": 15.0,
		"postura": 13.0,
		"alcance": 2.5,
		"arco": 125.0,
		"defesa": 0.75,
		"impacto": 1.1,
		"golpes": "katana",
		"especial": {"id": "iaiSilencio", "nome": "Iai do Silêncio", "descricao": "Saque relâmpago: atravessa vários metros num instante e corta tudo no caminho."},
		"modelo": {"lamina": 0.75, "curva": 0.03, "largura": 0.034, "cabo": 0.27, "tsuba": "redonda", "fio": "#f2f5f8", "tsukaCor": "#eeeae0", "sayaCor": "#1b1e22", "hamon": true},
		"icone": "#e9e4d6"
	}
}

static var ESPECIAIS = {
	"passoCurto": {"dur": 0.5, "hit": 0.14, "cancel": 0.3, "dmg": 16.0, "post": 14.0, "range": 2.2, "arc": 90.0, "push": 0.8, "lunge": 2.2, "lungeT": [0.0, 0.14], "stop": 0.06, "clip": "klDashHit", "guardBreak": true, "next": "L2", "fol": 26.0},
	"ventoCortante": {
		"dur": 0.95,
		"hit": 0.14,
		"cancel": 0.72,
		"dmg": 10.0,
		"post": 6.0,
		"range": 2.4,
		"arc": 130.0,
		"push": 0.5,
		"lunge": 2.6,
		"lungeT": [0.0, 0.5],
		"stop": 0.06,
		"clip": "blCutL3",
		"fol": 30.0,
		"hits": [
			{"t": 0.14, "dmg": 10.0, "post": 6.0},
			{"t": 0.32, "dmg": 10.0, "post": 6.0},
			{"t": 0.5, "dmg": 14.0, "post": 9.0}
		],
		"next": null
	},
	"esmagar": {"dur": 1.0, "hit": 0.46, "cancel": 0.76, "dmg": 34.0, "post": 70.0, "range": 2.7, "arc": 110.0, "push": 2.8, "lunge": 1.0, "lungeT": [0.2, 0.46], "stop": 0.16, "clip": "blHeavy", "heavy": true, "guardBreak": true, "unblockable": true, "next": null, "fol": 34.0},
	"arcoLargo": {"dur": 1.1, "hit": 0.42, "cancel": 0.84, "dmg": 34.0, "post": 60.0, "range": 3.6, "arc": 360.0, "push": 3.4, "lunge": 0.4, "lungeT": [0.1, 0.42], "stop": 0.16, "clip": "blSpin", "heavy": true, "guardBreak": true, "next": null, "fol": 38.0},
	"dancaCruzada": {
		"dur": 1.05,
		"hit": 0.14,
		"cancel": 0.84,
		"dmg": 9.0,
		"post": 8.0,
		"range": 2.5,
		"arc": 200.0,
		"push": 0.6,
		"lunge": 3.2,
		"lungeT": [0.0, 0.62],
		"stop": 0.06,
		"clip": "dlSpin",
		"fol": 32.0,
		"hits": [
			{"t": 0.14, "dmg": 9.0, "post": 8.0},
			{"t": 0.3, "dmg": 9.0, "post": 8.0},
			{"t": 0.46, "dmg": 9.0, "post": 8.0},
			{"t": 0.62, "dmg": 14.0, "post": 14.0, "arc": 360.0}
		],
		"next": null
	},
	"iaiSilencio": {"dur": 0.78, "hit": 0.2, "cancel": 0.56, "dmg": 42.0, "post": 55.0, "range": 2.6, "arc": 70.0, "push": 1.4, "lunge": 7.0, "lungeT": [0.06, 0.24], "stop": 0.12, "clip": "klDashHit", "heavy": true, "guardBreak": true, "pierce": true, "next": null, "fol": 36.0}
}

static var GOLPES_DUAS = {
	"L1": {"dur": 0.36, "hit": 0.12, "cancel": 0.2, "dmg": 9.0, "post": 7.0, "range": 2.15, "arc": 115.0, "push": 0.35, "lunge": 0.9, "lungeT": [0.02, 0.12], "stop": 0.04, "clip": "dlSlashR", "next": "L2", "nextH": "H2"},
	"L2": {"dur": 0.36, "hit": 0.12, "cancel": 0.2, "dmg": 9.0, "post": 7.0, "range": 2.15, "arc": 115.0, "push": 0.35, "lunge": 0.9, "lungeT": [0.02, 0.12], "stop": 0.04, "clip": "dlSlashL", "next": "L3", "nextH": "H2"},
	"L3": {
		"dur": 0.52,
		"hit": 0.14,
		"cancel": 0.34,
		"dmg": 8.0,
		"post": 7.0,
		"range": 2.2,
		"arc": 130.0,
		"push": 0.5,
		"lunge": 1.0,
		"lungeT": [0.02, 0.26],
		"stop": 0.05,
		"clip": "dlCross",
		"hits": [
			{"t": 0.14, "dmg": 8.0, "post": 7.0},
			{"t": 0.26, "dmg": 10.0, "post": 9.0}
		],
		"next": "L4",
		"nextH": "H2"
	},
	"L4": {
		"dur": 0.8,
		"hit": 0.24,
		"cancel": 0.56,
		"dmg": 9.0,
		"post": 9.0,
		"range": 2.4,
		"arc": 360.0,
		"push": 1.6,
		"lunge": 1.2,
		"lungeT": [0.05, 0.4],
		"stop": 0.1,
		"clip": "dlSpin",
		"heavy": true,
		"hits": [
			{"t": 0.24, "dmg": 9.0, "post": 9.0},
			{"t": 0.4, "dmg": 16.0, "post": 18.0}
		],
		"next": null
	},
	"H": {"dur": 0.8, "hit": 0.36, "cancel": 0.58, "dmg": 26.0, "post": 30.0, "range": 2.5, "arc": 120.0, "push": 2.2, "lunge": 1.2, "lungeT": [0.15, 0.36], "stop": 0.1, "clip": "dlTwin", "heavy": true, "guardBreak": true, "next": "L3"},
	"H2": {"dur": 0.72, "hit": 0.3, "cancel": 0.5, "dmg": 24.0, "post": 28.0, "range": 2.5, "arc": 120.0, "push": 2.2, "lunge": 1.2, "lungeT": [0.1, 0.3], "stop": 0.1, "clip": "dlTwin", "heavy": true, "guardBreak": true, "next": "L3", "nextH": null}
}
