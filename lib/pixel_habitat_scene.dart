import 'dart:math' as math;
import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import 'graphics/zae_lighting.dart';
import 'graphics/zae_scene_art.dart';
import 'pet_animation.dart';
import 'scene_controller.dart';
import 'scene_layout.dart';
import 'scene_model.dart';
import 'scene_rendering.dart';

/// The habitat: background, props, pet, effects and weather.
///
/// Everything shares one geometry ([SceneLayout]) and is drawn by two
/// painters. The backdrop sits behind its own repaint boundary and only
/// repaints when a bitmap or the size changes; the actor layer repaints from
/// the controller's ticker, so animation never rebuilds or lays out widgets.
class PixelHabitatScene extends StatefulWidget {
  const PixelHabitatScene({
    super.key,
    required this.controller,
    required this.habitat,
    required this.dayPhase,
    required this.weather,
    required this.stage,
    required this.onPetTap,
    required this.onPetLongPress,
    required this.onObjectTap,
    required this.onDepthChange,
    required this.onEmptyTap,
    this.useProceduralArt = const bool.fromEnvironment('ZAE_EXPERIMENTAL'),
    this.useCharacterRig =
        const bool.fromEnvironment('ZAE_PIXEL_RIG', defaultValue: true),
    this.onArtReady,
  });

  final SceneController controller;
  final HabitatKind habitat;
  final DayPhase dayPhase;
  final WeatherKind weather;
  final EvolutionStage stage;
  final VoidCallback onPetTap;
  final VoidCallback onPetLongPress;
  final ValueChanged<HabitatObjectDefinition> onObjectTap;
  final ValueChanged<int> onDepthChange;
  final VoidCallback onEmptyTap;
  final bool useProceduralArt;
  final bool useCharacterRig;

  /// Reports the frame in which all art for this scene configuration is ready.
  final VoidCallback? onArtReady;

  @override
  State<PixelHabitatScene> createState() => _PixelHabitatSceneState();
}

