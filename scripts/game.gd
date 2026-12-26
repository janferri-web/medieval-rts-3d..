class_name Game
extends Node3D
## O jogo: Val Cinerea a noite, com inimigos em grupos e a Dama no castelo.
## Joystick esquerdo move; □ ataque leve, △ ataque forte, ✕ pular, ○ esquivar/defender.

static var door := ""  # porta por onde se chega ao mapa ("" = comeco)
static var carry: Dictionary = {}  # o que o jogador leva de um mapa para o outro
static var hour := 15.6  # hora do dia (0 a 24); vale em Rocca Bellavalle
static var day := 1  # dia desta partida
static var hold_clock := false  # sessao de torneio: o calendario espera
## Desta partida, em todos os mapas (vai para o jogo salvo).
static var party := ""  # qual partida e esta: para nao salvar por cima de outra sem avisar
static var taken := {}  # mapa -> {achado recolhido: true}
static var boss_down := false  # a Dama ja caiu
static var checkpoint := 0  # ponto de volta de Val Cinerea
static var played := 0.0  # segundos de jogo
static var saved_at := 0.0  # `played` no ultimo salvamento
static var auto := false  # salva sozinho: so na aventura de verdade, nao nas entradas de teste
static var map := ""  # "" = Val Cinerea; "pedras" = Vale das Pedras Altas; "abrigo" = Rocca Bellavalle; "caverna" = Caverna das Profundezas
var valley: Valley
var firm := Vector3.ZERO  # ultimo chao em que pisou: e onde o jogo salvo recomeca
var encounters: Encounters  # inimigos do mapa
var shades: Sombras  # mancha nos pes de quem esta longe
var sound: SoundDirector
var zone := ""
var safe_pos := Vector3.ZERO  # ultimo lugar firme (para voltar se cair na agua)
var safe_time := 0.0
var sinking := false
var loots: Array[Loot] = []
var near_loot: Loot
var near_horse: Horse
var near_act := Callable()  # o que a mao faz aqui: dormir, interrogar
var mission: NightHunt  # a historia em Rocca Bellavalle
var fauna: Fauna  # os animais da mata
var wanted: WantedScene  # Livro dos Procurados
var smithy: Smithy  # a forja, onde houver uma
var keepers: Array[Node3D] = []  # quem compra e vende (Smithy, Merchant)
var villagers := {}  # papel -> Villager
var training: Training
var show: TourneyShow  # o torneio na arena
var bag: Button  # abre o inventario
var folk: Folk
var hunt: Hunt
var near_folk: Villager
var town: Town  # moradores e figurantes de Rocca Bellavalle
var near_keeper: Node3D
## A tela da loja em uso: balcao comum ou provador. So existe depois de aberta
## (sao muitas imagens) e e solta um tempo depois de fechar.
var shop: ShopMenu:
	get:
		if not is_instance_valid(_till):
			_till = _shop_for(null)
		return _till
var _till: ShopMenu
var _shop_idle := 0.0
var coin_l: Label  # so aparece quando ganha moedas
var coin_time := 0.0
var coin_box: HBoxContainer
var lit_loot: Loot  # o que esta brilhando mais
var room := ""  # comodo onde o samurai esta
var remedies := 1
const AUTO_EVERY := 60.0  # s de jogo entre um salvamento automatico e outro
const AUTO_FIRST := 5.0  # logo que chega a um mapa
const AUTO_RETRY := 1.0  # no meio de uma luta: tenta de novo ate dar
var auto_left := AUTO_FIRST
var opened := false  # o mapa terminou de montar
var saved_l: Label  # "Jogo salvo", discreto, no canto
## Ervas medicinais e armas caidas ao ar livre: (x, z), sempre perto do caminho.
const HERBS := [Vector2(-7, 22), Vector2(15, 50), Vector2(-9, 80), Vector2(17, 113), Vector2(-56, 99), Vector2(-70, 113),
	Vector2(27, 141), Vector2(19, 170), Vector2(66, 173), Vector2(4, 206), Vector2(-6, 251), Vector2(-13, 283)]
const DROPPED := [[Vector2(4, 44), "kunai_classica", 2], [Vector2(-29, 121), "shuriken_4", 3], [Vector2(40, 146), "kunai_pequena", 3], [Vector2(5, 262), "shuriken_8", 6]]
const REMEDY_MAX := 5
const REMEDY_HEAL := 45.0
var fps_label: Label
var fps_time := 0.0
var leaving := false
var wet := 0.0  # 1 = camera embaixo d'agua
var swam := false
var meter: Meter
var black: ColorRect
var enemies: Array = []
var targets: Array = []  # tudo que o jogador pode acertar (mesma lista e passada adiante)
var kills := 0
var respawn_time := -1.0
var hp_fill: ColorRect
var hp_back: ColorRect
var ess_fill: ColorRect  # Essencia (tecnicas elementais)
var breath_holder: Control
var horse_holder: Control
var horse_fill: ColorRect
var breath_fill: ColorRect
var underwater: ColorRect
var course: ParkourCourse  # so no Modo Teste
var boss_box: VBoxContainer
var boss_fill: ColorRect
var center_label: Label
var center_fade := 0.0
var player: Player
var hud: CanvasLayer
var rig: CameraRig
var controls: TouchControls
var hits := 0
var help: Label
var help_time := 9.0
var stone_k := 0.0  # pedra do templo perto da camera
var inv_panel: Inventory
var life: VillageLife  # cavalos e peixes de Rocca Bellavalle

## O terceiro campo e o que precisa ter aprendido com o mestre.
const MOVES := [
	["Botão das setas", "Troca: mãos, arma ou arco (o que você já aprendeu)", "arco"],
	["□", "Ataque leve. Toque no ritmo para fazer a sequência"],
	["△", "Ataque forte. No ritmo com o □ sai outro golpe"],
	["Correndo + □", "Ataque avançando"],
	["Parado + ○", "Defesa (segure). Na hora certa: apara o golpe!"],
	["Depois de aparar + □", "Contra-ataque (dano em dobro)"],
	["Parado + ○ (golpe por trás)", "Contragolpe Giratório: na hora certa gira e apara"],
	["Andando + ○", "Esquiva (rolamento); corta o fim de um ataque"],
	["Disparando + ○", "Deslize"],
	["✕", "Pular. Segurar: pulo alto. Dois toques: pulo duplo"],
	["Disparando + ✕", "Pulo acrobático"],
	["No ar + □", "Voadora"],
	["Segurar □ (arco)", "Puxa a corda; solte para atirar", "arco"],
	["□ □ △ (espada)", "Finalizador com o ombro", "espada"],
	["△ △ △ (espada)", "Combo pesado", "espada"],
	["Segurar △ (com arma)", "Concentra energia; solte para o corte de energia", "energia"],
	["Segurar □ (espada)", "Corte Circular: gira e acerta todos em volta", "energia"],
	["No ar + □ (com arma)", "Queda do Oni: golpe do alto com onda de choque", "energia"],
	["Botão ✦ (arma equipada)", "Arremessa kunai/shuriken. Equipe no Inventário"],
	["Botão de vento", "Kamaitachi: corte que solta uma lâmina de vento à distância", "vento"],
	["Botão do tornado", "Estilo Vento — Ciclone da Garça: ciclone que puxa, levanta e arremessa (40% de Essência, recarga 12 s)", "vento"],
]


