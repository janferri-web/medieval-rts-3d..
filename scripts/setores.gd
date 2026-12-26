class_name Setores
extends Node
## Gerente do mundo por setores. Um setor e um lugar com ponto, alcance, os
## arquivos de que precisa (so os caminhos: nada carregado) e uma funcao que o
## monta dentro de um no vazio. Quando o heroi chega perto, os arquivos vem em
## segundo plano; quando estao prontos, monta (um por quadro). Longe, o no inteiro
## e solto, e com ele malhas e texturas. Esconder nao basta: escondido ainda ocupa.
##
## Quem cria um setor nao pode guardar as pecas em variavel propria: o que precisa
## sobreviver (portas, achados, colisao, estado) fica fora do setor.
## As malhas dos predios seguem em Bairros, que faz o mesmo com geometria comprimida.

const LEAVE := 1.35  # so solta bem depois do alcance: na fronteira nao fica indo e vindo
const AHEAD := 10.0  # m: o que esta na frente do heroi conta como mais perto
const AT_ONCE := 2  # carregamentos ao mesmo tempo
const BEAT := 0.2

enum { AWAY, COMING, READY, HERE }


class Setor:
	var id := ""
	var at: Vector3
	var reach := 40.0
	var paths: PackedStringArray = []
	var make: Callable  # func(no: Node3D)
	var undo: Callable  # solta caches proprios
	var parent: Node3D
	var state := AWAY
	var held: Array[Resource] = []  # so entre carregar e montar
	var node: Node3D

	func far(eyes: Array) -> float:
		var d := INF
		for e: Array in eyes:
			var to: Vector3 = at - e[0]
			var l := to.length()
			var bias: float = AHEAD * maxf((e[1] as Vector3).dot(to / l), 0.0) if l > 0.01 else 0.0
			d = minf(d, l - bias)
		return d


var follow: Node3D
var list: Array[Setor] = []
var wait := 0.0
var _was := Vector3.INF
var _heading := Vector3.ZERO


## Regista um lugar. Sem a tela de carregar (testes, fotos) monta na hora e fica.
static func add(map: Valley, id: String, at: Vector3, reach: float, parent: Node3D, paths: PackedStringArray, make: Callable, undo := Callable()) -> Setor:
	var s := Setor.new()
	s.id = id
	s.at = at
	s.reach = reach
	s.parent = parent
	s.paths = paths
	s.make = make
	s.undo = undo
	if Loading.on == null or map == null:
		_mount(s)
		return s
	if map.sectors == null:
		map.sectors = Setores.new()
		map.sectors.name = "Setores"
		map.add_child(map.sectors)
	map.sectors.list.append(s)
	return s


static func _mount(s: Setor) -> void:
	s.node = Node3D.new()
	s.node.name = "Setor_" + s.id
	s.parent.add_child(s.node)
	s.make.call(s.node)
	s.held.clear()
	s.state = HERE


static func _drop(s: Setor) -> void:
	if is_instance_valid(s.node):
		s.node.queue_free()
	s.node = null
	s.held.clear()
	s.state = AWAY
	if s.undo.is_valid():
		s.undo.call()


func _eyes() -> Array:
	var out: Array = []
	if is_instance_valid(follow):
		var p := follow.global_position
		if _was != Vector3.INF and _was.distance_to(p) > 0.15:
			_heading = _was.direction_to(p)
		_was = p
		out.append([p, _heading])
	var cam := get_viewport().get_camera_3d() if is_inside_tree() else null
	if cam:
		out.append([cam.global_position, Vector3.ZERO])
	return out


func _process(delta: float) -> void:
	wait -= delta
	if wait <= 0.0:
		wait = BEAT
		look()


func look() -> void:
	var eyes := _eyes()
	if eyes.is_empty():
		return
	var busy := 0
	var line: Array = []
	var built := false
	for s in list:
		var d := s.far(eyes)
		match s.state:
			AWAY:
				if d < s.reach:
					line.append([d, s])
			COMING:
				if _arrived(s):
					s.state = READY
				else:
					busy += 1
			HERE:
				if d > s.reach * LEAVE + AHEAD:
					_drop(s)
					Perfil.step("soltou " + s.id)
		if s.state == READY:
			if d > s.reach * LEAVE + AHEAD:
				_drop(s)
			elif not built:
				built = true
				_mount(s)
				Perfil.step("montou " + s.id)
	line.sort_custom(func(a: Array, b: Array) -> bool: return a[0] < b[0])
	for q: Array in line:
		if busy >= AT_ONCE:
			break
		busy += 1
		_call_in(q[1])


func _call_in(s: Setor) -> void:
	for p in s.paths:
		ResourceLoader.load_threaded_request(p)
	s.state = COMING


## Todos os arquivos prontos? Pega um por um; nunca espera por eles.
func _arrived(s: Setor) -> bool:
	for p in s.paths:
		if ResourceLoader.load_threaded_get_status(p) == ResourceLoader.THREAD_LOAD_IN_PROGRESS:
			return false
	for p in s.paths:
		if ResourceLoader.load_threaded_get_status(p) == ResourceLoader.THREAD_LOAD_LOADED:
			s.held.append(ResourceLoader.load_threaded_get(p))
	return true


## Com a tela de carregar (ou preta) aberta: espera o que esta em volta.
func settle() -> void:
	var eyes := _eyes()
	for s in list:
		if s.state != HERE and s.far(eyes) < s.reach:
			if s.state == AWAY:
				_call_in(s)
			for p in s.paths:
				s.held.append(ResourceLoader.load_threaded_get(p))
			_mount(s)


func count(state: int) -> int:
	return list.filter(func(s: Setor) -> bool: return s.state == state).size()


## Mapa embora no meio de um carregamento: o motor exige recolher o pedido.
func _exit_tree() -> void:
	for s in list:
		if s.state == COMING:
			for p in s.paths:
				if ResourceLoader.load_threaded_get_status(p) in [ResourceLoader.THREAD_LOAD_IN_PROGRESS, ResourceLoader.THREAD_LOAD_LOADED]:
					ResourceLoader.load_threaded_get(p)
