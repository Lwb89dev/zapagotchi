extends Node
class_name FlutterBridge

## Boundary used by the future Android/iOS Godot embed.
## Flutter sends a Dictionary through MethodChannel; the native Godot host
## calls apply_scene_state(payload). Godot returns the same shape as an event.

signal event_to_flutter(payload: Dictionary)


func apply_scene_state(payload: Dictionary) -> void:
	var controller := get_parent()
	if controller != null and controller.has_method("apply_external_state"):
		controller.apply_external_state(payload)


func forward_interaction(payload: Dictionary) -> void:
	event_to_flutter.emit(payload)

