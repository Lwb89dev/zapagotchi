import 'dart:math' as math;

enum HabitatTab { habitat, pet, diary, decorations }

enum HabitatKind {
  forest,
  meadow,
  dunes,
  city,
  mediterranean,
  alpineVillage,
  millKitchen,
  cliffCastle,
  hellenicSanctuary,
  moonlitFair,
  londonRiverside,
  tuscanVineyard,
  andeanCitadel,
  parisTerrace,
}

/// An interactive prop painted on its habitat overlay. The anchor ([x], [y])
/// and [bounds] are normalised to the overlay bitmap, never to the screen:
/// the scene maps them through the overlay's on-screen rectangle, so taps,
/// weather impacts and the pet's destination follow the drawn prop on every
/// aspect ratio.
class HabitatObjectDefinition {
  const HabitatObjectDefinition({
    required this.id,
    required this.label,
    required this.icon,
    required this.feedback,
    required this.x,
    required this.y,
    required this.bounds,
    this.depth,
  });

  final String id;
  final String label;
  final String icon;

  /// `{pet}` is replaced with the pet's current name.
  final String feedback;
  final double x;
  final double y;
  final PropBounds bounds;
  final int? depth;

  String feedbackFor(String petName) => feedback.replaceAll('{pet}', petName);
}

/// Footprint of a prop on its overlay, measured from the art's alpha.
class PropBounds {
  const PropBounds(this.left, this.top, this.right, this.bottom);

  final double left;
  final double top;
  final double right;
  final double bottom;

  /// Props are blob-shaped, so the inscribed ellipse keeps the transparent
  /// corners of the box from stealing taps meant for the path.
  bool containsEllipse(double x, double y) {
    final rx = (right - left) / 2;
    final ry = (bottom - top) / 2;
    final dx = (x - (left + rx)) / rx;
    final dy = (y - (top + ry)) / ry;
    return dx * dx + dy * dy <= 1;
  }
}

class HabitatDepthLane {
  const HabitatDepthLane({
    required this.y,
    required this.scale,
    required this.left,
    required this.right,
  });

  final double y;
  final double scale;
  final double left;
  final double right;

  bool contains(double x) => x >= left && x <= right;
}

class HabitatDepthProfile {
  const HabitatDepthProfile({required this.lanes});

  final List<HabitatDepthLane> lanes;

  HabitatDepthLane lane(int level) => lanes[level.clamp(0, lanes.length - 1)];

  int? levelAt(double x, double y) {
    var nearestLevel = -1;
    var nearestDistance = double.infinity;
    for (var index = 0; index < lanes.length; index++) {
      final lane = lanes[index];
      final distance = (lane.y - y).abs();
      if (lane.contains(x) && distance < .065 && distance < nearestDistance) {
        nearestLevel = index;
        nearestDistance = distance;
      }
    }
    return nearestLevel < 0 ? null : nearestLevel;
  }
}

