class_name LuzesCenario
extends Node3D
## Luzes pontuais do cenário (lanternas, fogueiras; cenario.json → luzes): só as `maximo` mais perto
## da câmera ficam acesas, escolhidas a cada `intervalo` s, com o tremor do navegador
## (ambiente.json → luzesPontuais; docs/SHADERS-WEB.md § 8).

var lista: Array = []
var maximo := 4
var alcance := 14.0
var raio_ativacao := 45.0
var intervalo := 0.4
var camera: Camera3D
var _luzes: Array = []      # OmniLight3D reaproveitadas
var _dono: Array = []       # índice em `lista` de cada luz (-1 = apagada)
var _t := 0.0
var _relogio := 0.0

## `P` = ambiente.json → luzesPontuais.
func configurar(luzes: Array, P: Dictionary, celular: bool) -> void:
	lista = luzes
	maximo = int(P.get("maximoCelular" if celular else "maximo", 2 if celular else 4))
	alcance = float(P.get("alcance", 14.0))
	raio_ativacao = float(P.get("raioAtivacao", 45.0))
	intervalo = float(P.get("intervalo", 0.4))
	for i in maximo:
		var o := OmniLight3D.new()
		o.omni_range = alcance
		o.omni_attenuation = float(P.get("decaimento", 1.8))
		o.shadow_enabled = false
		o.visible = false
		add_child(o)
		_luzes.append(o)
		_dono.append(-1)

func _process(dt: float) -> void:
	if camera == null or lista.is_empty():
		return
	_relogio += dt
	_t -= dt
	var cp := camera.global_position
	if _t <= 0.0:
		_t = intervalo
		var cand := []
		for i in lista.size():
			var l: Dictionary = lista[i]
			var d := Vector2(l.x - cp.x, l.z - cp.z).length()
			if d < raio_ativacao:
				cand.append([d, i])
		cand.sort_custom(func(a, b): return a[0] < b[0])
		for k in _luzes.size():
			var o: OmniLight3D = _luzes[k]
			if k < cand.size():
				var l: Dictionary = lista[cand[k][1]]
				_dono[k] = cand[k][1]
				o.position = Vector3(l.x, l.y, l.z)
				o.light_color = Color(str(l.get("cor", "#ffa860")))
				o.visible = true
			else:
				_dono[k] = -1
				o.visible = false
	for k in _luzes.size():
		if _dono[k] < 0:
			continue
		var l: Dictionary = lista[_dono[k]]
		# energia = min(8, intensidade × 1,6) na escala do three; ÷ π para o Godot (nota_intensidades)
		var e := minf(8.0, float(l.get("intensidade", 1.0)) * 1.6) / PI
		if l.get("tremula", false):
			e *= 0.8 + 0.2 * sin(13.0 * _relogio + float(l.x)) * sin(5.3 * _relogio + float(l.z))
		_luzes[k].light_energy = e
