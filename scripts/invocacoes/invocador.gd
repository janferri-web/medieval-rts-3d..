class_name Invocador
extends Node
## Liga o samurai as invocacoes: confere Essencia, recarga e espaco, faz o gesto
## da mao no chao e poe a cobra em campo. Cuida tambem do botao na tela.

const REACH := [4.2, 3.5]  # ela sai do chao a esta distancia; a menor, so se faltar espaco

## Como o jogador ganha as invocacoes ainda vai ser decidido. Ate la, as tres
## cobras vem com ele; quando houver a conquista, basta esta lista
## comecar vazia (e entrar no jogo salvo).
static var known: Array[String] = ["sucuri", "mamba", "coral"]

var game: Game
var chosen := "sucuri"
var cobra: Cobra
var rest := 0.0
var rest_full := 1.0
var _waiting := false
var _keep: Array[Resource] = []  # o que ja veio do arquivo


func _ready() -> void:
	name = "Invocador"
	game.player.summon_asked.connect(ask)
	game.controls.summon_held.connect(cycle)
	_dress()


func _process(delta: float) -> void:
	rest = maxf(rest - delta, 0.0)
	var c := game.controls
	var active := is_instance_valid(cobra) and not cobra.is_queued_for_deletion()
	var show := has_any() and not game.show.running() if game.show else has_any()
	var ok: bool = game.player.essence >= float(Cobras.DATA[chosen]["cost"])
	var live: float = clampf(cobra.life / float(cobra.data["life"]), 0.0, 1.0) if active else 0.0
	if show != c.summon_visible or ok != c.summon_ready or rest > 0.0 or c.summon_cd > 0.0 or live > 0.0 or c.summon_live > 0.0:
		c.summon_visible = show
		c.summon_ready = ok
		c.summon_cd = 0.0 if active else rest
		c.summon_cd_max = rest_full
		c.summon_live = live
		c.queue_redraw()
	if active and game.show and game.show.running():
		cobra.dismiss()


func _unhandled_key_input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo and event.physical_keycode == KEY_H:
		cycle()


## Troca de cobra (segurar o botao, ou a tecla H).
func cycle() -> void:
	if known.size() < 2 or _waiting:
		return
	if is_instance_valid(cobra):
		_say("%s já está em campo" % cobra.data["name"])
		return
	chosen = known[(known.find(chosen) + 1) % known.size()]
	_dress()
	_say("Invocação: " + Cobras.DATA[chosen]["name"])
	if OS.has_feature("mobile"):
		Input.vibrate_handheld(40)


func _dress() -> void:
	var c := game.controls
	c.summon_kind = chosen
	c.summon_color = Cobras.DATA[chosen]["color"]
	c.summon_kinds = known.size()
	c.summon_index = known.find(chosen)
	c.queue_redraw()


func has_any() -> bool:
	return not known.is_empty()


func ask() -> void:
	var p := game.player
	if not has_any() or _waiting:
		return
	var d: Dictionary = Cobras.DATA[chosen]
	if game.show and game.show.running():
		return
	if is_instance_valid(cobra):
		_say("%s já está em campo" % d["name"])
	elif rest > 0.0:
		_say("Invocação recarregando: %d s" % ceili(rest))
	elif p.essence < d["cost"]:
		_say("Essência insuficiente")
	elif spot(p).is_empty():
		_say("Sem espaço para invocar aqui")
	else:
		_waiting = true
		for f in Cobras.files(chosen):  # vem do arquivo enquanto ele se abaixa
			ResourceLoader.load_threaded_request(f)
		if not p.pick_up(p.global_position + p.forward() * 0.4, true, _on_kneel, _on_touch):
			_waiting = false
		else:
			_watch()


## O gesto pode ser interrompido (golpe, esquiva): entao nada foi gasto.
func _watch() -> void:
	while _waiting and is_inside_tree() and game.player.state == Player.State.PICKUP:
		await get_tree().physics_frame
	_waiting = false


func _say(text: String) -> void:
	game.player.move_started.emit(text)


func _on_kneel() -> void:
	game.player.move_started.emit("Arte da Invocação")


func _on_touch() -> Node3D:
	if not _waiting:
		return null
	_waiting = false
	var p := game.player
	var s := spot(p)
	if s.is_empty():
		_say("Sem espaço para invocar aqui")
		return null
	var d: Dictionary = Cobras.DATA[chosen]
	_keep.clear()
	for f in Cobras.files(chosen):
		_keep.append(ResourceLoader.load_threaded_get(f))
	p.essence -= float(d["cost"])
	p.essence_changed.emit(p.essence, Player.ESSENCE_MAX)
	rest_full = float(d["rest"])
	rest = rest_full
	FxBurst.spawn(game, "glint", p.global_position + p.forward() * 0.4 + Vector3.UP * 0.15, Color(0.95, 0.85, 0.55), 2.2)
	cobra = Cobra.summon(game, chosen, p, s["at"], Vector3(sin(s["face"]), 0, cos(s["face"])), game.encounters.nav if game.encounters else null)
	game.rig.giant = cobra
	cobra.shook.connect(func(a: float) -> void: game.rig.add_shake(a))
	cobra.called.connect(_say)
	cobra.landed.connect(func(_t: Node, _p: float) -> void: game.hits += 1)
	cobra.gone.connect(func() -> void:
		cobra = null
		_keep.clear())
	if OS.has_feature("mobile"):
		Input.vibrate_handheld(120)
	return null