extension HabitatDepthCatalog on HabitatKind {
  HabitatDepthProfile get depthProfile => switch (this) {
        HabitatKind.forest => const HabitatDepthProfile(lanes: [
            HabitatDepthLane(y: .65, scale: .67, left: .30, right: .70),
            HabitatDepthLane(y: .72, scale: .78, left: .20, right: .80),
            HabitatDepthLane(y: .79, scale: .89, left: .10, right: .90),
            HabitatDepthLane(y: .86, scale: 1, left: .03, right: .97),
          ]),
        HabitatKind.meadow => const HabitatDepthProfile(lanes: [
            HabitatDepthLane(y: .65, scale: .67, left: .26, right: .74),
            HabitatDepthLane(y: .72, scale: .78, left: .17, right: .83),
            HabitatDepthLane(y: .79, scale: .89, left: .08, right: .92),
            HabitatDepthLane(y: .86, scale: 1, left: .02, right: .98),
          ]),
        HabitatKind.dunes => const HabitatDepthProfile(lanes: [
            HabitatDepthLane(y: .64, scale: .67, left: .21, right: .79),
            HabitatDepthLane(y: .71, scale: .78, left: .13, right: .87),
            HabitatDepthLane(y: .79, scale: .89, left: .06, right: .94),
            HabitatDepthLane(y: .87, scale: 1, left: .02, right: .98),
          ]),
        HabitatKind.city => const HabitatDepthProfile(lanes: [
            HabitatDepthLane(y: .69, scale: .67, left: .22, right: .78),
            HabitatDepthLane(y: .75, scale: .78, left: .14, right: .86),
            HabitatDepthLane(y: .81, scale: .89, left: .07, right: .93),
            HabitatDepthLane(y: .87, scale: 1, left: .02, right: .98),
          ]),
        HabitatKind.mediterranean => const HabitatDepthProfile(lanes: [
            HabitatDepthLane(y: .66, scale: .67, left: .26, right: .74),
            HabitatDepthLane(y: .73, scale: .78, left: .17, right: .83),
            HabitatDepthLane(y: .80, scale: .89, left: .08, right: .92),
            HabitatDepthLane(y: .87, scale: 1, left: .03, right: .97),
          ]),
        HabitatKind.alpineVillage => const HabitatDepthProfile(lanes: [
            HabitatDepthLane(y: .68, scale: .67, left: .22, right: .78),
            HabitatDepthLane(y: .74, scale: .78, left: .14, right: .86),
            HabitatDepthLane(y: .81, scale: .89, left: .07, right: .93),
            HabitatDepthLane(y: .87, scale: 1, left: .02, right: .98),
          ]),
        HabitatKind.millKitchen => const HabitatDepthProfile(lanes: [
            HabitatDepthLane(y: .72, scale: .67, left: .19, right: .81),
            HabitatDepthLane(y: .77, scale: .78, left: .12, right: .88),
            HabitatDepthLane(y: .83, scale: .89, left: .06, right: .94),
            HabitatDepthLane(y: .89, scale: 1, left: .02, right: .98),
          ]),
        HabitatKind.cliffCastle => const HabitatDepthProfile(lanes: [
            HabitatDepthLane(y: .69, scale: .67, left: .21, right: .79),
            HabitatDepthLane(y: .75, scale: .78, left: .13, right: .87),
            HabitatDepthLane(y: .81, scale: .89, left: .06, right: .94),
            HabitatDepthLane(y: .87, scale: 1, left: .02, right: .98),
          ]),
        HabitatKind.hellenicSanctuary => const HabitatDepthProfile(lanes: [
            HabitatDepthLane(y: .66, scale: .67, left: .27, right: .73),
            HabitatDepthLane(y: .73, scale: .78, left: .18, right: .82),
            HabitatDepthLane(y: .80, scale: .89, left: .09, right: .91),
            HabitatDepthLane(y: .87, scale: 1, left: .03, right: .97),
          ]),
        HabitatKind.moonlitFair => const HabitatDepthProfile(lanes: [
            HabitatDepthLane(y: .70, scale: .67, left: .21, right: .79),
            HabitatDepthLane(y: .76, scale: .78, left: .13, right: .87),
            HabitatDepthLane(y: .82, scale: .89, left: .06, right: .94),
            HabitatDepthLane(y: .88, scale: 1, left: .02, right: .98),
          ]),
        HabitatKind.londonRiverside => const HabitatDepthProfile(lanes: [
            HabitatDepthLane(y: .72, scale: .67, left: .25, right: .75),
            HabitatDepthLane(y: .77, scale: .78, left: .16, right: .84),
            HabitatDepthLane(y: .83, scale: .89, left: .08, right: .92),
            HabitatDepthLane(y: .89, scale: 1, left: .02, right: .98),
          ]),
        HabitatKind.tuscanVineyard => const HabitatDepthProfile(lanes: [
            HabitatDepthLane(y: .68, scale: .67, left: .25, right: .75),
            HabitatDepthLane(y: .74, scale: .78, left: .16, right: .84),
            HabitatDepthLane(y: .81, scale: .89, left: .08, right: .92),
            HabitatDepthLane(y: .88, scale: 1, left: .02, right: .98),
          ]),
        HabitatKind.andeanCitadel => const HabitatDepthProfile(lanes: [
            HabitatDepthLane(y: .65, scale: .67, left: .25, right: .75),
            HabitatDepthLane(y: .72, scale: .78, left: .16, right: .84),
            HabitatDepthLane(y: .79, scale: .89, left: .08, right: .92),
            HabitatDepthLane(y: .86, scale: 1, left: .03, right: .97),
          ]),
        HabitatKind.parisTerrace => const HabitatDepthProfile(lanes: [
            HabitatDepthLane(y: .71, scale: .67, left: .20, right: .80),
            HabitatDepthLane(y: .77, scale: .78, left: .12, right: .88),
            HabitatDepthLane(y: .83, scale: .89, left: .06, right: .94),
            HabitatDepthLane(y: .89, scale: 1, left: .02, right: .98),
          ]),
      };
}

