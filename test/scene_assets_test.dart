import 'dart:typed_data';

import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zapagotchi/graphics/zae_manifest.dart';
import 'package:zapagotchi/pet_animation.dart';
import 'package:zapagotchi/pixel_habitat_scene.dart';
import 'package:zapagotchi/scene_layout.dart';
import 'package:zapagotchi/scene_model.dart';

Set<String> _sceneAssets() => {
      for (final habitat in HabitatKind.values) ...[
        for (final phase in DayPhase.values) habitat.backgroundAsset(phase),
        habitat.propsAsset,
      ],
      for (final stage in EvolutionStage.values) ...PetSprites.allFor(stage),
      SceneImages.teleportAsset,
      SceneImages.ninjaAsset,
    };

Future<Size> _pngSize(String asset) async {
  final header = (await rootBundle.load(asset)).buffer.asByteData(0, 24);
  // PNG signature, then the IHDR chunk: width and height, big-endian.
  expect(header.getUint32(0), 0x89504E47, reason: asset);
  return Size(header.getUint32(16, Endian.big).toDouble(),
      header.getUint32(20, Endian.big).toDouble());
}

void main() {
  testWidgets('the bundle holds exactly the bitmaps the scene draws',
      (tester) async {
    final manifest = await AssetManifest.loadFromAssetBundle(rootBundle);
    final bundled = manifest
        .listAssets()
        .where((asset) => asset.startsWith('assets/'))
        .toSet();
    final art = await ZaeManifest.load();
    final needed = {
      ..._sceneAssets(),
      ZaeManifest.location,
      ...art.assets.values.map((asset) => asset.path),
    };
    expect(needed.difference(bundled), isEmpty, reason: 'missing assets');
    // Unused art stays in the repository but must not inflate the app.
    expect(bundled.difference(needed), isEmpty, reason: 'unused assets');
  });

  testWidgets('every prop overlay is authored on the shared canvas',
      (tester) async {
    for (final habitat in HabitatKind.values) {
      expect(await _pngSize(habitat.propsAsset), SceneLayout.propCanvas,
          reason: habitat.propsAsset);
    }
  });

  testWidgets('the sprite atlas matches every sheet', (tester) async {
    for (final stage in EvolutionStage.values) {
      for (final asset in PetSprites.allFor(stage)) {
        final sheet = PetSprites.sheet(asset);
        final size = await _pngSize(asset);
        expect(Size(sheet.width.toDouble(), sheet.height.toDouble()), size,
            reason: '$asset changed: run tool/generate_sprite_atlas.py');
        expect(sheet.frames, isNotEmpty, reason: asset);
        expect(sheet.referenceHeight, greaterThan(0), reason: asset);
        for (final frame in sheet.frames) {
          final bounds = Offset.zero & size;
          expect(bounds.contains(frame.source.topLeft), isTrue, reason: asset);
          expect(frame.source.right, lessThanOrEqualTo(size.width));
          expect(frame.source.bottom, lessThanOrEqualTo(size.height));
        }
      }
      // Main sheets keep their 4×4 meaning: walk, beak, weather, actions.
      expect(PetSprites.sheet(PetSprites.main(stage)).frames, hasLength(16));
    }
  });
}
