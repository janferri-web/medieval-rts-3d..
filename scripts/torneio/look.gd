class_name Look
extends RefCounted
## Aparencia do elenco do torneio: corpo, movimentos e retrato de cada um. Todos
## tem uma malha e um material so; quem anda na rua nunca e tocado.

const DIR := "res://assets/torneio/"
const PORTRAITS := DIR + "retratos.png"
const FACES := ["bento", "lia", "martim", "rosa", "nilo", "ina", "raul", "mara", "heroi", "escrivao", "arbitro"]
## Pessoal da arena: [corpo proprio, corpo de quem vem o esqueleto e os movimentos].
## Feitos por tools/torneio/gente.py com as pecas do elenco.
const BODY := {"escrivao": ["torneio_escrivao", "torneio_nilo"], "arbitro": ["torneio_arbitro", "torneio_raul"]}


static func body_of(id: String) -> String:
	return BODY[id][0] if BODY.has(id) else String(Rivals.ALL[id]["body"])


## Corpo de onde vem as animacoes (o esqueleto e o mesmo).
static func moves_of(id: String) -> String:
	return BODY[id][1] if BODY.has(id) else body_of(id)


static func ready_for(_mode: String) -> bool:
	for id: String in Rivals.ORDER:
		if not ResourceLoader.exists("res://assets/animations/arena_%s.res" % body_of(id)):
			return false
	return true


## Retrato pequeno (recorte do atlas unico).
static func portrait(id: String) -> Texture2D:
	if not ResourceLoader.exists(PORTRAITS):
		return null
	var t: Texture2D = load(PORTRAITS)
	var a := AtlasTexture.new()
	a.atlas = t
	var cell := t.get_width() / 4.0
	var i := maxi(FACES.find(id), 0)
	a.region = Rect2((i % 4) * cell, (i / 4) * cell, cell, cell)
	return a


# ------------------------------------------------------------------ premios no heroi

## Faixas e mascara que o jogador escolheu usar, na cena e no inventario.
static func dress_hero(p: Node) -> void:
	for b: Samurai in _heroes(p):
		dress(b)


static func _heroes(p: Node) -> Array:
	return [(p as Player).samurai]


static func dress(b: Samurai) -> void:
	for n: Node in b.skeleton.get_children():
		if n.has_meta("premio"):
			b.skeleton.remove_child(n)
			n.queue_free()
	if "faixas" in Tourney.worn:
		for s: String in ["Left", "Right"]:
			_hang(b, s + "LowerArm", TourneyPrizes.wraps(b, s))
	if "mascara" in Tourney.worn:
		_hang(b, "Head", TourneyPrizes.mask(b))


static func _hang(b: Samurai, bone: String, what: Node3D) -> void:
	var a := BoneAttachment3D.new()
	a.set_meta("premio", true)
	b.skeleton.add_child(a)
	a.bone_name = bone
	a.add_child(what)
	for m in what.find_children("*", "VisualInstance3D", true, false) + ([what] if what is VisualInstance3D else []):
		(m as VisualInstance3D).layers |= 2
