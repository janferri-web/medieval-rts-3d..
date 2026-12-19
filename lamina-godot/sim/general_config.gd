# General Silencioso — configuração (porte de coroas/src/lamina/general/config.js). Números em general_dados.gd.
extends RefCounted

const GD = preload("res://sim/general_dados.gd")


static func generalFoes() -> Dictionary:
	var n: Dictionary = GD.GENERAL
	return {
		"general": {
			"name": n.name, "model": n.model, "weapon": n.weapon, "view": "gn", "brain": "general", "hp": n.hp, "posture": n.posture, "radius": n.radius, "run": n.run, "walk": n.walk,
			"regen": n.regen, "scale": n.scale, "guard": 0.0, "evade": 0.0, "riposte": 0.0, "armor": n.armor, "poise": n.poise, "flinch": false, "boss": true, "souls": n.souls,
			"parriedT": n.parriedT, "finisherDmg": n.finisherDmg, "issenStagger": n.issenStagger, "issenCd": n.issenCd, "arrowPost": n.arrowPost, "reward": n.reward, "tint": n.tint,
			"superArmor": ["iai", "final", "leap"],
			"silent": true,
			"flashTrail": n.flash.wind + 0.45,
			"swordGuard": true,
			"arrowCut": true,
			"attacks": [],
		},
	}
