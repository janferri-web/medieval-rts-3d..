class_name MeshKit
extends RefCounted
## Monta malhas simples. A cor do vertice tinge e o alfa dela escolhe a
## camada de textura (ver MapMaterials). Cada construcao
## vira UMA malha com UM material: poucas chamadas de desenho no celular.

var v := PackedVector3Array()
var n := PackedVector3Array()
var c := PackedColorArray()
var mat: Material  # vazio = o material liso de sempre
var uv := PackedVector2Array()
var tan := PackedFloat32Array()
var xf := Transform3D.IDENTITY  # aplicado a tudo que for desenhado
var grain := Vector3.ZERO  # direcao do veio da madeira (zero = horizontal)
var tile := 0.0  # metros por repeticao (0 = o da camada)

## Metros cobertos por uma repeticao de cada camada.
const TILE := [3.0, 2.5, 5.0, 3.0, 3.0, 2.6, 1.6, 2.2, 3.6]

## Triangulo virado para o lado de `out`.
func tri(a: Vector3, b: Vector3, d: Vector3, out: Vector3, col: Color) -> void:
	var nn := (d - a).cross(b - a)
	if nn.length_squared() < 1e-10:
		return
	if nn.dot(out) < 0.0:
		var tmp := b
		b = d
		d = tmp
		nn = -nn
	nn = (xf.basis * nn).normalized()
	v.append_array([xf * a, xf * b, xf * d])
	n.append_array([nn, nn, nn])
	c.append_array([col, col, col])
	# UV pela face: a textura fica em escala real e segue a inclinacao
	var ln := (xf.basis.inverse() * nn).normalized()
	var t := Vector3.UP.cross(ln)
	if grain != Vector3.ZERO and absf(grain.dot(ln)) < 0.9:
		t = grain - ln * grain.dot(ln)
	elif t.length() < 0.05:
		t = Vector3.RIGHT
	t = t.normalized()
	var bt := ln.cross(t)
	var k := 1.0 / (tile if tile > 0.0 else float(TILE[clampi(roundi(col.a * 10.0), 0, 8)]))
	for p: Vector3 in [a, b, d]:
		uv.append(Vector2(p.dot(t), -p.dot(bt)) * k)
	var wt := (xf.basis * t).normalized()
	for i in 3:
		tan.append_array([wt.x, wt.y, wt.z, 1.0])


func quad(a: Vector3, b: Vector3, d: Vector3, e: Vector3, out: Vector3, col: Color) -> void:
	tri(a, b, d, out, col)
	tri(a, d, e, out, col)


## Caixa com o centro em `p`.
func box(size: Vector3, p: Vector3, col: Color, yaw := 0.0, roll := 0.0) -> void:
	var b := Basis(Vector3.UP, yaw) * Basis(Vector3.BACK, roll)
	var h := size * 0.5
	var keep := grain
	if roundi(col.a * 10.0) == MapMaterials.WOOD:
		grain = b * (Vector3.UP if size.y >= size.x and size.y >= size.z else (Vector3.RIGHT if size.x >= size.z else Vector3.BACK))
	for ax in 3:
		for s in [-1.0, 1.0]:
			var o := Vector3.ZERO
			o[ax] = s
			var u := Vector3.ZERO
			u[(ax + 1) % 3] = h[(ax + 1) % 3]
			var w := Vector3.ZERO
			w[(ax + 2) % 3] = h[(ax + 2) % 3]
			var m: Vector3 = o * h
			quad(p + b * (m - u - w), p + b * (m + u - w), p + b * (m + u + w), p + b * (m - u + w), b * o, col)
	grain = keep


## Tronco de cone / cilindro / cone (r1 = 0), com tampa em cima.
func cone(r0: float, r1: float, height: float, p: Vector3, col: Color, sides := 8, phase := 0.0) -> void:
	for i in sides:
		var a0 := phase + TAU * i / sides
		var a1 := phase + TAU * (i + 1) / sides
		var d0 := Vector3(sin(a0), 0, cos(a0))
		var d1 := Vector3(sin(a1), 0, cos(a1))
		var top := p + Vector3.UP * height
		var out := (d0 + d1) + Vector3.UP * 0.3
		quad(p + d0 * r0, p + d1 * r0, top + d1 * r1, top + d0 * r1, out, col)
		if r1 > 0.01:
			tri(top, top + d0 * r1, top + d1 * r1, Vector3.UP, col)


## Telhado de duas aguas: cumeeira ao longo de Z, base em `p`.
func gable(w: float, l: float, height: float, p: Vector3, roof: Color, wall: Color, eave := 0.7, thick := 0.22) -> void:
	var hw := w * 0.5
	var hl := l * 0.5
	for s in [-1.0, 1.0]:
		tri(p + Vector3(-hw, 0, s * hl), p + Vector3(hw, 0, s * hl), p + Vector3(0, height, s * hl), Vector3(0, 0, s), wall)
	var ol := hl + eave
	for s in [-1.0, 1.0]:
		var dir := Vector3(s * hw, -height, 0)
		var low := p + Vector3(0, height, 0) + dir * (1.0 + eave / hw)
		var ridge := p + Vector3(0, height, 0)
		var nn := Vector3(s * height, hw, 0).normalized()
		var z := Vector3(0, 0, ol)
		var t := nn * thick
		quad(ridge - z + t, ridge + z + t, low + z + t, low - z + t, nn, roof)
		quad(ridge - z, ridge + z, low + z, low - z, -nn, roof.darkened(0.45))
		quad(low - z, low + z, low + z + t, low - z + t, dir, roof.darkened(0.25))
		for e in [-1.0, 1.0]:
			quad(ridge + z * e, low + z * e, low + z * e + t, ridge + z * e + t, Vector3(0, 0, e), roof.darkened(0.25))
	box(Vector3(0.3, 0.2, ol * 2.0), p + Vector3(0, height + thick, 0), roof.darkened(0.2))


func arrays() -> Array:
	var arr := []
	arr.resize(Mesh.ARRAY_MAX)
	arr[Mesh.ARRAY_VERTEX] = v
	arr[Mesh.ARRAY_NORMAL] = n
	arr[Mesh.ARRAY_COLOR] = c
	arr[Mesh.ARRAY_TEX_UV] = uv
	arr[Mesh.ARRAY_TANGENT] = tan
	return arr


func mesh() -> ArrayMesh:
	var m := ArrayMesh.new()
	m.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arrays())
	m.surface_set_material(0, mat if mat else MapMaterials.build())
	return m
