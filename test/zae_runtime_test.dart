import 'dart:async';
import 'dart:ui' as ui;

import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:zapagotchi/graphics/texture_cache.dart';
import 'package:zapagotchi/graphics/zae_manifest.dart';
import 'package:zapagotchi/graphics/zae_scene_art.dart';
import 'package:zapagotchi/pet_animation.dart';
import 'package:zapagotchi/pixel_habitat_scene.dart';
import 'package:zapagotchi/scene_controller.dart';
import 'package:zapagotchi/scene_model.dart';

ui.Image _image(int w, int h) {
  final recording = ui.PictureRecorder();
  ui.Canvas(recording).drawColor(const ui.Color(0xFF73438E), ui.BlendMode.src);
  final picture = recording.endRecording();
  try {
    return picture.toImageSync(w, h);
  } finally {
    picture.dispose();
  }
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  test('compiled assets use the forest anchors consumed by Flutter', () async {
    final manifest = await ZaeManifest.load();
    expect(manifest.assets, hasLength(8 + EvolutionStage.values.length));
    for (final prop in HabitatKind.forest.objects) {
      final asset = manifest.assets['prop.forest.${prop.id}']!;
      expect(asset.anchor, ui.Offset(prop.x, prop.y));
      expect(
          manifest.assets['effect.forest.snow.${prop.id}']!.size, asset.size);
      final rect = asset.overlayRect!;
      expect(rect.left, greaterThanOrEqualTo(prop.bounds.left));
      expect(rect.top, greaterThanOrEqualTo(prop.bounds.top));
      expect(rect.right, lessThanOrEqualTo(prop.bounds.right + .000001));
      expect(rect.bottom, lessThanOrEqualTo(prop.bounds.bottom + .000001));
    }
    for (final stage in EvolutionStage.values) {
      final asset = manifest.assets['ostrich.${stage.assetKey}.rig.east']!;
      expect(asset.clips.keys.toSet(),
          PetClip.values.map((clip) => clip.assetKey).toSet());
      expect(asset.frames.map((frame) => frame.pivot).toSet(), hasLength(1));
      final idle = asset.clips[PetClip.idle.assetKey]!;
      final sniff = asset.clips[PetClip.sniff.assetKey]!;
      expect(asset.crownSnow, hasLength(idle.frames.length));
      expect(idle.indexAt(16), 0);
      expect(idle.indexAt(idle.frames.first.durationMs), 1);
      expect(idle.indexAt(idle.durationMs), 0);
      expect(sniff.durationMs, 1500);
      expect(sniff.indexAt(1600), sniff.frames.length - 1);
    }
  });

  testWidgets('the experimental scene resolves a tap to the existing prop',
      (tester) async {
    final controller = SceneController(vsync: const TestVSync());
    final hollow = HabitatKind.forest.objects
        .firstWhere((object) => object.id == 'hollow-log');
    HabitatObjectDefinition? tapped;

    await tester.pumpWidget(Directionality(
      textDirection: TextDirection.ltr,
      child: PixelHabitatScene(
        useProceduralArt: true,
        controller: controller,
        habitat: HabitatKind.forest,
        dayPhase: DayPhase.noon,
        weather: WeatherKind.clear,
        stage: EvolutionStage.matureOstrich,
        onPetTap: () {},
        onPetLongPress: () {},
        onObjectTap: (object) => tapped = object,
        onDepthChange: (_) {},
        onEmptyTap: () {},
      ),
    ));
    final plane = controller.layout!.propRect;
    final bounds = hollow.bounds;
    await tester.tapAt(ui.Offset(
        plane.left + plane.width * (bounds.left + bounds.right) / 2,
        plane.top + plane.height * (bounds.top + bounds.bottom) / 2));
    expect(tapped, same(hollow));
    await tester.pumpWidget(const SizedBox.shrink());
    controller.dispose();
  });

  test('manifest rejects unrelated paths and out-of-bounds geometry', () {
    expect(
        () => ZaeManifest.parse('{"schemaVersion":1,"assets":['
            '{"id":"forest","path":"../forest.webp","width":2,"height":2}]}'),
        throwsFormatException);
    expect(
        () => ZaeManifest.parse('{"schemaVersion":1,"assets":['
            '{"id":"forest","path":"forest.webp","width":2,"height":2,'
            '"metadata":{"overlayRect":[0,0,2,1],"anchor":[0,0]}}]}'),
        throwsFormatException);
  });

  test('leases deduplicate concurrent loads and evict cold entries', () async {
    final gate = Completer<ui.Image>();
    var decodes = 0;
    final cache = TextureCache(
        budgetBytes: 16,
        decode: (path) async {
          decodes++;
          if (path == 'same') return gate.future;
          return _image(2, 2);
        });
    final first = cache.acquire('same');
    final second = cache.acquire('same');
    expect(decodes, 1);
    gate.complete(_image(2, 2));
    final leases = await Future.wait([first, second]);
    final other = await cache.acquire('other');
    expect(cache.residentBytes, 32);
    leases.first.dispose();
    expect(leases.last.image.debugDisposed, isFalse);
    leases.last.dispose();
    expect(leases.last.image.debugDisposed, isTrue);
    expect(other.image.debugDisposed, isFalse);
    cache.dispose();
    expect(other.image.debugDisposed, isFalse);
    other.dispose();
    expect(other.image.debugDisposed, isTrue);
  });

  test('a failed load can be retried and disposal cancels ownership', () async {
    final late = Completer<ui.Image>();
    var attempts = 0;
    final cache = TextureCache(
        budgetBytes: 16,
        decode: (path) async {
          if (path == 'pending') return late.future;
          if (++attempts == 1) throw StateError('decode failed');
          return _image(2, 2);
        });
    await expectLater(cache.acquire('retry'), throwsStateError);
    (await cache.acquire('retry')).dispose();
    final request = cache.acquire('pending');
    final rejected = expectLater(request, throwsStateError);
    cache.dispose();
    final decoded = _image(2, 2);
    late.complete(decoded);
    await rejected;
    expect(decoded.debugDisposed, isTrue);
  });

  test('rapid forest changes do not publish a stale decode', () async {
    final manifest = await ZaeManifest.load();
    final sizes = {
      for (final asset in manifest.assets.values) asset.path: asset.size
    };
    final started = Completer<void>();
    final proceed = Completer<void>();
    final cache = TextureCache(
        budgetBytes: 5000000,
        decode: (path) async {
          if (!started.isCompleted) started.complete();
          await proceed.future;
          final size = sizes[path]!;
          return _image(size.width.toInt(), size.height.toInt());
        });
    final art = ZaeSceneArt(cache: cache, manifest: () async => manifest);
    var notifications = 0;
    final ready = Completer<void>();
    art.addListener(() {
      notifications++;
      if (!ready.isCompleted) ready.complete();
    });
    art.load(forestEnabled: true, stage: null);
    await started.future;
    art.load(forestEnabled: false, stage: null);
    art.load(forestEnabled: true, stage: null);
    proceed.complete();
    await ready.future;
    expect(notifications, 1);
    expect(art.forest, hasLength(5));
    art.load(forestEnabled: false, stage: null);
    expect(art.forest, isEmpty);
    expect(cache.residentBytes, 0);
    art.dispose();
  });

  test('a stage switch keeps the old rig until the requested rig is ready',
      () async {
    final manifest = await ZaeManifest.load();
    final byPath = {
      for (final asset in manifest.assets.values) asset.path: asset
    };
    final slowEgg = Completer<void>();
    final cache = TextureCache(
        budgetBytes: 5000000,
        decode: (path) async {
          final asset = byPath[path]!;
          if (asset.id.startsWith('ostrich.egg.')) await slowEgg.future;
          return _image(asset.size.width.toInt(), asset.size.height.toInt());
        });
    final art = ZaeSceneArt(cache: cache, manifest: () async => manifest);
    Future<void> load(EvolutionStage stage) async {
      final loaded = Completer<void>();
      void check() {
        if (art.characterReady && !loaded.isCompleted) loaded.complete();
      }

      art.addListener(check);
      art.load(forestEnabled: false, stage: stage);
      await loaded.future;
      art.removeListener(check);
    }

    await load(EvolutionStage.pullet);
    final resident = cache.residentBytes;
    art.load(forestEnabled: false, stage: EvolutionStage.egg);
    expect(art.characterReady, isFalse);
    expect(cache.residentBytes, resident);
    await load(EvolutionStage.bitcoinOstrich);
    slowEgg.complete();
    await Future<void>.delayed(Duration.zero);
    expect(art.characterReady, isTrue);
    final size = manifest.assets['ostrich.bitcoin-ostrich.rig.east']!.size;
    expect(cache.residentBytes, size.width * size.height * 4);
    art.dispose();
  });
}
