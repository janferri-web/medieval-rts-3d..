class_name Samurai
extends Node3D
## Modelo do samurai: malha + esqueleto (Meshy), animacoes (UAL convertidas),
## katana na mao direita e bainha no quadril esquerdo.

const MODEL := "res://assets/characters/samurai/samurai.glb"
const ANIMS := "res://assets/animations/samurai_ual.res"
const KATANA := "res://assets/weapons/katana.glb"
const SHEATH := "res://assets/weapons/bainha.glb"

## Animacoes que repetem em loop.
const LOOPED := [
	"Idle", "Idle_Talking", "Idle_Torch", "Idle_FoldArms", "Idle_Lantern", "Idle_No", "Idle_Rail",
	"Idle_Rail_Call", "Idle_Shield", "Idle_TalkingPhone", "Walk", "Walk_Formal", "Walk_Carry",
	"Jog_Fwd", "Sprint", "Crouch_Idle", "Crouch_Fwd", "Sword_Idle", "Swim_Fwd", "Swim_Idle",
	"Sitting_Idle", "Sitting_Talking", "Spell_Simple_Idle", "Pistol_Idle", "Driving", "Dance",
	"Zombie_Idle", "Zombie_Walk_Fwd", "NinjaJump_Idle", "Jump", "Slide", "Farm_Watering",
	"TreeChopping", "Fixing_Kneeling",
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
var katana: Node3D
var sheath: Node3D
var hand_slot: BoneAttachment3D
var hip_slot: BoneAttachment3D
var sword_in_hand := true


func _ready() -> void:
	model = load(MODEL).instantiate()
	add_child(model)
	skeleton = model.find_children("*", "Skeleton3D", true, false)[0]
	anim = AnimationPlayer.new()
	anim.name = "AnimationPlayer"
	model.add_child(anim)
	anim.root_node = NodePath("..")
	var lib: AnimationLibrary = load(ANIMS)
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
	katana = load(KATANA).instantiate()
	set_sword_in_hand(true)
	play("Sword_Idle")


static func sheath_basis() -> Basis:
	var x := -SHEATH_DIR.normalized()  # +X do modelo aponta para a boca (frente)
	var y := (Vector3.UP - x * x.dot(Vector3.UP)).normalized()
	return Basis(x, y, x.cross(y))


func set_sword_in_hand(v: bool) -> void:
	sword_in_hand = v
	if katana.get_parent():
		katana.get_parent().remove_child(katana)
	if v:
		hand_slot.add_child(katana)
		katana.transform = Transform3D(GRIP_BASIS, GRIP_IN_HAND - GRIP_BASIS * GRIP_POINT)
	else:
		# Guardada: mesma direcao da bainha, fio para cima, tsuba na boca.
		hip_slot.add_child(katana)
		var sb := sheath_basis()
		var kb := Basis(sb.x, -sb.y, -sb.z)
		katana.transform = Transform3D(kb, SHEATH_MOUTH - kb * Vector3(TSUBA_X, 0, 0))


func play(name: String, blend := -1.0, speed := 1.0) -> void:
	if anim.has_animation(name):
		anim.play(name, blend, speed)


func animation_list() -> PackedStringArray:
	return anim.get_animation_list()


## Posicao global da ponta da lamina (para rastro e golpes).
func blade_tip() -> Vector3:
	return katana.global_transform * Vector3(-0.48, 0.03, 0)


func blade_base() -> Vector3:
	return katana.global_transform * Vector3(0.14, 0.0, 0)
