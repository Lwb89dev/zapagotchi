import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zapagotchi/main.dart';
import 'package:zapagotchi/pixel_habitat_scene.dart';
import 'package:zapagotchi/scene_model.dart';

/// Galaxy S24 in portrait: 1080×2340 px at 450 dpi.
const _phone = Size(1080, 2340);
const _ratio = 2.8125;

Future<void> _enterHabitat(WidgetTester tester, {Size size = _phone}) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = _ratio;
  addTearDown(tester.view.reset);
  await tester.pumpWidget(const ZapagotchiApp());
  expect(find.text('C’è qualcuno nel nido.'), findsOneWidget);
  await tester.tap(find.text('Continua'));
  await tester.pump(const Duration(seconds: 1));
  await tester.tap(find.text('Entra nel tuo habitat'));
  await tester.pump(const Duration(seconds: 1));
}

/// Where the resting pet stands: x .52 on the front lane of the forest.
Offset _pet(WidgetTester tester) {
  final scene = tester.getRect(find.byType(PixelHabitatScene));
  final lane = HabitatKind.forest.depthProfile.lane(3);
  return Offset(
      scene.left + scene.width * .52, scene.top + scene.height * lane.y - 40);
}

void main() {
  testWidgets('opens the living habitat', (tester) async {
    await _enterHabitat(tester);
    expect(find.text('Habitat'), findsOneWidget);
    expect(find.text('Diario'), findsOneWidget);
  });

  testWidgets('onboarding fits a landscape phone', (tester) async {
    await _enterHabitat(tester, size: _phone.flipped);
    expect(find.text('Habitat'), findsOneWidget);
  });

  testWidgets('an idle habitat requests no frames', (tester) async {
    await _enterHabitat(tester);
    await tester.pump(const Duration(seconds: 2));
    expect(tester.binding.hasScheduledFrame, isFalse);
  });

  testWidgets('tapping the pet tickles it and unlocks decorations',
      (tester) async {
    await _enterHabitat(tester);
    await tester.tapAt(_pet(tester));
    await tester.pump();
    expect(find.text('Sta saltellando felice davanti a te.'), findsOneWidget);
    for (var tap = 0; tap < 2; tap++) {
      await tester.pump(const Duration(seconds: 1));
      await tester.tapAt(_pet(tester));
    }
    await tester.pump(const Duration(seconds: 1));
    await tester.tap(find.text('Decora'));
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('Si illumina al tramonto'), findsOneWidget);
  });

  testWidgets('Android debug unlocks expose rewards and evolution previews',
      (tester) async {
    const unlocks = bool.fromEnvironment('ZAPAGOTCHI_DEBUG_UNLOCKS');
    await _enterHabitat(tester);
    await tester.tap(find.text('Decora'));
    await tester.pump();
    expect(find.byIcon(Icons.lock_rounded),
        unlocks ? findsNothing : findsNWidgets(2));
    if (unlocks) {
      for (final reward in ['Ghirlanda solare', 'Piccolo stagno']) {
        await tester.tap(find.text(reward));
        await tester.pump();
        expect(
            tester
                .widget<ListTile>(find.widgetWithText(ListTile, reward))
                .selected,
            isTrue);
      }
    }
    await tester.tap(find.byTooltip('Chiudi'));
    await tester.pump();
    await tester.tap(find.text('Pet'));
    await tester.pump();
    final preview = find.text('Anteprima evoluzione');
    expect(preview, unlocks ? findsOneWidget : findsNothing);
    if (!unlocks) return;

    await tester.tap(preview);
    await tester.pumpAndSettle();
    final lastStage = find.text('Struzzo leggenda');
    await tester.scrollUntilVisible(lastStage, 160,
        scrollable: find.descendant(
            of: find.byType(ListView), matching: find.byType(Scrollable)));
    await tester.tap(lastStage);
    await tester.pumpAndSettle();
    final scene = find.byType(PixelHabitatScene);
    expect(tester.widget<PixelHabitatScene>(scene).stage,
        EvolutionStage.bitcoinOstrich);
    expect(find.text('0 XP totali'), findsOneWidget);

    await tester.tap(preview);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Progressione normale'));
    await tester.pumpAndSettle();
    expect(tester.widget<PixelHabitatScene>(scene).stage, EvolutionStage.egg);
  });

  testWidgets('back closes the open panel before leaving', (tester) async {
    await _enterHabitat(tester);
    await tester.tap(find.text('Diario'));
    await tester.pump(const Duration(seconds: 1));
    expect(find.text('Il diario'), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pump();
    expect(find.text('Il diario'), findsNothing);
    expect(find.text('Habitat'), findsOneWidget);
  });

  testWidgets('messages use the pet\'s current name', (tester) async {
    tester.view.physicalSize = _phone;
    tester.view.devicePixelRatio = _ratio;
    addTearDown(tester.view.reset);
    await tester.pumpWidget(const ZapagotchiApp());
    await tester.tap(find.text('Continua'));
    // The page animation starts on the next frame.
    await tester.pump();
    await tester.pump(const Duration(seconds: 1));
    await tester.enterText(find.byType(TextField).last, 'Pippo');
    await tester.tap(find.text('Entra nel tuo habitat'));
    await tester.pump(const Duration(seconds: 1));
    // Open path on the front lane, clear of the pet and of every prop.
    final lane = HabitatKind.forest.depthProfile.lane(3);
    final scene = tester.getRect(find.byType(PixelHabitatScene));
    await tester.tapAt(Offset(
        scene.left + scene.width * .75, scene.top + scene.height * lane.y));
    await tester.pump();
    expect(find.text('Pippo si sposta sul livello 4 del sentiero.'),
        findsOneWidget);
  });
}
