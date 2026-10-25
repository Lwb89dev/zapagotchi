import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/animation.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/scheduler.dart';

import 'pet_animation.dart';
import 'scene_layout.dart';
import 'scene_model.dart';

/// The four traversal actions shared with the Godot prototype.
enum PetMove { jump, somersault, teleport, ninja }

/// Everything needed to draw or hit-test the pet at one instant.
class PetPose {
  const PetPose({
    required this.foot,
    required this.ground,
    required this.height,
    required this.sheet,
    required this.frame,
    required this.scale,
    required this.facingLeft,
    required this.rotation,
    required this.opacity,
    required this.move,
    required this.travel,
  });

  /// Where the feet are, jump arc included.
  final Offset foot;

  /// The lane's ground line: the contact shadow stays there during jumps.
  final double ground;

  /// Lane-scaled pet height, the unit of shadows and effects.
  final double height;
  final String sheet;
  final SpriteFrame frame;

  /// Screen pixels per sheet pixel.
  final double scale;
  final bool facingLeft;
  final double rotation;
  final double opacity;

  /// The traversal being played, if any, and its eased progress.
  final PetMove? move;
  final double travel;

  /// Screen rectangle of the drawn pose, ignoring rotation.
  Rect get bounds {
    final rect = frame.placeAt(foot, scale);
    if (!facingLeft) return rect;
    return Rect.fromLTRB(2 * foot.dx - rect.right, rect.top,
        2 * foot.dx - rect.left, rect.bottom);
  }
}

/// Drives the habitat: the pet's traversals and interactions, autonomous
/// visits, weather time and snow.
///
/// A single [Ticker] runs only while something moves, so an idle pet under a
/// clear or foggy sky costs no frames at all. Painters listen to this
/// controller directly: animation repaints the canvas without rebuilding or
/// laying out any widget.
class SceneController extends ChangeNotifier {
  SceneController({
    required TickerProvider vsync,
    math.Random? random,
    bool Function()? canWander,
  })  : _random = random ?? math.Random(),
        _canWander = canWander ?? _always {
    _ticker = vsync.createTicker(_tick);
    resume();
  }

  static const moveDuration = Duration(milliseconds: 720);
  static const interactionDuration = Duration(milliseconds: 2100);
  static const wanderInterval = Duration(seconds: 6);
  static const _bobPeriod = Duration(milliseconds: 900);
  static const _snowOnPropsDuration = Duration(seconds: 10);
  static const _snowOnPetDuration = Duration(milliseconds: 4800);

  static bool _always() => true;

  final math.Random _random;
  final bool Function() _canWander;
  late final Ticker _ticker;
  Timer? _wanderTimer;
  var _paused = false;

  /// Latest geometry, refreshed by the scene on every layout.
  SceneLayout? layout;

  HabitatKind _habitat = HabitatKind.forest;
  WeatherKind _weather = WeatherKind.clear;
  EvolutionStage _stage = EvolutionStage.egg;

  // The scene clock only advances while ticking, so it never jumps after an
  // idle period and particles keep a continuous trajectory.
  Duration _now = Duration.zero;
  Duration _tickBase = Duration.zero;

  // A traversal goes from the pose at [_moveStart] to [_toX] on [_depth].
  Duration? _moveStart;
  PetMove _move = PetMove.jump;
  double _fromX = .52;
  double _fromLaneY = .86;
  double _fromLaneScale = 1;
  double _toX = .52;
  int _depth = 3;
  bool _facingLeft = false;

  HabitatObjectDefinition? _object;
  Duration? _interactionStart;
  var _wanderIndex = 0;

  Duration? _snowSince;
  Duration _stillSince = Duration.zero;

  HabitatKind get habitat => _habitat;
  WeatherKind get weather => _weather;
  EvolutionStage get stage => _stage;
  int get depth => _depth;
  bool get isMoving => _moveStart != null;
  bool get isTicking => _ticker.isActive;
  HabitatObjectDefinition? get activeObject => _object;
  double get seconds => _now.inMicroseconds / Duration.microsecondsPerSecond;

  /// Current horizontal position as a fraction of the scene width.
  double get x => _lerp(_fromX, _toX, _travel);

  double get snowOnProps {
    final since = _snowSince;
    return since == null ? 0 : _fraction(_now - since, _snowOnPropsDuration);
  }

  /// Snow settles on the pet only while it stands still.
  double get snowOnPet {
    final since = _snowSince;
    if (since == null || isMoving) return 0;
    final still = _stillSince > since ? _stillSince : since;
    return _fraction(_now - still, _snowOnPetDuration);
  }

