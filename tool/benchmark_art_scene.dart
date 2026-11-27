// A desktop profile target for the same scene and state used by the app.
// flutter build linux --profile -t tool/benchmark_art_scene.dart
import 'dart:async';
import 'dart:convert';
import 'dart:developer' show Service, Timeline;
import 'dart:io';
import 'dart:math';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/scheduler.dart';
import 'package:zapagotchi/pixel_habitat_scene.dart';
import 'package:zapagotchi/scene_controller.dart';
import 'package:zapagotchi/scene_model.dart';

void main(List<String> args) {
  final clock = Stopwatch()..start();
  WidgetsFlutterBinding.ensureInitialized();
  final capture =
      args.where((value) => value.startsWith('--capture=')).firstOrNull;
  runApp(MaterialApp(
    debugShowCheckedModeBanner: false,
    home: _ProfileScene(
      launch: clock,
      procedural: args.contains('--procedural'),
      portrait: args.contains('--portrait'),
      capture: capture?.substring('--capture='.length),
    ),
  ));
}

class _ProfileScene extends StatefulWidget {
  const _ProfileScene(
      {required this.launch,
      required this.procedural,
      required this.portrait,
      required this.capture});

  final Stopwatch launch;
  final bool procedural;
  final bool portrait;
  final String? capture;

  @override
  State<_ProfileScene> createState() => _ProfileSceneState();
}

