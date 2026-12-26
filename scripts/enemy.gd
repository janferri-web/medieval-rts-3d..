class_name Enemy
extends CharacterBody3D
## Guerreiro zumbi com espada. Surge do chao, persegue, ataca com aviso
## (brilho vermelho), defende, perde a guarda, sofre dano, cai e morre.
## Enquanto os modelos do Meshy nao chegam, usa o corpo do samurai com outra cor.

signal died(enemy: Enemy)
signal damaged(enemy: Enemy, amount: float)
signal slammed(pos: Vector3)
signal enraged(enemy: Enemy)
signal healed(enemy: Enemy, amount: float)
signal scared(enemy: Enemy)  # a Pranteadora virou de repente
signal yielded(enemy: Enemy)  # rendeu-se (luta combinada, ou o capitao de joelhos)
signal woke(enemy: Enemy)  # percebeu o jogador (so no mapa)
signal leapt(enemy: Enemy)  # caiu de um salto

enum State { SPAWN, IDLE, CHASE, ATTACK, RECOVER, BLOCK, HIT, STAGGER, DOWN, GETUP, DODGE, DEAD, BLINK, DRINK, CYCLONE, SCARE, LEAP, YIELD }

const GRAVITY := 16.0
const DAMAGE_PER_POWER := 20.0  # dano que cada ponto de forca do golpe do jogador tira

## Os 5 estilos. Cada um tem o proprio modelo (Meshy) e animacoes convertidas
## para o esqueleto dele (tools/anim_baker/bake_enemies.sh).
## scale = altura do modelo / 1,8 m (usado no corpo para colisao e golpes).
const STYLES := {
	"ashigaru": {"name": "Ashigaru", "hp": 60.0, "speed": 1.5, "block": 0.15, "dodge": 0.0,
		"attacks": ["slash"], "cooldown": 1.7, "scale": 0.96, "weapon": 1.0,
		"gait": "Walk", "gait_speed": 1.1, "armor": 0.0},
	"ronin": {"name": "Ronin Amaldiçoado", "hp": 90.0, "speed": 1.9, "block": 0.35, "dodge": 0.0,
		"attacks": ["slash", "slash2"], "cooldown": 1.4, "scale": 1.0, "weapon": 1.0,
		"gait": "Walk", "gait_speed": 1.2, "armor": 0.0},
	"carnical": {"name": "Samurai Blindado", "hp": 150.0, "speed": 1.25, "block": 0.55, "dodge": 0.0,
		"attacks": ["heavy"], "cooldown": 2.0, "scale": 1.08, "weapon": 1.15,
		"gait": "Walk", "gait_speed": 0.85, "armor": 1.6},
	"shinobi": {"name": "Shinobi", "hp": 55.0, "speed": 2.8, "block": 0.0, "dodge": 0.4,
		"attacks": ["dash", "slash"], "cooldown": 1.5, "scale": 0.98, "weapon": 0.85,
		"gait": "Jog_Fwd", "gait_speed": 1.0, "armor": 0.0},
	"general": {"name": "General Oni", "hp": 320.0, "speed": 1.5, "block": 0.45, "dodge": 0.0,
		"attacks": ["heavy", "combo", "slash"], "cooldown": 1.6, "scale": 1.18, "weapon": 1.35,
		"gait": "Walk", "gait_speed": 0.8, "armor": 2.2, "boss": true},
	# Chefe pesado: poucos golpes, lentos e violentos. Nao defende nem desvia;
	# golpe normal nao interrompe o ataque dele (so os muito fortes derrubam).
	"monge": {"name": "Monge Guerreiro", "hp": 650.0, "speed": 1.15, "block": 0.0, "dodge": 0.0,
		"attacks": ["smash", "sweep", "crush"], "cooldown": 2.3, "scale": 1.25, "weapon": 1.0,
		"gait": "Walk", "gait_speed": 0.7, "armor": 2.6, "down_power": 3.5, "boss": true, "heavy": true,
		"radius": 0.45, "weapon_path": "res://assets/weapons/kanabo.glb", "grip": 0.03, "tip": -1.0, "base": -0.33},
	# Chefe rapido: combos velozes, desvia, e some para reaparecer atras do jogador.
	"dama": {"name": "Dama da Lâmina Fantasma", "hp": 380.0, "speed": 3.0, "block": 0.3, "dodge": 0.3,
		"attacks": ["flurry", "quick", "ghost_dash"], "cooldown": 0.9, "scale": 1.03, "weapon": 1.0,
		"gait": "Jog_Fwd", "gait_speed": 1.1, "armor": 0.0, "boss": true, "ghost": true, "enrage": true,
		"weapon_path": "res://assets/weapons/katana_espectral.glb", "weapon_rot": "edge_z", "grip": -0.02, "tip": -0.72, "base": 0.05},
	# Chefe imprevisivel: cambaleia, finge o golpe (pausa antes do corte), desvia
	# muito e bebe saque para recuperar vida (o golpe do jogador interrompe).
	"bebado": {"name": "Espadachim Bêbado", "hp": 420.0, "speed": 1.7, "block": 0.0, "dodge": 0.5,
		"attacks": ["feint", "stumble", "drunk_combo", "bash"], "cooldown": 1.1, "scale": 0.99, "weapon": 1.0,
		"gait": "Walk", "gait_speed": 0.85, "armor": 0.0, "boss": true, "drunk": true, "enrage": true,
		"weapon_path": "res://assets/weapons/katana_gasta.glb", "weapon_rot": "none", "grip": -0.02, "tip": -0.6, "base": 0.1},
	# Chora ajoelhada, de cara para a parede. Quem chega muito perto leva o susto,
	# e ela persegue ate morrer: mais rapida que todos (so disparando se escapa).
	"pranteadora": {"name": "Pranteadora", "hp": 170.0, "speed": 2.6, "block": 0.0, "dodge": 0.0,
		"attacks": ["claws", "rake"], "cooldown": 0.8, "scale": 1.04, "weapon": 1.0,
		"gait": "Zombie_Walk_Fwd", "gait_speed": 1.5, "armor": 1.2, "flesh": true, "weeper": true,
		"run": 5.6, "run_anim": "Corrida", "run_anim_speed": 0.95, "weapon_path": ""},
	# Chefe de maos vazias (capoeira): ginga em volta do jogador, escolhe o golpe
	# conforme a luta (_fighter_pick), esquiva por baixo da espada e contra-ataca.
	"conselheiro": {"name": "Conselheiro", "hp": 520.0, "speed": 2.3, "block": 0.25, "dodge": 0.3,
		"attacks": ["jab", "dois_socos", "sequencia", "gancho", "chapa", "furacao", "rasteira"],
		"cooldown": 0.9, "scale": 1.0, "weapon": 1.0, "gait": "Walk", "gait_speed": 1.4, "armor": 0.0,
		"boss": true, "enrage": true, "fighter": true, "weapon_path": "", "near": 1.9,
		"idle": "Ginga", "rest": "Idle_FoldArms", "block_anim": "Socos"},
	# Chefe com corpo de aranha: tudo dela fica em spider.gd (golpes em Spider.MOVES).
	"aranha": {"name": "Aranha Ametista", "hp": 1700.0, "speed": 2.2, "block": 0.0, "dodge": 0.0,
		"attacks": ["patada", "mordida", "bote", "teia", "veneno", "cristais", "filhotes"], "cooldown": 1.5, "scale": 1.0, "weapon": 1.0,
		"armor": 1.0, "boss": true, "spider": true, "size": 0.5},
	"filhote": {"name": "Filhote", "hp": 15.0, "speed": 3.0, "block": 0.0, "dodge": 0.0,
		"attacks": ["pulinho"], "cooldown": 2.4, "scale": 0.3, "weapon": 1.0, "armor": 0.0, "flesh": true, "spider": true, "size": 0.085,
		"small": true, "hidden": true},
	# Homens vivos do Arco 01: corpos de outros estilos ("body") com roupa nova
	# ("skin") e mais animacoes do samurai (LIVING).
	"assassino": {"name": "Assassino", "hp": 48.0, "speed": 2.6, "block": 0.12, "dodge": 0.22,
		"attacks": ["dash", "slash"], "cooldown": 1.6, "scale": 0.98, "weapon": 0.85,
		"gait": "Jog_Fwd", "gait_speed": 1.0, "armor": 0.0, "run": 4.8, "run_anim": "Sprint", "body": "shinobi", "skin": "assassino", "dry": true},
	"duas_laminas": {"name": "Assassino de duas lâminas", "hp": 62.0, "speed": 2.7, "block": 0.0, "dodge": 0.25,
		"attacks": ["duas", "dash"], "cooldown": 1.5, "scale": 0.98, "weapon": 0.72,
		"gait": "Jog_Fwd", "gait_speed": 1.0, "armor": 0.0, "run": 4.8, "run_anim": "Sprint", "body": "shinobi", "skin": "assassino", "twin": true, "dry": true},
	"fugitivo": {"name": "Fugitivo", "hp": 78.0, "speed": 2.8, "block": 0.0, "dodge": 0.35,
		"attacks": ["dash", "slash"], "cooldown": 1.4, "scale": 0.98, "weapon": 0.8,
		"gait": "Jog_Fwd", "gait_speed": 1.0, "armor": 0.0, "run": 5.0, "run_anim": "Sprint", "body": "shinobi", "skin": "assassino", "scarf": true, "fugitive": true, "dry": true},
	# Fecha a guarda quando apanha seguido e responde depois de uma pausa que se
	# le bem. Nunca morre: com 15% da vida larga a espada e se ajoelha.
	"capitao": {"name": "Capitão dos Assassinos", "hp": 320.0, "speed": 2.2, "block": 0.2, "dodge": 0.08,
		"attacks": ["dupla", "avanco", "dupla", "talho"], "cooldown": 1.25, "scale": 1.0, "weapon": 1.08,
		"gait": "Walk", "gait_speed": 1.4, "armor": 0.0, "boss": true, "enrage": true, "down_power": 2.8, "run": 4.4, "run_anim": "Sprint",
		"body": "ronin", "skin": "capitao", "riposte": "revide", "spare": 0.15, "dry": true, "blade": "katana_serpente"},
	# Lutas combinadas na arena (Training): o mestre de maos vazias, o mestre com a
	# espada de madeira e o desafiante. O desafiante se rende em vez de morrer; o
	# mestre nunca perde (teach): quanto mais apanha, melhor ele luta.
	"mestre": {"name": "Mestre Genzo", "body": "conselheiro", "dress": "mestre", "run": 4.8, "hp": 400.0, "speed": 2.5, "block": 0.32, "dodge": 0.28, "down_power": 2.8,
		"attacks": ["jab", "dois_socos", "sequencia", "gancho", "chapa", "rasteira"],
		"cooldown": 1.0, "scale": 1.0, "weapon": 1.0, "gait": "Walk", "gait_speed": 1.4, "armor": 0.0,
		"fighter": true, "weapon_path": "", "near": 1.9, "hidden": true,
		"idle": "Ginga", "rest": "Idle_FoldArms", "block_anim": "Socos"},
	"mestre_espada": {"name": "Mestre Genzo", "body": "conselheiro", "dress": "mestre", "moves": "general", "arm": "bokken", "run": 4.8, "hp": 420.0, "speed": 2.4, "block": 0.42, "dodge": 0.18, "down_power": 2.8, "riposte": "revide",
		"attacks": ["slash", "slash2", "dupla", "avanco", "heavy"], "cooldown": 1.1, "scale": 1.0, "weapon": 1.0,
		"gait": "Walk", "gait_speed": 1.3, "armor": 0.0, "weapon_path": "", "hidden": true},
	"desafiante": {"name": "Desafiante", "body": "general", "arm": "crepusculo", "hp": 260.0, "speed": 2.1, "block": 0.4, "dodge": 0.1,
		"attacks": ["slash", "slash2", "heavy", "combo", "dash"], "cooldown": 1.2, "scale": 1.06, "weapon": 1.0,
		"gait": "Walk", "gait_speed": 1.2, "armor": 1.2, "weapon_path": "", "hidden": true},
}
const SKINS := "res://assets/missoes/"
## Animacoes do samurai que os homens vivos tambem usam (mesmos ossos).
const LIVING := ["Sprint", "NinjaJump_Start", "NinjaJump_Idle", "NinjaJump_Land", "OverhandThrow", "Fixing_Kneeling", "Crouch_Idle", "Idle_Talking", "Idle_FoldArms", "Idle", "Sword_Regular_Combo"]
## Pranteadora: distancia que a desperta e tempos do susto (s).
const SCARE_AT := 1.8
const SCARE_TURN := [0.13, 0.36]  # giro de 180 graus
const SCARE_TIME := 1.25

