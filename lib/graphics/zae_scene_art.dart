import 'dart:async';
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';

import '../pet_animation.dart';
import '../scene_controller.dart';
import '../scene_model.dart';
import 'texture_cache.dart';
import 'zae_manifest.dart';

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
  static const _adultClips = [
    'idle',
    'sniff',
    'wing-touch',
    'foot-touch',
    'jump',
    'tuck',
    'shake',
  ];
  static const _adultPrefix = 'ostrich.adult.';

  final TextureCache _cache;
  final Future<ZaeManifest> Function() _loadManifest;
  Future<ZaeManifest>? _manifest;
  int _forestRequest = 0;
  int _adultRequest = 0;
  bool _wantsForest = false;
  bool _wantsAdult = false;
  bool _disposed = false;
  bool forestFailed = false;
  bool adultFailed = false;
  List<ZaeTexture> forest = const [];
  final _clips = <String, ZaeTexture>{};
  final _snow = <String, ZaeTexture>{};
  ZaeTexture? _snowOnAdult;

  bool get adultReady => _clips.length == _adultClips.length;

  void load({required bool forestEnabled, required bool adultEnabled}) {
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
    if (adultEnabled != _wantsAdult) {
      _wantsAdult = adultEnabled;
      adultFailed = false;
      final request = ++_adultRequest;
      if (adultEnabled) {
        unawaited(_loadAdult(request));
      } else {
        for (final texture in _clips.values) {
          texture.dispose();
        }
        _clips.clear();
        _snowOnAdult?.dispose();
        _snowOnAdult = null;
        _cache.clearUnused();
      }
    }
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
            (id.startsWith(_adultPrefix) && asset.frames.isEmpty) ||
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

  Future<void> _loadAdult(int request) async {
    try {
      final loaded = await _group([
        ..._adultClips.map((clip) => '$_adultPrefix$clip.east'),
        'effect.ostrich.adult.snow.east',
      ]);
      if (_disposed || request != _adultRequest) {
        for (final texture in loaded) {
          texture.dispose();
        }
        if (!_disposed) _cache.clearUnused();
        return;
      }
      for (var index = 0; index < _adultClips.length; index++) {
        _clips[_adultClips[index]] = loaded[index];
      }
      _snowOnAdult = loaded.last;
    } catch (error) {
      if (_disposed || request != _adultRequest) return;
      adultFailed = true;
      debugPrint('Unable to load procedural adult: $error');
    }
    notifyListeners();
  }

  ({ZaeTexture texture, ZaeFrame frame, double scale})? pose(PetPose pose) {
    final idle = _clips['idle'];
    if (idle == null) return null;
    final sheet = PetSprites.sheet(pose.sheet);
    final index = sheet.frames.indexOf(pose.frame);
    final main = pose.sheet == PetSprites.main(EvolutionStage.matureOstrich);
    var clip = 'idle';
    var progress = 0.0;
    if (pose.move != null && pose.travel < .99) {
      clip = pose.move == PetMove.jump ? 'jump' : 'tuck';
      progress = pose.travel;
    } else if (!main) {
      for (final action in PetInteraction.values) {
        if (pose.sheet ==
            PetSprites.interaction(EvolutionStage.matureOstrich, action)) {
          clip = switch (action) {
            PetInteraction.sniff => 'sniff',
            PetInteraction.wingTouch => 'wing-touch',
            PetInteraction.footTouch => 'foot-touch',
          };
          progress = index / (sheet.frames.length - 1);
          break;
        }
      }
    } else if (index >= 8 && index <= 11) {
      clip = 'shake';
      progress = (index - 8) / 3;
    }
    final selected = _clips[clip] ?? idle;
    final frames = selected.asset.frames;
    final frame = frames[(progress * (frames.length - 1)).round()];
    final standing = idle.asset.frames.first;
    final referenceHeight = standing.pivot.dy - standing.offset.dy;
    if (referenceHeight <= 0) return null;
    final legacyHeight =
        PetSprites.sheet(PetSprites.main(EvolutionStage.matureOstrich))
            .referenceHeight;
    final scale = legacyHeight *
        PetSprites.scaleFor(PetSprites.main(EvolutionStage.matureOstrich),
            EvolutionStage.matureOstrich, pose.height) /
        referenceHeight;
    return (texture: selected, frame: frame, scale: scale);
  }

  ZaeTexture? snowFor(ZaeTexture prop) => _snow[prop.asset.id];

  ZaeTexture? crownSnow(ZaeFrame frame) =>
      identical(frame, _clips['idle']?.asset.frames.first)
          ? _snowOnAdult
          : null;

  void memoryPressure() => _cache.clearUnused();

  @override
  void dispose() {
    _disposed = true;
    for (final texture in [...forest, ..._clips.values, ..._snow.values]) {
      texture.dispose();
    }
    _snowOnAdult?.dispose();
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