class _PixelHabitatSceneState extends State<PixelHabitatScene>
    with WidgetsBindingObserver {
  final _images = SceneImages();
  final _weather = SceneWeather();
  late final _art = ZaeSceneArt()..addListener(_loadLegacy);
  bool _artReady = false;

  bool get _proceduralForest =>
      widget.useProceduralArt && widget.habitat == HabitatKind.forest;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _images.addListener(_reportReady);
    _sync();
  }

  @override
  void didUpdateWidget(covariant PixelHabitatScene oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.habitat != widget.habitat ||
        oldWidget.dayPhase != widget.dayPhase ||
        oldWidget.stage != widget.stage ||
        oldWidget.useProceduralArt != widget.useProceduralArt ||
        oldWidget.useCharacterRig != widget.useCharacterRig) {
      _artReady = false;
    }
    _sync();
  }

  void _sync() {
    widget.controller.configure(
        habitat: widget.habitat,
        weather: widget.weather,
        stage: widget.stage,
        dayPhase: widget.dayPhase);
    _art.load(
        forestEnabled: _proceduralForest,
        stage: widget.useCharacterRig ? widget.stage : null);
    _loadLegacy();
  }

  bool get _legacyHabitat => !_proceduralForest || _art.forestFailed;
  bool get _legacyCharacter => !widget.useCharacterRig || _art.characterFailed;
  bool get _useDepth => widget.useCharacterRig || _proceduralForest;

  void _loadLegacy() {
    _images.load(
        habitat: widget.habitat,
        dayPhase: widget.dayPhase,
        stage: widget.stage,
        legacyHabitat: _legacyHabitat,
        legacyCharacter: _legacyCharacter);
    _reportReady();
  }

  void _reportReady() {
    final callback = widget.onArtReady;
    if (callback == null || _artReady) return;
    if ((_legacyHabitat
            ? _images.background.path ==
                    widget.habitat.backgroundAsset(widget.dayPhase) &&
                _images.props.path == widget.habitat.propsAsset
            : _art.forest.isNotEmpty) &&
        (_legacyCharacter
            ? PetSprites.allFor(widget.stage)
                .every((asset) => _images.sprite(asset) != null)
            : _art.characterReady) &&
        _images.teleport.image != null &&
        _images.ninja.image != null) {
      _artReady = true;
      final habitat = widget.habitat;
      final phase = widget.dayPhase;
      final stage = widget.stage;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted &&
            _artReady &&
            habitat == widget.habitat &&
            phase == widget.dayPhase &&
            stage == widget.stage) {
          callback();
        }
      });
    }
  }

  @override
  void didHaveMemoryPressure() => _art.memoryPressure();

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _art.dispose();
    _images.removeListener(_reportReady);
    _images.dispose();
    super.dispose();
  }

  /// Taps resolve in drawing order, front first: pet, props, lanes.
  void _handle(Offset point, SceneLayout layout, {required bool long}) {
    final pose = widget.controller.pose(layout);
    final procedural = _art.pose(pose);
    final bounds = procedural == null
        ? pose.bounds
        : pose.boundsOf(procedural.frame.place(procedural.scale));
    final object = layout.objectAt(point);
    final inFront =
        _useDepth && object != null && layout.anchorOf(object).dy > pose.ground;
    final reach = 12.0 + pose.height * .05;
    if (!inFront &&
        pose.opacity > .2 &&
        bounds.inflate(reach).contains(point)) {
      long ? widget.onPetLongPress() : widget.onPetTap();
      return;
    }
    if (object != null) {
      widget.onObjectTap(object);
      return;
    }
    final depth = layout.levelAt(point);
    if (depth != null) {
      widget.onDepthChange(depth);
      return;
    }
    if (!long) widget.onEmptyTap();
  }

  @override
  Widget build(BuildContext context) => LayoutBuilder(
        builder: (context, constraints) {
          final layout = SceneLayout(constraints.biggest, widget.habitat);
          widget.controller.layout = layout;
          final light =
              _useDepth ? ZaeLighting(widget.dayPhase, widget.weather) : null;
          return GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTapUp: (details) =>
                _handle(details.localPosition, layout, long: false),
            onLongPressStart: (details) =>
                _handle(details.localPosition, layout, long: true),
            child: Stack(fit: StackFit.expand, children: [
              RepaintBoundary(
                  child: CustomPaint(
                      painter: _BackdropPainter(_images, _art, layout, light))),
              RepaintBoundary(
                  child: CustomPaint(
                      painter: _ActorPainter(widget.controller, _images, _art,
                          _weather, layout, light))),
            ]),
          );
        },
      );
}

final _pixelPaint = Paint()..filterQuality = FilterQuality.none;

Rect _bitmapRect(ui.Image image) =>
    Rect.fromLTWH(0, 0, image.width.toDouble(), image.height.toDouble());

class _BackdropPainter extends CustomPainter {
  _BackdropPainter(this.images, this.art, this.layout, this.light)
      : super(repaint: Listenable.merge([images, art]));

  /// Matches the launch screen, so the first frames never flash beige.
  static final _loading = Paint()..color = const Color(0xFF3D2A5E);

  final SceneImages images;
  final ZaeSceneArt art;
  final SceneLayout layout;
  final ZaeLighting? light;

  @override
  void paint(Canvas canvas, Size size) {
    final lighting = light;
    if (lighting != null && art.forest.isNotEmpty) {
      for (var index = 0; index < 2; index++) {
        final image = art.forest[index].image;
        final source = _bitmapRect(image);
        canvas.drawImageRect(image, source,
            SceneLayout.coverRect(source.size, size), lighting.ambient);
      }
      return;
    }
    final background = images.background.image;
    if (background == null) {
      canvas.drawRect(Offset.zero & size, _loading);
    } else {
      final source = _bitmapRect(background);
      canvas.drawImageRect(background, source,
          SceneLayout.coverRect(source.size, size), _pixelPaint);
    }
    final props = images.props.image;
    if (props != null && lighting == null) {
      canvas.drawImageRect(
          props, _bitmapRect(props), layout.propRect, _pixelPaint);
    }
  }

  @override
  bool shouldRepaint(_BackdropPainter oldDelegate) =>
      oldDelegate.layout.size != layout.size ||
      oldDelegate.layout.habitat != layout.habitat ||
      oldDelegate.light != light;
}

class _ActorPainter extends CustomPainter {
  _ActorPainter(this.controller, this.images, this.art, this.weather,
      this.layout, this.light)
      : super(repaint: Listenable.merge([controller, images, art]));

