import 'dart:math' as math;
import 'dart:ui';

import 'scene_model.dart';

/// Screen geometry of one habitat at one size.
///
/// The background and the prop overlay are cover-fitted to the scene, the
/// pet's lanes are fractions of the scene, and every prop coordinate goes
/// through [propRect]. Hit areas, weather impacts and the pet's destinations
/// therefore follow the props that are actually drawn, in portrait as well as
/// in landscape, where the overlay is cropped very differently.
class SceneLayout {
  SceneLayout(this.size, this.habitat) : propRect = coverRect(propCanvas, size);

  /// Every overlay in `assets/32bit/objects/` is authored at this size.
  static const propCanvas = Size(1586, 992);

  final Size size;
  final HabitatKind habitat;
  final Rect propRect;

  static Rect coverRect(Size content, Size box) {
    if (content.isEmpty || box.isEmpty) return Offset.zero & box;
    final scale =
        math.max(box.width / content.width, box.height / content.height);
    final width = content.width * scale;
    final height = content.height * scale;
    return Rect.fromLTWH(
        (box.width - width) / 2, (box.height - height) / 2, width, height);
  }

  /// The pet never grows past 310 logical pixels, even on tablets.
  double get basePetHeight => math.min(size.height * .37, 310.0);

  Offset anchorOf(HabitatObjectDefinition object) => Offset(
      propRect.left + propRect.width * object.x,
      propRect.top + propRect.height * object.y);

  /// Screen anchors of every prop, computed once per layout.
  late final List<Offset> anchors = [
    for (final object in habitat.objects) anchorOf(object),
  ];

  late final List<HabitatObjectDefinition> depthOrderedObjects = [
    ...habitat.objects
  ]..sort((a, b) {
      final depth = a.y.compareTo(b.y);
      return depth == 0 ? a.id.compareTo(b.id) : depth;
    });

  Rect propBoundsOf(HabitatObjectDefinition object) {
    final bounds = object.bounds;
    return Rect.fromLTRB(
        propRect.left + bounds.left * propRect.width,
        propRect.top + bounds.top * propRect.height,
        propRect.left + bounds.right * propRect.width,
        propRect.top + bounds.bottom * propRect.height);
  }

  /// [anchorOf] as a fraction of the scene: the space of the pet and lanes.
  Offset relativeAnchorOf(HabitatObjectDefinition object) {
    if (size.isEmpty) return Offset(object.x, object.y);
    final anchor = anchorOf(object);
    return Offset(anchor.dx / size.width, anchor.dy / size.height);
  }

  /// Only props the user can see are worth an autonomous visit.
  bool isOnScreen(HabitatObjectDefinition object) {
    final anchor = relativeAnchorOf(object);
    return anchor.dx >= .04 &&
        anchor.dx <= .96 &&
        anchor.dy >= 0 &&
        anchor.dy <= 1;
  }

  HabitatObjectDefinition? objectAt(Offset point) {
    if (propRect.isEmpty) return null;
    final x = (point.dx - propRect.left) / propRect.width;
    final y = (point.dy - propRect.top) / propRect.height;
    HabitatObjectDefinition? best;
    var bestDistance = double.infinity;
    for (final object in habitat.objects) {
      if (!object.bounds.containsEllipse(x, y)) continue;
      final distance = (anchorOf(object) - point).distanceSquared;
      if (distance < bestDistance) {
        best = object;
        bestDistance = distance;
      }
    }
    return best;
  }

  int? levelAt(Offset point) => size.isEmpty
      ? null
      : habitat.depthProfile
          .levelAt(point.dx / size.width, point.dy / size.height);

  /// The lane closest to the prop's anchor, unless the prop names one.
  int depthFor(HabitatObjectDefinition object) {
    final authored = object.depth;
    if (authored != null) return authored.clamp(0, 3).toInt();
    final y = relativeAnchorOf(object).dy;
    final lanes = habitat.depthProfile.lanes;
    var best = 0;
    for (var level = 1; level < lanes.length; level++) {
      if ((lanes[level].y - y).abs() < (lanes[best].y - y).abs()) best = level;
    }
    return best;
  }
}