## Partida nova: tudo do zero.
static func fresh() -> void:
	map = ""
	door = ""
	carry = {}
	hour = 15.6
	day = 1
	hold_clock = false
	party = "%d_%d" % [int(Time.get_unix_time_from_system()), randi()]
	taken = {}
	boss_down = false
	checkpoint = 0
	played = 0.0
	saved_at = 0.0
	auto = false
	Arms.start()
	Styles.start()
	Materials.reset()
	Purse.reset()
	Wardrobe.reset()
	Story.reset()
	Quests.start()
	Neighbors.reset()
	Wanted.reset()
	Tourney.reset()
	FaunaLog.reset()


## Anda (ou pula) para a hora h; passar da meia-noite, ou voltar no relogio, e
## chegar ao dia seguinte.
static func pass_time(h: float) -> void:
	if h >= 24.0 or h < hour:
		day += 1
		hour = fposmod(h, 24.0)
		Tourney.new_day()
	else:
		hour = h


## O que vai junto para o outro mapa.
func luggage() -> Dictionary:
	return {"ammo": player.ammo, "essence": player.essence, "hp": player.hp, "remedies": remedies, "equipped": player.equipped}


## Por que nao da para salvar agora ("" = da).
func save_block() -> String:
	if valley == null:
		return "No Modo Teste não se salva o jogo."
	if player.is_dead() or respawn_time > 0.0 or sinking or leaving:
		return "Espere o samurai se levantar para salvar."
	if Story.fighting():
		return "Não dá para salvar no meio de uma luta."
	if training.running():
		return "Termine o treino para salvar."
	if show and show.running():
		return "O torneio já salva sozinho a cada resultado."
	for e: Enemy in enemies:
		if is_instance_valid(e) and not e.is_dead() and e.is_fighting() and e.global_position.distance_to(player.global_position) < 30.0:
			return "Não dá para salvar no meio de uma luta."
	if fauna and fauna.hostile_near():
		return "Afaste-se do animal para salvar."
	return ""


func save_game() -> bool:
	if save_block() != "":
		return false
	if not SaveGame.write(snapshot()):
		return false
	saved_at = played
	auto_left = AUTO_EVERY
	return true


## Salva sozinho, se este for um bom momento. Alem do que ja impede o botao de
## salvar, espera a tela escura (sono, viagem, cena) terminar.
func autosave() -> bool:
	if not auto or not opened or black.color.a > 0.0 or save_block() != "":
		return false
	return save_game()


func _auto_step(delta: float) -> void:
	auto_left -= delta
	if not auto or auto_left > 0.0:
		return
	auto_left = AUTO_RETRY
	if black.color.a > 0.0 or save_block() != "":
		return
	var done := autosave()
	auto_left = AUTO_EVERY
	saved_l.text = "Jogo salvo" if done else "Não foi possível salvar. Veja se há espaço livre."
	var tw := create_tween()
	tw.tween_property(saved_l, "modulate:a", 0.75, 0.3)
	tw.tween_interval(1.2 if done else 4.0)
	tw.tween_property(saved_l, "modulate:a", 0.0, 0.6)


## Foi para outro aplicativo ou fechou: o Android pode encerrar o jogo sem avisar.
func _notification(what: int) -> void:
	if what in [NOTIFICATION_APPLICATION_PAUSED, NOTIFICATION_WM_CLOSE_REQUEST, NOTIFICATION_WM_GO_BACK_REQUEST]:
		autosave()


## Tudo o que vai para o arquivo, como esta agora.
func snapshot() -> Dictionary:
	var d := luggage()
	d["map"] = map
	d["party"] = party
	d["pos"] = [firm.x, firm.y, firm.z]
	d["facing"] = player.facing
	d["hour"] = hour
	d["day"] = day
	d["torneio"] = Tourney.pack()
	d["played"] = played
	d["when"] = int(Time.get_unix_time_from_system())
	d["arms"] = Arms.owned
	d["wielded"] = Arms.wielded
	d["blade"] = Arms.blade
	d["bow"] = Arms.bow
	d["arrows"] = Arms.arrows
	d["styles"] = Styles.pack()
	d["quests"] = Quests.pack()
	d["materials"] = Materials.have
	d["found"] = Materials.found.keys()
	d["purse"] = Purse.pack()
	d["wardrobe"] = Wardrobe.pack()
	d["story"] = Story.pack()
	d["fauna"] = FaunaLog.pack()
	d["vizinhos"] = Neighbors.pack()
	d["procurados"] = Wanted.pack()
	d["boss_down"] = boss_down
	d["checkpoint"] = checkpoint
	var got := {}
	for m: String in taken:
		got[m] = taken[m].keys()
	d["taken"] = got
	return d


