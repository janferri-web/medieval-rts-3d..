class_name Interiors
extends RefCounted
## Construcoes por dentro: casca com porta, moveis, velas e lugares de achado.
## Tudo entra na mesma malha da construcao (nenhum desenho a mais no celular).
## Coordenadas locais: a porta fica em +Z.

const T := 0.3  # espessura da parede
const DOOR_W := 2.0
const DOOR_H := 2.35
const BLUE := Color(0.05, 0.075, 0.13, 0.9)  # luar na janela, visto de dentro
const IRON := Color(0.16, 0.15, 0.15, 0.98)  # alfa 0,98 = metal (ver ValeShaders)

var v: Valley
var k: MeshKit
var at: Transform3D
var id := ""
var glass := BLUE  # luz de fora na janela


static func begin(valley: Valley, kit: MeshKit, xf: Transform3D, name: String) -> Interiors:
	var i := Interiors.new()
	i.v = valley
	i.k = kit
	i.at = xf
	i.id = name
	return i


func part(size: Vector3, p: Vector3, col: Color) -> void:
	k.box(size, p, col)
	v._solid(at, size, p)


## Quatro paredes (com vao de porta na frente) e piso. Registra o comodo.
func shell(w: float, l: float, h: float, door_x: float, wall: Color, floor_col: Color, stone: bool) -> void:
	var hw := w / 2
	var hl := l / 2
	var a := door_x - DOOR_W / 2
	var b := door_x + DOOR_W / 2
	part(Vector3(w, h, T), Vector3(0, h / 2, -hl + T / 2), wall)
	for s in [-1.0, 1.0]:
		part(Vector3(T, h, l - T * 2), Vector3(s * (hw - T / 2), h / 2, 0), wall)
	part(Vector3(a + hw, h, T), Vector3((a - hw) / 2, h / 2, hl - T / 2), wall)
	part(Vector3(hw - b, h, T), Vector3((b + hw) / 2, h / 2, hl - T / 2), wall)
	part(Vector3(DOOR_W, h - DOOR_H, T), Vector3(door_x, (h + DOOR_H) / 2, hl - T / 2), wall)
	k.box(Vector3(w - 0.1, 1.2, l), Vector3(0, -0.55, 0), floor_col)
	v.rooms[id] = {"at": at, "inv": at.affine_inverse(), "half": Vector2(hw, hl), "h": h, "stone": stone, "door": at * Vector3(door_x, 0, hl)}
	v.doors.append([at * Vector3(door_x, 0, hl), (at.basis * Vector3.BACK).normalized()])


## Batente e folhas de madeira abertas para fora.
func door(door_x: float, z: float, frame: Color, leaf: Color) -> void:
	for s in [-1.0, 1.0]:
		k.box(Vector3(0.18, DOOR_H, 0.42), Vector3(door_x + s * (DOOR_W / 2 + 0.07), DOOR_H / 2, z - 0.1), frame)
		var ang: float = s * 0.3
		k.box(Vector3(0.95, DOOR_H - 0.1, 0.07), Vector3(door_x + s * (DOOR_W / 2 + 0.53), DOOR_H / 2, z + 0.24), leaf, -ang)
	k.box(Vector3(DOOR_W + 0.32, 0.2, 0.42), Vector3(door_x, DOOR_H + 0.08, z - 0.1), frame)


## Luar entrando: vidro azulado do lado de dentro.
func pane(p: Vector3, size: Vector2, side: bool) -> void:
	k.box(Vector3(0.03, size.y, size.x) if side else Vector3(size.x, size.y, 0.03), p, glass)
	k.box(Vector3(0.05, size.y, 0.05), p, Valley.WOOD)
	k.box(Vector3(0.05, 0.05, size.x) if side else Vector3(size.x, 0.05, 0.05), p, Valley.WOOD)


func beams(w: float, l: float, h: float) -> void:
	for i in 4:
		k.box(Vector3(w - 0.5, 0.18, 0.2), Vector3(0, h - 0.09, lerpf(-l * 0.36, l * 0.36, i / 3.0)), Valley.WOOD)


func candle(p: Vector3) -> void:
	k.cone(0.05, 0.045, 0.16, p, Color(0.75, 0.7, 0.58), 6)
	v.candles.append([at * (p + Vector3.UP * 0.17), 0.42])


