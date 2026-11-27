import 'dart:typed_data';
import 'dart:ui';

import 'scene_model.dart';

/// Runtime weather simulation. The generated weather bitmaps remain available
/// as art references, but particles, impacts and snow caps are rendered from
/// state so the environment can respond to the pet and its props.
///
/// Particles follow a continuous clock and are batched into a handful of
/// point draws per frame; paints are shared and never reallocated.
class SceneWeather {
  /// One full fall of the slowest drop lasts this long.
  static const _cycleSeconds = 16.0;

  static final _rain = Paint()
    ..color = const Color(0xC8CDEBFF)
    ..strokeWidth = 2.0
    ..strokeCap = StrokeCap.square;
  static final _snow = Paint()
    ..color = const Color(0xE8FFF9FF)
    ..strokeCap = StrokeCap.round;
  static final _rainImpact = Paint()
    ..color = const Color(0xB8D8EEFF)
    ..style = PaintingStyle.stroke
    ..strokeWidth = 1.5;
  static final _snowImpact = Paint()
    ..color = const Color(0xD8FFFFFF)
    ..style = PaintingStyle.stroke
    ..strokeWidth = 1.5;
  static final _fog = Paint()..color = const Color(0x201F2847);
  static final _heat = Paint()..color = const Color(0x221F1724);
  static final _cap = Paint();

  // Reused between frames: at most 58 particles, 4 floats each.
  final _lines = Float32List(58 * 4);
  final _flakes = [
    Float32List(58 * 2),
    Float32List(58 * 2),
    Float32List(58 * 2)
  ];
  final _flakeCounts = [0, 0, 0];

  void paint(
    Canvas canvas,
    Size size, {
    required WeatherKind weather,
    required double seconds,
    required Offset petFoot,
    required double petGround,
    required Rect petBounds,
    required bool petMoving,
    required double snowOnProps,
    required double snowOnPet,
    required List<Offset> anchors,
    bool legacySnowOnProps = true,
    bool legacySnowOnPet = true,
  }) {
    final tick = seconds / _cycleSeconds;
    switch (weather) {
      case WeatherKind.clear:
        return;
      case WeatherKind.fog:
        canvas.drawRect(
            Offset(0, size.height * .36) & Size(size.width, size.height * .42),
            _fog);
        return;
      case WeatherKind.heatWave:
        _paintHeat(canvas, size, tick);
        return;
      case WeatherKind.rain || WeatherKind.storm || WeatherKind.snow:
        _paintParticles(
            canvas, size, weather, tick, petFoot, petGround, anchors);
    }
    if (weather != WeatherKind.snow) return;
    if (legacySnowOnProps) {
      _cap.color = Color.lerp(
          const Color(0x00FFFFFF), const Color(0xE8FFF9FF), snowOnProps)!;
      for (final anchor in anchors) {
        canvas.drawOval(
            Rect.fromCenter(
                center: anchor - const Offset(0, 8),
                width: 54 + snowOnProps * 20,
                height: 10 + snowOnProps * 8),
            _cap);
      }
    }
    if (!legacySnowOnPet || petMoving || snowOnPet <= 0) return;
    _cap.color = Color.lerp(
        const Color(0x00FFFFFF), const Color(0xF2FFFFFF), snowOnPet)!;
    // Snow settles on the crown of the current pose.
    canvas.drawOval(
        Rect.fromCenter(
            center: Offset(petFoot.dx, petBounds.top + petBounds.height * .08),
            width: 32 + snowOnPet * 16,
            height: 9 + snowOnPet * 5),
        _cap);
  }

  void _paintHeat(Canvas canvas, Size size, double tick) {
    for (var index = 0; index < 7; index++) {
      final x = size.width * (index + .5) / 7;
      final wave = (tick * 6 + index) % 1;
      _lines
        ..[index * 4] = x
        ..[index * 4 + 1] = size.height * (.28 + wave * .25)
        ..[index * 4 + 2] = x + 3
        ..[index * 4 + 3] = size.height * (.18 + wave * .25);
    }
    canvas.drawRawPoints(
        PointMode.lines, Float32List.sublistView(_lines, 0, 7 * 4), _heat);
  }

  void _paintParticles(Canvas canvas, Size size, WeatherKind weather,
      double tick, Offset petFoot, double petGround, List<Offset> anchors) {
    final isSnow = weather == WeatherKind.snow;
    final count = weather == WeatherKind.storm ? 58 : 38;
    final impact = isSnow ? _snowImpact : _rainImpact;
    var lines = 0;
    _flakeCounts.fillRange(0, 3, 0);
    for (var index = 0; index < count; index++) {
      final seed = (index * 37 + 11) % 101;
      final speed = (1.0 + (index % 5) * .13) * (isSnow ? .62 : 1.0);
      final progress = (tick * speed + index * .071) % 1;
      final drift = isSnow ? (progress * 2 - 1) * 15 : progress * 13;
      final point =
          Offset(size.width * seed / 100 + drift, progress * size.height);
      if ((point.dx - petFoot.dx).abs() < 35 &&
          (point.dy - petGround).abs() < 90) {
        canvas.drawCircle(Offset(petFoot.dx, petGround - 8), 7, impact);
        continue;
      }
      final anchor = _nearest(point, anchors);
      if (anchor != null) {
        canvas.drawArc(Rect.fromCenter(center: anchor, width: 14, height: 7),
            .1, 2.9, false, impact);
        continue;
      }
      if (isSnow) {
        final bucket = index % 3;
        _flakes[bucket][_flakeCounts[bucket] * 2] = point.dx;
        _flakes[bucket][_flakeCounts[bucket] * 2 + 1] = point.dy;
        _flakeCounts[bucket]++;
        continue;
      }
      _lines
        ..[lines * 4] = point.dx
        ..[lines * 4 + 1] = point.dy
        ..[lines * 4 + 2] = point.dx - 5
        ..[lines * 4 + 3] = point.dy + 13;
      lines++;
    }
    if (lines > 0) {
      canvas.drawRawPoints(PointMode.lines,
          Float32List.sublistView(_lines, 0, lines * 4), _rain);
    }
    for (var bucket = 0; bucket < 3; bucket++) {
      if (_flakeCounts[bucket] == 0) continue;
      // A round point this wide is a flake of radius 2.4 + bucket.
      _snow.strokeWidth = (2.4 + bucket) * 2;
      canvas.drawRawPoints(
          PointMode.points,
          Float32List.sublistView(_flakes[bucket], 0, _flakeCounts[bucket] * 2),
          _snow);
    }
  }

  static Offset? _nearest(Offset point, List<Offset> anchors) {
    for (final anchor in anchors) {
      if ((point - anchor).distanceSquared < 34 * 34) return anchor;
    }
    return null;
  }
}