## Ataques: animacao (trecho), velocidade, alcance, dano, derruba?
const ATTACKS := {
	"slash": {"anim": "Sword_Regular_A", "speed": 0.8, "reach": 2.0, "damage": 12.0, "knock": false, "lunge": 0.6, "next": ""},
	"slash2": {"anim": "Sword_Regular_A", "speed": 0.8, "reach": 2.0, "damage": 12.0, "knock": false, "lunge": 0.6, "next": "slash_b"},
	"slash_b": {"anim": "Sword_Regular_B", "speed": 0.9, "reach": 2.0, "damage": 12.0, "knock": false, "lunge": 0.5, "next": ""},
	"heavy": {"anim": "Sword_Attack", "speed": 0.85, "reach": 2.3, "damage": 24.0, "knock": true, "lunge": 0.9, "next": ""},
	"dash": {"anim": "Sword_Dash", "speed": 1.0, "reach": 2.0, "damage": 16.0, "knock": false, "lunge": 3.0, "lunge_t": 0.3, "end": 1.2, "range": 4.5, "next": ""},
	"combo": {"anim": "Sword_Heavy_Combo", "start": 1.45, "end": 3.9, "speed": 0.95, "reach": 2.4, "damage": 20.0, "knock": true, "lunge": 1.0, "next": ""},
	# do chefe (shock = raio da onda de choque quando a arma bate no chao: so pulando ou rolando)
	"smash": {"anim": "Sword_Heavy_Combo", "start": 2.0, "end": 3.0, "speed": 0.5, "reach": 2.2, "damage": 35.0, "knock": true, "lunge": 0.5, "shock": 3.2, "shock_damage": 18.0, "next": ""},
	"flurry": {"anim": "Sword_Regular_Combo", "speed": 1.15, "reach": 2.0, "damage": 9.0, "knock": false, "lunge": 0.6, "multi": true, "next": ""},
	"quick": {"anim": "Sword_Regular_C", "speed": 1.2, "reach": 2.0, "damage": 12.0, "knock": false, "lunge": 0.7, "next": "quick_b"},
	"quick_b": {"anim": "Sword_Regular_A", "speed": 1.25, "reach": 2.0, "damage": 12.0, "knock": false, "lunge": 0.6, "next": ""},
	"ghost_dash": {"anim": "Sword_Dash", "speed": 1.3, "reach": 2.0, "damage": 18.0, "knock": true, "lunge": 3.6, "lunge_t": 0.3, "end": 1.2, "range": 6.0, "next": ""},
	# pausa: congela antes do corte (finta) e depois corta mais rapido (resume)
	"feint": {"anim": "Sword_Attack", "speed": 0.9, "reach": 2.2, "damage": 22.0, "knock": false, "lunge": 0.8, "pause": 0.45, "resume": 1.7, "next": ""},
	"stumble": {"anim": "Sword_Dash", "speed": 0.9, "reach": 2.0, "damage": 16.0, "knock": false, "lunge": 2.8, "lunge_t": 0.3, "end": 1.2, "range": 4.5, "next": ""},
	"drunk_combo": {"anim": "Sword_Regular_B", "speed": 0.7, "reach": 2.0, "damage": 13.0, "knock": false, "lunge": 0.5, "next": "drunk_c"},
	"drunk_c": {"anim": "Sword_Regular_C", "speed": 1.4, "reach": 2.0, "damage": 15.0, "knock": false, "lunge": 0.8, "next": ""},
	# empurrao de ombro (golpe de corpo: janela fixa)
	"bash": {"anim": "Shield_OneShot", "speed": 1.0, "reach": 1.5, "damage": 10.0, "knock": true, "lunge": 0.9, "lunge_t": 0.2, "hit": [0.12, 0.4], "next": ""},
	# dos assassinos e do capitao
	"duas": {"anim": "Sword_Regular_Combo", "speed": 1.0, "reach": 1.8, "damage": 8.0, "knock": false, "lunge": 0.6, "multi": true, "next": ""},
	"dupla": {"anim": "Sword_Regular_A", "speed": 0.9, "reach": 2.1, "damage": 12.0, "knock": false, "lunge": 0.7, "next": "dupla_b"},
	"dupla_b": {"anim": "Sword_Regular_B", "speed": 0.95, "reach": 2.1, "damage": 13.0, "knock": false, "lunge": 0.6, "next": ""},
	"avanco": {"anim": "Sword_Dash", "speed": 0.95, "reach": 2.1, "damage": 16.0, "knock": false, "lunge": 3.2, "lunge_t": 0.32, "end": 1.2, "range": 4.8, "next": ""},
	"talho": {"anim": "Sword_Attack", "speed": 0.8, "reach": 2.3, "damage": 22.0, "knock": true, "lunge": 0.9, "next": ""},
	"revide": {"anim": "Sword_Attack", "speed": 0.95, "reach": 2.4, "damage": 20.0, "knock": false, "lunge": 1.2, "pause": 0.42, "resume": 1.6, "armor": 1.9, "next": ""},
	# com as unhas (hits = uma janela por mao)
	"claws": {"anim": "Garra", "speed": 1.0, "reach": 1.75, "damage": 12.0, "knock": false, "lunge": 0.7, "lunge_t": 0.16, "multi": true, "hits": [[0.23, 0.36], [0.53, 0.66]], "next": ""},
	"rake": {"anim": "Garra", "start": 0.36, "speed": 0.9, "reach": 1.8, "damage": 17.0, "knock": false, "lunge": 1.7, "lunge_t": 0.2, "hit": [0.53, 0.66], "range": 3.0, "next": ""},
	"sweep": {"anim": "Sword_Attack", "speed": 0.55, "reach": 2.4, "damage": 30.0, "knock": true, "lunge": 0.5, "next": ""},
	"crush": {"anim": "Sword_Heavy_Combo", "start": 1.45, "end": 3.9, "speed": 0.6, "reach": 2.2, "damage": 28.0, "knock": true, "lunge": 0.7, "shock": 2.6, "shock_damage": 15.0, "next": ""},
	# do Conselheiro (maos e pes). limb = o que bate (deixa rastro); aim = para que
	# lado do corpo o golpe sai (rad); min = distancia minima; branch = continuacoes
	# possiveis; always = a parte seguinte vem sempre; quiet = sem novo aviso;
	# low = rasteiro (pulando nao acerta); unblock = passa pela defesa;
	# armor = golpe leve nao interrompe; steer/follow = segue o jogador no golpe
	"jab": {"anim": "Punch_Jab", "end": 0.45, "speed": 0.8, "reach": 1.5, "range": 2.2, "damage": 7.0, "knock": false, "lunge": 0.9, "lunge_t": 0.12,
		"hit": [0.17, 0.28], "aim": 0.2, "limb": ["LeftHand"], "next": "", "branch": ["direto", "direto", "chapa_curta"]},
	"direto": {"anim": "Punch_Cross", "end": 0.55, "speed": 1.0, "reach": 1.5, "damage": 9.0, "knock": false, "lunge": 0.6, "lunge_t": 0.14,
		"hit": [0.21, 0.33], "aim": -0.3, "limb": ["RightHand"], "next": "", "quiet": true, "branch": ["gancho", ""]},
	"gancho": {"anim": "Melee_Hook", "speed": 0.7, "reach": 1.7, "range": 2.2, "damage": 15.0, "knock": false, "lunge": 0.7, "lunge_t": 0.15,
		"hit": [0.24, 0.36], "limb": ["RightHand"], "next": ""},
	"dois_socos": {"anim": "Socos", "start": 0.55, "end": 1.45, "speed": 1.1, "reach": 1.5, "range": 2.3, "damage": 8.0, "knock": false, "lunge": 0.6, "lunge_t": 0.15,
		"multi": true, "hits": [[0.78, 0.9], [1.14, 1.3]], "limb": ["LeftHand", "RightHand"], "follow": 2.0, "steer": 4.0, "next": "", "branch": ["chapa_curta", "gancho", "rasteira", ""]},
	"sequencia": {"anim": "Socos", "start": 0.55, "end": 3.85, "speed": 1.3, "reach": 1.5, "range": 2.2, "damage": 6.0, "knock": false, "lunge": 0.6, "lunge_t": 0.15,
		"multi": true, "hits": [[0.78, 0.9], [1.14, 1.3], [1.88, 2.0], [2.25, 2.42], [2.86, 3.02], [3.54, 3.7]],
		"limb": ["LeftHand", "RightHand", "LeftHand", "RightHand", "LeftHand", "RightHand"], "follow": 2.0, "steer": 4.0, "next": ""},
	"chapa": {"anim": "Chapa", "start": 0.45, "end": 2.75, "speed": 1.25, "reach": 1.7, "range": 3.4, "min": 1.4, "damage": 26.0, "knock": true, "lunge": 1.3, "lunge_t": 0.4,
		"hit": [2.16, 2.38], "aim": -0.68, "limb": ["LeftFoot"], "armor": 1.7, "next": ""},
	"chapa_curta": {"anim": "Chapa", "start": 1.6, "end": 2.75, "speed": 1.1, "reach": 1.7, "damage": 18.0, "knock": true, "lunge": 0.2,
		"hit": [2.16, 2.38], "aim": -0.68, "limb": ["LeftFoot"], "next": ""},
	"furacao": {"anim": "NinjaJump_Start", "end": 0.2, "speed": 0.7, "reach": 1.5, "range": 4.4, "min": 1.8, "damage": 0.0, "knock": false, "lunge": 0.0,
		"hit": [99.0, 99.0], "armor": 1.7, "next": "furacao_giro", "always": true},
	"furacao_giro": {"anim": "Furacao", "end": 1.44, "speed": 1.1, "reach": 1.55, "damage": 18.0, "knock": true, "lunge": 0.0, "steer": 1.6, "glide": 0.7,
		"multi": true, "hits": [[0.38, 0.5], [0.83, 0.95], [1.29, 1.41]], "limb": ["LeftFoot", "LeftFoot", "LeftFoot"], "armor": 1.7,
		"next": "furacao_pouso", "always": true, "quiet": true},
	"furacao_pouso": {"anim": "NinjaJump_Land", "start": 0.06, "end": 0.75, "speed": 1.0, "reach": 0.0, "damage": 0.0, "knock": false, "lunge": 0.0,
		"hit": [99.0, 99.0], "next": "", "quiet": true},
	"rasteira": {"anim": "Esquiva", "start": 0.05, "end": 0.56, "speed": 0.95, "reach": 1.5, "range": 3.2, "damage": 0.0, "knock": false, "lunge": 0.0,
		"hit": [99.0, 99.0], "next": "rasteira_giro", "always": true},
	"rasteira_giro": {"anim": "Slide_Start", "start": 0.11, "end": 0.5, "speed": 0.9, "reach": 1.5, "damage": 14.0, "knock": true, "lunge": 0.0, "glide": 4.6,
		"hit": [0.18, 0.42], "limb": ["RightFoot"], "low": true, "unblock": true, "next": "rasteira_fim", "always": true, "quiet": true},
	"rasteira_fim": {"anim": "Slide_Exit", "speed": 1.0, "reach": 0.0, "damage": 0.0, "knock": false, "lunge": 0.0,
		"hit": [99.0, 99.0], "next": "", "quiet": true},
}

