class_name ToqueJogo
extends Control
## Controle de toque na horizontal (porte do `setupTouch` de coroas/src/lamina/input.js e do
## #pad de lamina.css): analógico à esquerda que nasce onde o polegar encosta (na borda = corrida),
## arrastar na metade direita gira a câmera, e os botões □ △ ○ ✕, L1 (esquiva), R1 (mira), Cura e
## Arco/Espada à direita. Os botões vão para o autoload `Entrada` (apertar/soltar), o analógico
## para `Entrada.analogico`. Multitoque lido em `_input` (cada dedo pelo seu índice).

## raio do analógico (unidades da tela base 1280×720; no navegador 62 px CSS)
const R := 84.0
## giro da câmera por unidade arrastada (rad)
const OLHAR := Vector2(0.0048, 0.0037)
## escala do controle (polegares)
var escala := 1.25

## botões: ação, forma, centro relativo ao canto inferior direito (px base), raio ou tamanho
var botoes := [
	{"act": "heavy", "forma": "tri", "c": Vector2(-118, -186), "r": 36.0, "cor": Color(0.25, 0.84, 0.64), "rot": "Forte"},
	{"act": "jump", "forma": "crs", "c": Vector2(-118, -42), "r": 36.0, "cor": Color(0.5, 0.7, 1.0), "rot": "Pulo"},
	{"act": "light", "forma": "sq", "c": Vector2(-190, -114), "r": 36.0, "cor": Color(1.0, 0.56, 0.82), "rot": "Ataque"},
	{"act": "block", "forma": "cir", "c": Vector2(-46, -114), "r": 36.0, "cor": Color(1.0, 0.35, 0.39), "rot": "Defesa"},
	{"act": "dodge", "forma": "sh", "c": Vector2(-183, -243), "tam": Vector2(86, 38), "rot": "Esquiva", "tit": "L1"},
	{"act": "lock", "forma": "sh", "c": Vector2(-51, -243), "tam": Vector2(86, 38), "rot": "Mira", "tit": "R1"},
	{"act": "heal", "forma": "pq", "c": Vector2(-199, -29), "r": 24.0, "rot": "Cura"},
	{"act": "swap", "forma": "troca", "c": Vector2(-191, -187), "tam": Vector2(52, 46), "rot": "Arco"},
]
const ROTULOS := {
	"sword": {"heavy": "Forte", "block": "Defesa", "light": "Ataque", "swap": "Arco"},
	"bow": {"heavy": "Tenso", "block": "Expl.·Trovão", "light": "Tiro", "swap": "Espada"},
}

var _dedos := {}            # índice → { tipo: "stick" | "olhar" | "botao", ... }
var _stick_on := false
var _stick_c := Vector2.ZERO
var _stick_p := Vector2.ZERO
var _baixo := {}            # ação → true (desenho)
var arma := "sword"
var fonte: Font
## texto do que dá para fazer perto (prompt da jornada); vazio = sem botão "Usar"
var usar := ""
var usar_bloqueado := false

func _ready() -> void:
	set_anchors_preset(Control.PRESET_FULL_RECT)
	mouse_filter = Control.MOUSE_FILTER_IGNORE
	fonte = ThemeDB.fallback_font

func definir_arma(a: String) -> void:
	if a == arma:
		return
	arma = a
	for b in botoes:
		var t: String = ROTULOS.get(a, {}).get(b.act, "")
		if t != "":
			b.rot = t
	queue_redraw()

func _canto() -> Vector2:
	var s := get_viewport_rect().size
	return Vector2(s.x - 10.0, s.y - 8.0)

func _centro(b: Dictionary) -> Vector2:
	return _canto() + b.c * escala

func _acertou(b: Dictionary, p: Vector2) -> bool:
	var c := _centro(b)
	if b.has("r"):
		return p.distance_to(c) <= (b.r + 8.0) * escala
	var h: Vector2 = b.tam * escala * 0.5 + Vector2(6, 6)
	return absf(p.x - c.x) <= h.x and absf(p.y - c.y) <= h.y