func hearth(p: Vector3) -> void:
	for s in [-1.0, 1.0]:
		part(Vector3(0.28, 1.1, 0.7), p + Vector3(s * 0.72, 0.55, 0), Valley.STONE)
	k.box(Vector3(1.8, 0.25, 0.8), p + Vector3(0, 1.2, 0), Valley.STONE.darkened(0.15))
	k.box(Vector3(1.3, 1.6, 0.5), p + Vector3(0, 2.1, -0.08), Valley.STONE)
	k.box(Vector3(1.15, 0.12, 0.6), p + Vector3(0, 0.08, 0), Color(0.09, 0.08, 0.08))
	for i in 3:
		k.box(Vector3(0.8, 0.12, 0.13), p + Vector3(0, 0.2, -0.15 + i * 0.15), Color(0.13, 0.08, 0.06), 0.3 * (i - 1))
	k.box(Vector3(0.6, 0.06, 0.3), p + Vector3(0, 0.17, 0), Color(1.0, 0.3, 0.06, 0.9))
	v.candles.append([at * (p + Vector3(0, 0.26, 0.02)), 0.7])


func table(p: Vector3, size := Vector2(1.7, 0.9)) -> void:
	k.box(Vector3(size.x, 0.08, size.y), p + Vector3.UP * 0.82, Valley.WOOD.lightened(0.08))
	for sx in [-1.0, 1.0]:
		for sz in [-1.0, 1.0]:
			k.box(Vector3(0.1, 0.8, 0.1), p + Vector3(sx * (size.x / 2 - 0.12), 0.4, sz * (size.y / 2 - 0.12)), Valley.WOOD)
	v._solid(at, Vector3(size.x, 0.9, size.y), p + Vector3.UP * 0.45)


func stool(p: Vector3, fallen := false) -> void:
	if fallen:
		k.box(Vector3(0.09, 0.42, 0.42), p + Vector3.UP * 0.22, Valley.WOOD_OLD, 0.5)
		k.box(Vector3(0.4, 0.06, 0.06), p + Vector3(0.2, 0.1, 0.1), Valley.WOOD, 0.5)
	else:
		k.box(Vector3(0.42, 0.07, 0.42), p + Vector3.UP * 0.46, Valley.WOOD_OLD)
		k.cone(0.05, 0.05, 0.45, p, Valley.WOOD, 5)


func bed(p: Vector3) -> void:
	v.beds.append(at * (p + Vector3.UP * 0.1))
	k.box(Vector3(1.05, 0.35, 2.0), p + Vector3.UP * 0.25, Valley.WOOD)
	k.box(Vector3(0.95, 0.16, 1.9), p + Vector3.UP * 0.5, Color(0.36, 0.31, 0.25))
	k.box(Vector3(1.0, 0.1, 1.2), p + Vector3(0, 0.58, 0.35), Color(0.26, 0.1, 0.09))
	k.box(Vector3(0.7, 0.14, 0.35), p + Vector3(0, 0.62, -0.72), Color(0.5, 0.46, 0.4))
	k.box(Vector3(1.05, 0.9, 0.1), p + Vector3(0, 0.45, -1.0), Valley.WOOD)
	v._solid(at, Vector3(1.05, 0.7, 2.0), p + Vector3.UP * 0.35)


## Estante encostada na parede do fundo (side = na lateral).
func shelf(p: Vector3, side := false, w := 1.6) -> void:
	var s := func(x: float, y: float, z: float) -> Vector3: return Vector3(z, y, x) if side else Vector3(x, y, z)
	for y in [0.12, 0.75, 1.35, 1.95]:
		k.box(s.call(w, 0.06, 0.38), p + Vector3.UP * y, Valley.WOOD)
	for e in [-1.0, 1.0]:
		k.box(s.call(0.07, 2.0, 0.4), p + s.call(e * w / 2, 1.0, 0.0), Valley.WOOD.darkened(0.1))
	for i in 9:
		var r: float = v.rng.randf_range(0.07, 0.12)
		var tone: Color = [Color(0.35, 0.22, 0.14), Color(0.2, 0.25, 0.2), Color(0.42, 0.38, 0.3)][i % 3]
		k.cone(r, r * 0.75, v.rng.randf_range(0.16, 0.34), p + s.call(lerpf(-w * 0.38, w * 0.38, (i % 3) / 2.0) + v.rng.randf_range(-0.08, 0.08), [0.15, 0.78, 1.38][i / 3], 0.0), tone, 7)
	v._solid(at, s.call(w, 2.0, 0.4), p + Vector3.UP)


func barrel(p: Vector3) -> void:
	k.cone(0.32, 0.39, 0.45, p, Valley.WOOD.lightened(0.08), 9)
	k.cone(0.39, 0.32, 0.45, p + Vector3.UP * 0.45, Valley.WOOD.lightened(0.08), 9)
	k.cone(0.41, 0.41, 0.07, p + Vector3.UP * 0.42, IRON, 9)
	v._solid(at, Vector3(0.7, 0.9, 0.7), p + Vector3.UP * 0.45)


