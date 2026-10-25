import 'dart:async';
import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:web_socket_channel/web_socket_channel.dart';
import 'package:zapagotchi/nostr/nostr_service.dart';

// NIP-19 test vector.
const _npub = 'npub10elfcs4fr0l0r8af98jlmgdh9c8tcxjvz9qkw038js35mp4dma8qzvjptg';
const _hex = '7e7e9c42a91bfef19fa929e5fda1b72e0ebc1a4c1141673e2794234d86addf4e';
final _other = 'b' * 64;

String _id(int value) => value.toRadixString(16).padLeft(64, '0');

String _event(String subscription, int id,
        {String? author,
        int kind = 1,
        List<List<String>> tags = const [],
        String content = 'gm'}) =>
    jsonEncode([
      'EVENT',
      subscription,
      {
        'id': _id(id),
        'pubkey': author ?? _hex,
        'created_at': 1700000000,
        'kind': kind,
        'tags': tags,
        'content': content,
        'sig': '',
      },
    ]);

/// A relay double: answers each REQ with [replies], or refuses to connect.
class _FakeRelay implements WebSocketChannel {
  _FakeRelay(this.replies, {this.refuse = false});

  final List<String> Function(String subscription) replies;
  final bool refuse;
  final sent = <List<Object?>>[];
  final _incoming = StreamController<Object?>();
  late final _FakeSink _sink = _FakeSink(this);

  @override
  Future<void> get ready =>
      refuse ? Future.error(StateError('refused')) : Future.value();

  @override
  Stream<Object?> get stream => _incoming.stream;

  @override
  WebSocketSink get sink => _sink;

