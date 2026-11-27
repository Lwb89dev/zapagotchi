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

class ZaeClip {
  ZaeClip(this.frames, this.loop)
      : durationMs = frames.fold(0, (ms, frame) => ms + frame.durationMs);

  final List<ZaeFrame> frames;
  final bool loop;
  final int durationMs;

  int indexAt(int elapsedMs) {
    var remaining =
        loop ? elapsedMs % durationMs : elapsedMs.clamp(0, durationMs - 1);
    for (var index = 0; index < frames.length; index++) {
      remaining -= frames[index].durationMs;
      if (remaining < 0) return index;
    }
    return frames.length - 1;
  }
}

class ZaeAsset {
  const ZaeAsset(this.id, this.path, this.size, this.frames, this.overlayRect,
      this.anchor, this.clips, this.crownSnow);

  final String id;
  final String path;
  final Size size;
  final List<ZaeFrame> frames;
  final Rect? overlayRect;
  final Offset? anchor;
  final Map<String, ZaeClip> clips;
  final List<ZaeFrame> crownSnow;
}

class ZaeManifest {
  const ZaeManifest._(this.assets);

  static const location = 'assets/zae/manifest.json';
  static const prefix = 'assets/zae/';

  final Map<String, ZaeAsset> assets;

  static Future<ZaeManifest> load() async {
    final data = await rootBundle.load(location);
    return parse(utf8.decode(
        data.buffer.asUint8List(data.offsetInBytes, data.lengthInBytes)));
  }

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
      final clips = <String, ZaeClip>{};
      var crownSnow = const <ZaeFrame>[];
      if (metadata is Map && metadata['clips'] != null) {
        final ranges = metadata['clips'];
        if (ranges is! Map || ranges.isEmpty) {
          throw FormatException('Invalid clip catalog for $id');
        }
        var end = 0;
        for (final MapEntry(:key, :value) in ranges.entries) {
          if (key is! String ||
              value is! Map ||
              value['start'] != end ||
              value['count'] is! int ||
              value['loop'] is! bool) {
            throw FormatException('Invalid clip range for $id');
          }
          final count = value['count'] as int;
          if (count < 2 || end + count > frames.length) {
            throw FormatException('Incomplete clip $key for $id');
          }
          clips[key] = ZaeClip(
              List.unmodifiable(frames.getRange(end, end + count)),
              value['loop'] as bool);
          end += count;
        }
        if (metadata['snowStart'] != end ||
            frames.length - end != clips['idle']?.frames.length) {
          throw FormatException('Missing crown snow frames for $id');
        }
        crownSnow = List.unmodifiable(frames.skip(end));
      }
      assets[id] = ZaeAsset(
          id,
          '$prefix$id.webp',
          size,
          List.unmodifiable(frames),
          overlay,
          anchor,
          Map.unmodifiable(clips),
          crownSnow);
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