extension HabitatObjectCatalog on HabitatKind {
  List<HabitatObjectDefinition> get objects => switch (this) {
        HabitatKind.forest => const [
            HabitatObjectDefinition(
                id: 'mushroom-ring',
                label: 'cerchio di funghi',
                icon: '🍄',
                feedback:
                    '{pet} annusa il cerchio di funghi: qui il bosco nasconde qualcosa.',
                x: .18,
                y: .73,
                bounds: PropBounds(.01, .39, .51, .92)),
            HabitatObjectDefinition(
                id: 'hollow-log',
                label: 'tronco cavo',
                icon: '🪵',
                feedback:
                    'Bussa al tronco cavo. Una foglia risponde dall’interno.',
                x: .57,
                y: .49,
                bounds: PropBounds(.45, .15, .75, .48)),
            HabitatObjectDefinition(
                id: 'forest-crystal',
                label: 'cristallo del sottobosco',
                icon: '🔮',
                feedback:
                    'Il cristallo del sottobosco brilla quando {pet} gli si avvicina.',
                x: .76,
                y: .78,
                bounds: PropBounds(.65, .35, .98, .92)),
          ],
        HabitatKind.meadow => const [
            HabitatObjectDefinition(
                id: 'sunflower',
                label: 'girasole alto',
                icon: '🌻',
                feedback:
                    '{pet} segue il girasole: sembra indicare la strada del vento.',
                x: .18,
                y: .67,
                bounds: PropBounds(.02, .06, .36, .96)),
            HabitatObjectDefinition(
                id: 'wild-hive',
                label: 'alveare selvatico',
                icon: '🐝',
                feedback:
                    'Un ronzio esce dall’alveare. {pet} resta immobile ad ascoltare.',
                x: .56,
                y: .44,
                bounds: PropBounds(.39, .04, .64, .55)),
            HabitatObjectDefinition(
                id: 'meadow-kite',
                label: 'aquilone impigliato',
                icon: '🪁',
                feedback:
                    '{pet} tira il filo dell’aquilone e lo libera dal cespuglio.',
                x: .78,
                y: .65,
                bounds: PropBounds(.59, .40, .98, .96)),
          ],
        HabitatKind.dunes => const [
            HabitatObjectDefinition(
                id: 'desert-oasis',
                label: 'oasi tascabile',
                icon: '💧',
                feedback: 'Una goccia nell’oasi rinfresca il becco di {pet}.',
                x: .19,
                y: .78,
                bounds: PropBounds(.01, .15, .57, .92)),
            HabitatObjectDefinition(
                id: 'sand-fossil',
                label: 'fossile nella sabbia',
                icon: '🦴',
                feedback:
                    '{pet} scava attorno al fossile senza svegliare il deserto.',
                x: .56,
                y: .48,
                bounds: PropBounds(.39, .22, .74, .45)),
            HabitatObjectDefinition(
                id: 'scarab-beacon',
                label: 'scarabeo luminoso',
                icon: '✨',
                feedback:
                    'Lo scarabeo luminoso rotola via e lascia una traccia dorata.',
                x: .78,
                y: .79,
                bounds: PropBounds(.61, .50, .98, .94)),
          ],
        HabitatKind.city => const [
            HabitatObjectDefinition(
                id: 'rooftop-garden',
                label: 'orto sul tetto',
                icon: '🌱',
                feedback:
                    '{pet} controlla l’orto sul tetto: una piantina è spuntata.',
                x: .18,
                y: .73,
                bounds: PropBounds(.01, .20, .51, .93)),
            HabitatObjectDefinition(
                id: 'radio-antenna',
                label: 'antenna radio',
                icon: '📡',
                feedback:
                    'L’antenna cattura un segnale e {pet} drizza le piume.',
                x: .56,
                y: .44,
                bounds: PropBounds(.45, .02, .71, .56)),
            HabitatObjectDefinition(
                id: 'rooftop-pigeon',
                label: 'nido del cornicione',
                icon: '🪶',
                feedback:
                    'Dal cornicione cade una piuma. {pet} la porta al nido.',
                x: .77,
                y: .52,
                bounds: PropBounds(.61, .39, .99, .98)),
          ],
        HabitatKind.mediterranean => const [
            HabitatObjectDefinition(
                id: 'ceramic-amphora',
                label: 'anfora dipinta',
                icon: '🏺',
                feedback:
                    '{pet} guarda dentro l’anfora: solo echi e profumo di timo.',
                x: .18,
                y: .78,
                bounds: PropBounds(.01, .26, .42, .96)),
            HabitatObjectDefinition(
                id: 'grape-trellis',
                label: 'tralcio d’uva',
                icon: '🍇',
                feedback:
                    'Un acino cade dal tralcio e {pet} lo insegue giù per il sentiero.',
                x: .56,
                y: .48,
                bounds: PropBounds(.35, .05, .67, .56)),
            HabitatObjectDefinition(
                id: 'cicada-stone',
                label: 'pietra delle cicale',
                icon: '🎵',
                feedback:
                    'La pietra delle cicale vibra sotto le zampe di {pet}.',
                x: .77,
                y: .66,
                bounds: PropBounds(.58, .35, .99, .97)),
          ],
        HabitatKind.alpineVillage => const [
            HabitatObjectDefinition(
                id: 'snow-figure',
                label: 'omino di neve',
                icon: '⛄',
                feedback: '{pet} sistema il naso dell’omino di neve.',
                x: .18,
                y: .78,
                bounds: PropBounds(.01, .24, .48, .96)),
            HabitatObjectDefinition(
                id: 'chalet-sign',
                label: 'insegna del rifugio',
                icon: '🪧',
                feedback:
                    'L’insegna del rifugio scricchiola: il sentiero è aperto.',
                x: .56,
                y: .48,
                bounds: PropBounds(.39, .08, .70, .59)),
            HabitatObjectDefinition(
                id: 'eagle-feather',
                label: 'piuma d’aquila',
                icon: '🪶',
                feedback: '{pet} trova una piuma d’aquila nella neve fresca.',
                x: .77,
                y: .67,
                bounds: PropBounds(.63, .34, .99, .95)),
          ],
        HabitatKind.millKitchen => const [
            HabitatObjectDefinition(
                id: 'bread-oven',
                label: 'forno del mulino',
                icon: '🥖',
                feedback:
                    'Dal forno arriva profumo di pane. {pet} approva con un saltello.',
                x: .18,
                y: .76,
                bounds: PropBounds(.00, .11, .53, .94)),
            HabitatObjectDefinition(
                id: 'flour-sack',
                label: 'sacco di farina',
                icon: '🌾',
                feedback:
                    '{pet} becca il sacco di farina e solleva una nuvola bianca.',
                x: .77,
                y: .79,
                bounds: PropBounds(.59, .39, 1, .95)),
            HabitatObjectDefinition(
                id: 'hanging-herbs',
                label: 'erbe appese',
                icon: '🌿',
                feedback: 'Le erbe appese profumano il becco di {pet}.',
                x: .56,
                y: .46,
                bounds: PropBounds(.46, .02, .73, .50)),
          ],
        HabitatKind.cliffCastle => const [
            HabitatObjectDefinition(
                id: 'castle-shield',
                label: 'scudo del castello',
                icon: '🛡️',
                feedback: '{pet} lucida lo scudo del castello con una piuma.',
                x: .18,
                y: .76,
                bounds: PropBounds(.02, .32, .41, .95)),
            HabitatObjectDefinition(
                id: 'castle-chest',
                label: 'scrigno del ponte',
                icon: '🧰',
                feedback:
                    'Lo scrigno contiene una sola cosa: un sassolino portafortuna.',
                x: .56,
                y: .46,
                bounds: PropBounds(.35, .21, .65, .51)),
            HabitatObjectDefinition(
                id: 'castle-banner',
                label: 'stendardo al vento',
                icon: '🚩',
                feedback: 'Lo stendardo si gonfia e indica la torre più alta.',
                x: .77,
                y: .80,
                bounds: PropBounds(.58, .00, 1, 1)),
          ],
        HabitatKind.hellenicSanctuary => const [
            HabitatObjectDefinition(
                id: 'broken-column',
                label: 'colonna spezzata',
                icon: '🏛️',
                feedback:
                    '{pet} trova un’incisione antica sulla colonna spezzata.',
                x: .18,
                y: .68,
                bounds: PropBounds(.00, .12, .45, .89)),
            HabitatObjectDefinition(
                id: 'mosaic-fragment',
                label: 'frammento di mosaico',
                icon: '🔷',
                feedback: 'Il mosaico riflette il cielo negli occhi di {pet}.',
                x: .56,
                y: .46,
                bounds: PropBounds(.36, .22, .67, .54)),
            HabitatObjectDefinition(
                id: 'laurel-wreath',
                label: 'corona d’alloro',
                icon: '🌿',
                feedback:
                    '{pet} prova la corona d’alloro: gli sta sorprendentemente bene.',
                x: .77,
                y: .80,
                bounds: PropBounds(.62, .48, 1, .92)),
          ],
        HabitatKind.moonlitFair => const [
            HabitatObjectDefinition(
                id: 'wooden-carousel',
                label: 'giostra di legno',
                icon: '🎠',
                feedback:
                    '{pet} fa partire la giostra con una spinta minuscola.',
                x: .18,
                y: .70,
                bounds: PropBounds(.00, .07, .49, .96)),
            HabitatObjectDefinition(
                id: 'ticket-booth',
                label: 'biglietteria',
                icon: '🎟️',
                feedback:
                    'Alla biglietteria c’è un biglietto piegato proprio per {pet}.',
                x: .77,
                y: .75,
                bounds: PropBounds(.65, .25, .99, .98)),
            HabitatObjectDefinition(
                id: 'star-balloon',
                label: 'palloncino stella',
                icon: '⭐',
                feedback:
                    '{pet} segue il filo del palloncino finché la stella scintilla.',
                x: .56,
                y: .45,
                bounds: PropBounds(.48, .02, .66, .56)),
          ],
        HabitatKind.londonRiverside => const [
            HabitatObjectDefinition(
                id: 'river-boat',
                label: 'barchetta sul fiume',
                icon: '🛶',
                feedback:
                    '{pet} spinge la barchetta e crea tre cerchi nell’acqua.',
                x: .18,
                y: .78,
                bounds: PropBounds(.00, .35, .54, .99)),
            HabitatObjectDefinition(
                id: 'riverside-teacup',
                label: 'tazza sul davanzale',
                icon: '☕',
                feedback:
                    'La tazza sul davanzale fuma ancora: qualcuno tornerà presto.',
                x: .77,
                y: .67,
                bounds: PropBounds(.66, .24, 1, .99)),
            HabitatObjectDefinition(
                id: 'bridge-bell',
                label: 'campana del ponte',
                icon: '🔔',
                feedback:
                    '{pet} sfiora la campana del ponte: din-don sul fiume.',
                x: .56,
                y: .47,
                bounds: PropBounds(.42, .01, .70, .49)),
          ],
        HabitatKind.tuscanVineyard => const [
            HabitatObjectDefinition(
                id: 'grape-crate',
                label: 'cassetta d’uva',
                icon: '🍇',
                feedback: '{pet} sceglie l’acino più viola dalla cassetta.',
                x: .18,
                y: .80,
                bounds: PropBounds(.00, .44, .49, .95)),
            HabitatObjectDefinition(
                id: 'vineyard-scarecrow',
                label: 'spaventapasseri',
                icon: '🧺',
                feedback:
                    'Lo spaventapasseri saluta con il cappello quando passa {pet}.',
                x: .50,
                y: .52,
                bounds: PropBounds(.38, .03, .61, .56)),
            HabitatObjectDefinition(
                id: 'vineyard-well',
                label: 'pozzo di pietra',
                icon: '🪣',
                feedback: 'Dal pozzo arriva un’eco profonda e un po’ teatrale.',
                x: .77,
                y: .68,
                bounds: PropBounds(.56, .12, 1, .97)),
          ],
        HabitatKind.andeanCitadel => const [
            HabitatObjectDefinition(
                id: 'woven-quipu',
                label: 'quipu intrecciato',
                icon: '🧶',
                feedback:
                    '{pet} scioglie un nodo del quipu e scopre una nuova storia.',
                x: .18,
                y: .68,
                bounds: PropBounds(.01, .28, .48, .89)),
            HabitatObjectDefinition(
                id: 'stone-marker',
                label: 'segnale di pietra',
                icon: '🪨',
                feedback:
                    'Il segnale di pietra indica il passo oltre le nuvole.',
                x: .56,
                y: .46,
                bounds: PropBounds(.38, .09, .69, .58)),
            HabitatObjectDefinition(
                id: 'condor-feather',
                label: 'piuma del condor',
                icon: '🪶',
                feedback: 'Una piuma del condor danza nell’aria rarefatta.',
                x: .77,
                y: .78,
                bounds: PropBounds(.59, .26, .99, .94)),
          ],
        HabitatKind.parisTerrace => const [
            HabitatObjectDefinition(
                id: 'terrace-cafe',
                label: 'tavolino del caffè',
                icon: '🥐',
                feedback: '{pet} annusa il tavolino: croissant, finalmente.',
                x: .18,
                y: .75,
                bounds: PropBounds(.02, .31, .49, .96)),
            HabitatObjectDefinition(
                id: 'rooftop-telescope',
                label: 'telescopio sul tetto',
                icon: '🔭',
                feedback:
                    'Nel telescopio {pet} vede una luce accendersi dall’altra riva.',
                x: .77,
                y: .62,
                bounds: PropBounds(.61, .02, .98, .97)),
            HabitatObjectDefinition(
                id: 'paris-pigeon',
                label: 'piccione viaggiatore',
                icon: '🕊️',
                feedback:
                    'Il piccione viaggiatore affida a {pet} un messaggio minuscolo.',
                x: .56,
                y: .47,
                bounds: PropBounds(.45, .11, .62, .41)),
          ],
      };
}

