class_name Goods
extends RefCounted
## Coisas que se acham pelo mundo so para vender: armas dos inimigos mortos e
## ferragens perdidas pela vila. Ficam na bolsa (Purse.goods).

const DIR := "res://assets/weapons/"
const ITEMS := {
	"espada_soldado": {"name": "Espada de soldado", "price": 22, "arm": true, "about": "Tomada de um inimigo. O aço ainda serve."},
	"katana_gasta": {"name": "Katana gasta", "price": 45, "arm": true, "about": "Era do espadachim bêbado. Cheia de dentes, mas boa de refundir."},
	"kanabo": {"name": "Porrete de ferro", "price": 110, "arm": true, "about": "O kanabo do monge. Pesa como um sino."},
	"lamina_fantasma": {"name": "Lâmina fantasma", "price": 160, "arm": true, "about": "Fria ao toque. Colecionadores pagam caro."},
	"espada_longa": {"name": "Espada longa", "price": 30, "arm": true, "about": "Aço do poente, esquecida por algum guarda."},
	"machado": {"name": "Machado lascado", "price": 28, "arm": true, "about": "Cabo de freixo, fio gasto."},
	"maca": {"name": "Maça de ferro", "price": 24, "arm": true, "about": "Seis abas de ferro. Amassa qualquer elmo."},
	"elmo": {"name": "Elmo de ferro", "price": 32, "arm": true, "about": "Com a faixa de latão ainda no lugar."},
	"escudo": {"name": "Escudo pintado", "price": 26, "arm": true, "about": "A cruz já desbotou, a madeira está sã."},
	"ferradura": {"name": "Ferradura", "price": 6, "arm": true, "about": "Dizem que dá sorte. O ferreiro prefere o ferro."},
	# caca (many = no plural; rare = pede confirmacao para vender)
	"carne_pequena": {"name": "Carne pequena", "many": "Carnes pequenas", "price": 2, "hunt": true, "about": "De lebre ou de perdiz. Boa para a panela."},
	"carne_caca": {"name": "Carne de caça", "many": "Carnes de caça", "price": 5, "hunt": true, "about": "Peça limpa, no osso. A taverna paga bem."},
	"pena": {"name": "Pena", "many": "Penas", "price": 1, "hunt": true, "about": "Pena de perdiz, firme e leve."},
	"pele_lebre": {"name": "Pele de lebre", "many": "Peles de lebre", "price": 2, "hunt": true, "about": "Macia. Vira forro de luva."},
	"couro_corco": {"name": "Couro de corço", "many": "Couros de corço", "price": 8, "hunt": true, "about": "Fino e resistente."},
	"pele_raposa": {"name": "Pele de raposa", "many": "Peles de raposa", "price": 12, "hunt": true, "about": "Ruiva, de pelo cheio. Enfeita golas."},
	"couro_javali": {"name": "Couro de javali", "many": "Couros de javali", "price": 10, "hunt": true, "about": "Grosso, de cerdas duras."},
	"presa_javali": {"name": "Presa de javali", "many": "Presas de javali", "price": 6, "hunt": true, "about": "Curva e afiada, como um aviso."},
	"pele_lobo": {"name": "Pele de lobo", "many": "Peles de lobo", "price": 12, "hunt": true, "about": "Cinzenta e quente. O inverno agradece."},
	"dente_lobo": {"name": "Dente de lobo", "many": "Dentes de lobo", "price": 5, "hunt": true, "about": "Os viajantes usam no pescoço."},
	"pele_urso": {"name": "Pele de urso", "many": "Peles de urso", "price": 23, "hunt": true, "rare": true, "about": "Pesada como um manto. Poucos trazem uma."},
	"garra_urso": {"name": "Garra de urso", "many": "Garras de urso", "price": 10, "hunt": true, "about": "Do tamanho de um dedo."},
	"pele_lince": {"name": "Pele de lince", "many": "Peles de lince", "price": 24, "hunt": true, "rare": true, "about": "Pintada e espessa. Rara no mercado."},
	"escama_vibora": {"name": "Escama de víbora", "many": "Escamas de víbora", "price": 4, "hunt": true, "about": "O desenho em zigue-zague ainda brilha."},
	"presa_vibora": {"name": "Presa de víbora", "many": "Presas de víbora", "price": 5, "hunt": true, "about": "Fina e oca. O boticário procura."},
	"pele_clara": {"name": "Pele clara", "many": "Peles claras", "price": 26, "hunt": true, "rare": true, "about": "Do corço branco. Marfim, sem uma mancha."},
}
## Arma na mao do inimigo -> o que ela vira na bolsa.
const DROPS := {"katana.glb": "espada_soldado", "katana_gasta.glb": "katana_gasta", "kanabo.glb": "kanabo", "katana_espectral.glb": "lamina_fantasma"}
const CHANCE := 0.45  # inimigo comum; chefe sempre deixa a dele


## O que este inimigo deixa cair ("" = nada).
static func dropped_by(e: Enemy) -> String:
	if e.samurai == null or not is_instance_valid(e.samurai.katana):  # aranha: sem arma na mao
		return ""
	var path: String = e.data.get("weapon_path", Samurai.KATANA)
	return DROPS.get(path.get_file(), "")


static func model(id: String) -> Node3D:
	for f: String in DROPS:
		if DROPS[f] == id:
			return load(DIR + f).instantiate()
	if ITEMS.get(id, {}).has("hunt"):
		return HuntLoot.model(id)
	match id:
		"espada_longa":
			return _wrap(SmithyProps.sword(0.9, 0.03, 0.13, 0.17, SmithyProps.STEEL.darkened(0.12)))
		"machado":
			return _wrap(SmithyProps.axe(0.8, 0.2))
		"maca":
			return _wrap(SmithyProps.mace())
		"elmo":
			return _wrap(SmithyProps.helmet())
		"escudo":
			return _wrap(SmithyProps.heater(Color(0.4, 0.07, 0.05), Color(0.66, 0.52, 0.3)))
	return _wrap(SmithyProps.horseshoe())


static func _wrap(p: SmithyProps.Piece) -> Node3D:
	var n := Node3D.new()
	n.add_child(SmithyProps.single(p))
	return n


static func box_of(root: Node3D) -> AABB:
	var out := AABB()
	var first := true
	for mi: MeshInstance3D in root.find_children("*", "MeshInstance3D", true, false):
		var t := Transform3D.IDENTITY
		var n: Node = mi
		while n != root:
			t = (n as Node3D).transform * t
			n = n.get_parent()
		var b := t * mi.get_aabb()
		out = b if first else out.merge(b)
		first = false
	return out


## Deitado no chao, do lado mais fino (o elmo fica em pe).
static func lying(id: String) -> Node3D:
	var m := model(id)
	var b := box_of(m)
	var turn := Basis.IDENTITY
	if id != "elmo":
		var s := b.size
		if s.z <= s.x and s.z <= s.y:
			turn = Basis(Vector3.RIGHT, -PI / 2)
		elif s.x <= s.y and s.x <= s.z:
			turn = Basis(Vector3.BACK, PI / 2)
	var laid := Transform3D(turn, Vector3.ZERO) * b
	var c := laid.get_center()
	var holder := Node3D.new()
	m.transform = Transform3D(turn, Vector3(-c.x, 0.012 - laid.position.y, -c.z)) * m.transform
	holder.add_child(m)
	return holder
