extends Node
## Entrada do jogador (autoload "Entrada"): teclado, mouse, controle e toque.
## Porte de coroas/src/lamina/input.js: `ler()` devolve o mesmo Dictionary que `Input.read()` do JS
## (x, y do analógico no referencial da câmera; bordas `light`, `heavy`, `dodge`...; seguradas
## `block`, `sprint`, `heavyHeld`, `lightHeld`; `lookX`, `lookY` acumulados no quadro) e limpa as bordas.

const TECLAS := {
	KEY_J: "light", KEY_K: "heavy", KEY_SPACE: "dodge", KEY_Q: "block", KEY_CTRL: "block", KEY_E: "kick",
	KEY_F: "jump", KEY_R: "heal", KEY_C: "swap", KEY_X: "swap", KEY_TAB: "lock", KEY_SHIFT: "sprint",
	KEY_L: "dodge", KEY_G: "interact", KEY_I: "bag", KEY_B: "bag", KEY_M: "bag",
}
## botões do controle (layout SDL/Xbox do Godot) → ação; mesmo mapa do JS (padrão do navegador)
const CONTROLE := [
	[JOY_BUTTON_A, "jump"], [JOY_BUTTON_B, "block"], [JOY_BUTTON_X, "light"], [JOY_BUTTON_Y, "heavy"],
	[JOY_BUTTON_LEFT_SHOULDER, "dodge"], [JOY_BUTTON_RIGHT_SHOULDER, "lock"], [JOY_BUTTON_RIGHT_STICK, "lock"],
	[JOY_BUTTON_DPAD_UP, "heal"], [JOY_BUTTON_LEFT_STICK, "sprint"], [JOY_BUTTON_DPAD_DOWN, "interact"],
	[JOY_BUTTON_DPAD_RIGHT, "bag"], [JOY_BUTTON_BACK, "swap"], [JOY_BUTTON_DPAD_LEFT, "swap"],
]

var teclas := {}            # keycode → true
var bordas := {}            # ação → true (pressionada neste quadro)
var seguradas := {}         # ação → contagem de fontes segurando
var olhar := Vector2.ZERO   # giro da câmera acumulado (rad)
var analogico := Vector2.ZERO  # do toque (x direita, y frente)
var analogico_corre := false
var modo_toque := false
var _pad_antes := {}
var _gatilhos := {"kick": false, "heal": false}
## chamado em qualquer entrada (o menu usa para sair da tela de título)
signal qualquer

func _ready() -> void:
	process_mode = Node.PROCESS_MODE_ALWAYS
	modo_toque = DisplayServer.is_touchscreen_available() and OS.has_feature("mobile")

func apertar(a: String) -> void:
	bordas[a] = true
	seguradas[a] = seguradas.get(a, 0) + 1

func soltar(a: String) -> void:
	var n: int = seguradas.get(a, 0) - 1
	if n <= 0:
		seguradas.erase(a)
	else:
		seguradas[a] = n

func segurando(a: String) -> bool:
	return seguradas.has(a)

func _unhandled_input(ev: InputEvent) -> void:
	if ev is InputEventKey and not ev.echo:
		var k: int = ev.physical_keycode if ev.physical_keycode != 0 else ev.keycode
		if ev.pressed:
			teclas[k] = true
			if TECLAS.has(k):
				apertar(TECLAS[k])
			qualquer.emit()
		else:
			teclas.erase(k)
			if TECLAS.has(k):
				soltar(TECLAS[k])
	elif ev is InputEventMouseButton and not modo_toque:
		var a := ""
		match ev.button_index:
			MOUSE_BUTTON_LEFT: a = "light"
			MOUSE_BUTTON_MIDDLE: a = "lock"
			MOUSE_BUTTON_RIGHT: a = "heavy"
		if a != "":
			if ev.pressed:
				apertar(a)
				qualquer.emit()
			else:
				soltar(a)
	elif ev is InputEventMouseMotion and not modo_toque:
		if Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
			olhar += Vector2(ev.relative.x * 0.0032, ev.relative.y * 0.0026)
		elif ev.button_mask & MOUSE_BUTTON_MASK_MIDDLE:
			olhar += Vector2(ev.relative.x * 0.005, ev.relative.y * 0.004)

