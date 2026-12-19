# Robô que joga Lâmina (porte de coroas/src/lamina/bot.js): usado nos testes e em demonstrações.
# Apara golpes comuns no instante certo, esquiva os vermelhos, executa quem tem a postura quebrada,
# cura quando está mal e usa chute/forte contra quem tem armadura.
#
# Uso: var b = preload("res://sim/bot.gd").new(); var inp = b.jogar(w)       # um robô por partida
# (o JS guarda `bot.n` e `bot.blocking` na própria função; aqui ficam na instância).
extends RefCounted

const U = preload("res://sim/util.gd")
const Sim = preload("res://sim/sim.gd")

var n: int = 0
var blocking: bool = false


func _with(inp: Dictionary, o: Dictionary) -> Dictionary:
	for k in o:
		inp[k] = o[k]
	return inp


func _block(inp: Dictionary) -> Dictionary:
	var first := not blocking
	blocking = true
	return _with(inp, {"block": true, "blockPressed": first})


## Uma decisão por quadro. `lista` (opcional) restringe os inimigos considerados.
func jogar(w, lista = null) -> Dictionary:
	var p = w.player
	var inp := Sim.emptyInput()
	var foes := []
	for a in (lista if lista is Array else w.actors):
		if a.team == "enemy" and a.alive and a.state != "enter":
			foes.append(a)
	if foes.is_empty() or not p.alive:
		return inp
	var near = foes[0]
	for e in foes:
		if U.hypot(e.x - p.x, e.z - p.z) < U.hypot(near.x - p.x, near.z - p.z):
			near = e
	var dN := U.hypot(near.x - p.x, near.z - p.z)
	# ameaça iminente
	for e in foes:
		if e.state != "attack" or e.get("move") == null or e.hitDone.has(-1):
			continue
		var tti: float = (e.move.hit - e.moveT) / (w.slow.scale if w.slow.t > 0.0 else 1.0)
		var d := U.hypot(e.x - p.x, e.z - p.z)
		if d > e.move.range + 1.6:
			continue
		if e.move.get("red"):
			if tti < 0.2 and p.state != "dodge":
				var ax: float = p.x - e.x
				var az: float = p.z - e.z
				var l := U.hypot(ax, az)
				if l == 0.0:
					l = 1.0
				return _with(inp, {"dodge": true, "mx": -az / l, "mz": ax / l})
		elif tti < 0.13:
			return _block(inp)
	# onda de areia rente ao chão vindo na direção dele: rola de lado (erra uma em cada três)
	var sand = w.get("sand")
	if sand != null:
		for s in sand.waves:
			if s.get("kind") != "surge" or int(s.id) % 3 == 0 or p.state == "dodge":
				continue
			var dx: float = p.x - s.x
			var dz: float = p.z - s.z
			var l := U.hypot(dx, dz)
			if l == 0.0:
				l = 1.0
			if l < 2.2 and (dx * sin(s.yaw) + dz * cos(s.yaw)) / l > 0.5:
				return _with(inp, {"dodge": true, "mx": -cos(s.yaw), "mz": sin(s.yaw)})
	# general: saque que atravessa → esquiva de lado (erra um em cada quatro); salto com corte → defende
	for e in foes:
		var k = e.get("iai")
		if k != null and p.state != "dodge":
			var d := U.hypot(e.x - p.x, e.z - p.z)
			var soon: bool = (k.phase == "wind" and k.windT - e.st < 0.12 and k.i == 0) or (k.phase == "turn" and k.turnT - e.st < 0.1) or (k.phase == "dash" and not k.checked and d < 4.0)
			if soon and (int(e.id) + int(k.i) + int(floor(w.t))) % 4 != 0:
				var ax: float = p.x - e.x
				var az: float = p.z - e.z
				var l := U.hypot(ax, az)
				if l == 0.0:
					l = 1.0
				return _with(inp, {"dodge": true, "mx": -az / l, "mz": ax / l})
		var lp = e.get("leap")
		if lp != null and not lp.back and lp.phase == "air" and lp.air - e.st < 0.14 and U.hypot(e.x - p.x, e.z - p.z) < 4.0:
			return _block(inp)
	var gw = w.get("gnWaves")
	if gw != null:
		for s in gw:
			var dx: float = p.x - s.x
			var dz: float = p.z - s.z
			var l := U.hypot(dx, dz)
			if l == 0.0:
				l = 1.0
			if l < 3.2 and (dx * sin(s.yaw) + dz * cos(s.yaw)) / l > 0.4:
				return _block(inp)
	blocking = false
	var broken = null
	for e in foes:
		if e.state == "broken":
			broken = e
			break
	if broken != null and U.hypot(broken.x - p.x, broken.z - p.z) < 2.6:
		return _with(inp, {"light": true})
	if p.hp < p.maxHp * 0.45 and p.focus >= 1.0 and dN > 3.0:
		return _with(inp, {"heal": true})
	var tgt = broken if broken != null else near
	var d := U.hypot(tgt.x - p.x, tgt.z - p.z)
	if d > 2.4:
		return _with(inp, {"mx": (tgt.x - p.x) / d, "mz": (tgt.z - p.z) / d, "sprint": d > 7.0})
	n += 1
	if n % 7:
		return inp
	if tgt.F.get("armor", 0.0) >= 1.0:
		return _with(inp, {("kick" if n % 21 == 0 else "heavy"): true})
	return _with(inp, {("kick" if n % 35 == 0 else "light"): true})