  static final _shadow = Paint()..color = const Color(0x7020182D);
  static final _sprite = Paint()..filterQuality = FilterQuality.none;
  static final _snow = Paint()..filterQuality = FilterQuality.none;

  final SceneController controller;
  final SceneImages images;
  final ZaeSceneArt art;
  final SceneWeather weather;
  final SceneLayout layout;
  final ZaeLighting? light;

  @override
  void paint(Canvas canvas, Size size) {
    final pose = controller.pose(layout);
    final procedural = art.pose(pose);
    final lighting = art.forest.isEmpty ? null : light;
    _paintProps(canvas, pose.ground, foreground: false, forestLight: lighting);
    _paintShadow(canvas, pose);
    _paintPet(canvas, pose, procedural);
    _paintProps(canvas, pose.ground, foreground: true, forestLight: lighting);
    _paintEffects(canvas, pose);
    weather.paint(
      canvas,
      size,
      weather: controller.weather,
      seconds: controller.seconds,
      petFoot: pose.foot,
      petGround: pose.ground,
      petBounds: procedural == null
          ? pose.bounds
          : pose.boundsOf(procedural.frame.place(procedural.scale)),
      petMoving: controller.isMoving,
      snowOnProps: controller.snowOnProps,
      snowOnPet: controller.snowOnPet,
      anchors: layout.anchors,
      legacySnowOnProps: lighting == null,
      legacySnowOnPet: procedural == null,
    );
  }

  void _paintProps(Canvas canvas, double ground,
      {required bool foreground, required ZaeLighting? forestLight}) {
    if (forestLight != null) {
      for (var index = 2; index < art.forest.length; index++) {
        final texture = art.forest[index];
        if ((_propY(texture) > ground) == foreground) {
          _paintProp(canvas, texture, forestLight);
        }
      }
      return;
    }
    final image = images.props.image;
    if (light == null ||
        image == null ||
        images.props.path != layout.habitat.propsAsset) {
      return;
    }
    final objects = layout.depthOrderedObjects;
    for (var index = 0; index < objects.length; index++) {
      final object = objects[index];
      if ((layout.anchorOf(object).dy > ground) != foreground) continue;
      final target = layout.propBoundsOf(object);
      if (!target.overlaps(Offset.zero & layout.size)) continue;
      final bounds = object.bounds;
      final source = Rect.fromLTRB(
          bounds.left * image.width,
          bounds.top * image.height,
          bounds.right * image.width,
          bounds.bottom * image.height);
      canvas.save();
      // An edited overlay can have overlapping crop boxes. Assign those
      // pixels to the nearest object so translucent edges are drawn once.
      for (final nearer in objects.skip(index + 1)) {
        canvas.clipRect(layout.propBoundsOf(nearer),
            clipOp: ui.ClipOp.difference, doAntiAlias: false);
      }
      canvas.drawImageRect(image, source, target, _pixelPaint);
      canvas.restore();
    }
  }

  double _propY(ZaeTexture texture) =>
      layout.propRect.top + layout.propRect.height * texture.asset.anchor!.dy;

  void _paintProp(Canvas canvas, ZaeTexture texture, ZaeLighting light) {
    final rect = texture.asset.overlayRect!;
    final projection = layout.propRect;
    final target = Rect.fromLTWH(
        projection.left + rect.left * projection.width,
        projection.top + rect.top * projection.height,
        rect.width * projection.width,
        rect.height * projection.height);
    if (!target.overlaps(Offset.zero & layout.size)) return;
    canvas.drawImageRect(
        texture.image, _bitmapRect(texture.image), target, light.ambient);
    final snow = art.snowFor(texture);
    if (snow != null && controller.snowOnProps > 0) {
      _snow.color = Color.fromRGBO(255, 255, 255, controller.snowOnProps);
      _snow.colorFilter = light.ambient.colorFilter;
      canvas.drawImageRect(snow.image, _bitmapRect(snow.image), target, _snow);
    }
    if (texture.asset.id == 'prop.forest.forest-crystal') {
      light.paintCrystalEmission(
          canvas, Offset(target.center.dx, _propY(texture)), projection.height);
    }
  }

