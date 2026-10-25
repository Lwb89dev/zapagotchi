import 'package:flutter/painting.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zapagotchi/scene_layout.dart';
import 'package:zapagotchi/scene_model.dart';

const _portrait = Size(384, 800);
const _landscape = Size(800, 360);

void main() {
  test('cover fitting fills the box and keeps the aspect ratio', () {
    final rect = SceneLayout.coverRect(SceneLayout.propCanvas, _portrait);
    expect(rect.height, closeTo(_portrait.height, 1e-9));
    expect(rect.center.dx, closeTo(_portrait.width / 2, 1e-9));
    expect(rect.width / rect.height,
        closeTo(SceneLayout.propCanvas.aspectRatio, 1e-9));
    final wide = SceneLayout.coverRect(SceneLayout.propCanvas, _landscape);
    expect(wide.width, closeTo(_landscape.width, 1e-9));
    expect(wide.top, lessThan(0));
  });

  test('each prop is hit where it is drawn, on every aspect ratio', () {
    for (final size in [_portrait, _landscape, const Size(960, 540)]) {
      for (final habitat in HabitatKind.values) {
        final layout = SceneLayout(size, habitat);
        for (final object in habitat.objects) {
          final bounds = object.bounds;
          final center = layout.propRect.topLeft +
              Offset(layout.propRect.width * (bounds.left + bounds.right) / 2,
                  layout.propRect.height * (bounds.top + bounds.bottom) / 2);
          expect(layout.objectAt(center), same(object),
              reason: '${habitat.name}/${object.id} at $size');
        }
      }
    }
  });

  test('portrait crops the side props and only the visible ones count', () {
    final layout = SceneLayout(_portrait, HabitatKind.forest);
    final visible = HabitatKind.forest.objects
        .where(layout.isOnScreen)
        .map((object) => object.id);
    expect(visible, ['hollow-log']);
    final wide = SceneLayout(_landscape, HabitatKind.forest);
    expect(HabitatKind.forest.objects.where(wide.isOnScreen), hasLength(3));
  });

  test('empty path and lanes are told apart from props', () {
    final layout = SceneLayout(_landscape, HabitatKind.forest);
    final lane = HabitatKind.forest.depthProfile.lane(3);
    final onPath = Offset(_landscape.width * .5, _landscape.height * lane.y);
    expect(layout.objectAt(onPath), isNull);
    expect(layout.levelAt(onPath), 3);
    expect(layout.levelAt(const Offset(400, 20)), isNull);
  });

  test('a visit lands on the lane nearest to the drawn prop', () {
    final layout = SceneLayout(_landscape, HabitatKind.forest);
    final log = HabitatKind.forest.objects
        .firstWhere((object) => object.id == 'hollow-log');
    expect(layout.depthFor(log), 0);
    final crystal = HabitatKind.forest.objects
        .firstWhere((object) => object.id == 'forest-crystal');
    expect(layout.depthFor(crystal), greaterThan(1));
  });
}