func _ready() -> void:
	Enemy.attackers = 0
	Faxina.sweep()
	Diary.mark("montando o mapa " + map)
	if Loading.on:
		process_mode = Node.PROCESS_MODE_DISABLED  # nada anda antes de tudo estar no lugar
	await _fetch()
	_build_world()
	if valley and not valley.built_all:
		await valley.finished
	await _rest("O samurai", 0.64)
	player = Player.new()
	player.add_to_group("jogador")
	if valley:
		player.position = Vector3(valley.start.x, valley.ground(valley.start.x, valley.start.y) + 0.05, valley.start.y)
		if valley.arrivals.has(door):
			player.position = valley.arrivals[door][0] + Vector3.UP * 0.1
			player.facing = valley.arrivals[door][1]
		safe_pos = player.position
		if carry.has("pos"):  # jogo carregado; se o chao dali mudou, safe_pos segue no comeco do mapa
			player.position = carry["pos"] + Vector3.UP * 0.1
			player.facing = carry["facing"]
		firm = player.position
	add_child(player)
	if valley and valley.get_script() == Valley:  # so o mapa sombrio tem lago de nadar
		player.water = _deep_water
		_build_lake_underside()
	player.targets = targets
	if not player.wield(Arms.wielded):
		player.wield(Arms.HANDS)
	player.world = valley
	player.attack_landed.connect(_on_attack_landed)
	player.health_changed.connect(_on_health_changed)
	player.died.connect(_on_player_died)
	player.hurt.connect(_on_player_hurt)
	player.webbed.connect(func(): _center("Preso na teia! Aperte os botões", 1.6))
	player.poisoned.connect(func(on: bool): hp_fill.color = Color(0.5, 0.12, 0.75) if on else Color(0.75, 0.1, 0.07))
	player.slam.connect(func(_p): rig.add_shake(1.3))
	player.attack_blocked.connect(func(_t): rig.add_shake(0.35))

	var layer := CanvasLayer.new()
	hud = layer
	add_child(layer)
	controls = TouchControls.new()
	layer.add_child(controls)
	player.controls = controls
	controls.button_pressed.connect(_on_button)

	rig = CameraRig.new()
	rig.target = player
	rig.controls = controls
	add_child(rig)
	if valley and (valley.arrivals.has(door) or carry.has("pos")):
		rig.yaw = player.facing + PI
	rig.stare_ended.connect(func(): hud.visible = true)
	_build_hud(layer)
	player.ammo_changed.connect(func(_id, _n): _update_throw_ui())
	player.arm_swapped.connect(_on_arm_swapped)
	player.bow_loosed.connect(_update_throw_ui)
	player.essence_changed.connect(func(v, m): ess_fill.size.x = 300.0 * v / m)
	player.cyclone_cast.connect(func(_c): rig.add_shake(0.7))
	if valley:
		valley.torches.follow = player
		if valley.sectors:
			valley.sectors.follow = player
			valley.sectors.settle()
		if valley.bairros:
			valley.bairros.follow = player
			valley.bairros.settle()
		rig.cam.far = 1100.0  # as montanhas ficam longe
		encounters = Encounters.new()
		encounters.game = self
		add_child(encounters)
		for s: Dictionary in valley.loot_spots:
			loots.append(Loot.place(self, s))
		if valley is Abrigo:
			for k: Node3D in (valley as Abrigo).keepers:
				add_keeper(k)
		if valley.peaceful:
			# aqui a aventura comeca de maos vazias: tudo se acha pelo caminho
			remedies = 0
			for id: String in player.ammo:
				player.ammo[id] = 0
		else:
			for h: Vector2 in HERBS:
				_place_out(h, "erva", {"remedio": 1})
			for d: Array in DROPPED:
				_place_out(d[0], "arma", {d[1]: d[2]})
			# comeca com meia carga: o resto se acha nas casas e nos pontos de retorno
			for id: String in player.ammo:
				player.ammo[id] = ceili(player.ammo[id] / 2.0)
		var gone: Dictionary = taken.get(map, {})
		for l in loots:
			if gone.has(l.key()):
				l.emptied()
		if not carry.is_empty():
			player.ammo = carry["ammo"]
			player.essence = carry["essence"]
			player._set_hp(carry["hp"])
			remedies = carry["remedies"]
			if carry["equipped"] != "":
				player.equip(carry["equipped"])
			carry = {}
		controls.heal_count = remedies
	await _rest("Luz e som", 0.7)
	Quality.read()
	Quality.apply(get_viewport(), valley)
	set_meter(Quality.meter)
	sound = SoundDirector.new()
	sound.game = self
	add_child(sound)
	shades = Sombras.new()
	shades.game = self
	add_child(shades)
	training = Training.new()
	training.game = self
	add_child(training)
	if valley and valley.get_script() == Abrigo:
		_people()
		await _rest("O povo da vila", 0.78)
		life = VillageLife.new()
		life.game = self
		add_child(life)
		mission = NightHunt.new()
		mission.game = self
		add_child(mission)
		town = Town.new()
		town.game = self
		add_child(town)
		await _rest("Os moradores", 0.86)
		fauna = Fauna.new()
		fauna.setup(self)
		add_child(fauna)
		await _rest("Os animais", 0.92)
		wanted = WantedScene.new()
		wanted.game = self
		add_child(wanted)
	elif valley and valley.get_script() == Valley:
		var lake := LakeFish.new()
		lake.game = self
		add_child(lake)
	_update_throw_ui()
	await _rest("Quase lá", 0.97)
	process_mode = Node.PROCESS_MODE_INHERIT
	opened = true
	var warm := FxWarmup.new()
	warm.game = self
	warm.cover = ColorRect.new()
	warm.cover.color = Color.BLACK
	warm.cover.set_anchors_preset(Control.PRESET_FULL_RECT)
	warm.cover.mouse_filter = Control.MOUSE_FILTER_IGNORE
	layer.add_child(warm.cover)
	add_child(warm)


## Os arquivos grandes do mapa vem em segundo plano, com a barra andando de verdade.
func _fetch() -> void:
	if Loading.on:
		await Loading.on.fetch(HEAVY + HEAVY_AT.get(map, []), "Buscando texturas e modelos", 0.13)


const HEAVY := [MapMaterials.DIR + "map_color.webp", MapMaterials.DIR + "map_normal.webp", Samurai.MODEL, "res://assets/animations/samurai_ual.res"]
const HEAVY_AT := {
	"abrigo": ["res://assets/river/r1_carroca_ponte.glb", "res://assets/river/r1_pedra_rio.glb", "res://assets/river/r1_tronco_musgo.glb"],
	"caverna": ["res://assets/cave/c5_prisioneiro.glb"],
}


## Folga entre etapas, so com a tela de carregar aberta.
func _rest(what: String, part: float) -> void:
	Diary.mark("carregando: " + what)
	if Loading.on:
		await Loading.on.beat(what, part)


## O mestre, o desafiante, o pescador e o guarda.
func _people() -> void:
	for who: String in Villager.CAST:
		var v := Villager.place(who, valley)
		v.player = player
		valley.add_child(v)
		villagers[who] = v
	folk = Folk.new()
	folk.game = self
	add_child(folk)
	hunt = Hunt.new()
	hunt.game = self
	add_child(hunt)
	var g := Guide.new()
	g.game = self
	hud.add_child(g)
	show = TourneyShow.new()
	show.game = self
	add_child(show)