  /// Called by the scene while it builds. Listeners are painters only, so
  /// notifying here just schedules a repaint: switching to a static sky must
  /// not leave the last raindrops frozen on screen.
  void configure({
    required HabitatKind habitat,
    required WeatherKind weather,
    required EvolutionStage stage,
  }) {
    if (habitat == _habitat && weather == _weather && stage == _stage) return;
    if (habitat != _habitat) {
      _habitat = habitat;
      // The props of the previous habitat are gone.
      _endInteraction();
    }
    if (weather != _weather) {
      _weather = weather;
      _snowSince = weather == WeatherKind.snow ? _now : null;
    }
    _stage = stage;
    _syncTicker();
    notifyListeners();
  }

  /// The pet reacts in place, keeping its spot and lane.
  void tickle() {
    _endInteraction();
    _start(depth: _depth);
  }

  void moveToLane(int depth) {
    _endInteraction();
    _start(depth: depth);
  }

  /// Walks next to [object] and plays the three interactions once there.
  /// Autonomous visits pick the move from the distance, taps a random one.
  void visit(HabitatObjectDefinition object, {bool autonomous = false}) {
    final layout = this.layout;
    if (layout == null) return;
    final anchor = layout.relativeAnchorOf(object);
    final from = x;
    final depth = layout.depthFor(object);
    final move = !autonomous
        ? null
        : depth != _depth
            ? PetMove.somersault
            : (anchor.dx - from).abs() > .18
                ? PetMove.ninja
                : PetMove.jump;
    _object = object;
    _start(
      depth: depth,
      x: anchor.dx >= from
          ? anchor.dx - layout.standOffset
          : anchor.dx + layout.standOffset,
      move: move,
      faceLeft: anchor.dx < from,
    );
  }

  /// Stops ticking and wandering while the app is not visible.
  void pause() {
    _paused = true;
    _wanderTimer?.cancel();
    _wanderTimer = null;
    _syncTicker();
  }

  void resume() {
    _paused = false;
    _wanderTimer ??= Timer.periodic(wanderInterval, (_) => _wander());
    _syncTicker();
  }

  PetPose pose(SceneLayout layout) {
    final size = layout.size;
    final linear = _linear;
    final travel = Curves.easeInOut.transform(linear);
    final lane = _habitat.depthProfile.lane(_depth);
    final laneScale = _lerp(_fromLaneScale, lane.scale, travel);
    final height = layout.basePetHeight * laneScale;
    final ground = size.height * _lerp(_fromLaneY, lane.y, travel);
    final move = isMoving ? _move : null;
    final effect = _effect(move, travel, linear, size);
    final (sheet, frame) = _frame(travel);
    return PetPose(
      foot: Offset(size.width * _lerp(_fromX, _toX, travel) + effect.dx,
          ground - effect.arc),
      ground: ground,
      height: height,
      sheet: sheet,
      frame: frame,
      scale: PetSprites.scaleFor(sheet, _stage, height),
      facingLeft: _facingLeft,
      rotation: effect.rotation,
      opacity: effect.opacity,
      move: move,
      travel: travel,
    );
  }

  /// Arc, sway, spin and blink of each traversal.
  ({double dx, double arc, double rotation, double opacity}) _effect(
      PetMove? move, double travel, double linear, Size size) {
    if (move == null) return (dx: 0, arc: 0, rotation: 0, opacity: 1);
    final swing = math.sin(travel * math.pi);
    final blink = travel > .35 && travel < .65 ? .04 : 1.0;
    final bob = _bob(linear);
    return switch (move) {
      PetMove.jump => (
          dx: bob,
          arc: size.height * .15 * swing,
          rotation: 0,
          opacity: 1
        ),
      PetMove.somersault => (
          dx: bob,
          arc: size.height * .20 * swing,
          rotation: travel * math.pi * 2,
          opacity: 1
        ),
      PetMove.teleport => (
          dx: bob,
          arc: size.height * .08 * swing,
          rotation: 0,
          opacity: blink
        ),
      PetMove.ninja => (
          dx: bob + swing * size.width * .06,
          arc: 0,
          rotation: 0,
          opacity: blink
        ),
    };
  }

