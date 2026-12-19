# GERADO por lamina-godot/tools/trace-gerar-dados.mjs a partir de coroas/src/lamina/jornada/equipamento.js (BALANCO, FOLEGO). Não edite à mão:
# mude o JS e rode o gerador de novo.
extends RefCounted

static var BALANCO = {
	"referencia": {"peso": 1.15, "comprimento": 1.0, "equilibrio": 0.38},
	"preparo": [
		[0.3, 0.8],
		[0.6, 0.88],
		[1.0, 1.0],
		[1.6, 1.14],
		[2.4, 1.28],
		[4.5, 1.5],
		[7.0, 1.66]
	],
	"recuperacao": [
		[0.3, 0.74],
		[0.6, 0.85],
		[1.0, 1.0],
		[1.6, 1.2],
		[2.4, 1.38],
		[4.5, 1.62],
		[7.0, 1.85]
	],
	"folego": [
		[0.3, 0.58],
		[0.6, 0.76],
		[1.0, 1.0],
		[1.6, 1.3],
		[2.4, 1.55],
		[4.5, 1.7],
		[7.0, 1.85]
	],
	"avanco": [
		[0.3, 1.12],
		[1.0, 1.0],
		[2.4, 0.86],
		[7.0, 0.7]
	],
	"interrompe": [
		[0.3, 0.7],
		[1.0, 1.0],
		[2.4, 1.3],
		[7.0, 1.6]
	],
	"capacidade": 24.0,
	"carga": {
		"corrida": [
			[0.0, 1.0],
			[0.4, 1.0],
			[0.7, 0.97],
			[1.0, 0.93],
			[1.3, 0.85]
		],
		"aceleracao": [
			[0.0, 1.05],
			[0.4, 1.0],
			[0.7, 0.92],
			[1.0, 0.82],
			[1.3, 0.7]
		],
		"esquiva": [
			[0.0, 1.04],
			[0.4, 1.0],
			[0.7, 0.94],
			[1.0, 0.86],
			[1.3, 0.74]
		],
		"esquivaTempo": [
			[0.0, 0.96],
			[0.4, 1.0],
			[0.7, 1.05],
			[1.0, 1.12],
			[1.3, 1.22]
		],
		"folego": [
			[0.0, 1.1],
			[0.4, 1.0],
			[0.7, 0.9],
			[1.0, 0.78],
			[1.3, 0.62]
		],
		"giro": [
			[0.0, 1.05],
			[0.5, 1.0],
			[1.0, 0.85],
			[1.3, 0.75]
		]
	},
	"armaPasso": [
		[0.5, 1.03],
		[1.2, 1.0],
		[2.0, 0.95],
		[3.0, 0.88]
	]
}

static var FOLEGO = {
	"max": 100.0,
	"regen": 38.0,
	"espera": 0.55,
	"regenGuarda": 0.45,
	"exausto": 1.1,
	"golpes": {"L1": 9.0, "L2": 9.0, "L3": 10.0, "L4": 15.0, "K1": 7.0, "K": 8.0, "H": 18.0, "H2": 17.0, "HC": 28.0, "R": 14.0, "C": 10.0, "U": 12.0, "T": 18.0, "JF": 20.0, "JA": 14.0, "JG": 16.0, "P": 14.0, "especial": 30.0},
	"esquiva": 16.0,
	"abaixar": 10.0,
	"pulo": 8.0,
	"corrida": 9.0,
	"guardaPorDano": 0.8,
	"aparoPerfeito": -6.0,
	"arco": 6.0
}
