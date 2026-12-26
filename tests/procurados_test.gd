extends SceneTree
## Livro dos Procurados, so as contas: ordem de publicacao, prender ou matar,
## 416 / 624 moedas, premios, quem passa a cacar, folha falsa e jogo salvo.

var bad := 0


func check(ok: bool, what: String) -> void:
	print("ok    " if ok else "FALHA ", what)
	if not ok:
		bad += 1


func _all(alive: bool, order: Array) -> int:
	Game.fresh()
	Wanted.open_book()
	var before := Purse.coins
	for id: String in order:
		check(Wanted.open(id), id + " publicada nesta ordem")
		Wanted.close(id, alive)
		if Wanted.count() == 3:
			Wanted.verify()
	return Purse.coins - before


func _reload() -> void:
	var d: Dictionary = JSON.parse_string(JSON.stringify(Wanted.pack()))
	Wanted.reset()
	Wanted.unpack(d)


func _initialize() -> void:
	Game.fresh()
	check(not Wanted.ORDER.any(Wanted.published), "antes do quadro nada esta publicado")
	check(Wanted.close("LP01", true).is_empty(), "sem ordem nao ha pagamento")
	Wanted.open_book()
	check(Wanted.open("LP01") and not Wanted.published("LP02"), "primeira visita: so Dario")
	var c0 := Purse.coins
	var r := Wanted.close("LP01", true)
	check(r["coins"] == 30 and Purse.coins == c0 + 30 and Wardrobe.has("no_cais"), "Dario preso: 30 moedas e o premio na hora")
	check(Wanted.close("LP01", false).is_empty() and Purse.coins == c0 + 30, "nunca paga duas vezes")
	check(Wanted.published("LP02") and Wanted.published("LP03") and not Wanted.published("LP04"), "os dois C juntos")
	Wanted.unbeaten("LP02")
	check(not Wanted.hunting("LP02"), "Lena nao caca ninguem")
	Wanted.close("LP03", false)
	check(Wanted.published("LP04"), "Vera depois de um dos C")
	Wanted.unbeaten("LP04")
	check(Wanted.hunting("LP04") and Wanted.hunt_in >= 120.0 and Wanted.stage("LP04") == "cacando", "Vera escapou: passa a cacar")
	_reload()
	check(Wanted.hunters() == ["LP04"] and Wanted.hunt_in >= 119.0, "a cacada sobrevive ao arquivo")
	Wanted.close("LP04", true)
	check(Wanted.hunters().is_empty(), "presa, para de cacar")
	check(Wanted.sheet == "encontrada" and not Wanted.published("LP05"), "terceiro caso: a folha cai, e Ren espera")
	_reload()
	c0 = Purse.coins
	Wanted.verify()
	check(Wanted.sheet == "verificada" and Purse.coins == c0 and Wanted.count() == 3, "a folha nao paga nem conta")
	check(Wanted.published("LP05") and Wanted.open("LP02"), "Ren publicado; Lena continua aberta")
	check(_all(false, ["LP01", "LP03", "LP04", "LP02", "LP05", "LP06"]) == 416, "seis mortos: 416")
	check(Wanted.all_done() and not Wanted.all_alive(), "completo sem presos")
	check(_all(true, Wanted.ORDER) == 624 and Wanted.all_alive(), "seis presos: 624")
	check(Wanted.PRIZES.keys().all(Wanted.owns), "os seis premios existem")
	Wanted.unpack({})
	check(not Wanted.opened and Wanted.count() == 0, "jogo antigo: comeca do zero")
	Wanted.unpack({"file": {"LP01": 3, "LP09": {}, "LP02": {"end": "x", "hunt": true}}, "sheet": 5})
	check(Wanted.count() == 0 and Wanted.sheet == "" and not Wanted.hunting("LP02"), "arquivo estranho nao entra")
	print("procurados_test: %d falhas" % bad)
	quit(1 if bad else 0)
