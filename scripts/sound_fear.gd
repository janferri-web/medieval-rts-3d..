class_name SoundFear
extends RefCounted
## Regras de justica do terror: quando um detalhe inquietante pode tocar.
## So decide; nao cria inimigos, nao mexe no tempo nem na camera.
## Uma instancia por sessao de mapa. O tempo e o de jogo (nao conta pausa).
## Adaptado de referencia/diretor.gd do pacote Val Cinerea.

## Detalhes que cada lugar pode ter. Bosque e subida ficam sem nenhum, para a
## emboscada e o canto da Dama falarem sozinhos; a ponte e descanso.
const DETAILS := {
	"estrada": ["fence"], "pasto": ["barn"], "aldeia": ["wing", "door"], "lago": ["pier_reply"],
	"bosque": [], "capela": ["chapel_reply", "ghost"], "ponte": [], "subida": [], "castelo": [],
}
const LIMIT := 3  # detalhes por sessao
const CHANCE := 0.45

var rng := RandomNumberGenerator.new()
var place := ""
var visit := 0
var next_quiet := 0.0
var next_shock := 0.0
var used := {}  # lugar -> ja teve o seu detalhe
var seen := {}  # detalhe -> ja foi sorteado (uma vez so)
var spent := 0
var shock_played := false
var reduced := false
var phase_two := false


func _init(seed_value := -1) -> void:
	if seed_value < 0:
		rng.randomize()
	else:
		rng.seed = seed_value


## Entrou num lugar. O numero devolvido vale so enquanto ele nao sair.
func enter(id: String) -> int:
	if id != place:
		place = id
		visit += 1
	return visit


func after_battle(now: float) -> void:
	next_quiet = maxf(next_quiet, now + 15.0)


func respawn(now: float) -> void:
	visit += 1
	phase_two = false
	next_quiet = maxf(next_quiet, now + 25.0)
	next_shock = maxf(next_shock, now + 35.0)


## Uma chamada por oportunidade real (parou no pier, passou pela cerca).
func try_detail(id: String, now: float, token: int, safe: bool, chance := CHANCE) -> bool:
	if reduced or not safe or token != visit or now < next_quiet or spent >= LIMIT:
		return false
	if id not in DETAILS.get(place, []) or used.has(place) or seen.has(id):
		return false
	seen[id] = true
	if rng.randf() >= chance:
		return false
	used[place] = true
	spent += 1
	next_quiet = now + rng.randf_range(45.0, 80.0)
	next_shock = maxf(next_shock, now + 22.0)
	return true


## A emboscada se revelou. Diz so se o susto toca; o aviso do inimigo toca sempre.
func reveal_ambush(now: float) -> bool:
	if shock_played:
		return false
	shock_played = true
	next_quiet = maxf(next_quiet, now + 55.0)
	return not reduced and now >= next_shock


func begin_duel() -> void:
	phase_two = false


## Furia da Dama: uma vez por luta, mesmo que o golpe pule de 55% para 42%.
func try_fury(health: float) -> bool:
	if phase_two or health > 0.5 or health <= 0.0:
		return false
	phase_two = true
	return true
