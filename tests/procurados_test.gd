extends SceneTree
## Livro dos Procurados, so as contas: ordem de publicacao, pistas, pagamento
## (416 / 624), entrega repetida, premios, folha falsa e jogo salvo.

var bad := 0


func check(ok: bool, what: String) -> void:
	print("  ok     " if ok else "  FALHA  ", what)
	if not ok:
		bad += 1


func _case(id: String, alive: bool) -> Dictionary:
	Wanted.clue(id, "prova")
	Wanted.identify(id)
	Wanted.finish(id, alive)
	return Wanted.register(id)


func _all(alive: bool, order: Array) -> int:
	Game.fresh()
	Wanted.open_book()
	var before := Purse.coins
	for id: String in order:
		if not Wanted.published(id):
			check(false, "%s devia estar publicada nesta ordem" % id)
		_case(id, alive)
		if Wanted.count() == 3:
			Wanted.verify()
	return Purse.coins - before


## Grava e le de volta pelo mesmo texto do arquivo.
func _reload() -> void:
	var d: Dictionary = JSON.parse_string(JSON.stringify(Wanted.pack()))
	var arms := Arms.owned.duplicate()
	Wanted.reset()
	Wanted.unpack(d)
	Arms.owned = arms


func _initialize() -> void:
	print("Publicacao")
	Game.fresh()
	check(Wanted.ORDER.all(func(id: String) -> bool: return not Wanted.published(id)), "antes do quadro nada esta publicado")
	check(Wanted.clue("LP02", "alt") and Wanted.stage("LP02") == "reservado" and not "Lena" in Wanted.barred("LP02"), "indicio antes da ordem fica guardado, sem nome")
	Wanted.open_book()
	check(Wanted.published("LP01") and not Wanted.published("LP02"), "primeira visita: so Dario")
	check(not Wanted.finish("LP01", true), "sem reconhecer nao ha prisao")
	check(not Wanted.identify("LP01"), "sem prova nao reconhece")
	check(Wanted.clue("LP01", "prova") and not Wanted.clue("LP01", "prova"), "prova direta, sem depoimento, uma vez so")
	check(Wanted.stage("LP01") == "prova", "a prova vale mesmo sem a conversa")
	check(Wanted.identify("LP01") and Wanted.stage("LP01") == "identificado", "reconheceu")
	check(Wanted.finish("LP01", true) and Wanted.stage("LP01") == "custodia" and not Wanted.published("LP02"), "sob custodia ainda nao abre os proximos")
	check(not Wanted.finish("LP01", false), "o desfecho nao muda depois")
	check(not Wanted.present("LP01", 1, 17.0), "caso aguardando entrega nao gera outro alvo")
	var c0 := Purse.coins
	var r := Wanted.register("LP01")
	check(r["coins"] == 30 and Purse.coins == c0 + 30, "Dario vivo: 30")
	check(Wanted.register("LP01").is_empty() and Purse.coins == c0 + 30, "segundo toque nao paga de novo")
	check(Wanted.knows("LP02", "confissao") and Wanted.hinted("LP02") and not Wanted.knows("LP02", "prova"), "confissao adianta a pista, nunca a prova")
	check(Wanted.published("LP02") and Wanted.published("LP03") and not Wanted.published("LP04"), "os dois C juntos")
	check("no_cais" in Wanted.held and not Wardrobe.has("no_cais"), "premio fica reservado")
	_reload()
	check("no_cais" in Wanted.held and Wanted.registered("LP01"), "reserva sobrevive ao arquivo")
	check(Wanted.take("no_cais") and Wardrobe.has("no_cais") and not Wanted.take("no_cais"), "retira uma vez so")

	print("Folha falsa")
	_case("LP03", false)
	check(not Wanted.knows("LP04", "confissao") and Wanted.published("LP04"), "sem captura nao ha confissao, e B abre assim mesmo")
	check(Wanted.sheet == "", "so depois do terceiro")
	_case("LP04", true)
	check(Wanted.count() == 3 and Wanted.sheet == "encontrada", "terceiro registro: a folha cai")
	check(not Wanted.published("LP05"), "Ren espera a fraude esclarecida")
	_reload()
	check(Wanted.sheet == "encontrada", "fechar no meio nao apaga a folha")
	var coins := Purse.coins
	Wanted.verify()
	check(Wanted.sheet == "verificada" and Purse.coins == coins and Wanted.count() == 3, "a folha nao paga nem conta")
	check(Wanted.published("LP05") and Wanted.published("LP02"), "Ren publicado; Lena continua aberta")

	print("Entrega interrompida no meio")
	Game.fresh()
	Wanted.open_book()
	Wanted.clue("LP01", "prova")
	Wanted.identify("LP01")
	Wanted.finish("LP01", false)
	Wanted.ledger[Wanted._key("LP01", "moedas")] = true  # as moedas ja entraram
	_reload()
	c0 = Purse.coins
	r = Wanted.register("LP01")
	check(Purse.coins == c0 and Wanted.registered("LP01") and "no_cais" in Wanted.held, "retoma sem pagar outra vez e ainda entrega o premio")

	print("Totais")
	check(_all(false, ["LP01", "LP03", "LP04", "LP02", "LP05", "LP06"]) == 416, "seis sem captura: 416")
	check(not Wanted.all_alive() and Wanted.all_done(), "completo sem capturas")
	check(_all(true, ["LP01", "LP02", "LP03", "LP04", "LP05", "LP06"]) == 624, "seis vivos: 624")
	check(Wanted.all_alive(), "seis testemunhas")
	for p: String in Wanted.PRIZES:
		Wanted.take(p)
	check(Wanted.PRIZES.keys().all(func(p: String) -> bool: return Wanted.owns(p)) and Wanted.held.is_empty(), "os seis premios existem e saem")
	for p: String in Wanted.PRIZES:
		var on_sale := false
		if Arms.ITEMS.has(p):
			on_sale = Arms.ITEMS[p].has("price")
		else:
			on_sale = int(Wardrobe.ITEMS[p]["price"]) > 0
		check(not on_sale, p + " nao se compra")

	print("Horarios")
	Game.fresh()
	Wanted.open_book()
	check(Wanted.present("LP01", 3, 17.0) and not Wanted.present("LP01", 3, 12.0), "Dario so ao entardecer")
	Wanted.escaped("LP01", 3, 17.0)
	check(not Wanted.present("LP01", 3, 18.0) and Wanted.present("LP01", 4, 16.0), "perdeu o rastro: volta no proximo entardecer")
	check(Wanted.shift("noite", 5, 2.0) == Wanted.shift("noite", 4, 22.0), "a noite e uma so")

	print("Jogo salvo")
	Wanted.kneel("LP01", Vector3(1, 2, 3), 0.5)
	_reload()
	check(Wanted.of("LP01")["kneel"] == [1.0, 2.0, 3.0, 0.5] and Wanted.stage("LP01") == "rendido", "rendido continua rendido")
	Wanted.unpack({})
	check(not Wanted.opened and Wanted.count() == 0 and Wanted.held.is_empty(), "jogo antigo: comeca do zero, sem erro")
	Wanted.unpack({"got": ["XX.fala", 7], "file": {"LP01": 3, "LP09": {}}, "sheet": "x", "tracked": "LP06", "held": ["ouro"]})
	check(Wanted.got.is_empty() and Wanted.sheet == "" and Wanted.tracked == "" and Wanted.held.is_empty(), "arquivo estranho nao entra")
	print("procurados: %d falhas" % bad)
	quit(1 if bad else 0)
