# Zapagotchi

A tiny living habitat for your Nostr activity. A purple ostrich hatches from
an egg, wanders through fourteen HD-2D pixel-art habitats, sniffs and pecks at
the props around it, and grows with every interaction and with your public
Nostr activity: notes, replies, reposts and zaps.

Built with Flutter. A Godot 4 prototype of the forest habitat lives in
`godot/` and is not wired into the app yet.

## Privacy

- **Read-only.** Paste an npub, a `nostr:` URI, a hex public key or a NIP-05
  address (`name@domain`). Nothing is ever signed, published or stored on a
  server; there is no account.
- **Minimal disclosure.** Relays are queried one at a time and the first one
  that answers wins, so as few relays as possible learn which key is being
  read. Subscription ids are random and do not name the app.
- **Untrusted network.** Relay answers and NIP-05 documents are size- and
  time-bounded; events must match the request's author, kinds and tags;
  NIP-05 redirects are refused, and identities cannot point at IP literals or
  local hostnames.
- **Quiet in the background.** No timers, refreshes or frames run while the
  app is not visible. Identity fields opt out of keyboard suggestions and
  learning.
- Nothing is persisted on the device yet: the pet starts over at each launch.

## Build and run

Requires Flutter 3.44 (Dart 3.12) or newer.

```sh
flutter pub get
flutter test
flutter run            # or: flutter build apk --debug
```

## Project layout

| Path | What it holds |
| --- | --- |
| `lib/main.dart` | App shell: onboarding, sheets, toasts, diary, settings |
| `lib/pixel_habitat_scene.dart` | Scene widget and its two canvas painters |
| `lib/scene_controller.dart` | Pet simulation: traversals, interactions, autonomy, snow |
| `lib/scene_layout.dart` | Shared geometry and hit testing |
| `lib/scene_rendering.dart` | Weather particles, impacts and snow caps |
| `lib/scene_model.dart` | Habitats, props, lanes, weather, evolution |
| `lib/pet_animation.dart`, `lib/sprite_atlas.g.dart` | Measured sprite atlas |
| `lib/nostr/` | Read-only Nostr and NIP-05 lookups |
| `assets/32bit/` | Runtime art; only the files listed in `pubspec.yaml` ship |
| `tool/generate_sprite_atlas.py` | Rebuilds the atlas after any sheet change |
| `godot/` | Godot 4 prototype of the forest habitat |

Art direction and the scene contract are described in
[`DESIGN_STYLE.md`](DESIGN_STYLE.md).

## Regenerating the sprite atlas

The pet's poses are measured from the sheets rather than cropped from a
fixed grid. After changing any file in `assets/32bit/sprites/sheets/` or
`assets/32bit/sprites/interactions30/`:

```sh
python3 tool/generate_sprite_atlas.py   # needs Pillow, NumPy and SciPy
flutter test test/scene_assets_test.dart
```

## Procedural character art

On Android, the [JavaScript scene](android/app/src/main/assets/scene/) draws
all 14 habitats, their 42 interactive objects and the seven articulated
evolution stages on Canvas. Each habitat's four depth levels, props and
crossings share the coordinates used for navigation. The APK includes the
scene source and has no background, object or pet sprite assets.

```sh
node --test tool/scene_js_test.mjs
flutter build apk --debug --dart-define=ZAPAGOTCHI_DEBUG_UNLOCKS=true
```

The other Flutter platforms use atlases from the
[Zapagotchi Art Engine](art-engine/README.md). On those platforms, use
`--dart-define=ZAE_EXPERIMENTAL=true` to preview the procedural forest, or
`--dart-define=ZAE_PIXEL_RIG=false` to compare with the original character art.