func crate(p: Vector3, s: float) -> void:
	k.box(Vector3.ONE * s, p + Vector3.UP * s / 2, Valley.WOOD_OLD)
	for y in [0.08, s - 0.08]:
		k.box(Vector3(s + 0.05, 0.1, s + 0.05), p + Vector3.UP * y, Valley.WOOD)
	v._solid(at, Vector3.ONE * s, p + Vector3.UP * s / 2)


## Lugar de um achado. yaw 0 = de frente para a porta.
func loot(p: Vector3, look: String, gifts: Dictionary, yaw := 0.0) -> void:
	v.loot_spots.append({"xf": at * Transform3D(Basis(Vector3.UP, yaw), p), "look": look, "gifts": gifts, "room": id})


## Moveis das casas da aldeia. hx, hz = metade do espaco livre.
func furnish(w: float, l: float) -> void:
	var hx := w / 2 - T
	var hz := l / 2 - T
	match id:
		"ferreiro":
			hearth(Vector3(w * 0.24, 0, -hz + 0.42))
			table(Vector3(hx - 0.6, 0, 0.6), Vector2(0.9, 1.9))
			candle(Vector3(hx - 0.6, 0.86, 1.2))
			k.box(Vector3(0.5, 0.35, 0.28), Vector3(0.6, 0.72, -0.6), IRON.lightened(0.1))  # bigorna
			k.box(Vector3(0.4, 0.55, 0.4), Vector3(0.6, 0.3, -0.6), Valley.WOOD)
			v._solid(at, Vector3(0.5, 0.9, 0.4), Vector3(0.6, 0.45, -0.6))
			for i in 5:  # laminas penduradas
				k.box(Vector3(0.03, 0.9, 0.06), Vector3(-hx + 0.05, 1.6, -2.2 + i * 0.4), Color(0.42, 0.43, 0.46))
			loot(Vector3(-hx + 0.6, 0.05, -hz + 0.45), "bau", {"kunai_classica": 4, "kunai_pequena": 6})
		"taverna":
			hearth(Vector3(w * 0.24, 0, -hz + 0.42))
			table(Vector3(hx - 1.3, 0, 0.4))
			table(Vector3(-hx + 1.2, 0, -1.3), Vector2(1.5, 0.9))
			candle(Vector3(-hx + 1.2, 0.86, -1.3))
			for p in [Vector3(hx - 1.7, 0, 1.2), Vector3(hx - 0.8, 0, -0.4), Vector3(-hx + 0.8, 0, -2.1)]:
				stool(p)
			stool(Vector3(0.1, 0, -0.6), true)
			for i in 3:
				barrel(Vector3(-hx + 0.45 + i * 0.85, 0, -hz + 0.42))
			loot(Vector3(hx - 0.5, 0.05, hz - 0.5), "pote", {"remedio": 1})
		"familia":
			bed(Vector3(-hx + 0.6, 0, -hz + 1.1))
			bed(Vector3(-hx + 1.95, 0, -hz + 1.1))
			# a casa sem luz: aqui chora a Pranteadora (Encounters), ao lado do berco
			shelf(Vector3(hx - 0.22, 0, -0.8), true)
			table(Vector3(hx - 1.2, 0, hz - 1.0), Vector2(1.4, 0.8))
			k.cone(0.05, 0.045, 0.1, Vector3(hx - 1.2, 0.86, hz - 1.0), Color(0.6, 0.56, 0.46), 6)  # vela apagada
			stool(Vector3(hx - 2.4, 0, hz - 1.6), true)
			var cr := Vector3(-0.36, 0, -hz + 0.5)
			k.box(Vector3(0.5, 0.06, 0.8), cr + Vector3.UP * 0.3, Valley.WOOD)
			for s in [-1.0, 1.0]:
				k.box(Vector3(0.05, 0.34, 0.85), cr + Vector3(s * 0.26, 0.42, 0), Valley.WOOD.lightened(0.06))
				k.box(Vector3(0.56, 0.42, 0.05), cr + Vector3(0, 0.46, s * 0.42), Valley.WOOD.lightened(0.06))
				k.box(Vector3(0.62, 0.08, 0.07), cr + Vector3(0, 0.05, s * 0.3), Valley.WOOD)
				k.box(Vector3(0.06, 0.26, 0.06), cr + Vector3(0, 0.16, s * 0.3), Valley.WOOD)
			k.box(Vector3(0.42, 0.07, 0.6), cr + Vector3(0, 0.36, 0.06), Color(0.3, 0.27, 0.23))
			loot(Vector3(hx - 0.7, 0.05, -hz + 0.45), "bau", {"shuriken_4": 5, "remedio": 1})
		"curandeira":
			shelf(Vector3(-0.9, 0, -hz + 0.22))
			shelf(Vector3(0.9, 0, -hz + 0.22))
			table(Vector3(hx - 0.7, 0, -1.2), Vector2(0.9, 1.8))
			candle(Vector3(hx - 0.7, 0.86, -1.6))
			for i in 6:  # ervas secando na viga
				k.cone(0.02, 0.11, 0.4, Vector3(-1.6 + i * 0.6, 2.2, 0.3), Color(0.24, 0.3, 0.16), 5)
			bed(Vector3(-hx + 0.6, 0, -0.9))
			loot(Vector3(-hx + 0.5, 0.05, -hz + 0.5), "bau", {"remedio": 2})
			loot(Vector3(hx - 0.45, 0.05, -hz + 0.45), "pote", {"kunai_pequena": 3})
		"armazem":
			# estreito e escuro: caixas altas escondem quem espera la dentro
			for c in [[-hx + 0.6, -hz + 0.6, 1.1], [-hx + 1.8, -hz + 0.55, 0.9], [hx - 0.6, 0.3, 1.1], [hx - 0.6, -0.9, 1.1], [hx - 1.7, 0.3, 0.9]]:
				crate(Vector3(c[0], 0, c[1]), c[2])
			crate(Vector3(-hx + 0.6, 1.1, -hz + 0.6), 0.8)
			crate(Vector3(hx - 0.6, 1.1, 0.3), 0.9)
			crate(Vector3(hx - 0.6, 1.1, -0.9), 0.8)
			barrel(Vector3(-hx + 0.45, 0, 0.6))
			barrel(Vector3(-hx + 0.45, 0, -0.4))
			candle(Vector3(-hx + 0.45, 0.9, -0.4))
			loot(Vector3(hx - 0.7, 0.05, -hz + 0.45), "bau", {"shuriken_8": 6, "shuriken_gigante": 1})
		"tecela":
			k.box(Vector3(0.1, 1.9, 0.1), Vector3(hx - 0.5, 0.95, -1.4), Valley.WOOD)  # tear
			k.box(Vector3(0.1, 1.9, 0.1), Vector3(hx - 0.5, 0.95, 0.3), Valley.WOOD)
			for y in [0.5, 1.85]:
				k.box(Vector3(0.12, 0.1, 1.9), Vector3(hx - 0.5, y, -0.55), Valley.WOOD)
			k.box(Vector3(0.03, 1.3, 1.5), Vector3(hx - 0.5, 1.2, -0.55), Color(0.38, 0.1, 0.09))
			v._solid(at, Vector3(0.3, 1.9, 1.9), Vector3(hx - 0.5, 0.95, -0.55))
			bed(Vector3(-hx + 0.6, 0, -hz + 1.1))
			shelf(Vector3(0.6, 0, -hz + 0.22))
			table(Vector3(-hx + 0.6, 0, 0.7), Vector2(0.8, 1.1))
			candle(Vector3(-hx + 0.6, 0.86, 0.7))
			loot(Vector3(hx - 0.6, 0.05, -hz + 0.5), "bau", {"kunai_pequena": 5, "shuriken_8": 6})


