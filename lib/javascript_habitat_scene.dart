import 'dart:async';
import 'dart:io' show Platform;

import 'package:flutter/foundation.dart' show kIsWeb;
import 'package:flutter/services.dart';
import 'package:flutter/widgets.dart';

import 'scene_controller.dart';
import 'scene_model.dart';

/// Android hosts the offline JavaScript scene in a platform view. Flutter
/// retains the sheets, profile and progression state.
class JavaScriptHabitatScene extends StatefulWidget {
  const JavaScriptHabitatScene({
    super.key,
    required this.habitat,
    required this.dayPhase,
    required this.weather,
    required this.stage,
    required this.wander,
    required this.onPet,
    required this.onRetreat,
    required this.onObject,
    required this.onDepth,
    required this.onEmpty,
  });

  static bool get isSupported => !kIsWeb && Platform.isAndroid;

  final HabitatKind habitat;
  final DayPhase dayPhase;
  final WeatherKind weather;
  final EvolutionStage stage;
  final bool wander;
  final ValueChanged<PetMove> onPet;
  final VoidCallback onRetreat;
  final ValueChanged<HabitatObjectDefinition> onObject;
  final ValueChanged<int> onDepth;
  final VoidCallback onEmpty;

  @override
  State<JavaScriptHabitatScene> createState() => _JavaScriptHabitatSceneState();
}

class _JavaScriptHabitatSceneState extends State<JavaScriptHabitatScene>
    with WidgetsBindingObserver {
  MethodChannel? _channel;
  var _paused = false;

  Map<String, Object> get _config => {
        'habitat': widget.habitat.assetKey,
        'phase': widget.dayPhase.assetKey,
        'weather': widget.weather.name,
        'stage': widget.stage.assetKey,
        'wander': widget.wander,
        'paused': _paused,
      };

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    final state = WidgetsBinding.instance.lifecycleState;
    _paused = state != null &&
        state != AppLifecycleState.resumed &&
        state != AppLifecycleState.inactive;
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    final paused = state != AppLifecycleState.resumed &&
        state != AppLifecycleState.inactive;
    if (paused == _paused) return;
    _paused = paused;
    _applyConfig();
  }

  @override
  void didUpdateWidget(JavaScriptHabitatScene oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.habitat != oldWidget.habitat ||
        widget.dayPhase != oldWidget.dayPhase ||
        widget.weather != oldWidget.weather ||
        widget.stage != oldWidget.stage ||
        widget.wander != oldWidget.wander) {
      _applyConfig();
    }
  }

  void _applyConfig() {
    final channel = _channel;
    if (channel != null) {
      unawaited(channel.invokeMethod<void>('configure', _config));
    }
  }

  Future<void> _tap(Offset position, Size size, {bool long = false}) async {
    final channel = _channel;
    if (channel == null || size.isEmpty || _paused) return;
    final habitat = widget.habitat;
    final action = await channel.invokeMethod<String>('tap', {
      'x': position.dx / size.width,
      'y': position.dy / size.height,
      'long': long,
    });
    if (!mounted || habitat != widget.habitat || action == null) return;
    final parts = action.split(':');
    switch (parts) {
      case ['pet', final String name]:
        final move = name == 'tuck'
            ? PetMove.somersault
            : PetMove.values.firstWhere((move) => move.name == name,
                orElse: () => PetMove.cheer);
        widget.onPet(move);
      case ['long']:
        widget.onRetreat();
      case ['object', final String id]:
        for (final object in habitat.objects) {
          if (object.id == id) {
            widget.onObject(object);
            return;
          }
        }
      case ['lane', final String index]:
        final lane = int.tryParse(index);
        if (lane != null && lane >= 0 && lane < 4) widget.onDepth(lane);
      case ['empty'] when !long:
        widget.onEmpty();
    }
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
        builder: (context, layout) => Stack(
          fit: StackFit.expand,
          children: [
            IgnorePointer(
              child: AndroidView(
                viewType: 'zapagotchi/habitat',
                creationParams: _config,
                creationParamsCodec: const StandardMessageCodec(),
                onPlatformViewCreated: (id) {
                  if (!mounted) return;
                  _channel = MethodChannel('zapagotchi/habitat/$id');
                  _applyConfig();
                },
              ),
            ),
            GestureDetector(
              behavior: HitTestBehavior.opaque,
              onTapUp: (event) =>
                  unawaited(_tap(event.localPosition, layout.biggest)),
              onLongPressStart: (event) => unawaited(
                  _tap(event.localPosition, layout.biggest, long: true)),
            ),
          ],
        ),
      );

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _channel = null;
    super.dispose();
  }
}
