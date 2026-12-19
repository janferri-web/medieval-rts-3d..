class_name PerfilQualidade
extends RefCounted
## Perfil de qualidade (data/desempenho/qualidade.json): baixo, médio ou alto. O celular começa no
## `padraoCelular` e o PC no `padraoPC`; a escolha do jogador fica em user://qualidade.cfg.
## Só lê e guarda valores: quem aplica é a cena (CenarioFloresta, CapimPerto, OrcamentoCena).

const ARQ := "res://data/desempenho/qualidade.json"
const CFG := "user://qualidade.cfg"
const NOMES := ["baixo", "medio", "alto"]

var nome := "medio"
var v: Dictionary = {}

static var _dados = null

static func dados() -> Dictionary:
	if _dados == null:
		var j = JSON.parse_string(FileAccess.get_file_as_string(ARQ)) if FileAccess.file_exists(ARQ) else null
		_dados = j if j is Dictionary else {"perfis": {"medio": {}}}
	return _dados

## Perfil do aparelho: o salvo pelo jogador, senão o padrão da plataforma.
static func carregar(celular: bool) -> PerfilQualidade:
	var p := PerfilQualidade.new()
	var D := dados()
	var n := str(D.get("padraoCelular" if celular else "padraoPC", "medio"))
	var cfg := ConfigFile.new()
	if cfg.load(CFG) == OK:
		n = str(cfg.get_value("qualidade", "perfil", n))
	p.usar(n)
	return p

## Troca para o perfil `n` (sem aplicar).
func usar(n: String) -> void:
	var perfis: Dictionary = dados().get("perfis", {})
	if not perfis.has(n):
		n = "medio" if perfis.has("medio") else str(perfis.keys()[0])
	nome = n
	v = (perfis[n] as Dictionary).duplicate()
	v["_nome"] = n   # o «alto» pode passar das distâncias da região; os outros só apertam

## Guarda a escolha do jogador.
func salvar() -> void:
	var cfg := ConfigFile.new()
	cfg.set_value("qualidade", "perfil", nome)
	cfg.save(CFG)

## Valor `k` do perfil (com `padrao` se faltar).
func val(k: String, padrao = null):
	return v.get(k, padrao)

## Limite de quadros e escala 3D: o que vale para o jogo inteiro (chamar uma vez, e ao trocar).
func aplicar_motor(viewport: Viewport) -> void:
	Engine.max_fps = int(val("fpsMax", 30))
	if viewport != null:
		viewport.scaling_3d_scale = clampf(float(val("escala3d", 1.0)), 0.5, 1.0)
		viewport.msaa_3d = Viewport.MSAA_2X if int(val("msaa", 0)) > 0 else Viewport.MSAA_DISABLED
