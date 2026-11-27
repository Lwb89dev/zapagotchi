# Piano di migrazione

| Milestone | Stato e criterio per avanzare |
| --- | --- |
| 0. Audit | Inventario, baseline statico, revisione delle tavole, art bible e contratti disponibili. Restano le misure profile e Android. |
| 1. Foundation | Implementare buffer, seed, rampe, materiali, codec, cache, manifest, packing, test e studio di base. |
| 2. Struzzo adulto | Rig e sequenze idle, walk/run, sleep, peck. Ispezionare pose, appoggi, tagli e prove di risoluzione prima di produrre gli altri stadi. |
| 3. Bosco | Radura, grande albero, sentiero, tre props ancorati, composizione separabile e luce. Confrontare le texture nel formato portrait e landscape prima di duplicare il sistema. |
| 4. Integrazione | Scena Flutter selezionabile internamente. Combinare pet, habitat e interazioni sullo stesso stato applicativo. Verificare asset residency, applicazione in background, meteo e cambi rapidi. |
| 5. Validazione | Confronti a parità di scena, benchmark profile/release, regressioni grafiche e compatibilità con i test. |
| 6. Espansione | Uovo e schiusa, tutte le evoluzioni, le animazioni, tutti gli habitat, 42 oggetti e gli effetti. Validazione per ogni categoria. |
| 7. Cutover | Escludere risorse AI dalla distribuzione, preservare gli originali nelle directory di riferimento, verificare bundle, funzionalità e test. |

Il ramo di lavoro è `feature/procedural-art-engine`. Art e stato del gioco migrano attraverso l'interfaccia di rendering. Eventi Nostr, progressione, movimento, catalogo e interazioni restano sotto la responsabilità del codice Flutter attuale. Il cutover è subordinato alle verifiche visive e funzionali, incluse le comparazioni riproducibili.
