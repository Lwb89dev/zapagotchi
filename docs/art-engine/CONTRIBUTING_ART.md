# Contribuire alla direzione artistica

1. Collega alla modifica le tavole rilevanti dal repository, poi leggi le sezioni corrispondenti dell'[art bible](ART_BIBLE.md).
2. Cambia sorgente o configurazione e rigenera il set specifico con `--out`. Conserva i seed e il confronto prima/dopo. I riferimenti originali si usano localmente.
3. Apri i provini o lo Studio. Per i personaggi controlla inizio, fine e contatti per ogni clip. Per i props apri le geometrie di contatto e confronta portrait e landscape.
4. Esegui type check, test Node, validazione del manifest e suite Flutter. Usa `art:publish-flutter` solo per artefatti candidati allo slice. Aggiungi i file del manifesto e le texture versionate allo stesso commit del consumatore.
5. Aggiorna [Visual QA](VISUAL_QA_REPORT.md) e le misure per i cambiamenti rilevanti. Spiega backend, seed e risoluzioni. Se usi le mappe locali del materiale nello Studio, ispeziona anche l'aspetto sotto la luce finale dell'habitat.

La compatibilità visiva richiede almeno un confronto alla scala reale. I dati di gameplay restano in Flutter. Le cartelle `art-engine/output/`, cache e preview rimangono escluse dalla distribuzione.
