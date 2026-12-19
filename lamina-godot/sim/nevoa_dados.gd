# GERADO por lamina-godot/tools/trace-gerar-dados.mjs a partir de coroas/src/lamina/nevoa/config.js. Não edite à mão:
# mude o JS e rode o gerador de novo.
extends RefCounted

static var NEVOA = {
	"name": "Espadachim da Névoa",
	"model": "espadachim",
	"weapon": "cutelo",
	"tint": {"primary": "#1b1f25", "secondary": "#3b4046", "skin": "#c9a184", "hair": "#121212"},
	"hp": 1100.0,
	"posture": 440.0,
	"radius": 0.55,
	"scale": 1.12,
	"run": 5.4,
	"walk": 2.1,
	"regen": 18.0,
	"armor": 0.5,
	"poise": true,
	"guard": 0.3,
	"evade": 0.2,
	"riposte": 0.3,
	"souls": 10.0,
	"finisherDmg": 0.15,
	"issenStagger": 0.4,
	"arrowPost": 0.4,
	"issenCd": 10.0,
	"phase2": {"at": 0.5, "speed": 0.9, "mistCd": 0.6, "cloneCd": 0.6, "roar": 1.1},
	"reward": {"souls": 14.0, "heal": 1.0, "focus": 3.0},
	"think": {"ring": 4.2, "near": 3.4, "far": 7.0, "every": [0.45, 0.9], "firstDelay": 1.0},
	"intro": 1.6,
	"combo": [
		{"clip": "nvRise", "wind": 0.4, "act": 0.1, "dur": 0.78, "dmg": 14.0, "post": 0.0, "range": 3.1, "inner": 0.0, "arc": 0.0, "sweep": [-70.0, 40.0], "lunge": 1.4, "track": 0.28},
		{"clip": "nvSweepR", "wind": 0.3, "act": 0.1, "dur": 0.62, "dmg": 14.0, "range": 3.3, "sweep": [-95.0, 85.0], "lunge": 0.9, "track": 0.18},
		{"clip": "nvSweepL", "wind": 0.3, "act": 0.1, "dur": 0.66, "dmg": 15.0, "range": 3.3, "sweep": [95.0, -85.0], "lunge": 0.9, "track": 0.18},
		{"clip": "nvCrash", "wind": 0.78, "act": 0.08, "dur": 1.85, "dmg": 32.0, "range": 3.5, "sweep": [-14.0, 14.0], "lunge": 1.1, "track": 0.5, "knock": true, "heavy": true, "shock": 1.6}
	],
	"comboP2Extra": {"clip": "nvSpinLow", "wind": 0.36, "act": 0.16, "dur": 0.78, "dmg": 16.0, "range": 3.4, "sweep": [100.0, -250.0], "lunge": 0.6, "track": 0.2, "low": true},
	"comboBreak": 1.6,
	"recover": {"combo": 0.25, "end": 0.55},
	"dash": {
		"cd": 6.5,
		"minDist": 5.0,
		"wind": 0.5,
		"speed": 17.0,
		"maxDist": 13.0,
		"maxT": 0.95,
		"steer": 0.5,
		"stop": 2.6,
		"cut": {"clip": "nvDashCut", "wind": 0.12, "act": 0.12, "dur": 0.95, "dmg": 22.0, "range": 3.6, "sweep": [-110.0, 110.0], "lunge": 0.6, "track": 0.05, "red": true}
	},
	"mist": {
		"cd": 17.0,
		"seal": 0.9,
		"dur": 8.5,
		"fadeIn": 1.0,
		"fadeOut": 1.4,
		"flankR": 3.0,
		"flankAngle": 105.0,
		"lurkMin": 1.2,
		"lurkMax": 3.6,
		"stepEvery": 0.42,
		"hideDist": 5.0,
		"ambushP2": 2.0,
		"strike": {"clip": "nvSweepR", "wind": 0.85, "act": 0.12, "dur": 1.55, "dmg": 24.0, "range": 3.3, "sweep": [-95.0, 85.0], "lunge": 1.2, "track": 0.4}
	},
	"clone": {
		"tint": {"primary": "#3f8fc4", "secondary": "#2a6e9e", "skin": "#8fcbe8", "hair": "#2a6a96"},
		"cd": 15.0,
		"seal": 0.7,
		"life": 11.0,
		"hp": 1.0,
		"run": 4.6,
		"walk": 1.8,
		"max": 1.0,
		"maxP2": 2.0,
		"side": 2.4,
		"attack": {"clip": "nvSweepR", "wind": 0.65, "act": 0.1, "dur": 1.35, "dmg": 11.0, "range": 3.0, "sweep": [-90.0, 80.0], "lunge": 0.8, "track": 0.35},
		"every": [1.6, 2.6]
	},
	"water": {
		"cd": 9.0,
		"minDist": 4.5,
		"seal": 1.05,
		"aimLock": 0.5,
		"dragon": {"speed": 13.0, "width": 1.3, "len": 24.0, "dmg": 24.0, "height": 2.1},
		"wave": {"speed": 8.5, "width": 6.5, "len": 18.0, "dmg": 20.0, "height": 0.55, "low": true}
	},
	"punish": {
		"hits": 4.0,
		"window": 2.2,
		"cd": 3.5,
		"strike": {"clip": "nvSweepL", "wind": 0.3, "act": 0.1, "dur": 0.85, "dmg": 16.0, "range": 3.2, "sweep": [95.0, -85.0], "lunge": 0.4, "track": 0.2}
	},
	"globalCd": 2.2
}
