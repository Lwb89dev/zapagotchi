# Performance del primo slice

## Build e memoria teorica

| Misura | Legacy | ZAE |
| --- | ---: | ---: |
| Un fondale diurno del bosco, overlay e set dello struzzo adulto, byte immagine | 10.400.838 | 362.336 |
| Stessa scena, memoria delle bitmap decodificate RGBA | 37.739.844 B | 4.605.064 B |
| Effetti di teletrasporto e ninja, condivisi e identici nei due backend | 12.582.912 B | 12.582.912 B |

I numeri parziali includono i tre oggetti, il set adulto effettivo, le cappe e lo stesso fondale procedurale usato per tutte le fasi. Il set procedurale pesa 401.724 B con manifest. Lo slice può occupare circa 4,4 MiB RGBA e il totale diventa circa 16,4 MiB con gli effetti condivisi. Le misure sono stime per le bitmap attive, senza staging, framebuffer o copie GPU. Il bundle complessivo cresce durante l'affiancamento, perché deve includere entrambi i backend.

| Build release | Peso |
| --- | ---: |
| Linux baseline pulito `7409a03` | 349.381.809 B |
| Linux con entrambi i backend `d1d152a` | 349.817.950 B |
| APK Android ARM64 con flag sperimentale `d1d152a` | 343.416.529 B |

Il bundle Linux aggiornato contiene 325.334.662 B di arte. Sono stati verificati nell'APK i 17 file ZAE per 401.724 B decompressi. L'APK è stato compilato con la configurazione di firma già nel repository. La misurazione su Android riguarda il pacchetto, non la sua esecuzione.

## Compilatore offline

Su Arch Linux, Ryzen 9 8940HX, Node 26.12.0, Sharp 0.35.5 e Blender 4.5.11 CPU a sei thread, la generazione di tutto il set prima della cappa del pet ha impiegato 47,836 s a cache fredda e 25 ms con 72 cache hit. La cappa aggiunge una ricetta dipendente dall'idle. Due compilazioni a cache disabilitata del set finale hanno prodotto manifest identici e gli stessi hash dei 73 artefatti. Al terzo passaggio tutti e 73 sono stati recuperati dalla cache. I numeri valgono per il backend CPU misurato.

| Tela logica idle | Atlas | Occupancy | WebP lossless | Compilazione a freddo |
| ---: | --- | ---: | ---: | ---: |
| 64 | 173×150 | 83,1% | 7.406 B | 2,20 s |
| 96 | 254×220 | 88,0% | 14.044 B | 2,85 s |
| 128 | 249×387 | 91,0% | 22.862 B | 3,89 s |
| 192 | 369×570 | 93,6% | 42.200 B | 6,87 s |
| 256 | 489×758 | 94,9% | 65.318 B | 11,01 s |

Tutti gli atlanti del bundle sono più piccoli di 1024×1024. Una singola pagina più grande non offre un vantaggio di capienza per questi clip. Il layout raggruppa per clip e ti consente di escludere dal bundle quelle ancora dimostrative.

## Flutter/Linux profile

Flutter 3.47.9, Dart 3.13.7, Arch Linux su Ryzen 9 8940HX, schermo Xvfb e OpenGL software con Impeller. Le due sessioni landscape 1280×720 usano lo stesso binario e lo stesso stato iniziale. La vista portrait è 405×690 dentro la stessa finestra. I tempi sono `FrameTiming.totalSpan`, P50 / P95 / P99 in millisecondi. La colonna “oltre budget” conta i frame sopra 16,667 ms. La cadenza del movimento include brevi intervalli senza animazione tra le traversate.

| Scenario | Legacy ms | ZAE ms | FPS legacy / ZAE | Oltre budget legacy / ZAE |
| --- | --- | --- | --- | --- |
| Movimento landscape | 6,36 / 7,77 / 9,32 | 6,05 / 8,24 / 9,34 | 45 / 45 | 0 / 0 |
| Temporale landscape | 7,02 / 9,04 / 9,72 | 8,59 / 14,62 / 18,28 | 60 / 60 | 0 / 12 |
| Neve notturna landscape | 7,13 / 8,00 / 8,55 | 13,39 / 16,58 / 17,39 | 60 / 60 | 0 / 11 |
| Ripresa con neve landscape | 7,68 / 9,89 / 10,03 | 16,36 / 22,29 / 24,30 | 60,5 / 60 | 0 / 44 |
| Temporale portrait | — | 5,33 / 6,21 / 6,58 | — / 60,2 | — / 0 |
| Neve notturna portrait | — | 5,06 / 5,64 / 5,81 | — / 60 | — / 0 |

- Entrambi i backend landscape richiedono zero frame nella finestra di idle e durante la pausa misurata.
- Dall'ingresso Dart alla prima scena con tutte le immagini passano 167 ms legacy e 83 ms ZAE. L'RSS campionato in quel punto è 403.529.728 B e 334.917.632 B. La durata comprende la preparazione del target di test e la prima decodifica. Il tempo nativo OS → Dart resta fuori dalla misura.
- Le sei commutazioni habitat impiegano rispettivamente `[114, 16, 66, 17, 19, 16]` e `[61, 50, 65, 50, 17, 49]` ms. Il bosco è rilasciato quando si cambia habitat e deve essere ridecodificato al rientro. Il cache hit sul bosco legacy spiega i rientri più rapidi. RSS finale 503.595.008 B legacy e 456.253.440 B ZAE. Questi valori includono renderer e runtime Flutter.
- Il VM Service ha registrato 14 raccolte young e 2 old legacy in 34,87 s. Ha registrato 17 young e 1 old ZAE in 34,52 s nella vista landscape. Il trace non misura il numero totale delle allocazioni.

Le singole sessioni desktop mostrano maggiore costo per temporale, neve e resume in landscape. Il numero di frame sullo schermo Xvfb da solo non rende equivalente il frame time. Questi risultati, i rientri nel bosco e l'assenza di una misura su dispositivo impediscono di approvare il cutover prestazionale. Nessun FPS, RAM o consumo Android è stato misurato su un dispositivo fisico.

## Riproduzione

```sh
flutter build linux --profile -t tool/benchmark_art_scene.dart
build/linux/x64/profile/bundle/zapagotchi --capture=art-engine/output/review/runtime
build/linux/x64/profile/bundle/zapagotchi --procedural --capture=art-engine/output/review/runtime
build/linux/x64/profile/bundle/zapagotchi --procedural --portrait --capture=art-engine/output/review/runtime
```

Aggiungi `LIBGL_ALWAYS_SOFTWARE=1` e un display Xvfb per ripetere la configurazione software. Il target stampa una riga JSON per scenario e può acquisire foto dell'area di scena. [Dati delle sessioni](measurements/linux-profile.json)
