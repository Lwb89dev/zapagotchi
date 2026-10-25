extends Node2D

## First Godot habitat slice: Forest.
## The three visible props are authored in the same normalized slots as the
## Flutter scene. The four lanes deliberately stay on walkable ground, never
## on the forest skyline or on the tree trunks.

signal interaction_requested(payload: Dictionary)
signal depth_changed(level: int)

const HABITAT_ID := "forest"
const BACKGROUND_ROOT := "res://assets/32bit/habitats/hd2d/forest/"
const OBJECTS_PATH := "res://assets/32bit/objects/forest.png"
const PET_SHEETS_ROOT := "res://assets/32bit/sprites/sheets/"
const INTERACTION_SHEETS_ROOT := "res://assets/32bit/sprites/interactions30/"
const TELEPORT_FX_PATH := "res://assets/32bit/fx/teleport-burst.png"
const NINJA_DUST_PATH := "res://assets/32bit/fx/ninja-dust.png"
const MOVEMENT_ACTIONS := ["jump", "somersault", "teleport", "ninja"]

const LANES := [
	{"y": 0.65, "scale": 0.67, "left": 0.29, "right": 0.72},
	{"y": 0.72, "scale": 0.78, "left": 0.18, "right": 0.84},
	{"y": 0.79, "scale": 0.89, "left": 0.09, "right": 0.93},
	{"y": 0.86, "scale": 1.00, "left": 0.03, "right": 0.97},
]

const PROPS := [
	{
		"id": "mushroom-ring",
		"label": "Cerchio di funghi",
		"feedback": "Ziggy annusa il cerchio di funghi.",
		"x": 0.18,
		"y": 0.76,
		"depth": 3,
	},
	{
		"id": "hollow-log",
		"label": "Ceppo cavo",
		"feedback": "Ziggy esplora il ceppo cavo.",
		"x": 0.56,
		"y": 0.43,
		"depth": 2,
	},
	{
		"id": "forest-crystal",
		"label": "Cristallo del bosco",
		"feedback": "Il cristallo del bosco emette un bagliore.",
		"x": 0.78,
		"y": 0.76,
		"depth": 3,
	},
]

var pet_depth := 3
var day_phase := "noon"
var weather := "clear"
var weather_tick := 0.0
var active_prop_id := ""
var background: Sprite2D
var objects: Sprite2D
var pet: Sprite2D
var interaction_pet: Sprite2D
var weather_system: Node2D
var teleport_fx: Sprite2D
var dust_texture: Texture2D
var active_tween: Tween
var pet_x := 0.52
var pet_stage := "mature-ostrich"
var pet_frame := 0
var animation_clock := 0.0
var action_elapsed := 0.0
var current_action := ""
var interaction_elapsed := 0.0
var interaction_active := false
var interaction_action := 0
var prop_points: Array[Vector2] = []
var prop_points_size := Vector2.ZERO


func _ready() -> void:
	_create_layers()
	_connect_bridge()
	_set_pet_depth(pet_depth)
	get_viewport().size_changed.connect(_layout)
	_layout()


func _process(delta: float) -> void:
	weather_tick = fmod(weather_tick + delta * 0.18, 1.0)
	animation_clock += delta
	if current_action != "":
		action_elapsed += delta
	elif interaction_active:
		interaction_elapsed += delta
		if interaction_elapsed > 2.1:
			interaction_active = false
	_update_pet_frame()
	_update_weather_system()


func _create_layers() -> void:
	background = _sprite_from(_background_path(), 0)
	objects = _sprite_from(OBJECTS_PATH, 20)
	pet = _sprite_from(PET_SHEETS_ROOT + "zapagotchi-mature-ostrich.png", 30)
	interaction_pet = _sprite_from(INTERACTION_SHEETS_ROOT + "zapagotchi-mature-ostrich-sniff.png", 30)
	weather_system = get_node_or_null("WeatherSystem")
	teleport_fx = _sprite_from(TELEPORT_FX_PATH, 40)
	dust_texture = load(NINJA_DUST_PATH)
	if pet != null:
		pet.centered = false
		pet.region_enabled = true
		pet.region_rect = Rect2(0, 0, pet.texture.get_width() / 4.0, pet.texture.get_height() / 4.0)
	if interaction_pet != null:
		interaction_pet.centered = false
		interaction_pet.region_enabled = true
		interaction_pet.visible = false
		interaction_pet.region_rect = Rect2(0, 0, interaction_pet.texture.get_width() / 10.0, interaction_pet.texture.get_height() / 3.0)
	if teleport_fx != null:
		teleport_fx.visible = false
	_set_weather(weather)


