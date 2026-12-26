extends SceneTree
## O mestre nunca perde: jogadores de varios niveis lutam com os botoes de
## verdade, e ele vence todos. Quem luta bem ganha estrelas mesmo caindo.
## Uso: godot --headless --fixed-fps 60 -s res://tests/mestre_luta_test.gd -- [jogador] [maos|espada] [lutas]
## jogador: parado | fujao | fraco | bom | otimo | invencivel (sem nada: todos)

const FIGHTS := {"parado": [0, 0], "fujao": [0, 1], "fraco": [0, 2], "bom": [1, 3], "otimo": [2, 3], "invencivel": [2, 3]}
const LONGEST := 125.0  # HOLD + END, a queda e a volta

var g: Game
var p: Player
var fails := 0
var got := -1


func check(ok: bool, msg: String) -> void:
	print(("ok    " if ok else "FALHA ") + msg)
	fails += 0 if ok else 1


func _initialize() -> void:
	run()


func tap(b: String) -> void:
	g.controls.press(b)
	g.controls.release(b)


## Um quadro do jogador. skill = chance de responder bem a cada golpe dele.
func play(who: String, i: int, mem: Dictionary) -> void:
	var c := g.controls
	var foe := g.training.foe
	if who == "parado":
		return
	if who == "fujao":
		c.move = Vector2.from_angle(i * 0.02)
		return
	if who == "invencivel":  # pior caso: nunca apanha e acerta golpes enormes
		p.safe = true
		if i % 20 == 0:
			foe.hit(foe.global_position - p.global_position, 5.0)
		return
	var skill: float = {"fraco": 0.0, "bom": 0.6, "otimo": 0.92}[who]
	if foe.state == Enemy.State.ATTACK and skill > 0.0:
		if mem.get("id", "") != foe.attack_id or foe.state_time < 0.05:
			if mem.get("id", "") != foe.attack_id or not mem.get("new", false):
				mem["answer"] = randf() < skill
			mem["id"] = foe.attack_id
			mem["new"] = true
		if mem.get("answer", false):
			var w: float = foe.windows[0][0] if not foe.windows.is_empty() else 0.0
			var t: float = foe.samurai.anim.current_animation_position
			if w - t < 0.18 and not c.held.has("circle"):
				c.press("circle")
			return
	mem["new"] = false
	if c.held.has("circle"):
		c.release("circle")
	if i % (16 if who == "otimo" else 24) == 0:
		tap("triangle" if randf() < 0.25 else "square")


func fight(who: String, armed: bool) -> void:
	var t := g.training
	var c := g.controls
	p.wield(Arms.BOKKEN if armed else Arms.HANDS)
	got = -1
	t.start("luta", g.villagers["mestre"])
	while not t.running() or t.busy:
		await physics_frame
	p.safe = false
	var foe := t.foe
	var low := 1.0
	var i := 0
	var mem := {}
	var merit := 0
	var left := 0.0
	while t.running() and i < LONGEST * 60:
		if not t.busy and not t.over:
			play(who, i, mem)
			left = p.hp
		elif c.held.has("circle"):
			c.release("circle")
		if is_instance_valid(foe):
			low = minf(low, foe.hp / foe.max_hp)
		merit = t.stars() if t.running() else merit
		i += 1
		await physics_frame
	p.safe = false
	c.move = Vector2.ZERO
	var tag := "%s, %s" % [who, "espada" if armed else "maos"]
	print("      %s: %.0f s, mestre com %d%%, %d estrelas (acertos %.1f, defesas %.1f), vida %d" % [tag, i / 60.0, low * 100, got, t.strikes, t.defense, left])
	check(not t.running(), tag + ": a luta acaba")
	check(low >= Enemy.FLOOR - 0.001, tag + ": o mestre nao cai")
	check(got >= FIGHTS[who][0] and got <= FIGHTS[who][1], "%s: estrelas de acordo (%d)" % [tag, got])
	while g.folk.talking() or paused or i < 0:
		g.folk.close()
		await process_frame
	for k in 90:
		if g.folk.talking():
			g.folk.close()
		await physics_frame


func run() -> void:
	var a := OS.get_cmdline_user_args()
	seed(7)
	Game.fresh()
	Game.map = "abrigo"
	g = load("res://scenes/main.tscn").instantiate()
	root.add_child(g)
	for i in 30:
		await physics_frame
	p = g.player
	Arms.owned.append(Arms.BOKKEN)
	Styles.learned.append("espada")
	g.training.ended.connect(func(_id: String, s: int): got = s)
	for who: String in ([a[0]] if a.size() > 0 else FIGHTS.keys()):
		for armed: bool in ([a[1] == "espada"] if a.size() > 1 else [false, true]):
			for n in (int(a[2]) if a.size() > 2 else 1):
				await fight(who, armed)
	print("mestre_luta_test: %d falhas" % fails)
	quit(1 if fails else 0)
