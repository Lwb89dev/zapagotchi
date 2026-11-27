import 'dart:ui';

import 'scene_model.dart';

part 'sprite_atlas.g.dart';

/// One pose measured from a sheet: where it lies in the bitmap and where the
/// creature touches the ground, both in sheet pixels.
///
/// The generated sheets only approximately follow their nominal grids, so a
/// uniform crop cuts wings and shows slivers of the neighbouring pose. The
/// atlas in `sprite_atlas.g.dart` is measured by
/// `tool/generate_sprite_atlas.py`; regenerate it whenever a sheet changes.
class SpriteFrame {
  const SpriteFrame(
      this.left, this.top, this.width, this.height, this.footX, this.footY);

  final int left;
  final int top;
  final int width;
  final int height;
  final int footX;
  final int footY;

  Rect get source => Rect.fromLTWH(
      left.toDouble(), top.toDouble(), width.toDouble(), height.toDouble());

  /// Destination of this pose with its feet on [foot], [scale] screen pixels
  /// per sheet pixel.
  Rect placeAt(Offset foot, double scale) => Rect.fromLTWH(
        foot.dx - (footX - left) * scale,
        foot.dy - (footY - top) * scale,
        width * scale,
        height * scale,
      );
}

class SpriteSheet {
  const SpriteSheet({
    required this.width,
    required this.height,
    required this.referenceHeight,
    required this.frames,
  });

  final int width;
  final int height;

  /// Height of the standing pose (frame 0), from its top to its feet.
  final int referenceHeight;
  final List<SpriteFrame> frames;

  SpriteFrame frame(int index) =>
      frames[index.clamp(0, frames.length - 1).toInt()];

  /// The pose shown at [progress] (0–1) of a sequence playing every frame.
  SpriteFrame at(double progress) => frame((progress * frames.length).floor());
}

/// The three object interactions, played in order after reaching a prop.
enum PetInteraction { sniff, wingTouch, footTouch }

enum PetClip {
  idle('idle'),
  walk('walk'),
  run('run'),
  sleep('sleep'),
  peck('peck'),
  sniff('sniff'),
  wingTouch('wing-touch'),
  footTouch('foot-touch'),
  jump('jump'),
  tuck('tuck'),
  teleport('teleport'),
  ninja('ninja'),
  shake('shake'),
  cheer('cheer');

  const PetClip(this.assetKey);
  final String assetKey;
}

abstract final class PetSprites {
  /// Main sheets are 4×4: walk, beak/wing, weather reaction, actions.
  static const mainRows = 4;

  static String main(EvolutionStage stage) =>
      'assets/32bit/sprites/sheets/zapagotchi-${stage.assetKey}.png';

  static String interaction(EvolutionStage stage, PetInteraction action) {
    final name = switch (action) {
      PetInteraction.sniff => 'sniff',
      PetInteraction.wingTouch => 'wing-touch',
      PetInteraction.footTouch => 'foot-touch',
    };
    return 'assets/32bit/sprites/interactions30/'
        'zapagotchi-${stage.assetKey}-$name.png';
  }

  static Iterable<String> allFor(EvolutionStage stage) => [
        main(stage),
        for (final action in PetInteraction.values) interaction(stage, action),
      ];

  static SpriteSheet sheet(String asset) {
    final sheet = _spriteAtlas[asset];
    if (sheet == null) {
      throw ArgumentError.value(asset, 'asset', 'not in the sprite atlas');
    }
    return sheet;
  }

  /// Screen pixels per sheet pixel for [asset], so that the standing pose of
  /// every sheet of [stage] has the same height. The main sheet keeps the
  /// historical size: one nominal cell spans [petHeight] × stage scale.
  static double scaleFor(String asset, EvolutionStage stage, double petHeight) {
    final mainSheet = sheet(main(stage));
    final mainScale =
        petHeight * stage.spriteScale / (mainSheet.height / mainRows);
    if (asset == main(stage)) return mainScale;
    return mainScale * mainSheet.referenceHeight / sheet(asset).referenceHeight;
  }
}