extension HabitatAssets on HabitatKind {
  /// Every habitat ships one authored bitmap per moment of the day.
  String backgroundAsset(DayPhase phase) =>
      'assets/32bit/habitats/hd2d/$assetKey/${phase.assetKey}.png';

  String get propsAsset => 'assets/32bit/objects/$assetKey.png';
}

extension HabitatKindCopy on HabitatKind {
  String get assetKey => switch (this) {
        HabitatKind.forest => 'forest',
        HabitatKind.meadow => 'meadow',
        HabitatKind.dunes => 'dunes',
        HabitatKind.city => 'city',
        HabitatKind.mediterranean => 'mediterranean',
        HabitatKind.alpineVillage => 'alpine-village',
        HabitatKind.millKitchen => 'mill-kitchen',
        HabitatKind.cliffCastle => 'cliff-castle',
        HabitatKind.hellenicSanctuary => 'hellenic-sanctuary',
        HabitatKind.moonlitFair => 'moonlit-fair',
        HabitatKind.londonRiverside => 'london-riverside',
        HabitatKind.tuscanVineyard => 'tuscan-vineyard',
        HabitatKind.andeanCitadel => 'andean-citadel',
        HabitatKind.parisTerrace => 'paris-terrace',
      };

  String get title => switch (this) {
        HabitatKind.forest => 'Bosco viola',
        HabitatKind.meadow => 'Prato dei fiori',
        HabitatKind.dunes => 'Dune dorate',
        HabitatKind.city => 'Tetto cittadino',
        HabitatKind.mediterranean => 'Campagna mediterranea',
        HabitatKind.alpineVillage => 'Villaggio d’aurora',
        HabitatKind.millKitchen => 'Cucina del mulino',
        HabitatKind.cliffCastle => 'Castello sul dirupo',
        HabitatKind.hellenicSanctuary => 'Santuario ellenico',
        HabitatKind.moonlitFair => 'Luna park incantato',
        HabitatKind.londonRiverside => 'Lungofiume londinese',
        HabitatKind.tuscanVineyard => 'Vigneti toscani',
        HabitatKind.andeanCitadel => 'Cittadella tra le nuvole',
        HabitatKind.parisTerrace => 'Terrazza parigina',
      };

