# GERADO por lamina-godot/tools/trace-gerar-dados.mjs a partir de coroas/src/lamina/dunas/config.js. Não edite à mão:
# mude o JS e rode o gerador de novo.
extends RefCounted

static var DUNAS = {
	"name": "Guardião das Dunas",
	"model": "pirata_saqueador",
	"tint": {"primary": "#7c3a22", "secondary": "#c8a066", "skin": "#d8b08a", "hair": "#7a2c1a"},
	"hp": 1000.0,
	"posture": 520.0,
	"radius": 0.5,
	"scale": 1.04,
	"walk": 1.5,
	"glide": 6.5,
	"regen": 16.0,
	"armor": 0.5,
	"poise": true,
	"souls": 10.0,
	"finisherDmg": 0.15,
	"issenStagger": 0.4,
	"issenCd": 10.0,
	"arrowPost": 0.5,
	"reward": {"souls": 14.0, "heal": 1.0, "focus": 3.0},
	"think": {"ring": 5.5, "near": 3.6, "far": 6.5, "every": [0.5, 1.0], "everyNear": [0.2, 0.45], "firstDelay": 1.2},
	"intro": 1.6,
	"globalCd": 1.2,
	"lowHp": {"at": 0.5, "cdK": 0.75},
	"guard": {
		"max": 100.0,
		"regen": 14.0,
		"delay": 1.6,
		"breakT": 4.0,
		"refill": 0.7,
		"cost": {"light": 25.0, "heavy": 48.0, "kick": 40.0, "arrow": 11.0, "strongArrow": 28.0}
	},
	"surge": {"cd": 1.0, "any": 0.3, "wind": 0.28, "recover": 0.55, "speed": 12.5, "width": 1.7, "height": 1.35, "len": 18.0, "dmg": 7.0, "turn": 45.0, "trackUntil": 5.0},
	"shield": {"cd": 12.0, "form": 0.4, "hold": 0.8, "fall": 0.35, "recover": 1.0, "arc": 130.0, "dist": 1.45, "height": 2.3, "trigger": 3.8, "arrowChance": 0.45},
	"blast": {"cd": 5.5, "minDist": 6.0, "wind": 0.9, "gap": 0.25, "recover": 1.0, "speed": 14.0, "radius": 0.3, "spread": 0.55, "dmg": 12.0, "range": 26.0},
	"coffin": {"cd": 10.0, "minDist": 5.5, "maxDist": 13.0, "wind": 1.0, "speed": 10.0, "track": 2.2, "close": 0.4, "catchR": 1.15, "wrap": 0.55, "pause": 0.75, "crush": 0.5, "dmg": 40.0, "recover": 1.5, "missRecover": 1.1},
	"tsunami": {"cd": 15.0, "minDist": 6.5, "wind": 1.8, "recover": 2.0, "width": 9.0, "speed": 6.5, "len": 22.0, "height": 2.4, "depth": 1.6, "dmg": 30.0},
	"clone": {
		"cd": 14.0,
		"form": 1.0,
		"life": 14.0,
		"hp": 1.0,
		"run": 3.8,
		"walk": 1.6,
		"side": 1.8,
		"slide": 5.0,
		"tint": {"primary": "#a8834e", "secondary": "#c9a46c", "skin": "#cfae7c", "hair": "#9c7444"},
		"attack": {"clip": "duCloneStrike", "wind": 0.7, "act": 0.12, "dur": 1.4, "dmg": 12.0, "range": 2.4, "sweep": [-60.0, 50.0], "lunge": 0.6, "track": 0.4},
		"every": [1.6, 2.6]
	}
}