func _place_out(q: Vector2, look: String, gifts: Dictionary) -> void:
	var c := encounters.nav.nearest(Vector3(q.x, 0, q.y))
	var xf := Transform3D(Basis(Vector3.UP, q.x), Vector3(c.x, valley.ground(c.x, c.y), c.y))
	loots.append(Loot.place(self, {"xf": xf, "look": look, "gifts": gifts}))


## Cenario. (A arena dos testes troca so esta parte.)
func _build_world() -> void:
	valley = Caverna.new() if map == "caverna" else Abrigo.new() if map == "abrigo" else PedrasAltas.new() if map == "pedras" else Valley.new()
	add_child(valley)


func spawn_enemy(style: String, pos: Vector3) -> Enemy:
	var e: Enemy = Spider.new() if Enemy.STYLES[style].has("spider") else Fugitive.new() if Enemy.STYLES[style].has("fugitive") else Enemy.new()
	e.style = style
	e.player = player
	e.position = pos
	var to := player.global_position - pos
	e.facing = atan2(to.x, to.z)
	e.add_to_group("enemies")
	add_child(e)
	e.died.connect(_on_enemy_died)
	e.slammed.connect(func(_p): rig.add_shake(1.6))
	e.scared.connect(_on_scare)
	enemies.append(e)
	targets.append(e)
	return e


## A Pranteadora virou. So toma a tela se ele estava perto e sem outra briga.
func _on_scare(e: Enemy) -> void:
	if SoundDirector.reduced or player.is_dead() or e.global_position.distance_to(player.global_position) > 3.2:
		return
	for o in enemies:
		if is_instance_valid(o) and o != e and not o.is_dead() and o.is_fighting() and o.global_position.distance_to(player.global_position) < 12.0:
			return
	player.startle(e)
	rig.stare(e)
	get_tree().create_timer(CameraRig.FACE_IN, false).timeout.connect(func():
		if rig.face_of:
			hud.visible = false)  # nada entre o jogador e o rosto


func _on_enemy_died(e: Enemy) -> void:
	kills += 1
	targets.erase(e)
	if hunt:
		hunt.fell(e)
	var arm := Goods.dropped_by(e)
	if arm != "" and (e.data.get("boss", false) or randf() < Goods.CHANCE):
		_drop_arm(e, arm)
	var n := Purse.worth(e)
	if n > 0:
		CoinDrop.spawn(self, e.global_position + Vector3.UP * 0.9, n, player).taken.connect(func(_n): show_coins())


## A arma escapa da mao do inimigo e fica no chao, ao lado do corpo.
func _drop_arm(e: Enemy, id: String) -> void:
	await get_tree().create_timer(0.9, false).timeout
	if not is_instance_valid(e) or not is_inside_tree():
		return
	e.samurai.katana.visible = false
	var side := e.global_position + e.global_basis.x * 0.8
	var q := PhysicsRayQueryParameters3D.create(e.global_position + Vector3.UP * 0.9, side + Vector3.UP * 0.9, 1)
	if not get_world_3d().direct_space_state.intersect_ray(q).is_empty():
		side = e.global_position  # havia parede: cai ali mesmo
	q = PhysicsRayQueryParameters3D.create(side + Vector3.UP * 0.9, side + Vector3.DOWN * 5.0, 1)
	var hit := get_world_3d().direct_space_state.intersect_ray(q)
	if hit:
		loots.append(Loot.place(self, {"xf": Transform3D(Basis(Vector3.UP, randf() * TAU), hit["position"]), "look": "venda", "gifts": {id: 1}}))


## Lanca de pesca, onde ha peixe.
func start_fishing() -> void:
	player.fishing = SpearFishing.start(player)
	player.fishing.sounded.connect(func(id: String, at: Vector3, db: float, pitch: float): sound.sfx.at(id, at, db, pitch))


## Moedas na tela por um instante.
func show_coins() -> void:
	coin_l.text = str(Purse.coins)
	coin_time = 2.5
	sound.sfx.ui("moeda")


func _on_health_changed(hp: float, max_hp: float) -> void:
	hp_fill.size.x = 300.0 * hp / max_hp


func _on_player_hurt(result: String) -> void:
	match result:
		"hit":
			rig.add_shake(0.6)
		"down":
			rig.add_shake(1.0)
		"parried":
			rig.add_shake(0.5)
			_slowmo()
		"blocked":
			rig.add_shake(0.3)


func _slowmo() -> void:
	Engine.time_scale = 0.35
	await get_tree().create_timer(0.3, true, false, true).timeout
	Engine.time_scale = 1.0


func _on_player_died() -> void:
	_center("Você caiu...", 2.6)
	respawn_time = 3.0


func _center(text: String, seconds: float) -> void:
	center_label.text = text
	center_label.add_theme_font_size_override("font_size", 46 if not text.contains(" x") else 30)
	center_fade = seconds


func _process(delta: float) -> void:
	Quality.tune(get_viewport(), delta)
	player.cam_basis = rig.global_transform.basis
	_update_cyclone_ui()
	_update_water_hud()
	# limpa inimigos que ja sumiram
	for e in enemies.duplicate():
		if not is_instance_valid(e):
			enemies.erase(e)
			targets.erase(e)
	_horse_step()
	if valley:
		_map_step(delta)
	_shop_step(delta)
	coin_time -= delta
	coin_box.modulate.a = clampf(coin_time * 2.0, 0.0, 1.0)
	coin_box.visible = coin_time > 0.0
	if center_fade > 0.0:
		center_fade -= delta
		center_label.modulate.a = clampf(center_fade / 0.5, 0.0, 1.0)
	if help_time > 0.0:
		help_time -= delta
		help.modulate.a = clampf(help_time / 1.5, 0.0, 1.0)


## Mapa: zona e comodo atuais, volta a margem se cair na agua.
func _map_step(delta: float) -> void:
	var p := player.global_position
	played += delta
	_auto_step(delta)
	if (player.is_on_floor() and player.state == Player.State.MOVE) or (player.state == Player.State.RIDE and player.riding.horse and player.riding.horse.is_on_floor()):
		firm = p
	var id := valley.zone_at(p)
	if id != "" and id != zone:
		zone = id
	fps_time += delta
	if fps_time > 0.5:
		fps_time = 0.0
		fps_label.text = meter.line if meter and meter.line != "" else "%d fps" % Engine.get_frames_per_second()
	var inside := valley.room_at(p)
	if inside != room:
		room = inside
		rig.indoor = room != ""
		sound.on_room(room)
		valley.on_room(room)
	_loot_step(p)
	_show_use()
	var boss := encounters.active_boss()
	boss_box.visible = boss != null
	if boss:
		boss_fill.size.x = 520.0 * boss.hp / boss.max_hp
	if respawn_time > 0.0:
		respawn_time -= delta
		if respawn_time <= 0.0:
			_map_respawn()
		return
	if sinking:
		return
	_water_step(delta)
	for g: Array in valley.gates:
		if not leaving and not player.is_dead() and player.state not in Player.RIDING and p.distance_to(g[0]) < g[1]:
			_travel(g[2], g[3])
			return
	if p.y < valley.deep_y and not (player.water.is_valid() and _in_lake(p)):
		_sink()
		return
	safe_time -= delta
	if safe_time <= 0.0 and player.is_on_floor() and p.y > valley.wet_y + 0.3 and valley.walk_dist(p.x, p.z) < 0.5:
		safe_time = 0.4
		safe_pos = p