func _input(ev: InputEvent) -> void:
	if not visible:
		return
	if ev is InputEventScreenTouch:
		var i: int = ev.index
		if ev.pressed:
			Entrada.modo_toque = true
			Entrada.qualquer.emit()
			if usar != "" and _rect_usar().grow(8.0).has_point(ev.position):
				_dedos[i] = {"tipo": "botao", "act": "interact"}
				Entrada.apertar("interact")
				_baixo["interact"] = true
				get_viewport().set_input_as_handled()
				queue_redraw()
				return
			for b in botoes:
				if _acertou(b, ev.position):
					_dedos[i] = {"tipo": "botao", "act": b.act}
					Entrada.apertar(b.act)
					_baixo[b.act] = true
					get_viewport().set_input_as_handled()
					queue_redraw()
					return
			var tem_stick := false
			var tem_olhar := false
			for d in _dedos.values():
				tem_stick = tem_stick or d.tipo == "stick"
				tem_olhar = tem_olhar or d.tipo == "olhar"
			if ev.position.x < get_viewport_rect().size.x * 0.42 and not tem_stick:
				_dedos[i] = {"tipo": "stick"}
				_stick_on = true
				_stick_c = ev.position
				_stick_p = ev.position
			elif not tem_olhar:
				_dedos[i] = {"tipo": "olhar", "u": ev.position}
			get_viewport().set_input_as_handled()
			queue_redraw()
		else:
			_soltar_dedo(i)
	elif ev is InputEventScreenDrag:
		var d = _dedos.get(ev.index)
		if d == null:
			return
		if d.tipo == "stick":
			var dv: Vector2 = ev.position - _stick_c
			var l := dv.length()
			if l > R * 1.35:
				_stick_c += dv / l * (l - R * 1.35)
				dv = ev.position - _stick_c
			var ll := dv.length()
			Entrada.analogico = Vector2(dv.x / R, -dv.y / R).limit_length(1.0)
			Entrada.analogico_corre = ll > R * 1.15
			_stick_p = ev.position
			queue_redraw()
		elif d.tipo == "olhar":
			var dd: Vector2 = ev.position - d.u
			Entrada.olhar += Vector2(dd.x * OLHAR.x, dd.y * OLHAR.y)
			d.u = ev.position
		get_viewport().set_input_as_handled()

func _soltar_dedo(i: int) -> void:
	var d = _dedos.get(i)
	if d == null:
		return
	_dedos.erase(i)
	if d.tipo == "botao":
		Entrada.soltar(d.act)
		_baixo.erase(d.act)
	elif d.tipo == "stick":
		_stick_on = false
		Entrada.analogico = Vector2.ZERO
		Entrada.analogico_corre = false
	queue_redraw()

## Solta tudo (pausa, perda de foco).
func zerar() -> void:
	for i in _dedos.keys():
		_soltar_dedo(i)

func _notification(what: int) -> void:
	if what == NOTIFICATION_APPLICATION_FOCUS_OUT:
		zerar()

## Botão "Usar" do prompt da jornada: no meio, acima da base da tela (jPrompt do navegador).
func _rect_usar() -> Rect2:
	var sz := get_viewport_rect().size
	var tam := int(14 * escala)
	var lw := fonte.get_string_size(usar, HORIZONTAL_ALIGNMENT_LEFT, -1, tam).x + 92.0 * escala
	var h := 44.0 * escala
	return Rect2(Vector2(sz.x * 0.5 - lw * 0.5, sz.y * 0.7 - h * 0.5), Vector2(lw, h))

## Define o prompt (texto vazio esconde o botão).
func definir_usar(t: String, bloqueado: bool) -> void:
	if t == usar and bloqueado == usar_bloqueado:
		return
	usar = t
	usar_bloqueado = bloqueado
	queue_redraw()

func _texto(pos: Vector2, t: String, tam: int, cor: Color) -> void:
	var s := fonte.get_string_size(t, HORIZONTAL_ALIGNMENT_LEFT, -1, tam)
	draw_string(fonte, pos - Vector2(s.x / 2.0, -tam * 0.35), t, HORIZONTAL_ALIGNMENT_LEFT, -1, tam, cor)

