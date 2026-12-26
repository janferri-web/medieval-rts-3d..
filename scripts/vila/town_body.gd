class_name TownBody
extends Node3D
## O corpo de um morador, so enquanto ele esta perto da camera. Usa as figuras
## leves da plateia (900 triangulos, um material para todos). A animacao anda a
## mao: longe, menos vezes por segundo; fora da tela, nenhuma.

const DIR := "res://assets/torneio/plateia/"
const SKIN := """
shader_type spatial;
render_mode cull_disabled, specular_disabled;
uniform sampler2D faces : source_color, filter_linear_mipmap;
instance uniform vec3 dye = vec3(0.0);  // zero = roupa original
uniform sampler2D cloth : filter_linear_mipmap;  // onde e pano: rosto, maos e couro ficam como sao
void fragment() {
	vec3 c = texture(faces, UV).rgb;
	if (dye.r > 0.01) {
		c = mix(c, dot(c, vec3(0.3, 0.55, 0.15)) * 1.5 * dye, texture(cloth, UV).r);
	}
	ALBEDO = c;
	ROUGHNESS = 0.95;
	if (!FRONT_FACING) { NORMAL = -NORMAL; }
}
"""
## Barulho do trabalho: gesto -> [em que parte do ciclo, som, volume].
const HITS := {"TreeChopping": [0.22, "madeira", 2.0], "Martelar": [0.76, "madeira", -3.0], "Varrer": [0.5, "cloth", -8.0], "Escovar": [0.5, "cloth", -10.0]}
const EYES := 6.0  # ate onde repara em quem passa

static var _skin: ShaderMaterial
static var _moves := {}

var who: Dweller
var town: Town
var model: Node3D
var skeleton: Skeleton3D
var anim: AnimationPlayer
var mesh: MeshInstance3D
var solid: StaticBody3D
var cam: Camera3D
var pose: RiderPose
var clip := ""
var prop := ""
var held: Node3D
var lamp: Node3D
var base: Node3D  # o que fica no chao com ele: toco, viga, bacia, carrinho...
var based := ""
var lift := 0.0
var aside := 0.0  # passo para o lado, dando passagem
var yields := 0.0  # para que lado (0 = nao precisa)
var pushed := 0.0
var turn := 0.0  # para onde esta virado
var look := 0.0  # giro da cabeca
var bend := 0.0  # desvio de lado
var seat := 0.0  # 0 em pe .. 1 sentado
var greet := 0.0  # cumprimentando
var talking := false
var ring := 0.0
var beat := 0
var _owed := 0.0
var _y := 0.0
var _hip := 0.6
var _last := 0.0
var _step := 0.0


static func skin() -> ShaderMaterial:
	if _skin == null:
		_skin = ShaderMaterial.new()
		_skin.shader = Shaders.of(SKIN)
		_skin.set_shader_parameter("faces", load(DIR + ("atlas.png" if TourneyCrowd.rich() else "atlas_eco.png")))
		_skin.set_shader_parameter("cloth", load("res://assets/vila/pano.png"))
	return _skin


func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS  # na conversa o jogo para e ele continua
	model = load(DIR + "plateia_%s.glb" % who.look).instantiate()
	add_child(model)
	model.scale = Vector3.ONE * who.size
	skeleton = model.find_children("*", "Skeleton3D", true, false)[0]
	mesh = model.find_children("*", "MeshInstance3D", true, false)[0]
	mesh.set_surface_override_material(0, skin())
	mesh.set_instance_shader_parameter("dye", who.dye)
	mesh.layers |= 2
	mesh.extra_cull_margin = 0.5
	anim = AnimationPlayer.new()
	model.add_child(anim)
	anim.root_node = NodePath("..")
	var base: String = TourneyCrowd.BASE[who.look]
	if not _moves.has(base):
		_moves[base] = load("res://assets/vila/gestos_%s.res" % base)
	anim.add_animation_library("", _moves[base])
	anim.callback_mode_process = AnimationMixer.ANIMATION_CALLBACK_MODE_PROCESS_MANUAL
	solid = StaticBody3D.new()
	solid.collision_layer = 0
	solid.collision_mask = 0
	var cs := CollisionShape3D.new()
	var c := CapsuleShape3D.new()
	c.radius = 0.3
	c.height = 1.7 * who.size
	cs.shape = c
	cs.position.y = 0.85 * who.size
	solid.add_child(cs)
	add_child(solid)
	if who.bow:
		_on_bone("UpperChest", TownProps.make("arco"))
	if who.hat != "":
		_on_bone("Head", TownProps.make(who.hat))
	turn = who.yaw
	ring = who.yaw
	_y = who.pos.y
	_show(0.0)
	anim.advance(randf() * 2.0)
	_place(0.0)


