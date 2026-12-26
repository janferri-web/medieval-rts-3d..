class_name TourneyRules
extends Resource
## Numeros do Torneio dos Tres Sinos. Para ajustar, abra assets/torneio/regras.tres
## no editor (ou num editor de texto): nada daqui esta repetido no codigo.

@export_group("Calendario")
@export var first_day := 5  ## dia da primeira edicao
@export var every := 3  ## dias entre uma edicao e outra
@export var open_from := 0.0  ## inicio das inscricoes (parte do dia claro)
@export var open_until := 0.916667  ## fim das inscricoes (parte do dia claro)
@export var order: Array[String] = ["kenjutsu", "corporal", "livre"]

@export_group("Economia")
@export var fee := 20  ## taxa a partir da segunda participacao
@export var prize_k: Array[float] = [0.0, 1.75, 3.5, 7.0]  ## premio = taxa x isto, por numero de vitorias

@export_group("Premios")
## Armas de arremesso por modalidade: [quartas, semifinalista, vice, campeao].
@export var kits := {
	"kenjutsu": [{}, {"kunai_pequena": 4}, {"kunai_pequena": 8}, {"kunai_classica": 6}],
	"corporal": [{}, {"shuriken_4": 5}, {"shuriken_4": 10}, {"shuriken_8": 9}],
	"livre": [{}, {"kunai_classica": 3}, {"kunai_classica": 6}, {"shuriken_gigante": 2}],
}
@export var fame: Array[int] = [1, 2, 4, 8]  ## prestigio pela colocacao
@export var fame_defend := 2  ## a mais por defender o titulo
@export var fame_steps: Array[int] = [0, 6, 16, 32, 60]  ## prestigio de cada patamar
@export var rank_coins := 0.1  ## cada patamar aumenta a bolsa nesta parte
@export var no_arm := 60  ## moedas ao campeao que ja tem todas as armas ninja

@export_group("Luta")
@export var seconds: Array[float] = [90.0, 90.0, 120.0]  ## quartas, semifinal, final
@export var golden_wear := 20.0  ## s de desempate ate a guarda comecar a gastar
@export var wear_per_second := 0.12  ## quanto da guarda se perde por segundo depois disso
@export var foe_hp := 150.0  ## vida do rival (o heroi tem 100)
@export var foe_damage := 1.0  ## parte do dano normal dos golpes do rival
@export var free_foe_hp := 165.0  ## vida do rival nas armas livres
@export var phase_soft: Array[float] = [0.8, 0.92, 1.0]  ## o rival solta o braco a cada fase
@export var start_gap := 3.5  ## m do centro ate cada lutador
@export var ring := 7.6  ## raio do circulo de luta

@export_group("Torcida")
@export var crowd_low: Array[int] = [20, 28, 36]
@export var crowd_high: Array[int] = [32, 48, 64]
@export var stars_low := 2  ## destaques com animacao propria
@export var stars_high := 4
@export var react_gap := 2.0  ## s entre reacoes comuns


func prize(wins: int) -> int:
	return roundi(fee * prize_k[clampi(wins, 0, 3)])
