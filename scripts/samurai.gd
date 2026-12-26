class_name Samurai
extends Node3D
## Modelo do samurai: malha + esqueleto (Meshy), animacoes (UAL convertidas),
## katana na mao direita e bainha no quadril esquerdo.

const MODEL := "res://assets/characters/protagonista/protagonista.glb"
## O protagonista antigo, de armadura de laca e mascara, guardado para virar vilao:
## s.model_path = Samurai.OLD antes de entrar na cena. Usa as mesmas animacoes.
const OLD := "res://assets/characters/samurai/samurai.glb"
const ANIMS := "res://assets/animations/samurai_ual.res"
## So do jogador: golpes de maos vazias e os movimentos de machado.
const EXTRA := ["res://assets/animations/golpes.res", "res://assets/animations/machado.res", "res://assets/animations/arco.res", "res://assets/animations/rio.res", "res://assets/animations/arena_samurai.res"]
const KATANA := "res://assets/weapons/katana.glb"
const SHEATH := "res://assets/weapons/bainha.glb"

## Animacoes que repetem em loop.
const LOOPED := [
	"Idle", "Idle_Talking", "Idle_Torch", "Idle_FoldArms", "Idle_Lantern", "Idle_No", "Idle_Rail",
	"Idle_Rail_Call", "Idle_Shield", "Idle_TalkingPhone", "Walk", "Walk_Formal", "Walk_Carry",
	"Jog_Fwd", "Sprint", "Crouch_Idle", "Crouch_Fwd", "Sword_Idle", "Swim_Fwd", "Swim_Idle",
	"Sitting_Idle", "Sitting_Talking", "Spell_Simple_Idle", "Pistol_Idle", "Driving", "Dance",
	"Zombie_Idle", "Zombie_Walk_Fwd", "NinjaJump_Idle", "Jump", "Slide", "Farm_Watering",
	"TreeChopping", "Fixing_Kneeling", "Choro", "Corrida", "Mergulho", "A_Parado", "A_Frente", "A_Tras", "A_Esquerda", "A_Direita",
	"Pendurado_Dir", "Pendurado_Esq", "Maos_Dir", "Maos_Esq", "Ginga",
	"Guarda", "Guarda_Boxe", "Guarda_Ninja", "M_Parado", "M_Defesa", "M_Andar", "M_Correr",
]

## Pegada da katana na mao direita (espaco local do osso RightHand):
## eixo Y do osso = dedos, +X = lado do polegar, +Z = palma.
## Modelo da katana: ponta em -X, empunhadura em +X, fio em -Y, tsuba em x=0.17.
const GRIP_POINT := Vector3(0.235, 0.0, 0.0)  # centro da mao no cabo (modelo)
const GRIP_IN_HAND := Vector3(0.0, 0.085, 0.03)
const GRIP_BASIS := Basis(Vector3(-1, 0, 0), Vector3(0, -1, 0), Vector3(0, 0, 1))

## Bainha no lado esquerdo do quadril (espaco local do osso Hips: +X esquerda, +Z frente).
const SHEATH_MOUTH := Vector3(0.2, 0.06, 0.17)  # onde fica a boca da bainha
const SHEATH_DIR := Vector3(0.0, -0.3, -0.95)  # da boca para a ponteira (para tras e para baixo)
const SHEATH_MOUTH_X := 0.47  # x da boca no modelo da bainha
const TSUBA_X := 0.17

