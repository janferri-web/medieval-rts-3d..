class_name Styles
extends RefCounted
## Estilos de luta sem armas e tudo o que o mestre ensina. Vale em todos os
## mapas; uma aventura nova comeca so com a briga de rua.

const BASIC := "basico"
## square/triangle/run = primeiro golpe de cada botao; hold = segurar □.
## parry: tempo a mais para aparar; back: dano pelas costas; roll: alcance da esquiva.
const ITEMS := {
	BASIC: {"name": "Briga de rua", "about": "O que todo mundo sabe: soco, chute e guarda alta. Serve para começar.",
		"idle": "Guarda", "square": "rua_1", "triangle": "rua_chute", "run": "rua_corrida",
		"moves": [["□ □ □", "Soco, direto e gancho"], ["△", "Chute de frente"], ["□ △", "Joelhada"], ["Correndo + □", "Chute com o peso do corpo"], ["Parado + ○", "Defesa. Na hora certa, apara o golpe"]]},
	"boxe": {"name": "Boxe", "about": "Punhos rápidos e guarda fechada. O melhor para aparar e responder.",
		"idle": "Guarda_Boxe", "square": "boxe_1", "triangle": "boxe_alto", "run": "boxe_corrida", "hold": "boxe_chuva", "parry": 0.12,
		"moves": [["□ □ □ □", "Jab, direto, gancho e gancho de baixo"], ["△", "Gancho de baixo para cima"], ["Segurar □", "Chuva de socos"], ["Correndo + □", "Direto entrando"], ["Parado + ○", "Guarda fechada: mais tempo para aparar"]]},
	"capoeira": {"name": "Capoeira", "about": "Ginga sem parar. Chutes largos que pegam vários de uma vez.",
		"idle": "Ginga", "square": "cap_1", "triangle": "cap_chapa", "run": "cap_furacao", "hold": "cap_furacao",
		"moves": [["□ □ □", "Meia-lua, chapa e furacão"], ["△", "Chapa giratória, que derruba"], ["□ △", "Rasteira"], ["Segurar □", "Furacão: três chutes no ar"], ["Correndo + □", "Furacão avançando"]]},
	"ninja": {"name": "Ninja", "about": "Mãos de faca e voadora. Esquiva longa e golpe forte pelas costas.",
		"idle": "Guarda_Ninja", "square": "nin_1", "triangle": "nin_voadora", "run": "nin_voadora", "hold": "nin_rasteira", "back": 1.7, "roll": 1.35,
		"moves": [["□ □ □ □", "Mão de faca, palma, joelhada e chute"], ["△", "Voadora"], ["Segurar □", "Rasteira baixa"], ["○", "Esquiva mais longa, some na fumaça"], ["Pelas costas", "Todo golpe dói muito mais"]]},
}
const ORDER := [BASIC, "boxe", "capoeira", "ninja"]
## Tecnicas que nao sao estilo: destravam botoes.
const SKILLS := ["espada", "arco", "machado", "energia", "vento"]
## Com o machado ou a maca na mao (depois da licao).
const AXE := {"idle": "M_Parado", "square": "mac_1", "triangle": "mac_baixo", "run": "mac_salto", "hold": "mac_combo"}
const AXE_MOVES := [["□ □ □", "Corte de lado, de baixo para cima e de cima para baixo"], ["△", "Giro baixo, que derruba em volta"], ["△ △", "Giro alto"], ["□ △", "Chute que abre a defesa"], ["Segurar □", "Dois giros avançando"], ["Correndo + □", "Salto com o machado, que treme o chão"]]
const SWORD_MOVES := [["□ □ □", "Três cortes"], ["△", "Corte pesado. △ △ △: combo pesado"], ["□ □ △", "Finalizador com o ombro"], ["Correndo + □", "Investida"], ["Parado + ○", "Defesa. Na hora certa, apara o golpe"]]
const BOW_MOVES := [["Segurar □", "Puxa a corda; solte para atirar"], ["Direcional", "Anda para os lados sem parar de mirar"], ["Andando + ○", "Mergulho com o arco na mão"], ["△", "Chute para afastar quem chegou perto"], ["Câmera", "Sem alvo, a flecha vai para onde você olha"]]