  String get subtitle => switch (this) {
        HabitatKind.forest => 'Tra felci, lucciole e pietre umide',
        HabitatKind.meadow => 'Fiori alti, api curiose e vento',
        HabitatKind.dunes => 'Sabbia calda, conchiglie e miraggi',
        HabitatKind.city => 'Un piccolo rifugio sopra la città',
        HabitatKind.mediterranean => 'Ulivi, pietra calda e cicale',
        HabitatKind.alpineVillage => 'Neve, legno caldo e cielo polare',
        HabitatKind.millKitchen => 'Erbe appese, forno acceso e grano al vento',
        HabitatKind.cliffCastle => 'Pietra antica, ponti e mercanti',
        HabitatKind.hellenicSanctuary => 'Marmo, ulivi e sole sul sentiero',
        HabitatKind.moonlitFair => 'Giostre di legno e lampadine calde',
        HabitatKind.londonRiverside => 'Fiume, ferro battuto e nebbia chiara',
        HabitatKind.tuscanVineyard => 'Filari dorati e cipressi al tramonto',
        HabitatKind.andeanCitadel => 'Terrazze di pietra e nebbia luminosa',
        HabitatKind.parisTerrace => 'Tetti, fiume e ferro contro il cielo',
      };

  String get icon => switch (this) {
        HabitatKind.forest => '🌲',
        HabitatKind.meadow => '🌼',
        HabitatKind.dunes => '🏜️',
        HabitatKind.city => '🌆',
        HabitatKind.mediterranean => '🫒',
        HabitatKind.alpineVillage => '🏔️',
        HabitatKind.millKitchen => '🍲',
        HabitatKind.cliffCastle => '🏰',
        HabitatKind.hellenicSanctuary => '🏛️',
        HabitatKind.moonlitFair => '🎠',
        HabitatKind.londonRiverside => '🎡',
        HabitatKind.tuscanVineyard => '🍇',
        HabitatKind.andeanCitadel => '⛰️',
        HabitatKind.parisTerrace => '🗼',
      };
}