func _tecla(k: int) -> bool:
	return teclas.has(k)

## Estado do quadro, no formato do JS; limpa as bordas e o olhar acumulado.
func ler() -> Dictionary:
	var x := (1.0 if _tecla(KEY_D) or _tecla(KEY_RIGHT) else 0.0) - (1.0 if _tecla(KEY_A) or _tecla(KEY_LEFT) else 0.0)
	var y := (1.0 if _tecla(KEY_W) or _tecla(KEY_UP) else 0.0) - (1.0 if _tecla(KEY_S) or _tecla(KEY_DOWN) else 0.0)
	var corre := segurando("sprint")
	if analogico != Vector2.ZERO:
		x = analogico.x
		y = analogico.y
		corre = corre or analogico_corre
	for dev in Input.get_connected_joypads():
		var zm := func(v: float) -> float: return 0.0 if absf(v) < 0.18 else v
		var ax: float = zm.call(Input.get_joy_axis(dev, JOY_AXIS_LEFT_X))
		var ay: float = zm.call(Input.get_joy_axis(dev, JOY_AXIS_LEFT_Y))
		if ax != 0.0 or ay != 0.0:
			x = ax
			y = -ay
		olhar += Vector2(zm.call(Input.get_joy_axis(dev, JOY_AXIS_RIGHT_X)) * 0.05, zm.call(Input.get_joy_axis(dev, JOY_AXIS_RIGHT_Y)) * 0.035)
		var antes: Dictionary = _pad_antes.get(dev, {})
		for par in CONTROLE:
			var agora := Input.is_joy_button_pressed(dev, par[0])
			var era: bool = antes.get(par[0], false)
			if agora and not era:
				apertar(par[1])
				qualquer.emit()
			elif era and not agora:
				soltar(par[1])
			antes[par[0]] = agora
		# gatilhos: L2 chute, R2 cura (eixos no Godot)
		for g in [[JOY_AXIS_TRIGGER_LEFT, "kick"], [JOY_AXIS_TRIGGER_RIGHT, "heal"]]:
			var no := Input.get_joy_axis(dev, g[0]) > 0.5
			if no and not _gatilhos[g[1]]:
				apertar(g[1])
			elif _gatilhos[g[1]] and not no:
				soltar(g[1])
			_gatilhos[g[1]] = no
		_pad_antes[dev] = antes
		if Vector2(ax, ay).length() > 0.95 and Input.is_joy_button_pressed(dev, JOY_BUTTON_LEFT_STICK):
			corre = true
	var l := sqrt(x * x + y * y)
	if l > 1.0:
		x /= l
		y /= l
	var out := {
		"x": x, "y": y,
		"sprint": corre or segurando("sprint"),
		"light": bordas.has("light"),
		"heavy": bordas.has("heavy"),
		"heavyHeld": segurando("heavy"),
		"lightHeld": segurando("light"),
		"swap": bordas.has("swap"),
		"dodge": bordas.has("dodge"),
		"block": segurando("block"),
		"blockPressed": bordas.has("block"),
		"kick": bordas.has("kick"),
		"jump": bordas.has("jump"),
		"heal": bordas.has("heal"),
		"interact": bordas.has("interact"),
		"bag": bordas.has("bag"),
		"lock": bordas.has("lock"),
		"lookX": olhar.x,
		"lookY": olhar.y,
	}
	bordas.clear()
	olhar = Vector2.ZERO
	return out

## Limpa tudo (pausa, troca de tela).
func zerar() -> void:
	bordas.clear()
	seguradas.clear()
	teclas.clear()
	analogico = Vector2.ZERO
	analogico_corre = false
	olhar = Vector2.ZERO
