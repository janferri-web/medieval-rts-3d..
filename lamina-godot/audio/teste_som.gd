## Teste do áudio sem tela: carrega a tabela e todos os sons, toca cada evento e cada apelido,
## laços, ambiente, música de combate e passos, e confere limites de vozes.
##   godot --headless --path lamina-godot -s res://audio/teste_som.gd
## Sai com código 1 se algo falhar.
extends SceneTree

const SomScript = preload("res://audio/som.gd")

var falhas: PackedStringArray = []
var som: Node


func checar(ok: bool, msg: String) -> void:
	if not ok:
		falhas.append(msg)


func _initialize() -> void:
	som = SomScript.new()
	som.name = "SomTeste"
	root.add_child(som)
	await process_frame
	await _rodar()
	var resumo := "%d eventos, %d apelidos" % [som.eventos.size(), som.apelidos.size()]
	som.parar_tudo()
	som.queue_free()
	# o servidor de áudio solta as reproduções paradas nos quadros seguintes
	await create_timer(0.3).timeout
	if falhas.is_empty():
		print("teste_som: OK — ", resumo)
		quit(0)
	else:
		for f in falhas:
			printerr("FALHOU: ", f)
		quit(1)


func _rodar() -> void:
	# 1) tabela e arquivos
	for e in som.erros:
		falhas.append(e)
	checar(som.eventos.size() >= 50, "poucos eventos: %d" % som.eventos.size())
	var arquivos := 0
	for nome in som.eventos:
		var d: Dictionary = som.eventos[nome]
		checar(d.streams.size() == d.arquivos.size(), nome + ": nem todos os arquivos carregaram")
		for s in d.streams:
			arquivos += 1
			checar(s is AudioStreamOggVorbis, nome + ": não é Ogg Vorbis")
			var dur: float = s.get_length()
			checar(dur > 0.05 and dur < 12.0, "%s: duração estranha %.2f s" % [nome, dur])
			if d.get("laco", false):
				checar(s.loop, nome + ": laço sem loop")
		checar(int(d.get("max", 0)) >= 1, nome + ": max < 1")
		checar(["SFX", "Ambiente", "Música"].has(str(d.get("bus", "SFX"))), nome + ": bus desconhecido")
	print("arquivos de efeito carregados: ", arquivos)
	for nome in ["SFX", "Ambiente", "Música"]:
		checar(AudioServer.get_bus_index(nome) >= 0, "bus ausente: " + nome)

	# 2) cada evento com e sem posição; cada apelido
	for nome in som.eventos:
		var p = som.tocar(nome, Vector3(1, 0, 2))
		checar(p != null, nome + ": tocar(pos) devolveu null")
		som.tocar(nome)
		await process_frame
		som.parar_tudo()
	for a in som.apelidos:
		som._ultimo_disparo.clear()
		checar(som.tocar(a, Vector3.ZERO) != null, "apelido não toca: " + a)
		som.parar_tudo()
	checar(som.tocar("nao.existe") == null, "evento inexistente deveria ser ignorado")

	# 3) limite de instâncias e de vozes
	var max_corte: int = som.eventos["espada.corte_leve"].max
	for i in 12:
		som._ultimo_disparo.clear()
		som.tocar("espada.corte_leve", Vector3(i, 0, 0))
	var n := 0
	for v in som._vozes3d:
		if v.ev == "espada.corte_leve" and v.p.playing:
			n += 1
	print("corte_leve x12 → %d tocando (max %d)" % [n, max_corte])
	checar(n >= 1, "nenhuma voz tocando (driver de áudio parado?)")
	checar(n <= max_corte, "limite de instâncias passou: %d > %d" % [n, max_corte])
	for i in 60:
		som._ultimo_disparo.clear()
		som.tocar(["espada.bloqueio", "lobo.mordida", "passo.folhas", "espada.acerto_carne"][i % 4], Vector3(i, 0, 0))
	var ocupadas := 0
	for v in som._vozes3d:
		if v.p.playing:
			ocupadas += 1
	print("60 disparos → %d/%d vozes 3D ocupadas" % [ocupadas, som._vozes3d.size()])
	checar(ocupadas <= som._vozes3d.size(), "vozes demais")
	# prioridade: um passo (20) não rouba voz de execução (100) com tudo ocupado
	som.parar_tudo()
	for v in som._vozes3d:
		som._ultimo_disparo.clear()
		som.tocar("espada.execucao", Vector3.ZERO)  # max 1: vai reciclando a mesma voz
	# intervalo mínimo
	som.parar_tudo()
	som._ultimo_disparo.clear()
	checar(som.tocar("heroi.exausto") != null, "exausto 1ª vez")
	checar(som.tocar("heroi.exausto") == null, "exausto deveria respeitar o intervalo")

	# 4) laços com chave
	som.laco("fogo:1", "perigo.fogo", Vector3(3, 0, 3))
	som.laco("fogo:1", "perigo.fogo", Vector3(4, 0, 3))  # só move
	som.laco("enxame:1", "perigo.enxame", Vector3(5, 0, 3))
	checar(som._lacos.size() == 2, "laços: esperado 2, veio %d" % som._lacos.size())
	som.parar_laco("fogo:1", 0.05)
	checar(som._lacos.size() == 1, "parar_laco não tirou")

	# 5) ambiente, música e passos ao longo de ~3 s
	som.ambiente("floresta")
	checar(som._amb[som._amb_ativo].playing, "ambiente floresta não tocou")
	som.combate(1.0)
	var pos := Vector3.ZERO
	for f in 180:
		pos.x += 0.05
		som.andar("heroi", pos, "folhas")
		if f == 90:
			som.ambiente("nevoa")
		await process_frame
	checar(som._mus_tocando, "música de combate não ligou")
	checar(som._intens > 0.5, "intensidade não subiu: %.2f" % som._intens)
	var taiko: AudioStreamPlayer = som._mus["taiko"].p
	checar(taiko.playing and taiko.volume_db > -30.0, "taiko não entrou (%.1f dB)" % taiko.volume_db)
	som.combate(0.0)
	som.ambiente("")
	checar(som.evento_acerto("samurai") == "espada.acerto_armadura", "acerto_por_modelo samurai")
	checar(som.evento_acerto("lobo") == "espada.acerto_carne", "acerto_por_modelo padrão")
	checar(som.evento_acerto("lobo", true) == "corpo.chute", "acerto de chute")
	som.parar_tudo()
