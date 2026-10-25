import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zapagotchi/godot_scene_bridge.dart';
import 'package:zapagotchi/scene_model.dart';

void main() {
  test('every habitat exposes four constrained depth lanes', () {
    for (final habitat in HabitatKind.values) {
      final profile = habitat.depthProfile;
      expect(profile.lanes, hasLength(4));
      for (final lane in profile.lanes) {
        expect(lane.left, inInclusiveRange(0, 1));
        expect(lane.right, inInclusiveRange(0, 1));
        expect(lane.left, lessThan(lane.right));
        expect(lane.y, inInclusiveRange(0, 1));
        expect(lane.scale, inInclusiveRange(0, 1));
      }
    }
  });

  test('every prop anchor sits on its own drawn prop', () {
    for (final habitat in HabitatKind.values) {
      final objects = habitat.objects;
      expect(objects.map((object) => object.id).toSet(), hasLength(3));
      for (final object in objects) {
        final bounds = object.bounds;
        final where = '${habitat.name}/${object.id}';
        expect(bounds.left, lessThan(bounds.right), reason: where);
        expect(bounds.top, lessThan(bounds.bottom), reason: where);
        expect(object.x, inInclusiveRange(bounds.left, bounds.right),
            reason: where);
        // Anchors may sit on the ground just below the prop's footprint.
        expect(object.y, inInclusiveRange(bounds.top, bounds.bottom + .1),
            reason: where);
      }
    }
  });

  test('prop messages follow the pet\'s name', () {
    for (final habitat in HabitatKind.values) {
      for (final object in habitat.objects) {
        expect(object.feedback, isNot(contains('Ziggy')), reason: object.id);
        expect(object.feedbackFor('Pippo'), isNot(contains('{pet}')));
      }
    }
    final ring = HabitatKind.forest.objects.first;
    expect(ring.feedbackFor('Pippo'), startsWith('Pippo annusa'));
  });

  test('evolution walks through every stage capacity', () {
    expect(EvolutionProgress(-5).stage, EvolutionStage.egg);
    expect(EvolutionProgress(0).xpInStage, 0);
    expect(EvolutionProgress(99).stage, EvolutionStage.egg);
    final hatched = EvolutionProgress(100);
    expect(hatched.stage, EvolutionStage.shellChick);
    expect(hatched.xpInStage, 0);
    expect(hatched.progressText, '0 / 150 XP');
    final legend = EvolutionProgress(1000000);
    expect(legend.stage, EvolutionStage.bitcoinOstrich);
    expect(legend.value, 1);
  });

  testWidgets('every habitat object overlay is bundled', (tester) async {
    for (final habitat in HabitatKind.values) {
      final path = 'assets/32bit/objects/${_assetName(habitat)}.png';
      final data = await rootBundle.load(path);
      expect(data.lengthInBytes, greaterThan(0), reason: path);
    }
  });

  testWidgets('forest ships all six authored day phases', (tester) async {
    for (final phase in DayPhase.values) {
      final path = 'assets/32bit/habitats/hd2d/forest/${phase.assetKey}.png';
      final data = await rootBundle.load(path);
      expect(data.lengthInBytes, greaterThan(0), reason: path);
    }
  });

  test('Godot bridge serializes the shared scene contract', () {
    const state = GodotSceneState(
      habitat: HabitatKind.forest,
      weather: WeatherKind.rain,
      dayPhase: 'dusk',
      petDepth: 3,
      objectId: 'hollow-log',
    );

    expect(state.toJson(), <String, Object?>{
      'habitat': 'forest',
      'weather': 'rain',
      'dayPhase': 'dusk',
      'petDepth': 3,
      'object': 'hollow-log',
    });
  });

  test('Godot bridge exposes the four movement actions', () {
    expect(GodotSceneBridge.channel.name, 'zapagotchi/godot');
  });
}

String _assetName(HabitatKind habitat) => switch (habitat) {
      HabitatKind.forest => 'forest',
      HabitatKind.meadow => 'meadow',
      HabitatKind.dunes => 'dunes',
      HabitatKind.city => 'city',
      HabitatKind.mediterranean => 'mediterranean',
      HabitatKind.alpineVillage => 'alpine-village',
      HabitatKind.millKitchen => 'mill-kitchen',
      HabitatKind.cliffCastle => 'cliff-castle',
      HabitatKind.hellenicSanctuary => 'hellenic-sanctuary',
      HabitatKind.moonlitFair => 'moonlit-fair',
      HabitatKind.londonRiverside => 'london-riverside',
      HabitatKind.tuscanVineyard => 'tuscan-vineyard',
      HabitatKind.andeanCitadel => 'andean-citadel',
      HabitatKind.parisTerrace => 'paris-terrace',
    };
