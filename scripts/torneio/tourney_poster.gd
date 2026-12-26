class_name TourneyPoster
extends Node3D
## Cartaz do torneio num pilar do mercado, dos dois lados. So aparece na vespera e
## no dia: modalidade, horario da inscricao e premio.

const SPOTS := [[Vector3(0, 2.25, 5.97), 0.0], [Vector3(0, 2.25, -5.97), PI]]  # no local do mercado

var lines: Array[Label3D] = []
var _shown := ""


static func make(valley: Abrigo) -> TourneyPoster:
	var p := TourneyPoster.new()
	p.name = "CartazTorneio"
	p.transform = valley.built["mercado"]
	valley.add_child(p)
	return p


func _ready() -> void:
	var paper := StandardMaterial3D.new()
	paper.albedo_color = Color(0.8, 0.71, 0.53)
	paper.roughness = 0.95
	var quad := QuadMesh.new()
	quad.size = Vector2(0.46, 0.64)
	quad.material = paper
	for s: Array in SPOTS:
		var at := Transform3D(Basis(Vector3.UP, s[1]), s[0])
		var m := MeshInstance3D.new()
		m.mesh = quad
		m.transform = at
		m.visibility_range_end = 40.0
		m.cast_shadow = GeometryInstance3D.SHADOW_CASTING_SETTING_OFF
		add_child(m)
		var l := Label3D.new()
		l.font = Inventory.font("texto")
		l.font_size = 40
		l.pixel_size = 0.001
		l.width = 430.0
		l.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
		l.modulate = Color(0.2, 0.07, 0.06)
		l.outline_size = 0
		l.transform = at * Transform3D(Basis.IDENTITY, Vector3(0, 0, 0.004))
		l.visibility_range_end = 14.0
		add_child(l)
		lines.append(l)
	refresh()


func refresh() -> void:
	var st := Tourney.status()
	visible = st in ["vespera", "cedo", "aberta"]
	if not visible:
		return
	var n := Tourney.next_edition()
	var text := "TORNEIO DOS TRÊS SINOS\n\n%s: %s\nInscrições na arena, do amanhecer até %s\n\n%s" % [
		"Amanhã" if st == "vespera" else "Hoje", Tourney.MODES[Tourney.mode_of(n)]["name"], Tourney.clock(Tourney.closes()), Tourney.prize_line(n)]
	if text == _shown:
		return
	_shown = text
	for l in lines:
		l.text = text
