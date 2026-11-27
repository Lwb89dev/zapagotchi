# Authoring dei materiali

Una voce in `art-engine/src/materials.ts` lega una rampa ordinata, scala spaziale, variazione, rilievo, orientamento della grana e struttura. Le fibre allungano la frequenza lungo asse materiale. La pietra, il vetro minerale e la sabbia usano strati. Per le superfici corteccia e fogliame, il generatore usa coordinate lungo il ramo o il gruppo di foglie, affinché la trama segua la forma.

Per aggiungere un materiale, scegli una rampa dal contesto dell'habitat e procedi da ombre fredde a luci di superficie. Verifica nella preview che nero, midtone e luce evidenzino il rilievo. Esamina anche l'immagine dei canali, in particolare la normal prossima al neutro dove il campo è liscio. La libreria oggi esporta colore, altezza, normale e occlusione. Il bosco campiona direttamente le rampe e salva le superfici risolte. Evita di moltiplicare in bundle le varianti che possono essere ottenute nel compositor.

```sh
cd art-engine
npm run art:materials -- --out output/material-review
npm run art:preview -- --out output/material-review
```
