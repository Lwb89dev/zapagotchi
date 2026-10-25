import 'dart:async';
import 'dart:convert';
import 'dart:math' as math;
import 'dart:typed_data';

import 'package:http/http.dart' as http;
import 'package:web_socket_channel/web_socket_channel.dart';

import 'nostr_activity.dart';

typedef RelayConnector = WebSocketChannel Function(Uri uri);

enum NostrLookupStatus { ok, invalidIdentity, unreachable }

class NostrLookup {
  const NostrLookup(this.status, [this.activity = NostrActivity.empty]);

  final NostrLookupStatus status;
  final NostrActivity activity;
}

/// Public, read-only Nostr lookups: nothing is signed, published or stored.
///
/// Relays and NIP-05 servers are untrusted. Every answer is size- and
/// time-bounded, every event is checked against the request, and only the
/// first relay that answers learns which public key is being read.
class NostrService {
  NostrService({
    this.relays = defaultRelays,
    http.Client Function()? httpClient,
    RelayConnector? connect,
    math.Random? random,
  })  : _httpClient = httpClient ?? http.Client.new,
        _connect = connect ?? WebSocketChannel.connect,
        _random = random ?? math.Random.secure();

  static const defaultRelays = <String>[
    'wss://relay.damus.io',
    'wss://nos.lol',
    'wss://relay.nostr.band',
  ];
  static const _connectTimeout = Duration(seconds: 5);
  static const _silenceTimeout = Duration(seconds: 5);
  static const _relayDeadline = Duration(seconds: 8);
  static const _httpTimeout = Duration(seconds: 6);
  static const _maxNip05Bytes = 256 * 1024;

  final List<String> relays;
  final http.Client Function() _httpClient;
  final RelayConnector _connect;
  final math.Random _random;

  Future<NostrLookup> readPublicActivity(String identity) async {
    final String publicKey;
    switch (NostrIdentity.parse(identity)) {
      case null:
        return const NostrLookup(NostrLookupStatus.invalidIdentity);
      case NostrPublicKey(:final hex):
        publicKey = hex;
      case Nip05Address(:final name, :final domain):
        final resolved = await _resolveNip05(name, domain);
        if (!resolved.reached) {
          return const NostrLookup(NostrLookupStatus.unreachable);
        }
        final key = resolved.publicKey;
        if (key == null) {
          return const NostrLookup(NostrLookupStatus.invalidIdentity);
        }
        publicKey = key;
    }

    // The same public event is normally replicated on each relay. Read the
    // first relay that answers instead of summing replicas into duplicate XP.
    var reached = false;
    for (final relay in relays) {
      final activity = await _readRelay(relay, publicKey);
      if (activity == null) continue;
      reached = true;
      if (activity.hasActivity) {
        return NostrLookup(NostrLookupStatus.ok, activity);
      }
    }
    return NostrLookup(
        reached ? NostrLookupStatus.ok : NostrLookupStatus.unreachable);
  }

  /// NIP-05 maps `name@domain` to the same 32-byte key an npub encodes.
  Future<({String? publicKey, bool reached})> _resolveNip05(
      String name, String domain) async {
    final client = _httpClient();
    try {
      final request = http.Request(
          'GET', Uri.https(domain, '/.well-known/nostr.json', {'name': name}))
        // NIP-05: fetchers MUST ignore redirects.
        ..followRedirects = false
        ..headers['accept'] = 'application/json';
      final response = await client.send(request).timeout(_httpTimeout);
      if (response.statusCode == 404) return (publicKey: null, reached: true);
      if (response.statusCode != 200) return (publicKey: null, reached: false);
      final body = await _readCapped(response.stream, _maxNip05Bytes)
          .timeout(_httpTimeout);
      if (body == null) return (publicKey: null, reached: true);
      final data = jsonDecode(utf8.decode(body));
      final names = data is Map ? data['names'] : null;
      final key = names is Map ? names[name] : null;
      final hex = key is String ? key.toLowerCase() : null;
      return (
        publicKey: hex != null && _hexKey.hasMatch(hex) ? hex : null,
        reached: true
      );
    } on Object {
      // Offline, refused, slow or malformed: the identity cannot be read now.
      return (publicKey: null, reached: false);
    } finally {
      client.close();
    }
  }

  static Future<Uint8List?> _readCapped(
      Stream<List<int>> stream, int maxBytes) async {
    final bytes = BytesBuilder(copy: false);
    await for (final chunk in stream) {
      if (bytes.length + chunk.length > maxBytes) return null;
      bytes.add(chunk);
    }
    return bytes.takeBytes();
  }