func _sprite_from(path: String, layer: int) -> Sprite2D:
	var sprite := Sprite2D.new()
	sprite.texture = load(path)
	sprite.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	sprite.z_index = layer
	add_child(sprite)
	return sprite


func _connect_bridge() -> void:
	var bridge := get_node_or_null("FlutterBridge")
	if bridge == null:
		return
	interaction_requested.connect(bridge.forward_interaction)
	depth_changed.connect(func(level: int) -> void:
		bridge.forward_interaction({"type": "depth_changed", "level": level})
	)


func _layout() -> void:
	var viewport_size := get_viewport_rect().size
	_layout_cover(background, viewport_size)
	_layout_cover(objects, viewport_size)
	_set_pet_depth(pet_depth)


func _layout_cover(sprite: Sprite2D, viewport_size: Vector2) -> void:
	if sprite == null or sprite.texture == null:
		return
	var texture_size := sprite.texture.get_size()
	var cover_scale: float = max(viewport_size.x / texture_size.x, viewport_size.y / texture_size.y)
	sprite.scale = Vector2.ONE * cover_scale
	sprite.position = viewport_size * 0.5


func _set_pet_depth(level: int) -> void:
	pet_depth = clampi(level, 0, LANES.size() - 1)
	if pet == null or pet.texture == null:
		return
	var viewport_size := get_viewport_rect().size
	var lane: Dictionary = LANES[pet_depth]
	var pet_scale: float = min(viewport_size.y * 0.37, 310.0) / _pet_cell_size().y
	pet.scale = Vector2.ONE * pet_scale * float(lane["scale"])
	pet.position = _pet_position(pet_x, pet_depth)
	if interaction_pet != null and interaction_pet.texture != null:
		interaction_pet.scale = Vector2(
			pet.scale.x * _pet_cell_size().x / _interaction_cell_size().x,
			pet.scale.y * _pet_cell_size().y / _interaction_cell_size().y
		)
		interaction_pet.position = pet.position


func _pet_position(x_normalized: float, level: int) -> Vector2:
	var viewport_size := get_viewport_rect().size
	var lane: Dictionary = LANES[clampi(level, 0, LANES.size() - 1)]
	return Vector2(
		viewport_size.x * x_normalized - _pet_cell_size().x * pet.scale.x * 0.5,
		viewport_size.y * float(lane["y"]) - _pet_cell_size().y * pet.scale.y
	)


func _pet_center() -> Vector2:
	return pet.position + Vector2(
		_pet_cell_size().x * pet.scale.x * 0.5,
		_pet_cell_size().y * pet.scale.y * 0.5
	)


func _pet_cell_size() -> Vector2:
	if pet == null or pet.texture == null:
		return Vector2(256.0, 256.0)
	return Vector2(pet.texture.get_width() / 4.0, pet.texture.get_height() / 4.0)


func _interaction_cell_size() -> Vector2:
	if interaction_pet == null or interaction_pet.texture == null:
		return Vector2(256.0, 256.0)
	return Vector2(interaction_pet.texture.get_width() / 10.0, interaction_pet.texture.get_height() / 3.0)


func _update_pet_frame() -> void:
	if pet == null or pet.texture == null:
		return
	var frame := 0
	if current_action != "":
		match current_action:
			"jump":
				frame = 12 + mini(int(action_elapsed / 0.14), 1)
			"somersault":
				frame = 12 + mini(int(action_elapsed / 0.12), 3)
			"teleport":
				frame = 14
			"ninja":
				frame = 15
	else:
		if interaction_active:
			var current_interaction_action := mini(int(interaction_elapsed / 0.70), 2)
			if current_interaction_action != interaction_action:
				_set_interaction_texture(current_interaction_action)
			var action_progress := fmod(interaction_elapsed, 0.70) / 0.70
			var interaction_frame := mini(int(action_progress * 30.0), 29)
			if interaction_pet != null:
				pet.visible = false
				interaction_pet.visible = true
				var interaction_cell := _interaction_cell_size()
				interaction_pet.region_rect = Rect2(Vector2(interaction_frame % 10, interaction_frame / 10) * interaction_cell, interaction_cell)
				return
		else:
			pet.visible = true
			if interaction_pet != null:
				interaction_pet.visible = false
			var weather_phase := fmod(animation_clock * 2.0, 1.0)
			if (weather == "rain" or weather == "snow") and weather_phase > 0.72:
				frame = 8 + mini(int((weather_phase - 0.72) / 0.28 * 4.0), 3)
			else:
				frame = 0
	pet_frame = frame
	var cell := _pet_cell_size()
	pet.region_rect = Rect2(Vector2(frame % 4, frame / 4) * cell, cell)


