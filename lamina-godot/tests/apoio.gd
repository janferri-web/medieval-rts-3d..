# Apoio dos testes da simulação: mundo de teste, laço de passos, entradas e verificações.
# Cada teste é um método `test_*` de um script tests/test_*.gd que recebe este objeto e devolve true
# ao terminar (um erro de execução no GDScript aborta a função e devolve null: o executor conta como falha).
extends RefCounted

const Sim = preload("res://sim/sim.gd")
const DT := 1.0 / 60.0

var sim = Sim.new()
var falhas: Array = []
var nome_atual := ""


## Registra uma falha se `cond` for falso.
func ok(cond, msg: String) -> bool:
	if not cond:
		falhas.append(nome_atual + ": " + msg)
		printerr("    FALHOU: ", msg)
	return bool(cond)


func log(msg: String) -> void:
	print("    ", msg)


## Mundo sem ondas, com inimigos postos à mão na frente do jogador (como `sandbox` de coroas/test/duelo.js).
func sandbox(foes: Array, opts: Dictionary = {}) -> Dictionary:
	var w = sim.createWorld({"seed": opts.get("seed", 3), "difficulty": opts.get("difficulty", "normal"), "waves": [{"name": "teste", "foes": foes}]})
	w.waveT = 0.0
	sim.step(w, DT)
	var p = w.player
	p.x = 0.0
	p.z = 0.0
	p.yaw = 0.0
	var i := 0
	for e in w.actors:
		if e.team != "enemy":
			continue
		e.x = (i - (foes.size() - 1) / 2.0) * 1.6
		e.z = opts.get("dist", 2.2)
		e.yaw = PI
		e.state = "circle"
		e.cooldown = 99.0
		i += 1
	return w


func inimigo(w):
	for a in w.actors:
		if a.team == "enemy":
			return a
	return null


func press(k: String, extra: Dictionary = {}) -> Dictionary:
	var i := Sim.emptyInput()
	i[k] = true
	for x in extra:
		i[x] = extra[x]
	return i


## Roda `secs` segundos chamando fn(w, i) -> entrada; devolve os eventos com o tempo (`t`).
func run(w, secs: float, fn = null) -> Array:
	var n := int(round(secs / DT))
	var evs := []
	for i in n:
		var inp = fn.call(w, i) if fn != null else Sim.emptyInput()
		sim.step(w, DT, inp)
		for e in w.events:
			var c: Dictionary = e.duplicate()
			c.t = w.t
			evs.append(c)
		if w.state != "play":
			break
	return evs


static func de_tipo(evs: Array, tipo: String) -> Array:
	var out := []
	for e in evs:
		if e.type == tipo:
			out.append(e)
	return out


static func conta(evs: Array) -> Dictionary:
	var c := {}
	for e in evs:
		c[e.type] = c.get(e.type, 0) + 1
	return c
