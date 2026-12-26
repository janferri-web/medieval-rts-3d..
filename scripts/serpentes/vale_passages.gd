class_name ValePassages
extends Node3D
## O que abre e fecha no vale: a cauda da Rainha no meio e um estorvo em cada
## atalho. O desenho e a colisao mudam juntos; quem carrega um jogo com a
## passagem ja aberta a encontra aberta.

signal opened(id: String)  # "cauda", "pocos" ou "raizes"

const WEST_AT := Vector2(-18.0, -48.5)
const EAST_AT := Vector2(18.0, -48.5)
const SLIDE := 15.0  # quanto a cauda corre para sumir na rocha

var map: ValeSerpentes
var parts := {}  # id -> [desenho, colisao, para onde vai]
var tail_box: CollisionShape3D


func _ready() -> void:
	_tail()
	_boulder()
	_root()
	for id: String in ["cauda", "pocos", "raizes"]:
		if is_open(id):
			_clear(id)


static func is_open(id: String) -> bool:
	return Serpentes.tail_gone if id == "cauda" else Serpentes.seen.has(id)


func _tail() -> void:
	var y := ValeSerpentes.TAIL.y
	var pts: Array = []
	var wide: Array = []
	const N := 30
	for i in N + 1:
		var f := i / float(N)
		var x := lerpf(-12.0, 6.5, f)
		var r := 1.1 * smoothstep(-12.5, -5.0, x) + 0.04
		pts.append(Vector3(x, y + r * 0.93 + 0.12 * sin(x * 0.4), ValeSerpentes.TAIL.z + 0.45 * sin(x * 0.4)))
		wide.append(r)
	var mi := MeshInstance3D.new()
	mi.name = "Cauda"
	mi.mesh = ValeShapes.body(pts, wide)
	add_child(mi)
	parts["cauda"] = [mi, _block(Vector3(0, y + 3.5, ValeSerpentes.TAIL.z), Vector3(11.0, 9.0, 2.0), 0.0), Vector3(SLIDE, -0.6, 0)]


## Pedra baixa que fecha o atalho dos pocos.
func _boulder() -> void:
	var k := RockKit.new()
	k.rock(Transform3D(Basis(Vector3.UP, 0.6), Vector3(0, 1.2, 0)), Vector3(5.0, 3.8, 2.6), 131, Color(0.6, 0.53, 0.41), 0.6, 5)
	_stop("pocos", k.mesh(), WEST_AT, 0.876, Vector3(0.5, -4.2, -0.6))


## Raizes trancadas que a Jiboia vai puxar.
func _root() -> void:
	var k := ValeShapes.new()
	var bark := Color(0.4, 0.29, 0.2, 0.5)
	for i in 7:
		var y := 0.1 + i * 0.44
		var s := 1.0 if i % 2 else -1.0
		k.tube(ValeShapes.curve([Vector3(-4.2, y + s * 0.8 - 0.4, 0.3 * s), Vector3(-1.6, y + 0.3 * s, -0.35 * s), Vector3(1.4, y + 0.35 - 0.3 * s, 0.4 * s), Vector3(4.2, y - s * 0.7, -0.2)], 2), ValeShapes.ramp(0.32, 0.18, 7), 5, bark.darkened(0.07 * (i % 3)), 0.14, i * 3)
	_stop("raizes", k.mesh(ValeMats.bark()), EAST_AT, -0.876, Vector3(0.5, -4.2, 0.6))


func _stop(id: String, m: Mesh, at: Vector2, yaw: float, away: Vector3) -> void:
	var mi := MeshInstance3D.new()
	mi.name = id
	mi.mesh = m
	mi.position = Vector3(at.x, map.ground(at.x, at.y), at.y)
	mi.rotation.y = yaw
	add_child(mi)
	parts[id] = [mi, _block(mi.position + Vector3.UP * 3.0, Vector3(9.0, 8.0, 1.8), yaw), away]


func _block(p: Vector3, size: Vector3, yaw: float) -> CollisionShape3D:
	var body := StaticBody3D.new()
	var cs := CollisionShape3D.new()
	var b := BoxShape3D.new()
	b.size = size
	cs.shape = b
	body.add_child(cs)
	body.position = p
	body.rotation.y = yaw
	add_child(body)
	return cs


func _clear(id: String) -> void:
	parts[id][0].visible = false
	parts[id][1].set_deferred("disabled", true)


## Abre com movimento. O estado ja esta guardado: se o jogo fechar no meio, abre
## aberta. O chao so fica livre quando o corpo passou.
func open(id: String, seconds: float) -> void:
	var mi: Node3D = parts[id][0]
	if not mi.visible:
		return
	var tw := create_tween()
	tw.tween_property(mi, "position", mi.position + parts[id][2], seconds).set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	tw.tween_callback(func():
		_clear(id)
		opened.emit(id))