func _update_weather_system() -> void:
	if weather_system == null:
		return
	var viewport_size := get_viewport_rect().size
	# Prop anchors only move with the viewport: rebuild them on resize only.
	if prop_points_size != viewport_size:
		prop_points_size = viewport_size
		prop_points = []
		for prop in PROPS:
			prop_points.append(Vector2(float(prop["x"]) * viewport_size.x, float(prop["y"]) * viewport_size.y))
	weather_system.configure(weather, _pet_center(), viewport_size.y * float(LANES[pet_depth]["y"]), current_action != "", prop_points)


func _input(event: InputEvent) -> void:
	if event is InputEventKey and event.pressed and not event.echo:
		match event.keycode:
			KEY_1:
				play_action("jump")
			KEY_2:
				play_action("somersault")
			KEY_3:
				play_action("teleport")
			KEY_4:
				play_action("ninja")


func _unhandled_input(event: InputEvent) -> void:
	var point := Vector2.ZERO
	var pressed := false
	if event is InputEventMouseButton:
		if event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
			point = event.position
			pressed = true
	elif event is InputEventScreenTouch and event.pressed:
		point = event.position
		pressed = true
	if not pressed:
		return

	var prop := _hit_prop(point)
	if not prop.is_empty():
		active_prop_id = prop["id"]
		interaction_active = false
		interaction_elapsed = 0.0
		_set_pet_depth(int(prop["depth"]))
		play_action(_random_action())
		interaction_requested.emit({
			"type": "interaction",
			"habitat": HABITAT_ID,
			"object": prop["id"],
			"label": prop["label"],
			"feedback": prop["feedback"],
			"depth": prop["depth"],
		})
		return

	var lane := _lane_at(point)
	if lane >= 0:
		active_prop_id = ""
		_set_pet_depth(lane)
		play_action(_random_action())
		depth_changed.emit(lane)


func _hit_prop(point: Vector2) -> Dictionary:
	var viewport_size := get_viewport_rect().size
	var radius: float = min(viewport_size.x, viewport_size.y) * 0.12
	for prop in PROPS:
		var prop_point := Vector2(float(prop["x"]) * viewport_size.x, float(prop["y"]) * viewport_size.y)
		if point.distance_to(prop_point) <= radius:
			return prop
	return {}


func _lane_at(point: Vector2) -> int:
	var viewport_size := get_viewport_rect().size
	var normalized_x := point.x / viewport_size.x
	var normalized_y := point.y / viewport_size.y
	var best_lane := -1
	var best_distance := INF
	for index in LANES.size():
		var lane: Dictionary = LANES[index]
		if normalized_x < float(lane["left"]) or normalized_x > float(lane["right"]):
			continue
		var distance: float = abs(normalized_y - float(lane["y"]))
		if distance < 0.065 and distance < best_distance:
			best_distance = distance
			best_lane = index
	return best_lane


func _random_action() -> String:
	return MOVEMENT_ACTIONS[randi_range(0, MOVEMENT_ACTIONS.size() - 1)]


func _background_path() -> String:
	return BACKGROUND_ROOT + day_phase + ".png"


func _set_weather(value: String) -> void:
	weather = value
	_update_weather_system()


func play_action(action: String, target_x: float = -1.0) -> void:
	_cancel_action()
	current_action = action
	action_elapsed = 0.0
	if weather_system != null and weather == "snow":
		weather_system.clear_pet_snow()
	match action:
		"jump":
			_play_jump()
		"somersault":
			_play_somersault()
		"teleport":
			_play_teleport(target_x)
		"ninja":
			_play_ninja()


func _cancel_action() -> void:
	if active_tween != null:
		active_tween.kill()
		active_tween = null
	pet.rotation = 0.0
	current_action = ""
	action_elapsed = 0.0
	pet.modulate = Color.WHITE
	pet.visible = true
	if interaction_pet != null:
		interaction_pet.visible = false
	if teleport_fx != null:
		teleport_fx.visible = false
	for child in get_children():
		if child is Sprite2D and child.has_meta("temporary_fx"):
			child.queue_free()
	_set_pet_depth(pet_depth)


