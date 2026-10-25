import 'package:flutter/services.dart';

import 'scene_model.dart';

/// Serializable state exchanged by Flutter and the future native Godot host.
class GodotSceneState {
  const GodotSceneState({
    required this.habitat,
    required this.weather,
    required this.dayPhase,
    required this.petDepth,
    this.objectId,
  });

  final HabitatKind habitat;
  final WeatherKind weather;
  final String dayPhase;
  final int petDepth;
  final String? objectId;

  Map<String, Object?> toJson() => <String, Object?>{
        'habitat': habitat.name,
        'weather': weather.name,
        'dayPhase': dayPhase,
        'petDepth': petDepth,
        'object': objectId,
      };
}

/// Thin transport seam. It is deliberately not invoked until the native
/// Godot view is embedded, so the Flutter app remains runnable meanwhile.
class GodotSceneBridge {
  static const MethodChannel channel = MethodChannel('zapagotchi/godot');

  Future<void> sendState(GodotSceneState state) {
    return channel.invokeMethod<void>('apply_scene_state', state.toJson());
  }

  Future<void> playAction(String action, {double? targetX}) {
    return channel.invokeMethod<void>('play_action', <String, Object?>{
      'action': action,
      'targetX': targetX,
    });
  }
}
