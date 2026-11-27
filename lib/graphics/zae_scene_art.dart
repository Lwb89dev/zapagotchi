import 'dart:async';
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';

import '../pet_animation.dart';
import '../scene_controller.dart';
import '../scene_model.dart';
import 'texture_cache.dart';
import 'zae_manifest.dart';

typedef ZaePetFrame = ({
  ZaeTexture texture,
  ZaeFrame frame,
  ZaeFrame? crown,
  double scale,
});

/// Owns images for the procedural slice and hands them to the existing painters.
class ZaeSceneArt extends ChangeNotifier {
  ZaeSceneArt({TextureCache? cache, Future<ZaeManifest> Function()? manifest})
      : _cache = cache ?? TextureCache(budgetBytes: 5 * 1024 * 1024),
        _loadManifest = manifest ?? ZaeManifest.load;

  static const _forestIds = [
    'habitat.forest.backdrop',
    'habitat.forest.terrain',
    'prop.forest.mushroom-ring',
    'prop.forest.hollow-log',
    'prop.forest.forest-crystal',
    'effect.forest.snow.mushroom-ring',
    'effect.forest.snow.hollow-log',
    'effect.forest.snow.forest-crystal',
  ];
  final TextureCache _cache;
  final Future<ZaeManifest> Function() _loadManifest;
  Future<ZaeManifest>? _manifest;
  int _forestRequest = 0;
  int _characterRequest = 0;
  bool _wantsForest = false;
  EvolutionStage? _requestedStage;
  EvolutionStage? _shownStage;
  bool _disposed = false;
  bool forestFailed = false;
  bool characterFailed = false;
  List<ZaeTexture> forest = const [];
  final _snow = <String, ZaeTexture>{};
  ZaeTexture? _character;

  bool get characterReady =>
      _character != null && _shownStage == _requestedStage;

  void load({required bool forestEnabled, required EvolutionStage? stage}) {
    if (forestEnabled != _wantsForest) {
      _wantsForest = forestEnabled;
      forestFailed = false;
      final request = ++_forestRequest;
      if (forestEnabled) {
        unawaited(_loadForest(request));
      } else {
        for (final texture in forest) {
          texture.dispose();
        }
        forest = const [];
        for (final texture in _snow.values) {
          texture.dispose();
        }
        _snow.clear();
        _cache.clearUnused();
      }
    }
    if (stage != _requestedStage) {
      _requestedStage = stage;
      characterFailed = false;
      final request = ++_characterRequest;
      if (stage == null) {
        _releaseCharacter();
      } else if (stage != _shownStage) {
        unawaited(_loadCharacter(stage, request));
      }
    }
  }

  void _releaseCharacter() {
    _character?.dispose();
    _character = null;
    _shownStage = null;
    _cache.clearUnused();
  }

  Future<List<ZaeTexture>> _group(Iterable<String> ids) async {
    final operation = _manifest ??= _loadManifest();
    final ZaeManifest manifest;
    try {
      manifest = await operation;
    } catch (_) {
      if (identical(_manifest, operation)) _manifest = null;
      rethrow;
    }
    final loaded = <ZaeTexture>[];
    try {
      await Future.wait(ids.map((id) async {
        final asset =
            manifest.assets[id] ?? (throw StateError('Missing ZAE art: $id'));
        final lease = await _cache.acquire(asset.path);
        if (lease.image.width != asset.size.width ||
            lease.image.height != asset.size.height ||
            (id.startsWith('ostrich.') &&
                PetClip.values
                    .any((clip) => !asset.clips.containsKey(clip.assetKey))) ||
            (id.startsWith('prop.') && asset.overlayRect == null)) {
          lease.dispose();
          throw FormatException('ZAE texture does not match $id');
        }
        loaded.add(ZaeTexture(asset, lease));
      }));
      final byId = {for (final texture in loaded) texture.asset.id: texture};
      return [for (final id in ids) byId[id]!];
    } catch (_) {
      for (final texture in loaded) {
        texture.dispose();
      }
      rethrow;
    }
  }

  Future<void> _loadForest(int request) async {
    try {
      final loaded = await _group(_forestIds);
      if (_disposed || request != _forestRequest) {
        for (final texture in loaded) {
          texture.dispose();
        }
        if (!_disposed) _cache.clearUnused();
        return;
      }
      final props =
          loaded.where((texture) => texture.asset.overlayRect != null);
      for (final texture in loaded
          .skip(2)
          .where((texture) => texture.asset.overlayRect == null)) {
        _snow[texture.asset.id
            .replaceFirst('effect.forest.snow.', 'prop.forest.')] = texture;
      }
      forest = [
        ...loaded.take(2),
        ...props.toList()
          ..sort((a, b) {
            final order = a.asset.anchor!.dy.compareTo(b.asset.anchor!.dy);
            return order != 0 ? order : a.asset.id.compareTo(b.asset.id);
          })
      ];
    } catch (error) {
      if (_disposed || request != _forestRequest) return;
      forestFailed = true;
      debugPrint('Unable to load procedural habitat: $error');
    }
    notifyListeners();
  }

  Future<void> _loadCharacter(EvolutionStage stage, int request) async {
    try {
      final loaded =
          (await _group(['ostrich.${stage.assetKey}.rig.east'])).single;
      if (_disposed || request != _characterRequest) {
        loaded.dispose();
        if (!_disposed) _cache.clearUnused();
        return;
      }
      _releaseCharacter();
      _character = loaded;
      _shownStage = stage;
    } catch (error) {
      if (_disposed || request != _characterRequest) return;
      _releaseCharacter();
      characterFailed = true;
      debugPrint('Unable to load procedural ${stage.assetKey}: $error');
    }
    notifyListeners();
  }

  ZaePetFrame? pose(PetPose pose) {
    final texture = _character;
    final stage = _shownStage;
    if (texture == null || stage == null) return null;
    final idle = texture.asset.clips[PetClip.idle.assetKey]!;
    final selected = texture.asset.clips[pose.clip.assetKey]!;
    final index = selected.indexAt(pose.clipTimeMs);
    final standing = idle.frames.first;
    final referenceHeight = standing.pivot.dy - standing.offset.dy;
    if (referenceHeight <= 0) return null;
    final main = PetSprites.main(stage);
    final height = PetSprites.sheet(main).referenceHeight *
        PetSprites.scaleFor(main, stage, pose.height);
    return (
      texture: texture,
      frame: selected.frames[index],
      crown: identical(selected, idle) ? texture.asset.crownSnow[index] : null,
      scale: height / referenceHeight,
    );
  }

  ZaeTexture? snowFor(ZaeTexture prop) => _snow[prop.asset.id];

  void memoryPressure() => _cache.clearUnused();

  @override
  void dispose() {
    _disposed = true;
    for (final texture in [...forest, ..._snow.values]) {
      texture.dispose();
    }
    _character?.dispose();
    _cache.dispose();
    super.dispose();
  }
}

class ZaeTexture {
  const ZaeTexture(this.asset, this._lease);

  final ZaeAsset asset;
  final TextureLease _lease;

  ui.Image get image => _lease.image;

  void dispose() => _lease.dispose();
}