class _ProfileSceneState extends State<_ProfileScene>
    with SingleTickerProviderStateMixin {
  final _surface = GlobalKey();
  late final _controller = SceneController(
      vsync: this, random: Random(21000000), canWander: () => false);
  final _frames = <ui.FrameTiming>[];
  var _habitat = HabitatKind.forest;
  var _weather = WeatherKind.clear;
  var _phase = DayPhase.noon;
  Completer<void> _art = Completer<void>();

  @override
  void initState() {
    super.initState();
    SchedulerBinding.instance.addTimingsCallback(_record);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      _write(
          'first-ui-frame', {'elapsedMs': widget.launch.elapsedMilliseconds});
      unawaited(_run().catchError((Object error, StackTrace stack) {
        stderr.writeln(error);
        stderr.writeln(stack);
        exit(1);
      }));
    });
  }

  void _record(List<ui.FrameTiming> frames) => _frames.addAll(frames);

  void _write(String scenario, Map<String, Object?> values) {
    stdout.writeln(jsonEncode({
      'scenario': scenario,
      'backend': widget.procedural ? 'procedural' : 'legacy',
      'portrait': widget.portrait,
      ...values,
    }));
  }

  Future<void> _run() async {
    await _art.future.timeout(const Duration(seconds: 10));
    _write('initial-art', {
      'elapsedMs': widget.launch.elapsedMilliseconds,
      'rssBytes': ProcessInfo.currentRss
    });
    final gc = await _startGcTrace();
    await _capture('forest-noon');
    await _scenario('idle', const Duration(seconds: 2));

    Timer? motion;
    await _scenario('movement', const Duration(seconds: 5),
        start: () {
          var lane = 0;
          motion = Timer.periodic(const Duration(milliseconds: 840), (_) {
            _controller.moveToLane(lane++ % 4);
          });
        },
        stop: () => motion!.cancel());

    await _scenario('storm', const Duration(seconds: 5), start: () {
      setState(() => _weather = WeatherKind.storm);
    });
    await _scenario('snow', const Duration(seconds: 5), start: () {
      setState(() {
        _phase = DayPhase.night;
        _weather = WeatherKind.snow;
      });
    });
    await _capture('forest-night-snow');

    await _scenario('paused', const Duration(seconds: 2),
        start: _controller.pause);
    await _scenario('resumed', const Duration(seconds: 2),
        start: _controller.resume);
    setState(() => _weather = WeatherKind.clear);

    final changes = <int>[];
    for (final habitat in [
      HabitatKind.meadow,
      HabitatKind.forest,
      HabitatKind.dunes,
      HabitatKind.forest,
      HabitatKind.meadow,
      HabitatKind.forest,
    ]) {
      final time = Stopwatch()..start();
      _art = Completer<void>();
      setState(() => _habitat = habitat);
      await _art.future.timeout(const Duration(seconds: 10));
      changes.add(time.elapsedMilliseconds);
    }
    _write('habitat-changes', {
      'readyMs': changes,
      'rssBytes': ProcessInfo.currentRss,
      'maxRssBytes': ProcessInfo.maxRss,
    });
    if (gc != null) await _reportGcTrace(gc);
    await stdout.flush();
    exit(0);
  }

  Future<(Uri, int)?> _startGcTrace() async {
    final uri = (await Service.getInfo()).serverUri;
    if (uri == null) return null;
    try {
      await _vmRequest(uri, 'setVMTimelineFlags', {
        'recordedStreams': ['GC'],
      });
      return (uri, Timeline.now);
    } catch (error) {
      _write('gc-timeline', {'error': error.toString()});
      return null;
    }
  }

  Future<void> _reportGcTrace((Uri, int) gc) async {
    final (uri, beginning) = gc;
    final elapsed = Timeline.now - beginning;
    try {
      final trace = await _vmRequest(uri, 'getVMTimeline', {
        'timeOriginMicros': beginning,
        'timeExtentMicros': elapsed,
      });
      final named = <String, int>{};
      for (final event in trace['traceEvents'] as List) {
        final name = event['name'];
        if (event['cat'] != 'GC' ||
            (event['ph'] != 'B' && event['ph'] != 'X') ||
            name is! String) {
          continue;
        }
        named.update(name, (count) => count + 1, ifAbsent: () => 1);
      }
      _write('gc-timeline', {'windowUs': elapsed, 'events': named});
    } catch (error) {
      _write('gc-timeline', {'error': error.toString()});
    }
  }

  Future<Map<String, dynamic>> _vmRequest(
      Uri uri, String method, Map<String, Object> params) async {
    final socket = await WebSocket.connect(
            uri.replace(scheme: 'ws').resolve('ws').toString())
        .timeout(const Duration(seconds: 2));
    try {
      socket.add(jsonEncode({
        'id': 1,
        'jsonrpc': '2.0',
        'method': method,
        'params': params,
      }));
      final payload = await socket.first.timeout(const Duration(seconds: 2));
      final value = jsonDecode(payload as String) as Map<String, dynamic>;
      if (value['error'] != null) throw StateError(value['error'].toString());
      return value['result'] as Map<String, dynamic>;
    } finally {
      await socket.close();
    }
  }

  Future<void> _scenario(String name, Duration duration,
      {VoidCallback? start, VoidCallback? stop}) async {
    // Flutter delivers FrameTiming in batches. Discard the previous batch and
    // filter the next batch by the VM monotonic window.
    await Future<void>.delayed(const Duration(milliseconds: 1050));
    _frames.clear();
    final startUs = Timeline.now;
    start?.call();
    await Future<void>.delayed(duration);
    final stopUs = Timeline.now;
    stop?.call();
    await Future<void>.delayed(const Duration(milliseconds: 1100));
    final frames = _frames.where((frame) {
      final begun = frame.timestampInMicroseconds(ui.FramePhase.vsyncStart);
      return begun >= startUs && begun < stopUs;
    }).toList();
    final spans = frames.map((frame) => frame.totalSpan.inMicroseconds).toList()
      ..sort();
    final raster = frames
        .map((frame) => frame.rasterDuration.inMicroseconds)
        .toList()
      ..sort();
    _write(name, {
      'frames': frames.length,
      'windowMs': duration.inMilliseconds,
      'framesPerSecond': frames.length * 1000 / duration.inMilliseconds,
      'totalUs': _percentiles(spans),
      'rasterUs': _percentiles(raster),
      'over16667Us': spans.where((span) => span > 16667).length,
      'rssBytes': ProcessInfo.currentRss,
    });
  }

  Map<String, int>? _percentiles(List<int> values) {
    if (values.isEmpty) return null;
    int at(double p) => values[(p * values.length).ceil() - 1];
    return {'p50': at(.50), 'p95': at(.95), 'p99': at(.99)};
  }

  Future<void> _capture(String suffix) async {
    final path = widget.capture;
    if (path == null) return;
    final boundary =
        _surface.currentContext!.findRenderObject()! as RenderRepaintBoundary;
    final image = await boundary.toImage();
    try {
      final bytes = (await image.toByteData(format: ui.ImageByteFormat.png))!;
      await Directory(path).create(recursive: true);
      final backend = widget.procedural ? 'zae' : 'legacy';
      final aspect = widget.portrait ? 'portrait' : 'landscape';
      await File('$path/$backend-$aspect-$suffix.png').writeAsBytes(
          bytes.buffer.asUint8List(bytes.offsetInBytes, bytes.lengthInBytes));
    } finally {
      image.dispose();
    }
  }

  @override
  void dispose() {
    SchedulerBinding.instance.removeTimingsCallback(_record);
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final viewport = RepaintBoundary(
      key: _surface,
      child: PixelHabitatScene(
        controller: _controller,
        habitat: _habitat,
        dayPhase: _phase,
        weather: _weather,
        stage: EvolutionStage.matureOstrich,
        useProceduralArt: widget.procedural,
        useCharacterRig: widget.procedural,
        onArtReady: () {
          if (!_art.isCompleted) _art.complete();
        },
        onPetTap: _controller.tickle,
        onPetLongPress: _controller.tickle,
        onObjectTap: _controller.visit,
        onDepthChange: _controller.moveToLane,
        onEmptyTap: () {},
      ),
    );
    return ColoredBox(
      color: Colors.black,
      child: Center(
        child: widget.portrait
            ? SizedBox(width: 405, height: 690, child: viewport)
            : viewport,
      ),
    );
  }
}
