import 'dart:ui' as ui;

import 'package:flutter/services.dart';

typedef TextureDecoder = Future<ui.Image> Function(String path);

/// Entries with live leases remain resident. The budget limits the textures
/// that can be retained once their last scene owner releases them.
class TextureCache {
  TextureCache({required this.budgetBytes, TextureDecoder? decode})
      : _decode = decode ?? _decodeAsset;

  final int budgetBytes;
  final TextureDecoder _decode;
  final _entries = <String, _TextureEntry>{};
  bool _disposed = false;
  int _clock = 0;

  int get residentBytes =>
      _entries.values.fold(0, (total, entry) => total + entry.bytes);

  Future<TextureLease> acquire(String path) async {
    if (_disposed) throw StateError('Texture cache is disposed');
    final entry = _entries.putIfAbsent(path, () => _TextureEntry());
    entry.references++;
    entry.touched = ++_clock;
    try {
      final image = await (entry.pending ??= _load(path, entry));
      if (_disposed) throw StateError('Texture cache is disposed');
      return TextureLease._(image, () => _release(entry));
    } catch (_) {
      _release(entry);
      rethrow;
    }
  }

  Future<ui.Image> _load(String path, _TextureEntry entry) async {
    try {
      final image = await _decode(path);
      if (_disposed) {
        image.dispose();
        throw StateError('Texture cache is disposed');
      }
      entry.image = image;
      _trim(budgetBytes);
      return image;
    } catch (_) {
      _entries.remove(path);
      rethrow;
    }
  }

  void _release(_TextureEntry entry) {
    entry.references--;
    entry.touched = ++_clock;
    if (_disposed) {
      if (entry.references == 0) entry.image?.dispose();
      return;
    }
    _trim(budgetBytes);
  }

  void _trim(int budget) {
    var used = residentBytes;
    if (used <= budget) return;
    final unused = _entries.entries
        .where((item) => item.value.references == 0 && item.value.image != null)
        .toList()
      ..sort((a, b) => a.value.touched.compareTo(b.value.touched));
    for (final item in unused) {
      used -= item.value.bytes;
      _entries.remove(item.key);
      item.value.image!.dispose();
      if (used <= budget) break;
    }
  }

  void clearUnused() => _trim(0);

  void dispose() {
    if (_disposed) return;
    _disposed = true;
    for (final entry in _entries.values) {
      if (entry.references == 0) entry.image?.dispose();
    }
    _entries.clear();
  }

  static Future<ui.Image> _decodeAsset(String path) async {
    final bytes = await rootBundle.load(path);
    final codec = await ui.instantiateImageCodec(
        bytes.buffer.asUint8List(bytes.offsetInBytes, bytes.lengthInBytes));
    try {
      return (await codec.getNextFrame()).image;
    } finally {
      codec.dispose();
    }
  }
}

class _TextureEntry {
  Future<ui.Image>? pending;
  ui.Image? image;
  int references = 0;
  int touched = 0;

  int get bytes => image == null ? 0 : image!.width * image!.height * 4;
}

class TextureLease {
  TextureLease._(this.image, this._release);

  final ui.Image image;
  void Function()? _release;

  void dispose() {
    _release?.call();
    _release = null;
  }
}
