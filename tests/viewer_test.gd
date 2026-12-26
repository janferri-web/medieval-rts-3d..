extends SceneTree
## Testa o visualizador como um usuario: todos os botoes e as 143 animacoes.
## Uso: godot --headless -s res://tests/viewer_test.gd
var main: Node
var n := 0
var fails: Array[String] = []
func check(c: bool, msg: String) -> void:
	if not c: fails.append(msg)
func _initialize():
	main = load("res://scenes/viewer.tscn").instantiate()
	root.add_child(main)
func _process(_d):
	n += 1
	if n == 3:
		var total: int = main.entries.size()
		check(total == 143, "esperava 143 animacoes na lista, achei %d" % total)
		check(main.item_list.item_count == total, "lista com %d itens" % main.item_list.item_count)
		# Proxima em todas e volta ao inicio
		for i in total:
			main._step(1)
			check(main.samurai.anim.assigned_animation == main.entries[main.index][0], "nao tocou " + main.entries[main.index][0])
			var want_hand: bool = main.entries[main.index][3]
			check(main.samurai.sword_in_hand == want_hand, "espada errada (Auto) em " + main.entries[main.index][0])
		check(main.index == 0, "depois de 143 'Proxima' deveria voltar ao inicio")
		main._step(-1)
		check(main.index == total - 1, "'Anterior' no inicio deveria ir para o fim")
		# Modos da espada
		main._cycle_sword()
		check(main.samurai.sword_in_hand, "modo Mao: espada deveria estar na mao")
		check(main.samurai.katana.get_parent() == main.samurai.hand_slot, "katana nao esta presa na mao")
		main._cycle_sword()
		check(not main.samurai.sword_in_hand, "modo Bainha: espada deveria estar guardada")
		check(main.samurai.katana.get_parent() == main.samurai.hip_slot, "katana nao esta na bainha")
		main._cycle_sword()
		check(main.sword_btn.text == "Espada: Auto", "botao da espada nao voltou para Auto")
		# Velocidade
		for k in 3: main._cycle_speed()
		check(main.speed_btn.text == "Vel 1x", "velocidade nao voltou para 1x")
		# Pausa + barra de tempo
		main.index = 1; main._play_current()
		main._toggle_pause()
		check(main.paused and main.pause_btn.text == "Tocar", "pausa nao funcionou")
		main.scrubbing = true
		main._on_scrub(0.2)
		main.scrubbing = false
		check(absf(main.samurai.anim.current_animation_position - 0.2) < 0.01, "barra de tempo nao moveu a animacao")
		main._toggle_pause()
		check(not main.paused and main.samurai.anim.is_playing(), "nao voltou a tocar")
		# Lista
		main._toggle_list()
		check(main.list_panel.visible, "lista nao abriu")
		main.item_list.item_selected.emit(10)
		check(main.index == 10 and main.samurai.anim.assigned_animation == main.entries[10][0], "selecionar na lista nao tocou")
		main._toggle_list()
		main._toggle_orbit(); main._toggle_orbit()
	if n == 3 + 240:
		# depois de 4 s tocando, a animacao continua (replay automatico)
		check(main.samurai.anim.is_playing() or main.replay_timer >= 0.0, "animacao parou e nao repetiu")
		for f in fails: print("FALHOU: ", f)
		print("viewer_test: %d falhas" % fails.size())
		quit(1 if fails.size() > 0 else 0)
	return false
