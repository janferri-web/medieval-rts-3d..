extends Node3D
## Envolve um modelo KayKit (.glb): animacoes, armas visiveis/anexadas e flash de dano.
## O modelo olha para +Z; rotacione este no (rotation.y) para virar o personagem.

const LOOPS := [
	"Idle", "Idle_B", "Idle_Combat", "Unarmed_Idle", "2H_Melee_Idle", "Running_A", "Running_B",
	"Running_C", "Walking_A", "Walking_B", "Walking_C", "Walking_D_Skeletons", "Walking_Backwards",
	"Running_Strafe_Left", "Running_Strafe_Right", "Blocking", "Jump_Idle", "Sit_Floor_Idle",
	"Spellcasting", "Skeletons_Inactive_Floor_Pose", "Lie_Idle", "2H_Melee_Attack_Spinning",
]

static var _prepared := {}

var inst: Node3D
var anim: AnimationPlayer
var skel: Skeleton3D
var current := ""
var _meshes: Array[MeshInstance3D] = []
var _overlay: StandardMaterial3D
var _flash_t := 0.0
var _flash_len := 0.2
var _flash_color := Color.WHITE


func setup(scene_path: String, keep: Array = [], attach := {}) -> void:
	inst = load(scene_path).instantiate()
	add_child(inst)
	anim = inst.find_children("*", "AnimationPlayer", true, false)[0]
	skel = inst.find_children("*", "Skeleton3D", true, false)[0]
	_prepare(scene_path)
	# Esconde armas/acessorios que nao estao em `keep`.
	for ba in inst.find_children("*", "BoneAttachment3D", true, false):
		for c in ba.get_children():
			if c is Node3D and not (String(c.name) in keep):
				c.visible = false
	# Anexa armas extras aos ossos (ex.: {"handslot.r": "res://.../Skeleton_Blade.gltf"}).
	for bone in attach:
		var ba := BoneAttachment3D.new()
		ba.bone_name = bone
		skel.add_child(ba)
		var w: Node3D = load(attach[bone]).instantiate()
		ba.add_child(w)
	for m in inst.find_children("*", "MeshInstance3D", true, false):
		var mi := m as MeshInstance3D
		mi.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_ON
		_meshes.append(mi)
	_overlay = StandardMaterial3D.new()
	_overlay.shading_mode = BaseMaterial3D.SHADING_MODE_UNSHADED
	_overlay.transparency = BaseMaterial3D.TRANSPARENCY_ALPHA
	_overlay.blend_mode = BaseMaterial3D.BLEND_MODE_ADD
	_overlay.albedo_color = Color(1, 1, 1, 0)


func _prepare(path: String) -> void:
	if _prepared.has(path):
		return
	_prepared[path] = true
	for an in anim.get_animation_list():
		var a: Animation = anim.get_animation(an)
		a.loop_mode = Animation.LOOP_LINEAR if an in LOOPS else Animation.LOOP_NONE
		# Remove o deslocamento do osso raiz: o corpo e movido por codigo.
		for t in range(a.get_track_count() - 1, -1, -1):
			if a.track_get_type(t) == Animation.TYPE_POSITION_3D and String(a.track_get_path(t)).ends_with(":root"):
				a.remove_track(t)


func has(anim_name: String) -> bool:
	return anim.has_animation(anim_name)


func play(anim_name: String, blend := 0.15, speed := 1.0, restart := false) -> void:
	if not anim.has_animation(anim_name):
		return
	if current == anim_name and not restart and anim.is_playing():
		anim.speed_scale = speed
		return
	current = anim_name
	anim.speed_scale = speed
	anim.play(anim_name, blend)
	if restart:
		anim.seek(0.0, true)


func length(anim_name: String) -> float:
	if not anim.has_animation(anim_name):
		return 1.0
	return anim.get_animation(anim_name).length


func pause_anim(paused: bool) -> void:
	if paused:
		anim.pause()
	elif not anim.is_playing() and current != "":
		anim.play()


## Faz o modelo piscar (dano, aviso de ataque, cura).
func flash(color := Color(1, 1, 1, 0.8), time := 0.18) -> void:
	_flash_color = color
	_flash_t = time
	_flash_len = time
	for m in _meshes:
		m.material_overlay = _overlay


func hand_position(right := true) -> Vector3:
	var idx := skel.find_bone("handslot.r" if right else "handslot.l")
	if idx < 0:
		return global_position + Vector3.UP * 1.4
	return skel.global_transform * skel.get_bone_global_pose(idx).origin


func _process(delta: float) -> void:
	if _flash_t > 0.0:
		_flash_t -= delta
		var a := clampf(_flash_t / _flash_len, 0.0, 1.0)
		_overlay.albedo_color = Color(_flash_color.r, _flash_color.g, _flash_color.b, _flash_color.a * a)
		if _flash_t <= 0.0:
			for m in _meshes:
				m.material_overlay = null
