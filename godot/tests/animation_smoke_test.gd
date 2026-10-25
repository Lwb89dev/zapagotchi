extends SceneTree

## Headless smoke test for the four requested actions.


func _initialize() -> void:
	call_deferred("_run")


func _run() -> void:
	var habitat_scene := load("res://scenes/habitat.tscn")
	var habitat: Node = habitat_scene.instantiate()
	root.add_child(habitat)
	await process_frame
	for phase in ["dawn", "morning", "noon", "afternoon", "sunset", "night"]:
		habitat.apply_external_state({"dayPhase": phase})
		await process_frame
	for condition in ["clear", "rain", "storm", "snow", "fog", "heatWave"]:
		habitat.apply_external_state({"weather": condition})
		await process_frame
	for stage in ["egg", "shellChick", "chick", "pullet", "youngOstrich", "matureOstrich", "bitcoinOstrich"]:
		habitat.apply_external_state({"stage": stage})
		await process_frame
	for action in ["jump", "somersault", "teleport", "ninja"]:
		habitat.play_action(action)
		await create_timer(0.80).timeout
	habitat.queue_free()
	quit()