enum DayPhase { dawn, morning, noon, afternoon, sunset, night }

extension DayPhaseCopy on DayPhase {
  String get label => switch (this) {
        DayPhase.dawn => 'Alba locale',
        DayPhase.morning => 'Mattina locale',
        DayPhase.noon => 'Mezzogiorno locale',
        DayPhase.afternoon => 'Pomeriggio locale',
        DayPhase.sunset => 'Tramonto locale',
        DayPhase.night => 'Notte locale',
      };

  String get icon => switch (this) {
        DayPhase.dawn => '🌤',
        DayPhase.morning => '🌱',
        DayPhase.noon => '☀️',
        DayPhase.afternoon => '🌞',
        DayPhase.sunset => '🌇',
        DayPhase.night => '🌙',
      };

  String get assetKey => switch (this) {
        DayPhase.dawn => 'dawn',
        DayPhase.morning => 'morning',
        DayPhase.noon => 'noon',
        DayPhase.afternoon => 'afternoon',
        DayPhase.sunset => 'sunset',
        DayPhase.night => 'night',
      };
}

enum WeatherKind { clear, rain, storm, snow, fog, heatWave }

extension WeatherKindCopy on WeatherKind {
  /// Clear skies and fog are static: the scene stops ticking while idle.
  bool get isAnimated => switch (this) {
        WeatherKind.clear || WeatherKind.fog => false,
        _ => true,
      };