## Quantos inimigos podem atacar ao mesmo tempo (os outros esperam a vez).
const MAX_ATTACKERS := 2
static var attackers := 0
static var hall := Rect2(-5.5, -5.5, 11.0, 11.0)  # chao do dojo (sem mapa), para o fantasma nao sair dele

var style := "ashigaru"
var data: Dictionary
var made := {}  # perfil proprio, em vez de um dos STYLES
var moves := ATTACKS
var samurai: Samurai
var player: Node3D  # Player
var hp := 60.0
var max_hp := 60.0
var block_chance := 0.0
var dodge_chance := 0.0
var state := State.IDLE
var state_time := 0.0
var facing := 0.0
var cooldown := 1.0
var attack_id := ""
var attack_len := 0.0
var attack_hit_done := false
var windows: Array = []
var guard := 0.0
var last_player_attack := -1
var down_time := 0.0
var hit_flip := false
var bar: MeshInstance3D
var bar_mat: ShaderMaterial
var counted_attacker := false
var push := Vector3.ZERO
var shock_done := false
var last_hit_result := ""
var enrage := false  # chefe com metade da vida: mais rapido
var speed_k := 1.0
var multi_idx := -1  # golpe de varios cortes: ultimo corte que ja pode acertar
# fantasma: some e reaparece atras do jogador
var blink_cd := 3.0
var blink_phase := 0
var combo_hits := 0
var combo_timer := 0.0
# bebado
var pause_left := 0.0
var pause_done := false
var attack_end_t := 0.0
var drink_cd := 6.0
var drinks := 0
# lutador (Conselheiro)
const NEAR := 1.05  # mais perto que isso nao avanca
const ESQUIVA := [0.08, 1.16, 1.5]  # trecho da animacao e velocidade
var idle_anim := "Sword_Idle"
var rest_anim := "Sword_Idle"  # de guarda, ou quando o jogador cai
var last_attack := ""
var evade_cd := 0.0
var held_hit := false  # segurou um golpe nesta defesa
var ducking := false  # esquivando por baixo (Esquiva) em vez de rolar
var limb_trail: SwordTrail
var sway_t := 0.0
const DRINK_HEAL := 0.15  # parte da vida maxima que um gole recupera
const DRINK_SPEED := 0.7  # bebe devagar: da tempo de interromper
# Ciclone da Garca (tecnica do jogador): preso no vento, girando no ar
var cyc: Node3D = null
var cyc_angle := 0.0
var cyc_radius := 0.0
var cyc_flying := false  # ja foi arremessado, caindo
var cyc_spin := 0.0
# Mapa: guarda o posto, percebe o jogador, desvia dos obstaculos e volta para casa
enum Mind { FIGHT, GUARD, HOME }
const LEASH := 34.0  # ate onde persegue, a partir do posto
const LOSE := 24.0  # desiste se o jogador ficar mais longe que isso
var nav: ValleyNav = null  # null = dojo (briga direto, em linha reta)
var mind := Mind.FIGHT
var group_id := ""
var sight := 13.0
var leash := LEASH
var ambush := false
var corpse := false  # posto deitado, como mais um morto; levanta quando alguem chega
var lying := false
var weeping := false  # Pranteadora ajoelhada, antes do susto
var scare_from := 0.0
var keep_fighting := false  # chefe com o portao fechado: nunca desiste
var asleep := false
var sparring := false  # luta combinada: rende-se em vez de morrer
var drill := ""  # treino: "hit" so apanha, "guard" so ataca, "fim" acabou
var yield_at := 0.08  # parte da vida em que se rende
var soft := 1.0  # quanto do dano ele poe no golpe
# Mestre: nao perde. A vida para em FLOOR e a defesa cresce com a luta (_craft).
const FLOOR := 0.3
var teacher := false
var serious := false  # parou de se conter
var sure := false  # golpes que a guarda nao segura, para fechar a luta
var home := Vector3.ZERO
var home_facing := 0.0
var patrol := []  # pontos da ronda
var patrol_i := 0
var look_t := 0.0
var steer_t := 0.0
var steer_to := Vector3.ZERO
var running := false
var calm := false  # longe e de guarda: anima 1 quadro a cada 4
var calm_t := 0.0
var calm_n := 0
# salto (telhados e emboscadas): arco entre dois pontos, sem colisao
var leap_from := Vector3.ZERO
var leap_to := Vector3.ZERO
var leap_time := 0.8
var leap_high := 1.5


func _ready() -> void:
	data = made if not made.is_empty() else STYLES[style]
	max_hp = data["hp"]
	hp = max_hp
	block_chance = data["block"]
	dodge_chance = data["dodge"]
	idle_anim = data.get("idle", idle_anim)
	rest_anim = data.get("rest", idle_anim)
	var k: float = data["scale"]
	var cs := CollisionShape3D.new()
	var cap := CapsuleShape3D.new()
	cap.radius = data.get("radius", 0.32 * k)
	cap.height = 1.75 * k
	cs.shape = cap
	cs.position.y = 0.875 * k
	add_child(cs)
	collision_layer = 4  # camada dos inimigos
	collision_mask = 1 | 4 | Horse.LAYER
	floor_snap_length = 0.3
	var body: String = data.get("body", style)
	samurai = Samurai.new()
	samurai.model_path = "res://assets/characters/enemies/%s/%s.glb" % [body, body]
	samurai.anims_path = "res://assets/animations/enemy_%s.res" % data.get("bones", body)
	if data.has("moves"):
		samurai.more_anims = "res://assets/animations/enemy_%s.res" % data["moves"]
	if data.has("lib"):
		samurai.more_anims = data["lib"]
	samurai.with_sheath = false  # inimigos andam com a espada na mao
	samurai.weapon_scale = data["weapon"]
	if data.has("weapon_path"):
		samurai.weapon_path = data["weapon_path"]
	if data.has("grip"):
		samurai.weapon_grip = data["grip"]
		samurai.tip_x = data["tip"]
		samurai.base_x = data["base"]
		if data.get("weapon_rot", "") == "edge_z":
			samurai.weapon_rot = Basis(Vector3.RIGHT, PI / 2.0)  # lamina larga em Z: deita o fio para baixo
		elif data.get("weapon_rot", "") == "none":
			samurai.weapon_rot = Basis.IDENTITY  # ja na convencao da katana
		else:
			samurai.weapon_rot = Basis(Vector3.UP, PI)
	add_child(samurai)
	if data.has("skin"):
		_dress(data)
	if data.has("dress"):
		Villager.dress(samurai, data["dress"])
	if data.has("arm"):
		samurai.set_arm(data["arm"])
		samurai.set_sword_in_hand(true)
	_build_bar()
	if data.get("fighter", false):
		limb_trail = SwordTrail.new()
		limb_trail.color_base = Color(0.45, 0.3, 0.75)
		limb_trail.color_tip = Color(0.75, 0.65, 1.0)
		add_child(limb_trail)
	# mede os cortes ja aqui (fica guardado por estilo), nao no meio da luta
	for id: String in data["attacks"]:
		while id != "":
			if not moves[id].has("hit") and not moves[id].has("hits"):
				samurai.blade_windows(moves[id]["anim"])
			id = moves[id]["next"]
	samurai.play(idle_anim, 0.0)
	if data.get("ghost", false):
		samurai.set_ghost(1.0)
	cooldown = randf_range(0.8, 1.6)


## Roupa nova, segunda lamina, lenco e as animacoes a mais dos homens vivos.
func _dress(d: Dictionary) -> void:
	var lib := samurai.anim.get_animation_library("")
	var more: AnimationLibrary = load(Samurai.ANIMS)
	for n: String in LIVING:
		if not lib.has_animation(n):
			var a: Animation = more.get_animation(n)
			a.loop_mode = Animation.LOOP_LINEAR if n in Samurai.LOOPED else Animation.LOOP_NONE
			lib.add_animation(n, a)
	var mi: MeshInstance3D = samurai.model.find_children("*", "MeshInstance3D", true, false)[0]
	var m := (mi.get_active_material(0) as StandardMaterial3D).duplicate() as StandardMaterial3D
	m.albedo_texture = load(SKINS + String(d["skin"]) + "_cor.jpg")
	m.rim_enabled = true  # um fio de luar no contorno: preto na noite, mas da para ver
	m.rim = 0.35
	m.rim_tint = 0.2
	mi.set_surface_override_material(0, m)
	if d.has("blade"):
		Armory.serpent(samurai.katana)
	if d.has("twin"):
		var slot := BoneAttachment3D.new()
		slot.bone_name = "LeftHand"
		samurai.skeleton.add_child(slot)
		var k: Node3D = load(Samurai.KATANA).instantiate()
		var b := Basis(Vector3(1, 0, 0), Vector3(0, -1, 0), Vector3(0, 0, -1)).scaled(Vector3.ONE * samurai.weapon_scale)
		k.transform = Transform3D(b, Samurai.GRIP_IN_HAND - b * Samurai.GRIP_POINT)
		slot.add_child(k)
		for x in k.find_children("*", "VisualInstance3D", true, false):
			x.layers |= 2
	if d.has("scarf"):
		_scarf()


