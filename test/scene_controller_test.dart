import 'dart:math' as math;

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zapagotchi/pet_animation.dart';
import 'package:zapagotchi/scene_controller.dart';
import 'package:zapagotchi/scene_layout.dart';
import 'package:zapagotchi/scene_model.dart';

const _frame = Duration(milliseconds: 16);

SceneController _controller(Size size,
    {WeatherKind weather = WeatherKind.clear, bool canWander = true}) {
  final controller = SceneController(
      vsync: const TestVSync(),
      random: math.Random(7),
      canWander: () => canWander)
    ..configure(
        habitat: HabitatKind.forest,
        weather: weather,
        stage: EvolutionStage.youngOstrich)
    ..layout = SceneLayout(size, HabitatKind.forest);
  return controller;
}

Future<void> _advance(WidgetTester tester, Duration duration) async {
  final end = tester.binding.clock.now().add(duration);
  while (tester.binding.clock.now().isBefore(end)) {
    await tester.pump(_frame);
  }
}

void main() {
  const size = Size(800, 360);

  testWidgets('an idle pet under a clear sky costs no frames', (tester) async {
    final controller = _controller(size);
    expect(controller.isTicking, isFalse);
    controller.tickle();
    expect(controller.isTicking, isTrue);
    await _advance(tester, SceneController.moveDuration + _frame * 2);
    expect(controller.isMoving, isFalse);
    expect(controller.isTicking, isFalse);
    controller.dispose();
  });

  testWidgets('animated weather keeps ticking until paused', (tester) async {
    final controller = _controller(size, weather: WeatherKind.rain);
    expect(controller.isTicking, isTrue);
    controller.pause();
    expect(controller.isTicking, isFalse);
    controller.resume();
    expect(controller.isTicking, isTrue);
    controller.configure(
        habitat: HabitatKind.forest,
        weather: WeatherKind.fog,
        stage: EvolutionStage.youngOstrich);
    expect(controller.isTicking, isFalse);
    controller.dispose();
  });

  testWidgets('a static sky repaints once instead of freezing the rain',
      (tester) async {
    final controller = _controller(size, weather: WeatherKind.rain);
    var repaints = 0;
    controller.addListener(() => repaints++);
    controller.configure(
        habitat: HabitatKind.forest,
        weather: WeatherKind.clear,
        stage: EvolutionStage.youngOstrich);
    expect(repaints, 1);
    expect(controller.isTicking, isFalse);
    controller.configure(
        habitat: HabitatKind.forest,
        weather: WeatherKind.clear,
        stage: EvolutionStage.youngOstrich);
    expect(repaints, 1, reason: 'an unchanged scene stays quiet');
    controller.dispose();
  });

  testWidgets('a visit plays the interaction, then frees the pet',
      (tester) async {
    final controller = _controller(size);
    final crystal = HabitatKind.forest.objects.last;
    controller.visit(crystal);
    expect(controller.activeObject, same(crystal));
    final walking = controller.pose(controller.layout!);
    expect(walking.clip, anyOf(PetClip.walk, PetClip.run));
    expect(walking.foot.dy, walking.ground);
    await _advance(tester, controller.traversalDuration + _frame * 2);
    final pose = controller.pose(controller.layout!);
    expect(pose.sheet, contains('interactions30'));
    expect(pose.clip, PetClip.sniff);
    for (final next in [PetClip.peck, PetClip.wingTouch, PetClip.footTouch]) {
      await _advance(tester, const Duration(milliseconds: 1500));
      expect(controller.pose(controller.layout!).clip, next);
    }
    await _advance(tester, const Duration(milliseconds: 1500));
    expect(controller.activeObject, isNull);
    expect(controller.isTicking, isFalse);
    final standing = controller.pose(controller.layout!);
    expect(standing.sheet, PetSprites.main(EvolutionStage.youngOstrich));
    controller.dispose();
  });

  testWidgets('all play gestures can be called in one spot', (tester) async {
    final controller = _controller(size);
    final original = controller.pose(controller.layout!);
    for (final clip in [
      PetClip.cheer,
      PetClip.jump,
      PetClip.tuck,
      PetClip.teleport,
      PetClip.ninja
    ]) {
      controller.tickle();
      final pose = controller.pose(controller.layout!);
      expect(pose.clip, clip);
      expect(pose.foot, original.foot);
      await _advance(tester, SceneController.moveDuration + _frame * 2);
      expect(controller.pose(controller.layout!).clip, PetClip.idle);
    }
    controller.dispose();
  });

  testWidgets('an interrupted traversal continues from where the pet is',
      (tester) async {
    final controller = _controller(size);
    final layout = controller.layout!;
    controller.visit(HabitatKind.forest.objects.last);
    await _advance(tester, SceneController.moveDuration ~/ 2);
    final before = controller.pose(layout).ground;
    final x = controller.x;
    controller.tickle();
    await tester.pump(_frame);
    expect(controller.x, closeTo(x, .01));
    expect(controller.pose(layout).ground, closeTo(before, 2));
    controller.dispose();
  });

  testWidgets('the pet is drawn with its feet on the lane', (tester) async {
    final controller = _controller(size);
    final layout = controller.layout!;
    final pose = controller.pose(layout);
    final lane = HabitatKind.forest.depthProfile.lane(3);
    expect(pose.foot.dy, closeTo(size.height * lane.y, 1e-9));
    expect(pose.bounds.bottom, closeTo(pose.foot.dy, 1));
    expect(pose.bounds.contains(pose.foot - const Offset(0, 20)), isTrue);
    controller.dispose();
  });

  testWidgets('autonomy only visits props that are on screen', (tester) async {
    final controller = _controller(const Size(384, 800));
    await _advance(tester, SceneController.wanderInterval + _frame);
    expect(controller.activeObject?.id, 'hollow-log');
    controller.dispose();
  });

  testWidgets('autonomy waits while a sheet is open', (tester) async {
    final controller = _controller(size, canWander: false);
    await _advance(tester, SceneController.wanderInterval + _frame);
    expect(controller.activeObject, isNull);
    expect(controller.isMoving, isFalse);
    controller.dispose();
  });

  testWidgets('snow settles on the props and slides off a moving pet',
      (tester) async {
    final controller = _controller(size, weather: WeatherKind.snow);
    await _advance(tester, const Duration(milliseconds: 4460));
    expect(controller.snowOnProps, closeTo(.45, .05));
    expect(controller.snowOnPet, greaterThan(.9));
    await _advance(tester, const Duration(milliseconds: 700));
    expect(controller.pose(controller.layout!).clip, PetClip.shake);
    expect(controller.snowOnPet, 0);
    controller.tickle();
    expect(controller.snowOnPet, 0);
    controller.dispose();
  });
}
