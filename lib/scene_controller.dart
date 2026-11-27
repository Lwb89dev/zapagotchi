import 'dart:async';
import 'dart:math' as math;

import 'package:flutter/animation.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/scheduler.dart';

import 'pet_animation.dart';
import 'scene_layout.dart';
import 'scene_model.dart';

/// Traversals and in-place play, including the four Godot actions.
enum PetMove { jump, somersault, teleport, ninja, walk, run, cheer }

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
    required this.clip,
    required this.clipTimeMs,
    required this.turnCenter,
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
  final PetClip clip;
  final int clipTimeMs;
  final double turnCenter;

  Rect get bounds => boundsOf(frame.placeAt(Offset.zero, scale));

  /// Project the local frame using the same pivot as the painter.
  Rect boundsOf(Rect rect) {
    final oriented = facingLeft
        ? Rect.fromLTRB(-rect.right, rect.top, -rect.left, rect.bottom)
        : rect;
    if (rotation == 0) return oriented.shift(foot);
    final sine = math.sin(rotation);
    final cosine = math.cos(rotation);
    Offset project(Offset at) {
      final y = at.dy - turnCenter;
      return foot +
          Offset(at.dx * cosine - y * sine,
              at.dx * sine + y * cosine + turnCenter);
    }

    return Rect.fromPoints(
            project(oriented.topLeft), project(oriented.bottomRight))
        .expandToInclude(Rect.fromPoints(
            project(oriented.topRight), project(oriented.bottomLeft)));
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

  static const moveDuration = Duration(milliseconds: 1200);
  static const _visitClips = [
    PetClip.sniff,
    PetClip.peck,
    PetClip.wingTouch,
    PetClip.footTouch,
  ];
  static const _visitBeat = 1500;
  static const interactionDuration = Duration(milliseconds: _visitBeat * 4);
  static const _restDuration = Duration(milliseconds: 2600);
  static const wanderInterval = Duration(seconds: 6);
  static const _snowOnPropsDuration = Duration(seconds: 10);
  static const _snowOnPetDuration = Duration(milliseconds: 4800);
  static const _shakeCycleMs = 7000;
  static const _shakeStartMs = 4560;
  static const _shakeDurationMs = 1440;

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
  DayPhase _dayPhase = DayPhase.noon;

  // The scene clock only advances while ticking, so it never jumps after an
  // idle period and particles keep a continuous trajectory.
  Duration _now = Duration.zero;
  Duration _tickBase = Duration.zero;

  // A traversal goes from the pose at [_moveStart] to [_toX] on [_depth].
  Duration? _moveStart;
  Duration _moveSpan = moveDuration;
  PetMove _move = PetMove.jump;
  double _fromX = .52;
  double _fromLaneY = .86;
  double _fromLaneScale = 1;
  double _toX = .52;
  int _depth = 3;
  bool _facingLeft = false;
  bool? _arrivalFacingLeft;

  HabitatObjectDefinition? _object;
  Duration? _interactionStart;
  Duration? _restStart;
  var _wanderIndex = 0;
  var _nightVisits = 0;
  var _playIndex = 0;

  Duration? _snowSince;
  Duration _stillSince = Duration.zero;

  HabitatKind get habitat => _habitat;
  WeatherKind get weather => _weather;
  EvolutionStage get stage => _stage;
  int get depth => _depth;
  bool get isMoving => _moveStart != null;
  bool get isTicking => _ticker.isActive;
  Duration get traversalDuration => _moveSpan;
  HabitatObjectDefinition? get activeObject => _object;
  double get seconds => _now.inMicroseconds / Duration.microsecondsPerSecond;

  /// Current horizontal position as a fraction of the scene width.
  double get x => _lerp(_fromX, _toX, _travel);

  double get snowOnProps {
    final since = _snowSince;
    return since == null ? 0 : _fraction(_now - since, _snowOnPropsDuration);
  }

  /// Snow settles while the pet is still and falls away during a shake.
  double get snowOnPet {
    final since = _snowSince;
    if (since == null || isMoving || _interactionStart != null) return 0;
    final elapsed = (_now - _stillSince).inMilliseconds;
    final shake = elapsed ~/ _shakeCycleMs * _shakeCycleMs + _shakeStartMs;
    final latest = shake <= elapsed ? shake : shake - _shakeCycleMs;
    final rest = _stillSince +
        Duration(milliseconds: math.max(0, latest + _shakeDurationMs));
    final still = rest > since ? rest : since;
    return _fraction(_now - still, _snowOnPetDuration);
  }

  /// Called by the scene while it builds. Listeners are painters only, so
  /// notifying here just schedules a repaint: switching to a static sky must
  /// not leave the last raindrops frozen on screen.
  void configure({
    required HabitatKind habitat,
    required WeatherKind weather,
    required EvolutionStage stage,
    DayPhase dayPhase = DayPhase.noon,
  }) {
    if (habitat == _habitat &&
        weather == _weather &&
        stage == _stage &&
        dayPhase == _dayPhase) {
      return;
    }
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
    if (dayPhase != _dayPhase) {
      _dayPhase = dayPhase;
      _nightVisits = 0;
      if (dayPhase != DayPhase.night) _restStart = null;
    }
    _syncTicker();
    notifyListeners();
  }

  /// The pet reacts in place, keeping its spot and lane.
  PetMove tickle() {
    _endInteraction();
    const play = [
      PetMove.cheer,
      PetMove.jump,
      PetMove.somersault,
      PetMove.teleport,
      PetMove.ninja
    ];
    final move = play[_playIndex++ % play.length];
    _start(depth: _depth, move: move);
    return move;
  }

  void retreat() {
    _endInteraction();
    final lane = _habitat.depthProfile.lane(_depth);
    final here = x;
    final direction = here < (lane.left + lane.right) / 2 ? 1 : -1;
    _start(depth: _depth, x: here + direction * .16, move: PetMove.run);
  }

  void moveToLane(int depth) {
    _endInteraction();
    if (depth == _depth && !isMoving) return;
    _start(depth: depth, move: PetMove.walk);
  }

  /// Approaches the prop from a visible side before inspecting it.
  void visit(HabitatObjectDefinition object) {
    final layout = this.layout;
    if (layout == null) return;
    final anchor = layout.relativeAnchorOf(object);
    final from = x;
    final depth = layout.depthFor(object);
    final lane = _habitat.depthProfile.lane(depth);
    final height = layout.basePetHeight * lane.scale * _stage.spriteScale;
    final gap = (height * .32 + 8) / math.max(1, layout.size.width);
    final left = anchor.dx - gap;
    final right = anchor.dx + gap;
    final faceLeft =
        left < lane.left || (right <= lane.right && anchor.dx < from);
    final destination = faceLeft ? right : left;
    final distance = (destination - from).abs();
    final run = distance > .30 || (distance > .24 && _random.nextBool());
    _object = object;
    _start(
      depth: depth,
      x: destination,
      move: run ? PetMove.run : PetMove.walk,
      faceLeft: faceLeft,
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
    final travel = _travel;
    final lane = _habitat.depthProfile.lane(_depth);
    final laneScale = _lerp(_fromLaneScale, lane.scale, travel);
    final height = layout.basePetHeight * laneScale;
    final ground = size.height * _lerp(_fromLaneY, lane.y, travel);
    final move = isMoving ? _move : null;
    final effect = _effect(move, linear, height * _stage.spriteScale);
    final (clip, time) = _animation();
    final (sheet, frame) = _frame(clip, time, linear);
    return PetPose(
      foot:
          Offset(size.width * _lerp(_fromX, _toX, travel), ground - effect.arc),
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
      clip: clip,
      clipTimeMs: time,
      turnCenter: -height * _stage.spriteScale * .42,
    );
  }

  /// The rig crouches before lift-off and recovers after ground contact.
  ({double arc, double rotation, double opacity}) _effect(
      PetMove? move, double linear, double height) {
    final airborne = ((linear - .20) / .61).clamp(0.0, 1.0);
    final swing = math.sin(airborne * math.pi);
    final dissolve = ((linear - .51).abs() / .17).clamp(.02, 1.0);
    return switch (move) {
      PetMove.jump => (arc: height * .47 * swing, rotation: 0, opacity: 1),
      PetMove.somersault => (
          arc: height * .62 * swing,
          rotation: airborne * math.pi * 2 * (_facingLeft ? -1 : 1),
          opacity: 1
        ),
      PetMove.teleport => (
          arc: height * .13 * swing,
          rotation: 0,
          opacity: dissolve
        ),
      PetMove.ninja => (arc: 0, rotation: 0, opacity: dissolve),
      PetMove.cheer => (arc: height * .10 * swing, rotation: 0, opacity: 1),
      _ => (arc: 0, rotation: 0, opacity: 1),
    };
  }

  (PetClip, int) _animation() {
    final start = _moveStart;
    if (start != null) {
      final clip = switch (_move) {
        PetMove.jump => PetClip.jump,
        PetMove.somersault => PetClip.tuck,
        PetMove.teleport => PetClip.teleport,
        PetMove.ninja => PetClip.ninja,
        PetMove.walk => PetClip.walk,
        PetMove.run => PetClip.run,
        PetMove.cheer => PetClip.cheer,
      };
      return (clip, (_now - start).inMilliseconds);
    }
    final interaction = _interactionStart;
    if (interaction != null) {
      final ms = (_now - interaction).inMilliseconds;
      return (
        _visitClips[(ms ~/ _visitBeat).clamp(0, _visitClips.length - 1)],
        ms % _visitBeat
      );
    }
    final rest = _restStart;
    if (rest != null) return (PetClip.sleep, (_now - rest).inMilliseconds);
    final still = (_now - _stillSince).inMilliseconds;
    if (_weather == WeatherKind.rain ||
        _weather == WeatherKind.snow ||
        _weather == WeatherKind.storm) {
      final shake = still % _shakeCycleMs - _shakeStartMs;
      if (shake >= 0 && shake < _shakeDurationMs) return (PetClip.shake, shake);
    }
    return (PetClip.idle, still);
  }

  (String, SpriteFrame) _frame(PetClip clip, int ms, double travel) {
    final main = PetSprites.main(_stage);
    final sheet = PetSprites.sheet(main);
    final interaction = switch (clip) {
      PetClip.sniff => PetInteraction.sniff,
      PetClip.wingTouch => PetInteraction.wingTouch,
      PetClip.footTouch => PetInteraction.footTouch,
      _ => null,
    };
    if (interaction != null) {
      final asset = PetSprites.interaction(_stage, interaction);
      return (asset, PetSprites.sheet(asset).at(ms / _visitBeat));
    }
    return (
      main,
      sheet.frame(switch (clip) {
        PetClip.walk => ms ~/ 280 % 4,
        PetClip.run => ms ~/ 190 % 4,
        PetClip.peck => 4 + ms ~/ 375 % 4,
        PetClip.cheer => 4 + ms ~/ 300 % 4,
        PetClip.shake => 8 + ms ~/ 360 % 4,
        PetClip.jump => 12 + (travel * 2).floor().clamp(0, 1),
        PetClip.tuck => 12 + (travel * 4).floor().clamp(0, 3),
        PetClip.teleport => 14,
        PetClip.ninja => 15,
        _ => 0,
      })
    );
  }

  void _start({
    required int depth,
    double? x,
    required PetMove move,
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
    _move = move;
    final destinationLane = _habitat.depthProfile.lane(_depth);
    _toX = _walking
        ? (x ?? fromX)
            .clamp(math.max(.06, destinationLane.left),
                math.min(.94, destinationLane.right))
            .toDouble()
        : fromX;
    _arrivalFacingLeft = faceLeft;
    _facingLeft =
        (_toX - fromX).abs() > .015 ? _toX < fromX : faceLeft ?? _facingLeft;
    _moveSpan = _walking ? _groundTravelDuration() : moveDuration;
    _interactionStart = null;
    _restStart = null;
    _moveStart = _now;
    _syncTicker();
    notifyListeners();
  }

  bool get _walking => _move == PetMove.walk || _move == PetMove.run;

  Duration _groundTravelDuration() {
    final scene = layout;
    if (scene == null) return moveDuration;
    final lane = _habitat.depthProfile.lane(_depth);
    final distance = Offset((_toX - _fromX) * scene.size.width,
            (lane.y - _fromLaneY) * scene.size.height)
        .distance;
    final height = scene.basePetHeight * lane.scale * _stage.spriteScale;
    final speed = math.max(52, height * (_move == PetMove.run ? 1.05 : .61));
    return Duration(
        milliseconds: (1000 * distance / speed).round().clamp(880, 4400));
  }

  void _wander() {
    final layout = this.layout;
    if (_paused ||
        layout == null ||
        _object != null ||
        _restStart != null ||
        isMoving ||
        !_canWander()) {
      return;
    }
    final visible = [
      for (final object in _habitat.objects)
        if (layout.isOnScreen(object)) object,
    ];
    if (visible.isEmpty) return;
    if (_dayPhase == DayPhase.night && _nightVisits++ % 3 == 0) {
      _restStart = _now;
      _syncTicker();
      return;
    }
    visit(visible[_wanderIndex++ % visible.length]);
  }

  void _endInteraction() {
    _object = null;
    _interactionStart = null;
    _stillSince = _now;
  }

  void _tick(Duration elapsed) {
    _now = _tickBase + elapsed;
    _settle();
    notifyListeners();
    _syncTicker();
  }

  void _settle() {
    final start = _moveStart;
    if (start != null && _now - start >= _moveSpan) {
      _moveStart = null;
      _fromX = _toX;
      _facingLeft = _arrivalFacingLeft ?? _facingLeft;
      _stillSince = start + _moveSpan;
      if (_object != null) _interactionStart = _stillSince;
    }
    final interaction = _interactionStart;
    if (interaction != null && _now - interaction >= interactionDuration) {
      _endInteraction();
    }
    final rest = _restStart;
    if (rest != null && _now - rest >= _restDuration) {
      _restStart = null;
      _stillSince = _now;
    }
  }

  bool get _needsFrames =>
      !_paused &&
      (isMoving ||
          _interactionStart != null ||
          _restStart != null ||
          _weather.isAnimated);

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
    return start == null ? 1 : _fraction(_now - start, _moveSpan);
  }

  double get _travel => _walking
      ? Curves.easeInOutSine.transform(_linear)
      : Curves.easeInOut.transform(_linear);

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
