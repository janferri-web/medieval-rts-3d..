class_name Dweller
extends RefCounted
## Um morador como conta, sem corpo: onde esta, para onde vai e por que caminho.
## Custa alguns numeros por vez; o corpo (TownBody) so existe perto da camera.

enum { HOME, WALK, THERE }

const WALK_SPEED := 1.35
const RUN_SPEED := 3.6
const RIDE_SPEED := 3.3

var id := ""  # vazio = figurante
var look := ""
var size := 1.0
var dye := Vector3.ZERO
var day: Array = []
var late := 0.0  # cada um se atrasa um pouco, sempre igual
var lane := 0.0  # de que lado da rua anda
var home := Transform3D.IDENTITY  # soleira da porta, de costas para a casa
var carries := false
var cart := false
var hat := ""
var bow := false
var guard := false
var rides := false

var state := HOME
var place := "casa"  # onde quer estar
var spot := "casa"  # onde achou vaga
var slot := -1
var pos := Vector3.ZERO
var yaw := 0.0
var path := PackedVector3Array()
var at := 0  # trecho do caminho
var hurry := false
var mounted := false
var body: TownBody
var quiet := 0.0  # tempo ate poder cumprimentar de novo


func pace() -> float:
	return RIDE_SPEED if mounted else RUN_SPEED if hurry else WALK_SPEED * lerpf(1.0, size, 0.5)


## Onde deveria estar a esta hora. As rotinas da noite passam das 24.
func due(h: float) -> String:
	h -= late
	if h < float(day[0][0]):
		h += 24.0
	var out: String = day.back()[1]
	for e: Array in day:
		if h < float(e[0]):
			break
		out = e[1]
	return out


## Anda `d` metros pelo caminho; verdadeiro quando chega.
func step(d: float) -> bool:
	while at < path.size() - 1:
		var to := path[at + 1]
		var way := Vector3(to.x - pos.x, 0, to.z - pos.z)
		var left := way.length()
		if left > 0.001:
			yaw = atan2(way.x, way.z)
		if d < left:
			pos += way * (d / left)
			return false
		d -= left
		pos = Vector3(to.x, pos.y, to.z)
		at += 1
	return true
