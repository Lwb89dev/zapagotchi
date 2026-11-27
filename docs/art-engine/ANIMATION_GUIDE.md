# Animazione e atlanti

`config/ostrich-adult.json` descrive clip, conteggio, durata, loop, marker e priorità. Le curve sono valutate in `pose()` nel sorgente Blender. Le clip cicliche campionano l'intervallo semiaperto da 0 a 1. Quelle a evento includono il fotogramma finale. Il compilatore ripartisce i millisecondi arrotondando gli estremi delle finestre, in modo che la durata totale coincida con il JSON.

Per una nuova azione, aggiungi il record con ID stabile e canali di articolazione in `pose()`. Combina ripartizione del peso, inclinazione del collo e reazione ritardata di testa e coda. Per le falcate, le fasi di volo si interpolano separatamente da quelle di contatto. Il rig mantiene una scala invariata durante la clip. Inquadra anche la posa più estesa con il margine di camera validato dal compilatore.

```sh
cd art-engine
npm run art:animations -- --animation peck --out output/peck
npm run art:preview -- --out output/peck
```

`pack()` elimina la trasparenza esterna, conserva il pivot sulla tela originale, deduplica pixel identici e separa i frame con padding estruso. L'occupancy è nel manifest e nello Studio. L'app traduce le azioni legacy attive in clip senza cambiare il tempo del controller. Walk, run, sleep, peck e cheer si possono ispezionare nello Studio. Walk e run non sono nuove modalità di traversata nell'app.