var model: Node3D
var skeleton: Skeleton3D
var anim: AnimationPlayer
var bell_sheath: MeshInstance3D
var katana: Node3D
var sheath: Node3D
var hand_slot: BoneAttachment3D
var hip_slot: BoneAttachment3D
## Arma de mao em uso (Arms). Com o machado na mao, a katana fica na bainha.
var arm := Arms.KATANA
var sword: Node3D  # a katana de verdade; `katana` e a arma em uso
var gear := {}  # id -> as outras armas ja montadas (na convencao da katana)
var back_slot: BoneAttachment3D  # armas compridas vao nas costas
var held_item: Node3D  # kunai/shuriken na mao direita (katana na bainha)
var held_id := ""
var prop: Node3D  # achado na mao, enquanto recolhe
var sword_in_hand := true
## Variacoes (inimigos provisorios): cor multiplicada, cor da borda e tamanho da arma.
var tint := Color.WHITE
var rim := Color(0, 0, 0, 0)
var weapon_scale := 1.0
## Modelo e animacoes (os inimigos trocam pelos proprios).
var model_path := MODEL
var anims_path := ANIMS
var more_anims := ""  # outra biblioteca do mesmo esqueleto (golpes que este corpo nao tem)
var with_sheath := true
## Arma (o padrao e a katana). Outra arma: modelo com a ponta em +X;
## weapon_grip = x da mao no cabo; tip_x/base_x = ponta/base no espaco da katana.
var weapon_path := KATANA
var weapon_grip := 0.0
var weapon_rot := Basis(Vector3.UP, PI)  # gira o modelo da arma para a convencao da katana
## Fantasma: materiais transparentes criados na primeira vez (set_ghost).
var ghost_mats: Array[StandardMaterial3D] = []
var ghost_color := Color(0.55, 0.8, 1.0)
var tip_x := -0.48
var base_x := 0.14
var _tip0 := -0.48  # ponta da arma com que o personagem nasceu

## Janelas de corte por animacao (compartilhadas por todos os personagens).
static var _windows_cache := {}


func _ready() -> void:
	add_to_group(Sombras.GROUP)
	model = load(model_path).instantiate()
	add_child(model)
	skeleton = model.find_children("*", "Skeleton3D", true, false)[0]
	anim = AnimationPlayer.new()
	anim.name = "AnimationPlayer"
	model.add_child(anim)
	anim.root_node = NodePath("..")
	var lib: AnimationLibrary = load(anims_path)
	if anims_path == ANIMS:
		for path: String in EXTRA:
			var more: AnimationLibrary = load(path)
			for n in more.get_animation_list():
				if not lib.has_animation(n):
					lib.add_animation(n, more.get_animation(n))
	if more_anims != "":
		var more: AnimationLibrary = load(more_anims)
		lib = lib.duplicate()  # quem usa o mesmo corpo na rua nao muda
		for n in more.get_animation_list():
			if not lib.has_animation(n):
				lib.add_animation(n, more.get_animation(n))
	for n in lib.get_animation_list():
		lib.get_animation(n).loop_mode = Animation.LOOP_LINEAR if n in LOOPED else Animation.LOOP_NONE
	anim.add_animation_library("", lib)
	anim.playback_default_blend_time = 0.15

	hand_slot = BoneAttachment3D.new()
	hand_slot.name = "HandSlot"
	skeleton.add_child(hand_slot)
	hand_slot.bone_name = "RightHand"
	hip_slot = BoneAttachment3D.new()
	hip_slot.name = "HipSlot"
	skeleton.add_child(hip_slot)
	hip_slot.bone_name = "Hips"

	sheath = load(SHEATH).instantiate()
	hip_slot.add_child(sheath)
	var sb := sheath_basis()
	sheath.transform = Transform3D(sb, SHEATH_MOUTH - sb * Vector3(SHEATH_MOUTH_X, 0, 0))
	if weapon_path == "":
		katana = Node3D.new()  # ataca com as maos
	elif weapon_path == KATANA:
		katana = load(KATANA).instantiate()
	else:
		# vira a arma para a mesma convencao da katana (ponta em -X, mao em GRIP_POINT)
		katana = Node3D.new()
		var w: Node3D = load(weapon_path).instantiate()
		w.transform = Transform3D(weapon_rot, GRIP_POINT - weapon_rot * Vector3(weapon_grip, 0, 0))
		katana.add_child(w)
	sword = katana
	_tip0 = tip_x
	set_sword_in_hand(true)
	sheath.visible = with_sheath
	if tint != Color.WHITE or rim.a > 0.0:
		_apply_tint(model)
		_apply_tint(katana)
		_apply_tint(sheath)
	# camada 2: a luz da camera ilumina so os personagens, nao o cenario
	for m in find_children("*", "VisualInstance3D", true, false):
		m.layers |= 2
	play("Sword_Idle")


