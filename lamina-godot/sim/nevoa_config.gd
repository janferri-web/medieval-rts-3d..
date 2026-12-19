# Espadachim da Névoa — configuração (porte de coroas/src/lamina/nevoa/config.js). Os números ficam em
# nevoa_dados.gd (gerado do JS); aqui ficam moveDef e as definições de inimigo (FOES).
extends RefCounted

const ND = preload("res://sim/nevoa_dados.gd")


static func N() -> Dictionary:
	return ND.NEVOA


## Definições de inimigo que o resto do jogo entende (FOES).
static func nevoaFoes() -> Dictionary:
	var n: Dictionary = ND.NEVOA
	return {
		"nevoa": {
			"name": n.name, "model": n.model, "weapon": n.weapon, "brain": "nevoa", "hp": n.hp, "posture": n.posture, "radius": n.radius, "run": n.run, "walk": n.walk,
			"regen": n.regen, "scale": n.scale, "guard": n.guard, "evade": n.evade, "riposte": n.riposte, "armor": n.armor, "flinch": false, "boss": true,
			"souls": n.souls, "poise": n.poise, "finisherDmg": n.finisherDmg, "issenStagger": n.issenStagger, "issenCd": n.issenCd, "arrowPost": n.arrowPost, "arrowShield": true, "reward": n.reward, "tint": n.tint,
			"attacks": [moveDef(n.combo[1])],
		},
		"nevoaClone": {
			"name": "Clone de Água", "model": n.model, "weapon": n.weapon, "brain": "clone", "clone": true, "hp": n.clone.hp, "posture": 999.0, "radius": n.radius,
			"run": n.clone.run, "walk": n.clone.walk, "regen": 0.0, "scale": n.scale, "guard": 0.0, "evade": 0.0, "riposte": 0.0, "armor": 0.0, "flinch": true, "souls": 0.0, "tint": n.clone.tint,
			"attacks": [moveDef(n.clone.attack)],
		},
	}


## Golpe da configuração → movimento da simulação (hit = início da janela ativa).
static func moveDef(a: Dictionary, speed: float = 1.0) -> Dictionary:
	var wind: float = a.wind * speed
	var m := a.duplicate()
	m.hit = wind
	m.hitEnd = wind + a.act
	m.dur = maxf(wind + a.act + 0.05, a.dur * speed)
	m.track = a.track * speed
	m.arc = absf(a.sweep[1] - a.sweep[0])
	m.lungeT = [maxf(0.0, wind - 0.3), wind + a.act * 0.5]
	return m
