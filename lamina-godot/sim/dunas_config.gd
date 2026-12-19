# Guardião das Dunas — configuração (porte de coroas/src/lamina/dunas/config.js). Números em dunas_dados.gd.
extends RefCounted

const DD = preload("res://sim/dunas_dados.gd")


static func dunasFoes() -> Dictionary:
	var n: Dictionary = DD.DUNAS
	return {
		"dunas": {
			"name": n.name, "model": n.model, "view": "du", "brain": "dunas", "hp": n.hp, "posture": n.posture, "radius": n.radius, "run": n.glide, "walk": n.walk,
			"regen": n.regen, "scale": n.scale, "guard": 0.0, "evade": 0.0, "riposte": 0.0, "armor": n.armor, "poise": n.poise, "flinch": false, "boss": true, "souls": n.souls,
			"finisherDmg": n.finisherDmg, "issenStagger": n.issenStagger, "issenCd": n.issenCd, "arrowPost": n.arrowPost, "reward": n.reward, "tint": n.tint,
			"superArmor": ["shield", "blast", "coffin", "tsunami", "conjure", "surge"],
			"autoGuard": true,
			"attacks": [],
		},
		"dunasClone": {
			"name": "Clone de Areia", "model": n.model, "view": "du", "brain": "sandClone", "clone": true, "cloneKind": "sand", "hp": n.clone.hp, "posture": 999.0,
			"radius": n.radius, "run": n.clone.run, "walk": n.clone.walk, "regen": 0.0, "scale": n.scale, "guard": 0.0, "evade": 0.0, "riposte": 0.0, "armor": 0.0, "flinch": true,
			"souls": 0.0, "tint": n.clone.tint, "attacks": [],
		},
	}