## Lenco claro ao vento: e ele que se ve de longe, na noite.
func _scarf() -> void:
	var slot := BoneAttachment3D.new()
	slot.bone_name = "Neck"
	samurai.skeleton.add_child(slot)
	var st := SurfaceTool.new()
	st.begin(Mesh.PRIMITIVE_TRIANGLES)
	const N := 14
	for band in 2:
		for i in N:
			for q: Array in [[0, 0], [1, 0], [1, 1], [0, 0], [1, 1], [0, 1]]:
				var s: float = float(i + q[0]) / N
				st.set_uv(Vector2(s, float(q[1])))
				st.set_color(Color(float(band), 0, 0))
				st.set_normal(Vector3.UP)
				st.add_vertex(Vector3((band - 0.5) * 0.07, -0.02 + (float(q[1]) - 0.5) * lerpf(0.11, 0.07, s), -0.05 - s * (0.95 - 0.25 * band)))
	var sh := ShaderMaterial.new()
	sh.shader = Shaders.of("""
shader_type spatial;
render_mode cull_disabled, diffuse_lambert_wrap;
void vertex() {
	float s = UV.x;
	float t = TIME * 9.0 + COLOR.r * 1.7;
	VERTEX.x += sin(t - s * 6.0) * 0.13 * s;
	VERTEX.y += (sin(t * 0.8 - s * 5.0) * 0.10 + 0.12) * s;
}
void fragment() {
	ALBEDO = mix(vec3(0.72, 0.68, 0.6), vec3(0.5, 0.46, 0.4), UV.y * 0.5 + UV.x * 0.3);
	EMISSION = vec3(0.10, 0.10, 0.11);
	ROUGHNESS = 0.95;
}
""")
	var mi := MeshInstance3D.new()
	mi.mesh = st.commit()
	mi.material_override = sh
	mi.layers = 3
	mi.custom_aabb = AABB(Vector3(-0.6, -0.6, -1.4), Vector3(1.2, 1.2, 1.6))
	mi.set_script(preload("res://scripts/scarf.gd"))
	slot.add_child(mi)


func _build_bar() -> void:
	bar = MeshInstance3D.new()
	var q := QuadMesh.new()
	var boss: bool = data.get("boss", false)
	q.size = Vector2(1.1, 0.09) if boss else Vector2(0.7, 0.07)
	bar.mesh = q
	bar_mat = ShaderMaterial.new()
	var sh := Shaders.of("""
shader_type spatial;
render_mode unshaded, depth_test_disabled, cull_disabled, shadows_disabled;
uniform float fill = 1.0;
uniform vec4 col : source_color = vec4(0.85, 0.1, 0.05, 1.0);
void vertex() {
	MODELVIEW_MATRIX = VIEW_MATRIX * mat4(INV_VIEW_MATRIX[0], INV_VIEW_MATRIX[1], INV_VIEW_MATRIX[2], MODEL_MATRIX[3]);
}
void fragment() {
	float edge = step(0.04, UV.y) * step(UV.y, 0.96) * step(0.01, UV.x) * step(UV.x, 0.99);
	vec3 c = UV.x < fill ? col.rgb : vec3(0.08, 0.05, 0.05);
	ALBEDO = mix(vec3(0.0), c, edge);
	ALPHA = 0.85;
}
""")
	bar_mat.shader = sh
	bar_mat.render_priority = 10
	bar.material_override = bar_mat
	bar.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	bar.position.y = 2.15 * float(data["scale"])
	bar.visible = false
	add_child(bar)


func display_name() -> String:
	return data["name"]


func is_dead() -> bool:
	return state == State.DEAD


func forward() -> Vector3:
	return Vector3(sin(facing), 0, cos(facing))


func _set_state(s: State) -> void:
	if counted_attacker and s != State.ATTACK:
		counted_attacker = false
		attackers = maxi(attackers - 1, 0)
	state = s
	state_time = 0.0
	if limb_trail:
		limb_trail.emitting = false
	if samurai and samurai.anim:
		samurai.anim.speed_scale = 1.0  # desfaz a pausa da finta


func _exit_tree() -> void:
	if counted_attacker:
		counted_attacker = false
		attackers = maxi(attackers - 1, 0)


func _to_player() -> Vector3:
	if not is_instance_valid(player):
		return Vector3.ZERO
	var d: Vector3 = player.near_point(global_position) - global_position
	d.y = 0.0
	return d


func _face(dir: Vector3, delta: float, spd := 7.0) -> void:
	if dir.length() > 0.01:
		facing = lerp_angle(facing, atan2(dir.x, dir.z), clampf(spd * delta, 0.0, 1.0))


func _player_alive() -> bool:
	return is_instance_valid(player) and not player.is_dead()


# ------------------------------------------------------------------ cerebro

func _physics_process(delta: float) -> void:
	state_time += delta
	cooldown -= delta
	blink_cd -= delta
	drink_cd -= delta
	combo_timer -= delta
	evade_cd -= delta
	if combo_timer <= 0.0:
		combo_hits = 0
	var to := _to_player()
	var dist := to.length()
	match state:
		State.IDLE, State.CHASE:
			_think(to, dist, delta)
		State.ATTACK:
			_attack_step(to, dist, delta)
		State.RECOVER:
			_brake(delta)
			if limb_trail:
				_step_with_anim()
			_face(to, delta, 4.0)
			if state_time > 0.45:
				_set_state(State.IDLE)
				samurai.play(idle_anim, 0.25)
		State.BLOCK:
			_brake(delta)
			_face(to, delta, 10.0)
			# segura a pose de defesa no meio da animacao
			if samurai.anim.current_animation_position > 0.45:
				samurai.anim.seek(0.42, true)
			if limb_trail and held_hit and state_time > 0.7 and dist < 2.4 and _player_alive():
				_start_attack("dois_socos")  # segurou o golpe: responde na hora
				return
			if data.has("riposte") and held_hit and state_time > 0.55 and dist < 3.0 and _player_alive():
				_start_attack(data["riposte"])  # a arma para no alto antes de descer
				return
			if state_time > 0.9:
				_set_state(State.IDLE)
				samurai.play(idle_anim, 0.2)
		State.HIT:
			_brake(delta)
			if state_time > (0.6 if data.get("heavy", false) else 0.42):
				_set_state(State.IDLE)
				samurai.play(idle_anim, 0.2)
				cooldown = maxf(cooldown, 0.5)
		State.STAGGER:
			_brake(delta)
			if state_time > down_time:
				_set_state(State.IDLE)
				samurai.play(idle_anim, 0.25)
				cooldown = maxf(cooldown, 0.4)
		State.DOWN:
			_brake(delta, 6.0)
			if state_time > 1.1:
				_set_state(State.GETUP)
				samurai.play("LayToIdle", 0.1, 1.3)
		State.GETUP:
			_brake(delta)
			if state_time > 1.53 / 1.3 - 0.05:
				_set_state(State.IDLE)
				samurai.play(idle_anim, 0.2)
				cooldown = maxf(cooldown, 0.6)
		State.BLINK:
			_blink_step(delta)
		State.DRINK:
			_drink_step(delta)
		State.SCARE:
			_scare_step(to, delta)
		State.LEAP:
			_hop_step()
			_update_bar()
			return
		State.YIELD:
			_brake(delta)
		State.CYCLONE:
			_cyclone_step(delta)
			_update_bar()
			return
		State.DODGE when ducking:
			_duck_step(to, dist, delta)
		State.DODGE:
			var k := clampf(state_time / 0.55, 0.0, 1.0)
			var v := 7.0 * (1.0 - k)
			velocity.x = forward().x * v
			velocity.z = forward().z * v
			if state_time > 0.75:
				_set_state(State.IDLE)
				samurai.play(idle_anim, 0.2)
		State.DEAD:
			_brake(delta)
			if not is_on_floor() and state_time < 2.6:
				# morreu no ar (dentro do ciclone): cai ate o chao
				velocity.y -= GRAVITY * delta
				move_and_slide()
			if state_time > 2.6:
				position.y -= delta * 0.9  # afunda no chao
				if state_time > 4.2:
					queue_free()
			samurai.rotation.y = facing
			return
	if data.has("dry") and nav and nav.valley.water_y(global_position) > global_position.y + 1.0:
		# os da historia nao se afogam: sobem de volta
		var c := nav.nearest(home)
		global_position = Vector3(c.x, nav.valley.ground(c.x, c.y) + 0.1, c.y)
		velocity = Vector3.ZERO
		return
	if nav and global_position.y < nav.valley.deep_y:
		_damage(hp)  # caiu na agua
		return
	if not is_on_floor():
		velocity.y -= GRAVITY * delta
	else:
		velocity.y = 0.0
	# empurrao dos golpes recebidos: soma so durante o movimento
	var own := velocity
	velocity += Vector3(push.x, 0, push.z)
	move_and_slide()
	velocity.x = own.x
	velocity.z = own.z
	push = push.lerp(Vector3.ZERO, clampf(delta * 8.0, 0.0, 1.0))
	samurai.rotation.y = facing
	if data.get("drunk", false):
		_sway(delta)
	_react_to_player()
	_update_bar()


func _brake(delta: float, k := 18.0) -> void:
	velocity.x = move_toward(velocity.x, 0.0, k * delta)
	velocity.z = move_toward(velocity.z, 0.0, k * delta)


## Poe o inimigo de guarda no mapa (posicao atual = posto).
func guard_post(n: ValleyNav, id: String, face: float, opt: Dictionary) -> void:
	nav = n
	group_id = id
	mind = Mind.GUARD
	home = position
	home_facing = face
	facing = face
	samurai.rotation.y = face
	ambush = opt.get("ambush", false)
	corpse = opt.get("corpse", false)
	if ambush:
		sight = 6.0 if corpse else 9.0
	keep_fighting = data.get("weeper", false)
	_rest_pose()
	if opt.has("patrol"):
		var q := nav.nearest(Vector3(opt["patrol"].x, 0, opt["patrol"].y))
		patrol = [Vector3(q.x, home.y, q.y), home]
	look_t = randf() * 0.2


