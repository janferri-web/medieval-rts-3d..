# Executor dos testes da simulação (sem tela):
#   godot --headless --path lamina-godot -s tests/rodar.gd            # todos
#   godot --headless --path lamina-godot -s tests/rodar.gd -- combate # só tests/test_combate.gd
#   godot --headless --path lamina-godot -s tests/rodar.gd -- prova morto  # só os testes com "morto" no nome
# Sai com código 1 se algum teste falhar (ou abortar com erro de execução).
extends SceneTree

const Apoio = preload("res://tests/apoio.gd")


func _init() -> void:
	var filtro := ""
	var filtroTeste := ""
	var args := OS.get_cmdline_user_args()
	if args.size() > 0:
		filtro = args[0]
	if args.size() > 1:
		filtroTeste = args[1]
	var arquivos := []
	var dir := DirAccess.open("res://tests")
	for f in dir.get_files():
		if f.begins_with("test_") and f.ends_with(".gd") and (filtro == "" or f.contains(filtro)):
			arquivos.append(f)
	arquivos.sort()
	var total := 0
	var falhou := 0
	var t0 := Time.get_ticks_msec()
	for f in arquivos:
		var S = load("res://tests/" + f)
		if S == null or not S.can_instantiate():
			printerr("NÃO CARREGOU: ", f)
			falhou += 1
			continue
		var suite = S.new()
		print("== ", f)
		for m in suite.get_method_list():
			var nome: String = m.name
			if not nome.begins_with("test_") or (filtroTeste != "" and not nome.contains(filtroTeste)):
				continue
			total += 1
			var A = Apoio.new()
			A.nome_atual = f + "::" + nome
			var tm := Time.get_ticks_msec()
			var r = suite.call(nome, A)
			var ms := Time.get_ticks_msec() - tm
			if r != true:
				A.falhas.append(A.nome_atual + ": abortou (erro de execução)")
			if A.falhas.is_empty():
				print("  ok   ", nome, "  (", ms, " ms)")
			else:
				falhou += 1
				print("  FALHA ", nome, "  (", ms, " ms)")
				for x in A.falhas:
					printerr("       ", x)
	print("\n%d testes, %d falhas (%.1f s)" % [total, falhou, (Time.get_ticks_msec() - t0) / 1000.0])
	quit(1 if falhou > 0 else 0)
