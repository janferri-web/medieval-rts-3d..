# Teste rápido da região gerada (sem tela): carrega data/mata_sem_volta pela sim, monta a navegação
# ("astar", a do jogo) e procura caminho da largada à Torre Final e entre os nós vizinhos do grafo do
# m1_prova.json; mede também cada rota inteira. Não escreve nada.
#
#   godot --headless --path lamina-godot -s res://tools/mata_sem_volta/teste_regiao.gd
#
# Sai com código 1 se faltar caminho em alguma aresta ou rota.
extends SceneTree

const Regiao = preload("res://sim/regiao.gd")
const Nav = preload("res://sim/jornada/navegacao.gd")


func _comprimento(c: Array, ax: float, az: float) -> float:
	var L := 0.0
	var px := ax
	var pz := az
	for p in c:
		L += Vector2(p[0] - px, p[1] - pz).length()
		px = p[0]
		pz = p[1]
	return L


func _init() -> void:
	var t0 := Time.get_ticks_msec()
	var R := Regiao.carregar("res://data/mata_sem_volta", false)
	var T = R.terreno
	print("região: %s  grade %dx%d  superfícies %d  obstáculos %d  paredes %d  (%d ms)" % [
		R.nome, T.nx, T.nz, T.superficies.size(), T.obstaculos.size(), T.paredes.size(), Time.get_ticks_msec() - t0])
	t0 = Time.get_ticks_msec()
	var nav = Nav.new(T, {"motor": "astar"})
	print("navegação astar montada em %d ms" % (Time.get_ticks_msec() - t0))
	var M: Dictionary = JSON.parse_string(FileAccess.get_file_as_string("res://data/missoes/m1_prova.json"))
	var nos := {}
	for n in M.grafo.nos:
		nos[n.id] = n
	var falhas := 0
	# largada → torre
	var I: Dictionary = R.inicio
	var F: Dictionary = M.fim
	t0 = Time.get_ticks_msec()
	var c = nav.caminho(I.x, I.z, F.x, F.z)
	if c == null:
		print("FALHA: sem caminho da largada à Torre Final")
		falhas += 1
	else:
		print("largada → Torre Final: %.0f m (%d pontos, %d ms)" % [_comprimento(c, I.x, I.z), c.size(), Time.get_ticks_msec() - t0])
	# cada aresta
	var piores := []
	for a in M.grafo.arestas:
		var A: Dictionary = nos[a[0]]
		var B: Dictionary = nos[a[1]]
		var cc = nav.caminho(A.x, A.z, B.x, B.z)
		if cc == null:
			print("FALHA: aresta %s–%s sem caminho" % [a[0], a[1]])
			falhas += 1
			continue
		var L := _comprimento(cc, A.x, A.z)
		var reta := Vector2(B.x - A.x, B.z - A.z).length()
		piores.append([L / max(reta, 1.0), a[0] + "–" + a[1], L, reta])
	piores.sort_custom(func(p, q): return p[0] > q[0])
	print("arestas com caminho: %d/%d; as mais tortas (caminho/reta):" % [M.grafo.arestas.size() - falhas, M.grafo.arestas.size()])
	for p in piores.slice(0, 5):
		print("   %-8s %.0f m / %.0f m (×%.2f)" % [p[1], p[2], p[3], p[0]])
	# cada rota inteira, nó a nó
	for nome in M.grafo.rotas:
		var seq: Array = M.grafo.rotas[nome]
		var L := 0.0
		var ok := true
		for k in range(seq.size() - 1):
			var A: Dictionary = nos[seq[k]]
			var B: Dictionary = nos[seq[k + 1]]
			var cc = nav.caminho(A.x, A.z, B.x, B.z)
			if cc == null:
				ok = false
				break
			L += _comprimento(cc, A.x, A.z)
		if ok:
			print("rota %-7s %.0f m pela navegação" % [nome, L])
		else:
			print("FALHA: rota %s interrompida" % nome)
			falhas += 1
	# pedras e marcos: em chão livre?
	for p in M.pedras:
		if not nav.livre(p.x, p.z) and nav.soltar(p.x, p.z) < 0:
			print("FALHA: pedra %s sem chão livre por perto" % p.id)
			falhas += 1
	print("OK" if falhas == 0 else "%d falha(s)" % falhas)
	quit(1 if falhas > 0 else 0)