func is_fighting() -> bool:
	return mind == Mind.FIGHT


func wake() -> void:
	if mind == Mind.FIGHT or state == State.DEAD:
		return
	mind = Mind.FIGHT
	set_calm(false)
	cooldown = maxf(cooldown, 0.5)
	if weeping:
		weeping = false
		_set_state(State.SCARE)
		scare_from = facing
		samurai.play("Susto", 0.0)
		scared.emit(self)
	if lying:
		lying = false
		_set_state(State.GETUP)
		samurai.play("LayToIdle", 0.0, 1.3)
	woke.emit(self)


## Economia para quem esta de guarda ao longe.
func set_calm(on: bool) -> void:
	on = on and mind == Mind.GUARD and state in [State.IDLE, State.CHASE]
	if on == calm:
		return
	calm = on
	calm_t = 0.0
	calm_n = randi() % 4  # cada um no seu quadro
	samurai.anim.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL if on \
		else AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_IDLE


func _process(delta: float) -> void:
	if not calm:
		return
	calm_t += delta
	calm_n += 1
	if calm_n >= 4:
		calm_n = 0
		samurai.anim.advance(calm_t)
		calm_t = 0.0


## Longe do jogador: some e para de gastar processamento.
func set_asleep(on: bool) -> void:
	asleep = on
	visible = not on
	process_mode = Node.PROCESS_MODE_DISABLED if on else Node.PROCESS_MODE_INHERIT
	if on:
		if mind != Mind.GUARD:
			global_position = home + Vector3.UP * 0.05
			_at_home()
		_set_state(State.IDLE)
		velocity = Vector3.ZERO
		push = Vector3.ZERO
		samurai.rotation = Vector3(0, facing, 0)
		samurai.play(rest_anim, 0.0)
		_rest_pose()


## Quem se finge de morto fica parado no primeiro quadro de levantar.
func _rest_pose() -> void:
	weeping = data.get("weeper", false)
	if weeping:
		samurai.play("Choro", 0.0)
	lying = corpse
	if lying:
		samurai.play("LayToIdle", 0.0)
		samurai.anim.seek(0.0, true)
		samurai.anim.pause()


func _at_home() -> void:
	mind = Mind.GUARD
	if corpse and not lying:
		_rest_pose()
	facing = home_facing
	hp = max_hp
	patrol_i = 0


func _sees_player(to: Vector3, dist: float) -> bool:
	if not _player_alive() or dist > sight * Wardrobe.stealth():
		return false
	# escondido: ouve os passos mesmo atras da parede e sai para atacar
	if ambush and dist < 3.6:
		return true
	# pelas costas so percebe bem de perto
	if not ambush and dist > 3.5 and forward().dot(to / dist) < 0.15:
		return false
	var q := PhysicsRayQueryParameters3D.create(global_position + Vector3.UP * 1.6, player.global_position + Vector3.UP * 1.3, 1, [player.get_rid()])
	return get_world_3d().direct_space_state.intersect_ray(q).is_empty()


## O susto: a cabeca ergue, gira 180 graus de uma vez e grita na cara.
func _scare_step(to: Vector3, delta: float) -> void:
	_brake(delta)
	var k := clampf((state_time - SCARE_TURN[0]) / (SCARE_TURN[1] - SCARE_TURN[0]), 0.0, 1.0)
	if to.length() > 0.01:
		facing = scare_from + angle_difference(scare_from, atan2(to.x, to.z)) * k * k * (3.0 - 2.0 * k)
	if state_time > SCARE_TIME:
		_set_state(State.IDLE)
		samurai.play(idle_anim, 0.15)
		cooldown = 0.3


## Ponto dos olhos (global), para a camera do susto.
func eyes() -> Vector3:
	var sk := samurai.skeleton
	return sk.to_global(sk.get_bone_global_pose(sk.find_bone("Head")) * Vector3(0, 0.05, 0.08))


## De guarda ou voltando ao posto. Devolve true se cuidou do quadro.
func _guard_think(to: Vector3, dist: float, delta: float) -> bool:
	if weeping:
		_brake(delta)
		if dist < SCARE_AT and _player_alive() and absf(player.global_position.y - global_position.y) < 1.2:
			wake()
		return true
	if mind == Mind.FIGHT:
		if keep_fighting or not _player_alive():
			return false
		if dist < LOSE and global_position.distance_to(home) < leash:
			return false
		mind = Mind.HOME
	look_t -= delta
	if look_t <= 0.0:
		look_t = 0.2
		var near_home := mind == Mind.GUARD or global_position.distance_to(home) < leash * 0.6
		if near_home and _sees_player(to, dist):
			wake()
			return false
	var goal := home
	if mind == Mind.GUARD:
		if patrol.is_empty():
			_stand(delta)
			facing = lerp_angle(facing, home_facing, clampf(delta * 3.0, 0.0, 1.0))
			return true
		goal = patrol[patrol_i]
	var left := Vector2(goal.x - global_position.x, goal.z - global_position.z).length()
	if left < 0.6:
		if mind == Mind.HOME:
			_at_home()
		elif state != State.IDLE:
			_stand(delta)
		elif state_time > 2.5:
			patrol_i = (patrol_i + 1) % patrol.size()
		else:
			_stand(delta)
		return true
	if mind == Mind.GUARD and state == State.IDLE and state_time < 2.5:
		_stand(delta)
		return true
	var dir := _steer(goal, delta)
	_face(dir, delta, 5.0)
	_walk(dir, 1.1, delta)
	if state != State.CHASE:
		_set_state(State.CHASE)
		samurai.play("Walk", 0.25, 0.85)
		running = false
	return true


func _stand(delta: float) -> void:
	_brake(delta)
	if state != State.IDLE:
		_set_state(State.IDLE)
		samurai.play(rest_anim, 0.3)


func _walk(dir: Vector3, spd: float, delta: float) -> void:
	velocity.x = move_toward(velocity.x, dir.x * spd, 12.0 * delta)
	velocity.z = move_toward(velocity.z, dir.z * spd, 12.0 * delta)


## Direcao para chegar ao alvo desviando de casas, arvores e cercas.
func _steer(goal: Vector3, delta: float) -> Vector3:
	steer_t -= delta
	var d := steer_to - global_position
	d.y = 0.0
	if steer_t <= 0.0 or d.length() < 0.35:
		steer_t = randf_range(0.25, 0.4)
		steer_to = nav.next_point(global_position, goal)
		d = steer_to - global_position
		d.y = 0.0
	return d.normalized() if d.length() > 0.15 else Vector3.ZERO


func _think(to: Vector3, dist: float, delta: float) -> void:
	if nav and _guard_think(to, dist, delta):
		return
	if state == State.GETUP:
		return  # acabou de acordar deitado: primeiro levanta
	if drill in ["hit", "fim"]:
		_brake(delta)
		_face(to, delta, 5.0)
		if state != State.IDLE:
			_set_state(State.IDLE)
			samurai.play(rest_anim if drill == "fim" else idle_anim, 0.3)
		return
	if not _player_alive():
		_brake(delta)
		if state != State.IDLE:
			_set_state(State.IDLE)
			samurai.play(rest_anim, 0.4)
		return
	if limb_trail and _fighter_waits(to, delta):
		return
	var free := _free_way(dist)
	if free:
		_face(to, delta)
	if data.get("ghost", false) and blink_cd <= 0.0 and cooldown <= 0.0 and dist > 4.0 and attackers < MAX_ATTACKERS:
		_start_blink()
		return
	if data.get("drunk", false) and drink_cd <= 0.0 and hp < max_hp * 0.75 and dist > 2.6:
		_start_drink()
		return
	var choice := _pick_attack(dist) if free else ""
	if choice != "" and cooldown <= 0.0 and attackers < MAX_ATTACKERS:
		_start_attack(choice)
		return
	var want_dist := (float(data.get("near", 1.6)) if attackers < MAX_ATTACKERS else 2.6) * float(data["scale"])  # sem vez: espera um pouco mais longe
	if limb_trail and state == State.IDLE:
		want_dist += 0.8  # gingando: nao volta a andar por qualquer passo
	var dir := to.normalized() if dist > 0.01 else forward()
	# afasta dos outros inimigos para nao amontoar
	var sep := Vector3.ZERO
	for e in get_tree().get_nodes_in_group("enemies"):
		if e == self or not is_instance_valid(e):
			continue
		var d: Vector3 = global_position - (e as Node3D).global_position
		d.y = 0.0
		if d.length() < 1.3 and d.length() > 0.01:
			sep += d.normalized() * (1.3 - d.length())
	if not free:
		dir = _steer(player.global_position, delta)
		_face(dir, delta)
	if dist > want_dist or (not free and dir != Vector3.ZERO):
		var spd: float = data["speed"]
		# no mapa ha espaco para fugir: de longe, corre atras
		var fast: float = float(data.get("run", 0.0)) * (1.35 if serious else 1.0)
		var run := (nav != null or teacher) and dist > ((2.2 if running else 2.7) if fast > 0.0 else (4.0 if running else 6.0))
		if run:
			spd = fast if fast > 0.0 else clampf(spd * 2.0, 2.6, 4.2)
		var mv := (dir + sep).normalized() * spd
		if data.get("drunk", false):
			# anda torto: um passo para cada lado
			mv += Vector3(dir.z, 0, -dir.x) * sin(sway_t * 2.2) * 0.9
		var acc := 26.0 if fast > 0.0 else 12.0
		velocity.x = move_toward(velocity.x, mv.x, acc * delta)
		velocity.z = move_toward(velocity.z, mv.z, acc * delta)
		if state != State.CHASE or run != running:
			_set_state(State.CHASE)
			running = run
			if run:
				samurai.play(data.get("run_anim", "Jog_Fwd"), 0.2, data.get("run_anim_speed", spd / 2.8))
			else:
				samurai.play(data["gait"], 0.25, data["gait_speed"])
	else:
		velocity.x = move_toward(velocity.x, sep.x * 1.5, 12.0 * delta)
		velocity.z = move_toward(velocity.z, sep.z * 1.5, 12.0 * delta)
		if state != State.IDLE:
			_set_state(State.IDLE)
			samurai.play(idle_anim, 0.25)
		if limb_trail:
			_step_with_anim(sep * 1.5)


## Da para ir direto ate o jogador?
func _free_way(_dist: float) -> bool:
	return nav == null or nav.clear(global_position, player.global_position)