func pews(n: int, z0: float, step: float, w: float) -> void:
	for i in n:
		for s in [-1.0, 1.0]:
			if i == 1 and s > 0.0:
				continue  # banco arrancado
			var p := Vector3(s * w * 0.325, 0, z0 - i * step)
			k.box(Vector3(w * 0.26, 0.08, 0.4), p + Vector3.UP * 0.46, Valley.WOOD)
			k.box(Vector3(w * 0.26, 0.55, 0.07), p + Vector3(0, 0.75, 0.2), Valley.WOOD)
			for e in [-1.0, 1.0]:
				k.box(Vector3(0.08, 0.46, 0.4), p + Vector3(e * w * 0.12, 0.23, 0), Valley.WOOD)
			v._solid(at, Vector3(w * 0.26, 0.95, 0.5), p + Vector3(0, 0.48, 0.05))


func altar(z: float, w := 1.8) -> void:
	part(Vector3(w + 0.8, 0.14, 1.5), Vector3(0, 0.07, z), Valley.STONE.darkened(0.1))
	part(Vector3(w, 0.95, 0.8), Vector3(0, 0.55, z), Valley.STONE.lightened(0.06))
	k.box(Vector3(w + 0.1, 0.04, 0.84), Vector3(0, 1.04, z), Color(0.33, 0.08, 0.07))
	for s in [-1.0, 1.0]:
		candle(Vector3(s * (w / 2 - 0.2), 1.06, z))