## Visual de fantasma: borda azulada e transparencia (alpha 1 = solido).
func set_ghost(alpha: float) -> void:
	if ghost_mats.is_empty():
		for root in [model, katana]:
			for mi in root.find_children("*", "MeshInstance3D", true, false):
				var m: MeshInstance3D = mi
				for i in m.mesh.get_surface_count():
					var base := m.get_active_material(i)
					if base is StandardMaterial3D:
						var mat: StandardMaterial3D = base.duplicate()
						mat.rim_enabled = true
						mat.rim = 0.8
						mat.rim_tint = 0.2
						mat.emission_enabled = true
						if mat.emission_texture == null:
							mat.emission = ghost_color * 0.08
						m.set_surface_override_material(i, mat)
						ghost_mats.append(mat)
	for mat in ghost_mats:
		mat.transparency = BaseMaterial3D.TRANSPARENCY_DISABLED if alpha >= 0.999 else BaseMaterial3D.TRANSPARENCY_ALPHA
		mat.albedo_color.a = alpha
	model.visible = alpha > 0.02
	katana.visible = alpha > 0.02


func _apply_tint(root: Node) -> void:
	for mi in root.find_children("*", "MeshInstance3D", true, false):
		var m: MeshInstance3D = mi
		for i in m.mesh.get_surface_count():
			var base := m.get_active_material(i)
			if base is StandardMaterial3D:
				var mat: StandardMaterial3D = base.duplicate()
				mat.albedo_color = mat.albedo_color * tint
				if rim.a > 0.0:
					mat.rim_enabled = true
					mat.rim = rim.a
					mat.rim_tint = 0.9
				m.set_surface_override_material(i, mat)


## Trechos em que a ponta da lamina passa de 20 m/s numa animacao: [[inicio, fim], ...].
func blade_windows(an: String) -> Array:
	var key := model_path + ":" + an
	if _windows_cache.has(key):
		return _windows_cache[key]
	var a := anim.get_animation(an)
	var keep := anim.assigned_animation
	var keep_t := anim.current_animation_position if anim.is_playing() else 0.0
	var keep_speed := anim.get_playing_speed() if anim.is_playing() else 1.0
	anim.play(an, 0.0)
	var list: Array = []
	var prev := Vector3.ZERO
	var start := -1.0
	var t := 0.0
	var dt := 1.0 / 60.0
	var hand := skeleton.find_bone("RightHand")
	var grip := _grip_xf()  # sempre com a arma de nascenca: o trecho vale para todas
	while t <= a.length + 0.001:
		anim.seek(t, true)
		var kt: Transform3D = skeleton.get_bone_global_pose(hand) * grip
		var tip := kt * Vector3(_tip0, 0.03, 0)
		var fast := t > 0.0 and tip.distance_to(prev) / dt > 20.0
		if fast and start < 0.0:
			start = t - dt
		elif not fast and start >= 0.0:
			list.append([start, t])
			start = -1.0
		prev = tip
		t += dt
	if start >= 0.0:
		list.append([start, a.length])
	_windows_cache[key] = list
	if keep != "":
		anim.play(keep, 0.0, keep_speed)
		anim.seek(keep_t, true)
	return list


static func sheath_basis() -> Basis:
	var x := -SHEATH_DIR.normalized()  # +X do modelo aponta para a boca (frente)
	var y := (Vector3.UP - x * x.dot(Vector3.UP)).normalized()
	return Basis(x, y, x.cross(y))


## Troca a arma de mao ("" = maos vazias). Todas entram na mesma pegada e na
## mesma convencao da katana (ponta em -X, fio em -Y), entao os golpes valem para todas.
func set_arm(id: String) -> void:
	if id == arm:
		return
	var ready_ := sword_in_hand
	if katana != sword and katana.get_parent():
		katana.get_parent().remove_child(katana)
	arm = id
	_own_sheath(id if Arms.ITEMS.get(id, {}).get("carry", "") == "bainha_sino" else "")
	katana = sword
	set_sword_in_hand(false)  # a katana vai para a bainha
	if id != Arms.KATANA:
		if not gear.has(id):
			gear[id] = _make_arm(id)
		katana = gear[id]
	tip_x = GRIP_POINT.x - Arms.stat(id, "reach", 0.715)
	set_sword_in_hand(ready_)