  /// A contact shadow sized from the stage's footprint, sitting on the lane
  /// even while the pet is in the air.
  void _paintShadow(Canvas canvas, PetPose pose) {
    final footprint = pose.height * controller.stage.spriteScale;
    final width = footprint * .58;
    final height = math.max(7.0, footprint * .045);
    final lighting = light;
    final airborne = (pose.ground - pose.foot.dy).clamp(0.0, 100.0);
    final offset = lighting == null ? 0.0 : airborne * lighting.shadowDirection;
    final shadowWidth =
        lighting == null ? width : width * (1 + airborne * .004);
    final opacity =
        ((lighting == null ? 112 : 122 - airborne * .66) * pose.opacity)
            .round();
    _shadow.color = Color.fromARGB(opacity, 32, 24, 45);
    canvas.drawOval(
        Rect.fromLTWH(pose.foot.dx + offset - shadowWidth / 2,
            pose.ground - height * .72, shadowWidth, height),
        _shadow);
  }

  void _paintPet(Canvas canvas, PetPose pose, ZaePetFrame? procedural) {
    if (procedural != null) {
      _orient(canvas, pose);
      final lighting = light;
      _sprite.color = Color.fromRGBO(0, 0, 0, pose.opacity);
      _sprite.colorFilter = lighting?.ambient.colorFilter;
      final target = procedural.frame.place(procedural.scale);
      canvas.drawImageRect(
          procedural.texture.image, procedural.frame.source, target, _sprite);
      final cap = procedural.crown;
      if (cap != null && !controller.isMoving && controller.snowOnPet > 0) {
        _snow.color = Color.fromRGBO(255, 255, 255, controller.snowOnPet);
        _snow.colorFilter = lighting?.ambient.colorFilter;
        canvas.drawImageRect(procedural.texture.image, cap.source,
            cap.place(procedural.scale), _snow);
      }
      _sprite.colorFilter = null;
      canvas.restore();
      return;
    }
    var frame = pose.frame;
    var scale = pose.scale;
    var image = images.sprite(pose.sheet);
    if (image == null) {
      // While a sheet decodes (first launch, evolution), keep standing with
      // whichever main sheet is ready, scaled to the current stage.
      final (asset, standing) = images.mainSheet(controller.stage);
      if (asset == null || standing == null) return;
      image = standing;
      frame = PetSprites.sheet(asset).frame(0);
      scale = PetSprites.scaleFor(asset, controller.stage, pose.height);
    }
    _sprite.color = Color.fromRGBO(0, 0, 0, pose.opacity);
    _orient(canvas, pose);
    canvas.drawImageRect(
        image, frame.source, frame.placeAt(Offset.zero, scale), _sprite);
    canvas.restore();
  }

  void _orient(Canvas canvas, PetPose pose) {
    canvas.save();
    canvas.translate(pose.foot.dx, pose.foot.dy);
    if (pose.rotation != 0) {
      canvas.translate(0, pose.turnCenter);
      canvas.rotate(pose.rotation);
      canvas.translate(0, -pose.turnCenter);
    }
    if (pose.facingLeft) canvas.scale(-1, 1);
  }

  void _paintEffects(Canvas canvas, PetPose pose) {
    final height = pose.height;
    final travel = pose.travel;
    if (pose.move == PetMove.teleport && travel < .90) {
      _paintEffect(
          canvas,
          images.teleport.image,
          Rect.fromLTWH(pose.foot.dx - height * .50,
              pose.foot.dy - height * .72, height, height * 1.35),
          math.sin(travel * math.pi).clamp(0.0, 1.0));
    }
    if (pose.move == PetMove.ninja && travel < .96) {
      _paintEffect(
          canvas,
          images.ninja.image,
          Rect.fromLTWH(pose.foot.dx - height * .52, pose.ground - height * .18,
              height * 1.05, height * .50),
          (1 - travel).clamp(0.0, 1.0));
    }
  }

  void _paintEffect(Canvas canvas, ui.Image? image, Rect box, double opacity) {
    if (image == null || opacity <= 0) return;
    final source = _bitmapRect(image);
    final fitted = applyBoxFit(BoxFit.contain, source.size, box.size);
    _sprite.color = Color.fromRGBO(0, 0, 0, opacity);
    canvas.drawImageRect(image, source,
        Alignment.center.inscribe(fitted.destination, box), _sprite);
  }

