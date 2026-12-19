# GERADO por lamina-godot/tools/trace-gerar-dados.mjs a partir de coroas/src/lamina/sim.js. Não edite à mão:
# mude o JS e rode o gerador de novo.
extends RefCounted

static var TUNING = {
	"player": {"hp": 220.0, "posture": 100.0, "radius": 0.42, "run": 5.2, "sprint": 7.2, "strafe": 2.2, "accel": 26.0, "decel": 22.0, "turn": 16.0, "postureRegen": 22.0, "focusMax": 3.0, "focusPerHit": 0.07, "healFrac": 0.32},
	"moves": {
		"L1": {"dur": 0.42, "hit": 0.15, "cancel": 0.27, "dmg": 12.0, "post": 9.0, "range": 2.35, "arc": 120.0, "push": 0.45, "lunge": 1.1, "lungeT": [0.03, 0.15], "stop": 0.05, "clip": "klAtk1", "next": "K1", "nextH": "H2"},
		"K1": {"dur": 0.5, "hit": 0.18, "cancel": 0.3, "dmg": 6.0, "post": 30.0, "range": 2.1, "arc": 100.0, "push": 2.0, "lunge": 0.8, "lungeT": [0.03, 0.18], "stop": 0.04, "clip": "blKick", "guardBreak": true, "kick": true, "next": "L3", "nextH": "HC"},
		"H2": {"dur": 0.76, "hit": 0.3, "cancel": 0.52, "dmg": 28.0, "post": 30.0, "range": 2.8, "arc": 160.0, "push": 2.4, "lunge": 1.2, "lungeT": [0.1, 0.3], "stop": 0.1, "clip": "blHeavy", "heavy": true, "guardBreak": true, "next": "L3", "nextH": null},
		"L2": {"dur": 0.42, "hit": 0.15, "cancel": 0.27, "dmg": 13.0, "post": 10.0, "range": 2.35, "arc": 120.0, "push": 0.45, "lunge": 1.0, "lungeT": [0.03, 0.15], "stop": 0.05, "clip": "klAtk2", "next": "L3"},
		"L3": {"dur": 0.46, "hit": 0.16, "cancel": 0.3, "dmg": 14.0, "post": 11.0, "range": 2.4, "arc": 140.0, "push": 0.55, "lunge": 1.0, "lungeT": [0.03, 0.16], "stop": 0.06, "clip": "blCutL3", "next": "L4", "nextH": "HC"},
		"L4": {"dur": 0.8, "hit": 0.32, "cancel": 0.56, "dmg": 26.0, "post": 24.0, "range": 2.7, "arc": 170.0, "push": 2.2, "lunge": 1.5, "lungeT": [0.1, 0.32], "stop": 0.1, "clip": "klAtk3", "heavy": true, "next": null},
		"H": {"dur": 0.84, "hit": 0.4, "cancel": 0.6, "dmg": 30.0, "post": 34.0, "range": 2.8, "arc": 160.0, "push": 2.6, "lunge": 1.4, "lungeT": [0.18, 0.4], "stop": 0.1, "clip": "blHeavy", "heavy": true, "guardBreak": true, "next": "L3", "nextH": "HH"},
		"HC": {"dur": 0.9, "hit": 0.3, "cancel": 0.62, "dmg": 56.0, "post": 70.0, "range": 3.3, "arc": 360.0, "push": 3.4, "lunge": 0.6, "lungeT": [0.1, 0.3], "stop": 0.16, "clip": "blSpin", "heavy": true, "guardBreak": true, "unblockable": true, "next": null},
		"K": {"dur": 0.52, "hit": 0.2, "cancel": 0.36, "dmg": 4.0, "post": 30.0, "range": 2.0, "arc": 90.0, "push": 2.4, "lunge": 0.7, "lungeT": [0.05, 0.2], "stop": 0.04, "clip": "blKick", "guardBreak": true, "kick": true, "next": null},
		"R": {"dur": 0.66, "hit": 0.22, "cancel": 0.44, "dmg": 22.0, "post": 28.0, "range": 2.6, "arc": 80.0, "push": 1.8, "lunge": 2.6, "lungeT": [0.0, 0.22], "stop": 0.1, "clip": "klDashHit", "heavy": true, "guardBreak": true, "next": "L2", "nextH": "RH"},
		"P": {"dur": 0.42, "hit": 0.0, "cancel": 0.26, "dmg": 34.0, "post": 40.0, "range": 2.6, "arc": 360.0, "push": 2.2, "lunge": 0.0, "lungeT": [0.0, 0.01], "stop": 0.1, "clip": "blPlunge", "heavy": true, "guardBreak": true, "unblockable": true, "next": null},
		"C": {"dur": 0.5, "hit": 0.13, "cancel": 0.3, "dmg": 26.0, "post": 40.0, "range": 2.7, "arc": 150.0, "push": 1.6, "lunge": 1.8, "lungeT": [0.0, 0.13], "stop": 0.12, "clip": "klDashHit", "heavy": true, "guardBreak": true, "next": "L2"},
		"U": {"dur": 0.6, "hit": 0.2, "cancel": 0.36, "dmg": 24.0, "post": 40.0, "range": 2.6, "arc": 150.0, "push": 1.8, "lunge": 0.9, "lungeT": [0.02, 0.2], "stop": 0.1, "clip": "blRise", "heavy": true, "guardBreak": true, "next": "L2", "nextH": "T"},
		"T": {"dur": 0.8, "hit": 0.24, "cancel": 0.62, "dmg": 34.0, "post": 50.0, "range": 3.4, "arc": 40.0, "push": 2.6, "lunge": 1.6, "lungeT": [0.1, 0.24], "stop": 0.14, "clip": "blPierce", "heavy": true, "guardBreak": true, "unblockable": true, "next": null},
		"JF": {
			"dur": 0.86,
			"hit": 0.44,
			"cancel": 0.64,
			"dmg": 36.0,
			"post": 48.0,
			"range": 2.8,
			"arc": 130.0,
			"push": 2.4,
			"lunge": 3.0,
			"lungeT": [0.08, 0.44],
			"stop": 0.12,
			"clip": "blLeapCleave",
			"heavy": true,
			"guardBreak": true,
			"trail": [0.33, 0.56],
			"leap": {"t0": 0.08, "t1": 0.44, "h": 0.95},
			"next": "L3",
			"nextH": null
		},
		"JA": {
			"dur": 0.42,
			"hit": 0.14,
			"cancel": 0.42,
			"dmg": 22.0,
			"post": 34.0,
			"range": 2.5,
			"arc": 150.0,
			"push": 1.4,
			"lunge": 0.8,
			"lungeT": [0.0, 0.3],
			"stop": 0.06,
			"clip": "blRiseJump",
			"heavy": true,
			"guardBreak": true,
			"trail": [0.04, 0.28],
			"leap": {"t0": 0.03, "t1": 0.42, "h": 1.3, "rise": true},
			"next": null
		},
		"JG": {
			"dur": 0.9,
			"hit": 0.2,
			"cancel": 0.68,
			"dmg": 18.0,
			"post": 20.0,
			"range": 2.6,
			"arc": 360.0,
			"push": 1.6,
			"lunge": 1.4,
			"lungeT": [0.0, 0.44],
			"stop": 0.1,
			"clip": "blAirSpin",
			"heavy": true,
			"guardBreak": true,
			"trail": [0.04, 0.6],
			"hits": [
				{"t": 0.2, "arc": 360.0, "range": 2.6, "dmg": 18.0, "post": 20.0},
				{"t": 0.5, "arc": 160.0, "range": 2.9, "dmg": 24.0, "post": 32.0}
			],
			"leap": {"t0": 0.0, "t1": 0.44, "h": 0.4},
			"next": "L3"
		},
		"HH": {"dur": 0.9, "hit": 0.36, "cancel": 0.62, "dmg": 34.0, "post": 42.0, "range": 2.9, "arc": 120.0, "push": 2.8, "lunge": 1.2, "lungeT": [0.12, 0.36], "stop": 0.12, "clip": "swAttackV", "heavy": true, "guardBreak": true, "next": "L3", "nextH": null},
		"RH": {"dur": 0.78, "hit": 0.26, "cancel": 0.54, "dmg": 30.0, "post": 46.0, "range": 2.8, "arc": 200.0, "push": 3.0, "lunge": 1.0, "lungeT": [0.04, 0.26], "stop": 0.12, "clip": "swAttackH", "heavy": true, "guardBreak": true, "next": null, "nextH": null},
		"DL": {"dur": 0.5, "hit": 0.14, "cancel": 0.32, "dmg": 18.0, "post": 22.0, "range": 2.5, "arc": 140.0, "push": 1.2, "lunge": 1.6, "lungeT": [0.0, 0.14], "stop": 0.06, "clip": "klDashHit", "next": "L2", "nextH": "HH"}
	},
	"golpesNovos": ["HH", "RH", "DL", "FC", "FL", "FN"],
	"dodgeFollow": 0.25,
	"duck": {"dur": 0.5, "iframes": 0.32, "perfect": 0.2, "cancel": 0.18, "slide": 0.35, "follow": 0.4},
	"issen": {"window": 0.16, "reach": 1.0, "chainR": 7.0, "chainMax": 3.0, "first": 0.1, "step": 0.17, "end": 0.4, "dmgArmor": 70.0, "dmgBoss": 60.0, "focus": 0.5},
	"jump": {"v0": 7.2, "g": 24.0, "airAccel": 9.0, "land": 0.14, "landHard": 0.3, "plungeG": 60.0, "plungeHang": 0.12},
	"vault": {"dur": 0.46, "durAir": 0.34, "reach": 0.65, "minH": 0.35, "maxH": 1.75, "catch": 1.15},
	"souls": {"delay": 0.9, "red": 0.02, "blue": 0.1},
	"chargeMin": 0.42,
	"dodge": {"dur": 0.34, "dist": 3.2, "iframes": 0.24, "perfect": 0.16, "cancel": 0.24, "cooldown": 0.12, "counterWindow": 0.9, "buffer": 0.2},
	"bufferT": 0.35,
	"parryWindow": 0.16,
	"parryWindowToque": 0.18,
	"blockChip": 0.12,
	"blockPost": 0.85,
	"finisher": {"range": 2.8, "dur": 1.0, "kill": 0.48, "heal": 0.1, "fear": 4.5},
	"finishers": {
		"costas": 2.0,
		"lado": 0.9,
		"FF": {"kill": 0.48, "dur": 1.0, "want": 1.15, "fear": 4.5, "clip": "blFinisher"},
		"FC": {"kill": 0.34, "dur": 0.8, "want": 0.9, "fear": 4.5, "clip": "blPierce"},
		"FL": {"kill": 0.4, "dur": 0.9, "want": 1.0, "fear": 6.0, "clip": "swAttackH"},
		"FN": {"kill": 0.52, "dur": 1.05, "want": 1.6, "fear": 4.5, "clip": "blRise"}
	},
	"heal": {"dur": 1.0, "at": 0.55},
	"hitstop": {"light": 0.07, "heavy": 0.12, "parry": 0.12, "finisher": 0.14, "block": 0.05},
	"comboReset": 2.6,
	"foeEvade": {"dur": 0.36, "dist": 2.2},
	"foeGuard": 0.75,
	"foeStep": {"every": [0.55, 1.4], "speed": 2.6},
	"bow": {
		"strafe": 3.4,
		"quick": {"dur": 0.5, "release": 0.34, "cancel": 0.4, "speed": 44.0, "dmg": 8.0, "post": 5.0, "move": 2.4},
		"aim": {"min": 0.3, "full": 1.05, "speed": 62.0, "dmg": [15.0, 42.0], "post": [10.0, 38.0], "pierceAt": 0.6, "move": 1.6, "maxHold": 4.0},
		"loose": {"dur": 0.32, "cancel": 0.14},
		"flurry": {"full": 1.25, "min": 3.0, "max": 10.0, "every": 0.075, "speed": 48.0, "dmg": 7.0, "post": 5.0, "cost": 1.0, "spread": 0.05, "move": 1.1},
		"triad": {"dur": 0.6, "release": 0.28, "cancel": 0.44, "speed": 46.0, "dmg": 11.0, "post": 9.0, "spread": 0.18},
		"blast": {"dur": 0.74, "release": 0.5, "cancel": 0.6, "speed": 36.0, "dmg": 28.0, "post": 44.0, "r": 2.7, "ammo": 6.0, "refill": 3.0},
		"rain": {"cost": 1.0, "delay": 0.6, "n": 18.0, "over": 1.0, "r": 2.6, "dmg": 9.0, "post": 8.0, "aimed": 0.55},
		"air": {"max": 3.0, "hang": 3.4, "release": 0.16, "dur": 0.36},
		"swap": {"dur": 0.34, "at": 0.17},
		"thunder": {"decide": 0.28, "full": 0.9, "maxHold": 2.2, "cost": 1.0, "speed": 70.0, "dmg": [20.0, 40.0], "post": 40.0, "chain": 3.0, "chainR": 5.5, "chainK": 0.65, "stun": 1.2, "stunBoss": 0.6},
		"poison": {"dur": 0.55, "release": 0.3, "cancel": 0.4, "speed": 48.0, "dmg": 6.0, "post": 4.0, "time": 7.0, "dps": 3.5, "stacks": 3.0, "tick": 0.5, "slow": 0.75},
		"ice": {"dur": 0.6, "release": 0.32, "cancel": 0.46, "cost": 1.0, "speed": 50.0, "dmg": 14.0, "post": 12.0, "path": 0.9, "burst": 2.2, "freeze": 3.0, "freezeBoss": 1.4, "freezeArmor": 2.2, "frozenK": 1.3, "shatter": 14.0},
		"g": 6.0,
		"headK": 1.7,
		"backK": 1.25,
		"range": 28.0,
		"life": 2.2
	},
	"arena": 17.5
}