func _pick_attack(dist: float) -> String:
	var options: Array = []
	for id in data["attacks"]:
		if drill == "guard" and id in ["rasteira", "chapa", "heavy"]:
			continue  # treino de defesa: so golpes que a guarda segura
		var a: Dictionary = moves[id]
		var rng: float = float(a.get("range", a["reach"])) * float(data["scale"])
		if dist <= rng and (id != "dash" or dist > 2.2) and dist >= float(a.get("min", 0.0)):
			options.append(id)
	if options.is_empty():
		return ""
	if limb_trail:
		return _fighter_pick(options)
	return options[randi() % options.size()]


# ------------------------------------------------------------------ ataque

func _start_attack(id: String) -> void:
	var a: Dictionary = moves[id]
	if not counted_attacker:
		counted_attacker = true
		attackers += 1
	state = State.ATTACK
	state_time = 0.0
	attack_id = id
	last_attack = id if data["attacks"].has(id) else last_attack
	if limb_trail:
		limb_trail.emitting = false
	attack_hit_done = false
	shock_done = false
	last_hit_result = ""
	var a0: float = a.get("start", 0.0)
	var a1: float = minf(a.get("end", 99.0), samurai.anim.get_animation(a["anim"]).length)
	windows = []
	multi_idx = -1
	pause_done = false
	pause_left = 0.0
	attack_end_t = a1
	var fixed: Array = a.get("hit", [])
	var many: Array = a.get("hits", [])
	for w in ([] if not fixed.is_empty() or not many.is_empty() else samurai.blade_windows(a["anim"])):  # antes de tocar: a medicao troca a animacao
		if w[1] > a0 and w[0] < a1:
			# trechos quase colados contam como um corte so
			if not windows.is_empty() and w[0] - windows.back()[1] < 0.12:
				windows.back()[1] = w[1]
			else:
				windows.append([w[0], w[1]])
	if not fixed.is_empty():
		windows = [fixed]
	elif not many.is_empty():
		windows = many
	samurai.play(a["anim"], 0.12, a["speed"] * speed_k)
	samurai.anim.speed_scale = 1.0
	if a0 > 0.0:
		samurai.anim.seek(a0, true)
	attack_len = (a1 - a0) / (float(a["speed"]) * speed_k)
	if a.has("quiet"):
		return
	# aviso: um brilho fino de aco, na hora de preparar o parry
	var head := samurai.skeleton.get_bone_global_pose(samurai.skeleton.find_bone("Head")).origin
	FxBurst.spawn(get_parent(), "glint", samurai.to_global(head) + forward() * 0.15, Color(0.85, 0.9, 1.0, 0.8), 1.0 if not data.get("boss", false) else 1.6)


func _attack_step(to: Vector3, dist: float, delta: float) -> void:
	var a: Dictionary = moves[attack_id]
	var t := samurai.anim.current_animation_position
	var w0: float = windows[0][0] if not windows.is_empty() else 0.0
	var w1: float = windows.back()[1] if not windows.is_empty() else 0.0
	# finta: congela pouco antes do corte e depois corta mais rapido
	if a.has("pause") and not pause_done and t >= w0 - 0.2:
		pause_done = true
		pause_left = float(a["pause"])
		samurai.anim.speed_scale = 0.0
	if pause_left > 0.0:
		pause_left -= delta
		_face(to, delta, 8.0)
		velocity.x = 0.0
		velocity.z = 0.0
		if pause_left <= 0.0:
			var k: float = a.get("resume", 1.0)
			samurai.anim.speed_scale = k
			attack_len = state_time + (attack_end_t - t) / (float(a["speed"]) * speed_k * k)
		return
	# antes do corte: ainda mira no jogador; avanca perto do corte
	var aim: float = a.get("aim", 0.0)
	if t < w0 - 0.1:
		_face(to.rotated(Vector3.UP, -aim), delta, 6.0)
	elif a.has("steer"):
		_face(to.rotated(Vector3.UP, -aim), delta, a["steer"])
	var v := 0.0
	var lt: float = a.get("lunge_t", 0.25)
	var ls := w0 - lt - 0.05
	if t >= ls and t < w0:
		v = float(a["lunge"]) / lt * float(a["speed"]) * speed_k  # anima mais devagar = avanco mais devagar
		if dist < 1.15 * float(data["scale"]):
			v = 0.0
	velocity.x = forward().x * v
	velocity.z = forward().z * v
	if limb_trail:
		_limb_step(a, to, dist, t, v, w0, w1)
	if a.get("multi", false):
		# cada corte do combo pode acertar
		var wi := -1
		for i in windows.size():
			if t >= windows[i][0] - 0.02 and t <= windows[i][1] + 0.06:
				wi = i
		if wi > multi_idx:
			multi_idx = wi
			attack_hit_done = false
		if wi >= 0 and not attack_hit_done:
			_try_hit_player(a)
	elif not attack_hit_done and t >= w0 - 0.02 and t <= w1 + 0.06:
		_try_hit_player(a)
	if a.has("shock") and not shock_done and t >= w1 - 0.04:
		_shockwave(a)
	var end_t: float = a.get("end", 99.0)
	if state_time >= attack_len - 0.02 or t >= end_t - 0.01:
		var nxt: String = a["next"]
		var more: Array = a.get("branch", [])
		if not more.is_empty():
			nxt = more[randi() % more.size()]
		if nxt != "" and (a.has("always") or (dist < 2.6 and _player_alive())):
			_start_attack(nxt)
			return
		_set_state(State.RECOVER)
		samurai.play(idle_anim, 0.3)
		cooldown = float(data["cooldown"]) * randf_range(0.8, 1.3) * (0.6 if enrage else 1.0) * lerpf(1.0, 0.45, _craft())


func _try_hit_player(a: Dictionary) -> void:
	if not _player_alive():
		return
	var to := _to_player()
	var reach: float = float(a["reach"]) * float(data["scale"])
	if to.length() > reach or forward().rotated(Vector3.UP, a.get("aim", 0.0)).dot(to.normalized()) < 0.2:
		return
	if a.has("low") and not player.is_on_floor():
		return  # pulou por cima
	if absf(player.global_position.y - global_position.y) > 1.4:
		return
	attack_hit_done = true
	var result: String = player.take_hit(self, float(a["damage"]) * soft, bool(a["knock"]) and drill == "", a.has("unblock") or sure)
	last_hit_result = result
	if result == "parried":
		stagger(1.6)


## A arma bate no chao: onda de choque em volta do ponto de impacto.
## Nao da para defender: so pulando ou rolando.
func _shockwave(a: Dictionary) -> void:
	shock_done = true
	var k: float = data["scale"]
	var at := global_position + forward() * 1.5 * k
	at.y = global_position.y
	FxBurst.spawn(get_parent(), "dust", at, Color(0.3, 0.28, 0.26, 0.5), float(a["shock"]) / 2.6)
	slammed.emit(at)
	if not _player_alive() or last_hit_result in ["hit", "down"]:
		return
	var d := player.global_position - at
	d.y = 0.0
	if d.length() < float(a["shock"]) and player.is_on_floor():
		attack_hit_done = true
		last_hit_result = player.take_hit(self, float(a["shock_damage"]), true, true)


# ------------------------------------------------------------------ reacoes

## O jogador comecou um golpe perto: defende ou desvia (uma vez por golpe).
func _react_to_player() -> void:
	if drill != "":
		return
	if not _player_alive() or not "attack_serial" in player:
		return
	if player.attack_serial == last_player_attack:
		return
	if player.state != Player.State.ATTACK or player.state_time > 0.12:
		return
	last_player_attack = player.attack_serial
	if state not in [State.IDLE, State.CHASE, State.RECOVER]:
		return
	var to := _to_player()
	if to.length() > 2.8 or forward().dot(to.normalized()) < 0.5:
		return
	var r := randf()
	var guard_k := block_chance
	var dodge_k := dodge_chance
	if limb_trail:
		# quanto mais apanha seguido, mais se defende; de golpe pesado, desvia
		dodge_k *= 1.0 + 0.5 * combo_hits
		if float(Player.ATTACKS.get(player.attack_id, {}).get("power", 1.0)) >= 1.8:
			guard_k *= 0.3
			dodge_k *= 1.7
	elif data.has("riposte"):
		guard_k = minf(guard_k + 0.22 * combo_hits, 0.85)  # golpe repetido encontra a guarda
	if teacher:
		guard_k = maxf(guard_k, lerpf(block_chance, 0.68, _craft()))
		dodge_k = maxf(dodge_k, lerpf(dodge_chance, 0.32, _craft()))
	if r < guard_k:
		held_hit = false
		_set_state(State.BLOCK)
		samurai.play(data.get("block_anim", "Sword_Block"), 0.08, 1.6)
		samurai.anim.seek(0.1, true)
	elif r < guard_k + dodge_k:
		if limb_trail and randf() < 0.7:
			_start_duck()
			return
		ducking = false
		_set_state(State.DODGE)
		# rola para o lado, para longe do golpe
		var side := Vector3(-to.z, 0, to.x).normalized() * (1.0 if randf() < 0.5 else -1.0)
		var away := (side - to.normalized() * 0.6).normalized()
		facing = atan2(away.x, away.z)
		samurai.play("Roll", 0.06, 1.4)
		samurai.anim.seek(0.08, true)


func blocking_from(dir: Vector3) -> bool:
	return state == State.BLOCK and forward().dot(-dir.normalized()) > 0.3


## Ponto de golpe: true se o ponto (global) esta dentro do corpo.
func contains(p: Vector3, margin := 0.06) -> bool:
	if lying or state in [State.SPAWN, State.DOWN, State.GETUP, State.DEAD]:
		return false
	if state == State.DODGE and state_time < (0.62 if ducking else 0.5):
		return false
	if state in [State.BLINK, State.LEAP, State.YIELD]:
		return false
	var k: float = data["scale"]
	var local := p - global_position
	if local.y < 0.25 or local.y > 1.85 * k:
		return false
	return Vector2(local.x, local.z).length() < 0.33 * k + margin


