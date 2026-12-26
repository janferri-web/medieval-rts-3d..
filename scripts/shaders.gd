class_name Shaders
extends RefCounted
## Um shader por codigo. Dois iguais, criados em separado, custam em dobro: o
## celular monta cada um de novo, com todas as variantes, e guarda os dois.

static var _all := {}


static func of(code: String) -> Shader:
	if not _all.has(code):
		var s := Shader.new()
		s.code = code
		_all[code] = s
	return _all[code]
