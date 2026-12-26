class_name Perfil
extends Node
## Diagnostico das versoes de desenvolvimento (recurso de exportacao "diagnostico";
## no computador, argumento --perfil). Na versao comum este no nem existe.
## Anota memoria e desenho a cada etapa e a cada 5 s de jogo, direto no arquivo:
## se o jogo fechar, o que ja foi escrito fica. A tela inicial mostra e copia.
##
## Quatro medidas que nao sao a mesma coisa:
##   processo = tudo o que o Android cobra deste aplicativo (RSS; PSS quando ha)
##   motor    = o que o Godot pediu ao sistema
##   video    = texturas + malhas, contadas pelo Godot
##   livre    = o que sobra no aparelho inteiro (inclui o que o driver gasta)

const FILE := "user://perfil.txt"
const OLD := "user://perfil_antes.txt"
const EVERY := 5.0
const HEAD := "tempo;etapa;processo;pico;pss;motor;texturas;malhas;livre;nos;recursos;desenhos;triangulos;fps;pior_ms;inimigos"
## Passeio automatico: [mapa, pontos por onde passar]
const TOUR := [
	["abrigo", [Vector2(0, 74), Vector2(0, 30), Vector2(0, -28), Vector2(-40, -60), Vector2(40, -80), Vector2(0, -150)]],
	["caverna", []], ["abrigo", [Vector2(0, -28)]], ["caverna", []], ["abrigo", [Vector2(0, -28), Vector2(40, -80)]],
]

static var me: Perfil = null
static var peak := {}  # medida -> [valor, etapa]

var beat := 0.0
var frames := 0
var worst := 0.0
var last := 0
var rush := 1.0  # o teste automatico no computador anda mais rapido
var alone := false  # o passeio esta no comando


static func wanted() -> bool:
	return OS.has_feature("diagnostico") or "--perfil" in OS.get_cmdline_user_args()


static func open(tree: SceneTree) -> void:
	if me or not wanted():
		return
	if FileAccess.file_exists(FILE):
		DirAccess.rename_absolute(FILE, OLD)
	var f := FileAccess.open(FILE, FileAccess.WRITE)
	if f:
		f.store_line(device())
		f.store_line(HEAD)
		f.close()
	me = Perfil.new()
	me.name = "Perfil"
	me.process_mode = Node.PROCESS_MODE_ALWAYS
	tree.root.add_child.call_deferred(me)
	step("tela inicial")
	for a in OS.get_cmdline_user_args():
		if a.begins_with("--passeio"):
			me.rush = float(a.get_slice("=", 1)) if "=" in a else 1.0
			me.tour.call_deferred()


static func device() -> String:
	var info := _table("/proc/meminfo")
	return "%s | %s %s | %s | %s | RAM %d MB | video %s, %s | qualidade %s" % [
		ProjectSettings.get_setting("application/config/name"), OS.get_model_name(), OS.get_name(), OS.get_version(), Engine.get_version_info()["string"],
		int(info.get("MemTotal", 0)) / 1024, RenderingServer.get_video_adapter_name(), RenderingServer.get_video_adapter_api_version(), Quality.NAMES[Quality.level]]


## Arquivos "Nome:  123 kB" do sistema.
static func _table(path: String) -> Dictionary:
	var out := {}
	var f := FileAccess.open(path, FileAccess.READ)
	while f and not f.eof_reached():
		var l := f.get_line()
		if ":" in l:
			out[l.get_slice(":", 0)] = int(l.get_slice(":", 1))
	return out


static func _m(id: Performance.Monitor) -> float:
	return Performance.get_monitor(id)


static func _mb(id: Performance.Monitor) -> int:
	return roundi(_m(id) / 1048576.0)