  String get label => switch (this) {
        WeatherKind.clear => 'Cielo sereno',
        WeatherKind.rain => 'Pioggia gentile',
        WeatherKind.storm => 'Temporale',
        WeatherKind.snow => 'Neve lenta',
        WeatherKind.fog => 'Nebbia bassa',
        WeatherKind.heatWave => 'Calura dorata',
      };

  String get description => switch (this) {
        WeatherKind.clear => 'Luce pulita e ombre morbide',
        WeatherKind.rain => 'Riflessi freddi e gocce oblique',
        WeatherKind.storm => 'Nuvole profonde e lampi lontani',
        WeatherKind.snow => 'Fiocchi luminosi nell’aria quieta',
        WeatherKind.fog => 'Profondità velata e luce diffusa',
        WeatherKind.heatWave => 'Aria tremolante e bagliori caldi',
      };

  String get icon => switch (this) {
        WeatherKind.clear => '☀️',
        WeatherKind.rain => '🌧️',
        WeatherKind.storm => '⛈️',
        WeatherKind.snow => '❄️',
        WeatherKind.fog => '🌫️',
        WeatherKind.heatWave => '🌤️',
      };
}

enum EvolutionStage {
  egg,
  shellChick,
  chick,
  pullet,
  youngOstrich,
  matureOstrich,
  bitcoinOstrich,
}

