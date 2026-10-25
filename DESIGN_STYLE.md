# Zapagotchi visual style memory

Every future visual change — habitats, characters, props, effects and
evolution sprites — must use the same HD-2D language:

- A multi-part visual request is complete only when every explicitly requested
  deliverable has been created, wired into the app and verified; never stop
  after a representative subset.
- Every graphical effect — weather, time-of-day, particles, light, fog and
  transitions — must be conceived and delivered as HD-2D artwork with the
  same material depth, clustered pixels and layered atmosphere as habitats;
  never use basic geometric pixel-art stand-ins.

- richly clustered pixel art with stepped outlines and intentional highlights;
- layered 2D depth, foreground/midground/background separation and contact shadows;
- atmospheric perspective, volumetric light and restrained bloom;
- detailed material textures (stone, soil, foliage, tile, sand), never flat basic
  pixel blocks or unrelated vector-like shapes;
- the purple Zapagotchi palette, expressive eyes and orange beak/feet remain
  consistent across every evolution and environment.

New assets should be reviewed against the supplied Zapagotchi icon reference
before being wired into the app. The art direction is an HD-2D JRPG aesthetic:
premium pixel characters in painterly, depth-rich environments.

## Runtime 32-bit pass

The runtime-ready art lives under `assets/32bit/`. It is a palette-quantized,
nearest-neighbour pass of the habitat, foreground, sprite, evolution and
branding artwork; the original authored files remain in their existing
folders for comparison and future rework.

Atmosphere is composed by `lib/scene_rendering.dart`: `WeatherKind` drives a
stateful particle pass with deterministic droplets/snowflakes, collision
impacts on prop anchors and the pet, plus persistent snow caps. Snow on props
accumulates; snow on the pet is cleared as soon as a movement starts. The
generated FX bitmaps remain in the asset library for authored atmospheric
details, while simulation owns anything that must react at runtime.

The old shared interaction foreground is intentionally not used anymore:
interactive props are authored per habitat in `assets/32bit/objects/` and
described by `HabitatObjectCatalog`. Each prop has its own anchor, hit area and
interaction feedback, so an object cannot leak into an unrelated scene. Anchor
and bounds are normalised to the 1586×992 overlay bitmap (never to the
screen) and the bounds are measured from the overlay's alpha; `{pet}` in a
feedback line is replaced with the pet's current name.

Only the bitmaps the scene draws are bundled (see `pubspec.yaml`): authored
originals, legacy single-image habitats and the unused weather FX stay in the
repository but not in the app. `test/scene_assets_test.dart` fails when the
bundle and the scene drift apart.

## Scene engine

`lib/pixel_habitat_scene.dart` draws the whole habitat on two canvases: a
backdrop (background + prop overlay) behind its own repaint boundary, and an
actor layer (contact shadow, pet, FX, weather) that repaints from
`SceneController`. The controller owns a single ticker that runs only while
something moves — a traversal, an interaction, or animated weather (rain,
storm, snow, heat). An idle pet under a clear or foggy sky costs no frames,
and animation never rebuilds widgets. Timers and the ticker pause while the
app is in the background.

`SceneLayout` is the single geometry: background and overlay are cover-fitted,
lanes are fractions of the scene, and prop anchors and hit areas go through
the overlay's on-screen rectangle. What is drawn is what can be touched, in
portrait (where the side props are cropped away and never visited) as well as
in landscape. Taps resolve front to back: pet, props, lanes.

The pet is drawn undistorted with its feet on the lane. Sheet poses are not
cropped from a uniform grid: the generated sheets let wings, splashes and
whole poses cross the cells, and an interaction sheet holds 27 to 40 poses
rather than 30. `tool/generate_sprite_atlas.py` measures every pose (source
rectangle and foot anchor) into `lib/sprite_atlas.g.dart`; rerun it after
changing any sheet. Where two poses overlap in the source art, a rectangle
cannot separate them and a sliver of the neighbour flashes for one frame.
Today that happens only in `zapagotchi-bitcoin-ostrich-sniff.png` (7 poses,
3–8% foreign pixels) and `zapagotchi-bitcoin-ostrich-wing-touch.png` (poses
30–34, up to 30%): regenerate those two sheets with clear gaps between poses
to remove it.

## Godot habitat prototype

La cartella `godot/` contiene il primo slice Godot 4 dell'habitat forest: tre
oggetti specifici, hit-test sugli oggetti e quattro livelli di profondità con
limiti orizzontali conservativi. `lib/godot_scene_bridge.dart` definisce il
contratto dati che Flutter invierà al bridge nativo (`habitat`, `weather`,
`dayPhase`, `petDepth`, `object`). Il prototipo Godot rimane separato dalla UI
Flutter finché non viene validato; in seguito il bridge Android/iOS userà il
MethodChannel `zapagotchi/godot`.

Le prime azioni Godot sono `jump`, `somersault`, `teleport` e `ninja`. Gli FX
dedicati sono trasparenti e riutilizzabili: il teletrasporto usa una raffica
energetica verticale, mentre lo scatto laterale usa una sequenza di nuvolette
di polvere lungo l'uscita e il rientro dello sprite.

Gli sprite del personaggio sono ora sette sheet 4×4 in
`assets/32bit/sprites/sheets/`, uno per ogni stadio di crescita. Il contratto
è stabile: riga 1 camminata, riga 2 interazione ala/becco, riga 3 reazione e
asciugatura dal meteo, riga 4 salto/capriola/teletrasporto/ninja. Flutter legge
le pose dall'atlas misurato (`lib/sprite_atlas.g.dart`), mentre Godot ritaglia
ancora la griglia nominale con `Sprite2D.region` e mostra quindi gli stessi
tagli che l'atlas evita.

Ogni stadio ha anche tre sheet nominalmente 10×3 in
`assets/32bit/sprites/interactions30/`: uno per sniffare, uno per il tocco con
l'ala e uno per il tocco con la zampa posteriore. Le pose reali per sheet vanno
da 27 a 40 e ciascuna sequenza le riproduce tutte. Questi frame partono solo
dopo che il personaggio ha raggiunto un oggetto tracciato sulla mappa. Lo
standby usa il frame 0 dello sheet principale; le reazioni meteo sono abilitate
solo con pioggia o neve e non vengono mai scelte dal timer generico delle
attività. Il personaggio può essere specchiato orizzontalmente per interagire
con oggetti su entrambi i lati dello schermo.
Il controller Godot espone anche `stage` nel payload esterno e riproduce la
sequenza di interazione dopo il movimento verso un oggetto.

Il momento della giornata non viene più applicato come filtro o ruotato in
automatico: tutte le 14 ambientazioni usano sei bitmap dedicate (`dawn`,
`morning`, `noon`, `afternoon`, `sunset`, `night`) nelle rispettive cartelle.
Il tramonto segue una palette arancio/ambra/pesca con rosso desaturato solo
come accento, evitando viraggi magenta o cremisi che farebbero sembrare la
scena infernale.