## Golpe do jogador. Devolve false se foi defendido.
func hit(from_dir: Vector3, power: float) -> bool:
	if drill == "fim" or state in [State.SPAWN, State.DEAD, State.BLINK, State.LEAP, State.YIELD]:
		return false
	var dir := Vector3(from_dir.x, 0, from_dir.z).normalized()
	if state == State.SCARE:
		_damage(power * DAMAGE_PER_POWER)
		return true
	if state == State.CYCLONE:
		_damage(power * DAMAGE_PER_POWER)  # preso no vento: so leva o dano
		return true
	if blocking_from(dir):
		guard += power
		if power >= 2.2 or guard >= 3.0:
			# guarda quebrada: fica tonto e ainda leva o golpe
			guard = 0.0
			FxBurst.spawn(get_parent(), "spark", global_position + Vector3(0, 1.2, 0) - dir * 0.3, Color(1.0, 0.85, 0.4), 1.6)
			_damage(power * DAMAGE_PER_POWER * 0.5)
			if state != State.DEAD:
				stagger(1.3)
			return true
		FxBurst.spawn(get_parent(), "spark", global_position + Vector3(0, 1.25, 0) - dir * 0.35, Color(1.0, 0.8, 0.45), 1.0)
		push = dir * 2.5
		held_hit = true
		state_time = minf(state_time, 0.5)  # continua defendendo
		return false
	_damage(power * DAMAGE_PER_POWER)
	if state in [State.SCARE, State.YIELD]:
		return true  # o golpe a despertou: vira e grita, sem reacao (ou ele se rendeu)
	# fantasma: depois de 2 golpes seguidos some e reaparece atras do jogador
	if data.get("ghost", false) and state != State.DEAD:
		combo_hits += 1
		combo_timer = 1.5
		if combo_hits >= 2 and blink_cd <= 0.0 and state not in [State.DOWN, State.GETUP]:
			combo_hits = 0
			_start_blink()
			return true
	if state == State.DEAD:
		push = dir * 4.0
		return true
	if (limb_trail or data.has("riposte")) and state not in [State.DOWN, State.GETUP]:
		combo_hits += 1
		combo_timer = 1.5
	var armor: float = data["armor"]
	if state == State.ATTACK:
		armor = maxf(armor, 1.9 if serious else moves[attack_id].get("armor", 0.0))
	var heavy: bool = data.get("heavy", false)
	if power >= float(data.get("down_power", 2.2)) and power >= armor:
		_knockdown(dir)
	elif data.has("riposte") and combo_hits >= (1 if serious else 3) and state not in [State.STAGGER, State.DOWN, State.GETUP, State.ATTACK]:
		combo_hits = 0  # chega: fecha a guarda, espera um instante e responde
		held_hit = true
		_set_state(State.BLOCK)
		samurai.play("Sword_Block", 0.06, 1.6)
		push = dir * 2.5
	elif limb_trail and drill == "" and dodge_chance > 0.0 and combo_hits >= (1 if serious else 2) and evade_cd <= 0.0 and state not in [State.STAGGER, State.DOWN, State.GETUP, State.ATTACK]:
		_start_duck()  # nao fica preso no combo: escapa por baixo do proximo corte
	elif power >= armor or state != State.ATTACK:
		_set_state(State.HIT)
		hit_flip = not hit_flip
		# corpo pesado: reacao mais lenta e quase nao e empurrado
		samurai.play("Hit_Head" if hit_flip else "Hit_Chest", 0.05, 0.7 if heavy else 1.0)
		push = dir * (0.8 if heavy else 3.0)
	# com armadura: aguenta o golpe sem interromper o ataque
	return true


## Treino: o que ele faz enquanto o samurai pratica ("" = luta de verdade).
func set_drill(kind: String) -> void:
	drill = kind
	sparring = false
	if serious:
		speed_k = 1.0
	teacher = false
	serious = false
	sure = false
	dodge_chance = data["dodge"] if kind == "" else 0.0
	guard = 0.0
	cooldown = 0.8
	if state in [State.ATTACK, State.BLOCK, State.IDLE, State.CHASE, State.RECOVER, State.DODGE]:
		_set_state(State.IDLE)
		samurai.play(rest_anim if kind == "fim" else idle_anim, 0.3)


## Luta com o mestre: ele ensina lutando e nunca perde.
func teach() -> void:
	set_drill("")
	hp = max_hp
	teacher = true


## Para de se conter: mais rapido, defende quase tudo e bate mais forte.
func get_serious() -> void:
	serious = true
	speed_k = 1.2
	soft *= 1.7
	cooldown = minf(cooldown, 0.4)
	FxBurst.spawn(get_parent(), "dust", global_position, Color(0.3, 0.28, 0.26, 0.5), 0.8)


## Quanto da arte ele ja mostra: 0 = se contendo, 1 = tudo.
func _craft() -> float:
	if not teacher:
		return 0.0
	return 1.0 if serious else 0.7 * clampf((1.0 - hp / max_hp) / (1.0 - FLOOR), 0.0, 1.0)


func _damage(amount: float) -> void:
	if state in [State.YIELD, State.LEAP]:
		return
	wake()
	if drill != "":
		damaged.emit(self, amount)
		return
	if teacher:
		hp = maxf(hp - amount, max_hp * FLOOR)
		damaged.emit(self, amount)
		return
	if sparring and (hp - amount < max_hp * yield_at or hp - amount <= 0.0):
		hp = max_hp * yield_at
		damaged.emit(self, amount)
		sparring = false
		set_drill("fim")
		yielded.emit(self)
		return
	hp = maxf(hp - amount, 0.0)
	damaged.emit(self, amount)
	if data.has("spare") and hp <= max_hp * float(data["spare"]):
		hp = max_hp * float(data["spare"])  # por mais forte que seja o golpe
		surrender()
		return
	if data.get("enrage", data.get("heavy", false)) and not enrage and hp > 0.0 and hp < max_hp * 0.5:
		# furia: golpes mais rapidos e menos espera
		enrage = true
		speed_k = 1.3 if data.get("heavy", false) else 1.2
		FxBurst.spawn(get_parent(), "dust", global_position, Color(0.3, 0.28, 0.26, 0.5), 0.8)
		enraged.emit(self)
	if hp <= 0.0:
		_die()


## Perde a postura, larga a arma e se ajoelha. Dali em diante ninguem o fere.
func surrender() -> void:
	if state == State.CYCLONE:
		cyc = null
		global_position.y = nav.valley.ground(global_position.x, global_position.z) + 0.05 if nav else 0.0
		samurai.rotation = Vector3(0, facing, 0)
	_set_state(State.YIELD)
	push = Vector3.ZERO
	mind = Mind.GUARD  # nao conta mais como luta
	samurai.katana.visible = false
	samurai.play("Fixing_Kneeling", 0.45, 0.0)
	samurai.anim.seek(0.4, true)
	bar.visible = false
	collision_layer = 0
	yielded.emit(self)


# ------------------------------------------------------------------ salto

func leap(to: Vector3, high := 1.5) -> void:
	leap_from = global_position
	leap_to = to
	leap_high = high + maxf(to.y - leap_from.y, 0.0) * 0.25
	leap_time = clampf(leap_from.distance_to(to) / 11.0, 0.55, 1.25)
	_set_state(State.LEAP)
	push = Vector3.ZERO
	velocity = Vector3.ZERO
	var d := to - leap_from
	if Vector2(d.x, d.z).length() > 0.2:
		facing = atan2(d.x, d.z)
	samurai.rotation.y = facing
	samurai.play("NinjaJump_Idle", 0.1)


func _hop_step() -> void:
	var k := clampf(state_time / leap_time, 0.0, 1.0)
	global_position = leap_from.lerp(leap_to, k) + Vector3.UP * 4.0 * leap_high * k * (1.0 - k)
	if k >= 1.0:
		velocity = Vector3.ZERO
		_on_landed()


func _on_landed() -> void:
	_set_state(State.RECOVER)
	samurai.play("NinjaJump_Land" if samurai.anim.has_animation("NinjaJump_Land") else idle_anim, 0.06, 1.3)
	FxBurst.spawn(get_parent(), "dust", global_position, Color(0.3, 0.28, 0.26, 0.4), 0.45)
	leapt.emit(self)


# ------------------------------------------------------------------ bebado

## Bebe saque para recuperar vida. Um golpe do jogador interrompe (sem cura).
func _start_drink() -> void:
	_set_state(State.DRINK)
	velocity = Vector3.ZERO
	samurai.play("Consume", 0.15, DRINK_SPEED)


func _drink_step(delta: float) -> void:
	_brake(delta)
	var length := samurai.anim.get_animation("Consume").length / DRINK_SPEED
	if state_time >= length * 0.85:
		drinks += 1
		drink_cd = 7.0 if drinks < 2 else 9.0
		var before := hp
		hp = minf(hp + max_hp * DRINK_HEAL, max_hp)
		healed.emit(self, hp - before)
		if drinks >= 2 and not enrage:
			# bebeu demais: fica mais rapido e imprevisivel
			enrage = true
			speed_k = 1.2
			dodge_chance = minf(dodge_chance + 0.15, 0.8)
			enraged.emit(self)
		_set_state(State.IDLE)
		samurai.play(idle_anim, 0.25)
		cooldown = minf(cooldown, 0.3)


## Cambaleio: o corpo balanca para os lados (mais forte andando, menos atacando).
func _sway(delta: float) -> void:
	sway_t += delta
	var amp := 0.1
	if state in [State.DOWN, State.GETUP, State.STAGGER]:
		amp = 0.0
	elif state == State.ATTACK:
		amp = 0.03
	elif state == State.CHASE:
		amp = 0.14
	samurai.rotation.z = lerpf(samurai.rotation.z, sin(sway_t * 2.2) * amp + sin(sway_t * 3.9) * amp * 0.35, clampf(delta * 6.0, 0.0, 1.0))
	samurai.rotation.x = lerpf(samurai.rotation.x, sin(sway_t * 1.7) * amp * 0.4, clampf(delta * 6.0, 0.0, 1.0))


# ------------------------------------------------------------------ lutador

## Anda junto com a animacao (caminho do quadril guardado em "raiz" na conversao).
func _anim_velocity() -> Vector3:
	var a := samurai.anim.get_animation(samurai.anim.current_animation) if samurai.anim.is_playing() else null
	if a == null or not a.has_meta("raiz"):
		return Vector3.ZERO
	var path: PackedVector2Array = a.get_meta("raiz")
	var i := clampi(int(samurai.anim.current_animation_position * 30.0), 0, path.size() - 2)
	var d := (path[i + 1] - path[i]) * 30.0 * samurai.anim.get_playing_speed()
	return Vector3(d.x, 0, d.y).rotated(Vector3.UP, facing)


func _step_with_anim(extra := Vector3.ZERO) -> void:
	var v := _anim_velocity() + extra
	velocity.x = v.x
	velocity.z = v.z


## Avanco do golpe (animacao + investida) e o rastro da mao ou do pe que bate.
func _limb_step(a: Dictionary, to: Vector3, dist: float, t: float, lunge: float, w0: float, w1: float) -> void:
	var dir := to.normalized()
	var v := _anim_velocity() + forward().rotated(Vector3.UP, a.get("aim", 0.0)) * lunge
	if a.has("glide"):
		v += forward() * float(a["glide"])
	if a.has("follow") and t > w0 and t < w1:
		v += dir * float(a["follow"])
	if dist < NEAR:
		v -= dir * maxf(v.dot(dir), 0.0)  # nao entra dentro do jogador
	velocity.x = v.x
	velocity.z = v.z
	var limb := ""
	var limbs: Array = a.get("limb", [])
	for i in limbs.size():
		if t >= windows[i][0] - 0.12 and t <= windows[i][1] + 0.05:
			limb = limbs[i]
	limb_trail.emitting = limb != ""
	if limb != "":
		var sk := samurai.skeleton
		var foot := limb.ends_with("Foot")
		var upper := limb.replace("Foot", "LowerLeg") if foot else limb.replace("Hand", "LowerArm")
		var p0 := sk.to_global(sk.get_bone_global_pose(sk.find_bone(upper)).origin)
		var p1 := sk.to_global(sk.get_bone_global_pose(sk.find_bone(limb)) * Vector3(0, 0.1, 0))
		limb_trail.add_sample(p0.lerp(p1, 0.5), p1)