  void _send(Object? data) {
    final message = jsonDecode(data! as String) as List<Object?>;
    sent.add(message);
    if (message.first != 'REQ') return;
    replies(message[1]! as String).forEach(_incoming.add);
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _FakeSink implements WebSocketSink {
  _FakeSink(this._relay);

  final _FakeRelay _relay;

  @override
  void add(Object? data) => _relay._send(data);

  @override
  Future<void> close([int? closeCode, String? closeReason]) =>
      _relay._incoming.close();

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  group('identity', () {
    test('decodes the NIP-19 npub vector', () {
      expect(decodeNpub(_npub), _hex);
      expect(decodeNpub(_npub.replaceRange(20, 21, 'q')), isNull);
      expect(decodeNpub('npub1'), isNull);
    });

    test('accepts npub, nostr: URIs, hex keys and NIP-05 addresses', () {
      for (final input in [_npub, ' nostr:$_npub ', _hex.toUpperCase()]) {
        final identity = NostrIdentity.parse(input);
        expect(identity, isA<NostrPublicKey>(), reason: input);
        expect((identity! as NostrPublicKey).hex, _hex);
      }
      final address = NostrIdentity.parse('Ziggy@Example.com')! as Nip05Address;
      expect((address.name, address.domain), ('ziggy', 'example.com'));
      final root = NostrIdentity.parse('example.com')! as Nip05Address;
      expect(root.name, '_');
    });

    test('never points the app at the local network or garbage', () {
      for (final input in [
        '',
        'ziggy@localhost',
        'ziggy@192.168.1.10',
        'ziggy@10.0.0.1',
        'ziggy@[::1]',
        'ziggy@intranet',
        'zig gy@example.com',
        'ziggy@exa_mple.com',
        '@example.com',
        'npub1qqqq',
        'x' * 400,
      ]) {
        expect(NostrIdentity.parse(input), isNull, reason: input);
      }
    });
  });

  group('relay answers', () {
    NostrActivityCollector collector() => NostrActivityCollector(
        publicKey: _hex, subscriptionId: 'sub', limit: 3);

    test('classifies only the author\'s events, once each', () {
      final c = collector();
      expect(c.add(_event('sub', 1)), isFalse);
      c.add(_event('sub', 1)); // duplicate
      c.add(_event('sub', 2, tags: [
        ['e', _id(9)]
      ]));
      c.add(_event('sub', 3, content: 'look https://x.y/cat.JPG'));
      c.add(_event('sub', 4, author: _other)); // someone else's note
      c.add(_event('other-sub', 5)); // another subscription
      c.add('not json');
      c.add(42);
      expect(c.add(jsonEncode(['EOSE', 'sub'])), isTrue);
      final activity = c.activity;
      expect(activity.posts, 1);
      expect(activity.comments, 1);
      expect(activity.photoPosts, 1);
      expect(activity.experience, 3 + 2 + 5);
    });

    test('counts zap receipts by role and caps every filter', () {
      final c = collector();
      for (var index = 0; index < 5; index++) {
        c.add(_event('sub', 100 + index, author: _other, kind: 9735, tags: [
          ['p', _hex]
        ]));
        c.add(_event('sub', 200 + index, author: _other, kind: 9735, tags: [
          ['P', _hex],
          ['p', _other]
        ]));
        c.add(_event('sub', 300 + index, kind: 6));
      }
      final activity = c.activity;
      expect(activity.zapsReceived, 3);
      expect(activity.zapsSent, 3);
      expect(activity.shares, 3);
    });

    test('stops listening to a relay that ignores the limits', () {
      final c = collector();
      var done = false;
      for (var index = 0; index < 100 && !done; index++) {
        done = c.add(_event('sub', 1000 + index));
      }
      expect(done, isTrue);
    });
  });

  group('lookup', () {
    test('falls back to the next relay and keeps the request opaque', () async {
      final relays = <_FakeRelay>[];
      final service = NostrService(
        relays: const ['wss://down.example', 'wss://up.example'],
        connect: (uri) {
          final relay = uri.host == 'down.example'
              ? _FakeRelay((_) => [], refuse: true)
              : _FakeRelay((sub) => [
                    _event(sub, 1),
                    jsonEncode(['EOSE', sub])
                  ]);
          relays.add(relay);
          return relay;
        },
      );
      final lookup = await service.readPublicActivity(_npub);
      expect(lookup.status, NostrLookupStatus.ok);
      expect(lookup.activity.posts, 1);
      final request = relays.last.sent.first;
      expect(request.first, 'REQ');
      expect(request[1], matches(RegExp(r'^[0-9a-f]{16}$')));
      expect(jsonEncode(request), isNot(contains('zapagotchi')));
      expect(relays.last.sent.last, ['CLOSE', request[1]]);
    });

    test('reports unreachable relays and invalid identities', () async {
      var connections = 0;
      final service = NostrService(
        relays: const ['wss://a.example', 'wss://b.example'],
        connect: (_) {
          connections++;
          return _FakeRelay((_) => [], refuse: true);
        },
      );
      expect((await service.readPublicActivity(_hex)).status,
          NostrLookupStatus.unreachable);
      expect(connections, 2);
      expect((await service.readPublicActivity('not an identity')).status,
          NostrLookupStatus.invalidIdentity);
      expect(connections, 2);
    });
  });

  group('NIP-05', () {
    NostrService service(MockClientHandler handler) => NostrService(
          httpClient: () => MockClient(handler),
          relays: const ['wss://relay.example'],
          connect: (_) => _FakeRelay((sub) => [
                jsonEncode(['EOSE', sub])
              ]),
        );

    test('resolves a name without following redirects', () async {
      late http.Request seen;
      final lookup = await service((request) async {
        seen = request;
        return http.Response(
            jsonEncode({
              'names': {'ziggy': _hex}
            }),
            200);
      }).readPublicActivity('ziggy@example.com');
      expect(lookup.status, NostrLookupStatus.ok);
      expect(seen.url.toString(),
          'https://example.com/.well-known/nostr.json?name=ziggy');
      expect(seen.followRedirects, isFalse);
    });

    test('treats missing names and oversized answers as unknown', () async {
      final missing = await service((_) async => http.Response('{}', 404))
          .readPublicActivity('ziggy@example.com');
      expect(missing.status, NostrLookupStatus.invalidIdentity);
      final huge = await service((_) async =>
              http.Response('{"names":{"ziggy":"$_hex"}}${' ' * 300000}', 200))
          .readPublicActivity('ziggy@example.com');
      expect(huge.status, NostrLookupStatus.invalidIdentity);
    });

    test('a failing server is unreachable, not an empty diary', () async {
      final broken = await service((_) async => http.Response('', 500))
          .readPublicActivity('ziggy@example.com');
      expect(broken.status, NostrLookupStatus.unreachable);
      final redirected = await service((_) async => http.Response('', 302,
              headers: {'location': 'https://evil.example/'}))
          .readPublicActivity('ziggy@example.com');
      expect(redirected.status, NostrLookupStatus.unreachable);
    });
  });
}
