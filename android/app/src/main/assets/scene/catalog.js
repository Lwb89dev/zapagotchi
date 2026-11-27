/**
 * Each landscape has four walkable depth levels. The scenery, obstacles,
 * object seats and connectors share the same world coordinates.
 */
const prop = (id, kind, x, lane, clip, effect, size = 1) =>
  ({ id, kind, x, lane, clip, effect, size });
const set = (name, x, y, size, look) => ({ name, x, y, size, look });
const lane = (y, left, right, bend = 0) => ({ y, left, right, bend });

export const habitats = {
  forest: {
    horizon: .48, theme: 'woodland', seed: 1381, floor: 'forest',
    sky: ['#262441','#635680','#b9a7ca'], ground: ['#5a543a','#7c6b44','#bda66a','#dfc78e'],
    lanes: [lane(.585,.24,.80,.045),lane(.685,.18,.85,.025),lane(.785,.10,.91,.018),lane(.897,.055,.94,.012)],
    links: [[.44,.64],[.35,.65],[.39,.64,.78]],
    rear: [set('forest',.5,.55,1.22,'violet'),set('tree',.145,.614,1.64,'violet'),
      set('tree',.94,.568,1.10,'forest'),set('tree',.75,.51,.68,'violet')],
    front: [set('shrubs',.04,.89,.92,'violet'),set('shrubs',.96,.95,1,'violet')],
    props: [
      prop('mushroom-ring','mushrooms',.17,2,'sniff','spores',.91),
      prop('hollow-log','log',.70,1,'foot-touch','knock',.90),
      prop('forest-crystal','crystal',.83,3,'wing-touch','glint',.93),
    ],
  },
  meadow: {
    horizon: .43, theme: 'hills', seed: 2579, floor: 'grass',
    sky: ['#348dd3','#75c8ea','#e4f6e9'], ground: ['#4c761d','#76a42c','#a9c85a','#d0d67b'],
    lanes: [lane(.53,.22,.78,.033),lane(.65,.15,.85,.020),lane(.77,.08,.91,.025),lane(.888,.05,.95,.012)],
    links: [[.36,.63],[.32,.56,.72],[.30,.63]],
    rear: [set('tree',.05,.55,1.22,'oak'),set('tree',.92,.53,1.13,'oak'),
      set('orchard',.54,.465,.64,'distant')],
    front: [set('flowers',.045,.88,1.23,'meadow'),set('flowers',.96,.94,1.14,'meadow')],
    props: [
      prop('sunflower','sunflower',.14,2,'sniff','petals',.97),
      prop('wild-hive','hive',.71,0,'wing-touch','bees',.97),
      prop('meadow-kite','kite',.83,3,'foot-touch','kite',.89),
    ],
  },
  dunes: {
    horizon: .39, theme: 'desert', seed: 4812, floor: 'sand',
    sky: ['#258fcf','#7dcde6','#f0dfad'], ground: ['#b78949','#c79949','#e1b963','#f5d588'],
    lanes: [lane(.50,.20,.81,-.029),lane(.625,.12,.907,-.025),lane(.758,.05,.95,-.017),lane(.89,.04,.96,.019)],
    links: [[.32,.61],[.32,.55,.82],[.26,.56,.74]],
    rear: [set('badlands',.5,.47,1,'sand'),set('outcrop',.055,.584,.86,'sand'),
      set('outcrop',.92,.56,.69,'sand')],
    front: [set('outcrop',.035,.961,.83,'sand'),set('outcrop',.96,.922,.67,'sand')],
    props: [
      prop('desert-oasis','oasis',.19,2,'sniff','ripple',1.17),
      prop('sand-fossil','fossil',.69,1,'peck','sand',1.09),
      prop('scarab-beacon','scarab',.82,3,'foot-touch','scuttle',.88),
    ],
  },
  city: {
    horizon: .46, theme: 'city', seed: 6121, floor: 'terracotta',
    sky: ['#4a9ed7','#84caed','#e8edf1'], ground: ['#8e7763','#ba9274','#d8b197','#f0cdad'],
    lanes: [lane(.595,.235,.785,.004),lane(.694,.155,.855,.009),lane(.79,.075,.925,.008),lane(.891,.04,.96,.003)],
    links: [[.38,.61],[.35,.62],[.30,.63,.76]],
    rear: [set('town',.5,.54,1.11,'tuscan'),set('parapet',.5,.57,1,'ochre'),
      set('house',.95,.61,1.28,'terracotta'),set('planters',.15,.63,.60,'terrace')],
    front: [set('planters',.055,.93,1.05,'terrace'),set('planters',.97,.92,.85,'terrace')],
    props: [
      prop('rooftop-garden','planter',.17,2,'sniff','leaves',.99),
      prop('radio-antenna','radio',.68,0,'wing-touch','radio',.98),
      prop('rooftop-pigeon','pigeon',.79,3,'peck','pigeon',.88),
    ],
  },
  mediterranean: {
    horizon: .42, theme: 'hills', seed: 8543, floor: 'clay',
    sky: ['#3787bb','#9cd3dd','#f4e5c5'], ground: ['#927a4a','#b99153','#c5a564','#deb980'],
    lanes: [lane(.575,.24,.80,.023),lane(.68,.16,.858,.009),lane(.785,.07,.934,.021),lane(.892,.04,.96,.005)],
    links: [[.44,.66],[.38,.65],[.32,.59,.80]],
    rear: [set('orchard',.56,.54,.70,'olive'),set('stonewall',.48,.557,.95,'olive'),
      set('tree',.065,.617,1.40,'olive'),set('tree',.95,.558,1.02,'olive')],
    front: [set('shrubs',.03,.90,1.05,'olive'),set('outcrop',.97,.962,.82,'limestone')],
    props: [
      prop('ceramic-amphora','amphora',.15,2,'foot-touch','chime',.92),
      prop('grape-trellis','trellis',.71,0,'wing-touch','leaves',1.04),
      prop('cicada-stone','cicada',.83,3,'sniff','chirp',.84),
    ],
  },
  'alpine-village': {
    horizon: .41, theme: 'alps', seed: 7304, floor: 'snowstone',
    sky: ['#247dbb','#7abadc','#d1e2ea'], ground: ['#99a9b3','#b9b9ad','#ced0c6','#f0f1e6'],
    lanes: [lane(.58,.25,.81,-.015),lane(.682,.16,.86,.005),lane(.787,.075,.925,.004),lane(.891,.045,.95,.002)],
    links: [[.45,.63],[.32,.60],[.32,.60,.78]],
    rear: [set('pine-line',.5,.52,.91,'snow'),set('house',.28,.526,.51,'alpine'),
      set('house',.81,.531,.55,'alpine'),set('chapel',.59,.555,.91,'alpine'),
      set('house',.092,.63,1.17,'alpine'),set('house',.935,.618,1.12,'alpine')],
    front: [set('pine',.03,.886,.72,'snow'),set('pine',.98,.963,.82,'snow')],
    props: [
      prop('snow-figure','snowman',.18,2,'wing-touch','snow',1.03),
      prop('chalet-sign','sign',.69,0,'foot-touch','knock',.84),
      prop('eagle-feather','feather',.80,3,'sniff','feather',.84),
    ],
  },
  'mill-kitchen': {
    horizon: .51, theme: 'interior', seed: 4845, floor: 'wood',
    sky: ['#382735','#614739','#b07f4a'], ground: ['#684630','#90613d','#b68550','#d5a568'],
    lanes: [lane(.625,.225,.795,0),lane(.712,.145,.855,0),lane(.805,.07,.939,0),lane(.897,.04,.96,0)],
    links: [[.40,.60],[.35,.61],[.30,.58,.72]],
    rear: [set('kitchen',.5,.61,1,'mill')],
    front: [set('jars',.03,.94,.83,'copper'),set('jars',.975,.935,.86,'clay')],
    props: [
      prop('bread-oven','oven',.23,0,'wing-touch','ember',1.11),
      prop('flour-sack','flour',.81,2,'foot-touch','flour',.98),
      prop('hanging-herbs','herbs',.71,0,'sniff','leaves',1),
    ],
  },
  'cliff-castle': {
    horizon: .47, theme: 'alps', seed: 6406, floor: 'castle',
    sky: ['#398bc1','#7bc1df','#d9e8e5'], ground: ['#8e8773','#ad9d78','#d3bd92','#e6cf9c'],
    lanes: [lane(.622,.30,.79,.014),lane(.714,.18,.88,.014),lane(.809,.09,.927,.016),lane(.904,.06,.949,.006)],
    links: [[.45,.66],[.38,.63],[.32,.60,.76]],
    rear: [set('bridge',.46,.54,1,'castle'),set('castle',.86,.545,1.37,'pale'),
      set('fortwall',.46,.60,1,'pale'),set('market',.12,.678,.89,'blue')],
    front: [set('fortwall',.01,.961,.42,'pale'),set('jars',.955,.93,.78,'clay')],
    props: [
      prop('castle-shield','shield',.21,1,'foot-touch','chime',.99),
      prop('castle-chest','chest',.82,2,'wing-touch','chest',1.06),
      prop('castle-banner','banner',.71,0,'wing-touch','flag',1.04),
    ],
  },
  'hellenic-sanctuary': {
    horizon: .48, theme: 'coast', seed: 3946, floor: 'marble',
    sky: ['#439ccc','#9bd3e7','#e9e6ce'], ground: ['#8c9263','#aeac83','#c9c6a1','#f1e0b5'],
    lanes: [lane(.585,.29,.795,.019),lane(.693,.19,.86,.012),lane(.793,.095,.932,.010),lane(.901,.05,.949,.004)],
    links: [[.58,.67],[.45,.63],[.34,.59,.76]],
    rear: [set('temple',.76,.528,1.32,'ivory'),set('cypress',.105,.635,.96,'olive'),
      set('cypress',.93,.588,.85,'olive'),set('stonewall',.45,.568,.79,'limestone')],
    front: [set('flowers',.035,.933,.91,'blue'),set('shrubs',.95,.96,.91,'olive')],
    props: [
      prop('broken-column','column',.20,1,'wing-touch','dust',.98),
      prop('mosaic-fragment','mosaic',.76,2,'peck','glint',.95),
      prop('laurel-wreath','laurel',.78,0,'sniff','leaves',.95),
    ],
  },
  'moonlit-fair': {
    horizon: .43, theme: 'fair', seed: 9154, floor: 'fair',
    sky: ['#438fd0','#72bfdf','#ede7cc'], ground: ['#8e745c','#b99872','#d1b786','#ecd3a3'],
    lanes: [lane(.576,.26,.77,.010),lane(.683,.18,.862,.026),lane(.788,.13,.90,.018),lane(.886,.105,.919,.010)],
    links: [[.42,.59],[.36,.60,.72],[.37,.60]],
    rear: [set('wheel',.24,.548,1.24,'fair'),set('coaster',.70,.50,1.16,'fair'),
      set('railing',.5,.554,1,'brass'),set('roundabout',.97,.68,1.06,'fair')],
    front: [set('planters',.048,.93,.83,'fair'),set('planters',.967,.951,.95,'fair')],
    props: [
      prop('wooden-carousel','carousel',.20,2,'wing-touch','spin',1.04),
      prop('ticket-booth','booth',.66,0,'foot-touch','tickets',.92),
      prop('star-balloon','balloon',.81,3,'sniff','balloon',.94),
    ],
  },
  'london-riverside': {
    horizon: .48, theme: 'river', seed: 2137, floor: 'slate',
    sky: ['#438fbf','#8ac4e5','#e1e9e1'], ground: ['#737b83','#8e949b','#a6aba8','#c7c9c3'],
    lanes: [lane(.603,.21,.711,.015),lane(.699,.135,.799,.011),lane(.801,.072,.875,.009),lane(.905,.040,.947,.004)],
    links: [[.34,.55],[.31,.60],[.32,.58,.73]],
    rear: [set('town',.55,.475,.87,'london'),set('clocktower',.27,.477,1.15,'london'),
      set('bridge',.66,.538,.83,'london'),set('railing',.53,.595,.93,'iron'),
      set('lamps',.55,.642,1,'iron'),set('tree',.035,.601,.90,'oak')],
    front: [set('planters',.043,.941,.89,'terrace'),set('lamp',.98,.929,1.01,'iron')],
    props: [
      prop('river-boat','boat',.63,0,'wing-touch','ripple',1.02),
      prop('riverside-teacup','teacup',.17,2,'sniff','steam',.91),
      prop('bridge-bell','bell',.77,2,'foot-touch','chime',.97),
    ],
  },
  'tuscan-vineyard': {
    horizon: .44, theme: 'hills', seed: 5612, floor: 'vineyard',
    sky: ['#3f9dca','#89cee5','#deedd5'], ground: ['#6e8735','#92a549','#acb850','#c3c781'],
    lanes: [lane(.576,.255,.81,.023),lane(.677,.167,.855,.018),lane(.777,.075,.928,.014),lane(.895,.049,.948,.012)],
    links: [[.43,.63],[.36,.63,.74],[.34,.58,.72]],
    rear: [set('vineyards',.57,.558,1.25,'vine'),set('house',.205,.523,.79,'terracotta'),
      set('cypress',.12,.58,.94,'olive'),set('cypress',.87,.562,.82,'olive')],
    front: [set('flowers',.03,.96,1,'red'),set('flowers',.962,.956,1,'blue')],
    props: [
      prop('grape-crate','grapes',.18,2,'peck','grapes',.89),
      prop('vineyard-scarecrow','scarecrow',.68,0,'wing-touch','flag',1.05),
      prop('vineyard-well','well',.81,3,'foot-touch','ripple',.99),
    ],
  },
  'andean-citadel': {
    horizon: .47, theme: 'andes', seed: 3483, floor: 'andes',
    sky: ['#338aca','#8fc7dc','#d9e7dd'], ground: ['#728044','#9a9d55','#acb85d','#c5c779'],
    lanes: [lane(.59,.28,.793,.011),lane(.699,.20,.852,.009),lane(.797,.11,.888,.010),lane(.896,.087,.924,.006)],
    links: [[.58,.68],[.44,.64],[.36,.60,.74]],
    rear: [set('terraces',.70,.559,1.25,'andes'),set('terraces',.19,.557,.80,'andes'),
      set('gatehouse',.77,.43,1.03,'andes'),set('stonewall',.52,.585,.82,'andes')],
    front: [set('shrubs',.04,.95,1.04,'forest'),set('outcrop',.966,.942,.89,'andes')],
    props: [
      prop('woven-quipu','quipu',.23,1,'wing-touch','quipu',.91),
      prop('stone-marker','stone-marker',.77,2,'peck','dust',1.04),
      prop('condor-feather','condor-feather',.81,3,'sniff','feather',.91),
    ],
  },
  'paris-terrace': {
    horizon: .45, theme: 'river', seed: 6241, floor: 'paris',
    sky: ['#4da6dd','#9dd5e8','#f0e7dc'], ground: ['#8b8474','#c0aa8d','#d9bea0','#f1d8b3'],
    lanes: [lane(.594,.279,.795,.014),lane(.693,.19,.849,.012),lane(.791,.091,.927,.011),lane(.895,.045,.953,.006)],
    links: [[.41,.61],[.34,.59,.75],[.33,.60]],
    rear: [set('town',.5,.48,1.01,'paris'),set('eiffel',.66,.493,1.15,'paris'),
      set('railing',.52,.57,.95,'paris'),set('house',.061,.65,1.07,'paris')],
    front: [set('planters',.036,.935,.98,'terrace'),set('planters',.963,.935,.99,'terrace')],
    props: [
      prop('terrace-cafe','cafe',.168,2,'sniff','steam',1.04),
      prop('rooftop-telescope','telescope',.70,0,'wing-touch','telescope',.98),
      prop('paris-pigeon','pigeon',.83,3,'peck','pigeon',.87),
    ],
  },
};

export function laneY(scene, depth, x) {
  const row = scene.lanes[depth];
  return row.y + row.bend * (4 * (x - .5) ** 2 - .28);
}