## A Voz do Sino tem bainha propria, no lado direito do cinto (a esquerda e da
## katana de sempre).
func _own_sheath(id: String) -> void:
	if bell_sheath != null:
		if bell_sheath.get_meta("arma") == id:
			return
		bell_sheath.queue_free()
		bell_sheath = null
	if id == "":
		return
	bell_sheath = Armory.bell_sheath(id)
	bell_sheath.set_meta("arma", id)
	bell_sheath.layers |= 2
	hip_slot.add_child(bell_sheath)
	var sb := sheath_basis()
	var kb := Basis(sb.x, -sb.y, -sb.z)
	# a boca fica onde a guarda encosta quando a lamina entra
	var at := Transform3D(kb, Vector3(-SHEATH_MOUTH.x - 0.01, SHEATH_MOUTH.y, SHEATH_MOUTH.z - 0.03) - kb * Vector3(TSUBA_X, 0, 0))
	bell_sheath.transform = at * Transform3D(Basis(Vector3.BACK, PI / 2), GRIP_POINT) * Transform3D(Basis.IDENTITY, Vector3(0, 0.112, 0))


func _make_arm(id: String) -> Node3D:
	var n := Node3D.new()
	if id == Arms.HANDS:
		return n
	var m := Armory.model(id)
	m.transform = Transform3D(Basis(Vector3.BACK, PI / 2), GRIP_POINT)
	n.add_child(m)
	for x in m.find_children("*", "VisualInstance3D", true, false):
		x.layers |= 2
	return n


## A bainha e a katana dentro dela so aparecem para quem tem uma.
func own_katana(v: bool) -> void:
	sheath.visible = v
	sword.visible = v


func _exit_tree() -> void:
	if is_queued_for_deletion():
		for id: String in gear:
			if gear[id] != katana and is_instance_valid(gear[id]):
				gear[id].queue_free()


func back() -> BoneAttachment3D:
	if back_slot == null:
		back_slot = BoneAttachment3D.new()
		skeleton.add_child(back_slot)
		back_slot.bone_name = "UpperChest" if skeleton.find_bone("UpperChest") >= 0 else "Chest"
	return back_slot


func _grip_xf() -> Transform3D:
	var gb := GRIP_BASIS.scaled(Vector3.ONE * weapon_scale)
	return Transform3D(gb, GRIP_IN_HAND - gb * GRIP_POINT)


func set_sword_in_hand(v: bool) -> void:
	sword_in_hand = v
	if katana.get_parent():
		katana.get_parent().remove_child(katana)
	if v:
		hand_slot.add_child(katana)
		katana.transform = _grip_xf()
	elif katana == sword:
		# Guardada: mesma direcao da bainha, fio para cima, tsuba na boca.
		hip_slot.add_child(katana)
		var sb := sheath_basis()
		var kb := Basis(sb.x, -sb.y, -sb.z).scaled(Vector3.ONE * weapon_scale)
		katana.transform = Transform3D(kb, SHEATH_MOUTH - kb * Vector3(TSUBA_X, 0, 0))
	elif Arms.ITEMS.get(arm, {}).get("carry", "") == "costas":
		back().add_child(katana)
		# atravessada nas costas, cabo por cima do ombro direito
		var x := Vector3(-0.5, 0.86, 0.0).normalized()  # da ponta para o cabo
		var bb := Basis(x, Vector3(0, 0, 1).cross(x), Vector3(0, 0, 1))
		var len_: float = Arms.stat(arm, "reach")
		katana.transform = Transform3D(bb, Vector3(-0.02, 0.0, -0.17) - bb * Vector3(GRIP_POINT.x - len_ * 0.42, 0, 0))
	elif Arms.ITEMS.get(arm, {}).get("kind", "") in ["Machado", "Impacto"]:
		# no cinto, do lado direito: cabeca para cima, fio para tras
		hip_slot.add_child(katana)
		var ab := Basis(Vector3.RIGHT, 0.35) * Basis(Vector3(0, -1, 0), Vector3(0, 0, 1), Vector3(-1, 0, 0))
		katana.transform = Transform3D(ab, Vector3(-0.21, 0.07, 0.0) - ab * Vector3(-0.12, 0, 0))
	else:
		# laminas curtas: no cinto, lado direito, cabo para a frente e ponta para tras
		hip_slot.add_child(katana)
		var sb := sheath_basis()
		var kb := Basis(sb.x, -sb.y, -sb.z)
		katana.transform = Transform3D(kb, Vector3(-SHEATH_MOUTH.x - 0.01, SHEATH_MOUTH.y, SHEATH_MOUTH.z - 0.03) - kb * Vector3(TSUBA_X, 0, 0))


