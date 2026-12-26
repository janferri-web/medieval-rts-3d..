class_name InkCopy
extends Node3D
## Imagem de tinta do Copista: so aparencia. Nao fere, nao pisa (a farinha fica
## limpa) e some com um golpe, com qualquer arma.

signal gone(c: InkCopy)

const LIFE := 5.0

var player: Player
var body: Samurai
var t := 0.0
var side := 1.0
var over := false


func _ready() -> void:
	var c: Dictionary = Wanted.CASES["LP06"]
	body = Samurai.new()
	body.model_path = "res://assets/characters/enemies/%s/%s.glb" % [c["body"], c["body"]]
	body.anims_path = "res://assets/animations/enemy_%s.res" % c["base"]
	body.with_sheath = false
	body.weapon_path = ""
	add_child(body)
	body.set_arm(c["arm"])
	body.set_sword_in_hand(true)
	for n: Node in body.find_children("*", "GeometryInstance3D", true, false):
		(n as GeometryInstance3D).cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF  # tinta nao faz sombra
	body.play("Walk", 0.0, 1.3)


func _physics_process(delta: float) -> void:
	t += delta
	if t > LIFE or not is_instance_valid(player):
		fade()
		return
	var to := player.global_position - global_position
	to.y = 0.0
	var way := Vector3(-to.z, 0, to.x).normalized() * side + to.normalized() * clampf(to.length() - 4.2, -1.0, 1.0)
	global_position += way * 1.5 * delta
	global_position.y = lerpf(global_position.y, player.global_position.y, 4.0 * delta)
	body.rotation.y = lerp_angle(body.rotation.y, atan2(to.x, to.z), 8.0 * delta)


func contains(p: Vector3, margin := 0.06) -> bool:
	var l := p - global_position
	return not over and l.y > 0.2 and l.y < 1.85 and Vector2(l.x, l.z).length() < 0.33 + margin


func hit(_dir: Vector3, _power: float) -> bool:
	fade()
	return true


func is_dead() -> bool:
	return over


func fade() -> void:
	if over:
		return
	over = true
	FxBurst.spawn(get_parent(), "dust", global_position + Vector3.UP * 0.9, Color(0.02, 0.02, 0.03, 0.9), 1.3)
	gone.emit(self)
	queue_free()