  /// The activity read from one relay, or null when it cannot be reached.
  Future<NostrActivity?> _readRelay(String relay, String publicKey) async {
    WebSocketChannel? channel;
    final collector = NostrActivityCollector(
        publicKey: publicKey, subscriptionId: _subscriptionId());
    try {
      channel = _connect(Uri.parse(relay));
      await channel.ready.timeout(_connectTimeout);
      channel.sink.add(jsonEncode(collector.request));
      await _listen(channel, collector);
      return collector.activity;
    } on Object {
      return null;
    } finally {
      // Never wait on a slow close handshake.
      channel?.sink.close().ignore();
    }
  }

  static Future<void> _listen(
      WebSocketChannel channel, NostrActivityCollector collector) async {
    final elapsed = Stopwatch()..start();
    try {
      await for (final message in channel.stream.timeout(_silenceTimeout)) {
        if (collector.add(message) || elapsed.elapsed > _relayDeadline) break;
      }
      channel.sink.add(jsonEncode(['CLOSE', collector.subscriptionId]));
    } on Object {
      // Silence (a few relays never send EOSE), a dropped socket or a
      // refused CLOSE: the events already received still stand.
    }
  }

  /// Opaque and unlinkable: relays learn neither the app nor the time.
  String _subscriptionId() => [
        for (var index = 0; index < 8; index++)
          _random.nextInt(256).toRadixString(16).padLeft(2, '0'),
      ].join();
}

/// Counts one author's public activity from a relay answer, trusting
/// nothing: events must belong to the subscription and match its filters,
/// duplicates are ignored, and each filter is capped at what was requested.
class NostrActivityCollector {
  NostrActivityCollector({
    required this.publicKey,
    required this.subscriptionId,
    this.limit = 50,
  });

  static const _maxMessageLength = 512 * 1024;
  static const _photoExtensions = ['.png', '.jpg', '.jpeg', '.gif', '.webp'];
  static const _videoExtensions = ['.mp4', '.mov', '.webm', '.m3u8'];

  final String publicKey;
  final String subscriptionId;
  final int limit;
  final _seen = <String>{};
  var _messages = 0;
  var _authored = 0;
  var _posts = 0;
  var _photoPosts = 0;
  var _videoPosts = 0;
  var _comments = 0;
  var _shares = 0;
  var _zapsSent = 0;
  var _zapsReceived = 0;

  /// Notes and reposts by the author, plus zap receipts naming them as the
  /// recipient (`p`) or, per NIP-57, as the sender (`P`). Zap requests are
  /// not counted: they prove no payment and rarely reach relays.
  List<Object> get request => [
        'REQ',
        subscriptionId,
        {
          'authors': [publicKey],
          'kinds': [1, 6],
          'limit': limit,
        },
        {
          '#p': [publicKey],
          'kinds': [9735],
          'limit': limit,
        },
        {
          '#P': [publicKey],
          'kinds': [9735],
          'limit': limit,
        },
      ];

  NostrActivity get activity => NostrActivity(
      posts: _posts,
      photoPosts: _photoPosts,
      videoPosts: _videoPosts,
      comments: _comments,
      shares: _shares,
      zapsSent: _zapsSent,
      zapsReceived: _zapsReceived);

  /// Feeds one relay message; true once the answer is complete.
  bool add(Object? message) {
    // A relay that ignores the limits does not get to keep us listening.
    if (++_messages > limit * 4) return true;
    if (message is! String || message.length > _maxMessageLength) return false;
    final Object? payload;
    try {
      payload = jsonDecode(message);
    } on FormatException {
      return false;
    }
    if (payload is! List ||
        payload.length < 2 ||
        payload[1] != subscriptionId) {
      return false;
    }
    // EOSE marks the complete stored answer; CLOSED is a relay refusal.
    if (payload[0] == 'EOSE' || payload[0] == 'CLOSED') return true;
    if (payload[0] == 'EVENT' && payload.length > 2) _accept(payload[2]);
    return false;
  }

  void _accept(Object? event) {
    if (event is! Map) return;
    final id = event['id'];
    final author = event['pubkey'];
    final kind = event['kind'];
    final tags = event['tags'];
    final content = event['content'];
    if (id is! String ||
        !_hexKey.hasMatch(id) ||
        author is! String ||
        kind is! int ||
        tags is! List ||
        content is! String ||
        !_seen.add(id)) {
      return;
    }
    if (kind == 9735) {
      _acceptZap(tags);
      return;
    }
    if (author != publicKey || _authored >= limit) return;
    if (kind == 6) {
      _authored++;
      _shares++;
      return;
    }
    if (kind != 1) return;
    _authored++;
    if (tags.any((tag) => tag is List && tag.isNotEmpty && tag.first == 'e')) {
      _comments++;
    } else if (_hasMedia(content, tags, _videoExtensions)) {
      _videoPosts++;
    } else if (_hasMedia(content, tags, _photoExtensions)) {
      _photoPosts++;
    } else {
      _posts++;
    }
  }

  void _acceptZap(List<Object?> tags) {
    if (_names('p', tags)) {
      if (_zapsReceived < limit) _zapsReceived++;
      return;
    }
    if (_names('P', tags) && _zapsSent < limit) _zapsSent++;
  }

