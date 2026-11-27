# Authoring degli habitat

La scena del bosco usa una ricetta versionata in `art-engine/config/forest.json`. La configurazione stabilisce seed, tela, orizzonte, apertura luminosa, alberi principali e coordinate dei props. Gli alberi lontani crescono in una fascia controllata. Tronchi alla periferia e masse fogliari incorniciano il sentiero, mentre l'ampiezza, la prospettiva e l'illuminazione sono campi continui. La texture del sentiero cambia con profondità e piena luce, e i gruppi di pietre, muschio e felci evitano il centro più libero.

Per un nuovo habitat, parti dalle sue tavole storiche e fissa orizzonte, masse focali e superficie libera. Definisci il modello di composizione e i materiali locali. Implementa ricette separate per strati statici e props. Usa gli ID e le coordinate del catalogo Flutter quando migri un ambiente esistente. Verifica con `SceneLayout` che tappare i props funzioni anche quando il set viene tagliato su telefono.

I props si compilano sulla tela dell'overlay prima del trim. Il manifest memorizza il rettangolo normalizzato risultante, mentre Flutter contiene il contratto di interazione. Usa ancore per profondità e depositi. I test confrontano la geometria esportata con il catalogo e verificano il rilascio delle texture nei cambi rapidi. Le quattro corsie esistenti continuano a governare il movimento. Le collisioni poligonali e la parallasse reattiva alla camera sono ancora aperte.

```sh
cd art-engine
npm run art:generate -- --habitat forest --seed 21000000 --out output/forest-review
npm run art:preview -- --out output/forest-review --serve
```