## Le a luta: contra quem se defende usa a rasteira (passa pela guarda), contra
## quem pula nao usa, quem acabou de errar leva golpe rapido. Evita repetir.
func _fighter_pick(options: Array) -> String:
	var ps: int = player.state
	var w: Array[float] = []
	var total := 0.0
	for id: String in options:
		var k := 1.0
		var quick := id in ["jab", "dois_socos"]
		if ps == Player.State.BLOCK:
			k = {"rasteira": 4.0, "chapa": 2.0, "furacao": 1.0}.get(id, 0.35)
		elif not player.is_on_floor():
			k = 0.05 if id == "rasteira" else 1.0
		elif ps in [Player.State.RECOVER, Player.State.HURT, Player.State.LAND]:
			k = 2.5 if quick else 1.0
		if enrage and id in ["sequencia", "furacao"]:
			k *= 1.7
		if id == last_attack:
			k *= 0.25
		w.append(k)
		total += k
	var r := randf() * total
	for i in w.size():
		r -= w[i]
		if r <= 0.0:
			return options[i]
	return options.back()


## Jogador no chao: cruza os bracos e espera ele levantar.
func _fighter_waits(to: Vector3, delta: float) -> bool:
	var now := samurai.anim.current_animation
	if player.state == Player.State.DOWN:
		_brake(delta)
		_face(to, delta, 4.0)
		cooldown = maxf(cooldown, 0.7)
		if state != State.IDLE:
			_set_state(State.IDLE)
		if now != rest_anim:
			samurai.play(rest_anim, 0.35)
		return true
	if state == State.IDLE and now == rest_anim:
		samurai.play(idle_anim, 0.3)
	return false


func _start_duck() -> void:
	ducking = true
	evade_cd = 2.5 if enrage else lerpf(4.0, 0.9, _craft())
	combo_hits = 0
	_set_state(State.DODGE)
	samurai.play("Esquiva", 0.07, ESQUIVA[2])
	samurai.anim.seek(ESQUIVA[0], true)


## Abaixa ate por a mao no chao e, se o jogador ficou perto, contra-ataca.
func _duck_step(to: Vector3, dist: float, delta: float) -> void:
	_face(to, delta, 5.0)
	var v := _anim_velocity()
	if dist < NEAR and dist > 0.01:
		v -= to / dist * maxf(v.dot(to / dist), 0.0) + to / dist * 1.2  # colado: recua enquanto abaixa
	velocity.x = v.x
	velocity.z = v.z
	if state_time < (float(ESQUIVA[1]) - float(ESQUIVA[0])) / float(ESQUIVA[2]):
		return
	ducking = false
	if dist < 2.6 and _player_alive() and player.state != Player.State.DOWN and attackers < MAX_ATTACKERS and not data["attacks"].is_empty():
		_start_attack(["chapa_curta", "dois_socos", "gancho", "rasteira_giro"][randi() % 4])
		return
	_set_state(State.IDLE)
	samurai.play(idle_anim, 0.25)
	cooldown = minf(cooldown, 0.3)


# ------------------------------------------------------------------ fantasma

func _start_blink() -> void:
	_set_state(State.BLINK)
	blink_phase = 0
	velocity = Vector3.ZERO
	push = Vector3.ZERO
	FxBurst.spawn(get_parent(), "spark", global_position + Vector3(0, 1.1, 0), Color(0.5, 0.8, 1.0), 2.2)
	samurai.play(idle_anim, 0.1)


## Some (0,25 s), reaparece atras do jogador (0,3 s) e ataca logo em seguida.
func _blink_step(_delta: float) -> void:
	velocity = Vector3.ZERO
	match blink_phase:
		0:
			samurai.set_ghost(clampf(1.0 - state_time / 0.25, 0.0, 1.0))
			if state_time >= 0.25:
				blink_phase = 1
				state_time = 0.0
				if _player_alive():
					global_position = _blink_spot()
					var to := _to_player()
					if to.length() > 0.01:
						facing = atan2(to.x, to.z)
				samurai.rotation.y = facing
				FxBurst.spawn(get_parent(), "spark", global_position + Vector3(0, 1.1, 0), Color(0.5, 0.8, 1.0), 2.2)
		1:
			samurai.set_ghost(clampf(state_time / 0.3, 0.0, 1.0))
			if state_time >= 0.3:
				samurai.set_ghost(1.0)
				blink_cd = (3.0 if enrage else 5.0)
				cooldown = 0.0
				if _player_alive():
					_start_attack("quick")
				else:
					_set_state(State.IDLE)


## Atras do jogador; no mapa, so onde da para pisar (senao tenta dos lados).
func _blink_spot() -> Vector3:
	var at: Vector3 = player.global_position
	var back: Vector3 = player.forward() * -1.7
	if nav == null:
		var p := at + back
		return Vector3(clampf(p.x, hall.position.x, hall.end.x), global_position.y, clampf(p.z, hall.position.y, hall.end.y))
	for a in [0.0, 0.8, -0.8, 1.6, -1.6, PI]:
		var p: Vector3 = at + back.rotated(Vector3.UP, a)
		if nav.is_open(p) and nav.clear(at, p):
			p.y = Ground.y(self, p, at.y) + 0.05
			return p
	return global_position


func _knockdown(dir: Vector3) -> void:
	_set_state(State.DOWN)
	facing = atan2(-dir.x, -dir.z)  # cai de costas, olhando para quem bateu
	samurai.play("Hit_Knockback", 0.05, 1.0)
	push = dir * 6.0


func stagger(seconds: float) -> void:
	if state in [State.DEAD, State.DOWN, State.GETUP, State.SPAWN, State.CYCLONE, State.SCARE, State.LEAP, State.YIELD]:
		return
	_set_state(State.STAGGER)
	down_time = seconds
	samurai.play("Idle_Shield_Break", 0.06, 1.07 / seconds)


func _die() -> void:
	_set_state(State.DEAD)
	samurai.play("Death01", 0.08, 1.2)
	bar.visible = false
	collision_layer = 0
	collision_mask = 1
	died.emit(self)


func _update_bar() -> void:
	var boss: bool = data.get("boss", false)
	bar.visible = state != State.DEAD and (hp < max_hp or boss) and mind == Mind.FIGHT
	bar_mat.set_shader_parameter("fill", hp / max_hp)


# ------------------------------------------------------------------ ciclone

## O Ciclone da Garca pegou este inimigo: sai do chao e gira com o vento.
## Chefes nao sao levantados (so perdem postura em cyclone_pressure).
func cyclone_capture(c: Node3D, angle: float, radius: float) -> bool:
	if data.get("boss", false) or weeping or state in [State.SPAWN, State.DEAD, State.BLINK, State.CYCLONE, State.SCARE, State.LEAP, State.YIELD]:
		return false
	_set_state(State.CYCLONE)
	cyc = c
	cyc_angle = angle
	cyc_radius = radius
	cyc_flying = false
	cyc_spin = 9.0
	push = Vector3.ZERO
	velocity = Vector3.ZERO
	# pose de quem foi arrancado do chao (corpo arqueado para tras)
	samurai.play("Hit_Knockback", 0.12, 1.0)
	samurai.anim.seek(0.22, true)
	samurai.anim.speed_scale = 0.0
	return true


## Fim do ciclone: sai voando com essa velocidade e cai derrubado.
func cyclone_release(vel: Vector3) -> void:
	if state != State.CYCLONE:
		return
	cyc = null
	cyc_flying = true
	velocity = vel
	state_time = 0.0


## Dano do vento (continuo e do arremesso), sem reacao de golpe.
func cyclone_damage(amount: float) -> void:
	if state == State.DEAD:
		return
	_damage(amount)
	if state == State.DEAD:
		samurai.rotation.z = 0.0
		samurai.rotation.x = 0.0
		samurai.anim.speed_scale = 1.0


## Chefe dentro do ciclone: dano e perda de postura (quebra = fica tonto).
func cyclone_pressure(amount: float, posture: float, from_dir: Vector3) -> void:
	if state in [State.DEAD, State.SPAWN, State.BLINK, State.LEAP, State.YIELD]:
		return
	_damage(amount)
	if state in [State.DEAD, State.YIELD]:
		return
	guard += posture
	if guard >= 3.0:
		guard = 0.0
		FxBurst.spawn(get_parent(), "spark", global_position + Vector3(0, 1.3, 0) + from_dir * 0.3, Color(0.85, 1.0, 0.9), 1.4)
		stagger(1.3)


func _cyclone_step(delta: float) -> void:
	if cyc_flying:
		# arremessado: voa girando ate bater no chao, e fica caido
		velocity.y -= GRAVITY * delta
		move_and_slide()
		cyc_spin = move_toward(cyc_spin, 0.0, 8.0 * delta)
		facing += cyc_spin * delta
		samurai.rotation.y = facing
		samurai.rotation.z = move_toward(samurai.rotation.z, 0.0, 2.5 * delta)
		if is_on_floor() and state_time > 0.12:
			samurai.rotation.z = 0.0
			samurai.rotation.x = 0.0
			var flat := Vector3(velocity.x, 0, velocity.z)
			_set_state(State.DOWN)  # continua a animacao: cai deitado
			push = flat * 0.35
			velocity = Vector3.ZERO
			FxBurst.spawn(get_parent(), "dust", global_position, Color(0.3, 0.28, 0.26, 0.5), 0.5)
		return
	if not is_instance_valid(cyc):
		cyclone_release(Vector3.ZERO)
		return
	# preso: orbita o eixo, subindo ate ~1,7 m e balancando
	cyc_angle += 5.5 * delta
	cyc_radius = move_toward(cyc_radius, 0.5, 2.0 * delta)
	var lift := smoothstep(0.0, 0.7, state_time)
	var h := lift * 1.7 + sin(state_time * 6.0) * 0.12 * lift
	var c := cyc.global_position
	global_position = Vector3(c.x + cos(cyc_angle) * cyc_radius, c.y + h, c.z + sin(cyc_angle) * cyc_radius)
	facing += cyc_spin * delta
	samurai.rotation.y = facing
	samurai.rotation.z = sin(state_time * 7.0) * 0.45 * lift