## Atravessa para outro mapa: escurece e abre a outra cena com o que ele leva.
func _travel(to: String, by: String) -> void:
	leaving = true
	if Story.fighting():  # saiu da vila no meio: a emboscada espera a volta
		Story.phase = Story.LIVRE
	carry = luggage()
	var tw := create_tween()
	tw.tween_property(black, "color:a", 1.0, 0.4)
	await tw.finished
	map = to
	door = by
	Loading.open(get_tree())
	get_tree().change_scene_to_file("res://scenes/main.tscn")


## Embaixo d'agua: nevoa verde e curta, so quando a camera mergulha.
func _water_step(delta: float) -> void:
	if player.is_swimming() and not swam:
		swam = true
		help.text = "Na água:   X sobe   Bola mergulha\nPara sair, nade contra a margem, uma escada ou a beira do cais"
		help_time = 7.0
	var c := rig.cam.global_position
	var was := wet
	wet = move_toward(wet, 1.0 if valley.water_y(c) > c.y else 0.0, delta * 6.0)
	var stone := snappedf(valley.stone_near(c), 0.1) if wet > 0.0 else 0.0
	if wet != was or stone != stone_k:
		stone_k = stone
		SoundDirector.muffle(wet, stone)
	valley.under_water(wet)


## O achado ao alcance da mao.
func _loot_step(p: Vector3) -> void:
	near_loot = null
	if not player.is_dead() and player.state != Player.State.PICKUP:
		for l in loots:
			if l.reachable(player):
				near_loot = l
	if near_loot != lit_loot:
		if is_instance_valid(lit_loot):
			lit_loot.set_near(false)
		if near_loot:
			near_loot.set_near(true)
		lit_loot = near_loot


## Morador com quem da para falar agora (as outras pessoas vem antes).
func near_soul() -> TownBody:
	if town == null or near_folk or player.state != Player.State.MOVE or Story.fighting() or training.running() or (show and show.running()):
		return null
	return town.near if is_instance_valid(town.near) else null


## A mao aparece perto de um achado, perto de um cavalo ou montado (descer).
func _show_use() -> void:
	var on := near_loot != null or near_horse != null or near_keeper != null or near_folk != null or near_soul() != null or near_act.is_valid() or player.state == Player.State.RIDE
	if controls.use_visible != on:
		controls.use_visible = on
		controls.queue_redraw()


func _horse_step() -> void:
	near_keeper = null
	near_folk = null
	var free := player.state == Player.State.MOVE and not Story.fighting() and not (show and show.running())  # ninguem conversa no meio da emboscada
	if free and not training.running():
		for v: Villager in villagers.values():
			if v.on and v.in_reach(player.global_position):
				near_folk = v
	if free:
		for k in keepers:
			if k.is_visible_in_tree() and k.in_reach(player.global_position):
				near_keeper = k
	if valley == null:
		_loot_step(player.global_position)
	if smithy and valley == null:
		rig.indoor = smithy.is_visible_in_tree() and smithy.inside(player.global_position)
	near_horse = null
	if player.riding.can_mount():
		for h: Horse in get_tree().get_nodes_in_group("cavalos"):
			if h.in_reach(player.global_position) and (near_horse == null or h.global_position.distance_to(player.global_position) < near_horse.global_position.distance_to(player.global_position)):
				near_horse = h
	if valley == null:
		_show_use()
	var on := player.state == Player.State.RIDE and player.riding.horse != null
	var arm := player.riding.fight.arm if on else ""
	if on and controls.arm != arm:
		_update_throw_ui()
	if controls.arm != arm:
		controls.arm = arm
		controls.queue_redraw()
	var hurt := on and player.riding.horse.hp < player.riding.horse.max_hp - 0.5
	horse_holder.visible = hurt
	if hurt:
		horse_fill.size.x = 200.0 * player.riding.horse.hp / player.riding.horse.max_hp


## Cavalo novo na cena, com os sons ligados.
func spawn_horse(kind: String, at: Vector3, yaw := 0.0) -> Horse:
	var h := Horse.new()
	h.kind = kind
	h.facing = yaw
	h.position = at
	h.sounded.connect(func(id: String, p: Vector3, db: float, pitch: float): sound.sfx.at(id, p, db, pitch))
	add_child(h)
	return h


func _on_button(b: String) -> void:
	if b == "use" and player.state == Player.State.RIDE:
		player.riding.dismount()
	elif b == "use" and near_horse and near_loot == null:
		player.riding.mount(near_horse)
	elif b == "use" and near_folk and near_loot == null:
		folk.open(near_folk)
	elif b == "use" and near_keeper and near_loot == null:
		open_shop(true)
	elif b == "use" and near_act.is_valid() and near_loot == null:
		near_act.call()
	elif b == "use" and near_soul() and near_loot == null:
		folk.meet(near_soul())
	elif b == "use":
		open_loot()
	elif b == "heal":
		use_remedy()
	elif b == "sneak":
		player.sneaking = not player.sneaking
	else:
		player.press(b)


## Poe a forja na cena e liga a loja.
func add_smithy(at: Transform3D, parent: Node = self) -> Smithy:
	smithy = Smithy.new()
	smithy.transform = at
	parent.add_child(smithy)
	add_keeper(smithy)
	return smithy


## Quem compra e vende: liga a tela da loja.
func add_keeper(k: Node3D) -> void:
	k.player = player
	keepers.append(k)


const SHOP_REST := 25.0  # s: quem volta logo ao balcao nao espera de novo


func _shop_for(k: Node3D) -> ShopMenu:
	var mine: ShopMenu = TailorMenu.new() if k is TailorShop else ShopMenu.new()
	mine.game = self
	mine.closed.connect(open_shop.bind(false))
	hud.add_child(mine)
	return mine


