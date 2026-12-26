extends "res://tools/torneio/golpes.gd"
## Gestos e golpes que os seis procurados usam e os corpos do torneio nao tinham
## (correr, saltar, ajoelhar, guardar a carta...). Grava
## res://assets/animations/procurado_<corpo>.res; os arquivos do torneio nao mudam.
## Uso (na raiz do jogo): godot --headless -s "$PWD/tools/procurados/golpes.gd"

const WANTED := ["Sprint", "NinjaJump_Start", "NinjaJump_Idle", "NinjaJump_Land", "Fixing_Kneeling", "Crouch_Idle", "Interact", "Idle_Talking", "Recolher", "OverhandThrow", "Punch_Jab", "Idle_FoldArms"]
const MORE := {"torneio_ina": ["M_Lado", "M_Giro_Baixo", "M_Parado"], "torneio_lia": ["A_Puxa", "A_Solta", "A_Parado", "M_Lado"], "torneio_nilo": [], "torneio_raul": ["M_Lado"]}


func _initialize() -> void:
	await process_frame
	kind = "procurado"
	var sam := Body.new(self, "res://assets/characters/samurai/samurai.glb", ["samurai_ual", "golpes", "machado", "arco"].map(func(n: String) -> String: return "res://assets/animations/%s.res" % n))
	for body: String in MORE:
		_body(body, sam, Body.new(self, "res://assets/characters/enemies/%s/%s.glb" % [body, body], ["res://assets/animations/enemy_%s.res" % body]), AnimationLibrary.new())
	quit()


func _needs(body: String, to: Body) -> Array:
	return (WANTED + MORE[body]).filter(func(an: String) -> bool: return not to.pl.has_animation(an))
