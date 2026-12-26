class_name Faxina
extends RefCounted
## Solta o que os mapas guardam para nao carregar duas vezes. Dentro de um mapa
## esses guardados poupam tempo; na troca de mapa, seguravam centenas de texturas
## de um lugar que ja nem existe. Os shaders ficam: custam pouco e demoram a montar.

static func sweep() -> void:
	RiverProps._mesh.clear()
	RiverProps._mat.clear()
	RiverPlants._cache.clear()
	CoralMeshes._cache.clear()
	CoralMeshes._mat = null
	K1Decor._mats.clear()
	SmithyProps._mats.clear()
	TownProps._made.clear()
	MapMaterials._cache.clear()
	Armory._made.clear()
	Armory._snake = null
	Garments.forget()
	MountedArms._mats.clear()
	SpiderRig._mats.clear()
	CobraRig._skins.clear()
	Peconha.forget()
	SpiderPowers._clusters.clear()
	BeastRig._skins.clear()
	FishSchool._meshes.clear()
	Highlight._hulls.clear()