## PSS do Android: ja divide o que e compartilhado e, em muitos aparelhos, inclui o video.
static func _pss() -> int:
	if OS.get_name() != "Android" or not Engine.has_singleton("JavaClassWrapper"):
		return 0
	var c: Variant = Engine.get_singleton("JavaClassWrapper").wrap("android.os.Debug")
	if c == null or not c.has_java_method("getPss"):
		return 0
	var v: Variant = c.getPss()
	return int(v) / 1024 if v != null else 0


static func step(what: String) -> void:
	if me == null:
		return
	var own := _table("/proc/self/status")
	var all := _table("/proc/meminfo")
	var row := {
		"processo": int(own.get("VmRSS", 0)) / 1024, "pico": int(own.get("VmHWM", 0)) / 1024, "pss": _pss(),
		"motor": _mb(Performance.MEMORY_STATIC), "texturas": _mb(Performance.RENDER_TEXTURE_MEM_USED), "malhas": _mb(Performance.RENDER_BUFFER_MEM_USED),
		"livre": int(all.get("MemAvailable", 0)) / 1024, "nos": int(_m(Performance.OBJECT_NODE_COUNT)), "recursos": int(_m(Performance.OBJECT_RESOURCE_COUNT)),
		"desenhos": int(_m(Performance.RENDER_TOTAL_DRAW_CALLS_IN_FRAME)), "triangulos": int(_m(Performance.RENDER_TOTAL_PRIMITIVES_IN_FRAME)),
		"fps": roundi(me.frames / maxf(me.beat, 0.001)) if me.frames > 5 else 0, "pior_ms": roundi(me.worst), "inimigos": me.foes(),
	}
	for k: String in ["processo", "motor", "texturas", "malhas"]:
		if row[k] > peak.get(k, [0, ""])[0]:
			peak[k] = [row[k], what]
	if row["livre"] < peak.get("livre", [INF, ""])[0]:
		peak["livre"] = [row["livre"], what]
	var line := "%.1f;%s" % [Time.get_ticks_msec() / 1000.0, what]
	for k: String in row:
		line += ";" + str(row[k])
	var f := FileAccess.open(FILE, FileAccess.READ_WRITE)
	if f:
		f.seek_end()
		f.store_line(line)
	if OS.get_name() != "Android":
		print("PERFIL ", line)


## Quantos inimigos estao de fato agindo.
func foes() -> int:
	if not is_inside_tree():
		return 0
	var n := 0
	for e in get_tree().get_nodes_in_group("enemies"):
		if e is Node and (e as Node).can_process():
			n += 1
	return n


func _process(_delta: float) -> void:
	var now := Time.get_ticks_usec()
	var ms := (now - last) / 1000.0
	if last > 0 and ms < 3000.0:
		frames += 1
		beat += ms / 1000.0
		worst = maxf(worst, ms)
	last = now
	if beat >= EVERY:
		var g := get_tree().current_scene as Game
		if g and g.valley and g.player and Loading.on == null:
			step("jogo: " + g.valley.place_name(g.player.global_position))
		beat = 0.0
		frames = 0
		worst = 0.0


func _notification(what: int) -> void:
	match what:
		NOTIFICATION_APPLICATION_PAUSED:
			step("foi para o fundo")
		NOTIFICATION_APPLICATION_RESUMED:
			step("voltou")
			last = 0
		NOTIFICATION_OS_MEMORY_WARNING:
			step("O APARELHO AVISOU: POUCA MEMORIA")


# ------------------------------------------------------------ passeio

func _wait(s: float) -> void:
	await get_tree().create_timer(s / rush, true, false, true).timeout