func _draw() -> void:
	var sz := get_viewport_rect().size
	# analógico: parado em 18 % × 68 % quando ninguém toca (fraco); vivo onde o polegar está
	var c := _stick_c if _stick_on else Vector2(sz.x * 0.16, sz.y * 0.7)
	var a := 1.0 if _stick_on else 0.45
	draw_circle(c, R * 0.95, Color(0, 0, 0, 0.18 * a))
	draw_arc(c, R * 0.95, 0, TAU, 48, Color(1, 0.9, 0.78, 0.35 * a), 2.0)
	var k := Vector2.ZERO
	if _stick_on:
		var dv := _stick_p - _stick_c
		k = dv.limit_length(R)
	draw_circle(c + k, R * 0.42, Color(1, 0.92, 0.82, 0.55 * a))
	if usar != "":
		var ru := _rect_usar()
		var baixo_u := _baixo.has("interact")
		draw_rect(ru, Color(0.45, 0.2, 0.12, 0.85) if baixo_u else Color(0.06, 0.04, 0.03, 0.7))
		draw_rect(ru, Color(1, 0.84, 0.6, 0.35 if usar_bloqueado else 0.7), false, 2.0)
		var kc := Vector2(ru.position.x + 34.0 * escala, ru.get_center().y)
		draw_rect(Rect2(kc - Vector2(26, 15) * escala, Vector2(52, 30) * escala), Color(1, 0.86, 0.62, 0.9))
		_texto(kc, "Usar", int(12 * escala), Color(0.12, 0.07, 0.04))
		var cor_t := Color(0.95, 0.9, 0.84, 0.5 if usar_bloqueado else 1.0)
		draw_string(fonte, Vector2(kc.x + 34.0 * escala, ru.get_center().y + 14 * escala * 0.35), usar, HORIZONTAL_ALIGNMENT_LEFT, -1, int(14 * escala), cor_t)
	for b in botoes:
		var p := _centro(b)
		var baixo: bool = _baixo.has(b.act)
		match b.forma:
			"tri", "crs", "sq", "cir":
				var r: float = b.r * escala * (0.92 if baixo else 1.0)
				draw_circle(p, r, Color(0.47, 0.24, 0.2, 0.85) if baixo else Color(0.12, 0.1, 0.1, 0.62))
				draw_arc(p, r, 0, TAU, 40, Color(1, 0.84, 0.69) if baixo else Color(1, 0.92, 0.84, 0.38), 2.0)
				var s := r * 0.42
				var cor: Color = b.cor
				var q := p + Vector2(0, -r * 0.12)
				match b.forma:
					"tri":
						var pts := PackedVector2Array([q + Vector2(0, -s), q + Vector2(s * 1.05, s * 0.78), q + Vector2(-s * 1.05, s * 0.78), q + Vector2(0, -s)])
						draw_polyline(pts, cor, 4.0)
					"crs":
						draw_line(q + Vector2(-s, -s), q + Vector2(s, s), cor, 4.0)
						draw_line(q + Vector2(s, -s), q + Vector2(-s, s), cor, 4.0)
					"sq":
						draw_rect(Rect2(q - Vector2(s, s) * 0.85, Vector2(s, s) * 1.7), cor, false, 4.0)
					"cir":
						draw_arc(q, s * 0.9, 0, TAU, 32, cor, 4.0)
				_texto(p + Vector2(0, r * 0.58), b.rot, int(11 * escala), Color(0.95, 0.9, 0.84, 0.9))
			"sh", "troca":
				var t: Vector2 = b.tam * escala
				var rc := Rect2(p - t / 2.0, t)
				var fundo := Color(0.59, 0.16, 0.12, 0.7) if baixo else Color(0.07, 0.05, 0.05, 0.6)
				var borda := Color(1, 0.84, 0.69) if baixo else Color(1, 0.92, 0.84, 0.35)
				if b.forma == "troca":
					fundo = Color(0.78, 0.59, 0.2, 0.65) if baixo else Color(0.16, 0.1, 0.04, 0.6)
					borda = Color(1, 0.84, 0.47, 0.6)
				draw_rect(rc, fundo)
				draw_rect(rc, borda, false, 2.0)
				if b.has("tit"):
					_texto(p + Vector2(-t.x * 0.22, 0), b.tit, int(14 * escala), Color(0.95, 0.9, 0.84))
					_texto(p + Vector2(t.x * 0.16, 0), b.rot, int(10 * escala), Color(0.95, 0.9, 0.84, 0.85))
				else:
					_texto(p, b.rot, int(11 * escala), Color(0.95, 0.9, 0.84))
			"pq":
				var r: float = b.r * escala
				draw_circle(p, r, Color(0.75, 0.47, 0.16, 0.6) if baixo else Color(0.08, 0.04, 0.04, 0.5))
				draw_arc(p, r, 0, TAU, 32, Color(1, 0.88, 0.75, 0.4), 2.0)
				_texto(p, b.rot, int(11 * escala), Color(0.95, 0.9, 0.84))