  bool _names(String tagName, List<Object?> tags) => tags.any((tag) =>
      tag is List &&
      tag.length > 1 &&
      tag[0] == tagName &&
      tag[1] == publicKey);

  static bool _hasMedia(
      String content, List<Object?> tags, List<String> extensions) {
    final text = '$content $tags'.toLowerCase();
    return extensions.any(text.contains);
  }
}

/// What a user may paste to follow an identity.
sealed class NostrIdentity {
  const NostrIdentity();

  /// Accepts an npub (also as a `nostr:` URI), a 64-hex public key, or a
  /// NIP-05 address (`name@domain`, or just `domain` for `_@domain`).
  static NostrIdentity? parse(String input) {
    var value = input.trim().toLowerCase();
    if (value.isEmpty || value.length > 320) return null;
    if (value.startsWith('nostr:')) value = value.substring(6);
    if (value.startsWith('npub1')) {
      final hex = decodeNpub(value);
      return hex == null ? null : NostrPublicKey(hex);
    }
    if (_hexKey.hasMatch(value)) return NostrPublicKey(value);
    final at = value.lastIndexOf('@');
    final name = at < 0 ? '_' : value.substring(0, at);
    final domain = value.substring(at + 1);
    if (!_nip05Name.hasMatch(name) || !_isPublicDomain(domain)) return null;
    return Nip05Address(name, domain);
  }

  /// A dotted name with an alphabetic top-level label. IP literals,
  /// `localhost` and other single-label hosts are refused, so an identity
  /// can never point the app at the local network.
  static bool _isPublicDomain(String domain) {
    if (domain.length > 253) return false;
    final labels = domain.split('.');
    if (labels.length < 2 || !labels.every(_domainLabel.hasMatch)) {
      return false;
    }
    final top = labels.last;
    return _alphabetic.hasMatch(top) || top.startsWith('xn--');
  }
}

class NostrPublicKey extends NostrIdentity {
  const NostrPublicKey(this.hex);

  final String hex;
}

class Nip05Address extends NostrIdentity {
  const Nip05Address(this.name, this.domain);

  final String name;
  final String domain;
}

final _hexKey = RegExp(r'^[0-9a-f]{64}$');
final _nip05Name = RegExp(r'^[a-z0-9._-]{1,64}$');
final _domainLabel = RegExp(r'^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$');
final _alphabetic = RegExp(r'^[a-z]{2,63}$');

/// Decodes a bech32 `npub` into its 64-hex public key, or null if invalid.
String? decodeNpub(String value) {
  final lower = value.trim().toLowerCase();
  if (!lower.startsWith('npub1') || lower.length > 90) return null;
  const separator = 4;
  final data = <int>[];
  for (final character in lower.substring(separator + 1).codeUnits) {
    final index = _charset.indexOf(String.fromCharCode(character));
    if (index < 0) return null;
    data.add(index);
  }
  if (data.length < 7 || !_verifyChecksum(data, 'npub')) return null;
  final bytes = _convertBits(data.sublist(0, data.length - 6), 5, 8);
  if (bytes == null || bytes.length != 32) return null;
  return bytes.map((byte) => byte.toRadixString(16).padLeft(2, '0')).join();
}

const _charset = 'qpzry9x8gf2tvdw0s3jn54khce6mua7l';

bool _verifyChecksum(List<int> data, String prefix) =>
    _polymod([..._prefixExpand(prefix), ...data]) == 1;

List<int> _prefixExpand(String prefix) => [
      ...prefix.codeUnits.map((value) => value >> 5),
      0,
      ...prefix.codeUnits.map((value) => value & 31),
    ];

int _polymod(List<int> values) {
  const generators = [
    0x3b6a57b2,
    0x26508e6d,
    0x1ea119fa,
    0x3d4233dd,
    0x2a1462b3
  ];
  var checksum = 1;
  for (final value in values) {
    final top = checksum >> 25;
    checksum = ((checksum & 0x1ffffff) << 5) ^ value;
    for (var index = 0; index < 5; index++) {
      if (((top >> index) & 1) == 1) checksum ^= generators[index];
    }
  }
  return checksum;
}

/// Regroups bech32's 5-bit words into bytes, rejecting non-zero padding.
List<int>? _convertBits(List<int> values, int from, int to) {
  var accumulator = 0;
  var bits = 0;
  final result = <int>[];
  final maxValue = (1 << to) - 1;
  final maxAccumulator = (1 << (from + to - 1)) - 1;
  for (final value in values) {
    if (value < 0 || value >> from != 0) return null;
    accumulator = ((accumulator << from) | value) & maxAccumulator;
    bits += from;
    while (bits >= to) {
      bits -= to;
      result.add((accumulator >> bits) & maxValue);
    }
  }
  if (bits >= from || ((accumulator << (to - bits)) & maxValue) != 0) {
    return null;
  }
  return result;
}