## Anda sozinho por todos os mapas e volta: mostra picos e se algo fica preso.
func tour() -> void:
	alone = true
	await _wait(1.0)
	for i in TOUR.size():
		var t: Array = TOUR[i]
		Loading.open(get_tree())
		await get_tree().process_frame
		await get_tree().process_frame
		if i == 0:
			Game.fresh()
		else:
			Game.carry = (get_tree().current_scene as Game).luggage()
		Game.map = t[0]
		Game.door = ""
		get_tree().change_scene_to_file("res://scenes/main.tscn")
		await get_tree().process_frame
		await get_tree().process_frame
		step("mapa anterior solto")
		while Loading.on:
			await get_tree().process_frame
		await _wait(3.0)
		var g := get_tree().current_scene as Game
		step("passeio %d: %s" % [i + 1, Meter.TITLES[Game.map]])
		for p: Vector2 in t[1]:
			g.player.global_position = Vector3(p.x, g.valley.ground(p.x, p.y) + 0.3, p.y)
			await _wait(4.0)
			step("passeio %d: %s" % [i + 1, g.valley.place_name(g.player.global_position)])
	get_tree().change_scene_to_file("res://scenes/inicio.tscn")
	await _wait(2.0)
	step("passeio: de volta a tela inicial")
	alone = false
	if "--sair" in OS.get_cmdline_user_args():
		get_tree().quit()


# ------------------------------------------------------------ relatorio

## Erros do motor na ultima partida (o Godot guarda os registros antigos).
static func errors(name_part := "") -> PackedStringArray:
	var out := PackedStringArray()
	var dir := "user://logs/"
	var files := Array(DirAccess.get_files_at(dir)).filter(func(f: String) -> bool: return f.begins_with("godot") and f != "godot.log")
	files.sort()
	if files.is_empty():
		return out
	var seen := {}
	for l in FileAccess.get_file_as_string(dir + files[-1]).split("\n"):
		if (l.contains("ERROR") or l.contains("WARNING") or l.contains("CRASH") or l.contains("Vulkan")) and not seen.has(l) and l.contains(name_part):
			seen[l] = true
			out.append(l.left(220))
	return out.slice(-25)


static func report() -> String:
	var t := PackedStringArray(["=== SAMURAI SOMBRIO: DIAGNOSTICO ===", device()])
	var why: Variant = Diary.reason()
	t.append("Ultimo fechamento:" + (why if why is String and why != "" else " o aparelho nao informou"))
	for f: Array in [["PARTIDA ANTERIOR", OLD], ["DESDE QUE ABRIU", FILE]]:
		if FileAccess.file_exists(f[1]):
			t.append("--- " + f[0])
			var lines := FileAccess.get_file_as_string(f[1]).strip_edges().split("\n")
			if lines.size() > 90:  # o comeco (carregamento) e o fim (o que importa num fechamento)
				lines = lines.slice(0, 40) + PackedStringArray(["..."]) + lines.slice(-48)
			t.append_array(lines)
	var e := errors()
	if not e.is_empty():
		t.append("--- ERROS DO MOTOR NA PARTIDA ANTERIOR")
		t.append_array(e)
	return "\n".join(t)


## Tela com o relatorio e o botao de copiar.
static func sheet() -> Control:
	var back := ColorRect.new()
	back.name = "Diagnostico"
	back.color = Color(0.02, 0.03, 0.07)
	back.set_anchors_preset(Control.PRESET_FULL_RECT)
	var box := VBoxContainer.new()
	box.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT, Control.PRESET_MODE_MINSIZE, 24)
	box.add_theme_constant_override("separation", 12)
	back.add_child(box)
	var row := HBoxContainer.new()
	row.add_theme_constant_override("separation", 14)
	box.add_child(row)
	var text := report()
	for b: String in ["Copiar tudo", "Fechar"]:
		var btn := Button.new()
		btn.name = b.replace(" ", "")
		btn.text = b
		btn.custom_minimum_size = Vector2(240, 62)
		Inventory.dress(btn, Inventory.font("forte"), 24)
		btn.pressed.connect(func():
			if b == "Fechar":
				back.queue_free()
			else:
				DisplayServer.clipboard_set(text)
				btn.text = "Copiado! Cole no chat")
		row.add_child(btn)
	var l := RichTextLabel.new()
	l.text = text
	l.size_flags_vertical = Control.SIZE_EXPAND_FILL
	l.add_theme_font_size_override("normal_font_size", 15)
	box.add_child(l)
	return back