  (String, SpriteFrame) _frame(double travel) {
    final main = PetSprites.main(_stage);
    final sheet = PetSprites.sheet(main);
    if (isMoving && travel < .99) {
      return (
        main,
        sheet.frame(switch (_move) {
          PetMove.jump => 12 + (travel * 2).floor().clamp(0, 1),
          PetMove.somersault => 12 + (travel * 4).floor().clamp(0, 3),
          PetMove.teleport => 14,
          PetMove.ninja => 15,
        })
      );
    }
    final interaction = _interactionStart;
    if (interaction != null && !isMoving) {
      final progress = _fraction(_now - interaction, interactionDuration);
      if (progress < .99) {
        final phase = (progress * 3).clamp(0.0, 2.999);
        final action = phase.floor();
        final asset =
            PetSprites.interaction(_stage, PetInteraction.values[action]);
        return (asset, PetSprites.sheet(asset).at(phase - action));
      }
    }
    // Weather reactions are gated by the weather alone: standby never
    // summons a shake on a dry day.
    if (_weather == WeatherKind.rain || _weather == WeatherKind.snow) {
      final phase = (seconds / 8) % 1;
      if (phase > .72) {
        return (
          main,
          sheet.frame(8 + ((phase - .72) / .28 * 4).floor().clamp(0, 3))
        );
      }
    }
    return (main, sheet.frame(0));
  }

  void _start({
    required int depth,
    double? x,
    PetMove? move,
    bool? faceLeft,
  }) {
    // An interrupted traversal restarts from where the pet is now, not from
    // where the previous one began.
    final travel = _travel;
    final lane = _habitat.depthProfile.lane(_depth);
    final fromX = _lerp(_fromX, _toX, travel);
    _fromLaneY = _lerp(_fromLaneY, lane.y, travel);
    _fromLaneScale = _lerp(_fromLaneScale, lane.scale, travel);
    _fromX = fromX;
    _depth = depth.clamp(0, 3).toInt();
    _toX = (x ?? fromX).clamp(.06, .94).toDouble();
    _facingLeft = faceLeft ?? (x == null ? _facingLeft : _toX < fromX);
    _move = move ?? PetMove.values[_random.nextInt(PetMove.values.length)];
    _interactionStart = null;
    _moveStart = _now;
    _syncTicker();
    notifyListeners();
  }

  void _wander() {
    final layout = this.layout;
    if (_paused ||
        layout == null ||
        _object != null ||
        isMoving ||
        !_canWander()) {
      return;
    }
    final visible = [
      for (final object in _habitat.objects)
        if (layout.isOnScreen(object)) object,
    ];
    if (visible.isEmpty) return;
    visit(visible[_wanderIndex++ % visible.length], autonomous: true);
  }

  void _endInteraction() {
    _object = null;
    _interactionStart = null;
  }

  void _tick(Duration elapsed) {
    _now = _tickBase + elapsed;
    _settle();
    notifyListeners();
    _syncTicker();
  }

  void _settle() {
    final start = _moveStart;
    if (start != null && _now - start >= moveDuration) {
      _moveStart = null;
      _fromX = _toX;
      _stillSince = start + moveDuration;
      if (_object != null) _interactionStart = start + moveDuration;
    }
    final interaction = _interactionStart;
    if (interaction != null && _now - interaction >= interactionDuration) {
      _endInteraction();
    }
  }

  bool get _needsFrames =>
      !_paused &&
      (isMoving || _interactionStart != null || _weather.isAnimated);

  void _syncTicker() {
    final needed = _needsFrames;
    if (needed == _ticker.isActive) return;
    if (needed) {
      _tickBase = _now;
      _ticker.start();
    } else {
      _ticker.stop();
    }
  }

  double get _linear {
    final start = _moveStart;
    return start == null ? 1 : _fraction(_now - start, moveDuration);
  }

  double get _travel => Curves.easeInOut.transform(_linear);

  /// Sideways sway of a traversal, faded in and out so it never snaps.
  double _bob(double linear) {
    final start = _moveStart;
    if (start == null) return 0;
    final cycle =
        ((_now - start).inMicroseconds / _bobPeriod.inMicroseconds) % 2;
    final phase = cycle <= 1 ? cycle : 2 - cycle;
    return math.sin(phase * math.pi * 2) * 8 * math.sin(linear * math.pi);
  }

  @override
  void dispose() {
    _wanderTimer?.cancel();
    _ticker.dispose();
    super.dispose();
  }
}

double _lerp(double from, double to, double t) => from + (to - from) * t;

double _fraction(Duration value, Duration total) =>
    (value.inMicroseconds / total.inMicroseconds).clamp(0.0, 1.0).toDouble();
