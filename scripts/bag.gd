class_name Bag
extends RefCounted
## A bolsa do samurai: 24 espacos contados e o saldo de moedas. Vale em todos
## os mapas (static) e vai para o arquivo do SaveGame.

const SLOTS := 24
const COINS_MAX := 999999

static var coins := 0
static var slots: Array = []  # [id, quantidade]


static func reset() -> void:
	coins = 0
	slots = []


static func earn(n: int) -> void:
	coins = clampi(coins + n, 0, COINS_MAX)


static func count(id: String) -> int:
	var n := 0
	for s: Array in slots:
		if s[0] == id:
			n += int(s[1])
	return n


## Quantos ainda cabem deste item.
static func space(id: String) -> int:
	var top := int(Goods.ITEMS[id]["stack"])
	var n := (SLOTS - slots.size()) * top
	for s: Array in slots:
		if s[0] == id:
			n += top - int(s[1])
	return n


## Guarda; devolve o que nao coube.
static func add(id: String, n := 1) -> int:
	var top := int(Goods.ITEMS[id]["stack"])
	for s: Array in slots:
		if s[0] == id and n > 0:
			var k := mini(top - int(s[1]), n)
			s[1] = int(s[1]) + k
			n -= k
	while n > 0 and slots.size() < SLOTS:
		slots.append([id, mini(n, top)])
		n -= mini(n, top)
	return n


## Tira `n` (dos ultimos montes para os primeiros). So tira se houver todos.
static func take(id: String, n := 1) -> bool:
	if n <= 0 or count(id) < n:
		return false
	for i in range(slots.size() - 1, -1, -1):
		if slots[i][0] == id and n > 0:
			var k := mini(int(slots[i][1]), n)
			slots[i][1] = int(slots[i][1]) - k
			n -= k
			if int(slots[i][1]) <= 0:
				slots.remove_at(i)
	return true