const JAB := [[0.17, 0.28]]
const CROSS := [[0.21, 0.33]]
const HOOK := [[0.24, 0.36]]
## limb = o que bate; hits = trechos (s da animacao); aim = lado para onde o golpe
## sai (rad); near = distancia ideal; low = rasteiro.
const MOVES := {
	"rua_1": {"anim": "Punch_Jab", "end": 0.5, "speed": 1.05, "next": "rua_2", "tri": "rua_joelho", "lunge": 0.7, "power": 0.5, "limb": ["LeftHand"], "hits": JAB, "aim": 0.2},
	"rua_2": {"anim": "Punch_Cross", "end": 0.62, "speed": 1.05, "next": "rua_3", "tri": "rua_joelho", "lunge": 0.6, "power": 0.55, "limb": ["RightHand"], "hits": CROSS, "aim": -0.3},
	"rua_3": {"anim": "Melee_Hook", "speed": 0.85, "next": "", "tri": "rua_chute", "lunge": 0.6, "power": 0.85, "limb": ["RightHand"], "hits": HOOK},
	"rua_chute": {"anim": "Chute_Frente", "speed": 0.95, "next": "", "lunge": 0.8, "power": 1.1, "limb": ["RightFoot"], "hits": [[0.18, 0.36]], "near": 1.05, "reach": 3.0},
	"rua_joelho": {"anim": "Joelhada", "speed": 1.0, "next": "", "lunge": 0.9, "power": 1.2, "limb": ["RightLowerLeg"], "hits": [[0.15, 0.34]], "near": 0.7, "label": "Joelhada"},
	"rua_corrida": {"anim": "Chute_Frente", "speed": 0.95, "next": "", "lunge": 2.4, "lunge_t": 0.26, "reach": 4.0, "power": 1.3, "limb": ["RightFoot"], "hits": [[0.18, 0.36]], "near": 1.05},
	"boxe_1": {"anim": "Punch_Jab", "end": 0.4, "speed": 1.4, "next": "boxe_2", "tri": "boxe_alto", "lunge": 0.7, "power": 0.5, "limb": ["LeftHand"], "hits": JAB, "aim": 0.2},
	"boxe_2": {"anim": "Punch_Cross", "end": 0.5, "speed": 1.35, "next": "boxe_3", "tri": "boxe_alto", "lunge": 0.6, "power": 0.65, "limb": ["RightHand"], "hits": CROSS, "aim": -0.3},
	"boxe_3": {"anim": "Gancho_E", "speed": 1.15, "next": "boxe_4", "tri": "boxe_alto", "lunge": 0.5, "power": 0.85, "limb": ["LeftHand"], "hits": HOOK},
	"boxe_4": {"anim": "Gancho_Alto", "speed": 1.15, "next": "", "lunge": 0.7, "power": 1.6, "limb": ["RightHand"], "hits": [[0.17, 0.34]], "near": 0.75, "label": "Nocaute"},
	"boxe_alto": {"anim": "Gancho_Alto", "speed": 0.95, "next": "", "lunge": 0.8, "power": 1.7, "limb": ["RightHand"], "hits": [[0.17, 0.34]], "near": 0.75, "label": "Gancho alto"},
	"boxe_chuva": {"anim": "Socos", "start": 0.6, "end": 3.85, "speed": 1.7, "next": "", "lunge": 0.8, "power": 0.45, "limb": ["LeftHand", "RightHand", "LeftHand", "RightHand", "LeftHand", "RightHand"],
		"hits": [[0.78, 0.9], [1.14, 1.3], [1.88, 2.0], [2.25, 2.42], [2.86, 3.02], [3.54, 3.7]], "follow": 1.6, "cancel": 0.35, "label": "Chuva de socos"},
	"boxe_corrida": {"anim": "Punch_Cross", "end": 0.6, "speed": 1.1, "next": "boxe_3", "tri": "boxe_alto", "lunge": 2.4, "lunge_t": 0.24, "reach": 4.0, "power": 1.1, "limb": ["RightHand"], "hits": CROSS, "aim": -0.3},
	"cap_1": {"anim": "Meia_Lua", "speed": 1.1, "next": "cap_2", "tri": "cap_rasteira", "lunge": 0.7, "power": 0.85, "limb": ["RightFoot"], "hits": [[0.2, 0.44]], "near": 1.05, "reach": 3.0},
	"cap_2": {"anim": "Chapa_D", "start": 1.6, "end": 2.65, "speed": 1.35, "next": "cap_3", "tri": "cap_rasteira", "lunge": 0.5, "power": 1.2, "limb": ["RightFoot"], "hits": [[2.12, 2.4]], "aim": 0.68, "near": 1.05, "reach": 3.0},
	"cap_3": {"anim": "Furacao", "end": 1.44, "speed": 1.15, "next": "", "lunge": 1.0, "power": 0.75, "limb": ["LeftFoot", "LeftFoot", "LeftFoot"], "hits": [[0.36, 0.52], [0.81, 0.97], [1.27, 1.43]], "follow": 1.0, "near": 0.95, "round": true, "label": "Furacão"},
	"cap_chapa": {"anim": "Chapa", "start": 1.1, "end": 2.7, "speed": 1.35, "next": "", "lunge": 0.8, "power": 2.3, "limb": ["LeftFoot"], "hits": [[2.12, 2.4]], "aim": -0.68, "near": 1.05, "reach": 3.2, "label": "Chapa"},
	"cap_rasteira": {"anim": "Slide_Start", "start": 0.11, "end": 0.55, "speed": 0.95, "next": "cap_1", "lunge": 1.0, "power": 1.8, "limb": ["RightFoot"], "hits": [[0.16, 0.45]], "low": true, "near": 0.95, "label": "Rasteira"},
	"cap_furacao": {"anim": "Furacao_D", "end": 1.44, "speed": 1.15, "next": "", "lunge": 1.6, "reach": 4.2, "power": 0.85, "limb": ["RightFoot", "RightFoot", "RightFoot"], "hits": [[0.36, 0.52], [0.81, 0.97], [1.27, 1.43]], "follow": 1.8, "near": 0.95, "round": true, "label": "Furacão"},
	"nin_1": {"anim": "Mao_Faca", "speed": 1.35, "next": "nin_2", "tri": "nin_voadora", "lunge": 0.8, "power": 0.55, "limb": ["RightHand"], "hits": [[0.12, 0.28]]},
	"nin_2": {"anim": "Palma", "speed": 1.35, "next": "nin_3", "tri": "nin_voadora", "lunge": 0.6, "power": 0.6, "limb": ["LeftHand"], "hits": [[0.1, 0.24]]},
	"nin_3": {"anim": "Joelhada", "speed": 1.3, "next": "nin_4", "tri": "nin_voadora", "lunge": 0.7, "power": 0.9, "limb": ["RightLowerLeg"], "hits": [[0.15, 0.34]], "near": 0.7},
	"nin_4": {"anim": "Chute_Frente", "speed": 1.2, "next": "", "lunge": 0.7, "power": 1.3, "limb": ["RightFoot"], "hits": [[0.18, 0.36]], "near": 1.05, "label": "Chute seco"},
	"nin_voadora": {"anim": "Voadora", "speed": 1.0, "next": "nin_1", "lunge": 3.0, "lunge_t": 0.42, "leap": 3.4, "reach": 4.8, "power": 1.6, "limb": ["RightFoot"], "hits": [[0.08, 0.48]], "near": 0.95, "label": "Voadora"},
	"ar_voadora": {"anim": "Voadora", "speed": 0.9, "next": "", "lunge": 2.0, "lunge_t": 0.4, "air": true, "reach": 4.0, "power": 1.2, "limb": ["RightFoot"], "hits": [[0.08, 0.5]], "near": 0.95, "label": "Voadora"},
	# machado e maca: quem acerta e a arma, nos trechos em que ela passa rapido
	"mac_1": {"anim": "M_Lado", "start": 0.6, "end": 1.42, "speed": 1.3, "next": "mac_2", "tri": "mac_chute", "lunge": 0.6, "power": 1.0, "blade": true, "hits": [[0.86, 1.04]]},
	"mac_2": {"anim": "M_Reves", "start": 0.66, "end": 1.5, "speed": 1.35, "next": "mac_3", "tri": "mac_chute", "lunge": 0.4, "power": 1.15, "blade": true, "hits": [[0.93, 1.09]]},
	"mac_3": {"anim": "M_Cima", "start": 0.46, "end": 1.5, "speed": 1.2, "next": "", "tri": "mac_alto", "lunge": 0.6, "power": 1.9, "blade": true, "hits": [[0.79, 0.93]], "cancel": 0.6, "label": "Racha-crânio"},
	"mac_baixo": {"anim": "M_Giro_Baixo", "start": 0.5, "end": 1.65, "speed": 1.25, "next": "", "tri": "mac_alto", "lunge": 0.5, "power": 2.2, "blade": true, "hits": [[0.9, 1.08]], "cancel": 0.65, "label": "Giro baixo"},
	"mac_alto": {"anim": "M_Giro_Alto", "start": 0.6, "end": 1.75, "speed": 1.25, "next": "", "lunge": 0.4, "power": 2.5, "blade": true, "hits": [[0.99, 1.18]], "cancel": 0.65, "label": "Giro alto"},
	"mac_combo": {"anim": "M_Combo_A", "start": 1.6, "end": 3.5, "speed": 1.35, "next": "", "lunge": 0.3, "reach": 4.0, "power": 1.4, "blade": true, "hits": [[1.88, 2.18], [2.84, 3.08]], "cancel": 0.8, "label": "Redemoinho de ferro"},
	"mac_chute": {"anim": "M_Chute", "start": 0.3, "end": 1.0, "speed": 1.25, "next": "mac_1", "tri": "mac_baixo", "lunge": 0.7, "power": 1.2, "limb": ["RightFoot"], "hits": [[0.5, 0.64]], "near": 1.0, "crush": 2.0, "label": "Abre-guarda"},
	"mac_salto": {"anim": "M_Salto", "start": 0.75, "end": 2.5, "speed": 1.3, "next": "", "lunge": 0.4, "reach": 5.2, "power": 2.6, "blade": true, "slam": 1.7, "hits": [[1.68, 1.82]], "cancel": 0.72, "label": "Salto do machado"},
	"nin_rasteira": {"anim": "Slide_Start", "start": 0.11, "end": 0.55, "speed": 1.1, "next": "nin_1", "lunge": 1.4, "power": 1.5, "limb": ["RightFoot"], "hits": [[0.16, 0.45]], "low": true, "near": 0.95, "label": "Rasteira"},
}