func _play_jump() -> void:
	var origin: Vector2 = pet.position
	var peak := origin + Vector2(0.0, -get_viewport_rect().size.y * 0.18)
	var origin_scale: Vector2 = pet.scale
	active_tween = create_tween()
	active_tween.tween_property(pet, "position", peak, 0.20).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	active_tween.parallel().tween_property(pet, "scale", origin_scale * Vector2(1.08, 0.92), 0.10)
	active_tween.tween_property(pet, "position", origin, 0.20).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	active_tween.parallel().tween_property(pet, "scale", origin_scale * Vector2(0.94, 1.06), 0.08)
	active_tween.tween_property(pet, "scale", origin_scale, 0.10)
	active_tween.tween_callback(_finish_action)


func _play_somersault() -> void:
	var origin: Vector2 = pet.position
	var peak := origin + Vector2(0.0, -get_viewport_rect().size.y * 0.20)
	var origin_scale: Vector2 = pet.scale
	active_tween = create_tween()
	active_tween.tween_property(pet, "position", peak, 0.22).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_OUT)
	active_tween.parallel().tween_property(pet, "rotation", TAU, 0.44).set_trans(Tween.TRANS_LINEAR)
	active_tween.parallel().tween_property(pet, "scale", origin_scale * Vector2(1.06, 0.94), 0.16)
	active_tween.tween_property(pet, "position", origin, 0.22).set_trans(Tween.TRANS_QUAD).set_ease(Tween.EASE_IN)
	active_tween.parallel().tween_property(pet, "scale", origin_scale, 0.16)
	active_tween.tween_callback(_finish_action)


func _play_teleport(target_x: float) -> void:
	var destination: float = target_x if target_x >= 0.03 and target_x <= 0.97 else _teleport_destination()
	var destination_position := _pet_position(destination, pet_depth)
	teleport_fx.visible = true
	teleport_fx.position = _pet_center()
	teleport_fx.scale = Vector2.ONE * 0.16
	teleport_fx.modulate = Color(1.0, 1.0, 1.0, 0.0)
	active_tween = create_tween()
	active_tween.tween_property(teleport_fx, "modulate:a", 1.0, 0.10)
	active_tween.parallel().tween_property(teleport_fx, "scale", Vector2.ONE * 0.78, 0.16).set_trans(Tween.TRANS_BACK).set_ease(Tween.EASE_OUT)
	active_tween.parallel().tween_property(pet, "modulate:a", 0.0, 0.12)
	active_tween.tween_interval(0.08)
	active_tween.tween_callback(Callable(self, "_move_pet_for_teleport").bind(destination))
	active_tween.parallel().tween_property(teleport_fx, "position", destination_position + Vector2(_pet_cell_size().x * pet.scale.x * 0.5, -_pet_cell_size().y * pet.scale.y * 0.30), 0.16)
	active_tween.tween_property(pet, "modulate:a", 1.0, 0.14)
	active_tween.parallel().tween_property(teleport_fx, "modulate:a", 0.0, 0.24)
	active_tween.tween_callback(_finish_action)


func _teleport_destination() -> float:
	return 0.76 if pet_x < 0.52 else 0.28


func _move_pet_for_teleport(destination: float) -> void:
	pet_x = destination
	pet.position = _pet_position(pet_x, pet_depth)
	teleport_fx.position = _pet_center()


func _play_ninja() -> void:
	var direction: float = 1.0 if pet_x < 0.52 else -1.0
	var exit_x: float = 1.18 if direction > 0.0 else -0.18
	var entry_x: float = -0.18 if direction > 0.0 else 1.18
	var final_x: float = 0.70 if direction > 0.0 else 0.30
	var ground_y: float = float(LANES[pet_depth]["y"])
	_schedule_dust_trail(pet_x, exit_x, ground_y, direction, 0.24)
	_schedule_dust_trail(entry_x, final_x, ground_y, direction, 0.28)
	active_tween = create_tween()
	active_tween.tween_property(pet, "position", _pet_position(exit_x, pet_depth), 0.24).set_trans(Tween.TRANS_EXPO).set_ease(Tween.EASE_IN)
	active_tween.parallel().tween_property(pet, "modulate:a", 0.0, 0.14)
	active_tween.tween_callback(Callable(self, "_ninja_reenter").bind(entry_x))
	active_tween.tween_property(pet, "position", _pet_position(final_x, pet_depth), 0.28).set_trans(Tween.TRANS_EXPO).set_ease(Tween.EASE_OUT)
	active_tween.parallel().tween_property(pet, "modulate:a", 1.0, 0.12)
	active_tween.tween_callback(Callable(self, "_set_pet_x").bind(final_x))
	active_tween.tween_callback(_finish_action)


