import 'dart:ui';

import '../scene_model.dart';

/// Phase-specific material response. Chroma shifts are separated from the
/// local crystal emission and the pet's short contact shadow.
class ZaeLighting {
  ZaeLighting(DayPhase phase, WeatherKind weather)
      : ambient = Paint()..filterQuality = FilterQuality.none,
        emission = switch (phase) {
          DayPhase.night => .51,
          DayPhase.dawn || DayPhase.sunset => .31,
          _ => .10,
        },
        shadowDirection = switch (phase) {
          DayPhase.dawn || DayPhase.morning => -.31,
          DayPhase.afternoon || DayPhase.sunset => .38,
          _ => .16,
        } {
    if (phase != DayPhase.noon || weather != WeatherKind.clear) {
      ambient.colorFilter = ColorFilter.matrix(_exposure(phase, weather));
    }
  }

  final Paint ambient;
  final double emission;
  final double shadowDirection;

  static List<double> _exposure(DayPhase phase, WeatherKind weather) {
    final (r, g, b, redLift, greenLift, blueLift) = switch (phase) {
      DayPhase.dawn => (.78, .69, .83, 7.0, 2.0, 12.0),
      DayPhase.morning => (.94, .96, .99, 2.0, 4.0, 6.0),
      DayPhase.noon => (1.0, 1.0, 1.0, 0.0, 0.0, 0.0),
      DayPhase.afternoon => (1.06, .94, .83, 8.0, 4.0, .0),
      DayPhase.sunset => (1.03, .72, .60, 10.0, 4.0, 7.0),
      DayPhase.night => (.30, .43, .63, 0.0, 3.0, 17.0),
    };
    final shade = switch (weather) {
      WeatherKind.rain => .88,
      WeatherKind.storm => .74,
      WeatherKind.snow || WeatherKind.fog => .93,
      _ => 1.0,
    };
    return <double>[
      r * shade,
      0,
      0,
      0,
      redLift,
      0,
      g * shade,
      0,
      0,
      greenLift,
      0,
      0,
      b * shade,
      0,
      blueLift,
      0,
      0,
      0,
      1,
      0,
    ];
  }

  void paintCrystalEmission(Canvas canvas, Offset anchor, double scale) {
    final radius = scale * .073;
    final center = anchor - Offset(0, radius * .56);
    if (emission < .2) return;
    final light = Paint()
      ..shader = Gradient.radial(center, radius, [
        Color.fromRGBO(141, 107, 255, emission),
        Color.fromRGBO(101, 69, 210, emission * .40),
        const Color(0x006545D2),
      ], const [
        0.0,
        .43,
        1.0
      ]);
    canvas.drawCircle(center, radius, light);
  }
}