func _on_bone(bone: String, what: Node3D) -> BoneAttachment3D:
	var b := BoneAttachment3D.new()
	skeleton.add_child(b)
	b.bone_name = bone
	b.add_child(what)
	return b


func play(n: String, speed := 1.0, blend := 0.25) -> void:
	if clip != n:
		clip = n
		anim.play(n, blend)
	anim.speed_scale = speed


## Gesto e objeto de agora, conforme o que a conta diz.
func _show(blend := 0.3) -> void:
	var act: Dictionary = town.act_of(who) if who.state == Dweller.THERE else {}
	var want: String = act.get("prop", "")
	var ground: String = act.get("base", "")
	if talking:
		play("Idle_Talking" if seat < 0.5 else "Sitting_Talking", 1.0, blend)
		if ground == "alaude":
			ground = ""
	elif who.mounted:
		play("Idle", 0.6, blend)
	elif greet > 0.0:
		play("Saudacao", 1.0, 0.2)
		if ground == "alaude":
			ground = ""
	elif who.state == Dweller.WALK:
		if who.cart and not who.hurry:
			ground = "carrinho"
		if who.hurry:
			play("Jog_Fwd", 0.95, blend)
		elif town.waiting(who):
			play("Carrinho" if who.cart else "Idle", 1.0, blend)
		else:
			play("Walk_Carrinho" if who.cart else "Walk_Carry" if who.carries else "Walk", who.pace() / Player.WALK_SPEED / who.size, blend)
			ground = "cesto" if who.carries else ground
	else:
		var n: String = act["clip"]
		var two: bool = act.has("pair") and town.has_partner(who)
		if act.has("vary") and (two or not act.has("alone")):
			var list: Array = act["vary"]
			# cada um troca no seu tempo; o dono da vaga ao lado fala quando este ouve
			var i := int(town.clock / float(act.get("each", 7.0)) + who.late * 9.0 + who.slot) % list.size()
			n = list[i][0]
			if two and n == "Sitting_Idle":
				n = act["pair"]
			want = list[i][1] if list[i].size() > 1 else ""
		elif two:
			n = act["pair"]
		play(n, 0.9 + who.late * 0.3, blend)
	if want != prop:
		prop = want
		if held:
			held.queue_free()
			held = null
		if want != "":
			held = TownProps.make(want)
			if want in TownProps.HAND:
				held = _on_bone("RightHand", held)
			else:
				add_child(held)
	if ground != based:
		based = ground
		if base:
			base.queue_free()
			base = null
		if ground != "":
			base = TownProps.make(ground)
			add_child(base)
			if ground == "toco":
				base.position.z = 0.85
	var lit := who.guard and town.dark and not who.hurry
	if lit != (lamp != null):
		if lit:
			lamp = _on_bone("LeftHand", TownProps.make("lanterna"))
		else:
			lamp.queue_free()
			lamp = null


## Um quadro perto do samurai. `seen` = aparece na tela; `far` = metros da camera.
func update(delta: float, seen: bool, far: float) -> void:
	greet = maxf(greet - delta, 0.0)
	_show()
	_place(delta)
	mesh.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON if far < 16.0 else GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
	_owed += delta
	beat += 1
	if not seen:
		_owed = minf(_owed, 0.1)
		return
	if beat % (1 if far < 12.0 else 2 if far < 24.0 else 4) != 0:
		return
	_animate(_owed)
	_owed = 0.0


func _animate(dt: float) -> void:
	anim.advance(dt)
	_gaze(dt)
	_noise()


func _place(delta: float) -> void:
	var k := 1.0 - exp(-delta * 8.0) if delta > 0.0 else 1.0
	var act := town.act_of(who) if who.state == Dweller.THERE else {}
	var p := who.pos
	var want := who.yaw
	if act.has("ring") and not talking:  # corre em roda, brincando
		if greet <= 0.0:
			ring += delta * Dweller.RUN_SPEED * 0.8 / float(act["ring"])
		p += Vector3(sin(ring), 0, cos(ring)) * float(act["ring"])
		want = ring + PI / 2
	elif who.state == Dweller.WALK:
		var side := Vector3(cos(who.yaw), 0, -sin(who.yaw))
		bend = lerpf(bend, town.dodge(who, bend), 1.0 - exp(-delta * 3.5))
		p += side * (who.lane + bend)
	_give_way(delta, act)
	p += Vector3(cos(who.yaw), 0, -sin(who.yaw)) * aside
	if (greet > 0.0 or talking) and not act.has("seat"):
		var to := town.game.player.global_position - global_position
		want = atan2(to.x, to.z)
	turn = lerp_angle(turn, want, k * 0.8)
	var sit := 1.0 if act.has("seat") else 0.0
	seat = move_toward(seat, sit, delta * 2.2) if delta > 0.0 else sit
	if beat % 4 == 0 or delta == 0.0:
		_y = town.foot(p, not act.has("seat"))
	lift = lerpf(lift, float(act.get("lift", 0.0)), k)
	if base:
		base.position.y = -lift
	var y := _y + lift
	if seat > 0.0:
		# o clipe senta mais alto que o banco: desce ate o quadril encostar
		_hip = skeleton.get_bone_global_pose(skeleton.find_bone("Hips")).origin.y * who.size - 0.1
		if act.has("seat"):
			_last = float(act["seat"])
		y += (_last - _hip) * smoothstep(0.0, 1.0, seat)
	if not who.mounted:
		var at := Vector3(p.x, y, p.z)
		var now := global_position
		if delta > 0.0 and now.distance_to(at) < 3.0:
			at = now.lerp(at, 1.0 - exp(-delta * 12.0))
		global_position = at
		rotation.y = turn
	solid.collision_layer = 2 if yields == 0.0 and absf(aside) < 0.05 and who.state == Dweller.THERE and not act.has("ring") and seat < 0.5 and not who.mounted else 0


