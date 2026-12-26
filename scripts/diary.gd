class_name Diary
extends Node
## Anota no celular em que ponto o jogo esta. Se ele fechar sozinho, a tela
## inicial mostra a ultima anotacao e o motivo que o Android guardou.
## Tudo fica so no aparelho.

const FILE := "user://andamento.txt"

static var path := FILE
static var _note := ""
static var _on := false


## Liga as anotacoes; devolve o relato se da ultima vez o jogo fechou sozinho.
static func start(tree: SceneTree) -> String:
	var said := ""
	if not _on:
		_on = true
		if FileAccess.file_exists(path):
			var old := FileAccess.get_file_as_string(path)
			if old.begins_with("aberto"):
				said = old.trim_prefix("aberto").strip_edges()
		var me := Diary.new()
		me.name = "Diary"
		me.process_mode = Node.PROCESS_MODE_ALWAYS
		tree.root.add_child.call_deferred(me)
		mark("tela inicial")
	return said


static func mark(what: String) -> void:
	if _on:
		_note = "%s  (%s, %s)" % [what, _clock(), _memory()]
		_write("aberto")
	Perfil.step(what)


static func _write(state: String) -> void:
	var f := FileAccess.open(path, FileAccess.WRITE)
	if f:
		f.store_string(state + "\n" + _note)


static func _clock() -> String:
	return "%.1f s" % (Time.get_ticks_msec() / 1000.0)


static func _memory() -> String:
	var f := FileAccess.open("/proc/self/status", FileAccess.READ)
	while f and not f.eof_reached():
		var l := f.get_line()
		if l.begins_with("VmRSS"):
			return "%d MB" % (int(l) / 1024)
	return "? MB"


## Android 11 em diante guarda por que cada aplicativo terminou.
static func reason() -> Variant:
	if not Engine.has_singleton("AndroidRuntime"):
		return ""
	var app: Variant = Engine.get_singleton("AndroidRuntime").getApplicationContext()
	var boss: Variant = app.getSystemService("activity") if app else null
	if boss == null or not boss.has_java_method("getHistoricalProcessExitReasons"):
		return ""
	var list: Variant = boss.getHistoricalProcessExitReasons(app.getPackageName(), 0, 1)
	if list == null or int(list.size()) == 0:
		return ""
	var e: Variant = list.call("get", 0)
	if e == null:
		return ""
	var why: String = {1: "saiu", 2: "sinal", 3: "faltou memória", 4: "erro no Java", 5: "erro no motor", 6: "ficou parado demais", 9: "uso excessivo", 10: "fechado por alguém"}.get(int(e.getReason()), "outro")
	return "\nAndroid: %s (%d/%d), %d MB, %s" % [why, e.getReason(), e.getStatus(), int(e.getRss()) / 1024, str(e.getDescription()).left(90)]


func _notification(what: int) -> void:
	match what:
		NOTIFICATION_APPLICATION_PAUSED, NOTIFICATION_WM_CLOSE_REQUEST, NOTIFICATION_WM_GO_BACK_REQUEST, NOTIFICATION_EXIT_TREE:
			_write("fechado")
		NOTIFICATION_APPLICATION_RESUMED:
			_write("aberto")
