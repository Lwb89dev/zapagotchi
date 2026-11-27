# Audit della pipeline grafica

Baseline `7409a03` (Zapagotchi 0.2.0), unico commit disponibile localmente all'avvio. Il working tree era pulito prima di creare `feature/procedural-art-engine`.

| Utilizzo | File | Byte su disco |
| --- | ---: | ---: |
| Runtime Flutter | 128 | 324.932.938 |
| Runtime del prototipo Godot | 37 | 63.188.864 |
| Copie Godot senza un consumer attivo | 92 | 260.218.848 |
| Riferimenti artistici dal repository | 89 | 58.672.441 |
| Risorse artistiche superate | 9 | 12.618.604 |
| Branding e piattaforma | 45 | 9.024.102 |
| Totale | 400 | 728.655.797 |

133 gruppi hanno contenuto identico, con 134 copie oltre al primo esemplare per gruppo. L'inventario enumera le copie tramite SHA-256. La somma dei byte per hash unico è 404.771.612. Questi valori riguardano i file tracciati su disco, non gli oggetti compressi di Git.

## Riferimenti e percorsi indiretti

- `pubspec.yaml` include 84 fondali (14 × 6), 14 overlay, 28 fogli del personaggio (7 × 4) e 2 effetti. `test/scene_assets_test.dart` confronta l'asset manifest con i riferimenti risolti dagli enum e verifica dimensioni e sprite.
- `scene_model.dart` definisce sei fasi di luce selezionate dal menu, sei condizioni meteorologiche, quattro corsie per habitat e 42 oggetti con ID, ancoraggio, bounds di tap e feedback. La stessa geometria normalizzata dell'overlay mappa disegno, touch, arrivo e impatti del meteo. Le corsie limitano i punti di destinazione. La scena attuale non possiede una geometria di collisione tra corpi né un ordinamento per oggetto.
- `pixel_habitat_scene.dart` usa due `CustomPainter` con confini di repaint per fondale/overlay e pet, ombra ed effetti. `SceneImages` richiede tutti e quattro gli sheet dello stadio attivo e ritiene l'immagine precedente finché la nuova non arriva. I frame usano ancore misurate da `tool/generate_sprite_atlas.py` con Pillow, NumPy e SciPy. Non risultano shader custom o una pipeline di atlanti binari.
- `scene_controller.dart` seleziona una corsia e applica jump, somersault, teleport o ninja nel trasferimento, poi sniff, wing touch e foot touch in sequenza. I frame della camminata stanno nella prima riga legacy. L'uso ordinario di quella riga è il frame zero in riposo. Le reazioni pioggia e neve occupano la terza riga. Due interazioni Legend presentano frammenti del frame vicino documentati in `DESIGN_STYLE.md`.
- `scene_rendering.dart` riusa typed buffer per pioggia, temporale e neve, disegna nebbia e calura e usa gli anchor per impatti e deposito. Le bitmap `weather-*.png` costituiscono riferimenti, mentre `teleport-burst.png` e `ninja-dust.png` sono effettivamente caricate.
- Godot usa un Canvas 2D con risorse copiate e ritaglio nominale. Il controller istanzia solo il bosco. `godot_scene_bridge.dart` è un contratto dati isolato, privo di collegamento nativo. Il test headless di Godot 4.7.2 è terminato con codice 0. I file `.import` dipendono dalle risorse sorgente e sono fuori dal conteggio delle immagini.
- Autenticazione nel senso del README è lookup pubblico Nostr in sola lettura. `main.dart` conserva sessione e progresso in memoria. Il baseline non implementa salvataggi, account autenticato con chiave privata o inventario persistente. Progressione, sblocco decorazioni, punteggio e flussi in memoria fanno parte del contratto da preservare.
- I launcher Android, iOS, macOS, web e Windows sono dentro il conteggio ma fuori dalla migrazione del gameplay. Non esiste un workflow CI in questa revisione. README richiede Flutter 3.44 o più recente.

L'inventario versionato fotografa il baseline. La colonna `frames` conta le pose misurate nei fogli del runtime e le celle note dei riferimenti. Dove un'immagine è un'unica composizione (anche con più oggetti), il conteggio è uno. `hasTransparentPixels` misura l'alpha effettivo e `rgbaBytes` assume quattro byte per texel. Il rig e i generatori useranno i riferimenti conservati nei percorsi attuali, senza ricopiarli.

Rigenerazione dell'inventario legacy con Python e Pillow `python3 tool/audit_art_assets.py`.
