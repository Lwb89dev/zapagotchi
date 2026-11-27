# Baseline art e runtime

Baseline `7409a03`, misurato il 27 novembre 2026 su Arch Linux/Omarchy, AMD Ryzen 9 8940HX. Flutter 3.47.9, Dart 3.13.7. Il refresh locale dei pacchetti Flutter era necessario perché la configurazione generata puntava a un SDK rimosso. Sono state ripristinate le modifiche automatiche del tool a lockfile e opzioni di analisi.

| Metrica | Valore | Metodo |
| --- | ---: | --- |
| Fondali Flutter | 260.770.908 B | Somma degli 84 PNG inclusi |
| Fogli personaggio Flutter | 42.291.084 B | Somma dei 28 PNG inclusi |
| Overlay Flutter | 18.872.974 B | Somma dei 14 PNG inclusi |
| Effetti Flutter | 2.997.972 B | Somma dei 2 PNG inclusi |
| Arte Flutter totale | 324.932.938 B (309,88 MiB) | Inventario e contratto del bundle |
| Coppia fondale + overlay del bosco | 12.583.312 B (12 MiB) | Stima RGBA lato CPU/GPU, una copia per bitmap |
| Set completo disegnabile del bosco con adulto | 50.322.796 B (48 MiB) | Fondale, overlay, quattro sheet e due effetti. Stima RGBA per contratto |
| APK debug preesistente | 473.602.878 B | Stat dei due file locali con lo stesso SHA-256. Commit e toolchain dell'APK non verificati |
| Suite Flutter | 42 passati | `flutter test --no-pub --reporter expanded` dopo `flutter pub get` |

Una stima RGBA esclude overhead del decoder, staging GPU e immagini del precedente habitat eventualmente mantenute dalla cache Flutter. Il budget finale deve essere convalidato mediante un trace profile e un dispositivo Android con memoria rappresentativa. Per la prima scena il budget di lavoro è ≤ 6 MiB RGBA per foresta e personaggio procedurali residenti, e gli export sono mirati a un totale compresso ≤ 50% dei corrispondenti asset sostituiti.

Nessun dispositivo ADB era connesso al momento dell'audit. I risultati widget e le misure statiche non sono benchmark di FPS, Jank, tempo di avvio, caricamento, RAM o GC. Confrontare gli stessi pin SDK, aspect ratio e scenari in profile prima del cutover.

Una build desktop release pulita del commit di riferimento, effettuata in un worktree isolato, misura 349.381.809 byte sommando i file regolari del bundle. I 128 PNG di gioco misurano esattamente i 324.932.938 byte previsti. Il bundle del checkout principale conteneva residui di precedenti assemblee ed è stato escluso da questo confronto. Le misure dinamiche del renderer legacy e procedurale in condizioni equivalenti sono nel [rapporto performance](PERFORMANCE_REPORT.md).
