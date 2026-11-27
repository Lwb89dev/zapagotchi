# Modellazione del personaggio

Il personaggio di gioco viene generato da `art-engine/src/ostrich_rig.ts`. I profili definiscono sagoma, snodi, piume, occhi, guscio e accessori di ogni stadio. Il raster usa rampe di colori per materiale e un pivot comune sotto i piedi. `ostrich_motion.ts` muove il rig e `ostrich.ts` confeziona un atlante per stadio con le pose e le cappe di neve. Le tavole originali fungono da riferimento nello Studio.

## Rig adulto di confronto

`art-engine/blender/render_character.py` ricostruisce il modello da coordinate, profili trasversali e piume arcuate. Il corpo e la testa sono loft con più sezioni, il collo è una superficie continua con pesi ripartiti sulla catena di tre ossa. Ali, coda, occhi, becco, arti e dita hanno controlli propri. La gamba usa una soluzione a due segmenti con appoggio controllato dall'animazione. La posizione delle mesh e la camera sono in unità Blender.

Per modificare il corpo, cambia i profili in `build_mesh` mantenendo la continuità con il primo segmento del collo. Usa `NECK` sia per il profilo della sezione sia per il rig. Le piume di volo hanno orientamento, larghezza, curvatura e materiale indipendenti. La densità di copertura dell'ala è un parametro in `config/ostrich-adult.json`. Le palette di base sono in `C`; valuta attraverso la stessa luce a tre punti e con un'esposizione costante.

```sh
cd art-engine
npm run art:character -- --rig blender --stage adult --animation idle --size 128 --out output/adult-review
npm run art:preview -- --out output/adult-review --serve
```