## Nadando o corpo deita: a bainha desce para o lado das pernas em vez de
## ficar espetada para cima. Chamar depois de guardar a katana.
func set_swim_sheath(on: bool) -> void:
	var turn := Transform3D.IDENTITY
	if on:
		var to := Vector3(0.0, -0.97, -0.24).normalized()
		var rot := Basis(Quaternion(SHEATH_DIR.normalized(), to))
		turn = Transform3D(rot, SHEATH_MOUTH - rot * SHEATH_MOUTH)
	var sb := sheath_basis()
	sheath.transform = turn * Transform3D(sb, SHEATH_MOUTH - sb * Vector3(SHEATH_MOUTH_X, 0, 0))
	if not sword_in_hand:
		set_sword_in_hand(false)
		katana.transform = turn * katana.transform


## Poe (ou tira, com id vazio) a arma de arremesso na MAO DIREITA. Quem chama
## guarda a katana na bainha antes (set_sword_in_hand(false)).
## Mesma pegada da katana: GRIP_IN_HAND no punho, a ponta sai do lado do polegar.
func hold_item(id: String) -> void:
	if held_item:
		held_item.queue_free()
		held_item = null
	held_id = id
	if id == "":
		return
	var data: Dictionary = Throwables.ITEMS[id]
	held_item = Throwables.model(id)
	hand_slot.add_child(held_item)
	var b: Basis
	if data["kind"] == "kunai":
		# como a katana (ponta no lado do polegar); o modelo da kunai tem a ponta em +X
		b = GRIP_BASIS * Basis(Vector3.UP, PI)
	else:
		# shuriken presa no punho, paralela a palma, saindo do lado do polegar
		b = GRIP_BASIS * Basis(Vector3.UP, PI) * Basis(Vector3.RIGHT, PI / 2)
	held_item.transform = Transform3D(b, GRIP_IN_HAND - b * (data["grip"] as Vector3))


## Achado na mao direita enquanto recolhe (null = tira).
func hold_prop(n: Node3D) -> void:
	if prop:
		prop.queue_free()
	prop = n
	if n:
		hand_slot.add_child(n)
		n.position = Vector3(0, 0.1, 0.045)


func show_item(v: bool) -> void:
	if held_item:
		held_item.visible = v


func play(name: String, blend := -1.0, speed := 1.0) -> void:
	if anim.has_animation(name):
		anim.play(name, blend, speed)


func animation_list() -> PackedStringArray:
	return anim.get_animation_list()


## Posicao global da ponta da lamina (para rastro e golpes).
func blade_tip() -> Vector3:
	return katana.global_transform * Vector3(tip_x, 0.03, 0)


func blade_base() -> Vector3:
	return katana.global_transform * Vector3(base_x, 0.0, 0)


## Rastro do golpe: sai da lamina de cada arma.
func trail_base() -> Vector3:
	var tr: Array = Arms.ITEMS.get(arm, {}).get("trail", [])
	return katana.global_transform * (tr[0] as Vector3) if tr else blade_base()


func trail_tip() -> Vector3:
	var tr: Array = Arms.ITEMS.get(arm, {}).get("trail", [])
	return katana.global_transform * (tr[1] as Vector3) if tr else blade_tip()