## O samurai anda contra ele e nao sai do lugar: abre caminho ate ele passar.
func _give_way(delta: float, act: Dictionary) -> void:
	var me := town.game.player
	var to := me.global_position - global_position
	var far := Vector2(to.x, to.z).length()
	if yields == 0.0:
		var stuck := far < 0.95 and me.controls.move.length() > 0.3 and Vector2(me.velocity.x, me.velocity.z).length() < 0.8 and solid.collision_layer != 0
		pushed = pushed + delta if stuck else 0.0
		if pushed > 0.25:
			var side := Vector3(cos(who.yaw), 0, -sin(who.yaw))
			var s := -1.0 if to.dot(side) > 0.0 else 1.0
			yields = s if town.nav.is_open(who.pos + side * s) else -s
			pushed = 0.0
	elif far > 2.4 or who.state != Dweller.THERE:
		yields = 0.0
	aside = move_toward(aside, yields * 0.95, delta * 2.0) if not act.has("seat") else 0.0


## Vira a cabeca para quem passa perto.
func _gaze(dt: float) -> void:
	var goal := 0.0
	var to := town.game.player.global_position - global_position
	if Vector2(to.x, to.z).length() < EYES and not who.hurry and greet <= 0.0:
		var off := angle_difference(turn, atan2(to.x, to.z))
		if absf(off) < 1.9:
			goal = clampf(off, -1.1, 1.1)
	look = lerpf(look, goal, 1.0 - exp(-dt * 5.0))
	if absf(look) < 0.01 or who.mounted:
		return
	for e: Array in [["Neck", 0.4], ["Head", 0.6]]:
		var b := skeleton.find_bone(e[0])
		var g := skeleton.get_bone_global_pose(b)
		g.basis = Basis(Vector3.UP, look * float(e[1])) * g.basis
		skeleton.set_bone_global_pose(b, g)


## Passos e trabalho, no tempo da animacao.
func _noise() -> void:
	var t := anim.current_animation_position
	var was := _step
	_step = t
	if clip in ["Walk", "Walk_Carry", "Walk_Carrinho", "Jog_Fwd"]:
		var half := anim.current_animation_length / 2.0
		if int(t / half) != int(was / half):
			town.sound("passo_" + ("pedra" if town.stony(global_position) else "terra"), global_position, -5.0)
	elif HITS.has(clip):
		var hit: float = anim.current_animation_length * float(HITS[clip][0])
		if (was < hit and t >= hit) or (t < was and hit <= t):
			town.sound(HITS[clip][1], global_position + Vector3.UP * 0.5, HITS[clip][2])


func start_talk() -> void:
	talking = true
	if cam == null:
		cam = Camera3D.new()
		cam.fov = 38.0
		cam.top_level = true
		add_child(cam)
	var to := town.game.player.global_position - global_position
	var yaw := turn if seat > 0.5 else atan2(to.x, to.z)
	var b := Basis(Vector3.UP, yaw)
	var h := 1.62 * who.size if seat < 0.5 else 1.15
	cam.look_at_from_position(global_position + b * Vector3(0.35, h, 2.35) + Vector3.UP * (0.0 if seat < 0.5 else _hip - 0.4), global_position + b * Vector3(0.62, h - 0.32, 0.0) + Vector3.UP * (0.0 if seat < 0.5 else _hip - 0.4))
	cam.make_current()


func stop_talk() -> void:
	talking = false


func _process(delta: float) -> void:
	if talking:  # o jogo esta parado: so ele se mexe
		_show()
		_place(delta)
		anim.advance(delta)


func in_reach(p: Vector3) -> bool:
	var d := p - global_position
	return absf(d.y) < 1.6 and Vector2(d.x, d.z).length() < 2.2