func _schedule_dust_trail(start_x: float, end_x: float, ground_y: float, direction: float, duration: float) -> void:
	for index in range(5):
		var ratio: float = float(index) / 4.0
		var trail_x: float = start_x + (end_x - start_x) * ratio
		var dust_tween := create_tween()
		dust_tween.tween_interval(duration * ratio)
		dust_tween.tween_callback(Callable(self, "_spawn_dust").bind(trail_x, ground_y, direction, 0.50 + ratio * 0.16))


func _spawn_dust(x_normalized: float, ground_y: float, direction: float, scale_factor: float) -> void:
	if dust_texture == null:
		return
	var puff := Sprite2D.new()
	puff.texture = dust_texture
	puff.texture_filter = CanvasItem.TEXTURE_FILTER_NEAREST
	puff.centered = true
	puff.z_index = 35
	puff.set_meta("temporary_fx", true)
	var viewport_size := get_viewport_rect().size
	puff.position = Vector2(viewport_size.x * x_normalized, viewport_size.y * ground_y)
	puff.scale = Vector2.ONE * scale_factor
	puff.modulate = Color(1.0, 1.0, 1.0, 0.86)
	add_child(puff)
	var dust_tween := create_tween()
	dust_tween.set_parallel(true)
	dust_tween.tween_property(puff, "position", puff.position + Vector2(direction * 34.0, -12.0), 0.36)
	dust_tween.tween_property(puff, "modulate:a", 0.0, 0.36)
	dust_tween.tween_property(puff, "scale", puff.scale * 1.30, 0.36)
	dust_tween.chain().tween_callback(Callable(puff, "queue_free"))


func _ninja_reenter(entry_x: float) -> void:
	pet_x = entry_x
	pet.position = _pet_position(pet_x, pet_depth)
	pet.modulate.a = 0.0


func _set_pet_x(value: float) -> void:
	pet_x = clampf(value, 0.03, 0.97)


func _finish_action() -> void:
	active_tween = null
	current_action = ""
	action_elapsed = 0.0
	interaction_active = active_prop_id != ""
	interaction_elapsed = 0.0
	interaction_action = 0
	_set_interaction_texture(0)
	pet.rotation = 0.0
	pet.modulate = Color.WHITE
	pet.visible = true
	if interaction_pet != null:
		interaction_pet.visible = false
	_set_pet_depth(pet_depth)
	if teleport_fx != null:
		teleport_fx.visible = false


func apply_external_state(payload: Dictionary) -> void:
	## Called by the future native host after Flutter sends scene state.
	if payload.has("dayPhase"):
		day_phase = str(payload["dayPhase"])
		if background != null:
			background.texture = load(_background_path())
			_layout()
	if payload.has("weather"):
		_set_weather(str(payload["weather"]))
	if payload.has("stage"):
		_set_pet_stage(str(payload["stage"]))
	if payload.has("petDepth"):
		_set_pet_depth(int(payload["petDepth"]))
	if payload.has("object"):
		active_prop_id = str(payload["object"])
	if payload.has("action"):
		play_action(str(payload["action"]), float(payload.get("targetX", -1.0)))


func _set_pet_stage(value: String) -> void:
	var filename := value
	match value:
		"shellChick":
			filename = "shell-chick"
		"youngOstrich":
			filename = "young-ostrich"
		"matureOstrich":
			filename = "mature-ostrich"
		"bitcoinOstrich":
			filename = "bitcoin-ostrich"
	pet_stage = filename
	if pet == null:
		return
	var texture := load(PET_SHEETS_ROOT + "zapagotchi-" + filename + ".png")
	if texture == null:
		return
	pet.texture = texture
	pet.region_enabled = true
	pet.region_rect = Rect2(Vector2.ZERO, _pet_cell_size())
	_set_interaction_texture(0)
	_update_pet_frame()
	_set_pet_depth(pet_depth)


func _set_interaction_texture(action: int) -> void:
	if interaction_pet == null:
		return
	interaction_action = clampi(action, 0, 2)
	var action_name: String = ["sniff", "wing-touch", "foot-touch"][interaction_action]
	var texture := load(INTERACTION_SHEETS_ROOT + "zapagotchi-" + pet_stage + "-" + action_name + ".png")
	if texture == null:
		return
	interaction_pet.texture = texture
	interaction_pet.region_enabled = true
	interaction_pet.region_rect = Rect2(Vector2.ZERO, _interaction_cell_size())
