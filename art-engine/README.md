# Zapagotchi Art Engine

ZAE genera da TypeScript i sette stadi di Zapagotchi, con quattordici clip per stadio, e il bosco con i suoi tre oggetti. Flutter carica gli atlanti e riproduce i frame secondo le durate del manifest. Il precedente rig adulto in Blender è disponibile per il confronto con `--rig blender`.

## Setup e comandi

- Node.js 22.18+ con npm. La build di riferimento ha usato Node 26.12.0.
- Blender 4.5.x LTS è opzionale per il confronto con il vecchio rig adulto. I render di riferimento usano 4.5.11 e Cycles CPU a sei thread. Si può usare la wheel `bpy==4.5.11` in CPython 3.11 come alternativa al binario.
- Il solo audit legacy richiede Python con Pillow. La CI rapida lavora su Node e sui codec nativi distribuiti da Sharp. Il lockfile è la fonte per le dipendenze transitive. La configurazione npm usa il precompilato di Sharp per evitare un build C++ locale dove i binari precompilati sono disponibili.
- Flutter 3.47.9 è la versione verificata per il runtime.

```sh
cd art-engine
npm ci
npm run check
npm test
npm run art:generate -- --quick                 # bosco, props e materiale moss
npm run art:generate                            # personaggio, bosco e materiali
npm run art:validate
npm run art:preview -- --serve
npm run art:benchmark -- --quick
```

Dopo il setup, generazione, test, Studio e compilazione Flutter utilizzano file locali. `npm ci --offline` può reinstallare con cache npm popolata. Lo Studio ascolta su `127.0.0.1:8147`. Il suo browser usa il manifest per selezionare clip o materiali e può mostrare frame, pivot, zoom sincronizzato, overlay e ancore.

```sh
npm run art:generate -- --habitat forest --seed 21000000 --out output/forest
npm run art:character -- --stage young-ostrich --animation walk --out output/walk
npm run art:animations -- --direction west --out output/west
npm run art:props
npm run art:materials
npm run art:atlas -- --stage egg --animation idle --atlas-limit 1024
npm run art:preview -- --out output/walk
npm run art:clean
```

I selettori risolvono ricette esistenti. Ogni comando di generazione pubblica un manifest per il proprio set. Usa `--out` per conservare affiancati i manifest di varianti diverse. Gli artefatti con hash di contenuto e la cache restano sotto `output/`, esclusa da Git. La cache invalida le ricette in base a codice, configurazione, backend e dipendenze. `--no-cache` forza la rigenerazione. `art:clean` rimuove solo `art-engine/output`.

Per il download separato di Cycles in un ambiente Python:

```sh
python3.11 -m venv /tmp/zae-bpy
/tmp/zae-bpy/bin/pip install bpy==4.5.11
ZAE_BPY_PYTHON=/tmp/zae-bpy/bin/python npm run art:character -- --rig blender --out output/blender
```

Con il binario standard si può impostare `BLENDER` sul suo percorso. `--device` seleziona CPU, CUDA, OPTIX, HIP, ONEAPI o METAL quando il backend lo supporta. I pixel di riferimento riguardano Blender 4.5.11 CPU e il lockfile corrente. CPU e GPU possono differire per campionamento e calcolo floating-point.

## Bundle Flutter

```sh
npm run art:generate
npm run art:publish-flutter
cd ..
flutter test
flutter run -d linux --dart-define=ZAE_EXPERIMENTAL=true
```

Il publisher valida e copia il bundle in `assets/zae/` per le piattaforme Flutter diverse da Android. Android disegna il personaggio e gli habitat direttamente dal [renderer JavaScript](../android/app/src/main/assets/scene/). Sulle altre piattaforme `ZAE_EXPERIMENTAL` attiva il bosco procedurale e `ZAE_PIXEL_RIG=false` riattiva gli sprite originali per il confronto. Lo Studio mostra un selettore per le singole clip e la tavola originale dello stadio.

Le istruzioni per contribuire e lo stato delle milestone sono in [docs/art-engine](../docs/art-engine/).