extension EvolutionStageCopy on EvolutionStage {
  String get assetKey => switch (this) {
        EvolutionStage.egg => 'egg',
        EvolutionStage.shellChick => 'shell-chick',
        EvolutionStage.chick => 'chick',
        EvolutionStage.pullet => 'pullet',
        EvolutionStage.youngOstrich => 'young-ostrich',
        EvolutionStage.matureOstrich => 'mature-ostrich',
        EvolutionStage.bitcoinOstrich => 'bitcoin-ostrich',
      };

  /// Size of each stage relative to the adult: every sheet fills its cells,
  /// so an egg would otherwise be as tall as an ostrich.
  double get spriteScale => switch (this) {
        EvolutionStage.egg => .47,
        EvolutionStage.shellChick => .58,
        EvolutionStage.chick => .66,
        EvolutionStage.pullet => .80,
        _ => 1.0,
      };

  String get title => switch (this) {
        EvolutionStage.egg => 'Uovo',
        EvolutionStage.shellChick => 'Pulcino col guscio',
        EvolutionStage.chick => 'Pulcino',
        EvolutionStage.pullet => 'Polletto',
        EvolutionStage.youngOstrich => 'Piccolo struzzo',
        EvolutionStage.matureOstrich => 'Struzzo maturo',
        EvolutionStage.bitcoinOstrich => 'Struzzo leggenda',
      };

  String get shortTitle => switch (this) {
        EvolutionStage.egg => 'Uovo',
        EvolutionStage.shellChick => 'Guscio',
        EvolutionStage.chick => 'Pulcino',
        EvolutionStage.pullet => 'Polletto',
        EvolutionStage.youngOstrich => 'Piccolo',
        EvolutionStage.matureOstrich => 'Maturo',
        EvolutionStage.bitcoinOstrich => 'Legend',
      };

  int get capacity => switch (this) {
        EvolutionStage.egg => 100,
        EvolutionStage.shellChick => 150,
        EvolutionStage.chick => 200,
        EvolutionStage.pullet => 300,
        EvolutionStage.youngOstrich => 500,
        EvolutionStage.matureOstrich => 700,
        EvolutionStage.bitcoinOstrich => 1500,
      };

  String get hint => switch (this) {
        EvolutionStage.egg => 'Ogni segnale dal tuo mondo scalda il guscio.',
        EvolutionStage.shellChick =>
          'Spunta un ciuffo, ma il guscio è ancora di moda.',
        EvolutionStage.chick => 'Ora annusa tutto quello che trova.',
        EvolutionStage.pullet =>
          'Le zampe crescono più in fretta della sicurezza.',
        EvolutionStage.youngOstrich => 'Piccolo, curioso e già molto teatrale.',
        EvolutionStage.matureOstrich => 'Ha trovato il suo passo nel mondo.',
        EvolutionStage.bitcoinOstrich =>
          'Occhiali tamarri, catena d’oro e nessun rimpianto.',
      };
}

class EvolutionProgress {
  factory EvolutionProgress(int totalXp) {
    var remaining = math.max(0, totalXp);
    for (final stage in EvolutionStage.values) {
      if (remaining < stage.capacity ||
          stage == EvolutionStage.bitcoinOstrich) {
        return EvolutionProgress._(totalXp, stage, remaining);
      }
      remaining -= stage.capacity;
    }
    throw StateError('unreachable: the last stage absorbs all XP');
  }

  const EvolutionProgress._(this.totalXp, this.stage, this.xpInStage);

  final int totalXp;
  final EvolutionStage stage;
  final int xpInStage;

  int get currentCapacity => stage.capacity;
  double get value => (xpInStage / currentCapacity).clamp(0.0, 1.0);
  String get progressText => '$xpInStage / $currentCapacity XP';
}