func _shop_step(delta: float) -> void:
	if _shop_idle <= 0.0:
		return
	_shop_idle -= delta
	if _shop_idle <= 0.0 and not shop_open():
		_forget_shop()


func _forget_shop() -> void:
	if is_instance_valid(_till):
		_till.queue_free()
	_till = null


## Conversa com o ferreiro ou o mercador: a camera vai ate ele e o jogo para.
func open_shop(on: bool) -> void:
	if on == shop_open() or (on and near_keeper == null):
		return
	if on:
		if not is_instance_valid(_till) or (_till is TailorMenu) != (near_keeper is TailorShop):
			_forget_shop()
			_till = _shop_for(near_keeper)
		shop.keeper = near_keeper
	sound.sfx.ui("ui_accept" if on else "ui_back")
	shop.keeper.talking = on
	quiet(on, shop)
	if on:
		shop.keeper.cam.make_current()
	else:
		rig.cam.make_current()
	shop.open(on)
	_shop_idle = 0.0 if on else SHOP_REST


func shop_open() -> bool:
	return is_instance_valid(_till) and _till.visible


## Para o jogo e deixa so uma tela a vista (loja ou conversa).
func quiet(on: bool, only: Control) -> void:
	help_time = 0.0
	help.modulate.a = 0.0
	get_tree().paused = on
	player.visible = not on
	show_only(only, on)


## So esta peca na tela; depois tudo volta como estava.
func show_only(what: Control, on: bool) -> void:
	for c in hud.get_children():
		if c is CanvasItem and c != what:
			if on:
				c.set_meta("antes", c.visible)
				c.visible = false
			elif c.has_meta("antes"):
				c.visible = c.get_meta("antes")
				c.remove_meta("antes")


## Moedas que alguem paga ao samurai.
func earn(n: int) -> void:
	Purse.coins += n
	show_coins()
	sound.sfx.ui("ui_equip")


## Recolhe o achado mais perto: o samurai se abaixa e pega.
func open_loot() -> void:
	if near_loot == null or near_loot.taken:
		return
	var l := near_loot
	if not l.gifts.keys().any(func(id): return _room_for(id)):
		sound.sfx.ui("ui_deny")  # ja esta cheio disso: fica para depois
		return
	if player.is_swimming():  # no mergulho pega direto, sem parar de nadar
		_take(l)
		return
	player.pick_up(l.global_position, l.look != "bau",
		func():
			if l.look == "bau" and not l.opened:
				l.open()
				sound.on_loot(l),
		func(): return _take(l))


func _room_for(id: String) -> bool:
	if id == "remedio":
		return remedies < REMEDY_MAX
	if id == "flechas":
		return Arms.arrows < Arms.ARROWS_MAX
	if Goods.ITEMS.has(id):
		return true
	if Arms.ITEMS.has(id):
		return not Arms.has(id)
	if Materials.ITEMS.has(id):
		return Materials.room(id)
	return int(player.ammo.get(id, 0)) < int(Throwables.ITEMS[id]["max"])


## A mao encostou: guarda tudo o que cabe.
func _take(l: Loot) -> Node3D:
	l.taken = true
	if l.look != "erva":  # erva cresce de novo
		if not taken.has(map):
			taken[map] = {}
		taken[map][l.key()] = true
	if not l.opened:
		l.open()
		sound.on_loot(l)
	if l.look == "perola" and l.gifts.has(Materials.PEARL):
		Materials.found["templo"] = true  # o jarro fica vazio nesta partida
	give(l.gifts)
	if l.look == "bau":  # todo bau tem tambem algumas moedas
		Purse.coins += 12 + absi(int(l.global_position.x * 7.0)) % 14
		show_coins()
	return l.in_hand()


## Poe na bolsa e mostra o que ganhou.
func give(gifts: Dictionary) -> void:
	var got: Array[String] = []
	for id: String in gifts:
		var n: int = gifts[id]
		if id == "remedio":
			remedies = mini(remedies + n, REMEDY_MAX)
			got.append("Erva medicinal x%d" % n)
		elif id == "flechas":
			Arms.arrows = mini(Arms.arrows + n, Arms.ARROWS_MAX)
			got.append("Flechas x%d" % n)
		elif Goods.ITEMS.has(id):
			Purse.goods[id] = int(Purse.goods.get(id, 0)) + n
			got.append(Goods.ITEMS[id]["name"])
		elif Arms.ITEMS.has(id):
			if not Arms.has(id):
				Arms.owned.append(id)  # guarda; a arma em uso continua a mesma
			got.append(Arms.ITEMS[id]["name"])
		elif Materials.ITEMS.has(id):
			Materials.have[id] = Materials.count(id) + n
			got.append(Materials.ITEMS[id]["name"])
		else:
			player.ammo[id] = mini(int(player.ammo.get(id, 0)) + n, int(Throwables.ITEMS[id]["max"]))
			got.append("%s x%d" % [String(Throwables.ITEMS[id]["name"]).get_slice(" (", 0), n])
	controls.heal_count = remedies
	_update_throw_ui()
	sound.sfx.ui("ui_equip")
	_center("\n".join(got), 1.8)


func use_remedy() -> void:
	if show and show.running():
		return
	if remedies <= 0 or player.is_dead() or player.hp >= Player.MAX_HP:
		sound.sfx.ui("ui_deny")
		return
	remedies -= 1
	player.cure()  # tambem corta o veneno
	player._set_hp(minf(player.hp + REMEDY_HEAL, Player.MAX_HP))
	controls.heal_count = remedies
	controls.queue_redraw()
	sound.sfx.ui("ui_equip")


## Morreu no mapa: volta ao ultimo ponto de retorno e os inimigos tambem voltam.
func _map_respawn() -> void:
	sinking = true
	var tw := create_tween()
	tw.tween_property(black, "color:a", 1.0, 0.35)
	await tw.finished
	safe_pos = mission.retry_pos() if mission and Story.fighting() else encounters.checkpoint_pos()
	player.global_position = safe_pos
	player.velocity = Vector3.ZERO
	player.facing = 0.0
	player.revive()
	rig.follow = safe_pos
	rig.yaw = PI
	encounters.reset()
	if mission:
		mission.retry()
	for l in loots:
		if l.look == "erva":
			l.regrow()
	sinking = false
	create_tween().tween_property(black, "color:a", 0.0, 0.6)


func _in_lake(p: Vector3) -> bool:
	return Vector2(p.x - Valley.LAKE.x, (p.z - Valley.LAKE.z) * 0.8).length() < Valley.LAKE_R + 8.0


