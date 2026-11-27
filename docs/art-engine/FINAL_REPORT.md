# Stato della consegna

Il ramo `feature/procedural-art-engine` contiene l'audit, il compilatore deterministico e un primo slice funzionante. Il personaggio adulto viene ricostruito con un rig Blender, 12 clip e esportazione su atlanti lossless. Il bosco e i suoi tre oggetti sono ricostruiti a partire da codice. Il compositor sperimentale usa le corsie, le interazioni, l'evoluzione, gli eventi e il meteo esistenti. Condivide il test A/B con il runtime legacy ed è accessibile tramite `--dart-define=ZAE_EXPERIMENTAL=true`.

Il default rimane legacy durante la migrazione. La pipeline usa Node e Blender solo per lo sviluppo. Il riferimento originale di ogni asset resta nel repository e l'app consuma copie compilate degli asset sperimentali. La licenza del repository è invariata. Nel baseline i progressi vivono in memoria e non ci sono salvataggi persistenti da convertire.

## Verifiche e limite della consegna

- Audit completo di 400 file immagine tracciati e visione delle tavole per tutti i 14 habitat e i 7 stadi.
- Type check TypeScript e analisi statica Flutter. Passano 6 test Node e 48 Flutter, inclusi cache, atlas, manifest, ancore, golden RGBA, hit test, Nostr e progressione.
- Build Linux release e APK Android ARM64 riuscite. L'APK include il flag sperimentale e tutti i file ZAE approvati per lo slice. Nessun dispositivo ADB era collegato.
- Confronti PNG e GIF prodotti dal compilatore. Le catture hanno guidato correzioni a silhouette, tagli delle pose, radura, appoggio del tronco e cappe di neve.
- Benchmark di avvio della scena, cambi habitat, RSS, frame time e GC in Linux profile. Il profilo mantiene il renderer nuovo dietro il flag in presenza dei riscontri aperti su meteo e resume.
- Due generazioni indipendenti dei 73 artefatti hanno prodotto gli stessi hash con Blender CPU e il lockfile verificati. Pubblicare nuovamente lo slice ha lasciato invariati i file del bundle.
- CI rapida configurata per generazione ridotta con cache, golden, test e build desktop. I passaggi equivalenti sono stati eseguiti localmente.

La Definition of Done complessiva rimane aperta. Occorre rifinire e validare la prima scena prima di espandere alle altre tredici ambientazioni, ai sei stadi rimanenti, ai trentanove oggetti e agli effetti legacy. I generatori dell'acqua, l'illuminazione avanzata, i profili grafici, i controlli completi dello Studio e i test su dispositivo sono ancora parziali o assenti. Il bundle continua a includere risorse AI richieste dal renderer legacy.

[Audit](ASSET_AUDIT.md) · [Architettura](ARCHITECTURE.md) · [Migrazione](MIGRATION_PLAN.md) · [Visual QA](VISUAL_QA_REPORT.md) · [Benchmark](PERFORMANCE_REPORT.md)