static var learned: Array[String] = []
static var style := BASIC
static var banned: Array[String] = []  # proibido nesta luta do torneio
static var lent: Array[String] = []  # emprestado so para ela
static var trying := ""  # licao em curso: da para usar o que ainda nao se sabe


## Tudo liberado.
static func reset() -> void:
	learned = []
	learned.append_array(ORDER)
	learned.append_array(SKILLS)
	style = BASIC
	trying = ""


static func start() -> void:
	learned = [BASIC]
	style = BASIC
	trying = ""


static func _static_init() -> void:
	reset()


static func knows(id: String) -> bool:
	return (id in learned or id == trying or id in lent) and not id in banned


static func learn(id: String) -> void:
	if not id in learned:
		learned.append(id)


static func now() -> Dictionary:
	return ITEMS[trying if ITEMS.has(trying) else style]


static func pack() -> Dictionary:
	return {"learned": learned, "style": style}


## Jogo salvo antes de existir o mestre: tudo liberado.
static func unpack(d: Dictionary) -> void:
	reset()
	if not d.get("learned") is Array:
		return
	learned = [BASIC]
	for id: Variant in d["learned"]:
		if id is String and (ITEMS.has(id) or id in SKILLS):
			learn(id)
	style = d["style"] if d.get("style") is String and d["style"] in learned and ITEMS.has(d["style"]) else BASIC