  @override
  bool shouldRepaint(_ActorPainter oldDelegate) =>
      oldDelegate.layout.size != layout.size ||
      oldDelegate.layout.habitat != layout.habitat ||
      oldDelegate.controller != controller ||
      oldDelegate.light != light;
}

/// Decoded bitmaps of the current scene, one slot per role.
///
/// A slot keeps showing its previous bitmap until the replacement is
/// decoded, so switching habitat or time of day never flashes, and the pet
/// never borrows a sheet whose atlas does not match. Every sheet of the
/// current stage and both effects are decoded up front: the first
/// interaction or teleport never waits for a decoder.
class SceneImages extends ChangeNotifier {
  static const teleportAsset = 'assets/32bit/fx/teleport-burst.png';
  static const ninjaAsset = 'assets/32bit/fx/ninja-dust.png';

  late final background = _ImageSlot(_changed);
  late final props = _ImageSlot(_changed);
  late final teleport = _ImageSlot(_changed);
  late final ninja = _ImageSlot(_changed);
  late final _sprites = List.generate(
      PetInteraction.values.length + 1, (_) => _ImageSlot(_changed));
  var _disposed = false;

  void load({
    required HabitatKind habitat,
    required DayPhase dayPhase,
    required EvolutionStage stage,
    bool legacyHabitat = true,
    bool legacyCharacter = true,
  }) {
    if (legacyHabitat) {
      background.load(habitat.backgroundAsset(dayPhase));
      props.load(habitat.propsAsset);
    } else {
      background.dispose();
      props.dispose();
    }
    if (legacyCharacter) {
      var index = 0;
      for (final sheet in PetSprites.allFor(stage)) {
        _sprites[index++].load(sheet);
      }
    } else {
      for (final sprite in _sprites) {
        sprite.dispose();
      }
    }
    teleport.load(teleportAsset);
    ninja.load(ninjaAsset);
  }

  ui.Image? sprite(String asset) {
    for (final slot in _sprites) {
      if (slot.path == asset) return slot.image;
    }
    return null;
  }

  /// The main sheet of [stage] if decoded, else the previous stage's one,
  /// which the first slot keeps showing until its replacement is ready.
  (String?, ui.Image?) mainSheet(EvolutionStage stage) {
    final current = PetSprites.main(stage);
    final image = sprite(current);
    if (image != null) return (current, image);
    return (_sprites.first.path, _sprites.first.image);
  }

  void _changed() {
    if (!_disposed) notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    for (final slot in [background, props, teleport, ninja, ..._sprites]) {
      slot.dispose();
    }
    super.dispose();
  }
}

class _ImageSlot {
  _ImageSlot(this._onChanged);

  final VoidCallback _onChanged;
  ImageInfo? _info;
  String? _pending;
  ImageStream? _stream;
  ImageStreamListener? _listener;

  /// Asset of [image]; it lags behind the last request while decoding.
  String? path;
  ui.Image? get image => _info?.image;

  void load(String asset) {
    if (asset == path && _pending == null) return;
    if (asset == _pending) return;
    _cancel();
    if (asset == path) return;
    _pending = asset;
    final stream = AssetImage(asset).resolve(ImageConfiguration.empty);
    final listener = ImageStreamListener(
      (info, _) => _loaded(asset, info),
      onError: (error, stack) {
        _cancel();
        FlutterError.reportError(FlutterErrorDetails(
            exception: error,
            stack: stack,
            library: 'zapagotchi scene',
            context: ErrorDescription('while decoding $asset')));
      },
    );
    _stream = stream;
    _listener = listener;
    // May call back synchronously when the bitmap is already cached.
    stream.addListener(listener);
  }

  void _loaded(String asset, ImageInfo info) {
    if (asset != _pending) {
      info.dispose();
      return;
    }
    _cancel();
    _info?.dispose();
    _info = info;
    path = asset;
    _onChanged();
  }

  void _cancel() {
    final listener = _listener;
    if (listener != null) _stream?.removeListener(listener);
    _stream = null;
    _listener = null;
    _pending = null;
  }

  void dispose() {
    _cancel();
    _info?.dispose();
    _info = null;
    path = null;
  }
}