static var FOES_BASE = {
	"soldado": {
		"name": "Soldado",
		"model": "espadachim",
		"hp": 70.0,
		"posture": 70.0,
		"radius": 0.45,
		"run": 4.3,
		"walk": 1.7,
		"regen": 14.0,
		"scale": 1.0,
		"guard": 0.35,
		"evade": 0.18,
		"riposte": 0.25,
		"armor": 0.0,
		"flinch": true,
		"souls": 2.0,
		"attacks": [
			{"clip": "swAttackH", "dur": 1.05, "hit": 0.6, "dmg": 14.0, "range": 2.3, "arc": 100.0, "lunge": 1.0, "chain": 1.0},
			{"clip": "swAttackV", "dur": 0.95, "hit": 0.5, "dmg": 13.0, "range": 2.2, "arc": 70.0, "lunge": 0.8}
		]
	},
	"lanceiro": {
		"name": "Lanceiro",
		"model": "lanceiro",
		"hp": 60.0,
		"posture": 60.0,
		"radius": 0.45,
		"run": 4.5,
		"walk": 1.8,
		"regen": 14.0,
		"scale": 1.0,
		"longe": true,
		"guard": 0.15,
		"evade": 0.4,
		"riposte": 0.2,
		"armor": 0.0,
		"flinch": true,
		"souls": 2.0,
		"attacks": [
			{"clip": "spThrust", "dur": 1.1, "hit": 0.66, "dmg": 15.0, "range": 3.3, "arc": 40.0, "lunge": 1.4},
			{"clip": "spThrust", "dur": 1.35, "hit": 0.9, "dmg": 26.0, "range": 3.8, "arc": 36.0, "lunge": 2.4, "red": true, "weight": 0.35}
		]
	},
	"bruto": {
		"name": "Bruto",
		"model": "pirata_veterano",
		"hp": 260.0,
		"posture": 180.0,
		"radius": 0.62,
		"run": 3.6,
		"walk": 1.4,
		"regen": 9.0,
		"scale": 1.22,
		"guard": 0.0,
		"evade": 0.0,
		"riposte": 0.0,
		"armor": 1.0,
		"flinch": false,
		"souls": 5.0,
		"attacks": [
			{"clip": "swAttackV", "dur": 1.6, "hit": 0.98, "dmg": 30.0, "range": 2.9, "arc": 110.0, "lunge": 1.0, "knock": true},
			{"clip": "swAttackH", "dur": 1.75, "hit": 1.1, "dmg": 34.0, "range": 3.5, "arc": 220.0, "lunge": 0.6, "red": true, "knock": true, "low": true, "weight": 0.4}
		]
	},
	"capitao": {
		"name": "Capitão Vermelho",
		"model": "pirata_capitao",
		"hp": 560.0,
		"posture": 240.0,
		"radius": 0.5,
		"run": 4.8,
		"walk": 2.0,
		"regen": 16.0,
		"scale": 1.08,
		"guard": 0.5,
		"evade": 0.25,
		"riposte": 0.5,
		"armor": 0.5,
		"flinch": false,
		"boss": true,
		"souls": 8.0,
		"attacks": [
			{"clip": "swAttackH", "dur": 0.85, "hit": 0.42, "dmg": 16.0, "range": 2.5, "arc": 110.0, "lunge": 1.2, "chain": 1.0},
			{"clip": "swAttackV", "dur": 0.8, "hit": 0.4, "dmg": 16.0, "range": 2.4, "arc": 80.0, "lunge": 1.0, "chain": 1.0},
			{"clip": "swAttackH", "dur": 1.05, "hit": 0.55, "dmg": 24.0, "range": 2.7, "arc": 140.0, "lunge": 1.6},
			{"clip": "blThrust", "dur": 1.25, "hit": 0.85, "dmg": 34.0, "range": 5.2, "arc": 50.0, "lunge": 4.2, "red": true, "knock": true, "weight": 0.4}
		]
	}
}

