# Piano di migrazione

| Milestone | Stato |
| --- | --- |
| 0. Audit | Completata sul commit `7409a03`. Inventario riproducibile, baseline statico, revisione delle tavole, art bible e contratti. Prima misura dinamica desktop disponibile. |
| 1. Foundation | Implementati buffer, seed, rampe, materiali, codec, cache, manifest, packing, test e Studio locale iniziale. Interfaccia di authoring ancora in evoluzione. |
| 2. Struzzo adulto | Rig Blender, dodici clip, prove di risoluzione e confronto visivo. Rimangono rifiniture di espressione, profilo e falcata, e controlli animazione più ampi. |
| 3. Bosco | Generatori distinti di terreno, alberi e tre props con ancore, ombre, livelli e cappe di neve. Prima scena integrata. Profondità, vegetazione e luce richiedono ulteriore confronto alla scala del telefono. |
| 4. Integrazione | Prima scena disponibile con flag. Moto, interazioni, pioggia, neve e clock esistente usano gli stessi dati Flutter. Aggiunte ownership e lazy loading limitati allo slice, validati su cambi rapidi. |
| 5. Validazione | In corso. Test e build passano sullo slice, profilo desktop e ispezione visiva eseguiti. Restano il benchmark sul dispositivo e la validazione visiva e prestazionale prima del cutover. |
| 6. Espansione | Aperta. Uovo e schiusa, sei stadi oltre all'adulto, tredici habitat oltre al bosco, altri 39 oggetti, effetti e animazioni mancanti. |
| 7. Cutover | Aperta. I riferimenti restano preservati e le risorse legacy ancora necessarie restano nel bundle. |

## Sequenza per proseguire

Confrontare il bosco e il rig adulto nello stesso profilo su Android, con particolare attenzione a neve e temporale in landscape e all'alto contrasto dei riferimenti. Rifinire la silhouette del becco, la varietà del sottobosco e il volume delle chiome. Usare le nuove catture come approvazione per l'espansione, a partire da uovo e schiusa con le soglie dello stadio corrente. Per ogni habitat successivo, partire dalla sua composizione documentata e ripetere verifica di ritaglio, interazioni, memoria e fedeltà prima di togliere il relativo fallback.

Il codice del gameplay continua a possedere eventi Nostr, progressione, movimento e interazioni. Il motore grafico usa gli ID e le coordinate esistenti. Prima del cutover occorrono tutte le parità funzionali della missione e la rimozione dei riferimenti ImageGen dal manifest Flutter di produzione.
