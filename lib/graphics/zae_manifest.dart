import 'dart:convert';

import 'package:flutter/services.dart';

class ZaeFrame {
  const ZaeFrame(this.source, this.offset, this.pivot, this.durationMs);

  final Rect source;
  final Offset offset;
  final Offset pivot;
  final int durationMs;

  Rect place(double scale) =>
      ((offset - pivot) * scale) & (source.size * scale);
}

class ZaeAsset {
  const ZaeAsset(this.id, this.path, this.size, this.frames, this.overlayRect,
      this.anchor);

  final String id;
  final String path;
  final Size size;
  final List<ZaeFrame> frames;
  final Rect? overlayRect;
  final Offset? anchor;
}

class ZaeManifest {
  const ZaeManifest._(this.assets);

  static const location = 'assets/zae/manifest.json';
  static const prefix = 'assets/zae/';

  final Map<String, ZaeAsset> assets;

  static Future<ZaeManifest> load() async =>
      parse(await rootBundle.loadString(location));

  static ZaeManifest parse(String json) {
    final value = jsonDecode(json);
    if (value is! Map<String, dynamic> ||
        value['schemaVersion'] != 1 ||
        value['assets'] is! List) {
      throw const FormatException('Unrecognized ZAE manifest');
    }
    final assets = <String, ZaeAsset>{};
    for (final entry in value['assets'] as List) {
      final id = entry['id'];
      if (id is! String ||
          !RegExp(r'^[a-z0-9][a-z0-9.-]*$').hasMatch(id) ||
          entry['path'] != '$id.webp' ||
          assets.containsKey(id)) {
        throw const FormatException('Invalid ZAE asset or path');
      }
      final size = Size(_number(entry['width']), _number(entry['height']));
      if (size.isEmpty || size.width > 4096 || size.height > 4096) {
        throw FormatException('Invalid resource dimensions for $id');
      }
      final frames = <ZaeFrame>[];
      for (final frame in entry['frames'] as List? ?? const []) {
        final rect = frame['rect'];
        final source = Rect.fromLTWH(_number(rect['x']), _number(rect['y']),
            _number(rect['width']), _number(rect['height']));
        final bounds = Offset.zero & size;
        final offset = _point(frame['offset']);
        final pivot = _point(frame['pivot']);
        final original = Size(
            _number(frame['originalWidth']), _number(frame['originalHeight']));
        final duration = frame['durationMs'];
        if (source.isEmpty ||
            !bounds.contains(source.topLeft) ||
            source.right > bounds.right ||
            source.bottom > bounds.bottom ||
            original.isEmpty ||
            offset.dx < 0 ||
            offset.dy < 0 ||
            offset.dx + source.width > original.width ||
            offset.dy + source.height > original.height ||
            pivot.dx < 0 ||
            pivot.dx > original.width ||
            pivot.dy < 0 ||
            pivot.dy > original.height ||
            duration is! int ||
            duration <= 0) {
          throw FormatException('Invalid atlas frame for $id');
        }
        frames.add(ZaeFrame(source, offset, pivot, duration));
      }
      Offset? anchor;
      Rect? overlay;
      final metadata = entry['metadata'];
      if (metadata is Map && metadata['overlayRect'] != null) {
        final rect = metadata['overlayRect'];
        overlay = Rect.fromLTWH(_number(rect[0]), _number(rect[1]),
            _number(rect[2]), _number(rect[3]));
        anchor = _point(metadata['anchor']);
        if (overlay.isEmpty ||
            overlay.left < 0 ||
            overlay.top < 0 ||
            overlay.right > 1.000001 ||
            overlay.bottom > 1.000001 ||
            anchor.dx < 0 ||
            anchor.dy < 0 ||
            anchor.dx > 1 ||
            anchor.dy > 1) {
          throw FormatException('Invalid overlay coordinates for $id');
        }
      }
      assets[id] = ZaeAsset(id, '$prefix$id.webp', size,
          List.unmodifiable(frames), overlay, anchor);
    }
    if (assets.isEmpty) throw const FormatException('Empty ZAE manifest');
    return ZaeManifest._(Map.unmodifiable(assets));
  }

  static double _number(dynamic value) {
    if (value is! num || !value.isFinite) {
      throw const FormatException('Expected a finite ZAE coordinate');
    }
    return value.toDouble();
  }

  static Offset _point(dynamic value) {
    if (value is! List || value.length != 2) {
      throw const FormatException('Expected ZAE coordinate pair');
    }
    return Offset(_number(value[0]), _number(value[1]));
  }
}