static var WAVES = [
	{"name": "Primeira onda", "foes": ["soldado", "soldado", "soldado", "soldado"]},
	{"name": "Segunda onda", "foes": ["soldado", "soldado", "lanceiro", "lanceiro", "soldado"]},
	{"name": "Terceira onda", "foes": ["bruto", "soldado", "lanceiro", "soldado", "lanceiro"]},
	{"name": "O Capitão", "foes": ["capitao", "soldado", "soldado"]},
	{"name": "Espadachim da Névoa", "foes": ["nevoa"]}
]

static var NEVOA_WAVES = [
	{"name": "Espadachim da Névoa", "foes": ["nevoa"]}
]

static var DUNAS_WAVES = [
	{"name": "Guardião das Dunas", "foes": ["dunas"]}
]

static var GENERAL_WAVES = [
	{"name": "General Silencioso", "foes": ["general"]}
]

static var DIFFICULTY = {
	"facil": {"tokens": 1.0, "dmg": 0.6, "cooldown": [2.0, 3.6], "react": 0.6},
	"normal": {"tokens": 1.0, "tokensLonge": 1.0, "dmg": 1.0, "cooldown": [1.3, 2.6], "react": 0.85},
	"dificil": {"tokens": 3.0, "dmg": 1.35, "cooldown": [0.8, 1.8], "react": 1.0}
}