## Linha d'agua onde o lago e fundo o bastante para boiar; NAN onde da pe.
func _deep_water(p: Vector3) -> float:
	if not _in_lake(p) or p.y > Valley.LAKE.y:
		return NAN
	var bed := valley.ground(p.x, p.z)
	var depth := Player.SWIM_SURFACE + (-0.03 if player.state == Player.State.SWIM else 0.05)
	return Valley.LAKE.y if bed < Valley.LAKE.y - depth else NAN


## A agua do mapa so e desenhada vista de cima: esta e a de baixo, para o mergulho.
func _build_lake_underside() -> void:
	var m := PlaneMesh.new()
	m.size = Vector2(Valley.LAKE_R * 2.4, Valley.LAKE_R * 2.9)
	var mat := StandardMaterial3D.new()
	mat.albedo_color = Color(0.12, 0.3, 0.36, 0.55)
	mat.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	mat.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	mat.cull_mode = BaseMaterial3D.CULL_FRONT
	var mi := MeshInstance3D.new()
	mi.mesh = m
	mi.material_override = mat
	mi.position = Valley.LAKE
	mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	add_child(mi)


## Barra de folego e tela azulada quando a camera esta dentro d'agua.
func _update_water_hud() -> void:
	breath_holder.visible = player.breath < Player.BREATH_MAX - 0.05
	breath_fill.size.x = 300.0 * player.breath / Player.BREATH_MAX
	var c := rig.cam.global_position
	underwater.visible = player.water.is_valid() and _wet(c)


## O ponto (a camera) esta dentro d'agua?
func _wet(c: Vector3) -> bool:
	return c.y < Valley.LAKE.y and _in_lake(c) and valley.ground(c.x, c.z) < Valley.LAKE.y


func _sink() -> void:
	sinking = true
	var tw := create_tween()
	tw.tween_property(black, "color:a", 1.0, 0.35)
	await tw.finished
	player.global_position = safe_pos + Vector3(0, 0.1, 0)
	player.velocity = Vector3.ZERO
	rig.follow = safe_pos
	sinking = false
	create_tween().tween_property(black, "color:a", 0.0, 0.5)


func _on_attack_landed(_t: Node, power: float) -> void:
	hits += 1
	rig.add_shake(0.5 + 0.35 * power)


