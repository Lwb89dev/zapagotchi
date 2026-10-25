extends Node2D

## Lightweight native weather pass. Particles are tested against the authored
## prop anchors and the pet position instead of being a scrolling overlay.

var weather := "clear"
var elapsed := 0.0
var snow_on_objects := 0.0
var snow_on_pet := 0.0
var pet_center := Vector2.ZERO
var pet_ground := 0.0
var pet_moving := false
var prop_points: Array[Vector2] = []


func _process(delta: float) -> void:
	elapsed = fmod(elapsed + delta, 100.0)
	if weather == "snow":
		snow_on_objects = minf(1.0, snow_on_objects + delta * 0.08)
		if not pet_moving:
			snow_on_pet = minf(1.0, snow_on_pet + delta * 0.16)
	else:
		snow_on_objects = 0.0
		snow_on_pet = 0.0
	# Clear skies and fog are static: no redraw, no fill cost while idle.
	if _is_animated():
		queue_redraw()


func configure(value: String, center: Vector2, ground: float, moving: bool, points: Array[Vector2]) -> void:
	var changed := value != weather or moving != pet_moving or points != prop_points
	weather = value
	pet_center = center
	pet_ground = ground
	pet_moving = moving
	prop_points = points
	if weather != "snow":
		snow_on_pet = 0.0
	if changed:
		queue_redraw()


func _is_animated() -> bool:
	return weather == "rain" or weather == "storm" or weather == "snow" or weather == "heatWave"


func clear_pet_snow() -> void:
	snow_on_pet = 0.0
	queue_redraw()


func _draw() -> void:
	if weather == "clear":
		return
	if weather == "fog":
		draw_rect(Rect2(0, get_viewport_rect().size.y * 0.36, get_viewport_rect().size.x, get_viewport_rect().size.y * 0.42), Color(0.12, 0.16, 0.28, 0.12))
		return
	if weather == "heatWave":
		for index in range(8):
			var x := get_viewport_rect().size.x * (float(index) + 0.5) / 8.0
			var wave := fmod(elapsed * 0.7 + float(index) * 0.17, 1.0)
			draw_line(Vector2(x, get_viewport_rect().size.y * (0.24 + wave * 0.28)), Vector2(x + 3.0, get_viewport_rect().size.y * (0.16 + wave * 0.28)), Color(0.16, 0.10, 0.18, 0.18), 2.0)
		return

	var snow := weather == "snow"
	var count := 58 if weather == "storm" else 38
	for index in range(count):
		var seed := float((index * 37 + 11) % 101) / 100.0
		var speed := (1.0 + float(index % 5) * 0.13) * (0.62 if snow else 1.0)
		var progress := fmod(elapsed * speed * 0.18 + float(index) * 0.071, 1.0)
		var point := Vector2(
			get_viewport_rect().size.x * seed + (progress * 2.0 - 1.0) * (15.0 if snow else 4.0),
			progress * get_viewport_rect().size.y)
		if _near_pet(point):
			draw_arc(Vector2(pet_center.x, pet_ground - 8.0), 7.0, 0.0, TAU, 8, Color(0.85, 0.94, 1.0, 0.72), 1.5)
			continue
		var prop_index := _near_prop(point)
		if prop_index >= 0:
			var anchor := prop_points[prop_index]
			draw_arc(anchor, 7.0, 0.1, 3.0, 8, Color(0.85, 0.94, 1.0, 0.72), 1.5)
			continue
		if snow:
			draw_circle(point, 2.0 + float(index % 3), Color(1.0, 0.98, 1.0, 0.88))
		else:
			draw_line(point, point + Vector2(-5.0, 13.0), Color(0.80, 0.91, 1.0, 0.78), 2.0)

	if snow:
		for anchor in prop_points:
			_draw_cap(anchor - Vector2(0.0, 8.0), Vector2(27.0 + snow_on_objects * 10.0, 5.0 + snow_on_objects * 4.0), Color(1.0, 0.98, 1.0, 0.88 * snow_on_objects))
		if not pet_moving and snow_on_pet > 0.0:
			_draw_cap(pet_center - Vector2(0.0, 32.0), Vector2(16.0 + snow_on_pet * 8.0, 4.0 + snow_on_pet * 3.0), Color(1.0, 1.0, 1.0, 0.92 * snow_on_pet))


func _draw_cap(center: Vector2, radius: Vector2, color: Color) -> void:
	var points := PackedVector2Array()
	for index in range(17):
		var angle := TAU * float(index) / 16.0
		points.append(center + Vector2(cos(angle) * radius.x, sin(angle) * radius.y))
	draw_colored_polygon(points, color)


func _near_pet(point: Vector2) -> bool:
	return absf(point.x - pet_center.x) < 35.0 and absf(point.y - pet_ground) < 90.0


func _near_prop(point: Vector2) -> int:
	for index in range(prop_points.size()):
		if point.distance_to(prop_points[index]) < 34.0:
			return index
	return -1
