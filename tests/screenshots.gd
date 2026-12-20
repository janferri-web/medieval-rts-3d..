extends SceneTree
## Tira fotos do visualizador: godot -s res://tests/screenshots.gd -- <pasta>
var main: Node
var n := 0
var out := "user://"
var shots := [
	["Sword_Idle", 0.5, 0.35, -0.12, 3.1],
	["Sword_Regular_A", 0.22, 0.9, -0.1, 3.2],
	["Sword_Heavy_Combo", 1.3, -0.6, -0.2, 3.4],
	["Sword_Block", 0.45, 0.2, -0.05, 2.8],
	["Roll", 0.5, 1.3, -0.15, 4.0],
	["Idle", 1.0, 0.6, -0.1, 3.0],
	["Sword_Regular_C", 0.8, 0.5, -0.15, 3.2, true],
]
func _init():
	var a := OS.get_cmdline_user_args()
	if a.size() > 0: out = a[0]
	main = load("res://scenes/viewer.tscn").instantiate()
	root.add_child(main)
func _process(_d):
	n += 1
	var i := (n - 10) / 8
	if n < 10: return false
	if i >= shots.size():
		quit(); return false
	var s = shots[i]
	if (n - 10) % 8 == 0:
		for k in main.entries.size():
			if main.entries[k][0] == s[0]: main.index = k
		main._play_current()
		main.samurai.play(s[0], 0.0)
		main.samurai.anim.seek(s[1], true)
		main.samurai.anim.pause()
		main.yaw = s[2]; main.pitch = s[3]; main.dist = s[4]
		main.list_panel.visible = s.size() > 5
	if (n - 10) % 8 == 7:
		root.get_texture().get_image().save_png("%s/shot_%d_%s.png" % [out, i, s[0]])
	return false