func _build_hud(layer: CanvasLayer) -> void:
	var theme := Theme.new()
	theme.default_font_size = 24
	bag = Button.new()
	bag.text = "Inventário"
	bag.anchor_left = 1.0
	bag.anchor_right = 1.0
	bag.offset_left = -204 - controls._safe_right
	bag.offset_right = -24 - controls._safe_right
	bag.offset_top = 18
	bag.offset_bottom = 78
	Inventory.dress(bag, Inventory.font("titulo"), 24)
	bag.pressed.connect(_toggle_inventory)
	layer.add_child(bag)
	saved_l = Label.new()
	saved_l.name = "SalvoSozinho"
	saved_l.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
	saved_l.anchor_left = 1.0
	saved_l.anchor_right = 1.0
	saved_l.offset_left = -624 - controls._safe_right
	saved_l.offset_right = -28 - controls._safe_right
	saved_l.offset_top = 82
	saved_l.offset_bottom = 108
	saved_l.add_theme_font_size_override("font_size", 18)
	saved_l.mouse_filter = Control.MOUSE_FILTER_IGNORE
	saved_l.modulate.a = 0.0
	_shadow(saved_l)
	layer.add_child(saved_l)

	var info := VBoxContainer.new()
	info.theme = theme
	info.position = Vector2(28, 18)
	info.mouse_filter = Control.MOUSE_FILTER_IGNORE
	layer.add_child(info)
	var title := Label.new()
	title.text = "SAMURAI SOMBRIO"
	title.add_theme_font_size_override("font_size", 18)
	title.add_theme_color_override("font_color", Color(0.85, 0.3, 0.25))
	_shadow(title)
	info.add_child(title)
	# vida do jogador
	var hp_holder := Control.new()
	hp_holder.custom_minimum_size = Vector2(304, 22)
	info.add_child(hp_holder)
	hp_back = ColorRect.new()
	hp_back.color = Color(0.05, 0.02, 0.02, 0.8)
	hp_back.size = Vector2(304, 22)
	hp_holder.add_child(hp_back)
	hp_fill = ColorRect.new()
	hp_fill.color = Color(0.75, 0.1, 0.07)
	hp_fill.position = Vector2(2, 2)
	hp_fill.size = Vector2(300, 18)
	hp_holder.add_child(hp_fill)
	# Essencia: barra branco-esverdeada embaixo da vida (tecnicas de vento)
	var ess_holder := Control.new()
	ess_holder.custom_minimum_size = Vector2(304, 12)
	info.add_child(ess_holder)
	var ess_back := ColorRect.new()
	ess_back.color = Color(0.02, 0.05, 0.04, 0.8)
	ess_back.size = Vector2(304, 12)
	ess_holder.add_child(ess_back)
	ess_fill = ColorRect.new()
	ess_fill.color = Color(0.55, 0.95, 0.72)
	ess_fill.position = Vector2(2, 2)
	ess_fill.size = Vector2(300, 8)
	ess_holder.add_child(ess_fill)
	# marca dos 40% (custo do Ciclone da Garca)
	var mark := ColorRect.new()
	mark.color = Color(1, 1, 1, 0.5)
	mark.position = Vector2(2 + 300.0 * Player.CYCLONE_COST / Player.ESSENCE_MAX, 0)
	mark.size = Vector2(2, 12)
	ess_holder.add_child(mark)
	# folego: so aparece mergulhando
	breath_holder = Control.new()
	breath_holder.custom_minimum_size = Vector2(304, 14)
	breath_holder.visible = false
	info.add_child(breath_holder)
	var breath_back := ColorRect.new()
	breath_back.color = Color(0.02, 0.03, 0.06, 0.8)
	breath_back.size = Vector2(304, 14)
	breath_holder.add_child(breath_back)
	breath_fill = ColorRect.new()
	breath_fill.color = Color(0.4, 0.72, 1.0)
	breath_fill.position = Vector2(2, 2)
	breath_fill.size = Vector2(300, 10)
	breath_holder.add_child(breath_fill)
	# vida do cavalo: so aparece montado e se ele estiver ferido
	horse_holder = Control.new()
	horse_holder.custom_minimum_size = Vector2(204, 10)
	horse_holder.visible = false
	info.add_child(horse_holder)
	var horse_back := ColorRect.new()
	horse_back.color = Color(0.05, 0.03, 0.02, 0.8)
	horse_back.size = Vector2(204, 10)
	horse_holder.add_child(horse_back)
	horse_fill = ColorRect.new()
	horse_fill.color = Color(0.72, 0.42, 0.18)
	horse_fill.position = Vector2(2, 2)
	horse_fill.size = Vector2(200, 6)
	horse_holder.add_child(horse_fill)
	coin_box = HBoxContainer.new()
	coin_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	coin_box.add_theme_constant_override("separation", 8)
	coin_box.add_child(ShopMenu.Coin.new())
	coin_l = Label.new()
	coin_l.add_theme_font_size_override("font_size", 24)
	coin_l.add_theme_color_override("font_color", Color(1.0, 0.8, 0.45))
	_shadow(coin_l)
	coin_box.add_child(coin_l)
	info.add_child(coin_box)
	underwater = ColorRect.new()
	underwater.color = Color(0.02, 0.14, 0.2, 0.4)
	underwater.set_anchors_preset(Control.PRESET_FULL_RECT)
	underwater.mouse_filter = Control.MOUSE_FILTER_IGNORE
	underwater.visible = false
	layer.add_child(underwater)
	layer.move_child(underwater, 0)  # por baixo dos controles e das barras
	if valley:
		fps_label = Label.new()
		fps_label.add_theme_font_size_override("font_size", 18)
		_shadow(fps_label)
		info.add_child(fps_label)
		black = ColorRect.new()
		black.color = Color(0, 0, 0, 0)
		black.set_anchors_preset(Control.PRESET_FULL_RECT)
		black.mouse_filter = Control.MOUSE_FILTER_IGNORE
		layer.add_child(black)
	center_label = Label.new()
	center_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	center_label.anchor_right = 1.0
	center_label.anchor_top = 0.3
	center_label.anchor_bottom = 0.3
	center_label.offset_bottom = 60
	center_label.add_theme_font_size_override("font_size", 46)
	center_label.add_theme_color_override("font_color", Color(0.95, 0.85, 0.75))
	center_label.mouse_filter = Control.MOUSE_FILTER_IGNORE
	center_label.modulate.a = 0.0
	_shadow(center_label)
	layer.add_child(center_label)

	# barra do chefe
	boss_box = VBoxContainer.new()
	boss_box.anchor_left = 0.5
	boss_box.anchor_right = 0.5
	boss_box.offset_left = -262
	boss_box.offset_right = 262
	boss_box.offset_top = 96
	boss_box.mouse_filter = Control.MOUSE_FILTER_IGNORE
	boss_box.visible = false
	layer.add_child(boss_box)
	var bb := Control.new()
	bb.custom_minimum_size = Vector2(524, 16)
	boss_box.add_child(bb)
	var bback := ColorRect.new()
	bback.color = Color(0.05, 0.02, 0.02, 0.85)
	bback.size = Vector2(524, 16)
	bb.add_child(bback)
	boss_fill = ColorRect.new()
	boss_fill.color = Color(0.85, 0.12, 0.05)
	boss_fill.position = Vector2(2, 2)
	boss_fill.size = Vector2(520, 12)
	bb.add_child(boss_fill)

	help = Label.new()
	help.text = "Quadrado: ataque leve (combo)   Triângulo: ataque forte   X: pular   Bola: esquivar\nParado + Bola: defesa   X e Quadrado no ar: Queda do Oni   Lista completa de golpes no Inventário"
	if map == "abrigo" and not "espada" in Styles.learned:
		help.text = "Quadrado: soco   Triângulo: chute   X: pular   Bola: esquivar\nParado + Bola: defesa   A seta no alto leva ao Mestre Genzo, que ensina o resto"
	help.horizontal_alignment = HORIZONTAL_ALIGNMENT_CENTER
	help.anchor_left = 0.0
	help.anchor_right = 1.0
	help.offset_top = 110
	help.offset_bottom = 180
	help.add_theme_font_size_override("font_size", 22)
	help.mouse_filter = Control.MOUSE_FILTER_IGNORE
	_shadow(help)
	layer.add_child(help)
	inv_panel = Inventory.new()
	inv_panel.game = self
	inv_panel.closed.connect(_toggle_inventory)
	layer.add_child(inv_panel)


## Liga ou desliga o medidor de desempenho.
func set_meter(on: bool) -> void:
	if on == (meter != null) or valley == null:
		return
	if on:
		Meter.build_s = valley.build_ms / 1000.0
		meter = Meter.new()
		meter.game = self
		add_child(meter)
	else:
		meter.queue_free()
		meter = null


func _toggle_inventory() -> void:
	var on := not inv_panel.visible
	sound.sfx.ui("ui_accept" if on else "ui_back")
	help_time = 0.0
	help.modulate.a = 0.0
	get_tree().paused = on
	inv_panel.open(on)


func _on_inventory_pick(id: String) -> void:
	if player.equipped == id:
		player.unequip()
		sound.sfx.ui("ui_back")
	else:
		player.equip(id)
		sound.sfx.ui("ui_equip")
	_update_throw_ui()


## Botao do Ciclone da Garca: cinza sem Essencia, fatia de recarga.
func _update_cyclone_ui() -> void:
	var has_ess := player.essence >= Player.CYCLONE_COST
	var cd := player.cyclone_cd
	if has_ess != controls.cyclone_ready or cd > 0.0 or controls.cyclone_cd > 0.0:
		controls.cyclone_ready = has_ess
		controls.cyclone_cd = cd
		controls.cyclone_cd_max = Player.CYCLONE_COOLDOWN
		controls.queue_redraw()


func _update_throw_ui() -> void:
	var eq := player.equipped
	controls.throw_visible = eq != ""
	controls.throw_count = int(player.ammo.get(eq, 0))
	controls.swap_visible = player.arm_choices().size() > 1 or player.style_choices().size() > 1
	controls.wind_visible = Styles.knows("vento")
	controls.stance = player.stance()
	controls.arrows = Arms.arrows
	controls.queue_redraw()
	inv_panel.refresh()


func _on_arm_swapped() -> void:
	sound.sfx.ui("ui_equip")
	_update_throw_ui()


func _shadow(l: Label) -> void:
	l.add_theme_color_override("font_shadow_color", Color(0, 0, 0, 0.85))
	l.add_theme_constant_override("shadow_offset_x", 2)
	l.add_theme_constant_override("shadow_offset_y", 2)
