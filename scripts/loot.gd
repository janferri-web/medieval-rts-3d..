class_name Loot
extends Node3D
## Achado dentro das construcoes: bau (abre a tampa) ou pote (quebra).
## Quem abre e o jogo, pelo botao da mao que aparece quando se chega perto.

const REACH := 1.9

var gifts := {}  # item -> quantidade
var look := "bau"
var opened := false
var lid: Node3D


static func place(parent: Node3D, spot: Dictionary) -> Loot:
	var l := Loot.new()
	l.gifts = spot["gifts"]
	l.look = spot["look"]
	l.transform = spot["xf"]
	parent.add_child(l)
	return l


func _ready() -> void:
	if look == "pote":
		var k := MeshKit.new()
		var clay := Color(0.46, 0.25, 0.15)
		k.cone(0.13, 0.24, 0.24, Vector3.ZERO, clay, 9)
		k.cone(0.24, 0.13, 0.2, Vector3.UP * 0.24, clay, 9)
		k.cone(0.16, 0.17, 0.06, Vector3.UP * 0.43, clay.lightened(0.15), 9)
		lid = _mesh(k, Vector3.ZERO)
		return
	var iron := Color(0.3, 0.26, 0.18)
	var b := MeshKit.new()
	b.box(Vector3(0.95, 0.42, 0.55), Vector3(0, 0.21, 0), Valley.WOOD.lightened(0.1))
	b.box(Vector3(0.83, 0.02, 0.43), Vector3(0, 0.425, 0), Color(0.03, 0.03, 0.03))
	for x in [-0.4, 0.0, 0.4]:
		b.box(Vector3(0.07, 0.44, 0.58), Vector3(x, 0.21, 0), iron)
	_mesh(b, Vector3.ZERO)
	var t := MeshKit.new()
	t.box(Vector3(0.97, 0.16, 0.57), Vector3(0, 0.08, 0.285), Valley.WOOD.lightened(0.16))
	for x in [-0.4, 0.0, 0.4]:
		t.box(Vector3(0.07, 0.18, 0.6), Vector3(x, 0.08, 0.285), iron)
	t.box(Vector3(0.14, 0.16, 0.05), Vector3(0, 0.03, 0.59), Color(0.6, 0.45, 0.18))
	lid = _mesh(t, Vector3(0, 0.42, -0.285))


func _mesh(k: MeshKit, p: Vector3) -> MeshInstance3D:
	var mi := MeshInstance3D.new()
	mi.mesh = k.mesh()
	mi.position = p
	mi.visibility_range_end = 30.0
	add_child(mi)
	return mi


func open() -> void:
	opened = true
	if look == "pote":
		lid.visible = false
		FxBurst.spawn(get_parent(), "dust", global_position + Vector3.UP * 0.2, Color(0.4, 0.25, 0.17, 0.6), 0.6)
	else:
		create_tween().tween_property(lid, "rotation:x", -1.75, 0.5).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