## Um lugar aberto perto do samurai para ela sair: a frente dele, ou em volta;
## primeiro os planos. "face" e para onde ela sai: a briga, se houver caminho.
static func spot(p: Player) -> Dictionary:
	var space := p.get_world_3d().direct_space_state
	var ray := func(a: Vector3, b: Vector3) -> Dictionary:
		return space.intersect_ray(PhysicsRayQueryParameters3D.create(a, b, 1))
	var eye := p.global_position + Vector3.UP * 1.0
	for reach: float in REACH:
		for steep: bool in [false, true]:
			for turn: float in [0.0, 0.6, -0.6, 1.2, -1.2, 1.9, -1.9, PI]:
				var a := p.facing + turn
				var f := Vector3(sin(a), 0, cos(a))
				var s := Vector3.UP.cross(f)
				if not ray.call(eye, eye + f * (reach + 1.3)).is_empty() or not ray.call(eye + s * 0.8, eye + s * 0.8 + f * (reach + 0.6)).is_empty() \
						or not ray.call(eye - s * 0.8, eye - s * 0.8 + f * (reach + 0.6)).is_empty():
					continue
				var h: Dictionary = ray.call(eye + f * reach + Vector3.UP * 0.8, eye + f * reach + Vector3.DOWN * 3.0)
				if h.is_empty() or absf(h["position"].y - p.global_position.y) > (1.4 if steep else 0.6) or (h["normal"] as Vector3).y < (0.75 if steep else 0.95):
					continue
				var at: Vector3 = h["position"]
				if not ray.call(at + Vector3.UP * 0.4, at + Vector3.UP * 6.8).is_empty():
					continue  # teto baixo
				var y := p.water_level(at)
				if not is_nan(y) and y > at.y + 0.6:
					continue
				return {"at": at, "face": _way_out(p, at, a, ray)}
	return {}


## Ela mergulha uns metros para a frente ao sair: tem que haver chao ate la, senao
## cai do cais (e, voltando para junto dele, cairia de novo sem parar).
static func _landing(at: Vector3, f: Vector3, ray: Callable) -> bool:
	if not ray.call(at + Vector3.UP * 1.2, at + Vector3.UP * 1.2 + f * 4.5).is_empty():
		return false
	for d: float in [2.0, 3.5, 5.0]:
		if ray.call(at + f * d + Vector3.UP * 1.2, at + f * d + Vector3.DOWN * 1.8).is_empty():
			return false
	return true


static func _way_out(p: Player, at: Vector3, face: float, ray: Callable) -> float:
	var best := _toward(p, at, face, ray)
	if _landing(at, Vector3(sin(best), 0, cos(best)), ray):
		return best
	var away := atan2(p.global_position.x - at.x, p.global_position.z - at.z)
	for turn: float in [0.5, -0.5, 1.0, -1.0, 1.6, -1.6, 2.2, -2.2, PI]:
		var a := best + turn
		if absf(wrapf(a - away, -PI, PI)) > 0.6 and _landing(at, Vector3(sin(a), 0, cos(a)), ray):
			return a
	return best


## Para onde ela gostaria de sair: a briga, se houver uma por perto.
static func _toward(p: Player, at: Vector3, face: float, ray: Callable) -> float:
	var foe: Node3D = null
	for e: Variant in p.targets:
		if Cobra.fair(e) and (foe == null or e.global_position.distance_to(at) < foe.global_position.distance_to(at)):
			foe = e
	if foe and foe.global_position.distance_to(at) < Cobra.SEE:
		var d := foe.global_position - at
		var want := atan2(d.x, d.z)
		var away := atan2(p.global_position.x - at.x, p.global_position.z - at.z)
		# nunca por cima do samurai
		if absf(wrapf(want - away, -PI, PI)) < 0.8:
			want = away + (0.8 if wrapf(want - away, -PI, PI) >= 0.0 else -0.8)
		for turn: float in [0.0, 0.5, -0.5]:
			var f := Vector3(sin(want + turn), 0, cos(want + turn))
			if ray.call(at + Vector3.UP * 1.2, at + Vector3.UP * 1.2 + f * 6.6).is_empty():
				return want + turn
	return face
